const { chromium } = require("playwright-core"),
  { spawn } = require("child_process");
const assert = require("node:assert/strict");
process.chdir(__dirname);
const server = spawn(
  process.execPath,
  [
    "../../frontend/node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    "34579",
  ],
  { cwd: "pilot", stdio: "inherit" },
);
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    await new Promise((r) => setTimeout(r, 2500));
    for (const [role, path] of [
      ["commuter", "/routes"],
      ["driver", "/driver/dashboard"],
      ["admin", "/admin/dashboard"],
      ["commuter", "/booking"],
      ["commuter", "/live-map"],
    ]) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
      });
      const errors = [];
      await page.context().grantPermissions(["geolocation"]);
      await page
        .context()
        .setGeolocation({ latitude: 31, longitude: 73, accuracy: 6 });
      let uploads = 0;
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript(() =>
        localStorage.setItem(
          "smart-transit-access-token",
          "synthetic-placeholder",
        ),
      );
      await page.route("**/*", (r) => {
        const url = new URL(r.request().url());
        if (url.hostname === "127.0.0.1" && url.port === "34579")
          return r.continue();
        if (url.port !== "5000") return r.abort();
        if (r.request().method() === "PATCH") uploads++;
        return r.fulfill({
          headers: {
            "Access-Control-Allow-Origin": "http://127.0.0.1:34579",
            "Access-Control-Allow-Headers": "*",
            "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
          },
          json: url.pathname.includes("auth/")
            ? {
                role,
                _id: "test",
                name: "Test",
                assignedBus: "b1",
                activeShift: { _id: "s1", status: "active" },
              }
            : url.pathname.match(/buses\/b1(\/location)?$/)
              ? {
                  _id: "b1",
                  busNumber: "Mock",
                  status: "active",
                  availableSeats: 5,
                  totalSeats: 10,
                }
              : url.pathname.includes("dashboard")
                ? { sections: {} }
                : [],
        });
      });
      if (role === "driver") {
        await page.goto("http://127.0.0.1:34579/study.html");
        await page.evaluate(async () => {
          await (
            await import("/logger.js")
          ).begin({
            id: "sim",
            route: "R",
            direction: "out",
            role: "driver",
            offset: 0,
          });
        });
      }
      const res = await page.goto("http://127.0.0.1:34579" + path);
      await page.waitForTimeout(1300);
      assert.equal(res.status(), 200);
      assert.deepEqual(errors, []);
      console.log("Rendered", path);
      if (role === "driver") {
        await page.goto("http://127.0.0.1:34579/study.html");
        assert(uploads > 0);
        const events = await page.evaluate(async () =>
          (await (await import("/logger.js")).records()).map(
            (r) => r.result || r.type,
          ),
        );
        assert(
          events.includes("fix") &&
            events.includes("sending") &&
            events.includes("accepted"),
        );
        console.log("Mocked location acknowledged");
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().finally(() => server.kill());
