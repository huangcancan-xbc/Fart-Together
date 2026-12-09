import { PlayerInput } from '../../types/game';

export interface InputCallbacks {
  onRestartRequested?: () => void;
  onUserGesture?: () => void;
  onLobbyOrbitDelta?: (deltaRad: number) => void;
}

/**
 * Decoupled keyboard + camera-relative pointer/touch input manager.
 * Transforms WASD / Arrow / Stick steering cleanly relative to the live chase camera yaw
 * so pressing W always drives forward along curved bends, rings, and lake crossings!
 */
export class InputController {
  private keysDown = new Set<string>();
  private aimAngle = 0;
  private wasFarting = false;
  private pointerActive = false;
  private pointerOrigin = { x: 0, y: 0 };
  private lastPointerX = 0;
  private pointerStick = { x: 0, z: 0 };
  private lobbyDragMode = false;

  private virtualStick = { x: 0, z: 0 };
  private virtualFarting = false;

  private targetEl: HTMLElement | null = null;
  private callbacks: InputCallbacks;

  constructor(callbacks: InputCallbacks = {}) {
    this.callbacks = callbacks;
  }

  attach(canvasContainer: HTMLElement): void {
    this.targetEl = canvasContainer;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clearHeldKeys);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    canvasContainer.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clearHeldKeys);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    if (this.targetEl) {
      this.targetEl.removeEventListener('pointerdown', this.onPointerDown);
    }
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.clearHeldKeys();
  }

  setLobbyDragMode(enabled: boolean): void {
    this.lobbyDragMode = enabled;
    if (enabled) {
      this.pointerActive = false;
      this.pointerStick = { x: 0, z: 0 };
    }
  }

  resetAim(initialYaw = 0): void {
    this.aimAngle = initialYaw;
    this.wasFarting = false;
    this.pointerActive = false;
    this.pointerStick = { x: 0, z: 0 };
    this.virtualStick = { x: 0, z: 0 };
    this.virtualFarting = false;
  }

  setVirtualStick(x: number, z: number): void {
    this.virtualStick = { x, z };
    this.callbacks.onUserGesture?.();
  }

  setVirtualFarting(farting: boolean): void {
    this.virtualFarting = farting;
    this.callbacks.onUserGesture?.();
  }

  private clearHeldKeys = (): void => {
    this.keysDown.clear();
    this.pointerActive = false;
    this.pointerStick = { x: 0, z: 0 };
    this.virtualFarting = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) this.clearHeldKeys();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.callbacks.onUserGesture?.();
    if (e.metaKey || e.ctrlKey || e.altKey) {
      this.clearHeldKeys();
      return;
    }

    if (e.code === 'Space' || e.code.startsWith('Arrow')) {
      e.preventDefault();
    }

    if (e.code === 'KeyR' && !e.repeat) {
      this.callbacks.onRestartRequested?.();
      return;
    }

    if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      this.keysDown.delete('KeyD');
      this.keysDown.delete('ArrowRight');
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      this.keysDown.delete('KeyA');
      this.keysDown.delete('ArrowLeft');
    } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
      this.keysDown.delete('KeyS');
      this.keysDown.delete('ArrowDown');
    } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
      this.keysDown.delete('KeyW');
      this.keysDown.delete('ArrowUp');
    }

    this.keysDown.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.callbacks.onUserGesture?.();
    this.pointerActive = true;
    this.pointerOrigin = { x: e.clientX, y: e.clientY };
    this.lastPointerX = e.clientX;
    this.pointerStick = { x: 0, z: 0 };
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerActive) return;
    if ((e.buttons & 1) === 0 && e.pointerType === 'mouse') {
      this.pointerActive = false;
      this.pointerStick = { x: 0, z: 0 };
      return;
    }
    if (this.lobbyDragMode) {
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.callbacks.onLobbyOrbitDelta?.(dx * 0.009);
      return;
    }
    const maxR = 68;
    const dx = Math.max(-maxR, Math.min(maxR, e.clientX - this.pointerOrigin.x));
    const dy = Math.max(-maxR, Math.min(maxR, e.clientY - this.pointerOrigin.y));
    this.pointerStick = { x: dx / maxR, z: dy / maxR };
  };

  private onPointerUp = (): void => {
    this.pointerActive = false;
    this.pointerStick = { x: 0, z: 0 };
  };

  poll(cameraForwardYaw = 0): PlayerInput {
    let rawX = 0;
    let rawZ = 0;

    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) rawX -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) rawX += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) rawZ -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) rawZ += 1;

    if (rawX === 0 && rawZ === 0) {
      if (Math.hypot(this.virtualStick.x, this.virtualStick.z) > 0.1) {
        rawX = this.virtualStick.x;
        rawZ = this.virtualStick.z;
      } else if (!this.lobbyDragMode && this.pointerActive && Math.hypot(this.pointerStick.x, this.pointerStick.z) > 0.14) {
        rawX = this.pointerStick.x;
        rawZ = this.pointerStick.z;
      }
    }

    const mag = Math.hypot(rawX, rawZ);
    if (mag > 1) {
      rawX /= mag;
      rawZ /= mag;
    }

    // Transform screen-space steering into world XZ using the live camera yaw!
    const cosY = Math.cos(cameraForwardYaw);
    const sinY = Math.sin(cameraForwardYaw);
    const moveX = rawX * cosY + rawZ * sinY;
    const moveZ = -rawX * sinY + rawZ * cosY;

    if (mag > 0.08) {
      this.aimAngle = Math.atan2(-moveX, -moveZ);
    }

    const farting =
      this.keysDown.has('Space') ||
      this.keysDown.has('Enter') ||
      (!this.lobbyDragMode && this.pointerActive) ||
      this.virtualFarting;

    // Rising edge fires immediate single-tap toot; holding continues jet stream!
    const tapTriggered = !this.wasFarting && farting;
    this.wasFarting = farting;

    return {
      moveX,
      moveZ,
      aimAngle: this.aimAngle,
      farting,
      tapTriggered,
    };
  }
}
