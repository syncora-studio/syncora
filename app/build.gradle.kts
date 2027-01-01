import com.google.gms.googleservices.GoogleServicesPlugin.MissingGoogleServicesStrategy

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.kotlin.compose)
  alias(libs.plugins.google.devtools.ksp)
  alias(libs.plugins.secrets)
  alias(libs.plugins.google.services)
  alias(libs.plugins.firebase.crashlytics)
}

android {
  namespace = "com.syncora.app"
  compileSdk { version = release(37) { minorApiLevel = 0 } }

  defaultConfig {
    applicationId = "com.aistudio.phasesync.qvntxk"
    minSdk = 24
    targetSdk = 37

    val ciBuildNumber = (System.getenv("APP_BUILD_NUMBER") ?: "0").trim().toIntOrNull()?.coerceAtLeast(0) ?: 0
    val resolvedVersionCode = (System.getenv("APP_VERSION_CODE") ?: "").trim().toIntOrNull()?.takeIf { it > 0 }
      ?: (if (ciBuildNumber > 0) 1 + ciBuildNumber else 1)
    val resolvedVersionName = (System.getenv("APP_VERSION_NAME") ?: "").trim().ifEmpty {
      if (ciBuildNumber > 0) "1.0.$ciBuildNumber" else "1.0"
    }
    versionCode = resolvedVersionCode
    versionName = resolvedVersionName

    testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

    fun envQuoted(name: String): String {
      val escaped = (System.getenv(name) ?: "").trim()
        .replace("\\", "\\\\")
        .replace("\"", "\\\"")
      return "\"$escaped\""
    }
    buildConfigField("String", "TURN_URLS", envQuoted("TURN_URLS"))
    buildConfigField("String", "TURN_USERNAME", envQuoted("TURN_USERNAME"))
    buildConfigField("String", "TURN_CREDENTIAL", envQuoted("TURN_CREDENTIAL"))
    buildConfigField("int", "APP_BUILD_NUMBER", ciBuildNumber.toString())
    // AdMob: set ADMOB_APP_ID and ADMOB_BANNER_UNIT_ID (e.g. via repo secrets) to
    // serve real ads. Empty values fall back to Google's official test IDs so
    // debug builds never crash and never earn from invalid traffic.
    buildConfigField("String", "ADMOB_BANNER_UNIT_ID", envQuoted("ADMOB_BANNER_UNIT_ID"))
    manifestPlaceholders["admobAppId"] = envQuoted("ADMOB_APP_ID").trim('"').ifBlank {
      "ca-app-pub-3940256099942544~3347511713"
    }
  }

  // Do not remove or modify these signingConfigs. They are necessary for building, installing,
  // and updating Android apps in AI Studio.
  signingConfigs {
    create("release") {
      val envKeystorePath = System.getenv("KEYSTORE_PATH")?.trim().orEmpty()
      val envStorePassword = System.getenv("STORE_PASSWORD")?.trim().orEmpty()
      val envKeyPassword = System.getenv("KEY_PASSWORD")?.trim().orEmpty()
      val envKeyAlias = System.getenv("KEY_ALIAS")?.trim().orEmpty()
      val defaultUploadJks = file("${rootDir}/my-upload-key.jks")
      val debugJks = file("${rootDir}/debug.keystore")
      val hasReleaseSecrets = envKeystorePath.isNotEmpty() && envStorePassword.isNotEmpty() && envKeyPassword.isNotEmpty()
      // Without a dedicated release keystore, sign the release build with the debug keystore
      // so release APKs can still be built and installed. Same key = upgrades keep working.
      val useDebugKeystoreFallback = !hasReleaseSecrets && !defaultUploadJks.isFile && debugJks.isFile
      if (useDebugKeystoreFallback) {
        storeFile = debugJks
        storePassword = "android"
        keyAlias = "androiddebugkey"
        keyPassword = "android"
      } else {
        storeFile = file(envKeystorePath.ifEmpty { defaultUploadJks.absolutePath })
        storePassword = envStorePassword.ifEmpty { null }
        keyAlias = envKeyAlias.ifEmpty { "upload" }
        keyPassword = envKeyPassword.ifEmpty { null }
      }
    }
    create("debugConfig") {
      storeFile = file("${rootDir}/debug.keystore")
      storePassword = "android"
      keyAlias = "androiddebugkey"
      keyPassword = "android"
    }
  }

  buildTypes {
    release {
      isCrunchPngs = true
      isMinifyEnabled = true
      isShrinkResources = true
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
      // Do not remove or modify this signingConfig assignment. It is necessary for Android apps in
      // AI Studio.
      signingConfig = signingConfigs.getByName("release")
    }
    debug {
      // Do not remove or modify this signingConfig assignment. It is necessary for Android apps in
      // AI Studio.
      signingConfig = signingConfigs.getByName("debugConfig")
    }
  }
  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_11
    targetCompatibility = JavaVersion.VERSION_11
  }
  buildFeatures {
    compose = true
    buildConfig = true
  }
  testOptions { unitTests { isIncludeAndroidResources = true } }
  dependenciesInfo {
    includeInApk = false
    includeInBundle = true
  }
}

// Configure the Secrets Gradle Plugin to use .env and .env.example files
// to match the convention used in Web projects.
secrets {
  propertiesFileName = ".env"
  defaultPropertiesFileName = ".env.example"
  ignoreList.add("FIREBASE_APPCHECK_DEBUG_TOKEN")
}

googleServices { missingGoogleServicesStrategy = MissingGoogleServicesStrategy.ERROR }

// Some unused dependencies are commented out below instead of being removed.
// This makes it easy to add them back in the future if needed.
dependencies {
  implementation(platform(libs.androidx.compose.bom))
  implementation(platform(libs.firebase.bom))
  // implementation(libs.accompanist.permissions)
  implementation(libs.androidx.activity.compose)
  // implementation(libs.androidx.camera.camera2)
  // implementation(libs.androidx.camera.core)
  // implementation(libs.androidx.camera.lifecycle)
  // implementation(libs.androidx.camera.view)
  implementation(libs.androidx.compose.material.icons.core)
  implementation(libs.androidx.compose.material.icons.extended)
  implementation(libs.androidx.compose.material3)
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.graphics)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.webkit)
  // implementation(libs.androidx.datastore.preferences)
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.lifecycle.viewmodel.compose)
  implementation(libs.androidx.navigation.compose)
  // implementation(libs.androidx.room.ktx)
  // implementation(libs.androidx.room.runtime)
  implementation(libs.coil.compose)
  // implementation(libs.converter.moshi)
  // implementation(libs.firebase.ai)
  implementation(libs.firebase.firestore)
  implementation(libs.firebase.auth)
  implementation(libs.androidx.credentials)
  implementation(libs.androidx.credentials.play.services)
  implementation(libs.googleid)
  implementation(libs.firebase.appcheck)
  releaseImplementation(libs.firebase.appcheck.playintegrity)
  debugImplementation(libs.firebase.appcheck.debug)
  implementation(libs.firebase.crashlytics)
  implementation(libs.androidx.media3.exoplayer)
  implementation(libs.androidx.media3.exoplayer.dash)
  implementation(libs.androidx.media3.exoplayer.hls)
  implementation(libs.androidx.media3.ui)
  implementation(libs.play.app.update.ktx)
  implementation(libs.zxing.core)
  implementation(libs.play.services.code.scanner)
  implementation(libs.play.services.ads)
  implementation(libs.androidx.window)
  implementation(libs.stream.webrtc.android)
  implementation(libs.kotlinx.coroutines.android)
  implementation(libs.kotlinx.coroutines.core)
  // implementation(libs.logging.interceptor)
  // implementation(libs.moshi.kotlin)
  implementation(libs.okhttp)
  // implementation(libs.play.services.location)
  // implementation(libs.retrofit)
  testImplementation(libs.androidx.compose.ui.test.junit4)
  testImplementation(libs.androidx.core)
  testImplementation(libs.androidx.junit)
  testImplementation(libs.junit)
  testImplementation(libs.kotlinx.coroutines.test)
  testImplementation(libs.robolectric)
  androidTestImplementation(platform(libs.androidx.compose.bom))
  androidTestImplementation(libs.androidx.compose.ui.test.junit4)
  androidTestImplementation(libs.androidx.espresso.core)
  androidTestImplementation(libs.androidx.junit)
  androidTestImplementation(libs.androidx.runner)
  debugImplementation(libs.androidx.compose.ui.test.manifest)
  debugImplementation(libs.androidx.compose.ui.tooling)
  // "ksp"(libs.androidx.room.compiler)
  // "ksp"(libs.moshi.kotlin.codegen)
}
