/* Book pages (/books/…): the parts a lesson adds to the shared word engine (theme.js).
   - 生字 strip and sentence lines play their clips through theme.js (window.HHsay), or on their own when a page has no word grid
   - "Listen and find" as a full-screen layer (the page has no Learn / Game switch)
   - "your book": the phone remembers the last lesson of every book (localStorage hh-books) for the book page and the home page
   ES5, every entry point in try/catch: nothing here may stop the tiles (theme.js draws them first). */
(function(){
  "use strict";
  var L = window.LESSON, B = window.BOOK;
  function t(v){ try { return window.HH ? HH.t(v) : v.en; } catch(e){ return v.en; } }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }

  /* ---------- sound ----------
     tr = the meaning shown next to it: with tr the tap plays Chinese → meaning → Chinese (assets/say.js, unless turned off) */
  var clips = {};
  function trOf(el){                                // the translation line of a sentence / conversation bubble, in the page language
    try {
      var c = el.parentNode && el.parentNode.querySelector(".tr");
      if(!c) return "";
      var v = c.getAttribute("data-" + ((window.HH && HH.lang) || "en"));
      return v != null && v !== "" ? v : c.textContent;
    } catch(e){ return ""; }
  }
  function say(key, el, tr){
    try {
      if(window.HHsay && window.PAGE){ if(tr != null && window.HHsayT) window.HHsayT(key, el, tr); else window.HHsay(key, el); return; }
      try { if(window.HH && HH.sayStop) HH.sayStop(); } catch(e){}
      if(tr != null && window.HH && HH.sayTr){
        var url = "/" + key + ".m4a?v=1";
        for(var k0 in clips){ try { clips[k0].pause(); } catch(e){} }
        if(HH.sayTr({id: url, lines: [{zh: url, tr: tr, on: el ? function(on){ if(on) el.classList.add("playing"); else el.classList.remove("playing"); } : null}]})) return;
      }
      var a = clips[key];
      if(!a){ a = new Audio("/" + key + ".m4a?v=1"); a.preload = "auto"; clips[key] = a; }
      for(var k in clips){ if(clips[k] !== a){ try { clips[k].pause(); } catch(e){} } }
      a.currentTime = 0;
      if(el){ el.classList.add("playing"); a.onended = function(){ el.classList.remove("playing"); }; }
      var pr = a.play(); if(pr && pr.catch) pr.catch(function(){});
    } catch(e){}
  }
  try {
    var bs = document.querySelectorAll(".says .say[data-k]");
    for(var i=0;i<bs.length;i++) bs[i].addEventListener("click", function(){ say(this.getAttribute("data-k"), this, trOf(this)); });
  } catch(e){}

  /* ---------- 说一说 as a conversation (16 Oct 2026)
     "whole conversation": every line in turn.
     "your turn": the panda says its line, then the child's bubble records the child (microphone, max 6 s, "Done" stops it),
     then plays back first the child ("You:"), then the model clip ("Model:"). No microphone: 3 s pause, then the model. ---------- */
  /* one conversation = make(section): play(mode, onEnd) / stop(). A lesson has one with its own bar; /say/ (.dlgset) has many under
     one bar and goes on to the next conversation in the same mode (Dave, 16 Oct 2026). */
  var stream = null, dlgN = 0;
  function make(D){
    var run = 0, did = "dlg" + (++dlgN);
    var lines = D.querySelectorAll(".dl"), btns = [];
    var TX = {
      you:  {en:"Your turn! Read it aloud", nl:"Jouw beurt! Lees het hardop", pl:"Teraz Ty! Przeczytaj na głos", ru:"Твоя очередь! Прочитай вслух"},
      hint: {en:"💡 Hint", nl:"💡 Hint", pl:"💡 Podpowiedź", ru:"💡 Подсказка"},
      done: {en:"✓ Done", nl:"✓ Klaar", pl:"✓ Gotowe", ru:"✓ Готово"},
      me:   {en:"🗣 You:", nl:"🗣 Jij:", pl:"🗣 Ty:", ru:"🗣 Ты:"},
      model:{en:"🔊 Model:", nl:"🔊 Voorbeeld:", pl:"🔊 Wzór:", ru:"🔊 Образец:"}
    };
    var curA = null;                                 // the clip playing now: stop() silences it (a new mode never talks over the old one)
    var playUrl = function(url, el, cb){
      var a = new Audio(url), done = false; curA = a;
      var fin = function(){ if(done) return; done = true; if(el) el.classList.remove("playing"); cb(); };
      if(el) el.classList.add("playing"); a.onended = fin; a.onerror = function(){ setTimeout(fin, 600); };
      var pr = a.play(); if(pr && pr.catch) pr.catch(function(){ setTimeout(fin, 600); });
    };
    var one = function(el, cb){ playUrl("/" + el.getAttribute("data-k") + ".m4a?v=1", el, cb); };
    var tag = function(ln, txt){ var c = ln.querySelector(".dtag"); if(!c){ c = document.createElement("span"); c.className = "dtag"; ln.querySelector(".dcol").insertBefore(c, ln.querySelector(".bub")); } c.textContent = txt || ""; c.hidden = !txt; };
    var stop = function(){
      run++; D.classList.remove("turn");
      try { if(window.HH && HH.sayStop) HH.sayStop(); } catch(e){}
      try { if(curA){ curA.onended = null; curA.onerror = null; curA.pause(); curA = null; } } catch(e){}
      var pl = D.querySelectorAll(".playing"); for(var pi=0;pi<pl.length;pi++) pl[pi].classList.remove("playing");
      for(var j=0;j<lines.length;j++){ lines[j].classList.remove("mine"); lines[j].classList.remove("hint"); tag(lines[j], ""); var o = lines[j].querySelector(".drec"); if(o) o.parentNode.removeChild(o); }
      for(var b=0;b<btns.length;b++) btns[b].setAttribute("aria-pressed", "false");
    };
    var getMic = function(cb){
      if(stream){ cb(stream); return; }
      try {
        if(!navigator.mediaDevices || !window.MediaRecorder){ cb(null); return; }
        navigator.mediaDevices.getUserMedia({audio:true}).then(function(s){ stream = s; cb(s); }, function(){ cb(null); });
      } catch(e){ cb(null); }
    };
    var record = function(ln, me, cb){            // cb(blobUrl or null)
      var bub = ln.querySelector(".bub");
      D.classList.add("turn"); ln.classList.add("mine");
      var box = document.createElement("div"); box.className = "drec";
      box.innerHTML = '<b>' + esc(t(TX.you)) + '</b><span class="dbar"><i></i></span><button type="button" class="dbtn ddone">' + esc(t(TX.done)) + '</button>';
      box.addEventListener("click", function(ev){ ev.stopPropagation(); });
      bub.appendChild(box);
      var end = function(url){ ln.classList.remove("hint"); if(box.parentNode) box.parentNode.removeChild(box); D.classList.remove("turn"); ln.classList.remove("mine"); cb(url); };
      getMic(function(s){
        if(me !== run) return;
        var bar = box.querySelector(".dbar i"), secs = s ? 6 : 3;
        bar.style.animationDuration = secs + "s"; box.classList.add("go");
        if(!s){ box.querySelector(".ddone").hidden = true; setTimeout(function(){ if(me === run) end(null); }, secs * 1000); return; }
        var rec, chunks = [];
        try { rec = new MediaRecorder(s); } catch(e){ setTimeout(function(){ if(me === run) end(null); }, 3000); return; }
        rec.ondataavailable = function(e){ if(e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function(){ if(me !== run) return; end(chunks.length ? URL.createObjectURL(new Blob(chunks, {type: rec.mimeType || "audio/webm"})) : null); };
        var halt = function(){ try { if(rec.state === "recording") rec.stop(); } catch(e){} };
        box.querySelector(".ddone").addEventListener("click", function(ev){ ev.stopPropagation(); halt(); });
        rec.start(); setTimeout(halt, secs * 1000);
      });
    };
    var avs = D.querySelectorAll(".dav");
    /* "my picture" (chosen in the settings on the home page, localStorage hh-me; 16 Oct 2026): the child's bubbles show it */
    var ME = "/img/e/me/child.svg", PANDA = "/img/e/panda.svg";
    try { var mid = localStorage.getItem("hh-me"); if(mid && /^[a-z-]{2,30}$/.test(mid) && mid.indexOf("kid-") !== 0) ME = "/img/e/me/" + mid + ".svg"; } catch(e){}
    for(var k0=0;k0<avs.length;k0++) if(avs[k0].closest(".dl.r")) avs[k0].setAttribute("src", ME);
    var swap = function(on){                          // "I ask": the child takes the panda's place (pictures swap)
      for(var k=0;k<avs.length;k++){ var right = !!avs[k].closest(".dl.r");
        avs[k].setAttribute("src", (right !== on) ? ME : PANDA); }
    };
    var go = function(you, side, onEnd){
      var me = run; 
      var i = 0;
      // "Listen": every line Chinese → its meaning, then the whole conversation again in Chinese (assets/say.js; off = as before)
      if(!you && window.HH && HH.sayTr){
        var ls = [];
        for(var q=0;q<lines.length;q++) (function(bub){
          ls.push({zh: "/" + bub.getAttribute("data-k") + ".m4a?v=1", tr: trOf(bub),
                   on: function(on){ if(on) bub.classList.add("playing"); else bub.classList.remove("playing"); }});
        })(lines[q].querySelector(".bub"));
        if(HH.sayTr({id: did, lines: ls, whole: true, onEnd: function(){ if(me !== run) return; stop(); swap(false); if(onEnd) onEnd(); }})) return;
      }
      var next = function(){
        if(me !== run) return;
        if(i >= lines.length){ stop(); swap(false); if(onEnd) onEnd(); return; }
        var ln = lines[i++], bub = ln.querySelector(".bub");
        if(you && ln.classList.contains(side)){
          record(ln, me, function(url){
            if(me !== run) return;
            var model = function(){ if(me !== run) return; tag(ln, t(TX.model)); one(bub, function(){ tag(ln, ""); setTimeout(next, 600); }); };
            if(url){ tag(ln, t(TX.me)); playUrl(url, bub, function(){ setTimeout(model, 300); }); } else model();
          });
        } else one(bub, function(){ setTimeout(next, 400); });
      };
      next();
    };

    var has = function(sd){ for(var j=0;j<lines.length;j++) if(lines[j].classList.contains(sd)) return true; return false; };
      return {
        stop: function(){ stop(); swap(false); },
        play: function(m, onEnd){
          stop(); swap(false);
          var side = m === "ask" ? "l" : "r";
          if(m !== "all" && !has(side)) side = side === "l" ? "r" : "l";   // one speaker only: "I ask" = "I speak"
          if(m === "ask" && side === "l") swap(true);
          go(m !== "all", side, onEnd);
        }
      };
  }
  function bar(btns, hint, onPick, idle){
    var reset = function(){ for(var b=0;b<btns.length;b++) btns[b].setAttribute("aria-pressed", "false"); };
    for(var b=0;b<btns.length;b++) btns[b].addEventListener("click", function(){
      var m = this.getAttribute("data-dlg"), was = this.getAttribute("aria-pressed") === "true";
      reset(); if(hint) hint.setAttribute("data-m", m);
      if(was && !(idle && idle())){ onPick(""); return; }   // a second tap on the running mode stops it (on /say/, between two conversations, it plays this one again)
      this.setAttribute("aria-pressed", "true");
      onPick(m);
    });
    return reset;
  }
  try {
    var ds = document.querySelectorAll(".dlg");
    for(var q=0;q<ds.length;q++) (function(D){
      var own = D.querySelectorAll("[data-dlg]");
      if(!own.length) return;
      var c = make(D);
      var reset = bar(own, D.querySelector(".dmhint"), function(m){ if(!m){ c.stop(); return; } c.play(m, function(){ reset(); }); });
    })(ds[q]);
  } catch(e){}
  /* /say/: one conversation at a time (Dave, 17 Oct 2026; replaces "goes on to the next one by itself" from 16 Oct). When a
     conversation ends, the mode stays chosen and › turns into "Next ›" and pulses; one tap opens the next conversation and
     plays it in the same mode. The mode button tapped again between two conversations plays this one again.
     Own function scope: a "var cur" elsewhere in this file once overwrote this one and every mode button stopped (17 Oct 2026). */
  try { (function(){
    var S = document.querySelector(".dlgset");
    if(!S) return;
    var items = S.querySelectorAll(".dlgi"), cs = [], cur = 0, mode = "", gen = 0, busy = false;
    var NEXT = {en:"Next", nl:"Volgende", pl:"Dalej", ru:"Дальше"};
    for(var q2=0;q2<items.length;q2++) cs.push(make(items[q2].querySelector(".dlg")));
    if(!cs.length) return;
    var ready = function(on){                       // the conversation is over: wait for the child
      if(on) S.classList.add("dready"); else S.classList.remove("dready");
      var nb = items[cur].querySelector(".dnext");
      if(nb) nb.innerHTML = on ? '<span class="dnl">' + esc(t(NEXT)) + '</span> ›' : "›";
    };
    var show = function(i){
      cs[cur].stop(); ready(false); busy = false; cur = i;
      for(var j=0;j<items.length;j++) items[j].hidden = j !== i;
    };
    var start = function(){
      var me = ++gen; busy = true; ready(false);
      cs[cur].play(mode, function(){
        if(me !== gen) return;
        busy = false;
        if(cur < items.length - 1) ready(true);
        else { mode = ""; resetS(); }
      });
    };
    var resetS = bar(S.querySelectorAll(".dmodes [data-dlg]"), S.querySelector(".dmhint"), function(m){
      gen++; mode = m; cs[cur].stop(); busy = false; ready(false);
      if(m){ start(); try { if(window.rybbit) rybbit.event("say_mode", {mode: m, page: location.pathname}); } catch(e){} }
    }, function(){ return !busy; });
    var jump = function(i){ gen++; show(i); if(mode) start(); };
    var pvs = S.querySelectorAll(".dprev"), nxs = S.querySelectorAll(".dnext");
    for(var k=0;k<pvs.length;k++) pvs[k].addEventListener("click", function(){ if(cur > 0) jump(cur - 1); });
    for(var k2=0;k2<nxs.length;k2++) nxs[k2].addEventListener("click", function(){ if(cur < items.length - 1) jump(cur + 1); });
    if(window.HH && HH.on) HH.on(function(){ if(S.classList.contains("dready")) ready(true); });   // "Next" in the new language
    show(0);
  })(); } catch(e){}

  /* ---------- "Listen and find" opens as a full-screen layer over the lesson (theme.js, PAGE.overlay); ✕, Esc or the dark edge close it ---------- */
  try {
    var ov = document.getElementById("govl"), lastFocus = null;
    var openGame = function(){
      if(!window.HHmode || !ov) return;
      lastFocus = document.activeElement;
      window.HHmode("game");
      try { document.getElementById("gclose").focus(); } catch(e){}
    };
    var closeGame = function(){
      if(!window.HHmode || !ov || ov.hidden) return;
      window.HHmode("learn");
      try { if(lastFocus && lastFocus.focus) lastFocus.focus(); } catch(e){}
    };
    var os = document.querySelectorAll('[data-open="game"]');
    for(var j=0;j<os.length;j++) os[j].addEventListener("click", openGame);
    // the third card opens the site's AI practice panel (assets/tutor.js); on a lesson page its scope is this lesson
    var as = document.querySelectorAll('[data-open="ai"]');
    for(var qa=0;qa<as.length;qa++) as[qa].addEventListener("click", function(ev){
      try { ev.stopPropagation(); if(window.HH && HH.tutorOpen) HH.tutorOpen(); } catch(e){}
    });
    if(ov){
      document.getElementById("gclose").addEventListener("click", closeGame);
      document.addEventListener("keydown", function(ev){ if(ev.key === "Escape" || ev.keyCode === 27) closeGame(); });
    }
  } catch(e){}

  /* ---------- words: one switch, three ways to look at the cards (remembered for this visit only: sessionStorage hh-words-mode) ----------
     learn = "Learn" (default): everything visible — picture, character, pinyin, meaning; a tap plays the clip
     read  = "Read":  a card shows only the character; a tap shows picture, meaning, pinyin and plays the clip
     speak = "Speak": a card shows only the picture (or the meaning, when the picture is not clear enough to ask);
                      a tap shows character and pinyin and plays the clip.   The look is CSS: body.wm-learn / wm-read / wm-speak. */
  try {
    var wm = document.getElementById("wmodes");
    if(wm){
      var wbtns = wm.querySelectorAll("[data-wm]"), wcur = "";
      var setWm = function(m, keep){
        if(m !== "read" && m !== "speak") m = "learn";
        wcur = m;
        document.body.classList.remove("wm-learn", "wm-read", "wm-speak");
        document.body.classList.add("wm-" + m);
        for(var i=0;i<wbtns.length;i++) wbtns[i].setAttribute("aria-pressed", String(wbtns[i].getAttribute("data-wm") === m));
        var on = document.querySelectorAll("#grid .tile.on");               // cards opened before the switch close again
        for(var k=0;k<on.length;k++) on[k].classList.remove("on");
        if(!keep){ try { sessionStorage.setItem("hh-words-mode", m); } catch(e){} }
      };
      for(var w0=0;w0<wbtns.length;w0++) wbtns[w0].addEventListener("click", function(){
        var m = this.getAttribute("data-wm");
        if(m === wcur) return;
        setWm(m);
        try { if(window.HH && HH.track) HH.track("words_mode", {mode: wcur}); } catch(e){}
      });
      try { localStorage.removeItem("hh-words-mode"); } catch(e){}   // the old switch remembered the mode for good
      var saved = ""; try { saved = sessionStorage.getItem("hh-words-mode") || ""; } catch(e){}
      setWm(saved, true);
    }
  } catch(e){}

  /* ---------- characters and writing: one strip; a tap plays the character, shows what it means and puts it in the writing box.
     Stroke order: Hanzi Writer (MIT), loaded when the section comes near the screen; data /books/strokes/ (Arphic Public License). ---------- */
  try { (function(){                                  // own scope for row / cur (see /say/ above)
    var row = document.getElementById("zirow"), CH = (L && L.chars) || [];
    if(row && CH.length){
      var stage = document.getElementById("wstage"), info = document.getElementById("winfo");
      var wplay = document.getElementById("wplay"), wtry = document.getElementById("wtry"), wmsg = document.getElementById("wmsg");
      var tiles = row.querySelectorAll(".zi"), cur = 0, writer = null, libState = 0, waiting = [];
      var sec = row.parentNode;
      var lib = function(cb){
        if(window.HanziWriter) return cb();
        waiting.push(cb);
        if(libState) return;
        libState = 1;
        var sc = document.createElement("script");
        sc.src = sec.getAttribute("data-lib");
        sc.onload = function(){ var q = waiting; waiting = []; for(var i=0;i<q.length;i++){ try { q[i](); } catch(e){} } };
        sc.onerror = function(){ libState = 0; waiting = []; };
        document.head.appendChild(sc);
      };
      var loadChar = function(ch, done){
        try {
          var x = new XMLHttpRequest();
          x.open("GET", "/books/strokes/u" + ch.charCodeAt(0).toString(16) + ".json");
          x.onload = function(){ try { if(x.status === 200) done(JSON.parse(x.responseText)); } catch(e){} };
          x.send();
        } catch(e){}
      };
      /* Hanzi Writer clips each thick brush line to the stroke outline with clip-path="url("<page address>#mask-N")". Older
         browsers (Samsung TV, Tizen: Samsung Internet 4, 17 Oct 2026) do not resolve a full address there, so the clip is lost
         and the character shows as fat crooked brush lines. A same-page reference url(#mask-N) works everywhere (no <base>). */
      var clipFix = function(){
        try {
          if(!stage || document.querySelector("base")) return;
          var cl = stage.querySelectorAll("[clip-path]");
          for(var ci = 0; ci < cl.length; ci++){
            var cv = cl[ci].getAttribute("clip-path") || "", cm = /^url\(\s*["']?[^#"')]*#([^"')\s]+)["']?\s*\)$/.exec(cv);
            if(cm && cv !== "url(#" + cm[1] + ")") cl[ci].setAttribute("clip-path", "url(#" + cm[1] + ")");
          }
        } catch(e){}
      };
      try {
        if(stage && window.MutationObserver)
          new MutationObserver(clipFix).observe(stage, {childList: true, subtree: true, attributes: true, attributeFilter: ["clip-path"]});
      } catch(e){}
      var m4 = function(a){ return t({en: a[0], nl: a[1] || a[0], pl: a[2] || a[0], ru: a[3] || a[0]}); };
      var drawInfo = function(){
        var d = CH[cur], h = "";
        if(d.pic) h += '<img class="wpic" src="' + esc(d.pic) + '" alt="" width="64" height="64">';
        h += '<div class="wtxt"><span class="wzi"><b class="cjk">' + esc(d.c) + '</b><span class="wpy t' + d.t + '">' + esc(d.py) + '</span></span>' +
             '<span class="wmean">' + esc(m4(d.m)) + '</span>';
        if(d.part) h += '<button type="button" class="wpart" data-k="' + esc(d.part.k) + '">' + (d.part.img ? '<img src="' + esc(d.part.img) + '" alt="" width="30" height="30">' : '') +
                        esc(t({en:"part of the word", nl:"deel van het woord", pl:"część słowa", ru:"часть слова"})) +
                        ' <b class="cjk">' + esc(d.part.hz) + '</b> <span class="wppy">' + esc(d.part.py) + '</span> · ' + esc(m4(d.part.m)) +
                        (d.part.from ? ' <span class="wpfrom">(' + esc(m4(d.part.from)) + ')</span>' : '') + '</button>';
        info.innerHTML = h + '</div>';
        var pb = info.querySelector(".wpart");
        if(pb) pb.addEventListener("click", function(){ say(this.getAttribute("data-k"), this, m4(CH[cur].part.m)); });
      };
      var draw = function(animate, then){
        var d = CH[cur];
        if(!stage || !d.w){ if(stage) stage.innerHTML = '<span class="wbig cjk">' + esc(d.c) + '</span>'; writer = null; return; }
        lib(function(){
          try {
            if(CH[cur] !== d) return;                    // another character was tapped while the library was loading
            stage.innerHTML = ""; if(wmsg) wmsg.textContent = "";
            var size = Math.max(180, Math.min(256, (stage.clientWidth || 260) - 4));
            writer = window.HanziWriter.create(stage, d.c, {
              width: size, height: size, padding: 14, showOutline: true, showCharacter: !animate,
              strokeColor: "#16324F", outlineColor: "#D5E1EC", radicalColor: "#16324F", drawingColor: "#D6452F", highlightColor: "#1E8E52",
              strokeAnimationSpeed: 0.9, delayBetweenStrokes: 280, drawingWidth: 22, showHintAfterMisses: 2, charDataLoader: loadChar
            });
            clipFix(); setTimeout(clipFix, 300); setTimeout(clipFix, 1500);   // also where MutationObserver is missing
            if(animate) writer.animateCharacter();
            if(then) then();
          } catch(e){}
        });
      };
      var pick = function(i, byTap){
        cur = i;
        for(var k=0;k<tiles.length;k++) tiles[k].setAttribute("aria-pressed", String(k === i));
        drawInfo();
        if(byTap){ say(CH[i].k, tiles[i], m4(CH[i].m)); draw(true); }
      };
      for(var z=0;z<tiles.length;z++) tiles[z].addEventListener("click", function(){ pick(+this.getAttribute("data-i"), true); });
      if(wplay) wplay.addEventListener("click", function(){
        if(!writer) return draw(true);
        try { if(wmsg) wmsg.textContent = ""; writer.cancelQuiz(); writer.hideCharacter({duration: 0}); writer.animateCharacter(); } catch(e){}
      });
      if(wtry) wtry.addEventListener("click", function(){
        var go = function(){
          try {
            if(wmsg) wmsg.textContent = "";
            writer.hideCharacter({duration: 0});
            writer.quiz({ onComplete: function(){ try { wmsg.textContent = "★ " + t({en:"Well done!", nl:"Goed zo!", pl:"Brawo!", ru:"Молодец!"}); } catch(e){} } });
            try { if(window.HH && HH.track) HH.track("write_try", {ch: CH[cur].c}); } catch(e){}
          } catch(e){}
        };
        if(writer) go(); else draw(false, go);
      });
      // the box starts with the first character: the big character at once, the stroke data as soon as the section is near the screen
      pick(0, false);
      if(stage){
        stage.innerHTML = '<span class="wbig cjk">' + esc(CH[0].c) + '</span>';
        var first = function(){ if(cur === 0 && !writer) draw(false); };
        if(window.IntersectionObserver){
          var io = new IntersectionObserver(function(es){ for(var i=0;i<es.length;i++) if(es[i].isIntersecting){ io.disconnect(); first(); } }, {rootMargin: "600px"});
          io.observe(sec);
        } else setTimeout(first, 1200);
      }
      if(window.HH && HH.on) HH.on(drawInfo);
    }
  })(); } catch(e){}

  /* ---------- your books: last lesson of each book ----------
     localStorage hh-books = {<book id>: {l: last lesson, seen: [lessons opened on this device], t: time, off: 1 = taken off the
     home page by the parent, add: 1 = added by hand on the shelf}}. Opening a lesson puts the book on the home page (我的课本), from
     wherever it was opened; the book page alone does not (16 Oct 2026). "seen" fills the progress bar of its tile. A feature of the page on this device, not statistics: nothing of it leaves the phone. */
  function load(){ try { return JSON.parse(localStorage.getItem("hh-books") || "{}") || {}; } catch(e){ return {}; } }
  function save(o){ try { localStorage.setItem("hh-books", JSON.stringify(o)); } catch(e){} }
  try {
    if(L && L.book){
      var o = load(), was = o[L.book] || {}, seen = was.seen && was.seen.slice ? was.seen.slice(0) : (was.l ? [was.l] : []);
      if(seen.indexOf(L.id) < 0) seen.push(L.id);
      o[L.book] = {l: L.id, zh: L.zh, label: L.label, book: L.bookZh, t: Date.now(), seen: seen};
      save(o);
    }
  } catch(e){}
  /* old deep links: /book2/#lesson-3 is redirected to this book page and lands on the lesson itself */
  try {
    var hm = /lesson-(\d+)/.exec(location.hash || "");
    if(B && hm && B.lessons["l" + hm[1]]){ location.replace((window.HH && HH.url ? HH.url("/books/" + B.id + "/l" + hm[1] + "/") : "/books/" + B.id + "/l" + hm[1] + "/") + location.search); return; }
  } catch(e){}
  /* book page: the main button of the header says "Start with lesson 1" (written by build-books.py); when the phone remembers a
     lesson of this book it becomes "Back to lesson 3 你吃什么", and that lesson's card gets the book-colour frame and the badge
     "You are here" (a row of its own above the picture, so it never covers the title). Rybbit: book_continue. */
  try {
    if(B && B.id){
      // the book page alone no longer adds the book to the home page (Dave, 16 Oct 2026): opening a lesson does (above), or
      // "+ Add" on the shelf (assets/polka.js)
      var all = load(), mine = all[B.id];
      var st = mine && !mine.off ? mine : null, go = document.getElementById("bkgo");
      var known = !!(st && B.lessons[st.l] && B.back && B.back[st.l]);
      if(go){
        if(known){
          var bk = B.back[st.l], lab = go.querySelector(".bkgot"), zh = go.querySelector(".cjk");
          var drawGo = function(){
            go.href = "/books/" + B.id + "/" + st.l + "/";
            go.setAttribute("data-lesson", st.l);
            if(lab) lab.innerHTML = "▶ " + esc(t({en:bk[0], nl:bk[1], pl:bk[2], ru:bk[3]}));
            if(zh) zh.textContent = B.lessons[st.l][0];
            // the header's backdrop = the scene of this lesson (series page, 17 Oct 2026)
            var im = document.getElementById("bkimg"), nw = document.getElementById("bknow"), px = B.pics && B.pics[st.l], ll = B.lessons[st.l];
            if(im && px){ im.srcset = "/books/img/" + px[1] + " 800w, /books/img/" + px[0] + " 1400w"; im.src = "/books/img/" + px[0]; }
            if(nw && ll) nw.innerHTML = esc(t({en:ll[1], nl:ll[2], pl:ll[3], ru:ll[4]})) + ' · <span class="cjk" lang="zh-Hans">' + esc(ll[0]) + '</span>';
          };
          drawGo();
          if(window.HH && HH.on) HH.on(drawGo);
        }
        go.addEventListener("click", function(){
          try { if(window.HH && HH.track) HH.track("book_continue", {book: B.id, lesson: go.getAttribute("data-lesson"), first: !known}); } catch(e){}
        });
      }
      if(known){
        var c = document.querySelector('.lcard[data-lesson="' + st.l + '"]');
        if(c){
          c.classList.add("last");
          var here = document.createElement("span"); here.className = "lhere";
          var drawHere = function(){ here.textContent = t({en:"You are here", nl:"Hier zijn jullie", pl:"Tu jesteście", ru:"Вы здесь"}); };
          drawHere();
          c.insertBefore(here, c.firstChild);
          if(window.HH && HH.on) HH.on(drawHere);
        }
      }
    }
  } catch(e){}

  /* ---------- a chapter picture that plays the sounds of its lesson (《汉语拼音》: data-snd = the clips of the /pinyin/ cards) ----------
     On the book page the picture sits inside the link of the lesson card: a tap on the picture plays, the rest of the card opens
     the lesson. "Listen, this is who lives here." */
  try {
    var pics = document.querySelectorAll(".chap[data-snd],.hsnd[data-snd]"), seq = null;   // .hsnd = ♪ Listen in the lesson header
    var playAll = function(list, i){
      if(i >= list.length) return;
      try { if(seq) seq.pause(); } catch(e){}
      try { if(!i && window.HH && HH.sayStop) HH.sayStop(); } catch(e){}
      seq = new Audio(list[i]); seq.onended = function(){ setTimeout(function(){ playAll(list, i + 1); }, 250); };
      try { var pr = seq.play(); if(pr && pr.catch) pr.catch(function(){}); } catch(e){}
    };
    for(var pi = 0; pi < pics.length; pi++) pics[pi].addEventListener("click", function(ev){
      ev.preventDefault(); ev.stopPropagation();
      playAll(this.getAttribute("data-snd").split(" "), 0);
      try { if(window.HH && HH.track) HH.track("chapter_sounds", {page: location.pathname}); } catch(e){}
    });
  } catch(e){}

  /* ---------- lesson header and the row of other lessons (16 Oct 2026): the row shows this lesson; Rybbit hero_play, lesson_ep ---------- */
  try {
    // own names: "var row"/"var cur" here used to overwrite the writing box and the /say/ player (17 Oct 2026)
    var erow = document.querySelector(".eprow"), ecur = erow && erow.querySelector(".ep.cur");
    if(erow && ecur && erow.scrollWidth > erow.clientWidth) erow.scrollLeft = Math.max(0, ecur.offsetLeft - erow.offsetLeft - ecur.offsetWidth - 14);   // the lesson before stays in view
    var hp = document.querySelector(".hplay");
    if(hp) hp.addEventListener("click", function(){ try { if(window.HH && HH.track) HH.track("hero_play", {page: location.pathname}); } catch(e){} });
    var eps = document.querySelectorAll(".eprow .ep:not(.cur)");
    for(var ei = 0; ei < eps.length; ei++) eps[ei].addEventListener("click", function(){
      try { if(window.HH && HH.track) HH.track("lesson_ep", {page: location.pathname, to: this.getAttribute("href")}); } catch(e){}
    });
  } catch(e){}

  /* ---------- "★ I know it!": words this child already had in ANOTHER of its books (Dave, 15 Oct 2026; replaced the 其他课本 section).
     LESSON.also = {word as on the card: [[book id, lesson id], …]}, LESSON.alsoBooks = {book id: {name, cover, order, lessons}}
     (build-books.py). A lesson counts when the phone remembers it (hh-books: opened on this device, or before the last opened lesson
     of that book; a book the parent took off the home page does not count). Nothing shows for a visitor without other books.
     The card still plays its sound; only the seal opens the bubble, under the card (above it when there is no room), never over it. */
  try {
    var AL = L && L.also, AB = L && L.alsoBooks;
    if(AL && AB){
      var myb = {}; try { myb = JSON.parse(localStorage.getItem("hh-books") || "{}") || {}; } catch(e){}
      var knownIn = function(hz){
        var out = [], list = AL[hz] || [];
        for(var i=0;i<list.length;i++){
          var bid = list[i][0], lid = list[i][1], m = myb[bid], b = AB[bid];
          if(!m || m.off || !b) continue;
          var seen = (m.seen && m.seen.slice) ? m.seen : [], ord = b.order || [];
          if(seen.indexOf(lid) >= 0 || (m.l && ord.indexOf(lid) >= 0 && ord.indexOf(lid) <= ord.indexOf(m.l))) out.push(list[i]);
        }
        return out;
      };
      var any = false;
      for(var hk in AL){ if(knownIn(hk).length){ any = true; break; } }
      if(any){
        var SEAL = {en:"I know it!", nl:"Ken ik!", pl:"Znam!", ru:"Знаю!"};
        var pop = null, popFor = null;
        var closePop = function(){ if(pop){ pop.parentNode.removeChild(pop); pop = null; popFor = null; } };
        var openPop = function(seal, hz){
          closePop();
          var list = knownIn(hz), h = "";
          var kn = t({en:"You know " + hz + " from", nl:"Je kent " + hz + " uit", pl:"Znasz " + hz + " z:", ru:"Ты знаешь " + hz + " из"});
          for(var i=0;i<list.length;i++){
            var b = AB[list[i][0]], le = b.lessons[list[i][1]] || ["", "", "", "", ""];
            h += '<a href="/books/' + esc(list[i][0]) + '/' + esc(list[i][1]) + '/#words"><span class="pcov">' + b.cover + '</span><span class="ptx">' +
                 (i ? '' : '<em class="kn">' + esc(kn) + '</em>') + '<b>' + esc(t({en:le[0], nl:le[1], pl:le[2], ru:le[3]})) + '</b>' +
                 '<small class="cjk">' + esc(b.name) + ' · ' + esc(le[4]) + '</small></span><span class="go" aria-hidden="true">›</span></a>';
          }
          pop = document.createElement("div"); pop.className = "xuepop"; pop.setAttribute("role", "dialog"); pop.innerHTML = h;
          document.body.appendChild(pop); popFor = seal;
          var card = seal.parentNode.getBoundingClientRect(), w = pop.offsetWidth, ph = pop.offsetHeight;
          var vw = document.documentElement.clientWidth, sy = window.pageYOffset || 0, sx = window.pageXOffset || 0;
          var below = card.bottom + ph + 14 < window.innerHeight || card.top - ph - 14 < 0;
          if(!below) pop.className += " up";
          pop.style.top = (below ? card.bottom + sy + 10 : card.top + sy - ph - 10) + "px";
          var left = Math.max(16, Math.min(card.left + card.width / 2 - w / 2, vw - w - 16));
          pop.style.left = (left + sx) + "px";
          pop.style.setProperty("--ax", (card.left + card.width / 2 - left - 8) + "px");
          try { if(window.HH && HH.track) HH.track("known_open", {page: location.pathname, word: hz}); } catch(e){}
        };
        document.addEventListener("click", function(ev){
          var tg = ev.target;
          if(pop && !pop.contains(tg) && !(tg.closest && tg.closest(".xue"))) closePop();
        });
        document.addEventListener("keydown", function(ev){ if(ev.key === "Escape" || ev.keyCode === 27) closePop(); });
        window.addEventListener("resize", closePop);
        var mark = function(){
          var tl = document.querySelectorAll("#grid .tile, #zirow .zi"), n = {}, books = [];
          for(var i=0;i<tl.length;i++){
            var el = tl[i], hEl = el.querySelector(".hanzi, .zih");
            if(!hEl) continue;
            var hz = hEl.textContent.replace(/\s+/g, ""), list = knownIn(hz);
            if(!list.length) continue;
            n[hz] = 1;
            for(var k=0;k<list.length;k++) if(books.indexOf(list[k][0]) < 0) books.push(list[k][0]);
            var s = el.querySelector(".xue");
            if(!s){
              el.classList.add("known");
              s = document.createElement("span"); s.className = "xue"; s.setAttribute("role", "button"); s.tabIndex = 0;
              s.setAttribute("data-hz", hz);
              var act = function(ev){
                ev.preventDefault(); ev.stopPropagation();
                if(popFor === this) closePop(); else openPop(this, this.getAttribute("data-hz"));
              };
              s.addEventListener("click", act);
              s.addEventListener("keydown", function(ev){ if(ev.key === "Enter" || ev.key === " "){ act.call(this, ev); } });
              el.appendChild(s);
            }
            s.textContent = t(SEAL);
            s.setAttribute("aria-label", t({en:"You already know this word — where from?", nl:"Dit woord ken je al — waarvan?",
                                            pl:"To słowo już znasz — skąd?", ru:"Это слово ты уже знаешь — откуда?"}));
          }
          var c = 0; for(var x in n) c++;
          var sum = document.querySelector(".xuesum"), note = document.querySelector(".wmhint") || document.querySelector("#words + .secnote");
          if(!c){ if(sum) sum.parentNode.removeChild(sum); return; }
          if(!sum && note){
            sum = document.createElement("p"); sum.className = "xuesum";
            note.parentNode.insertBefore(sum, note.nextSibling);
          }
          if(!sum) return;
          var cov = "";
          for(var j=0;j<books.length;j++) cov += '<a href="/books/' + esc(books[j]) + '/" aria-label="' + esc(AB[books[j]].name) + '">' + AB[books[j]].cover + '</a>';
          sum.innerHTML = '<span class="xue">' + esc(t(SEAL)) + '</span><span class="stx">' +
            esc(t({en:"You already know " + c + " of these words", nl:"Je kent al " + c + " van deze woorden",
                   pl:"Znasz już " + c + " z tych słów", ru:"Ты уже знаешь " + c + " из этих слов"})) +
            '<small>' + esc(t({en:"Tap ★ to see where from", nl:"Tik op ★ en zie waarvan", pl:"Dotknij ★, żeby zobaczyć skąd",
                                ru:"Нажми ★ — увидишь откуда"})) + '</small></span><span class="scov">' + cov + '</span>';
        };
        mark();
        var g = document.getElementById("grid");
        if(g && window.MutationObserver){
          var busy = false;
          new MutationObserver(function(){ if(busy) return; busy = true; setTimeout(function(){ busy = false; try { mark(); } catch(e){} }, 0); })
            .observe(g, {childList: true});
        }
        if(window.HH && HH.on) HH.on(function(){ closePop(); mark(); });
      }
    }
  } catch(e){}
})();
