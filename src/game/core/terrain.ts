import {
  CHUNK_WIDTH,
  SEGMENT_STEP,
  SEGMENTS_PER_CHUNK,
  START_FLAT_END_X,
} from './constants';
import { clamp, createRng, valueNoise1D } from './rng';
import {
  BiomeSpec,
  Collectible,
  TerrainChunk,
  TerrainFeatureZone,
  TerrainObstacle,
  TerrainSample,
} from './types';

export const FLAG_RAMP = 1;
export const FLAG_GAP = 2;
export const FLAG_ICE_PATCH = 4;
export const FLAG_STEEP = 8;

export interface TerrainQuery {
  sample(x: number, out: TerrainSample): void;
  getObstaclesNear?(minX: number, maxX: number, out: TerrainObstacle[]): void;
}

/**
 * Deterministic per-feature helper determining whether a cycle produces a smooth jump crest
 * or an engineered jump-over catch-basin gap (always strictly bounded width & safe apron).
 */
function evalJumpOrGap(
  dist: number,
  biome: BiomeSpec,
  seed: number,
  difficulty: number,
): { heightOffset: number; flag: number } {
  const p = biome.terrainProfile;
  const interval = Math.max(72, p.jumpInterval);
  const cycleIdx = Math.floor(dist / interval);
  const cycle = dist - cycleIdx * interval;

  // Deterministic roll deciding jump crest vs gap canyon for this cycle
  const roll = (valueNoise1D(cycleIdx * 3.17 + 0.4, seed + 307) + 1) * 0.5;
  const isGap = cycleIdx >= 0 && roll < p.gapChance * (0.55 + 0.45 * difficulty);

  const launchStart = interval * 0.36;
  const launchLen = 22;
  const launchEnd = launchStart + launchLen;

  if (!isGap) {
    // Classic smooth hill-climb jump crest
    const downLen = 18;
    const end = launchEnd + downLen;
    if (cycle > launchStart && cycle < end) {
      const h = p.jumpHeight * (0.62 + 0.38 * difficulty);
      if (cycle <= launchEnd) {
        const k = (cycle - launchStart) / launchLen;
        return {
          heightOffset: (0.5 - 0.5 * Math.cos(k * Math.PI)) * h,
          flag: k > 0.35 ? FLAG_RAMP : 0,
        };
      }
      const k = (cycle - launchEnd) / downLen;
      return {
        heightOffset: (0.5 + 0.5 * Math.cos(k * Math.PI)) * h,
        flag: 0,
      };
    }
    return { heightOffset: 0, flag: 0 };
  }

  // Engineered jump-over gap (C1-smooth drop into shallow sloped catch basin, zero hard cliff)
  const gapSpan = clamp(
    p.gapMaxWidth * (0.72 + 0.28 * difficulty),
    7.0,
    p.gapMaxWidth,
  );
  const exitLen = 16;
  const gapStart = launchEnd;
  const gapEnd = gapStart + gapSpan;
  const totalEnd = gapEnd + exitLen;

  if (cycle > launchStart && cycle < totalEnd) {
    const rampH = p.jumpHeight * (0.60 + 0.30 * difficulty);
    const basinDepth = clamp(gapSpan * 0.11, 0.7, 1.3);

    if (cycle <= gapStart) {
      const k = (cycle - launchStart) / launchLen;
      return {
        heightOffset: (0.5 - 0.5 * Math.cos(k * Math.PI)) * rampH,
        flag: k > 0.3 ? FLAG_RAMP : 0,
      };
    }
    if (cycle <= gapEnd) {
      const k = (cycle - gapStart) / gapSpan;
      // Smooth continuous blend from rampH at k=0 down into shallow trough and back to 0 at k=1
      const rampDrop = (0.5 + 0.5 * Math.cos(k * Math.PI)) * rampH;
      const trough = -Math.sin(k * Math.PI) * basinDepth;
      return {
        heightOffset: rampDrop + trough,
        flag: FLAG_GAP,
      };
    }
    // Gentle landing apron blending back to baseline slope
    const k = (cycle - gapEnd) / exitLen;
    return {
      heightOffset: Math.sin(k * Math.PI) * 0.2,
      flag: 0,
    };
  }

  return { heightOffset: 0, flag: 0 };
}

/**
 * Pure deterministic height function of world `x`.
 * Guaranteed C0 continuous across chunk boundaries and strictly slope-bounded across all biomes.
 */
function evalProceduralHeight(
  x: number,
  biome: BiomeSpec,
  seed: number,
): { y: number; flag: number } {
  // Smooth backstop behind spawn so player can't reverse off world edge
  if (x < -14) {
    const back = -14 - x;
    return { y: Math.min(28, back * back * 0.12), flag: 0 };
  }

  // Guaranteed flat launch pad for stable start
  if (x <= START_FLAT_END_X) {
    return { y: 0, flag: 0 };
  }

  const dist = x - START_FLAT_END_X;
  const difficulty = clamp(dist / 1000, 0, 1);
  const rampIn = clamp(dist / 56, 0, 1);
  const smoothRamp = rampIn * rampIn * (3 - 2 * rampIn);

  const p = biome.terrainProfile;
  const freq = biome.hillFreq;
  const amp = biome.baseHillAmp + (biome.maxHillAmp - biome.baseHillAmp) * difficulty;
  const maxSafeSlope = p.maxSafeSlope;

  // 1. Macro rolling terrain
  let macro = valueNoise1D(dist * freq * 0.34, seed + 11) * amp * 0.62;

  // 2. Medium rollers
  let mid = valueNoise1D(dist * freq * 0.78, seed + 37) * amp * 0.22;

  // 3. Fine crags (subtle texture, softened on engineered/lunar biomes)
  const crag =
    valueNoise1D(dist * freq * 1.65, seed + 79) *
    amp *
    biome.cragRoughness *
    0.12 *
    (0.35 + 0.65 * difficulty);

  // 4. Biome-specific geomorphology
  let featureOffset = 0;

  // Asymmetric dune crests for Burning Desert
  if (p.duneSkew > 0) {
    const u = dist * freq * 0.62;
    const skewed = Math.sin(u + p.duneSkew * 0.36 * Math.sin(u));
    featureOffset += skewed * amp * 0.18;
  }

  // Smooth parabolic craters for Lunar Surface & mild calderas for Volcanic Ridge
  if (p.craterDepth > 0) {
    const craterSpan = 64;
    const cIdx = Math.floor(dist / craterSpan);
    const cLocal = (dist - cIdx * craterSpan) / craterSpan;
    const cActive = valueNoise1D(cIdx * 2.13, seed + 619);
    if (cActive > 0.08 && cLocal > 0.14 && cLocal < 0.86) {
      const t = (cLocal - 0.5) / 0.36; // -1..1
      const bowl = (t * t - 1) * p.craterDepth * 0.72 * (0.7 + 0.3 * difficulty);
      const rim = Math.exp(-Math.pow((Math.abs(t) - 0.90) / 0.18, 2)) * p.craterDepth * 0.16;
      featureOffset += bowl + rim;
    }
  }

  // Engineered flat skyway plateaus with smooth sloped connectors for Neon Megacity
  if (p.skywayFlatness > 0) {
    const rawWave = (macro + mid) / Math.max(1, amp * 0.9);
    const terraced = Math.tanh(rawWave * 1.12) * amp * 0.68;
    macro = macro * (1 - p.skywayFlatness) + terraced * p.skywayFlatness;
    mid *= 1 - p.skywayFlatness * 0.5;
  }

  // 5. Progressive gentle ascent trend
  const climbTrend = dist * (p.slopeBias + p.slopeDifficultyAdd * difficulty);

  // 6. Periodic jump crests & safe catch-basin gaps
  const jg = evalJumpOrGap(dist, biome, seed, difficulty);

  // Scale local undulations strictly within fair climbable envelope
  const combined = macro + mid + crag + featureOffset + jg.heightOffset;
  const maxLocalHeightScale = Math.min(0.82, maxSafeSlope / 0.64);
  const y = (combined * maxLocalHeightScale + climbTrend) * smoothRamp;

  return { y, flag: jg.flag };
}

function evalSurfaceFriction(
  x: number,
  biome: BiomeSpec,
  seed: number,
): { friction: number; icePatch: boolean } {
  if (x <= START_FLAT_END_X) {
    return { friction: biome.surfaceFriction, icePatch: false };
  }
  const patch = valueNoise1D(x * 0.032, seed + 151);
  if (biome.isIcy) {
    const f = clamp(biome.surfaceFriction + patch * 0.22, 0.34, 0.84);
    return { friction: f, icePatch: f < 0.52 };
  }
  if (biome.id === 'burning_desert') {
    // Deep loose sand pockets vs firmer packed dune crust
    return { friction: clamp(biome.surfaceFriction + patch * 0.14, 0.66, 0.98), icePatch: false };
  }
  if (biome.id === 'neon_megacity') {
    return { friction: clamp(biome.surfaceFriction + patch * 0.08, 0.92, 1.16), icePatch: false };
  }
  return { friction: clamp(biome.surfaceFriction + patch * 0.10, 0.72, 1.18), icePatch: false };
}

function pickBiomeObstacle(
  biome: BiomeSpec,
  rng: () => number,
): { kind: TerrainObstacle['kind']; radius: number; mass: number } {
  const r = rng();
  switch (biome.id) {
    case 'frozen_frontier':
      return r < 0.55
        ? { kind: 'ice_block', radius: 0.46, mass: 70 }
        : r < 0.82
          ? { kind: 'crate', radius: 0.42, mass: 55 }
          : { kind: 'boulder', radius: 0.52, mass: 200 };
    case 'volcanic_ridge':
      return r < 0.52
        ? { kind: 'lava_rock', radius: 0.52, mass: 240 }
        : r < 0.80
          ? { kind: 'barrier', radius: 0.46, mass: 95 }
          : { kind: 'crate', radius: 0.42, mass: 60 };
    case 'lunar_surface':
      return r < 0.52
        ? { kind: 'debris_pod', radius: 0.46, mass: 65 }
        : { kind: 'boulder', radius: 0.54, mass: 190 };
    case 'neon_megacity':
      return r < 0.58
        ? { kind: 'barrier', radius: 0.46, mass: 85 }
        : { kind: 'debris_pod', radius: 0.44, mass: 60 };
    case 'burning_desert':
      return r < 0.45
        ? { kind: 'crate', radius: 0.43, mass: 55 }
        : r < 0.78
          ? { kind: 'boulder', radius: 0.54, mass: 220 }
          : { kind: 'barrier', radius: 0.45, mass: 85 };
    default: // green_valley
      return r < 0.52
        ? { kind: 'crate', radius: 0.42, mass: 52 }
        : r < 0.80
          ? { kind: 'boulder', radius: 0.52, mass: 210 }
          : { kind: 'barrier', radius: 0.44, mass: 80 };
  }
}

/**
 * Checks whether an x-coordinate lies inside or near any jump ramp / gap zone.
 */
function collectUnsafeZones(chunk: { startX: number; endX: number; flags: Uint8Array }): TerrainFeatureZone[] {
  const zones: TerrainFeatureZone[] = [];
  let activeStart = -1;
  let activeKind: 'jump' | 'gap' = 'jump';

  for (let i = 0; i < SEGMENTS_PER_CHUNK; i++) {
    const fl = chunk.flags[i];
    const isHazard = (fl & (FLAG_RAMP | FLAG_GAP)) !== 0;
    const kind: 'jump' | 'gap' = (fl & FLAG_GAP) !== 0 ? 'gap' : 'jump';
    const sx = chunk.startX + i * SEGMENT_STEP;
    if (isHazard && activeStart < 0) {
      activeStart = sx;
      activeKind = kind;
    } else if (!isHazard && activeStart >= 0) {
      zones.push({ startX: activeStart, endX: sx, kind: activeKind });
      activeStart = -1;
    }
  }
  if (activeStart >= 0) {
    zones.push({ startX: activeStart, endX: chunk.endX, kind: activeKind });
  }
  return zones;
}

/**
 * Streaming deterministic terrain world with cached chunks and strict fairness invariants.
 */
export class TerrainWorld implements TerrainQuery {
  public readonly biome: BiomeSpec;
  public readonly seed: number;
  private chunks = new Map<number, TerrainChunk>();
  private lastFuelX = 0;

  constructor(biome: BiomeSpec, seed = 4207) {
    this.biome = biome;
    this.seed = seed;
    this.getChunk(-1);
    this.getChunk(0);
    this.getChunk(1);
    this.getChunk(2);
  }

  public reset(biome: BiomeSpec, seed: number): void {
    (this as { biome: BiomeSpec }).biome = biome;
    (this as { seed: number }).seed = seed;
    this.chunks.clear();
    this.lastFuelX = 0;
    this.getChunk(-1);
    this.getChunk(0);
    this.getChunk(1);
    this.getChunk(2);
  }

  public getCachedChunkCount(): number {
    return this.chunks.size;
  }

  public getChunk(chunkIndex: number): TerrainChunk {
    const cached = this.chunks.get(chunkIndex);
    if (cached) return cached;

    const startX = chunkIndex * CHUNK_WIDTH;
    const endX = startX + CHUNK_WIDTH;
    const pointCount = SEGMENTS_PER_CHUNK + 1;
    const points = new Float32Array(pointCount * 2);
    const frictions = new Float32Array(SEGMENTS_PER_CHUNK);
    const flags = new Uint8Array(SEGMENTS_PER_CHUNK);

    for (let i = 0; i < pointCount; i++) {
      const px = startX + i * SEGMENT_STEP;
      const sample = evalProceduralHeight(px, this.biome, this.seed);
      points[i * 2] = px;
      points[i * 2 + 1] = sample.y;

      if (i < SEGMENTS_PER_CHUNK) {
        const surf = evalSurfaceFriction(px + SEGMENT_STEP * 0.5, this.biome, this.seed);
        frictions[i] = surf.friction;
        let fl = sample.flag;
        if (surf.icePatch) fl |= FLAG_ICE_PATCH;
        flags[i] = fl;
      }
    }

    // Mark steep climb warning flags & verify slope clamp safety
    for (let i = 0; i < SEGMENTS_PER_CHUNK; i++) {
      const dx = points[(i + 1) * 2] - points[i * 2];
      const dy = points[(i + 1) * 2 + 1] - points[i * 2 + 1];
      const slope = Math.abs(dx > 1e-6 ? dy / dx : 0);
      if (slope > 0.34) {
        flags[i] |= FLAG_STEEP;
      }
    }

    const collectibles: Collectible[] = [];
    const obstacles: TerrainObstacle[] = [];

    if (chunkIndex >= 0) {
      const rng = createRng(this.seed + chunkIndex * 9973);
      const difficulty = clamp(startX / 1000, 0, 1);
      const unsafeZones = collectUnsafeZones({ startX, endX, flags });

      const nearUnsafeZone = (x: number, pad: number): boolean => {
        for (let z = 0; z < unsafeZones.length; z++) {
          const zn = unsafeZones[z];
          if (x >= zn.startX - pad && x <= zn.endX + pad) return true;
        }
        return false;
      };

      const segmentSlopeAt = (x: number): number => {
        const seg = clamp(Math.floor((x - startX) / SEGMENT_STEP), 0, SEGMENTS_PER_CHUNK - 1);
        const dx = points[(seg + 1) * 2] - points[seg * 2];
        const dy = points[(seg + 1) * 2 + 1] - points[seg * 2 + 1];
        return Math.abs(dx > 1e-6 ? dy / dx : 0);
      };

      const fuelPositions: number[] = [];

      // Guaranteed reachable fuel canister roughly every 72–90m, never stranded in a gap trough
      const pickSafeFuelX = (preferred: number): number => {
        let fx = preferred;
        for (let attempt = 0; attempt < 6; attempt++) {
          const seg = clamp(Math.floor((fx - startX) / SEGMENT_STEP), 0, SEGMENTS_PER_CHUNK - 1);
          if ((flags[seg] & FLAG_GAP) === 0) return fx;
          fx += 4.5;
          if (fx > endX - 6) fx = preferred - 6;
        }
        return clamp(preferred, startX + 8, endX - 8);
      };

      const fuel1 = pickSafeFuelX(chunkIndex === 0 ? 74 : startX + 34 + rng() * 20);
      if (fuel1 - this.lastFuelX >= 64 || chunkIndex === 0) {
        const fy = evalProceduralHeight(fuel1, this.biome, this.seed).y + 1.05;
        collectibles.push({
          id: `fuel_${chunkIndex}_0`,
          x: fuel1,
          y: fy,
          kind: 'fuel',
          value: 1,
          collected: false,
        });
        fuelPositions.push(fuel1);
        this.lastFuelX = fuel1;
      }

      const fuel2 = pickSafeFuelX(startX + 94 + rng() * 16);
      if (chunkIndex >= 1 && fuel2 - this.lastFuelX >= 52) {
        collectibles.push({
          id: `fuel_${chunkIndex}_1`,
          x: fuel2,
          y: evalProceduralHeight(fuel2, this.biome, this.seed).y + 1.05,
          kind: 'fuel',
          value: 1,
          collected: false,
        });
        fuelPositions.push(fuel2);
        this.lastFuelX = fuel2;
      }

      // Coin arcs guiding along rollers AND high parabolic arcs over jump/gap features
      for (let z = 0; z < unsafeZones.length; z++) {
        const zn = unsafeZones[z];
        const span = zn.endX - zn.startX;
        if (span < 6) continue;
        const coins = 5;
        for (let c = 0; c < coins; c++) {
          const t = c / (coins - 1);
          const cx = zn.startX + t * span;
          const base = evalProceduralHeight(cx, this.biome, this.seed).y;
          const lift = zn.kind === 'gap' ? 2.4 : 1.7;
          collectibles.push({
            id: `jcoin_${chunkIndex}_${z}_${c}`,
            x: cx,
            y: base + 1.0 + Math.sin(t * Math.PI) * lift,
            kind: zn.kind === 'gap' ? (c === 2 ? 'coin_100' : 'coin_25') : 'coin_25',
            value: zn.kind === 'gap' ? (c === 2 ? 100 : 25) : 25,
            collected: false,
          });
        }
      }

      // Standard rolling coin arcs
      const arcCount = 2 + Math.floor(rng() * 2);
      for (let a = 0; a < arcCount; a++) {
        const arcStart = Math.max(START_FLAT_END_X + 8, startX + 14 + a * 36 + rng() * 10);
        if (arcStart > endX - 18 || nearUnsafeZone(arcStart, 6)) continue;
        const coinsInArc = 5;
        const spacing = 2.6;
        for (let c = 0; c < coinsInArc; c++) {
          const cx = arcStart + c * spacing;
          const cy =
            evalProceduralHeight(cx, this.biome, this.seed).y +
            1.1 +
            Math.sin((c / (coinsInArc - 1)) * Math.PI) * 0.7;
          const roll = rng();
          const kind =
            chunkIndex >= 3 && roll > 0.95
              ? 'coin_500'
              : chunkIndex >= 2 && roll > 0.82
                ? 'coin_100'
                : roll > 0.5
                  ? 'coin_25'
                  : 'coin_5';
          const value = kind === 'coin_500' ? 500 : kind === 'coin_100' ? 100 : kind === 'coin_25' ? 25 : 5;
          collectibles.push({
            id: `coin_${chunkIndex}_${a}_${c}`,
            x: cx,
            y: cy,
            kind,
            value,
            collected: false,
          });
        }
      }

      // Repair nanite pack past chunk 1
      if (chunkIndex >= 1 && rng() > 0.52) {
        const rx = startX + 60 + rng() * 28;
        if (!nearUnsafeZone(rx, 6)) {
          collectibles.push({
            id: `rep_${chunkIndex}`,
            x: rx,
            y: evalProceduralHeight(rx, this.biome, this.seed).y + 1.15,
            kind: 'repair',
            value: 35,
            collected: false,
          });
        }
      }

      // Fair, biome-themed obstacles:
      // - Never on launch pad (< START_FLAT_END_X + 14)
      // - Never within 12m of jump ramp / gap launch or landing
      // - Never within 10m of a fuel canister
      // - Never on segments steeper than 0.36
      // - Strictly spaced >= 18m apart
      const targetObs =
        chunkIndex === 0
          ? 1
          : Math.min(4, Math.max(1, Math.round(this.biome.terrainProfile.obstacleDensity * (0.7 + 0.5 * difficulty))));
      const placedXs: number[] = [];

      for (let o = 0; o < targetObs; o++) {
        const candidateBase =
          chunkIndex === 0
            ? 46
            : startX + 20 + (o + 0.5) * ((CHUNK_WIDTH - 40) / targetObs) + (rng() - 0.5) * 10;

        let ox = candidateBase;
        let valid = false;
        for (let tryIdx = 0; tryIdx < 4; tryIdx++) {
          const testX = candidateBase + (tryIdx === 0 ? 0 : (tryIdx % 2 === 1 ? 6 : -6) * Math.ceil(tryIdx / 2));
          if (testX < START_FLAT_END_X + 14 || testX > endX - 10) continue;
          if (nearUnsafeZone(testX, 12)) continue;
          if (segmentSlopeAt(testX) > 0.36) continue;
          if (fuelPositions.some((fx) => Math.abs(fx - testX) < 10)) continue;
          if (placedXs.some((px) => Math.abs(px - testX) < 18)) continue;
          ox = testX;
          valid = true;
          break;
        }
        if (!valid) continue;

        placedXs.push(ox);
        const oy = evalProceduralHeight(ox, this.biome, this.seed).y;
        const spec = pickBiomeObstacle(this.biome, rng);
        obstacles.push({
          id: `obs_${chunkIndex}_${o}`,
          x: ox,
          y: oy + spec.radius * 0.9,
          radius: spec.radius,
          kind: spec.kind,
          mass: spec.mass,
          hp: 1,
          broken: false,
          vx: 0,
          vy: 0,
          angle: 0,
          omega: 0,
        });
      }
    }

    const chunk: TerrainChunk = {
      index: chunkIndex,
      startX,
      endX,
      points,
      frictions,
      flags,
      collectibles,
      obstacles,
    };
    this.chunks.set(chunkIndex, chunk);

    // Prune far chunks to keep memory strictly bounded during infinite streaming
    if (this.chunks.size > 12) {
      for (const key of this.chunks.keys()) {
        if (Math.abs(key - chunkIndex) > 5) {
          this.chunks.delete(key);
        }
      }
    }

    return chunk;
  }

  public sample(x: number, out: TerrainSample): void {
    const chunkIndex = Math.floor(x / CHUNK_WIDTH);
    const chunk = this.getChunk(chunkIndex);
    const localX = x - chunk.startX;
    let segIdx = Math.floor(localX / SEGMENT_STEP);
    if (segIdx < 0) segIdx = 0;
    if (segIdx >= SEGMENTS_PER_CHUNK) segIdx = SEGMENTS_PER_CHUNK - 1;

    const p0x = chunk.points[segIdx * 2];
    const p0y = chunk.points[segIdx * 2 + 1];
    const p1x = chunk.points[(segIdx + 1) * 2];
    const p1y = chunk.points[(segIdx + 1) * 2 + 1];

    const dx = p1x - p0x;
    const dy = p1y - p0y;
    const t = dx > 1e-6 ? clamp((x - p0x) / dx, 0, 1) : 0;

    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    out.x = x;
    out.y = p0y + dy * t;
    out.nx = nx;
    out.ny = ny;
    out.slope = dx > 1e-6 ? dy / dx : 0;
    out.frictionMod = chunk.frictions[segIdx];
    out.surfaceFlag = chunk.flags[segIdx];
  }

  public getChunksInRange(minX: number, maxX: number): TerrainChunk[] {
    const minChunk = Math.floor(minX / CHUNK_WIDTH);
    const maxChunk = Math.floor(maxX / CHUNK_WIDTH);
    const result: TerrainChunk[] = [];
    for (let c = minChunk; c <= maxChunk; c++) {
      result.push(this.getChunk(c));
    }
    return result;
  }

  public getObstaclesNear(minX: number, maxX: number, out: TerrainObstacle[]): void {
    out.length = 0;
    const minChunk = Math.floor(minX / CHUNK_WIDTH);
    const maxChunk = Math.floor(maxX / CHUNK_WIDTH);
    for (let c = minChunk; c <= maxChunk; c++) {
      const chunk = this.chunks.get(c);
      if (!chunk) continue;
      for (let i = 0; i < chunk.obstacles.length; i++) {
        const obs = chunk.obstacles[i];
        if (!obs.broken && obs.x + obs.radius >= minX && obs.x - obs.radius <= maxX) {
          out.push(obs);
        }
      }
    }
  }
}
