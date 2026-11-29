import { TOKEN_STYLE_OPTIONS } from '../game/characterTokens';
import {
  BACKGROUNDS,
  BOARD_THEMES,
  DEFAULT_ENVIRONMENT_ID,
  DICE_STYLES,
} from '../game/rules';
import { runSdk, type SavedPreferences } from './runSdk';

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

export interface CatalogItemInfo {
  id: string;
  label: string;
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
}

export function getCategoryCatalog(category: UnlockCategory): CatalogItemInfo[] {
  switch (category) {
    case 'tokens':
      return TOKEN_STYLE_OPTIONS.map((t) => ({ id: t.value, label: t.label }));
    case 'backgrounds':
      return BACKGROUNDS.map((b) => ({ id: b.id, label: b.label }));
    case 'boardLayouts':
      return Object.entries(BOARD_THEMES).map(([id, theme]) => ({ id, label: theme.name }));
    case 'diceLayouts':
      return Object.entries(DICE_STYLES).map(([id, style]) => ({ id, label: style.name }));
  }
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

export function createInitialProgression(prefs?: Partial<SavedPreferences> | null): ProgressionState {
  const effectivePrefs =
    prefs !== undefined ? prefs : typeof localStorage !== 'undefined' ? runSdk.loadPreferences() : null;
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
  };
}

export function loadProgression(prefs?: Partial<SavedPreferences> | null): ProgressionState {
  const effectivePrefs =
    prefs !== undefined ? prefs : typeof localStorage !== 'undefined' ? runSdk.loadPreferences() : null;
  const fallback = createInitialProgression(effectivePrefs);

  if (typeof localStorage === 'undefined') {
    return fallback;
  }

  try {
    const raw = localStorage.getItem(PROGRESSION_STORAGE_KEY);
    if (!raw) {
      saveProgression(fallback);
      return fallback;
    }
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
    };

    saveProgression(normalized);
    return normalized;
  } catch {
    return fallback;
  }
}

export function saveProgression(state: ProgressionState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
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
    const catalog = getCategoryCatalog(cat);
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
    const counts = getCategoryUnlockCounts(state, cat);
    return counts.unlocked >= counts.total;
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
    const catalog = getCategoryCatalog(cat);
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
