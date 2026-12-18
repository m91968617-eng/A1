import {
  EffectiveVehicleSpec,
  InputState,
  VehiclePhysicsState,
} from './types';

export interface AbilityModifiers {
  torqueMult: number;
  gripMult: number;
  iceGripBonus: number;
  downforceMult: number;
  dragMult: number;
  gravityMult: number;
  stiffnessMult: number;
  extraRestLength: number;
  fuelBurnMult: number;
  extraFuelDrainRate: number;
  rearJetThrust: number;
  hoverLiftForce: number;
  topSpeedCapMult: number;
}

/**
 * Updates a vehicle's balanced special ability state and fills `outMods` in-place (zero allocation).
 */
export function updateAbilityAndMods(
  state: VehiclePhysicsState,
  spec: EffectiveVehicleSpec,
  input: InputState,
  dt: number,
  isIcy: boolean,
  outMods: AbilityModifiers,
): boolean {
  const ab = spec.ability;

  // Defaults
  outMods.torqueMult = 1;
  outMods.gripMult = 1;
  outMods.iceGripBonus = isIcy ? spec.iceGripBonus : 0;
  outMods.downforceMult = 1;
  outMods.dragMult = 1;
  outMods.gravityMult = 1;
  outMods.stiffnessMult = 1;
  outMods.extraRestLength = 0;
  outMods.fuelBurnMult = 1;
  outMods.extraFuelDrainRate = 0;
  outMods.rearJetThrust = 0;
  outMods.hoverLiftForce = 0;
  outMods.topSpeedCapMult = 1;

  let triggered = false;

  // Cooldown tick
  if (state.abilityCooldown > 0) {
    state.abilityCooldown = Math.max(0, state.abilityCooldown - dt);
    state.abilityCharge = 1 - state.abilityCooldown / Math.max(0.1, ab.cooldownSec);
  } else if (!state.abilityActive) {
    state.abilityCharge = 1;
  }

  // Trigger activation when charged and fuel > 0
  if (input.ability && !state.abilityActive && state.abilityCooldown <= 0 && state.fuel > 0.5) {
    state.abilityActive = true;
    state.abilityTimer = ab.durationSec;
    triggered = true;
  }

  if (state.abilityActive) {
    state.abilityTimer -= dt;
    state.abilityCharge = Math.max(0, state.abilityTimer / Math.max(0.1, ab.durationSec));
    if (state.abilityTimer <= 0 || state.fuel <= 0.1) {
      state.abilityActive = false;
      state.abilityTimer = 0;
      state.abilityCooldown = ab.cooldownSec;
      state.abilityCharge = 0;
    }
  }

  if (!state.abilityActive) return triggered;

  // Apply balanced trade-offs per vehicle ability
  switch (ab.id) {
    case 'arc_pulse': {
      const bp = spec.boostPowerMult ?? 1;
      outMods.torqueMult = 1 + 0.24 * bp;
      if (bp > 1.2) {
        outMods.rearJetThrust = 3400 * (bp - 1);
      }
      outMods.fuelBurnMult = 1.22;
      break;
    }
    case 'regen_brake':
      // High-torque climb assist + modest regenerative energy recovery on descent braking
      outMods.torqueMult = 1.15;
      if (input.brake && state.vx > 2.5 && state.groundedCount > 0) {
        state.fuel = Math.min(spec.fuelCapacity, state.fuel + 0.9 * dt);
      }
      break;
    case 'diff_lock':
      outMods.gripMult = 1.24;
      outMods.torqueMult = 1.12;
      outMods.topSpeedCapMult = 0.85;
      break;
    case 'glide_thrusters':
      // Limited-duration hover assistance: ground-effect lift + reduced airborne gravity
      outMods.hoverLiftForce = spec.mass * 3.8;
      outMods.gravityMult = 0.58;
      outMods.dragMult = 1.08;
      outMods.extraFuelDrainRate = 1.4;
      break;
    case 'active_aero':
      outMods.downforceMult = 2.0;
      outMods.gripMult = 1.14;
      outMods.dragMult = 1.18;
      outMods.fuelBurnMult = 1.2;
      break;
    case 'seismic_brace':
      outMods.torqueMult = 1.18;
      outMods.stiffnessMult = 1.35;
      break;
    case 'cryo_studs':
      outMods.gripMult = isIcy ? 1.40 : 1.18;
      break;
    case 'plasma_thruster':
      outMods.rearJetThrust = 10500; // N forward along chassis nose
      outMods.extraFuelDrainRate = 2.8;
      break;
    case 'articulation_stance':
      outMods.extraRestLength = 0.22;
      outMods.gripMult = 1.18;
      outMods.stiffnessMult = 0.88;
      break;
    case 'afterburn_recovery':
      // Temporary Apex Transformation: unfolded wings + higher torque + low-gravity flight glide
      outMods.torqueMult = 1.30;
      outMods.gravityMult = 0.72;
      outMods.downforceMult = 1.35;
      outMods.fuelBurnMult = 1.28;
      break;
  }

  return triggered;
}
