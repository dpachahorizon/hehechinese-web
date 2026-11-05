/* 熊猫快跑 · Panda run (/play/). ES5 only, every risky call in try/catch.
   Data: window.RUN_DATA from play/data.js (build-runner.py):
     sets: [{id, names:[en,nl,pl,ru], zh, kinds:["pics","chars"], audio, page,
             words: [[key, hz, [[syl,tone]…], [en,nl,pl,ru], picUrl, audioUrl, cat, practisedSyllable, [wrongSpellings],
                      pictureQuestion (false = never asked in "pics"), lookAlikeGroup, review (1 = a word of an earlier lesson)], …],
             more / moreChars (book lessons with too few of their own): wrong answers from earlier lessons, "pics" / "chars",
             a run asks every word of the set once (up to N_WORDS; the lesson's own words first, review words fill the rest)}]
   Modes (kind): pics = pictures on the lanes, chars = characters, spell = how the practised syllable is written
   (bēi / pēi / mēi; wrong ones are real pinyin from the pinyin cards), tone = that syllable in three tones.
   fin = the same for the final of that syllable (b? → bái / béi / bói), wrong ones in w[12] (book lessons of finals; w[11] is then 0 or 1).
   In spell/fin/tone a card at the top shows the picture and the word with the syllable hidden (?ēi / b? / bei).
   Game: a word is spoken, a row of three things comes down three lanes, the panda runs into the right one.
   Between words a short line of stars to catch. No game over: a mistake makes the panda trip and slows the run,
   and the word comes back later. 15 words per run. Link: /play/?set=food&kind=pics; a lesson: /play/<book>/<set>/ (window.RUN_PICK) */
(function(){
  "use strict";
  var D = window.RUN_DATA || {sets: []};
  function $(id){ return document.getElementById(id); }
  function t(v){ return window.HH ? HH.t(v) : v.en; }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function shuffle(a){ for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var x=a[i]; a[i]=a[j]; a[j]=x; } return a; }
  function lang(){ return (window.HH && HH.lang) || "en"; }
  function nm(arr){ var i = {en:0, nl:1, pl:2, ru:3}[lang()]; return (arr && (arr[i] || arr[0])) || ""; }
  function track(name, p){ try { if(window.HH && HH.track) HH.track(name, p); } catch(e){} }

  var UI = {
    words:  {en:"Words: ", nl:"Woorden: ", pl:"Słów: ", ru:"Слов: "},
    chars:  {en:"Characters: ", nl:"Karakters: ", pl:"Znaków: ", ru:"Иероглифов: "},
    countries:{en:"Countries: ", nl:"Landen: ", pl:"Krajów: ", ru:"Стран: "},
    kinds:  {pics:{en:"Pictures", nl:"Plaatjes", pl:"Obrazki", ru:"Картинки"}, chars:{en:"Characters", nl:"Karakters", pl:"Znaki", ru:"Иероглифы"},
             spell:{en:"Letters", nl:"Letters", pl:"Litery", ru:"Буквы"}, fin:{en:"Finals", nl:"Eindklanken", pl:"Końcówki", ru:"Финали"},
             tone:{en:"Tones", nl:"Tonen", pl:"Tony", ru:"Тоны"}},
    hints:  {pics:{en:"Pictures: also for little ones who can't read yet.", nl:"Plaatjes: ook voor kleintjes die nog niet lezen.", pl:"Obrazki: także dla maluchów, które jeszcze nie czytają.", ru:"Картинки: и для малышей, которые ещё не читают."},
             chars:{en:"Hear the word, run to its characters.", nl:"Hoor het woord, ren naar de karakters.", pl:"Usłysz słowo i biegnij do jego znaków.", ru:"Услышь слово и беги к его иероглифам."},
             spell:{en:"Hear the word, run to the right spelling of the hidden syllable.", nl:"Hoor het woord, ren naar de goede schrijfwijze van de verborgen lettergreep.", pl:"Usłysz słowo i biegnij do właściwego zapisu ukrytej sylaby.", ru:"Услышь слово и беги к правильной записи спрятанного слога."},
             fin:{en:"Hear the word, run to the right ending of the hidden syllable.", nl:"Hoor het woord, ren naar de goede eindklank van de verborgen lettergreep.", pl:"Usłysz słowo i biegnij do właściwej końcówki ukrytej sylaby.", ru:"Услышь слово и беги к правильному финалю спрятанного слога."},
             tone:{en:"Hear the word, run to the right tone.", nl:"Hoor het woord, ren naar de goede toon.", pl:"Usłysz słowo i biegnij do właściwego tonu.", ru:"Услышь слово и беги к правильному тону."}},
    again:  {en:"Again", nl:"Nog eens", pl:"Jeszcze raz", ru:"Ещё раз"},
    tip:    {en:"Tap a lane or swipe", nl:"Tik op een baan of veeg", pl:"Dotknij toru albo przesuń palcem", ru:"Нажми на дорожку или проведи пальцем"},
    tipKeys:{en:"← → or tap a lane", nl:"← → of klik op een baan", pl:"← → albo kliknij tor", ru:"← → или нажми на дорожку"},
    great:  {en:"Great!", nl:"Super!", pl:"Super!", ru:"Отлично!"},
    good:   {en:"Well done!", nl:"Goed zo!", pl:"Brawo!", ru:"Молодец!"},
    keep:   {en:"Keep going!", nl:"Ga zo door!", pl:"Tak trzymaj!", ru:"Не сдавайся!"},
    first:  {en:" right first time", nl:" in één keer goed", pl:" dobrze za pierwszym razem", ru:" с первого раза"},
    tapHear:{en:"Tap to hear them again:", nl:"Tik om ze nog eens te horen:", pl:"Dotknij, żeby posłuchać jeszcze raz:", ru:"Нажми, чтобы послушать ещё раз:"},
    replay: {en:"▶ Play again", nl:"▶ Nog een keer spelen", pl:"▶ Zagraj jeszcze raz", ru:"▶ Сыграть ещё раз"},
    menu:   {en:"Choose other words", nl:"Andere woorden kiezen", pl:"Wybierz inne słowa", ru:"Выбрать другие слова"},
    noSound:{en:"Sound for these words is still being recorded — the game plays without it.", nl:"Het geluid voor deze woorden wordt nog opgenomen — het spel werkt ook zonder.", pl:"Dźwięk do tych słów jest jeszcze nagrywany — gra działa i bez niego.", ru:"Звук для этих слов ещё записывается — игра работает и без него."}
  };

  /* ---------------- menu ---------------- */
  var sel = {set: null, kind: "pics"};
  function q(name){ var m = new RegExp("[?&#]" + name + "=([^&#]+)").exec(location.search + location.hash); return m ? decodeURIComponent(m[1]) : ""; }
  function setById(id){ for(var i=0;i<D.sets.length;i++) if(D.sets[i].id === id) return D.sets[i]; return null; }
  var MARK = {a:"āáǎà", e:"ēéěè", i:"īíǐì", o:"ōóǒò", u:"ūúǔù", "ü":"ǖǘǚǜ"}, PLAIN = {};
  for(var mv in MARK) for(var mi = 0; mi < 4; mi++) PLAIN[MARK[mv].charAt(mi)] = mv;
  function bare(syl){ var o = ""; for(var i = 0; i < syl.length; i++){ var c = syl.charAt(i); o += PLAIN[c] || c; } return o; }
  function withTone(b, tone){            // tone mark on a > e > o (ou) > last of i/u/ü (same rule as theme.js)
    var at = b.indexOf("a"); if(at < 0) at = b.indexOf("e"); if(at < 0) at = b.indexOf("o");
    if(at < 0) for(var i = b.length - 1; i >= 0; i--){ if("iuü".indexOf(b.charAt(i)) >= 0){ at = i; break; } }
    if(at < 0) return b;
    return b.slice(0, at) + MARK[b.charAt(at)].charAt(tone - 1) + b.slice(at + 1);
  }
  function initialOf(syl){ var m = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/.exec(syl); return m ? m[1] : ""; }
  function tsyl(w){ return w[2][w[7] || 0] || w[2][0]; }       // the practised syllable [text, tone]
  function pool(set, kind){
    var out = [];
    for(var i=0;i<set.words.length;i++){
      var w = set.words[i], sy = tsyl(w);
      if(kind === "pics" ? (w[4] && w[9] !== false) : kind === "spell" ? (w[8] && w[8].length >= 2) : kind === "fin" ? (w[12] && w[12].length >= 2) : kind === "tone" ? (sy && sy[1] >= 1 && sy[1] <= 4) : true) out.push(w);
    }
    return out;
  }
  function drawMenu(){
    var box = $("rsets"); if(!box) return;
    var h = "";
    for(var i=0;i<D.sets.length;i++){
      var s = D.sets[i], pv = "", c = 0;
      for(var j=0;j<s.words.length && c<3;j++){
        var w = s.words[j];
        if(s.kinds[0] === "pics"){ if(w[4]){ pv += '<img src="' + esc(w[4]) + '" alt="" width="42" height="42">'; c++; } }
        else if(s.kinds[0] === "spell" || s.kinds[0] === "fin"){ var y = tsyl(w); if(y[1] >= 1 && y[1] <= 4){ pv += '<span class="py t' + y[1] + 'c">' + esc(y[0]) + '</span>'; c++; } }
        else { pv += '<span class="hz' + (w[1].length > 1 ? ' hzl' : '') + '">' + esc(w[1]) + '</span>'; c++; }      // 对不起: one line, smaller
      }
      h += '<button type="button" class="rset" data-set="' + esc(s.id) + '" aria-pressed="' + (sel.set === s ? "true" : "false") + '">' +
           '<span class="pv">' + pv + '</span><span class="zh">' + esc(s.zh) + '</span><span class="nm">' + esc(nm(s.names)) + '</span>' +
           '<span class="n">' + t(s.id === "words" ? UI.chars : s.id === "countries" ? UI.countries : UI.words) + s.words.length + '</span></button>';
    }
    box.innerHTML = h;
    var bs = box.getElementsByTagName("button");
    for(var k=0;k<bs.length;k++) bs[k].onclick = function(){ pickSet(setById(this.getAttribute("data-set"))); };
    drawKinds();
  }
  function pickSet(s){
    if(!s) return; sel.set = s;
    if(s.kinds.indexOf(sel.kind) < 0) sel.kind = s.kinds[0];
    var bs = $("rsets").getElementsByTagName("button");
    for(var k=0;k<bs.length;k++) bs[k].setAttribute("aria-pressed", bs[k].getAttribute("data-set") === s.id ? "true" : "false");
    drawKinds();
  }
  function drawKinds(){
    var s = sel.set, seg = $("rkseg"), h = "";
    if(!s || !seg) return;
    for(var k=0;k<s.kinds.length;k++)
      h += '<button type="button" data-kind="' + s.kinds[k] + '" aria-pressed="' + (s.kinds[k] === sel.kind ? "true" : "false") + '">' + esc(t(UI.kinds[s.kinds[k]])) + '</button>';
    seg.innerHTML = h;
    var bs = seg.getElementsByTagName("button");
    for(var j=0;j<bs.length;j++) bs[j].onclick = function(){ sel.kind = this.getAttribute("data-kind"); drawKinds(); };
    $("rkhint").textContent = t(UI.hints[sel.kind]);
    $("rnote").textContent = s && !s.audio ? t(UI.noSound) : "";
  }

  /* ---------------- sound ---------------- */
  var AC = null, bufs = {}, el = null, sfxOn = true;
  function audioInit(firstUrl){
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      if(C && !AC) AC = new C();
      if(AC && AC.resume) AC.resume();
      if(AC){ var b = AC.createBuffer(1, 1, 22050), s = AC.createBufferSource(); s.buffer = b; s.connect(AC.destination); s.start ? s.start(0) : s.noteOn(0); }
    } catch(e){ AC = null; }
    try {
      if(!el){ el = new Audio(); el.preload = "auto"; }
      if(firstUrl){ el.muted = true; el.src = firstUrl; var p = el.play(); var un = function(){ try { el.pause(); el.muted = false; } catch(e){} }; if(p && p.then) p.then(un, un); else un(); }
    } catch(e){ el = null; }
  }
  function loadClip(url){
    if(!AC || !url || bufs[url]) return;
    bufs[url] = "loading";
    try {
      var x = new XMLHttpRequest(); x.open("GET", url, true); x.responseType = "arraybuffer";
      x.onload = function(){
        if(x.status !== 200 && x.status !== 0){ bufs[url] = null; return; }
        try { AC.decodeAudioData(x.response, function(b){ bufs[url] = b; }, function(){ bufs[url] = null; }); } catch(e){ bufs[url] = null; }
      };
      x.onerror = function(){ bufs[url] = null; };
      x.send();
    } catch(e){ bufs[url] = null; }
  }
  function say(w){
    if(!w || !G.set.audio) return;
    var url = w[5], b = bufs[url];
    try {
      if(AC && b && b !== "loading"){
        if(AC.state === "suspended" && AC.resume) AC.resume();
        var s = AC.createBufferSource(); s.buffer = b; s.connect(AC.destination); s.start ? s.start(0) : s.noteOn(0); return;
      }
    } catch(e){}
    try { if(el){ el.muted = false; el.src = url; el.currentTime = 0; var p = el.play(); if(p && p.catch) p.catch(function(){}); } } catch(e){}
  }
  function tone(f, f2, dur, type, vol, delay){
    if(!AC || !sfxOn) return;
    try {
      var t0 = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
      o.type = type || "sine"; o.frequency.setValueAtTime(f, t0);
      if(f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0 + dur + 0.02);
    } catch(e){}
  }
  function sfxGood(){ tone(660, 0, 0.12, "triangle", 0.11); tone(990, 0, 0.18, "triangle", 0.11, 0.09); }
  function sfxBad(){ tone(180, 90, 0.28, "square", 0.05); }
  function sfxStar(){ tone(1320 + Math.random()*200, 1800, 0.08, "sine", 0.05); }

  /* ---------------- pictures ---------------- */
  var imgs = {};
  function img(url){
    if(!url) return null;
    var im = imgs[url];
    if(!im){ im = new Image(); im.onload = function(){ im.ok = true; }; im.onerror = function(){ im.bad = true; }; im.src = url; imgs[url] = im; }
    return im.ok ? im : null;
  }

  /* ---------------- game state ---------------- */
  var N_WORDS = 15, SPAWN = 9.5, PD = 1.25, V0 = 2.0, VMAX = 3.6, SAY_D = SPAWN + 2.2, QUIET = 1.7;
  var TRIP = 0.7, TRIP_V = 0.35, REV_OK = 1700, REV_BAD = 3200, FLY_T = 0.6;
  // after a mistake the next word waits until the picture panel is gone: the panda trips (TRIP s at TRIP_V speed), then runs
  // on; QUIET_BAD is the distance (in seconds at full speed) that makes the next word come 0.2 s after the panel hides
  var QUIET_BAD = REV_BAD / 1000 + 0.2 - TRIP * (1 - TRIP_V);
  var G = null, cv, cx, W = 0, H = 0, DPR = 1, raf = 0, last = 0;

  // the words of a run: every word once, so a small lesson is a short run (Dave, 15 Oct 2026) — a word answered wrong still comes back
  // later in the same run. The lesson's own words first; words of earlier lessons (w[11] = 1, "Lesson 5 + review of lessons 3–4")
  // fill the rest, up to N_WORDS. The same plan as assets/theme.js.
  function runPlan(pl){
    var own = [], rev = [], seen = {};
    for(var i = 0; i < pl.length; i++){ if(seen[pl[i][0]]) continue; seen[pl[i][0]] = 1; (pl[i][11] === 1 ? rev : own).push(pl[i]); }
    return shuffle(shuffle(own).concat(shuffle(rev)).slice(0, N_WORDS));
  }

  function newGame(){
    var s = sel.set, kind = sel.kind, p = pool(s, kind);
    var q = runPlan(p);
    G = {set: s, kind: kind, pool: p, queue: q, total: q.length, done: 0, firstOk: 0, stars: 0, res: {}, order: [],
         dist: 0, v: V0, lane: 0, px: 0, objs: [], nextWordZ: SPAWN + 2.2 + 2.5, streak: 0, cleared: 0, time: 0, endAt: 0, lastLanes: [],
         trip: 0, hop: 0, runT: 0, current: null, finished: false, paused: false, tipRows: 2, fly: [],
         retry: {}, hint: null};
    for(var i=0;i<q.length;i++) loadClip(q[i][5]);
    for(var j=0;j<p.length;j++) img(p[j][4]);
    if(kind === "pics" && s.more) for(var mj=0;mj<s.more.length;mj++) img(s.more[mj][4]);
  }

  function z2d(z){ return z - G.dist + PD; }      // world position → distance in front of the camera
  // w[9] === false = the picture is never asked in "pics". Do two answers look alike? the same picture, or look-alike tags that clash
  // (w[10]: "water #drink", "drinking !drink" — a shared plain tag, or !x against #x or x; the same rule as assets/theme.js)
  function alike(a, b){
    if(a[4] && a[4] === b[4]) return true;
    if(!a[10] || !b[10]) return false;
    var A = String(a[10]).split(" "), B = String(b[10]).split(" ");
    for(var i = 0; i < A.length; i++) for(var j = 0; j < B.length; j++){
      var x = A[i], y = B[j], cx = x.charAt(0), cy = y.charAt(0);
      if(x === y && cx !== "#" && cx !== "!") return true;
      if(cx === "!" && (y === "#" + x.slice(1) || y === x.slice(1))) return true;
      if(cy === "!" && (x === "#" + y.slice(1) || x === y.slice(1))) return true;
    }
    return false;
  }
  function sameSound(a, b){
    if(a[2].length !== b[2].length) return false;
    for(var i=0;i<a[2].length;i++) if(a[2][i][0] !== b[2][i][0] || a[2][i][1] !== b[2][i][1]) return false;
    return true;
  }
  function spawnWord(z){
    var w = G.queue.shift(); if(!w) return;
    if(G.kind === "spell" || G.kind === "fin" || G.kind === "tone") return spawnAsk(w, z);
    var others = [], same = [], p = G.pool, pSame = Math.min(0.8, 0.25 + 0.05 * G.firstOk);
    for(var i=0;i<p.length;i++){
      var o = p[i];
      if(o[0] === w[0] || o[1] === w[1] || (G.kind === "pics" && alike(o, w)) || sameSound(o, w)) continue;   // 他 她 它 sound the same
      (o[6] === w[6] ? same : others).push(o);
    }
    // a lesson with too few clear pictures of its own: wrong answers also come from earlier lessons of the book (set.more)
    // (and the same for characters: set.moreChars)
    var mo = !G.set ? [] : G.kind === "pics" ? G.set.more || [] : G.kind === "chars" ? G.set.moreChars || [] : [];
    if(same.length + others.length < 4) for(var m = 0; m < mo.length; m++){
      var e = mo[m];
      if(e[1] !== w[1] && (G.kind !== "pics" || (e[4] && !alike(e, w))) && !sameSound(e, w)) others.push(e);
    }
    shuffle(same); shuffle(others);
    var picks = [];
    while(picks.length < 2 && (same.length || others.length)){
      var useSame = same.length && (Math.random() < pSame || !others.length);
      var pk = useSame ? same.shift() : others.shift();
      if(G.kind === "pics" && picks.length && alike(pk, picks[0])) continue;      // two look-alike pictures never share a row
      picks.push(pk);
    }
    var tl = targetLane(), row = {type: "row", z: z, word: w, said: false, done: false, items: [], hint: G.retry[w[0]] || 0, seenT: -1}, k = 0;
    for(var l=-1;l<=1;l++) row.items.push({lane: l, w: l === tl ? w : (picks[k++] || null), target: l === tl, gone: false, knock: 0});
    G.objs.push(row);
    G.current = row;
  }
  function targetLane(){
    var lanes = [-1, 0, 1], tl;
    do { tl = lanes[Math.floor(Math.random()*3)]; } while(G.lastLanes.length >= 2 && G.lastLanes[0] === tl && G.lastLanes[1] === tl);
    G.lastLanes.unshift(tl); G.lastLanes.length = Math.min(G.lastLanes.length, 2);
    return tl;
  }
  // spell / tone: the lanes carry pinyin of the practised syllable — the right one and two wrong ones
  function spawnAsk(w, z){
    var sy = tsyl(w), opts = [];
    if(G.kind === "spell" || G.kind === "fin"){
      var alts = shuffle((G.kind === "fin" ? w[12] : w[8]).slice());
      opts = [[alts[0], sy[1]], [alts[1], sy[1]]];
    } else {
      var b = bare(sy[0]), tones = shuffle([1, 2, 3, 4].filter(function(x){ return x !== sy[1]; }));
      opts = [[withTone(b, tones[0]), tones[0]], [withTone(b, tones[1]), tones[1]]];
    }
    var tl = targetLane(), row = {type: "row", z: z, word: w, said: false, done: false, items: [], hint: G.retry[w[0]] || 0, seenT: -1}, k = 0;
    for(var l=-1;l<=1;l++){
      var o = l === tl ? [sy[0], sy[1]] : opts[k++];
      row.items.push({lane: l, w: w, label: o[0], tone: o[1], target: l === tl, gone: false, knock: 0});
    }
    G.objs.push(row);
    G.current = row;
  }
  function spawnStars(z){
    var lane = Math.floor(Math.random()*3) - 1, n = 3 + Math.floor(Math.random()*3);
    for(var i=0;i<n;i++) G.objs.push({type: "star", z: z + i*0.7, lane: lane, got: false, spin: Math.random()*6});
  }

  /* ---------------- geometry ---------------- */
  var HY, LW;
  function layout(){
    var r = $("rstage").getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(200, r.width); H = Math.max(200, r.height);
    cv.width = Math.round(W*DPR); cv.height = Math.round(H*DPR);
    HY = H * (W > H ? 0.30 : 0.36);
    LW = Math.min(W * 0.38, (H - HY) * 0.62);
  }
  // flatter than true perspective, so things far away are still big enough to recognise
  function S(d){ return 1 / (0.6 * d + 0.4); }
  function sy(d){ return HY + (H - HY) * S(d); }
  function sx(lane, d){ return W/2 + lane * LW * S(d); }

  /* ---------------- loop ---------------- */
  function frame(ts){
    raf = 0;
    if(!G || G.paused || G.finished) return;
    var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016; last = ts;
    step(dt); draw();
    raf = requestAnimationFrame(frame);
  }
  function run(){ if(!raf){ last = 0; raf = requestAnimationFrame(frame); } }

  function step(dt){
    var v = G.v * (G.trip > 0 ? TRIP_V : 1);
    G.dist += v * dt; G.runT += dt * (0.6 + v / 3); G.time += dt;
    if(G.trip > 0) G.trip = Math.max(0, G.trip - dt);
    if(G.hop > 0) G.hop = Math.max(0, G.hop - dt);
    var tx = G.lane;
    G.px += (tx - G.px) * Math.min(1, dt * 14);

    if(G.queue.length && z2d(G.nextWordZ) <= SPAWN + 2.5 && (!G.current || G.current.done)){
      spawnWord(G.nextWordZ);
    }
    for(var i=G.objs.length-1;i>=0;i--){
      var o = G.objs[i], d = z2d(o.z);
      if(o.type === "row"){
        if(!o.said && d <= SAY_D){ o.said = true; say(o.word); showTip(); showAsk(o.word); }
        if(o.seenT < 0 && d <= SPAWN + 0.5) o.seenT = G.time;          // the row comes into sight (draw() starts at this depth)
        if(!o.done && d <= PD) resolve(o);
        for(var k=0;k<o.items.length;k++) if(o.items[k].knock) o.items[k].knock += dt;
      } else if(o.type === "star"){
        if(!o.got && d <= PD + 0.05 && d > PD - 0.4 && Math.round(G.px) === o.lane && Math.abs(G.px - o.lane) < 0.45){ o.got = true; G.stars++; $("rstars").textContent = G.stars; sfxStar(); }
        o.spin += dt * 5;
      }
      if(d < 0.35) G.objs.splice(i, 1);
    }
    for(var f=G.fly.length-1;f>=0;f--){ G.fly[f].t += dt; if(G.fly[f].t > FLY_T){ if(G.fly[f].land) landed(); G.fly.splice(f, 1); } }
    if(!G.queue.length && G.current && G.current.done && G.time >= G.endAt && !G.finished) finish();
  }

  function resolve(row){
    row.done = true;
    var lane = G.lane, hit = null, tgt = null;
    for(var k=0;k<row.items.length;k++){ if(row.items[k].lane === lane) hit = row.items[k]; if(row.items[k].target) tgt = row.items[k]; }
    var w = row.word, first = !(w[0] in G.res);
    if(first) G.order.push(w);
    if(hit && hit.target){
      hit.gone = true;
      G.fly.push({w: w, it: hit, x: sx(lane, PD), y: sy(PD) - LW * 0.8, t: 0});
      G.stars += 3; $("rstars").textContent = G.stars;
      if(first){ G.res[w[0]] = true; G.firstOk++; }
      G.cleared++;
      G.streak++; G.hop = 0.35;
      G.v = Math.min(VMAX, G.v + 0.13);
      sfxGood(); reveal(w, true); setTimeout(function(){ say(w); }, 250);
    } else {
      if(hit) hit.knock = 0.001;
      G.res[w[0]] = false;
      G.retry[w[0]] = (G.retry[w[0]] || 0) + 1;      // when it comes back: 1 = a glow for the first second, 2+ = all the way down
      G.streak = 0; G.trip = TRIP;
      G.v = Math.max(V0, G.v - 0.45);
      var at = Math.min(G.queue.length, 3);           // the word comes back a little later
      G.queue.splice(at, 0, w);
      sfxBad(); reveal(w, false, tgt); setTimeout(function(){ say(w); }, 350);
    }
    $("rprog").textContent = G.cleared + "/" + G.total;
    // the next word is heard QUIET seconds after this one, whatever the speed (after a mistake: when the panel is gone)
    G.nextWordZ = row.z + (SAY_D - PD) + G.v * (hit && hit.target ? QUIET : QUIET_BAD);
    if(G.queue.length) spawnStars(row.z + 2.4);
    else G.endAt = G.time + 1.8;
  }

  function pyHtml(w){
    var h = "";
    for(var i=0;i<w[2].length;i++) h += (i ? " " : "") + '<b class="t' + w[2][i][1] + 'c">' + esc(w[2][i][0]) + '</b>';
    return h;
  }
  // spell / tone: picture + word with the practised syllable hidden, while the row comes down
  function showAsk(w){
    var a = $("rask");
    if(G.kind !== "spell" && G.kind !== "fin" && G.kind !== "tone"){ a.hidden = true; return; }
    var ti = w[7] || 0, sy = tsyl(w), hz = "", py = "";
    for(var i=0;i<w[1].length;i++) hz += i === ti ? '<b class="hl">' + esc(w[1].charAt(i)) + '</b>' : '<span class="dim">' + esc(w[1].charAt(i)) + '</span>';
    for(var j=0;j<w[2].length;j++){
      var s = w[2][j];
      if(j === ti){
        var asked = G.kind === "spell" ? "?" + s[0].slice(initialOf(s[0]).length) : G.kind === "fin" ? initialOf(s[0]) + "?" : bare(s[0]);
        py += (j ? " " : "") + '<b class="ask' + (G.kind === "spell" || G.kind === "fin" ? " t" + s[1] + "c" : "") + '">' + esc(asked) + '</b>';
      } else py += (j ? " " : "") + '<span class="dim t' + s[1] + 'c">' + esc(s[0]) + '</span>';
    }
    a.innerHTML = (w[4] ? '<img src="' + esc(w[4]) + '" alt="" width="64" height="64">' : '') +
      '<div class="tx"><div class="hz">' + hz + '</div><div class="py">' + py + '</div></div>';
    a.hidden = false; hideReveal();
  }
  // the thing as it stands on the lane, as HTML: picture in a white circle, character tile, or the syllable in its tone colour
  function tileHtml(w){
    var ts, c = G.kind === "pics" && w[4] ? "pic" + ((G.set.aspect || 1) > 1.05 ? " flag" : "") : G.kind === "chars" || G.kind === "pics" ? "chr n" + Math.min(3, w[1].length) : "syl";
    var inner = c.indexOf("pic") === 0 ? '<img src="' + esc(w[4]) + '" alt="">' :
      c === "syl" ? (ts = tsyl(w), '<span style="color:' + (TONE_C[ts[1]] || "#16324F") + '">' + esc(ts[0]) + '</span>') : '<span>' + esc(w[1]) + '</span>';
    // h0: height of the thing on the lane, as a share of its size there (thing(): circle 1, character tile 0.9, syllable 0.72)
    return {c: c, h: inner, h0: c.indexOf("pic") === 0 ? 1 : c === "syl" ? 0.72 : 0.9};
  }
  var revT = 0;
  function hideReveal(){ clearTimeout(revT); $("rreveal").hidden = true; flyEl(false); if(G) G.hint = null; }
  // ok: the word and its pinyin. A mistake: the right thing itself flies up from its lane (tgt) and lands in a big tile with a
  // green tick, the word and pinyin smaller under it; its lane stays green on the ground until the panel goes
  function reveal(w, ok, tgt){
    $("rask").hidden = true;
    hideReveal();
    var r = $("rreveal"), tl = ok ? null : tileHtml(w);
    r.className = "rreveal" + (ok ? "" : " bad");
    r.innerHTML = (ok ? "" : '<div class="rtile ' + tl.c + (tgt ? ' wait' : '') + '">' + tl.h + '<i class="rok"></i></div>') +
      '<div class="hz">' + esc(w[1]) + '</div><div class="py">' + pyHtml(w) + '</div><div class="mn">' + esc(nm(w[3])) + '</div>';
    r.hidden = false;
    if(!ok && tgt){
      G.hint = {lane: tgt.lane};
      if(tgt.w){
        tgt.gone = true;
        var sz = LW * 0.86 * S(PD);
        G.fly.push({w: w, it: tgt, x: sx(tgt.lane, PD), y: sy(PD) - sz * 0.62, sz: sz * tl.h0, t: 0, land: true});
        var f = flyEl(true); if(f){ f.className = "rfly rtile " + tl.c; f.innerHTML = tl.h; }
      }
    }
    revT = setTimeout(hideReveal, ok ? REV_OK : REV_BAD);
  }
  // the flying copy is HTML above the panel (a canvas drawing would pass under the panel); its path is the G.fly one
  function flyEl(on){
    var f = $("rfly");
    if(!f && on){ try { f = document.createElement("div"); f.id = "rfly"; $("rstage").appendChild(f); } catch(e){ return null; } }
    if(f) f.hidden = !on;
    return f;
  }
  function landed(){
    flyEl(false);
    try { var el = $("rreveal").getElementsByClassName("rtile")[0]; if(el) el.className = el.className.replace(/\s*wait/, "") + " in"; } catch(e){}
  }
  function drawFlyEl(fl){
    var f = $("rfly"), r = $("rreveal");
    if(!f || f.hidden || r.hidden) return;
    try {
      var tile = r.getElementsByClassName("rtile")[0]; if(!tile) return;
      var sr = $("rstage").getBoundingClientRect(), tr = tile.getBoundingClientRect();
      var u = Math.min(1, fl.t / FLY_T), e = u * (2 - u);
      var tx = tr.left - sr.left + tr.width / 2, ty = tr.top - sr.top + tr.height / 2;
      var x = fl.x + (tx - fl.x) * e, y = fl.y + (ty - fl.y) * e - Math.sin(u * Math.PI) * 60;
      var k0 = fl.sz / (tr.height || 104), k = k0 + (1 - k0) * e;
      f.style.width = tr.width + "px"; f.style.height = tr.height + "px";
      var tf = "translate(" + (x - tr.width * k / 2).toFixed(1) + "px," + (y - tr.height * k / 2).toFixed(1) + "px) scale(" + k.toFixed(3) + ")";
      f.style.webkitTransform = tf; f.style.transform = tf;
    } catch(e2){}
  }
  function showTip(){
    var tp = $("rtip");
    if(G.tipRows > 0){ G.tipRows--; tp.textContent = t(("ontouchstart" in window) ? UI.tip : UI.tipKeys); tp.hidden = false; }
    else tp.hidden = true;
  }

  /* ---------------- drawing ---------------- */
  function rr(x, y, w, h, r){ cx.beginPath(); cx.moveTo(x+r, y); cx.arcTo(x+w, y, x+w, y+h, r); cx.arcTo(x+w, y+h, x, y+h, r); cx.arcTo(x, y+h, x, y, r); cx.arcTo(x, y, x+w, y, r); cx.closePath(); }
  function ell(x, y, rx, ry, fill, rot){ cx.beginPath(); if(cx.ellipse) cx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI*2); else { cx.save(); cx.translate(x, y); cx.rotate(rot||0); cx.scale(rx, ry); cx.arc(0, 0, 1, 0, Math.PI*2); cx.restore(); } cx.fillStyle = fill; cx.fill(); }

  function draw(){
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // sky
    var g = cx.createLinearGradient(0, 0, 0, HY);
    g.addColorStop(0, "#9FD8F7"); g.addColorStop(1, "#E3F5FF");
    cx.fillStyle = g; cx.fillRect(0, 0, W, HY + 1);
    // clouds
    var off = (G.dist * 6) % (W + 200);
    cloud((W*0.15 - off*0.2 + W + 200) % (W + 200) - 100, HY*0.35, W*0.05);
    cloud((W*0.7 - off*0.12 + W + 200) % (W + 200) - 100, HY*0.18, W*0.04);
    // hills
    cx.fillStyle = "#A9DB8E";
    cx.beginPath(); cx.moveTo(0, HY);
    for(var i=0;i<=12;i++){ var x = i * W / 12; cx.lineTo(x, HY - (Math.sin(i*1.7 + 1) * 0.5 + 0.7) * HY * 0.16); }
    cx.lineTo(W, HY); cx.closePath(); cx.fill();
    // grass
    cx.fillStyle = "#8CCB6E"; cx.fillRect(0, HY, W, H - HY);
    // road
    var dFar = 80, half = 1.75;
    cx.fillStyle = "#F2D9A2";
    cx.beginPath(); cx.moveTo(sx(-half, dFar), sy(dFar)); cx.lineTo(sx(half, dFar), sy(dFar));
    cx.lineTo(sx(half, 0.6), sy(0.6)); cx.lineTo(sx(-half, 0.6), sy(0.6)); cx.closePath(); cx.fill();
    // road edges
    cx.strokeStyle = "#D9B877"; cx.lineWidth = 3;
    cx.beginPath(); cx.moveTo(sx(-half, dFar), sy(dFar)); cx.lineTo(sx(-half, 0.6), sy(0.6));
    cx.moveTo(sx(half, dFar), sy(dFar)); cx.lineTo(sx(half, 0.6), sy(0.6)); cx.stroke();
    // lane dashes
    cx.fillStyle = "#E3C285";
    var ph = G.dist % 1.4;
    for(var n=0;n<24;n++){
      var z1 = n*1.4 - ph + 0.6, z2 = z1 + 0.6;
      if(z2 < 0.6) continue;
      z1 = Math.max(z1, 0.6);
      for(var s=-1;s<=1;s+=2){
        var lx = s*0.5, wd = 0.045;
        cx.beginPath(); cx.moveTo(sx(lx-wd, z1), sy(z1)); cx.lineTo(sx(lx+wd, z1), sy(z1)); cx.lineTo(sx(lx+wd, z2), sy(z2)); cx.lineTo(sx(lx-wd, z2), sy(z2)); cx.closePath(); cx.fill();
      }
    }
    // after a mistake: the right lane is green on the ground while the panel shows (under the things and the panda)
    if(G.hint) laneHint(G.hint.lane);
    // things by depth (far first): bamboo, stars, rows, panda
    var list = [], b0 = Math.floor(G.dist / 2.2);
    for(var k=b0;k<b0+12;k++){
      var bz = k * 2.2 + 1.1, bd = bz - G.dist + PD;
      if(bd > 0.5 && bd < 26){ list.push({d: bd, f: bamboo, a: [-2.5 - (k%3)*0.25, bd, k]}); list.push({d: bd + 0.3, f: bamboo, a: [2.5 + ((k+1)%3)*0.25, bd + 0.3, k+7]}); }
    }
    for(var j=0;j<G.objs.length;j++){
      var o = G.objs[j], d = z2d(o.z);
      if(d > SPAWN + 0.5 || d < 0.4) continue;
      if(o.type === "star"){ if(!o.got) list.push({d: d, f: star, a: [o, d]}); }
      else for(var m=0;m<o.items.length;m++) if(!o.items[m].gone && o.items[m].w) list.push({d: d - m*0.001, f: item, a: [o.items[m], d, o]});
    }
    list.push({d: PD + 0.02, f: panda, a: []});
    list.sort(function(a, b){ return b.d - a.d; });
    for(var q=0;q<list.length;q++) list[q].f.apply(null, list[q].a);
    // collected item flying up
    for(var f=0;f<G.fly.length;f++){
      if(G.fly[f].land){ drawFlyEl(G.fly[f]); continue; }
      var fl = G.fly[f], u = fl.t / FLY_T, tx = W - 70, ty = 34;
      var fx = fl.x + (tx - fl.x) * u, fy = fl.y + (ty - fl.y) * u - Math.sin(u*Math.PI) * 60, sz = LW * 0.75 * (1 - u*0.6);
      cx.globalAlpha = 1 - u*0.5; thing(fl.w, fx, fy, sz, false, fl.it); cx.globalAlpha = 1;
    }
  }
  function laneHint(lane){
    var d0 = 0.6, d1 = 7, hw = 0.42, g;
    try { g = cx.createLinearGradient(0, sy(d0), 0, sy(d1)); g.addColorStop(0, "rgba(46,184,104,.42)"); g.addColorStop(1, "rgba(46,184,104,0)"); } catch(e){ g = "rgba(46,184,104,.3)"; }
    cx.fillStyle = g;
    cx.beginPath(); cx.moveTo(sx(lane - hw, d0), sy(d0)); cx.lineTo(sx(lane + hw, d0), sy(d0)); cx.lineTo(sx(lane + hw, d1), sy(d1)); cx.lineTo(sx(lane - hw, d1), sy(d1)); cx.closePath(); cx.fill();
    var sz = LW * 0.86 * S(PD);
    ell(sx(lane, PD), sy(PD), sz * 0.55, sz * 0.16, "rgba(30,142,82,.55)");
  }
  function cloud(x, y, r){ ell(x, y, r*1.6, r*0.8, "rgba(255,255,255,.9)"); ell(x - r*1.1, y + r*0.2, r, r*0.6, "rgba(255,255,255,.9)"); ell(x + r*1.2, y + r*0.25, r*1.1, r*0.6, "rgba(255,255,255,.9)"); }
  function bamboo(lx, d, k){
    var x = sx(lx, d), y = sy(d), h = LW * 2.2 * S(d), w = LW * 0.08 * S(d);
    if(y < HY) return;
    var c = ["#4FAE5A", "#5DBB63", "#47A052"][k % 3];
    for(var i=0;i<2;i++){
      var bx = x + (i ? w*1.6 : 0) * (lx < 0 ? -1 : 1), bh = h * (i ? 0.8 : 1);
      cx.fillStyle = c; cx.fillRect(bx - w/2, y - bh, w, bh);
      cx.fillStyle = "#3C8E47";
      for(var s=1;s<5;s++) cx.fillRect(bx - w*0.65, y - bh*s/5, w*1.3, Math.max(1, w*0.18));
      ell(bx + w*1.4, y - bh*0.82, w*1.5, w*0.45, "#6CC56F", -0.5);
      ell(bx - w*1.3, y - bh*0.6, w*1.4, w*0.42, "#6CC56F", 0.5);
    }
  }
  function star(o, d){
    var x = sx(o.lane, d), r = LW * 0.18 * S(d), y = sy(d) - r * 1.6 - Math.sin(o.spin) * r * 0.15;
    ell(x, sy(d), r*0.9, r*0.25, "rgba(0,0,0,.12)");
    cx.save(); cx.translate(x, y); cx.scale(Math.abs(Math.cos(o.spin*0.5))*0.6 + 0.4, 1);
    cx.beginPath();
    for(var i=0;i<10;i++){ var a = -Math.PI/2 + i*Math.PI/5, rr2 = i%2 ? r*0.45 : r; cx.lineTo(Math.cos(a)*rr2, Math.sin(a)*rr2); }
    cx.closePath(); cx.fillStyle = "#FFC83D"; cx.fill(); cx.lineWidth = Math.max(1, r*0.12); cx.strokeStyle = "#F0A500"; cx.stroke();
    cx.restore();
  }
  function item(it, d, row){
    var x = sx(it.lane, d), base = sy(d), sz = LW * 0.86 * S(d);
    if(it.knock){ var u = Math.min(1, it.knock / 0.5); x += it.lane * sz * 2.5 * u + (it.lane === 0 ? sz*2*u : 0); base -= Math.sin(u*Math.PI) * sz; cx.globalAlpha = 1 - u; }
    var bob = Math.sin(G.runT * 3 + it.lane) * sz * 0.04;
    ell(x, base, sz*0.42, sz*0.11, "rgba(0,0,0,.14)");
    thing(it.w, x, base - sz*0.62 + bob, sz, it.target ? hintGlow(row) : 0, it);
    cx.globalAlpha = 1;
  }
  // a word back after a mistake: its right thing glows for the first second in sight (fading); after two mistakes all the way down
  function hintGlow(row){
    if(!row.hint || row.done || row.seenT < 0) return 0;
    return row.hint >= 2 ? 1 : Math.max(0, 1 - (G.time - row.seenT) / 1.0);
  }
  var TONE_C = ["#7A8794", "#E8871E", "#1E8E52", "#2C6FD1", "#D6452F", "#7A8794"];
  function thing(w, x, y, sz, glow, it){
    var pic = G.kind === "pics" ? img(w[4]) : null;
    if(glow > 0){ var a0 = cx.globalAlpha; cx.globalAlpha = a0 * glow; ell(x, y, sz*0.62, sz*0.62, "rgba(255,215,107,.85)"); cx.globalAlpha = a0; }
    if(it && it.label){
      // never wider than the lane: long syllables (zhuāng) get a smaller font instead
      var maxW = sz / 0.86 * 0.94, fs = sz * 0.42, F = 'px "Andika","Baloo 2",system-ui,sans-serif';
      cx.font = "700 " + Math.round(fs) + F;
      var tw = cx.measureText(it.label).width;
      if(tw + sz * 0.3 > maxW){ fs = fs * (maxW - sz * 0.3) / tw; cx.font = "700 " + Math.round(fs) + F; tw = cx.measureText(it.label).width; }
      var lw = Math.min(maxW, Math.max(sz * 0.95, tw + sz * 0.3)), lh = sz * 0.72;
      cx.fillStyle = "rgba(22,50,79,.14)"; rr(x - lw/2, y - lh/2 + sz*0.04, lw, lh, sz*0.2); cx.fill();
      cx.fillStyle = "#FFFFFF"; rr(x - lw/2, y - lh/2, lw, lh, sz*0.2); cx.fill();
      cx.fillStyle = TONE_C[it.tone] || "#16324F"; cx.textAlign = "center"; cx.textBaseline = "middle";
      cx.fillText(it.label, x, y + sz*0.02);
      return;
    }
    if(G.kind === "pics"){
      ell(x, y + sz*0.03, sz*0.52, sz*0.52, "rgba(22,50,79,.12)");
      ell(x, y, sz*0.5, sz*0.5, "#FFFFFF");
      if(pic){
        var asp = G.set.aspect || 1;
        if(asp > 1.05){                                   // flags: keep 4:3, rounded corners, thin edge for white flags
          var fw = sz * 0.76, fh = fw / asp;
          cx.save(); rr(x - fw/2, y - fh/2, fw, fh, sz*0.06); cx.clip(); cx.drawImage(pic, x - fw/2, y - fh/2, fw, fh); cx.restore();
          cx.strokeStyle = "#CFDEEA"; cx.lineWidth = Math.max(1, sz*0.02); rr(x - fw/2, y - fh/2, fw, fh, sz*0.06); cx.stroke();
        } else cx.drawImage(pic, x - sz*0.36, y - sz*0.36, sz*0.72, sz*0.72);
        return;
      }
    }
    // character tile (or picture not loaded yet)
    var tw = sz * (w[1].length > 2 ? 1.25 : w[1].length > 1 ? 1.05 : 0.9), th = sz * 0.9;
    cx.fillStyle = "rgba(22,50,79,.14)"; rr(x - tw/2, y - th/2 + sz*0.04, tw, th, sz*0.18); cx.fill();
    cx.fillStyle = "#FFFFFF"; rr(x - tw/2, y - th/2, tw, th, sz*0.18); cx.fill();
    var fs = Math.min(th * 0.62, tw * 0.86 / Math.max(1, w[1].length));
    cx.fillStyle = "#16324F"; cx.textAlign = "center"; cx.textBaseline = "middle";
    cx.font = "700 " + Math.round(fs) + 'px "Noto Sans SC","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
    cx.fillText(w[1], x, y + fs*0.04);
  }
  function panda(){
    var s = LW * 0.85, x = W/2 + G.px * LW * S(PD), y = sy(PD) + s*0.02;
    var ph = Math.sin(G.runT * 13), bob = -Math.abs(Math.sin(G.runT * 13)) * s * 0.03;
    if(G.hop > 0) bob -= Math.sin((G.hop / 0.35) * Math.PI) * s * 0.18;
    var lean = (G.lane - G.px) * 0.25, wob = G.trip > 0 ? Math.sin(G.trip * 30) * 0.22 * (G.trip / 0.7) : 0;
    ell(x, y, s*0.3, s*0.07, "rgba(0,0,0,.16)");
    cx.save(); cx.translate(x, y + bob); cx.rotate(lean + wob);
    var K = "#23262B", Wt = "#FFFFFF", Sh = "#E4EAF0";
    // legs
    var l1 = Math.max(0, ph) * s * 0.09, l2 = Math.max(0, -ph) * s * 0.09;
    cx.fillStyle = K; rr(-s*0.25, -s*0.27 - l1, s*0.2, s*0.27, s*0.09); cx.fill(); rr(s*0.05, -s*0.27 - l2, s*0.2, s*0.27, s*0.09); cx.fill();
    ell(-s*0.15, -l1 - s*0.02, s*0.075, s*0.04, "#4A4F57"); ell(s*0.15, -l2 - s*0.02, s*0.075, s*0.04, "#4A4F57");
    // body
    ell(0, -s*0.44, s*0.31, s*0.29, Wt);
    ell(0, -s*0.36, s*0.27, s*0.19, Sh);
    ell(0, -s*0.47, s*0.27, s*0.2, Wt);
    ell(0, -s*0.25, s*0.065, s*0.055, "#F4F7FA");          // tail
    // shoulder band + arms
    ell(0, -s*0.63, s*0.3, s*0.11, K);
    ell(-s*0.29, -s*0.5, s*0.085, s*0.17, K, 0.35 + ph*0.35);
    ell(s*0.29, -s*0.5, s*0.085, s*0.17, K, -0.35 + ph*0.35);
    // head
    ell(-s*0.165, -s*0.98, s*0.085, s*0.085, K); ell(s*0.165, -s*0.98, s*0.085, s*0.085, K);
    ell(0, -s*0.82, s*0.23, s*0.21, Wt);
    ell(0, -s*0.75, s*0.18, s*0.1, Sh);
    ell(0, -s*0.84, s*0.21, s*0.17, Wt);
    if(G.trip > 0){
      for(var i=0;i<3;i++){ var a = G.runT*6 + i*2.1; starTiny(Math.cos(a)*s*0.28, -s*1.08 + Math.sin(a)*s*0.06, s*0.06); }
    }
    cx.restore();
  }
  function starTiny(x, y, r){
    cx.beginPath();
    for(var i=0;i<10;i++){ var a = -Math.PI/2 + i*Math.PI/5, q = i%2 ? r*0.45 : r; cx.lineTo(x + Math.cos(a)*q, y + Math.sin(a)*q); }
    cx.closePath(); cx.fillStyle = "#FFC83D"; cx.fill();
  }

  /* ---------------- input ---------------- */
  var t0 = null;
  function laneAt(x){
    var best = 0, bd = 1e9;
    for(var l=-1;l<=1;l++){ var d = Math.abs(x - sx(l, PD)); if(d < bd){ bd = d; best = l; } }
    return best;
  }
  function down(x, y){ t0 = {x: x, y: y, t: Date.now()}; }
  function up(x, y){
    if(!t0 || !G || G.paused || G.finished) { t0 = null; return; }
    var dx = x - t0.x, dy = y - t0.y;
    if(Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) G.lane = Math.max(-1, Math.min(1, G.lane + (dx > 0 ? 1 : -1)));
    else if(Math.abs(dx) < 20 && Math.abs(dy) < 40) G.lane = laneAt(x);
    t0 = null;
    try { if(AC && AC.state === "suspended") AC.resume(); } catch(e){}
  }
  function bindInput(){
    var c = cv;
    function pt(e){ var r = c.getBoundingClientRect(), p = e.changedTouches ? e.changedTouches[0] : e; return {x: p.clientX - r.left, y: p.clientY - r.top}; }
    if(window.PointerEvent){
      c.addEventListener("pointerdown", function(e){ var p = pt(e); down(p.x, p.y); e.preventDefault(); });
      c.addEventListener("pointerup", function(e){ var p = pt(e); up(p.x, p.y); e.preventDefault(); });
      c.addEventListener("pointercancel", function(){ t0 = null; });
    } else {
      c.addEventListener("touchstart", function(e){ var p = pt(e); down(p.x, p.y); e.preventDefault(); }, {passive: false});
      c.addEventListener("touchend", function(e){ var p = pt(e); up(p.x, p.y); e.preventDefault(); }, {passive: false});
      c.addEventListener("mousedown", function(e){ var p = pt(e); down(p.x, p.y); });
      c.addEventListener("mouseup", function(e){ var p = pt(e); up(p.x, p.y); });
    }
    document.addEventListener("keydown", function(e){
      if(!G || G.finished || $("rstage").hidden) return;
      var k = e.key || "";
      if(k === "ArrowLeft" || k === "a"){ G.lane = Math.max(-1, G.lane - 1); e.preventDefault(); }
      else if(k === "ArrowRight" || k === "d"){ G.lane = Math.min(1, G.lane + 1); e.preventDefault(); }
      else if(k === " " || k === "Enter"){ if(G.current) say(G.current.word); e.preventDefault(); }
      else if(k === "Escape"){ stop(); }
    });
  }

  /* ---------------- start / pause / end ---------------- */
  function start(){
    if(!sel.set) return;
    newGame();
    audioInit(G.queue[0] && G.queue[0][5]);
    for(var i=0;i<G.queue.length;i++) loadClip(G.queue[i][5]);
    $("rstage").hidden = false; document.body.className += " rplaying";
    $("rend").hidden = true; $("rstage").className = "rstage"; $("rpause").hidden = true; $("rask").hidden = true; hideReveal();
    $("rstars").textContent = "0"; $("rprog").textContent = "0/" + G.total;
    $("rsayt").textContent = t(UI.again);
    layout(); draw();
    track("game_start", {page: "/play/", set: G.set.id, kind: G.kind});
    try { var f = document.fonts && document.fonts.load('700 40px "Noto Sans SC"', G.queue.map ? G.queue.map(function(w){ return w[1]; }).join("") : "字"); if(f && f.then) f.then(function(){}, function(){}); } catch(e){}
    run();
  }
  function stop(){
    G && (G.finished = true);
    if(raf){ cancelAnimationFrame(raf); raf = 0; }
    hideReveal();
    $("rstage").hidden = true; document.body.className = document.body.className.replace(/\s*rplaying/g, "");
  }
  function pause(){ if(!G || G.finished || G.paused) return; G.paused = true; $("rpause").hidden = false; }
  function resume(){ if(!G || !G.paused) return; G.paused = false; $("rpause").hidden = true; try { if(AC && AC.resume) AC.resume(); } catch(e){} run(); }
  function finish(){
    G.finished = true;
    if(raf){ cancelAnimationFrame(raf); raf = 0; }
    var n = G.total, ok = G.firstOk, r = n ? ok / n : 0;
    var st = r >= 0.9 ? 3 : r >= 0.6 ? 2 : 1;
    var miss = [], hit = [];
    for(var i=0;i<G.order.length;i++) (G.res[G.order[i][0]] === true ? hit : miss).push(G.order[i]);
    var h = '<div class="stars">' + [1,2,3].map(function(k){ return '<span' + (k > st ? ' class="off"' : '') + '>★</span>'; }).join("") + '</div>' +
      '<h2>' + esc(t(r >= 0.9 ? UI.great : r >= 0.6 ? UI.good : UI.keep)) + '</h2>' +
      '<p class="rsum"><b>' + ok + '/' + n + '</b>' + esc(t(UI.first)) + ' · <span class="rstar">★</span> <b>' + G.stars + '</b></p>' +
      '<p class="lbl2">' + esc(t(UI.tapHear)) + '</p><div class="rows">';
    var all = miss.concat(hit);
    for(var j=0;j<all.length;j++){
      var w = all[j], m = G.res[w[0]] !== true;
      h += '<button type="button" class="w' + (m ? ' miss' : '') + '" data-i="' + j + '">' +
        (G.kind !== "chars" && w[4] ? '<img src="' + esc(w[4]) + '" alt="">' : '') +
        '<div class="hz">' + esc(w[1]) + '</div><div class="py">' + pyHtml(w) + '</div></button>';
    }
    h += '</div><div class="acts"><button type="button" class="rstart" id="ragain">' + esc(t(UI.replay)) + '</button>' +
      '<button type="button" class="ghost" id="rmenu2">' + esc(t(UI.menu)) + '</button></div>';
    var e = $("rend"); e.innerHTML = h; e.hidden = false; $("rstage").className = "rstage ended"; hideReveal(); $("rask").hidden = true; $("rtip").hidden = true;
    var bs = e.getElementsByClassName("w");
    for(var k=0;k<bs.length;k++) bs[k].onclick = function(){ say(all[+this.getAttribute("data-i")]); };
    $("ragain").onclick = start;
    $("rmenu2").onclick = stop;
    track("game_done", {page: "/play/", set: G.set.id, kind: G.kind, score: ok, rounds: n, stars: G.stars});
  }

  /* ---------------- boot ---------------- */
  function boot(){
    cv = $("rcanvas"); if(!cv || !cv.getContext) return;
    cx = cv.getContext("2d");
    // a lesson's own page /play/<book>/<set>/ (build-books.py, 5 Nov 2026) names its set and first mode in window.RUN_PICK;
    // ?set= / ?kind= in the address still win (old links, /play/?set=pinyin&kind=tone)
    var P = window.RUN_PICK || {};
    sel.set = setById(q("set")) || setById(P.set) || null;
    var k = q("kind") || P.kind || ""; if(UI.kinds[k]) sel.kind = k;
    if(sel.set && sel.set.kinds.indexOf(sel.kind) < 0) sel.kind = sel.set.kinds[0];
    if(!sel.set && D.sets.length) sel.set = D.sets[0];
    drawMenu();
    if(window.HH && HH.on) HH.on(function(){ drawMenu(); });
    $("rstart").onclick = start;
    $("rclose").onclick = stop;
    $("rresume").onclick = resume;
    $("rsay").onclick = function(){ if(G && G.current) say(G.current.word); try { if(AC && AC.resume) AC.resume(); } catch(e){} };
    bindInput();
    window.addEventListener("resize", function(){ if(G && !$("rstage").hidden){ layout(); if(G.paused || G.finished) draw(); } });
    document.addEventListener("visibilitychange", function(){ if(document.hidden) pause(); });
  }
  window.HHRUN = {state: function(){ return G; }};   // read-only peek for tests
  try { boot(); } catch(e){ if(window.console) console.error(e); }
})();
