import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { Response } from "miniflare";
import { start } from "./harness.js";

const signups = {
  temple: { id: "temple", title: "Temple <b>Cleaning</b>", slots: 2, closes: "2999-01-01" },
  old: { id: "old", title: "Old", slots: 5, closes: "2020-01-01" },
};
const assets = (req) => req.url.endsWith("/signups.json") ? Response.json(signups) : new Response("static");
const url = "http://localhost";
let mf, adminToken, db;

before(async () => {
  ({ mf, adminToken } = await start({ assets }));
  db = await mf.getD1Database("DB");
});
beforeEach(() => db.prepare("DELETE FROM signups").run());
after(() => mf.dispose());

const post = (body, id = "temple") => mf.dispatchFetch(`${url}/api/signups/${id}`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name: "Ann", contact: "ann@example.com", token: "good", ...body }),
});
const count = () => db.prepare("SELECT COUNT(*) n FROM signups").first("n");

test("signing up updates the public count without exposing personal details", async () => {
  assert.equal((await post()).status, 201);
  const text = await (await mf.dispatchFetch(`${url}/api/signups/temple`)).text();
  assert.equal(JSON.parse(text).signup.filled, 1);
  assert.doesNotMatch(text, /ann/i);
});

test("simultaneous requests cannot overfill the slots", async () => {
  const res = await Promise.all(Array.from({ length: 10 }, (_, i) => post({ name: `P${i}` })));
  assert.equal(res.filter((r) => r.status === 201).length, 2);
  assert.equal(res.filter((r) => r.status === 409).length, 8);
  assert.equal(await count(), 2);
});

test("rejects duplicates, bad input, failed checks, closed and unknown sign-ups", async () => {
  await post();
  assert.equal((await post({ name: " ann ", contact: "ANN@example.com" })).status, 409);
  assert.equal((await post({ name: "" })).status, 400);
  assert.equal((await post({ contact: "nope" })).status, 400);
  assert.equal((await post({ name: "Bob", token: "bad" })).status, 403);
  assert.equal((await post({ name: "Bob", token: undefined })).status, 403);
  assert.equal((await post({}, "old")).status, 409);
  assert.equal((await post({}, "missing")).status, 404);
  assert.equal((await post({}, "constructor")).status, 404);
  const form = await mf.dispatchFetch(`${url}/api/signups/temple`, { method: "POST", body: new URLSearchParams({ name: "x" }) });
  assert.equal(form.status, 415);
  assert.equal(await count(), 1);
});

test("admin requires a valid Access token", async () => {
  const get = (token) => mf.dispatchFetch(`${url}/admin`, { headers: token ? { "Cf-Access-Jwt-Assertion": token } : {} });
  assert.equal((await get()).status, 403);
  assert.equal((await get("junk")).status, 403);
  assert.equal((await get(await adminToken({ aud: "other" }))).status, 403);
  assert.equal((await get(await adminToken({ exp: 1 }))).status, 403);
  assert.equal((await get(await adminToken())).status, 200);
});

test("admin lists people escaped, and can remove them", async () => {
  await post({ name: "<script>x</script>" });
  const headers = { "Cf-Access-Jwt-Assertion": await adminToken() };
  const html = await (await mf.dispatchFetch(`${url}/admin`, { headers })).text();
  assert.match(html, /ann@example.com/);
  assert.doesNotMatch(html, /<script|<b>/);
  const id = await db.prepare("SELECT id FROM signups").first("id");
  const remove = (h) => mf.dispatchFetch(`${url}/admin/delete`, {
    method: "POST", headers: h, body: new URLSearchParams({ id }), redirect: "manual",
  });
  assert.equal((await remove({ Origin: url })).status, 403);
  assert.equal((await remove({ ...headers, Origin: "https://evil.example" })).status, 403);
  assert.equal(await count(), 1);
  assert.equal((await remove({ ...headers, Origin: url })).status, 303);
  assert.equal(await count(), 0);
});

test("daily clean-up removes only expired entries", async () => {
  const add = "INSERT INTO signups (signup_id, name, contact, created_at) VALUES (?, 'A', 'B', ?)";
  const now = new Date().toISOString().slice(0, 19).replace("T", " ");
  await db.batch([["old", now], ["temple", now], ["gone", "2020-01-01 00:00:00"], ["gone2", now]]
    .map((v) => db.prepare(add).bind(...v)));
  await (await mf.getWorker()).scheduled({ scheduledTime: new Date() });
  const { results } = await db.prepare("SELECT signup_id s FROM signups ORDER BY s").all();
  assert.deepEqual(results.map((r) => r.s), ["gone2", "temple"]);
});

test("everything stays closed until it is configured", async () => {
  const { mf: bare } = await start({ assets, db: false, bindings: { TURNSTILE_SITE_KEY: "", ACCESS_AUD: "" } });
  try {
    assert.equal((await bare.dispatchFetch(`${url}/api/signups/temple`)).status, 503);
    assert.equal((await bare.dispatchFetch(`${url}/admin`)).status, 503);
    await (await bare.getWorker()).scheduled({});
  } finally {
    await bare.dispose();
  }
});
