const key = "safar-pilot-v1";
let session = null,
  db,
  backlog = 0;
if (typeof window !== "undefined") {
  try {
    session = JSON.parse(sessionStorage.getItem(key));
  } catch {}
  window.addEventListener("online", () => log("online"));
  window.addEventListener("offline", () => log("offline"));
  document.addEventListener("visibilitychange", () => log("visibility"));
  window.addEventListener("pagehide", () => log("pagehide"));
  window.addEventListener("pageshow", () => log("pageshow"));
}
export const current = () => session;
function fail() {
  try {
    sessionStorage.setItem(key + "-loss", "yes");
  } catch {}
}
export const loss = () => sessionStorage.getItem(key + "-loss");
function open() {
  return (db ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(key, 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("events", { autoIncrement: true });
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  }));
}
export async function records() {
  const conn = await open();
  return new Promise((resolve, reject) => {
    const req = conn.transaction("events").objectStore("events").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export function log(type, extra = {}) {
  try {
    if (!session || session.done) return;
    const at = Date.now();
    if (at - session.created > 6 * 3600000 || backlog >= 256) {
      fail();
      return;
    }
    const uid = crypto.randomUUID();
    const row = {
      ...session,
      uid,
      type,
      at,
      online: navigator.onLine,
      visibility: document.visibilityState,
      ...extra,
    };
    backlog++;
    open()
      .then((conn) => {
        const tx = conn.transaction("events", "readwrite");
        const store = tx.objectStore("events");
        const count = store.count();
        count.onsuccess = () => {
          if (count.result >= 30000) {
            fail();
            return;
          }
          store.add(row);
        };
        tx.onabort = () => {
          backlog--;
          fail();
        };
        tx.oncomplete = () => backlog--;
      })
      .catch(() => {
        backlog--;
        fail();
      });
    return uid;
  } catch {
    fail();
  }
}
export function gps(coords, c) {
  try {
    if (session?.role === "driver")
      return log("fix", {
        c,
        p: [coords.latitude, coords.longitude],
        acc: coords.accuracy,
        v: coords.speed ?? null,
        heading: coords.heading ?? null,
      });
  } catch {
    fail();
  }
}
export function status(ref, result, receipt = null) {
  if (ref)
    log("upload", {
      ref,
      result,
      receipt: Number.isFinite(receipt) ? receipt : null,
    });
}
export async function begin(meta) {
  if (session || (await records()).length)
    throw Error("Export and clear the previous trip first");
  session = {
    ...meta,
    created: Date.now(),
    ua: navigator.userAgent,
    os: navigator.userAgentData?.platform || navigator.platform,
  };
  sessionStorage.setItem(key, JSON.stringify(session));
  log("start");
}
export function finish() {
  log("end");
  session.done = true;
  sessionStorage.setItem(key, JSON.stringify(session));
}
export async function clearTrip() {
  if (backlog) throw Error("Wait for local writes");
  const conn = await open();
  await new Promise((resolve, reject) => {
    const tx = conn.transaction("events", "readwrite");
    tx.objectStore("events").clear();
    tx.oncomplete = resolve;
    tx.onabort = reject;
  });
  sessionStorage.removeItem(key);
  sessionStorage.removeItem(key + "-loss");
  session = null;
}
export async function encrypted(pass, format) {
  if (pass.length < 16 || backlog)
    throw Error("Use 16+ characters and wait for writes");
  const rows = (await records()).map((r, i) => ({
    ...r,
    seq: i + 1,
    loss: !!loss(),
  }));
  if (!rows.length) throw Error("No records");
  const keys = Array.from(new Set(rows.flatMap(Object.keys)));
  function cell(v) {
    let s = typeof v === "object" ? JSON.stringify(v) : String(v ?? "");
    if (typeof v === "string" && /^[\s=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  }
  const content =
    format === "json"
      ? JSON.stringify(rows)
      : [
          keys.join(","),
          ...rows.map((r) => keys.map((k) => cell(r[k])).join(",")),
        ].join("\r\n");
  const bytes = (s) => new TextEncoder().encode(s);
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const raw = await crypto.subtle.importKey(
    "raw",
    bytes(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const aes = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    raw,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"],
  );
  return new Blob([
    salt,
    iv,
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, bytes(content)),
  ]);
}
