/**
 * Complete offline progression catalog:
 * - Six game modes
 * - Six career stages
 * - Vehicle-specific mastery missions
 * - Paint & wheel customization catalogs
 * - Date-seeded offline daily challenges (zero server/accounts required)
 */

import {
  BiomeId,
  GameModeId,
  MissionDef,
  PaintFinishId,
  WheelStyleId,
} from '../core/types';

export interface GameModeMeta {
  id: GameModeId;
  name: string;
  shortDesc: string;
  targetLabel: string;
}

export const GAME_MODES: GameModeMeta[] = [
  {
    id: 'endless',
    name: 'Endless Expedition',
    shortDesc: 'Drive as far as fuel and hull allow across dynamic weather.',
    targetLabel: 'No limit',
  },
  {
    id: 'career',
    name: 'Career Mode',
    shortDesc: 'Clear six escalating stages across every environment.',
    targetLabel: 'Stage goal',
  },
  {
    id: 'distance',
    name: 'Distance Challenge',
    shortDesc: 'Hit the target summit marker in a single climb.',
    targetLabel: '260m goal',
  },
  {
    id: 'time_trial',
    name: 'Time Trial',
    shortDesc: 'Race 220m against the clock for gold split bonuses.',
    targetLabel: '220m sprint',
  },
  {
    id: 'stunt',
    name: 'Stunt Challenge',
    shortDesc: 'Land 3 flips or accumulate 5s of airtime in 50 seconds.',
    targetLabel: '3 flips / 50s',
  },
  {
    id: 'vehicle_mission',
    name: 'Vehicle Mastery',
    shortDesc: 'Complete the signature objective for your equipped vehicle.',
    targetLabel: 'Rig goal',
  },
];

export interface CareerStage {
  index: number;
  title: string;
  biomeId: BiomeId;
  targetDistance: number;
  reward: number;
}

export const CAREER_STAGES: CareerStage[] = [
  { index: 1, title: 'Valley Opening', biomeId: 'green_valley', targetDistance: 160, reward: 500 },
  { index: 2, title: 'Dune Crossing', biomeId: 'burning_desert', targetDistance: 210, reward: 850 },
  { index: 3, title: 'Glacier Ascent', biomeId: 'frozen_frontier', targetDistance: 240, reward: 1200 },
  { index: 4, title: 'Caldera Climb', biomeId: 'volcanic_ridge', targetDistance: 260, reward: 1650 },
  { index: 5, title: 'Crater Leap', biomeId: 'lunar_surface', targetDistance: 320, reward: 2100 },
  { index: 6, title: 'Skyway Apex', biomeId: 'neon_megacity', targetDistance: 340, reward: 3000 },
];

export interface VehicleMasteryMission {
  vehicleId: string;
  title: string;
  kind: 'distance' | 'flips' | 'airtime' | 'obstacles' | 'wheelie';
  target: number;
  reward: number;
}

export const VEHICLE_MASTERY_MISSIONS: Record<string, VehicleMasteryMission> = {
  neon_x1: { vehicleId: 'neon_x1', title: 'Reach 180m in Neon X1', kind: 'distance', target: 180, reward: 450 },
  titan_e: { vehicleId: 'titan_e', title: 'Smash 3 obstacles in Titan E', kind: 'obstacles', target: 3, reward: 700 },
  atlas_6: { vehicleId: 'atlas_6', title: 'Climb 240m in Atlas 6', kind: 'distance', target: 240, reward: 950 },
  aeroflux: { vehicleId: 'aeroflux', title: 'Hold 4.5s airtime in AeroFlux', kind: 'airtime', target: 4.5, reward: 1100 },
  vortex_gt: { vehicleId: 'vortex_gt', title: 'Reach 260m in Vortex GT', kind: 'distance', target: 260, reward: 1200 },
  iron_mammoth: { vehicleId: 'iron_mammoth', title: 'Smash 4 obstacles in Iron Mammoth', kind: 'obstacles', target: 4, reward: 1400 },
  frostbite: { vehicleId: 'frostbite', title: 'Climb 220m in Frostbite', kind: 'distance', target: 220, reward: 1500 },
  rocket_r: { vehicleId: 'rocket_r', title: 'Hold 6s airtime in Rocket R', kind: 'airtime', target: 6, reward: 1650 },
  arachnid: { vehicleId: 'arachnid', title: 'Hold a 2.5s wheelie in Arachnid', kind: 'wheelie', target: 2.5, reward: 1800 },
  phoenix_z: { vehicleId: 'phoenix_z', title: 'Land 3 flips in Phoenix Z', kind: 'flips', target: 3, reward: 2200 },
};

export interface PaintOption {
  id: PaintFinishId;
  name: string;
  color: string | null; // null = use vehicle's default accent
  cost: number;
}

export const PAINT_OPTIONS: PaintOption[] = [
  { id: 'factory', name: 'Factory', color: null, cost: 0 },
  { id: 'solar_gold', name: 'Solar Gold', color: '#facc15', cost: 450 },
  { id: 'crimson', name: 'Crimson', color: '#f43f5e', cost: 650 },
  { id: 'emerald', name: 'Emerald', color: '#10b981', cost: 650 },
  { id: 'violet', name: 'Hyper Violet', color: '#a78bfa', cost: 900 },
  { id: 'arctic', name: 'Arctic White', color: '#e0f2fe', cost: 1100 },
];

export interface WheelStyleOption {
  id: WheelStyleId;
  name: string;
  desc: string;
  cost: number;
}

export const WHEEL_STYLE_OPTIONS: WheelStyleOption[] = [
  { id: 'sport', name: 'Sport 5', desc: 'Balanced 5-spoke metallic rim', cost: 0 },
  { id: 'turbine', name: 'Aero Turbine', desc: '8-blade cooling aero fan', cost: 550 },
  { id: 'beadlock', name: 'Beadlock', desc: 'Heavy bolted off-road ring', cost: 850 },
  { id: 'cyber', name: 'Cyber Dual', desc: 'Twin-ring glowing neon hub', cost: 1250 },
];

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Generates three deterministic offline daily challenges seeded by local YYYY-MM-DD.
 */
export function getDailyChallengesForDate(dateKey: string): MissionDef[] {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const h = Math.abs(hash);

  const distTarget = 160 + (h % 4) * 55;
  const flipTarget = 2 + (h % 3);
  const obsTarget = 3 + (h % 4);
  const airTarget = 4 + (h % 3) * 2;
  const creditTarget = 350 + (h % 3) * 200;

  const pool: MissionDef[] = [
    { id: `daily_${dateKey}_dist`, title: `Daily: Reach ${distTarget}m`, kind: 'distance', target: distTarget, reward: 550 + distTarget },
    { id: `daily_${dateKey}_flips`, title: `Daily: Land ${flipTarget} flips`, kind: 'flips', target: flipTarget, reward: 500 + flipTarget * 150 },
    { id: `daily_${dateKey}_obs`, title: `Daily: Smash ${obsTarget} obstacles`, kind: 'obstacles', target: obsTarget, reward: 450 + obsTarget * 90 },
    { id: `daily_${dateKey}_air`, title: `Daily: Hold ${airTarget}s airtime`, kind: 'airtime', target: airTarget, reward: 500 + airTarget * 80 },
    { id: `daily_${dateKey}_cred`, title: `Daily: Earn ${creditTarget} CR`, kind: 'credits', target: creditTarget, reward: 450 + Math.floor(creditTarget * 0.6) },
  ];

  const start = h % pool.length;
  return [
    pool[start],
    pool[(start + 2) % pool.length],
    pool[(start + 4) % pool.length],
  ];
}
