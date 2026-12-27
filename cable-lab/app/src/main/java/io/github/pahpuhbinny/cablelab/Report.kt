package io.github.pahpuhbinny.cablelab

import io.github.pahpuhbinny.cablelab.core.findings
import io.github.pahpuhbinny.cablelab.core.headline

/** Plain-text summary for sharing. */
fun report(s: LabState): String = buildString {
    appendLine("Cable Lab report")
    appendLine("${s.maker} ${s.model}")
    val b = s.sample
    appendLine("Battery: ${b.level}%, %.1f°C, %.2f V, ${b.health.label}".format(b.tempC, b.millivolts / 1000f))
    if (s.cables.isEmpty()) appendLine("\nNo cables tested yet.")
    s.cables.forEach { c ->
        appendLine("\n${c.name}: ${headline(c)}")
        if (c.notes.isNotEmpty()) appendLine("  ${c.notes}")
        findings(c).forEach { appendLine("  ${it.title}: ${it.value}") }
        listOf("Drive read" to c.readMBs, "Drive write" to c.writeMBs, "Phone to computer" to c.pcDownMBs, "Computer to phone" to c.pcUpMBs)
            .forEach { (k, v) -> if (v != null) appendLine("  $k: %.1f MB/s".format(v)) }
    }
}
