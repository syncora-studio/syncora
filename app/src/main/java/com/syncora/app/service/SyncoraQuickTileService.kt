package com.syncora.app.service

import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.service.quicksettings.TileService
import com.syncora.app.MainActivity
import com.syncora.app.data.SharedMediaIntentParser

/**
 * Zero-permission Quick Settings tile so users can jump straight from any app
 * (such as Anime Slayer or a browser) into Syncora's clipboard quick-action pill
 * and stream browser with a single tap.
 */
class SyncoraQuickTileService : TileService() {

    override fun onClick() {
        super.onClick()
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_SINGLE_TOP or
                Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(SharedMediaIntentParser.EXTRA_FROM_FLOATING_PILL, true)
            putExtra(FloatingPillService.EXTRA_READ_CLIPBOARD, true)
            putExtra(SharedMediaIntentParser.EXTRA_OPEN_BROWSER, true)
        }
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val pending = PendingIntent.getActivity(
                    this,
                    401,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                startActivityAndCollapse(pending)
            } else {
                @Suppress("DEPRECATION")
                startActivityAndCollapse(intent)
            }
        }
    }
}
