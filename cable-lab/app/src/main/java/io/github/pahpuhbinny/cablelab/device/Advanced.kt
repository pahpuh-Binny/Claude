package io.github.pahpuhbinny.cablelab.device

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.os.IBinder
import io.github.pahpuhbinny.cablelab.BuildConfig
import io.github.pahpuhbinny.cablelab.IShell
import io.github.pahpuhbinny.cablelab.core.PortStatus
import io.github.pahpuhbinny.cablelab.core.TypeCDetails
import io.github.pahpuhbinny.cablelab.core.parsePortDump
import io.github.pahpuhbinny.cablelab.core.parseTypeC
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import rikka.shizuku.Shizuku

enum class Access(val label: String) {
    OFF("Off"), SHIZUKU_READY("Shizuku is running, needs your permission"), SHIZUKU("On, through Shizuku"), ADB("On, granted from a computer")
}

data class PortReading(val port: PortStatus?, val typeC: TypeCDetails?, val gadgetMbps: Int?, val raw: String)

/** Optional deeper access to Android's USB service, either through Shizuku or an adb grant. */
class Advanced(private val ctx: Context) {
    private val _access = MutableStateFlow(Access.OFF)
    val access: StateFlow<Access> = _access
    @Volatile private var shell: IShell? = null
    private var binding = false

    private val args = Shizuku.UserServiceArgs(ComponentName(BuildConfig.APPLICATION_ID, ShellService::class.java.name))
        .daemon(false).processNameSuffix("shell").version(BuildConfig.VERSION_CODE)

    private val conn = object : ServiceConnection {
        override fun onServiceConnected(n: ComponentName, b: IBinder?) {
            binding = false
            if (b != null && b.pingBinder()) shell = IShell.Stub.asInterface(b)
            refresh()
        }
        override fun onServiceDisconnected(n: ComponentName) { shell = null; binding = false; refresh() }
    }

    init {
        runCatching {
            Shizuku.addBinderReceivedListenerSticky { refresh() }
            Shizuku.addBinderDeadListener { shell = null; binding = false; refresh() }
            Shizuku.addRequestPermissionResultListener { _, _ -> refresh() }
        }
        refresh()
    }

    private fun shizukuGranted() = runCatching {
        Shizuku.pingBinder() && !Shizuku.isPreV11() && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
    }.getOrDefault(false)

    fun refresh() {
        val granted = shizukuGranted()
        if (granted && shell == null && !binding) {
            binding = runCatching { Shizuku.bindUserService(args, conn) }.isSuccess
        }
        _access.value = when {
            shell != null -> Access.SHIZUKU
            ctx.checkSelfPermission(Manifest.permission.DUMP) == PackageManager.PERMISSION_GRANTED -> Access.ADB
            !granted && runCatching { Shizuku.pingBinder() }.getOrDefault(false) -> Access.SHIZUKU_READY
            else -> Access.OFF
        }
    }

    fun request() { runCatching { Shizuku.requestPermission(1) }; refresh() }

    /** Blocking. Null when advanced access is off. */
    fun read(): PortReading? {
        val s = shell
        val dump: String
        val typeC: String
        var mbps: Int? = null
        when {
            s != null -> {
                dump = runCatching { s.dumpUsb() }.getOrDefault("")
                typeC = runCatching { s.readTypeC() }.getOrDefault("")
                mbps = runCatching { s.gadgetMbps() }.getOrNull()?.takeIf { it > 0 }
            }
            access.value == Access.ADB -> {
                dump = Shell.run("dumpsys", "usb")
                typeC = "" // Android's app sandbox always blocks these files; only Shizuku can try.
            }
            else -> return null
        }
        return PortReading(parsePortDump(dump), parseTypeC(typeC), mbps, dump + "\n\n" + typeC)
    }
}
