/* Shared engine for theme word pages (food, drinks, …).
   Each page defines window.PAGE before loading this file:
   { audio: bool, audioV: "1",
     cats: [[id, zh, pinyinMarked, en, nl, pl, ru], …],        // filter buttons (optional)
     words: [[key, hz, [[syl, tone]…], en, nl, emoji, cat, img, pl, target, ru], …],
       target (optional, null on theme pages) = index of the syllable being practised (pinyin pages): it is highlighted.
     audioBase / imgBase (optional): folder of the clips / pictures, default "audio/" and "img/".
     sentences: [[key, zh, en, nl, pl, ru], …],
   Meanings and buttons follow the site language (assets/lang.js).
     rounds: 10, options: 6 }
   Two modes: Learn (tap a tile to hear it) and Game (hear a word, find it). */
(function(){
  "use strict";
  var P = window.PAGE || {};
  var W = P.words || [], S = P.sentences || [], C = P.cats || [];
  var ROUNDS = P.rounds || 10, OPTS = P.options || 6;

  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  var UI = {
    all:     {en:"All", nl:"Alle", pl:"Wszystkie", ru:"Все"},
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
    again:   {en:"🔊 Listen again", nl:"🔊 Nog een keer", pl:"🔊 Jeszcze raz", ru:"🔊 Ещё раз"},
    round:   {en:"Round ", nl:"Ronde ", pl:"Runda ", ru:"Раунд "},
    option:  {en:"option ", nl:"keuze ", pl:"opcja ", ru:"вариант "},
    great:   {en:"Great!", nl:"Super!", pl:"Super!", ru:"Отлично!"},
    good:    {en:"Well done!", nl:"Goed zo!", pl:"Brawo!", ru:"Молодец!"},
    keep:    {en:"Keep going!", nl:"Ga zo door!", pl:"Tak trzymaj!", ru:"Не сдавайся!"},
    first:   {en:" right first time", nl:" in één keer goed", pl:" dobrze za pierwszym razem", ru:" с первого раза"},
    replay:  {en:"▶ Play again", nl:"▶ Nog een keer spelen", pl:"▶ Zagraj jeszcze raz", ru:"▶ Сыграть ещё раз"},
    hide:    {en:"Hide names", nl:"Namen verbergen", pl:"Ukryj nazwy", ru:"Скрыть названия"},
    show:    {en:"Show names", nl:"Namen tonen", pl:"Pokaż nazwy", ru:"Показать названия"},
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
    try {
      if(!a){ a = new Audio((P.audioBase || "audio/") + key + ".m4a?v=" + (P.audioV || "1")); a.preload = "auto"; clips[key] = a; }
      for(var k in clips){ if(clips[k] !== a){ try { clips[k].pause(); } catch(e){} } }
      a.currentTime = 0;
      if(el){ el.classList.add("playing"); a.onended = function(){ el.classList.remove("playing"); }; }
      var pr = a.play(); if(pr && pr.catch) pr.catch(function(){});
    } catch(e){}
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
    if(tgt == null) return esc(hz);
    var h = "";
    for(var i = 0; i < hz.length; i++) h += '<span class="' + (i === tgt ? "hl" : "dim") + '">' + esc(hz.charAt(i)) + '</span>';
    return h;
  }
  function picHtml(w){
    var emoji = w[5], img = w[7];
    if(!img) return esc(emoji);
    return '<img src="' + esc(P.imgBase || "img/") + esc(img) + '" alt="" width="54" height="54" decoding="async" loading="lazy"' +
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
      b.addEventListener("click", function(){ current = value; syncFilters(); renderGrid(); if(mode === "game") showStart(); });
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
  function renderGrid(){
    var g = $("grid"); g.innerHTML = "";
    pool().forEach(function(w){
      var b = document.createElement("button");
      b.type = "button"; b.className = "tile";
      b.setAttribute("aria-label", meaning(w) + t(UI.tapHear));
      b.innerHTML = '<span class="pic">' + picHtml(w) + '</span>' +
        '<span class="hanzi" data-n="' + w[1].length + '">' + hanziHtml(w) + '</span>' +
        '<span class="pinyin">' + pinyinHtml(w[2], w[9]) + '</span>' +
        '<span class="en">' + esc(meaning(w)) + '</span>';
      b.addEventListener("click", function(){ b.classList.add("on"); say(w[0]); });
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
    for(var i=0;i<bs.length;i++) bs[i].addEventListener("click", function(){ say(this.getAttribute("data-k"), this); });
  }

  /* ---------- game ---------- */
  var g = { round:0, score:0, target:null, first:true, recent:[], kind:"pics", busy:false };
  function gameBox(){ return $("game"); }
  function showStart(){
    var box = gameBox();
    box.innerHTML =
      '<div class="start"><h2>听一听，找一找 · ' + esc(t(UI.find)) + '</h2>' +
      '<p>' + esc(t(g.kind === "pics" ? UI.introP : UI.introC)) + ' ' + ROUNDS + esc(t(UI.rounds)) + '</p>' +
      '<button class="big" type="button" id="go">' + esc(t(UI.start)) + '</button>' +
      '<div class="kind"><span class="seg" role="group" aria-label="Game type">' +
      '<button type="button" data-kind="pics" aria-pressed="' + (g.kind === "pics") + '">' + esc(t(UI.kindP)) + '</button>' +
      '<button type="button" data-kind="chars" aria-pressed="' + (g.kind === "chars") + '">' + esc(t(UI.kindC)) + '</button></span></div></div>';
    $("go").addEventListener("click", startGame);
    var ks = box.querySelectorAll("[data-kind]");
    for(var i=0;i<ks.length;i++) ks[i].addEventListener("click", function(){ g.kind = this.getAttribute("data-kind"); showStart(); });
  }
  function track(name, extra){
    try { if(window.HH && HH.track){ var p = {page: location.pathname, kind: g.kind}; for(var k in extra) p[k] = extra[k]; HH.track(name, p); } } catch(e){}
  }
  function startGame(){ g.round = 0; g.score = 0; g.recent = []; track("game_start", {}); nextRound(); }
  function nextRound(){
    var pl = pool(); if(pl.length < 2) pl = W.slice();
    if(g.round >= ROUNDS) return finish();
    g.round++; g.first = true; g.busy = false;
    var choices = pl.filter(function(w){ return g.recent.indexOf(w[0]) < 0; });
    if(!choices.length) choices = pl.slice();
    g.target = choices[Math.floor(Math.random()*choices.length)];
    g.recent.push(g.target[0]); if(g.recent.length > Math.min(5, pl.length - 1)) g.recent.shift();
    var others = shuffle(pl.filter(function(w){ return w[0] !== g.target[0]; })).slice(0, Math.min(OPTS, pl.length) - 1);
    var opts = shuffle(others.concat([g.target]));
    var box = gameBox();
    var h = '<div class="gbar"><button class="again" type="button" id="again">' + esc(t(UI.again)) + '</button>' +
            '<span class="round">' + esc(t(UI.round)) + g.round + ' / ' + ROUNDS + '</span>' +
            '<span class="score">⭐ ' + g.score + '</span></div><div class="opts">';
    opts.forEach(function(w, i){
      h += '<button class="opt" type="button" data-i="' + i + '" aria-label="' + esc(t(UI.option)) + (i+1) + '">' +
           (g.kind === "pics" ? '<span class="pic">' + picHtml(w) + '</span>' : '<span class="hanzi">' + hanziHtml(w) + '</span>') +
           '<span class="pinyin">' + pinyinHtml(w[2], w[9]) + '</span></button>';
    });
    box.innerHTML = h + '</div>';
    $("again").addEventListener("click", function(){ say(g.target[0]); });
    var bs = box.querySelectorAll(".opt");
    for(var i=0;i<bs.length;i++) bs[i].addEventListener("click", function(){ pick(this, opts[+this.getAttribute("data-i")]); });
    setTimeout(function(){ say(g.target[0]); }, 250);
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
      setTimeout(function(){ say(g.target[0]); }, 380);
    }
  }
  function finish(){
    var pct = g.score / ROUNDS;
    track("game_done", {score: g.score, rounds: ROUNDS});
    var stars = pct >= 0.9 ? "⭐⭐⭐" : pct >= 0.6 ? "⭐⭐" : "⭐";
    gameBox().innerHTML = '<div class="done"><div class="stars">' + stars + '</div>' +
      '<h2>' + (pct >= 0.9 ? "太棒了！ " + esc(t(UI.great)) : pct >= 0.6 ? "很好！ " + esc(t(UI.good)) : "加油！ " + esc(t(UI.keep))) + '</h2>' +
      '<p>' + g.score + ' / ' + ROUNDS + esc(t(UI.first)) + '</p>' +
      '<button class="big" type="button" id="again2">' + esc(t(UI.replay)) + '</button></div>';
    $("again2").addEventListener("click", startGame);
  }

  /* ---------- modes ---------- */
  var mode = "learn";
  function setMode(m){
    mode = m;
    var ms = document.querySelectorAll("[data-mode]");
    for(var i=0;i<ms.length;i++) ms[i].setAttribute("aria-pressed", String(ms[i].getAttribute("data-mode") === m));
    $("grid").hidden = m !== "learn";
    $("pattern").hidden = m !== "learn" || !S.length;
    gameBox().hidden = m !== "game";
    $("guess").hidden = m !== "learn";
    if(m === "game") showStart();
    try { history.replaceState(null, "", m === "game" ? "#game" : location.pathname); } catch(e){}
  }

  window.HHsay = say;   // pinyin cards play their big letter through the same player

  /* ---------- boot: tiles first, so nothing else can stop them ---------- */
  renderGrid();
  try { buildFilters(); } catch(e){}
  try { renderPattern(); } catch(e){}
  var ms = document.querySelectorAll("[data-mode]");
  for(var i=0;i<ms.length;i++) ms[i].addEventListener("click", function(){ setMode(this.getAttribute("data-mode")); });
  var hidden = false;
  function labelGuess(){ $("guess").textContent = t(hidden ? UI.show : UI.hide); }
  $("guess").addEventListener("click", function(){
    hidden = !hidden;
    if(hidden) document.body.classList.add("names-hidden"); else document.body.classList.remove("names-hidden");
    this.setAttribute("aria-pressed", String(hidden));
    labelGuess();
  });
  labelGuess();
  function labelNote(){ if(!P.audio){ var n = $("audionote"); if(n) n.textContent = t(UI.soon); } }
  labelNote();
  if(window.HH) HH.on(function(){
    renderGrid();
    try { buildFilters(); } catch(e){}
    try { renderPattern(); } catch(e){}
    labelGuess(); labelNote();
    if(mode === "game") showStart();
  });
  if(location.hash === "#game") setMode("game");
})();
