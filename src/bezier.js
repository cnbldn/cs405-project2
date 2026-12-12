import * as THREE from "three/webgpu";

const _a0 = new THREE.Vector3(),
  _a1 = new THREE.Vector3(),
  _a2 = new THREE.Vector3();
const _b0 = new THREE.Vector3(),
  _b1 = new THREE.Vector3();

// Cubic Bézier point at t in [0, 1] (de Casteljau)
export function evalBezier(p0, p1, p2, p3, t, out = new THREE.Vector3()) {
  _a0.lerpVectors(p0, p1, t);
  _a1.lerpVectors(p1, p2, t);
  _a2.lerpVectors(p2, p3, t);
  _b0.lerpVectors(_a0, _a1, t);
  _b1.lerpVectors(_a1, _a2, t);
  return out.lerpVectors(_b0, _b1, t);
}

// Derivative dP/dt; divide by duration T for velocity
export function evalBezierDerivative(
  p0,
  p1,
  p2,
  p3,
  t,
  out = new THREE.Vector3(),
) {
  const s = 1 - t;
  const w0 = 3 * s * s,
    w1 = 6 * s * t,
    w2 = 3 * t * t;
  return out.set(
    w0 * (p1.x - p0.x) + w1 * (p2.x - p1.x) + w2 * (p3.x - p2.x),
    w0 * (p1.y - p0.y) + w1 * (p2.y - p1.y) + w2 * (p3.y - p2.y),
    w0 * (p1.z - p0.z) + w1 * (p2.z - p1.z) + w2 * (p3.z - p2.z),
  );
}

// P1 = P0 + v0 * T/3, P2 = P3 - v3 * T/3
export function makeVelocityBezier(
  startPos,
  startVel,
  endPos,
  endVel,
  duration,
) {
  return {
    p0: startPos.clone(),
    p1: startPos.clone().addScaledVector(startVel, duration / 3),
    p2: endPos.clone().addScaledVector(endVel, -duration / 3),
    p3: endPos.clone(),
  };
}

// Piecewise cubic Bézier with C¹ joints: Q1 = 2*Q0 - prev.P2
export function makeC1Path(joints, firstP1, incomingP2s) {
  const n = joints.length - 1;
  const segments = [];

  for (let k = 0; k < n; k++) {
    const p0 = joints[k].clone();
    const p3 = joints[k + 1].clone();
    const p2 = incomingP2s[k].clone();
    const p1 =
      k === 0
        ? firstP1.clone()
        : p0
            .clone()
            .multiplyScalar(2)
            .sub(segments[k - 1].p2);
    segments.push({ p0, p1, p2, p3 });
  }

  return {
    segments,
    evaluate(globalT, out = new THREE.Vector3()) {
      const scaled = THREE.MathUtils.clamp(globalT, 0, 1) * n;
      const idx = Math.min(n - 1, Math.floor(scaled));
      const seg = segments[idx];
      return evalBezier(seg.p0, seg.p1, seg.p2, seg.p3, scaled - idx, out);
    },
  };
}

export class BezierChase {
  constructor(duration = 0.4) {
    this.duration = duration;
    this.p0 = new THREE.Vector3();
    this.p1 = new THREE.Vector3();
    this.p2 = new THREE.Vector3();
    this.p3 = new THREE.Vector3();
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.t = 0;
  }

  reset(pos, vel) {
    const T = this.duration;
    this.p0.copy(pos);
    this.p1.copy(pos).addScaledVector(vel, T / 3);
    this.p3.copy(pos).addScaledVector(vel, T);
    this.p2.copy(this.p3).addScaledVector(vel, -T / 3);
    this.pos.copy(pos);
    this.vel.copy(vel);
    this.t = 0;
  }

  update(dt, desiredPos, targetVel) {
    const T = this.duration;
    this.t += dt / T;
    const u = Math.min(1, this.t);
    evalBezier(this.p0, this.p1, this.p2, this.p3, u, this.pos);
    evalBezierDerivative(
      this.p0,
      this.p1,
      this.p2,
      this.p3,
      u,
      this.vel,
    ).divideScalar(T);

    if (this.t >= 0.25) {
      this.p0.copy(this.pos);
      this.p1.copy(this.pos).addScaledVector(this.vel, T / 3);
      this.p3.copy(desiredPos).addScaledVector(targetVel, T);
      this.p2.copy(this.p3).addScaledVector(targetVel, -T / 3);
      this.t = 0;
    }
    return this.pos;
  }
}
