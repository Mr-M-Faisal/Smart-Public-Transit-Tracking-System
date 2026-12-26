const { test } = require("node:test"),
  assert = require("node:assert/strict");
const {
  baseline,
  tracker,
  geometry,
  project,
  median,
} = require("./estimators.cjs");
const { validate, run, history, replay } = require("./evaluate.cjs"),
  fixture = require("./fixture.cjs");
const cfg = { min: 0.28, cap: 10, fresh: 30, window: 40 };
const g = geometry({
  line: [
    [0, 0],
    [0, 0.01],
  ],
  stops: [0, 1],
});
const f = (s, x = s * 10, v = 10) => ({
  c: s * 1000,
  at: s * 1000,
  p: [0, x / 111195],
  v,
  acc: 5,
});
test("frozen rounding and thresholds", () => {
  assert.deepEqual(baseline(1, [], 30), { seconds: 180, minutes: 3 });
  assert.equal(baseline(1, [0], 0), null);
  assert.equal(baseline(1, [1], 0).minutes, 60);
  assert.equal(baseline(2, [1], 0).minutes, 120);
  assert.equal(baseline(2.01, [1], 0), null);
  assert.equal(baseline(1, [], 30.01), null);
  assert.equal(baseline(0.111, [], 0).minutes, 0.3);
  assert.ok(Math.abs(baseline(0.111, [], 0).seconds - 19.98) < 1e-6);
});
test("five samples including zeros, missing speed retains history", () => {
  const t = tracker(g, 0);
  for (let i = 0; i < 6; i++) t.accept(f(i, 10 * i, i));
  t.accept(f(6, 60, null));
  assert.ok(Math.abs(t.predict(6000, 1, cfg).B0 - (1111.95 - 60) / 3) < 0.01);
});
test("out of order, invalid coordinates, delayed or duplicate capture", () => {
  const t = tracker(g, 0);
  assert(t.accept(f(3)));
  for (const r of [
    f(2),
    f(3),
    { ...f(5), acc: 101 },
    { ...f(5), p: [100, 0] },
    { ...f(5), at: 0 },
  ])
    assert.equal(t.accept(r), false);
  assert.equal(t.predict(34000, 1, cfg).B0, null);
});
test("return, loop and distant jump", () => {
  const loop = geometry({
    line: [
      [0, 0],
      [0, 0.01],
      [0, 0],
    ],
    stops: [0, 1, 2],
  });
  assert(project(loop, [0, 0.002], 0, 10) < 230);
  assert(project(loop, [0, 0.002], 1900, 10) > 1900);
  assert.equal(project(loop, [0, 0.005], 0, 1), null);
  assert.equal(project(g, [0, 0.001], 200, 10), null);
});
test("robust speed, history, age cap and status", () => {
  const t = tracker(g, 0);
  for (let i = 0; i <= 100; i += 10) t.accept(f(i));
  const r = t.predict(115000, 1, cfg, [null, 120]);
  assert.ok(Math.abs(r.noAge - r.P - 10) < 1e-6);
  assert.ok(r.B3 > 12 && r.B3 < 13);
  assert.equal(t.predict(115000, 1, cfg).B3, null);
  t.accept(f(108));
  assert.equal(t.predict(112000, 1, cfg).status, "approaching");
  assert.equal(t.predict(112000, 1, cfg).P, null);
  assert.equal(median([0, 2, 4, 100]), 3);
});
test("stationary congestion with jitter withholds median estimate", () => {
  const t = tracker(g, 0);
  t.accept(f(10, 100));
  t.accept(f(15, 101));
  assert.equal(t.predict(15000, 1, cfg).P, null);
});
test("chronological partition, duplicate trip, crossing boundary and consent checks", () => {
  const a = fixture();
  assert.deepEqual(
    Object.values(validate(a)).map((x) => x.length),
    [3, 4, 9],
  );
  a.kind = "field";
  assert.throws(() => validate(a));
  a.kind = "synthetic";
  a.developmentEnd += 1;
  assert.throws(() => validate(a));
  a.developmentEnd -= 1;
  a.trips[1].id = a.trips[0].id;
  assert.throws(() => validate(a));
});
test("future observations and withheld outcomes do not affect predictions or training", () => {
  const a = fixture(),
    b = run(a),
    t = a.trips.at(-1);
  t.fixes = t.fixes.slice(0, 8);
  t.events.at(-1).arrive -= 500;
  const c = run(a);
  for (const key of ["cfg", "hist", "calibration"])
    assert.deepEqual(b[key], c[key]);
  const early = (x) =>
    x.test.filter((r) => r.id === t.id && r.now < t.start + 31000);
  assert.deepEqual(early(b), early(c));
});
test("equal grids under masks and natural loss", () => {
  const { test, development } = validate(fixture()),
    t = test[0];
  const a = replay(t, cfg, history(development), 0),
    b = replay(t, cfg, history(development), 30);
  assert.deepEqual(
    a.rows.map((r) => r.now),
    b.rows.map((r) => r.now),
  );
  assert(b.rows.some((r, i) => r.age > a.rows[i].age));
  t.fixes = [];
  assert(replay(t, cfg, {}, 0).rows.every((r) => r.P == null && r.B0 == null));
});
test("bounded replay smoke test", () => {
  const t = performance.now();
  for (let i = 0; i < 3; i++) run(fixture());
  assert(performance.now() - t < 20000);
});
