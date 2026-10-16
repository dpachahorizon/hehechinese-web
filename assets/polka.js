/* polka.js — the shelf of books and the lesson tiles of 我的课本 (Dave, 16 Oct 2026; mockup in
   HeHeChinese/05-serwis-www/makiety/2026-10-16-polka/). ES5, every entry point in try/catch.

   Data: window.HH_BOOKS (books/shelf.js, written by build-books.py: covers as markup, level "pre"/"school", lessons with "pic" =
   the 480 px chapter picture). State on this device only: localStorage hh-books, shared with assets/book.js and the home page:
     {<book id>: {l: last lesson, seen: [lessons opened here], t: time, off: 1 = taken off by the parent, add: 1 = added by hand}}
   A book is "added" (the child's book) when it has an entry without "off".
   - Opening a LESSON of a book adds it (book.js), from wherever the lesson was opened. The book page alone does not.
   - "+ Add" / "✓ Added" under every cover on the shelf adds or removes it by hand; a toast offers Undo.
   - The lesson tiles on the home page have no add/remove button (a child taps around on the phone).

   HH_POLKA.shelf(el, {size: "l" | "s", from: "books" | "home", onChange: fn})  — draws the shelf into el
   HH_POLKA.tiles(el)                                                          — draws 我的课本 into el
   HH_POLKA.mine()                                                             — the added books, the last used first
   Rybbit: book_add / book_remove {book, from}, book_undo, book_continue / book_next (tiles, from: "home"). */
(function(){
  var BOOKS = window.HH_BOOKS || [];
  function T(v){ try { return window.HH && HH.t ? HH.t(v) : v.en; } catch(e){ return v.en; } }
  function L4(a){ return T({en:a[0], nl:a[1], pl:a[2], ru:a[3]}); }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function track(n, p){ try { if(window.HH && HH.track) HH.track(n, p); } catch(e){} }
  function load(){ try { return JSON.parse(localStorage.getItem("hh-books") || "{}") || {}; } catch(e){ return {}; } }
  function save(o){ try { localStorage.setItem("hh-books", JSON.stringify(o)); } catch(e){} }
  function hasHan(s){ return /[㐀-鿿]/.test(s || ""); }
  function byId(id){ for(var i = 0; i < BOOKS.length; i++) if(BOOKS[i].id === id) return BOOKS[i]; return null; }

  var LEVELS = [
    {k: "pre", zh: "幼儿园", t: {en:"Preschool", nl:"Kleuters", pl:"Przedszkole", ru:"Детский сад"}, a: {en:"ages 4–6", nl:"4–6 jaar", pl:"4–6 lat", ru:"4–6 лет"}},
    {k: "school", zh: "小学", t: {en:"Primary school", nl:"Basisschool", pl:"Szkoła podstawowa", ru:"Начальная школа"}, a: {en:"from 6", nl:"vanaf 6 jaar", pl:"od 6 lat", ru:"с 6 лет"}}
  ];
  var W = {
    add: {en:"Add", nl:"Toevoegen", pl:"Dodaj", ru:"Добавить"},
    added: {en:"Added", nl:"Toegevoegd", pl:"Dodana", ru:"Добавлен"},
    start: {en:"Start", nl:"Begin", pl:"Zacznij", ru:"Начать"},
    next: {en:"Next", nl:"Verder", pl:"Dalej", ru:"Дальше"},
    undo: {en:"Undo", nl:"Ongedaan maken", pl:"Cofnij", ru:"Отменить"},
    addBook: {en:"Add a book", nl:"Boek toevoegen", pl:"Dodaj książkę", ru:"Добавить учебник"}
  };
  function nLessons(n){ return T({en:"Lessons: " + n, nl:"Lessen: " + n, pl:"Lekcji: " + n, ru:"Уроков: " + n}); }
  function msgAdded(name){ return T({en:"Added " + name + " to your books", nl:name + " toegevoegd aan je boeken", pl:"Dodano " + name + " do Twoich książek", ru:name + " добавлен в ваши учебники"}); }
  function msgRemoved(name){ return T({en:"Removed " + name + " from your books", nl:name + " verwijderd uit je boeken", pl:"Usunięto " + name + " z Twoich książek", ru:name + " убран из ваших учебников"}); }
  function shortName(b){ return b.zh + (b.vol ? b.vol : ""); }

  /* ---------- state ---------- */
  function mine(){
    var o = load(), out = [];
    for(var i = 0; i < BOOKS.length; i++){
      var b = BOOKS[i], st = o[b.id];
      if(!st || st.off) continue;
      var les = null;
      for(var j = 0; j < b.lessons.length; j++) if(b.lessons[j].id === st.l){ les = b.lessons[j]; break; }
      out.push({book: b, lesson: les, seen: st.seen && st.seen.slice ? st.seen : (les ? [les.id] : []), t: st.t || 0});
    }
    out.sort(function(a, c){ return c.t - a.t; });
    return out;
  }
  function isOn(id){ var st = load()[id]; return !!(st && !st.off); }
  function setOn(id, on){
    var o = load(), st = o[id] || {};
    if(on){ delete st.off; st.add = 1; st.t = Date.now(); } else st.off = 1;
    o[id] = st; save(o);
  }

  /* ---------- toast with Undo ---------- */
  var toastEl = null, toastTimer = null;
  function toast(html, undo){
    try {
      if(!toastEl){
        toastEl = document.createElement("div"); toastEl.className = "pk-toast"; toastEl.setAttribute("role", "status"); toastEl.setAttribute("aria-live", "polite");
        document.body.appendChild(toastEl);
      }
      toastEl.innerHTML = '<span>' + html + '</span>' + (undo ? '<button type="button">' + esc(T(W.undo)) + '</button>' : '');
      var btn = toastEl.querySelector("button");
      if(btn) btn.onclick = function(){ hide(); try { undo(); } catch(e){} };
      toastEl.className = "pk-toast show";
      if(toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(hide, 5000);
    } catch(e){}
    function hide(){ try { toastEl.className = "pk-toast"; } catch(e){} }
  }

  /* ---------- shelf ---------- */
  function lessonOf(b, id){ for(var j = 0; j < b.lessons.length; j++) if(b.lessons[j].id === id) return b.lessons[j]; return null; }
  function slotHtml(b, size){
    var o = load(), st = o[b.id], on = !!(st && !st.off);
    var h = '<div class="pk-slot' + (on ? ' on' : '') + '" style="--bk:' + esc(b.color) + '">' +
      '<a class="pk-bk" href="/books/' + b.id + '/" aria-label="' + esc(b.name) + '">' + (on ? '<span class="pk-rib" aria-hidden="true"></span>' : '') + b.cover.s + '</a>' +
      '<div class="pk-under">';
    if(size === "l"){
      if(on){
        var les = st.l ? lessonOf(b, st.l) : null, go = les || b.lessons[0];
        var seen = st.seen && st.seen.length ? st.seen.length : (les ? 1 : 0), pct = Math.min(100, Math.round(seen * 100 / (b.lessons.length || 1)));
        h += '<a class="pk-go" href="/books/' + b.id + '/' + go.id + '/" data-pkgo="' + b.id + '"><span>▶ ' + esc(les ? L4(les.label) : T(W.start)) + '</span>' +
             (les ? '<span class="z ' + (hasHan(les.zh) ? 'cjk" lang="zh-Hans' : 'py') + '">' + esc(les.zh) + '</span>' : '') + '</a>' +
             (les ? '<span class="pk-mini" aria-hidden="true"><i style="width:' + pct + '%"></i></span>' : '');
      } else h += '<span class="pk-meta">' + esc(nLessons(b.n || b.lessons.length)) + '</span>';
    }
    h += '<button type="button" class="pk-tg' + (on ? ' on' : '') + '" data-pktg="' + b.id + '" aria-pressed="' + on + '" aria-label="' + esc((on ? T(W.added) : T(W.add)) + ": " + b.name) + '">' +
         (on ? '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.5 7.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
             : '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 2.5v9M2.5 7h9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>') +
         esc(on ? T(W.added) : T(W.add)) + '</button></div></div>';
    return h;
  }
  function shelf(el, opt){
    try {
      if(!el || !BOOKS.length) return;
      opt = opt || {};
      var size = opt.size || "l", hTag = size === "l" ? "h2" : "h3", h = '<div class="pk-lvls">';
      for(var i = 0; i < LEVELS.length; i++){
        var lv = LEVELS[i], list = [];
        for(var j = 0; j < BOOKS.length; j++) if((BOOKS[j].level || "pre") === lv.k) list.push(BOOKS[j]);
        if(!list.length) continue;
        h += '<section class="pk-lvl"><' + hTag + ' class="pk-lh"><span class="cjk" lang="zh-Hans">' + lv.zh + '</span><span>' + esc(T(lv.t)) + '</span><span class="sn">' + esc(T(lv.a)) + '</span></' + hTag + '>' +
             '<div class="pk-shelf">' + list.map(function(b){ return slotHtml(b, size); }).join("") + '</div></section>';
      }
      el.innerHTML = h + '</div>';
      if(size === "s") el.className = (el.className.replace(/\bpk-s\b/g, "") + " pk-s").replace(/^\s+/, "");
      var tg = el.querySelectorAll("[data-pktg]");
      for(var k = 0; k < tg.length; k++) tg[k].addEventListener("click", function(){
        var id = this.getAttribute("data-pktg"), b = byId(id), o = load(), before = o[id] ? JSON.parse(JSON.stringify(o[id])) : null;
        var on = !isOn(id);
        setOn(id, on);
        track(on ? "book_add" : "book_remove", {book: id, from: opt.from || "books"});
        var redraw = function(){ if(opt.onChange) opt.onChange(); else shelf(el, opt); };
        redraw();
        var name = '<span class="cjk" lang="zh-Hans">' + esc(shortName(b)) + '</span>';
        toast(esc(on ? msgAdded("\u0001") : msgRemoved("\u0001")).replace("\u0001", name), function(){
          var o2 = load();
          if(before) o2[id] = before; else delete o2[id];
          save(o2); track("book_undo", {book: id}); redraw();
        });
      });
      var gos = el.querySelectorAll("[data-pkgo]");
      for(var g = 0; g < gos.length; g++) gos[g].addEventListener("click", function(){ track("book_continue", {book: this.getAttribute("data-pkgo"), from: opt.from || "books"}); });
    } catch(e){}
  }

  /* ---------- 我的课本: one tile per added book, the lesson the phone remembers (or the first one: "Start") ---------- */
  function tiles(el){
    try {
      if(!el) return;
      var my = mine(), h = '<div class="pk-tiles">';
      for(var i = 0; i < my.length; i++){
        var m = my[i], b = m.book, les = m.lesson, go = les || b.lessons[0];
        var idx = b.lessons.indexOf(go), next = les && idx >= 0 ? b.lessons[idx + 1] : null;
        var pct = Math.min(100, Math.round((m.seen.length || 0) * 100 / (b.lessons.length || 1)));
        var url = "books/" + b.id + "/", label = les ? L4(go.label) : T(W.start) + (go.unit ? " · " + L4(go.label) : "");
        h += '<div class="pk-tw" style="--bk:' + esc(b.color) + '">' +
             '<span class="pk-stk" aria-hidden="true">' + b.cover.xs + '</span>' +
             '<a class="pk-tile" href="' + url + go.id + '/" data-pkgo="' + b.id + '" data-lesson="' + go.id + '" data-first="' + (les ? "" : "1") + '" aria-label="' + esc(b.name + ", " + label + " " + go.zh) + '">' +
             (go.pic ? '<img class="pk-sc" src="' + esc(go.pic) + '" alt="" width="480" height="480" loading="lazy" decoding="async">' : '') +
             '<span class="pk-tx"><span class="pk-tt"><span class="pk-ln">' + esc(label) + '</span><span class="pk-lz' + (hasHan(go.zh) ? ' cjk" lang="zh-Hans' : ' py') + '">' + esc(go.zh) + '</span></span>' +
             (next ? '' : '<span class="pk-play" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg></span>') + '</span>' +
             (les ? '<span class="pk-prog" aria-hidden="true"><i style="width:' + pct + '%"></i></span>' : '') + '</a>' +
             // type A (17 Oct 2026): one white round button on the tile = the NEXT lesson; the tile itself = the last one opened.
             // The row under the tile (book name + "Next N ›") is gone: the cover sticker already says which book it is.
             (next ? '<a class="pk-nx" href="' + url + next.id + '/" data-pknext="' + b.id + '" data-lesson="' + next.id + '" aria-label="' + esc(T(W.next) + ": " + L4(next.label) + " · " + next.zh) + '">' +
                     '<span>' + esc(next.unit ? L4(next.label) : next.no) + '</span><span aria-hidden="true">›</span></a>' : '') +
             '</div>';
      }
      if(my.length < BOOKS.length)
        h += '<a class="pk-add" href="books/"><span class="pk-plus" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#16324F" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span><b>' + esc(T(W.addBook)) + '</b></a>';
      el.innerHTML = h + '</div>';
      var a = el.querySelectorAll("[data-pkgo]");
      for(var k = 0; k < a.length; k++) a[k].addEventListener("click", function(){ track("book_continue", {book: this.getAttribute("data-pkgo"), lesson: this.getAttribute("data-lesson"), from: "home", first: !!this.getAttribute("data-first")}); });
      var n = el.querySelectorAll("[data-pknext]");
      for(var q = 0; q < n.length; q++) n[q].addEventListener("click", function(){ track("book_next", {book: this.getAttribute("data-pknext"), lesson: this.getAttribute("data-lesson")}); });
    } catch(e){}
  }

  window.HH_POLKA = {shelf: shelf, tiles: tiles, mine: mine, isOn: isOn};

  /* /books/: draw the shelf over the plain links of the page, and the "missing book" line under it */
  try {
    var page = document.getElementById("pkshelf");
    if(page){
      var draw = function(){
        shelf(page, {size: page.getAttribute("data-size") || "l", from: "books"});
        var f = document.getElementById("pkfoot");
        if(!f){ f = document.createElement("p"); f.id = "pkfoot"; f.className = "pk-foot"; page.parentNode.insertBefore(f, page.nextSibling); }
        f.innerHTML = esc(T({en:"Your book is not here?", nl:"Staat je boek er niet bij?", pl:"Nie ma Twojej książki?", ru:"Нет вашего учебника?"})) +
          ' <button type="button" class="linkbtn">' + esc(T({en:"Tell us which one", nl:"Laat weten welk boek", pl:"Napisz, której", ru:"Напишите, какого"})) + '</button> ' +
          esc(T({en:"and we will add it.", nl:"en we voegen het toe.", pl:"— dodamy ją.", ru:"— мы его добавим."}));
        f.querySelector("button").onclick = function(){ try { if(window.HH && HH.feedback) HH.feedback("ksiazka", "books"); } catch(e){} };
      };
      draw();
      if(window.HH && HH.on) HH.on(draw);
    }
  } catch(e){}
})();
