import { TerrainWorld } from '../core/terrain';
import {
  BiomeSpec,
  Collectible,
  EffectiveVehicleSpec,
  InterpolatedRenderPose,
  WeatherState,
} from '../core/types';
import {
  drawBiomeBackdrop,
  drawBiomeObstacle,
  drawTerrainSurfaceDetails,
  WeatherRenderer,
} from './environmentArt';
import { ParticlePool } from './particles';
import { StageThemeDef } from '../data/themeDefs';
import { drawThemeBackdrop, drawThemeSurfaceProps } from './themeArt';
import { drawDetailedVehicleRig } from './vehicleArt';

export { drawDetailedVehicleRig };

export class GameRenderer {
  private ctx: CanvasRenderingContext2D;
  private width = 1280;
  private height = 720;
  private ppm = 46;
  private stars: Array<{ x: number; y: number; r: number; a: number }> = [];
  private weatherRenderer = new WeatherRenderer();
  private cachedBiomeId = '';
  private cachedW = 0;
  private cachedH = 0;
  private skyGrad: CanvasGradient | null = null;
  private glowGrad: CanvasGradient | null = null;
  private terrGrad: CanvasGradient | null = null;
  private vigGrad: CanvasGradient | null = null;
  private markerSample = { x: 0, y: 0, nx: 0, ny: 1, slope: 0, frictionMod: 1 };

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas 2D context unavailable');
    this.ctx = context;

    // Static starfield coordinates (normalized 0..1)
    for (let i = 0; i < 64; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.58,
        r: 0.7 + Math.random() * 1.5,
        a: 0.25 + Math.random() * 0.55,
      });
    }
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    // Scale pixels-per-meter nicely for both desktop & compact mobile screens
    this.ppm = Math.max(30, Math.min(54, this.width / 26));
    this.cachedW = 0; // force gradient cache rebuild
  }

  private ensureGradients(biome: BiomeSpec, w: number, h: number, theme?: StageThemeDef | null): void {
    const cacheKey = theme && !theme.isDefault ? `theme:${theme.id}` : `biome:${biome.id}`;
    if (this.cachedBiomeId === cacheKey && this.cachedW === w && this.cachedH === h) return;
    this.cachedBiomeId = cacheKey;
    this.cachedW = w;
    this.cachedH = h;

    const sky = this.ctx.createLinearGradient(0, 0, 0, h);
    const useTheme = Boolean(theme && !theme.isDefault);
    sky.addColorStop(0, useTheme ? theme!.skyTop : biome.skyTop);
    sky.addColorStop(0.55, useTheme ? theme!.skyMid : biome.skyMid);
    sky.addColorStop(1, useTheme ? theme!.skyBottom : biome.skyBottom);
    this.skyGrad = sky;

    const orbX = w * 0.78;
    const orbY = h * 0.24;
    const glow = this.ctx.createRadialGradient(orbX, orbY, 12, orbX, orbY, Math.min(w, h) * 0.36);
    glow.addColorStop(0, useTheme ? theme!.celestialColor : biome.horizonGlow);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    this.glowGrad = glow;

    const terr = this.ctx.createLinearGradient(0, h * 0.4, 0, h);
    terr.addColorStop(0, useTheme ? theme!.soilTop : biome.terrainBody);
    terr.addColorStop(1, useTheme ? theme!.soilDeep : biome.terrainDeep);
    this.terrGrad = terr;

    const vig = this.ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.36, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(2, 6, 23, 0)');
    vig.addColorStop(1, 'rgba(2, 6, 23, 0.36)');
    this.vigGrad = vig;
  }

  public render(
    biome: BiomeSpec,
    terrain: TerrainWorld,
    spec: EffectiveVehicleSpec,
    pose: InterpolatedRenderPose,
    particles: ParticlePool,
    camX: number,
    camY: number,
    shakeX: number,
    shakeY: number,
    abilityActive: boolean,
    timeSec: number,
    isTitle: boolean,
    weather?: WeatherState | null,
    dt = 0.016,
    theme?: StageThemeDef | null,
  ): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const ppm = this.ppm;
    const useTheme = Boolean(theme && !theme.isDefault);

    this.ensureGradients(biome, w, h, theme);

    const anchorX = isTitle ? w * 0.62 : w * 0.34;
    const anchorY = isTitle ? h * 0.66 : h * 0.58;

    const toSX = (wx: number) => (wx - camX) * ppm + anchorX + shakeX;
    const toSY = (wy: number) => anchorY - (wy - camY) * ppm + shakeY;

    // 1. Sky gradient (cached)
    ctx.fillStyle = this.skyGrad ?? (useTheme ? theme!.skyTop : biome.skyTop);
    ctx.fillRect(0, 0, w, h);

    // 2. Horizon sun/planet glow (cached)
    ctx.fillStyle = this.glowGrad ?? biome.horizonGlow;
    ctx.fillRect(0, 0, w, h);

    // 3. Unique biome celestial objects, clouds, aurora & multi-layer parallax backdrops
    if (useTheme) {
      drawThemeBackdrop(ctx, theme!, w, h, camX, timeSec, this.stars);
    } else {
      drawBiomeBackdrop(ctx, biome, w, h, camX, timeSec, this.stars);
    }

    // 4. Visible terrain chunks
    const minWX = camX - anchorX / ppm - 4;
    const maxWX = camX + (w - anchorX) / ppm + 4;
    const chunks = terrain.getChunksInRange(minWX, maxWX);

    // Terrain fill polygon
    ctx.beginPath();
    let started = false;
    let firstSX = 0;
    let lastSX = 0;
    for (let c = 0; c < chunks.length; c++) {
      const pts = chunks[c].points;
      for (let i = 0; i < pts.length; i += 2) {
        const sx = toSX(pts[i]);
        const sy = toSY(pts[i + 1]);
        if (!started) {
          ctx.moveTo(sx, sy);
          firstSX = sx;
          started = true;
        } else {
          ctx.lineTo(sx, sy);
        }
        lastSX = sx;
      }
    }
    if (started) {
      ctx.lineTo(lastSX, h + 20);
      ctx.lineTo(firstSX, h + 20);
      ctx.closePath();

      ctx.fillStyle = this.terrGrad ?? biome.terrainBody;
      ctx.fill();

      // Glowing ridge top stroke
      ctx.beginPath();
      started = false;
      for (let c = 0; c < chunks.length; c++) {
        const pts = chunks[c].points;
        for (let i = 0; i < pts.length; i += 2) {
          const sx = toSX(pts[i]);
          const sy = toSY(pts[i + 1]);
          if (!started) {
            ctx.moveTo(sx, sy);
            started = true;
          } else {
            ctx.lineTo(sx, sy);
          }
        }
      }
      ctx.strokeStyle = useTheme ? theme!.groundLine : biome.terrainTop;
      ctx.lineWidth = Math.max(3, ppm * 0.12);
      ctx.stroke();

      // Thin bright top lip highlight
      ctx.strokeStyle = useTheme ? theme!.groundLip : biome.terrainLip;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = Math.max(1.2, ppm * 0.036);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Biome-specific road/ramp/gap surface dressings
      if (useTheme) {
        drawThemeSurfaceProps(ctx, theme!, chunks, toSX, toSY, ppm, minWX, maxWX);
      } else {
        drawTerrainSurfaceDetails(ctx, biome, chunks, toSX, toSY, ppm, minWX, maxWX);
      }
    }

    // 5. Distance signpost markers every 50m (zero-allocation scratch sample)
    const firstMark = Math.max(50, Math.floor(minWX / 50) * 50);
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (let mx = firstMark; mx <= maxWX; mx += 50) {
      terrain.sample(mx, this.markerSample);
      const sx = toSX(mx);
      const sy = toSY(this.markerSample.y);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy - 42);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(`${mx}m`, sx, sy - 48);
    }

    // 6. Collectibles & biome-themed obstacles
    for (let c = 0; c < chunks.length; c++) {
      const chunk = chunks[c];
      for (let i = 0; i < chunk.collectibles.length; i++) {
        const col = chunk.collectibles[i];
        if (col.collected || col.x < minWX || col.x > maxWX) continue;
        this.drawCollectible(ctx, col, toSX(col.x), toSY(col.y), ppm, timeSec);
      }
      for (let i = 0; i < chunk.obstacles.length; i++) {
        const obs = chunk.obstacles[i];
        if (obs.x < minWX - 8 || obs.x > maxWX + 8) continue;
        drawBiomeObstacle(ctx, obs, toSX(obs.x), toSY(obs.y), ppm);
      }
    }

    // 7. Player vehicle rig with dynamic projected terrain shadow
    terrain.sample(pose.x, this.markerSample);
    drawDetailedVehicleRig(ctx, spec, pose, toSX, toSY, ppm, {
      abilityActive,
      timeSec,
      groundY: this.markerSample.y,
      groundSlope: this.markerSample.slope,
    });

    // 8. Pooled impact / tire / boost particles (smooth dust, streak sparks, soft glows)
    for (let i = 0; i < particles.items.length; i++) {
      const p = particles.items[i];
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      const sx = toSX(p.x);
      const sy = toSY(p.y);
      const pr = Math.max(1.5, p.size * ppm);

      if (p.kind === 'dust' || p.kind === 'smoke') {
        ctx.globalAlpha = alpha * (p.kind === 'smoke' ? 0.5 : 0.62);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(sx, sy, pr, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'glow') {
        ctx.globalAlpha = alpha * 0.42;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(sx, sy, pr * 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha * 0.95;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, pr * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Velocity-aligned spark streak
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, pr * 0.65);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - p.vx * ppm * 0.025, sy + p.vy * ppm * 0.025);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // 9. Pooled dynamic weather overlay + subtle theme ambient tint + vignette atmospheric framing
    if (weather) {
      this.weatherRenderer.draw(ctx, weather, biome, w, h, dt, timeSec);
    }

    if (useTheme && theme!.ambientTint) {
      ctx.fillStyle = theme!.ambientTint;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle dark navy atmospheric vignette (cached per resize)
    if (this.vigGrad) {
      ctx.fillStyle = this.vigGrad;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawCollectible(
    ctx: CanvasRenderingContext2D,
    col: Collectible,
    sx: number,
    sy: number,
    ppm: number,
    timeSec: number,
  ): void {
    const bob = Math.sin(timeSec * 3.8 + col.x * 0.6) * 4;
    const cy = sy + bob;

    if (col.kind === 'fuel') {
      const w = ppm * 0.56;
      const h = ppm * 0.68;
      // Soft lime-green pickup halo
      ctx.fillStyle = 'rgba(163, 230, 53, 0.24)';
      ctx.beginPath();
      ctx.arc(sx, cy, ppm * 0.54, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx - w * 0.5, cy - h * 0.5, w, h, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#a3e635';
      ctx.fillRect(sx - w * 0.34, cy - h * 0.42, w * 0.68, 4);

      ctx.fillStyle = '#fef2f2';
      ctx.font = `700 ${Math.max(10, Math.round(ppm * 0.28))}px "Outfit", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('F', sx, cy + 2);
      return;
    }

    if (col.kind === 'repair') {
      const r = ppm * 0.32;
      ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.beginPath();
      ctx.arc(sx, cy, r * 1.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#10b981';
      ctx.strokeStyle = '#d1fae5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - r * 0.45, cy - r * 0.14, r * 0.9, r * 0.28);
      ctx.fillRect(sx - r * 0.14, cy - r * 0.45, r * 0.28, r * 0.9);
      return;
    }

    // Credit coins with subtle soft bloom ring
    const r = ppm * (col.value >= 100 ? 0.30 : col.value >= 25 ? 0.26 : 0.22);
    const coinColor =
      col.value >= 500 ? '#c084fc' : col.value >= 100 ? '#22d3ee' : col.value >= 25 ? '#fbbf24' : '#facc15';
    ctx.fillStyle = coinColor + '33';
    ctx.beginPath();
    ctx.arc(sx, cy, r * 1.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = coinColor;
    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#060b18';
    ctx.font = `700 ${Math.max(8, Math.round(r * 0.95))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(col.value >= 100 ? '★' : '•', sx, cy + 0.5);
  }
}
