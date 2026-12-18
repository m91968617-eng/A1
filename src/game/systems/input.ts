import { InputState } from '../core/types';

export type ControlAction = 'gas' | 'brake' | 'rotateLeft' | 'rotateRight' | 'ability';

export interface InputCallbacks {
  onStartOrConfirm?: () => void;
  onPauseToggle?: () => void;
  onQuickRestart?: () => void;
  onMuteToggle?: () => void;
  onUserGesture?: () => void;
}

/**
 * Unified keyboard + multi-touch pointer input controller.
 * Clears held keys on blur/visibilitychange so inputs never stick.
 */
export class InputController {
  private keys = new Set<string>();
  private touchCounts: Record<ControlAction, number> = {
    gas: 0,
    brake: 0,
    rotateLeft: 0,
    rotateRight: 0,
    ability: 0,
  };
  private callbacks: InputCallbacks;
  private attached = false;

  public readonly state: InputState = {
    gas: false,
    brake: false,
    rotateLeft: false,
    rotateRight: false,
    ability: false,
  };

  constructor(callbacks: InputCallbacks) {
    this.callbacks = callbacks;
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (
      code === 'ArrowRight' ||
      code === 'ArrowLeft' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }
    this.callbacks.onUserGesture?.();

    const wasDown = this.keys.has(code);
    this.keys.add(code);

    if (!wasDown) {
      if (code === 'Escape' || code === 'KeyP') {
        this.callbacks.onPauseToggle?.();
      } else if (code === 'KeyR') {
        this.callbacks.onQuickRestart?.();
      } else if (code === 'KeyM') {
        this.callbacks.onMuteToggle?.();
      } else if (code === 'Enter' || code === 'Space') {
        this.callbacks.onStartOrConfirm?.();
      }
    }

    this.syncState();
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    this.syncState();
  };

  private handleClear = () => {
    this.clearAll();
  };

  private handleVisibility = () => {
    if (document.hidden) {
      this.clearAll();
    }
  };

  public attach(): void {
    if (this.attached || typeof window === 'undefined') return;
    this.attached = true;
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleClear);
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  public detach(): void {
    if (!this.attached || typeof window === 'undefined') return;
    this.attached = false;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleClear);
    document.removeEventListener('visibilitychange', this.handleVisibility);
  }

  public setTouchControl(action: ControlAction, active: boolean): void {
    if (active) {
      this.callbacks.onUserGesture?.();
      this.touchCounts[action]++;
    } else {
      this.touchCounts[action] = Math.max(0, this.touchCounts[action] - 1);
    }
    this.syncState();
  }

  public clearAll(): void {
    this.keys.clear();
    this.touchCounts.gas = 0;
    this.touchCounts.brake = 0;
    this.touchCounts.rotateLeft = 0;
    this.touchCounts.rotateRight = 0;
    this.touchCounts.ability = 0;
    this.syncState();
  }

  private syncState(): void {
    this.state.gas =
      this.touchCounts.gas > 0 || this.keys.has('ArrowRight') || this.keys.has('KeyD');
    this.state.brake =
      this.touchCounts.brake > 0 || this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    this.state.rotateLeft =
      this.touchCounts.rotateLeft > 0 || this.keys.has('ArrowUp') || this.keys.has('KeyW');
    this.state.rotateRight =
      this.touchCounts.rotateRight > 0 || this.keys.has('ArrowDown') || this.keys.has('KeyS');
    this.state.ability =
      this.touchCounts.ability > 0 || this.keys.has('Space');
  }
}
