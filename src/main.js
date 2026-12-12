import * as THREE from "three/webgpu";
import { loadTextures } from "./textures.js";
import { makePlanetMaterial, makeSkyMaterial } from "./shaders.js";
import { Ship, SHIP_RADIUS } from "./ship.js";
import { AsteroidField } from "./asteroids.js";
import { Lasers } from "./lasers.js";
import { CameraRig } from "./camera.js";
import { spheresOverlap } from "./collision.js";

const MAX_LIVES = 3;
const PLANET_RADIUS = 240;
const PLANET_WIN_RADIUS = PLANET_RADIUS * 1.5;
const PLANET_POS = new THREE.Vector3(0, 0, 3800);
const STAR_DIR = new THREE.Vector3(-0.75, 0.38, -0.54).normalize();

async function init() {
  const renderer = new THREE.WebGPURenderer({ antialias: true });
  await renderer.init();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.appendChild(renderer.domElement);
  const backend = renderer.backend.isWebGPUBackend ? "WebGPU" : "WebGL 2";

  let passes = 0;
  const rawRender = renderer.render.bind(renderer);
  renderer.render = (...args) => {
    passes++;
    return rawRender(...args);
  };

  const scene = new THREE.Scene();
  // Near 0.5, far 6500 keeps the planet at z = 3800 inside the frustum without z-fighting nearby
  const camera = new THREE.PerspectiveCamera(
    60,
    innerWidth / innerHeight,
    0.5,
    6500,
  );

  const star = new THREE.DirectionalLight(0xfff4e0, 2.8);
  star.position.copy(STAR_DIR).multiplyScalar(220);
  star.castShadow = true;
  star.shadow.mapSize.set(2048, 2048);
  star.shadow.radius = 2;
  star.shadow.bias = -0.0005;
  star.shadow.normalBias = 0.02;

  const box = star.shadow.camera;
  box.left = box.bottom = -95;
  box.right = box.top = 95;
  box.near = 1;
  box.far = 450;
  box.updateProjectionMatrix();

  scene.add(star, star.target);
  scene.add(new THREE.AmbientLight(0x182236, 0.15));

  const textures = await loadTextures(renderer);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(5000, 32, 16),
    makeSkyMaterial(textures.sky),
  );
  dome.rotation.set(0, -Math.PI / 2, 0.32);
  dome.renderOrder = -1;
  scene.add(dome);

  scene.environment = textures.sky;
  scene.environmentRotation.copy(dome.rotation);

  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(PLANET_RADIUS, 48, 32),
    makePlanetMaterial(textures.planet),
  );
  planet.position.copy(PLANET_POS);
  planet.rotation.set(0, -1.7, 0.22);
  scene.add(planet);

  const ship = new Ship(textures);
  scene.add(ship.root);

  const asteroids = new AsteroidField(scene, textures, STAR_DIR);
  const lasers = new Lasers(scene, textures);
  const rig = new CameraRig(camera, ship);

  let state = "START";
  let lives = MAX_LIVES;
  let score = 0;

  const key = {};
  let dragging = false,
    lx = 0,
    ly = 0;
  const clearInput = () => {
    for (const k in key) key[k] = false;
    dragging = false;
  };

  const el = (id) => document.getElementById(id);
  const ui = {
    lives: el("hud-lives"),
    score: el("hud-score"),
    distance: el("hud-distance"),
    speed: el("hud-speed"),
    camera: el("hud-camera"),
    tech: el("hud-tech"),
    godBanner: el("god-banner"),
    startOverlay: el("start-overlay"),
    pauseOverlay: el("pause-overlay"),
    endOverlay: el("end-overlay"),
    endTitle: el("end-title"),
    endMsg: el("end-msg"),
    endScore: el("end-score"),
  };

  function updateUI() {
    ui.startOverlay.classList.toggle("hidden", state !== "START");
    ui.pauseOverlay.classList.toggle("hidden", state !== "PAUSED");
    ui.endOverlay.classList.toggle(
      "hidden",
      state !== "WIN" && state !== "GAMEOVER",
    );
    ui.godBanner.classList.toggle("hidden", state !== "GOD");
  }

  function startRun() {
    lives = MAX_LIVES;
    score = 0;

    ship.reset();
    asteroids.reset();
    lasers.reset();
    clearInput();

    state = "PLAYING";
    rig.startIntro();
    updateUI();
  }

  function endRun(won) {
    state = won ? "WIN" : "GAMEOVER";
    ship.root.visible = true;
    ui.endTitle.textContent = won ? "Target Planet Reached!" : "Game Over";
    ui.endMsg.textContent = won
      ? `Arrived with ${lives} life${lives === 1 ? "" : "s"} left.`
      : "All three lives lost.";
    ui.endScore.textContent = String(score);
    updateUI();
  }

  function togglePause() {
    state = state === "PLAYING" ? "PAUSED" : "PLAYING";
    updateUI();
  }

  function toggleGodMode() {
    if (state === "PLAYING" || state === "PAUSED") {
      state = "GOD";
      ship.root.visible = true;
      rig.enterGodMode();
    } else if (rig.godMode === "FREE") {
      rig.startGodReturn();
    } else {
      rig.enterGodMode();
    }
    dragging = false;
    updateUI();
  }

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    const first = !key[k];
    key[k] = true;
    if (e.key.startsWith("Arrow") || e.key === " ") e.preventDefault();
    if (!first) return;

    if (state === "START" && (k === "enter" || k === " ")) startRun();
    else if (k === "r" && state !== "START") startRun();
    else if (k === "p" && (state === "PLAYING" || state === "PAUSED"))
      togglePause();
    else if (
      k === "g" &&
      (state === "PLAYING" || state === "PAUSED" || state === "GOD")
    )
      toggleGodMode();
    else if (k === "c" && state === "PLAYING") rig.switchView();
  });
  window.addEventListener("keyup", (e) => {
    key[e.key.toLowerCase()] = false;
  });
  window.addEventListener("blur", clearInput);

  const cv = renderer.domElement;
  cv.addEventListener("pointerdown", (e) => {
    if (state !== "GOD" || rig.godMode !== "FREE") return;
    dragging = true;
    lx = e.clientX;
    ly = e.clientY;
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener("pointermove", (e) => {
    if (!dragging || state !== "GOD" || rig.godMode !== "FREE") return;
    rig.turnFree(e.clientX - lx, e.clientY - ly);
    lx = e.clientX;
    ly = e.clientY;
  });
  cv.addEventListener("pointerup", () => {
    dragging = false;
  });

  el("btn-start").addEventListener("click", (e) => {
    e.currentTarget.blur();
    startRun();
  });
  el("btn-resume").addEventListener("click", (e) => {
    e.currentTarget.blur();
    togglePause();
  });
  el("btn-restart").addEventListener("click", (e) => {
    e.currentTarget.blur();
    startRun();
  });

  const onResize = () => {
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", onResize);
  onResize();
  updateUI();

  let last = performance.now();
  let fps = 60,
    frames = 0,
    acc = 0;

  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const realDt = Math.min(0.05, (now - last) / 1000);
    last = now;

    // Pause and God mode stop game time (dt = 0) while keeping the render loop running
    const dt = state === "PLAYING" ? realDt : 0;

    if (state === "PLAYING") {
      ship.update(dt, key);
      asteroids.update(dt);
      score += lasers.update(dt, key, ship, asteroids);

      if (ship.invuln <= 0) {
        for (const ast of asteroids.items) {
          if (!ast.active) continue;
          if (spheresOverlap(ship.pos, SHIP_RADIUS, ast.pos, ast.radius)) {
            asteroids.destroy(ast);
            lasers.spawnExplosion(ast.pos, ast.radius);
            lives--;
            if (lives <= 0) endRun(false);
            else ship.invuln = 2.0;
            break;
          }
        }
      }

      if (
        state === "PLAYING" &&
        spheresOverlap(ship.pos, SHIP_RADIUS, PLANET_POS, PLANET_WIN_RADIUS)
      ) {
        endRun(true);
      }

      rig.update(dt);
    } else if (state === "GOD") {
      if (rig.godMode === "FREE") {
        rig.updateFree(realDt, key);
      } else if (rig.godMode === "RETURNING" && rig.updateGodReturn(realDt)) {
        state = "PLAYING";
        updateUI();
      }
    }

    // Aim shadow box 45 m ahead of the ship to cover both the ship and nearby asteroids
    star.target.position.set(ship.pos.x, ship.pos.y, ship.pos.z + 45);
    star.position.copy(star.target.position).addScaledVector(STAR_DIR, 220);

    dome.position.copy(camera.position);
    planet.rotation.y += 0.12 * dt;

    passes = 0;
    renderer.render(scene, camera);

    const dist = Math.round(ship.pos.distanceTo(PLANET_POS) - PLANET_RADIUS);
    ui.lives.textContent = `${lives} / ${MAX_LIVES}`;
    ui.score.textContent = String(score);
    ui.distance.textContent = `${dist} m`;
    ui.speed.textContent = `${Math.round(ship.speed)} m/s`;
    ui.camera.textContent = rig.viewName;

    frames++;
    acc += realDt;
    if (acc >= 0.5) {
      fps = frames / acc;
      frames = 0;
      acc = 0;
    }
    ui.tech.textContent =
      `${backend} · Three.js r${THREE.REVISION} · ${passes} passes/frame · ${fps.toFixed(0)} fps` +
      (state === "PAUSED" ? " · PAUSED" : "");
  });
}

init().catch((err) => {
  const box = document.getElementById("error-box");
  box.classList.remove("hidden");
  box.textContent = (err && err.stack) || err;
  console.error(err);
});
