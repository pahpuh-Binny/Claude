// Data layer. Everything works on one phone from localStorage; once sharing is
// turned on, the same calls read and write a private Firestore database that
// keeps both phones in step (and queues changes while offline).
const COLLS = ["progress", "todos", "notes", "strokes", "channels", "messages"];
const MESSAGE_LIMIT = 500;

const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
export const newId = (bytes = 10) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");

export const data = Object.fromEntries([...COLLS, "members"].map((c) => [c, {}]));
export let me = read("cgem.me", null);
export let shop = null;
export let cloud = read("cgem.cloud", null); // {config, shopId, migrated}
export let status = cloud ? "syncing" : "local"; // local | syncing | synced | offline | signin | removed | error

const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const emit = (what) => listeners.forEach((fn) => fn(what));
const setStatus = (s) => { if (s !== status) { status = s; emit("status"); } };

if (!cloud?.migrated) Object.assign(data, read("cgem.data", {}));
const saveLocal = () => write("cgem.data", Object.fromEntries(COLLS.map((c) => [c, data[c]])));

export function setMe(fields) {
  me = { uid: me?.uid || "phone-" + newId(6), ...me, ...fields };
  write("cgem.me", me);
  if (live) {
    const { uid, name, title } = me;
    fb.setDoc(ref("members", uid), { name, title }, { merge: true }).catch(fail);
  }
  emit("members");
}

export const people = () =>
  live ? Object.values(data.members).sort((a, b) => (a.joined || 0) - (b.joined || 0)) : me ? [me] : [];
export const person = (uid) => (uid === me?.uid ? me : data.members[uid]);

/* ---------- reading and writing ---------- */
let fb, app, auth, db, live = false, stops = [];
const ref = (coll, id) => fb.doc(db, "shops", cloud.shopId, coll, id);

export function put(coll, id, fields) {
  if (live) {
    fb.setDoc(ref(coll, id), fields, { merge: true }).catch(fail);
  } else {
    data[coll][id] = { ...data[coll][id], ...fields, id };
    saveLocal();
    emit(coll);
  }
}

export function del(coll, id) {
  const old = data[coll][id];
  if (live) {
    fb.deleteDoc(ref(coll, id)).catch(fail);
  } else {
    delete data[coll][id];
    saveLocal();
    emit(coll);
  }
  return () => { const { id: _, ...fields } = old; put(coll, id, fields); };
}

function fail(err) {
  console.error(err);
  if (err?.code === "permission-denied") setStatus("removed");
  else setStatus("error");
}

/* ---------- sharing ---------- */
export function parseConfig(text) {
  const pick = (key) => text.match(new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`))?.[1];
  const config = { apiKey: pick("apiKey"), authDomain: pick("authDomain"), projectId: pick("projectId"), appId: pick("appId") };
  return config.apiKey && config.projectId && config.appId ? config : null;
}

const b64 = (s) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export function inviteCode() {
  const { apiKey, authDomain, projectId, appId } = cloud.config;
  return "CGEM1." + b64(JSON.stringify([apiKey, authDomain || "", projectId, appId, cloud.shopId]));
}
export function parseInvite(text) {
  try {
    const raw = text.replace(/\s+/g, " ").match(/CGEM1\.([\w-]+)/)[1];
    const [apiKey, authDomain, projectId, appId, shopId] = JSON.parse(atob(raw.replace(/-/g, "+").replace(/_/g, "/")));
    if (![apiKey, projectId, appId, shopId].every((v) => typeof v === "string" && v)) return null;
    return { config: { apiKey, authDomain, projectId, appId }, shopId };
  } catch { return null; }
}

async function open(config) {
  fb ||= await import("./vendor/firebase.js");
  if (app) await close();
  app = fb.initializeApp(config);
  auth = fb.initializeAuth(app, { persistence: fb.indexedDBLocalPersistence });
  db = fb.initializeFirestore(app, { localCache: fb.persistentLocalCache() });
  // Used only by the automated test, which runs against a local Firebase emulator.
  if (window.CGEM_EMULATOR) {
    fb.connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    fb.connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
}

async function close() {
  stops.forEach((stop) => stop());
  stops = [];
  live = false;
  await fb.terminate(db).catch(() => {});
  await fb.deleteApp(app).catch(() => {});
  app = null;
}

async function signIn(email, password) {
  try {
    return (await fb.createUserWithEmailAndPassword(auth, email, password)).user;
  } catch (err) {
    if (err.code !== "auth/email-already-in-use") throw err;
    return (await fb.signInWithEmailAndPassword(auth, email, password)).user;
  }
}

/** Turn sharing on. With a shopId we join that team; without one we start (or return to) our own. */
export async function connect({ config, shopId }, email, password) {
  try {
    await open(config);
    const user = await signIn(email, password);
    const account = fb.doc(db, "users", user.uid);
    if (!shopId) shopId = (await fb.getDoc(account)).data()?.shopId;
    if (!shopId) {
      shopId = newId(20);
      await fb.setDoc(fb.doc(db, "shops", shopId), { owner: user.uid, open: true, created: Date.now() });
    }
    const mine = fb.doc(db, "shops", shopId, "members", user.uid);
    // Refused by the database if the team is locked and we aren't already on it.
    await fb.setDoc(mine, { name: me.name, title: me.title, email, uid: user.uid }, { merge: true });
    const joined = (await fb.getDoc(mine)).data()?.joined;
    if (!joined) await fb.setDoc(mine, { joined: Date.now() }, { merge: true });
    await fb.setDoc(account, { shopId });
    cloud = { config, shopId, email, migrated: false };
    await migrate(user.uid);
    listen();
  } catch (err) {
    if (app && !live) { cloud = null; await close(); }
    throw err;
  }
}

/** Copy what was saved on this phone into the shared database, without overwriting anything there. */
async function migrate(uid) {
  const from = me.uid;
  for (const coll of COLLS) {
    const there = new Set((await fb.getDocsFromServer(fb.collection(db, "shops", cloud.shopId, coll))).docs.map((d) => d.id));
    const missing = Object.entries(data[coll]).filter(([id]) => !there.has(id));
    await Promise.all(missing.map(([id, { id: _, ...fields }]) => {
      for (const key of ["by", "who", "doneBy"]) if (fields[key] === from) fields[key] = uid;
      return fb.setDoc(ref(coll, id), fields);
    }));
  }
  me = { ...me, uid };
  write("cgem.me", me);
  cloud.migrated = true;
  write("cgem.cloud", cloud);
  localStorage.removeItem("cgem.data");
}

function listen() {
  live = true;
  const flags = {};
  const refresh = () => {
    if (status === "removed") return;
    const all = Object.values(flags);
    if (!navigator.onLine) setStatus("offline");
    else setStatus(all.length < COLLS.length + 1 || all.some((f) => f) ? "syncing" : "synced");
  };
  window.addEventListener("online", refresh);
  window.addEventListener("offline", refresh);
  stops.push(() => { window.removeEventListener("online", refresh); window.removeEventListener("offline", refresh); });

  for (const coll of [...COLLS, "members"]) {
    let q = fb.collection(db, "shops", cloud.shopId, coll);
    if (coll === "messages") q = fb.query(q, fb.orderBy("at", "desc"), fb.limit(MESSAGE_LIMIT));
    stops.push(fb.onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
      flags[coll] = snap.metadata.fromCache || snap.metadata.hasPendingWrites;
      const first = !flags["seen-" + coll];
      Object.defineProperty(flags, "seen-" + coll, { value: true, configurable: true });
      if (first || snap.docChanges().length) {
        data[coll] = Object.fromEntries(snap.docs.map((d) => [d.id, { ...d.data(), id: d.id }]));
        emit(coll);
      }
      refresh();
    }, fail));
  }
  stops.push(fb.onSnapshot(fb.doc(db, "shops", cloud.shopId), (snap) => { shop = snap.data() || null; emit("members"); }, fail));
  refresh();
}

/** Called once at launch. */
export async function start() {
  if (!cloud) return;
  try {
    await open(cloud.config);
    await auth.authStateReady();
    if (!auth.currentUser) return setStatus("signin");
    if (!cloud.migrated) await migrate(auth.currentUser.uid);
    listen();
  } catch (err) { fail(err); }
}

export const setOpen = (open) => fb.setDoc(fb.doc(db, "shops", cloud.shopId), { open }, { merge: true }).catch(fail);
export const removeMember = (uid) => fb.deleteDoc(ref("members", uid)).catch(fail);
export const isOwner = () => !!shop && shop.owner === me?.uid;

export async function resetPassword(config, email) {
  await open(config);
  await fb.sendPasswordResetEmail(auth, email);
}

/** Leave sharing on this phone. The shared data stays in the database. */
export async function disconnect() {
  if (live && navigator.onLine && status !== "removed") {
    await Promise.race([fb.waitForPendingWrites(db).catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  }
  if (app) {
    const oldDb = db;
    await fb.signOut(auth).catch(() => {});
    await close();
    await fb.clearIndexedDbPersistence(oldDb).catch(() => {});
  }
  localStorage.removeItem("cgem.cloud");
  localStorage.removeItem("cgem.data");
  location.reload();
}

export function explain(err) {
  const known = {
    "auth/invalid-email": "That email address doesn't look right.",
    "auth/weak-password": "Use a password with at least 6 characters.",
    "auth/missing-password": "Enter a password.",
    "auth/wrong-password": "That email already has an account, and the password doesn't match it.",
    "auth/invalid-credential": "That email already has an account, and the password doesn't match it.",
    "auth/network-request-failed": "No internet connection. Check it and try again.",
    "auth/too-many-requests": "Too many tries. Wait a few minutes and try again.",
    "auth/operation-not-allowed": "Email sign-in is off. In Firebase, open Authentication → Sign-in method and turn on Email/Password.",
    "auth/configuration-not-found": "Email sign-in isn't set up. In Firebase, open Authentication, tap Get started, and turn on Email/Password.",
    "permission-denied": "The database refused. If you're setting up, publish the rules from step 3. If you're joining, ask your partner to open the team to new people.",
    unavailable: "Can't reach the database. Check your internet, and that you created the Firestore database in step 3.",
    "not-found": "The Firestore database doesn't exist yet. Create it in step 3.",
  };
  if (/api-key-not-valid|invalid-api-key/.test(err?.code)) return "Firebase didn't accept that code. Copy the firebaseConfig block again.";
  return known[err?.code] || `Something went wrong (${err?.code || err?.message || "unknown"}). Try again.`;
}
