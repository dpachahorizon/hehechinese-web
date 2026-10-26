/* 消息 · News — behaviour of /news/ (gallery) and /news/<post>/ (one post with comments). 18 Oct 2026. ES5, every part in try/catch.
   The text of the pages is static HTML (build-news.py, data-en/-nl/-pl/-ru, switched by lang.js); this file only adds:
   - "New" badges on posts not read yet (localStorage hh-msg-read through HH.msgRead / HH.msgMark), the red count in the bar;
   - old links /news/#msg-<id> (push notifications) → /news/<id>/;
   - on a post: marks it read, swaps the screenshots to the language of the page, tap = big picture, comments.
   Comments: netlify/functions/comments.mjs. A public comment is shown after the admin has read it; a private one only reaches us. */
(function(){
  "use strict";
  var body = document.body, POST = body.getAttribute("data-post") || "";
  function T(v){ return window.HH && HH.t ? HH.t(v) : (v && typeof v === "object" ? v.en : v); }
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function lang(){ return (window.HH && HH.lang) || "en"; }
  function track(n, p){ try { if(window.HH && HH.track) HH.track(n, p); } catch(e){} }
  function readIds(){ try { return (window.HH && HH.msgRead) ? HH.msgRead() : []; } catch(e){ return []; } }
  function cjk(html){ return html.replace(/([㐀-鿿！，。？]+)/g, '<span class="cjk" lang="zh-Hans">$1</span>'); }
  var MONTHS = {en:["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"], nl:["jan","feb","mrt","apr","mei","jun","jul","aug","sep","okt","nov","dec"],
                pl:["sty","lut","mar","kwi","maj","cze","lip","sie","wrz","paź","lis","gru"], ru:["янв","фев","мар","апр","мая","июн","июл","авг","сен","окт","ноя","дек"]};
  function shortDate(iso){
    var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || ""); if(!m) return "";
    return (+m[3]) + " " + (MONTHS[lang()] || MONTHS.en)[m[2] - 1] + " " + m[1];
  }

  // old link to a message → its own page
  try {
    var hm = /^#msg-([a-z0-9-]+)$/.exec(location.hash || "");
    if(hm && !POST){ location.replace((window.HH && HH.url ? HH.url("/news/" + hm[1] + "/") : "/news/" + hm[1] + "/") + location.search); return; }
  } catch(e){}

  // ---------- "New" badges + the count in the bar ----------
  function badges(){
    var r = readIds(), cards = document.querySelectorAll(".ncard[data-id]");
    for(var i = 0; i < cards.length; i++){
      var b = cards[i].querySelector(".nb.new");
      if(b) b.hidden = r.indexOf(cards[i].getAttribute("data-id")) >= 0;
    }
  }
  try {
    if(POST && window.HH && HH.msgMark) HH.msgMark(POST);
    badges();
    fetch("/content.json").then(function(r){ return r.ok ? r.json() : null; }).then(function(d){
      try { if(d && window.HH && HH.newsSet) HH.newsSet(d.messages || []); } catch(e){}
    }).catch(function(){});
  } catch(e){}

  if(!POST){ try { if(window.HH && HH.on) HH.on(badges); } catch(e){} return; }

  // ---------- one post ----------
  function swapImages(){
    var ims = document.querySelectorAll("img[data-lsrc]"), l = lang();
    for(var i = 0; i < ims.length; i++){
      var want = ims[i].getAttribute("data-lsrc").replace("{lang}", l);
      if(ims[i].getAttribute("src") !== want) ims[i].setAttribute("src", want);
    }
  }
  function title(){
    try { var h = document.querySelector(".post h1"); if(h) document.title = h.textContent + " · héhéChinese · 和合中文"; } catch(e){}
  }
  try { swapImages(); title(); if(window.HH && HH.on) HH.on(function(){ swapImages(); title(); badges(); drawComments(); }); } catch(e){}

  function unzoom(){ var z = document.querySelector(".zoom"); if(z && z.parentNode) z.parentNode.removeChild(z); }
  document.addEventListener("keydown", function(e){ if(e.key === "Escape") unzoom(); });
  document.addEventListener("click", function(e){
    var im = e.target && e.target.closest ? e.target.closest(".part img") : null;
    if(!im) return;
    unzoom();
    var z = document.createElement("div"); z.className = "zoom"; z.setAttribute("role", "dialog"); z.setAttribute("aria-label", im.alt || "");
    z.innerHTML = '<img src="' + esc(im.currentSrc || im.src) + '" alt="' + esc(im.alt) + '">';
    z.addEventListener("click", unzoom); document.body.appendChild(z);
    track("news_zoom", {img: (im.getAttribute("src") || "").replace(/^.*\//, "")});
  });

  // ---------- comments ----------
  var C = {
    head: {en:"Comments", nl:"Reacties", pl:"Komentarze", ru:"Комментарии"},
    none: {en:"No comments yet. Be the first.", nl:"Nog geen reacties. Wees de eerste.", pl:"Na razie brak komentarzy. Bądź pierwszy.", ru:"Комментариев пока нет. Будьте первым."},
    text: {en:"Your comment", nl:"Je reactie", pl:"Twój komentarz", ru:"Ваш комментарий"},
    name: {en:"Name (optional, e.g. Emma's mum)", nl:"Naam (niet verplicht, bijv. moeder van Emma)", pl:"Imię (nieobowiązkowe, np. mama Zosi)", ru:"Имя (необязательно, например мама Сони)"},
    mail: {en:"E-mail", nl:"E-mail", pl:"E-mail", ru:"Эл. почта"},
    mailNote: {en:"We never show it. Only so we can answer you.", nl:"We tonen het nooit. Alleen om je te kunnen antwoorden.", pl:"Nigdy go nie pokazujemy. Tylko po to, żeby móc Ci odpowiedzieć.", ru:"Мы её никогда не показываем. Только чтобы ответить вам."},
    pub: {en:"Publish on the site", nl:"Publiceren op de site", pl:"Opublikuj na stronie", ru:"Опубликовать на сайте"},
    priv: {en:"Only for the makers of the site", nl:"Alleen voor de makers van de site", pl:"Tylko dla autorów strony", ru:"Только для авторов сайта"},
    pubNote: {en:"It appears on the site after we have read it.", nl:"Het verschijnt op de site nadat we het gelezen hebben.", pl:"Pojawi się na stronie, gdy go przeczytamy.", ru:"Появится на сайте после того, как мы его прочитаем."},
    privNote: {en:"Nobody else sees it — it reaches us like a message.", nl:"Niemand anders ziet het — het komt bij ons aan als een bericht.", pl:"Nikt inny go nie zobaczy — trafi do nas jak wiadomość.", ru:"Его никто не увидит — оно придёт к нам как сообщение."},
    notify: {en:"E-mail me when someone else comments here", nl:"Mail me als iemand anders hier reageert", pl:"Napisz do mnie, gdy ktoś inny tu skomentuje", ru:"Написать мне, когда здесь появится новый комментарий"},
    send: {en:"Send", nl:"Versturen", pl:"Wyślij", ru:"Отправить"},
    needText: {en:"Write a few words first.", nl:"Schrijf eerst een paar woorden.", pl:"Najpierw napisz kilka słów.", ru:"Сначала напишите пару слов."},
    needMail: {en:"Add your e-mail address.", nl:"Vul je e-mailadres in.", pl:"Podaj adres e-mail.", ru:"Укажите адрес почты."},
    fail: {en:"It did not go through. Try again in a moment.", nl:"Dat lukte niet. Probeer het zo nog eens.", pl:"Nie udało się wysłać. Spróbuj za chwilę.", ru:"Не получилось отправить. Попробуйте чуть позже."},
    thanksPub: {en:"Thank you! Your comment will appear here after we have read it.", nl:"Dank je! Je reactie verschijnt hier nadat we haar gelezen hebben.", pl:"Dziękujemy! Komentarz pojawi się tutaj, gdy go przeczytamy.", ru:"Спасибо! Комментарий появится здесь, когда мы его прочитаем."},
    thanksPriv: {en:"Thank you! Your message has reached us.", nl:"Dank je! Je bericht is bij ons aangekomen.", pl:"Dziękujemy! Wiadomość do nas dotarła.", ru:"Спасибо! Сообщение до нас дошло."},
    anon: {en:"A parent", nl:"Een ouder", pl:"Rodzic", ru:"Родитель"},
    reply: {en:"Reply from the dad", nl:"Antwoord van de vader", pl:"Odpowiedź taty", ru:"Ответ папы"},
    privacy: {en:"Privacy", nl:"Privacy", pl:"Prywatność", ru:"Конфиденциальность"}
  };
  var box = document.getElementById("cmts");
  var LIST = null, F = {vis: "public"}, opened = 0;
  function fld(n){ return box.querySelector('[name="' + n + '"]'); }
  function keep(){
    if(!box.querySelector("form")) return;
    F.text = fld("text").value; F.name = fld("name").value; F.email = fld("email").value;
    var v = box.querySelector('input[name="vis"]:checked'); F.vis = v ? v.value : "public";
    var n = fld("notify"); if(n) F.notify = n.checked;
  }
  function drawComments(){
    if(!box) return;
    var act = document.activeElement, actName = act && box.contains(act) ? act.getAttribute("name") : "", sel = null;
    try { if(actName && act.selectionStart != null) sel = [act.selectionStart, act.selectionEnd]; } catch(e){}
    keep();
    var list = LIST || [], h = '<h2>' + esc(T(C.head)) + (list.length ? '<small>' + list.length + '</small>' : '') + '</h2>';
    if(list.length){
      h += '<ul class="clist">';
      list.forEach(function(c){
        h += '<li><span class="cwho">' + esc(c.name || T(C.anon)) + ' · ' + esc(shortDate(c.date)) + '</span><p class="ctext">' + cjk(esc(c.text)) + '</p>' +
          (c.reply ? '<div class="crep"><span class="cwho">' + esc(T(C.reply)) + '</span><p class="ctext">' + cjk(esc(c.reply)) + '</p></div>' : '') + '</li>';
      });
      h += '</ul>';
    } else if(LIST){
      h += '<p class="cnote" style="margin-bottom:12px">' + esc(T(C.none)) + '</p>';
    }
    if(F.done){
      box.innerHTML = h + '<p class="cdone" role="status">' + esc(T(F.done === "private" ? C.thanksPriv : C.thanksPub)) + '</p>';
      return;
    }
    var vis = F.vis || "public";
    h += '<form class="cform" novalidate>' +
      '<label for="c-t">' + esc(T(C.text)) + '</label><textarea id="c-t" name="text" maxlength="2000">' + esc(F.text || "") + '</textarea>' +
      '<div class="cvis" role="radiogroup">' +
        '<label><input type="radio" name="vis" value="public"' + (vis === "public" ? ' checked' : '') + '>' + esc(T(C.pub)) + '</label>' +
        '<label><input type="radio" name="vis" value="private"' + (vis === "private" ? ' checked' : '') + '>' + esc(T(C.priv)) + '</label></div>' +
      '<p class="cnote">' + esc(T(vis === "private" ? C.privNote : C.pubNote)) + '</p>' +
      '<label for="c-n">' + esc(T(C.name)) + '</label><input type="text" id="c-n" name="name" maxlength="60" autocomplete="name" value="' + esc(F.name || "") + '">' +
      '<label for="c-e">' + esc(T(C.mail)) + '</label><input type="email" id="c-e" name="email" maxlength="254" autocomplete="email" inputmode="email" value="' + esc(F.email || "") + '">' +
      '<p class="cnote">' + esc(T(C.mailNote)) + ' <a href="/privacy/#comments">' + esc(T(C.privacy)) + '</a></p>' +
      (vis === "public" ? '<label class="cnotify"><input type="checkbox" name="notify"' + (F.notify ? ' checked' : '') + '>' + esc(T(C.notify)) + '</label>' : '') +
      '<div class="hp" aria-hidden="true"><input type="text" name="bot-field" tabindex="-1" autocomplete="off"></div>' +
      '<div class="crow"><button type="submit" class="cgo"' + (F.busy ? ' disabled' : '') + '>' + esc(T(C.send)) + '</button><span class="cmsg' + (F.err ? ' bad' : '') + '" role="status">' + esc(F.err ? T(C[F.err]) : "") + '</span></div>' +
      '</form>';
    box.innerHTML = h;
    if(!opened) opened = Date.now();
    if(actName){ var el = fld(actName); if(el){ try { el.focus({preventScroll: true}); if(sel) el.setSelectionRange(sel[0], sel[1]); } catch(e){} } }
  }
  if(box){
    try {
      drawComments();
      fetch("/api/comments?msg=" + encodeURIComponent(POST)).then(function(r){ return r.ok ? r.json() : {comments: []}; })
        .then(function(d){ LIST = (d && d.comments) || []; drawComments(); })
        .catch(function(){ LIST = []; drawComments(); });
    } catch(e){}
    box.addEventListener("change", function(e){
      var t = e.target;
      if(t && t.getAttribute && t.getAttribute("name") === "vis"){ keep(); drawComments(); }
    });
    box.addEventListener("submit", function(e){
      e.preventDefault();
      keep(); F.err = "";
      if((F.text || "").replace(/\s+/g, "").length < 2){ F.err = "needText"; drawComments(); try { fld("text").focus(); } catch(x){} return; }
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((F.email || "").trim())){ F.err = "needMail"; drawComments(); try { fld("email").focus(); } catch(x){} return; }
      var data = {msg: POST, text: F.text, name: F.name, email: F.email.trim(), vis: F.vis, notify: F.vis === "public" && !!F.notify,
                  lang: lang(), ms: Date.now() - opened, "bot-field": fld("bot-field") ? fld("bot-field").value : ""};
      F.busy = true; drawComments();
      function failed(){ F.busy = false; F.err = "fail"; drawComments(); }
      try {
        fetch("/api/comments", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(data)})
          .then(function(r){ return r.json().then(function(d){ return {ok: r.ok, d: d}; }); })
          .then(function(x){
            if(!x.ok || !x.d || !x.d.ok){ if(x.d && x.d.error === "email"){ F.busy = false; F.err = "needMail"; drawComments(); return; } return failed(); }
            F.busy = false; F.done = x.d.status === "private" ? "private" : "public"; F.text = "";
            track("comment_send", {id: POST, vis: F.done});
            drawComments();
          }).catch(failed);
      } catch(x){ failed(); }
    });
  }
})();
