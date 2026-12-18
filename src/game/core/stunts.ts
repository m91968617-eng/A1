import { FLIP_STUNT_THRESHOLD } from './constants';
import { StuntEvent, VehiclePhysicsState } from './types';

export interface StuntCounters {
  flipsThisRun: number;
  totalAirTime: number;
  totalWheelieTime: number;
  obstaclesSmashed: number;
  comboMultiplier: number;
  comboTimer: number;
  pendingBonus: number;
  recentStunt: StuntEvent | null;
}

/**
 * Pure stunt detection tracker: backflips, frontflips, long jumps, big air, wheelies, clean landings.
 */
export class StuntTracker {
  private nextId = 1;
  private prevGrounded = 2;
  private prevAirTime = 0;
  private prevAirStartX = 0;
  private wheelieAwardedBucket = 0;
  private nextMilestone = 100;

  public counters: StuntCounters = {
    flipsThisRun: 0,
    totalAirTime: 0,
    totalWheelieTime: 0,
    obstaclesSmashed: 0,
    comboMultiplier: 1,
    comboTimer: 0,
    pendingBonus: 0,
    recentStunt: null,
  };

  public reset(): void {
    this.prevGrounded = 2;
    this.prevAirTime = 0;
    this.prevAirStartX = 0;
    this.wheelieAwardedBucket = 0;
    this.nextMilestone = 100;
    this.counters.flipsThisRun = 0;
    this.counters.totalAirTime = 0;
    this.counters.totalWheelieTime = 0;
    this.counters.obstaclesSmashed = 0;
    this.counters.comboMultiplier = 1;
    this.counters.comboTimer = 0;
    this.counters.pendingBonus = 0;
    this.counters.recentStunt = null;
  }

  public emit(label: string, baseCredits: number, nowMs: number): StuntEvent {
    this.counters.comboTimer = 4.2;
    this.counters.comboMultiplier = Math.min(5, this.counters.comboMultiplier + 0.5);
    const total = Math.round(baseCredits * this.counters.comboMultiplier);
    this.counters.pendingBonus += total;

    const ev: StuntEvent = {
      id: this.nextId++,
      label,
      bonusCredits: total,
      multiplier: this.counters.comboMultiplier,
      timestamp: nowMs,
    };
    this.counters.recentStunt = ev;
    return ev;
  }

  public update(state: VehiclePhysicsState, dt: number, nowMs: number): StuntEvent | null {
    let emitted: StuntEvent | null = null;

    // Combo decay timer
    if (this.counters.comboTimer > 0) {
      this.counters.comboTimer -= dt;
      if (this.counters.comboTimer <= 0) {
        this.counters.comboMultiplier = 1;
      }
    }

    // Track flips while airborne
    if (state.groundedCount === 0) {
      this.counters.totalAirTime += dt;
      if (state.airRotationAccum >= FLIP_STUNT_THRESHOLD) {
        state.airRotationAccum -= Math.PI * 2;
        state.backFlips++;
        this.counters.flipsThisRun++;
        emitted = this.emit('Backflip', 250, nowMs);
      } else if (state.airRotationAccum <= -FLIP_STUNT_THRESHOLD) {
        state.airRotationAccum += Math.PI * 2;
        state.frontFlips++;
        this.counters.flipsThisRun++;
        emitted = this.emit('Frontflip', 300, nowMs);
      }
    } else if (this.prevGrounded === 0) {
      // Landing evaluation
      const jumpDist = state.x - this.prevAirStartX;
      if (this.prevAirTime >= 1.25 && jumpDist >= 16) {
        emitted = this.emit(`Long Jump ${Math.round(jumpDist)}m`, 180, nowMs);
      } else if (this.prevAirTime >= 1.35) {
        emitted = this.emit(`Air Time ${this.prevAirTime.toFixed(1)}s`, 120, nowMs);
      }
    }

    // Wheelie tracking
    if (state.wheelieTimer > 0) {
      this.counters.totalWheelieTime += dt;
      const bucket = Math.floor(state.wheelieTimer / 2.0);
      if (bucket > this.wheelieAwardedBucket) {
        this.wheelieAwardedBucket = bucket;
        emitted = this.emit('Wheelie', 110, nowMs);
      }
    } else {
      this.wheelieAwardedBucket = 0;
    }

    // Distance milestones
    if (state.maxDistance >= this.nextMilestone) {
      emitted = this.emit(`${this.nextMilestone}m Reached`, 100 + Math.floor(this.nextMilestone * 0.4), nowMs);
      this.nextMilestone += this.nextMilestone < 500 ? 100 : 250;
    }

    this.prevGrounded = state.groundedCount;
    this.prevAirTime = state.airTime;
    this.prevAirStartX = state.airStartX;

    return emitted;
  }

  public clearExpiredStunt(nowMs: number): void {
    if (this.counters.recentStunt && nowMs - this.counters.recentStunt.timestamp > 2100) {
      this.counters.recentStunt = null;
    }
  }
}
