# Pencil Sketcher

Turn a photo into a pencil sketch. Everything runs in the browser, and nothing is uploaded.

Live demo: https://marialancy.github.io/pencil-sketcher/

## Features

- Drop, choose or paste a JPG, PNG or WebP photo
- Live before/after split: hover and click to pin on desktop, drag on touch, range input for keyboard
- Pencil strength, line softness, paper tone, ink colour and paper grain
- Full-resolution PNG download and copy to clipboard (where the browser supports it)
- Light and dark theme, keyboard accessible, respects reduced motion

## How it works

1. Convert to grayscale
2. Invert it
3. Blur the inverted copy
4. Colour dodge: `v = min(255, 255 * gray / max(1, 255 - blurred))`
5. Gamma curve: `pow(v / 255, 1 + strength / 4)`, then map to the ink and paper colours

The maths lives in [`src/core/sketch.ts`](src/core/sketch.ts) as pure functions on typed arrays. A Web Worker
([`src/worker/`](src/worker)) runs it so the page never freezes. The preview uses a copy scaled to 1600px on
its long edge. The download runs the same steps on the original photo (capped at 6000px on the long edge to stay
within browser memory). The blur radius scales with image size, so the preview and the download look alike.

## Develop

```sh
npm install
npm run dev        # local dev server
npm test           # unit tests (Vitest)
npm run build      # type check, then production build into dist/
npm run preview    # serve the production build
```

Requires Node 20 or newer.

## Project layout

```
src/
  core/      pure sketch functions, palette, unit tests
  worker/    worker, typed client, message types
  image/     decoding and loading, download and clipboard export
  ui/        compare slider, controls, theme, step diagrams
  styles/    global.css
public/      sample photo, favicon, Open Graph image
```

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes `dist/` to GitHub Pages.
In the repository settings, set Pages to use GitHub Actions as its source. The Vite `base` is
`/pencil-sketcher/`, so the repository must be named `pencil-sketcher`.

## Credits

The sample photo is a generated image. Fonts (Fraunces, Inter, JetBrains Mono, Caveat) are bundled through
Fontsource under the SIL Open Font License.
