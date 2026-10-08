// Public push API used by the site (assets/app.js) and the service worker (sw.js).
//   GET    /api/push/key        → { key }  VAPID public key (env VAPID_PUBLIC_KEY)
//   POST   /api/push/subscribe  ← { subscription:{endpoint,keys:{p256dh,auth}}, lang, platform, browser, mode, oldEndpoint? }
//   DELETE /api/push/subscribe  ← { endpoint }
// Stored per device: endpoint, keys, lang, platform, browser family, app/tab, dates. No user agent, no IP, no name.
import { openStore, idOf, validEndpoint, validKeys, clean, json } from "../lib/push-store.mjs";

export const config = { path: ["/api/push/key", "/api/push/subscribe"] };

async function body(req) {
  const text = await req.text();
  if (text.length > 4096) throw new Error("too large");
  return JSON.parse(text || "{}");
}

export default async (req) => {
  const path = new URL(req.url).pathname;

  if (path === "/api/push/key") {
    if (req.method !== "GET") return json({ error: "method" }, 405);
    const key = process.env.VAPID_PUBLIC_KEY;
    if (!key) return json({ error: "not configured" }, 503);
    return new Response(JSON.stringify({ key }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300" },
    });
  }

  let b;
  try { b = await body(req); } catch { return json({ error: "bad request" }, 400); }
  const store = openStore(req);

  if (req.method === "DELETE") {
    if (!validEndpoint(b.endpoint)) return json({ error: "bad endpoint" }, 400);
    await store.delete(idOf(b.endpoint));
    return json({ ok: true });
  }

  if (req.method !== "POST") return json({ error: "method" }, 405);
  const sub = b.subscription || {};
  if (!validEndpoint(sub.endpoint) || !validKeys(sub.keys)) return json({ error: "bad subscription" }, 400);

  const id = idOf(sub.endpoint);
  const now = new Date().toISOString();
  const existing = (await store.get(id, { type: "json" })) || null;
  let previous = null;
  if (b.oldEndpoint && b.oldEndpoint !== sub.endpoint && validEndpoint(b.oldEndpoint)) {
    const oldId = idOf(b.oldEndpoint);
    previous = await store.get(oldId, { type: "json" });
    await store.delete(oldId);
  }
  const base = existing || previous || {};
  // The service worker (pushsubscriptionchange) does not know the language: keep what we had.
  const fromSw = b.via === "sw";
  const rec = {
    endpoint: sub.endpoint,
    keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    lang: fromSw && base.lang ? base.lang : clean.lang(b.lang || base.lang),
    platform: fromSw && base.platform ? base.platform : clean.platform(b.platform || base.platform),
    browser: fromSw && base.browser ? base.browser : clean.browser(b.browser || base.browser),
    mode: fromSw && base.mode ? base.mode : clean.mode(b.mode || base.mode),
    created: base.created || now,
    updated: now,
  };
  await store.setJSON(id, rec);
  return json({ ok: true, id: id.slice(0, 8) });
};
