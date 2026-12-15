import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";
import worker from "../worker/index.js";

test("serves existing static assets without a fallback", async () => {
  const calls = [];
  const response = await worker.fetch(new Request("https://example.test/assets/app.js"), {
    ASSETS: {
      fetch: async (request) => {
        calls.push(new URL(request.url).pathname);
        return new Response("asset", { status: 200 });
      },
    },
  });

  assert.equal(response.status, 200);
  assert.deepEqual(calls, ["/assets/app.js"]);
});

test("serves the built Work Index directly without the app shell", async () => {
  const html = await readFile(new URL("../dist/client/work/index.html", import.meta.url), "utf8");
  assert.match(html, /<title>Derek Hertzell • Work Index<\/title>/);
  assert.doesNotMatch(html, /<script/i);
  const calls = [];
  const response = await worker.fetch(
    new Request("https://example.test/work/", { headers: { accept: "text/html" } }),
    {
      ASSETS: {
        fetch: async (request) => {
          calls.push(new URL(request.url).pathname);
          return new Response(html, { headers: { "Content-Type": "text/html" } });
        },
      },
    },
  );
  assert.equal(response.status, 200);
  assert.deepEqual(calls, ["/work/"]);
  assert.equal(await response.text(), html);
});

test("falls back to index.html for an unknown app route", async () => {
  const calls = [];
  const response = await worker.fetch(
    new Request("https://example.test/flow/step-two?source=share", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async (request) => {
          const url = new URL(request.url);
          calls.push(url.pathname + url.search);
          return new Response(url.pathname === "/index.html" ? "app" : "missing", {
            status: url.pathname === "/index.html" ? 200 : 404,
          });
        },
      },
    },
  );

  assert.equal(response.status, 200);
  assert.deepEqual(calls, ["/flow/step-two?source=share", "/index.html"]);
});

test("does not turn missing API or write requests into the app shell", async () => {
  for (const request of [
    new Request("https://example.test/api/missing", { headers: { accept: "application/json" } }),
    new Request("https://example.test/flow", { method: "POST", headers: { accept: "text/html" } }),
  ]) {
    let calls = 0;
    const response = await worker.fetch(request, {
      ASSETS: {
        fetch: async () => {
          calls += 1;
          return new Response("missing", { status: 404 });
        },
      },
    });

    assert.equal(response.status, 404);
    assert.equal(calls, 1);
  }
});

test("emits the files required by Sites packaging", async () => {
  await access(new URL("../dist/client/index.html", import.meta.url));
  await access(new URL("../dist/server/index.js", import.meta.url));
  await access(new URL("../dist/.openai/hosting.json", import.meta.url));
  const pdf = await readFile(new URL("../dist/client/resume/derek-hertzell.pdf", import.meta.url));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
});

const draft = { name: "Kit", from: "CA", note: "Hello, Fuji!", stamp: "Star" };
function api(env, method = "GET", body, suffix = "", headers = {}) {
  return worker.fetch(
    new Request("https://example.test/api/visitors" + suffix, {
      method,
      headers: { "Content-Type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    env,
  );
}

test("keeps API paths out of HTML fallback and reports missing storage", async () => {
  const env = { ASSETS: { fetch: async () => new Response(null, { status: 404 }) } };
  const unknown = await worker.fetch(
    new Request("https://example.test/api/other", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async (req) =>
          new Response(null, {
            status: req.url.endsWith("index.html") ? 200 : 404,
          }),
      },
    },
  );
  assert.equal(unknown.status, 404);
  for (const method of ["GET", "POST", "DELETE"]) {
    const response = await api(env, method, undefined, method === "DELETE" ? "/a" : "");
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: "Visitors log storage is not configured",
      live: false,
    });
  }
  for (const [method, path] of [
    ["PUT", ""],
    ["GET", "/a"],
    ["DELETE", ""],
  ]) {
    const response = await api(env, method, undefined, path);
    assert.equal(response.status, 405);
    assert.ok((await response.json()).error);
  }
});

test("validates JSON, types, trimmed lengths and stamp before writing", async () => {
  for (const bad of [
    "{",
    "null",
    { name: " \u0000 " },
    { name: " \r\n\t " },
    { name: "x".repeat(33) },
    { from: "x".repeat(37) },
    { from: 42 },
    { note: "\n" },
    { note: " \r\n\t " },
    { note: "x".repeat(141) },
    { stamp: "Other" },
    { stamp: ["Star"] },
    { name: false },
    { note: {} },
  ]) {
    const response = await api(
      { DB: {} },
      "POST",
      typeof bad === "string" ? bad : { ...draft, ...bad },
    );
    assert.equal(response.status, 400);
    assert.ok((await response.json()).error);
  }
});

test("limits posts before checking Turnstile", async () => {
  const env = {
    DB: {},
    TURNSTILE_SECRET_KEY: "dummy",
    VISITORS_LIMITER: {
      limit: async ({ key }) => {
        assert.equal(key, "192.0.2.1");
        return { success: false };
      },
    },
  };
  const response = await api(env, "POST", draft, "", { "CF-Connecting-IP": "192.0.2.1" });
  assert.equal(response.status, 429);
  assert.match((await response.json()).error, /try again/i);
});

test("rejects missing, invalid, wrong action or host and unavailable verification", async (t) => {
  const env = { DB: {}, TURNSTILE_SECRET_KEY: "dummy", TURNSTILE_HOSTNAME: "example.test" };
  const verify = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("offline");
  });
  assert.equal((await api(env, "POST", draft)).status, 403);
  assert.equal(verify.mock.callCount(), 0);
  const post = () => api(env, "POST", { ...draft, turnstileToken: "test" });
  assert.equal((await post()).status, 403);
  for (const overrides of [{ success: false }, { action: "other" }, { hostname: "other.test" }]) {
    verify.mock.mockImplementation(async () =>
      Response.json({
        success: true,
        action: "visitors_sign",
        hostname: "example.test",
        ...overrides,
      }),
    );
    assert.equal((await post()).status, 403);
  }
});

function visitorsEnv() {
  const rows = [];
  return {
    DB: {
      prepare(sql) {
        return {
          bind(...values) {
            assert.match(sql, /INSERT INTO visitors_log/i);
            return { run: async () => rows.push(values) };
          },
          async all() {
            assert.match(sql, /origin as "from"/i);
            assert.match(sql, /order by created_at desc\s+limit 50/i);
            return {
              results: rows.map(([id, name, from, note, stamp, created_at]) => ({
                id,
                name,
                from,
                note,
                stamp,
                created_at,
              })),
            };
          },
        };
      },
    },
  };
}

for (const [label, note] of [
  ["a newline", "Hello\nDerek"],
  ["CRLF and a tab", "Hello\r\n\tDerek"],
  ["embedded controls and extra spaces", " Hel\u0000lo  \n Derek "],
]) {
  test("preserves word boundaries after publishing with " + label, async () => {
    const env = visitorsEnv();
    const response = await api(env, "POST", { ...draft, note });
    assert.equal(response.status, 201);
    assert.equal((await response.json()).entry.note, "Hello Derek");
    const list = await api(env);
    assert.equal((await list.json()).entries[0].note, "Hello Derek");
  });
}

test("publishes verified entries immediately and reads the newest 50 from D1", async (t) => {
  const env = {
    ...visitorsEnv(),
    TURNSTILE_SECRET_KEY: "dummy",
    TURNSTILE_HOSTNAME: "example.test",
    VISITORS_LIMITER: { limit: async () => ({ success: true }) },
  };
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
    assert.equal(init.method, "POST");
    assert.equal(init.body.get("response"), "test");
    assert.equal(init.body.get("secret"), "dummy");
    return Response.json({ success: true, action: "visitors_sign", hostname: "example.test" });
  });
  const response = await api(env, "POST", {
    ...draft,
    name: " K\u0000it ",
    from: " CA\r",
    note: " Hello,\u007f Fuji! ",
    turnstileToken: "test",
  });
  assert.equal(response.status, 201);
  const { entry } = await response.json();
  assert.match(entry.id, /^[a-f0-9-]{36}$/);
  assert.equal(new Date(entry.created_at).toISOString(), entry.created_at);
  assert.deepEqual(entry, { ...draft, id: entry.id, created_at: entry.created_at });
  const list = await api(env);
  assert.equal(list.status, 200);
  assert.equal(list.headers.get("cache-control"), "no-store");
  assert.equal(list.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(await list.json(), { live: true, entries: [entry] });
});

test("deletion requires configured admin access and reports a missing row", async () => {
  let count = 1;
  const env = {
    DB: {
      prepare(sql) {
        assert.match(sql, /DELETE FROM visitors_log WHERE id = \?/i);
        return {
          bind(id) {
            assert.equal(id, "abc");
            return { run: async () => ({ meta: { changes: count-- } }) };
          },
        };
      },
    },
  };
  const remove = (authorization) =>
    api(env, "DELETE", undefined, "/abc", authorization === undefined ? {} : { authorization });
  assert.equal((await remove()).status, 503);
  env.VISITORS_ADMIN_TOKEN = "dummy";
  for (const auth of [
    undefined,
    "",
    "dummy",
    "Bearer wrong",
    "Bearer dum",
    "Bearer secret-prefix",
    "Bearer dummy1",
  ]) {
    assert.equal((await remove(auth)).status, 401);
  }
  const response = await remove("Bearer dummy");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { deleted: true, id: "abc" });
  assert.equal((await remove("Bearer dummy")).status, 404);
});
