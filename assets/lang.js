/* Site language: English, Dutch, Polish or Russian. Chinese, pinyin and audio never change.
   Choice order: ?lang=xx in the link → the visitor's last choice → phone/browser
   language → Dutch (the class is in a Dutch school).

   Static text:  <span data-en="…" data-nl="…" data-pl="…" data-ru="…">…</span>
                 (add data-html to set innerHTML instead of textContent;
                  data-aria-en/-nl/-pl/-ru set aria-label)
   Scripts:      HH.lang, HH.t({en,nl,pl,ru} | "same for all"); a missing or empty language falls back to English, HH.on(fn) → fn(lang) after every switch.
   The switcher (EN · NL · PL · RU) is added to every page, fixed top-right. */
(function(){
  "use strict";
  var LANGS = ["en", "nl", "pl", "ru"], KEY = "hh-lang", listeners = [];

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

  /* One top bar on every page:  [logo héhéChinese] = home (on the home page too, without the "Home" label) · EN NL PL RU on the right.
     The old small "← héhéChinese" link inside each page is removed, and the section link that stays
     ("吃和喝 · This week's theme", "拼音 · Pinyin") becomes a clear "‹ back" button above the title. */
  var HOME_TXT = { en: "Home", nl: "Start", pl: "Start", ru: "Главная" };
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
      "font:600 1rem/1 \"Baloo 2\",\"Nunito\",system-ui,sans-serif;padding:6px 14px 6px 6px;border:2px solid #CFDEEA;border-radius:999px;background:#fff}" +
      ".sitebar .home:hover{border-color:#9EBBD2}" +
      ".sitebar .home img{width:28px;height:28px;display:block}" +
      ".sitebar .home b{font-weight:700}" +
      ".sitebar .home-lab{font-size:.78rem;color:#5A748C;font-weight:600;border-left:2px solid #CFDEEA;padding-left:8px}" +
      ".sitebar .home.on-home{border-color:transparent;background:transparent;padding:4px 6px 4px 2px}.sitebar .home.on-home .home-lab{display:none}" +
      "@media (min-width:421px){.sitebar .home.on-home{font-size:1.2rem}.sitebar .home.on-home img{width:36px;height:36px}}" +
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
      "@media (max-width:420px){.sitebar .home-lab{display:none}.sitebar .home{padding-right:12px}}" +
      "@media (max-width:400px){.langs button{padding:9px 7px;min-width:34px}}" +
      "@media (max-width:340px){.sitebar{gap:6px;padding:10px 8px}.langs button{padding:9px 5px;min-width:31px}}";
    document.head.appendChild(css);
    var bar = document.createElement("div");
    bar.className = "sitebar";
    var a = document.createElement("a");
    a.className = "home" + (isHome() ? " on-home" : ""); a.href = "/";
    a.innerHTML = '<img src="/img/logo-mark.png" alt="" width="28" height="28"><span><b>héhé</b>Chinese</span><span class="home-lab"></span>';
    a.setAttribute("aria-label", "héhéChinese — home");
    bar.appendChild(a);
    var nav = document.createElement("nav");
    nav.className = "langs";
    nav.setAttribute("aria-label", "Language · Taal · Język · Язык");
    var names = { en: "English", nl: "Nederlands", pl: "Polski", ru: "Русский" };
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

/* Home-screen app + notifications: assets/app.js (service worker, install, push; the visible part only on
   the home page). Loaded from here because every page already loads lang.js. Chrome may fire
   beforeinstallprompt before app.js arrives, so the event is caught here and kept in HH._bip. */
(function(){
  "use strict";
  var HH = window.HH || (window.HH = {});
  try {
    window.addEventListener("beforeinstallprompt", function(e){
      try { e.preventDefault(); } catch(x){}
      HH._bip = e;
      try { if(HH._onbip) HH._onbip(e); } catch(x){}
    });
  } catch(e){}
  try {
    var s = document.createElement("script");
    s.src = "/assets/app.js?v=1";
    s.async = true;
    (document.head || document.documentElement).appendChild(s);
  } catch(e){}
})();

/* "✏️ Translation mistake?" — a small link at the bottom of every page (not on the tiles, so children
   don't tap it). It opens a box listing the words and texts of THIS page in the current language; a parent
   picks one and types how it should be. Page + language are added by themselves. No e-mail, no personal data.
   Sent to Netlify Forms (form "tlumaczenie"). Netlify only accepts forms it found in static HTML at deploy:
   the hidden twin of this form lives at the bottom of /index.html — keep the field names in sync. */
(function(){
  "use strict";
  var HH = window.HH || {};
  var T = {
    link:   {en:"✏️ Spot a translation mistake?", nl:"✏️ Fout in de vertaling?", pl:"✏️ Błąd w tłumaczeniu?", ru:"✏️ Ошибка в переводе?"},
    title:  {en:"Suggest a better translation", nl:"Stel een betere vertaling voor", pl:"Zaproponuj lepsze tłumaczenie", ru:"Предложите лучший перевод"},
    which:  {en:"Which word or text?", nl:"Welk woord of welke tekst?", pl:"Które słowo lub tekst?", ru:"Какое слово или текст?"},
    other:  {en:"Other text on this page", nl:"Andere tekst op deze pagina", pl:"Inny tekst na tej stronie", ru:"Другой текст на этой странице"},
    now:    {en:"Now it says:", nl:"Nu staat er:", pl:"Teraz jest:", ru:"Сейчас написано:"},
    should: {en:"How should it be?", nl:"Hoe moet het zijn?", pl:"Jak powinno być?", ru:"Как должно быть?"},
    who:    {en:"Your name (optional)", nl:"Je naam (niet verplicht)", pl:"Twoje imię (opcjonalnie)", ru:"Ваше имя (необязательно)"},
    note:   {en:"No e-mail needed. Please don't write personal details.", nl:"Geen e-mail nodig. Schrijf geen persoonlijke gegevens.", pl:"Nie trzeba e-maila. Nie wpisuj danych osobowych.", ru:"Почта не нужна. Пожалуйста, не пишите личные данные."},
    send:   {en:"Send", nl:"Versturen", pl:"Wyślij", ru:"Отправить"},
    cancel: {en:"Cancel", nl:"Annuleren", pl:"Anuluj", ru:"Отмена"},
    thanks: {en:"Thank you! We'll fix it soon.", nl:"Dank je! We passen het snel aan.", pl:"Dziękujemy! Wkrótce poprawimy.", ru:"Спасибо! Скоро исправим."},
    fail:   {en:"Could not send. Please try again later.", nl:"Versturen lukte niet. Probeer het later opnieuw.", pl:"Nie udało się wysłać. Spróbuj później.", ru:"Не удалось отправить. Попробуйте позже."},
    close:  {en:"Close", nl:"Sluiten", pl:"Zamknij", ru:"Закрыть"}
  };
  function t(v){ return HH.t ? HH.t(v) : v.en; }
  function txt(el){ return el ? String(el.textContent || "").replace(/\s+/g, " ").trim() : ""; }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }

  /* Everything the visitor can read on this page right now, in the current language. */
  function items(){
    var out = [], seen = {};
    function add(zh, tr){
      tr = String(tr || "").replace(/\s+/g, " ").trim(); zh = String(zh || "").trim();
      if(!tr || tr.length > 300) return;
      var k = zh + "|" + tr; if(seen[k]) return; seen[k] = 1;
      out.push({zh: zh, tr: tr});
    }
    var i, n, el;
    n = document.querySelectorAll(".tile");
    for(i = 0; i < n.length; i++) add(txt(n[i].querySelector(".hanzi")), txt(n[i].querySelector(".en")));
    n = document.querySelectorAll(".line");
    for(i = 0; i < n.length; i++){
      el = n[i].querySelector(".tr, .en-s"); if(!el) continue;
      var py = el.querySelector(".py"), tr = txt(el); if(py) tr = tr.slice(txt(py).length);
      add(txt(n[i].querySelector(".zh")), tr);
    }
    n = document.querySelectorAll(".card, .tlink, .hw");
    for(i = 0; i < n.length; i++) add(txt(n[i].querySelector(".zh")), [txt(n[i].querySelector(".t")), txt(n[i].querySelector(".s"))].filter(Boolean).join(" · "));
    n = document.querySelectorAll(".filt, .poster-block h3");
    for(i = 0; i < n.length; i++) add(txt(n[i].querySelector(".cjk")), txt(n[i]).replace(txt(n[i].querySelector(".cjk")), ""));
    n = document.querySelectorAll("[data-en]");
    for(i = 0; i < n.length; i++) if(!n[i].closest(".hh-fixbox, .hh-fix")) add("", txt(n[i]));
    return out;
  }

  var css = ".hh-fix{max-width:1080px;margin:28px auto 0;text-align:center;font:600 .85rem/1.4 \"Baloo 2\",\"Nunito\",system-ui,sans-serif}" +
    ".hh-fix button{appearance:none;border:0;background:none;color:#5A748C;cursor:pointer;font:inherit;text-decoration:underline;text-underline-offset:3px;padding:6px 10px}" +
    ".hh-fix button:hover{color:#16324F}" +
    ".hh-fixbg{position:fixed;inset:0;z-index:60;background:rgba(22,50,79,.45);display:flex;align-items:center;justify-content:center;padding:16px}" +
    ".hh-fixbox{background:#fff;color:#16324F;border-radius:20px;max-width:440px;width:100%;max-height:92vh;overflow:auto;padding:20px;box-shadow:0 12px 40px rgba(22,50,79,.3);" +
    "font:500 1rem/1.4 \"Baloo 2\",\"Nunito\",system-ui,sans-serif}" +
    ".hh-fixbox h2{margin:0 0 12px;font-size:1.2rem}" +
    ".hh-fixbox label{display:block;font-weight:700;font-size:.9rem;margin:12px 0 4px}" +
    ".hh-fixbox select,.hh-fixbox textarea,.hh-fixbox input{width:100%;box-sizing:border-box;font:500 1rem/1.3 \"Baloo 2\",\"Nunito\",\"Noto Sans SC\",system-ui,sans-serif;" +
    "border:2px solid #CFDEEA;border-radius:12px;padding:8px 10px;color:#16324F;background:#fff}" +
    ".hh-fixbox textarea{min-height:64px;resize:vertical}" +
    ".hh-fixbox .now{margin:6px 0 0;font-size:.9rem;color:#5A748C}" +
    ".hh-fixbox .note{font-size:.8rem;color:#5A748C;margin:10px 0 0}" +
    ".hh-fixbox .row{display:flex;gap:8px;justify-content:flex-end;margin-top:16px}" +
    ".hh-fixbox .row button{font:700 .95rem/1 \"Baloo 2\",\"Nunito\",system-ui,sans-serif;border-radius:999px;padding:11px 18px;cursor:pointer;border:2px solid #CFDEEA;background:#fff;color:#16324F}" +
    ".hh-fixbox .row .go{background:#16324F;border-color:#16324F;color:#fff}" +
    ".hh-fixbox .row .go[disabled]{opacity:.5;cursor:default}" +
    ".hh-fixbox .msg{margin:14px 0 0;font-weight:700}" +
    ".hh-fixbox .hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}";

  function open(){
    var list = items();
    var bg = document.createElement("div");
    bg.className = "hh-fixbg";
    var opts = list.map(function(it, i){
      var lab = (it.zh ? it.zh + " · " : "") + it.tr;
      if(lab.length > 70) lab = lab.slice(0, 68) + "…";
      return '<option value="' + i + '">' + esc(lab) + '</option>';
    }).join("");
    bg.innerHTML = '<form class="hh-fixbox" role="dialog" aria-modal="true" aria-labelledby="hh-fix-h">' +
      '<h2 id="hh-fix-h">' + esc(t(T.title)) + '</h2>' +
      '<label for="hh-fix-item">' + esc(t(T.which)) + '</label>' +
      '<select id="hh-fix-item">' + opts + '<option value="other">' + esc(t(T.other)) + '</option></select>' +
      '<p class="now"></p>' +
      '<label for="hh-fix-new">' + esc(t(T.should)) + '</label>' +
      '<textarea id="hh-fix-new" required></textarea>' +
      '<label for="hh-fix-who">' + esc(t(T.who)) + '</label>' +
      '<input id="hh-fix-who" type="text" maxlength="60" autocomplete="off">' +
      '<p class="hp"><label>Leave empty <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>' +
      '<p class="note">' + esc(t(T.note)) + '</p>' +
      '<div class="row"><button type="button" class="no">' + esc(t(T.cancel)) + '</button>' +
      '<button type="submit" class="go">' + esc(t(T.send)) + '</button></div>' +
      '<p class="msg" role="status"></p></form>';
    document.body.appendChild(bg);
    var f = bg.querySelector("form"), sel = f.querySelector("select"), now = f.querySelector(".now"),
        ta = f.querySelector("textarea"), who = f.querySelector("#hh-fix-who"), go = f.querySelector(".go"),
        no = f.querySelector(".no"), msg = f.querySelector(".msg");
    function shut(){ try { document.removeEventListener("keydown", onKey); bg.parentNode.removeChild(bg); } catch(e){} }
    function onKey(e){ if(e.key === "Escape") shut(); }
    function showNow(){
      var it = list[+sel.value];
      now.textContent = it ? t(T.now) + " " + it.tr : "";
      now.style.display = it ? "" : "none";
    }
    sel.addEventListener("change", showNow); showNow();
    no.addEventListener("click", shut);
    bg.addEventListener("click", function(e){ if(e.target === bg) shut(); });
    document.addEventListener("keydown", onKey);
    f.addEventListener("submit", function(e){
      e.preventDefault();
      var fix = ta.value.trim(); if(!fix){ ta.focus(); return; }
      var it = list[+sel.value] || {zh: "", tr: "(" + t(T.other) + ")"};
      var data = {
        "form-name": "tlumaczenie",
        "page": location.pathname + location.hash,
        "lang": HH.lang || "",
        "item": it.zh,
        "current": it.tr,
        "suggestion": fix,
        "who": who.value.trim(),
        "bot-field": f.querySelector('[name="bot-field"]').value
      };
      var body = Object.keys(data).map(function(k){ return encodeURIComponent(k) + "=" + encodeURIComponent(data[k]); }).join("&");
      go.disabled = true; msg.textContent = "";
      function failed(){ go.disabled = false; msg.textContent = t(T.fail); }
      try {
        fetch("/", {method: "POST", headers: {"Content-Type": "application/x-www-form-urlencoded"}, body: body})
          .then(function(r){
            if(!r.ok) return failed();
            try { if(HH.track) HH.track("translation_fix", {lang: data.lang, page: location.pathname}); } catch(e2){}
            f.innerHTML = '<h2>' + esc(t(T.thanks)) + '</h2><div class="row"><button type="button" class="go">' + esc(t(T.close)) + '</button></div>';
            f.querySelector(".go").addEventListener("click", shut);
          })
          .catch(failed);
      } catch(e3){ failed(); }
    });
    try { sel.focus(); } catch(e){}
  }

  function boot(){
    try {
      if(document.querySelector(".hh-fix")) return;
      var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
      var p = document.createElement("p"); p.className = "hh-fix";
      var b = document.createElement("button"); b.type = "button";
      // data-en/-nl/-pl/-ru: relabelled by applyStatic on every switch (survives HH.reset on pinyin cards)
      for(var k in T.link) b.setAttribute("data-" + k, T.link[k]);
      b.textContent = t(T.link);
      b.addEventListener("click", function(){ try { open(); } catch(e){} });
      p.appendChild(b); document.body.appendChild(p);
    } catch(e){}
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
