/* Site language: English, Dutch, Polish or Russian. Chinese, pinyin and audio never change.
   Choice order: ?lang=xx in the link → the visitor's last choice → phone/browser
   language → Dutch (the class is in a Dutch school).

   Static text:  <span data-en="…" data-nl="…" data-pl="…" data-ru="…">…</span>
                 (add data-html to set innerHTML instead of textContent;
                  data-aria-en/-nl/-pl/-ru set aria-label)
   Scripts:      HH.lang, HH.t({en,nl,pl,ru} | "same for all"); a missing or empty language falls back to English, HH.on(fn) → fn(lang) after every switch.
   The switcher is added to every page, fixed top-right: closed = name of the current language, a tap slides open all four. */
(function(){
  "use strict";
  // Noto Sans SC: assets/fonts-sc.css (~185 KB of @font-face rules, HeHeChinese/05-serwis-www/build-fonts.py) is added here as a
  // stylesheet inserted by script, which does not hold up the first paint the way a <link> in the <head> does (paczka seo-2, 24 Oct 2026).
  // Until it arrives Chinese shows in the system font, then switches to Noto Sans SC like every font-display: swap font.
  try {
    if(!document.querySelector('link[href^="/assets/fonts-sc.css"]')){
      var fsc = document.createElement("link"); fsc.rel = "stylesheet"; fsc.href = "/assets/fonts-sc.css?v=1"; document.head.appendChild(fsc);
    }
    // Since paczka seo-3 (24 Oct 2026) fonts.css and fonts-sc.css hold only the characters of the site (build-fonts.py --site);
    // fonts-rest.css brings the original slices for any other character (an AI answer…) once the page has loaded.
    var rest = function(){
      if(document.querySelector('link[href^="/assets/fonts-rest.css"]')) return;
      var fr = document.createElement("link"); fr.rel = "stylesheet"; fr.href = "/assets/fonts-rest.css?v=1"; document.head.appendChild(fr);
    };
    var later = function(){ setTimeout(function(){ (window.requestIdleCallback || function(f){ f(); })(rest); }, 1500); };
    if(document.readyState === "complete") later(); else window.addEventListener("load", later);
  } catch(e){}
  // The room for the top bar and the look of the "‹" back button, from the very start (paczka seo-2, 24 Oct 2026). The bar and the
  // buttons are drawn on DOMContentLoaded, which waits for the scripts at the bottom of a page; on a slow phone the page was painted
  // before that and then everything jumped 84 px down (Lighthouse: layout shift 0.16 on lesson pages). Every a.crumb becomes a back
  // button in tidyCrumbs() (the one with the logo is removed), so the rules apply to a.crumb as soon as it is parsed ("html a.crumb.crumb":
  // this style comes before the page's own CSS, so it is one step more specific than the a.crumb.back it replaces).
  try {
    var early = document.createElement("style");
    early.textContent =
      "body{padding-top:84px!important}" +
      "html a.crumb.crumb:has(img[src*=\"logo-mark\"]){display:none!important}" +
      "html a.crumb.crumb{display:inline-flex!important;align-items:center;gap:.35em;margin:0 0 12px!important;padding:7px 16px 7px 12px;" +
      "border:2px solid #CFDEEA;border-radius:999px;background:#fff;color:#16324F!important;font-size:.95rem!important;font-weight:700!important;text-decoration:none}" +
      "html a.crumb.crumb::before{content:\"\\2039\";font-size:1.3em;line-height:.8;margin-right:.1em}";
    document.head.appendChild(early);
  } catch(e){}
  /* Since paczka „jezyki” (26 Oct 2026) every language has its own addresses: English without a prefix (/books/x/l3/),
     the others with one (/nl/books/x/l3/, /pl/…, /ru/…), each page written in its language by
     HeHeChinese/05-serwis-www/seo/build-lang.py. So the language of a page is the language of its address — never the stored
     choice, never the phone. What the visitor chose is still kept (hh-lang + hh-lang-picked) and decides where they land:
     - chose a language themselves (switcher, or a choice stored before 26 Oct) and opened a page in another one → this script
       moves them to their own version at once (location.replace; robots have no localStorage and never see it);
     - language only guessed from the phone → nobody is moved: the golden ring on the switcher plus a bubble with one line in
       the phone's language ("Deze pagina in het Nederlands ›") that leads to that version (max. 3 visits).
     Never a move by navigator.language / Accept-Language. Old ?lang=xx links are sent on by the server (_redirects, 301);
     should one reach a page anyway, it is followed here. */
  var LANGS = ["en", "nl", "pl", "ru"], KEY = "hh-lang", listeners = [];
  var NAMES = { en: "English", nl: "Nederlands", pl: "Polski", ru: "Русский" };
  // the bubble for a visitor whose phone speaks another of our languages than the page (in THAT language)
  var GO_T = { en: "This page in English", nl: "Deze pagina in het Nederlands", pl: "Ta strona po polsku", ru: "Эта страница на русском" };
  // "picked" = the visitor chose a language themselves (switcher, the bubble) or came back with one stored earlier.
  var PICKED = "hh-lang-picked", HINTS = "hh-lang-hint", hadStored = false;
  try { hadStored = !!localStorage.getItem(KEY); } catch(e){}

  function valid(l){ l = String(l || "").slice(0, 2).toLowerCase(); return LANGS.indexOf(l) >= 0 ? l : ""; }
  function store(l){ try { localStorage.setItem(KEY, l); } catch(e){} }
  function stored(){ try { return valid(localStorage.getItem(KEY)); } catch(e){ return ""; } }
  function isPicked(){ try { return localStorage.getItem(PICKED) === "1" || hadStored; } catch(e){ return false; } }
  function guessed(){
    var nav = [];
    try { nav = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language]; } catch(e){}
    for(var i = 0; i < nav.length; i++){ var n = valid(nav[i]); if(n) return n; }
    return "";
  }
  var PFX = /^\/(nl|pl|ru)(?=\/|$)/;
  var pm = PFX.exec(location.pathname);

  var HH = window.HH = { LANGS: LANGS, lang: pm ? pm[1] : "en", path: pm ? (location.pathname.slice(3) || "/") : location.pathname };

  /* An address of the site in a language: HH.url("/books/x/") → "/nl/books/x/" on a Dutch page. Shared files (anything with a
     file extension, /assets/, /img/, audio, /print/, /ai/, /stats/ …) stay where they are — the mirror of shared() in build-lang.py. */
  var SHARED = /^\/(assets|img|fonts|stats|icons|audio|print|ai|native|netlify|\.netlify|api|podcast\/(ua|audio|img)|news\/admin|nl|pl|ru)(\/|$)/;   // /podcast/ has versions since 27 Oct 2026
  HH.url = function(p, l){
    l = l || HH.lang; p = String(p == null ? "" : p);
    if(l === "en" || p.charAt(0) !== "/" || p.charAt(1) === "/") return p;
    var path = p.split(/[?#]/)[0];
    if(SHARED.test(path) || /\.[^\/]*$/.test(path)) return p;
    return "/" + l + p;
  };
  // a relative address of a script ("audio/" + key, "../img/") as the absolute one of the English page: the same files serve
  // all four languages, and /nl/food/audio/ does not exist (paczka „jezyki”)
  HH.here = function(u){
    u = String(u == null ? "" : u);
    if(HH.lang === "en" || /^(\/|#|\?|[a-z][a-z0-9+.-]*:)/i.test(u)) return u;
    return HH.path.replace(/[^\/]*$/, "") + u;
  };
  // this page in another language: the <link rel="alternate" hreflang> of its head (build-lang.py), "" on a page without copies
  HH.alt = function(l){
    try {
      var a = document.querySelector('link[rel="alternate"][hreflang="' + l + '"]');
      if(!a) return "";
      var u = new URL(a.getAttribute("href"), location.href);
      var q = location.search.replace(/([?&])lang=[a-z]{2}(&|$)/i, function(m0, a1, a2){ return a2 ? a1 : ""; }).replace(/^&/, "?");
      return u.pathname + (q === "?" ? "" : q) + location.hash;
    } catch(e){ return ""; }
  };
  function go(l){ var u = HH.alt(l); if(u){ HH._leaving = true; try { location.replace(u); } catch(e){ location.href = u; } return true; } return false; }
  // entry: ?lang= in the link → that version; a language the visitor chose → their version
  try {
    var ql = /[?&]lang=([a-z]{2})/i.exec(location.search), qv = ql ? valid(ql[1]) : "";
    if(qv && qv !== HH.lang) go(qv);
    else if(qv){ try { var cu = HH.alt(qv); if(cu) history.replaceState(null, "", cu); } catch(e){} }    // ?lang= of this very page: dropped
    else if(isPicked() && stored() && stored() !== HH.lang) go(stored());
  } catch(e){}
  // back to a page kept in the browser's memory (bfcache) after a switch: same rule
  try { window.addEventListener("pageshow", function(ev){ if(ev.persisted && isPicked() && stored() && stored() !== HH.lang) go(stored()); }); } catch(e){}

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
    var cur = document.querySelector(".lsw .lname");
    if(cur) cur.textContent = NAMES[HH.lang];
  }

  HH.langName = function(){ return NAMES[HH.lang] || ""; };
  // the switcher: remember the choice and go to the same page in that language (keeping #hash); replace, not a new history
  // entry — the old in-place switch did not add one either. A page without copies (none so far) still switches in place.
  HH.set = function(l){
    l = valid(l); if(!l) return;
    store(l);
    try { localStorage.setItem(PICKED, "1"); } catch(e){}
    if(l === HH.lang || go(l)) return;
    HH.lang = l;
    applyStatic();
    for(var i = 0; i < listeners.length; i++){ try { listeners[i](l); } catch(e){} }
  };

  /* One top bar on every page:  [logo héhéChinese] = home (on the home page too, without the "Home" label) · EN NL PL RU on the right.
     The old small "← héhéChinese" link inside each page is removed, and the section link that stays
     ("吃和喝 · This week's theme", "拼音 · Pinyin") becomes a clear "‹ back" button above the title. */
  var HOME_TXT = { en: "Home", nl: "Start", pl: "Start", ru: "Главная" };
  function isHome(){ return /^\/(index\.html)?$/.test(HH.path); }
  function isNews(){ return /^\/news(\/|$)/.test(HH.path); }

  /* 和合中文 · News (/news/): messages from content.json → messages. Read ids in localStorage hh-msg-read (as in the old
     banner); the list of ids and titles is kept for the session (sessionStorage hh-news), so a page fetches content.json
     at most once per visit — the home page and /news/ hand over their own copy with HH.newsSet. A red badge on 和合中文
     counts unread messages on every page; on the home page a small tip under it names the newest unread one (max. 3 visits). */
  var SLOGAN = { en: "Kids learning Chinese – lesson by lesson.", nl: "Kinderen leren Chinees – les voor les.",
                 pl: "Dzieci uczą się chińskiego – lekcja po lekcji.", ru: "Дети учат китайский — урок за уроком." };
  var NEWS_T = { en: "News", nl: "Nieuws", pl: "Aktualności", ru: "Новости" };
  var UNREAD_T = { en: "unread: ", nl: "ongelezen: ", pl: "nieprzeczytane: ", ru: "непрочитанных: " };
  var READ_T = { en: "read it", nl: "lees het", pl: "przeczytaj", ru: "читать" };
  var MSGKEY = "hh-msg-read", NEWSKEY = "hh-news", TIPKEY = "hh-news-tip", tipDone = false, tipEl = null;
  HH.msgRead = function(){ try { return JSON.parse(localStorage.getItem(MSGKEY) || "[]") || []; } catch(e){ return []; } };
  HH.msgMark = function(id){
    try { var r = HH.msgRead(); if(r.indexOf(id) < 0){ r.push(id); localStorage.setItem(MSGKEY, JSON.stringify(r)); } } catch(e){}
    drawMid();
  };
  HH.newsList = null;
  HH.newsSet = function(list){
    HH.newsList = (list || []).map(function(m){ return { id: m.id, date: m.date, title: m.title }; })
      .sort(function(a, b){ return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    try { sessionStorage.setItem(NEWSKEY, JSON.stringify(HH.newsList)); } catch(e){}
    drawMid();
  };
  function loadNews(){
    try { var c = sessionStorage.getItem(NEWSKEY); if(c){ HH.newsList = JSON.parse(c); drawMid(); } } catch(e){}
    if(HH.newsList || isHome() || isNews()) return;
    try {
      fetch("/content.json").then(function(r){ return r.ok ? r.json() : null; })
        .then(function(d){ if(d && !HH.newsList) HH.newsSet(d.messages || []); }).catch(function(){});
    } catch(e){}
  }
  function drawMid(){
    var mid = document.querySelector(".sitebar .hhmid");
    if(!mid) return;
    var list = HH.newsList || [], r = HH.msgRead(), n = 0, first = null;
    for(var i = 0; i < list.length; i++) if(r.indexOf(list[i].id) < 0){ n++; if(!first) first = list[i]; }
    var b = mid.querySelector(".hbadge");
    if(b){ b.hidden = !n; b.textContent = n ? String(n) : ""; }
    mid.setAttribute("aria-label", "和合中文 · " + HH.t(SLOGAN) + " · " + HH.t(NEWS_T) + (n ? " · " + HH.t(UNREAD_T) + n : ""));
    if(tipEl && !n){ if(tipEl.parentNode) tipEl.parentNode.removeChild(tipEl); tipEl = null; }
    if(tipEl && first) tipEl.innerHTML = esc(HH.t(first.title)) + " · <b>" + esc(HH.t(READ_T)) + " ›</b>";
    if(tipDone || !n || !isHome() || document.querySelector(".ltip")) return;
    tipDone = true;
    try {
      var k = (+localStorage.getItem(TIPKEY) || 0) + 1;
      if(k > 3) return;
      localStorage.setItem(TIPKEY, String(k));
    } catch(e){ return; }
    tipEl = document.createElement("span");
    tipEl.className = "htip"; tipEl.setAttribute("aria-hidden", "true");
    tipEl.innerHTML = esc(HH.t(first.title)) + " · <b>" + esc(HH.t(READ_T)) + " ›</b>";
    mid.appendChild(tipEl);
    setTimeout(function(){
      if(!tipEl) return;
      tipEl.style.transition = "opacity .4s"; tipEl.style.opacity = "0";
      setTimeout(function(){ if(tipEl && tipEl.parentNode) tipEl.parentNode.removeChild(tipEl); tipEl = null; }, 450);
    }, 9000);
  }
  function esc(v){ return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function tidyCrumbs(){
    var cs = document.querySelectorAll("a.crumb");
    for(var i = 0; i < cs.length; i++){
      if(cs[i].querySelector('img[src*="logo-mark"]')) cs[i].parentNode.removeChild(cs[i]);
      else cs[i].classList.add("back");
    }
    var h = document.querySelector(".sitebar .home-lab");
    if(h) h.textContent = HOME_TXT[HH.lang] || HOME_TXT.en;
    // every page except home gets a way back: top-level sections (words, pinyin, book2, countries, credits)
    // have no section link of their own, so they get "‹ Home" — on phones the bar hides its "Home" label
    if(!isHome()){
      var auto = document.querySelector("a.crumb.back.auto");
      if(!document.querySelector("a.crumb.back:not(.auto)")){
        var h1 = document.querySelector("h1");
        if(!auto && h1 && h1.parentNode){
          auto = document.createElement("a");
          auto.className = "crumb back auto"; auto.href = HH.url("/");
          h1.parentNode.insertBefore(auto, h1);
        }
        if(auto) auto.textContent = HOME_TXT[HH.lang] || HOME_TXT.en;
      }
    }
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
      /* language: closed = globe + name of the current language; open = all four names in one capsule
         that slides open to the left (full bar width on a phone) */
      ".lsw{margin-left:auto;position:relative;display:flex}" +
      ".lcur{display:inline-flex;align-items:center;gap:7px;font:700 .95rem/1 \"Baloo 2\",\"Nunito\",system-ui,sans-serif;color:#16324F;" +
      "background:#fff;border:2px solid #CFDEEA;border-radius:999px;padding:8px 12px 8px 10px;cursor:pointer;" +
      "box-shadow:0 2px 0 #CFDEEA;transition:border-color .15s ease,box-shadow .3s ease}" +
      ".lcur:hover{border-color:#9EBBD2}" +
      ".lcur svg{flex:none;display:block}.lcur .lchev{transition:transform .25s ease}" +
      ".lsw.open .lcur .lchev{transform:rotate(180deg)}" +
      ".lcur.hint{border-color:#F2C230;box-shadow:0 0 0 4px rgba(255,215,107,.55);animation:lhint 2.2s ease-in-out 3}" +
      "@keyframes lhint{0%,100%{box-shadow:0 0 0 4px rgba(255,215,107,.55)}50%{box-shadow:0 0 0 8px rgba(255,215,107,.18)}}" +
      ".ltip{position:absolute;right:0;top:calc(100% + 10px);white-space:nowrap;background:#16324F;color:#fff;border-radius:12px;" +
      "padding:7px 12px;font:700 .8rem/1.2 \"Baloo 2\",\"Nunito\",system-ui,sans-serif;pointer-events:none;" +
      "box-shadow:0 6px 18px rgba(22,50,79,.22);animation:ltip .35s ease-out both}" +
      ".ltip.go{pointer-events:auto;color:#fff;text-decoration:none;font-size:.88rem;padding:9px 14px}.ltip.go:hover{background:#0F2539}" +
      ".ltip::before{content:\"\";position:absolute;right:22px;top:-6px;border:6px solid transparent;border-top:0;border-bottom-color:#16324F}" +
      "@keyframes ltip{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}" +
      ".langs{position:absolute;right:0;top:50%;display:flex;gap:2px;padding:4px;border-radius:999px;background:#fff;border:2px solid #CFDEEA;" +
      "box-shadow:0 10px 26px rgba(22,50,79,.18);transform:translateY(-50%);visibility:hidden;opacity:0;" +
      "clip-path:inset(0 0 0 72% round 999px);transition:clip-path .32s cubic-bezier(.2,.8,.2,1),opacity .2s ease,visibility 0s linear .32s}" +
      ".lsw.open .langs{visibility:visible;opacity:1;clip-path:inset(0 0 0 0 round 999px);transition:clip-path .32s cubic-bezier(.2,.8,.2,1),opacity .15s ease,visibility 0s}" +
      ".langs button{font:700 .92rem/1 \"Baloo 2\",\"Nunito\",system-ui,sans-serif;border:0;background:transparent;white-space:nowrap;" +
      "color:#5A748C;padding:10px 16px;border-radius:999px;cursor:pointer;transition:background .2s ease,color .2s ease}" +
      ".langs button:hover{color:#16324F;background:#EEF4F9}" +
      ".langs button[aria-pressed=\"true\"]{background:#16324F;color:#fff}" +
      ".langs button:focus-visible,.lcur:focus-visible,.sitebar .home:focus-visible,a.crumb.back:focus-visible{outline:3px solid #FFD76B;outline-offset:2px}" +
      "a.crumb.back:hover{border-color:#9EBBD2}" +
      /* 和合中文 in the middle of the bar = the link to /news/ (16 Oct 2026; it replaced the banner of the home page).
         Truly centred (absolute), so both sides get narrower step by step: slogan only from 1000 px, the long label of the
         AI button only from 1400 px, the "Home" label only from 761 px; on a phone the logo, the language and AI are icons. */
      ".sitebar .hhmid{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:1px;" +
      "text-decoration:none;color:#16324F;padding:3px 12px;border-radius:14px;white-space:nowrap;transition:background .15s ease}" +
      "@media (hover:hover){.sitebar .hhmid:hover{background:#EEF4F9}}" +
      ".sitebar .hhmid .hz{position:relative;font-family:\"Noto Sans SC\",\"PingFang SC\",\"Hiragino Sans GB\",\"Microsoft YaHei\",sans-serif;" +
      "font-weight:700;font-size:1.3rem;line-height:1.2;letter-spacing:.1em;margin-right:-.1em}" +
      ".sitebar .hhmid .hs{font-size:.78rem;font-weight:600;color:#5A748C;line-height:1.15}" +
      ".sitebar .hhmid.on::after{content:\"\";position:absolute;left:50%;bottom:-9px;width:44px;height:4px;margin-left:-22px;border-radius:2px;background:#C0392B}" +
      ".sitebar .hbadge{position:absolute;top:-6px;right:-22px;min-width:18px;height:18px;padding:0 5px;box-sizing:border-box;border-radius:9px;" +
      "background:#FF3B30;color:#fff;font:700 11.5px/18px system-ui,-apple-system,\"Segoe UI\",sans-serif;letter-spacing:0;text-align:center;box-shadow:0 0 0 2px #fff}" +
      ".sitebar .htip{position:absolute;top:calc(100% + 12px);left:50%;transform:translateX(-50%);white-space:nowrap;background:#16324F;color:#fff;" +
      "border-radius:12px;padding:7px 12px;font:700 .8rem/1.25 \"Baloo 2\",\"Nunito\",system-ui,sans-serif;letter-spacing:0;pointer-events:none;" +
      "box-shadow:0 6px 18px rgba(22,50,79,.22);animation:htip .35s ease-out both}" +
      "@keyframes htip{from{opacity:0;transform:translate(-50%,-4px)}to{opacity:1;transform:translate(-50%,0)}}" +
      ".sitebar .htip b{color:#FFD76B}" +
      ".sitebar .htip::before{content:\"\";position:absolute;left:50%;margin-left:-6px;top:-6px;border:6px solid transparent;border-top:0;border-bottom-color:#16324F}" +
      ".sitebar .hhmid:focus-visible{outline:3px solid #FFD76B;outline-offset:2px}" +
      "@media (max-width:999px){.sitebar .hhmid .hs{display:none}}" +
      "@media (max-width:1399px){.sitebar .tcur .long{display:none}.sitebar .tcur .short{display:inline}}" +
      "@media (max-width:760px){.sitebar .home-lab{display:none}.sitebar .home{padding-right:12px}}" +
      "@media (max-width:600px){.lsw{position:static}.sitebar .langs{left:8px;right:8px;justify-content:space-between}" +
      ".sitebar .langs button{flex:1 1 auto;padding:10px 4px;font-size:.88rem}.ltip{right:12px}" +
      ".sitebar .home .hname{display:none}.sitebar .home{padding:4px}.sitebar .home.on-home{padding:2px}" +
      ".lcur .lname,.lcur .lchev{display:none}.lcur{width:42px;height:42px;padding:0;justify-content:center}" +
      ".sitebar .tcur .short{display:none}.sitebar .tcur{width:42px;height:42px;padding:0;justify-content:center;border-radius:50%}" +
      ".sitebar .hhmid{padding:3px 8px}.sitebar .hhmid .hz{font-size:1.2rem}" +
      ".sitebar .htip{white-space:normal;width:max-content;max-width:calc(100vw - 32px);text-align:center}}" +
      "@media (max-width:360px){.sitebar .langs button{font-size:.8rem;padding:10px 2px}.sitebar .hhmid .hz{font-size:1.05rem;letter-spacing:.04em;margin-right:-.04em}" +
      ".sitebar .hbadge{right:-17px}.lcur,.sitebar .tcur{width:38px;height:38px}}" +
      "@media (prefers-reduced-motion:reduce){.sitebar .hhmid{transition:none}.sitebar .htip{animation:none}}" +
      "@media (prefers-reduced-motion:reduce){.langs,.lsw.open .langs,.lcur .lchev{transition:none}.lcur.hint,.ltip{animation:none}}";
    document.head.appendChild(css);
    var bar = document.createElement("div");
    bar.className = "sitebar";
    var a = document.createElement("a");
    a.className = "home" + (isHome() ? " on-home" : ""); a.href = HH.url("/");
    a.innerHTML = '<img src="/img/logo-mark-2.png" alt="" width="28" height="28"><span class="hname"><b>héhé</b>Chinese</span><span class="home-lab"></span>';
    a.setAttribute("aria-label", "héhéChinese — home");
    bar.appendChild(a);
    var mid = document.createElement("a");
    mid.className = "hhmid" + (isNews() ? " on" : ""); mid.href = HH.url("/news/");
    if(isNews()) mid.setAttribute("aria-current", "page");
    mid.innerHTML = '<span class="hz" lang="zh-Hans">和合中文<span class="hbadge" hidden></span></span>' +
      '<span class="hs" data-en="' + SLOGAN.en + '" data-nl="' + SLOGAN.nl + '" data-pl="' + SLOGAN.pl + '" data-ru="' + SLOGAN.ru + '">' + SLOGAN.en + '</span>';
    mid.addEventListener("click", function(){ try { HH.track("news_open", {from: isHome() ? "home" : "bar"}); } catch(e){} });
    bar.appendChild(mid);
    var sw = document.createElement("div");
    sw.className = "lsw";
    var GLOBE = '<svg class="lglobe" width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2">' +
                '<circle cx="12" cy="12" r="9.2"/><ellipse cx="12" cy="12" rx="4" ry="9.2"/><path d="M3 12h18"/></g></svg>';
    var CHEV = '<svg class="lchev" width="11" height="11" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    var cur = document.createElement("button");
    cur.type = "button"; cur.className = "lcur";
    cur.setAttribute("aria-haspopup", "true"); cur.setAttribute("aria-expanded", "false");
    cur.setAttribute("aria-label", "Language · Taal · Język · Язык");
    cur.innerHTML = GLOBE + '<span class="lname"></span>' + CHEV;
    sw.appendChild(cur);
    var nav = document.createElement("nav");
    nav.className = "langs";
    nav.setAttribute("aria-label", "Language · Taal · Język · Язык");
    var tip = null;
    function picked(){ try { localStorage.setItem(PICKED, "1"); } catch(e){} if(tip && tip.parentNode) tip.parentNode.removeChild(tip); tip = null; cur.classList.remove("hint"); }
    function setOpen(on){
      if(on) sw.classList.add("open"); else sw.classList.remove("open");
      cur.setAttribute("aria-expanded", String(on));
      if(on){ picked(); var b = nav.querySelector('[aria-pressed="true"]'); if(b) try { b.focus({preventScroll:true}); } catch(e){ b.focus(); } }
    }
    LANGS.forEach(function(l){
      var b = document.createElement("button");
      b.type = "button"; b.setAttribute("data-l", l); b.setAttribute("lang", l);
      b.textContent = NAMES[l];
      b.addEventListener("click", function(){ HH.set(l); picked(); setOpen(false); try { cur.focus({preventScroll:true}); } catch(e){} });
      nav.appendChild(b);
    });
    sw.appendChild(nav);
    cur.addEventListener("click", function(e){ e.stopPropagation(); setOpen(!sw.classList.contains("open")); });
    HH.langOpen = function(){ try { setOpen(true); } catch(e){} };      // "Language of the site → Change" on the home page (assets/app.js)
    nav.addEventListener("click", function(e){ e.stopPropagation(); });
    document.addEventListener("click", function(){ if(sw.classList.contains("open")) setOpen(false); });
    document.addEventListener("keydown", function(e){ if((e.key === "Escape" || e.key === "Esc") && sw.classList.contains("open")){ setOpen(false); cur.focus(); } });
    bar.appendChild(sw);
    // one-time hint for visitors whose language was only guessed (max. 3 visits): the golden ring, and
    // - the phone speaks another of our languages than this page → a bubble in that language that leads to its version
    //   (it stays until the switcher is opened; a tap on it counts as a choice);
    // - otherwise the old line "Language · Taal · Język · Язык" for 9 s.
    try {
      if(isPicked()) localStorage.setItem(PICKED, "1");
      else {
        var n = (+localStorage.getItem(HINTS) || 0) + 1;
        localStorage.setItem(HINTS, String(n));
        var gl = guessed(), gu = gl && gl !== HH.lang ? HH.alt(gl) : "";
        if(n <= 3){
          cur.classList.add("hint");
          if(gu){
            tip = document.createElement("a");
            tip.className = "ltip go"; tip.setAttribute("hreflang", gl); tip.href = gu; tip.setAttribute("lang", gl);
            tip.textContent = GO_T[gl] + " ›";
            tip.addEventListener("click", function(){ store(gl); try { localStorage.setItem(PICKED, "1"); } catch(e){} try { HH.track("lang_bubble", {to: gl, from: HH.lang}); } catch(e){} });
            sw.appendChild(tip);
          } else {
            tip = document.createElement("div");
            tip.className = "ltip"; tip.setAttribute("aria-hidden", "true");
            tip.textContent = "Language · Taal · Język · Язык";
            sw.appendChild(tip);
            setTimeout(function(){ if(tip){ tip.style.transition = "opacity .4s"; tip.style.opacity = "0"; setTimeout(function(){ if(tip && tip.parentNode) tip.parentNode.removeChild(tip); tip = null; }, 450); } }, 9000);
          }
        }
      }
    } catch(e){}
    document.body.insertBefore(bar, document.body.firstChild);
  }

  /* Links stay in the language of the page: on /nl/… every link to another page of the site leads to /nl/…. The static ones are
     written so by build-lang.py; this does the same for links that scripts draw later (shelf, AI panel, footer, games …). */
  function fixLinks(root){
    if(HH.lang === "en" || !root || !root.querySelectorAll) return;
    var as = root.tagName === "A" || root.tagName === "AREA" ? [root] : root.querySelectorAll('a[href^="/"], area[href^="/"]');
    for(var i = 0; i < as.length; i++){
      if(as[i].hasAttribute("hreflang")) continue;      // a link to another language on purpose (the bubble "This page in English ›")
      var h = as[i].getAttribute("href"), u = h && HH.url(h);
      if(u && u !== h) as[i].setAttribute("href", u);
    }
  }
  HH.fixLinks = fixLinks;
  function watchLinks(){
    if(HH.lang === "en") return;
    fixLinks(document);
    try {
      new MutationObserver(function(ms){
        for(var i = 0; i < ms.length; i++){
          if(ms[i].type === "attributes"){ fixLinks(ms[i].target); continue; }
          for(var j = 0; j < ms[i].addedNodes.length; j++) if(ms[i].addedNodes[j].nodeType === 1) fixLinks(ms[i].addedNodes[j]);
        }
      }).observe(document.documentElement, {childList: true, subtree: true, attributes: true, attributeFilter: ["href"]});
    } catch(e){}
  }

  function boot(){ try { watchLinks(); } catch(e){} try { addSwitcher(); } catch(e){} applyStatic(); try { HH.on(drawMid); loadNews(); drawMid(); } catch(e){} }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  try { document.documentElement.lang = HH.lang; } catch(e){}
})();

/* Visitor statistics — Rybbit (no cookies, no IP stored; site "héhéChinese", id 17724).
   Loaded from here because every page already loads lang.js. Only on the real domain, never in previews.
   Through our own domain since Oct 2026: /stats/script.js is proxied to Rybbit (_redirects), and the script sends its events
   to /stats/track because it takes its base from its own src. What we measure is written down for parents on /privacy/.
   Card changes on /pinyin/ (history.pushState) count as page views — "SPA navigation" is on in Rybbit.
   HH.track(name, props) sends a custom event; it silently does nothing if Rybbit is blocked. */
(function(){
  "use strict";
  var HH = window.HH || (window.HH = {});
  HH.track = function(name, props){ try { if(window.rybbit && rybbit.event) rybbit.event(name, props || {}); } catch(e){} };
  try {
    if(!/(^|\.)hehechinese\.com$/.test(location.hostname)) return;
    if(HH._leaving) return;          // the page sends the visitor on to their language at once (lang.js): no page view for it
    var s = document.createElement("script");
    s.src = "/stats/script.js";
    s.setAttribute("data-site-id", "17724");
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
    s.src = "/assets/app.js?v=3";
    s.async = true;
    (document.head || document.documentElement).appendChild(s);
  } catch(e){}
})();

/* Translation after the Chinese clip (18 Oct 2026): assets/say.js — the setting (hh-audio) and the queue
   Chinese → meaning → Chinese that theme.js, book.js, posters.js and countries/ hand their taps to. */
(function(){
  "use strict";
  try {
    var s = document.createElement("script");
    s.src = "/assets/say.js?v=1";
    s.async = true;
    (document.head || document.documentElement).appendChild(s);
  } catch(e){}
})();

/* Trening z AI / AI practice: assets/tutor.js (button in the top bar + panel; tile in the games section of the home page).
   Texts for the AI come from /ai/*.txt, generated by HeHeChinese/05-serwis-www/voice-tutor/build-tutor.py. */
(function(){
  "use strict";
  try {
    var s = document.createElement("script");
    s.src = "/assets/tutor.js?v=12";
    s.async = true;
    (document.head || document.documentElement).appendChild(s);
  } catch(e){}
})();

/* "Report a problem or idea" — a pill at the foot of every page (not on the tiles, so children don't tap it); on the home
   page the three tiles of "Write to us" in the section 家长 · For parents open the same box.
   One box, three kinds (the field "rodzaj" of the form):
     tlumaczenie — a better translation: lists the words and texts of THIS page in the current language; a parent picks one
                   and types how it should be (the flow that used to be "Translation mistake?");
     ksiazka     — a book that is missing from the site (the home page opens the box on this kind: HH.feedback("ksiazka"));
     wiadomosc   — any message, a problem or an idea, with an optional e-mail address for the answer.
   Page + language are added by themselves. Sent to Netlify Forms, all three to the form "tlumaczenie" (so the history stays
   in one place). Netlify only accepts forms it found in static HTML at deploy: the hidden twin of this form lives at the
   bottom of /index.html — keep the field names in sync. Rybbit: feedback_send {rodzaj} (+ translation_fix as before). */
(function(){
  "use strict";
  var HH = window.HH || {};
  var T = {
    link:   {en:"Report a problem or idea", nl:"Meld een probleem of idee", pl:"Zgłoś problem lub pomysł", ru:"Сообщить о проблеме или идее"},
    title:  {en:"Report a problem or idea", nl:"Meld een probleem of idee", pl:"Zgłoś problem lub pomysł", ru:"Сообщить о проблеме или идее"},
    kinds:  {en:"What is it about?", nl:"Waar gaat het over?", pl:"Czego dotyczy?", ru:"О чём сообщение?"},
    kFix:   {en:"Translation fix", nl:"Vertaling verbeteren", pl:"Poprawka w tłumaczeniu", ru:"Правка перевода"},
    kBook:  {en:"Missing book", nl:"Ontbrekend boek", pl:"Brakująca książka", ru:"Нет учебника"},
    kMsg:   {en:"Message – a problem or an idea", nl:"Bericht – een probleem of idee", pl:"Wiadomość – problem albo pomysł", ru:"Сообщение — проблема или идея"},
    which:  {en:"Which word or text?", nl:"Welk woord of welke tekst?", pl:"Które słowo lub tekst?", ru:"Какое слово или текст?"},
    other:  {en:"Other text on this page", nl:"Andere tekst op deze pagina", pl:"Inny tekst na tej stronie", ru:"Другой текст на этой странице"},
    now:    {en:"Now it says:", nl:"Nu staat er:", pl:"Teraz jest:", ru:"Сейчас написано:"},
    should: {en:"How should it be?", nl:"Hoe moet het zijn?", pl:"Jak powinno być?", ru:"Как должно быть?"},
    who:    {en:"Your name (optional)", nl:"Je naam (niet verplicht)", pl:"Twoje imię (opcjonalnie)", ru:"Ваше имя (необязательно)"},
    book:   {en:"Which book? (title, volume)", nl:"Welk boek? (titel, deel)", pl:"Która książka? (tytuł, tom)", ru:"Какой учебник? (название, том)"},
    message:{en:"Your message", nl:"Je bericht", pl:"Twoja wiadomość", ru:"Ваше сообщение"},
    email:  {en:"E-mail, if you want a reply", nl:"E-mail, als je een antwoord wilt", pl:"E-mail, jeśli chcesz odpowiedź", ru:"E-mail, если хотите получить ответ"},
    note:   {en:"No e-mail needed. Please don't write personal details.", nl:"Geen e-mail nodig. Schrijf geen persoonlijke gegevens.", pl:"Nie trzeba e-maila. Nie wpisuj danych osobowych.", ru:"Почта не нужна. Пожалуйста, не указывайте личные данные."},
    noteMsg:{en:"We use the e-mail address only to answer you.", nl:"We gebruiken het e-mailadres alleen om je te antwoorden.", pl:"Adresu e-mail użyjemy tylko do odpowiedzi.", ru:"Адрес почты используем только для ответа."},
    send:   {en:"Send", nl:"Versturen", pl:"Wyślij", ru:"Отправить"},
    cancel: {en:"Cancel", nl:"Annuleren", pl:"Anuluj", ru:"Отмена"},
    thanks: {en:"Thank you! We'll fix it soon.", nl:"Dank je! We passen het snel aan.", pl:"Dziękujemy! Wkrótce poprawimy.", ru:"Спасибо! Скоро исправим."},
    thanks2:{en:"Thank you! We read every message.", nl:"Dank je! We lezen elk bericht.", pl:"Dziękujemy! Czytamy każdą wiadomość.", ru:"Спасибо! Мы читаем каждое сообщение."},
    fail:   {en:"Could not send. Please try again later.", nl:"Versturen lukte niet. Probeer het later opnieuw.", pl:"Nie udało się wysłać. Spróbuj później.", ru:"Не удалось отправить. Попробуйте позже."},
    close:  {en:"Close", nl:"Sluiten", pl:"Zamknij", ru:"Закрыть"},
    // the foot of every page: /privacy/ (what the site counts and what stays on the phone), the settings on the home page, credits
    privacy:{en:"Privacy", nl:"Privacy", pl:"Prywatność", ru:"Конфиденциальность"},
    settings:{en:"Settings", nl:"Instellingen", pl:"Ustawienia", ru:"Настройки"},
    credits:{en:"Credits", nl:"Verantwoording", pl:"Źródła", ru:"Источники"},
    guide:  {en:"Parents' guide", nl:"Gids voor ouders", pl:"Poradnik dla rodziców", ru:"Советы родителям"},   // /guide/ (English for now)
    icons:  {en:"Icons: Magnific (Flaticon)", nl:"Iconen: Magnific (Flaticon)", pl:"Ikony: Magnific (Flaticon)", ru:"Иконки: Magnific (Flaticon)"},   // the attribution Magnific asks for: in the footer of the page, with a link
    // one small grey line on every page
    pub:    {en:"We show the lesson words, not pages from the books, and we are not connected to the publishers.",
             nl:"We tonen de woorden uit de lessen, geen pagina's uit de boeken, en we zijn niet verbonden aan de uitgevers.",
             pl:"Pokazujemy słowa z lekcji, nie strony z książek, i nie jesteśmy związani z wydawcami.",
             ru:"Мы показываем слова уроков, а не страницы учебников, и не связаны с издательствами."}
  };
  function t(v){ return HH.t ? HH.t(v) : v.en; }
  function U(p){ return HH.url ? HH.url(p) : p; }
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
    n = document.querySelectorAll("[data-en], [data-t]");      // data-t: a text of a /nl/ /pl/ /ru/ page (build-lang.py took its data-en… away)
    for(i = 0; i < n.length; i++) if(!n[i].closest(".hh-fixbox, .hh-fp")) add("", txt(n[i]));      // the footer line (.hh-pub) can be corrected too
    return out;
  }

  var css = ".hh-foot{max-width:1080px;margin:34px auto 0;padding:16px 4px 0;border-top:2px dashed #CFDEEA;font:600 .8rem/1.45 \"Baloo 2\",\"Nunito\",system-ui,sans-serif;color:#7A8794;text-align:center}" +
    ".hh-foot.home{text-align:left}" +
    ".hh-pills{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;margin:0 0 10px}" +
    ".hh-fp{appearance:none;cursor:pointer;display:inline-flex;align-items:center;gap:6px;min-height:40px;box-sizing:border-box;padding:6px 15px;border:2px solid #D5DFEA;border-radius:999px;background:#fff;color:#16324F;" +
    "font:700 .9rem/1.2 \"Baloo 2\",\"Nunito\",system-ui,sans-serif;text-decoration:none;white-space:nowrap}" +
    ".hh-fp:hover{border-color:#9EBBD2}" +
    ".hh-fp.dark{background:#16324F;border-color:#16324F;color:#fff}.hh-fp.dark:hover{filter:brightness(1.15)}" +
    ".hh-fp svg{flex:none}" +
    ".hh-fp:focus-visible,.hh-foot a:focus-visible{outline:3px solid #FFD76B;outline-offset:2px}" +
    ".hh-br{display:none;flex-basis:100%;height:0}" +
    "@media (max-width:640px){.hh-br{display:block}}" +
    ".hh-pub{margin:0}.hh-pub b{color:#16324F}.hh-pub a{color:#5A748C;font-weight:700}" +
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
    ".hh-fixbox .fxmsg{margin:14px 0 0;font-weight:700}" +
    ".hh-fixbox .hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}" +
    ".hh-kinds{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 2px}" +
    ".hh-kinds button{font:700 .9rem/1.2 \"Baloo 2\",\"Nunito\",system-ui,sans-serif;border:2px solid #CFDEEA;border-radius:999px;padding:8px 13px;background:#fff;color:#16324F;cursor:pointer;text-align:left}" +
    ".hh-kinds button.on{background:#16324F;border-color:#16324F;color:#fff}" +
    ".hh-fixbox .klab{font-weight:700;font-size:.9rem;margin:0 0 2px}" +
    ".hh-fixbox button:focus-visible,.hh-fixbox select:focus-visible,.hh-fixbox textarea:focus-visible,.hh-fixbox input:focus-visible{outline:3px solid #FFD76B;outline-offset:2px}";

  var KINDS = ["tlumaczenie", "ksiazka", "wiadomosc"];
  function open(kind, from){
    if(KINDS.indexOf(kind) < 0) kind = "tlumaczenie";
    if(document.querySelector(".hh-fixbg")) return;
    try { if(HH.track) HH.track("feedback_open", {rodzaj: kind, from: from || "footer"}); } catch(e){}
    try { if(!document.getElementById("hh-fix-css")){ var st = document.createElement("style"); st.id = "hh-fix-css"; st.textContent = css; document.head.appendChild(st); } } catch(e){}
    var list = items();
    var bg = document.createElement("div");
    bg.className = "hh-fixbg";
    var opts = list.map(function(it, i){
      var lab = (it.zh ? it.zh + " · " : "") + it.tr;
      if(lab.length > 70) lab = lab.slice(0, 68) + "…";
      return '<option value="' + i + '">' + esc(lab) + '</option>';
    }).join("");
    function pill(k, lab){ return '<button type="button" data-kind="' + k + '" aria-pressed="false">' + esc(t(lab)) + '</button>'; }
    bg.innerHTML = '<form class="hh-fixbox" role="dialog" aria-modal="true" aria-labelledby="hh-fix-h" novalidate>' +
      '<h2 id="hh-fix-h">' + esc(t(T.title)) + '</h2>' +
      '<p class="klab" id="hh-fix-k">' + esc(t(T.kinds)) + '</p>' +
      '<div class="hh-kinds" role="group" aria-labelledby="hh-fix-k">' + pill("tlumaczenie", T.kFix) + pill("ksiazka", T.kBook) + pill("wiadomosc", T.kMsg) + '</div>' +
      '<div data-for="tlumaczenie">' +
        '<label for="hh-fix-item">' + esc(t(T.which)) + '</label>' +
        '<select id="hh-fix-item">' + opts + '<option value="other">' + esc(t(T.other)) + '</option></select>' +
        '<p class="now"></p>' +
        '<label for="hh-fix-new">' + esc(t(T.should)) + '</label>' +
        '<textarea id="hh-fix-new"></textarea>' +
        '<label for="hh-fix-who">' + esc(t(T.who)) + '</label>' +
        '<input id="hh-fix-who" type="text" maxlength="60" autocomplete="off">' +
      '</div>' +
      '<div data-for="ksiazka">' +
        '<label for="hh-fix-book">' + esc(t(T.book)) + '</label>' +
        '<input id="hh-fix-book" type="text" maxlength="120" autocomplete="off">' +
      '</div>' +
      '<div data-for="wiadomosc">' +
        '<label for="hh-fix-msg">' + esc(t(T.message)) + '</label>' +
        '<textarea id="hh-fix-msg" maxlength="2000"></textarea>' +
        '<label for="hh-fix-mail">' + esc(t(T.email)) + '</label>' +
        '<input id="hh-fix-mail" type="email" maxlength="120" autocomplete="email" inputmode="email">' +
      '</div>' +
      '<p class="hp"><label>Leave empty <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>' +
      '<p class="note"></p>' +
      '<div class="row"><button type="button" class="no">' + esc(t(T.cancel)) + '</button>' +
      '<button type="submit" class="go">' + esc(t(T.send)) + '</button></div>' +
      '<p class="fxmsg" role="status"></p></form>';
    document.body.appendChild(bg);
    var f = bg.querySelector("form"), sel = f.querySelector("select"), now = f.querySelector(".now"),
        ta = f.querySelector("#hh-fix-new"), who = f.querySelector("#hh-fix-who"), book = f.querySelector("#hh-fix-book"),
        mtxt = f.querySelector("#hh-fix-msg"), mail = f.querySelector("#hh-fix-mail"), note = f.querySelector(".note"),
        go = f.querySelector(".go"), no = f.querySelector(".no"), msg = f.querySelector(".fxmsg");
    function shut(){ try { document.removeEventListener("keydown", onKey); bg.parentNode.removeChild(bg); } catch(e){} }
    function onKey(e){ if(e.key === "Escape") shut(); }
    function showNow(){
      var it = list[+sel.value];
      now.textContent = it ? t(T.now) + " " + it.tr : "";
      now.style.display = it ? "" : "none";
    }
    function setKind(k, focus){
      kind = k;
      var ps = f.querySelectorAll("[data-kind]"), ds = f.querySelectorAll("[data-for]"), i;
      for(i = 0; i < ps.length; i++){ var on = ps[i].getAttribute("data-kind") === k; ps[i].className = on ? "on" : ""; ps[i].setAttribute("aria-pressed", on ? "true" : "false"); }
      for(i = 0; i < ds.length; i++) ds[i].hidden = ds[i].getAttribute("data-for") !== k;
      note.textContent = t(k === "wiadomosc" ? T.noteMsg : T.note);
      msg.textContent = "";
      if(focus) try { (k === "tlumaczenie" ? sel : k === "ksiazka" ? book : mtxt).focus(); } catch(e){}
    }
    var pills = f.querySelectorAll("[data-kind]");
    for(var pi = 0; pi < pills.length; pi++) pills[pi].addEventListener("click", function(){ setKind(this.getAttribute("data-kind"), true); });
    sel.addEventListener("change", showNow); showNow();
    no.addEventListener("click", shut);
    bg.addEventListener("click", function(e){ if(e.target === bg) shut(); });
    document.addEventListener("keydown", onKey);
    f.addEventListener("submit", function(e){
      e.preventDefault();
      var data = {"form-name": "tlumaczenie", "rodzaj": kind, "page": location.pathname + location.hash, "lang": HH.lang || ""};
      if(kind === "tlumaczenie"){
        var fix = ta.value.trim(); if(!fix){ ta.focus(); return; }
        var it = list[+sel.value] || {zh: "", tr: "(" + t(T.other) + ")"};
        data.item = it.zh; data.current = it.tr; data.suggestion = fix; data.who = who.value.trim();
      } else if(kind === "ksiazka"){
        var bk = book.value.trim(); if(!bk){ book.focus(); return; }
        data.book = bk;
      } else {
        var m = mtxt.value.trim(); if(!m){ mtxt.focus(); return; }
        data.message = m; data.email = mail.value.trim();
      }
      data["bot-field"] = f.querySelector('[name="bot-field"]').value;
      var sent = kind;
      var body = Object.keys(data).map(function(k){ return encodeURIComponent(k) + "=" + encodeURIComponent(data[k]); }).join("&");
      go.disabled = true; msg.textContent = "";
      function failed(){ go.disabled = false; msg.textContent = t(T.fail); }
      try {
        fetch("/", {method: "POST", headers: {"Content-Type": "application/x-www-form-urlencoded"}, body: body})
          .then(function(r){
            if(!r.ok) return failed();
            try {
              if(HH.track){
                HH.track("feedback_send", {rodzaj: sent, lang: data.lang});
                if(sent === "tlumaczenie") HH.track("translation_fix", {lang: data.lang, page: location.pathname});
              }
            } catch(e2){}
            f.innerHTML = '<h2>' + esc(t(sent === "tlumaczenie" ? T.thanks : T.thanks2)) + '</h2><div class="row"><button type="button" class="go">' + esc(t(T.close)) + '</button></div>';
            f.querySelector(".go").addEventListener("click", shut);
          })
          .catch(failed);
      } catch(e3){ failed(); }
    });
    setKind(kind, true);
  }
  // other scripts open the same box: HH.feedback("ksiazka", "home") — the home page's "Your book is not here?" and the three
  // tiles of "Write to us"; from = "home" | "footer" goes into the Rybbit event feedback_open
  try { window.HH = HH; HH.feedback = function(kind, from){ try { open(kind, from); } catch(e){} }; } catch(e){}

  /* The foot of every page.
     Home page: the section 家长 · For parents already holds settings, "Write to us" and privacy, so only one thin line follows it:
       "héhéChinese · We show the lesson words, not pages from the books … · Parents' guide · Credits".
     Every other page: a centred row of three pills — "Report a problem or idea" (dark, the one that stands out), "Privacy",
       "Settings" (-> /#ustawienia) — and the same line under it. Icons are small inline SVGs, no emoji. */
  var ICO = {
    mail: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 8l8 6 8-6"/></svg>',
    check: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    gear: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="5.4" stroke-width="2.4"/><circle cx="12" cy="12" r="1.3" stroke-width="2"/><path stroke-width="3.2" d="M12 2.4v3M12 18.6v3M2.4 12h3M18.6 12h3M5.2 5.2l2.1 2.1M16.7 16.7l2.1 2.1M18.8 5.2l-2.1 2.1M7.3 16.7l-2.1 2.1"/></svg>'
  };
  function lab(el, v){ for(var k in v) el.setAttribute("data-" + k, v[k]); el.textContent = t(v); return el; }   // data-en/-nl/-pl/-ru: relabelled by applyStatic on every switch
  function boot(){
    try {
      if(document.querySelector(".hh-foot")) return;
      var st = document.createElement("style"); st.id = "hh-fix-css"; st.textContent = css; document.head.appendChild(st);
      var home = /^\/(index\.html)?$/.test(HH.path || location.pathname);     // HH.path: without /nl/ /pl/ /ru/
      var foot = document.createElement("div"); foot.className = "hh-foot" + (home ? " home" : "");
      if(!home){
        var row = document.createElement("div"); row.className = "hh-pills";
        var b = document.createElement("button"); b.type = "button"; b.className = "hh-fp dark";
        b.innerHTML = ICO.mail; b.appendChild(lab(document.createElement("span"), T.link));
        b.addEventListener("click", function(){ try { open("", "footer"); } catch(e){} });
        row.appendChild(b);
        var br = document.createElement("span"); br.className = "hh-br"; br.setAttribute("aria-hidden", "true"); row.appendChild(br);   // phone: the first pill on a row of its own
        var a1 = document.createElement("a"); a1.className = "hh-fp"; a1.href = U("/privacy/");
        if(/^\/privacy\//.test(HH.path || location.pathname)) a1.setAttribute("aria-current", "page");
        a1.innerHTML = ICO.check; a1.appendChild(lab(document.createElement("span"), T.privacy));
        row.appendChild(a1);
        var a2 = document.createElement("a"); a2.className = "hh-fp"; a2.href = U("/#ustawienia");
        a2.innerHTML = ICO.gear; a2.appendChild(lab(document.createElement("span"), T.settings));
        row.appendChild(a2);
        foot.appendChild(row);
      }
      var p = document.createElement("p"); p.className = "hh-pub";
      if(home){ var brand = document.createElement("b"); brand.textContent = "héhéChinese"; p.appendChild(brand); p.appendChild(document.createTextNode(" · ")); }
      p.appendChild(lab(document.createElement("span"), T.pub));
      p.appendChild(document.createTextNode(" · "));
      var ic = lab(document.createElement("a"), T.icons); ic.href = "https://www.magnific.com"; ic.target = "_blank"; ic.rel = "noopener";
      p.appendChild(ic);
      p.appendChild(document.createTextNode(" · "));
      var g = lab(document.createElement("a"), T.guide); g.href = U("/guide/");
      p.appendChild(g);
      p.appendChild(document.createTextNode(" · "));
      var c = lab(document.createElement("a"), T.credits); c.href = U("/credits/");
      p.appendChild(c);
      foot.appendChild(p);
      document.body.appendChild(foot);
    } catch(e){}
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
