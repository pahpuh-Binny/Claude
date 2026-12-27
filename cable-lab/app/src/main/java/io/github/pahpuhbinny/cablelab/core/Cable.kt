package io.github.pahpuhbinny.cablelab.core

/** Everything the tests have shown about one physical cable. Nulls mean "not tested". */
data class Cable(
    val id: String, val name: String, val notes: String = "",
    val charge: ChargeTest? = null,
    /** True once data moved through it; false if a source that offers data never appeared. */
    val dataWires: Boolean? = null,
    val bestLinkMbps: Int? = null,
    /** A USB 3 device fell back to USB 2 through this cable. */
    val fellBackToUsb2: Boolean = false,
    val readMBs: Float? = null, val writeMBs: Float? = null,
    val pcDownMBs: Float? = null, val pcUpMBs: Float? = null,
    /** Corrupted blocks and retries seen while benchmarking. */
    val dataErrors: Int? = null,
    val video: String? = null,
    val wiggleSeconds: Int? = null, val wiggleDrops: Int? = null,
    val ratedWatts: Int? = null, val ratedSpeed: String? = null,
    val portWarnings: List<String> = emptyList(),
    val updatedMs: Long = 0,
)

enum class Grade { GOOD, WARN, BAD, UNKNOWN }

data class Finding(val title: String, val value: String, val grade: Grade, val detail: String)

enum class LaneState { PROVEN, FAILED, UNTESTED }
data class Lanes(val power: LaneState, val usb2: LaneState, val usb3: LaneState, val video: LaneState)

fun lanes(c: Cable) = Lanes(
    power = if (c.charge == null) LaneState.UNTESTED else if (c.charge.avgWatts > 0 || c.charge.peakWatts > 0.5f) LaneState.PROVEN else LaneState.FAILED,
    usb2 = when (c.dataWires) { true -> LaneState.PROVEN; false -> LaneState.FAILED; null -> LaneState.UNTESTED },
    usb3 = when {
        (c.bestLinkMbps ?: 0) >= 5_000 -> LaneState.PROVEN
        c.fellBackToUsb2 || c.dataWires == false -> LaneState.FAILED
        else -> LaneState.UNTESTED
    },
    video = if (c.video != null) LaneState.PROVEN else LaneState.UNTESTED,
)

fun findings(c: Cable): List<Finding> = listOf(charge(c), data(c), speed(c), connection(c), video(c))

private fun charge(c: Cable): Finding {
    val t = c.charge ?: return Finding("Charging", "Not tested", Grade.UNKNOWN, "Plug into a charger with the battery below 60% and run a check.")
    val rating = c.ratedWatts?.let { " Its chip says it is rated for $it W." } ?: ""
    return Finding(
        "Charging", "%.1f W average, %.1f W peak".format(t.avgWatts, t.peakWatts),
        when {
            t.avgWatts <= 0 -> Grade.BAD
            t.dropouts > 0 -> Grade.BAD
            t.avgWatts >= 7.5f -> Grade.GOOD
            else -> Grade.WARN
        },
        when {
            t.dropouts > 0 -> "Power cut out ${t.dropouts} time(s) during the test."
            t.caveats.isNotEmpty() -> t.caveats.first()
            t.avgWatts < 7.5f -> "Low. Try the same cable on a stronger charger, then another cable on this charger, to see which is at fault."
            else -> "${t.rate.label} charging, ${if (t.steady) "and steady" else "but uneven"}."
        } + rating,
    )
}

private fun data(c: Cable) = when (c.dataWires) {
    true -> Finding("Data wires", "Working", if ((c.dataErrors ?: 0) > 0) Grade.BAD else Grade.GOOD,
        if ((c.dataErrors ?: 0) > 0) "But ${c.dataErrors} transfer error(s) were found." else "Data has moved through this cable.")
    false -> Finding("Data wires", "None found", Grade.WARN, "Charge-only cable, or its data wires are broken. Fine for charging.")
    null -> Finding("Data wires", "Not tested", Grade.UNKNOWN, "Wall chargers can't show this. Plug into a computer, or attach a drive or other USB device.")
}

private fun speed(c: Cable): Finding {
    val link = c.bestLinkMbps?.let(LinkSpeed::fromMbps)
    val measured = listOfNotNull(c.readMBs, c.writeMBs, c.pcDownMBs, c.pcUpMBs).maxOrNull()
    val copy = measured?.let { " Fastest measured copy: %.0f MB/s.".format(it) } ?: ""
    return when {
        c.dataWires == false -> Finding("Speed", "No data", Grade.WARN, "Without data wires there is no speed to measure.")
        c.fellBackToUsb2 && link?.isUsb3 != true -> Finding("Speed", "USB 2 only (480 Mbps)", Grade.WARN,
            "A USB 3 device dropped to USB 2 through this cable, so it likely has no USB 3 wires.$copy")
        link == null && measured != null -> Finding("Speed", "%.0f MB/s measured".format(measured),
            Grade.GOOD, if (measured > 60) "Too fast for USB 2, so the USB 3 wires work." else "Within USB 2 range.")
        link == null -> Finding("Speed", "Not tested", Grade.UNKNOWN, "Attach a USB 3 drive through the cable to find its top speed.")
        link.isUsb3 -> Finding("Speed", "${link.label}, ${link.generation}", Grade.GOOD, "The USB 3 wires work.$copy")
        else -> Finding("Speed", "At least ${link.label}", Grade.UNKNOWN,
            "The device used was only ${link.generation}. Attach a USB 3 device to see if the cable goes faster.$copy")
    }
}

private fun connection(c: Cable): Finding {
    val d = c.wiggleDrops ?: return if (c.portWarnings.isEmpty())
        Finding("Connection", "Not tested", Grade.UNKNOWN, "Run the wiggle test to find loose plugs and broken wires.")
    else Finding("Connection", "Port warning", Grade.WARN, c.portWarnings.joinToString(". "))
    return if (d == 0) Finding("Connection", "Solid", Grade.GOOD, "No dropouts in ${c.wiggleSeconds} seconds of wiggling.")
    else Finding("Connection", "$d dropout${if (d == 1) "" else "s"}", Grade.BAD, "It lost contact while being moved. Clean the port and retry. If it repeats, replace the cable.")
}

private fun video(c: Cable) = if (c.video != null) Finding("Video", c.video, Grade.GOOD, "A display worked through this cable.")
else Finding("Video", "Not tested", Grade.UNKNOWN, "Connect a USB-C monitor or adapter to test this.")

/** One-line plain verdict for a cable. */
fun headline(c: Cable): String {
    val l = lanes(c)
    val f = findings(c)
    return when {
        f.any { it.title == "Connection" && it.grade == Grade.BAD } -> "Unreliable: it loses contact"
        (c.dataErrors ?: 0) > 0 -> "Unreliable: it corrupts data"
        (c.charge?.dropouts ?: 0) > 0 -> "Unreliable: power cuts out"
        l.usb3 == LaneState.PROVEN && l.video == LaneState.PROVEN -> "Full-featured: power, USB 3 and video"
        l.usb3 == LaneState.PROVEN -> "Fast data cable (USB 3)"
        c.dataWires == false -> "Charge-only cable"
        c.fellBackToUsb2 -> "Everyday cable: USB 2 data only"
        l.usb2 == LaneState.PROVEN && l.power == LaneState.PROVEN -> "Charges and carries data"
        l.usb2 == LaneState.PROVEN -> "Carries data"
        l.power == LaneState.PROVEN -> "Charges. Data not tested yet"
        else -> "Not tested yet"
    }
}
