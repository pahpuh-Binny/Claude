package io.github.pahpuhbinny.cablelab

import io.github.pahpuhbinny.cablelab.core.Cable
import io.github.pahpuhbinny.cablelab.core.GuardConfig
import io.github.pahpuhbinny.cablelab.core.Plug
import io.github.pahpuhbinny.cablelab.core.Sample
import io.github.pahpuhbinny.cablelab.core.Session
import io.github.pahpuhbinny.cablelab.device.Access
import io.github.pahpuhbinny.cablelab.device.Attached
import io.github.pahpuhbinny.cablelab.device.AudioOut
import io.github.pahpuhbinny.cablelab.device.LogEntry
import io.github.pahpuhbinny.cablelab.device.PcLinkState
import io.github.pahpuhbinny.cablelab.device.PcState
import io.github.pahpuhbinny.cablelab.device.PortReading
import io.github.pahpuhbinny.cablelab.device.Screen
import io.github.pahpuhbinny.cablelab.device.Wired

enum class TestKind(val title: String) {
    CHECK("Checking cable"), WIGGLE("Wiggle test"), DRIVE("Drive speed test"), FILE("File copy test")
}

data class Running(val kind: TestKind, val progress: Float, val line: String)
data class Outcome(val title: String, val lines: List<String>)

data class LabState(
    val maker: String = "", val model: String = "",
    val sample: Sample = Sample(), val history: List<Sample> = emptyList(),
    val pc: PcState = PcState(), val port: PortReading? = null, val access: Access = Access.OFF,
    val hostSupported: Boolean = true, val devices: List<Attached> = emptyList(),
    val screens: List<Screen> = emptyList(), val audio: List<AudioOut> = emptyList(), val wired: Wired? = null,
    val cables: List<Cable> = emptyList(), val activeId: String? = null,
    val sessions: List<Session> = emptyList(), val log: List<LogEntry> = emptyList(),
    val guardOn: Boolean = false, val guard: GuardConfig = GuardConfig(),
    val pcLink: PcLinkState = PcLinkState(), val phoneBestMbps: Int = 0, val designMah: Int? = null,
    val running: Running? = null, val outcome: Outcome? = null,
) {
    val active get() = cables.firstOrNull { it.id == activeId }

    /** Something is on the far end of a cable. */
    val attached get() = sample.plug.wired || devices.isNotEmpty() || pc.connected || screens.isNotEmpty()

    val farEnd: String
        get() = when {
            screens.isNotEmpty() -> "Display"
            devices.isNotEmpty() -> devices.first().name
            pc.connected -> "Computer"
            sample.plug.wired -> sample.plug.label
            else -> "Nothing"
        }
}

interface LabActions {
    fun check() {}
    fun wiggle() {}
    fun cancel() {}
    fun dismissOutcome() {}
    fun addCable(name: String) {}
    fun selectCable(id: String) {}
    fun editCable(id: String, name: String, notes: String) {}
    fun resetCable(id: String) {}
    fun deleteCable(id: String) {}
    fun markChargeOnly() {}
    fun allowDevice(key: String) {}
    fun testDrive(key: String) {}
    fun pickFolder() {}
    fun togglePcLink() {}
    fun toggleTestPattern(id: Int) {}
    fun playTone(id: Int) {}
    fun setGuard(on: Boolean) {}
    fun setGuardConfig(c: GuardConfig) {}
    fun clearLog() {}
    fun requestAccess() {}
    fun open(url: String) {}
    fun copy(text: String) {}
    fun share() {}
}
