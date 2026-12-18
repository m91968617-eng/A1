import { useEffect, useRef, useState } from 'react';
import { Chapter2Garage } from './components/Chapter2Garage';
import { GarageView } from './components/GarageView';
import { HudOverlay } from './components/HudOverlay';
import { MissionsModal } from './components/MissionsModal';
import { PauseModal } from './components/PauseModal';
import { RunSummaryModal } from './components/RunSummaryModal';
import { SettingsModal } from './components/SettingsModal';
import { TitleOverlay } from './components/TitleOverlay';
import { GameEngine } from './game/core/engine';
import { HudSnapshot, SaveDataV1 } from './game/core/types';
import { BIOMES } from './game/data/biomes';
import { getMissionById } from './game/data/missions';
import { getDailyChallengesForDate } from './game/data/progression';
import { getVehicleById } from './game/data/vehicles';
import { createDefaultSave, getBestKey } from './game/systems/save';

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [save, setSave] = useState<SaveDataV1>(() => createDefaultSave());
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [garageTab, setGarageTab] = useState<'garage' | 'workshop'>('garage');
  const [c2GarageOpen, setC2GarageOpen] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const engine = new GameEngine(canvas, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onSaveUpdate: (nextSave) => setSave(nextSave),
    });
    engineRef.current = engine;

    const handleResize = () => {
      engine.resize(container.clientWidth, container.clientHeight);
    };
    handleResize();

    const ro = new ResizeObserver(handleResize);
    ro.observe(container);
    engine.start();

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewRun(false);
    }

    return () => {
      ro.disconnect();
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const vehicle = getVehicleById(save.selectedVehicleId);
  const biome = BIOMES[save.selectedBiomeId] ?? BIOMES.green_valley;
  const bestDist = Math.floor(save.bestDistance[getBestKey(biome.id, vehicle.id)] ?? 0);

  const claimableActive = save.activeMissionIds.filter((id) => {
    const m = getMissionById(id);
    if (!m || save.missionClaimed[id]) return false;
    return (save.missionProgress[id] ?? 0) >= m.target;
  }).length;

  const claimableDaily = getDailyChallengesForDate(save.dailyDate).filter((d) => {
    if (save.dailyClaimed[d.id]) return false;
    return (save.dailyProgress[d.id] ?? 0) >= d.target;
  }).length;

  const claimableMissions = claimableActive + claimableDaily;
  const phase = hud?.phase ?? 'title';

  const openGarageTab = (tab: 'garage' | 'workshop') => {
    engineRef.current?.playUiClick();
    if (tab === 'garage') {
      setC2GarageOpen(true);
      return;
    }
    setGarageTab(tab);
    engineRef.current?.setPhase('garage');
  };

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden bg-[#060b18]">
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        className="block w-full h-full"
      />

      {phase === 'title' && (
        <TitleOverlay
          vehicle={vehicle}
          biome={biome}
          modeId={save.selectedModeId}
          credits={save.credits}
          bestDistance={bestDist}
          claimableMissions={claimableMissions}
          onStart={() => {
            engineRef.current?.playUiClick();
            engineRef.current?.startNewRun();
          }}
          onOpenGarage={() => openGarageTab('garage')}
          onOpenWorkshop={() => openGarageTab('workshop')}
          onOpenMissions={() => {
            engineRef.current?.playUiClick();
            setMissionsOpen(true);
          }}
          onOpenSettings={() => {
            engineRef.current?.playUiClick();
            setSettingsOpen(true);
          }}
        />
      )}

      {phase === 'playing' && hud && (
        <HudOverlay
          hud={hud}
          onPause={() => {
            engineRef.current?.playUiClick();
            engineRef.current?.setPhase('paused');
          }}
          onRestart={() => {
            engineRef.current?.playUiClick();
            engineRef.current?.startNewRun();
          }}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onTouchControl={(action, active) => engineRef.current?.setTouchControl(action, active)}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          onResume={() => {
            engineRef.current?.playUiClick();
            engineRef.current?.setPhase('playing');
          }}
          onRestart={() => {
            engineRef.current?.playUiClick();
            engineRef.current?.startNewRun();
          }}
          onGarage={() => openGarageTab('garage')}
          onWorkshop={() => openGarageTab('workshop')}
          onSettings={() => {
            engineRef.current?.playUiClick();
            setSettingsOpen(true);
          }}
          onTitle={() => {
            engineRef.current?.playUiClick();
            engineRef.current?.setPhase('title');
          }}
        />
      )}

      {phase === 'gameover' && hud && (
        <RunSummaryModal
          hud={hud}
          onRetry={() => {
            engineRef.current?.playUiClick();
            engineRef.current?.startNewRun();
          }}
          onGarage={() => openGarageTab('garage')}
          onMissions={() => {
            engineRef.current?.playUiClick();
            setMissionsOpen(true);
          }}
          onTitle={() => {
            engineRef.current?.playUiClick();
            engineRef.current?.setPhase('title');
          }}
        />
      )}

      {phase === 'garage' && (
        <GarageView
          key={garageTab}
          save={save}
          initialTab={garageTab}
          onBack={() => {
            engineRef.current?.playUiClick();
            engineRef.current?.setPhase('title');
          }}
          onDrive={() => {
            engineRef.current?.playUiClick();
            engineRef.current?.startNewRun();
          }}
          onSelectVehicle={(id) => {
            engineRef.current?.playUiClick();
            engineRef.current?.selectVehicle(id);
          }}
          onUnlockVehicle={(id) => {
            engineRef.current?.playUiClick();
            engineRef.current?.unlockVehicle(id);
          }}
          onBuyUpgrade={(vid, track) => engineRef.current?.buyUpgrade(vid, track)}
          onSelectBiome={(bid) => {
            engineRef.current?.playUiClick();
            engineRef.current?.selectOrUnlockBiome(bid);
          }}
          onSelectMode={(mid) => {
            engineRef.current?.playUiClick();
            engineRef.current?.selectMode(mid);
          }}
          onEquipPaint={(vid, pid) => {
            engineRef.current?.playUiClick();
            engineRef.current?.unlockOrEquipPaint(vid, pid);
          }}
          onEquipWheel={(vid, wid) => {
            engineRef.current?.playUiClick();
            engineRef.current?.unlockOrEquipWheel(vid, wid);
          }}
        />
      )}

      {missionsOpen && (
        <MissionsModal
          save={save}
          onClaimMission={(id) => engineRef.current?.claimMission(id)}
          onClaimDaily={(id) => engineRef.current?.claimDailyChallenge(id)}
          onStartCareerStage={(stageIdx) => {
            engineRef.current?.playUiClick();
            engineRef.current?.startCareerStage(stageIdx);
          }}
          onClose={() => {
            engineRef.current?.playUiClick();
            setMissionsOpen(false);
          }}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={save.settings}
          onUpdate={(partial) => engineRef.current?.updateSettings(partial)}
          onResetSave={() => engineRef.current?.resetSaveData()}
          onClose={() => {
            engineRef.current?.playUiClick();
            setSettingsOpen(false);
          }}
        />
      )}

      {c2GarageOpen && (
        <Chapter2Garage
          save={save}
          onSelectVehicle={(id) => {
            engineRef.current?.playUiClick();
            engineRef.current?.selectChapter2Vehicle(id);
          }}
          onSelectTheme={(id) => {
            engineRef.current?.playUiClick();
            engineRef.current?.selectStageTheme(id);
          }}
          onSetPaint={(vid, pid) => {
            engineRef.current?.playUiClick();
            engineRef.current?.setChapter2Paint(vid, pid);
          }}
          onSetAccent={(vid, aid) => {
            engineRef.current?.playUiClick();
            engineRef.current?.setChapter2Accent(vid, aid);
          }}
          onStart={() => {
            engineRef.current?.playUiClick();
            setC2GarageOpen(false);
            engineRef.current?.startNewRun();
          }}
          onClose={() => {
            engineRef.current?.playUiClick();
            setC2GarageOpen(false);
          }}
        />
      )}
    </div>
  );
}
