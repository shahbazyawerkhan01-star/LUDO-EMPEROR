import { useSyncExternalStore } from 'react';
import { CLASSIC_COLORS, stripSeatTag, type PlayerConfig, type PlayerStats, type RankingEntry } from '../game/rules';
import { safeStorage } from './storage';

export const MATCH_HISTORY_STORAGE_KEY = 'ludo5_match_history_v1';
export const MAX_MATCH_HISTORY_RECORDS = 100;
const SEAT_COUNT = 5;

export interface MatchHistoryPlayerRow {
  idx: number;
  name: string;
  avatar: string;
  ai: boolean;
  isActive: boolean;
  pct: number;
  captures: number;
  timesCaptured: number;
  penalties: number;
  rank: number;
  purse?: number;
}

export interface MatchHistoryRecord {
  id: string;
  matchKey: string;
  playedAt: number;
  mode: string;
  isOnline: boolean;
  winnerIdx: number;
  winnerName: string;
  winnerAvatar: string;
  personalSeat: number;
  won: boolean;
  personalCaptures: number;
  personalTimesCaptured: number;
  durationSec: number | null;
  players: MatchHistoryPlayerRow[];
}

export interface MatchHistorySummary {
  totalGames: number;
  wins: number;
  losses: number;
  winRatePct: number;
  totalCapturesMade: number;
  totalTimesCaptured: number;
  minDurationSec: number | null;
  maxDurationSec: number | null;
}

export interface RecordCompletedMatchPlayerInput {
  name?: string;
  icon?: string;
  avatar?: string;
  isAI?: boolean;
  ai?: boolean;
  isActive?: boolean;
  balance?: number;
}

export interface RecordCompletedMatchInput {
  matchKey: string;
  playedAt?: number;
  mode?: string;
  isOnline: boolean;
  isTournament?: boolean;
  winnerIdx: number;
  mySeat?: number | null;
  durationSec?: number | null;
  players: Array<RecordCompletedMatchPlayerInput | PlayerConfig>;
  activeSeats?: boolean[];
  rankings?: RankingEntry[];
  playerStats?: PlayerStats[];
  balances?: Record<string, number>;
}

const listeners = new Set<() => void>();
const EMPTY_HISTORY: MatchHistoryRecord[] = [];
let cachedRaw: string | null | undefined = undefined;
let cachedRecords: MatchHistoryRecord[] = EMPTY_HISTORY;
let storageListenerBound = false;

function notifyListeners(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

function sanitizeDuration(val: unknown): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return null;
  return Math.max(1, Math.round(val));
}

function sanitizePlayerRow(raw: unknown, fallbackIdx: number): MatchHistoryPlayerRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const idx =
    typeof r.idx === 'number' && Number.isInteger(r.idx) && r.idx >= 0 && r.idx < SEAT_COUNT
      ? r.idx
      : fallbackIdx;
  const name = typeof r.name === 'string' && r.name.trim() ? stripSeatTag(r.name) : `Player ${idx + 1}`;
  const avatar = typeof r.avatar === 'string' && r.avatar.trim() ? r.avatar : '🎲';
  const purse =
    typeof r.purse === 'number' && Number.isFinite(r.purse) ? r.purse : undefined;
  return {
    idx,
    name,
    avatar,
    ai: Boolean(r.ai),
    isActive: r.isActive === undefined ? true : Boolean(r.isActive),
    pct: typeof r.pct === 'number' && Number.isFinite(r.pct) ? Math.max(0, Math.min(100, Math.round(r.pct))) : 0,
    captures: typeof r.captures === 'number' && Number.isFinite(r.captures) ? Math.max(0, Math.round(r.captures)) : 0,
    timesCaptured:
      typeof r.timesCaptured === 'number' && Number.isFinite(r.timesCaptured)
        ? Math.max(0, Math.round(r.timesCaptured))
        : 0,
    penalties:
      typeof r.penalties === 'number' && Number.isFinite(r.penalties)
        ? Math.max(0, Math.round(r.penalties))
        : 0,
    rank:
      typeof r.rank === 'number' && Number.isFinite(r.rank) && r.rank >= 1
        ? Math.round(r.rank)
        : idx + 1,
    ...(purse !== undefined ? { purse } : {}),
  };
}

function sanitizeRecord(raw: unknown): MatchHistoryRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.matchKey !== 'string' || !r.matchKey.trim()) return null;
  if (!Array.isArray(r.players)) return null;

  const players: MatchHistoryPlayerRow[] = [];
  for (let i = 0; i < SEAT_COUNT; i++) {
    const row = sanitizePlayerRow(r.players[i], i);
    if (!row) return null;
    players.push(row);
  }

  const winnerIdx =
    typeof r.winnerIdx === 'number' && Number.isInteger(r.winnerIdx) && r.winnerIdx >= 0 && r.winnerIdx < SEAT_COUNT
      ? r.winnerIdx
      : 0;
  const personalSeat =
    typeof r.personalSeat === 'number' &&
    Number.isInteger(r.personalSeat) &&
    r.personalSeat >= 0 &&
    r.personalSeat < SEAT_COUNT
      ? r.personalSeat
      : 0;
  const winnerRow = players.find((p) => p.idx === winnerIdx) || players[0];
  const personalRow = players.find((p) => p.idx === personalSeat) || players[0];

  const playedAt =
    typeof r.playedAt === 'number' && Number.isFinite(r.playedAt) && r.playedAt > 0
      ? Math.round(r.playedAt)
      : Date.now();

  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id : `mh_${playedAt}_${winnerIdx}`,
    matchKey: r.matchKey.trim(),
    playedAt,
    mode: typeof r.mode === 'string' && r.mode.trim() ? r.mode : r.isOnline ? 'Online' : '5-Way',
    isOnline: Boolean(r.isOnline),
    winnerIdx,
    winnerName:
      typeof r.winnerName === 'string' && r.winnerName.trim()
        ? stripSeatTag(r.winnerName)
        : winnerRow.name,
    winnerAvatar:
      typeof r.winnerAvatar === 'string' && r.winnerAvatar.trim()
        ? r.winnerAvatar
        : winnerRow.avatar,
    personalSeat,
    won: typeof r.won === 'boolean' ? r.won : personalSeat === winnerIdx,
    personalCaptures:
      typeof r.personalCaptures === 'number' && Number.isFinite(r.personalCaptures)
        ? Math.max(0, Math.round(r.personalCaptures))
        : personalRow.captures,
    personalTimesCaptured:
      typeof r.personalTimesCaptured === 'number' && Number.isFinite(r.personalTimesCaptured)
        ? Math.max(0, Math.round(r.personalTimesCaptured))
        : personalRow.timesCaptured,
    durationSec: sanitizeDuration(r.durationSec),
    players,
  };
}

function parseHistoryRaw(raw: string | null): MatchHistoryRecord[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seenKeys = new Set<string>();
    const out: MatchHistoryRecord[] = [];
    for (const item of parsed) {
      const rec = sanitizeRecord(item);
      if (!rec || seenKeys.has(rec.matchKey)) continue;
      seenKeys.add(rec.matchKey);
      out.push(rec);
    }
    out.sort((a, b) => b.playedAt - a.playedAt);
    return out.slice(0, MAX_MATCH_HISTORY_RECORDS);
  } catch {
    return [];
  }
}

function refreshCache(): MatchHistoryRecord[] {
  const raw = safeStorage.getItem(MATCH_HISTORY_STORAGE_KEY);
  if (raw === cachedRaw) {
    return cachedRecords;
  }
  cachedRaw = raw;
  const parsed = parseHistoryRaw(raw);
  cachedRecords = parsed.length > 0 ? parsed : EMPTY_HISTORY;
  return cachedRecords;
}

export function loadMatchHistory(): MatchHistoryRecord[] {
  return [...refreshCache()];
}

export function clearMatchHistory(): void {
  safeStorage.removeItem(MATCH_HISTORY_STORAGE_KEY);
  cachedRaw = null;
  cachedRecords = EMPTY_HISTORY;
  notifyListeners();
}

export function resolvePersonalSeat(
  isOnline: boolean,
  mySeat: number | null | undefined,
  rows: Array<{ idx: number; ai: boolean; isActive: boolean }>,
): number {
  if (isOnline) {
    if (typeof mySeat === 'number' && Number.isInteger(mySeat) && mySeat >= 0 && mySeat < SEAT_COUNT) {
      return mySeat;
    }
    return 0;
  }
  const firstHuman = rows.find((r) => r.isActive && !r.ai);
  if (firstHuman) return firstHuman.idx;
  const firstActive = rows.find((r) => r.isActive);
  return firstActive ? firstActive.idx : 0;
}

export function recordCompletedMatch(input: RecordCompletedMatchInput): MatchHistoryRecord | null {
  const matchKey = typeof input.matchKey === 'string' ? input.matchKey.trim() : '';
  if (!matchKey) return null;

  const existing = refreshCache();
  const duplicate = existing.find((r) => r.matchKey === matchKey);
  if (duplicate) {
    return duplicate;
  }

  const rankingsBySeat = new Map<number, RankingEntry>();
  if (Array.isArray(input.rankings)) {
    for (const r of input.rankings) {
      if (typeof r?.seat === 'number' && r.seat >= 0 && r.seat < SEAT_COUNT) {
        rankingsBySeat.set(r.seat, r);
      }
    }
  }

  const winnerIdx =
    typeof input.winnerIdx === 'number' &&
    Number.isInteger(input.winnerIdx) &&
    input.winnerIdx >= 0 &&
    input.winnerIdx < SEAT_COUNT
      ? input.winnerIdx
      : 0;

  const players: MatchHistoryPlayerRow[] = Array.from({ length: SEAT_COUNT }, (_, idx) => {
    const p = input.players?.[idx] || {};
    const r = rankingsBySeat.get(idx);
    const stat = input.playerStats?.[idx];
    const rawName = r?.name || p.name || `Player ${idx + 1}`;
    const cleanName = stripSeatTag(rawName);
    const pRec = p as RecordCompletedMatchPlayerInput;
    const avatar =
      (typeof pRec.avatar === 'string' && pRec.avatar.trim()) ||
      (typeof pRec.icon === 'string' && pRec.icon.trim()) ||
      '🎲';
    const ai = Boolean('isAI' in p ? p.isAI : 'ai' in p ? p.ai : false);
    const isActive =
      Array.isArray(input.activeSeats) && typeof input.activeSeats[idx] === 'boolean'
        ? input.activeSeats[idx]
        : typeof (p as RecordCompletedMatchPlayerInput).isActive === 'boolean'
          ? Boolean((p as RecordCompletedMatchPlayerInput).isActive)
          : true;
    const pct =
      typeof r?.percentage === 'number' && Number.isFinite(r.percentage)
        ? Math.max(0, Math.min(100, Math.round(r.percentage)))
        : idx === winnerIdx
          ? 100
          : 0;
    const captures =
      typeof r?.captures_made === 'number'
        ? r.captures_made
        : typeof stat?.captures_made === 'number'
          ? stat.captures_made
          : 0;
    const timesCaptured =
      typeof r?.times_captured === 'number'
        ? r.times_captured
        : typeof stat?.times_captured === 'number'
          ? stat.times_captured
          : 0;
    const penalties =
      typeof r?.penalties === 'number'
        ? r.penalties
        : typeof stat?.penalties === 'number'
          ? stat.penalties
          : 0;
    const rank =
      typeof r?.rank === 'number' && r.rank >= 1
        ? r.rank
        : idx === winnerIdx
          ? 1
          : idx + 1;

    let purse: number | undefined;
    if (typeof (p as RecordCompletedMatchPlayerInput).balance === 'number') {
      purse = (p as RecordCompletedMatchPlayerInput).balance;
    } else if (input.isTournament && input.balances) {
      purse = input.balances[rawName] ?? input.balances[cleanName];
    }

    return {
      idx,
      name: cleanName,
      avatar,
      ai,
      isActive,
      pct,
      captures: Math.max(0, Math.round(captures)),
      timesCaptured: Math.max(0, Math.round(timesCaptured)),
      penalties: Math.max(0, Math.round(penalties)),
      rank,
      ...(purse !== undefined && Number.isFinite(purse) ? { purse } : {}),
    };
  });

  const personalSeat = resolvePersonalSeat(input.isOnline, input.mySeat, players);
  const personalRow = players[personalSeat] || players[0];
  const winnerRow = players[winnerIdx] || players[0];
  const playedAt =
    typeof input.playedAt === 'number' && Number.isFinite(input.playedAt) && input.playedAt > 0
      ? Math.round(input.playedAt)
      : Date.now();
  const mode =
    typeof input.mode === 'string' && input.mode.trim()
      ? input.mode.trim()
      : input.isOnline
        ? 'Online'
        : input.isTournament
          ? 'Tournament'
          : '5-Way';

  const record: MatchHistoryRecord = {
    id: `mh_${playedAt}_${Math.random().toString(36).slice(2, 7)}`,
    matchKey,
    playedAt,
    mode,
    isOnline: Boolean(input.isOnline),
    winnerIdx,
    winnerName: winnerRow.name,
    winnerAvatar: winnerRow.avatar,
    personalSeat,
    won: personalSeat === winnerIdx,
    personalCaptures: personalRow.captures,
    personalTimesCaptured: personalRow.timesCaptured,
    durationSec: sanitizeDuration(input.durationSec),
    players,
  };

  const next = [record, ...existing].slice(0, MAX_MATCH_HISTORY_RECORDS);
  const serialized = JSON.stringify(next);
  safeStorage.setItem(MATCH_HISTORY_STORAGE_KEY, serialized);
  cachedRaw = serialized;
  cachedRecords = next;
  notifyListeners();
  return record;
}

export function computeMatchHistorySummary(records: MatchHistoryRecord[]): MatchHistorySummary {
  const totalGames = records.length;
  let wins = 0;
  let totalCapturesMade = 0;
  let totalTimesCaptured = 0;
  let minDurationSec: number | null = null;
  let maxDurationSec: number | null = null;

  for (const rec of records) {
    if (rec.won) wins += 1;
    totalCapturesMade += Math.max(0, rec.personalCaptures || 0);
    totalTimesCaptured += Math.max(0, rec.personalTimesCaptured || 0);
    if (typeof rec.durationSec === 'number' && Number.isFinite(rec.durationSec) && rec.durationSec > 0) {
      if (minDurationSec === null || rec.durationSec < minDurationSec) {
        minDurationSec = rec.durationSec;
      }
      if (maxDurationSec === null || rec.durationSec > maxDurationSec) {
        maxDurationSec = rec.durationSec;
      }
    }
  }

  const losses = totalGames - wins;
  const winRatePct = totalGames > 0 ? Math.round((wins / totalGames) * 100) : 0;

  return {
    totalGames,
    wins,
    losses,
    winRatePct,
    totalCapturesMade,
    totalTimesCaptured,
    minDurationSec,
    maxDurationSec,
  };
}

export function formatHistoryDuration(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return '--:--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getSeatAccentColor(seatIdx: number, mode?: string): string {
  const isTourn = mode === 'Tournament';
  const idx = ((seatIdx % SEAT_COUNT) + SEAT_COUNT) % SEAT_COUNT;
  if (isTourn) {
    const tourn = ['#00d4ff', '#ff6700', '#00ff00', '#ff0000', '#ccff00'];
    return tourn[idx];
  }
  return CLASSIC_COLORS[idx];
}

function ensureWindowStorageListener(): void {
  if (storageListenerBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return;
  }
  storageListenerBound = true;
  window.addEventListener('storage', (ev) => {
    if (ev.key === null || ev.key === MATCH_HISTORY_STORAGE_KEY) {
      cachedRaw = undefined;
      refreshCache();
      notifyListeners();
    }
  });
}

export function subscribeMatchHistory(listener: () => void): () => void {
  ensureWindowStorageListener();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getMatchHistorySnapshot(): MatchHistoryRecord[] {
  return refreshCache();
}

function getServerMatchHistorySnapshot(): MatchHistoryRecord[] {
  return EMPTY_HISTORY;
}

export function useMatchHistory(): MatchHistoryRecord[] {
  return useSyncExternalStore(
    subscribeMatchHistory,
    getMatchHistorySnapshot,
    getServerMatchHistorySnapshot,
  );
}
