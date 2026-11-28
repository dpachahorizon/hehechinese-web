/* Shared engine for theme word pages (food, drinks, …).
   Each page defines window.PAGE before loading this file:
   { audio: bool, audioV: "1",
     cats: [[id, zh, pinyinMarked, en, nl, pl, ru], …],        // filter buttons (optional)
     words: [[key, hz, [[syl, tone]…], en, nl, emoji, cat, img, pl, target, ru], …],
       target (optional, null on theme pages) = index of the syllable being practised (pinyin pages): it is highlighted.
     audioBase / imgBase (optional): folder of the clips / pictures, default "audio/" and "img/".
     sentences: [[key, zh, en, nl, pl, ru], …],
   Meanings and buttons follow the site language (assets/lang.js).
     rounds: 10, options: 6,
     overlay (optional, book lessons): true = the game runs in a full-screen layer over the page (#govl) instead of switching the page's mode.
     gridCats (optional): only words of these categories are cards in the grid; the others are answers in the games only.
     groupHeads (optional): {cat: {zh, en, nl, pl, ru}} — a heading inside the grid before the first card of that category.
     Word fields 12–14 (optional): w[12] === false = the picture is not clear enough to be a QUESTION in the picture game
       (ideas, parts of words, most verbs — the card still shows it);
       w[13] = look-alike tags ("water #drink", "drinking !drink"): two words clash, and never share a round, when they share a plain
       tag or when one has !x and the other #x or x — see clash();
       w[14] = what the card shows instead of the plain picture: {fn:1} a function word (no picture, the character in its tone colour),
       {as:"生菜", img:"food/img/…"} a character that only lives in a word of the lesson ("as in 生菜" with that word's small picture).
     moreOptions (optional): words of earlier lessons, used only as WRONG answers in the picture game when the page has too few
       picture questions of its own (the right answer always comes from the page).
     moreChars (optional): the same for the character game, when the page has fewer than four words of its own (book lessons).
     mix (optional, pinyin cards): the plan asks all own words plus review words up to rounds, shuffled together (see plan()).
     Word field 15 (optional, book lessons): 1 = a word of an EARLIER lesson that is asked here too, because the lesson has fewer
       than six words of its own ("Lesson 5 + review of lessons 3–4", build-books.py).
     rounds (optional, default 10): the MOST rounds of a game. A game asks every word at most once (plan, made at the start), so it
       is as long as the page has words to ask, up to this number: a lesson of 3 words is a game of 3 rounds (Dave, 15 Oct 2026).
       The lesson's own words always come first; review words fill the rest.
     kinds (optional): game types offered, first = default. Default ["pics","chars"] (hear a word, find it).
       Pinyin pages: "tone"  = hear the word, pick the tone of the underlined syllable;
                     "spell" = hear the word, pick how the underlined syllable is written (bēi / pēi / mēi …),
                               wrong answers come from w[11] (real pinyin only, made by build-pinyin-pages.py);
                     "fin"   = the same, but the FINAL of the syllable is hidden (b? → bái / béi …), wrong answers from w[16]
                               (book lessons of finals, build-books.py; w[15] is then 0 or 1). }
   Two modes: Learn (tap a tile to hear it) and Game — pages with [data-mode] buttons (food, drinks, countries, pinyin/game).
   Pages with no [data-mode] and a #game box (the pinyin cards, Oct 2026): the game is always open on the page, under the cards,
   and the cards have the three-way switch of the book lessons (#wmodes: Learn / Read / Speak, body.wm-*; the lessons themselves
   keep theirs in assets/book.js, which runs there instead — PAGE.overlay). */
(function(){
  "use strict";
  function here(u){ try { return window.HH && HH.here ? HH.here(u) : u; } catch(e){ return u; } }   // "audio/" → /food/audio/ on /nl/food/ too (lang.js)
  var P = window.PAGE || {};
  var W = P.words || [], S = P.sentences || [], C = P.cats || [];
  var ROUNDS = P.rounds || 10, OPTS = P.options || 6;

  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  var UI = {
    all:     {en:"All", nl:"Alle", pl:"Wszystkie", ru:"Все"},
    asIn:    {en:"as in", nl:"zoals in", pl:"jak w", ru:"как в"},
    tapHear: {en:" — tap to hear it in Chinese", nl:" — tik om het in het Chinees te horen", pl:" — dotknij, żeby usłyszeć po chińsku", ru:" — нажми, чтобы услышать по-китайски"},
    sentence:{en:"Say it in a sentence", nl:"Zeg het in een zin", pl:"Powiedz to w zdaniu", ru:"Скажи это в предложении"},
    play:    {en:"▶ Play", nl:"▶ Luister", pl:"▶ Posłuchaj", ru:"▶ Слушать"},
    find:    {en:"Listen and find", nl:"Luister en zoek", pl:"Posłuchaj i znajdź", ru:"Послушай и найди"},
    introP:  {en:"You will hear a word. Tap the right picture.", nl:"Je hoort een woord. Tik op het goede plaatje.", pl:"Usłyszysz słowo. Dotknij właściwego obrazka.", ru:"Ты услышишь слово. Нажми на нужную картинку."},
    introC:  {en:"You will hear a word. Tap the right character.", nl:"Je hoort een woord. Tik op het goede teken.", pl:"Usłyszysz słowo. Dotknij właściwego znaku.", ru:"Ты услышишь слово. Нажми на нужный иероглиф."},
    rounds:  {en:" rounds.", nl:" rondes.", pl:" rund.", ru:" раундов."},
    start:   {en:"▶ Start", nl:"▶ Start", pl:"▶ Start", ru:"▶ Старт"},
    kindP:   {en:"Find the picture", nl:"Zoek het plaatje", pl:"Znajdź obrazek", ru:"Найди картинку"},
    kindC:   {en:"Find the character", nl:"Zoek het teken", pl:"Znajdź znak", ru:"Найди иероглиф"},
    again:   {en:"↻ Listen again", nl:"↻ Nog een keer", pl:"↻ Jeszcze raz", ru:"↻ Ещё раз"},
    round:   {en:"Round ", nl:"Ronde ", pl:"Runda ", ru:"Раунд "},
    option:  {en:"option ", nl:"keuze ", pl:"opcja ", ru:"вариант "},
    great:   {en:"Great!", nl:"Super!", pl:"Super!", ru:"Отлично!"},
    good:    {en:"Well done!", nl:"Goed zo!", pl:"Brawo!", ru:"Молодец!"},
    keep:    {en:"Keep going!", nl:"Ga zo door!", pl:"Tak trzymaj!", ru:"Не сдавайся!"},
    first:   {en:" right first time", nl:" in één keer goed", pl:" dobrze za pierwszym razem", ru:" с первого раза"},
    replay:  {en:"▶ Play again", nl:"▶ Nog een keer spelen", pl:"▶ Zagraj jeszcze raz", ru:"▶ Сыграть ещё раз"},
    hide:    {en:"Hide names", nl:"Namen verbergen", pl:"Ukryj nazwy", ru:"Скрыть названия"},
    show:    {en:"Show names", nl:"Namen tonen", pl:"Pokaż nazwy", ru:"Показать названия"},
    findS:   {en:"What do you hear?", nl:"Wat hoor je?", pl:"Co słyszysz?", ru:"Что ты слышишь?"},
    findT:   {en:"Which tone?", nl:"Welke toon?", pl:"Który ton?", ru:"Какой тон?"},
    introS:  {en:"Listen to the word and tap how the underlined syllable is written.", nl:"Luister naar het woord en tik op hoe de onderstreepte lettergreep geschreven wordt.", pl:"Posłuchaj słowa i dotknij, jak zapisuje się podkreśloną sylabę.", ru:"Послушай слово и нажми, как пишется подчёркнутый слог."},
    introT:  {en:"Listen to the word and tap the tone of the underlined syllable.", nl:"Luister naar het woord en tik op de toon van de onderstreepte lettergreep.", pl:"Posłuchaj słowa i dotknij tonu podkreślonej sylaby.", ru:"Послушай слово и нажми на тон подчёркнутого слога."},
    kindS:   {en:"Letters", nl:"Letters", pl:"Litery", ru:"Буквы"},
    kindF:   {en:"Finals", nl:"Eindklanken", pl:"Końcówki", ru:"Финали"},
    introF:  {en:"Listen to the word and tap the right ending of the underlined syllable.", nl:"Luister naar het woord en tik op de goede eindklank van de onderstreepte lettergreep.", pl:"Posłuchaj słowa i dotknij właściwej końcówki podkreślonej sylaby.", ru:"Послушай слово и нажми на правильный финаль подчёркнутого слога."},
    kindT:   {en:"Tones", nl:"Tonen", pl:"Tony", ru:"Тоны"},
    tn:      [{en:"1st", nl:"1e", pl:"1.", ru:"1-й"}, {en:"2nd", nl:"2e", pl:"2.", ru:"2-й"}, {en:"3rd", nl:"3e", pl:"3.", ru:"3-й"}, {en:"4th", nl:"4e", pl:"4.", ru:"4-й"}],
    soon:    {en:"Sound is being recorded — coming very soon.", nl:"Het geluid wordt opgenomen — komt heel snel.", pl:"Dźwięk jest w trakcie nagrywania — już niedługo.", ru:"Звук записывается — уже скоро."}
  };
  function t(v){ return window.HH ? HH.t(v) : (typeof v === "object" ? v.en : v); }
  function meaning(w){ return t({en:w[3], nl:w[4], pl:w[8], ru:w[10]}); }
  function shuffle(a){ for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i]; a[i]=a[j]; a[j]=t; } return a; }

  /* ---------- audio ---------- */
  var clips = {};
  function say(key, el){
    if(!P.audio) return;
    var a = clips[key];
    try { if(window.HH && HH.sayStop) HH.sayStop(); } catch(e){}
    try {
      if(!a){ a = new Audio(here(P.audioBase || "audio/") + key + ".m4a?v=" + (P.audioV || "1")); a.preload = "auto"; clips[key] = a; }
      for(var k in clips){ if(clips[k] !== a){ try { clips[k].pause(); } catch(e){} } }
      a.currentTime = 0;
      if(el){ el.classList.add("playing"); a.onended = function(){ el.classList.remove("playing"); }; }
      var pr = a.play(); if(pr && pr.catch) pr.catch(function(){});
    } catch(e){}
  }

  /* A tap on a card or a sentence: Chinese → meaning in the language of the page → Chinese (assets/say.js), when the parent
     has not turned it off. Games keep say() = Chinese only.
     /pinyin/ (Dave, 28 Nov 2026): the word cards there have a meaning (写 = pisać, 鞋子 = buty), so they translate like on every
     other page — until then a page-wide NO_TR switched it off for the whole section. The big letter, the syllables and the tone
     buttons (assets/pinyin.js → HHsay) and the game call say(), never sayT(): pinyin itself is never read out in a translation. */
  function sayT(key, el, tr){
    if(!P.audio) return;
    try {
      if(window.HH && HH.sayTr){
        var url = here(P.audioBase || "audio/") + key + ".m4a?v=" + (P.audioV || "1");
        for(var k in clips){ try { clips[k].pause(); } catch(e){} }
        if(HH.sayTr({id: url, lines: [{zh: url, tr: tr, on: el ? function(on){ if(on) el.classList.add("playing"); else el.classList.remove("playing"); } : null}]})) return;
      }
    } catch(e){}
    say(key, el);
  }

  /* ---------- pieces ---------- */
  function pinyinHtml(syls, tgt){
    return syls.map(function(s, i){
      var hl = tgt == null ? "" : (i === tgt ? " hl" : " dim");
      return '<span class="t' + (s[1] === 5 ? 0 : s[1]) + hl + '">' + esc(s[0]) + '</span>';
    }).join("");
  }
  function hanziHtml(w){
    var hz = w[1], tgt = w[9];
    if(w[14] && w[14].fn){            // a function word: no picture, so the character itself carries the tone colour
      var f = "";
      for(var c = 0; c < hz.length; c++){ var sy = w[2][c] || w[2][w[2].length - 1]; f += '<span class="t' + (sy[1] === 5 ? 0 : sy[1]) + '">' + esc(hz.charAt(c)) + '</span>'; }
      return f;
    }
    if(tgt == null) return esc(hz);
    var h = "";
    for(var i = 0; i < hz.length; i++) h += '<span class="' + (i === tgt ? "hl" : "dim") + '">' + esc(hz.charAt(i)) + '</span>';
    return h;
  }
  // Emoji are drawn as Fluent Emoji SVGs (Microsoft, MIT, /img/e/): school computers have no emoji font.
  var EMO = {"🐼":"panda","✔":"check-mark-button","🚶":"person-walking","🙋":"person-raising-hand","🎯":"bullseye","🗺":"world-map","🧑":"person","🫵":"index-pointing-at-the-viewer","🙋‍♂":"man-raising-hand","👦":"boy","👧":"girl","🐱":"cat-face","🕛":"twelve-oclock","🌅":"sunrise","👨":"man","👩":"woman","👭":"woman-raising-hand","☝":"index-pointing-up","🐥":"front-facing-baby-chick","🚗":"automobile","🍊":"tangerine","🐞":"lady-beetle","⭐":"star","🐟":"fish","❤":"red-heart","🍃":"leaf-fluttering-in-wind","🐘":"elephant","🐭":"mouse-face","🍎":"red-apple","⬅":"left-arrow","➡":"right-arrow","⬆":"up-arrow","⬇":"down-arrow","🔓":"unlocked","🔒":"locked","🐑":"ewe","✋":"raised-hand","🌱":"seedling","🐔":"chicken","👍":"thumbs-up","🧒":"child","❓":"red-question-mark","👶":"baby","✅":"check-mark","🤱":"woman-feeding-baby","🍚":"cooked-rice","🌸":"cherry-blossom","🐦":"bird","🔁":"repeat-button","🕊":"dove","🍽":"fork-and-knife-with-plate","❔":"white-question-mark","🎒":"backpack","🐣":"hatching-chick","☕":"hot-beverage","🌭":"hot-dog","🌿":"herb","🍄":"mushroom","🍅":"tomato","🍇":"grapes","🍈":"melon","🍋":"lemon","🍍":"pineapple","🍑":"peach","🍒":"cherries","🍓":"strawberry","🍔":"hamburger","🍜":"steaming-bowl","🍝":"spaghetti","🍟":"french-fries","🍠":"roasted-sweet-potato","🍦":"soft-ice-cream","🍯":"honey-pot","👁":"eye","🥒":"cucumber","🥔":"potato","🥕":"carrot","🥗":"green-salad","🥛":"glass-of-milk","🥟":"dumpling","🥣":"bowl-with-spoon","🥤":"cup-with-straw","🥦":"broccoli","🥪":"sandwich","🥬":"leafy-green","🥭":"mango","🧃":"beverage-box","🧄":"garlic","🧅":"onion","🧈":"butter","🧋":"bubble-tea","🫐":"blueberries","🫑":"bell-pepper","🫛":"pea-pod","0⃣":"keycap-0","2⃣":"keycap-2","3⃣":"keycap-3","5⃣":"keycap-5","6⃣":"keycap-6","9⃣":"keycap-9","🍆":"eggplant","🍕":"pizza","🥝":"kiwi-fruit"};
  function picHtml(w){
    var emoji = w[5], img = w[7], card = w[14];
    if(card && card.fn) return "";
    if(card && card.as) return '<span class="asin"><img src="' + esc(here(P.imgBase || "img/")) + esc(card.img) + '" alt="" width="34" height="34" decoding="async" loading="lazy">' +
                               '<span>' + esc(t(UI.asIn)) + ' <b>' + esc(card.as) + '</b></span></span>';
    if(!img){
      var n = EMO[String(emoji || "").replace(/\uFE0F/g, "")];
      if(!n) return esc(emoji);
      return '<img src="/img/e/' + n + '.svg" alt="" width="54" height="54" decoding="async" loading="lazy"' +
             ' data-e="' + esc(emoji) + '" onerror="this.parentNode.textContent=this.getAttribute(\'data-e\')">';
    }
    return '<img src="' + esc(here(P.imgBase || "img/")) + esc(img) + '" alt="" width="54" height="54" decoding="async" loading="lazy"' +
           ' data-e="' + esc(emoji) + '" onerror="this.parentNode.textContent=this.getAttribute(\'data-e\')">';
  }

  /* ---------- filter ---------- */
  var current = "all";
  function pool(){ return W.filter(function(w){ return current === "all" || w[6] === current; }); }
  function buildFilters(){
    var box = $("filters"); if(!box) return;
    if(C.length < 2){ box.hidden = true; return; }
    box.innerHTML = "";
    function btn(label, value){
      var b = document.createElement("button");
      b.type = "button"; b.className = "filt"; b.setAttribute("data-v", value);
      b.setAttribute("aria-pressed", String(value === current));
      b.innerHTML = label;
      b.addEventListener("click", function(){ current = value; syncFilters(); renderGrid(); if(mode === "game" || (OPEN && !g.live)) showStart(); });
      box.appendChild(b);
    }
    btn(esc(t(UI.all)), "all");
    C.forEach(function(c){ btn('<span class="cjk">' + esc(c[1]) + '</span>' + esc(t({en:c[3], nl:c[4], pl:c[5], ru:c[6]})), c[0]); });
  }
  function syncFilters(){
    var fs = document.querySelectorAll(".filt");
    for(var i=0;i<fs.length;i++) fs[i].setAttribute("aria-pressed", String(fs[i].getAttribute("data-v") === current));
  }

  /* ---------- learn ---------- */
  /* The generators write the cards into #grid as plain HTML (robots that run no JavaScript see the words, 23 Oct 2026;
     HeHeChinese/05-serwis-www/seo/seo_tiles.py draws them exactly as below). Such a grid is taken over, never drawn again:
     a tap gets its sound, a filter only hides cards, the language switch relabels them (data-en… / data-aria-…, assets/lang.js). */
  var PRE = !!document.querySelector("#grid .tile[data-w]");
  function tap(b, w){ b.addEventListener("click", function(){ b.classList.add("on"); sayT(w[0], null, meaning(w)); }); }
  function adoptGrid(){
    var byKey = {}, show = {}, i;
    W.forEach(function(w){ if(!byKey[w[0]]) byKey[w[0]] = w; });
    pool().forEach(function(w){ show[w[0]] = 1; });
    var ts = $("grid").querySelectorAll(".tile[data-w]"), seen = {};
    for(i = 0; i < ts.length; i++){
      var b = ts[i], w = byKey[b.getAttribute("data-w")];
      if(!w) continue;
      if(!b.getAttribute("data-on")){ b.setAttribute("data-on", "1"); tap(b, w); }
      b.hidden = !show[w[0]];
      if(!b.hidden) seen[w[6]] = 1;
    }
    var hs = $("grid").querySelectorAll(".ghead[data-c]");
    for(i = 0; i < hs.length; i++) hs[i].hidden = !seen[hs[i].getAttribute("data-c")];
  }
  function renderGrid(){
    if(PRE){ adoptGrid(); return; }
    var g = $("grid"); g.innerHTML = "";
    var lastCat = null;
    pool().forEach(function(w){
      if(P.gridCats && P.gridCats.indexOf(w[6]) < 0) return;
      var gh = P.groupHeads && P.groupHeads[w[6]];
      if(gh && lastCat !== w[6]){
        var hd = document.createElement("h2");
        hd.className = "sech ghead";
        hd.innerHTML = '<span class="cjk" lang="zh-Hans">' + esc(gh.zh) + '</span><span class="sn">' + esc(t(gh)) + '</span>';
        g.appendChild(hd);
      }
      lastCat = w[6];
      var b = document.createElement("button");
      b.type = "button"; b.className = "tile" + (w[12] === false ? " nq" : "") + (w[14] && w[14].fn ? " fn" : "") + (w[14] && w[14].as ? " as" : "");
      b.setAttribute("aria-label", meaning(w) + t(UI.tapHear));
      b.setAttribute("data-w", w[0]);
      b.innerHTML = '<span class="pic">' + picHtml(w) + '</span>' +
        '<span class="hanzi" data-n="' + w[1].length + '">' + hanziHtml(w) + '</span>' +
        '<span class="pinyin">' + pinyinHtml(w[2], w[9]) + '</span>' +
        '<span class="en">' + esc(meaning(w)) + '</span>';
      tap(b, w);
      g.appendChild(b);
    });
  }
  function renderPattern(){
    var box = $("pattern"); if(!box || !S.length){ if(box) box.hidden = true; return; }
    var h = '<h2>' + esc(t(UI.sentence)) + '</h2>';
    S.forEach(function(s){
      h += '<div class="line"><span class="zh">' + esc(s[1]) + '</span>' +
           '<button class="say" type="button" data-k="' + esc(s[0]) + '">' + esc(t(UI.play)) + '</button>' +
           '<span class="tr">' + esc(t({en:s[2], nl:s[3], pl:s[4], ru:s[5]})) + '</span></div>';
    });
    box.innerHTML = h;
    var bs = box.querySelectorAll(".say");
    for(var i=0;i<bs.length;i++) bs[i].addEventListener("click", function(){
      var k = this.getAttribute("data-k"), tr = "";
      for(var j=0;j<S.length;j++) if(S[j][0] === k) tr = t({en:S[j][2], nl:S[j][3], pl:S[j][4], ru:S[j][5]});
      sayT(k, this, tr);
    });
  }

  /* ---------- game ---------- */
  var KINDS = P.kinds && P.kinds.length ? P.kinds : ["pics", "chars"];
  var KIND = {
    pics:  {zh:"听一听，找一找", title:UI.find,  intro:UI.introP, label:UI.kindP},
    chars: {zh:"听一听，找一找", title:UI.find,  intro:UI.introC, label:UI.kindC},
    spell: {zh:"听一听，选一选", title:UI.findS, intro:UI.introS, label:UI.kindS},
    fin:   {zh:"听一听，选一选", title:UI.findS, intro:UI.introF, label:UI.kindF},
    tone:  {zh:"听一听，第几声", title:UI.findT, intro:UI.introT, label:UI.kindT}
  };
  var g = { round:0, score:0, target:null, first:true, kind:KINDS[0], busy:false, plan:[], live:false };
  function gameBox(){ return $("game"); }
  // the game is always open on this page (no Learn / Game buttons): it shows its start box as soon as the page loads
  var OPEN = !P.overlay && !document.querySelector("[data-mode]") && !!gameBox();
  function showStart(){
    var box = gameBox(), K = KIND[g.kind];
    var seg = "";
    if(KINDS.length > 1){
      seg = '<div class="kind"><span class="seg" role="group" aria-label="Game type">';
      KINDS.forEach(function(k){ seg += '<button type="button" data-kind="' + k + '" aria-pressed="' + (g.kind === k) + '">' + esc(t(KIND[k].label)) + '</button>'; });
      seg += '</span></div>';
    }
    box.innerHTML =
      '<div class="start"><h2>' + K.zh + ' · ' + esc(t(K.title)) + '</h2>' +
      '<p>' + esc(t(K.intro)) + ' ' + plan(gamePool()).length + esc(t(UI.rounds)) + '</p>' +
      '<button class="big" type="button" id="go">' + esc(t(UI.start)) + '</button>' + seg + '</div>';
    $("go").addEventListener("click", startGame);
    var ks = box.querySelectorAll("[data-kind]");
    for(var i=0;i<ks.length;i++) ks[i].addEventListener("click", function(){ g.kind = this.getAttribute("data-kind"); showStart(); });
  }
  function track(name, extra){
    try { if(window.HH && HH.track){ var p = {page: location.pathname, kind: g.kind}; for(var k in extra) p[k] = extra[k]; HH.track(name, p); } } catch(e){}
  }
  function startGame(){ g.round = 0; g.score = 0; g.live = true; g.plan = plan(gamePool()); track("game_start", {rounds: g.plan.length}); nextRound(); }
  /* ---- pinyin helpers for "tone" and "spell" ---- */
  var MARK = {a:"āáǎà", e:"ēéěè", i:"īíǐì", o:"ōóǒò", u:"ūúǔù", "ü":"ǖǘǚǜ"};
  var PLAIN = {};
  for(var mv in MARK) for(var mi = 0; mi < 4; mi++) PLAIN[MARK[mv].charAt(mi)] = mv;
  function bare(syl){ var o = ""; for(var i = 0; i < syl.length; i++){ var c = syl.charAt(i); o += PLAIN[c] || c; } return o; }
  function withTone(b, tone){            // tone mark on a > e > o (ou) > last of i/u/ü
    var at = b.indexOf("a"); if(at < 0) at = b.indexOf("e"); if(at < 0) at = b.indexOf("o");
    if(at < 0) for(var i = b.length - 1; i >= 0; i--){ if("iuü".indexOf(b.charAt(i)) >= 0){ at = i; break; } }
    if(at < 0) return b;
    return b.slice(0, at) + MARK[b.charAt(at)].charAt(tone - 1) + b.slice(at + 1);
  }
  function tgt(w){ return w[9] == null ? 0 : w[9]; }
  function tonePool(pl){ return pl.filter(function(w){ var s = w[2][tgt(w)]; return s && s[1] >= 1 && s[1] <= 4; }); }

  function pickTarget(){ g.target = g.plan[g.round - 1]; }
  function bar(withAgain){
    return '<div class="gbar">' + (withAgain ? '<button class="again" type="button" id="again">' + esc(t(UI.again)) + '</button>' : '') +
           '<span class="round">' + esc(t(UI.round)) + g.round + ' / ' + g.plan.length + '</span>' +
           '<span class="score">★ ' + g.score + '</span></div>';
  }
  function initialOf(syl){ var m = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/.exec(syl); return m ? m[1] : ""; }
  function spellPool(pl){ return pl.filter(function(w){ return w[11] && w[11].length; }); }
  function finPool(pl){ return pl.filter(function(w){ return w[16] && w[16].length; }); }
  function roundAsk(pl){                 // "tone" and "spell": hear the word, choose how the underlined syllable is written
    pickTarget(pl);
    var w = g.target, ti = tgt(w), syl = w[2][ti], b = bare(syl[0]), fin = g.kind === "fin", spell = g.kind === "spell" || fin;
    var ini = initialOf(syl[0]);
    var asked = fin ? ini + '?' : spell ? '?' + syl[0].slice(ini.length) : b;   // spell: ?ēi   fin: b?   tone: bei
    var py = w[2].map(function(s, i){
      return i === ti ? '<span class="hl ask' + (spell ? ' t' + syl[1] : '') + '">' + esc(asked) + '</span>'
                      : '<span class="t' + (s[1] === 5 ? 0 : s[1]) + ' dim">' + esc(s[0]) + '</span>';
    }).join("");
    var h = bar(true) + '<div class="prompt tone-q"><span class="pic">' + picHtml(w) + '</span>' +
            '<span class="hanzi">' + hanziHtml(w) + '</span>' +
            '<span class="pinyin big-py">' + py + '</span></div><div class="opts tone-opts">';
    if(spell){
      var forms = shuffle((fin ? w[16] : w[11]).concat([syl[0]]));
      forms.forEach(function(f){
        h += '<button class="opt t' + syl[1] + '" type="button" data-ans="' + esc(f) + '"><span class="big-py">' + esc(f) + '</span></button>';
      });
    } else for(var k = 1; k <= 4; k++){
      h += '<button class="opt t' + k + '" type="button" data-ans="' + esc(withTone(b, k)) + '"><span class="big-py">' + esc(withTone(b, k)) + '</span>' +
           '<small>' + esc(t(UI.tn[k-1])) + '</small></button>';
    }
    gameBox().innerHTML = h + '</div>';
    $("again").addEventListener("click", function(){ say(w[0]); });
    var bs = gameBox().querySelectorAll(".opt");
    for(var i=0;i<bs.length;i++) bs[i].addEventListener("click", function(){ pickAsk(this, this.getAttribute("data-ans")); });
    setTimeout(function(){ gsay(w[0]); }, 250);
  }
  function pickAsk(el, ans){
    if(g.busy) return;
    var w = g.target, ti = tgt(w), tone = w[2][ti][1];
    if(ans === w[2][ti][0]){
      g.busy = true;
      if(g.first) g.score++;
      el.classList.add("right");
      var ask = gameBox().querySelector(".ask");
      if(ask){ ask.textContent = w[2][ti][0]; ask.className = "hl t" + tone; }
      var bs = gameBox().querySelectorAll(".opt"); for(var i=0;i<bs.length;i++) bs[i].disabled = true;
      say(w[0]);
      setTimeout(nextRound, 1600);
    } else {
      g.first = false;
      el.classList.remove("wrong"); void el.offsetWidth; el.classList.add("wrong");
      setTimeout(function(){ gsay(w[0]); }, 380);
    }
  }

  // game sounds: nothing plays after the full-screen layer of a lesson page has been closed
  function gsay(k){ if(P.overlay && mode !== "game") return; say(k); }
  function soundOf(w){ var k = ""; for(var i=0;i<w[2].length;i++) k += w[2][i][0] + w[2][i][1] + " "; return k; }
  function picOf(w){ return w[7] || w[5] || w[0]; }
  // do two answers look alike? the same picture, or look-alike tags that clash (w[13])
  function clash(a, b){
    if(picOf(a) === picOf(b)) return true;
    if(!a[13] || !b[13]) return false;
    var A = String(a[13]).split(" "), B = String(b[13]).split(" ");
    for(var i = 0; i < A.length; i++) for(var j = 0; j < B.length; j++){
      var x = A[i], y = B[j], cx = x.charAt(0), cy = y.charAt(0);
      if(x === y && cx !== "#" && cx !== "!") return true;
      if(cx === "!" && (y === "#" + x.slice(1) || y === x.slice(1))) return true;
      if(cy === "!" && (x === "#" + y.slice(1) || x === y.slice(1))) return true;
    }
    return false;
  }
  // the words a game asks, in this kind of game (only clear pictures in "pics", only words with a toned syllable in "tone" …)
  function gamePool(){
    var pl = pool(); if(pl.length < 2) pl = W.slice();
    if(g.kind === "pics"){ var qp = pl.filter(function(w){ return w[12] !== false; }); if(qp.length >= (P.moreOptions ? 1 : 3)) pl = qp; }   // only clear pictures are asked
    if(g.kind === "tone"){ var tp = tonePool(pl); if(tp.length) pl = tp; }
    if(g.kind === "spell"){ var sp = spellPool(pl); if(sp.length) pl = sp; }
    if(g.kind === "fin"){ var fp = finPool(pl); if(fp.length) pl = fp; }
    return pl;
  }
  // the plan of a game: every word at most once, so the game is as long as the page has words, up to ROUNDS — no fixed number of
  // rounds that a small lesson can only fill by asking the same two words in turn. The lesson's own words first, review words
  // (w[15], earlier lessons) fill the rest; the same character twice (他 in two words) is still two different words.
  // PAGE.mix (pinyin cards): the card's own words are all asked and the neighbours' words fill up to ROUNDS, in one shuffle —
  // so the child cannot tell from the round number whose letter the answer is.
  function plan(pl){
    var own = [], rev = [], seen = {};
    for(var i = 0; i < pl.length; i++){ if(seen[pl[i][0]]) continue; seen[pl[i][0]] = 1; (pl[i][15] ? rev : own).push(pl[i]); }
    if(P.mix) return shuffle(own.concat(shuffle(rev).slice(0, Math.max(0, ROUNDS - own.length)))).slice(0, ROUNDS);
    return shuffle(shuffle(own).concat(shuffle(rev)).slice(0, ROUNDS));
  }
  function nextRound(){
    if(P.overlay && mode !== "game") return;      // the layer was closed while a round was waiting
    var pl = gamePool();
    if(g.round >= g.plan.length) return finish();
    if(g.kind === "tone" || g.kind === "spell" || g.kind === "fin"){
      g.round++; g.first = true; g.busy = false;
      return roundAsk(pl);
    }
    g.round++; g.first = true; g.busy = false;
    pickTarget();
    // never offer two answers that sound the same (他 她 它) or, with pictures, look the same (哥 and 哥哥 share one drawing)
    var tSound = soundOf(g.target), shown = [g.target];
    var more = g.kind === "pics" && P.moreOptions ? P.moreOptions : (g.kind === "chars" && P.moreChars ? P.moreChars : []);
    var others = [], want = Math.min(OPTS, pl.length + more.length) - 1;
    // wrong answers: the page's own words first, then words from earlier lessons (pictures: clear pictures only)
    shuffle(pl.slice()).concat(shuffle(more.slice())).forEach(function(w){
      if(others.length >= want || w[0] === g.target[0] || w[1] === g.target[1] || soundOf(w) === tSound) return;
      if(g.kind === "pics"){ for(var q = 0; q < shown.length; q++) if(clash(shown[q], w)) return; shown.push(w); }
      others.push(w);
    });
    var opts = shuffle(others.concat([g.target]));
    var box = gameBox();
    var h = '<div class="gbar"><button class="again" type="button" id="again">' + esc(t(UI.again)) + '</button>' +
            '<span class="round">' + esc(t(UI.round)) + g.round + ' / ' + g.plan.length + '</span>' +
            '<span class="score">★ ' + g.score + '</span></div><div class="opts">';
    opts.forEach(function(w, i){
      h += '<button class="opt" type="button" data-i="' + i + '" aria-label="' + esc(t(UI.option)) + (i+1) + '">' +
           (g.kind === "pics" ? '<span class="pic">' + picHtml(w) + '</span>' : '<span class="hanzi">' + hanziHtml(w) + '</span>') +
           '<span class="pinyin">' + pinyinHtml(w[2], w[9]) + '</span></button>';
    });
    box.innerHTML = h + '</div>';
    $("again").addEventListener("click", function(){ say(g.target[0]); });
    var bs = box.querySelectorAll(".opt");
    for(var i=0;i<bs.length;i++) bs[i].addEventListener("click", function(){ pick(this, opts[+this.getAttribute("data-i")]); });
    setTimeout(function(){ gsay(g.target[0]); }, 250);
  }
  function pick(el, w){
    if(g.busy) return;
    if(w[0] === g.target[0]){
      g.busy = true;
      if(g.first) g.score++;
      el.classList.add("right", "reveal");
      if(g.kind === "pics") el.insertAdjacentHTML("beforeend", '<span class="hanzi">' + hanziHtml(w) + '</span>');
      var bs = gameBox().querySelectorAll(".opt"); for(var i=0;i<bs.length;i++) bs[i].disabled = true;
      say(w[0]);
      setTimeout(nextRound, 1500);
    } else {
      g.first = false;
      el.classList.remove("wrong"); void el.offsetWidth; el.classList.add("wrong");
      setTimeout(function(){ gsay(g.target[0]); }, 380);
    }
  }
  function finish(){
    var n = g.plan.length, pct = n ? g.score / n : 0;
    g.live = false;
    track("game_done", {score: g.score, rounds: n});
    var stars = pct >= 0.9 ? "★★★" : pct >= 0.6 ? "★★" : "★";
    gameBox().innerHTML = '<div class="done"><div class="stars">' + stars + '</div>' +
      '<h2>' + (pct >= 0.9 ? "太棒了！ " + esc(t(UI.great)) : pct >= 0.6 ? "很好！ " + esc(t(UI.good)) : "加油！ " + esc(t(UI.keep))) + '</h2>' +
      '<p>' + g.score + ' / ' + n + esc(t(UI.first)) + '</p>' +
      '<button class="big" type="button" id="again2">' + esc(t(UI.replay)) + '</button></div>';
    $("again2").addEventListener("click", startGame);
  }

  /* ---------- modes ---------- */
  var mode = "learn";
  function setMode(m){
    mode = m;
    if(P.overlay){
      // Book lessons (PAGE.overlay): the page itself never changes mode. The game opens in a full-screen layer (#govl around #game)
      // and closes back to the same scroll position. Opened by window.HHmode("game") (assets/book.js) or a link ending in #game.
      var ov = $("govl"), on = m === "game";
      if(ov) ov.hidden = !on;
      gameBox().hidden = !on;
      if(on){ document.body.classList.add("game-open"); showStart(); }
      else { document.body.classList.remove("game-open"); for(var ck in clips){ try { clips[ck].pause(); } catch(e){} } }
      try { history.replaceState(null, "", on ? "#game" : location.pathname + location.search); } catch(e){}
      return;
    }
    var ms = document.querySelectorAll("[data-mode]");
    for(var i=0;i<ms.length;i++) ms[i].setAttribute("aria-pressed", String(ms[i].getAttribute("data-mode") === m));
    $("grid").hidden = m !== "learn";
    $("pattern").hidden = m !== "learn" || !S.length;
    gameBox().hidden = m !== "game";
    if($("guess")) $("guess").hidden = m !== "learn";
    var pr = ["print", "printnote", "printbox"];           // 打印 at the bottom of a topic page
    for(var pi = 0; pi < pr.length; pi++){ var pe = $(pr[pi]); if(pe) pe.hidden = m !== "learn"; }
    if(m === "game") showStart();
    try { history.replaceState(null, "", m === "game" ? "#game" : location.pathname); } catch(e){}
  }

  window.HHsay = say;   // pinyin cards play their big letter through the same player
  window.HHsayT = sayT; // book lessons: 生字, sentences and conversation lines with the translation (assets/book.js)
  window.HHmode = setMode;

  /* ---------- boot: tiles first, so nothing else can stop them ---------- */
  renderGrid();
  try { buildFilters(); } catch(e){}
  try { renderPattern(); } catch(e){}
  var ms = document.querySelectorAll("[data-mode]");
  for(var i=0;i<ms.length;i++) ms[i].addEventListener("click", function(){ setMode(this.getAttribute("data-mode")); });
  if(OPEN) showStart();
  /* #wmodes — Learn / Read / Speak for the cards (the same switch as on the book lessons; the mode is kept for the session
     under the same key, so a child who chose "Speak" on a lesson finds it on the pinyin cards too). Not on lessons: book.js. */
  try { (function(){
    var wm = $("wmodes"); if(!wm || P.overlay) return;
    var wbtns = wm.querySelectorAll("[data-wm]"), wcur = "";
    function setWm(m, keep){
      if(m !== "read" && m !== "speak") m = "learn";
      wcur = m;
      document.body.classList.remove("wm-learn", "wm-read", "wm-speak");
      document.body.classList.add("wm-" + m);
      for(var i=0;i<wbtns.length;i++) wbtns[i].setAttribute("aria-pressed", String(wbtns[i].getAttribute("data-wm") === m));
      var on = document.querySelectorAll("#grid .tile.on");               // cards opened before the switch close again
      for(var k=0;k<on.length;k++) on[k].classList.remove("on");
      if(!keep){ try { sessionStorage.setItem("hh-words-mode", m); } catch(e){} }
    }
    for(var w0=0;w0<wbtns.length;w0++) wbtns[w0].addEventListener("click", function(){
      var m = this.getAttribute("data-wm");
      if(m === wcur) return;
      setWm(m);
      try { if(window.HH && HH.track) HH.track("words_mode", {mode: wcur, page: location.pathname}); } catch(e){}
    });
    var saved = ""; try { saved = sessionStorage.getItem("hh-words-mode") || ""; } catch(e){}
    setWm(saved, true);
  })(); } catch(e){}
  var hidden = false;
  function labelGuess(){ var gb = $("guess"); if(gb) gb.textContent = t(hidden ? UI.show : UI.hide); }
  if($("guess")) $("guess").addEventListener("click", function(){
    hidden = !hidden;
    if(hidden) document.body.classList.add("names-hidden"); else document.body.classList.remove("names-hidden");
    this.setAttribute("aria-pressed", String(hidden));
    labelGuess();
  });
  labelGuess();
  function labelNote(){ if(!P.audio){ var n = $("audionote"); if(n) n.textContent = t(UI.soon); } }
  labelNote();
  if(window.HH) HH.on(function(){
    if(PRE){ var op = document.querySelectorAll("#grid .tile.on"); for(var oi = 0; oi < op.length; oi++) op[oi].classList.remove("on"); }   // as a redraw did
    renderGrid();
    try { buildFilters(); } catch(e){}
    try { renderPattern(); } catch(e){}
    labelGuess(); labelNote();
    if(mode === "game" || (OPEN && !g.live)) showStart();
  });
  if(location.hash === "#game" && gameBox()){                      // a lesson without a game (too few words) has no #game
    if(OPEN){ try { gameBox().scrollIntoView({block: "start"}); } catch(e){} }
    else setMode("game");
  }
  // a link to one word, e.g. /food/#w-bo1cai4 (the home page links to the spinach card): bring its tile into view and mark it
  try {
    var wm = /^#w-([A-Za-z0-9_\/-]+)$/.exec(location.hash || "");
    if(wm) setTimeout(function(){
      try {
        var el = document.querySelector('.tile[data-w="' + wm[1] + '"]');
        if(el){ el.classList.add("on", "hl"); el.scrollIntoView({block: "center"}); }
      } catch(e){}
    }, 350);
  } catch(e){}
})();
