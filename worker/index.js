function json(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

function clean(value) {
  return typeof value === "string"
    ? value
        .replace(/[\r\n\t]+/g, " ")
        .replace(/\p{Cc}/gu, "")
        .replace(/ {2,}/g, " ")
        .trim()
    : null;
}

async function verified(env, response) {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (typeof response !== "string" || !response.trim()) return false;
  try {
    const body = new URLSearchParams();
    body.set("secret", env.TURNSTILE_SECRET_KEY);
    body.set("response", response);
    const result = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
    });
    if (!result.ok) return false;
    const check = await result.json();
    return (
      check.success === true &&
      check.action === "visitors_sign" &&
      (!env.TURNSTILE_HOSTNAME || check.hostname === env.TURNSTILE_HOSTNAME)
    );
  } catch {
    return false;
  }
}

async function publish(request, env) {
  let data;
  try {
    data = await request.json();
  } catch {
    return json({ error: "Expected a JSON note." }, 400);
  }
  const name = clean(data?.name);
  const from = clean(data?.from === undefined ? "" : data.from);
  const note = clean(data?.note);
  const stamp = data?.stamp;
  if (!name || name.length > 32) return json({ error: "Enter a name of 1–32 characters." }, 400);
  if (from === null || from.length > 36)
    return json({ error: "Use up to 36 characters for From." }, 400);
  if (!note || note.length > 140) return json({ error: "Write a note of 1–140 characters." }, 400);
  if (!["Paw", "Star", "Floppy"].includes(stamp)) return json({ error: "Choose a stamp." }, 400);

  if (env.VISITORS_LIMITER) {
    const key = request.headers.get("CF-Connecting-IP") || "unknown";
    const { success } = await env.VISITORS_LIMITER.limit({ key });
    if (!success) return json({ error: "Too many notes. Please try again in a minute." }, 429);
  }
  if (!(await verified(env, data.turnstileToken))) {
    return json({ error: "Verification failed. Please try again." }, 403);
  }
  const id = crypto.randomUUID();
  const created_at = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO visitors_log (id, name, origin, note, stamp, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(id, name, from, note, stamp, created_at)
    .run();
  return json({ entry: { id, name, from, note, stamp, created_at } }, 201);
}

async function remove(request, env, id) {
  if (!env.VISITORS_ADMIN_TOKEN) return json({ error: "Admin access is not configured." }, 503);
  const encoder = new TextEncoder();
  const digest = async (value) =>
    new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
  const [actual, expected] = await Promise.all([
    digest(request.headers.get("Authorization") ?? ""),
    digest("Bearer " + env.VISITORS_ADMIN_TOKEN),
  ]);
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= actual[i] ^ expected[i];
  if (difference !== 0) return json({ error: "Unauthorized." }, 401);
  const { meta } = await env.DB.prepare("DELETE FROM visitors_log WHERE id = ?").bind(id).run();
  return meta.changes ? json({ deleted: true, id }) : json({ error: "Note not found." }, 404);
}

async function visitors(request, env, id) {
  if (id ? request.method !== "DELETE" : !["GET", "POST"].includes(request.method)) {
    return json({ error: "Method not allowed." }, 405);
  }
  if (!env.DB) return json({ error: "Visitors log storage is not configured", live: false }, 503);
  try {
    if (id) return await remove(request, env, id);
    if (request.method === "POST") return await publish(request, env);
    const { results } = await env.DB.prepare(
      'SELECT id, name, origin AS "from", note, stamp, created_at FROM visitors_log ORDER BY created_at DESC LIMIT 50',
    ).all();
    return json({ entries: results, live: true });
  } catch {
    return json({ error: "Visitors log unavailable. Please try again.", live: false }, 503);
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const route = /^\/api\/visitors(?:\/([^/]+))?\/?$/.exec(pathname);
    if (route) return visitors(request, env, route[1]);
    const response = await env.ASSETS.fetch(request);
    if (pathname.startsWith("/api/")) return response;
    const acceptsHtml = request.headers.get("accept")?.includes("text/html");

    if (response.status !== 404 || !acceptsHtml || !["GET", "HEAD"].includes(request.method)) {
      return response;
    }

    const indexUrl = new URL(request.url);
    indexUrl.pathname = "/index.html";
    indexUrl.search = "";
    return env.ASSETS.fetch(new Request(indexUrl, request));
  },
};
