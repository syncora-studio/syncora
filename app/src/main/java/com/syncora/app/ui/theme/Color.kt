package com.syncora.app.ui.theme

import androidx.compose.ui.graphics.Color

// Syncora — "Obsidian Silver" palette (matches web/styles/obsidian.css)
// Deep black glass, polished silver chrome, crisp neutral type. No dominant red:
// red survives only as the destructive/live-record signal.
val CarbonVoid = Color(0xFF050506)
val ObsidianBg = Color(0xFF060607)           // canvas
val GraphiteSurface = Color(0xFF0E0F12)      // surface: cards / panels
val SlateSurfaceElevated = Color(0xFF181A1F) // raised: inputs, controls
val SlateSurfaceHigh = Color(0xFF23262D)     // hover / active
val HairlineBorder = Color(0x2EFFFFFF)       // 18% white hairline
val HairlineBorderSubtle = Color(0x14FFFFFF) // 8% quiet hairline

// Primary Action — silver chrome with dark ink
val PrimaryIvory = Color(0xFFE9EBEF)
val OnPrimaryIvory = Color(0xFF07080A)
val PrimaryIvoryContainer = Color(0xFF2A2D35)

// Brand accent aliases (legacy names kept for callers)
val OpticalCyan = Color(0xFFE9EBEF)
val OpticalCyanDim = Color(0xFFC6CBD4)
val OpticalCyanContainer = Color(0xFF2A2D35)
val OnOpticalCyan = Color(0xFF07080A)
val SyncoraAqua = Color(0xFF7FE3BC)
val SyncoraLavender = Color(0xFFF5F6F8)
val SyncoraOrchid = Color(0xFFFBBF24)

// Secondary Signal — Sync mint (strictly sync / speaking / live)
val LockEmerald = Color(0xFF7FE3BC)
val LockEmeraldContainer = Color(0xFF123328)
val OnLockEmerald = Color(0xFF04231A)

// Warning — Amber (drift / adjusting / ducking)
val DriftAmber = Color(0xFFFBBF24)
val DriftAmberContainer = Color(0xFF382B0C)

// Destructive / live record only
val SignalCrimson = Color(0xFFFF453A)
val SignalCrimsonContainer = Color(0xFF451311)

// Neutral inks on black (three roles)
val InkPrimary = Color(0xFFF5F6F8)
val InkSecondary = Color(0xFFAAB0BA)
val InkMuted = Color(0xFF767C87)
val InkDisabled = Color(0xFF4A4F5A)

// Light mode — "Platinum": soft grey canvas, white glass surfaces, chrome ink
val LabPaper = Color(0xFFE7E9ED)
val LabSurface = Color(0xFFFFFFFF)
val LabSurfaceHigh = Color(0xFFF1F2F5)
val LabBorder = Color(0xFF0B0C10)
val LabCyan = Color(0xFF16181D)
val LabLink = Color(0xFF0E8F5A)
val LabInk = Color(0xFF0B0C10)
val LabInkSecondary = Color(0xFF4A4F5A)

// Floating chrome and sheets
val GlassDarkSurface = Color(0xF20E0F12)
val GlassDarkElevated = Color(0xF5181A1F)
val GlassLightSurface = Color(0xF7FFFFFF)
val GlassLightElevated = Color(0xF5F1F2F5)
val GlassSpecularTop = Color(0x24FFFFFF)
val GlassSpecularBottom = Color(0x0AFFFFFF)
val DiscordGreen = Color(0xFF7FE3BC)
val DiscordGreenGlow = Color(0xFF6EE7B7)

// Silver chrome gradient stops (rings, covers, chrome controls)
val ChromeLight = Color(0xFFF5F6F8)
val ChromeMid = Color(0xFFA9B0BC)
val ChromeDark = Color(0xFF4B505B)

// Legacy poster print constants kept for callers
val PosterCream = Color(0xFFF5F6F8)
val PosterNavy = Color(0xFF0E0F12)
val PosterTomato = Color(0xFFE7E9ED)
val PosterTeal = Color(0xFF7FE3BC)
val PosterButter = Color(0xFFFBBF24)
