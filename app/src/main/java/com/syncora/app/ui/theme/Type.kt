package com.syncora.app.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.syncora.app.R

// "Nocturne" type: Inter Tight for display, Inter for UI, IBM Plex Sans Arabic
// for Arabic UI + display, JetBrains Mono for readouts.
val InterTightFontFamily = FontFamily(
    Font(R.font.intertight_semibold, FontWeight.SemiBold),
    Font(R.font.intertight_bold, FontWeight.Bold)
)

val InterFontFamily = FontFamily(
    Font(R.font.inter_regular, FontWeight.Normal),
    Font(R.font.inter_medium, FontWeight.Medium),
    Font(R.font.inter_semibold, FontWeight.SemiBold),
    Font(R.font.intertight_bold, FontWeight.Bold)
)

// Legacy family aliases kept so existing callers compile unchanged
val BricolageFontFamily = InterTightFontFamily

val LalezarFontFamily = FontFamily(
    Font(R.font.ibm_plex_sans_arabic, FontWeight.Bold)
)

val SpaceGroteskFontFamily = InterFontFamily

// Legacy families kept so existing callers compile unchanged
val IbmPlexArabicFontFamily = FontFamily(
    Font(R.font.ibm_plex_sans_arabic, FontWeight.Normal),
    Font(R.font.ibm_plex_sans_arabic, FontWeight.Medium),
    Font(R.font.ibm_plex_sans_arabic, FontWeight.SemiBold),
    Font(R.font.ibm_plex_sans_arabic, FontWeight.Bold)
)

val PlusJakartaFontFamily = FontFamily(
    Font(R.font.plus_jakarta_sans, FontWeight.Normal),
    Font(R.font.plus_jakarta_sans, FontWeight.Medium),
    Font(R.font.plus_jakarta_sans, FontWeight.SemiBold),
    Font(R.font.plus_jakarta_sans, FontWeight.Bold)
)

// Reserved strictly for 6-char room codes, timecodes (04:12), and sync diagnostics (+18ms)
val JetBrainsMonoFontFamily = FontFamily(
    Font(R.font.jetbrains_mono, FontWeight.Normal),
    Font(R.font.jetbrains_mono, FontWeight.Medium),
    Font(R.font.jetbrains_mono, FontWeight.SemiBold)
)

val MonoReadoutLarge = TextStyle(
    fontFamily = JetBrainsMonoFontFamily,
    fontWeight = FontWeight.SemiBold,
    fontSize = 18.sp,
    lineHeight = 24.sp,
    letterSpacing = 1.6.sp,
    fontFeatureSettings = "tnum"
)

val MonoReadoutMedium = TextStyle(
    fontFamily = JetBrainsMonoFontFamily,
    fontWeight = FontWeight.Medium,
    fontSize = 13.sp,
    lineHeight = 18.sp,
    letterSpacing = 0.4.sp,
    fontFeatureSettings = "tnum"
)

val MonoReadoutSmall = TextStyle(
    fontFamily = JetBrainsMonoFontFamily,
    fontWeight = FontWeight.Medium,
    fontSize = 12.sp,
    lineHeight = 16.sp,
    letterSpacing = 0.3.sp,
    fontFeatureSettings = "tnum"
)

val MonoMicroLabel = TextStyle(
    fontFamily = JetBrainsMonoFontFamily,
    fontWeight = FontWeight.Medium,
    fontSize = 11.sp,
    lineHeight = 14.sp,
    letterSpacing = 0.2.sp,
    fontFeatureSettings = "tnum"
)

/** Display style: Inter Tight (Latin) or IBM Plex Sans Arabic Bold (Arabic). */
fun displayFamily(isArabic: Boolean): FontFamily =
    if (isArabic) IbmPlexArabicFontFamily else InterTightFontFamily

fun displayWeight(isArabic: Boolean): FontWeight = FontWeight.Bold

/**
 * Builds locale-aware Typography: Inter Tight / IBM Plex Arabic display heads,
 * Inter or IBM Plex Sans Arabic UI text. Zero tracking on Arabic keeps ligatures intact.
 */
fun buildSyncoraTypography(isArabic: Boolean): Typography {
    val uiFamily = if (isArabic) IbmPlexArabicFontFamily else InterFontFamily
    val display = displayFamily(isArabic)
    val displayW = displayWeight(isArabic)
    val tightTrack = if (isArabic) 0.sp else (-0.4).sp
    val displayTrack = if (isArabic) 0.sp else (-0.8).sp
    val subtleTrack = if (isArabic) 0.sp else 0.1.sp
    val labelTrack = if (isArabic) 0.sp else 0.1.sp

    return Typography(
        displayLarge = TextStyle(
            fontFamily = display,
            fontWeight = displayW,
            fontSize = 38.sp,
            lineHeight = if (isArabic) 54.sp else 40.sp,
            letterSpacing = displayTrack
        ),
        headlineLarge = TextStyle(
            fontFamily = display,
            fontWeight = displayW,
            fontSize = 30.sp,
            lineHeight = if (isArabic) 44.sp else 34.sp,
            letterSpacing = displayTrack
        ),
        headlineMedium = TextStyle(
            fontFamily = display,
            fontWeight = displayW,
            fontSize = 24.sp,
            lineHeight = if (isArabic) 36.sp else 29.sp,
            letterSpacing = if (isArabic) 0.sp else (-0.6).sp
        ),
        headlineSmall = TextStyle(
            fontFamily = display,
            fontWeight = displayW,
            fontSize = 20.sp,
            lineHeight = if (isArabic) 30.sp else 26.sp,
            letterSpacing = if (isArabic) 0.sp else (-0.4).sp
        ),
        titleLarge = TextStyle(
            fontFamily = uiFamily,
            fontWeight = FontWeight.SemiBold,
            fontSize = 18.sp,
            lineHeight = 25.sp,
            letterSpacing = 0.sp
        ),
        titleMedium = TextStyle(
            fontFamily = uiFamily,
            fontWeight = FontWeight.Medium,
            fontSize = 16.sp,
            lineHeight = 22.sp,
            letterSpacing = subtleTrack
        ),
        titleSmall = TextStyle(
            fontFamily = uiFamily,
            fontWeight = FontWeight.Medium,
            fontSize = 14.sp,
            lineHeight = 20.sp,
            letterSpacing = subtleTrack
        ),
        bodyLarge = TextStyle(
            fontFamily = uiFamily,
            fontWeight = FontWeight.Normal,
            fontSize = 15.sp,
            lineHeight = 23.sp,
            letterSpacing = subtleTrack
        ),
        bodyMedium = TextStyle(
            fontFamily = uiFamily,
            fontWeight = FontWeight.Normal,
            fontSize = 14.sp,
            lineHeight = 21.sp,
            letterSpacing = subtleTrack
        ),
        bodySmall = TextStyle(
            fontFamily = uiFamily,
            fontWeight = FontWeight.Normal,
            fontSize = 12.5.sp,
            lineHeight = 18.sp,
            letterSpacing = subtleTrack
        ),
        labelLarge = TextStyle(
            fontFamily = uiFamily,
            fontWeight = FontWeight.SemiBold,
            fontSize = 13.5.sp,
            lineHeight = 18.sp,
            letterSpacing = labelTrack
        ),
        labelMedium = TextStyle(
            fontFamily = uiFamily,
            fontWeight = FontWeight.Medium,
            fontSize = 12.5.sp,
            lineHeight = 16.sp,
            letterSpacing = labelTrack
        ),
        labelSmall = TextStyle(
            fontFamily = uiFamily,
            fontWeight = FontWeight.Medium,
            fontSize = 12.sp,
            lineHeight = 15.sp,
            letterSpacing = 0.sp
        )
    )
}

val PhaseSyncTypography: Typography = buildSyncoraTypography(isArabic = false)
