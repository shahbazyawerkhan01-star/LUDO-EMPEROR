import type { AdaptiveAiScoringModifiers } from '../game/rules';
import { safeStorage } from './storage';

/**
 * 100% Device-Only Per-User Adaptive AI Learning Profile
 * ------------------------------------------------------
 * - Stored strictly in browser localStorage (`ludo5_ai_trained_profile_v1` +
 *   backup marker `ludo5_ai_trained_marker_v1`).
 * - NEVER touches Supabase, fetch, WebSockets, or online multiplayer rooms.
 * - Fair-play safe: only adjusts bounded local AI move-scoring preferences;
 *   never alters dice RNG or game legality.
 */

export const AI_ADAPTIVE_PROFILE_KEY = 'ludo5_ai_trained_profile_v1';
export const AI_ADAPTIVE_MARKER_KEY = 'ludo5_ai_trained_marker_v1';

export const NON_AI_APP_STORAGE_KEYS: readonly string[] = [
  'ludo_dethroned_winstats_v2',
  'ludo_dethroned_prefs_v2',
  'ludo_dethroned_players_v2',
  'ludo_5way_progression_v1',
  'ludo5_match_history_v1',
  'ludo_online_name',
  'ludo_online_wish',
  'ludo_online_wish_set',
  'ludo_room_code',
  'ludo_player_token',
  'ludo_seat_index',
];

export interface WishHabitSummary {
  recentPairs: Array<[number, number]>;
  totalWishesSet: number;
  lucky7WishCount: number;
  highSumWishCount: number;
}

export interface AiAdaptiveProfile {
  version: 1;
  skillLevel: number;
  aggression: number;
  riskTolerance: number;
  captureRate: number;
  safePlayRate: number;
  wishHabits: WishHabitSummary;
  gamesPlayed: number;
  winsAgainstAi: number;
  humanMovesObserved: number;
  lastUpdated: number;
}

export interface AiAdaptiveMarker {
  version: 1;
  createdAt: number;
  lastUpdated: number;
  gamesPlayed: number;
  skillLevel: number;
}

export interface HumanMoveObservation {
  capturedCount: number;
  landedSafeOrStack: boolean;
  landedExposed: boolean;
  enteredColoredOrHome: boolean;
}

export interface ClearStorageResult {
  keptAiProfile: boolean;
  clearedKeys: string[];
  profile: AiAdaptiveProfile;
  message: string;
}

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function round3(val: number): number {
  return Math.round(val * 1000) / 1000;
}

function sanitizeWishPair(pair: unknown): [number, number] | null {
  if (!Array.isArray(pair) || pair.length < 2) return null;
  const w1 = clampInt(pair[0], 1, 6, 0);
  let w2 = clampInt(pair[1], 1, 6, 0);
  if (w1 < 1 || w2 < 1) return null;
  if (w1 === 6 && w2 === 6) w2 = 5;
  return [w1, w2];
}

export function createDefaultAiAdaptiveProfile(nowMs = Date.now()): AiAdaptiveProfile {
  return {
    version: 1,
    skillLevel: 35,
    aggression: 0.5,
    riskTolerance: 0.5,
    captureRate: 0.25,
    safePlayRate: 0.45,
    wishHabits: {
      recentPairs: [],
      totalWishesSet: 0,
      lucky7WishCount: 0,
      highSumWishCount: 0,
    },
    gamesPlayed: 0,
    winsAgainstAi: 0,
    humanMovesObserved: 0,
    lastUpdated: Number.isFinite(nowMs) && nowMs > 0 ? Math.round(nowMs) : Date.now(),
  };
}

export function sanitizeAiAdaptiveProfile(raw: unknown): AiAdaptiveProfile {
  const def = createDefaultAiAdaptiveProfile();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Record<string, unknown>;

  const gamesPlayed = clampInt(r.gamesPlayed, 0, 1_000_000, def.gamesPlayed);
  const winsAgainstAi = clampInt(r.winsAgainstAi, 0, gamesPlayed, def.winsAgainstAi);
  const humanMovesObserved = clampInt(r.humanMovesObserved, 0, 10_000_000, def.humanMovesObserved);

  const rawHabits =
    r.wishHabits && typeof r.wishHabits === 'object'
      ? (r.wishHabits as Record<string, unknown>)
      : {};
  const recentPairs: Array<[number, number]> = [];
  if (Array.isArray(rawHabits.recentPairs)) {
    for (const item of rawHabits.recentPairs.slice(-10)) {
      const clean = sanitizeWishPair(item);
      if (clean) recentPairs.push(clean);
    }
  }

  return {
    version: 1,
    skillLevel: Math.round(clamp(r.skillLevel, 0, 100, def.skillLevel) * 10) / 10,
    aggression: round3(clamp(r.aggression, 0, 1, def.aggression)),
    riskTolerance: round3(clamp(r.riskTolerance, 0, 1, def.riskTolerance)),
    captureRate: round3(clamp(r.captureRate, 0, 1, def.captureRate)),
    safePlayRate: round3(clamp(r.safePlayRate, 0, 1, def.safePlayRate)),
    wishHabits: {
      recentPairs,
      totalWishesSet: clampInt(rawHabits.totalWishesSet, 0, 1_000_000, 0),
      lucky7WishCount: clampInt(rawHabits.lucky7WishCount, 0, 1_000_000, 0),
      highSumWishCount: clampInt(rawHabits.highSumWishCount, 0, 1_000_000, 0),
    },
    gamesPlayed,
    winsAgainstAi,
    humanMovesObserved,
    lastUpdated: clampInt(r.lastUpdated, 1, 9_999_999_999_999, def.lastUpdated),
  };
}

export function hasAiAdaptiveTrainedFile(): boolean {
  return Boolean(
    safeStorage.getItem(AI_ADAPTIVE_PROFILE_KEY) ||
      safeStorage.getItem(AI_ADAPTIVE_MARKER_KEY),
  );
}

export function loadAiAdaptiveMarker(): AiAdaptiveMarker | null {
  const raw = safeStorage.getItem(AI_ADAPTIVE_MARKER_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      version: 1,
      createdAt: clampInt(parsed.createdAt, 1, 9_999_999_999_999, Date.now()),
      lastUpdated: clampInt(parsed.lastUpdated, 1, 9_999_999_999_999, Date.now()),
      gamesPlayed: clampInt(parsed.gamesPlayed, 0, 1_000_000, 0),
      skillLevel: Math.round(clamp(parsed.skillLevel, 0, 100, 35) * 10) / 10,
    };
  } catch {
    return null;
  }
}

export function loadAiAdaptiveProfile(): AiAdaptiveProfile {
  const raw = safeStorage.getItem(AI_ADAPTIVE_PROFILE_KEY);
  if (!raw) return createDefaultAiAdaptiveProfile();
  try {
    const parsed = JSON.parse(raw);
    return sanitizeAiAdaptiveProfile(parsed);
  } catch {
    return createDefaultAiAdaptiveProfile();
  }
}

export function saveAiAdaptiveProfile(profile: AiAdaptiveProfile): AiAdaptiveProfile {
  const clean = sanitizeAiAdaptiveProfile({
    ...profile,
    lastUpdated:
      typeof profile.lastUpdated === 'number' && Number.isFinite(profile.lastUpdated) && profile.lastUpdated > 0
        ? profile.lastUpdated
        : Date.now(),
  });
  safeStorage.setItem(AI_ADAPTIVE_PROFILE_KEY, JSON.stringify(clean));

  const existingMarker = loadAiAdaptiveMarker();
  const marker: AiAdaptiveMarker = {
    version: 1,
    createdAt: existingMarker?.createdAt ?? clean.lastUpdated,
    lastUpdated: clean.lastUpdated,
    gamesPlayed: clean.gamesPlayed,
    skillLevel: clean.skillLevel,
  };
  safeStorage.setItem(AI_ADAPTIVE_MARKER_KEY, JSON.stringify(marker));
  return clean;
}

/**
 * Updates per-user adaptive AI profile gradually from a single human move in LOCAL mode only.
 * Online matches (`isOnline === true`) are strictly ignored.
 */
export function recordHumanMoveObservation(
  obs: HumanMoveObservation,
  isOnline: boolean,
  nowMs = Date.now(),
): AiAdaptiveProfile | null {
  if (isOnline) return null;
  const cur = loadAiAdaptiveProfile();
  const alpha = 0.07;

  const didCapture = obs.capturedCount > 0 ? 1 : 0;
  const didSafe = obs.landedSafeOrStack ? 1 : 0;

  const nextCaptureRate = cur.captureRate * (1 - alpha) + didCapture * alpha;
  const nextSafePlayRate = cur.safePlayRate * (1 - alpha) + didSafe * alpha;

  let aggrDelta = 0;
  if (obs.capturedCount > 0) aggrDelta += 0.025 * Math.min(2, obs.capturedCount);
  else if (obs.landedSafeOrStack) aggrDelta -= 0.012;
  if (obs.landedExposed) aggrDelta += 0.008;

  let riskDelta = 0;
  if (obs.landedExposed) riskDelta += 0.028;
  else if (obs.landedSafeOrStack) riskDelta -= 0.018;

  let skillDelta = 0;
  if (obs.capturedCount > 0) skillDelta += 0.35;
  if (obs.enteredColoredOrHome) skillDelta += 0.3;
  if (obs.landedSafeOrStack) skillDelta += 0.12;
  if (obs.landedExposed && obs.capturedCount === 0) skillDelta -= 0.14;

  return saveAiAdaptiveProfile({
    ...cur,
    skillLevel: clamp(cur.skillLevel + skillDelta, 0, 100, cur.skillLevel),
    aggression: clamp(cur.aggression + aggrDelta, 0.05, 0.95, cur.aggression),
    riskTolerance: clamp(cur.riskTolerance + riskDelta, 0.05, 0.95, cur.riskTolerance),
    captureRate: clamp(nextCaptureRate, 0, 1, cur.captureRate),
    safePlayRate: clamp(nextSafePlayRate, 0, 1, cur.safePlayRate),
    humanMovesObserved: cur.humanMovesObserved + 1,
    lastUpdated: nowMs,
  });
}

/**
 * Records a human Lucky Wish dice pair set in LOCAL mode only.
 */
export function recordHumanWishHabit(
  pair: [number, number],
  isOnline: boolean,
  nowMs = Date.now(),
): AiAdaptiveProfile | null {
  if (isOnline) return null;
  const cleanPair = sanitizeWishPair(pair);
  if (!cleanPair) return null;
  const cur = loadAiAdaptiveProfile();
  const sum = cleanPair[0] + cleanPair[1];
  const isLucky7 = sum === 7 ? 1 : 0;
  const isHighSum = sum >= 10 ? 1 : 0;

  return saveAiAdaptiveProfile({
    ...cur,
    skillLevel: clamp(cur.skillLevel + (isLucky7 ? 0.45 : 0.1), 0, 100, cur.skillLevel),
    aggression: clamp(cur.aggression + (isHighSum ? 0.015 : 0), 0.05, 0.95, cur.aggression),
    riskTolerance: clamp(cur.riskTolerance + (isHighSum ? 0.012 : -0.005), 0.05, 0.95, cur.riskTolerance),
    wishHabits: {
      recentPairs: [...cur.wishHabits.recentPairs, cleanPair].slice(-10),
      totalWishesSet: cur.wishHabits.totalWishesSet + 1,
      lucky7WishCount: cur.wishHabits.lucky7WishCount + isLucky7,
      highSumWishCount: cur.wishHabits.highSumWishCount + isHighSum,
    },
    lastUpdated: nowMs,
  });
}

/**
 * Updates match-end statistics and skill adaptation ONLY for offline matches with AI opponents.
 */
export function recordLocalMatchOutcomeAgainstAi(
  input: {
    won: boolean;
    humanCaptures: number;
    humanTimesCaptured: number;
    hasAiOpponents: boolean;
    isOnline: boolean;
  },
  nowMs = Date.now(),
): AiAdaptiveProfile | null {
  if (input.isOnline || !input.hasAiOpponents) return null;
  const cur = loadAiAdaptiveProfile();

  const capBonus = Math.min(2.5, Math.max(0, input.humanCaptures) * 0.45);
  const lossPenalty = Math.min(2.0, Math.max(0, input.humanTimesCaptured) * 0.25);
  const outcomeDelta = input.won ? 3.5 + capBonus * 0.5 : -1.5 - lossPenalty * 0.35 + capBonus * 0.25;

  const nextGames = cur.gamesPlayed + 1;
  const nextWins = cur.winsAgainstAi + (input.won ? 1 : 0);

  return saveAiAdaptiveProfile({
    ...cur,
    skillLevel: clamp(cur.skillLevel + outcomeDelta, 0, 100, cur.skillLevel),
    gamesPlayed: nextGames,
    winsAgainstAi: nextWins,
    lastUpdated: nowMs,
  });
}

/**
 * Translates the per-user device profile into strictly bounded local AI tactical modifiers.
 * Never alters dice RNG, legal moves, or mandatory capture enforcement.
 */
export function computeAdaptiveAiModifiers(profile: AiAdaptiveProfile): Required<AdaptiveAiScoringModifiers> {
  const clean = sanitizeAiAdaptiveProfile(profile);
  const skillFactor = (clean.skillLevel - 35) / 65; // roughly [-0.54, +1.0]
  const aggrFactor = (clean.aggression - 0.5) * 2; // [-1, +1]
  const safeFactor = (clean.safePlayRate - 0.45) * 2; // [-0.9, +1.1]
  const riskFactor = (clean.riskTolerance - 0.5) * 2; // [-1, +1]

  const ambushWeight = clampInt(skillFactor * 22 + safeFactor * 12 + aggrFactor * 10, -35, 45, 0);
  const safetyWeight = clampInt(skillFactor * 16 + aggrFactor * 14 + clean.captureRate * 12, -30, 45, 0);
  const exposurePenalty = clampInt(skillFactor * 20 + aggrFactor * 14 - riskFactor * 6, -25, 45, 0);
  const roadblockBonus = clampInt(skillFactor * 18 + aggrFactor * 14, -20, 40, 0);
  const sprintBonus = clampInt(skillFactor * 10 + safeFactor * 10 + riskFactor * 5, -15, 25, 0);

  return {
    ambushWeight,
    safetyWeight,
    exposurePenalty,
    roadblockBonus,
    sprintBonus,
  };
}

export function describeAdaptivePlaystyle(profile: AiAdaptiveProfile): {
  label: string;
  tier: string;
  summary: string;
} {
  const clean = sanitizeAiAdaptiveProfile(profile);
  let label = 'Balanced';
  if (clean.captureRate >= 0.35 || clean.aggression >= 0.62) {
    label = 'Hunter';
  } else if (clean.safePlayRate >= 0.56 || clean.riskTolerance <= 0.38) {
    label = 'Fortress';
  } else if (clean.riskTolerance >= 0.62) {
    label = 'Bold Sprinter';
  } else if (clean.skillLevel >= 65) {
    label = 'Tactician';
  }

  const tier =
    clean.skillLevel >= 75
      ? 'Master'
      : clean.skillLevel >= 52
        ? 'Veteran'
        : clean.skillLevel >= 38
          ? 'Adapted'
          : 'Learning';

  const summary = `Skill Lv.${Math.round(clean.skillLevel)} • ${label} (${clean.gamesPlayed}G / ${clean.winsAgainstAi}W vs AI)`;
  return { label, tier, summary };
}

/**
 * Clear Storage Option ("Keep my trained AI"):
 * Removes all non-AI app/session/history storage keys while preserving
 * `ludo5_ai_trained_profile_v1` and `ludo5_ai_trained_marker_v1`.
 */
export function clearStorageKeepingAiProfile(keysToClear: readonly string[] = NON_AI_APP_STORAGE_KEYS): ClearStorageResult {
  const clearedKeys: string[] = [];
  for (const key of keysToClear) {
    if (key === AI_ADAPTIVE_PROFILE_KEY || key === AI_ADAPTIVE_MARKER_KEY) continue;
    if (safeStorage.getItem(key) !== null) {
      clearedKeys.push(key);
    }
    safeStorage.removeItem(key);
  }
  const preservedProfile = loadAiAdaptiveProfile();
  return {
    keptAiProfile: true,
    clearedKeys,
    profile: preservedProfile,
    message: `Cleared ${clearedKeys.length} saved data key(s) — Kept your Adaptive AI trained profile intact (Skill Lv.${Math.round(preservedProfile.skillLevel)}).`,
  };
}

/**
 * Clear Storage Option ("Delete everything"):
 * Deletes all selected storage INCLUDING `ludo5_ai_trained_profile_v1` and
 * `ludo5_ai_trained_marker_v1`, resets the AI profile back to fresh defaults,
 * and returns a clear warning that AI will learn again from scratch.
 */
export function clearAllStorageIncludingAiProfile(keysToClear: readonly string[] = NON_AI_APP_STORAGE_KEYS): ClearStorageResult {
  const clearedKeys: string[] = [];
  for (const key of keysToClear) {
    if (key === AI_ADAPTIVE_PROFILE_KEY || key === AI_ADAPTIVE_MARKER_KEY) continue;
    if (safeStorage.getItem(key) !== null) {
      clearedKeys.push(key);
    }
    safeStorage.removeItem(key);
  }
  if (safeStorage.getItem(AI_ADAPTIVE_PROFILE_KEY) !== null) {
    clearedKeys.push(AI_ADAPTIVE_PROFILE_KEY);
  }
  if (safeStorage.getItem(AI_ADAPTIVE_MARKER_KEY) !== null) {
    clearedKeys.push(AI_ADAPTIVE_MARKER_KEY);
  }
  safeStorage.removeItem(AI_ADAPTIVE_PROFILE_KEY);
  safeStorage.removeItem(AI_ADAPTIVE_MARKER_KEY);

  const freshProfile = saveAiAdaptiveProfile(createDefaultAiAdaptiveProfile());
  return {
    keptAiProfile: false,
    clearedKeys,
    profile: freshProfile,
    message: 'All saved data & Adaptive AI trained file deleted. Learned playstyle and skill level reset — AI will learn again from scratch.',
  };
}
