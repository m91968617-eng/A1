/**
 * Deterministic procedural weather system for Neon Ascent.
 * Pure headless TypeScript — zero DOM dependencies so physics tests run natively.
 */

import { clamp, valueNoise1D } from './rng';
import { BiomeSpec, WeatherId, WeatherState } from './types';

export interface WeatherPhysicsModifiers {
  frictionMult: number;    // multiplies surface grip (e.g. 0.86 in heavy rain)
  dragMult: number;        // multiplies aerodynamic drag
  windForceX: number;      // horizontal force (N) applied directly to chassis (scaled by dragArea)
  windTorqueFactor: number;// mild airborne pitch nudge per unit wind force
}

export const WEATHER_LABELS: Record<WeatherId, string> = {
  clear: 'Clear',
  rain: 'Rain',
  snow: 'Snow',
  wind: 'Wind',
  dust: 'Dust Storm',
  ash: 'Volcanic Ash',
};

export function createNeutralWeatherState(): WeatherState {
  return {
    active: 'clear',
    intensity: 0,
    windSpeed: 0,
    phaseProgress: 0,
  };
}

/**
 * Evaluates deterministic weather at a given run time and distance for a biome.
 * Zero allocations — writes directly into `out`.
 */
export function evaluateWeather(
  biome: BiomeSpec,
  seed: number,
  distanceX: number,
  timeSec: number,
  out: WeatherState,
): void {
  const pool = biome.weatherPool;
  if (!pool || pool.length === 0) {
    out.active = 'clear';
    out.intensity = 0;
    out.windSpeed = 0;
    out.phaseProgress = 0;
    return;
  }

  // Combine distance progression with gentle time drift so weather shifts naturally during long runs
  const cycleLen = 220; // meters per weather cycle
  const cyclePos = Math.max(0, distanceX * 0.82 + timeSec * 3.8);
  const cycleIdx = Math.floor(cyclePos / cycleLen);
  const localT = (cyclePos - cycleIdx * cycleLen) / cycleLen;

  // Deterministic slot pick from biome's weighted weather pool
  const n = (valueNoise1D(cycleIdx * 1.73 + 0.5, seed + 503) + 1) * 0.5; // 0..1
  const chosen = pool[Math.min(pool.length - 1, Math.floor(n * pool.length))];

  // Smooth ramp up/down envelope within each cycle (never snaps abruptly)
  const fade = Math.sin(clamp(localT, 0, 1) * Math.PI);
  const baseStrength = 0.42 + 0.58 * clamp((valueNoise1D(cycleIdx * 2.41, seed + 811) + 1) * 0.5, 0, 1);
  const intensity = chosen === 'clear' ? 0 : clamp(fade * baseStrength * biome.weatherStrength, 0, 1);

  // Continuous wind gusts (negative = headwind, positive = tailwind)
  const gust = valueNoise1D(cyclePos * 0.045, seed + 977);
  const maxWind = biome.atmosphereDensity * (chosen === 'wind' ? 14 : chosen === 'dust' ? 11 : chosen === 'ash' ? 7 : 5.5);
  // Bias gently toward headwinds during wind/dust storms so players genuinely feel resistance
  const dirBias = chosen === 'wind' || chosen === 'dust' ? -0.35 : 0;
  const windSpeed = (gust + dirBias) * maxWind * Math.max(0.25, chosen === 'wind' ? intensity : intensity * 0.75 + 0.25);

  out.active = intensity > 0.06 ? chosen : 'clear';
  out.intensity = intensity;
  out.windSpeed = windSpeed;
  out.phaseProgress = localT;
}

/**
 * Computes physical driving modifiers for the active weather state.
 * Zero allocations — writes directly into `out`.
 */
export function computeWeatherPhysicsModifiers(
  weather: WeatherState,
  biome: BiomeSpec,
  vehicleDragArea: number,
  out: WeatherPhysicsModifiers,
): void {
  const k = clamp(weather.intensity, 0, 1);
  out.frictionMult = 1;
  out.dragMult = 1;
  out.windForceX = 0;
  out.windTorqueFactor = 0;

  if (k <= 0.01 && Math.abs(weather.windSpeed) <= 0.1) return;

  // Low-atmosphere biomes (Lunar Surface) experience negligible aero/weather drag
  const atmo = biome.atmosphereDensity;

  switch (weather.active) {
    case 'rain':
      out.frictionMult = biome.isIcy ? 1 - 0.06 * k : 1 - 0.15 * k;
      out.dragMult = 1 + 0.08 * k * atmo;
      break;
    case 'snow':
      out.frictionMult = 1 - 0.13 * k;
      out.dragMult = 1 + 0.12 * k * atmo;
      break;
    case 'dust':
      out.frictionMult = 1 - 0.09 * k;
      out.dragMult = 1 + 0.24 * k * atmo;
      break;
    case 'ash':
      out.frictionMult = 1 - 0.06 * k;
      out.dragMult = 1 + 0.18 * k * atmo;
      break;
    case 'wind':
      out.dragMult = 1 + 0.14 * k * atmo;
      break;
    default:
      break;
  }

  // Aerodynamic horizontal force proportional to windSpeed * |windSpeed| * dragArea * atmosphere
  const ws = weather.windSpeed;
  const rawForce = 0.5 * 1.225 * atmo * vehicleDragArea * ws * Math.abs(ws) * 2.2;
  // Cap wind push strictly so it never overwhelms starter vehicles climbing uphill
  out.windForceX = clamp(rawForce, -380, 320);
  out.windTorqueFactor = clamp(out.windForceX * 0.00055, -0.22, 0.22);
}
