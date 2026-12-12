# Facewavee Pro

A GPU-accelerated portrait retouching web app. It is fully static: no server, no build step. It is designed for GitHub Pages and for iPhone/iPad Safari.
All processing happens in the browser with WebGL. Photos are never uploaded.

## Deploy to GitHub Pages
1. Create a repository and upload **everything in this folder** to the repository root, keeping the folder structure: `index.html`, `css/`, `js/`, `icons/`, `manifest.webmanifest`, `sw.js`.
2. Go to Settings → Pages → Source: *Deploy from a branch* → `main` / `(root)` → Save.
3. Open `https://<user>.github.io/<repo>/`.
4. On iPhone: in Safari, tap Share → *Add to Home Screen*. It then runs full-screen like an app and works offline.

> The app uses ES modules, so it must be served over http(s). Opening `index.html` directly with `file://` will not work.
> To test locally, run `python3 -m http.server` in this folder and open `http://localhost:8000`.

## Tools (bottom toolbar order)
| Tool | What you get |
|---|---|
| Reshape | Reshape · Refine · Expand · Shrink · Restore — default size 100 %, strength 20 % |
| Smooth | Smooth · Smoother · Erase — default strength 30 % |
| Details | Details · Erase |
| Patch | Tap a blemish to patch it · drag the circles · pinch/twist to resize/rotate · tap the patch to mirror · default edge softness 80 % |
| Whiten | Whiten · Erase |
| Tones | 24 colours, Light / Shade · Picker (or long-press) · Fill / Clear · Erase |
| Red Eye | Red Eye · White Eye |
| Filters | **Lens** (34) · **Light** (13) · **Texture** (13) · **Retro** presets (17) · **Gel · NTSC · CRT · LED · Bloom · Noise · Angle · Adjust** (all parameters from the retro editor, same 0–100 scale and defaults) · Brush / Erase for local filtering |
| Frames | 18 Classic + 12 Artistic · 12 colours · paper texture |
| Crop | Free / Original / 1:1 / 4:3 / 3:2 / 16:10 / 16:9 / 2.35:1 · rotate · flip · straighten |

Hold the compare button at the top to see the original photo.

## Using it on a phone
* One finger paints or adjusts with the current tool; two fingers zoom and move the photo; double-tap zooms in or back to fit.
* Each tool keeps its controls in one place: options at the top, a single slider (tap the labels to choose Size / Strength / etc.; tap the number to reset), small action buttons, and the modes between ✕ and ✓.
* In Filters, pick a category, then **swipe sideways on the photo** to change the selected amount or parameter.
* No intro screens. Menu → Gestures shows a short gesture guide if you need it.

## Install as an app (PWA)
iPhone: open the site in Safari → Share → **Add to Home Screen**. It then opens full-screen and works offline.
Android / Chrome: Menu → **Install app** (or Facewavee menu → Install App).
After an update, the new version loads the next time the app is opened.

## Saving to the iPhone photo library
Tap Share → **Save to Photos** → choose **Save Image** in the system share sheet.
You can also long-press the preview picture in the save sheet and choose *Save to Photos*.
