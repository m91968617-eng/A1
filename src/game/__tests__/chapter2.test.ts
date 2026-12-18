import assert from 'node:assert/strict';
import test from 'node:test';
import { FIXED_DT } from '../core/constants';
import {
  createEmptyStepEvents,
  createInitialVehicleState,
  stepVehiclePhysics,
} from '../core/physics';
import { TerrainSample } from '../core/types';
import { ACCENT_DEFS, getAccentDef, getPaintDef, PAINT_DEFS } from '../data/paintDefs';
import { getThemeDef, THEME_DEFS } from '../data/themeDefs';
import {
  buildChapter2EffectiveSpec,
  getVehicleDefStats,
  VEHICLE_DEFS,
} from '../data/vehicleDefs';
import { VEHICLES } from '../data/vehicles';
import { createDefaultSave, parseAndMigrateSave } from '../systems/save';
import { buildEffectiveVehicleSpec } from '../systems/upgrades';

function makeSteepRampTerrain(grade = 0.35) {
  return {
    sample(x: number, out: TerrainSample): TerrainSample {
      // Flat spawn zone up to x=6m, then smooth steep climb at `grade`
      let y = 0;
      let slope = 0;
      if (x > 6) {
        const dx = x - 6;
        const rampLen = 4;
        if (dx < rampLen) {
          const t = dx / rampLen;
          y = grade * rampLen * (t * t) * 0.5;
          slope = grade * t;
        } else {
          y = grade * rampLen * 0.5 + grade * (dx - rampLen);
          slope = grade;
        }
      }
      const invLen = 1 / Math.hypot(1, slope);
      out.x = x;
      out.y = y;
      out.nx = -slope * invLen;
      out.ny = invLen;
      out.slope = slope;
      out.frictionMod = 1;
      out.surfaceFlag = slope > 0.25 ? 8 : 0;
      return out;
    },
    getChunksInRange() {
      return [];
    },
  };
}

test('Chapter 2 roster has 27 unlocked original vehicles across 6 categories', () => {
  assert.equal(VEHICLE_DEFS.length, 27);
  const ids = new Set<string>();
  const counts: Record<string, number> = {};

  for (const v of VEHICLE_DEFS) {
    assert.equal(v.unlocked, true, `${v.id} must be unlocked`);
    assert.ok(!ids.has(v.id), `duplicate id ${v.id}`);
    ids.add(v.id);
    const words = v.description.trim().split(/\s+/).length;
    assert.ok(words <= 12, `${v.id} description exceeds 12 words (${words})`);
    counts[v.category] = (counts[v.category] ?? 0) + 1;
    const stats = getVehicleDefStats(v);
    for (const val of [stats.power, stats.grip, stats.stability, stats.range]) {
      assert.ok(val >= 12 && val <= 100 && Number.isFinite(val), `${v.id} invalid stat ${val}`);
    }
  }

  assert.equal(counts.EVERYDAY, 4);
  assert.equal(counts['OFF-ROAD'], 5);
  assert.equal(counts['TWO-WHEELS'], 5);
  assert.equal(counts.RACING, 4);
  assert.equal(counts.UTILITY, 5);
  assert.equal(counts.SPECIAL, 4);
});

test('Neon X1 baseline matches exact existing physics numbers', () => {
  const baseline = buildEffectiveVehicleSpec(VEHICLES[0]);
  const c2Def = VEHICLE_DEFS.find((v) => v.id === 'neon_x1')!;
  const c2Spec = buildChapter2EffectiveSpec(c2Def, 'original', 'cyan', false);

  assert.equal(c2Spec.mass, baseline.mass);
  assert.equal(c2Spec.peakTorque, baseline.peakTorque);
  assert.equal(c2Spec.brakeTorque, baseline.brakeTorque);
  assert.equal(c2Spec.baseTraction, baseline.baseTraction);
  assert.equal(c2Spec.fuelCapacity, baseline.fuelCapacity);
  assert.equal(c2Spec.fuelBurnRate, baseline.fuelBurnRate);
  assert.equal(c2Spec.maxHp, baseline.maxHp);
  assert.equal(c2Spec.airPitchAccel, baseline.airPitchAccel);
  assert.equal(c2Spec.wheels[0].radius, baseline.wheels[0].radius);
  assert.equal(c2Spec.wheels[1].radius, baseline.wheels[1].radius);
  assert.equal(c2Spec.bodyPaintHex, undefined);
});

test('All 27 vehicles spawn stably, never fall through ground, and climb steep slope', () => {
  const terrain = makeSteepRampTerrain(0.32);
  const sampleOut: TerrainSample = { x: 0, y: 0, nx: 0, ny: 1, slope: 0, frictionMod: 1 };
  const ev = createEmptyStepEvents();

  for (const def of VEHICLE_DEFS) {
    const spec = buildChapter2EffectiveSpec(def, 'original', 'cyan', false);
    const state = createInitialVehicleState(spec, terrain, 2.0);

    // 1. Idle spawn check (0.8s): never flips or falls through ground
    for (let i = 0; i < 96; i++) {
      stepVehiclePhysics(
        state,
        spec,
        { gas: false, brake: false, rotateLeft: false, rotateRight: false, ability: false },
        terrain,
        FIXED_DT,
        1.0,
        false,
        ev,
      );
      terrain.sample(state.x, sampleOut);
      assert.ok(Number.isFinite(state.x) && Number.isFinite(state.y), `${def.id} NaN state at spawn`);
      assert.ok(state.y > sampleOut.y - 0.5, `${def.id} fell through ground at spawn`);
      assert.ok(Math.abs(state.angle) < 0.7, `${def.id} flipped at spawn (${state.angle.toFixed(2)} rad)`);
    }

    // 2. Steep climb check (4.5s under full gas): must climb past ramp entrance and never stall/tunnel
    const climbState = createInitialVehicleState(spec, terrain, 2.0);
    for (let i = 0; i < Math.round(4.5 / FIXED_DT); i++) {
      stepVehiclePhysics(
        climbState,
        spec,
        { gas: true, brake: false, rotateLeft: false, rotateRight: true, ability: false },
        terrain,
        FIXED_DT,
        1.0,
        false,
        ev,
      );
      terrain.sample(climbState.x, sampleOut);
      assert.ok(Number.isFinite(climbState.x) && Number.isFinite(climbState.y), `${def.id} NaN while climbing`);
      assert.ok(climbState.y > sampleOut.y - 0.65, `${def.id} fell through ground while climbing`);
    }

    assert.ok(
      climbState.maxDistance > 5.0,
      `${def.id} (${def.name}) failed steep climb check (maxDistance=${climbState.maxDistance.toFixed(2)}m)`,
    );
  }
});

test('Chapter 2 stage themes, paints, accents, and save migration validate cleanly', () => {
  assert.equal(THEME_DEFS.length, 6);
  assert.equal(THEME_DEFS[0].id, 'moonlit_night');
  assert.equal(THEME_DEFS[0].isDefault, true);
  assert.equal(getThemeDef('countryside_day').surfaceGrip, 1.0);
  assert.equal(getThemeDef('desert_sunset').surfaceGrip, 0.95);
  assert.equal(getThemeDef('arctic_snow').surfaceGrip, 0.8);
  assert.equal(getThemeDef('red_planet').surfaceGrip, 0.95);
  assert.equal(getThemeDef('autumn_dawn').surfaceGrip, 1.0);

  const sled = VEHICLE_DEFS.find((v) => v.id === 'c2_snowmobile')!;
  assert.equal(sled.ignoreArcticPenalty, true);

  assert.equal(PAINT_DEFS.length, 12);
  assert.equal(getPaintDef('original').hex, null);
  assert.equal(getPaintDef('racing_red').hex, '#E02020');

  assert.equal(ACCENT_DEFS.length, 6);
  assert.equal(getAccentDef('cyan').hex, '#22d3ee');

  const raw = JSON.stringify({
    ...createDefaultSave(),
    selectedThemeId: 'arctic_snow',
    chapter2VehicleId: 'c2_tank',
    chapter2Paints: { c2_tank: 'racing_red', bad: 'nope' },
    chapter2Accents: { c2_tank: 'amber' },
  });
  const migrated = parseAndMigrateSave(raw);
  assert.equal(migrated.selectedThemeId, 'arctic_snow');
  assert.equal(migrated.chapter2VehicleId, 'c2_tank');
  assert.equal(migrated.chapter2Paints?.c2_tank, 'racing_red');
  assert.equal(migrated.chapter2Paints?.bad, undefined);
  assert.equal(migrated.chapter2Accents?.c2_tank, 'amber');
});
