/**
 * Biome-specific parallax backdrops, surface dressings, obstacles,
 * and zero-allocation pooled weather renderer optimized for mobile browsers.
 */

import { FLAG_GAP, FLAG_RAMP } from '../core/terrain';
import {
  BiomeSpec,
  TerrainChunk,
  TerrainObstacle,
  WeatherState,
} from '../core/types';

interface WeatherParticle {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  speed: number;
  size: number;
  phase: number;
}

const MAX_WEATHER_PARTICLES = 90;

export class WeatherRenderer {
  private pool: WeatherParticle[] = [];

  constructor() {
    // Deterministic pre-allocated particle pool (zero GC during play)
    for (let i = 0; i < MAX_WEATHER_PARTICLES; i++) {
      this.pool.push({
        x: ((i * 73.13) % 97) / 97,
        y: ((i * 41.79) % 89) / 89,
        speed: 0.65 + ((i * 19.3) % 100) / 100,
        size: 0.7 + ((i * 31.7) % 100) / 100,
        phase: (i * 1.91) % (Math.PI * 2),
      });
    }
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    weather: WeatherState,
    biome: BiomeSpec,
    w: number,
    h: number,
    dt: number,
    timeSec: number,
  ): void {
    const intensity = weather.intensity;
    if (weather.active === 'clear' || intensity <= 0.04) return;

    // Reduce particle count gently on compact mobile screens for crisp 60 FPS
    const budget = w < 640 ? 48 : MAX_WEATHER_PARTICLES;
    const count = Math.max(8, Math.round(budget * Math.min(1, intensity * 1.05)));
    const windRatio = weather.windSpeed / 12;

    // Subtle atmospheric haze veil for dust storms, volcanic ash, rain, or blizzards
    if (weather.active === 'dust') {
      ctx.fillStyle = `rgba(217, 119, 6, ${(intensity * 0.22).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    } else if (weather.active === 'ash') {
      ctx.fillStyle = `rgba(28, 12, 10, ${(intensity * 0.24).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    } else if (weather.active === 'rain') {
      ctx.fillStyle = `rgba(15, 23, 42, ${(intensity * 0.14).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    } else if (weather.active === 'snow') {
      ctx.fillStyle = `rgba(226, 232, 240, ${(intensity * 0.09).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.save();
    if (weather.active === 'rain') {
      ctx.strokeStyle = biome.id === 'neon_megacity'
        ? `rgba(125, 211, 252, ${(0.28 + intensity * 0.34).toFixed(2)})`
        : `rgba(186, 230, 253, ${(0.26 + intensity * 0.32).toFixed(2)})`;
      ctx.lineWidth = 1.3;
      const slant = -0.22 + windRatio * 0.35;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const p = this.pool[i];
        p.y = (p.y + dt * (1.2 + p.speed * 0.7)) % 1;
        p.x = (((p.x + dt * slant * 0.9) % 1) + 1) % 1;
        const sx = p.x * w;
        const sy = p.y * h;
        const len = 12 + p.size * 14;
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + slant * len * 1.4, sy + len);
      }
      ctx.stroke();
    } else if (weather.active === 'snow') {
      ctx.fillStyle = `rgba(240, 249, 255, ${(0.45 + intensity * 0.42).toFixed(2)})`;
      for (let i = 0; i < count; i++) {
        const p = this.pool[i];
        p.y = (p.y + dt * (0.14 + p.speed * 0.14)) % 1;
        const drift = Math.sin(timeSec * 1.8 + p.phase) * 0.05 + windRatio * 0.18;
        p.x = (((p.x + dt * drift) % 1) + 1) % 1;
        const r = 1.4 + p.size * 2.2;
        ctx.fillRect(p.x * w, p.y * h, r, r);
      }
    } else if (weather.active === 'dust') {
      ctx.strokeStyle = `rgba(253, 210, 128, ${(0.22 + intensity * 0.35).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const p = this.pool[i];
        const dir = weather.windSpeed <= 0 ? -1 : 1;
        p.x = (((p.x + dt * dir * (0.55 + p.speed * 0.55)) % 1) + 1) % 1;
        p.y = (p.y + Math.sin(timeSec * 2 + p.phase) * dt * 0.04 + 1) % 1;
        const sx = p.x * w;
        const sy = p.y * h;
        const len = 18 + p.size * 34;
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + dir * len, sy + 2);
      }
      ctx.stroke();
    } else if (weather.active === 'ash') {
      for (let i = 0; i < count; i++) {
        const p = this.pool[i];
        p.y = (p.y + dt * (0.11 + p.speed * 0.12)) % 1;
        const drift = Math.sin(timeSec * 1.4 + p.phase) * 0.06 + windRatio * 0.15;
        p.x = (((p.x + dt * drift) % 1) + 1) % 1;
        const ember = i % 4 === 0;
        ctx.fillStyle = ember
          ? `rgba(251, 146, 60, ${(0.55 + intensity * 0.38).toFixed(2)})`
          : `rgba(120, 113, 108, ${(0.35 + intensity * 0.32).toFixed(2)})`;
        const s = ember ? 2.2 + p.size * 1.5 : 1.8 + p.size * 1.8;
        ctx.fillRect(p.x * w, p.y * h, s, s);
      }
    } else if (weather.active === 'wind') {
      const windCount = Math.max(8, Math.round(count * 0.5));
      const dir = weather.windSpeed <= 0 ? -1 : 1;
      ctx.strokeStyle = `rgba(226, 232, 240, ${(0.16 + intensity * 0.25).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < windCount; i++) {
        const p = this.pool[i];
        p.x = (((p.x + dt * dir * (0.7 + p.speed * 0.7)) % 1) + 1) % 1;
        const sx = p.x * w;
        const sy = p.y * h * 0.85;
        const len = 34 + p.size * 48;
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + dir * len, sy + Math.sin(timeSec * 3 + p.phase) * 3);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawBiomeBackdrop(
  ctx: CanvasRenderingContext2D,
  biome: BiomeSpec,
  w: number,
  h: number,
  camX: number,
  timeSec: number,
  stars: Array<{ x: number; y: number; r: number; a: number }>,
): void {
  // Stars for night / arctic / lunar / megacity biomes
  if (biome.hasStars) {
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      const sx = ((st.x * w - camX * 1.1) % w + w) % w;
      const sy = st.y * h;
      ctx.fillStyle = `rgba(226, 232, 240, ${st.a})`;
      ctx.fillRect(sx, sy, st.r, st.r);
    }
  }

  // Unique celestial features
  const orbX = w * 0.78;
  const orbY = h * 0.23;
  const orbR = Math.min(w, h) * 0.085;

  if (biome.id === 'lunar_surface') {
    // Large ringed Earth-like planet hanging over the lunar horizon
    ctx.save();
    ctx.translate(orbX, orbY);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = Math.max(3, orbR * 0.14);
    ctx.beginPath();
    ctx.ellipse(0, 0, orbR * 2.1, orbR * 0.42, -0.22, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, 0, orbR * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.arc(orbR * 0.28, -orbR * 0.1, orbR * 0.96, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(187, 247, 208, 0.32)';
    ctx.beginPath();
    ctx.arc(-orbR * 0.32, orbR * 0.24, orbR * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (biome.id === 'frozen_frontier') {
    // Shimmering arctic aurora ribbons
    ctx.save();
    for (let b = 0; b < 2; b++) {
      ctx.beginPath();
      const base = h * (0.16 + b * 0.11);
      ctx.moveTo(0, base);
      for (let x = 0; x <= w; x += 48) {
        const y = base + Math.sin(x * 0.008 + timeSec * 0.55 + b * 2.1) * 24 - Math.sin(x * 0.015 - camX * 0.01) * 12;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = b === 0 ? 'rgba(52, 211, 153, 0.24)' : 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 26;
      ctx.stroke();
    }
    ctx.restore();
    // Crisp moon
    ctx.fillStyle = 'rgba(224, 242, 254, 0.78)';
    ctx.beginPath();
    ctx.arc(orbX, orbY, orbR * 0.72, 0, Math.PI * 2);
    ctx.fill();
  } else if (biome.id === 'green_valley') {
    // Warm sunlit disk + drifting valley clouds
    ctx.fillStyle = 'rgba(254, 243, 199, 0.85)';
    ctx.beginPath();
    ctx.arc(orbX, orbY, orbR * 0.82, 0, Math.PI * 2);
    ctx.fill();
    if (biome.hasClouds) {
      ctx.fillStyle = 'rgba(241, 245, 249, 0.28)';
      for (let i = 0; i < 4; i++) {
        const cx = ((i * w * 0.31 - camX * 3.5 - timeSec * 8) % (w + 180) + (w + 180)) % (w + 180) - 90;
        const cy = h * (0.14 + (i % 2) * 0.11);
        ctx.beginPath();
        ctx.ellipse(cx, cy, 62 + (i % 3) * 18, 16, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 28, cy - 10, 38, 15, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (biome.id === 'burning_desert') {
    // Blazing low desert sun
    ctx.fillStyle = 'rgba(254, 240, 138, 0.75)';
    ctx.beginPath();
    ctx.arc(orbX, orbY + h * 0.08, orbR * 1.15, 0, Math.PI * 2);
    ctx.fill();
  } else if (biome.id === 'volcanic_ridge') {
    // Glowing caldera sun muffled by ash
    ctx.fillStyle = 'rgba(251, 146, 60, 0.58)';
    ctx.beginPath();
    ctx.arc(orbX, orbY + h * 0.12, orbR * 1.05, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Neon Megacity twilight moon with dual cyan/lime halo rings
    ctx.fillStyle = 'rgba(34, 211, 238, 0.2)';
    ctx.beginPath();
    ctx.arc(orbX, orbY, orbR * 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(orbX, orbY, orbR * 0.92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(163, 230, 53, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(orbX, orbY, orbR * 0.72, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Animated parallax cloud banks tailored to atmospheric biomes (mobile-friendly ellipses)
  if (biome.id !== 'lunar_surface') {
    const cloudColor =
      biome.id === 'burning_desert'
        ? 'rgba(253, 230, 138, 0.14)'
        : biome.id === 'frozen_frontier'
          ? 'rgba(224, 242, 254, 0.16)'
          : biome.id === 'volcanic_ridge'
            ? 'rgba(120, 53, 15, 0.22)'
            : biome.id === 'neon_megacity'
              ? 'rgba(56, 189, 248, 0.10)'
              : 'rgba(241, 245, 249, 0.22)';
    ctx.fillStyle = cloudColor;
    const cloudCount = w < 640 ? 3 : 5;
    for (let i = 0; i < cloudCount; i++) {
      const speed = 5 + (i % 3) * 3.2;
      const cx =
        (((i * w * 0.27 - camX * (1.8 + (i % 2) * 1.4) - timeSec * speed) % (w + 260)) + (w + 260)) %
          (w + 260) -
        130;
      const cy = h * (0.12 + (i % 3) * 0.085);
      const cw = 68 + (i % 3) * 26;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.36, cy - 8, cw * 0.6, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cw * 0.34, cy - 5, cw * 0.45, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Parallax layers tailored to each environment
  if (biome.id === 'neon_megacity') {
    drawCitySkyline(ctx, w, h, camX * 0.08, h * 0.62, 130, 58, biome.farMountain, '#22d3ee38', timeSec);
    drawCitySkyline(ctx, w, h, camX * 0.18, h * 0.72, 105, 44, biome.midMountain, '#e879f948', timeSec);
    drawCitySkyline(ctx, w, h, camX * 0.32, h * 0.80, 72, 34, biome.nearMountain, '#38bdf858', timeSec);
  } else if (biome.id === 'burning_desert') {
    drawMesaLayer(ctx, w, h, camX * 0.08, h * 0.58, 70, biome.farMountain);
    drawWaveLayer(ctx, w, h, camX * 0.18, h * 0.66, 48, 0.006, biome.midMountain);
    drawWaveLayer(ctx, w, h, camX * 0.30, h * 0.75, 34, 0.009, biome.nearMountain);
  } else if (biome.id === 'volcanic_ridge') {
    drawVolcanoLayer(ctx, w, h, camX * 0.08, h * 0.62, 120, biome.farMountain, timeSec);
    drawWaveLayer(ctx, w, h, camX * 0.19, h * 0.70, 54, 0.009, biome.midMountain);
    drawWaveLayer(ctx, w, h, camX * 0.31, h * 0.78, 38, 0.013, biome.nearMountain);
  } else if (biome.id === 'lunar_surface') {
    drawWaveLayer(ctx, w, h, camX * 0.06, h * 0.60, 46, 0.0045, biome.farMountain);
    drawWaveLayer(ctx, w, h, camX * 0.14, h * 0.69, 32, 0.007, biome.midMountain);
    drawWaveLayer(ctx, w, h, camX * 0.24, h * 0.77, 22, 0.010, biome.nearMountain);
  } else if (biome.id === 'frozen_frontier') {
    drawJaggedPeaks(ctx, w, h, camX * 0.08, h * 0.58, 96, 0.0055, biome.farMountain, '#bae6fd33');
    drawJaggedPeaks(ctx, w, h, camX * 0.18, h * 0.67, 68, 0.0085, biome.midMountain, '#e0f2fe26');
    drawWaveLayer(ctx, w, h, camX * 0.28, h * 0.76, 40, 0.011, biome.nearMountain);
  } else {
    // Green Valley: smooth forested rolling ridges
    drawWaveLayer(ctx, w, h, camX * 0.07, h * 0.56, 68, 0.005, biome.farMountain);
    drawWaveLayer(ctx, w, h, camX * 0.16, h * 0.65, 52, 0.0078, biome.midMountain);
    drawWaveLayer(ctx, w, h, camX * 0.26, h * 0.74, 36, 0.011, biome.nearMountain);
  }
}

function drawWaveLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  offset: number,
  baseY: number,
  amp: number,
  freq: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  const step = 32;
  for (let x = 0; x <= w + step; x += step) {
    const wx = x + offset * 40;
    const y = baseY - Math.abs(Math.sin(wx * freq) * amp) - Math.sin(wx * freq * 2.2 + 1.1) * (amp * 0.3);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

function drawJaggedPeaks(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  offset: number,
  baseY: number,
  amp: number,
  freq: number,
  color: string,
  snowTint: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  const step = 34;
  for (let x = 0; x <= w + step; x += step) {
    const wx = x + offset * 40;
    const peak = Math.pow(Math.abs(Math.sin(wx * freq)), 1.6) * amp;
    ctx.lineTo(x, baseY - peak);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = snowTint;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= w + step; x += step) {
    const wx = x + offset * 40;
    const peak = Math.pow(Math.abs(Math.sin(wx * freq)), 1.6) * amp;
    if (x === 0) ctx.moveTo(x, baseY - peak);
    else ctx.lineTo(x, baseY - peak);
  }
  ctx.stroke();
}

function drawMesaLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  offset: number,
  baseY: number,
  amp: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  const span = 220;
  const shift = (offset * 40) % span;
  for (let sx = -shift - span; sx <= w + span; sx += span) {
    ctx.lineTo(sx, baseY);
    ctx.lineTo(sx + span * 0.16, baseY - amp * 0.85);
    ctx.lineTo(sx + span * 0.56, baseY - amp * 0.85);
    ctx.lineTo(sx + span * 0.72, baseY - amp * 0.25);
    ctx.lineTo(sx + span, baseY);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

function drawVolcanoLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  offset: number,
  baseY: number,
  amp: number,
  color: string,
  timeSec: number,
): void {
  const span = 340;
  const shift = (offset * 40) % span;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let sx = -shift - span; sx <= w + span; sx += span) {
    const peakX = sx + span * 0.5;
    const peakY = baseY - amp;
    ctx.lineTo(sx + span * 0.1, baseY);
    ctx.lineTo(peakX - 24, peakY);
    ctx.lineTo(peakX + 24, peakY);
    ctx.lineTo(sx + span * 0.9, baseY);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Subtle magma glow at caldera vents
  for (let sx = -shift - span; sx <= w + span; sx += span) {
    const peakX = sx + span * 0.5;
    const peakY = baseY - amp;
    const pulse = 0.25 + 0.15 * Math.sin(timeSec * 2.2 + sx * 0.01);
    ctx.fillStyle = `rgba(249, 115, 22, ${pulse.toFixed(2)})`;
    ctx.fillRect(peakX - 18, peakY - 4, 36, 7);
  }
}

function drawCitySkyline(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  offset: number,
  baseY: number,
  maxH: number,
  bWidth: number,
  color: string,
  windowColor: string,
  timeSec: number,
): void {
  const scroll = offset * 40;
  const startIdx = Math.floor(scroll / bWidth) - 1;
  const endIdx = startIdx + Math.ceil(w / bWidth) + 3;

  for (let idx = startIdx; idx <= endIdx; idx++) {
    const sx = idx * bWidth - scroll;
    const hash = Math.abs(Math.sin(idx * 12.9898 + 4.1414) * 43758.5453) % 1;
    const bh = maxH * (0.32 + hash * 0.68);
    const bw = bWidth * 0.84;
    const topY = baseY - bh;

    ctx.fillStyle = color;
    ctx.fillRect(sx, topY, bw, h - topY);

    // Sparse glowing horizontal window strips (very fast on mobile vs individual rects)
    ctx.fillStyle = windowColor;
    const rows = Math.min(6, Math.floor(bh / 22));
    for (let r = 0; r < rows; r++) {
      if ((idx + r) % 2 === 0) continue;
      ctx.fillRect(sx + 6, topY + 12 + r * 20, bw - 12, 3);
    }

    // Occasional rooftop beacon light
    if (hash > 0.72) {
      const blink = Math.sin(timeSec * 3.5 + idx) > 0 ? '#f472b6' : '#22d3ee';
      ctx.fillStyle = blink;
      ctx.fillRect(sx + bw * 0.5 - 2, topY - 12, 4, 12);
    }
  }
}

/**
 * Draws biome-specific terrain surface details (gap hazard markers, megacity dashes, lava seams).
 */
export function drawTerrainSurfaceDetails(
  ctx: CanvasRenderingContext2D,
  biome: BiomeSpec,
  chunks: TerrainChunk[],
  toSX: (wx: number) => number,
  toSY: (wy: number) => number,
  ppm: number,
  minWX: number,
  maxWX: number,
): void {
  const isCity = biome.id === 'neon_megacity';
  const isVolcanic = biome.id === 'volcanic_ridge';

  for (let c = 0; c < chunks.length; c++) {
    const ch = chunks[c];
    const pts = ch.points;
    const flags = ch.flags;

    for (let i = 0; i < flags.length; i++) {
      const x0 = pts[i * 2];
      if (x0 < minWX - 2 || x0 > maxWX + 2) continue;
      const y0 = pts[i * 2 + 1];
      const x1 = pts[(i + 1) * 2];
      const y1 = pts[(i + 1) * 2 + 1];
      const fl = flags[i];

      // Highlight launch ramp edges & gap rims clearly for readability
      if ((fl & FLAG_RAMP) !== 0) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = Math.max(2.5, ppm * 0.08);
        ctx.beginPath();
        ctx.moveTo(toSX(x0), toSY(y0) + 1);
        ctx.lineTo(toSX(x1), toSY(y1) + 1);
        ctx.stroke();
      } else if ((fl & FLAG_GAP) !== 0) {
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.72)';
        ctx.lineWidth = Math.max(2, ppm * 0.06);
        ctx.beginPath();
        ctx.moveTo(toSX(x0), toSY(y0) + 3);
        ctx.lineTo(toSX(x1), toSY(y1) + 3);
        ctx.stroke();
      }

      // Megacity dashed road divider line
      if (isCity && i % 2 === 0) {
        ctx.strokeStyle = 'rgba(240, 171, 252, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(toSX(x0), toSY(y0) + ppm * 0.22);
        ctx.lineTo(toSX(x1), toSY(y1) + ppm * 0.22);
        ctx.stroke();
      }

      // Volcanic glowing magma vein seams beneath surface
      if (isVolcanic && i % 5 === 0) {
        ctx.strokeStyle = 'rgba(249, 115, 22, 0.58)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(toSX(x0), toSY(y0) + ppm * 0.35);
        ctx.lineTo(toSX(x1), toSY(y1) + ppm * 0.78);
        ctx.stroke();
      }

      // Subtle subsurface strata & biome edge silhouettes (grass tufts / desert stones / cyber pylons)
      if (i % 4 === 0 && (fl & FLAG_GAP) === 0) {
        const sx = toSX(x0);
        const sy = toSY(y0);
        if (biome.id === 'green_valley') {
          ctx.strokeStyle = '#a3e635';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - 3, sy - 7);
          ctx.moveTo(sx + 2, sy);
          ctx.lineTo(sx + 5, sy - 9);
          ctx.stroke();
        } else if (biome.id === 'neon_megacity' && i % 8 === 0) {
          ctx.fillStyle = 'rgba(34, 211, 238, 0.5)';
          ctx.fillRect(sx - 1.5, sy - ppm * 0.52, 3, ppm * 0.52);
          ctx.fillStyle = '#a3e635';
          ctx.fillRect(sx - 3, sy - ppm * 0.56, 6, 3);
        } else if (biome.id === 'burning_desert' || biome.id === 'lunar_surface') {
          ctx.fillStyle = biome.id === 'burning_desert' ? 'rgba(217, 119, 6, 0.45)' : 'rgba(148, 163, 184, 0.38)';
          ctx.fillRect(sx - 3, sy + ppm * 0.22, 6, 3);
        } else if (biome.id === 'frozen_frontier') {
          ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
          ctx.beginPath();
          ctx.moveTo(sx - 4, sy);
          ctx.lineTo(sx, sy - 8);
          ctx.lineTo(sx + 4, sy);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }
}

export function drawBiomeObstacle(
  ctx: CanvasRenderingContext2D,
  obs: TerrainObstacle,
  sx: number,
  sy: number,
  ppm: number,
): void {
  const r = obs.radius * ppm;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-obs.angle);
  if (obs.broken) {
    ctx.globalAlpha = 0.55;
  }

  if (obs.kind === 'crate') {
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.strokeRect(-r, -r, r * 2, r * 2);
    ctx.beginPath();
    ctx.moveTo(-r, -r);
    ctx.lineTo(r, r);
    ctx.moveTo(r, -r);
    ctx.lineTo(-r, r);
    ctx.stroke();
  } else if (obs.kind === 'barrier') {
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, r);
    ctx.lineTo(-r * 0.45, -r * 0.9);
    ctx.lineTo(r * 0.45, -r * 0.9);
    ctx.lineTo(r * 0.9, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (obs.kind === 'ice_block') {
    ctx.fillStyle = 'rgba(125, 211, 252, 0.75)';
    ctx.strokeStyle = '#f0f9ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, r * 0.9);
    ctx.lineTo(-r * 0.65, -r * 0.8);
    ctx.lineTo(r * 0.25, -r);
    ctx.lineTo(r * 0.9, -r * 0.2);
    ctx.lineTo(r * 0.8, r * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (obs.kind === 'lava_rock') {
    ctx.fillStyle = '#292524';
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-r, r * 0.35);
    ctx.lineTo(-r * 0.6, -r * 0.85);
    ctx.lineTo(r * 0.35, -r * 0.82);
    ctx.lineTo(r, r * 0.15);
    ctx.lineTo(r * 0.48, r * 0.9);
    ctx.lineTo(-r * 0.7, r * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glowing fissure
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.35, -r * 0.3);
    ctx.lineTo(r * 0.25, r * 0.25);
    ctx.stroke();
  } else if (obs.kind === 'debris_pod') {
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-r * 0.9, -r * 0.75, r * 1.8, r * 1.5, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-r * 0.55, -r * 0.16, r * 1.1, r * 0.32);
  } else {
    // Boulder
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, r * 0.25);
    ctx.lineTo(-r * 0.55, -r * 0.85);
    ctx.lineTo(r * 0.45, -r * 0.78);
    ctx.lineTo(r, r * 0.2);
    ctx.lineTo(r * 0.4, r * 0.85);
    ctx.lineTo(-r * 0.65, r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}
