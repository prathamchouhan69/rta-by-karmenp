# Motion Grammar — ṚTA by KARM

Every surface transition, spring settlement, touch-lean, and ambient light pass in **ṚTA by KARM** obeys one calm, physically grounded grammar defined as data in `apps/web/src/motion/tokens.ts`.

## 1. Durations

| Token | Duration | Intended use |
| --- | --- | --- |
| `instant` | `90 ms` | Press feedback, checkbox ticks, tactile state shifts |
| `quick` | `160 ms` | Chip filters, tooltips, small popovers, focus rings |
| `base` | `240 ms` | Cards, panels, tab indicators, standard list reveals |
| `slow` | `420 ms` | Modals, drawers, detail sheets, chart transitions |
| `scene` | `700 ms` | Route transitions, ambient light shifts, initial reveal |

## 2. Named Easings

| Token | Curve | Behaviour |
| --- | --- | --- |
| `standard` | `cubic-bezier(0.22, 1, 0.36, 1)` | Decelerated architectural arrival |
| `enter` | `cubic-bezier(0.16, 1, 0.3, 1)` | Swift start, long calm settle |
| `exit` | `cubic-bezier(0.4, 0, 1, 1)` | Crisp departure without lingering |
| `linear` | `linear` | Continuous progress & clock ticks |

## 3. Physics Springs (Fixed-Step `1/240 s` Semi-Implicit Euler)

All active springs share a single global `requestAnimationFrame` loop (`apps/web/src/motion/spring.ts`) with a fixed internal integration step of `dt = 1 / 240 s`, bounded energy rest threshold (`1e-4`), and a hard cap of `40` concurrent active elements.

| Spring | Stiffness (`k`) | Damping (`c`) | Mass (`m`) | Feel |
| --- | --- | --- | --- | --- |
| `press` | `520` | `34` | `0.8` | Immediate finger/click yield |
| `settle` | `280` | `28` | `1.0` | Crisp architectural land without bounce |
| `glide` | `180` | `24` | `1.1` | Smooth drawer/sheet travel |
| `lean` | `240` | `22` | `1.0` | Subtle touch-lean & card tilt |
| `release` | `320` | `26` | `0.9` | Clean spring-back to neutral `0°` |

## 4. Depth Scale & Perspective

Perspective root: `1100px`. Tilt is strictly bounded:
- **Pointer / touch-lean max tilt:** `<= 12°`
- **Device gyroscope max tilt:** `<= 6°` (strictly opt-in via `DeviceOrientationEvent.requestPermission()`, low-pass filtered `alpha = 0.14`)

| Level | Translate Z | Shadow / Light Cue | Surface role |
| --- | --- | --- | --- |
| `z0` | `0px` | None | Canvas / ambient world backdrop |
| `z1` | `4px` | Hairline rim | Base panels & ledger tables |
| `z2` | `12px` | Subtle specular top edge | Interactive cards & summary tiles |
| `z3` | `24px` | Elevated soft shadow | Floating bars, sticky CTAs, popovers |
| `z4` | `40px` | Deep ambient shadow | Drawers, PDF viewer, Zoho editor modals |
| `z5` | `64px` | Crisp focal halo | Confirmations, toasts, lock screen |

## 5. Quality Governor Tiers & Calm Mode

The frame-time governor (`apps/web/src/motion/governor.ts`) tracks a 90-frame Exponential Moving Average (EMA) of frame duration:

| Tier | Dynamic DPR Scale | WebGL2 Ambient | Springs & Tilt | Trigger |
| --- | --- | --- | --- | --- |
| `ULTRA` | `1.0` | Full shaders | Full | Sustained `< 14 ms` frames |
| `HIGH` | `0.9` | Full shaders | Full | Default capable desktop/iPhone |
| `BALANCED` | `0.75` | Reduced pass | Full springs, reduced tilt | Sustained `> 19 ms` |
| `LOW` | `0.6` | Disabled (CSS fallback) | Essential springs only | Sustained `> 26 ms` |
| `STILL` | `1.0` (CSS) | Disabled (static CSS/SVG) | Instant snaps, zero tilt | `prefers-reduced-motion`, Calm mode, battery `< 15%` unplugged, `document.hidden`, or sustained Low Power Mode (`~30 fps` / `> 31 ms`) |

- **Step-down:** Immediate after sustained slow EMA (no jitter).
- **Step-up:** Only after `12 s` of healthy frames with a `20 s` hold window so tiers never flip-flop.
- **Persistence:** Best verified tier saved in `localStorage` (`rta_motion_tier_v1`), alongside Calm preference (`rta_calm_mode_v1`).
