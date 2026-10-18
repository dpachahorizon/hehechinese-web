/* héhéChinese service worker — home-screen app + push notifications.

   What it does on purpose, and what it does not:
   - fetch: only page navigations (network first; a small offline page when there is no connection).
     Audio, pictures and scripts are NOT touched: Safari loads audio with Range requests and a
     service worker in the middle can break playback. The browser cache (_headers) does that job.
   - push: shows the notification sent by /api/push/send ({title, body, url, tag}).
   - notificationclick: closes it and opens / focuses the app on the notification's url.
   - pushsubscriptionchange: subscribes again and tells the server (it keeps the language).
   This file must stay at the site root (scope "/") and is never cached (_headers). */
"use strict";

var SW_VERSION = "hh-sw-1";

self.addEventListener("install", function(){ self.skipWaiting(); });

self.addEventListener("activate", function(event){
  event.waitUntil((async function(){
    try { if(self.registration.navigationPreload) await self.registration.navigationPreload.enable(); } catch(e){}
    await self.clients.claim();
  })());
});

var OFFLINE_HTML = '<!DOCTYPE html><html><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1"><title>héhéChinese</title>' +
  '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#E9F1F8;color:#16324F;' +
  'font:600 1.05rem/1.5 "Baloo 2","Nunito",system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box}' +
  'p{margin:.2em 0}b{font-size:2.4rem;display:block;margin-bottom:.3em}button{margin-top:1em;font:inherit;border:0;border-radius:999px;' +
  'background:#16324F;color:#fff;padding:10px 22px}</style></head><body><div><b>📶</b>' +
  '<p>No internet connection.</p><p>Geen internetverbinding.</p><p>Brak połączenia z internetem.</p><p>Нет подключения к интернету.</p>' +
  '<button onclick="location.reload()">↻</button></div></body></html>';

self.addEventListener("fetch", function(event){
  var req = event.request;
  if(req.mode !== "navigate" || req.method !== "GET") return;   // everything else: browser as usual
  event.respondWith((async function(){
    try {
      var pre = await event.preloadResponse;
      if(pre) return pre;
      return await fetch(req);
    } catch(e){
      return new Response(OFFLINE_HTML, {status: 503, headers: {"Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store"}});
    }
  })());
});

function sameOriginUrl(u){
  var url;
  try { url = new URL(u || "/", self.location.origin); } catch(e){ url = new URL("/", self.location.origin); }
  if(url.origin !== self.location.origin) url = new URL("/", self.location.origin);
  return url;
}

self.addEventListener("push", function(event){
  var d = {};
  try { d = event.data ? event.data.json() : {}; }
  catch(e){ try { d = {body: event.data.text()}; } catch(e2){} }
  var title = d.title || "héhéChinese";
  var opts = {
    body: d.body || "",
    icon: "/icons/hh2-192.png",
    badge: "/icons/hh2-badge-96.png",
    data: {url: d.url || "/"}
  };
  if(d.tag){ opts.tag = d.tag; opts.renotify = true; }
  if(d.lang) opts.lang = d.lang;
  event.waitUntil(self.registration.showNotification(title, opts));
});

self.addEventListener("notificationclick", function(event){
  event.notification.close();
  var url = sameOriginUrl(event.notification.data && event.notification.data.url);
  url.searchParams.set("source", "push");
  var target = url.href;
  event.waitUntil((async function(){
    var list = [];
    try { list = await self.clients.matchAll({type: "window", includeUncontrolled: true}); } catch(e){}
    for(var i = 0; i < list.length; i++){
      var c = list[i];
      try {
        if(new URL(c.url).origin !== self.location.origin) continue;
        var f = await c.focus();
        var w = f || c;
        if(w.url !== target && "navigate" in w){
          try { await w.navigate(target); } catch(e){ return self.clients.openWindow(target); }
        }
        return;
      } catch(e){}
    }
    return self.clients.openWindow(target);
  })());
});

function keyBytes(b64){
  var pad = "=".repeat((4 - b64.length % 4) % 4);
  var raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  var out = new Uint8Array(raw.length);
  for(var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

self.addEventListener("pushsubscriptionchange", function(event){
  event.waitUntil((async function(){
    var oldEndpoint = event.oldSubscription ? event.oldSubscription.endpoint : "";
    var sub = event.newSubscription;
    if(!sub){
      var r = await fetch("/api/push/key");
      var k = (await r.json()).key;
      sub = await self.registration.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: keyBytes(k)});
    }
    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({subscription: sub.toJSON(), oldEndpoint: oldEndpoint, via: "sw"})
    });
  })());
});
