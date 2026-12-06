# Voxel Asteroids — Conversion Plan

Converting the 2D Pixi game **Covoids** (`D:\asteroids2\droids\asteroids`) into a 3D voxel game using
TypeScript, Three.js and Vite. The 2D project is the **functional blueprint** and is never modified.
Code is reused from **voxel-games** (`C:\voxel-game2\voxel-games`) wherever possible.

Status legend: ✅ decided · ❓ open (not yet decided) · 🔧 to build

**Current state:** project scaffolded (Vite 8, TypeScript 6, three 0.185.1 with matching `@types/three`, howler);
empty `src/` folders per §10; `src/main.ts` is a placeholder render. Models supplied (§5). Next: **Step 1** (§11).

---

## 1. Core concept ✅

- Same game as the 2D version: Asteroids plus a Centipede-style snake. When the snake's head is shot, the remaining
  tail segments break loose and become flocking "arrows" that hunt the player.
- Presented in 3D: voxel models seen from a **near-vertical top-down third-person camera**. They float above a
  **static voxel terrain** and cast shadows onto it.
- **The game plays on a 2D plane.** All simulation, movement and collision use two dimensions only (x, y). Height is
  purely visual (hover height, shadows, debris).

### Coordinate mapping
| Simulation (2D) | World (Three.js) |
|---|---|
| `x` | `x` |
| `y` (down the screen, as in Pixi) | `z` |
| — | `y` = height (hover height per asset) |
| `rotation` (radians, 0 = +x, clockwise on screen) | `mesh.rotation.y = -rotation` |

---

## 2. Tech stack ✅

- Vite + TypeScript + Three.js; howler for audio.
- Toolchain and versions match voxel-games, so ported modules compile unchanged.
- No lodash; use plain array methods.

---

## 3. Viewport and wrap-around ✅

- **Not full screen in play.** The visible play area is a fixed-aspect (3:2) window centred in the browser.
- **Full-screen canvas + opaque overlay with a hole** ✅. The WebGL canvas fills the browser window. An HTML overlay
  above it is opaque except for a centred 3:2 hole (CSS mask, even-odd `clip-path`, or bezel art with a transparent
  centre). The hole rectangle comes from voxel-games' `fitContain()`; the camera is placed so the W × H play rectangle
  lands exactly on the hole. The overlay can be decorative and carry the score and lives display.
  - On wider screens more hidden margin is visible under the overlay; terrain must extend at least as far as the hole
    plus the glow spread.
  - Cap the pixel ratio (about 1.5), since the canvas is window-sized rather than a fixed internal size.
  - Optional: limit drawing to the hole plus a glow border with `renderer.setScissor` if weak GPUs struggle.
- **Fixed world size:** play area `W × H` in world units (1024 × 768). Speeds don't depend on screen
  resolution.
- **The wrap edge is the visible window edge.** Objects never travel unseen.
- **Hidden margin:** the world (terrain, shadows) extends past the window on all sides, concealed by the frame. Margin
  ≥ largest object radius + shadow offset + perspective slack (about 120–150 units). **Derived from the models at
  build time**, not hard-coded.
- **Positions wrap with modulo:** `x = ((x % W) + W) % W` (same for y). This replaces the 2D direction-dependent edge
  checks.
- **Ghost rendering:** an object crossing an edge is drawn up to 3 extra times (horizontal, vertical, diagonal copy),
  offset by ±W / ±H. Ghosts are **render-only**: one game object, extra instances in the same instanced mesh. They copy
  rotation, scale, fade, tint and bulge. A ghost disappears when the object no longer overlaps the edge.
- **Shortest-path distances across the wrap** for flocking, player chasing and respawn checks:
  `wrapDelta(d, P) = d - P * Math.round(d / P)`.
- **Debris does not wrap.** It flies under the frame and fades.
- **Camera: perspective with a narrow field of view** ✅ (about 20–30°). Distance for a straight-down camera:
  `distance = (H/2) / tan(fov/2)` (H = 800 at 25° ≈ 1,800 units). Narrower = flatter, closer ghost match. An object
  leaving one edge shows a slightly different side than its ghost entering the other; the margin hides most of it.
- ✅ **Camera tilt: straight down, fov 60** (decided in Step 4). Any tilt makes the visible play area a **trapezoid** (the far edge covers more ground), so it can't
  match the rectangular wrap edge. Options:
  - **No tilt (straight down):** window edge = wrap edge exactly; depth comes from perspective and shadows.
  - **Tilt + trapezoid hole:** cut the overlay hole to the exact on-screen shape of the W × H rectangle at play height.
  Decide in Step 4 using a debug control for field of view and tilt.

---

## 4. Time and game loop ✅

- **Every `update(dt)` receives `dt` in seconds.** All movement is `velocity × dt`.
- **Fixed-timestep simulation, rendering at the display's own rate:** `STEP = 1/120`, frame time clamped to 0.1 s,
  accumulator loop, render with interpolation factor `acc / STEP`.
- Objects keep `pos`, `prevPos`, `rot`, `prevRot`. The renderer interpolates between them. Interpolation across the
  wrap edge uses `wrapDelta`, so nothing streaks across the screen.
- Extend voxel-games' `Time.ts` / `Engine.ts` with the accumulator (its comment already anticipates this).
- **No per-frame allocation:** mutable vectors; `addScaledVector`, not `new Victor(...)`.
- Simulation is kept separate from Three.js: game objects hold plain numbers; only renderers touch meshes.

### Conversion rules (2D per-frame → time-based)
- Value **added** per frame → rate × `dt`.
- Value **multiplied** per frame by `k` → `Math.pow(k, dt * 60)`.
- Frame **counter** → elapsed-seconds timer.
- Per-frame random chance `p` → `random() < 1 - exp(-rate * dt)`.

### Converted values (1 frame = 1/60 s)
| Value | 2D | Time-based |
|---|---|---|
| Asteroid speed big/med/small | 0.7 / 0.9 / 1.5 | 42 / 54 / 90 u/s |
| Asteroid spin big/med/small | 0.01 / 0.015 / 0.02 rad | 0.6 / 0.9 / 1.2 rad/s |
| Ship turn | 0.1 rad | 6 rad/s |
| Ship thrust | +0.5 per frame | 1800 u/s² |
| Ship max speed | 10 | 600 u/s |
| Ship drag (no thrust) | ×0.975 per frame | `Math.pow(0.975, dt*60)` |
| Ship stop threshold | 0.2 | 12 u/s |
| Rocket speed | 10 | 600 u/s |
| Rocket lifespan | 50 frames | 0.833 s |
| Rocket fade | frame-indexed `alphaVals` | curve of `(t/lifespan, alpha)` points |
| Fire cooldown | 10 | 0.167 s |
| Debris life | 100 frames | 1.667 s (superseded by DebrisSystem profiles) |
| Snake speed / turn | 2 / 0.02 rad | 120 u/s / 1.2 rad/s |
| Snake turn duration | 10–50 frames | 0.167–0.833 s |
| Snake bulge | 30 steps of 6° | 0.5 s, driven by `t/duration` |
| Bulge trigger | `random() > 0.997` per frame | rate ≈ 0.18/s |
| Arrow slowdown | ×0.985 per frame | `Math.pow(0.985, dt*60)` |
| Arrow speed floor / max | 2 / 1.8 | 120 / 108 u/s |
| Flocking steer force | 0.1 per frame | 360 u/s², `v += steer * dt` |

### Snake redesign ✅
The 2D snake is a frame-based delay line (each segment replays the head's position from 12 frames earlier), which
breaks with time-based updates. Instead:
- The head records a trail of points: unwrapped position, rotation, bulge scale and total distance travelled.
- Segment *n* is placed `n × spacing` behind the head along the trail (interpolated). `spacing` is **derived from the
  tail model size** (2D value: 24 units).
- Trail points are dropped beyond the snake's length. Each segment's position is wrapped only when placed.
- When a tail segment is shot, the segment behind it becomes a head and starts its own trail.
- The bulge travels down the body because it is stored in the trail.

---

## 5. Assets: `.vox` is the single source of truth ✅

- **No `shapes.json`.** All size and shape data (mesh, collision footprint, radius, margin, snake spacing, respawn
  distance, muzzle point) is **generated from the `.vox` models after loading and before the game starts**, behind the
  preload curtain.
- Gameplay tuning that can't come from a model (speeds, scores, lifetimes, `hitboxScale`, hover height) lives in typed
  `src/config/constants.ts`.
- **Attach points** (e.g. ship muzzle) are marked with a reserved palette index (e.g. 255). The build step records
  their position and leaves them out of the mesh and footprint.
- **One model per `.vox` file** (`VoxParser` reads only the first model).
- **Up axis:** MagicaVoxel is Z-up. Convert every model with one convention (as `toBossSpace()` in voxel-games does);
  otherwise footprints flatten along the wrong axis.
- Model forward direction = +x (nose), origin = bounding-box centre.
- **Asteroids only spin about the vertical axis** (an optional visual-only wobble is fine), so one top-down footprint
  stays valid.
- Model shapes and sizes may change freely; everything derived updates automatically.

### Authoring checklist
| Rule | Why |
|---|---|
| One model per `.vox` file | `VoxParser` reads only the first model |
| Top-down outline in MagicaVoxel's X/Y plane; height is MagicaVoxel Z | Footprints flatten along the up axis; code converts to Three.js Y-up |
| Nose points along MagicaVoxel +X | Forward = +x in the simulation |
| Origin = bounding-box centre | Rotation and collision use that centre |
| Same voxel size for every model (no in-game scaling) | Consistent voxel-art look |
| Muzzle marker: palette index 255, one voxel, not used elsewhere | Removed from mesh and footprint |
| No thin parts under ~3 voxels on fast-moving objects | Fastest pair closes ~2.3 voxels per 120 Hz step |
| Concave shapes and holes are fine | Footprint test handles them |
| Terrain tiles are 32 × 8 × 32 voxels (80 × 80 units at 2.5 u/voxel) | voxel-games chunk code expects that size |

### Supplied models ✅ (in `public/assets/vox/`)
`ship.vox`, `rocket.vox`, `asteroid-big-1.vox`, `asteroid-medium-1.vox`, `asteroid-small-1.vox`, `snake-head.vox`,
`snake-tail.vox`, `snake-arrow.vox`, `terrain/tile0.vox`.
Naming for future files: `asteroid-<big|medium|small>-<n>.vox`, `terrain/<name><n>.vox`. Contents not yet verified;
the Step 2 model viewer checks sizes, orientation and the muzzle marker.

### Asset list
| # | Asset | 2D size (px) | Approx. voxels | Notes |
|---|---|---|---|---|
| 1 | Player ship | 20 | ~8×8×3 | Consider making it larger. Blue `0x5555ff`. Has a muzzle marker. |
| 2 | Player rocket | 16 | ~6×1×1 | Glowing (bloom layer). |
| 3 | Big asteroid (2–3 variants) | 125 | ~50×50×20 | |
| 4 | Medium asteroid (2–3 variants) | 62 | ~25×25×10 | Same voxel size as big — separate models, not scaled. |
| 5 | Small asteroid (2–3 variants) | 31 | ~12×12×6 | Up to 48 live at once. |
| 6 | Snake head | 50 | ~20×20×6 | |
| 7 | Snake tail segment | 50 @ 0.55 | ~11×11×4 | 30 per snake; scales for the bulge. |
| 8 | Snake arrow / dart | ~27 | ~10×6×3 | Separate model; red tint while hunting. |
| 9 | Terrain tiles | 1200×800 + margin | Tiles | Static, low relief. Can reuse voxel-games' chunk meshing. |

Voxel size ≈ 2.5 world units, uniform across all models (❓ confirm in Step 3).

Free / generated (no modelling needed): debris (from `VoxelCloud`), HUD font (voxel-games' `font/*.vox` 0–9, a–z,
copied in Step 13), lives icon (reuse ship).

❓ **Partial glow:** if only parts of models should glow (engine lights, eyes), reserve a palette range (e.g. 240–254)
treated as emissive. Decide in Step 10.

Optional polish: thrust flame, muzzle flash, respawn effect, terrain props.

---

## 6. Collision ✅

Pipeline: **spatial hash → bounding test → exact voxel-footprint test.** Shapes may be concave or have holes.
**No asteroid bouncing** (asteroid-vs-asteroid collision is not implemented).

1. **Bake (pre-process):** one top-down footprint grid per asset (`CollisionModelSet` with `rollBuckets: 1`), plus the
   list of solid cell centres and the bounding radius.
2. **Broad phase:** voxel-games' `SpatialGrid`, made to wrap. Objects straddling an edge are inserted a second time
   shifted by ±W/±H (the grid currently clamps out-of-bounds boxes into the edge cells).
3. **Wrap offset:** shift B to its nearest image relative to A with `wrapDelta` before testing.
4. **Bounding test:** circle check `d² < (rA + rB)²`.
5. **Exact test:** rotate the query into the target's local frame (rotate by `-targetYaw`) instead of baking rotations.
   - **Rocket vs target:** swept circle (previous → current position) through the footprint using voxel-games'
     `clipSegmentToBox` + `traceSegmentThroughMask` (Amanatides-Woo). Can't tunnel at any speed. When a rocket wraps,
     shift its `previousPosition` by the same amount.
   - **Solid vs solid** (ship vs asteroid / snake / arrow) 🔧: transform the smaller shape's solid cell centres by the
     relative rotation + wrapped offset and look them up in the other footprint. Accurate to about half a cell. The
     average of overlapping cells gives a contact point (used for debris direction).
6. Remove voxel-games' Y filter (`yTolerance`).
7. `hitboxScale` per asset (player ≈ 0.85–0.9 for fairness).
8. 🔧 Debug overlay: footprints, radii and grid cells drawn as lines.

Collision pairs: rocket → asteroids, snake head, tail, arrows; ship ← asteroids, snake head, tail, arrows.

---

## 7. Rendering and performance ✅

- **Greedy meshing** for every model and terrain tile (`GreedyMesher`, `DEFAULT_VOXEL_MESH_OPTIONS.greedy = true`).
- **One `InstancedMesh` per asset.** Capacity = max live objects × 4 (ghosts). Each frame, live objects and their
  ghosts are written into consecutive slots and `mesh.count` is set (the `DebrisRenderer.sync` pattern).
  Per-instance scale (bulge, rocket fade) and `instanceColor` (arrow tint).
- **Object pooling everywhere:** a generic free/live pool (generalised from `ProjectilePool`) for rockets, asteroids per
  size, snake segments and arrows. Pools manage game objects only, not instance slots. No allocation during play.
- **Debris:** `DebrisSystem` / `DebrisSimulation` / `DebrisRenderer` reused directly. Debris tumbles onto the terrain
  (`IGroundSampler` with scroll velocity 0).
- **Lighting:** one directional light; shadow camera covers play area + margin.
- **Bloom:** selective bloom on an FX layer (rockets, debris glow, arrows), as in voxel-games' `Renderer.ts`.

---

## 8. Reuse map (from `C:\voxel-game2\voxel-games\src`)

| Module(s) | Use | Changes |
|---|---|---|
| `voxel/VoxParser`, `VoxelWorld`, `VoxelFaceTables`, `GreedyMesher`, `VoxelGeometry`, `VoxelCloud` | Voxel pipeline | Up-axis conversion |
| `assets/AssetManager`, `manifests`, `ui/Preloader` | Load + build phase | Add derived-metrics step; remove boss loading |
| `systems/collision/*` | Collision | `rollBuckets: 1`, local-frame rotation, wrap, solid-vs-solid, no Y filter |
| `systems/fx/Debris*`, `SparkSystem`, `ShotGlow`, `bloomPass` | Effects | Static ground sampler |
| `systems/ProjectilePool`, `entities/Projectile` | Pooling pattern | Generalise; consecutive-slot rendering |
| `scene/Renderer`, `Scene`, `Camera`, `core/viewport` | Rendering + window | Full-screen canvas, pixel ratio cap, `fitContain()` sizes the overlay hole; narrow-FOV perspective camera; OrbitControls only in debug |
| `core/Engine`, `Time`, `Input`, `EventBus` | Loop, keys, events | Fixed-step accumulator |
| `entities/Entity` | Base class | Add `prevPos` / `prevRot`; 2D state |
| `screens/*` | Demo / Play / GameOver flow | Fills the missing 2D menu and game over |
| `systems/text/*` (VoxelFont, VoxelText, ScoreHud, formatScore), high scores | HUD | — |
| `audio/AudioManager` | Sound | New sound list |
| `world/terrain/ChunkLibrary`, `VoxChunkLoader` | Static terrain tiles | Static only |

**Not reused:** formations, patterns, Bezier paths, bosses, scrolling terrain (`TerrainTrack`, `ScrollingTerrain`,
`TerrainTransition`), mobile controls (for now).

✅ **Copy, don't share.** The copies are expected to drift. Every copied file starts with a header comment:
`// Copied from voxel-games/src/<path> on <date>; modified: <summary or "no">.`

---

## 9. Logic carried over from the 2D blueprint

Ported as-is apart from time-based units and TypeScript:
- Object chain Static → Dynamic → Wrapping → Rotating (flattened into an entity + components as fits).
- Asteroid splitting: big → 4 medium → 4 small; small → debris. Scores: big 50, medium 500, small 1000.
- Snake: head steering (random turn direction and duration), bulge, tail promotion to head when a segment is shot.
  Scores: head 5000, tail 100, arrow 250.
- Arrow flocking: align / cohere / separate / avoid asteroids / hunt player, two-pass update. Arrows tint red when near
  the player.
- Ship: rotate, thrust, drag, fire with cooldown. Death → debris → respawn in empty space.
- Events: `score`, `life`, `startNextLife` → typed `EventBus` events.

### 2D bugs — do not port
1. `compareForCollision` never resets `objectIndex` (only the first subject edge is tested); no containment test.
   Replaced entirely by §6.
2. `SnakeController.createSnake` reassigns `const` variables (runtime error).
3. `"./rotatingObj"` import vs `RotatingObj.js` filename (case mismatch).
4. lodash `_` used without being imported (leaks as a global).
5. Invalid 7-digit colours `0xaafffaa`, `0xffaaf33`.
6. Quadtree inserts use object centres where the library expects top-left corners.

### Unfinished in 2D — to design and build here
Lives counter and game over, new wave when the field is clear, start / menu screen, sound, thrust visual.

---

## 10. Project layout

```
voxel-asteroids/
  PLAN.md
  index.html            preload curtain, #game-frame (full-screen canvas), #ui-root (overlay with hole, HUD)
  public/assets/vox/    .vox models (one model per file)
  public/assets/audio/
  src/
    main.ts             boot
    app/                App wiring, GameContext, game state (score, lives)
    core/               Engine (fixed step), Time, Input, EventBus, viewport, wrap math
    scene/              Scene, Camera, Renderer, lights
    assets/             AssetManager, manifests, asset build step (derived metrics)
    voxel/              parser, VoxelWorld, greedy mesher, geometry, VoxelCloud
    collision/          spatial grid, footprints, segment tests, solid-vs-solid
    entities/           Entity base, Ship, Rocket, Asteroid, SnakeSegment, Arrow
    systems/            controllers (asteroids, rockets, snake, flocking), pools, instanced renderers
    fx/                 debris, sparks, bloom
    screens/            Demo, Play, GameOver
    text/               voxel font + HUD
    audio/              AudioManager
    config/             constants, interfaces, types
  tests/                node --test unit tests (simulation / collision, no Three.js)
```

---

## 11. Action plan (step by step)

Status: ⬜ not started · 🔄 in progress · ✅ done. **Update this table when a step finishes**, so a fresh session can
resume from this file alone ("Read PLAN.md and do Step N").

Each step: implement → `npm run typecheck` + `npm test` → `npm run dev` → user checks in browser → fix → next step.
Simulation and collision maths get Node unit tests in `tests/` (no Three.js); visuals are checked by eye.

| Step | Status | Needs user input |
|---|---|---|
| 0. Update PLAN.md | ✅ | — |
| 1. Foundation (loop, input, window) | ✅ | — |
| 2. Load models + model viewer | ✅ (ship muzzle = nose tip, official) | Check the art reads correctly |
| 3. Build step (data generated from models) | ✅ | — |
| 4. Scene, camera, terrain, shadows | ✅ (straight down, fov 60, world 1024×768, 2.5 u/voxel; bloom deferred to Step 10) | — |
| 5. Simulation core (wrap, ghosts, pools) | ✅ | — |
| 6. Player ship | ✅ | — |
| 7. Rockets | ✅ | — |
| 8. Asteroids (no collision) | ✅ | More asteroid variants (only 1 per size so far) |
| 9. Collision | ✅ | — |
| 10. Death, respawn, effects | ✅ | — |
| 11. Snake | ✅ (arrow-model body, tail-model end, 3× bulge, respawn area ±200 around centre) | — |
| 12. Arrows and flocking | ✅ approved (head shot frees tails as flocking arrows; red when hunting; 250 pts; debug key L head-shots a snake) | Flock feel, hunt range, speeds, avoidance |
| 13. Game flow and HUD | 🔄 built; awaiting user check (HUD, 3 lives, GAME OVER fly-in/explode, mouse name entry, local top ten, score table with spinning, relatively scaled asteroids; Space starts a new game; debug keys O = kill ship, P = +25000 score). Polish: COVOIDS title page (cubes drop in from above and assemble; loop is high scores, score table, title), app opens on the title, logical layers in `LAYER` (snake 10 < asteroid 24 < ship 38, all above terrain) | Title timing and look, layer heights, page timing, name entry feel |
| 13b. Presentation polish | ✅ (clipping at the wrap edge; angled default camera, Tab toggles top-down; Fuji terrain in `terrain/fujiField.ts` with selectable palettes in `terrain/palettes.ts` (sunset, ice, mono); non-game pages fade in over 0.5 s and out over 0.3 s; layers now snake 24 < asteroid 32 < ship 38 < ufo 46) | Palette colours, camera defaults |
| 13c. UFO | ✅ (`ufo.vox`, `ufo-missile.vox`; `UfoSystem` / `UfoCollision` / `UfoController`; flies in from off stage, zig-zags, avoids asteroids, shoots arrows and big/medium asteroids by chance and roughly at the player, spins on y (render only), missiles spin on their x axis; killed by rockets (1000 pts) or asteroids; its missiles kill the ship, split asteroids, destroy arrows; touching it kills the ship; debug key U spawns one) | UFO feel, points, whether missiles should hurt the ship |
| 13d. Continuous difficulty | ✅ (no levels: `game/Difficulty.ts` table of rows, one per `stepSeconds` (30) of play, last row holds; `game/Director.ts` tops up asteroid mass (big 1, medium ¼, small 1/16) and snakes after a 5–10 s delay and sets UFO gap and missile life per row; new asteroids and snakes fly in from off stage away from the player (`core/edgeSpawn.ts`, `Entity2D.entering`: no wrap, no ghosts, not hittable until fully inside); debug key Y skips a step) | Table values, step length, whether to extend past the last row |
| 14. Audio | ⬜ | Sound files, or reuse voxel-games' as placeholders |
| 15. Polish and performance | ⬜ | More asteroid variants |

### Step 1: Foundation
- Copy `core/Engine`, `Time`, `Input`, `EventBus`, `viewport`.
- Add the fixed-step accumulator to `Time`/`Engine` (120 Hz, frame time clamped to 0.1 s, interpolation factor).
- `config/constants.ts`, types.
- Full-screen canvas + HTML overlay with a centred 3:2 hole sized by `fitContain()`.
- Tests: accumulator step counts, clamping, interpolation factor.
- Done when: blank scene fills the window, hole stays centred at 3:2 on resize, console shows a steady step rate.

### Step 2: Load models + model viewer
- Copy `voxel/*`, `AssetManager` (boss loading removed), `manifests`, `Preloader`.
- Convert every model from MagicaVoxel Z-up to Three.js Y-up; extract the muzzle marker (palette index 255).
- Model viewer debug page: each model's voxel size, marker, forward/up arrows.
- Tests: axis conversion, marker extraction.
- Done when: all 9 models load behind the curtain; viewer confirms +X forward, right way up, ship marker found.

### Step 3: Build step
- After loading: greedy-meshed geometry + instanced mesh, voxel cloud, collision footprint (one per asset) + solid
  cell list, bounding radius, muzzle offset; derived values: hidden-margin width, snake spacing, safe respawn distance.
- Progress on the loading bar; viewer overlays footprint and radius on each model.
- Tests: footprint of a known shape, radius, derived values.
- Done when: console table of every asset's derived values; footprints visibly match the models.

### Step 4: Scene, camera, terrain, shadows
- Adapt `Renderer` (full-screen, pixel ratio cap ~1.5, bloom built but unused), `Scene`, `Camera` (OrbitControls only
  in debug).
- Narrow-FOV camera at `distance = (H/2)/tan(fov/2)`; debug control for FOV and tilt.
- Static terrain tiled from `tile0` over play area + margin; directional light, shadow area = play area + margin.
- One static ship model to check the shadow.
- Done when: terrain visible through the hole; ship floats and casts a shadow; tilt decided.

### Step 5: Simulation core
- `Entity2D` (pos, prevPos, rot, prevRot, vel); `wrap`, `wrapDelta`, `ghostOffsets`; wrap-aware interpolation;
  generic `Pool<T>`; `InstancedRenderer` writing live objects + ghosts into consecutive slots and setting `mesh.count`.
- Tests: wrap/wrapDelta, ghosts at edge and corner (3 copies), interpolation across the edge, pool doesn't allocate.
- Done when: drifting test objects wrap seamlessly with ghosts appearing/disappearing.

### Step 6: Player ship
- Turn, thrust, drag (converted values, §4), keyboard; hover height and slight visual bank on turn.
- Done when: ship flies and wraps seamlessly at all edges and corners; feels like the 2D version.

### Step 7: Rockets
- Adapt `ProjectilePool`/`Projectile`: pooled rockets from the muzzle point; lifespan, fade curve, cooldown;
  `previousPosition` shifted on wrap.
- Done when: steady stream on held fire with no allocation (profiler); rockets wrap and fade.

### Step 8: Asteroids
- One pool per size; spawning, drift, spin; splitting big → 4 medium → 4 small; debug key splits a random asteroid.
- Done when: field behaves like 2D; splits look right; big-asteroid ghosts work.

### Step 9: Collision
- Copy `SpatialGrid`, `segmentTests`, `CollisionModel`, `CollisionSystem`.
- Adapt: query rotated into target frame, one footprint per asset, `wrapDelta` offsets, edge-straddling objects
  inserted twice, no Y filter.
- New: solid-vs-solid test with contact point, collision rules, `hitboxScale`, debug overlay.
- Hook up: rocket → asteroid (split + score); ship ← asteroid (death event).
- Tests: rotated rocket hit/miss, concave shape, hit across the wrap, fast rocket can't tunnel, solid overlap incl.
  containment.
- Done when: shooting is exact at every angle and across edges; touching an asteroid kills the ship.

### Step 10: Death, respawn, effects
- Copy `DebrisSystem/Simulation/Renderer`, `SparkSystem`, `ShotGlow`, `bloomPass`.
- Static ground sampler; small asteroids and ship explode into debris; respawn in empty space (`wrapDelta`); rocket
  bloom.
- Done when: debris tumbles onto terrain with shadows; respawn never lands on an asteroid.

### Step 11: Snake
- Head steering; distance-based trail (§4); travelling bulge; tail promotion; collision with rockets and ship; scores.
- Tests: spacing identical at 30/60/144 Hz; wrapping trail; promotion.
- Done when: moves like the 2D snake; spacing independent of frame rate.

### Step 12: Arrows and flocking
- Head shot → tails become arrows; `FlockingController` in per-second units with `wrapDelta` and grid neighbour
  lookups; red tint near the player (`instanceColor`); collision and scoring.
- Done when: arrows swarm, chase across edges the short way, avoid asteroids.

### Step 13: Game flow and HUD
- Copy `Screen`/`ScreenManager`, `VoxelFont`/`VoxelText`/`ScoreHud`/`formatScore`, high scores, font `.vox` files
  (to `public/assets/vox/font/`).
- Lives, game over, new wave when clear, Demo/Play/GameOver screens, HUD on the overlay.
- Done when: demo → play → lose all lives → game over → demo.

### Step 14: Audio
- Copy `AudioManager`; sound list for fire, explosions per size, thrust loop, snake, arrows, death, wave, music.

### Step 15: Polish and performance
- Thrust flame, muzzle flash, respawn effect, tuning; draw-call count, scissor to the hole if needed, profiling; more
  asteroid variants.

## 12. Open questions ❓
- Camera tilt: straight down vs tilt with trapezoid hole — §3, Step 4.
- Final world size (start 1200 × 800) and voxel size (start 2.5 units) — Step 3.
- Partial glow via a reserved palette range — §5, Step 10.
- Number of asteroid variants per size.
- Audio files — Step 14.
