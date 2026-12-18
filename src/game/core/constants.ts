/**
 * Physics & simulation constants for Neon Ascent.
 * SI units throughout: meters, kilograms, seconds, Newtons, radians.
 */

export const GAME_VERSION = '1.0.0';

export const FIXED_DT = 1 / 120;         // 120 Hz physics tick
export const MAX_FRAME_DT = 0.05;        // Clamp huge frame gaps (tab switches)
export const MAX_SUBSTEPS = 6;           // Spiral-of-death safeguard

export const GRAVITY = 9.81;             // m/s^2 standard Earth gravity
export const AIR_DENSITY = 1.225;        // kg/m^3

// Numerical safety clamps
export const MAX_LINEAR_SPEED_X = 58;    // m/s (~209 km/h)
export const MAX_LINEAR_SPEED_Y = 44;    // m/s
export const MAX_ANGULAR_SPEED = 9.5;    // rad/s
export const MAX_WHEEL_OMEGA = 135;      // rad/s
export const MAX_SUSPENSION_FORCE_MULT = 6.5; // max multiple of vehicle weight per wheel

// Terrain generation constants
export const CHUNK_WIDTH = 128;          // meters per chunk
export const SEGMENT_STEP = 1.6;         // meters per terrain polyline segment
export const SEGMENTS_PER_CHUNK = Math.round(CHUNK_WIDTH / SEGMENT_STEP);
export const START_FLAT_END_X = 24;      // flat launch pad length (m)

// Collision & damage thresholds
export const HULL_RESTITUTION = 0.14;
export const HULL_FRICTION = 0.42;
export const WHEEL_RADIUS_EPS = 0.002;
export const BUMP_STOP_RATIO = 0.80;     // progressive stop starts at 80% travel
export const BUMP_STOP_MULT = 4.2;       // extra stiffness factor above bump stop

export const HEAD_DAMAGE_SPEED = 4.8;    // m/s closing speed triggers damage
export const HEAD_FATAL_SPEED = 11.2;    // m/s closing speed triggers fatal impact
export const HULL_DAMAGE_SPEED = 6.8;    // m/s closing speed on body deals damage

// Flip & rollover detection
export const INVERTED_ANGLE_RAD = (110 * Math.PI) / 180; // 110 deg
export const FLIP_LOCK_DURATION = 0.90;  // s inverted while contacting/slow
export const LOW_FUEL_STOP_DURATION = 1.6; // s at rest after empty tank
export const FLIP_STUNT_THRESHOLD = Math.PI * 2 * 0.86; // forgiving 310 deg flip detection

// Upgrade caps (5 measurable upgrade levels per track)
export const MIN_UPGRADE_LEVEL = 1;
export const MAX_UPGRADE_LEVEL = 5;

// Persistence
export const SAVE_STORAGE_KEY = 'neon_ascent_save_v2';
export const LEGACY_SAVE_STORAGE_KEY = 'neon_ascent_save_v1';
export const SAVE_VERSION = 2;

// HUD update rate
export const HUD_EMIT_INTERVAL_MS = 80;  // ~12.5 Hz React snapshot updates

// Renderer defaults
export const DEFAULT_PPM = 46;           // pixels per meter baseline on desktop
export const MAX_PARTICLES = 180;        // fixed pool size (zero GC)
