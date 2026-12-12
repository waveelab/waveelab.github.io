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

## Tools
| Tool | Modes / options |
|---|---|
| Whiten | Whiten · Erase · size · strength |
| Smooth | Smooth · Smoother · Erase (edge-preserving bilateral smoothing that keeps fine skin texture) |
| Details | Details · Erase (two-band sharpening on luminance only) |
| Reshape | Reshape · Refine · Expand · Shrink · Restore (mesh liquify: the photo is resampled only once, so repeated pushes don't blur it) |
| Patch | Tap to place target and source circles · drag · pinch to resize · twist to rotate · tap to mirror · automatic clean-skin source · colour-matched healing |
| Tones | 24-colour palette · Light / Shade · Picker (or long-press) · Fill / Clear · Erase |
| Red Eye | Red Eye · White Eye (pets) · tap to fix |
| Defocus | Defocus (lens disc blur with bokeh highlights) · Blur · Erase · blur amount |
| Filters | 34 lenses (curves + toning) × 13 lighting effects × 13 textures · swipe to set strength · rotate / flip · Brush / Erase for local filtering |
| Frames | 18 Classic + 12 Artistic frames · 12 colours · paper texture · shuffle |
| Crop | Free / Original / 1:1 / 4:3 / 3:2 / 16:10 / 16:9 / 2.35:1 (tap again for portrait) · rotate · flip · straighten |
| Compare | Before/after collage: Side by Side, Top & Bottom, Split, Diagonal, Inset, Cards · labels · white or black |

General features: brushes build up the longer you hold them still, a magnifier loupe while painting, two-finger zoom and pan, double-tap quick zoom, hold-to-compare, undo/redo inside every tool and across the whole history, export quality setting (JPEG 100 / 95 / 75), choice between recommended and maximum working size for large photos, first-run help cards, and offline support (PWA).

## Saving to the iPhone photo library
Tap Share → **Save to Photos** → choose **Save Image** in the system share sheet.
You can also long-press the preview picture in the save sheet and choose *Save to Photos*.
