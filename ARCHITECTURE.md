# XIFAN — Architecture (Senior AAA roadmap, Step 1 + 2)

Stack decision: **Three.js on the web** (existing XIFAN). Zero build step,
static deploy on Vercel, plays on phone / tablet / desktop. All code, city,
names and art are original — no GTA assets, code, or branding.

## Folder layout

```
xifan-game/
  index.html            shell, HUD, menus, settings (incl. colour grade)
  style.css             HUD + touch controls + grade/grain/vignette overlays
  game.js               composition root: scene build, render loop, input, UI
  src/
    core/state.js       XIFAN namespace, math, event bus, GameState contract
    character/controller.js   player movement integration (pure logic)
    vehicle/vehicle.js        arcade vehicle model + door enter/exit points
    traffic/traffic-ai.js     lane traffic perception/braking/recycling
    world/streaming.js        spatial registration + distance culling
    wanted/wanted-system.js   heat level, decay, police count
  ARCHITECTURE.md       this file
  manifest.webmanifest  PWA install metadata + icons/
  service-worker.js     offline app-shell cache
  pwa.js                install prompt + iOS instructions
```

Modules are classic scripts loaded before `game.js`, attaching to the
`window.XIFAN` namespace. Pure-logic modules have **no Three.js or DOM
dependency**, so they are unit-testable in Node (verified headlessly) and
can later move to ES modules / TypeScript without changing interfaces.

## Interfaces

| Module | Interface | Owns |
|---|---|---|
| `XIFAN.Math` | `clamp, lerp, damp, angleDelta, dist2` | shared math |
| `XIFAN.Events` | `on(name,fn)`, `emit(name,data)` | decoupled signals (`wanted:changed`) |
| `XIFAN.Character` | `create() → state`, `step(state,input,camYaw,dt)` | accel smoothing, turn, sprint, jump/gravity, walk phase |
| `XIFAN.Vehicle` | `step(state,input,dt,opts)`, `doorPoint(pos,heading,side)` | speed/steer model, boost, handbrake, grip falloff |
| `XIFAN.TrafficAI` | `decide(car,playerPos,dt) → speed`, `wrap(car,half)` | perception braking, edge recycling |
| `XIFAN.WorldStreaming` | `new (cell)`, `register(obj)`, `update(pos,radius,dt)`, `radiusFor(quality)` | 2 Hz distance culling of buildings |
| `XIFAN.WantedSystem` | `add(S,n)`, `step(S,nearPolice,dt) → decayed`, `policeCount(S,max)` | stars 0–5, heat decay |

`GameState` (single source of truth in `game.js`): playing/paused,
`mode: foot|enter|car|exit`, money/hp/armour, wanted, time of day,
quality, colour grade, effects, densities, gyro/sound/shadows/rain.

## What Step 1 + 2 delivered

1. **Modular split** — character, vehicle, traffic, wanted, streaming and
   core extracted from the monolith; `game.js` is now the composition root
   (scene/art building, render loop, input, HUD) calling module interfaces.
2. **Player controller** — acceleration smoothing (damped velocity), camera-
   relative turning, sprint, **jump + gravity**, walk-cycle phase from speed.
3. **Vehicle enter/exit** — animated sequence: walk to the driver door,
   door panel swings open, settle in/out (0.45 s), input locked mid-anim.
4. **World streaming (v1)** — buildings registered in a streamer, culled
   beyond a quality-scaled radius (240–600 m) at 2 Hz, zero per-frame allocs.
5. **Blended 3D art** — gradient sky + drifting clouds, sun/moon glow,
   wet reflective-look roads with neon puddles, detailed facades
   (shopfronts, awnings, AC units, balconies), original canvas-texture
   billboards/posters, benches/planters/cones/hydrants, palm/pine/canopy
   trees, detailed hero car + character, crash sparks, dust/fireflies,
   rain, fog, and landmarks: ferris wheel, fountain, X statue, arched bridge.
6. **Colour grading** — ACES filmic tone mapping, exposure by time of day,
   saturation/contrast/brightness + soft-light tint + vignette + animated
   film grain, with Settings presets: **Neon Night, Golden Hour,
   Cinematic, Vivid**. Low quality reduces filter/grain for mobile perf.

## Performance rules (mobile-first)

- Instancing for dashes, crosswalks, puddles, lamp poles/bulbs.
- Fake bloom (additive glow sprites) instead of post-processing passes.
- Quality scaling: pixel ratio, shadows, fog/streaming radius, and
  visibility of FX/detail/cloud groups; touch devices default to Low.
- No per-frame allocations in hot loops; particle pools are preallocated.

## Roadmap (next steps)

- **Step 3 — World**: chunked async build/dispose, LOD buildings, interior
  shells, road graph with intersections/signals, minimap fog-of-war.
- **Step 4 — AI**: traffic routes + lane changes, ped navmesh-lite,
  police tactics (roadblocks, PIT), mission scripting DSL.
- **Step 5 — Rendering**: optional bloom/SSAO pass on High/Ultra,
  cascaded shadows, PBR texture sets, day/night light probes.
- **Step 6 — Systems**: save/profile (localStorage), economy/shops,
  garage + vehicle ownership, weather fronts, photo mode.
- **Step 7 — Platform**: ES modules + TypeScript, asset pipeline,
  gamepad, optional multiplayer relay. (PWA install: done.)

## Honest limits

Stylised low-poly browser sandbox with simple AI and arcade physics —
not GTA V photorealism, story campaign, or multiplayer. Architecture is
structured so each system can deepen without rewriting the others.

## RAGE-like layers → XIFAN (Three.js) equivalents

We cannot use Rockstar's proprietary RAGE engine, assets, or tools. This is
the honest web equivalent of each layer:

| Layer (AAA console) | XIFAN equivalent |
|---|---|
| Core engine (RAGE) | Three.js (WebGL) + modular `src/` systems, composition root `game.js` |
| Runtime languages (C++/HLSL/Assembly) | JavaScript + GLSL via Three.js shaders/materials, ACES tone mapping |
| World streaming (NVMe + Simulation LOD) | `src/world/streaming.js` distance culling (240–600 m by quality) + instancing; service-worker cache for instant repeat loads |
| Graphics/upscaling (hybrid RT + PSSR) | PBR-ish standard/physical materials (clearcoat paint, reflective glass), procedural canvas textures + bump, fake neon-city cubemap env reflections, sun/halo sky shader, soft shadow map + blob contact shadows, fake bloom, fog, ACES + colour-grade presets, speed FOV/streaks; quality presets scale pixel ratio/shadow size/anisotropy/env intensity/fog/detail (no ray tracing) |
| Physics/animation (Euphoria-style) | Arcade vehicle model `src/vehicle/`, character controller `src/character/`, simple collision/sparks (no ragdoll yet) |
| 3D art & MoCap (Maya/Houdini) | Procedural geometry + original canvas-texture billboards/posters, generated icons |
| Internal tools (Python/C#) | Node syntax/headless module tests, Python icon generation |
| Version control (Perforce + Git) | Git + GitHub (small text assets, no binary locking needed) |
| Platforms (console) | One PWA: phone, tablet, Mac, Windows, web — same URL |

## Install XIFAN as an app (PWA)

Live: https://xifan-game.vercel.app — or tap **⬇ Install App** in the menu.

- **Android (Chrome/Edge):** open link → menu ⋮ → **Install app** → Install.
- **iPhone/iPad (Safari):** open link → **Share ⬆** → **Add to Home Screen** → Add.
- **Windows (Chrome/Edge):** open link → install icon in address bar, or menu ⋯ → **Apps → Install XIFAN**.
- **Mac (Chrome/Edge):** same as Windows. **Mac Safari:** **File → Add to Dock**.
- **Web (no install):** just open the link and press PLAY.

Installed app runs full-screen/standalone, landscape, with its own XIFAN
icon, and the app shell is cached for offline repeat launches (first load
needs internet for Three.js CDN, which is then cached too).
