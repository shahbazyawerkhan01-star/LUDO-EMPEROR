import { create } from 'zustand';
import {
  applyLucky7IfEligible,
  canAnyPawnMove,
  canMovePawn,
  CENTER_HOME_POS,
  checkCompulsoryCapturePenalties,
  cloneDefaultPlayers,
  COLORED_PATH_START_POS,
  createEmptyGrudges,
  createInitialPawns,
  createInitialPlayerStats,
  decrementSeatGrudge,
  evaluateCaptureObligation,
  evaluateRivalryState,
  evaluateTurnRollOutcome,
  executePawnMove,
  MAX_NO_MOVE_DOUBLE6_REROLLS,
  getContestedStackNodeAtPos,
  getPawnPath,
  getPlayerColor,
  getPlayerRankings,
  isMovePartOfCaptureSequence,
  isSafeSpace,
  mergeContestedStackNode,
  pickBestAIMove,
  previewMoveCapturedVictims,
  recordCaptureGrudge,
  resolveAbandonedStackCaptures,
  resolveMidTurnCaptureUpdate,
  resolvePawnTapMove,
  rollDicePair,
  shouldPromptGulChoice,
  stripSeatTag,
  type CaptureCandidate,
  type ContestedStackNode,
  type ExtraTurnReason,
  type GrudgeEntry,
  type PawnState,
  type PlayerConfig,
  type PlayerStats,
  type RankingEntry,
  type RivalryState,
} from '../game/rules';
import {
  getAILine,
  getAILineWithIndex,
  getPersonalityEmote,
  getRivalryCalloutLine,
  getStaticAiClipUrl,
  pickRivalryCalloutIndex,
  preloadDialogueLanguage,
  type BanterEvent,
  type RivalryCalloutKind,
} from '../game/banter';
import {
  getCharacterMeta,
  isMarvelHeroCharacter,
  pickRandomAiSeatTokenOverrides,
  resolveCharacterGender,
  resolveCharacterId,
  type CharacterArchetypeId,
  type CharacterCelebrationKind,
  type CharacterGender,
} from '../game/characterTokens';
import { sfx } from '../game/sfx';
import {
  isInterstitialAdsEnabled,
  isRewardedAdsEnabled,
  preloadInterstitialAd,
  preloadRewardedAd,
  showRewardedAd,
} from '../sdk/adService';
import {
  claimDailyMissionsChest,
  claimDailyReward,
  createInitialProgression,
  isGemsOnlyItem,
  isItemUnlocked,
  loadProgression,
  recordBonusAdProgress,
  recordMatchEndMissions,
  recordMissionProgress,
  refreshDailyMissionsForDate,
  resetIncompleteMatchScopedMissions,
  spendGemsForWish,
  syncMatchScopedMissionProgress,
  unlockItemWithGems,
  unlockSpecificItem,
  WISH_GEM_COST,
  type DailyMissionKind,
  type DailyMissionTask,
  type ProgressionState,
  type UnlockCategory,
} from '../sdk/progression';
import {
  getDefaultPreferences,
  getDefaultWinStats,
  runSdk,
  type SavedPreferences,
  type WinStats,
} from '../sdk/runSdk';
import { translate } from '../i18n';
import {
  clearAllStorageIncludingAiProfile,
  clearStorageKeepingAiProfile,
  computeAdaptiveAiModifiers,
  loadAiAdaptiveProfile,
  recordHumanMoveObservation,
  recordHumanWishHabit,
  recordLocalMatchOutcomeAgainstAi,
  type AiAdaptiveProfile,
  type ClearStorageResult,
} from './aiAdaptiveProfile';
import { clearMatchHistory, recordCompletedMatch } from './matchHistory';

function revokeAudioUrl(url?: string): void {
  if (!url || !url.startsWith('blob:') || typeof URL === 'undefined') return;
  try {
    URL.revokeObjectURL(url);
  } catch {}
}

export type ScreenMode = 'menu' | 'setup' | 'playing';
export const MAX_PENALTY_SAVES_PER_MATCH = 2;
export const MAX_SAVE_TOKEN_PER_MATCH = 2;

export type ActiveModal =
  | null
  | 'settings'
  | 'music'
  | 'howto'
  | 'wish'
  | 'wishChoice'
  | 'profile'
  | 'lobby'
  | 'chat'
  | 'coachSkip'
  | 'penaltySave'
  | 'gulPass'
  | 'paused'
  | 'saveToken'
  | 'victory'
  | 'tournamentRules'
  | 'history'
  | 'missions'
  | 'dailyReward'
  | 'privacy'
  | 'report';

export type ModalId = ActiveModal;

export type ReportReason =
  | 'Abusive Voice / Audio'
  | 'Harassment / Bullying'
  | 'Inappropriate Chat'
  | 'Spam / Disruptive';

export interface PendingSaveTokenState {
  moverIdx: number;
  pawnIdx: number;
  steps: number;
  dieIdx: number | 'combined';
  bypassPrompts: boolean;
  victimSeat: number;
  victimName: string;
  secondsLeft: number;
  protectedSeats: number[];
}

export type ChatMessageKind = 'text' | 'voice' | 'whisper_in' | 'whisper_out' | 'whisper_notice';

export interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  seatIndex: number;
  timestamp: number;
  kind?: ChatMessageKind;
  audioData?: string;
  duration?: number;
  targetSeats?: number[];
  targetNames?: string[];
}

export interface RoomSeatPublic {
  seatIndex: number;
  publicPlayerId: string;
  name: string;
  color: string;
  icon: string;
  connected: boolean;
  ready: boolean;
  isAI: boolean;
  tempBotTakeover?: boolean;
  balance?: number;
  personality: PlayerConfig['personality'];
  gender: 'male' | 'female';
  wish: [number, number];
  wishSet?: boolean;
  wishRollsRemaining?: number;
  wishUsed: boolean;
}

export interface VoiceCallParticipant {
  socketId: string;
  seatIndex: number;
  name: string;
  isMuted: boolean;
}

export interface IncomingWhisper {
  id: string;
  fromSeat: number;
  senderName: string;
  clip: string;
  duration: number;
  timestamp: number;
}

export interface PendingMoveChoice {
  pawnIdx: number;
  steps: number;
  dieIdx: number | 'combined';
}

export interface RivalryBannerState {
  id: number;
  kind: RivalryCalloutKind;
  icon: string;
  title: string;
  message: string;
  targetSeat: number;
  actorSeat: number;
  leaderPct: number;
  until: number;
}

export interface LocalReactionEntry {
  seatIndex: number;
  emoji: string;
  until: number;
  key: number;
}

export interface TokenCelebrationState {
  id: number;
  seatIdx: number;
  charId: CharacterArchetypeId | null;
  gender: CharacterGender;
  colorHex: number;
  playerName: string;
  tokenTitle: string;
  tokenEmoji: string;
  kind: CharacterCelebrationKind;
  until: number;
}

export interface GameStoreState {
  screen: ScreenMode;
  activeModal: ActiveModal;
  privacyReturnModal: ActiveModal;
  reportTargetSeat: number | null;
  profileSeatIdx: number | null;
  wishSeatIdx: number;
  toastText: string | null;

  // Config & Stats
  prefs: SavedPreferences;
  winStats: WinStats;
  players: PlayerConfig[];
  aiAdaptiveProfile: AiAdaptiveProfile;

  // Local / Shared Match State
  gameStarted: boolean;
  matchOver: boolean;
  isTournament: boolean;
  isOnline: boolean;
  currentPlayer: number;
  dice: [number, number];
  movesAvailable: number[];
  selectedDieIndex: number | null;
  userSelectedDie: boolean;
  hasRolled: boolean;
  isRolling: boolean;
  extraTurnEarned: boolean;
  extraTurnReason: ExtraTurnReason;
  noMoveDouble6Streak: number;
  lucky7UsedThisTurn: boolean;
  turnCapturedPawn: boolean;
  turnStartCaptures: CaptureCandidate[];
  turnRequiredCaptures: 0 | 1 | 2;
  turnCapturesMade: number;
  turnCandidatePawns: number[];
  turnMidTurnMissedCandidates: number[];
  turnCapturingPawns: number[];
  turnPendingSecondCapturePawns: number[];
  turnContestedStackNodes: ContestedStackNode[];
  pawns: PawnState[][];
  playerStats: PlayerStats[];
  turnSecondsLeft: number;
  turnAutoPlay: boolean;
  wishSetThisMatch: boolean[];
  wishRollsRemaining: number[];
  wishUsedThisMatch: boolean[];
  isPaused: boolean;
  adOverlayOpen: boolean;
  saveTokenUsedThisMatch: number[];
  pendingSaveToken: PendingSaveTokenState | null;
  penaltySaveUsedThisMatch: number[];
  progression: ProgressionState;
  rankings: RankingEntry[];
  winner: number | null;
  winAnimationCompleted: boolean;
  matchId: string;
  matchStartedAt: number | null;
  onlineMatchStartedAt: number | null;
  matchDurationSec: number | null;
  bannerText: string;
  speakingSeat: number | null;
  rivalry: RivalryState | null;
  grudges: (GrudgeEntry | null)[];
  dethroneAlertedLeaders: number[];
  rivalryBanner: RivalryBannerState | null;
  localReactions: Record<number, LocalReactionEntry>;
  tokenCelebration: TokenCelebrationState | null;

  // Prompts
  pendingCoachMove: PendingMoveChoice | null;
  pendingGulMove: PendingMoveChoice | null;
  aiTokenOverrides: Partial<Record<number, CharacterArchetypeId>>;

  // Online Room State
  roomCode: string | null;
  mySeat: number | null;
  hostSeatIndex: number;
  amHost: boolean;
  fillBots: boolean;
  onlineTimerConfig: { enabled: boolean; duration: 60 | 90 | 120 | 0 };
  onlineSeats: Record<number, RoomSeatPublic>;
  chatMessages: ChatMessage[];
  pendingInviteCode: string | null;
  roomError: string | null;
  lastActionSeq: number;
  serverClockOffsetMs: number;
  turnExpiresAt: number | null;

  // Live WebRTC Group Voice Call State (Online Multiplayer Only)
  voiceCallJoined: boolean;
  voiceCallConnecting: boolean;
  voiceCallMuted: boolean;
  voiceCallParticipants: VoiceCallParticipant[];
  voiceSpeakingSeats: number[];
  voiceSeatVolumes: Record<number, number>;
  voiceMicLevel: number;
  voiceMicTestActive: boolean;
  voicePeerStatuses: Record<number, string>;

  // Private Voice Whispers (Online Multiplayer Only, never stored on server)
  secretWhispers: boolean;
  incomingWhispers: Record<number, IncomingWhisper>;
  whisperBadges: Record<number, number>;
  pendingVoiceNotes: ChatMessage[];
  blockedWhisperSeats: number[];
  roomSeatBlocks: Record<number, number[]>;
  whisperRecordingSeat: number | null;
  whisperModalOpen: boolean;
  whisperPreselectSeats: number[];

  // Scene bridge hooks
  sceneHandlers: {
    spawnReaction?: (pIdx: number, emoji: string) => void;
    showSpeech?: (pIdx: number, text: string) => void;
  };

  // Actions
  setScreen: (screen: ScreenMode) => void;
  setActiveModal: (modal: ActiveModal) => void;
  openPrivacyModal: (returnModal?: ActiveModal) => void;
  openReportModal: (seatIdx: number) => void;
  openProfileModal: (seatIdx: number) => void;
  openWishModal: (seatIdx: number) => void;
  openWishChoiceModal: (seatIdx?: number) => void;
  setMatchWish: (seatIdx: number, wish: [number, number]) => void;
  clearMatchWish: (seatIdx: number) => void;
  showToast: (text: string) => void;
  updatePrefs: (patch: Partial<SavedPreferences>) => void;
  updatePlayer: (idx: number, patch: Partial<PlayerConfig>) => void;
  resetWinStats: () => void;
  clearAppStorageSafeAction: (deleteAiFile: boolean) => ClearStorageResult;
  setSceneHandlers: (handlers: {
    spawnReaction?: (pIdx: number, emoji: string) => void;
    showSpeech?: (pIdx: number, text: string) => void;
  }) => void;
  selectDieIndex: (idx: number | null) => void;

  // Local Match Flow
  startLocalMatch: (tournament: boolean) => void;
  exitMatchToMenu: () => void;
  pauseLocalMatch: () => void;
  resumeLocalMatch: () => void;
  setAdOverlayOpen: (open: boolean) => void;
  setWinAnimationCompleted: (completed: boolean) => void;
  rollLocalDice: (useWish?: boolean, fromAutoPlay?: boolean) => void;
  handleLocalPawnTap: (pIdx: number, pawnIdx: number) => void;
  handleLocalCombinedMove: (pIdx: number, pawnIdx: number) => void;
  handleLocalBaseTap: (pIdx: number) => void;
  attemptOnlineMoveWithCoachCheck: (pawnIdx: number, steps: number, dieIdx: number | 'combined') => boolean;
  confirmCoachSkipMove: () => void;
  resolvePenaltySave: (choice: 'save' | 'accept') => void;
  confirmGulChoice: (choice: 'gul' | 'pass') => void;
  resolveSaveToken: (choice: 'save' | 'accept') => void;
  tickLocalTimer: () => void;
  triggerReaction: (seatIdx: number, emoji: string) => void;
  recordLocalReaction: (seatIdx: number, emoji: string) => void;
  clearRivalryBanner: () => void;
  triggerTokenCelebration: (seatIdx: number, kind?: CharacterCelebrationKind) => void;
  clearTokenCelebration: () => void;
  speakPlayerText: (seatIdx: number, text: string) => void;
  toggleAiVoiceMute: () => void;
  toggleSeatMute: (seatIdx: number) => void;
  triggerAiLine: (seatIdx: number, event?: BanterEvent) => void;

  // Daily Progression & Settings Unlocks
  refreshDailyMissionsAction: () => void;
  claimDailyMissionsChestAction: () => {
    claimed: boolean;
    gemsAwarded: number;
    newStreak: number;
  };
  unlockItemWithGemsAction: (
    category: UnlockCategory,
    itemId: string,
    itemLabel?: string,
    equipOnUnlock?: boolean,
  ) => boolean;
  claimDailyRewardAction: () => {
    claimed: boolean;
    category?: UnlockCategory;
    itemId?: string;
    itemLabel?: string;
  };
  watchBonusProgressAdAction: () => void;
  unlockSettingItemAction: (
    category: UnlockCategory,
    itemId: string,
    itemLabel?: string,
    equipOnUnlock?: boolean,
  ) => void;
  useGemsForWishAction: (
    mode: 'set' | 'skip_cooldown' | 'roll' | 'change',
    seatIdx: number,
  ) => boolean;

  // Network Sync Mutations
  setRoomJoined: (payload: {
    roomCode: string;
    seatIndex: number;
    amHost: boolean;
    roomState: {
      started: boolean;
      matchEnded: boolean;
      fillBots: boolean;
      secretWhispers?: boolean;
      hostSeatIndex?: number;
      timerConfig: { enabled: boolean; duration: 60 | 90 | 120 | 0 };
      seats: Record<number, RoomSeatPublic>;
      seatBlocks?: Record<number, number[]>;
      match: Record<string, unknown> | null;
      voiceParticipants?: VoiceCallParticipant[];
      actionSeq?: number;
      serverTime?: number;
    };
  }) => void;
  applyServerRoomUpdate: (roomState: {
    code: string;
    started: boolean;
    matchEnded: boolean;
    fillBots: boolean;
    secretWhispers?: boolean;
    hostSeatIndex?: number;
    timerConfig: { enabled: boolean; duration: 60 | 90 | 120 | 0 };
    startedAt?: number | null;
    seats: Record<number, RoomSeatPublic>;
    seatBlocks?: Record<number, number[]>;
    match: Record<string, unknown> | null;
    voiceParticipants?: VoiceCallParticipant[];
    actionSeq?: number;
    serverTime?: number;
    forceSync?: boolean;
  }) => void;
  applyServerDiceRoll: (payload: {
    dice: [number, number];
    player: number;
    isLucky7: boolean;
    isAutoPlay?: boolean;
    actionSeq?: number;
  }) => void;
  applyServerMatchEnded: (payload: {
    winner: number;
    rankings: RankingEntry[];
    startedAt?: number | null;
    durationSec?: number | null;
  }) => void;
  playSyncedAiDialogue: (seatIdx: number, event: BanterEvent, lineIdx: number) => void;
  playSyncedRivalryEvent: (payload: {
    kind: RivalryCalloutKind;
    actorSeat: number;
    targetSeat: number;
    leaderPct?: number;
    seedIdx?: number;
  }) => void;
  appendChatMessage: (msg: ChatMessage) => void;
  setPendingServerGul: (choice: PendingMoveChoice | null) => void;
  setPendingInviteCode: (code: string | null) => void;
  setRoomError: (err: string | null) => void;
  leaveOnlineRoomLocal: () => void;

  // Live Voice Call Mutations
  setVoiceCallState: (patch: {
    voiceCallJoined?: boolean;
    voiceCallConnecting?: boolean;
    voiceCallMuted?: boolean;
    voiceMicLevel?: number;
    voiceMicTestActive?: boolean;
  }) => void;
  setVoiceCallParticipants: (participants: VoiceCallParticipant[]) => void;
  setVoiceSpeakingSeats: (seats: number[]) => void;
  setVoicePeerStatuses: (statuses: Record<number, string>) => void;
  setVoiceSeatVolume: (seatIdx: number, volume: number) => void;

  // Whisper & Voice Note Mutations
  openWhisperModal: (preselectSeats?: number[]) => void;
  closeWhisperModal: () => void;
  setSecretWhispers: (secretWhispers: boolean) => void;
  appendOutgoingWhisper: (payload: {
    id: string;
    toSeats: number[];
    targetNames: string[];
    audioUrl: string;
    duration: number;
    timestamp: number;
  }) => void;
  receiveWhisper: (whisper: IncomingWhisper) => void;
  playIncomingWhisper: (fromSeat: number) => void;
  dismissIncomingWhisper: (fromSeat: number) => void;
  playVoiceNote: (msgId: string) => void;
  dismissVoiceNote: (msgId: string) => void;
  toggleBlockWhisperSeat: (seatIdx: number) => void;
  blockPlayerSeat: (seatIdx: number) => void;
  unblockPlayerSeat: (seatIdx: number) => void;
  reportPlayerSeat: (
    seatIdx: number,
    reason: ReportReason,
    details?: string,
  ) => Promise<{ success: boolean; error?: string }>;
  setWhisperRecordingSeat: (seatIdx: number | null) => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;
let aiTimeout: ReturnType<typeof setTimeout> | null = null;
let passTimeout: ReturnType<typeof setTimeout> | null = null;
let rollTimeout: ReturnType<typeof setTimeout> | null = null;
let pendingRollFinalize: (() => void) | null = null;
let pendingRollRemainingMs = 0;
let rollStartedAt = 0;
let pendingPassCallback: (() => void) | null = null;
let banterTimers: Array<ReturnType<typeof setTimeout>> = [];
let lastRoutineSpeechAt = 0;
let lastSyncedDialogueKey = '';
let lastSyncedDialogueAt = 0;
let lastPassPlayAiTokenOverrides: Partial<Record<number, CharacterArchetypeId>> = {};
const whisperBadgeTimers = new Map<number, ReturnType<typeof setTimeout>>();
let rivalryBannerTimer: ReturnType<typeof setTimeout> | null = null;
let rivalryBannerSeq = 0;
let reactionSeq = 0;
const localReactionTimers = new Map<number, ReturnType<typeof setTimeout>>();
let tokenCelebrationTimer: ReturnType<typeof setTimeout> | null = null;
let tokenCelebrationSeq = 0;

function clearRivalryUiTimers() {
  if (rivalryBannerTimer) {
    clearTimeout(rivalryBannerTimer);
    rivalryBannerTimer = null;
  }
  if (tokenCelebrationTimer) {
    clearTimeout(tokenCelebrationTimer);
    tokenCelebrationTimer = null;
  }
  localReactionTimers.forEach((t) => clearTimeout(t));
  localReactionTimers.clear();
}

function clearLocalTimers() {
  if (aiTimeout) {
    clearTimeout(aiTimeout);
    aiTimeout = null;
  }
  if (passTimeout) {
    clearTimeout(passTimeout);
    passTimeout = null;
  }
  if (rollTimeout) {
    clearTimeout(rollTimeout);
    rollTimeout = null;
  }
  pendingRollFinalize = null;
  pendingRollRemainingMs = 0;
  rollStartedAt = 0;
  pendingPassCallback = null;
  banterTimers.forEach((t) => clearTimeout(t));
  banterTimers = [];
  clearRivalryUiTimers();
}

function isSeatBlockedWithMe(
  st: Pick<GameStoreState, 'mySeat' | 'blockedWhisperSeats' | 'roomSeatBlocks'>,
  seatIdx: number,
): boolean {
  if (st.blockedWhisperSeats.includes(seatIdx)) return true;
  const me = st.mySeat;
  if (typeof me === 'number' && st.roomSeatBlocks) {
    if (st.roomSeatBlocks[me]?.includes(seatIdx) || st.roomSeatBlocks[seatIdx]?.includes(me)) {
      return true;
    }
  }
  return false;
}

function suspendLocalTimers() {
  if (aiTimeout) {
    clearTimeout(aiTimeout);
    aiTimeout = null;
  }
  if (passTimeout) {
    clearTimeout(passTimeout);
    passTimeout = null;
  }
  if (rollTimeout) {
    clearTimeout(rollTimeout);
    rollTimeout = null;
    if (pendingRollFinalize && rollStartedAt > 0) {
      pendingRollRemainingMs = Math.max(120, pendingRollRemainingMs - (Date.now() - rollStartedAt));
    }
  }
}

type CaptureWarningDecision = 'none' | 'coachSkip' | 'penaltySave';

function evaluateCaptureWarningDecision(
  st: Pick<
    GameStoreState,
    | 'prefs'
    | 'winStats'
    | 'players'
    | 'pawns'
    | 'playerStats'
    | 'movesAvailable'
    | 'dice'
    | 'isOnline'
    | 'mySeat'
    | 'penaltySaveUsedThisMatch'
    | 'turnRequiredCaptures'
    | 'turnCapturesMade'
    | 'turnStartCaptures'
    | 'turnCandidatePawns'
    | 'turnMidTurnMissedCandidates'
    | 'turnCapturingPawns'
    | 'turnPendingSecondCapturePawns'
  >,
  pIdx: number,
  pawnIdx: number,
  steps: number,
  dieIdx: number | 'combined',
): CaptureWarningDecision {
  const mode = st.prefs.captureWarningMode ?? 'first3';
  if (mode === 'off') return 'none';
  const player = st.players[pIdx];
  if (!player || player.isAI) return 'none';

  const ob = evaluateCaptureObligation(st.pawns, pIdx, st.movesAvailable, st.dice);
  const effectiveRequired = (
    st.turnCapturesMade > 0
      ? st.turnRequiredCaptures
      : Math.max(st.turnRequiredCaptures, ob.requiredCaptures)
  ) as 0 | 1 | 2;
  const remainingRequired = Math.max(0, effectiveRequired - st.turnCapturesMade);
  if (remainingRequired <= 0) return 'none';
  if (isMovePartOfCaptureSequence(st.pawns, pIdx, pawnIdx, steps, dieIdx, st.movesAvailable, st.dice)) {
    return 'none';
  }

  const cleanName = stripSeatTag(player.name);
  const playedCount =
    st.winStats.playerMatches?.[cleanName] ??
    st.winStats.playerMatches?.[player.name] ??
    0;

  // Keep existing free Missed Capture Warning for the first 3 newcomer matches (matchCount <= 3) or Always ON
  if (mode === 'always' || playedCount < 3) {
    return remainingRequired > 0 && ob.requiredCaptures > 0 ? 'coachSkip' : 'none';
  }

  // Starting from Match 4+ (mode === 'first3' && playedCount >= 3):
  // Trigger ONLY in User vs AI matches (single human vs bots) or privately in Online Multiplayer for active player
  const isAllowedScope = st.isOnline
    ? st.mySeat === pIdx
    : st.players.filter((p) => !p.isAI).length === 1;
  if (!isAllowedScope) return 'none';

  if ((st.penaltySaveUsedThisMatch[pIdx] ?? 0) >= MAX_PENALTY_SAVES_PER_MATCH) {
    return 'none';
  }

  // Only prompt when the tapped non-capturing move would actually trigger a missed-capture penalty
  const simPawns = st.pawns.map((row) => row.map((p) => ({ ...p })));
  const simStats = st.playerStats.map((s) => ({ ...s }));
  const simMoves = [...st.movesAvailable];
  const simOutcome = executePawnMove(simPawns, simStats, pIdx, pawnIdx, steps, st.dice, simMoves);
  if (!simOutcome.moved || simOutcome.wonMatch) return 'none';

  if (dieIdx === 'combined') {
    simMoves.length = 0;
  } else {
    simMoves.splice(dieIdx, 1);
  }

  const simCapturesMade = st.turnCapturesMade + (simOutcome.capturedVictims.length > 0 ? 1 : 0);
  const simRemainingMovable = simMoves.length > 0 && canAnyPawnMove(simPawns, pIdx, simMoves, st.dice);

  if (!simRemainingMovable) {
    const simCandidatePawns =
      st.turnCandidatePawns.length > 0 ? st.turnCandidatePawns : ob.candidatePawns;
    const simMidMissed =
      st.turnCapturesMade > 0 && ob.candidatePawns.length > 0
        ? Array.from(new Set([...st.turnMidTurnMissedCandidates, ...ob.candidatePawns]))
        : st.turnMidTurnMissedCandidates;
    const penalized = checkCompulsoryCapturePenalties(
      simPawns,
      simStats,
      pIdx,
      effectiveRequired,
      simCapturesMade,
      simCandidatePawns,
      simMidMissed,
      st.turnCapturingPawns,
      st.turnPendingSecondCapturePawns,
    );
    return penalized.length > 0 ? 'penaltySave' : 'none';
  }

  const turnStartSingles = (st.turnStartCaptures || []).filter((c) => c.diceIndices.length === 1);
  const simMidUpdate = resolveMidTurnCaptureUpdate(
    simPawns,
    pIdx,
    simMoves,
    st.dice,
    effectiveRequired,
    simCapturesMade,
    st.turnCandidatePawns,
    st.turnMidTurnMissedCandidates,
    turnStartSingles,
  );
  return simCapturesMade + simMidUpdate.nextOb.requiredCaptures < simMidUpdate.requiredCaptures
    ? 'penaltySave'
    : 'none';
}

function classifyHumanMoveSafety(
  pawns: PawnState[][],
  pIdx: number,
  pawnIdx: number,
): { landedSafeOrStack: boolean; landedExposed: boolean } {
  const pawn = pawns[pIdx]?.[pawnIdx];
  if (!pawn || pawn.status !== 'on-path') {
    return { landedSafeOrStack: true, landedExposed: false };
  }
  const path = getPawnPath(pIdx);
  const space = pawn.pos >= 0 && pawn.pos < path.length ? path[pawn.pos] : undefined;
  if (!space || isSafeSpace(space)) {
    return { landedSafeOrStack: true, landedExposed: false };
  }
  const friendlyStack = pawns[pIdx].some((op, idx) => {
    if (idx === pawnIdx || op.status !== 'on-path') return false;
    const sp = op.pos >= 0 && op.pos < path.length ? path[op.pos] : undefined;
    return !!sp && !sp.isHome && sp.arm === space.arm && sp.c === space.c && sp.r === space.r;
  });
  if (friendlyStack) {
    return { landedSafeOrStack: true, landedExposed: false };
  }
  let landedExposed = false;
  for (let oIdx = 0; oIdx < pawns.length; oIdx++) {
    if (oIdx === pIdx) continue;
    const oPath = getPawnPath(oIdx);
    for (const op of pawns[oIdx] || []) {
      if (op.status !== 'on-path') continue;
      for (let d = 1; d <= 6; d++) {
        const target = op.pos + d;
        if (target >= oPath.length) break;
        const oSpace = oPath[target];
        if (oSpace && !oSpace.isHome && oSpace.arm === space.arm && oSpace.c === space.c && oSpace.r === space.r) {
          landedExposed = true;
          break;
        }
      }
      if (landedExposed) break;
    }
    if (landedExposed) break;
  }
  return { landedSafeOrStack: false, landedExposed };
}

export const useGameStore = create<GameStoreState>((set, get) => {
  const initialPrefs = runSdk.loadPreferences();
  const initialStats = runSdk.loadWinStats();
  const initialPlayers = runSdk.loadPlayers();
  const initialProgression = loadProgression(initialPrefs);
  const initialAiAdaptiveProfile = loadAiAdaptiveProfile();

  sfx.setVolumes(initialPrefs.volume, initialPrefs.musicVolume);
  sfx.setAiVoiceMuted(initialPrefs.aiVoiceMuted);
  void preloadDialogueLanguage(initialPrefs.language);

  const emitBanter = (pIdx: number, event: BanterEvent, delayMs = 0, forceSpeak = false) => {
    const run = () => {
      const st = get();
      if (!st.gameStarted && event !== 'banter') return;
      const player = st.players[pIdx];
      if (!player || !player.isAI) return;

      const emote = getPersonalityEmote(player.personality);
      st.sceneHandlers.spawnReaction?.(pIdx, emote);

      const isSeatMuted = st.prefs.mutedSeats.includes(pIdx);
      const isMuted = st.prefs.aiVoiceMuted || isSeatMuted;
      if (isMuted && !forceSpeak) return;

      const isHighPriority =
        forceSpeak ||
        event === 'capture' ||
        event === 'captured' ||
        event === 'win' ||
        event === 'loss' ||
        event === 'lucky7' ||
        event === 'lucky_roll' ||
        event === 'pawn_home' ||
        event === 'home_stretch' ||
        event === 'penalty' ||
        event === 'banter';

      const now = Date.now();
      const routineCooldownOk = now - lastRoutineSpeechAt >= 4200;
      const shouldSpeak =
        isHighPriority ||
        (event === 'turn' && routineCooldownOk && !sfx.isVoiceBusy() && Math.random() < 0.72) ||
        (event === 'roll' && routineCooldownOk && !sfx.isVoiceBusy() && Math.random() < 0.45);

      if (!shouldSpeak) return;

      if (!isHighPriority) {
        lastRoutineSpeechAt = now;
      }

      const { text: line, lineIdx } = getAILineWithIndex(st.prefs.language, event, undefined, player.gender);

      if (!isMuted && st.prefs.volume > 0.01) {
        sfx.speakTTS(line, st.prefs.language, {
          isAi: true,
          gender: player.gender,
          seatIdx: pIdx,
          priority: isHighPriority ? 'high' : 'normal',
          staticClipUrl: getStaticAiClipUrl(st.prefs.language, event, lineIdx, player.gender),
          onStart: () => {
            get().sceneHandlers.showSpeech?.(pIdx, line);
            set({ speakingSeat: pIdx });
          },
          onEnd: () => {
            if (get().speakingSeat === pIdx) set({ speakingSeat: null });
          },
        });
      } else if (forceSpeak) {
        st.sceneHandlers.showSpeech?.(pIdx, line);
      }
    };

    if (delayMs > 0) {
      const t = setTimeout(run, delayMs);
      banterTimers.push(t);
    } else {
      run();
    }
  };

  const recordReactionInternal = (seatIdx: number, emoji: string) => {
    const st = get();
    if (seatIdx < 0 || seatIdx >= 5 || st.prefs.mutedSeats.includes(seatIdx)) return;
    const prevTimer = localReactionTimers.get(seatIdx);
    if (prevTimer) clearTimeout(prevTimer);
    const key = ++reactionSeq;
    const until = Date.now() + 2400;
    set((cur) => ({
      localReactions: {
        ...cur.localReactions,
        [seatIdx]: { seatIndex: seatIdx, emoji, until, key },
      },
    }));
    const t = setTimeout(() => {
      localReactionTimers.delete(seatIdx);
      set((cur) => {
        if (cur.localReactions[seatIdx]?.key !== key) return cur;
        const next = { ...cur.localReactions };
        delete next[seatIdx];
        return { localReactions: next };
      });
    }, 2400);
    localReactionTimers.set(seatIdx, t);
    st.sceneHandlers.spawnReaction?.(seatIdx, emoji);
  };

  const triggerCrowdReactions = (targetSeat: number, actorSeat: number, emojis: string[]) => {
    const st = get();
    st.players.forEach((pl, idx) => {
      if (idx === targetSeat || st.prefs.mutedSeats.includes(idx)) return;
      if (!pl.isAI && idx !== actorSeat) return;
      const emoji = emojis[idx % emojis.length] || '🎯';
      const delay = idx === actorSeat ? 0 : 180 + idx * 140;
      const t = setTimeout(() => {
        recordReactionInternal(idx, emoji);
      }, delay);
      banterTimers.push(t);
    });
  };

  const emitRivalryEvent = (opts: {
    actorSeat: number;
    kind: RivalryCalloutKind;
    targetSeat: number;
    leaderPct?: number;
    delayMs?: number;
    seedIdx?: number;
    voiceActorSeat?: number;
  }) => {
    const { actorSeat, kind, targetSeat, leaderPct = 0, delayMs = 0, seedIdx, voiceActorSeat } = opts;
    const run = () => {
      const st = get();
      if (!st.gameStarted || st.matchOver) return;
      const actorPlayer = st.players[actorSeat];
      const voiceIdx =
        typeof voiceActorSeat === 'number' && voiceActorSeat >= 0 && voiceActorSeat < 5
          ? voiceActorSeat
          : actorSeat;
      const voicePlayer = st.players[voiceIdx];
      const targetName = stripSeatTag(st.players[targetSeat]?.name || `Player ${targetSeat + 1}`);
      const actorName = stripSeatTag(actorPlayer?.name || `Player ${actorSeat + 1}`);
      const pctRounded = Math.max(0, Math.round(leaderPct || 0));
      const personality = voicePlayer?.personality || actorPlayer?.personality || 'Rival';
      const resolvedSeed =
        typeof seedIdx === 'number' && Number.isInteger(seedIdx) && seedIdx >= 0
          ? seedIdx
          : pickRivalryCalloutIndex(personality, kind);
      const message = getRivalryCalloutLine(personality, kind, targetName, pctRounded, resolvedSeed);

      let icon = '🚨';
      let title = `TARGET LOCKED • ${targetName.toUpperCase()} (${pctRounded}%)`;
      let observerEmojis = ['🎯', '🚨', '⚔️', '🔥'];
      if (kind === 'leader_hit') {
        icon = '🎯';
        title = `LEADER DETHRONED • ${actorName.toUpperCase()} HIT ${targetName.toUpperCase()}`;
        observerEmojis = ['🎯', '🔥', '😱', '💥', '👑'];
      } else if (kind === 'grudge_hit') {
        icon = '🔥';
        title = `PAYBACK! • ${actorName.toUpperCase()} VS ${targetName.toUpperCase()}`;
        observerEmojis = ['🔥', '⚔️', '😤', '💥'];
      }

      if (rivalryBannerTimer) {
        clearTimeout(rivalryBannerTimer);
        rivalryBannerTimer = null;
      }
      const bannerId = ++rivalryBannerSeq;
      const until = Date.now() + 4200;
      set({
        rivalryBanner: {
          id: bannerId,
          kind,
          icon,
          title,
          message,
          targetSeat,
          actorSeat,
          leaderPct: pctRounded,
          until,
        },
      });
      rivalryBannerTimer = setTimeout(() => {
        rivalryBannerTimer = null;
        if (get().rivalryBanner?.id === bannerId) {
          set({ rivalryBanner: null });
        }
      }, 4200);

      triggerCrowdReactions(targetSeat, actorSeat, observerEmojis);

      if (voicePlayer && voicePlayer.isAI && !st.prefs.mutedSeats.includes(voiceIdx)) {
        recordReactionInternal(voiceIdx, kind === 'dethrone_alert' ? '🎯' : '🔥');
        if (st.prefs.aiVoiceMuted) {
          st.sceneHandlers.showSpeech?.(voiceIdx, message);
          return;
        }
        if (st.prefs.volume > 0.01) {
          sfx.speakTTS(message, 'en', {
            isAi: true,
            gender: voicePlayer.gender,
            seatIdx: voiceIdx,
            priority: 'high',
            onStart: () => {
              get().sceneHandlers.showSpeech?.(voiceIdx, message);
              set({ speakingSeat: voiceIdx });
            },
            onEnd: () => {
              if (get().speakingSeat === voiceIdx) set({ speakingSeat: null });
            },
          });
        } else {
          st.sceneHandlers.showSpeech?.(voiceIdx, message);
        }
      }
    };

    if (delayMs > 0) {
      const t = setTimeout(run, delayMs);
      banterTimers.push(t);
    } else {
      run();
    }
  };

  const schedulePassTurn = (delayMs: number) => {
    if (passTimeout) {
      clearTimeout(passTimeout);
      passTimeout = null;
    }
    const fn = () => {
      pendingPassCallback = null;
      passTimeout = null;
      advanceLocalTurn();
    };
    pendingPassCallback = fn;
    const st = get();
    if (st.isPaused || st.adOverlayOpen || st.activeModal === 'saveToken') {
      return;
    }
    passTimeout = setTimeout(fn, delayMs);
  };

  const scheduleAITurnIfNeeded = (moveDelayMs?: number) => {
    const st = get();
    if (st.isOnline || !st.gameStarted || st.matchOver || st.screen !== 'playing') return;
    if (st.isPaused || st.adOverlayOpen || st.activeModal === 'saveToken') return;
    const current = st.players[st.currentPlayer];
    if (!current || (!current.isAI && !st.turnAutoPlay)) return;

    if (aiTimeout) {
      clearTimeout(aiTimeout);
      aiTimeout = null;
    }

    const expectedSeat = st.currentPlayer;
    if (!st.hasRolled && !st.isRolling) {
      aiTimeout = setTimeout(() => {
        const cur = get();
        if (cur.isOnline || cur.matchOver || !cur.gameStarted || cur.currentPlayer !== expectedSeat) return;
        if (cur.isPaused || cur.adOverlayOpen || cur.activeModal === 'saveToken') return;
        if (cur.hasRolled || cur.isRolling) return;
        if (!cur.players[expectedSeat]?.isAI && !cur.turnAutoPlay) return;
        cur.rollLocalDice(false, true);
      }, moveDelayMs ?? (st.turnAutoPlay ? 750 : 1450));
    } else if (st.hasRolled && !st.isRolling && st.movesAvailable.length > 0) {
      aiTimeout = setTimeout(() => {
        const cur = get();
        if (cur.isOnline || cur.matchOver || !cur.gameStarted || cur.currentPlayer !== expectedSeat) return;
        if (cur.isPaused || cur.adOverlayOpen || cur.activeModal === 'saveToken') return;
        if (!cur.hasRolled || cur.isRolling) return;
        if (!cur.players[expectedSeat]?.isAI && !cur.turnAutoPlay) return;
        const activePlayer = cur.players[cur.currentPlayer];
        const adaptiveModifiers = !cur.isOnline
          ? computeAdaptiveAiModifiers(cur.aiAdaptiveProfile)
          : null;
        const { move } = pickBestAIMove(cur.pawns, cur.currentPlayer, cur.movesAvailable, cur.dice, {
          personality: activePlayer?.personality,
          grudgeTargetIdx: cur.grudges[cur.currentPlayer]?.targetIdx ?? null,
          adaptiveModifiers,
        });
        if (!move) {
          advanceLocalTurn();
          return;
        }
        executeLocalMoveStep(move.pawnIdx, move.steps, move.dieIdx, true);
      }, moveDelayMs ?? (st.turnAutoPlay ? 700 : 1120));
    }
  };

  const resumeSuspendedLocalExecution = () => {
    const cur = get();
    if (cur.isOnline || cur.matchOver || !cur.gameStarted || cur.screen !== 'playing') return;
    if (cur.isPaused || cur.adOverlayOpen || cur.activeModal === 'saveToken') return;

    if (pendingRollFinalize) {
      rollStartedAt = Date.now();
      const delay = Math.max(120, pendingRollRemainingMs || 400);
      rollTimeout = setTimeout(pendingRollFinalize, delay);
    } else if (pendingPassCallback) {
      passTimeout = setTimeout(pendingPassCallback, 450);
    } else {
      scheduleAITurnIfNeeded(cur.turnAutoPlay ? 350 : 650);
    }
  };

  const notifyCompletedMissions = (tasks: DailyMissionTask[]) => {
    if (!tasks || tasks.length === 0) return;
    const summary = tasks
      .map((t) => `${t.emoji} ${t.title} (+${t.gems || 25} 💎)`)
      .join(' • ');
    get().showToast(`✅ Mission Complete! ${summary}`);
  };

  const finishLocalVictory = (winnerIdx: number) => {
    clearLocalTimers();
    const st = get();
    const rankings = getPlayerRankings(st.pawns, st.players, st.playerStats, winnerIdx);
    const winnerName = st.players[winnerIdx]?.name || 'Player';
    const nextPlayerMatches = { ...(st.winStats.playerMatches || {}) };
    st.players.forEach((p) => {
      if (!p.isAI) {
        const clean = stripSeatTag(p.name);
        nextPlayerMatches[clean] = (nextPlayerMatches[clean] || 0) + 1;
      }
    });
    const nextStats: WinStats = {
      ...st.winStats,
      wins: { ...st.winStats.wins },
      balances: { ...st.winStats.balances },
      bonds: { ...st.winStats.bonds },
      history: { ...st.winStats.history },
      matchesPlayed: (st.winStats.matchesPlayed || 0) + 1,
      playerMatches: nextPlayerMatches,
    };
    nextStats.wins[winnerName] = (nextStats.wins[winnerName] || 0) + 1;

    if (st.isTournament) {
      nextStats.balances[winnerName] = (nextStats.balances[winnerName] ?? 5) + 2;
      if (nextStats.wins[winnerName] === 100) nextStats.balances[winnerName] += 100;
      if (nextStats.wins[winnerName] === 1000) nextStats.balances[winnerName] += 1000;
    }

    runSdk.saveWinStats(nextStats);
    sfx.play('win');
    emitBanter(winnerIdx, 'win');
    const losingAi = st.players
      .map((p, idx) => ({ p, idx }))
      .filter((x) => x.p.isAI && x.idx !== winnerIdx);
    if (losingAi.length > 0) {
      const pick = losingAi[Math.floor(Math.random() * losingAi.length)];
      emitBanter(pick.idx, 'loss', 2400);
    }

    const matchDurationSec = st.matchStartedAt
      ? Math.max(1, Math.round((Date.now() - st.matchStartedAt) / 1000))
      : null;

    let nextProgression = st.progression;
    const localMissionSeat = st.isOnline
      ? typeof st.mySeat === 'number' && st.mySeat >= 0 && st.mySeat < 5
        ? st.mySeat
        : -1
      : st.players.findIndex((p) => !p.isAI);
    let nextAiAdaptiveProfile = st.aiAdaptiveProfile;
    if (!st.isOnline) {
      const localKeyId = st.matchId || `local_${st.matchStartedAt || Date.now()}`;
      const localMatchKey = `local:${localKeyId}:${st.matchStartedAt || 0}`;
      recordCompletedMatch({
        matchKey: localMatchKey,
        isOnline: false,
        isTournament: st.isTournament,
        mode: st.isTournament ? 'Tournament' : '5-Way',
        winnerIdx,
        durationSec: matchDurationSec,
        players: st.players,
        activeSeats: [true, true, true, true, true],
        rankings,
        playerStats: st.playerStats,
        balances: nextStats.balances,
      });
      if (localMissionSeat >= 0) {
        const myRankEntry = rankings.find((r) => r.seat === localMissionSeat);
        const matchEndMissionRes = recordMatchEndMissions(st.progression, localMatchKey, {
          won: winnerIdx === localMissionSeat,
          is5Way: true,
          rank: myRankEntry?.rank,
          matchCaptures: st.playerStats[localMissionSeat]?.captures_made ?? 0,
        });
        nextProgression = matchEndMissionRes.nextState;
        if (matchEndMissionRes.newlyCompleted.length > 0) {
          notifyCompletedMissions(matchEndMissionRes.newlyCompleted);
        }

        const hasAiOpponents = st.players.some((p) => p.isAI);
        if (hasAiOpponents) {
          const updatedAi = recordLocalMatchOutcomeAgainstAi({
            won: winnerIdx === localMissionSeat,
            humanCaptures: st.playerStats[localMissionSeat]?.captures_made ?? 0,
            humanTimesCaptured: st.playerStats[localMissionSeat]?.times_captured ?? 0,
            hasAiOpponents: true,
            isOnline: false,
          });
          if (updatedAi) nextAiAdaptiveProfile = updatedAi;
        }
      }
    }

    set({
      matchOver: true,
      winner: winnerIdx,
      winAnimationCompleted: false,
      matchDurationSec,
      rankings,
      winStats: nextStats,
      progression: nextProgression,
      aiAdaptiveProfile: nextAiAdaptiveProfile,
      movesAvailable: [],
      turnAutoPlay: false,
      pendingCoachMove: null,
      pendingGulMove: null,
      bannerText: `🏆 ${winnerName} ${translate(st.prefs.language, 'win_text')}`,
      activeModal: 'victory',
    });
  };

  const advanceLocalTurn = () => {
    const st = get();
    if (st.isOnline || st.matchOver || !st.gameStarted) return;
    clearLocalTimers();
    sfx.stopHeartbeat();

    const endingSeat = st.currentPlayer;
    const keepSame = st.extraTurnEarned;
    const nextP = keepSame ? st.currentPlayer : (st.currentPlayer + 1) % 5;
    const nextPlayerObj = st.players[nextP];

    const nextGrudges = st.grudges.map((g) => (g ? { ...g } : null));
    decrementSeatGrudge(nextGrudges, endingSeat);

    set({
      currentPlayer: nextP,
      hasRolled: false,
      isRolling: false,
      turnAutoPlay: false,
      movesAvailable: [],
      selectedDieIndex: null,
      userSelectedDie: false,
      extraTurnEarned: false,
      extraTurnReason: null,
      noMoveDouble6Streak: keepSame ? st.noMoveDouble6Streak : 0,
      lucky7UsedThisTurn: false,
      turnCapturedPawn: false,
      turnStartCaptures: [],
      turnRequiredCaptures: 0,
      turnCapturesMade: 0,
      turnCandidatePawns: [],
      turnMidTurnMissedCandidates: [],
      turnCapturingPawns: [],
      turnPendingSecondCapturePawns: [],
      turnContestedStackNodes: [],
      pendingCoachMove: null,
      pendingGulMove: null,
      grudges: nextGrudges,
      turnSecondsLeft: st.prefs.turnTimerEnabled ? st.prefs.turnTimerDuration : 0,
      bannerText: keepSame
        ? `🎲 ${nextPlayerObj.name} Bonus Turn!`
        : `${nextPlayerObj.name}: ${translate(st.prefs.language, 'roll_hint')}`,
    });

    if (nextPlayerObj.isAI) {
      emitBanter(nextP, 'turn');
      scheduleAITurnIfNeeded();
    }
  };

  const executeLocalMoveStep = (
    pawnIdx: number,
    steps: number,
    dieIdx: number | 'combined',
    bypassPrompts = false,
    protectedSeats?: Set<number>,
  ) => {
    const st = get();
    if (st.matchOver || !st.hasRolled || st.isRolling) return;
    const pIdx = st.currentPlayer;
    const player = st.players[pIdx];

    if (!canMovePawn(st.pawns, pIdx, pawnIdx, steps, st.dice, st.movesAvailable)) return;

    const effectiveBypass = bypassPrompts || st.turnAutoPlay;

    // Coach warning (newcomer matches 1-3 / Always ON) or Missed-Capture Penalty Protection (Match 4+, User vs AI)
    const warnDecision = !effectiveBypass
      ? evaluateCaptureWarningDecision(st, pIdx, pawnIdx, steps, dieIdx)
      : 'none';
    if (warnDecision === 'coachSkip') {
      sfx.play('heartbeat', 0.85);
      set({
        pendingCoachMove: { pawnIdx, steps, dieIdx },
        activeModal: 'coachSkip',
      });
      return;
    }
    if (warnDecision === 'penaltySave') {
      suspendLocalTimers();
      sfx.play('heartbeat', 0.85);
      void preloadRewardedAd('penalty_save');
      set({
        pendingCoachMove: { pawnIdx, steps, dieIdx },
        activeModal: 'penaltySave',
      });
      return;
    }

    // Centre Home ("Gul or Pass") choice whenever 1 lone runner on track reaches pos 69 (except winning Gul)
    const currPawn = st.pawns[pIdx][pawnIdx];
    const destPos = currPawn.status === 'home' ? 0 : currPawn.pos + steps;
    const path = getPawnPath(pIdx);
    if (
      !player.isAI &&
      destPos === path.length - 1 &&
      shouldPromptGulChoice(st.pawns, pIdx, steps, dieIdx, st.dice)
    ) {
      if (st.turnAutoPlay) {
        const nextMoves = [...st.movesAvailable];
        if (dieIdx === 'combined') nextMoves.length = 0;
        else if (typeof dieIdx === 'number' && dieIdx >= 0) nextMoves.splice(dieIdx, 1);

        const canMoveRem = nextMoves.length > 0 && canAnyPawnMove(st.pawns, pIdx, nextMoves, st.dice);
        if (!canMoveRem) {
          const nextPawns = st.pawns.map((row) => row.map((p) => ({ ...p })));
          const nextStats = st.playerStats.map((s) => ({ ...s }));
          const penalized = checkCompulsoryCapturePenalties(
            nextPawns,
            nextStats,
            pIdx,
            st.turnRequiredCaptures,
            st.turnCapturesMade,
            st.turnCandidatePawns,
            st.turnMidTurnMissedCandidates,
            st.turnCapturingPawns,
            st.turnPendingSecondCapturePawns,
          );
          const abandonRes = resolveAbandonedStackCaptures(
            nextPawns,
            pIdx,
            st.turnContestedStackNodes,
            true,
            [],
            st.dice,
          );
          let banner = "⏱️ Time's up! Auto-passed Gul entry.";
          if (penalized.length > 0) {
            const pName = player?.name || 'Player';
            banner =
              penalized.length > 1
                ? `⚠️ ${pName}: Missed capture! ${penalized.length} token(s) sent back to base.`
                : `⚠️ ${pName}: ${translate(st.prefs.language, 'missed_capture_desc')}`;
            sfx.play('whoosh', 0.8);
            emitBanter(pIdx, 'penalty');
          } else if (abandonRes.captured.length > 0) {
            const pName = stripSeatTag(player?.name || 'Player');
            banner = `⚠️ ${pName} left ${abandonRes.captured.length} token(s) exposed under an enemy stack — auto-captured!`;
            sfx.play('whoosh', 0.85);
          }
          set({
            pawns: nextPawns,
            playerStats: nextStats,
            movesAvailable: [],
            turnPendingSecondCapturePawns: [],
            turnContestedStackNodes: [],
            ...(penalized.length > 0 ? { extraTurnEarned: false, extraTurnReason: null } : {}),
            bannerText: banner,
          });
          schedulePassTurn(750);
        } else {
          set({
            movesAvailable: nextMoves,
            selectedDieIndex: 0,
            userSelectedDie: false,
            bannerText: "⏱️ Time's up! Auto-passed Gul...",
          });
          scheduleAITurnIfNeeded(220);
        }
        return;
      }
      if (!effectiveBypass) {
        set({
          pendingGulMove: { pawnIdx, steps, dieIdx },
          activeModal: 'gulPass',
        });
        return;
      }
    }

    // 2x Save Token (Watch Ad) interception in Local / VS Bot modes ONLY (never online)
    if (!st.isOnline && !protectedSeats) {
      const previewVictims = previewMoveCapturedVictims(
        st.pawns,
        pIdx,
        pawnIdx,
        steps,
        st.dice,
        st.movesAvailable,
      );
      const eligibleVictim = previewVictims.find(
        (v) =>
          v.playerIdx !== pIdx &&
          st.players[v.playerIdx] &&
          !st.players[v.playerIdx].isAI &&
          (st.saveTokenUsedThisMatch[v.playerIdx] ?? 0) < MAX_SAVE_TOKEN_PER_MATCH,
      );
      if (eligibleVictim) {
        suspendLocalTimers();
        set({
          pendingSaveToken: {
            moverIdx: pIdx,
            pawnIdx,
            steps,
            dieIdx,
            bypassPrompts: effectiveBypass,
            victimSeat: eligibleVictim.playerIdx,
            victimName: stripSeatTag(
              st.players[eligibleVictim.playerIdx]?.name || `Player ${eligibleVictim.playerIdx + 1}`,
            ),
            secondsLeft: 10,
            protectedSeats: [],
          },
          activeModal: 'saveToken',
        });
        return;
      }
    }

    const nextPawns = st.pawns.map((row) => row.map((p) => ({ ...p })));
    const nextStats = st.playerStats.map((s) => ({ ...s }));
    const nextMoves = [...st.movesAvailable];
    const startPos = nextPawns[pIdx][pawnIdx].pos;
    const originContested =
      nextPawns[pIdx][pawnIdx].status === 'on-path'
        ? getContestedStackNodeAtPos(nextPawns, pIdx, startPos)
        : null;
    let contestedNodes = mergeContestedStackNode(st.turnContestedStackNodes, originContested);

    const preRivalry = evaluateRivalryState(st.pawns, -1);

    const outcome = executePawnMove(
      nextPawns,
      nextStats,
      pIdx,
      pawnIdx,
      steps,
      st.dice,
      nextMoves,
      protectedSeats,
    );
    if (!outcome.moved) return;

    const charId = resolveCharacterId(st.prefs.tokenStyle, pIdx, st.aiTokenOverrides);
    const charGender = resolveCharacterGender(st.prefs.tokenGenderMode, player?.gender);

    if (!charId) {
      sfx.play('move', 0.85);
    }

    let extraEarned = st.extraTurnEarned;
    let extraReason = st.extraTurnReason;
    let capturedFlag = st.turnCapturedPawn;
    let capturesMade = st.turnCapturesMade;
    const capturingPawns = [...st.turnCapturingPawns];
    let requiredCaptures = st.turnRequiredCaptures;
    let candidatePawns = [...st.turnCandidatePawns];
    let midTurnMissed = [...st.turnMidTurnMissedCandidates];
    const nextGrudges = st.grudges.map((g) => (g ? { ...g } : null));
    let hitLeaderBanner = '';

    const localMissionSeat = st.isOnline
      ? typeof st.mySeat === 'number' && st.mySeat >= 0 && st.mySeat < 5
        ? st.mySeat
        : -1
      : st.players.findIndex((p) => !p.isAI);

    if (outcome.reachedCenterHome) {
      extraEarned = true;
      extraReason = 'home';
      if (charId && outcome.capturedVictims.length === 0) {
        sfx.playCharacterAction(charId, charGender, 'center_home');
      }
      emitBanter(pIdx, 'pawn_home');
      if (pIdx === localMissionSeat) {
        const res = recordMissionProgress(get().progression, 'center_home', 1);
        if (res.nextState !== get().progression) {
          set({ progression: res.nextState });
        }
        if (res.newlyCompleted.length > 0) {
          notifyCompletedMissions(res.newlyCompleted);
        }
      }
    } else if (startPos >= 0 && startPos < COLORED_PATH_START_POS && nextPawns[pIdx][pawnIdx].pos >= COLORED_PATH_START_POS) {
      if (charId && outcome.capturedVictims.length === 0) {
        sfx.playCharacterAction(charId, charGender, 'home_stretch');
      }
      emitBanter(pIdx, 'home_stretch');
    }
    if (outcome.capturedVictims.length > 0) {
      extraEarned = true;
      extraReason = 'capture';
      capturedFlag = true;
      capturesMade += 1;
      if (!capturingPawns.includes(pawnIdx)) capturingPawns.push(pawnIdx);
      if (charId) {
        sfx.playCharacterCapture(charId, charGender);
      } else {
        sfx.play('capture');
      }
      if (pIdx === localMissionSeat) {
        const res = recordMissionProgress(
          get().progression,
          'capture',
          outcome.capturedVictims.length,
        );
        const cap5Res = syncMatchScopedMissionProgress(
          res.nextState,
          'capture3_5way',
          nextStats[pIdx]?.captures_made ?? 0,
        );
        if (cap5Res.nextState !== get().progression) {
          set({ progression: cap5Res.nextState });
        }
        const doneTasks = [...res.newlyCompleted, ...cap5Res.newlyCompleted];
        if (doneTasks.length > 0) {
          notifyCompletedMissions(doneTasks);
        }
      }

      const victimIdx = outcome.capturedVictims[0].playerIdx;
      const grudgeRes = recordCaptureGrudge(nextGrudges, pIdx, victimIdx);
      const hitLeader =
        preRivalry.leaderIdx !== -1 &&
        (preRivalry.tier === 'dethrone' || preRivalry.leaderPct >= 20) &&
        outcome.capturedVictims.some((v) => v.playerIdx === preRivalry.leaderIdx);

      if (hitLeader) {
        const leaderSeat = preRivalry.leaderIdx;
        const victimName = stripSeatTag(st.players[leaderSeat]?.name || `Player ${leaderSeat + 1}`);
        hitLeaderBanner = `🎯 ${stripSeatTag(player.name)} dethroned leader ${victimName}!`;
        const cheerAi = player.isAI
          ? pIdx
          : st.players.findIndex((pl, idx) => pl.isAI && idx !== leaderSeat);
        emitRivalryEvent({
          actorSeat: pIdx,
          kind: 'leader_hit',
          targetSeat: leaderSeat,
          leaderPct: preRivalry.leaderPct,
          voiceActorSeat: cheerAi !== -1 ? cheerAi : pIdx,
          delayMs: player.isAI ? 0 : 250,
        });
      } else if (grudgeRes.revengeHit) {
        emitRivalryEvent({
          actorSeat: pIdx,
          kind: 'grudge_hit',
          targetSeat: victimIdx,
          leaderPct: preRivalry.leaderPct,
        });
      } else {
        emitBanter(pIdx, 'capture');
      }
      emitBanter(victimIdx, 'captured', 2000);
    }

    const postRivalry = evaluateRivalryState(nextPawns, -1);
    let nextAlertedLeaders = st.dethroneAlertedLeaders;
    if (
      !outcome.wonMatch &&
      postRivalry.tier === 'dethrone' &&
      postRivalry.leaderIdx !== -1 &&
      !nextAlertedLeaders.includes(postRivalry.leaderIdx)
    ) {
      nextAlertedLeaders = [...nextAlertedLeaders, postRivalry.leaderIdx];
      const heraldSeat = st.players.findIndex((pl, idx) => pl.isAI && idx !== postRivalry.leaderIdx);
      const commentatorSeat = heraldSeat !== -1 ? heraldSeat : (postRivalry.leaderIdx + 1) % 5;
      emitRivalryEvent({
        actorSeat: commentatorSeat,
        kind: 'dethrone_alert',
        targetSeat: postRivalry.leaderIdx,
        leaderPct: postRivalry.leaderPct,
        delayMs: 650,
      });
    }

    if (!st.isOnline && player && !player.isAI && !st.turnAutoPlay) {
      const safety = classifyHumanMoveSafety(nextPawns, pIdx, pawnIdx);
      const enteredColoredOrHome =
        (startPos >= 0 &&
          startPos < COLORED_PATH_START_POS &&
          nextPawns[pIdx][pawnIdx].pos >= COLORED_PATH_START_POS) ||
        outcome.reachedCenterHome;
      const updatedAi = recordHumanMoveObservation(
        {
          capturedCount: outcome.capturedVictims.length,
          landedSafeOrStack: safety.landedSafeOrStack,
          landedExposed: safety.landedExposed,
          enteredColoredOrHome,
        },
        st.isOnline,
      );
      if (updatedAi) {
        set({ aiAdaptiveProfile: updatedAi });
      }
    }

    if (dieIdx === 'combined') {
      nextMoves.length = 0;
    } else {
      nextMoves.splice(dieIdx, 1);
    }

    if (outcome.wonMatch) {
      set({
        pawns: nextPawns,
        playerStats: nextStats,
        movesAvailable: [],
        rivalry: postRivalry,
        grudges: nextGrudges,
        dethroneAlertedLeaders: nextAlertedLeaders,
      });
      finishLocalVictory(pIdx);
      return;
    }

    const remainingMovable =
      nextMoves.length > 0 && canAnyPawnMove(nextPawns, pIdx, nextMoves, st.dice);

    const abandonRes = resolveAbandonedStackCaptures(
      nextPawns,
      pIdx,
      contestedNodes,
      !remainingMovable,
      nextMoves,
      st.dice,
    );
    contestedNodes = abandonRes.remainingNodes;
    const abandonedBanner =
      abandonRes.captured.length > 0
        ? `⚠️ ${stripSeatTag(player.name)} abandoned a contested pair — ${abandonRes.captured.length} token(s) auto-captured!`
        : '';
    if (abandonRes.captured.length > 0) {
      sfx.play('whoosh', 0.85);
      get().showToast(abandonedBanner);
    }

    if (!remainingMovable) {
      const penalized = checkCompulsoryCapturePenalties(
        nextPawns,
        nextStats,
        pIdx,
        requiredCaptures,
        capturesMade,
        candidatePawns,
        midTurnMissed,
        capturingPawns,
        st.turnPendingSecondCapturePawns,
      );
      let banner = hitLeaderBanner || abandonedBanner || (extraEarned ? 'Bonus Turn Earned!' : 'Turn finished!');
      if (penalized.length > 0) {
        extraEarned = false;
        extraReason = null;
        banner =
          penalized.length > 1
            ? `⚠️ ${player.name}: Missed capture! ${penalized.length} token(s) sent back to base.`
            : `⚠️ ${player.name}: ${translate(st.prefs.language, 'missed_capture_desc')}`;
        sfx.play('whoosh', 0.8);
        emitBanter(pIdx, 'penalty');
      }
      set({
        pawns: nextPawns,
        playerStats: nextStats,
        movesAvailable: [],
        selectedDieIndex: null,
        userSelectedDie: false,
        extraTurnEarned: extraEarned,
        extraTurnReason: extraReason,
        turnCapturedPawn: capturedFlag,
        turnRequiredCaptures: requiredCaptures,
        turnCapturesMade: capturesMade,
        turnCandidatePawns: candidatePawns,
        turnMidTurnMissedCandidates: midTurnMissed,
        turnCapturingPawns: capturingPawns,
        turnPendingSecondCapturePawns: [],
        turnContestedStackNodes: [],
        rivalry: postRivalry,
        grudges: nextGrudges,
        dethroneAlertedLeaders: nextAlertedLeaders,
        bannerText: banner,
      });
      schedulePassTurn(
        st.turnAutoPlay ? Math.max(920, steps * 160 + 180) : Math.max(1320, steps * 175 + 240),
      );
    } else {
      const turnStartSingles = st.turnStartCaptures.filter((c) => c.diceIndices.length === 1);
      const midUpdate = resolveMidTurnCaptureUpdate(
        nextPawns,
        pIdx,
        nextMoves,
        st.dice,
        requiredCaptures,
        capturesMade,
        candidatePawns,
        midTurnMissed,
        turnStartSingles,
      );
      const nextOb = midUpdate.nextOb;
      if (nextOb.requiredCaptures > 0 && outcome.capturedVictims.length === 0) {
        sfx.play('heartbeat', 0.85);
      }
      const extraCaps = [...nextOb.singleCaptures, ...nextOb.combinedCaptures];
      const mergedCaps = [...st.turnStartCaptures];
      for (const c of extraCaps) {
        if (!mergedCaps.some((m) => m.pawnIdx === c.pawnIdx)) mergedCaps.push(c);
      }

      requiredCaptures = midUpdate.requiredCaptures;
      candidatePawns = midUpdate.candidatePawns;
      midTurnMissed = midUpdate.midTurnMissedCandidates;

      set({
        pawns: nextPawns,
        playerStats: nextStats,
        movesAvailable: nextMoves,
        selectedDieIndex: 0,
        userSelectedDie: false,
        extraTurnEarned: extraEarned,
        extraTurnReason: extraReason,
        turnCapturedPawn: capturedFlag,
        turnStartCaptures: mergedCaps,
        turnRequiredCaptures: requiredCaptures,
        turnCapturesMade: capturesMade,
        turnCandidatePawns: candidatePawns,
        turnMidTurnMissedCandidates: midTurnMissed,
        turnCapturingPawns: capturingPawns,
        turnPendingSecondCapturePawns: midUpdate.pendingSecondCapturePawns,
        turnContestedStackNodes: contestedNodes,
        rivalry: postRivalry,
        grudges: nextGrudges,
        dethroneAlertedLeaders: nextAlertedLeaders,
        bannerText:
          hitLeaderBanner ||
          abandonedBanner ||
          (st.turnAutoPlay
            ? "⏱️ Time's up! Auto-playing..."
            : `${player.name}: Select next die or token`),
      });
      if (player.isAI) {
        scheduleAITurnIfNeeded(1320);
      } else if (get().turnAutoPlay) {
        scheduleAITurnIfNeeded(700);
      }
    }
  };

  return {
    screen: 'menu',
    activeModal: null,
    privacyReturnModal: null,
    reportTargetSeat: null,
    profileSeatIdx: null,
    wishSeatIdx: 0,
    toastText: null,
    prefs: initialPrefs,
    winStats: initialStats,
    players: initialPlayers,
    aiAdaptiveProfile: initialAiAdaptiveProfile,

    gameStarted: false,
    matchOver: false,
    isTournament: false,
    isOnline: false,
    currentPlayer: 0,
    dice: [1, 6],
    movesAvailable: [],
    selectedDieIndex: null,
    userSelectedDie: false,
    hasRolled: false,
    isRolling: false,
    extraTurnEarned: false,
    extraTurnReason: null,
    noMoveDouble6Streak: 0,
    lucky7UsedThisTurn: false,
    turnCapturedPawn: false,
    turnStartCaptures: [],
    turnRequiredCaptures: 0,
    turnCapturesMade: 0,
    turnCandidatePawns: [],
    turnMidTurnMissedCandidates: [],
    turnCapturingPawns: [],
    turnPendingSecondCapturePawns: [],
    turnContestedStackNodes: [],
    pawns: createInitialPawns(),
    playerStats: createInitialPlayerStats(),
    turnSecondsLeft: initialPrefs.turnTimerEnabled ? initialPrefs.turnTimerDuration : 0,
    turnAutoPlay: false,
    wishSetThisMatch: [false, false, false, false, false],
    wishRollsRemaining: [0, 0, 0, 0, 0],
    wishUsedThisMatch: [false, false, false, false, false],
    isPaused: false,
    adOverlayOpen: false,
    saveTokenUsedThisMatch: [0, 0, 0, 0, 0],
    pendingSaveToken: null,
    penaltySaveUsedThisMatch: [0, 0, 0, 0, 0],
    progression: initialProgression,
    rankings: [],
    winner: null,
    winAnimationCompleted: false,
    matchId: '',
    matchStartedAt: null,
    onlineMatchStartedAt: null,
    matchDurationSec: null,
    bannerText: '',
    speakingSeat: null,
    rivalry: null,
    grudges: createEmptyGrudges(),
    dethroneAlertedLeaders: [],
    rivalryBanner: null,
    localReactions: {},
    tokenCelebration: null,

    pendingCoachMove: null,
    pendingGulMove: null,
    aiTokenOverrides: {},

    roomCode: null,
    mySeat: null,
    hostSeatIndex: 0,
    amHost: false,
    fillBots: true,
    onlineTimerConfig: { enabled: true, duration: 90 },
    onlineSeats: {},
    chatMessages: [],
    pendingInviteCode: null,
    roomError: null,
    lastActionSeq: 0,
    serverClockOffsetMs: 0,
    turnExpiresAt: null,
    voiceCallJoined: false,
    voiceCallConnecting: false,
    voiceCallMuted: false,
    voiceCallParticipants: [],
    voiceSpeakingSeats: [],
    voiceSeatVolumes: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1 },
    voiceMicLevel: 0,
    voiceMicTestActive: false,
    voicePeerStatuses: {},
    secretWhispers: false,
    incomingWhispers: {},
    whisperBadges: {},
    pendingVoiceNotes: [],
    blockedWhisperSeats: [],
    roomSeatBlocks: { 0: [], 1: [], 2: [], 3: [], 4: [] },
    whisperRecordingSeat: null,
    whisperModalOpen: false,
    whisperPreselectSeats: [],
    sceneHandlers: {},

    setScreen: (screen) => set({ screen }),
    setActiveModal: (activeModal) => set({ activeModal }),
    openPrivacyModal: (returnModal) =>
      set((cur) => ({
        privacyReturnModal: returnModal !== undefined ? returnModal : cur.activeModal === 'privacy' ? cur.privacyReturnModal : cur.activeModal,
        activeModal: 'privacy',
      })),
    openReportModal: (seatIdx) => set({ reportTargetSeat: seatIdx, activeModal: 'report' }),
    setPendingInviteCode: (pendingInviteCode) => set({ pendingInviteCode }),
    setWinAnimationCompleted: (winAnimationCompleted) => set({ winAnimationCompleted }),
    openProfileModal: (seatIdx) => set({ profileSeatIdx: seatIdx, activeModal: 'profile' }),
    openWishModal: (seatIdx) => set({ wishSeatIdx: seatIdx, activeModal: 'wish' }),
    openWishChoiceModal: (seatIdx) => {
      const st = get();
      let targetSeat = typeof seatIdx === 'number' ? seatIdx : 0;
      if (typeof seatIdx !== 'number') {
        if (st.isOnline && st.mySeat !== null) {
          targetSeat = st.mySeat;
        } else if (!st.players[st.currentPlayer]?.isAI) {
          targetSeat = st.currentPlayer;
        } else {
          const firstHuman = st.players.findIndex((p) => !p.isAI);
          targetSeat = firstHuman >= 0 ? firstHuman : 0;
        }
      }
      set({ wishSeatIdx: targetSeat, activeModal: 'wishChoice' });
    },
    setMatchWish: (seatIdx, wish) => {
      const st = get();
      if (st.players[seatIdx]?.isAI) {
        get().showToast('AI bots do not use Lucky Wish.');
        return;
      }
      if (st.wishUsedThisMatch[seatIdx]) {
        get().showToast('No More Wish for this match!');
        return;
      }
      const w1 = Math.min(6, Math.max(1, Math.round(Number(wish[0]) || 6)));
      let w2 = Math.min(6, Math.max(1, Math.round(Number(wish[1]) || 5)));
      if (w1 === 6 && w2 === 6) w2 = 5;
      const sanitized: [number, number] = [w1, w2];

      if (st.isOnline) {
        set({ activeModal: null });
        void import('../network/multiplayerClient').then(({ multiplayerClient }) => {
          multiplayerClient.setMatchWish(sanitized, (res) => {
            if (res?.success) {
              get().showToast(`✨ Wish set (${w1} & ${w2}) — unlocks in ${res.wishRollsRemaining ?? 4} rolls!`);
            } else {
              get().showToast(res?.error || 'Could not update Lucky Wish.');
            }
          });
        });
        return;
      }

      const nextPlayers = st.players.map((p, i) =>
        i === seatIdx ? { ...p, wish: sanitized, wishSet: true } : p,
      );
      runSdk.savePlayers(nextPlayers);

      const nextSet = [...st.wishSetThisMatch];
      nextSet[seatIdx] = true;
      const nextCountdown = [...st.wishRollsRemaining];
      nextCountdown[seatIdx] = 4;

      set({
        players: nextPlayers,
        wishSetThisMatch: nextSet,
        wishRollsRemaining: nextCountdown,
        activeModal: null,
      });

      get().showToast(`✨ Wish set (${w1} & ${w2}) — unlocks in 4 rolls!`);
    },
    clearMatchWish: (seatIdx) => {
      const st = get();
      if (st.wishUsedThisMatch[seatIdx]) {
        get().showToast('No More Wish for this match!');
        return;
      }
      if (st.isOnline) {
        set({ activeModal: null });
        void import('../network/multiplayerClient').then(({ multiplayerClient }) => {
          multiplayerClient.clearMatchWish((res) => {
            if (res?.success) {
              get().showToast('✨ Lucky Wish cleared.');
            } else {
              get().showToast(res?.error || 'Could not clear Lucky Wish.');
            }
          });
        });
        return;
      }

      const nextPlayers = st.players.map((p, i) =>
        i === seatIdx ? { ...p, wishSet: false } : p,
      );
      runSdk.savePlayers(nextPlayers);

      const nextSet = [...st.wishSetThisMatch];
      nextSet[seatIdx] = false;
      const nextCountdown = [...st.wishRollsRemaining];
      nextCountdown[seatIdx] = 0;

      set({
        players: nextPlayers,
        wishSetThisMatch: nextSet,
        wishRollsRemaining: nextCountdown,
        activeModal: null,
      });

      get().showToast('✨ Lucky Wish cleared.');
    },
    openWhisperModal: (preselectSeats) => {
      const st = get();
      if (!st.isOnline || st.matchOver) return;
      const connectedHumanOpponents = [0, 1, 2, 3, 4].filter((seatIdx) => {
        if (seatIdx === st.mySeat) return false;
        const seat = st.onlineSeats[seatIdx];
        return !!seat && !seat.isAI && !!seat.connected;
      });
      let selected: number[] = [];
      if (Array.isArray(preselectSeats) && preselectSeats.length > 0) {
        selected = preselectSeats.filter((s) => connectedHumanOpponents.includes(s));
      } else if (connectedHumanOpponents.length > 0) {
        selected = [connectedHumanOpponents[0]];
      }
      set({
        whisperModalOpen: true,
        whisperPreselectSeats: selected,
        ...(st.activeModal === 'profile' ? { activeModal: null } : {}),
      });
    },
    closeWhisperModal: () => set({ whisperModalOpen: false, whisperPreselectSeats: [] }),
    setSecretWhispers: (secretWhispers) => set({ secretWhispers }),

    showToast: (text) => {
      if (toastTimer) clearTimeout(toastTimer);
      set({ toastText: text });
      toastTimer = setTimeout(() => set({ toastText: null }), 2200);
    },

    updatePrefs: (patch) => {
      const st = get();
      const filteredPatch: Partial<SavedPreferences> = { ...patch };
      if (
        filteredPatch.tokenStyle !== undefined &&
        !isItemUnlocked(st.progression, 'tokens', filteredPatch.tokenStyle)
      ) {
        delete filteredPatch.tokenStyle;
      }
      if (
        filteredPatch.backgroundId !== undefined &&
        !isItemUnlocked(st.progression, 'backgrounds', filteredPatch.backgroundId)
      ) {
        delete filteredPatch.backgroundId;
      }
      if (
        filteredPatch.boardThemeId !== undefined &&
        !isItemUnlocked(st.progression, 'boardLayouts', filteredPatch.boardThemeId)
      ) {
        delete filteredPatch.boardThemeId;
      }
      if (
        filteredPatch.tournamentBoardThemeId !== undefined &&
        !isItemUnlocked(st.progression, 'boardLayouts', filteredPatch.tournamentBoardThemeId)
      ) {
        delete filteredPatch.tournamentBoardThemeId;
      }
      if (
        filteredPatch.diceStyle !== undefined &&
        !isItemUnlocked(st.progression, 'diceLayouts', filteredPatch.diceStyle)
      ) {
        delete filteredPatch.diceStyle;
      }

      const next = { ...st.prefs, ...filteredPatch };
      if (
        filteredPatch.tokenStyle !== undefined &&
        (filteredPatch.tokenStyle === 'hero_mix' ||
          filteredPatch.tokenStyle === 'hero_mix_4' ||
          isMarvelHeroCharacter(filteredPatch.tokenStyle)) &&
        filteredPatch.musicId === undefined &&
        (st.prefs.musicId === 'none' || st.prefs.musicId === 'bgm_classic_ludo')
      ) {
        next.musicId = 'heroic-cinema';
      }

      runSdk.savePreferences(next);
      sfx.setVolumes(next.volume, next.musicVolume);
      if (filteredPatch.musicId !== undefined || next.musicId !== st.prefs.musicId) {
        if (next.musicId === 'none' || next.musicVolume <= 0.005) {
          sfx.stopMusic();
        } else {
          void sfx.playMusic(next.musicId);
        }
      } else if (filteredPatch.musicVolume !== undefined) {
        if (next.musicVolume <= 0.005) {
          sfx.stopMusic();
        } else if (next.musicId !== 'none') {
          void sfx.playMusic(next.musicId);
        }
      }
      if (filteredPatch.aiVoiceMuted !== undefined) {
        sfx.setAiVoiceMuted(next.aiVoiceMuted);
        if (next.aiVoiceMuted) set({ speakingSeat: null });
      }
      if (filteredPatch.language !== undefined) {
        void preloadDialogueLanguage(next.language);
      }
      if (filteredPatch.tokenStyle !== undefined && st.gameStarted && !st.isOnline) {
        const nextAi = pickRandomAiSeatTokenOverrides(
          st.players,
          next.tokenStyle,
          lastPassPlayAiTokenOverrides,
        );
        if (Object.keys(nextAi).length > 0) {
          lastPassPlayAiTokenOverrides = nextAi;
        }
        set({ prefs: next, aiTokenOverrides: nextAi });
        return;
      }
      set({ prefs: next });
    },

    updatePlayer: (idx, patch) => {
      const next = get().players.map((p, i) => {
        if (i !== idx) return p;
        const merged = { ...p, ...patch };
        if (merged.isAI) merged.wishSet = false;
        return merged;
      });
      runSdk.savePlayers(next);
      set({ players: next });
    },

    resetWinStats: () => {
      const fresh = getDefaultWinStats();
      runSdk.saveWinStats(fresh);
      set({ winStats: fresh });
      get().showToast('Statistics & balances reset.');
    },

    clearAppStorageSafeAction: (deleteAiFile) => {
      const res = deleteAiFile
        ? clearAllStorageIncludingAiProfile()
        : clearStorageKeepingAiProfile();
      clearMatchHistory();
      const freshPrefs = getDefaultPreferences();
      const freshStats = getDefaultWinStats();
      const freshPlayers = cloneDefaultPlayers();
      const freshProgression = createInitialProgression(freshPrefs);
      sfx.setVolumes(freshPrefs.volume, freshPrefs.musicVolume);
      sfx.stopMusic();
      sfx.setAiVoiceMuted(freshPrefs.aiVoiceMuted);
      set({
        prefs: freshPrefs,
        winStats: freshStats,
        players: freshPlayers,
        progression: freshProgression,
        aiAdaptiveProfile: res.profile,
      });
      get().showToast(res.message);
      return res;
    },

    setSceneHandlers: (sceneHandlers) => {
      if (!sceneHandlers.showSpeech && !sceneHandlers.spawnReaction) {
        clearRivalryUiTimers();
        set({ sceneHandlers, rivalryBanner: null, localReactions: {}, tokenCelebration: null });
        return;
      }
      set({ sceneHandlers });
    },
    selectDieIndex: (idx) => {
      if (get().turnAutoPlay) return;
      set({ selectedDieIndex: idx, userSelectedDie: idx !== null });
    },

    startLocalMatch: (tournament) => {
      if (tournament) {
        get().showToast('🏆 Tournament Mode is Coming soon!');
        return;
      }
      clearLocalTimers();
      const st = get();
      const nextStats: WinStats = {
        ...st.winStats,
        balances: { ...st.winStats.balances },
      };

      if (tournament) {
        for (const p of st.players) {
          const bal = nextStats.balances[p.name] ?? 5;
          if (bal < 1) {
            get().showToast(`${translate(st.prefs.language, 'insufficient_funds')} ${p.name}`);
            return;
          }
        }
        for (const p of st.players) {
          nextStats.balances[p.name] = (nextStats.balances[p.name] ?? 5) - 1;
        }
        runSdk.saveWinStats(nextStats);
        get().showToast('🏆 Casual Tournament Started: 1 pt virtual entry per player');
      }

      sfx.preloadCore();
      if (st.prefs.musicId && st.prefs.musicId !== 'none' && st.prefs.musicVolume > 0.005) {
        void sfx.playMusic(st.prefs.musicId);
      }

      const nextAiTokenOverrides = pickRandomAiSeatTokenOverrides(
        st.players,
        st.prefs.tokenStyle,
        lastPassPlayAiTokenOverrides,
      );
      if (Object.keys(nextAiTokenOverrides).length > 0) {
        lastPassPlayAiTokenOverrides = nextAiTokenOverrides;
      }

      set({
        screen: 'playing',
        activeModal: null,
        gameStarted: true,
        matchOver: false,
        isTournament: tournament,
        isOnline: false,
        winStats: nextStats,
        currentPlayer: 0,
        dice: [1, 6],
        movesAvailable: [],
        selectedDieIndex: null,
        userSelectedDie: false,
        hasRolled: false,
        isRolling: false,
        extraTurnEarned: false,
        extraTurnReason: null,
        noMoveDouble6Streak: 0,
        lucky7UsedThisTurn: false,
        turnCapturedPawn: false,
        turnStartCaptures: [],
        turnRequiredCaptures: 0,
        turnCapturesMade: 0,
        turnCandidatePawns: [],
        turnMidTurnMissedCandidates: [],
        turnCapturingPawns: [],
        turnPendingSecondCapturePawns: [],
        turnContestedStackNodes: [],
        pawns: createInitialPawns(),
        playerStats: createInitialPlayerStats(),
        wishSetThisMatch: st.players.map((p) => Boolean(!p.isAI && p.wishSet)),
        wishRollsRemaining: st.players.map((p) => (!p.isAI && p.wishSet ? 4 : 0)),
        wishUsedThisMatch: [false, false, false, false, false],
        isPaused: false,
        adOverlayOpen: false,
        saveTokenUsedThisMatch: [0, 0, 0, 0, 0],
        pendingSaveToken: null,
        penaltySaveUsedThisMatch: [0, 0, 0, 0, 0],
        progression: resetIncompleteMatchScopedMissions(st.progression),
        turnSecondsLeft: st.prefs.turnTimerEnabled ? st.prefs.turnTimerDuration : 0,
        turnAutoPlay: false,
        pendingCoachMove: null,
        pendingGulMove: null,
        aiTokenOverrides: nextAiTokenOverrides,
        winner: null,
        winAnimationCompleted: false,
        matchId: `g_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        matchStartedAt: Date.now(),
        onlineMatchStartedAt: null,
        matchDurationSec: null,
        rankings: [],
        rivalry: null,
        grudges: createEmptyGrudges(),
        dethroneAlertedLeaders: [],
        rivalryBanner: null,
        localReactions: {},
        tokenCelebration: null,
        bannerText: `${st.players[0].name}: ${translate(st.prefs.language, 'roll_hint')}`,
      });

      if (st.players[0].isAI) {
        scheduleAITurnIfNeeded();
      } else {
        const aiSeats = st.players
          .map((p, idx) => ({ p, idx }))
          .filter((x) => x.p.isAI);
        if (aiSeats.length > 0) {
          const greeter = aiSeats[Math.floor(Math.random() * aiSeats.length)];
          emitBanter(greeter.idx, 'banter', 1100);
        }
      }
    },

    exitMatchToMenu: () => {
      clearLocalTimers();
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }
      sfx.stopMusic();
      sfx.stopSpeech();
      sfx.setRoutineAiPaused(false);
      sfx.setLiveVoiceActive(false);
      set({
        screen: 'menu',
        activeModal: null,
        toastText: null,
        aiTokenOverrides: {},
        gameStarted: false,
        matchOver: false,
        winAnimationCompleted: false,
        matchStartedAt: null,
        matchDurationSec: null,
        isOnline: false,
        isPaused: false,
        pendingSaveToken: null,
        penaltySaveUsedThisMatch: [0, 0, 0, 0, 0],
        turnAutoPlay: false,
        pendingCoachMove: null,
        pendingGulMove: null,
        roomCode: null,
        mySeat: null,
        speakingSeat: null,
        rivalry: null,
        grudges: createEmptyGrudges(),
        dethroneAlertedLeaders: [],
        rivalryBanner: null,
        localReactions: {},
        tokenCelebration: null,
        voiceCallJoined: false,
        voiceCallConnecting: false,
        voiceCallMuted: false,
        voiceCallParticipants: [],
        voiceSpeakingSeats: [],
      });
    },

    pauseLocalMatch: () => {
      const st = get();
      if (st.isOnline || !st.gameStarted || st.matchOver || st.screen !== 'playing' || st.turnAutoPlay) {
        return;
      }
      suspendLocalTimers();
      sfx.setRoutineAiPaused(true);
      set({ isPaused: true, activeModal: 'paused' });
      if (isInterstitialAdsEnabled()) {
        void preloadInterstitialAd('timer_resume');
      }
    },

    resumeLocalMatch: () => {
      const st = get();
      if (st.isOnline) return;
      sfx.setRoutineAiPaused(false);
      set({
        isPaused: false,
        ...(st.activeModal === 'paused' ? { activeModal: null } : {}),
      });
      resumeSuspendedLocalExecution();
    },

    setAdOverlayOpen: (open) => {
      const st = get();
      if (st.adOverlayOpen === open) return;
      if (open) {
        if (!st.isOnline && st.gameStarted && !st.matchOver) {
          suspendLocalTimers();
        }
        sfx.setRoutineAiPaused(true);
        set({ adOverlayOpen: true });
      } else {
        sfx.setRoutineAiPaused(false);
        set({ adOverlayOpen: false });
        resumeSuspendedLocalExecution();
      }
    },

    rollLocalDice: (useWish = false, fromAutoPlay = false) => {
      const st = get();
      if (st.isOnline || !st.gameStarted || st.matchOver || st.hasRolled || st.isRolling) return;
      if (st.isPaused || st.adOverlayOpen || st.activeModal === 'saveToken') return;
      if (st.turnAutoPlay && !fromAutoPlay) return;
      const pIdx = st.currentPlayer;
      const player = st.players[pIdx];

      let rawDice: [number, number] = rollDicePair();
      const wishFlags = [...st.wishUsedThisMatch];
      const wishSetFlags = [...st.wishSetThisMatch];
      const wishCountdowns = [...st.wishRollsRemaining];

      const canUseWishNow =
        useWish &&
        wishSetFlags[pIdx] &&
        wishCountdowns[pIdx] === 0 &&
        !wishFlags[pIdx] &&
        !player.isAI &&
        !st.turnAutoPlay &&
        !fromAutoPlay;

      let nextAiAdaptiveProfile = st.aiAdaptiveProfile;
      if (canUseWishNow) {
        let w1 = Math.min(6, Math.max(1, Number(player.wish[0]) || 6));
        let w2 = Math.min(6, Math.max(1, Number(player.wish[1]) || 5));
        if (w1 === 6 && w2 === 6) w2 = 5;
        rawDice = [w1, w2];
        wishFlags[pIdx] = true;
        if (!st.isOnline) {
          const updatedWishAi = recordHumanWishHabit(rawDice, st.isOnline);
          if (updatedWishAi) nextAiAdaptiveProfile = updatedWishAi;
        }
      } else if (wishSetFlags[pIdx] && !wishFlags[pIdx] && wishCountdowns[pIdx] > 0) {
        wishCountdowns[pIdx] = Math.max(0, wishCountdowns[pIdx] - 1);
      }

      const lucky7 = applyLucky7IfEligible(st.pawns, pIdx, rawDice, false);
      const finalDice = lucky7.applied ? lucky7.dice : rawDice;
      const extraEarned = finalDice[0] === 6 && finalDice[1] === 6;
      const extraReason: ExtraTurnReason = lucky7.applied
        ? 'lucky7'
        : extraEarned
          ? 'double6'
          : null;

      const localMissionSeat = st.players.findIndex((p) => !p.isAI);
      let nextProgression = st.progression;
      let completedLuckyTasks: DailyMissionTask[] = [];
      if (pIdx === localMissionSeat && (lucky7.applied || rawDice[0] + rawDice[1] === 7)) {
        const luckyMissionRes = recordMissionProgress(st.progression, 'lucky7', 1);
        nextProgression = luckyMissionRes.nextState;
        completedLuckyTasks = luckyMissionRes.newlyCompleted;
      }

      set({
        isRolling: true,
        dice: finalDice,
        wishUsedThisMatch: wishFlags,
        wishRollsRemaining: wishCountdowns,
        lucky7UsedThisTurn: lucky7.applied,
        extraTurnEarned: extraEarned,
        extraTurnReason: extraReason,
        turnCapturedPawn: false,
        progression: nextProgression,
        aiAdaptiveProfile: nextAiAdaptiveProfile,
        bannerText: `${player.name} rolling...`,
      });

      const finalizeRoll = () => {
        if (pendingRollFinalize !== finalizeRoll) return;
        pendingRollFinalize = null;
        pendingRollRemainingMs = 0;
        rollStartedAt = 0;
        rollTimeout = null;
        const cur = get();
        if (!cur.gameStarted || cur.matchOver) return;
        const rollOutcome = evaluateTurnRollOutcome(
          cur.pawns,
          pIdx,
          finalDice,
          cur.noMoveDouble6Streak,
          lucky7.applied,
        );
        const ob = rollOutcome.obligation;
        const startCaps = [...ob.singleCaptures, ...ob.combinedCaptures];

        if (lucky7.applied) {
          sfx.play('lucky7');
          cur.showToast('✨ Lucky 7 Bonus! Converted into 6 + 6 + Extra Turn!');
          emitBanter(pIdx, 'lucky7');
          if (completedLuckyTasks.length > 0) {
            setTimeout(() => {
              notifyCompletedMissions(completedLuckyTasks);
            }, 2300);
          }
        } else if (completedLuckyTasks.length > 0) {
          notifyCompletedMissions(completedLuckyTasks);
        } else if (finalDice[0] === 6 && finalDice[1] === 6) {
          emitBanter(pIdx, 'lucky_roll');
        } else if (player.isAI) {
          emitBanter(pIdx, 'roll');
        }

        const hasMoves = rollOutcome.hasMoves;
        if (hasMoves && ob.requiredCaptures > 0) {
          sfx.play('heartbeat', 0.92);
        }
        set({
          isRolling: false,
          hasRolled: true,
          movesAvailable: rollOutcome.movesAvailable,
          selectedDieIndex: hasMoves ? 0 : null,
          userSelectedDie: false,
          extraTurnEarned: rollOutcome.extraTurnEarned,
          extraTurnReason: rollOutcome.extraTurnReason,
          noMoveDouble6Streak: rollOutcome.nextNoMoveDouble6Streak,
          turnStartCaptures: startCaps,
          turnRequiredCaptures: hasMoves ? ob.requiredCaptures : 0,
          turnCapturesMade: 0,
          turnCandidatePawns: hasMoves ? ob.candidatePawns : [],
          turnMidTurnMissedCandidates: [],
          turnCapturingPawns: [],
          turnPendingSecondCapturePawns: [],
          turnContestedStackNodes: [],
          bannerText: hasMoves
            ? cur.turnAutoPlay
              ? "⏱️ Time's up! Auto-playing..."
              : `${player.name}: ${translate(cur.prefs.language, 'pawn_select')}`
            : rollOutcome.cappedDouble6Loop
              ? `${player.name}: Double-6 limit (${MAX_NO_MOVE_DOUBLE6_REROLLS}x) — passing turn!`
              : `${player.name}: ${translate(cur.prefs.language, 'no_moves')}`,
        });

        if (!hasMoves) {
          schedulePassTurn(cur.turnAutoPlay ? 1150 : 1650);
        } else if (player.isAI) {
          scheduleAITurnIfNeeded(1320);
        } else if (cur.turnAutoPlay) {
          scheduleAITurnIfNeeded(660);
        }
      };

      if (rollTimeout) {
        clearTimeout(rollTimeout);
        rollTimeout = null;
      }
      pendingRollFinalize = finalizeRoll;
      pendingRollRemainingMs = 900;
      rollStartedAt = Date.now();
      rollTimeout = setTimeout(finalizeRoll, 900);
    },

    handleLocalPawnTap: (pIdx, pawnIdx) => {
      const st = get();
      if (st.isOnline || st.turnAutoPlay || pIdx !== st.currentPlayer || !st.hasRolled || st.isRolling || st.matchOver) return;
      if (st.players[pIdx].isAI) return;

      const pawn = st.pawns[pIdx][pawnIdx];
      if (!pawn) return;

      const chosen = resolvePawnTapMove(
        st.pawns,
        pIdx,
        pawnIdx,
        st.movesAvailable,
        st.dice,
        st.selectedDieIndex,
        st.userSelectedDie,
      );
      if (chosen) {
        executeLocalMoveStep(pawnIdx, chosen.steps, chosen.dieIdx, false);
      } else if (st.movesAvailable.length >= 2 && pawn.status === 'on-path') {
        const total = st.movesAvailable.reduce((a, b) => a + Number(b), 0);
        if (canMovePawn(st.pawns, pIdx, pawnIdx, total, st.dice, st.movesAvailable)) {
          get().showToast(`Double-click token to move total (${total})!`);
        }
      }
    },

    handleLocalCombinedMove: (pIdx, pawnIdx) => {
      const st = get();
      if (st.isOnline || st.turnAutoPlay || pIdx !== st.currentPlayer || !st.hasRolled || st.isRolling || st.matchOver) return;
      if (st.players[pIdx].isAI || st.movesAvailable.length < 2) return;
      const targetPawn = st.pawns[pIdx]?.[pawnIdx];
      if (!targetPawn || targetPawn.status !== 'on-path') return;
      const total = st.movesAvailable.reduce((a, b) => a + b, 0);
      if (!canMovePawn(st.pawns, pIdx, pawnIdx, total, st.dice, st.movesAvailable)) return;
      executeLocalMoveStep(pawnIdx, total, 'combined', false);
    },

    handleLocalBaseTap: (pIdx) => {
      const st = get();
      if (st.isOnline || st.turnAutoPlay || pIdx !== st.currentPlayer || !st.hasRolled || st.isRolling) return;
      if (!st.movesAvailable.includes(6)) return;
      const homeIdx = st.pawns[pIdx].findIndex((p) => p.status === 'home');
      if (homeIdx >= 0) {
        get().handleLocalPawnTap(pIdx, homeIdx);
      }
    },

    attemptOnlineMoveWithCoachCheck: (pawnIdx, steps, dieIdx) => {
      const st = get();
      if (!st.isOnline || st.turnAutoPlay || st.mySeat !== st.currentPlayer) return false;
      const warnDecision = evaluateCaptureWarningDecision(st, st.currentPlayer, pawnIdx, steps, dieIdx);
      if (warnDecision === 'coachSkip') {
        sfx.play('heartbeat', 0.85);
        set({
          pendingCoachMove: { pawnIdx, steps, dieIdx },
          activeModal: 'coachSkip',
        });
        return false;
      }
      if (warnDecision === 'penaltySave') {
        sfx.play('heartbeat', 0.85);
        if (isRewardedAdsEnabled()) {
          void preloadRewardedAd('penalty_save');
        }
        set({
          pendingCoachMove: { pawnIdx, steps, dieIdx },
          activeModal: 'penaltySave',
        });
        return false;
      }
      return true;
    },

    confirmCoachSkipMove: () => {
      const st = get();
      if (st.turnAutoPlay) return;
      const pending = st.pendingCoachMove;
      set({ pendingCoachMove: null, activeModal: null });
      if (!pending) return;
      if (!st.isOnline) {
        executeLocalMoveStep(pending.pawnIdx, pending.steps, pending.dieIdx, true);
      }
    },

    resolvePenaltySave: (choice) => {
      const st = get();
      const pending = st.pendingCoachMove;

      if (choice === 'save') {
        const seatIdx = st.isOnline && st.mySeat !== null ? st.mySeat : st.currentPlayer;
        const turnAlreadyLostOnline =
          st.isOnline && (st.turnAutoPlay || st.mySeat !== st.currentPlayer || !st.hasRolled || st.matchOver);

        if (turnAlreadyLostOnline) {
          set({
            pendingCoachMove: null,
            ...(st.activeModal === 'penaltySave' ? { activeModal: null } : {}),
          });
          return;
        }

        const nextSaves = [...st.penaltySaveUsedThisMatch];
        const nextUsed = Math.min(MAX_PENALTY_SAVES_PER_MATCH, (nextSaves[seatIdx] ?? 0) + 1);
        nextSaves[seatIdx] = nextUsed;
        set({
          penaltySaveUsedThisMatch: nextSaves,
          pendingCoachMove: null,
          activeModal: null,
        });
        if (!st.isOnline) {
          sfx.setRoutineAiPaused(false);
          resumeSuspendedLocalExecution();
        }
        const left = Math.max(0, MAX_PENALTY_SAVES_PER_MATCH - nextUsed);
        get().showToast(`🛡️ Penalty saved! (${left}/${MAX_PENALTY_SAVES_PER_MATCH} left) — Pick your capturing token!`);
        return;
      }

      set({ pendingCoachMove: null, activeModal: null });
      if (!st.isOnline) {
        sfx.setRoutineAiPaused(false);
        if (pending && !st.turnAutoPlay) {
          executeLocalMoveStep(pending.pawnIdx, pending.steps, pending.dieIdx, true);
        }
        resumeSuspendedLocalExecution();
      }
    },

    confirmGulChoice: (choice) => {
      const st = get();
      if (st.turnAutoPlay) return;
      const pending = st.pendingGulMove;
      set({ pendingGulMove: null, activeModal: null });
      if (!pending) return;

      if (choice === 'gul') {
        executeLocalMoveStep(pending.pawnIdx, pending.steps, pending.dieIdx, true);
      } else {
        const nextMoves = [...st.movesAvailable];
        if (pending.dieIdx === 'combined') nextMoves.length = 0;
        else if (typeof pending.dieIdx === 'number' && pending.dieIdx >= 0) nextMoves.splice(pending.dieIdx, 1);

        const canMoveRem = nextMoves.length > 0 && canAnyPawnMove(st.pawns, st.currentPlayer, nextMoves, st.dice);
        if (!canMoveRem) {
          const nextPawns = st.pawns.map((row) => row.map((p) => ({ ...p })));
          const nextStats = st.playerStats.map((s) => ({ ...s }));
          const penalized = checkCompulsoryCapturePenalties(
            nextPawns,
            nextStats,
            st.currentPlayer,
            st.turnRequiredCaptures,
            st.turnCapturesMade,
            st.turnCandidatePawns,
            st.turnMidTurnMissedCandidates,
            st.turnCapturingPawns,
            st.turnPendingSecondCapturePawns,
          );
          const abandonRes = resolveAbandonedStackCaptures(
            nextPawns,
            st.currentPlayer,
            st.turnContestedStackNodes,
            true,
            [],
            st.dice,
          );
          let banner = 'Passed Gul entry! Next turn...';
          if (penalized.length > 0) {
            const pName = st.players[st.currentPlayer]?.name || 'Player';
            banner =
              penalized.length > 1
                ? `⚠️ ${pName}: Missed capture! ${penalized.length} token(s) sent back to base.`
                : `⚠️ ${pName}: ${translate(st.prefs.language, 'missed_capture_desc')}`;
            sfx.play('whoosh', 0.8);
            emitBanter(st.currentPlayer, 'penalty');
          } else if (abandonRes.captured.length > 0) {
            const pName = stripSeatTag(st.players[st.currentPlayer]?.name || 'Player');
            banner = `⚠️ ${pName} left ${abandonRes.captured.length} token(s) exposed under an enemy stack — auto-captured!`;
            sfx.play('whoosh', 0.85);
          }
          set({
            pawns: nextPawns,
            playerStats: nextStats,
            movesAvailable: [],
            turnPendingSecondCapturePawns: [],
            turnContestedStackNodes: [],
            ...(penalized.length > 0 ? { extraTurnEarned: false, extraTurnReason: null } : {}),
            bannerText: banner,
          });
          schedulePassTurn(750);
        } else {
          set({
            movesAvailable: nextMoves,
            selectedDieIndex: 0,
            userSelectedDie: false,
            bannerText: 'Passed! Choose remaining die.',
          });
        }
      }
    },

    resolveSaveToken: (choice) => {
      const st = get();
      if (st.isOnline) return;
      const pending = st.pendingSaveToken;
      if (!pending) {
        if (st.activeModal === 'saveToken') set({ activeModal: null });
        return;
      }

      const protSet = new Set<number>(pending.protectedSeats);
      const nextSaveUsed = [...st.saveTokenUsedThisMatch];
      if (choice === 'save') {
        protSet.add(pending.victimSeat);
        const nextUsed = Math.min(MAX_SAVE_TOKEN_PER_MATCH, (nextSaveUsed[pending.victimSeat] ?? 0) + 1);
        nextSaveUsed[pending.victimSeat] = nextUsed;
        const left = Math.max(0, MAX_SAVE_TOKEN_PER_MATCH - nextUsed);
        set({ saveTokenUsedThisMatch: nextSaveUsed });
        get().showToast(`🛡️ ${pending.victimName} protected their token! (${left}/${MAX_SAVE_TOKEN_PER_MATCH} left)`);
      }

      // Check if another distinct human player on the same square is also eligible to Save Token
      const previewVictims = previewMoveCapturedVictims(
        st.pawns,
        pending.moverIdx,
        pending.pawnIdx,
        pending.steps,
        st.dice,
        st.movesAvailable,
      );
      const anotherVictim = previewVictims.find(
        (v) =>
          v.playerIdx !== pending.moverIdx &&
          v.playerIdx !== pending.victimSeat &&
          !protSet.has(v.playerIdx) &&
          st.players[v.playerIdx] &&
          !st.players[v.playerIdx].isAI &&
          (nextSaveUsed[v.playerIdx] ?? 0) < MAX_SAVE_TOKEN_PER_MATCH,
      );

      if (anotherVictim) {
        set({
          pendingSaveToken: {
            ...pending,
            victimSeat: anotherVictim.playerIdx,
            victimName: stripSeatTag(
              st.players[anotherVictim.playerIdx]?.name || `Player ${anotherVictim.playerIdx + 1}`,
            ),
            secondsLeft: 10,
            protectedSeats: Array.from(protSet),
          },
          activeModal: 'saveToken',
        });
        return;
      }

      set({ pendingSaveToken: null, activeModal: null });
      executeLocalMoveStep(
        pending.pawnIdx,
        pending.steps,
        pending.dieIdx,
        pending.bypassPrompts,
        protSet,
      );
      resumeSuspendedLocalExecution();
    },

    tickLocalTimer: () => {
      const st = get();
      if (!st.gameStarted || st.matchOver || st.screen !== 'playing') return;

      if (st.isOnline) {
        if (st.onlineTimerConfig.enabled && st.turnExpiresAt && !st.turnAutoPlay) {
          const syncedNow = Date.now() + st.serverClockOffsetMs;
          const remaining = Math.max(0, Math.ceil((st.turnExpiresAt - syncedNow) / 1000));
          if (remaining !== st.turnSecondsLeft) {
            set({ turnSecondsLeft: remaining });
          }
        } else if (st.turnAutoPlay && st.turnSecondsLeft !== 0) {
          set({ turnSecondsLeft: 0 });
        }
        return;
      }

      if (st.isPaused || st.adOverlayOpen) return;

      if (st.activeModal === 'saveToken' && st.pendingSaveToken) {
        if (st.pendingSaveToken.secondsLeft <= 1) {
          get().resolveSaveToken('accept');
        } else {
          set({
            pendingSaveToken: {
              ...st.pendingSaveToken,
              secondsLeft: st.pendingSaveToken.secondsLeft - 1,
            },
          });
        }
        return;
      }

      if (!st.prefs.turnTimerEnabled || st.prefs.turnTimerDuration <= 0) return;
      if (st.turnAutoPlay) return;
      // Pause countdown only for non-gameplay overlays; never let coachSkip or gulPass stall the clock
      if (st.activeModal && st.activeModal !== 'coachSkip' && st.activeModal !== 'gulPass') return;

      if (st.turnSecondsLeft <= 1) {
        // Case A: Timed out on 'gulPass' -> close modal and auto-choose PASS (never auto-Gul)
        if (st.pendingGulMove) {
          const pending = st.pendingGulMove;
          const nextMoves = [...st.movesAvailable];
          if (pending.dieIdx === 'combined') nextMoves.length = 0;
          else if (typeof pending.dieIdx === 'number' && pending.dieIdx >= 0) nextMoves.splice(pending.dieIdx, 1);

          const canMoveRem =
            nextMoves.length > 0 && canAnyPawnMove(st.pawns, st.currentPlayer, nextMoves, st.dice);
          if (!canMoveRem) {
            const nextPawns = st.pawns.map((row) => row.map((p) => ({ ...p })));
            const nextStats = st.playerStats.map((s) => ({ ...s }));
            const penalized = checkCompulsoryCapturePenalties(
              nextPawns,
              nextStats,
              st.currentPlayer,
              st.turnRequiredCaptures,
              st.turnCapturesMade,
              st.turnCandidatePawns,
              st.turnMidTurnMissedCandidates,
              st.turnCapturingPawns,
              st.turnPendingSecondCapturePawns,
            );
            const abandonRes = resolveAbandonedStackCaptures(
              nextPawns,
              st.currentPlayer,
              st.turnContestedStackNodes,
              true,
              [],
              st.dice,
            );
            let banner = "⏱️ Time's up! Auto-passed Gul entry.";
            if (penalized.length > 0) {
              const pName = st.players[st.currentPlayer]?.name || 'Player';
              banner =
                penalized.length > 1
                  ? `⚠️ ${pName}: Missed capture! ${penalized.length} token(s) sent back to base.`
                  : `⚠️ ${pName}: ${translate(st.prefs.language, 'missed_capture_desc')}`;
              sfx.play('whoosh', 0.8);
              emitBanter(st.currentPlayer, 'penalty');
            } else if (abandonRes.captured.length > 0) {
              const pName = stripSeatTag(st.players[st.currentPlayer]?.name || 'Player');
              banner = `⚠️ ${pName} left ${abandonRes.captured.length} token(s) exposed under an enemy stack — auto-captured!`;
              sfx.play('whoosh', 0.85);
            }
            set({
              turnAutoPlay: true,
              turnSecondsLeft: 0,
              activeModal: null,
              pendingGulMove: null,
              pendingCoachMove: null,
              pawns: nextPawns,
              playerStats: nextStats,
              movesAvailable: [],
              turnPendingSecondCapturePawns: [],
              turnContestedStackNodes: [],
              ...(penalized.length > 0 ? { extraTurnEarned: false, extraTurnReason: null } : {}),
              bannerText: banner,
            });
            get().showToast("⏱️ Time's up! Auto-passed Gul.");
            passTimeout = setTimeout(advanceLocalTurn, 750);
          } else {
            set({
              turnAutoPlay: true,
              turnSecondsLeft: 0,
              activeModal: null,
              pendingGulMove: null,
              pendingCoachMove: null,
              movesAvailable: nextMoves,
              selectedDieIndex: 0,
              userSelectedDie: false,
              bannerText: "⏱️ Time's up! Auto-passed Gul — playing remaining die...",
            });
            get().showToast("⏱️ Time's up! Auto-passed Gul.");
            scheduleAITurnIfNeeded(220);
          }
          return;
        }

        // Case B: Timed out before rolling -> auto-roll and auto-play all usable dice via AI
        if (!st.hasRolled && !st.isRolling) {
          set({
            turnAutoPlay: true,
            turnSecondsLeft: 0,
            activeModal: null,
            pendingCoachMove: null,
            pendingGulMove: null,
            bannerText: "⏱️ Time's up! Auto-playing...",
          });
          get().showToast("⏱️ Time's up! Auto-playing...");
          get().rollLocalDice(false, true);
          return;
        }

        // Case B2: Dice already mid-roll when timer hits 0 -> arm turnAutoPlay so roll settle runs AI moves
        if (!st.hasRolled && st.isRolling) {
          set({
            turnAutoPlay: true,
            turnSecondsLeft: 0,
            activeModal: null,
            pendingCoachMove: null,
            pendingGulMove: null,
            bannerText: "⏱️ Time's up! Auto-playing...",
          });
          get().showToast("⏱️ Time's up! Auto-playing...");
          return;
        }

        // Case C: Timed out after rolling with remaining dice -> dismiss prompts and auto-play via AI
        if (st.hasRolled && st.movesAvailable.length > 0) {
          set({
            turnAutoPlay: true,
            turnSecondsLeft: 0,
            activeModal: null,
            pendingCoachMove: null,
            pendingGulMove: null,
            bannerText: "⏱️ Time's up! Auto-playing...",
          });
          get().showToast("⏱️ Time's up! Auto-playing...");
          scheduleAITurnIfNeeded(220);
          return;
        }

        // Fallback if already rolled with 0 usable moves and no pass pending
        set({
          turnAutoPlay: true,
          turnSecondsLeft: 0,
          activeModal: null,
          pendingCoachMove: null,
          pendingGulMove: null,
        });
        if (!passTimeout) {
          advanceLocalTurn();
        }
      } else {
        set({ turnSecondsLeft: st.turnSecondsLeft - 1 });
      }
    },

    triggerReaction: (seatIdx, emoji) => {
      recordReactionInternal(seatIdx, emoji);
      sfx.play('notification', 0.4);
    },

    recordLocalReaction: (seatIdx, emoji) => {
      recordReactionInternal(seatIdx, emoji);
    },

    clearRivalryBanner: () => {
      if (rivalryBannerTimer) {
        clearTimeout(rivalryBannerTimer);
        rivalryBannerTimer = null;
      }
      set({ rivalryBanner: null });
    },

    speakPlayerText: (seatIdx, text) => {
      const st = get();
      const player = st.players[seatIdx];
      if (st.prefs.volume <= 0.01) {
        st.sceneHandlers.showSpeech?.(seatIdx, text);
        return;
      }
      sfx.speakTTS(text, st.prefs.language, {
        isAi: false,
        gender: player?.gender,
        seatIdx,
        priority: 'high',
        onStart: () => {
          get().sceneHandlers.showSpeech?.(seatIdx, text);
          set({ speakingSeat: seatIdx });
        },
        onEnd: () => {
          if (get().speakingSeat === seatIdx) set({ speakingSeat: null });
        },
      });
    },

    toggleAiVoiceMute: () => {
      const st = get();
      const nextMuted = !st.prefs.aiVoiceMuted;
      get().updatePrefs({ aiVoiceMuted: nextMuted });
      get().showToast(nextMuted ? '🔇 AI voices muted' : '🗣️ AI voices unmuted');
    },

    toggleSeatMute: (seatIdx) => {
      const st = get();
      const prev = st.prefs.mutedSeats || [];
      const exists = prev.includes(seatIdx);
      const nextList = exists ? prev.filter((id) => id !== seatIdx) : [...prev, seatIdx];
      get().updatePrefs({ mutedSeats: nextList });
      if (!exists) {
        sfx.removeQueuedSeat(seatIdx);
        if (st.speakingSeat === seatIdx) {
          sfx.skipCurrentSpeech();
          if (get().speakingSeat === seatIdx) {
            set({ speakingSeat: null });
          }
        }
        const nextIncoming = { ...get().incomingWhispers };
        delete nextIncoming[seatIdx];
        const nextBadges = { ...get().whisperBadges };
        delete nextBadges[seatIdx];
        const existingTimer = whisperBadgeTimers.get(seatIdx);
        if (existingTimer) {
          clearTimeout(existingTimer);
          whisperBadgeTimers.delete(seatIdx);
        }
        set((cur) => ({
          incomingWhispers: nextIncoming,
          whisperBadges: nextBadges,
          pendingVoiceNotes: cur.pendingVoiceNotes.filter((v) => v.seatIndex !== seatIdx),
          voiceSeatVolumes: { ...cur.voiceSeatVolumes, [seatIdx]: 0 },
        }));
      } else if ((get().voiceSeatVolumes[seatIdx] ?? 1) === 0) {
        set((cur) => ({
          voiceSeatVolumes: { ...cur.voiceSeatVolumes, [seatIdx]: 1 },
        }));
      }
      const name = stripSeatTag(st.players[seatIdx]?.name || `Player ${seatIdx + 1}`);
      get().showToast(exists ? `🔊 Unmuted ${name}` : `🔇 Muted ${name}`);
    },

    triggerAiLine: (seatIdx, event = 'banter') => {
      emitBanter(seatIdx, event, 0, true);
    },

    triggerTokenCelebration: (seatIdx, kind = 'center_home') => {
      const st = get();
      if (!st.gameStarted || st.matchOver || st.isPaused) return;
      if (seatIdx < 0 || seatIdx >= st.players.length) return;
      const player = st.players[seatIdx];
      if (!player) return;
      const charId = resolveCharacterId(st.prefs.tokenStyle, seatIdx, st.aiTokenOverrides);
      const gender = resolveCharacterGender(st.prefs.tokenGenderMode, player.gender);
      const hexStr = getPlayerColor(seatIdx, st.isTournament).replace('#', '');
      const colorHex = Number.parseInt(hexStr, 16) || 0xf1c40f;
      const meta = charId ? getCharacterMeta(charId) : null;
      const celId = ++tokenCelebrationSeq;
      const durationMs = 1750;
      if (tokenCelebrationTimer) {
        clearTimeout(tokenCelebrationTimer);
        tokenCelebrationTimer = null;
      }
      set({
        tokenCelebration: {
          id: celId,
          seatIdx,
          charId,
          gender,
          colorHex,
          playerName: stripSeatTag(player.name),
          tokenTitle: meta ? meta.label : 'Classic Token',
          tokenEmoji: meta ? meta.emoji : '♟️',
          kind,
          until: Date.now() + durationMs,
        },
      });
      tokenCelebrationTimer = setTimeout(() => {
        tokenCelebrationTimer = null;
        set((cur) => (cur.tokenCelebration?.id === celId ? { tokenCelebration: null } : cur));
      }, durationMs);
    },

    clearTokenCelebration: () => {
      if (tokenCelebrationTimer) {
        clearTimeout(tokenCelebrationTimer);
        tokenCelebrationTimer = null;
      }
      set({ tokenCelebration: null });
    },

    // Authoritative server sync handlers
      setRoomJoined: ({ roomCode, seatIndex, amHost, roomState }) => {
      const st = get();
      sfx.preloadCore();
      const isSameRoomReconnect = st.isOnline && st.roomCode === roomCode;
      const clockOffset =
        typeof roomState.serverTime === 'number' ? roomState.serverTime - Date.now() : 0;
      const hostIdx =
        typeof roomState.hostSeatIndex === 'number' ? roomState.hostSeatIndex : 0;
      const nextPlayers = st.players.map((p, idx) => {
        const seat = roomState.seats?.[idx];
        return seat
          ? {
              ...p,
              name: seat.name,
              color: seat.color,
              isAI: seat.isAI,
              personality: seat.personality,
              gender: seat.gender,
              wish: seat.wish,
              icon: seat.icon,
            }
          : p;
      });
      set({
        isOnline: true,
        aiTokenOverrides: {},
        roomCode,
        mySeat: seatIndex,
        hostSeatIndex: hostIdx,
        amHost: typeof roomState.hostSeatIndex === 'number' ? seatIndex === hostIdx : amHost,
        fillBots: roomState.fillBots,
        secretWhispers: !!roomState.secretWhispers,
        onlineTimerConfig: roomState.timerConfig,
        onlineSeats: roomState.seats,
        roomSeatBlocks: roomState.seatBlocks || { 0: [], 1: [], 2: [], 3: [], 4: [] },
        players: nextPlayers,
        pendingInviteCode: null,
        roomError: null,
        lastActionSeq: roomState.actionSeq ?? 0,
        serverClockOffsetMs: clockOffset,
        ...(Array.isArray(roomState.voiceParticipants)
          ? { voiceCallParticipants: roomState.voiceParticipants }
          : {}),
        activeModal: roomState.started ? null : 'lobby',
        screen: roomState.started ? 'playing' : st.screen,
        ...(!isSameRoomReconnect
          ? {
              saveTokenUsedThisMatch: [0, 0, 0, 0, 0],
              pendingSaveToken: null,
              penaltySaveUsedThisMatch: [0, 0, 0, 0, 0],
              grudges: createEmptyGrudges(),
              dethroneAlertedLeaders: [],
              rivalryBanner: null,
              localReactions: {},
              tokenCelebration: null,
            }
          : {}),
        ...(roomState.started ? {} : { progression: resetIncompleteMatchScopedMissions(st.progression) }),
        winAnimationCompleted: isSameRoomReconnect ? st.winAnimationCompleted : false,
        matchId: `online_${roomCode}`,
        matchStartedAt: isSameRoomReconnect && st.matchStartedAt
          ? st.matchStartedAt
          : roomState.started
            ? Date.now()
            : null,
        onlineMatchStartedAt:
          typeof (roomState as { startedAt?: number | null }).startedAt === 'number'
            ? (roomState as { startedAt?: number | null }).startedAt ?? null
            : isSameRoomReconnect && st.onlineMatchStartedAt
              ? st.onlineMatchStartedAt
              : roomState.started
                ? Date.now()
                : null,
        matchDurationSec: isSameRoomReconnect ? st.matchDurationSec : null,
        rivalry: isSameRoomReconnect ? st.rivalry : null,
      });
      if (roomState.started && roomState.match) {
        get().applyServerRoomUpdate({ code: roomCode, ...roomState, forceSync: true });
      }
    },

    applyServerRoomUpdate: (roomState) => {
      const st = get();
      if (
        !roomState.forceSync &&
        typeof roomState.actionSeq === 'number' &&
        st.lastActionSeq > 0 &&
        roomState.code === st.roomCode &&
        roomState.actionSeq <= st.lastActionSeq
      ) {
        // Drop duplicate (room_updated + state_sync share actionSeq) or out-of-order server update
        return;
      }

      const clockOffset =
        typeof roomState.serverTime === 'number'
          ? roomState.serverTime - Date.now()
          : st.serverClockOffsetMs;
      const hostIdx =
        typeof roomState.hostSeatIndex === 'number' ? roomState.hostSeatIndex : st.hostSeatIndex;

      const nextPlayers = st.players.map((p, idx) => {
        const seat = roomState.seats?.[idx];
        return seat
          ? {
              ...p,
              name: seat.name,
              color: seat.color,
              isAI: seat.isAI,
              personality: seat.personality,
              gender: seat.gender,
              wish: seat.wish,
              icon: seat.icon,
            }
          : p;
      });

      const patch: Partial<GameStoreState> = {
        isOnline: true,
        aiTokenOverrides: {},
        roomCode: roomState.code,
        hostSeatIndex: hostIdx,
        amHost: st.mySeat !== null ? st.mySeat === hostIdx : st.amHost,
        fillBots: roomState.fillBots,
        ...(typeof roomState.secretWhispers === 'boolean'
          ? { secretWhispers: roomState.secretWhispers }
          : {}),
        onlineTimerConfig: roomState.timerConfig,
        onlineSeats: roomState.seats,
        ...(roomState.seatBlocks ? { roomSeatBlocks: roomState.seatBlocks } : {}),
        players: nextPlayers,
        lastActionSeq: roomState.actionSeq ?? st.lastActionSeq,
        serverClockOffsetMs: clockOffset,
        ...(Array.isArray(roomState.voiceParticipants)
          ? { voiceCallParticipants: roomState.voiceParticipants }
          : {}),
        wishSetThisMatch: Array.from({ length: 5 }, (_, i) => !!roomState.seats?.[i]?.wishSet),
        wishRollsRemaining: Array.from(
          { length: 5 },
          (_, i) => Number(roomState.seats?.[i]?.wishRollsRemaining) || 0,
        ),
        wishUsedThisMatch: Array.from({ length: 5 }, (_, i) => !!roomState.seats?.[i]?.wishUsed),
      };

      const nextRoomSeatBlocks = roomState.seatBlocks || st.roomSeatBlocks;
      const blockHelperState = {
        mySeat: st.mySeat,
        blockedWhisperSeats: st.blockedWhisperSeats,
        roomSeatBlocks: nextRoomSeatBlocks,
      };
      if (st.chatMessages.some((m) => isSeatBlockedWithMe(blockHelperState, m.seatIndex))) {
        patch.chatMessages = st.chatMessages.filter(
          (m) => !isSeatBlockedWithMe(blockHelperState, m.seatIndex),
        );
      }
      if (st.pendingVoiceNotes.some((v) => isSeatBlockedWithMe(blockHelperState, v.seatIndex))) {
        patch.pendingVoiceNotes = st.pendingVoiceNotes.filter(
          (v) => !isSeatBlockedWithMe(blockHelperState, v.seatIndex),
        );
      }
      const blockedIncomingKeys = Object.keys(st.incomingWhispers).filter((k) =>
        isSeatBlockedWithMe(blockHelperState, Number(k)),
      );
      if (blockedIncomingKeys.length > 0) {
        const nextInc = { ...st.incomingWhispers };
        for (const k of blockedIncomingKeys) {
          revokeAudioUrl(nextInc[Number(k)]?.clip);
          delete nextInc[Number(k)];
        }
        patch.incomingWhispers = nextInc;
      }

      if (roomState.started && roomState.match) {
        const m = roomState.match as Record<string, unknown>;
        const nextMoves = Array.isArray(m.movesAvailable) ? (m.movesAvailable as number[]) : [];
        const hasRolledNow = !!m.hasRolled;
        const serverAutoPlay = !!m.turnAutoPlay;
        const serverPendingGul = (m.pendingGul as { seatIdx?: number } | null) || null;
        const nextCurrent = Number(m.currentPlayer) || 0;
        const expiresAt = typeof m.turnExpiresAt === 'number' ? m.turnExpiresAt : null;
        const syncedSeconds = serverAutoPlay
          ? 0
          : expiresAt
            ? Math.max(0, Math.ceil((expiresAt - (Date.now() + clockOffset)) / 1000))
            : Number(m.turnSecondsLeft) || 0;

        patch.screen = 'playing';
        patch.gameStarted = true;
        patch.matchOver = !!roomState.matchEnded;
        patch.currentPlayer = nextCurrent;
        patch.dice = (m.dice as [number, number]) || [1, 6];
        patch.movesAvailable = nextMoves;
        patch.hasRolled = hasRolledNow;
        patch.turnAutoPlay = serverAutoPlay;
        if (!hasRolledNow) {
          patch.isRolling = false;
        }
        if (nextMoves.length === 0) {
          patch.selectedDieIndex = null;
          patch.userSelectedDie = false;
        } else if (
          st.selectedDieIndex === null ||
          st.selectedDieIndex >= nextMoves.length ||
          nextMoves.length !== st.movesAvailable.length ||
          m.currentPlayer !== st.currentPlayer
        ) {
          patch.selectedDieIndex = 0;
          patch.userSelectedDie = false;
        }
        patch.pawns = (m.pawns as PawnState[][]) || st.pawns;
        patch.playerStats = (m.playerStats as PlayerStats[]) || st.playerStats;
        patch.turnStartCaptures = Array.isArray(m.turnStartCaptures)
          ? (m.turnStartCaptures as CaptureCandidate[])
          : [];
        patch.turnRequiredCaptures =
          m.turnRequiredCaptures === 2 ? 2 : m.turnRequiredCaptures === 1 ? 1 : 0;
        patch.turnCapturesMade = Number(m.turnCapturesMade) || 0;
        patch.turnCandidatePawns = Array.isArray(m.turnCandidatePawns)
          ? (m.turnCandidatePawns as number[])
          : [];
        patch.turnMidTurnMissedCandidates = Array.isArray(m.turnMidTurnMissedCandidates)
          ? (m.turnMidTurnMissedCandidates as number[])
          : [];
        patch.turnCapturingPawns = Array.isArray(m.turnCapturingPawns)
          ? (m.turnCapturingPawns as number[])
          : [];
        patch.turnPendingSecondCapturePawns = Array.isArray(m.turnPendingSecondCapturePawns)
          ? (m.turnPendingSecondCapturePawns as number[])
          : [];
        patch.turnExpiresAt = expiresAt;
        patch.turnSecondsLeft = syncedSeconds;
        patch.winner = typeof m.winner === 'number' ? m.winner : null;
        patch.rankings = Array.isArray(m.rankings) ? (m.rankings as RankingEntry[]) : [];
        patch.bannerText = typeof m.lastEventText === 'string' ? m.lastEventText : st.bannerText;
        if (st.activeModal === 'lobby') patch.activeModal = null;

        // Auto-close coachSkip/penaltySave/gulPass prompts if server switched to timeout auto-play, changed turn, or cleared pendingGul
        if (
          (st.activeModal === 'coachSkip' ||
            st.activeModal === 'penaltySave' ||
            st.activeModal === 'gulPass') &&
          (serverAutoPlay ||
            nextCurrent !== st.currentPlayer ||
            (st.activeModal === 'gulPass' && (!serverPendingGul || serverPendingGul.seatIdx !== st.mySeat)))
        ) {
          patch.activeModal = null;
          patch.pendingCoachMove = null;
          patch.pendingGulMove = null;
        }
      }

      const prevAutoPlay = st.turnAutoPlay;
      const prevHasRolled = st.hasRolled;
      const prevMovesLen = st.movesAvailable.length;
      const wasStarted = st.gameStarted;
      const isFreshOnlineMatch =
        (!wasStarted && roomState.started) ||
        (st.matchOver && !roomState.matchEnded && roomState.started);
      if (patch.pawns) {
        patch.rivalry = evaluateRivalryState(patch.pawns, -1);
      }
      if (typeof roomState.startedAt === 'number' && roomState.startedAt > 0) {
        patch.onlineMatchStartedAt = roomState.startedAt;
      }
      if (isFreshOnlineMatch) {
        clearRivalryUiTimers();
        patch.saveTokenUsedThisMatch = [0, 0, 0, 0, 0];
        patch.pendingSaveToken = null;
        patch.penaltySaveUsedThisMatch = [0, 0, 0, 0, 0];
        patch.progression = resetIncompleteMatchScopedMissions(st.progression);
        patch.winAnimationCompleted = false;
        patch.matchStartedAt = Date.now();
        if (typeof roomState.startedAt !== 'number' || roomState.startedAt <= 0) {
          patch.onlineMatchStartedAt = patch.matchStartedAt;
        }
        patch.matchDurationSec = null;
        patch.rivalry = patch.pawns ? evaluateRivalryState(patch.pawns, -1) : null;
        patch.grudges = createEmptyGrudges();
        patch.dethroneAlertedLeaders = [];
        patch.rivalryBanner = null;
        patch.localReactions = {};
      }
      const prevPawns = st.pawns;
      const prevPlayerStats = st.playerStats;

      set(patch);

      if (roomState.matchEnded && roomState.started && roomState.match) {
        const m = roomState.match as Record<string, unknown>;
        const resyncWinner = typeof m.winner === 'number' ? m.winner : 0;
        const resyncStats = (m.playerStats as PlayerStats[]) || nextPlayers.map(() => ({
          captures_made: 0,
          times_captured: 0,
          penalties: 0,
        }));
        const resyncPawns = (m.pawns as PawnState[][]) || st.pawns;
        const resyncRankings =
          Array.isArray(m.rankings) && m.rankings.length > 0
            ? (m.rankings as RankingEntry[])
            : getPlayerRankings(resyncPawns, nextPlayers, resyncStats, resyncWinner);
        const effectiveStartedAt =
          (typeof roomState.startedAt === 'number' && roomState.startedAt > 0
            ? roomState.startedAt
            : null) ??
          patch.onlineMatchStartedAt ??
          st.onlineMatchStartedAt ??
          st.matchStartedAt ??
          0;
        const resyncDurationSec =
          effectiveStartedAt > 0
            ? Math.max(1, Math.round((Date.now() - effectiveStartedAt) / 1000))
            : null;
        const onlineMatchKey = `online:${roomState.code}:${effectiveStartedAt}`;
        recordCompletedMatch({
          matchKey: onlineMatchKey,
          isOnline: true,
          mode: 'Online',
          winnerIdx: resyncWinner,
          mySeat: st.mySeat ?? 0,
          durationSec: resyncDurationSec,
          players: nextPlayers,
          activeSeats: [true, true, true, true, true],
          rankings: resyncRankings,
          playerStats: resyncStats,
        });
        if (typeof st.mySeat === 'number' && st.mySeat >= 0 && st.mySeat < 5) {
          const curProg = get().progression;
          const myRank = resyncRankings.find((r) => r.seat === st.mySeat)?.rank;
          const missionRes = recordMatchEndMissions(curProg, onlineMatchKey, {
            won: resyncWinner === st.mySeat,
            is5Way: true,
            rank: myRank,
            matchCaptures: resyncStats[st.mySeat]?.captures_made ?? 0,
          });
          if (missionRes.nextState !== curProg) {
            set({ progression: missionRes.nextState });
          }
          if (missionRes.newlyCompleted.length > 0) {
            notifyCompletedMissions(missionRes.newlyCompleted);
          }
        }
      }

      if (roomState.started && roomState.match && patch.hasRolled === false) {
        sfx.stopHeartbeat();
      }
      if (!wasStarted && roomState.started && st.prefs.musicId && st.prefs.musicId !== 'none' && st.prefs.musicVolume > 0.005) {
        void sfx.playMusic(st.prefs.musicId);
      }

      if (wasStarted && !isFreshOnlineMatch && roomState.started && roomState.match && patch.pawns) {
        const nextPawns = patch.pawns;
        const nextStats = patch.playerStats || prevPlayerStats;
        let capturedNow = false;
        let penaltyOrSacrifice = false;
        let movedForward = false;
        let movedSeat = -1;
        let reachedCenterHome = false;
        let enteredHomeStretch = false;

        if (typeof st.mySeat === 'number' && st.mySeat >= 0 && st.mySeat < 5) {
          const myIdx = st.mySeat;
          const capDelta = Math.max(
            0,
            (nextStats[myIdx]?.captures_made || 0) - (prevPlayerStats[myIdx]?.captures_made || 0),
          );
          if (capDelta > 0) {
            const capDedup =
              typeof roomState.actionSeq === 'number' && roomState.actionSeq > 0
                ? `cap:${roomState.code}:${roomState.actionSeq}`
                : undefined;
            const curProg = get().progression;
            const capRes = recordMissionProgress(curProg, 'capture', capDelta, capDedup);
            const cap5Res = syncMatchScopedMissionProgress(
              capRes.nextState,
              'capture3_5way',
              nextStats[myIdx]?.captures_made || 0,
            );
            if (cap5Res.nextState !== curProg) {
              set({ progression: cap5Res.nextState });
            }
            const doneTasks = [...capRes.newlyCompleted, ...cap5Res.newlyCompleted];
            if (doneTasks.length > 0) {
              notifyCompletedMissions(doneTasks);
            }
          }

          let myHomeDelta = 0;
          for (let j = 0; j < 4; j++) {
            const oldP = prevPawns[myIdx]?.[j];
            const newP = nextPawns[myIdx]?.[j];
            if (!oldP || !newP) continue;
            const wasFinished = oldP.status === 'finished' || oldP.pos >= CENTER_HOME_POS;
            const isNowFinished = newP.status === 'finished' || newP.pos >= CENTER_HOME_POS;
            if (!wasFinished && isNowFinished) {
              myHomeDelta += 1;
            }
          }
          if (myHomeDelta > 0) {
            const homeDedup =
              typeof roomState.actionSeq === 'number' && roomState.actionSeq > 0
                ? `home:${roomState.code}:${roomState.actionSeq}`
                : undefined;
            const curProg = get().progression;
            const homeRes = recordMissionProgress(curProg, 'center_home', myHomeDelta, homeDedup);
            if (homeRes.nextState !== curProg) {
              set({ progression: homeRes.nextState });
            }
            if (homeRes.newlyCompleted.length > 0) {
              notifyCompletedMissions(homeRes.newlyCompleted);
            }
          }
        }

        for (let i = 0; i < 5; i++) {
          if ((nextStats[i]?.captures_made || 0) > (prevPlayerStats[i]?.captures_made || 0)) {
            capturedNow = true;
            movedSeat = i;
          }
          if ((nextStats[i]?.penalties || 0) > (prevPlayerStats[i]?.penalties || 0)) {
            penaltyOrSacrifice = true;
          }
          for (let j = 0; j < 4; j++) {
            const oldP = prevPawns[i]?.[j];
            const newP = nextPawns[i]?.[j];
            if (!oldP || !newP) continue;
            if (
              newP.pos > oldP.pos ||
              (oldP.status === 'home' && newP.status !== 'home')
            ) {
              movedForward = true;
              if (movedSeat === -1) movedSeat = i;
              if (oldP.pos < CENTER_HOME_POS && newP.pos === CENTER_HOME_POS) reachedCenterHome = true;
              else if (oldP.pos < COLORED_PATH_START_POS && newP.pos >= COLORED_PATH_START_POS) enteredHomeStretch = true;
            }
          }
        }
        const evText = typeof patch.bannerText === 'string' ? patch.bannerText : '';
        if (!penaltyOrSacrifice && evText.toLowerCase().includes('sacrifice')) {
          penaltyOrSacrifice = true;
        }

        const actorSeat = movedSeat !== -1 ? movedSeat : st.currentPlayer;
        const actorCharId = resolveCharacterId(st.prefs.tokenStyle, actorSeat, st.aiTokenOverrides);
        const actorGender = resolveCharacterGender(
          st.prefs.tokenGenderMode,
          (patch.players || st.players)[actorSeat]?.gender,
        );

        if (capturedNow) {
          if (actorCharId) sfx.playCharacterCapture(actorCharId, actorGender);
          else sfx.play('capture');
        } else if (actorCharId && reachedCenterHome) {
          sfx.playCharacterAction(actorCharId, actorGender, 'center_home');
        } else if (actorCharId && enteredHomeStretch) {
          sfx.playCharacterAction(actorCharId, actorGender, 'home_stretch');
        } else if (movedForward && !actorCharId) {
          sfx.play('move', 0.85);
        }
        if (penaltyOrSacrifice && !capturedNow) {
          sfx.play('whoosh', 0.85);
        }

        const nextMovesArr = patch.movesAvailable || [];
        const nextCurrentIdx = patch.currentPlayer ?? st.currentPlayer;
        const nextDicePair = patch.dice || st.dice;
        if (
          patch.hasRolled &&
          nextMovesArr.length > 0 &&
          !capturedNow &&
          !patch.turnAutoPlay &&
          (!prevHasRolled || prevMovesLen === 0 || movedForward)
        ) {
          const obNow = evaluateCaptureObligation(nextPawns, nextCurrentIdx, nextMovesArr, nextDicePair);
          if (obNow.requiredCaptures > 0) {
            sfx.play('heartbeat', 0.92);
          }
        }
      }

      if (patch.turnAutoPlay && !prevAutoPlay) {
        get().showToast("⏱️ Time's up! Auto-playing...");
      }
    },

    applyServerDiceRoll: ({ dice, player, isLucky7, isAutoPlay, actionSeq }) => {
      if (isLucky7) {
        sfx.play('lucky7');
        get().showToast('✨ Lucky 7 Bonus! Converted to 6 + 6 + Extra Turn!');
      }
      if (rollTimeout) clearTimeout(rollTimeout);
      const st = get();
      let nextProgression = st.progression;
      let luckyCompletedTasks: DailyMissionTask[] = [];
      if (
        typeof st.mySeat === 'number' &&
        st.mySeat === player &&
        (isLucky7 || dice[0] + dice[1] === 7)
      ) {
        const rollDedup =
          typeof actionSeq === 'number' && actionSeq > 0
            ? `roll:${st.roomCode || 'room'}:${actionSeq}`
            : undefined;
        const rollRes = recordMissionProgress(st.progression, 'lucky7', 1, rollDedup);
        nextProgression = rollRes.nextState;
        luckyCompletedTasks = rollRes.newlyCompleted;
      }
      const closePrompt =
        st.activeModal === 'coachSkip' ||
        st.activeModal === 'penaltySave' ||
        st.activeModal === 'gulPass';
      set({
        isRolling: true,
        dice,
        currentPlayer: player,
        progression: nextProgression,
        ...(isAutoPlay ? { turnAutoPlay: true, turnSecondsLeft: 0 } : {}),
        ...(closePrompt ? { activeModal: null, pendingCoachMove: null, pendingGulMove: null } : {}),
      });
      if (luckyCompletedTasks.length > 0) {
        if (isLucky7) {
          setTimeout(() => {
            notifyCompletedMissions(luckyCompletedTasks);
          }, 2300);
        } else {
          notifyCompletedMissions(luckyCompletedTasks);
        }
      }
      if (isAutoPlay && !st.turnAutoPlay) {
        get().showToast("⏱️ Time's up! Auto-playing...");
      }
      rollTimeout = setTimeout(() => {
        rollTimeout = null;
        if (get().isRolling) {
          set({ isRolling: false });
        }
      }, 820);
    },

    applyServerMatchEnded: ({ winner, rankings, startedAt, durationSec }) => {
      sfx.play('win');
      sfx.setLiveVoiceActive(false);
      const st = get();
      const nextPlayerMatches = { ...(st.winStats.playerMatches || {}) };
      if (st.mySeat !== null && st.players[st.mySeat] && !st.players[st.mySeat].isAI) {
        const clean = stripSeatTag(st.players[st.mySeat].name);
        nextPlayerMatches[clean] = (nextPlayerMatches[clean] || 0) + 1;
      }
      const nextWinStats: WinStats = {
        ...st.winStats,
        matchesPlayed: (st.winStats.matchesPlayed || 0) + 1,
        playerMatches: nextPlayerMatches,
      };
      runSdk.saveWinStats(nextWinStats);

      whisperBadgeTimers.forEach((t) => clearTimeout(t));
      whisperBadgeTimers.clear();
      sfx.setRoutineAiPaused(false);
      st.chatMessages.forEach((m) => {
        if (m.audioData) {
          sfx.evictAudioClipCache(m.audioData);
          revokeAudioUrl(m.audioData);
        }
      });
      Object.values(st.incomingWhispers).forEach((w) => {
        sfx.evictAudioClipCache(w.clip);
        revokeAudioUrl(w.clip);
      });
      const effectiveStartedAt =
        (typeof startedAt === 'number' && startedAt > 0 ? startedAt : null) ??
        st.onlineMatchStartedAt ??
        st.matchStartedAt ??
        0;
      const matchDurationSec =
        typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0
          ? Math.round(durationSec)
          : effectiveStartedAt > 0
            ? Math.max(1, Math.round((Date.now() - effectiveStartedAt) / 1000))
            : null;

      const onlineMatchKey = `online:${st.roomCode || 'room'}:${effectiveStartedAt}`;
      recordCompletedMatch({
        matchKey: onlineMatchKey,
        isOnline: true,
        mode: 'Online',
        winnerIdx: winner,
        mySeat: st.mySeat ?? 0,
        durationSec: matchDurationSec,
        players: st.players,
        activeSeats: [true, true, true, true, true],
        rankings,
        playerStats: st.playerStats,
      });

      let nextProgression = st.progression;
      let onlineCompletedTasks: DailyMissionTask[] = [];
      if (typeof st.mySeat === 'number' && st.mySeat >= 0 && st.mySeat < 5) {
        const myRank = rankings.find((r) => r.seat === st.mySeat)?.rank;
        const onlineMissionRes = recordMatchEndMissions(st.progression, onlineMatchKey, {
          won: winner === st.mySeat,
          is5Way: true,
          rank: myRank,
          matchCaptures: st.playerStats[st.mySeat]?.captures_made ?? 0,
        });
        nextProgression = onlineMissionRes.nextState;
        onlineCompletedTasks = onlineMissionRes.newlyCompleted;
      }

      set({
        matchOver: true,
        winner,
        winAnimationCompleted: false,
        matchDurationSec,
        rankings,
        winStats: nextWinStats,
        progression: nextProgression,
        turnExpiresAt: null,
        turnAutoPlay: false,
        pendingCoachMove: null,
        pendingGulMove: null,
        voiceCallJoined: false,
        voiceCallConnecting: false,
        voiceCallMuted: false,
        voiceCallParticipants: [],
        voiceSpeakingSeats: [],
        incomingWhispers: {},
        whisperBadges: {},
        pendingVoiceNotes: [],
        whisperRecordingSeat: null,
        whisperModalOpen: false,
        whisperPreselectSeats: [],
        activeModal: 'victory',
      });
      if (onlineCompletedTasks.length > 0) {
        notifyCompletedMissions(onlineCompletedTasks);
      }
    },

    playSyncedAiDialogue: (seatIdx, event, lineIdx) => {
      const st = get();
      if (!st.isOnline || (st.matchOver && event !== 'win')) return;
      const player = st.players[seatIdx];
      if (!player || !player.isAI) return;

      const dedupKey = `${seatIdx}:${event}:${lineIdx}`;
      const now = Date.now();
      if (lastSyncedDialogueKey === dedupKey && now - lastSyncedDialogueAt < 2000) {
        return;
      }
      lastSyncedDialogueKey = dedupKey;
      lastSyncedDialogueAt = now;

      st.sceneHandlers.spawnReaction?.(seatIdx, getPersonalityEmote(player.personality));
      if (st.prefs.aiVoiceMuted || st.prefs.mutedSeats.includes(seatIdx) || st.prefs.volume <= 0.01) {
        return;
      }

      const runDialogue = () => {
        const cur = get();
        if (!cur.isOnline || (cur.matchOver && event !== 'win')) return;
        const p = cur.players[seatIdx];
        if (!p || !p.isAI) return;
        if (cur.prefs.aiVoiceMuted || cur.prefs.mutedSeats.includes(seatIdx) || cur.prefs.volume <= 0.01) {
          return;
        }
        const isHighPriority = event !== 'turn' && event !== 'roll';
        if (!isHighPriority && sfx.isVoiceBusy()) {
          return;
        }
        const line = getAILine(cur.prefs.language, event, lineIdx, p.gender);
        sfx.speakTTS(line, cur.prefs.language, {
          isAi: true,
          gender: p.gender,
          seatIdx,
          priority: isHighPriority ? 'high' : 'normal',
          staticClipUrl: getStaticAiClipUrl(cur.prefs.language, event, lineIdx, p.gender),
          onStart: () => {
            get().sceneHandlers.showSpeech?.(seatIdx, line);
            set({ speakingSeat: seatIdx });
          },
          onEnd: () => {
            if (get().speakingSeat === seatIdx) set({ speakingSeat: null });
          },
        });
      };

      void preloadDialogueLanguage(st.prefs.language).then(runDialogue);
    },

    playSyncedRivalryEvent: ({ kind, actorSeat, targetSeat, leaderPct, seedIdx }) => {
      const st = get();
      if (!st.isOnline || st.matchOver) return;
      const targetName = stripSeatTag(st.players[targetSeat]?.name || `Player ${targetSeat + 1}`);
      const actor = st.players[actorSeat];
      const actorName = stripSeatTag(actor?.name || `Player ${actorSeat + 1}`);
      const cheerAi =
        actor?.isAI
          ? actorSeat
          : st.players.findIndex((pl, idx) => pl.isAI && idx !== targetSeat);

      emitRivalryEvent({
        actorSeat,
        kind,
        targetSeat,
        leaderPct,
        seedIdx,
        voiceActorSeat: cheerAi !== -1 ? cheerAi : actorSeat,
      });

      if (kind === 'dethrone_alert') {
        const hasConnectedHumanOpponents = Object.values(st.onlineSeats).some(
          (s) => !!s && !s.isAI && !!s.connected && s.seatIndex !== st.mySeat,
        );
        if (hasConnectedHumanOpponents && !st.prefs.mutedSeats.includes(actorSeat)) {
          st.appendChatMessage({
            id: `rivalry_${Date.now()}_${targetSeat}`,
            sender: `🤖 ${actorName}`,
            text: `${targetName} hit ${Math.round(leaderPct || 0)}%! Whisper to allies & trap the leader! 🎯`,
            seatIndex: actorSeat,
            timestamp: Date.now(),
            kind: 'text',
          });
        }
      }
    },

    appendChatMessage: (msg) => {
      const st = get();
      if (isSeatBlockedWithMe(st, msg.seatIndex)) return;
      const maxMsgs = 50;
      const evictCount = Math.max(0, st.chatMessages.length + 1 - maxMsgs);
      for (let i = 0; i < evictCount; i++) {
        const oldUrl = st.chatMessages[i]?.audioData;
        if (oldUrl) sfx.evictAudioClipCache(oldUrl);
        revokeAudioUrl(oldUrl);
      }
      const next = [...st.chatMessages.slice(-(maxMsgs - 1)), msg];
      set({ chatMessages: next });
      const kind = msg.kind || (msg.audioData ? 'voice' : 'text');
      if (kind === 'whisper_in' || kind === 'whisper_out' || kind === 'whisper_notice') {
        return;
      }
      if (msg.audioData) {
        void sfx.preloadAudioClip(msg.audioData);
        const cleanSender = stripSeatTag(msg.sender || `Player ${msg.seatIndex + 1}`);
        st.sceneHandlers.showSpeech?.(msg.seatIndex, `🎤 Voice (${msg.duration || 2}s)`);

        if (msg.seatIndex !== st.mySeat) {
          const nextPending = [...st.pendingVoiceNotes.slice(-2), msg];
          set({ pendingVoiceNotes: nextPending });
          const canAutoPlay =
            st.prefs.autoPlayVoiceNotes !== false &&
            !st.prefs.mutedSeats.includes(msg.seatIndex) &&
            !st.voiceCallJoined;
          if (canAutoPlay) {
            void sfx.playAudioClip(msg.audioData, {
              gain: 2.0,
              onStart: () => {
                get().showToast(`🔊 Playing voice note from ${cleanSender}`);
              },
              onEnded: () => {
                set((cur) => ({
                  pendingVoiceNotes: cur.pendingVoiceNotes.filter((v) => v.id !== msg.id),
                }));
              },
              onError: () => {
                get().showToast(`🎤 Voice note from ${cleanSender} — tap pill to listen`);
              },
            });
          } else {
            sfx.play('notification', 0.35);
            get().showToast(`🎤 Voice note from ${cleanSender} — tap pill to listen`);
          }
        }
      } else {
        st.sceneHandlers.showSpeech?.(msg.seatIndex, msg.text);
      }
    },

    appendOutgoingWhisper: ({ id, toSeats, targetNames, audioUrl, duration, timestamp }) => {
      const st = get();
      const myIdx = typeof st.mySeat === 'number' ? st.mySeat : 0;
      const myName = st.players[myIdx]?.name || 'You';
      const cleanTargets = targetNames.map((n) => stripSeatTag(n));
      void sfx.preloadAudioClip(audioUrl);
      get().appendChatMessage({
        id,
        sender: myName,
        text: `Whispered to ${cleanTargets.join(', ')}`,
        seatIndex: myIdx,
        timestamp,
        kind: 'whisper_out',
        audioData: audioUrl,
        duration,
        targetSeats: toSeats,
        targetNames: cleanTargets,
      });
    },

    playVoiceNote: (msgId) => {
      const st = get();
      const found =
        st.pendingVoiceNotes.find((m) => m.id === msgId) ||
        st.chatMessages.find((m) => m.id === msgId);
      if (!found?.audioData) return;
      const cleanSender = stripSeatTag(found.sender || `Player ${found.seatIndex + 1}`);
      const isWhisper = found.kind === 'whisper_in' || found.kind === 'whisper_out';
      if (isWhisper) {
        sfx.setRoutineAiPaused(true);
      }
      void sfx.playAudioClip(found.audioData, {
        gain: 2.0,
        onStart: () => {
          get().showToast(
            isWhisper
              ? `🤫 Replaying whisper (${found.duration || 2}s)...`
              : `🔊 Playing voice note from ${cleanSender}...`,
          );
        },
        onEnded: () => {
          if (isWhisper) sfx.setRoutineAiPaused(false);
          set((cur) => ({
            pendingVoiceNotes: cur.pendingVoiceNotes.filter((v) => v.id !== msgId),
          }));
        },
        onError: () => {
          if (isWhisper) sfx.setRoutineAiPaused(false);
          get().showToast(`🎤 Could not play audio clip on this device`);
        },
      });
    },

    dismissVoiceNote: (msgId) => {
      set((cur) => ({
        pendingVoiceNotes: cur.pendingVoiceNotes.filter((v) => v.id !== msgId),
      }));
    },

    setPendingServerGul: (choice) => {
      if (choice && get().turnAutoPlay) return;
      set({ pendingGulMove: choice, activeModal: choice ? 'gulPass' : null });
    },

    setRoomError: (roomError) => set({ roomError }),

    leaveOnlineRoomLocal: () => {
      try {
        localStorage.removeItem('ludo_room_code');
        localStorage.removeItem('ludo_player_token');
        localStorage.removeItem('ludo_seat_index');
        sessionStorage.removeItem('ludo_room_code');
        sessionStorage.removeItem('ludo_player_token');
        sessionStorage.removeItem('ludo_seat_index');
      } catch {}
      const st = get();
      st.chatMessages.forEach((m) => {
        if (m.audioData) sfx.evictAudioClipCache(m.audioData);
        revokeAudioUrl(m.audioData);
      });
      Object.values(st.incomingWhispers).forEach((w) => {
        sfx.evictAudioClipCache(w.clip);
        revokeAudioUrl(w.clip);
      });
      whisperBadgeTimers.forEach((t) => clearTimeout(t));
      whisperBadgeTimers.clear();
      sfx.stopSpeech();
      sfx.stopVoiceClip();
      sfx.setRoutineAiPaused(false);
      sfx.setLiveVoiceActive(false);
      clearRivalryUiTimers();
      set({
        isOnline: false,
        roomCode: null,
        mySeat: null,
        hostSeatIndex: 0,
        amHost: false,
        speakingSeat: null,
        rivalry: null,
        grudges: createEmptyGrudges(),
        dethroneAlertedLeaders: [],
        rivalryBanner: null,
        localReactions: {},
        saveTokenUsedThisMatch: [0, 0, 0, 0, 0],
        pendingSaveToken: null,
        penaltySaveUsedThisMatch: [0, 0, 0, 0, 0],
        onlineSeats: {},
        chatMessages: [],
        pendingVoiceNotes: [],
        pendingInviteCode: null,
        roomError: null,
        lastActionSeq: 0,
        turnExpiresAt: null,
        turnAutoPlay: false,
        pendingCoachMove: null,
        pendingGulMove: null,
        voiceCallJoined: false,
        voiceCallConnecting: false,
        voiceCallMuted: false,
        voiceCallParticipants: [],
        voiceSpeakingSeats: [],
        voiceMicLevel: 0,
        voiceMicTestActive: false,
        voicePeerStatuses: {},
        secretWhispers: false,
        incomingWhispers: {},
        whisperBadges: {},
        blockedWhisperSeats: [],
        roomSeatBlocks: { 0: [], 1: [], 2: [], 3: [], 4: [] },
        whisperRecordingSeat: null,
        whisperModalOpen: false,
        whisperPreselectSeats: [],
        privacyReturnModal: null,
        reportTargetSeat: null,
        activeModal: null,
        screen: 'menu',
        gameStarted: false,
      });
    },

    setVoiceCallState: (patch) => set(patch),

    setVoiceCallParticipants: (voiceCallParticipants) => set({ voiceCallParticipants }),

    setVoiceSpeakingSeats: (voiceSpeakingSeats) => set({ voiceSpeakingSeats }),

    setVoicePeerStatuses: (voicePeerStatuses) => set({ voicePeerStatuses }),

    setVoiceSeatVolume: (seatIdx, volume) => {
      const clamped = Math.max(0, Math.min(1, Number(volume) || 0));
      const st = get();
      const nextVolumes = { ...st.voiceSeatVolumes, [seatIdx]: clamped };
      const prevMuted = st.prefs.mutedSeats || [];
      let nextMuted = prevMuted;
      if (clamped > 0 && prevMuted.includes(seatIdx)) {
        nextMuted = prevMuted.filter((id) => id !== seatIdx);
      } else if (clamped === 0 && !prevMuted.includes(seatIdx)) {
        nextMuted = [...prevMuted, seatIdx];
      }
      if (nextMuted !== prevMuted) {
        get().updatePrefs({ mutedSeats: nextMuted });
      }
      set({ voiceSeatVolumes: nextVolumes });
    },

    receiveWhisper: (whisper) => {
      const st = get();
      if (
        !st.isOnline ||
        st.matchOver ||
        whisper.fromSeat === st.mySeat ||
        st.prefs.mutedSeats.includes(whisper.fromSeat) ||
        isSeatBlockedWithMe(st, whisper.fromSeat)
      ) {
        revokeAudioUrl(whisper.clip);
        return;
      }

      const cleanName = stripSeatTag(whisper.senderName || `Player ${whisper.fromSeat + 1}`);
      const badgeExpiry = Date.now() + 4500;
      const prevTimer = whisperBadgeTimers.get(whisper.fromSeat);
      if (prevTimer) clearTimeout(prevTimer);
      whisperBadgeTimers.set(
        whisper.fromSeat,
        setTimeout(() => {
          const cur = get();
          if (cur.whisperBadges[whisper.fromSeat] === badgeExpiry) {
            const nextBadges = { ...cur.whisperBadges };
            delete nextBadges[whisper.fromSeat];
            set({ whisperBadges: nextBadges });
          }
          whisperBadgeTimers.delete(whisper.fromSeat);
        }, 4550),
      );

      set((cur) => ({
        whisperBadges: {
          ...cur.whisperBadges,
          [whisper.fromSeat]: badgeExpiry,
        },
      }));

      get().appendChatMessage({
        id: whisper.id,
        sender: whisper.senderName,
        text: 'Whispered privately to you',
        seatIndex: whisper.fromSeat,
        timestamp: whisper.timestamp,
        kind: 'whisper_in',
        audioData: whisper.clip,
        duration: whisper.duration,
      });

      const triggerAutoPlay = async () => {
        await sfx.preloadAudioClip(whisper.clip);
        const cur = get();
        if (
          !cur.isOnline ||
          cur.matchOver ||
          cur.prefs.mutedSeats.includes(whisper.fromSeat) ||
          isSeatBlockedWithMe(cur, whisper.fromSeat)
        ) {
          return;
        }
        sfx.setRoutineAiPaused(true);
        void sfx.playAudioClip(whisper.clip, {
          gain: 2.0,
          onStart: () => {
            get().showToast(`🤫 Whisper from ${cleanName} (${whisper.duration}s)`);
          },
          onEnded: () => {
            sfx.setRoutineAiPaused(false);
            const after = get();
            const pending = after.incomingWhispers[whisper.fromSeat];
            if (pending && pending.id === whisper.id) {
              const next = { ...after.incomingWhispers };
              delete next[whisper.fromSeat];
              set({ incomingWhispers: next });
            }
          },
          onError: () => {
            sfx.setRoutineAiPaused(false);
            set((after) => ({
              incomingWhispers: {
                ...after.incomingWhispers,
                [whisper.fromSeat]: whisper,
              },
            }));
            sfx.play('notification', 0.35);
            get().showToast(`🤫 Whisper from ${cleanName} — tap pill to play`);
          },
        });
      };

      void triggerAutoPlay();
    },

    playIncomingWhisper: (fromSeat) => {
      const st = get();
      const whisper = st.incomingWhispers[fromSeat];
      if (!whisper) return;
      const cleanName = stripSeatTag(whisper.senderName || `Player ${fromSeat + 1}`);
      const removeFallbackPill = () => {
        const cur = get();
        const existing = cur.incomingWhispers[fromSeat];
        if (existing && existing.id === whisper.id) {
          const next = { ...cur.incomingWhispers };
          delete next[fromSeat];
          set({ incomingWhispers: next });
        }
      };

      sfx.setRoutineAiPaused(true);
      void sfx.playAudioClip(whisper.clip, {
        gain: 2.0,
        onStart: () => {
          get().showToast(`🔊 Listening to whisper from ${cleanName}...`);
        },
        onEnded: () => {
          sfx.setRoutineAiPaused(false);
          removeFallbackPill();
        },
        onError: () => {
          sfx.setRoutineAiPaused(false);
          get().showToast(`🤫 Could not play whisper audio — tap again to retry`);
        },
      });
    },

    dismissIncomingWhisper: (fromSeat) => {
      const st = get();
      const existing = st.incomingWhispers[fromSeat];
      if (!existing) return;
      const next = { ...st.incomingWhispers };
      delete next[fromSeat];
      set({ incomingWhispers: next });
    },

    toggleBlockWhisperSeat: (seatIdx) => {
      const st = get();
      const exists = isSeatBlockedWithMe(st, seatIdx);
      if (exists) {
        get().unblockPlayerSeat(seatIdx);
      } else {
        get().blockPlayerSeat(seatIdx);
      }
    },

    blockPlayerSeat: (seatIdx) => {
      const st = get();
      if (seatIdx < 0 || seatIdx >= 5 || seatIdx === st.mySeat) return;
      const nextBlocked = st.blockedWhisperSeats.includes(seatIdx)
        ? st.blockedWhisperSeats
        : [...st.blockedWhisperSeats, seatIdx];
      const nextIncoming = { ...st.incomingWhispers };
      if (nextIncoming[seatIdx]) {
        revokeAudioUrl(nextIncoming[seatIdx].clip);
        delete nextIncoming[seatIdx];
      }
      const me = st.mySeat;
      const nextRoomBlocks = { ...st.roomSeatBlocks };
      if (typeof me === 'number') {
        const myList = nextRoomBlocks[me] || [];
        if (!myList.includes(seatIdx)) {
          nextRoomBlocks[me] = [...myList, seatIdx];
        }
      }
      set({
        blockedWhisperSeats: nextBlocked,
        roomSeatBlocks: nextRoomBlocks,
        incomingWhispers: nextIncoming,
        chatMessages: st.chatMessages.filter((m) => m.seatIndex !== seatIdx),
        pendingVoiceNotes: st.pendingVoiceNotes.filter((v) => v.seatIndex !== seatIdx),
      });
      if (st.isOnline) {
        void import('../network/multiplayerClient').then(({ multiplayerClient }) => {
          multiplayerClient.blockSeat(seatIdx);
        });
      }
      const name = stripSeatTag(st.players[seatIdx]?.name || `Player ${seatIdx + 1}`);
      get().showToast(`🚫 Blocked ${name} (chat, voice & whispers)`);
    },

    unblockPlayerSeat: (seatIdx) => {
      const st = get();
      if (seatIdx < 0 || seatIdx >= 5 || seatIdx === st.mySeat) return;
      const nextBlocked = st.blockedWhisperSeats.filter((s) => s !== seatIdx);
      const me = st.mySeat;
      const nextRoomBlocks = { ...st.roomSeatBlocks };
      if (typeof me === 'number') {
        nextRoomBlocks[me] = (nextRoomBlocks[me] || []).filter((s) => s !== seatIdx);
      }
      set({
        blockedWhisperSeats: nextBlocked,
        roomSeatBlocks: nextRoomBlocks,
      });
      if (st.isOnline) {
        void import('../network/multiplayerClient').then(({ multiplayerClient }) => {
          multiplayerClient.unblockSeat(seatIdx);
        });
      }
      const name = stripSeatTag(st.players[seatIdx]?.name || `Player ${seatIdx + 1}`);
      get().showToast(`✅ Unblocked ${name}`);
    },

    reportPlayerSeat: async (seatIdx, reason, details) => {
      const st = get();
      if (!st.isOnline) {
        return { success: false, error: 'Reporting is available in online rooms.' };
      }
      const { multiplayerClient } = await import('../network/multiplayerClient');
      return await new Promise<{ success: boolean; error?: string }>((resolve) => {
        multiplayerClient.reportSeat(seatIdx, reason, details, (res) => {
          if (res?.success) {
            const name = stripSeatTag(st.players[seatIdx]?.name || `Player ${seatIdx + 1}`);
            get().showToast(`🛡️ Report submitted for ${name}. Thank you for keeping Ludo safe.`);
            resolve({ success: true });
          } else {
            resolve({ success: false, error: res?.error || 'Could not submit report right now.' });
          }
        });
      });
    },

    setWhisperRecordingSeat: (whisperRecordingSeat) => set({ whisperRecordingSeat }),

    refreshDailyMissionsAction: () => {
      const st = get();
      const nextProg = refreshDailyMissionsForDate(st.progression);
      if (nextProg !== st.progression) {
        set({ progression: nextProg });
      }
    },

    claimDailyMissionsChestAction: () => {
      const st = get();
      const res = claimDailyMissionsChest(st.progression);
      if (!res.claimed) {
        return { claimed: false, gemsAwarded: 0, newStreak: res.newStreak };
      }
      set({ progression: res.nextState });
      if (res.unlockedItem) {
        get().showToast(
          `🎁 +${res.gemsAwarded} 💎 Gems! 🔥 ${res.newStreak}d Streak • Bonus: ${res.unlockedItem.itemLabel}`,
        );
      } else {
        get().showToast(
          `🎁 Daily Chest: +${res.gemsAwarded} 💎 Gems! 🔥 ${res.newStreak}-Day Streak`,
        );
      }
      return {
        claimed: true,
        gemsAwarded: res.gemsAwarded,
        newStreak: res.newStreak,
      };
    },

    unlockItemWithGemsAction: (category, itemId, itemLabel, equipOnUnlock = true) => {
      const st = get();
      const res = unlockItemWithGems(st.progression, category, itemId);
      if (!res.unlocked) {
        if (res.reason === 'insufficient_gems') {
          get().showToast(`💎 Need ${res.cost} Virtual Gems (earn Gems in Daily Missions!)`);
        }
        return false;
      }
      set({ progression: res.nextState });
      if (equipOnUnlock) {
        if (category === 'tokens') get().updatePrefs({ tokenStyle: itemId as SavedPreferences['tokenStyle'] });
        else if (category === 'backgrounds') get().updatePrefs({ backgroundId: itemId });
        else if (category === 'boardLayouts') get().updatePrefs({ boardThemeId: itemId });
        else if (category === 'diceLayouts') get().updatePrefs({ diceStyle: itemId });
      }
      get().showToast(`💎 Unlocked (${res.cost} Virtual Gems) & Equipped: ${itemLabel || itemId}`);
      return true;
    },

    claimDailyRewardAction: () => {
      const st = get();
      const res = claimDailyReward(st.progression);
      if (!res.claimed) {
        return { claimed: false };
      }
      set({ progression: res.nextState });
      if (res.unlockedItem) {
        get().showToast(`🎁 Daily Unlocked: ${res.unlockedItem.itemLabel}`);
      } else {
        get().showToast('🎁 Daily Reward Claimed!');
      }
      return {
        claimed: true,
        category: res.unlockedItem?.category,
        itemId: res.unlockedItem?.itemId,
        itemLabel: res.unlockedItem?.itemLabel,
      };
    },

    watchBonusProgressAdAction: () => {
      const grantBonusProgress = () => {
        const st = get();
        const res = recordBonusAdProgress(st.progression);
        set({ progression: res.nextState });
        if (res.unlockedItem) {
          get().showToast(`🎉 Bonus Reward Unlocked: ${res.unlockedItem.itemLabel}`);
        } else {
          get().showToast(`🎁 Bonus progress ${res.nextState.bonusAdProgress}/3 recorded!`);
        }
      };

      if (!isRewardedAdsEnabled()) {
        grantBonusProgress();
        return;
      }

      void showRewardedAd({
        placement: 'daily_bonus_progress',
        label: 'Bonus Unlock Progress (+1/3)',
        onAdComplete: grantBonusProgress,
        onAdError: () => {
          get().showToast('Ad closed early — reward forfeited.');
        },
      });
    },

    unlockSettingItemAction: (category, itemId, itemLabel, equipOnUnlock = true) => {
      if (isGemsOnlyItem(category, itemId)) {
        get().showToast(`👑 ${itemLabel || itemId} is Virtual Gems-only (350 💎)!`);
        return;
      }

      const grantSettingUnlock = () => {
        const st = get();
        const nextProg = unlockSpecificItem(st.progression, category, itemId);
        set({ progression: nextProg });
        if (equipOnUnlock) {
          if (category === 'tokens') get().updatePrefs({ tokenStyle: itemId as SavedPreferences['tokenStyle'] });
          else if (category === 'backgrounds') get().updatePrefs({ backgroundId: itemId });
          else if (category === 'boardLayouts') get().updatePrefs({ boardThemeId: itemId });
          else if (category === 'diceLayouts') get().updatePrefs({ diceStyle: itemId });
        }
        get().showToast(`🔓 Unlocked & Equipped: ${itemLabel || itemId}`);
      };

      if (!isRewardedAdsEnabled()) {
        grantSettingUnlock();
        return;
      }

      void showRewardedAd({
        placement: `settings_unlock_${category}`,
        label: `Unlock ${itemLabel || itemId}`,
        onAdComplete: grantSettingUnlock,
        onAdError: () => {
          get().showToast('Watch the full ad to unlock this item.');
        },
      });
    },

    useGemsForWishAction: (mode, seatIdx) => {
      const st = get();
      if (st.wishUsedThisMatch[seatIdx]) {
        get().showToast('No More Wish for this match!');
        return false;
      }
      const isSet = Boolean(st.wishSetThisMatch[seatIdx]);
      const rollsLeft = st.wishRollsRemaining[seatIdx] ?? 0;
      const player = st.players[seatIdx];
      const isMyRollTurn =
        (st.isOnline
          ? st.mySeat === st.currentPlayer && seatIdx === st.mySeat
          : st.currentPlayer === seatIdx && !player?.isAI) &&
        !st.hasRolled &&
        !st.isRolling &&
        !st.turnAutoPlay;

      if (mode === 'skip_cooldown' && (!isSet || rollsLeft <= 0)) {
        return false;
      }
      if (mode === 'roll' && (!isSet || rollsLeft > 0 || !isMyRollTurn)) {
        return false;
      }

      const spendRes = spendGemsForWish(st.progression, WISH_GEM_COST);
      if (!spendRes.spent) {
        get().showToast(
          `💎 Need ${spendRes.cost} Virtual Gems (earn Gems in Daily Missions!)`,
        );
        return false;
      }

      if (mode === 'set' || mode === 'change') {
        set({ progression: spendRes.nextState });
        get().openWishModal(seatIdx);
        get().showToast(`💎 -${spendRes.cost} Gems • Pick your Lucky Wish!`);
        return true;
      }

      if (mode === 'skip_cooldown') {
        if (st.isOnline) {
          const prevProgression = st.progression;
          const prevCountdown = [...st.wishRollsRemaining];
          const nextCountdown = [...st.wishRollsRemaining];
          nextCountdown[seatIdx] = 0;
          set({
            progression: spendRes.nextState,
            wishRollsRemaining: nextCountdown,
          });
          void import('../network/multiplayerClient').then(({ multiplayerClient }) => {
            multiplayerClient.skipWishCooldown((res) => {
              if (res?.success) {
                get().showToast(`⚡ Lucky Wish Cooldown Skipped! (-${spendRes.cost} 💎)`);
              } else {
                set({ progression: prevProgression, wishRollsRemaining: prevCountdown });
                get().showToast(res?.error || 'Could not skip Lucky Wish cooldown.');
              }
            });
          });
          return true;
        }
        const nextCountdown = [...st.wishRollsRemaining];
        nextCountdown[seatIdx] = 0;
        set({
          progression: spendRes.nextState,
          wishRollsRemaining: nextCountdown,
        });
        get().showToast(`⚡ Lucky Wish Cooldown Skipped! (-${spendRes.cost} 💎)`);
        return true;
      }

      // mode === 'roll'
      set({ progression: spendRes.nextState, activeModal: null });
      if (st.isOnline) {
        void import('../network/multiplayerClient').then(({ multiplayerClient }) => {
          multiplayerClient.rollDice(true);
        });
      } else {
        get().rollLocalDice(true);
      }
      return true;
    },
  };
});
