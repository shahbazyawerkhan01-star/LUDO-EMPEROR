import React, { useEffect, useState } from 'react';
import {
  completeFallbackAd,
  forfeitFallbackAd,
  subscribeAdOverlay,
  type AdOverlayState,
} from '../sdk/adService';
import { useGameStore } from '../state/store';

export const AdOverlay: React.FC = () => {
  const [overlay, setOverlay] = useState<AdOverlayState | null>(null);
  const setAdOverlayOpen = useGameStore((s) => s.setAdOverlayOpen);

  useEffect(() => {
    return subscribeAdOverlay((next) => {
      setOverlay(next);
      setAdOverlayOpen(Boolean(next?.open));
    });
  }, [setAdOverlayOpen]);

  if (!overlay || !overlay.open) return null;

  const isRewarded = overlay.kind === 'rewarded';
  const isFinished = overlay.secondsRemaining <= 0;
  const pct =
    overlay.totalSeconds > 0
      ? Math.min(
          100,
          Math.max(0, Math.round(((overlay.totalSeconds - overlay.secondsRemaining) / overlay.totalSeconds) * 100)),
        )
      : 100;

  return (
    <div
      id="ludo-ad-overlay"
      className="fixed inset-0 z-[6000] flex items-center justify-center bg-slate-950/92 backdrop-blur-md p-6"
      role="dialog"
      aria-modal="true"
      aria-label={isRewarded ? 'Rewarded Ad' : 'Interstitial Ad'}
    >
      <div className="w-full max-w-[440px] rounded-2xl border border-amber-400/35 bg-gradient-to-b from-[#0b1b33] to-[#061020] p-6 shadow-2xl text-slate-100 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-300/90">
            {isRewarded ? '🎬 Sponsored Rewarded Video' : '📺 Sponsored Break'}
          </div>
          <div className="text-xs font-extrabold tabular-nums text-amber-200 bg-amber-500/15 border border-amber-400/30 rounded-lg px-2.5 py-1">
            {isFinished ? 'Completed' : `${overlay.secondsRemaining}s`}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-slate-900/80 p-5 flex flex-col items-center text-center gap-2.5">
          <div className="text-3xl">{isRewarded ? '🎁' : '✨'}</div>
          <div className="text-lg font-extrabold text-white">{overlay.label}</div>
          <div className="text-xs text-slate-300 leading-relaxed">
            {isRewarded
              ? isFinished
                ? 'Reward earned! Tap Claim & Continue below.'
                : `Watch for ${overlay.secondsRemaining}s to earn your reward. Closing early forfeits the reward.`
              : isFinished
                ? 'Returning to match...'
                : `Resuming match in ${overlay.secondsRemaining}s...`}
          </div>

          <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden mt-1">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-yellow-300 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5">
          {isRewarded && !isFinished && (
            <button
              type="button"
              onClick={() => forfeitFallbackAd()}
              className="min-h-[42px] px-4 rounded-xl border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 font-bold text-xs cursor-pointer transition"
            >
              Close (Forfeit Reward)
            </button>
          )}

          {isRewarded && isFinished && (
            <button
              type="button"
              onClick={() => completeFallbackAd()}
              className="w-full min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 font-black text-sm tracking-wide cursor-pointer shadow-lg hover:brightness-105 transition"
            >
              Claim Reward & Continue
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
