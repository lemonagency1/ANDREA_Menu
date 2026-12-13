/* Live menu data — shared by the menu and the dashboard.
   The dashboard publishes assets/data/menu.json (and photos in assets/img/u/)
   to this same GitHub repository; guests read those static files.
   Trial mode: changes made on a computer that is not connected to GitHub are
   kept in that browser's localStorage only. */
(function () {
  "use strict";
  var DEMO_MENU = "andrea-demo-menu", DEMO_IMG = "andrea-demo-img-";
  // site root, worked out from this script's own address (the dashboard is one folder deeper)
  var ROOT = new URL("../../", document.currentScript.src).href;
  var FILE = "assets/data/menu.json";

  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function valid(m) { return !!(m && Array.isArray(m.categories) && m.categories.length && Array.isArray(m.featured)); }

  /* → the published menu, or null when the dashboard has not published yet */
  function get() {
    var d = ls(DEMO_MENU);
    if (d) try { d = JSON.parse(d); if (valid(d)) return Promise.resolve(d); } catch (e) {}
    var early = window.MENU_EARLY; window.MENU_EARLY = null; // request already started by index.html
    return (early || fetch(ROOT + FILE + "?t=" + Math.floor(Date.now() / 10000), { cache: "no-store" })).then(function (r) {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("menu " + r.status);
      return r.json().then(function (m) { if (!valid(m)) throw new Error("bad menu"); return m; });
    });
  }

  /* photo key "p123.webp" + size ("t" thumb, "l" large) → repository path */
  function imgPath(key, size) { var i = key.lastIndexOf("."); return "assets/img/u/" + key.slice(0, i) + "-" + size + key.slice(i); }
  function img(key, size) { return ls(DEMO_IMG + key + "-" + size) || ROOT + imgPath(key, size); }

  /* dates are "YYYY-MM-DD" and run until midnight in Makkah (UTC+3) */
  function expired(until) { return !!until && Date.now() > Date.parse(until + "T23:59:59+03:00"); }
  /* active discount price of an item, or null */
  function discount(it) {
    var o = it.offer;
    return o && o.p > 0 && o.p < it.p && !expired(o.until) ? o.p : null;
  }
  /* {now, was} when a "now X instead of Y" price applies, else null:
     a discounted dish, or an offer saved with its price before the offer */
  function sale(o) {
    var d = discount(o);
    return d ? { now: d, was: o.p } : o.was > o.p ? { now: o.p, was: o.was } : null;
  }

  window.LIVE = {
    get demo() { return !!ls(DEMO_MENU); },
    get: get, img: img, imgPath: imgPath, valid: valid, expired: expired, discount: discount, sale: sale,
    FILE: FILE, DEMO_MENU: DEMO_MENU, DEMO_IMG: DEMO_IMG
  };
})();
