import { Play, RotateCcw, Wrench, Palette, Settings, Home } from 'lucide-react';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onGarage: () => void;
  onWorkshop: () => void;
  onSettings: () => void;
  onTitle: () => void;
}

export function PauseModal({
  onResume,
  onRestart,
  onGarage,
  onWorkshop,
  onSettings,
  onTitle,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/76 p-4">
      <div className="w-full max-w-sm neon-panel rounded-2xl p-6 flex flex-col gap-3.5">
        <h2 className="font-display font-bold text-2xl text-white text-center">Paused</h2>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full inline-flex items-center justify-center gap-2 neon-cta text-slate-950 font-display font-bold py-3 rounded-lg cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full inline-flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-100 font-display font-semibold py-2.5 rounded-lg cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Restart
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onGarage}
              className="inline-flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 font-display font-semibold text-sm py-2.5 rounded-lg cursor-pointer"
            >
              <Wrench className="w-4 h-4 text-cyan-300" />
              Garage
            </button>
            <button
              type="button"
              onClick={onWorkshop}
              className="inline-flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 font-display font-semibold text-sm py-2.5 rounded-lg cursor-pointer"
            >
              <Palette className="w-4 h-4 text-lime-300" />
              Workshop
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onSettings}
              className="inline-flex items-center justify-center gap-1.5 bg-transparent hover:bg-slate-800/60 border border-slate-700 text-slate-200 font-display font-medium text-sm py-2.5 rounded-lg cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              Settings
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="inline-flex items-center justify-center gap-1.5 bg-transparent hover:bg-slate-800/60 border border-slate-700 text-slate-300 font-display font-medium text-sm py-2.5 rounded-lg cursor-pointer"
            >
              <Home className="w-4 h-4" />
              Title
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
