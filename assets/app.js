/* héhéChinese on the phone: home-screen app + push notifications.
   Loaded on every page by assets/lang.js. On every page it only:
     - registers the service worker (/sw.js),
     - remembers visits / a finished game (for the iPhone tip) and that the app runs from the icon,
     - keeps an existing push subscription in step with the server (new endpoint, language switch).
   The visible part lives only on the home page: the section #hh-app (one place, four states) and,
   on iPhone Safari after some use, a small dismissible tip above the theme.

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
            ep: "hh-push-ep", epAt: "hh-push-at" };
  var DAY = 864e5, TIP_PAUSE = 14 * DAY, RESYNC = 7 * DAY;

  /* ---------- 1. Environment (pure function: also used by the tests) ---------- */
  function detect(ua, n, w){
    ua = String(ua || ""); n = n || {}; w = w || {};
    var standalone = false;
    try { standalone = !!(w.matchMedia && (w.matchMedia("(display-mode: standalone)").matches || w.matchMedia("(display-mode: fullscreen)").matches)); } catch(e){}
    if(n.standalone === true) standalone = true;
    var iPadOS = n.platform === "MacIntel" && n.maxTouchPoints > 1;           // iPad pretending to be a Mac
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
      .then(function(r){ if(!r.ok) throw new Error("save " + r.status); lsSet(K.ep, sub.endpoint); lsSet(K.epAt, Date.now()); });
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
          if(known !== sub.endpoint || Date.now() - (+lsGet(K.epAt) || 0) > RESYNC) save(sub, known).catch(function(){});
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
    sec:      {en:"On your phone", nl:"Op je telefoon", pl:"Na telefonie", ru:"На телефоне"},
    leadIos:  {en:"Put héhéChinese on your Home Screen: it opens like an app, full screen, with its own icon.",
               nl:"Zet héhéChinese op je beginscherm: het opent als een app, schermvullend, met een eigen icoon.",
               pl:"Dodaj héhéChinese do ekranu początkowego: otworzy się jak aplikacja, na całym ekranie, z własną ikoną.",
               ru:"Добавьте héhéChinese на экран «Домой»: сайт откроется как приложение, на весь экран, со своей иконкой."},
    leadAnd:  {en:"Put héhéChinese on your home screen: it opens like an app, full screen, with its own icon.",
               nl:"Zet héhéChinese op je startscherm: het opent als een app, schermvullend, met een eigen icoon.",
               pl:"Dodaj héhéChinese do ekranu głównego: otworzy się jak aplikacja, na całym ekranie, z własną ikoną.",
               ru:"Добавьте héhéChinese на главный экран: сайт откроется как приложение, на весь экран, со своей иконкой."},
    install:  {en:"Install the app", nl:"App installeren", pl:"Zainstaluj aplikację", ru:"Установить приложение"},
    andMenu:  {en:"In Chrome: tap ⋮ (top right) → “Install app” or “Add to Home screen”.",
               nl:"In Chrome: tik op ⋮ (rechtsboven) → ‘App installeren’ of ‘Toevoegen aan startscherm’.",
               pl:"W Chrome: stuknij ⋮ (prawy górny róg) → „Zainstaluj aplikację” albo „Dodaj do ekranu głównego”.",
               ru:"В Chrome: нажмите ⋮ (справа вверху) → «Установить приложение» или «Добавить на главный экран»."},
    andOther: {en:"In your browser's menu, choose “Add to Home screen” (sometimes “Add page to” → “Home screen”).",
               nl:"Kies in het menu van je browser ‘Toevoegen aan startscherm’ (soms ‘Pagina toevoegen aan’ → ‘Startscherm’).",
               pl:"W menu przeglądarki wybierz „Dodaj do ekranu głównego” (czasem „Dodaj stronę do” → „Ekran główny”).",
               ru:"В меню браузера выберите «Добавить на главный экран» (иногда «Добавить страницу» → «Главный экран»)."},
    installedTab: {en:"The app is installed: open héhéChinese from your home screen.",
               nl:"De app is geïnstalleerd: open héhéChinese vanaf je startscherm.",
               pl:"Aplikacja jest zainstalowana: otwórz héhéChinese z ekranu głównego.",
               ru:"Приложение установлено: откройте héhéChinese с главного экрана."},
    appOk:    {en:"✓ You're using the héhéChinese app.", nl:"✓ Je gebruikt de héhéChinese-app.", pl:"✓ Korzystasz z aplikacji héhéChinese.", ru:"✓ Вы используете приложение héhéChinese."},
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
    pushLead: {en:"Notifications: a short message when there's a new theme or game, and a reminder before a lesson or test. Rarely, never ads.",
               nl:"Meldingen: een kort bericht bij een nieuw thema of spel, en een herinnering voor een les of toets. Zelden, nooit reclame.",
               pl:"Powiadomienia: krótka wiadomość o nowym temacie albo grze i przypomnienie przed lekcją lub sprawdzianem. Rzadko, nigdy reklamy.",
               ru:"Уведомления: короткое сообщение о новой теме или игре и напоминание перед уроком или контрольной. Редко, никакой рекламы."},
    pushOn:   {en:"🔔 Turn on notifications", nl:"🔔 Meldingen aanzetten", pl:"🔔 Włącz powiadomienia", ru:"🔔 Включить уведомления"},
    pushOff:  {en:"Turn off", nl:"Uitzetten", pl:"Wyłącz", ru:"Выключить"},
    pushIsOn: {en:"🔔 Notifications are on.", nl:"🔔 Meldingen staan aan.", pl:"🔔 Powiadomienia są włączone.", ru:"🔔 Уведомления включены."},
    wait:     {en:"One moment…", nl:"Even geduld…", pl:"Chwileczkę…", ru:"Минутку…"},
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
    noPush:   {en:"This browser can't receive notifications from websites.", nl:"Deze browser kan geen meldingen van websites ontvangen.",
               pl:"Ta przeglądarka nie odbiera powiadomień ze stron.", ru:"Этот браузер не получает уведомления от сайтов."},
    err:      {en:"That didn't work. Please try again later.", nl:"Dat lukte niet. Probeer het later opnieuw.", pl:"Nie udało się. Spróbuj później.", ru:"Не получилось. Попробуйте позже."},
    privacy:  {en:"We keep only what's needed to deliver them: no name, no e-mail.", nl:"We bewaren alleen wat nodig is om ze te bezorgen: geen naam, geen e-mail.",
               pl:"Przechowujemy tylko to, co potrzebne do ich dostarczenia: bez imienia i e-maila.", ru:"Храним только то, что нужно для доставки: без имени и почты."},
    more:     {en:"More", nl:"Meer", pl:"Więcej", ru:"Подробнее"},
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
    ".hh-app{margin:30px 0 0}.hh-app[hidden],.hh-tip[hidden]{display:none}" +
    ".hh-appbox{background:#fff;border:2px solid #CFDEEA;border-radius:24px;padding:18px 20px 20px;display:grid;gap:16px}" +
    ".hh-appbox p{margin:0;line-height:1.45}.hh-appbox .soft{color:#5A748C;font-size:.88rem;font-weight:600}" +
    ".hh-appbox .soft a{color:inherit}.hh-appbox .zh{font-family:\"Noto Sans SC\",\"PingFang SC\",sans-serif;font-weight:700}" +
    ".hh-blk{display:grid;gap:10px}.hh-blk + .hh-blk{border-top:2px dashed #CFDEEA;padding-top:16px}" +
    ".hh-steps{margin:0;padding:0;list-style:none;counter-reset:s;display:grid;gap:8px}" +
    ".hh-steps li{counter-increment:s;display:flex;gap:10px;align-items:flex-start;line-height:1.4;font-weight:600}" +
    ".hh-steps li::before{content:counter(s);flex:none;width:1.6em;height:1.6em;border-radius:50%;background:#16324F;color:#fff;" +
    "display:flex;align-items:center;justify-content:center;font-size:.85rem;font-weight:700;margin-top:.05em}" +
    ".hh-ico{vertical-align:-3px;color:#2C6FD1;margin:0 1px}" +
    ".hh-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}" +
    ".hh-btn{appearance:none;font:700 1rem/1 \"Baloo 2\",\"Nunito\",system-ui,sans-serif;border-radius:999px;padding:12px 20px;cursor:pointer;" +
    "border:2px solid #16324F;background:#16324F;color:#fff;text-decoration:none;display:inline-flex;align-items:center;gap:6px}" +
    ".hh-btn.alt{background:#fff;color:#16324F;border-color:#CFDEEA}.hh-btn[disabled]{opacity:.55;cursor:default}" +
    ".hh-btn:focus-visible{outline:3px solid #FFD76B;outline-offset:2px}" +
    ".hh-on{font-weight:700;color:#1E8E52}" +
    ".hh-tip{position:relative;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;background:#FFF6DC;border:2px solid #F2B630;" +
    "border-radius:16px;padding:12px 44px 12px 16px;margin:0 0 20px}" +
    ".hh-tip p{margin:0;flex:1 1 220px;font-weight:600;line-height:1.35}" +
    ".hh-tip .hh-btn{padding:9px 16px;font-size:.92rem}" +
    ".hh-tip .x{position:absolute;top:4px;right:4px;appearance:none;border:0;background:none;font-size:1.25rem;line-height:1;color:#9A6A00;cursor:pointer;padding:8px 10px}" +
    ".hh-tip .x:focus-visible{outline:3px solid #FFD76B;border-radius:8px}";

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

  /* Block A: getting the app on the screen. Returns "" when there is nothing to say. */
  function installBlock(){
    if(E.isInApp){
      var h = "<p>" + tx(E.isIos ? "inappIos" : "inappAnd") + "</p>";
      if(E.isWeChat) h += "<p><b>" + tx(E.isIos ? "wechatIos" : "wechatAnd") + "</b><br><span class=\"zh\" lang=\"zh-Hans\">" +
                          esc(E.isIos ? X.wechatZhIos : X.wechatZhAnd) + "</span></p>";
      else h += '<p class="soft">' + tx("inappHint") + "</p>";
      h += '<div class="hh-row">';
      if(E.isAndroid && !E.isWeChat) h += '<a class="hh-btn" href="' + esc(chromeIntent()) + '" data-act="chrome">' + tx("chrome") + "</a>";
      h += '<button type="button" class="hh-btn' + (E.isAndroid && !E.isWeChat ? " alt" : "") + '" data-act="copy">' + tx("copy") + "</button></div>";
      return h;
    }
    if(E.isStandalone) return '<p class="hh-on">' + tx("appOk") + "</p>";
    if(E.isIos){
      if(E.iosOtherBrowser) return "<p>" + tx("iosOther") + '</p><div class="hh-row"><button type="button" class="hh-btn" data-act="copy">' + tx("copy") + "</button></div>";
      return "<p>" + tx("leadIos") + "</p>" + iosSteps() + '<p class="soft">' + tx("iosThen") + "</p>";
    }
    if(HH._bip) return "<p>" + tx("leadAnd") + '</p><div class="hh-row"><button type="button" class="hh-btn" data-act="install">📲 ' + tx("install") + "</button></div>";
    if(E.isAndroid){
      if(lsGet(K.installed)) return "<p>" + tx("installedTab") + "</p>";
      return "<p>" + tx("leadAnd") + "</p><p><b>" + tx(E.browser === "chrome" ? "andMenu" : "andOther") + "</b></p>";
    }
    return "";   // desktop without an install prompt: nothing to install
  }

  /* Block B: notifications. */
  function pushBlock(state){
    var priv = '<p class="soft">' + tx("privacy") + ' <a href="/credits/#push">' + tx("more") + "</a></p>";
    if(state === "inapp" || state === "needs-install") return "";
    if(state === "unsupported") return E.platform === "desktop" ? "" : '<p class="soft">' + tx("noPush") + "</p>";
    if(state === "old-ios") return '<p class="soft">' + tx("oldIos") + "</p>";
    if(state === "denied") return "<p>" + tx(E.isIos ? "deniedIos" : E.isAndroid ? "deniedAnd" : "deniedPc") + "</p>";
    if(state === "on") return '<div class="hh-row"><span class="hh-on">' + tx("pushIsOn") + '</span><button type="button" class="hh-btn alt" data-act="push-off"' +
                              (busy ? " disabled" : "") + ">" + tx(busy ? "wait" : "pushOff") + "</button></div>" + priv;
    return "<p>" + tx("pushLead") + '</p><div class="hh-row"><button type="button" class="hh-btn" data-act="push-on"' + (busy ? " disabled" : "") + ">" +
           tx(busy ? "wait" : "pushOn") + "</button></div>" + (lastError ? '<p class="soft">' + tx("err") + "</p>" : "") + priv;
  }

  var drawing = 0;
  function redraw(){
    try {
      var sec = D.getElementById("hh-app"); if(!sec) return;
      var my = ++drawing;
      pushState().then(function(state){
        if(my !== drawing) return;
        if(state === "off" && !vapidKey) loadKey().catch(function(){});     // ready before the tap
        var a = installBlock(), b = pushBlock(state), c = "";
        try { c = HH.aiBlock ? HH.aiBlock() : ""; } catch(e3){}      // AI practice on / off for this device (assets/tutor.js)
        if(!a && !b && !c){ sec.hidden = true; return; }
        sec.innerHTML = '<h2 class="sec"><span class="cjk" lang="zh-Hans">手机上</span>' + esc(t(X.sec)) + "</h2>" +
          '<div class="hh-appbox">' + (a ? '<div class="hh-blk">' + a + "</div>" : "") + (b ? '<div class="hh-blk">' + b + "</div>" : "") +
          (c ? '<div class="hh-blk">' + c + "</div>" : "") + "</div>";
        sec.hidden = false;
      });
      drawTip();
    } catch(e){}
  }

  function onClick(e){
    var el = e.target && e.target.closest ? e.target.closest("[data-act]") : null;
    if(!el) return;
    var act = el.getAttribute("data-act");
    if(act === "install"){ e.preventDefault(); promptInstall(); }
    else if(act === "copy"){ e.preventDefault(); copyLink(el); }
    else if(act === "push-on"){ e.preventDefault(); enablePush(); }
    else if(act === "push-off"){ e.preventDefault(); disablePush(); }
    else if(act === "ai-on" || act === "ai-off"){ e.preventDefault(); try { if(HH.aiAct) HH.aiAct(act); } catch(e3){} }
    else if(act === "tip-off"){ e.preventDefault(); lsSet(K.tipOff, Date.now()); drawTip(); }
    else if(act === "tip-how"){
      e.preventDefault();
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
      if(!D.getElementById("hh-app")) return;            // UI only on the home page
      var st = D.createElement("style"); st.textContent = CSS; D.head.appendChild(st);
      D.addEventListener("click", onClick);
      redraw();
    } catch(e){}
  }
  if(D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot); else boot();
})();
