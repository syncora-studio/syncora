package com.syncora.app.ui.components

import android.widget.FrameLayout
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.MobileAds
import com.syncora.app.BuildConfig

// Official Google test banner unit, used only in debug builds when no real
// ADMOB_BANNER_UNIT_ID is configured. Release builds without an ID show nothing.
private const val TEST_BANNER_UNIT_ID = "ca-app-pub-3940256099942544/9214589741"

/**
 * Small adaptive-position banner for the lobby only (above the bottom tabs or
 * under the side rail). It never appears in the room player or voice call.
 */
@Composable
fun LobbyAdBanner(
    modifier: Modifier = Modifier,
    enabled: Boolean = true
) {
    val unitId = BuildConfig.ADMOB_BANNER_UNIT_ID.ifBlank {
        if (BuildConfig.DEBUG) TEST_BANNER_UNIT_ID else ""
    }
    if (!enabled || unitId.isBlank()) return

    val context = LocalContext.current
    val adView = remember(unitId) {
        // AdMob / Google Play Services may be missing (e.g. some TV boxes and
        // de-Googled phones). Never let ad setup crash the lobby.
        runCatching {
            MobileAds.initialize(context) {}
            AdView(context).apply {
                adUnitId = unitId
                setAdSize(AdSize.BANNER)
                loadAd(AdRequest.Builder().build())
            }
        }.getOrNull()
    } ?: return
    DisposableEffect(adView) {
        onDispose { runCatching { adView.destroy() } }
    }
    AndroidView(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 4.dp)
            .clip(RoundedCornerShape(14.dp)),
        factory = { ctx ->
            FrameLayout(ctx).apply {
                (adView.parent as? android.view.ViewGroup)?.removeView(adView)
                addView(adView)
            }
        }
    )
}
