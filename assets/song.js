/* Song pages (/songs/<id>/): the "Version A / B / …" buttons.
   One <audio preload="none"> per version; a tap plays or pauses it, only one version plays at a time, and the
   button of the playing one is marked (.on, also on its card .stk). The version that was started last also gets
   a small bar (#snow), fixed under the top bar while its own button is out of sight (the child follows the text):
   the same play / pause, without scrolling back. ES5, everything in try/catch — like assets/app.js.
   Rybbit: song_play {id, take} when a version starts from the beginning (not when it resumes after a pause). */
(function(){
  "use strict";
  try {
    var root = document.getElementById("song");
    if(!root) return;
    var id = root.getAttribute("data-song") || "";
    var btns = root.querySelectorAll(".stake");
    var mini = document.getElementById("snow");
    var cur = null;                                   // the button of the version started last

    function audioOf(b){ return b.querySelector("audio"); }
    function fmt(s){
      s = Math.max(0, Math.floor(s || 0));
      var m = Math.floor(s / 60), r = s % 60;
      return m + ":" + (r < 10 ? "0" : "") + r;
    }
    function show(b){
      try {
        var a = audioOf(b), on = !a.paused && !a.ended, d = a.duration, known = d && isFinite(d);
        var started = a.currentTime > 0 && !a.ended;
        var time = (on || started) ? fmt(a.currentTime) + (known ? " / " + fmt(d) : "") : "";
        b.className = "stake" + (on ? " on" : started ? " cur" : "");
        b.setAttribute("aria-pressed", String(on));
        b.querySelector(".stime").textContent = time;
        b.querySelector(".sbar i").style.width = (known && started) ? (100 * a.currentTime / d) + "%" : "0";
        var card = b.parentNode;
        if(card && /(^| )stk( |$)/.test(card.className)) card.className = card.className.replace(/(^| )on( |$)/, "$2") + (on ? " on" : "");
        if(mini && b === cur){
          place();
          mini.className = "snow" + (on ? " on" : "");
          mini.setAttribute("aria-pressed", String(on));
          mini.querySelector(".stt b").textContent = b.getAttribute("data-take") || "";
          mini.querySelector(".stime").textContent = time;
        }
      } catch(e){}
    }
    // the small bar is shown only while the button of the started version is outside the window
    function place(){
      try {
        if(!mini) return;
        if(!cur){ mini.hidden = true; return; }
        var a = audioOf(cur), live = !a.paused || (a.currentTime > 0 && !a.ended);
        var r = cur.getBoundingClientRect(), h = window.innerHeight || document.documentElement.clientHeight || 0;
        mini.hidden = !(live && (r.bottom < 70 || r.top > h));
      } catch(e){}
    }
    function pauseOthers(b){
      for(var k = 0; k < btns.length; k++){
        if(btns[k] === b) continue;
        try { audioOf(btns[k]).pause(); } catch(e){}
      }
    }
    function wire(b){
      var a = audioOf(b);
      if(!a) return;
      b.addEventListener("click", function(){
        try {
          if(!a.paused && !a.ended){ a.pause(); return; }
          pauseOthers(b);
          cur = b;
          var fresh = a.ended || a.currentTime < 1;
          if(a.ended) a.currentTime = 0;
          var p = a.play();
          if(p && p["catch"]) p["catch"](function(){ show(b); });
          if(fresh){ try { if(window.HH && HH.track) HH.track("song_play", {id: id, take: b.getAttribute("data-take") || ""}); } catch(e){} }
        } catch(e){}
      });
      var evs = ["play", "playing", "pause", "ended", "timeupdate", "loadedmetadata", "error"];
      for(var j = 0; j < evs.length; j++) a.addEventListener(evs[j], function(){ show(b); });
    }
    for(var i = 0; i < btns.length; i++) wire(btns[i]);
    if(mini){
      mini.addEventListener("click", function(){ try { if(cur) cur.click(); } catch(e){} });
      window.addEventListener("scroll", place, false);
      window.addEventListener("resize", place, false);
    }
  } catch(e){}
})();
