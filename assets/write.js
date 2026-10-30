/* 写字 · /write/ (30 Oct 2026): the tiles are in the HTML (HeHeChinese/05-serwis-www/pisanie/build-write.py); this file switches the
   set and opens the writing window. Stroke animation, quiz and the clip-path fix are the 写一写 box of a lesson (assets/book.js,
   same settings), with one difference: this is for a small child alone, so there is no judging. The drawn line is blue, never red; a wrong
   stroke just fades and the quiz shows the right one; after a few tries the stroke counts anyway; at the end a star, no score.
     /write/?z=电  opens that character in the first set that has it; an unknown character is just the page.
   Rybbit: write_open {z}, write_done {z}.
   ES5, every entry point in try/catch, every block in its own function: nothing here may stop the tiles or the page. */
(function(){
  "use strict";
  var ITEMS = (window.WRITE && window.WRITE.items) || [], W = {};     // W = what the blocks share
  function t(v){ try { return window.HH ? HH.t(v) : v.en; } catch(e){ return v.en; } }
  function m4(a){ return t({en: a[0], nl: a[1] || a[0], pl: a[2] || a[0], ru: a[3] || a[0]}); }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  // a link with ?z= opens the box before the statistics script has loaded: wait for it (10 s at most; blocked = nothing is sent)
  function track(n, p){
    var tries = 0;
    (function send(){
      try {
        if(window.rybbit && rybbit.event){ if(window.HH && HH.track) HH.track(n, p); return; }
        if(++tries < 20) setTimeout(send, 500);
      } catch(e){}
    })();
  }

  /* ---------- sets ---------- */
  try { (function(){
    var chips = document.querySelectorAll(".wset"), secs = document.querySelectorAll(".wgrid");
    W.show = function(id){
      for(var i = 0; i < secs.length; i++){
        if(secs[i].getAttribute("data-s") === id) secs[i].classList.add("on"); else secs[i].classList.remove("on");
      }
      for(var k = 0; k < chips.length; k++) chips[k].setAttribute("aria-pressed", String(chips[k].getAttribute("data-s") === id));
    };
    for(var c = 0; c < chips.length; c++) chips[c].addEventListener("click", function(){ W.show(this.getAttribute("data-s")); });
    W.secs = secs;
  })(); } catch(e){}

  /* ---------- tiles say what they are, in the page language ---------- */
  try { (function(){
    var label = function(){
      var ts = document.querySelectorAll(".wz");
      for(var i = 0; i < ts.length; i++){
        var d = ITEMS[+ts[i].getAttribute("data-i")];
        if(d) ts[i].setAttribute("aria-label", d.c + " " + d.py + ", " + m4(d.m));
      }
    };
    label();
    if(window.HH && HH.on) HH.on(label);
  })(); } catch(e){}

  /* ---------- the writing window ---------- */
  try { (function(){
    var LIB = "/assets/hanzi-writer-3.7.2.min.js";
    var lay = null, card = null, stage = null, sbox = null, info = null, btry = null, msg = null, bnext = null;
    var list = [], pos = 0, d = null, writer = null, libState = 0, waiting = [], pushed = false, back = null, clips = {}, animNo = 0;

    var lib = function(cb){
      if(window.HanziWriter) return cb();
      waiting.push(cb);
      if(libState) return;
      libState = 1;
      var sc = document.createElement("script");
      sc.src = LIB;
      sc.onload = function(){ var q = waiting; waiting = []; for(var i = 0; i < q.length; i++){ try { q[i](); } catch(e){} } };
      sc.onerror = function(){ libState = 0; waiting = []; };      // the big character stays on the stage
      document.head.appendChild(sc);
    };
    var loadChar = function(ch, done, fail){
      try {
        var x = new XMLHttpRequest();
        x.open("GET", "/books/strokes/u" + ch.charCodeAt(0).toString(16) + ".json");
        x.onload = function(){ try { if(x.status === 200) done(JSON.parse(x.responseText)); else if(fail) fail(); } catch(e){} };
        x.onerror = function(){ try { if(fail) fail(); } catch(e){} };
        x.send();
      } catch(e){}
    };
    /* relative url(#mask-N) instead of the full address Hanzi Writer writes: see assets/book.js (Samsung TV, 17 Oct 2026) */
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

    /* sound: the same order as a lesson (Chinese → meaning → Chinese, assets/say.js), or the plain clip; never an error */
    var stopSound = function(){
      try { if(window.HH && HH.sayStop) HH.sayStop(); } catch(e){}
      for(var k in clips){ try { clips[k].pause(); } catch(e){} }
    };
    var say = function(key, el, tr){
      if(!key) return;
      try {
        stopSound();
        var url = "/" + key + ".m4a?v=1";
        var on = el ? function(p){ if(p) el.classList.add("playing"); else el.classList.remove("playing"); } : null;
        if(window.HH && HH.sayTr && HH.sayTr({id: url, lines: [{zh: url, tr: tr, on: on}]})) return;
        var a = clips[key];
        if(!a){ a = new Audio(url); a.preload = "auto"; clips[key] = a; }
        a.currentTime = 0;
        if(el){ el.classList.add("playing"); a.onended = function(){ el.classList.remove("playing"); }; }
        var pr = a.play(); if(pr && pr.catch) pr.catch(function(){});
      } catch(e){}
    };

    var pyHtml = function(list2){
      var h = "";
      for(var i = 0; i < list2.length; i++) h += (i ? " " : "") + '<span class="wsy t' + list2[i][1] + '">' + esc(list2[i][0]) + "</span>";
      return h;
    };
    var drawInfo = function(){
      if(!d || !info) return;
      var h = "";
      if(d.pic) h += '<img class="wpic" src="' + esc(d.pic) + '" alt="" width="56" height="56">';
      h += '<div class="wtxt"><span class="wzi"><b lang="zh-Hans">' + esc(d.c) + '</b><span class="wpy t' + d.t + '">' + esc(d.py) + "</span>";
      if(d.k) h += '<button type="button" class="wsnd" id="wsnd" aria-label="' + esc(t({en:"Listen", nl:"Luister", pl:"Posłuchaj", ru:"Послушай"})) + '">↻</button>';
      h += '</span><span class="wmean">' + esc(m4(d.m)) + "</span>";
      if(d.part){
        var p = d.part, tag = p.k ? "button" : "span";
        h += "<" + tag + (p.k ? ' type="button"' : "") + ' class="wpart">' + (p.img ? '<img src="' + esc(p.img) + '" alt="" width="28" height="28">' : "") +
             '<b lang="zh-Hans">' + esc(p.hz) + '</b> <span class="wppy">' + pyHtml(p.py) + "</span>" + (p.m ? " · " + esc(m4(p.m)) : "") +
             (p.from ? " (" + esc(m4(p.from)) + ")" : "") + "</" + tag + ">";
      }
      info.innerHTML = h + "</div>";
      var bs = info.querySelector(".wsnd");
      if(bs) bs.addEventListener("click", function(){ say(d.k, this, m4(d.m)); });
      var pb = info.querySelector("button.wpart");
      if(pb) pb.addEventListener("click", function(){ say(d.part.k, this, d.part.m ? m4(d.part.m) : null); });
    };

    var calm = function(){            // the state of a character before it is drawn
      if(msg){ msg.textContent = ""; msg.hidden = true; }
      if(bnext) bnext.classList.remove("go");
      if(btry) btry.classList.remove("hint");
      var st = sbox && sbox.querySelector(".wstar");
      if(st) st.parentNode.removeChild(st);
    };
    var finish = function(){
      try {
        var st = document.createElement("div");
        st.className = "wstar"; st.textContent = "★"; st.setAttribute("aria-hidden", "true");
        sbox.appendChild(st);
        msg.textContent = "★ " + t({en:"Well done!", nl:"Goed zo!", pl:"Brawo!", ru:"Молодец!"});
        msg.hidden = false;
        btry.classList.remove("hint");
        bnext.classList.add("go");
      } catch(e){}
      track("write_done", {z: d && d.c});
    };
    /* when the animation has really run to its end (not when it is cut off), "Now you" lights up */
    var animate = function(){
      var no = ++animNo;
      writer.animateCharacter({onComplete: function(r){ try { if(no === animNo && !(r && r.canceled) && btry) btry.classList.add("hint"); } catch(e){} }});
    };
    var draw = function(anim, then){
      var cd = d;
      lib(function(){
        try {
          if(d !== cd || !lay || lay.hidden) return;     // another character was chosen while the library was loading
          try { if(writer) writer.cancelQuiz(); } catch(e){}
          stage.innerHTML = "";
          var size = Math.max(180, Math.min(336, (stage.clientWidth || 260)));
          stage.style.height = stage.clientWidth + "px";
          writer = window.HanziWriter.create(stage, d.c, {
            width: size, height: size, padding: 14, showOutline: true, showCharacter: !anim,
            strokeColor: "#16324F", outlineColor: "#D5E1EC", radicalColor: "#16324F", drawingColor: "#2C6FD1", highlightColor: "#1E8E52",
            strokeAnimationSpeed: 0.9, delayBetweenStrokes: 280, drawingWidth: 22, showHintAfterMisses: 1, strokeHighlightSpeed: 0.7, charDataLoader: loadChar,
            onLoadCharDataError: function(){ try { if(d === cd) stage.innerHTML = '<span class="wbig" lang="zh-Hans">' + esc(d.c) + "</span>"; writer = null; } catch(e){} }
          });
          clipFix(); setTimeout(clipFix, 300); setTimeout(clipFix, 1500);
          if(anim) animate();
          if(then) then();
        } catch(e){}
      });
    };
    var trace = function(){
      var go = function(){
        try {
          animNo++;
          calm();
          writer.cancelQuiz();
          writer.hideCharacter({duration: 0});
          writer.quiz({ showHintAfterMisses: 1, markStrokeCorrectAfterMisses: 4, leniency: 1.3, onComplete: finish });
        } catch(e){}
      };
      if(writer) go(); else draw(false, go);
    };

    var build = function(){
      if(lay) return;
      lay = document.createElement("div");
      lay.className = "wlay"; lay.hidden = true;
      lay.innerHTML = '<div class="wcard" role="dialog" tabindex="-1" aria-modal="true" aria-label="' + esc(t({en:"Write characters", nl:"Karakters schrijven", pl:"Pisanie znaków", ru:"Пишем иероглифы"})) + '">' +
        '<button type="button" class="wclose" aria-label="' + esc(t({en:"Close", nl:"Sluiten", pl:"Zamknij", ru:"Закрыть"})) + '">✕</button>' +
        '<div class="winfo" id="winfo"></div>' +
        '<div class="wsbox" id="wsbox"><div class="wstage" id="wstage"></div></div>' +
        '<div class="wctl">' +
          '<button type="button" class="pbtn run" id="wplay">▶ ' + esc(t({en:"Show the strokes", nl:"Laat de streken zien", pl:"Pokaż kreski", ru:"Показать черты"})) + "</button>" +
          '<button type="button" class="pbtn" id="wtry">✎ ' + esc(t({en:"Now you", nl:"Nu jij", pl:"Teraz ty", ru:"Теперь ты"})) + "</button>" +
          '<div class="wdone" id="wmsg" aria-live="polite" hidden></div>' +
          '<button type="button" class="pbtn wnext" id="wnext">' + esc(t({en:"Next character", nl:"Volgend karakter", pl:"Następny znak", ru:"Следующий иероглиф"})) + " ›</button>" +
        "</div></div>";
      document.body.appendChild(lay);
      stage = lay.querySelector("#wstage"); sbox = lay.querySelector("#wsbox"); info = lay.querySelector("#winfo");
      btry = lay.querySelector("#wtry"); msg = lay.querySelector("#wmsg"); bnext = lay.querySelector("#wnext"); card = lay.querySelector(".wcard");
      try { if(window.MutationObserver) new MutationObserver(clipFix).observe(stage, {childList: true, subtree: true, attributes: true, attributeFilter: ["clip-path"]}); } catch(e){}
      lay.querySelector(".wclose").addEventListener("click", function(){ close(); });
      lay.addEventListener("click", function(ev){ if(ev.target === lay) close(); });
      lay.querySelector("#wplay").addEventListener("click", function(){
        calm();
        if(!writer) return draw(true);
        try { writer.cancelQuiz(); writer.hideCharacter({duration: 0}); animate(); } catch(e){}
      });
      btry.addEventListener("click", trace);
      bnext.addEventListener("click", function(){
        if(!list.length) return;
        pos = (pos + 1) % list.length;
        show(list[pos], true);
        try { history.replaceState(null, "", here(d.c)); } catch(e){}
      });
      document.addEventListener("keydown", function(ev){ if((ev.key === "Escape" || ev.keyCode === 27) && lay && !lay.hidden) close(); });
    };
    var here = function(z){ return location.pathname + (z ? "?z=" + encodeURIComponent(z) : ""); };

    var show = function(tile, byTap){
      d = ITEMS[+tile.getAttribute("data-i")];
      if(!d) return;
      try { if(writer) writer.cancelQuiz(); } catch(e){}
      writer = null; animNo++;
      calm();
      drawInfo();
      stage.innerHTML = '<span class="wbig" lang="zh-Hans">' + esc(d.c) + "</span>";
      stage.style.height = stage.clientWidth + "px";
      if(byTap) say(d.k, info.querySelector(".wsnd"), m4(d.m));
      draw(true);
      track("write_open", {z: d.c});
    };
    /* tile = one of the tiles of a set: "Next character" goes on through this set */
    var open = function(tile, byTap){
      build();
      var sec = tile.parentNode;
      while(sec && !(sec.classList && sec.classList.contains("wgrid"))) sec = sec.parentNode;
      list = sec ? sec.querySelectorAll(".wz") : [tile];
      for(var i = 0; i < list.length; i++) if(list[i] === tile) pos = i;
      back = byTap ? tile : null;
      lay.hidden = false;
      document.body.classList.add("wopen");
      show(tile, byTap);
      try { card.focus({preventScroll: true}); } catch(e){}
      if(byTap){ try { history.pushState(null, "", here(d.c)); pushed = true; } catch(e){} }
    };
    /* the window goes away; fromHistory = the Back button of the phone already took the address back */
    var close = function(fromHistory){
      if(!lay || lay.hidden) return;
      lay.hidden = true;
      document.body.classList.remove("wopen");
      stopSound();
      try { if(writer) writer.cancelQuiz(); } catch(e){}
      writer = null; d = null;
      try { if(stage) stage.innerHTML = ""; } catch(e){}
      try { if(back) back.focus({preventScroll: true}); } catch(e){}
      if(fromHistory === true) { pushed = false; return; }
      try { if(pushed){ pushed = false; history.back(); } else history.replaceState(null, "", here("")); } catch(e){}
    };
    W.open = open; W.close = close;
    W.isOpen = function(){ return !!(lay && !lay.hidden); };

    var main = document.getElementById("wmain");
    if(main) main.addEventListener("click", function(ev){
      try {
        var el = ev.target;
        while(el && el !== main){
          if(el.classList && el.classList.contains("wz")){ open(el, true); return; }
          el = el.parentNode;
        }
      } catch(e){}
    });
  })(); } catch(e){}

  /* ---------- /write/?z=电 and the Back button ---------- */
  try { (function(){
    var wanted = function(){
      var m = /[?&]z=([^&#]*)/.exec(location.search);
      if(!m) return "";
      try { return decodeURIComponent(m[1]); } catch(e){ return ""; }
    };
    var tileOf = function(z){
      if(!z || !W.secs) return null;
      for(var s = 0; s < W.secs.length; s++){
        var ts = W.secs[s].querySelectorAll(".wz");
        for(var i = 0; i < ts.length; i++){
          var it = ITEMS[+ts[i].getAttribute("data-i")];
          if(it && it.c === z){ W.show(W.secs[s].getAttribute("data-s")); return ts[i]; }
        }
      }
      return null;
    };
    var first = tileOf(wanted());
    if(first && W.open) W.open(first, false);
    window.addEventListener("popstate", function(){
      try {
        var z = wanted();
        if(!z){ if(W.isOpen()) W.close(true); return; }
        if(!W.isOpen()){ var tl = tileOf(z); if(tl) W.open(tl, false); }
      } catch(e){}
    });
  })(); } catch(e){}
})();
