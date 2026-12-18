import test from 'node:test';
import assert from 'node:assert/strict';
import { FIXED_DT } from '../core/constants';
import {
  createEmptyStepEvents,
  createInitialVehicleState,
  stepVehiclePhysics,
} from '../core/physics';
import { TerrainQuery } from '../core/terrain';
import { InputState, TerrainSample } from '../core/types';
import { VEHICLES, getVehicleById } from '../data/vehicles';
import { buildEffectiveVehicleSpec } from '../systems/upgrades';

const NO_INPUT: InputState = {
  gas: false,
  brake: false,
  rotateLeft: false,
  rotateRight: false,
  ability: false,
};

function flatTerrain(frictionMod = 1.0): TerrainQuery {
  return {
    sample(x: number, out: TerrainSample) {
      out.x = x;
      out.y = 0;
      out.nx = 0;
      out.ny = 1;
      out.slope = 0;
      out.frictionMod = frictionMod;
    },
  };
}

function slopeTerrain(slope: number, frictionMod = 1.0): TerrainQuery {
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

function runSteps(
  state: ReturnType<typeof createInitialVehicleState>,
  spec: ReturnType<typeof buildEffectiveVehicleSpec>,
  terrain: TerrainQuery,
  input: InputState,
  seconds: number,
  isIcy = false,
) {
  const ev = createEmptyStepEvents();
  const n = Math.round(seconds / FIXED_DT);
  let maxAirTime = 0;
  let landed = false;
  for (let i = 0; i < n; i++) {
    stepVehiclePhysics(state, spec, input, terrain, FIXED_DT, 1.0, isIcy, ev);
    assert.ok(
      Number.isFinite(state.x) && Number.isFinite(state.y) && Number.isFinite(state.angle),
      `NaN state for ${spec.id} at tick ${i}`,
    );
    if (state.airTime > maxAirTime) maxAirTime = state.airTime;
    if (ev.landedStrength > 0) landed = true;
  }
  return { maxAirTime, landed };
}

for (const vehicle of VEHICLES) {
  test(`Vehicle matrix — ${vehicle.name}: flat, uphill, downhill, airborne`, () => {
    const spec = buildEffectiveVehicleSpec(vehicle);

    // 1. Flat acceleration
    const flat = flatTerrain(1.0);
    const sFlat = createInitialVehicleState(spec, flat, 2.0);
    runSteps(sFlat, spec, flat, NO_INPUT, 0.35);
    const x0 = sFlat.x;
    runSteps(sFlat, spec, flat, { ...NO_INPUT, gas: true }, 2.6);
    assert.ok(
      sFlat.x - x0 > 12,
      `${vehicle.name} flat accel too slow: dx=${(sFlat.x - x0).toFixed(2)}m`,
    );

    // 2. Uphill climbing (14° slope)
    const up = slopeTerrain(Math.tan((14 * Math.PI) / 180), 1.05);
    const sUp = createInitialVehicleState(spec, up, 2.0);
    runSteps(sUp, spec, up, NO_INPUT, 0.35);
    const ux0 = sUp.x;
    const uy0 = sUp.y;
    runSteps(sUp, spec, up, { ...NO_INPUT, gas: true }, 3.2);
    assert.ok(
      sUp.x > ux0 + 6 && sUp.y > uy0 + 1.4,
      `${vehicle.name} failed uphill climb: dx=${(sUp.x - ux0).toFixed(2)}m dy=${(sUp.y - uy0).toFixed(2)}m`,
    );

    // 3. Downhill braking (-10° slope)
    const down = slopeTerrain(Math.tan((-10 * Math.PI) / 180), 1.0);
    const sDown = createInitialVehicleState(spec, down, 2.0);
    runSteps(sDown, spec, down, NO_INPUT, 0.3);
    runSteps(sDown, spec, down, { ...NO_INPUT, gas: true }, 1.8);
    const peakV = sDown.vx;
    runSteps(sDown, spec, down, { ...NO_INPUT, brake: true }, 1.4);
    assert.ok(
      sDown.vx < peakV - 2.5,
      `${vehicle.name} failed downhill braking: ${peakV.toFixed(2)} -> ${sDown.vx.toFixed(2)} m/s`,
    );

    // 4. Airborne drop, stability & landing (anti-tunnel)
    const sAir = createInitialVehicleState(spec, flat, 2.0);
    sAir.y = 8.0;
    sAir.vx = 10.0;
    sAir.vy = 5.0;
    const airRes = runSteps(sAir, spec, flat, NO_INPUT, 2.8);
    assert.ok(airRes.maxAirTime > 0.7, `${vehicle.name} airTime too short: ${airRes.maxAirTime.toFixed(2)}s`);
    assert.ok(airRes.landed, `${vehicle.name} should detect landing`);
    assert.ok(sAir.y > 0.1, `${vehicle.name} tunneled below ground: y=${sAir.y.toFixed(2)}`);
  });
}

test('Distinct special abilities obey balancing constraints and measurably change physics', () => {
  const flat = flatTerrain(1.0);

  // AeroFlux Hover Assist reduces drop vs no ability and burns extra fuel
  const aeroSpec = buildEffectiveVehicleSpec(getVehicleById('aeroflux'));
  const aBase = createInitialVehicleState(aeroSpec, flat, 2.0);
  const aHover = createInitialVehicleState(aeroSpec, flat, 2.0);
  aBase.y = 2.6;
  aHover.y = 2.6;
  runSteps(aBase, aeroSpec, flat, NO_INPUT, 0.6);
  runSteps(aHover, aeroSpec, flat, { ...NO_INPUT, ability: true }, 0.6);
  assert.ok(aHover.y > aBase.y + 0.35, `AeroFlux hover cushion should keep vehicle higher (${aHover.y.toFixed(2)} vs ${aBase.y.toFixed(2)})`);
  assert.ok(aHover.fuel < aBase.fuel, 'AeroFlux hover assist must consume extra fuel');

  // Rocket R Rocket Boost accelerates faster and burns significantly more fuel
  const rocketSpec = buildEffectiveVehicleSpec(getVehicleById('rocket_r'));
  const rBase = createInitialVehicleState(rocketSpec, flat, 2.0);
  const rBoost = createInitialVehicleState(rocketSpec, flat, 2.0);
  runSteps(rBase, rocketSpec, flat, { ...NO_INPUT, gas: true }, 1.2);
  runSteps(rBoost, rocketSpec, flat, { ...NO_INPUT, gas: true, ability: true }, 1.2);
  assert.ok(rBoost.x > rBase.x + 4, `Rocket R boost should significantly out-accelerate base (${rBoost.x.toFixed(2)} vs ${rBase.x.toFixed(2)})`);
  assert.ok(rBoost.fuel < rBase.fuel - 1.5, 'Rocket R boost must consume significant extra fuel');

  // Frostbite retains superior traction on icy slopes vs standard Neon X1
  const ice = slopeTerrain(0.14, 0.32);
  const frostSpec = buildEffectiveVehicleSpec(getVehicleById('frostbite'));
  const neonSpec = buildEffectiveVehicleSpec(getVehicleById('neon_x1'));
  const fState = createInitialVehicleState(frostSpec, ice, 2.0);
  const nState = createInitialVehicleState(neonSpec, ice, 2.0);
  runSteps(fState, frostSpec, ice, { ...NO_INPUT, gas: true, ability: true }, 2.6, true);
  runSteps(nState, neonSpec, ice, { ...NO_INPUT, gas: true }, 2.6, true);
  assert.ok(fState.x > nState.x + 1.5, `Frostbite (${fState.x.toFixed(2)}m) should beat Neon X1 (${nState.x.toFixed(2)}m) on ice`);

  // Phoenix Z Apex Transform enters cooldown cleanly after duration
  const pSpec = buildEffectiveVehicleSpec(getVehicleById('phoenix_z'));
  const pState = createInitialVehicleState(pSpec, flat, 2.0);
  runSteps(pState, pSpec, flat, { ...NO_INPUT, gas: true, ability: true }, 0.2);
  assert.equal(pState.abilityActive, true, 'Phoenix Z transformation should activate');
  runSteps(pState, pSpec, flat, { ...NO_INPUT, gas: true }, pSpec.ability.durationSec + 0.2);
  assert.equal(pState.abilityActive, false, 'Phoenix Z transformation must end after duration');
  assert.ok(pState.abilityCooldown > 0, 'Phoenix Z transformation must enter cooldown');
});
