// Smart cover (poster) capture for Syncora Web.
// Finds an anime cover by the video title (AniList, no API key) or captures a
// frame from the video, compresses it to a small JPEG data URL, and returns a
// value ready for the Firestore `posterUrl` field.
import { safeHttpUrl, extractYouTubeIdFromUrl, safePosterUrl, isPosterDataUrl, POSTER_DATA_URL_MAX } from "./dom.js";

export { safePosterUrl, isPosterDataUrl, POSTER_DATA_URL_MAX };
export const POSTER_URL_MAX = 1000;
const COVER_DATA_URL_MAX = 45000;
const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const ANILIST_QUERY =
  "query ($search: String) { Page(perPage: 6) { media(search: $search, type: ANIME) { id title { romaji english } synonyms coverImage { extraLarge large medium } } } }";
const MIN_MATCH_SCORE = 0.66;

const posterCache = new Map();

const ORDINAL_WORDS = {
  first: "1", second: "2", third: "3", fourth: "4", fifth: "5",
  sixth: "6", seventh: "7", eighth: "8", ninth: "9", tenth: "10",
};

/**
 * Turns "Black Clover 2nd Season | Watch online" into tokens like
 * ["black", "clover", "2", "season"] so titles compare reliably.
 */
export function normalizeTitleTokens(raw) {
  let s = String(raw || "").toLowerCase();
  s = s.split("|")[0];
  s = s.replace(/\s+[-–—]\s+(?:watch|stream|online|free|full|episode|series)\b.*$/i, " ");
  s = s.replace(/\[[^\]]*\]|\([^)]*\)/g, " ");
  s = s.replace(/\.(?:mp4|mkv|webm|m3u8|mpd|mov|avi)\b/g, " ");
  s = s.replace(/\b(\d+)(?:st|nd|rd|th)\b/g, "$1");
  s = s.replace(/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\b/g, (m) => ORDINAL_WORDS[m] || m);
  s = s.replace(/\bs(\d{1,2})\b/g, "season $1");
  s = s.replace(
    /\b(?:watch|stream|streaming|online|free|full|episodes?|ep|subbed|dubbed|subs?|dubs?|eng|english|arabic|hindi|1080p|720p|480p|360p|hd|fhd|4k|series|anime|movie)\b/g,
    " "
  );
  const tokens = s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  // Canonical season order: "season 2" -> "2 season".
  for (let i = 0; i < tokens.length - 1; i++) {
    if (tokens[i] === "season" && /^\d{1,2}$/.test(tokens[i + 1])) {
      tokens[i] = tokens[i + 1];
      tokens[i + 1] = "season";
      i++;
    }
  }
  return tokens;
}

function seasonOf(tokens) {
  const idx = tokens.indexOf("season");
  if (idx < 0) return 0;
  const next = tokens[idx + 1];
  if (next && /^\d{1,2}$/.test(next)) return Number(next);
  const prev = tokens[idx - 1];
  if (prev && /^\d{1,2}$/.test(prev)) return Number(prev);
  return 0;
}

/** Similarity score 0..1 between a query title and a candidate title. */
export function titleSimilarity(query, candidate) {
  const a = normalizeTitleTokens(query);
  const b = normalizeTitleTokens(candidate);
  if (!a.length || !b.length) return 0;
  if (a.join(" ") === b.join(" ")) return 1;
  const counts = new Map();
  for (const t of a) counts.set(t, (counts.get(t) || 0) + 1);
  let common = 0;
  for (const t of b) {
    const n = counts.get(t) || 0;
    if (n > 0) {
      common += 1;
      counts.set(t, n - 1);
    }
  }
  let dice = (2 * common) / (a.length + b.length);
  const sa = seasonOf(a);
  const sb = seasonOf(b);
  if (sa && sb && sa !== sb) return 0;
  if ((sa && !sb) || (!sa && sb)) dice *= 0.72;
  return dice;
}

function withTimeout(timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

/** Finds the best matching anime cover URL for a title. Returns "" when unsure. */
export async function findAnimeCover(title, { timeoutMs = 4500 } = {}) {
  const clean = String(title || "").trim();
  if (clean.length < 2) return "";
  const cacheKey = normalizeTitleTokens(clean).join(" ");
  if (!cacheKey) return "";
  if (posterCache.has("anime:" + cacheKey)) return posterCache.get("anime:" + cacheKey);
  let result = "";
  const guard = withTimeout(timeoutMs);
  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query: ANILIST_QUERY, variables: { search: clean } }),
      signal: guard.signal,
    });
    if (res.ok) {
      const payload = await res.json();
      const media = payload?.data?.Page?.media || [];
      let best = null;
      let bestScore = 0;
      for (const item of media) {
        const names = [
          item?.title?.romaji,
          item?.title?.english,
          ...(Array.isArray(item?.synonyms) ? item.synonyms : []),
        ].filter(Boolean);
        for (const name of names) {
          const score = titleSimilarity(clean, name);
          if (score > bestScore) {
            bestScore = score;
            best = item;
          }
        }
      }
      if (best && bestScore >= MIN_MATCH_SCORE) {
        const img = best.coverImage || {};
        result = safeHttpUrl(img.extraLarge || img.large || img.medium || "");
      }
    }
  } catch {
    result = "";
  } finally {
    guard.clear();
  }
  posterCache.set("anime:" + cacheKey, result);
  return result;
}

async function loadDrawable(blob) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close?.() };
    } catch {
      // Fall through to the <img> path.
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const node = new Image();
      node.onload = () => resolve(node);
      node.onerror = () => reject(new Error("bad image"));
      node.src = url;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      release: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

function drawCompressed(source, width, height, { maxWidth = 400, quality = 0.7, maxChars = COVER_DATA_URL_MAX } = {}) {
  const baseW = Math.max(1, width || 1);
  const baseH = Math.max(1, height || 1);
  const scales = [1, 0.8, 0.62, 0.48];
  const qualities = [quality, 0.6, 0.5, 0.42];
  let best = "";
  for (const scale of scales) {
    const w = Math.max(2, Math.min(maxWidth, Math.round(baseW * scale)));
    const h = Math.max(2, Math.round((baseH / baseW) * w));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.fillStyle = "#0e0e11";
    ctx.fillRect(0, 0, w, h);
    try {
      ctx.drawImage(source, 0, 0, w, h);
    } catch {
      return ""; // Tainted canvas (video/image without CORS).
    }
    for (const q of qualities) {
      const data = canvas.toDataURL("image/jpeg", q);
      if (data.length <= maxChars) return data;
      if (!best || data.length < best.length) best = data;
    }
  }
  return best && best.length <= maxChars ? best : "";
}

function isMostlyBlack(ctx, width, height) {
  try {
    const data = ctx.getImageData(0, 0, width, height).data;
    let total = 0;
    let samples = 0;
    const stepX = Math.max(1, Math.floor(width / 12));
    const stepY = Math.max(1, Math.floor(height / 12));
    for (let y = 0; y < height; y += stepY) {
      for (let x = 0; x < width; x += stepX) {
        const i = (y * width + x) * 4;
        total += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        samples += 1;
      }
    }
    return samples === 0 || total / samples < 16;
  } catch {
    return true;
  }
}

/** Compresses a remote image URL into a small JPEG data URL. Returns "" on failure. */
export async function compressImageUrlToDataUrl(url, { maxWidth = 400, quality = 0.7, timeoutMs = 5000 } = {}) {
  const clean = safeHttpUrl(url);
  if (!clean) return "";
  const guard = withTimeout(timeoutMs);
  try {
    const res = await fetch(clean, { mode: "cors", credentials: "omit", signal: guard.signal });
    if (!res.ok) return "";
    const blob = await res.blob();
    if (!String(blob.type || "").startsWith("image/")) return "";
    const drawable = await loadDrawable(blob);
    try {
      return drawCompressed(drawable.source, drawable.width, drawable.height, { maxWidth, quality });
    } finally {
      drawable.release();
    }
  } catch {
    return "";
  } finally {
    guard.clear();
  }
}

/** Captures the current frame of an existing <video> element as a compressed cover. */
export function captureFrameFromVideoElement(video, { maxWidth = 420, quality = 0.7, maxChars = COVER_DATA_URL_MAX } = {}) {
  if (!video || !video.videoWidth || !video.videoHeight) return "";
  try {
    const scale = Math.min(1, maxWidth / video.videoWidth);
    const w = Math.max(2, Math.round(video.videoWidth * scale));
    const h = Math.max(2, Math.round(video.videoHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.drawImage(video, 0, 0, w, h);
    if (isMostlyBlack(ctx, w, h)) return "";
    for (const q of [quality, 0.58, 0.48]) {
      const data = canvas.toDataURL("image/jpeg", q);
      if (data.length <= maxChars) return data;
    }
    return "";
  } catch {
    return ""; // Tainted canvas.
  }
}

/** Opens a detached copy of a direct video URL, seeks a bit into it, and captures a frame. */
export function captureFrameFromSource(url, { maxWidth = 420, timeoutMs = 2600 } = {}) {
  const clean = safeHttpUrl(url);
  if (!clean) return Promise.resolve("");
  if (/\.(?:m3u8|mpd)(?:[?#]|$)/i.test(clean)) return Promise.resolve("");
  return new Promise((resolve) => {
    let done = false;
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.crossOrigin = "anonymous";
    const finish = (value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        video.removeAttribute("src");
        video.load();
      } catch {
        // Ignore cleanup errors.
      }
      resolve(value || "");
    };
    const timer = setTimeout(() => finish(""), timeoutMs);
    video.addEventListener("error", () => finish(""), { once: true });
    video.addEventListener("loadeddata", () => {
      try {
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
        video.currentTime = duration > 0 ? Math.min(Math.max(0.5, duration * 0.12), Math.max(0.5, duration - 0.5)) : 0.5;
      } catch {
        finish(captureFrameFromVideoElement(video, { maxWidth }));
      }
    }, { once: true });
    video.addEventListener("seeked", () => finish(captureFrameFromVideoElement(video, { maxWidth })), { once: true });
    video.src = clean;
    try {
      video.load();
    } catch {
      finish("");
    }
  });
}

/**
 * Smart cover resolver:
 *  1. keep an existing valid poster
 *  2. YouTube thumbnail
 *  3. anime cover by title (AniList), compressed
 *  4. frame captured from the video, compressed
 */
export async function resolveSmartPoster({
  title = "",
  mediaUrl = "",
  posterUrl = "",
  frameProvider = null,
  allowSourceFrame = true,
} = {}) {
  const existing = safePosterUrl(posterUrl);
  if (existing) return existing;

  const ytId = extractYouTubeIdFromUrl(mediaUrl);
  if (ytId) return `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;

  const cleanMedia = safeHttpUrl(mediaUrl);
  const cacheKey = `${normalizeTitleTokens(title).join(" ")}|${cleanMedia}|${allowSourceFrame ? 1 : 0}`;
  if (posterCache.has("poster:" + cacheKey)) return posterCache.get("poster:" + cacheKey);

  let result = "";
  const coverUrl = await findAnimeCover(title);
  if (coverUrl) {
    result = await compressImageUrlToDataUrl(coverUrl);
    if (!result) result = coverUrl; // CORS blocked: keep the small CDN cover URL.
  }

  if (!result && typeof frameProvider === "function") {
    try {
      result = safePosterUrl(await frameProvider());
    } catch {
      result = "";
    }
  }

  if (!result && allowSourceFrame && cleanMedia) {
    result = await captureFrameFromSource(cleanMedia);
  }

  posterCache.set("poster:" + cacheKey, result);
  return result;
}

export function clearPosterCache() {
  posterCache.clear();
}
