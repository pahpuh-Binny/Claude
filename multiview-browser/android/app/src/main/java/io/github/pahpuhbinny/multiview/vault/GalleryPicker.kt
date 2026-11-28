package io.github.pahpuhbinny.multiview.vault

import android.graphics.Bitmap
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.CheckBox
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.button.MaterialButton
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import io.github.pahpuhbinny.multiview.R
import io.github.pahpuhbinny.multiview.ui.dp
import io.github.pahpuhbinny.multiview.ui.formatBytes
import io.github.pahpuhbinny.multiview.ui.formatDuration
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.DateFormat
import java.util.Date

/** A checklist of every saved video (with pictures) for choosing what the gallery shows. */
object GalleryPicker {

    /**
     * [videos] should be newest first. [onDone] gets the chosen ids in that same order.
     */
    fun show(activity: AppCompatActivity, videos: List<Vault.Item>, selected: Set<String>, onDone: (List<String>) -> Unit) {
        val chosen = LinkedHashSet<String>(videos.map { it.id }.filter { it in selected })
        val thumbs = HashMap<String, Bitmap?>()
        lateinit var dialog: AlertDialog
        lateinit var list: RecyclerView

        fun refreshButton() {
            val ok = dialog.getButton(AlertDialog.BUTTON_POSITIVE) ?: return
            ok.isEnabled = chosen.isNotEmpty()
            ok.text = if (chosen.isEmpty()) "Pick some" else "Show ${chosen.size}"
        }

        class VH(val root: LinearLayout) : RecyclerView.ViewHolder(root) {
            val check = CheckBox(activity)
            val thumb = ImageView(activity)
            val title = TextView(activity)
            val details = TextView(activity)
            var boundId: String? = null

            init {
                root.orientation = LinearLayout.HORIZONTAL
                root.gravity = Gravity.CENTER_VERTICAL
                root.setPadding(0, activity.dp(4), activity.dp(4), activity.dp(4))
                check.isClickable = false
                check.isFocusable = false
                root.addView(check)
                thumb.scaleType = ImageView.ScaleType.CENTER_CROP
                thumb.setBackgroundColor(ContextCompat.getColor(activity, R.color.surface))
                root.addView(thumb, LinearLayout.LayoutParams(activity.dp(96), activity.dp(54)))
                val text = LinearLayout(activity).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(activity.dp(10), 0, 0, 0)
                }
                title.setTextColor(ContextCompat.getColor(activity, R.color.text))
                title.textSize = 13f
                title.maxLines = 2
                title.ellipsize = TextUtils.TruncateAt.END
                details.setTextColor(ContextCompat.getColor(activity, R.color.text_dim))
                details.textSize = 11f
                details.maxLines = 1
                text.addView(title)
                text.addView(details)
                root.addView(text, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
                root.layoutParams = RecyclerView.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            }
        }

        val adapter = object : RecyclerView.Adapter<VH>() {
            override fun onCreateViewHolder(parent: ViewGroup, viewType: Int) = VH(LinearLayout(parent.context))
            override fun getItemCount() = videos.size

            override fun onBindViewHolder(h: VH, position: Int) {
                val v = videos[position]
                h.boundId = v.id
                h.title.text = v.title
                h.details.text = listOfNotNull(
                    formatDuration(v.durationMs / 1000.0).ifEmpty { null },
                    formatBytes(v.sizeBytes),
                    DateFormat.getDateInstance(DateFormat.MEDIUM).format(Date(v.createdAt)),
                ).joinToString(" · ")
                h.check.isChecked = v.id in chosen
                h.root.setOnClickListener {
                    if (!chosen.add(v.id)) chosen.remove(v.id)
                    h.check.isChecked = v.id in chosen
                    refreshButton()
                }
                if (thumbs.containsKey(v.id)) {
                    h.thumb.setImageBitmap(thumbs[v.id])
                } else {
                    h.thumb.setImageBitmap(null)
                    if (v.hasThumb) {
                        activity.lifecycleScope.launch {
                            val bmp = withContext(Dispatchers.IO) { Vault.thumbnail(activity.applicationContext, v.id, 4) }
                            thumbs[v.id] = bmp
                            if (h.boundId == v.id) h.thumb.setImageBitmap(bmp)
                        }
                    }
                }
            }
        }

        fun quick(label: String, action: () -> Unit) = MaterialButton(
            activity, null, com.google.android.material.R.attr.materialButtonOutlinedStyle
        ).apply {
            text = label
            textSize = 12f
            isAllCaps = false
            insetTop = 0
            insetBottom = 0
            minHeight = activity.dp(36)
            setOnClickListener {
                action()
                adapter.notifyDataSetChanged()
                refreshButton()
            }
        }

        val quickRow = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(activity.dp(4), 0, activity.dp(4), activity.dp(6))
        }
        fun addQuick(label: String, action: () -> Unit) {
            quickRow.addView(quick(label, action), LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                marginEnd = activity.dp(6)
            })
        }
        addQuick("All") { chosen.clear(); chosen.addAll(videos.map { it.id }) }
        addQuick("None") { chosen.clear() }
        for (n in listOf(4, 8, 16)) {
            if (videos.size > n) addQuick("Newest $n") {
                chosen.clear()
                chosen.addAll(videos.sortedByDescending { it.createdAt }.take(n).map { it.id })
            }
        }

        list = RecyclerView(activity).apply {
            layoutManager = LinearLayoutManager(activity)
            this.adapter = adapter
        }
        val box = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(activity.dp(16), activity.dp(4), activity.dp(16), 0)
            addView(HorizontalScrollView(activity).apply {
                isHorizontalScrollBarEnabled = false
                addView(quickRow)
            })
            val height = minOf(activity.dp(66) * videos.size, (activity.resources.displayMetrics.heightPixels * 0.55f).toInt())
            addView(list, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, height))
        }

        dialog = MaterialAlertDialogBuilder(activity)
            .setTitle(R.string.choose_videos)
            .setView(box)
            .setPositiveButton("Show") { _, _ -> onDone(videos.map { it.id }.filter { it in chosen }) }
            .setNegativeButton(R.string.cancel, null)
            .create()
        dialog.setOnShowListener { refreshButton() }
        dialog.show()
    }
}
