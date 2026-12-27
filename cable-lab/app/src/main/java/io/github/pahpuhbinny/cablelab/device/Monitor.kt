package io.github.pahpuhbinny.cablelab.device

import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.PowerManager
import androidx.core.content.ContextCompat
import io.github.pahpuhbinny.cablelab.core.Alert
import io.github.pahpuhbinny.cablelab.core.CurrentNormalizer
import io.github.pahpuhbinny.cablelab.core.Guard
import io.github.pahpuhbinny.cablelab.core.Health
import io.github.pahpuhbinny.cablelab.core.Plug
import io.github.pahpuhbinny.cablelab.core.Sample
import io.github.pahpuhbinny.cablelab.core.Session
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** The phone's side of a cable to a computer. */
data class PcState(val connected: Boolean = false, val configured: Boolean = false, val modes: List<String> = emptyList())

/** Process-wide sampler shared by the screens and the guardian service. */
class Monitor(private val ctx: Context, val store: Store, val advanced: Advanced) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val bm = ctx.getSystemService(BatteryManager::class.java)
    private val pm = ctx.getSystemService(PowerManager::class.java)
    private val norm = CurrentNormalizer(store.microamps, store.dischargeSign)
    private val guard = Guard()
    private var session: Session? = null
    private var job: Job? = null
    private var screens = 0
    private var service = false

    val sample = MutableStateFlow(Sample())
    val history = MutableStateFlow<List<Sample>>(emptyList())
    val pc = MutableStateFlow(PcState())
    val port = MutableStateFlow<PortReading?>(null)
    val sessions = MutableStateFlow(store.sessions)
    val log = MutableStateFlow(store.log)
    val alerts = MutableSharedFlow<Alert>(extraBufferCapacity = 16, onBufferOverflow = BufferOverflow.DROP_OLDEST)
    /** Every plug or unplug, for the wiggle and charge tests. */
    val plugEvents = MutableSharedFlow<Boolean>(extraBufferCapacity = 64, onBufferOverflow = BufferOverflow.DROP_OLDEST)

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            when (i.action) {
                Intent.ACTION_POWER_CONNECTED -> { plugEvents.tryEmit(true); tick() }
                Intent.ACTION_POWER_DISCONNECTED -> { plugEvents.tryEmit(false); tick() }
                Intent.ACTION_BATTERY_CHANGED -> tick(i)
                USB_STATE -> pc.value = PcState(
                    i.getBooleanExtra("connected", false), i.getBooleanExtra("configured", false),
                    MODES.filter { m -> i.getBooleanExtra(m, false) },
                )
            }
        }
    }

    init {
        // Only the system can send these, and ACTION_USB_STATE is sticky, so the current state arrives at once.
        val f = IntentFilter().apply {
            addAction(Intent.ACTION_POWER_CONNECTED); addAction(Intent.ACTION_POWER_DISCONNECTED)
            addAction(Intent.ACTION_BATTERY_CHANGED); addAction(USB_STATE)
        }
        ContextCompat.registerReceiver(ctx, receiver, f, ContextCompat.RECEIVER_NOT_EXPORTED)
    }

    fun screenVisible(on: Boolean) { screens += if (on) 1 else -1; restart() }
    fun serviceRunning(on: Boolean) { service = on; restart() }

    private fun restart() {
        job?.cancel()
        if (screens <= 0 && !service) return
        job = scope.launch {
            var n = 0
            while (true) {
                tick()
                val fast = screens > 0
                // Port details cost more to fetch, so they refresh less often.
                if (n++ % (if (fast) 3 else 6) == 0) refreshPort()
                // Unplugged and in the background, plug events wake us instead.
                delay(if (fast) 1_000 else if (sample.value.plug != Plug.NONE) 5_000 else 60_000)
            }
        }
    }

    private var portJob: Job? = null
    fun refreshPort() {
        if (portJob?.isActive == true) return
        portJob = scope.launch(Dispatchers.IO) { port.value = advanced.read() }
    }

    private fun tick(battery: Intent? = null) {
        val i = battery ?: ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) ?: return
        val s = read(i)
        val prev = sample.value
        sample.value = s
        if (prev.timeMs == 0L || s.timeMs - (history.value.lastOrNull()?.timeMs ?: 0) >= 900) {
            history.update { h -> (if (h.isNotEmpty() && (h.last().plug == Plug.NONE) != (s.plug == Plug.NONE)) emptyList() else h).takeLast(599) + s }
        }
        track(s)
        guard.check(s, store.guard, port.value?.port).forEach { a ->
            addLog(a.title, a.detail, a.kind.severe)
            alerts.tryEmit(a)
        }
    }

    private fun track(s: Sample) {
        val cur = session
        when {
            s.plug == Plug.NONE -> if (cur != null) {
                session = null
                // Ignore blips from wiggling a cable.
                if (cur.endMs - cur.startMs > 60_000) {
                    sessions.update { (it + cur).takeLast(100) }
                    store.sessions = sessions.value
                }
            }
            cur == null -> session = Session.start(s, store.cables.firstOrNull { it.id == store.activeCable }?.name?.takeIf { s.plug.wired })
            else -> session = cur.plus(s)
        }
    }

    fun addLog(title: String, detail: String, severe: Boolean) {
        log.update { (it + LogEntry(System.currentTimeMillis(), title, detail, severe)).takeLast(150) }
        store.log = log.value
    }

    fun clearLog() { log.value = emptyList(); store.log = emptyList() }

    @SuppressLint("InlinedApi")
    private fun read(i: Intent): Sample {
        val plug = when (i.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0)) {
            0 -> Plug.NONE
            BatteryManager.BATTERY_PLUGGED_USB -> Plug.USB
            BatteryManager.BATTERY_PLUGGED_WIRELESS -> Plug.WIRELESS
            BatteryManager.BATTERY_PLUGGED_DOCK -> Plug.DOCK
            else -> Plug.AC
        }
        val status = i.getIntExtra(BatteryManager.EXTRA_STATUS, 1)
        val charging = status == BatteryManager.BATTERY_STATUS_CHARGING
        val ma = norm.toMilliamps(bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW), plug != Plug.NONE, charging)
        if (norm.microamps != store.microamps) store.microamps = norm.microamps
        if (norm.dischargeSign != store.dischargeSign) store.dischargeSign = norm.dischargeSign
        fun extra(k: String) = i.getIntExtra(k, -1).takeIf { it > 0 }
        val scale = i.getIntExtra(BatteryManager.EXTRA_SCALE, 100).coerceAtLeast(1)
        val eta = if (charging) runCatching { bm.computeChargeTimeRemaining() }.getOrDefault(-1L) else -1L
        return Sample(
            timeMs = System.currentTimeMillis(), plug = plug, charging = charging,
            full = status == BatteryManager.BATTERY_STATUS_FULL,
            level = i.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) * 100 / scale,
            // A few phones report volts rather than millivolts.
            millivolts = i.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0).let { if (it in 1..20) it * 1000 else it },
            milliamps = ma, tempC = i.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) / 10f,
            health = when (i.getIntExtra(BatteryManager.EXTRA_HEALTH, 1)) {
                BatteryManager.BATTERY_HEALTH_GOOD -> Health.GOOD
                BatteryManager.BATTERY_HEALTH_OVERHEAT -> Health.OVERHEAT
                BatteryManager.BATTERY_HEALTH_DEAD -> Health.DEAD
                BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE -> Health.OVER_VOLTAGE
                BatteryManager.BATTERY_HEALTH_UNSPECIFIED_FAILURE -> Health.FAILURE
                BatteryManager.BATTERY_HEALTH_COLD -> Health.COLD
                else -> Health.UNKNOWN
            },
            technology = i.getStringExtra(BatteryManager.EXTRA_TECHNOLOGY) ?: "",
            // Not in the public API, but every Android version sends them (µA and µV).
            offerMilliamps = if (plug == Plug.NONE) null else extra("max_charging_current")?.div(1000),
            offerMillivolts = if (plug == Plug.NONE) null else extra("max_charging_voltage")?.div(1000),
            cycles = extra(BatteryManager.EXTRA_CYCLE_COUNT),
            chargeCounterUah = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER).takeIf { it > 0 },
            thermal = if (android.os.Build.VERSION.SDK_INT >= 29) pm.currentThermalStatus else 0,
            minutesToFull = if (eta > 0) (eta / 60_000).toInt() else null,
        )
    }

    /** Capacity the maker built the phone with. Hidden API, so it may be missing. */
    val designCapacityMah: Int? by lazy {
        runCatching {
            val c = Class.forName("com.android.internal.os.PowerProfile")
            val p = c.getConstructor(Context::class.java).newInstance(ctx)
            (c.getMethod("getBatteryCapacity").invoke(p) as Double).toInt().takeIf { it > 500 }
        }.getOrNull()
    }

    companion object {
        const val USB_STATE = "android.hardware.usb.action.USB_STATE"
        private val MODES = listOf("mtp", "ptp", "rndis", "ncm", "midi", "adb", "uvc", "accessory")
    }
}
