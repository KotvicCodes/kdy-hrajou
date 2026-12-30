package cz.kdyhrajou.app

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import java.time.Month

/** One ink on coloured paper, like the concert posters pasted around Czech towns. */
val Ink = Color(0xFF1A1560)
private val InkSoft = Color(0xFF5A5788)
private val Night = Color(0xFF15114A)

/** Every month is printed on its own paper, so a colour means a time of year. */
fun paper(month: Month): Color = when (month) {
    Month.JANUARY -> Color(0xFF9ED8FF)
    Month.FEBRUARY -> Color(0xFFFFA6C9)
    Month.MARCH -> Color(0xFFFFE14A)
    Month.APRIL -> Color(0xFF9BE58B)
    Month.MAY -> Color(0xFFFFB3DE)
    Month.JUNE -> Color(0xFFFFC24A)
    Month.JULY -> Color(0xFF7FE3D4)
    Month.AUGUST -> Color(0xFFFFA184)
    Month.SEPTEMBER -> Color(0xFFD9E84F)
    Month.OCTOBER -> Color(0xFFFFB060)
    Month.NOVEMBER -> Color(0xFFC9B8FF)
    Month.DECEMBER -> Color(0xFFA9E0C0)
}

@OptIn(ExperimentalTextApi::class)
private fun poster(weight: Int) = FontFamily(
    Font(R.font.sofia_sans_extra_condensed, FontWeight(weight), variationSettings = FontVariation.Settings(FontVariation.weight(weight))),
)

val DayStyle = TextStyle(fontFamily = poster(900), fontWeight = FontWeight(900), fontSize = 46.sp, lineHeight = 42.sp)

private val type = Typography().run {
    copy(
        headlineLarge = headlineLarge.copy(fontFamily = poster(900), fontWeight = FontWeight(900), fontSize = 40.sp, lineHeight = 42.sp),
        titleLarge = titleLarge.copy(fontFamily = poster(800), fontWeight = FontWeight(800), fontSize = 26.sp, lineHeight = 27.sp),
        titleMedium = titleMedium.copy(fontWeight = FontWeight.SemiBold),
    )
}

private val light = lightColorScheme(
    primary = Ink, onPrimary = Color.White, background = Color.White, onBackground = Ink,
    surface = Color.White, onSurface = Ink, onSurfaceVariant = InkSoft,
    surfaceContainer = Color(0xFFF0F0F8), secondaryContainer = Color(0xFFFFE14A), onSecondaryContainer = Ink,
    outline = InkSoft, outlineVariant = Color(0xFFD9D8EA),
)

private val dark = darkColorScheme(
    primary = Color(0xFFFFE14A), onPrimary = Ink, background = Night, onBackground = Color(0xFFF3F2FF),
    surface = Night, onSurface = Color(0xFFF3F2FF), onSurfaceVariant = Color(0xFFBDB9E8),
    surfaceContainer = Color(0xFF211C63), secondaryContainer = Color(0xFFFFE14A), onSecondaryContainer = Ink,
    outline = Color(0xFFBDB9E8), outlineVariant = Color(0xFF3A3580),
)

@Composable
fun AppTheme(content: @Composable () -> Unit) =
    MaterialTheme(colorScheme = if (isSystemInDarkTheme()) dark else light, typography = type, content = content)
