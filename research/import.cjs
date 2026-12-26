const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  crypto = require("node:crypto");
function decrypt(path, pass) {
  const b = fs.readFileSync(path);
  const key = crypto.pbkdf2Sync(pass, b.subarray(0, 16), 600000, 32, "sha256");
  const d = crypto.createDecipheriv("aes-256-gcm", key, b.subarray(16, 28));
  d.setAuthTag(b.subarray(-16));
  return Buffer.concat([d.update(b.subarray(28, -16)), d.final()]);
}
function combine(driver, observer) {
  const { id, route, direction, device } = driver[0];
  for (const [rows, role] of [
    [driver, "driver"],
    [observer, "observer"],
  ]) {
    assert(rows[0].type === "start" && rows.at(-1).type === "end");
    assert(
      rows.every(
        (r, i) =>
          r.seq === i + 1 &&
          !r.loss &&
          r.role === role &&
          r.id === id &&
          r.route === route &&
          r.direction === direction &&
          Number.isFinite(r.offset) &&
          Number.isFinite(r.at) &&
          (!i || r.at >= rows[i - 1].at),
      ),
    );
  }
  const time = (r) => r.at + r.offset;
  const start = time(observer[0]),
    end = time(observer.at(-1)),
    events = [{ depart: start }];
  const fixes = [],
    transitions = [],
    refs = new Map();
  for (const r of driver) {
    const at = time(r);
    transitions.push({
      at,
      state: !r.online
        ? "offline"
        : r.visibility === "hidden"
          ? "hidden"
          : "visible",
    });
    if (r.type === "fix") {
      assert(!refs.has(r.uid));
      refs.set(r.uid, r);
    }
    if (r.type === "upload" && r.result === "accepted") {
      const f = refs.get(r.ref);
      assert(
        f &&
          f.online &&
          Number.isFinite(f.c) &&
          f.c <= f.at &&
          f.at - f.c <= 30000,
      );
      fixes.push({ at, c: f.c + f.offset, p: f.p, v: f.v, acc: f.acc });
      refs.delete(r.ref);
    }
  }
  for (const r of observer) {
    const at = time(r);
    if (["arrival", "pass"].includes(r.type)) {
      assert.equal(r.stop, events.length);
      events.push({
        arrive: at,
        depart: r.type === "pass" ? at : null,
        pass: r.type === "pass",
      });
    } else if (r.type === "departure") {
      assert(r.stop === events.length - 1 && events.at(-1).depart === null);
      events.at(-1).depart = at;
    }
  }
  return {
    id,
    route,
    direction,
    device,
    trackingStart: Math.min(start, time(driver[0])),
    start,
    end,
    events,
    fixes,
    transitions,
  };
}
if (require.main === module) {
  const pass = process.env.SAFAR_EXPORT_KEY;
  assert(pass?.length >= 16);
  const [src, dest] = process.argv.slice(2);
  if (src.endsWith(".enc"))
    fs.writeFileSync(dest, decrypt(src, pass), { flag: "wx" });
  else {
    const { pairs, ...data } = JSON.parse(fs.readFileSync(src));
    assert(
      data.kind === "field" && data.approved === true && data.consent === true,
    );
    data.trips = pairs.map((pair) =>
      combine(...pair.map((p) => JSON.parse(decrypt(p, pass)))),
    );
    fs.writeFileSync(dest, JSON.stringify(data), { flag: "wx" });
  }
}
module.exports = { combine, decrypt };
