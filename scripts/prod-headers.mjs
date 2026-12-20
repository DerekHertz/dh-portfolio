import { parseArgs } from "node:util";

export function parseHeaders(source) {
  const rules = [];
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("/")) {
      rules.push({ pattern: line, headers: {} });
    } else {
      const colon = line.indexOf(":");
      if (!rules.length || colon < 1) throw new Error("Invalid _headers rule");
      rules.at(-1).headers[line.slice(0, colon).trim().toLowerCase()] = line
        .slice(colon + 1)
        .trim();
    }
  }
  return rules;
}

export function headersFor(rules, path) {
  const result = {};
  for (const { pattern, headers } of rules) {
    if (
      pattern.endsWith("*")
        ? path.startsWith(pattern.slice(0, -1))
        : path === pattern
    )
      Object.assign(result, headers);
  }
  return result;
}

export function acceptsGzip(value = "") {
  const weights = new Map();
  for (const item of value.toLowerCase().split(",")) {
    const [encoding, q = "1"] = item.trim().split(/\s*;\s*q\s*=\s*/);
    weights.set(encoding, Number(q));
  }
  return (weights.get("gzip") ?? weights.get("*") ?? 0) > 0;
}

export function networkFindings(items, origin) {
  const errors = [],
    pending = [];
  for (const item of items) {
    const url = new URL(item.url);
    if (url.origin !== origin) continue;
    // A late preload can outlive the trace. Chromium also uses -1 for a completed failure.
    if (item.statusCode >= 400 || (item.finished && item.statusCode <= 0))
      errors.push(item.statusCode + " " + url.pathname);
    else if (!item.finished) pending.push(url.pathname);
  }
  return { errors, pending };
}

const limits = {
  performance: ["min-performance", 90],
  accessibility: ["min-accessibility", 100],
  bestPractices: ["min-best-practices", 100],
  seo: ["min-seo", 100],
  cls: ["max-cls", 0.02],
  js: ["max-js-bytes", 320000],
  css: ["max-css-bytes", 45000],
};

export function budgetFailures(metrics, budgets = {}) {
  const failures = [];
  for (const [name, [flag, threshold]] of Object.entries(limits)) {
    const value = metrics[name];
    const limit = budgets[name] ?? threshold;
    const min = flag.startsWith("min");
    if (!Number.isFinite(value) || (min ? value < limit : value > limit))
      failures.push(
        `${name} ${value} (expected ${min ? ">=" : "<="} ${limit})`,
      );
  }
  return failures;
}

export const readOnly = (method) => method === "GET" || method === "HEAD";
export function requestAction(url, method) {
  if (readOnly(method)) return "continue";
  // Acknowledge Cloudflare analytics locally without sending a beacon.
  if (method === "POST" && url.pathname === "/cdn-cgi/rum") return "ack";
  return "block";
}
export const local = (origin) =>
  ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname);

export function parseOptions(mode, args) {
  const string = { type: "string" },
    boolean = { type: "boolean" };
  const flags =
    mode === "prod"
      ? {
          url: string,
          lighthouse: boolean,
          "skip-api": boolean,
          "expect-turnstile": boolean,
        }
      : Object.fromEntries(
          Object.values(limits).map(([flag]) => [flag, string]),
        );
  const { values } = parseArgs({ args, options: { out: string, ...flags } });
  if (mode === "prod") {
    const url = new URL(values.url ?? "https://derekhertzell.dev");
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.href !== url.origin + "/"
    )
      throw new Error(
        "Expected an HTTP(S) origin without credentials, path, query or fragment",
      );
    return {
      out: values.out,
      origin: url.origin,
      lighthouse: values.lighthouse,
      skipApi: values["skip-api"],
      expectTurnstile: values["expect-turnstile"] || !local(url.origin),
    };
  }
  const budgets = {};
  for (const [name, [flag, threshold]] of Object.entries(limits)) {
    const value = Number(values[flag] ?? threshold);
    if (
      !Number.isFinite(value) ||
      value < 0 ||
      values[flag]?.trim() === "" ||
      (flag.startsWith("min") && value > 100)
    )
      throw new Error("Invalid --" + flag);
    budgets[name] = value;
  }
  return { out: values.out, budgets };
}
