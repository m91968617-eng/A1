import test from 'node:test';
import assert from 'node:assert/strict';
import { FIXED_DT } from '../core/constants';
import {
  createEmptyStepEvents,
  createInitialVehicleState,
  stepVehiclePhysics,
} from '../core/physics';
import { StuntTracker } from '../core/stunts';
import { TerrainQuery } from '../core/terrain';
import { InputState, TerrainObstacle, TerrainSample } from '../core/types';
import { VEHICLES, getVehicleById } from '../data/vehicles';
import { buildEffectiveVehicleSpec } from '../systems/upgrades';

const NO_INPUT: InputState = {
  gas: false,
  brake: false,
  rotateLeft: false,
  rotateRight: false,
  ability: false,
};

function makeFlatTerrain(frictionMod = 1.0, obstacles: TerrainObstacle[] = []): TerrainQuery {
  return {
    sample(x: number, out: TerrainSample) {
      out.x = x;
      out.y = 0;
      out.nx = 0;
      out.ny = 1;
      out.slope = 0;
      out.frictionMod = frictionMod;
    },
    getObstaclesNear(minX: number, maxX: number, out: TerrainObstacle[]) {
      out.length = 0;
      for (const o of obstacles) {
        if (!o.broken && o.x + o.radius >= minX && o.x - o.radius <= maxX) {
          out.push(o);
        }
      }
    },
  };
}

function makeSlopeTerrain(slope: number, frictionMod = 1.0): TerrainQuery {
  const len = Math.hypot(1, slope);
  const nx = -slope / len;
  const ny = 1 / len;
  return {
    sample(x: number, out: TerrainSample) {
      out.x = x;
      out.y = x * slope;
      out.nx = nx;
      out.ny = ny;
      out.slope = slope;
      out.frictionMod = frictionMod;
    },
  };
}

function makeRampTerrain(rampEndX = 28, rampSlope = 0.42): TerrainQuery {
  const rLen = Math.hypot(1, rampSlope);
  return {
    sample(x: number, out: TerrainSample) {
      if (x <= 12) {
        out.x = x;
        out.y = 0;
        out.nx = 0;
        out.ny = 1;
        out.slope = 0;
      } else if (x <= rampEndX) {
        out.x = x;
        out.y = (x - 12) * rampSlope;
        out.nx = -rampSlope / rLen;
        out.ny = 1 / rLen;
        out.slope = rampSlope;
      } else {
        // Drop flat landing zone at y = 0
        out.x = x;
        out.y = 0;
        out.nx = 0;
        out.ny = 1;
        out.slope = 0;
      }
      out.frictionMod = 1.0;
    },
  };
}

function stepSeconds(
  state: ReturnType<typeof createInitialVehicleState>,
  spec: ReturnType<typeof buildEffectiveVehicleSpec>,
  terrain: TerrainQuery,
  input: InputState,
  seconds: number,
  options?: { gravityScale?: number; isIcy?: boolean; stunts?: StuntTracker },
) {
  const events = createEmptyStepEvents();
  const steps = Math.round(seconds / FIXED_DT);
  let lastGameOver: string | null = null;
  let maxImpact = 0;
  let maxSkid = 0;
  let landedCount = 0;
  let maxAirTime = 0;

  for (let i = 0; i < steps; i++) {
    stepVehiclePhysics(
      state,
      spec,
      input,
      terrain,
      FIXED_DT,
      options?.gravityScale ?? 1.0,
      options?.isIcy ?? false,
      events,
    );
    if (options?.stunts) {
      options.stunts.update(state, FIXED_DT, i * FIXED_DT * 1000);
    }
    if (events.impactStrength > maxImpact) maxImpact = events.impactStrength;
    if (events.skidIntensity > maxSkid) maxSkid = events.skidIntensity;
    if (events.landedStrength > 0) landedCount++;
    if (state.airTime > maxAirTime) maxAirTime = state.airTime;
    if (events.gameOverReason && !lastGameOver) {
      lastGameOver = events.gameOverReason;
    }
    assert.ok(Number.isFinite(state.x) && Number.isFinite(state.y) && Number.isFinite(state.angle), `NaN detected at step ${i} for ${spec.id}`);
  }
  return { lastGameOver, maxImpact, maxSkid, landedCount, maxAirTime };
}

test('Static equilibrium & stability across all 10 vehicles (no NaN, upright, bounded sag)', () => {
  const terrain = makeFlatTerrain(1.0);
  for (const v of VEHICLES) {
    const spec = buildEffectiveVehicleSpec(v);
    const state = createInitialVehicleState(spec, terrain, 2.0);
    stepSeconds(state, spec, terrain, NO_INPUT, 3.0);

    assert.ok(state.groundedCount >= 2, `${v.name} should rest with >=2 grounded wheels, got ${state.groundedCount}`);
    assert.ok(Math.abs(state.angle) < 0.25, `${v.name} should remain upright at rest, angle=${state.angle.toFixed(3)}`);
    assert.ok(Math.abs(state.vy) < 0.2, `${v.name} should settle vertically, vy=${state.vy.toFixed(3)}`);

    for (let i = 0; i < state.wheels.length; i++) {
      const sagRatio = state.wheels[i].compression / spec.wheels[i].restLength;
      assert.ok(
        sagRatio >= 0.08 && sagRatio <= 0.72,
        `${v.name} wheel ${spec.wheels[i].id} sagRatio=${sagRatio.toFixed(2)} out of sane bounds`,
      );
    }
  }
});

test('Scenario 1: Flat terrain acceleration', () => {
  const spec = buildEffectiveVehicleSpec(getVehicleById('neon_x1'));
  const terrain = makeFlatTerrain(1.0);
  const state = createInitialVehicleState(spec, terrain, 2.0);
  stepSeconds(state, spec, terrain, NO_INPUT, 0.5);

  const startX = state.x;
  const startFuel = state.fuel;
  stepSeconds(state, spec, terrain, { ...NO_INPUT, gas: true }, 3.0);

  assert.ok(state.x - startX > 18, `Expected significant forward travel (>18m), got ${(state.x - startX).toFixed(2)}m`);
  assert.ok(state.vx > 9.0, `Expected strong velocity (>9 m/s), got ${state.vx.toFixed(2)} m/s`);
  assert.ok(state.fuel < startFuel, 'Fuel should decrease during acceleration');
  assert.ok(state.wheels.every((w) => w.omega > 5), 'Wheels should spin positively forward');
});

test('Scenario 2: Uphill climbing (16° slope)', () => {
  const spec = buildEffectiveVehicleSpec(getVehicleById('atlas_6'));
  const slope = Math.tan((16 * Math.PI) / 180); // ~0.287
  const terrain = makeSlopeTerrain(slope, 1.05);
  const state = createInitialVehicleState(spec, terrain, 2.0);
  stepSeconds(state, spec, terrain, NO_INPUT, 0.4);

  const startX = state.x;
  const startY = state.y;
  stepSeconds(state, spec, terrain, { ...NO_INPUT, gas: true }, 4.0);

  assert.ok(state.x > startX + 8, `Atlas 6 should climb uphill, dx=${(state.x - startX).toFixed(2)}m`);
  assert.ok(state.y > startY + 2.2, `Atlas 6 should gain elevation, dy=${(state.y - startY).toFixed(2)}m`);
  assert.ok(Math.abs(state.angle) < 0.7, 'Chassis should remain stable on climb');
});

test('Scenario 3: Downhill braking', () => {
  const spec = buildEffectiveVehicleSpec(getVehicleById('titan_e'));
  const terrain = makeSlopeTerrain(-0.18, 1.0);
  const state = createInitialVehicleState(spec, terrain, 2.0);
  stepSeconds(state, spec, terrain, NO_INPUT, 0.4);

  // Coast downhill to build speed
  stepSeconds(state, spec, terrain, { ...NO_INPUT, gas: true }, 2.2);
  const peakSpeed = state.vx;
  assert.ok(peakSpeed > 6, `Expected downhill speed > 6 m/s, got ${peakSpeed.toFixed(2)}`);

  // Apply service brakes
  stepSeconds(state, spec, terrain, { ...NO_INPUT, brake: true }, 1.6);
  assert.ok(state.vx < peakSpeed - 3.5, `Braking should substantially slow vehicle: ${peakSpeed.toFixed(2)} -> ${state.vx.toFixed(2)}`);
});

test('Scenario 4: Jump and landing', () => {
  const spec = buildEffectiveVehicleSpec(getVehicleById('neon_x1'));
  const terrain = makeRampTerrain(28, 0.42);
  const state = createInitialVehicleState(spec, terrain, 2.0);

  const res = stepSeconds(state, spec, terrain, { ...NO_INPUT, gas: true }, 5.5);

  assert.ok(res.maxAirTime > 0.6, `Expected real jump airtime >0.6s, got ${res.maxAirTime.toFixed(2)}s`);
  assert.ok(res.landedCount >= 1, 'Expected at least one detected landing event');
  assert.ok(state.y > -0.2, `Vehicle must not tunnel below terrain, y=${state.y.toFixed(2)}`);
});

test('Scenario 5: Front flip (manual rotateRight mid-air)', () => {
  const spec = buildEffectiveVehicleSpec(getVehicleById('neon_x1'));
  const terrain = makeFlatTerrain(1.0);
  const state = createInitialVehicleState(spec, terrain, 2.0);
  const stunts = new StuntTracker();

  // Launch high into clear air to perform clean frontflip
  state.y = 20;
  state.vx = 10;
  state.vy = 10;
  stepSeconds(state, spec, terrain, { ...NO_INPUT, rotateRight: true }, 2.0, { stunts });

  assert.ok(state.frontFlips >= 1, `Expected >=1 front flip, got ${state.frontFlips}`);
  assert.ok(stunts.counters.flipsThisRun >= 1, 'StuntTracker should record front flip');
});

test('Scenario 6: Backflip (manual rotateLeft mid-air)', () => {
  const spec = buildEffectiveVehicleSpec(getVehicleById('neon_x1'));
  const terrain = makeFlatTerrain(1.0);
  const state = createInitialVehicleState(spec, terrain, 2.0);
  const stunts = new StuntTracker();

  state.y = 20;
  state.vx = 10;
  state.vy = 10;
  stepSeconds(state, spec, terrain, { ...NO_INPUT, rotateLeft: true }, 2.0, { stunts });

  assert.ok(state.backFlips >= 1, `Expected >=1 backflip, got ${state.backFlips}`);
  assert.ok(stunts.counters.flipsThisRun >= 1, 'StuntTracker should record backflip');
});

test('Scenario 7: Wheel traction loss on low-friction ice', () => {
  const spec = buildEffectiveVehicleSpec(getVehicleById('neon_x1'));
  const dryTerrain = makeFlatTerrain(1.1);
  const iceTerrain = makeFlatTerrain(0.28);

  const dryState = createInitialVehicleState(spec, dryTerrain, 2.0);
  const iceState = createInitialVehicleState(spec, iceTerrain, 2.0);

  stepSeconds(dryState, spec, dryTerrain, NO_INPUT, 0.3);
  stepSeconds(iceState, spec, iceTerrain, NO_INPUT, 0.3);

  const dryRes = stepSeconds(dryState, spec, dryTerrain, { ...NO_INPUT, gas: true }, 1.6);
  const iceRes = stepSeconds(iceState, spec, iceTerrain, { ...NO_INPUT, gas: true }, 1.6, { isIcy: true });

  assert.ok(dryState.x > iceState.x + 1.5, `Dry grip (${dryState.x.toFixed(2)}m) should out-accelerate ice (${iceState.x.toFixed(2)}m)`);
  assert.ok(iceRes.maxSkid > dryRes.maxSkid * 0.8 || iceRes.maxSkid > 0.25, `Ice should trigger tire slip/skid (ice=${iceRes.maxSkid.toFixed(2)}, dry=${dryRes.maxSkid.toFixed(2)})`);
});

test('Scenario 8: Vehicle rollover triggers flipped game over (and Phoenix Z recovers once)', () => {
  const neonSpec = buildEffectiveVehicleSpec(getVehicleById('neon_x1'));
  const terrain = makeFlatTerrain(1.0);
  const state = createInitialVehicleState(neonSpec, terrain, 2.0);
  state.angle = Math.PI; // upside down
  state.y = 1.2;

  const res = stepSeconds(state, neonSpec, terrain, NO_INPUT, 2.2);
  assert.equal(res.lastGameOver, 'flipped', 'Inverted Neon X1 should trigger flipped game over');

  // Phoenix Z uses balanced one-shot recovery (drains 35% fuel)
  const phoenixSpec = buildEffectiveVehicleSpec(getVehicleById('phoenix_z'));
  const pState = createInitialVehicleState(phoenixSpec, terrain, 2.0);
  pState.angle = Math.PI;
  pState.y = 1.2;
  const startFuel = pState.fuel;

  stepSeconds(pState, phoenixSpec, terrain, NO_INPUT, 0.8);
  assert.equal(pState.phoenixUsed, true, 'Phoenix Z should consume its one-time recovery');
  assert.ok(pState.fuel < startFuel * 0.75, 'Phoenix Z recovery must cost fuel');
});

test('Scenario 9: Low-fuel condition cuts drive torque and stalls to fuel game over', () => {
  const spec = buildEffectiveVehicleSpec(getVehicleById('neon_x1'));
  const terrain = makeFlatTerrain(1.0);
  const state = createInitialVehicleState(spec, terrain, 2.0);
  stepSeconds(state, spec, terrain, NO_INPUT, 0.3);

  state.fuel = 0;
  const startX = state.x;
  const res = stepSeconds(state, spec, terrain, { ...NO_INPUT, gas: true }, 2.4);

  assert.ok(state.x - startX < 1.5, `Vehicle should not accelerate with empty tank, dx=${(state.x - startX).toFixed(2)}m`);
  assert.equal(res.lastGameOver, 'fuel', 'Empty tank at rest must trigger fuel game over');
});

test('Scenario 10: High-speed collision with obstacle & high drop anti-tunnel', () => {
  const obs: TerrainObstacle = {
    id: 'test_boulder',
    x: 24,
    y: 0.5,
    radius: 0.55,
    kind: 'boulder',
    mass: 260,
    hp: 1,
    broken: false,
    vx: 0,
    vy: 0,
    angle: 0,
    omega: 0,
  };
  const spec = buildEffectiveVehicleSpec(getVehicleById('neon_x1'));
  const terrain = makeFlatTerrain(1.0, [obs]);
  const state = createInitialVehicleState(spec, terrain, 2.0);
  state.vx = 28; // high speed (~100 km/h)

  const res = stepSeconds(state, spec, terrain, { ...NO_INPUT, gas: true }, 1.2);
  assert.equal(obs.broken, true, 'High-speed vehicle should smash through boulder obstacle');
  assert.ok(state.hp < spec.maxHp, 'Obstacle collision should apply hull damage');
  assert.ok(res.maxImpact > 4, 'Collision should report non-zero impact strength');

  // Extreme vertical drop test (anti-tunneling & bounded forces)
  const dropState = createInitialVehicleState(spec, makeFlatTerrain(1.0), 2.0);
  dropState.y = 14;
  dropState.vy = -12;
  stepSeconds(dropState, spec, makeFlatTerrain(1.0), NO_INPUT, 2.0);
  assert.ok(dropState.y > 0.1, `High-speed drop must not tunnel beneath ground, y=${dropState.y.toFixed(2)}`);
});

test('Delta-time / frame-rate independence via fixed accumulator', () => {
  const spec = buildEffectiveVehicleSpec(getVehicleById('vortex_gt'));
  const terrain = makeFlatTerrain(1.0);
  const input: InputState = { ...NO_INPUT, gas: true };

  function runWithFrameDt(frameDt: number) {
    const state = createInitialVehicleState(spec, terrain, 2.0);
    const events = createEmptyStepEvents();
    let acc = 0;
    const total = 2.0;
    for (let t = 0; t < total; t += frameDt) {
      acc += frameDt;
      while (acc >= FIXED_DT) {
        stepVehiclePhysics(state, spec, input, terrain, FIXED_DT, 1.0, false, events);
        acc -= FIXED_DT;
      }
    }
    return state;
  }

  const s60 = runWithFrameDt(1 / 60);
  const s30 = runWithFrameDt(1 / 30);
  const s144 = runWithFrameDt(1 / 144);

  assert.ok(Math.abs(s60.x - s30.x) < 0.4, `60Hz vs 30Hz drifted too far: ${s60.x.toFixed(3)} vs ${s30.x.toFixed(3)}`);
  assert.ok(Math.abs(s60.x - s144.x) < 0.4, `60Hz vs 144Hz drifted too far: ${s60.x.toFixed(3)} vs ${s144.x.toFixed(3)}`);
});
