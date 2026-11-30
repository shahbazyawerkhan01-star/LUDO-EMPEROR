import React, { useEffect, useState } from 'react';
import {
  isAnimalCharacter,
  resolveCharacterGender,
  resolveCharacterId,
  TOKEN_STYLE_OPTIONS,
} from '../game/characterTokens';
import { BACKGROUNDS, BOARD_THEMES, DICE_STYLES, getPlayerColor, stripSeatTag } from '../game/rules';
import { MUSIC_TRACKS, sfx } from '../game/sfx';
import { LANGUAGE_OPTIONS, translate } from '../i18n';
import { voiceNoteRecorder } from '../network/audioCapture';
import { multiplayerClient } from '../network/multiplayerClient';
import { normalizeCameraTiltDeg, type TokenGenderMode, type TokenStyleId } from '../sdk/runSdk';
import {
  preloadInterstitialAd,
  preloadRewardedAd,
  showInterstitialAd,
  showRewardedAd,
} from '../sdk/adService';
import {
  BASE_CHEST_GEMS,
  BONUS_ADS_PER_UNLOCK,
  formatCooldownHHMMSS,
  getCategoryUnlockCounts,
  getItemGemCost,
  getLocalDateKey,
  getTimeUntilLocalMidnightMs,
  isItemUnlocked,
  MAX_STREAK_BONUS_GEMS,
} from '../sdk/progression';
import {
  clearMatchHistory,
  computeMatchHistorySummary,
  formatHistoryDuration,
  getSeatAccentColor,
  useMatchHistory,
} from '../state/matchHistory';
import { useGameStore } from '../state/store';
import { ChatDrawerModal } from './ChatDrawerModal';
import { MultiplayerLobbyModal } from './MultiplayerLobbyModal';
import { TutorialModal } from './TutorialModal';
import { VictoryCelebrationModal } from './VictoryCelebrationModal';
import { WhisperComposerModal } from './WhisperComposerModal';

type HistoryFilter = 'all' | 'wins' | 'losses' | 'online';

export const MatchHistoryModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const records = useMatchHistory();
  const lang = useGameStore((s) => s.prefs.language);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const summary = computeMatchHistorySummary(records);
  const filtered = records.filter((r) => {
    if (filter === 'wins') return r.won;
    if (filter === 'losses') return !r.won;
    if (filter === 'online') return r.isOnline;
    return true;
  });

  const filterTabs: Array<{ id: HistoryFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: records.length },
    { id: 'wins', label: 'Wins', count: summary.wins },
    { id: 'losses', label: 'Losses', count: summary.losses },
    { id: 'online', label: 'Online', count: records.filter((r) => r.isOnline).length },
  ];

  const formatTimestamp = (ts: number) => {
    try {
      return new Date(ts).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <div id="modals-backdrop" role="dialog" aria-modal="true" aria-label="Match History">
      <div className="royal-modal-card modal-scroll w-full max-w-[600px] max-h-[90%] space-y-4 overflow-y-auto">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h2 className="royal-modal-title text-2xl">📜 {translate(lang, 'history')}</h2>
            <p className="text-[11px] text-white/65">{translate(lang, 'historyD')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Match History"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/10 font-bold text-white hover:bg-white/20"
          >
            ✕
          </button>
        </div>

        {/* Career Summary Grid */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2">
            <div className="text-[10px] font-semibold tracking-wider text-white/60 uppercase">
              Total Games
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-white tabular-nums">
              {summary.totalGames}
            </div>
          </div>

          <div className="rounded-xl border border-[#f1c40f]/30 bg-[#f1c40f]/[0.07] px-3 py-2">
            <div className="text-[10px] font-semibold tracking-wider text-[#f1c40f]/85 uppercase">
              Wins / Losses
            </div>
            <div className="mt-0.5 font-mono text-base font-bold text-white tabular-nums">
              <span className="text-emerald-300">{summary.wins}W</span>
              <span className="mx-1 text-white/40">/</span>
              <span className="text-rose-300">{summary.losses}L</span>
              <span className="ml-1.5 text-xs text-[#f1c40f]">({summary.winRatePct}%)</span>
            </div>
          </div>

          <div className="rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2">
            <div className="text-[10px] font-semibold tracking-wider text-white/60 uppercase">
              Captures Made
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-emerald-300 tabular-nums">
              ⚔️ {summary.totalCapturesMade}
            </div>
          </div>

          <div className="rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2">
            <div className="text-[10px] font-semibold tracking-wider text-white/60 uppercase">
              Times Captured
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-rose-300 tabular-nums">
              💥 {summary.totalTimesCaptured}
            </div>
          </div>

          <div className="rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2">
            <div className="text-[10px] font-semibold tracking-wider text-white/60 uppercase">
              Fastest Match
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-sky-300 tabular-nums">
              {formatHistoryDuration(summary.minDurationSec)}
            </div>
          </div>

          <div className="rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2">
            <div className="text-[10px] font-semibold tracking-wider text-white/60 uppercase">
              Longest Match
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-amber-300 tabular-nums">
              {formatHistoryDuration(summary.maxDurationSec)}
            </div>
          </div>
        </div>

        {/* Filter Tabs & Inline 2-Click Clear Confirmation */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {filterTabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className="cursor-pointer rounded-lg border px-2.5 py-1.5 font-display text-xs font-bold transition-colors"
                  style={{
                    borderColor: active ? '#f1c40f' : 'rgba(255,255,255,0.16)',
                    background: active ? 'rgba(241,196,15,0.2)' : 'rgba(255,255,255,0.05)',
                    color: active ? '#f1c40f' : '#ffffff',
                  }}
                >
                  {tab.label}{' '}
                  <span className="font-mono text-[11px] opacity-80 tabular-nums">({tab.count})</span>
                </button>
              );
            })}
          </div>

          {records.length > 0 && (
            <div className="flex items-center gap-1.5">
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="cursor-pointer rounded-lg border border-rose-400/45 bg-rose-500/15 px-2.5 py-1.5 font-display text-xs font-bold text-rose-200 hover:bg-rose-500/25"
                >
                  🗑️ Clear History
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      clearMatchHistory();
                      setConfirmClear(false);
                      setExpandedId(null);
                    }}
                    className="cursor-pointer rounded-lg border border-rose-400 bg-rose-600 px-2.5 py-1.5 font-display text-xs font-bold text-white hover:bg-rose-500"
                  >
                    Confirm Clear?
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="cursor-pointer rounded-lg border border-white/25 bg-white/10 px-2.5 py-1.5 font-display text-xs font-bold text-white/85 hover:bg-white/20"
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Chronological Match List / Empty State */}
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] px-4 py-8 text-center">
            <div className="text-3xl leading-none" aria-hidden="true">
              🎲
            </div>
            <div className="mt-2 font-display text-sm font-bold text-white">
              {records.length === 0 ? 'No Completed Matches Yet' : 'No Matches Under This Filter'}
            </div>
            <p className="mt-1 text-xs text-white/60">
              {records.length === 0
                ? 'Finish a local 5-Way or Online match to track wins, captures, duration, and 5-seat standings.'
                : 'Switch filter tabs above to view your other recorded matches.'}
            </p>
          </div>
        ) : (
          <div className="modal-scroll max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
            {filtered.map((rec) => {
              const isExpanded = expandedId === rec.id;
              const sortedPlayers = [...rec.players].sort(
                (a, b) => a.rank - b.rank || b.pct - a.pct || a.idx - b.idx,
              );
              const showPurse = sortedPlayers.some((p) => typeof p.purse === 'number');

              return (
                <div
                  key={rec.id}
                  className="rounded-xl border border-white/12 bg-black/35 p-3 transition-colors"
                  style={{
                    borderLeftWidth: '4px',
                    borderLeftColor: rec.won ? '#2ecc71' : '#e74c3c',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="rounded-md px-2 py-0.5 font-display text-[11px] font-bold uppercase"
                        style={{
                          background: rec.won
                            ? 'rgba(46, 204, 113, 0.2)'
                            : 'rgba(231, 76, 60, 0.2)',
                          color: rec.won ? '#6ee7b7' : '#fda4af',
                          border: `1px solid ${rec.won ? 'rgba(46, 204, 113, 0.45)' : 'rgba(231, 76, 60, 0.45)'}`,
                        }}
                      >
                        {rec.won ? 'WIN' : 'LOSS'}
                      </span>
                      <span className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/85">
                        {rec.mode}
                      </span>
                      <span className="text-[11px] text-white/55">
                        {formatTimestamp(rec.playedAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-sky-200 tabular-nums">
                        ⏱ {formatHistoryDuration(rec.durationSec)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : rec.id)}
                        className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 font-display text-[11px] font-bold text-white hover:bg-white/20"
                      >
                        {isExpanded ? 'Hide ▲' : 'Details ▼'}
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-white">
                      <span className="text-white/55">Winner:</span>
                      <span aria-hidden="true">{rec.winnerAvatar}</span>
                      <span className="font-display font-bold text-[#f1c40f]">
                        {rec.winnerName}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                      <span className="text-emerald-300" title="Your captures made">
                        ⚔️ {rec.personalCaptures}
                      </span>
                      <span className="text-rose-300" title="Times you were captured">
                        💥 {rec.personalTimesCaptured}
                      </span>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 overflow-hidden rounded-lg border border-white/10 bg-white/[0.03]">
                      <div
                        className={`grid items-center gap-2 border-b border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[10px] font-semibold text-white/60 ${
                          showPurse
                            ? 'grid-cols-[36px_1fr_44px_46px_54px_44px]'
                            : 'grid-cols-[36px_1fr_46px_50px_58px]'
                        }`}
                      >
                        <div>Rank</div>
                        <div>Seat (0–4)</div>
                        <div className="text-right">%</div>
                        <div className="text-right">Cap</div>
                        <div className="text-right">GotHit</div>
                        {showPurse && <div className="text-right">Purse</div>}
                      </div>

                      <div className="divide-y divide-white/8">
                        {sortedPlayers.map((p) => {
                          const isMe = p.idx === rec.personalSeat;
                          const seatCol = getSeatAccentColor(p.idx, rec.mode);
                          return (
                            <div
                              key={p.idx}
                              className={`grid items-center gap-2 px-2.5 py-1.5 text-[11px] ${
                                showPurse
                                  ? 'grid-cols-[36px_1fr_44px_46px_54px_44px]'
                                  : 'grid-cols-[36px_1fr_46px_50px_58px]'
                              } ${!p.isActive ? 'opacity-45' : ''}`}
                              style={{
                                background: isMe ? 'rgba(0, 212, 255, 0.08)' : 'transparent',
                              }}
                            >
                              <div className="font-mono font-bold text-white/85 tabular-nums">
                                #{p.rank}
                              </div>
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: seatCol }}
                                />
                                <span className="shrink-0" aria-hidden="true">
                                  {p.avatar}
                                </span>
                                <span className="truncate font-semibold text-white">{p.name}</span>
                                {isMe && (
                                  <span className="shrink-0 text-[9px] font-bold text-sky-300">
                                    · You
                                  </span>
                                )}
                                {p.ai && (
                                  <span className="shrink-0 text-[9px] text-white/50">· Bot</span>
                                )}
                              </div>
                              <div className="text-right font-mono text-white/85 tabular-nums">
                                {p.pct}%
                              </div>
                              <div className="text-right font-mono font-bold text-emerald-300 tabular-nums">
                                {p.captures}
                              </div>
                              <div className="text-right font-mono font-bold text-rose-300 tabular-nums">
                                {p.timesCaptured}
                              </div>
                              {showPurse && (
                                <div className="text-right font-mono font-bold text-emerald-400 tabular-nums">
                                  {typeof p.purse === 'number' ? `$${p.purse}` : '—'}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full cursor-pointer rounded-xl bg-[#27ae60] py-2.5 font-display text-sm font-bold text-white hover:bg-[#2ecc71]"
        >
          DONE
        </button>
      </div>
    </div>
  );
};

export const DailyMissionsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const progression = useGameStore((s) => s.progression);
  const claimDailyMissionsChestAction = useGameStore((s) => s.claimDailyMissionsChestAction);
  const refreshDailyMissionsAction = useGameStore((s) => s.refreshDailyMissionsAction);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    refreshDailyMissionsAction();
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [refreshDailyMissionsAction]);

  const todayKey = getLocalDateKey(nowMs);
  useEffect(() => {
    if (progression.dailyMissions?.dateKey !== todayKey) {
      refreshDailyMissionsAction();
    }
  }, [todayKey, progression.dailyMissions?.dateKey, refreshDailyMissionsAction]);

  const missions = progression.dailyMissions;
  const tasks = missions?.tasks ?? [];
  const completedCount = tasks.filter((t) => t.progress >= t.target).length;
  const allComplete = tasks.length > 0 && completedCount === tasks.length;
  const claimedAll = Boolean(missions?.claimedAll);
  const streakCount = progression.dailyStreak?.count ?? 0;
  const streakGems = progression.dailyStreak?.streakCurrency ?? 0;
  const nextRewardGems = BASE_CHEST_GEMS + Math.min(MAX_STREAK_BONUS_GEMS, streakCount * 5);
  const midnightCountdown = formatCooldownHHMMSS(getTimeUntilLocalMidnightMs(nowMs));

  return (
    <div id="modals-backdrop" role="dialog" aria-modal="true" aria-label="Daily Missions">
      <div className="royal-modal-card modal-scroll w-full max-w-[470px] max-h-[90%] space-y-4 overflow-y-auto">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h2 className="royal-modal-title text-2xl">🎯 DAILY MISSIONS</h2>
            <p className="text-[11px] text-white/70">
              Complete all 3 tasks across 5-way local or online matches
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Daily Missions"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/10 font-bold text-white hover:bg-white/20"
          >
            ✕
          </button>
        </div>

        {/* Streak, Streak Gems & Midnight Reset Countdown */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-orange-400/35 bg-orange-500/10 px-2.5 py-2 text-center">
            <div className="text-[10px] font-bold tracking-wide text-orange-200/80 uppercase">
              Daily Streak
            </div>
            <div className="mt-0.5 font-display text-base font-bold text-orange-300 tabular-nums">
              🔥 {streakCount}-Day Streak
            </div>
          </div>

          <div className="rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-2 text-center">
            <div className="text-[10px] font-bold tracking-wide text-cyan-200/80 uppercase">
              Streak Gems
            </div>
            <div className="mt-0.5 font-display text-base font-bold text-cyan-200 tabular-nums">
              💎 {streakGems}
            </div>
          </div>

          <div className="rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-center">
            <div className="text-[10px] font-bold tracking-wide text-white/65 uppercase">
              Resets In
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-amber-200 tabular-nums">
              ⏳ {midnightCountdown}
            </div>
          </div>
        </div>

        {/* 3 Daily Tasks */}
        <div className="space-y-2.5">
          {tasks.map((task) => {
            const done = task.progress >= task.target;
            const pct = Math.min(100, Math.round((task.progress / Math.max(1, task.target)) * 100));
            return (
              <div
                key={task.id}
                className={`rounded-xl border p-3 transition ${
                  done
                    ? 'border-emerald-400/45 bg-emerald-500/10'
                    : 'border-white/15 bg-black/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-white">
                    {task.emoji} {task.title}
                  </span>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${
                      done
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : 'bg-white/10 text-amber-200'
                    }`}
                  >
                    {done ? '✅ Done' : `${task.progress}/${task.target}`}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      background: done
                        ? 'linear-gradient(90deg, #10b981, #34d399)'
                        : 'linear-gradient(90deg, #f59e0b, #f1c40f)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Daily Chest Reward Info + Claim Button */}
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-center text-xs text-amber-100/90">
          Chest Reward: <strong className="text-cyan-200">+{nextRewardGems} 💎 Streak Gems</strong> +{' '}
          <strong className="text-sky-200">
            +1 Bonus Progress ({progression.bonusAdProgress}/{BONUS_ADS_PER_UNLOCK})
          </strong>
        </div>

        <button
          type="button"
          id="claim-missions-chest-btn"
          disabled={!allComplete || claimedAll}
          onClick={() => claimDailyMissionsChestAction()}
          className="min-h-[46px] w-full cursor-pointer rounded-xl font-display text-base font-bold tracking-wide transition disabled:cursor-not-allowed"
          style={{
            background:
              allComplete && !claimedAll
                ? 'linear-gradient(135deg, #f1c40f, #f39c12)'
                : claimedAll
                  ? 'rgba(16, 185, 129, 0.2)'
                  : 'rgba(255, 255, 255, 0.1)',
            color:
              allComplete && !claimedAll
                ? '#0f172a'
                : claimedAll
                  ? '#a7f3d0'
                  : 'rgba(255, 255, 255, 0.55)',
            border:
              allComplete && !claimedAll
                ? '1px solid rgba(254, 240, 138, 0.7)'
                : '1px solid rgba(255, 255, 255, 0.15)',
          }}
        >
          {claimedAll
            ? '✅ Daily Chest Claimed Today!'
            : allComplete
              ? '🎁 Claim Daily Chest'
              : `🎁 Claim Daily Chest (${completedCount}/3)`}
        </button>

        <button
          type="button"
          onClick={onClose}
          className="w-full cursor-pointer rounded-xl border border-white/20 bg-white/10 py-2 font-display text-xs font-bold text-white hover:bg-white/20"
        >
          Close
        </button>
      </div>
    </div>
  );
};

const QUICK_CHAT_PRESETS = [
  'Good move! 👏',
  'Play fast! ⏱️',
  'So lucky! 🍀',
  'Watch out! 🔥',
  'Oops! 😅',
  'Well played! 👍',
];

export const Modals: React.FC = () => {
  const {
    activeModal,
    profileSeatIdx,
    wishSeatIdx,
    prefs,
    progression,
    players,
    winStats,
    gameStarted,
    hasRolled,
    isRolling,
    currentPlayer,
    isTournament,
    isOnline,
    mySeat,
    onlineSeats,
    turnAutoPlay,
    wishSetThisMatch,
    wishRollsRemaining,
    wishUsedThisMatch,
    pendingCoachMove,
    pendingGulMove,
    pendingSaveToken,
    penaltySaveUsedThisMatch,
    incomingWhispers,
    chatMessages,
    whisperModalOpen,
    setActiveModal,
    openWishModal,
    setMatchWish,
    rollLocalDice,
    resumeLocalMatch,
    resolveSaveToken,
    unlockSettingItemAction,
    unlockItemWithGemsAction,
    openWhisperModal,
    updatePrefs,
    updatePlayer,
    resetWinStats,
    confirmCoachSkipMove,
    resolvePenaltySave,
    confirmGulChoice,
    speakPlayerText,
    toggleAiVoiceMute,
    toggleSeatMute,
    playIncomingWhisper,
    dismissIncomingWhisper,
    playVoiceNote,
    triggerAiLine,
    triggerReaction,
    exitMatchToMenu,
    showToast,
  } = useGameStore();

  const [profileMsg, setProfileMsg] = useState('');
  const [wishSeat, setWishSeat] = useState(0);
  const [wishDraft, setWishDraft] = useState<[number, number]>([6, 5]);
  const [tokenGroupFilter, setTokenGroupFilter] = useState<'all' | 'marvel' | 'humans' | 'animals'>('all');
  const [recordingVoice, setRecordingVoice] = useState(() => voiceNoteRecorder.isRecording());
  const customMusicInputRef = React.useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setWishSeat(wishSeatIdx);
    const cur = players[wishSeatIdx]?.wish || [6, 5];
    setWishDraft([cur[0], cur[1]]);
  }, [wishSeatIdx, activeModal]);

  useEffect(() => {
    if (activeModal === 'settings') {
      void preloadRewardedAd('settings_unlock_tokens');
      void preloadRewardedAd('settings_unlock_backgrounds');
      void preloadRewardedAd('settings_unlock_boardLayouts');
      void preloadRewardedAd('settings_unlock_diceLayouts');
    } else if (activeModal === 'paused') {
      void preloadInterstitialAd('timer_resume');
    } else if (activeModal === 'saveToken') {
      void preloadRewardedAd('save_token');
    } else if (activeModal === 'penaltySave') {
      void preloadRewardedAd('penalty_save');
    } else if (activeModal === 'wishChoice') {
      void preloadRewardedAd('wish_set');
      void preloadRewardedAd('wish_roll');
    }
  }, [activeModal]);

  useEffect(() => {
    const unsub = voiceNoteRecorder.subscribe(setRecordingVoice);
    return () => {
      unsub();
    };
  }, []);

  if (!activeModal && !whisperModalOpen) return null;
  if (activeModal === 'lobby') {
    return (
      <>
        <MultiplayerLobbyModal />
        <WhisperComposerModal />
      </>
    );
  }
  if (activeModal === 'chat') {
    return (
      <>
        <ChatDrawerModal />
        <WhisperComposerModal />
      </>
    );
  }
  if (!activeModal && whisperModalOpen) {
    return <WhisperComposerModal />;
  }
  if (activeModal === 'victory') {
    return (
      <>
        <VictoryCelebrationModal />
        <WhisperComposerModal />
      </>
    );
  }

  const close = () => {
    setActiveModal(null);
  };

  if (activeModal === 'history') {
    return <MatchHistoryModal onClose={close} />;
  }
  if (activeModal === 'missions') {
    return <DailyMissionsModal onClose={close} />;
  }

  const handleProfileVoiceRecord = () => {
    void voiceNoteRecorder.toggle();
  };

  const isMirrorMessageModal =
    activeModal === 'profile' ||
    activeModal === 'coachSkip' ||
    activeModal === 'gulPass';

  return (
    <div
      onClick={(e) => {
        if (
          e.target === e.currentTarget &&
          (activeModal === 'profile' || activeModal === 'coachSkip' || activeModal === 'howto' || activeModal === 'music')
        ) {
          close();
        }
      }}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 4000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: isMirrorMessageModal ? 'rgba(0, 0, 0, 0.45)' : 'rgba(0, 0, 0, 0.78)',
        backdropFilter: isMirrorMessageModal ? 'blur(4px)' : 'blur(8px)',
        padding: '16px',
      }}
    >
      <input
        ref={customMusicInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          sfx.unlockAudio();
          const ok = await sfx.setCustomMusicFile(file);
          if (ok) {
            updatePrefs({ musicId: 'custom' });
            showToast('🎵 Custom music loaded!');
          } else {
            showToast('⚠️ Could not decode audio file.');
          }
        }}
      />

      {/* 1. Settings Modal */}
      {activeModal === 'settings' && (
        <div className="royal-modal-card modal-scroll w-full max-w-[460px] max-h-[90vh] space-y-4 overflow-y-auto">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="royal-modal-title text-2xl">⚙️ {translate(prefs.language, 'settings')}</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveModal('missions')}
                className="cursor-pointer rounded-full border border-cyan-400/45 bg-cyan-500/15 px-2.5 py-1 font-display text-xs font-bold tabular-nums text-cyan-200 hover:bg-cyan-500/25"
                title="View Daily Missions & Streak Gems"
              >
                💎 {progression.dailyStreak?.streakCurrency ?? 0}
              </button>
              <button
                type="button"
                onClick={close}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/10 font-bold text-white hover:bg-white/20"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="space-y-3 text-sm">
            {/* Category 1: Board Layouts */}
            {(() => {
              const counts = getCategoryUnlockCounts(progression, 'boardLayouts');
              return (
                <div className="rounded-xl border border-white/12 bg-white/4 p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xs font-bold text-[#f1c40f] uppercase">
                      Board Layouts
                    </span>
                    <span className="text-[11px] font-bold tabular-nums text-white/75">
                      ({counts.unlocked}/{counts.total})
                    </span>
                  </div>
                  <div className="max-h-[156px] space-y-1.5 overflow-y-auto pr-1">
                    {Object.entries(BOARD_THEMES).map(([id, theme]) => {
                      const unlocked = isItemUnlocked(progression, 'boardLayouts', id);
                      const equipped = prefs.boardThemeId === id;
                      return (
                        <div
                          key={id}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                            equipped
                              ? 'border-[#f1c40f] bg-[#f1c40f]/15'
                              : 'border-white/10 bg-black/50'
                          }`}
                        >
                          <span className="truncate text-xs font-semibold text-white">
                            {!unlocked ? '🔒 ' : ''}
                            {theme.name}
                          </span>
                          {unlocked ? (
                            <button
                              type="button"
                              disabled={equipped}
                              onClick={() => updatePrefs({ boardThemeId: id })}
                              className="shrink-0 cursor-pointer rounded-md px-2.5 py-1 font-display text-[11px] font-bold disabled:cursor-default"
                              style={{
                                background: equipped ? '#f1c40f' : 'rgba(255,255,255,0.12)',
                                color: equipped ? '#0f172a' : '#fff',
                              }}
                            >
                              {equipped ? 'Equipped' : 'Use'}
                            </button>
                          ) : (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => unlockSettingItemAction('boardLayouts', id, theme.name, true)}
                                className="cursor-pointer rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-1 font-display text-[11px] font-bold text-amber-200 hover:bg-amber-500/35"
                              >
                                Unlock (Ad)
                              </button>
                              {(() => {
                                const cost = getItemGemCost('boardLayouts', id);
                                const canAfford = (progression.dailyStreak?.streakCurrency ?? 0) >= cost;
                                return (
                                  <button
                                    type="button"
                                    onClick={() => unlockItemWithGemsAction('boardLayouts', id, theme.name, true)}
                                    className={`cursor-pointer rounded-md border px-2 py-1 font-display text-[11px] font-bold tabular-nums transition ${
                                      canAfford
                                        ? 'border-cyan-400/60 bg-cyan-500/25 text-cyan-100 hover:bg-cyan-500/40'
                                        : 'border-cyan-400/25 bg-cyan-500/10 text-cyan-200/60'
                                    }`}
                                  >
                                    💎 {cost}
                                  </button>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Category 2: Dice Layouts */}
            {(() => {
              const counts = getCategoryUnlockCounts(progression, 'diceLayouts');
              return (
                <div className="rounded-xl border border-white/12 bg-white/4 p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xs font-bold text-[#f1c40f] uppercase">
                      Dice Layouts
                    </span>
                    <span className="text-[11px] font-bold tabular-nums text-white/75">
                      ({counts.unlocked}/{counts.total})
                    </span>
                  </div>
                  <div className="max-h-[156px] space-y-1.5 overflow-y-auto pr-1">
                    {Object.entries(DICE_STYLES).map(([id, ds]) => {
                      const unlocked = isItemUnlocked(progression, 'diceLayouts', id);
                      const equipped = prefs.diceStyle === id;
                      return (
                        <div
                          key={id}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                            equipped
                              ? 'border-[#f1c40f] bg-[#f1c40f]/15'
                              : 'border-white/10 bg-black/50'
                          }`}
                        >
                          <span className="truncate text-xs font-semibold text-white">
                            {!unlocked ? '🔒 ' : ''}
                            {ds.name}
                          </span>
                          {unlocked ? (
                            <button
                              type="button"
                              disabled={equipped}
                              onClick={() => updatePrefs({ diceStyle: id })}
                              className="shrink-0 cursor-pointer rounded-md px-2.5 py-1 font-display text-[11px] font-bold disabled:cursor-default"
                              style={{
                                background: equipped ? '#f1c40f' : 'rgba(255,255,255,0.12)',
                                color: equipped ? '#0f172a' : '#fff',
                              }}
                            >
                              {equipped ? 'Equipped' : 'Use'}
                            </button>
                          ) : (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => unlockSettingItemAction('diceLayouts', id, ds.name, true)}
                                className="cursor-pointer rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-1 font-display text-[11px] font-bold text-amber-200 hover:bg-amber-500/35"
                              >
                                Unlock (Ad)
                              </button>
                              {(() => {
                                const cost = getItemGemCost('diceLayouts', id);
                                const canAfford = (progression.dailyStreak?.streakCurrency ?? 0) >= cost;
                                return (
                                  <button
                                    type="button"
                                    onClick={() => unlockItemWithGemsAction('diceLayouts', id, ds.name, true)}
                                    className={`cursor-pointer rounded-md border px-2 py-1 font-display text-[11px] font-bold tabular-nums transition ${
                                      canAfford
                                        ? 'border-cyan-400/60 bg-cyan-500/25 text-cyan-100 hover:bg-cyan-500/40'
                                        : 'border-cyan-400/25 bg-cyan-500/10 text-cyan-200/60'
                                    }`}
                                  >
                                    💎 {cost}
                                  </button>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Category 3: Token Skins */}
            {(() => {
              const counts = getCategoryUnlockCounts(progression, 'tokens');
              const equipToken = (nextStyle: TokenStyleId) => {
                updatePrefs({ tokenStyle: nextStyle });
                const previewChar = resolveCharacterId(nextStyle, 0);
                if (previewChar) {
                  const g = resolveCharacterGender(prefs.tokenGenderMode, players[0]?.gender);
                  sfx.playCharacterAction(previewChar, g, 'preview');
                } else {
                  sfx.play('move', 0.8);
                }
              };
              return (
                <div className="rounded-xl border border-white/12 bg-white/4 p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xs font-bold text-[#f1c40f] uppercase">
                      Tokens (Marvel, 3D Heroes, Animals &amp; SFX)
                    </span>
                    <span className="text-[11px] font-bold tabular-nums text-white/75">
                      ({counts.unlocked}/{counts.total})
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {([
                      { id: 'all', label: 'All' },
                      { id: 'marvel', label: '🦸 Marvel' },
                      { id: 'humans', label: '🧍 Heroes' },
                      { id: 'animals', label: '🐾 Animals' },
                    ] as const).map((tab) => {
                      const active = tokenGroupFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setTokenGroupFilter(tab.id)}
                          className="cursor-pointer rounded-md border px-2 py-0.5 font-display text-[10px] font-bold transition-colors"
                          style={{
                            borderColor: active ? '#f1c40f' : 'rgba(255,255,255,0.16)',
                            background: active ? 'rgba(241,196,15,0.22)' : 'rgba(255,255,255,0.05)',
                            color: active ? '#f1c40f' : 'rgba(255,255,255,0.82)',
                          }}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="max-h-[175px] space-y-1.5 overflow-y-auto pr-1">
                    {TOKEN_STYLE_OPTIONS.filter(
                      (opt) => tokenGroupFilter === 'all' || opt.group === tokenGroupFilter || opt.value === 'default',
                    ).map((opt) => {
                      const unlocked = isItemUnlocked(progression, 'tokens', opt.value);
                      const equipped = (prefs.tokenStyle ?? 'default') === opt.value;
                      return (
                        <div
                          key={opt.value}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                            equipped
                              ? 'border-[#f1c40f] bg-[#f1c40f]/15'
                              : 'border-white/10 bg-black/50'
                          }`}
                        >
                          <span className="truncate text-xs font-semibold text-white">
                            {!unlocked ? '🔒 ' : ''}
                            {opt.label}
                          </span>
                          {unlocked ? (
                            <button
                              type="button"
                              disabled={equipped}
                              onClick={() => equipToken(opt.value)}
                              className="shrink-0 cursor-pointer rounded-md px-2.5 py-1 font-display text-[11px] font-bold disabled:cursor-default"
                              style={{
                                background: equipped ? '#f1c40f' : 'rgba(255,255,255,0.12)',
                                color: equipped ? '#0f172a' : '#fff',
                              }}
                            >
                              {equipped ? 'Equipped' : 'Use'}
                            </button>
                          ) : (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => unlockSettingItemAction('tokens', opt.value, opt.label, true)}
                                className="cursor-pointer rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-1 font-display text-[11px] font-bold text-amber-200 hover:bg-amber-500/35"
                              >
                                Unlock (Ad)
                              </button>
                              {(() => {
                                const cost = getItemGemCost('tokens', opt.value);
                                const canAfford = (progression.dailyStreak?.streakCurrency ?? 0) >= cost;
                                return (
                                  <button
                                    type="button"
                                    onClick={() => unlockItemWithGemsAction('tokens', opt.value, opt.label, true)}
                                    className={`cursor-pointer rounded-md border px-2 py-1 font-display text-[11px] font-bold tabular-nums transition ${
                                      canAfford
                                        ? 'border-cyan-400/60 bg-cyan-500/25 text-cyan-100 hover:bg-cyan-500/40'
                                        : 'border-cyan-400/25 bg-cyan-500/10 text-cyan-200/60'
                                    }`}
                                  >
                                    💎 {cost}
                                  </button>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[11px] leading-snug text-white/70">
                    {(TOKEN_STYLE_OPTIONS.find((o) => o.value === (prefs.tokenStyle ?? 'default')) || TOKEN_STYLE_OPTIONS[0]).desc}
                  </p>

                  {(prefs.tokenStyle ?? 'default') !== 'default' && (
                    <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 p-2">
                      {prefs.tokenStyle !== 'animal_mix' && !isAnimalCharacter(prefs.tokenStyle) ? (
                        <>
                          <span className="mr-1 font-display text-[11px] font-bold text-white/80 uppercase">
                            Mode:
                          </span>
                          {([
                            { id: 'auto', label: 'Auto' },
                            { id: 'girl', label: 'Girl' },
                            { id: 'boy', label: 'Boy' },
                          ] as const).map((gm) => {
                            const active = (prefs.tokenGenderMode ?? 'auto') === gm.id;
                            return (
                              <button
                                key={gm.id}
                                type="button"
                                onClick={() => {
                                  updatePrefs({ tokenGenderMode: gm.id as TokenGenderMode });
                                  const ch = resolveCharacterId(prefs.tokenStyle, 0);
                                  if (ch) {
                                    const g = resolveCharacterGender(gm.id, players[0]?.gender);
                                    sfx.playCharacterAction(ch, g, 'preview');
                                  }
                                }}
                                className="cursor-pointer rounded-lg border px-2.5 py-1 font-display text-[11px] font-bold transition-colors"
                                style={{
                                  borderColor: active ? '#f1c40f' : 'rgba(255,255,255,0.2)',
                                  background: active ? 'rgba(241,196,15,0.24)' : 'rgba(255,255,255,0.06)',
                                  color: active ? '#f1c40f' : '#ffffff',
                                }}
                              >
                                {gm.label}
                              </button>
                            );
                          })}
                        </>
                      ) : (
                        <span className="font-display text-[11px] font-bold text-[#fbbf24]">
                          🐾 Wild Voice &amp; Gait Active
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const ch = resolveCharacterId(prefs.tokenStyle, 0);
                          if (ch) {
                            const g = resolveCharacterGender(prefs.tokenGenderMode, players[0]?.gender);
                            sfx.playCharacterAction(ch, g, 'preview');
                          }
                        }}
                        className="ml-auto cursor-pointer rounded-lg border border-[#2ecc71]/60 bg-[#2ecc71]/20 px-2.5 py-1 font-display text-[11px] font-bold text-[#7bed9f] hover:bg-[#2ecc71]/30"
                      >
                        🔊 Preview
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Category 4: Board Backgrounds */}
            {(() => {
              const counts = getCategoryUnlockCounts(progression, 'backgrounds');
              return (
                <div className="rounded-xl border border-white/12 bg-white/4 p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xs font-bold text-[#f1c40f] uppercase">
                      Board Backgrounds
                    </span>
                    <span className="text-[11px] font-bold tabular-nums text-white/75">
                      ({counts.unlocked}/{counts.total})
                    </span>
                  </div>
                  <div className="max-h-[156px] space-y-1.5 overflow-y-auto pr-1">
                    {BACKGROUNDS.map((b) => {
                      const unlocked = isItemUnlocked(progression, 'backgrounds', b.id);
                      const equipped = prefs.backgroundId === b.id;
                      return (
                        <div
                          key={b.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                            equipped
                              ? 'border-[#f1c40f] bg-[#f1c40f]/15'
                              : 'border-white/10 bg-black/50'
                          }`}
                        >
                          <span className="truncate text-xs font-semibold text-white">
                            {!unlocked ? '🔒 ' : ''}
                            {b.label}
                          </span>
                          {unlocked ? (
                            <button
                              type="button"
                              disabled={equipped}
                              onClick={() => updatePrefs({ backgroundId: b.id })}
                              className="shrink-0 cursor-pointer rounded-md px-2.5 py-1 font-display text-[11px] font-bold disabled:cursor-default"
                              style={{
                                background: equipped ? '#f1c40f' : 'rgba(255,255,255,0.12)',
                                color: equipped ? '#0f172a' : '#fff',
                              }}
                            >
                              {equipped ? 'Equipped' : 'Use'}
                            </button>
                          ) : (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => unlockSettingItemAction('backgrounds', b.id, b.label, true)}
                                className="cursor-pointer rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-1 font-display text-[11px] font-bold text-amber-200 hover:bg-amber-500/35"
                              >
                                Unlock (Ad)
                              </button>
                              {(() => {
                                const cost = getItemGemCost('backgrounds', b.id);
                                const canAfford = (progression.dailyStreak?.streakCurrency ?? 0) >= cost;
                                return (
                                  <button
                                    type="button"
                                    onClick={() => unlockItemWithGemsAction('backgrounds', b.id, b.label, true)}
                                    className={`cursor-pointer rounded-md border px-2 py-1 font-display text-[11px] font-bold tabular-nums transition ${
                                      canAfford
                                        ? 'border-cyan-400/60 bg-cyan-500/25 text-cyan-100 hover:bg-cyan-500/40'
                                        : 'border-cyan-400/25 bg-cyan-500/10 text-cyan-200/60'
                                    }`}
                                  >
                                    💎 {cost}
                                  </button>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <div>
              <label className="mb-1 block font-display text-xs font-bold text-[#f1c40f] uppercase">
                Language
              </label>
              <select
                value={prefs.language}
                onChange={(e) => updatePrefs({ language: e.target.value })}
                className="w-full rounded-xl border border-white/20 bg-black/80 px-3 py-2.5 text-sm font-semibold text-white"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-display text-xs font-bold text-[#f1c40f] uppercase">
                Turn Timer
              </label>
              <select
                value={prefs.turnTimerEnabled ? prefs.turnTimerDuration : 0}
                onChange={(e) => {
                  const val = Number(e.target.value) as 60 | 90 | 120 | 0;
                  updatePrefs({ turnTimerEnabled: val !== 0, turnTimerDuration: val });
                }}
                className="w-full rounded-xl border border-white/20 bg-black/80 px-3 py-2.5 text-sm font-semibold text-white"
              >
                <option value={60}>60 Seconds</option>
                <option value={90}>90 Seconds</option>
                <option value={120}>120 Seconds</option>
                <option value={0}>Off</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-display text-xs font-bold text-[#f1c40f] uppercase">
                Capture Warning (Compulsory Rule)
              </label>
              <select
                value={prefs.captureWarningMode ?? 'first3'}
                onChange={(e) => {
                  const val = e.target.value as 'first3' | 'always' | 'off';
                  updatePrefs({ captureWarningMode: val });
                }}
                className="w-full rounded-xl border border-white/20 bg-black/80 px-3 py-2.5 text-sm font-semibold text-white"
              >
                <option value="first3">Newcomers (First 3 Matches per Player)</option>
                <option value="always">Always ON</option>
                <option value="off">Off</option>
              </select>
            </div>

            <div>
              <div className="mb-1 flex justify-between font-display text-xs font-bold text-[#f1c40f]">
                <span>3D CAMERA TILT ANGLE</span>
                <span className="tabular-nums">{normalizeCameraTiltDeg(prefs.cameraTilt)}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={55}
                step={1}
                value={normalizeCameraTiltDeg(prefs.cameraTilt)}
                onChange={(e) => updatePrefs({ cameraTilt: Number(e.target.value) })}
                className="w-full accent-[#f1c40f]"
              />
              <div className="mt-1.5 flex gap-1.5">
                {[
                  { label: '0° Flat', deg: 0 },
                  { label: '30° Balanced', deg: 30 },
                  { label: '50° Deep 3D', deg: 50 },
                ].map((preset) => {
                  const active = Math.abs(normalizeCameraTiltDeg(prefs.cameraTilt) - preset.deg) <= 1;
                  return (
                    <button
                      key={preset.deg}
                      type="button"
                      onClick={() => updatePrefs({ cameraTilt: preset.deg })}
                      className="flex-1 cursor-pointer rounded-lg border py-1 font-display text-[11px] font-bold transition-colors"
                      style={{
                        borderColor: active ? '#f1c40f' : 'rgba(255,255,255,0.18)',
                        background: active ? 'rgba(241,196,15,0.22)' : 'rgba(255,255,255,0.06)',
                        color: active ? '#f1c40f' : 'rgba(255,255,255,0.8)',
                      }}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between font-display text-xs font-bold text-[#f1c40f]">
                <span>SFX &amp; VOICE VOLUME</span>
                <span className="tabular-nums">{Math.round(prefs.volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={prefs.volume}
                onChange={(e) => updatePrefs({ volume: Number(e.target.value) })}
                className="w-full accent-[#f1c40f]"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="font-display text-xs font-bold text-[#f1c40f] uppercase">
                  Background Music
                </label>
                {prefs.musicId === 'custom' && (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.unlockAudio();
                      customMusicInputRef.current?.click();
                    }}
                    className="cursor-pointer rounded-md border border-[#f1c40f]/45 bg-[#f1c40f]/15 px-2 py-0.5 font-display text-[10px] font-bold text-[#f1c40f] hover:bg-[#f1c40f]/25"
                  >
                    📁 Change File
                  </button>
                )}
              </div>
              <select
                value={prefs.musicId}
                onChange={(e) => {
                  const val = e.target.value;
                  sfx.unlockAudio();
                  if (val === 'custom') {
                    customMusicInputRef.current?.click();
                    return;
                  }
                  updatePrefs({ musicId: val });
                }}
                className="w-full rounded-xl border border-white/20 bg-black/80 px-3 py-2.5 text-sm font-semibold text-white"
              >
                {MUSIC_TRACKS.map((track) => (
                  <option key={track.id} value={track.id}>
                    {track.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between font-display text-xs font-bold text-[#f1c40f]">
                <span>MUSIC VOLUME</span>
                <span className="tabular-nums">{Math.round((prefs.musicVolume ?? 0.45) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={prefs.musicVolume ?? 0.45}
                onChange={(e) => updatePrefs({ musicVolume: Number(e.target.value) })}
                className="w-full accent-[#f1c40f]"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/15 bg-white/5 px-3 py-2.5">
              <div className="flex flex-col">
                <span className="font-display text-xs font-bold text-white uppercase">
                  AI Speaking Voices
                </span>
                {prefs.mutedSeats.length > 0 && !prefs.aiVoiceMuted && (
                  <button
                    type="button"
                    onClick={() => updatePrefs({ mutedSeats: [] })}
                    className="mt-0.5 cursor-pointer text-left text-[11px] font-semibold text-[#f1c40f] underline"
                  >
                    Unmute {prefs.mutedSeats.length} individually muted AI
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={toggleAiVoiceMute}
                className="cursor-pointer rounded-lg px-3.5 py-1 font-display text-xs font-bold"
                style={{
                  background: prefs.aiVoiceMuted ? '#e74c3c' : '#2ecc71',
                  color: prefs.aiVoiceMuted ? '#fff' : '#000',
                }}
              >
                {prefs.aiVoiceMuted ? '🔇 MUTED' : '🗣️ ON'}
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/15 bg-white/5 px-3 py-2.5">
              <div className="flex flex-col">
                <span className="font-display text-xs font-bold text-white uppercase">
                  Auto-Play Voice Notes
                </span>
                <span className="text-[11px] text-white/65">
                  {prefs.autoPlayVoiceNotes !== false
                    ? 'Plays incoming notes aloud (tap ▶ in chat anytime)'
                    : 'Tap ▶ Play in room chat to listen'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const nextVal = !(prefs.autoPlayVoiceNotes !== false);
                  updatePrefs({ autoPlayVoiceNotes: nextVal });
                  showToast(nextVal ? '🔊 Auto-Play Voice Notes: ON' : '🔇 Auto-Play Voice Notes: OFF');
                }}
                className="cursor-pointer rounded-lg px-3.5 py-1 font-display text-xs font-bold"
                style={{
                  background: prefs.autoPlayVoiceNotes !== false ? '#2ecc71' : 'rgba(255,255,255,0.12)',
                  color: prefs.autoPlayVoiceNotes !== false ? '#000' : '#fff',
                }}
              >
                {prefs.autoPlayVoiceNotes !== false ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/15 bg-white/5 px-3 py-2.5">
              <span className="font-display text-xs font-bold text-white uppercase">
                Auto-Rotate Board Toward Active Seat
              </span>
              <button
                type="button"
                onClick={() => {
                  const nextRotate = !prefs.rotateBoard;
                  updatePrefs({ rotateBoard: nextRotate });
                  showToast(nextRotate ? '🔄 Auto-Rotate Board: ON' : 'Auto-Rotate Board: OFF');
                }}
                className="cursor-pointer rounded-lg px-3.5 py-1 font-display text-xs font-bold"
                style={{
                  background: prefs.rotateBoard ? '#2ecc71' : 'rgba(255,255,255,0.12)',
                  color: prefs.rotateBoard ? '#000' : '#fff',
                }}
              >
                {prefs.rotateBoard ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setActiveModal('howto')}
                className="flex-1 cursor-pointer rounded-xl bg-[#f1c40f] py-3 font-display text-sm font-bold text-black"
              >
                📖 HOW TO PLAY
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('history')}
                className="flex-1 cursor-pointer rounded-xl border border-purple-400/55 bg-purple-500/20 py-3 font-display text-sm font-bold text-purple-100 hover:bg-purple-500/30"
              >
                📜 {translate(prefs.language, 'history')}
              </button>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={resetWinStats}
                className="flex-1 cursor-pointer rounded-xl border border-[#e74c3c]/60 bg-[#e74c3c]/20 py-2.5 font-display text-xs font-bold text-[#ffb3ad]"
              >
                RESET STATS
              </button>
              {useGameStore.getState().screen === 'playing' && (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    exitMatchToMenu();
                  }}
                  className="flex-1 cursor-pointer rounded-xl border border-white/25 bg-white/10 py-2.5 font-display text-xs font-bold text-white"
                >
                  🚪 EXIT MATCH
                </button>
              )}
              <button
                type="button"
                onClick={close}
                className="flex-1 cursor-pointer rounded-xl bg-[#27ae60] py-2.5 font-display text-sm font-bold text-white"
              >
                DONE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Background Music Modal */}
      {activeModal === 'music' && (
        <div className="royal-modal-card w-full max-w-[400px] space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="royal-modal-title text-2xl">🎵 BACKGROUND MUSIC</h2>
            <button
              type="button"
              onClick={close}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/10 font-bold text-white hover:bg-white/20"
            >
              ✕
            </button>
          </div>

          <div className="space-y-2">
            {MUSIC_TRACKS.map((track) => {
              const active = prefs.musicId === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => {
                    sfx.unlockAudio();
                    if (track.id === 'custom') {
                      customMusicInputRef.current?.click();
                      return;
                    }
                    updatePrefs({ musicId: track.id });
                  }}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left font-display text-sm font-bold transition-colors"
                  style={{
                    borderColor: active ? '#f1c40f' : 'rgba(255, 255, 255, 0.16)',
                    background: active ? 'rgba(241, 196, 15, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                    color: active ? '#f1c40f' : '#ffffff',
                  }}
                >
                  <span>{track.label}</span>
                  <span>{active ? '🔊 Active' : track.id === 'custom' ? '📁 Upload' : '▶'}</span>
                </button>
              );
            })}
          </div>

          <div>
            <div className="mb-1 flex justify-between font-display text-xs font-bold text-[#f1c40f]">
              <span>MUSIC VOLUME</span>
              <span className="tabular-nums">{Math.round((prefs.musicVolume ?? 0.45) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={prefs.musicVolume ?? 0.45}
              onChange={(e) => updatePrefs({ musicVolume: Number(e.target.value) })}
              className="w-full accent-[#f1c40f]"
            />
          </div>

          <button
            type="button"
            onClick={close}
            className="w-full cursor-pointer rounded-xl bg-[#27ae60] py-2.5 font-display text-sm font-bold text-white"
          >
            DONE
          </button>
        </div>
      )}

      {/* 3. How To Play Modal */}
      {activeModal === 'howto' && <TutorialModal onClose={close} />}

      {/* 4a. Wish Choice Prompt (Prompt First -> Ad Before Action -> 4-Roll Delay / 1x Per Match) */}
      {activeModal === 'wishChoice' && (() => {
        const seat = wishSeat;
        const player = players[seat];
        const used = !!wishUsedThisMatch[seat];
        const isSet = !!wishSetThisMatch[seat];
        const rollsLeft = wishRollsRemaining[seat] ?? 0;
        const wishPair = player?.wish || [6, 5];
        const isMyRollTurn =
          (isOnline
            ? mySeat === currentPlayer && seat === mySeat
            : currentPlayer === seat && !player?.isAI) &&
          !hasRolled &&
          !isRolling &&
          !turnAutoPlay;
        const canRollWishNow = isSet && !used && rollsLeft === 0 && isMyRollTurn;

        return (
          <div className="royal-modal-card w-full max-w-[420px] space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="royal-modal-title text-2xl">✨ LUCKY WISH</h2>
              <button
                type="button"
                onClick={close}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/10 font-bold text-white"
              >
                ✕
              </button>
            </div>

            <div className="rounded-xl border border-white/15 bg-white/5 p-3 text-xs text-white/85 space-y-1">
              <div className="font-bold text-[#f1c40f]">
                Seat {seat + 1}: {stripSeatTag(player?.name || `Player ${seat + 1}`)}
              </div>
              {used ? (
                <div className="text-slate-300">
                  Your 1x match Wish has already been rolled.
                </div>
              ) : isSet ? (
                <div>
                  Saved Wish:{' '}
                  <strong className="text-[#f1c40f]">
                    {wishPair[0]} + {wishPair[1]}
                  </strong>{' '}
                  •{' '}
                  <span className="tabular-nums">
                    {rollsLeft > 0
                      ? `${rollsLeft} roll${rollsLeft === 1 ? '' : 's'} remaining before Roll unlocks`
                      : 'Countdown complete — ready to roll on your turn!'}
                  </span>
                </div>
              ) : (
                <div>
                  Set any dice pair (except 6 &amp; 6). Once saved, it unlocks after 4 rolls and can be rolled 1x per match.
                </div>
              )}
            </div>

            {used ? (
              <button
                type="button"
                disabled
                className="w-full cursor-not-allowed rounded-xl border border-white/20 bg-white/10 py-3 font-display text-base font-bold text-slate-300"
              >
                🚫 No More Wish
              </button>
            ) : !isSet ? (
              <button
                type="button"
                onClick={() => {
                  void showRewardedAd({
                    placement: 'wish_set',
                    label: 'Set Your Lucky Wish',
                    onAdComplete: () => openWishModal(seat),
                    onAdError: () => showToast('Watch the full ad to set your Wish.'),
                  });
                }}
                className="w-full min-h-[46px] cursor-pointer rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 py-3 font-display text-base font-bold text-slate-950 shadow-lg hover:brightness-105"
              >
                🎬 Set the Wish (Watch Ad)
              </button>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={!canRollWishNow}
                  onClick={() => {
                    void showRewardedAd({
                      placement: 'wish_roll',
                      label: `Roll Lucky Wish (${wishPair[0]} & ${wishPair[1]})`,
                      onAdComplete: () => {
                        setActiveModal(null);
                        if (isOnline) {
                          multiplayerClient.rollDice(true);
                        } else {
                          rollLocalDice(true);
                        }
                      },
                      onAdError: () => showToast('Watch the full ad to roll your Wish.'),
                    });
                  }}
                  className="w-full min-h-[48px] cursor-pointer rounded-xl px-4 py-2.5 font-display text-sm font-bold transition disabled:cursor-not-allowed"
                  style={{
                    background: canRollWishNow
                      ? 'linear-gradient(135deg, #27ae60, #2ecc71)'
                      : 'rgba(255,255,255,0.1)',
                    color: canRollWishNow ? '#052e16' : 'rgba(255,255,255,0.6)',
                    border: canRollWishNow
                      ? '1px solid rgba(110, 231, 183, 0.8)'
                      : '1px solid rgba(255,255,255,0.2)',
                  }}
                >
                  <div>🎲 Roll the Wish (Watch Ad)</div>
                  <div className="text-[11px] font-semibold opacity-90 tabular-nums">
                    {rollsLeft > 0
                      ? `Locked: ${rollsLeft} roll${rollsLeft === 1 ? '' : 's'} remaining`
                      : !isMyRollTurn
                        ? 'Wait for your roll turn'
                        : `Roll ${wishPair[0]} + ${wishPair[1]} now (1x per match)`}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void showRewardedAd({
                      placement: 'wish_set',
                      label: 'Change Lucky Wish',
                      onAdComplete: () => openWishModal(seat),
                      onAdError: () => showToast('Watch the full ad to change your Wish.'),
                    });
                  }}
                  className="w-full min-h-[44px] cursor-pointer rounded-xl border border-amber-400/50 bg-amber-500/15 py-2.5 font-display text-sm font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  ✏️ Change the Wish (Watch Ad) • Resets to 4 rolls
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* 4b. Lucky Wish Picker Modal (Pre-Match Setup OR In-Match Ad-Unlocked Set/Change) */}
      {activeModal === 'wish' && (
        <div className="royal-modal-card w-full max-w-[420px] space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="royal-modal-title text-2xl">✨ SET LUCKY WISH</h2>
            <button
              type="button"
              onClick={close}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/10 font-bold text-white"
            >
              ✕
            </button>
          </div>

          <p className="text-xs text-white/75">
            {gameStarted
              ? 'Choose your 2 dice numbers (6 & 6 blocked). Saving starts a 4-roll countdown before rolling.'
              : "Choose each player's preset dice wish. Double 6 (6, 6) is blocked."}
          </p>

          {!gameStarted ? (
            <select
              value={wishSeat}
              onChange={(e) => {
                const nextSeat = Number(e.target.value);
                setWishSeat(nextSeat);
                const cur = players[nextSeat]?.wish || [6, 5];
                setWishDraft([cur[0], cur[1]]);
              }}
              className="w-full rounded-xl border border-white/20 bg-black/80 px-3 py-2.5 text-sm font-semibold text-white"
            >
              {players.map((p, i) => (
                <option key={i} value={i}>
                  Seat {i + 1}: {stripSeatTag(p.name)} ({p.wish.join(' + ')})
                </option>
              ))}
            </select>
          ) : (
            <div className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-[#f1c40f]">
              Seat {wishSeat + 1}: {stripSeatTag(players[wishSeat]?.name || '')}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            {[0, 1].map((dieIdx) => (
              <div key={dieIdx} className="space-y-1.5">
                <span className="font-display text-xs font-bold text-[#f1c40f]">
                  DIE {dieIdx + 1}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[1, 2, 3, 4, 5, 6].map((n) => {
                    const active = gameStarted
                      ? wishDraft[dieIdx] === n
                      : players[wishSeat]?.wish[dieIdx] === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          const base = gameStarted
                            ? wishDraft
                            : (players[wishSeat]?.wish || [6, 5]);
                          const cur = [...base] as [number, number];
                          cur[dieIdx] = n;
                          if (cur[0] === 6 && cur[1] === 6) {
                            cur[1] = 5;
                            showToast('(6, 6) not allowed — adjusted to (6, 5)');
                          }
                          if (gameStarted) {
                            setWishDraft(cur);
                          } else {
                            updatePlayer(wishSeat, { wish: cur });
                          }
                        }}
                        className="h-10 cursor-pointer rounded-xl font-display text-base font-bold"
                        style={{
                          background: active ? '#f1c40f' : 'rgba(255,255,255,0.08)',
                          color: active ? '#000' : '#fff',
                          border: active ? '2px solid #fff' : '1px solid rgba(255,255,255,0.18)',
                        }}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (gameStarted) {
                setMatchWish(wishSeat, wishDraft);
              } else {
                close();
              }
            }}
            className="w-full cursor-pointer rounded-xl bg-[#27ae60] py-3 font-display text-base font-bold text-white"
          >
            {gameStarted ? 'SAVE WISH (4-ROLL DELAY)' : 'CONFIRM WISH'}
          </button>
        </div>
      )}

      {/* 5. Seat Profile / Chat / Voice (Crystal Mirror-Glass Window) */}
      {activeModal === 'profile' && profileSeatIdx !== null && (() => {
        const seatPlayer = players[profileSeatIdx];
        const isHumanSeat = !seatPlayer?.isAI;
        const isMyProfile = isOnline && mySeat === profileSeatIdx;
        const isSeatLocallyMuted = prefs.mutedSeats.includes(profileSeatIdx);

        return (
          <div className="mirror-message-card w-full max-w-[400px] space-y-4">
            <div className="flex items-center justify-between border-b border-white/35 pb-3">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/55 text-xl"
                  style={{ backgroundColor: getPlayerColor(profileSeatIdx, isTournament) }}
                >
                  {seatPlayer?.icon || '🤴'}
                </span>
                <div>
                  <h2
                    className="flex items-center gap-2 font-display text-xl font-bold text-white"
                    style={{
                      textShadow: '0 2px 6px rgba(0, 0, 0, 0.98)',
                    }}
                  >
                    <span>{stripSeatTag(seatPlayer?.name || '')}</span>
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                className="mirror-glass-btn flex h-9 w-9 cursor-pointer items-center justify-center rounded-full font-bold text-white"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!profileMsg.trim()) return;
                if (isOnline) {
                  multiplayerClient.sendChat(profileMsg.trim());
                } else {
                  speakPlayerText(profileSeatIdx, profileMsg.trim());
                }
                setProfileMsg('');
                close();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                maxLength={80}
                value={profileMsg}
                onChange={(e) => setProfileMsg(e.target.value)}
                placeholder="Say something..."
                className="mirror-glass-input flex-1 rounded-xl px-3 py-2.5 text-sm outline-none"
              />
              <button
                type="submit"
                className="cursor-pointer rounded-xl border border-white/70 bg-[#f1c40f]/90 px-4 font-display text-sm font-bold text-black shadow-md hover:bg-[#f1c40f]"
                style={{ textShadow: 'none' }}
              >
                SEND
              </button>
            </form>

            {/* Ludo-style 1-Tap Quick-Chat Presets */}
            <div className="grid grid-cols-3 gap-1.5">
              {QUICK_CHAT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    if (isOnline) {
                      multiplayerClient.sendChat(preset);
                    } else {
                      speakPlayerText(profileSeatIdx, preset);
                    }
                    close();
                  }}
                  className="mirror-glass-btn cursor-pointer truncate rounded-lg px-2 py-2 text-xs font-bold text-white hover:border-[#f1c40f]"
                >
                  {preset}
                </button>
              ))}
            </div>

            {seatPlayer?.isAI && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => toggleSeatMute(profileSeatIdx)}
                  className="mirror-glass-btn cursor-pointer rounded-xl py-2.5 font-display text-xs font-bold text-white"
                  style={{
                    background: isSeatLocallyMuted
                      ? 'rgba(231, 76, 60, 0.45)'
                      : 'rgba(0, 0, 0, 0.24)',
                  }}
                >
                  {isSeatLocallyMuted ? '🔊 UNMUTE THIS AI' : '🔇 MUTE THIS AI'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerAiLine(profileSeatIdx, 'banter');
                    close();
                  }}
                  className="mirror-glass-btn cursor-pointer rounded-xl border-[#f1c40f]/75 bg-[#f1c40f]/25 py-2.5 font-display text-xs font-bold text-[#ffe57f]"
                >
                  🗣️ SPEAK NOW
                </button>
              </div>
            )}

            {/* Per-Player Mute Button for Remote Online Human Players */}
            {isOnline && isHumanSeat && !isMyProfile && (
              <button
                type="button"
                onClick={() => toggleSeatMute(profileSeatIdx)}
                className="mirror-glass-btn w-full cursor-pointer rounded-xl py-2 font-display text-xs font-bold text-white"
                style={{
                  background: isSeatLocallyMuted
                    ? 'rgba(231, 76, 60, 0.55)'
                    : 'rgba(255, 255, 255, 0.1)',
                }}
              >
                {isSeatLocallyMuted ? '🔊 UNMUTE PLAYER' : '🔇 MUTE PLAYER'}
              </button>
            )}

            {isOnline && (
              <button
                type="button"
                onClick={handleProfileVoiceRecord}
                className="mirror-glass-btn w-full cursor-pointer rounded-xl py-2.5 font-display text-sm font-bold text-white"
                style={{ background: recordingVoice ? 'rgba(231, 76, 60, 0.78)' : 'rgba(0, 0, 0, 0.24)' }}
              >
                {recordingVoice ? '⏹️ STOP & SEND VOICE MSG' : '🎤 VOICE MSG (ALL)'}
              </button>
            )}

            {isOnline && (() => {
              const recentVoice = chatMessages
                .filter((m) => !!m.audioData && m.kind !== 'whisper_in' && m.kind !== 'whisper_out')
                .slice(-3)
                .reverse();
              if (recentVoice.length === 0) return null;
              return (
                <div className="space-y-1.5 rounded-xl border border-white/25 bg-black/25 p-2.5">
                  <div className="font-display text-[10px] font-bold text-[#86efac] uppercase">
                    🎤 Recent Voice Notes
                  </div>
                  <div className="flex flex-col gap-1">
                    {recentVoice.map((vn) => (
                      <div key={vn.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-white">
                          {stripSeatTag(vn.sender)} ({vn.duration || 2}s)
                        </span>
                        <button
                          type="button"
                          onClick={() => playVoiceNote(vn.id)}
                          className="cursor-pointer rounded-full border border-[#86efac] bg-[#166534] px-2.5 py-0.5 text-[11px] font-bold text-white hover:bg-[#15803d]"
                        >
                          ▶ Play
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Private Targeted Whisper Controls (Remote Human Seats in Online Multiplayer Only) */}
            {isOnline && isHumanSeat && !isMyProfile && (() => {
              const incomingFromSeat = incomingWhispers[profileSeatIdx];
              const isRemoteConnected = !!onlineSeats[profileSeatIdx]?.connected;
              return (
                <div className="space-y-2 rounded-2xl border border-[#c084fc]/60 bg-[#581c87]/30 p-3">
                  {incomingFromSeat && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => playIncomingWhisper(profileSeatIdx)}
                        className="flex-1 cursor-pointer rounded-xl border border-[#e9d5ff] bg-[#7e22ce] py-2 font-display text-xs font-bold text-white shadow hover:bg-[#9333ea]"
                      >
                        🔊 PLAY UNHEARD WHISPER ({incomingFromSeat.duration}s)
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissIncomingWhisper(profileSeatIdx)}
                        className="cursor-pointer rounded-xl border border-white/30 bg-black/35 px-2.5 py-2 text-xs font-bold text-white"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!isRemoteConnected}
                    onClick={() => openWhisperModal([profileSeatIdx])}
                    className="w-full cursor-pointer rounded-xl border border-[#d8b4fe]/75 bg-[#7e22ce]/70 py-2.5 font-display text-xs font-bold text-white hover:bg-[#9333ea] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    🤫 Whisper
                  </button>
                </div>
              );
            })()}

            <div className="grid grid-cols-5 gap-2">
              {['😂', '🔥', '👍', '😡', '👑', '🎲', '⚔️', '😭', '👏', '😈'].map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    if (isOnline) multiplayerClient.sendReaction(em);
                    else triggerReaction(profileSeatIdx, em);
                    close();
                  }}
                  className="mirror-glass-btn flex h-11 w-full cursor-pointer items-center justify-center rounded-xl text-2xl"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        );
      })()}

      {/* 6. Coach Skip Capture Confirmation (Crystal Mirror-Glass Window) */}
      {activeModal === 'coachSkip' && !turnAutoPlay && (
        <div className="mirror-message-card w-full max-w-[400px] space-y-4 text-center">
          <div className="text-4xl">⚠️</div>
          <h2 className="royal-modal-title text-xl">CAPTURE OPPORTUNITY!</h2>
          <p className="text-xs font-semibold leading-relaxed text-white">
            Compulsory capture rule: if you finish your turn without meeting an available capture on the open track, every non-capturing candidate token returns to base!
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={turnAutoPlay}
              onClick={close}
              className="cursor-pointer rounded-xl border border-white/65 bg-[#27ae60]/80 py-3 font-display text-sm font-bold text-white shadow-md hover:bg-[#27ae60]"
            >
              GO BACK &amp; CAPTURE
            </button>
            <button
              type="button"
              disabled={turnAutoPlay}
              onClick={() => {
                const st = useGameStore.getState();
                const pending = st.pendingCoachMove;
                confirmCoachSkipMove();
                if (st.isOnline && pending) {
                  multiplayerClient.movePawn(pending.pawnIdx, pending.steps, pending.dieIdx);
                }
              }}
              className="mirror-glass-btn cursor-pointer rounded-xl border-[#ffb3ad] bg-[#e74c3c]/45 py-3 font-display text-sm font-bold text-white"
            >
              MOVE ANYWAY
            </button>
          </div>
        </div>
      )}

      {/* 6b. Missed-Capture Penalty Protection (Match 4+, 2x per Match, VS AI & Private Online) */}
      {activeModal === 'penaltySave' && !turnAutoPlay && pendingCoachMove && (() => {
        const seatIdx = isOnline && mySeat !== null ? mySeat : currentPlayer;
        const used = penaltySaveUsedThisMatch[seatIdx] ?? 0;
        const remainingSaves = Math.max(0, 2 - used);
        return (
          <div className="royal-modal-card w-full max-w-[410px] space-y-4 text-center">
            <div className="flex items-center justify-between">
              <span className="rounded-lg border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 font-display text-xs font-bold text-amber-200">
                Penalty Protection
              </span>
              <span className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1 font-display text-xs font-bold tabular-nums text-emerald-200">
                Saves Left This Match: {remainingSaves} / 2
              </span>
            </div>
            <div className="text-4xl">🛡️</div>
            <h2 className="royal-modal-title text-xl">MISSED-CAPTURE PENALTY!</h2>
            <p className="text-xs font-semibold leading-relaxed text-white/85">
              A compulsory capture is available on the track. Playing this move will trigger a missed-capture penalty sending your candidate token(s) back to base!
            </p>
            <div className="grid grid-cols-1 gap-2.5 pt-1">
              <button
                type="button"
                id="penalty-save-ad-btn"
                disabled={turnAutoPlay || remainingSaves <= 0}
                onClick={() => {
                  void showRewardedAd({
                    placement: 'penalty_save',
                    label: 'Save Yourself from Capture Penalty',
                    onAdComplete: () => resolvePenaltySave('save'),
                    onAdError: () => showToast('Ad closed early — penalty not saved.'),
                  });
                }}
                className="w-full min-h-[48px] cursor-pointer rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 py-3 font-display text-base font-bold text-slate-950 shadow-lg hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
              >
                🎬 Watch Ad &amp; Save Yourself
              </button>
              <button
                type="button"
                id="accept-penalty-btn"
                disabled={turnAutoPlay}
                onClick={() => {
                  const st = useGameStore.getState();
                  const pending = st.pendingCoachMove;
                  resolvePenaltySave('accept');
                  if (
                    st.isOnline &&
                    pending &&
                    !st.matchOver &&
                    st.mySeat === st.currentPlayer &&
                    st.hasRolled &&
                    !st.turnAutoPlay
                  ) {
                    multiplayerClient.movePawn(pending.pawnIdx, pending.steps, pending.dieIdx);
                  }
                }}
                className="w-full min-h-[42px] cursor-pointer rounded-xl border border-rose-400/50 bg-rose-500/25 py-2.5 font-display text-sm font-bold text-rose-100 hover:bg-rose-500/40"
              >
                Accept Penalty
              </button>
            </div>
          </div>
        );
      })()}

      {/* 7. Gul or Pass Choice (Crystal Mirror-Glass Window) */}
      {activeModal === 'gulPass' && pendingGulMove && !turnAutoPlay && (
        <div className="mirror-message-card w-full max-w-[400px] space-y-4 text-center">
          <div className="text-4xl">👑</div>
          <h2 className="royal-modal-title text-2xl">GUL OR PASS?</h2>
          <p className="text-xs font-semibold leading-relaxed text-white">
            Your lone token reached Centre Home (Gul)! Choose <strong>GUL (ENTER)</strong> for a bonus turn, or <strong>PASS</strong> to keep it on your home path.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={turnAutoPlay}
              onClick={() => {
                if (useGameStore.getState().turnAutoPlay) return;
                if (isOnline) {
                  setActiveModal(null);
                  multiplayerClient.submitGulChoice('gul');
                } else {
                  confirmGulChoice('gul');
                }
              }}
              className="cursor-pointer rounded-xl border border-white/75 bg-[#f1c40f]/90 py-3 font-display text-base font-bold text-black shadow-md hover:bg-[#f1c40f]"
              style={{ textShadow: 'none' }}
            >
              GUL (ENTER)
            </button>
            <button
              type="button"
              disabled={turnAutoPlay}
              onClick={() => {
                if (useGameStore.getState().turnAutoPlay) return;
                if (isOnline) {
                  setActiveModal(null);
                  multiplayerClient.submitGulChoice('pass');
                } else {
                  confirmGulChoice('pass');
                }
              }}
              className="mirror-glass-btn cursor-pointer rounded-xl py-3 font-display text-base font-bold text-white"
            >
              PASS
            </button>
          </div>
        </div>
      )}

      {/* 8. Tournament Rules Modal (Coming Soon Preview) */}
      {activeModal === 'tournamentRules' && (
        <div className="royal-modal-card w-full max-w-[440px] space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="royal-modal-title text-2xl">🏆 {translate(prefs.language, 'tourney_rules_title')}</h2>
              <span className="rounded-md border border-[#f1c40f]/55 bg-[#f1c40f]/20 px-2 py-0.5 font-display text-[11px] font-bold tracking-wider text-[#f1c40f] uppercase">
                Coming Soon
              </span>
            </div>
            <button
              type="button"
              onClick={close}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/10 font-bold text-white"
            >
              ✕
            </button>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="rounded-xl border border-white/15 bg-white/5 p-3">
              <div className="font-display text-sm font-bold text-[#f1c40f]">
                {translate(prefs.language, 'fee_title')}
              </div>
              <div className="mt-1 text-white/75">{translate(prefs.language, 'fee_desc')}</div>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/5 p-3">
              <div className="font-display text-sm font-bold text-[#2ecc71]">
                {translate(prefs.language, 'reward_title')}
              </div>
              <div className="mt-1 text-white/75">{translate(prefs.language, 'reward_desc')}</div>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/5 p-3">
              <div className="font-display text-sm font-bold text-[#00d4ff]">
                {translate(prefs.language, 'm100_title')} / {translate(prefs.language, 'm1000_title')}
              </div>
              <div className="mt-1 text-white/75">Bonus rewards unlocked at 100 &amp; 1,000 lifetime wins.</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              showToast('🏆 Tournament Mode is Coming Soon!');
              close();
            }}
            className="w-full cursor-pointer rounded-xl border border-[#f1c40f]/45 bg-[#f1c40f]/15 py-3 font-display text-base font-bold text-[#f1c40f] hover:bg-[#f1c40f]/25"
          >
            🔒 COMING SOON — STAY TUNED
          </button>
        </div>
      )}

      {/* 9. Local / VS Bot Game Paused Modal (Disabled Online) */}
      {activeModal === 'paused' && !isOnline && (
        <div className="royal-modal-card w-full max-w-[390px] space-y-4 text-center">
          <div className="text-4xl">⏸️</div>
          <h2 className="royal-modal-title text-2xl">GAME PAUSED</h2>
          <p className="text-sm text-white/80">
            Gameplay, animations, and the turn countdown timer are paused.
          </p>
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              id="resume-match-btn"
              onClick={() => {
                void showInterstitialAd({
                  placement: 'timer_resume',
                  label: 'Resuming Match',
                  onAdComplete: () => resumeLocalMatch(),
                  onAdError: () => resumeLocalMatch(),
                });
              }}
              className="w-full min-h-[46px] cursor-pointer rounded-xl bg-gradient-to-r from-emerald-500 to-green-400 py-3 font-display text-base font-bold text-slate-950 shadow-lg hover:brightness-105"
            >
              ▶ RESUME MATCH
            </button>
            <button
              type="button"
              onClick={exitMatchToMenu}
              className="w-full min-h-[42px] cursor-pointer rounded-xl border border-white/25 bg-white/10 py-2.5 font-display text-sm font-bold text-white hover:bg-white/20"
            >
              Exit to Main Menu
            </button>
          </div>
        </div>
      )}

      {/* 10. Local / VS Bot 1x Save Token Prompt (Disabled Online) */}
      {activeModal === 'saveToken' && !isOnline && pendingSaveToken && (
        <div className="royal-modal-card w-full max-w-[410px] space-y-4 text-center">
          <div className="flex items-center justify-between">
            <span className="rounded-lg border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 font-display text-xs font-bold text-amber-200">
              1x Match Shield
            </span>
            <span className="rounded-lg border border-rose-400/50 bg-rose-500/20 px-2.5 py-1 font-display text-xs font-bold tabular-nums text-rose-200">
              ⏳ {pendingSaveToken.secondsLeft}s
            </span>
          </div>
          <div className="text-4xl">🛡️</div>
          <h2 className="royal-modal-title text-2xl">SAVE YOUR TOKEN?</h2>
          <p className="text-sm text-white/85 leading-relaxed">
            <strong>{pendingSaveToken.victimName}</strong>&apos;s token is about to be captured! Watch a short ad to protect it from returning to base (1x per match).
          </p>
          <div className="grid grid-cols-1 gap-2.5 pt-1">
            <button
              type="button"
              id="save-token-ad-btn"
              onClick={() => {
                void showRewardedAd({
                  placement: 'save_token',
                  label: `Save ${pendingSaveToken.victimName}'s Token`,
                  onAdComplete: () => resolveSaveToken('save'),
                  onAdError: () => {
                    showToast('Ad closed early — token not saved.');
                    resolveSaveToken('accept');
                  },
                });
              }}
              className="w-full min-h-[48px] cursor-pointer rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 py-3 font-display text-base font-bold text-slate-950 shadow-lg hover:brightness-105"
            >
              🎬 Save Token (Watch Ad)
            </button>
            <button
              type="button"
              id="accept-capture-btn"
              onClick={() => resolveSaveToken('accept')}
              className="w-full min-h-[42px] cursor-pointer rounded-xl border border-white/25 bg-white/10 py-2.5 font-display text-sm font-bold text-white hover:bg-white/20"
            >
              Accept Capture
            </button>
          </div>
        </div>
      )}

      <WhisperComposerModal />
    </div>
  );
};
