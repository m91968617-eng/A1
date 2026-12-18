import test from 'node:test';
import assert from 'node:assert/strict';
import { CHUNK_WIDTH, MAX_UPGRADE_LEVEL } from '../core/constants';
import { TerrainWorld } from '../core/terrain';
import { TerrainSample } from '../core/types';
import { BIOMES } from '../data/biomes';
import { VEHICLES, getVehicleById } from '../data/vehicles';
import { createDefaultSave, parseAndMigrateSave } from '../systems/save';
import { buildEffectiveVehicleSpec, getUpgradeCost } from '../systems/upgrades';

test('TerrainWorld is deterministic and continuous across chunk boundaries', () => {
  const w1 = new TerrainWorld(BIOMES.green_valley, 777);
  const w2 = new TerrainWorld(BIOMES.green_valley, 777);
  const s1: TerrainSample = { x: 0, y: 0, nx: 0, ny: 1, slope: 0, frictionMod: 1 };
  const s2: TerrainSample = { x: 0, y: 0, nx: 0, ny: 1, slope: 0, frictionMod: 1 };

  for (let x = 0; x <= 400; x += 4) {
    w1.sample(x, s1);
    w2.sample(x, s2);
    assert.equal(s1.y, s2.y, `Terrain mismatch at x=${x}`);
  }

  // Check seam continuity across chunk boundaries
  for (let c = 0; c < 4; c++) {
    const seamX = c * CHUNK_WIDTH;
    w1.sample(seamX - 0.01, s1);
    w1.sample(seamX + 0.01, s2);
    assert.ok(Math.abs(s1.y - s2.y) < 0.15, `Discontinuity at chunk seam x=${seamX}: ${s1.y} vs ${s2.y}`);
  }
});

test('Upgrade system scales monotonically, caps cleanly, and never mutates base vehicles', () => {
  const base = getVehicleById('neon_x1');
  const origTorque = base.peakTorque;
  const origFuel = base.fuelCapacity;

  const lv1 = buildEffectiveVehicleSpec(base, { engine: 1, suspension: 1, tires: 1, fuel: 1 });
  const lv5 = buildEffectiveVehicleSpec(base, { engine: 5, suspension: 5, tires: 5, fuel: 5 });

  assert.equal(base.peakTorque, origTorque, 'Base VehicleSpec torque must remain immutable');
  assert.equal(base.fuelCapacity, origFuel, 'Base VehicleSpec fuel must remain immutable');
  assert.ok(lv5.peakTorque > lv1.peakTorque * 1.4, 'Max engine (Lv 5) should boost torque >40%');
  assert.ok(lv5.fuelCapacity > lv1.fuelCapacity * 1.6, 'Max fuel (Lv 5) should boost tank >60%');

  let prevCost = 0;
  for (let lv = 1; lv < MAX_UPGRADE_LEVEL; lv++) {
    const cost = getUpgradeCost(base, lv);
    assert.ok(cost > prevCost, `Upgrade cost should increase strictly at level ${lv}`);
    prevCost = cost;
  }
  assert.equal(getUpgradeCost(base, MAX_UPGRADE_LEVEL), 0, 'Maxed track should cost 0');
});

test('Save system round-trips cleanly and recovers from corrupt JSON', () => {
  const def = createDefaultSave();
  def.credits = 5432;
  def.unlockedVehicles.push('titan_e');
  def.upgrades.neon_x1.engine = 5;

  const serialized = JSON.stringify(def);
  const loaded = parseAndMigrateSave(serialized);

  assert.equal(loaded.credits, 5432);
  assert.ok(loaded.unlockedVehicles.includes('titan_e'));
  assert.equal(loaded.upgrades.neon_x1.engine, 5);

  // Corrupt JSON recovery
  const recovered = parseAndMigrateSave('{not valid json!!!');
  assert.equal(recovered.selectedVehicleId, 'neon_x1');
  assert.ok(recovered.unlockedVehicles.includes('neon_x1'));
  assert.equal(Object.keys(recovered.upgrades).length, VEHICLES.length);
});
