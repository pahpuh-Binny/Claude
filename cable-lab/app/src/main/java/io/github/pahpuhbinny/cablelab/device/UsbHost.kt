package io.github.pahpuhbinny.cablelab.device

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbDeviceConnection
import android.hardware.usb.UsbInterface
import android.hardware.usb.UsbManager
import androidx.core.content.ContextCompat
import io.github.pahpuhbinny.cablelab.core.Bot
import io.github.pahpuhbinny.cablelab.core.Capabilities
import io.github.pahpuhbinny.cablelab.core.Descriptors
import io.github.pahpuhbinny.cablelab.core.LinkSpeed
import io.github.pahpuhbinny.cablelab.core.UsbIds
import io.github.pahpuhbinny.cablelab.core.UsbInterfaceInfo
import io.github.pahpuhbinny.cablelab.core.parseBos
import io.github.pahpuhbinny.cablelab.core.parseDescriptors
import kotlinx.coroutines.flow.MutableStateFlow
import java.util.zip.CRC32

/** A device plugged into the phone. The later fields need the user's permission to read. */
data class Attached(
    val key: String, val name: String, val maker: String?, val vid: Int, val pid: Int,
    val usbVersion: String, val interfaces: List<UsbInterfaceInfo>,
    val allowed: Boolean = false,
    val link: LinkSpeed? = null, val linkFromKernel: Boolean = false,
    val capable: Capabilities? = null, val descriptors: Descriptors? = null, val serial: String? = null,
) {
    /** A USB 3 device running at USB 2 speed. */
    val fellBack get() = link != null && capable != null && capable.best.isUsb3 && !link.isUsb3
    val isDrive get() = interfaces.any { it.cls == 8 && it.proto == 0x50 }
}

data class DriveTest(val model: String, val capacityGb: Float, val readMBs: Float, val errors: Int, val retries: Int)

class UsbHost(private val ctx: Context) {
    private val usb = ctx.getSystemService(UsbManager::class.java)
    val supported = ctx.packageManager.hasSystemFeature("android.hardware.usb.host")
    val devices = MutableStateFlow<List<Attached>>(emptyList())
    private val ids by lazy {
        UsbIds(runCatching { ctx.assets.open("usb.ids").bufferedReader().readLines() }.getOrDefault(emptyList()))
    }

    init {
        val r = object : BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) = refresh()
        }
        val f = IntentFilter(UsbManager.ACTION_USB_DEVICE_ATTACHED).apply {
            addAction(UsbManager.ACTION_USB_DEVICE_DETACHED); addAction(PERMISSION)
        }
        ContextCompat.registerReceiver(ctx, r, f, ContextCompat.RECEIVER_NOT_EXPORTED)
        refresh()
    }

    @Volatile private var busy = false

    fun refresh() {
        if (busy) return
        Thread {
            synchronized(this) {
                if (!busy) devices.value = runCatching { usb.deviceList.values.map(::inspect) }.getOrDefault(emptyList())
            }
        }.start()
    }

    fun requestPermission(key: String) {
        val d = usb.deviceList[key] ?: return
        val pi = PendingIntent.getBroadcast(ctx, 0, Intent(PERMISSION).setPackage(ctx.packageName),
            if (android.os.Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
        usb.requestPermission(d, pi)
    }

    private fun inspect(d: UsbDevice): Attached {
        val ifaces = (0 until d.interfaceCount).map { d.getInterface(it) }.map {
            UsbInterfaceInfo(it.id, it.alternateSetting, it.interfaceClass, it.interfaceSubclass, it.interfaceProtocol)
        }
        val base = Attached(
            key = d.deviceName,
            name = d.productName?.trim()?.ifEmpty { null } ?: ids.product(d.vendorId, d.productId) ?: "Unnamed device",
            maker = ids.vendor(d.vendorId) ?: d.manufacturerName,
            vid = d.vendorId, pid = d.productId, usbVersion = d.version, interfaces = ifaces,
        )
        if (!usb.hasPermission(d)) return base
        val c = usb.openDevice(d) ?: return base
        try {
            val desc = parseDescriptors(c.rawDescriptors ?: ByteArray(0))
            val kernel = LinkSpeed.fromKernel(Native.speed(c.fileDescriptor))
            return base.copy(
                allowed = true, descriptors = desc, link = kernel ?: desc?.inferredSpeed,
                linkFromKernel = kernel != null, capable = readBos(c), serial = runCatching { d.serialNumber }.getOrNull(),
            )
        } finally {
            c.close()
        }
    }

    private fun readBos(c: UsbDeviceConnection): Capabilities? {
        // Standard GET_DESCRIPTOR: header first for the total length, then the whole block.
        val head = ByteArray(5)
        if (c.controlTransfer(0x80, 6, 0x0f00, 0, head, 5, 1000) < 5) return null
        val total = (head[2].toInt() and 0xff) or ((head[3].toInt() and 0xff) shl 8)
        if (total !in 5..4096) return null
        val all = ByteArray(total)
        val n = c.controlTransfer(0x80, 6, 0x0f00, 0, all, total, 1000)
        return if (n < 5) null else parseBos(all.copyOf(n))
    }

    /**
     * Reads straight from a drive's chips over the cable, skipping the file system and its cache.
     * Only read commands are ever sent. Reads one region twice and compares checksums to catch corruption.
     */
    fun testDrive(key: String, seconds: Int = 8, progress: (Float, Float) -> Unit): Result<DriveTest> = runCatching {
        busy = true
        val d = usb.deviceList[key] ?: error("The drive was unplugged.")
        val iface = (0 until d.interfaceCount).map(d::getInterface)
            .firstOrNull { it.interfaceClass == UsbConstants.USB_CLASS_MASS_STORAGE && it.interfaceProtocol == 0x50 }
            ?: error("This isn't a standard USB drive.")
        val c = usb.openDevice(d) ?: error("Allow access to the drive first.")
        try {
            check(c.claimInterface(iface, true)) { "Another app is using the drive." }
            if (iface.alternateSetting != 0 || d.interfaceCount > 1) c.setInterface(iface)
            BotSession(c, iface).run(seconds, progress)
        } finally {
            c.releaseInterface(iface)
            Native.reattach(c.fileDescriptor, iface.id)
            c.close()
        }
    }.also { busy = false; refresh() }

    private class BotSession(val c: UsbDeviceConnection, val iface: UsbInterface) {
        val eps = (0 until iface.endpointCount).map(iface::getEndpoint).filter { it.type == UsbConstants.USB_ENDPOINT_XFER_BULK }
        val inp = eps.first { it.direction == UsbConstants.USB_DIR_IN }
        val out = eps.first { it.direction == UsbConstants.USB_DIR_OUT }
        var tag = 1
        var retries = 0
        /** Largest single transfer; big ones can fail when kernel memory is fragmented. */
        var chunk = 512 * 1024

        /** Returns the bytes read, or null when the command failed. */
        fun command(cdb: ByteArray, buf: ByteArray, len: Int): Int? {
            val t = tag++
            val cbw = Bot.command(t, len, 0, cdb)
            if (c.bulkTransfer(out, cbw, cbw.size, 3000) != cbw.size) { reset(); return null }
            var got = 0
            while (got < len) {
                val n = c.bulkTransfer(inp, buf, got, minOf(chunk, len - got), 5000)
                if (n < 0) { clearHalt(inp.address); break }
                got += n
                if (n % inp.maxPacketSize != 0 || n == 0) break
            }
            val csw = ByteArray(Bot.CSW_LEN)
            var n = c.bulkTransfer(inp, csw, csw.size, 5000)
            if (n < 0) { clearHalt(inp.address); n = c.bulkTransfer(inp, csw, csw.size, 5000) }
            val st = if (n == Bot.CSW_LEN) Bot.status(csw, t) else null
            if (st == null || st == 2) { reset(); return null }
            return if (st == 0) got else null
        }

        fun clearHalt(ep: Int) { c.controlTransfer(0x02, 1, 0, ep, null, 0, 1000) }
        fun reset() {
            c.controlTransfer(0x21, 0xff, 0, iface.id, null, 0, 1000) // Bulk-only reset
            clearHalt(inp.address); clearHalt(out.address)
        }

        fun run(seconds: Int, progress: (Float, Float) -> Unit): DriveTest {
            val small = ByteArray(64)
            val model = command(Bot.inquiry(), small, 36)?.takeIf { it >= 32 }?.let { Bot.parseInquiry(small) } ?: "USB drive"
            var ready = false
            repeat(10) {
                if (!ready) {
                    ready = command(Bot.testUnitReady(), small, 0) != null
                    if (!ready) { command(Bot.requestSense(), small, 18); Thread.sleep(300) }
                }
            }
            check(ready) { "The drive isn't ready. If it's a card reader, insert a card." }
            checkNotNull(command(Bot.readCapacity(), small, 8)?.takeIf { it == 8 }) { "The drive didn't report its size." }
            val (blocks, size) = Bot.parseCapacity(small)
            check(size in 512..4096) { "Unsupported block size ($size)." }
            val per = 1024 * 1024 / size
            val spans = (blocks / per).coerceAtMost(4096).toInt()
            check(spans >= 2) { "The drive is too small to test." }
            val buf = ByteArray(per * size)

            fun read(span: Int): Boolean {
                repeat(4) { attempt ->
                    if (command(Bot.read10(span * per, per), buf, buf.size) == buf.size) return true
                    if (chunk > 16 * 1024 && attempt < 2) chunk /= 8 else retries++
                    if (chunk < 16 * 1024) chunk = 16 * 1024
                }
                return false
            }

            check(read(0)) { "The drive stopped answering. Unplug it, plug it back in and retry." }
            retries = 0
            val start = System.nanoTime()
            var span = 0; var bytes = 0L; var failed = 0
            while (true) {
                val sec = (System.nanoTime() - start) / 1e9f
                if (sec >= seconds) break
                if (read(span % spans)) bytes += buf.size else if (++failed > 3) error("The connection failed during the test.")
                span++
                progress((sec / seconds).coerceAtMost(1f) * 0.8f, bytes / 1e6f / sec.coerceAtLeast(0.01f))
            }
            val speed = bytes / 1e6f / ((System.nanoTime() - start) / 1e9f)

            // Read the same megabytes twice; any difference is corruption.
            val n = minOf(spans, if (speed > 100) 48 else 12)
            fun sums(from: Float) = (0 until n).map { i ->
                progress(from + 0.1f * i / n, speed)
                if (read(i)) CRC32().apply { update(buf) }.value else null
            }
            val a = sums(0.8f); val b = sums(0.9f)
            val errors = a.indices.count { a[it] == null || a[it] != b[it] } + failed
            return DriveTest(model, blocks * size / 1e9f, speed, errors, retries)
        }
    }

    companion object {
        private const val PERMISSION = "io.github.pahpuhbinny.cablelab.USB_PERMISSION"
    }
}
