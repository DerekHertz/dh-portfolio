import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { chromium } from "playwright";
import {
  acceptsGzip,
  budgetFailures,
  headersFor,
  networkFindings,
  parseHeaders,
  parseOptions,
  readOnly,
  requestAction,
} from "./prod-headers.mjs";

const root = "dist/client";
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".xml": "application/xml",
  ".txt": "text/plain",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf",
};
const compress = promisify(gzip);

export async function previewServer() {
  const rules = parseHeaders(await readFile("public/_headers", "utf8"));
  return createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      if (
        !readOnly(req.method) ||
        path.includes("\\") ||
        path.includes(":") ||
        path.split("/").includes("..")
      )
        return res.writeHead(400).end();
      let file = path === "/" || path === "/work/" ? path + "index.html" : path;
      let body;
      try {
        body = await readFile(join(root, file));
      } catch (error) {
        if (!["ENOENT", "EISDIR", "ENOTDIR"].includes(error.code)) throw error;
        if (
          extname(path) ||
          /^\/(art|assets|resume|work)(\/|$)/.test(path) ||
          !req.headers.accept?.includes("text/html")
        )
          return res.writeHead(404).end();
        file = "/index.html";
        body = await readFile(join(root, file));
      }
      const headers = {
        "content-type": types[extname(file)] ?? "application/octet-stream",
        ...headersFor(rules, path),
      };
      if (
        /^(text\/|application\/(json|xml)|image\/svg)/.test(
          headers["content-type"],
        )
      ) {
        headers.vary = "Accept-Encoding";
        if (acceptsGzip(req.headers["accept-encoding"])) {
          body = await compress(body);
          headers["content-encoding"] = "gzip";
        }
      }
      res
        .writeHead(200, { ...headers, "content-length": body.length })
        .end(body);
    } catch {
      res.writeHead(500).end();
    }
  });
}

async function protectOrigin(cdp, origin) {
  // Browser-level Fetch covers existing pages and new targets created by Lighthouse.
  cdp.on("Fetch.requestPaused", ({ requestId, request }) => {
    switch (requestAction(new URL(request.url), request.method)) {
      case "continue":
        return cdp.send("Fetch.continueRequest", { requestId });
      case "ack":
        return cdp.send("Fetch.fulfillRequest", {
          requestId,
          responseCode: 204,
        });
      case "block":
        return cdp.send("Fetch.failRequest", {
          requestId,
          errorReason: "BlockedByClient",
        });
    }
  });
  await cdp.send("Fetch.enable", {
    patterns: [{ urlPattern: origin + "/*" }],
  });
}

export async function withChromium(run, readOnlyOrigin) {
  const lock = process.env.DH_GPU_LOCK;
  if (lock) await (await open(lock, "wx")).close();
  try {
    const profile = await mkdtemp(join(tmpdir(), "dh-chrome-"));
    let context;
    try {
      context = await chromium.launchPersistentContext(profile, {
        executablePath: chromium.executablePath(),
        ignoreDefaultArgs: ["--enable-unsafe-swiftshader"],
        args: [
          "--enable-gpu",
          "--disable-software-rasterizer",
          "--remote-debugging-port=0",
          ...(process.platform === "win32"
            ? ["--disable-dawn-features=use_dxc"]
            : []),
        ],
      });
      const port = Number(
        (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split(
          "\n",
        )[0],
      );
      if (!port) throw new Error("No Chromium debugging port");
      const cdp = await context.browser().newBrowserCDPSession();
      const { gpu } = await cdp.send("SystemInfo.getInfo");
      const renderer = gpu.auxAttributes.glRenderer;
      if (
        !renderer ||
        /swiftshader|llvmpipe|software|basic render/i.test(renderer)
      )
        throw new Error("Hardware GPU required");
      console.log(renderer);
      try {
        if (readOnlyOrigin) await protectOrigin(cdp, readOnlyOrigin);
        return await run(context.browser(), port);
      } finally {
        await cdp.detach();
      }
    } finally {
      await context?.close();
      await rm(profile, { recursive: true, force: true, maxRetries: 5 });
    }
  } finally {
    if (lock) await rm(lock);
  }
}

export async function outputDir(path) {
  if (!path) return mkdtemp(join(tmpdir(), "dh-proof-"));
  await mkdir(path, { recursive: true });
  return resolve(path);
}

async function audit(url, device, port, report) {
  // Use npm's npx entry point on Windows so no shell parses URLs or paths.
  const windows = process.platform === "win32";
  const npmBin = process.env.npm_execpath
    ? dirname(process.env.npm_execpath)
    : join(dirname(process.execPath), "node_modules/npm/bin");
  const npx = windows ? [join(npmBin, "npx-cli.js")] : [];
  const child = spawn(
    windows ? process.execPath : "npx",
    [
      ...npx,
      "--yes",
      "lighthouse@13.9.1",
      url,
      "--quiet",
      "--output=json",
      "--output-path=" + report,
      "--port=" + port,
      "--blocked-url-patterns=*open-meteo.com*",
      ...(device === "desktop" ? ["--preset=desktop"] : []),
    ],
    { stdio: "inherit", windowsHide: true },
  );
  const [code] = await once(child, "close");
  if (code !== 0) throw new Error("Lighthouse failed for " + url);
  const { audits, categories, runtimeError, finalDisplayedUrl } = JSON.parse(
    await readFile(report, "utf8"),
  );
  if (runtimeError || new URL(finalDisplayedUrl).hash !== new URL(url).hash)
    throw new Error("Lighthouse navigation failed for " + url);
  const score = (name) => Math.round(categories[name].score * 100);
  const origin = new URL(url).origin;
  const { errors, pending } = networkFindings(
    audits["network-requests"].details.items,
    origin,
  );
  if (audits["errors-in-console"].score !== 1)
    errors.push("console or page error");
  return {
    performance: score("performance"),
    accessibility: score("accessibility"),
    bestPractices: score("best-practices"),
    seo: score("seo"),
    cls: audits["cumulative-layout-shift"].numericValue,
    errors,
    pending,
  };
}

export async function lighthouse(origin, port, out) {
  const profiles = {};
  for (const route of ["home", "projects"]) {
    for (const device of ["desktop", "mobile"]) {
      const name = route + "-" + device;
      console.log("Measuring " + name);
      profiles[name] = await audit(
        origin + (route === "home" ? "/" : "/#projects"),
        device,
        port,
        join(out, name + ".json"),
      );
    }
  }
  const table =
    [
      "| Profile | Performance | Accessibility | Best practices | SEO | CLS | Errors | Pending at trace end |",
      "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
      ...Object.entries(profiles).map(
        ([name, m]) =>
          `| ${name} | ${m.performance} | ${m.accessibility} | ${m.bestPractices} | ${m.seo} | ${m.cls.toFixed(4)} | ${m.errors.length} | ${m.pending.length} |`,
      ),
    ].join("\n") + "\n";
  console.log(table);
  await writeFile(join(out, "table.md"), table);
  return profiles;
}

export async function finish(out, summary) {
  await writeFile(
    join(out, "summary.json"),
    JSON.stringify(summary, null, 2) + "\n",
  );
  console.log("Reports in " + out);
  if (summary.failures.length) {
    console.error(summary.failures.join("\n"));
    process.exitCode = 1;
  }
}

async function main() {
  const options = parseOptions("perf", process.argv.slice(2));
  const out = await outputDir(options.out);
  const entries = await readdir(join(root, "assets"));
  async function bytes(ext) {
    const files = entries.filter(
      (name) => name.startsWith("index-") && extname(name) === "." + ext,
    );
    if (files.length !== 1) throw new Error("Expected one index-*." + ext);
    return (await stat(join(root, "assets", files[0]))).size;
  }
  const bundle = { js: await bytes("js"), css: await bytes("css") };
  console.log("Raw entry bytes", bundle);
  const server = await previewServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const origin = "http://127.0.0.1:" + server.address().port;
    const profiles = await withChromium((_, port) =>
      lighthouse(origin, port, out),
    );
    const failures = Object.entries(profiles).flatMap(([name, m]) =>
      [
        ...budgetFailures({ ...m, ...bundle }, options.budgets),
        ...m.errors,
      ].map((issue) => name + ": " + issue),
    );
    await finish(out, { bundle, budgets: options.budgets, profiles, failures });
  } finally {
    await new Promise((done) => server.close(done));
  }
}

if (import.meta.main) await main();
