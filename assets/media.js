/* Lesson header: the lesson's video on YouTube and its podcast episode (Etap 4, 12 Nov 2026).
   Spec: HeHeChinese/05-serwis-www/projekt/przyciski-lekcji.md. Markup: build-books.py → media_lekcji.py:
     .hmedia[data-pod] = {"parts": [ {lang: {t: title, n: episode number, c: cover, a: Apple link, p: Pocket Casts link}} | null ]}
     .hmyt / .hmpod[data-part] = the buttons of one part (a lesson with one video has part 0 only), #hmp = the one episode panel.
   Needs /assets/podcast.js (hhInapp, hhBanner, hhCopy) loaded BEFORE this file — without it the panel shows the badges anyway.
   Like hhBookPod() of the book page: the panel is a strip at the bottom of the header on a computer and a box under the pills on a
   phone (max-width:760px); Android lists Pocket Casts first, everything else Apple; in an in-app browser the yellow "open in your
   browser" card (#pdin) instead of the badges. Rybbit: lesson_media {page, kind: yt | pod_open | apple | pocketcasts, part}. */
(function(){
  var box = document.querySelector(".hmedia[data-pod]"), p = document.getElementById("hmp");
  if(!box || !p) return;
  var D; try { D = JSON.parse(box.getAttribute("data-pod")); } catch(e){ return; }
  var lang = document.documentElement.lang || "en", hero = box.closest(".ltbox.hero");
  var LINE = {en: ["Chinese in English", "episode"], nl: ["Chinees in het Nederlands", "aflevering"],
              pl: ["Chiński po polsku", "odcinek"], ru: ["Китайский по-русски", "выпуск"]}[lang] || ["Chinese in English", "episode"];
  var A = window.hhInapp ? hhInapp(navigator.userAgent, navigator) : {app: "", os: ""};
  if(A.app && window.hhBanner) hhBanner();          // shows #pdin inside the (still closed) panel; one call, one listener
  var mq = window.matchMedia ? window.matchMedia("(max-width:760px)") : {matches: false};
  var cur = -1, curBtn = null;

  // part in the event: the part number of a lesson in parts (1, 2 …), null for a lesson with one video
  function track(kind, i){ try { if(window.HH && HH.track) HH.track("lesson_media", {page: location.pathname, kind: kind, part: box.classList.contains("parts") ? i + 1 : null}); } catch(e){} }
  function ep(part){ var x = D.parts && D.parts[part]; return x && x[lang]; }

  // a language without this episode keeps only the video (the video is the same in every language)
  var pods = box.querySelectorAll(".hmpod");
  for(var i = 0; i < pods.length; i++) if(!ep(+pods[i].getAttribute("data-part"))){
    var row = pods[i].parentNode; row.removeChild(pods[i]);
    if(!row.querySelector(".hmb")){ if(row.classList.contains("hmrow")) row.parentNode.removeChild(row); }
    else row.classList.add("one");
  }
  pods = box.querySelectorAll(".hmpod");
  if(!box.querySelector(".hmb")){                      // nothing left in this language: the header as without media
    var acts = box.closest(".hacts"); box.parentNode.removeChild(box); if(p.parentNode) p.parentNode.removeChild(p);
    if(acts && !acts.querySelector(".hbtns") && acts.parentNode) acts.parentNode.removeChild(acts);
    return;
  }

  function title(el, t){                               // "Dziękuję 谢谢": the Chinese in the Chinese font
    el.textContent = "";
    String(t).split(/([㐀-鿿豈-﫿]+)/).forEach(function(s, k){
      if(!s) return;
      if(k % 2){ var c = document.createElement("span"); c.className = "cjk"; c.lang = "zh-Hans"; c.textContent = s; el.appendChild(c); }
      else el.appendChild(document.createTextNode(s));
    });
  }
  function badge(href, img, alt, kind, part){
    var a = document.createElement("a"); a.className = "badge"; a.href = href; a.rel = "noopener";
    var im = document.createElement("img"); im.src = img; im.alt = alt; im.height = 44; a.appendChild(im);
    a.addEventListener("click", function(){ track(kind, part); });
    return a;
  }
  function fill(part){
    var e = ep(part), pc = p.querySelector(".pc"), apps = p.querySelector(".bkapps");
    if(e.c) pc.src = e.c; else pc.removeAttribute("src");
    title(p.querySelector(".t"), e.t);
    p.querySelector(".m").textContent = LINE[0] + " · " + LINE[1] + (e.n ? " " + e.n : "");
    apps.textContent = "";
    var pcb = badge(e.p, "/img/badges/pocketcasts-medium-dark-listen-white.svg", "Pocket Casts", "pocketcasts", part);
    var apb = e.a ? badge(e.a, "/img/badges/apple-podcasts-" + lang + ".svg", "Apple Podcasts", "apple", part) : null;   // no Apple link = no Apple badge
    if(A.os === "android"){ apps.appendChild(pcb); if(apb) apps.appendChild(apb); }
    else { if(apb) apps.appendChild(apb); apps.appendChild(pcb); }
    apps.hidden = !!A.app;                             // in-app browser: the card instead of the badges (podcast apps do not open there)
  }
  function place(){
    var narrow = mq.matches, open = !p.hidden;
    p.className = "hmp " + (narrow ? "inl" : "strip");
    if(narrow || !hero){
      var after = curBtn ? (curBtn.closest(".hmrow") || curBtn.closest(".hacts") || box) : box;
      after.parentNode.insertBefore(p, after.nextSibling);
      if(hero){ hero.classList.remove("hm-open"); hero.style.removeProperty("--hmh"); }
    } else {
      hero.appendChild(p);
      hero.classList.toggle("hm-open", open);
      if(open) hero.style.setProperty("--hmh", p.offsetHeight + "px"); else hero.style.removeProperty("--hmh");
    }
  }
  function toggle(ev){
    ev.preventDefault();
    var btn = ev.currentTarget, part = +btn.getAttribute("data-part");
    if(!p.hidden && part === cur){ p.hidden = true; btn.setAttribute("aria-expanded", "false"); place(); return; }
    for(var k = 0; k < pods.length; k++) pods[k].setAttribute("aria-expanded", "false");
    fill(part); cur = part; curBtn = btn;
    p.hidden = false; btn.setAttribute("aria-expanded", "true");
    place(); track("pod_open", part);
  }
  for(var j = 0; j < pods.length; j++){
    pods[j].addEventListener("click", toggle);
    pods[j].addEventListener("keydown", function(ev){ if(ev.key === " " || ev.key === "Spacebar") toggle(ev); });
  }
  var yts = box.querySelectorAll(".hmyt");
  for(var y = 0; y < yts.length; y++) yts[y].addEventListener("click", function(){ track("yt", +this.getAttribute("data-part")); });
  if(mq.addEventListener) mq.addEventListener("change", place); else if(mq.addListener) mq.addListener(place);
})();
