import * as THREE from 'three';
import { GamePhase, PlayerSimState, RaftSimState } from '../../types/game';
import { CourseSpline } from '../level/CourseSpline';

function shortestAngleDelta(current: number, target: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class CameraController {
  private camera: THREE.PerspectiveCamera;
  private lookTarget = new THREE.Vector3(0, 0.75, 2.2);
  private trauma = 0;
  private fovKick = 0;
  private baseFov = 54;
  private shakeScale = 1.0;

  /** Live smoothed forward yaw angle (0 = looking toward -Z) along the curved course. */
  private chaseYaw = 0;
  /** Interactive drag-to-spin offset on the Start Screen! */
  private lobbyUserOrbit = 0;

  constructor(camera: THREE.PerspectiveCamera, startPos: [number, number, number]) {
    this.camera = camera;
    this.camera.fov = this.baseFov;
    const angle = 0.34;
    const radius = 5.95;
    this.camera.position.set(
      startPos[0] + Math.sin(angle) * radius,
      startPos[1] + 2.15,
      startPos[2] + Math.cos(angle) * radius
    );
    this.lookTarget.set(startPos[0], startPos[1] + 0.38, startPos[2] - 2.4);
    this.camera.lookAt(this.lookTarget);
  }

  getCameraForwardYaw(): number {
    return this.chaseYaw;
  }

  addLobbyOrbit(deltaRad: number): void {
    this.lobbyUserOrbit += deltaRad;
  }

  resetLobbyOrbit(startPos?: [number, number, number]): void {
    this.lobbyUserOrbit = 0;
    if (startPos) {
      const angle = 0.34;
      const radius = 5.95;
      this.camera.position.set(
        startPos[0] + Math.sin(angle) * radius,
        startPos[1] + 2.15,
        startPos[2] + Math.cos(angle) * radius
      );
      this.lookTarget.set(startPos[0], startPos[1] + 0.42, startPos[2] - 1.5);
      this.camera.lookAt(this.lookTarget);
    }
  }

  setShakeScale(scale: number): void {
    this.shakeScale = scale;
  }

  addTrauma(amount: number, fovImpulse = 0): void {
    this.trauma = Math.min(1.0, this.trauma + amount);
    this.fovKick = Math.min(10, this.fovKick + fovImpulse);
  }

  update(
    dt: number,
    time: number,
    phase: GamePhase,
    raft: RaftSimState,
    player: PlayerSimState,
    spline: CourseSpline
  ): void {
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();

    if (phase === 'lobby') {
      // Sunny 3/4 Front Showcase looking right into the vibrant Candy Waterpark START arch & props!
      const gentleSway = Math.sin(time * 0.42) * 0.22;
      const angle = 0.34 + gentleSway + this.lobbyUserOrbit;
      const radius = 5.95;
      desiredPos.set(
        raft.position[0] + Math.sin(angle) * radius,
        raft.position[1] + 2.15,
        raft.position[2] + Math.cos(angle) * radius
      );
      // Frame the smiling animal cleanly in the upper-center while showcasing the START arch behind!
      desiredLook.set(raft.position[0], raft.position[1] + 0.42, raft.position[2] - 1.5);
    } else if (phase === 'frozen_gameover' || player.failureReason !== null) {
      const angle = time * 0.85;
      desiredPos.set(
        player.worldPos[0] + Math.sin(angle) * 5.2,
        player.worldPos[1] + 2.6,
        player.worldPos[2] + Math.cos(angle) * 5.2
      );
      desiredLook.set(player.worldPos[0], player.worldPos[1] + 0.85, player.worldPos[2]);
    } else if (phase === 'victory') {
      const angle = time * 0.65;
      desiredPos.set(
        raft.position[0] + Math.sin(angle) * 6.6,
        raft.position[1] + 3.4,
        raft.position[2] + Math.cos(angle) * 6.6
      );
      desiredLook.set(raft.position[0], raft.position[1] + 1.15, raft.position[2]);
    } else {
      // Smoothly align chase camera behind the local curved CourseSpline forward tangent (handles >150° hairpins!)
      const proj = spline.project(raft.position[0], raft.position[2]);
      const lookAhead = spline.sampleAtS(Math.min(spline.totalLength, proj.s + 16));
      const targetYaw = Math.atan2(-lookAhead.tx, -lookAhead.tz);
      this.chaseYaw += shortestAngleDelta(this.chaseYaw, targetYaw) * Math.min(1, dt * 4.4);

      const fwdX = -Math.sin(this.chaseYaw);
      const fwdZ = -Math.cos(this.chaseYaw);
      const speedZoom = Math.min(3.5, raft.speed * 0.16);
      const distBack = 9.5 + speedZoom * 0.65;

      desiredPos.set(
        raft.position[0] - fwdX * distBack,
        raft.position[1] + 5.35 + speedZoom * 0.35,
        raft.position[2] - fwdZ * distBack
      );
      desiredLook.set(
        raft.position[0] + fwdX * 12.2,
        raft.position[1] + 1.15,
        raft.position[2] + fwdZ * 12.2
      );
    }

    const posLerp = Math.min(1, dt * (phase === 'lobby' ? 5.5 : 6.0));
    const lookLerp = Math.min(1, dt * 7.5);
    this.camera.position.lerp(desiredPos, posLerp);
    this.lookTarget.lerp(desiredLook, lookLerp);

    if (this.trauma > 0.005) {
      const mag = this.trauma * this.trauma * 0.7 * this.shakeScale;
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
      this.trauma = Math.max(0, this.trauma - dt * 2.4);
    }

    const targetFov = this.baseFov + Math.min(8, raft.speed * 0.35) + this.fovKick;
    this.fovKick = Math.max(0, this.fovKick - dt * 14);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this.lookTarget);
  }
}
