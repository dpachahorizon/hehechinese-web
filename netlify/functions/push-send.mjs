// Sending — only for Dave (HeHeChinese/05-serwis-www/push/wyslij.mjs), protected by PUSH_ADMIN_TOKEN.
//   POST /api/push/send   Authorization: Bearer <PUSH_ADMIN_TOKEN>
//   { title:{en,nl,pl,ru}, body:{en,nl,pl,ru}, url:"/food/#game", tag?, ttl?, urgency?, last?, dry? }
//   last: N → only the N most recently subscribed devices (test on your own phones first)
//   dry:  true → nothing is sent, only who would get it
// Each device gets the text in the language it chose on the site (English if missing).
// 404/410 from the push service = the subscription is gone → deleted from the store.
import webpush from "web-push";
import { timingSafeEqual } from "node:crypto";
import { openStore, storeName, json } from "../lib/push-store.mjs";

export const config = { path: "/api/push/send" };

function authorized(req) {
  const want = process.env.PUSH_ADMIN_TOKEN || "";
  if (want.length < 24) return false;
  const got = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(got), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

const pickLang = (v, lang) => (v && typeof v === "object" ? v[lang] || v.en || "" : String(v || ""));

function sameSitePath(u) {
  const s = String(u || "/");
  return s.startsWith("/") && !s.startsWith("//") ? s.slice(0, 300) : "/";
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!authorized(req)) return json({ error: "unauthorized" }, 401);
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) return json({ error: "VAPID not configured" }, 503);

  let m;
  try { m = JSON.parse((await req.text()) || "{}"); } catch { return json({ error: "bad json" }, 400); }
  if (!m.title || !m.body) return json({ error: "title and body are required" }, 400);

  const store = openStore(req);
  const { blobs } = await store.list();
  let subs = (await Promise.all(blobs.map(async (b) => ({ id: b.key, rec: await store.get(b.key, { type: "json" }) }))))
    .filter((s) => s.rec && s.rec.endpoint);
  subs.sort((a, b) => String(b.rec.created).localeCompare(String(a.rec.created)));
  if (Number(m.last) > 0) subs = subs.slice(0, Number(m.last));

  const summary = { store: storeName(req), total: subs.length, sent: 0, removed: 0, failed: 0, byLang: {}, byPlatform: {} };
  for (const s of subs) {
    summary.byLang[s.rec.lang] = (summary.byLang[s.rec.lang] || 0) + 1;
    summary.byPlatform[s.rec.platform] = (summary.byPlatform[s.rec.platform] || 0) + 1;
  }
  if (m.dry) return json({ dry: true, ...summary });

  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  const options = {
    TTL: Math.min(Math.max(Number(m.ttl) || 86400, 60), 2419200),   // default 1 day, max 28 days
    urgency: ["very-low", "low", "normal", "high"].includes(m.urgency) ? m.urgency : "normal",
    timeout: 8000,
  };
  const url = sameSitePath(m.url);
  const tag = m.tag ? String(m.tag).slice(0, 64) : undefined;

  const queue = subs.slice();
  async function worker() {
    for (let s = queue.shift(); s; s = queue.shift()) {
      const lang = s.rec.lang || "en";
      const payload = JSON.stringify({ title: pickLang(m.title, lang), body: pickLang(m.body, lang), url, tag, lang });
      try {
        await webpush.sendNotification({ endpoint: s.rec.endpoint, keys: s.rec.keys }, payload, options);
        summary.sent++;
      } catch (e) {
        if (e && (e.statusCode === 404 || e.statusCode === 410)) { await store.delete(s.id); summary.removed++; }
        else { summary.failed++; (summary.errors ||= []).push(`${s.rec.platform}/${s.rec.browser}: ${e && e.statusCode ? e.statusCode : e && e.message}`); }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(8, queue.length) }, worker));
  return json(summary);
};
