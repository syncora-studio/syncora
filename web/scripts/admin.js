// Syncora Admin console — owner-only dashboard with a sidebar layout.
// Sign in with a Google account listed in ADMIN_EMAILS / ADMIN_UIDS (web/config.js).
// Firestore access is enforced by isAdmin() in firestore.rules.
// Demo mode (?demo=1) opens the console with the local demo database.
import { ADMIN_EMAILS, ADMIN_UIDS, ADS_CONFIG } from "../config.js";
import { loadFirebaseServices } from "./firebase-bridge.js";
import { createDemoServices, isDemoRequested, exitDemoMode } from "./demo-backend.js";
import { presenceLabel } from "./presence.js";

const ROOM_SUBS = ["messages", "messageReactions", "queue", "moments", "participants", "signals"];
const USER_SUBS = ["library", "friends", "history"];
const THEME_KEY = "syncora_admin_theme";
const DAY_MS = 24 * 60 * 60 * 1000;
const CHART_DAYS = 14;
const SVG_NS = "http://www.w3.org/2000/svg";

const PAGES = {
  overview: { title: "لوحة التحكم", sub: "نظرة سريعة على حالة Syncora." },
  users: { title: "المستخدمون", sub: "كل الحسابات المسجّلة في الموقع." },
  rooms: { title: "الغرف", sub: "غرف المشاهدة المفتوحة وحالتها الآن." },
  library: { title: "المكتبة", sub: "كل العناصر المحفوظة عند المستخدمين." },
  ads: { title: "الإعلانات", sub: "تحكّم كامل في إعلانات الموقع دون إزعاج الزوار." },
  settings: { title: "الإعدادات", sub: "حساب المدير ومظهر اللوحة." },
};

const CAT_LABEL = { MOVIE: "فيلم", SERIES: "مسلسل", VIDEO: "فيديو", STREAM: "بث" };

const $ = (id) => document.getElementById(id);

const state = {
  demo: false,
  services: null,
  user: null,
  users: [],
  rooms: [],
  library: [],
  friendCodes: [],
  presences: {},
  site: null,
  tab: "overview",
  userStatus: "ALL",
  libCat: "ALL",
  chartMetric: "users",
  lastSync: 0,
  loading: false,
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function authErrorMessage(err) {
  const code = String(err?.code || "").toLowerCase();
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "أُغلقت نافذة تسجيل الدخول قبل إكمالها. حاول مرة أخرى.";
  if (code === "auth/unauthorized-domain") return "هذا النطاق غير مسموح به في إعدادات Firebase Authentication.";
  if (code === "auth/network-request-failed") return "تعذّر الاتصال بالشبكة. تحقق من اتصالك وحاول مرة أخرى.";
  if (code === "auth/too-many-requests") return "محاولات كثيرة. انتظر قليلاً ثم حاول مرة أخرى.";
  return err?.message || "تعذّر تسجيل الدخول.";
}

function setGateReady() {
  $("admin-gate-loading")?.classList.add("hidden");
  $("admin-gate-actions")?.classList.remove("hidden");
}

function toast(text) {
  const box = $("admin-toast");
  box.textContent = text;
  box.classList.remove("hidden");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => box.classList.add("hidden"), 2600);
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

function formatDay(ms) {
  try {
    return new Intl.DateTimeFormat("ar", { day: "numeric", month: "short" }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString();
  }
}

function formatClock(ms) {
  try {
    return new Intl.DateTimeFormat("ar", { timeStyle: "short" }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleTimeString();
  }
}

function initials(name) {
  const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0][0] || "?";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

function isAdminUser(user) {
  if (!user) return false;
  if (state.demo) return true;
  const email = String(user.email || "").toLowerCase();
  const emails = (ADMIN_EMAILS || []).map((e) => String(e).toLowerCase());
  return (ADMIN_UIDS || []).includes(user.uid) || emails.includes(email);
}

// ---------- Theme ----------
function applyAdminTheme(theme) {
  const value = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = value;
  try {
    localStorage.setItem(THEME_KEY, value);
  } catch {}
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", value === "light" ? "#f4f5f7" : "#050506");
  document.querySelectorAll("[data-admin-theme]").forEach((btn) => {
    const on = btn.getAttribute("data-admin-theme") === value;
    btn.classList.toggle("active", on);
    if (btn.classList.contains("adm-theme-btn")) btn.setAttribute("aria-pressed", String(on));
  });
}

function initTheme() {
  let saved = "dark";
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw === "light" || raw === "dark") saved = raw;
  } catch {}
  applyAdminTheme(saved);
  document.querySelectorAll("[data-admin-theme]").forEach((btn) => {
    btn.addEventListener("click", () => applyAdminTheme(btn.getAttribute("data-admin-theme")));
  });
}

// ---------- Auth UI ----------
function setAuthUi(user) {
  const name = user ? user.displayName || "Admin" : "—";
  $("admin-who").textContent = name;
  $("admin-who-sub").textContent = user ? user.email || user.uid : "";
  $("admin-user-avatar").textContent = initials(name);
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
    errBox.textContent = authErrorMessage(err);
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
  setGateReady();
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

// ---------- Data ----------
async function getCollectionDocs(pathSegments) {
  const { db, fsApi } = state.services;
  const snap = await fsApi.getDocs(fsApi.collection(db, ...pathSegments));
  return (snap?.docs || []).map((d) => ({ id: d.id, ...(d.data() || {}) }));
}

function sortNewestFirst(list) {
  return [...list].sort((a, b) => toMs(b.createdAt || b.updatedAt) - toMs(a.createdAt || a.updatedAt));
}

async function loadAll() {
  if (state.loading) return;
  state.loading = true;
  showError("");
  $("admin-loading").classList.remove("hidden");
  const refreshBtn = $("admin-refresh-btn");
  if (refreshBtn) refreshBtn.disabled = true;
  try {
    const [users, rooms, friendCodes] = await Promise.all([
      getCollectionDocs(["users"]),
      getCollectionDocs(["rooms"]),
      getCollectionDocs(["friendCodes"]).catch(() => []),
    ]);
    const libraryBatches = await Promise.all(
      users.map(async (u) => {
        let items = [];
        try {
          items = await getCollectionDocs(["users", u.id, "library"]);
        } catch {
          items = [];
        }
        return items.map((item) => ({
          ...item,
          id: item.id,
          ownerUid: u.id,
          ownerName: u.displayName || u.username || u.id,
        }));
      })
    );
    const library = libraryBatches.flat();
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
    state.friendCodes = friendCodes;
    state.presences = buildPresenceMap(friendCodes);
    state.site = site;
    state.lastSync = Date.now();
    renderAll();
  } catch (err) {
    showError(err?.message || "تعذّر تحميل البيانات. تأكد من نشر قواعد firestore.rules الجديدة.");
  } finally {
    state.loading = false;
    $("admin-loading").classList.add("hidden");
    if (refreshBtn) refreshBtn.disabled = false;
  }
}

function buildPresenceMap(codes) {
  const map = {};
  for (const c of codes) {
    if (!c.userId) continue;
    const prev = map[c.userId];
    const ms = toMs(c.presenceUpdatedAt);
    if (!prev || ms > prev.ms) {
      map[c.userId] = { state: c.presenceState || "", updatedAt: c.presenceUpdatedAt, ms };
    }
  }
  return map;
}

function presenceForUser(u) {
  const p = state.presences[u.id];
  const fallbackMs = toMs(u.updatedAt) || toMs(u.createdAt);
  const stateName = p ? presenceLabel(p.state, toMs(p.updatedAt)) : fallbackMs ? "offline" : "unknown";
  return { state: stateName, lastActive: toMs(p?.updatedAt) || toMs(u.updatedAt) || 0 };
}

const STATUS_LABEL = { online: "متصل الآن", afk: "بعيد", offline: "غير متصل", unknown: "غير معروف" };

function isOnlineState(stateName) {
  return stateName === "online" || stateName === "afk";
}

function renderAll() {
  renderOverview();
  renderUsers();
  renderRooms();
  renderLibrary();
  renderAdsForm();
  renderSettings();
  renderSideMeta();
}

function renderSideMeta() {
  $("admin-last-sync").textContent = state.lastSync ? formatClock(state.lastSync) : "—";
  $("admin-mode-note").textContent = state.demo
    ? "الوضع التجريبي: هذه البيانات محلية على هذا الجهاز فقط."
    : "متصل مباشرة بقاعدة بيانات Syncora.";
  $("admin-demo-exit").classList.toggle("hidden", !state.demo);
  $("admin-env-badge").classList.toggle("hidden", !state.demo);
  $("nav-users-count").textContent = String(state.users.length);
  $("nav-rooms-count").textContent = String(state.rooms.length);
}

// ---------- Overview ----------
function renderOverview() {
  const now = Date.now();
  const weekAgo = now - 7 * DAY_MS;
  const twoWeeksAgo = now - 14 * DAY_MS;

  const newUsers7 = state.users.filter((u) => toMs(u.createdAt) >= weekAgo).length;
  const usersPrev7 = state.users.filter((u) => {
    const ms = toMs(u.createdAt);
    return ms >= twoWeeksAgo && ms < weekAgo;
  }).length;
  const newRooms7 = state.rooms.filter((r) => toMs(r.createdAt) >= weekAgo).length;
  const playing = state.rooms.filter((r) => r.playing).length;
  const idle = state.rooms.length - playing;

  $("stat-users").textContent = String(state.users.length);
  $("stat-users-delta").textContent = `+${newUsers7} هذا الأسبوع (السابق ${usersPrev7})`;
  $("stat-users-delta").className = `adm-delta${newUsers7 > 0 ? " up" : ""}`;

  $("stat-rooms").textContent = String(state.rooms.length);
  $("stat-rooms-delta").textContent = `+${newRooms7} غرفة جديدة هذا الأسبوع`;

  $("stat-playing").textContent = String(playing);
  const pct = state.rooms.length ? Math.round((playing / state.rooms.length) * 100) : 0;
  $("stat-playing-note").textContent = `${pct}% من الغرف`+ (playing ? "" : " — لا توجد غرف تعمل الآن");
  $("stat-playing-note").className = `adm-delta${playing ? " live" : ""}`;

  const libOwners = new Set(state.library.map((it) => it.ownerUid)).size;
  $("stat-library").textContent = String(state.library.length);
  $("stat-library-note").textContent = `عند ${libOwners} ${libOwners === 1 ? "مستخدم" : "مستخدمين"}`;

  const onlineCount = state.users.filter((u) => isOnlineState(presenceForUser(u).state)).length;
  const activeDay = state.users.filter((u) => {
    const seen = presenceForUser(u).lastActive;
    return seen > 0 && now - seen <= DAY_MS;
  }).length;
  $("stat-users-online").textContent = String(onlineCount);
  $("stat-users-online-note").textContent = `${activeDay} نشط خلال 24 ساعة`;
  $("stat-users-online-note").className = `adm-delta${onlineCount > 0 ? " live" : ""}`;

  $("overview-playing").textContent = String(playing);
  $("overview-idle").textContent = `${idle} ${idle === 1 ? "غرفة" : "غرف"}`;
  $("overview-bar-playing").style.width = `${pct}%`;

  renderRecentUsers();
  renderChart();

  $("admin-overview-note").textContent = state.demo
    ? "أنت في الوضع التجريبي: البيانات محلية وتُحذف عند مسح بيانات المتصفح."
    : "تُقرأ البيانات مباشرة من Firestore. كل عملية حذف تُطبَّق فوراً ولا يمكن التراجع عنها.";
}

function renderRecentUsers() {
  const list = $("admin-recent-users");
  list.replaceChildren();
  const recent = sortNewestFirst(state.users).slice(0, 5);
  if (!recent.length) {
    list.appendChild(el("li", "adm-recent-empty", "لا يوجد مستخدمون بعد."));
    return;
  }
  for (const u of recent) {
    const li = el("li");
    const name = u.displayName || u.username || "بدون اسم";
    li.appendChild(el("span", "adm-recent-avatar", initials(name)));
    const meta = el("span", "adm-recent-meta");
    meta.appendChild(el("strong", "", name));
    meta.appendChild(el("span", "adm-muted", u.friendCode || u.username || u.id));
    li.appendChild(meta);
    const time = el("time", "", toMs(u.createdAt) ? formatClock(toMs(u.createdAt)) : "—");
    time.dateTime = toMs(u.createdAt) ? new Date(toMs(u.createdAt)).toISOString() : "";
    li.appendChild(time);
    list.appendChild(li);
  }
}

function metricSeries(metric) {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const start = todayStart.getTime() - (CHART_DAYS - 1) * DAY_MS;
  const counts = new Array(CHART_DAYS).fill(0);
  const source = metric === "users" ? state.users : metric === "rooms" ? state.rooms : state.library;
  for (const item of source) {
    const ms = toMs(item.createdAt || item.updatedAt);
    if (!ms) continue;
    const idx = Math.floor((ms - start) / DAY_MS);
    if (idx >= 0 && idx < CHART_DAYS) counts[idx] += 1;
  }
  return { counts, start };
}

function renderChart() {
  const box = $("admin-chart");
  box.replaceChildren();
  const metric = state.chartMetric;
  const { counts, start } = metricSeries(metric);
  const total = counts.reduce((a, b) => a + b, 0);
  $("chart-total").textContent = String(total);
  $("chart-total-label").textContent = metric === "users" ? "حساب جديد" : metric === "rooms" ? "غرفة جديدة" : "عنصر مضاف";

  if (!total) {
    box.appendChild(el("div", "adm-chart-empty", "لا يوجد نشاط جديد خلال آخر 14 يوماً."));
    return;
  }

  const W = Math.max(320, Math.round(box.clientWidth || 560));
  const H = 190;
  const pad = { top: 16, right: 10, bottom: 24, left: 30 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const maxVal = Math.max(1, ...counts);
  const stepX = innerW / (CHART_DAYS - 1);
  const y = (v) => pad.top + innerH - (v / maxVal) * innerH;
  const x = (i) => pad.left + i * stepX;

  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, width: "100%", height: H, role: "presentation" });
  const defs = svg("defs");
  const grad = svg("linearGradient", { id: "admArea", x1: "0", y1: "0", x2: "0", y2: "1" });
  const c1 = svg("stop", { offset: "0%", "stop-color": "var(--chart-line)", "stop-opacity": "0.28" });
  const c2 = svg("stop", { offset: "100%", "stop-color": "var(--chart-line)", "stop-opacity": "0" });
  grad.append(c1, c2);
  defs.appendChild(grad);
  root.appendChild(defs);

  // Grid + y labels
  const gridSteps = 4;
  for (let g = 0; g <= gridSteps; g += 1) {
    const val = Math.round((maxVal / gridSteps) * g);
    const gy = pad.top + innerH - (g / gridSteps) * innerH;
    root.appendChild(svg("line", { x1: pad.left, y1: gy, x2: W - pad.right, y2: gy, class: "chart-grid" }));
    const label = svg("text", { x: pad.left - 6, y: gy + 3, "text-anchor": "end", class: "chart-label" });
    label.textContent = String(val);
    root.appendChild(label);
  }

  const linePts = counts.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  const baseY = pad.top + innerH;
  const areaD = `M ${x(0).toFixed(1)} ${baseY.toFixed(1)} L ${linePts.join(" L ")} L ${x(CHART_DAYS - 1).toFixed(1)} ${baseY.toFixed(1)} Z`;
  const lineD = `M ${linePts.join(" L ")}`;
  root.appendChild(svg("path", { d: areaD, class: "chart-area", fill: "url(#admArea)" }));
  root.appendChild(svg("path", { d: lineD, class: "chart-line" }));

  counts.forEach((v, i) => {
    if (v > 0) {
      root.appendChild(svg("circle", { cx: x(i).toFixed(1), cy: y(v).toFixed(1), r: 3, class: "chart-dot" }));
      const val = svg("text", { x: x(i).toFixed(1), y: Math.max(9, y(v) - 7).toFixed(1), "text-anchor": "middle", class: "chart-val" });
      val.textContent = String(v);
      root.appendChild(val);
    }
    if (i % 3 === 0 || i === CHART_DAYS - 1) {
      const label = svg("text", { x: x(i).toFixed(1), y: H - 6, "text-anchor": "middle", class: "chart-label" });
      label.textContent = formatDay(start + i * DAY_MS);
      root.appendChild(label);
    }
  });

  box.appendChild(root);
}

// ---------- Users ----------
function emptyRow(tbody, cols, text) {
  const tr = el("tr");
  const td = el("td", "adm-empty", text);
  td.colSpan = cols;
  tr.appendChild(td);
  tbody.appendChild(tr);
}

function renderUsers() {
  const tbody = $("admin-users-body");
  tbody.replaceChildren();
  const q = $("filter-users").value.trim().toLowerCase();
  const filteredRows = sortNewestFirst(state.users).filter((u) => {
    if (state.userStatus !== "ALL") {
      const online = isOnlineState(presenceForUser(u).state);
      if (state.userStatus === "online" && !online) return false;
      if (state.userStatus === "offline" && online) return false;
    }
    if (!q) return true;
    return [u.displayName, u.username, u.id, u.friendCode].some((v) => String(v || "").toLowerCase().includes(q));
  });
  const rows = filteredRows;
  $("admin-users-count").textContent = `${rows.length} مستخدم${q || state.userStatus !== "ALL" ? ` من ${state.users.length}` : ""}`;
  if (!rows.length) {
    emptyRow(tbody, 9, q || state.userStatus !== "ALL" ? "لا توجد نتائج مطابقة." : "لا يوجد مستخدمون.");
    return;
  }
  for (const u of rows) {
    const libCount = state.library.filter((it) => it.ownerUid === u.id).length;
    const roomCount = state.rooms.filter((r) => r.hostUid === u.id || (Array.isArray(r.memberUids) && r.memberUids.includes(u.id))).length;
    const tr = el("tr");
    const name = u.displayName || u.username || "بدون اسم";
    const userTd = el("td");
    const cell = el("div", "adm-user-cell");
    cell.appendChild(el("span", "adm-recent-avatar", initials(name)));
    const meta = el("span");
    meta.appendChild(el("strong", "", name));
    meta.appendChild(el("small", "", u.email || (u.username ? `@${u.username}` : u.friendCode || "")));
    cell.appendChild(meta);
    userTd.appendChild(cell);
    tr.appendChild(userTd);
    tr.appendChild(el("td", "cell-uid", u.id));
    const presence = presenceForUser(u);
    const statusTd = el("td");
    const online = isOnlineState(presence.state);
    statusTd.appendChild(el("span", `adm-badge ${online ? "ok" : "idle"}`, STATUS_LABEL[presence.state] || STATUS_LABEL.unknown));
    tr.appendChild(statusTd);
    tr.appendChild(el("td", "cell-code", u.friendCode || "—"));
    tr.appendChild(el("td", "", String(libCount)));
    tr.appendChild(el("td", "", String(roomCount)));
    tr.appendChild(el("td", "adm-muted", presence.lastActive ? formatDate(presence.lastActive) : "—"));
    tr.appendChild(el("td", "adm-muted", formatDate(u.createdAt)));
    const td = el("td");
    const btn = el("button", "adm-btn adm-btn-danger", "حذف البيانات");
    btn.type = "button";
    btn.setAttribute("aria-label", `حذف بيانات ${name}`);
    btn.addEventListener("click", () => deleteUser(u));
    td.appendChild(btn);
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
}

// ---------- Rooms ----------
function renderRooms() {
  const tbody = $("admin-rooms-body");
  tbody.replaceChildren();
  const q = $("filter-rooms").value.trim().toLowerCase();
  const rows = sortNewestFirst(state.rooms).filter((r) => {
    if (!q) return true;
    return [r.id, r.title, r.hostUid, r.mediaTitle].some((v) => String(v || "").toLowerCase().includes(q));
  });
  $("admin-rooms-count").textContent = `${rows.length} ${rows.length === 1 ? "غرفة" : "غرف"}${q ? ` من ${state.rooms.length}` : ""}`;
  if (!rows.length) {
    emptyRow(tbody, 8, q ? "لا توجد نتائج مطابقة." : "لا توجد غرف.");
    return;
  }
  for (const r of rows) {
    const tr = el("tr");
    const statusTd = el("td");
    statusTd.appendChild(el("span", `adm-badge ${r.playing ? "ok" : "idle"}`, r.playing ? "تعمل الآن" : "متوقفة"));
    tr.appendChild(statusTd);
    tr.appendChild(el("td", "cell-code", r.id));
    const titleTd = el("td", "adm-title-cell", r.title || "Watch Room");
    tr.appendChild(titleTd);
    tr.appendChild(el("td", "adm-cell-muted", r.mediaTitle || "—"));
    tr.appendChild(el("td", "", String(Array.isArray(r.memberUids) ? r.memberUids.length : 0)));
    tr.appendChild(el("td", "cell-uid", r.hostUid || "—"));
    tr.appendChild(el("td", "adm-muted", formatDate(r.updatedAt)));
    const td = el("td");
    const btn = el("button", "adm-btn adm-btn-danger", "إغلاق الغرفة");
    btn.type = "button";
    btn.setAttribute("aria-label", `إغلاق الغرفة ${r.id}`);
    btn.addEventListener("click", () => deleteRoom(r));
    td.appendChild(btn);
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
}

// ---------- Library ----------
function renderLibrary() {
  const tbody = $("admin-library-body");
  tbody.replaceChildren();
  const q = $("filter-library").value.trim().toLowerCase();
  const cat = state.libCat;
  const rows = sortNewestFirst(state.library).filter((item) => {
    if (cat !== "ALL" && (item.category || "") !== cat) return false;
    if (!q) return true;
    return [item.title, item.ownerName, item.ownerUid, item.note].some((v) => String(v || "").toLowerCase().includes(q));
  });
  $("admin-library-count").textContent = `${rows.length} عنصر${q || cat !== "ALL" ? ` من ${state.library.length}` : ""}`;
  if (!rows.length) {
    emptyRow(tbody, 6, q || cat !== "ALL" ? "لا توجد نتائج مطابقة." : "لا توجد عناصر محفوظة.");
    return;
  }
  for (const item of rows) {
    const tr = el("tr");
    const titleTd = el("td", "adm-title-cell");
    const url = safeHttpUrl(item.mediaUrl);
    if (url) {
      const a = el("a", "", item.title || "Untitled");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      titleTd.appendChild(a);
    } else {
      titleTd.textContent = item.title || "Untitled";
    }
    tr.appendChild(titleTd);
    const catTd = el("td");
    catTd.appendChild(el("span", "adm-badge", CAT_LABEL[item.category] || item.category || "—"));
    tr.appendChild(catTd);
    tr.appendChild(el("td", "", item.ownerName || item.ownerUid || "—"));
    tr.appendChild(el("td", "adm-cell-muted", item.note || "—"));
    tr.appendChild(el("td", "adm-muted", formatDate(item.createdAt)));
    const td = el("td");
    const btn = el("button", "adm-btn adm-btn-danger", "حذف");
    btn.type = "button";
    btn.setAttribute("aria-label", `حذف ${item.title || "العنصر"} من المكتبة`);
    btn.addEventListener("click", () => deleteLibraryItem(item));
    td.appendChild(btn);
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
}

// ---------- Ads ----------
function currentAdsState() {
  const remote = state.site || {};
  const enabled = typeof remote.adsEnabled === "boolean" ? remote.adsEnabled : ADS_CONFIG.enabled !== false;
  const house = typeof remote.houseAds === "boolean" ? remote.houseAds : ADS_CONFIG.houseAds !== false;
  const client = typeof remote.adsenseClient === "string" ? remote.adsenseClient : String(ADS_CONFIG.adsenseClient || "");
  const slots = { ...(ADS_CONFIG.slots || {}), ...(remote.slots || {}) };
  return { enabled, house, client, slots };
}

function setMiniCard(cardId, labelId, detailId, tone, label, detail) {
  const card = $(cardId);
  card.classList.toggle("ok", tone === "ok");
  card.classList.toggle("warn", tone === "warn");
  $(labelId).textContent = label;
  $(detailId).textContent = detail;
}

function renderAdsForm() {
  const { enabled, house, client, slots } = currentAdsState();
  $("ad-enabled").checked = Boolean(enabled);
  $("ad-house").checked = Boolean(house);
  $("ad-client").value = String(client || "");
  $("ad-slot-landing").value = String(slots.landing || "");
  $("ad-slot-lobby").value = String(slots.lobby || "");
  $("ad-slot-room").value = String(slots.room || "");
  renderAdsStatus();
}

function renderAdsStatus(preview) {
  const s = preview || currentAdsState();
  const clientOk = /^ca-pub-\d{16}$/.test(String(s.client || "").trim());
  const slotCount = ["landing", "lobby", "room"].filter((k) => /^\d{6,20}$/.test(String((s.slots || {})[k] || "").trim())).length;

  if (!s.enabled) {
    setMiniCard("ads-state-card", "ads-state-label", "ads-state-detail", "warn", "موقوفة", "لا تظهر أي إعلانات في الموقع.");
  } else {
    setMiniCard("ads-state-card", "ads-state-label", "ads-state-detail", "ok", "مفعّلة", "تظهر في المواضع الثلاثة فقط، وخارج المشغّل.");
  }

  if (!s.enabled) {
    setMiniCard("adsense-state-card", "adsense-state-label", "adsense-state-detail", "", "—", "الإعلانات موقوفة من الأعلى.");
  } else if (clientOk && slotCount > 0) {
    setMiniCard("adsense-state-card", "adsense-state-label", "adsense-state-detail", "ok", "مربوطة", `${slotCount} من 3 فتحات جاهزة لإعلانات Google.`);
  } else if (s.client) {
    setMiniCard(
      "adsense-state-card",
      "adsense-state-label",
      "adsense-state-detail",
      "warn",
      clientOk ? "ناقصة" : "المعرّف غير صحيح",
      clientOk ? "أضف رقم وحدة إعلانية واحدة على الأقل." : "التنسيق المطلوب ca-pub- ثم 16 رقماً."
    );
  } else {
    setMiniCard("adsense-state-card", "adsense-state-label", "adsense-state-detail", "warn", "غير مربوطة", "أضف معرّف الناشر ورقم الوحدة لعرض إعلانات Google.");
  }

  if (!s.enabled) {
    setMiniCard("house-state-card", "house-state-label", "house-state-detail", "", "—", "الإعلانات موقوفة من الأعلى.");
  } else if (s.house) {
    setMiniCard("house-state-card", "house-state-label", "house-state-detail", "ok", "مفعّلة", "تظهر فقط عندما لا يوجد إعلان AdSense جاهز.");
  } else {
    setMiniCard("house-state-card", "house-state-label", "house-state-detail", "warn", "موقوفة", "لا يوجد بديل عندما لا يوجد إعلان AdSense.");
  }

  const dot = $("nav-ads-dot");
  dot.className = "adm-nav-dot";
  if (s.enabled && clientOk && slotCount > 0) dot.classList.add("on");
  else if (s.enabled) dot.classList.add("warn");
}

function normalizeAdsenseClient(raw) {
  const val = String(raw || "").trim();
  if (/^pub-\d{16}$/.test(val)) return `ca-${val}`;
  if (/^\d{16}$/.test(val)) return `ca-pub-${val}`;
  return val;
}

function validateAdsInputs() {
  const client = $("ad-client");
  const clientVal = normalizeAdsenseClient(client.value);
  const clientBad = clientVal !== "" && !/^ca-pub-\d{16}$/.test(clientVal);
  client.classList.toggle("invalid", clientBad);

  const slotInputs = [$("ad-slot-landing"), $("ad-slot-lobby"), $("ad-slot-room")];
  let slotBad = false;
  for (const input of slotInputs) {
    const val = input.value.trim();
    const bad = val !== "" && !/^\d{6,20}$/.test(val);
    input.classList.toggle("invalid", bad);
    if (bad) slotBad = true;
  }
  if (clientBad) return "معرّف AdSense يجب أن يبدأ بـ ca-pub- ويتبعه 16 رقماً (مثال: ca-pub-1234567890123456).";
  if (slotBad) return "رقم الفتحة الإعلانية يجب أن يكون أرقاماً فقط (رقم الوحدة من AdSense).";
  return "";
}

async function saveAds(event) {
  event.preventDefault();
  const status = $("admin-ads-status");
  const btn = $("admin-ads-save");
  status.textContent = "";
  const invalid = validateAdsInputs();
  if (invalid) {
    status.textContent = invalid;
    renderAdsStatus({
      enabled: $("ad-enabled").checked,
      house: $("ad-house").checked,
      client: $("ad-client").value.trim(),
      slots: {
        landing: $("ad-slot-landing").value.trim(),
        lobby: $("ad-slot-lobby").value.trim(),
        room: $("ad-slot-room").value.trim(),
      },
    });
    return;
  }
  btn.disabled = true;
  try {
    const { db, fsApi } = state.services;
    const normalizedClient = normalizeAdsenseClient($("ad-client").value);
    $("ad-client").value = normalizedClient;
    const payload = {
      adsEnabled: Boolean($("ad-enabled").checked),
      houseAds: Boolean($("ad-house").checked),
      adsenseClient: normalizedClient,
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
    renderAdsStatus();
    toast("حُفظت إعدادات الإعلانات وطُبّقت على الموقع");
  } catch (err) {
    status.textContent = err?.message || "تعذّر الحفظ";
  } finally {
    btn.disabled = false;
  }
}

// ---------- Settings ----------
function renderSettings() {
  const user = state.user;
  $("settings-who").textContent = user ? user.email || "—" : "—";
  $("settings-uid").textContent = user ? user.uid : "—";
  const admins = [...(ADMIN_EMAILS || []), ...(ADMIN_UIDS || []).map((uid) => `UID: ${uid}`)];
  $("settings-admins").textContent = admins.length ? admins.join(" · ") : "—";
  renderSecurity();
}

function renderSecurity() {
  const list = $("admin-security-list");
  if (!list) return;
  const httpsOk = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
  const noindexOk = String(document.querySelector('meta[name="robots"]')?.content || "").includes("noindex");
  const adminsOk = (ADMIN_EMAILS || []).length > 0 || (ADMIN_UIDS || []).length > 0;
  const liveOk = !state.demo;
  const checks = [
    [httpsOk, "الاتصال مشفّر عبر HTTPS.", "الاتصال غير مشفّر. افتح الصفحة عبر HTTPS."],
    [noindexOk, "الصفحة تمنع الفهرسة في محركات البحث (noindex).", "وسم noindex غير موجود في الصفحة."],
    [adminsOk, "قائمة المدراء محددة، والباقي يُرفض.", "لم يُضف أي مدير في web/config.js."],
    [liveOk, "البيانات الحقيقية محمية بقواعد Firestore للمدير فقط.", "وضع تجريبي: بيانات محلية فقط، والقواعد الحقيقية غير مستخدمة."],
  ];
  list.replaceChildren();
  for (const [ok, good, bad] of checks) {
    const li = el("li", `adm-security-item ${ok ? "ok" : "warn"}`);
    li.appendChild(el("span", "adm-security-dot"));
    li.appendChild(el("span", "", ok ? good : bad));
    list.appendChild(li);
  }
}

// ---------- Delete actions ----------
async function deleteLibraryItem(item) {
  if (!window.confirm(`حذف "${item.title || "العنصر"}" من مكتبة ${item.ownerName || item.ownerUid}؟`)) return;
  try {
    const { db, fsApi } = state.services;
    await fsApi.deleteDoc(fsApi.doc(db, "users", item.ownerUid, "library", item.id));
    state.library = state.library.filter((it) => !(it.ownerUid === item.ownerUid && it.id === item.id));
    renderOverview();
    renderUsers();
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
    renderSideMeta();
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
    for (const codeDoc of state.friendCodes.filter((c) => c.userId === user.id)) {
      try {
        await fsApi.deleteDoc(fsApi.doc(db, "friendCodes", codeDoc.id));
      } catch {
        // Friend code may already be gone or rules not updated yet.
      }
    }
    await fsApi.deleteDoc(fsApi.doc(db, "users", user.id));
    state.users = state.users.filter((u) => u.id !== user.id);
    state.friendCodes = state.friendCodes.filter((c) => c.userId !== user.id);
    state.presences = buildPresenceMap(state.friendCodes);
    state.library = state.library.filter((it) => it.ownerUid !== user.id);
    renderOverview();
    renderUsers();
    renderLibrary();
    renderSideMeta();
    toast("حُذفت بيانات المستخدم");
  } catch (err) {
    toast(err?.message || "تعذّر حذف المستخدم");
  }
}

async function deleteAllData() {
  const status = $("admin-danger-status");
  const btn = $("admin-danger-btn");
  const ok = window.confirm(
    "حذف كل البيانات؟ سيُحذف كل المستخدمين ومكتباتهم وأصدقاؤهم وسجلّهم، وكل الغرف ورسائلها وقوائمها، وكل رموز الأصدقاء. لا يمكن التراجع."
  );
  if (!ok) return;
  const typed = window.prompt("للتأكيد اكتب: حذف");
  if (String(typed || "").trim() !== "حذف") {
    if (status) status.textContent = "أُلغيت العملية.";
    return;
  }
  btn.disabled = true;
  if (status) status.textContent = "جارٍ الحذف…";
  try {
    const { db, fsApi } = state.services;
    let removed = 0;
    for (const user of state.users) {
      for (const sub of USER_SUBS) {
        try {
          const docs = await getCollectionDocs(["users", user.id, sub]);
          for (const d of docs) {
            await fsApi.deleteDoc(fsApi.doc(db, "users", user.id, sub, d.id));
            removed += 1;
          }
        } catch {}
      }
      try {
        await fsApi.deleteDoc(fsApi.doc(db, "users", user.id));
        removed += 1;
      } catch {}
    }
    for (const room of state.rooms) {
      for (const sub of ROOM_SUBS) {
        try {
          const docs = await getCollectionDocs(["rooms", room.id, sub]);
          for (const d of docs) {
            await fsApi.deleteDoc(fsApi.doc(db, "rooms", room.id, sub, d.id));
            removed += 1;
          }
        } catch {}
      }
      try {
        await fsApi.deleteDoc(fsApi.doc(db, "rooms", room.id));
        removed += 1;
      } catch {}
    }
    for (const codeDoc of state.friendCodes) {
      try {
        await fsApi.deleteDoc(fsApi.doc(db, "friendCodes", codeDoc.id));
        removed += 1;
      } catch {}
    }
    state.users = [];
    state.rooms = [];
    state.library = [];
    state.friendCodes = [];
    state.presences = {};
    renderAll();
    if (status) status.textContent = `تم الحذف (${removed} مستند).`;
    toast("حُذفت كل البيانات");
  } catch (err) {
    if (status) status.textContent = err?.message || "تعذّر حذف البيانات";
    toast(err?.message || "تعذّر حذف البيانات");
  } finally {
    btn.disabled = false;
  }
}

// ---------- Navigation ----------
function setSidebarOpen(open) {
  $("admin-app").classList.toggle("side-open", open);
  $("admin-sidebar-backdrop").classList.toggle("hidden", !open);
}

function switchTab(key) {
  if (!PAGES[key]) return;
  state.tab = key;
  document.querySelectorAll(".adm-nav-btn").forEach((btn) => {
    const on = btn.dataset.adminTab === key;
    btn.classList.toggle("active", on);
    if (on) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });
  document.querySelectorAll("[data-admin-pane]").forEach((pane) => {
    pane.classList.toggle("hidden", pane.dataset.adminPane !== key);
  });
  $("admin-page-title").textContent = PAGES[key].title;
  $("admin-page-sub").textContent = PAGES[key].sub;
  setSidebarOpen(false);
  if (key === "overview") renderChart();
  if (key === "settings") renderSettings();
}

function bindNavigation() {
  document.querySelectorAll(".adm-nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.adminTab));
  });
  $("admin-menu-btn").addEventListener("click", () => setSidebarOpen(true));
  $("admin-sidebar-close").addEventListener("click", () => setSidebarOpen(false));
  $("admin-sidebar-backdrop").addEventListener("click", () => setSidebarOpen(false));
  document.querySelectorAll("[data-chart-metric]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.chartMetric = btn.dataset.chartMetric;
      document.querySelectorAll("[data-chart-metric]").forEach((b) => b.classList.toggle("active", b === btn));
      renderChart();
    });
  });
  document.querySelectorAll("[data-user-status]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.userStatus = btn.dataset.userStatus || "ALL";
      document.querySelectorAll("[data-user-status]").forEach((b) => b.classList.toggle("active", b === btn));
      renderUsers();
    });
  });
  document.querySelectorAll("[data-lib-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.libCat = btn.dataset.libCat;
      document.querySelectorAll("[data-lib-cat]").forEach((b) => b.classList.toggle("active", b === btn));
      renderLibrary();
    });
  });
  $("filter-users").addEventListener("input", renderUsers);
  $("filter-rooms").addEventListener("input", renderRooms);
  $("filter-library").addEventListener("input", renderLibrary);
  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.tab === "overview" && state.user) renderChart();
    }, 160);
  });
}

async function boot() {
  initTheme();
  bindNavigation();
  $("admin-signin-btn").addEventListener("click", startSignIn);
  $("admin-signout-btn").addEventListener("click", startSignOut);
  $("admin-denied-signout").addEventListener("click", startSignOut);
  $("admin-refresh-btn").addEventListener("click", loadAll);
  $("admin-ads-form").addEventListener("submit", saveAds);
  $("admin-danger-btn").addEventListener("click", deleteAllData);
  $("admin-demo-exit").addEventListener("click", () => {
    exitDemoMode();
    location.href = location.pathname;
  });
  const adsForm = $("admin-ads-form");
  adsForm.addEventListener("input", () => {
    $("admin-ads-status").textContent = "";
    validateAdsInputs();
    renderAdsStatus({
      enabled: $("ad-enabled").checked,
      house: $("ad-house").checked,
      client: $("ad-client").value.trim(),
      slots: {
        landing: $("ad-slot-landing").value.trim(),
        lobby: $("ad-slot-lobby").value.trim(),
        room: $("ad-slot-room").value.trim(),
      },
    });
  });

  state.demo = isDemoRequested();
  try {
    state.services = state.demo ? createDemoServices() : await loadFirebaseServices();
  } catch (err) {
    setGateReady();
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
