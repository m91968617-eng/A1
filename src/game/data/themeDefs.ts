/**
 * Chapter 2 Stage Theme definitions (Card 1B).
 * Visual layer swaps only — the single physics effect is surfaceGrip multiplied into tyreGrip.
 * Default theme ('moonlit_night') preserves the exact existing scene unchanged.
 */

export type StageThemeId =
  | 'moonlit_night'
  | 'countryside_day'
  | 'desert_sunset'
  | 'arctic_snow'
  | 'red_planet'
  | 'autumn_dawn';

export interface StageThemeDef {
  id: StageThemeId;
  name: string;
  isDefault?: boolean;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  celestial: 'moon' | 'sun' | 'low_sun' | 'aurora' | 'two_moons' | 'mist';
  celestialColor: string;
  farHills: string;
  midHills: string;
  nearHills: string;
  groundLine: string;
  groundLip: string;
  soilTop: string;
  soilDeep: string;
  soilAccent: string;
  props: 'default' | 'grass_flowers' | 'cactus_bush' | 'pine_trees' | 'lava_cracks' | 'leaf_litter';
  ambientTint: string | null;
  dustTint: string | null;
  surfaceGrip: number;
  lowContrastOutline: boolean; // adds thin dark outline to car body on bright daylight/snow themes
  cloudColor: string;
  hasStars: boolean;
}

export const THEME_DEFS: StageThemeDef[] = [
  {
    id: 'moonlit_night',
    name: 'Moonlit Rain Night',
    isDefault: true,
    skyTop: '#060b18',
    skyMid: '#0d1a33',
    skyBottom: '#16294b',
    celestial: 'moon',
    celestialColor: 'rgba(226, 232, 240, 0.85)',
    farHills: '#0e1d36',
    midHills: '#122645',
    nearHills: '#163156',
    groundLine: '#a3e635',
    groundLip: '#d9f99d',
    soilTop: '#162235',
    soilDeep: '#090f1d',
    soilAccent: '#22d3ee',
    props: 'default',
    ambientTint: null,
    dustTint: null,
    surfaceGrip: 1.0,
    lowContrastOutline: false,
    cloudColor: 'rgba(241, 245, 249, 0.22)',
    hasStars: true,
  },
  {
    id: 'countryside_day',
    name: 'Countryside Day',
    skyTop: '#A9E8FF',
    skyMid: '#C9F2FF',
    skyBottom: '#E3F9FF',
    celestial: 'sun',
    celestialColor: '#FFF3A8',
    farHills: '#8FD6A0',
    midHills: '#5DB873',
    nearHills: '#3A9A58',
    groundLine: '#98DF3F',
    groundLip: '#D8F999',
    soilTop: '#664F37',
    soilDeep: '#4D3C28',
    soilAccent: '#4D3C28',
    props: 'grass_flowers',
    ambientTint: 'rgba(255, 248, 220, 0.05)',
    dustTint: '#c2a67c',
    surfaceGrip: 1.0,
    lowContrastOutline: true,
    cloudColor: 'rgba(255, 255, 255, 0.72)',
    hasStars: false,
  },
  {
    id: 'desert_sunset',
    name: 'Desert Sunset',
    skyTop: '#5B3A7A',
    skyMid: '#FF7E5F',
    skyBottom: '#FFD27F',
    celestial: 'low_sun',
    celestialColor: '#FF9E3D',
    farHills: '#C0704A',
    midHills: '#D98E5A',
    nearHills: '#E8A96B',
    groundLine: '#FFD27F',
    groundLip: '#FFF0C2',
    soilTop: '#8C5A3A',
    soilDeep: '#5C3720',
    soilAccent: '#C0704A',
    props: 'cactus_bush',
    ambientTint: 'rgba(255, 138, 61, 0.07)',
    dustTint: '#E8A96B',
    surfaceGrip: 0.95,
    lowContrastOutline: true,
    cloudColor: 'rgba(255, 210, 127, 0.28)',
    hasStars: false,
  },
  {
    id: 'arctic_snow',
    name: 'Arctic Snow',
    skyTop: '#CFE9FF',
    skyMid: '#E2F2FF',
    skyBottom: '#F2FAFF',
    celestial: 'aurora',
    celestialColor: '#5EEAD4',
    farHills: '#B7D3EA',
    midHills: '#9DBFDD',
    nearHills: '#7FA6C9',
    groundLine: '#FFFFFF',
    groundLip: '#E0F2FE',
    soilTop: '#E9F4FF',
    soilDeep: '#8FB0D0',
    soilAccent: '#8FB0D0',
    props: 'pine_trees',
    ambientTint: 'rgba(207, 233, 255, 0.06)',
    dustTint: '#E9F4FF',
    surfaceGrip: 0.8,
    lowContrastOutline: true,
    cloudColor: 'rgba(255, 255, 255, 0.56)',
    hasStars: false,
  },
  {
    id: 'red_planet',
    name: 'Red Planet',
    skyTop: '#2B0F2E',
    skyMid: '#8A2D3B',
    skyBottom: '#FF7A45',
    celestial: 'two_moons',
    celestialColor: '#FFD6B0',
    farHills: '#5A1F2B',
    midHills: '#7A2E34',
    nearHills: '#A04339',
    groundLine: '#FF9F5A',
    groundLip: '#FFD2A6',
    soilTop: '#4A1F1A',
    soilDeep: '#2A0F0C',
    soilAccent: '#FF6B2B',
    props: 'lava_cracks',
    ambientTint: 'rgba(255, 100, 60, 0.06)',
    dustTint: '#D97757',
    surfaceGrip: 0.95,
    lowContrastOutline: false,
    cloudColor: 'rgba(255, 150, 110, 0.16)',
    hasStars: true,
  },
  {
    id: 'autumn_dawn',
    name: 'Autumn Forest Dawn',
    skyTop: '#FFD9A8',
    skyMid: '#FFE6C2',
    skyBottom: '#FFF1D6',
    celestial: 'mist',
    celestialColor: '#FFF7E0',
    farHills: '#6D8C6A',
    midHills: '#4F7D5B',
    nearHills: '#335F45',
    groundLine: '#C7E34B',
    groundLip: '#E9F799',
    soilTop: '#4A3426',
    soilDeep: '#2E1F16',
    soilAccent: '#E8872F',
    props: 'leaf_litter',
    ambientTint: 'rgba(255, 217, 168, 0.06)',
    dustTint: '#B9875B',
    surfaceGrip: 1.0,
    lowContrastOutline: true,
    cloudColor: 'rgba(255, 248, 232, 0.5)',
    hasStars: false,
  },
];

export const THEME_DEF_MAP: Record<string, StageThemeDef> = Object.fromEntries(
  THEME_DEFS.map((t) => [t.id, t]),
);

export function getThemeDef(id?: string): StageThemeDef {
  return (id && THEME_DEF_MAP[id]) || THEME_DEFS[0];
}
