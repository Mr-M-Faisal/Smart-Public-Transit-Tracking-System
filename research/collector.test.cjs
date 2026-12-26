const { chromium } = require("playwright-core"),
  fs = require("fs"),
  assert = require("node:assert/strict"),
  http = require("http");
const { decrypt, combine } = require("./import.cjs");
const server = http.createServer((req, res) => {
  if (!["/logger.js", "/study.js", "/study.html"].includes(req.url))
    return res.writeHead(404).end();
  res.setHeader(
    "Content-Type",
    req.url.endsWith("js") ? "text/javascript" : "text/html",
  );
  res.end(fs.readFileSync("pilot/public" + req.url));
});
(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--disable-background-networking"],
  });
  try {
    const pass = crypto.randomUUID();
    const records = {};
    for (const role of ["driver", "observer"]) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
      });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      page.on("pageerror", (err) => console.log(err.message));
      await page.goto(
        "http://127.0.0.1:" + server.address().port + "/study.html",
      );
      await page.selectOption("#role", role);
      for (const [id, value] of Object.entries({
        route: "R",
        id: "T",
        direction: "out",
        offset: "0",
      }))
        await page.fill("#" + id, value);
      await page.check("#ok");
      await page.click("#start");
      await page.waitForSelector("#end");
      if (role === "driver") {
        await context.setOffline(true);
        await page.evaluate(async () => {
          const l = await import("./logger.js");
          l.status(
            l.gps({ latitude: 31, longitude: 73, accuracy: 4 }, Date.now()),
            "offline",
          );
        });
        await context.setOffline(false);
        await page.evaluate(async () => {
          const l = await import("./logger.js");
          l.status(
            l.gps({ latitude: 31, longitude: 73, accuracy: 4 }, Date.now()),
            "accepted",
          );
        });
      } else {
        for (const text of ["Arrival", "Departure", "Pass", "Traffic"])
          await page.getByText(text, { exact: true }).click();
      }
      await page.click("#end");
      await page.waitForTimeout(300);
      await page.reload();
      await page.fill("#secret", pass);
      for (const fmt of ["json", "csv"]) {
        const [download] = await Promise.all([
          page.waitForEvent("download"),
          page.click("#" + fmt),
        ]);
        const path = await download.path();
        assert.throws(() => decrypt(path, pass + "x"));
        const b = decrypt(path, pass).toString();
        if (fmt === "json") records[role] = JSON.parse(b);
        else assert.match(b, /seq,loss/);
      }
      await context.close();
    }
    assert(
      records.driver.some((r) => r.type === "offline") &&
        records.driver.some((r) => r.type === "online"),
    );
    const t = combine(records.driver, records.observer);
    assert.equal(t.fixes.length, 1);
    assert.equal(t.events.length, 3);
    console.log(
      "PASS mobile collector, offline/reconnect, persisted reload, encrypted JSON+CSV, invalid key rejection, observer merge",
    );
  } finally {
    await browser.close();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
