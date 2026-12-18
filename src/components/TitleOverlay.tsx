import { Wrench, Trophy, Play, Palette, Settings } from 'lucide-react';
import { BiomeSpec, GameModeId, VehicleSpec } from '../game/core/types';
import { GAME_MODES } from '../game/data/progression';

interface TitleOverlayProps {
  vehicle: VehicleSpec;
  biome: BiomeSpec;
  modeId: GameModeId;
  credits: number;
  bestDistance: number;
  claimableMissions: number;
  onStart: () => void;
  onOpenGarage: () => void;
  onOpenWorkshop: () => void;
  onOpenMissions: () => void;
  onOpenSettings: () => void;
}

export function TitleOverlay({
  vehicle,
  biome,
  modeId,
  credits,
  bestDistance,
  claimableMissions,
  onStart,
  onOpenGarage,
  onOpenWorkshop,
  onOpenMissions,
  onOpenSettings,
}: TitleOverlayProps) {
  const modeName = GAME_MODES.find((m) => m.id === modeId)?.name ?? 'Endless Expedition';

  return (
    <div className="fixed inset-0 pointer-events-none flex flex-col justify-between p-6 sm:p-10 z-10">
      {/* Top quiet meta line */}
      <div className="flex items-center justify-between text-xs sm:text-sm text-slate-300/90 font-medium">
        <div className="flex items-center gap-2 hud-text-shadow flex-wrap">
          <span>{vehicle.name}</span>
          <span aria-hidden="true">·</span>
          <span>{biome.name}</span>
          <span aria-hidden="true">·</span>
          <span className="text-cyan-300">{modeName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">Best {bestDistance} m</span>
        </div>
        <div className="flex items-center gap-3 pointer-events-auto">
          <span className="font-mono-num text-amber-300 font-semibold hud-text-shadow">
            {credits.toLocaleString()} CR
          </span>
          <button
            type="button"
            aria-label="Open settings"
            onClick={onOpenSettings}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#0f172a]/85 hover:bg-slate-800 border border-slate-700/70 text-slate-200 cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Asymmetric left-aligned emblem lockup + actions over calm sky negative space */}
      <div className="max-w-lg pointer-events-auto my-auto pb-10">
        <svg
          viewBox="0 0 420 112"
          className="w-full max-w-[390px] h-auto mb-5 drop-shadow-[0_0_22px_rgba(34,211,238,0.28)]"
          role="img"
          aria-label="Neon Ascent"
        >
          <defs>
            <linearGradient id="na-ridge" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="#a3e635" />
            </linearGradient>
          </defs>
          <path
            d="M8 74 L46 22 L72 56 L92 34 L124 74"
            fill="none"
            stroke="url(#na-ridge)"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="8" y1="86" x2="128" y2="86" stroke="url(#na-ridge)" strokeWidth="2.5" strokeOpacity="0.72" />
          <text
            x="146"
            y="50"
            fill="#f8fafc"
            fontFamily="Outfit, system-ui, sans-serif"
            fontSize="44"
            fontWeight="800"
            letterSpacing="2"
          >
            NEON
          </text>
          <text
            x="146"
            y="88"
            fill="url(#na-ridge)"
            fontFamily="Outfit, system-ui, sans-serif"
            fontSize="36"
            fontWeight="700"
            letterSpacing="5"
          >
            ASCENT
          </text>
        </svg>

        <p className="text-slate-300 text-sm sm:text-base max-w-md leading-relaxed mb-7 hud-text-shadow">
          Independent suspension, slip-ratio traction, and dynamic weather across six extreme environments.
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="inline-flex items-center gap-2.5 neon-cta active:scale-[0.98] text-slate-950 font-display font-bold text-base px-7 py-3.5 rounded-lg transition-transform whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            Play
          </button>

          <button
            type="button"
            onClick={onOpenGarage}
            className="inline-flex items-center gap-2 bg-[#081022]/90 hover:bg-[#101c36] border border-cyan-500/35 text-slate-100 font-display font-semibold text-sm px-4 py-3.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wrench className="w-4 h-4 text-cyan-300" />
            Garage
          </button>

          <button
            type="button"
            onClick={onOpenWorkshop}
            className="inline-flex items-center gap-2 bg-[#081022]/90 hover:bg-[#101c36] border border-lime-400/35 text-slate-100 font-display font-semibold text-sm px-4 py-3.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Palette className="w-4 h-4 text-lime-300" />
            Workshop
          </button>

          <button
            type="button"
            onClick={onOpenMissions}
            className="inline-flex items-center gap-2 bg-[#081022]/90 hover:bg-[#101c36] border border-slate-600/60 text-slate-100 font-display font-semibold text-sm px-4 py-3.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-amber-300" />
            Missions{claimableMissions > 0 ? ` (${claimableMissions})` : ''}
          </button>
        </div>
      </div>

      {/* Bottom flat inline control hint */}
      <div className="text-xs text-slate-400 hud-text-shadow flex flex-wrap gap-x-3 gap-y-1">
        <span>A/D or ←/→ Brake &amp; Gas</span>
        <span aria-hidden="true">·</span>
        <span>W/S or ↑/↓ Rotate</span>
        <span aria-hidden="true">·</span>
        <span>Space Ability</span>
        <span aria-hidden="true">·</span>
        <span>P Pause</span>
      </div>
    </div>
  );
}
