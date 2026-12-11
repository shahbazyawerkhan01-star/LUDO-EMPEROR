import React, { useEffect, useState } from 'react';
import {
  completeFallbackAd,
  forfeitFallbackAd,
  isInterstitialAdsEnabled,
  isRewardedAdsEnabled,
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

  if (!overlay || !overlay.open || (!isRewardedAdsEnabled() && !isInterstitialAdsEnabled())) {
    return null;
  }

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
      className="fixed inset-0 z-[6000] flex items-center justify-center bg-[#02070A]/92 backdrop-blur-md p-6"
      role="dialog"
      aria-modal="true"
      aria-label={isRewarded ? 'Rewarded Ad' : 'Interstitial Ad'}
    >
      <div className="frost-box w-full max-w-[440px] rounded-2xl p-6 text-[#f8fafc] flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#38bdf8]">
            {isRewarded ? '🎬 Sponsored Rewarded Video' : '📺 Sponsored Break'}
          </div>
          <div className="dice-silver-badge text-xs font-extrabold tabular-nums rounded-lg px-2.5 py-1">
            {isFinished ? 'Completed' : `${overlay.secondsRemaining}s`}
          </div>
        </div>

        <div className="rounded-xl border border-[#0297DE]/30 bg-[#02070A]/80 p-5 flex flex-col items-center text-center gap-2.5">
          <div className="text-3xl">{isRewarded ? '🎁' : '✨'}</div>
          <div className="text-lg font-extrabold text-[#f8fafc]">{overlay.label}</div>
          <div className="text-xs text-[#94a3b8] leading-relaxed">
            {isRewarded
              ? isFinished
                ? 'Reward earned! Tap Claim & Continue below.'
                : `Watch for ${overlay.secondsRemaining}s to earn your reward. Closing early forfeits the reward.`
              : isFinished
                ? 'Returning to match...'
                : `Resuming match in ${overlay.secondsRemaining}s...`}
          </div>

          <div className="w-full h-2 rounded-full bg-[#081f30] overflow-hidden mt-1">
            <div
              className="h-full bg-gradient-to-r from-[#0297DE] via-[#38bdf8] to-[#FC734D] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5">
          {isRewarded && !isFinished && (
            <button
              type="button"
              onClick={() => forfeitFallbackAd()}
              className="min-h-[42px] px-4 rounded-xl border border-[#FC734D]/60 bg-[#FC734D]/15 hover:bg-[#FC734D]/30 text-[#ff8866] font-bold text-xs cursor-pointer transition"
            >
              Close (Forfeit Reward)
            </button>
          )}

          {isRewarded && isFinished && (
            <button
              type="button"
              onClick={() => completeFallbackAd()}
              className="w-full min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] text-white font-black text-sm tracking-wide cursor-pointer shadow-lg hover:brightness-105 transition"
            >
              Claim Reward & Continue
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
