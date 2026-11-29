package io.github.pahpuhbinny.multiview.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.MenuItem
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.google.android.material.button.MaterialButton
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import io.github.pahpuhbinny.multiview.R
import io.github.pahpuhbinny.multiview.car.Car
import io.github.pahpuhbinny.multiview.car.CarShareService
import io.github.pahpuhbinny.multiview.car.NetInfo
import io.github.pahpuhbinny.multiview.car.VaultCarItem
import io.github.pahpuhbinny.multiview.vault.GalleryPicker
import io.github.pahpuhbinny.multiview.vault.Vault
import io.github.pahpuhbinny.multiview.vault.VaultActivity

/**
 * Sends videos to a car (or any screen running Multiview Car): start sharing, see the PIN,
 * manage the playlist, and control what's playing.
 */
class CarActivity : AppCompatActivity() {

    private val main = Handler(Looper.getMainLooper())
    private lateinit var status: TextView
    private lateinit var statusLine: TextView
    private lateinit var toggle: MaterialButton
    private lateinit var pinCard: LinearLayout
    private lateinit var pinText: TextView
    private lateinit var addressText: TextView
    private lateinit var nowCard: LinearLayout
    private lateinit var nowTitle: TextView
    private lateinit var nowState: TextView
    private lateinit var nowBar: ProgressBar
    private lateinit var listBox: LinearLayout
    private lateinit var listHeader: TextView

    private val share get() = Car.share
    private val changed: () -> Unit = { runOnUiThread { refresh() } }
    private val tick = object : Runnable {
        override fun run() {
            refresh()
            main.postDelayed(this, 1000)
        }
    }

    private val askNotifications = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        title = getString(R.string.car)
        val dim = ContextCompat.getColor(this, R.color.text_dim)
        val text = ContextCompat.getColor(this, R.color.text)
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(12), dp(16), dp(24))
        }
        fun label(size: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
            textSize = size
            setTextColor(color)
            if (bold) typeface = Typeface.DEFAULT_BOLD
        }
        status = label(18f, text, true)
        statusLine = label(13f, dim)
        col.addView(status)
        col.addView(statusLine, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(12) })
        toggle = MaterialButton(this).apply { setOnClickListener { toggleSharing() } }
        col.addView(toggle, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52)))

        // PIN and where to find the phone
        pinCard = card()
        pinCard.addView(label(12f, dim).apply { this.text = "PIN for the car" })
        pinText = label(40f, text, true).apply {
            typeface = Typeface.MONOSPACE
            letterSpacing = 0.18f
            setPadding(0, dp(2), 0, dp(6))
        }
        pinCard.addView(pinText)
        addressText = label(13f, text)
        pinCard.addView(addressText)
        pinCard.addView(label(12f, dim).apply {
            this.text = "1. Connect the car to this phone's hotspot (or put both on the same Wi-Fi).\n" +
                "2. Open Multiview Car on the car and type the PIN.\n" +
                "3. Pick a video on the car, or tap Play below."
            setPadding(0, dp(8), 0, 0)
        })
        col.addView(pinCard, cardParams())

        // What's playing, with remote control
        nowCard = card()
        nowTitle = label(15f, text, true)
        nowState = label(12f, dim)
        nowBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply { max = 1000 }
        nowCard.addView(nowTitle)
        nowCard.addView(nowState)
        nowCard.addView(nowBar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(8)).apply { topMargin = dp(6) })
        val remote = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            setPadding(0, dp(8), 0, 0)
        }
        fun rbtn(label: String, action: () -> Unit) = MaterialButton(this, null, com.google.android.material.R.attr.materialButtonOutlinedStyle).apply {
            this.text = label
            textSize = 12f
            isAllCaps = false
            minWidth = 0
            minimumWidth = 0
            setPadding(dp(10), 0, dp(10), 0)
            setOnClickListener { action() }
            remote.addView(this, LinearLayout.LayoutParams(0, dp(44), 1f).apply { marginStart = dp(3); marginEnd = dp(3) })
        }
        rbtn("⏮") { share.command("prev") }
        rbtn("−30 s") { share.command("seekBy", -30_000) }
        rbtn("⏯") { share.command("toggle") }
        rbtn("+30 s") { share.command("seekBy", 30_000) }
        rbtn("⏭") { share.command("next") }
        nowCard.addView(remote)
        col.addView(nowCard, cardParams())

        // Playlist
        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(16), 0, dp(4))
        }
        listHeader = label(15f, text, true)
        header.addView(listHeader, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        header.addView(MaterialButton(this, null, com.google.android.material.R.attr.borderlessButtonStyle).apply {
            this.text = "Add saved videos"
            isAllCaps = false
            setOnClickListener { addSaved() }
        })
        header.addView(MaterialButton(this, null, com.google.android.material.R.attr.borderlessButtonStyle).apply {
            this.text = "Clear"
            isAllCaps = false
            setOnClickListener { share.clear() }
        })
        col.addView(header)
        listBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        col.addView(listBox)
        col.addView(label(12f, dim).apply {
            this.text = "Only watch while the car is parked. Multiview Car pauses the video when its GPS shows the car moving, but you are responsible for using it safely and legally.\n\n" +
                "Videos from websites can be added from the browser (the video button in the address bar, or press and hold a link to a video file). Streams (.m3u8) can't be sent directly: save them to the vault first."
            setPadding(0, dp(18), 0, 0)
        })
        setContentView(ScrollView(this).apply {
            setBackgroundColor(ContextCompat.getColor(this@CarActivity, R.color.bg))
            addView(col)
        })
        share.addListener(changed)
    }

    private fun card() = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        background = ContextCompat.getDrawable(this@CarActivity, R.drawable.bg_card)
        setPadding(dp(16), dp(14), dp(16), dp(14))
    }

    private fun cardParams() = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(12) }

    override fun onStart() {
        super.onStart()
        main.post(tick)
    }

    override fun onStop() {
        main.removeCallbacks(tick)
        super.onStop()
    }

    override fun onDestroy() {
        share.removeListener(changed)
        super.onDestroy()
    }

    private fun toggleSharing() {
        if (share.active) {
            CarShareService.stop(this)
        } else {
            if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                askNotifications.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
            CarShareService.start(this)
        }
        main.postDelayed({ refresh() }, 400)
    }

    private fun addSaved() {
        if (!Vault.isOpen) {
            MaterialAlertDialogBuilder(this)
                .setTitle("Open the vault first")
                .setMessage("Your saved videos are encrypted. Open the downloads vault (and unlock it) first, then choose videos to send.")
                .setPositiveButton("Open vault") { _, _ -> startActivity(Intent(this, VaultActivity::class.java)) }
                .setNegativeButton(R.string.cancel, null)
                .show()
            return
        }
        val vault = Vault.items()
        if (vault.isEmpty()) {
            toast("There are no saved videos yet")
            return
        }
        val onList = share.items().filterIsInstance<VaultCarItem>().map { it.id }.toSet()
        GalleryPicker.show(this, vault, onList) { chosen ->
            Car.syncVault(this, chosen)
            refresh()
        }
    }

    private fun refresh() {
        val active = share.active
        status.text = when {
            !active -> "Not sharing"
            share.connected() -> "Connected to the car"
            else -> "Waiting for the car"
        }
        statusLine.text = when {
            !active -> "Start sharing, then connect the car with the PIN."
            share.connected() -> "The car is watching your playlist."
            else -> "Open Multiview Car on the car and type the PIN."
        }
        toggle.text = if (active) "Stop sharing" else "Start sharing"
        pinCard.visibility = if (active) View.VISIBLE else View.GONE
        if (active) {
            pinText.text = share.pin.chunked(3).joinToString(" ")
            val addrs = NetInfo.addresses()
            addressText.text = if (addrs.isEmpty()) {
                "No hotspot or Wi-Fi found. Turn on your phone's hotspot, or join the same Wi-Fi as the car."
            } else {
                "This phone: " + addrs.joinToString("   ") { "${it.ip}:${Car.port} (${it.label})" }
            }
        }
        val st = share.status
        val connected = active && share.connected() && st != null
        nowCard.visibility = if (connected) View.VISIBLE else View.GONE
        if (connected) {
            val item = share.item(st!!.itemId)
            nowTitle.text = item?.title ?: "Nothing playing"
            nowState.text = when (st.state) {
                "playing" -> "Playing"
                "paused" -> "Paused"
                "loading" -> "Loading…"
                "ended" -> "Finished"
                "error" -> "Problem: " + st.message.ifEmpty { "couldn't play" }
                else -> st.state
            } + if (st.durationMs > 0) "   " + formatDuration(st.positionMs / 1000.0).ifEmpty { "0:00" } + " / " + formatDuration(st.durationMs / 1000.0) else ""
            nowBar.progress = if (st.durationMs > 0) (st.positionMs * 1000 / st.durationMs).toInt().coerceIn(0, 1000) else 0
        }

        val items = share.items()
        listHeader.text = "Playlist" + if (items.isEmpty()) "" else " (${items.size})"
        listBox.removeAllViews()
        if (items.isEmpty()) {
            listBox.addView(TextView(this).apply {
                text = "Nothing here yet. Add saved videos, or send a video from a web page."
                textSize = 13f
                setTextColor(ContextCompat.getColor(this@CarActivity, R.color.text_dim))
                setPadding(0, dp(6), 0, dp(6))
            })
        }
        for (it in items) {
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                background = ContextCompat.getDrawable(this@CarActivity, R.drawable.bg_card)
                setPadding(dp(14), dp(8), dp(6), dp(8))
                if (it.id == share.current) foreground = ContextCompat.getDrawable(this@CarActivity, R.drawable.bg_tile_focus)
            }
            val texts = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            texts.addView(TextView(this).apply {
                this.text = it.title
                textSize = 14f
                maxLines = 2
                ellipsize = android.text.TextUtils.TruncateAt.END
                setTextColor(ContextCompat.getColor(this@CarActivity, R.color.text))
            })
            texts.addView(TextView(this).apply {
                this.text = listOfNotNull(
                    formatDuration(it.durationMs / 1000.0).ifEmpty { null },
                    if (it is VaultCarItem) "Saved video" else "From a website",
                    if (it.id == share.current) "Playing now" else null,
                ).joinToString(" · ")
                textSize = 11f
                setTextColor(ContextCompat.getColor(this@CarActivity, R.color.text_dim))
            })
            row.addView(texts, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            row.addView(MaterialButton(this, null, com.google.android.material.R.attr.borderlessButtonStyle).apply {
                this.text = "Play"
                isAllCaps = false
                // On the video that's already chosen, "Play" starts it over.
                setOnClickListener { _ -> if (share.current == it.id) share.command("restart") else share.play(it.id) }
            })
            row.addView(MaterialButton(this, null, com.google.android.material.R.attr.borderlessButtonStyle).apply {
                this.text = "✕"
                contentDescription = getString(R.string.delete)
                minWidth = 0
                minimumWidth = dp(40)
                setOnClickListener { _ -> share.remove(it.id) }
            })
            listBox.addView(row, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(6) })
        }
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean {
        if (item.itemId == android.R.id.home) {
            finish()
            return true
        }
        return super.onOptionsItemSelected(item)
    }
}
