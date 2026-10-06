/* Site language: English, Dutch or Polish. Chinese, pinyin and audio never change.
   Choice order: ?lang=xx in the link → the visitor's last choice → phone/browser
   language → Dutch (the class is in a Dutch school).

   Static text:  <span data-en="…" data-nl="…" data-pl="…">…</span>
                 (add data-html to set innerHTML instead of textContent;
                  data-aria-en/-nl/-pl set aria-label)
   Scripts:      HH.lang, HH.t({en,nl,pl} | "same for all"), HH.on(fn) → fn(lang) after every switch.
   The switcher (EN · NL · PL) is added to every page, fixed top-right. */
(function(){
  "use strict";
  var LANGS = ["en", "nl", "pl"], KEY = "hh-lang", listeners = [];

  function valid(l){ l = String(l || "").slice(0, 2).toLowerCase(); return LANGS.indexOf(l) >= 0 ? l : ""; }
  function store(l){ try { localStorage.setItem(KEY, l); } catch(e){} }
  function pick(){
    var q = "";
    try { var m = /[?&]lang=([a-z]{2})/i.exec(location.search); if(m) q = valid(m[1]); } catch(e){}
    if(q){ store(q); return q; }
    try { var s = valid(localStorage.getItem(KEY)); if(s) return s; } catch(e){}
    var nav = [];
    try { nav = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language]; } catch(e){}
    for(var i = 0; i < nav.length; i++){ var n = valid(nav[i]); if(n) return n; }
    return "nl";
  }

  var HH = window.HH = { LANGS: LANGS, lang: pick() };

  HH.t = function(v){
    if(v == null) return "";
    if(typeof v !== "object") return String(v);
    return v[HH.lang] != null && v[HH.lang] !== "" ? v[HH.lang] : (v.en != null ? v.en : "");
  };
  HH.on = function(fn){ listeners.push(fn); };
  HH.reset = function(){ listeners.length = 0; };   // a page that swaps its content in place (pinyin cards)
  HH.apply = function(){ applyStatic(); };           // re-translate freshly inserted [data-en] text

  function applyStatic(){
    try { document.documentElement.lang = HH.lang; } catch(e){}
    var els = document.querySelectorAll("[data-en]");
    for(var i = 0; i < els.length; i++){
      var el = els[i], v = el.getAttribute("data-" + HH.lang);
      if(v == null) v = el.getAttribute("data-en");
      if(el.hasAttribute("data-html")) el.innerHTML = v; else el.textContent = v;
    }
    var as = document.querySelectorAll("[data-aria-en]");
    for(var j = 0; j < as.length; j++){
      var a = as[j], w = a.getAttribute("data-aria-" + HH.lang) || a.getAttribute("data-aria-en");
      a.setAttribute("aria-label", w);
    }
    var bs = document.querySelectorAll(".langs button");
    for(var k = 0; k < bs.length; k++) bs[k].setAttribute("aria-pressed", String(bs[k].getAttribute("data-l") === HH.lang));
  }

  HH.set = function(l){
    l = valid(l); if(!l || l === HH.lang) return;
    HH.lang = l; store(l);
    try {   // keep a shared ?lang= link in step with the choice
      if(/[?&]lang=/.test(location.search))
        history.replaceState(null, "", location.pathname + location.search.replace(/([?&]lang=)[a-z]{2}/i, "$1" + l) + location.hash);
    } catch(e){}
    applyStatic();
    for(var i = 0; i < listeners.length; i++){ try { listeners[i](l); } catch(e){} }
  };

  function addSwitcher(){
    if(document.querySelector(".langs")) return;
    var css = document.createElement("style");
    css.textContent =
      ".langs{position:fixed;top:12px;right:12px;z-index:50;display:flex;gap:2px;padding:3px;border-radius:999px;" +
      "background:rgba(255,255,255,.94);border:2px solid #CFDEEA;box-shadow:0 4px 14px rgba(22,50,79,.12);" +
      "-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}" +
      ".langs button{font:700 .85rem/1 \"Baloo 2\",system-ui,sans-serif;letter-spacing:.04em;border:0;background:transparent;" +
      "color:#5A748C;padding:9px 11px;border-radius:999px;cursor:pointer;min-width:40px}" +
      ".langs button:hover{color:#16324F}" +
      ".langs button[aria-pressed=\"true\"]{background:#16324F;color:#fff}" +
      ".langs button:focus-visible{outline:3px solid #FFD76B;outline-offset:2px}" +
      "body{padding-top:64px!important}" +
      "@media (min-width:900px){body{padding-top:40px!important}}";
    document.head.appendChild(css);
    var nav = document.createElement("nav");
    nav.className = "langs";
    nav.setAttribute("aria-label", "Language · Taal · Język");
    var names = { en: "English", nl: "Nederlands", pl: "Polski" };
    LANGS.forEach(function(l){
      var b = document.createElement("button");
      b.type = "button"; b.setAttribute("data-l", l); b.setAttribute("lang", l);
      b.setAttribute("title", names[l]); b.setAttribute("aria-label", names[l]);
      b.textContent = l.toUpperCase();
      b.addEventListener("click", function(){ HH.set(l); });
      nav.appendChild(b);
    });
    document.body.appendChild(nav);
  }

  function boot(){ try { addSwitcher(); } catch(e){} applyStatic(); }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  try { document.documentElement.lang = HH.lang; } catch(e){}
})();

/* Visitor statistics — Rybbit (no cookies, no IP stored; site "héhéChinese", id 17724).
   Loaded from here because every page already loads lang.js. Only on the real domain, never in previews.
   Card changes on /pinyin/ (history.pushState) count as page views — "SPA navigation" is on in Rybbit.
   HH.track(name, props) sends a custom event; it silently does nothing if Rybbit is blocked. */
(function(){
  "use strict";
  var HH = window.HH || (window.HH = {});
  HH.track = function(name, props){ try { if(window.rybbit && rybbit.event) rybbit.event(name, props || {}); } catch(e){} };
  try {
    if(!/(^|\.)hehechinese\.com$/.test(location.hostname)) return;
    var s = document.createElement("script");
    s.src = "https://app.rybbit.io/api/script.js?siteId=17724";
    s.async = true;
    (document.head || document.documentElement).appendChild(s);
  } catch(e){}
})();
