import {
  LEGACY_SAVE_STORAGE_KEY,
  SAVE_STORAGE_KEY,
  SAVE_VERSION,
} from '../core/constants';
import {
  BiomeId,
  GameModeId,
  PaintFinishId,
  SaveDataV1,
  VehicleCustomization,
  VehicleUpgrades,
  WheelStyleId,
} from '../core/types';
import { BIOMES, resolveBiomeId } from '../data/biomes';
import { INITIAL_MISSION_IDS } from '../data/missions';
import {
  GAME_MODES,
  getLocalDateKey,
  PAINT_OPTIONS,
  WHEEL_STYLE_OPTIONS,
} from '../data/progression';
import { VEHICLES, VEHICLE_MAP } from '../data/vehicles';
import { ACCENT_DEF_MAP, PAINT_DEF_MAP } from '../data/paintDefs';
import { THEME_DEF_MAP } from '../data/themeDefs';
import { VEHICLE_DEF_MAP } from '../data/vehicleDefs';
import { clampUpgradeLevel, createDefaultUpgrades } from './upgrades';

const VALID_MODES = new Set<GameModeId>(GAME_MODES.map((m) => m.id));
const VALID_PAINTS = new Set<PaintFinishId>(PAINT_OPTIONS.map((p) => p.id));
const VALID_WHEELS = new Set<WheelStyleId>(WHEEL_STYLE_OPTIONS.map((w) => w.id));

export function createDefaultSave(todayKey = getLocalDateKey()): SaveDataV1 {
  const upgrades: Record<string, VehicleUpgrades> = {};
  const vehicleCustomizations: Record<string, VehicleCustomization> = {};
  for (const v of VEHICLES) {
    upgrades[v.id] = createDefaultUpgrades();
    vehicleCustomizations[v.id] = { paintId: 'factory', wheelStyleId: 'sport' };
  }
  return {
    version: SAVE_VERSION,
    credits: 300,
    selectedVehicleId: 'neon_x1',
    selectedBiomeId: 'green_valley',
    selectedModeId: 'endless',
    unlockedVehicles: ['neon_x1'],
    unlockedBiomes: ['green_valley'],
    unlockedPaints: ['factory'],
    unlockedWheels: ['sport'],
    vehicleCustomizations,
    upgrades,
    bestDistance: {},
    bestTimeSec: {},
    careerStage: 0,
    completedChallenges: {},
    claimedRewardIds: {},
    lifetimeStats: {
      runs: 0,
      totalDistance: 0,
      totalFlips: 0,
      totalCreditsEarned: 0,
      totalObstaclesSmashed: 0,
      totalAirTime: 0,
    },
    activeMissionIds: [...INITIAL_MISSION_IDS],
    missionProgress: {},
    missionClaimed: {},
    dailyDate: todayKey,
    dailyProgress: {},
    dailyClaimed: {},
    settings: {
      muted: false,
      engineAudio: true,
      masterVolume: 0.75,
      sfxVolume: 0.85,
      engineVolume: 0.7,
      screenShake: true,
      weatherVisuals: true,
    },
    selectedThemeId: 'moonlit_night',
    chapter2VehicleId: 'neon_x1',
    chapter2Paints: {},
    chapter2Accents: {},
  };
}

function sanitizeNumberMap(obj: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        out[k] = v;
      }
    }
  }
  return out;
}

function sanitizeBoolMap(obj: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (v === true) out[k] = true;
    }
  }
  return out;
}

/**
 * Runtime-safe validation, v1->v2 migration, daily refresh, and recovery from corrupt JSON.
 */
export function parseAndMigrateSave(raw: string | null, todayKey = getLocalDateKey()): SaveDataV1 {
  const fallback = createDefaultSave(todayKey);
  if (!raw) return fallback;

  try {
    const parsed = JSON.parse(raw) as Partial<SaveDataV1> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const unlockedVehicles = Array.isArray(parsed.unlockedVehicles)
      ? Array.from(
          new Set([
            'neon_x1',
            ...parsed.unlockedVehicles.filter((id) => typeof id === 'string' && id in VEHICLE_MAP),
          ]),
        )
      : ['neon_x1'];

    const unlockedBiomes: BiomeId[] = Array.isArray(parsed.unlockedBiomes)
      ? (Array.from(
          new Set([
            'green_valley',
            ...parsed.unlockedBiomes.map((id) => resolveBiomeId(typeof id === 'string' ? id : undefined)),
          ]),
        ) as BiomeId[])
      : ['green_valley'];

    const unlockedPaints: PaintFinishId[] = Array.isArray(parsed.unlockedPaints)
      ? (Array.from(
          new Set([
            'factory',
            ...parsed.unlockedPaints.filter((id): id is PaintFinishId => VALID_PAINTS.has(id as PaintFinishId)),
          ]),
        ) as PaintFinishId[])
      : ['factory'];

    const unlockedWheels: WheelStyleId[] = Array.isArray(parsed.unlockedWheels)
      ? (Array.from(
          new Set([
            'sport',
            ...parsed.unlockedWheels.filter((id): id is WheelStyleId => VALID_WHEELS.has(id as WheelStyleId)),
          ]),
        ) as WheelStyleId[])
      : ['sport'];

    const selectedVehicleId =
      typeof parsed.selectedVehicleId === 'string' && unlockedVehicles.includes(parsed.selectedVehicleId)
        ? parsed.selectedVehicleId
        : 'neon_x1';

    const migratedSelectedBiome = resolveBiomeId(
      typeof parsed.selectedBiomeId === 'string' ? parsed.selectedBiomeId : undefined,
    );
    const selectedBiomeId: BiomeId =
      unlockedBiomes.includes(migratedSelectedBiome) && migratedSelectedBiome in BIOMES
        ? migratedSelectedBiome
        : 'green_valley';

    const selectedModeId: GameModeId =
      typeof parsed.selectedModeId === 'string' && VALID_MODES.has(parsed.selectedModeId as GameModeId)
        ? (parsed.selectedModeId as GameModeId)
        : 'endless';

    const upgrades: Record<string, VehicleUpgrades> = {};
    const vehicleCustomizations: Record<string, VehicleCustomization> = {};
    for (const v of VEHICLES) {
      const existing = parsed.upgrades?.[v.id];
      upgrades[v.id] = {
        engine: clampUpgradeLevel(existing?.engine ?? 1),
        suspension: clampUpgradeLevel(existing?.suspension ?? 1),
        tires: clampUpgradeLevel(existing?.tires ?? 1),
        fuel: clampUpgradeLevel(existing?.fuel ?? 1),
      };

      const cust = parsed.vehicleCustomizations?.[v.id];
      const paintId: PaintFinishId =
        cust && VALID_PAINTS.has(cust.paintId) && unlockedPaints.includes(cust.paintId)
          ? cust.paintId
          : 'factory';
      const wheelStyleId: WheelStyleId =
        cust && VALID_WHEELS.has(cust.wheelStyleId) && unlockedWheels.includes(cust.wheelStyleId)
          ? cust.wheelStyleId
          : 'sport';
      vehicleCustomizations[v.id] = { paintId, wheelStyleId };
    }

    const credits =
      typeof parsed.credits === 'number' && Number.isFinite(parsed.credits) && parsed.credits >= 0
        ? Math.floor(parsed.credits)
        : fallback.credits;

    const careerStage =
      typeof parsed.careerStage === 'number' && Number.isFinite(parsed.careerStage)
        ? Math.max(0, Math.min(6, Math.floor(parsed.careerStage)))
        : 0;

    const activeMissionIds =
      Array.isArray(parsed.activeMissionIds) && parsed.activeMissionIds.length === 3
        ? parsed.activeMissionIds.filter((x) => typeof x === 'string')
        : [...INITIAL_MISSION_IDS];

    // Daily challenges refresh cleanly when the offline local date rolls over
    const sameDay = parsed.dailyDate === todayKey;

    return {
      version: SAVE_VERSION,
      credits,
      selectedVehicleId,
      selectedBiomeId,
      selectedModeId,
      unlockedVehicles,
      unlockedBiomes,
      unlockedPaints,
      unlockedWheels,
      vehicleCustomizations,
      upgrades,
      bestDistance: sanitizeNumberMap(parsed.bestDistance),
      bestTimeSec: sanitizeNumberMap(parsed.bestTimeSec),
      careerStage,
      completedChallenges: sanitizeBoolMap(parsed.completedChallenges),
      claimedRewardIds: sanitizeBoolMap(parsed.claimedRewardIds),
      lifetimeStats: {
        runs: Math.max(0, Math.floor(parsed.lifetimeStats?.runs ?? 0)),
        totalDistance: Math.max(0, Math.floor(parsed.lifetimeStats?.totalDistance ?? 0)),
        totalFlips: Math.max(0, Math.floor(parsed.lifetimeStats?.totalFlips ?? 0)),
        totalCreditsEarned: Math.max(0, Math.floor(parsed.lifetimeStats?.totalCreditsEarned ?? 0)),
        totalObstaclesSmashed: Math.max(0, Math.floor(parsed.lifetimeStats?.totalObstaclesSmashed ?? 0)),
        totalAirTime: Math.max(0, Number(parsed.lifetimeStats?.totalAirTime ?? 0) || 0),
      },
      activeMissionIds: activeMissionIds.length === 3 ? activeMissionIds : [...INITIAL_MISSION_IDS],
      missionProgress: sanitizeNumberMap(parsed.missionProgress),
      missionClaimed: sanitizeBoolMap(parsed.missionClaimed),
      dailyDate: todayKey,
      dailyProgress: sameDay ? sanitizeNumberMap(parsed.dailyProgress) : {},
      dailyClaimed: sameDay ? sanitizeBoolMap(parsed.dailyClaimed) : {},
      settings: {
        muted: Boolean(parsed.settings?.muted),
        engineAudio: parsed.settings?.engineAudio !== false,
        masterVolume:
          typeof parsed.settings?.masterVolume === 'number' && Number.isFinite(parsed.settings.masterVolume)
            ? Math.max(0, Math.min(1, parsed.settings.masterVolume))
            : 0.75,
        sfxVolume:
          typeof parsed.settings?.sfxVolume === 'number' && Number.isFinite(parsed.settings.sfxVolume)
            ? Math.max(0, Math.min(1, parsed.settings.sfxVolume))
            : 0.85,
        engineVolume:
          typeof parsed.settings?.engineVolume === 'number' && Number.isFinite(parsed.settings.engineVolume)
            ? Math.max(0, Math.min(1, parsed.settings.engineVolume))
            : 0.7,
        screenShake: parsed.settings?.screenShake !== false,
        weatherVisuals: parsed.settings?.weatherVisuals !== false,
      },
      selectedThemeId:
        typeof parsed.selectedThemeId === 'string' && parsed.selectedThemeId in THEME_DEF_MAP
          ? parsed.selectedThemeId
          : 'moonlit_night',
      chapter2VehicleId:
        typeof parsed.chapter2VehicleId === 'string' && parsed.chapter2VehicleId in VEHICLE_DEF_MAP
          ? parsed.chapter2VehicleId
          : 'neon_x1',
      chapter2Paints: (() => {
        const out: Record<string, string> = {};
        if (parsed.chapter2Paints && typeof parsed.chapter2Paints === 'object') {
          for (const [vid, pid] of Object.entries(parsed.chapter2Paints)) {
            if (typeof pid === 'string' && pid in PAINT_DEF_MAP) out[vid] = pid;
          }
        }
        return out;
      })(),
      chapter2Accents: (() => {
        const out: Record<string, string> = {};
        if (parsed.chapter2Accents && typeof parsed.chapter2Accents === 'object') {
          for (const [vid, aid] of Object.entries(parsed.chapter2Accents)) {
            if (typeof aid === 'string' && aid in ACCENT_DEF_MAP) out[vid] = aid;
          }
        }
        return out;
      })(),
    };
  } catch {
    return fallback;
  }
}

export function loadSave(): SaveDataV1 {
  try {
    const rawV2 = globalThis.localStorage?.getItem(SAVE_STORAGE_KEY) ?? null;
    if (rawV2) {
      const parsed = parseAndMigrateSave(rawV2);
      try {
        JSON.parse(rawV2);
      } catch {
        persistSave(parsed);
      }
      return parsed;
    }
    // Migrate seamlessly from v1 key if present
    const rawV1 = globalThis.localStorage?.getItem(LEGACY_SAVE_STORAGE_KEY) ?? null;
    if (rawV1) {
      const migrated = parseAndMigrateSave(rawV1);
      persistSave(migrated);
      return migrated;
    }
    return createDefaultSave();
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: SaveDataV1): void {
  try {
    globalThis.localStorage?.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota / private browsing errors gracefully
  }
}

export function clearSave(): SaveDataV1 {
  try {
    globalThis.localStorage?.removeItem(SAVE_STORAGE_KEY);
    globalThis.localStorage?.removeItem(LEGACY_SAVE_STORAGE_KEY);
  } catch {
    // ignore
  }
  const fresh = createDefaultSave();
  persistSave(fresh);
  return fresh;
}

export function getBestKey(biomeId: BiomeId, vehicleId: string): string {
  return `${biomeId}:${vehicleId}`;
}

export function getBestTimeKey(modeId: GameModeId, biomeId: BiomeId): string {
  return `${modeId}:${biomeId}`;
}
