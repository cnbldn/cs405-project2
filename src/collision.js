import * as THREE from "three/webgpu";

const _d = new THREE.Vector3();
const _f = new THREE.Vector3();

export function spheresOverlap(c1, r1, c2, r2) {
  const sumR = r1 + r2;
  return c1.distanceToSquared(c2) < sumR * sumR;
}

// Ray-segment vs sphere for p(u) = segStart + u*(segEnd - segStart), u in [0, 1]
export function intersectSegmentSphere(segStart, segEnd, center, radius) {
  _d.subVectors(segEnd, segStart);
  _f.subVectors(segStart, center);

  const c = _f.dot(_f) - radius * radius;
  if (c <= 0) return 0;

  const a = _d.dot(_d);
  if (a === 0) return null;

  const halfB = _f.dot(_d);
  if (halfB > 0) return null;

  const disc = halfB * halfB - a * c;
  if (disc < 0) return null;

  const u = (-halfB - Math.sqrt(disc)) / a;
  return u <= 1 ? u : null;
}
