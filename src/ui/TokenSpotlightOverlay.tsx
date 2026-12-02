import React, { useEffect, useRef } from 'react';
import { drawFullScreenTokenCelebration } from '../game/tokenCanvasPreview';
import { useGameStore } from '../state/store';

/**
 * Non-blocking full-screen celebration spotlight when a player's equipped token
 * scores Centre Home (Gul) mid-match. Uses pointer-events: none so dice, pawn taps,
 * and online turn timers are never interrupted.
 */
export const TokenSpotlightOverlay: React.FC = () => {
  const tokenCelebration = useGameStore((s) => s.tokenCelebration);
  const matchOver = useGameStore((s) => s.matchOver);
  const activeModal = useGameStore((s) => s.activeModal);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !tokenCelebration || matchOver || activeModal) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startedAt = Date.now();
    const totalMs = Math.max(800, tokenCelebration.until - startedAt);

    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent?.clientWidth || canvas.clientWidth || 720;
      const h = parent?.clientHeight || canvas.clientHeight || 720;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const reducedMotion =
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const tick = () => {
      const now = Date.now();
      const elapsed = now - startedAt;
      const progress = Math.max(0, Math.min(1, elapsed / totalMs));
      const fadeIn = Math.min(1, elapsed / 180);
      const fadeOut = progress > 0.78 ? Math.max(0, (1 - progress) / 0.22) : 1;
      const intensity = fadeIn * fadeOut;

      const w = canvas.parentElement?.clientWidth || canvas.clientWidth || 720;
      const h = canvas.parentElement?.clientHeight || canvas.clientHeight || 720;

      drawFullScreenTokenCelebration(ctx, w, h, {
        charId: tokenCelebration.charId,
        gender: tokenCelebration.gender,
        colorHex: tokenCelebration.colorHex,
        nowMs: now,
        celebrateKind: tokenCelebration.kind,
        intensity,
        reducedMotion,
      });

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [tokenCelebration, matchOver, activeModal]);

  if (!tokenCelebration || matchOver || activeModal) return null;

  return (
    <div
      id="token-spotlight-overlay"
      className="pointer-events-none absolute inset-0 z-[39] flex flex-col items-center justify-end pb-20"
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      <div
        className="frost-box relative z-10 flex items-center gap-2.5 rounded-2xl border-2 border-[#0297DE] px-4 py-2"
      >
        <span className="text-2xl leading-none" aria-hidden="true">
          {tokenCelebration.tokenEmoji}
        </span>
        <div>
          <div className="font-display text-xs font-extrabold tracking-wider text-[#FC734D] uppercase">
            {tokenCelebration.tokenTitle} • HOME!
          </div>
          <div className="text-[11px] font-semibold text-[#f8fafc]">
            {tokenCelebration.playerName} reached Centre Home!
          </div>
        </div>
      </div>
    </div>
  );
};
