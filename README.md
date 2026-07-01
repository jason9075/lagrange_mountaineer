# Lagrange Mountaineer

An interactive Three.js visualization that builds geometric intuition for the
**method of Lagrange multipliers**. Pick a terrain `f(x, y)` and a route
`g(x, y) = 0`, press **Go**, and a little hiker climbs the constraint curve and
plants a flag at every constrained extremum — the exact points where the
gradients `∇f` and `∇g` become parallel (`∇f = λ∇g`).

The math lives entirely on the `(x, y)` plane; the scene layer is the only place
it is mapped into 3D world space, so the solver stays independent of the
rendering.

## Features

- **Independent terrain / route selection** — mix any height field with any
  constraint curve.
- **Analytic gradients** — every preset ships hand-written closed-form
  gradients, so the `∇f` / `∇g` arrows are exact, not numerically estimated.
- **Sequential flag planting** — when a route has several critical points, the
  hiker visits each in turn. **Red** flags mark high points (local maxima),
  **blue** flags mark low points (local minima).
- **Hover a flag** for its details: type, point, `f` value, the Lagrange
  multiplier `λ`, and the parallelism score. Hovered flags glow.
- **Degenerate-case handling** — when `f` is constant along the route (e.g.
  `f = 0.3(x²+y²)` on `x²+y² = 4 ⇒ f ≡ 1.2`), there is no unique extremum, so
  the app explains this instead of forcing a meaningless flag.
- **HDR image-based dome light** — a spring outdoor panorama lights the scene
  (IBL) and serves as the sky.
- **On-screen formulas** — the current `f` and `g = 0` are rendered with KaTeX
  in the top-left corner.
- **Math modal** (💡) — an explanation of the multiplier method with an
  English / Traditional-Chinese toggle.

## Tech stack

- [Three.js](https://threejs.org/) — rendering (terrain height-field, ribbon
  trail, gradient arrows, HDR environment)
- [lil-gui](https://lil-gui.georgealways.com/) — control panel
- [KaTeX](https://katex.org/) — formula rendering
- [Prism.js](https://prismjs.com/) — code highlighting in the modal
- [Vite](https://vitejs.dev/) — dev server & bundler
- [Nix flake](https://nixos.wiki/wiki/Flakes) + [just](https://github.com/casey/just)
  — reproducible dev environment and task automation

All packages are installed via npm; there are no CDN or import-map dependencies.

## Getting started

Enter the dev shell (Node 22, Bun, just), install dependencies, and run the dev
server:

```sh
direnv allow        # or: nix develop
just install        # npm install --ignore-scripts (skips esbuild's noexec postinstall)
just dev            # Vite dev server → http://localhost:8080
```

> On NixOS the home partition is often mounted `noexec`, so native binaries
> (esbuild, `.node` addons) cannot run in place. `scripts/fix-noexec.cjs` copies
> them to `/tmp` before execution; the `just`/npm scripts wire it in for you.

## Build & deploy

```sh
just build          # optimized production build → dist/
just preview        # serve the production build on :8080
```

Pushing to the `main` branch triggers the GitHub Actions workflow
(`.github/workflows/deploy.yml`), which builds the site and deploys it to
GitHub Pages.

> `vite.config.js` sets `base` to `/lagrange_mountaineer/` for production. If
> your repository name differs, change it to `'/<repo-name>/'`.

## Controls

| Control | Effect |
| --- | --- |
| **Terrain (f)** | Choose the height field. |
| **Route (g = 0)** | Choose the constraint curve. Changing terrain or route never moves the camera. |
| **Height Scale** | Vertical exaggeration of the terrain (0.1 – 1.0). |
| **Visibility** | Toggle hiker, flags, `∇f` / `∇g` arrows, contour lines, the constraint path, and transparent terrain. |
| **Go / Reset / Pause** | Start the climb, return to the spawn point, or pause the animation. |
| **💡** | Open the math explanation modal. |

Transparent terrain is handy for keeping the gradient arrows visible where they
dip below the surface. Drag to orbit; the view is always in orbit mode.

## Project structure

```
src/
├── main.js                    # orchestrator: UI ↔ scene ↔ animation + math modal
├── presets.js                 # TERRAINS (f) and ROUTES (g) data + combinePreset()
├── math/
│   ├── gradient.js            # norm / cross / parallel score / constraint projection
│   ├── curveSampler.js        # marching squares + stitching of g = 0
│   └── constraintSolver.js    # find & classify critical points, detect degeneracy
├── scene/
│   ├── coords.js              # single math→world coordinate mapping
│   ├── terrain.js             # coloured height-field mesh
│   ├── contour.js             # contour lines hugging the surface
│   ├── constraintPath.js      # flat rectangular trail ribbon
│   ├── hiker.js               # the walker
│   ├── flag.js                # summit / basin flag (colour + hover glow)
│   ├── vectorArrows.js        # ∇f / ∇g arrows
│   └── camera.js              # perspective camera + OrbitControls
└── ui/
    ├── controlPanel.js        # lil-gui panel
    └── presetSelector.js      # dropdown option helpers
```

## License

[MIT](./LICENSE) © 2026 Jason Kuan ([jason9075](https://github.com/jason9075))
