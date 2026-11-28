/* Translation after the Chinese clip (Dave, 18 Oct 2026): a tap on a word, character or sentence plays
     Chinese → 350 ms → the meaning in the language of the page → 500 ms → Chinese again.
   A whole conversation ("Listen", "▶ Play the dialogue"): every line Chinese → its meaning, then the whole conversation once
   more in Chinese only.
   Loaded on every page by assets/lang.js. The pages call it from their own players (theme.js, book.js, posters.js, countries/):
     HH.sayTr({id, lines: [{zh: url, tr: text shown on the page, on: fn(playing)}], whole: bool, onEnd: fn}) → true when it plays,
       false when the setting is off (the page then plays its own Chinese clip as before);
     HH.sayStop() — another sound of the page starts (games, the big letter of a pinyin card …).
   Where it never plays a translation: games, the big letter, syllables and tone buttons of /pinyin/, songs, AI practice — those
   simply do not call it. The word cards of /pinyin/ do translate since 28 Nov 2026 (assets/theme.js sayT).
   - Setting: localStorage hh-audio = "zn" (Chinese + translation, default) | "zh" (Chinese only). The row lives in the list
     "On this phone" of the home page (assets/app.js): HH.audioOn(), HH.audioSet(on), HH.audioHas(lang).
   - Clips: /native/<lang>/<hash>.m4a, found by the text the page shows in /native/<lang>.json (make-audio-native.py). A text
     without a clip (or a language without clips yet) = Chinese only.
   - The same card tapped again while it plays or up to 3 s after = Chinese only (the child wants the word, not the meaning
     again). Another card stops everything at once.
   - iPhone / WebViews: the whole chain runs on ONE audio element that the tap itself starts (src swapped); a new Audio() made
     in "ended" may be blocked by Safari. When a step will not play, the chain just ends (Chinese only, never an error).
   ES5, every entry point in try/catch, no dependencies. */
(function(){
  "use strict";
  var HH = window.HH || (window.HH = {});
  var KEY = "hh-audio", PAUSE_TR = 350, PAUSE_ZH = 500, PAUSE_LINE = 450, PAUSE_WHOLE = 700, AGAIN = 3000;
  var maps = {}, wait = {}, el = null, gen = 0, cur = null, last = {id: null, end: 0};

  function mode(){ try { var v = localStorage.getItem(KEY); return v === "zh" || v === "zn" ? v : "zn"; } catch(e){ return "zn"; } }
  function lang(){ return HH.lang || "en"; }
  HH.audioOn = function(){ return mode() === "zn"; };
  HH.audioSet = function(on){
    try { localStorage.setItem(KEY, on ? "zn" : "zh"); } catch(e){}
    if(on) load(lang()); else stop();
  };
  /* true / false once the map of that language is known; undefined while it loads */
  HH.audioHas = function(l){ var m = maps[l || lang()]; return m === undefined ? undefined : !!(m && m.n); };

  function load(l, cb){
    if(maps[l] !== undefined){ if(cb) cb(); return; }
    if(wait[l]){ if(cb) wait[l].push(cb); return; }
    wait[l] = cb ? [cb] : [];
    var done = function(m){
      maps[l] = m; var q = wait[l] || []; wait[l] = null;
      for(var i=0;i<q.length;i++){ try { q[i](); } catch(e){} }
      try { if(HH._sayReady) HH._sayReady(l); } catch(e){}
    };
    try {
      var x = new XMLHttpRequest();
      x.open("GET", "/native/" + l + ".json");
      x.onload = function(){
        var m = null;
        try { if(x.status === 200){ var j = JSON.parse(x.responseText); m = {m: j.m || {}, n: 0}; for(var k in m.m) m.n++; } } catch(e){}
        done(m);
      };
      x.onerror = function(){ done(null); };
      x.send();
    } catch(e){ done(null); }
  }
  function trUrl(text){
    var l = lang(), m = maps[l], h = m && m.m[String(text == null ? "" : text).replace(/^\s+|\s+$/g, "")];
    return h ? "/native/" + l + "/" + h + ".m4a" : null;
  }

  function mark(line, on){ try { if(line && line.on) line.on(on); } catch(e){} }
  function silence(){
    try { if(el){ el.onended = null; el.onerror = null; el.pause(); } } catch(e){}
  }
  function stop(){
    gen++;
    silence();
    if(cur){
      var c = cur; cur = null;
      mark(c.line, false); if(c.id) last = {id: c.id, end: Date.now()};
      // a conversation cut short by another tap ends like a finished one (its mode button and "Next" come back)
      if(c.onEnd) setTimeout(function(){ try { c.onEnd(); } catch(e){} }, 0);
    }
  }
  HH.sayStop = function(){ try { stop(); } catch(e){} };

  /* steps: {url, line} = play; {ms} = wait */
  function run(steps, id, onEnd){
    var me = gen, i = 0, timer = null;
    cur = {id: id, line: null, onEnd: onEnd};
    var finish = function(){
      if(me !== gen) return;
      mark(cur && cur.line, false);
      cur = null; last = {id: id, end: Date.now()};
      try { if(onEnd) onEnd(); } catch(e){}
    };
    var next = function(){
      if(me !== gen) return;
      if(i >= steps.length){ finish(); return; }
      var s = steps[i++];
      if(s.ms){ timer = setTimeout(next, s.ms); return; }
      if(cur.line !== s.line){ mark(cur.line, false); cur.line = s.line; }
      mark(s.line, true);
      var ok = false, fail = function(){ if(me !== gen || ok) return; ok = true; finish(); };   // a step that will not play ends the chain
      try {
        el.onended = function(){ if(me !== gen || ok) return; ok = true; next(); };
        el.onerror = fail;
        el.src = s.url;
        var p = el.play();
        if(p && p.then) p.then(null, function(e){ if(!(e && e.name === "AbortError")) fail(); });
      } catch(e){ fail(); }
    };
    next();
  }

  HH.sayTr = function(o){
    try {
      if(!o || !o.lines || !o.lines.length || !HH.audioOn()) return false;
      var l = lang();
      if(maps[l] === undefined) load(l);
      var again = !!o.id && last.id === o.id && ((cur && cur.id === o.id) || Date.now() - last.end < AGAIN);
      stop();
      if(!el){ el = new Audio(); el.preload = "auto"; }
      var steps = [], lines = o.lines, anyTr = false, k;
      if(!o.whole){
        var ln = lines[0], tu = again ? null : trUrl(ln.tr);
        steps.push({url: ln.zh, line: ln});
        if(tu) steps.push({ms: PAUSE_TR}, {url: tu, line: ln}, {ms: PAUSE_ZH}, {url: ln.zh, line: ln});
      } else {
        for(k = 0; k < lines.length; k++){
          var u = again ? null : trUrl(lines[k].tr);
          if(k) steps.push({ms: PAUSE_LINE});
          steps.push({url: lines[k].zh, line: lines[k]});
          if(u){ anyTr = true; steps.push({ms: PAUSE_TR}, {url: u, line: lines[k]}, {ms: PAUSE_ZH - PAUSE_LINE}); }
        }
        if(anyTr){
          steps.push({ms: PAUSE_WHOLE});
          for(k = 0; k < lines.length; k++){ if(k) steps.push({ms: PAUSE_LINE}); steps.push({url: lines[k].zh, line: lines[k]}); }
        }
      }
      run(steps, o.id || null, o.onEnd);
      return true;
    } catch(e){ return false; }
  };

  try {
    if(HH.audioOn()) setTimeout(function(){ load(lang()); }, 0);
    if(HH.on) HH.on(function(l){ stop(); if(HH.audioOn()) load(l); });
    if(HH._sayReady) HH._sayReady();              // the settings row of the home page (assets/app.js) may be drawn already
  } catch(e){}
})();
