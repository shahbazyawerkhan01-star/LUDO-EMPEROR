import React, { useEffect, useState } from 'react';
import {
  getCharacterMeta,
  isAnimalCharacter,
  resolveCharacterGender,
  resolveCharacterId,
  TOKEN_STYLE_OPTIONS,
} from '../game/characterTokens';
import {
  BACKGROUNDS,
  BOARD_THEMES,
  DEFAULT_ENVIRONMENT_ID,
  DICE_STYLES,
  getPlayerColor,
  stripSeatTag,
} from '../game/rules';
import { MUSIC_TRACKS, sfx } from '../game/sfx';
import { LANGUAGE_OPTIONS, translate } from '../i18n';
import { voiceNoteRecorder } from '../network/audioCapture';
import { multiplayerClient } from '../network/multiplayerClient';
import { normalizeCameraTiltDeg, type TokenGenderMode, type TokenStyleId } from '../sdk/runSdk';
import {
  isInterstitialAdsEnabled,
  isRewardedAdsEnabled,
  preloadInterstitialAd,
  preloadRewardedAd,
  showInterstitialAd,
  showRewardedAd,
} from '../sdk/adService';
import {
  BONUS_ADS_PER_UNLOCK,
  formatCooldownHHMMSS,
  getCategoryUnlockCounts,
  getDailyChestPreview,
  getDailyRewardStatus,
  getItemGemCost,
  getLocalDateKey,
  getMissionGemReward,
  getTimeUntilLocalMidnightMs,
  isGemsOnlyItem,
  isItemUnlocked,
  type UnlockCategory,
  WISH_GEM_COST,
} from '../sdk/progression';
import {
  describeAdaptivePlaystyle,
  hasAiAdaptiveTrainedFile,
} from '../state/aiAdaptiveProfile';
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
import { PrivacySafetyModal, ReportPlayerModal } from './PrivacySafetyModal';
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
    <div
      id="modals-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Match History"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="royal-modal-card modal-scroll w-full max-w-[600px] max-h-[90%] space-y-4 overflow-y-auto">
        <div className="flex items-center justify-between gap-2 border-b border-[#0297DE]/25 pb-3">
          <div>
            <h2 className="royal-modal-title text-2xl">📜 {translate(lang, 'history')}</h2>
            <p className="text-[11px] text-[#94a3b8]">{translate(lang, 'historyD')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Match History"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#0297DE]/40 bg-[#05121d] font-bold text-[#f8fafc] transition-colors hover:border-[#38bdf8] hover:bg-[#081f30]"
          >
            ✕
          </button>
        </div>

        <div className="rounded-lg border border-[#0297DE]/35 bg-[#05121d]/90 px-3 py-1.5 text-[11px] font-semibold text-[#38bdf8]">
          CASUAL — Casual Match History (Unverified) • Local device records &amp; virtual scores only.
        </div>

        {/* Career Summary Grid */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-[#0297DE]/25 bg-[#05121d]/90 px-3 py-2">
            <div className="text-[10px] font-semibold tracking-wider text-[#94a3b8] uppercase">
              Total Games
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-[#f8fafc] tabular-nums">
              {summary.totalGames}
            </div>
          </div>

          <div className="rounded-xl border border-[#0297DE]/45 bg-[#081f30]/90 px-3 py-2">
            <div className="text-[10px] font-semibold tracking-wider text-[#38bdf8] uppercase">
              Wins / Losses
            </div>
            <div className="mt-0.5 font-mono text-base font-bold text-[#f8fafc] tabular-nums">
              <span className="text-[#00ff66]">{summary.wins}W</span>
              <span className="mx-1 text-[#94a3b8]/60">/</span>
              <span className="text-[#ff8866]">{summary.losses}L</span>
              <span className="ml-1.5 text-xs text-[#38bdf8]">({summary.winRatePct}%)</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#0297DE]/25 bg-[#05121d]/90 px-3 py-2">
            <div className="text-[10px] font-semibold tracking-wider text-[#94a3b8] uppercase">
              Captures Made
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-[#38bdf8] tabular-nums">
              ⚔️ {summary.totalCapturesMade}
            </div>
          </div>

          <div className="rounded-xl border border-[#0297DE]/25 bg-[#05121d]/90 px-3 py-2">
            <div className="text-[10px] font-semibold tracking-wider text-[#94a3b8] uppercase">
              Times Captured
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-[#FC734D] tabular-nums">
              💥 {summary.totalTimesCaptured}
            </div>
          </div>

          <div className="rounded-xl border border-[#0297DE]/25 bg-[#05121d]/90 px-3 py-2">
            <div className="text-[10px] font-semibold tracking-wider text-[#94a3b8] uppercase">
              Fastest Match
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-[#38bdf8] tabular-nums">
              {formatHistoryDuration(summary.minDurationSec)}
            </div>
          </div>

          <div className="rounded-xl border border-[#0297DE]/25 bg-[#05121d]/90 px-3 py-2">
            <div className="text-[10px] font-semibold tracking-wider text-[#94a3b8] uppercase">
              Longest Match
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-[#ffb703] tabular-nums">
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
                    borderColor: active ? '#0297DE' : 'rgba(2, 151, 222, 0.25)',
                    background: active ? 'rgba(2, 151, 222, 0.24)' : 'rgba(5, 18, 29, 0.85)',
                    color: active ? '#38bdf8' : '#f8fafc',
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
                  className="cursor-pointer rounded-lg border border-[#FC734D]/50 bg-[#FC734D]/15 px-2.5 py-1.5 font-display text-xs font-bold text-[#ff8866] hover:bg-[#FC734D]/25"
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
                    className="cursor-pointer rounded-lg border border-[#FC734D] bg-[#FC734D] px-2.5 py-1.5 font-display text-xs font-bold text-[#02070A] hover:bg-[#ff8866]"
                  >
                    Confirm Clear?
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="cursor-pointer rounded-lg border border-[#0297DE]/35 bg-[#05121d] px-2.5 py-1.5 font-display text-xs font-bold text-[#f8fafc] hover:bg-[#081f30]"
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
          <div className="rounded-xl border border-dashed border-[#0297DE]/35 bg-[#05121d]/70 px-4 py-8 text-center">
            <div className="text-3xl leading-none" aria-hidden="true">
              🎲
            </div>
            <div className="mt-2 font-display text-sm font-bold text-[#f8fafc]">
              {records.length === 0 ? 'No Completed Matches Yet' : 'No Matches Under This Filter'}
            </div>
            <p className="mt-1 text-xs text-[#94a3b8]">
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
                  className="rounded-xl border border-[#0297DE]/25 bg-[#02070A]/85 p-3 transition-colors"
                  style={{
                    borderLeftWidth: '4px',
                    borderLeftColor: rec.won ? '#00ff66' : '#FC734D',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="rounded-md px-2 py-0.5 font-display text-[11px] font-bold uppercase"
                        style={{
                          background: rec.won
                            ? 'rgba(0, 255, 102, 0.14)'
                            : 'rgba(252, 115, 77, 0.18)',
                          color: rec.won ? '#00ff66' : '#ff8866',
                          border: `1px solid ${rec.won ? 'rgba(0, 255, 102, 0.45)' : 'rgba(252, 115, 77, 0.5)'}`,
                        }}
                      >
                        {rec.won ? 'WIN' : 'LOSS'}
                      </span>
                      <span className="rounded-md border border-[#0297DE]/30 bg-[#05121d] px-2 py-0.5 text-[11px] font-semibold text-[#f8fafc]">
                        {rec.mode}
                      </span>
                      <span className="text-[11px] text-[#94a3b8]">
                        {formatTimestamp(rec.playedAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#38bdf8] tabular-nums">
                        ⏱ {formatHistoryDuration(rec.durationSec)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : rec.id)}
                        className="cursor-pointer rounded-lg border border-[#0297DE]/40 bg-[#05121d] px-2.5 py-1 font-display text-[11px] font-bold text-[#f8fafc] hover:border-[#38bdf8] hover:bg-[#081f30]"
                      >
                        {isExpanded ? 'Hide ▲' : 'Details ▼'}
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-[#f8fafc]">
                      <span className="text-[#94a3b8]">Winner:</span>
                      <span aria-hidden="true">{rec.winnerAvatar}</span>
                      <span className="font-display font-bold text-[#FC734D]">
                        {rec.winnerName}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                      <span className="text-[#38bdf8]" title="Your captures made">
                        ⚔️ {rec.personalCaptures}
                      </span>
                      <span className="text-[#ff8866]" title="Times you were captured">
                        💥 {rec.personalTimesCaptured}
                      </span>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 overflow-hidden rounded-lg border border-[#0297DE]/25 bg-[#05121d]/85">
                      <div
                        className={`grid items-center gap-2 border-b border-[#0297DE]/20 bg-[#081f30]/80 px-2.5 py-1.5 text-[10px] font-semibold text-[#94a3b8] ${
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
                        {showPurse && <div className="text-right">Pts</div>}
                      </div>

                      <div className="divide-y divide-[#0297DE]/12">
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
                                background: isMe ? 'rgba(2, 151, 222, 0.14)' : 'transparent',
                              }}
                            >
                              <div className="font-mono font-bold text-[#f8fafc] tabular-nums">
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
                                <span className="truncate font-semibold text-[#f8fafc]">{p.name}</span>
                                {isMe && (
                                  <span className="shrink-0 text-[9px] font-bold text-[#38bdf8]">
                                    · You
                                  </span>
                                )}
                                {p.ai && (
                                  <span className="shrink-0 text-[9px] text-[#94a3b8]">· Bot</span>
                                )}
                              </div>
                              <div className="text-right font-mono text-[#f8fafc] tabular-nums">
                                {p.pct}%
                              </div>
                              <div className="text-right font-mono font-bold text-[#38bdf8] tabular-nums">
                                {p.captures}
                              </div>
                              <div className="text-right font-mono font-bold text-[#ff8866] tabular-nums">
                                {p.timesCaptured}
                              </div>
                              {showPurse && (
                                <div className="text-right font-mono font-bold text-[#00ff66] tabular-nums">
                                  {typeof p.purse === 'number' ? `${p.purse} pts` : '—'}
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
          className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] py-2.5 font-display text-sm font-bold text-[#02070A] shadow-md transition hover:brightness-105"
        >
          DONE
        </button>
      </div>
    </div>
  );
};

type GemShopFilter =
  | 'all'
  | 'packs'
  | 'exclusive'
  | 'boardLayouts'
  | 'diceLayouts'
  | 'tokens'
  | 'backgrounds';

const PACK_STYLE_IDS = new Set<string>(['hero_mix_4', 'hero_mix', 'squad_mix', 'animal_mix']);

const PackSeatPreviewStrip: React.FC<{ styleId: TokenStyleId }> = ({ styleId }) => {
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      {[0, 1, 2, 3, 4].map((seatIdx) => {
        const ch = resolveCharacterId(styleId, seatIdx);
        const meta = ch ? getCharacterMeta(ch) : null;
        const accent = getPlayerColor(seatIdx);
        return (
          <span
            key={seatIdx}
            className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-bold text-[#f8fafc]"
            style={{
              background: 'rgba(5, 18, 29, 0.88)',
              border: `1px solid ${accent}99`,
            }}
            title={`Seat ${seatIdx + 1}: ${meta?.label ?? styleId}`}
          >
            <span>{meta?.emoji ?? '♟️'}</span>
            <span className="text-[9px] text-[#94a3b8]">P{seatIdx + 1}</span>
          </span>
        );
      })}
    </div>
  );
};

export const DailyMissionsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const progression = useGameStore((s) => s.progression);
  const prefs = useGameStore((s) => s.prefs);
  const players = useGameStore((s) => s.players);
  const claimDailyMissionsChestAction = useGameStore((s) => s.claimDailyMissionsChestAction);
  const refreshDailyMissionsAction = useGameStore((s) => s.refreshDailyMissionsAction);
  const unlockItemWithGemsAction = useGameStore((s) => s.unlockItemWithGemsAction);
  const updatePrefs = useGameStore((s) => s.updatePrefs);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [viewMode, setViewMode] = useState<'missions' | 'shop'>('missions');
  const [shopFilter, setShopFilter] = useState<GemShopFilter>('all');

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
  const chestPreview = getDailyChestPreview(progression, nowMs);
  const streakCount = chestPreview.currentStreak;
  const streakGems = progression.dailyStreak?.streakCurrency ?? 0;
  const midnightCountdown = formatCooldownHHMMSS(getTimeUntilLocalMidnightMs(nowMs));

  const shopItems: Array<{
    category: UnlockCategory;
    id: string;
    label: string;
    subtitle: string;
    cost: number;
    isPack?: boolean;
    gemsOnly?: boolean;
  }> = [
    ...Object.entries(BOARD_THEMES)
      .filter(([id]) => id !== 'classic')
      .map(([id, theme]) => ({
        category: 'boardLayouts' as const,
        id,
        label: theme.name,
        subtitle: theme.gemsOnly ? '👑 Exclusive 5-Way Board' : '🏁 Board Layout Theme',
        cost: getItemGemCost('boardLayouts', id),
        gemsOnly: Boolean(theme.gemsOnly),
      })),
    ...Object.entries(DICE_STYLES)
      .filter(([id]) => id !== 'classic')
      .map(([id, ds]) => ({
        category: 'diceLayouts' as const,
        id,
        label: ds.name,
        subtitle: ds.gemsOnly ? '👑 Exclusive 5-Way Dice' : '🎲 Dice Layout Skin',
        cost: getItemGemCost('diceLayouts', id),
        gemsOnly: Boolean(ds.gemsOnly),
      })),
    ...TOKEN_STYLE_OPTIONS.filter((opt) => opt.value !== 'default').map((opt) => ({
      category: 'tokens' as const,
      id: opt.value,
      label: opt.label,
      subtitle: PACK_STYLE_IDS.has(opt.value)
        ? opt.value === 'hero_mix_4'
          ? '🦸 4-Player Cosmic Guardians Mix (cycles Seat 5)'
          : '🌟 5-Player Mix Pack (5 Seats)'
        : opt.group === 'marvel'
          ? '🦸 Single Cosmic Guardian Token'
          : opt.group === 'animals'
            ? '🐾 3D Animal Token'
            : '🧍 3D Champion Token',
      cost: getItemGemCost('tokens', opt.value),
      isPack: PACK_STYLE_IDS.has(opt.value),
    })),
    ...BACKGROUNDS.filter((b) => b.id !== DEFAULT_ENVIRONMENT_ID).map((b) => ({
      category: 'backgrounds' as const,
      id: b.id,
      label: b.label,
      subtitle: '🖼️ Background Arena',
      cost: getItemGemCost('backgrounds', b.id),
    })),
  ];

  const filteredShopItems = shopItems.filter((item) => {
    if (shopFilter === 'all') return true;
    if (shopFilter === 'packs') return Boolean(item.isPack);
    if (shopFilter === 'exclusive') return Boolean(item.gemsOnly);
    return item.category === shopFilter;
  });

  const isEquippedInPrefs = (cat: UnlockCategory, itemId: string) => {
    if (cat === 'tokens') return (prefs.tokenStyle ?? 'default') === itemId;
    if (cat === 'backgrounds') return prefs.backgroundId === itemId;
    if (cat === 'boardLayouts') return prefs.boardThemeId === itemId;
    return prefs.diceStyle === itemId;
  };

  const equipItemInPrefs = (cat: UnlockCategory, itemId: string) => {
    if (cat === 'tokens') {
      const nextStyle = itemId as TokenStyleId;
      updatePrefs({ tokenStyle: nextStyle });
      const ch = resolveCharacterId(nextStyle, 0);
      if (ch) {
        const g = resolveCharacterGender(prefs.tokenGenderMode, players[0]?.gender);
        sfx.playCharacterAction(ch, g, 'preview');
      }
    } else if (cat === 'backgrounds') {
      updatePrefs({ backgroundId: itemId });
    } else if (cat === 'boardLayouts') {
      updatePrefs({ boardThemeId: itemId });
    } else {
      updatePrefs({ diceStyle: itemId });
    }
  };

  return (
    <div
      id="modals-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Missions"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="royal-modal-card modal-scroll w-full max-w-[500px] max-h-[90%] space-y-3.5 overflow-y-auto">
        <div className="flex items-center justify-between gap-2 border-b border-[#0297DE]/25 pb-3">
          <div>
            <h2 className="royal-modal-title text-2xl">
              {viewMode === 'shop' ? '🛍️ SPEND STREAK GEMS' : '🎯 DAILY MISSIONS'}
            </h2>
            <p className="text-[11px] text-[#94a3b8]">
              {viewMode === 'shop'
                ? 'Unlock & equip 5-Way packs, boards, dice & arenas with Virtual Streak Gems'
                : '3 fresh casual tasks daily at 12:00 AM • Virtual Gems only (no real-money value)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Daily Missions"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#0297DE]/40 bg-[#05121d] font-bold text-[#f8fafc] transition-colors hover:border-[#38bdf8] hover:bg-[#081f30]"
          >
            ✕
          </button>
        </div>

        {/* Streak, Streak Gems & Midnight Reset Countdown */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-[#FC734D]/45 bg-[#FC734D]/12 px-2.5 py-2 text-center">
            <div className="text-[10px] font-bold tracking-wide text-[#ff8866] uppercase">
              Daily Streak
            </div>
            <div className="mt-0.5 font-display text-sm sm:text-base font-bold text-[#FC734D] tabular-nums">
              🔥 {streakCount}-Day
            </div>
          </div>

          <div className="rounded-xl border border-[#0297DE]/50 bg-[#0297DE]/15 px-2.5 py-2 text-center">
            <div className="text-[10px] font-bold tracking-wide text-[#38bdf8] uppercase">
              Streak Gems
            </div>
            <div className="mt-0.5 font-display text-sm sm:text-base font-bold text-[#f8fafc] tabular-nums">
              💎 {streakGems}
            </div>
          </div>

          <div className="frost-box px-2.5 py-2 text-center">
            <div className="text-[10px] font-bold tracking-wide text-[#94a3b8] uppercase">
              Resets 12 AM
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-[#ffb703] tabular-nums">
              ⏳ {midnightCountdown}
            </div>
          </div>
        </div>

        {/* Mode Switcher: Daily Tasks <-> Gem Shop */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            id="missions-tab-btn"
            onClick={() => setViewMode('missions')}
            className="min-h-[42px] cursor-pointer rounded-xl border px-3 py-2 font-display text-xs font-bold transition"
            style={{
              borderColor: viewMode === 'missions' ? '#FC734D' : 'rgba(2, 151, 222, 0.3)',
              background: viewMode === 'missions' ? 'rgba(252, 115, 77, 0.2)' : 'rgba(5, 18, 29, 0.85)',
              color: viewMode === 'missions' ? '#ff8866' : '#f8fafc',
            }}
          >
            🎯 Daily Tasks ({completedCount}/3)
          </button>
          <button
            type="button"
            id="open-gem-shop-btn"
            onClick={() => setViewMode('shop')}
            className="min-h-[42px] cursor-pointer rounded-xl border px-3 py-2 font-display text-xs font-bold transition"
            style={{
              borderColor: viewMode === 'shop' ? '#0297DE' : 'rgba(2, 151, 222, 0.35)',
              background: viewMode === 'shop' ? 'rgba(2, 151, 222, 0.28)' : 'rgba(5, 18, 29, 0.85)',
              color: viewMode === 'shop' ? '#38bdf8' : '#94a3b8',
            }}
          >
            🛍️ Spend 💎 Gems
          </button>
        </div>

        {viewMode === 'missions' ? (
          <>
            {/* 3 Daily Tasks */}
            <div className="space-y-2.5">
              {tasks.map((task) => {
                const done = task.progress >= task.target;
                const pct = Math.min(100, Math.round((task.progress / Math.max(1, task.target)) * 100));
                const taskGems = typeof task.gems === 'number' ? task.gems : getMissionGemReward(task.id);
                return (
                  <div
                    key={task.id}
                    className={`rounded-xl border p-3 transition ${
                      done
                        ? 'border-[#00ff66]/45 bg-[#00ff66]/8'
                        : 'border-[#0297DE]/30 bg-[#02070A]/85'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-[#f8fafc]">
                        {task.emoji} {task.title}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="rounded-md border border-[#0297DE]/45 bg-[#0297DE]/20 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#38bdf8]">
                          +{taskGems} 💎
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${
                            done
                              ? 'bg-[#00ff66]/20 text-[#00ff66]'
                              : 'bg-[#081f30] text-[#ffb703]'
                          }`}
                        >
                          {done ? '✅ Done' : `${task.progress}/${task.target}`}
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#081f30]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          background: done
                            ? 'linear-gradient(90deg, #0297DE, #00ff66)'
                            : 'linear-gradient(90deg, #0284c7, #38bdf8)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Daily Chest Reward Breakdown + Claim Button */}
            <div className="frost-box px-3 py-2.5 text-center text-xs text-[#f8fafc] space-y-1">
              <div>
                Chest Total:{' '}
                <strong className="text-[#38bdf8] tabular-nums">
                  +{chestPreview.totalGems} 💎
                </strong>{' '}
                <span className="text-[11px] text-[#94a3b8] tabular-nums">
                  (Missions +{chestPreview.missionGemsSum} + Chest +{chestPreview.baseChestGems} + Day{' '}
                  {chestPreview.nextStreak} Streak +{chestPreview.streakBonusGems})
                </span>
              </div>
              <div className="text-[11px] text-[#FC734D] font-semibold tabular-nums">
                🎁 +1 Free Bonus Reward ({progression.bonusAdProgress}/{BONUS_ADS_PER_UNLOCK} — 3/3 unlocks 1 locked item free!)
              </div>
              <div className="text-[10px] text-[#94a3b8]">
                Streak bonus caps at +50 💎 (Day 5+). Virtual Gems stay saved on this device and have zero cash value.
              </div>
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
                    ? 'linear-gradient(135deg, #FC734D, #ff8866)'
                    : claimedAll
                      ? 'rgba(0, 255, 102, 0.14)'
                      : 'rgba(5, 18, 29, 0.9)',
                color:
                  allComplete && !claimedAll
                    ? '#02070A'
                    : claimedAll
                      ? '#00ff66'
                      : '#94a3b8',
                border:
                  allComplete && !claimedAll
                    ? '1px solid rgba(255, 136, 102, 0.85)'
                    : claimedAll
                      ? '1px solid rgba(0, 255, 102, 0.45)'
                      : '1px solid rgba(2, 151, 222, 0.28)',
              }}
            >
              {claimedAll
                ? '✅ Daily Chest Claimed Today!'
                : allComplete
                  ? '🎁 Claim Daily Chest'
                  : `🎁 Claim Daily Chest (${completedCount}/3)`}
            </button>
          </>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1">
              {([
                { id: 'all', label: 'All' },
                { id: 'packs', label: '🌟 5-Way Packs' },
                { id: 'exclusive', label: '👑 Exclusive' },
                { id: 'boardLayouts', label: '🏁 Boards' },
                { id: 'diceLayouts', label: '🎲 Dice' },
                { id: 'tokens', label: '🦸 Tokens' },
                { id: 'backgrounds', label: '🖼️ Arenas' },
              ] as const).map((tab) => {
                const active = shopFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setShopFilter(tab.id)}
                    className="min-h-[32px] cursor-pointer rounded-lg border px-2.5 py-1 font-display text-[11px] font-bold transition"
                    style={{
                      borderColor: active ? '#0297DE' : 'rgba(2, 151, 222, 0.25)',
                      background: active ? 'rgba(2, 151, 222, 0.26)' : 'rgba(5, 18, 29, 0.85)',
                      color: active ? '#38bdf8' : '#94a3b8',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="modal-scroll max-h-[310px] space-y-2 overflow-y-auto pr-1">
              {filteredShopItems.map((item) => {
                const unlocked = isItemUnlocked(progression, item.category, item.id);
                const equipped = isEquippedInPrefs(item.category, item.id);
                const canAfford = streakGems >= item.cost;
                return (
                  <div
                    key={`${item.category}:${item.id}`}
                    className={`rounded-xl border px-3 py-2 ${
                      equipped
                        ? 'border-[#0297DE] bg-[#0297DE]/16'
                        : item.gemsOnly
                          ? 'border-[#c026ff]/45 bg-[#081f30]/90'
                          : 'border-[#0297DE]/22 bg-[#02070A]/85'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-display text-xs font-bold text-[#f8fafc]">
                          {!unlocked ? '🔒 ' : ''}
                          {item.label}
                        </div>
                        <div className="text-[10px] font-semibold text-[#94a3b8]">
                          {item.subtitle}
                        </div>
                      </div>
                      {unlocked ? (
                        <button
                          type="button"
                          disabled={equipped}
                          onClick={() => equipItemInPrefs(item.category, item.id)}
                          className="min-h-[38px] shrink-0 cursor-pointer rounded-lg px-3 py-1 font-display text-xs font-bold disabled:cursor-default"
                          style={{
                            background: equipped ? '#0297DE' : '#081f30',
                            color: equipped ? '#ffffff' : '#38bdf8',
                            border: '1px solid rgba(2, 151, 222, 0.45)',
                          }}
                        >
                          {equipped ? 'Equipped' : 'Use'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const ok = unlockItemWithGemsAction(
                              item.category,
                              item.id,
                              item.label,
                              true,
                            );
                            if (ok && item.category === 'tokens') {
                              const ch = resolveCharacterId(item.id as TokenStyleId, 0);
                              if (ch) {
                                const g = resolveCharacterGender(
                                  prefs.tokenGenderMode,
                                  players[0]?.gender,
                                );
                                sfx.playCharacterAction(ch, g, 'preview');
                              }
                            }
                          }}
                          className={`min-h-[40px] shrink-0 cursor-pointer rounded-lg border px-3 py-1 font-display text-xs font-bold tabular-nums transition ${
                            canAfford
                              ? 'border-[#0297DE] bg-[#0297DE]/30 text-[#f8fafc] hover:bg-[#0297DE]/45'
                              : 'border-[#0297DE]/25 bg-[#05121d] text-[#94a3b8]'
                          }`}
                        >
                          💎 {item.cost}
                        </button>
                      )}
                    </div>
                    {item.isPack && <PackSeatPreviewStrip styleId={item.id as TokenStyleId} />}
                  </div>
                );
              })}
            </div>

            <div className="rounded-lg border border-[#0297DE]/25 bg-[#05121d]/85 px-3 py-1.5 text-center text-[11px] text-[#94a3b8]">
              🎲 Virtual Gems are earned from gameplay only — zero purchases or real-money value. Lucky Wish skips also cost{' '}
              <strong className="text-[#38bdf8]">{WISH_GEM_COST} 💎</strong>!
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="min-h-[40px] w-full cursor-pointer rounded-xl border border-[#0297DE]/40 bg-[#05121d] py-2 font-display text-xs font-bold text-[#f8fafc] transition-colors hover:border-[#38bdf8] hover:bg-[#081f30]"
        >
          Close
        </button>
      </div>
    </div>
  );
};

export const DailyRewardModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const {
    progression,
    claimDailyRewardAction,
    watchBonusProgressAdAction,
    setActiveModal,
  } = useGameStore();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (isRewardedAdsEnabled()) {
      void preloadRewardedAd('daily_bonus_progress');
    }
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const dailyStatus = getDailyRewardStatus(progression, nowMs);
  const tokenCounts = getCategoryUnlockCounts(progression, 'tokens');
  const bgCounts = getCategoryUnlockCounts(progression, 'backgrounds');
  const boardCounts = getCategoryUnlockCounts(progression, 'boardLayouts');
  const diceCounts = getCategoryUnlockCounts(progression, 'diceLayouts');
  const activeStepIdx = progression.unlockStepCount % 4;
  const rotationDays: Array<{
    label: string;
    shortLabel: string;
    emoji: string;
    unlocked: number;
    total: number;
  }> = [
    {
      label: '3D Token',
      shortLabel: 'Token',
      emoji: '🐾',
      unlocked: tokenCounts.unlocked,
      total: tokenCounts.total,
    },
    {
      label: 'Background',
      shortLabel: 'BG',
      emoji: '🖼️',
      unlocked: bgCounts.unlocked,
      total: bgCounts.total,
    },
    {
      label: 'Board Theme',
      shortLabel: 'Board',
      emoji: '🏁',
      unlocked: boardCounts.unlocked,
      total: boardCounts.total,
    },
    {
      label: 'Dice Skin',
      shortLabel: 'Dice',
      emoji: '🎲',
      unlocked: diceCounts.unlocked,
      total: diceCounts.total,
    },
  ];

  return (
    <div
      id="modals-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Reward"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="royal-modal-card modal-scroll w-full max-w-[520px] max-h-[90%] space-y-4 overflow-y-auto">
        <div className="flex items-center justify-between gap-2 border-b border-[#0297DE]/25 pb-3">
          <div>
            <h2 className="royal-modal-title text-2xl">🎁 DAILY REWARD</h2>
            <p className="text-[11px] text-[#94a3b8]">
              4-day rotating free virtual cosmetic unlocks &amp; bonus reward meter (no cash prizes)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Daily Reward"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#0297DE]/40 bg-[#05121d] font-bold text-[#f8fafc] transition-colors hover:border-[#38bdf8] hover:bg-[#081f30]"
          >
            ✕
          </button>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-[#FC734D]/45 bg-[#FC734D]/12 px-2.5 py-2 text-center">
            <div className="text-[10px] font-bold tracking-wide text-[#ff8866] uppercase">
              Active Day
            </div>
            <div className="mt-0.5 font-display text-sm sm:text-base font-bold text-[#FC734D] tabular-nums">
              Day {activeStepIdx + 1} / 4
            </div>
          </div>

          <div className="rounded-xl border border-[#0297DE]/50 bg-[#0297DE]/15 px-2.5 py-2 text-center">
            <div className="text-[10px] font-bold tracking-wide text-[#38bdf8] uppercase">
              Total Claims
            </div>
            <div className="mt-0.5 font-display text-sm sm:text-base font-bold text-[#f8fafc] tabular-nums">
              {dailyStatus.claimCount}
            </div>
          </div>

          <div className="frost-box px-2.5 py-2 text-center">
            <div className="text-[10px] font-bold tracking-wide text-[#94a3b8] uppercase">
              Bonus Reward
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-[#ffb703] tabular-nums">
              {dailyStatus.bonusAdProgress}/{dailyStatus.bonusTarget}
            </div>
          </div>
        </div>

        {/* 4-Day Rotating Category Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {rotationDays.map((item, idx) => {
            const active = activeStepIdx === idx && !dailyStatus.allUnlocked;
            return (
              <div
                key={item.shortLabel}
                className={`rounded-xl border px-2.5 py-2.5 text-center transition ${
                  active
                    ? 'border-[#FC734D] bg-[#FC734D]/15 shadow-[0_0_16px_rgba(252,115,77,0.22)]'
                    : 'border-[#0297DE]/30 bg-[#02070A]/75'
                }`}
              >
                <div className="text-xl leading-none">{item.emoji}</div>
                <div className="mt-1 font-display text-xs font-bold text-[#f8fafc]">
                  Day {idx + 1}: {item.shortLabel}
                </div>
                <div className="mt-0.5 text-[10px] font-semibold tabular-nums text-[#94a3b8]">
                  {item.unlocked}/{item.total} unlocked
                </div>
              </div>
            );
          })}
        </div>

        {/* Actions */}
        <div className="space-y-2.5">
          <button
            type="button"
            id="claim-daily-btn"
            disabled={!dailyStatus.canClaim || dailyStatus.allUnlocked}
            onClick={() => claimDailyRewardAction()}
            className="min-h-[46px] w-full cursor-pointer rounded-xl font-display text-base font-bold tracking-wide transition disabled:cursor-not-allowed"
            style={{
              background:
                dailyStatus.canClaim && !dailyStatus.allUnlocked
                  ? 'linear-gradient(135deg, #FC734D, #ff8866)'
                  : 'rgba(5, 18, 29, 0.9)',
              color:
                dailyStatus.canClaim && !dailyStatus.allUnlocked ? '#ffffff' : '#94a3b8',
              border:
                dailyStatus.canClaim && !dailyStatus.allUnlocked
                  ? '1.5px solid rgba(255, 136, 102, 0.9)'
                  : '1px solid rgba(2, 151, 222, 0.35)',
            }}
          >
            {dailyStatus.allUnlocked
              ? '✅ All Rewards Unlocked'
              : dailyStatus.canClaim
                ? `🎁 Claim Free ${dailyStatus.nextCategoryLabel}`
                : `⏳ Next Claim in ${dailyStatus.formattedCountdown}`}
          </button>

          {!dailyStatus.allUnlocked && (
            <button
              type="button"
              id="bonus-ad-progress-btn"
              onClick={() => watchBonusProgressAdAction()}
              className="min-h-[42px] w-full cursor-pointer rounded-xl border border-[#0297DE]/70 bg-[#0297DE]/20 px-3 font-display text-sm font-bold text-[#38bdf8] transition hover:bg-[#0297DE]/35 hover:text-white"
            >
              {isRewardedAdsEnabled()
                ? `🎬 Watch Ad for Bonus Progress (+${dailyStatus.bonusAdProgress}/${dailyStatus.bonusTarget})`
                : `🎁 Claim Free Bonus Progress (+${dailyStatus.bonusAdProgress}/${dailyStatus.bonusTarget})`}
            </button>
          )}
        </div>

        {progression.lastUnlockedBanner && (
          <div className="rounded-xl border border-[#0297DE]/45 bg-[#081f30]/85 px-3 py-2 text-center font-display text-xs font-semibold text-[#38bdf8]">
            ✨ Latest Unlock: {progression.lastUnlockedBanner.itemLabel}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => setActiveModal('missions')}
            className="min-h-[42px] cursor-pointer rounded-xl border border-[#0297DE]/45 bg-[#0297DE]/18 px-3 font-display text-xs font-bold text-[#38bdf8] transition hover:bg-[#0297DE]/30 hover:text-white"
          >
            🎯 Daily Missions
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] cursor-pointer rounded-xl border border-[#0297DE]/40 bg-[#05121d] px-3 font-display text-xs font-bold text-[#f8fafc] transition-colors hover:border-[#38bdf8] hover:bg-[#081f30]"
          >
            Close
          </button>
        </div>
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
    aiAdaptiveProfile,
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
    saveTokenUsedThisMatch,
    penaltySaveUsedThisMatch,
    incomingWhispers,
    chatMessages,
    whisperModalOpen,
    blockedWhisperSeats,
    roomSeatBlocks,
    setActiveModal,
    openPrivacyModal,
    openReportModal,
    openWishModal,
    setMatchWish,
    clearMatchWish,
    rollLocalDice,
    resumeLocalMatch,
    resolveSaveToken,
    unlockSettingItemAction,
    unlockItemWithGemsAction,
    useGemsForWishAction,
    openWhisperModal,
    updatePrefs,
    updatePlayer,
    clearAppStorageSafeAction,
    confirmCoachSkipMove,
    resolvePenaltySave,
    confirmGulChoice,
    speakPlayerText,
    toggleAiVoiceMute,
    toggleSeatMute,
    blockPlayerSeat,
    unblockPlayerSeat,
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
  const [clearStorageConfirmOpen, setClearStorageConfirmOpen] = useState(false);
  const [clearStorageFeedback, setClearStorageFeedback] = useState<{
    keptAiProfile: boolean;
    message: string;
  } | null>(null);
  const customMusicInputRef = React.useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setWishSeat(wishSeatIdx);
    const cur = players[wishSeatIdx]?.wish || [6, 5];
    setWishDraft([cur[0], cur[1]]);
  }, [wishSeatIdx, activeModal]);

  useEffect(() => {
    const rewardedReady = isRewardedAdsEnabled();
    const interstitialReady = isInterstitialAdsEnabled();
    if (activeModal === 'settings' && rewardedReady) {
      void preloadRewardedAd('settings_unlock_tokens');
      void preloadRewardedAd('settings_unlock_backgrounds');
      void preloadRewardedAd('settings_unlock_boardLayouts');
      void preloadRewardedAd('settings_unlock_diceLayouts');
    } else if (activeModal === 'paused' && interstitialReady) {
      void preloadInterstitialAd('timer_resume');
    } else if (activeModal === 'saveToken' && rewardedReady) {
      void preloadRewardedAd('save_token');
    } else if (activeModal === 'penaltySave' && rewardedReady) {
      void preloadRewardedAd('penalty_save');
    } else if (activeModal === 'wishChoice' && rewardedReady) {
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
    setClearStorageConfirmOpen(false);
    setActiveModal(null);
  };

  if (activeModal === 'history') {
    return <MatchHistoryModal onClose={close} />;
  }
  if (activeModal === 'missions') {
    return <DailyMissionsModal onClose={close} />;
  }
  if (activeModal === 'dailyReward') {
    return <DailyRewardModal onClose={close} />;
  }
  if (activeModal === 'privacy') {
    return <PrivacySafetyModal />;
  }
  if (activeModal === 'report') {
    return <ReportPlayerModal />;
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
        background: isMirrorMessageModal ? 'rgba(2, 7, 10, 0.56)' : 'rgba(2, 7, 10, 0.84)',
        backdropFilter: isMirrorMessageModal ? 'blur(6px)' : 'blur(10px)',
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

      {/* 1. Settings Modal (2x Expanded Window) */}
      {activeModal === 'settings' && (
        <div className="royal-modal-card settings-modal-card modal-scroll w-full space-y-5 overflow-y-auto">
          <div className="flex items-center justify-between border-b border-[#0297DE]/25 pb-3.5">
            <h2 className="royal-modal-title text-3xl">⚙️ {translate(prefs.language, 'settings')}</h2>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveModal('missions')}
                className="cursor-pointer rounded-full border border-[#0297DE]/55 bg-[#0297DE]/18 px-3.5 py-1.5 font-display text-sm font-bold tabular-nums text-[#38bdf8] hover:bg-[#0297DE]/30"
                title="View Daily Missions & Streak Gems"
              >
                {(() => {
                  const today = getLocalDateKey();
                  const dm = progression.dailyMissions;
                  const done =
                    dm?.dateKey === today
                      ? dm.tasks.filter((t) => t.progress >= t.target).length
                      : 0;
                  return `🎯 ${done}/3 • 💎 ${progression.dailyStreak?.streakCurrency ?? 0}`;
                })()}
              </button>
              <button
                type="button"
                onClick={close}
                aria-label="Close Settings"
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#0297DE]/40 bg-[#05121d] text-lg font-bold text-[#f8fafc] transition-colors hover:border-[#38bdf8] hover:bg-[#081f30]"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="space-y-4 text-sm">
            <div className="settings-cosmetics-grid">
              {/* Category 1: Board Layouts */}
              {(() => {
                const counts = getCategoryUnlockCounts(progression, 'boardLayouts');
                return (
                  <div className="rounded-xl border border-[#0297DE]/28 bg-[#05121d]/85 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-[#38bdf8] uppercase">
                        Board Layouts
                      </span>
                      <span className="text-xs font-bold tabular-nums text-[#94a3b8]">
                        ({counts.unlocked}/{counts.total})
                      </span>
                    </div>
                    <div className="modal-scroll settings-cosmetic-scroll space-y-2 overflow-y-auto pr-1">
                      {Object.entries(BOARD_THEMES).map(([id, theme]) => {
                        const unlocked = isItemUnlocked(progression, 'boardLayouts', id);
                        const equipped = prefs.boardThemeId === id;
                        const gemsOnly = isGemsOnlyItem('boardLayouts', id);
                        return (
                          <div
                            key={id}
                            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                              equipped
                                ? 'border-[#0297DE] bg-[#0297DE]/16'
                                : gemsOnly
                                  ? 'border-[#c026ff]/45 bg-[#081f30]/90'
                                  : 'border-[#0297DE]/20 bg-[#02070A]/85'
                            }`}
                          >
                            <span className="truncate text-sm font-semibold text-[#f8fafc]">
                              {!unlocked ? '🔒 ' : ''}
                              {theme.name}
                            </span>
                            {unlocked ? (
                              <button
                                type="button"
                                disabled={equipped}
                                onClick={() => updatePrefs({ boardThemeId: id })}
                                className="min-h-[34px] shrink-0 cursor-pointer rounded-md px-3 py-1 font-display text-xs font-bold disabled:cursor-default"
                                style={{
                                  background: equipped ? '#0297DE' : '#081f30',
                                  color: equipped ? '#ffffff' : '#38bdf8',
                                  border: '1px solid rgba(2, 151, 222, 0.4)',
                                }}
                              >
                                {equipped ? 'Equipped' : 'Use'}
                              </button>
                            ) : (
                              <div className="flex shrink-0 items-center gap-1.5">
                                {gemsOnly ? (
                                  <span className="rounded-md border border-[#c026ff]/50 bg-[#c026ff]/15 px-2.5 py-1 font-display text-[11px] font-bold text-[#f8fafc]">
                                    👑 Gems Only
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => unlockSettingItemAction('boardLayouts', id, theme.name, true)}
                                    className="min-h-[34px] cursor-pointer rounded-md border border-[#FC734D]/60 bg-[#FC734D]/15 px-2.5 py-1 font-display text-xs font-bold text-[#ff8866] hover:bg-[#FC734D]/25"
                                  >
                                    {isRewardedAdsEnabled() ? 'Unlock (Ad)' : 'Unlock Free'}
                                  </button>
                                )}
                                {(() => {
                                  const cost = getItemGemCost('boardLayouts', id);
                                  const canAfford = (progression.dailyStreak?.streakCurrency ?? 0) >= cost;
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => unlockItemWithGemsAction('boardLayouts', id, theme.name, true)}
                                      className={`min-h-[34px] cursor-pointer rounded-md border px-2.5 py-1 font-display text-xs font-bold tabular-nums transition ${
                                        canAfford
                                          ? 'border-[#0297DE]/70 bg-[#0297DE]/28 text-[#f8fafc] hover:bg-[#0297DE]/45'
                                          : 'border-[#0297DE]/25 bg-[#05121d] text-[#94a3b8]'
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
                  <div className="rounded-xl border border-[#0297DE]/28 bg-[#05121d]/85 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-[#38bdf8] uppercase">
                        Dice Layouts
                      </span>
                      <span className="text-xs font-bold tabular-nums text-[#94a3b8]">
                        ({counts.unlocked}/{counts.total})
                      </span>
                    </div>
                    <div className="modal-scroll settings-cosmetic-scroll space-y-2 overflow-y-auto pr-1">
                      {Object.entries(DICE_STYLES).map(([id, ds]) => {
                        const unlocked = isItemUnlocked(progression, 'diceLayouts', id);
                        const equipped = prefs.diceStyle === id;
                        const gemsOnly = isGemsOnlyItem('diceLayouts', id);
                        return (
                          <div
                            key={id}
                            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                              equipped
                                ? 'border-[#0297DE] bg-[#0297DE]/16'
                                : gemsOnly
                                  ? 'border-[#c026ff]/45 bg-[#081f30]/90'
                                  : 'border-[#0297DE]/20 bg-[#02070A]/85'
                            }`}
                          >
                            <span className="truncate text-sm font-semibold text-[#f8fafc]">
                              {!unlocked ? '🔒 ' : ''}
                              {ds.name}
                            </span>
                            {unlocked ? (
                              <button
                                type="button"
                                disabled={equipped}
                                onClick={() => updatePrefs({ diceStyle: id })}
                                className="min-h-[34px] shrink-0 cursor-pointer rounded-md px-3 py-1 font-display text-xs font-bold disabled:cursor-default"
                                style={{
                                  background: equipped ? '#0297DE' : '#081f30',
                                  color: equipped ? '#ffffff' : '#38bdf8',
                                  border: '1px solid rgba(2, 151, 222, 0.4)',
                                }}
                              >
                                {equipped ? 'Equipped' : 'Use'}
                              </button>
                            ) : (
                              <div className="flex shrink-0 items-center gap-1.5">
                                {gemsOnly ? (
                                  <span className="rounded-md border border-[#c026ff]/50 bg-[#c026ff]/15 px-2.5 py-1 font-display text-[11px] font-bold text-[#f8fafc]">
                                    👑 Gems Only
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => unlockSettingItemAction('diceLayouts', id, ds.name, true)}
                                    className="min-h-[34px] cursor-pointer rounded-md border border-[#FC734D]/60 bg-[#FC734D]/15 px-2.5 py-1 font-display text-xs font-bold text-[#ff8866] hover:bg-[#FC734D]/25"
                                  >
                                    {isRewardedAdsEnabled() ? 'Unlock (Ad)' : 'Unlock Free'}
                                  </button>
                                )}
                                {(() => {
                                  const cost = getItemGemCost('diceLayouts', id);
                                  const canAfford = (progression.dailyStreak?.streakCurrency ?? 0) >= cost;
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => unlockItemWithGemsAction('diceLayouts', id, ds.name, true)}
                                      className={`min-h-[34px] cursor-pointer rounded-md border px-2.5 py-1 font-display text-xs font-bold tabular-nums transition ${
                                        canAfford
                                          ? 'border-[#0297DE]/70 bg-[#0297DE]/28 text-[#f8fafc] hover:bg-[#0297DE]/45'
                                          : 'border-[#0297DE]/25 bg-[#05121d] text-[#94a3b8]'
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
                  <div className="rounded-xl border border-[#0297DE]/28 bg-[#05121d]/85 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-[#38bdf8] uppercase">
                        Tokens (Cosmic Guardians, 3D Champions, Animals &amp; SFX)
                      </span>
                      <span className="text-xs font-bold tabular-nums text-[#94a3b8]">
                        ({counts.unlocked}/{counts.total})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {([
                        { id: 'all', label: 'All' },
                        { id: 'marvel', label: '🦸 Guardians' },
                        { id: 'humans', label: '🧍 Champions' },
                        { id: 'animals', label: '🐾 Animals' },
                      ] as const).map((tab) => {
                        const active = tokenGroupFilter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setTokenGroupFilter(tab.id)}
                            className="cursor-pointer rounded-md border px-2.5 py-1 font-display text-xs font-bold transition-colors"
                            style={{
                              borderColor: active ? '#0297DE' : 'rgba(2, 151, 222, 0.25)',
                              background: active ? 'rgba(2, 151, 222, 0.26)' : 'rgba(2, 7, 10, 0.8)',
                              color: active ? '#38bdf8' : '#94a3b8',
                            }}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="modal-scroll settings-cosmetic-scroll space-y-2 overflow-y-auto pr-1">
                      {TOKEN_STYLE_OPTIONS.filter(
                        (opt) => tokenGroupFilter === 'all' || opt.group === tokenGroupFilter || opt.value === 'default',
                      ).map((opt) => {
                        const unlocked = isItemUnlocked(progression, 'tokens', opt.value);
                        const equipped = (prefs.tokenStyle ?? 'default') === opt.value;
                        const isPack = PACK_STYLE_IDS.has(opt.value);
                        return (
                          <div
                            key={opt.value}
                            className={`rounded-lg border px-3 py-2 ${
                              equipped
                                ? 'border-[#0297DE] bg-[#0297DE]/16'
                                : 'border-[#0297DE]/20 bg-[#02070A]/85'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-sm font-semibold text-[#f8fafc]">
                                {!unlocked ? '🔒 ' : ''}
                                {opt.label}
                              </span>
                              {unlocked ? (
                                <button
                                  type="button"
                                  disabled={equipped}
                                  onClick={() => equipToken(opt.value)}
                                  className="min-h-[34px] shrink-0 cursor-pointer rounded-md px-3 py-1 font-display text-xs font-bold disabled:cursor-default"
                                  style={{
                                    background: equipped ? '#0297DE' : '#081f30',
                                    color: equipped ? '#ffffff' : '#38bdf8',
                                    border: '1px solid rgba(2, 151, 222, 0.4)',
                                  }}
                                >
                                  {equipped ? 'Equipped' : 'Use'}
                                </button>
                              ) : (
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => unlockSettingItemAction('tokens', opt.value, opt.label, true)}
                                    className="min-h-[34px] cursor-pointer rounded-md border border-[#FC734D]/60 bg-[#FC734D]/15 px-2.5 py-1 font-display text-xs font-bold text-[#ff8866] hover:bg-[#FC734D]/25"
                                  >
                                    {isRewardedAdsEnabled() ? 'Unlock (Ad)' : 'Unlock Free'}
                                  </button>
                                  {(() => {
                                    const cost = getItemGemCost('tokens', opt.value);
                                    const canAfford = (progression.dailyStreak?.streakCurrency ?? 0) >= cost;
                                    return (
                                      <button
                                        type="button"
                                        onClick={() => unlockItemWithGemsAction('tokens', opt.value, opt.label, true)}
                                        className={`min-h-[34px] cursor-pointer rounded-md border px-2.5 py-1 font-display text-xs font-bold tabular-nums transition ${
                                          canAfford
                                            ? 'border-[#0297DE]/70 bg-[#0297DE]/28 text-[#f8fafc] hover:bg-[#0297DE]/45'
                                            : 'border-[#0297DE]/25 bg-[#05121d] text-[#94a3b8]'
                                        }`}
                                      >
                                        💎 {cost}
                                      </button>
                                    );
                                  })()}
                                </div>
                              )}
                            </div>
                            {isPack && <PackSeatPreviewStrip styleId={opt.value} />}
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-xs leading-snug text-[#94a3b8]">
                      {(TOKEN_STYLE_OPTIONS.find((o) => o.value === (prefs.tokenStyle ?? 'default')) || TOKEN_STYLE_OPTIONS[0]).desc}
                    </p>

                    {(prefs.tokenStyle ?? 'default') !== 'default' && (
                      <div className="flex items-center gap-2 rounded-xl border border-[#0297DE]/25 bg-[#02070A]/80 p-2.5">
                        {prefs.tokenStyle !== 'animal_mix' && !isAnimalCharacter(prefs.tokenStyle) ? (
                          <>
                            <span className="mr-1 font-display text-xs font-bold text-[#94a3b8] uppercase">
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
                                  className="cursor-pointer rounded-lg border px-3 py-1 font-display text-xs font-bold transition-colors"
                                  style={{
                                    borderColor: active ? '#0297DE' : 'rgba(2, 151, 222, 0.25)',
                                    background: active ? 'rgba(2, 151, 222, 0.28)' : 'rgba(5, 18, 29, 0.85)',
                                    color: active ? '#38bdf8' : '#f8fafc',
                                  }}
                                >
                                  {gm.label}
                                </button>
                              );
                            })}
                          </>
                        ) : (
                          <span className="font-display text-xs font-bold text-[#ffb703]">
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
                          className="ml-auto cursor-pointer rounded-lg border border-[#0297DE]/55 bg-[#0297DE]/20 px-3 py-1 font-display text-xs font-bold text-[#38bdf8] hover:bg-[#0297DE]/35"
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
                  <div className="rounded-xl border border-[#0297DE]/28 bg-[#05121d]/85 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-[#38bdf8] uppercase">
                        Board Backgrounds
                      </span>
                      <span className="text-xs font-bold tabular-nums text-[#94a3b8]">
                        ({counts.unlocked}/{counts.total})
                      </span>
                    </div>
                    <div className="modal-scroll settings-cosmetic-scroll space-y-2 overflow-y-auto pr-1">
                      {BACKGROUNDS.map((b) => {
                        const unlocked = isItemUnlocked(progression, 'backgrounds', b.id);
                        const equipped = prefs.backgroundId === b.id;
                        return (
                          <div
                            key={b.id}
                            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                              equipped
                                ? 'border-[#0297DE] bg-[#0297DE]/16'
                                : 'border-[#0297DE]/20 bg-[#02070A]/85'
                            }`}
                          >
                            <span className="truncate text-sm font-semibold text-[#f8fafc]">
                              {!unlocked ? '🔒 ' : ''}
                              {b.label}
                            </span>
                            {unlocked ? (
                              <button
                                type="button"
                                disabled={equipped}
                                onClick={() => updatePrefs({ backgroundId: b.id })}
                                className="min-h-[34px] shrink-0 cursor-pointer rounded-md px-3 py-1 font-display text-xs font-bold disabled:cursor-default"
                                style={{
                                  background: equipped ? '#0297DE' : '#081f30',
                                  color: equipped ? '#ffffff' : '#38bdf8',
                                  border: '1px solid rgba(2, 151, 222, 0.4)',
                                }}
                              >
                                {equipped ? 'Equipped' : 'Use'}
                              </button>
                            ) : (
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => unlockSettingItemAction('backgrounds', b.id, b.label, true)}
                                  className="min-h-[34px] cursor-pointer rounded-md border border-[#FC734D]/60 bg-[#FC734D]/15 px-2.5 py-1 font-display text-xs font-bold text-[#ff8866] hover:bg-[#FC734D]/25"
                                >
                                  {isRewardedAdsEnabled() ? 'Unlock (Ad)' : 'Unlock Free'}
                                </button>
                                {(() => {
                                  const cost = getItemGemCost('backgrounds', b.id);
                                  const canAfford = (progression.dailyStreak?.streakCurrency ?? 0) >= cost;
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => unlockItemWithGemsAction('backgrounds', b.id, b.label, true)}
                                      className={`min-h-[34px] cursor-pointer rounded-md border px-2.5 py-1 font-display text-xs font-bold tabular-nums transition ${
                                        canAfford
                                          ? 'border-[#0297DE]/70 bg-[#0297DE]/28 text-[#f8fafc] hover:bg-[#0297DE]/45'
                                          : 'border-[#0297DE]/25 bg-[#05121d] text-[#94a3b8]'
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
            </div>

            <div className="settings-prefs-grid">
              <div>
                <label className="mb-1.5 block font-display text-xs font-bold text-[#38bdf8] uppercase">
                  Language
                </label>
                <select
                  value={prefs.language}
                  onChange={(e) => updatePrefs({ language: e.target.value })}
                  className="w-full rounded-xl border border-[#0297DE]/40 bg-[#02070A] px-3.5 py-2.5 text-sm font-semibold text-[#f8fafc] outline-none focus:border-[#38bdf8]"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block font-display text-xs font-bold text-[#38bdf8] uppercase">
                  Turn Timer
                </label>
                <select
                  value={prefs.turnTimerEnabled ? prefs.turnTimerDuration : 0}
                  onChange={(e) => {
                    const val = Number(e.target.value) as 60 | 90 | 120 | 0;
                    updatePrefs({ turnTimerEnabled: val !== 0, turnTimerDuration: val });
                  }}
                  className="w-full rounded-xl border border-[#0297DE]/40 bg-[#02070A] px-3.5 py-2.5 text-sm font-semibold text-[#f8fafc] outline-none focus:border-[#38bdf8]"
                >
                  <option value={60}>60 Seconds</option>
                  <option value={90}>90 Seconds</option>
                  <option value={120}>120 Seconds</option>
                  <option value={0}>Off</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block font-display text-xs font-bold text-[#38bdf8] uppercase">
                  Capture Warning (Compulsory Rule)
                </label>
                <select
                  value={prefs.captureWarningMode ?? 'first3'}
                  onChange={(e) => {
                    const val = e.target.value as 'first3' | 'always' | 'off';
                    updatePrefs({ captureWarningMode: val });
                  }}
                  className="w-full rounded-xl border border-[#0297DE]/40 bg-[#02070A] px-3.5 py-2.5 text-sm font-semibold text-[#f8fafc] outline-none focus:border-[#38bdf8]"
                >
                  <option value="first3">Newcomers (First 3 Matches per Player)</option>
                  <option value="always">Always ON</option>
                  <option value="off">Off</option>
                </select>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="font-display text-xs font-bold text-[#38bdf8] uppercase">
                    Background Music
                  </label>
                  {prefs.musicId === 'custom' && (
                    <button
                      type="button"
                      onClick={() => {
                        sfx.unlockAudio();
                        customMusicInputRef.current?.click();
                      }}
                      className="cursor-pointer rounded-md border border-[#FC734D]/50 bg-[#FC734D]/15 px-2.5 py-0.5 font-display text-[11px] font-bold text-[#ff8866] hover:bg-[#FC734D]/25"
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
                  className="w-full rounded-xl border border-[#0297DE]/40 bg-[#02070A] px-3.5 py-2.5 text-sm font-semibold text-[#f8fafc] outline-none focus:border-[#38bdf8]"
                >
                  {MUSIC_TRACKS.map((track) => (
                    <option key={track.id} value={track.id}>
                      {track.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] leading-snug text-[#94a3b8]">
                  Audio Rights: All bundled soundtracks and Web Audio SFX are original synthesized compositions created for this app. Custom audio stays local in your browser.
                </p>
              </div>

              <div className="rounded-xl border border-[#0297DE]/25 bg-[#05121d]/85 p-3">
                <div className="mb-1.5 flex justify-between font-display text-xs font-bold text-[#38bdf8]">
                  <span>3D CAMERA TILT ANGLE</span>
                  <span className="tabular-nums text-[#f8fafc]">{normalizeCameraTiltDeg(prefs.cameraTilt)}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={55}
                  step={1}
                  value={normalizeCameraTiltDeg(prefs.cameraTilt)}
                  onChange={(e) => updatePrefs({ cameraTilt: Number(e.target.value) })}
                  className="w-full accent-[#0297DE]"
                />
                <div className="mt-2 flex gap-1.5">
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
                        className="flex-1 cursor-pointer rounded-lg border py-1.5 font-display text-xs font-bold transition-colors"
                        style={{
                          borderColor: active ? '#0297DE' : 'rgba(2, 151, 222, 0.25)',
                          background: active ? 'rgba(2, 151, 222, 0.26)' : 'rgba(2, 7, 10, 0.85)',
                          color: active ? '#38bdf8' : '#94a3b8',
                        }}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-[#0297DE]/25 bg-[#05121d]/85 p-3">
                <div>
                  <div className="mb-1 flex justify-between font-display text-xs font-bold text-[#38bdf8]">
                    <span>SFX &amp; VOICE VOLUME</span>
                    <span className="tabular-nums text-[#f8fafc]">{Math.round(prefs.volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={prefs.volume}
                    onChange={(e) => updatePrefs({ volume: Number(e.target.value) })}
                    className="w-full accent-[#0297DE]"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between font-display text-xs font-bold text-[#38bdf8]">
                    <span>MUSIC VOLUME</span>
                    <span className="tabular-nums text-[#f8fafc]">{Math.round((prefs.musicVolume ?? 0.45) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={prefs.musicVolume ?? 0.45}
                    onChange={(e) => updatePrefs({ musicVolume: Number(e.target.value) })}
                    className="w-full accent-[#0297DE]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#0297DE]/25 bg-[#05121d]/85 px-3.5 py-3">
                <div className="flex flex-col">
                  <span className="font-display text-xs font-bold text-[#f8fafc] uppercase">
                    AI Speaking Voices
                  </span>
                  {prefs.mutedSeats.length > 0 && !prefs.aiVoiceMuted && (
                    <button
                      type="button"
                      onClick={() => updatePrefs({ mutedSeats: [] })}
                      className="mt-0.5 cursor-pointer text-left text-[11px] font-semibold text-[#38bdf8] underline"
                    >
                      Unmute {prefs.mutedSeats.length} individually muted AI
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={toggleAiVoiceMute}
                  className="min-h-[34px] shrink-0 cursor-pointer rounded-lg px-4 py-1.5 font-display text-xs font-bold"
                  style={{
                    background: prefs.aiVoiceMuted ? '#FC734D' : '#0297DE',
                    color: prefs.aiVoiceMuted ? '#02070A' : '#ffffff',
                  }}
                >
                  {prefs.aiVoiceMuted ? '🔇 MUTED' : '🗣️ ON'}
                </button>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#0297DE]/25 bg-[#05121d]/85 px-3.5 py-3">
                <div className="flex flex-col pr-2">
                  <span className="font-display text-xs font-bold text-[#f8fafc] uppercase">
                    Auto-Play Voice Notes
                  </span>
                  <span className="text-[11px] text-[#94a3b8]">
                    {prefs.autoPlayVoiceNotes !== false
                      ? 'Plays incoming notes aloud'
                      : 'Tap ▶ Play in chat to listen'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextVal = !(prefs.autoPlayVoiceNotes !== false);
                    updatePrefs({ autoPlayVoiceNotes: nextVal });
                    showToast(nextVal ? '🔊 Auto-Play Voice Notes: ON' : '🔇 Auto-Play Voice Notes: OFF');
                  }}
                  className="min-h-[34px] shrink-0 cursor-pointer rounded-lg border px-4 py-1.5 font-display text-xs font-bold"
                  style={{
                    background: prefs.autoPlayVoiceNotes !== false ? '#0297DE' : '#02070A',
                    borderColor: prefs.autoPlayVoiceNotes !== false ? '#38bdf8' : 'rgba(2, 151, 222, 0.3)',
                    color: prefs.autoPlayVoiceNotes !== false ? '#ffffff' : '#94a3b8',
                  }}
                >
                  {prefs.autoPlayVoiceNotes !== false ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="col-span-2 flex items-center justify-between rounded-xl border border-[#0297DE]/25 bg-[#05121d]/85 px-3.5 py-3">
                <span className="font-display text-xs font-bold text-[#f8fafc] uppercase">
                  Auto-Rotate Board Toward Active Seat
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const nextRotate = !prefs.rotateBoard;
                    updatePrefs({ rotateBoard: nextRotate });
                    showToast(nextRotate ? '🔄 Auto-Rotate Board: ON' : 'Auto-Rotate Board: OFF');
                  }}
                  className="min-h-[34px] shrink-0 cursor-pointer rounded-lg border px-4 py-1.5 font-display text-xs font-bold"
                  style={{
                    background: prefs.rotateBoard ? '#0297DE' : '#02070A',
                    borderColor: prefs.rotateBoard ? '#38bdf8' : 'rgba(2, 151, 222, 0.3)',
                    color: prefs.rotateBoard ? '#ffffff' : '#94a3b8',
                  }}
                >
                  {prefs.rotateBoard ? 'ON' : 'OFF'}
                </button>
              </div>
              {/* Adaptive AI Status Card (100% On-Device) */}
              {(() => {
                const adaptiveInfo = describeAdaptivePlaystyle(aiAdaptiveProfile);
                const filePresent = hasAiAdaptiveTrainedFile();
                return (
                  <div
                    id="adaptive-ai-settings-card"
                    className="col-span-2 rounded-xl border border-[#0297DE]/35 bg-[#05121d]/90 px-3.5 py-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-display text-xs font-bold text-[#38bdf8] uppercase">
                          🧠 Adaptive AI (Device-Only)
                        </div>
                        <div className="text-[11px] text-[#94a3b8]">
                          📱 On-Device Only (<code className="text-[#38bdf8]">localStorage</code>) • Never uploaded or active online
                        </div>
                      </div>
                      <span className="rounded-md border border-[#0297DE]/45 bg-[#0297DE]/15 px-2.5 py-1 font-display text-xs font-bold text-[#f8fafc] tabular-nums">
                        {adaptiveInfo.tier} · Lv.{Math.round(aiAdaptiveProfile.skillLevel)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                      <div className="rounded-lg border border-[#0297DE]/20 bg-[#02070A]/80 px-2.5 py-1.5">
                        <div className="text-[#94a3b8]">Playstyle</div>
                        <div className="font-bold text-[#f8fafc]">{adaptiveInfo.label}</div>
                      </div>
                      <div className="rounded-lg border border-[#0297DE]/20 bg-[#02070A]/80 px-2.5 py-1.5">
                        <div className="text-[#94a3b8]">Games / Wins</div>
                        <div className="font-bold text-[#f8fafc]">
                          {aiAdaptiveProfile.gamesPlayed}G / {aiAdaptiveProfile.winsAgainstAi}W
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#0297DE]/20 bg-[#02070A]/80 px-2.5 py-1.5">
                        <div className="text-[#94a3b8]">Capture Rate</div>
                        <div className="font-bold text-[#38bdf8]">
                          {Math.round(aiAdaptiveProfile.captureRate * 100)}%
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#0297DE]/20 bg-[#02070A]/80 px-2.5 py-1.5">
                        <div className="text-[#94a3b8]">Trained File</div>
                        <div className="font-bold text-[#00ff66]">
                          {filePresent ? 'Saved on Device' : 'Fresh Default'}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {clearStorageFeedback && (
            <div
              id="clear-storage-feedback"
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                clearStorageFeedback.keptAiProfile
                  ? 'border-[#00ff66]/45 bg-[#00ff66]/10 text-[#d1fae5]'
                  : 'border-[#FC734D]/65 bg-[#FC734D]/15 text-[#fed7aa]'
              }`}
            >
              {clearStorageFeedback.keptAiProfile ? '🛡️ ' : '⚠️ '}
              {clearStorageFeedback.message}
            </div>
          )}

          {clearStorageConfirmOpen && (
            <div
              id="clear-storage-confirm-box"
              role="alertdialog"
              aria-label="Confirm Clear Saved Data and Adaptive AI File"
              className="rounded-xl border border-[#FC734D]/75 bg-[#081523] p-4 space-y-3 shadow-lg"
            >
              <div className="space-y-1">
                <div className="font-display text-sm font-bold text-[#ff8866]">
                  🗑️ Also delete your trained AI?
                </div>
                <p className="text-xs leading-relaxed text-[#e2e8f0]">
                  You have an on-device <strong className="text-white">Adaptive AI Trained File</strong>{' '}
                  (Skill Lv.{Math.round(aiAdaptiveProfile.skillLevel)}, {aiAdaptiveProfile.gamesPlayed}{' '}
                  games learned). Choose whether to keep your trained AI while clearing
                  preferences, stats, match history &amp; progression, or delete everything so AI
                  learns again from scratch.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  id="clear-storage-keep-ai-btn"
                  onClick={() => {
                    const res = clearAppStorageSafeAction(false);
                    setClearStorageFeedback({ keptAiProfile: true, message: res.message });
                    setClearStorageConfirmOpen(false);
                  }}
                  className="flex-1 min-w-[170px] cursor-pointer rounded-xl border border-[#00ff66]/55 bg-[#00ff66]/15 px-3 py-2.5 font-display text-xs font-bold text-[#00ff66] hover:bg-[#00ff66]/25"
                >
                  Keep my trained AI
                </button>
                <button
                  type="button"
                  id="clear-storage-delete-all-btn"
                  onClick={() => {
                    const res = clearAppStorageSafeAction(true);
                    setClearStorageFeedback({ keptAiProfile: false, message: res.message });
                    setClearStorageConfirmOpen(false);
                  }}
                  className="flex-1 min-w-[160px] cursor-pointer rounded-xl border border-[#FC734D]/75 bg-[#FC734D]/20 px-3 py-2.5 font-display text-xs font-bold text-[#ff8866] hover:bg-[#FC734D]/35"
                >
                  Delete everything
                </button>
                <button
                  type="button"
                  onClick={() => setClearStorageConfirmOpen(false)}
                  className="cursor-pointer rounded-xl border border-[#0297DE]/40 bg-[#05121d] px-3.5 py-2.5 font-display text-xs font-bold text-[#f8fafc] hover:bg-[#081f30]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setActiveModal('howto')}
                className="flex-1 min-w-[140px] cursor-pointer rounded-xl border border-[#38bdf8]/60 bg-[#0297DE] py-3.5 font-display text-base font-bold text-white transition hover:bg-[#0284c7]"
              >
                📖 HOW TO PLAY
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('history')}
                className="flex-1 min-w-[140px] cursor-pointer rounded-xl border border-[#0297DE]/45 bg-[#05121d] py-3.5 font-display text-base font-bold text-[#38bdf8] hover:bg-[#081f30]"
              >
                📜 {translate(prefs.language, 'history')}
              </button>
              <button
                type="button"
                id="settings-privacy-safety-btn"
                onClick={() => openPrivacyModal('settings')}
                className="flex-1 min-w-[160px] cursor-pointer rounded-xl border border-[#0297DE]/45 bg-[#05121d] py-3.5 font-display text-sm font-bold text-[#38bdf8] hover:border-[#38bdf8] hover:bg-[#081f30]"
              >
                🛡️ Privacy &amp; Data Safety
              </button>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  setClearStorageFeedback(null);
                  setClearStorageConfirmOpen(true);
                }}
                className="flex-1 min-w-[130px] cursor-pointer rounded-xl border border-[#FC734D]/60 bg-[#FC734D]/15 py-3 font-display text-sm font-bold text-[#ff8866] hover:bg-[#FC734D]/25"
              >
                RESET STATS
              </button>
              <button
                type="button"
                id="clear-saved-data-btn"
                onClick={() => {
                  setClearStorageFeedback(null);
                  setClearStorageConfirmOpen(true);
                }}
                className="flex-1 min-w-[155px] cursor-pointer rounded-xl border border-[#FC734D]/60 bg-[#FC734D]/15 py-3 font-display text-sm font-bold text-[#ff8866] hover:bg-[#FC734D]/25"
              >
                🗑️ CLEAR SAVED DATA
              </button>
              {useGameStore.getState().screen === 'playing' && (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    if (useGameStore.getState().isOnline) {
                      multiplayerClient.disconnectAndReset();
                    } else {
                      exitMatchToMenu();
                    }
                  }}
                  className="flex-1 min-w-[130px] cursor-pointer rounded-xl border border-[#0297DE]/40 bg-[#05121d] py-3 font-display text-sm font-bold text-[#f8fafc] hover:bg-[#081f30]"
                >
                  🚪 EXIT MATCH
                </button>
              )}
              <button
                type="button"
                onClick={close}
                className="flex-1 min-w-[120px] cursor-pointer rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] py-3 font-display text-base font-bold text-[#02070A] shadow-md transition hover:brightness-105"
              >
                DONE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Background Music Modal */}
      {activeModal === 'music' && (
        <div className="royal-modal-card music-modal-card modal-scroll flex w-full flex-col overflow-y-auto">
          <div className="flex shrink-0 items-center justify-between border-b border-[#0297DE]/25 pb-2.5">
            <h2 className="royal-modal-title music-modal-title">🎵 BACKGROUND MUSIC</h2>
            <button
              type="button"
              onClick={close}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#0297DE]/40 bg-[#05121d] text-base font-bold text-[#f8fafc] hover:border-[#38bdf8] hover:bg-[#081f30]"
            >
              ✕
            </button>
          </div>

          <div className="music-tracks-grid">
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
                  className="music-track-btn flex w-full cursor-pointer items-center justify-between gap-2 border text-left font-display font-bold transition-colors"
                  style={{
                    borderColor: active ? '#0297DE' : 'rgba(2, 151, 222, 0.25)',
                    background: active ? 'rgba(2, 151, 222, 0.24)' : 'rgba(5, 18, 29, 0.85)',
                    color: active ? '#38bdf8' : '#f8fafc',
                  }}
                >
                  <span className="truncate">{track.label}</span>
                  <span className="shrink-0">{active ? '🔊 Active' : track.id === 'custom' ? '📁 Upload' : '▶'}</span>
                </button>
              );
            })}
          </div>

          <div className="shrink-0">
            <div className="music-volume-label mb-1 flex justify-between font-display font-bold text-[#38bdf8]">
              <span>MUSIC VOLUME</span>
              <span className="tabular-nums text-[#f8fafc]">{Math.round((prefs.musicVolume ?? 0.45) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={prefs.musicVolume ?? 0.45}
              onChange={(e) => updatePrefs({ musicVolume: Number(e.target.value) })}
              className="w-full accent-[#0297DE]"
            />
          </div>

          <p className="music-rights-note shrink-0 rounded-lg border border-[#0297DE]/25 bg-[#05121d]/85 leading-snug text-[#94a3b8]">
            Audio Rights: All bundled soundtracks and sound effects are original Web Audio synthesizer compositions created for this app. Uploaded custom tracks stay strictly on your device.
          </p>

          <button
            type="button"
            onClick={close}
            className="music-done-btn w-full shrink-0 cursor-pointer rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] font-display font-bold text-[#02070A] shadow-md transition hover:brightness-105"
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

        const streakGems = progression.dailyStreak?.streakCurrency ?? 0;
        const canAffordWishGems = streakGems >= WISH_GEM_COST;

        return (
          <div className="royal-modal-card modal-scroll w-full max-w-[420px] max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#0297DE]/25 pb-3">
              <h2 className="royal-modal-title text-2xl">✨ LUCKY WISH</h2>
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-[#0297DE]/55 bg-[#0297DE]/18 px-2.5 py-1 font-display text-xs font-bold tabular-nums text-[#38bdf8]">
                  💎 {streakGems}
                </span>
                <button
                  type="button"
                  onClick={close}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#0297DE]/40 bg-[#05121d] font-bold text-[#f8fafc] hover:border-[#38bdf8] hover:bg-[#081f30]"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="frost-box p-3 text-xs text-[#f8fafc] space-y-1">
              <div className="font-bold text-[#38bdf8]">
                Seat {seat + 1}: {stripSeatTag(player?.name || `Player ${seat + 1}`)}
              </div>
              {used ? (
                <div className="text-[#94a3b8]">
                  Your 1x match Wish has already been rolled.
                </div>
              ) : isSet ? (
                <div>
                  Saved Wish:{' '}
                  <strong className="text-[#FC734D]">
                    {wishPair[0]} + {wishPair[1]}
                  </strong>{' '}
                  •{' '}
                  <span className="tabular-nums text-[#94a3b8]">
                    {rollsLeft > 0
                      ? `${rollsLeft} roll${rollsLeft === 1 ? '' : 's'} remaining before Roll unlocks`
                      : 'Countdown complete — ready to roll on your turn!'}
                  </span>
                </div>
              ) : (
                <div className="text-[#94a3b8]">
                  Set any dice pair (except 6 &amp; 6). Once saved, it unlocks after 4 rolls and can be rolled 1x per match.
                </div>
              )}
            </div>

            {used ? (
              <button
                type="button"
                disabled
                className="w-full cursor-not-allowed rounded-xl border border-[#0297DE]/25 bg-[#05121d] py-3 font-display text-base font-bold text-[#94a3b8]"
              >
                ✓ No More Wish
              </button>
            ) : !isSet ? (
              <div className="space-y-2.5">
                {isRewardedAdsEnabled() ? (
                  <>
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
                      className="w-full min-h-[46px] cursor-pointer rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] py-3 font-display text-base font-bold text-[#02070A] shadow-lg transition hover:brightness-105"
                    >
                      🎬 Set the Wish (Watch Ad)
                    </button>
                    <button
                      type="button"
                      onClick={() => useGemsForWishAction('set', seat)}
                      className={`w-full min-h-[44px] cursor-pointer rounded-xl border py-2.5 font-display text-sm font-bold tabular-nums transition ${
                        canAffordWishGems
                          ? 'border-[#0297DE]/70 bg-[#0297DE]/25 text-[#f8fafc] hover:bg-[#0297DE]/40'
                          : 'border-[#0297DE]/25 bg-[#05121d] text-[#94a3b8]'
                      }`}
                    >
                      💎 Set the Wish ({WISH_GEM_COST} 💎 • No Ad)
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => openWishModal(seat)}
                    className="w-full min-h-[46px] cursor-pointer rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] py-3 font-display text-base font-bold text-[#02070A] shadow-lg transition hover:brightness-105"
                  >
                    ✨ Set Lucky Wish (Free)
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={!canRollWishNow}
                  onClick={() => {
                    const executeWishRoll = () => {
                      setActiveModal(null);
                      if (isOnline) {
                        multiplayerClient.rollDice(true);
                      } else {
                        rollLocalDice(true);
                      }
                    };
                    if (!isRewardedAdsEnabled()) {
                      executeWishRoll();
                      return;
                    }
                    void showRewardedAd({
                      placement: 'wish_roll',
                      label: `Roll Lucky Wish (${wishPair[0]} & ${wishPair[1]})`,
                      onAdComplete: executeWishRoll,
                      onAdError: () => showToast('Watch the full ad to roll your Wish.'),
                    });
                  }}
                  className="w-full min-h-[48px] cursor-pointer rounded-xl px-4 py-2.5 font-display text-sm font-bold transition disabled:cursor-not-allowed"
                  style={{
                    background: canRollWishNow
                      ? 'linear-gradient(135deg, #FC734D, #ff8866)'
                      : 'rgba(5, 18, 29, 0.9)',
                    color: canRollWishNow ? '#02070A' : '#94a3b8',
                    border: canRollWishNow
                      ? '1px solid rgba(255, 136, 102, 0.85)'
                      : '1px solid rgba(2, 151, 222, 0.25)',
                  }}
                >
                  <div>{isRewardedAdsEnabled() ? '🎲 Roll the Wish (Watch Ad)' : '🎲 Roll Lucky Wish (Free)'}</div>
                  <div className="text-[11px] font-semibold opacity-90 tabular-nums">
                    {rollsLeft > 0
                      ? `Locked: ${rollsLeft} roll${rollsLeft === 1 ? '' : 's'} remaining`
                      : !isMyRollTurn
                        ? 'Wait for your roll turn'
                        : `Roll ${wishPair[0]} + ${wishPair[1]} now (1x per match)`}
                  </div>
                </button>

                {canRollWishNow && isRewardedAdsEnabled() && (
                  <button
                    type="button"
                    onClick={() => useGemsForWishAction('roll', seat)}
                    className={`w-full min-h-[44px] cursor-pointer rounded-xl border py-2.5 font-display text-sm font-bold tabular-nums transition ${
                      canAffordWishGems
                        ? 'border-[#0297DE]/70 bg-[#0297DE]/25 text-[#f8fafc] hover:bg-[#0297DE]/40'
                        : 'border-[#0297DE]/25 bg-[#05121d] text-[#94a3b8]'
                    }`}
                  >
                    💎 Roll Wish Now ({WISH_GEM_COST} 💎 • No Ad)
                  </button>
                )}

                {rollsLeft > 0 && (
                  <button
                    type="button"
                    id="wish-skip-cooldown-gems-btn"
                    onClick={() => useGemsForWishAction('skip_cooldown', seat)}
                    className={`w-full min-h-[44px] cursor-pointer rounded-xl border py-2.5 font-display text-sm font-bold tabular-nums transition ${
                      canAffordWishGems
                        ? 'border-[#0297DE]/75 bg-[#0297DE]/25 text-[#38bdf8] hover:bg-[#0297DE]/40'
                        : 'border-[#0297DE]/25 bg-[#05121d] text-[#94a3b8]'
                    }`}
                  >
                    ⚡ Skip {rollsLeft}-Roll Cooldown ({WISH_GEM_COST} 💎)
                  </button>
                )}

                {isRewardedAdsEnabled() ? (
                  <>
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
                      className="w-full min-h-[44px] cursor-pointer rounded-xl border border-[#FC734D]/55 bg-[#FC734D]/15 py-2.5 font-display text-sm font-bold text-[#ff8866] hover:bg-[#FC734D]/25"
                    >
                      ✏️ Change the Wish (Watch Ad) • Resets to 4 rolls
                    </button>

                    <button
                      type="button"
                      id="wish-reroll-gems-btn"
                      onClick={() => useGemsForWishAction('change', seat)}
                      className={`w-full min-h-[42px] cursor-pointer rounded-xl border py-2 font-display text-xs font-bold tabular-nums transition ${
                        canAffordWishGems
                          ? 'border-[#0297DE]/60 bg-[#0297DE]/20 text-[#38bdf8] hover:bg-[#0297DE]/35'
                          : 'border-[#0297DE]/25 bg-[#05121d] text-[#94a3b8]'
                      }`}
                    >
                      💎 Reroll / Change Wish ({WISH_GEM_COST} 💎 • No Ad)
                    </button>

                    <button
                      type="button"
                      id="wish-clear-ad-btn"
                      onClick={() => {
                        void showRewardedAd({
                          placement: 'wish_set',
                          label: 'Clear Lucky Wish',
                          onAdComplete: () => clearMatchWish(seat),
                          onAdError: () => showToast('Watch the full ad to clear your Wish.'),
                        });
                      }}
                      className="w-full min-h-[40px] cursor-pointer rounded-xl border border-[#0297DE]/35 bg-[#05121d] py-2 font-display text-xs font-bold text-[#94a3b8] hover:border-[#FC734D]/60 hover:text-[#ff8866]"
                    >
                      🗑️ Clear Wish (Watch Ad)
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openWishModal(seat)}
                      className="w-full min-h-[44px] cursor-pointer rounded-xl border border-[#FC734D]/55 bg-[#FC734D]/15 py-2.5 font-display text-sm font-bold text-[#ff8866] hover:bg-[#FC734D]/25"
                    >
                      ✏️ Change Wish (Free) • Resets to 4 rolls
                    </button>

                    <button
                      type="button"
                      id="wish-clear-ad-btn"
                      onClick={() => clearMatchWish(seat)}
                      className="w-full min-h-[40px] cursor-pointer rounded-xl border border-[#0297DE]/35 bg-[#05121d] py-2 font-display text-xs font-bold text-[#94a3b8] hover:border-[#FC734D]/60 hover:text-[#ff8866]"
                    >
                      🗑️ Clear Wish (Free)
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* 4b. Lucky Wish Picker Modal (Pre-Match Setup OR In-Match Ad-Unlocked Set/Change) */}
      {activeModal === 'wish' && (() => {
        const humanSeats = players
          .map((p, i) => ({ p, i }))
          .filter((x) => !x.p.isAI);
        const activeSeat =
          !gameStarted && players[wishSeat]?.isAI && humanSeats.length > 0
            ? humanSeats[0].i
            : wishSeat;
        const canClearSeat = gameStarted
          ? Boolean(wishSetThisMatch[activeSeat] && !wishUsedThisMatch[activeSeat])
          : Boolean(players[activeSeat]?.wishSet);

        return (
          <div className="royal-modal-card w-full max-w-[420px] space-y-4">
            <div className="flex items-center justify-between border-b border-[#0297DE]/25 pb-3">
              <h2 className="royal-modal-title text-2xl">✨ SET LUCKY WISH</h2>
              <button
                type="button"
                onClick={close}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#0297DE]/40 bg-[#05121d] font-bold text-[#f8fafc] hover:border-[#38bdf8] hover:bg-[#081f30]"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1.5 text-xs text-[#94a3b8]">
              <p>
                {gameStarted
                  ? 'Choose any 2 dice numbers (6 & 6 is not allowed). Saving starts a 4-roll countdown before rolling.'
                  : 'Set your free pre-match dice wish (6 & 6 is not allowed; starts with a 4-roll countdown).'}
              </p>
              <div className="rounded-lg border border-[#0297DE]/35 bg-[#0297DE]/12 px-2.5 py-1.5 text-[11px] text-[#38bdf8]">
                💡 Tip: Pairs totaling 7 (6+1, 5+2, or 4+3) can trigger Lucky 7 if board conditions are met!
              </div>
            </div>

            {!gameStarted ? (
              humanSeats.length > 0 ? (
                <select
                  value={activeSeat}
                  onChange={(e) => {
                    const nextSeat = Number(e.target.value);
                    setWishSeat(nextSeat);
                    const cur = players[nextSeat]?.wish || [6, 5];
                    setWishDraft([cur[0], cur[1]]);
                  }}
                  className="w-full rounded-xl border border-[#0297DE]/40 bg-[#02070A] px-3 py-2.5 text-sm font-semibold text-[#f8fafc] outline-none focus:border-[#38bdf8]"
                >
                  {humanSeats.map(({ p, i }) => (
                    <option key={i} value={i}>
                      Seat {i + 1}: {stripSeatTag(p.name)} {p.wishSet ? `(${p.wish.join(' + ')})` : '(Not set)'}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="rounded-xl border border-[#FC734D]/45 bg-[#FC734D]/12 px-3 py-2 text-xs font-semibold text-[#ff8866]">
                  Enable at least 1 human player to set a pre-match Wish (AI bots have no Wish).
                </div>
              )
            ) : (
              <div className="rounded-xl border border-[#0297DE]/35 bg-[#05121d] px-3 py-2 text-xs font-bold text-[#38bdf8]">
                Seat {activeSeat + 1}: {stripSeatTag(players[activeSeat]?.name || '')}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              {[0, 1].map((dieIdx) => (
                <div key={dieIdx} className="space-y-1.5">
                  <span className="font-display text-xs font-bold text-[#38bdf8]">
                    DIE {dieIdx + 1}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[1, 2, 3, 4, 5, 6].map((n) => {
                      const active = wishDraft[dieIdx] === n;
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() => {
                            const cur = [...wishDraft] as [number, number];
                            cur[dieIdx] = n;
                            if (cur[0] === 6 && cur[1] === 6) {
                              cur[1] = 5;
                              showToast('(6, 6) not allowed — adjusted to (6, 5)');
                            }
                            setWishDraft(cur);
                          }}
                          className="h-10 cursor-pointer rounded-xl font-display text-base font-bold transition-colors"
                          style={{
                            background: active ? '#FC734D' : 'rgba(5, 18, 29, 0.9)',
                            color: active ? '#02070A' : '#f8fafc',
                            border: active ? '2px solid #ff8866' : '1px solid rgba(2, 151, 222, 0.28)',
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

            <div className="space-y-2">
              <button
                type="button"
                disabled={!gameStarted && humanSeats.length === 0}
                onClick={() => {
                  if (gameStarted) {
                    setMatchWish(activeSeat, wishDraft);
                  } else {
                    const cur = [...wishDraft] as [number, number];
                    if (cur[0] === 6 && cur[1] === 6) cur[1] = 5;
                    updatePlayer(activeSeat, { wish: cur, wishSet: true });
                    showToast(`✨ Pre-match Wish set (${cur[0]} & ${cur[1]}) — starts with 4⏳!`);
                    close();
                  }
                }}
                className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] py-3 font-display text-base font-bold text-[#02070A] shadow-md transition hover:brightness-105 disabled:opacity-50"
              >
                {gameStarted ? 'SAVE WISH (4⏳ DELAY)' : 'CONFIRM WISH (FREE)'}
              </button>

              {canClearSeat && (
                <button
                  type="button"
                  onClick={() => {
                    if (gameStarted) {
                      clearMatchWish(activeSeat);
                    } else {
                      updatePlayer(activeSeat, { wishSet: false });
                      showToast('✨ Pre-match Wish cleared.');
                      close();
                    }
                  }}
                  className="w-full cursor-pointer rounded-xl border border-[#0297DE]/40 bg-[#05121d] py-2 font-display text-xs font-bold text-[#94a3b8] hover:border-[#FC734D]/60 hover:text-[#ff8866]"
                >
                  🗑️ Clear Wish
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* 5. Seat Profile / Chat / Voice (Crystal Mirror-Glass Window) */}
      {activeModal === 'profile' && profileSeatIdx !== null && (() => {
        const seatPlayer = players[profileSeatIdx];
        const isHumanSeat = !seatPlayer?.isAI;
        const isMyProfile = isOnline && mySeat === profileSeatIdx;
        const isSeatLocallyMuted = prefs.mutedSeats.includes(profileSeatIdx);

        return (
          <div className="mirror-message-card w-full max-w-[400px] space-y-4">
            <div className="flex items-center justify-between border-b border-[#0297DE]/30 pb-3">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/60 text-xl"
                  style={{ backgroundColor: getPlayerColor(profileSeatIdx, isTournament) }}
                >
                  {seatPlayer?.icon || '🤴'}
                </span>
                <div>
                  <h2
                    className="flex items-center gap-2 font-display text-xl font-bold text-[#f8fafc]"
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
                className="mirror-glass-btn flex h-9 w-9 cursor-pointer items-center justify-center rounded-full font-bold text-[#f8fafc]"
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
                className="cursor-pointer rounded-xl border border-[#ff8866] bg-[#FC734D] px-4 font-display text-sm font-bold text-[#02070A] shadow-md hover:bg-[#ff8866]"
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
                  className="mirror-glass-btn cursor-pointer truncate rounded-lg px-2 py-2 text-xs font-bold text-[#f8fafc] hover:border-[#38bdf8]"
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
                  className="mirror-glass-btn cursor-pointer rounded-xl py-2.5 font-display text-xs font-bold text-[#f8fafc]"
                  style={{
                    background: isSeatLocallyMuted
                      ? 'rgba(252, 115, 77, 0.35)'
                      : 'rgba(5, 18, 29, 0.85)',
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
                  className="mirror-glass-btn cursor-pointer rounded-xl border-[#0297DE]/75 bg-[#0297DE]/25 py-2.5 font-display text-xs font-bold text-[#38bdf8]"
                >
                  🗣️ SPEAK NOW
                </button>
              </div>
            )}

            {/* Per-Player Mute, Block & Report Controls for Remote Online Human Players */}
            {isOnline && isHumanSeat && !isMyProfile && (() => {
              const iBlockedThem = blockedWhisperSeats.includes(profileSeatIdx);
              const theyBlockedMe =
                mySeat !== null && (roomSeatBlocks[profileSeatIdx] ?? []).includes(mySeat);
              const bilateralBlocked = iBlockedThem || theyBlockedMe;
              return (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleSeatMute(profileSeatIdx)}
                      className="mirror-glass-btn cursor-pointer rounded-xl py-2 font-display text-xs font-bold text-[#f8fafc]"
                      style={{
                        background: isSeatLocallyMuted
                          ? 'rgba(252, 115, 77, 0.35)'
                          : 'rgba(5, 18, 29, 0.85)',
                      }}
                    >
                      {isSeatLocallyMuted ? '🔊 UNMUTE' : '🔇 MUTE'}
                    </button>
                    <button
                      type="button"
                      id={`profile-block-seat-${profileSeatIdx}`}
                      onClick={() =>
                        iBlockedThem ? unblockPlayerSeat(profileSeatIdx) : blockPlayerSeat(profileSeatIdx)
                      }
                      className={`mirror-glass-btn cursor-pointer rounded-xl py-2 font-display text-xs font-bold ${
                        iBlockedThem
                          ? 'border-[#FC734D]/75 bg-[#FC734D]/25 text-[#ff8866]'
                          : 'text-[#f8fafc]'
                      }`}
                    >
                      {iBlockedThem ? '🔓 UNBLOCK' : '🚫 BLOCK'}
                    </button>
                    <button
                      type="button"
                      id={`profile-report-seat-${profileSeatIdx}`}
                      onClick={() => openReportModal(profileSeatIdx)}
                      className="mirror-glass-btn cursor-pointer rounded-xl border-[#FC734D]/55 bg-[#FC734D]/15 py-2 font-display text-xs font-bold text-[#ff8866]"
                    >
                      🚩 REPORT
                    </button>
                  </div>
                  {bilateralBlocked && (
                    <div className="rounded-lg border border-[#FC734D]/45 bg-[#FC734D]/12 px-2.5 py-1.5 text-[11px] font-semibold text-[#ff8866]">
                      {iBlockedThem
                        ? 'Player blocked — chat, reactions, voice notes & whispers are hidden both ways.'
                        : 'Interaction blocked with this seat.'}
                    </div>
                  )}
                </div>
              );
            })()}

            {isOnline && (
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={handleProfileVoiceRecord}
                  className="mirror-glass-btn w-full cursor-pointer rounded-xl py-2.5 font-display text-sm font-bold text-[#f8fafc]"
                  style={{ background: recordingVoice ? 'rgba(252, 115, 77, 0.78)' : 'rgba(5, 18, 29, 0.85)' }}
                >
                  {recordingVoice ? '⏹️ STOP & SEND VOICE MSG' : '🎤 VOICE MSG (ALL)'}
                </button>
                <div className="flex items-center justify-between px-1 text-[10px] text-[#94a3b8]">
                  <span>🎙️ Relayed in temporary RAM only — never recorded or stored.</span>
                  <button
                    type="button"
                    onClick={() => openPrivacyModal('profile')}
                    className="cursor-pointer font-semibold text-[#38bdf8] underline"
                  >
                    Data Safety
                  </button>
                </div>
              </div>
            )}

            {isOnline && (() => {
              const recentVoice = chatMessages
                .filter((m) => !!m.audioData && m.kind !== 'whisper_in' && m.kind !== 'whisper_out')
                .slice(-3)
                .reverse();
              if (recentVoice.length === 0) return null;
              return (
                <div className="space-y-1.5 rounded-xl border border-[#0297DE]/30 bg-[#02070A]/80 p-2.5">
                  <div className="font-display text-[10px] font-bold text-[#38bdf8] uppercase">
                    🎤 Recent Voice Notes
                  </div>
                  <div className="flex flex-col gap-1">
                    {recentVoice.map((vn) => (
                      <div key={vn.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-[#f8fafc]">
                          {stripSeatTag(vn.sender)} ({vn.duration || 2}s)
                        </span>
                        <button
                          type="button"
                          onClick={() => playVoiceNote(vn.id)}
                          className="cursor-pointer rounded-full border border-[#38bdf8] bg-[#0297DE]/25 px-2.5 py-0.5 text-[11px] font-bold text-[#f8fafc] hover:bg-[#0297DE]/45"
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
              const iBlockedThem = blockedWhisperSeats.includes(profileSeatIdx);
              const theyBlockedMe =
                mySeat !== null && (roomSeatBlocks[profileSeatIdx] ?? []).includes(mySeat);
              const blockedEither = iBlockedThem || theyBlockedMe;
              return (
                <div className="space-y-2 rounded-2xl border border-[#c026ff]/60 bg-[#05121d]/90 p-3">
                  {incomingFromSeat && !blockedEither && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => playIncomingWhisper(profileSeatIdx)}
                        className="flex-1 cursor-pointer rounded-xl border border-[#c026ff] bg-[#c026ff]/30 py-2 font-display text-xs font-bold text-[#f8fafc] shadow hover:bg-[#c026ff]/45"
                      >
                        🔊 PLAY UNHEARD WHISPER ({incomingFromSeat.duration}s)
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissIncomingWhisper(profileSeatIdx)}
                        className="cursor-pointer rounded-xl border border-[#0297DE]/30 bg-[#02070A] px-2.5 py-2 text-xs font-bold text-[#f8fafc]"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!isRemoteConnected || blockedEither}
                    onClick={() => openWhisperModal([profileSeatIdx])}
                    className="w-full cursor-pointer rounded-xl border border-[#c026ff]/70 bg-[#c026ff]/25 py-2.5 font-display text-xs font-bold text-[#f8fafc] hover:bg-[#c026ff]/40 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {blockedEither ? '🚫 Whisper Blocked' : '🤫 Whisper'}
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
          <h2 className="royal-modal-title text-xl text-[#FC734D]">CAPTURE OPPORTUNITY!</h2>
          <p className="text-xs font-semibold leading-relaxed text-[#f8fafc]">
            Compulsory capture rule: if you finish your turn below the required captures, non-capturing candidate token(s) return to base!
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={turnAutoPlay}
              onClick={close}
              className="cursor-pointer rounded-xl border border-[#38bdf8]/60 bg-[#0297DE] py-3 font-display text-sm font-bold text-white shadow-md hover:bg-[#0284c7]"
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
              className="mirror-glass-btn cursor-pointer rounded-xl border-[#FC734D]/80 bg-[#FC734D]/25 py-3 font-display text-sm font-bold text-[#ff8866]"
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
              <span className="rounded-lg border border-[#0297DE]/50 bg-[#0297DE]/20 px-2.5 py-1 font-display text-xs font-bold text-[#38bdf8]">
                Penalty Protection
              </span>
              <span className="dice-silver-badge rounded-lg px-2.5 py-1 font-display text-xs font-bold tabular-nums">
                Saves Left This Match: {remainingSaves} / 2
              </span>
            </div>
            <div className="text-4xl">🛡️</div>
            <h2 className="royal-modal-title text-xl text-[#FC734D]">MISSED-CAPTURE PENALTY!</h2>
            <p className="text-xs font-semibold leading-relaxed text-[#f8fafc]">
              A compulsory capture is available on the track. Playing this move will trigger a missed-capture penalty sending your candidate token(s) back to base!
            </p>
            <div className="grid grid-cols-1 gap-2.5 pt-1">
              <button
                type="button"
                id="penalty-save-ad-btn"
                disabled={turnAutoPlay || remainingSaves <= 0}
                onClick={() => {
                  if (!isRewardedAdsEnabled()) {
                    resolvePenaltySave('save');
                    return;
                  }
                  void showRewardedAd({
                    placement: 'penalty_save',
                    label: 'Save Yourself from Capture Penalty',
                    onAdComplete: () => resolvePenaltySave('save'),
                    onAdError: () => showToast('Ad closed early — penalty not saved.'),
                  });
                }}
                className="w-full min-h-[48px] cursor-pointer rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] py-3 font-display text-base font-bold text-[#02070A] shadow-lg transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isRewardedAdsEnabled()
                  ? '🎬 Watch Ad & Save Yourself'
                  : `🛡️ Save Yourself (Free • ${remainingSaves} Left)`}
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
                className="w-full min-h-[42px] cursor-pointer rounded-xl border border-[#0297DE]/45 bg-[#05121d] py-2.5 font-display text-sm font-bold text-[#f8fafc] hover:border-[#38bdf8] hover:bg-[#081f30]"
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
          <p className="text-xs font-semibold leading-relaxed text-[#f8fafc]">
            Your lone token reached Centre Home (Gul)! Choose <strong className="text-[#FC734D]">GUL (ENTER)</strong> for a bonus turn, or <strong className="text-[#38bdf8]">PASS</strong> to keep it on your home path.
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
              className="cursor-pointer rounded-xl border border-[#ff8866] bg-gradient-to-r from-[#FC734D] to-[#ff8866] py-3 font-display text-base font-bold text-[#02070A] shadow-md transition hover:brightness-105"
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
              className="mirror-glass-btn cursor-pointer rounded-xl py-3 font-display text-base font-bold text-[#38bdf8]"
            >
              PASS
            </button>
          </div>
        </div>
      )}

      {/* 8. Tournament Rules Modal (Coming Soon Preview) */}
      {activeModal === 'tournamentRules' && (
        <div className="royal-modal-card w-full max-w-[440px] space-y-4">
          <div className="flex items-center justify-between border-b border-[#0297DE]/25 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="royal-modal-title text-2xl">🏆 {translate(prefs.language, 'tourney_rules_title')}</h2>
              <span className="dice-silver-badge rounded-md px-2 py-0.5 font-display text-[11px] font-bold tracking-wider uppercase">
                Coming soon • Casual (Unverified)
              </span>
            </div>
            <button
              type="button"
              onClick={close}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#0297DE]/40 bg-[#05121d] font-bold text-[#f8fafc] hover:border-[#38bdf8] hover:bg-[#081f30]"
            >
              ✕
            </button>
          </div>
          <div className="rounded-lg border border-[#0297DE]/35 bg-[#05121d]/90 px-3 py-1.5 text-[11px] font-semibold text-[#38bdf8]">
            Coming soon — Virtual points only (unverified standings). Zero real-money entry, wagering, or cash prizes.
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="frost-box p-3">
              <div className="font-display text-sm font-bold text-[#FC734D]">
                {translate(prefs.language, 'fee_title')}
              </div>
              <div className="mt-1 text-[#94a3b8]">{translate(prefs.language, 'fee_desc')}</div>
            </div>
            <div className="frost-box p-3">
              <div className="font-display text-sm font-bold text-[#00ff66]">
                {translate(prefs.language, 'reward_title')}
              </div>
              <div className="mt-1 text-[#94a3b8]">{translate(prefs.language, 'reward_desc')}</div>
            </div>
            <div className="frost-box p-3">
              <div className="font-display text-sm font-bold text-[#38bdf8]">
                {translate(prefs.language, 'm100_title')} / {translate(prefs.language, 'm1000_title')}
              </div>
              <div className="mt-1 text-[#94a3b8]">Virtual badge milestones unlocked at 100 &amp; 1,000 lifetime wins.</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              showToast('🏆 Tournament Mode is Coming soon!');
              close();
            }}
            className="w-full cursor-pointer rounded-xl border border-[#0297DE]/50 bg-[#05121d] py-3 font-display text-base font-bold text-[#38bdf8] hover:bg-[#081f30]"
          >
            🔒 Coming soon — Stay tuned
          </button>
        </div>
      )}

      {/* 9. Local / VS Bot Game Paused Modal (Disabled Online) */}
      {activeModal === 'paused' && !isOnline && (
        <div className="royal-modal-card w-full max-w-[390px] space-y-4 text-center">
          <div className="text-4xl">⏸️</div>
          <h2 className="royal-modal-title text-2xl">GAME PAUSED</h2>
          <p className="text-sm text-[#94a3b8]">
            Gameplay, animations, and the turn countdown timer are paused.
          </p>
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              id="resume-match-btn"
              onClick={() => {
                if (!isInterstitialAdsEnabled()) {
                  resumeLocalMatch();
                  return;
                }
                void showInterstitialAd({
                  placement: 'timer_resume',
                  label: 'Resuming Match',
                  onAdComplete: () => resumeLocalMatch(),
                  onAdError: () => resumeLocalMatch(),
                });
              }}
              className="w-full min-h-[46px] cursor-pointer rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] py-3 font-display text-base font-bold text-[#02070A] shadow-lg transition hover:brightness-105"
            >
              ▶ RESUME MATCH
            </button>
            <button
              type="button"
              onClick={exitMatchToMenu}
              className="w-full min-h-[42px] cursor-pointer rounded-xl border border-[#0297DE]/40 bg-[#05121d] py-2.5 font-display text-sm font-bold text-[#f8fafc] hover:border-[#38bdf8] hover:bg-[#081f30]"
            >
              Exit to Main Menu
            </button>
          </div>
        </div>
      )}

      {/* 10. Local / VS Bot 2x Save Token Prompt (Disabled Online) */}
      {activeModal === 'saveToken' && !isOnline && pendingSaveToken && (() => {
        const usedCount = saveTokenUsedThisMatch[pendingSaveToken.victimSeat] ?? 0;
        const leftCount = Math.max(0, 2 - usedCount);
        return (
        <div className="royal-modal-card w-full max-w-[410px] space-y-4 text-center">
          <div className="flex items-center justify-between">
            <span className="rounded-lg border border-[#0297DE]/50 bg-[#0297DE]/20 px-2.5 py-1 font-display text-xs font-bold text-[#38bdf8]">
              2x Match Shield ({leftCount} left)
            </span>
            <span className="rounded-lg border border-[#FC734D]/60 bg-[#FC734D]/20 px-2.5 py-1 font-display text-xs font-bold tabular-nums text-[#ff8866]">
              ⏳ {pendingSaveToken.secondsLeft}s
            </span>
          </div>
          <div className="text-4xl">🛡️</div>
          <h2 className="royal-modal-title text-2xl">SAVE YOUR TOKEN?</h2>
          <p className="text-sm text-[#f8fafc] leading-relaxed">
            <strong className="text-[#38bdf8]">{pendingSaveToken.victimName}</strong>&apos;s token is about to be captured!{' '}
            {isRewardedAdsEnabled()
              ? `Watch a short ad to protect it from returning to base (${leftCount} of 2 left this match).`
              : `Use a free shield (${leftCount} of 2 left this match) to protect it from returning to base.`}
          </p>
          <div className="grid grid-cols-1 gap-2.5 pt-1">
            <button
              type="button"
              id="save-token-ad-btn"
              onClick={() => {
                if (!isRewardedAdsEnabled()) {
                  resolveSaveToken('save');
                  return;
                }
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
              className="w-full min-h-[48px] cursor-pointer rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] py-3 font-display text-base font-bold text-[#02070A] shadow-lg transition hover:brightness-105"
            >
              {isRewardedAdsEnabled() ? `🎬 Save Token (Watch Ad • ${leftCount} left)` : `🛡️ Save Token (Free Shield • ${leftCount} left)`}
            </button>
            <button
              type="button"
              id="accept-capture-btn"
              onClick={() => resolveSaveToken('accept')}
              className="w-full min-h-[42px] cursor-pointer rounded-xl border border-[#0297DE]/45 bg-[#05121d] py-2.5 font-display text-sm font-bold text-[#f8fafc] hover:border-[#38bdf8] hover:bg-[#081f30]"
            >
              Accept Capture
            </button>
          </div>
        </div>
        );
      })()}

      <WhisperComposerModal />
    </div>
  );
};
