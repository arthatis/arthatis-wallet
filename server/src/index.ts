import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createApp } from "./app.ts";
import type { AppDeps } from "./context.ts";
import { purgeUnactivated } from "./purge.ts";
import { runLifecycle } from "./lifecycle.ts";
import { openDb } from "./db.ts";
import { createMailer } from "./mail.ts";

const env = process.env;

const deps: AppDeps = {
  db: openDb(`${env.DATA_DIR ?? "./data"}/arthatis.sqlite`),
  now: () => Date.now(),
  mailer: createMailer(env),
  contactTo: env.CONTACT_TO,
  appOrigin: env.APP_ORIGIN ?? "https://wallet.arthatis.com",
  corsOrigin: env.CORS_ORIGIN ?? "*",
  policy: {
    registrationDefault: env.REGISTRATION_MODE === "email" ? "email" : "open",
    requireActivation: env.REQUIRE_ACTIVATION === "true",
    payUrl: env.PAY_URL || undefined,
    adminToken: env.ADMIN_API_TOKEN || undefined,
    pendingPurgeDays: Number(env.PENDING_PURGE_DAYS ?? 7),
    graceDays: Number(env.GRACE_DAYS ?? 3),
    retentionDays: Number(env.RETENTION_DAYS ?? 180),
    registerRatePerHour: Number(env.REGISTER_RATE_PER_HOUR ?? 20),
    trustProxy: env.TRUST_PROXY === "true",
  },
  ai: env.OLLAMA_URL
    ? { url: env.OLLAMA_URL, model: env.OLLAMA_MODEL ?? "llama3.2", apiKey: env.OLLAMA_API_KEY }
    : null,
};

const app = createApp(deps);

// Optional: serve the built web mirror (arthatis-wallet/web/dist) from the same origin, so self-hosting is one container.
// Unknown paths (e.g. /invite/<token>) fall back to index.html; the web app routes them client-side.
if (env.WEB_DIR) {
  const root = env.WEB_DIR;
  // HTML is always revalidated, so a browser picks up a new deploy at once; hashed /_astro/ files may be cached for good.
  app.use("/*", async (c, next) => {
    await next();
    if (c.res.headers.get("content-type")?.startsWith("text/html")) c.res.headers.set("cache-control", "no-cache");
    else if (c.req.path.startsWith("/_astro/") && c.res.ok) c.res.headers.set("cache-control", "public, max-age=31536000, immutable");
  });
  app.use("/*", serveStatic({ root }));
  app.get("*", serveStatic({ root, rewriteRequestPath: () => "/index.html" }));
}

// Hosted servers, hourly: drop vaults that were never activated; remind before the paid-until date; warn before and
// then delete vaults that stopped paying (RETENTION_DAYS after the paid-until date).
if (deps.policy.requireActivation) {
  const sweep = async () => {
    try { const n = purgeUnactivated(deps.db, Date.now(), deps.policy.pendingPurgeDays); if (n) console.log(`purged ${n} unactivated vaults`); } catch (e) { console.error(e); }
    try { const r = await runLifecycle(deps); if (r.mailed || r.deleted) console.log(`reminders sent: ${r.mailed}, lapsed vaults deleted: ${r.deleted}`); } catch (e) { console.error(e); }
  };
  void sweep();
  setInterval(() => void sweep(), 3_600_000).unref();
}

const port = Number(env.PORT ?? 8787);
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`arthatis wallet server listening on :${info.port}`);
});
