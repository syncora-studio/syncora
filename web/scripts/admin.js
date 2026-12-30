// Syncora Admin console — owner-only dashboard.
// Sign in with a Google account listed in ADMIN_EMAILS / ADMIN_UIDS (web/config.js).
// Firestore access is enforced by isAdmin() in firestore.rules.
// Demo mode (?demo=1) opens the console with the local demo database.
import { ADMIN_EMAILS, ADMIN_UIDS, ADS_CONFIG } from "../config.js";
import { loadFirebaseServices } from "./firebase-bridge.js";
import { createDemoServices, isDemoRequested } from "./demo-backend.js";

const ROOM_SUBS = ["messages", "queue", "moments", "participants", "signals"];
const USER_SUBS = ["library", "friends", "history"];

const $ = (id) => document.getElementById(id);

const state = {
  demo: false,
  services: null,
  user: null,
  users: [],
  rooms: [],
  library: [],
  site: null,
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function toast(text) {
  const box = $("admin-toast");
  box.textContent = text;
  box.classList.remove("hidden");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => box.classList.add("hidden"), 2400);
}

function showError(text) {
  const box = $("admin-error");
  if (!text) {
    box.classList.add("hidden");
    box.textContent = "";
    return;
  }
  box.textContent = text;
  box.classList.remove("hidden");
}

function safeHttpUrl(raw) {
  try {
    const u = new URL(String(raw || "").trim());
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : "";
  } catch {
    return "";
  }
}

function toMs(value) {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (typeof value.seconds === "number") return value.seconds * 1000;
  return 0;
}

function formatDate(value) {
  const ms = toMs(value);
  if (!ms) return "—";
  try {
    return new Intl.DateTimeFormat("ar", { dateStyle: "medium", timeStyle: "short" }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

function isAdminUser(user) {
  if (!user) return false;
  if (state.demo) return true;
  const email = String(user.email || "").toLowerCase();
  const emails = (ADMIN_EMAILS || []).map((e) => String(e).toLowerCase());
  return (ADMIN_UIDS || []).includes(user.uid) || emails.includes(email);
}

function setAuthUi(user) {
  $("admin-who").textContent = user ? `${user.displayName || "Admin"} · ${user.email || user.uid}` : "";
  $("admin-signin-btn").classList.toggle("hidden", Boolean(user));
  $("admin-signout-btn").classList.toggle("hidden", !user);
  $("admin-refresh-btn").classList.toggle("hidden", !user || !isAdminUser(user));
}

async function startSignIn() {
  const errBox = $("admin-gate-error");
  errBox.classList.add("hidden");
  try {
    const { auth, authApi } = state.services;
    if (authApi.demoSignIn) {
      authApi.demoSignIn(auth);
      return;
    }
    const { GoogleAuthProvider, signInWithPopup, signInWithRedirect } = authApi;
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code = String(err?.code || "").toLowerCase();
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment" || code === "auth/cancelled-popup-request") {
        await signInWithRedirect(auth, provider);
        return;
      }
      throw err;
    }
  } catch (err) {
    errBox.textContent = err?.message || "تعذّر تسجيل الدخول.";
    errBox.classList.remove("hidden");
  }
}

async function startSignOut() {
  const { auth, authApi } = state.services;
  try {
    if (authApi.signOut) await authApi.signOut(auth);
  } catch {}
}

async function onAuthChanged(user) {
  state.user = user;
  setAuthUi(user);
  $("admin-gate").classList.toggle("hidden", Boolean(user));
  const denied = Boolean(user) && !isAdminUser(user);
  $("admin-denied").classList.toggle("hidden", !denied);
  $("admin-app").classList.toggle("hidden", !user || denied);
  if (denied) {
    $("admin-denied-who").textContent = `الحساب الحالي: ${user.email || "بدون بريد"} — ${user.uid}`;
    return;
  }
  if (user) await loadAll();
}

async function getCollectionDocs(pathSegments) {
  const { db, fsApi } = state.services;
  const snap = await fsApi.getDocs(fsApi.collection(db, ...pathSegments));
  return (snap?.docs || []).map((d) => ({ id: d.id, ...(d.data() || {}) }));
}

async function loadAll() {
  showError("");
  $("admin-loading").classList.remove("hidden");
  try {
    const users = await getCollectionDocs(["users"]);
    const rooms = await getCollectionDocs(["rooms"]);
    const library = [];
    for (const u of users) {
      let items = [];
      try {
        items = await getCollectionDocs(["users", u.id, "library"]);
      } catch {
        items = [];
      }
      for (const item of items) {
        library.push({ ...item, id: item.id, ownerUid: u.id, ownerName: u.displayName || u.username || u.id });
      }
    }
    let site = null;
    try {
      const { db, fsApi } = state.services;
      const snap = await fsApi.getDoc(fsApi.doc(db, "config", "site"));
      if (snap && typeof snap.exists === "function" && snap.exists()) site = snap.data() || {};
    } catch {
      site = null;
    }
    state.users = users;
    state.rooms = rooms;
    state.library = library;
    state.site = site;
    renderAll();
  } catch (err) {
    showError(err?.message || "تعذّر تحميل البيانات. تأكد من نشر قواعد firestore.rules الجديدة.");
  } finally {
    $("admin-loading").classList.add("hidden");
  }
}

function renderAll() {
  renderOverview();
  renderUsers();
  renderRooms();
  renderLibrary();
  renderAdsForm();
}

function renderOverview() {
  $("stat-users").textContent = String(state.users.length);
  $("stat-rooms").textContent = String(state.rooms.length);
  $("stat-playing").textContent = String(state.rooms.filter((r) => r.playing).length);
  $("stat-library").textContent = String(state.library.length);
  $("admin-overview-note").textContent = state.demo
    ? "أنت في الوضع التجريبي: هذه البيانات محلية على هذا الجهاز فقط."
    : "تُقرأ البيانات مباشرة من Firestore. كل عملية حذف تُطبَّق فوراً ولا يمكن التراجع عنها.";
}

function emptyRow(tbody, cols, text) {
  const tr = el("tr");
  const td = el("td", "admin-empty", text);
  td.colSpan = cols;
  tr.appendChild(td);
  tbody.appendChild(tr);
}

function renderUsers() {
  const tbody = $("admin-users-body");
  tbody.replaceChildren();
  if (state.users.length === 0) {
    emptyRow(tbody, 6, "لا يوجد مستخدمون.");
    return;
  }
  for (const u of state.users) {
    const libCount = state.library.filter((it) => it.ownerUid === u.id).length;
    const roomCount = state.rooms.filter((r) => r.hostUid === u.id || (Array.isArray(r.memberUids) && r.memberUids.includes(u.id))).length;
    const tr = el("tr");
    tr.appendChild(el("td", "", u.displayName || u.username || "بدون اسم"));
    tr.appendChild(el("td", "cell-uid", u.id));
    tr.appendChild(el("td", "cell-code", u.friendCode || "—"));
    tr.appendChild(el("td", "", String(libCount)));
    tr.appendChild(el("td", "", String(roomCount)));
    const td = el("td");
    const btn = el("button", "btn btn-danger", "حذف البيانات");
    btn.type = "button";
    btn.addEventListener("click", () => deleteUser(u));
    td.appendChild(btn);
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
}

function renderRooms() {
  const tbody = $("admin-rooms-body");
  tbody.replaceChildren();
  if (state.rooms.length === 0) {
    emptyRow(tbody, 6, "لا توجد غرف.");
    return;
  }
  const sorted = [...state.rooms].sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt));
  for (const r of sorted) {
    const tr = el("tr");
    tr.appendChild(el("td", "cell-code", r.id));
    const titleTd = el("td", "admin-title-cell");
    titleTd.appendChild(el("span", "", r.title || "Watch Room"));
    tr.appendChild(titleTd);
    tr.appendChild(el("td", "", String(Array.isArray(r.memberUids) ? r.memberUids.length : 0)));
    tr.appendChild(el("td", "cell-uid", r.hostUid || "—"));
    tr.appendChild(el("td", "", formatDate(r.updatedAt)));
    const td = el("td");
    const btn = el("button", "btn btn-danger", "إغلاق الغرفة");
    btn.type = "button";
    btn.addEventListener("click", () => deleteRoom(r));
    td.appendChild(btn);
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
}

function renderLibrary() {
  const tbody = $("admin-library-body");
  tbody.replaceChildren();
  if (state.library.length === 0) {
    emptyRow(tbody, 5, "لا توجد عناصر محفوظة.");
    return;
  }
  for (const item of state.library) {
    const tr = el("tr");
    const titleTd = el("td", "admin-title-cell");
    const url = safeHttpUrl(item.mediaUrl);
    if (url) {
      const a = el("a", "admin-link", item.title || "Untitled");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      titleTd.appendChild(a);
    } else {
      titleTd.textContent = item.title || "Untitled";
    }
    tr.appendChild(titleTd);
    tr.appendChild(el("td", "", item.category || item.mediaType || "—"));
    tr.appendChild(el("td", "", item.ownerName || item.ownerUid || "—"));
    tr.appendChild(el("td", "admin-muted", item.note || "—"));
    const td = el("td");
    const btn = el("button", "btn btn-danger", "حذف");
    btn.type = "button";
    btn.addEventListener("click", () => deleteLibraryItem(item));
    td.appendChild(btn);
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
}

function renderAdsForm() {
  const remote = state.site || {};
  const enabled = typeof remote.adsEnabled === "boolean" ? remote.adsEnabled : ADS_CONFIG.enabled !== false;
  const house = typeof remote.houseAds === "boolean" ? remote.houseAds : ADS_CONFIG.houseAds !== false;
  const slots = { ...(ADS_CONFIG.slots || {}), ...(remote.slots || {}) };
  $("ad-enabled").checked = Boolean(enabled);
  $("ad-house").checked = Boolean(house);
  $("ad-client").value = typeof remote.adsenseClient === "string" ? remote.adsenseClient : String(ADS_CONFIG.adsenseClient || "");
  $("ad-slot-landing").value = String(slots.landing || "");
  $("ad-slot-lobby").value = String(slots.lobby || "");
  $("ad-slot-room").value = String(slots.room || "");
}

async function deleteLibraryItem(item) {
  if (!window.confirm(`حذف "${item.title || "العنصر"}" من مكتبة ${item.ownerName || item.ownerUid}؟`)) return;
  try {
    const { db, fsApi } = state.services;
    await fsApi.deleteDoc(fsApi.doc(db, "users", item.ownerUid, "library", item.id));
    state.library = state.library.filter((it) => !(it.ownerUid === item.ownerUid && it.id === item.id));
    renderUsers();
    renderOverview();
    renderLibrary();
    toast("حُذف العنصر من المكتبة");
  } catch (err) {
    toast(err?.message || "تعذّر الحذف");
  }
}

async function deleteRoom(room) {
  if (!window.confirm(`إغلاق الغرفة ${room.id} (${room.title || "Watch Room"})؟ سيُحذف كل محتواها.`)) return;
  try {
    const { db, fsApi } = state.services;
    for (const sub of ROOM_SUBS) {
      try {
        const docs = await getCollectionDocs(["rooms", room.id, sub]);
        for (const d of docs) {
          await fsApi.deleteDoc(fsApi.doc(db, "rooms", room.id, sub, d.id));
        }
      } catch {
        // The subcollection may be empty or already gone.
      }
    }
    await fsApi.deleteDoc(fsApi.doc(db, "rooms", room.id));
    state.rooms = state.rooms.filter((r) => r.id !== room.id);
    renderOverview();
    renderRooms();
    renderUsers();
    toast("أُغلقت الغرفة");
  } catch (err) {
    toast(err?.message || "تعذّر إغلاق الغرفة");
  }
}

async function deleteUser(user) {
  if (!window.confirm(`حذف ملف "${user.displayName || user.id}" وكل مكتبته وسجلّه؟ لا يمكن التراجع.`)) return;
  try {
    const { db, fsApi } = state.services;
    for (const sub of USER_SUBS) {
      try {
        const docs = await getCollectionDocs(["users", user.id, sub]);
        for (const d of docs) {
          await fsApi.deleteDoc(fsApi.doc(db, "users", user.id, sub, d.id));
        }
      } catch {
        // Empty or missing subcollection.
      }
    }
    await fsApi.deleteDoc(fsApi.doc(db, "users", user.id));
    state.users = state.users.filter((u) => u.id !== user.id);
    state.library = state.library.filter((it) => it.ownerUid !== user.id);
    renderOverview();
    renderUsers();
    renderLibrary();
    toast("حُذفت بيانات المستخدم");
  } catch (err) {
    toast(err?.message || "تعذّر حذف المستخدم");
  }
}

async function saveAds(event) {
  event.preventDefault();
  const status = $("admin-ads-status");
  const btn = $("admin-ads-save");
  status.textContent = "";
  btn.disabled = true;
  try {
    const { db, fsApi } = state.services;
    const payload = {
      adsEnabled: Boolean($("ad-enabled").checked),
      houseAds: Boolean($("ad-house").checked),
      adsenseClient: $("ad-client").value.trim(),
      slots: {
        landing: $("ad-slot-landing").value.trim(),
        lobby: $("ad-slot-lobby").value.trim(),
        room: $("ad-slot-room").value.trim(),
      },
      updatedAt: fsApi.serverTimestamp ? fsApi.serverTimestamp() : new Date().toISOString(),
    };
    await fsApi.setDoc(fsApi.doc(db, "config", "site"), payload, { merge: true });
    state.site = { ...(state.site || {}), ...payload };
    status.textContent = "تم الحفظ ✓";
    toast("حُفظت إعدادات الإعلانات");
  } catch (err) {
    status.textContent = err?.message || "تعذّر الحفظ";
  } finally {
    btn.disabled = false;
  }
}

function bindTabs() {
  const tabs = [...document.querySelectorAll(".admin-tab")];
  const panes = [...document.querySelectorAll("[data-admin-pane]")];
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const key = tab.dataset.adminTab;
      tabs.forEach((t) => {
        const on = t === tab;
        t.classList.toggle("active", on);
        t.setAttribute("aria-selected", String(on));
      });
      panes.forEach((pane) => pane.classList.toggle("hidden", pane.dataset.adminPane !== key));
    });
  });
}

async function boot() {
  bindTabs();
  $("admin-signin-btn").addEventListener("click", startSignIn);
  $("admin-signout-btn").addEventListener("click", startSignOut);
  $("admin-refresh-btn").addEventListener("click", loadAll);
  $("admin-ads-form").addEventListener("submit", saveAds);

  state.demo = isDemoRequested();
  try {
    state.services = state.demo ? createDemoServices() : await loadFirebaseServices();
  } catch (err) {
    const box = $("admin-gate-error");
    box.textContent = err?.message || "تعذّر الاتصال بخدمات Syncora.";
    box.classList.remove("hidden");
    return;
  }
  const { auth, authApi } = state.services;
  try {
    if (authApi.getRedirectResult) await authApi.getRedirectResult(auth);
  } catch {}
  authApi.onAuthStateChanged(auth, (user) => {
    onAuthChanged(user).catch((err) => showError(err?.message || "خطأ غير متوقع"));
  });
}

boot();
