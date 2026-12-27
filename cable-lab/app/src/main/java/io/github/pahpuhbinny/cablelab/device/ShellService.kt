package io.github.pahpuhbinny.cablelab.device

import android.os.IBinder
import androidx.annotation.Keep
import io.github.pahpuhbinny.cablelab.IShell
import java.util.concurrent.TimeUnit
import kotlin.system.exitProcess

/** Runs in a separate process that Shizuku starts with adb-level rights. */
@Keep
class ShellService : IShell.Stub() {
    override fun destroy(): Unit = exitProcess(0)
    override fun dumpUsb(): String = exec("dumpsys", "usb")
    override fun readTypeC(): String = exec("sh", "-c", Shell.READ_TYPEC)

    /** Speed of the link to a computer. Hidden API, so it is reached by reflection. */
    override fun gadgetMbps(): Int = runCatching {
        val binder = Class.forName("android.os.ServiceManager").getMethod("getService", String::class.java).invoke(null, "usb") as IBinder
        val usb = Class.forName("android.hardware.usb.IUsbManager\$Stub").getMethod("asInterface", IBinder::class.java).invoke(null, binder)!!
        val iface = Class.forName("android.hardware.usb.IUsbManager")
        // android.hardware.usb.gadget.UsbSpeed
        when (iface.getMethod("getCurrentUsbSpeed").invoke(usb) as Int) {
            0 -> 2; 1 -> 12; 2 -> 480; 3 -> 5_000; 4, 6 -> 10_000; 5, 7, 8 -> 20_000; 9 -> 40_000; else -> -1
        }
    }.getOrDefault(-1)

    // The shell user has no app cache folder, so read the pipe directly.
    private fun exec(vararg cmd: String): String = runCatching {
        val p = ProcessBuilder(*cmd).redirectErrorStream(true).start()
        // Binder replies are limited to about 1 MB.
        val text = p.inputStream.bufferedReader().readText().take(200_000)
        p.waitFor(5, TimeUnit.SECONDS)
        text
    }.getOrDefault("")
}
