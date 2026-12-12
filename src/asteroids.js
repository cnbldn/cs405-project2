import * as THREE from "three/webgpu";

export const ASTEROID_COUNT = 48;
const BOUND_X = 80;
const BOUND_Y = 48;

const _mat = new THREE.Matrix4();
const _zeroScale = new THREE.Vector3(0, 0, 0);
const _stepQuat = new THREE.Quaternion();

export class AsteroidField {
  constructor(scene, textures, starDir) {
    this.starDir = starDir;

    const geometry = new THREE.SphereGeometry(1, 16, 12);
    const material = new THREE.MeshStandardNodeMaterial({
      map: textures.asteroid.color,
      normalMap: textures.asteroid.normal,
      roughnessMap: textures.asteroid.roughness,
    });

    this.mesh = new THREE.InstancedMesh(geometry, material, ASTEROID_COUNT);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false; // base geometry sits at the origin
    scene.add(this.mesh);

    this.items = [];
    this.reset();
  }

  reset() {
    this.items.length = 0;

    const tints = [
      [0.9, 0.85, 0.78],
      [0.95, 0.65, 0.5],
      [0.62, 0.6, 0.65],
      [0.75, 0.86, 0.95],
      [0.9, 0.78, 0.56],
    ];

    for (let i = 0; i < ASTEROID_COUNT; i++) {
      const z = 150 + ((i + Math.random() * 0.8) / ASTEROID_COUNT) * 3240;
      const spreadX = i % 3 === 0 ? 30 : 72;
      const spreadY = i % 3 === 0 ? 20 : 42;
      const x = (Math.random() - 0.5) * 2 * spreadX;
      const y = (Math.random() - 0.5) * 2 * spreadY;

      const baseR =
        i % 6 === 2 ? 11 + Math.random() * 4.5 : 3.8 + Math.random() * 5.5;
      const sx = baseR * (0.8 + Math.random() * 0.4);
      const sy = baseR * (0.8 + Math.random() * 0.4);
      const sz = baseR * (0.8 + Math.random() * 0.4);
      const radius = (sx + sy + sz) / 3;

      const quat = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(
          Math.random() * 6.28,
          Math.random() * 6.28,
          Math.random() * 6.28,
        ),
      );
      const tumbleAxis = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5,
      ).normalize();
      const tumbleSpeed = 0.4 + Math.random() * 1.2;

      let pos = new THREE.Vector3(x, y, z);
      let vel =
        i % 3 !== 1
          ? new THREE.Vector3(
              (Math.random() - 0.5) * 18,
              (Math.random() - 0.5) * 12,
              0,
            )
          : new THREE.Vector3(0, 0, 0);

      // Put a smaller asteroid up-sun of each large one so it casts a visible shadow
      if (i % 6 === 3) {
        const big = this.items[i - 1];
        pos = big.pos
          .clone()
          .addScaledVector(this.starDir, big.radius + radius + 5);
        vel = big.vel.clone();
      }

      const pal = tints[i % tints.length];
      const shade = 0.8 + Math.random() * 0.35;
      this.mesh.setColorAt(
        i,
        new THREE.Color(pal[0] * shade, pal[1] * shade, pal[2] * shade),
      );

      const item = {
        index: i,
        active: true,
        pos,
        vel,
        quat,
        tumbleAxis,
        tumbleSpeed,
        scale: new THREE.Vector3(sx, sy, sz),
        radius,
      };
      this.items.push(item);

      _mat.compose(item.pos, item.quat, item.scale);
      this.mesh.setMatrixAt(i, _mat);
    }

    this.mesh.instanceColor.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt) {
    for (let i = 0; i < this.items.length; i++) {
      const a = this.items[i];
      if (!a.active) continue;

      a.pos.addScaledVector(a.vel, dt);
      if (a.pos.x > BOUND_X || a.pos.x < -BOUND_X) {
        a.pos.x = THREE.MathUtils.clamp(a.pos.x, -BOUND_X, BOUND_X);
        a.vel.x *= -1;
      }
      if (a.pos.y > BOUND_Y || a.pos.y < -BOUND_Y) {
        a.pos.y = THREE.MathUtils.clamp(a.pos.y, -BOUND_Y, BOUND_Y);
        a.vel.y *= -1;
      }

      _stepQuat.setFromAxisAngle(a.tumbleAxis, a.tumbleSpeed * dt);
      a.quat.premultiply(_stepQuat).normalize();

      _mat.compose(a.pos, a.quat, a.scale);
      this.mesh.setMatrixAt(i, _mat);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  destroy(a) {
    a.active = false;
    _mat.compose(a.pos, a.quat, _zeroScale);
    this.mesh.setMatrixAt(a.index, _mat);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
