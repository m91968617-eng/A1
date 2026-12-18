import { Play, Wrench, Trophy, Home } from 'lucide-react';
import { GameOverReason, HudSnapshot } from '../game/core/types';

interface RunSummaryModalProps {
  hud: HudSnapshot;
  onRetry: () => void;
  onGarage: () => void;
  onMissions: () => void;
  onTitle: () => void;
}

const REASON_LABEL: Record<Exclude<GameOverReason, null>, string> = {
  fuel: 'Out of Fuel',
  flipped: 'Vehicle Rolled Over',
  impact: 'Critical Head Impact',
  damage: 'Hull Destroyed',
  completed: 'Objective Cleared!',
  timeout: 'Time Expired',
};

export function RunSummaryModal({ hud, onRetry, onGarage, onMissions, onTitle }: RunSummaryModalProps) {
  const title = hud.gameOverReason ? REASON_LABEL[hud.gameOverReason] : 'Run Complete';
  const rb = hud.rewardBreakdown;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/78 p-4">
      <div className="w-full max-w-md neon-panel rounded-2xl p-6 flex flex-col gap-4">
        <div className="text-center">
          <div className={`text-xs font-semibold uppercase tracking-wider mb-1 ${hud.modeVictory ? 'text-lime-400' : 'text-slate-400'}`}>
            {hud.modeVictory
              ? hud.modeLabel
              : hud.isNewBest
                ? 'New Distance Record'
                : hud.modeLabel}
          </div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-white">{title}</h2>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="bg-[#090f1d] border border-slate-800 rounded-xl p-3 text-center">
            <div className="text-[11px] text-slate-400">Distance</div>
            <div className="font-mono-num text-xl font-bold text-white mt-0.5">{hud.distance}m</div>
          </div>
          <div className="bg-[#090f1d] border border-slate-800 rounded-xl p-3 text-center">
            <div className="text-[11px] text-slate-400">
              {hud.modeId === 'time_trial' ? 'Time' : 'Flips'}
            </div>
            <div className="font-mono-num text-xl font-bold text-cyan-300 mt-0.5">
              {hud.modeId === 'time_trial' ? `${hud.elapsedSec.toFixed(1)}s` : hud.flips}
            </div>
          </div>
          <div className="bg-[#090f1d] border border-slate-800 rounded-xl p-3 text-center">
            <div className="text-[11px] text-slate-400">Total CR</div>
            <div className="font-mono-num text-xl font-bold text-amber-300 mt-0.5">
              +{hud.runCredits.toLocaleString()}
            </div>
          </div>
        </div>

        {rb && (
          <div className="bg-[#090f1d] border border-slate-800 rounded-xl p-3 text-xs flex flex-col gap-1.5">
            <div className="flex justify-between text-slate-300">
              <span>Coins &amp; Obstacles</span>
              <span className="font-mono-num">+{rb.coins}</span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Distance Bonus</span>
              <span className="font-mono-num">+{rb.distanceBonus}</span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Airtime ({hud.airTimeSec.toFixed(1)}s)</span>
              <span className="font-mono-num">+{rb.airtimeBonus}</span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Flips &amp; Stunts</span>
              <span className="font-mono-num">+{rb.flipStuntBonus}</span>
            </div>
            {rb.modeBonus > 0 && (
              <div className="flex justify-between text-lime-400 font-semibold border-t border-slate-800 pt-1">
                <span>Mode Bonus</span>
                <span className="font-mono-num">+{rb.modeBonus}</span>
              </div>
            )}
          </div>
        )}

        <div className="text-center text-xs text-slate-400 font-mono-num">
          Best {hud.bestDistance} m
          {hud.bestTimeSec !== null && hud.modeId === 'time_trial' ? ` · Best Time ${hud.bestTimeSec.toFixed(1)}s` : ''}
          {' · '}Bank {hud.totalCredits.toLocaleString()} CR
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            data-start="true"
            onClick={onRetry}
            className="w-full inline-flex items-center justify-center gap-2 neon-cta text-slate-950 font-display font-bold py-3 rounded-lg cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Play Again
          </button>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onGarage}
              className="inline-flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 font-display font-semibold text-xs py-2.5 rounded-lg cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5 text-cyan-300" />
              Garage
            </button>
            <button
              type="button"
              onClick={onMissions}
              className="inline-flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 font-display font-semibold text-xs py-2.5 rounded-lg cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-300" />
              Missions
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="inline-flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 font-display font-semibold text-xs py-2.5 rounded-lg cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              Title
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
