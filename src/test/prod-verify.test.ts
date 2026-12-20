import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Browser } from "playwright";
import { expect, it, onTestFinished } from "vitest";
// @ts-expect-error Node verification scripts have no TypeScript declarations.
import * as helpers from "../../scripts/prod-headers.mjs";
// @ts-expect-error Node verification scripts have no TypeScript declarations.
import { browserChecks, verifyHttp } from "../../scripts/verify-prod.mjs";
// @ts-expect-error Node verification scripts have no TypeScript declarations.
import { withChromium } from "../../scripts/verify-perf.mjs";

const {
  parseHeaders,
  headersFor,
  acceptsGzip,
  budgetFailures,
  parseOptions,
  readOnly,
} = helpers;

it("combines matching header rules in order and keeps exact paths exact", () => {
  const rules = parseHeaders(
    "# comment\n/*\n  X-Test: a:b\n/art/*\n  Cache-Control: public\n/art/a.webp\n  Cache-Control: private",
  );
  expect(headersFor(rules, "/art/a.webp")).toEqual({
    "x-test": "a:b",
    "cache-control": "private",
  });
  expect(headersFor(rules, "/art/a.webp2")["cache-control"]).toBe("public");
  expect(headersFor(rules, "/artist/x")).toEqual({ "x-test": "a:b" });
});
it("honors explicit gzip weights over wildcards", () => {
  expect(acceptsGzip("br, GZip;q=0.5")).toBe(true);
  expect(acceptsGzip("gzip;q=0, *;q=1")).toBe(false);
  expect(acceptsGzip("*")).toBe(true);
  expect(acceptsGzip("br")).toBe(false);
});
it("checks each release budget at its boundary and rejects missing metrics", () => {
  const metrics = {
    performance: 90,
    accessibility: 100,
    bestPractices: 100,
    seo: 100,
    cls: 0.02,
    js: 320000,
    css: 45000,
  };
  expect(budgetFailures(metrics)).toEqual([]);
  for (const [metric, value] of Object.entries({
    performance: 89,
    accessibility: 99,
    bestPractices: 99,
    seo: 99,
    cls: 0.021,
    js: 320001,
    css: 45001,
  })) {
    expect(budgetFailures({ ...metrics, [metric]: value })).toHaveLength(1);
    expect(budgetFailures({ ...metrics, [metric]: undefined })).toHaveLength(1);
  }
  const options = parseOptions("perf", ["--min-performance", "88"]);
  expect(
    budgetFailures({ ...metrics, performance: 88 }, options.budgets),
  ).toEqual([]);
});
it("distinguishes a request still in flight at trace end from a failed request", () => {
  const origin = "https://example.org";
  const url = origin + "/art/slider.webp";
  const items = [
    { url, statusCode: -1, finished: false },
    { url: origin + "/failed", statusCode: -1, finished: true },
    { url: origin + "/missing", statusCode: 404, finished: false },
    { url: "https://other.example/blocked", statusCode: -1, finished: true },
  ];
  expect(helpers.networkFindings(items, origin)).toEqual({
    pending: ["/art/slider.webp"],
    errors: ["-1 /failed", "404 /missing"],
  });
});

it("accepts only HTTP origins and read-only checks", () => {
  expect(
    parseOptions("prod", ["--url", "http://localhost:8000/", "--skip-api"])
      .origin,
  ).toBe("http://localhost:8000");
  for (const args of [
    ["--post"],
    ["--delete"],
    ["--url", "file:///tmp"],
    ["--url", "https://user@localhost"],
    ["--url", "https://example.org/?test"],
    ["--insecure"],
  ])
    expect(() => parseOptions("prod", args)).toThrow();
  for (const value of ["NaN", "-1", "101"])
    expect(() => parseOptions("perf", ["--min-performance", value])).toThrow();
  expect(readOnly("GET")).toBe(true);
  for (const method of ["POST", "DELETE", "PATCH", "PUT"])
    expect(readOnly(method)).toBe(false);
});

const attempts = `<script>
  const send = (method, path = "/api/visitors") =>
    fetch(path, {method}).then(r => r.status, () => "blocked");
  window.results = Promise.all([
    send("POST"), send("DELETE"), send("HEAD"), send("POST", "/cdn-cgi/rum")
  ]);
</script>`;

async function mockDeployment() {
  const requests: string[] = [];
  let immutable = true;
  const server = createServer((req, res) => {
    const path = req.url!;
    requests.push(req.method + " " + path);
    if (path === "/")
      return res
        .writeHead(200, { "content-type": "text/html" })
        .end(
          attempts +
            '<script src="/assets/index-a1.js"></script><link href="/assets/index-b2.css"><img src="/art/test.webp">',
        );
    if (path === "/work/")
      return res.writeHead(200, { "content-type": "text/html" }).end("Work");
    if (path === "/robots.txt")
      return res
        .writeHead(200, { "content-type": "text/html" })
        .end(
          "Content-Signal: search=yes\nSitemap: /sitemap.xml\n" +
            attempts +
            '<script>fetch("/script-ran")</script>',
        );
    if (path === "/sitemap.xml") return res.end("<urlset/>");
    if (path === "/api/visitors")
      return res
        .writeHead(200, { "content-type": "application/json" })
        .end("{}");
    if (path === "/resume/derek-hertzell.pdf")
      return res
        .writeHead(200, {
          "content-type": "application/pdf",
          "content-disposition": "inline",
          "x-content-type-options": "nosniff",
          "cache-control": "max-age=0, must-revalidate",
        })
        .end();
    if (path === "/art/test.webp")
      return res.writeHead(200, { "cache-control": "max-age=604800" }).end();
    if (path.startsWith("/assets/index-"))
      return res
        .writeHead(200, {
          "cache-control":
            "max-age=31536000" + (immutable ? ", immutable" : ""),
        })
        .end();
    res.writeHead(404).end();
  });
  server.listen(0, "127.0.0.1");
  onTestFinished(async () => {
    server.close();
    await once(server, "close");
  });
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  return {
    origin,
    requests,
    expireAssets: () => {
      immutable = false;
    },
  };
}

it("checks a mock deployment, catches stale assets and skips the optional API", async () => {
  const { origin, requests, expireAssets } = await mockDeployment();
  const get = async (path: string) => {
    const r = await fetch(origin + path, { redirect: "error" });
    return {
      status: r.status,
      headers: Object.fromEntries(r.headers),
      body: await r.text(),
    };
  };
  await verifyHttp(get, { origin });
  expect(requests).toContain("GET /api/visitors");
  expect(requests).toContain("GET /assets/nonexistent-smoke-check.js");
  expect(requests).toHaveLength(10);
  requests.length = 0;
  await verifyHttp(get, { origin, skipApi: true });
  expect(requests).not.toContain("GET /api/visitors");
  expireAssets();
  await expect(verifyHttp(get, { origin })).rejects.toThrow(/immutable/);
});

it("checks all headers without running HTML served as robots.txt", async () => {
  const { origin, requests } = await mockDeployment();
  const checks = await withChromium((browser: Browser) =>
    browserChecks(browser, { origin }),
  );
  expect(checks).toHaveLength(10);
  expect(requests).toContain("GET /api/visitors");
  expect(requests.filter((r) => !/^(GET|HEAD) /.test(r))).toEqual([]);
  expect(requests).not.toContain("GET /script-ran");
}, 30000);

it("blocks writes from independent Lighthouse targets while allowing reads", async () => {
  const { origin, requests } = await mockDeployment();
  const results = await withChromium(async (browser: Browser) => {
    const pages = [browser.contexts()[0].pages()[0], await browser.newPage()];
    return Promise.all(
      pages.map(async (page) => {
        await page.goto(origin + "/#projects");
        return page.evaluate("window.results");
      }),
    );
  }, origin);
  expect(requests.filter((r) => !/^(GET|HEAD) /.test(r))).toEqual([]);
  expect(requests).toContain("HEAD /api/visitors");
  expect(results).toEqual([
    ["blocked", "blocked", 200, 204],
    ["blocked", "blocked", 200, 204],
  ]);
}, 30000);
