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

  /* ---------- sound ---------- */
  var clips = {};
  function say(key, el){
    try {
      if(window.HHsay && window.PAGE){ window.HHsay(key, el); return; }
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
    for(var i=0;i<bs.length;i++) bs[i].addEventListener("click", function(){ say(this.getAttribute("data-k"), this); });
  } catch(e){}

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
    for(var q=0;q<as.length;q++) as[q].addEventListener("click", function(ev){
      try { ev.stopPropagation(); if(window.HH && HH.tutorOpen) HH.tutorOpen(); } catch(e){}
    });
    if(ov){
      document.getElementById("gclose").addEventListener("click", closeGame);
      document.addEventListener("keydown", function(ev){ if(ev.key === "Escape" || ev.keyCode === 27) closeGame(); });
    }
  } catch(e){}

  /* ---------- words: "test yourself" — two ways to look at the cards (remembered: localStorage hh-words-mode) ----------
     read  = "I read the characters": a card shows only the character; a tap shows picture, meaning, pinyin and plays the clip
     speak = "I say it in Chinese":   a card shows only the picture (or the meaning, when the picture is not clear enough to ask);
                                      a tap shows character and pinyin and plays the clip.   The look is CSS: body.wm-read / body.wm-speak. */
  try {
    var wm = document.getElementById("wmodes");
    if(wm){
      var wbtns = wm.querySelectorAll("[data-wm]"), wcur = "";
      var setWm = function(m, keep){
        wcur = m;
        document.body.classList.remove("wm-read"); document.body.classList.remove("wm-speak");
        if(m) document.body.classList.add("wm-" + m);
        for(var i=0;i<wbtns.length;i++) wbtns[i].setAttribute("aria-pressed", String(wbtns[i].getAttribute("data-wm") === m));
        var on = document.querySelectorAll("#grid .tile.on");               // cards opened before the switch close again
        for(var k=0;k<on.length;k++) on[k].classList.remove("on");
        if(!keep){ try { localStorage.setItem("hh-words-mode", m); } catch(e){} }
      };
      for(var w0=0;w0<wbtns.length;w0++) wbtns[w0].addEventListener("click", function(){
        var m = this.getAttribute("data-wm");
        setWm(wcur === m ? "" : m);
        try { if(window.HH && HH.track) HH.track("words_mode", {mode: wcur || "off"}); } catch(e){}
      });
      var saved = ""; try { saved = localStorage.getItem("hh-words-mode") || ""; } catch(e){}
      if(saved === "read" || saved === "speak") setWm(saved, true);
    }
  } catch(e){}

  /* ---------- characters and writing: one strip; a tap plays the character, shows what it means and puts it in the writing box.
     Stroke order: Hanzi Writer (MIT), loaded when the section comes near the screen; data /books/strokes/ (Arphic Public License). ---------- */
  try {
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
        if(pb) pb.addEventListener("click", function(){ say(this.getAttribute("data-k"), this); });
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
            if(animate) writer.animateCharacter();
            if(then) then();
          } catch(e){}
        });
      };
      var pick = function(i, byTap){
        cur = i;
        for(var k=0;k<tiles.length;k++) tiles[k].setAttribute("aria-pressed", String(k === i));
        drawInfo();
        if(byTap){ say(CH[i].k, tiles[i]); draw(true); }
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
  } catch(e){}

  /* ---------- your books: last lesson of each book ----------
     localStorage hh-books = {<book id>: {l: last lesson, seen: [lessons opened on this device], t: time, off: 1 = taken off the
     home page by the parent}}. Opening a book page or a lesson puts the book on the home page (我的课本); "seen" colours the
     lesson path there. A feature of the page on this device, not statistics: nothing of it leaves the phone. */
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
    if(B && hm && B.lessons["l" + hm[1]]){ location.replace("/books/" + B.id + "/l" + hm[1] + "/" + location.search); return; }
  } catch(e){}
  /* book page: the main button of the header says "Start with lesson 1" (written by build-books.py); when the phone remembers a
     lesson of this book it becomes "Back to lesson 3 你吃什么", and that lesson's card gets the book-colour frame and the badge
     "You are here" (a row of its own above the picture, so it never covers the title). Rybbit: book_continue. */
  try {
    if(B && B.id){
      var all = load(), mine = all[B.id];
      if(!mine || mine.off){                      // opening the book page = choosing the book (a card on the home page)
        mine = mine || {}; delete mine.off; mine.t = Date.now(); all[B.id] = mine; save(all);
      }
      var st = mine, go = document.getElementById("bkgo");
      var known = !!(st && B.lessons[st.l] && B.back && B.back[st.l]);
      if(go){
        if(known){
          var bk = B.back[st.l], lab = go.querySelector(".bkgot"), zh = go.querySelector(".cjk");
          var drawGo = function(){
            go.href = "/books/" + B.id + "/" + st.l + "/";
            go.setAttribute("data-lesson", st.l);
            if(lab) lab.innerHTML = "▶ " + esc(t({en:bk[0], nl:bk[1], pl:bk[2], ru:bk[3]}));
            if(zh) zh.textContent = B.lessons[st.l][0];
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
    var pics = document.querySelectorAll(".chap[data-snd]"), seq = null;
    var playAll = function(list, i){
      if(i >= list.length) return;
      try { if(seq) seq.pause(); } catch(e){}
      seq = new Audio(list[i]); seq.onended = function(){ setTimeout(function(){ playAll(list, i + 1); }, 250); };
      try { var pr = seq.play(); if(pr && pr.catch) pr.catch(function(){}); } catch(e){}
    };
    for(var pi = 0; pi < pics.length; pi++) pics[pi].addEventListener("click", function(ev){
      ev.preventDefault(); ev.stopPropagation();
      playAll(this.getAttribute("data-snd").split(" "), 0);
      try { if(window.HH && HH.track) HH.track("chapter_sounds", {page: location.pathname}); } catch(e){}
    });
  } catch(e){}
})();
