/**
 * Chapter 2 bespoke 2.5D flat-vector vehicle art for all 26 new vehicles (Card 2).
 * Matches the existing Neon Ascent look: dark metallic body panels, neon accent stripe,
 * helmeted driver, coil-over suspension, glowing wheels, volumetric headlight cone,
 * and working crimson brake tail light.
 *
 * Colour rule (Card 1C):
 * - Paint (`spec.bodyPaintHex`) recolours BODY PANELS only.
 * - Accent (`spec.accentColor`) recolours stripe + rim glow only.
 * - Windows, tyres, driver helmet, and headlight/taillight emitters remain fixed colours.
 */

import { EffectiveVehicleSpec, InterpolatedRenderPose } from '../core/types';
import { drawVehicleShadow } from './vehicleArt';

export interface Chapter2DrawOptions {
  abilityActive: boolean;
  timeSec: number;
  groundY?: number;
  groundSlope?: number;
}

function bodyGrad(
  ctx: CanvasRenderingContext2D,
  topHex: string,
  darkHex: string,
  yTop = 1.1,
  yBot = -0.2,
): CanvasGradient {
  const g = ctx.createLinearGradient(0, yTop, 0, yBot);
  g.addColorStop(0, topHex);
  g.addColorStop(0.58, topHex);
  g.addColorStop(1, darkHex);
  return g;
}

function drawGlass(ctx: CanvasRenderingContext2D, pathFn: () => void): void {
  const glass = ctx.createLinearGradient(-0.3, 1.2, 0.8, 0.25);
  glass.addColorStop(0, 'rgba(125, 211, 252, 0.62)');
  glass.addColorStop(0.55, 'rgba(14, 116, 144, 0.40)');
  glass.addColorStop(1, 'rgba(8, 47, 73, 0.72)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  pathFn();
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
  ctx.lineWidth = 0.032;
  ctx.stroke();
}

function drawHelmet(ctx: CanvasRenderingContext2D, x: number, y: number, accent: string, scale = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // Subtle shoulders/torso stub
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-0.18, -0.28, 0.32, 0.26, 0.08);
  ctx.fill();
  // Fixed white helmet shell + dark visor (never tinted by paint!)
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(0, 0, 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(0.08, 0.01, 0.12, -0.5, 0.9);
  ctx.lineTo(0.04, 0.01);
  ctx.closePath();
  ctx.fill();
  // Thin accent stripe on helmet
  ctx.strokeStyle = accent;
  ctx.lineWidth = 0.042;
  ctx.beginPath();
  ctx.arc(0, 0, 0.21, 0.4, 1.9);
  ctx.stroke();
  ctx.restore();
}

function strokePanelOutline(ctx: CanvasRenderingContext2D, lowContrast: boolean, lineW = 0.046): void {
  ctx.strokeStyle = lowContrast ? '#020617' : '#cbd5e1';
  ctx.lineWidth = lowContrast ? Math.max(0.06, lineW * 1.25) : lineW;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawBoostPlume(ctx: CanvasRenderingContext2D, ex: { x: number; y: number }, active: boolean, timeSec: number, scale = 1): void {
  if (!active) return;
  const f = (0.9 + Math.sin(timeSec * 48) * 0.22) * scale;
  const g = ctx.createLinearGradient(ex.x, ex.y, ex.x - 1.5 * f, ex.y);
  g.addColorStop(0, '#22d3ee');
  g.addColorStop(0.45, '#a3e635');
  g.addColorStop(1, 'rgba(34,211,238,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(ex.x, ex.y + 0.16 * scale);
  ctx.lineTo(ex.x - 1.55 * f, ex.y);
  ctx.lineTo(ex.x, ex.y - 0.16 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(ex.x, ex.y + 0.08 * scale);
  ctx.lineTo(ex.x - 0.8 * f, ex.y);
  ctx.lineTo(ex.x, ex.y - 0.08 * scale);
  ctx.closePath();
  ctx.fill();
}

/**
 * Matches the existing headlight beam cone + white lens bloom + crimson brake tail light
 * identically across every Chapter 2 vehicle (Rule 2).
 */
function drawAnchoredLights(
  ctx: CanvasRenderingContext2D,
  spec: EffectiveVehicleSpec,
  braking: boolean,
  accent: string,
): void {
  const hw = spec.width * 0.5;
  const hl = spec.anchors?.headlight ?? { x: hw - 0.06, y: 0.21 };
  const tl = spec.anchors?.taillight ?? { x: -hw + 0.06, y: 0.21 };

  // Layered volumetric headlight beam cone
  const beam = ctx.createLinearGradient(hl.x - 0.04, hl.y, hl.x + 4.3, hl.y - 0.45);
  beam.addColorStop(0, 'rgba(224, 242, 254, 0.36)');
  beam.addColorStop(0.45, 'rgba(125, 211, 252, 0.14)');
  beam.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(hl.x - 0.06, hl.y + 0.06);
  ctx.lineTo(hl.x + 4.3, hl.y + 0.68);
  ctx.lineTo(hl.x + 4.3, hl.y - 1.15);
  ctx.lineTo(hl.x - 0.06, hl.y - 0.14);
  ctx.closePath();
  ctx.fill();

  // Headlight lens & soft bloom
  const hlBloom = ctx.createRadialGradient(hl.x, hl.y, 0.02, hl.x, hl.y, 0.26);
  hlBloom.addColorStop(0, 'rgba(255,255,255,0.85)');
  hlBloom.addColorStop(1, 'rgba(186,230,253,0)');
  ctx.fillStyle = hlBloom;
  ctx.beginPath();
  ctx.arc(hl.x, hl.y, 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(hl.x - 0.09, hl.y - 0.05, 0.14, 0.1);

  // Tail / brake light (flares luminous crimson when braking)
  ctx.fillStyle = braking ? '#ff2d20' : '#7f1d1d';
  ctx.fillRect(tl.x - 0.08, tl.y - 0.05, 0.14, 0.11);
  if (braking) {
    const brBloom = ctx.createRadialGradient(tl.x - 0.04, tl.y, 0.03, tl.x - 0.04, tl.y, 0.52);
    brBloom.addColorStop(0, 'rgba(255, 70, 70, 0.72)');
    brBloom.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = brBloom;
    ctx.beginPath();
    ctx.arc(tl.x - 0.04, tl.y, 0.52, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = accent + 'aa';
    ctx.fillRect(tl.x - 0.05, tl.y - 0.12, 0.09, 0.045);
  }
}

function drawC2Suspension(
  ctx: CanvasRenderingContext2D,
  spec: EffectiveVehicleSpec,
  pose: InterpolatedRenderPose,
  toSX: (wx: number) => number,
  toSY: (wy: number) => number,
  ppm: number,
  accent: string,
  abilityActive: boolean,
  style: string,
): void {
  if (style === 'hover_skiff') return; // Hover skiff uses air cushions instead of struts!
  ctx.lineCap = 'round';
  const heavy = style === 'monster_truck' || style === 'farm_tractor' || style === 'fire_truck' || style === 'tank';

  for (let i = 0; i < spec.wheels.length; i++) {
    const ws = spec.wheels[i];
    const pw = pose.wheels[i];
    if (!pw) continue;

    const mx = toSX(pw.mountWorldX);
    const my = toSY(pw.mountWorldY);
    const wx = toSX(pw.worldX);
    const wy = toSY(pw.worldY);

    // Control arm
    const armX = toSX(pose.x + Math.cos(pose.angle) * (ws.mountX * 0.36) - Math.sin(pose.angle) * (-0.16));
    const armY = toSY(pose.y + Math.sin(pose.angle) * (ws.mountX * 0.36) + Math.cos(pose.angle) * (-0.16));
    ctx.strokeStyle = heavy ? '#64748b' : 'rgba(148,163,184,0.55)';
    ctx.lineWidth = Math.max(2.2, ppm * (heavy ? 0.11 : 0.075));
    ctx.beginPath();
    ctx.moveTo(armX, armY);
    ctx.lineTo(wx, wy);
    ctx.stroke();

    // Damper rod
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = Math.max(2.2, ppm * (heavy ? 0.095 : 0.065));
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(wx, wy);
    ctx.stroke();

    // Accent coil spring
    const dx = wx - mx;
    const dy = wy - my;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const coils = heavy ? 6 : 5;
    const amp = ppm * (heavy ? 0.12 : 0.085);
    ctx.strokeStyle = abilityActive ? '#f8fafc' : accent;
    ctx.lineWidth = Math.max(1.6, ppm * (heavy ? 0.06 : 0.045));
    ctx.beginPath();
    ctx.moveTo(mx + dx * 0.16, my + dy * 0.16);
    for (let c = 1; c < coils * 2; c++) {
      const t = 0.16 + (c / (coils * 2)) * 0.68;
      const side = c % 2 === 0 ? 1 : -1;
      ctx.lineTo(mx + dx * t + nx * amp * side, my + dy * t + ny * amp * side);
    }
    ctx.lineTo(mx + dx * 0.84, my + dy * 0.84);
    ctx.stroke();
  }
}

function drawC2Wheel(
  ctx: CanvasRenderingContext2D,
  r: number,
  wx: number,
  wy: number,
  angle: number,
  accent: string,
  grounded: boolean,
  abilityActive: boolean,
  braking: boolean,
  style: string,
): void {
  ctx.save();
  ctx.translate(wx, wy);
  ctx.rotate(-angle);

  // Fixed dark rubber tyre
  ctx.fillStyle = '#0b1220';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Treads
  const lugs = style === 'monster_truck' || style === 'farm_tractor' || style === 'tank' ? 12 : style === 'open_wheel' ? 0 : 10;
  if (lugs > 0) {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.8, r * (style === 'monster_truck' || style === 'farm_tractor' ? 0.2 : 0.14));
    for (let k = 0; k < lugs; k++) {
      const a = (k / lugs) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, a, a + 0.22);
      ctx.stroke();
    }
  }

  // Inner metallic disc & spokes
  const rimRatio = style === 'open_wheel' || style === 'chopper' || style === 'hot_rod' ? 0.66 : style === 'monster_truck' || style === 'farm_tractor' ? 0.48 : 0.58;
  ctx.fillStyle = '#182235';
  ctx.beginPath();
  ctx.arc(0, 0, r * rimRatio, 0, Math.PI * 2);
  ctx.fill();

  const spokes = style === 'moon_rover' ? 8 : style === 'tank' ? 6 : 5;
  ctx.strokeStyle = braking ? 'rgba(251,113,133,0.7)' : '#cbd5e1';
  ctx.lineWidth = Math.max(1.6, r * 0.085);
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * (rimRatio - 0.05), Math.sin(a) * r * (rimRatio - 0.05));
    ctx.stroke();
  }

  // Accent rim glow ring + hub
  ctx.strokeStyle = abilityActive ? '#fef08a' : grounded ? accent : '#94a3b8';
  ctx.lineWidth = Math.max(1.6, r * 0.08);
  ctx.beginPath();
  ctx.arc(0, 0, r * (rimRatio - 0.03), 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.17, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawC2TrackBelt(
  ctx: CanvasRenderingContext2D,
  spec: EffectiveVehicleSpec,
  pose: InterpolatedRenderPose,
  toSX: (wx: number) => number,
  toSY: (wy: number) => number,
  ppm: number,
  accent: string,
  isTank: boolean,
): void {
  if (pose.wheels.length < 2) return;
  const r = pose.wheels[0];
  const f = pose.wheels[pose.wheels.length - 1];
  const rad = spec.wheels[0].radius * ppm * 1.12;
  const rx = toSX(r.worldX);
  const ry = toSY(r.worldY);
  const fx = toSX(f.worldX);
  const fy = toSY(f.worldY);
  const ang = Math.atan2(fy - ry, fx - rx);
  const len = Math.hypot(fx - rx, fy - ry);

  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(ang);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(5, ppm * (isTank ? 0.2 : 0.15));
  ctx.beginPath();
  ctx.roundRect(-rad, -rad, len + rad * 2, rad * 2, rad);
  ctx.stroke();

  const phase = ((-r.angle * 0.5) % 1 + 1) % 1;
  ctx.strokeStyle = isTank ? '#475569' : accent;
  ctx.lineWidth = Math.max(1.8, ppm * 0.055);
  const step = Math.max(12, ppm * 0.34);
  for (let x = -rad * 0.4 + phase * step; x <= len + rad * 0.4; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, rad - 2);
    ctx.lineTo(x, rad + 4);
    ctx.moveTo(x, -rad + 2);
    ctx.lineTo(x, -rad - 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawC2Body(
  ctx: CanvasRenderingContext2D,
  style: string,
  spec: EffectiveVehicleSpec,
  bodyCol: string,
  darkCol: string,
  accent: string,
  lowContrast: boolean,
  active: boolean,
  timeSec: number,
): void {
  const hw = spec.width * 0.5;
  const stripeColor = active ? '#ffffff' : accent;
  const bodyFill = bodyGrad(ctx, bodyCol, darkCol);

  switch (style) {
    case 'hatchback': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, -0.04);
      ctx.lineTo(-hw + 0.1, 0.55);
      ctx.lineTo(-hw + 0.36, 0.92);
      ctx.lineTo(0.28, 0.9);
      ctx.lineTo(0.84, 0.46);
      ctx.lineTo(hw, 0.26);
      ctx.lineTo(hw - 0.1, -0.08);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(-0.78, 0.52);
        ctx.lineTo(-0.56, 0.84);
        ctx.lineTo(0.24, 0.82);
        ctx.lineTo(0.72, 0.48);
      });
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.16, 0.12, spec.width - 0.32, 0.08);
      break;
    }

    case 'family_wagon': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, -0.04);
      ctx.lineTo(-hw + 0.08, 0.88);
      ctx.lineTo(0.36, 0.92);
      ctx.lineTo(0.95, 0.46);
      ctx.lineTo(hw, 0.28);
      ctx.lineTo(hw - 0.12, -0.08);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(-hw + 0.22, 0.48);
        ctx.lineTo(-hw + 0.28, 0.82);
        ctx.lineTo(0.32, 0.82);
        ctx.lineTo(0.82, 0.48);
      });
      // Roof rack
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 0.055;
      ctx.beginPath();
      ctx.moveTo(-hw + 0.35, 0.98);
      ctx.lineTo(0.28, 0.98);
      ctx.stroke();
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.14, 0.15, spec.width - 0.28, 0.08);
      break;
    }

    case 'electric_car': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, -0.02);
      ctx.lineTo(-hw + 0.18, 0.42);
      ctx.lineTo(-0.4, 0.82);
      ctx.lineTo(0.4, 0.8);
      ctx.lineTo(0.96, 0.42);
      ctx.lineTo(hw, 0.2);
      ctx.lineTo(hw - 0.12, -0.08);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(-0.88, 0.42);
        ctx.lineTo(-0.34, 0.74);
        ctx.lineTo(0.36, 0.72);
        ctx.lineTo(0.86, 0.42);
      });
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.22, 0.12, spec.width - 0.44, 0.07);
      // Small charge bolt bar
      ctx.fillStyle = '#a3e635';
      ctx.fillRect(-0.18, 0.26, 0.36, 0.05);
      break;
    }

    case 'luxury_sedan': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, -0.02);
      ctx.lineTo(-hw + 0.1, 0.4);
      ctx.lineTo(-0.86, 0.48);
      ctx.lineTo(-0.46, 0.86);
      ctx.lineTo(0.42, 0.86);
      ctx.lineTo(0.92, 0.46);
      ctx.lineTo(hw, 0.32);
      ctx.lineTo(hw - 0.08, -0.08);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(-0.78, 0.48);
        ctx.lineTo(-0.42, 0.78);
        ctx.lineTo(0.36, 0.78);
        ctx.lineTo(0.8, 0.48);
      });
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.12, 0.12, spec.width - 0.24, 0.06);
      break;
    }

    case 'pickup_4x4': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.04);
      ctx.lineTo(-hw, 0.52);
      ctx.lineTo(-0.36, 0.52);
      ctx.lineTo(-0.18, 1.04);
      ctx.lineTo(0.58, 1.02);
      ctx.lineTo(0.92, 0.56);
      ctx.lineTo(hw, 0.46);
      ctx.lineTo(hw - 0.08, 0.0);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(-0.22, 0.56);
        ctx.lineTo(-0.08, 0.94);
        ctx.lineTo(0.5, 0.92);
        ctx.lineTo(0.8, 0.56);
      });
      // Bed roll bar
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 0.07;
      ctx.beginPath();
      ctx.moveTo(-hw + 0.26, 0.52);
      ctx.lineTo(-0.36, 0.96);
      ctx.stroke();
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.08, 0.22, spec.width - 0.16, 0.09);
      break;
    }

    case 'trophy_truck': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.02);
      ctx.lineTo(-hw + 0.18, 0.58);
      ctx.lineTo(-0.52, 0.58);
      ctx.lineTo(-0.24, 0.96);
      ctx.lineTo(0.56, 0.92);
      ctx.lineTo(1.06, 0.48);
      ctx.lineTo(hw, 0.34);
      ctx.lineTo(hw - 0.14, -0.04);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(-0.28, 0.54);
        ctx.lineTo(-0.14, 0.86);
        ctx.lineTo(0.48, 0.82);
        ctx.lineTo(0.88, 0.52);
      });
      // Rear exposed spare + lightbar
      ctx.fillStyle = '#0b1220';
      ctx.beginPath();
      ctx.arc(-hw + 0.65, 0.54, 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(0.36, 0.94, 0.22, 0.08);
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.22, 0.18, spec.width - 0.44, 0.1);
      break;
    }

    case 'monster_truck': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.28);
      ctx.lineTo(-hw + 0.08, 0.82);
      ctx.lineTo(-0.46, 0.82);
      ctx.lineTo(-0.22, 1.38);
      ctx.lineTo(0.68, 1.34);
      ctx.lineTo(1.02, 0.84);
      ctx.lineTo(hw, 0.7);
      ctx.lineTo(hw - 0.12, 0.26);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast, 0.055);
      drawGlass(ctx, () => {
        ctx.moveTo(-0.28, 0.84);
        ctx.lineTo(-0.12, 1.26);
        ctx.lineTo(0.58, 1.24);
        ctx.lineTo(0.9, 0.84);
      });
      // Giant exhaust stacks
      ctx.fillStyle = '#64748b';
      ctx.fillRect(-0.56, 0.82, 0.11, 0.52);
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.14, 0.44, spec.width - 0.28, 0.13);
      break;
    }

    case 'rock_crawler': {
      // Exposed tubular crawler cage
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 0.08;
      ctx.beginPath();
      ctx.moveTo(-hw + 0.16, 0.34);
      ctx.lineTo(-0.62, 0.96);
      ctx.lineTo(0.45, 0.94);
      ctx.lineTo(hw - 0.22, 0.38);
      ctx.stroke();
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw + 0.12, 0.0);
      ctx.lineTo(-hw + 0.04, 0.42);
      ctx.lineTo(0.86, 0.42);
      ctx.lineTo(hw, 0.28);
      ctx.lineTo(hw - 0.18, -0.06);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawHelmet(ctx, -0.1, 0.56, accent, 0.95);
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-0.78, 0.14, 1.56, 0.09);
      break;
    }

    case 'motocross': {
      drawHelmet(ctx, -0.05, 0.96, accent, 1.0);
      // Spine & rider frame
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 0.09;
      ctx.beginPath();
      ctx.moveTo(-0.75, 0.1);
      ctx.lineTo(0.0, 0.44);
      ctx.lineTo(0.72, 0.22);
      ctx.moveTo(0.54, 0.62);
      ctx.lineTo(0.76, 0.1);
      ctx.stroke();
      // Fuel tank & fenders
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw + 0.04, 0.48);
      ctx.lineTo(-0.4, 0.46);
      ctx.lineTo(0.24, 0.68);
      ctx.lineTo(hw - 0.1, 0.46);
      ctx.lineTo(0.4, 0.32);
      ctx.lineTo(-0.48, 0.28);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast, 0.04);
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-0.55, 0.38, 0.95, 0.07);
      break;
    }

    case 'quad_bike': {
      drawHelmet(ctx, -0.1, 0.92, accent, 0.95);
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.26);
      ctx.lineTo(-hw + 0.15, 0.46);
      ctx.lineTo(-0.22, 0.48);
      ctx.lineTo(0.28, 0.54);
      ctx.lineTo(hw - 0.05, 0.38);
      ctx.lineTo(hw, 0.14);
      ctx.lineTo(-hw + 0.12, 0.08);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      // Handlebars
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 0.065;
      ctx.beginPath();
      ctx.moveTo(0.28, 0.54);
      ctx.lineTo(0.18, 0.78);
      ctx.stroke();
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-0.7, 0.22, 1.38, 0.08);
      break;
    }

    case 'chopper': {
      drawHelmet(ctx, -0.35, 0.88, accent, 0.95);
      // Raked chrome fork
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 0.08;
      ctx.beginPath();
      ctx.moveTo(0.65, 0.72);
      ctx.lineTo(hw - 0.2, 0.0);
      ctx.moveTo(0.65, 0.72);
      ctx.lineTo(0.32, 0.9);
      ctx.stroke();
      // Long cruiser tank & low seat
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw + 0.15, 0.22);
      ctx.lineTo(-0.62, 0.42);
      ctx.lineTo(-0.18, 0.32);
      ctx.lineTo(0.45, 0.58);
      ctx.lineTo(0.75, 0.42);
      ctx.lineTo(0.25, 0.08);
      ctx.lineTo(-0.95, 0.06);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-0.75, 0.18, 1.25, 0.07);
      break;
    }

    case 'mini_bike': {
      drawHelmet(ctx, -0.05, 0.78, accent, 0.82);
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.22);
      ctx.lineTo(-0.32, 0.36);
      ctx.lineTo(0.22, 0.42);
      ctx.lineTo(hw, 0.26);
      ctx.lineTo(hw - 0.1, 0.06);
      ctx.lineTo(-hw + 0.1, 0.06);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 0.055;
      ctx.beginPath();
      ctx.moveTo(0.26, 0.42);
      ctx.lineTo(0.18, 0.62);
      ctx.stroke();
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-0.5, 0.16, 0.96, 0.06);
      break;
    }

    case 'snowmobile': {
      drawHelmet(ctx, -0.22, 0.86, accent, 0.9);
      // Front ski blade
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 0.075;
      ctx.beginPath();
      ctx.moveTo(0.95, -0.18);
      ctx.lineTo(hw + 0.25, -0.18);
      ctx.lineTo(hw + 0.44, -0.02);
      ctx.stroke();
      // Sleek cowling
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.24);
      ctx.lineTo(-0.55, 0.44);
      ctx.lineTo(0.22, 0.72);
      ctx.lineTo(0.98, 0.42);
      ctx.lineTo(hw, 0.16);
      ctx.lineTo(hw - 0.18, 0.02);
      ctx.lineTo(-hw + 0.14, 0.02);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(0.18, 0.72);
        ctx.lineTo(0.42, 0.92);
        ctx.lineTo(0.68, 0.56);
      });
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.16, 0.16, spec.width - 0.34, 0.08);
      break;
    }

    case 'rally_car': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, -0.04);
      ctx.lineTo(-hw + 0.08, 0.44);
      ctx.lineTo(-0.78, 0.48);
      ctx.lineTo(-0.46, 0.86);
      ctx.lineTo(0.36, 0.86);
      ctx.lineTo(0.84, 0.46);
      ctx.lineTo(hw, 0.24);
      ctx.lineTo(hw - 0.12, -0.08);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(-0.68, 0.48);
        ctx.lineTo(-0.4, 0.78);
        ctx.lineTo(0.3, 0.78);
        ctx.lineTo(0.72, 0.48);
      });
      // Rally rear wing & roof scoop
      ctx.fillStyle = accent;
      ctx.fillRect(-hw - 0.06, 0.56, 0.38, 0.09);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-0.08, 0.86, 0.28, 0.08);
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.14, 0.14, spec.width - 0.28, 0.09);
      break;
    }

    case 'open_wheel': {
      drawHelmet(ctx, -0.08, 0.48, accent, 0.86);
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.06);
      ctx.lineTo(-hw + 0.24, 0.56);
      ctx.lineTo(-0.18, 0.52);
      ctx.lineTo(0.45, 0.28);
      ctx.lineTo(hw, 0.06);
      ctx.lineTo(hw - 0.08, -0.1);
      ctx.lineTo(-hw + 0.08, -0.1);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      // Tall rear aero wing + front splitter
      ctx.fillStyle = accent;
      ctx.fillRect(-hw - 0.12, 0.56, 0.42, 0.1);
      ctx.fillRect(hw - 0.1, -0.1, 0.32, 0.08);
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-0.95, 0.08, 1.9, 0.07);
      break;
    }

    case 'dragster': {
      drawHelmet(ctx, -0.92, 0.56, accent, 0.9);
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.16);
      ctx.lineTo(-1.05, 0.52);
      ctx.lineTo(-0.25, 0.36);
      ctx.lineTo(hw, 0.08);
      ctx.lineTo(hw - 0.12, -0.1);
      ctx.lineTo(-hw + 0.18, -0.06);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      // Huge rear wheelie bar & parachute pack
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 0.055;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.04);
      ctx.lineTo(-hw - 0.65, -0.14);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillRect(-hw - 0.08, 0.64, 0.34, 0.1);
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-1.4, 0.1, 2.8, 0.08);
      break;
    }

    case 'hot_rod': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.0);
      ctx.lineTo(-hw + 0.08, 0.48);
      ctx.lineTo(-0.78, 0.92);
      ctx.lineTo(0.18, 0.92);
      ctx.lineTo(0.32, 0.54);
      ctx.lineTo(hw, 0.44);
      ctx.lineTo(hw - 0.12, -0.04);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(-0.62, 0.52);
        ctx.lineTo(-0.52, 0.82);
        ctx.lineTo(0.12, 0.82);
        ctx.lineTo(0.2, 0.52);
      });
      // Exposed supercharger blower
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0.66, 0.46, 0.38, 0.24);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(0.96, 0.52, 0.12, 0.12);
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.18, 0.16, spec.width - 0.36, 0.09);
      break;
    }

    case 'farm_tractor': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw + 0.16, 0.22);
      ctx.lineTo(-hw + 0.16, 1.38);
      ctx.lineTo(-0.08, 1.38);
      ctx.lineTo(-0.02, 0.72);
      ctx.lineTo(hw, 0.62);
      ctx.lineTo(hw - 0.08, 0.12);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(-hw + 0.28, 0.76);
        ctx.lineTo(-hw + 0.28, 1.26);
        ctx.lineTo(-0.18, 1.26);
        ctx.lineTo(-0.14, 0.76);
      });
      // Vertical exhaust stack
      ctx.fillStyle = '#64748b';
      ctx.fillRect(0.68, 0.64, 0.11, 0.55);
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-0.02, 0.42, hw, 0.09);
      break;
    }

    case 'camper_van': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.02);
      ctx.lineTo(-hw, 1.24);
      ctx.lineTo(0.45, 1.28);
      ctx.lineTo(0.92, 0.88);
      ctx.lineTo(hw, 0.46);
      ctx.lineTo(hw - 0.08, -0.02);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(-hw + 0.28, 0.64);
        ctx.lineTo(-hw + 0.28, 1.02);
        ctx.lineTo(-0.15, 1.02);
        ctx.lineTo(-0.15, 0.64);
      });
      drawGlass(ctx, () => {
        ctx.moveTo(0.28, 0.56);
        ctx.lineTo(0.42, 1.12);
        ctx.lineTo(0.86, 0.84);
        ctx.lineTo(0.98, 0.56);
      });
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.06, 0.28, spec.width - 0.14, 0.1);
      break;
    }

    case 'tourist_bus': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.roundRect(-hw, 0.04, spec.width, 1.26, 0.14);
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      // Panoramic windows
      drawGlass(ctx, () => {
        ctx.roundRect(-hw + 0.22, 0.58, spec.width - 0.44, 0.48, 0.06);
      });
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.08, 0.3, spec.width - 0.16, 0.12);
      break;
    }

    case 'fire_truck': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.roundRect(-hw, 0.08, spec.width, 1.14, 0.1);
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(hw - 0.92, 0.62);
        ctx.lineTo(hw - 0.82, 1.06);
        ctx.lineTo(hw - 0.16, 1.06);
        ctx.lineTo(hw - 0.08, 0.62);
      });
      // Roof ladder & flashing siren light
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 0.07;
      ctx.beginPath();
      ctx.moveTo(-hw + 0.2, 1.32);
      ctx.lineTo(hw - 0.8, 1.32);
      ctx.stroke();
      ctx.fillStyle = Math.sin(timeSec * 14) > 0 ? '#ef4444' : '#38bdf8';
      ctx.fillRect(hw - 0.6, 1.22, 0.28, 0.14);
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.08, 0.36, spec.width - 0.16, 0.12);
      break;
    }

    case 'ambulance': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.06);
      ctx.lineTo(-hw, 1.18);
      ctx.lineTo(0.45, 1.18);
      ctx.lineTo(0.84, 0.82);
      ctx.lineTo(hw, 0.48);
      ctx.lineTo(hw - 0.08, 0.02);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(0.32, 0.56);
        ctx.lineTo(0.44, 1.02);
        ctx.lineTo(0.8, 0.8);
        ctx.lineTo(0.95, 0.56);
      });
      // Medical cross emblem (fixed white/red)
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-0.82, 0.46, 0.18, 0.52);
      ctx.fillRect(-0.99, 0.63, 0.52, 0.18);
      ctx.fillStyle = Math.sin(timeSec * 14) > 0 ? '#ef4444' : '#38bdf8';
      ctx.fillRect(0.18, 1.18, 0.28, 0.12);
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.08, 0.24, spec.width - 0.16, 0.09);
      break;
    }

    case 'tank': {
      // Lower armoured hull
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.08);
      ctx.lineTo(-hw + 0.22, 0.58);
      ctx.lineTo(hw - 0.36, 0.58);
      ctx.lineTo(hw, 0.22);
      ctx.lineTo(hw - 0.18, 0.0);
      ctx.lineTo(-hw + 0.18, 0.0);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast, 0.055);
      // Turret & cannon barrel
      ctx.fillStyle = bodyGrad(ctx, bodyCol, darkCol, 1.15, 0.55);
      ctx.beginPath();
      ctx.moveTo(-0.88, 0.58);
      ctx.lineTo(-0.62, 1.06);
      ctx.lineTo(0.48, 1.02);
      ctx.lineTo(0.76, 0.58);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(0.66, 0.78, 1.48, 0.14);
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.28, 0.26, spec.width - 0.76, 0.09);
      break;
    }

    case 'moon_rover': {
      drawHelmet(ctx, -0.08, 0.74, accent, 0.96);
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw + 0.1, 0.04);
      ctx.lineTo(-hw + 0.2, 0.44);
      ctx.lineTo(0.72, 0.42);
      ctx.lineTo(hw - 0.1, 0.24);
      ctx.lineTo(hw - 0.18, -0.04);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      // Dish antenna
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 0.055;
      ctx.beginPath();
      ctx.moveTo(-0.92, 0.44);
      ctx.lineTo(-1.02, 0.98);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-1.02, 1.06, 0.2, Math.PI * 0.2, Math.PI * 1.1);
      ctx.stroke();
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-0.88, 0.16, 1.72, 0.08);
      break;
    }

    case 'rocket_racer': {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.04);
      ctx.lineTo(-hw + 0.2, 0.56);
      ctx.lineTo(-0.35, 0.72);
      ctx.lineTo(0.86, 0.38);
      ctx.lineTo(hw, 0.12);
      ctx.lineTo(hw - 0.18, -0.08);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(-0.42, 0.54);
        ctx.lineTo(-0.18, 0.72);
        ctx.lineTo(0.42, 0.5);
        ctx.lineTo(0.56, 0.34);
      });
      // Twin turbine pods
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(-hw - 0.16, 0.12, 0.65, 0.38, 0.1);
      ctx.fill();
      ctx.fillStyle = active ? '#f8fafc' : '#fb923c';
      ctx.beginPath();
      ctx.arc(-hw - 0.16, 0.31, 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-0.92, 0.14, 1.85, 0.09);
      break;
    }

    case 'hover_skiff': {
      // Glowing two-point hover cushions underneath
      const pulse = 0.84 + Math.sin(timeSec * 16) * 0.16;
      for (const hx of [-hw * 0.62, hw * 0.62]) {
        const g = ctx.createRadialGradient(hx, -0.34, 0.06, hx, -0.34, 0.56 * pulse);
        g.addColorStop(0, active ? 'rgba(255,255,255,0.75)' : accent + 'aa');
        g.addColorStop(1, 'rgba(34,211,238,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(hx, -0.34, 0.52 * pulse, 0.28 * pulse, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#334155';
        ctx.fillRect(hx - 0.22, -0.18, 0.44, 0.14);
      }
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-hw, 0.16);
      ctx.lineTo(-hw + 0.32, 0.52);
      ctx.lineTo(0.28, 0.56);
      ctx.lineTo(hw, 0.24);
      ctx.lineTo(hw - 0.22, -0.06);
      ctx.lineTo(-hw + 0.22, -0.06);
      ctx.closePath();
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      drawGlass(ctx, () => {
        ctx.moveTo(-0.56, 0.46);
        ctx.lineTo(-0.24, 0.8);
        ctx.lineTo(0.36, 0.72);
        ctx.lineTo(0.68, 0.4);
      });
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.28, 0.16, spec.width - 0.56, 0.09);
      break;
    }

    default: {
      // Clean fallback silhouette matching Neon Ascent aesthetic
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.roundRect(-hw, -0.08, spec.width, 0.62, 0.18);
      ctx.fill();
      strokePanelOutline(ctx, lowContrast);
      ctx.fillStyle = stripeColor;
      ctx.fillRect(-hw + 0.2, 0.14, spec.width - 0.4, 0.09);
    }
  }
}

export function drawChapter2Vehicle(
  ctx: CanvasRenderingContext2D,
  spec: EffectiveVehicleSpec,
  pose: InterpolatedRenderPose,
  toSX: (wx: number) => number,
  toSY: (wy: number) => number,
  ppm: number,
  opts: Chapter2DrawOptions,
): void {
  const style = spec.chapter2Style ?? 'hatchback';
  const bodyCol = spec.bodyPaintHex ?? '#1a2742';
  const darkCol = spec.bodyPaintDarkHex ?? '#0c1526';
  const accent = spec.accentColor;
  const lowContrast = Boolean(spec.lowContrastOutline);
  const { abilityActive, timeSec, groundY, groundSlope } = opts;

  // 0. Dynamic terrain contact shadow
  if (typeof groundY === 'number') {
    drawVehicleShadow(ctx, spec, pose, toSX, toSY, ppm, groundY, groundSlope ?? 0);
  }

  // 1. Suspension struts behind body
  drawC2Suspension(ctx, spec, pose, toSX, toSY, ppm, accent, abilityActive, style);

  // 2. Chassis body artwork in local vehicle space
  ctx.save();
  ctx.translate(toSX(pose.x), toSY(pose.y));
  ctx.rotate(-pose.angle);
  ctx.scale(ppm, -ppm);

  const ex = spec.anchors?.exhaust ?? { x: -spec.width * 0.5, y: 0.1 };
  drawBoostPlume(ctx, ex, abilityActive, timeSec, style === 'rocket_racer' ? 1.35 : 1);

  drawC2Body(ctx, style, spec, bodyCol, darkCol, accent, lowContrast, abilityActive, timeSec);

  // Reused volumetric headlight beam + crimson brake tail light
  drawAnchoredLights(ctx, spec, Boolean(pose.brakeActive), accent);
  ctx.restore();

  // 3. Track belts for snowmobile & tank
  if (style === 'snowmobile' || style === 'tank') {
    drawC2TrackBelt(ctx, spec, pose, toSX, toSY, ppm, accent, style === 'tank');
  }

  // 4. Independent wheels (hidden for Hover Skiff so it floats on air cushions!)
  if (style !== 'hover_skiff') {
    for (let i = 0; i < spec.wheels.length; i++) {
      const ws = spec.wheels[i];
      const pw = pose.wheels[i];
      if (!pw) continue;
      drawC2Wheel(
        ctx,
        ws.radius * ppm,
        toSX(pw.worldX),
        toSY(pw.worldY),
        pw.angle,
        accent,
        pw.grounded,
        abilityActive,
        Boolean(pose.brakeActive),
        style,
      );
    }
  }
}
