package io.github.pahpuhbinny.cablelab.device

import android.app.Presentation
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.hardware.display.DisplayManager
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Bundle
import android.os.SystemClock
import android.view.Display
import android.view.View
import kotlin.math.PI
import kotlin.math.sin

data class Screen(val id: Int, val name: String, val width: Int, val height: Int, val hz: Float, val hdr: Boolean, val modes: List<String>)
data class AudioOut(val id: Int, val name: String, val output: Boolean, val rates: List<Int>, val channels: Int, val bits: Int)
data class Wired(val upMbps: Int, val downMbps: Int, val name: String)

class Peripherals(private val ctx: Context) {
    private val dm = ctx.getSystemService(DisplayManager::class.java)
    private val am = ctx.getSystemService(AudioManager::class.java)
    private val cm = ctx.getSystemService(ConnectivityManager::class.java)
    private var presentation: Presentation? = null

    // The display type isn't public, but its description names it. Skips Wi-Fi displays and screen recorders.
    fun screens(): List<Screen> = dm.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION).filter { d ->
        d.displayId != Display.DEFAULT_DISPLAY && listOf("type WIFI", "type VIRTUAL", "type OVERLAY").none { it in d.toString() }
    }.map { d ->
        val m = d.mode
        @Suppress("DEPRECATION")
        val hdr = d.hdrCapabilities?.supportedHdrTypes?.isNotEmpty() == true
        Screen(d.displayId, d.name, m.physicalWidth, m.physicalHeight, m.refreshRate, hdr,
            d.supportedModes.sortedByDescending { it.physicalWidth.toLong() * it.physicalHeight * 1000 + it.refreshRate.toLong() }
                .map { "${it.physicalWidth} × ${it.physicalHeight} at %.0f Hz".format(it.refreshRate) }.distinct())
    }

    fun audio(): List<AudioOut> = am.getDevices(AudioManager.GET_DEVICES_ALL)
        .filter { it.type in setOf(AudioDeviceInfo.TYPE_USB_DEVICE, AudioDeviceInfo.TYPE_USB_HEADSET, AudioDeviceInfo.TYPE_USB_ACCESSORY) }
        .map { d ->
            AudioOut(d.id, d.productName.toString(), d.isSink, d.sampleRates.toList().sorted(), d.channelCounts.maxOrNull() ?: 2,
                d.encodings.maxOfOrNull {
                    when (it) {
                        AudioFormat.ENCODING_PCM_32BIT, AudioFormat.ENCODING_PCM_FLOAT -> 32
                        AudioFormat.ENCODING_PCM_24BIT_PACKED -> 24
                        else -> 16
                    }
                } ?: 16)
        }

    fun ethernet(): Wired? = runCatching {
        @Suppress("DEPRECATION")
        cm.allNetworks.firstNotNullOfOrNull { n ->
            val c = cm.getNetworkCapabilities(n) ?: return@firstNotNullOfOrNull null
            if (!c.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) null
            else Wired(c.linkUpstreamBandwidthKbps / 1000, c.linkDownstreamBandwidthKbps / 1000, cm.getLinkProperties(n)?.interfaceName ?: "eth")
        }
    }.getOrNull()

    /** Blocking. Plays a beep on the left, then the right. */
    fun playTone(id: Int) {
        val dev = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS).firstOrNull { it.id == id } ?: return
        val rate = 48_000; val n = rate * 2
        val pcm = ShortArray(n * 2)
        for (i in 0 until n) {
            val pos = i % rate
            // Short fades stop clicks.
            val env = minOf(pos, (rate * 0.7f).toInt() - pos, 960).coerceAtLeast(0) / 960f
            pcm[i * 2 + if (i < rate) 0 else 1] = (sin(2 * PI * 440 * i / rate) * 9000 * env).toInt().toShort()
        }
        val t = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(rate).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).build())
            .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(pcm.size * 2).build()
        try {
            t.write(pcm, 0, pcm.size); t.preferredDevice = dev; t.play(); Thread.sleep(2100)
        } finally {
            t.release()
        }
    }

    /** Shows or hides a moving test pattern on an external screen. [activity] must be an activity. */
    fun togglePattern(activity: Context, id: Int): Boolean {
        presentation?.let { it.dismiss(); presentation = null; return false }
        val d = dm.getDisplay(id) ?: return false
        return runCatching {
            presentation = object : Presentation(activity, d) {
                override fun onCreate(b: Bundle?) { super.onCreate(b); setContentView(Pattern(context)) }
            }.apply { setOnDismissListener { presentation = null }; show() }
        }.isSuccess
    }

    fun hidePattern() { presentation?.dismiss(); presentation = null }

    private class Pattern(c: Context) : View(c) {
        private val bars = intArrayOf(Color.WHITE, Color.YELLOW, Color.CYAN, Color.GREEN, Color.MAGENTA, Color.RED, Color.BLUE, Color.BLACK)
        private val p = Paint()
        private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
        override fun onDraw(c: Canvas) {
            val w = width.toFloat(); val h = height.toFloat()
            bars.forEachIndexed { i, col -> p.color = col; c.drawRect(w * i / 8, 0f, w * (i + 1) / 8, h * 0.6f, p) }
            for (i in 0 until 64) { val g = i * 255 / 63; p.color = Color.rgb(g, g, g); c.drawRect(w * i / 64, h * 0.6f, w * (i + 1) / 64, h * 0.75f, p) }
            p.color = Color.BLACK; c.drawRect(0f, h * 0.75f, w, h, p)
            p.color = Color.WHITE
            // A steady sweep: stutter or tearing shows a struggling link.
            val x = (SystemClock.uptimeMillis() % 2000) / 2000f * w
            c.drawRect(x, h * 0.75f, x + w / 60, h, p)
            text.textSize = h / 18
            c.drawText("Cable Lab  $width × $height at %.0f Hz".format(display.refreshRate), w * 0.03f, h * 0.9f, text)
            postInvalidateOnAnimation()
        }
    }
}
