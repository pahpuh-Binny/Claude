package io.github.pahpuhbinny.multiview.ext

import android.net.Uri
import android.os.Bundle
import android.text.format.DateUtils
import android.view.Gravity
import android.view.MenuItem
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.PopupMenu
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.SwitchCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import androidx.webkit.WebViewFeature
import com.google.android.material.button.MaterialButton
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import io.github.pahpuhbinny.multiview.Prefs
import io.github.pahpuhbinny.multiview.R
import io.github.pahpuhbinny.multiview.browser.UrlTools
import io.github.pahpuhbinny.multiview.ui.dp
import io.github.pahpuhbinny.multiview.ui.toast
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Installed userscripts and extensions: install, switch on and off, look at, remove. */
class ExtensionsActivity : AppCompatActivity() {

    private var list: List<Extension> = emptyList()
    private lateinit var recycler: RecyclerView
    private lateinit var empty: TextView
    private val adapter = Adapter()

    private val pickFile = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri == null) return@registerForActivityResult
        lifecycleScope.launch {
            val bytes = withContext(Dispatchers.IO) {
                try {
                    contentResolver.openInputStream(uri)?.use { it.readNBytesCapped(64 * 1024 * 1024 + 1) }
                } catch (e: Exception) {
                    null
                }
            }
            if (bytes == null) toast("Couldn't read that file") else ExtensionInstaller.offer(this@ExtensionsActivity, bytes, "")
        }
    }

    private fun java.io.InputStream.readNBytesCapped(max: Int): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        val buf = ByteArray(64 * 1024)
        while (true) {
            val n = read(buf)
            if (n < 0) break
            out.write(buf, 0, n)
            if (out.size() >= max) break
        }
        return out.toByteArray()
    }

    private val changed: () -> Unit = { runOnUiThread { reload() } }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        title = getString(R.string.extensions)
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(ContextCompat.getColor(this@ExtensionsActivity, R.color.bg))
        }
        val install = MaterialButton(this).apply {
            text = "Install a userscript or extension"
            setIconResource(R.drawable.ic_add)
            setOnClickListener { showInstallMenu(it) }
        }
        col.addView(install, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
            setMargins(dp(14), dp(10), dp(14), dp(2))
        })
        val master = SwitchCompat(this).apply {
            text = "Allow extensions"
            isChecked = Prefs.extensionsEnabled
            setTextColor(ContextCompat.getColor(this@ExtensionsActivity, R.color.text))
            setPadding(dp(18), dp(8), dp(18), dp(8))
            setOnCheckedChangeListener { _, on -> Prefs.prefs.edit().putBoolean("extensions_enabled", on).apply() }
        }
        col.addView(master)
        var note = "Multiview runs userscripts (like Tampermonkey's) and the in-page part of Chrome extensions: the scripts and styles they add to " +
            "websites. Background pages, toolbar buttons and popups aren't supported, because Android's browser engine can't run them. Open a link ending in .user.js to install a userscript."
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT) || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            note += "\n\n⚠ Your Android System WebView is too old to run extensions. Update it in Google Play."
        }
        col.addView(TextView(this).apply {
            text = note
            textSize = 12f
            setTextColor(ContextCompat.getColor(this@ExtensionsActivity, R.color.text_dim))
            setPadding(dp(18), 0, dp(18), dp(8))
        })
        empty = TextView(this).apply {
            text = "Nothing installed yet."
            textSize = 15f
            gravity = Gravity.CENTER
            setTextColor(ContextCompat.getColor(this@ExtensionsActivity, R.color.text_dim))
            setPadding(dp(24), dp(32), dp(24), dp(24))
        }
        col.addView(empty)
        recycler = RecyclerView(this).apply {
            layoutManager = LinearLayoutManager(this@ExtensionsActivity)
            adapter = this@ExtensionsActivity.adapter
        }
        col.addView(recycler, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        setContentView(col)
        ExtensionManager.addListener(changed)
        reload()
    }

    override fun onDestroy() {
        ExtensionManager.removeListener(changed)
        super.onDestroy()
    }

    private fun reload() {
        list = ExtensionManager.all()
        empty.visibility = if (list.isEmpty()) View.VISIBLE else View.GONE
        adapter.notifyDataSetChanged()
    }

    private fun showInstallMenu(anchor: View) {
        val p = PopupMenu(this, anchor)
        p.menu.add(0, 1, 0, "From a file…")
        p.menu.add(0, 2, 0, "From a link…")
        p.setOnMenuItemClickListener {
            when (it.itemId) {
                1 -> pickFile.launch(arrayOf("*/*"))
                2 -> askForLink()
            }
            true
        }
        p.show()
    }

    private fun askForLink() {
        val input = EditText(this).apply {
            hint = "https://…/script.user.js"
            setSingleLine()
            inputType = android.text.InputType.TYPE_TEXT_VARIATION_URI
        }
        MaterialAlertDialogBuilder(this)
            .setTitle("Install from a link")
            .setMessage("A link to a userscript (.user.js) or an extension package (.zip, .crx, .xpi).")
            .setView(FrameLayout(this).apply {
                setPadding(dp(22), dp(8), dp(22), 0)
                addView(input)
            })
            .setPositiveButton("Next") { _, _ ->
                val url = input.text.toString().trim()
                if (UrlTools.isWeb(url)) ExtensionInstaller.offerFromUrl(this, url) else toast("Enter a web address starting with https://")
            }
            .setNegativeButton(R.string.cancel, null)
            .show()
    }

    // ------------------------------------------------------------------ details

    private fun details(e: Extension) {
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(22), dp(8), dp(22), dp(4))
        }
        fun section(title: String, lines: List<String>, warn: Boolean = false) {
            if (lines.isEmpty()) return
            col.addView(TextView(this).apply {
                text = title
                textSize = 13f
                typeface = android.graphics.Typeface.DEFAULT_BOLD
                setTextColor(ContextCompat.getColor(this@ExtensionsActivity, if (warn) R.color.warn else R.color.text))
                setPadding(0, dp(12), 0, dp(2))
            })
            lines.forEach { l ->
                col.addView(TextView(this).apply {
                    text = "•  $l"
                    textSize = 13f
                    setTextColor(ContextCompat.getColor(this@ExtensionsActivity, R.color.text_dim))
                })
            }
        }
        col.addView(TextView(this).apply {
            text = listOfNotNull(
                if (e.kind == ExtKind.USERSCRIPT) "Userscript" else "Extension",
                e.version.takeIf { it.isNotEmpty() }?.let { "v$it" }, e.author.takeIf { it.isNotEmpty() }?.let { "by $it" },
            ).joinToString(" · ") + "\nInstalled " + DateUtils.getRelativeTimeSpanString(e.installedAt, System.currentTimeMillis(), DateUtils.MINUTE_IN_MILLIS) +
                (if (e.sourceUrl.isNotEmpty()) "\nFrom " + UrlTools.hostOf(e.sourceUrl) else "")
            textSize = 13f
            setTextColor(ContextCompat.getColor(this@ExtensionsActivity, R.color.text_dim))
        })
        if (e.description.isNotEmpty()) col.addView(TextView(this).apply {
            text = e.description
            textSize = 14f
            setTextColor(ContextCompat.getColor(this@ExtensionsActivity, R.color.text))
            setPadding(0, dp(8), 0, 0)
        })
        section("Runs on", e.sites.take(15) + if (e.sites.size > 15) listOf("…and ${e.sites.size - 15} more") else emptyList(), e.runsEverywhere)
        section(
            "Can",
            (if (e.kind == ExtKind.USERSCRIPT) UserscriptParser.describeGrants(e.grants, e.connects) else
                e.permissions.filter { it == "storage" || it == "unlimitedStorage" }.map { "Save its own settings on this phone" }.distinct())
        )
        section("Won't work in Multiview", e.unsupported, true)
        section("Heads up", e.warnings, true)
        section("Last problem", listOfNotNull(e.lastError.takeIf { it.isNotEmpty() }), true)
        MaterialAlertDialogBuilder(this)
            .setTitle(e.name)
            .setView(ScrollView(this).apply { addView(col) })
            .setPositiveButton(R.string.close, null)
            .setNeutralButton("Clear its saved data") { _, _ ->
                MaterialAlertDialogBuilder(this)
                    .setMessage("Delete everything “${e.name}” has saved on this phone?")
                    .setPositiveButton(R.string.delete) { _, _ ->
                        ExtensionManager.clearData(e.id)
                        toast("Cleared")
                    }
                    .setNegativeButton(R.string.cancel, null)
                    .show()
            }
            .setNegativeButton("Remove") { _, _ ->
                MaterialAlertDialogBuilder(this)
                    .setMessage("Remove “${e.name}” and its saved data?")
                    .setPositiveButton("Remove") { _, _ -> ExtensionManager.remove(e.id) }
                    .setNegativeButton(R.string.cancel, null)
                    .show()
            }
            .show()
    }

    // ------------------------------------------------------------------ list

    private inner class VH(val root: LinearLayout) : RecyclerView.ViewHolder(root) {
        val title = TextView(this@ExtensionsActivity)
        val line = TextView(this@ExtensionsActivity)
        val status = TextView(this@ExtensionsActivity)
        val switch = SwitchCompat(this@ExtensionsActivity)

        init {
            val ctx = this@ExtensionsActivity
            root.orientation = LinearLayout.HORIZONTAL
            root.gravity = Gravity.CENTER_VERTICAL
            root.background = ContextCompat.getDrawable(ctx, R.drawable.bg_card)
            root.setPadding(dp(14), dp(12), dp(10), dp(12))
            val text = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
            title.setTextColor(ContextCompat.getColor(ctx, R.color.text))
            title.textSize = 15f
            title.typeface = android.graphics.Typeface.DEFAULT_BOLD
            title.maxLines = 1
            title.ellipsize = android.text.TextUtils.TruncateAt.END
            line.setTextColor(ContextCompat.getColor(ctx, R.color.text_dim))
            line.textSize = 12f
            line.maxLines = 2
            line.ellipsize = android.text.TextUtils.TruncateAt.END
            status.textSize = 12f
            status.setTextColor(ContextCompat.getColor(ctx, R.color.warn))
            status.maxLines = 2
            status.ellipsize = android.text.TextUtils.TruncateAt.END
            text.addView(title)
            text.addView(line)
            text.addView(status)
            root.addView(text, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            root.addView(switch)
            root.layoutParams = RecyclerView.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                setMargins(dp(12), dp(5), dp(12), dp(5))
            }
        }
    }

    private inner class Adapter : RecyclerView.Adapter<VH>() {
        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int) = VH(LinearLayout(parent.context))
        override fun getItemCount() = list.size

        override fun onBindViewHolder(h: VH, position: Int) {
            val e = list[position]
            h.title.text = e.name + if (e.version.isNotEmpty()) "  v${e.version}" else ""
            val sites = when {
                e.sites.isEmpty() -> "Runs nowhere"
                e.runsEverywhere -> "Runs on every website"
                else -> "Runs on " + e.sites.take(2).joinToString(", ") + if (e.sites.size > 2) " +${e.sites.size - 2} more" else ""
            }
            h.line.text = (if (e.kind == ExtKind.USERSCRIPT) "Userscript · " else "Extension · ") + sites
            val note = e.lastError.ifEmpty { e.warnings.firstOrNull() ?: e.unsupported.firstOrNull()?.let { "Won't work: $it" } ?: "" }
            h.status.text = note
            h.status.visibility = if (note.isEmpty()) View.GONE else View.VISIBLE
            h.switch.setOnCheckedChangeListener(null)
            h.switch.isChecked = e.enabled
            h.switch.setOnCheckedChangeListener { _, on -> ExtensionManager.setEnabled(e.id, on) }
            h.root.alpha = if (e.enabled) 1f else 0.6f
            h.root.setOnClickListener { details(e) }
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
