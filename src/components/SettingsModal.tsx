import { useState } from 'react';
import { X, Volume2, VolumeX, CloudRain, Activity, RotateCcw } from 'lucide-react';
import { GameSettings } from '../game/core/types';
import { GAME_VERSION } from '../game/core/constants';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (partial: Partial<GameSettings>) => void;
  onResetSave: () => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onUpdate, onResetSave, onClose }: SettingsModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const sliders: Array<{
    key: 'masterVolume' | 'sfxVolume' | 'engineVolume';
    label: string;
    value: number;
  }> = [
    { key: 'masterVolume', label: 'Master Volume', value: settings.masterVolume },
    { key: 'sfxVolume', label: 'Effects Volume', value: settings.sfxVolume },
    { key: 'engineVolume', label: 'Engine Volume', value: settings.engineVolume },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/78 p-4">
      <div className="w-full max-w-sm neon-panel rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-2xl text-white">Settings</h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Independent Audio Volume Sliders */}
        <div className="flex flex-col gap-3 pb-3 border-b border-slate-800/80">
          {sliders.map((s) => (
            <label key={s.key} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">{s.label}</span>
                <span className="font-mono-num text-cyan-300 font-semibold">
                  {Math.round(s.value * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(s.value * 100)}
                onChange={(e) => onUpdate({ [s.key]: Number(e.target.value) / 100 })}
                className="w-full h-1.5 bg-slate-800 rounded-lg cursor-pointer neon-range"
              />
            </label>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onUpdate({ muted: !settings.muted })}
            className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#060c1a] border border-slate-800 hover:border-cyan-400/50 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-100">
              {settings.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
              Master Sound
            </span>
            <span className={`font-mono-num text-xs font-bold ${settings.muted ? 'text-red-400' : 'text-lime-400'}`}>
              {settings.muted ? 'OFF' : 'ON'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onUpdate({ engineAudio: !settings.engineAudio })}
            className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#060c1a] border border-slate-800 hover:border-cyan-400/50 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-100">
              <Volume2 className="w-4 h-4 text-sky-300" />
              Engine Audio
            </span>
            <span className={`font-mono-num text-xs font-bold ${settings.engineAudio ? 'text-lime-400' : 'text-slate-500'}`}>
              {settings.engineAudio ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onUpdate({ screenShake: !settings.screenShake })}
            className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#060c1a] border border-slate-800 hover:border-cyan-400/50 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-100">
              <Activity className="w-4 h-4 text-lime-300" />
              Camera Shake
            </span>
            <span className={`font-mono-num text-xs font-bold ${settings.screenShake ? 'text-lime-400' : 'text-slate-500'}`}>
              {settings.screenShake ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onUpdate({ weatherVisuals: !settings.weatherVisuals })}
            className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#060c1a] border border-slate-800 hover:border-cyan-400/50 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-100">
              <CloudRain className="w-4 h-4 text-cyan-300" />
              Weather Particles
            </span>
            <span className={`font-mono-num text-xs font-bold ${settings.weatherVisuals ? 'text-lime-400' : 'text-slate-500'}`}>
              {settings.weatherVisuals ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div className="border-t border-slate-800 pt-3 flex flex-col gap-2">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-red-950/50 hover:bg-red-950 border border-red-500/40 text-red-300 text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Local Save Data
            </button>
          ) : (
            <div className="flex flex-col gap-2 bg-red-950/40 border border-red-500/50 rounded-xl p-3">
              <div className="text-xs text-red-200 text-center">
                Erase all credits, vehicles, upgrades, and records?
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetSave();
                    setConfirmReset(false);
                    onClose();
                  }}
                  className="bg-red-500 hover:bg-red-400 text-white font-display font-bold text-xs py-2 rounded-lg cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold py-2 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="text-center font-mono-num text-[10px] tracking-widest uppercase text-slate-500 pt-1">
          Neon Ascent v{GAME_VERSION} · Offline Build
        </div>
      </div>
    </div>
  );
}
