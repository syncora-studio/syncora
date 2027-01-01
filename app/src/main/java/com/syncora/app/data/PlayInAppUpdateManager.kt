package com.syncora.app.data

import android.content.Context
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import com.google.android.play.core.appupdate.AppUpdateInfo as PlayAppUpdateInfo
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

sealed interface PlayUpdateState {
    data object Idle : PlayUpdateState
    data class Available(
        val updateInfo: PlayAppUpdateInfo,
        val versionCode: Int
    ) : PlayUpdateState
    data class Downloading(
        val bytesDownloaded: Long,
        val totalBytes: Long,
        val progress: Float
    ) : PlayUpdateState
    data object Downloaded : PlayUpdateState
}

/**
 * Compliant Google Play In-App Updates controller using FLEXIBLE updates so users
 * see a native prompt, accept inside the app, receive Google Play's smaller/faster
 * differential (delta) patch for the already-installed app, and restart when ready.
 *
 * Uses zero dangerous or prohibited permissions (never REQUEST_INSTALL_PACKAGES).
 * On sideloaded/debug builds not installed from Google Play, checks fail silently
 * so the lightweight GitHub Releases banner remains the fallback.
 */
class PlayInAppUpdateManager(context: Context) {

    // Play Core may be unavailable on devices without Google Play (e.g. Android TV sideloads),
    // so creation is guarded to avoid crashing the whole UI on those devices.
    private val appUpdateManager: AppUpdateManager? =
        runCatching { AppUpdateManagerFactory.create(context.applicationContext) }.getOrNull()

    private val _state = MutableStateFlow<PlayUpdateState>(PlayUpdateState.Idle)
    val state: StateFlow<PlayUpdateState> = _state.asStateFlow()

    private var dismissedVersionCode: Int = -1
    private var listenerRegistered: Boolean = false

    private val installListener = InstallStateUpdatedListener { installState ->
        when (installState.installStatus()) {
            InstallStatus.DOWNLOADING -> {
                val downloaded = installState.bytesDownloaded().coerceAtLeast(0L)
                val total = installState.totalBytesToDownload().coerceAtLeast(0L)
                val progress = if (total > 0L) (downloaded.toFloat() / total.toFloat()).coerceIn(0f, 1f) else 0f
                _state.value = PlayUpdateState.Downloading(
                    bytesDownloaded = downloaded,
                    totalBytes = total,
                    progress = progress
                )
            }
            InstallStatus.DOWNLOADED -> {
                _state.value = PlayUpdateState.Downloaded
            }
            InstallStatus.INSTALLED,
            InstallStatus.CANCELED -> {
                _state.value = PlayUpdateState.Idle
            }
            InstallStatus.FAILED -> {
                _state.value = PlayUpdateState.Idle
            }
            else -> Unit
        }
    }

    fun registerListener() {
        val manager = appUpdateManager ?: return
        if (!listenerRegistered) {
            runCatching { manager.registerListener(installListener) }
            listenerRegistered = true
        }
    }

    fun unregisterListener() {
        val manager = appUpdateManager ?: return
        if (listenerRegistered) {
            runCatching { manager.unregisterListener(installListener) }
            listenerRegistered = false
        }
    }

    fun checkForUpdate() {
        val manager = appUpdateManager ?: return
        runCatching {
            manager.appUpdateInfo.addOnSuccessListener { info ->
                handleAppUpdateInfo(info)
            }
        }
    }

    fun checkOnResume() {
        val manager = appUpdateManager ?: return
        runCatching {
            manager.appUpdateInfo.addOnSuccessListener { info ->
                if (info.installStatus() == InstallStatus.DOWNLOADED) {
                    _state.value = PlayUpdateState.Downloaded
                } else {
                    handleAppUpdateInfo(info)
                }
            }
        }
    }

    private fun handleAppUpdateInfo(info: PlayAppUpdateInfo) {
        if (info.installStatus() == InstallStatus.DOWNLOADED) {
            _state.value = PlayUpdateState.Downloaded
            return
        }
        val available = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
        val flexibleAllowed = info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)
        if (available && flexibleAllowed) {
            val code = info.availableVersionCode()
            if (code != dismissedVersionCode && _state.value !is PlayUpdateState.Downloading) {
                _state.value = PlayUpdateState.Available(info, code)
            }
        } else if (_state.value is PlayUpdateState.Available) {
            _state.value = PlayUpdateState.Idle
        }
    }

    fun startFlexibleUpdate(launcher: ActivityResultLauncher<IntentSenderRequest>): Boolean {
        val manager = appUpdateManager ?: return false
        val current = _state.value as? PlayUpdateState.Available ?: return false
        return runCatching {
            manager.startUpdateFlowForResult(
                current.updateInfo,
                launcher,
                AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build()
            )
        }.getOrDefault(false)
    }

    fun completeUpdate() {
        val manager = appUpdateManager ?: return
        runCatching {
            manager.completeUpdate()
        }
    }

    fun dismiss() {
        val current = _state.value
        if (current is PlayUpdateState.Available) {
            dismissedVersionCode = current.versionCode
        }
        _state.value = PlayUpdateState.Idle
    }
}
