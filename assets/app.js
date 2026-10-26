/* héhéChinese on the phone: home-screen app + push notifications.
   Loaded on every page by assets/lang.js. On every page it only:
     - registers the service worker (/sw.js),
     - remembers visits / a finished game (for the iPhone tip) and that the app runs from the icon,
     - keeps an existing push subscription in step with the server (new endpoint, language switch).
   The visible part lives only on the home page: the card "On this phone" ("… tablet" / "… computer") of the section 家长 · For parents (#hh-app: a list of
   settings like the one of a phone — language, icon on the screen, notifications, AI practice) and, on iPhone Safari after
   some use, a small dismissible tip above the theme. No new data: every state comes from the logic below and assets/tutor.js.

   Two install mechanisms, never one shared "Install" button:
     Android / Chromium  beforeinstallprompt (caught early in lang.js as HH._bip) → our button → prompt()
                         no event → short manual instruction (menu ⋮ → Install app / Add to Home screen)
     iPhone / iPad       no API at all → Share → Add to Home Screen instruction (Safari only)
     in-app browsers     (WeChat, Instagram, Facebook, …) → "open in Safari / Chrome", never the Share steps
   Push: classic Web Push (PushManager + sw.js), VAPID key from /api/push/key, subscriptions in
   /api/push/subscribe (Netlify Function + Blobs). iPhone: only in the app started from the icon.
   ES5 + Promises on purpose (old in-app WebViews); every entry point is wrapped in try/catch. */
(function(){
  "use strict";
  var HH = window.HH || (window.HH = {});
  var D = document;

  function t(v){ return HH.t ? HH.t(v) : (v && v.en) || ""; }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function lsGet(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
  function lsSet(k, v){ try { if(v == null) localStorage.removeItem(k); else localStorage.setItem(k, String(v)); } catch(e){} }
  function track(n, p){ try { if(HH.track) HH.track(n, p || {}); } catch(e){} }

  var K = { visits: "hh-visits", played: "hh-played", tipOff: "hh-ios-tip-off", installed: "hh-installed",
            ep: "hh-push-ep", epAt: "hh-push-at", epLang: "hh-push-lang" };
  var DAY = 864e5, TIP_PAUSE = 14 * DAY, RESYNC = 7 * DAY;

  /* ---------- 1. Environment (pure function: also used by the tests) ---------- */
  function detect(ua, n, w){
    ua = String(ua || ""); n = n || {}; w = w || {};
    var standalone = false;
    try { standalone = !!(w.matchMedia && (w.matchMedia("(display-mode: standalone)").matches || w.matchMedia("(display-mode: fullscreen)").matches)); } catch(e){}
    if(n.standalone === true) standalone = true;
    var iPadOS = n.platform === "MacIntel" && n.maxTouchPoints > 1 && !/Android/i.test(ua);   // iPad pretending to be a Mac (not a Mac browser emulating an Android phone)
    var isIos = /iPhone|iPad|iPod/.test(ua) || iPadOS;
    var isIphone = /iPhone|iPod/.test(ua);
    var isAndroid = /Android/i.test(ua);
    var isWeChat = /MicroMessenger/i.test(ua);
    var appUA = /FBAN|FBAV|FB_IAB|FBIOS|FB4A|Instagram|Twitter|TwitterAndroid|\bLine\/|MicroMessenger|\bQQ\/|TikTok|musical_ly|BytedanceWebview|Snapchat|LinkedInApp|Pinterest/i.test(ua);
    var androidWV = isAndroid && /; wv\)/.test(ua);
    var iosWV = isIos && !standalone && !/Safari\//.test(ua);                 // WKWebView inside an app has no "Safari/" token
    var isInApp = appUA || androidWV || iosWV;
    var iosOtherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|YaBrowser|DuckDuckGo|Brave/.test(ua);
    var isSafari = isIos && !isInApp && !iosOtherBrowser;
    var oem = /HuaweiBrowser|HarmonyOS|HONORBrowser|MiuiBrowser|XiaoMi\/|HeyTapBrowser|OppoBrowser|VivoBrowser|UCBrowser|baiduboxapp|Quark|MQQBrowser|QQBrowser/i.test(ua);
    var isChromiumAndroid = isAndroid && !isInApp && !oem && /Chrome\/\d+|SamsungBrowser|EdgA\//.test(ua) && !/OPR\/|Firefox\//.test(ua);
    var m = /OS (\d+)[_.](\d+)/.exec(ua), v = /Version\/(\d+)(?:\.(\d+))?/.exec(ua);
    var iosVersion = 0;
    if(isIos){
      if(m) iosVersion = +m[1] + (+m[2] || 0) / 100;
      if(v && +v[1] > iosVersion) iosVersion = +v[1] + (+v[2] || 0) / 100;   // iOS 26 Safari reports "OS 18_6" but "Version/26"
    }
    var browser = isWeChat ? "wechat" : isInApp ? "inapp" : /SamsungBrowser/.test(ua) ? "samsung" : /EdgA\/|EdgiOS|Edg\//.test(ua) ? "edge" :
      /Firefox\/|FxiOS/.test(ua) ? "firefox" : /CriOS|Chrome\//.test(ua) && !oem ? "chrome" : isIos || /Safari\//.test(ua) ? "safari" : "other";
    return {
      isStandalone: standalone, isIos: isIos, isIphone: isIphone, isAndroid: isAndroid, isSafari: isSafari,
      isChromiumAndroid: isChromiumAndroid, isInApp: isInApp, isWeChat: isWeChat, isOemBrowser: isAndroid && oem,
      iosOtherBrowser: isIos && !isInApp && iosOtherBrowser, iosVersion: iosVersion,
      platform: isIos ? "ios" : isAndroid ? "android" : "desktop", browser: browser
    };
  }
  HH.detectEnv = detect;

  var E;
  try { E = HH.env = detect(navigator.userAgent, navigator, window); } catch(e){ E = HH.env = detect("", {}, {}); }
  function pushApi(){ try { return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window; } catch(e){ return false; } }

  /* ---------- 2. Bookkeeping on every page ---------- */
  try {
    if(!sessionStorage.getItem("hh-sess")){ sessionStorage.setItem("hh-sess", "1"); lsSet(K.visits, (+lsGet(K.visits) || 0) + 1); }
  } catch(e){}
  if(E.isStandalone) lsSet(K.installed, "1");
  try {   // a finished game counts as "some use" for the iPhone tip
    var origTrack = HH.track;
    HH.track = function(name, props){
      if(name === "game_done") lsSet(K.played, "1");
      return origTrack ? origTrack.apply(this, arguments) : undefined;
    };
  } catch(e){}

  /* ---------- 3. Service worker ---------- */
  var swReg = null, swWaiters = [];
  function whenSw(){
    return new Promise(function(res){
      if(swReg) return res(swReg);
      swWaiters.push(res);
      setTimeout(function(){ res(swReg); }, 4000);
    });
  }
  try {
    if("serviceWorker" in navigator){
      navigator.serviceWorker.register("/sw.js", {scope: "/"}).then(function(r){
        swReg = r;
        while(swWaiters.length) swWaiters.shift()(r);
        resync();
      }).catch(function(){});
    }
  } catch(e){}

  /* ---------- 4. Install (Android / Chromium) ---------- */
  HH._onbip = function(){ redraw(); };
  HH.appRedraw = function(){ redraw(); };       // assets/tutor.js: AI practice was turned on or off
  try {
    window.addEventListener("appinstalled", function(){
      HH._bip = null; lsSet(K.installed, "1"); track("app_install", {platform: E.platform}); redraw();
    });
  } catch(e){}
  function promptInstall(){
    var ev = HH._bip; if(!ev) return;
    HH._bip = null;
    try {
      ev.prompt();
      if(ev.userChoice) ev.userChoice.then(function(c){ if(c && c.outcome === "accepted") lsSet(K.installed, "1"); redraw(); }, redraw);
    } catch(e){ redraw(); }
  }

  /* ---------- 5. Push ---------- */
  var vapidKey = null, busy = false, lastError = false;
  function keyBytes(b64){
    var pad = "=".repeat((4 - b64.length % 4) % 4);
    var raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
    var out = new Uint8Array(raw.length);
    for(var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function loadKey(){
    if(vapidKey) return Promise.resolve(vapidKey);
    return fetch("/api/push/key").then(function(r){ if(!r.ok) throw new Error("key " + r.status); return r.json(); })
      .then(function(j){ if(!j || !j.key) throw new Error("no key"); vapidKey = j.key; return vapidKey; });
  }
  function save(sub, oldEndpoint){
    var body = {subscription: sub.toJSON ? sub.toJSON() : sub, lang: HH.lang || "en", platform: E.platform,
                browser: E.browser, mode: E.isStandalone ? "app" : "tab"};
    if(oldEndpoint && oldEndpoint !== sub.endpoint) body.oldEndpoint = oldEndpoint;
    return fetch("/api/push/subscribe", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)})
      .then(function(r){ if(!r.ok) throw new Error("save " + r.status); lsSet(K.ep, sub.endpoint); lsSet(K.epAt, Date.now()); lsSet(K.epLang, body.lang); });
  }
  function forget(endpoint){
    lsSet(K.ep, null); lsSet(K.epAt, null);
    if(!endpoint) return Promise.resolve();
    return fetch("/api/push/subscribe", {method: "DELETE", headers: {"Content-Type": "application/json"}, body: JSON.stringify({endpoint: endpoint})})
      .catch(function(){});
  }
  function permission(){ try { return Notification.permission; } catch(e){ return "default"; } }
  function askPermission(){
    return new Promise(function(res){
      try { var p = Notification.requestPermission(res); if(p && p.then) p.then(res, function(){ res(permission()); }); }
      catch(e){ res(permission()); }
    });
  }

  /* Keep the server in step: new endpoint, lost subscription, or simply once a week. */
  function resync(){
    try {
      if(!swReg || !pushApi() || permission() !== "granted") return;
      swReg.pushManager.getSubscription().then(function(sub){
        var known = lsGet(K.ep);
        if(sub){
          // since paczka „jezyki” (26 Oct 2026) a language switch opens the page at another address: there, the language the
          // visitor chose (hh-lang = the language of this page) goes to the server, as the in-place switch did with HH.on below
          var chose = ""; try { chose = localStorage.getItem("hh-lang") || ""; } catch(e){}
          var relang = chose === HH.lang && (lsGet(K.epLang) || "") !== HH.lang;
          if(known !== sub.endpoint || relang || Date.now() - (+lsGet(K.epAt) || 0) > RESYNC) save(sub, known).catch(function(){});
        } else if(known){ forget(known); redraw(); }
      }).catch(function(){});
    } catch(e){}
  }
  /* Notifications follow the language the visitor picks on the site. */
  try { if(HH.on) HH.on(function(){
    redraw();
    if(swReg && lsGet(K.ep) && pushApi()) swReg.pushManager.getSubscription().then(function(s){ if(s) save(s).catch(function(){}); }).catch(function(){});
  }); } catch(e){}

  /* Called straight from the click (user gesture): subscribe() itself asks for permission on every
     browser, so on iPhone nothing async comes between the tap and the system dialog. */
  function enablePush(){
    if(busy) return; busy = true; lastError = false; redraw();
    var p;
    try {
      if(swReg && vapidKey) p = swReg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey)});
      else p = askPermission().then(function(res){
        if(res !== "granted") throw new Error("perm");
        return Promise.all([whenSw(), loadKey()]).then(function(a){
          if(!a[0]) throw new Error("no sw");
          return a[0].pushManager.subscribe({userVisibleOnly: true, applicationServerKey: keyBytes(a[1])});
        });
      });
    } catch(e){ p = Promise.reject(e); }
    p.then(function(sub){ return save(sub, lsGet(K.ep)); })
     .then(function(){ track("push_on", {platform: E.platform, mode: E.isStandalone ? "app" : "tab"}); })
     .catch(function(){ lastError = permission() === "granted"; })   // denied/dismissed is not an error: the state says it
     .then(function(){ busy = false; redraw(); });
  }
  function disablePush(){
    if(busy) return; busy = true; redraw();
    whenSw().then(function(reg){ return reg ? reg.pushManager.getSubscription() : null; })
      .then(function(sub){
        var ep = (sub && sub.endpoint) || lsGet(K.ep);
        return forget(ep).then(function(){ return sub ? sub.unsubscribe() : true; });
      })
      .then(function(){ track("push_off", {platform: E.platform}); })
      .catch(function(){})
      .then(function(){ busy = false; redraw(); });
  }

  /* on | off | denied | unsupported | needs-install | old-ios | inapp */
  function pushState(){
    if(E.isInApp) return Promise.resolve("inapp");
    if(E.isIos && !E.isStandalone) return Promise.resolve("needs-install");
    if(!pushApi()) return Promise.resolve(E.isIos && E.iosVersion && E.iosVersion < 16.4 ? "old-ios" : "unsupported");
    if(permission() === "denied") return Promise.resolve("denied");
    return whenSw().then(function(reg){
      if(!reg) return "unsupported";
      return reg.pushManager.getSubscription().then(function(s){ return s ? "on" : "off"; });
    }).catch(function(){ return "off"; });
  }

  /* ---------- 6. Texts (EN · NL · PL · RU; WeChat lines also in Chinese) ---------- */
  var SHARE = '<svg class="hh-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg>';
  var X = {
    leadIos:  {en:"Put héhéChinese on your Home Screen: it opens like an app, full screen, with its own icon.",
               nl:"Zet héhéChinese op je beginscherm: het opent als een app, schermvullend, met een eigen icoon.",
               pl:"Dodaj héhéChinese do ekranu początkowego: otworzy się jak aplikacja, na całym ekranie, z własną ikoną.",
               ru:"Добавьте héhéChinese на экран «Домой»: сайт откроется как приложение, на весь экран, со своей иконкой."},
    leadAnd:  {en:"Put héhéChinese on your home screen: it opens like an app, full screen, with its own icon.",
               nl:"Zet héhéChinese op je startscherm: het opent als een app, schermvullend, met een eigen icoon.",
               pl:"Dodaj héhéChinese do ekranu głównego: otworzy się jak aplikacja, na całym ekranie, z własną ikoną.",
               ru:"Добавьте héhéChinese на главный экран: сайт откроется как приложение, на весь экран, со своей иконкой."},
    andMenu:  {en:"In Chrome: tap ⋮ (top right) → “Install app” or “Add to Home screen”.",
               nl:"In Chrome: tik op ⋮ (rechtsboven) → ‘App installeren’ of ‘Toevoegen aan startscherm’.",
               pl:"W Chrome: stuknij ⋮ (prawy górny róg) → „Zainstaluj aplikację” albo „Dodaj do ekranu głównego”.",
               ru:"В Chrome: нажмите ⋮ (справа вверху) → «Установить приложение» или «Добавить на главный экран»."},
    andOther: {en:"In your browser's menu, choose “Add to Home screen” (sometimes “Add page to” → “Home screen”).",
               nl:"Kies in het menu van je browser ‘Toevoegen aan startscherm’ (soms ‘Pagina toevoegen aan’ → ‘Startscherm’).",
               pl:"W menu przeglądarki wybierz „Dodaj do ekranu głównego” (czasem „Dodaj stronę do” → „Ekran główny”).",
               ru:"В меню браузера выберите «Добавить на главный экран» (иногда «Добавить страницу» → «Главный экран»)."},
    /* iPhone / iPad steps; {share} = the Share icon, {where} = where to find it */
    s1old:    {en:"Tap Share {share} {where}.", nl:"Tik op Deel {share} {where}.", pl:"Stuknij Udostępnij {share} {where}.", ru:"Нажмите «Поделиться» {share} {where}."},
    s1new:    {en:"Tap ••• {where}.", nl:"Tik op ••• {where}.", pl:"Stuknij ••• {where}.", ru:"Нажмите ••• {where}."},
    s2new:    {en:"Tap Share {share}", nl:"Tik op Deel {share}", pl:"Stuknij Udostępnij {share}", ru:"Нажмите «Поделиться» {share}"},
    sAdd:     {en:"Choose “Add to Home Screen”. Don't see it? Scroll down.", nl:"Kies ‘Zet op beginscherm’. Zie je het niet? Scroll naar beneden.",
               pl:"Wybierz „Do ekranu początkowego”. Nie widzisz? Przewiń w dół.", ru:"Выберите «На экран „Домой“». Не видите? Прокрутите вниз."},
    sDone:    {en:"Tap “Add”. The héhéChinese icon appears on your Home Screen.", nl:"Tik op ‘Voeg toe’. Het héhéChinese-icoon staat nu op je beginscherm.",
               pl:"Stuknij „Dodaj”. Ikona héhéChinese pojawi się na ekranie początkowym.", ru:"Нажмите «Добавить». Иконка héhéChinese появится на экране «Домой»."},
    wBottom:  {en:"at the bottom of the screen", nl:"onderaan het scherm", pl:"na dole ekranu", ru:"внизу экрана"},
    wBotRight:{en:"at the bottom right", nl:"rechtsonder", pl:"w prawym dolnym rogu", ru:"справа внизу"},
    wTop:     {en:"at the top of Safari", nl:"bovenaan in Safari", pl:"na górze Safari", ru:"вверху Safari"},
    iosThen:  {en:"Then open héhéChinese from the icon and turn on notifications here.",
               nl:"Open daarna héhéChinese via het icoon en zet hier meldingen aan.",
               pl:"Potem otwórz héhéChinese z ikony i włącz tutaj powiadomienia.",
               ru:"Затем откройте héhéChinese с иконки и включите здесь уведомления."},
    iosOther: {en:"Adding to the Home Screen works in Safari. Copy the link and open it in Safari.",
               nl:"Op het beginscherm zetten werkt in Safari. Kopieer de link en open hem in Safari.",
               pl:"Dodawanie do ekranu początkowego działa w Safari. Skopiuj link i otwórz go w Safari.",
               ru:"Добавить на экран «Домой» можно в Safari. Скопируйте ссылку и откройте её в Safari."},
    inappIos: {en:"This page is open inside another app. To put héhéChinese on your Home Screen, open it in Safari.",
               nl:"Deze pagina is geopend in een andere app. Open hem in Safari om héhéChinese op je beginscherm te zetten.",
               pl:"Ta strona jest otwarta wewnątrz innej aplikacji. Żeby dodać héhéChinese do ekranu początkowego, otwórz ją w Safari.",
               ru:"Эта страница открыта внутри другого приложения. Чтобы добавить héhéChinese на экран «Домой», откройте её в Safari."},
    inappAnd: {en:"This page is open inside another app. To install héhéChinese, open it in Chrome.",
               nl:"Deze pagina is geopend in een andere app. Open hem in Chrome om héhéChinese te installeren.",
               pl:"Ta strona jest otwarta wewnątrz innej aplikacji. Żeby zainstalować héhéChinese, otwórz ją w Chrome.",
               ru:"Эта страница открыта внутри другого приложения. Чтобы установить héhéChinese, откройте её в Chrome."},
    inappHint:{en:"Often: ⋯ or ⋮ in the corner → “Open in browser”. Or copy the link and paste it in the browser.",
               nl:"Vaak: ⋯ of ⋮ in de hoek → ‘Openen in browser’. Of kopieer de link en plak hem in de browser.",
               pl:"Zwykle: ⋯ albo ⋮ w rogu → „Otwórz w przeglądarce”. Albo skopiuj link i wklej go w przeglądarce.",
               ru:"Обычно: ⋯ или ⋮ в углу → «Открыть в браузере». Или скопируйте ссылку и вставьте её в браузер."},
    wechatIos:{en:"In WeChat: tap ⋯ (top right) → “Open in Safari”.", nl:"In WeChat: tik op ⋯ (rechtsboven) → ‘Open in Safari’.",
               pl:"W WeChat: stuknij ⋯ (prawy górny róg) → „Otwórz w Safari”.", ru:"В WeChat: нажмите ⋯ (справа вверху) → «Открыть в Safari»."},
    wechatAnd:{en:"In WeChat: tap ⋯ (top right) → “Open in browser”.", nl:"In WeChat: tik op ⋯ (rechtsboven) → ‘Openen in browser’.",
               pl:"W WeChat: stuknij ⋯ (prawy górny róg) → „Otwórz w przeglądarce”.", ru:"В WeChat: нажмите ⋯ (справа вверху) → «Открыть в браузере»."},
    wechatZhIos: "微信：点右上角 ⋯ →「在Safari中打开」",
    wechatZhAnd: "微信：点右上角 ⋯ →「在浏览器打开」",
    chrome:   {en:"Open in Chrome", nl:"Openen in Chrome", pl:"Otwórz w Chrome", ru:"Открыть в Chrome"},
    copy:     {en:"Copy link", nl:"Link kopiëren", pl:"Kopiuj link", ru:"Скопировать ссылку"},
    copied:   {en:"Copied ✓", nl:"Gekopieerd ✓", pl:"Skopiowano ✓", ru:"Скопировано ✓"},
    deniedIos:{en:"Notifications are blocked. To allow them: Settings → Notifications → héhéChinese → Allow Notifications.",
               nl:"Meldingen zijn geblokkeerd. Zo zet je ze aan: Instellingen → Berichtgeving → héhéChinese → Sta berichtgeving toe.",
               pl:"Powiadomienia są zablokowane. Aby je włączyć: Ustawienia → Powiadomienia → héhéChinese → Pozwalaj na powiadomienia.",
               ru:"Уведомления заблокированы. Чтобы разрешить: Настройки → Уведомления → héhéChinese → Допуск уведомлений."},
    deniedAnd:{en:"Notifications are blocked. To allow them: long-press the app icon → App info → Notifications → Allow. In Chrome: tap the icon left of the address → Notifications.",
               nl:"Meldingen zijn geblokkeerd. Zo zet je ze aan: houd het app-icoon ingedrukt → App-info → Meldingen → Toestaan. In Chrome: tik op het icoon links van het adres → Meldingen.",
               pl:"Powiadomienia są zablokowane. Aby je włączyć: przytrzymaj ikonę aplikacji → Informacje o aplikacji → Powiadomienia → Zezwól. W Chrome: stuknij ikonę obok adresu strony → Powiadomienia.",
               ru:"Уведомления заблокированы. Чтобы разрешить: удерживайте иконку приложения → О приложении → Уведомления → Разрешить. В Chrome: нажмите значок слева от адреса → Уведомления."},
    deniedPc: {en:"Notifications are blocked for this site. You can allow them in the browser's site settings.",
               nl:"Meldingen zijn geblokkeerd voor deze site. Je kunt ze toestaan in de site-instellingen van je browser.",
               pl:"Powiadomienia są zablokowane dla tej strony. Możesz je włączyć w ustawieniach strony w przeglądarce.",
               ru:"Уведомления для этого сайта заблокированы. Их можно разрешить в настройках сайта в браузере."},
    oldIos:   {en:"Notifications need iOS 16.4 or newer.", nl:"Meldingen werken vanaf iOS 16.4.", pl:"Powiadomienia działają od iOS 16.4.", ru:"Уведомления работают с iOS 16.4."},
    err:      {en:"That didn't work. Please try again later.", nl:"Dat lukte niet. Probeer het later opnieuw.", pl:"Nie udało się. Spróbuj później.", ru:"Не получилось. Попробуйте позже."},
    privacy:  {en:"We keep only what's needed to deliver them: no name, no e-mail.", nl:"We bewaren alleen wat nodig is om ze te bezorgen: geen naam, geen e-mail.",
               pl:"Przechowujemy tylko to, co potrzebne do ich dostarczenia: bez imienia i e-maila.", ru:"Храним только то, что нужно для доставки: без имени и почты."},
    more:     {en:"More", nl:"Meer", pl:"Więcej", ru:"Подробнее"},
    /* the rows of "On this phone" */
    rMe:      {en:"My picture", nl:"Mijn plaatje", pl:"Mój obrazek", ru:"Моя картинка"},
    rMeS:     {en:"in the talks with the panda", nl:"in de gesprekjes met de panda", pl:"w rozmowach z pandą", ru:"в разговорах с пандой"},
    rLang:    {en:"Language of the site", nl:"Taal van de site", pl:"Język strony", ru:"Язык сайта"},
    change:   {en:"Change", nl:"Wijzig", pl:"Zmień", ru:"Изменить"},
    /* translation after the Chinese clip (assets/say.js, 18 Oct 2026); NL and RU to be checked */
    rTr:      {en:"Translation in audio", nl:"Vertaling bij geluid", pl:"Tłumaczenie w nagraniach", ru:"Перевод в озвучке"},
    rTrOn:    {en:"in Chinese, then in English", nl:"in het Chinees, daarna in het Nederlands", pl:"po chińsku, potem po polsku", ru:"по-китайски, потом по-русски"},
    rTrOff:   {en:"only in Chinese", nl:"alleen in het Chinees", pl:"tylko po chińsku", ru:"только по-китайски"},
    rTrSoon:  {en:"only in Chinese for now: English is coming", nl:"voorlopig alleen in het Chinees: Nederlands komt eraan",
               pl:"na razie tylko po chińsku: polski już niedługo", ru:"пока только по-китайски: русский скоро будет"},
    rIcon:    {en:"Icon on the screen", nl:"Icoon op het scherm", pl:"Ikona na ekranie", ru:"Иконка на экране"},
    rIconS:   {en:"opens like an app", nl:"opent als een app", pl:"otwiera się jak aplikacja", ru:"открывается как приложение"},
    add:      {en:"Add", nl:"Toevoegen", pl:"Dodaj", ru:"Добавить"},
    added:    {en:"✓ added", nl:"✓ toegevoegd", pl:"✓ dodana", ru:"✓ добавлена"},
    rPush:    {en:"Notifications", nl:"Meldingen", pl:"Powiadomienia", ru:"Уведомления"},
    rPushS:   {en:"rarely, before a lesson", nl:"zelden, vóór een les", pl:"rzadko, przed lekcją", ru:"редко, перед уроком"},
    pushIcon: {en:"add the icon first", nl:"zet eerst het icoon op je scherm", pl:"najpierw dodaj ikonę", ru:"сначала добавьте иконку"},
    pushOpen: {en:"open in the browser", nl:"open in de browser", pl:"otwórz w przeglądarce", ru:"откройте в браузере"},
    pushBlk:  {en:"blocked on this device", nl:"geblokkeerd op dit apparaat", pl:"zablokowane na tym urządzeniu", ru:"заблокированы на этом устройстве"},
    unblock:  {en:"How to unblock", nl:"Zo zet je ze weer aan", pl:"Jak odblokować", ru:"Как разблокировать"},
    pushNo:   {en:"this browser cannot receive them", nl:"deze browser kan ze niet ontvangen", pl:"ta przeglądarka ich nie odbiera", ru:"этот браузер их не получает"},
    /* the icon on a computer (no install prompt): Chrome / Edge, Safari on a Mac (menu names as Apple writes them:
       support.apple.com/104996 in each language, checked 12 Oct 2026), any other browser */
    pcChrome: {en:"In Chrome or Edge: click the install icon at the end of the address bar.",
               nl:"In Chrome of Edge: klik op het installatie-icoon aan het einde van de adresbalk.",
               pl:"W Chrome albo Edge: kliknij ikonę instalacji na końcu paska adresu.",
               ru:"В Chrome или Edge: нажмите значок установки в конце адресной строки."},
    pcSafari: {en:"In Safari on a Mac: File → Add to Dock.", nl:"In Safari op een Mac: Archief → Voeg toe aan Dock.",
               pl:"W Safari na Macu: Plik → Dodaj do Docka.", ru:"В Safari на Mac: «Файл» → «Добавить в Dock»."},
    pcOther:  {en:"This browser cannot add the icon. Use Chrome, Edge or Safari.", nl:"Deze browser kan het icoon niet toevoegen. Gebruik Chrome, Edge of Safari.",
               pl:"Ta przeglądarka nie dodaje ikony. Użyj Chrome, Edge albo Safari.", ru:"Этот браузер не может добавить иконку. Используйте Chrome, Edge или Safari."},
    /* the card and one line of the Privacy card name the device the page is open on */
    devPhone: {en:"On this phone", nl:"Op deze telefoon", pl:"Na tym telefonie", ru:"На этом телефоне"},
    devTablet:{en:"On this tablet", nl:"Op deze tablet", pl:"Na tym tablecie", ru:"На этом планшете"},
    devPc:    {en:"On this computer", nl:"Op deze computer", pl:"Na tym komputerze", ru:"На этом компьютере"},
    stayPhone:{en:"Settings stay on your phone", nl:"Instellingen blijven op je telefoon", pl:"Ustawienia zostają na telefonie", ru:"Настройки остаются на телефоне"},
    stayTablet:{en:"Settings stay on your tablet", nl:"Instellingen blijven op je tablet", pl:"Ustawienia zostają na tablecie", ru:"Настройки остаются на планшете"},
    stayPc:   {en:"Settings stay on your computer", nl:"Instellingen blijven op je computer", pl:"Ustawienia zostają na komputerze", ru:"Настройки остаются на компьютере"},
    rAi:      {en:"AI practice", nl:"Oefenen met AI", pl:"Trening z AI", ru:"Тренировка с AI"},
    rAiS:     {en:"only if a parent turns it on", nl:"alleen als een ouder het aanzet", pl:"tylko za zgodą rodzica", ru:"только с согласия родителя"},
    tip:      {en:"📲 Tip: put héhéChinese on your Home Screen. It opens like an app, full screen.",
               nl:"📲 Tip: zet héhéChinese op je beginscherm. Het opent als een app, schermvullend.",
               pl:"📲 Wskazówka: dodaj héhéChinese do ekranu początkowego. Otworzy się jak aplikacja, na całym ekranie.",
               ru:"📲 Совет: добавьте héhéChinese на экран «Домой». Сайт откроется как приложение, на весь экран."},
    how:      {en:"Show me how", nl:"Laat zien hoe", pl:"Pokaż jak", ru:"Показать как"},
    close:    {en:"Close", nl:"Sluiten", pl:"Zamknij", ru:"Закрыть"}
  };
  function tx(key, map){
    var s = esc(t(X[key]));
    if(map) for(var k in map) s = s.split("{" + k + "}").join(map[k]);
    return s.replace(/\s+\./g, ".").replace(/\s{2,}/g, " ");
  }

  /* ---------- 7. UI on the home page ---------- */
  var CSS =
    ".hh-tip[hidden]{display:none}" +
    ".hh-list{list-style:none;margin:0;padding:0}" +
    ".hh-list > li{padding:9px 0;border-top:1px solid #E8EEF4}.hh-list > li:first-child{border-top:0;padding-top:2px}" +
    ".hh-row{display:flex;align-items:center;gap:10px;min-height:34px}" +
    ".hh-lbl{flex:1 1 auto;min-width:0;font-weight:600;font-size:.95rem;line-height:1.25}" +
    ".hh-lbl small{display:block;font-size:.78rem;font-weight:600;color:#7A8794;line-height:1.3;margin-top:1px}" +
    ".hh-r{flex:none;display:flex;align-items:center;gap:7px;font-size:.88rem;font-weight:600;color:#5A748C;white-space:nowrap}" +
    ".hh-ok{font-weight:700;color:#1E8E52}" +
    ".hh-pill{appearance:none;cursor:pointer;font:700 .85rem/1.2 \"Baloo 2\",\"Nunito\",system-ui,sans-serif;border:2px solid #D5DFEA;border-radius:999px;padding:5px 13px;background:#fff;color:#16324F}" +
    ".hh-pill.dark{background:#16324F;border-color:#16324F;color:#fff}" +
    ".hh-pill:hover{border-color:#9EBBD2}.hh-pill.dark:hover{border-color:#16324F;filter:brightness(1.15)}" +
    ".hh-tg{appearance:none;cursor:pointer;flex:none;position:relative;width:44px;height:26px;border:0;border-radius:999px;background:#CFD8E2;padding:0;transition:background .15s}" +
    ".hh-tg::after{content:\"\";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:left .15s}" +
    ".hh-tg.on{background:#1E8E52}.hh-tg.on::after{left:21px}" +
    ".hh-tg[disabled]{opacity:.45;cursor:default}" +
    ".hh-link{appearance:none;border:0;background:none;padding:0;cursor:pointer;font:inherit;color:#16324F;font-weight:700;text-decoration:underline;text-underline-offset:2px}" +
    ".hh-pill:focus-visible,.hh-tg:focus-visible,.hh-btn:focus-visible,.hh-link:focus-visible{outline:3px solid #FFD76B;outline-offset:2px}" +
    ".hh-lock{flex:none;color:#C79A2B;display:flex}" +
    ".hh-more{margin:8px 0 0;padding:10px 12px;border-radius:12px;background:#F3F8FC;display:grid;gap:8px}" +
    ".hh-more p{margin:0;line-height:1.45;font-size:.92rem;font-weight:600}" +
    ".hh-soft{margin:4px 0 0;color:#7A8794;font-size:.78rem;font-weight:600;line-height:1.4}.hh-soft a{color:inherit}" +
    ".hh-more .soft{color:#5A748C;font-size:.85rem}.hh-more .zh{font-family:\"Noto Sans SC\",\"PingFang SC\",sans-serif;font-weight:700}" +
    ".hh-steps{margin:0;padding:0;list-style:none;counter-reset:s;display:grid;gap:8px}" +
    ".hh-steps li{counter-increment:s;display:flex;gap:10px;align-items:flex-start;line-height:1.4;font-weight:600;font-size:.92rem}" +
    ".hh-steps li::before{content:counter(s);flex:none;width:1.6em;height:1.6em;border-radius:50%;background:#16324F;color:#fff;" +
    "display:flex;align-items:center;justify-content:center;font-size:.85rem;font-weight:700;margin-top:.05em}" +
    ".hh-ico{vertical-align:-3px;color:#2C6FD1;margin:0 1px}" +
    ".hh-btns{display:flex;flex-wrap:wrap;gap:8px;align-items:center}" +
    ".hh-btn{appearance:none;font:700 .95rem/1 \"Baloo 2\",\"Nunito\",system-ui,sans-serif;border-radius:999px;padding:10px 18px;cursor:pointer;" +
    "border:2px solid #16324F;background:#16324F;color:#fff;text-decoration:none;display:inline-flex;align-items:center;gap:6px}" +
    ".hh-btn.alt{background:#fff;color:#16324F;border-color:#CFDEEA}.hh-btn[disabled]{opacity:.55;cursor:default}" +
    ".hh-tip{position:relative;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;background:#FFF6DC;border:2px solid #F2B630;" +
    "border-radius:16px;padding:12px 44px 12px 16px;margin:0 0 20px}" +
    ".hh-tip p{margin:0;flex:1 1 220px;font-weight:600;line-height:1.35}" +
    ".hh-tip .hh-btn{padding:9px 16px;font-size:.92rem}" +
    ".hh-tip .x{position:absolute;top:4px;right:4px;appearance:none;border:0;background:none;font-size:1.25rem;line-height:1;color:#9A6A00;cursor:pointer;padding:8px 10px}" +
    ".hh-tip .x:focus-visible{outline:3px solid #FFD76B;border-radius:8px}" +
    "@media (prefers-reduced-motion:reduce){.hh-tg,.hh-tg::after{transition:none}}";

  function siteLink(){ try { return location.origin + "/"; } catch(e){ return "https://hehechinese.com/"; } }
  function chromeIntent(){
    try {
      return "intent://" + location.host + location.pathname + location.search +
        "#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=" + encodeURIComponent(location.href) + ";end";
    } catch(e){ return siteLink(); }
  }
  function copyLink(btn){
    var url = siteLink();
    function ok(){ btn.textContent = t(X.copied); }
    function manual(){
      try {
        var ta = D.createElement("textarea"); ta.value = url; ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.opacity = "0"; D.body.appendChild(ta);
        ta.select(); ta.setSelectionRange(0, url.length);
        var done = D.execCommand && D.execCommand("copy"); D.body.removeChild(ta);
        if(done) ok(); else btn.textContent = url;
      } catch(e){ btn.textContent = url; }
    }
    try { if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, manual); else manual(); }
    catch(e){ manual(); }
  }

  function iosSteps(){
    var newUi = E.isIphone && E.iosVersion >= 26;    // iOS 26 Safari: Share sits under •••
    var where = E.isIphone ? t(newUi ? X.wBotRight : X.wBottom) : t(X.wTop);
    var li = newUi
      ? [tx("s1new", {where: esc(where)}), tx("s2new", {share: SHARE}), tx("sAdd"), tx("sDone")]
      : [tx("s1old", {share: SHARE, where: esc(where)}), tx("sAdd"), tx("sDone")];
    return '<ol class="hh-steps"><li><span>' + li.join("</span></li><li><span>") + "</span></li></ol>";
  }

  /* The icon on the screen: "done" (runs from the icon / installed), "prompt" (the browser can install it: one tap) or
     "how" (needs an instruction: iPhone Share steps, the browser menu on Android, "open in Safari / Chrome" inside another
     app, and on a computer the install icon of Chrome / Edge or Safari's File → Add to Dock). */
  function iconState(){
    if(E.isStandalone) return "done";
    if(HH._bip) return "prompt";
    if(E.isInApp || E.isIos) return "how";
    if(E.isAndroid) return lsGet(K.installed) ? "done" : "how";
    return "how";
  }
  /* phone | tablet | pc — for the title of the card and the line "Settings stay on your …" */
  function deviceKind(){
    var ua = ""; try { ua = navigator.userAgent || ""; } catch(e){}
    if(E.platform === "desktop") return "pc";
    if((E.isIos && !E.isIphone) || (E.isAndroid && !/Mobile/.test(ua))) return "tablet";
    return "phone";
  }
  function nameDevice(){
    try {
      var k = deviceKind(), map = {"hh-dev": k === "pc" ? X.devPc : k === "tablet" ? X.devTablet : X.devPhone,
                                   "hh-stay": k === "pc" ? X.stayPc : k === "tablet" ? X.stayTablet : X.stayPhone};
      for(var id in map){
        var el = D.getElementById(id); if(!el) continue;
        for(var l in map[id]) el.setAttribute("data-" + l, map[id][l]);       // lang.js relabels from these on a language switch
        el.textContent = t(map[id]);
      }
    } catch(e){}
  }
  function howHtml(){
    if(E.isInApp){
      var h = "<p>" + tx(E.isIos ? "inappIos" : "inappAnd") + "</p>";
      if(E.isWeChat) h += "<p><b>" + tx(E.isIos ? "wechatIos" : "wechatAnd") + "</b><br><span class=\"zh\" lang=\"zh-Hans\">" +
                          esc(E.isIos ? X.wechatZhIos : X.wechatZhAnd) + "</span></p>";
      else h += '<p class="soft">' + tx("inappHint") + "</p>";
      h += '<div class="hh-btns">';
      if(E.isAndroid && !E.isWeChat) h += '<a class="hh-btn" href="' + esc(chromeIntent()) + '" data-act="chrome">' + tx("chrome") + "</a>";
      h += '<button type="button" class="hh-btn' + (E.isAndroid && !E.isWeChat ? " alt" : "") + '" data-act="copy">' + tx("copy") + "</button></div>";
      return h;
    }
    if(E.isIos){
      if(E.iosOtherBrowser) return "<p>" + tx("iosOther") + '</p><div class="hh-btns"><button type="button" class="hh-btn" data-act="copy">' + tx("copy") + "</button></div>";
      return "<p>" + tx("leadIos") + "</p>" + iosSteps() + '<p class="soft">' + tx("iosThen") + "</p>";
    }
    if(E.isAndroid) return "<p>" + tx("leadAnd") + "</p><p><b>" + tx(E.browser === "chrome" ? "andMenu" : "andOther") + "</b></p>";
    return "<p>" + tx(E.browser === "chrome" || E.browser === "edge" ? "pcChrome" : E.browser === "safari" ? "pcSafari" : "pcOther") + "</p>";
  }

  var LOCK = '<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2.5" fill="currentColor" stroke="none"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  function line(name, sub, right, under){
    return '<li><div class="hh-row"><span class="hh-lbl">' + name + (sub ? "<small>" + sub + "</small>" : "") + '</span><span class="hh-r">' + right + "</span></div>" + (under || "") + "</li>";
  }
  function toggle(on, act, label, off){
    return '<button type="button" class="hh-tg' + (on ? " on" : "") + '" role="switch" aria-checked="' + (on ? "true" : "false") + '" aria-label="' + label + '"' +
           (act ? ' data-act="' + act + '"' : "") + (off ? " disabled" : "") + "></button>";
  }

  var drawing = 0, showHow = false, showUnblock = false, showMe = false;
  /* "my picture" (16 Oct 2026): girls and boys, East Asian first (black hair, almond eyes: Fluent Emoji edited), then other
     skin tones; the neutral emoji child (default) and six animals. Rows of 8 in the grid (the 8th: red hair, freckles). The neutral child is only the default, not in the grid. */
  var ME_LIST = ["asia-girl-light", "asia-girl-medium-light", "asia-girl-medium", "girl-light", "girl-medium-light", "girl-medium-dark", "girl-dark", "red-girl", "girl",
                 "asia-boy-light", "asia-boy-medium-light", "asia-boy-medium", "boy-light", "boy-medium-light", "boy-medium-dark", "boy-dark", "red-boy", "boy",
                 "cat-face", "rabbit-face", "fox", "dog-face", "tiger-face", "koala", "monkey-face", "lion", "unicorn"];
  function meUrl(id){ return "/img/e/me/" + id + ".svg"; }
  var ME_CSS = ".hh-me{width:34px;height:34px;margin-right:8px;vertical-align:middle}" +
    ".hh-megrid{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:4px;margin:10px 0 4px}" +
    ".hh-megrid button{appearance:none;border:2px solid transparent;background:none;border-radius:12px;padding:2px;cursor:pointer;display:flex;justify-content:center}" +
    ".hh-megrid button:hover{background:#EEF4F9}.hh-megrid button[aria-pressed=true]{border-color:#1E8E52;background:#EFF9F2}" +
    ".hh-megrid img{width:30px;height:30px}";
  function redraw(){
    try {
      var box = D.getElementById("hh-set"); if(!box) return;
      var my = ++drawing;
      pushState().then(function(state){
        if(my !== drawing) return;
        if(state === "off" && !vapidKey) loadKey().catch(function(){});     // ready before the tap
        var h = "";
        // 1. language of the site: the current one + "Change" (opens the switch in the top bar)
        var name = ""; try { name = HH.langName ? HH.langName() : ""; } catch(e1){}
        h += line(tx("rLang"), "", "<span>" + esc(name) + '</span><button type="button" class="hh-pill" data-act="lang">' + tx("change") + "</button>");
        // 1a. translation after the Chinese clip (assets/say.js): a switch, on by default; the grey line names the current language
        if(HH.audioOn){
          var tr = HH.audioOn(), has = HH.audioHas ? HH.audioHas() : undefined;
          h += line(tx("rTr"), tx(!tr ? "rTrOff" : has === false ? "rTrSoon" : "rTrOn"), toggle(tr, tr ? "tr-off" : "tr-on", tx("rTr"), false));
        }
        // 1b. my picture (16 Oct 2026): one tap on "Change" opens a grid; kept on this device only (hh-me)
        var me = lsGet("hh-me") || "child"; if(me !== "child" && ME_LIST.indexOf(me) < 0) me = "child";
        h += line(tx("rMe"), tx("rMeS"), '<img class="hh-me" src="' + meUrl(me) + '" alt="" width="34" height="34"><button type="button" class="hh-pill" data-act="me" aria-expanded="' + (showMe ? "true" : "false") + '">' + tx("change") + "</button>",
          showMe ? '<div class="hh-megrid">' + ME_LIST.map(function(id){ return '<button type="button" data-act="me-set" data-me="' + id + '" aria-pressed="' + (id === me ? "true" : "false") + '"><img src="' + meUrl(id) + '" alt="" width="40" height="40"></button>'; }).join("") + "</div>" : "");
        // 2. icon on the screen
        var ic = iconState();
        if(ic) h += line(tx("rIcon"), tx("rIconS"),
          ic === "done" ? '<span class="hh-ok">' + tx("added") + "</span>"
                        : '<button type="button" class="hh-pill dark" data-act="' + (ic === "prompt" ? "install" : "how") + '"' +
                          (ic === "how" ? ' aria-expanded="' + (showHow ? "true" : "false") + '"' : "") + ">" + tx("add") + "</button>",
          ic === "how" && showHow ? '<div class="hh-more">' + howHtml() + "</div>" : "");
        // 3. notifications: the same push logic as before, shown as a switch. "More" (what we keep for them) stands under the
        //    row wherever notifications can work, now or after one step; a blocked permission gets "How to unblock".
        var more = '<p class="hh-soft">' + tx("privacy") + ' <a href="/credits/#push">' + tx("more") + "</a></p>";
        var sub = tx("rPushS"), under = more, sw;
        if(state === "on" || state === "off"){
          sw = toggle(state === "on", state === "on" ? "push-off" : "push-on", tx("rPush"), busy);
          if(lastError) under = '<p class="hh-soft">' + tx("err") + "</p>" + more;
        } else {
          sw = toggle(false, "", tx("rPush"), true);
          if(state === "needs-install") sub = tx("pushIcon");
          else if(state === "inapp") sub = tx("pushOpen");
          else if(state === "old-ios"){ sub = tx("oldIos"); under = ""; }
          else if(state === "denied"){
            sub = tx("pushBlk");
            under = '<p class="hh-soft"><button type="button" class="hh-link" data-act="unblock" aria-expanded="' + (showUnblock ? "true" : "false") + '">' + tx("unblock") + "</button></p>" +
                    (showUnblock ? '<div class="hh-more"><p>' + tx(E.isIos ? "deniedIos" : E.isAndroid ? "deniedAnd" : "deniedPc") + "</p></div>" : "") + more;
          }
          else { sub = tx("pushNo"); under = ""; }
        }
        h += line(tx("rPush"), sub, sw, under);
        // 4. AI practice: off until a parent turns it on (the gate lives in assets/tutor.js); turning it off needs no gate
        var ai = false; try { ai = !!(HH.aiState && HH.aiState()); } catch(e3){}
        h += line(tx("rAi"), tx("rAiS"), (ai ? "" : '<span class="hh-lock">' + LOCK + "</span>") + toggle(ai, ai ? "ai-off" : "ai-on", tx("rAi"), false));
        box.innerHTML = h;
      });
      drawTip();
    } catch(e){}
  }

  function onClick(e){
    var el = e.target && e.target.closest ? e.target.closest("[data-act]") : null;
    if(!el) return;
    var act = el.getAttribute("data-act");
    if(act === "install"){ e.preventDefault(); promptInstall(); }
    else if(act === "how"){ e.preventDefault(); showHow = !showHow; redraw(); }
    else if(act === "unblock"){ e.preventDefault(); showUnblock = !showUnblock; redraw(); }
    else if(act === "me"){ e.preventDefault(); showMe = !showMe; redraw(); }
    else if(act === "me-set"){ e.preventDefault(); var id = el.getAttribute("data-me"); if(ME_LIST.indexOf(id) > -1){ lsSet("hh-me", id); track("settings_toggle", {what: "me", on: true}); } showMe = false; redraw(); }
    else if(act === "lang"){ e.preventDefault(); setTimeout(function(){ try { if(HH.langOpen) HH.langOpen(); } catch(e4){} }, 0); }      // after this click has finished: the page-wide click listener closes the switch
    else if(act === "copy"){ e.preventDefault(); copyLink(el); }
    else if(act === "tr-on" || act === "tr-off"){ e.preventDefault(); var on = act === "tr-on"; try { if(HH.audioSet) HH.audioSet(on); } catch(e5){} track("settings_toggle", {what: "audio", on: on}); redraw(); }
    else if(act === "push-on"){ e.preventDefault(); track("settings_toggle", {what: "push", on: true}); enablePush(); }
    else if(act === "push-off"){ e.preventDefault(); track("settings_toggle", {what: "push", on: false}); disablePush(); }
    else if(act === "ai-on" || act === "ai-off"){ e.preventDefault(); track("settings_toggle", {what: "ai", on: act === "ai-on"}); try { if(HH.aiAct) HH.aiAct(act); } catch(e3){} }
    else if(act === "tip-off"){ e.preventDefault(); lsSet(K.tipOff, Date.now()); drawTip(); }
    else if(act === "tip-how"){
      e.preventDefault();
      showHow = true; redraw();
      var s = D.getElementById("hh-app");
      if(s) try { s.scrollIntoView({behavior: "smooth", block: "start"}); } catch(e2){ s.scrollIntoView(); }
    }
  }

  /* iPhone/iPad Safari only, not in the app, after a second visit or a finished game, 14-day pause after ✕. */
  function drawTip(){
    var tip = D.getElementById("hh-tip");
    var show = E.isSafari && !E.isStandalone &&
      ((+lsGet(K.visits) || 0) >= 2 || lsGet(K.played) === "1") &&
      Date.now() - (+lsGet(K.tipOff) || 0) > TIP_PAUSE;
    if(!show){ if(tip) tip.parentNode.removeChild(tip); return; }
    var anchor = D.getElementById("theme"); if(!anchor || !anchor.parentNode) return;
    if(!tip){ tip = D.createElement("div"); tip.id = "hh-tip"; tip.className = "hh-tip"; anchor.parentNode.insertBefore(tip, anchor); }
    tip.innerHTML = "<p>" + tx("tip") + '</p><button type="button" class="hh-btn" data-act="tip-how">' + tx("how") +
      '</button><button type="button" class="x" data-act="tip-off" aria-label="' + tx("close") + '">✕</button>';
  }

  function boot(){
    try {
      if(!D.getElementById("hh-set")) return;            // UI only on the home page
      var st = D.createElement("style"); st.textContent = CSS + ME_CSS; D.head.appendChild(st);
      D.addEventListener("click", onClick);
      nameDevice();
      HH._sayReady = function(){ redraw(); };      // assets/say.js arrives (or knows its clips) after this list: draw the row again
      redraw();
    } catch(e){}
  }
  if(D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot); else boot();
})();
