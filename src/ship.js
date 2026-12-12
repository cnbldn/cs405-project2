import * as THREE from "three/webgpu";

export const SHIP_MIN_SPEED = 22;
export const SHIP_CRUISE_SPEED = 36;
export const SHIP_MAX_SPEED = 55;
export const SHIP_RADIUS = 3.0;

const CORRIDOR_X = 75;
const CORRIDOR_Y = 45;

// Local frame: +z forward, +y up, +x left
// Hierarchy: hull -> wing -> engine -> flame
export class Ship {
  constructor(textures) {
    this.root = new THREE.Group();
    this.root.name = "hull";

    // albedo.png is very dark, scale it up so textures are more visible
    const hullMat = new THREE.MeshStandardNodeMaterial({
      color: new THREE.Color(2.2, 2.3, 2.5),
      map: textures.ship.color,
      normalMap: textures.ship.normal,
      roughnessMap: textures.ship.roughness,
      metalness: 0.4,
    });
    const canopyMat = new THREE.MeshStandardNodeMaterial({
      color: 0xb8d8ff,
      roughness: 0.05,
      metalness: 1.0,
    });
    const flameMat = new THREE.MeshBasicNodeMaterial({ color: 0x38c8ff });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.75, 4.2), hullMat);
    this.root.add(body);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.0, 4), hullMat);
    nose.rotation.set(Math.PI / 2, Math.PI / 4, 0);
    nose.position.set(0, 0, 3.1);
    this.root.add(nose);

    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 16, 12),
      canopyMat,
    );
    canopy.scale.set(0.85, 0.65, 1.7);
    canopy.position.set(0, 0.45, 0.6);
    this.root.add(canopy);

    this.flames = [];
    for (const side of [1, -1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.75, 0, -0.3);
      this.root.add(wing);

      const wingBox = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.12, 1.4),
        hullMat,
      );
      wingBox.position.set(side * 1.2, 0, 0);
      wing.add(wingBox);

      const engine = new THREE.Group();
      engine.position.set(side * 1.3, -0.25, -0.1);
      wing.add(engine);

      const pod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 1.8, 12),
        hullMat,
      );
      pod.rotation.x = Math.PI / 2;
      engine.add(pod);

      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 1.4, 10),
        flameMat,
      );
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(0, 0, -1.6);
      engine.add(flame);
      this.flames.push(flame);
    }

    this.root.traverse((o) => {
      if (o.isMesh && o.material !== flameMat) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.pos.set(0, 0, 0);
    this.speed = SHIP_CRUISE_SPEED;
    this.steerX = 0;
    this.steerY = 0;
    this.vel.set(0, 0, this.speed);
    this.animTime = 0;
    this.invuln = 0;
    this.root.visible = true;
    this.root.position.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.root.updateMatrixWorld(true);
  }

  update(dt, key) {
    this.animTime += dt;

    const accel = (key.e || key.shift ? 1 : 0) - (key.q || key.z ? 1 : 0);
    this.speed = THREE.MathUtils.clamp(
      this.speed + accel * 25 * dt,
      SHIP_MIN_SPEED,
      SHIP_MAX_SPEED,
    );

    const wantX =
      (key.a || key.arrowleft ? 1 : 0) - (key.d || key.arrowright ? 1 : 0);
    const wantY =
      (key.w || key.arrowup ? 1 : 0) - (key.s || key.arrowdown ? 1 : 0);

    const k = 1 - Math.exp(-9 * dt);
    this.steerX += (wantX - this.steerX) * k;
    this.steerY += (wantY - this.steerY) * k;

    let vx = this.steerX * 32;
    let vy = this.steerY * 24;
    if (
      (this.pos.x >= CORRIDOR_X && vx > 0) ||
      (this.pos.x <= -CORRIDOR_X && vx < 0)
    )
      vx = 0;
    if (
      (this.pos.y >= CORRIDOR_Y && vy > 0) ||
      (this.pos.y <= -CORRIDOR_Y && vy < 0)
    )
      vy = 0;

    this.vel.set(vx, vy, this.speed);
    this.pos.addScaledVector(this.vel, dt);
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -CORRIDOR_X, CORRIDOR_X);
    this.pos.y = THREE.MathUtils.clamp(this.pos.y, -CORRIDOR_Y, CORRIDOR_Y);

    this.root.position.copy(this.pos);
    this.root.rotation.order = "YXZ";
    this.root.rotation.y = this.steerX * 0.22;
    this.root.rotation.x = -this.steerY * 0.2;
    this.root.rotation.z = -this.steerX * 0.42;
    this.root.updateMatrixWorld(true);

    const throttle =
      (this.speed - SHIP_MIN_SPEED) / (SHIP_MAX_SPEED - SHIP_MIN_SPEED);
    const pulse =
      (0.7 + 0.7 * throttle) * (0.9 + 0.15 * Math.sin(this.animTime * 40));
    for (const f of this.flames) {
      f.scale.set(1, pulse, 1);
      f.position.z = -0.9 - 0.7 * pulse;
    }

    if (this.invuln > 0) {
      this.invuln = Math.max(0, this.invuln - dt);
      this.root.visible =
        this.invuln <= 0 || Math.floor(this.invuln * 10) % 2 === 0;
    }
  }

  getNoseWorld(outPos, outForward) {
    outPos.set(0, 0, 4.2).applyMatrix4(this.root.matrixWorld);
    outForward.set(0, 0, 1).applyQuaternion(this.root.quaternion);
  }
}
