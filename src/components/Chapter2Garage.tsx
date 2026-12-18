import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import { InterpolatedRenderPose, SaveDataV1 } from '../game/core/types';
import { ACCENT_DEFS, PAINT_DEFS } from '../game/data/paintDefs';
import { getThemeDef, StageThemeDef, THEME_DEFS } from '../game/data/themeDefs';
import {
  buildChapter2EffectiveSpec,
  getVehicleDefById,
  getVehicleDefStats,
  VEHICLE_CATEGORIES,
  VEHICLE_DEFS,
  VehicleCategory,
  VehicleDef,
} from '../game/data/vehicleDefs';
import { drawDetailedVehicleRig } from '../game/systems/vehicleArt';

interface Chapter2GarageProps {
  save: SaveDataV1;
  onSelectVehicle: (vehicleId: string) => void;
  onSelectTheme: (themeId: string) => void;
  onSetPaint: (vehicleId: string, paintId: string) => void;
  onSetAccent: (vehicleId: string, accentId: string) => void;
  onStart: () => void;
  onClose: () => void;
}

type GarageTab = 'VEHICLE' | 'STAGE' | 'PAINT';

function VehicleCanvasPreview({
  def,
  theme,
  paintId,
  accentId,
  height = 148,
}: {
  def: VehicleDef;
  theme: StageThemeDef;
  paintId: string;
  accentId: string;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 320;
    const h = height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const spec = buildChapter2EffectiveSpec(def, paintId, accentId, theme.lowContrastOutline);
    let raf = 0;
    const startMs = performance.now();

    const draw = (nowMs: number) => {
      const t = (nowMs - startMs) / 1000;
      const bob = Math.sin(t * 2.6) * 0.035;

      // Theme sky gradient backdrop
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, theme.skyTop);
      sky.addColorStop(0.55, theme.skyMid);
      sky.addColorStop(1, theme.skyBottom);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Subtle horizon hill silhouette
      ctx.fillStyle = theme.midHills;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 18) {
        ctx.lineTo(x, h * 0.56 + Math.sin(x * 0.02 + 1.2) * 14);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Ground strip
      const groundScreenY = h * 0.78;
      ctx.fillStyle = theme.soilTop;
      ctx.fillRect(0, groundScreenY, w, h - groundScreenY);
      ctx.strokeStyle = theme.groundLine;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, groundScreenY);
      ctx.lineTo(w, groundScreenY);
      ctx.stroke();

      // Fit wide vehicles (bus/tank/dragster) cleanly inside preview frame
      const maxSpan = Math.max(3.6, spec.width + 1.4);
      const ppm = Math.min(46, (w * 0.66) / maxSpan * 1.15);
      const wheelBottomY = spec.wheels.reduce(
        (min, ws) => Math.min(min, ws.mountY - ws.restLength * 0.72 - ws.radius),
        -1,
      );
      const poseY = Math.max(0.7, -wheelBottomY) + bob;

      const pose: InterpolatedRenderPose = {
        x: 0,
        y: poseY,
        angle: 0,
        brakeActive: false,
        throttle: 0,
        wheels: spec.wheels.map((ws) => ({
          worldX: ws.mountX,
          worldY: poseY + ws.mountY - ws.restLength * 0.72,
          mountWorldX: ws.mountX,
          mountWorldY: poseY + ws.mountY,
          angle: t * 0.8,
          compression: ws.restLength * 0.25,
          grounded: true,
          slipRatio: 0,
          normalForce: 0,
        })),
      };

      const toSX = (wx: number) => w * 0.44 + wx * ppm;
      const toSY = (wy: number) => groundScreenY - wy * ppm;

      drawDetailedVehicleRig(ctx, spec, pose, toSX, toSY, ppm, {
        abilityActive: false,
        timeSec: t,
        groundY: 0,
        groundSlope: 0,
      });

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [def, theme, paintId, accentId, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height }}
      className="w-full rounded-xl border border-slate-700/60 block bg-[#060b18]"
    />
  );
}

function StatBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-2 text-[11px]">
      <span className="w-[62px] text-slate-400 font-medium">{label}</span>
      <div className="flex-1 h-2 bg-slate-900/90 rounded-sm overflow-hidden border border-slate-800">
        <div
          className="h-full bg-gradient-to-r from-cyan-400 to-lime-400 transition-[width] duration-200"
          style={{ width: `${Math.max(8, Math.min(100, value))}%` }}
        />
      </div>
      <span className="font-mono-num w-7 text-right text-slate-200 font-semibold">{value}</span>
    </div>
  );
}

export function Chapter2Garage({
  save,
  onSelectVehicle,
  onSelectTheme,
  onSetPaint,
  onSetAccent,
  onStart,
  onClose,
}: Chapter2GarageProps) {
  const [tab, setTab] = useState<GarageTab>('VEHICLE');
  const [category, setCategory] = useState<'ALL' | VehicleCategory>('ALL');
  const dragStartX = useRef<number | null>(null);

  const selectedVehicleId = save.chapter2VehicleId ?? 'neon_x1';
  const activeDef = getVehicleDefById(selectedVehicleId);
  const activeTheme = getThemeDef(save.selectedThemeId);
  const activePaintId = save.chapter2Paints?.[activeDef.id] ?? 'original';
  const activeAccentId = save.chapter2Accents?.[activeDef.id] ?? 'cyan';

  const filtered = useMemo(() => {
    if (category === 'ALL') return VEHICLE_DEFS;
    return VEHICLE_DEFS.filter((v) => v.category === category);
  }, [category]);

  const currentIdx = useMemo(() => {
    const idx = filtered.findIndex((v) => v.id === activeDef.id);
    return idx >= 0 ? idx : 0;
  }, [filtered, activeDef.id]);

  const displayDef = filtered[currentIdx] ?? activeDef;
  const stats = getVehicleDefStats(displayDef);
  const prevDef = filtered[(currentIdx - 1 + filtered.length) % filtered.length];
  const nextDef = filtered[(currentIdx + 1) % filtered.length];

  const stepCarousel = (dir: -1 | 1) => {
    const nextIdx = (currentIdx + dir + filtered.length) % filtered.length;
    onSelectVehicle(filtered[nextIdx].id);
  };

  const handleCategoryChange = (cat: 'ALL' | VehicleCategory) => {
    setCategory(cat);
    const list = cat === 'ALL' ? VEHICLE_DEFS : VEHICLE_DEFS.filter((v) => v.category === cat);
    if (!list.some((v) => v.id === activeDef.id) && list.length > 0) {
      onSelectVehicle(list[0].id);
    }
  };

  const onPointerDownCard = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartX.current = e.clientX;
  };
  const onPointerUpCard = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartX.current === null) return;
    const dx = e.clientX - dragStartX.current;
    dragStartX.current = null;
    if (Math.abs(dx) > 42) {
      stepCarousel(dx < 0 ? 1 : -1);
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-4 bg-[#020617]/78 backdrop-blur-sm"
      role="dialog"
      aria-label="Garage"
    >
      <div className="neon-panel w-full max-w-[460px] max-h-[95vh] rounded-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800/90">
          <div className="flex items-center gap-2">
            <h2 className="font-display font-bold text-lg text-white tracking-wide">GARAGE</h2>
            <span className="font-mono-num text-[10px] text-cyan-300 border border-cyan-500/40 bg-cyan-950/50 rounded px-1.5 py-0.5">
              {VEHICLE_DEFS.length} READY
            </span>
          </div>
          <button
            type="button"
            aria-label="Close garage"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-slate-700 bg-slate-900/70 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Required Tabs: VEHICLE | STAGE | PAINT */}
        <div className="grid grid-cols-3 gap-1 p-2 border-b border-slate-800/80 bg-[#070d1c]/70">
          {(['VEHICLE', 'STAGE', 'PAINT'] as GarageTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`py-2 rounded-lg font-display font-bold text-xs tracking-wider transition-colors cursor-pointer ${
                tab === t
                  ? 'bg-cyan-500/20 border border-cyan-400 text-cyan-200'
                  : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 flex flex-col gap-3">
          {tab === 'VEHICLE' && (
            <>
              {/* Category Chips */}
              <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {VEHICLE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategoryChange(cat)}
                    className={`shrink-0 px-2.5 py-1 rounded-md text-[10px] font-display font-bold tracking-wider border cursor-pointer transition-colors ${
                      category === cat
                        ? 'border-cyan-400 bg-cyan-950/70 text-cyan-200'
                        : 'border-slate-700/80 bg-slate-900/60 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Swipeable Looping Carousel Card */}
              <div
                onPointerDown={onPointerDownCard}
                onPointerUp={onPointerUpCard}
                className="relative flex flex-col gap-2.5 select-none touch-pan-y"
              >
                <div className="relative">
                  <VehicleCanvasPreview
                    def={displayDef}
                    theme={activeTheme}
                    paintId={save.chapter2Paints?.[displayDef.id] ?? 'original'}
                    accentId={save.chapter2Accents?.[displayDef.id] ?? 'cyan'}
                    height={152}
                  />
                  <button
                    type="button"
                    aria-label="Previous vehicle"
                    onClick={() => stepCarousel(-1)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#060b18]/80 border border-slate-600/80 text-white flex items-center justify-center hover:border-cyan-400 cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next vehicle"
                    onClick={() => stepCarousel(1)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#060b18]/80 border border-slate-600/80 text-white flex items-center justify-center hover:border-cyan-400 cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                  <span className="absolute top-2 left-2 text-[9px] font-display font-bold tracking-wider px-2 py-0.5 rounded bg-[#060b18]/80 border border-cyan-500/40 text-cyan-200">
                    {displayDef.category}
                  </span>
                  <span className="absolute top-2 right-2 font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-[#060b18]/75 text-slate-300">
                    {currentIdx + 1}/{filtered.length}
                  </span>
                </div>

                {/* Neighbour hints */}
                <div className="flex items-center justify-between text-[10px] text-slate-500 px-1">
                  <button type="button" onClick={() => stepCarousel(-1)} className="hover:text-cyan-300 cursor-pointer">
                    ← {prevDef.name}
                  </button>
                  <button type="button" onClick={() => stepCarousel(1)} className="hover:text-cyan-300 cursor-pointer">
                    {nextDef.name} →
                  </button>
                </div>

                {/* Center Info & 4 Stat Bars */}
                <div className="bg-[#081022]/85 border border-slate-800 rounded-xl p-3 flex flex-col gap-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-display font-bold text-lg text-white leading-tight">
                      {displayDef.name}
                    </h3>
                    <span className="text-[10px] font-mono-num text-lime-300 uppercase">
                      {displayDef.profile.drive}
                      {displayDef.ignoreArcticPenalty ? ' · SNOW' : ''}
                      {displayDef.isHoverSkiff ? ' · HOVER' : ''}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-snug">{displayDef.description}</p>
                  <div className="flex flex-col gap-1.5 pt-1">
                    <StatBar label="Power" value={stats.power} />
                    <StatBar label="Grip" value={stats.grip} />
                    <StatBar label="Stability" value={stats.stability} />
                    <StatBar label="Range" value={stats.range} />
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'STAGE' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {THEME_DEFS.map((t) => {
                const selected = t.id === activeTheme.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTheme(t.id)}
                    className={`rounded-xl overflow-hidden text-left border transition-colors cursor-pointer ${
                      selected
                        ? 'border-cyan-400 ring-1 ring-cyan-400/60 bg-cyan-950/35'
                        : 'border-slate-700/80 bg-[#081022]/80 hover:border-slate-500'
                    }`}
                  >
                    <div
                      className="h-16 relative overflow-hidden"
                      style={{
                        background: `linear-gradient(180deg, ${t.skyTop} 0%, ${t.skyMid} 55%, ${t.skyBottom} 100%)`,
                      }}
                    >
                      <div
                        className="absolute right-4 top-2.5 w-6 h-6 rounded-full"
                        style={{ background: t.celestialColor, opacity: 0.9 }}
                      />
                      <div
                        className="absolute left-0 right-0 bottom-0 h-5"
                        style={{
                          background: t.soilTop,
                          borderTop: `3px solid ${t.groundLine}`,
                        }}
                      />
                    </div>
                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-xs text-white truncate">{t.name}</span>
                      <span className="font-mono-num text-[10px] text-cyan-300 shrink-0">
                        Grip {Math.round(t.surfaceGrip * 100)}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'PAINT' && (
            <div className="flex flex-col gap-3">
              <VehicleCanvasPreview
                def={activeDef}
                theme={activeTheme}
                paintId={activePaintId}
                accentId={activeAccentId}
                height={146}
              />

              <div>
                <div className="text-[10px] font-display font-bold tracking-wider text-slate-400 uppercase mb-2">
                  Body Paint ({activeDef.name})
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {PAINT_DEFS.map((p) => {
                    const selected = p.id === activePaintId;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        title={p.name}
                        aria-label={`Paint ${p.name}`}
                        onClick={() => onSetPaint(activeDef.id, p.id)}
                        className={`h-9 rounded-lg border-2 cursor-pointer transition-transform active:scale-95 ${
                          selected ? 'border-cyan-300 scale-105' : 'border-slate-700 hover:border-slate-400'
                        }`}
                        style={{
                          background: p.hex ?? activeDef.baseBodyColor,
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-display font-bold tracking-wider text-slate-400 uppercase mb-2">
                  Neon Accent &amp; Rim Glow
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {ACCENT_DEFS.map((a) => {
                    const selected = a.id === activeAccentId;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        title={a.name}
                        aria-label={`Accent ${a.name}`}
                        onClick={() => onSetAccent(activeDef.id, a.id)}
                        className={`h-9 rounded-lg border-2 cursor-pointer transition-transform active:scale-95 ${
                          selected ? 'border-white scale-105' : 'border-slate-700 hover:border-slate-400'
                        }`}
                        style={{
                          background: a.hex,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Big START CTA */}
        <div className="p-3 border-t border-slate-800/90 bg-[#070d1c]/90">
          <button
            type="button"
            onClick={onStart}
            className="w-full neon-cta text-slate-950 font-display font-extrabold text-sm tracking-widest py-3 rounded-xl flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-transform"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            START
          </button>
        </div>
      </div>
    </div>
  );
}
