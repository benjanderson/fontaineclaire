// Runs the real Worker and a real local D1, with Cloudflare's own services faked.
import { readFile } from "node:fs/promises";
import { build } from "esbuild";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { convertV4MiniflareOptions, Miniflare, Response } from "miniflare";

const TEAM = "https://team.example";
const root = new URL("../", import.meta.url).pathname;

export async function start({ assets, bindings = {}, db = true, port }) {
  const { outputFiles } = await build({
    entryPoints: [`${root}src/index.js`], bundle: true, format: "esm", write: false, conditions: ["workerd", "worker"],
  });
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "test", alg: "RS256" };

  const mf = new Miniflare(convertV4MiniflareOptions({
    port,
    modules: true,
    script: outputFiles[0].text,
    compatibilityDate: "2025-07-04",
    d1Databases: db ? ["DB"] : [],
    bindings: {
      TURNSTILE_SITE_KEY: "site", TURNSTILE_SECRET_KEY: "secret",
      ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: "aud", ...bindings,
    },
    serviceBindings: { ASSETS: assets },
    async outboundService(request) {
      if (request.url === `${TEAM}/cdn-cgi/access/certs`) return Response.json({ keys: [jwk] });
      if (request.url.endsWith("/siteverify")) {
        const { response, secret } = await request.json();
        return Response.json({ success: response === "good" && secret === "secret" });
      }
      return new Response("unexpected request", { status: 500 });
    },
  }));
  if (db) {
    const sql = await readFile(`${root}migrations/0001_signups.sql`, "utf8");
    await (await mf.getD1Database("DB")).prepare(sql).run();
  }
  const adminToken = (claims = {}) => new SignJWT({}).setProtectedHeader({ alg: "RS256", kid: "test" })
    .setIssuer(TEAM).setAudience(claims.aud ?? "aud").setExpirationTime(claims.exp ?? "1h").sign(privateKey);
  return { mf, adminToken };
}
