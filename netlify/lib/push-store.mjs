// Shared by the push functions: where subscriptions live and what a valid one looks like.
// Storage: Netlify Blobs. The production site (hehechinese.com) and every preview/branch deploy
// use separate stores, so testing on pwa--hehechinese.netlify.app never reaches real parents.
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";

const PROD_HOSTS = new Set(["hehechinese.com", "www.hehechinese.com"]);

export function storeName(req) {
  let host = "";
  try { host = new URL(req.url).hostname; } catch {}
  return PROD_HOSTS.has(host) ? "push-subs" : "push-subs-preview";
}

export function openStore(req) {
  if (globalThis.__HH_TEST_STORE__) return globalThis.__HH_TEST_STORE__(storeName(req));   // tests only
  return getStore({ name: storeName(req), consistency: "strong" });
}

export const idOf = (endpoint) => createHash("sha256").update(String(endpoint)).digest("hex").slice(0, 32);

// Only real push services: the send function POSTs to these URLs, so nothing else may be stored.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.apple\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];

export function validEndpoint(ep) {
  if (typeof ep !== "string" || ep.length > 1024) return false;
  let u; try { u = new URL(ep); } catch { return false; }
  return u.protocol === "https:" && PUSH_HOSTS.some((re) => re.test(u.hostname));
}

const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;
export function validKeys(k) {
  return !!k && typeof k.p256dh === "string" && typeof k.auth === "string" &&
    k.p256dh.length >= 80 && k.p256dh.length <= 100 && B64URL.test(k.p256dh) &&
    k.auth.length >= 16 && k.auth.length <= 32 && B64URL.test(k.auth);
}

const pick = (v, list, dflt) => (list.includes(v) ? v : dflt);
export const clean = {
  lang: (v) => pick(v, ["en", "nl", "pl", "ru"], "en"),
  platform: (v) => pick(v, ["ios", "android", "desktop"], "other"),
  browser: (v) => pick(v, ["safari", "chrome", "samsung", "edge", "firefox", "wechat", "inapp", "other"], "other"),
  mode: (v) => pick(v, ["app", "tab"], "tab"),
};

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
