import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Lock, Play, Zap, Wrench, Palette, Check } from 'lucide-react';
import {
  BiomeId,
  GameModeId,
  InterpolatedRenderPose,
  PaintFinishId,
  SaveDataV1,
  UpgradeTrack,
  WheelStyleId,
} from '../game/core/types';
import { BIOME_LIST } from '../game/data/biomes';
import {
  CAREER_STAGES,
  GAME_MODES,
  PAINT_OPTIONS,
  WHEEL_STYLE_OPTIONS,
} from '../game/data/progression';
import { VEHICLES, getVehicleById } from '../game/data/vehicles';
import { drawDetailedVehicleRig } from '../game/systems/vehicleArt';
import {
  UPGRADE_TRACK_META,
  buildEffectiveVehicleSpec,
  getUpgradeCost,
  getVehicleStatBars,
} from '../game/systems/upgrades';
import { MAX_UPGRADE_LEVEL } from '../game/core/constants';

interface GarageViewProps {
  save: SaveDataV1;
  initialTab?: 'garage' | 'workshop';
  onBack: () => void;
  onDrive: () => void;
  onSelectVehicle: (id: string) => void;
  onUnlockVehicle: (id: string) => void;
  onBuyUpgrade: (vehicleId: string, track: UpgradeTrack) => void;
  onSelectBiome: (biomeId: BiomeId) => void;
  onSelectMode: (modeId: GameModeId) => void;
  onEquipPaint: (vehicleId: string, paintId: PaintFinishId) => void;
  onEquipWheel: (vehicleId: string, wheelStyleId: WheelStyleId) => void;
}

const TRACKS: UpgradeTrack[] = ['engine', 'tires', 'suspension', 'fuel'];

export function GarageView({
  save,
  initialTab = 'garage',
  onBack,
  onDrive,
  onSelectVehicle,
  onUnlockVehicle,
  onBuyUpgrade,
  onSelectBiome,
  onSelectMode,
  onEquipPaint,
  onEquipWheel,
}: GarageViewProps) {
  const [tab, setTab] = useState<'garage' | 'workshop'>(initialTab);
  const [previewId, setPreviewId] = useState(save.selectedVehicleId);
  const [previewAbility, setPreviewAbility] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const vehicle = getVehicleById(previewId);
  const isUnlocked = save.unlockedVehicles.includes(vehicle.id);
  const upgrades = save.upgrades[vehicle.id] ?? { engine: 1, suspension: 1, tires: 1, fuel: 1 };
  const cust = save.vehicleCustomizations[vehicle.id] ?? { paintId: 'factory', wheelStyleId: 'sport' };
  const effectiveSpec = useMemo(
    () => buildEffectiveVehicleSpec(vehicle, upgrades, cust),
    [
      vehicle,
      upgrades.engine,
      upgrades.suspension,
      upgrades.tires,
      upgrades.fuel,
      cust.paintId,
      cust.wheelStyleId,
    ],
  );
  const stats = useMemo(() => getVehicleStatBars(effectiveSpec), [effectiveSpec]);

  // Live animated suspension & customization showcase canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const t = (now - start) / 1000;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;

      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const w = rect.width;
      const h = rect.height;

      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0a1224');
      bg.addColorStop(1, '#111e38');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const floorY = h * 0.78;
      ctx.strokeStyle = (effectiveSpec.paintColor ?? effectiveSpec.accentColor) + '88';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.08, floorY);
      ctx.lineTo(w * 0.92, floorY);
      ctx.stroke();

      const ppm = Math.min(72, Math.max(46, w / 8.5));
      const bounce = Math.sin(t * 2.6) * 0.05;
      const pitch = Math.sin(t * 1.9) * 0.025;
      const cosA = Math.cos(pitch);
      const sinA = Math.sin(pitch);
      const wheelAvgR =
        effectiveSpec.wheels.reduce((s, wh) => s + wh.radius, 0) / effectiveSpec.wheels.length;
      const bodyY = wheelAvgR + 0.52 + bounce;

      const pose: InterpolatedRenderPose = {
        x: 0,
        y: bodyY,
        angle: pitch,
        wheels: effectiveSpec.wheels.map((wh) => {
          const mx = wh.mountX * cosA - wh.mountY * sinA;
          const my = bodyY + wh.mountX * sinA + wh.mountY * cosA;
          return {
            worldX: mx,
            worldY: wh.radius,
            mountWorldX: mx,
            mountWorldY: my,
            angle: -t * 1.2,
            compression: Math.max(0.05, my - wh.radius),
            grounded: true,
            slipRatio: 0,
            normalForce: 4000,
          };
        }),
      };

      const toSX = (wx: number) => w * 0.5 + wx * ppm;
      const toSY = (wy: number) => floorY - wy * ppm;

      drawDetailedVehicleRig(ctx, effectiveSpec, pose, toSX, toSY, ppm, {
        abilityActive: previewAbility,
        timeSec: t,
        groundY: 0,
        groundSlope: 0,
      });
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [effectiveSpec, previewAbility]);

  const handleSelectCard = (id: string) => {
    setPreviewId(id);
    if (save.unlockedVehicles.includes(id)) {
      onSelectVehicle(id);
    }
  };

  const trackReadout = (track: UpgradeTrack): string => {
    if (track === 'engine') return `${Math.round(effectiveSpec.peakTorque)} N·m`;
    if (track === 'tires') return `μ ${effectiveSpec.baseTraction.toFixed(2)}`;
    if (track === 'suspension') return `${(effectiveSpec.wheels[0].stiffness / 1000).toFixed(1)} kN/m`;
    return `${Math.round(effectiveSpec.fuelCapacity)} L`;
  };

  return (
    <div className="fixed inset-0 z-20 bg-[#060b18] flex flex-col overflow-hidden">
      {/* Top Bar with Garage / Workshop Switcher */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-8 py-3 border-b border-cyan-500/20 bg-[#081022] shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <div className="inline-flex bg-[#060b18] border border-slate-800 rounded-lg p-0.5">
          <button
            type="button"
            onClick={() => setTab('garage')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-display font-bold cursor-pointer transition-colors ${
              tab === 'garage' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            Garage
          </button>
          <button
            type="button"
            onClick={() => setTab('workshop')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-display font-bold cursor-pointer transition-colors ${
              tab === 'workshop' ? 'bg-lime-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            Workshop
          </button>
        </div>

        <div className="font-mono-num text-amber-300 font-bold text-sm sm:text-base shrink-0">
          {save.credits.toLocaleString()} CR
        </div>
      </div>

      {/* Scrollable Main Content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-5">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Live Vehicle Preview + Stats + 10 Vehicle Cards */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="relative rounded-xl overflow-hidden border border-cyan-500/30 bg-[#081024] shadow-[inset_0_0_40px_rgba(34,211,238,0.06)] aspect-[16/9]">
              <canvas ref={canvasRef} className="w-full h-full block" />
              <div className="absolute top-3 left-4 pointer-events-none">
                <div className="font-display font-bold text-2xl text-white">{vehicle.name}</div>
                <div className="text-xs text-slate-300 max-w-sm mt-0.5">{vehicle.tagline}</div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAbility((v) => !v)}
                className={`absolute top-3 right-3 inline-flex items-center gap-1.5 text-[11px] font-display font-semibold px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                  previewAbility
                    ? 'bg-cyan-400 text-slate-950 border-white'
                    : 'bg-[#080e1d]/85 text-slate-200 border-slate-600/80 hover:border-cyan-400'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                {previewAbility ? 'Ability On' : 'Preview Ability'}
              </button>
              <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] text-slate-400 pointer-events-none">
                <span>
                  {vehicle.mass} kg · {vehicle.wheels.length * 2}x{vehicle.wheels.filter((w) => w.driven).length * 2} · {Math.round(effectiveSpec.fuelCapacity)}L
                </span>
                <span className="text-cyan-300 font-medium">{vehicle.ability.name}</span>
              </div>
            </div>

            {/* Stat Comparison Bars */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#0e1628] border border-slate-800 rounded-xl p-4">
              {([
                ['Power/Weight', stats.speed],
                ['Traction', stats.grip],
                ['Suspension', stats.suspension],
                ['Fuel Range', stats.fuel],
              ] as const).map(([label, val]) => (
                <div key={label} className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">{label}</span>
                    <span className="font-mono-num text-slate-100 font-semibold">{val}</span>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full transition-[width] duration-200"
                      style={{ width: `${val}%`, backgroundColor: effectiveSpec.paintColor ?? vehicle.accentColor }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* 10 Vehicle Cards */}
            <div className="flex flex-col gap-2">
              <div className="text-xs font-semibold text-slate-400">Vehicles (10)</div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {VEHICLES.map((v) => {
                  const unlocked = save.unlockedVehicles.includes(v.id);
                  const active = previewId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleSelectCard(v.id)}
                      className={`px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-800 border-cyan-400 text-white'
                          : 'bg-[#0e1628] border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display font-semibold text-xs truncate">{v.name}</span>
                        {!unlocked && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                      </div>
                      <div className="text-[10px] font-mono-num mt-0.5 text-slate-400">
                        {unlocked ? 'Owned' : `${v.unlockCost.toLocaleString()} CR`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Garage (Modes + Worlds) OR Workshop (Upgrades + Paint + Wheels) */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {isUnlocked ? (
              <button
                type="button"
                onClick={onDrive}
                className="w-full inline-flex items-center justify-center gap-2 neon-cta text-slate-950 font-display font-bold text-base py-3.5 rounded-lg transition-transform active:scale-[0.99] cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                Drive {vehicle.name}
              </button>
            ) : (
              <button
                type="button"
                disabled={save.credits < vehicle.unlockCost}
                onClick={() => onUnlockVehicle(vehicle.id)}
                className="w-full inline-flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display font-bold text-base py-3.5 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Lock className="w-4 h-4" />
                Unlock for {vehicle.unlockCost.toLocaleString()} CR
              </button>
            )}

            {tab === 'workshop' ? (
              <>
                {/* 5-Level Upgrade Tracks */}
                <div className="bg-[#0e1628] border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-slate-200">Upgrades (5 Levels)</div>
                    <div className="text-[11px] text-slate-400">{vehicle.name}</div>
                  </div>
                  {TRACKS.map((track) => {
                    const lv = upgrades[track];
                    const maxed = lv >= MAX_UPGRADE_LEVEL;
                    const cost = getUpgradeCost(vehicle, lv);
                    const canAfford = isUnlocked && !maxed && save.credits >= cost;
                    const meta = UPGRADE_TRACK_META[track];

                    return (
                      <div
                        key={track}
                        className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-800/80 last:border-b-0"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-display font-semibold text-sm text-white">
                              {meta.label}
                            </span>
                            <span className="font-mono-num text-[11px] text-cyan-300">
                              {trackReadout(track)} · Lv {lv}/{MAX_UPGRADE_LEVEL}
                            </span>
                          </div>
                          <div className="flex gap-1 mt-1.5">
                            {Array.from({ length: MAX_UPGRADE_LEVEL }).map((_, idx) => (
                              <div
                                key={idx}
                                className={`h-1.5 flex-1 rounded-sm ${
                                  idx < lv ? 'bg-cyan-400' : 'bg-slate-800'
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onBuyUpgrade(vehicle.id, track)}
                          className="font-mono-num text-xs font-semibold px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:bg-slate-900 disabled:text-slate-600 text-amber-300 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed min-w-[76px]"
                        >
                          {maxed ? 'MAX' : `${cost.toLocaleString()}`}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Paint Customization */}
                <div className="bg-[#0e1628] border border-slate-800 rounded-xl p-4 flex flex-col gap-2.5">
                  <div className="text-xs font-semibold text-slate-200">Paint Finish</div>
                  <div className="grid grid-cols-3 gap-2">
                    {PAINT_OPTIONS.map((p) => {
                      const owned = save.unlockedPaints.includes(p.id);
                      const active = cust.paintId === p.id;
                      const swatch = p.color ?? vehicle.accentColor;
                      const disabled = !owned && save.credits < p.cost;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => onEquipPaint(vehicle.id, p.id)}
                          className={`p-2 rounded-lg border text-left cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors ${
                            active
                              ? 'bg-slate-800 border-cyan-400 text-white'
                              : 'bg-[#0a1222] border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
                              style={{ backgroundColor: swatch }}
                            />
                            <span className="text-[11px] font-semibold truncate">{p.name}</span>
                          </div>
                          <div className="text-[10px] font-mono-num text-slate-400 mt-1 flex items-center justify-between">
                            <span>{owned ? (active ? 'Equipped' : 'Owned') : `${p.cost} CR`}</span>
                            {active && <Check className="w-3 h-3 text-cyan-400" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Wheel Rim Customization */}
                <div className="bg-[#0e1628] border border-slate-800 rounded-xl p-4 flex flex-col gap-2.5">
                  <div className="text-xs font-semibold text-slate-200">Wheel Style</div>
                  <div className="grid grid-cols-2 gap-2">
                    {WHEEL_STYLE_OPTIONS.map((ws) => {
                      const owned = save.unlockedWheels.includes(ws.id);
                      const active = cust.wheelStyleId === ws.id;
                      const disabled = !owned && save.credits < ws.cost;
                      return (
                        <button
                          key={ws.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => onEquipWheel(vehicle.id, ws.id)}
                          className={`p-2.5 rounded-lg border text-left cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors ${
                            active
                              ? 'bg-slate-800 border-amber-400 text-white'
                              : 'bg-[#0a1222] border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-display font-semibold text-xs">{ws.name}</span>
                            {active && <Check className="w-3 h-3 text-amber-400" />}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 truncate">{ws.desc}</div>
                          <div className="text-[10px] font-mono-num text-amber-300/90 mt-1">
                            {owned ? (active ? 'Equipped' : 'Owned') : `${ws.cost} CR`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Special Ability Card */}
                <div className="bg-[#0e1628] border border-slate-800 rounded-xl p-4">
                  <div className="text-xs font-semibold text-cyan-300 mb-0.5">
                    Special Ability · {vehicle.ability.name}
                  </div>
                  <div className="text-xs text-slate-300 leading-relaxed">
                    {vehicle.ability.description}
                  </div>
                </div>

                {/* Game Mode Selector (6 modes) */}
                <div className="bg-[#0e1628] border border-slate-800 rounded-xl p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-slate-200">Game Mode (6)</div>
                    {save.selectedModeId === 'career' && (
                      <span className="text-[10px] font-mono-num text-amber-300">
                        Stage {Math.min(save.careerStage + 1, CAREER_STAGES.length)}/{CAREER_STAGES.length}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {GAME_MODES.map((m) => {
                      const active = save.selectedModeId === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onSelectMode(m.id)}
                          className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-slate-800 border-amber-400 text-white'
                              : 'bg-[#0a1222] border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <div className="font-display font-semibold text-xs truncate">{m.name}</div>
                          <div className="text-[10px] font-mono-num text-slate-400 mt-0.5">{m.targetLabel}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Environments Selector (6 biomes) */}
                <div className="bg-[#0e1628] border border-slate-800 rounded-xl p-4 flex flex-col gap-2.5">
                  <div className="text-xs font-semibold text-slate-200">Environments ({BIOME_LIST.length})</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
                    {BIOME_LIST.map((b) => {
                      const unlocked = save.unlockedBiomes.includes(b.id);
                      const active = save.selectedBiomeId === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          disabled={!unlocked && save.credits < b.unlockCost}
                          onClick={() => onSelectBiome(b.id)}
                          className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            active
                              ? 'bg-slate-800 border-cyan-400 text-white'
                              : 'bg-[#0a1222] border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <div className="font-display font-semibold text-xs flex items-center justify-between gap-1">
                            <span className="truncate">{b.name}</span>
                            {!unlocked && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                          </div>
                          <div className="text-[10px] font-mono-num text-slate-400 mt-0.5">
                            {unlocked
                              ? `g ${b.gravityScale.toFixed(2)} · μ ${b.surfaceFriction.toFixed(2)}`
                              : `${b.unlockCost.toLocaleString()} CR`}
                          </div>
                          <div className="text-[10px] text-cyan-300/80 mt-0.5 truncate">
                            {b.weatherTag}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
