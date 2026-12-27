import { useEffect, useRef, useState } from 'react';
import { Pause, Rocket, Volume2, VolumeX, Zap } from 'lucide-react';
import { HOLO_HEROES } from '../data/holoHeroes';
import type {
  DialogueMessage,
  GameOverlayState,
  HeroId,
  HudSnapshot,
} from '../data/storyData';
import { audioFx } from '../game/audioFx';
import { ChristmasCityEngine } from '../game/ChristmasCityEngine';
import { MetricLabEngine } from '../game/MetricLabEngine';
import { HoloPauseOverlay } from './HoloPauseOverlay';

interface PlayableEngine {
  setPaused(paused: boolean): void;
  reset(hero: HeroId): void;
  dispose(): void;
}

interface GameScreenProps {
  hero: HeroId;
  level: 1 | 2;
  onNextLevel: () => void;
  onSwitchHero: () => void;
}

function getInitialHud(level: 1 | 2): HudSnapshot {
  return {
    level,
    hp: 100,
    maxHp: 100,
    energy: 0,
    specialReady: false,
    stamina: 100,
    sprinting: false,
    dashing: false,
    dashCooldownRatio: 1,
    flightFuel: 100,
    reserveFlightBattery: 100,
    weakenedTimer: 0,
    flying: false,
    descending: false,
    presentsCollected: 0,
    totalPresents: level === 2 ? 8 : 0,
    kills: 0,
    targetKills: level === 2 ? 6 : 8,
    bossSpawned: false,
    bossDefeated: false,
    bossHp: level === 2 ? 300 : 0,
    bossMaxHp: level === 2 ? 300 : 1,
    bossAttackLabel: '',
    nearPresent: false,
    objective:
      level === 1
        ? 'Clear Metric Lab: Defeat 8 Sock Monsters'
        : 'Defeat 6 Sock Monsters & the Washing Machine Boss.',
  };
}

export function GameScreen({ hero, level, onNextLevel, onSwitchHero }: GameScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<PlayableEngine | null>(null);
  const dialogueTimerRef = useRef<number>(0);

  const heroData = HOLO_HEROES[hero];
  const isThoran = hero === 'thoran';
  const isAmber = heroData.theme === 'amber';

  const [hud, setHud] = useState<HudSnapshot>(() => getInitialHud(level));
  const [overlay, setOverlay] = useState<GameOverlayState>('none');
  const [muted, setMuted] = useState(audioFx.muted);
  const [hintsVisible, setHintsVisible] = useState(true);
  const [dialogue, setDialogue] = useState<DialogueMessage | null>(null);
  const [damageFlashKey, setDamageFlashKey] = useState(0);
  const [hitMarker, setHitMarker] = useState<{ key: number; isKill: boolean } | null>(null);
  const hitMarkerTimerRef = useRef<number>(0);
  const [contextLost, setContextLost] = useState(false);
  const [avatarSrc, setAvatarSrc] = useState(heroData.avatarImg);

  useEffect(() => {
    setAvatarSrc(HOLO_HEROES[hero].avatarImg);
  }, [hero]);

  const showDialogue = (speaker: string, text: string) => {
    setDialogue({ speaker, text, id: Date.now() });
    window.clearTimeout(dialogueTimerRef.current);
    dialogueTimerRef.current = window.setTimeout(() => {
      setDialogue(null);
    }, 4000);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 't' && !e.repeat) {
        setHintsVisible((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setOverlay('none');
    setContextLost(false);
    setDialogue(null);
    setHud(getInitialHud(level));

    let engine: PlayableEngine | null = null;
    const callbacks = {
      onHudUpdate: (snapshot: HudSnapshot) => setHud(snapshot),
      onDialogue: showDialogue,
      onDamage: () => setDamageFlashKey((k) => k + 1),
      onHitConfirm: (isKill: boolean) => {
        setHitMarker({ key: Date.now() + Math.random(), isKill });
        window.clearTimeout(hitMarkerTimerRef.current);
        hitMarkerTimerRef.current = window.setTimeout(() => {
          setHitMarker(null);
        }, isKill ? 240 : 150);
      },
      onVictory: () => setOverlay('victory'),
      onDefeat: () => setOverlay('defeat'),
      onPauseRequest: () => {
        engineRef.current?.setPaused(true);
        setOverlay('paused');
      },
      onContextLost: (lost: boolean) => setContextLost(lost),
    };

    try {
      engine =
        level === 1
          ? new MetricLabEngine(canvas, hero, callbacks)
          : new ChristmasCityEngine(canvas, hero, callbacks);
      engineRef.current = engine;
    } catch {
      setContextLost(true);
    }

    return () => {
      window.clearTimeout(dialogueTimerRef.current);
      window.clearTimeout(hitMarkerTimerRef.current);
      engine?.dispose();
      engineRef.current = null;
    };
  }, [hero, level]);

  const handlePause = () => {
    if (overlay !== 'none') return;
    engineRef.current?.setPaused(true);
    setOverlay('paused');
  };

  const handleResume = () => {
    setOverlay('none');
    engineRef.current?.setPaused(false);
  };

  const handleRestart = () => {
    setOverlay('none');
    setContextLost(false);
    engineRef.current?.reset(hero);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    audioFx.setMuted(next);
  };

  const stateLabel = hud.dashing
    ? 'DASHING'
    : hud.flying
      ? isThoran
        ? 'MJOLNIR FLIGHT'
        : 'THRUSTER FLIGHT'
      : hud.descending
        ? 'GLIDING'
        : hud.sprinting
          ? 'SPRINTING'
          : 'GROUND';

  const panelBg = isAmber ? 'rgba(24, 14, 10, 0.88)' : 'rgba(4, 16, 30, 0.88)';
  const borderDim = isAmber ? 'rgba(251, 191, 36, 0.42)' : 'rgba(77, 238, 234, 0.38)';
  const keyBg = isAmber ? 'rgba(251, 191, 36, 0.92)' : 'rgba(125, 249, 255, 0.88)';

  return (
    <div
      id="screen-game"
      className={`relative w-full min-h-screen overflow-hidden select-none bg-[#030914] font-rajdhani text-[#e2f5ff] ${
        isAmber ? 'holo-theme-amber' : 'holo-theme-cyan'
      }`}
    >
      <canvas ref={canvasRef} id="game-canvas" className="fixed inset-0 w-full h-full block" />

      {/* Subtle corner & bottom scrims for crisp holographic legibility */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 w-[320px] h-[220px] z-[5]"
        style={{
          background:
            'radial-gradient(ellipse at 0% 0%, rgba(4, 12, 24, 0.72) 0%, rgba(4, 12, 24, 0.28) 65%, transparent 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 right-0 w-[360px] h-[200px] z-[5]"
        style={{
          background:
            'radial-gradient(ellipse at 100% 0%, rgba(4, 12, 24, 0.72) 0%, rgba(4, 12, 24, 0.28) 65%, transparent 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 bottom-0 h-[62px] z-[5] transition-opacity duration-200 ${
          hintsVisible ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'linear-gradient(to top, rgba(3, 9, 20, 0.82) 25%, rgba(3, 9, 20, 0.35) 75%, transparent 100%)',
        }}
      />

      {/* Subtle damage flash overlay */}
      {damageFlashKey > 0 && (
        <div
          key={damageFlashKey}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 bg-accent/40 animate-damage-flash"
        />
      )}

      {/* WebGL fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#030914]/92 p-6 text-center">
          <div
            className="holo-clip-panel border-[1.5px] p-8 max-w-md w-full"
            style={{ background: panelBg, borderColor: borderDim }}
          >
            <h2 className="font-orbitron text-lg font-bold tracking-[0.12em] text-[#f0fbff] mb-2">
              3D VIEWPORT PAUSED
            </h2>
            <p className="text-[15px] text-[#cbe6f8]/80 mb-5">
              Graphics context was interrupted. Restart the level or switch heroes to continue.
            </p>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={handleRestart}
                className="px-5 py-2 holo-clip-slant-sm font-orbitron text-[11px] font-bold tracking-[0.12em] text-[#030914]"
                style={{ background: heroData.accentBrightCss }}
              >
                RESTART LEVEL {level}
              </button>
              <button
                type="button"
                onClick={onSwitchHero}
                className="px-5 py-2 holo-clip-slant-sm border font-orbitron text-[11px] font-bold tracking-[0.12em] text-[#e2f5ff]"
                style={{ borderColor: borderDim, background: 'rgba(8,28,48,0.8)' }}
              >
                SWITCH HERO
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Crosshair + instant hit-marker confirmation */}
      {overlay === 'none' && (
        <div
          id="crosshair"
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 flex items-center justify-center z-10"
        >
          <div className="relative flex items-center justify-center w-9 h-9">
            <div
              className="w-2.5 h-2.5 rounded-full border-2 opacity-90 transition-transform duration-75"
              style={{
                borderColor: hitMarker
                  ? hitMarker.isKill
                    ? '#fb7185'
                    : '#ffffff'
                  : heroData.accentBrightCss,
                boxShadow: `0 0 10px ${hitMarker?.isKill ? 'rgba(244,63,94,0.85)' : heroData.glowRgba}`,
                transform: hitMarker ? (hitMarker.isKill ? 'scale(1.35)' : 'scale(1.18)') : 'scale(1)',
              }}
            />
            {hitMarker && (
              <svg
                key={hitMarker.key}
                viewBox="0 0 36 36"
                className="absolute inset-0 w-9 h-9"
                style={{
                  filter: `drop-shadow(0 0 6px ${hitMarker.isKill ? '#fb7185' : '#ffffff'})`,
                }}
              >
                <g
                  stroke={hitMarker.isKill ? '#fb7185' : '#ffffff'}
                  strokeWidth={hitMarker.isKill ? 3 : 2.2}
                  strokeLinecap="round"
                >
                  <line x1="6" y1="6" x2="12.5" y2="12.5" />
                  <line x1="30" y1="6" x2="23.5" y2="12.5" />
                  <line x1="6" y1="30" x2="12.5" y2="23.5" />
                  <line x1="30" y1="30" x2="23.5" y2="23.5" />
                </g>
              </svg>
            )}
          </div>
        </div>
      )}

      {/* Holographic HUD Layer */}
      <header
        id="game-hud"
        className="relative z-20 pointer-events-none flex flex-wrap items-start justify-between gap-4 px-4 sm:px-5 pt-4"
      >
        {/* TOP-LEFT: HOLOGRAPHIC STATS PANEL */}
        <section className="relative w-full max-w-[296px] pointer-events-auto" aria-label="Hero Stats">
          <div
            aria-hidden="true"
            className="absolute -left-2 top-2 bottom-2 w-3.5 border-l-2 border-t-2 border-b-2 pointer-events-none z-[4]"
            style={{
              borderColor: heroData.accentCss,
              filter: `drop-shadow(0 0 8px ${heroData.glowRgba})`,
            }}
          />
          <article
            className="relative px-4 pt-3 pb-3.5 holo-clip-stats border-[1.5px] overflow-hidden"
            style={{
              background: panelBg,
              borderColor: borderDim,
              boxShadow: `0 0 26px rgba(4, 24, 44, 0.7), inset 0 0 20px ${isAmber ? 'rgba(251,191,36,0.08)' : 'rgba(77,238,234,0.08)'}`,
            }}
          >
            <div aria-hidden="true" className="absolute inset-0 holo-scanlines pointer-events-none" />
            <svg
              aria-hidden="true"
              className="absolute -right-3.5 -top-2.5 w-[120px] h-[150px] opacity-22 pointer-events-none"
              viewBox="0 0 120 150"
              fill="none"
            >
              <g stroke={heroData.accentCss} strokeWidth="1">
                <polygon points="60,10 85,24 85,52 60,66 35,52 35,24" />
                <polygon points="95,38 120,52 120,80 95,94 70,80 70,52" />
                <polygon points="60,66 85,80 85,108 60,122 35,108 35,80" />
              </g>
            </svg>

            <div
              className="relative flex items-center justify-between pb-2 mb-2.5 border-b"
              style={{ borderColor: borderDim }}
            >
              <div
                className="flex items-center gap-2 font-orbitron text-[13.5px] font-extrabold tracking-[0.12em] text-[#f0fbff]"
                style={{ textShadow: `0 0 12px ${heroData.glowRgba}` }}
              >
                <div
                  className="w-[34px] h-[34px] rounded-full border-[1.5px] bg-[#08182a] overflow-hidden shrink-0"
                  style={{
                    borderColor: heroData.accentBrightCss,
                    boxShadow: `0 0 12px ${heroData.glowRgba}`,
                  }}
                >
                  <img
                    src={avatarSrc}
                    alt={heroData.name}
                    onError={() => {
                      if (avatarSrc !== heroData.avatarFallbackImg) {
                        setAvatarSrc(heroData.avatarFallbackImg);
                      }
                    }}
                    className="w-full h-full object-cover object-top scale-[2.6] origin-top block"
                  />
                </div>
                {isThoran ? (
                  <Zap className="w-3.5 h-3.5 shrink-0" style={{ color: heroData.accentBrightCss }} aria-hidden="true" />
                ) : (
                  <Rocket className="w-3.5 h-3.5 shrink-0" style={{ color: heroData.accentBrightCss }} aria-hidden="true" />
                )}
                <span>{heroData.name}</span>
              </div>
              <span
                className="font-orbitron text-[9px] font-bold tracking-[0.14em] px-2 py-0.5 border holo-clip-slant-sm whitespace-nowrap"
                style={{
                  color: heroData.accentBrightCss,
                  borderColor: borderDim,
                  background: isAmber ? 'rgba(54,24,10,0.75)' : 'rgba(8,36,62,0.75)',
                }}
              >
                {stateLabel}
              </span>
            </div>

            {/* Health */}
            <div className="relative mb-2">
              <div className="flex items-baseline justify-between mb-1">
                <span className="font-orbitron text-[9.5px] font-semibold tracking-[0.12em] text-[#bae6fd]/80 uppercase">
                  Health
                </span>
                <span className="font-orbitron text-[10.5px] font-bold tabular-nums tracking-[0.06em] text-[#e2f5ff]">
                  {Math.max(0, Math.round(hud.hp))} / {hud.maxHp}
                </span>
              </div>
              <div className="relative h-[7px] w-full bg-[#0a1c30]/90 border border-[#7dd3fc]/20 holo-clip-bar overflow-hidden">
                <div
                  className="h-full origin-left transition-transform duration-150"
                  style={{
                    transform: `scaleX(${Math.max(0, hud.hp / hud.maxHp)})`,
                    background: 'linear-gradient(90deg, #e11d48 0%, #fb7185 100%)',
                    boxShadow: '0 0 10px rgba(244, 63, 94, 0.65)',
                  }}
                />
              </div>
            </div>

            {/* Special Charge */}
            <div className="relative mb-2">
              <div className="flex items-baseline justify-between mb-1">
                <span className="font-orbitron text-[9.5px] font-semibold tracking-[0.12em] text-[#bae6fd]/80 uppercase">
                  {hud.specialReady ? 'Special [Q] Ready' : 'Special Charge'}
                </span>
                <span
                  className={`font-orbitron text-[10.5px] font-bold tabular-nums tracking-[0.06em] ${
                    hud.specialReady ? 'text-[#fde047]' : 'text-[#e2f5ff]'
                  }`}
                >
                  {hud.specialReady ? '100%' : `${Math.round(hud.energy)}%`}
                </span>
              </div>
              <div className="relative h-[7px] w-full bg-[#0a1c30]/90 border border-[#7dd3fc]/20 holo-clip-bar overflow-hidden">
                <div
                  className="h-full origin-left transition-transform duration-150"
                  style={{
                    transform: `scaleX(${Math.max(0, hud.energy / 100)})`,
                    background: hud.specialReady
                      ? 'linear-gradient(90deg, #f59e0b 0%, #fde047 100%)'
                      : 'linear-gradient(90deg, #38bdf8 0%, #818cf8 100%)',
                    boxShadow: hud.specialReady
                      ? '0 0 12px rgba(251, 191, 36, 0.7)'
                      : '0 0 8px rgba(56, 189, 248, 0.55)',
                  }}
                />
              </div>
            </div>

            {/* Dual Flight / Stamina */}
            <div className="relative grid grid-cols-2 gap-2.5 mb-2">
              <div>
                <div className="flex items-baseline justify-between mb-1">
                  <span className="font-orbitron text-[9px] font-semibold tracking-[0.1em] text-[#bae6fd]/80 uppercase">
                    {isThoran ? 'Flight' : 'Thruster'}
                  </span>
                  <span className="font-orbitron text-[10px] font-bold tabular-nums text-[#7dd3fc]">
                    {Math.round(hud.flightFuel)}%
                  </span>
                </div>
                <div className="relative h-[7px] w-full bg-[#0a1c30]/90 border border-[#7dd3fc]/20 holo-clip-bar overflow-hidden">
                  <div
                    className="h-full origin-left transition-transform duration-150"
                    style={{
                      transform: `scaleX(${Math.max(0, hud.flightFuel / 100)})`,
                      background: 'linear-gradient(90deg, #0ea5e9 0%, #38bdf8 100%)',
                      boxShadow: '0 0 8px rgba(56, 189, 248, 0.55)',
                    }}
                  />
                </div>
              </div>
              <div>
                <div className="flex items-baseline justify-between mb-1">
                  <span className="font-orbitron text-[9px] font-semibold tracking-[0.1em] text-[#bae6fd]/80 uppercase">
                    Stamina
                  </span>
                  <span className="font-orbitron text-[10px] font-bold tabular-nums text-[#6ee7b7]">
                    {Math.round(hud.stamina)}%
                  </span>
                </div>
                <div className="relative h-[7px] w-full bg-[#0a1c30]/90 border border-[#7dd3fc]/20 holo-clip-bar overflow-hidden">
                  <div
                    className="h-full origin-left transition-transform duration-150"
                    style={{
                      transform: `scaleX(${Math.max(0, hud.stamina / 100)})`,
                      background: 'linear-gradient(90deg, #10b981 0%, #34d399 100%)',
                      boxShadow: '0 0 8px rgba(52, 211, 153, 0.55)',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Dash + Reserve Battery (Irimbu Man) */}
            <div className={`relative grid ${isThoran ? 'grid-cols-1' : 'grid-cols-2'} gap-2.5`}>
              {!isThoran && (
                <div>
                  <div className="flex items-baseline justify-between mb-1">
                    <span className="font-orbitron text-[9px] font-semibold tracking-[0.08em] text-[#bae6fd]/80 uppercase">
                      {hud.weakenedTimer > 0 ? 'Low Pwr' : 'Reserve'}
                    </span>
                    <span
                      className={`font-orbitron text-[10px] font-bold tabular-nums ${
                        hud.weakenedTimer > 0 ? 'text-[#fb7185]' : 'text-[#fcd34d]'
                      }`}
                    >
                      {hud.weakenedTimer > 0
                        ? `${Math.ceil(hud.weakenedTimer)}s`
                        : `${Math.round(hud.reserveFlightBattery)}%`}
                    </span>
                  </div>
                  <div className="relative h-[7px] w-full bg-[#0a1c30]/90 border border-[#7dd3fc]/20 holo-clip-bar overflow-hidden">
                    <div
                      className="h-full origin-left transition-transform duration-150"
                      style={{
                        transform: `scaleX(${Math.max(
                          0,
                          hud.weakenedTimer > 0
                            ? hud.weakenedTimer / 60
                            : hud.reserveFlightBattery / 100
                        )})`,
                        background:
                          hud.weakenedTimer > 0
                            ? 'linear-gradient(90deg, #e11d48 0%, #fb7185 100%)'
                            : 'linear-gradient(90deg, #f59e0b 0%, #fcd34d 100%)',
                      }}
                    />
                  </div>
                </div>
              )}
              <div>
                <div className="flex items-baseline justify-between mb-1">
                  <span className="font-orbitron text-[9.5px] font-semibold tracking-[0.12em] text-[#bae6fd]/80 uppercase">
                    Dash [C]
                  </span>
                  <span
                    className="font-orbitron text-[10.5px] font-bold tabular-nums tracking-[0.06em]"
                    style={{
                      color: hud.dashCooldownRatio >= 1 ? heroData.accentBrightCss : '#e2f5ff',
                      textShadow: hud.dashCooldownRatio >= 1 ? `0 0 8px ${heroData.glowRgba}` : undefined,
                    }}
                  >
                    {hud.dashCooldownRatio >= 1
                      ? 'READY'
                      : `${Math.round(hud.dashCooldownRatio * 100)}%`}
                  </span>
                </div>
                <div className="relative h-[7px] w-full bg-[#0a1c30]/90 border border-[#7dd3fc]/20 holo-clip-bar overflow-hidden">
                  <div
                    className="h-full origin-left transition-transform duration-100"
                    style={{
                      transform: `scaleX(${Math.max(0, hud.dashCooldownRatio)})`,
                      background: isAmber
                        ? 'linear-gradient(90deg, #f59e0b 0%, #fde68a 100%)'
                        : 'linear-gradient(90deg, #22d3ee 0%, #67e8f9 100%)',
                      boxShadow: `0 0 12px ${heroData.glowRgba}`,
                    }}
                  />
                </div>
              </div>
            </div>

            {!isThoran && hud.weakenedTimer > 0 && (
              <p className="relative mt-2 text-[11px] font-semibold text-[#fda4af] tabular-nums">
                Reserve active — attacks weaker for {Math.ceil(hud.weakenedTimer)}s
              </p>
            )}
          </article>
        </section>

        {/* TOP-CENTER: MATCHING HOLOGRAPHIC BOSS BAR */}
        {hud.bossSpawned && (
          <div id="boss-hud" className="pointer-events-auto flex-1 max-w-md mx-auto">
            <article
              className="relative px-4 py-3 holo-clip-panel border-[1.5px] overflow-hidden"
              style={{
                background: 'rgba(26, 8, 16, 0.9)',
                borderColor: 'rgba(251, 113, 133, 0.55)',
                boxShadow: '0 0 28px rgba(244, 63, 94, 0.35)',
              }}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="font-orbitron text-[12px] font-extrabold tracking-[0.12em] text-[#ffe4e6]">
                  GIANT WASHING MACHINE
                </span>
                <span className="px-2 py-0.5 holo-clip-slant-sm bg-[#be123c] text-white font-orbitron text-[9px] font-bold tracking-[0.12em]">
                  {hud.bossAttackLabel || 'BOSS'}
                </span>
              </div>
              <div className="h-[9px] w-full bg-[#2a0a14] border border-[#fb7185]/35 holo-clip-bar overflow-hidden">
                <div
                  className="h-full origin-left transition-transform duration-150"
                  style={{
                    transform: `scaleX(${Math.max(0, hud.bossHp / hud.bossMaxHp)})`,
                    background: 'linear-gradient(90deg, #e11d48 0%, #fb7185 100%)',
                    boxShadow: '0 0 12px rgba(244, 63, 94, 0.75)',
                  }}
                />
              </div>
              <p className="font-orbitron text-[10px] font-bold tracking-[0.1em] text-[#fecdd3] mt-1 tabular-nums">
                HP: {Math.max(0, Math.round(hud.bossHp))} / {hud.bossMaxHp}
              </p>
            </article>
          </div>
        )}

        {/* TOP-RIGHT: HOLOGRAPHIC OBJECTIVE PANEL */}
        <section
          className="relative w-full max-w-[342px] pointer-events-auto"
          aria-label="Current Objective"
        >
          <div
            aria-hidden="true"
            className="absolute -right-2 top-2 bottom-2 w-3.5 border-r-2 border-t-2 border-b-2 pointer-events-none z-[4]"
            style={{
              borderColor: heroData.accentCss,
              filter: `drop-shadow(0 0 8px ${heroData.glowRgba})`,
            }}
          />
          <article
            className="relative px-4 pt-3 pb-3.5 holo-clip-panel border-[1.5px] overflow-hidden"
            style={{
              background: panelBg,
              borderColor: borderDim,
              boxShadow: `0 0 26px rgba(4, 24, 44, 0.7), inset 0 0 20px ${isAmber ? 'rgba(251,191,36,0.08)' : 'rgba(77,238,234,0.08)'}`,
            }}
          >
            <div aria-hidden="true" className="absolute inset-0 holo-scanlines pointer-events-none" />

            <div
              className="relative flex items-center justify-between pb-1.5 mb-2 border-b"
              style={{ borderColor: borderDim }}
            >
              <div
                className="flex items-center gap-2 font-orbitron text-[10.5px] font-bold tracking-[0.2em]"
                style={{
                  color: heroData.accentBrightCss,
                  textShadow: `0 0 10px ${heroData.glowRgba}`,
                }}
              >
                <span
                  aria-hidden="true"
                  className="w-[7px] h-[7px] rotate-45 inline-block"
                  style={{
                    background: heroData.accentBrightCss,
                    boxShadow: `0 0 8px ${heroData.accentBrightCss}`,
                  }}
                />
                <span>{level === 1 ? 'LEVEL 1 • METRIC LAB' : 'LEVEL 2 • OBJECTIVE'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  id="btn-sound"
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={muted ? 'Unmute sound' : 'Mute sound'}
                  className="w-7 h-6 grid place-items-center bg-[#082038]/80 border holo-clip-slant-sm text-[#cceeff] hover:bg-[#14446c]/90 hover:text-white transition-colors"
                  style={{ borderColor: borderDim }}
                >
                  {muted ? (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
                <button
                  id="btn-pause"
                  type="button"
                  onClick={handlePause}
                  aria-label="Pause game"
                  className="w-7 h-6 grid place-items-center bg-[#082038]/80 border holo-clip-slant-sm text-[#cceeff] hover:bg-[#14446c]/90 hover:text-white transition-colors"
                  style={{ borderColor: borderDim }}
                >
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <p className="relative text-[15px] font-semibold leading-[1.3] text-[#eef9ff] mb-2.5">
              {hud.objective}
            </p>

            {level === 1 ? (
              <div
                className="relative px-3.5 py-2 bg-[#081a2e]/80 border holo-clip-slant-sm flex items-center justify-between"
                style={{ borderColor: isAmber ? 'rgba(251,191,36,0.28)' : 'rgba(77,238,234,0.25)' }}
              >
                <span className="font-orbitron text-[9.5px] font-bold tracking-[0.14em] text-[#a5e1f8]/80">
                  SOCK MONSTERS DEFEATED
                </span>
                <span className="font-orbitron text-[13px] font-extrabold tabular-nums tracking-[0.08em] text-[#4deeea] [text-shadow:0_0_10px_rgba(77,238,234,0.45)]">
                  {Math.min(hud.kills, hud.targetKills)} / {hud.targetKills}
                </span>
              </div>
            ) : (
              <>
                <div className="relative grid grid-cols-2 gap-2.5">
                  <div
                    className="px-3 py-1.5 bg-[#081a2e]/80 border holo-clip-slant-sm flex flex-col items-center gap-0.5"
                    style={{ borderColor: isAmber ? 'rgba(251,191,36,0.28)' : 'rgba(77,238,234,0.25)' }}
                  >
                    <span className="font-orbitron text-[9px] font-bold tracking-[0.16em] text-[#a5e1f8]/75">
                      PRESENTS
                    </span>
                    <span className="font-orbitron text-[13px] font-extrabold tabular-nums tracking-[0.08em] text-[#fb923c] [text-shadow:0_0_10px_rgba(251,146,60,0.4)]">
                      {hud.presentsCollected} / {hud.totalPresents}
                    </span>
                  </div>
                  <div
                    className="px-3 py-1.5 bg-[#081a2e]/80 border holo-clip-slant-sm flex flex-col items-center gap-0.5"
                    style={{ borderColor: isAmber ? 'rgba(251,191,36,0.28)' : 'rgba(77,238,234,0.25)' }}
                  >
                    <span className="font-orbitron text-[9px] font-bold tracking-[0.16em] text-[#a5e1f8]/75">
                      DEFEATED
                    </span>
                    <span className="font-orbitron text-[13px] font-extrabold tabular-nums tracking-[0.08em] text-[#4deeea] [text-shadow:0_0_10px_rgba(77,238,234,0.45)]">
                      {Math.min(hud.kills, hud.targetKills)} / {hud.targetKills}
                    </span>
                  </div>
                </div>

                <div
                  className="relative mt-2 px-3 py-1.5 border holo-clip-slant-sm flex items-center justify-between"
                  style={{
                    background: hud.bossDefeated
                      ? 'rgba(6, 44, 34, 0.78)'
                      : hud.bossSpawned
                        ? 'rgba(68, 12, 26, 0.84)'
                        : 'rgba(8, 26, 46, 0.76)',
                    borderColor: hud.bossDefeated
                      ? 'rgba(52, 211, 153, 0.55)'
                      : hud.bossSpawned
                        ? 'rgba(251, 113, 133, 0.7)'
                        : isAmber
                          ? 'rgba(251,191,36,0.25)'
                          : 'rgba(77,238,234,0.22)',
                  }}
                >
                  <span className="font-orbitron text-[9px] font-bold tracking-[0.14em] text-[#e2f5ff]/90">
                    FINAL BOSS • WASHING MACHINE
                  </span>
                  <span
                    className={`font-orbitron text-[10.5px] font-extrabold tabular-nums tracking-[0.06em] ${
                      hud.bossDefeated
                        ? 'text-[#34d399]'
                        : hud.bossSpawned
                          ? 'text-[#fb7185]'
                          : 'text-[#a5e1f8]/70'
                    }`}
                  >
                    {hud.bossDefeated ? '1 / 1 ✓' : '0 / 1'}
                  </span>
                </div>
              </>
            )}
          </article>
        </section>
      </header>

      {/* Proximity Present Pickup Prompt */}
      {hud.nearPresent && overlay === 'none' && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 holo-clip-slant-sm bg-[#04101e]/92 border border-[#fbbf24]/70 font-orbitron text-[10.5px] font-bold tracking-[0.12em] text-[#fde68a] shadow-[0_0_18px_rgba(251,191,36,0.35)]">
            <span className="px-1.5 py-0.5 rounded-[3px] bg-[#fbbf24] text-[#030914] text-[9px]">
              E
            </span>
            COLLECT PRESENT
          </span>
        </div>
      )}

      {/* Dialogue Toast */}
      {dialogue && overlay === 'none' && (
        <div
          id="dialogue-banner"
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-20 max-w-xl w-full px-4 pointer-events-none"
        >
          <div
            className="holo-clip-slant px-5 py-3 border-[1.5px] text-center shadow-2xl"
            style={{
              background: panelBg,
              borderColor: heroData.accentCss,
              boxShadow: `0 0 22px ${heroData.glowRgba}`,
            }}
          >
            <span
              className="font-orbitron text-[10px] font-bold tracking-[0.18em] uppercase block mb-0.5"
              style={{ color: heroData.accentBrightCss }}
            >
              {dialogue.speaker}
            </span>
            <p className="text-[15px] font-semibold text-[#eef9ff]">{dialogue.text}</p>
          </div>
        </div>
      )}

      {/* BOTTOM: MATCHING HOLOGRAPHIC CONTROLS DOCK */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[97vw] flex justify-center items-center min-h-[36px] pointer-events-none">
        <footer
          aria-label="Controls"
          className={`pointer-events-auto inline-flex items-center gap-3 sm:gap-3.5 px-4 sm:px-5 py-1.5 holo-clip-dock border whitespace-nowrap overflow-x-auto transition-all duration-200 ${
            hintsVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'
          }`}
          style={{
            background: panelBg,
            borderColor: borderDim,
            boxShadow: '0 0 20px rgba(4, 24, 44, 0.75)',
          }}
        >
          {[
            ['WASD', 'Move'],
            ['SHIFT', 'Sprint'],
            ['C', 'Dash'],
            ['SPACE', 'Jump'],
            ['F', heroData.flyLabel],
            ['L-CLICK', 'Primary'],
            ['R-CLICK', 'Ranged'],
          ].map(([k, label]) => (
            <span
              key={k}
              className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#d2eeff]/90"
            >
              <span
                className="font-orbitron text-[9px] font-bold text-[#030914] px-1.5 py-0.5 rounded-[3px] tracking-[0.06em]"
                style={{ background: keyBg, boxShadow: `0 0 8px ${heroData.glowRgba}` }}
              >
                {k}
              </span>
              {label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#d2eeff]/90">
            <span
              className="font-orbitron text-[9px] font-bold text-[#030914] px-1.5 py-0.5 rounded-[3px] tracking-[0.06em]"
              style={{
                background: hud.specialReady ? '#fde047' : keyBg,
                boxShadow: hud.specialReady
                  ? '0 0 12px rgba(253,224,71,0.7)'
                  : `0 0 8px ${heroData.glowRgba}`,
              }}
            >
              Q
            </span>
            Special
          </span>
          {level === 2 && (
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#d2eeff]/90">
              <span
                className="font-orbitron text-[9px] font-bold text-[#030914] px-1.5 py-0.5 rounded-[3px] tracking-[0.06em]"
                style={{ background: keyBg, boxShadow: `0 0 8px ${heroData.glowRgba}` }}
              >
                E
              </span>
              Collect
            </span>
          )}
          <button
            type="button"
            onClick={() => setHintsVisible(false)}
            title="Press T to hide controls"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#d2eeff]/90 hover:text-white transition-colors"
          >
            <span
              className="font-orbitron text-[9px] font-bold text-[#030914] px-1.5 py-0.5 rounded-[3px] tracking-[0.06em]"
              style={{ background: keyBg, boxShadow: `0 0 8px ${heroData.glowRgba}` }}
            >
              T
            </span>
            Hide Hints
          </button>
        </footer>

        <button
          type="button"
          onClick={() => setHintsVisible(true)}
          title="Press T to show controls"
          className={`absolute bottom-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 font-orbitron text-[9.5px] font-bold tracking-[0.14em] text-[#cdeeff]/90 border holo-clip-dock transition-all duration-200 ${
            hintsVisible
              ? 'opacity-0 translate-y-2 pointer-events-none'
              : 'opacity-90 translate-y-0 pointer-events-auto hover:text-white'
          }`}
          style={{ background: panelBg, borderColor: borderDim }}
        >
          <span
            className="text-[#030914] px-1.5 py-0.5 rounded-[3px] text-[9px]"
            style={{ background: keyBg }}
          >
            T
          </span>
          SHOW CONTROLS
        </button>
      </div>

      {/* Pause / Victory / Defeat Overlay */}
      {overlay !== 'none' && (
        <HoloPauseOverlay
          overlay={overlay}
          level={level}
          hero={hero}
          hud={hud}
          onResume={handleResume}
          onNextLevel={onNextLevel}
          onSwitchHero={onSwitchHero}
          onRestart={handleRestart}
        />
      )}
    </div>
  );
}
