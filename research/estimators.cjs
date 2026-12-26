const { haversineDistanceKm: h } = require("./frozen/geo");
const { estimateEtaMinutes } = require("./frozen/eta");
const assert = require("node:assert/strict");
const dist = (a, b) => 1000 * h(...a, ...b);
const point = (p) =>
  Array.isArray(p) &&
  p.length === 2 &&
  p.every(Number.isFinite) &&
  Math.abs(p[0]) <= 90 &&
  Math.abs(p[1]) <= 180;
const median = (a) => {
  const b = a.slice().sort((x, y) => x - y);
  return b.length
    ? (b[Math.floor(b.length / 2)] + b[Math.floor((b.length - 1) / 2)]) / 2
    : null;
};
function geometry({ line, stops }) {
  assert(line.length >= 2 && line.every(point));
  const arc = [0],
    segments = [];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i],
      length = dist(a, b);
    assert(length > 0);
    const scale = Math.cos((a[0] * Math.PI) / 180),
      x = (b[1] - a[1]) * scale,
      y = b[0] - a[0];
    segments.push({ a, b, x, y, scale, length, s: arc.at(-1) });
    arc.push(arc.at(-1) + length);
  }
  assert(
    stops.length >= 2 &&
      stops[0] === 0 &&
      stops.at(-1) === line.length - 1 &&
      stops.every((n, i) => Number.isInteger(n) && (!i || n > stops[i - 1])),
  );
  return { segments, targets: stops.map((n) => ({ s: arc[n], p: line[n] })) };
}
function project(g, p, last, dt) {
  let best = null;
  // Anchor at the origin. Reject ambiguous reacquisition after long interruptions.
  const lo = last - 8,
    hi = last + Math.min(1200, 40 * dt + 8);
  for (const { a, b, x, y, scale, length, s } of g.segments) {
    if (s > hi || s + length < lo) continue;
    const f = Math.max(
      0,
      Math.min(
        1,
        ((p[1] - a[1]) * scale * x + (p[0] - a[0]) * y) / (x * x + y * y),
      ),
    );
    const u = s + length * f;
    if (u < lo || u > hi) continue;
    const d = dist(p, [a[0] + f * y, a[1] + f * (b[1] - a[1])]);
    if (d > 60) continue;
    const score = d + 0.04 * Math.abs(u - last);
    if (!best || score < best.score) best = { s: Math.max(last, u), score };
  }
  return best?.s ?? null;
}
function baseline(km, speeds, age) {
  if (age < 0 || age > 30) return null;
  const minutes = estimateEtaMinutes(km, speeds);
  if (minutes == null) return null;
  const ok = speeds.filter((v) => Number.isFinite(v) && v >= 0 && v <= 144);
  return {
    minutes,
    seconds:
      (km / (ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : 20)) *
      3600,
  };
}
function tracker(g, start) {
  let fix,
    last = null,
    speeds = [],
    samples = [],
    selected = 0;
  const reached = new Set();
  function accept(f) {
    if (
      f.c < start ||
      (fix && f.c <= fix.c) ||
      !point(f.p) ||
      !Number.isFinite(f.c) ||
      !Number.isFinite(f.at) ||
      f.at < f.c ||
      !Number.isFinite(f.acc) ||
      f.acc < 0 ||
      f.acc > 100
    )
      return false;
    if (Number.isFinite(f.v) && f.v >= 0 && f.v <= 40)
      speeds = [...speeds, f.v * 3.6].slice(-5);
    const dt = (f.c - (last?.c ?? start)) / 1000;
    const s = project(g, f.p, last?.s ?? 0, dt);
    fix = { ...f, s };
    if (f.at - f.c <= 30000 && dist(g.targets[selected].p, f.p) <= 50) {
      reached.add(selected);
      selected = Math.min(selected + 1, g.targets.length - 1);
    }
    if (s != null) {
      if (last && dt > 0 && dt <= 60) {
        const ds = s - last.s;
        const nearStop = g.targets.some(
          (t) => Math.abs(t.s - s) <= 15 && Math.abs(t.s - last.s) <= 15,
        );
        if (ds <= 40 * dt && !(nearStop && ds <= 3))
          samples.push({ from: last.c, v: ds <= 3 ? 0 : ds / dt });
      }
      last = fix;
      samples = samples.filter((x) => x.from >= f.c - 120000);
    }
    return true;
  }
  function predict(t, k, cfg, history) {
    const age = fix ? (t - fix.c) / 1000 : null;
    const row = {
      age,
      accuracy: fix?.acc ?? null,
      selected,
      B0: null,
      B1: null,
      B2: null,
      B3: null,
      P: null,
      noAge: null,
      noMedian: null,
      status: "withheld",
      roundedMinutes: null,
    };
    if (!fix || fix.at > t || age < 0) return row;
    const target = g.targets[k],
      km = h(...fix.p, ...target.p);
    const b = baseline(km, speeds, age);
    row.B0 = b?.seconds ?? null;
    row.roundedMinutes = b?.minutes ?? null;
    if (fix.s == null) return row;
    const d = target.s - fix.s;
    const v = median(
      samples
        .filter((x) => x.from >= fix.c - cfg.window * 1000)
        .map((x) => x.v),
    );
    if (d > 0 && age <= 30) {
      row.B1 = baseline(d / 1000, speeds, age)?.seconds ?? null;
      if (v >= 1 / 3.6 && d / v <= 7200) row.B2 = d / v;
      const len = target.s - g.targets[k - 1].s;
      if (history?.[k] && d <= len) row.B3 = (history[k] * d) / len;
    }
    function proposed(speed, cap, primary = false) {
      if (age > cfg.fresh || speed == null || speed < cfg.min) return null;
      const remaining = Math.max(0, d - speed * Math.min(age, cap));
      if (!remaining) {
        if (primary && Math.abs(d) <= 50 && km <= 0.05)
          row.status = "approaching";
        return null;
      }
      if (primary) row.status = "eta";
      return remaining / speed;
    }
    row.P = proposed(v, cfg.cap, true);
    row.noAge = proposed(v, 0);
    row.noMedian = proposed(
      speeds.length
        ? speeds.reduce((a, b) => a + b, 0) / speeds.length / 3.6
        : 20 / 3.6,
      cfg.cap,
    );
    return row;
  }
  return { accept, predict, reached };
}
module.exports = { geometry, project, tracker, baseline, median, point };
