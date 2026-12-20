# Chromatic Invaders — Detailed Design & Implementation Plan

> **Game ID:** `chromatic-invaders`  
> **Title:** Chromatic Invaders  
> **Category:** Arcade & Rhythm  
> **Tech Stack:** Static ESM (Zero-Build, Zero Runtime Dependencies) · HTML5 Canvas 2D · ThemeCAD (OKLab `ChromaticGraph`) · Tartlet Procedural Audio  
> **Sibling Architecture:** [`chromatic-breakout`](../chromatic-breakout/) · [`chromatic-dash`](../chromatic-dash/) · [`chromatic-tetris`](../chromatic-tetris/)  
> **Standards Alignment:** [`docs/game-standards.md`](../../docs/game-standards.md) · [`docs/difficulty-standard.md`](../../docs/difficulty-standard.md) · [`docs/ux-standards.md`](../../docs/ux-standards.md) · [`docs/dev-experience.md`](../../docs/dev-experience.md) · [`docs/theme-standardization-strategy.md`](../../docs/theme-standardization-strategy.md)

---

## 1. Vision & Core Concept

**Chromatic Invaders** is a Space Invaders–inspired arcade shooter built in the Cognotik **Chromatic** family, uniting classic escalating-tempo wave defense with live OKLab color palettes, reactive Tartlet procedural music, and three signature twists from [`idea.md`](./idea.md):

1. **Planetary Defender Mode (Radial 360° Defense):** Instead of sliding left and right along a flat floor, the player pilots an orbital turret around a circular planet of radius $R_p$. Invader formations surround the planet in concentric shells and march azimuthally while descending radially inward toward the surface.
2. **Angular Velocity & Accuracy Dynamics:** Moving rapidly around the planet imparts tangential momentum to fired bolts (creating controllable **orbital curveballs** across polar space) and widens turret dispersion, while braking/anchoring tightens aim for long-range sniping. Mastering the rhythm between high-speed strafing and anchored precision shots is the heart of the skill ceiling.
3. **Destroyable Gravitational Deflectors:** Specialized invaders deploy glowing **Singularity Pods** (attractors) and **Antigrav Lenses** (repulsors) in mid-orbit that bend player projectiles off-course — or let skilled players slingshot shots around shields and armored targets. Every deflector is destroyable, shattering with a tactical shockwave when its core is cracked.
4. **1st-Person Rotating-Sky View:** At any moment (via `V` or the toolbar toggle), the player can switch seamlessly between the **Orbital Top-Down** map and a **1st-Person Surface View** looking up from the planet's horizon where moving around the globe **rotates the entire starfield, approaching invader shells, and gravitational lensing rings overhead**.
5. **Chromatic & Musical Feedback:** Eleven ThemeCAD-solved OKLab palettes glide smoothly across the `ChromaticGraph` with combos, Prism breaks, and danger proximity, while a live `<tartlet-player>` soundtrack evolves the classic accelerating 4-note Space Invaders heartbeat in real time.

---

## 2. Game Modes & Dual Camera System

The simulation runs in canonical **2D world coordinates** (Cartesian $(x, y)$ with planetary origin at $(0, 0)$ and polar coordinates $(r, \theta)$) completely decoupled from presentation, enabling instant mode and camera switching without duplicating physics.

### 2.1 Game Modes

| Mode                               | URL Param                       | Arena Geometry                                                                                       | Description                                                                                                                                                   |
| :--------------------------------- | :------------------------------ | :--------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Planetary Defender** _(Default)_ | _(omitted)_ / `?mode=planetary` | Circular planet ($R_p = 88\text{px}$), outer shell ($R_{\max} = 410\text{px}$), 360° radial approach | Signature experience: circular orbit, tangential shot physics, destroyable gravitational deflectors, and live-switchable Orbital / 1st-Person views.          |
| **Classic Arcade**                 | `?mode=classic`                 | Flat horizontal playfield ($960 \times 640$ logical units)                                           | Traditional Space Invaders horizontal march with Chromatic palettes, adaptive Tartlet audio, Prism/Nova invaders, and optional deflector pods in later waves. |

### 2.2 Dual Camera Projections (Planetary Defender Mode)

Players can toggle camera perspective mid-wave (`V` key or **View** button in the top bar) with a smooth $0.45\text{s}$ cubic-eased transition (`cameraBlend` $\in [0, 1]$):

#### A. Orbital View (`?view=orbital`, default)

- Centered top-down polar view of the planet, segmented low-orbit bunker shields, mid-orbit gravitational deflectors (with live geodesic field lines), and outer concentric invader rings.
- Ideal for reading 360° encirclement, planning gravitational slingshots, and watching curved projectile trails.

#### B. 1st-Person Rotating-Sky View (`?view=fpv`)

- Places the camera on the planet's surface at angle $\theta_p$, looking outward/upward into the night sky dome with the turret barrel and curved planetary horizon anchored at the bottom of the screen.
- **Rotating Sky Math:** Every world entity at polar coordinates $(r, \theta)$ is transformed into the player's local surface frame:
  - **Relative azimuth:** $\Delta\theta = \operatorname{wrap}(\theta - \theta_p, -\pi, \pi)$. As the player orbits clockwise or counter-clockwise, $\theta_p$ changes and the entire sky — stars, nebula ribbons, meridian grid arcs, invaders, deflectors, and curved laser bolts — **rotates smoothly overhead** by $-\Delta\theta_p$.
  - **Normalized altitude:** $u = \operatorname{clamp}\!\left(\frac{r - R_p}{R_{\max} - R_p},\; 0,\; 1\right)$.
  - **Hemispherical Dome Projection (Canvas 2D, zero 3D engine dependency):**
    - Entities within the visible sky hemisphere ($|\Delta\theta| \le \theta_{\text{fov}}$, with $\theta_{\text{fov}} = 105^\circ$ for wide peripheral readability) project onto a gently curved sky dome:
      $$x_{\text{screen}} = W/2 + \sin(\Delta\theta) \cdot R_{\text{dome}}(u)$$
      $$y_{\text{screen}} = y_{\text{zenith}} + (1 - u)^{\gamma} \cdot (y_{\text{horizon}} - y_{\text{zenith}}) - \cos(\Delta\theta) \cdot \text{arch}(u)$$
    - Perspective scale grows smoothly as invaders descend toward the horizon ($s(u) \propto \frac{1}{0.32 + 0.95 u}$), making low-altitude threats loom dramatically over the turret.
    - **Velocity Banking:** Moving at angular velocity $\omega_p$ tilts the horizon subtly by $\phi_{\text{bank}} = -\operatorname{clamp}(\omega_p \cdot 0.045, -6^\circ, 6^\circ)$ (disabled when `prefers-reduced-motion` is active), giving tactile weight to orbital acceleration.
    - **360° Polar Mini-Radar:** A compact, low-profile circular radar in the bottom-right corner (plus glowing left/right edge arrows when an invader on the far hemisphere drops below $35\%$ altitude) ensures the player is never unfairly blindsided by rear-hemisphere threats.

---

## 3. Core Physics & Gameplay Mechanics

### 3.1 Planetary Movement & Angular Velocity Dynamics

The player ship moves along the circular orbital track of radius $R_p$ with state $(\theta_p, \omega_p)$:

- **Angular Acceleration & Damping:** Holding left/right applies angular acceleration $\alpha_{\text{thrust}}$ up to max angular speed $\omega_{\max}$ (e.g., $2.4\text{ rad/s}$ at `grade-10`). Releasing input applies smooth inertial damping so the ship glides briefly rather than stopping abruptly.
- **Anchor Brake (`Shift` / `S` / `↓`):** Engages magnetic stabilizers, multiplying damping by $4.5\times$ to snap $\omega_p \to 0$ quickly for precision shots.
- **Tangential Velocity Inheritance (Coriolis Curveballs):**
  When the player fires at $(\theta_p, \omega_p)$, the bolt spawns at $(R_p + h_{\text{muzzle}}, \theta_p)$ with initial world velocity:
  $$\vec{v}_0 = v_r\,\hat{r}(\theta_p) + \bigl(\kappa_{\text{tang}} \cdot R_p \omega_p\bigr)\,\hat{\theta}(\theta_p)$$
  where $v_r$ is radial muzzle velocity (e.g., $540\text{ px/s}$) and $\kappa_{\text{tang}} \in [0.55, 0.85]$ is the tangential inheritance coefficient.
  - Because the bolt travels inertially in Cartesian space (subject to gravitational deflectors), its polar angle drifts as it climbs outward:
    $$\Delta\theta_{\text{drift}}(t) = \arctan\!\left(\frac{\kappa_{\text{tang}} R_p \omega_p\,t}{R_p + v_r t}\right)$$
  - **Gameplay payoff:** Firing while sprinting around the planet bends your shot across azimuth — letting you **lead moving invaders** or **whip shots around gravitational deflectors and bunker edges** ("Curveball Kill!"). Conversely, if you spray carelessly at full angular speed, your shots trail behind your crosshair.
- **Dynamic Accuracy / Dispersion Cone:**
  - Turret angular spread scales with normalized speed $s = |\omega_p| / \omega_{\max}$:
    $$\sigma(\omega_p) = \sigma_{\min} + (\sigma_{\max} - \sigma_{\min})\,s^{1.6}$$
    (e.g., $\sigma_{\min} = 0.005\text{ rad}$ when anchored, $\sigma_{\max} = 0.085\text{ rad}$ at full sprint on `grade-10`).
  - A diegetic **aim-cone reticle** around the turret barrel visibly tightens when braking and blooms when sprinting, communicating accuracy without text.
  - **Anchored Snipe Bonus:** Destroying an invader in the outer $40\%$ of the sky while $|\omega_p| < 0.15\,\omega_{\max}$ awards **`Anchored Snipe +75`**.

### 3.2 Destroyable Gravitational Deflectors

Invaders (specifically **Grav-Weaver** units and stage-scripted orbital pods) deploy physical **Gravitational Deflectors** in the mid-orbit band ($1.45 R_p \le r \le 0.72 R_{\max}$):

#### Physics Model (`src/engine/deflectors.js`)

Every active projectile (player laser bolts and, at higher waves, enemy plasma orbs) integrates acceleration from all live deflectors using a softened inverse-square force (consistent with `chromatic-breakout/src/engine/gravity.js`):
$$\vec{a}(\vec{x}) = \sum_{i} p_i \cdot \frac{G_i \cdot \text{strengthScale}}{\bigl(|\vec{p}_i - \vec{x}|^2 + \epsilon^2\bigr)^{3/2}} \, (\vec{p}_i - \vec{x})$$

- $p_i \in \{+1, -1\}$: polarity (`+1` **Attractor / Singularity Pod**, `-1` **Repulsor / Antigrav Lens**).
- $\epsilon = 52\text{ px}$: softening length preventing infinite slingshot spikes at the core.
- **Deflection Tracking:** Each player bolt tracks its cumulative angular deflection $\Delta\psi_{\text{grav}}$. If a bolt curves by $\ge 18^\circ$ due to a deflector and then destroys an invader, it triggers a **`Gravity Slingshot! (2×)`** style bonus and a distinct harmonic chime.

#### Deflector Archetypes

| Archetype           | Polarity           | Behavior                                                                                 | HP (Normal) | Destruction Effect                                                                  |
| :------------------ | :----------------- | :--------------------------------------------------------------------------------------- | :---------: | :---------------------------------------------------------------------------------- |
| **Singularity Pod** | $+1$ (Pull)        | Stationary or slow-drifting gravity well that curves nearby shots inward toward its core |    3 HP     | **Collapse Shockwave** — pulls and damages nearby invaders within $85\text{px}$     |
| **Antigrav Lens**   | $-1$ (Push)        | Repulsive dome positioned in front of invader clusters, pushing straight shots aside     |    3 HP     | **Repulsion Burst** — clears nearby enemy bolts and briefly stuns adjacent invaders |
| **Orbital Spinner** | $+1$ or $-1$       | Orbits the planet at constant radius, requiring lead timing to hit or exploit            |    4 HP     | Drops guaranteed **Powerup** + shockwave                                            |
| **Prism Well**      | Reactive ($\pm 1$) | Flips polarity whenever any **Prism Invader** is destroyed                               |    4 HP     | Triggers a **Chromatic Wave** across the `ChromaticGraph`                           |

#### Destroyability & Fairness

- **Core Hitbox:** Every deflector has a solid crystalline core ($r_{\text{core}} = 16\text{px}$). Aiming directly at the center of an attractor pulls the shot _into_ the core (making attractors satisfying to shatter head-on), while repulsors require either high-velocity center-mass shots, **Stabilizer Gyro** focus, or curved tangential bank shots to crack.
- **Visual Readability:** Rendered with animated concentric lensing ripples, rotating field arrows (inward for pull, outward for push), and segmented HP fracture arcs so players immediately distinguish attractors, repulsors, and remaining health.
- **Wave Cap:** At most 3–5 simultaneous deflectors (scaled by stage and difficulty) with minimum angular separation so the planet is never completely walled off.

### 3.3 Invader Archetypes, Radial Formations & Shields

#### Radial Formation Choreography (`src/game/formation.js`)

- Invaders spawn in concentric radial rings divided into angular sectors (e.g., 3–4 rings × 10–14 sectors).
- **Classic Accelerating March:** The formation steps azimuthally in rhythmic beats, reversing direction on sector-sweep cycles (or spiraling continuously in vortex stages) and stepping radially inward by $\Delta r$ on each reversal.
- **Tempo Ramp:** Just like original Space Invaders, as the fraction of surviving invaders drops from $1.0 \to 0.05$, the march cadence and Tartlet bassline accelerate smoothly from $1.0\times$ up to $2.6\times$, turning the final few invaders into a heart-pounding sprint around the planet.
- **Defeat Condition:** If any invader reaches the planetary atmosphere danger ring ($r \le R_p + 28\text{px}$) or the player loses all lives to enemy fire, the wave is lost.

#### Invader Roster

| Invader                  | Visual / Token      | HP  | Special Behavior                                                                                                    |
| :----------------------- | :------------------ | :-: | :------------------------------------------------------------------------------------------------------------------ |
| **Scout Drone**          | `--color-invader-1` |  1  | Inner/outer filler units; standard plasma bolts                                                                     |
| **Striker**              | `--color-invader-2` |  1  | Faster fire rate; occasional radial dive-swoop in later waves                                                       |
| **Armored Vanguard**     | `--color-invader-3` | 2–3 | Heavy outer plating; cracks visibly on hit                                                                          |
| **Grav-Weaver**          | `--color-gravity`   |  2  | Periodically deploys a **Singularity Pod** or **Antigrav Lens** in mid-orbit                                        |
| **Prism Carrier**        | `--color-portal`    |  1  | Shattering triggers a `ChromaticGraph` palette wave-leap and flips reactive deflectors                              |
| **Nova Core**            | `--color-warning`   |  1  | Detonates in a $75\text{px}$ radial chain explosion damaging neighboring invaders                                   |
| **Orbital Saucer (UFO)** | `--color-accent`    |  1  | High-altitude tangential flyby ($r \approx 0.94 R_{\max}$) with warbling synth cue; high bonus + guaranteed powerup |

#### Orbital Shield Arcs (Planetary Bunkers)

- 4–6 curved destructible shield segments orbit just above the player ($r = R_p + 36\text{px}$), divided into individual destructible cells (classic Space Invaders erosion).
- Shields absorb both enemy plasma bolts and stray player shots, creating tactical firing windows.

### 3.4 Powerups (6 Radial Drops)

Destroyed Prism Carriers, Orbital Saucers, and random invaders (~14% base chance, scaled by difficulty) release glowing capsules that drift **radially inward** toward the planet along their sector angle. The player orbits underneath to catch them:

| Powerup                 |    Duration     | Effect                                                                                               |
| :---------------------- | :-------------: | :--------------------------------------------------------------------------------------------------- |
| **Spread Beam**         |      `10s`      | Fires a 3-bolt fan ($\pm 9^\circ$), ideal for sweeping rings and cracking deflectors                 |
| **Stabilizer Gyro**     |      `12s`      | Eliminates angular movement spread ($\sigma \to 0$) and activates full **curved trajectory preview** |
| **Gravity Dampener**    |      `9s`       | Temporarily neutralizes all gravitational deflector fields (turns them translucent & harmless)       |
| **Phase Shield**        | Passive (1 hit) | Surrounds the turret with a personal shield bubble and repairs 25% of nearest bunker arc             |
| **Overdrive Thrusters** |      `10s`      | $+35\%$ angular speed, $+40\%$ fire rate, and crisp zero-lag braking                                 |
| **Time Dilation**       |      `7s`       | Slows invader march, radial descent, and enemy plasma bolts to $45\%$ speed                          |

---

## 4. 10-Stage Campaign & Endless Chromatic Loop

Clearing Stage 10 transitions seamlessly into the **Endless Chromatic Loop** (Stage 11+), cycling arenas with faster march cadences, tougher armored formations, and higher score multipliers.

| Stage  | Name                  | Biome Palettes                        | Signature Twist                                                                                 |
| :----: | :-------------------- | :------------------------------------ | :---------------------------------------------------------------------------------------------- |
| **1**  | **First Orbit**       | `mainMenu` → `synthwave`              | Pure radial Space Invaders; learn circular strafing, braking, and tangential lead shots.        |
| **2**  | **Coriolis Drift**    | `synthwave` → `hydroZone`             | Faster azimuthal sweep + Armored Vanguards; rewards curveball shots around bunker arcs.         |
| **3**  | **Gravity Wells**     | `hydroZone` → `jungleBiome`           | Introduces **Grav-Weavers** and **Singularity Pods** (attractors); shatter cores or slingshot!  |
| **4**  | **Repulsor Canopy**   | `jungleBiome` → `solstice`            | Introduces **Antigrav Lenses** (repulsors) shielding Nova Core clusters.                        |
| **5**  | **Twin Horizons**     | `solstice` → `amberCrt`               | Mixed attractor + repulsor pairs with **Orbital Spinners** rotating in counter-orbit.           |
| **6**  | **Zenith Watch**      | `amberCrt` → `rosewood`               | High-altitude dive-strikers; ideal showcase for **1st-Person Rotating-Sky View** (hint prompt). |
| **7**  | **Prism Polarity**    | `rosewood` → `synthwave`              | **Prism Wells** flip between pull and push whenever a Prism Carrier is shattered.               |
| **8**  | **Kepler Vortex**     | `synthwave` → `hydroZone`             | Concentric rings counter-rotate in opposite directions with orbiting deflectors between them.   |
| **9**  | **Singularity Siege** | `hydroZone` → `rosewood`              | Dense Grav-Weaver escort formation; continuous deflector redeployment until weavers fall.       |
| **10** | **Spectrum Overlord** | `solstice` → `synthwave` → `rosewood` | Multi-shell boss formation with synchronized Prism Wells, armored shields, and rapid UFO raids. |

---

## 5. Chromatic Color System (ThemeCAD + OKLab)

Following [`chromatic-breakout`](../chromatic-breakout/theme.themecad.js) and [`docs/theme-standardization-strategy.md`](../../docs/theme-standardization-strategy.md):

- **11 ThemeCAD-Solved Palettes (`theme.themecad.js`):** `mainMenu`, `synthwave`, `hydroZone`, `jungleBiome`, `rosewood`, `amberCrt`, `solstice`, `newGame`, `questLog`, `powerUp`, and `hardcoreMode` — compiled via `npm run solve:theme` and `npm run solve:paths` into `tokens.css`, `themes.js`, and `theme-paths.js`.
- **Semantic Game Tokens:**
  - Core UI: `--color-canvas`, `--color-surface-1`, `--color-surface-2`, `--color-text`, `--color-text-muted`, `--color-border`, `--color-brand`, `--color-accent`, `--color-danger`, `--color-warning`, `--color-success`.
  - Arena Tokens: `--color-planet`, `--color-horizon`, `--color-ship`, `--color-laser`, `--color-enemy-bolt`, `--color-invader-1..4`, `--color-gravity-pull`, `--color-gravity-push`, `--color-portal`, `--color-shield`.
- **Live `ChromaticGraph` Modulation (`src/color/chromaticGraph.js`):**
  - Strictly same-polarity edges (no dark ↔ light jumps across mid-gray; WCAG contrast maintained on every frame).
  - **Combo Momentum:** 5×+ streaks nudge chroma and shift toward higher-energy neighboring vertices.
  - **Prism Impulse:** Destroying a Prism Carrier triggers a smooth wave-leap to an adjacent palette.
  - **Radial Danger Warming:** As the lowest invader descends below $35\%$ altitude, the palette smoothly blends warmth toward `rosewood` / `--color-danger`.
  - **User Controls:** **Spectrum** dropdown in the top bar with palette picker, **Lock Theme** toggle (`?lockTheme=1`), and high-contrast **Hardcore Mode**, synchronized with `cognotik:theme` via `src/color/themeSync.js`.

---

## 6. Adaptive Procedural Audio (Tartlet + Web Audio SFX)

Following [`chromatic-breakout/src/audio/audioManager.js`](../chromatic-breakout/src/audio/audioManager.js):

- **Deferred Gesture Unlock:** Zero Web Audio initialization until the first user click/keypress/tap.
- **Adaptive Tartlet Soundtrack (`audio/soundtrack.tartlet` + `<tartlet-player>`):**
  - **Accelerating Invader Heartbeat:** A 4-step iconic bass pulse whose tempo/energy scales dynamically as invaders are eliminated.
  - **Batched Parameter IPC:** `setParams()` batched at 5Hz (200ms) with a 60ms urgent debounce for discrete transitions (powerup pickup, Prism wave, view switch), quantized and diffed so worker IPC is skipped when unchanged.
  - **Gameplay → Synth Mapping:**
    - `tension` ← lowest invader radial proximity + surviving invader ratio.
    - `cutoff` / `energy` ← active combo streak & fire intensity.
    - `space` / `room` ← increases smoothly in **1st-Person View** for an expansive night-sky atmosphere.
    - `pan` / `detune` ← subtle Doppler shimmer coupled to player angular velocity $\omega_p$.
    - `gravHum` (throttled 10Hz) ← modulated by active deflector count and projectile deflection energy.
- **Procedural `SfxEngine` (`src/audio/sfxEngine.js`):**
  - Laser shot (pitch slightly brighter when anchored/high accuracy, wider synth noise on Spread Beam).
  - Gravitational slingshot whoosh (bandpass sweep triggered when a bolt bends past a deflector).
  - Deflector core crack & collapse implosion boom.
  - Invader pop (pitched by ring altitude), Nova chain detonation, UFO warble, bunker erosion tick, wave clear fanfare.
- **Site-Wide Audio Sync:** Respects `cognotik:audio` mute/volume state (`src/audio/audioSync.js`) and exposes the **Synth** drawer button in the top bar.

---

## 7. 11-Level Difficulty Calibration

Fully compliant with [`docs/difficulty-standard.md`](../../docs/difficulty-standard.md) using standalone-safe `src/difficultySync.js` + `src/difficultyConfig.js` anchored at **`grade-10` (Normal)**:

| Parameter                                             | `grade-3` (G3)  | `grade-6` (G6)  |      `grade-10` (Normal)      |   `hard`    |  `insane`   |
| :---------------------------------------------------- | :-------------: | :-------------: | :---------------------------: | :---------: | :---------: |
| **Starting Lives (Max)**                              |      5 (7)      |      4 (6)      |           **3 (5)**           |    2 (5)    |    1 (3)    |
| **Invader March Speed**                               |     `0.60×`     |     `0.78×`     |          **`1.00×`**          |   `1.18×`   |   `1.45×`   |
| **Enemy Fire Rate**                                   |     `0.45×`     |     `0.70×`     |          **`1.00×`**          |   `1.25×`   |   `1.60×`   |
| **Enemy Bolt Speed**                                  |     `0.65×`     |     `0.82×`     |          **`1.00×`**          |   `1.15×`   |   `1.35×`   |
| **Tangential Curve Factor ($\kappa\_{\text{tang}}$)** | `0.35` (gentle) |     `0.55`      |          **`0.75`**           |   `0.82`    |   `0.90`    |
| **Max Movement Spread ($\sigma\_{\max}$)**            |   `0.025 rad`   |   `0.050 rad`   |        **`0.085 rad`**        | `0.105 rad` | `0.130 rad` |
| **Deflector Field Strength**                          |     `0.55×`     |     `0.78×`     |          **`1.00×`**          |   `1.18×`   |   `1.40×`   |
| **Deflector Max HP**                                  |        2        |        2        |             **3**             |      4      |      5      |
| **Trajectory Aim Preview**                            | `full` (curved) | `full` (curved) | **`none`** _(short on G7–G9)_ |   `none`    |   `none`    |
| **Powerup Drop Scale**                                |     `1.60×`     |     `1.30×`     |          **`1.00×`**          |   `0.80×`   |   `0.55×`   |
| **Start with Phase Shield**                           |       Yes       |   No (`≤ G5`)   |            **No**             |     No      |     No      |

> **Pedagogical Clarity:** Younger players (`grade-3`..`grade-6`) see a live dotted **curved trajectory preview** showing exactly how their angular velocity and nearby gravitational deflectors bend their shot — turning orbital mechanics and gravity into an intuitive visual playground before removing the training wheels at `grade-10` (Normal).

---

## 8. UX, Controls, URL Settings & Platform Standards

### 8.1 Controls Matrix

| Action                                 | Keyboard                      | Mouse / Trackpad                                              | Touch / Mobile                             |
| :------------------------------------- | :---------------------------- | :------------------------------------------------------------ | :----------------------------------------- |
| **Orbit Counter-Clockwise / Left**     | `A` / `←`                     | Move pointer around planet (Orbital) or horizontal drag (FPV) | Left-half drag / on-screen arc pad         |
| **Orbit Clockwise / Right**            | `D` / `→`                     | Same (smooth angular pursuit with velocity cap)               | Left-half drag / on-screen arc pad         |
| **Anchor Brake (Tighten Aim)**         | `Shift` / `S` / `↓`           | Right-click hold                                              | Brake pill button                          |
| **Fire**                               | `Space` / `W` / `↑` / `Enter` | Left-click (hold for auto-fire)                               | Right-side Fire button or Auto-Fire toggle |
| **Switch View (Orbital ↔ 1st-Person)** | `V`                           | Toolbar **View** toggle                                       | Toolbar **View** toggle                    |
| **Pause / Mute / Help**                | `P` or `Esc` / `M` / `?`      | Toolbar buttons                                               | Toolbar buttons                            |

### 8.2 Linkable URL Settings (`src/urlSettings.js`)

All configurable parameters serialize cleanly via `history.replaceState` (omitting defaults, preserving `?theme=`, `?mute=`, `?sound=`):

- `?mode=classic` (default: `planetary`)
- `?view=fpv` (default: `orbital`)
- `?level=1..10` (default: `1`)
- `?difficulty=<id>` (default: `grade-10`)
- `?lockTheme=1` (default: `0`)
- `?aimGuide=1` (optional accessibility override to enable curved trajectory preview at any difficulty)

### 8.3 Cognotik Standards Compliance Checklist

- **Top-Left `<cognotik-game-bar>` Clearance:** Header respects `--cognotik-safe-left` / `--cognotik-safe-top` so the collapsed `⚄ Games` pill never overlaps HUD badges; uses `100dvh` layout without scrollbars.
- **No Persistent Gameplay Title:** Top bar displays compact stage badge (`1 · First Orbit`), difficulty/mode pills, Score/Best/Combo/Lives stats, and `View` / `Pause` / `Sound` / `Synth` / `Spectrum` / `?` controls.
- **Reduced Motion:** Honors `prefers-reduced-motion: reduce` by disabling 1st-person horizon banking, screen shake, and flash pulses.
- **Debug/Test Hook:** Exposes a read-only/deterministic state handle (`window.__CHROMATIC_INVADERS__`) for Playwright E2E tests and narrated demo capture.

---

## 9. Software Architecture & File Layout

Mirrors [`chromatic-breakout`](../chromatic-breakout/) for zero-friction maintenance, standalone GitHub Pages deployment, and Cognotik hub integration:

```text
Games/games/chromatic-invaders/
├── index.html                    # Main HUD shell, <canvas>, <tartlet-player>, modals
├── style.css                     # 100dvh layout, --cognotik-safe-* clearance, responsive HUD
├── entry.json                    # Arcade catalog metadata (tags: ["Arcade & Rhythm"])
├── COGNOTIK.md                   # Player-facing arcade guide (jargon-free, 60–180 lines)
├── README.md                     # Developer quick start, fork guide, scripts table
├── catalog-display.js            # Custom 3D catalog background decoration for hub
├── theme.themecad.js             # 11-palette ThemeCAD OKLab specification
├── tokens.css / themes.js / theme-paths.js / theme-boot.js
├── logo.svg / favicon.svg / favicon-32.png / apple-touch-icon.png
├── package.json                  # Zero runtime deps; devDeps: eslint, prettier, playwright
├── setup / serve / build / test / check
├── audio/
│   └── soundtrack.tartlet        # Adaptive 4-note pulse + synth soundtrack
├── vendor/
│   └── tartlet-player.mjs        # Vendored Tartlet Web Component
├── src/
│   ├── main.js                   # Entrypoint: input, HUD, camera toggle, modals, URL sync
│   ├── urlSettings.js            # Declarative URL query state helper
│   ├── difficultySync.js         # Standalone-safe cognotik:difficulty protocol
│   ├── difficultyConfig.js       # 11-level calibration curves
│   ├── engine/
│   │   ├── loop.js               # Fixed-timestep (120Hz physics / rAF render) game loop
│   │   ├── polarPhysics.js       # Circular orbit kinematics, tangential shot launch, spread
│   │   ├── deflectors.js         # Softened gravity well/repulsor integrator & core collision
│   │   └── collision.js          # Circle-circle, arc-segment bunker erosion, radial bounds
│   ├── game/
│   │   ├── entities.js           # PlayerShip, Invader, Projectile, Deflector, BunkerArc, Powerup
│   │   ├── formation.js          # Concentric radial & classic horizontal march choreography
│   │   ├── levels.js             # 10 handcrafted campaign stages + Endless loop generator
│   │   ├── powerups.js           # 6 powerup definitions, weights & timers
│   │   └── state.js              # Authoritative GameState machine, scoring & style bonuses
│   ├── color/
│   │   ├── oklab.js              # OKLCH/OKLab conversion & interpolation
│   │   ├── chromaticGraph.js     # Live 11-palette perceptual color graph
│   │   └── themeSync.js          # Site-wide cognotik:theme synchronization
│   ├── audio/
│   │   ├── audioManager.js       # Batched <tartlet-player> controller + gesture unlock
│   │   ├── audioSync.js          # Site-wide cognotik:audio mute/volume sync
│   │   └── sfxEngine.js          # Procedural Web Audio SFX (slingshot, laser, shatter, UFO)
│   └── render/
│       ├── renderer.js           # Camera blend orchestrator (Orbital ↔ FPV) + Classic renderer
│       ├── orbitalRenderer.js    # Top-down 360° polar arena, field lines, curved trails
│       ├── firstPersonRenderer.js# Rotating sky dome projection, horizon banking, 360° radar
│       └── effects.js            # Particles, shockwaves, floating score callouts, trajectory preview
├── tests/
│   ├── polarPhysics.test.js      # Angular kinematics, Coriolis drift, spread clamping
│   ├── deflectors.test.js        # Attractor/repulsor acceleration, slingshot angle tracking, HP
│   ├── firstPerson.test.js       # Azimuth wrap, dome projection monotonicity, FOV culling
│   ├── formation.test.js         # Radial march, speed ramp, bunker erosion, wave clear
│   ├── difficulty.test.js        # All 11 difficulty tiers monotonicity & normal anchor
│   └── e2e.spec.js               # Playwright smoke, mode/view switch, URL persistence, no console errors
└── e2e/ & demo/                  # Narrated demo series scripts & captured screenshots/video
```

---

## 10. Phased Implementation Roadmap & Verification

### Phase 1 — Project Scaffold, ThemeCAD & Core Polar Engine

- Scaffold directory, `package.json`, lifecycle scripts (`setup`, `serve`, `build`, `test`, `check`), `theme.themecad.js` (compiled to `tokens.css`, `themes.js`, `theme-paths.js`), and `ChromaticGraph`.
- Implement `src/engine/loop.js`, `src/engine/polarPhysics.js`, `src/engine/deflectors.js`, and `src/engine/collision.js` as pure, DOM-free ES modules.
- **Exit Criteria:** Unit tests pass for orbital movement, tangential shot curve drift, attractor/repulsor deflection, deflector core destruction, and bunker arc erosion.

### Phase 2 — Gameplay State, Invader Formations & 10-Stage Campaign

- Implement `src/game/entities.js`, `formation.js`, `levels.js`, `powerups.js`, and `state.js` supporting both **Planetary Defender** and **Classic** modes.
- Implement all 7 invader archetypes, 4 deflector archetypes, 6 powerups, and style bonuses (`Anchored Snipe`, `Curveball Kill`, `Gravity Slingshot`, `Deflector Shatter`).
- **Exit Criteria:** Full wave lifecycle (spawn → march → deflector deploy → powerup drop → wave clear → Stage 10 → Endless) verified by deterministic unit tests.

### Phase 3 — Orbital Top-Down & 1st-Person Rotating-Sky Renderers

- Build `orbitalRenderer.js` (planet surface, geodesic gravity field lines, curved laser trails, dynamic aim cone, trajectory preview).
- Build `firstPersonRenderer.js` (rotating starfield/meridian sky dome, altitude perspective scaling, velocity-linked horizon banking, 360° peripheral radar).
- Build `renderer.js` with smooth `V`-key camera-morph interpolation and `effects.js` particle/shockwave system.
- **Exit Criteria:** 60fps Canvas rendering in both views with clean visual readability across all 11 ThemeCAD palettes and responsive mobile/desktop viewports.

### Phase 4 — Adaptive Tartlet Soundtrack & Procedural SFX

- Author `audio/soundtrack.tartlet` (validated with `npm run check:audio`) and wire `audioManager.js`, `audioSync.js`, and `sfxEngine.js`.
- Connect invader-count tempo ramp, combo cutoff, angular velocity Doppler shimmer, and 10Hz gravity hum.
- **Exit Criteria:** Zero audio errors before user gesture, smooth parameter batching, and full **Synth** drawer interactivity.

### Phase 5 — Difficulty Calibration, URL Settings & Platform Integration

- Wire `difficultySync.js`, `difficultyConfig.js` (11 tiers), `urlSettings.js`, `<cognotik-game-bar>` top-left clearance, keyboard/mouse/touch controls, and reduced-motion support.
- Write `entry.json`, `COGNOTIK.md`, `README.md`, `logo.svg`, favicons, and `catalog-display.js`.
- **Exit Criteria:** `./check` passes (Prettier, ESLint, ThemeCAD, Tartlet, unit tests, static build) and `npm run standards:check` passes from the `Games` root.

### Phase 6 — Playwright E2E Tests & Narrated Demo Series

- Write `tests/e2e.spec.js` covering boot, Planetary Defender gameplay, Orbital ↔ 1st-Person view toggle, Classic mode, deflector destruction, URL reload restoration, and zero console/page errors.
- Record multi-episode narrated demo series in `e2e/` → `demo/` showcasing Orbital defense, Gravity Slingshots, and 1st-Person Rotating Sky, and register curated screenshots in `entry.json`.
