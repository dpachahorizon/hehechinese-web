/* /pinyin/ — the card hero (big letter + tone row).  The board (pinyin/index.html) is plain HTML: one page,
   pills that scroll to #initials / #finals / #whole.
   The word grid and the game on a card come from theme.js (loaded before this file).
   Card:   #letter and .tone buttons carry data-k = audio key; playing goes through window.HHsay. */
(function(){
  "use strict";

  /* ---------- card: letter + tones ---------- */
  function play(el){
    var k = el.getAttribute("data-k");
    var all = document.querySelectorAll(".letter,.tone");
    for(var j = 0; j < all.length; j++) all[j].classList.remove("playing");
    el.classList.add("playing");
    setTimeout(function(){ el.classList.remove("playing"); }, 900);
    try { if(window.__pyAudio) window.__pyAudio.pause(); } catch(e){}
    if(!k) return;                      // no clip for this sound (yet) — the button just lights up
    try { if(window.HHsay) window.HHsay(k); } catch(e){}
  }
  var hits = document.querySelectorAll(".letter,.tone");
  for(var h = 0; h < hits.length; h++) hits[h].addEventListener("click", function(){ play(this); });

  /* ---------- moving between cards ----------
     ‹ › , the family chips and a swipe change the card IN PLACE (fetch + swap #card) instead of loading a new
     page. The click is still "live" when the new letter starts, so browsers (iPhone too) let it play by itself.
     The clip is started synchronously inside the click; the page content follows a moment later.
     Anything going wrong → ordinary page load. */
  var LET = document.getElementById("letter");
  function clipUrl(slug){
    var P = window.PAGE || {};
    var b = P.audioBase || "../audio/"; try { if(window.HH && HH.here) b = HH.here(b); } catch(e){}
    return b + "say-" + slug + ".m4a?v=" + (P.audioV || "1");
  }
  function sayLetter(slug){
    var P = window.PAGE || {};
    if(!P.audio) return;
    try {
      var a = window.__pyAudio || (window.__pyAudio = new Audio());
      a.pause(); a.src = clipUrl(slug); a.currentTime = 0;
      var pr = a.play(); if(pr && pr.catch) pr.catch(function(){});
    } catch(e){}
  }
  function slugOf(href){
    var m = /\/pinyin\/([a-z]+)\/?(?:[?#].*)?$/.exec(new URL(href, location.href).href);
    return m ? m[1] : "";
  }
  function srcOf(name){
    var ss = document.querySelectorAll("script[src]");
    for(var i = 0; i < ss.length; i++) if(ss[i].getAttribute("src").indexOf(name) >= 0) return ss[i].getAttribute("src");
    return "";
  }
  function load(src, done){
    var el = document.createElement("script");
    el.src = src; el.onload = done; el.onerror = done;
    document.body.appendChild(el);
  }
  function go(href, push){
    var url = new URL(href, location.href).href, slug = slugOf(url);
    if(!slug || !window.fetch || !window.DOMParser){ location.href = url; return; }
    if(push) sayLetter(slug);                               // inside the tap: allowed to sound
    fetch(url).then(function(r){ if(!r.ok) throw 0; return r.text(); }).then(function(html){
      var m = /window\.PAGE = (\{[\s\S]*?\});\n<\/script>/.exec(html);
      var doc = new DOMParser().parseFromString(html, "text/html");
      var fresh = doc.getElementById("card"), old = document.getElementById("card");
      if(!m || !fresh || !old) throw 0;
      window.PAGE = JSON.parse(m[1]);
      old.parentNode.replaceChild(document.importNode(fresh, true), old);
      document.title = doc.title;
      if(push) try { history.pushState({py:1}, "", url); } catch(e){}
      try { window.scrollTo(0, 0); } catch(e){}
      if(window.HH){ HH.reset(); HH.apply(); }
      window.__pySwap = true;
      // letters.js too: without it the new card's 写字母 box stayed empty until a full page load (刘老师, 17 Oct 2026)
      load(srcOf("theme.js"), function(){ load(srcOf("pinyin.js"), function(){ load(srcOf("letters.js"), function(){}); }); });
      var l = document.getElementById("letter");
      if(push && l && window.__pyAudio && !window.__pyAudio.paused){
        l.classList.add("playing"); setTimeout(function(){ l.classList.remove("playing"); }, 900);
      }
    }).catch(function(){ location.href = url; });
  }

  if(!window.__pyNav && LET){
    window.__pyNav = true;
    document.addEventListener("click", function(e){
      var a = e.target && e.target.closest ? e.target.closest("a.step, .chips a") : null;
      if(!a || !a.getAttribute("href") || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      if(a.getAttribute("aria-current") === "page") return;
      go(a.getAttribute("href"), true);
    });
    window.addEventListener("popstate", function(){ go(location.href, false); });
    /* swipe left / right on the hero = next / previous card */
    var x0 = null, y0 = null;
    document.addEventListener("touchstart", function(e){
      if(!e.target.closest || !e.target.closest(".hero")) { x0 = null; return; }
      var t = e.touches[0]; x0 = t.clientX; y0 = t.clientY;
    }, {passive:true});
    document.addEventListener("touchend", function(e){
      if(x0 == null) return;
      var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
      if(Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx)) return;
      var a = document.querySelector(dx < 0 ? ".step.next" : ".step.prev");
      if(a && a.getAttribute("href")) go(a.getAttribute("href"), true);
    }, {passive:true});
  }

  /* first card opened from the board / a link: try to say the letter straight away.
     Browsers that need a tap first simply refuse — then the letter waits for a tap, as before. */
  if(LET && !window.__pySwap && LET.getAttribute("data-k")){
    var here = slugOf(location.href);
    if(here) setTimeout(function(){ sayLetter(here); }, 300);
  }
})();
