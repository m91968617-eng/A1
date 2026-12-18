import { EffectiveVehicleSpec, InterpolatedRenderPose } from '../core/types';
import { drawChapter2Vehicle } from './chapter2Art';

export interface VehicleDrawOptions {
  abilityActive: boolean;
  timeSec: number;
  groundY?: number; // world-space ground height under vehicle for contact shadow
  groundSlope?: number;
}

/**
 * Renders a projected dynamic contact shadow hugging the terrain beneath the vehicle.
 * Shrinks and softens automatically as airborne altitude increases.
 */
export function drawVehicleShadow(
  ctx: CanvasRenderingContext2D,
  spec: EffectiveVehicleSpec,
  pose: InterpolatedRenderPose,
  toScreenX: (wx: number) => number,
  toScreenY: (wy: number) => number,
  ppm: number,
  groundY: number,
  groundSlope = 0,
): void {
  const avgWheelR =
    spec.wheels.reduce((sum, w) => sum + w.radius + w.restLength * 0.65, 0) /
    spec.wheels.length;
  const clearance = Math.max(0, pose.y - avgWheelR - groundY);
  const fade = Math.max(0.08, 0.48 - clearance * 0.075);
  const scale = Math.max(0.42, 1 - clearance * 0.09);

  ctx.save();
  ctx.translate(toScreenX(pose.x), toScreenY(groundY));
  ctx.rotate(-Math.atan(groundSlope));
  ctx.fillStyle = `rgba(2, 6, 23, ${fade.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, spec.width * 0.56 * scale * ppm, Math.max(3.5, ppm * 0.17 * scale), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * High-detail bespoke Canvas artwork renderer for all 10 original Neon Ascent vehicles.
 * Zero placeholder boxes — every wheel radius, mount, suspension strut, rocker-bogie,
 * articulated knee leg, and track belt is driven directly by live physics coordinates.
 */
export function drawDetailedVehicleRig(
  ctx: CanvasRenderingContext2D,
  spec: EffectiveVehicleSpec,
  pose: InterpolatedRenderPose,
  toScreenX: (wx: number) => number,
  toScreenY: (wy: number) => number,
  ppm: number,
  opts: VehicleDrawOptions,
): void {
  if (spec.chapter2Style && spec.chapter2Style !== 'existing_default') {
    drawChapter2Vehicle(ctx, spec, pose, toScreenX, toScreenY, ppm, opts);
    return;
  }
  const { abilityActive, timeSec, groundY, groundSlope } = opts;
  const accent = spec.bodyPaintHex ? spec.accentColor : (spec.paintColor ?? spec.accentColor);

  // 0. Dynamic terrain contact shadow
  if (typeof groundY === 'number') {
    drawVehicleShadow(ctx, spec, pose, toScreenX, toScreenY, ppm, groundY, groundSlope ?? 0);
  }

  // 1. Vehicle-specific suspension & running-gear behind body
  if (spec.bodyStyle === 'arachnid') {
    drawArachnidLegs(ctx, spec, pose, toScreenX, toScreenY, ppm, abilityActive, accent);
  } else if (spec.bodyStyle === 'six_wheeler') {
    drawRockerBogieSuspension(ctx, spec, pose, toScreenX, toScreenY, ppm, abilityActive, accent);
  } else {
    drawCoilOverSuspension(ctx, spec, pose, toScreenX, toScreenY, ppm, abilityActive, accent);
  }

  // 2. Chassis body artwork in local vehicle space
  ctx.save();
  ctx.translate(toScreenX(pose.x), toScreenY(pose.y));
  ctx.rotate(-pose.angle); // Canvas Y is inverted relative to physics Y-up
  ctx.scale(ppm, -ppm);

  // Hover energy cushion underneath AeroFlux when ability active
  if (spec.bodyStyle === 'aero_coupe' && abilityActive) {
    const pulse = 0.85 + Math.sin(timeSec * 32) * 0.15;
    ctx.fillStyle = `rgba(167, 139, 250, ${(0.28 * pulse).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, -0.58, spec.width * 0.48, 0.24 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    // Twin downward thruster plumes
    for (const dx of [-0.95, 0.95]) {
      ctx.fillStyle = '#c4b5fd';
      ctx.beginPath();
      ctx.moveTo(dx - 0.18, -0.14);
      ctx.lineTo(dx, -0.95 * pulse);
      ctx.lineTo(dx + 0.18, -0.14);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Rear flame jets for Rocket R / Phoenix Z / Arc Pulse
  drawAbilityThrusters(ctx, spec, abilityActive, timeSec);

  // Driver helmet inside open/semi-open rigs
  const headHull = spec.hull.find((h) => h.name === 'head');
  if (headHull && spec.bodyStyle !== 'mammoth' && spec.bodyStyle !== 'snow_cat' && spec.bodyStyle !== 'six_wheeler') {
    drawDriverHelmet(ctx, headHull.localX, headHull.localY - 0.08, accent);
  }

  // Draw bespoke silhouette per vehicle
  switch (spec.bodyStyle) {
    case 'buggy':
      drawNeonX1(ctx, spec, accent, abilityActive);
      break;
    case 'ev_truck':
      drawTitanE(ctx, spec, accent, abilityActive);
      break;
    case 'six_wheeler':
      drawAtlas6(ctx, spec, accent, abilityActive, timeSec);
      break;
    case 'aero_coupe':
      drawAeroFlux(ctx, spec, accent, abilityActive);
      break;
    case 'hyper':
      drawVortexGT(ctx, spec, accent, abilityActive);
      break;
    case 'mammoth':
      drawIronMammoth(ctx, spec, accent, abilityActive, timeSec);
      break;
    case 'snow_cat':
      drawFrostbite(ctx, spec, accent, abilityActive, timeSec);
      break;
    case 'rocket':
      drawRocketR(ctx, spec, accent, abilityActive, timeSec);
      break;
    case 'arachnid':
      drawArachnidCore(ctx, spec, accent, abilityActive, timeSec);
      break;
    case 'phoenix':
      drawPhoenixZ(ctx, spec, accent, abilityActive, timeSec);
      break;
  }

  // Universal crisp headlights + working red brake tail lights
  drawVehicleLights(ctx, spec, Boolean(pose.brakeActive), accent);

  ctx.restore();

  // 3. Track belt wrapping Frostbite wheels (drawn behind wheel rims, around lugs)
  if (spec.bodyStyle === 'snow_cat') {
    drawSnowTrackBelt(ctx, spec, pose, toScreenX, toScreenY, ppm, abilityActive, accent);
  }

  // 4. Independent wheels with vehicle-matched tire & rim styling
  for (let i = 0; i < spec.wheels.length; i++) {
    const ws = spec.wheels[i];
    const pw = pose.wheels[i];
    if (!pw) continue;
    drawVehicleWheel(
      ctx,
      spec.bodyStyle,
      ws.radius * ppm,
      toScreenX(pw.worldX),
      toScreenY(pw.worldY),
      pw.angle,
      pw.grounded,
      accent,
      abilityActive,
      spec.wheelStyle ?? 'sport',
      Boolean(pose.brakeActive),
    );
  }
}

/* -------------------------------------------------------------------------- */
/* Suspension & Running-Gear Renderers                                        */
/* -------------------------------------------------------------------------- */

function drawCoilOverSuspension(
  ctx: CanvasRenderingContext2D,
  spec: EffectiveVehicleSpec,
  pose: InterpolatedRenderPose,
  toSX: (wx: number) => number,
  toSY: (wy: number) => number,
  ppm: number,
  abilityActive: boolean,
  accent: string,
): void {
  const isHeavy = spec.bodyStyle === 'ev_truck' || spec.bodyStyle === 'mammoth';
  ctx.lineCap = 'round';
  for (let i = 0; i < spec.wheels.length; i++) {
    const ws = spec.wheels[i];
    const pw = pose.wheels[i];
    if (!pw) continue;

    const mx = toSX(pw.mountWorldX);
    const my = toSY(pw.mountWorldY);
    const wx = toSX(pw.worldX);
    const wy = toSY(pw.worldY);

    // Control arm linkage from center underbody to wheel hub
    const armX = toSX(pose.x + Math.cos(pose.angle) * (ws.mountX * 0.36) - Math.sin(pose.angle) * (-0.18));
    const armY = toSY(pose.y + Math.sin(pose.angle) * (ws.mountX * 0.36) + Math.cos(pose.angle) * (-0.18));
    ctx.strokeStyle = isHeavy ? '#64748b' : 'rgba(148, 163, 184, 0.5)';
    ctx.lineWidth = Math.max(2.5, ppm * (isHeavy ? 0.13 : 0.08));
    ctx.beginPath();
    ctx.moveTo(armX, armY);
    ctx.lineTo(wx, wy);
    ctx.stroke();

    // Main damper shaft
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = Math.max(2.5, ppm * (isHeavy ? 0.11 : 0.07));
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(wx, wy);
    ctx.stroke();

    // Secondary reservoir canister on Monster Truck & Mammoth
    if (isHeavy) {
      const rx = mx + (ws.mountX >= 0 ? -ppm * 0.16 : ppm * 0.16);
      const ry = my;
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(2.5, ppm * 0.09);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + (wx - mx) * 0.48, ry + (wy - my) * 0.48);
      ctx.stroke();
    }

    // Coil spring zig-zag (compresses accurately with suspension travel!)
    const dx = wx - mx;
    const dy = wy - my;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const coils = isHeavy ? 6 : 5;
    const amp = ppm * (isHeavy ? 0.13 : 0.095);

    ctx.strokeStyle = abilityActive ? '#f8fafc' : accent;
    ctx.lineWidth = Math.max(1.8, ppm * (isHeavy ? 0.065 : 0.05));
    ctx.beginPath();
    ctx.moveTo(mx + dx * 0.15, my + dy * 0.15);
    for (let c = 1; c < coils * 2; c++) {
      const t = 0.15 + (c / (coils * 2)) * 0.7;
      const side = c % 2 === 0 ? 1 : -1;
      ctx.lineTo(mx + dx * t + nx * amp * side, my + dy * t + ny * amp * side);
    }
    ctx.lineTo(mx + dx * 0.85, my + dy * 0.85);
    ctx.stroke();
  }
}

function drawRockerBogieSuspension(
  ctx: CanvasRenderingContext2D,
  spec: EffectiveVehicleSpec,
  pose: InterpolatedRenderPose,
  toSX: (wx: number) => number,
  toSY: (wy: number) => number,
  ppm: number,
  abilityActive: boolean,
  accent: string,
): void {
  drawCoilOverSuspension(ctx, spec, pose, toSX, toSY, ppm, abilityActive, accent);
  if (pose.wheels.length < 3) return;
  const r = pose.wheels[0];
  const m = pose.wheels[1];
  const f = pose.wheels[2];
  // Rocker-bogie horizontal beam linking rear -> mid -> front hubs
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = Math.max(3, ppm * 0.105);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(toSX(r.worldX), toSY(r.worldY));
  ctx.lineTo(toSX(m.mountWorldX), toSY(m.mountWorldY + 0.06));
  ctx.lineTo(toSX(f.worldX), toSY(f.worldY));
  ctx.stroke();
  // Pivot cap at center
  ctx.fillStyle = abilityActive ? '#fef08a' : accent;
  ctx.beginPath();
  ctx.arc(toSX(m.mountWorldX), toSY(m.mountWorldY + 0.06), Math.max(4, ppm * 0.12), 0, Math.PI * 2);
  ctx.fill();
}

function drawArachnidLegs(
  ctx: CanvasRenderingContext2D,
  spec: EffectiveVehicleSpec,
  pose: InterpolatedRenderPose,
  toSX: (wx: number) => number,
  toSY: (wy: number) => number,
  ppm: number,
  abilityActive: boolean,
  accent: string,
): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < spec.wheels.length; i++) {
    const ws = spec.wheels[i];
    const pw = pose.wheels[i];
    if (!pw) continue;

    const sx = toSX(pw.mountWorldX);
    const sy = toSY(pw.mountWorldY + 0.06);
    const ex = toSX(pw.worldX);
    const ey = toSY(pw.worldY);

    // 2-bone hinged knee calculation arching outward away from chassis center
    const dx = ex - sx;
    const dy = ey - sy;
    const dist = Math.hypot(dx, dy) || 1;
    const midX = (sx + ex) * 0.5;
    const midY = (sy + ey) * 0.5;
    const outward = ws.mountX >= 0 ? 1 : -1;
    const bend = Math.max(ppm * 0.16, ppm * 0.58 - dist * 0.42);
    const kneeX = midX + outward * bend;
    const kneeY = midY - bend * 0.55;

    // Outer armor femur & tibia
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = Math.max(6, ppm * 0.22);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // Inner bright hydraulic bone
    ctx.strokeStyle = abilityActive ? '#ffffff' : accent;
    ctx.lineWidth = Math.max(2, ppm * 0.065);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // Shoulder & knee joint servo discs
    for (const [jx, jy] of [[sx, sy], [kneeX, kneeY]]) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(jx, jy, Math.max(4, ppm * 0.12), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(1.5, ppm * 0.04);
      ctx.stroke();
    }
  }
}

function drawSnowTrackBelt(
  ctx: CanvasRenderingContext2D,
  spec: EffectiveVehicleSpec,
  pose: InterpolatedRenderPose,
  toSX: (wx: number) => number,
  toSY: (wy: number) => number,
  ppm: number,
  abilityActive: boolean,
  accent: string,
): void {
  if (pose.wheels.length < 2) return;
  const rear = pose.wheels[0];
  const front = pose.wheels[pose.wheels.length - 1];
  const rR = spec.wheels[0].radius * ppm * 1.08;

  const rx = toSX(rear.worldX);
  const ry = toSY(rear.worldY);
  const fx = toSX(front.worldX);
  const fy = toSY(front.worldY);
  const ang = Math.atan2(fy - ry, fx - rx);
  const len = Math.hypot(fx - rx, fy - ry);

  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(ang);

  // Dark rubber track envelope
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(5, ppm * 0.18);
  ctx.beginPath();
  ctx.roundRect(-rR, -rR, len + rR * 2, rR * 2, rR);
  ctx.stroke();

  // Animated grouser cleats scrolling smoothly with wheel angle
  const phase = ((-rear.angle * 0.5) % 1 + 1) % 1;
  const cleatColor = abilityActive ? '#ffffff' : accent;
  ctx.strokeStyle = cleatColor;
  ctx.lineWidth = Math.max(2, ppm * 0.065);
  const step = Math.max(12, ppm * 0.34);
  for (let x = -rR * 0.4 + phase * step; x <= len + rR * 0.4; x += step) {
    // Bottom cleats
    ctx.beginPath();
    ctx.moveTo(x, rR - 2);
    ctx.lineTo(x, rR + (abilityActive ? 6 : 3));
    ctx.stroke();
    // Top cleats
    ctx.beginPath();
    ctx.moveTo(x, -rR + 2);
    ctx.lineTo(x, -rR - (abilityActive ? 5 : 2));
    ctx.stroke();
  }

  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/* Individual Vehicle Body Designs (10 Original Silhouettes)                  */
/* -------------------------------------------------------------------------- */

function drawMetallicBody(
  ctx: CanvasRenderingContext2D,
  topColor: string,
  bottomColor: string,
  yTop = 1.0,
  yBot = -0.15,
): CanvasGradient {
  const g = ctx.createLinearGradient(0, yTop, 0, yBot);
  g.addColorStop(0, topColor);
  g.addColorStop(0.45, bottomColor);
  g.addColorStop(1, '#090e1b');
  return g;
}

function drawWindow(ctx: CanvasRenderingContext2D, pathFn: () => void): void {
  const glass = ctx.createLinearGradient(-0.3, 1.1, 0.7, 0.3);
  glass.addColorStop(0, 'rgba(125, 211, 252, 0.52)');
  glass.addColorStop(0.55, 'rgba(14, 116, 144, 0.34)');
  glass.addColorStop(1, 'rgba(8, 47, 73, 0.62)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  pathFn();
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
  ctx.lineWidth = 0.032;
  ctx.stroke();
}

function drawDriverHelmet(ctx: CanvasRenderingContext2D, x: number, y: number, accent: string): void {
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(x, y, 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(x + 0.08, y + 0.01, 0.12, -0.5, 0.9);
  ctx.lineTo(x + 0.04, y + 0.01);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.arc(x, y, 0.21, 0.3, 1.9);
  ctx.stroke();
}

function drawNeonX1(ctx: CanvasRenderingContext2D, spec: EffectiveVehicleSpec, accent: string, active: boolean): void {
  const hw = spec.width * 0.5;
  // Tubular roll cage
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 0.08;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-1.18, 0.34);
  ctx.lineTo(-0.56, 0.86);
  ctx.lineTo(0.28, 0.82);
  ctx.lineTo(0.88, 0.36);
  ctx.stroke();
  // Cross brace
  ctx.beginPath();
  ctx.moveTo(-0.56, 0.86);
  ctx.lineTo(-0.62, 0.22);
  ctx.stroke();

  // Dune buggy body tub (layered metallic navy gradient, or Chapter 2 body-panel paint only)
  ctx.fillStyle = spec.bodyPaintHex
    ? drawMetallicBody(ctx, spec.bodyPaintHex, spec.bodyPaintDarkHex ?? '#0f1c33', 0.52, -0.14)
    : drawMetallicBody(ctx, '#263a5c', '#132038', 0.52, -0.14);
  ctx.strokeStyle = spec.lowContrastOutline ? '#020617' : '#bae6fd';
  ctx.lineWidth = spec.lowContrastOutline ? 0.062 : 0.045;
  ctx.beginPath();
  ctx.moveTo(-hw, 0.08);
  ctx.lineTo(-hw + 0.18, 0.44);
  ctx.lineTo(-0.52, 0.46);
  ctx.lineTo(0.45, 0.38);
  ctx.lineTo(hw, 0.2);
  ctx.lineTo(hw - 0.12, -0.1);
  ctx.lineTo(-hw + 0.18, -0.1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing battery pack cell strip
  ctx.fillStyle = active ? '#ffffff' : accent;
  ctx.fillRect(-0.88, 0.06, 1.15, 0.11);
  // Roof LED lightbar
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0.14, 0.82, 0.18, 0.07);
}

function drawTitanE(ctx: CanvasRenderingContext2D, spec: EffectiveVehicleSpec, accent: string, active: boolean): void {
  const hw = spec.width * 0.5;
  // Lifted pickup cab & bed (metallic gradient)
  ctx.fillStyle = drawMetallicBody(ctx, '#253d63', '#101f36', 1.16, -0.08);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 0.05;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-hw, 0.12);
  ctx.lineTo(-hw, 0.64);
  ctx.lineTo(-0.38, 0.64);
  ctx.lineTo(-0.18, 1.14);
  ctx.lineTo(0.68, 1.12);
  ctx.lineTo(1.06, 0.62);
  ctx.lineTo(hw - 0.04, 0.5);
  ctx.lineTo(hw, 0.1);
  ctx.lineTo(hw - 0.22, -0.06);
  ctx.lineTo(-hw + 0.18, -0.06);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cab window
  drawWindow(ctx, () => {
    ctx.moveTo(-0.22, 0.66);
    ctx.lineTo(-0.06, 1.04);
    ctx.lineTo(0.58, 1.02);
    ctx.lineTo(0.92, 0.66);
  });

  // Heavy bed roll bar & roof floodlights
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 0.08;
  ctx.beginPath();
  ctx.moveTo(-1.32, 0.64);
  ctx.lineTo(-0.38, 1.06);
  ctx.stroke();
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(0.56, 1.14, 0.16, 0.08);

  // Bullbar front bumper
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 0.07;
  ctx.beginPath();
  ctx.moveTo(hw, 0.16);
  ctx.lineTo(hw + 0.18, 0.44);
  ctx.stroke();

  // Neon monster stripe
  ctx.strokeStyle = active ? '#ffffff' : accent;
  ctx.lineWidth = 0.11;
  ctx.beginPath();
  ctx.moveTo(-hw + 0.12, 0.34);
  ctx.lineTo(hw - 0.12, 0.28);
  ctx.stroke();
}

function drawAtlas6(ctx: CanvasRenderingContext2D, spec: EffectiveVehicleSpec, accent: string, active: boolean, timeSec: number): void {
  const hw = spec.width * 0.5;
  // Rear science module & chassis deck (metallic gradient)
  ctx.fillStyle = drawMetallicBody(ctx, '#38465e', '#172030', 1.1, -0.08);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(-hw, 0.04);
  ctx.lineTo(-hw + 0.12, 0.72);
  ctx.lineTo(-0.22, 0.74);
  ctx.lineTo(0.1, 1.08);
  ctx.lineTo(1.32, 1.04);
  ctx.lineTo(1.88, 0.52);
  ctx.lineTo(hw, 0.26);
  ctx.lineTo(hw - 0.18, -0.06);
  ctx.lineTo(-hw + 0.14, -0.06);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold-tinted panoramic rover canopy
  ctx.fillStyle = 'rgba(245, 158, 11, 0.42)';
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  ctx.moveTo(0.18, 0.62);
  ctx.lineTo(0.28, 0.98);
  ctx.lineTo(1.24, 0.96);
  ctx.lineTo(1.66, 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rotating satellite radar dish on rear deck
  const dishOsc = Math.sin(timeSec * 1.4) * 0.18;
  ctx.save();
  ctx.translate(-1.28, 0.74);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 0.42);
  ctx.stroke();
  ctx.translate(0, 0.44);
  ctx.rotate(dishOsc);
  ctx.strokeStyle = active ? '#fef08a' : '#f8fafc';
  ctx.lineWidth = 0.065;
  ctx.beginPath();
  ctx.arc(0, 0.16, 0.28, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.restore();

  // Solar/battery stripes
  ctx.fillStyle = active ? '#ffffff' : accent;
  ctx.fillRect(-1.82, 0.28, 1.5, 0.14);
}

function drawAeroFlux(ctx: CanvasRenderingContext2D, spec: EffectiveVehicleSpec, accent: string, active: boolean): void {
  const hw = spec.width * 0.5;
  // Twin dorsal stabilizer fins
  ctx.fillStyle = '#312e81';
  ctx.beginPath();
  ctx.moveTo(-hw + 0.1, 0.34);
  ctx.lineTo(-hw - 0.12, 0.86);
  ctx.lineTo(-0.78, 0.46);
  ctx.closePath();
  ctx.fill();

  // Sleek hover catamaran fuselage (metallic indigo gradient)
  ctx.fillStyle = drawMetallicBody(ctx, '#312e68', '#141733', 0.72, -0.16);
  ctx.strokeStyle = '#c4b5fd';
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  ctx.moveTo(-hw, 0.08);
  ctx.lineTo(-hw + 0.18, 0.42);
  ctx.lineTo(-0.46, 0.68);
  ctx.lineTo(0.65, 0.54);
  ctx.lineTo(hw + 0.14, 0.08);
  ctx.lineTo(hw - 0.22, -0.14);
  ctx.lineTo(-hw + 0.2, -0.14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bubble fighter canopy
  drawWindow(ctx, () => {
    ctx.moveTo(-0.34, 0.4);
    ctx.lineTo(-0.08, 0.64);
    ctx.lineTo(0.58, 0.5);
    ctx.lineTo(0.86, 0.28);
  });

  // Recessed downward hover duct rings
  for (const dx of [-0.95, 0.95]) {
    ctx.fillStyle = active ? '#e9d5ff' : accent;
    ctx.fillRect(dx - 0.26, -0.16, 0.52, 0.08);
  }
}

function drawVortexGT(ctx: CanvasRenderingContext2D, spec: EffectiveVehicleSpec, accent: string, active: boolean): void {
  const hw = spec.width * 0.5;
  // Multi-element rally rear wing
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  ctx.moveTo(-hw + 0.26, 0.38);
  ctx.lineTo(-hw + 0.08, 0.84);
  ctx.stroke();
  ctx.fillStyle = active ? '#ffffff' : accent;
  ctx.fillRect(-hw - 0.22, 0.80, 0.62, 0.1);

  // Rally coupe silhouette (metallic gradient)
  ctx.fillStyle = drawMetallicBody(ctx, '#382236', '#16101f', 0.82, -0.1);
  ctx.strokeStyle = '#fda4af';
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  ctx.moveTo(-hw, 0.04);
  ctx.lineTo(-hw + 0.14, 0.44);
  ctx.lineTo(-0.74, 0.52);
  ctx.lineTo(-0.24, 0.78);
  ctx.lineTo(0.58, 0.66);
  ctx.lineTo(1.14, 0.36);
  ctx.lineTo(hw, 0.14);
  ctx.lineTo(hw - 0.1, -0.08);
  ctx.lineTo(-hw + 0.1, -0.08);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Hood rally scoop
  ctx.fillStyle = '#334155';
  ctx.fillRect(0.68, 0.42, 0.36, 0.09);

  // Window
  drawWindow(ctx, () => {
    ctx.moveTo(-0.42, 0.46);
    ctx.lineTo(-0.18, 0.72);
    ctx.lineTo(0.5, 0.6);
    ctx.lineTo(0.74, 0.38);
  });

  // Side livery stripe & number door panel
  ctx.fillStyle = accent;
  ctx.fillRect(-0.56, 0.14, 1.05, 0.12);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-0.26, 0.06, 0.44, 0.26);
  // Rally fog-light pod on nose
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.arc(hw - 0.1, 0.22, 0.08, 0, Math.PI * 2);
  ctx.fill();
}

function drawIronMammoth(ctx: CanvasRenderingContext2D, spec: EffectiveVehicleSpec, accent: string, active: boolean, timeSec: number): void {
  const hw = spec.width * 0.5;
  // Twin vertical chrome exhaust stacks behind cab
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0.18, 0.9, 0.12, 0.62);
  if (active) {
    ctx.fillStyle = `rgba(251, 146, 60, ${0.55 + Math.sin(timeSec * 30) * 0.25})`;
    ctx.fillRect(0.18, 1.52, 0.12, 0.2);
  }

  // Massive armored hull + angled V-plow (metallic industrial gradient)
  ctx.fillStyle = drawMetallicBody(ctx, '#473e30', '#1c1813', 1.4, -0.1);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  ctx.moveTo(-hw, 0.08);
  ctx.lineTo(-hw - 0.08, 0.96);
  ctx.lineTo(-0.46, 0.98);
  ctx.lineTo(-0.22, 1.38);
  ctx.lineTo(1.24, 1.36);
  ctx.lineTo(1.78, 0.78);
  ctx.lineTo(hw, 0.6);
  ctx.lineTo(hw + 0.22, 0.12); // V-plow tip
  ctx.lineTo(hw - 0.1, -0.08);
  ctx.lineTo(-hw + 0.18, -0.08);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Armored windshield slit
  drawWindow(ctx, () => {
    ctx.moveTo(0.16, 0.9);
    ctx.lineTo(0.24, 1.24);
    ctx.lineTo(1.14, 1.22);
    ctx.lineTo(1.52, 0.84);
  });

  // Hazard yellow chevron stripes along lower flank
  ctx.fillStyle = active ? '#fef08a' : accent;
  for (let x = -hw + 0.35; x < hw - 0.5; x += 0.55) {
    ctx.beginPath();
    ctx.moveTo(x, 0.12);
    ctx.lineTo(x + 0.24, 0.12);
    ctx.lineTo(x + 0.38, 0.38);
    ctx.lineTo(x + 0.14, 0.38);
    ctx.closePath();
    ctx.fill();
  }
}

function drawFrostbite(ctx: CanvasRenderingContext2D, spec: EffectiveVehicleSpec, accent: string, active: boolean, timeSec: number): void {
  const hw = spec.width * 0.5;
  // Snow-cat angled cabin & rear gear box (metallic arctic gradient)
  ctx.fillStyle = drawMetallicBody(ctx, '#214870', '#0e2238', 1.08, 0);
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(-hw, 0.12);
  ctx.lineTo(-hw + 0.12, 0.68);
  ctx.lineTo(-0.46, 0.68);
  ctx.lineTo(-0.22, 1.06);
  ctx.lineTo(0.76, 1.06);
  ctx.lineTo(1.18, 0.56);
  ctx.lineTo(hw, 0.34);
  ctx.lineTo(hw - 0.12, 0.02);
  ctx.lineTo(-hw + 0.12, 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wide arctic panoramic glass
  drawWindow(ctx, () => {
    ctx.moveTo(-0.18, 0.66);
    ctx.lineTo(-0.08, 0.98);
    ctx.lineTo(0.7, 0.98);
    ctx.lineTo(1.04, 0.6);
  });

  // Amber emergency roof beacon
  const pulse = Math.sin(timeSec * 8) > 0;
  ctx.fillStyle = pulse ? '#fb923c' : '#7c2d12';
  ctx.fillRect(0.18, 1.08, 0.22, 0.12);

  // Heated arctic trim
  ctx.fillStyle = active ? '#ffffff' : accent;
  ctx.fillRect(-hw + 0.24, 0.22, spec.width - 0.55, 0.12);
}

function drawRocketR(ctx: CanvasRenderingContext2D, spec: EffectiveVehicleSpec, accent: string, active: boolean, timeSec: number): void {
  const hw = spec.width * 0.5;
  // Massive twin rear angled rocket thruster nozzles
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = '#fda4af';
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  ctx.moveTo(-hw + 0.45, 0.16);
  ctx.lineTo(-hw - 0.3, 0.36);
  ctx.lineTo(-hw - 0.3, -0.02);
  ctx.lineTo(-hw + 0.45, 0.04);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-hw + 0.38, 0.46);
  ctx.lineTo(-hw - 0.22, 0.62);
  ctx.lineTo(-hw - 0.22, 0.32);
  ctx.lineTo(-hw + 0.38, 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Streamlined rocket buggy body (metallic crimson-slate gradient)
  ctx.fillStyle = drawMetallicBody(ctx, '#3d2034', '#180d16', 0.7, -0.1);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  ctx.moveTo(-hw + 0.28, 0.02);
  ctx.lineTo(-hw + 0.32, 0.48);
  ctx.lineTo(-0.22, 0.68);
  ctx.lineTo(0.68, 0.48);
  ctx.lineTo(hw + 0.18, 0.1);
  ctx.lineTo(hw - 0.16, -0.08);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Side pressurized fuel tank cylinder
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(-0.85, 0.18, 1.12, 0.22, 0.1);
  ctx.fill();

  if (active) {
    const f = 1 + Math.sin(timeSec * 55) * 0.22;
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.moveTo(-hw - 0.26, 0.56);
    ctx.lineTo(-hw - 1.75 * f, 0.36);
    ctx.lineTo(-hw - 0.26, 0.04);
    ctx.closePath();
    ctx.fill();
  }
}

function drawArachnidCore(ctx: CanvasRenderingContext2D, spec: EffectiveVehicleSpec, accent: string, active: boolean, timeSec: number): void {
  const hw = spec.width * 0.42;
  // Domed armored spider carapace (metallic emerald-navy gradient)
  ctx.fillStyle = drawMetallicBody(ctx, '#1b4037', '#0a1c19', 0.75, -0.15);
  ctx.strokeStyle = '#a3e635';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(-hw, 0.06);
  ctx.lineTo(-hw + 0.35, 0.48);
  ctx.lineTo(0, 0.72);
  ctx.lineTo(hw - 0.35, 0.48);
  ctx.lineTo(hw, 0.06);
  ctx.lineTo(0, -0.14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing emerald core eye sensor
  const glow = 0.65 + Math.sin(timeSec * 6) * 0.25;
  ctx.fillStyle = active ? '#ffffff' : `rgba(52, 211, 153, ${glow})`;
  ctx.beginPath();
  ctx.arc(0.95, 0.24, 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillRect(-0.9, 0.14, 1.5, 0.1);
}

function drawPhoenixZ(ctx: CanvasRenderingContext2D, spec: EffectiveVehicleSpec, accent: string, active: boolean, timeSec: number): void {
  const hw = spec.width * 0.5;
  // Transforming mechanical wings — fold tight in standard mode, sweep open in Apex Transform!
  ctx.save();
  if (active) {
    const flap = Math.sin(timeSec * 14) * 0.06;
    ctx.fillStyle = 'rgba(251, 146, 60, 0.85)';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 0.04;
    ctx.beginPath();
    ctx.moveTo(-0.5, 0.42);
    ctx.lineTo(-1.85, 1.24 + flap);
    ctx.lineTo(-1.45, 0.72);
    ctx.lineTo(-2.15, 0.92 + flap);
    ctx.lineTo(-1.1, 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Folded aero wing fin
    ctx.fillStyle = '#3b1d14';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 0.04;
    ctx.beginPath();
    ctx.moveTo(-hw + 0.12, 0.38);
    ctx.lineTo(-hw - 0.18, 0.78);
    ctx.lineTo(-0.68, 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Apex sculpted hyper chassis (metallic bronze-obsidian gradient)
  ctx.fillStyle = drawMetallicBody(ctx, '#3d2622', '#170f10', 0.82, -0.1);
  ctx.strokeStyle = active ? '#fef08a' : accent;
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(-hw, 0.06);
  ctx.lineTo(-hw + 0.18, 0.46);
  ctx.lineTo(-0.62, 0.56);
  ctx.lineTo(-0.14, 0.8);
  ctx.lineTo(0.68, 0.62);
  ctx.lineTo(hw + 0.1, 0.12);
  ctx.lineTo(hw - 0.14, -0.08);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawWindow(ctx, () => {
    ctx.moveTo(-0.34, 0.46);
    ctx.lineTo(-0.08, 0.74);
    ctx.lineTo(0.6, 0.56);
    ctx.lineTo(0.84, 0.34);
  });

  // Glowing golden energy core strip
  ctx.fillStyle = active ? '#fef08a' : accent;
  ctx.fillRect(-1.15, 0.18, 1.95, 0.11);
}

function drawAbilityThrusters(
  ctx: CanvasRenderingContext2D,
  spec: EffectiveVehicleSpec,
  active: boolean,
  timeSec: number,
): void {
  if (!active) return;
  const f = 0.92 + Math.sin(timeSec * 48) * 0.22;
  const tail = -spec.width * 0.48;
  const outer =
    spec.ability.id === 'arc_pulse'
      ? '#22d3ee'
      : spec.ability.id === 'cryo_studs'
        ? '#7dd3fc'
        : spec.ability.id === 'diff_lock' || spec.ability.id === 'articulation_stance'
          ? '#a3e635'
          : '#fb923c';
  // Outer soft glow plume
  const g = ctx.createLinearGradient(tail, 0.16, tail - 1.55 * f, 0.16);
  g.addColorStop(0, outer);
  g.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(tail, 0.34);
  ctx.lineTo(tail - 1.55 * f, 0.16);
  ctx.lineTo(tail, -0.02);
  ctx.closePath();
  ctx.fill();

  // White-hot inner shock core
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(tail, 0.24);
  ctx.lineTo(tail - 0.78 * f, 0.16);
  ctx.lineTo(tail, 0.08);
  ctx.closePath();
  ctx.fill();
}

function drawVehicleLights(
  ctx: CanvasRenderingContext2D,
  spec: EffectiveVehicleSpec,
  braking: boolean,
  accent: string,
): void {
  const hw = spec.width * 0.5;
  // Layered volumetric headlight beam cone
  const beam = ctx.createLinearGradient(hw * 0.9, 0.18, hw + 4.2, -0.25);
  beam.addColorStop(0, 'rgba(224, 242, 254, 0.36)');
  beam.addColorStop(0.45, 'rgba(125, 211, 252, 0.14)');
  beam.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(hw * 0.88, 0.26);
  ctx.lineTo(hw + 4.2, 0.86);
  ctx.lineTo(hw + 4.2, -0.95);
  ctx.lineTo(hw * 0.88, 0.04);
  ctx.closePath();
  ctx.fill();

  // Headlight lens & soft bloom
  const hlBloom = ctx.createRadialGradient(hw - 0.04, 0.21, 0.02, hw - 0.04, 0.21, 0.26);
  hlBloom.addColorStop(0, 'rgba(255,255,255,0.85)');
  hlBloom.addColorStop(1, 'rgba(186,230,253,0)');
  ctx.fillStyle = hlBloom;
  ctx.beginPath();
  ctx.arc(hw - 0.04, 0.21, 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(hw - 0.14, 0.16, 0.14, 0.1);

  // Tail / brake light (flares luminous crimson when braking!)
  ctx.fillStyle = braking ? '#ff2d20' : '#7f1d1d';
  ctx.fillRect(-hw, 0.16, 0.14, 0.11);
  if (braking) {
    const brBloom = ctx.createRadialGradient(-hw - 0.02, 0.22, 0.03, -hw - 0.02, 0.22, 0.52);
    brBloom.addColorStop(0, 'rgba(255, 70, 70, 0.72)');
    brBloom.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = brBloom;
    ctx.beginPath();
    ctx.arc(-hw - 0.02, 0.22, 0.52, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = accent + 'aa';
    ctx.fillRect(-hw + 0.02, 0.08, 0.09, 0.045);
  }
}

/* -------------------------------------------------------------------------- */
/* Individual Wheel & Rim Rendering                                           */
/* -------------------------------------------------------------------------- */

function drawVehicleWheel(
  ctx: CanvasRenderingContext2D,
  style: EffectiveVehicleSpec['bodyStyle'],
  r: number,
  wx: number,
  wy: number,
  angle: number,
  grounded: boolean,
  accent: string,
  abilityActive: boolean,
  wheelStyle: NonNullable<EffectiveVehicleSpec['wheelStyle']> = 'sport',
  braking = false,
): void {
  ctx.save();
  ctx.translate(wx, wy);

  // Static inner brake caliper glowing crimson/amber while braking
  ctx.save();
  ctx.rotate(-angle);

  // Tire outer rubber with subtle sidewall shading
  ctx.fillStyle = style === 'aero_coupe' ? '#0d1321' : '#0b1220';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Tread lug style matched to vehicle type
  const lugs = wheelStyle === 'beadlock' || style === 'ev_truck' || style === 'mammoth' ? 12 : style === 'hyper' ? 8 : 10;
  ctx.strokeStyle = wheelStyle === 'beadlock' ? '#64748b' : style === 'ev_truck' || style === 'mammoth' ? '#475569' : '#334155';
  ctx.lineWidth = Math.max(2, r * (wheelStyle === 'beadlock' || style === 'ev_truck' ? 0.2 : 0.14));
  for (let k = 0; k < lugs; k++) {
    const a = (k / lugs) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, a, a + 0.22);
    ctx.stroke();
  }

  // Inner metallic brake rotor + rim
  const rimRatio = wheelStyle === 'cyber' || style === 'hyper' || style === 'aero_coupe' ? 0.68 : style === 'ev_truck' ? 0.48 : 0.58;
  ctx.fillStyle = '#182235';
  ctx.beginPath();
  ctx.arc(0, 0, r * rimRatio, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = braking ? 'rgba(251, 113, 133, 0.8)' : 'rgba(100, 116, 139, 0.32)';
  ctx.lineWidth = Math.max(1.5, r * 0.1);
  ctx.beginPath();
  ctx.arc(0, 0, r * (rimRatio * 0.62), 0, Math.PI * 2);
  ctx.stroke();

  if (wheelStyle === 'turbine') {
    // 8-blade swept aero turbine fan
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1.8, r * 0.085);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.16, Math.sin(a) * r * 0.16);
      ctx.lineTo(Math.cos(a + 0.35) * r * (rimRatio - 0.05), Math.sin(a + 0.35) * r * (rimRatio - 0.05));
      ctx.stroke();
    }
  } else if (wheelStyle === 'beadlock') {
    // Heavy bolted outer beadlock ring
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = Math.max(2, r * 0.1);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r * (rimRatio - 0.08), Math.sin(a) * r * (rimRatio - 0.08));
      ctx.stroke();
    }
    ctx.fillStyle = '#f8fafc';
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * (rimRatio + 0.04), Math.sin(a) * r * (rimRatio + 0.04), Math.max(1.2, r * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (wheelStyle === 'cyber') {
    // Twin concentric neon cyber rings + crosshair spokes
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.8, r * 0.07);
    ctx.beginPath();
    ctx.arc(0, 0, r * (rimRatio * 0.56), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#e2e8f0';
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.18, Math.sin(a) * r * 0.18);
      ctx.lineTo(Math.cos(a) * r * (rimRatio - 0.04), Math.sin(a) * r * (rimRatio - 0.04));
      ctx.stroke();
    }
  } else {
    // Default Sport spoke pattern
    const spokes = style === 'six_wheeler' ? 6 : style === 'arachnid' ? 4 : 5;
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = Math.max(1.8, r * 0.095);
    for (let k = 0; k < spokes; k++) {
      const a = (k / spokes) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r * (rimRatio - 0.06), Math.sin(a) * r * (rimRatio - 0.06));
      ctx.stroke();
    }
  }

  // Rim accent ring
  ctx.strokeStyle = abilityActive ? '#fef08a' : grounded ? accent : '#94a3b8';
  ctx.lineWidth = Math.max(1.8, r * 0.08);
  ctx.beginPath();
  ctx.arc(0, 0, r * (rimRatio - 0.04), 0, Math.PI * 2);
  ctx.stroke();

  // Center axle hub
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}
