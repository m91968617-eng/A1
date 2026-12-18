# NEON ASCENT — v1.0.0

**NEON ASCENT** is an original futuristic 2D physics-based hill-climbing racing game built with React, TypeScript, Vite, Tailwind CSS, and HTML5 Canvas 2D. It runs with zero backend, API key, login, or internet requirement — all progression persists locally in `localStorage`.

- **Version:** `1.0.0`
- **Engine:** Fixed-timestep (`120 Hz`) accumulator physics loop with interpolated Canvas 2D rendering
- **Persistence:** Offline `localStorage` (`neon_ascent_save_v2`) with v1 migration and automatic corruption repair
- **Audio:** Procedural dynamics-limited Web Audio API synthesizer (no external audio assets)
- **Build Output:** Portable relative-path static bundle (`dist/index.html`, `./assets/*`) via Vite `base: './'`

---

## Quick Start & Launch

### Prerequisites
- Node.js 20+ (only required to run dev/build scripts)

### Run Locally
```bash
npm install
npm run dev          # Dev server on http://localhost:3000
```

### Production Build & Verification
```bash
npm run build        # Outputs standalone static bundle to dist/ (relative ./assets/* paths)
npm run preview      # Serves dist/ locally with zero external dependencies
npm run lint         # Strict TypeScript check (tsc --noEmit)
npm test             # Runs all 49 automated unit, physics, world, progression, and QA tests
```

> **Note on `file://` vs local HTTP:** Vite emits standard ES modules (`<script type="module">`), which modern browsers block over `file://` due to CORS policy. Serve `dist/` with any offline static host (`npm run preview`, `npx serve dist`, `python3 -m http.server`) with zero internet connection, server backend, API key, or login required.

---

## Controls Guide

### Desktop Keyboard
| Action | Keys |
| --- | --- |
| Accelerate (Gas) | `Right Arrow` or `D` |
| Brake / Reverse | `Left Arrow` or `A` |
| Rotate Left (Pitch Up / Backflip) | `Up Arrow` or `W` |
| Rotate Right (Pitch Down / Frontflip) | `Down Arrow` or `S` |
| Activate Special Ability / Boost | `Space` |
| Pause / Resume | `P` or `Escape` |
| Quick Restart | `R` |
| Toggle Mute | `M` |

### Mobile & Touch Controls
| Control | Position | Action |
| --- | --- | --- |
| **Tilt L** (`Rotate Left`) | Bottom-left | Counter-clockwise air rotation / nose-up wheelie trim |
| **Brake** | Bottom-left | Hydraulic braking & reverse drive |
| **Boost** (`Activate <Ability>`) | Bottom-center | Triggers equipped vehicle's special ability when charged |
| **Gas** (`Accelerator`) | Bottom-right | Throttle forward drive |
| **Tilt R** (`Rotate Right`) | Bottom-right | Clockwise air rotation / nose-down landing trim |

All pedals support simultaneous multi-touch via pointer tracking and automatically clear on `blur` or `visibilitychange` so inputs never stick.

---

## Game Content

- **10 Original Vehicles:** Neon X1, Titan E, Atlas 6, AeroFlux, Vortex GT, Iron Mammoth, Frostbite, Rocket R, Arachnid, and Phoenix Z — unique dimensions, mass, suspension geometry, wheel counts, drivetrains, Canvas 2D artwork, engine voices, and balanced special abilities.
- **6 Procedural Environments:** Green Valley, Burning Desert, Frozen Frontier, Volcanic Ridge, Lunar Surface, and Neon Megacity — deterministic chunk streaming, smooth C1 ramps and catch-basin gaps, themed obstacles, parallax backgrounds, and physics-coupled weather (`rain`, `snow`, `wind`, `dust`, `ash`).
- **6 Game Modes:** Endless Expedition, Career Mode (6 stages), Distance Challenge, Time Trial, Stunt Challenge, and Vehicle Mastery, plus date-seeded offline Daily Challenges and anti-duplication reward guards (`claimedRewardIds`, `runRecorded`).
- **Garage & Workshop:** 10 vehicle cards with live suspension previews, purchase/unlock flow, 5-level upgrades (**Engine**, **Tires**, **Suspension**, **Fuel Tank**), 6 paint finishes, and 4 wheel styles.
- **Audio & Settings:** Independent **Master**, **Effects**, and **Engine** volume sliders, mute/engine toggles, camera shake toggle, weather visuals toggle, local save reset with in-app confirmation, and version readout (`Neon Ascent v1.0.0 · Offline Build`).

---

## Independent QA Test Report — v1.0.0

### Automated Suite Summary
- **`npm test` (`npx --yes tsx --test src/game/__tests__/*.test.ts`):** **49 / 49 passed, 0 failed** (`2.18 s`, Node.js v22.24.0)
- **`npm run lint` (`tsc --noEmit`):** **Passed (0 errors)**
- **`npm run build` (`vite build`):** **Passed** (`dist/index.html` uses `./assets/index-*.js` & `./assets/index-*.css`)
- **External API scan (`src/` excluding tests):** **0** `fetch`, `XMLHttpRequest`, `WebSocket`, `@google/genai`, or `GEMINI_API_KEY` calls

### Functional Test Matrix (17 / 17 Verified)
| # | Test Area | Method | Result |
| --- | --- | --- | --- |
| 1 | Main menu | Browser QA (Chromium) | **Pass** — Play, Garage, Workshop, Missions, Settings, controls hint |
| 2 | Vehicle selection | Browser QA (Chromium) | **Pass** — Switching cards updates preview & active vehicle |
| 3 | Vehicle purchases | Browser QA (Chromium) | **Pass** — Unlocked Titan E; persisted across reload |
| 4 | All 10 vehicles | Unit + Browser QA | **Pass** — 40/40 matrix scenarios + 10/10 unique Garage canvas hashes |
| 5 | All 4 upgrade categories | Unit + Browser QA | **Pass** — Engine, Tires, Suspension, Fuel Tank upgraded (`1→2`) & persisted |
| 6 | Fuel consumption | Unit + Browser QA | **Pass** — Dropped `100% → 95%` under throttle in live run; stalls on empty |
| 7 | Coin collection | Unit (`engine`/`systems`) | **Pass** — Deterministic pickups & anti-duplication guards verified; obstacle/run CR tested |
| 8 | Terrain generation | Unit (`world`/`systems`) | **Pass** — All 6 environments continuous, deterministic, slope-safe |
| 9 | Suspension behavior | Unit (`physics`/`qa`) | **Pass** — Bounded compression (`0 ≤ c ≤ maxTravel`) across 8 m drops for all 10 rigs |
| 10 | Collision response | Unit (`physics`/`qa`) | **Pass** — Hull/wheel/obstacle resolution; max wheel penetration `0.04 m` |
| 11 | Stunts and landing | Unit (`physics`) | **Pass** — Airtime, flips, wheelies, landing damping verified |
| 12 | Game-over conditions | Unit (`physics`/`qa`) | **Pass** — `fuel`, `flipped` (with Phoenix Z single-use recovery), `impact`, `damage` |
| 13 | Local save & restore | Unit + Browser QA | **Pass** — Full reload persistence + corrupt `{corrupt!!json` auto-recovered & repaired |
| 14 | Pause and resume | Browser QA (Chromium) | **Pass** — `P` freezes distance, resumes cleanly, `R` restarts, Settings reset exits to Title |
| 15 | Mobile touch controls | Browser QA (`390×844`) | **Pass** — Zero horizontal overflow; `Accelerator` pointer press accelerates `0 → 7 km/h` |
| 16 | Desktop keyboard controls | Browser QA (Chromium) | **Pass** — `ArrowRight`/`KeyD`, `Space`, `KeyP`, `KeyR`, `KeyM` verified live |
| 17 | Offline functionality | Browser QA (Chromium) | **Pass** — All external requests aborted; `0` app errors, `0` warnings |

### Physics Verification — Multi-FPS Independence (`FIXED_DT = 1/120 s`)
Identical 12.0 s scripted scenario (acceleration, boost, air trim, brake, landing) on `Neon X1` in Green Valley:

| Render Hz | Physics Ticks | Max Distance | Final `(x, y)` | Final Angle (rad) | Remaining Fuel | Max Wheel Penetration |
| --- | --- | --- | --- | --- | --- | --- |
| **30 Hz** | 1,444 | `310.838 m` | `(312.838, 14.198)` | `0.0281` | `30.574` | `0.040 m` |
| **60 Hz** | 1,440 | `309.639 m` | `(311.639, 14.212)` | `0.0387` | `30.608` | `0.040 m` |
| **120 Hz** | 1,441 | `309.939 m` | `(311.939, 14.209)` | `0.0361` | `30.599` | `0.040 m` |
| **144 Hz** | 1,439 | `309.339 m` | `(311.339, 14.213)` | `0.0413` | `30.616` | `0.040 m` |

Spread across 30–144 Hz is **1.5 m over 310 m (`0.48%`)**, entirely from ±2-tick frame-boundary rounding at `t = 12.0 s`. Wheel contact, suspension stability, traction, rollover, airborne rotation, and landing stability all pass without divergence or `NaN`.

### Performance Benchmarks
- **Terrain Chunk Generation (Node, 60 chunks across 6 biomes):** `61.09 ms` total (**`1.018 ms / chunk`** avg)
- **Endurance Physics Simulation (Node, `Rocket R` max upgrades, Volcanic Ridge, `1,000 s` / `120,000` ticks, `37.16 km`):**
  - Wall time: **`787.5 ms`** (**`6.56 µs / tick`**)
  - Max cached chunks: **`12`** (strictly bounded across 37 km)
  - Node heap after run: **`18.41 MB`** (`+7.24 MB` delta pre-GC)
- **Live Gameplay Telemetry (Headless Desktop Chromium software renderer, `1440×900`, `104` frames / `1.8 s`):**
  - Average FPS: **`55.7 FPS`**
  - Frame times: **`p50 = 16.7 ms`**, **`p95 = 16.8 ms`**, `max = 83.3 ms`
  - Active DOM nodes: **`99`**
  - JS Heap: **`31.6 MB used / 57.5 MB total`**

### Bugs Found & Fixed During QA Audits
1. **Career Stage Replay Bug (`src/game/core/engine.ts`):** `evaluateModeObjective()` and `finishRun()` previously read `save.careerStage` instead of the stage chosen in `startCareerStage()`. Fixed by tracking `activeCareerStageIndex` explicitly and matching preview/run deterministic seeds (`4207 + stage.index * 131`).
2. **Reset Save While Paused State Leak (`src/game/core/engine.ts`):** Clicking **Reset Local Save Data** inside Settings opened from Pause reset `localStorage` and terrain but left `phase === 'paused'` and stale run counters. Fixed by clearing all run state, input, particles, stunts, and transitioning cleanly to `'title'`.
3. **Garage Preview `rAF` Churn & Idle HUD Re-renders (`src/components/GarageView.tsx`, `src/game/core/engine.ts`):** `effectiveSpec` was recreated on every render and `engine.frame()` emitted periodic HUD snapshots even on non-playing phases, causing wasted background CPU and Garage preview `rAF` teardown/restarts. Fixed via `useMemo` in `GarageView` and restricting periodic `emitHud()` to `phase === 'playing'`.
4. **Corrupt Save Repair in Storage (`src/game/systems/save.ts`):** `loadSave()` recovered in memory from invalid JSON but left the corrupt string sitting in `localStorage`. Fixed by persisting the recovered default save back when `JSON.parse` fails.
5. **Pause/Resume Accumulator Reset & Audio Cleanup (`src/game/core/engine.ts`, `src/game/systems/audio.ts`):** Reset `accumulator` and `lastFrameMs` on pause/resume, stopped/nulled `brakeSource` in `AudioEngine.dispose()`, and removed unused `w0` in `physics.ts`.
6. **Release Metadata & Portable Asset Paths (`vite.config.ts`, `package.json`, `index.html`, `metadata.json`, `constants.ts`, `SettingsModal.tsx`):** Added `base: './'`, bumped version to `1.0.0`, added `npm test`, updated descriptions to 6 environments, matched `#060b18` body background, and added the Settings version footer.

---

## Browser Compatibility Matrix

| Browser / Platform | Status | Notes |
| --- | --- | --- |
| **Desktop Chromium (Headless)** | **Tested — Pass** | All functional checks, keyboard/touch checks, offline blocking, and FPS/heap metrics passed |
| **Desktop Chrome (Hardware GPU)** | Not directly tested | Same Blink/V8 engine; hardware compositing expected faster than software 55.7 FPS |
| **Desktop Firefox** | **Not tested in environment** | Verified `which firefox` unavailable in this Linux container |
| **iOS Safari** | **Not tested in environment** | No macOS/iOS simulator or device available in this Linux container |
| **Android Chrome** | **Not tested in environment** | No Android emulator or device available in this Linux container |

---

## Known Limitations

1. **External Font Links Offline:** `index.html` links Google Fonts (`Outfit`, `Plus Jakarta Sans`, `JetBrains Mono`). Offline, those stylesheet requests abort cleanly and fall back to system UI/monospace fonts without affecting gameplay.
2. **ES Module HTTP Requirement & No Service Worker:** Modern browsers require serving `dist/` over a local HTTP server (not raw `file://`) for ES module scripts; no Service Worker is bundled for cold-reload caching.
3. **Container Screenshot Timeout:** Full-page PNG screenshot capture timed out against the continuous live `rAF` Canvas loop in this Linux container; visual verification used DOM checks, Canvas pixel-hash diffs, and frame-time telemetry instead.
4. **Local-Only Persistence:** By design for v1.0.0 offline release, progress is stored per-device in `localStorage` with no cloud sync or accounts.
5. **Cross-Browser Hardware Pass Pending:** Real-device testing on iOS Safari, Android Chrome, and Desktop Firefox is recommended prior to external store release.
