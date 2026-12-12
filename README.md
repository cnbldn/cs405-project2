# CS405 Project 2 — Space Racer

3D space-racer game built with **Three.js r187 (`0.187.0`)**, **`WebGPURenderer`**, and **TSL**.

- **GitHub Repository:** `https://github.com/cnbldn/cs405-project2`

## How to Run

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`) in Chrome or Edge.

## Controls

| Key                         | Action                                                                                                                                             |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `W A S D` / `Arrow Keys`    | Steer ship up / left / down / right                                                                                                                |
| `E` or `Shift` / `Q` or `Z` | Speed up / slow down (`22–55 m/s`, cannot stop)                                                                                                    |
| `Space`                     | Fire laser bolt (cooldown-limited)                                                                                                                 |
| `C`                         | Switch camera view (`Chase` / `Cockpit`)                                                                                                           |
| `P`                         | Pause / resume game                                                                                                                                |
| `G`                         | Toggle God mode free camera (`Mouse Drag` look, `WASD` move, `Q`/`E` down/up, `Shift` fast; `G` again flies back along a Bézier curve and resumes) |
| `R`                         | Restart run without reloading the page                                                                                                             |

## Technique Table

| ID          | Technique                                                                                                           | File & Function                                                                                                      | Where It Shows in the Game                                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **T1**      | UV textures in sRGB (`SRGBColorSpace`) for colour maps and linear (`NoColorSpace`) for data maps                    | `src/textures.js` (`loadTextures`, `colourTexture`, `dataTexture`)                                                   | Hull panels on the ship and rock surfaces on the asteroids                                                                               |
| **T2**      | Planet equirectangular spherical mapping in TSL from object-space `positionGeometry` + `.grad(dFdx, dFdy)` seam fix | `src/shaders.js` (`sphUV`, `wrapped`, `makePlanetMaterial`)                                                          | Rotating Earth planet ahead with texture fixed to the sphere and no vertical mipmap seam                                                 |
| **T3**      | Sky sphere surrounding the scene                                                                                    | `src/shaders.js` (`makeSkyMaterial`), `src/main.js` (`init`)                                                         | Milky Way starfield dome centred on the camera without depth writes                                                                      |
| **T4**      | Tangent-space normal maps                                                                                           | `src/textures.js` (`dataTexture`), `src/ship.js` (`Ship`), `src/asteroids.js` (`AsteroidField`)                      | Panel grooves on the ship and rocky surface detail on the asteroids                                                                      |
| **T5**      | Trilinear mipmaps (`LinearMipmapLinearFilter`) + anisotropic filtering on distant textures                          | `src/textures.js` (`loadTextures`)                                                                                   | Smooth filtering on distant asteroids and the planet                                                                                     |
| **T6**      | Non-colour data textures (`roughnessMap`)                                                                           | `src/textures.js` (`dataTexture`), `src/ship.js` (`Ship`), `src/asteroids.js` (`AsteroidField`)                      | Varied specular roughness across hull plates and asteroid rock                                                                           |
| **S1**      | Ship scene graph (`hull → wing → engine → flame`) with animated exhaust cones                                       | `src/ship.js` (`Ship`, `Ship.update`)                                                                                | Pulsing exhaust cones attached three levels below the hull                                                                               |
| **S2**      | Cubic Bézier cameras (de Casteljau, `t += dt / duration`, $C^1$ rebuild $P_1 = P_0 + \mathbf{v}T/3$)                | `src/bezier.js`, `src/camera.js` (`CameraRig`)                                                                       | (a) 2-segment $C^1$ intro fly-in; (b) trailing Bézier chase camera; (c) ship-local Bézier transition between `Chase` and `Cockpit` (`C`) |
| **S3**      | Star `DirectionalLight` + PBR `MeshStandardNodeMaterial` + planet day/night boundary                                | `src/main.js` (`init`), `src/shaders.js` (`makePlanetMaterial`)                                                      | Lit ship and asteroids, and day/night boundary on the target planet                                                                      |
| **S4**      | God mode free camera (`G`) pausing game (`dt = 0`) + cubic Bézier return flight                                     | `src/camera.js` (`enterGodMode`, `updateFree`, `startGodReturn`, `updateGodReturn`), `src/main.js` (`toggleGodMode`) | Press `G` to freeze gameplay and fly freely; press `G` again to fly back and resume                                                      |
| **3.3 (1)** | Environment mapping (`scene.environment` equirectangular reflection)                                                | `src/main.js` (`init`), `src/ship.js` (`Ship`)                                                                       | Cockpit canopy and metallic hull reflecting the Milky Way sky                                                                            |
| **3.3 (2)** | Shadow mapping (`2048×2048` `PCFShadowMap` following the ship)                                                      | `src/main.js` (`init`), `src/asteroids.js` (`AsteroidField`)                                                         | Ship self-shadows and up-sun companion asteroids casting shadows onto larger boulders                                                    |
| **3.3 (3)** | Instancing (`InstancedMesh` + per-instance colour via `setColorAt`)                                                 | `src/asteroids.js` (`AsteroidField`)                                                                                 | All 48 asteroids drawn in one `InstancedMesh` with varied scale, rotation, and tint                                                      |

## Assets, Reused Code & AI Use

- **Assets:**
  - `assets/earth_noClouds.jpg` (`2048×1024` equirectangular Earth map): NASA Visible Earth / Blue Marble Next Generation (Public Domain).
  - `assets/gaia-dr4-rgb-cartesian-2000x1000.png` (`2000×1000` equirectangular Milky Way map): ESA / Gaia / DPAC (CC BY-SA 3.0 IGO).
  - `assets/spacecraft-hull/` (`albedo.png`, `normal.png`, `roughness.png`): CraftPBR spacecraft hull PBR texture set (CC0).
  - `assets/rock/` (`rock_04_diff_1k.jpg`, `rock_04_nor_gl_1k.png`, `rock_04_rough_1k.jpg`): Poly Haven `Rock 04` PBR texture set (CC0 1.0).
- **Reused / Adapted Code:**
  - `sphUV`, `wrapped`, `makePlanetMaterial`, and `makeSkyMaterial` (`src/shaders.js`), along with the camera-centred sky dome and `EquirectangularReflectionMapping` `scene.environment` setup (`src/main.js`, `src/textures.js`), adapted from Week 9 `race/_build/game.src.js` (Steps 4–6) and `lab7-solution/envlab.js`.
  - `colourTexture` / `loadAsync` texture configuration (`SRGBColorSpace`, mipmaps, `getMaxAnisotropy()`, wrapping modes in `src/textures.js`) adapted from Week 9 `race/_build/game.src.js` (Step 2) and `lab7-solution/main.js`.
  - Directional `PCFShadowMap` setup and ship-following orthographic shadow box (`src/main.js`) adapted from Week 9 `race/_build/game.src.js` (Steps 13–14).
  - Animation-loop boilerplate in `src/main.js` (`renderer.render` pass-counter wrapper, `0.05 s` `realDt` clamp, `dt = 0` pause freeze, 0.5 s FPS window, resize handler, and `key` / `setPointerCapture` drag listeners) adapted from `run()` in Week 9 `race/lib.js`.
  - God-mode free-camera controls (`enterGodMode`, `turnFree`, `updateFree` in `src/camera.js`) adapted from `CameraRig` (`startFree`, `turnFree`, `updateFree`) in Week 9 `race/lib.js` (with the ground-plane `y` clamp removed for space flight).
  - `InstancedMesh` transform/colour updates (`Matrix4.compose`, `setMatrixAt`, `setColorAt` in `src/asteroids.js`) and `+z`-forward local frame / `traverse` shadow setup (`src/ship.js`) adapted from `buildScenery` and `makeCar` in Week 9 `race/lib.js`.
- **AI Use (Google Gemini):**
  - Asked Gemini to explain parts of the Week 9 reference codebase (`race/_build/game.src.js`, `race/lib.js`); kept the takeaways when adapting `sphUV`, shadow setup, and free-camera controls.
  - Asked Gemini for cleanup and refactoring suggestions; kept module simplifications across `src/`.
  - `assets/spacecraft-hull/` PBR texture set is AI-generated (downloaded from CraftPBR under CC0 and kept for the ship hull).
  - Asked Gemini to generate a diagram visualizing the point-blank ray–sphere collision bug; kept as Diagram 1 in `report.pdf` (`screenshots/bug2_point_blank_ray_sphere.png`).
  - Asked Gemini to format Markdown tables and documentation; kept the formatted `README.md` layout.
