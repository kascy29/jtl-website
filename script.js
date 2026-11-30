// JTL — language switch (TR default, EN) + mobile menu.
// Turkish text lives in index.html; English is below. Add a key here
// whenever you add a new data-i18n element.
(function () {
  var EN = {
    "skip": "Skip to content",
    "nav.about": "About",
    "nav.work": "Work",
    "nav.music": "Music",
    "nav.services": "Services",
    "nav.contact": "Contact",
    "hero.eyebrow": "Istanbul · Music collective",
    "hero.lede": "A four-person collective making the music, visuals, film and live side of its projects in-house.",
    "hero.cta1": "Discover Blur.",
    "hero.cta2": "Booking & collaborations",
    "hero.scroll": "Scroll",
    "strip": "New album — Kayra · Blur. — out on all platforms",
    "about.title": "The collective",
    "about.text": "Jack The Lad Creative Studios (JTL) is a four-person music collective based in Istanbul. It makes the music, visuals, film and live side of its projects in-house. “Blur.”, Kayra’s nine-track debut album blending rap, trap and R&B, was released on 9 October 2026 on all platforms under the JTL imprint.",
    "team.kayra.role": "Artist, vocals",
    "team.kayra.bio": "Arranged Blur. and did almost all of its production.",
    "team.cinar.role": "Visuals & film",
    "team.cinar.bio": "Visuals, film and social media growth.",
    "team.yekta.role": "Project lead, art director",
    "team.yekta.bio": "Project management and art direction. Distribution, platform uploads and Spotify.",
    "team.semih.role": "Booking & management",
    "team.semih.bio": "Co-founder.",
    "work.kicker": "Work · Kayra’s debut album",
    "meta.artist": "Artist",
    "meta.date": "Released",
    "meta.dateval": "9 October 2026",
    "meta.length": "Length",
    "meta.lengthval": "9 tracks · 19:33",
    "meta.genre": "Genre",
    "work.listen": "Listen on Spotify",
    "party.title": "Listening party",
    "party.text": "We threw a private listening party for Blur. Venue, DJ and lighting — the whole production came from inside the team.",
    "music.title": "Music",
    "music.text": "Blur. is out now on Spotify, Apple Music and every other platform.",
    "music.artist": "Kayra — Spotify artist profile",
    "music.album": "Blur. — Spotify album page",
    "music.apple": "Blur. — Apple Music album page",
    "services.title": "Services",
    "services.intro": "The work we do on our own projects, we also do for other artists and brands.",
    "s1": "Music production & arrangement",
    "s2": "Visuals & film: artwork, music videos, social content",
    "s3": "Art direction & project management",
    "s4": "Booking & event production",
    "s5": "PR & communications: press kits, promotion",
    "contact.title": "Let’s work together.",
    "contact.text": "For booking, collaborations and services, email us or message us on Instagram.",
    "contact.email": "Email",
    "footer.top": "Back to top ↑"
  };
  var META = {
    tr: { title: "JTL — Jack The Lad Creative Studios", desc: "Jack The Lad Creative Studios (JTL), İstanbul merkezli dört kişilik bir müzik kolektifi.", nav: "Ana menü", menu: "Menü" },
    en: { title: "JTL — Jack The Lad Creative Studios", desc: "Jack The Lad Creative Studios (JTL) is a four-person music collective based in Istanbul.", nav: "Main menu", menu: "Menu" }
  };

  var nodes = Array.prototype.slice.call(document.querySelectorAll("[data-i18n]"));
  nodes.forEach(function (el) { el.setAttribute("data-tr", el.innerHTML); });

  // Alt texts and aria-labels: Turkish is in the markup, English in
  // data-en-alt / data-en-label on the same element.
  var attrNodes = [];
  [["data-en-alt", "alt"], ["data-en-label", "aria-label"]].forEach(function (pair) {
    document.querySelectorAll("[" + pair[0] + "]").forEach(function (el) {
      attrNodes.push({ el: el, attr: pair[1], tr: el.getAttribute(pair[1]), en: el.getAttribute(pair[0]) });
    });
  });

  function setLang(lang) {
    if (lang !== "en") lang = "tr";
    attrNodes.forEach(function (n) { n.el.setAttribute(n.attr, lang === "en" ? n.en : n.tr); });
    nodes.forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      if (lang === "en" && EN[key] != null) el.textContent = EN[key];
      else el.innerHTML = el.getAttribute("data-tr");
    });
    document.documentElement.lang = lang;
    document.title = META[lang].title;
    var d = document.querySelector('meta[name="description"]');
    if (d) d.setAttribute("content", META[lang].desc);
    document.getElementById("nav-links").setAttribute("aria-label", META[lang].nav);
    document.querySelector(".menu-btn").setAttribute("aria-label", META[lang].menu);
    document.querySelectorAll(".lang button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === lang));
    });
    try { localStorage.setItem("jtl-lang", lang); } catch (e) {}
  }

  document.querySelectorAll(".lang button").forEach(function (b) {
    b.addEventListener("click", function () { setLang(b.getAttribute("data-lang")); });
  });

  var initial = null;
  var q = new URLSearchParams(location.search).get("lang");
  if (q === "en" || q === "tr") initial = q;
  if (!initial) { try { initial = localStorage.getItem("jtl-lang"); } catch (e) {} }
  if (initial === "en") setLang("en");

  // Mobile menu
  var btn = document.querySelector(".menu-btn");
  var links = document.getElementById("nav-links");
  function close() { links.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); }
  btn.addEventListener("click", function () {
    var open = links.classList.toggle("open");
    btn.setAttribute("aria-expanded", String(open));
  });
  links.addEventListener("click", function (e) { if (e.target.tagName === "A") close(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });

  // Party clips: muted loop. Nothing is downloaded until a clip is about to
  // scroll into view (preload="none" in the markup); paused while off screen.
  var vids = document.querySelectorAll(".g-video video");
  function start(v) {
    v.muted = true;
    var p = v.play();
    // Only show controls if the browser truly blocks autoplay (not when we pause it off screen)
    if (p && p.catch) p.catch(function (e) { if (e && e.name === "NotAllowedError") v.controls = true; });
  }
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) start(en.target);
        else en.target.pause();
      });
    }, { rootMargin: "300px 0px" });
    vids.forEach(function (v) { io.observe(v); });
  } else {
    vids.forEach(start);
  }

  // Lightbox
  var lb = document.getElementById("lightbox");
  if (lb && typeof lb.showModal === "function") {
    var lbImg = lb.querySelector("img");
    document.querySelectorAll("button.g-item").forEach(function (b) {
      b.addEventListener("click", function () {
        lbImg.src = b.getAttribute("data-full");
        lbImg.alt = b.querySelector("img").alt;
        lb.showModal();
      });
    });
    lb.querySelector(".lb-close").addEventListener("click", function () { lb.close(); });
    lb.addEventListener("click", function (e) { if (e.target === lb) lb.close(); });
  }

  // Hero background video: autoplays on every visit; visitors can pause it.
  (function () {
    var v = document.querySelector(".hero-video");
    if (!v) return;
    var btn = document.querySelector(".hero-toggle");
    function label(paused) {
      if (!btn) return;
      var en = document.documentElement.lang === "en";
      btn.setAttribute("aria-pressed", paused ? "true" : "false");
      btn.setAttribute("aria-label", paused ? (en ? "Play background video" : "Arka plan videosunu oynat")
                                            : (en ? "Pause background video" : "Arka plan videosunu durdur"));
    }
    if (btn) btn.addEventListener("click", function () {
      if (v.paused) { var q = v.play(); if (q && q.catch) q.catch(function () {}); } else { v.pause(); }
    });
    v.addEventListener("play", function () { label(false); });
    v.addEventListener("pause", function () { label(true); });
    // Always play (owner's choice); the button lets visitors pause it.
    var p = v.play(); if (p && p.catch) p.catch(function () { label(true); });
  })();

  // Contact background video: only plays while the section is on screen.
  (function () {
    var cv = document.querySelector(".contact-video");
    if (!cv || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { var q = cv.play(); if (q && q.catch) q.catch(function () {}); } else { cv.pause(); }
      });
    }, { threshold: 0.15 }).observe(cv);
  })();

  // Blur. reveal: blocks come into focus as they scroll in.
  (function () {
    if (!("IntersectionObserver" in window)) return;
    var sel = ".section-head, .about-text, .team-photo, .member, .blur-head, .blur-cover, .tracks, .party-text, .party-feature, .g-item, .embed, .music-side, .services-intro, .services li, .contact-title, .contact-text, .ig";
    var els = document.querySelectorAll(sel);
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    els.forEach(function (el, i) {
      el.classList.add("reveal");
      el.style.transitionDelay = (i % 4) * 70 + "ms";
      io.observe(el);
    });
  })();
})();
