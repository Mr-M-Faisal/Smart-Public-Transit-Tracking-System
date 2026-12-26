const fs = require("node:fs");
function fixture() {
  const line = [
    [31, 73],
    [31.005, 73],
    [31.005, 73.006],
  ];
  const d = {
    id: "SIM_ONLY",
    kind: "synthetic",
    routes: { "R/out": { line, stops: [0, 1, 2] } },
    developmentEnd: 4000000,
    calibrationEnd: 8000000,
    trips: [],
  };
  for (let i = 1; i <= 16; i++) {
    const start = i * 1000000,
      leg = 90 + (i % 5) * 5,
      end = start + (2 * leg + 10) * 1000;
    const t = {
      id: "sim" + i,
      route: "R",
      direction: "out",
      start,
      end,
      events: [
        { depart: start },
        { arrive: start + leg * 1000, depart: start + (leg + 10) * 1000 },
        { arrive: end },
      ],
      fixes: [],
    };
    for (let s = 0; s <= leg * 2 + 10; s += 4) {
      const c = start + s * 1000;
      t.fixes.push({
        c,
        at: c + 500 + (i % 3) * 700,
        p: [
          31 + 0.005 * Math.min(1, s / leg),
          73 + 0.006 * Math.max(0, (s - leg - 10) / leg),
        ],
        v: s % 12 ? 5 : null,
        acc: 12,
      });
    }
    d.trips.push(t);
  }
  return d;
}
if (require.main === module)
  fs.writeFileSync(process.argv[2], JSON.stringify(fixture()), { flag: "wx" });
module.exports = fixture;
