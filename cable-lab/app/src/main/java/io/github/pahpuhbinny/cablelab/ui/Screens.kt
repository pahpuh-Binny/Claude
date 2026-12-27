package io.github.pahpuhbinny.cablelab.ui

import android.text.format.DateUtils
import androidx.activity.compose.BackHandler
import androidx.annotation.DrawableRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CenterAlignedTopAppBar
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.pahpuhbinny.cablelab.LabActions
import io.github.pahpuhbinny.cablelab.LabState
import io.github.pahpuhbinny.cablelab.R
import io.github.pahpuhbinny.cablelab.TestKind
import io.github.pahpuhbinny.cablelab.core.Cable
import io.github.pahpuhbinny.cablelab.core.ChargeRate
import io.github.pahpuhbinny.cablelab.core.Grade
import io.github.pahpuhbinny.cablelab.core.Plug
import io.github.pahpuhbinny.cablelab.core.className
import io.github.pahpuhbinny.cablelab.core.driversFor
import io.github.pahpuhbinny.cablelab.core.estimatedCapacityMah
import io.github.pahpuhbinny.cablelab.core.findings
import io.github.pahpuhbinny.cablelab.core.headline
import io.github.pahpuhbinny.cablelab.core.lanes
import io.github.pahpuhbinny.cablelab.core.lowPowerReasons
import io.github.pahpuhbinny.cablelab.core.pcModes
import io.github.pahpuhbinny.cablelab.core.phoneDrivers
import io.github.pahpuhbinny.cablelab.core.suspicion
import io.github.pahpuhbinny.cablelab.core.videoGbps
import io.github.pahpuhbinny.cablelab.device.Access
import io.github.pahpuhbinny.cablelab.device.Attached
import io.github.pahpuhbinny.cablelab.device.PcLink
import io.github.pahpuhbinny.cablelab.device.duration

enum class Tab(val label: String, @param:DrawableRes val icon: Int) {
    CHECK("Check", R.drawable.ic_usb), POWER("Power", R.drawable.ic_bolt), DATA("Data", R.drawable.ic_data),
    SAFETY("Safety", R.drawable.ic_shield), CABLES("Cables", R.drawable.ic_list),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LabScreen(s: LabState, a: LabActions, start: Tab = Tab.CHECK, startInSetup: Boolean = false) {
    var tab by rememberSaveable { mutableStateOf(start) }
    var setup by rememberSaveable { mutableStateOf(startInSetup) }
    BackHandler(setup || tab != Tab.CHECK) { if (setup) setup = false else tab = Tab.CHECK }
    Scaffold(
        topBar = {
            CenterAlignedTopAppBar(
                title = { Text(if (setup) "Setup and limits" else if (tab == Tab.CHECK) "Cable Lab" else tab.label, style = MaterialTheme.typography.titleLarge) },
                navigationIcon = { if (setup) IconButton({ setup = false }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } },
                actions = {
                    if (!setup) {
                        if (tab == Tab.CABLES) IconButton(a::share) { Icon(Icons.Default.Share, "Share report") }
                        IconButton({ setup = true }) { Icon(Icons.Default.Settings, "Setup and limits") }
                    }
                },
            )
        },
        bottomBar = {
            if (!setup) NavigationBar {
                Tab.entries.forEach { t ->
                    NavigationBarItem(tab == t, { tab = t }, { Icon(painterResource(t.icon), null) }, label = { Text(t.label, maxLines = 1, overflow = TextOverflow.Ellipsis) })
                }
            }
        },
    ) { pad ->
        Box(Modifier.padding(pad).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            key(tab, setup) {
                Column(
                    Modifier.widthIn(max = 640.dp).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    if (setup) SetupTab(s, a) else when (tab) {
                        Tab.CHECK -> CheckTab(s, a)
                        Tab.POWER -> PowerTab(s)
                        Tab.DATA -> DataTab(s, a)
                        Tab.SAFETY -> SafetyTab(s, a)
                        Tab.CABLES -> CablesTab(s, a)
                    }
                }
            }
        }
    }
    s.running?.let { r ->
        AlertDialog(
            onDismissRequest = {},
            title = { Text(r.kind.title) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    Text(when (r.kind) {
                        TestKind.CHECK -> "Leave the cable still."
                        TestKind.WIGGLE -> "Gently bend and twist the cable near both plugs."
                        TestKind.DRIVE -> "Reading from the drive. Nothing on it is changed."
                        TestKind.FILE -> "Writing a temporary file, then reading it back."
                    })
                    LinearProgressIndicator({ r.progress }, Modifier.fillMaxWidth())
                    Text(r.line, style = MaterialTheme.typography.headlineSmall)
                }
            },
            // A drive read can't be cut short safely, and it only lasts a few seconds.
            confirmButton = { if (r.kind == TestKind.CHECK || r.kind == TestKind.WIGGLE) TextButton(a::cancel) { Text("Stop") } },
        )
    }
    s.outcome?.let { o ->
        AlertDialog(
            onDismissRequest = a::dismissOutcome,
            title = { Text(o.title) },
            text = { Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) { o.lines.forEach { Text(it) } } },
            confirmButton = { TextButton(a::dismissOutcome) { Text("Done") } },
        )
    }
}

@Composable
private fun SecondaryButton(onClick: () -> Unit, enabled: Boolean = true, content: @Composable RowScope.() -> Unit) =
    OutlinedButton(onClick, enabled = enabled, colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.primary), content = content)

// ---- Check ----

@Composable
private fun CheckTab(s: LabState, a: LabActions) {
    val cable = s.active ?: Cable("", "New cable")
    CablePicker(s, a)
    Panel {
        CableDiagram(lanes(cable), s.farEnd, s.attached)
        Rule()
        Text(headline(cable), style = MaterialTheme.typography.headlineSmall)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(watts(s), style = MaterialTheme.typography.titleLarge)
                Note(if (s.sample.plug == Plug.NONE) "Not charging" else "Going into the battery now")
            }
            Button(a::check, enabled = s.running == null, modifier = Modifier.heightIn(min = 52.dp)) { Text("Check cable") }
        }
    }
    s.port?.port?.takeIf { it.wet }?.let { Alarm("Moisture in the USB port", "Unplug the cable and let the port dry.") }
    s.devices.mapNotNull { suspicion(it.interfaces) }.firstOrNull()?.let { Alarm("Suspicious USB device", it) }
    Panel("What we know about it") {
        findings(cable).forEachIndexed { i, f -> if (i > 0) Rule(); FindingRow(f) }
    }
    Panel("Test the connection") {
        Note("Finds loose plugs and broken wires. Start it, then gently bend the cable near each end for 20 seconds.")
        SecondaryButton(a::wiggle, enabled = s.running == null) { Text("Start wiggle test") }
    }
}

private fun watts(s: LabState) = s.sample.watts?.let { "%.1f W".format(it) } ?: "No reading"

@Composable
private fun Alarm(title: String, text: String) = Panel {
    Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        GradeIcon(Grade.BAD)
        Column { Text(title, style = MaterialTheme.typography.titleMedium); Note(text) }
    }
}

@Composable
private fun CablePicker(s: LabState, a: LabActions) {
    var open by remember { mutableStateOf(false) }
    var adding by remember { mutableStateOf(false) }
    Box {
        Surface(color = MaterialTheme.colorScheme.background, onClick = { if (s.cables.isEmpty()) adding = true else open = true }) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Note("Cable being tested")
                    Text(s.active?.name ?: "Name this cable", style = MaterialTheme.typography.titleLarge)
                }
                Icon(Icons.Default.ArrowDropDown, "Choose cable")
            }
        }
        DropdownMenu(open, { open = false }) {
            s.cables.forEach { c -> DropdownMenuItem({ Text(c.name) }, { a.selectCable(c.id); open = false }) }
            DropdownMenuItem({ Text("Add a cable", color = MaterialTheme.colorScheme.primary) }, { open = false; adding = true })
        }
    }
    if (adding) NameDialog("Add a cable", "", null, { adding = false }) { n, _ -> a.addCable(n); adding = false }
}

@Composable
private fun NameDialog(title: String, name: String, notes: String?, close: () -> Unit, save: (String, String) -> Unit) {
    var n by rememberSaveable { mutableStateOf(name) }
    var t by rememberSaveable { mutableStateOf(notes ?: "") }
    AlertDialog(
        onDismissRequest = close, title = { Text(title) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(n, { n = it }, label = { Text("Name") }, placeholder = { Text("Black 1 m, bedside") }, singleLine = true)
                if (notes != null) OutlinedTextField(t, { t = it }, label = { Text("Notes") }, placeholder = { Text("Brand, length, markings") })
            }
        },
        confirmButton = { TextButton({ save(n, t) }) { Text("Save") } },
        dismissButton = { TextButton(close) { Text("Cancel") } },
    )
}

// ---- Power ----

@Composable
private fun PowerTab(s: LabState) {
    val b = s.sample
    val w = b.watts
    Panel {
        Note(if (b.plug == Plug.NONE) "Running on battery" else "${b.plug.label}, power into the battery")
        Text(watts(s), style = MaterialTheme.typography.displayLarge)
        if (w != null && b.plug != Plug.NONE) Text(ChargeRate.of(w).label, style = MaterialTheme.typography.titleMedium)
        if (b.plug != Plug.NONE && (w ?: 99f) < 15f) lowPowerReasons(b).forEach { Note(it) }
        WattChart(s.history)
        Fact("Battery voltage", "%.2f V".format(b.millivolts / 1000f))
        Fact("Current", b.milliamps?.let { "$it mA" } ?: "Not reported")
        if (b.offerWatts != null) Fact("Charger limit", "%.1f W (%.1f V, %.2f A)".format(b.offerWatts, b.offerMillivolts!! / 1000f, b.offerMilliamps!! / 1000f))
        b.minutesToFull?.let { Fact("Full in", duration(it)) }
        Note("This is what reaches the battery. The phone uses some of the charger's power first, so a wall meter reads higher.")
    }
    s.port?.typeC?.let { t ->
        if (t.offers.isNotEmpty()) Panel("What this charger offers") {
            t.offers.forEach { Fact("%.1f V, %.2f A".format(it.millivolts / 1000f, it.milliamps / 1000f), "%.0f W, ${it.kind.lowercase()}".format(it.watts)) }
        }
        if (t.emarker != null) Panel("Cable chip") {
            Fact("Rated power", "${t.emarker.watts} W (${t.emarker.amps} A)")
            Fact("Rated speed", t.emarker.speed)
        }
    }
    Panel("Battery") {
        Fact("Charge", "${b.level}%")
        Fact("Temperature", "%.1f°C / %.0f°F".format(b.tempC, b.tempC * 9 / 5 + 32))
        Fact("Condition", b.health.label)
        if (b.technology.isNotEmpty()) Fact("Type", b.technology)
        b.cycles?.let { Fact("Charge cycles", "$it") }
        val est = estimatedCapacityMah(b)
        if (est != null) Fact("Holds about", "$est mAh")
        s.designMah?.let { d ->
            Fact("When new", "$d mAh")
            if (est != null) Fact("Health estimate", "${(est * 100 / d).coerceAtMost(100)}%")
        }
        if (est != null) Note("The estimate comes from the battery's own counter. It is most reliable above 50% charge.")
    }
    Panel("Charging history") {
        if (s.sessions.isEmpty()) Note("Each charge over a minute long is recorded while the app is open or the guardian is on.")
        s.sessions.asReversed().take(15).forEachIndexed { i, x ->
            if (i > 0) Rule()
            Column {
                Text("${x.startLevel}% to ${x.endLevel}% in ${duration(x.minutes)}", style = MaterialTheme.typography.titleMedium)
                Note("%.1f W average, %.1f W peak, up to %.0f°C".format(x.avgWatts, x.peakWatts, x.maxTemp))
                Note(listOfNotNull(x.plug.label, x.cable, DateUtils.getRelativeTimeSpanString(x.startMs).toString()).joinToString(", "))
            }
        }
    }
}

// ---- Data ----

@Composable
private fun DataTab(s: LabState, a: LabActions) {
    ComputerPanel(s, a)
    Panel("Devices plugged into the phone") {
        when {
            !s.hostSupported -> Note("This phone can't host USB devices.")
            s.devices.isEmpty() -> Note("Connect a drive, hub, keyboard or other device through the cable you're testing. A USB 3 drive is best, because it shows the cable's top speed.")
        }
        s.devices.forEachIndexed { i, d -> if (i > 0) Rule(); DeviceCard(d, s, a) }
    }
    Panel("File copy test") {
        Note("Pick a folder on a USB drive. The app writes up to 256 MB there, checks every byte, then deletes it.")
        SecondaryButton(a::pickFolder, enabled = s.running == null) { Text("Choose a folder") }
    }
    Panel("Display") {
        if (s.screens.isEmpty()) Note("Connect a USB-C monitor, dock or HDMI adapter to test video.")
        s.screens.forEach { d ->
            Text(d.name, style = MaterialTheme.typography.titleMedium)
            Fact("Now showing", "${d.width} × ${d.height} at %.0f Hz".format(d.hz))
            Fact("HDR", if (d.hdr) "Supported" else "No")
            Fact("Bandwidth in use", "About %.1f Gbps".format(videoGbps(d.width, d.height, d.hz)))
            Expandable("${d.modes.size} supported modes") { d.modes.forEach { Note(it) } }
            SecondaryButton({ a.toggleTestPattern(d.id) }) { Text("Show or hide test pattern") }
        }
        s.port?.port?.takeIf { it.dpPartner != null }?.let { p ->
            Fact("Display side", p.dpPartner!!); Fact("Cable", p.dpCable ?: "unknown")
            if ((p.dpLanes ?: 0) > 0) Fact("Lanes", "${p.dpLanes}")
            if (p.dpTraining == "failure") Note("Link training failed. The cable probably can't carry this resolution.")
        }
    }
    Panel("Audio") {
        if (s.audio.isEmpty()) Note("Connect USB-C earphones or a USB audio adapter to test sound.")
        s.audio.forEach { d ->
            Text(d.name + if (d.output) "" else " (microphone)", style = MaterialTheme.typography.titleMedium)
            Fact("Quality", (d.rates.lastOrNull()?.let { "up to ${it / 1000f} kHz, " } ?: "") + "${d.bits}-bit, ${d.channels} channel")
            if (d.output) SecondaryButton({ a.playTone(d.id) }) { Text("Beep left, then right") }
        }
    }
    s.wired?.let { w -> Panel("Wired network") { Fact("Link", "${maxOf(w.downMbps, w.upMbps)} Mbps"); Fact("Interface", w.name) } }
}

@Composable
private fun ComputerPanel(s: LabState, a: LabActions) = Panel("Computer") {
    when {
        s.pc.connected -> {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                GradeIcon(Grade.GOOD)
                Text("Connected, so the data wires work", style = MaterialTheme.typography.titleMedium)
            }
            s.port?.gadgetMbps?.let { Fact("Link speed", if (it >= 1000) "${it / 1000} Gbps" else "$it Mbps") }
            if (s.pc.modes.isEmpty()) Note("The phone is charging only. Pull down your notifications and tap the USB one to choose file transfer.")
            Note("If you meant to plug into a plain charger, this one is talking to your phone. Keep the phone locked and don't approve any prompt.")
        }
        s.sample.plug == Plug.USB -> {
            Text("Power, but no data connection", style = MaterialTheme.typography.titleMedium)
            Note("If this is a computer that's switched on, the cable has no working data wires. If it's a charger or battery pack, this is normal.")
            SecondaryButton(a::markChargeOnly) { Text("It is a computer") }
        }
        else -> Note("Plug into a computer to check the cable's data wires.")
    }
    Rule()
    Text("Speed test with a computer", style = MaterialTheme.typography.titleMedium)
    val l = s.pcLink
    if (!l.running) Note("Your phone serves a small test page over the cable. Nothing to install on the computer.")
    else {
        l.error?.let { Note(it) }
        if (l.usbUrl != null) {
            Note("On the computer, open this address in a browser:")
            Text(l.usbUrl, style = MaterialTheme.typography.headlineSmall, color = MaterialTheme.colorScheme.primary, modifier = Modifier.clickable(onClickLabel = "Copy") { a.copy(l.usbUrl) })
        } else {
            Text("Waiting for USB tethering", style = MaterialTheme.typography.titleMedium)
            Note("On your phone, open Settings, Connections, Mobile Hotspot and Tethering, and turn on USB tethering. While it's on, the computer may use your mobile data.")
        }
        Expandable("Use USB debugging instead") {
            val cmd = "adb forward tcp:${PcLink.PORT} tcp:${PcLink.PORT}"
            Note("Run this on the computer, then open http://localhost:${PcLink.PORT}. ADB adds overhead, so tethering gives truer numbers.")
            Code(cmd, a)
        }
        l.downMBs?.let { Fact("Phone to computer", "%.1f MB/s".format(it)) }
        l.upMBs?.let { Fact("Computer to phone", "%.1f MB/s".format(it)) }
    }
    SecondaryButton(a::togglePcLink) { Text(if (l.running) "Stop" else "Start") }
    Rule()
    Expandable("Drivers for your computer") {
        Note("Most uses need no driver. Windows needs one only for USB debugging, flashing and some phone tools.")
        phoneDrivers(s.maker).forEach { l -> TextButton({ a.open(l.url) }) { Text(l.label) } }
        val on = s.pc.modes
        pcModes.sortedByDescending { it.key in on }.forEach { m ->
            Rule()
            Text(m.name + if (m.key in on) " (on now)" else "", style = MaterialTheme.typography.titleMedium)
            Fact("Windows", m.windows); Fact("Mac", m.mac); Fact("Linux", m.linux)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DeviceCard(d: Attached, s: LabState, a: LabActions) = Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
    var confirm by remember { mutableStateOf(false) }
    Text(d.name, style = MaterialTheme.typography.titleMedium)
    Note(listOfNotNull(d.maker, "ID %04x:%04x".format(d.vid, d.pid)).joinToString(", "))
    suspicion(d.interfaces)?.let { Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) { GradeIcon(Grade.BAD); Text(it) } }
    if (d.link != null) {
        Fact("Linked at", "${d.link.label}, ${d.link.generation}")
        d.capable?.let { Fact("Device can do", it.best.label) }
        if (d.fellBack) Note(
            if (s.phoneBestMbps >= 5_000) "Something is holding it back to USB 2. This phone has done USB 3 before, so suspect the cable or adapter."
            else "It's running at USB 2. Plug the device straight into the phone: if it then links faster, the cable is the limit."
        )
    } else Fact("USB version", d.usbVersion)
    d.descriptors?.let { Fact("Power it asks for", if (it.selfPowered) "Has its own power" else "${it.maxPowerMa} mA") }
    driversFor(d.vid, d.pid, d.interfaces).forEach { Fact(it.role, it.support.label); Note(it.android) }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (!d.allowed) Button({ a.allowDevice(d.key) }) { Text("Allow, to read its speed") }
        else if (d.isDrive) Button({ confirm = true }, enabled = s.running == null) { Text("Test drive speed") }
    }
    Expandable("Details and computer drivers") {
        Fact("USB version", d.usbVersion)
        d.serial?.let { Fact("Serial number", it) }
        if (d.link != null) Fact("Speed source", if (d.linkFromKernel) "Android kernel" else "Device descriptors")
        d.interfaces.distinctBy { Triple(it.number, it.alt, it.cls) }.forEach { Fact("Interface ${it.number}" + if (it.alt > 0) ", alt ${it.alt}" else "", className(it.cls, it.sub, it.proto)) }
        driversFor(d.vid, d.pid, d.interfaces).forEach { x ->
            Rule()
            Fact("${x.role} on Windows", x.windows)
            x.kernelDriver?.let { Fact("Linux driver", it) }
            x.link?.let { l -> TextButton({ a.open(l.url) }) { Text(l.label) } }
        }
    }
    if (confirm) AlertDialog(
        onDismissRequest = { confirm = false }, title = { Text("Eject the drive first") },
        text = { Text("In your notifications, tap Eject on the USB drive, but leave it plugged in. The test only reads, but the drive disconnects from Android while it runs, which could damage a file that is still being saved.") },
        confirmButton = { TextButton({ confirm = false; a.testDrive(d.key) }) { Text("It's ejected, start") } },
        dismissButton = { TextButton({ confirm = false }) { Text("Cancel") } },
    )
}

@Composable
private fun Code(text: String, a: LabActions) = Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = MaterialTheme.shapes.small, onClick = { a.copy(text) }) {
    Column(Modifier.fillMaxWidth().padding(12.dp)) {
        Text(text, fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.bodyMedium)
        Note("Tap to copy")
    }
}

// ---- Safety ----

@Composable
private fun SafetyTab(s: LabState, a: LabActions) {
    val b = s.sample
    val g = s.guard
    Panel {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            Column(Modifier.weight(1f)) {
                Text("Charging guardian", style = MaterialTheme.typography.titleLarge)
                Note(if (s.guardOn) "Watching, even when the app is closed" else "Off")
            }
            Switch(s.guardOn, a::setGuard)
        }
        Note("Warns about heat, battery faults, a charger that can't keep up and a connection that keeps dropping. It can alert you but can't cut the power, so unplug if an alarm sounds.")
    }
    Panel("Right now") {
        val hot = when { b.tempC >= g.dangerTemp -> Grade.BAD; b.tempC >= g.warnTemp -> Grade.WARN; else -> Grade.GOOD }
        Check(hot, "Battery temperature", "%.1f°C / %.0f°F".format(b.tempC, b.tempC * 9 / 5 + 32))
        Check(if (b.health.name == "GOOD") Grade.GOOD else if (b.health.name == "UNKNOWN") Grade.UNKNOWN else Grade.BAD, "Battery controller", b.health.label)
        Check(if (b.thermal >= 3) Grade.BAD else if (b.thermal > 0) Grade.WARN else Grade.GOOD, "Phone heat level",
            listOf("Normal", "Slightly warm", "Warm, slowing down", "Hot", "Very hot", "Emergency", "Shutting down").getOrElse(b.thermal) { "Unknown" })
        val p = s.port?.port
        Check(when (p?.moisture) { "detected" -> Grade.BAD; "not detected" -> Grade.GOOD; else -> Grade.UNKNOWN }, "Moisture in port",
            when (p?.moisture) { null -> "Needs advanced access"; "detected" -> "Detected"; "not detected" -> "Dry"; else -> "Not reported by this phone" })
        if (p != null) {
            if (p.warnings.isEmpty()) Check(if (p.supportsWarnings) Grade.GOOD else Grade.UNKNOWN, "Cable and charger rules", if (p.supportsWarnings) "No warnings" else "Not reported by this phone")
            p.warnings.forEach { w -> Check(if (w.severe) Grade.BAD else Grade.WARN, w.title, w.detail) }
        }
    }
    Panel("Alarm settings") {
        Slide("Warn at", g.warnTemp, 35..44, { "$it°C" }) { a.setGuardConfig(g.copy(warnTemp = it, dangerTemp = maxOf(g.dangerTemp, it + 1))) }
        Slide("Sound the alarm at", g.dangerTemp, 40..50, { "$it°C" }) { a.setGuardConfig(g.copy(dangerTemp = it, warnTemp = minOf(g.warnTemp, it - 1))) }
        Slide("Tell me when charged to", if (g.chargeLimit == 0) 105 else g.chargeLimit, 50..105, { if (it > 100) "Off" else "$it%" }, 5) { a.setGuardConfig(g.copy(chargeLimit = if (it > 100) 0 else it)) }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Loud alarm for danger", Modifier.weight(1f)); Switch(g.soundAlarm, { a.setGuardConfig(g.copy(soundAlarm = it)) })
        }
    }
    Panel("Alerts") {
        if (s.log.isEmpty()) Note("Nothing to report.")
        s.log.asReversed().take(20).forEachIndexed { i, e ->
            if (i > 0) Rule()
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                GradeIcon(if (e.severe) Grade.BAD else Grade.WARN)
                Column { Text(e.title, style = MaterialTheme.typography.titleMedium); Note(e.detail); Note(DateUtils.getRelativeTimeSpanString(e.timeMs).toString()) }
            }
        }
        if (s.log.isNotEmpty()) TextButton(a::clearLog) { Text("Clear") }
    }
}

@Composable
private fun Check(g: Grade, name: String, value: String) = Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
    GradeIcon(g)
    Column { Text(name, style = MaterialTheme.typography.titleMedium); Note(value) }
}

@Composable
private fun Slide(name: String, value: Int, range: IntRange, show: (Int) -> String, step: Int = 1, set: (Int) -> Unit) = Column {
    var v by remember(value) { mutableStateOf(value.toFloat()) }
    fun snap() = range.first + Math.round((v - range.first) / step) * step
    Row { Text(name, Modifier.weight(1f)); Text(show(snap()), style = MaterialTheme.typography.titleMedium) }
    Slider(v, { v = it }, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, valueRange = range.first.toFloat()..range.last.toFloat(),
        onValueChangeFinished = { set(snap()) })
}

// ---- Cables ----

@Composable
private fun CablesTab(s: LabState, a: LabActions) {
    var adding by remember { mutableStateOf(false) }
    Button({ adding = true }, Modifier.fillMaxWidth().heightIn(min = 52.dp)) { Text("Add a cable") }
    if (adding) NameDialog("Add a cable", "", null, { adding = false }) { n, _ -> a.addCable(n); adding = false }
    if (s.cables.isEmpty()) Panel { Note("Add each of your cables, test them one by one, and see which are worth keeping.") }
    val ranked = s.cables.filter { it.charge != null }.sortedByDescending { it.charge!!.avgWatts }
    if (ranked.size > 1) Panel("Fastest charging") {
        val top = ranked.first().charge!!.avgWatts.coerceAtLeast(0.1f)
        ranked.forEach { c ->
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row { Text(c.name, Modifier.weight(1f)); Text("%.1f W".format(c.charge!!.avgWatts), style = MaterialTheme.typography.titleMedium) }
                LinearProgressIndicator({ (c.charge!!.avgWatts / top).coerceIn(0f, 1f) }, Modifier.fillMaxWidth(), gapSize = 0.dp, drawStopIndicator = {})
            }
        }
        Note("Only fair if you used the same charger with a similar battery level each time.")
    }
    s.cables.asReversed().forEach { c -> key(c.id) { CableCard(c, c.id == s.activeId, a) } }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CableCard(c: Cable, active: Boolean, a: LabActions) = Panel {
    var editing by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    Column {
        Text(c.name, style = MaterialTheme.typography.titleLarge)
        Text(headline(c))
        if (c.notes.isNotEmpty()) Note(c.notes)
        Note(listOfNotNull(if (active) "Being tested" else null, if (c.updatedMs > 0) "${if (active) "tested" else "Tested"} ${DateUtils.getRelativeTimeSpanString(c.updatedMs)}" else null).joinToString(", "))
    }
    Expandable("All results") {
        findings(c).forEach { FindingRow(it) }
        c.charge?.let {
            Fact("Steadiness", if (it.steady) "Steady" else "Varies by %.0f%%".format(it.ripplePct))
            Fact("Battery when tested", "${it.startLevel}%, ${it.plug.label.lowercase()}")
            it.offerWatts?.let { w -> Fact("Charger limit", "%.1f W".format(w)) }
            if (it.tempRise >= 1) Fact("Warmed the battery by", "%.1f°C".format(it.tempRise))
        }
        listOf("Drive read" to c.readMBs, "Drive write" to c.writeMBs, "Phone to computer" to c.pcDownMBs, "Computer to phone" to c.pcUpMBs)
            .forEach { (k, v) -> if (v != null) Fact(k, "%.1f MB/s".format(v)) }
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (!active) SecondaryButton({ a.selectCable(c.id) }) { Text("Test this one") }
        TextButton({ editing = true }) { Text("Edit") }
        TextButton({ a.resetCable(c.id) }) { Text("Clear results") }
        TextButton({ deleting = true }) { Text("Delete", color = MaterialTheme.colorScheme.error) }
    }
    if (editing) NameDialog("Edit cable", c.name, c.notes, { editing = false }) { n, t -> a.editCable(c.id, n, t); editing = false }
    if (deleting) AlertDialog(
        onDismissRequest = { deleting = false }, title = { Text("Delete ${c.name}?") }, text = { Text("Its test results will be lost.") },
        confirmButton = { TextButton({ deleting = false; a.deleteCable(c.id) }) { Text("Delete", color = MaterialTheme.colorScheme.error) } },
        dismissButton = { TextButton({ deleting = false }) { Text("Cancel") } },
    )
}

// ---- Setup ----

@Composable
private fun SetupTab(s: LabState, a: LabActions) {
    Panel("Advanced access") {
        Text(s.access.label, style = MaterialTheme.typography.titleMedium)
        Note("Android hides its USB-C diagnostics from ordinary apps. Turning this on can add moisture detection, missing data wires, flaky connection warnings, computer link speed and display cable status. What appears depends on your phone.")
        when (s.access) {
            Access.SHIZUKU_READY -> Button(a::requestAccess) { Text("Allow through Shizuku") }
            Access.OFF -> {
                Text("With Shizuku, no computer needed", style = MaterialTheme.typography.titleMedium)
                Note("1. Install Shizuku, a free app.\n2. Follow its steps to start it with wireless debugging.\n3. Come back here and allow access.\nYou'll need to start Shizuku again after each restart.")
                SecondaryButton({ a.open("https://shizuku.rikka.app/") }) { Text("Get Shizuku") }
                Text("With a computer, once", style = MaterialTheme.typography.titleMedium)
                Note("Turn on USB debugging and run this command. It lasts until you uninstall the app.")
                Code("adb shell pm grant io.github.pahpuhbinny.cablelab android.permission.DUMP", a)
            }
            else -> s.port?.let { r ->
                if (r.port == null) Note("Access works, but this phone returned no USB-C port details.")
                else {
                    Fact("Port", r.port.id); Fact("Power role", r.port.powerRole); Fact("Data role", r.port.dataRole)
                    Fact("Data lines", r.port.dataStatus); Fact("Power limited", if (r.port.powerLimited) "Yes" else "No")
                }
                Expandable("Raw system output") {
                    SecondaryButton({ a.copy(r.raw) }) { Text("Copy all") }
                    SelectionContainer { Text(r.raw.take(6000), fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.labelMedium) }
                }
            }
        }
    }
    Panel("What a phone can't measure") {
        Note("Charger output. Phones only measure power reaching the battery, not voltage at the plug.")
        Note("Cable resistance. That needs a USB meter. Comparing two cables on the same charger is the best a phone can do.")
        Note("Cable chip ratings, on most phones. The chip can be read, but makers rarely let apps see it.")
        Note("Speed beyond the slowest part. A USB 2 drive can't prove a cable does USB 3.")
        Note("A safe result means nothing bad was seen, not that a charger is certified.")
    }
    Panel("How to test a cable fully") {
        Note("1. Charge from your fastest charger with the battery below 60%, and tap Check cable.")
        Note("2. Plug into a computer and check again to prove the data wires.")
        Note("3. Attach a USB 3 drive through the cable, allow access and check again for top speed.")
        Note("4. Connect a USB-C display if you have one.")
        Note("5. Run the wiggle test.")
    }
    Panel("About") {
        Note("Free, no ads, no tracking. Your results stay on this phone. USB device names come from the USB ID database at linux-usb.org.")
    }
}
