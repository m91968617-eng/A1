import test from 'node:test';
import assert from 'node:assert/strict';
import { CHUNK_WIDTH, FIXED_DT, SEGMENT_STEP, SEGMENTS_PER_CHUNK, START_FLAT_END_X } from '../core/constants';
import { createEmptyStepEvents, createInitialVehicleState, stepVehiclePhysics } from '../core/physics';
import { FLAG_GAP, FLAG_RAMP, TerrainWorld } from '../core/terrain';
import { TerrainSample, WeatherState } from '../core/types';
import {
  computeWeatherPhysicsModifiers,
  createNeutralWeatherState,
  evaluateWeather,
  WeatherPhysicsModifiers,
} from '../core/weather';
import { BIOME_LIST, BIOMES, resolveBiomeId } from '../data/biomes';
import { getVehicleById } from '../data/vehicles';
import { parseAndMigrateSave } from '../systems/save';
import { buildEffectiveVehicleSpec } from '../systems/upgrades';

const SAMPLE_A: TerrainSample = { x: 0, y: 0, nx: 0, ny: 1, slope: 0, frictionMod: 1 };
const SAMPLE_B: TerrainSample = { x: 0, y: 0, nx: 0, ny: 1, slope: 0, frictionMod: 1 };

test('All six environments exist with unique names and terrain profiles', () => {
  assert.equal(BIOME_LIST.length, 6, 'Expected exactly 6 environments');
  const expectedNames = [
    'Green Valley',
    'Burning Desert',
    'Frozen Frontier',
    'Volcanic Ridge',
    'Lunar Surface',
    'Neon Megacity',
  ];
  for (const name of expectedNames) {
    assert.ok(
      BIOME_LIST.some((b) => b.name === name),
      `Missing required environment: ${name}`,
    );
  }
  assert.equal(new Set(BIOME_LIST.map((b) => b.id)).size, 6);
  // Distinct gravity/friction/terrain combinations across biomes
  assert.ok(BIOMES.lunar_surface.gravityScale < 0.5, 'Lunar Surface should have low gravity');
  assert.ok(BIOMES.frozen_frontier.isIcy, 'Frozen Frontier should be icy');
  assert.ok(BIOMES.frozen_frontier.surfaceFriction < BIOMES.green_valley.surfaceFriction);
  assert.ok(BIOMES.burning_desert.terrainProfile.duneSkew > 0);
  assert.ok(BIOMES.lunar_surface.terrainProfile.craterDepth > 0);
  assert.ok(BIOMES.neon_megacity.terrainProfile.skywayFlatness > 0);
});

for (const biome of BIOME_LIST) {
  test(`World generation invariants — ${biome.name}`, () => {
    const seed = 9001;
    const w1 = new TerrainWorld(biome, seed);
    const w2 = new TerrainWorld(biome, seed);
    const wDiff = new TerrainWorld(biome, seed + 123);

    let maxAbsSlope = 0;
    let gapRunWidth = 0;
    let maxGapWidth = 0;
    let lastFuelX = 0;
    let fuelCount = 0;
    let totalObstacles = 0;
    let rampCount = 0;

    // Inspect 10 consecutive chunks (1,280m of streaming terrain)
    for (let c = 0; c < 10; c++) {
      const ch1 = w1.getChunk(c);
      const ch2 = w2.getChunk(c);
      const chDiff = wDiff.getChunk(c);

      // 1. Determinism for identical seed & variation for different seeds
      assert.equal(ch1.obstacles.length, ch2.obstacles.length, 'Obstacle count must be deterministic');
      assert.equal(ch1.collectibles.length, ch2.collectibles.length, 'Collectible count must be deterministic');

      let differs = false;
      for (let i = 0; i < ch1.points.length; i += 2) {
        assert.equal(ch1.points[i + 1], ch2.points[i + 1], `Deterministic height mismatch in chunk ${c}`);
        if (Math.abs(ch1.points[i + 1] - chDiff.points[i + 1]) > 0.05) differs = true;
      }
      if (c >= 1) {
        assert.ok(differs, 'Different seeds should generate distinct terrain heights');
      }

      // 2. Chunk seam C0 continuity
      if (c > 0) {
        const seamX = c * CHUNK_WIDTH;
        w1.sample(seamX - 0.02, SAMPLE_A);
        w1.sample(seamX + 0.02, SAMPLE_B);
        assert.ok(
          Math.abs(SAMPLE_A.y - SAMPLE_B.y) < 0.06,
          `Chunk seam jump at x=${seamX}: ${SAMPLE_A.y} vs ${SAMPLE_B.y}`,
        );
      }

      // 3. Fair slope limits, bounded gap widths, and safe launch pad
      for (let i = 0; i < SEGMENTS_PER_CHUNK; i++) {
        const x0 = ch1.points[i * 2];
        const y0 = ch1.points[i * 2 + 1];
        const y1 = ch1.points[(i + 1) * 2 + 1];
        const slope = Math.abs((y1 - y0) / SEGMENT_STEP);
        if (slope > maxAbsSlope) maxAbsSlope = slope;

        if (x0 < START_FLAT_END_X) {
          assert.equal(y0, 0, 'Launch pad must stay flat at y=0');
        }

        const fl = ch1.flags[i];
        if ((fl & FLAG_RAMP) !== 0) rampCount++;
        if ((fl & FLAG_GAP) !== 0) {
          gapRunWidth += SEGMENT_STEP;
          if (gapRunWidth > maxGapWidth) maxGapWidth = gapRunWidth;
        } else {
          gapRunWidth = 0;
        }

        assert.ok(
          Number.isFinite(ch1.frictions[i]) && ch1.frictions[i] >= 0.3 && ch1.frictions[i] <= 1.25,
          `Friction out of valid range: ${ch1.frictions[i]}`,
        );
      }

      // 4. Fuel pacing guarantee
      for (const col of ch1.collectibles) {
        if (col.kind === 'fuel') {
          fuelCount++;
          assert.ok(
            col.x - lastFuelX <= 135,
            `Fuel gap too long in ${biome.name}: ${(col.x - lastFuelX).toFixed(1)}m at x=${col.x}`,
          );
          lastFuelX = col.x;
        }
      }

      // 5. Obstacle fairness: spacing, launch pad exclusion, slope cap, no gap/fuel overlap
      const sortedObs = [...ch1.obstacles].sort((a, b) => a.x - b.x);
      totalObstacles += sortedObs.length;
      for (let i = 0; i < sortedObs.length; i++) {
        const obs = sortedObs[i];
        assert.ok(obs.x >= START_FLAT_END_X + 14, `Obstacle too close to spawn: x=${obs.x}`);
        w1.sample(obs.x, SAMPLE_A);
        assert.ok(Math.abs(SAMPLE_A.slope) <= 0.38, `Obstacle on steep slope (${SAMPLE_A.slope.toFixed(2)})`);
        assert.equal((SAMPLE_A.surfaceFlag ?? 0) & (FLAG_RAMP | FLAG_GAP), 0, 'Obstacle placed on ramp/gap');
        if (i > 0) {
          assert.ok(
            obs.x - sortedObs[i - 1].x >= 17.5,
            `Obstacles packed too tightly: ${sortedObs[i - 1].x.toFixed(1)} and ${obs.x.toFixed(1)}`,
          );
        }
        for (const col of ch1.collectibles) {
          if (col.kind === 'fuel') {
            assert.ok(Math.abs(col.x - obs.x) >= 9.5, 'Obstacle overlapping fuel canister');
          }
        }
      }
    }

    assert.ok(
      maxAbsSlope <= biome.terrainProfile.maxSafeSlope + 0.08,
      `${biome.name} max slope ${maxAbsSlope.toFixed(2)} exceeded fair bound ${biome.terrainProfile.maxSafeSlope}`,
    );
    assert.ok(
      maxGapWidth <= biome.terrainProfile.gapMaxWidth + SEGMENT_STEP * 2,
      `${biome.name} gap width ${maxGapWidth.toFixed(1)}m exceeded cap ${biome.terrainProfile.gapMaxWidth}m`,
    );
    assert.ok(rampCount > 0, `${biome.name} should generate jump ramps`);
    assert.ok(fuelCount >= 10, `${biome.name} should place reachable fuel canisters across 1,280m`);
    assert.ok(totalObstacles >= 8, `${biome.name} should spawn themed obstacles`);
  });
}

test('Infinite terrain streaming keeps chunk cache strictly bounded', () => {
  const world = new TerrainWorld(BIOMES.neon_megacity, 2026);
  for (let x = 0; x <= 5000; x += 64) {
    world.sample(x, SAMPLE_A);
    assert.ok(Number.isFinite(SAMPLE_A.y), `Non-finite terrain height at x=${x}`);
  }
  assert.ok(
    world.getCachedChunkCount() <= 13,
    `Chunk cache leaked memory: ${world.getCachedChunkCount()} chunks cached`,
  );
});

test('Weather system is deterministic and measurably affects vehicle physics', () => {
  const wA: WeatherState = createNeutralWeatherState();
  const wB: WeatherState = createNeutralWeatherState();
  evaluateWeather(BIOMES.frozen_frontier, 555, 180, 12, wA);
  evaluateWeather(BIOMES.frozen_frontier, 555, 180, 12, wB);
  assert.equal(wA.active, wB.active);
  assert.equal(wA.intensity, wB.intensity);
  assert.equal(wA.windSpeed, wB.windSpeed);

  const spec = buildEffectiveVehicleSpec(getVehicleById('neon_x1'));
  const terrain = {
    sample(x: number, out: TerrainSample) {
      out.x = x;
      out.y = 0;
      out.nx = 0;
      out.ny = 1;
      out.slope = 0;
      out.frictionMod = 1.0;
    },
  };

  // Compare clear vs heavy rain + headwind physics on identical flat ground
  const clearMods: WeatherPhysicsModifiers = { frictionMult: 1, dragMult: 1, windForceX: 0, windTorqueFactor: 0 };
  const stormMods: WeatherPhysicsModifiers = { frictionMult: 1, dragMult: 1, windForceX: 0, windTorqueFactor: 0 };
  computeWeatherPhysicsModifiers(
    { active: 'rain', intensity: 1.0, windSpeed: -12, phaseProgress: 0.5 },
    BIOMES.green_valley,
    spec.dragArea,
    stormMods,
  );
  assert.ok(stormMods.frictionMult < 0.9, 'Rain should reduce tire grip');
  assert.ok(stormMods.dragMult > 1.0, 'Rain should increase aerodynamic drag');
  assert.ok(stormMods.windForceX < 0, 'Headwind should apply negative horizontal force');

  // Lunar Surface should have minimal atmosphere wind push
  const lunarMods: WeatherPhysicsModifiers = { frictionMult: 1, dragMult: 1, windForceX: 0, windTorqueFactor: 0 };
  computeWeatherPhysicsModifiers(
    { active: 'wind', intensity: 1.0, windSpeed: -12, phaseProgress: 0.5 },
    BIOMES.lunar_surface,
    spec.dragArea,
    lunarMods,
  );
  assert.ok(Math.abs(lunarMods.windForceX) < Math.abs(stormMods.windForceX) * 0.2, 'Lunar wind force should be tiny');

  const clearState = createInitialVehicleState(spec, terrain, 2.0);
  const stormState = createInitialVehicleState(spec, terrain, 2.0);
  const ev = createEmptyStepEvents();
  const gas = { gas: true, brake: false, rotateLeft: false, rotateRight: false, ability: false };

  for (let i = 0; i < Math.round(2.4 / FIXED_DT); i++) {
    stepVehiclePhysics(clearState, spec, gas, terrain, FIXED_DT, 1.0, false, ev, clearMods);
    stepVehiclePhysics(stormState, spec, gas, terrain, FIXED_DT, 1.0, false, ev, stormMods);
  }
  assert.ok(
    clearState.x > stormState.x + 0.5,
    `Clear weather (${clearState.x.toFixed(2)}m) should outrun heavy rain+headwind (${stormState.x.toFixed(2)}m)`,
  );
});

test('Legacy biome IDs migrate cleanly without data loss', () => {
  assert.equal(resolveBiomeId('neon_ridge'), 'neon_megacity');
  assert.equal(resolveBiomeId('cryo_tundra'), 'frozen_frontier');
  assert.equal(resolveBiomeId('magma_foundry'), 'volcanic_ridge');
  assert.equal(resolveBiomeId('orbital_deck'), 'lunar_surface');

  const migrated = parseAndMigrateSave(
    JSON.stringify({
      version: 1,
      credits: 1200,
      selectedBiomeId: 'cryo_tundra',
      unlockedBiomes: ['neon_ridge', 'cryo_tundra'],
    }),
  );
  assert.equal(migrated.selectedBiomeId, 'frozen_frontier');
  assert.ok(migrated.unlockedBiomes.includes('green_valley'));
  assert.ok(migrated.unlockedBiomes.includes('neon_megacity'));
  assert.ok(migrated.unlockedBiomes.includes('frozen_frontier'));
});
