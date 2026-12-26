const { geometry, tracker, median, point } = require("./estimators.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const methods = ["B0", "B1", "B2", "B3", "P"];
const gaps = [0, 10, 20, 30];
const valid = (x) => typeof x === "string" && /^[A-Za-z0-9_-]{1,48}$/.test(x);
function validate(data) {
  assert(["field", "synthetic"].includes(data.kind) && valid(data.id));
  if (data.kind === "field")
    assert(data.approved === true && data.consent === true);
  const seen = new Set();
  let end;
  const groups = { development: [], calibration: [], test: [] };
  for (const t of data.trips.slice().sort((a, b) => a.start - b.start)) {
    assert(
      valid(t.id) && valid(t.route) && valid(t.direction) && !seen.has(t.id),
    );
    seen.add(t.id);
    assert(
      Number.isFinite(t.start) && Number.isFinite(t.end) && t.end > t.start,
    );
    end = t.end;
    assert(
      Number.isFinite(data.developmentEnd) &&
        Number.isFinite(data.calibrationEnd) &&
        data.developmentEnd < data.calibrationEnd,
    );
    const g = geometry(data.routes[t.route + "/" + t.direction]);
    assert(
      t.events.length === g.targets.length && t.events[0].depart === t.start,
    );
    let prev = t.start;
    for (const [i, e] of t.events.entries()) {
      if (!i) continue;
      assert(Number.isFinite(e.arrive) && e.arrive > prev && e.arrive <= end);
      if (i < t.events.length - 1)
        assert(
          Number.isFinite(e.depart) && e.depart >= e.arrive && e.depart < end,
        );
      prev = e.depart;
    }
    for (const f of t.fixes)
      assert(
        point(f.p) &&
          [f.c, f.at, f.acc].every(Number.isFinite) &&
          f.at >= f.c &&
          f.acc >= 0 &&
          f.acc <= 100,
      );
    const group =
      end <= data.developmentEnd
        ? "development"
        : t.start >= data.developmentEnd && end <= data.calibrationEnd
          ? "calibration"
          : t.start >= data.calibrationEnd
            ? "test"
            : null;
    assert(group, "Trip crosses split");
    groups[group].push({ ...t, g, key: t.route + "/" + t.direction });
  }
  assert(
    groups.development.length >= 2 &&
      groups.calibration.length &&
      groups.test.length,
  );
  return groups;
}
function periodKey(t) {
  const hour = new Date(t.start + 5 * 3600000).getUTCHours();
  return t.key + "@" + (hour < 12 ? "am" : "pm");
}
function history(trips) {
  const pool = {};
  for (const t of trips) {
    const list = (pool[t.key] ??= []);
    const period = (pool[periodKey(t)] ??= []);
    for (let k = 1; k < t.events.length; k++) {
      const duration = (t.events[k].arrive - t.events[k - 1].depart) / 1000;
      (list[k] ??= []).push(duration);
      (period[k] ??= []).push(duration);
    }
  }
  return Object.fromEntries(
    Object.entries(pool).map(([key, list]) => [
      key,
      list.map((a) => (key.includes("@") && a.length < 10 ? null : median(a))),
    ]),
  );
}
function replay(t, cfg, hist, gap) {
  const track = tracker(t.g, t.trackingStart ?? t.start);
  const fixes = t.fixes
    .filter(
      (f) =>
        !gap ||
        (f.at - t.start) % 60000 < 30000 ||
        (f.at - t.start) % 60000 >= 30000 + gap * 1000,
    )
    .sort((a, b) => a.at - b.at);
  const rows = [];
  let j = 0,
    k = 1,
    i = 0,
    state = "unknown";
  const transitions = (t.transitions || []).slice().sort((a, b) => a.at - b.at);
  for (let now = t.start; now < t.end; now += 5000) {
    while (j < fixes.length && fixes[j].at <= now) track.accept(fixes[j++]);
    while (i < transitions.length && transitions[i].at <= now)
      state = transitions[i++].state;
    while (k < t.events.length && now >= t.events[k].arrive) k++;
    if (k === t.events.length || now < t.events[k - 1].depart) continue;
    const pred = track.predict(
      now,
      k,
      cfg,
      hist[periodKey(t)]?.[k] ? hist[periodKey(t)] : hist[t.key],
    );
    rows.push({
      ...pred,
      id: t.id,
      route: t.key,
      device: t.device || "unknown",
      state,
      gap,
      now,
      k,
      y: (t.events[k].arrive - now) / 1000,
    });
  }
  while (j < fixes.length && fixes[j].at <= t.end) track.accept(fixes[j++]);
  return {
    rows,
    missed: t.events.flatMap((_, n) => (n && !track.reached.has(n) ? [n] : [])),
  };
}
function tune(dev) {
  const scores = [];
  for (const window of [20, 40, 60])
    for (const fresh of [20, 30])
      for (const min of [1 / 3.6, 1])
        for (const cap of [0, 10, 20]) {
          const cfg = { window, fresh, min, cap };
          const loss = dev.map((t) => {
            const { rows } = replay(t, cfg, {}, 0);
            return (
              rows.reduce(
                (s, r) => s + (r.P == null ? 120 : Math.abs(r.P - r.y)),
                0,
              ) / rows.length
            );
          });
          scores.push({
            cfg,
            loss: loss.reduce((x, y) => x + y) / loss.length,
          });
        }
  return scores.sort((a, b) => a.loss - b.loss)[0];
}
function run(data) {
  const { development, calibration, test } = validate(data);
  const { cfg, loss } = tune(development),
    hist = history(development);
  const result = {
    kind: data.kind,
    id: data.id,
    cfg,
    loss,
    hist,
    development: development.map((t) => t.id),
    calibration: [],
    test: [],
    stops: [],
  };
  for (const [split, trips] of Object.entries({ calibration, test }))
    for (const t of trips)
      for (const gap of gaps) {
        const { rows, missed } = replay(t, cfg, hist, gap);
        result[split].push(...rows);
        if (split === "test")
          result.stops.push({
            id: t.id,
            gap,
            missed,
            total: t.events.length - 1,
          });
      }
  return result;
}
if (require.main === module) {
  const data = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  fs.writeFileSync(process.argv[3], JSON.stringify(run(data)), { flag: "wx" });
}
module.exports = { run, replay, validate, history, methods };
