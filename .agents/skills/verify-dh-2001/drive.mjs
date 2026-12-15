import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { preview } from "vite";

const current = {
  temperature_2m: 45.8,
  weather_code: 61,
  cloud_cover: 80,
  wind_speed_10m: 8,
  is_day: 0,
  time: "2026-12-11T22:15",
};

export async function drive(
  feature,
  journey,
  { mobile = false, reduced = false, offline = false } = {},
) {
  const evidence = mkdtempSync(join(tmpdir(), "dh-2001-"));
  console.log("Evidence", evidence);
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  let browser;
  const files = [];
  try {
    const { address, port } = server.httpServer.address();
    assert.equal(address, "127.0.0.1");
    const url = `http://${address}:${port}/`;
    browser = await chromium.launch({
      headless: true,
      ignoreDefaultArgs: ["--enable-unsafe-swiftshader", "--hide-scrollbars"],
      args: ["--enable-gpu", "--disable-software-rasterizer"],
    });
    const cdp = await browser.newBrowserCDPSession();
    const { gpu } = await cdp.send("SystemInfo.getInfo");
    const renderer = gpu.auxAttributes.glRenderer;
    assert.ok(
      renderer && !/swiftshader|llvmpipe|software|warp/i.test(renderer),
      renderer,
    );
    assert.equal(gpu.featureStatus.gpu_compositing, "enabled");
    const page = await browser.newPage({
      viewport: mobile
        ? { width: 390, height: 844 }
        : { width: 1440, height: 900 },
      hasTouch: mobile,
      reducedMotion: reduced ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("https://api.open-meteo.com/**", (route) =>
      offline ? route.abort() : route.fulfill({ json: { current } }),
    );
    const role = (kind, name) =>
      page.getByRole(kind, { name, exact: typeof name === "string" });
    const button = (name) => role("button", name);
    const link = (name) => role("link", name);
    const go = (hash) => page.goto(url + "#" + hash);
    const response = await go("home");
    assert.equal(response.status(), 200);
    assert.equal(
      await response.text(),
      readFileSync("dist/client/index.html", "utf8"),
    );
    await role("region", "Pocket pet").waitFor();
    await button(
      offline ? /Berkeley weather · Offline/ : /Berkeley weather · 46°F/,
    ).waitFor();
    assert.equal(await page.title(), "Derek Hertzell • Software Engineer");
    assert.ok(await button("Feed pet").isEnabled());
    console.log("Doctor passed", url, renderer);
    const record = async (action) => {
      const nav = page.locator('nav[aria-label="Main"] a');
      assert.deepEqual(await nav.allTextContents(), [
        "Home",
        "Projects",
        "About",
        "Résumé",
        "Contact",
      ]);
      assert.equal(await page.locator('a[href="#system"]').count(), 0);
      const prefix = join(
        evidence,
        String(files.length / 2 + 1).padStart(2, "0"),
      );
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.screenshot({ path: prefix + ".png", fullPage: true });
      const snapshot = await page.locator("body").ariaSnapshot();
      writeFileSync(
        prefix + ".txt",
        [feature, action, page.url(), renderer, snapshot].join("\n"),
      );
      files.push(prefix + ".png", prefix + ".txt");
      console.log(action, new URL(page.url()).hash);
    };
    await record("Ready");
    await journey({ page, button, link, role, go, record, evidence });
    assert.ok(files.length > 2, "Record the action and result");
    assert.deepEqual(errors, []);
  } finally {
    try {
      await browser?.close();
    } finally {
      await server.close();
    }
  }
  assert.ok(!server.httpServer.listening && !browser.isConnected());
  for (const file of files) assert.ok(statSync(file).size > 0);
  console.log(
    feature,
    "passed. Browser and preview closed.",
    files.length,
    "artifacts retained.",
  );
}
