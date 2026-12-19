/* Real Chromium: V2 -> V2.1 service-worker upgrade, offline, touch layouts, JSON files. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http"),
  cp = require("node:child_process"),
  assert = require("node:assert/strict");
const dir = path.resolve(__dirname, ".."),
  baseline = process.env.V2_REF || "b1aa62a1c664466838e3cb112087ad6f49c60e27";
const gitDir = process.env.V2_GIT_DIR || path.join(dir, ".git");
let release = 1;
const baselineFiles = new Map(
  cp
    .execFileSync(
      "git",
      [`--git-dir=${gitDir}`, "ls-tree", "-r", "--name-only", baseline],
      { encoding: "utf8" },
    )
    .trim()
    .split("\n")
    .map((f) => [
      f,
      cp.execFileSync("git", [
        `--git-dir=${gitDir}`,
        "show",
        `${baseline}:${f}`,
      ]),
    ]),
);
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};
const server = http.createServer((req, res) => {
  const name =
    decodeURIComponent(req.url.split("?")[0]).replace(
      /^\/Mathe-Abenteuer-Fino\//,
      "",
    ) || "index.html";
  if (name.includes("..") || name.startsWith("/")) {
    res.writeHead(404).end();
    return;
  }
  const file = path.join(dir, name),
    data =
      release === 1
        ? baselineFiles.get(name)
        : fs.existsSync(file) && fs.statSync(file).isFile()
          ? fs.readFileSync(file)
          : null;
  if (!data) {
    res.writeHead(404).end();
    return;
  }
  res
    .writeHead(200, {
      "Content-Type": types[path.extname(name)] || "application/octet-stream",
      "Cache-Control": "no-store",
    })
    .end(data);
});
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}/Mathe-Abenteuer-Fino/`;
  const browser = await chromium.launch({
      headless: true,
      ...(process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : {}),
    }),
    context = await browser.newContext({
      viewport: { width: 768, height: 1024 },
      hasTouch: true,
      isMobile: true,
      acceptDownloads: true,
    }),
    page = await context.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(8000);
  await page.goto(url);
  await page
    .locator("#offline")
    .getByText(/Bereit/)
    .waitFor();
  await page.reload();
  await page.click("[data-action=continue]");
  await page.click("[data-action=map]");
  const saved = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("funkelpfad-v2")));
  const old = await saved();
  assert(old.session.question);
  release = 2;
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration()).update();
  });
  await page.click("#update-app");
  await page.waitForSelector("[data-station]");
  assert.deepEqual(await saved(), old);
  assert.deepEqual(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("funkelpfad-v2-backup-before-2.1")),
    ),
    old,
  );
  await context.setOffline(true);
  await page.reload();
  if (process.env.SCREENSHOT_DIR)
    await page.screenshot({ path: process.env.SCREENSHOT_DIR + "/doors.png" });
  const open = async (i) => page.click('[data-station="' + i + '"]');
  const submit = async (s) => {
    if (s.unit === "yes")
      return page.click('[value="' + (s.answer ? "Ja" : "Nein") + '"]');
    await page.fill(
      "#amount",
      s.unit === "€"
        ? (s.answer / 100).toFixed(2).replace(".", ",")
        : String(s.answer),
    );
    await page.click("#booth-form button");
  };
  const Market = require("../market.js");
  for (const i of [2, 0, 1]) {
    await open(i);
    if (i === 2) {
      await page.evaluate(() => {
        window.spoken = [];
        Object.defineProperty(window, "speechSynthesis", {
          value: {
            cancel() {},
            getVoices: () => [
              { lang: "de-DE", localService: false },
              { lang: "de-DE", localService: true },
            ],
            speak: (line) => window.spoken.push(line.voice.localService),
          },
        });
        window.SpeechSynthesisUtterance = class {};
      });
      await page.click("#speech");
      assert.deepEqual(await page.evaluate(() => window.spoken), [true]);
      await page.click("#speech");
      await page.fill("#amount", "0");
      await page.click("#booth-form button");
      assert.equal((await saved()).market.lanes[i].wrong, 1);
    }
    for (let n = 0; n < (i === 2 ? 5 : 4); n++) {
      const lane = (await saved()).market.lanes[i],
        q = Market.question(i, lane);
      assert.equal(await page.textContent(".booth .story,.booth .sum"), q.text);
      for (const [j, s] of q.steps.entries()) {
        await page.setViewportSize({ width: n % 2 ? 375 : 768, height: 850 });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await submit(s);
        if (!n && !j && i === 2) {
          await page.reload();
          await open(i);
          assert.equal((await saved()).market.lanes[i].step, 1);
        }
      }
      await page.waitForSelector("#more");
      assert.equal((await saved()).market.lanes[i].done, n + 1);
      if (process.env.SCREENSHOT_DIR && i === 2 && n === 1)
        await page.screenshot({
          path: process.env.SCREENSHOT_DIR + "/result.png",
          fullPage: true,
        });
      await page.click("#more");
    }
    await page.click("[data-nav=market]");
  }
  const end = await saved();
  assert.deepEqual(end.session, old.session);
  assert.equal(end.points, old.points + 130);
  assert.deepEqual(require("../core.js").exportSave(end).state, end);
  assert.deepEqual(errors, []);
  await browser.close();
  server.close();
  console.log(
    "PASS: 2.0 to 2.1, offline, three stations, all stories, phone/tablet, local speech selection, resume and export",
  );
})().catch((e) => {
  console.error(e);
  server.close();
  process.exit(1);
});
