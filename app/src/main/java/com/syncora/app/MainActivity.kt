package com.syncora.app

import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.lifecycleScope
import com.syncora.app.data.AppPresence
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import coil.Coil
import coil.ImageLoader
import coil.disk.DiskCache
import coil.memory.MemoryCache
import com.syncora.app.auth.AuthScreen
import com.syncora.app.data.AppSettings
import com.syncora.app.data.AppSettingsStore
import com.syncora.app.data.IncomingMediaIntent
import com.syncora.app.data.RoomRepository
import com.syncora.app.data.SharedMediaIntentParser
import com.syncora.app.data.buildLocalizedConfiguration
import com.syncora.app.data.createLocalizedContext
import com.syncora.app.data.isRtlLanguage
import com.syncora.app.data.resolveEffectiveLanguage
import com.syncora.app.service.FloatingPillService
import com.syncora.app.ui.lobby.LobbyScreen
import com.syncora.app.ui.lobby.LobbyViewModel
import com.syncora.app.ui.room.RoomScreen
import com.syncora.app.ui.room.RoomViewModel
import com.syncora.app.ui.room.SoloPlayerScreen
import com.syncora.app.firebase.configureAppCheck
import com.syncora.app.ui.theme.PhaseSyncTheme
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.crashlytics.FirebaseCrashlytics
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

class MainActivity : ComponentActivity() {

    private var presence: AppPresence? = null
    private lateinit var settingsStore: AppSettingsStore
    private val _pendingIncomingMedia = MutableStateFlow<IncomingMediaIntent?>(null)
    private val pendingIncomingMedia = _pendingIncomingMedia.asStateFlow()
    private val _activeSoloMedia = MutableStateFlow<IncomingMediaIntent?>(null)
    private val activeSoloMedia = _activeSoloMedia.asStateFlow()
    private val _openBrowserTrigger = MutableStateFlow(0)
    private val openBrowserTrigger = _openBrowserTrigger.asStateFlow()
    private var pendingClipboardRead = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        configureAppCheck(this, intent)
        runCatching {
            FirebaseCrashlytics.getInstance().apply {
                isCrashlyticsCollectionEnabled = true
                setCustomKey("app_build_number", BuildConfig.APP_BUILD_NUMBER)
                setCustomKey("app_version_name", BuildConfig.VERSION_NAME)
            }
        }
        presence = AppPresence(
            applicationContext,
            FirebaseFirestore.getInstance(getString(R.string.firestore_database_id)),
            lifecycleScope
        )
        Coil.setImageLoader {
            ImageLoader.Builder(applicationContext)
                .memoryCache {
                    MemoryCache.Builder(applicationContext)
                        .maxSizePercent(0.10)
                        .build()
                }
                .diskCache {
                    DiskCache.Builder()
                        .directory(applicationContext.cacheDir.resolve("image_cache"))
                        .maxSizeBytes(16L * 1024L * 1024L)
                        .build()
                }
                .respectCacheHeaders(false)
                .build()
        }
        enableEdgeToEdge()
        settingsStore = AppSettingsStore(applicationContext)
        captureIncomingIntent(intent)
        setContent {
            val settings by settingsStore.settings.collectAsStateWithLifecycle()
            val systemDark = isSystemInDarkTheme()
            val darkTheme = when (settings.themeMode) {
                AppSettings.THEME_LIGHT -> false
                AppSettings.THEME_SYSTEM -> systemDark
                else -> true
            }
            val baseContext = LocalContext.current
            val baseConfig = LocalConfiguration.current
            val effectiveLang = remember(settings.language, baseConfig) {
                val sysLang = baseConfig.locales.get(0)?.language.orEmpty()
                resolveEffectiveLanguage(settings.language, sysLang)
            }
            val localizedConfig = remember(baseConfig, effectiveLang) {
                buildLocalizedConfiguration(baseConfig, effectiveLang)
            }
            val localizedContext = remember(baseContext, effectiveLang) {
                createLocalizedContext(baseContext, effectiveLang)
            }
            val layoutDirection = if (isRtlLanguage(effectiveLang)) {
                LayoutDirection.Rtl
            } else {
                LayoutDirection.Ltr
            }

            CompositionLocalProvider(
                LocalContext provides localizedContext,
                LocalConfiguration provides localizedConfig,
                LocalLayoutDirection provides layoutDirection
            ) {
                PhaseSyncTheme(darkTheme = darkTheme) {
                    val incomingMedia by pendingIncomingMedia.collectAsStateWithLifecycle()
                    val soloMedia by activeSoloMedia.collectAsStateWithLifecycle()
                    val browserTrigger by openBrowserTrigger.collectAsStateWithLifecycle()
                    if (soloMedia != null) {
                        SoloPlayerScreen(
                            media = soloMedia!!,
                            adShieldEnabled = settings.adShieldEnabled,
                            preferredQuality = settings.preferredQuality,
                            fitModeCover = settings.fitModeCover,
                            onUpgradeToWatchParty = { item ->
                                _activeSoloMedia.value = null
                                _pendingIncomingMedia.value = item
                            },
                            onClose = { _activeSoloMedia.value = null }
                        )
                    } else {
                        AppNavigation(
                            settings = settings,
                            settingsStore = settingsStore,
                            incomingMedia = incomingMedia,
                            openBrowserTrigger = browserTrigger,
                            onConsumeIncomingMedia = { _pendingIncomingMedia.value = null },
                            onWatchAlone = { item ->
                                _pendingIncomingMedia.value = null
                                _activeSoloMedia.value = item
                            },
                            onActiveRoomChanged = { code -> presence?.setActiveRoom(code) }
                        )
                    }
                }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        presence?.start()
        if (::settingsStore.isInitialized &&
            settingsStore.settings.value.floatingPillEnabled &&
            Settings.canDrawOverlays(this)
        ) {
            runCatching { startService(Intent(this, FloatingPillService::class.java)) }
        }
    }

    override fun onStop() {
        presence?.stop()
        super.onStop()
    }

    override fun onUserInteraction() {
        super.onUserInteraction()
        presence?.interaction()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        captureIncomingIntent(intent)
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= TRIM_MEMORY_UI_HIDDEN) {
            runCatching { Coil.imageLoader(applicationContext).memoryCache?.clear() }
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && pendingClipboardRead) {
            pendingClipboardRead = false
            readClipboardIntoIncomingPill()
        }
    }

    private fun readClipboardIntoIncomingPill() {
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
        val raw = runCatching {
            cm.primaryClip?.getItemAt(0)?.coerceToText(this)?.toString().orEmpty()
        }.getOrDefault("")
        val url = SharedMediaIntentParser.extractFirstHttpUrl(raw) ?: return
        val parsed = SharedMediaIntentParser.parseRaw(
            action = Intent.ACTION_SEND,
            extraText = url,
            extraSubject = null,
            dataUriString = null,
            mimeType = "text/plain"
        ) ?: return
        if (parsed.errorMessage.isNullOrBlank() && parsed.url.isNotBlank()) {
            _pendingIncomingMedia.value = parsed.copy(sourceLabel = "Clipboard link")
        }
    }

    private fun captureIncomingIntent(intent: Intent?) {
        if (intent == null) return
        if (intent.getBooleanExtra(SharedMediaIntentParser.EXTRA_OPEN_BROWSER, false)) {
            _openBrowserTrigger.value += 1
            intent.removeExtra(SharedMediaIntentParser.EXTRA_OPEN_BROWSER)
        }
        if (intent.getBooleanExtra(FloatingPillService.EXTRA_READ_CLIPBOARD, false)) {
            pendingClipboardRead = true
            intent.removeExtra(FloatingPillService.EXTRA_READ_CLIPBOARD)
        }
        val parsed = SharedMediaIntentParser.parse(intent) ?: return
        _pendingIncomingMedia.value = parsed
        // Clear handled action/data so configuration changes do not re-trigger the pill.
        intent.action = Intent.ACTION_MAIN
        intent.data = null
        intent.removeExtra(Intent.EXTRA_TEXT)
        intent.removeExtra(Intent.EXTRA_SUBJECT)
    }
}

@Composable
fun AppNavigation(
    settings: AppSettings,
    settingsStore: AppSettingsStore,
    incomingMedia: IncomingMediaIntent? = null,
    openBrowserTrigger: Int = 0,
    onConsumeIncomingMedia: () -> Unit = {},
    onWatchAlone: (IncomingMediaIntent) -> Unit = {},
    onActiveRoomChanged: (String) -> Unit = {}
) {
    var currentUser by remember { mutableStateOf(Firebase.auth.currentUser) }

    DisposableEffect(Unit) {
        val listener = FirebaseAuth.AuthStateListener { auth ->
            currentUser = auth.currentUser
        }
        Firebase.auth.addAuthStateListener(listener)
        onDispose { Firebase.auth.removeAuthStateListener(listener) }
    }

    AnimatedContent(
        targetState = currentUser?.uid,
        transitionSpec = {
            (fadeIn(animationSpec = tween(280)) + scaleIn(initialScale = 0.985f, animationSpec = tween(280))) togetherWith
                fadeOut(animationSpec = tween(180))
        },
        label = "auth_nav_transition"
    ) { uid ->
        if (uid == null) {
            AuthScreen(
                settings = settings,
                settingsStore = settingsStore,
                onAuthSuccess = { currentUser = Firebase.auth.currentUser }
            )
        } else {
            key(uid) {
                AuthenticatedNavGraph(
                    currentUserId = uid,
                    settings = settings,
                    settingsStore = settingsStore,
                    incomingMedia = incomingMedia,
                    openBrowserTrigger = openBrowserTrigger,
                    onConsumeIncomingMedia = onConsumeIncomingMedia,
                    onWatchAlone = onWatchAlone,
                    onActiveRoomChanged = onActiveRoomChanged
                )
            }
        }
    }
}

@Composable
private fun AuthenticatedNavGraph(
    currentUserId: String,
    settings: AppSettings,
    settingsStore: AppSettingsStore,
    incomingMedia: IncomingMediaIntent?,
    openBrowserTrigger: Int,
    onConsumeIncomingMedia: () -> Unit,
    onWatchAlone: (IncomingMediaIntent) -> Unit,
    onActiveRoomChanged: (String) -> Unit
) {
    val navController = rememberNavController()

    NavHost(
        navController = navController,
        startDestination = ROUTE_LOBBY
    ) {
        composable(ROUTE_LOBBY) {
            DisposableEffect(Unit) {
                onActiveRoomChanged("")
                onDispose { }
            }
            val lobbyVm: LobbyViewModel = viewModel(
                key = "lobby_$currentUserId",
                factory = viewModelFactory {
                    initializer {
                        val app = checkNotNull(this[APPLICATION_KEY])
                        val db = FirebaseFirestore.getInstance(app.getString(R.string.firestore_database_id))
                        LobbyViewModel(RoomRepository(db), currentUserId)
                    }
                }
            )
            LobbyScreen(
                viewModel = lobbyVm,
                settings = settings,
                settingsStore = settingsStore,
                incomingMedia = incomingMedia,
                openBrowserTrigger = openBrowserTrigger,
                onConsumeIncomingMedia = onConsumeIncomingMedia,
                onWatchAlone = onWatchAlone,
                onOpenRoom = { roomCode ->
                    navController.navigate("room/$roomCode") {
                        launchSingleTop = true
                    }
                }
            )
        }

        composable(
            route = ROUTE_ROOM,
            arguments = listOf(navArgument("roomCode") { type = NavType.StringType })
        ) { entry ->
            val roomCode = entry.arguments?.getString("roomCode").orEmpty()
            DisposableEffect(roomCode) {
                onActiveRoomChanged(roomCode)
                onDispose { onActiveRoomChanged("") }
            }
            val roomVm: RoomViewModel = viewModel(
                key = "room_${currentUserId}_$roomCode",
                factory = viewModelFactory {
                    initializer {
                        val app = checkNotNull(this[APPLICATION_KEY])
                        val db = FirebaseFirestore.getInstance(app.getString(R.string.firestore_database_id))
                        RoomViewModel(
                            appContext = app,
                            repository = RoomRepository(db),
                            roomCode = roomCode,
                            currentUserId = currentUserId
                        )
                    }
                }
            )
            RoomScreen(
                viewModel = roomVm,
                settings = settings,
                settingsStore = settingsStore,
                incomingMedia = incomingMedia,
                onConsumeIncomingMedia = onConsumeIncomingMedia,
                onWatchAlone = onWatchAlone,
                onBack = { navController.popBackStack() }
            )
        }
    }
}

private const val ROUTE_LOBBY = "lobby"
private const val ROUTE_ROOM = "room/{roomCode}"
