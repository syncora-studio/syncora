package com.syncora.app.ui.motion

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

/** Short, single-pass entrance using the unified easing curve. Graphics-layer only. */
@Composable
fun Modifier.screenEntrance(): Modifier {
    val progress = remember { Animatable(0f) }
    val travel = with(LocalDensity.current) { 8.dp.toPx() }
    LaunchedEffect(progress) {
        progress.animateTo(1f, tween(durationMillis = 220, easing = FastOutSlowInEasing))
    }
    return graphicsLayer {
        alpha = progress.value
        translationY = (1f - progress.value) * travel
    }
}

/** Staggered card entrance capped at 180ms so scrolling lists stay calm and responsive. */
fun Modifier.staggeredEntrance(index: Int): Modifier = composed {
    val progress = remember { Animatable(0f) }
    val travel = with(LocalDensity.current) { 10.dp.toPx() }
    val staggerMs = (index * 35L).coerceAtMost(180L)
    LaunchedEffect(Unit) {
        if (staggerMs > 0L) delay(staggerMs)
        progress.animateTo(1f, tween(durationMillis = 240, easing = FastOutSlowInEasing))
    }
    graphicsLayer {
        alpha = progress.value
        translationY = (1f - progress.value) * travel
    }
}

/** Calm tactile press feedback: a tiny press-down, no bouncy overshoot. */
fun Modifier.cinemaPressScale(
    interactionSource: MutableInteractionSource,
    pressedScale: Float = 0.975f
): Modifier = composed {
    val isPressed by interactionSource.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (isPressed) pressedScale else 1f,
        animationSpec = tween(durationMillis = 120, easing = FastOutSlowInEasing),
        label = "ds_press_scale"
    )
    graphicsLayer {
        scaleX = scale
        scaleY = scale
    }
}

/**
 * "Obsidian Silver" Syncora emblem, flat: open silver sync ring, ring end dot and
 * play triangle in one colour on transparent. Same glyph as web `syncora-mark.svg`.
 * One-shot scale-in, no tile and no glow.
 */
@Composable
fun SyncoraAnimatedEmblem(
    modifier: Modifier = Modifier,
    size: Dp = 56.dp,
    animateOnMount: Boolean = true,
    @Suppress("UNUSED_PARAMETER") showPulseRing: Boolean = false
) {
    val discScale = remember { Animatable(if (animateOnMount) 0.86f else 1f) }
    val alpha = remember { Animatable(if (animateOnMount) 0f else 1f) }

    LaunchedEffect(animateOnMount) {
        if (animateOnMount) {
            discScale.animateTo(1f, tween(durationMillis = 340, easing = FastOutSlowInEasing))
            alpha.animateTo(1f, tween(durationMillis = 220, easing = FastOutSlowInEasing))
        }
    }

    val red = Color(0xFFE7E9ED)

    Canvas(modifier = modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val a = alpha.value
        val cx = w * 0.5f
        val cy = h * 0.5f
        val radius = w * 0.289f
        val ring = w * 0.094f

        scale(scaleX = discScale.value, scaleY = discScale.value, pivot = Offset(cx, cy)) {
            // Open sync ring: 270 degrees, gap in the top-left quadrant
            drawArc(
                color = red,
                startAngle = -90f,
                sweepAngle = 270f,
                useCenter = false,
                topLeft = Offset(cx - radius, cy - radius),
                size = Size(radius * 2f, radius * 2f),
                style = Stroke(width = ring, cap = StrokeCap.Round),
                alpha = a
            )
            // Ring end dot at left-center
            drawCircle(
                color = red,
                radius = w * 0.072f,
                center = Offset(cx - radius, cy),
                alpha = a
            )
            // Play triangle
            val tri = Path().apply {
                moveTo(w * 0.415f, h * 0.351f)
                lineTo(w * 0.415f, h * 0.649f)
                lineTo(w * 0.665f, h * 0.50f)
                close()
            }
            drawPath(tri, color = red, alpha = a)
        }
    }
}

/** Quiet dashed hairline rule (soft white perforation). */
@Composable
fun SprocketRule(
    modifier: Modifier = Modifier,
    color: Color = Color(0x24FFFFFF),
    holeWidth: Dp = 10.dp,
    gap: Dp = 8.dp,
    thickness: Dp = 6.dp
) {
    Canvas(modifier = modifier) {
        val hw = holeWidth.toPx()
        val g = gap.toPx()
        val th = thickness.toPx()
        val top = (size.height - th) / 2f
        var x = 0f
        while (x < size.width) {
            drawRoundRect(
                color = color,
                topLeft = Offset(x, top),
                size = Size(hw, th),
                cornerRadius = CornerRadius(2.dp.toPx(), 2.dp.toPx())
            )
            x += hw + g
        }
    }
}

/** Nocturne backdrop: deep black field with a faint top/bottom perforation hairline. */
@Composable
fun BoothBackdrop(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        drawRect(color = Color(0xFF060607))
        val stripH = size.height * 0.09f
        val holeW = stripH * 0.62f
        val gap = stripH * 0.5f
        val th = stripH * 0.10f
        val color = Color(0x1FFFFFFF)

        fun strip(yTop: Float) {
            var x = gap * 0.5f
            while (x < size.width) {
                drawRoundRect(
                    color = color,
                    topLeft = Offset(x, yTop + (stripH - th) / 2f),
                    size = Size(holeW, th),
                    cornerRadius = CornerRadius(2.dp.toPx(), 2.dp.toPx()),
                    alpha = 1f
                )
                x += holeW + gap
            }
        }
        strip(0f)
        strip(size.height - stripH)
    }
}
