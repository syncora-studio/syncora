// PhaseSync Web Companion — Firebase Client Configuration
// Targets the exact same Firestore database as the Android app so rooms, chat,
// playback sync, queue, and WebRTC voice signals stay 100% compatible.
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBJ8CISBdusjbUUw9oX3WvPQw_-7rmkJZM",
  authDomain: "gen-lang-client-0310754340.firebaseapp.com",
  projectId: "gen-lang-client-0310754340",
  storageBucket: "gen-lang-client-0310754340.firebasestorage.app",
  messagingSenderId: "239109554008",
  databaseId: "ai-studio-android-phasesyn-2c6335be-3af4-4c7d-b19b-0047fd5cd66c",
  appCheckSiteKey: "",
};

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
export const ADS_CONFIG = {
  enabled: true,
  houseAds: true,
  adsenseClient: "",
  slots: {
    landing: "",
    lobby: "",
    room: "",
  },
};

