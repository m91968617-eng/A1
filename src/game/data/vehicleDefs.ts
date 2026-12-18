/**
 * Chapter 2 Vehicle Roster & Data-Driven Physics Profiles (Cards 1A & 2).
 * All 27 vehicles are unlocked from launch (unlocked: true).
 * 'neon_x1' (the existing default car) has every multiplier = 1.00 so it plays identically.
 */

import { EffectiveVehicleSpec, HullCircle, Vec2, VehicleSpec, WheelSpec } from '../core/types';
import { getAccentDef, getPaintDef } from './paintDefs';
import { VEHICLES } from './vehicles';

export type VehicleCategory =
  | 'EVERYDAY'
  | 'OFF-ROAD'
  | 'TWO-WHEELS'
  | 'RACING'
  | 'UTILITY'
  | 'SPECIAL';

export const VEHICLE_CATEGORIES: Array<'ALL' | VehicleCategory> = [
  'ALL',
  'EVERYDAY',
  'OFF-ROAD',
  'TWO-WHEELS',
  'RACING',
  'UTILITY',
  'SPECIAL',
];

export type Chapter2BodyStyle =
  | 'existing_default'
  | 'hatchback'
  | 'family_wagon'
  | 'electric_car'
  | 'luxury_sedan'
  | 'pickup_4x4'
  | 'trophy_truck'
  | 'monster_truck'
  | 'rock_crawler'
  | 'motocross'
  | 'quad_bike'
  | 'chopper'
  | 'mini_bike'
  | 'snowmobile'
  | 'rally_car'
  | 'open_wheel'
  | 'dragster'
  | 'hot_rod'
  | 'farm_tractor'
  | 'camper_van'
  | 'tourist_bus'
  | 'fire_truck'
  | 'ambulance'
  | 'tank'
  | 'moon_rover'
  | 'rocket_racer'
  | 'hover_skiff';

export interface PhysicsProfile {
  drive: 'RWD' | 'FWD' | 'AWD';
  mass: number;
  power: number;
  topSpeed: number;
  frontWheelRadius: number;
  rearWheelRadius: number;
  wheelBase: number;
  suspensionStiffness: number;
  suspensionDamping: number;
  tyreGrip: number;
  brakePower: number;
  airControl: number;
  centerOfMassHeight: number;
  throttleLean: number;
  fuelCapacity: number;
  fuelBurn: number;
  hullStrength: number;
  boostPower: number;
  boostRecharge: number;
  gravityScale: number;
}

export interface VehicleAnchors {
  headlight: Vec2;
  taillight: Vec2;
  exhaust: Vec2;
  wheels: Vec2[];
}

export interface VehicleDef {
  id: string;
  name: string;
  category: VehicleCategory;
  description: string; // max 12 words
  unlocked: true;
  artStyle: Chapter2BodyStyle;
  baseBodyColor: string;
  profile: PhysicsProfile;
  anchors: VehicleAnchors;
  ignoreArcticPenalty?: boolean;
  isHoverSkiff?: boolean;
}

const DEFAULT_PROFILE: PhysicsProfile = {
  drive: 'AWD',
  mass: 1.0,
  power: 1.0,
  topSpeed: 1.0,
  frontWheelRadius: 1.0,
  rearWheelRadius: 1.0,
  wheelBase: 1.0,
  suspensionStiffness: 1.0,
  suspensionDamping: 1.0,
  tyreGrip: 1.0,
  brakePower: 1.0,
  airControl: 1.0,
  centerOfMassHeight: 1.0,
  throttleLean: 1.0,
  fuelCapacity: 1.0,
  fuelBurn: 1.0,
  hullStrength: 1.0,
  boostPower: 1.0,
  boostRecharge: 1.0,
  gravityScale: 1.0,
};

function makeProfile(
  overrides: Partial<PhysicsProfile> & { wr?: number },
): PhysicsProfile {
  const { wr, ...rest } = overrides;
  return {
    ...DEFAULT_PROFILE,
    frontWheelRadius: rest.frontWheelRadius ?? wr ?? 1.0,
    rearWheelRadius: rest.rearWheelRadius ?? wr ?? 1.0,
    ...rest,
  };
}

function makeAnchors(wb: number, bodyH = 0.2, wrFront = 1.0, wrRear = 1.0): VehicleAnchors {
  const half = 1.55 * wb;
  const wx = 1.12 * wb;
  return {
    headlight: { x: half - 0.1, y: bodyH },
    taillight: { x: -half + 0.08, y: bodyH },
    exhaust: { x: -half - 0.02, y: -0.05 },
    wheels: [
      { x: -wx, y: -0.18 * (0.65 + 0.35 * wrRear) },
      { x: wx, y: -0.18 * (0.65 + 0.35 * wrFront) },
    ],
  };
}

const NEON_X1_BASE: VehicleSpec = VEHICLES[0];

/**
 * Complete 27-vehicle roster organized across 6 categories.
 * Starting multipliers follow Card 2D, lightly tuned for universal climbability.
 */
export const VEHICLE_DEFS: VehicleDef[] = [
  // ---------------------------------------------------------------------------
  // EVERYDAY (4)
  // ---------------------------------------------------------------------------
  {
    id: 'c2_hatchback',
    name: 'Pulse Hatch',
    category: 'EVERYDAY',
    description: 'Nimble city compact tuned for easy hills and great mileage.',
    unlocked: true,
    artStyle: 'hatchback',
    baseBodyColor: '#1a2742',
    profile: makeProfile({ drive: 'RWD', mass: 0.85, power: 0.9, wr: 0.85, suspensionStiffness: 1.1, fuelBurn: 0.85 }),
    anchors: makeAnchors(0.95, 0.22, 0.85, 0.85),
  },
  {
    id: 'c2_family_wagon',
    name: 'Crest Wagon',
    category: 'EVERYDAY',
    description: 'Roomy long-wheelbase estate with steady balance and bigger tank.',
    unlocked: true,
    artStyle: 'family_wagon',
    baseBodyColor: '#1e2c44',
    profile: makeProfile({ drive: 'RWD', mass: 1.1, power: 1.0, wheelBase: 1.2, centerOfMassHeight: 0.9, fuelCapacity: 1.2 }),
    anchors: makeAnchors(1.2, 0.22),
  },
  {
    id: 'c2_electric_car',
    name: 'Voltline EV',
    category: 'EVERYDAY',
    description: 'Quiet all-wheel commuter with crisp torque and low energy drain.',
    unlocked: true,
    artStyle: 'electric_car',
    baseBodyColor: '#16243d',
    profile: makeProfile({ drive: 'AWD', power: 1.1, wr: 0.9, fuelCapacity: 0.8, fuelBurn: 0.7, throttleLean: 0.8 }),
    anchors: makeAnchors(1.0, 0.19, 0.9, 0.9),
  },
  {
    id: 'c2_luxury_sedan',
    name: 'Sovereign S',
    category: 'EVERYDAY',
    description: 'Plush long cruiser absorbing rough landings with effortless composure.',
    unlocked: true,
    artStyle: 'luxury_sedan',
    baseBodyColor: '#1b2236',
    profile: makeProfile({ drive: 'RWD', mass: 1.2, power: 1.05, wheelBase: 1.25, suspensionStiffness: 0.8, suspensionDamping: 1.2, hullStrength: 1.1 }),
    anchors: makeAnchors(1.25, 0.2),
  },

  // ---------------------------------------------------------------------------
  // OFF-ROAD (5) — Neon X1 is the untouched existing default vehicle!
  // ---------------------------------------------------------------------------
  {
    id: 'neon_x1',
    name: NEON_X1_BASE.name,
    category: 'OFF-ROAD',
    description: 'Original electric buggy with balanced suspension and clean air control.',
    unlocked: true,
    artStyle: 'existing_default',
    baseBodyColor: '#0f1c33',
    profile: { ...DEFAULT_PROFILE },
    anchors: {
      headlight: { x: NEON_X1_BASE.width * 0.5 - 0.08, y: 0.21 },
      taillight: { x: -NEON_X1_BASE.width * 0.5 + 0.06, y: 0.21 },
      exhaust: { x: -NEON_X1_BASE.width * 0.48, y: 0.16 },
      wheels: NEON_X1_BASE.wheels.map((w) => ({ x: w.mountX, y: w.mountY })),
    },
  },
  {
    id: 'c2_pickup_4x4',
    name: 'RidgeRunner 4x4',
    category: 'OFF-ROAD',
    description: 'Rugged utility pickup built to shrug off steep rock grades.',
    unlocked: true,
    artStyle: 'pickup_4x4',
    baseBodyColor: '#1c2a42',
    profile: makeProfile({ drive: 'AWD', mass: 1.3, power: 1.22, wr: 1.1, tyreGrip: 1.1, hullStrength: 1.2 }),
    anchors: makeAnchors(1.06, 0.28, 1.1, 1.1),
  },
  {
    id: 'c2_trophy_truck',
    name: 'Dune Fang',
    category: 'OFF-ROAD',
    description: 'Long-travel desert racer soaking massive jumps at high speed.',
    unlocked: true,
    artStyle: 'trophy_truck',
    baseBodyColor: '#1c283e',
    profile: makeProfile({ drive: 'RWD', power: 1.35, topSpeed: 1.25, wheelBase: 1.3, suspensionStiffness: 0.72, suspensionDamping: 1.3 }),
    anchors: makeAnchors(1.3, 0.24),
  },
  {
    id: 'c2_monster_truck',
    name: 'Goliath MT',
    category: 'OFF-ROAD',
    description: 'Towering monster rig with giant tyres and heavy hull armour.',
    unlocked: true,
    artStyle: 'monster_truck',
    baseBodyColor: '#172338',
    profile: makeProfile({ drive: 'AWD', mass: 1.8, power: 1.65, wr: 1.7, suspensionStiffness: 0.72, centerOfMassHeight: 1.15, airControl: 0.75, fuelBurn: 1.5, hullStrength: 1.3 }),
    anchors: makeAnchors(1.12, 0.42, 1.7, 1.7),
  },
  {
    id: 'c2_rock_crawler',
    name: 'Granite Claw',
    category: 'OFF-ROAD',
    description: 'High-grip slow climber engineered for sheer cliff faces.',
    unlocked: true,
    artStyle: 'rock_crawler',
    baseBodyColor: '#1b2636',
    profile: makeProfile({ drive: 'AWD', mass: 1.2, power: 1.05, topSpeed: 0.7, wr: 1.3, tyreGrip: 1.4, suspensionStiffness: 0.8, centerOfMassHeight: 0.85 }),
    anchors: makeAnchors(1.0, 0.22, 1.3, 1.3),
  },

  // ---------------------------------------------------------------------------
  // TWO-WHEELS (5)
  // ---------------------------------------------------------------------------
  {
    id: 'c2_motocross',
    name: 'Vector MX',
    category: 'TWO-WHEELS',
    description: 'Featherweight dirt bike rewarding agile flips and gentle landings.',
    unlocked: true,
    artStyle: 'motocross',
    baseBodyColor: '#16243b',
    profile: makeProfile({ drive: 'RWD', mass: 0.45, power: 0.8, wheelBase: 0.8, airControl: 1.5, centerOfMassHeight: 1.08, fuelCapacity: 0.7, hullStrength: 0.6 }),
    anchors: makeAnchors(0.8, 0.26),
  },
  {
    id: 'c2_quad_bike',
    name: 'Strider Quad',
    category: 'TWO-WHEELS',
    description: 'Four-wheel trail ATV offering lively flicks with extra grip.',
    unlocked: true,
    artStyle: 'quad_bike',
    baseBodyColor: '#182740',
    profile: makeProfile({ drive: 'AWD', mass: 0.7, power: 0.92, tyreGrip: 1.15, hullStrength: 0.9 }),
    anchors: makeAnchors(0.88, 0.2),
  },
  {
    id: 'c2_chopper',
    name: 'Neon Cruiser',
    category: 'TWO-WHEELS',
    description: 'Stretched custom cruiser riding low with relaxed mid-air roll.',
    unlocked: true,
    artStyle: 'chopper',
    baseBodyColor: '#171d2e',
    profile: makeProfile({ drive: 'RWD', mass: 0.8, power: 0.95, wheelBase: 1.3, airControl: 0.6, centerOfMassHeight: 0.9 }),
    anchors: makeAnchors(1.3, 0.2),
  },
  {
    id: 'c2_mini_bike',
    name: 'Pocket Spark',
    category: 'TWO-WHEELS',
    description: 'Tiny zippy pit bike sipping fuel with featherlight handling.',
    unlocked: true,
    artStyle: 'mini_bike',
    baseBodyColor: '#1c2b48',
    profile: makeProfile({ drive: 'RWD', mass: 0.3, power: 0.65, wr: 0.6, wheelBase: 0.72, fuelCapacity: 0.6, fuelBurn: 0.5, hullStrength: 0.5 }),
    anchors: makeAnchors(0.72, 0.14, 0.6, 0.6),
  },
  {
    id: 'c2_snowmobile',
    name: 'Glacier Sled',
    category: 'TWO-WHEELS',
    description: 'Tracked arctic sled ignoring snow and ice grip penalties.',
    unlocked: true,
    artStyle: 'snowmobile',
    baseBodyColor: '#152840',
    profile: makeProfile({ drive: 'AWD', mass: 0.9, power: 1.08, wheelBase: 1.1, tyreGrip: 1.1 }),
    anchors: makeAnchors(1.1, 0.24),
    ignoreArcticPenalty: true,
  },

  // ---------------------------------------------------------------------------
  // RACING (4)
  // ---------------------------------------------------------------------------
  {
    id: 'c2_rally_car',
    name: 'Apex Rally',
    category: 'RACING',
    description: 'All-wheel stage missile gripping gravel, slopes, and blind crests.',
    unlocked: true,
    artStyle: 'rally_car',
    baseBodyColor: '#16233d',
    profile: makeProfile({ drive: 'AWD', power: 1.25, tyreGrip: 1.15, suspensionStiffness: 0.9 }),
    anchors: makeAnchors(1.02, 0.18),
  },
  {
    id: 'c2_open_wheel',
    name: 'Formula Zero',
    category: 'RACING',
    description: 'Low-slung track dart with blistering speed and firm shocks.',
    unlocked: true,
    artStyle: 'open_wheel',
    baseBodyColor: '#141e33',
    profile: makeProfile({ drive: 'RWD', power: 1.4, topSpeed: 1.35, centerOfMassHeight: 0.7, suspensionStiffness: 1.4, airControl: 0.7, fuelCapacity: 0.8, fuelBurn: 1.4, hullStrength: 0.7 }),
    anchors: makeAnchors(1.1, 0.12),
  },
  {
    id: 'c2_dragster',
    name: 'Strip Comet',
    category: 'RACING',
    description: 'Long nose-lifting drag machine with huge rear slick tyres.',
    unlocked: true,
    artStyle: 'dragster',
    baseBodyColor: '#182034',
    profile: makeProfile({ drive: 'RWD', rearWheelRadius: 1.5, frontWheelRadius: 0.6, power: 1.8, wheelBase: 1.5, throttleLean: 1.4, fuelCapacity: 0.6, hullStrength: 0.7 }),
    anchors: makeAnchors(1.5, 0.16, 0.6, 1.5),
  },
  {
    id: 'c2_hot_rod',
    name: 'Chrome Ember',
    category: 'RACING',
    description: 'Muscle-bound street rod launching hard with playful wheelies.',
    unlocked: true,
    artStyle: 'hot_rod',
    baseBodyColor: '#1d1c2e',
    profile: makeProfile({ drive: 'RWD', mass: 1.1, power: 1.3, rearWheelRadius: 1.3, throttleLean: 1.25 }),
    anchors: makeAnchors(1.06, 0.2, 1.0, 1.3),
  },

  // ---------------------------------------------------------------------------
  // UTILITY (5)
  // ---------------------------------------------------------------------------
  {
    id: 'c2_farm_tractor',
    name: 'Iron Plow',
    category: 'UTILITY',
    description: 'Steady giant-wheel tractor pulling confidently up brutal inclines.',
    unlocked: true,
    artStyle: 'farm_tractor',
    baseBodyColor: '#1b2e26',
    profile: makeProfile({ drive: 'RWD', rearWheelRadius: 1.6, frontWheelRadius: 0.8, mass: 1.5, power: 1.25, topSpeed: 0.7, tyreGrip: 1.3, fuelCapacity: 1.2, hullStrength: 1.2 }),
    anchors: makeAnchors(1.0, 0.3, 0.8, 1.6),
  },
  {
    id: 'c2_camper_van',
    name: 'Horizon Camper',
    category: 'UTILITY',
    description: 'Expedition home on wheels packing a generous long-range tank.',
    unlocked: true,
    artStyle: 'camper_van',
    baseBodyColor: '#202b40',
    profile: makeProfile({ drive: 'RWD', mass: 1.3, power: 1.15, centerOfMassHeight: 1.2, suspensionStiffness: 0.8, tyreGrip: 0.88, airControl: 0.6, fuelCapacity: 1.5 }),
    anchors: makeAnchors(1.12, 0.32),
  },
  {
    id: 'c2_tourist_bus',
    name: 'Skyline Coach',
    category: 'UTILITY',
    description: 'Massive panoramic bus built for endurance and steady climbs.',
    unlocked: true,
    artStyle: 'tourist_bus',
    baseBodyColor: '#1a2740',
    profile: makeProfile({ drive: 'AWD', mass: 2.0, power: 1.45, wheelBase: 1.8, centerOfMassHeight: 1.25, suspensionStiffness: 0.75, airControl: 0.3, fuelCapacity: 1.6, hullStrength: 1.4 }),
    anchors: makeAnchors(1.8, 0.36),
  },
  {
    id: 'c2_fire_truck',
    name: 'Blaze Unit 7',
    category: 'UTILITY',
    description: 'Armored rescue rig powering through impacts with heavy steel.',
    unlocked: true,
    artStyle: 'fire_truck',
    baseBodyColor: '#2a1a24',
    profile: makeProfile({ drive: 'AWD', mass: 1.8, power: 1.55, wr: 1.2, wheelBase: 1.5, airControl: 0.4, hullStrength: 1.5 }),
    anchors: makeAnchors(1.5, 0.34, 1.2, 1.2),
  },
  {
    id: 'c2_ambulance',
    name: 'Medline Rapid',
    category: 'UTILITY',
    description: 'Brisk response van pairing crisp torque with reinforced plating.',
    unlocked: true,
    artStyle: 'ambulance',
    baseBodyColor: '#212e45',
    profile: makeProfile({ drive: 'AWD', mass: 1.2, power: 1.22, wheelBase: 1.3, airControl: 0.6, hullStrength: 1.1 }),
    anchors: makeAnchors(1.3, 0.32),
  },

  // ---------------------------------------------------------------------------
  // SPECIAL (4)
  // ---------------------------------------------------------------------------
  {
    id: 'c2_tank',
    name: 'Bastion MK4',
    category: 'SPECIAL',
    description: 'Armored crawler ignoring rough debris with unstoppable low-end grip.',
    unlocked: true,
    artStyle: 'tank',
    baseBodyColor: '#1f2924',
    profile: makeProfile({ drive: 'AWD', mass: 2.2, power: 1.9, topSpeed: 0.6, wheelBase: 1.6, tyreGrip: 1.4, suspensionStiffness: 1.5, airControl: 0.2, fuelBurn: 1.8, hullStrength: 2.0 }),
    anchors: makeAnchors(1.6, 0.3),
  },
  {
    id: 'c2_moon_rover',
    name: 'Selene Rover',
    category: 'SPECIAL',
    description: 'Low-gravity exploration rig gliding gently over wide craters.',
    unlocked: true,
    artStyle: 'moon_rover',
    baseBodyColor: '#222e42',
    profile: makeProfile({ drive: 'AWD', power: 0.9, wr: 1.1, suspensionStiffness: 0.52, suspensionDamping: 0.62, airControl: 1.3, gravityScale: 0.7 }),
    anchors: makeAnchors(1.06, 0.22, 1.1, 1.1),
  },
  {
    id: 'c2_rocket_racer',
    name: 'Ignis Vector',
    category: 'SPECIAL',
    description: 'Extreme boost machine trading fuel economy for explosive surges.',
    unlocked: true,
    artStyle: 'rocket_racer',
    baseBodyColor: '#1f1930',
    profile: makeProfile({ drive: 'RWD', power: 1.15, boostPower: 2.5, boostRecharge: 0.6, centerOfMassHeight: 0.8, fuelCapacity: 0.7, fuelBurn: 1.3, hullStrength: 0.8 }),
    anchors: makeAnchors(1.08, 0.18),
  },
  {
    id: 'c2_hover_skiff',
    name: 'Aether Skiff',
    category: 'SPECIAL',
    description: 'Two-point hovercraft skimming terrain on low-friction air cushions.',
    unlocked: true,
    artStyle: 'hover_skiff',
    baseBodyColor: '#142640',
    profile: makeProfile({ drive: 'AWD', mass: 0.9, power: 1.15, tyreGrip: 0.55, suspensionStiffness: 0.68, suspensionDamping: 0.95, airControl: 1.15, boostPower: 1.25 }),
    anchors: makeAnchors(1.08, 0.18),
    isHoverSkiff: true,
  },
];

export const VEHICLE_DEF_MAP: Record<string, VehicleDef> = Object.fromEntries(
  VEHICLE_DEFS.map((v) => [v.id, v]),
);

export function getVehicleDefById(id?: string): VehicleDef {
  return (id && VEHICLE_DEF_MAP[id]) || VEHICLE_DEFS.find((v) => v.id === 'neon_x1')!;
}

/**
 * Computes normalized 0..100 stat bars (Power, Grip, Stability, Range) directly from multipliers.
 */
export function getVehicleDefStats(def: VehicleDef): {
  power: number;
  grip: number;
  stability: number;
  range: number;
} {
  const p = def.profile;
  const clamp100 = (n: number) => Math.max(12, Math.min(100, Math.round(n)));
  return {
    power: clamp100((p.power / Math.pow(p.mass, 0.35)) * 56 * (0.88 + p.topSpeed * 0.12)),
    grip: clamp100(p.tyreGrip * 56 + (p.drive === 'AWD' ? 14 : 0) + (def.ignoreArcticPenalty ? 10 : 0)),
    stability: clamp100((p.wheelBase * 34 + (2 - p.centerOfMassHeight) * 26 + p.hullStrength * 14)),
    range: clamp100((p.fuelCapacity / Math.max(0.3, p.fuelBurn)) * 54),
  };
}

/**
 * Converts a Chapter 2 VehicleDef + paint/accent selections into an EffectiveVehicleSpec.
 * For 'neon_x1' with default paint='original' & accent='cyan', produces the EXACT baseline spec.
 */
export function buildChapter2EffectiveSpec(
  def: VehicleDef,
  paintId = 'original',
  accentId = 'cyan',
  lowContrastOutline = false,
): EffectiveVehicleSpec {
  const paint = getPaintDef(paintId);
  const accent = getAccentDef(accentId);
  const base = NEON_X1_BASE;
  const p = def.profile;
  const isDefaultCar = def.id === 'neon_x1';

  const mass = base.mass * p.mass;
  const width = base.width * (isDefaultCar ? 1 : Math.max(0.75, Math.min(1.85, p.wheelBase)));
  const height = base.height * (isDefaultCar ? 1 : 0.72 + 0.28 * p.centerOfMassHeight);
  const comOffsetY = base.comOffset.y * (2 - p.centerOfMassHeight);

  const wheels: EffectiveVehicleSpec['wheels'] = base.wheels.map((bw: WheelSpec, idx: number) => {
    const isRear = bw.role === 'rear';
    const wrMult = isRear ? p.rearWheelRadius : p.frontWheelRadius;
    const radius = bw.radius * wrMult;
    const mountX = bw.mountX * p.wheelBase;
    const mountY = bw.mountY * (0.65 + 0.35 * wrMult);
    const driven = p.drive === 'AWD' ? true : p.drive === 'RWD' ? isRear : !isRear;
    const wheelMass = bw.mass * (0.6 + 0.4 * p.mass) * wrMult;
    // Scale stiffness with mass so light bikes never bounce wildly & heavy tanks never bottom out
    const stiffness = bw.stiffness * (isDefaultCar ? 1 : p.mass * p.suspensionStiffness);
    const dampingRatio = Math.min(1.1, Math.max(0.35, bw.dampingRatio * p.suspensionDamping));
    const mEff = mass / base.wheels.length;
    const dampingCoeff = 2 * dampingRatio * Math.sqrt(Math.max(100, stiffness) * mEff);
    const restLength = bw.restLength * (isDefaultCar ? 1 : Math.max(0.75, 0.72 + 0.28 * wrMult));
    const maxTravel = bw.maxTravel * (isDefaultCar ? 1 : Math.max(0.75, 0.72 + 0.28 * wrMult));

    return {
      ...bw,
      id: idx === 0 ? 'rear' : 'front',
      mountX,
      mountY,
      radius,
      mass: wheelMass,
      driven,
      restLength,
      maxTravel,
      stiffness,
      dampingRatio,
      dampingCoeff,
    };
  });

  const hull: HullCircle[] = base.hull.map((h) => ({
    ...h,
    localX: h.localX * p.wheelBase,
    localY: h.localY * (isDefaultCar ? 1 : Math.max(0.72, 0.7 + 0.3 * p.centerOfMassHeight)),
    radius: h.radius * (isDefaultCar ? 1 : Math.min(1.4, 0.8 + 0.2 * p.mass)),
  }));

  // Rotational inertia scaled realistically with mass & wheelbase
  const inertia = (mass * (width * width + height * height)) / 12;
  const wheelInertia = wheels.map((w) => 0.5 * w.mass * w.radius * w.radius);

  const spec: EffectiveVehicleSpec = {
    ...base,
    id: def.id,
    name: def.name,
    tagline: def.description,
    accentColor: accent.hex,
    paintColor: paint.hex ?? undefined,
    bodyStyle: base.bodyStyle,
    mass,
    width,
    height,
    comOffset: { x: base.comOffset.x, y: comOffsetY },
    peakTorque: base.peakTorque * p.power,
    brakeTorque: base.brakeTorque * p.brakePower * (isDefaultCar ? 1 : Math.max(0.7, p.mass * 0.65 + 0.35)),
    baseTraction: base.baseTraction * p.tyreGrip,
    dragArea: base.dragArea * (isDefaultCar ? 1 : 0.75 + 0.25 * p.mass),
    airPitchAccel: base.airPitchAccel * p.airControl,
    fuelCapacity: base.fuelCapacity * p.fuelCapacity,
    fuelBurnRate: base.fuelBurnRate * p.fuelBurn,
    maxHp: base.maxHp * p.hullStrength,
    wheels,
    hull,
    inertia,
    wheelInertia,
    impactAbsorption: 1.0,
    wheelStyle: 'sport',
    // Additive Chapter 2 fields (omitted / 1.00 for exact default Neon X1 behavior!)
    ...(isDefaultCar
      ? {}
      : {
          chapter2Style: def.artStyle,
          bodyPaintHex: paint.hex ?? def.baseBodyColor,
          bodyPaintDarkHex: paint.darkShade ?? '#0c1526',
          topSpeedMult: p.topSpeed,
          throttleLeanMult: p.throttleLean,
          boostPowerMult: p.boostPower,
          boostRechargeMult: p.boostRecharge,
          vehicleGravityScale: p.gravityScale,
          ignoreArcticPenalty: def.ignoreArcticPenalty,
          isHoverSkiff: def.isHoverSkiff,
          anchors: def.anchors,
        }),
    ...(paint.hex && isDefaultCar ? { bodyPaintHex: paint.hex, bodyPaintDarkHex: paint.darkShade ?? '#0f1c33' } : {}),
    lowContrastOutline,
    ability: isDefaultCar
      ? base.ability
      : {
          ...base.ability,
          name: def.isHoverSkiff ? 'Thrust Surge' : def.artStyle === 'rocket_racer' ? 'Rocket Surge' : 'Boost',
          durationSec: base.ability.durationSec * (def.artStyle === 'rocket_racer' ? 1.15 : 1),
          cooldownSec: base.ability.cooldownSec / Math.max(0.2, p.boostRecharge),
        },
  };

  return spec;
}
