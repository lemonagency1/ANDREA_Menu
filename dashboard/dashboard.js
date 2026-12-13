/* Andrea dashboard — edits the menu and publishes it to the site's own GitHub
   repository (vanilla JS, GitHub REST API, no other service).
   Edits collect in a draft on this device; "publish" sends them as ONE commit,
   because GitHub Pages allows only a limited number of builds per hour. */
(function () {
  "use strict";
  var L = window.LIVE;
  var $ = function (id) { return document.getElementById(id); };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var newId = function (p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };

  var menu = null;                      // what the editor shows (published + draft edits)
  var live = "", version = null;        // published menu as JSON, and its file version on GitHub
  var photos = {};                      // key → {t, l, up}: photos chosen on this device
  var tab = "items", cat = "", query = "", busy = false;

  function store(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  /* ---------- Access: a private link "#k=…" holding repository + GitHub key ---------- */
  var KEY = "andrea-key", DRAFT = "andrea-draft", access = null; // {repo, token, branch}
  var pack = function (a) { return btoa(a.repo + "|" + a.token).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  function unpack(s) {
    try {
      var p = atob(String(s).replace(/-/g, "+").replace(/_/g, "/")).split("|");
      return p.length === 2 && /^[\w.-]+\/[\w.-]+$/.test(p[0]) && p[1] ? { repo: p[0], token: p[1] } : null;
    } catch (e) { return null; }
  }
  function gh(path, opt, a) {
    a = a || access; opt = opt || {};
    return fetch("https://api.github.com/repos/" + a.repo + path, {
      method: opt.method || "GET", cache: "no-store",
      headers: { Authorization: "Bearer " + a.token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      body: opt.body ? JSON.stringify(opt.body) : undefined
    }).catch(function () { throw new Error("NETWORK"); }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.ok) return j;
        if (r.status === 401) throw new Error("KEY");
        if (r.status === 404) throw new Error("NOT_FOUND");
        if (r.status === 429 || (r.status === 403 && /rate limit/i.test(j.message || ""))) throw new Error("LIMIT");
        if (r.status === 403) throw new Error("DENIED");
        if (r.status === 409 || r.status === 422) throw new Error("CONFLICT");
        throw new Error("SERVER");
      });
    });
  }
  var blob = function (b64, a) { return gh("/git/blobs", { method: "POST", body: { content: b64, encoding: "base64" } }, a); };
  var utf8 = function (b64) { return new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), function (c) { return c.charCodeAt(0); })); };
  /* published menu file at a branch or commit → {json, sha}; nulls when never published */
  function readMenu(ref) {
    return gh("/contents/" + L.FILE + (ref ? "?ref=" + encodeURIComponent(ref) : "")) // no ref: the default branch
      .then(function (f) { return { json: utf8(f.content), sha: f.sha }; },
      function (e) { if (e.message === "NOT_FOUND") return { json: null, sha: null }; throw e; });
  }

  function showGate(msg, setup) {
    $("opening").hidden = true; $("app").hidden = true; $("gate").hidden = false;
    $("gateInfo").hidden = !!setup; $("setupForm").hidden = !setup; $("linkBox").hidden = true;
    $("gateError").hidden = !msg; $("gateError").textContent = msg || "";
    if (setup && !$("repo").value && /\.github\.io$/.test(location.hostname)) {
      var owner = location.hostname.split(".")[0], first = location.pathname.split("/")[1];
      $("repo").value = owner + "/" + (first && first !== "dashboard" ? first : location.hostname);
    }
  }
  $("setupBtn").addEventListener("click", function () { showGate("", true); $("repo").focus(); });
  $("setupForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var repo = $("repo").value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/(\.git)?\/*$/, "");
    var a = unpack(pack({ repo: repo, token: $("token").value.trim() }));
    if (!a) { showGate("اكتب اسم المستودع بالشكل: username/repo، والصق المفتاح كاملًا.", true); return; }
    $("setupGo").disabled = true; $("gateError").hidden = true;
    gh("", null, a).then(function () {
      return gh("/contents/assets/js/live.js", null, a).catch(function (e) { throw new Error(e.message === "NOT_FOUND" ? "NO_SITE" : e.message); });
    }).then(function () {
      return blob(btoa("andrea"), a).catch(function (e) { throw new Error(e.message === "NETWORK" ? e.message : "DENIED"); }); // proves the key can write
    }).then(function () {
      $("token").value = "";
      $("setupForm").hidden = true; $("linkBox").hidden = false;
      var link = location.origin + location.pathname + "#k=" + pack(a);
      $("linkOut").value = link;
      $("linkOpen").onclick = function () { store(KEY, pack(a)); history.replaceState(null, "", location.pathname); boot(); };
      $("linkCopy").onclick = function () {
        (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () { toast("تم نسخ الرابط الخاص"); },
          function () { $("linkOut").select(); toast("حدّد الرابط وانسخه يدويًا", null, true); });
      };
    }).catch(function (e) {
      showGate({
        KEY: "المفتاح غير صحيح أو انتهت صلاحيته.",
        NOT_FOUND: "لم نجد المستودع. راجع الاسم، وتأكد أن المفتاح يشمل هذا المستودع.",
        NO_SITE: "ملفات المنيو ليست في أول مستوى من المستودع. ارفع محتويات مجلد website مباشرة.",
        DENIED: "المفتاح لا يملك صلاحية الكتابة. فعّل Contents: Read and write.",
        NETWORK: "تعذّر الاتصال. تأكد من الإنترنت ثم حاول مرة أخرى."
      }[e.message] || "تعذّر الاتصال بـ GitHub. حاول مرة أخرى بعد قليل.", true);
    }).then(function () { $("setupGo").disabled = false; });
  });
  $("logoutBtn").addEventListener("click", function () {
    ask(dirty() ? "لديك تعديلات لم تُنشر وستُمسح. هل تريد الخروج؟ ستحتاج الرابط الخاص للدخول مرة أخرى." : "هل تريد الخروج؟ ستحتاج الرابط الخاص للدخول مرة أخرى.", "خروج").then(function (y) {
      if (!y) return;
      store(KEY, null); store(DRAFT, null); access = null; menu = null; showGate();
    });
  });

  /* ---------- Draft ---------- */
  function dirty() { return !!menu && JSON.stringify(menu) !== live; }
  function saveDraft() {
    if (!dirty()) { store(DRAFT, null); return; }
    var json = JSON.stringify(menu), ph = {};
    Object.keys(photos).forEach(function (k) { if (!photos[k].up && json.indexOf('"' + k + '"') > -1) ph[k] = photos[k]; });
    if (!store(DRAFT, JSON.stringify({ version: version, menu: menu, photos: ph }))) store(DRAFT, null); // too big: stays open in this tab only
  }
  window.addEventListener("beforeunload", function (e) { if (busy || (dirty() && !read(DRAFT))) { e.preventDefault(); e.returnValue = ""; } });

  /* change(next, photoKey) edits the draft; nothing is public until publishAll() */
  function edit(change, msg, photo) {
    if (busy) return false;
    var before = clone(menu), next = clone(menu), key = null;
    if (photo) {
      key = newId("p") + (photo.t.indexOf("data:image/webp") === 0 && photo.l.indexOf("data:image/webp") === 0 ? ".webp" : ".jpg");
      photos[key] = { t: photo.t, l: photo.l };
    }
    change(next, key);
    menu = next; saveDraft(); draw();
    toast(msg, function () { edit(function (n) { Object.keys(n).forEach(function (k) { delete n[k]; }); Object.assign(n, before); }, "تم التراجع"); });
    return true;
  }

  /* ---------- Publish ---------- */
  function commit(json, keys, overwrite) {
    var ref = "/git/refs/heads/" + access.branch, head;
    return gh("/git/ref/heads/" + access.branch).then(function (r) {
      head = r.object.sha;
      return readMenu(head);
    }).then(function (f) {
      if (f.sha !== version && !overwrite) throw new Error("CONFLICT");
      return gh("/git/commits/" + head);
    }).then(function (c) {
      var tree = [{ path: L.FILE, mode: "100644", type: "blob", content: json }], files = [];
      keys.forEach(function (k) { ["t", "l"].forEach(function (s) { files.push([L.imgPath(k, s), photos[k][s].split(",")[1]]); }); });
      return files.reduce(function (p, f) {
        return p.then(function () { return blob(f[1]); }).then(function (b) { tree.push({ path: f[0], mode: "100644", type: "blob", sha: b.sha }); });
      }, Promise.resolve()).then(function () { return gh("/git/trees", { method: "POST", body: { base_tree: c.tree.sha, tree: tree } }); });
    }).then(function (t) {
      return gh("/git/commits", { method: "POST", body: { message: "Update menu from dashboard", tree: t.sha, parents: [head] } }).then(function (c) {
        return gh(ref, { method: "PATCH", body: { sha: c.sha, force: false } }).then(function () { return readMenu(c.sha); });
      });
    }).then(function (f) { version = f.sha; });
  }
  function commitDemo(json, keys) {
    var ok = keys.every(function (k) { return store(L.DEMO_IMG + k + "-t", photos[k].t) && store(L.DEMO_IMG + k + "-l", photos[k].l); }) && store(L.DEMO_MENU, json);
    return ok ? Promise.resolve() : Promise.reject(new Error("DEMO_FULL"));
  }
  function saveErr(e) {
    return {
      KEY: "انتهت صلاحية الرابط الخاص. اطلب رابطًا جديدًا. تعديلاتك محفوظة على هذا الجهاز.",
      DENIED: "هذا الرابط لا يملك صلاحية النشر. اطلب رابطًا جديدًا.",
      NOT_FOUND: "لم نجد ملفات المنيو على GitHub. تواصل مع مسؤول الموقع.",
      LIMIT: "محاولات كثيرة. انتظر بضع دقائق ثم انشر مرة أخرى.",
      DEMO_FULL: "مساحة التجربة على هذا الجهاز امتلأت. امسح تعديلات التجربة أو جرّب بدون صورة."
    }[e.message] || "لم يتم النشر. تأكد من الإنترنت ثم حاول مرة أخرى. تعديلاتك محفوظة على هذا الجهاز.";
  }
  function publishAll(overwrite) {
    if (busy || !dirty()) return;
    busy = true; bar();
    var json = JSON.stringify(menu);
    var keys = Object.keys(photos).filter(function (k) { return !photos[k].up && json.indexOf('"' + k + '"') > -1; });
    (access ? commit(json, keys, overwrite === true) : commitDemo(json, keys)).then(function () {
      keys.forEach(function (k) { photos[k].up = true; });
      live = json; busy = false; saveDraft(); bar();
      toast(access ? "تم النشر. يظهر للزبائن خلال دقيقة أو دقيقتين" : "تم الحفظ على هذا الجهاز. افتح المنيو لترى التعديل");
      if (access) watch(json);
    }).catch(function (e) {
      busy = false; bar();
      if (e.message !== "CONFLICT") { toast(saveErr(e), null, true); return; }
      ask("تم تعديل المنيو من جهاز آخر بعد أن فتحت هذه الصفحة. إذا نشرت الآن ستحل تعديلاتك محل تعديلاته.", "نشر تعديلاتي").then(function (y) { if (y) publishAll(true); });
    });
  }
  /* after publishing, check the public file until guests really see the new menu */
  var watching = 0;
  function watch(json) {
    var id = ++watching, n = 0;
    setStatus("جارٍ تحديث المنيو عند الزبائن…");
    (function next() {
      setTimeout(function () {
        if (id !== watching) return;
        L.get().then(function (m) { return JSON.stringify(m) === json; }, function () { return false; }).then(function (ok) {
          if (id !== watching) return;
          if (ok) { setStatus("آخر تعديل ظاهر للزبائن الآن"); toast("التعديل ظاهر للزبائن الآن"); }
          else if (++n < 40) next();
          else setStatus("تم الحفظ، لكن المنيو لم يتحدّث بعد. راجعه بعد قليل");
        });
      }, n ? 10000 : 5000);
    })();
  }
  function bar() {
    $("pubBar").hidden = !dirty();
    $("pubBtn").disabled = $("dropBtn").disabled = busy;
    $("pubBtn").textContent = busy ? "جارٍ النشر…" : "نشر التعديلات";
    document.body.classList.toggle("has-draft", dirty());
  }
  $("pubBtn").addEventListener("click", function () { publishAll(); });
  $("dropBtn").addEventListener("click", function () {
    ask("التراجع عن كل التعديلات التي لم تُنشر؟", "إلغاء التعديلات").then(function (y) { if (y) { menu = JSON.parse(live); saveDraft(); draw(); } });
  });

  function load() {
    var p = access ? Promise.all([gh(""), readMenu()]).then(function (r) { access.branch = r[0].default_branch; return r[1]; }) // together, not one after the other
      : L.get().then(function (m) { return { json: m && JSON.stringify(m), sha: null }; }, function () { return { json: null, sha: null }; });
    return p.then(function (f) {
      var m = f.json ? JSON.parse(f.json) : clone(window.MENU);
      if (!L.valid(m)) throw new Error("SERVER");
      m.offers = m.offers || [];
      menu = m; live = JSON.stringify(m); version = f.sha;
      var d = null; try { d = JSON.parse(read(DRAFT)); } catch (e) {}
      if (!d || !L.valid(d.menu)) return;
      menu = d.menu; photos = d.photos || {};
      if (d.version !== version) version = d.version; // published elsewhere meanwhile → publishing will ask first
    });
  }
  function boot() {
    var h = /[#&]k=([\w-]+)/.exec(location.hash);
    if (h) {
      history.replaceState(null, "", location.pathname); // keep the key out of the address bar and history
      if (!unpack(h[1])) { showGate("الرابط غير مكتمل. انسخه كاملًا وافتحه مرة أخرى."); return; }
      store(KEY, h[1]);
    }
    if (location.hash === "#setup") { showGate("", true); return; }
    access = unpack(read(KEY) || "");
    if (access) clearDemo();
    else if (/\.github\.io$/.test(location.hostname)) { showGate(); return; }
    load().then(function () {
      $("opening").hidden = true; $("gate").hidden = true; $("app").hidden = false;
      $("demoNote").hidden = !!access; $("logoutBtn").hidden = !access;
      setStatus(); draw();
    }, function (e) {
      if (e.message === "KEY" || e.message === "NOT_FOUND" || e.message === "DENIED") showGate("انتهت صلاحية الرابط الخاص أو تم إلغاؤه. اطلب رابطًا جديدًا.");
      else showGate(e.message === "LIMIT" ? saveErr(e) : "تعذّر تحميل المنيو. تأكد من الإنترنت ثم حدّث الصفحة.");
    });
  }
  function clearDemo() { try { Object.keys(localStorage).forEach(function (k) { if (k === L.DEMO_MENU || k.indexOf(L.DEMO_IMG) === 0) localStorage.removeItem(k); }); } catch (e) {} }
  function setStatus(s) { $("status").textContent = s || (access ? "عدّل ما تريد ثم اضغط «نشر التعديلات»" : "وضع التجربة"); }

  /* ---------- Small UI helpers ---------- */
  var toastT = 0;
  function toast(text, undo, bad) {
    clearTimeout(toastT);
    $("toastText").textContent = text; $("toast").classList.toggle("bad", !!bad);
    $("toastUndo").hidden = !undo; $("toastUndo").onclick = undo ? function () { $("toast").hidden = true; undo(); } : null;
    $("toast").hidden = false;
    toastT = setTimeout(function () { $("toast").hidden = true; }, undo || bad ? 8000 : 4000);
  }
  function ask(text, yes) {
    return new Promise(function (done) {
      var d = $("confirm");
      $("cfText").textContent = text; $("cfYes").textContent = yes;
      $("cfYes").onclick = function () { d.close(); done(true); };
      $("cfNo").onclick = function () { d.close(); done(false); };
      d.oncancel = function () { done(false); }; // Escape / back
      d.showModal(); $("cfNo").focus();
    });
  }
  /* accepts Arabic digits and separators; null when not a valid price */
  function num(s) {
    s = String(s).trim().replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); }).replace(/[٫,،]/g, ".");
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    var n = parseFloat(s);
    return n > 0 && n < 100000 ? n : null;
  }
  var norm = function (s) { return String(s || "").toLowerCase().replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي"); };

  function photoTag(o, cls) {
    if (!o.img) return '<span class="' + cls + ' ph"><img src="../assets/img/mark.webp" alt=""></span>';
    return o.img === true ? '<img class="' + cls + '" src="../assets/img/t/' + esc(o.id) + '.webp" alt="" loading="lazy">'
      : '<img class="' + cls + '" data-live="' + esc(o.img) + '" alt="">';
  }
  function hydrate(root) {
    root.querySelectorAll("img[data-live]").forEach(function (el) {
      var k = el.getAttribute("data-live");
      el.onerror = function () { el.onerror = null; el.src = "../assets/img/mark.webp"; }; // just published, not on the site yet
      el.src = photos[k] ? photos[k].t : L.img(k, "t");
    });
  }
  function each(m, fn) { m.categories.forEach(function (c) { c.groups.forEach(function (g) { g.items.forEach(function (it, i) { fn(it, c, g, i); }); }); }); }
  function find(m, id) { var r = null; each(m, function (it, c, g, i) { if (it.id === id) r = { it: it, c: c, g: g, i: i }; }); return r; }
  var dateText = function (d) { return d.split("-").reverse().join("/"); };
  var priceIn = function (p) { return "<b>" + esc(p) + "</b><small>ر.س</small>"; };

  /* ---------- Lists ---------- */
  function row(it) {
    var d = L.discount(it), tags = "";
    if (it.off) tags += '<span class="tag bad">مخفي من المنيو</span>';
    if (d) tags += '<span class="tag gold">عرض' + (it.offer.until ? " حتى " + dateText(it.offer.until) : "") + "</span>";
    else if (it.offer && L.expired(it.offer.until)) tags += '<span class="tag">انتهى العرض</span>';
    if (menu.featured.indexOf(it.id) > -1) tags += '<span class="tag">مميز</span>';
    return '<div class="row' + (it.off ? " off" : "") + '" data-item="' + esc(it.id) + '">' + photoTag(it, "thumb") +
      '<button class="row-main" data-act="edit" aria-label="تعديل ' + esc(it.ar) + '"><span class="row-name">' + esc(it.ar) + "</span>" +
      (it.en ? '<span class="row-sub" dir="ltr" style="text-align:right">' + esc(it.en) + "</span>" : "") + tags + "</button>" +
      '<button class="price" data-act="price" aria-label="تعديل سعر ' + esc(it.ar) + '">' + (d ? "<s>" + esc(it.p) + "</s>" : "") + priceIn(d || it.p) + "</button>" +
      '<label class="switch" title="إظهار في المنيو"><input type="checkbox" data-act="toggle" aria-label="إظهار ' + esc(it.ar) + ' في المنيو"' + (it.off ? "" : " checked") + "><i></i></label></div>";
  }
  function drawItems() {
    $("filter").innerHTML = [{ id: "", ar: "الكل" }].concat(menu.categories).map(function (c) {
      return '<button class="chip' + (c.id === cat ? " active" : "") + '" data-cat="' + esc(c.id) + '">' + esc(c.ar) + "</button>";
    }).join("");
    var q = norm(query.trim()), html = "";
    menu.categories.forEach(function (c) {
      if (cat && c.id !== cat) return;
      var n = 0, body = c.groups.map(function (g) {
        var its = g.items.filter(function (it) { return !q || norm(it.ar + " " + it.en).indexOf(q) > -1; });
        n += its.length;
        return its.length ? (g.ar ? '<h3 class="group-title">' + esc(g.ar) + "</h3>" : "") + its.map(row).join("") : "";
      }).join("");
      if (n) html += '<div class="section-title"><h2>' + esc(c.ar) + '</h2><span class="count">' + n + " صنف</span></div>" + body;
    });
    $("list").innerHTML = html || '<p class="empty">' + (q ? "لا يوجد صنف بهذا الاسم." : "لا توجد أصناف في هذا القسم.") + "</p>";
    hydrate($("list"));
  }
  function drawOffers() {
    $("offerList").innerHTML = menu.offers.length ? menu.offers.map(function (o) {
      var ended = L.expired(o.until);
      return '<div class="row' + (o.off || ended ? " off" : "") + '" data-offer="' + esc(o.id) + '">' + photoTag(o, "thumb") +
        '<button class="row-main" data-act="edit" aria-label="تعديل ' + esc(o.ar) + '"><span class="row-name">' + esc(o.ar) + "</span>" +
        (ended ? '<span class="tag bad">انتهى في ' + dateText(o.until) + "</span>" : o.until ? '<span class="tag gold">حتى ' + dateText(o.until) + "</span>" : '<span class="tag gold">بدون تاريخ انتهاء</span>') +
        (o.off ? '<span class="tag bad">متوقف</span>' : "") + "</button>" + (o.p ? '<span class="price">' + (L.sale(o) ? "<s>" + esc(o.was) + "</s>" : "") + priceIn(o.p) + "</span>" : "") +
        '<label class="switch"><input type="checkbox" data-act="toggle" aria-label="تشغيل ' + esc(o.ar) + '"' + (o.off ? "" : " checked") + "><i></i></label></div>";
    }).join("") : '<p class="empty">لا توجد عروض الآن. اضغط «إضافة عرض» لإنشاء أول عرض.</p>';
    hydrate($("offerList"));
  }
  function drawFeatured() {
    var ids = menu.featured.filter(function (id) { return find(menu, id); });
    $("featList").innerHTML = ids.length ? ids.map(function (id, i) {
      var it = find(menu, id).it, n = esc(it.ar);
      return '<div class="row" data-feat="' + esc(id) + '">' + photoTag(it, "thumb") + '<span class="row-main"><span class="row-name">' + n + "</span>" +
        (it.off ? '<span class="tag bad">مخفي من المنيو</span>' : "") + '</span><span class="move">' +
        '<button data-act="up" aria-label="تقديم ' + n + '"' + (i ? "" : " disabled") + ">↑</button>" +
        '<button data-act="down" aria-label="تأخير ' + n + '"' + (i < ids.length - 1 ? "" : " disabled") + ">↓</button>" +
        '<button data-act="drop" aria-label="إزالة ' + n + ' من المميزة">✕</button></span></div>';
    }).join("") : '<p class="empty">لا توجد أطباق مميزة. افتح أي صنف وفعّل «طبق مميز».</p>';
    hydrate($("featList"));
  }
  function draw() {
    if (!menu) return;
    bar();
    document.querySelectorAll("[data-tab]").forEach(function (b) { b.setAttribute("aria-selected", String(b.getAttribute("data-tab") === tab)); });
    ["items", "offers", "featured"].forEach(function (t) { $("tab-" + t).hidden = t !== tab; });
    ({ items: drawItems, offers: drawOffers, featured: drawFeatured })[tab]();
  }

  document.querySelector(".tabs").addEventListener("click", function (e) {
    var b = e.target.closest("[data-tab]"); if (b) { tab = b.getAttribute("data-tab"); draw(); window.scrollTo(0, 0); }
  });
  $("filter").addEventListener("click", function (e) {
    var b = e.target.closest("[data-cat]"); if (!b) return;
    cat = b.getAttribute("data-cat"); var x = $("filter").scrollLeft; drawItems(); $("filter").scrollLeft = x;
  });
  $("q").addEventListener("input", function () { query = this.value; drawItems(); });

  /* quick actions inside a row */
  function priceEditor(r, it) {
    var f = document.createElement("form"); f.className = "price-edit"; f.noValidate = true;
    f.innerHTML = '<input inputmode="decimal" aria-label="السعر الجديد" value="' + esc(it.p) + '"><button class="btn primary">حفظ</button>';
    r.querySelector(".price").replaceWith(f);
    var sw = r.querySelector(".switch"); if (sw) sw.hidden = true;
    var inp = f.querySelector("input"); inp.focus(); inp.select();
    inp.addEventListener("keydown", function (e) { if (e.key === "Escape") draw(); });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var p = num(inp.value);
      if (p === null) { toast("اكتب السعر رقمًا أكبر من صفر، مثل 45 أو 12.5", null, true); inp.focus(); return; }
      if (p === it.p) { draw(); return; }
      edit(function (n) { find(n, it.id).it.p = p; }, "تم تغيير السعر: " + it.ar + " " + p + " ر.س");
    });
  }
  $("list").addEventListener("click", function (e) {
    var r = e.target.closest("[data-item]"), b = e.target.closest("button[data-act]"); if (!r || !b) return;
    var it = find(menu, r.getAttribute("data-item")).it;
    if (b.getAttribute("data-act") === "edit") editItem(it.id); else priceEditor(r, it);
  });
  $("list").addEventListener("change", function (e) {
    if (e.target.getAttribute("data-act") !== "toggle") return;
    var it = find(menu, e.target.closest("[data-item]").getAttribute("data-item")).it, off = !e.target.checked;
    edit(function (n) { var x = find(n, it.id).it; if (off) x.off = 1; else delete x.off; }, (off ? "تم إخفاء " : "تم إظهار ") + it.ar);
  });
  var offerOf = function (m, id) { return m.offers.filter(function (o) { return o.id === id; })[0]; };
  $("offerList").addEventListener("click", function (e) { var b = e.target.closest("button[data-act]"); if (b) editOffer(b.closest("[data-offer]").getAttribute("data-offer")); });
  $("offerList").addEventListener("change", function (e) {
    var o = offerOf(menu, e.target.closest("[data-offer]").getAttribute("data-offer")), off = !e.target.checked;
    edit(function (n) { var x = offerOf(n, o.id); if (off) x.off = 1; else delete x.off; }, (off ? "تم إيقاف العرض: " : "تم تشغيل العرض: ") + o.ar);
  });
  $("featList").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-act]"); if (!b) return;
    var id = b.closest("[data-feat]").getAttribute("data-feat"), act = b.getAttribute("data-act");
    edit(function (n) {
      var f = n.featured = n.featured.filter(function (x) { return find(n, x); }), i = f.indexOf(id);
      f.splice(i, 1);
      if (act !== "drop") f.splice(act === "up" ? i - 1 : i + 1, 0, id);
    }, act === "drop" ? "تمت الإزالة من الأطباق المميزة" : "تم تغيير الترتيب");
  });

  /* ---------- Photos: resized in the browser before upload ---------- */
  function readPhoto(file) {
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        try {
          var draw = function (w, h, sx, sy, sw, sh, max) {
            var c = document.createElement("canvas"); c.width = w; c.height = h;
            var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = "high";
            x.drawImage(im, sx, sy, sw, sh, 0, 0, w, h);
            var q = .78, d;
            do { // Safari cannot write WebP and returns PNG → use JPEG there
              d = c.toDataURL("image/webp", q);
              if (d.indexOf("data:image/webp") !== 0) d = c.toDataURL("image/jpeg", q);
              q -= .12;
            } while (d.length > max && q > .3);
            return d;
          };
          var W = im.naturalWidth, H = im.naturalHeight, s = Math.min(W, H), k = Math.min(1, 1080 / Math.max(W, H));
          ok({
            t: draw(360, 360, (W - s) / 2, (H - s) / 2, s, s, 80000),
            l: draw(Math.max(1, Math.round(W * k)), Math.max(1, Math.round(H * k)), 0, 0, W, H, 400000)
          });
        } catch (e) { no(e); } finally { URL.revokeObjectURL(url); }
      };
      im.onerror = function () { URL.revokeObjectURL(url); no(new Error("image")); };
      im.src = url;
    });
  }

  /* ---------- Editor ---------- */
  var ed = null; // {photo, dirty, save(), remove()}
  function field(id, label, value, attrs, hint) {
    return '<label class="field"><span>' + label + '</span><input id="' + id + '" value="' + esc(value) + '" ' + (attrs || "") + ">" + (hint ? "<small>" + hint + "</small>" : "") + "</label>";
  }
  function area(id, label, value, ltr, tall, hint) {
    return '<label class="field"><span>' + label + '</span><textarea id="' + id + '"' + (ltr ? ' dir="ltr"' : "") + (tall ? ' class="tall" placeholder="' + esc(tall) + '"' : "") + ">" + esc(value) + "</textarea>" + (hint ? "<small>" + hint + "</small>" : "") + "</label>";
  }
  function check(id, label, hint, on) {
    return '<div class="check"><label for="' + id + '">' + label + "<small>" + hint + '</small></label><span class="switch"><input type="checkbox" id="' + id + '"' + (on ? " checked" : "") + "><i></i></span></div>";
  }
  function photoField(o) {
    return '<div class="photo"><span id="phBox">' + photoTag(o, "photo-box") + '</span><label class="btn"><span>' + (o.img ? "تغيير الصورة" : "اختيار صورة") + '</span><input type="file" id="phFile" accept="image/*"></label></div>';
  }
  function openEditor(title, html, handlers) {
    ed = handlers; ed.photo = null; ed.dirty = false;
    $("edTitle").textContent = title; $("edBody").innerHTML = html; $("edError").hidden = true;
    $("edDelete").hidden = !ed.remove;
    hydrate($("edBody"));
    $("editor").showModal(); $("edBody").scrollTop = 0;
    $("phFile").addEventListener("change", function () {
      var f = this.files[0]; if (!f) return;
      readPhoto(f).then(function (p) {
        ed.photo = p; ed.dirty = true; $("edError").hidden = true;
        $("phBox").innerHTML = '<img class="photo-box" alt="" src="' + p.t + '">';
      }, function () { fail(null, "تعذّر فتح الصورة. اختر صورة JPG أو PNG."); });
    });
  }
  function fail(id, text) {
    $("edError").textContent = text; $("edError").hidden = false;
    if (id) { $(id).setAttribute("aria-invalid", "true"); $(id).focus(); }
    return null;
  }
  function closeEditor() {
    (ed && ed.dirty ? ask("لم تحفظ التعديلات. هل تريد إغلاق النافذة بدون حفظ؟", "إغلاق بدون حفظ") : Promise.resolve(true)).then(function (y) { if (y) $("editor").close(); });
  }
  $("edClose").addEventListener("click", closeEditor);
  $("editor").addEventListener("cancel", function (e) { if (e.target === this) { e.preventDefault(); closeEditor(); } });
  $("edBody").addEventListener("input", function (e) { if (ed) ed.dirty = true; e.target.removeAttribute("aria-invalid"); });
  function run(saved) { // null: a field needs fixing; false: a publish is running
    if (saved) $("editor").close();
    else if (saved === false) fail(null, "النشر جارٍ الآن. انتظر لحظات ثم اضغط حفظ.");
  }
  $("edForm").addEventListener("submit", function (e) { e.preventDefault(); $("edError").hidden = true; run(ed.save()); });
  $("edDelete").addEventListener("click", function () { ed.remove(); });

  var val = function (id) { return $(id).value.trim(); };

  function editItem(id) {
    var r = id ? find(menu, id) : null;
    var it = r ? r.it : { id: "", ar: "", en: "", dar: "", den: "", p: "", img: false };
    var home = r || (function () { var c = menu.categories.filter(function (c) { return c.id === cat; })[0] || menu.categories[0]; return { c: c, g: c.groups[0] }; })();
    var opts = menu.categories.map(function (c) {
      return c.groups.map(function (g, gi) {
        return '<option value="' + esc(c.id) + "|" + gi + '"' + (g === home.g ? " selected" : "") + ">" + esc(c.ar) + (g.ar ? " ← " + esc(g.ar) : "") + "</option>";
      }).join("");
    }).join("");
    var of = it.offer;
    openEditor(id ? "تعديل الصنف" : "إضافة صنف",
      photoField(it) + field("fAr", "الاسم بالعربية", it.ar, 'maxlength="80"') + field("fEn", "الاسم بالإنجليزية", it.en, 'maxlength="80" dir="ltr"', "إذا تركته فارغًا يظهر الاسم العربي في النسخة الإنجليزية.") +
      '<div class="two">' + field("fP", "السعر (ر.س)", it.p, 'inputmode="decimal"') + '<label class="field"><span>القسم</span><select id="fCat">' + opts + "</select></label></div>" +
      '<label class="field"><span>مكانه في القسم</span><select id="fPos"></select></label>' +
      area("fDar", "الوصف بالعربية (اختياري)", it.dar) + area("fDen", "الوصف بالإنجليزية (اختياري)", it.den, true) +
      check("fOffer", "عليه عرض", "يظهر السعر القديم مشطوبًا وبجانبه سعر العرض", !!of) +
      '<div class="two" id="offerBox">' + field("fOp", "سعر العرض (ر.س)", of ? of.p : "", 'inputmode="decimal"') + field("fUntil", "آخر يوم للعرض (اختياري)", of && of.until || "", 'type="date"') + field("fNote", "سطر تحت السعر (اختياري)", of && of.note || "", 'maxlength="40" placeholder="مثال: حتى يوم الخميس"', "إذا تركته فارغًا يظهر تاريخ الانتهاء تلقائيًا.") + field("fNoteEn", "السطر نفسه بالإنجليزية", of && of.noteEn || "", 'maxlength="40" dir="ltr"') + "</div>" +
      check("fShow", "ظاهر في المنيو", "أوقفه إذا كان الصنف غير متوفر حاليًا", !it.off) +
      check("fFeat", "طبق مميز", "يظهر في أعلى المنيو بصورة كبيرة", menu.featured.indexOf(it.id) > -1),
      {
        save: function () {
          var p = num(val("fP")), op = null, hasOffer = $("fOffer").checked, until = val("fUntil");
          if (!val("fAr")) return fail("fAr", "اكتب اسم الصنف بالعربية.");
          if (p === null) return fail("fP", "اكتب السعر رقمًا أكبر من صفر، مثل 45 أو 12.5.");
          if (hasOffer) {
            op = num(val("fOp"));
            if (op === null || op >= p) return fail("fOp", "سعر العرض يجب أن يكون رقمًا أقل من السعر الأصلي (" + p + ").");
            if (L.expired(until)) return fail("fUntil", "تاريخ انتهاء العرض مضى. اختر تاريخًا قادمًا.");
          }
          var x = { id: it.id || newId("i"), ar: val("fAr"), en: val("fEn"), dar: val("fDar"), den: val("fDen"), p: p, img: it.img };
          if (!$("fShow").checked) x.off = 1;
          if (hasOffer) { x.offer = { p: op }; if (until) x.offer.until = until; if (val("fNote")) x.offer.note = val("fNote"); if (val("fNoteEn")) x.offer.noteEn = val("fNoteEn"); }
          var where = $("fCat").value.split("|"), pos = +$("fPos").value, feat = $("fFeat").checked;
          return edit(function (n, key) {
            if (key) x.img = key;
            var old = find(n, x.id); if (old) old.g.items.splice(old.i, 1);
            n.categories.filter(function (c) { return c.id === where[0]; })[0].groups[+where[1]].items.splice(pos, 0, x);
            var fi = n.featured.indexOf(x.id);
            if (feat && fi < 0) n.featured.push(x.id);
            if (!feat && fi > -1) n.featured.splice(fi, 1);
          }, (id ? "تم تعديل: " : "تمت إضافة: ") + x.ar, ed.photo);
        },
        remove: id ? function () {
          ask("حذف «" + it.ar + "» من المنيو؟", "حذف الصنف").then(function (y) {
            if (y) run(edit(function (n) {
              var o = find(n, id); o.g.items.splice(o.i, 1);
              n.featured = n.featured.filter(function (f) { return f !== id; });
            }, "تم حذف: " + it.ar));
          });
        } : null
      });
    function positions() {
      var w = $("fCat").value.split("|");
      var g = menu.categories.filter(function (c) { return c.id === w[0]; })[0].groups[+w[1]];
      var others = g.items.filter(function (x) { return x.id !== it.id; }), sel = r && g === r.g ? r.i : others.length;
      $("fPos").innerHTML = '<option value="0">الأول في القسم</option>' + others.map(function (x, i) { return '<option value="' + (i + 1) + '">بعد: ' + esc(x.ar) + "</option>"; }).join("");
      $("fPos").value = String(sel);
    }
    positions(); $("fCat").addEventListener("change", positions);
    var sync = function () { $("offerBox").hidden = !$("fOffer").checked; };
    sync(); $("fOffer").addEventListener("change", sync);
  }
  $("addItem").addEventListener("click", function () { editItem(null); });

  function editOffer(id) {
    var o = id ? offerOf(menu, id) : { id: "", ar: "", en: "", dar: "", den: "", p: "", until: "", img: false };
    openEditor(id ? "تعديل العرض" : "إضافة عرض",
      photoField(o) + field("oAr", "عنوان العرض بالعربية", o.ar, 'maxlength="80" placeholder="مثال: وجبة عائلية لأربعة أشخاص"') + field("oEn", "العنوان بالإنجليزية (اختياري)", o.en, 'maxlength="80" dir="ltr"') +
      area("oList", "محتويات العرض", o.list, false, "2 طبق أرز بخاري\n1 دجاج مشوي كامل\n3 مشروبات غازية\nسلطة ومقبلات", "اكتب كل صنف في سطر، والعدد في أول السطر. بدون عدد يظهر 1. تظهر كقائمة عند فتح العرض.") +
      area("oListEn", "المحتويات بالإنجليزية (اختياري)", o.listEn, true, "2 Bukhari rice\n1 Whole grilled chicken") +
      area("oInfo", "ملاحظات العرض (اختياري)", o.info, false, "العرض شامل الضريبة\nلا يشمل التوصيل", "تظهر تحت محتويات العرض.") + area("oInfoEn", "الملاحظات بالإنجليزية (اختياري)", o.infoEn, true) +
      area("oDar", "وصف قصير على الكارت (اختياري)", o.dar) + area("oDen", "الوصف بالإنجليزية (اختياري)", o.den, true) +
      '<fieldset class="seg"><legend>طريقة عرض السعر</legend>' +
      '<label><input type="radio" name="oMode" id="oDirect"' + (o.was ? "" : " checked") + "><span>سعر مباشر</span></label>" +
      '<label><input type="radio" name="oMode" id="oInstead"' + (o.was ? " checked" : "") + "><span>سعر بدلًا من سعر</span></label></fieldset>" +
      '<div class="two">' + field("oP", "سعر العرض (ر.س، اختياري)", o.p || "", 'inputmode="decimal"') + '<div id="wasBox">' + field("oWas", "بدلًا من (السعر قبل العرض)", o.was || "", 'inputmode="decimal"') + "</div></div>" +
      '<div class="two">' + field("oUntil", "آخر يوم للعرض (اختياري)", o.until || "", 'type="date"') + field("oNote", "سطر تحت السعر (اختياري)", o.note || "", 'maxlength="40" placeholder="مثال: حتى يوم الخميس"', "إذا تركته فارغًا يظهر تاريخ الانتهاء تلقائيًا.") + field("oNoteEn", "السطر نفسه بالإنجليزية", o.noteEn || "", 'maxlength="40" dir="ltr"') + "</div>",
      {
        save: function () {
          var p = val("oP") ? num(val("oP")) : 0, until = val("oUntil");
          if (!val("oAr")) return fail("oAr", "اكتب عنوان العرض بالعربية.");
          if (p === null) return fail("oP", "اكتب السعر رقمًا أكبر من صفر، أو اتركه فارغًا.");
          var was = 0;
          if ($("oInstead").checked) {
            if (!p) return fail("oP", "اكتب سعر العرض.");
            was = num(val("oWas"));
            if (was === null || was <= p) return fail("oWas", "السعر قبل العرض يجب أن يكون رقمًا أكبر من سعر العرض (" + p + ").");
          }
          if (L.expired(until)) return fail("oUntil", "تاريخ انتهاء العرض مضى. اختر تاريخًا قادمًا.");
          var x = { id: o.id || newId("o"), ar: val("oAr"), en: val("oEn"), dar: val("oDar"), den: val("oDen"), img: o.img };
          if (p) x.p = p; if (was) x.was = was; if (until) x.until = until; if (val("oList")) x.list = val("oList"); if (val("oListEn")) x.listEn = val("oListEn"); if (val("oInfo")) x.info = val("oInfo"); if (val("oInfoEn")) x.infoEn = val("oInfoEn"); if (val("oNote")) x.note = val("oNote"); if (val("oNoteEn")) x.noteEn = val("oNoteEn"); if (o.off) x.off = 1;
          return edit(function (n, key) {
            if (key) x.img = key;
            var i = n.offers.map(function (y) { return y.id; }).indexOf(x.id);
            if (i > -1) n.offers[i] = x; else n.offers.unshift(x);
          }, (id ? "تم تعديل العرض: " : "تمت إضافة العرض: ") + x.ar, ed.photo);
        },
        remove: id ? function () {
          ask("حذف العرض «" + o.ar + "»؟", "حذف العرض").then(function (y) {
            if (y) run(edit(function (n) { n.offers = n.offers.filter(function (z) { return z.id !== id; }); }, "تم حذف العرض: " + o.ar));
          });
        } : null
      });
    var sync = function () { $("wasBox").hidden = !$("oInstead").checked; };
    sync(); $("oDirect").addEventListener("change", sync); $("oInstead").addEventListener("change", sync);
  }
  $("addOffer").addEventListener("click", function () { editOffer(null); });

  /* ---------- Theme, trial reset, start ---------- */
  $("themeBtn").addEventListener("click", function () {
    var cur = document.documentElement.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    var next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next); store("andrea-theme", next);
  });
  $("demoReset").addEventListener("click", function () {
    ask("مسح كل تعديلات التجربة والرجوع للمنيو الأصلي؟", "مسح التعديلات").then(function (y) {
      if (!y) return;
      clearDemo(); store(DRAFT, null); photos = {};
      load().then(function () { draw(); toast("رجع المنيو الأصلي"); });
    });
  });

  window.addEventListener("hashchange", function () { if (/[#&]k=|^#setup$/.test(location.hash)) boot(); });
  boot();
})();
