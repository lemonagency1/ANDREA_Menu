# Andrea Restaurant & Cafe — Digital Menu

Static, mobile-first QR menu (Arabic / English). No frameworks, no build step needed to host.

## Structure
```
index.html
favicon.png
assets/
  css/style.css
  js/app.js          # UI logic (sections, scroll-spy, dish sheet, search, language)
  js/menu-data.js    # AUTO-GENERATED menu data — do not edit by hand
  img/t/*.webp       # 360px thumbnails (list)
  img/m/*.webp       # 600px (featured carousel)
  img/l/*.webp       # 960px (dish details, loaded only on tap)
  img/logo.webp, mark.webp, icons
```

## Editing the menu
`dashboard/` is the admin page (add / edit / hide / delete dishes, prices, offers).
It opens from a private link (first-time setup: `dashboard/#setup`) and commits to this
repository: `assets/data/menu.json` (the live menu) and `assets/img/u/` (uploaded photos).
Never delete those two. Once `menu.json` exists, the steps below only change the
fallback copy (`menu-data.js`).

Prices, names and descriptions of that copy live in `../tools/build_menu.py` (outside this folder).
After editing, run from the project root:
```
python tools/build_menu.py          # data + images
python tools/build_menu.py --data   # data only (fast, e.g. price change)
python tools/stamp_version.py       # ALWAYS run before uploading changed css/js, photos or sw.js
python tools/trace_mark.py          # rebuild the animated A + fork loader (after a logo change)
python tools/fetch_fonts.py         # re-download the self-hosted Tajawal font (rarely needed)
```

## Hosting (GitHub Pages)
Push this folder's contents to a repo → Settings → Pages → deploy from branch (root).
