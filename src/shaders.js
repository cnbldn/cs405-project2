import * as THREE from "three/webgpu";
import {
  vec2,
  vec3,
  atan,
  asin,
  fract,
  select,
  abs,
  dFdx,
  dFdy,
  texture,
  positionGeometry,
} from "three/tsl";

// Direction vector -> equirectangular (u, v)
export function sphUV(d) {
  return vec2(
    atan(d.z, d.x)
      .div(2 * Math.PI)
      .add(0.5),
    asin(d.y.clamp(-1, 1)).div(Math.PI).add(0.5),
  );
}

// Avoid the mipmap seam where u wraps 1 -> 0 by picking derivatives from a shifted copy
export function wrapped(tex, st) {
  const st2 = vec2(fract(st.x.add(0.5)), st.y);
  const pick = (d) =>
    select(abs(d(st).x).lessThan(abs(d(st2).x)), d(st), d(st2));
  return texture(tex, st).grad(pick(dFdx), pick(dFdy));
}

export function makePlanetMaterial(planetTex) {
  const mat = new THREE.MeshStandardNodeMaterial({
    roughness: 0.8,
    envMapIntensity: 0.05,
  });
  // Object-space position keeps the map fixed when the planet rotates, negate z for outside view
  const p = positionGeometry.normalize();
  mat.colorNode = wrapped(planetTex, sphUV(vec3(p.x, p.y, p.z.negate())));
  return mat;
}

export function makeSkyMaterial(skyTex) {
  const mat = new THREE.MeshBasicNodeMaterial({
    side: THREE.BackSide,
    depthWrite: false,
  });
  mat.colorNode = wrapped(skyTex, sphUV(positionGeometry.normalize()));
  return mat;
}
