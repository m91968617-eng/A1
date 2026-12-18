/**
 * Chapter 2 Paint & Accent color definitions (Card 1C).
 * Original default preserves Neon X1's exact factory colors untouched.
 */

export type Chapter2PaintId =
  | 'original'
  | 'racing_red'
  | 'lime'
  | 'sunset_orange'
  | 'gold'
  | 'hot_pink'
  | 'violet'
  | 'ocean_blue'
  | 'mint'
  | 'arctic_white'
  | 'graphite'
  | 'camo_green';

export type Chapter2AccentId =
  | 'cyan'
  | 'lime'
  | 'magenta'
  | 'amber'
  | 'white'
  | 'red';

export interface PaintDef {
  id: Chapter2PaintId;
  name: string;
  hex: string | null; // null = keep vehicle's exact original body panel color
  darkShade?: string;
}

export interface AccentDef {
  id: Chapter2AccentId;
  name: string;
  hex: string; // default 'cyan' = #22d3ee (matches Neon X1's exact default accent)
}

export const PAINT_DEFS: PaintDef[] = [
  { id: 'original', name: 'Original', hex: null },
  { id: 'racing_red', name: 'Racing Red', hex: '#E02020', darkShade: '#8F1111' },
  { id: 'lime', name: 'Lime', hex: '#8CE01A', darkShade: '#4F8708' },
  { id: 'sunset_orange', name: 'Sunset Orange', hex: '#FF8A1F', darkShade: '#A94F06' },
  { id: 'gold', name: 'Gold', hex: '#F7C502', darkShade: '#A17E00' },
  { id: 'hot_pink', name: 'Hot Pink', hex: '#FF3D9A', darkShade: '#A11859' },
  { id: 'violet', name: 'Violet', hex: '#8A4DFF', darkShade: '#4C1FA6' },
  { id: 'ocean_blue', name: 'Ocean Blue', hex: '#1E88FF', darkShade: '#0E4C9A' },
  { id: 'mint', name: 'Mint', hex: '#2EE6A6', darkShade: '#138A62' },
  { id: 'arctic_white', name: 'Arctic White', hex: '#F2F6FA', darkShade: '#B6C4D4' },
  { id: 'graphite', name: 'Graphite', hex: '#2B2F3A', darkShade: '#151820' },
  { id: 'camo_green', name: 'Camo Green', hex: '#4F6B3A', darkShade: '#2C3F1E' },
];

export const ACCENT_DEFS: AccentDef[] = [
  { id: 'cyan', name: 'Cyan', hex: '#22d3ee' },
  { id: 'lime', name: 'Lime', hex: '#a3e635' },
  { id: 'magenta', name: 'Magenta', hex: '#e879f9' },
  { id: 'amber', name: 'Amber', hex: '#f59e0b' },
  { id: 'white', name: 'White', hex: '#f8fafc' },
  { id: 'red', name: 'Red', hex: '#fb7185' },
];

export const PAINT_DEF_MAP: Record<string, PaintDef> = Object.fromEntries(
  PAINT_DEFS.map((p) => [p.id, p]),
);

export const ACCENT_DEF_MAP: Record<string, AccentDef> = Object.fromEntries(
  ACCENT_DEFS.map((a) => [a.id, a]),
);

export function getPaintDef(id?: string): PaintDef {
  return (id && PAINT_DEF_MAP[id]) || PAINT_DEFS[0];
}

export function getAccentDef(id?: string): AccentDef {
  return (id && ACCENT_DEF_MAP[id]) || ACCENT_DEFS[0];
}
