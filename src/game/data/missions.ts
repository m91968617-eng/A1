import { MissionDef } from '../core/types';

export const MISSION_POOL: MissionDef[] = [
  { id: 'dist_180', title: 'Reach 180 m in a single run', kind: 'distance', target: 180, reward: 600 },
  { id: 'dist_350', title: 'Reach 350 m in a single run', kind: 'distance', target: 350, reward: 1200 },
  { id: 'dist_650', title: 'Climb past 650 m in a single run', kind: 'distance', target: 650, reward: 2600 },
  { id: 'flips_2', title: 'Land 2 flips (cumulative)', kind: 'flips', target: 2, reward: 850 },
  { id: 'flips_6', title: 'Land 6 flips (cumulative)', kind: 'flips', target: 6, reward: 2000 },
  { id: 'credits_400', title: 'Collect 400 credits', kind: 'credits', target: 400, reward: 750 },
  { id: 'credits_1500', title: 'Collect 1,500 credits', kind: 'credits', target: 1500, reward: 1800 },
  { id: 'airtime_4', title: 'Hold 4s total airtime', kind: 'airtime', target: 4, reward: 950 },
  { id: 'obs_3', title: 'Smash through 3 track obstacles', kind: 'obstacles', target: 3, reward: 700 },
  { id: 'obs_10', title: 'Smash through 10 track obstacles', kind: 'obstacles', target: 10, reward: 1900 },
  { id: 'wheelie_3', title: 'Hold a wheelie for 3s total', kind: 'wheelie', target: 3, reward: 900 },
];

export const INITIAL_MISSION_IDS = ['dist_180', 'flips_2', 'credits_400'];

export function getMissionById(id: string): MissionDef | undefined {
  return MISSION_POOL.find((m) => m.id === id);
}

export function pickReplacementMission(activeIds: string[], claimedMap: Record<string, boolean>): string {
  const activeSet = new Set(activeIds);
  const unclaimed = MISSION_POOL.find((m) => !activeSet.has(m.id) && !claimedMap[m.id]);
  if (unclaimed) return unclaimed.id;
  const fallback = MISSION_POOL.find((m) => !activeSet.has(m.id));
  return fallback ? fallback.id : MISSION_POOL[0].id;
}
