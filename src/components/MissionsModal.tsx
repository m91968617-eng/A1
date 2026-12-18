import { useState } from 'react';
import { X, Check, Play } from 'lucide-react';
import { SaveDataV1 } from '../game/core/types';
import { BIOMES } from '../game/data/biomes';
import { getMissionById } from '../game/data/missions';
import { CAREER_STAGES, getDailyChallengesForDate } from '../game/data/progression';

interface MissionsModalProps {
  save: SaveDataV1;
  onClaimMission: (missionId: string) => void;
  onClaimDaily: (dailyId: string) => void;
  onStartCareerStage: (stageIndex: number) => void;
  onClose: () => void;
}

type MissionTab = 'active' | 'daily' | 'career';

export function MissionsModal({
  save,
  onClaimMission,
  onClaimDaily,
  onStartCareerStage,
  onClose,
}: MissionsModalProps) {
  const [tab, setTab] = useState<MissionTab>('active');
  const dailyList = getDailyChallengesForDate(save.dailyDate);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/78 p-4">
      <div className="w-full max-w-lg neon-panel rounded-2xl p-6 flex flex-col gap-4 max-h-[88vh]">
        <div className="flex items-center justify-between shrink-0">
          <h2 className="font-display font-bold text-2xl text-white">Missions &amp; Career</h2>
          <button
            type="button"
            aria-label="Close missions"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1.5 bg-[#090f1d] p-1 rounded-xl border border-slate-800 shrink-0">
          {([
            ['active', 'Active'],
            ['daily', 'Daily'],
            ['career', 'Career'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`py-2 rounded-lg text-xs font-display font-semibold cursor-pointer transition-colors ${
                tab === id ? 'neon-cta text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 overflow-y-auto pr-0.5">
          {tab === 'active' &&
            save.activeMissionIds.map((id) => {
              const def = getMissionById(id);
              if (!def) return null;
              const prog = Math.min(def.target, save.missionProgress[id] ?? 0);
              const pct = Math.round((prog / def.target) * 100);
              const claimed = Boolean(save.missionClaimed[id]);
              const ready = prog >= def.target && !claimed;

              return (
                <div key={id} className="bg-[#090f1d] border border-slate-800 rounded-xl p-4 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-sm font-medium text-slate-100">{def.title}</div>
                    <div className="font-mono-num text-xs font-bold text-amber-300 shrink-0">
                      +{def.reward} CR
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-2 bg-slate-800 rounded-sm overflow-hidden">
                      <div className={`h-full ${ready ? 'bg-amber-400' : 'bg-cyan-400'}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                      {prog}/{def.target}
                    </span>
                  </div>
                  {ready && (
                    <button
                      type="button"
                      onClick={() => onClaimMission(id)}
                      className="mt-1 w-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs py-2 rounded-lg cursor-pointer"
                    >
                      Claim Reward
                    </button>
                  )}
                </div>
              );
            })}

          {tab === 'daily' && (
            <>
              <div className="text-[11px] text-slate-400 font-mono-num">
                Offline Daily Set · {save.dailyDate}
              </div>
              {dailyList.map((def) => {
                const prog = Math.min(def.target, save.dailyProgress[def.id] ?? 0);
                const pct = Math.round((prog / def.target) * 100);
                const claimed = Boolean(save.dailyClaimed[def.id]);
                const ready = prog >= def.target && !claimed;

                return (
                  <div key={def.id} className="bg-[#090f1d] border border-slate-800 rounded-xl p-4 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="text-sm font-medium text-slate-100">{def.title}</div>
                      <div className="font-mono-num text-xs font-bold text-amber-300 shrink-0">
                        +{def.reward} CR
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-2 bg-slate-800 rounded-sm overflow-hidden">
                        <div
                          className={`h-full ${claimed ? 'bg-emerald-400' : ready ? 'bg-amber-400' : 'bg-cyan-400'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                        {claimed ? 'Claimed' : `${prog}/${def.target}`}
                      </span>
                    </div>
                    {ready && (
                      <button
                        type="button"
                        onClick={() => onClaimDaily(def.id)}
                        className="mt-1 w-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs py-2 rounded-lg cursor-pointer"
                      >
                        Claim Daily Reward
                      </button>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {tab === 'career' &&
            CAREER_STAGES.map((stage) => {
              const cleared = Boolean(save.claimedRewardIds[`career:${stage.index}`]);
              const biome = BIOMES[stage.biomeId];
              return (
                <div
                  key={stage.index}
                  className="bg-[#090f1d] border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display font-bold text-sm text-white">
                        Stage {stage.index}: {stage.title}
                      </span>
                      {cleared && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 font-mono-num">
                      {biome.name} · Reach {stage.targetDistance}m · +{stage.reward} CR
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onStartCareerStage(stage.index);
                      onClose();
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-display font-bold text-xs shrink-0 cursor-pointer ${
                      cleared
                        ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                        : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {cleared ? 'Replay' : 'Play'}
                  </button>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
