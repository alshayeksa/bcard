package ai.alshaye.bcard.ui

import ai.alshaye.bcard.BRAND_PATHS
import ai.alshaye.bcard.CardRules
import ai.alshaye.bcard.R
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object Palette {
    val Paper = Color(0xFFF4F2EC)
    val Surface = Color(0xFFFFFFFF)
    val Ink = Color(0xFF101623)
    val Muted = Color(0xFF5E6778)
    val Line = Color(0xFFE4E0D6)
    val Field = Color(0xFFF8F7F3)
    val Emerald = Color(0xFF0A5C4C)
    val Emerald2 = Color(0xFF14A085)
    val Mint = Color(0xFFE3F2EE)
    val Danger = Color(0xFFB3261E)
    val DangerSoft = Color(0xFFFBEAE8)
    val Gold = Color(0xFF8A6A1C)
    val GoldSoft = Color(0xFFFBF3DC)
    val WhatsApp = Color(0xFF1FA855)

    val Brand: Brush get() = Brush.linearGradient(listOf(Emerald, Emerald2))
}

val Tajawal = FontFamily(
    Font(R.font.tajawal_light, FontWeight.Light),
    Font(R.font.tajawal_regular, FontWeight.Normal),
    Font(R.font.tajawal_medium, FontWeight.Medium),
    Font(R.font.tajawal_bold, FontWeight.Bold),
)

private fun style(size: Int, weight: FontWeight, line: Int) =
    TextStyle(fontFamily = Tajawal, fontSize = size.sp, fontWeight = weight, lineHeight = line.sp)

private val AppTypography = Typography(
    displaySmall = style(32, FontWeight.Bold, 44),
    headlineLarge = style(28, FontWeight.Bold, 40),
    headlineMedium = style(24, FontWeight.Bold, 34),
    headlineSmall = style(21, FontWeight.Bold, 30),
    titleLarge = style(19, FontWeight.Bold, 28),
    titleMedium = style(16, FontWeight.Bold, 24),
    titleSmall = style(14, FontWeight.Bold, 22),
    bodyLarge = style(16, FontWeight.Normal, 26),
    bodyMedium = style(14, FontWeight.Normal, 22),
    bodySmall = style(12, FontWeight.Normal, 18),
    labelLarge = style(15, FontWeight.Bold, 22),
    labelMedium = style(13, FontWeight.Medium, 18),
    labelSmall = style(11, FontWeight.Medium, 16),
)

private val Colors = lightColorScheme(
    primary = Palette.Emerald,
    onPrimary = Color.White,
    primaryContainer = Palette.Mint,
    onPrimaryContainer = Palette.Emerald,
    secondary = Palette.Emerald2,
    onSecondary = Color.White,
    secondaryContainer = Palette.Mint,
    onSecondaryContainer = Palette.Emerald,
    background = Palette.Paper,
    onBackground = Palette.Ink,
    surface = Palette.Surface,
    onSurface = Palette.Ink,
    surfaceVariant = Palette.Field,
    onSurfaceVariant = Palette.Muted,
    surfaceContainer = Palette.Surface,
    surfaceContainerHigh = Palette.Surface,
    surfaceContainerHighest = Palette.Field,
    surfaceContainerLow = Palette.Surface,
    outline = Palette.Line,
    outlineVariant = Palette.Line,
    error = Palette.Danger,
    onError = Color.White,
)

@Composable
fun BcardTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = Colors, typography = AppTypography, content = content)
}

/** لونا تدرّج سمة البطاقة. */
fun themeColors(theme: String): Pair<Color, Color> {
    val (a, b) = CardRules.THEMES[theme] ?: CardRules.THEMES.getValue("emerald")
    return Color(a) to Color(b)
}

fun themeBrush(theme: String): Brush {
    val (a, b) = themeColors(theme)
    return Brush.linearGradient(listOf(a, b), start = Offset.Zero, end = Offset.Infinite)
}

private val brandCache = HashMap<String, ImageVector>()

/** أيقونة علامة (واتساب، لينكدإن…) من مسارها، أو null لمفتاح غير معروف. */
fun brandIcon(key: String): ImageVector? {
    val d = BRAND_PATHS[key] ?: return null
    return brandCache.getOrPut(key) {
        ImageVector.Builder(name = key, defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
            .addPath(pathData = addPathNodes(d), fill = SolidColor(Color.Black))
            .build()
    }
}
