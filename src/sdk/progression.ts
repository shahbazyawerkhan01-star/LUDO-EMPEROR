import { isMarvelHeroCharacter, TOKEN_STYLE_OPTIONS } from '../game/characterTokens';
import {
  BACKGROUNDS,
  BOARD_THEMES,
  DEFAULT_ENVIRONMENT_ID,
  DICE_STYLES,
} from '../game/rules';
import { safeStorage } from '../state/storage';
import { runSdk, type SavedPreferences, type TokenStyleId } from './runSdk';

export type UnlockCategory = 'tokens' | 'backgrounds' | 'boardLayouts' | 'diceLayouts';

export const UNLOCK_ROTATION_ORDER: UnlockCategory[] = [
  'tokens',
  'backgrounds',
  'boardLayouts',
  'diceLayouts',
];

export const CATEGORY_LABELS: Record<UnlockCategory, string> = {
  tokens: 'Token Skin',
  backgrounds: 'Board Background',
  boardLayouts: 'Board Layout',
  diceLayouts: 'Dice Layout',
};

export const STARTER_UNLOCKS: Record<UnlockCategory, string[]> = {
  tokens: ['default'],
  backgrounds: [DEFAULT_ENVIRONMENT_ID],
  boardLayouts: ['classic'],
  diceLayouts: ['classic'],
};

export const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const BONUS_ADS_PER_UNLOCK = 3;
export const PROGRESSION_STORAGE_KEY = 'ludo_5way_progression_v1';
export const DAILY_MISSIONS_COUNT = 3;
export const BASE_CHEST_GEMS = 50;
export const DAILY_STREAK_STEP_GEMS = 10;
export const MAX_STREAK_BONUS_GEMS = 50;
export const WISH_GEM_COST = 20;
export const MAX_RECORDED_MISSION_KEYS = 60;

export type DailyMissionKind =
  | 'win'
  | 'capture'
  | 'lucky7'
  | 'center_home'
  | 'play'
  | 'play_5way'
  | 'capture3_5way'
  | 'top2_5way';

export interface DailyMissionTask {
  id: DailyMissionKind;
  title: string;
  emoji: string;
  progress: number;
  target: number;
  gems: number;
}

export interface DailyMissionsState {
  dateKey: string;
  tasks: DailyMissionTask[];
  claimedAll: boolean;
}

export interface DailyStreakState {
  count: number;
  lastCompletedDateKey: string | null;
  streakCurrency: number;
}

export const DAILY_MISSION_POOL: ReadonlyArray<{
  id: DailyMissionKind;
  title: string;
  emoji: string;
  target: number;
  gems: number;
}> = [
  { id: 'win', title: 'Win 1 match', emoji: '🏆', target: 1, gems: 30 },
  { id: 'capture', title: 'Capture 2 opponent tokens', emoji: '⚔️', target: 2, gems: 25 },
  { id: 'lucky7', title: 'Roll a Lucky 7', emoji: '✨', target: 1, gems: 25 },
  { id: 'center_home', title: 'Move 1 token to Center Home', emoji: '🏠', target: 1, gems: 25 },
  { id: 'play', title: 'Play 2 matches', emoji: '🎲', target: 2, gems: 20 },
  { id: 'play_5way', title: 'Play a 5-Way match', emoji: '🎯', target: 1, gems: 25 },
  {
    id: 'capture3_5way',
    title: 'Capture 3 opponent tokens in a 5-Way match',
    emoji: '💥',
    target: 3,
    gems: 30,
  },
  { id: 'top2_5way', title: 'Finish Top 2 in a 5-Way match', emoji: '🥈', target: 1, gems: 25 },
];

export function getMissionGemReward(id: DailyMissionKind): number {
  return DAILY_MISSION_POOL.find((m) => m.id === id)?.gems ?? 25;
}

export interface CatalogItemInfo {
  id: string;
  label: string;
  gemsOnly?: boolean;
}

export interface ProgressionState {
  unlocked: Record<UnlockCategory, string[]>;
  claimCount: number;
  unlockStepCount: number;
  lastClaimAt: number;
  bonusAdProgress: number;
  lastUnlockedBanner: {
    category: UnlockCategory;
    itemId: string;
    itemLabel: string;
    unlockedAt: number;
  } | null;
  dailyMissions: DailyMissionsState;
  dailyStreak: DailyStreakState;
  recordedMissionMatchKeys: string[];
}

export function getCategoryCatalog(category: UnlockCategory): CatalogItemInfo[] {
  switch (category) {
    case 'tokens':
      return TOKEN_STYLE_OPTIONS.map((t) => ({ id: t.value, label: t.label }));
    case 'backgrounds':
      return BACKGROUNDS.map((b) => ({ id: b.id, label: b.label }));
    case 'boardLayouts':
      return Object.entries(BOARD_THEMES).map(([id, theme]) => ({
        id,
        label: theme.name,
        gemsOnly: Boolean(theme.gemsOnly),
      }));
    case 'diceLayouts':
      return Object.entries(DICE_STYLES).map(([id, style]) => ({
        id,
        label: style.name,
        gemsOnly: Boolean(style.gemsOnly),
      }));
  }
}

export function isGemsOnlyItem(category: UnlockCategory, itemId: string): boolean {
  return getCategoryCatalog(category).find((i) => i.id === itemId)?.gemsOnly === true;
}

function getValidIdSet(category: UnlockCategory): Set<string> {
  return new Set(getCategoryCatalog(category).map((item) => item.id));
}

function getItemLabel(category: UnlockCategory, itemId: string): string {
  return getCategoryCatalog(category).find((i) => i.id === itemId)?.label || itemId;
}

function mergeEquippedAndStarters(
  unlocked: Record<UnlockCategory, string[]>,
  prefs?: Partial<SavedPreferences> | null,
): Record<UnlockCategory, string[]> {
  const next: Record<UnlockCategory, string[]> = {
    tokens: [],
    backgrounds: [],
    boardLayouts: [],
    diceLayouts: [],
  };

  for (const cat of UNLOCK_ROTATION_ORDER) {
    const valid = getValidIdSet(cat);
    const set = new Set<string>(STARTER_UNLOCKS[cat]);
    for (const id of unlocked[cat] || []) {
      if (valid.has(id)) set.add(id);
    }
    if (prefs) {
      if (cat === 'tokens' && prefs.tokenStyle && valid.has(prefs.tokenStyle)) {
        set.add(prefs.tokenStyle);
      }
      if (cat === 'backgrounds' && prefs.backgroundId && valid.has(prefs.backgroundId)) {
        set.add(prefs.backgroundId);
      }
      if (cat === 'boardLayouts') {
        if (prefs.boardThemeId && valid.has(prefs.boardThemeId)) {
          set.add(prefs.boardThemeId);
        }
        if (prefs.tournamentBoardThemeId && valid.has(prefs.tournamentBoardThemeId)) {
          set.add(prefs.tournamentBoardThemeId);
        }
      }
      if (cat === 'diceLayouts' && prefs.diceStyle && valid.has(prefs.diceStyle)) {
        set.add(prefs.diceStyle);
      }
    }
    next[cat] = Array.from(set);
  }

  return next;
}

export function getLocalDateKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getPreviousLocalDateKey(dateKey: string): string | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!parts) return null;
  const d = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), 12, 0, 0, 0);
  d.setDate(d.getDate() - 1);
  return getLocalDateKey(d.getTime());
}

export function getTimeUntilLocalMidnightMs(nowMs = Date.now()): number {
  const d = new Date(nowMs);
  const nextMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, nextMidnight.getTime() - nowMs);
}

export function pickDailyMissionsForDate(dateKey: string): DailyMissionTask[] {
  let seed = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    seed ^= dateKey.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }
  const pool = DAILY_MISSION_POOL.map((t) => ({ ...t }));
  for (let i = pool.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, DAILY_MISSIONS_COUNT).map((t) => ({
    id: t.id,
    title: t.title,
    emoji: t.emoji,
    progress: 0,
    target: t.target,
    gems: t.gems,
  }));
}

function createFreshDailyMissions(dateKey: string): DailyMissionsState {
  return {
    dateKey,
    tasks: pickDailyMissionsForDate(dateKey),
    claimedAll: false,
  };
}

function normalizeDailyMissions(
  raw: Partial<DailyMissionsState> | null | undefined,
  todayKey: string,
): DailyMissionsState {
  if (!raw || typeof raw.dateKey !== 'string' || raw.dateKey !== todayKey || !Array.isArray(raw.tasks)) {
    return createFreshDailyMissions(todayKey);
  }
  const expected = pickDailyMissionsForDate(todayKey);
  const rawById = new Map<string, Partial<DailyMissionTask>>();
  for (const t of raw.tasks) {
    if (t && typeof t.id === 'string') rawById.set(t.id, t);
  }
  const validShape = expected.every((exp) => rawById.has(exp.id));
  if (!validShape) {
    return createFreshDailyMissions(todayKey);
  }
  const tasks: DailyMissionTask[] = expected.map((exp) => {
    const saved = rawById.get(exp.id)!;
    const p =
      typeof saved.progress === 'number' && Number.isFinite(saved.progress) && saved.progress >= 0
        ? Math.min(exp.target, Math.floor(saved.progress))
        : 0;
    return {
      ...exp,
      progress: p,
    };
  });
  return {
    dateKey: todayKey,
    tasks,
    claimedAll: Boolean(raw.claimedAll),
  };
}

function syncStreakForToday(streak: DailyStreakState, todayKey: string): DailyStreakState {
  if (!streak.lastCompletedDateKey) {
    return streak.count === 0 ? streak : { ...streak, count: 0 };
  }
  if (streak.lastCompletedDateKey === todayKey) {
    return streak;
  }
  const yesterdayKey = getPreviousLocalDateKey(todayKey);
  if (yesterdayKey && streak.lastCompletedDateKey === yesterdayKey) {
    return streak;
  }
  if (streak.count === 0) return streak;
  return {
    ...streak,
    count: 0,
  };
}

function normalizeDailyStreak(
  raw: Partial<DailyStreakState> | null | undefined,
  todayKey?: string,
): DailyStreakState {
  const count =
    raw && typeof raw.count === 'number' && Number.isFinite(raw.count) && raw.count >= 0
      ? Math.floor(raw.count)
      : 0;
  const lastCompletedDateKey =
    raw && typeof raw.lastCompletedDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastCompletedDateKey)
      ? raw.lastCompletedDateKey
      : null;
  const streakCurrency =
    raw &&
    typeof raw.streakCurrency === 'number' &&
    Number.isFinite(raw.streakCurrency) &&
    raw.streakCurrency >= 0
      ? Math.floor(raw.streakCurrency)
      : 0;
  const normalized: DailyStreakState = {
    count,
    lastCompletedDateKey,
    streakCurrency,
  };
  return todayKey ? syncStreakForToday(normalized, todayKey) : normalized;
}

export function createInitialProgression(
  prefs?: Partial<SavedPreferences> | null,
  nowMs = Date.now(),
): ProgressionState {
  const effectivePrefs =
    prefs !== undefined ? prefs : safeStorage.getItem('ludo_dethroned_prefs_v2') ? runSdk.loadPreferences() : null;
  const todayKey = getLocalDateKey(nowMs);
  return {
    unlocked: mergeEquippedAndStarters(
      {
        tokens: [...STARTER_UNLOCKS.tokens],
        backgrounds: [...STARTER_UNLOCKS.backgrounds],
        boardLayouts: [...STARTER_UNLOCKS.boardLayouts],
        diceLayouts: [...STARTER_UNLOCKS.diceLayouts],
      },
      effectivePrefs,
    ),
    claimCount: 0,
    unlockStepCount: 0,
    lastClaimAt: 0,
    bonusAdProgress: 0,
    lastUnlockedBanner: null,
    dailyMissions: createFreshDailyMissions(todayKey),
    dailyStreak: {
      count: 0,
      lastCompletedDateKey: null,
      streakCurrency: 0,
    },
    recordedMissionMatchKeys: [],
  };
}

export function loadProgression(
  prefs?: Partial<SavedPreferences> | null,
  nowMs = Date.now(),
): ProgressionState {
  const effectivePrefs =
    prefs !== undefined ? prefs : safeStorage.getItem('ludo_dethroned_prefs_v2') ? runSdk.loadPreferences() : null;
  const fallback = createInitialProgression(effectivePrefs, nowMs);
  const raw = safeStorage.getItem(PROGRESSION_STORAGE_KEY);
  if (!raw) {
    saveProgression(fallback);
    return fallback;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<ProgressionState>;
    const rawUnlocked = (parsed.unlocked || {}) as Partial<Record<UnlockCategory, string[]>>;
    const claimCount =
      typeof parsed.claimCount === 'number' && Number.isFinite(parsed.claimCount) && parsed.claimCount >= 0
        ? Math.floor(parsed.claimCount)
        : 0;
    const unlockStepCount =
      typeof parsed.unlockStepCount === 'number' &&
      Number.isFinite(parsed.unlockStepCount) &&
      parsed.unlockStepCount >= 0
        ? Math.floor(parsed.unlockStepCount)
        : claimCount;
    const lastClaimAt =
      typeof parsed.lastClaimAt === 'number' && Number.isFinite(parsed.lastClaimAt) && parsed.lastClaimAt >= 0
        ? parsed.lastClaimAt
        : 0;
    const bonusAdProgress =
      typeof parsed.bonusAdProgress === 'number' &&
      Number.isFinite(parsed.bonusAdProgress) &&
      parsed.bonusAdProgress >= 0
        ? Math.floor(parsed.bonusAdProgress) % BONUS_ADS_PER_UNLOCK
        : 0;

    const mergedUnlocked = mergeEquippedAndStarters(
      {
        tokens: Array.isArray(rawUnlocked.tokens) ? rawUnlocked.tokens : [],
        backgrounds: Array.isArray(rawUnlocked.backgrounds) ? rawUnlocked.backgrounds : [],
        boardLayouts: Array.isArray(rawUnlocked.boardLayouts) ? rawUnlocked.boardLayouts : [],
        diceLayouts: Array.isArray(rawUnlocked.diceLayouts) ? rawUnlocked.diceLayouts : [],
      },
      effectivePrefs,
    );

    const todayKey = getLocalDateKey(nowMs);
    const recordedKeys = Array.isArray(parsed.recordedMissionMatchKeys)
      ? parsed.recordedMissionMatchKeys
          .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
          .slice(-MAX_RECORDED_MISSION_KEYS)
      : [];

    const normalized: ProgressionState = {
      unlocked: mergedUnlocked,
      claimCount,
      unlockStepCount,
      lastClaimAt,
      bonusAdProgress,
      lastUnlockedBanner:
        parsed.lastUnlockedBanner &&
        parsed.lastUnlockedBanner.category &&
        parsed.lastUnlockedBanner.itemId
          ? parsed.lastUnlockedBanner
          : null,
      dailyMissions: normalizeDailyMissions(parsed.dailyMissions, todayKey),
      dailyStreak: normalizeDailyStreak(parsed.dailyStreak, todayKey),
      recordedMissionMatchKeys: recordedKeys,
    };

    saveProgression(normalized);
    return normalized;
  } catch {
    return fallback;
  }
}

export function saveProgression(state: ProgressionState): void {
  safeStorage.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(state));
}

export function isItemUnlocked(
  state: ProgressionState,
  category: UnlockCategory,
  itemId: string,
): boolean {
  if (STARTER_UNLOCKS[category].includes(itemId)) return true;
  return state.unlocked[category]?.includes(itemId) ?? false;
}

export function getCategoryUnlockCounts(
  state: ProgressionState,
  category: UnlockCategory,
): { unlocked: number; total: number } {
  const catalog = getCategoryCatalog(category);
  const unlockedSet = new Set(state.unlocked[category] || []);
  STARTER_UNLOCKS[category].forEach((id) => unlockedSet.add(id));
  const unlockedCount = catalog.filter((item) => unlockedSet.has(item.id)).length;
  return { unlocked: unlockedCount, total: catalog.length };
}

export function formatCooldownHHMMSS(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getNextRotationCategory(state: ProgressionState): UnlockCategory {
  const startIdx = state.unlockStepCount % UNLOCK_ROTATION_ORDER.length;
  for (let offset = 0; offset < UNLOCK_ROTATION_ORDER.length; offset++) {
    const cat = UNLOCK_ROTATION_ORDER[(startIdx + offset) % UNLOCK_ROTATION_ORDER.length];
    const catalog = getCategoryCatalog(cat).filter((item) => !item.gemsOnly);
    const unlockedSet = new Set(state.unlocked[cat] || []);
    if (catalog.some((item) => !unlockedSet.has(item.id))) {
      return cat;
    }
  }
  return UNLOCK_ROTATION_ORDER[startIdx];
}

export interface DailyRewardStatus {
  canClaim: boolean;
  cooldownRemainingMs: number;
  formattedCountdown: string;
  nextCategory: UnlockCategory;
  nextCategoryLabel: string;
  claimCount: number;
  bonusAdProgress: number;
  bonusTarget: number;
  allUnlocked: boolean;
}

export function getDailyRewardStatus(
  state: ProgressionState,
  nowMs = Date.now(),
): DailyRewardStatus {
  const elapsed = state.lastClaimAt > 0 ? Math.max(0, nowMs - state.lastClaimAt) : DAILY_COOLDOWN_MS;
  const cooldownRemainingMs =
    state.lastClaimAt > 0 ? Math.max(0, DAILY_COOLDOWN_MS - elapsed) : 0;
  const canClaim = cooldownRemainingMs <= 0;
  const nextCategory = getNextRotationCategory(state);

  const allUnlocked = UNLOCK_ROTATION_ORDER.every((cat) => {
    const catalog = getCategoryCatalog(cat).filter((item) => !item.gemsOnly);
    const unlockedSet = new Set(state.unlocked[cat] || []);
    STARTER_UNLOCKS[cat].forEach((id) => unlockedSet.add(id));
    return catalog.every((item) => unlockedSet.has(item.id));
  });

  return {
    canClaim,
    cooldownRemainingMs,
    formattedCountdown: formatCooldownHHMMSS(cooldownRemainingMs),
    nextCategory,
    nextCategoryLabel: CATEGORY_LABELS[nextCategory],
    claimCount: state.claimCount,
    bonusAdProgress: state.bonusAdProgress,
    bonusTarget: BONUS_ADS_PER_UNLOCK,
    allUnlocked,
  };
}

function unlockNextItemInRotatingCategory(
  state: ProgressionState,
  preferredStartIdx: number,
  nowMs: number,
): {
  nextState: ProgressionState;
  unlockedItem: { category: UnlockCategory; itemId: string; itemLabel: string } | null;
} {
  for (let offset = 0; offset < UNLOCK_ROTATION_ORDER.length; offset++) {
    const cat = UNLOCK_ROTATION_ORDER[(preferredStartIdx + offset) % UNLOCK_ROTATION_ORDER.length];
    const catalog = getCategoryCatalog(cat).filter((item) => !item.gemsOnly);
    const unlockedSet = new Set(state.unlocked[cat] || []);
    const candidate = catalog.find((item) => !unlockedSet.has(item.id));
    if (candidate) {
      const nextUnlocked = {
        ...state.unlocked,
        [cat]: [...unlockedSet, candidate.id],
      };
      const banner = {
        category: cat,
        itemId: candidate.id,
        itemLabel: candidate.label,
        unlockedAt: nowMs,
      };
      return {
        nextState: {
          ...state,
          unlocked: nextUnlocked,
          lastUnlockedBanner: banner,
        },
        unlockedItem: {
          category: cat,
          itemId: candidate.id,
          itemLabel: candidate.label,
        },
      };
    }
  }
  return { nextState: state, unlockedItem: null };
}

export function claimDailyReward(
  state: ProgressionState,
  nowMs = Date.now(),
): {
  claimed: boolean;
  nextState: ProgressionState;
  unlockedItem: { category: UnlockCategory; itemId: string; itemLabel: string } | null;
} {
  const status = getDailyRewardStatus(state, nowMs);
  if (!status.canClaim) {
    return { claimed: false, nextState: state, unlockedItem: null };
  }

  const startIdx = state.unlockStepCount % UNLOCK_ROTATION_ORDER.length;
  const { nextState: afterUnlock, unlockedItem } = unlockNextItemInRotatingCategory(
    state,
    startIdx,
    nowMs,
  );

  const nextState: ProgressionState = {
    ...afterUnlock,
    claimCount: state.claimCount + 1,
    unlockStepCount: state.unlockStepCount + 1,
    lastClaimAt: nowMs,
  };
  saveProgression(nextState);
  return { claimed: true, nextState, unlockedItem };
}

export function recordBonusAdProgress(
  state: ProgressionState,
  nowMs = Date.now(),
): {
  nextState: ProgressionState;
  unlockedItem: { category: UnlockCategory; itemId: string; itemLabel: string } | null;
} {
  const nextProgress = state.bonusAdProgress + 1;
  if (nextProgress < BONUS_ADS_PER_UNLOCK) {
    const nextState: ProgressionState = {
      ...state,
      bonusAdProgress: nextProgress,
    };
    saveProgression(nextState);
    return { nextState, unlockedItem: null };
  }

  const startIdx = state.unlockStepCount % UNLOCK_ROTATION_ORDER.length;
  const { nextState: afterUnlock, unlockedItem } = unlockNextItemInRotatingCategory(
    state,
    startIdx,
    nowMs,
  );

  const nextState: ProgressionState = {
    ...afterUnlock,
    bonusAdProgress: 0,
    unlockStepCount: state.unlockStepCount + 1,
  };
  saveProgression(nextState);
  return { nextState, unlockedItem };
}

export function unlockSpecificItem(
  state: ProgressionState,
  category: UnlockCategory,
  itemId: string,
  nowMs = Date.now(),
): ProgressionState {
  const valid = getValidIdSet(category);
  if (!valid.has(itemId)) return state;
  const current = new Set(state.unlocked[category] || []);
  STARTER_UNLOCKS[category].forEach((id) => current.add(id));
  if (current.has(itemId)) return state;
  current.add(itemId);

  const nextState: ProgressionState = {
    ...state,
    unlocked: {
      ...state.unlocked,
      [category]: Array.from(current),
    },
    lastUnlockedBanner: {
      category,
      itemId,
      itemLabel: getItemLabel(category, itemId),
      unlockedAt: nowMs,
    },
  };
  saveProgression(nextState);
  return nextState;
}

export function refreshDailyMissionsForDate(
  state: ProgressionState,
  nowMs = Date.now(),
): ProgressionState {
  const todayKey = getLocalDateKey(nowMs);
  const syncedStreak = syncStreakForToday(state.dailyStreak, todayKey);
  const dateChanged = state.dailyMissions?.dateKey !== todayKey;
  const streakChanged = syncedStreak.count !== state.dailyStreak.count;

  if (!dateChanged && !streakChanged) {
    return state;
  }

  const nextState: ProgressionState = {
    ...state,
    dailyMissions: dateChanged ? createFreshDailyMissions(todayKey) : state.dailyMissions,
    dailyStreak: syncedStreak,
  };
  saveProgression(nextState);
  return nextState;
}

export function resetIncompleteMatchScopedMissions(
  state: ProgressionState,
  nowMs = Date.now(),
): ProgressionState {
  const rolled = refreshDailyMissionsForDate(state, nowMs);
  let changed = false;
  const nextTasks = rolled.dailyMissions.tasks.map((task) => {
    if (task.id === 'capture3_5way' && task.progress > 0 && task.progress < task.target) {
      changed = true;
      return { ...task, progress: 0 };
    }
    return task;
  });
  if (!changed) return rolled;
  const nextState: ProgressionState = {
    ...rolled,
    dailyMissions: {
      ...rolled.dailyMissions,
      tasks: nextTasks,
    },
  };
  saveProgression(nextState);
  return nextState;
}

export function syncMatchScopedMissionProgress(
  state: ProgressionState,
  kind: DailyMissionKind,
  matchProgress: number,
  nowMs = Date.now(),
): {
  changed: boolean;
  newlyCompleted: DailyMissionTask[];
  nextState: ProgressionState;
} {
  const rolled = refreshDailyMissionsForDate(state, nowMs);
  const val = Math.max(0, Math.floor(matchProgress));
  if (val === 0) return { changed: false, newlyCompleted: [], nextState: rolled };

  let changed = false;
  const newlyCompleted: DailyMissionTask[] = [];
  const nextTasks = rolled.dailyMissions.tasks.map((task) => {
    if (task.id !== kind || task.progress >= task.target) return task;
    const nextProgress = Math.min(task.target, Math.max(task.progress, val));
    if (nextProgress !== task.progress) {
      changed = true;
      const updated = { ...task, progress: nextProgress };
      if (nextProgress >= task.target) {
        newlyCompleted.push(updated);
      }
      return updated;
    }
    return task;
  });

  if (!changed) {
    return { changed: false, newlyCompleted: [], nextState: rolled };
  }

  const nextState: ProgressionState = {
    ...rolled,
    dailyMissions: {
      ...rolled.dailyMissions,
      tasks: nextTasks,
    },
  };
  saveProgression(nextState);
  return { changed, newlyCompleted, nextState };
}

export function recordMissionProgress(
  state: ProgressionState,
  kind: DailyMissionKind,
  amount = 1,
  dedupKey?: string,
  nowMs = Date.now(),
): {
  changed: boolean;
  newlyCompleted: DailyMissionTask[];
  nextState: ProgressionState;
} {
  const rolled = refreshDailyMissionsForDate(state, nowMs);
  const inc = Math.max(0, Math.floor(amount));
  if (inc === 0) return { changed: false, newlyCompleted: [], nextState: rolled };

  const cleanKey = typeof dedupKey === 'string' && dedupKey.trim() ? dedupKey.trim() : null;
  if (cleanKey && rolled.recordedMissionMatchKeys.includes(cleanKey)) {
    return { changed: false, newlyCompleted: [], nextState: rolled };
  }

  let changed = false;
  const newlyCompleted: DailyMissionTask[] = [];
  const nextTasks = rolled.dailyMissions.tasks.map((task) => {
    if (task.id !== kind) return task;
    if (task.progress >= task.target) return task;
    const nextProgress = Math.min(task.target, task.progress + inc);
    if (nextProgress !== task.progress) {
      changed = true;
      const updated = { ...task, progress: nextProgress };
      if (nextProgress >= task.target) {
        newlyCompleted.push(updated);
      }
      return updated;
    }
    return task;
  });

  const nextKeys = cleanKey
    ? [...rolled.recordedMissionMatchKeys, cleanKey].slice(-MAX_RECORDED_MISSION_KEYS)
    : rolled.recordedMissionMatchKeys;

  if (!changed && !cleanKey) {
    return { changed: false, newlyCompleted: [], nextState: rolled };
  }

  const nextState: ProgressionState = {
    ...rolled,
    dailyMissions: {
      ...rolled.dailyMissions,
      tasks: nextTasks,
    },
    recordedMissionMatchKeys: nextKeys,
  };
  saveProgression(nextState);
  return { changed, newlyCompleted, nextState };
}

export interface MatchEndMissionDetails {
  won: boolean;
  is5Way?: boolean;
  rank?: number;
  matchCaptures?: number;
}

export function recordMatchEndMissions(
  state: ProgressionState,
  matchKey: string,
  wonOrDetails: boolean | MatchEndMissionDetails,
  nowMs = Date.now(),
): {
  changed: boolean;
  newlyCompleted: DailyMissionTask[];
  nextState: ProgressionState;
} {
  const rolled = refreshDailyMissionsForDate(state, nowMs);
  const cleanKey = typeof matchKey === 'string' ? matchKey.trim() : '';
  if (!cleanKey || rolled.recordedMissionMatchKeys.includes(cleanKey)) {
    return { changed: false, newlyCompleted: [], nextState: rolled };
  }

  const details: MatchEndMissionDetails =
    typeof wonOrDetails === 'boolean'
      ? { won: wonOrDetails, is5Way: true, rank: wonOrDetails ? 1 : undefined }
      : wonOrDetails;
  const won = Boolean(details.won);
  const is5Way = details.is5Way ?? true;
  const isTop2 = is5Way && (won || (typeof details.rank === 'number' && details.rank >= 1 && details.rank <= 2));
  const matchCaps =
    typeof details.matchCaptures === 'number' && Number.isFinite(details.matchCaptures)
      ? Math.max(0, Math.floor(details.matchCaptures))
      : null;

  let changed = false;
  const newlyCompleted: DailyMissionTask[] = [];
  const nextTasks = rolled.dailyMissions.tasks.map((task) => {
    if (task.id === 'capture3_5way') {
      if (task.progress >= task.target) return task;
      if (is5Way && matchCaps !== null && matchCaps >= task.target) {
        changed = true;
        const completed = { ...task, progress: task.target };
        newlyCompleted.push(completed);
        return completed;
      }
      if (task.progress > 0 && task.progress < task.target) {
        changed = true;
        return { ...task, progress: 0 };
      }
      return task;
    }

    const shouldAdvance =
      task.id === 'play' ||
      (won && task.id === 'win') ||
      (is5Way && task.id === 'play_5way') ||
      (isTop2 && task.id === 'top2_5way');

    if (!shouldAdvance) return task;
    if (task.progress >= task.target) return task;
    const nextProgress = Math.min(task.target, task.progress + 1);
    if (nextProgress !== task.progress) {
      changed = true;
      const updated = { ...task, progress: nextProgress };
      if (nextProgress >= task.target) {
        newlyCompleted.push(updated);
      }
      return updated;
    }
    return task;
  });

  const nextKeys = [...rolled.recordedMissionMatchKeys, cleanKey].slice(-MAX_RECORDED_MISSION_KEYS);
  const nextState: ProgressionState = {
    ...rolled,
    dailyMissions: {
      ...rolled.dailyMissions,
      tasks: nextTasks,
    },
    recordedMissionMatchKeys: nextKeys,
  };
  saveProgression(nextState);
  return { changed, newlyCompleted, nextState };
}

export function areAllDailyMissionsComplete(state: ProgressionState, nowMs = Date.now()): boolean {
  const rolled = state.dailyMissions?.dateKey === getLocalDateKey(nowMs)
    ? state.dailyMissions
    : createFreshDailyMissions(getLocalDateKey(nowMs));
  return rolled.tasks.length > 0 && rolled.tasks.every((t) => t.progress >= t.target);
}

export interface DailyChestPreview {
  missionGemsSum: number;
  baseChestGems: number;
  currentStreak: number;
  nextStreak: number;
  streakBonusGems: number;
  totalGems: number;
}

export function getDailyChestPreview(
  state: ProgressionState,
  nowMs = Date.now(),
): DailyChestPreview {
  const todayKey = getLocalDateKey(nowMs);
  const missions =
    state.dailyMissions?.dateKey === todayKey
      ? state.dailyMissions
      : createFreshDailyMissions(todayKey);
  const streak = syncStreakForToday(state.dailyStreak, todayKey);
  const yesterdayKey = getPreviousLocalDateKey(todayKey);
  const prevLastKey = streak.lastCompletedDateKey;

  const nextStreak =
    prevLastKey === todayKey
      ? Math.max(1, streak.count)
      : prevLastKey && yesterdayKey && prevLastKey === yesterdayKey
        ? streak.count + 1
        : 1;

  const missionGemsSum = missions.tasks.reduce(
    (sum, t) => sum + (typeof t.gems === 'number' && Number.isFinite(t.gems) ? t.gems : getMissionGemReward(t.id)),
    0,
  );
  const streakBonusGems = Math.min(MAX_STREAK_BONUS_GEMS, nextStreak * DAILY_STREAK_STEP_GEMS);
  return {
    missionGemsSum,
    baseChestGems: BASE_CHEST_GEMS,
    currentStreak: streak.count,
    nextStreak,
    streakBonusGems,
    totalGems: missionGemsSum + BASE_CHEST_GEMS + streakBonusGems,
  };
}

export function claimDailyMissionsChest(
  state: ProgressionState,
  nowMs = Date.now(),
): {
  claimed: boolean;
  gemsAwarded: number;
  missionGems: number;
  baseGems: number;
  streakBonus: number;
  newStreak: number;
  unlockedItem: { category: UnlockCategory; itemId: string; itemLabel: string } | null;
  nextState: ProgressionState;
} {
  const rolled = refreshDailyMissionsForDate(state, nowMs);
  const allDone =
    rolled.dailyMissions.tasks.length > 0 &&
    rolled.dailyMissions.tasks.every((t) => t.progress >= t.target);
  if (!allDone || rolled.dailyMissions.claimedAll) {
    return {
      claimed: false,
      gemsAwarded: 0,
      missionGems: 0,
      baseGems: 0,
      streakBonus: 0,
      newStreak: rolled.dailyStreak.count,
      unlockedItem: null,
      nextState: rolled,
    };
  }

  const todayKey = rolled.dailyMissions.dateKey;
  const preview = getDailyChestPreview(rolled, nowMs);
  const newStreak = preview.nextStreak;
  const missionGems = preview.missionGemsSum;
  const baseGems = preview.baseChestGems;
  const streakBonus = preview.streakBonusGems;
  const gemsAwarded = preview.totalGems;

  const bonusRes = recordBonusAdProgress(rolled, nowMs);
  const nextState: ProgressionState = {
    ...bonusRes.nextState,
    dailyMissions: {
      ...rolled.dailyMissions,
      claimedAll: true,
    },
    dailyStreak: {
      count: newStreak,
      lastCompletedDateKey: todayKey,
      streakCurrency: rolled.dailyStreak.streakCurrency + gemsAwarded,
    },
  };
  saveProgression(nextState);
  return {
    claimed: true,
    gemsAwarded,
    missionGems,
    baseGems,
    streakBonus,
    newStreak,
    unlockedItem: bonusRes.unlockedItem,
    nextState,
  };
}

export function getItemGemCost(category: UnlockCategory, itemId: string): number {
  if (STARTER_UNLOCKS[category].includes(itemId)) return 0;
  if (category === 'tokens') {
    if (itemId === 'hero_mix' || itemId === 'squad_mix' || itemId === 'animal_mix') return 145;
    if (itemId === 'hero_mix_4') return 120;
    if (isMarvelHeroCharacter(itemId as TokenStyleId)) return 95;
    return 80;
  }
  if (category === 'boardLayouts') {
    return isGemsOnlyItem('boardLayouts', itemId) ? 350 : 75;
  }
  if (category === 'diceLayouts') {
    return isGemsOnlyItem('diceLayouts', itemId) ? 350 : 65;
  }
  return 60;
}

export function unlockItemWithGems(
  state: ProgressionState,
  category: UnlockCategory,
  itemId: string,
  nowMs = Date.now(),
): {
  unlocked: boolean;
  cost: number;
  reason?: 'already_unlocked' | 'insufficient_gems' | 'invalid_item';
  nextState: ProgressionState;
} {
  const valid = getValidIdSet(category);
  if (!valid.has(itemId)) {
    return { unlocked: false, cost: 0, reason: 'invalid_item', nextState: state };
  }
  if (isItemUnlocked(state, category, itemId)) {
    return { unlocked: false, cost: 0, reason: 'already_unlocked', nextState: state };
  }
  const cost = getItemGemCost(category, itemId);
  const balance = state.dailyStreak?.streakCurrency ?? 0;
  if (balance < cost) {
    return { unlocked: false, cost, reason: 'insufficient_gems', nextState: state };
  }

  const withSpent: ProgressionState = {
    ...state,
    dailyStreak: {
      ...state.dailyStreak,
      streakCurrency: balance - cost,
    },
  };
  const nextState = unlockSpecificItem(withSpent, category, itemId, nowMs);
  return { unlocked: true, cost, nextState };
}

export function spendGemsForWish(
  state: ProgressionState,
  cost = WISH_GEM_COST,
): {
  spent: boolean;
  cost: number;
  remaining: number;
  reason?: 'insufficient_gems';
  nextState: ProgressionState;
} {
  const balance = state.dailyStreak?.streakCurrency ?? 0;
  if (balance < cost) {
    return {
      spent: false,
      cost,
      remaining: balance,
      reason: 'insufficient_gems',
      nextState: state,
    };
  }
  const remaining = balance - cost;
  const nextState: ProgressionState = {
    ...state,
    dailyStreak: {
      ...state.dailyStreak,
      streakCurrency: remaining,
    },
  };
  saveProgression(nextState);
  return {
    spent: true,
    cost,
    remaining,
    nextState,
  };
}
