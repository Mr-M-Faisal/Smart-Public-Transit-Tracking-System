import {
  current,
  records,
  begin,
  finish,
  log,
  encrypted,
  clearTrip,
  loss,
} from "./logger.js";
const el = (id) => document.getElementById(id);
let watch;
async function show() {
  const s = current(),
    rows = await records();
  el("setup").hidden = !!s || !!rows.length;
  el("record").hidden = !s || s.done;
  el("events").hidden = s?.role !== "observer";
  el("state").textContent = [
    s?.id,
    s?.role,
    rows.length + " records",
    rows.at(-1)?.type,
    loss() ? "LOSS DETECTED" : "",
  ].join(" ");
  el("help").textContent =
    s?.role === "driver"
      ? "Open the driver dashboard in this same tab. Return here after tracking stops."
      : "Keep this page open.";
  if (s?.role === "reference" && !s.done && watch == null)
    watch = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) =>
        log("reference", {
          p: [coords.latitude, coords.longitude],
          acc: coords.accuracy,
          c: timestamp,
        }),
      (e) => log("gps_error", { code: e.code }),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
}
document.addEventListener("click", async (e) => {
  if (e.target.tagName !== "BUTTON") return;
  el("note").textContent = "";
  const id = e.target.id;
  try {
    if (id === "start") {
      const meta = Object.fromEntries(
        ["id", "route", "direction", "device", "role"].map((k) => [
          k,
          el(k).value,
        ]),
      );
      if (
        !el("ok").checked ||
        !["id", "route", "direction"].every((k) =>
          /^[a-zA-Z0-9_-]{1,48}$/.test(meta[k]),
        ) ||
        !Number.isFinite(el("offset").valueAsNumber)
      )
        throw Error("Verify approval, codes and clock correction");
      await begin({ ...meta, offset: el("offset").valueAsNumber });
    } else if (id === "end") {
      if (watch != null) navigator.geolocation.clearWatch(watch);
      finish();
    } else if (id === "clear") {
      if (confirm("Erase this local trip? Verify an exported copy first.")) {
        await clearTrip();
        location.reload();
      }
    } else if (id === "json" || id === "csv") {
      const blob = await encrypted(el("secret").value, id);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download =
        (current()?.id || "recovered") +
        "-" +
        (current()?.role || "trip") +
        "." +
        id +
        ".enc";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } else {
      const stop = el("stop").valueAsNumber,
        type = e.target.textContent.toLowerCase();
      if (!Number.isInteger(stop) || stop < 1) throw Error("Invalid stop");
      log(type, { stop });
      if (["departure", "pass"].includes(type)) el("stop").stepUp();
    }
    setTimeout(show, 150);
  } catch (err) {
    el("note").textContent = err.message;
  }
});
show().catch(
  () => (el("note").textContent = "Storage unavailable. Do not collect."),
);
