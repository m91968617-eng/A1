import {
  FIXED_DT,
  GRAVITY,
  HUD_EMIT_INTERVAL_MS,
  MAX_FRAME_DT,
  MAX_SUBSTEPS,
} from './constants';
import {
  captureRenderPose,
  createEmptyStepEvents,
  createInitialVehicleState,
  interpolateRenderPose,
  stepVehiclePhysics,
} from './physics';
import { StuntTracker } from './stunts';
import { TerrainWorld } from './terrain';
import {
  computeWeatherPhysicsModifiers,
  createNeutralWeatherState,
  evaluateWeather,
  WeatherPhysicsModifiers,
} from './weather';
import {
  BiomeId,
  EffectiveVehicleSpec,
  GameModeId,
  GameOverReason,
  GamePhase,
  GameSettings,
  HudSnapshot,
  InterpolatedRenderPose,
  PaintFinishId,
  RunRewardBreakdown,
  SaveDataV1,
  UpgradeTrack,
  VehiclePhysicsState,
  WeatherState,
  WheelStyleId,
} from './types';
import { BIOMES } from '../data/biomes';
import { getMissionById, pickReplacementMission } from '../data/missions';
import {
  CAREER_STAGES,
  GAME_MODES,
  getDailyChallengesForDate,
  getLocalDateKey,
  PAINT_OPTIONS,
  VEHICLE_MASTERY_MISSIONS,
  WHEEL_STYLE_OPTIONS,
} from '../data/progression';
import { getVehicleById } from '../data/vehicles';
import { getThemeDef, StageThemeDef } from '../data/themeDefs';
import { buildChapter2EffectiveSpec, getVehicleDefById } from '../data/vehicleDefs';
import { AudioEngine } from '../systems/audio';
import { ControlAction, InputController } from '../systems/input';
import { ParticlePool } from '../systems/particles';
import { GameRenderer } from '../systems/renderer';
import {
  clearSave,
  getBestKey,
  getBestTimeKey,
  loadSave,
  persistSave,
} from '../systems/save';
import { buildEffectiveVehicleSpec, getUpgradeCost } from '../systems/upgrades';

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onSaveUpdate: (save: SaveDataV1) => void;
}

const DISTANCE_CHALLENGE_TARGET = 260;
const TIME_TRIAL_DISTANCE = 220;
const STUNT_CHALLENGE_DURATION = 50;
const STUNT_CHALLENGE_FLIPS = 3;

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private renderer: GameRenderer;
  private audio = new AudioEngine();
  private particles = new ParticlePool();
  private stunts = new StuntTracker();
  private input: InputController;
  private callbacks: EngineCallbacks;

  private save: SaveDataV1;
  private phase: GamePhase = 'title';
  private spec: EffectiveVehicleSpec;
  private terrain: TerrainWorld;
  private state: VehiclePhysicsState;
  private prevPose: InterpolatedRenderPose = { x: 0, y: 0, angle: 0, wheels: [] };
  private currPose: InterpolatedRenderPose = { x: 0, y: 0, angle: 0, wheels: [] };
  private renderPose: InterpolatedRenderPose = { x: 0, y: 0, angle: 0, wheels: [] };
  private events = createEmptyStepEvents();
  private weather: WeatherState = createNeutralWeatherState();
  private weatherMods: WeatherPhysicsModifiers = {
    frictionMult: 1,
    dragMult: 1,
    windForceX: 0,
    windTorqueFactor: 0,
  };

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private accumulator = 0;
  private timeSec = 0;
  private runElapsedSec = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private camX = 2;
  private camY = 1.5;
  private runCoins = 0;
  private runStuntCredits = 0;
  private runObstacleBonus = 0;
  private runCredits = 0;
  private modeVictory = false;
  private rewardBreakdown: RunRewardBreakdown | null = null;
  private gameOverReason: GameOverReason = null;
  private isNewBest = false;
  private lastHudEmitMs = 0;
  private runRecorded = false;
  private activeCareerStageIndex: number | null = null;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.renderer = new GameRenderer(canvas);
    this.save = loadSave();

    this.audio.setMuted(this.save.settings.muted);
    this.audio.setEngineEnabled(this.save.settings.engineAudio);
    this.audio.setVolumes(
      this.save.settings.masterVolume,
      this.save.settings.sfxVolume,
      this.save.settings.engineVolume,
    );

    const biome = BIOMES[this.save.selectedBiomeId] ?? BIOMES.green_valley;
    this.spec = this.computeActiveSpec();
    this.terrain = new TerrainWorld(biome, 4207);
    this.state = createInitialVehicleState(this.spec, this.terrain, 2.0);
    captureRenderPose(this.state, this.prevPose);
    captureRenderPose(this.state, this.currPose);
    captureRenderPose(this.state, this.renderPose);

    this.input = new InputController({
      onUserGesture: () => this.audio.unlock(),
      onPauseToggle: () => {
        if (this.phase === 'playing') this.setPhase('paused');
        else if (this.phase === 'paused') this.setPhase('playing');
      },
      onQuickRestart: () => {
        if (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'gameover') {
          this.startNewRun();
        }
      },
      onMuteToggle: () => this.toggleMute(),
      onStartOrConfirm: () => {
        if (this.phase === 'title') this.startNewRun();
      },
    });
  }

  public getActiveTheme(): StageThemeDef {
    return getThemeDef(this.save.selectedThemeId);
  }

  private computeActiveSpec(): EffectiveVehicleSpec {
    const c2Id = this.save.chapter2VehicleId ?? 'neon_x1';
    const theme = this.getActiveTheme();
    const paintId = this.save.chapter2Paints?.[c2Id] ?? 'original';
    const accentId = this.save.chapter2Accents?.[c2Id] ?? 'cyan';

    if (c2Id !== 'neon_x1') {
      const def = getVehicleDefById(c2Id);
      return buildChapter2EffectiveSpec(def, paintId, accentId, theme.lowContrastOutline);
    }

    const base = getVehicleById(this.save.selectedVehicleId);
    const upg = this.save.upgrades[base.id];
    const cust = this.save.vehicleCustomizations[base.id];
    const spec = buildEffectiveVehicleSpec(base, upg, cust);
    if (base.id === 'neon_x1') {
      const c2Spec = buildChapter2EffectiveSpec(getVehicleDefById('neon_x1'), paintId, accentId, theme.lowContrastOutline);
      if (paintId !== 'original') {
        spec.bodyPaintHex = c2Spec.bodyPaintHex;
        spec.bodyPaintDarkHex = c2Spec.bodyPaintDarkHex;
      }
      if (accentId !== 'cyan') {
        spec.accentColor = c2Spec.accentColor;
      }
      if (theme.lowContrastOutline) {
        spec.lowContrastOutline = true;
      }
    }
    return spec;
  }

  public selectChapter2Vehicle(vehicleId: string): void {
    const def = getVehicleDefById(vehicleId);
    this.save.chapter2VehicleId = def.id;
    if (def.id === 'neon_x1') this.save.selectedVehicleId = 'neon_x1';
    this.spec = this.computeActiveSpec();
    this.resetShowcasePose();
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
  }

  public selectStageTheme(themeId: string): void {
    const theme = getThemeDef(themeId);
    this.save.selectedThemeId = theme.id;
    this.spec = this.computeActiveSpec();
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
  }

  public setChapter2Paint(vehicleId: string, paintId: string): void {
    const next = { ...(this.save.chapter2Paints ?? {}), [vehicleId]: paintId };
    this.save.chapter2Paints = next;
    this.spec = this.computeActiveSpec();
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
  }

  public setChapter2Accent(vehicleId: string, accentId: string): void {
    const next = { ...(this.save.chapter2Accents ?? {}), [vehicleId]: accentId };
    this.save.chapter2Accents = next;
    this.spec = this.computeActiveSpec();
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
  }

  public getSave(): SaveDataV1 {
    return this.save;
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public start(): void {
    this.input.attach();
    this.syncBodyState();
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);

    this.lastFrameMs = performance.now();
    const tick = (nowMs: number) => {
      this.rafId = requestAnimationFrame(tick);
      this.frame(nowMs);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.input.detach();
    this.audio.dispose();
  }

  public resize(width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    const ctx = this.canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    this.renderer.resize(width, height);
  }

  public setTouchControl(action: ControlAction, active: boolean): void {
    this.input.setTouchControl(action, active);
  }

  public setPhase(next: GamePhase): void {
    const prev = this.phase;
    this.phase = next;
    if (next !== 'playing') {
      this.input.clearAll();
      this.audio.updateEngine(0, 0, false, 'ice', false, 0);
    }
    if (next === 'paused' || (prev === 'paused' && next === 'playing')) {
      this.accumulator = 0;
      this.lastFrameMs = performance.now();
    }
    this.syncBodyState();
    this.emitHud(true);
  }

  private getActiveCareerStage() {
    if (this.activeCareerStageIndex !== null) {
      const found = CAREER_STAGES.find((s) => s.index === this.activeCareerStageIndex);
      if (found) return found;
    }
    return CAREER_STAGES[Math.min(this.save.careerStage, CAREER_STAGES.length - 1)];
  }

  private syncBodyState(): void {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = this.phase === 'garage' ? 'title' : this.phase;
    }
  }

  public selectMode(modeId: GameModeId): void {
    this.save.selectedModeId = modeId;
    if (modeId === 'career') {
      const stage = CAREER_STAGES[Math.min(this.save.careerStage, CAREER_STAGES.length - 1)];
      if (stage) {
        this.activeCareerStageIndex = stage.index;
        if (!this.save.unlockedBiomes.includes(stage.biomeId)) {
          this.save.unlockedBiomes = [...this.save.unlockedBiomes, stage.biomeId];
        }
        this.save.selectedBiomeId = stage.biomeId;
        this.terrain.reset(BIOMES[stage.biomeId], 4207 + stage.index * 131);
        this.resetShowcasePose();
      }
    } else {
      this.activeCareerStageIndex = null;
    }
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
  }

  public startCareerStage(stageIndex: number): void {
    const stage = CAREER_STAGES.find((s) => s.index === stageIndex);
    if (!stage) return;
    this.activeCareerStageIndex = stage.index;
    if (!this.save.unlockedBiomes.includes(stage.biomeId)) {
      this.save.unlockedBiomes = [...this.save.unlockedBiomes, stage.biomeId];
    }
    this.save.selectedModeId = 'career';
    this.save.selectedBiomeId = stage.biomeId;
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.startNewRun();
  }

  public startNewRun(unlockAudio = true): void {
    if (unlockAudio) {
      this.audio.unlock();
    }
    this.spec = this.computeActiveSpec();
    const biome = BIOMES[this.save.selectedBiomeId] ?? BIOMES.green_valley;
    // Time Trial & Career use deterministic seeds per stage/track for fair repeatable splits
    const seed =
      this.save.selectedModeId === 'career'
        ? 4207 + this.getActiveCareerStage().index * 131
        : this.save.selectedModeId === 'time_trial'
          ? 4207 + biome.id.length * 97
          : 4207 + Math.floor(Math.random() * 500);
    this.terrain.reset(biome, seed);
    this.state = createInitialVehicleState(this.spec, this.terrain, 2.0);
    captureRenderPose(this.state, this.prevPose);
    captureRenderPose(this.state, this.currPose);
    captureRenderPose(this.state, this.renderPose);

    this.particles.clear();
    this.stunts.reset();
    this.accumulator = 0;
    this.runElapsedSec = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.runCoins = 0;
    this.runStuntCredits = 0;
    this.runObstacleBonus = 0;
    this.runCredits = 0;
    this.modeVictory = false;
    this.rewardBreakdown = null;
    this.gameOverReason = null;
    this.isNewBest = false;
    this.runRecorded = false;
    this.camX = this.state.x;
    this.camY = this.state.y + 1.0;

    this.input.clearAll();
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.phase = 'playing';
    this.syncBodyState();
    this.emitHud(true);
  }

  public selectVehicle(vehicleId: string): boolean {
    if (!this.save.unlockedVehicles.includes(vehicleId)) return false;
    this.save.selectedVehicleId = vehicleId;
    this.spec = this.computeActiveSpec();
    this.resetShowcasePose();
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
    return true;
  }

  public unlockVehicle(vehicleId: string): boolean {
    const v = getVehicleById(vehicleId);
    if (this.save.unlockedVehicles.includes(v.id)) return true;
    if (this.save.credits < v.unlockCost) return false;
    this.save.credits -= v.unlockCost;
    this.save.unlockedVehicles = [...this.save.unlockedVehicles, v.id];
    this.save.selectedVehicleId = v.id;
    this.spec = this.computeActiveSpec();
    this.resetShowcasePose();
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
    return true;
  }

  public buyUpgrade(vehicleId: string, track: UpgradeTrack): boolean {
    if (!this.save.unlockedVehicles.includes(vehicleId)) return false;
    const base = getVehicleById(vehicleId);
    const upg = { ...this.save.upgrades[vehicleId] };
    const cost = getUpgradeCost(base, upg[track]);
    if (cost <= 0 || this.save.credits < cost) return false;

    this.save.credits -= cost;
    upg[track]++;
    this.save.upgrades = { ...this.save.upgrades, [vehicleId]: upg };
    if (this.save.selectedVehicleId === vehicleId) {
      this.spec = this.computeActiveSpec();
    }
    this.audio.playCoin();
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
    return true;
  }

  public unlockOrEquipPaint(vehicleId: string, paintId: PaintFinishId): boolean {
    const opt = PAINT_OPTIONS.find((p) => p.id === paintId);
    if (!opt) return false;
    if (!this.save.unlockedPaints.includes(paintId)) {
      if (this.save.credits < opt.cost) return false;
      this.save.credits -= opt.cost;
      this.save.unlockedPaints = [...this.save.unlockedPaints, paintId];
      this.audio.playCoin();
    }
    const prev = this.save.vehicleCustomizations[vehicleId] ?? { paintId: 'factory', wheelStyleId: 'sport' };
    this.save.vehicleCustomizations = {
      ...this.save.vehicleCustomizations,
      [vehicleId]: { ...prev, paintId },
    };
    if (this.save.selectedVehicleId === vehicleId) {
      this.spec = this.computeActiveSpec();
    }
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
    return true;
  }

  public unlockOrEquipWheel(vehicleId: string, wheelStyleId: WheelStyleId): boolean {
    const opt = WHEEL_STYLE_OPTIONS.find((w) => w.id === wheelStyleId);
    if (!opt) return false;
    if (!this.save.unlockedWheels.includes(wheelStyleId)) {
      if (this.save.credits < opt.cost) return false;
      this.save.credits -= opt.cost;
      this.save.unlockedWheels = [...this.save.unlockedWheels, wheelStyleId];
      this.audio.playCoin();
    }
    const prev = this.save.vehicleCustomizations[vehicleId] ?? { paintId: 'factory', wheelStyleId: 'sport' };
    this.save.vehicleCustomizations = {
      ...this.save.vehicleCustomizations,
      [vehicleId]: { ...prev, wheelStyleId },
    };
    if (this.save.selectedVehicleId === vehicleId) {
      this.spec = this.computeActiveSpec();
    }
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
    return true;
  }

  public selectOrUnlockBiome(biomeId: BiomeId): boolean {
    const biome = BIOMES[biomeId];
    if (!biome) return false;
    if (!this.save.unlockedBiomes.includes(biomeId)) {
      if (this.save.credits < biome.unlockCost) return false;
      this.save.credits -= biome.unlockCost;
      this.save.unlockedBiomes = [...this.save.unlockedBiomes, biomeId];
    }
    this.save.selectedBiomeId = biomeId;
    this.terrain.reset(biome, 4207);
    this.resetShowcasePose();
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
    return true;
  }

  public claimMission(missionId: string): boolean {
    const def = getMissionById(missionId);
    if (!def) return false;
    const rewardKey = `mission:${missionId}`;
    const prog = this.save.missionProgress[missionId] ?? 0;
    if (prog < def.target || this.save.missionClaimed[missionId] || this.save.claimedRewardIds[rewardKey]) {
      return false;
    }

    this.save.credits += def.reward;
    this.save.missionClaimed = { ...this.save.missionClaimed, [missionId]: true };
    this.save.claimedRewardIds = { ...this.save.claimedRewardIds, [rewardKey]: true };
    const idx = this.save.activeMissionIds.indexOf(missionId);
    if (idx !== -1) {
      const nextId = pickReplacementMission(this.save.activeMissionIds, this.save.missionClaimed);
      const nextList = [...this.save.activeMissionIds];
      nextList[idx] = nextId;
      this.save.activeMissionIds = nextList;
    }
    this.audio.playStunt();
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
    return true;
  }

  public claimDailyChallenge(dailyId: string): boolean {
    const today = getLocalDateKey();
    if (this.save.dailyDate !== today) return false;
    const def = getDailyChallengesForDate(today).find((d) => d.id === dailyId);
    if (!def) return false;
    const rewardKey = `daily:${dailyId}`;
    const prog = this.save.dailyProgress[dailyId] ?? 0;
    if (prog < def.target || this.save.dailyClaimed[dailyId] || this.save.claimedRewardIds[rewardKey]) {
      return false;
    }

    this.save.credits += def.reward;
    this.save.dailyClaimed = { ...this.save.dailyClaimed, [dailyId]: true };
    this.save.claimedRewardIds = { ...this.save.claimedRewardIds, [rewardKey]: true };
    this.audio.playStunt();
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
    return true;
  }

  public playUiClick(): void {
    this.audio.unlock();
    this.audio.playUiClick();
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.save.settings = { ...this.save.settings, ...partial };
    this.audio.setMuted(this.save.settings.muted);
    this.audio.setEngineEnabled(this.save.settings.engineAudio);
    this.audio.setVolumes(
      this.save.settings.masterVolume,
      this.save.settings.sfxVolume,
      this.save.settings.engineVolume,
    );
    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
  }

  public toggleMute(): void {
    this.updateSettings({ muted: !this.save.settings.muted });
  }

  public resetSaveData(): void {
    this.save = clearSave();
    this.activeCareerStageIndex = null;
    this.audio.setMuted(this.save.settings.muted);
    this.audio.setEngineEnabled(this.save.settings.engineAudio);
    this.audio.setVolumes(
      this.save.settings.masterVolume,
      this.save.settings.sfxVolume,
      this.save.settings.engineVolume,
    );
    this.audio.updateEngine(0, 0, false, 'ice', false, 0);
    this.input.clearAll();
    this.particles.clear();
    this.stunts.reset();
    this.accumulator = 0;
    this.lastFrameMs = performance.now();
    this.runElapsedSec = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.runCoins = 0;
    this.runStuntCredits = 0;
    this.runObstacleBonus = 0;
    this.runCredits = 0;
    this.modeVictory = false;
    this.rewardBreakdown = null;
    this.gameOverReason = null;
    this.isNewBest = false;
    this.runRecorded = false;
    this.spec = this.computeActiveSpec();
    this.terrain.reset(BIOMES[this.save.selectedBiomeId], 4207);
    this.resetShowcasePose();
    this.phase = 'title';
    this.syncBodyState();
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud(true);
  }

  private resetShowcasePose(): void {
    this.state = createInitialVehicleState(this.spec, this.terrain, 2.0);
    captureRenderPose(this.state, this.prevPose);
    captureRenderPose(this.state, this.currPose);
    captureRenderPose(this.state, this.renderPose);
    this.camX = this.state.x;
    this.camY = this.state.y + 1.0;
  }

  private evaluateModeObjective(): {
    label: string;
    objectiveText: string;
    progress: number;
    timeRemaining: number | null;
    completedNow: boolean;
    timedOut: boolean;
  } {
    const mode = this.save.selectedModeId;
    const dist = this.state.maxDistance;
    if (mode === 'career') {
      const stage = this.getActiveCareerStage();
      return {
        label: `Career S${stage.index}`,
        objectiveText: `${stage.title} · ${Math.floor(dist)}/${stage.targetDistance}m`,
        progress: Math.min(1, dist / stage.targetDistance),
        timeRemaining: null,
        completedNow: dist >= stage.targetDistance,
        timedOut: false,
      };
    }
    if (mode === 'distance') {
      return {
        label: 'Distance',
        objectiveText: `Target ${Math.floor(dist)}/${DISTANCE_CHALLENGE_TARGET}m`,
        progress: Math.min(1, dist / DISTANCE_CHALLENGE_TARGET),
        timeRemaining: null,
        completedNow: dist >= DISTANCE_CHALLENGE_TARGET,
        timedOut: false,
      };
    }
    if (mode === 'time_trial') {
      return {
        label: 'Time Trial',
        objectiveText: `${this.runElapsedSec.toFixed(1)}s · ${Math.floor(dist)}/${TIME_TRIAL_DISTANCE}m`,
        progress: Math.min(1, dist / TIME_TRIAL_DISTANCE),
        timeRemaining: null,
        completedNow: dist >= TIME_TRIAL_DISTANCE,
        timedOut: false,
      };
    }
    if (mode === 'stunt') {
      const flips = this.stunts.counters.flipsThisRun;
      const air = this.stunts.counters.totalAirTime;
      const rem = Math.max(0, STUNT_CHALLENGE_DURATION - this.runElapsedSec);
      const done = flips >= STUNT_CHALLENGE_FLIPS || air >= 6.5;
      return {
        label: 'Stunt Trial',
        objectiveText: `Flips ${flips}/${STUNT_CHALLENGE_FLIPS} · ${rem.toFixed(0)}s left`,
        progress: Math.min(1, Math.max(flips / STUNT_CHALLENGE_FLIPS, air / 6.5)),
        timeRemaining: rem,
        completedNow: done,
        timedOut: rem <= 0 && !done,
      };
    }
    if (mode === 'vehicle_mission') {
      const m = VEHICLE_MASTERY_MISSIONS[this.save.selectedVehicleId] ?? VEHICLE_MASTERY_MISSIONS.neon_x1;
      const val =
        m.kind === 'distance'
          ? Math.floor(dist)
          : m.kind === 'flips'
            ? this.stunts.counters.flipsThisRun
            : m.kind === 'obstacles'
              ? this.stunts.counters.obstaclesSmashed
              : m.kind === 'airtime'
                ? Math.round(this.stunts.counters.totalAirTime * 10) / 10
                : Math.round(this.stunts.counters.totalWheelieTime * 10) / 10;
      return {
        label: 'Mastery',
        objectiveText: `${val}/${m.target} · ${m.title}`,
        progress: Math.min(1, val / m.target),
        timeRemaining: null,
        completedNow: val >= m.target,
        timedOut: false,
      };
    }
    return {
      label: 'Endless',
      objectiveText: '',
      progress: 0,
      timeRemaining: null,
      completedNow: false,
      timedOut: false,
    };
  }

  private frame(nowMs: number): void {
    const rawDt = Math.min((nowMs - this.lastFrameMs) / 1000, MAX_FRAME_DT);
    this.lastFrameMs = nowMs;
    this.timeSec += rawDt;

    const biome = BIOMES[this.save.selectedBiomeId] ?? BIOMES.green_valley;
    const theme = this.getActiveTheme();

    // Update deterministic weather state for active biome & world seed
    evaluateWeather(biome, this.terrain.seed, this.state.x, this.timeSec, this.weather);
    computeWeatherPhysicsModifiers(this.weather, biome, this.spec.dragArea, this.weatherMods);
    // Chapter 2 stage theme surface grip (only physics effect of themes; Snowmobile ignores Arctic penalty)
    if (!theme.isDefault && theme.surfaceGrip !== 1) {
      if (!(theme.id === 'arctic_snow' && this.spec.ignoreArcticPenalty)) {
        this.weatherMods.frictionMult *= theme.surfaceGrip;
      }
    }

    if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      } else {
        this.accumulator += rawDt;
        let substeps = 0;
        while (this.accumulator >= FIXED_DT && substeps < MAX_SUBSTEPS) {
          captureRenderPose(this.state, this.prevPose);
          stepVehiclePhysics(
            this.state,
            this.spec,
            this.input.state,
            this.terrain,
            FIXED_DT,
            biome.gravityScale,
            biome.isIcy,
            this.events,
            this.weatherMods,
          );
          captureRenderPose(this.state, this.currPose);
          this.handleStepEvents(nowMs, biome.gravityScale);
          this.runElapsedSec += FIXED_DT;
          this.accumulator -= FIXED_DT;
          substeps++;

          if (this.events.gameOverReason) {
            this.finishRun(this.events.gameOverReason, false);
            break;
          }

          const obj = this.evaluateModeObjective();
          if (obj.completedNow) {
            this.finishRun('completed', true);
            break;
          }
          if (obj.timedOut) {
            this.finishRun('timeout', false);
            break;
          }
        }
      }

      this.updateCollectiblesAndDebris(rawDt, biome.gravityScale);
      this.particles.update(rawDt, GRAVITY * biome.gravityScale);
      this.stunts.clearExpiredStunt(nowMs);

      const alpha = this.accumulator / FIXED_DT;
      interpolateRenderPose(this.prevPose, this.currPose, alpha, this.renderPose);

      const rpmRatio =
        (this.state.engineRpm - this.spec.idleRpm) /
        Math.max(1, this.spec.redlineRpm - this.spec.idleRpm);
      const voice =
        this.spec.id === 'titan_e' || this.spec.id === 'aeroflux' || this.spec.id === 'neon_x1'
          ? 'ev'
          : this.spec.id === 'iron_mammoth' || this.spec.id === 'frostbite'
            ? 'heavy'
            : this.spec.id === 'rocket_r' || this.spec.id === 'phoenix_z'
              ? 'rocket'
              : 'ice';
      const speedKmh = Math.hypot(this.state.vx, this.state.vy) * 3.6;
      this.audio.updateEngine(
        rpmRatio,
        Math.abs(this.state.throttle),
        this.state.fuel > 0,
        voice,
        this.state.brakeActive && this.state.groundedCount > 0,
        speedKmh,
      );
    } else if (this.phase === 'title') {
      this.accumulator += rawDt;
      let substeps = 0;
      while (this.accumulator >= FIXED_DT && substeps < MAX_SUBSTEPS) {
        captureRenderPose(this.state, this.prevPose);
        stepVehiclePhysics(
          this.state,
          this.spec,
          { gas: false, brake: false, rotateLeft: false, rotateRight: false, ability: false },
          this.terrain,
          FIXED_DT,
          biome.gravityScale,
          biome.isIcy,
          this.events,
        );
        captureRenderPose(this.state, this.currPose);
        this.accumulator -= FIXED_DT;
        substeps++;
      }
      interpolateRenderPose(this.prevPose, this.currPose, this.accumulator / FIXED_DT, this.renderPose);
      this.particles.update(rawDt, GRAVITY * 0.08);
    }

    const lookAhead = this.phase === 'playing' ? Math.max(-2, Math.min(5.5, this.state.vx * 0.25)) : 0;
    const targetCamX = this.renderPose.x + lookAhead;
    const targetCamY = this.renderPose.y + 1.15;
    this.camX += (targetCamX - this.camX) * Math.min(1, rawDt * 7.5);
    this.camY += (targetCamY - this.camY) * Math.min(1, rawDt * 5.2);

    this.trauma = Math.max(0, this.trauma - rawDt * 1.9);
    const shakeMag = this.save.settings.screenShake ? this.trauma * this.trauma * 16 : 0;
    const shakeX = (Math.random() * 2 - 1) * shakeMag;
    const shakeY = (Math.random() * 2 - 1) * shakeMag;

    if (this.phase !== 'garage') {
      this.renderer.render(
        biome,
        this.terrain,
        this.spec,
        this.renderPose,
        this.particles,
        this.camX,
        this.camY,
        shakeX,
        shakeY,
        this.state.abilityActive,
        this.timeSec,
        this.phase === 'title',
        this.save.settings.weatherVisuals ? this.weather : null,
        rawDt,
        theme,
      );
    }

    if (this.phase === 'playing' && nowMs - this.lastHudEmitMs >= HUD_EMIT_INTERVAL_MS) {
      this.emitHud(false);
    }
  }

  private handleStepEvents(nowMs: number, gravityScale: number): void {
    const ev = this.events;

    if (ev.abilityTriggered) {
      this.audio.playAbility();
      this.trauma = Math.min(1, this.trauma + 0.25);
      this.particles.burst(this.state.x, this.state.y, 16, 7.5, this.spec.paintColor ?? this.spec.accentColor, 0.12, 0.08, 'glow');
      this.particles.burst(this.state.x - Math.cos(this.state.angle) * 1.1, this.state.y - Math.sin(this.state.angle) * 1.1, 8, 5, '#a3e635', 0.09, -0.05, 'spark');
    }

    if (ev.phoenixTriggered) {
      this.audio.playStunt();
      this.trauma = 0.6;
      this.stunts.emit('Phoenix Recovery', 0, nowMs);
      this.particles.burst(this.state.x, this.state.y, 26, 9.5, '#fb923c', 0.15, 0.15, 'glow');
    }

    if (ev.landedStrength > 0) {
      const dustColor = this.getActiveTheme().dustTint ?? this.terrain.biome.ambientParticle;
      this.audio.playImpact(ev.landedStrength * 0.6);
      this.trauma = Math.min(1, this.trauma + Math.min(0.42, ev.landedStrength * 0.025));
      for (const w of this.state.wheels) {
        if (w.grounded) {
          this.particles.burst(w.contactX, w.contactY + 0.06, 6, 3.8, dustColor, 0.15, -0.06, 'dust');
          if (ev.landedStrength > 5) {
            this.particles.burst(w.contactX, w.contactY + 0.04, 4, 5.2, '#22d3ee', 0.07, gravityScale * 0.6, 'spark');
          }
        }
      }
    }

    if (ev.impactStrength > 3.5) {
      this.audio.playImpact(ev.impactStrength);
      this.trauma = Math.min(1, this.trauma + Math.min(0.55, ev.impactStrength * 0.032));
      this.particles.burst(ev.impactX, ev.impactY, 12, 7.2, '#fde047', 0.09, 0.85, 'spark');
      this.particles.burst(ev.impactX, ev.impactY, 4, 3.2, 'rgba(148, 163, 184, 0.5)', 0.14, -0.08, 'smoke');
      if (ev.impactStrength > 9) {
        this.hitstopTimer = 0.038;
      }
    }

    if (ev.obstacleHit) {
      this.stunts.counters.obstaclesSmashed++;
      this.runObstacleBonus += 15;
      this.runCredits = this.runCoins + this.runStuntCredits + this.runObstacleBonus;
      this.particles.burst(
        ev.obstacleHit.x,
        ev.obstacleHit.y,
        14,
        7.5,
        ev.obstacleHit.kind === 'crate' ? '#f59e0b' : ev.obstacleHit.kind === 'ice_block' ? '#bae6fd' : '#94a3b8',
        0.13,
        0.9,
        'spark',
      );
      this.particles.burst(ev.obstacleHit.x, ev.obstacleHit.y, 6, 3.2, this.terrain.biome.ambientParticle, 0.16, -0.04, 'dust');
    }

    // Continuous speed-coupled tire dust plumes & skid sparks
    const absVx = Math.abs(this.state.vx);
    if (this.state.groundedCount > 0 && absVx > 2.2 && Math.random() < Math.min(0.65, 0.14 + absVx * 0.028)) {
      const dustRate = ev.skidIntensity > 0.2 ? 0.9 : 0.45;
      for (const w of this.state.wheels) {
        if (w.grounded && (w.role === 'rear' || Math.abs(w.slipRatio) > 0.22) && Math.random() < dustRate) {
          this.particles.spawn(
            w.contactX - Math.sign(this.state.vx || 1) * 0.2,
            w.contactY + 0.07,
            -this.state.vx * 0.22 + (Math.random() - 0.5) * 1.4,
            0.6 + Math.random() * 1.4,
            0.38 + Math.random() * 0.25,
            0.12 + Math.min(0.14, absVx * 0.008),
            this.getActiveTheme().dustTint ?? this.terrain.biome.ambientParticle,
            -0.06,
            'dust',
            1.6,
          );
          if (Math.abs(w.slipRatio) > 0.38 && Math.random() < 0.45) {
            this.particles.spawn(
              w.contactX,
              w.contactY + 0.04,
              -this.state.vx * 0.35 + (Math.random() - 0.5) * 2.4,
              1.6 + Math.random() * 2.6,
              0.24,
              0.08,
              this.state.brakeActive ? '#fb7185' : this.terrain.biome.terrainAccent,
              0.85,
              'spark',
              0,
            );
          }
        }
      }
    }

    // Continuous glowing boost / thruster exhaust trail while special ability is active
    if (this.state.abilityActive && Math.random() < 0.85) {
      const cosA = Math.cos(this.state.angle);
      const sinA = Math.sin(this.state.angle);
      const tailX = this.state.x - cosA * (this.spec.width * 0.52);
      const tailY = this.state.y - sinA * (this.spec.width * 0.52) + 0.16;
      const trailColor =
        this.spec.bodyStyle === 'rocket'
          ? '#fb7185'
          : this.spec.bodyStyle === 'phoenix'
            ? '#fb923c'
            : this.spec.bodyStyle === 'aero_coupe'
              ? '#c4b5fd'
              : '#a3e635';
      this.particles.spawn(
        tailX,
        tailY + (Math.random() - 0.5) * 0.18,
        -cosA * (6 + Math.random() * 4) + this.state.vx * 0.2,
        -sinA * (6 + Math.random() * 4) + (Math.random() - 0.5) * 1.4,
        0.24 + Math.random() * 0.14,
        0.13 + Math.random() * 0.08,
        trailColor,
        -0.08,
        'glow',
        1.1,
      );
    }

    const stunt = this.stunts.update(this.state, FIXED_DT, nowMs);
    if (stunt) {
      this.audio.playStunt();
      this.runStuntCredits += stunt.bonusCredits;
      this.runCredits = this.runCoins + this.runStuntCredits + this.runObstacleBonus;
    }
  }

  private updateCollectiblesAndDebris(dt: number, gravityScale: number): void {
    const chunks = this.terrain.getChunksInRange(this.state.x - 14, this.state.x + 14);
    const pickupRadiusSq = 1.9 * 1.9;

    for (let c = 0; c < chunks.length; c++) {
      const chunk = chunks[c];
      for (let i = 0; i < chunk.collectibles.length; i++) {
        const col = chunk.collectibles[i];
        if (col.collected) continue;
        const dx = col.x - this.state.x;
        const dy = col.y - this.state.y;
        if (dx * dx + dy * dy <= pickupRadiusSq) {
          col.collected = true;
          if (col.kind === 'fuel') {
            this.state.fuel = this.spec.fuelCapacity;
            this.audio.playFuel();
            this.particles.burst(col.x, col.y, 12, 4.8, '#a3e635', 0.11, 0.08, 'glow');
          } else if (col.kind === 'repair') {
            this.state.hp = Math.min(this.spec.maxHp, this.state.hp + col.value);
            this.audio.playFuel();
            this.particles.burst(col.x, col.y, 12, 4.8, '#22d3ee', 0.11, 0.08, 'glow');
          } else {
            this.runCoins += col.value;
            this.runCredits = this.runCoins + this.runStuntCredits + this.runObstacleBonus;
            this.audio.playCoin();
            this.particles.burst(col.x, col.y, 8, 4.4, '#facc15', 0.09, 0.18, 'glow');
          }
        }
      }

      for (let i = 0; i < chunk.obstacles.length; i++) {
        const obs = chunk.obstacles[i];
        if (!obs.broken) continue;
        obs.vy -= GRAVITY * gravityScale * dt;
        obs.x += obs.vx * dt;
        obs.y += obs.vy * dt;
        obs.angle += obs.omega * dt;
      }
    }
  }

  private finishRun(reason: GameOverReason, victory: boolean): void {
    // Hard anti-duplication guard: a run can only settle rewards ONCE.
    if (this.runRecorded) return;
    this.runRecorded = true;
    this.modeVictory = victory;
    this.gameOverReason = reason;
    this.phase = 'gameover';

    if (victory) this.audio.playVictory();
    else this.audio.playGameOver();
    this.audio.updateEngine(0, 0, false, 'ice', false, 0);
    this.input.clearAll();

    const dist = Math.floor(this.state.maxDistance);
    const bestKey = getBestKey(this.save.selectedBiomeId, this.save.selectedVehicleId);
    const prevBest = this.save.bestDistance[bestKey] ?? 0;
    this.isNewBest = dist > prevBest;
    if (this.isNewBest) {
      this.save.bestDistance = { ...this.save.bestDistance, [bestKey]: dist };
    }

    // Track Time Trial personal best time
    if (victory && this.save.selectedModeId === 'time_trial') {
      const tKey = getBestTimeKey('time_trial', this.save.selectedBiomeId);
      const prevT = this.save.bestTimeSec[tKey];
      if (prevT === undefined || this.runElapsedSec < prevT) {
        this.save.bestTimeSec = { ...this.save.bestTimeSec, [tKey]: Math.round(this.runElapsedSec * 100) / 100 };
        this.isNewBest = true;
      }
    }

    // Calculate itemized rewards + one-time mode completion bonuses (deduplicated via claimedRewardIds)
    const distanceBonus = Math.floor(dist * 1.5);
    const airtimeBonus = Math.floor(this.stunts.counters.totalAirTime * 18);
    const flipStuntBonus = this.runStuntCredits;
    let modeBonus = 0;

    if (victory) {
      const mode = this.save.selectedModeId;
      if (mode === 'career') {
        const stage = this.getActiveCareerStage();
        const key = `career:${stage.index}`;
        if (!this.save.claimedRewardIds[key]) {
          modeBonus += stage.reward;
          this.save.claimedRewardIds = { ...this.save.claimedRewardIds, [key]: true };
          this.save.careerStage = Math.max(this.save.careerStage, stage.index);
        } else {
          modeBonus += Math.round(stage.reward * 0.25);
        }
      } else if (mode === 'distance') {
        const key = `dist:${this.save.selectedBiomeId}`;
        if (!this.save.claimedRewardIds[key]) {
          modeBonus += 750;
          this.save.claimedRewardIds = { ...this.save.claimedRewardIds, [key]: true };
          this.save.completedChallenges = { ...this.save.completedChallenges, [key]: true };
        } else {
          modeBonus += 180;
        }
      } else if (mode === 'time_trial') {
        const key = `tt:${this.save.selectedBiomeId}`;
        if (!this.save.claimedRewardIds[key]) {
          modeBonus += this.runElapsedSec <= 22 ? 950 : 600;
          this.save.claimedRewardIds = { ...this.save.claimedRewardIds, [key]: true };
          this.save.completedChallenges = { ...this.save.completedChallenges, [key]: true };
        } else {
          modeBonus += 200;
        }
      } else if (mode === 'stunt') {
        const key = `stunt:${this.save.selectedBiomeId}`;
        if (!this.save.claimedRewardIds[key]) {
          modeBonus += 800;
          this.save.claimedRewardIds = { ...this.save.claimedRewardIds, [key]: true };
          this.save.completedChallenges = { ...this.save.completedChallenges, [key]: true };
        } else {
          modeBonus += 200;
        }
      } else if (mode === 'vehicle_mission') {
        const vm = VEHICLE_MASTERY_MISSIONS[this.save.selectedVehicleId];
        if (vm) {
          const key = `mastery:${vm.vehicleId}`;
          if (!this.save.claimedRewardIds[key]) {
            modeBonus += vm.reward;
            this.save.claimedRewardIds = { ...this.save.claimedRewardIds, [key]: true };
            this.save.completedChallenges = { ...this.save.completedChallenges, [key]: true };
          } else {
            modeBonus += Math.round(vm.reward * 0.25);
          }
        }
      }
    }

    const totalEarned = this.runCoins + this.runObstacleBonus + distanceBonus + airtimeBonus + flipStuntBonus + modeBonus;
    this.rewardBreakdown = {
      coins: this.runCoins + this.runObstacleBonus,
      distanceBonus,
      airtimeBonus,
      flipStuntBonus,
      modeBonus,
      total: totalEarned,
    };
    this.runCredits = totalEarned;
    this.save.credits += totalEarned;

    this.save.lifetimeStats = {
      runs: this.save.lifetimeStats.runs + 1,
      totalDistance: this.save.lifetimeStats.totalDistance + dist,
      totalFlips: this.save.lifetimeStats.totalFlips + this.stunts.counters.flipsThisRun,
      totalCreditsEarned: this.save.lifetimeStats.totalCreditsEarned + totalEarned,
      totalObstaclesSmashed:
        this.save.lifetimeStats.totalObstaclesSmashed + this.stunts.counters.obstaclesSmashed,
      totalAirTime: Math.round((this.save.lifetimeStats.totalAirTime + this.stunts.counters.totalAirTime) * 10) / 10,
    };

    // Progress active missions
    const mp = { ...this.save.missionProgress };
    for (const id of this.save.activeMissionIds) {
      const m = getMissionById(id);
      if (!m || this.save.missionClaimed[id]) continue;
      if (m.kind === 'distance') mp[id] = Math.max(mp[id] ?? 0, dist);
      else if (m.kind === 'flips') mp[id] = (mp[id] ?? 0) + this.stunts.counters.flipsThisRun;
      else if (m.kind === 'credits') mp[id] = (mp[id] ?? 0) + totalEarned;
      else if (m.kind === 'airtime') mp[id] = Math.round(((mp[id] ?? 0) + this.stunts.counters.totalAirTime) * 10) / 10;
      else if (m.kind === 'obstacles') mp[id] = (mp[id] ?? 0) + this.stunts.counters.obstaclesSmashed;
      else if (m.kind === 'wheelie') mp[id] = Math.round(((mp[id] ?? 0) + this.stunts.counters.totalWheelieTime) * 10) / 10;
    }
    this.save.missionProgress = mp;

    // Progress offline daily challenges
    const today = getLocalDateKey();
    if (this.save.dailyDate !== today) {
      this.save.dailyDate = today;
      this.save.dailyProgress = {};
      this.save.dailyClaimed = {};
    }
    const dp = { ...this.save.dailyProgress };
    for (const dm of getDailyChallengesForDate(today)) {
      if (this.save.dailyClaimed[dm.id]) continue;
      if (dm.kind === 'distance') dp[dm.id] = Math.max(dp[dm.id] ?? 0, dist);
      else if (dm.kind === 'flips') dp[dm.id] = (dp[dm.id] ?? 0) + this.stunts.counters.flipsThisRun;
      else if (dm.kind === 'credits') dp[dm.id] = (dp[dm.id] ?? 0) + totalEarned;
      else if (dm.kind === 'airtime') dp[dm.id] = Math.round(((dp[dm.id] ?? 0) + this.stunts.counters.totalAirTime) * 10) / 10;
      else if (dm.kind === 'obstacles') dp[dm.id] = (dp[dm.id] ?? 0) + this.stunts.counters.obstaclesSmashed;
    }
    this.save.dailyProgress = dp;

    persistSave(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.syncBodyState();
    this.emitHud(true);
  }

  private emitHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmitMs < HUD_EMIT_INTERVAL_MS) return;
    this.lastHudEmitMs = now;

    const bestKey = getBestKey(this.save.selectedBiomeId, this.save.selectedVehicleId);
    const timeKey = getBestTimeKey('time_trial', this.save.selectedBiomeId);
    const fuelRatio = this.state.fuel / Math.max(1, this.spec.fuelCapacity);
    const hpRatio = this.state.hp / Math.max(1, this.spec.maxHp);
    const rpmRatio =
      (this.state.engineRpm - this.spec.idleRpm) /
      Math.max(1, this.spec.redlineRpm - this.spec.idleRpm);

    const rearW = this.state.wheels[0];
    const frontW = this.state.wheels[this.state.wheels.length - 1];
    const rearSpec = this.spec.wheels[0];
    const frontSpec = this.spec.wheels[this.spec.wheels.length - 1];
    const obj = this.evaluateModeObjective();
    const modeName = GAME_MODES.find((m) => m.id === this.save.selectedModeId)?.name ?? 'Endless Expedition';

    this.callbacks.onHudUpdate({
      phase: this.phase,
      modeId: this.save.selectedModeId,
      modeLabel: obj.label || modeName,
      modeObjectiveText: obj.objectiveText,
      modeProgressRatio: obj.progress,
      elapsedSec: this.runElapsedSec,
      timeRemainingSec: obj.timeRemaining,
      bestTimeSec: this.save.bestTimeSec[timeKey] ?? null,
      distance: Math.floor(this.state.maxDistance),
      bestDistance: Math.floor(this.save.bestDistance[bestKey] ?? 0),
      speedKmh: Math.round(Math.hypot(this.state.vx, this.state.vy) * 3.6),
      fuelRatio: Math.max(0, Math.min(1, fuelRatio)),
      hpRatio: Math.max(0, Math.min(1, hpRatio)),
      rpmRatio: Math.max(0, Math.min(1, rpmRatio)),
      runCredits: this.runCredits,
      totalCredits: this.save.credits,
      flips: this.stunts.counters.flipsThisRun,
      airTimeSec: Math.round(this.stunts.counters.totalAirTime * 10) / 10,
      abilityCharge: this.state.abilityCharge,
      abilityActive: this.state.abilityActive,
      abilityCooldown: this.state.abilityCooldown,
      abilityName: this.spec.ability.name,
      comboMultiplier: this.stunts.counters.comboMultiplier,
      recentStunt: this.stunts.counters.recentStunt,
      lowFuelWarning: fuelRatio <= 0.25 && this.phase === 'playing',
      criticalDamageWarning: hpRatio <= 0.3 && this.phase === 'playing',
      invertedWarning: this.state.isInverted && this.phase === 'playing',
      gameOverReason: this.gameOverReason,
      modeVictory: this.modeVictory,
      isNewBest: this.isNewBest,
      vehicleId: this.save.selectedVehicleId,
      biomeId: this.save.selectedBiomeId,
      muted: this.save.settings.muted,
      frontCompressionRatio: frontW ? frontW.compression / frontSpec.maxTravel : 0,
      rearCompressionRatio: rearW ? rearW.compression / rearSpec.maxTravel : 0,
      groundedWheels: this.state.groundedCount,
      totalWheels: this.state.wheels.length,
      weatherId: this.weather.active,
      weatherIntensity: this.weather.intensity,
      windSpeed: this.weather.windSpeed,
      rewardBreakdown: this.rewardBreakdown,
    });
  }
}
