# WAV PHONE

A retro pocket phone in a single web page: a 240×320 pixel LCD with switchable phone skins
(Auto / Black / Pearl / Nokia Classic / Windows Mobile / iPod / iPhone), games, a retro camera and a paint app.

**Apps:** Camera · Paint · Sky Tower · Trio Town · 2048 · Block Puzzle · Melon Merge · Gold Miner · Settings

## Melon Merge tools

Every point you score is also banked as a spendable point (saved on the phone, carried over between games). Spend them on tools from the bar at the top of the crate: **Swap** 20, **Shake** 50, **Hammer** 80 (smash one fruit), **Magic** 150 (grow one fruit a size).

## Camera filters

- **DEFAULT** - the original look. Photos 1200×1600, video 240×320 at 12 fps.
- **DREAMY** - soft focus, blue-violet halo around highlights, fine grain that grows in dark scenes. Photos and video 480×640, video 18 fps.
- **CX70** - early camera-phone CMOS: horizontal smear, grey highlights, bloom. Photos and video 480×640, video 18 fps.

Press the green call key (or tap the bottom of the viewfinder) to switch filters. DREAMY and CX70 render with WebGL.

DREAMY and CX70 need `dcf-luts.js` next to `index.html`. While it downloads, the label reads `< DREAMY LOADING >` and the plain picture is shown. If the label switches back to DEFAULT with the message **FILTER FILE MISSING**, the file is not on the server (or an old copy is cached): upload it again and change `VERSION` in `sw.js`.

## Publish with GitHub Pages

1. Create a new repository and upload everything in this folder (keep the `icons/` folder and the `.nojekyll` file).
2. In the repository go to **Settings → Pages**, set **Source** to *Deploy from a branch*, choose `main` and `/ (root)`, then **Save**.
3. After a minute the site is live at `https://<your-name>.github.io/<repo-name>/`.

## Install on iPhone

Open the site in **Safari → Share → Add to Home Screen**. It launches full screen and works offline after the first visit.

## Updating

When you upload a new `index.html`, also change `VERSION` in `sw.js` (e.g. `wavphone-v2`) so installed copies pick up the update.

## Files

| File | Purpose |
|---|---|
| `index.html` | The whole app (HTML, CSS and JavaScript in one file) |
| `dcf-luts.js` | Colour tables for the DREAMY and CX70 camera filters, loaded when the Camera opens |
| `manifest.webmanifest` | Home-screen name, colours and icons |
| `sw.js` | Offline cache |
| `icons/` | App icons (192, 512, Apple touch icon) |
| `.nojekyll` | Tells GitHub Pages to serve files as-is |

The camera needs HTTPS (GitHub Pages provides it) and camera permission in Safari.
