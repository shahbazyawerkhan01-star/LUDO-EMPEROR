import React, { useEffect, useRef, useState } from 'react';
import {
  isMarvelHeroCharacter,
  MARVEL_HERO_TOKENS,
  resolveCharacterGender,
  resolveCharacterId,
  type CharacterArchetypeId,
  type CharacterGender,
  type MarvelHeroArchetypeId,
} from '../game/characterTokens';
import {
  computeMarvelShaderUniforms,
  createMarvelWebGLRenderer,
  getHeroCameraShakeOffset,
  renderMarvelHero2DFallback,
} from '../game/marvelVictoryShader';
import { getPlayerColor, stripSeatTag } from '../game/rules';
import { drawFullScreenTokenCelebration, getTokenDisplayBadge } from '../game/tokenCanvasPreview';
import { multiplayerClient } from '../network/multiplayerClient';
import {
  isInterstitialAdsEnabled,
  preloadInterstitialAd,
  showInterstitialAd,
} from '../sdk/adService';
import { useGameStore } from '../state/store';
import { formatOrdinalPosition, PostGameSummary } from './PostGameSummary';

interface FireworksCanvasProps {
  accentHex: string;
  heroAccentHex?: string;
  onSpawnCount?: (count: number) => void;
}

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  secondaryColor: string;
  pattern: 'chrysanthemum' | 'ring' | 'willow' | 'starburst';
  trail: Array<{ x: number; y: number }>;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  prevX: number;
  prevY: number;
  color: string;
  size: number;
  alpha: number;
  decay: number;
  gravity: number;
  drag: number;
  twinkle: boolean;
  glitter: boolean;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
}

const CELEBRATION_PALETTE = [
  '#f1c40f', // Royal Gold
  '#ff4757', // Crimson Burst
  '#00d4ff', // Electric Cyan
  '#2ecc71', // Emerald Spark
  '#ff9f43', // Solar Amber
  '#c084fc', // Imperial Violet
  '#ffffff', // Diamond White
];

const FireworksCanvas: React.FC<FireworksCanvasProps> = ({ accentHex, heroAccentHex }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spawnBurstAtRef = useRef<((x: number, y: number) => void) | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let logicalW = canvas.parentElement?.clientWidth || 720;
    let logicalH = canvas.parentElement?.clientHeight || 1280;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const parent = canvas.parentElement;
      logicalW = Math.max(320, parent?.clientWidth || 720);
      logicalH = Math.max(320, parent?.clientHeight || 1280);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(logicalW * dpr);
      canvas.height = Math.round(logicalH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      ro = new ResizeObserver(resize);
      ro.observe(canvas.parentElement);
    }

    const palette = [
      heroAccentHex || accentHex || '#f1c40f',
      accentHex || '#f1c40f',
      '#f1c40f',
      ...CELEBRATION_PALETTE,
    ];
    const rockets: Rocket[] = [];
    const sparks: Spark[] = [];
    const shockwaves: Shockwave[] = [];

    const pickColor = (preferAccent = false): string => {
      if (preferAccent && Math.random() < 0.52) return heroAccentHex || accentHex || '#f1c40f';
      return palette[Math.floor(Math.random() * palette.length)];
    };

    const detonate = (
      x: number,
      y: number,
      primary: string,
      secondary: string,
      pattern: Rocket['pattern'],
      scale = 1,
    ) => {
      shockwaves.push({
        x,
        y,
        radius: 6,
        maxRadius: (pattern === 'ring' ? 95 : 70) * scale,
        color: primary,
        alpha: 0.72,
      });

      if (pattern === 'ring') {
        const outerCount = Math.round(44 * scale);
        const innerCount = Math.round(24 * scale);
        for (let i = 0; i < outerCount; i++) {
          const angle = (Math.PI * 2 * i) / outerCount + (Math.random() - 0.5) * 0.04;
          const speed = (225 + Math.random() * 25) * scale;
          sparks.push({
            x,
            y,
            prevX: x,
            prevY: y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            color: i % 2 === 0 ? primary : '#ffffff',
            size: 2.5,
            alpha: 1,
            decay: 0.68 + Math.random() * 0.25,
            gravity: 95,
            drag: 0.96,
            twinkle: true,
            glitter: false,
          });
        }
        for (let i = 0; i < innerCount; i++) {
          const angle = (Math.PI * 2 * i) / innerCount;
          const speed = (120 + Math.random() * 20) * scale;
          sparks.push({
            x,
            y,
            prevX: x,
            prevY: y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            color: secondary,
            size: 2.2,
            alpha: 1,
            decay: 0.8 + Math.random() * 0.25,
            gravity: 80,
            drag: 0.955,
            twinkle: false,
            glitter: true,
          });
        }
        return;
      }

      if (pattern === 'willow') {
        const count = Math.round(62 * scale);
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = (80 + Math.random() * 210) * scale;
          sparks.push({
            x,
            y,
            prevX: x,
            prevY: y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 20,
            color: i % 3 === 0 ? primary : '#ffd866',
            size: 2.2,
            alpha: 1,
            decay: 0.42 + Math.random() * 0.22,
            gravity: 165,
            drag: 0.945,
            twinkle: true,
            glitter: true,
          });
        }
        return;
      }

      const count = Math.round((pattern === 'starburst' ? 76 : 58) * scale);
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (75 + Math.random() * 245) * scale;
        sparks.push({
          x,
          y,
          prevX: x,
          prevY: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: Math.random() < 0.68 ? primary : secondary,
          size: 1.8 + Math.random() * 1.9,
          alpha: 1,
          decay: 0.58 + Math.random() * 0.38,
          gravity: 120,
          drag: 0.952,
          twinkle: Math.random() < 0.55,
          glitter: Math.random() < 0.35,
        });
      }
    };

    const launchRocket = (targetX?: number, targetY?: number) => {
      const startX =
        targetX !== undefined
          ? Math.max(40, Math.min(logicalW - 40, targetX + (Math.random() - 0.5) * 30))
          : logicalW * (0.12 + Math.random() * 0.76);
      const destY =
        targetY !== undefined
          ? Math.max(logicalH * 0.08, Math.min(logicalH * 0.72, targetY))
          : logicalH * (0.12 + Math.random() * 0.36);

      const patterns: Rocket['pattern'][] = ['chrysanthemum', 'ring', 'willow', 'starburst'];
      const pattern = patterns[Math.floor(Math.random() * patterns.length)];
      const dy = Math.max(140, logicalH - destY);
      const flightSec = 0.55 + Math.random() * 0.25;
      const vx = ((targetX ?? startX) - startX) / flightSec + (Math.random() - 0.5) * 45;
      const vy = -(dy / flightSec) - 120;

      rockets.push({
        x: startX,
        y: logicalH + 8,
        vx,
        vy,
        targetY: destY,
        color: pickColor(true),
        secondaryColor: pickColor(false),
        pattern,
        trail: [],
      });
    };

    spawnBurstAtRef.current = (x: number, y: number) => {
      const patterns: Rocket['pattern'][] = ['ring', 'starburst', 'chrysanthemum', 'willow'];
      const p = patterns[Math.floor(Math.random() * patterns.length)];
      detonate(x, y, pickColor(true), pickColor(false), p, 1.15);
    };

    // Grand opening celebratory salvo
    const openingTimers: number[] = [];
    [0, 140, 290, 480, 720, 960].forEach((delay, idx) => {
      const id = window.setTimeout(() => {
        const laneX = logicalW * (0.16 + ((idx * 0.14) % 0.68));
        const apexY = logicalH * (0.14 + (idx % 3) * 0.09);
        launchRocket(laneX, apexY);
      }, delay);
      openingTimers.push(id);
    });

    let launchCooldown = 0.65;
    let lastTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.045, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;

      // Soft transparent trail fade so board & royal backdrop remain visible underneath
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
      ctx.fillRect(0, 0, logicalW, logicalH);

      ctx.globalCompositeOperation = 'lighter';

      launchCooldown -= dt;
      if (launchCooldown <= 0) {
        launchRocket();
        if (Math.random() < 0.35) launchRocket();
        launchCooldown = 0.45 + Math.random() * 0.5;
      }

      // Update & render rising rockets
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 8) r.trail.shift();

        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.vy += 260 * dt;

        // Draw rocket tail
        if (r.trail.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(r.trail[0].x, r.trail[0].y);
          for (let t = 1; t < r.trail.length; t++) {
            ctx.lineTo(r.trail[t].x, r.trail[t].y);
          }
          ctx.lineTo(r.x, r.y);
          ctx.strokeStyle = r.color;
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(r.x, r.y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        if (r.y <= r.targetY || r.vy >= -30) {
          detonate(r.x, r.y, r.color, r.secondaryColor, r.pattern, 1);
          rockets.splice(i, 1);
        }
      }

      // Update & render burst shockwaves
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, dt * 8.5);
        sw.alpha -= dt * 1.9;
        if (sw.alpha <= 0.02) {
          shockwaves.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, sw.alpha * 0.45);
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // Update & render burst sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.prevX = s.x;
        s.prevY = s.y;

        const dragFactor = Math.pow(s.drag, dt * 60);
        s.vx *= dragFactor;
        s.vy = s.vy * dragFactor + s.gravity * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.alpha -= s.decay * dt;

        if (s.alpha <= 0.02) {
          sparks.splice(i, 1);
          continue;
        }

        const flicker = s.twinkle ? 0.55 + 0.45 * Math.sin(now * 0.03 + i) : 1;
        const drawAlpha = Math.max(0, Math.min(1, s.alpha * flicker));

        ctx.save();
        ctx.globalAlpha = drawAlpha;
        ctx.beginPath();
        ctx.moveTo(s.prevX, s.prevY);
        ctx.lineTo(s.x, s.y);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.size;
        ctx.lineCap = 'round';
        ctx.stroke();

        if (s.glitter && Math.random() < 0.35) {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size * 0.9, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        }
        ctx.restore();
      }

      // Cap extreme burst spam safely
      if (sparks.length > 900) {
        sparks.splice(0, sparks.length - 900);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      openingTimers.forEach((id) => clearTimeout(id));
      ro?.disconnect();
    };
  }, [accentHex]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !spawnBurstAtRef.current) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const logicalW = canvas.parentElement?.clientWidth || rect.width;
    const logicalH = canvas.parentElement?.clientHeight || rect.height;
    const x = ((e.clientX - rect.left) / rect.width) * logicalW;
    const y = ((e.clientY - rect.top) / rect.height) * logicalH;
    spawnBurstAtRef.current(x, y);
  };

  return (
    <canvas
      id="victory-fireworks-canvas"
      ref={canvasRef}
      onPointerDown={handleCanvasPointerDown}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        cursor: 'crosshair',
        zIndex: 1,
      }}
    />
  );
};

const MarvelVictoryShaderCanvas: React.FC<{
  heroId: MarvelHeroArchetypeId;
}> = ({ heroId }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const surgeRef = useRef(0.8);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const renderer = createMarvelWebGLRenderer(canvas);
    const fallbackCtx = renderer ? null : canvas.getContext('2d');

    let logicalW = Math.max(320, canvas.parentElement?.clientWidth || 720);
    let logicalH = Math.max(320, canvas.parentElement?.clientHeight || 1280);

    const resize = () => {
      const parent = canvas.parentElement;
      logicalW = Math.max(320, parent?.clientWidth || 720);
      logicalH = Math.max(320, parent?.clientHeight || 1280);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(logicalW * dpr);
      canvas.height = Math.round(logicalH * dpr);
      if (fallbackCtx) {
        fallbackCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();

    const ro = typeof ResizeObserver !== 'undefined' && canvas.parentElement
      ? new ResizeObserver(resize)
      : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    const startedAt = performance.now();
    let lastTs = startedAt;
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      surgeRef.current = Math.max(0, surgeRef.current - dt * 1.45);
      const elapsedMs = now - startedAt;

      if (renderer) {
        const uniforms = computeMarvelShaderUniforms(
          heroId,
          canvas.width,
          canvas.height,
          elapsedMs,
          surgeRef.current,
          reducedMotion,
        );
        renderer.render(uniforms);
      } else if (fallbackCtx) {
        renderMarvelHero2DFallback(fallbackCtx, logicalW, logicalH, {
          heroId,
          elapsedMs,
          surgeStrength: surgeRef.current,
          reducedMotion,
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      renderer?.dispose();
    };
  }, [heroId]);

  return (
    <canvas
      id="victory-marvel-shader-canvas"
      ref={canvasRef}
      onPointerDown={() => {
        surgeRef.current = 1.25;
      }}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        cursor: 'crosshair',
        zIndex: 1,
      }}
    />
  );
};

const VictoryTokenStage: React.FC<{
  charId: CharacterArchetypeId | null;
  gender: CharacterGender;
  colorHex: number;
}> = ({ charId, gender, colorHex }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const heroId = charId && isMarvelHeroCharacter(charId) ? charId : null;
    const startedAt = Date.now();

    let rafId = 0;
    const syncSize = () => {
      const parent = canvas.parentElement;
      const w = parent?.clientWidth || canvas.clientWidth || 720;
      const h = parent?.clientHeight || canvas.clientHeight || 720;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    const tick = () => {
      const now = Date.now();
      const w = canvas.parentElement?.clientWidth || canvas.clientWidth || 720;
      const h = canvas.parentElement?.clientHeight || canvas.clientHeight || 720;
      const shake = getHeroCameraShakeOffset(heroId, now - startedAt, reducedMotion);
      if (shake.x !== 0 || shake.y !== 0 || shake.rotDeg !== 0) {
        canvas.style.transform = `translate3d(${shake.x.toFixed(2)}px, ${shake.y.toFixed(2)}px, 0) rotate(${shake.rotDeg.toFixed(2)}deg)`;
      } else if (canvas.style.transform) {
        canvas.style.transform = '';
      }

      drawFullScreenTokenCelebration(ctx, w, h, {
        charId,
        gender,
        colorHex,
        nowMs: now,
        celebrateKind: 'center_home',
        intensity: 1,
        reducedMotion,
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [charId, gender, colorHex]);

  return (
    <canvas
      id="victory-token-stage-canvas"
      ref={canvasRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 2,
      }}
    />
  );
};

export const VictoryCelebrationModal: React.FC = () => {
  const {
    winner,
    rankings,
    players,
    prefs,
    aiTokenOverrides,
    winStats,
    isTournament,
    isOnline,
    mySeat,
    winAnimationCompleted,
    matchDurationSec,
    setWinAnimationCompleted,
    startLocalMatch,
    exitMatchToMenu,
  } = useGameStore();

  const [fireworksOnly, setFireworksOnly] = useState(false);

  const winnerSeat = winner !== null ? winner : rankings[0]?.seat ?? 0;
  const winnerColor = winner !== null ? getPlayerColor(winner, isTournament) : '#f1c40f';
  const winnerColorHex = Number.parseInt(winnerColor.replace('#', ''), 16) || 0xf1c40f;
  const winnerName =
    winner !== null
      ? stripSeatTag(players[winner]?.name || rankings[0]?.name || 'Player')
      : stripSeatTag(rankings[0]?.name || 'Player');
  const winnerCharId = resolveCharacterId(prefs.tokenStyle, winnerSeat, aiTokenOverrides);
  const winnerCharGender = resolveCharacterGender(
    prefs.tokenGenderMode,
    players[winnerSeat]?.gender,
  );
  const winnerHeroMeta =
    winnerCharId && isMarvelHeroCharacter(winnerCharId)
      ? MARVEL_HERO_TOKENS.find((m) => m.id === winnerCharId) || null
      : null;
  const heroAccentHex = winnerHeroMeta
    ? `#${winnerHeroMeta.accentHex.toString(16).padStart(6, '0')}`
    : undefined;
  const winnerTokenBadge = getTokenDisplayBadge(winnerCharId);

  const soloHumanSeat = !isOnline
    ? (() => {
        const humans = players.map((p, i) => ({ p, i })).filter((x) => !x.p.isAI);
        return humans.length === 1 ? humans[0].i : null;
      })()
    : null;
  const focusSeat = isOnline ? mySeat : soloHumanSeat;
  const myRanking =
    focusSeat !== null ? rankings.find((r) => r.seat === focusSeat) || null : null;

  useEffect(() => {
    if (isInterstitialAdsEnabled()) {
      void preloadInterstitialAd('replay_restart');
    }
  }, []);

  // Guarantee summary reveal after the ~2.6s PixiJS win celebration completes
  useEffect(() => {
    if (winAnimationCompleted) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const delayMs = reducedMotion ? 250 : 3200;
    const timer = window.setTimeout(() => {
      setWinAnimationCompleted(true);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [winAnimationCompleted, setWinAnimationCompleted]);

  const handlePlayAgain = () => {
    if (!isInterstitialAdsEnabled()) {
      startLocalMatch(isTournament);
      return;
    }
    void showInterstitialAd({
      placement: 'replay_restart',
      label: 'Preparing Next Match',
      onAdComplete: () => startLocalMatch(isTournament),
      onAdError: () => startLocalMatch(isTournament),
    });
  };

  const handleMainMenu = () => {
    if (isOnline) {
      multiplayerClient.disconnectAndReset();
    } else {
      exitMatchToMenu();
    }
  };

  const showSummaryCard = winAnimationCompleted && !fireworksOnly;

  return (
    <div
      id="victory-celebration-overlay"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 4000,
        display: 'flex',
        alignItems: showSummaryCard ? 'center' : 'flex-end',
        justifyContent: 'center',
        background: showSummaryCard ? 'rgba(2, 7, 10, 0.72)' : 'rgba(2, 7, 10, 0.16)',
        backdropFilter: showSummaryCard ? 'blur(5px)' : 'none',
        padding: '16px',
        transition: 'background 0.3s ease',
      }}
    >
      {winnerHeroMeta ? (
        <MarvelVictoryShaderCanvas heroId={winnerHeroMeta.id} />
      ) : (
        <FireworksCanvas accentHex={winnerColor} heroAccentHex={heroAccentHex} />
      )}
      {!showSummaryCard && (
        <VictoryTokenStage
          charId={winnerCharId}
          gender={winnerCharGender}
          colorHex={winnerColorHex}
        />
      )}

      <div
        className="pointer-events-none absolute top-3 right-3 z-[3] rounded-lg border border-[#0297DE]/60 bg-[#02070A]/80 px-3 py-1 font-display text-[11px] font-bold text-[#38bdf8]"
      >
        {winnerHeroMeta ? '⚡ Tap screen for hero power surge' : '🎆 Tap sky for extra fireworks'}
      </div>

      {!winAnimationCompleted ? (
        <div
          className="frost-box relative z-[3] mb-3 flex w-full max-w-[540px] flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
        >
          <div className="flex items-center gap-2.5">
            <span className="text-2xl" aria-hidden="true">
              {winnerTokenBadge.emoji}
            </span>
            <div>
              <div className="font-display text-sm font-bold text-[#FC734D]">
                {winner !== null ? `${winnerTokenBadge.title} • ${winnerName} Wins!` : 'Match Finished!'}
              </div>
              <div className="text-[11px] font-medium text-[#94a3b8]">
                Full-screen guardian victory celebration — preparing casual standings (unverified)...
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setWinAnimationCompleted(true)}
            className="cursor-pointer rounded-lg border border-[#0297DE]/70 bg-[#0297DE]/25 px-3 py-1.5 font-display text-xs font-bold text-[#38bdf8] transition-colors hover:bg-[#0297DE]/40 hover:text-white"
          >
            View Summary
          </button>
        </div>
      ) : fireworksOnly ? (
        <div
          className="frost-box relative z-[3] mb-3 flex w-full max-w-[560px] flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#0297DE] px-4 py-3"
        >
          <div className="flex items-center gap-2.5">
            <span className="text-2xl" aria-hidden="true">
              {winnerTokenBadge.emoji}
            </span>
            <div>
              <div className="font-display text-sm font-bold text-[#FC734D]">
                {winnerTokenBadge.title} · {winnerName} — #1 Champion
              </div>
              {myRanking && (
                <div className="text-[11px] font-semibold text-[#f8fafc] tabular-nums">
                  Your Position: #{myRanking.rank} ({formatOrdinalPosition(myRanking.rank)} ·{' '}
                  {myRanking.percentage}%)
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFireworksOnly(false)}
              className="cursor-pointer rounded-xl border border-[#0297DE]/70 bg-[#0297DE]/25 px-3 py-2 font-display text-xs font-bold text-[#38bdf8] hover:bg-[#0297DE]/40 hover:text-white"
            >
              Summary
            </button>
            <button
              type="button"
              onClick={handleMainMenu}
              className="cursor-pointer rounded-xl border border-[#0297DE]/40 bg-[#05121d] px-3 py-2 font-display text-xs font-bold text-[#f8fafc] hover:border-[#38bdf8]"
            >
              Main Menu
            </button>
            {!isOnline && (
              <button
                type="button"
                onClick={handlePlayAgain}
                className="cursor-pointer rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] px-3 py-2 font-display text-xs font-bold text-white"
              >
                Play Again
              </button>
            )}
          </div>
        </div>
      ) : (
        <PostGameSummary
          winner={winner}
          winnerName={winnerName}
          winnerColor={winnerColor}
          rankings={rankings}
          players={players}
          winStats={winStats}
          isTournament={isTournament}
          isOnline={isOnline}
          focusSeat={focusSeat}
          matchDurationSec={matchDurationSec}
          onWatchFireworks={() => setFireworksOnly(true)}
          onMainMenu={handleMainMenu}
          onPlayAgain={handlePlayAgain}
        />
      )}
    </div>
  );
};
