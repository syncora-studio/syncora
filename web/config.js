// PhaseSync Web Companion — Firebase Client Configuration
// Targets the exact same Firestore database as the Android app so rooms, chat,
// playback sync, queue, and WebRTC voice signals stay 100% compatible.

// ---------------------------------------------------------------------------
// WHERE DO SECRETS GO?
// 1. Public client settings (safe in the browser): this file.
//    There is no server secret in the browser app or the browser extension.
// 2. Real server secrets (TURN API keys, paid metadata keys): Cloudflare Worker
//    secrets, never in this file:
//      cd cloudflare-worker
//      npx wrangler secret put CF_TURN_KEY_ID
//      npx wrangler secret put CF_TURN_API_TOKEN
//      npx wrangler secret put METERED_DOMAIN
//      npx wrangler secret put METERED_API_KEY
//    See cloudflare-worker/README.md.
// 3. Admin access (owner-only dashboard at /admin.html):
//    put your Google account email in ADMIN_EMAILS below AND in
//    firestore.rules (the rule file cannot import JavaScript).
// ---------------------------------------------------------------------------
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBJ8CISBdusjbUUw9oX3WvPQw_-7rmkJZM",
  authDomain: "gen-lang-client-0310754340.firebaseapp.com",
  projectId: "gen-lang-client-0310754340",
  storageBucket: "gen-lang-client-0310754340.firebasestorage.app",
  messagingSenderId: "239109554008",
  databaseId: "ai-studio-android-phasesyn-2c6335be-3af4-4c7d-b19b-0047fd5cd66c",
  appCheckSiteKey: "",
};

// Owner-only admin dashboard (/admin.html). Keep in sync with firestore.rules.
export const ADMIN_EMAILS = ["syncora.contact@gmail.com"];
export const ADMIN_UIDS = [];

// Optional WebRTC TURN relay settings for calls across strict NATs / cellular networks.
// Leave turnUrls empty to use the default public Google STUN servers.
export const ICE_CONFIG = {
  turnUrls: [],
  turnUsername: "",
  turnCredential: "",
};

// Ads: fill adsenseClient (e.g. "ca-pub-1234567890123456") and the matching slot
// IDs from AdSense to serve real ads. While they stay empty, Syncora shows a
// small sponsored card for its own apps (never inside the player).
// The owner can also change these values live from /admin.html (stored in
// Firestore config/site and loaded by ads.js). The admin page overrides this file.
export const ADS_CONFIG = {
  enabled: true,
  houseAds: true,
  adsenseClient: "ca-pub-2617625400687078",
  slots: {
    landing: "6331947239",
    lobby: "7109988073",
    room: "4549548549",
  },
};
