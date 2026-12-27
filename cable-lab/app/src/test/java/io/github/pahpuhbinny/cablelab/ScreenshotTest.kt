package io.github.pahpuhbinny.cablelab

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.pahpuhbinny.cablelab.core.*
import io.github.pahpuhbinny.cablelab.device.*
import io.github.pahpuhbinny.cablelab.ui.*
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Draws every tab with realistic data. Pictures land in build/screens. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w412dp-h2400dp-420dpi", application = android.app.Application::class)
class ScreenshotTest {
    @get:Rule val rule = createComposeRule()

    private val now = System.currentTimeMillis()
    private val samples = (0 until 120).map {
        Sample(now - (120 - it) * 1000L, Plug.AC, true, false, 42, 4120, (if (it < 8) it * 600 else 5400 + (it * 37) % 260), 33.4f, Health.GOOD, "Li-ion", 3000, 9000, 87, 2_100_000, 0, 52)
    }
    private val test = summarise(samples, 0)
    private val stick = UsbInterfaceInfo(0, 0, 8, 6, 0x50)
    private val best = Cable("1", "Black braided, 1 m", "Anker, marked 100W", test, true, 10_000, readMBs = 412f, writeMBs = 260f, dataErrors = 0, wiggleSeconds = 20, wiggleDrops = 0, updatedMs = now - 60_000)
    private val busy = LabState(
        maker = "Samsung", model = "SM-S948U", sample = samples.last(), history = samples, access = Access.SHIZUKU,
        port = PortReading(PortStatus("port0", true, "ufp", "sink", "device", "not detected", "enabled", supportsWarnings = true), null, 5000, "raw"),
        cables = listOf(best, Cable("2", "White, from drawer", charge = test!!.copy(avgWatts = 6.2f), dataWires = false, wiggleSeconds = 20, wiggleDrops = 3)),
        activeId = "1", guardOn = true, designMah = 5000, phoneBestMbps = 10_000,
        devices = listOf(Attached("k", "Extreme Pro", "SanDisk Corp.", 0x0781, 0x5588, "3.20", listOf(stick), true, LinkSpeed.HIGH, true, Capabilities(LinkSpeed.SUPER_PLUS, false, false))),
        sessions = listOf(Session(now - 5_400_000, now - 1_800_000, Plug.AC, 20, 85, 17f, 26f, 36f, "Black braided, 1 m", 100)),
        log = listOf(LogEntry(now - 900_000, "Battery getting hot: 40.2°C", "Take it out of its case or away from sunlight, or unplug.", false)),
    )
    private val fresh = LabState(maker = "Samsung", sample = Sample(now, Plug.USB, true, false, 36, 3860, 350, 29f, Health.GOOD, "Li-ion"))

    private fun shot(name: String, night: Boolean = false, content: @Composable () -> Unit) {
        rule.setContent { LabTheme(night, content) }
        val f = File("build/screens/$name.png"); f.parentFile!!.mkdirs()
        rule.waitForIdle()
        val view = (rule.onRoot().fetchSemanticsNode().root as ViewRootForTest).view
        val bmp = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        rule.runOnUiThread { view.draw(Canvas(bmp)) }
        f.outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    @Test fun check() = shot("check") { LabScreen(busy, object : LabActions {}) }
    @Test fun checkDark() = shot("check-dark", true) { LabScreen(busy.copy(activeId = "2"), object : LabActions {}) }
    @Test fun checkFresh() = shot("check-fresh", true) { LabScreen(fresh, object : LabActions {}) }
    @Test fun power() = shot("power") { LabScreen(busy, object : LabActions {}, Tab.POWER) }
    @Test fun data() = shot("data", true) { LabScreen(busy.copy(pcLink = PcLinkState(true, "http://192.168.42.129:8377", 38.2f, 35.1f)), object : LabActions {}, Tab.DATA) }
    @Test fun safety() = shot("safety") { LabScreen(busy, object : LabActions {}, Tab.SAFETY) }
    @Test fun cables() = shot("cables", true) { LabScreen(busy, object : LabActions {}, Tab.CABLES) }
    @Test fun setup() = shot("setup") { LabScreen(fresh, object : LabActions {}, startInSetup = true) }

    @Test @Config(qualifiers = "w360dp-h2400dp-420dpi", fontScale = 1.6f)
    fun largeText() = shot("large-text") { LabScreen(busy, object : LabActions {}) }

    @Test fun `buttons reach their actions`() {
        val hits = mutableListOf<String>()
        rule.setContent {
            LabTheme {
                LabScreen(busy, object : LabActions {
                    override fun check() { hits += "check" }
                    override fun testDrive(key: String) { hits += "drive $key" }
                })
            }
        }
        rule.onNodeWithText("Check cable").performClick()
        rule.onNodeWithText("Data").performClick()
        rule.onNodeWithText("Test drive speed").performClick()
        assertEquals("the drive test must ask first", listOf("check"), hits)
        rule.onNodeWithText("It's ejected, start").performClick()
        assertEquals(listOf("check", "drive k"), hits)
    }
}
