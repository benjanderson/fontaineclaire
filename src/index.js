import { adminPage, requireAdmin } from "./admin.js";
import { json, loadSignups, today } from "./shared.js";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const MAX_BODY = 8192;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    try {
      const match = pathname.match(/^\/api\/signups\/([a-z0-9-]{1,64})$/);
      if (match) return await signupApi(request, env, match[1]);
      if (pathname === "/admin" || pathname.startsWith("/admin/")) {
        const denied = await requireAdmin(request, env);
        return denied ?? await adminPage(request, env, pathname);
      }
      if (pathname.startsWith("/api/")) return json({ error: "Not found." }, 404);
      return env.ASSETS.fetch(request);
    } catch (err) {
      console.error(err);
      return json({ error: "Something went wrong. Please try again." }, 500);
    }
  },

  // Daily clean-up, so personal details aren't kept longer than needed.
  async scheduled(event, env) {
    if (!env.DB) return;
    const cutoff = new Date(event.scheduledTime - 30 * 86400_000).toISOString().slice(0, 10);
    const expired = Object.values(await loadSignups(env)).filter((s) => s.closes < cutoff);
    await env.DB.batch([
      ...expired.map((s) => env.DB.prepare("DELETE FROM signups WHERE signup_id = ?").bind(s.id)),
      // Safety net for sign-ups whose post was deleted or renamed.
      env.DB.prepare("DELETE FROM signups WHERE created_at < datetime(?, 'unixepoch', '-1 year')")
        .bind(Math.floor(event.scheduledTime / 1000)),
    ]);
  },
};

async function signupApi(request, env, id) {
  if (!env.DB || !env.TURNSTILE_SITE_KEY || !env.TURNSTILE_SECRET_KEY) {
    return json({ error: "Online sign-up isn't set up yet." }, 503);
  }
  const all = await loadSignups(env);
  if (!Object.hasOwn(all, id)) return json({ error: "Sign-up not found." }, 404);
  const def = all[id];

  if (request.method === "GET") {
    return json({ signup: await status(env, def), siteKey: env.TURNSTILE_SITE_KEY });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  return createSignup(request, env, def);
}

async function status(env, def) {
  const filled = await env.DB.prepare("SELECT COUNT(*) AS n FROM signups WHERE signup_id = ?")
    .bind(def.id).first("n");
  return { title: def.title, slots: def.slots, filled, closed: today() > def.closes };
}

async function createSignup(request, env, def) {
  // Requiring JSON stops other sites from posting here with a plain form.
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) {
    return json({ error: "Expected JSON." }, 415);
  }
  if (Number(request.headers.get("Content-Length")) > MAX_BODY) return json({ error: "Too much data." }, 413);

  let body;
  try { body = await request.json(); } catch { body = null; }
  const clean = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
  const name = clean(body?.name);
  const contact = clean(body?.contact);
  if (!name || name.length > 80) return json({ error: "Please enter your name." }, 400);
  const looksReachable = /^\S+@\S+\.\S+$/.test(contact) || contact.replace(/\D/g, "").length >= 7;
  if (!looksReachable || contact.length > 120) {
    return json({ error: "Please enter a phone number or email address." }, 400);
  }
  if (today() > def.closes) {
    return json({ error: "Sign-up has closed.", signup: await status(env, def) }, 409);
  }
  if (!(await passedTurnstile(request, env, body.token))) {
    return json({ error: "The security check failed. Please try again." }, 403);
  }

  // Count and insert in one statement so two people can't take the last spot.
  let result;
  try {
    result = await env.DB.prepare(
      `INSERT INTO signups (signup_id, name, contact)
       SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM signups WHERE signup_id = ?1) < ?4`,
    ).bind(def.id, name, contact, def.slots).run();
  } catch (err) {
    if (!String(err).includes("UNIQUE constraint failed")) throw err;
    return json({ error: "You're already signed up for this." }, 409);
  }
  const signup = await status(env, def);
  if (result.meta.changes === 0) return json({ error: "Sorry, the last spot was just taken.", signup }, 409);
  return json({ signup }, 201);
}

async function passedTurnstile(request, env, token) {
  if (typeof token !== "string" || !token) return false;
  const res = await fetch(VERIFY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      secret: env.TURNSTILE_SECRET_KEY,
      response: token,
      remoteip: request.headers.get("CF-Connecting-IP") ?? undefined,
    }),
  });
  return (await res.json()).success === true;
}
