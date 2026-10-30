/* Posters with sound: the teacher's posters stay exactly as drawn; invisible
   buttons sit on her speaker icons, speech bubbles and word boxes.
   window.PAGE = { audio, audioV, audioBase, items: {id: [kind, zh, pinyin, {en,nl,pl,ru}]},
                   posters: [{id, src, title, sub: {en,nl,pl,ru}, w, h, hotspots: [[x1,y1,x2,y2,id]],
                              dialogues: {dN: [ids]}, list: [[zh title, {en,nl,pl,ru} | null, [ids]]],
                              audio / audioBase (optional, per poster),
                              cards: [{crop: [x1,y1,x2,y2] | null, tint: "#hex", ids: [ids],
                                       emoji (cards without a crop), hero: id (big character of an emoji card),
                                       words: [ids] + sent: id = the teacher's layout (zcard), pic: {src, w, h} her illustration}],
                              section: "znaki" (optional) = drawn in #zposters instead of #posters }] }
   /teacher-liu/ (16 Oct 2026): the class posters go to #posters, the groups of characters (学过的字, once /words/) to #zposters.
   Cards (Oct 2026): the poster cut into its own cards, each card = the picture
   from the poster + "chips" (word / sentence buttons with sound) under or next to it.
   Characters without a poster (30 Oct 2026): the layout of the teacher's sheets, drawn in our type and tone colours: illustration or our
   icons, big character, pinyin, meaning, ✍️, 组词 (each word with its own ▶), 例句 (▶). Her illustrations are shown only here.
   The whole poster is still there behind "The whole poster". Posters without
   cards keep the old list. Pinyin is coloured by tone everywhere.
   Translations follow the site language (assets/lang.js).
   An id starting with "@" plays a whole dialogue (question, then answer). */
(function(){
  "use strict";
  var P = window.PAGE || {}, I = P.items || {};
  function $(id){ return document.getElementById(id); }
  var UI = {
    dialogue: {en:"▶ Play the dialogue", nl:"▶ Speel het gesprek af", pl:"▶ Odtwórz rozmowę", ru:"▶ Включить диалог"},
    homework: {en:"Homework", nl:"Huiswerk", pl:"Zadanie domowe", ru:"Домашнее задание"},
    write:    {en:"Write", nl:"Schrijven", pl:"Napisz", ru:"Написать"},
    newChars: {en:"New characters in this lesson", nl:"Nieuwe karakters in deze les", pl:"Nowe znaki z tej lekcji", ru:"Новые иероглифы этого урока"},
    dlgLabel: {en:"Play the dialogue", nl:"Speel het gesprek af", pl:"Odtwórz rozmowę", ru:"Включить диалог"},
    whole:    {en:"The whole poster", nl:"De hele poster", pl:"Cały plakat", ru:"Весь плакат"},
    soon:     {en:"Sound is being recorded — coming very soon.", nl:"Het geluid wordt opgenomen — komt heel snel.", pl:"Dźwięk jest w trakcie nagrywania — już niedługo.", ru:"Звук записывается — уже скоро."}
  };
  function t(v){ return window.HH ? HH.t(v) : (v && typeof v === "object" ? v.en : v); }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }

  /* ---- pinyin coloured by tone: split into syllables, colour each by its mark ---- */
  var MARKS = {"ā":1,"á":2,"ǎ":3,"à":4,"ē":1,"é":2,"ě":3,"è":4,"ī":1,"í":2,"ǐ":3,"ì":4,"ō":1,"ó":2,"ǒ":3,"ò":4,
               "ū":1,"ú":2,"ǔ":3,"ù":4,"ǖ":1,"ǘ":2,"ǚ":3,"ǜ":4,"Ā":1,"Á":2,"Ǎ":3,"À":4,"Ē":1,"É":2,"Ě":3,"È":4,
               "Ō":1,"Ó":2,"Ǒ":3,"Ò":4,"Ī":1,"Í":2,"Ǐ":3,"Ì":4,"Ū":1,"Ú":2,"Ǔ":3,"Ù":4};
  var VOW = "aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ";
  function isV(c){ return c && VOW.indexOf(c.toLowerCase()) >= 0; }
  function syllables(w){
    var out = [], i = 0, n = w.length;
    while(i < n){
      var s = i;
      while(i < n && !isV(w.charAt(i))) i++;            // initial (zh, x, y, w …)
      while(i < n && isV(w.charAt(i))) i++;             // vowels
      var c = (w.charAt(i) || "").toLowerCase();
      if(c === "n"){
        if((w.charAt(i + 1) || "").toLowerCase() === "g" && !isV(w.charAt(i + 2))) i += 2;
        else if(!isV(w.charAt(i + 1))) i += 1;
      } else if(c === "r" && !isV(w.charAt(i + 1)) && /^[eéèēě]$/i.test(w.charAt(i - 1)) && i - s === 1) i += 1;   // ér / èr
      if(i === s) i++;
      out.push(w.slice(s, i));
    }
    return out;
  }
  function toneOf(s){ for(var i=0;i<s.length;i++){ var m = MARKS[s.charAt(i)]; if(m) return m; } return 0; }
  function pyHtml(py){
    var h = "", re = /([A-Za-zÀ-ɏüÜǖǘǚǜ]+)|([^A-Za-zÀ-ɏüÜǖǘǚǜ]+)/g, m;
    py = String(py || "");
    while((m = re.exec(py))){
      if(m[2]){ h += esc(m[2]); continue; }
      syllables(m[1]).forEach(function(s){ h += '<span class="t' + toneOf(s) + '">' + esc(s) + '</span>'; });
    }
    return h;
  }

  /* ---- sound ---- */
  var clips = {}, seq = null;
  function baseOf(poster){ var b = (poster && poster.audioBase) || P.audioBase || "audio/"; try { return window.HH && HH.here ? HH.here(b) : b; } catch(e){ return b; } }
  function audioOn(poster){ return poster && poster.audio !== undefined ? poster.audio : P.audio; }
  function clip(id, base){
    var k = base + id;
    if(!clips[k]){ clips[k] = new Audio(base + id + ".m4a?v=" + (P.audioV || "1")); clips[k].preload = "none"; clips[k].hhId = id; }
    return clips[k];
  }
  function mark(id, on){
    var els = document.querySelectorAll('[data-a="' + id + '"]');
    for(var i=0;i<els.length;i++){ if(on) els[i].classList.add("playing"); else els[i].classList.remove("playing"); }
  }
  function stopAll(){
    try { if(window.HH && HH.sayStop) HH.sayStop(); } catch(e){}
    for(var k in clips){ try { clips[k].pause(); clips[k].onended = null; } catch(e){} mark(clips[k].hhId, false); }
    seq = null;
  }
  function playIds(ids, poster){
    if(!audioOn(poster)) return;
    stopAll();
    var list = [], base = baseOf(poster), whole = false;
    ids.forEach(function(id){
      if(id.charAt(0) === "@" && poster && poster.dialogues){ whole = true; list = list.concat(poster.dialogues[id.slice(1)] || []); }
      else list.push(id);
    });
    // Chinese → meaning → Chinese; a dialogue: every line with its meaning, then the whole dialogue in Chinese (assets/say.js)
    try {
      if(list.length && window.HH && HH.sayTr){
        var lines = list.map(function(id){
          var it = I[id];
          return {zh: base + id + ".m4a?v=" + (P.audioV || "1"), tr: it && it[0] !== "chars" && it[3] ? t(it[3]) : "",
                  on: function(on){ mark(id, on); }};
        });
        if(HH.sayTr({id: base + ids.join(","), lines: lines, whole: whole || lines.length > 1})) return;
      }
    } catch(e){}
    var token = {}; seq = token;
    (function next(i){
      if(seq !== token || i >= list.length) return;
      var id = list[i];
      try {
        var a = clip(id, base); a.currentTime = 0; mark(id, true);
        a.onended = function(){ mark(id, false); setTimeout(function(){ next(i + 1); }, 450); };
        var pr = a.play(); if(pr && pr.catch) pr.catch(function(){ mark(id, false); });
      } catch(e){}
    })(0);
  }

  /* ---- building blocks ---- */
  function hot(s, x0, y0, w, h){
    var x = (Math.max(s[0], x0) - x0) / w * 100, y = (Math.max(s[1], y0) - y0) / h * 100,
        ww = (Math.min(s[2], x0 + w) - Math.max(s[0], x0)) / w * 100, hh = (Math.min(s[3], y0 + h) - Math.max(s[1], y0)) / h * 100;
    var label = s[4].charAt(0) === "@" ? t(UI.dlgLabel) : (I[s[4]] ? I[s[4]][1] : s[4]);
    return '<button type="button" class="hot" data-a="' + esc(s[4]) + '" aria-label="' + esc(label) + '" ' +
           'style="left:' + x.toFixed(2) + '%;top:' + y.toFixed(2) + '%;width:' + ww.toFixed(2) + '%;height:' + hh.toFixed(2) + '%"></button>';
  }
  // Text overlays: the Dutch on the teacher's poster (meaning pill, sentence translation) is covered by the
  // site language in the poster's own colours. Dutch shows the original picture untouched.
  function ovHtml(o, x0, y0, w, h){
    // o.fix = the Dutch on the poster has a mistake: cover it in Dutch too (with the corrected text)
    if(!o || (window.HH && HH.lang === "nl" && !o.fix)) return "";
    var it = I[o.id]; if(!it) return "";
    var b = o.box;
    return '<div class="ov k-' + esc(o.kind) + '" style="left:' + ((b[0] - x0) / w * 100).toFixed(2) + '%;top:' + ((b[1] - y0) / h * 100).toFixed(2) +
           '%;width:' + ((b[2] - b[0]) / w * 100).toFixed(2) + '%;height:' + ((b[3] - b[1]) / h * 100).toFixed(2) + '%;background:' + esc(o.bg) +
           ';color:' + esc(o.fg) + (o.rot ? ';transform:rotate(' + (+o.rot) + 'deg)' : '') + '"><span>' + esc(t(it[3])) + '</span></div>';
  }
  function fitOverlays(scope){
    var els = (scope || document).querySelectorAll(".ov");
    for(var i=0;i<els.length;i++){
      var el = els[i], sp = el.firstChild, H = el.clientHeight, W = el.clientWidth;
      if(!sp || !H || !W) continue;
      var block = /k-block/.test(el.className);
      // block = two or three short lines (a speech bubble, a description): wraps, shrinks until it fits
      var fs = H * (block ? 0.42 : /k-pill/.test(el.className) ? 0.5 : 0.78);
      sp.style.fontSize = fs + "px";
      var n = 0;
      while((sp.scrollWidth > W - 2 || (block && sp.scrollHeight > H)) && fs > 4 && n++ < 90){ fs -= 0.5; sp.style.fontSize = fs + "px"; }
    }
  }
  function wholePoster(poster){
    var h = '<div class="poster" style="aspect-ratio:' + poster.w + '/' + poster.h + '">' +
            '<img src="' + esc(poster.src) + '" alt="' + esc(poster.title) + '" width="' + poster.w + '" height="' + poster.h + '" decoding="async" loading="lazy">';
    (poster.cards || []).forEach(function(c){ (c.over || []).forEach(function(o){ h += ovHtml(o, 0, 0, poster.w, poster.h); }); });
    (poster.hotspots || []).forEach(function(s){ h += hot(s, 0, 0, poster.w, poster.h); });
    return h + '</div>';
  }
  function chip(id){
    if(id.charAt(0) === "@") return '<button type="button" class="chip dlg" data-a="' + esc(id) + '">' + esc(t(UI.dialogue)) + '</button>';
    var it = I[id]; if(!it) return "";
    return '<button type="button" class="chip k-' + esc(it[0]) + '" data-a="' + esc(id) + '">' +
           '<span class="cz">' + esc(it[1]) + '</span>' +
           '<span class="cp">' + pyHtml(it[2]) + '</span>' +
           '<span class="ct">' + esc(t(it[3])) + '</span>' +
           '<span class="cplay" aria-hidden="true">▶</span></button>';
  }
  function glyphs(s){ return String(s || "").replace(/[\uFE0F\u200D]/g, "").replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, "_").length; }
  // pictures as SVG files (no emoji font needed — school computers have none); emoji text only as a fallback
  function picsHtml(c){
    if(!c.icons || !c.icons.length) return esc(c.emoji || "");
    return c.icons.map(function(src){ return '<img src="' + esc(src) + '" alt="" decoding="async" loading="lazy">'; }).join("");
  }
  function wordBtn(id){
    var it = I[id]; if(!it) return "";
    return '<button type="button" class="zc-w" data-a="' + esc(id) + '"><span class="cz" lang="zh-Hans">' + esc(it[1]) + '</span>' +
           '<span class="cp">' + pyHtml(it[2]) + '</span><span class="ct">' + esc(t(it[3])) + '</span>' +
           '<span class="cplay" aria-hidden="true">▶</span></button>';
  }
  function zcard(c, poster){
    var it = I[c.hero] || ["", "", "", ""], cid = charId(c), pic = c.pic, lab = t(UI.write) + " " + it[1], u = "/write/?z=" + encodeURIComponent(it[1]);
    try { if(window.HH && HH.url) u = HH.url(u); } catch(e){}
    var cls = "pcard zcard" + (pic && pic.w / pic.h > 1.5 ? " zc-wide" : "");
    var art = pic
      ? '<img src="' + esc(pic.src) + '" alt="" width="' + pic.w + '" height="' + pic.h + '" decoding="async" loading="lazy" style="max-width:' + pic.w + 'px">'
      : '<span class="pemo" data-n="' + (c.icons ? c.icons.length : glyphs(c.emoji)) + '">' + picsHtml(c) + '</span>';
    var words = (c.words || []).map(wordBtn).join("");
    return '<article class="' + cls + '"' + (poster.toc && cid ? ' id="' + esc(poster.id + "-" + cid) + '"' : '') + ' style="--tint:' + esc(c.tint) + '">' +
      '<div class="zc-head"><button type="button" class="zc-hero" data-a="' + esc(c.hero) + '" aria-label="' + esc(it[1]) + '">' +
        '<span class="zc-pic">' + art + '</span>' +
        '<span class="zc-txt"><span class="zc-z t' + toneOf(it[2]) + '" lang="zh-Hans">' + esc(it[1]) + '</span><span class="zc-py">' + pyHtml(it[2]) + '</span><span class="zc-m">' + esc(t(it[3])) + '</span></span>' +
      '</button><a class="zpen zc-pen" href="' + esc(u) + '" aria-label="' + esc(lab) + '" title="' + esc(lab) + '"><img src="/img/e/writing-hand.svg" alt="" width="18" height="18" decoding="async"></a></div>' +
      (words ? '<div class="zc-sec"><span class="zc-tag" lang="zh-Hans">组词</span><div class="zc-words" data-n="' + c.words.length + '">' + words + '</div></div>' : '') +
      '<div class="zc-sec"><span class="zc-tag" lang="zh-Hans">例句</span>' + chip(c.sent) + '</div></article>';
  }
  function card(c, poster){
    if(c.sent) return zcard(c, poster);
    // a heading across the cards, in the page's own type
    if(c.head) return '<h3 class="phead"><span class="cjk" lang="zh-Hans">' + esc(c.head) + '</span><span class="sn">' + esc(t((I[c.tr] || [])[3])) + '</span></h3>';
    var h, cls = "pcard", style = c.tint ? ' style="--tint:' + esc(c.tint) + '"' : '';
    if(c.plain){ h = ""; cls += " plain"; }
    else if(c.crop){
      var x0 = c.crop[0], y0 = c.crop[1], w = c.crop[2] - x0, hh = c.crop[3] - y0;
      if(hh / w > 1.15) cls += " tall"; else if(w / hh > 1.9) cls += " wide";
      h = '<div class="pimg" style="aspect-ratio:' + w + '/' + hh + '">' +
          // eager on purpose: every card shows a crop of the SAME poster file (one download either way), and Safari
          // never loads lazy images that are absolutely positioned far outside their clipping box (blank cards, Oct 2026)
          '<img src="' + esc(poster.src) + '" alt="" decoding="async" style="width:' + (poster.w / w * 100).toFixed(3) +
          '%;left:' + (-x0 / w * 100).toFixed(3) + '%;top:' + (-y0 / hh * 100).toFixed(3) + '%">';
      (c.over || []).forEach(function(o){ h += ovHtml(o, x0, y0, w, hh); });
      (poster.hotspots || []).forEach(function(s){
        var cx = (s[0] + s[2]) / 2, cy = (s[1] + s[3]) / 2;
        if(cx > x0 && cx < x0 + w && cy > y0 && cy < y0 + hh) h += hot(s, x0, y0, w, hh);
      });
      h += '</div>';
    } else {
      cls += " emo";
      var it = I[c.hero] || ["", "", "", ""];
      h = '<button type="button" class="phero" data-a="' + esc(c.hero) + '" aria-label="' + esc(it[1]) + '">' +
          '<span class="pz">' + esc(it[1]) + '</span>' +
          '<span class="ppy">' + pyHtml(it[2]) + '</span>' +
          '<span class="pmean">' + esc(t(it[3])) + '</span>' +
          '<span class="pemo" data-n="' + (c.icons ? c.icons.length : glyphs(c.emoji)) + '">' + picsHtml(c) + '</span></button>';
    }
    var chips = (c.ids || []).filter(function(id){ return id !== c.hero; }).map(chip).join("");
    var cid = charId(c), anchor = poster.toc && cid ? ' id="' + esc(poster.id + "-" + cid) + '"' : '';
    return '<article class="' + cls + '"' + anchor + style + '>' + h + '<div class="chips">' + chips + '</div></article>';
  }

  // the card's own character (c-… item): the hero of an emoji card, else the first c- chip
  function charId(c){
    if(c.hero) return c.hero;
    var ids = c.ids || [];
    for(var i=0;i<ids.length;i++) if(/^c-/.test(ids[i])) return ids[i];
    return "";
  }
  function plural(n, one, few, many){ var a = n % 10, b = n % 100; return n === 1 ? one : (a >= 2 && a <= 4 && (b < 12 || b > 14)) ? few : many; }
  // one character: its tile (a link to its card) and the pen, which opens it on /write/
  function zHtml(pid, id, it){
    var lab = t(UI.write) + " " + it[1], u = "/write/?z=" + encodeURIComponent(it[1]);
    try { if(window.HH && HH.url) u = HH.url(u); } catch(e){}
    return '<span class="zt"><a class="ztile t' + toneOf(it[2]) + '" href="#' + esc(pid + "-" + id) + '" title="' + esc(it[2] + " · " + t(it[3])) + '">' + esc(it[1]) + '</a>' +
           '<a class="zpen" href="' + esc(u) + '" aria-label="' + esc(lab) + '" title="' + esc(lab) + '"><img src="/img/e/writing-hand.svg" alt="" width="16" height="16" decoding="async"></a></span>';
  }
  // table of contents: one tile per character, a link to its card (instead of a long string of characters as the heading)
  function tocHtml(poster){
    var h = "", n = 0;
    (poster.cards || []).forEach(function(c){
      var id = charId(c), it = I[id]; if(!it) return;
      n++;
      h += zHtml(poster.id, id, it);
    });
    var head = {en: n + (n === 1 ? " character" : " characters"), nl: n + (n === 1 ? " karakter" : " karakters"),
                pl: n + " " + plural(n, "znak", "znaki", "znaków"), ru: n + " " + plural(n, "иероглиф", "иероглифа", "иероглифов")};
    return '<h2 class="ztitle">' + esc(t(head)) + '</h2><nav class="ztoc" aria-label="' + esc(t(head)) + '">' + h + '</nav>';
  }

  function render(poster){
    var sec = document.createElement("section");
    sec.className = "poster-block" + (poster.homework ? " homework" : "") + (poster.cards ? " carded" : "");
    sec.id = poster.id;
    var h = (poster.homework ? '<div class="hw-badge">作业 · ' + esc(t(UI.homework)) + '</div>' : '') +
            (poster.when ? '<div class="when">' + esc(t(poster.when)) + '</div>' : '') +
            (poster.toc ? tocHtml(poster) : poster.notitle ? '' : '<h2>' + esc(poster.title) + '</h2>') + (poster.sub ? '<p class="lede">' + esc(t(poster.sub)) + '</p>' : '');
    if(poster.cards){
      h += '<div class="pcards' + (poster.cards[0] && poster.cards[0].sent ? ' zcards' : '') + '">';
      poster.cards.forEach(function(c){ try { h += card(c, poster); } catch(e){} });
      h += '</div>';
      if(poster.src) h += '<details class="whole"><summary>' + esc(t(UI.whole)) + '</summary>' + wholePoster(poster) + '</details>';
      // the characters this lesson teaches (a group of #znaki): their tiles under the lesson, each with the pen
      if(poster.chars){
        var g = null;
        (P.posters || []).forEach(function(x){ if(x.id === poster.chars) g = x; });
        if(g){
          h += '<h3 class="phead zlesson"><span class="sn">' + esc(t(UI.newChars)) + '</span></h3><nav class="ztoc" aria-label="' + esc(t(UI.newChars)) + '">';
          (g.cards || []).forEach(function(c){ var id = charId(c), it = I[id]; if(it) h += zHtml(g.id, id, it); });
          h += '</nav>';
        }
      }
    } else {
      h += wholePoster(poster) + '<div class="readalong">';
      (poster.list || []).forEach(function(group){
        h += '<div class="group"><h3>' + esc(group[0]) + (group[1] ? ' · ' + esc(t(group[1])) : '') + '</h3>';
        group[2].forEach(function(id){
          if(id.charAt(0) === "@"){
            h += '<button type="button" class="say whole" data-a="' + esc(id) + '">' + esc(t(UI.dialogue)) + '</button>';
            return;
          }
          var it = I[id]; if(!it) return;
          h += '<div class="line"><span class="zh">' + esc(it[1]) + '</span>' +
               '<button type="button" class="say" data-a="' + esc(id) + '">▶</button>' +
               '<span class="tr"><span class="py">' + pyHtml(it[2]) + '</span>' + esc(t(it[3])) + '</span></div>';
        });
        h += '</div>';
      });
      h += '</div>';
    }
    sec.innerHTML = h;
    var bs = sec.querySelectorAll("[data-a]");
    for(var i=0;i<bs.length;i++) bs[i].addEventListener("click", function(){ playIds([this.getAttribute("data-a")], poster); });
    return sec;
  }

  var root = $("posters"), roots = [root, $("zposters")].filter(Boolean);
  function rootOf(p){ return p.section === "znaki" ? $("zposters") : root; }
  function renderAll(){
    if(!roots.length) return;
    stopAll();
    var open = {};
    roots.forEach(function(r){
      var ds = r.querySelectorAll("details.whole");
      for(var i=0;i<ds.length;i++) if(ds[i].open) open[ds[i].parentNode.id] = true;   // keep "whole poster" open across a language switch
      r.innerHTML = "";
    });
    var lastTheme = null;
    (P.posters || []).forEach(function(p){
      var root = rootOf(p);
      if(!root) return;
      try {
        // review page (/teacher-liu/): posters are grouped by the class theme they belong to — its name and date are the section heading
        if(p.theme && p.theme.id !== lastTheme){
          lastTheme = p.theme.id;
          var th = document.createElement("h2");
          th.className = "sech";
          th.innerHTML = '<span class="cjk" lang="zh-Hans">' + esc(p.theme.zh) + '</span><span class="sn">' + esc(t(p.theme.name)) + '</span><small>' + esc(t(p.theme.when)) + '</small>';
          root.appendChild(th);
        }
      } catch(e){}
      try { var s = root.appendChild(render(p)); if(open[p.id]){ var d = s.querySelector("details.whole"); if(d) d.open = true; } } catch(e){}
    });
  }
  renderAll();
  function fitSoon(){ setTimeout(function(){ try { roots.forEach(function(r){ fitOverlays(r); }); } catch(e){} }, 30); }
  fitSoon();
  try {
    var rt = null;
    window.addEventListener("resize", function(){ clearTimeout(rt); rt = setTimeout(fitSoon, 120); });
    window.addEventListener("load", fitSoon);
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(fitSoon);
    roots.forEach(function(r){
      r.addEventListener("toggle", fitSoon, true);
      var imgs = r.getElementsByTagName("img");
      for(var k=0;k<imgs.length;k++) imgs[k].addEventListener("load", fitSoon);
    });
  } catch(e){}
  // Deep link (teacher-liu/#p2): posters are drawn by script, so scroll once they exist.
  function jump(){
    var id = (location.hash || "").slice(1), el = id && document.getElementById(id);
    if(el && el.scrollIntoView){ try { el.scrollIntoView({behavior:"smooth", block:"start"}); } catch(e){ el.scrollIntoView(); } }
    if(el && el.classList && /\bpcard\b/.test(el.className)){   // a character tile: briefly light up the card it lands on
      el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
      setTimeout(function(){ el.classList.remove("flash"); }, 1700);
    }
  }
  // the same tile twice: no hashchange, so jump by hand
  roots.forEach(function(r){ r.addEventListener("click", function(e){
    var a = e.target && e.target.closest ? e.target.closest("a.ztile") : null;
    if(a && a.getAttribute("href") === location.hash){ e.preventDefault(); jump(); }
  }); });
  setTimeout(jump, 80);
  try { window.addEventListener("hashchange", jump); } catch(e){}

  var show = $("showtaps");
  if(show) show.addEventListener("click", function(){
    var on = !/\bshow-taps\b/.test(document.body.className);
    if(on) document.body.classList.add("show-taps"); else document.body.classList.remove("show-taps");
    this.setAttribute("aria-pressed", String(on));
  });
  function labelNote(){
    var all = P.audio; (P.posters || []).forEach(function(p){ if(p.audio === false) all = false; });
    if(!all){ var n = $("audionote"); if(n) n.textContent = t(UI.soon); }
  }
  labelNote();
  if(window.HH) HH.on(function(){ renderAll(); labelNote(); fitSoon(); });
  window.HHpy = pyHtml;   // shared with pages that colour pinyin outside the cards
})();
