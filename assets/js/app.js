/* Andrea Menu — app logic (vanilla JS, no dependencies) */
(function () {
  "use strict";
  var BAKED = window.MENU, LIVE = window.LIVE;   // BAKED = copy shipped with the site (fallback)
  var M = null;
  var $ = function (id) { return document.getElementById(id); };

  var T = {
    ar: { title: "مطعم وكافيه أندريا", book: "للحجز والاستفسار", addr: "مكة، حي الشوقية", tagline: "مطعم وكافيه · المنيو", featured: "أطباق أندريا المميزة", vat: "جميع الأسعار بالريال السعودي وشاملة ضريبة القيمة المضافة",
          cur: "ر.س", offers: "العروض", special: "عرض خاص", includes: "العرض يشمل", notes: "ملاحظات", off: "خصم", save: "وفّر", was: "بدلًا من", until: "حتى", price: "السعر", items: "صنف", search: "ابحث عن طبق أو مشروب…", none: "لا توجد نتائج", other: "EN", nav: "الأقسام" },
    en: { title: "Andrea Restaurant & Cafe", book: "Reservations", addr: "Makkah, Al Shawqiyah", tagline: "Restaurant & Cafe · Menu", featured: "Andrea Signatures", vat: "All prices are in Saudi Riyal and include VAT",
          cur: "SAR", offers: "Offers", special: "Special offer", includes: "What you get", notes: "Notes", off: "Save", save: "You save", was: "instead of", until: "Until", price: "Price", items: "items", search: "Search dishes or drinks…", none: "No results", other: "ع", nav: "Categories" }
  };

  var lang = "ar";
  try { lang = localStorage.getItem("andrea-lang") || "ar"; } catch (e) {}
  if (lang !== "en") lang = "ar";

  // index: id -> {item, cat}
  var INDEX = {};
  // take a menu as saved by the dashboard and keep only what guests should see
  function useMenu(src) {
    INDEX = {};
    M = { featured: [], offers: [], categories: [] };
    src.categories.forEach(function (c) {
      var cat = { id: c.id, ar: c.ar, en: c.en, groups: [] };
      c.groups.forEach(function (g) {
        var items = g.items.filter(function (it) { return !it.off; });
        if (!items.length) return;
        cat.groups.push({ ar: g.ar, en: g.en, items: items });
        items.forEach(function (it) { INDEX[it.id] = { it: it, cat: cat }; });
      });
      if (cat.groups.length) M.categories.push(cat);
    });
    M.featured = src.featured.filter(function (id) { return INDEX[id]; });
    M.offers = (src.offers || []).filter(function (o) { return !o.off && !LIVE.expired(o.until); });
    var oc = { ar: T.ar.offers, en: T.en.offers };
    M.offers.forEach(function (o) { INDEX["offer:" + o.id] = { it: o, cat: oc, banner: true }; });
  }

  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (ch) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]; }); };
  var name = function (o) { return lang === "ar" ? o.ar : (o.en || o.ar); };
  var altName = function (o) { return lang === "ar" ? (o.en || "") : o.ar; };
  var desc = function (it) { return lang === "ar" ? it.dar : (it.den || it.dar); };
  var priceHTML = function (it, photo) {
    var s = LIVE.sale(it);
    return '<span class="price' + (photo ? " on-photo" : "") + (s ? " sale" : "") + '">' + (s ? "<s>" + esc(s.was) + "</s>" : "") +
      "<b>" + esc(s ? s.now : it.p) + "</b><small>" + T[lang].cur + "</small></span>";
  };
  /* Photos: it.img === true → file shipped with the site;
     a string → key of a photo uploaded from the dashboard. */
  function srcAttr(it, size) {
    if (it.img === true) {
      return 'src="assets/img/' + size + "/" + it.id + '.webp"';
    }
    return 'src="' + esc(LIVE.img(it.img, size === "t" ? "t" : "l")) + '"';
  }
  var PH = '<img src="assets/img/mark.webp" alt="" width="44" height="44" loading="lazy">';

  function thumb(it) {
    return it.img
      ? '<img class="thumb" ' + srcAttr(it, "t") + ' alt="" width="88" height="88" loading="lazy" decoding="async">'
      : '<span class="thumb ph">' + PH + "</span>";
  }

  function itemRow(it) {
    var d = desc(it);
    return '<button class="item" data-id="' + it.id + '">' + thumb(it) +
      '<span class="item-body"><span class="item-head"><span class="item-name">' + esc(name(it)) + "</span>" +
      priceHTML(it) + "</span>" +
      (d ? '<span class="item-desc">' + esc(d) + "</span>" : "") + "</span></button>";
  }

  function dayText(ymd) { // "2027-01-31" → "الأحد، 31 يناير"
    try { return new Date(ymd + "T12:00:00Z").toLocaleDateString(lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }); }
    catch (e) { return ymd.split("-").reverse().join("/"); }
  }
  // line under the price: the note typed in the dashboard, else the end date, else the saving
  function offerNote(o) {
    var t = T[lang], s = LIVE.sale(o), src = LIVE.discount(o) ? o.offer : o;
    return (lang === "en" && src.noteEn) || (lang === "ar" && src.note) || (src.until ? t.until + " " + dayText(src.until) : "") ||
      src.note || (s ? t.save + " " + Math.round((s.was - s.now) * 100) / 100 + " " + t.cur : "");
  }
  // what an offer includes: one entry per line
  function contents(o) {
    return String((lang === "en" && o.listEn) || o.list || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function contentsHTML(o) {
    var c = contents(o), info = (lang === "en" && o.infoEn) || o.info || "";
    return (c.length ? "<h4>" + T[lang].includes + "</h4><ul>" + c.map(function (x) {
      var m = /^([0-9\u0660-\u0669]+)\s*[x×*\-]?\s*(\D.*)$/i.exec(x); // "2 أرز" → quantity + name; no number means 1
      var n = m ? m[1].replace(/[\u0660-\u0669]/g, function (d) { return d.charCodeAt(0) - 0x660; }) : "1";
      return "<li><b>" + n + "</b><span>" + esc(m ? m[2] : x) + "</span></li>";
    }).join("") + "</ul>" : "") +
      (info ? '<div class="sheet-info"><h4>' + T[lang].notes + "</h4><p>" + esc(info) + "</p></div>" : "");
  }
  /* one card shape for every offer: dashboard banners and discounted dishes alike */
  function offerCard(o, key) {
    var t = T[lang], s = LIVE.sale(o), note = offerNote(o);
    var d = desc(o) || contents(o).join(" + ");
    return '<button class="offer" data-id="' + esc(key) + '"><span class="offer-pic">' +
      (o.img ? '<img ' + srcAttr(o, "m") + ' alt="" width="600" height="600" loading="lazy" decoding="async">' : '<img class="offer-logo" src="assets/img/logo.webp" alt="">') +
      '<span class="offer-badge">' + (s ? t.off + " " + Math.max(1, Math.round((1 - s.now / s.was) * 100)) + "%" : t.special) + "</span></span>" +
      '<span class="offer-body"><span class="offer-text"><span class="offer-name">' + esc(name(o)) + "</span>" +
      (d ? '<span class="offer-desc">' + esc(d) + "</span>" : "") + "</span>" +
      (o.p || note ? '<span class="offer-foot">' + (o.p ? '<span class="offer-price"><b>' + esc(s ? s.now : o.p) + "</b><small>" + t.cur + "</small>" + (s ? '<span class="offer-was">' + t.was + " <s>" + esc(s.was) + "</s></span>" : "") + "</span>" : "") +
      (note ? '<span class="offer-note">' + esc(note) + "</span>" : "") + "</span>" : "") + "</span></button>";
  }

  function render() {
    var t = T[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = t[el.getAttribute("data-i18n")]; });
    $("langBtn").textContent = t.other;
    $("searchInput").placeholder = t.search;
    $("cats").setAttribute("aria-label", t.nav);

    // offers: banners from the dashboard + every dish that has a discount now
    var sale = [];
    M.categories.forEach(function (c) { c.groups.forEach(function (g) { g.items.forEach(function (it) { if (LIVE.discount(it)) sale.push(it); }); }); });
    var nOffers = M.offers.length + sale.length;
    $("offers").hidden = !nOffers;
    $("offersAlt").textContent = T[lang === "ar" ? "en" : "ar"].offers;
    $("offersTrack").innerHTML = M.offers.map(function (o) { return offerCard(o, "offer:" + o.id); })
      .concat(sale.map(function (it) { return offerCard(it, it.id); })).join("");
    $("offersTrack").scrollLeft = 0;

    // featured
    $("featuredBox").hidden = !M.featured.length;
    $("featured").innerHTML = M.featured.map(function (id) {
      var it = INDEX[id].it;
      return '<button class="f-card" data-id="' + id + '">' +
        (it.img ? '<img class="f-img" ' + srcAttr(it, "m") + ' alt="" width="600" height="600" loading="lazy" decoding="async">' : '<span class="f-img ph">' + PH + "</span>") +
        '<span class="f-info"><span class="f-name">' + esc(name(it)) + "</span>" + priceHTML(it, true) + "</span></button>";
    }).join("");
    $("featured").scrollLeft = 0;
    updateArrows();

    // nav chips
    $("catsTrack").innerHTML = (nOffers ? [{ id: "offers", ar: T.ar.offers, en: T.en.offers }] : []).concat(M.categories).map(function (c, i) {
      return '<button class="chip' + (c.id === "offers" ? " gold" : "") + (i === 0 ? " active" : "") + '" data-target="' + c.id + '">' + esc(name(c)) + "</button>";
    }).join("");

    // sections
    $("menu").innerHTML = M.categories.map(function (c) {
      var n = 0; c.groups.forEach(function (g) { n += g.items.length; });
      var body = c.groups.map(function (g) {
        return (g.ar ? '<h3 class="group-title">' + esc(name(g)) + "</h3>" : "") + g.items.map(itemRow).join("");
      }).join("");
      return '<section class="section" id="' + c.id + '"><div class="section-title"><div><h2>' + esc(name(c)) +
        '</h2><span class="alt">' + esc(altName(c)) + '</span></div><span class="count">' + n + " " + t.items + "</span></div>" + body + "</section>";
    }).join("");

    observe();
  }

  /* ---------- Category scroll-spy ---------- */
  var io;
  function setActive(id, instant) {
    var chips = $("catsTrack").children;
    for (var i = 0; i < chips.length; i++) {
      var on = chips[i].getAttribute("data-target") === id;
      chips[i].classList.toggle("active", on);
      if (on) {
        var tr = $("catsTrack"), ch = chips[i];
        var a = ch.getBoundingClientRect(), b = tr.getBoundingClientRect();
        tr.scrollBy({ left: (a.left - b.left) - (b.width - a.width) / 2, behavior: instant ? "auto" : "smooth" });
      }
    }
  }
  var clickLock = 0;
  function observe() {
    if (io) io.disconnect();
    if (!("IntersectionObserver" in window)) return;
    io = new IntersectionObserver(function (entries) {
      if (Date.now() < clickLock) return;
      entries.forEach(function (e) { if (e.isIntersecting) setActive(e.target.id); });
    }, { rootMargin: "-64px 0px -70% 0px" });
    document.querySelectorAll(".section").forEach(function (s) { io.observe(s); });
  }
  /* ---------- Horizontal scrollers: mouse drag + wheel + arrows ---------- */
  var dragGuard = 0;
  var isRTL = function () { return document.documentElement.dir === "rtl"; };
  function makeScroller(el) {
    var down = false, moved = false, x0 = 0, s0 = 0;
    // Works for mouse, pen and touch. On real phones the browser pans natively
    // and fires pointercancel, so we step aside; elsewhere we drag ourselves.
    el.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      down = true; moved = false; x0 = e.clientX; s0 = el.scrollLeft;
    });
    el.addEventListener("pointercancel", function () {
      down = false; if (moved) el.classList.remove("dragging"); moved = false;
    });
    window.addEventListener("pointermove", function (e) {
      if (!down) return;
      var dx = e.clientX - x0;
      if (!moved && Math.abs(dx) > 5) { moved = true; el.classList.add("dragging"); }
      if (moved) el.scrollLeft = s0 - dx;
    });
    window.addEventListener("pointerup", function () {
      if (!down) return;
      down = false;
      if (moved) { dragGuard = Date.now() + 250; el.classList.remove("dragging"); }
    });
    // NOTE: the vertical mouse wheel is intentionally NOT captured here —
    // it always scrolls the page, so the rows never hijack normal scrolling.
  }
  makeScroller($("catsTrack"));
  makeScroller($("featured"));
  makeScroller($("offersTrack"));

  function stepFeatured(dir) { // dir: +1 next, -1 prev
    var f = $("featured"), cards = f.children; if (!cards.length) return;
    var step = cards[0].offsetWidth + 14;
    var idx = Math.round(Math.abs(f.scrollLeft) / step) + dir;
    idx = Math.max(0, Math.min(cards.length - 1, idx));
    var target = (isRTL() ? -1 : 1) * idx * step;
    f.scrollTo({ left: target, behavior: "smooth" });
    // safety net: some webviews stall smooth scrolling — make sure we land
    setTimeout(function () { if (Math.abs(f.scrollLeft - target) > 4) f.scrollTo({ left: target, behavior: "instant" }); updateArrows(); }, 650);
  }
  function updateArrows() {
    var f = $("featured"), max = f.scrollWidth - f.clientWidth, pos = Math.abs(f.scrollLeft);
    $("fPrev").disabled = pos <= 2;
    $("fNext").disabled = pos >= max - 2;
  }
  $("fPrev").addEventListener("click", function () { stepFeatured(-1); });
  $("fNext").addEventListener("click", function () { stepFeatured(1); });
  $("featured").addEventListener("scroll", updateArrows, { passive: true });

  $("catsTrack").addEventListener("click", function (e) {
    if (Date.now() < dragGuard) return;
    var b = e.target.closest(".chip"); if (!b) return;
    var id = b.getAttribute("data-target");
    clickLock = Date.now() + 1000;
    setActive(id, true);
    var navH = $("cats").offsetHeight;
    var top = $(id).getBoundingClientRect().top + window.scrollY - navH + 2, y0 = window.scrollY;
    window.scrollTo({ top: top, behavior: "smooth" });
    // safety net: some webviews stall smooth scrolling — make sure we land
    setTimeout(function () { if (Math.abs(window.scrollY - top) > 40) window.scrollTo({ top: top, behavior: "instant" }); }, 1000);
  });

  /* ---------- Dish sheet ---------- */
  var sheet = $("sheet"), bd = $("sheetBackdrop"), sheetOpen = false;
  var pendingBack = false, queuedId = null, hideTimer = 0;
  function openSheet(id) {
    var rec = INDEX[id]; if (!rec) return;
    if (pendingBack) { queuedId = id; return; } // wait until our own "back" lands
    clearTimeout(hideTimer);
    var it = rec.it, d = desc(it);
    $("sheetMedia").innerHTML = it.img
      ? '<img class="lq" ' + srcAttr(it, "t") + ' alt=""><img class="hq" ' + srcAttr(it, "l") + ' alt="' + esc(name(it)) + '" onload="this.classList.add(\'loaded\')">'
      : '<div class="sheet-ph"><img src="assets/img/logo.webp" alt="Andrea"></div>';
    $("sheetPrice").innerHTML = it.p ? priceHTML(it) : "";
    $("sheetCat").textContent = name(rec.cat);
    $("sheetName").textContent = name(it);
    $("sheetAlt").textContent = altName(it);
    $("sheetDesc").textContent = d || "";
    $("sheetDesc").hidden = !d;
    var deal = rec.banner || LIVE.discount(it), note = deal ? offerNote(it) : "";
    $("sheetList").innerHTML = rec.banner ? contentsHTML(it) : "";
    $("sheetNote").textContent = note; $("sheetNote").hidden = !note;
    sheet.classList.toggle("deal", !!rec.banner);
    sheet.hidden = bd.hidden = false;
    sheet.scrollTop = 0;
    requestAnimationFrame(function () { requestAnimationFrame(function () { sheet.classList.add("show"); bd.classList.add("show"); }); });
    document.body.classList.add("lock");
    if (!sheetOpen) { history.pushState({ sheet: 1 }, ""); sheetOpen = true; }
  }
  function closeSheet(fromPop) {
    if (!sheetOpen) return;
    sheetOpen = false;
    sheet.classList.remove("show"); bd.classList.remove("show");
    sheet.style.transform = "";
    if (!$("search").hidden) {} else document.body.classList.remove("lock");
    hideTimer = setTimeout(function () { sheet.hidden = bd.hidden = true; }, 380);
    if (!fromPop) { pendingBack = true; history.back(); }
  }
  document.addEventListener("click", function (e) {
    if (Date.now() < dragGuard) { e.preventDefault(); return; }
    var b = e.target.closest("[data-id]");
    if (b) tapOpen(b.getAttribute("data-id"));
  });

  /* quick logo-forming loader on tap, while the large photo preloads */
  var tapEl = null, tapBusy = false;
  function tapOpen(id) {
    var rec = INDEX[id]; if (!rec || tapBusy) return;
    var src = $("loader") && $("loader").querySelector("svg");
    if (!src || !rec.it.img || sheetOpen) { openSheet(id); return; }
    tapBusy = true;
    if (!tapEl) { tapEl = document.createElement("div"); tapEl.className = "tap-loader"; document.body.appendChild(tapEl); }
    tapEl.innerHTML = src.outerHTML;            // fresh copy → animation restarts
    requestAnimationFrame(function () { tapEl.classList.add("show"); });
    var t0 = performance.now(), done = false;
    function go() {
      if (done) return; done = true;
      setTimeout(function () {
        openSheet(id);
        tapEl.classList.remove("show");
        tapBusy = false;
      }, Math.max(0, 370 - (performance.now() - t0)));   // let the logo finish forming
    }
    var img = new Image();
    img.onload = img.onerror = go;
    img.src = rec.it.img === true ? "assets/img/l/" + rec.it.id + ".webp" : LIVE.img(rec.it.img, "l");
    setTimeout(go, 900);                         // slow network: don't wait forever
  }
  bd.addEventListener("click", function () { closeSheet(); });
  $("sheetClose").addEventListener("click", function () { closeSheet(); });
  window.addEventListener("popstate", function () {
    if (pendingBack) { // this pop is the one closeSheet() asked for
      pendingBack = false;
      if (queuedId) { var q = queuedId; queuedId = null; openSheet(q); }
      return;
    }
    if (sheetOpen) closeSheet(true);
    else if (!$("search").hidden) closeSearch(true);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { if (sheetOpen) closeSheet(); else if (!$("search").hidden) closeSearch(); }
  });
  // swipe down to close
  var y0 = null, dy = 0;
  sheet.addEventListener("touchstart", function (e) { if (sheet.scrollTop <= 0) { y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = "none"; } }, { passive: true });
  sheet.addEventListener("touchmove", function (e) {
    if (y0 === null) return;
    dy = e.touches[0].clientY - y0;
    if (dy > 0) sheet.style.transform = "translateY(" + dy + "px)";
  }, { passive: true });
  sheet.addEventListener("touchend", function () {
    if (y0 === null) return;
    sheet.style.transition = "";
    if (dy > 110) closeSheet(); else sheet.style.transform = "";
    y0 = null;
  });

  /* ---------- Search ---------- */
  var norm = function (s) {
    return (s || "").toLowerCase()
      .replace(/[ً-ْـ]/g, "")
      .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
  };
  function openSearch() {
    $("search").hidden = false; document.body.classList.add("lock");
    $("searchInput").value = ""; doSearch();
    history.pushState({ search: 1 }, "");
    setTimeout(function () { $("searchInput").focus(); }, 30);
  }
  function closeSearch(fromPop) {
    $("search").hidden = true; document.body.classList.remove("lock");
    if (!fromPop) history.back();
  }
  function doSearch() {
    var q = norm($("searchInput").value.trim());
    if (!q) { $("searchResults").innerHTML = ""; return; }
    var res = [];
    Object.keys(INDEX).forEach(function (id) {
      var it = INDEX[id].it;
      if (INDEX[id].banner) return;
      if (norm(it.ar + " " + it.en + " " + it.dar + " " + it.den).indexOf(q) > -1) res.push(it);
    });
    $("searchResults").innerHTML = res.length ? res.map(itemRow).join("") : '<p class="empty">' + T[lang].none + "</p>";
  }
  $("searchBtn").addEventListener("click", openSearch);
  $("searchClose").addEventListener("click", function () { closeSearch(); });
  $("searchInput").addEventListener("input", doSearch);

  /* ---------- Day / night theme ---------- */
  var mq = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
  function currentTheme() { return document.documentElement.getAttribute("data-theme") || (mq && mq.matches ? "dark" : "light"); }
  function paintThemeBtn() {
    var dark = currentTheme() === "dark";
    $("themeBtn").innerHTML = dark
      ? '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
      : '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" fill="currentColor"/></svg>';
    $("themeBtn").setAttribute("aria-label", dark ? "Light mode" : "Dark mode");
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = dark ? "#0a1420" : "#0d2440";
  }
  $("themeBtn").addEventListener("click", function () {
    var next = currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("andrea-theme", next); } catch (e) {}
    paintThemeBtn();
  });
  if (mq && mq.addEventListener) mq.addEventListener("change", paintThemeBtn);
  paintThemeBtn();

  /* ---------- Language ---------- */
  $("langBtn").addEventListener("click", function () {
    lang = lang === "ar" ? "en" : "ar";
    try { localStorage.setItem("andrea-lang", lang); } catch (e) {}
    var y = window.scrollY;
    render();
    window.scrollTo(0, y);
  });

  /* ---------- Live data from the dashboard ----------
     First paint uses the last known copy; the fresh one replaces it as soon
     as it arrives. If the network fails, the menu still works. */
  var CACHE = "andrea-live", shown = "";
  function show(menu) {
    var s = JSON.stringify(menu);
    if (s === shown) return;
    useMenu(menu);
    shown = s;
    var y = window.scrollY;
    render();
    if (y) window.scrollTo(0, y);
  }
  function firstMenu() {
    if (!LIVE.demo) try { var c = JSON.parse(localStorage.getItem(CACHE)); if (c) return c; } catch (e) {}
    return BAKED;
  }
  try { show(firstMenu()); } catch (e) { shown = ""; show(BAKED); }

  var lastCheck = 0;
  function refresh() {
    lastCheck = Date.now();
    return LIVE.get().then(function (menu) {
      show(menu || BAKED);
      if (!LIVE.demo) try { menu ? localStorage.setItem(CACHE, JSON.stringify(menu)) : localStorage.removeItem(CACHE); } catch (e) {}
    }).catch(function () {});
  }
  var liveP = refresh();
  // keep an open menu up to date: on return to the tab, and once a minute for 15 minutes
  document.addEventListener("visibilitychange", function () { if (!document.hidden && Date.now() - lastCheck > 5000) refresh(); });
  var ticks = 0, timer = setInterval(function () {
    if (LIVE.demo || ++ticks > 15) { clearInterval(timer); return; }
    if (!document.hidden) refresh();
  }, 60000);
  window.addEventListener("storage", function (e) { if (e.key === LIVE.DEMO_MENU) refresh(); });

  /* ---------- Loader: let the A + fork play once, then fade ---------- */
  (function () {
    var l = $("loader"); if (!l) return;
    var seen = false;
    try { seen = sessionStorage.getItem("andrea-seen") === "1"; sessionStorage.setItem("andrea-seen", "1"); } catch (e) {}
    var minMs = seen ? 0 : 400;           // first visit: let the logo form; later: instant
    var start = performance.now();
    var cover = document.querySelector(".cover img");
    var fired = false;
    var ready = function () {
      if (fired) return; fired = true;
      setTimeout(function () { l.classList.add("done"); }, Math.max(0, minMs - (performance.now() - start)));
    };
    // wait for the cover photo AND the Tajawal font, so the menu never shows a fallback font
    var coverP = (!cover || cover.complete) ? Promise.resolve() : new Promise(function (r) {
      setTimeout(r, 700); // slow network: open now, the photo fills in behind
      cover.addEventListener("load", r, { once: true }); cover.addEventListener("error", r, { once: true });
    });
    var fontP = (document.fonts && document.fonts.load)
      ? Promise.all([document.fonts.load('400 16px "Tajawal"', "أ"), document.fonts.load('700 16px "Tajawal"', "أA")]).catch(function () {})
      : Promise.resolve();
    // give the latest prices a short head start, but never make guests wait for them
    var dataP = Promise.race([liveP, new Promise(function (r) { setTimeout(r, 600); })]);
    Promise.all([coverP, fontP, dataP]).then(ready, ready);
    setTimeout(ready, 1400); // never hold the menu longer than this
  })();
})();
