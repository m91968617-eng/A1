/**
 * Chapter 2 Stage Theme backdrop & surface-prop renderers (Card 1B).
 * Strictly visual swaps for the 5 non-default themes.
 * When theme.isDefault === true ('moonlit_night'), the renderer bypasses this module entirely
 * so the existing scene remains 100% untouched.
 */

import { TerrainChunk } from '../core/types';
import { StageThemeDef } from '../data/themeDefs';

function drawParallaxHills(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  camX: number,
  speed: number,
  baseYRatio: number,
  amp: number,
  freq: number,
  color: string,
  seed: number,
  sharp = false,
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  const step = 18;
  for (let x = 0; x <= w + step; x += step) {
    const wx = (x + camX * speed) * freq;
    let wave =
      Math.sin(wx + seed) * 0.58 +
      Math.sin(wx * 2.13 + seed * 1.7) * 0.28 +
      Math.sin(wx * 0.45 + seed * 0.9) * 0.14;
    if (sharp) wave = Math.abs(wave) * 1.4 - 0.5;
    const y = h * baseYRatio + wave * amp;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

export function drawThemeBackdrop(
  ctx: CanvasRenderingContext2D,
  theme: StageThemeDef,
  w: number,
  h: number,
  camX: number,
  timeSec: number,
  stars: Array<{ x: number; y: number; r: number; a: number }>,
): void {
  // Subtle stars for Red Planet
  if (theme.hasStars) {
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      ctx.fillStyle = `rgba(255, 232, 214, ${(s.a * 0.65).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Celestial element per theme
  const cx = w * 0.78;
  const cy = h * 0.22;
  if (theme.celestial === 'sun') {
    const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.min(w, h) * 0.22);
    glow.addColorStop(0, 'rgba(255, 243, 168, 0.95)');
    glow.addColorStop(0.35, 'rgba(255, 243, 168, 0.35)');
    glow.addColorStop(1, 'rgba(255, 243, 168, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(w, h) * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFF7C2';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(22, Math.min(w, h) * 0.055), 0, Math.PI * 2);
    ctx.fill();
  } else if (theme.celestial === 'low_sun') {
    const ly = h * 0.44;
    const glow = ctx.createRadialGradient(cx - w * 0.14, ly, 16, cx - w * 0.14, ly, Math.min(w, h) * 0.28);
    glow.addColorStop(0, 'rgba(255, 196, 107, 0.92)');
    glow.addColorStop(0.42, 'rgba(255, 126, 95, 0.36)');
    glow.addColorStop(1, 'rgba(255, 126, 95, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx - w * 0.14, ly, Math.min(w, h) * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FF9E3D';
    ctx.beginPath();
    ctx.arc(cx - w * 0.14, ly, Math.max(30, Math.min(w, h) * 0.08), 0, Math.PI * 2);
    ctx.fill();
  } else if (theme.celestial === 'aurora') {
    // Soft teal aurora ribbons swaying smoothly across arctic sky
    ctx.save();
    for (let band = 0; band < 2; band++) {
      ctx.beginPath();
      const base = h * (0.14 + band * 0.09);
      ctx.moveTo(0, base);
      for (let x = 0; x <= w; x += 28) {
        const y = base + Math.sin(x * 0.008 + timeSec * (0.35 + band * 0.15) + band) * 26;
        ctx.lineTo(x, y);
      }
      ctx.lineWidth = band === 0 ? 28 : 18;
      ctx.strokeStyle = band === 0 ? 'rgba(94, 234, 212, 0.24)' : 'rgba(56, 189, 248, 0.18)';
      ctx.stroke();
    }
    ctx.restore();
  } else if (theme.celestial === 'two_moons') {
    // Two small dusty moons
    ctx.fillStyle = '#FFD6B0';
    ctx.beginPath();
    ctx.arc(w * 0.72, h * 0.19, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E09F7D';
    ctx.beginPath();
    ctx.arc(w * 0.84, h * 0.28, 12, 0, Math.PI * 2);
    ctx.fill();
  } else if (theme.celestial === 'mist') {
    const mist = ctx.createLinearGradient(0, h * 0.25, 0, h * 0.72);
    mist.addColorStop(0, 'rgba(255, 247, 224, 0)');
    mist.addColorStop(0.6, 'rgba(255, 247, 224, 0.36)');
    mist.addColorStop(1, 'rgba(255, 247, 224, 0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, h * 0.25, w, h * 0.47);
  }

  // Soft drifting clouds
  ctx.fillStyle = theme.cloudColor;
  for (let i = 0; i < 4; i++) {
    const speed = 10 + i * 3;
    const rawX = (i * w * 0.31 - (camX * 2.4 + timeSec * speed)) % (w + 260);
    const cloudX = rawX < -180 ? rawX + w + 260 : rawX;
    const cloudY = h * (0.14 + (i % 3) * 0.085);
    ctx.beginPath();
    ctx.ellipse(cloudX, cloudY, 58 + i * 6, 17, 0, 0, Math.PI * 2);
    ctx.ellipse(cloudX + 28, cloudY - 10, 38, 14, 0, 0, Math.PI * 2);
    ctx.ellipse(cloudX - 24, cloudY - 6, 32, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3-layer parallax silhouettes
  const sharp = theme.id === 'arctic_snow' || theme.id === 'red_planet';
  drawParallaxHills(ctx, w, h, camX, 4.0, 0.56, 34, 0.0046, theme.farHills, 1.1, sharp);
  drawParallaxHills(ctx, w, h, camX, 8.2, 0.64, 28, 0.0064, theme.midHills, 2.7, sharp);
  drawParallaxHills(ctx, w, h, camX, 13.5, 0.72, 22, 0.0085, theme.nearHills, 4.2, false);

  // Subtle autumn orange foliage crowns peeking along near treeline
  if (theme.id === 'autumn_dawn') {
    const spacing = 64;
    const offset = ((camX * 13.5) % spacing + spacing) % spacing;
    for (let sx = -offset; sx <= w + spacing; sx += spacing) {
      const idx = Math.floor((sx + camX * 13.5) / spacing);
      if (Math.abs(idx) % 3 === 0) {
        ctx.fillStyle = '#E8872F';
        ctx.beginPath();
        ctx.arc(sx, h * 0.71, 14 + (Math.abs(idx) % 3) * 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export function drawThemeSurfaceProps(
  ctx: CanvasRenderingContext2D,
  theme: StageThemeDef,
  chunks: TerrainChunk[],
  toSX: (wx: number) => number,
  toSY: (wy: number) => number,
  ppm: number,
  minWX: number,
  maxWX: number,
): void {
  const propStep = 6; // sparse for solid 60 FPS on mid-range mobile
  for (let c = 0; c < chunks.length; c++) {
    const pts = chunks[c].points;
    for (let i = 0; i < pts.length; i += 2 * propStep) {
      const wx = pts[i];
      if (wx < minWX - 2 || wx > maxWX + 2) continue;
      const wy = pts[i + 1];
      const sx = toSX(wx);
      const sy = toSY(wy);
      const hash = Math.abs(Math.sin(wx * 12.9898) * 43758.5453) % 1;

      if (theme.props === 'grass_flowers') {
        // Grass tuft
        ctx.strokeStyle = '#3A9A58';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 4, sy - 8);
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 4, sy - 7);
        ctx.stroke();
        if (hash > 0.65) {
          ctx.fillStyle = hash > 0.82 ? '#FEF08A' : '#FFFFFF';
          ctx.beginPath();
          ctx.arc(sx + 3, sy - 8, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (theme.props === 'cactus_bush') {
        if (hash > 0.62) {
          // Simple flat-vector cactus
          ctx.fillStyle = '#3A7D44';
          ctx.beginPath();
          ctx.roundRect(sx - 3, sy - 24, 6, 24, 3);
          ctx.roundRect(sx - 10, sy - 16, 7, 4, 2);
          ctx.roundRect(sx - 10, sy - 21, 4, 9, 2);
          ctx.roundRect(sx + 3, sy - 13, 7, 4, 2);
          ctx.roundRect(sx + 6, sy - 19, 4, 8, 2);
          ctx.fill();
        } else if (hash < 0.25) {
          // Subtle soil ripple lines
          ctx.strokeStyle = 'rgba(255,210,127,0.28)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(sx - 12, sy + 18);
          ctx.lineTo(sx + 12, sy + 18);
          ctx.stroke();
        }
      } else if (theme.props === 'pine_trees' && hash > 0.66) {
        // Distant-style pine silhouette perched lightly behind lip
        const th = Math.max(22, ppm * 0.82);
        ctx.fillStyle = '#4A6B8A';
        ctx.beginPath();
        ctx.moveTo(sx, sy - th);
        ctx.lineTo(sx - th * 0.34, sy - 4);
        ctx.lineTo(sx + th * 0.34, sy - 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#E9F4FF';
        ctx.beginPath();
        ctx.moveTo(sx, sy - th);
        ctx.lineTo(sx - th * 0.14, sy - th * 0.62);
        ctx.lineTo(sx + th * 0.14, sy - th * 0.62);
        ctx.closePath();
        ctx.fill();
      } else if (theme.props === 'lava_cracks' && hash > 0.58) {
        // Glowing lava cracks embedded in Martian soil
        ctx.strokeStyle = '#FF6B2B';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(sx - 8, sy + 10);
        ctx.lineTo(sx, sy + 20);
        ctx.lineTo(sx + 6, sy + 32);
        ctx.stroke();
      } else if (theme.props === 'leaf_litter' && hash > 0.48) {
        ctx.fillStyle = hash > 0.72 ? '#E8872F' : '#C2410C';
        ctx.beginPath();
        ctx.ellipse(sx, sy + 4, 4, 2, hash * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
