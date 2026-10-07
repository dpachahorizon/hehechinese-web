/* Posters with sound: the teacher's posters stay exactly as drawn; invisible
   buttons sit on her speaker icons, speech bubbles and word boxes.
   window.PAGE = { audio, audioV, items: {id: [kind, zh, pinyin, {en,nl,pl,ru}]},
                   posters: [{id, src, title, sub: {en,nl,pl,ru}, w, h, hotspots: [[x1,y1,x2,y2,id]],
                              dialogues: {dN: [ids]}, list: [[zh title, {en,nl,pl,ru} | null, [ids]]]}] }
   Translations follow the site language (assets/lang.js).
   An id starting with "@" plays a whole dialogue (question, then answer). */
(function(){
  "use strict";
  var P = window.PAGE || {}, I = P.items || {};
  function $(id){ return document.getElementById(id); }
  var UI = {
    dialogue: {en:"▶ Play the dialogue", nl:"▶ Speel het gesprek af", pl:"▶ Odtwórz rozmowę", ru:"▶ Включить диалог"},
    homework: {en:"Homework", nl:"Huiswerk", pl:"Zadanie domowe", ru:"Домашнее задание"},
    dlgLabel: {en:"Play the dialogue", nl:"Speel het gesprek af", pl:"Odtwórz rozmowę", ru:"Включить диалог"},
    soon:     {en:"Sound is being recorded — coming very soon.", nl:"Het geluid wordt opgenomen — komt heel snel.", pl:"Dźwięk jest w trakcie nagrywania — już niedługo.", ru:"Звук записывается — уже скоро."}
  };
  function t(v){ return window.HH ? HH.t(v) : (v && typeof v === "object" ? v.en : v); }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }

  var clips = {}, seq = null;
  function clip(id){
    if(!clips[id]){ clips[id] = new Audio("audio/" + id + ".m4a?v=" + (P.audioV || "1")); clips[id].preload = "auto"; }
    return clips[id];
  }
  function mark(id, on){
    var els = document.querySelectorAll('[data-a="' + id + '"]');
    for(var i=0;i<els.length;i++){ if(on) els[i].classList.add("playing"); else els[i].classList.remove("playing"); }
  }
  function stopAll(){
    for(var k in clips){ try { clips[k].pause(); clips[k].onended = null; } catch(e){} mark(k, false); }
    seq = null;
  }
  function playIds(ids, poster){
    if(!P.audio) return;
    stopAll();
    var list = [];
    ids.forEach(function(id){
      if(id.charAt(0) === "@" && poster && poster.dialogues) list = list.concat(poster.dialogues[id.slice(1)] || []);
      else list.push(id);
    });
    var token = {}; seq = token;
    (function next(i){
      if(seq !== token || i >= list.length) return;
      var id = list[i];
      try {
        var a = clip(id); a.currentTime = 0; mark(id, true);
        a.onended = function(){ mark(id, false); setTimeout(function(){ next(i + 1); }, 450); };
        var pr = a.play(); if(pr && pr.catch) pr.catch(function(){ mark(id, false); });
      } catch(e){}
    })(0);
  }

  function render(poster){
    var sec = document.createElement("section");
    sec.className = "poster-block" + (poster.homework ? " homework" : "");
    sec.id = poster.id;
    var h = (poster.homework ? '<div class="hw-badge">📝 作业 · ' + esc(t(UI.homework)) + '</div>' : '') +
            '<h2>' + esc(poster.title) + '</h2><p class="lede">' + esc(t(poster.sub)) + '</p>' +
            '<div class="poster" style="aspect-ratio:' + poster.w + '/' + poster.h + '">' +
            '<img src="' + esc(poster.src) + '" alt="' + esc(poster.title) + '" width="' + poster.w + '" height="' + poster.h + '" decoding="async">';
    poster.hotspots.forEach(function(s){
      var x = s[0] / poster.w * 100, y = s[1] / poster.h * 100, w = (s[2] - s[0]) / poster.w * 100, hh = (s[3] - s[1]) / poster.h * 100;
      var label = s[4].charAt(0) === "@" ? t(UI.dlgLabel) : (I[s[4]] ? I[s[4]][1] : s[4]);
      h += '<button type="button" class="hot" data-a="' + esc(s[4]) + '" aria-label="' + esc(label) + '" ' +
           'style="left:' + x.toFixed(2) + '%;top:' + y.toFixed(2) + '%;width:' + w.toFixed(2) + '%;height:' + hh.toFixed(2) + '%"></button>';
    });
    h += '</div><div class="readalong">';
    poster.list.forEach(function(group){
      h += '<div class="group"><h3>' + esc(group[0]) + (group[1] ? ' · ' + esc(t(group[1])) : '') + '</h3>';
      group[2].forEach(function(id){
        if(id.charAt(0) === "@"){
          h += '<button type="button" class="say whole" data-a="' + esc(id) + '">' + esc(t(UI.dialogue)) + '</button>';
          return;
        }
        var it = I[id]; if(!it) return;
        h += '<div class="line"><span class="zh">' + esc(it[1]) + '</span>' +
             '<button type="button" class="say" data-a="' + esc(id) + '">▶</button>' +
             '<span class="tr"><span class="py">' + esc(it[2]) + '</span>' + esc(t(it[3])) + '</span></div>';
      });
      h += '</div>';
    });
    sec.innerHTML = h + '</div>';
    var bs = sec.querySelectorAll("[data-a]");
    for(var i=0;i<bs.length;i++) bs[i].addEventListener("click", function(){ playIds([this.getAttribute("data-a")], poster); });
    return sec;
  }

  var root = $("posters");
  function renderAll(){
    stopAll(); root.innerHTML = "";
    (P.posters || []).forEach(function(p){ try { root.appendChild(render(p)); } catch(e){} });
  }
  renderAll();
  // Deep link (dialogues/#p2): posters are drawn by script, so scroll once they exist.
  function jump(){
    var id = (location.hash || "").slice(1), el = id && document.getElementById(id);
    if(el && el.scrollIntoView){ try { el.scrollIntoView({behavior:"smooth", block:"start"}); } catch(e){ el.scrollIntoView(); } }
  }
  setTimeout(jump, 80);
  try { window.addEventListener("hashchange", jump); } catch(e){}

  var show = $("showtaps");
  if(show) show.addEventListener("click", function(){
    var on = !/\bshow-taps\b/.test(document.body.className);
    if(on) document.body.classList.add("show-taps"); else document.body.classList.remove("show-taps");
    this.setAttribute("aria-pressed", String(on));
  });
  function labelNote(){ if(!P.audio){ var n = $("audionote"); if(n) n.textContent = t(UI.soon); } }
  labelNote();
  if(window.HH) HH.on(function(){ renderAll(); labelNote(); });
})();
