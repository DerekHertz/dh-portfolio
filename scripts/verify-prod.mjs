import assert from "node:assert/strict";
import { local, parseOptions, requestAction } from "./prod-headers.mjs";
import { finish, lighthouse, outputDir, withChromium } from "./verify-perf.mjs";

export async function verifyHttp(get, { origin, skipApi }) {
  const checks = [];
  async function check(path, { status = 200, type, cache = [] } = {}) {
    const response = await get(path);
    const { headers } = response;
    assert.equal(
      response.status,
      status,
      `${path} expected ${status}, received ${response.status}`,
    );
    if (type)
      assert.equal(
        headers["content-type"]?.split(";")[0].trim(),
        type,
        path + " expected " + type,
      );
    const directives = headers["cache-control"]?.toLowerCase().split(/\s*,\s*/);
    for (const directive of cache)
      assert(directives?.includes(directive), path + " missing " + directive);
    checks.push({ path, status });
    return response;
  }
  const { body } = await check("/", { type: "text/html" });
  await check("/work/", { type: "text/html" });
  const robots = await check("/robots.txt");
  assert.match(robots.body, /^Sitemap:/im);
  assert.match(robots.body, /^Content-Signal:/im);
  await check("/sitemap.xml");
  const pdf = await check("/resume/derek-hertzell.pdf", {
    type: "application/pdf",
    cache: ["max-age=0", "must-revalidate"],
  });
  assert.match(pdf.headers["content-disposition"] ?? "", /^inline(?:;|$)/i);
  assert.equal(pdf.headers["x-content-type-options"], "nosniff");
  function asset(pattern) {
    const path = body.match(pattern)?.[1];
    assert(path, "Missing asset " + pattern);
    return path;
  }
  for (const path of [
    asset(/(?:src|href)=["'](\/assets\/index-[\w-]+\.js)["']/),
    asset(/href=["'](\/assets\/index-[\w-]+\.css)["']/),
  ]) {
    const { headers } = await check(path, {
      cache: ["max-age=31536000", "immutable"],
    });
    if (origin.startsWith("https:") && !local(origin))
      assert.match(
        headers["content-encoding"] ?? "",
        /^(gzip|br|zstd|deflate)$/i,
        path + " expected compression",
      );
  }
  await check(asset(/["'](\/art\/[\w/-]+\.webp)["']/), {
    cache: ["max-age=604800"],
  });
  if (!skipApi) {
    const api = await check("/api/visitors", { type: "application/json" });
    try {
      JSON.parse(api.body);
    } catch {
      throw new Error("/api/visitors returned invalid JSON");
    }
  }
  await check("/assets/nonexistent-smoke-check.js", { status: 404 });
  return checks;
}

function guardRequests(page, { origin, skipApi, expectTurnstile }) {
  return page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname === "api.open-meteo.com")
      return route.fulfill({ json: {} });
    if (url.origin === origin) {
      const action = requestAction(url, request.method());
      if (action === "ack") return route.fulfill({ status: 204 });
      if (action === "block") return route.abort();
      if (skipApi && url.pathname === "/api/visitors")
        return route.fulfill({
          json: { live: !!expectTurnstile, entries: [] },
        });
    }
    return route.continue();
  });
}

export async function browserChecks(browser, options) {
  const page = await browser.newPage({
    ignoreHTTPSErrors: false,
    javaScriptEnabled: false,
    serviceWorkers: "block",
  });
  try {
    await guardRequests(page, options);
    await page.goto(options.origin + "/robots.txt");
    assert.equal(new URL(page.url()).origin, options.origin);
    return await verifyHttp(
      (path) =>
        page.evaluate(async (path) => {
          const response = await fetch(path, {
            redirect: "error",
            cache: "no-store",
            signal: AbortSignal.timeout(15000),
          });
          const body = ["/", "/robots.txt", "/api/visitors"].includes(path)
            ? await response.text()
            : "";
          return {
            status: response.status,
            headers: Object.fromEntries(response.headers),
            body,
          };
        }, path),
      options,
    );
  } finally {
    await page.close();
  }
}

async function journey(browser, options, mobile) {
  const { origin, expectTurnstile } = options;
  const viewport = mobile
    ? { width: 390, height: 844 }
    : { width: 1440, height: 900 };
  const page = await browser.newPage({
    viewport,
    isMobile: mobile,
    hasTouch: mobile,
    ignoreHTTPSErrors: false,
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  const sameOrigin = (url) => new URL(url).origin === origin;
  page.on("pageerror", (error) => errors.push("page error: " + error.name));
  page.on("console", (msg) => {
    if (msg.type() === "error")
      errors.push("console.error at " + msg.location().url.split("?")[0]);
  });
  page.on("requestfailed", (req) => {
    if (sameOrigin(req.url()))
      errors.push(new URL(req.url()).pathname + " " + req.failure().errorText);
  });
  page.on("response", (res) => {
    if (sameOrigin(res.url()) && res.status() >= 400)
      errors.push(new URL(res.url()).pathname + " " + res.status());
  });
  const visible = (selector) => page.locator(selector).waitFor();
  const button = (name) => page.getByRole("button", { name, exact: true });
  const visit = (name) =>
    page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name, exact: true })
      .click();
  const dialog = page.getByRole("dialog");
  async function close() {
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
  }
  try {
    await guardRequests(page, options);
    await page.goto(origin + "/");
    await visible('.optical-light canvas[data-ready="true"]');
    await visible(".signature img");
    await visible('.device img[src="/art/pocket-shell.webp"]');
    await visit("Projects");
    await visible('.deck[data-gpu="ready"] canvas[data-side="front"]');
    await button("Flip card").click();
    await visible('.deck canvas[data-side="back"]:not([data-moving])');
    const spec = page
      .getByRole("region", { name: / details$/ })
      .getByRole("button", { name: "Hardware Spec Sheet" });
    await spec.click();
    await dialog.getByRole("tabpanel", { name: "90-Second Spec" }).waitFor();
    await close();
    await page.waitForFunction(
      (el) => document.activeElement === el,
      await spec.elementHandle(),
    );
    await visit("About");
    await visible(".roll-camera .camera-frame .capture img:first-child");
    await button("Sign the log").click();
    await dialog.waitFor();
    if (expectTurnstile)
      await dialog.locator(".log-verification").waitFor({ state: "attached" });
    await close();
    await visit("Resume");
    const [pdf] = await Promise.all([
      page.waitForResponse(origin + "/resume/derek-hertzell.pdf"),
      button("See full resume").click(),
    ]);
    await pdf.finished();
    await visible(
      '.resume-pdf-actions a[download][href="/resume/derek-hertzell.pdf"]',
    );
    await visible('iframe[src^="/resume/derek-hertzell.pdf"]');
    await close();
    await visit("Contact");
    for (const open of [false, true]) {
      await page.locator(".slide-toggle").click();
      await visible(`.phone[data-open="${open}"]`);
      await page.locator(".phone").evaluate(async (phone) => {
        await Promise.all(
          phone
            .getAnimations({ subtree: true })
            .filter((animation) => animation instanceof CSSTransition)
            .map((animation) => animation.finished),
        );
      });
    }
    await page.goto(origin + "/work/");
    await visible("h1");
    await page.locator("main article").first().waitFor();
  } catch (error) {
    errors.push(error.message);
  } finally {
    await page.close();
  }
  return errors;
}

async function main() {
  const options = parseOptions("prod", process.argv.slice(2));
  const out = await outputDir(options.out);
  const summary = { origin: options.origin, journeys: {}, failures: [] };
  await withChromium(async (browser, port) => {
    try {
      summary.http = await browserChecks(browser, options);
      console.log(summary.http.length + " HTTP checks passed");
    } catch (error) {
      summary.failures.push("HTTP: " + error.message);
    }
    for (const name of ["desktop", "mobile"]) {
      const errors = await journey(browser, options, name === "mobile");
      summary.journeys[name] = errors;
      console.log(name + " journey: " + errors.length + " errors");
      summary.failures.push(...errors.map((message) => name + ": " + message));
    }
    if (options.lighthouse)
      summary.profiles = await lighthouse(options.origin, port, out);
  }, options.origin);
  await finish(out, summary);
}

if (import.meta.main) await main();
