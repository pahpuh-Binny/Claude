package io.github.pahpuhbinny.cablelab

import android.app.Application
import android.net.Uri
import android.os.Build
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import io.github.pahpuhbinny.cablelab.core.Cable
import io.github.pahpuhbinny.cablelab.core.GuardConfig
import io.github.pahpuhbinny.cablelab.core.Plug
import io.github.pahpuhbinny.cablelab.core.Sample
import io.github.pahpuhbinny.cablelab.core.summarise
import io.github.pahpuhbinny.cablelab.device.GuardianService
import io.github.pahpuhbinny.cablelab.device.PcLink
import io.github.pahpuhbinny.cablelab.device.Peripherals
import io.github.pahpuhbinny.cablelab.device.fileBench
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.UUID

class LabViewModel(app: Application) : AndroidViewModel(app) {
    private val lab = app as LabApp
    private val store = lab.store
    private val monitor = lab.monitor
    private val host = lab.host
    val peripherals = Peripherals(app)
    private val pcLink = PcLink { app.assets.open("pclink.html").readBytes() }
    private var job: Job? = null
    private var tone: Job? = null

    private val _state = MutableStateFlow(
        LabState(
            maker = Build.MANUFACTURER.replaceFirstChar { it.uppercase() }, model = Build.MODEL,
            hostSupported = host.supported, cables = store.cables, activeId = store.activeCable,
            guardOn = store.guardOn, guard = store.guard, phoneBestMbps = store.phoneBestMbps,
            designMah = monitor.designCapacityMah,
        )
    )
    val state: StateFlow<LabState> = _state

    private fun <T> bind(f: Flow<T>, set: LabState.(T) -> LabState) = viewModelScope.launch { f.collect { v -> _state.update { it.set(v) } } }

    init {
        bind(monitor.sample) { copy(sample = it) }
        bind(monitor.history) { copy(history = it) }
        bind(monitor.pc) { copy(pc = it) }
        bind(monitor.port) { copy(port = it) }
        bind(monitor.sessions) { copy(sessions = it) }
        bind(monitor.log) { copy(log = it) }
        bind(lab.advanced.access) { copy(access = it) }
        bind(pcLink.state) { copy(pcLink = it) }
        viewModelScope.launch {
            host.devices.collect { d ->
                val best = maxOf(store.phoneBestMbps, d.maxOfOrNull { it.link?.mbps ?: 0 } ?: 0)
                if (best != store.phoneBestMbps) store.phoneBestMbps = best
                _state.update { it.copy(devices = d, phoneBestMbps = best) }
            }
        }
        viewModelScope.launch {
            var seen = pcLink.state.value
            pcLink.state.collect { s ->
                if (s.downMBs != null && (s.downMBs != seen.downMBs || s.upMBs != seen.upMBs)) {
                    val name = record { it.copy(dataWires = true, pcDownMBs = s.downMBs, pcUpMBs = s.upMBs) }
                    _state.update {
                        it.copy(outcome = Outcome("Computer speed test done", listOfNotNull(
                            "Phone to computer: %.1f MB/s".format(s.downMBs), s.upMBs?.let { u -> "Computer to phone: %.1f MB/s".format(u) }, "Saved to $name.")))
                    }
                }
                seen = s
            }
        }
    }

    fun visible(on: Boolean) { monitor.screenVisible(on); if (on) { lab.advanced.refresh(); host.refresh() } else peripherals.hidePattern() }

    /** Screens, audio and network have no single change event, so the visible screen polls them. */
    suspend fun pollPeripherals() {
        while (true) {
            val (s, a, w) = withContext(Dispatchers.IO) {
                Triple(runCatching { peripherals.screens() }.getOrDefault(emptyList()), runCatching { peripherals.audio() }.getOrDefault(emptyList()), peripherals.ethernet())
            }
            _state.update { it.copy(screens = s, audio = a, wired = w) }
            delay(3_000)
        }
    }

    // Cables

    private fun setCables(c: List<Cable>, active: String? = _state.value.activeId) {
        store.cables = c; store.activeCable = active
        _state.update { it.copy(cables = c, activeId = active) }
    }

    fun addCable(name: String): Cable {
        val c = Cable(UUID.randomUUID().toString(), name.trim().ifEmpty { "Cable ${_state.value.cables.size + 1}" })
        setCables(_state.value.cables + c, c.id)
        return c
    }
    fun selectCable(id: String) = setCables(_state.value.cables, id)
    fun editCable(id: String, name: String, notes: String) = change(id) { it.copy(name = name.trim().ifEmpty { it.name }, notes = notes.trim()) }
    fun resetCable(id: String) = change(id) { Cable(it.id, it.name, it.notes) }
    fun deleteCable(id: String) = _state.value.cables.filter { it.id != id }.let { left ->
        setCables(left, _state.value.activeId.takeIf { a -> left.any { it.id == a } } ?: left.lastOrNull()?.id)
    }
    private fun change(id: String, f: (Cable) -> Cable) = setCables(_state.value.cables.map { if (it.id == id) f(it) else it })

    /** Saves evidence to the cable under test, creating one if needed. Returns its name. */
    private fun record(f: (Cable) -> Cable): String {
        val c = _state.value.active ?: addCable("")
        change(c.id) { f(it).copy(updatedMs = System.currentTimeMillis()) }
        return c.name
    }

    fun markChargeOnly() {
        val n = record { it.copy(dataWires = false) }
        _state.update { it.copy(outcome = Outcome("Marked as charge-only", listOf("Saved to $n. If data works later, a new check will correct this."))) }
    }

    // Tests

    private fun test(kind: TestKind, block: suspend () -> Outcome) {
        if (job?.isActive == true) return
        job = viewModelScope.launch {
            _state.update { it.copy(running = Running(kind, 0f, ""), outcome = null) }
            val out = try { block() } catch (e: CancellationException) { null } catch (e: Exception) { Outcome("${kind.title} stopped", listOf(e.message ?: "Something went wrong.")) }
            _state.update { it.copy(running = null, outcome = out) }
        }
    }
    private fun progress(p: Float, line: String) = _state.update { s -> s.copy(running = s.running?.copy(progress = p, line = line)) }
    fun cancel() { job?.cancel(); _state.update { it.copy(running = null) } }
    fun dismissOutcome() = _state.update { it.copy(outcome = null) }

    fun check() = test(TestKind.CHECK) {
        if (!_state.value.attached) return@test Outcome("Nothing is connected", listOf("Plug the cable into your phone and into a charger, computer or USB device, then try again."))
        // 30 seconds, because chargers and phones take several seconds to agree on a voltage.
        val seconds = if (_state.value.sample.plug.wired) 30 else 5
        val got = mutableListOf<Sample>()
        var drops = 0
        var sawPc = false
        coroutineScope {
            val events = launch { monitor.plugEvents.collect { if (!it) drops++ } }
            for (i in 0 until seconds) {
                delay(1_000)
                val s = _state.value
                got += s.sample
                sawPc = sawPc || s.pc.connected
                progress((i + 1f) / seconds, when {
                    s.sample.plug.wired -> s.sample.watts?.let { "%.1f W into the battery".format(it) } ?: "Reading power"
                    else -> "Reading ${s.farEnd}"
                })
            }
            events.cancel()
        }
        val s = _state.value
        val lines = mutableListOf<String>()
        val charge = if (got.any { it.plug.wired }) summarise(got.filter { it.plug.wired || it.plug == Plug.NONE }, drops) else null
        val port = s.port?.port
        val emarker = s.port?.typeC?.emarker
        val link = maxOf(s.devices.maxOfOrNull { it.link?.mbps ?: 0 } ?: 0, if (sawPc) s.port?.gadgetMbps ?: 0 else 0).takeIf { it > 0 }
        val data = when {
            sawPc || s.devices.isNotEmpty() -> true
            port?.warnings?.any { it.title == "No data wires" } == true -> false
            else -> null
        }
        val fell = s.devices.any { it.fellBack }
        val blameCable = fell && s.phoneBestMbps >= 5_000

        charge?.let { lines += "Charging: %.1f W on average, %.1f W at best (${it.rate.label.lowercase()}).".format(it.avgWatts, it.peakWatts); lines += it.caveats }
        if (charge == null && s.sample.plug.wired) lines += "Your phone doesn't report charging current, so power can't be measured."
        if (drops > 0) lines += "Power cut out $drops time(s)."
        when (data) {
            true -> lines += "Data wires work."
            false -> lines += "The phone found no data wires."
            null -> lines += "Data not tested: a charger can't show it. Repeat with a computer or USB device."
        }
        s.devices.forEach { d ->
            if (d.link != null) lines += "${d.name} is linked at ${d.link.label}."
            else if (!d.allowed) lines += "Allow access to ${d.name} on the Data tab to see its speed."
        }
        if (fell) lines += if (blameCable) "That device can do USB 3 but fell back to USB 2. This phone has done USB 3 before, so the cable or adapter is the limit."
            else "That device can do USB 3 but is running at USB 2. This phone hasn't made a USB 3 link yet, so it could be the phone or the cable."
        s.screens.firstOrNull()?.let { lines += "Video works: ${it.width} × ${it.height} at %.0f Hz.".format(it.hz) }
        port?.warnings?.forEach { lines += "${it.title}: ${it.detail}" }
        if (port?.wet == true) lines += "Moisture detected in the port."
        emarker?.let { lines += "Cable chip: rated ${it.watts} W, ${it.speed}." }

        val name = record { c ->
            c.copy(
                charge = charge ?: c.charge,
                dataWires = data ?: c.dataWires,
                bestLinkMbps = listOfNotNull(c.bestLinkMbps, link).maxOrNull(),
                fellBackToUsb2 = (c.fellBackToUsb2 || blameCable) && (link ?: 0) < 5_000,
                video = s.screens.firstOrNull()?.let { "${it.width} × ${it.height} at %.0f Hz".format(it.hz) } ?: c.video,
                ratedWatts = emarker?.watts ?: c.ratedWatts, ratedSpeed = emarker?.speed ?: c.ratedSpeed,
                portWarnings = if (port != null) port.warnings.filter { it.severe }.map { it.title } else c.portWarnings,
            )
        }
        lines += "Saved to $name."
        Outcome("Check complete", lines)
    }

    fun wiggle() = test(TestKind.WIGGLE) {
        if (!_state.value.attached) return@test Outcome("Nothing is connected", listOf("Plug the cable into a charger or device first."))
        val seconds = 20
        var power = 0; var usb = 0; var pc = 0
        coroutineScope {
            val a = launch { monitor.plugEvents.collect { if (!it) power++ } }
            val b = launch { var n = host.devices.value.size; host.devices.collect { if (it.size < n) usb++; n = it.size } }
            val c = launch { var on = monitor.pc.value.connected; monitor.pc.collect { if (on && !it.connected) pc++; on = it.connected } }
            for (i in 0 until seconds * 4) {
                delay(250)
                val d = maxOf(power, usb, pc)
                progress((i + 1f) / (seconds * 4), if (d == 0) "No dropouts so far" else "$d dropout${if (d == 1) "" else "s"}")
            }
            a.cancel(); b.cancel(); c.cancel()
        }
        val d = maxOf(power, usb, pc)
        val name = record { it.copy(wiggleSeconds = seconds, wiggleDrops = d) }
        Outcome(if (d == 0) "Solid connection" else "Lost contact $d time${if (d == 1) "" else "s"}",
            listOf(if (d == 0) "Nothing dropped out in $seconds seconds." else "Clean lint out of the phone's port with a wooden toothpick, phone switched off, then retry. If only this cable drops out, replace it.", "Saved to $name."))
    }

    fun testDrive(key: String) = test(TestKind.DRIVE) {
        val best = _state.value.devices.firstOrNull { it.key == key }
        val r = withContext(Dispatchers.IO) { host.testDrive(key) { p, v -> progress(p, "%.0f MB/s".format(v)) } }.getOrThrow()
        val name = record {
            it.copy(dataWires = true, readMBs = r.readMBs, dataErrors = r.errors,
                bestLinkMbps = listOfNotNull(it.bestLinkMbps, best?.link?.mbps).maxOrNull())
        }
        Outcome("Drive test done", listOfNotNull(
            "${r.model}, %.0f GB".format(r.capacityGb), "Read speed: %.0f MB/s".format(r.readMBs),
            if (r.errors == 0) "Every block read back the same twice." else "${r.errors} block(s) came back wrong. Don't trust this cable or drive with your files.",
            if (r.retries > 0) "${r.retries} transfer(s) had to be retried." else null,
            "Saved to $name.", "Unplug the drive and plug it back in to use it normally."))
    }

    fun testFolder(tree: Uri) = test(TestKind.FILE) {
        val r = withContext(Dispatchers.IO) { fileBench(getApplication(), tree) { p, v -> progress(p, "%.0f MB/s".format(v)) } }.getOrThrow()
        val usb = _state.value.devices.any { d -> d.interfaces.any { it.isStorage } }
        // Phone storage has nothing to do with the cable.
        val external = usb && !tree.toString().contains("primary%3A")
        val name = if (external) record { it.copy(dataWires = true, writeMBs = r.writeMBs, readMBs = maxOf(it.readMBs ?: 0f, r.readMBs), dataErrors = maxOf(it.dataErrors ?: 0, r.errors)) } else null
        Outcome("File copy test done", listOf(
            "Write: %.0f MB/s".format(r.writeMBs), "Read: %.0f MB/s. Android's cache can make this look faster than the cable.".format(r.readMBs),
            if (r.errors == 0) "All ${r.megabytes} MB matched." else "${r.errors} MB came back corrupted.",
            if (name != null) "Saved to $name." else "That folder isn't on a USB drive, so nothing was saved to the cable."))
    }

    fun togglePcLink() = if (pcLink.state.value.running) pcLink.stop() else pcLink.start()
    fun allow(key: String) = host.requestPermission(key)
    fun playTone(id: Int) { if (tone?.isActive != true) tone = viewModelScope.launch(Dispatchers.IO) { runCatching { peripherals.playTone(id) } } }

    // Safety

    fun setGuard(on: Boolean) {
        store.guardOn = on
        val ok = runCatching { GuardianService.set(getApplication(), on) }.isSuccess
        if (!ok) store.guardOn = false
        _state.update { it.copy(guardOn = on && ok) }
    }
    fun setGuardConfig(c: GuardConfig) { store.guard = c; _state.update { it.copy(guard = c) } }
    fun clearLog() = monitor.clearLog()
    fun requestAccess() = lab.advanced.request()

    override fun onCleared() { pcLink.stop(); peripherals.hidePattern() }
}
