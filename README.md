# Keychain Designer

Design multi-color 3D-printable name keychains in the browser and export a 3MF
with each color assigned to a print head (Flashforge Creator 5 / Flash Studio).

Static site: upload every file in this folder (index.html, fonts/, lib/) to any
web host, such as GitHub Pages or Netlify. No server code needed.

Credits: fonts from Fontsource (SIL Open Font License); three.js, opentype.js,
fflate (MIT); earcut (ISC); Clipper (Boost).

## Editing

- `src/keycore.js` builds the tag shapes and writes the 3MF (also runs in Node).
- `src/head.html` / `src/tail.html` are the page layout and the 3D view.
- `src/fonts.json` lists the fonts in the menu.
- Run `./build.sh` to rebuild `index.html` after editing.
- `src/test.js` builds test tags in Node (`npm i opentype.js clipper-lib earcut fflate` plus the Fontsource font packages).

## Badge Designer (`badge/`)

Upload a photo, place it on the back of a badge holder, erase the background, add a
name, and save a four-color 3MF project (Creator 5, PETG) or a real-photo sticker.
Everything runs in the browser; photos are not sent anywhere.

- `badge/badgecore.js` turns the photo into four print colors, then flat inlays, then the 3MF.
- `badge/app.js` / `badge/index.html` are the page. It shares `lib/`, `fonts/` and `src/keycore.js`.
- `badge/holders.json` holds the badge holder shapes and print settings. It is not in this
  repo because the repo is public, and the page needs it to run.
- `badge/pack.sh` makes a stand-alone copy in `badge/dist`.

Credits: U2-Net (Apache 2.0) background model; ONNX Runtime Web (MIT).

## Taking orders

`order/config.js` holds the shop name and the order inbox address. While `orderUrl` is empty
the pages are the owner's tools (Save buttons). Once it is set, customers get **Send my design**
instead. Add `?preview` to a page address to see the customer version, or `?owner` for the tools.

`server/Code.gs` is the order inbox, a Google Apps Script web app. It checks each order, builds
the 3MF, saves it in the "Badge Orders" or "Keychain Orders" Drive folder and emails the owner.
It reads the holder shapes from `badge-private.json` in the owner's Drive; that file is never
in this repo, and the customer page only carries the outline of the badge back.
