package com.syncora.app.ui.theme

import androidx.compose.ui.graphics.Color

// Syncora — "Nocturne" palette (cinematic modern identity)
// Deep black glass, one vivid red signal, crisp neutral type.
// Shared with web/styles/poster.css (lamp #060607, house #0E0E11, seat #18181C,
// ink #F5F5F7, signal red #FF2D3A, sync emerald #34D399, amber #FBBF24).
val CarbonVoid = Color(0xFF050506)
val ObsidianBg = Color(0xFF060607)           // canvas
val GraphiteSurface = Color(0xFF0E0E11)      // surface: cards / panels
val SlateSurfaceElevated = Color(0xFF18181C) // raised: inputs, controls
val SlateSurfaceHigh = Color(0xFF222228)     // hover / active
val HairlineBorder = Color(0x2EFFFFFF)       // 18% white hairline
val HairlineBorderSubtle = Color(0x14FFFFFF) // 8% quiet hairline

// Primary Action — Signal Red with white text
val PrimaryIvory = Color(0xFFFF2D3A)
val OnPrimaryIvory = Color(0xFFFFFFFF)
val PrimaryIvoryContainer = Color(0xFF3A1014)

// Brand accent aliases (legacy names kept for callers)
val OpticalCyan = Color(0xFFFF2D3A)
val OpticalCyanDim = Color(0xFFFF4A56)
val OpticalCyanContainer = Color(0xFF3A1014)
val OnOpticalCyan = Color(0xFFFFFFFF)
val SyncoraAqua = Color(0xFF34D399)
val SyncoraLavender = Color(0xFFF5F5F7)
val SyncoraOrchid = Color(0xFFFBBF24)

// Secondary Signal — Emerald (strictly sync / speaking / live)
val LockEmerald = Color(0xFF34D399)
val LockEmeraldContainer = Color(0xFF0D3326)
val OnLockEmerald = Color(0xFF04231A)

// Warning — Amber (drift / adjusting / ducking)
val DriftAmber = Color(0xFFFBBF24)
val DriftAmberContainer = Color(0xFF382B0C)

// Destructive / live record
val SignalCrimson = Color(0xFFFF453A)
val SignalCrimsonContainer = Color(0xFF451311)

// Neutral inks on black (three roles)
val InkPrimary = Color(0xFFF5F5F7)
val InkSecondary = Color(0xFFA1A1A8)
val InkMuted = Color(0xFF6E6E77)
val InkDisabled = Color(0xFF4A4A52)

// Light mode (Apple-like neutral: soft grey canvas, white surfaces)
val LabPaper = Color(0xFFF5F5F7)
val LabSurface = Color(0xFFFFFFFF)
val LabSurfaceHigh = Color(0xFFEFEFF2)
val LabBorder = Color(0xFF1D1D1F)
val LabCyan = Color(0xFFE50914)
val LabLink = Color(0xFF0E8F5A)
val LabInk = Color(0xFF1D1D1F)
val LabInkSecondary = Color(0xFF515154)

// Floating chrome and sheets
val GlassDarkSurface = Color(0xF20E0E11)
val GlassDarkElevated = Color(0xF518181C)
val GlassLightSurface = Color(0xF7FFFFFF)
val GlassLightElevated = Color(0xF5F5F5F7)
val GlassSpecularTop = Color(0x24FFFFFF)
val GlassSpecularBottom = Color(0x0AFFFFFF)
val DiscordGreen = Color(0xFF34D399)
val DiscordGreenGlow = Color(0xFF6EE7B7)

// Legacy poster print constants kept for callers
val PosterCream = Color(0xFFF5F5F7)
val PosterNavy = Color(0xFF0E0E11)
val PosterTomato = Color(0xFFFF2D3A)
val PosterTeal = Color(0xFF34D399)
val PosterButter = Color(0xFFFBBF24)
