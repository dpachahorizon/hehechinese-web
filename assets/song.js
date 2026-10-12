/* Song pages (/songs/<id>/): the "Version A / B / …" buttons.
   One <audio preload="none"> per version; a tap plays or pauses it, only one version plays at a time, and the
   button of the playing one is marked (.on). ES5, everything in try/catch — like assets/app.js.
   Rybbit: song_play {id, take} when a version starts from the beginning (not when it resumes after a pause). */
(function(){
  "use strict";
  try {
    var root = document.getElementById("song");
    if(!root) return;
    var id = root.getAttribute("data-song") || "";
    var btns = root.querySelectorAll(".stake");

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
        b.className = "stake" + (on ? " on" : started ? " cur" : "");
        b.setAttribute("aria-pressed", String(on));
        b.querySelector(".stime").textContent = (on || started) ? fmt(a.currentTime) + (known ? " / " + fmt(d) : "") : "";
        b.querySelector(".sbar i").style.width = (known && started) ? (100 * a.currentTime / d) + "%" : "0";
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
  } catch(e){}
})();
