/* Shared engine for theme word pages (food, drinks, …).
   Each page defines window.PAGE before loading this file:
   { audio: bool, audioV: "1",
     cats: [[id, zh, pinyinMarked, en, nl], …],            // filter buttons (optional)
     words: [[key, hz, [[syl, tone]…], en, nl, emoji, cat, img], …],
     sentences: [[key, zh, en, nl], …],
     rounds: 10, options: 6 }
   Two modes: Learn (tap a tile to hear it) and Game (hear a word, find it). */
(function(){
  "use strict";
  var P = window.PAGE || {};
  var W = P.words || [], S = P.sentences || [], C = P.cats || [];
  var ROUNDS = P.rounds || 10, OPTS = P.options || 6;

  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function shuffle(a){ for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i]; a[i]=a[j]; a[j]=t; } return a; }

  /* ---------- audio ---------- */
  var clips = {};
  function say(key, el){
    if(!P.audio) return;
    var a = clips[key];
    try {
      if(!a){ a = new Audio("audio/" + key + ".m4a?v=" + (P.audioV || "1")); a.preload = "auto"; clips[key] = a; }
      for(var k in clips){ if(clips[k] !== a){ try { clips[k].pause(); } catch(e){} } }
      a.currentTime = 0;
      if(el){ el.classList.add("playing"); a.onended = function(){ el.classList.remove("playing"); }; }
      var pr = a.play(); if(pr && pr.catch) pr.catch(function(){});
    } catch(e){}
  }

  /* ---------- pieces ---------- */
  function pinyinHtml(syls){
    return syls.map(function(s){ return '<span class="t' + (s[1] === 5 ? 0 : s[1]) + '">' + esc(s[0]) + '</span>'; }).join("");
  }
  function picHtml(w){
    var emoji = w[5], img = w[7];
    if(!img) return esc(emoji);
    return '<img src="img/' + esc(img) + '" alt="" width="54" height="54" decoding="async" loading="lazy"' +
           ' data-e="' + esc(emoji) + '" onerror="this.parentNode.textContent=this.getAttribute(\'data-e\')">';
  }

  /* ---------- filter ---------- */
  var current = "all";
  function pool(){ return W.filter(function(w){ return current === "all" || w[6] === current; }); }
  function buildFilters(){
    var box = $("filters"); if(!box) return;
    if(C.length < 2){ box.hidden = true; return; }
    function btn(label, value){
      var b = document.createElement("button");
      b.type = "button"; b.className = "filt"; b.setAttribute("data-v", value);
      b.setAttribute("aria-pressed", String(value === current));
      b.innerHTML = label;
      b.addEventListener("click", function(){ current = value; syncFilters(); renderGrid(); if(mode === "game") showStart(); });
      box.appendChild(b);
    }
    btn("All", "all");
    C.forEach(function(c){ btn('<span class="cjk">' + esc(c[1]) + '</span>' + esc(c[3]), c[0]); });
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
      b.setAttribute("aria-label", w[3] + " — tap to hear it in Chinese");
      b.innerHTML = '<span class="pic">' + picHtml(w) + '</span>' +
        '<span class="hanzi" data-n="' + w[1].length + '">' + esc(w[1]) + '</span>' +
        '<span class="pinyin">' + pinyinHtml(w[2]) + '</span>' +
        '<span class="en">' + esc(w[3]) + '<span class="nl">' + esc(w[4]) + '</span></span>';
      b.addEventListener("click", function(){ b.classList.add("on"); say(w[0]); });
      g.appendChild(b);
    });
  }
  function renderPattern(){
    var box = $("pattern"); if(!box || !S.length){ if(box) box.hidden = true; return; }
    var h = '<h2>Say it in a sentence</h2>';
    S.forEach(function(s){
      h += '<div class="line"><span class="zh">' + esc(s[1]) + '</span>' +
           '<button class="say" type="button" data-k="' + esc(s[0]) + '">▶ Play</button>' +
           '<span class="tr">' + esc(s[2]) + '<span class="nl">' + esc(s[3]) + '</span></span></div>';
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
      '<div class="start"><h2>听一听，找一找 · Listen and find</h2>' +
      '<p>You will hear a word. Tap the right ' + (g.kind === "pics" ? "picture" : "character") + '. ' + ROUNDS + ' rounds.</p>' +
      '<button class="big" type="button" id="go">▶ Start</button>' +
      '<div class="kind"><span class="seg" role="group" aria-label="Game type">' +
      '<button type="button" data-kind="pics" aria-pressed="' + (g.kind === "pics") + '">Find the picture</button>' +
      '<button type="button" data-kind="chars" aria-pressed="' + (g.kind === "chars") + '">Find the character</button></span></div></div>';
    $("go").addEventListener("click", startGame);
    var ks = box.querySelectorAll("[data-kind]");
    for(var i=0;i<ks.length;i++) ks[i].addEventListener("click", function(){ g.kind = this.getAttribute("data-kind"); showStart(); });
  }
  function startGame(){ g.round = 0; g.score = 0; g.recent = []; nextRound(); }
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
    var h = '<div class="gbar"><button class="again" type="button" id="again">🔊 Listen again</button>' +
            '<span class="round">Round ' + g.round + ' / ' + ROUNDS + '</span>' +
            '<span class="score">⭐ ' + g.score + '</span></div><div class="opts">';
    opts.forEach(function(w, i){
      h += '<button class="opt" type="button" data-i="' + i + '" aria-label="option ' + (i+1) + '">' +
           (g.kind === "pics" ? '<span class="pic">' + picHtml(w) + '</span>' : '<span class="hanzi">' + esc(w[1]) + '</span>') +
           '<span class="pinyin">' + pinyinHtml(w[2]) + '</span></button>';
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
      if(g.kind === "pics") el.insertAdjacentHTML("beforeend", '<span class="hanzi">' + esc(w[1]) + '</span>');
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
    var stars = pct >= 0.9 ? "⭐⭐⭐" : pct >= 0.6 ? "⭐⭐" : "⭐";
    gameBox().innerHTML = '<div class="done"><div class="stars">' + stars + '</div>' +
      '<h2>' + (pct >= 0.9 ? "太棒了！ Great!" : pct >= 0.6 ? "很好！ Well done!" : "加油！ Keep going!") + '</h2>' +
      '<p>' + g.score + ' / ' + ROUNDS + ' right first time</p>' +
      '<button class="big" type="button" id="again2">▶ Play again</button></div>';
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

  /* ---------- boot: tiles first, so nothing else can stop them ---------- */
  renderGrid();
  try { buildFilters(); } catch(e){}
  try { renderPattern(); } catch(e){}
  var ms = document.querySelectorAll("[data-mode]");
  for(var i=0;i<ms.length;i++) ms[i].addEventListener("click", function(){ setMode(this.getAttribute("data-mode")); });
  var hidden = false;
  $("guess").addEventListener("click", function(){
    hidden = !hidden;
    document.body.classList.toggle("names-hidden", hidden);
    this.setAttribute("aria-pressed", String(hidden));
    this.textContent = hidden ? "Show names" : "Hide names";
  });
  if(!P.audio){ var n = $("audionote"); if(n) n.textContent = "Sound is being recorded — coming very soon."; }
  if(location.hash === "#game") setMode("game");
})();
