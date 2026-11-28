package io.github.pahpuhbinny.multiview.ext

import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import io.github.pahpuhbinny.multiview.R
import io.github.pahpuhbinny.multiview.ui.dp
import io.github.pahpuhbinny.multiview.ui.toast
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** The "Install this?" conversation: read it, say what it can do, and install only if you agree. */
object ExtensionInstaller {

    fun offerFromUrl(activity: AppCompatActivity, url: String, onInstalled: (Extension) -> Unit = {}) {
        activity.toast("Downloading…")
        activity.lifecycleScope.launch {
            val bytes = try {
                withContext(Dispatchers.IO) { ExtensionManager.download(url) }
            } catch (e: ExtensionException) {
                return@launch problem(activity, e.message ?: "Couldn't download it.")
            } catch (e: Exception) {
                return@launch problem(activity, "Couldn't download it.")
            }
            offer(activity, bytes, url, onInstalled)
        }
    }

    fun offer(activity: AppCompatActivity, bytes: ByteArray, sourceUrl: String, onInstalled: (Extension) -> Unit = {}) {
        activity.lifecycleScope.launch {
            val prepared = try {
                withContext(Dispatchers.IO) { ExtensionManager.prepare(bytes, sourceUrl) }
            } catch (e: ExtensionException) {
                return@launch problem(activity, e.message ?: "Couldn't read this file.")
            } catch (e: Exception) {
                return@launch problem(activity, "Couldn't read this file.")
            }
            confirm(activity, prepared, onInstalled)
        }
    }

    private fun problem(activity: AppCompatActivity, message: String) {
        MaterialAlertDialogBuilder(activity)
            .setTitle("Can't install this")
            .setMessage(message)
            .setPositiveButton(R.string.close, null)
            .show()
    }

    private fun bullets(title: String, lines: List<String>, color: Int?, into: LinearLayout, activity: AppCompatActivity) {
        if (lines.isEmpty()) return
        into.addView(TextView(activity).apply {
            text = title
            textSize = 13f
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            setTextColor(color ?: ContextCompat.getColor(activity, R.color.text))
            setPadding(0, activity.dp(12), 0, activity.dp(2))
        })
        for (l in lines) {
            into.addView(TextView(activity).apply {
                text = "•  $l"
                textSize = 13f
                setTextColor(ContextCompat.getColor(activity, R.color.text_dim))
                setPadding(0, activity.dp(1), 0, activity.dp(1))
            })
        }
    }

    private fun confirm(activity: AppCompatActivity, p: ExtensionManager.Prepared, onInstalled: (Extension) -> Unit) {
        val e = p.ext
        val col = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(activity.dp(22), activity.dp(8), activity.dp(22), activity.dp(4))
        }
        val kind = if (e.kind == ExtKind.USERSCRIPT) "Userscript" else "Extension"
        val old = p.updating
        col.addView(TextView(activity).apply {
            text = listOfNotNull(
                kind, e.version.takeIf { it.isNotEmpty() }?.let { "v$it" }, e.author.takeIf { it.isNotEmpty() }?.let { "by $it" }
            ).joinToString(" · ") + (if (old != null) "\nReplaces the installed version" + old.version.takeIf { it.isNotEmpty() }?.let { " (v$it)" }.orEmpty() + "." else "")
            textSize = 13f
            setTextColor(ContextCompat.getColor(activity, R.color.text_dim))
        })
        if (e.description.isNotEmpty()) {
            col.addView(TextView(activity).apply {
                text = e.description
                textSize = 14f
                setTextColor(ContextCompat.getColor(activity, R.color.text))
                setPadding(0, activity.dp(8), 0, 0)
            })
        }
        val warn = ContextCompat.getColor(activity, R.color.warn)
        bullets("It will", p.summary(), null, col, activity)
        val sites = e.sites
        bullets(
            "Runs on", sites.take(8) + (if (sites.size > 8) listOf("…and ${sites.size - 8} more") else emptyList()),
            if (e.runsEverywhere) warn else null, col, activity
        )
        bullets("Won't work in Multiview", e.unsupported, warn, col, activity)
        bullets("Heads up", e.warnings, warn, col, activity)
        col.addView(TextView(activity).apply {
            text = "Extensions can see and change everything on the pages they run on, including what you type. Only install ones you trust."
            textSize = 12f
            setTextColor(ContextCompat.getColor(activity, R.color.text_dim))
            setPadding(0, activity.dp(14), 0, 0)
        })
        val scroll = ScrollView(activity).apply {
            addView(col, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        }
        var started = false
        MaterialAlertDialogBuilder(activity)
            .setTitle((if (old != null) "Update “" else "Install “") + e.name + "”?")
            .setView(scroll)
            .setPositiveButton(if (old != null) "Update" else "Install") { _, _ ->
                started = true
                run(activity, p, onInstalled)
            }
            .setNegativeButton(R.string.cancel, null)
            .setNeutralButton(if (e.kind == ExtKind.USERSCRIPT) "View code" else "View manifest", null)
            .setOnDismissListener { if (!started) ExtensionManager.discard(p) }
            .create()
            .also { d ->
                d.setOnShowListener {
                    // Keep the install question open while the code is on screen.
                    d.getButton(androidx.appcompat.app.AlertDialog.BUTTON_NEUTRAL).setOnClickListener { viewCode(activity, p) }
                }
                d.show()
            }
    }

    private fun viewCode(activity: AppCompatActivity, p: ExtensionManager.Prepared) {
        val text = p.source ?: p.tempDir?.let { java.io.File(it, "manifest.json").takeIf { f -> f.isFile }?.readText() } ?: "(nothing to show)"
        val view = TextView(activity).apply {
            this.text = text.take(80_000) + if (text.length > 80_000) "\n\n… (${text.length - 80_000} more characters)" else ""
            typeface = android.graphics.Typeface.MONOSPACE
            textSize = 11f
            setTextIsSelectable(true)
            setTextColor(ContextCompat.getColor(activity, R.color.text))
            setPadding(activity.dp(16), activity.dp(8), activity.dp(16), activity.dp(8))
        }
        MaterialAlertDialogBuilder(activity)
            .setTitle(p.ext.name)
            .setView(ScrollView(activity).apply { addView(view) })
            .setPositiveButton(R.string.close, null)
            .show()
    }

    private fun run(activity: AppCompatActivity, p: ExtensionManager.Prepared, onInstalled: (Extension) -> Unit) {
        val message = TextView(activity).apply {
            text = "Installing…"
            setPadding(activity.dp(24), activity.dp(20), activity.dp(24), activity.dp(8))
            setTextColor(ContextCompat.getColor(activity, R.color.text))
        }
        val progress = MaterialAlertDialogBuilder(activity).setView(message).setCancelable(false).show()
        activity.lifecycleScope.launch {
            try {
                val ext = withContext(Dispatchers.IO) {
                    ExtensionManager.commit(p) { text -> activity.runOnUiThread { message.text = text } }
                }
                progress.dismiss()
                activity.toast("Installed “${ext.name}”")
                onInstalled(ext)
            } catch (e: ExtensionException) {
                progress.dismiss()
                problem(activity, e.message ?: "Couldn't install it.")
            } catch (e: Exception) {
                progress.dismiss()
                problem(activity, "Couldn't install it.")
            }
        }
    }
}
