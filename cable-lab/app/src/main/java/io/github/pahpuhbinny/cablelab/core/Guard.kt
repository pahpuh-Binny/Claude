package io.github.pahpuhbinny.cablelab.core

data class GuardConfig(
    val warnTemp: Int = 40, val dangerTemp: Int = 45,
    val chargeLimit: Int = 0, val soundAlarm: Boolean = true,
)

enum class AlertKind(val severe: Boolean) {
    HOT(false), DANGER_HOT(true), RISING(false), BATTERY_FAULT(true), PHONE_HOT(true),
    FLAKY(false), WEAK(false), LIMIT(false), WET(true)
}

data class Alert(val kind: AlertKind, val title: String, val detail: String)

/** Watches a stream of samples and raises each alert once until its cause clears. */
class Guard {
    private val active = mutableSetOf<AlertKind>()
    private val temps = ArrayDeque<Pair<Long, Float>>()
    private val unplugs = ArrayDeque<Long>()
    private var last: Sample? = null
    private var drainingSince = 0L

    fun check(s: Sample, cfg: GuardConfig, port: PortStatus? = null): List<Alert> {
        val out = mutableListOf<Alert>()
        fun rule(k: AlertKind, on: Boolean, clear: Boolean = !on, title: String, detail: String) {
            if (on && active.add(k)) out += Alert(k, title, detail) else if (clear) active.remove(k)
        }
        val plugged = s.plug != Plug.NONE
        if (last?.let { it.plug != Plug.NONE } == true && !plugged) unplugs += s.timeMs
        while (unplugs.isNotEmpty() && s.timeMs - unplugs.first() > 60_000) unplugs.removeFirst()
        if (!plugged || last?.plug == Plug.NONE) temps.clear()
        temps += s.timeMs to s.tempC
        while (s.timeMs - temps.first().first > 180_000) temps.removeFirst()
        val rise = s.tempC - temps.minOf { it.second }

        val t = "%.1f°C".format(s.tempC)
        rule(AlertKind.DANGER_HOT, s.tempC >= cfg.dangerTemp, s.tempC < cfg.dangerTemp - 2,
            "Battery dangerously hot: $t", "Unplug now and let the phone cool. Don't cover it.")
        rule(AlertKind.HOT, s.tempC >= cfg.warnTemp && s.tempC < cfg.dangerTemp, s.tempC < cfg.warnTemp - 2,
            "Battery getting hot: $t", "Take it out of its case or away from sunlight, or unplug.")
        rule(AlertKind.RISING, plugged && rise >= 5f, rise < 2f,
            "Heating up fast", "The battery warmed %.1f°C in under 3 minutes.".format(rise))
        rule(AlertKind.BATTERY_FAULT, s.health in setOf(Health.OVER_VOLTAGE, Health.OVERHEAT, Health.FAILURE, Health.DEAD),
            title = "Battery fault: ${s.health.label}", detail = "The phone's battery controller reported this. Unplug the charger.")
        rule(AlertKind.PHONE_HOT, s.thermal >= 3, s.thermal < 2,
            title = "Phone overheating", detail = "The phone is throttling itself to cool down.")
        rule(AlertKind.FLAKY, unplugs.size >= 3, unplugs.isEmpty(),
            "Connection keeps dropping", "${unplugs.size} disconnects in a minute. Check the cable and clean the port.")
        val draining = plugged && !s.full && (s.milliamps ?: 0) < -50
        if (!draining) drainingSince = 0 else if (drainingSince == 0L) drainingSince = s.timeMs
        rule(AlertKind.WEAK, draining && s.timeMs - drainingSince > 120_000, !draining,
            "Plugged in but losing charge", "The charger or cable can't keep up with what the phone is using.")
        rule(AlertKind.LIMIT, cfg.chargeLimit > 0 && plugged && s.level >= cfg.chargeLimit, !plugged,
            "Reached ${s.level}%", "That's your charge limit. Unplug to look after the battery.")
        rule(AlertKind.WET, port?.wet == true, title = "Moisture in the USB port",
            detail = "Unplug, and let the port dry before charging by cable.")
        last = s
        return out
    }
}
