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
    var bs = document.querySelectorAll(".zi[data-k], .says .say[data-k]");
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
    if(ov){
      document.getElementById("gclose").addEventListener("click", closeGame);
      document.addEventListener("keydown", function(ev){ if(ev.key === "Escape" || ev.keyCode === 27) closeGame(); });
    }
  } catch(e){}

  /* ---------- 写一写: stroke order. Hanzi Writer (MIT) is loaded on the first tap; stroke data: /books/strokes/ (Arphic Public License) ---------- */
  try {
    var WS = document.getElementById("write"), stage = document.getElementById("wstage");
    if(WS && stage){
      var writer = null, wchar = "", libState = 0, waiting = [];
      var wplay = document.getElementById("wplay"), wtry = document.getElementById("wtry"), wmsg = document.getElementById("wmsg");
      var lib = function(cb){
        if(window.HanziWriter) return cb();
        waiting.push(cb);
        if(libState) return;
        libState = 1;
        var sc = document.createElement("script");
        sc.src = WS.getAttribute("data-lib");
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
      var showChar = function(ch){
        lib(function(){
          try {
            stage.innerHTML = ""; wmsg.textContent = "";
            var size = Math.max(180, Math.min(256, (stage.clientWidth || 260) - 4));
            wchar = ch;
            writer = window.HanziWriter.create(stage, ch, {
              width: size, height: size, padding: 14, showOutline: true, showCharacter: false,
              strokeColor: "#16324F", outlineColor: "#D5E1EC", radicalColor: "#16324F", drawingColor: "#D6452F", highlightColor: "#1E8E52",
              strokeAnimationSpeed: 0.9, delayBetweenStrokes: 280, drawingWidth: 22, showHintAfterMisses: 2, charDataLoader: loadChar
            });
            wplay.disabled = false; wtry.disabled = false;
            writer.animateCharacter();
          } catch(e){}
        });
      };
      var chips = WS.querySelectorAll(".wch");
      for(var w=0;w<chips.length;w++) chips[w].addEventListener("click", function(){
        for(var k=0;k<chips.length;k++) chips[k].setAttribute("aria-pressed", String(chips[k] === this));
        showChar(this.getAttribute("data-c"));
      });
      wplay.addEventListener("click", function(){ try { wmsg.textContent = ""; writer.cancelQuiz(); writer.hideCharacter({duration: 0}); writer.animateCharacter(); } catch(e){} });
      wtry.addEventListener("click", function(){
        try {
          wmsg.textContent = "";
          writer.hideCharacter({duration: 0});
          writer.quiz({ onComplete: function(){ try { wmsg.textContent = "★ " + t({en:"Well done!", nl:"Goed zo!", pl:"Brawo!", ru:"Молодец!"}); } catch(e){} } });
          try { if(window.HH && HH.track) HH.track("write_try", {ch: wchar}); } catch(e){}
        } catch(e){}
      });
    }
  } catch(e){}

  /* ---------- your books: last lesson of each book ---------- */
  function load(){ try { return JSON.parse(localStorage.getItem("hh-books") || "{}") || {}; } catch(e){ return {}; } }
  function save(o){ try { localStorage.setItem("hh-books", JSON.stringify(o)); } catch(e){} }
  try {
    if(L && L.book){
      var o = load();
      o[L.book] = {l: L.id, zh: L.zh, label: L.label, book: L.bookZh, t: Date.now()};
      save(o);
    }
  } catch(e){}
  /* old deep links: /book2/#lesson-3 is redirected to this book page and lands on the lesson itself */
  try {
    var hm = /lesson-(\d+)/.exec(location.hash || "");
    if(B && hm && B.lessons["l" + hm[1]]){ location.replace("/books/" + B.id + "/l" + hm[1] + "/" + location.search); return; }
  } catch(e){}
  try {
    if(B && B.id){
      var st = load()[B.id], box = document.getElementById("resume");
      if(st && B.lessons[st.l] && box){
        var info = B.lessons[st.l];
        var draw = function(){
          box.href = "/books/" + B.id + "/" + st.l + "/";
          box.innerHTML = '<span><small>' + esc(t({en:"Pick up where you stopped", nl:"Ga verder waar je was", pl:"Wróć tam, gdzie skończyliście", ru:"Продолжить с того же места"})) +
            ' · ' + esc(t({en:info[1], nl:info[2], pl:info[3], ru:info[4]})) + '</small><b>' + esc(info[0]) + '</b></span><span class="go">›</span>';
          box.hidden = false;
        };
        draw();
        if(window.HH && HH.on) HH.on(draw);
        var c = document.querySelector('.lcard[data-lesson="' + st.l + '"]'); if(c) c.classList.add("last");
      }
    }
  } catch(e){}
})();
