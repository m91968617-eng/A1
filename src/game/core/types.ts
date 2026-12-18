/**
 * Core headless types for Neon Ascent.
 * Zero DOM / React dependencies so physics & systems run natively in node:test.
 */

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover' | 'garage';
export type BiomeId =
  | 'green_valley'
  | 'burning_desert'
  | 'frozen_frontier'
  | 'volcanic_ridge'
  | 'lunar_surface'
  | 'neon_megacity';
export type WeatherId = 'clear' | 'rain' | 'snow' | 'wind' | 'dust' | 'ash';
export type GameModeId =
  | 'endless'
  | 'career'
  | 'distance'
  | 'time_trial'
  | 'stunt'
  | 'vehicle_mission';
export type UpgradeTrack = 'engine' | 'suspension' | 'tires' | 'fuel';
export type WheelStyleId = 'sport' | 'turbine' | 'beadlock' | 'cyber';
export type PaintFinishId = 'factory' | 'solar_gold' | 'crimson' | 'emerald' | 'violet' | 'arctic';
export type GameOverReason = 'fuel' | 'flipped' | 'impact' | 'damage' | 'completed' | 'timeout' | null;

export interface Vec2 {
  x: number;
  y: number;
}

export interface WheelSpec {
  id: string;
  role: 'rear' | 'mid' | 'front';
  mountX: number;       // local chassis X relative to CoM (m)
  mountY: number;       // local chassis Y relative to CoM (m)
  radius: number;       // m
  mass: number;         // kg (unsprung wheel mass)
  driven: boolean;
  restLength: number;   // L0 (m)
  maxTravel: number;    // max compression travel (m)
  stiffness: number;    // ks (N/m)
  dampingRatio: number; // zeta (dimensionless)
  rollingResistance: number; // Crr coefficient
}

export interface HullCircle {
  name: 'nose' | 'belly' | 'tail' | 'roof' | 'head';
  localX: number;
  localY: number;
  radius: number;
}

export interface AbilitySpec {
  id:
    | 'arc_pulse'
    | 'regen_brake'
    | 'diff_lock'
    | 'glide_thrusters'
    | 'active_aero'
    | 'seismic_brace'
    | 'cryo_studs'
    | 'plasma_thruster'
    | 'articulation_stance'
    | 'afterburn_recovery';
  name: string;
  description: string;
  durationSec: number;
  cooldownSec: number;
}

export type VehicleBodyStyle =
  | 'buggy'
  | 'ev_truck'
  | 'six_wheeler'
  | 'aero_coupe'
  | 'hyper'
  | 'mammoth'
  | 'snow_cat'
  | 'rocket'
  | 'arachnid'
  | 'phoenix';

export interface VehicleSpec {
  id: string;
  name: string;
  tagline: string;
  accentColor: string;
  bodyStyle: VehicleBodyStyle;
  unlockCost: number;
  baseUpgradeCost: number;
  mass: number;            // total mass (kg)
  width: number;           // visual/inertia bounding width (m)
  height: number;          // visual/inertia bounding height (m)
  comOffset: Vec2;         // offset from geometric center (m)
  peakTorque: number;      // N·m
  brakeTorque: number;     // N·m total service brake torque
  redlineRpm: number;
  idleRpm: number;
  gearRatio: number;
  drivetrainEff: number;   // 0..1
  torqueCurve: Array<[number, number]>; // [rpmRatio, torqueFactor]
  baseTraction: number;    // mu base
  iceGripBonus: number;    // additive fraction on low-friction ice surfaces
  dragArea: number;        // Cd * A (m^2)
  downforceArea: number;   // CL * A (m^2)
  airPitchAccel: number;   // rad/s^2 manual pitch authority
  fuelCapacity: number;    // L
  fuelBurnRate: number;    // L/s at full throttle
  maxHp: number;
  wheels: WheelSpec[];
  hull: HullCircle[];
  ability: AbilitySpec;
}

export interface EffectiveWheelSpec extends WheelSpec {
  dampingCoeff: number; // cd = 2 * zeta * sqrt(ks * m_eff)
}

export interface EffectiveVehicleSpec extends Omit<VehicleSpec, 'wheels'> {
  wheels: EffectiveWheelSpec[];
  inertia: number;       // Izz around CoM (kg·m^2)
  wheelInertia: number[];
  impactAbsorption: number; // multiplier reducing collision damage (<= 1)
  paintColor?: string;
  wheelStyle?: WheelStyleId;
  // Additive Chapter 2 optional fields (undefined on default Neon X1 baseline)
  chapter2Style?: string;
  bodyPaintHex?: string;
  bodyPaintDarkHex?: string;
  topSpeedMult?: number;
  throttleLeanMult?: number;
  boostPowerMult?: number;
  boostRechargeMult?: number;
  vehicleGravityScale?: number;
  ignoreArcticPenalty?: boolean;
  isHoverSkiff?: boolean;
  anchors?: { headlight: Vec2; taillight: Vec2; exhaust: Vec2; wheels: Vec2[] };
  lowContrastOutline?: boolean;
}

export interface WheelState {
  id: string;
  role: 'rear' | 'mid' | 'front';
  worldX: number;
  worldY: number;
  vx: number;
  vy: number;
  mountWorldX: number;
  mountWorldY: number;
  compression: number;      // x = L0 - L (m)
  extensionVel: number;     // m/s (positive when compressing)
  angle: number;            // visual spin angle (rad)
  omega: number;            // angular velocity (rad/s)
  grounded: boolean;
  contactX: number;
  contactY: number;
  normalX: number;
  normalY: number;
  slipRatio: number;
  normalForce: number;      // N
  tractionForce: number;    // N along terrain tangent
  surfaceFriction: number;  // local terrain friction multiplier
}

export interface VehiclePhysicsState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  omega: number;
  fuel: number;
  hp: number;
  engineRpm: number;
  throttle: number;          // smoothed -1..1
  brakeActive: boolean;
  groundedCount: number;
  wheels: WheelState[];
  airTime: number;
  airStartX: number;
  airRotationAccum: number;
  frontFlips: number;
  backFlips: number;
  wheelieTimer: number;
  flipLockTimer: number;
  lowFuelStopTimer: number;
  lastImpactSpeed: number;
  headImpactFatal: boolean;
  collisionCount: number;
  abilityActive: boolean;
  abilityTimer: number;
  abilityCooldown: number;
  abilityCharge: number;     // 0..1
  phoenixUsed: boolean;
  landingDampTimer: number;
  distance: number;
  maxDistance: number;
  isInverted: boolean;
  overSpeedClamped: boolean;
}

export interface InterpolatedRenderPose {
  x: number;
  y: number;
  angle: number;
  brakeActive?: boolean;
  throttle?: number;
  wheels: Array<{
    worldX: number;
    worldY: number;
    mountWorldX: number;
    mountWorldY: number;
    angle: number;
    compression: number;
    grounded: boolean;
    slipRatio: number;
    normalForce: number;
  }>;
}

export interface InputState {
  gas: boolean;
  brake: boolean;
  rotateLeft: boolean;  // pitch nose up (CCW / +omega)
  rotateRight: boolean; // pitch nose down (CW / -omega)
  ability: boolean;
}

export interface TerrainSample {
  x: number;
  y: number;
  nx: number;
  ny: number;
  slope: number;       // dy/dx
  frictionMod: number; // surface grip multiplier
  surfaceFlag?: number;// bitmask: 1=ramp, 2=gap_trough, 4=ice_patch, 8=steep
}

export interface TerrainObstacle {
  id: string;
  x: number;
  y: number;           // bottom rests on terrain y
  radius: number;
  kind: 'crate' | 'boulder' | 'barrier' | 'ice_block' | 'lava_rock' | 'debris_pod';
  mass: number;
  hp: number;
  broken: boolean;
  vx: number;
  vy: number;
  angle: number;
  omega: number;
}

export interface Collectible {
  id: string;
  x: number;
  y: number;
  kind: 'coin_5' | 'coin_25' | 'coin_100' | 'coin_500' | 'fuel' | 'repair';
  value: number;
  collected: boolean;
}

export interface TerrainChunk {
  index: number;
  startX: number;
  endX: number;
  points: Float32Array;       // interleaved [x0, y0, x1, y1, ...]
  frictions: Float32Array;    // per-segment friction multiplier
  flags: Uint8Array;          // per-segment surface bitmask (1=ramp, 2=gap_trough, 4=ice_patch, 8=steep)
  collectibles: Collectible[];
  obstacles: TerrainObstacle[];
}

export interface TerrainFeatureZone {
  startX: number;
  endX: number;
  kind: 'jump' | 'gap';
}

export interface WeatherState {
  active: WeatherId;
  intensity: number;     // 0..1
  windSpeed: number;     // m/s (negative = headwind, positive = tailwind)
  phaseProgress: number; // 0..1 through current weather cycle
}

export interface BiomeTerrainProfile {
  slopeBias: number;         // baseline uphill climb trend
  slopeDifficultyAdd: number;// extra climb trend at max difficulty
  maxSafeSlope: number;      // hard clamp on |dy/dx| for guaranteed solvability
  duneSkew: number;          // >0 shapes asymmetric desert dunes
  craterDepth: number;       // >0 carves smooth lunar craters
  skywayFlatness: number;    // >0 creates engineered plateau/ramp segments
  jumpInterval: number;      // meters between smooth jump/gap features
  jumpHeight: number;        // launch crest amplitude (m)
  gapChance: number;         // 0..1 probability a feature becomes a canyon/gap catch-basin
  gapMaxWidth: number;       // strictly capped safe jump span (m)
  obstacleDensity: number;   // average obstacles per chunk (scaled by difficulty)
}

export interface BiomeSpec {
  id: BiomeId;
  name: string;
  description: string;
  unlockCost: number;
  gravityScale: number;
  atmosphereDensity: number; // 0..1.2 (affects wind force & weather aero drag)
  surfaceFriction: number;
  baseHillAmp: number;
  maxHillAmp: number;
  hillFreq: number;
  cragRoughness: number;
  isIcy: boolean;
  weatherPool: WeatherId[];
  weatherStrength: number;   // 0..1
  weatherTag: string;        // compact Garage display label
  terrainProfile: BiomeTerrainProfile;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  horizonGlow: string;
  farMountain: string;
  midMountain: string;
  nearMountain: string;
  terrainTop: string;
  terrainLip: string;
  terrainBody: string;
  terrainDeep: string;
  terrainAccent: string;
  ambientParticle: string;
  hasStars: boolean;
  hasClouds: boolean;
}

export interface StuntEvent {
  id: number;
  label: string;
  bonusCredits: number;
  multiplier: number;
  timestamp: number;
}

export interface MissionDef {
  id: string;
  title: string;
  kind: 'distance' | 'flips' | 'credits' | 'airtime' | 'obstacles' | 'wheelie';
  target: number;
  reward: number;
  biomeId?: BiomeId;
  vehicleId?: string;
}

export interface VehicleCustomization {
  paintId: PaintFinishId;
  wheelStyleId: WheelStyleId;
}

export interface VehicleUpgrades {
  engine: number;     // 1..5
  suspension: number; // 1..5
  tires: number;      // 1..5
  fuel: number;       // 1..5
}

export interface GameSettings {
  muted: boolean;
  engineAudio: boolean;
  masterVolume: number; // 0..1
  sfxVolume: number;    // 0..1
  engineVolume: number; // 0..1
  screenShake: boolean;
  weatherVisuals: boolean;
}

export interface RunRewardBreakdown {
  coins: number;
  distanceBonus: number;
  airtimeBonus: number;
  flipStuntBonus: number;
  modeBonus: number;
  total: number;
}

export interface SaveDataV1 {
  version: number;
  credits: number;
  selectedVehicleId: string;
  selectedBiomeId: BiomeId;
  selectedModeId: GameModeId;
  unlockedVehicles: string[];
  unlockedBiomes: BiomeId[];
  unlockedPaints: PaintFinishId[];
  unlockedWheels: WheelStyleId[];
  vehicleCustomizations: Record<string, VehicleCustomization>;
  upgrades: Record<string, VehicleUpgrades>;
  bestDistance: Record<string, number>; // `${biomeId}:${vehicleId}`
  bestTimeSec: Record<string, number>;  // `${modeId}:${biomeId}`
  careerStage: number;                  // 0..6 completed stages
  completedChallenges: Record<string, boolean>;
  claimedRewardIds: Record<string, boolean>; // global anti-duplication ledger
  lifetimeStats: {
    runs: number;
    totalDistance: number;
    totalFlips: number;
    totalCreditsEarned: number;
    totalObstaclesSmashed: number;
    totalAirTime: number;
  };
  activeMissionIds: string[];
  missionProgress: Record<string, number>;
  missionClaimed: Record<string, boolean>;
  dailyDate: string;                    // local YYYY-MM-DD
  dailyProgress: Record<string, number>;
  dailyClaimed: Record<string, boolean>;
  settings: GameSettings;
  // Additive Chapter 2 optional save fields
  selectedThemeId?: string;
  chapter2VehicleId?: string;
  chapter2Paints?: Record<string, string>;
  chapter2Accents?: Record<string, string>;
}

export interface PhysicsStepEvents {
  impactStrength: number; // m/s closing speed for sparks/audio
  impactX: number;
  impactY: number;
  landedStrength: number; // m/s vertical drop on landing
  abilityTriggered: boolean;
  phoenixTriggered: boolean;
  obstacleHit: TerrainObstacle | null;
  skidIntensity: number;  // 0..1 max wheel slip while grounded
  gameOverReason: GameOverReason;
}

export interface HudSnapshot {
  phase: GamePhase;
  modeId: GameModeId;
  modeLabel: string;
  modeObjectiveText: string;
  modeProgressRatio: number;
  elapsedSec: number;
  timeRemainingSec: number | null;
  bestTimeSec: number | null;
  distance: number;
  bestDistance: number;
  speedKmh: number;
  fuelRatio: number;
  hpRatio: number;
  rpmRatio: number;
  runCredits: number;
  totalCredits: number;
  flips: number;
  airTimeSec: number;
  abilityCharge: number;
  abilityActive: boolean;
  abilityCooldown: number;
  abilityName: string;
  comboMultiplier: number;
  recentStunt: StuntEvent | null;
  lowFuelWarning: boolean;
  criticalDamageWarning: boolean;
  invertedWarning: boolean;
  gameOverReason: GameOverReason;
  modeVictory: boolean;
  isNewBest: boolean;
  vehicleId: string;
  biomeId: BiomeId;
  muted: boolean;
  frontCompressionRatio: number;
  rearCompressionRatio: number;
  groundedWheels: number;
  totalWheels: number;
  weatherId: WeatherId;
  weatherIntensity: number;
  windSpeed: number;
  rewardBreakdown: RunRewardBreakdown | null;
}
