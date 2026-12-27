package io.github.pahpuhbinny.cablelab.core

/** USB link speeds. [mbps] is the signalling rate; [realMBs] is about the best real-world copy speed. */
enum class LinkSpeed(val mbps: Int, val label: String, val generation: String, val realMBs: Int) {
    LOW(2, "1.5 Mbps", "USB 1 low speed", 0),
    FULL(12, "12 Mbps", "USB 1 full speed", 1),
    HIGH(480, "480 Mbps", "USB 2", 40),
    SUPER(5_000, "5 Gbps", "USB 3 (Gen 1)", 450),
    SUPER_PLUS(10_000, "10 Gbps", "USB 3 (Gen 2)", 1_000),
    SUPER_20(20_000, "20 Gbps", "USB 3 (2x2) or USB4", 2_000),
    USB4_40(40_000, "40 Gbps", "USB4", 3_500);

    val isUsb3 get() = mbps >= 5_000

    companion object {
        /** Kernel `enum usb_device_speed`. */
        fun fromKernel(v: Int) = when (v) {
            1 -> LOW; 2 -> FULL; 3 -> HIGH; 5 -> SUPER; 6 -> SUPER_PLUS; else -> null
        }
        fun fromMbps(m: Int) = entries.lastOrNull { m >= it.mbps * 0.95 }
    }
}

data class UsbEndpointInfo(val address: Int, val type: Int, val maxPacket: Int) {
    val isIn get() = address and 0x80 != 0
    val typeName get() = listOf("Control", "Isochronous", "Bulk", "Interrupt")[type and 3]
}

data class UsbInterfaceInfo(
    val number: Int, val alt: Int, val cls: Int, val sub: Int, val proto: Int,
    val endpoints: List<UsbEndpointInfo> = emptyList(),
) {
    val isKeyboard get() = cls == 3 && proto == 1
    val isStorage get() = cls == 8
}

data class Descriptors(
    val usbVersion: Int, val deviceClass: Int, val vendor: Int, val product: Int,
    val maxPowerMa: Int, val selfPowered: Boolean,
    val interfaces: List<UsbInterfaceInfo>, val superSpeedEndpoints: Boolean,
) {
    val usbVersionText get() = "%x.%x".format(usbVersion shr 8, (usbVersion shr 4) and 0xf)

    /** Descriptors change with the link, so they show the speed in use even without the kernel's help. */
    val inferredSpeed: LinkSpeed
        get() {
            if (superSpeedEndpoints) return LinkSpeed.SUPER
            val eps = interfaces.flatMap { it.endpoints }
            val bulk = eps.filter { it.type and 3 == 2 }
            return when {
                bulk.any { it.maxPacket >= 1024 } -> LinkSpeed.SUPER
                bulk.any { it.maxPacket == 512 } -> LinkSpeed.HIGH
                bulk.isNotEmpty() -> LinkSpeed.FULL
                eps.any { it.maxPacket and 0x7ff > 64 } && usbVersion >= 0x200 -> LinkSpeed.HIGH
                else -> LinkSpeed.FULL
            }
        }
}

private fun ByteArray.u8(i: Int) = this[i].toInt() and 0xff
private fun ByteArray.u16(i: Int) = u8(i) or (u8(i + 1) shl 8)
private fun ByteArray.u32(i: Int) = u16(i).toLong() or (u16(i + 2).toLong() shl 16)

/** Walks the raw device + configuration descriptors. Returns null if they are malformed. */
fun parseDescriptors(raw: ByteArray): Descriptors? {
    if (raw.size < 18 || raw.u8(1) != 1) return null
    var i = 0
    var usb = 0; var cls = 0; var vid = 0; var pid = 0
    var power = 0; var self = false; var ss = false; var configs = 0
    val ifaces = mutableListOf<UsbInterfaceInfo>()
    while (i + 2 <= raw.size) {
        val len = raw.u8(i)
        if (len < 2 || i + len > raw.size) break
        when (raw.u8(i + 1)) {
            1 -> if (len >= 18) { usb = raw.u16(i + 2); cls = raw.u8(i + 4); vid = raw.u16(i + 8); pid = raw.u16(i + 10) }
            2 -> if (len >= 9) {
                if (++configs > 1) break // only the first configuration is in use
                self = raw.u8(i + 7) and 0x40 != 0
                power = raw.u8(i + 8)
            }
            4 -> if (len >= 9) ifaces += UsbInterfaceInfo(raw.u8(i + 2), raw.u8(i + 3), raw.u8(i + 5), raw.u8(i + 6), raw.u8(i + 7))
            5 -> if (len >= 7 && ifaces.isNotEmpty()) {
                val l = ifaces.removeAt(ifaces.lastIndex)
                ifaces += l.copy(endpoints = l.endpoints + UsbEndpointInfo(raw.u8(i + 2), raw.u8(i + 3), raw.u16(i + 4)))
            }
            0x30 -> ss = true
        }
        i += len
    }
    return Descriptors(usb, cls, vid, pid, power * if (ss) 8 else 2, self, ifaces, ss)
}

data class Capabilities(
    /** The fastest link this device says it can do. */
    val best: LinkSpeed, val billboard: Boolean, val powerDelivery: Boolean,
)

/** Binary Object Store: a USB 3 device lists its USB 3 abilities here even when linked at USB 2. */
fun parseBos(raw: ByteArray): Capabilities? {
    if (raw.size < 5 || raw.u8(1) != 0x0f) return null
    var mbps = 480; var billboard = false; var pd = false
    var i = raw.u8(0)
    while (i + 3 <= raw.size) {
        val len = raw.u8(i)
        if (len < 3 || i + len > raw.size) break
        if (raw.u8(i + 1) == 0x10) when (raw.u8(i + 2)) {
            3 -> if (len >= 10 && raw.u16(i + 4) and 8 != 0) mbps = maxOf(mbps, 5_000)
            6 -> pd = true
            0x0a -> if (len >= 16) {
                val lanes = ((raw.u16(i + 8) shr 8) and 0xf).coerceIn(1, 2)
                var j = i + 12
                while (j + 4 <= i + len) {
                    val a = raw.u32(j)
                    val unit = listOf(0.000001, 0.001, 1.0, 1000.0)[((a shr 4) and 3).toInt()]
                    mbps = maxOf(mbps, ((a shr 16) * unit * lanes).toInt())
                    j += 4
                }
            }
            0x0d -> billboard = true
        }
        i += len
    }
    return Capabilities(LinkSpeed.fromMbps(mbps) ?: LinkSpeed.HIGH, billboard, pd)
}

fun className(cls: Int, sub: Int = 0, proto: Int = 0) = when (cls) {
    0x00 -> "Defined per interface"
    0x01 -> "Audio"
    0x02 -> "Modem or serial control"
    0x03 -> if (proto == 1) "Keyboard" else if (proto == 2) "Mouse" else "Input device"
    0x05 -> "Physical feedback"
    0x06 -> "Camera (photo transfer)"
    0x07 -> "Printer"
    0x08 -> if (proto == 0x62) "Storage (UASP)" else "Storage"
    0x09 -> "Hub"
    0x0a -> "Serial or network data"
    0x0b -> "Smart card reader"
    0x0d -> "Content security"
    0x0e -> "Video camera"
    0x10 -> "Audio/video"
    0x11 -> "Billboard (alternate mode notice)"
    0x12 -> "USB-C bridge"
    0xdc -> "Diagnostic"
    0xe0 -> if (sub == 1) "Bluetooth or wireless" else "Wireless"
    0xef -> "Composite device"
    0xfe -> "Firmware update"
    0xff -> "Vendor-specific"
    else -> "Class 0x%02x".format(cls)
}
