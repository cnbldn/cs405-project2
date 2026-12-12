import * as THREE from "three/webgpu";
import { intersectSegmentSphere } from "./collision.js";

const FIRE_COOLDOWN = 0.18;
const LASER_SPEED = 280;
const LASER_LIFETIME = 2.2;
const BOLT_RADIUS = 0.6;

const _nosePos = new THREE.Vector3();
const _fwd = new THREE.Vector3();

export class Lasers {
  constructor(scene, textures) {
    this.group = new THREE.Group();
    scene.add(this.group);

    this.cooldown = 0;
    this.bolts = [];
    this.explosions = [];

    this.boltGeom = new THREE.BoxGeometry(0.22, 0.22, 4.0);
    this.boltMat = new THREE.MeshBasicNodeMaterial({ color: 0x33ff99 });

    this.fragGeom = new THREE.BoxGeometry(1, 1, 1);
    this.fragMat = new THREE.MeshStandardNodeMaterial({
      map: textures.asteroid.color,
      normalMap: textures.asteroid.normal,
      roughnessMap: textures.asteroid.roughness,
    });
    this.flashGeom = new THREE.SphereGeometry(0.5, 12, 8);
  }

  reset() {
    this.cooldown = 0;
    for (const b of this.bolts) this.group.remove(b.mesh);
    this.bolts.length = 0;

    for (const ex of this.explosions) {
      this.group.remove(ex.flash);
      ex.flash.material.dispose();
      for (const f of ex.fragments) this.group.remove(f.mesh);
    }
    this.explosions.length = 0;
  }

  fire(ship) {
    if (this.cooldown > 0) return;
    this.cooldown = FIRE_COOLDOWN;

    ship.getNoseWorld(_nosePos, _fwd);
    const mesh = new THREE.Mesh(this.boltGeom, this.boltMat);
    mesh.position.copy(_nosePos);
    mesh.quaternion.copy(ship.root.quaternion);
    this.group.add(mesh);

    this.bolts.push({
      mesh,
      pos: _nosePos.clone(),
      prevPos: _nosePos.clone(),
      vel: _fwd.clone().multiplyScalar(LASER_SPEED + ship.speed),
      age: 0,
    });
  }

  spawnExplosion(center, radius) {
    const flashMat = new THREE.MeshBasicNodeMaterial({
      color: 0xffaa33,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const flash = new THREE.Mesh(this.flashGeom, flashMat);
    flash.position.copy(center);
    flash.scale.setScalar(radius * 2);
    this.group.add(flash);

    const fragments = [];
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(this.fragGeom, this.fragMat);
      const size = radius * 0.28;
      mesh.scale.setScalar(size);
      mesh.position.copy(center);

      const dir = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5,
      ).normalize();
      this.group.add(mesh);
      fragments.push({
        mesh,
        vel: dir.multiplyScalar(18 + Math.random() * 22),
        size,
      });
    }

    this.explosions.push({ flash, fragments, radius, age: 0, duration: 0.55 });
  }

  update(dt, key, ship, asteroids) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (key[" "]) this.fire(ship);

    let kills = 0;

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.age += dt;
      b.prevPos.copy(b.pos);
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);

      let bestU = Infinity;
      let hit = null;
      for (const ast of asteroids.items) {
        if (!ast.active) continue;
        const u = intersectSegmentSphere(
          b.prevPos,
          b.pos,
          ast.pos,
          ast.radius + BOLT_RADIUS,
        );
        if (u !== null && u < bestU) {
          bestU = u;
          hit = ast;
        }
      }

      if (hit) {
        asteroids.destroy(hit);
        this.spawnExplosion(hit.pos, hit.radius);
        kills++;
        this.group.remove(b.mesh);
        this.bolts.splice(i, 1);
        continue;
      }

      if (b.age >= LASER_LIFETIME) {
        this.group.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }

    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.age += dt;
      const t = ex.age / ex.duration;
      if (t >= 1) {
        this.group.remove(ex.flash);
        ex.flash.material.dispose();
        for (const f of ex.fragments) this.group.remove(f.mesh);
        this.explosions.splice(i, 1);
        continue;
      }

      ex.flash.scale.setScalar(ex.radius * (2 + 4 * t));
      ex.flash.material.opacity = 0.9 * (1 - t);
      for (const f of ex.fragments) {
        f.mesh.position.addScaledVector(f.vel, dt);
        f.mesh.rotation.x += 5 * dt;
        f.mesh.rotation.y += 4 * dt;
        f.mesh.scale.setScalar(f.size * (1 - t));
      }
    }

    return kills;
  }
}
