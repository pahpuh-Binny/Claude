package io.github.pahpuhbinny.cablelab.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.pahpuhbinny.cablelab.core.Finding
import io.github.pahpuhbinny.cablelab.core.Grade
import io.github.pahpuhbinny.cablelab.core.LaneState
import io.github.pahpuhbinny.cablelab.core.Lanes
import io.github.pahpuhbinny.cablelab.core.Sample
import kotlin.math.ceil

@Composable
fun Panel(title: String? = null, content: @Composable ColumnScope.() -> Unit) = Card(
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer), modifier = Modifier.fillMaxWidth(),
) {
    Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (title != null) Text(title, style = MaterialTheme.typography.titleLarge, modifier = Modifier.semantics { heading() })
        content()
    }
}

@Composable
fun Note(text: String, modifier: Modifier = Modifier) =
    Text(text, modifier, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)

@Composable
fun Fact(name: String, value: String) = Row(
    Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(16.dp),
) {
    Text(name, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
    Text(value, Modifier.weight(1.2f), style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.End)
}

@Composable
fun GradeIcon(g: Grade, modifier: Modifier = Modifier) {
    val s = LocalStatus.current
    val (icon, tint, text) = when (g) {
        Grade.GOOD -> Triple(Icons.Default.CheckCircle, s.good, "Good")
        Grade.WARN -> Triple(Icons.Default.Info, s.warn, "Note")
        Grade.BAD -> Triple(Icons.Default.Warning, s.bad, "Problem")
        Grade.UNKNOWN -> Triple(null, MaterialTheme.colorScheme.outline, "Not tested")
    }
    if (icon != null) Icon(icon, text, modifier.size(24.dp), tint)
    else Canvas(modifier.size(24.dp).padding(3.dp).semantics { contentDescription = text }) {
        drawCircle(tint, style = Stroke(2.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 3.dp.toPx()))))
    }
}

@Composable
fun FindingRow(f: Finding) = Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
    GradeIcon(f.grade)
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(f.title, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(f.value, style = MaterialTheme.typography.titleMedium)
        Note(f.detail)
    }
}

@Composable
fun Rule() = HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

@Composable
fun Expandable(title: String, content: @Composable ColumnScope.() -> Unit) {
    var open by rememberSaveable { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(Modifier.fillMaxWidth().clickable(onClickLabel = if (open) "Hide" else "Show") { open = !open }.padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
            Icon(if (open) Icons.Default.KeyboardArrowUp else Icons.Default.KeyboardArrowDown, null)
        }
        if (open) content()
    }
}

/** The cable drawn as its separate wire groups, each lit only once a test has proven it. */
@Composable
fun CableDiagram(lanes: Lanes, farEnd: String, live: Boolean) {
    val c = MaterialTheme.colorScheme
    val s = LocalStatus.current
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Phone", style = MaterialTheme.typography.labelLarge)
            Spacer(Modifier.width(16.dp))
            Text(farEnd, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis,
                color = if (live) c.onSurface else c.onSurfaceVariant)
        }
        for ((name, st) in listOf("Power" to lanes.power, "USB 2 data" to lanes.usb2, "USB 3 data" to lanes.usb3, "Video" to lanes.video)) {
            val word = when (st) { LaneState.PROVEN -> "works"; LaneState.FAILED -> "missing"; LaneState.UNTESTED -> "not tested" }
            Row(Modifier.fillMaxWidth().padding(vertical = 5.dp).clearAndSetSemantics { contentDescription = "$name: $word" }, verticalAlignment = Alignment.CenterVertically) {
                Text(name, Modifier.weight(0.34f), style = MaterialTheme.typography.bodyMedium)
                Canvas(Modifier.weight(0.38f).height(16.dp)) {
                    val y = size.height / 2
                    val plug = Size(8.dp.toPx(), 14.dp.toPx())
                    val col = when (st) { LaneState.PROVEN -> c.primary; LaneState.FAILED -> s.bad; LaneState.UNTESTED -> c.outline }
                    drawRoundRect(col, Offset(0f, y - plug.height / 2), plug, CornerRadius(3.dp.toPx()))
                    drawRoundRect(col, Offset(size.width - plug.width, y - plug.height / 2), plug, CornerRadius(3.dp.toPx()))
                    val a = plug.width; val b = size.width - plug.width
                    when (st) {
                        LaneState.PROVEN -> drawLine(col, Offset(a, y), Offset(b, y), 4.dp.toPx())
                        LaneState.UNTESTED -> drawLine(col, Offset(a, y), Offset(b, y), 2.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 5.dp.toPx())))
                        LaneState.FAILED -> {
                            // A visibly cut wire
                            val gap = (b - a) * 0.12f; val mid = (a + b) / 2
                            drawLine(col, Offset(a, y), Offset(mid - gap, y), 3.dp.toPx(), StrokeCap.Round)
                            drawLine(col, Offset(mid + gap, y), Offset(b, y), 3.dp.toPx(), StrokeCap.Round)
                        }
                    }
                }
                Text(word.replaceFirstChar { it.uppercase() }, Modifier.weight(0.28f), style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.End,
                    color = when (st) { LaneState.PROVEN -> c.onSurface; LaneState.FAILED -> s.bad; LaneState.UNTESTED -> c.onSurfaceVariant })
            }
        }
    }
}

/** Watts over the last few minutes. The scale snaps to round steps so it doesn't jitter. */
@Composable
fun WattChart(history: List<Sample>, modifier: Modifier = Modifier) {
    val pts = history.mapNotNull { s -> s.watts?.let { s.timeMs to it } }
    val c = MaterialTheme.colorScheme
    val measure = rememberTextMeasurer()
    val label = MaterialTheme.typography.labelMedium.copy(color = c.onSurfaceVariant)
    if (pts.size < 3) { Note("The chart appears after a few seconds of readings."); return }
    val steps = listOf(2f, 5f, 10f, 20f, 30f, 50f, 100f, 250f)
    val hi = pts.maxOf { it.second }; val lo = pts.minOf { it.second }
    val top = steps.firstOrNull { it >= hi } ?: hi
    val bottom = if (lo >= -0.3f) 0f else -(steps.firstOrNull { it >= -lo } ?: -lo)
    val span = ((pts.last().first - pts.first().first) / 1000f).coerceAtLeast(1f)
    val ago = if (span < 90) "${span.toInt()} s ago" else "${ceil(span / 60).toInt()} min ago"
    Canvas(modifier.fillMaxWidth().height(150.dp).semantics { contentDescription = "Power chart, from %.1f to %.1f watts".format(lo, hi) }) {
        val left = 40.dp.toPx(); val base = size.height - 20.dp.toPx(); val head = 8.dp.toPx()
        fun x(t: Long) = left + (t - pts.first().first) / 1000f / span * (size.width - left - 4.dp.toPx())
        fun y(v: Float) = base - (v - bottom) / (top - bottom) * (base - head)
        for (v in listOf(bottom, if (bottom < 0) 0f else top / 2, top).distinct()) {
            drawLine(c.outlineVariant, Offset(left, y(v)), Offset(size.width, y(v)), 1.dp.toPx())
            val t = measure.measure(if (v % 1f == 0f) "%.0f W".format(v) else "%.1f W".format(v), label)
            drawText(t, topLeft = Offset(0f, (y(v) - t.size.height / 2).coerceIn(0f, size.height - t.size.height)))
        }
        val p = Path()
        pts.forEachIndexed { i, (t, v) -> if (i == 0) p.moveTo(x(t), y(v)) else p.lineTo(x(t), y(v)) }
        drawPath(p, c.primary, style = Stroke(2.5.dp.toPx(), join = StrokeJoin.Round, cap = StrokeCap.Round))
        drawCircle(c.primary, 4.dp.toPx(), Offset(x(pts.last().first), y(pts.last().second)))
        val a = measure.measure(ago, label); val n = measure.measure("Now", label)
        drawText(a, topLeft = Offset(left, size.height - a.size.height))
        drawText(n, topLeft = Offset(size.width - n.size.width, size.height - n.size.height))
    }
}
