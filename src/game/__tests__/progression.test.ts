import test from 'node:test';
import assert from 'node:assert/strict';
import { FIXED_DT, MAX_UPGRADE_LEVEL, SAVE_VERSION } from '../core/constants';
import { createEmptyStepEvents, createInitialVehicleState, stepVehiclePhysics } from '../core/physics';
import { TerrainSample } from '../core/types';
import { BIOMES } from '../data/biomes';
import {
  CAREER_STAGES,
  GAME_MODES,
  getDailyChallengesForDate,
  PAINT_OPTIONS,
  VEHICLE_MASTERY_MISSIONS,
  WHEEL_STYLE_OPTIONS,
} from '../data/progression';
import { VEHICLES, getVehicleById } from '../data/vehicles';
import { createDefaultSave, parseAndMigrateSave } from '../systems/save';
import { buildEffectiveVehicleSpec } from '../systems/upgrades';

test('All six game modes, six career stages, and ten vehicle mastery missions are defined', () => {
  assert.equal(GAME_MODES.length, 6);
  assert.equal(new Set(GAME_MODES.map((m) => m.id)).size, 6);

  assert.equal(CAREER_STAGES.length, 6);
  for (let i = 0; i < CAREER_STAGES.length; i++) {
    assert.ok(CAREER_STAGES[i].biomeId in BIOMES, `Invalid career biome: ${CAREER_STAGES[i].biomeId}`);
    if (i > 0) {
      assert.ok(CAREER_STAGES[i].reward > CAREER_STAGES[i - 1].reward, 'Career rewards should escalate');
    }
  }

  for (const v of VEHICLES) {
    assert.ok(v.id in VEHICLE_MASTERY_MISSIONS, `Missing mastery mission for ${v.name}`);
  }

  assert.equal(PAINT_OPTIONS.length, 6);
  assert.equal(WHEEL_STYLE_OPTIONS.length, 4);
  assert.equal(MAX_UPGRADE_LEVEL, 5);
});

test('5-level upgrades measurably accelerate and extend vehicle physics performance', () => {
  const base = getVehicleById('neon_x1');
  const lv1 = buildEffectiveVehicleSpec(base, { engine: 1, suspension: 1, tires: 1, fuel: 1 });
  const lv5 = buildEffectiveVehicleSpec(base, { engine: 5, suspension: 5, tires: 5, fuel: 5 });

  assert.ok(lv5.peakTorque > lv1.peakTorque * 1.4, 'Lv 5 engine should add >40% torque');
  assert.ok(lv5.baseTraction > lv1.baseTraction * 1.35, 'Lv 5 tires should add >35% traction');
  assert.ok(lv5.wheels[0].stiffness > lv1.wheels[0].stiffness * 1.3, 'Lv 5 suspension should stiffen >30%');
  assert.ok(lv5.fuelCapacity > lv1.fuelCapacity * 1.7, 'Lv 5 fuel tank should add >70% capacity');

  const terrain = {
    sample(x: number, out: TerrainSample) {
      out.x = x;
      out.y = x * 0.14;
      const len = Math.hypot(1, 0.14);
      out.nx = -0.14 / len;
      out.ny = 1 / len;
      out.slope = 0.14;
      out.frictionMod = 1.0;
    },
  };

  const s1 = createInitialVehicleState(lv1, terrain, 2.0);
  const s5 = createInitialVehicleState(lv5, terrain, 2.0);
  const ev = createEmptyStepEvents();
  const gas = { gas: true, brake: false, rotateLeft: false, rotateRight: false, ability: false };

  for (let i = 0; i < Math.round(3.0 / FIXED_DT); i++) {
    stepVehiclePhysics(s1, lv1, gas, terrain, FIXED_DT, 1.0, false, ev);
    stepVehiclePhysics(s5, lv5, gas, terrain, FIXED_DT, 1.0, false, ev);
  }

  assert.ok(
    s5.x > s1.x + 2.5,
    `Lv 5 rig (${s5.x.toFixed(2)}m) should meaningfully out-climb Lv 1 rig (${s1.x.toFixed(2)}m)`,
  );
  assert.ok(
    s5.fuel / lv5.fuelCapacity > s1.fuel / lv1.fuelCapacity,
    'Lv 5 tank should retain a higher fuel percentage after equal full-throttle time',
  );
});

test('Workshop paint & wheel customizations apply cleanly without mutating base VehicleSpec', () => {
  const base = getVehicleById('neon_x1');
  const origAccent = base.accentColor;
  const custom = buildEffectiveVehicleSpec(
    base,
    { engine: 1, suspension: 1, tires: 1, fuel: 1 },
    { paintId: 'crimson', wheelStyleId: 'cyber' },
  );
  assert.equal(base.accentColor, origAccent);
  assert.equal(custom.paintColor, '#f43f5e');
  assert.equal(custom.wheelStyle, 'cyber');
});

test('Offline daily challenges are deterministic per date and rotate across days', () => {
  const a1 = getDailyChallengesForDate('2026-12-18');
  const a2 = getDailyChallengesForDate('2026-12-18');
  const b = getDailyChallengesForDate('2026-12-19');
  assert.equal(a1.length, 3);
  assert.deepEqual(a1.map((x) => x.id), a2.map((x) => x.id));
  assert.notDeepEqual(a1.map((x) => x.title), b.map((x) => x.title));
});

test('Save v2 validates, migrates legacy v1 saves, clamps upgrades to 5, and rolls over dailies', () => {
  const v1Raw = JSON.stringify({
    version: 1,
    credits: 2450,
    selectedVehicleId: 'neon_x1',
    selectedBiomeId: 'magma_foundry',
    unlockedVehicles: ['neon_x1'],
    unlockedBiomes: ['neon_ridge', 'magma_foundry'],
    upgrades: {
      neon_x1: { engine: 8, suspension: 7, tires: 6, fuel: 9 },
    },
    vehicleCustomizations: {
      neon_x1: { paintId: 'crimson', wheelStyleId: 'cyber' }, // not unlocked -> must revert to factory/sport
    },
    dailyDate: '2026-12-17',
    dailyProgress: { old_daily: 99 },
    dailyClaimed: { old_daily: true },
    claimedRewardIds: { 'mission:dist_180': true },
  });

  const migrated = parseAndMigrateSave(v1Raw, '2026-12-18');
  assert.equal(migrated.version, SAVE_VERSION);
  assert.equal(migrated.credits, 2450);
  assert.equal(migrated.selectedBiomeId, 'volcanic_ridge');
  assert.equal(migrated.upgrades.neon_x1.engine, 5, 'Legacy Lv 8 upgrade should clamp to Lv 5');
  assert.equal(migrated.upgrades.neon_x1.fuel, 5, 'Legacy Lv 9 upgrade should clamp to Lv 5');
  assert.equal(migrated.vehicleCustomizations.neon_x1.paintId, 'factory', 'Unowned paint must revert to factory');
  assert.equal(migrated.vehicleCustomizations.neon_x1.wheelStyleId, 'sport', 'Unowned wheels must revert to sport');
  assert.equal(migrated.dailyDate, '2026-12-18');
  assert.deepEqual(migrated.dailyProgress, {}, 'Stale daily progress should reset on new date');
  assert.equal(migrated.claimedRewardIds['mission:dist_180'], true, 'Deduplication ledger must persist');

  // Corrupt JSON fallback check
  const recovered = parseAndMigrateSave('{{broken', '2026-12-18');
  assert.equal(recovered.version, SAVE_VERSION);
  assert.equal(recovered.selectedModeId, 'endless');
  assert.deepEqual(Object.keys(recovered.upgrades).sort(), Object.keys(createDefaultSave().upgrades).sort());
});
