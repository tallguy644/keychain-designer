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
