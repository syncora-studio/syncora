package com.syncora.app.service

import android.app.Service
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import com.syncora.app.MainActivity
import com.syncora.app.R
import com.syncora.app.data.AppSettingsStore
import com.syncora.app.data.SharedMediaIntentParser
import kotlin.math.abs

/**
 * Optional, opt-in floating Cinema Pulse pill drawn over other apps using
 * SYSTEM_ALERT_WINDOW (disabled by default in Settings).
 *
 * Strictly privacy-compliant: never intercepts another app's traffic and never
 * uses Accessibility Services. On explicit tap it lets the user jump into
 * Syncora with the latest copied link (read inside the focused Activity) or
 * open the in-app stream-detecting browser.
 */
class FloatingPillService : Service() {

    private var windowManager: WindowManager? = null
    private var rootView: View? = null
    private var params: WindowManager.LayoutParams? = null
    private var isExpanded = false

    private fun dp(value: Int): Int = TypedValue.applyDimension(
        TypedValue.COMPLEX_UNIT_DIP,
        value.toFloat(),
        resources.displayMetrics
    ).toInt()

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (!Settings.canDrawOverlays(this)) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (rootView == null) {
            showOverlay()
        }
        return START_STICKY
    }

    private fun showOverlay() {
        val wm = getSystemService(WINDOW_SERVICE) as? WindowManager ?: return
        windowManager = wm

        val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = dp(12)
            y = (resources.displayMetrics.heightPixels * 0.38f).toInt()
        }
        params = lp

        val container = buildPillView()
        rootView = container
        runCatching { wm.addView(container, lp) }.onFailure {
            rootView = null
            stopSelf()
        }
    }

    private fun buildPillView(): View {
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            val bg = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(26).toFloat()
                setColor(Color.parseColor("#E616181F"))
                setStroke(dp(1), Color.parseColor("#99FF5C3D"))
            }
            background = bg
            elevation = dp(8).toFloat()
            val pad = dp(4)
            setPadding(pad, pad, pad, pad)
        }

        val logoButton = ImageView(this).apply {
            setImageResource(R.drawable.ic_syncora_mark)
            contentDescription = getString(R.string.app_name)
            scaleType = ImageView.ScaleType.FIT_CENTER
            val size = dp(40)
            layoutParams = LinearLayout.LayoutParams(size, size).apply {
                setMargins(dp(2), dp(2), dp(2), dp(2))
            }
            setPadding(dp(8), dp(8), dp(8), dp(8))
        }

        val actionsGroup = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            visibility = if (isExpanded) View.VISIBLE else View.GONE
        }

        val pasteBtn = makeActionChip(
            label = getString(R.string.floating_pill_paste),
            primary = true
        ) {
            collapsePill(actionsGroup)
            launchApp(readClipboard = true, openBrowser = false)
        }

        val browserBtn = makeActionChip(
            label = getString(R.string.floating_pill_browser),
            primary = false
        ) {
            collapsePill(actionsGroup)
            launchApp(readClipboard = false, openBrowser = true)
        }

        val closeBtn = TextView(this).apply {
            text = "×"
            setTextColor(Color.parseColor("#B8B3AA"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
            gravity = Gravity.CENTER
            minWidth = dp(40)
            minHeight = dp(40)
            contentDescription = getString(R.string.incoming_dismiss)
            setOnClickListener {
                AppSettingsStore(applicationContext).setFloatingPillEnabled(false)
                stopSelf()
            }
        }

        actionsGroup.addView(pasteBtn)
        actionsGroup.addView(browserBtn)
        actionsGroup.addView(closeBtn)

        row.addView(logoButton)
        row.addView(actionsGroup)

        var startX = 0
        var startY = 0
        var touchX = 0f
        var touchY = 0f
        var dragging = false

        logoButton.setOnTouchListener { v, ev ->
            val lp = params ?: return@setOnTouchListener false
            val wm = windowManager ?: return@setOnTouchListener false
            when (ev.action) {
                MotionEvent.ACTION_DOWN -> {
                    startX = lp.x
                    startY = lp.y
                    touchX = ev.rawX
                    touchY = ev.rawY
                    dragging = false
                    true
                }

                MotionEvent.ACTION_MOVE -> {
                    val dx = (ev.rawX - touchX).toInt()
                    val dy = (ev.rawY - touchY).toInt()
                    if (abs(dx) > dp(6) || abs(dy) > dp(6)) {
                        dragging = true
                    }
                    if (dragging) {
                        lp.x = (startX + dx).coerceAtLeast(0)
                        lp.y = (startY + dy).coerceIn(dp(24), resources.displayMetrics.heightPixels - dp(88))
                        runCatching { wm.updateViewLayout(row, lp) }
                    }
                    true
                }

                MotionEvent.ACTION_UP -> {
                    if (!dragging) {
                        isExpanded = !isExpanded
                        actionsGroup.visibility = if (isExpanded) View.VISIBLE else View.GONE
                        runCatching { wm.updateViewLayout(row, lp) }
                        v.performClick()
                    } else {
                        val screenWidth = resources.displayMetrics.widthPixels
                        val snapRight = lp.x > screenWidth / 2
                        lp.x = if (snapRight) (screenWidth - row.width - dp(10)).coerceAtLeast(0) else dp(10)
                        runCatching { wm.updateViewLayout(row, lp) }
                    }
                    true
                }

                else -> false
            }
        }

        return row
    }

    private fun makeActionChip(
        label: String,
        primary: Boolean,
        onClick: () -> Unit
    ): TextView = TextView(this).apply {
        text = label
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
        setTextColor(if (primary) Color.parseColor("#140906") else Color.parseColor("#F5F2EC"))
        gravity = Gravity.CENTER
        minHeight = dp(38)
        setPadding(dp(12), dp(6), dp(12), dp(6))
        val bg = GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(18).toFloat()
            setColor(if (primary) Color.parseColor("#FF5C3D") else Color.parseColor("#292E3A"))
        }
        background = bg
        layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
            marginStart = dp(4)
        }
        setOnClickListener { onClick() }
    }

    private fun collapsePill(actionsGroup: View) {
        isExpanded = false
        actionsGroup.visibility = View.GONE
        val lp = params ?: return
        val rv = rootView ?: return
        runCatching { windowManager?.updateViewLayout(rv, lp) }
    }

    private fun launchApp(readClipboard: Boolean, openBrowser: Boolean) {
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_SINGLE_TOP or
                Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(SharedMediaIntentParser.EXTRA_FROM_FLOATING_PILL, readClipboard)
            putExtra(EXTRA_READ_CLIPBOARD, readClipboard)
            putExtra(SharedMediaIntentParser.EXTRA_OPEN_BROWSER, openBrowser)
        }
        runCatching { startActivity(intent) }
    }

    override fun onDestroy() {
        val rv = rootView
        if (rv != null) {
            runCatching { windowManager?.removeView(rv) }
        }
        rootView = null
        super.onDestroy()
    }

    companion object {
        const val ACTION_STOP = "com.syncora.app.action.STOP_FLOATING_PILL"
        const val EXTRA_READ_CLIPBOARD = "com.syncora.app.EXTRA_READ_CLIPBOARD"
    }
}
