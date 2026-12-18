import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine } from '../systems/audio';
import { ParticlePool } from '../systems/particles';
import { createDefaultSave, parseAndMigrateSave } from '../systems/save';

test('Audio settings persist, clamp out-of-range volumes, and migrate legacy v2 saves', () => {
  const def = createDefaultSave('2026-12-18');
  assert.ok(def.settings.masterVolume >= 0 && def.settings.masterVolume <= 1);
  assert.ok(def.settings.sfxVolume >= 0 && def.settings.sfxVolume <= 1);
  assert.ok(def.settings.engineVolume >= 0 && def.settings.engineVolume <= 1);

  // Backwards-compatible load of save lacking volume sliders
  const legacy = JSON.stringify({
    version: 2,
    credits: 900,
    settings: { muted: true, engineAudio: false, screenShake: true, weatherVisuals: true },
  });
  const migrated = parseAndMigrateSave(legacy, '2026-12-18');
  assert.equal(migrated.settings.muted, true);
  assert.equal(migrated.settings.engineAudio, false);
  assert.equal(migrated.settings.masterVolume, 0.75);
  assert.equal(migrated.settings.sfxVolume, 0.85);
  assert.equal(migrated.settings.engineVolume, 0.7);

  // Out-of-range clamp
  const wild = JSON.stringify({
    version: 2,
    settings: { masterVolume: 5, sfxVolume: -2, engineVolume: Number.NaN },
  });
  const clamped = parseAndMigrateSave(wild, '2026-12-18');
  assert.equal(clamped.settings.masterVolume, 1);
  assert.equal(clamped.settings.sfxVolume, 0);
  assert.equal(clamped.settings.engineVolume, 0.7);
});

test('AudioEngine methods execute safely in headless environments without AudioContext', () => {
  const audio = new AudioEngine();
  assert.doesNotThrow(() => {
    audio.unlock();
    audio.setVolumes(0.8, 0.6, 0.5);
    audio.setMuted(false);
    audio.setEngineEnabled(true);
    audio.updateEngine(0.5, 0.7, true, 'ev', true, 45);
    audio.updateEngine(0.8, 1.0, true, 'rocket', false, 90);
    audio.playUiClick();
    audio.playCoin();
    audio.playFuel();
    audio.playImpact(7);
    audio.playStunt();
    audio.playAbility();
    audio.playVictory();
    audio.playGameOver();
    audio.dispose();
  });
});

test('ParticlePool supports dust, spark, glow, and smoke kinds with zero-GC ring reuse', () => {
  const pool = new ParticlePool(8);
  pool.burst(0, 0, 4, 3, '#22d3ee', 0.1, 0.1, 'glow');
  pool.burst(1, 0, 4, 2, '#a3e635', 0.12, -0.05, 'dust');
  assert.equal(pool.items.filter((p) => p.active).length, 8);
  assert.equal(pool.items.filter((p) => p.kind === 'glow').length, 4);
  assert.equal(pool.items.filter((p) => p.kind === 'dust').length, 4);

  const initialDustSize = pool.items[4].size;
  pool.update(0.2, 9.81);
  assert.ok(pool.items[4].size > initialDustSize, 'dust puff expands over time');

  // Ring buffer wraps cleanly without growing array
  pool.spawn(2, 2, 1, 1, 0.3, 0.08, '#fde047', 0.8, 'spark', 0);
  assert.equal(pool.items.length, 8);
  assert.equal(pool.items[0].kind, 'spark');

  // Expiry clears active particles
  pool.update(1.5, 9.81);
  assert.equal(pool.items.filter((p) => p.active).length, 0);
});
