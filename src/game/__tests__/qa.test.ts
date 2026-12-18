import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FIXED_DT,
  GAME_VERSION,
  MAX_FRAME_DT,
  MAX_PARTICLES,
  MAX_SUBSTEPS,
} from '../core/constants';
import {
  createEmptyStepEvents,
  createInitialVehicleState,
  stepVehiclePhysics,
} from '../core/physics';
import { TerrainWorld } from '../core/terrain';
import {
  computeWeatherPhysicsModifiers,
  createNeutralWeatherState,
  evaluateWeather,
} from '../core/weather';
import { BIOMES } from '../data/biomes';
import { CAREER_STAGES, GAME_MODES, VEHICLE_MASTERY_MISSIONS } from '../data/progression';
import { VEHICLES, getVehicleById } from '../data/vehicles';
import { ParticlePool } from '../systems/particles';
import { buildEffectiveVehicleSpec } from '../systems/upgrades';
import { InputState } from '../core/types';

function runAccumulatorScenario(renderHz: number, totalSec: number, vehicleId = 'neon_x1') {
  const biome = BIOMES.green_valley;
  const terrain = new TerrainWorld(biome, 4207);
  const spec = buildEffectiveVehicleSpec(getVehicleById(vehicleId), {
    engine: 1,
    tires: 1,
    suspension: 1,
    fuel: 1,
  });
  const state = createInitialVehicleState(spec, terrain, 2.0);
  const events = createEmptyStepEvents();
  const weather = createNeutralWeatherState();
  const weatherMods = { frictionMult: 1, dragMult: 1, windForceX: 0, windTorqueFactor: 0 };

  const frameDt = Math.min(1 / renderHz, MAX_FRAME_DT);
  let accumulator = 0;
  let elapsed = 0;
  let simTime = 0;
  let ticks = 0;

  while (elapsed < totalSec) {
    elapsed += frameDt;
    accumulator += frameDt;
    let substeps = 0;
    while (accumulator >= FIXED_DT && substeps < MAX_SUBSTEPS) {
      const input: InputState = {
        gas: simTime < 8.0 || (simTime >= 10.0 && simTime < 14.0),
        brake: simTime >= 8.0 && simTime < 9.2,
        rotateLeft: simTime >= 5.2 && simTime < 5.7,
        rotateRight: simTime >= 6.0 && simTime < 6.4,
        ability: simTime >= 3.0 && simTime < 4.5,
      };
      evaluateWeather(biome, terrain.seed, state.x, simTime, weather);
      computeWeatherPhysicsModifiers(weather, biome, spec.dragArea, weatherMods);
      stepVehiclePhysics(
        state,
        spec,
        input,
        terrain,
        FIXED_DT,
        biome.gravityScale,
        biome.isIcy,
        events,
        weatherMods,
      );
      simTime += FIXED_DT;
      accumulator -= FIXED_DT;
      substeps++;
      ticks++;
      if (events.gameOverReason) break;
    }
    if (events.gameOverReason) break;
  }

  return {
    ticks,
    simTime,
    x: state.x,
    y: state.y,
    vx: state.vx,
    vy: state.vy,
    angle: state.angle,
    fuel: state.fuel,
    hp: state.hp,
    maxDistance: state.maxDistance,
    gameOverReason: events.gameOverReason,
  };
}

describe('QA & Release Verification (NEON ASCENT v1.0)', () => {
  it('exports release version 1.0.0 and complete catalog coverage', () => {
    assert.equal(GAME_VERSION, '1.0.0');
    assert.equal(VEHICLES.length, 10);
    assert.equal(Object.keys(BIOMES).length, 6);
    assert.equal(GAME_MODES.length, 6);
    assert.equal(CAREER_STAGES.length, 6);
    for (const v of VEHICLES) {
      assert.ok(VEHICLE_MASTERY_MISSIONS[v.id], `Missing mastery mission for ${v.id}`);
    }
    // Verify unique career stage indices and reward keys
    const stageIndices = new Set(CAREER_STAGES.map((s) => s.index));
    assert.equal(stageIndices.size, CAREER_STAGES.length);
  });

  it('produces frame-rate independent physics at 30, 60, 120, and 144 Hz', () => {
    const baseline = runAccumulatorScenario(120, 12.0, 'neon_x1');
    const fpsList = [30, 60, 144];
    for (const fps of fpsList) {
      const res = runAccumulatorScenario(fps, 12.0, 'neon_x1');
      // Because FIXED_DT=1/120 is fixed, identical sim-time windows match closely (within 1-frame tick skew)
      const tickDelta = Math.abs(res.ticks - baseline.ticks);
      assert.ok(tickDelta <= 5, `${fps}Hz tick skew too large: ${tickDelta}`);
      assert.ok(
        Math.abs(res.maxDistance - baseline.maxDistance) < 1.2,
        `${fps}Hz distance drift too high: ${res.maxDistance} vs ${baseline.maxDistance}`,
      );
      assert.ok(
        Math.abs(res.fuel - baseline.fuel) < 0.8,
        `${fps}Hz fuel drift too high: ${res.fuel} vs ${baseline.fuel}`,
      );
      assert.ok(Number.isFinite(res.x) && Number.isFinite(res.y) && Number.isFinite(res.angle));
    }
  });

  it('maintains bounded suspension, wheel contact, and zero explosions across extreme drops for all 10 vehicles', () => {
    const biome = BIOMES.volcanic_ridge;
    const terrain = new TerrainWorld(biome, 9103);
    const events = createEmptyStepEvents();
    const idle: InputState = { gas: false, brake: false, rotateLeft: false, rotateRight: false, ability: false };

    for (const v of VEHICLES) {
      const spec = buildEffectiveVehicleSpec(v, { engine: 3, tires: 3, suspension: 3, fuel: 3 });
      const state = createInitialVehicleState(spec, terrain, 18.0);
      // Drop from 8 meters above terrain
      state.y += 8.0;
      state.vy = -4.0;
      let everGrounded = false;
      let positiveNormalForceSeen = false;

      for (let i = 0; i < 120 * 4; i++) {
        stepVehiclePhysics(state, spec, idle, terrain, FIXED_DT, biome.gravityScale, biome.isIcy, events);
        assert.ok(Number.isFinite(state.x) && Number.isFinite(state.y), `${v.id} position NaN`);
        assert.ok(Number.isFinite(state.vx) && Number.isFinite(state.vy), `${v.id} velocity NaN`);
        assert.ok(Number.isFinite(state.angle) && Number.isFinite(state.omega), `${v.id} angle NaN`);
        if (state.groundedCount > 0) everGrounded = true;
        for (let wi = 0; wi < state.wheels.length; wi++) {
          const w = state.wheels[wi];
          const ws = spec.wheels[wi];
          assert.ok(w.compression >= -0.001 && w.compression <= ws.maxTravel + 0.001, `${v.id} wheel compression out of range`);
          if (w.grounded && w.normalForce > 0) positiveNormalForceSeen = true;
        }
      }
      assert.ok(everGrounded, `${v.id} never grounded after 8m drop`);
      assert.ok(positiveNormalForceSeen, `${v.id} never produced positive normal force`);
    }
  });

  it('prevents infinite memory growth and NaN across a 600-second long session (72,000 ticks)', () => {
    const biome = BIOMES.green_valley;
    const terrain = new TerrainWorld(biome, 4207);
    const spec = buildEffectiveVehicleSpec(getVehicleById('atlas_6'), {
      engine: 5,
      tires: 5,
      suspension: 5,
      fuel: 5,
    });
    const state = createInitialVehicleState(spec, terrain, 2.0);
    const events = createEmptyStepEvents();
    const particles = new ParticlePool();
    const weather = createNeutralWeatherState();
    const weatherMods = { frictionMult: 1, dragMult: 1, windForceX: 0, windTorqueFactor: 0 };
    const input: InputState = { gas: true, brake: false, rotateLeft: false, rotateRight: false, ability: false };

    let maxChunks = 0;
    const totalTicks = 600 * 120;
    for (let i = 0; i < totalTicks; i++) {
      // Keep tank topped up & upright so the endurance test exercises chunk streaming for full 600s
      if (i % 1200 === 0) {
        state.fuel = spec.fuelCapacity;
        state.hp = spec.maxHp;
      }
      if (i % 30 === 0) {
        particles.spawn(state.x, state.y, 1, 1, 0.3, 0.1, '#22d3ee', 0.5, 'dust', 1);
      }
      particles.update(FIXED_DT, 9.81);
      evaluateWeather(biome, terrain.seed, state.x, i * FIXED_DT, weather);
      computeWeatherPhysicsModifiers(weather, biome, spec.dragArea, weatherMods);
      stepVehiclePhysics(
        state,
        spec,
        input,
        terrain,
        FIXED_DT,
        biome.gravityScale,
        biome.isIcy,
        events,
        weatherMods,
      );
      if (events.gameOverReason === 'flipped' || events.gameOverReason === 'impact' || events.gameOverReason === 'damage') {
        // Recover and keep driving to stress chunk streaming
        state.angle = 0;
        state.omega = 0;
        state.vy = 2;
        state.y += 1.5;
        state.hp = spec.maxHp;
        state.flipLockTimer = 0;
        state.headImpactFatal = false;
      }
      const c = terrain.getCachedChunkCount();
      if (c > maxChunks) maxChunks = c;
    }

    assert.ok(state.maxDistance > 500, `Expected long-session travel > 500m, got ${state.maxDistance}`);
    assert.ok(Number.isFinite(state.x) && Number.isFinite(state.y));
    assert.ok(maxChunks <= 14, `Terrain chunk cache grew unbounded: max ${maxChunks}`);
    assert.equal(particles.items.length, MAX_PARTICLES);
  });

  it('detects vehicle rollover and Phoenix Z single-use recovery cleanly', () => {
    const biome = BIOMES.green_valley;
    const terrain = new TerrainWorld(biome, 4207);
    const idle: InputState = { gas: false, brake: false, rotateLeft: false, rotateRight: false, ability: false };

    // Standard vehicle flips and triggers gameover='flipped'
    const stdSpec = buildEffectiveVehicleSpec(getVehicleById('neon_x1'), {
      engine: 1,
      tires: 1,
      suspension: 1,
      fuel: 1,
    });
    const stdState = createInitialVehicleState(stdSpec, terrain, 6.0);
    stdState.angle = Math.PI;
    stdState.y -= 0.1;
    stdState.vx = 0;
    const stdEvents = createEmptyStepEvents();
    let flippedReason: string | null = null;
    for (let i = 0; i < 120 * 2.5; i++) {
      stepVehiclePhysics(stdState, stdSpec, idle, terrain, FIXED_DT, biome.gravityScale, biome.isIcy, stdEvents);
      if (stdEvents.gameOverReason) {
        flippedReason = stdEvents.gameOverReason;
        break;
      }
    }
    assert.equal(flippedReason, 'flipped');

    // Phoenix Z fires auto-righting recovery once before allowing rollover game over
    const phxSpec = buildEffectiveVehicleSpec(getVehicleById('phoenix_z'), {
      engine: 1,
      tires: 1,
      suspension: 1,
      fuel: 1,
    });
    const phxState = createInitialVehicleState(phxSpec, terrain, 6.0);
    phxState.angle = Math.PI;
    phxState.vx = 0;
    const phxEvents = createEmptyStepEvents();
    let phoenixTriggered = false;
    for (let i = 0; i < 120 * 2.0; i++) {
      stepVehiclePhysics(phxState, phxSpec, idle, terrain, FIXED_DT, biome.gravityScale, biome.isIcy, phxEvents);
      if (phxEvents.phoenixTriggered) {
        phoenixTriggered = true;
        break;
      }
    }
    assert.ok(phoenixTriggered, 'Expected Phoenix Z recovery trigger when inverted');
    assert.equal(phxState.phoenixUsed, true);
  });
});
