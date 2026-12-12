import * as THREE from "three/webgpu";
import {
  evalBezier,
  evalBezierDerivative,
  makeVelocityBezier,
  makeC1Path,
  BezierChase,
} from "./bezier.js";

const VIEWS = [
  {
    name: "Chase",
    posOffset: new THREE.Vector3(0, 4.0, -14.0),
    lookOffset: new THREE.Vector3(0, 0.8, 25.0),
  },
  {
    name: "Cockpit",
    posOffset: new THREE.Vector3(0, 1.25, 1.0),
    lookOffset: new THREE.Vector3(0, 1.0, 45.0),
  },
];

const _tmpPos = new THREE.Vector3();
const _tmpLook = new THREE.Vector3();
const _tmpVel = new THREE.Vector3();
const _invQuat = new THREE.Quaternion();
const _zero = new THREE.Vector3(0, 0, 0);

export class CameraRig {
  constructor(camera, ship) {
    this.camera = camera;
    this.ship = ship;

    this.viewIndex = 0;
    this.phase = "INTRO";

    this.introPosPath = null;
    this.introLookPath = null;
    this.introT = 0;
    this.introDuration = 3.0;

    this.chasePos = new BezierChase(0.4);
    this.chaseLook = new BezierChase(0.34);

    this.transPosCurve = null;
    this.transLookCurve = null;
    this.transT = 0;
    this.transDuration = 0.7;

    this.worldPos = new THREE.Vector3();
    this.worldLook = new THREE.Vector3();
    this.localPos = new THREE.Vector3();
    this.localLook = new THREE.Vector3();

    this.godMode = "OFF";
    this.freeYaw = 0;
    this.freePitch = 0;
    this.freeVel = new THREE.Vector3();
    this.savedPos = new THREE.Vector3();
    this.savedLook = new THREE.Vector3();
    this.returnPosCurve = null;
    this.returnLookCurve = null;
    this.returnT = 0;
    this.returnDuration = 0.9;

    this.startIntro();
  }

  get viewName() {
    if (this.godMode === "FREE") return "God Mode (Free)";
    if (this.godMode === "RETURNING") return "God Mode (Return)";
    if (this.phase === "INTRO") return "Intro Fly-In";
    if (this.phase === "TRANSITION")
      return `Transition -> ${VIEWS[this.viewIndex].name}`;
    return VIEWS[this.viewIndex].name;
  }

  // Two-segment C¹ fly-in path in the ship's frame ending at the chase view
  startIntro() {
    this.godMode = "OFF";
    this.viewIndex = 0;
    this.phase = "INTRO";
    this.introT = 0;

    const endPos = VIEWS[0].posOffset;
    const endLook = VIEWS[0].lookOffset;

    this.introPosPath = makeC1Path(
      [
        new THREE.Vector3(12, 4.5, 14),
        new THREE.Vector3(7, 3.8, -3),
        endPos.clone(),
      ],
      new THREE.Vector3(12, 4.2, 9),
      [
        new THREE.Vector3(10, 3.8, 3),
        endPos.clone(), // P2 = P3 so local velocity is zero at arrival
      ],
    );

    this.introLookPath = makeC1Path(
      [
        new THREE.Vector3(0, 0.4, 1),
        new THREE.Vector3(0, 0.65, 12),
        endLook.clone(),
      ],
      new THREE.Vector3(0, 0.45, 4),
      [new THREE.Vector3(0, 0.55, 7), endLook.clone()],
    );

    this.introPosPath.evaluate(0, this.localPos);
    this.introLookPath.evaluate(0, this.localLook);
    this._applyLocal();
  }

  // Transition curve is defined in the ship's local frame so its target moves with the ship
  switchView() {
    if (this.godMode !== "OFF" || this.phase === "INTRO") return;

    let startPos, startLook, startPosVel, startLookVel;
    if (this.phase === "TRANSITION") {
      const cP = this.transPosCurve,
        cL = this.transLookCurve;
      startPos = evalBezier(cP.p0, cP.p1, cP.p2, cP.p3, this.transT);
      startPosVel = evalBezierDerivative(
        cP.p0,
        cP.p1,
        cP.p2,
        cP.p3,
        this.transT,
      ).divideScalar(this.transDuration);
      startLook = evalBezier(cL.p0, cL.p1, cL.p2, cL.p3, this.transT);
      startLookVel = evalBezierDerivative(
        cL.p0,
        cL.p1,
        cL.p2,
        cL.p3,
        this.transT,
      ).divideScalar(this.transDuration);
    } else {
      startPos = this.ship.root.worldToLocal(this.worldPos.clone());
      startLook = this.ship.root.worldToLocal(this.worldLook.clone());
      if (this.viewIndex === 0) {
        _invQuat.copy(this.ship.root.quaternion).invert();
        startPosVel = this.chasePos.vel
          .clone()
          .sub(this.ship.vel)
          .applyQuaternion(_invQuat);
        startLookVel = this.chaseLook.vel
          .clone()
          .sub(this.ship.vel)
          .applyQuaternion(_invQuat);
      } else {
        startPosVel = new THREE.Vector3();
        startLookVel = new THREE.Vector3();
      }
    }

    this.viewIndex = (this.viewIndex + 1) % VIEWS.length;
    const target = VIEWS[this.viewIndex];
    this.transPosCurve = makeVelocityBezier(
      startPos,
      startPosVel,
      target.posOffset,
      _zero,
      this.transDuration,
    );
    this.transLookCurve = makeVelocityBezier(
      startLook,
      startLookVel,
      target.lookOffset,
      _zero,
      this.transDuration,
    );
    this.transT = 0;
    this.phase = "TRANSITION";
  }

  update(dt) {
    if (this.phase === "INTRO") {
      this.introT += dt / this.introDuration;
      const u = Math.min(1, this.introT);
      this.introPosPath.evaluate(u, this.localPos);
      this.introLookPath.evaluate(u, this.localLook);
      this._applyLocal();
      if (this.introT >= 1) {
        this._initChase();
        this.phase = "ACTIVE";
      }
      return;
    }

    if (this.phase === "TRANSITION") {
      this.transT += dt / this.transDuration;
      if (this.transT >= 1) {
        this.localPos.copy(VIEWS[this.viewIndex].posOffset);
        this.localLook.copy(VIEWS[this.viewIndex].lookOffset);
        this._applyLocal();
        if (this.viewIndex === 0) this._initChase();
        this.phase = "ACTIVE";
      } else {
        const cP = this.transPosCurve,
          cL = this.transLookCurve;
        evalBezier(cP.p0, cP.p1, cP.p2, cP.p3, this.transT, this.localPos);
        evalBezier(cL.p0, cL.p1, cL.p2, cL.p3, this.transT, this.localLook);
        this._applyLocal();
      }
      return;
    }

    const view = VIEWS[this.viewIndex];
    if (this.viewIndex === 1) {
      this.localPos.copy(view.posOffset);
      this.localLook.copy(view.lookOffset);
      this._applyLocal();
    } else {
      _tmpPos.copy(this.ship.pos).add(view.posOffset);
      _tmpLook.set(
        this.ship.pos.x + this.ship.steerX * 4,
        this.ship.pos.y + view.lookOffset.y + this.ship.steerY * 3,
        this.ship.pos.z + view.lookOffset.z,
      );
      _tmpVel.set(
        this.ship.vel.x * 0.35,
        this.ship.vel.y * 0.35,
        this.ship.vel.z,
      );

      this.worldPos.copy(this.chasePos.update(dt, _tmpPos, _tmpVel));
      this.worldLook.copy(this.chaseLook.update(dt, _tmpLook, _tmpVel));
      this.camera.position.copy(this.worldPos);
      this.camera.lookAt(this.worldLook);
    }
  }

  enterGodMode() {
    if (this.godMode === "OFF") {
      this.savedPos.copy(this.worldPos);
      this.savedLook.copy(this.worldLook);
    }
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    this.freeYaw = Math.atan2(dir.x, dir.z);
    this.freePitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
    this.freeVel.set(0, 0, 0);
    this.godMode = "FREE";
  }

  turnFree(dx, dy) {
    this.freeYaw -= dx * 0.004;
    this.freePitch = THREE.MathUtils.clamp(
      this.freePitch - dy * 0.004,
      -1.5,
      1.5,
    );
  }

  updateFree(realDt, key) {
    const fwd = this._freeForward();
    const right = new THREE.Vector3(
      -Math.cos(this.freeYaw),
      0,
      Math.sin(this.freeYaw),
    );

    const move = new THREE.Vector3();
    if (key.w || key.arrowup) move.add(fwd);
    if (key.s || key.arrowdown) move.sub(fwd);
    if (key.d || key.arrowright) move.add(right);
    if (key.a || key.arrowleft) move.sub(right);
    if (key.e) move.y += 1;
    if (key.q) move.y -= 1;
    if (move.lengthSq() > 0) move.normalize();

    const speed = key.shift ? 180 : 45;
    this.freeVel.copy(move).multiplyScalar(speed);
    this.camera.position.addScaledVector(this.freeVel, realDt);
    this.camera.lookAt(this.camera.position.clone().add(fwd));
  }

  startGodReturn() {
    this.godMode = "RETURNING";
    this.returnT = 0;

    const dir = this._freeForward();
    const dist = Math.max(10, this.savedPos.distanceTo(this.savedLook));
    const freeLook = this.camera.position.clone().addScaledVector(dir, dist);

    this.returnPosCurve = makeVelocityBezier(
      this.camera.position,
      this.freeVel,
      this.savedPos,
      _zero,
      this.returnDuration,
    );
    this.returnLookCurve = makeVelocityBezier(
      freeLook,
      this.freeVel,
      this.savedLook,
      _zero,
      this.returnDuration,
    );
  }

  updateGodReturn(realDt) {
    this.returnT += realDt / this.returnDuration;
    if (this.returnT >= 1) {
      this.camera.position.copy(this.savedPos);
      this.camera.lookAt(this.savedLook);
      this.worldPos.copy(this.savedPos);
      this.worldLook.copy(this.savedLook);
      this.godMode = "OFF";
      return true;
    }
    const cP = this.returnPosCurve,
      cL = this.returnLookCurve;
    evalBezier(cP.p0, cP.p1, cP.p2, cP.p3, this.returnT, _tmpPos);
    evalBezier(cL.p0, cL.p1, cL.p2, cL.p3, this.returnT, _tmpLook);
    this.camera.position.copy(_tmpPos);
    this.camera.lookAt(_tmpLook);
    return false;
  }

  _freeForward() {
    return new THREE.Vector3(
      Math.sin(this.freeYaw) * Math.cos(this.freePitch),
      Math.sin(this.freePitch),
      Math.cos(this.freeYaw) * Math.cos(this.freePitch),
    );
  }

  _applyLocal() {
    this.ship.root.updateMatrixWorld(true);
    this.worldPos.copy(this.localPos).applyMatrix4(this.ship.root.matrixWorld);
    this.worldLook
      .copy(this.localLook)
      .applyMatrix4(this.ship.root.matrixWorld);
    this.camera.position.copy(this.worldPos);
    this.camera.lookAt(this.worldLook);
  }

  _initChase() {
    this.chasePos.reset(this.worldPos, this.ship.vel);
    this.chaseLook.reset(this.worldLook, this.ship.vel);
  }
}
