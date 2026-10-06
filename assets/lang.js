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
    try { tidyCrumbs(); } catch(e){}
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

  /* One top bar on every page:  [logo héhéChinese] = home (not shown on the home page) · EN NL PL on the right.
     The old small "← héhéChinese" link inside each page is removed, and the section link that stays
     ("吃和喝 · This week's theme", "拼音 · Pinyin") becomes a clear "‹ back" button above the title. */
  var HOME_TXT = { en: "Home", nl: "Start", pl: "Start" };
  function isHome(){ return /^\/(index\.html)?$/.test(location.pathname); }
  function tidyCrumbs(){
    var cs = document.querySelectorAll("a.crumb");
    for(var i = 0; i < cs.length; i++){
      if(cs[i].querySelector('img[src*="logo-mark"]')) cs[i].parentNode.removeChild(cs[i]);
      else cs[i].classList.add("back");
    }
    var h = document.querySelector(".sitebar .home-lab");
    if(h) h.textContent = HOME_TXT[HH.lang] || HOME_TXT.en;
  }
  function addSwitcher(){
    if(document.querySelector(".sitebar")) return;
    var css = document.createElement("style");
    css.textContent =
      ".sitebar{position:fixed;top:0;left:0;right:0;z-index:50;display:flex;align-items:center;gap:10px;padding:10px 12px;" +
      "background:rgba(255,255,255,.92);border-bottom:2px solid #CFDEEA;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}" +
      ".sitebar .home{display:inline-flex;align-items:center;gap:8px;text-decoration:none;color:#16324F;" +
      "font:600 1rem/1 \"Baloo 2\",system-ui,sans-serif;padding:6px 14px 6px 6px;border:2px solid #CFDEEA;border-radius:999px;background:#fff}" +
      ".sitebar .home:hover{border-color:#9EBBD2}" +
      ".sitebar .home img{width:28px;height:28px;display:block}" +
      ".sitebar .home b{font-weight:700}" +
      ".sitebar .home-lab{font-size:.78rem;color:#5A748C;font-weight:600;border-left:2px solid #CFDEEA;padding-left:8px}" +
      ".langs{margin-left:auto;display:flex;gap:2px;padding:3px;border-radius:999px;background:#fff;border:2px solid #CFDEEA}" +
      ".langs button{font:700 .85rem/1 \"Baloo 2\",system-ui,sans-serif;letter-spacing:.04em;border:0;background:transparent;" +
      "color:#5A748C;padding:9px 11px;border-radius:999px;cursor:pointer;min-width:40px}" +
      ".langs button:hover{color:#16324F}" +
      ".langs button[aria-pressed=\"true\"]{background:#16324F;color:#fff}" +
      ".langs button:focus-visible,.sitebar .home:focus-visible,a.crumb.back:focus-visible{outline:3px solid #FFD76B;outline-offset:2px}" +
      "a.crumb.back{display:inline-flex!important;align-items:center;gap:.35em;margin:0 0 12px!important;padding:7px 16px 7px 12px;" +
      "border:2px solid #CFDEEA;border-radius:999px;background:#fff;color:#16324F!important;font-size:.95rem!important;font-weight:700!important;text-decoration:none}" +
      "a.crumb.back::before{content:\"\\2039\";font-size:1.3em;line-height:.8;margin-right:.1em}" +
      "a.crumb.back:hover{border-color:#9EBBD2}" +
      "body{padding-top:84px!important}" +
      "@media (max-width:420px){.sitebar .home-lab{display:none}.sitebar .home{padding-right:12px}}";
    document.head.appendChild(css);
    var bar = document.createElement("div");
    bar.className = "sitebar";
    if(!isHome()){
      var a = document.createElement("a");
      a.className = "home"; a.href = "/";
      a.innerHTML = '<img src="/img/logo-mark.png" alt="" width="28" height="28"><span><b>héhé</b>Chinese</span><span class="home-lab"></span>';
      a.setAttribute("aria-label", "héhéChinese — home");
      bar.appendChild(a);
    }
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
    bar.appendChild(nav);
    document.body.insertBefore(bar, document.body.firstChild);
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
