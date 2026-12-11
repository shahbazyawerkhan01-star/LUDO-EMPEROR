import React, { useState } from 'react';
import { getPlayerColor, stripSeatTag } from '../game/rules';
import {
  isBannerAdLoaded,
  isInterstitialAdsEnabled,
  isRewardedAdsEnabled,
} from '../sdk/adService';
import { useGameStore, type ReportReason } from '../state/store';

export const REPORT_REASONS: ReportReason[] = [
  'Abusive Voice / Audio',
  'Harassment / Bullying',
  'Inappropriate Chat',
  'Spam / Disruptive',
];

export const PrivacySafetyModal: React.FC = () => {
  const { activeModal, privacyReturnModal, setActiveModal } = useGameStore();
  if (activeModal !== 'privacy') return null;

  const adsActive =
    isRewardedAdsEnabled() || isInterstitialAdsEnabled() || isBannerAdLoaded('hud_banner');
  const handleClose = () => {
    setActiveModal(privacyReturnModal || null);
  };

  return (
    <div
      id="modals-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Privacy Policy and Data Safety"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 4400,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(2, 7, 10, 0.86)',
        backdropFilter: 'blur(10px)',
        padding: '16px',
      }}
    >
      <div className="royal-modal-card modal-scroll w-full max-w-[540px] max-h-[90vh] space-y-4 overflow-y-auto">
        <div className="flex items-center justify-between gap-2 border-b border-[#0297DE]/25 pb-3">
          <div>
            <h2 className="royal-modal-title text-xl sm:text-2xl">
              🛡️ PRIVACY POLICY &amp; DATA SAFETY
            </h2>
            <p className="text-[11px] text-[#94a3b8]">
              Google Play Data Safety &amp; Family-Safe Multiplayer Disclosures
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close Privacy Policy and Data Safety"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#0297DE]/40 bg-[#05121d] font-bold text-[#f8fafc] hover:border-[#38bdf8] hover:bg-[#081f30]"
          >
            ✕
          </button>
        </div>

        <div className="space-y-3 text-xs leading-relaxed text-[#e2e8f0]">
          <div className="frost-box space-y-1.5 p-3">
            <div className="font-display text-sm font-bold text-[#38bdf8]">
              🎙️ Ephemeral Text Chat, Voice Notes &amp; Whispers (RAM-Only Relay)
            </div>
            <p>
              Room text chat, quick-chat presets, emoji reactions, push-to-record room voice notes,
              and private voice whispers are relayed in temporary server memory (RAM) only while
              active room players are connected.{' '}
              <strong className="text-white">
                Voice note audio clips, text chat messages, and whispers are never recorded,
                archived, or permanently stored on disk or databases.
              </strong>
            </p>
          </div>

          <div className="frost-box space-y-1.5 p-3">
            <div className="font-display text-sm font-bold text-[#00ff66]">
              👁️ Transparent Whispers Default &amp; 5-Seat Moderation
            </div>
            <p>
              All 5-seat online rooms start in{' '}
              <strong className="text-white">Transparent (Default)</strong> mode so participants can
              see whisper activity notices (without audio). Across all 5 seats, you can{' '}
              <strong className="text-white">Mute</strong>,{' '}
              <strong className="text-white">Block</strong> (bilaterally blocking text chat, voice
              notes, reactions, and whispers), or <strong className="text-white">Report</strong>{' '}
              players for inappropriate behavior.
            </p>
          </div>

          <div className="frost-box space-y-1.5 p-3">
            <div className="font-display text-sm font-bold text-[#ffb703]">
              💎 Virtual-Only Items &amp; Casual Standings
            </div>
            <p>
              Virtual Gems, Daily Reward unlocks, Daily Missions, and match points are strictly
              virtual entertainment with zero real-money purchasing, wagering, cash-out, or
              real-world monetary prizes. All local and casual room standings are unverified.
            </p>
          </div>

          <div className="frost-box space-y-1.5 p-3">
            <div className="font-display text-sm font-bold text-[#FC734D]">
              💾 Cookies, Ads, On-Device Storage &amp; Adaptive AI
            </div>
            <p>
              Preferences, custom display names, match history, and virtual cosmetic unlocks are
              saved locally in browser <code className="text-[#38bdf8]">localStorage</code> on your
              device. The app does not set advertising cookies directly; banner (
              <strong className="text-white">Advertisements</strong>), interstitial, and rewarded
              ads are displayed only when an approved external ad SDK is attached and an ad has
              actually loaded (which may use cookies or device ad identifiers per that ad provider).
              All bundled characters, soundtracks, and Web Audio SFX are original creations and
              synthesized compositions for this app.
            </p>
            <p>
              <strong className="text-white">On-Device Adaptive AI (100% Local):</strong> Local
              solo/offline matches adapt AI tactics strictly on your own device via{' '}
              <code className="text-[#38bdf8]">localStorage</code> (
              <code className="text-[#38bdf8]">ludo5_ai_trained_profile_v1</code>) using observed
              moves and revealed dice outcomes only (never unrevealed Lucky Wish selections).{' '}
              <strong className="text-white">
                This Adaptive AI profile is never sent to Supabase or any backend server, and is
                completely inactive in online multiplayer rooms.
              </strong>{' '}
              When clearing saved data in Settings, you can choose whether to keep your trained AI
              or delete everything.
            </p>
            <p className="text-[11px] text-[#94a3b8]">
              Ad SDK status:{' '}
              <strong className="text-[#f8fafc]">
                {adsActive ? 'Approved Ad SDK Attached' : 'No live ad network attached (Free actions active)'}
              </strong>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClose}
          className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] py-2.5 font-display text-sm font-bold text-[#02070A] shadow-md transition hover:brightness-105"
        >
          {privacyReturnModal ? 'BACK' : 'CLOSE'}
        </button>
      </div>
    </div>
  );
};

export const ReportPlayerModal: React.FC = () => {
  const {
    activeModal,
    reportTargetSeat,
    players,
    onlineSeats,
    isTournament,
    setActiveModal,
    reportPlayerSeat,
    blockPlayerSeat,
    openPrivacyModal,
  } = useGameStore();

  const [reason, setReason] = useState<ReportReason>('Abusive Voice / Audio');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (activeModal !== 'report' || reportTargetSeat === null) return null;

  const targetSeat = reportTargetSeat;
  const seatName = stripSeatTag(
    onlineSeats[targetSeat]?.name || players[targetSeat]?.name || `Seat ${targetSeat + 1}`,
  );
  const seatColor = getPlayerColor(targetSeat, isTournament);

  const handleClose = () => {
    setErrorMsg(null);
    setDetails('');
    setSubmitting(false);
    setActiveModal(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    const res = await reportPlayerSeat(targetSeat, reason, details.trim() || undefined);
    setSubmitting(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Could not submit report.');
      return;
    }
    if (alsoBlock) {
      blockPlayerSeat(targetSeat);
    }
    setDetails('');
    setActiveModal(null);
  };

  return (
    <div
      id="modals-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Report Player"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) handleClose();
      }}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 4400,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(2, 7, 10, 0.84)',
        backdropFilter: 'blur(8px)',
        padding: '16px',
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="royal-modal-card modal-scroll w-full max-w-[430px] max-h-[90vh] space-y-3.5 overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#0297DE]/25 pb-3">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/50 text-sm"
              style={{ backgroundColor: seatColor }}
            >
              🚩
            </span>
            <div>
              <h2 className="royal-modal-title text-lg sm:text-xl">REPORT PLAYER</h2>
              <p className="text-[11px] font-semibold text-[#94a3b8]">
                Seat {targetSeat + 1}: <span className="text-[#f8fafc]">{seatName}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close Report Modal"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#0297DE]/40 bg-[#05121d] font-bold text-[#f8fafc] hover:border-[#38bdf8] hover:bg-[#081f30]"
          >
            ✕
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="font-display text-xs font-bold text-[#38bdf8] uppercase">
            Select Reason
          </div>
          <div className="space-y-1.5">
            {REPORT_REASONS.map((r) => {
              const selected = reason === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-bold transition"
                  style={{
                    borderColor: selected ? '#FC734D' : 'rgba(2, 151, 222, 0.28)',
                    background: selected ? 'rgba(252, 115, 77, 0.2)' : 'rgba(5, 18, 29, 0.85)',
                    color: selected ? '#ff8866' : '#f8fafc',
                  }}
                >
                  <span>{r}</span>
                  <span>{selected ? '✓' : ''}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="mb-1 block font-display text-xs font-bold text-[#38bdf8] uppercase">
            Optional Context (No audio/chat is archived)
          </label>
          <textarea
            maxLength={160}
            rows={2}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Brief description (optional)..."
            className="w-full rounded-xl border border-[#0297DE]/40 bg-[#02070A] px-3 py-2 text-xs text-[#f8fafc] outline-none focus:border-[#38bdf8]"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#0297DE]/25 bg-[#05121d]/85 px-3 py-2 text-xs text-[#e2e8f0]">
          <input
            type="checkbox"
            checked={alsoBlock}
            onChange={(e) => setAlsoBlock(e.target.checked)}
            className="accent-[#FC734D]"
          />
          <span>Also block {seatName} bilaterally (hides chat, voice &amp; whispers)</span>
        </label>

        {errorMsg && (
          <div className="rounded-xl border border-[#FC734D]/75 bg-[#FC734D]/20 px-3 py-2 text-xs font-bold text-[#ff8866]">
            ⚠️ {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-between text-[11px] text-[#94a3b8]">
          <span>Reports are rate-limited &amp; reviewed without storing voice audio.</span>
          <button
            type="button"
            onClick={() => openPrivacyModal('report')}
            className="cursor-pointer font-bold text-[#38bdf8] underline"
          >
            Data Safety
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 cursor-pointer rounded-xl border border-[#0297DE]/40 bg-[#05121d] py-2.5 font-display text-xs font-bold text-[#f8fafc] hover:bg-[#081f30]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] py-2.5 font-display text-xs font-bold text-[#02070A] shadow-md hover:brightness-105 disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </div>
      </form>
    </div>
  );
};
