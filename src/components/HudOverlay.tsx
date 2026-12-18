import React from 'react';
import {
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  RotateCw,
  Zap,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { HudSnapshot } from '../game/core/types';
import { WEATHER_LABELS } from '../game/core/weather';
import { ControlAction } from '../game/systems/input';

interface HudOverlayProps {
  hud: HudSnapshot;
  onPause: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onTouchControl: (action: ControlAction, active: boolean) => void;
}

interface PedalButtonProps {
  label: string;
  action: ControlAction;
  onTouchControl: (action: ControlAction, active: boolean) => void;
  className: string;
  children: React.ReactNode;
}

function PedalButton({ label, action, onTouchControl, className, children }: PedalButtonProps) {
  const activeRef = React.useRef(false);
  const [pressed, setPressed] = React.useState(false);

  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (activeRef.current) return;
    activeRef.current = true;
    setPressed(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if synthetic event
    }
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(8);
      }
    } catch {
      // ignore unsupported vibrate
    }
    onTouchControl(action, true);
  };

  const up = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (!activeRef.current) return;
    activeRef.current = false;
    setPressed(false);
    onTouchControl(action, false);
  };

  return (
    <button
      type="button"
      tabIndex={-1}
      data-pressed={pressed ? 'true' : 'false'}
      aria-label={label}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={up}
      onContextMenu={(e) => e.preventDefault()}
      className={`touch-pedal pedal-25d pointer-events-auto select-none flex flex-col items-center justify-center rounded-xl border cursor-pointer shrink-0 ${className}`}
    >
      {children}
    </button>
  );
}

export function HudOverlay({
  hud,
  onPause,
  onRestart,
  onToggleMute,
  onTouchControl,
}: HudOverlayProps) {
  const fuelPct = Math.round(hud.fuelRatio * 100);
  const hpPct = Math.round(hud.hpRatio * 100);

  return (
    <div className="fixed inset-0 pointer-events-none z-10 flex flex-col justify-between py-3 px-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-5">
      {/* Top Perimeter Bar */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-left compact numeric & resource cluster */}
        <div className="flex flex-col gap-2 neon-panel rounded-lg px-3.5 py-2.5 min-w-[205px] sm:min-w-[250px]">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <div className="text-[10px] font-semibold text-slate-400 tracking-wider uppercase leading-none mb-0.5">
                Distance
              </div>
              <div className="font-mono-num text-2xl sm:text-3xl font-bold text-white leading-none hud-text-shadow">
                {hud.distance}
                <span className="text-xs font-medium text-slate-400 ml-1">m</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-semibold text-slate-400 tracking-wider uppercase leading-none mb-0.5">
                Speed
              </div>
              <div className="font-mono-num text-lg font-bold text-cyan-300 leading-none neon-text-cyan">
                {hud.speedKmh}
                <span className="text-[10px] text-slate-400 ml-0.5">km/h</span>
              </div>
            </div>
          </div>

          {/* Fuel bar with explicit text warning */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] font-semibold">
              <span className={hud.lowFuelWarning ? 'text-red-400' : 'text-slate-300'}>
                {hud.lowFuelWarning ? 'Fuel · LOW' : 'Fuel'}
              </span>
              <span className="font-mono-num text-lime-300">{fuelPct}%</span>
            </div>
            <div className="w-full h-2 bg-slate-900 rounded-sm overflow-hidden">
              <div
                className={`h-full transition-[width,background-color] duration-100 ${
                  hud.lowFuelWarning
                    ? 'bg-red-500'
                    : hud.fuelRatio < 0.45
                      ? 'bg-amber-400'
                      : 'bg-gradient-to-r from-cyan-400 to-lime-400'
                }`}
                style={{ width: `${fuelPct}%` }}
              />
            </div>
          </div>

          {/* Hull & Credits row */}
          <div className="flex items-center justify-between gap-3 pt-0.5 text-[11px]">
            <div className="flex items-center gap-1.5 flex-1">
              <span className={hud.criticalDamageWarning ? 'text-red-400 font-semibold' : 'text-slate-400'}>
                Hull
              </span>
              <div className="flex-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className={hud.criticalDamageWarning ? 'h-full bg-red-500' : 'h-full bg-sky-400'}
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>
            <span className="font-mono-num text-amber-300 font-semibold whitespace-nowrap">
              +{hud.runCredits.toLocaleString()} CR
            </span>
          </div>

          {/* Compact front/rear suspension travel readout */}
          <div className="flex items-center gap-3 text-[10px] text-slate-400 border-t border-slate-800 pt-1.5">
            <div className="flex items-center gap-1 flex-1">
              <span>R</span>
              <div className="flex-1 h-1 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-cyan-400"
                  style={{ width: `${Math.round(Math.min(1, hud.rearCompressionRatio) * 100)}%` }}
                />
              </div>
            </div>
            <div className="flex items-center gap-1 flex-1">
              <span>F</span>
              <div className="flex-1 h-1 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-cyan-400"
                  style={{ width: `${Math.round(Math.min(1, hud.frontCompressionRatio) * 100)}%` }}
                />
              </div>
            </div>
            <span className="font-mono-num whitespace-nowrap">
              {hud.groundedWheels}/{hud.totalWheels} grip
            </span>
          </div>

          {hud.weatherId !== 'clear' && (
            <div className="flex items-center justify-between text-[10px] border-t border-slate-800 pt-1 text-sky-300 font-medium">
              <span>{WEATHER_LABELS[hud.weatherId]}</span>
              <span className="font-mono-num text-slate-300">
                {Math.round(hud.windSpeed) >= 0 ? `+${Math.round(hud.windSpeed)}` : Math.round(hud.windSpeed)} m/s
              </span>
            </div>
          )}

          {hud.modeId !== 'endless' && hud.modeObjectiveText && (
            <div className="flex flex-col gap-1 border-t border-slate-800 pt-1">
              <div className="flex items-center justify-between text-[10px] font-medium text-amber-300">
                <span className="truncate">{hud.modeObjectiveText}</span>
              </div>
              <div className="w-full h-1 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-amber-400"
                  style={{ width: `${Math.round(hud.modeProgressRatio * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Top-right utility icon buttons */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#080e1d]/85 border border-slate-700/70 text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Restart run"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#080e1d]/85 border border-slate-700/70 text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause game"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#080e1d]/85 border border-slate-700/70 text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Transient centered stunt popup or rollover warning */}
      <div className="flex flex-col items-center justify-center gap-1.5 min-h-[48px]">
        {hud.invertedWarning && (
          <div className="font-display font-bold text-sm sm:text-base text-red-300 bg-red-950/85 border border-red-500/60 px-4 py-1.5 rounded-lg">
            Inverted — Rotate to recover
          </div>
        )}
        {hud.recentStunt && (
          <div
            key={hud.recentStunt.id}
            className="font-display font-bold text-lg sm:text-2xl text-amber-300 hud-text-shadow flex items-baseline gap-2"
          >
            <span>{hud.recentStunt.label}</span>
            {hud.recentStunt.bonusCredits > 0 && (
              <span className="font-mono-num text-sm sm:text-base text-white">
                +{hud.recentStunt.bonusCredits}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Bottom Controls: Rotate Left + Brake (Left) | Ability (Center) | Accelerator + Rotate Right (Right) */}
      <div className="w-full max-w-full flex items-end justify-between gap-1.5 sm:gap-2 pb-1 box-border">
        <div className="flex items-end gap-1.5 sm:gap-2">
          <PedalButton
            label="Rotate Left"
            action="rotateLeft"
            onTouchControl={onTouchControl}
            className="w-12 h-14 sm:w-16 sm:h-16 bg-[#0f172a]/82 border-slate-600/70 text-slate-200 hover:bg-slate-800"
          >
            <RotateCcw className="w-5 h-5" />
            <span className="text-[9px] font-semibold mt-0.5 leading-none">Tilt L</span>
          </PedalButton>

          <PedalButton
            label="Brake"
            action="brake"
            onTouchControl={onTouchControl}
            className="w-[62px] h-[64px] sm:w-[88px] sm:h-[74px] bg-red-950/78 border-red-500/60 text-red-100 hover:bg-red-900/80"
          >
            <div className="pedal-grip-dots mb-0.5" aria-hidden="true" />
            <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6 -my-0.5" />
            <span className="text-[10px] sm:text-[11px] font-display font-bold leading-none">Brake</span>
          </PedalButton>
        </div>

        {/* Special Ability trigger */}
        <PedalButton
          label={`Activate ${hud.abilityName}`}
          action="ability"
          onTouchControl={onTouchControl}
          className={`px-2.5 sm:px-3.5 h-14 sm:h-16 min-w-[74px] sm:min-w-[118px] ${
            hud.abilityActive
              ? 'neon-cta border-white text-slate-950'
              : hud.abilityCharge >= 1
                ? 'pedal-boost-full bg-[#082235]/92 border-cyan-400 text-cyan-200'
                : 'pedal-boost-empty bg-[#081022]/75 border-slate-700 text-slate-400'
          }`}
        >
          <Zap className="w-4 h-4 mb-0.5" />
          <span className="text-[10px] font-display font-bold leading-none whitespace-nowrap">
            {hud.abilityActive
              ? 'Active'
              : hud.abilityCooldown > 0
                ? `${hud.abilityCooldown.toFixed(1)}s`
                : 'Boost'}
          </span>
          <div className="w-full h-1 bg-black/30 rounded-full overflow-hidden mt-1.5">
            <div
              className="h-full bg-current transition-[width] duration-100"
              style={{ width: `${Math.round(hud.abilityCharge * 100)}%` }}
            />
          </div>
        </PedalButton>

        <div className="flex items-end gap-1.5 sm:gap-2">
          <PedalButton
            label="Accelerator"
            action="gas"
            onTouchControl={onTouchControl}
            className="w-[62px] h-[64px] sm:w-[88px] sm:h-[74px] bg-[#0e2618]/86 border-lime-400/70 text-lime-200 hover:bg-[#143622]"
          >
            <div className="pedal-grip-dots mb-0.5" aria-hidden="true" />
            <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6 -my-0.5" />
            <span className="text-[10px] sm:text-[11px] font-display font-bold leading-none">Gas</span>
          </PedalButton>

          <PedalButton
            label="Rotate Right"
            action="rotateRight"
            onTouchControl={onTouchControl}
            className="w-12 h-14 sm:w-16 sm:h-16 bg-[#0f172a]/82 border-slate-600/70 text-slate-200 hover:bg-slate-800"
          >
            <RotateCw className="w-5 h-5" />
            <span className="text-[9px] font-semibold mt-0.5 leading-none">Tilt R</span>
          </PedalButton>
        </div>
      </div>
    </div>
  );
}
