import { createRemoteJWKSet, jwtVerify } from "jose";
import { loadSignups } from "./shared.js";

const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  "X-Robots-Tag": "noindex",
};

const keySets = new Map();

// Cloudflare Access signs every request it lets through. Checking the signature
// here keeps /admin closed even if Access is misconfigured or bypassed.
export async function requireAdmin(request, env) {
  const { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: audience } = env;
  if (!team || !audience || !env.DB) return page("Not set up", "<p>The admin page isn't set up yet.</p>", 503);
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (token) {
    if (!keySets.has(team)) keySets.set(team, createRemoteJWKSet(new URL(`${team}/cdn-cgi/access/certs`)));
    try {
      await jwtVerify(token, keySets.get(team), { issuer: team, audience, algorithms: ["RS256"] });
      return null;
    } catch (err) {
      console.warn("Access token rejected:", err.code);
    }
  }
  return page("Not allowed", "<p>Please sign in through Cloudflare Access.</p>", 403);
}

export async function adminPage(request, env, pathname) {
  if (pathname === "/admin/delete" && request.method === "POST") {
    const { origin } = new URL(request.url);
    if (request.headers.get("Origin") !== origin) return page("Not allowed", "<p>Bad request origin.</p>", 403);
    const id = Number((await request.formData()).get("id"));
    if (!Number.isInteger(id)) return page("Error", "<p>Unknown entry.</p>", 400);
    await env.DB.prepare("DELETE FROM signups WHERE id = ?").bind(id).run();
    return new Response(null, { status: 303, headers: { Location: "/admin" } });
  }
  if (pathname !== "/admin" && pathname !== "/admin/") return page("Not found", "<p>Not found.</p>", 404);
  if (request.method !== "GET") return page("Error", "<p>Method not allowed.</p>", 405);

  const defs = await loadSignups(env);
  const { results } = await env.DB.prepare("SELECT * FROM signups ORDER BY id").all();
  const groups = new Map(
    Object.values(defs)
      .sort((a, b) => b.closes.localeCompare(a.closes))
      .map((d) => [d.id, { ...d, people: [] }]),
  );
  for (const row of results) {
    if (!groups.has(row.signup_id)) {
      groups.set(row.signup_id, { title: `${row.signup_id} (no longer in any post)`, people: [] });
    }
    groups.get(row.signup_id).people.push(row);
  }
  const sections = [...groups.values()].map((g) => `
    <section><h2>${esc(g.title)}</h2>
    <p>${g.people.length}${g.slots ? ` of ${g.slots} spots filled. Closes ${esc(g.closes)}.` : " signed up."}</p>
    ${g.people.length ? `<table><tr><th>Name</th><th>Contact</th><th></th></tr>${g.people.map(row).join("")}</table>` : ""}
    </section>`);
  return page("Volunteer sign-ups", sections.join("") || "<p>No sign-ups yet.</p>");
}

const row = (p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.contact)}</td><td>
  <details><summary>Remove</summary><form method="post" action="/admin/delete">
  <input type="hidden" name="id" value="${p.id}"><button>Yes, remove ${esc(p.name)}</button></form></details></td></tr>`;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(title, body, status = 200) {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui;max-width:720px;margin:2rem auto;padding:0 1rem}
section{margin:2rem 0}table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:top;padding:.5rem;border-bottom:1px solid #8886;overflow-wrap:anywhere}</style>
<h1>${title}</h1>${body}</html>`, { status, headers: HEADERS });
}
