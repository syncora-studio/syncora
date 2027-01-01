import { store, actions, displayName, photoUrl } from "./state.js";
import { desiredPresence, presenceLabel } from "./presence.js";
import { t } from "./i18n.js";
import {
  $,
  el,
  resolvedPosterUrl,
  formatTimecode,
  normalizeFriendCode,
  generateFriendCode,
  sanitizeAvatarValue,
  sanitizeUsernameValue,
  buildSocialUrl,
  renderAvatarPreviewEl,
  compressAvatarFileToDataUrl,
  showToast,
  showErrorBox,
} from "./dom.js";

let webOnboardingPrompted = false;
let pendingProfilePhoto = "";
let profileModalIsOnboarding = false;
let profilePreviousFocus = null;

// Presence is published at transitions and at most once every four minutes.
let presenceCode = "";
let presenceLastActivity = Date.now();
let presenceLastSent = 0;
let presenceLastState = "";
let presenceTimer = null;
let presenceWrite = Promise.resolve();
const friendPresence = new Map();
const presenceSubscriptions = new Map();

export function applyProfileHeaderUi() {
  const name = (store.userProfile?.displayName || displayName()).trim();
  const avatarRaw = sanitizeAvatarValue(store.userProfile?.photoUrl || photoUrl());
  if ($("lobby-user-name")) $("lobby-user-name").textContent = name;
  const imgEl = $("lobby-avatar");
  const fbEl = $("lobby-avatar-fallback");
  if (avatarRaw && !avatarRaw.startsWith("preset:")) {
    if (imgEl) {
      imgEl.src = avatarRaw;
      imgEl.classList.remove("hidden");
    }
    if (fbEl) fbEl.classList.add("hidden");
  } else {
    if (imgEl) imgEl.classList.add("hidden");
    if (fbEl) {
      fbEl.textContent = name.charAt(0).toUpperCase() || "G";
      fbEl.className = "avatar";
      if (avatarRaw.startsWith("preset:")) {
        fbEl.classList.add(`preset-${avatarRaw.slice(7)}`);
      }
      fbEl.classList.remove("hidden");
    }
  }
  const code = store.userProfile?.friendCode || "------";
  if ($("friends-my-code")) $("friends-my-code").textContent = code;
  if ($("profile-friend-code")) $("profile-friend-code").textContent = code;
  startPresence();
}

async function syncFriendCodeEntry(code, name, photo, bio, username = "", tiktok = "", youtube = "", instagram = "") {
  if (!store.currentUser || !/^[A-Z0-9]{6,8}$/.test(code)) return;
  const { doc, getDoc, serverTimestamp, setDoc, updateDoc } = store.fsApi;
  try {
    const codeRef = doc(store.db, "friendCodes", code);
    const snap = await getDoc(codeRef);
    const safeName = String(name || displayName()).trim().slice(0, 60) || "Observer";
    const safeBio = String(bio || "").trim().slice(0, 160);
    const safePhoto = sanitizeAvatarValue(photo || photoUrl());
    const safeUsername = sanitizeUsernameValue(username);
    const common = {
      displayName: safeName,
      photoUrl: safePhoto,
      bio: safeBio,
      username: safeUsername,
      tiktok: String(tiktok || "").trim().slice(0, 120),
      youtube: String(youtube || "").trim().slice(0, 120),
      instagram: String(instagram || "").trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists() && snap.data()?.userId === store.currentUser.uid) {
      await updateDoc(codeRef, common);
    } else if (!snap.exists()) {
      await setDoc(codeRef, {
        userId: store.currentUser.uid,
        code,
        ...common,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn("Friend code sync error:", err);
  }
}

async function allocateUniqueFriendCode() {
  const { doc, getDoc } = store.fsApi;
  for (let i = 0; i < 6; i += 1) {
    const candidate = generateFriendCode();
    try {
      const snap = await getDoc(doc(store.db, "friendCodes", candidate));
      if (!snap.exists() || snap.data()?.userId === store.currentUser?.uid) return candidate;
    } catch {
      return candidate;
    }
  }
  return generateFriendCode();
}

export async function upsertUserProfile(lastRoomCode = null) {
  if (!store.currentUser) return;
  const { doc, getDoc, serverTimestamp, setDoc, updateDoc } = store.fsApi;
  try {
    const ref = doc(store.db, "users", store.currentUser.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() || {};
      const existingName = String(existing.displayName || "").trim();
      const existingBio = String(existing.bio || "").slice(0, 160);
      const existingPhoto = sanitizeAvatarValue(existing.photoUrl || photoUrl());
      const existingUsername = sanitizeUsernameValue(existing.username || "");
      const existingTiktok = String(existing.tiktok || "").trim().slice(0, 120);
      const existingYoutube = String(existing.youtube || "").trim().slice(0, 120);
      const existingInstagram = String(existing.instagram || "").trim().slice(0, 120);
      let friendCode = normalizeFriendCode(existing.friendCode || "");
      if (friendCode.length < 6) {
        friendCode = await allocateUniqueFriendCode();
      }
      const nextName = existingName || displayName();
      const payload = {
        displayName: nextName.slice(0, 60),
        photoUrl: existingPhoto,
        bio: existingBio,
        friendCode,
        updatedAt: serverTimestamp(),
      };
      if (lastRoomCode) payload.lastRoomCode = lastRoomCode;
      await updateDoc(ref, payload);
      store.userProfile = { userId: store.currentUser.uid, ...existing, ...payload };
      await syncFriendCodeEntry(
        friendCode, nextName, existingPhoto, existingBio,
        existingUsername, existingTiktok, existingYoutube, existingInstagram
      );
    } else {
      const friendCode = await allocateUniqueFriendCode();
      const nextName = displayName().slice(0, 60);
      const nextPhoto = sanitizeAvatarValue(photoUrl());
      const payload = {
        userId: store.currentUser.uid,
        displayName: nextName,
        photoUrl: nextPhoto,
        bio: "",
        username: "",
        tiktok: "",
        youtube: "",
        instagram: "",
        profileCompleted: false,
        friendCode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (lastRoomCode) payload.lastRoomCode = lastRoomCode;
      await setDoc(ref, payload);
      store.userProfile = { ...payload };
      await syncFriendCodeEntry(friendCode, nextName, nextPhoto, "");
    }
    applyProfileHeaderUi();
    if (!webOnboardingPrompted && store.userProfile && !store.userProfile.profileCompleted && !store.userProfile.username) {
      webOnboardingPrompted = true;
      openProfileModal(true);
    }
  } catch (err) {
    console.warn("Profile sync error:", err);
  }
}

async function saveUserProfile({ displayNameRaw, bioRaw, usernameRaw, photoRaw, tiktokRaw, youtubeRaw, instagramRaw, completed = true }) {
  if (!store.currentUser) return;
  const { doc, serverTimestamp, setDoc, updateDoc } = store.fsApi;
  const nextName = String(displayNameRaw || "").trim().slice(0, 60);
  const nextBio = String(bioRaw || "").trim().slice(0, 160);
  const rawUsername = String(usernameRaw || "").trim().replace(/^@+/, "");
  if (rawUsername && !/^[a-z0-9._]{3,30}$/i.test(rawUsername)) {
    throw new Error("Username must be 3-30 characters: letters, numbers, dot or underscore.");
  }
  const nextUsername = sanitizeUsernameValue(rawUsername);
  const nextPhoto = sanitizeAvatarValue(photoRaw ?? store.userProfile?.photoUrl ?? photoUrl());
  const nextTiktok = String(tiktokRaw || "").trim().slice(0, 120);
  const nextYoutube = String(youtubeRaw || "").trim().slice(0, 120);
  const nextInstagram = String(instagramRaw || "").trim().slice(0, 120);
  if (!nextName) throw new Error("Display name is required.");
  const ref = doc(store.db, "users", store.currentUser.uid);
  const friendCode = normalizeFriendCode(store.userProfile?.friendCode || "") || (await allocateUniqueFriendCode());
  const payload = {
    displayName: nextName,
    bio: nextBio,
    username: nextUsername,
    photoUrl: nextPhoto,
    tiktok: nextTiktok,
    youtube: nextYoutube,
    instagram: nextInstagram,
    profileCompleted: Boolean(completed),
    friendCode,
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(ref, payload);
  } catch (err) {
    // The profile document can be missing when the first sync failed.
    if (!String(err?.code || "").includes("not-found")) throw err;
    const created = { userId: store.currentUser.uid, ...payload, createdAt: serverTimestamp() };
    await setDoc(ref, created);
  }
  store.userProfile = { ...(store.userProfile || {}), ...payload };
  await syncFriendCodeEntry(
    friendCode, nextName, nextPhoto, nextBio,
    nextUsername, nextTiktok, nextYoutube, nextInstagram
  );
  applyProfileHeaderUi();
}

export function publishPresence(forcedState = "") {
  if (!store.backendReady || !store.currentUser || !presenceCode || !navigator.onLine) return;
  const { doc, serverTimestamp, updateDoc } = store.fsApi;
  const state = forcedState || desiredPresence({
    visible: !document.hidden,
    online: navigator.onLine,
    lastActivityMs: presenceLastActivity,
  });
  const now = Date.now();
  if (state === presenceLastState && now - presenceLastSent < 4 * 60 * 1000) return;
  const code = presenceCode;
  presenceLastState = state;
  presenceLastSent = now;
  presenceWrite = presenceWrite.catch(() => {}).then(() =>
    updateDoc(doc(store.db, "friendCodes", code), {
      presenceState: state,
      presenceUpdatedAt: serverTimestamp(),
    })
  ).catch(() => {
    if (presenceCode === code) presenceLastSent = 0;
  });
}

export function startPresence() {
  const code = normalizeFriendCode(store.userProfile?.friendCode || "");
  if (!store.currentUser || !/^[A-Z0-9]{6,8}$/.test(code) || code === presenceCode) return;
  stopPresence();
  presenceCode = code;
  presenceLastActivity = Date.now();
  publishPresence();
  presenceTimer = setInterval(() => {
    // Hidden tabs do not write presence. The visibilitychange handler sends
    // the afk/online state once, so this keeps Firestore writes low.
    if (!document.hidden) publishPresence();
    updateFriendPresenceLabels();
  }, 60 * 1000);
}

export function stopPresence() {
  if (presenceTimer) clearInterval(presenceTimer);
  presenceTimer = null;
  presenceCode = "";
  presenceLastState = "";
  presenceLastSent = 0;
  clearFriendPresence();
}

export function clearFriendPresence() {
  for (const unsubscribe of presenceSubscriptions.values()) unsubscribe();
  presenceSubscriptions.clear();
  friendPresence.clear();
}

const PRESENCE_KEYS = { online: "presence.online", afk: "presence.afk", offline: "presence.offline", unknown: "presence.unknown" };

function updateFriendPresenceLabels() {
  document.querySelectorAll("[data-presence-code]").forEach((node) => {
    const entry = friendPresence.get(node.dataset.presenceCode);
    const state = presenceLabel(entry?.state, entry?.updatedAt);
    const label = t(PRESENCE_KEYS[state] || "presence.unknown");
    node.dataset.state = state;
    node.setAttribute("aria-label", label);
    node.title = label;
    if (!node.classList.contains("friend-ring") && !node.classList.contains("friend-status-dot")) {
      node.textContent = label;
    }
  });
}

// Friends keep a copy of the profile at add time. The presence listener already
// reads the friendCodes document, so use it to refresh stale names and photos.
function syncFriendProfileFromCode(code, data) {
  if (!store.currentUser || !data) return;
  const next = {
    displayName: String(data.displayName || "").trim().slice(0, 60),
    photoUrl: sanitizeAvatarValue(data.photoUrl || ""),
    bio: String(data.bio || "").trim().slice(0, 160),
    username: sanitizeUsernameValue(data.username || ""),
    tiktok: String(data.tiktok || "").trim().slice(0, 120),
    youtube: String(data.youtube || "").trim().slice(0, 120),
    instagram: String(data.instagram || "").trim().slice(0, 120),
  };
  if (!next.displayName) delete next.displayName;
  let changed = false;
  const { doc, updateDoc, serverTimestamp } = store.fsApi;
  for (const friend of store.friendsList) {
    if (normalizeFriendCode(friend.friendCode || "") !== code) continue;
    if (data.userId && friend.friendUid && data.userId !== friend.friendUid) continue;
    const patch = {};
    for (const [key, value] of Object.entries(next)) {
      if (String(friend[key] || "") !== value) patch[key] = value;
    }
    if (!Object.keys(patch).length) continue;
    Object.assign(friend, patch);
    changed = true;
    Promise.resolve(
      updateDoc(doc(store.db, "users", store.currentUser.uid, "friends", friend.friendUid), {
        ...patch,
        updatedAt: serverTimestamp(),
      })
    ).catch(() => {});
  }
  if (!changed) return;
  renderFriendsList();
  if (friendSheetUid && !$("friend-profile-modal")?.classList.contains("hidden")) {
    openFriendProfile(friendSheetUid);
  }
}

export function syncFriendPresence() {
  const lobbyVisible = !$("lobby-view")?.classList.contains("hidden");
  if (!lobbyVisible || !store.currentUser || !store.db) {
    clearFriendPresence();
    return;
  }
  const { doc, onSnapshot } = store.fsApi;
  const codes = new Set(
    store.friendsList.map((f) => normalizeFriendCode(f.friendCode || "")).filter((code) => /^[A-Z0-9]{6,8}$/.test(code))
  );
  for (const [code, unsubscribe] of presenceSubscriptions) {
    if (!codes.has(code)) {
      unsubscribe();
      presenceSubscriptions.delete(code);
      friendPresence.delete(code);
    }
  }
  for (const code of codes) {
    if (presenceSubscriptions.has(code)) continue;
    const unsubscribe = onSnapshot(doc(store.db, "friendCodes", code), (snap) => {
      const data = snap.data() || {};
      syncFriendProfileFromCode(code, data);
      friendPresence.set(code, {
        state: data.presenceState,
        updatedAt: data.presenceUpdatedAt?.toMillis?.() || 0,
      });
      updateFriendPresenceLabels();
    }, () => {
      friendPresence.delete(code);
      updateFriendPresenceLabels();
    });
    presenceSubscriptions.set(code, unsubscribe);
  }
  updateFriendPresenceLabels();
}

export function cleanupFriends() {
  clearFriendPresence();
  if (store.unsubFriends) {
    store.unsubFriends();
    store.unsubFriends = null;
  }
  store.friendsList = [];
  updateFriendsBadge();
  renderHomeFriends();
}

function updateFriendsBadge() {
  const badge = $("lobby-friends-badge");
  if (badge) {
    badge.textContent = String(store.friendsList.length);
    badge.classList.toggle("hidden", store.friendsList.length === 0);
  }
  if ($("friends-count")) $("friends-count").textContent = String(store.friendsList.length);
}

export function startFriendsListener() {
  cleanupFriends();
  if (!store.currentUser) return;
  const { collection, onSnapshot } = store.fsApi;
  const q = collection(store.db, "users", store.currentUser.uid, "friends");
  store.unsubFriends = onSnapshot(
    q,
    (snap) => {
      store.friendsList = snap.docs
        .map((d) => ({ friendUid: d.id, ...d.data() }))
        .sort((a, b) => String(a.displayName || "").localeCompare(String(b.displayName || "")));
      updateFriendsBadge();
      renderFriendsList();
      syncFriendPresence();
    },
    (err) => console.warn("Friends listener error:", err)
  );
}

function buildFriendCircle(friend) {
  const circle = el("button", "friend-circle");
  circle.type = "button";
  circle.setAttribute("role", "listitem");
  circle.dataset.friendUid = friend.friendUid;
  circle.title = friend.displayName || "Friend";
  const ring = el("span", "friend-ring");
  ring.dataset.presenceCode = normalizeFriendCode(friend.friendCode || "");
  const safePhoto = sanitizeAvatarValue(friend.photoUrl || "");
  if (safePhoto && !safePhoto.startsWith("preset:")) {
    const img = el("img", "avatar friend-circle-avatar");
    img.src = safePhoto;
    img.loading = "lazy";
    img.decoding = "async";
    img.alt = "";
    ring.appendChild(img);
  } else {
    const av = el("span", "avatar friend-circle-avatar", (friend.displayName || "F").charAt(0).toUpperCase());
    if (safePhoto.startsWith("preset:")) av.classList.add(`preset-${safePhoto.slice(7)}`);
    ring.appendChild(av);
  }
  ring.appendChild(el("i", "friend-status-dot"));
  circle.appendChild(ring);
  const shortName = String(friend.displayName || friend.username || "Friend").trim().split(/\s+/)[0].slice(0, 12);
  const nameEl = el("span", "friend-circle-name", shortName);
  nameEl.dir = "auto";
  circle.appendChild(nameEl);
  circle.addEventListener("click", () => openFriendProfile(friend.friendUid));
  return circle;
}

function renderHomeFriends() {
  const strip = $("home-friends-strip");
  const host = $("home-friends-list");
  const count = $("home-friends-count");
  if (!strip || !host) return;
  host.replaceChildren();
  if (count) count.textContent = String(store.friendsList.length);
  strip.classList.toggle("hidden", store.friendsList.length === 0);
  if (store.friendsList.length === 0) return;
  const rail = el("div", "friends-rail home-friends-rail-inner");
  rail.setAttribute("role", "list");
  rail.setAttribute("aria-label", t("friends.listLbl"));
  for (const friend of store.friendsList) rail.appendChild(buildFriendCircle(friend));
  host.appendChild(rail);
  updateFriendPresenceLabels();
}

export function renderFriendsList() {
  renderHomeFriends();
  const filter = String($("friends-search")?.value || "").trim().toLocaleLowerCase();
  const visibleFriends = store.friendsList.filter((friend) =>
    [friend.displayName, friend.username, friend.friendCode]
      .some((value) => String(value || "").toLocaleLowerCase().includes(filter))
  );
  const host = $("friends-list");
  if (!host) return;
  host.replaceChildren();
  if (store.friendsList.length === 0) {
    const empty = el("div", "friends-empty");
    empty.appendChild(el("div", "micro", t("friends.noFriends").toUpperCase()));
    empty.appendChild(el("p", "auth-desc", t("friends.noFriendsSub")));
    host.appendChild(empty);
    return;
  }
  if (!visibleFriends.length) {
    host.appendChild(el("p", "friends-no-results", t("friends.noResults")));
    return;
  }
  const rail = el("div", "friends-rail");
  rail.setAttribute("role", "list");
  rail.setAttribute("aria-label", t("friends.listLbl"));
  for (const friend of visibleFriends) rail.appendChild(buildFriendCircle(friend));
  host.appendChild(rail);
  updateFriendPresenceLabels();
}

let friendSheetUid = "";

function closeFriendProfile() {
  $("friend-profile-modal")?.classList.add("hidden");
  friendSheetUid = "";
}

export function openFriendProfile(friendUid) {
  const friend = store.friendsList.find((f) => f.friendUid === friendUid);
  const modal = $("friend-profile-modal");
  if (!friend || !modal) return;
  friendSheetUid = friend.friendUid;
  const safePhoto = sanitizeAvatarValue(friend.photoUrl || "");
  const oldAvatar = $("friend-profile-avatar");
  if (oldAvatar) {
    let next;
    if (safePhoto && !safePhoto.startsWith("preset:")) {
      next = el("img", "avatar friend-sheet-avatar");
      next.src = safePhoto;
      next.alt = friend.displayName || "Friend";
    } else {
      next = el("div", "avatar friend-sheet-avatar", (friend.displayName || "F").charAt(0).toUpperCase());
      if (safePhoto.startsWith("preset:")) next.classList.add(`preset-${safePhoto.slice(7)}`);
    }
    next.id = "friend-profile-avatar";
    oldAvatar.replaceWith(next);
  }
  const card = modal.querySelector(".friend-profile-card");
  if (card) card.dataset.cover = safePhoto.startsWith("preset:") ? safePhoto.slice(7) : "silver";
  if ($("friend-profile-name")) {
    $("friend-profile-name").textContent = friend.displayName || "Friend";
    $("friend-profile-name").dir = "auto";
  }
  if ($("friend-profile-username")) {
    $("friend-profile-username").textContent = friend.username ? `@${friend.username}` : "";
    $("friend-profile-username").classList.toggle("hidden", !friend.username);
  }
  const bioEl = $("friend-profile-bio");
  if (bioEl) {
    bioEl.textContent = friend.bio || "";
    bioEl.dir = "auto";
    bioEl.classList.toggle("hidden", !friend.bio);
  }
  if ($("friend-profile-code")) $("friend-profile-code").textContent = friend.friendCode || "------";
  const status = $("friend-profile-status");
  if (status) status.dataset.presenceCode = normalizeFriendCode(friend.friendCode || "");
  const socialsHost = $("friend-profile-socials");
  if (socialsHost) {
    socialsHost.replaceChildren();
    const socials = [
      ["TikTok", buildSocialUrl("tiktok", friend.tiktok)],
      ["YouTube", buildSocialUrl("youtube", friend.youtube)],
      ["Instagram", buildSocialUrl("instagram", friend.instagram)],
    ].filter(([, url]) => Boolean(url));
    for (const [label, url] of socials) {
      const a = el("a", "friend-social-chip", label);
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      socialsHost.appendChild(a);
    }
    socialsHost.classList.toggle("hidden", socials.length === 0);
  }
  updateFriendPresenceLabels();
  modal.classList.remove("hidden");
  $("friend-profile-done-btn")?.focus({ preventScroll: true });
}

let addFriendInFlight = false;

async function addFriendByCode(rawCode) {
  if (addFriendInFlight) return;
  showErrorBox("friends-error", "");
  if (!store.currentUser) return;
  addFriendInFlight = true;
  try {
    await addFriendByCodeInner(rawCode);
  } finally {
    addFriendInFlight = false;
  }
}

async function addFriendByCodeInner(rawCode) {
  const { doc, getDoc, serverTimestamp, setDoc, updateDoc } = store.fsApi;
  const code = normalizeFriendCode(rawCode);
  if (code.length < 6 || code.length > 8) {
    showErrorBox("friends-error", "Enter a valid 6-8 character friend code.");
    return;
  }
  if (code === store.userProfile?.friendCode) {
    showErrorBox("friends-error", "That is your own friend code.");
    return;
  }
  const snap = await getDoc(doc(store.db, "friendCodes", code));
  if (!snap.exists()) {
    showErrorBox("friends-error", `No user found for code ${code}.`);
    return;
  }
  const entry = snap.data() || {};
  if (!entry.userId || entry.userId === store.currentUser.uid) {
    showErrorBox("friends-error", "Cannot add yourself as a friend.");
    return;
  }
  const fRef = doc(store.db, "users", store.currentUser.uid, "friends", entry.userId);
  const fSnap = await getDoc(fRef);
  const basePayload = {
    friendCode: code,
    displayName: String(entry.displayName || "Friend").trim().slice(0, 60) || "Friend",
    photoUrl: sanitizeAvatarValue(entry.photoUrl || ""),
    bio: String(entry.bio || "").trim().slice(0, 160),
    username: sanitizeUsernameValue(entry.username || ""),
    tiktok: String(entry.tiktok || "").trim().slice(0, 120),
    youtube: String(entry.youtube || "").trim().slice(0, 120),
    instagram: String(entry.instagram || "").trim().slice(0, 120),
    updatedAt: serverTimestamp(),
  };
  if (fSnap.exists()) {
    await updateDoc(fRef, basePayload);
  } else {
    await setDoc(fRef, {
      friendUid: entry.userId,
      ...basePayload,
      createdAt: serverTimestamp(),
    });
  }
  if ($("friend-code-input")) $("friend-code-input").value = "";
  showToast(`Added ${basePayload.displayName} as a friend`);
}

async function removeFriend(friendUid) {
  if (!store.currentUser || !friendUid) return;
  const { deleteDoc, doc } = store.fsApi;
  try {
    await deleteDoc(doc(store.db, "users", store.currentUser.uid, "friends", friendUid));
    showToast("Friend removed");
  } catch (err) {
    showToast(err?.message || "Unable to remove friend.");
  }
}

export function cleanupHistory() {
  if (store.unsubHistory) {
    store.unsubHistory();
    store.unsubHistory = null;
  }
  store.historyList = [];
}

export function startHistoryListener() {
  cleanupHistory();
  if (!store.currentUser) return;
  const { collection, onSnapshot } = store.fsApi;
  const q = collection(store.db, "users", store.currentUser.uid, "history");
  store.unsubHistory = onSnapshot(
    q,
    (snap) => {
      store.historyList = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.updatedAt?.toMillis?.() || Date.now()) - (a.updatedAt?.toMillis?.() || Date.now()))
        .slice(0, 40);
      renderHistoryList();
    },
    (err) => console.warn("History listener error:", err)
  );
}

function computeHistoryEntryId(mediaUrl) {
  let h = 2166136261;
  const s = String(mediaUrl || "");
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `h_${(h >>> 0).toString(36)}`;
}

export async function recordWatchHistory(room) {
  if (!store.currentUser || !room || !room.mediaUrl || room.mediaType === "NONE") return;
  const raw = String(room.mediaUrl || "").trim();
  if (!/^https?:\/\//i.test(raw) || raw.length < 8) return;
  const { doc, getDoc, serverTimestamp, setDoc, updateDoc } = store.fsApi;
  const allowedTypes = new Set(["YOUTUBE", "DIRECT", "HLS"]);
  const mediaType = allowedTypes.has(room.mediaType) ? room.mediaType : "DIRECT";
  const dedupeKey = `${room.roomCode || ""}|${raw}`;
  if (dedupeKey === store.lastRecordedHistoryKey) return;
  store.lastRecordedHistoryKey = dedupeKey;
  try {
    const entryId = computeHistoryEntryId(raw);
    const hRef = doc(store.db, "users", store.currentUser.uid, "history", entryId);
    const snap = await getDoc(hRef);
    const poster = resolvedPosterUrl(room);
    const safePoster = poster && poster.length >= 8 ? poster.slice(0, 1000) : "";
    const pos = Math.max(0, Math.min(86400000, Math.round(Number(room.positionMs) || 0)));
    const mutablePayload = {
      title: String(room.mediaTitle || room.title || "Watch Party").slice(0, 120),
      mediaUrl: raw.slice(0, 1000),
      posterUrl: safePoster,
      mediaType,
      youtubeId: String(room.youtubeId || "").slice(0, 32),
      roomCode: String(room.roomCode || store.activeRoomCode || "").slice(0, 16),
      positionMs: pos,
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(hRef, mutablePayload);
    } else {
      await setDoc(hRef, {
        ownerUid: store.currentUser.uid,
        ...mutablePayload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn("History record error:", err);
  }
}

async function deleteHistoryEntry(entryId) {
  if (!store.currentUser || !entryId) return;
  const { deleteDoc, doc } = store.fsApi;
  try {
    await deleteDoc(doc(store.db, "users", store.currentUser.uid, "history", entryId));
  } catch (err) {
    showToast(err?.message || "Unable to remove history item.");
  }
}

export function renderHistoryList() {
  const host = $("history-list");
  if (!host) return;
  host.replaceChildren();
  if (store.historyList.length === 0) {
    const empty = el("div", "console-card");
    empty.style.alignItems = "center";
    empty.style.textAlign = "center";
    empty.appendChild(el("div", "micro", "NO WATCH HISTORY YET"));
    empty.appendChild(el("p", "auth-desc", "Videos you load or play inside a room appear here automatically."));
    host.appendChild(empty);
    return;
  }
  for (const item of store.historyList) {
    const row = el("article", "history-card");
    const poster = resolvedPosterUrl(item);
    if (poster) {
      const img = el("img", "history-thumb");
      img.src = poster;
      img.loading = "lazy";
      img.decoding = "async";
      img.alt = "";
      img.onerror = () => {
        const fb = el("div", "history-thumb history-thumb-fallback", item.mediaType || "VIDEO");
        img.replaceWith(fb);
      };
      row.appendChild(img);
    } else {
      row.appendChild(el("div", "history-thumb history-thumb-fallback", item.mediaType || "VIDEO"));
    }
    const meta = el("div", "history-meta");
    meta.appendChild(el("strong", "", item.title || "Watch Party"));
    const bits = [item.mediaType || "VIDEO"];
    if (item.positionMs > 0) bits.push(formatTimecode(item.positionMs));
    if (item.roomCode) bits.push(item.roomCode);
    meta.appendChild(el("span", "", bits.join(" · ")));
    row.appendChild(meta);
    const watchBtn = el("button", "btn-outline btn-compact", "Watch");
    watchBtn.type = "button";
    watchBtn.addEventListener("click", () => {
      if (item.roomCode && /^[A-Z0-9]{6}$/.test(item.roomCode)) {
        actions.joinAndOpenRoom?.(item.roomCode);
      } else {
        if ($("create-title-input")) $("create-title-input").value = item.title || "";
        if ($("create-url-input")) $("create-url-input").value = item.mediaUrl || "";
        if ($("create-poster-input")) $("create-poster-input").value = poster || "";
        $("create-modal")?.classList.remove("hidden");
      }
    });
    row.appendChild(watchBtn);
    const delBtn = el("button", "btn-ghost btn-compact", "Remove");
    delBtn.type = "button";
    delBtn.addEventListener("click", () => deleteHistoryEntry(item.id));
    row.appendChild(delBtn);
    host.appendChild(row);
  }
}

function highlightSelectedPreset(val) {
  document.querySelectorAll(".avatar-preset-btn").forEach((btn) => {
    btn.classList.toggle("selected", btn.dataset.preset === val);
  });
}

function closeProfileModal() {
  $("profile-modal")?.classList.add("hidden");
  profilePreviousFocus?.focus?.({ preventScroll: true });
  profilePreviousFocus = null;
}

export function openProfileModal(isOnboarding = false) {
  profilePreviousFocus = document.activeElement;
  profileModalIsOnboarding = Boolean(isOnboarding);
  applyProfileHeaderUi();
  showErrorBox("profile-error", "");
  pendingProfilePhoto = sanitizeAvatarValue(store.userProfile?.photoUrl || photoUrl());
  const nameVal = store.userProfile?.displayName || displayName();
  if ($("profile-name-input")) $("profile-name-input").value = nameVal;
  if ($("profile-username-input")) $("profile-username-input").value = store.userProfile?.username || "";
  if ($("profile-bio-input")) $("profile-bio-input").value = store.userProfile?.bio || "";
  if ($("profile-tiktok-input")) $("profile-tiktok-input").value = store.userProfile?.tiktok || "";
  if ($("profile-youtube-input")) $("profile-youtube-input").value = store.userProfile?.youtube || "";
  if ($("profile-instagram-input")) $("profile-instagram-input").value = store.userProfile?.instagram || "";
  if ($("profile-modal-title")) {
    $("profile-modal-title").textContent = profileModalIsOnboarding ? "Set up your profile" : "Your profile";
  }
  if ($("profile-modal-sub")) {
    $("profile-modal-sub").textContent = profileModalIsOnboarding
      ? "Choose a photo, display name, username & optional socials."
      : "Synced with Android · pick a photo, username & socials.";
  }
  $("profile-code-wrap")?.classList.toggle("hidden", profileModalIsOnboarding);
  if ($("profile-cancel-btn")) $("profile-cancel-btn").textContent = profileModalIsOnboarding ? "Skip" : "Cancel";
  if ($("profile-save-btn")) $("profile-save-btn").textContent = profileModalIsOnboarding ? "Save & continue" : "Save profile";
  highlightSelectedPreset(pendingProfilePhoto);
  renderAvatarPreviewEl($("profile-avatar-preview"), pendingProfilePhoto, nameVal);
  const usernamePreview = $("profile-username-preview");
  if (usernamePreview) {
    const username = sanitizeUsernameValue(store.userProfile?.username || "");
    usernamePreview.textContent = username ? `@${username}` : "";
    usernamePreview.classList.toggle("hidden", !username);
  }
  $("profile-modal")?.classList.remove("hidden");
  $("profile-modal-title")?.focus({ preventScroll: true });
}

export function initFriendsProfileBindings() {
  for (const event of ["pointerdown", "keydown"]) {
    window.addEventListener(event, () => {
      const wasAway = Date.now() - presenceLastActivity >= 5 * 60 * 1000;
      presenceLastActivity = Date.now();
      if (wasAway) publishPresence();
    }, { passive: true });
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) presenceLastActivity = Date.now();
    publishPresence();
  });
  window.addEventListener("online", () => {
    presenceLastSent = 0;
    publishPresence();
  });
  window.addEventListener("pagehide", () => {
    store.voiceManager?.destroy();
    publishPresence("offline");
  });
  window.addEventListener("pageshow", () => {
    presenceLastActivity = Date.now();
    publishPresence();
  });

  $("home-friends-manage-btn")?.addEventListener("click", () => {
    document.querySelector('.lobby-tab[data-lobby-tab="friends"]')?.click();
  });
  $("friends-search")?.addEventListener("input", renderFriendsList);
  $("friends-refresh")?.addEventListener("click", () => {
    clearFriendPresence();
    syncFriendPresence();
  });

  $("profile-modal")?.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      $("profile-cancel-btn")?.click();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...$("profile-modal").querySelectorAll(
      'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), summary, a[href]'
    )].filter((node) => (node.getClientRects().length && !node.closest("details:not([open])")?.contains(node)) || node.tagName === "SUMMARY");
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === $("profile-modal-title"))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  $("open-profile-btn")?.addEventListener("click", () => openProfileModal(false));
  document.querySelectorAll(".avatar-preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      pendingProfilePhoto = btn.dataset.preset || "";
      highlightSelectedPreset(pendingProfilePhoto);
      renderAvatarPreviewEl($("profile-avatar-preview"), pendingProfilePhoto, $("profile-name-input")?.value || displayName());
    });
  });
  $("profile-photo-file")?.addEventListener("change", async (e) => {
    const file = e.target?.files?.[0];
    if (!file) return;
    e.target.value = "";
    showErrorBox("profile-error", "");
    try {
      pendingProfilePhoto = await compressAvatarFileToDataUrl(file);
      highlightSelectedPreset("");
      renderAvatarPreviewEl($("profile-avatar-preview"), pendingProfilePhoto, $("profile-name-input")?.value || displayName());
    } catch (err) {
      showErrorBox("profile-error", err?.message || "Could not process photo.");
    }
  });
  $("profile-cancel-btn")?.addEventListener("click", async () => {
    closeProfileModal();
    if (profileModalIsOnboarding && store.currentUser) {
      profileModalIsOnboarding = false;
      const { doc, serverTimestamp, updateDoc } = store.fsApi;
      try {
        await updateDoc(doc(store.db, "users", store.currentUser.uid), {
          profileCompleted: true,
          updatedAt: serverTimestamp(),
        });
        if (store.userProfile) store.userProfile.profileCompleted = true;
      } catch {}
    }
  });
  $("profile-copy-code-btn")?.addEventListener("click", async () => {
    const code = store.userProfile?.friendCode || "";
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Copied friend code ${code}`);
    } catch {
      showToast(`Friend code: ${code}`);
    }
  });
  $("friends-copy-code-btn")?.addEventListener("click", async () => {
    const code = store.userProfile?.friendCode || "";
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Copied friend code ${code}`);
    } catch {
      showToast(`Friend code: ${code}`);
    }
  });
  $("profile-save-btn")?.addEventListener("click", async () => {
    const saveBtn = $("profile-save-btn");
    if (saveBtn?.disabled) return;
    if (saveBtn) saveBtn.disabled = true;
    showErrorBox("profile-error", "");
    try {
      await saveUserProfile({
        displayNameRaw: $("profile-name-input")?.value,
        usernameRaw: $("profile-username-input")?.value || "",
        bioRaw: $("profile-bio-input")?.value,
        photoRaw: pendingProfilePhoto,
        tiktokRaw: $("profile-tiktok-input")?.value || "",
        youtubeRaw: $("profile-youtube-input")?.value || "",
        instagramRaw: $("profile-instagram-input")?.value || "",
        completed: true,
      });
      profileModalIsOnboarding = false;
      closeProfileModal();
      showToast("Profile saved");
    } catch (err) {
      showErrorBox("profile-error", err?.message || "Unable to save profile.");
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  });
  $("add-friend-btn")?.addEventListener("click", () => {
    addFriendByCode($("friend-code-input")?.value).catch((err) => {
      showErrorBox("friends-error", err?.message || "Unable to add friend.");
    });
  });
  $("add-friend-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    addFriendByCode($("friend-code-input")?.value).catch((err) => {
      showErrorBox("friends-error", err?.message || "Unable to add friend.");
    });
  });

  const syncUsernamePreview = () => {
    const preview = $("profile-username-preview");
    if (!preview) return;
    const username = sanitizeUsernameValue($("profile-username-input")?.value || "");
    preview.textContent = username ? `@${username}` : "";
    preview.classList.toggle("hidden", !username);
  };
  $("profile-username-input")?.addEventListener("input", syncUsernamePreview);
  window.addEventListener("syncora:langchange", () => {
    if (store.lobbyTab === "friends") renderFriendsList();
    updateFriendPresenceLabels();
  });

  $("friend-profile-close-btn")?.addEventListener("click", closeFriendProfile);
  $("friend-profile-done-btn")?.addEventListener("click", closeFriendProfile);
  $("friend-profile-modal")?.addEventListener("click", (e) => {
    if (e.target === $("friend-profile-modal")) closeFriendProfile();
  });
  $("friend-profile-modal")?.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeFriendProfile();
    }
  });
  $("friend-copy-code-btn")?.addEventListener("click", async () => {
    const code = $("friend-profile-code")?.textContent || "";
    if (!code || code === "------") return;
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Copied friend code ${code}`);
    } catch {
      showToast(`Friend code: ${code}`);
    }
  });
  $("friend-remove-btn")?.addEventListener("click", () => {
    const friend = store.friendsList.find((f) => f.friendUid === friendSheetUid);
    if (!friend) return;
    if (window.confirm(`Remove ${friend.displayName || "this friend"} from your friends?`)) {
      closeFriendProfile();
      removeFriend(friend.friendUid);
    }
  });

  // Phone header is minimal: Settings and Sign out live inside the profile sheet.
  $("profile-settings-btn")?.addEventListener("click", () => {
    $("profile-cancel-btn")?.click();
    $("lobby-settings-btn")?.click();
  });
  $("profile-signout-btn")?.addEventListener("click", () => {
    $("profile-cancel-btn")?.click();
    $("signout-btn")?.click();
  });
}
