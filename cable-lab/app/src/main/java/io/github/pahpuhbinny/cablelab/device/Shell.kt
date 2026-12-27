package io.github.pahpuhbinny.cablelab.device

import java.io.File
import java.util.concurrent.TimeUnit

/** The three read-only questions advanced access asks. Nothing here changes the phone. */
object Shell {
    const val DUMP_USB = "dumpsys usb"

    /** Prints "path=value" for each USB-C node the phone lets us read. */
    const val READ_TYPEC =
        "for f in /sys/class/typec/*cable/type /sys/class/typec/*cable/identity/* " +
            "/sys/class/typec/*-partner/identity/* " +
            "/sys/class/typec/*-partner/usb_power_delivery/source-capabilities/*/* " +
            "/sys/class/typec/*-partner/pd*/source-capabilities/*/*; " +
            "do [ -f \"\$f\" ] && echo \"\$f=\$(cat \"\$f\" 2>/dev/null)\"; done"

    fun run(vararg cmd: String): String = runCatching {
        val out = File.createTempFile("out", null)
        try {
            val p = ProcessBuilder(*cmd).redirectErrorStream(true).redirectOutput(out).start()
            if (!p.waitFor(8, TimeUnit.SECONDS)) p.destroyForcibly()
            out.readText()
        } finally {
            out.delete()
        }
    }.getOrDefault("")
}
