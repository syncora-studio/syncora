// Local demo backend: an account-free, on-device stand-in for Firebase Auth + Firestore.
// It lets anyone (and tests) try every web feature with sample rooms, friends and history.
// Data lives in localStorage only. Reset / exit is available in Settings and on ?demo=1.

export const DEMO_MODE_KEY = "syncora_demo_mode";
const DB_KEY = "syncora_demo_db_v2";
const SIGNED_OUT_KEY = "syncora_demo_signedout";
export const DEMO_UID = "demo-viewer-1";
const DEMO_USER = {
  uid: DEMO_UID,
  displayName: "Demo Viewer",
  email: "demo@syncora.local",
  photoURL: "",
};

export function isDemoMode() {
  try {
    return localStorage.getItem(DEMO_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

export function isDemoRequested() {
  try {
    const params = new URLSearchParams(location.search || "");
    if (params.get("demo") === "1") {
      localStorage.setItem(DEMO_MODE_KEY, "1");
      return true;
    }
  } catch {}
  return isDemoMode();
}

export function exitDemoMode() {
  try {
    localStorage.removeItem(DEMO_MODE_KEY);
  } catch {}
}

// ---------- Value encoding: timestamps and arrayUnion ----------
const SERVER_TS = { __serverTs: true };

function serverTimestamp() {
  return SERVER_TS;
}

function arrayUnion(...items) {
  return { __arrayUnion: items };
}

function encodeValue(v) {
  if (v === null || typeof v !== "object") {
    return v === undefined ? null : v;
  }
  if (Array.isArray(v)) return v.map(encodeValue);
  if (v === SERVER_TS || v.__serverTs) return { __ts: Date.now() };
  if (typeof v.toMillis === "function") return { __ts: v.toMillis() };
  if (Array.isArray(v.__arrayUnion)) return { __arrayUnion: v.__arrayUnion.map(encodeValue) };
  const out = {};
  for (const key of Object.keys(v)) {
    if (v[key] === undefined) continue;
    out[key] = encodeValue(v[key]);
  }
  return out;
}

function decodeValue(v) {
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(decodeValue);
  if (typeof v.__ts === "number") {
    const ms = v.__ts;
    return {
      __ts: ms,
      seconds: Math.floor(ms / 1000),
      nanoseconds: 0,
      toMillis: () => ms,
      toDate: () => new Date(ms),
    };
  }
  const out = {};
  for (const key of Object.keys(v)) out[key] = decodeValue(v[key]);
  return out;
}

function valueOf(v) {
  return v && typeof v.toMillis === "function" ? v.toMillis() : v;
}

function sameValue(a, b) {
  const x = valueOf(a);
  const y = valueOf(b);
  if (x === y) return true;
  if (typeof x === "object" && x !== null && typeof y === "object" && y !== null) {
    try {
      return JSON.stringify(x) === JSON.stringify(y);
    } catch {
      return false;
    }
  }
  return false;
}

// ---------- Seeding ----------
function buildSeed() {
  const now = Date.now();
  const min = 60 * 1000;
  const hour = 60 * min;
  const day = 24 * hour;
  const ts = (ms) => ({ __ts: ms });
  const collections = {};
  const put = (path, id, data) => {
    if (!collections[path]) collections[path] = {};
    collections[path][id] = data;
  };

  const me = {
    userId: DEMO_UID,
    displayName: DEMO_USER.displayName,
    photoUrl: "preset:silver",
    bio: "Trying every Syncora feature in demo mode.",
    username: "demoviewer",
    tiktok: "demoviewer",
    youtube: "",
    instagram: "demo.viewer",
    friendCode: "DEMO42",
    profileCompleted: true,
    createdAt: ts(now - 9 * day),
    updatedAt: ts(now - 2 * hour),
  };
  put("users", DEMO_UID, me);
  put("friendCodes", "DEMO42", {
    userId: DEMO_UID,
    code: "DEMO42",
    displayName: me.displayName,
    photoUrl: me.photoUrl,
    bio: me.bio,
    username: me.username,
    tiktok: me.tiktok,
    youtube: me.youtube,
    instagram: me.instagram,
    presenceState: "online",
    presenceUpdatedAt: ts(now - min),
    createdAt: ts(now - 9 * day),
    updatedAt: ts(now - min),
  });

  const friends = [
    ["demo-friend-lina", "LINA42", "Lina Haddad", "linahaddad", "preset:aurora", "Sci-fi marathons and late-night anime.", "linahaddad", "", "lina.haddad", "online", 1],
    ["demo-friend-omar", "OMAR77", "Omar Faris", "omarfaris", "preset:cobalt", "Horror films — the scarier, the better.", "", "@omarfaris", "", "online", 3],
    ["demo-friend-noor", "NOOR23", "Noor Salem", "noor.salem", "preset:emerald", "Documentaries and cooking shows.", "", "", "noor.salem", "afk", 40],
    ["demo-friend-sara", "SARA56", "Sara Mansour", "saramansour", "preset:slate", "K-dramas and true crime.", "", "@saramansour", "", "online", 2],
    ["demo-friend-ziad", "ZIAD88", "Ziad Sasy", "ziadsasy", "preset:amber", "Always down for a football night.", "ziadsasy", "", "", "offline", 300],
    ["demo-friend-karim", "KARIM9", "Karim Adel", "karimadel", "preset:silver", "Classic cinema on weekends.", "", "", "karim.adel", "offline", 600],
  ];
  for (const [uid, code, name, username, photo, bio, tiktok, youtube, instagram, presence, ageMin] of friends) {
    const contact = {
      friendUid: uid,
      friendCode: code,
      displayName: name,
      photoUrl: photo,
      bio,
      username,
      tiktok,
      youtube,
      instagram,
      createdAt: ts(now - 8 * day),
      updatedAt: ts(now - ageMin * min),
    };
    put("users/" + DEMO_UID + "/friends", uid, contact);
    put("friendCodes", code, {
      userId: uid,
      code,
      displayName: name,
      photoUrl: photo,
      bio,
      username,
      tiktok,
      youtube,
      instagram,
      presenceState: presence,
      presenceUpdatedAt: ts(now - ageMin * min),
      createdAt: ts(now - 8 * day),
      updatedAt: ts(now - ageMin * min),
    });
  }

  const room = (code, title, ytId, mediaTitle, members, createdAgo, updatedAgo, extra = {}) => ({
    hostUid: DEMO_UID,
    title,
    memberUids: members,
    mediaUrl: ytId ? `https://www.youtube.com/watch?v=${ytId}` : "",
    mediaTitle: ytId ? mediaTitle : "",
    mediaType: ytId ? "YOUTUBE" : "NONE",
    youtubeId: ytId || "",
    posterUrl: "",
    playing: false,
    positionMs: 0,
    playbackRate: 1.0,
    syncSeq: 1,
    stateUpdatedBy: DEMO_UID,
    stateUpdatedAt: ts(now - updatedAgo),
    createdAt: ts(now - createdAgo),
    updatedAt: ts(now - updatedAgo),
    ...extra,
  });
  put("rooms", "MOVIE1", room("MOVIE1", "Friday Movie Night", "dQw4w9WgXcQ", "Rick Astley - Never Gonna Give You Up", [DEMO_UID, "demo-friend-lina", "demo-friend-omar"], 3 * hour, 20 * min));
  put("rooms", "ANIME2", room("ANIME2", "Sunday Anime Marathon", "aqz-KE-bpKQ", "Big Buck Bunny", [DEMO_UID, "demo-friend-noor"], day, 5 * hour));
  put("rooms", "CLIPS3", room("CLIPS3", "Trailers & Clips", "", "", [DEMO_UID], 2 * day, day));

  const msg = (id, uid, name, preset, text, kind, ago, posMs = 0) => ({
    senderUid: uid,
    senderName: name,
    senderPhotoUrl: preset,
    text,
    kind,
    hasTimestamp: posMs > 0,
    videoPositionMs: posMs,
    createdAt: ts(now - ago),
  });
  put("rooms/MOVIE1/messages", "m1", msg("m1", DEMO_UID, DEMO_USER.displayName, "preset:silver", "Created room MOVIE1", "SYSTEM", 3 * hour));
  put("rooms/MOVIE1/messages", "m2", msg("m2", DEMO_UID, DEMO_USER.displayName, "preset:silver", "Loaded Rick Astley - Never Gonna Give You Up", "SYSTEM", 2 * hour + 58 * min));
  put("rooms/MOVIE1/messages", "m3", msg("m3", "demo-friend-lina", "Lina Haddad", "preset:aurora", "This song never gets old", "TEXT", 2 * hour + 50 * min));
  put("rooms/MOVIE1/messages", "m4", msg("m4", "demo-friend-omar", "Omar Faris", "preset:cobalt", "Rewind that part!", "TEXT", 2 * hour + 48 * min, 42000));
  put("rooms/MOVIE1/moments", "k1", {
    uid: "demo-friend-omar",
    displayName: "Omar Faris",
    emoji: "fire",
    videoPositionMs: 42000,
    createdAt: ts(now - 2 * hour + 47 * min),
  });

  put("users/" + DEMO_UID + "/library", "lib1", {
    ownerUid: DEMO_UID,
    title: "Big Buck Bunny",
    mediaUrl: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
    posterUrl: "",
    mediaType: "YOUTUBE",
    youtubeId: "aqz-KE-bpKQ",
    category: "MOVIE",
    note: "Open movie",
    createdAt: ts(now - 3 * day),
    updatedAt: ts(now - 3 * day),
  });
  put("users/" + DEMO_UID + "/library", "lib2", {
    ownerUid: DEMO_UID,
    title: "Never Gonna Give You Up",
    mediaUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    posterUrl: "",
    mediaType: "YOUTUBE",
    youtubeId: "dQw4w9WgXcQ",
    category: "VIDEO",
    note: "Music",
    createdAt: ts(now - 2 * day),
    updatedAt: ts(now - 2 * day),
  });
  put("users/" + DEMO_UID + "/library", "lib3", {
    ownerUid: DEMO_UID,
    title: "Elephants Dream",
    mediaUrl: "https://www.youtube.com/watch?v=TLkA0RELQ1g",
    posterUrl: "",
    mediaType: "YOUTUBE",
    youtubeId: "TLkA0RELQ1g",
    category: "MOVIE",
    note: "Short film",
    createdAt: ts(now - day),
    updatedAt: ts(now - day),
  });

  put("users/" + DEMO_UID + "/history", "h1", {
    ownerUid: DEMO_UID,
    title: "Rick Astley - Never Gonna Give You Up",
    mediaUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    posterUrl: "",
    mediaType: "YOUTUBE",
    youtubeId: "dQw4w9WgXcQ",
    roomCode: "MOVIE1",
    positionMs: 42000,
    createdAt: ts(now - 2 * hour),
    updatedAt: ts(now - 20 * min),
  });
  put("users/" + DEMO_UID + "/history", "h2", {
    ownerUid: DEMO_UID,
    title: "Big Buck Bunny",
    mediaUrl: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
    posterUrl: "",
    mediaType: "YOUTUBE",
    youtubeId: "aqz-KE-bpKQ",
    roomCode: "ANIME2",
    positionMs: 0,
    createdAt: ts(now - 5 * hour),
    updatedAt: ts(now - 5 * hour),
  });

  return { collections };
}

// ---------- Database ----------
let db = null;
const listeners = new Set();
let notifyQueued = false;

function loadDb() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.collections && typeof parsed.collections === "object") return parsed;
    }
  } catch {}
  const seed = buildSeed();
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(seed));
  } catch {}
  return seed;
}

function saveDb() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {}
}

function ensureDb() {
  if (!db) db = loadDb();
  return db;
}

export function resetDemoData() {
  try {
    localStorage.removeItem(DB_KEY);
    localStorage.removeItem(SIGNED_OUT_KEY);
  } catch {}
  db = null;
  ensureDb();
  queueNotify();
}

function colMap(colPath) {
  return ensureDb().collections[colPath] || {};
}

function writeCol(colPath) {
  const data = ensureDb();
  if (!data.collections[colPath]) data.collections[colPath] = {};
  return data.collections[colPath];
}

// ---------- Refs & constraints ----------
function splitSegs(input, segs) {
  const out = [];
  if (input && input.__kind === "collection") out.push(...input.colPath.split("/"));
  else if (input && input.__kind === "doc") out.push(...input.colPath.split("/"), input.id);
  for (const seg of segs) {
    for (const part of String(seg).split("/")) if (part) out.push(part);
  }
  return out;
}

function doc(target, ...segs) {
  const parts = splitSegs(target, segs);
  const id = parts.pop();
  if (!id) throw new Error("demo-backend: doc() needs a document id");
  return { __kind: "doc", colPath: parts.join("/"), id };
}

function collection(target, ...segs) {
  const parts = splitSegs(target, segs);
  return { __kind: "collection", colPath: parts.join("/") };
}

function where(field, op, value) {
  return { __kind: "where", field, op, value };
}

function orderBy(field, direction = "asc") {
  return { __kind: "orderBy", field, dir: String(direction).toLowerCase() === "desc" ? "desc" : "asc" };
}

function limit(n) {
  return { __kind: "limit", n: Number(n) || 0 };
}

function limitToLast(n) {
  return { __kind: "limitToLast", n: Number(n) || 0 };
}

function query(ref, ...constraints) {
  return { __kind: "query", ref, constraints: constraints.filter((c) => c && typeof c === "object") };
}

// ---------- Reads ----------
function fieldValue(data, field) {
  return String(field).split(".").reduce((acc, key) => (acc == null ? undefined : acc[key]), data);
}

function matches(data, c) {
  const actual = fieldValue(data, c.field);
  const expected = c.value;
  switch (c.op) {
    case "==":
      return sameValue(actual, expected);
    case "!=":
      return !sameValue(actual, expected);
    case "array-contains":
      return Array.isArray(actual) && actual.some((item) => sameValue(item, expected));
    case "array-contains-any":
      return Array.isArray(actual) && Array.isArray(expected) && actual.some((item) => expected.some((e) => sameValue(item, e)));
    case "in":
      return Array.isArray(expected) && expected.some((e) => sameValue(actual, e));
    case "<":
      return valueOf(actual) < valueOf(expected);
    case "<=":
      return valueOf(actual) <= valueOf(expected);
    case ">":
      return valueOf(actual) > valueOf(expected);
    case ">=":
      return valueOf(actual) >= valueOf(expected);
    default:
      return true;
  }
}

function readCollection(colPath, constraints = []) {
  const map = colMap(colPath);
  let docs = Object.keys(map).map((id) => ({ id, data: decodeValue(map[id]) }));
  for (const c of constraints) {
    if (c.__kind === "where") docs = docs.filter((d) => matches(d.data, c));
  }
  for (const c of constraints) {
    if (c.__kind !== "orderBy") continue;
    docs.sort((a, b) => {
      const av = valueOf(fieldValue(a.data, c.field));
      const bv = valueOf(fieldValue(b.data, c.field));
      if (av == null && bv == null) return 0;
      if (av == null) return c.dir === "desc" ? -1 : 1;
      if (bv == null) return c.dir === "desc" ? 1 : -1;
      if (av < bv) return c.dir === "desc" ? 1 : -1;
      if (av > bv) return c.dir === "desc" ? -1 : 1;
      return 0;
    });
  }
  for (const c of constraints) {
    if (c.__kind === "limit") docs = docs.slice(0, Math.max(0, c.n));
    if (c.__kind === "limitToLast") docs = c.n <= 0 ? [] : docs.slice(-c.n);
  }
  return docs;
}

function docSnapshot(ref) {
  const map = colMap(ref.colPath);
  const raw = map[ref.id];
  const exists = raw !== undefined;
  const decoded = exists ? decodeValue(raw) : undefined;
  return {
    id: ref.id,
    ref,
    metadata: { hasPendingWrites: false, fromCache: false },
    exists: () => exists,
    data: () => (exists ? decodeValue(raw) : undefined),
    get: (field) => (decoded ? fieldValue(decoded, field) : undefined),
  };
}

function querySnapshot(ref, docs) {
  return {
    ref,
    metadata: { hasPendingWrites: false, fromCache: false },
    docs: docs.map((d) => docSnapshot({ __kind: "doc", colPath: ref.colPath, id: d.id })),
    size: docs.length,
    empty: docs.length === 0,
    forEach(fn) {
      this.docs.forEach(fn);
    },
  };
}

function snapshotFor(target) {
  if (!target || typeof target !== "object") throw new Error("demo-backend: invalid snapshot target");
  if (target.__kind === "doc") return docSnapshot(target);
  if (target.__kind === "query") {
    if (target.ref.__kind === "doc") return docSnapshot(target.ref);
    return querySnapshot(target.ref, readCollection(target.ref.colPath, target.constraints));
  }
  if (target.__kind === "collection") return querySnapshot(target, readCollection(target.colPath));
  throw new Error("demo-backend: unsupported snapshot target");
}

function targetColPath(target) {
  if (target.__kind === "doc") return target.colPath + "/" + target.id;
  if (target.__kind === "query") return targetColPath(target.ref);
  return target.colPath;
}

function queueNotify() {
  if (notifyQueued) return;
  notifyQueued = true;
  Promise.resolve().then(() => {
    notifyQueued = false;
    for (const l of [...listeners]) {
      try {
        l.onNext(snapshotFor(l.target));
      } catch (err) {
        console.warn("Demo listener error:", err);
      }
    }
  });
}

function onSnapshot(target, onNext, onError) {
  const entry = { target, onNext, onError, active: true };
  listeners.add(entry);
  try {
    onNext(snapshotFor(target));
  } catch (err) {
    console.warn("Demo listener error:", err);
  }
  return () => {
    entry.active = false;
    listeners.delete(entry);
  };
}

// ---------- Writes ----------
function mergeData(existing, encodedPatch) {
  const out = { ...(existing || {}) };
  for (const key of Object.keys(encodedPatch)) {
    const v = encodedPatch[key];
    if (v && typeof v === "object" && Array.isArray(v.__arrayUnion)) {
      const cur = Array.isArray(out[key]) ? [...out[key]] : [];
      for (const item of v.__arrayUnion) {
        if (!cur.some((x) => JSON.stringify(x) === JSON.stringify(item))) cur.push(item);
      }
      out[key] = cur;
    } else if (
      v && typeof v === "object" && !Array.isArray(v) && !("__ts" in v) &&
      out[key] && typeof out[key] === "object" && !Array.isArray(out[key]) && !("__ts" in out[key])
    ) {
      out[key] = mergeData(out[key], v);
    } else {
      out[key] = v;
    }
  }
  return out;
}

async function getDoc(ref) {
  return docSnapshot(ref);
}

async function getDocs(target) {
  return snapshotFor(target);
}

async function setDoc(ref, data, options = {}) {
  const col = writeCol(ref.colPath);
  const encoded = encodeValue(data || {});
  col[ref.id] = options && options.merge ? mergeData(col[ref.id], encoded) : encoded;
  saveDb();
  queueNotify();
  return ref;
}

async function updateDoc(ref, patch) {
  const col = writeCol(ref.colPath);
  const encoded = encodeValue(patch || {});
  col[ref.id] = mergeData(col[ref.id], encoded);
  saveDb();
  queueNotify();
  return ref;
}

async function deleteDoc(ref) {
  const col = writeCol(ref.colPath);
  if (ref.id in col) {
    delete col[ref.id];
    saveDb();
    queueNotify();
  }
  return ref;
}

async function addDoc(colRef, data) {
  const path = colRef.__kind === "collection" ? colRef.colPath : targetColPath(colRef);
  const id = "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const col = writeCol(path);
  col[id] = encodeValue(data || {});
  saveDb();
  queueNotify();
  return { __kind: "doc", colPath: path, id };
}

// ---------- Auth ----------
export function createDemoServices() {
  ensureDb();
  const auth = { currentUser: null, isDemo: true };
  try {
    if (localStorage.getItem(SIGNED_OUT_KEY) !== "1") auth.currentUser = { ...DEMO_USER };
  } catch {}
  const authListeners = new Set();
  const notifyAuth = () => {
    const user = auth.currentUser;
    Promise.resolve().then(() => {
      for (const cb of authListeners) {
        try {
          cb(user);
        } catch (err) {
          console.warn("Demo auth listener error:", err);
        }
      }
    });
  };

  const authApi = {
    GoogleAuthProvider: null,
    getRedirectResult: async () => null,
    onAuthStateChanged: (targetAuth, cb) => {
      authListeners.add(cb);
      Promise.resolve().then(() => cb(targetAuth.currentUser));
      return () => authListeners.delete(cb);
    },
    signOut: async (targetAuth) => {
      targetAuth.currentUser = null;
      try { localStorage.setItem(SIGNED_OUT_KEY, "1"); } catch {}
      notifyAuth();
    },
    demoSignIn: (targetAuth) => {
      targetAuth.currentUser = { ...DEMO_USER };
      try { localStorage.removeItem(SIGNED_OUT_KEY); } catch {}
      notifyAuth();
    },
    resetDemoData,
    exitDemoMode,
  };

  const fsApi = {
    doc,
    collection,
    query,
    where,
    orderBy,
    limit,
    limitToLast,
    getDoc,
    getDocs,
    setDoc,
    updateDoc,
    deleteDoc,
    addDoc,
    onSnapshot,
    serverTimestamp,
    arrayUnion,
    Timestamp: {
      now: () => {
        const ms = Date.now();
        return { seconds: Math.floor(ms / 1000), nanoseconds: 0, toMillis: () => ms, toDate: () => new Date(ms) };
      },
      fromMillis: (ms) => ({ seconds: Math.floor(ms / 1000), nanoseconds: 0, toMillis: () => ms, toDate: () => new Date(ms) }),
    },
  };

  return {
    app: { name: "syncora-demo", isDemo: true },
    auth,
    db: { isDemo: true },
    authApi,
    fsApi,
  };
}
