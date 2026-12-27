package io.github.pahpuhbinny.cablelab.core

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.sqrt

enum class Plug(val label: String) {
    NONE("Not plugged in"), USB("USB port"), AC("Wall charger"), WIRELESS("Wireless pad"), DOCK("Dock");
    val wired get() = this == USB || this == AC || this == DOCK
}

/** One reading. [milliamps] is positive when current flows into the battery. */
data class Sample(
    val timeMs: Long = 0,
    val plug: Plug = Plug.NONE,
    val charging: Boolean = false,
    val full: Boolean = false,
    val level: Int = 0,
    val millivolts: Int = 0,
    val milliamps: Int? = null,
    val tempC: Float = 0f,
    val health: Health = Health.UNKNOWN,
    val technology: String = "",
    /** What the charger and phone agreed on, when the phone reports it. */
    val offerMilliamps: Int? = null,
    val offerMillivolts: Int? = null,
    val cycles: Int? = null,
    val chargeCounterUah: Int? = null,
    /** PowerManager thermal status, 0 (none) to 6 (shutdown). */
    val thermal: Int = 0,
    val minutesToFull: Int? = null,
) {
    val watts: Float? get() = milliamps?.let { it * millivolts / 1_000_000f }
    val offerWatts: Float?
        get() = if (offerMilliamps != null && offerMillivolts != null)
            offerMilliamps / 1000f * (offerMillivolts / 1000f) else null
}

enum class Health(val label: String) {
    UNKNOWN("Unknown"), GOOD("Good"), OVERHEAT("Overheating"), DEAD("Dead"),
    OVER_VOLTAGE("Over-voltage"), FAILURE("Failure"), COLD("Too cold")
}

/**
 * Phones disagree on the unit (µA or mA) and the sign of the battery current.
 * This learns both from the readings: no phone draws 20 A, so a raw value over
 * 20,000 must be µA, and current while unplugged must be discharge.
 */
class CurrentNormalizer(var microamps: Boolean = false, var dischargeSign: Int = 0) {
    fun toMilliamps(raw: Int, plugged: Boolean, charging: Boolean): Int? {
        if (raw == Int.MIN_VALUE || raw == Int.MAX_VALUE) return null
        if (abs(raw.toLong()) >= 20_000) microamps = true
        val ma = if (microamps) raw / 1000 else raw
        if (!plugged && abs(ma) >= 40) dischargeSign = if (ma < 0) -1 else 1
        return when {
            dischargeSign != 0 -> -ma * dischargeSign
            !plugged -> -abs(ma)
            // Direction not learned yet: trust the charging flag.
            charging -> abs(ma)
            else -> ma
        }
    }
}

enum class ChargeRate(val label: String, val minWatts: Float) {
    DRAINING("Losing charge", Float.NEGATIVE_INFINITY),
    TRICKLE("Trickle", 0f), SLOW("Slow", 2.5f), NORMAL("Normal", 7.5f),
    FAST("Fast", 15f), VERY_FAST("Very fast", 25f);

    companion object {
        fun of(watts: Float) = entries.last { watts >= it.minWatts }
    }
}

/** Reasons a low reading may have nothing to do with the cable. */
fun lowPowerReasons(s: Sample): List<String> = buildList {
    if (s.full || s.level >= 95) add("The battery is nearly full, so the phone is barely asking for power.")
    else if (s.level >= 80) add("Above 80% every phone slows charging down. Retest below 60%.")
    if (s.tempC >= 38f) add("The battery is warm (%.0f°C), so the phone is limiting charging.".format(s.tempC))
    if (s.tempC in 0.1f..10f) add("The battery is cold, so the phone is limiting charging.")
    if (s.plug == Plug.USB) add("This is a computer or low-power USB port. Those give 2.5 to 7.5 W whatever the cable.")
}

data class ChargeTest(
    val timeMs: Long,
    val seconds: Int,
    val avgWatts: Float,
    val peakWatts: Float,
    val minWatts: Float,
    /** Standard deviation over mean, in percent. */
    val ripplePct: Float,
    val dropouts: Int,
    val tempRise: Float,
    val startLevel: Int,
    val plug: Plug,
    val offerWatts: Float?,
    val caveats: List<String>,
) {
    val rate get() = ChargeRate.of(avgWatts)
    val steady get() = dropouts == 0 && ripplePct < 20f
}

/** Turns raw samples into a result. Skips the first [settle] while the charger ramps up. */
fun summarise(samples: List<Sample>, dropouts: Int, settle: Int = 5): ChargeTest? {
    val used = (if (samples.size > settle * 2) samples.drop(settle) else samples)
        .filter { it.plug != Plug.NONE && it.watts != null }
    if (used.size < 3) return null
    val w = used.map { it.watts!! }
    val mean = w.average().toFloat()
    val sd = sqrt(w.map { (it - mean) * (it - mean) }.average()).toFloat()
    val last = used.last()
    return ChargeTest(
        timeMs = last.timeMs,
        seconds = ((samples.last().timeMs - samples.first().timeMs) / 1000).toInt(),
        avgWatts = mean,
        peakWatts = w.max(),
        minWatts = w.min(),
        ripplePct = if (abs(mean) < 0.5f) 0f else sd / abs(mean) * 100f,
        dropouts = dropouts,
        tempRise = last.tempC - samples.first().tempC,
        startLevel = samples.first().level,
        plug = last.plug,
        offerWatts = used.mapNotNull { it.offerWatts }.maxOrNull(),
        caveats = if (mean < 15f) lowPowerReasons(last) else emptyList(),
    )
}

/** Full capacity implied by the charge counter, in mAh. Only trustworthy at mid to high charge. */
fun estimatedCapacityMah(s: Sample): Int? {
    val uah = s.chargeCounterUah ?: return null
    if (s.level < 20 || uah <= 0) return null
    // A few phones report mAh here.
    val mah = if (uah > 100_000) uah / 1000f else uah.toFloat()
    return (mah / (s.level / 100f)).toInt().takeIf { it in 500..30_000 }
}

/** One stretch of charging, from plug in to unplug. */
data class Session(
    val startMs: Long, val endMs: Long, val plug: Plug,
    val startLevel: Int, val endLevel: Int,
    val avgWatts: Float, val peakWatts: Float, val maxTemp: Float,
    val cable: String?, val samples: Int,
) {
    val minutes get() = ((endMs - startMs) / 60_000).toInt()

    fun plus(s: Sample): Session {
        val w = s.watts
        return copy(
            endMs = s.timeMs, endLevel = s.level,
            avgWatts = if (w == null) avgWatts else (avgWatts * samples + w) / (samples + 1),
            peakWatts = max(peakWatts, w ?: 0f), maxTemp = max(maxTemp, s.tempC),
            samples = if (w == null) samples else samples + 1,
        )
    }

    companion object {
        fun start(s: Sample, cable: String?) = Session(
            s.timeMs, s.timeMs, s.plug, s.level, s.level, s.watts ?: 0f,
            max(0f, s.watts ?: 0f), s.tempC, cable, if (s.watts == null) 0 else 1,
        )
    }
}
