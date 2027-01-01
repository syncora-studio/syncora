// Syncora Web ads — small, clearly labelled, never inside the player.
// 1. If ADS_CONFIG.adsenseClient + slots.<placement> are set, real Google AdSense
//    units load in the matching [data-ad-placement] slots.
// 2. Otherwise a compact house card promotes Syncora's own apps (useful, no
//    tracking, dismissible, remembered per placement).
import { ADS_CONFIG } from "../config.js";
import { t, applyTranslations } from "./i18n.js";
import { store } from "./state.js";

const APK_URL = "https://github.com/syncora-studio/syncora/releases/latest/download/Syncora-release.apk";

const HOUSE_ADS = {
  landing: {
    icon: "ext",
    titleKey: "ads.extTitle",
    bodyKey: "ads.extBody",
    ctaKey: "ads.extCta",
    href: "./browser-extension.zip",
    download: "Syncora-Video-Explorer.zip",
  },
  lobby: {
    icon: "apk",
    titleKey: "ads.apkTitle",
    bodyKey: "ads.apkBody",
    ctaKey: "ads.apkCta",
    href: APK_URL,
    download: "",
    apk: true,
  },
  room: {
    icon: "ext",
    titleKey: "ads.extTitle",
    bodyKey: "ads.extBody",
    ctaKey: "ads.extCta",
    href: "./browser-extension.zip",
    download: "Syncora-Video-Explorer.zip",
  },
};

const ICONS = {
  ext: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 16v1a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-1"/><path d="m12 12-4-4h3V4h2v4h3l-4 4Z"/></svg>',
  apk: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/></svg>',
};

let adsenseRequested = false;
let lastConfig = ADS_CONFIG;
const CONSENT_KEY = "syncora.ads.consent";

function loadAdsense(client) {
  if (adsenseRequested) return;
  adsenseRequested = true;
  // The static verification snippet in each HTML page already loads the same script.
  if (document.querySelector('script[src*="adsbygoogle.js"]')) return;
  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  document.head.appendChild(script);
}

function mountAdsense(slot, client, slotId) {
  const ins = document.createElement("ins");
  ins.className = "adsbygoogle";
  ins.style.display = "block";
  ins.dataset.adClient = client;
  ins.dataset.adSlot = slotId;
  ins.dataset.adFormat = "auto";
  ins.dataset.fullWidthResponsive = "true";
  slot.replaceChildren(ins);
  slot.hidden = false;
  loadAdsense(client);
  try {
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  } catch {
    // AdSense not ready yet; the script will fill the unit when it loads.
  }
}

function houseDismissed(placement) {
  try {
    return localStorage.getItem(`syncora.ad.hide.${placement}`) === "1";
  } catch {
    return false;
  }
}

function adsConsent() {
  try {
    const value = localStorage.getItem(CONSENT_KEY);
    return value === "granted" || value === "denied" ? value : "";
  } catch {
    return "";
  }
}

function setAdsConsent(value) {
  try {
    localStorage.setItem(CONSENT_KEY, value);
  } catch {
    // Storage unavailable: the choice applies to this page view only.
  }
}

function setupConsentBanner() {
  const banner = document.getElementById("cookie-consent");
  if (!banner) return;
  if (adsConsent()) {
    banner.classList.add("hidden");
    return;
  }
  banner.classList.remove("hidden");
  applyTranslations(banner);
  banner.querySelector("#cookie-accept")?.addEventListener("click", () => {
    setAdsConsent("granted");
    banner.classList.add("hidden");
    renderAds(lastConfig);
  });
  banner.querySelector("#cookie-decline")?.addEventListener("click", () => {
    setAdsConsent("denied");
    banner.classList.add("hidden");
    renderAds(lastConfig);
  });
}

function dismissHouse(placement, slot) {
  try {
    localStorage.setItem(`syncora.ad.hide.${placement}`, "1");
  } catch {
    // Storage unavailable (private mode): hide for this page view only.
  }
  slot.replaceChildren();
  slot.hidden = true;
}

function mountHouseAd(slot, placement) {
  const ad = HOUSE_ADS[placement];
  if (!ad || houseDismissed(placement)) {
    slot.hidden = true;
    return;
  }
  const card = document.createElement("div");
  card.className = "ad-slot-inner";
  card.setAttribute("role", "complementary");
  card.setAttribute("aria-label", t("ads.sponsored"));

  const icon = document.createElement("span");
  icon.className = "ad-slot-icon";
  icon.innerHTML = ICONS[ad.icon];

  const copy = document.createElement("div");
  copy.className = "ad-slot-copy";
  const tag = document.createElement("span");
  tag.className = "ad-slot-tag";
  tag.dataset.i18n = "ads.sponsored";
  const title = document.createElement("strong");
  title.dataset.i18n = ad.titleKey;
  const body = document.createElement("span");
  body.className = "ad-slot-body";
  body.dataset.i18n = ad.bodyKey;
  copy.append(tag, title, body);

  const cta = document.createElement("a");
  cta.className = "ad-slot-cta";
  cta.href = ad.href;
  if (ad.download) cta.setAttribute("download", ad.download);
  if (ad.apk) cta.setAttribute("data-apk-download", "");
  cta.dataset.i18n = ad.ctaKey;

  const close = document.createElement("button");
  close.type = "button";
  close.className = "ad-slot-close";
  close.title = t("ads.hide");
  close.setAttribute("aria-label", t("ads.hide"));
  close.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  close.addEventListener("click", () => dismissHouse(placement, slot));

  card.append(icon, copy, cta, close);
  slot.replaceChildren(card);
  slot.hidden = false;
  applyTranslations(card);
  // applyTranslations sets textContent for <a data-i18n>, which drops the href text only; href stays.
}

function renderAds(config) {
  lastConfig = config;
  const slots = config.slots || {};
  const client = String(config.adsenseClient || "").trim();
  document.querySelectorAll("[data-ad-placement]").forEach((slot) => {
    const placement = slot.getAttribute("data-ad-placement");
    if (!placement) return;
    if (config.enabled === false) {
      slot.replaceChildren();
      slot.hidden = true;
      return;
    }
    const slotId = String(slots[placement] || "").trim();
    if (client && slotId && adsConsent() === "granted") {
      mountAdsense(slot, client, slotId);
    } else if (config.houseAds !== false) {
      mountHouseAd(slot, placement);
    } else {
      slot.replaceChildren();
      slot.hidden = true;
    }
  });
}

// Owner settings saved from /admin.html live in Firestore config/site and
// override the static ADS_CONFIG above. If the read fails, the static config stays.
async function refreshAdsFromAdmin() {
  for (let i = 0; i < 24; i += 1) {
    if (store.backendReady && store.db && store.fsApi?.getDoc) break;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  if (!store.backendReady || !store.db || !store.fsApi?.getDoc) return;
  try {
    const snap = await store.fsApi.getDoc(store.fsApi.doc(store.db, "config", "site"));
    if (!snap || typeof snap.exists !== "function" || !snap.exists()) return;
    const remote = snap.data() || {};
    const merged = {
      ...ADS_CONFIG,
      ...(typeof remote.adsEnabled === "boolean" ? { enabled: remote.adsEnabled } : {}),
      ...(typeof remote.houseAds === "boolean" ? { houseAds: remote.houseAds } : {}),
      ...(typeof remote.adsenseClient === "string" ? { adsenseClient: remote.adsenseClient } : {}),
      ...(remote.slots && typeof remote.slots === "object" ? { slots: { ...(ADS_CONFIG.slots || {}), ...remote.slots } } : {}),
    };
    renderAds(merged);
  } catch {
    // Keep the static config when config/site is unreadable.
  }
}

export function initAds() {
  if (!ADS_CONFIG || ADS_CONFIG.enabled === false) return;
  renderAds(ADS_CONFIG);
  setupConsentBanner();
  refreshAdsFromAdmin();
}
