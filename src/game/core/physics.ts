import {
  AIR_DENSITY,
  BUMP_STOP_MULT,
  BUMP_STOP_RATIO,
  FLIP_LOCK_DURATION,
  GRAVITY,
  INVERTED_ANGLE_RAD,
  LOW_FUEL_STOP_DURATION,
  MAX_ANGULAR_SPEED,
  MAX_LINEAR_SPEED_X,
  MAX_LINEAR_SPEED_Y,
  MAX_SUSPENSION_FORCE_MULT,
  MAX_WHEEL_OMEGA,
} from './constants';
import {
  AbilityModifiers,
  updateAbilityAndMods,
} from './ability';
import {
  probeWheelAgainstTerrain,
  resolveHullTerrainCollisions,
  resolveObstacleCollisions,
  WheelProbeResult,
} from './collision';
import { clamp, wrapAngle } from './rng';
import { TerrainQuery } from './terrain';
import { WeatherPhysicsModifiers } from './weather';
import {
  EffectiveVehicleSpec,
  InputState,
  InterpolatedRenderPose,
  PhysicsStepEvents,
  TerrainSample,
  VehiclePhysicsState,
} from './types';

// Pre-allocated scratch buffers (zero heap allocation inside physics substep)
const SCRATCH_PROBE: WheelProbeResult = {
  grounded: false,
  contactX: 0,
  contactY: 0,
  normalX: 0,
  normalY: 1,
  compression: 0,
  wheelCenterX: 0,
  wheelCenterY: 0,
  bottomOutPenetration: 0,
  frictionMod: 1,
};

const SCRATCH_SPAWN_SAMPLE: TerrainSample = {
  x: 0,
  y: 0,
  nx: 0,
  ny: 1,
  slope: 0,
  frictionMod: 1,
};

const SCRATCH_MODS: AbilityModifiers = {
  torqueMult: 1,
  gripMult: 1,
  iceGripBonus: 0,
  downforceMult: 1,
  dragMult: 1,
  gravityMult: 1,
  stiffnessMult: 1,
  extraRestLength: 0,
  fuelBurnMult: 1,
  extraFuelDrainRate: 0,
  rearJetThrust: 0,
  hoverLiftForce: 0,
  topSpeedCapMult: 1,
};

export function createEmptyStepEvents(): PhysicsStepEvents {
  return {
    impactStrength: 0,
    impactX: 0,
    impactY: 0,
    landedStrength: 0,
    abilityTriggered: false,
    phoenixTriggered: false,
    obstacleHit: null,
    skidIntensity: 0,
    gameOverReason: null,
  };
}

export function resetStepEvents(events: PhysicsStepEvents): void {
  events.impactStrength = 0;
  events.impactX = 0;
  events.impactY = 0;
  events.landedStrength = 0;
  events.abilityTriggered = false;
  events.phoenixTriggered = false;
  events.obstacleHit = null;
  events.skidIntensity = 0;
  events.gameOverReason = null;
}

/**
 * Evaluates piecewise-linear normalized torque curve C(q) for q in [0, 1].
 */
export function evaluateTorqueCurve(curve: Array<[number, number]>, rpmRatio: number): number {
  const q = clamp(rpmRatio, 0, 1);
  if (curve.length === 0) return 1;
  if (q <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [q1, t1] = curve[i];
    if (q <= q1) {
      const [q0, t0] = curve[i - 1];
      const span = q1 - q0;
      const frac = span > 1e-6 ? (q - q0) / span : 0;
      return t0 + (t1 - t0) * frac;
    }
  }
  return curve[curve.length - 1][1];
}

/**
 * Smooth Pacejka-lite longitudinal tire traction curve peaking near |slip| = 0.20.
 */
export function evaluateTireSlipCurve(slipRatio: number): number {
  return Math.sin(1.45 * Math.atan(7.0 * slipRatio));
}

/**
 * Spawns a vehicle cleanly above the terrain at static equilibrium sag so the opening frame
 * settles immediately with zero bounce or wall overlap.
 */
export function createInitialVehicleState(
  spec: EffectiveVehicleSpec,
  terrain: TerrainQuery,
  spawnX = 2.0,
): VehiclePhysicsState {
  terrain.sample(spawnX, SCRATCH_SPAWN_SAMPLE);
  const avgRest =
    spec.wheels.reduce((sum, w) => sum + w.restLength + w.radius - w.mountY, 0) /
    spec.wheels.length;
  // Approximate 30% static sag on spawn
  const spawnY = SCRATCH_SPAWN_SAMPLE.y + avgRest * 0.78;
  const slopeAngle = Math.atan2(SCRATCH_SPAWN_SAMPLE.slope, 1);

  const cosA = Math.cos(slopeAngle);
  const sinA = Math.sin(slopeAngle);

  return {
    x: spawnX,
    y: spawnY,
    vx: 0,
    vy: 0,
    angle: slopeAngle,
    omega: 0,
    fuel: spec.fuelCapacity,
    hp: spec.maxHp,
    engineRpm: spec.idleRpm,
    throttle: 0,
    brakeActive: false,
    groundedCount: 0,
    wheels: spec.wheels.map((w) => {
      const mx = spawnX + w.mountX * cosA - w.mountY * sinA;
      const my = spawnY + w.mountX * sinA + w.mountY * cosA;
      return {
        id: w.id,
        role: w.role,
        worldX: mx + sinA * w.restLength,
        worldY: my - cosA * w.restLength,
        vx: 0,
        vy: 0,
        mountWorldX: mx,
        mountWorldY: my,
        compression: 0,
        extensionVel: 0,
        angle: 0,
        omega: 0,
        grounded: false,
        contactX: mx,
        contactY: my - w.radius,
        normalX: 0,
        normalY: 1,
        slipRatio: 0,
        normalForce: 0,
        tractionForce: 0,
        surfaceFriction: 1,
      };
    }),
    airTime: 0,
    airStartX: spawnX,
    airRotationAccum: 0,
    frontFlips: 0,
    backFlips: 0,
    wheelieTimer: 0,
    flipLockTimer: 0,
    lowFuelStopTimer: 0,
    lastImpactSpeed: 0,
    headImpactFatal: false,
    collisionCount: 0,
    abilityActive: false,
    abilityTimer: 0,
    abilityCooldown: 0,
    abilityCharge: 1,
    phoenixUsed: false,
    landingDampTimer: 0,
    distance: 0,
    maxDistance: 0,
    isInverted: false,
    overSpeedClamped: false,
  };
}

/**
 * Copies physics pose into a pre-allocated render pose snapshot (zero GC).
 */
export function captureRenderPose(state: VehiclePhysicsState, out: InterpolatedRenderPose): void {
  out.x = state.x;
  out.y = state.y;
  out.angle = state.angle;
  out.brakeActive = state.brakeActive;
  out.throttle = state.throttle;
  for (let i = 0; i < state.wheels.length; i++) {
    const src = state.wheels[i];
    if (!out.wheels[i]) {
      out.wheels[i] = {
        worldX: src.worldX,
        worldY: src.worldY,
        mountWorldX: src.mountWorldX,
        mountWorldY: src.mountWorldY,
        angle: src.angle,
        compression: src.compression,
        grounded: src.grounded,
        slipRatio: src.slipRatio,
        normalForce: src.normalForce,
      };
    } else {
      const dst = out.wheels[i];
      dst.worldX = src.worldX;
      dst.worldY = src.worldY;
      dst.mountWorldX = src.mountWorldX;
      dst.mountWorldY = src.mountWorldY;
      dst.angle = src.angle;
      dst.compression = src.compression;
      dst.grounded = src.grounded;
      dst.slipRatio = src.slipRatio;
      dst.normalForce = src.normalForce;
    }
  }
}

export function interpolateRenderPose(
  prev: InterpolatedRenderPose,
  curr: InterpolatedRenderPose,
  alpha: number,
  out: InterpolatedRenderPose,
): void {
  const t = clamp(alpha, 0, 1);
  out.x = prev.x + (curr.x - prev.x) * t;
  out.y = prev.y + (curr.y - prev.y) * t;
  const dAngle = wrapAngle(curr.angle - prev.angle);
  out.angle = prev.angle + dAngle * t;
  out.brakeActive = curr.brakeActive;
  out.throttle = curr.throttle;

  for (let i = 0; i < curr.wheels.length; i++) {
    const pw = prev.wheels[i] ?? curr.wheels[i];
    const cw = curr.wheels[i];
    if (!out.wheels[i]) {
      out.wheels[i] = { ...cw };
      continue;
    }
    const ow = out.wheels[i];
    ow.worldX = pw.worldX + (cw.worldX - pw.worldX) * t;
    ow.worldY = pw.worldY + (cw.worldY - pw.worldY) * t;
    ow.mountWorldX = pw.mountWorldX + (cw.mountWorldX - pw.mountWorldX) * t;
    ow.mountWorldY = pw.mountWorldY + (cw.mountWorldY - pw.mountWorldY) * t;
    ow.angle = pw.angle + (cw.angle - pw.angle) * t;
    ow.compression = pw.compression + (cw.compression - pw.compression) * t;
    ow.grounded = cw.grounded;
    ow.slipRatio = cw.slipRatio;
    ow.normalForce = cw.normalForce;
  }
}

/**
 * Advances vehicle physics by exactly ONE fixed timestep `dt` (1/120 s).
 * Zero allocations inside the hot path.
 */
export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  spec: EffectiveVehicleSpec,
  input: InputState,
  terrain: TerrainQuery,
  dt: number,
  biomeGravityScale: number,
  biomeIsIcy: boolean,
  eventsOut: PhysicsStepEvents,
  weatherMods?: WeatherPhysicsModifiers | null,
): void {
  resetStepEvents(eventsOut);

  const wFrictionMult = weatherMods ? weatherMods.frictionMult : 1;
  const wDragMult = weatherMods ? weatherMods.dragMult : 1;
  const wForceX = weatherMods ? weatherMods.windForceX : 0;
  const wTorqueFactor = weatherMods ? weatherMods.windTorqueFactor : 0;

  const prevGrounded = state.groundedCount;
  const prevVy = state.vy;
  const prevAngle = state.angle;

  // Update balanced special ability & modifiers
  if (updateAbilityAndMods(state, spec, input, dt, biomeIsIcy, SCRATCH_MODS)) {
    eventsOut.abilityTriggered = true;
  }

  // Smooth throttle command (0 when fuel is completely empty)
  const hasFuel = state.fuel > 0;
  let targetThrottle = 0;
  if (input.gas && !input.brake) targetThrottle = 1;
  else if (input.brake && !input.gas) targetThrottle = -1;

  state.throttle += (targetThrottle - state.throttle) * Math.min(1, dt * 16);
  if (Math.abs(state.throttle) < 0.005 && targetThrottle === 0) state.throttle = 0;

  // Fuel consumption proportional to throttle load + ability drain
  if (hasFuel) {
    const loadFactor = Math.abs(state.throttle) * (input.gas ? 1.0 : 0.45);
    const idleDrain = 0.14;
    const drain =
      spec.fuelBurnRate * (idleDrain + loadFactor * 0.86) * SCRATCH_MODS.fuelBurnMult +
      SCRATCH_MODS.extraFuelDrainRate;
    state.fuel = Math.max(0, state.fuel - drain * dt);
  }

  const driveThrottle = hasFuel ? state.throttle : 0;

  const cosA = Math.cos(state.angle);
  const sinA = Math.sin(state.angle);

  // Chassis local down vector (0, -1) rotated by angle
  const dirX = sinA;
  const dirY = -cosA;

  // Accumulate net forces & torque around CoM (including horizontal weather wind force)
  let netFx = wForceX;
  const effVehGrav = spec.vehicleGravityScale ?? 1;
  let netFy = -spec.mass * GRAVITY * biomeGravityScale * effVehGrav * SCRATCH_MODS.gravityMult;
  let netTorque = 0;

  // Rear jet thrust ability (Rocket R)
  if (SCRATCH_MODS.rearJetThrust > 0 && hasFuel) {
    netFx += cosA * SCRATCH_MODS.rearJetThrust;
    netFy += sinA * SCRATCH_MODS.rearJetThrust;
  }

  // Gentle two-point hover stabilization for Chapter 2 Hover Skiff (keeps hidden wheel collision fallback)
  if (spec.isHoverSkiff) {
    netTorque += -wrapAngle(state.angle) * spec.inertia * 1.4;
  }

  // Ground-effect hover cushion ability (AeroFlux)
  if (SCRATCH_MODS.hoverLiftForce > 0 && hasFuel) {
    terrain.sample(state.x, SCRATCH_SPAWN_SAMPLE);
    const clearance = state.y - SCRATCH_SPAWN_SAMPLE.y;
    if (clearance < 3.6) {
      const cushion = clamp(1 - clearance / 3.6, 0.25, 1.0);
      netFy += SCRATCH_MODS.hoverLiftForce * cushion;
      // Gentle upright stabilization while hovering
      netTorque += -wrapAngle(state.angle) * spec.inertia * 2.2;
    }
  }

  // Count driven wheels and compute mean driven wheel omega for RPM
  let drivenCount = 0;
  let sumDrivenOmega = 0;
  for (let i = 0; i < spec.wheels.length; i++) {
    if (spec.wheels[i].driven) {
      drivenCount++;
      sumDrivenOmega += Math.abs(state.wheels[i].omega);
    }
  }
  const avgDrivenOmega = drivenCount > 0 ? sumDrivenOmega / drivenCount : 0;

  // Derive RPM from drivetrain speed (rad/s -> RPM)
  const wheelRpm = (avgDrivenOmega * spec.gearRatio * 60) / (Math.PI * 2);
  const targetRpm = clamp(
    spec.idleRpm + wheelRpm + (hasFuel && input.gas ? 650 : 0),
    spec.idleRpm,
    spec.redlineRpm,
  );
  state.engineRpm += (targetRpm - state.engineRpm) * Math.min(1, dt * 14);
  const rpmRatio = (state.engineRpm - spec.idleRpm) / Math.max(1, spec.redlineRpm - spec.idleRpm);
  const curveFactor = evaluateTorqueCurve(spec.torqueCurve, rpmRatio);

  const forwardSpeed = state.vx * cosA + state.vy * sinA;
  const isBraking = input.brake && forwardSpeed > 0.7;
  state.brakeActive = isBraking;

  // Realistic low-gear + differential final-drive ratio so SI torque curves climb steep grades
  const lowGearFactor = 2.4;

  // Compute drive torque (or reverse torque)
  let totalDriveTorque = 0;
  if (driveThrottle > 0) {
    totalDriveTorque =
      driveThrottle *
      spec.peakTorque *
      SCRATCH_MODS.torqueMult *
      curveFactor *
      spec.gearRatio *
      lowGearFactor *
      spec.drivetrainEff;
  } else if (driveThrottle < 0 && !isBraking) {
    // Reverse gear capped at 55% peak torque
    totalDriveTorque =
      driveThrottle *
      spec.peakTorque *
      0.55 *
      curveFactor *
      spec.gearRatio *
      lowGearFactor *
      spec.drivetrainEff;
  }

  const maxWheelForce = spec.mass * GRAVITY * MAX_SUSPENSION_FORCE_MULT;
  const dampBoost = state.landingDampTimer > 0 ? 1.28 : 1.0;
  if (state.landingDampTimer > 0) {
    state.landingDampTimer = Math.max(0, state.landingDampTimer - dt);
  }

  let groundedCount = 0;
  let maxSkid = 0;

  // Independent per-wheel suspension, contact, traction, and rotational dynamics
  for (let i = 0; i < spec.wheels.length; i++) {
    const ws = spec.wheels[i];
    const wState = state.wheels[i];
    const wInertia = spec.wheelInertia[i];

    // Local mount transformed to world coordinates
    const mRelX = ws.mountX * cosA - ws.mountY * sinA;
    const mRelY = ws.mountX * sinA + ws.mountY * cosA;
    const mx = state.x + mRelX;
    const my = state.y + mRelY;

    const prevComp = wState.compression;
    const prevWx = wState.worldX;
    const prevWy = wState.worldY;

    const effRest = ws.restLength + SCRATCH_MODS.extraRestLength;
    const effTravel = ws.maxTravel + SCRATCH_MODS.extraRestLength;

    probeWheelAgainstTerrain(
      terrain,
      mx,
      my,
      dirX,
      dirY,
      effRest,
      effTravel,
      ws.radius,
      SCRATCH_PROBE,
    );

    wState.mountWorldX = mx;
    wState.mountWorldY = my;
    wState.worldX = SCRATCH_PROBE.wheelCenterX;
    wState.worldY = SCRATCH_PROBE.wheelCenterY;
    wState.vx = (wState.worldX - prevWx) / dt;
    wState.vy = (wState.worldY - prevWy) / dt;
    wState.grounded = SCRATCH_PROBE.grounded;
    wState.compression = SCRATCH_PROBE.compression;
    wState.contactX = SCRATCH_PROBE.contactX;
    wState.contactY = SCRATCH_PROBE.contactY;
    wState.normalX = SCRATCH_PROBE.normalX;
    wState.normalY = SCRATCH_PROBE.normalY;
    wState.surfaceFriction = SCRATCH_PROBE.frictionMod;

    // Torque applied directly to wheel axle
    let wheelTorque = ws.driven && drivenCount > 0 ? totalDriveTorque / drivenCount : 0;

    // Service braking opposes wheel rotation smoothly (hydraulic disc ratio)
    if (isBraking) {
      const brkTorque = (spec.brakeTorque * 2.1) / spec.wheels.length;
      const targetDir = Math.abs(wState.omega) > 0.15 ? Math.sign(wState.omega) : Math.sign(forwardSpeed);
      wheelTorque -= targetDir * brkTorque;
    } else if (!input.gas && !input.brake && Math.abs(wState.omega) > 0.1) {
      // Mild engine braking / drivetrain drag
      wheelTorque -= wState.omega * 8.5;
    }

    if (wState.grounded) {
      groundedCount++;

      // Hard projection on full bottom-out prevents wheel rim tunneling
      if (SCRATCH_PROBE.bottomOutPenetration > 0) {
        const push = Math.min(SCRATCH_PROBE.bottomOutPenetration * 0.72, 0.35);
        state.x += wState.normalX * push;
        state.y += wState.normalY * push;
      }

      // Strut compression velocity along terrain normal (positive when compressing)
      const rCx = wState.contactX - state.x;
      const rCy = wState.contactY - state.y;
      const vCx = state.vx - state.omega * rCy;
      const vCy = state.vy + state.omega * rCx;
      const vn = vCx * wState.normalX + vCy * wState.normalY;
      const compVel = -vn;
      wState.extensionVel = (wState.compression - prevComp) / dt;

      // Hooke spring + damping + progressive bump stop near full travel
      const effStiff = ws.stiffness * SCRATCH_MODS.stiffnessMult;
      const bumpStart = effTravel * BUMP_STOP_RATIO;
      const bumpForce =
        wState.compression > bumpStart
          ? BUMP_STOP_MULT * effStiff * (wState.compression - bumpStart)
          : 0;

      const rawNormalForce =
        effStiff * wState.compression + ws.dampingCoeff * dampBoost * compVel + bumpForce;
      const fn = clamp(rawNormalForce, 0, maxWheelForce);
      wState.normalForce = fn;

      // Apply normal suspension force to chassis at wheel mount/contact lever arm
      const fnx = wState.normalX * fn;
      const fny = wState.normalY * fn;
      netFx += fnx;
      netFy += fny;
      netTorque += rCx * fny - rCy * fnx;

      // Tangential tire-ground friction via slip ratio & Pacejka-lite curve
      const tx = wState.normalY;
      const ty = -wState.normalX;
      const vt = vCx * tx + vCy * ty;
      const vRim = wState.omega * ws.radius;

      // Regularized denominator prevents low-speed singularity
      const denom = Math.max(Math.abs(vt), Math.abs(vRim), 1.25);
      const slipRatio = clamp((vRim - vt) / denom, -2.5, 2.5);
      wState.slipRatio = slipRatio;

      const absSlip = Math.abs(slipRatio);
      if (absSlip > 0.25) {
        const skid = clamp((absSlip - 0.25) * 1.15, 0, 1);
        if (skid > maxSkid) maxSkid = skid;
      }

      const muEff =
        (spec.baseTraction + SCRATCH_MODS.iceGripBonus) *
        SCRATCH_PROBE.frictionMod *
        SCRATCH_MODS.gripMult *
        wFrictionMult;

      const gripFactor = evaluateTireSlipCurve(slipRatio);
      const rollingDrag = -ws.rollingResistance * fn * Math.sign(vt) * (Math.abs(vt) > 0.08 ? 1 : 0);
      let fLong = clamp(muEff * fn * gripFactor, -muEff * fn, muEff * fn);

      // Gentle top-speed governor for abilities like Diff Lock & Chapter 2 topSpeed profiles
      const effTopCap = SCRATCH_MODS.topSpeedCapMult * (spec.topSpeedMult ?? 1);
      if (vt > MAX_LINEAR_SPEED_X * 0.72 * effTopCap && fLong > 0) {
        fLong *= 0.25;
      }

      wState.tractionForce = fLong;

      const ftx = tx * (fLong + rollingDrag);
      const fty = ty * (fLong + rollingDrag);
      netFx += ftx;
      netFy += fty;
      netTorque += rCx * fty - rCy * ftx;

      // Equal & opposite ground reaction torque on wheel spin
      wheelTorque -= fLong * ws.radius;
      // Rolling resistance torque opposing spin
      wheelTorque -= ws.rollingResistance * fn * ws.radius * Math.sign(wState.omega);

      // Mild drivetrain chassis reaction (subtle wheelie feel under hard acceleration)
      if (ws.driven && driveThrottle > 0) {
        netTorque += driveThrottle * spec.peakTorque * 0.22 * (spec.throttleLeanMult ?? 1);
      }

      // Snap wheel omega gently when stationary and braking to prevent micro-creep
      if (isBraking && Math.abs(vt) < 0.25 && Math.abs(wState.omega) < 0.8) {
        wState.omega = 0;
      }
    } else {
      // Airborne wheel: zero ground force, free spin
      wState.normalForce = 0;
      wState.tractionForce = 0;
      wState.slipRatio = 0;
      wState.extensionVel = 0;
      // Aerodynamic/bearing spin damping
      wheelTorque -= wState.omega * 0.65;
    }

    // Integrate wheel angular velocity & rotation
    wState.omega = clamp(
      wState.omega + (wheelTorque / wInertia) * dt,
      -MAX_WHEEL_OMEGA,
      MAX_WHEEL_OMEGA,
    );
    wState.angle += wState.omega * dt;
  }

  eventsOut.skidIntensity = maxSkid;
  state.groundedCount = groundedCount;

  // Detect landing impact transition (airborne -> grounded)
  if (prevGrounded === 0 && groundedCount > 0 && prevVy < -5.5) {
    state.landingDampTimer = 0.16;
    eventsOut.landedStrength = Math.min(20, -prevVy);
  }

  // Aerodynamic drag & downforce
  const speedSq = state.vx * state.vx + state.vy * state.vy;
  const speed = Math.sqrt(speedSq);
  if (speed > 0.1) {
    const dragMag = 0.5 * AIR_DENSITY * spec.dragArea * SCRATCH_MODS.dragMult * wDragMult * speedSq;
    netFx -= (state.vx / speed) * dragMag;
    netFy -= (state.vy / speed) * dragMag;

    // Speed-proportional downforce along chassis down direction
    const downMag =
      0.5 * AIR_DENSITY * spec.downforceArea * SCRATCH_MODS.downforceMult * state.vx * state.vx;
    netFx += dirX * downMag;
    netFy += dirY * downMag;
  }

  // Manual pitch control (Rotate Left = CCW/+omega, Rotate Right = CW/-omega)
  // Plus intuitive hill-climb air assist when holding gas/brake airborne
  let manualPitch = 0;
  if (input.rotateLeft) manualPitch += 1;
  if (input.rotateRight) manualPitch -= 1;

  if (groundedCount === 0) {
    if (manualPitch === 0) {
      if (input.brake && !input.gas) manualPitch += 0.18; // gentle nose-up air trim
      if (input.gas && !input.brake) manualPitch -= 0.10; // gentle nose-down leveling trim
    }
    netTorque += (manualPitch * spec.airPitchAccel + wTorqueFactor) * spec.inertia;
  } else if (manualPitch !== 0) {
    // Reduced grounded pitch nudge for nose-control over crests and wheelies
    netTorque += manualPitch * spec.airPitchAccel * 0.42 * spec.inertia;
  }

  // Semi-implicit Euler integration
  state.vx = clamp(state.vx + (netFx / spec.mass) * dt, -MAX_LINEAR_SPEED_X, MAX_LINEAR_SPEED_X);
  state.vy = clamp(state.vy + (netFy / spec.mass) * dt, -MAX_LINEAR_SPEED_Y, MAX_LINEAR_SPEED_Y);
  state.x += state.vx * dt;
  state.y += state.vy * dt;

  // Angular damping (slightly higher when grounded for crisp stability)
  const angDamp = groundedCount > 0 ? 1.4 : 0.45;
  state.omega = clamp(
    (state.omega + (netTorque / spec.inertia) * dt) * Math.exp(-angDamp * dt),
    -MAX_ANGULAR_SPEED,
    MAX_ANGULAR_SPEED,
  );
  state.angle += state.omega * dt;

  // Resolve chassis hull collisions against terrain
  const roofOrHeadContact = resolveHullTerrainCollisions(
    state,
    spec,
    terrain,
    cosA,
    sinA,
    eventsOut,
  );

  // Resolve smashable obstacle collisions
  resolveObstacleCollisions(state, spec, terrain, eventsOut);

  // Update airborne, flip rotation, and wheelie telemetry
  if (groundedCount === 0) {
    if (state.airTime === 0) {
      state.airStartX = state.x;
      state.airRotationAccum = 0;
    }
    state.airTime += dt;
    state.airRotationAccum += state.angle - prevAngle;
    state.wheelieTimer = 0;
  } else {
    state.airTime = 0;
    state.airRotationAccum = 0;

    // Detect rear-wheel-only wheelie
    const rearGrounded = state.wheels[0]?.grounded ?? false;
    const frontGrounded = state.wheels[state.wheels.length - 1]?.grounded ?? false;
    if (rearGrounded && !frontGrounded && state.vx > 2.2) {
      state.wheelieTimer += dt;
    } else {
      state.wheelieTimer = 0;
    }
  }

  // Distance tracking
  state.distance = Math.max(0, state.x - 2.0);
  if (state.distance > state.maxDistance) {
    state.maxDistance = state.distance;
  }

  // Rollover / inversion check
  const wrapped = wrapAngle(state.angle);
  const inverted = Math.abs(wrapped) > INVERTED_ANGLE_RAD;
  state.isInverted = inverted;

  if (inverted && (roofOrHeadContact || speed < 2.2)) {
    state.flipLockTimer += dt;

    // Phoenix Z one-time auto-righting recovery (balanced: costs 35% fuel + 25% hull)
    if (
      spec.ability.id === 'afterburn_recovery' &&
      !state.phoenixUsed &&
      state.fuel > spec.fuelCapacity * 0.12 &&
      state.flipLockTimer >= 0.45
    ) {
      state.phoenixUsed = true;
      state.fuel = Math.max(0, state.fuel - spec.fuelCapacity * 0.35);
      state.hp = Math.max(10, state.hp - spec.maxHp * 0.25);
      state.vy = 6.2;
      state.omega = wrapped > 0 ? -4.8 : 4.8;
      state.flipLockTimer = 0;
      eventsOut.phoenixTriggered = true;
    } else if (state.flipLockTimer >= FLIP_LOCK_DURATION) {
      eventsOut.gameOverReason = 'flipped';
    }
  } else {
    state.flipLockTimer = Math.max(0, state.flipLockTimer - dt * 1.5);
  }

  // Fatal impact / hull destroyed checks
  if (state.headImpactFatal) {
    eventsOut.gameOverReason = 'impact';
  } else if (state.hp <= 0) {
    eventsOut.gameOverReason = 'damage';
  }

  // Low / empty fuel stall check
  if (state.fuel <= 0 && Math.abs(state.vx) < 1.1 && Math.abs(state.vy) < 1.1) {
    state.lowFuelStopTimer += dt;
    if (state.lowFuelStopTimer >= LOW_FUEL_STOP_DURATION) {
      eventsOut.gameOverReason = 'fuel';
    }
  } else {
    state.lowFuelStopTimer = 0;
  }
}
