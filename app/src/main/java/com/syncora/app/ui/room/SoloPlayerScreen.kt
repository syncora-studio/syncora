package com.syncora.app.ui.room

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.ActivityInfo
import android.view.WindowManager
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Forward10
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material.icons.outlined.Pause
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Replay10
import androidx.compose.material.icons.outlined.ScreenRotation
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.syncora.app.R
import com.syncora.app.data.IncomingMediaIntent
import com.syncora.app.data.LocalPlayerTelemetry
import com.syncora.app.data.MediaUrlParser
import com.syncora.app.data.StreamFallbackRegistry
import com.syncora.app.ui.components.EmbedRoomWebViewPlayer
import com.syncora.app.ui.components.ExoSyncPlayer
import com.syncora.app.ui.components.PlayerCommand
import com.syncora.app.ui.components.StatusPill
import com.syncora.app.ui.components.YouTubeSyncPlayer
import com.syncora.app.ui.components.tvFocusHalo
import com.syncora.app.ui.theme.DriftAmber
import com.syncora.app.ui.theme.MonoReadoutSmall
import kotlinx.coroutines.delay
import java.util.Locale

private fun Context.findHostActivity(): Activity? {
    var ctx = this
    while (ctx is ContextWrapper) {
        if (ctx is Activity) return ctx
        ctx = ctx.baseContext
    }
    return null
}

private fun formatSoloTime(ms: Long): String {
    val totalSec = (ms.coerceAtLeast(0L) / 1000L)
    val h = totalSec / 3600L
    val m = (totalSec % 3600L) / 60L
    val s = totalSec % 60L
    return if (h > 0L) String.format(Locale.US, "%d:%02d:%02d", h, m, s)
    else String.format(Locale.US, "%02d:%02d", m, s)
}

/**
 * Lightweight standalone player for "Watch Alone" launched from external apps
 * (Anime Slayer, browsers, file managers) or clipboard links.
 * Supports local content:// and file:// videos, custom headers/cookies, subtitles,
 * resume position, silent 403 embed fallback, and one-tap upgrade to Watch Party.
 */
@Composable
fun SoloPlayerScreen(
    media: IncomingMediaIntent,
    adShieldEnabled: Boolean = true,
    preferredQuality: String = "default",
    fitModeCover: Boolean = false,
    onUpgradeToWatchParty: ((IncomingMediaIntent) -> Unit)? = null,
    onClose: () -> Unit
) {
    val context = LocalContext.current
    val activity = remember(context) { context.findHostActivity() }

    var telemetry by remember { mutableStateOf(LocalPlayerTelemetry()) }
    var command by remember { mutableStateOf<PlayerCommand?>(null) }
    var cmdId by remember { mutableLongStateOf(1L) }
    var controlsVisible by remember { mutableStateOf(true) }
    var lastTapMs by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var isLandscape by remember { mutableStateOf(false) }
    var isScrubbing by remember { mutableStateOf(false) }
    var scrubFraction by remember { mutableFloatStateOf(0f) }
    var fallbackStatus by remember(media.url) { mutableStateOf<String?>(null) }
    var embedFallbackUrl by remember(media.url) { mutableStateOf<String?>(null) }

    val youtubeId = remember(media.url) {
        if (media.isLocalContentOnly) null else MediaUrlParser.extractYoutubeId(media.url)
    }
    val sourcePage = remember(media.url, media.sourcePageUrl) {
        media.sourcePageUrl.ifBlank { StreamFallbackRegistry.getSourcePageFor(media.url) }
    }
    val subtitles = remember(media.url, media.subtitleUrls) {
        media.subtitleUrls.ifEmpty { StreamFallbackRegistry.getSubtitlesFor(media.url) }
    }

    val pokeHud: () -> Unit = {
        controlsVisible = !controlsVisible
        lastTapMs = System.currentTimeMillis()
    }

    val keepAlivePoke: () -> Unit = {
        controlsVisible = true
        lastTapMs = System.currentTimeMillis()
    }

    LaunchedEffect(controlsVisible, lastTapMs, telemetry.playing, isScrubbing) {
        if (controlsVisible && telemetry.playing && !isScrubbing) {
            delay(4_000L)
            controlsVisible = false
        }
    }

    DisposableEffect(activity, isLandscape) {
        val window = activity?.window
        val prevOrientation = activity?.requestedOrientation ?: ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        if (window != null) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            val controller = WindowCompat.getInsetsController(window, window.decorView)
            controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            controller.hide(WindowInsetsCompat.Type.systemBars())
            if (isLandscape) {
                activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            }
        }
        onDispose {
            if (window != null) {
                window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                val controller = WindowCompat.getInsetsController(window, window.decorView)
                controller.show(WindowInsetsCompat.Type.systemBars())
                activity.requestedOrientation = prevOrientation
            }
        }
    }

    BackHandler(onBack = onClose)

    LaunchedEffect(media.url) {
        // Start playing immediately when entering solo player
        val id = cmdId++
        command = PlayerCommand.PlayAt(
            cmdId = id,
            positionMs = media.startPositionMs.coerceAtLeast(0L),
            playbackRate = 1.0
        )
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black)
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = pokeHud
            )
            .testTag("solo_player_screen")
    ) {
        when {
            !youtubeId.isNullOrBlank() -> {
                YouTubeSyncPlayer(
                    youtubeId = youtubeId,
                    command = command,
                    onTelemetry = { telemetry = it },
                    onUserPlayStateChanged = { _, _, _ -> },
                    onUserSeeked = { },
                    adShieldEnabled = adShieldEnabled,
                    preferredQuality = preferredQuality,
                    onStageTap = pokeHud,
                    modifier = Modifier.fillMaxSize()
                )
            }

            embedFallbackUrl != null || (
                !media.isLocalContentOnly &&
                    MediaUrlParser.isKnownVideoEmbedUrl(media.url) &&
                    !MediaUrlParser.isDirectVideoStreamUrl(media.url)
                ) -> {
                EmbedRoomWebViewPlayer(
                    embedUrl = MediaUrlParser.canonicalizeMediaUrl(embedFallbackUrl ?: media.url),
                    adShieldEnabled = adShieldEnabled,
                    onTelemetry = { telemetry = it },
                    modifier = Modifier.fillMaxSize()
                )
            }

            else -> {
                ExoSyncPlayer(
                    mediaUrl = media.url,
                    command = command,
                    onTelemetry = { telemetry = it },
                    onUserPlayStateChanged = { _, _, _ -> },
                    onUserSeeked = { },
                    isFullscreen = true,
                    fitModeCover = fitModeCover,
                    preferredQuality = preferredQuality,
                    sourcePageUrl = sourcePage,
                    subtitleUrls = subtitles,
                    startPositionMs = media.startPositionMs,
                    onStatusMessage = { fallbackStatus = it },
                    onEmbedFallback = { pageUrl, _ -> embedFallbackUrl = pageUrl },
                    onStageTap = pokeHud,
                    modifier = Modifier.fillMaxSize()
                )
            }
        }

        // Subtle fallback switching indicator
        fallbackStatus?.let { statusText ->
            StatusPill(
                label = statusText,
                color = DriftAmber,
                containerColor = Color.Black.copy(alpha = 0.72f),
                dotActive = true,
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top))
                    .padding(top = 56.dp)
            )
        }

        // Top HUD Bar
        AnimatedVisibility(
            visible = controlsVisible,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.align(Alignment.TopCenter)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(Color.Black.copy(alpha = 0.78f), Color.Transparent)
                        )
                    )
                    .windowInsetsPadding(
                        WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal)
                    )
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                IconButton(
                    onClick = onClose,
                    modifier = Modifier
                        .tvFocusHalo(CircleShape)
                        .testTag("solo_player_back_button")
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                        contentDescription = stringResource(R.string.solo_player_back),
                        tint = Color.White
                    )
                }

                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = media.title.ifBlank { stringResource(R.string.solo_player_title_default) },
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = Color.White,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = if (media.isLocalContentOnly) {
                            stringResource(R.string.quick_pill_local_badge)
                        } else {
                            media.formatBadge.ifBlank { media.sourceLabel }
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.72f),
                        maxLines = 1
                    )
                }

                if (!media.isLocalContentOnly && onUpgradeToWatchParty != null) {
                    TextButton(
                        onClick = { onUpgradeToWatchParty(media) },
                        modifier = Modifier.testTag("solo_player_start_party_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Groups,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = stringResource(R.string.solo_player_watch_party),
                            color = Color.White,
                            maxLines = 1
                        )
                    }
                }

                IconButton(
                    onClick = {
                        keepAlivePoke()
                        isLandscape = !isLandscape
                    },
                    modifier = Modifier
                        .tvFocusHalo(CircleShape)
                        .testTag("solo_player_rotate_button")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.ScreenRotation,
                        contentDescription = stringResource(R.string.solo_player_rotate),
                        tint = Color.White
                    )
                }
            }
        }

        // Bottom HUD Dock (hidden when embed fallback handles its own controls)
        AnimatedVisibility(
            visible = controlsVisible && embedFallbackUrl == null,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.align(Alignment.BottomCenter)
        ) {
            val durationMs = telemetry.durationMs.coerceAtLeast(0L)
            val currentPosMs = if (isScrubbing && durationMs > 0L) {
                (scrubFraction * durationMs).toLong()
            } else {
                telemetry.positionMs.coerceAtLeast(0L)
            }
            val sliderValue = if (isScrubbing) scrubFraction else {
                if (durationMs > 0L) (telemetry.positionMs.toFloat() / durationMs.toFloat()).coerceIn(0f, 1f) else 0f
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(Color.Transparent, Color.Black.copy(alpha = 0.84f))
                        )
                    )
                    .windowInsetsPadding(
                        WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal)
                    )
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Slider(
                    value = sliderValue,
                    onValueChange = { frac ->
                        isScrubbing = true
                        scrubFraction = frac
                        keepAlivePoke()
                    },
                    onValueChangeFinished = {
                        isScrubbing = false
                        if (durationMs > 0L) {
                            val target = (scrubFraction * durationMs).toLong()
                            val id = cmdId++
                            command = PlayerCommand.SeekTo(id, target)
                        }
                        keepAlivePoke()
                    },
                    colors = SliderDefaults.colors(
                        thumbColor = MaterialTheme.colorScheme.primary,
                        activeTrackColor = MaterialTheme.colorScheme.primary,
                        inactiveTrackColor = Color.White.copy(alpha = 0.25f)
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("solo_player_seek_slider")
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "${formatSoloTime(currentPosMs)} / ${formatSoloTime(durationMs)}",
                        style = MonoReadoutSmall,
                        color = Color.White.copy(alpha = 0.86f)
                    )

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        IconButton(
                            onClick = {
                                keepAlivePoke()
                                val target = (telemetry.positionMs - 10_000L).coerceAtLeast(0L)
                                command = PlayerCommand.SeekTo(cmdId++, target)
                            },
                            modifier = Modifier.testTag("solo_player_rewind_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Replay10,
                                contentDescription = stringResource(R.string.cd_rewind_10),
                                tint = Color.White
                            )
                        }

                        Surface(
                            color = MaterialTheme.colorScheme.primary,
                            shape = CircleShape,
                            modifier = Modifier.testTag("solo_player_play_pause_button")
                        ) {
                            IconButton(
                                onClick = {
                                    keepAlivePoke()
                                    val id = cmdId++
                                    command = if (telemetry.playing) {
                                        PlayerCommand.PauseAt(id, telemetry.positionMs, 1.0)
                                    } else {
                                        PlayerCommand.PlayAt(id, telemetry.positionMs, 1.0)
                                    }
                                }
                            ) {
                                Icon(
                                    imageVector = if (telemetry.playing) Icons.Outlined.Pause else Icons.Outlined.PlayArrow,
                                    contentDescription = stringResource(R.string.cd_play_pause),
                                    tint = MaterialTheme.colorScheme.onPrimary
                                )
                            }
                        }

                        IconButton(
                            onClick = {
                                keepAlivePoke()
                                val target = (telemetry.positionMs + 10_000L).let { t ->
                                    if (durationMs > 0L) t.coerceAtMost(durationMs) else t
                                }
                                command = PlayerCommand.SeekTo(cmdId++, target)
                            },
                            modifier = Modifier.testTag("solo_player_forward_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Forward10,
                                contentDescription = stringResource(R.string.cd_forward_10),
                                tint = Color.White
                            )
                        }
                    }

                    Spacer(modifier = Modifier.width(12.dp))
                }
            }
        }
    }
}
