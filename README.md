<div align="center">
  <img src="./assets/readme/hero.png" alt="Syncora — Watch together, in sync." width="100%" />

  <h3>Different places. Same moment.</h3>
  <p>A shared screening room for friends: synchronized video, live chat and voice, on the web and Android.</p>

  <p>
    <a href="https://syncora-studio.github.io/syncora/"><strong>Launch web app ↗</strong></a>
    &nbsp;·&nbsp;
    <a href="https://github.com/syncora-studio/syncora/releases/latest"><strong>Get Android</strong></a>
    &nbsp;·&nbsp;
    <a href="#getting-started"><strong>Getting started</strong></a>
  </p>

  <p>
    <a href="https://github.com/syncora-studio/syncora/actions/workflows/build-and-deploy.yml"><img src="https://github.com/syncora-studio/syncora/actions/workflows/build-and-deploy.yml/badge.svg" alt="Build and deploy status" /></a>
    <a href="https://github.com/syncora-studio/syncora/releases/latest"><img src="https://img.shields.io/github/v/release/syncora-studio/syncora?label=release&color=9c9bff" alt="Latest release" /></a>
    <img src="https://img.shields.io/badge/Android-7.0%2B-74F0E0?logo=android&logoColor=white" alt="Android 7.0+" />
    <img src="https://img.shields.io/badge/Kotlin-Jetpack%20Compose-9C9BFF?logo=kotlin&logoColor=white" alt="Kotlin and Jetpack Compose" />
    <img src="https://img.shields.io/badge/Web-zero%20build-F2A2DE" alt="Zero-build web app" />
  </p>
</div>

---

## Features

<img src="./assets/readme/features.png" alt="Synchronized playback, private rooms, chat and voice notes, and live voice on Android" width="100%" />

Also included:

- **Media library** to save titles and organize the playback queue.
- **Video Explorer** and a browser extension to send videos to your library or room.
- **Android TV** launcher support.
- **Four languages:** English, Arabic, French and Spanish.

## How it works

<img src="./assets/readme/how-it-works.png" alt="Create a room, load a video, press play" width="100%" />

Both apps share room state through Firebase. See the [architecture guide](./docs/architecture.md).

## Getting started

### Web

No build step. From the repository root:

```bash
python3 -m http.server 8080 --directory web
```

Open <http://localhost:8080>. Configuration lives in `web/config.js`; shared features need an internet connection.

### Android

Requirements: Android Studio, the SDK version declared in `app/build.gradle.kts`, your `app/google-services.json` and a debug keystore.

```bash
./gradlew :app:assembleDebug
```

### Browser extension (Chrome · Edge · Brave)

1. Download `web/browser-extension.zip` (or the button on the website) and unzip it.
2. Open `chrome://extensions` or `edge://extensions`.
3. Enable **Developer mode**, click **Load unpacked** and select the unzipped folder.

The extension source is **not public**. The repository stores only the encrypted bundle `extension/source.enc`; CI decrypts it with the `EXT_SOURCE_KEY` secret and publishes an obfuscated build. To work on it locally:

```bash
export EXT_SOURCE_KEY=<secret>
node tools/extension_source_crypto.mjs unpack   # writes browser-extension/ (git-ignored)
node tools/build_extension_zip.mjs              # rebuilds web/browser-extension.zip
node tools/extension_source_crypto.mjs pack     # re-encrypt after edits
```

### Admin console (`/admin.html`)

Owner-only dashboard to watch and control the live app: users, rooms, every saved library item, and the ads switches.

1. Put your Google email in **both** places (keep them identical):
   - `web/config.js` → `ADMIN_EMAILS`
   - `firestore.rules` → `isAdmin()`
2. Deploy the rules (`firebase deploy --only firestore:rules`) and publish `web/`.
3. Open `/admin.html`, sign in with that Google account.

Inside the console you can close any room, delete a user profile with its data, remove library items, and turn ads on/off or set AdSense client/slots. Ads settings are saved in Firestore `config/site` and applied on the next page load; the player never shows ads. In demo mode (`/admin.html?demo=1`) the console opens with the local demo data.

### Where secrets go

- **Browser app + browser extension:** no server secrets. Public client settings live in `web/config.js` (`FIREBASE_CONFIG`, `ADMIN_EMAILS`, `ADS_CONFIG`, `ICE_CONFIG`). The extension only needs the Syncora URL and an optional room code in its own ⚙ settings.
- **Server secrets** (TURN API keys, paid metadata keys): Cloudflare Worker secrets only — `npx wrangler secret put NAME`. Never put them in `web/` or `browser-extension/`. See [cloudflare-worker/README.md](./cloudflare-worker/README.md).

### Cloudflare Worker (optional)

```bash
cd cloudflare-worker
npx wrangler login
npx wrangler deploy
```

Adds video metadata, stream probing and short-lived TURN credentials. Setup is in the [Worker guide](./cloudflare-worker/README.md).

<details>
<summary><strong>Deploying your own copy</strong></summary>

- Point the web and Android clients to the same Firebase project and named Firestore database (`web/config.js`, `firebase.json`, Android config).
- Deploy the rules in `firestore.rules`.
- Add your site to `ALLOWED_ORIGINS` in `cloudflare-worker/wrangler.toml`.
- Set up GitHub Pages and update the published links to your repository.
- Optional TURN build variables: `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL`.

</details>

## Project layout

```text
app/                 Android client (Kotlin, Compose, Media3)
web/                 Static web app: scripts, styles, assets, tests, video lab
browser-extension/   Manifest V3 source (local only, git-ignored; encrypted in extension/source.enc)
extension/           Encrypted extension source bundle
cloudflare-worker/   Optional metadata and TURN service
docs/                Architecture, design system, blueprint
assets/brand/        Logo and banner
.github/             CI/CD and contribution templates
```

## Testing

```bash
./gradlew :app:testDebugUnitTest              # Android unit tests
node --test web/tests/*.test.mjs              # Web tests
node --test cloudflare-worker/worker.test.mjs # Worker tests
```

Firestore rules tests (`firestore.test.js`) run against the Firebase emulator in [CI](https://github.com/syncora-studio/syncora/actions).

## Contributing

1. Open an [issue](https://github.com/syncora-studio/syncora/issues) for a bug or an idea.
2. Create a branch for your change.
3. Open a pull request with a clear summary, testing notes and screenshots for visual changes.

---

<div align="center">
  <img src="./assets/brand/syncora-mark.svg" width="56" height="56" alt="Syncora mark" />
  <br />
  <sub>Watch together, in sync.</sub>
</div>
