package io.github.pahpuhbinny.cablelab.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Status colours sit outside Material's scheme and always appear with an icon or word. */
data class Status(val good: Color, val warn: Color, val bad: Color)

val LocalStatus = staticCompositionLocalOf { Status(Color.Green, Color.Yellow, Color.Red) }

private val light = lightColorScheme(
    primary = Color(0xFF2A56D8), onPrimary = Color.White,
    primaryContainer = Color(0xFFDDE5FF), onPrimaryContainer = Color(0xFF0C2A80),
    secondaryContainer = Color(0xFFDDE5FF), onSecondaryContainer = Color(0xFF0C2A80),
    background = Color(0xFFF3F5F8), onBackground = Color(0xFF10151F),
    surface = Color(0xFFF3F5F8), onSurface = Color(0xFF10151F),
    surfaceVariant = Color(0xFFE6EAF1), onSurfaceVariant = Color(0xFF566073),
    surfaceContainerLowest = Color.White, surfaceContainerLow = Color.White, surfaceContainer = Color.White,
    surfaceContainerHigh = Color.White, surfaceContainerHighest = Color(0xFFE6EAF1),
    outline = Color(0xFF7C869A), outlineVariant = Color(0xFFD5DBE6), error = Color(0xFFB3261E),
)
private val dark = darkColorScheme(
    primary = Color(0xFFA9BFFF), onPrimary = Color(0xFF0C1C4D),
    primaryContainer = Color(0xFF25386F), onPrimaryContainer = Color(0xFFDDE5FF),
    secondaryContainer = Color(0xFF25386F), onSecondaryContainer = Color(0xFFDDE5FF),
    background = Color(0xFF10141C), onBackground = Color(0xFFEAEEF6),
    surface = Color(0xFF10141C), onSurface = Color(0xFFEAEEF6),
    surfaceVariant = Color(0xFF272F3D), onSurfaceVariant = Color(0xFFA3ADBF),
    surfaceContainerLowest = Color(0xFF1A202B), surfaceContainerLow = Color(0xFF1A202B), surfaceContainer = Color(0xFF1A202B),
    surfaceContainerHigh = Color(0xFF1F2633), surfaceContainerHighest = Color(0xFF272F3D),
    outline = Color(0xFF7C879B), outlineVariant = Color(0xFF323B4B), error = Color(0xFFFF9A8F),
)

// The default family, so the font chosen in the phone's settings is respected.
private val type = Typography(
    displayLarge = TextStyle(fontSize = 64.sp, lineHeight = 68.sp, fontWeight = FontWeight.SemiBold, letterSpacing = (-1).sp),
    headlineSmall = TextStyle(fontSize = 24.sp, lineHeight = 30.sp, fontWeight = FontWeight.SemiBold),
    titleLarge = TextStyle(fontSize = 20.sp, lineHeight = 26.sp, fontWeight = FontWeight.SemiBold),
    titleMedium = TextStyle(fontSize = 17.sp, lineHeight = 23.sp, fontWeight = FontWeight.SemiBold),
    bodyLarge = TextStyle(fontSize = 16.sp, lineHeight = 23.sp),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp),
    labelLarge = TextStyle(fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold),
    labelMedium = TextStyle(fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Medium),
)

@Composable
fun LabTheme(night: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    val status = if (night) Status(Color(0xFF5FD39A), Color(0xFFF2BE5C), Color(0xFFFF9A8F))
    else Status(Color(0xFF0B7A4B), Color(0xFF8A5A00), Color(0xFFB3261E))
    CompositionLocalProvider(LocalStatus provides status) {
        MaterialTheme(if (night) dark else light, typography = type, shapes = Shapes(medium = RoundedCornerShape(20.dp)), content = content)
    }
}
