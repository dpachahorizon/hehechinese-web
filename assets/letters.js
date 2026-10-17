/* 写字母 · Write the letters (book lessons of 《汉语拼音》 and the /pinyin/ cards). ES5, every risky call in try/catch.
   Markup:  <section class="letw" data-letters="a o e" data-audio="/pinyin/audio/" data-keys="a o e"></section>
            (data-keys: the clip of each letter = data-audio + "say-" + key + ".m4a"; optional)
   The letter is drawn as a pale model on four lines (四线格, as in the book: the small letters in the middle band, the parts that go
   up — b d f h k l — in the upper band, the parts that go down — g j p q y — in the lower one), in the site's pinyin type
   (Andika: one-storey a and g, like the book). The child traces it with a finger or the mouse. There is no animation of the order
   of the strokes (no open, checked source for the stroke order of pinyin letters) and no marking: only "about 80 % covered" and
   up to three stars. Rybbit: write_letter {page, letter, covered}. */
(function(){
  "use strict";
  var boxes = document.querySelectorAll("[data-letters]");
  if(!boxes.length) return;
  function t(v){ try { return window.HH ? HH.t(v) : v.en; } catch(e){ return v.en; } }
  function track(p){ try { if(window.HH && HH.track) HH.track("write_letter", p); } catch(e){} }
  var UI = {
    tip:   {en:"Trace the grey letter with your finger.", nl:"Trek de grijze letter over met je vinger.", pl:"Obrysuj palcem szarą literę.", ru:"Обведи пальцем серую букву."},
    again: {en:"↺ Again", nl:"↺ Nog een keer", pl:"↺ Jeszcze raz", ru:"↺ Ещё раз"},
    hear:  {en:"🔊 Hear it", nl:"🔊 Luister", pl:"🔊 Posłuchaj", ru:"🔊 Послушать"},
    cov:   {en:"Covered: about ", nl:"Bedekt: ongeveer ", pl:"Zakryte: ok. ", ru:"Закрыто: примерно "},
    pick:  {en:"Letter", nl:"Letter", pl:"Litera", ru:"Буква"}
  };
  var css = ".letw .lw-pick{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px}" +
    ".letw .lw-pick button{font-family:var(--py,Andika,sans-serif);font-weight:700;font-size:1.3rem;min-width:3rem;padding:4px 14px;border-radius:14px;" +
    "border:2px solid var(--line,#CFDEEA);background:var(--paper,#fff);color:var(--ink,#16324F);cursor:pointer}" +
    ".letw .lw-pick button[aria-pressed=true]{border-color:var(--bk,#3F8A3A);box-shadow:0 0 0 3px rgba(63,138,58,.18)}" +
    ".letw .lw-pad{position:relative;background:var(--paper,#fff);border:2px solid var(--line,#CFDEEA);border-radius:18px;overflow:hidden;touch-action:none;max-width:560px}" +
    ".letw canvas{display:block;width:100%;height:auto;touch-action:none;cursor:crosshair}" +
    ".letw .lw-bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:10px}" +
    ".letw .lw-bar button{font:inherit;font-weight:700;border-radius:999px;border:2px solid var(--line,#CFDEEA);background:var(--paper,#fff);color:var(--ink,#16324F);padding:6px 14px;cursor:pointer}" +
    ".letw .lw-msg{font-weight:700;color:var(--ink-soft,#5A748C)}.letw .lw-msg b{color:#F2B32E;letter-spacing:.1em}" +
    ".letw .lw-tip{margin:0 0 8px;color:var(--ink-soft,#5A748C);font-size:.92rem}";
  try { var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st); } catch(e){}

  function setup(box){
    var letters = (box.getAttribute("data-letters") || "").split(/\s+/).filter(Boolean);
    var keys = (box.getAttribute("data-keys") || "").split(/\s+/).filter(Boolean);
    var abase = box.getAttribute("data-audio") || "";
    if(!letters.length || box.getAttribute("data-lw")) return;   // the script may run again after a card swap (pinyin.js): set each box up once
    box.setAttribute("data-lw", "1");
    var tip = box.getAttribute("data-tip") !== "0";        // a book lesson says it in the note under its heading already
    box.innerHTML = (tip ? '<p class="lw-tip"></p>' : '') + (letters.length > 1 ? '<div class="lw-pick" role="group"></div>' : '') +
      '<div class="lw-pad"><canvas width="1120" height="560"></canvas></div>' +
      '<div class="lw-bar"><button type="button" class="lw-again"></button>' + (keys.some(function(k){ return k !== "-"; }) ? '<button type="button" class="lw-hear"></button>' : '') +
      '<span class="lw-msg" aria-live="polite"></span></div>';
    var cv = box.querySelector("canvas"), cx = cv.getContext && cv.getContext("2d"), W = cv.width, H = cv.height;
    if(!cx){ box.hidden = true; return; }               // no canvas: no module (the rest of the page does not need it)
    var pick = box.querySelector(".lw-pick"), msg = box.querySelector(".lw-msg");
    var cur = 0, ink = [], stroke = null, model = null, sent = false, audio = null;
    // four lines: three bands of equal height, the middle one for the small letters
    var top = H * 0.12, band = H * 0.25, L1 = top, L2 = top + band, L3 = top + 2 * band, L4 = top + 3 * band, PEN = band * 0.2;
    function labels(){
      var tp = box.querySelector(".lw-tip"); if(tp) tp.textContent = t(UI.tip);
      box.querySelector(".lw-again").textContent = t(UI.again);
      var hb = box.querySelector(".lw-hear"); if(hb) hb.textContent = t(UI.hear);
      if(pick) pick.setAttribute("aria-label", t(UI.pick));
    }
    function font(px){ return "400 " + px + "px Andika, 'Baloo 2', sans-serif"; }
    function layout(s){
      // the font size that makes an x as tall as the middle band; a long syllable (iong, zhuang) is made narrower to fit
      cx.font = font(100);
      var m = cx.measureText("x"), xh = (m.actualBoundingBoxAscent || 52) / 100;
      var px = band / xh;
      cx.font = font(px);
      var w = cx.measureText(s).width;
      if(w > W * 0.9){ px = px * W * 0.9 / w; cx.font = font(px); w = cx.measureText(s).width; }
      return {px: px, x: (W - w) / 2, y: L3};
    }
    function drawLines(){
      cx.clearRect(0, 0, W, H);
      cx.fillStyle = "#fff"; cx.fillRect(0, 0, W, H);
      [[L1, "#9FC3DF", 3], [L2, "#C9DCEB", 2], [L3, "#E27D6A", 3], [L4, "#9FC3DF", 3]].forEach(function(l){
        cx.strokeStyle = l[1]; cx.lineWidth = l[2]; cx.beginPath(); cx.moveTo(24, l[0]); cx.lineTo(W - 24, l[0]); cx.stroke();
      });
    }
    function drawModel(){
      var s = letters[cur], g = layout(s);
      cx.fillStyle = "#CBD6E1"; cx.font = font(g.px); cx.textBaseline = "alphabetic"; cx.fillText(s, g.x, g.y);
      // the model as a mask at a quarter of the size, to say how much of it is covered
      var mw = W / 4, mh = H / 4, mc = document.createElement("canvas"); mc.width = mw; mc.height = mh;
      var mx = mc.getContext("2d"); mx.font = font(g.px / 4); mx.textBaseline = "alphabetic"; mx.fillStyle = "#000"; mx.fillText(s, g.x / 4, g.y / 4);
      var d = mx.getImageData(0, 0, mw, mh).data, pts = [];
      for(var i = 0; i < mw * mh; i++) if(d[i * 4 + 3] > 120) pts.push(i);
      model = {w: mw, h: mh, pts: pts};
    }
    function drawInk(){
      cx.strokeStyle = "#2C6FD1"; cx.lineWidth = PEN; cx.lineCap = "round"; cx.lineJoin = "round";
      ink.forEach(function(st){
        cx.beginPath();
        for(var i = 0; i < st.length; i++){ if(i) cx.lineTo(st[i][0], st[i][1]); else cx.moveTo(st[i][0], st[i][1]); }
        if(st.length === 1) cx.lineTo(st[0][0] + 0.1, st[0][1]);
        cx.stroke();
      });
    }
    function redraw(){ drawLines(); drawModel(); drawInk(); }
    function covered(){
      if(!model || !model.pts.length || !ink.length) return 0;
      var c = document.createElement("canvas"); c.width = model.w; c.height = model.h;
      var x = c.getContext("2d"); x.scale(0.25, 0.25); x.strokeStyle = "#000"; x.lineWidth = PEN * 1.15; x.lineCap = "round"; x.lineJoin = "round";
      ink.forEach(function(st){ x.beginPath(); for(var i = 0; i < st.length; i++){ if(i) x.lineTo(st[i][0], st[i][1]); else x.moveTo(st[i][0], st[i][1]); } if(st.length === 1) x.lineTo(st[0][0] + 0.1, st[0][1]); x.stroke(); });
      var d = x.getImageData(0, 0, model.w, model.h).data, n = 0;
      for(var i = 0; i < model.pts.length; i++) if(d[model.pts[i] * 4 + 3] > 60) n++;
      return Math.round(100 * n / model.pts.length / 5) * 5;
    }
    function report(){
      var p = covered();
      if(!ink.length){ msg.innerHTML = ""; return; }
      var s = p >= 80 ? 3 : p >= 55 ? 2 : p >= 30 ? 1 : 0;
      msg.innerHTML = t(UI.cov) + p + "% " + (s ? "<b>" + "★★★".slice(0, s) + "</b>" : "");
      if(!sent && p >= 30){ sent = true; track({page: location.pathname, letter: letters[cur], covered: p}); }
    }
    function at(e){
      var r = cv.getBoundingClientRect(), q = e.touches ? e.touches[0] : e;
      return [(q.clientX - r.left) * W / r.width, (q.clientY - r.top) * H / r.height];
    }
    function down(e){ stroke = [at(e)]; ink.push(stroke); redraw(); if(e.preventDefault) e.preventDefault(); }
    function move(e){ if(!stroke) return; stroke.push(at(e)); redraw(); if(e.preventDefault) e.preventDefault(); }
    function up(){ if(!stroke) return; stroke = null; report(); }
    if(window.PointerEvent){
      cv.addEventListener("pointerdown", function(e){ try { cv.setPointerCapture(e.pointerId); } catch(x){} down(e); });
      cv.addEventListener("pointermove", move); cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    } else {
      cv.addEventListener("touchstart", down, {passive: false}); cv.addEventListener("touchmove", move, {passive: false}); cv.addEventListener("touchend", up);
      cv.addEventListener("mousedown", down); cv.addEventListener("mousemove", move); document.addEventListener("mouseup", up);
    }
    function clear(){ ink = []; sent = false; msg.innerHTML = ""; redraw(); }
    function hear(){
      if(!keys[cur] || keys[cur] === "-") return;
      try { if(audio) audio.pause(); audio = new Audio(abase + "say-" + keys[cur] + ".m4a"); var p = audio.play(); if(p && p.catch) p.catch(function(){}); } catch(e){}
    }
    function select(i){
      cur = i; clear();
      if(pick){ var bs = pick.querySelectorAll("button"); for(var k = 0; k < bs.length; k++) bs[k].setAttribute("aria-pressed", k === i ? "true" : "false"); }
    }
    if(pick) letters.forEach(function(s, i){
      var b = document.createElement("button"); b.type = "button"; b.textContent = s; b.setAttribute("aria-pressed", i === 0 ? "true" : "false");
      b.addEventListener("click", function(){ select(i); hear(); }); pick.appendChild(b);
    });
    box.querySelector(".lw-again").addEventListener("click", clear);
    var hb = box.querySelector(".lw-hear"); if(hb) hb.addEventListener("click", hear);
    labels();
    try { if(window.HH && HH.on) HH.on(function(){ labels(); report(); }); } catch(e){}
    redraw();
    // the pinyin type may arrive after the first drawing: draw the model again when it is there
    try { if(document.fonts && document.fonts.load) document.fonts.load(font(40), letters.join("")).then(function(){ redraw(); }, function(){}); } catch(e){}
  }
  for(var i = 0; i < boxes.length; i++) try { setup(boxes[i]); } catch(e){ if(window.console) console.error(e); }
})();
