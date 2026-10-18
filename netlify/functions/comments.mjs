// Comments under the messages on /news/ (18 Oct 2026).
//   GET  /api/comments?msg=<id>        → { comments:[{id,name,text,date,reply,replyDate}] }   published ones only, oldest first
//   POST /api/comments                 ← { msg, text, name, email, vis:"public"|"private", notify, lang, ms, "bot-field" }
//   GET  /api/comments/review?id&sig   → a small page with the comment and "Publish" / "Delete" (link in the e-mail to the admin)
//   POST /api/comments/review          ← form: id, sig, action=publish|delete
//   GET/POST /api/comments/unsub?id&sig → stop e-mails about new comments for that address under that message
//   GET  /api/comments/admin           (Authorization: Bearer <token>) → every comment, with e-mail addresses
//   POST /api/comments/admin           (Bearer) ← { action: publish|hide|delete|reply, id, reply }
//
// Rules: a public comment is shown only after the admin publishes it (a site for children). A private one is never shown —
// it reaches the admin like a message. The e-mail address is never sent to the browser of other visitors.
// The admin learns of every new comment through the existing Netlify form "tlumaczenie" (rodzaj = komentarz), so the usual
// e-mail notification of that form brings it, with the link to the review page.
// E-mails to commenters (new comment under the same message, the admin's reply) go out only when BREVO_API_KEY and
// BREVO_SENDER are set in Netlify; without them nothing is sent and the admin page shows the addresses with a mailto link.
// Secret for the signed links and the admin page: COMMENTS_SECRET, else PUSH_ADMIN_TOKEN (already set for push).
import { getStore } from "@netlify/blobs";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const config = { path: ["/api/comments", "/api/comments/*"] };

const PROD_HOSTS = new Set(["hehechinese.com", "www.hehechinese.com"]);
const LANGS = ["en", "nl", "pl", "ru"];
const MSG_RE = /^[a-z0-9][a-z0-9-]{0,59}$/;
const ID_RE = /^([a-z0-9][a-z0-9-]{0,59})\/([0-9a-z]{8,40})$/;
const MAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,24}$/i;

export function openStore(req) {
  let host = ""; try { host = new URL(req.url).hostname; } catch {}
  const name = PROD_HOSTS.has(host) ? "comments" : "comments-preview";
  if (globalThis.__HH_TEST_STORE__) return globalThis.__HH_TEST_STORE__(name);   // tests only
  return getStore({ name, consistency: "strong" });
}
const secret = () => process.env.COMMENTS_SECRET || process.env.PUSH_ADMIN_TOKEN || "";
export function sign(kind, id) { return createHmac("sha256", secret()).update(kind + ":" + id).digest("hex").slice(0, 32); }
function sigOk(kind, id, sig) {
  if (!secret() || typeof sig !== "string" || sig.length !== 32) return false;
  const a = Buffer.from(sign(kind, id)), b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
function adminOk(req) {
  const t = secret(), h = req.headers.get("authorization") || "";
  if (!t || !h.startsWith("Bearer ")) return false;
  const a = Buffer.from(createHmac("sha256", "k").update(t).digest()), b = Buffer.from(createHmac("sha256", "k").update(h.slice(7)).digest());
  return timingSafeEqual(a, b);
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clip = (s, n) => String(s == null ? "" : s).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, n);

// The messages of the site (content.json) — to check the id and to put the title into e-mails.
let MSGS = null, MSGS_AT = 0;
async function messages(origin) {
  if (globalThis.__HH_TEST_MESSAGES__) return globalThis.__HH_TEST_MESSAGES__;
  if (MSGS && Date.now() - MSGS_AT < 300000) return MSGS;
  try {
    const r = await fetch(origin + "/content.json");
    const d = await r.json();
    MSGS = d.messages || []; MSGS_AT = Date.now();
  } catch { MSGS = MSGS || []; }
  return MSGS;
}
const titleOf = (list, msg, lang) => { const m = list.find((x) => x.id === msg); return m ? (m.title[lang] || m.title.en) : msg; };

async function listMsg(store, msg) {
  const out = [];
  const { blobs } = await store.list({ prefix: "c/" + msg + "/" });
  for (const b of blobs) { const r = await store.get(b.key, { type: "json" }); if (r) out.push(r); }
  return out.sort((a, b) => (a.created < b.created ? -1 : 1));
}
async function getOne(store, id) {
  if (!ID_RE.test(id || "")) return null;
  return store.get("c/" + id, { type: "json" });
}
const pub = (r) => ({ id: r.id.split("/")[1], name: r.name, text: r.text, date: (r.published || r.created).slice(0, 10),
  reply: r.reply || "", replyDate: r.replyAt ? r.replyAt.slice(0, 10) : "" });

// ---------- e-mails ----------
const MAIL_T = {
  newSubj: { en: "New comment: ", nl: "Nieuwe reactie: ", pl: "Nowy komentarz: ", ru: "Новый комментарий: " },
  newHead: { en: "Someone else commented under the message you commented on.", nl: "Iemand anders reageerde op het bericht waar jij ook op reageerde.",
    pl: "Ktoś jeszcze skomentował wiadomość, którą Ty też komentowałeś(-aś).", ru: "Кто-то ещё прокомментировал сообщение, которое комментировали и вы." },
  replySubj: { en: "A reply to your comment", nl: "Een antwoord op je reactie", pl: "Odpowiedź na Twój komentarz", ru: "Ответ на ваш комментарий" },
  replyHead: { en: "Thank you for writing to us. Our reply:", nl: "Bedankt voor je bericht. Ons antwoord:", pl: "Dziękujemy, że do nas napisałeś(-aś). Nasza odpowiedź:", ru: "Спасибо, что написали нам. Наш ответ:" },
  open: { en: "Open the message", nl: "Open het bericht", pl: "Otwórz wiadomość", ru: "Открыть сообщение" },
  stop: { en: "No more e-mails about this message", nl: "Geen e-mails meer over dit bericht", pl: "Nie chcę więcej maili o tej wiadomości", ru: "Больше не присылать письма об этом сообщении" },
  sign: { en: "— héhéChinese", nl: "— héhéChinese", pl: "— héhéChinese", ru: "— héhéChinese" },
};
const L = (k, lang) => MAIL_T[k][lang] || MAIL_T[k].en;
export async function sendMail(to, subject, lines) {
  const key = process.env.BREVO_API_KEY, from = process.env.BREVO_SENDER;
  if (!key || !from) return false;
  if (globalThis.__HH_TEST_MAIL__) { globalThis.__HH_TEST_MAIL__(to, subject, lines); return true; }
  const html = lines.map((l) => (l.href ? `<p><a href="${esc(l.href)}">${esc(l.text)}</a></p>` : `<p>${esc(l.text).replace(/\n/g, "<br>")}</p>`)).join("");
  const text = lines.map((l) => (l.href ? l.text + ": " + l.href : l.text)).join("\n\n");
  try {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST", headers: { "api-key": key, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: { email: from, name: "héhéChinese" }, to: [{ email: to }], subject, htmlContent: html, textContent: text }),
    });
    return r.ok;
  } catch { return false; }
}
// after a comment is published: everyone else under the same message who asked for e-mails, once per address
async function notifyOthers(store, origin, rec) {
  const list = await messages(origin);
  const all = await listMsg(store, rec.msg), seen = new Set([String(rec.email || "").toLowerCase()]);
  let n = 0;
  for (const r of all) {
    const e = String(r.email || "").toLowerCase();
    if (!r.notify || !e || seen.has(e) || r.id === rec.id) continue;
    seen.add(e);
    const lang = LANGS.includes(r.lang) ? r.lang : "en";
    const ok = await sendMail(r.email, L("newSubj", lang) + titleOf(list, rec.msg, lang), [
      { text: L("newHead", lang) },
      { text: (rec.name ? rec.name + ": " : "") + rec.text.slice(0, 600) },
      { text: L("open", lang), href: origin + "/news/?lang=" + lang + "#msg-" + rec.msg },
      { text: L("stop", lang), href: origin + "/api/comments/unsub?id=" + encodeURIComponent(r.id) + "&sig=" + sign("unsub", r.id) },
      { text: L("sign", lang) },
    ]);
    if (ok) n++;
  }
  return n;
}

// the admin hears of a new comment through the Netlify form of the site (its e-mail notification)
async function tellAdmin(origin, rec, list) {
  if (globalThis.__HH_TEST_FORM__) return globalThis.__HH_TEST_FORM__(rec);
  const review = origin + "/api/comments/review?id=" + encodeURIComponent(rec.id) + "&sig=" + sign("review", rec.id);
  const data = {
    "form-name": "tlumaczenie", rodzaj: "komentarz", page: "/news/#msg-" + rec.msg, lang: rec.lang,
    item: titleOf(list, rec.msg, "en"), message: rec.text, who: rec.name, email: rec.email,
    widocznosc: rec.vis === "public" ? "publiczny – czeka na zatwierdzenie" : "prywatny",
    zatwierdz: rec.vis === "public" ? review : "",
  };
  const body = Object.keys(data).map((k) => encodeURIComponent(k) + "=" + encodeURIComponent(data[k] || "")).join("&");
  try { await fetch(origin + "/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body }); } catch {}
}

async function publish(store, origin, rec) {
  if (rec.vis !== "public") return rec;
  if (rec.status !== "published") {
    rec.status = "published"; rec.published = new Date().toISOString();
    await store.setJSON("c/" + rec.id, rec);
    await notifyOthers(store, origin, rec);
  }
  return rec;
}

// ---------- small pages (review, unsubscribe) ----------
function page(title, inner) {
  return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)} · héhéChinese</title><style>
body{font-family:system-ui,sans-serif;background:#E9F1F8;color:#16324F;margin:0;padding:32px 18px}
.box{max-width:560px;margin:0 auto;background:#fff;border:2px solid #CFDEEA;border-radius:18px;padding:20px}
h1{font-size:1.3rem;margin:0 0 12px} .q{white-space:pre-wrap;background:#F4F8FB;border-radius:12px;padding:12px 14px;margin:10px 0}
.m{color:#5A748C;font-size:.9rem} button{font:inherit;font-weight:700;border-radius:999px;padding:10px 18px;margin:8px 8px 0 0;cursor:pointer}
.go{background:#16324F;color:#fff;border:2px solid #16324F} .no{background:#fff;color:#B03A2E;border:2px solid #E3B4AE}
a{color:#16324F}</style></head><body><div class="box">${inner}</div></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}

async function body(req) {
  const text = await req.text();
  if (text.length > 12000) throw new Error("too large");
  const ct = req.headers.get("content-type") || "";
  if (ct.includes("application/x-www-form-urlencoded")) return Object.fromEntries(new URLSearchParams(text));
  return JSON.parse(text || "{}");
}

export default async (req) => {
  const url = new URL(req.url), path = url.pathname.replace(/\/+$/, ""), origin = url.origin;
  const store = openStore(req);

  // ----- public list -----
  if (path === "/api/comments" && req.method === "GET") {
    const msg = url.searchParams.get("msg") || "";
    if (!MSG_RE.test(msg)) return json({ error: "bad msg" }, 400);
    const all = await listMsg(store, msg);
    return json({ comments: all.filter((r) => r.status === "published").map(pub) });
  }

  // ----- new comment -----
  if (path === "/api/comments" && req.method === "POST") {
    let b; try { b = await body(req); } catch { return json({ error: "bad request" }, 400); }
    if (b["bot-field"]) return json({ ok: true, status: "pending" });            // honeypot: pretend all is well
    if (!(+b.ms >= 3000)) return json({ error: "too fast" }, 400);                 // the form was open for less than 3 s
    const msg = String(b.msg || ""), text = clip(b.text, 2000), name = clip(b.name, 60).replace(/\n/g, " ");
    const email = clip(b.email, 254), vis = b.vis === "private" ? "private" : "public";
    const lang = LANGS.includes(b.lang) ? b.lang : "en";
    if (!MSG_RE.test(msg)) return json({ error: "bad msg" }, 400);
    if (text.length < 2) return json({ error: "text" }, 400);
    if (!MAIL_RE.test(email)) return json({ error: "email" }, 400);
    const list = await messages(origin);
    if (list.length && !list.some((m) => m.id === msg)) return json({ error: "bad msg" }, 400);
    const { blobs } = await store.list({ prefix: "c/" + msg + "/" });
    if (blobs.length >= 500) return json({ error: "full" }, 429);
    const now = new Date();
    const rid = now.getTime().toString(36) + randomBytes(5).toString("hex");
    const rec = { id: msg + "/" + rid, msg, name, text, email, notify: vis === "public" && !!b.notify, vis,
      status: vis === "public" ? "pending" : "private", lang, created: now.toISOString() };
    await store.setJSON("c/" + rec.id, rec);
    await tellAdmin(origin, rec, list);
    return json({ ok: true, status: rec.status });
  }

  // ----- review page (from the admin's e-mail): GET shows, POST acts — a mail scanner opening the link changes nothing -----
  if (path === "/api/comments/review") {
    let p = Object.fromEntries(url.searchParams);
    if (req.method === "POST") { try { p = await body(req); } catch { p = {}; } }
    const id = String(p.id || ""), sig = String(p.sig || "");
    if (!sigOk("review", id, sig)) return page("Link", "<h1>This link does not work.</h1>");
    let rec = await getOne(store, id);
    if (!rec) return page("Gone", "<h1>Komentarz usunięty.</h1>");
    let done = "";
    if (req.method === "POST") {
      if (p.action === "publish") { rec = await publish(store, origin, rec); done = "Opublikowany ✓"; }
      else if (p.action === "delete") { await store.delete("c/" + rec.id); return page("Deleted", '<h1>Usunięty ✓</h1><p><a href="/news/admin/">Wszystkie komentarze ›</a></p>'); }
    }
    const state = rec.vis === "private" ? "prywatny (nie pokazujemy go na stronie)" : rec.status === "published" ? "opublikowany" : "czeka na zatwierdzenie";
    const hidden = `<input type="hidden" name="id" value="${esc(rec.id)}"><input type="hidden" name="sig" value="${esc(sig)}">`;
    return page("Komentarz", `<h1>${done ? esc(done) : "Komentarz pod: " + esc(titleOf(await messages(origin), rec.msg, "pl"))}</h1>
<p class="m">${esc(rec.name || "(bez imienia)")} · ${esc(rec.email)} · ${esc(rec.lang)} · ${esc(rec.created.slice(0, 16).replace("T", " "))} · ${esc(state)}</p>
<div class="q">${esc(rec.text)}</div>
<form method="POST">${hidden}${rec.vis === "public" && rec.status !== "published" ? '<button class="go" name="action" value="publish">Opublikuj</button>' : ""}
<button class="no" name="action" value="delete">Usuń</button></form>
<p class="m"><a href="/news/#msg-${esc(rec.msg)}">Zobacz na stronie</a> · <a href="/news/admin/">Wszystkie komentarze ›</a></p>`);
  }

  // ----- stop e-mails -----
  if (path === "/api/comments/unsub") {
    let p = Object.fromEntries(url.searchParams);
    if (req.method === "POST") { try { p = await body(req); } catch { p = {}; } }
    const id = String(p.id || ""), sig = String(p.sig || "");
    if (!sigOk("unsub", id, sig)) return page("Link", "<h1>This link does not work.</h1>");
    const rec = await getOne(store, id);
    if (req.method === "POST") {
      if (rec) { const all = await listMsg(store, rec.msg), e = String(rec.email).toLowerCase();
        for (const r of all) if (String(r.email).toLowerCase() === e && r.notify) { r.notify = false; await store.setJSON("c/" + r.id, r); } }
      return page("OK", "<h1>OK ✓</h1><p>No more e-mails · Geen e-mails meer · Nie wyślemy więcej maili · Писем больше не будет</p>");
    }
    return page("E-mail", `<h1>Stop e-mails?</h1><p>No more e-mails about new comments under this message.<br>Geen e-mails meer over nieuwe reacties.<br>
Bez maili o nowych komentarzach pod tą wiadomością.<br>Больше не присылать письма о новых комментариях.</p>
<form method="POST"><input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="sig" value="${esc(sig)}"><button class="go">OK</button></form>`);
  }

  // ----- admin -----
  if (path === "/api/comments/admin") {
    if (!adminOk(req)) return json({ error: "token" }, 401);
    if (req.method === "GET") {
      const out = [];
      const { blobs } = await store.list({ prefix: "c/" });
      for (const x of blobs) { const r = await store.get(x.key, { type: "json" }); if (r) out.push(r); }
      out.sort((a, b) => (a.created < b.created ? 1 : -1));
      return json({ comments: out, mail: !!(process.env.BREVO_API_KEY && process.env.BREVO_SENDER) });
    }
    if (req.method === "POST") {
      let b; try { b = await body(req); } catch { return json({ error: "bad request" }, 400); }
      let rec = await getOne(store, String(b.id || ""));
      if (!rec) return json({ error: "not found" }, 404);
      if (b.action === "delete") { await store.delete("c/" + rec.id); return json({ ok: true }); }
      if (b.action === "publish") { rec = await publish(store, origin, rec); return json({ ok: true, comment: rec }); }
      if (b.action === "hide") { if (rec.vis === "public") { rec.status = "pending"; await store.setJSON("c/" + rec.id, rec); } return json({ ok: true, comment: rec }); }
      if (b.action === "reply") {
        const reply = clip(b.reply, 2000);
        rec.reply = reply; rec.replyAt = reply ? new Date().toISOString() : "";
        await store.setJSON("c/" + rec.id, rec);
        let mailed = false;
        if (reply && b.mail !== false) {
          const lang = LANGS.includes(rec.lang) ? rec.lang : "en";
          mailed = await sendMail(rec.email, L("replySubj", lang), [
            { text: L("replyHead", lang) }, { text: reply }, { text: "› " + rec.text.slice(0, 400) },
            { text: L("open", lang), href: origin + "/news/?lang=" + lang + "#msg-" + rec.msg }, { text: L("sign", lang) },
          ]);
        }
        return json({ ok: true, mailed, comment: rec });
      }
      return json({ error: "action" }, 400);
    }
  }
  return json({ error: "not found" }, 404);
};
