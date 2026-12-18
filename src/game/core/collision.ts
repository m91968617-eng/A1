import {
  HEAD_DAMAGE_SPEED,
  HEAD_FATAL_SPEED,
  HULL_DAMAGE_SPEED,
  HULL_FRICTION,
  HULL_RESTITUTION,
  WHEEL_RADIUS_EPS,
} from './constants';
import { clamp } from './rng';
import { TerrainQuery } from './terrain';
import {
  EffectiveVehicleSpec,
  PhysicsStepEvents,
  TerrainObstacle,
  TerrainSample,
  VehiclePhysicsState,
} from './types';

// Pre-allocated scratch structs to guarantee zero GC inside the 120 Hz physics loop.
const SCRATCH_SAMPLE: TerrainSample = { x: 0, y: 0, nx: 0, ny: 1, slope: 0, frictionMod: 1 };
const SCRATCH_OBS: TerrainObstacle[] = [];

export interface WheelProbeResult {
  grounded: boolean;
  contactX: number;
  contactY: number;
  normalX: number;
  normalY: number;
  compression: number;     // x = L0 - L
  wheelCenterX: number;
  wheelCenterY: number;
  bottomOutPenetration: number;
  frictionMod: number;
}

/**
 * Sweeps a single wheel along its local suspension strut axis against the terrain surface.
 * Writes directly into `out` (zero allocation).
 */
export function probeWheelAgainstTerrain(
  terrain: TerrainQuery,
  mountX: number,
  mountY: number,
  dirX: number,
  dirY: number,
  restLength: number,
  maxTravel: number,
  radius: number,
  out: WheelProbeResult,
): void {
  // Full-extension wheel center position
  const extX = mountX + dirX * restLength;
  const extY = mountY + dirY * restLength;

  // Sample terrain beneath full-extension wheel AND slightly left/right to catch sharp crests
  terrain.sample(extX, SCRATCH_SAMPLE);
  const cy = SCRATCH_SAMPLE.y;
  let bestNx = SCRATCH_SAMPLE.nx;
  let bestNy = SCRATCH_SAMPLE.ny;
  let bestFric = SCRATCH_SAMPLE.frictionMod;

  // Signed distance from wheel center to terrain plane along normal
  let planeDist = (extX - SCRATCH_SAMPLE.x) * bestNx + (extY - cy) * bestNy;

  // Probe flank points so wheel crests smoothly over ridges instead of sinking at edges
  const flank = radius * 0.52;
  terrain.sample(extX - flank, SCRATCH_SAMPLE);
  const distL = (extX - SCRATCH_SAMPLE.x) * SCRATCH_SAMPLE.nx + (extY - SCRATCH_SAMPLE.y) * SCRATCH_SAMPLE.ny;
  if (distL < planeDist) {
    planeDist = distL;
    bestNx = SCRATCH_SAMPLE.nx;
    bestNy = SCRATCH_SAMPLE.ny;
    bestFric = SCRATCH_SAMPLE.frictionMod;
  }

  terrain.sample(extX + flank, SCRATCH_SAMPLE);
  const distR = (extX - SCRATCH_SAMPLE.x) * SCRATCH_SAMPLE.nx + (extY - SCRATCH_SAMPLE.y) * SCRATCH_SAMPLE.ny;
  if (distR < planeDist) {
    planeDist = distR;
    bestNx = SCRATCH_SAMPLE.nx;
    bestNy = SCRATCH_SAMPLE.ny;
    bestFric = SCRATCH_SAMPLE.frictionMod;
  }

  const penetration = radius - planeDist;

  if (penetration <= WHEEL_RADIUS_EPS) {
    out.grounded = false;
    out.compression = 0;
    out.wheelCenterX = extX;
    out.wheelCenterY = extY;
    out.contactX = extX - bestNx * radius;
    out.contactY = extY - bestNy * radius;
    out.normalX = bestNx;
    out.normalY = bestNy;
    out.bottomOutPenetration = 0;
    out.frictionMod = bestFric;
    return;
  }

  // Project penetration along strut axis to determine spring compression
  const denom = Math.max(0.25, -(dirX * bestNx + dirY * bestNy));
  const rawCompression = penetration / denom;
  const compression = clamp(rawCompression, 0, maxTravel);
  const bottomOut = Math.max(0, rawCompression - maxTravel) * denom;

  const actualLength = restLength - compression;
  const wcx = mountX + dirX * actualLength + bestNx * bottomOut;
  const wcy = mountY + dirY * actualLength + bestNy * bottomOut;

  out.grounded = true;
  out.compression = compression;
  out.wheelCenterX = wcx;
  out.wheelCenterY = wcy;
  out.contactX = wcx - bestNx * radius;
  out.contactY = wcy - bestNy * radius;
  out.normalX = bestNx;
  out.normalY = bestNy;
  out.bottomOutPenetration = bottomOut;
  out.frictionMod = bestFric;
}

/**
 * Resolves chassis hull collision circles against terrain segments using Baumgarte-style
 * positional projection + restitution impulse + scraping friction.
 */
export function resolveHullTerrainCollisions(
  state: VehiclePhysicsState,
  spec: EffectiveVehicleSpec,
  terrain: TerrainQuery,
  cosA: number,
  sinA: number,
  events: PhysicsStepEvents,
): boolean {
  let roofOrHeadContact = false;
  const invMass = 1 / spec.mass;
  const invInertia = 1 / spec.inertia;
  const seismicFactor = state.abilityActive && spec.ability.id === 'seismic_brace' ? 0.5 : 1.0;

  for (let i = 0; i < spec.hull.length; i++) {
    const circle = spec.hull[i];
    const rx = circle.localX * cosA - circle.localY * sinA;
    const ry = circle.localX * sinA + circle.localY * cosA;
    const wx = state.x + rx;
    const wy = state.y + ry;

    terrain.sample(wx, SCRATCH_SAMPLE);
    const nx = SCRATCH_SAMPLE.nx;
    const ny = SCRATCH_SAMPLE.ny;
    const dist = (wx - SCRATCH_SAMPLE.x) * nx + (wy - SCRATCH_SAMPLE.y) * ny;
    const penetration = circle.radius - dist;

    if (penetration <= 0) continue;

    if (circle.name === 'roof' || circle.name === 'head') {
      roofOrHeadContact = true;
    }

    // Positional separation (damped projection prevents jitter/explosions)
    const corr = Math.min(penetration * 0.82, 0.55);
    state.x += nx * corr;
    state.y += ny * corr;

    // Velocity at contact point
    const vpx = state.vx - state.omega * ry;
    const vpy = state.vy + state.omega * rx;
    const vn = vpx * nx + vpy * ny;

    if (vn < 0) {
      const impactSpeed = -vn;
      state.collisionCount++;
      if (impactSpeed > state.lastImpactSpeed) {
        state.lastImpactSpeed = impactSpeed;
      }

      if (impactSpeed > events.impactStrength) {
        events.impactStrength = impactSpeed;
        events.impactX = wx - nx * circle.radius;
        events.impactY = wy - ny * circle.radius;
      }

      // Apply impact damage on significant hits
      if (circle.name === 'head') {
        if (impactSpeed >= HEAD_FATAL_SPEED) {
          state.headImpactFatal = true;
          state.hp = 0;
        } else if (impactSpeed >= HEAD_DAMAGE_SPEED) {
          const dmg = (impactSpeed - HEAD_DAMAGE_SPEED) * 11 * spec.impactAbsorption * seismicFactor;
          state.hp = Math.max(0, state.hp - dmg);
        }
      } else if (impactSpeed >= HULL_DAMAGE_SPEED) {
        const dmg = (impactSpeed - HULL_DAMAGE_SPEED) * 4.5 * spec.impactAbsorption * seismicFactor;
        state.hp = Math.max(0, state.hp - dmg);
      }

      const rnCross = rx * ny - ry * nx;
      const denom = invMass + rnCross * rnCross * invInertia;
      const jn = (-(1 + HULL_RESTITUTION) * vn) / denom;

      state.vx += jn * nx * invMass;
      state.vy += jn * ny * invMass;
      state.omega += rnCross * jn * invInertia;

      // Tangential scraping friction
      const tx = ny;
      const ty = -nx;
      const vt = vpx * tx + vpy * ty;
      const rtCross = rx * ty - ry * tx;
      const denomT = invMass + rtCross * rtCross * invInertia;
      const jtRaw = -vt / denomT;
      const jt = clamp(jtRaw, -HULL_FRICTION * jn, HULL_FRICTION * jn);

      state.vx += jt * tx * invMass;
      state.vy += jt * ty * invMass;
      state.omega += rtCross * jt * invInertia;
    }
  }

  return roofOrHeadContact;
}

/**
 * Resolves vehicle collisions with smashable obstacles (crates, barriers, boulders).
 * Transfers realistic impulse drag and marks obstacle broken so it scatters as debris.
 */
export function resolveObstacleCollisions(
  state: VehiclePhysicsState,
  spec: EffectiveVehicleSpec,
  terrain: TerrainQuery,
  events: PhysicsStepEvents,
): void {
  if (!terrain.getObstaclesNear) return;

  const halfW = spec.width * 0.56 + 0.8;
  terrain.getObstaclesNear(state.x - halfW, state.x + halfW, SCRATCH_OBS);
  if (SCRATCH_OBS.length === 0) return;

  const vRadius = Math.max(spec.width * 0.42, spec.height * 0.58);
  const seismicFactor = state.abilityActive && spec.ability.id === 'seismic_brace' ? 0.4 : 1.0;

  for (let i = 0; i < SCRATCH_OBS.length; i++) {
    const obs = SCRATCH_OBS[i];
    const dx = obs.x - state.x;
    const dy = obs.y - state.y;
    const distSq = dx * dx + dy * dy;
    const minDist = vRadius + obs.radius;

    if (distSq >= minDist * minDist) continue;

    const speed = Math.hypot(state.vx, state.vy);
    const massRatio = obs.mass / (spec.mass + obs.mass);

    // Drag vehicle realistically proportional to obstacle mass
    const slowdown = clamp(1 - massRatio * 0.65, 0.72, 0.96);
    state.vx *= slowdown;
    state.vy += 0.35 * massRatio;
    state.collisionCount++;

    // Slight hull damage for heavy boulders/high-speed hits
    const baseDmg = obs.kind === 'boulder' ? 8 : obs.kind === 'barrier' ? 3 : 1.5;
    const dmg = baseDmg * clamp(speed / 12, 0.35, 1.8) * spec.impactAbsorption * seismicFactor;
    state.hp = Math.max(0, state.hp - dmg);

    // Smash & launch obstacle debris
    obs.broken = true;
    obs.vx = state.vx * (1.1 + massRatio * 0.5) + (dx >= 0 ? 4.5 : -4.5);
    obs.vy = Math.max(3.8, Math.abs(state.vx) * 0.32 + 2.8);
    obs.omega = (dx >= 0 ? -1 : 1) * (6 + Math.random() * 6);

    events.obstacleHit = obs;
    if (speed > events.impactStrength) {
      events.impactStrength = Math.max(events.impactStrength, clamp(speed * 0.55, 4, 14));
      events.impactX = obs.x;
      events.impactY = obs.y;
    }
  }
}
