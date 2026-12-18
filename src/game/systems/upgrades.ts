import { MAX_UPGRADE_LEVEL, MIN_UPGRADE_LEVEL } from '../core/constants';
import { clamp } from '../core/rng';
import {
  EffectiveVehicleSpec,
  UpgradeTrack,
  VehicleCustomization,
  VehicleSpec,
  VehicleUpgrades,
} from '../core/types';
import { PAINT_OPTIONS } from '../data/progression';

export function createDefaultUpgrades(): VehicleUpgrades {
  return { engine: 1, suspension: 1, tires: 1, fuel: 1 };
}

export function clampUpgradeLevel(level: number): number {
  return clamp(Math.floor(level || 1), MIN_UPGRADE_LEVEL, MAX_UPGRADE_LEVEL);
}

export function getUpgradeCost(spec: VehicleSpec, currentLevel: number): number {
  if (currentLevel >= MAX_UPGRADE_LEVEL) return 0;
  // Crisp 5-tier progression curve accessible within a few runs
  const raw = spec.baseUpgradeCost * Math.pow(1.85, currentLevel - 1);
  return Math.max(50, Math.round(raw / 25) * 25);
}

/**
 * Pure computation of effective physics parameters from base VehicleSpec + 5-level upgrades + customization.
 * Never mutates the source VehicleSpec.
 */
export function buildEffectiveVehicleSpec(
  spec: VehicleSpec,
  upgrades: VehicleUpgrades = createDefaultUpgrades(),
  customization?: VehicleCustomization,
): EffectiveVehicleSpec {
  const engLv = clampUpgradeLevel(upgrades.engine) - 1;   // 0..4
  const susLv = clampUpgradeLevel(upgrades.suspension) - 1;
  const tireLv = clampUpgradeLevel(upgrades.tires) - 1;
  const fuelLv = clampUpgradeLevel(upgrades.fuel) - 1;

  // Strong, measurable per-level physical improvements across 5 tiers
  const torqueMult = 1 + engLv * 0.11;                  // up to +44% torque at Lv 5
  const redlineMult = 1 + engLv * 0.045;                // up to +18% RPM at Lv 5
  const suspMult = 1 + susLv * 0.085;                   // up to +34% stiffness at Lv 5
  const dampBonus = susLv * 0.036;
  const tireGripMult = 1 + tireLv * 0.095;              // up to +38% traction at Lv 5
  const rollResMult = Math.max(0.76, 1 - tireLv * 0.05);
  const fuelCapMult = 1 + fuelLv * 0.18;                // up to +72% capacity at Lv 5
  const fuelBurnMult = Math.max(0.82, 1 - fuelLv * 0.04);

  const effMassPerWheel = spec.mass / Math.max(1, spec.wheels.length);

  const wheels = spec.wheels.map((w) => {
    const stiffness = w.stiffness * suspMult;
    const dampingRatio = Math.min(0.9, w.dampingRatio + dampBonus);
    const dampingCoeff = 2 * dampingRatio * Math.sqrt(stiffness * effMassPerWheel);
    return {
      ...w,
      stiffness,
      dampingRatio,
      dampingCoeff,
      rollingResistance: w.rollingResistance * rollResMult,
    };
  });

  // Compute physically coherent rotational inertia Izz around CoM
  let inertia = (spec.mass * (spec.width * spec.width + spec.height * spec.height)) / 12;
  const wheelInertia: number[] = [];
  for (let i = 0; i < wheels.length; i++) {
    const w = wheels[i];
    inertia += w.mass * (w.mountX * w.mountX + w.mountY * w.mountY);
    wheelInertia.push(0.7 * w.mass * w.radius * w.radius);
  }

  const paintOpt = customization ? PAINT_OPTIONS.find((p) => p.id === customization.paintId) : undefined;
  const paintColor = paintOpt?.color ?? spec.accentColor;

  return {
    ...spec,
    peakTorque: spec.peakTorque * torqueMult,
    redlineRpm: Math.round(spec.redlineRpm * redlineMult),
    baseTraction: spec.baseTraction * tireGripMult,
    fuelCapacity: spec.fuelCapacity * fuelCapMult,
    fuelBurnRate: spec.fuelBurnRate * fuelBurnMult,
    impactAbsorption: Math.max(0.56, 1 - susLv * 0.09),
    wheels,
    inertia,
    wheelInertia,
    paintColor,
    wheelStyle: customization?.wheelStyleId ?? 'sport',
  };
}

/**
 * Normalize raw vehicle stats to 0..100 scale for Garage/Workshop comparison bars.
 */
export function getVehicleStatBars(spec: EffectiveVehicleSpec) {
  return {
    speed: clamp(Math.round((spec.peakTorque / spec.mass) * 145), 15, 100),
    grip: clamp(Math.round((spec.baseTraction / 2.05) * 100), 15, 100),
    suspension: clamp(
      Math.round(
        (spec.wheels[0].restLength / 0.72) * 80 +
          (spec.impactAbsorption < 1 ? (1 - spec.impactAbsorption) * 45 : 0),
      ),
      15,
      100,
    ),
    fuel: clamp(Math.round((spec.fuelCapacity / 135) * 100), 15, 100),
  };
}

export const UPGRADE_TRACK_META: Record<UpgradeTrack, { label: string; shortEffect: string }> = {
  engine: { label: 'Engine', shortEffect: '+11% torque & +4.5% RPM / level' },
  suspension: { label: 'Suspension', shortEffect: '+8.5% stiffness & softer landings' },
  tires: { label: 'Tires', shortEffect: '+9.5% traction & lower rolling drag' },
  fuel: { label: 'Fuel Tank', shortEffect: '+18% capacity & -4% burn / level' },
};
