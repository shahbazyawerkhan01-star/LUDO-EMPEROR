import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyLucky7IfEligible,
  BACKGROUNDS,
  BOARD_THEMES,
  canAnyPawnMove,
  canMovePawn,
  CENTER_HOME_POS,
  DEFAULT_ENVIRONMENT_ID,
  checkCompulsoryCapturePenalties,
  checkCompulsoryCapturePenalty,
  checkSevenRollConditions,
  cloneDefaultPlayers,
  COLORED_PATH_START_POS,
  createEmptyGrudges,
  DICE_STYLES,
  createInitialPawns,
  createInitialPlayerStats,
  createSeededRng,
  decrementSeatGrudge,
  evaluateCaptureObligation,
  evaluateRemainingSecondCaptureCandidates,
  evaluateRivalryState,
  evaluateTurnRollOutcome,
  executePawnMove,
  MAX_NO_MOVE_DOUBLE6_REROLLS,
  extractPlayerEmoji,
  extractPlayerInitial,
  getCapturableVictimIndices,
  getContestedStackNodeAtPos,
  getContrastPipColor,
  getFinalOutsideRunnerIdx,
  getLegalMoves,
  getPawnPath,
  getPlayerColor,
  getPlayerProgressPercent,
  getPlayerRankings,
  getPossibleCaptures,
  getPossiblePairCaptures,
  hexToRgb,
  isMovePartOfCaptureSequence,
  isSafeSpace,
  pickBestAIMove,
  recordCaptureGrudge,
  resolveMidTurnCaptureUpdate,
  resolvePawnTapMove,
  resolveSeatDicePalette,
  rollDicePair,
  shadeRgb,
  shouldPromptGulChoice,
  VALID_ENVIRONMENT_IDS,
} from '../src/game/rules';
import {
  getRivalryCalloutLine,
  pickRivalryCalloutIndex,
  removeHahahaOnly,
  RIVALRY_CALLOUTS,
} from '../src/game/banter';
import { isSupabaseNetworkError, validateMatchResultsInput } from '../server/supabaseRecords';
import { MUSIC_TRACKS } from '../src/game/sfx';
import {
  ANIMAL_TOKENS,
  CHARACTER_TOKENS,
  drawAnimalGroundAura,
  drawCharacterToken,
  drawMarvelHeroGroundAura,
  getTokenLocomotionMode,
  HUMAN_CHARACTER_TOKENS,
  isAnimalCharacter,
  isMarvelHeroCharacter,
  MARVEL_HERO_TOKENS,
  pickRandomAiSeatTokenOverrides,
  resolveCharacterGender,
  resolveCharacterId,
  TOKEN_STYLE_OPTIONS,
} from '../src/game/characterTokens';
import {
  drawFullScreenTokenCelebration,
  getTokenDisplayBadge,
} from '../src/game/tokenCanvasPreview';
import {
  buildTileStackLayout,
  getClusterScaleForCount,
  occupantKey,
  pickBestTappedPawn,
  project3DTurnArrowFaces,
} from '../src/game/tokenStacking';
import {
  computeMarvelShaderUniforms,
  getHeroCameraShakeOffset,
  MARVEL_FRAGMENT_SHADER_SRC,
  MARVEL_HERO_SHADER_INDEX,
  MARVEL_VERTEX_SHADER_SRC,
  renderMarvelHero2DFallback,
} from '../src/game/marvelVictoryShader';
import { getDefaultPreferences, runSdk } from '../src/sdk/runSdk';
import {
  AD_FREE_GRACE_MS,
  getAdGraceRemainingMs,
  getAdOverlayState,
  INTERSTITIAL_SHOW_TIMEOUT_MS,
  isBannerAdLoaded,
  isInterstitialAdReady,
  isInterstitialAdsEnabled,
  isRewardedAdReady,
  isRewardedAdsEnabled,
  isWithinAdFreeGracePeriod,
  preloadInterstitialAd,
  preloadRewardedAd,
  resetAdServiceForTests,
  showInterstitialAd,
  showRewardedAd,
} from '../src/sdk/adService';
import {
  areAllDailyMissionsComplete,
  BASE_CHEST_GEMS,
  claimDailyMissionsChest,
  claimDailyReward,
  createInitialProgression,
  DAILY_MISSION_POOL,
  DAILY_STREAK_STEP_GEMS,
  formatCooldownHHMMSS,
  getCategoryUnlockCounts,
  getDailyChestPreview,
  getDailyRewardStatus,
  getItemGemCost,
  getLocalDateKey,
  getTimeUntilLocalMidnightMs,
  isGemsOnlyItem,
  isItemUnlocked,
  loadProgression,
  MAX_STREAK_BONUS_GEMS,
  pickDailyMissionsForDate,
  PROGRESSION_STORAGE_KEY,
  recordBonusAdProgress,
  recordMatchEndMissions,
  recordMissionProgress,
  refreshDailyMissionsForDate,
  resetIncompleteMatchScopedMissions,
  syncMatchScopedMissionProgress,
  UNLOCK_ROTATION_ORDER,
  unlockItemWithGems,
  unlockSpecificItem,
  WISH_GEM_COST,
} from '../src/sdk/progression';
import {
  clearMatchHistory,
  computeMatchHistorySummary,
  loadMatchHistory,
  MATCH_HISTORY_STORAGE_KEY,
  recordCompletedMatch,
} from '../src/state/matchHistory';
import {
  AI_ADAPTIVE_MARKER_KEY,
  AI_ADAPTIVE_PROFILE_KEY,
  clearAllStorageIncludingAiProfile,
  clearStorageKeepingAiProfile,
  computeAdaptiveAiModifiers,
  createDefaultAiAdaptiveProfile,
  hasAiAdaptiveTrainedFile,
  loadAiAdaptiveMarker,
  loadAiAdaptiveProfile,
  NON_AI_APP_STORAGE_KEYS,
  recordHumanMoveObservation,
  recordHumanWishHabit,
  recordLocalMatchOutcomeAgainstAi,
  sanitizeAiAdaptiveProfile,
  saveAiAdaptiveProfile,
} from '../src/state/aiAdaptiveProfile';
import { HOW_TO_PLAY_CARDS, TRANSLATIONS } from '../src/i18n';
import { useGameStore } from '../src/state/store';

test('Seeded RNG produces identical deterministic dice streams', () => {
  const rngA = createSeededRng(123456);
  const rngB = createSeededRng(123456);
  const rngC = createSeededRng(999999);

  const rollsA = Array.from({ length: 20 }, () => rollDicePair(rngA));
  const rollsB = Array.from({ length: 20 }, () => rollDicePair(rngB));
  const rollsC = Array.from({ length: 20 }, () => rollDicePair(rngC));

  assert.deepEqual(rollsA, rollsB);
  assert.notDeepEqual(rollsA, rollsC);
  for (const [d1, d2] of rollsA) {
    assert.ok(d1 >= 1 && d1 <= 6);
    assert.ok(d2 >= 1 && d2 <= 6);
  }
});

test('Lucky 7 converts 1+6 / 2+5 / 3+4 into [6,6] ONLY when 0 tokens are on open track', () => {
  const pawns = createInitialPawns();
  assert.equal(checkSevenRollConditions(pawns, 0), true);

  for (const pair of [
    [1, 6],
    [2, 5],
    [3, 4],
  ] as Array<[number, number]>) {
    const res = applyLucky7IfEligible(pawns, 0, pair, false);
    assert.equal(res.applied, true);
    assert.deepEqual(res.dice, [6, 6]);
  }

  // Already used this turn -> blocked
  assert.equal(applyLucky7IfEligible(pawns, 0, [3, 4], true).applied, false);

  // Pawn safely inside coloured home stretch (pos >= 63) still qualifies if >=1 in base
  pawns[0][0] = { status: 'on-path', pos: 64 };
  assert.equal(checkSevenRollConditions(pawns, 0), true);
  assert.equal(applyLucky7IfEligible(pawns, 0, [2, 5], false).applied, true);

  // Pawn on open running track (0..62) disqualifies Lucky 7
  pawns[0][1] = { status: 'on-path', pos: 10 };
  assert.equal(checkSevenRollConditions(pawns, 0), false);
  assert.equal(applyLucky7IfEligible(pawns, 0, [1, 6], false).applied, false);
});

test('Unlimited 6+6 moves never forfeit or cap turns after 3 consecutive sixes', () => {
  const pawns = createInitialPawns();
  const stats = createInitialPlayerStats();
  pawns[0][0] = { status: 'on-path', pos: 0 };

  // Advance a pawn 4 consecutive times on [6, 6] without any 3-six limit blocking moves
  for (let round = 0; round < 4; round++) {
    const out1 = executePawnMove(pawns, stats, 0, 0, 6, [6, 6], [6, 6]);
    const out2 = executePawnMove(pawns, stats, 0, 0, 6, [6, 6], [6]);
    assert.equal(out1.moved, true);
    assert.equal(out2.moved, true);
  }
  assert.equal(pawns[0][0].pos, 48);
  assert.equal(pawns[0][0].status, 'on-path');
});

test('Stack Protection: myCount >= otherCount captures, while myCount < otherCount is blocked', () => {
  const path0 = getPawnPath(0);
  const path1 = getPawnPath(1);

  // Find a common non-safe shared square (pos >= 5 for seat 0 matching some open-track pos for seat 1)
  let p0Pos = -1;
  let p1Pos = -1;
  for (let i = 5; i < 55; i++) {
    const sp0 = path0[i];
    if (sp0.c === 2 && sp0.r === 4) continue;
    if (sp0.c === 0 && sp0.r === 3) continue;
    const matchIdx = path1.findIndex((s) => !s.isHome && s.arm === sp0.arm && s.c === sp0.c && s.r === sp0.r);
    if (matchIdx >= 0) {
      p0Pos = i;
      p1Pos = matchIdx;
      break;
    }
  }
  assert.ok(p0Pos >= 5 && p1Pos >= 0);

  // Case A: 2 stacked defenders vs 1 lone attacker -> capture blocked
  const pawnsA = createInitialPawns();
  const statsA = createInitialPlayerStats();
  pawnsA[0][0] = { status: 'on-path', pos: p0Pos - 4 };
  pawnsA[1][0] = { status: 'on-path', pos: p1Pos };
  pawnsA[1][1] = { status: 'on-path', pos: p1Pos };

  const outBlocked = executePawnMove(pawnsA, statsA, 0, 0, 4, [4, 2], [4, 2]);
  assert.equal(outBlocked.moved, true);
  assert.equal(outBlocked.capturedVictims.length, 0);
  assert.equal(pawnsA[1][0].status, 'on-path');
  assert.equal(pawnsA[1][1].status, 'on-path');

  // Case B: 2 attackers (one already sitting on square + one landing) vs 2 defenders -> captures BOTH
  const pawnsB = createInitialPawns();
  const statsB = createInitialPlayerStats();
  pawnsB[0][0] = { status: 'on-path', pos: p0Pos - 4 };
  pawnsB[0][1] = { status: 'on-path', pos: p0Pos };
  pawnsB[1][0] = { status: 'on-path', pos: p1Pos };
  pawnsB[1][1] = { status: 'on-path', pos: p1Pos };

  const outCapture = executePawnMove(pawnsB, statsB, 0, 0, 4, [4, 2], [4, 2]);
  assert.equal(outCapture.moved, true);
  assert.equal(outCapture.capturedVictims.length, 2);
  assert.equal(statsB[0].captures_made, 2);
  assert.equal(statsB[1].times_captured, 2);
  assert.equal(pawnsB[1][0].status, 'home');
});

test('Lone Token Rule requires combined die sum when entering coloured stretch (64..69)', () => {
  const pawns = createInitialPawns();
  // 1 active runner on track, rest in base
  pawns[0][0] = { status: 'on-path', pos: 61 };

  // Roll [3, 2]: entering coloured path (61 -> 64) via single die 3 must be blocked because combined is 5
  assert.equal(canMovePawn(pawns, 0, 0, 3, [3, 2], [3, 2]), false);
  // Combined 5 step move reaches 66 cleanly
  assert.equal(canMovePawn(pawns, 0, 0, 5, [3, 2], [3, 2]), true);

  const legals = getLegalMoves(pawns, 0, [3, 2], [3, 2]);
  assert.ok(legals.some((m) => m.dieIdx === 'combined' && m.steps === 5));
  assert.ok(!legals.some((m) => m.dieIdx === 0 && m.steps === 3));
});

test('Splitting a double stack keeps partner on track, and a lone token sitting on a pair can be captured normally', () => {
  const path0 = getPawnPath(0);
  const path1 = getPawnPath(1);
  const path2 = getPawnPath(2);

  // Pick a shared non-safe open square across seats 0, 1, 2
  let p0Pos = -1;
  let p1Pos = -1;
  let p2Pos = -1;
  for (let i = 10; i < 45; i++) {
    const s0 = path0[i];
    if ((s0.c === 2 && s0.r === 4) || (s0.c === 0 && s0.r === 3)) continue;
    const m1 = path1.findIndex((s) => !s.isHome && s.arm === s0.arm && s.c === s0.c && s.r === s0.r);
    const m2 = path2.findIndex((s) => !s.isHome && s.arm === s0.arm && s.c === s0.c && s.r === s0.r);
    if (m1 >= 4 && m2 >= 4) {
      p0Pos = i;
      p1Pos = m1;
      p2Pos = m2;
      break;
    }
  }
  assert.ok(p0Pos >= 10 && p1Pos >= 4 && p2Pos >= 4);

  const pawns = createInitialPawns();
  const stats = createInitialPlayerStats();
  // Seat 0 has a 2-token shield at p0Pos; Seat 1 has 1 lone pawn 3 steps away; Seat 2 has 1 lone pawn 2 steps away
  pawns[0][0] = { status: 'on-path', pos: p0Pos };
  pawns[0][1] = { status: 'on-path', pos: p0Pos };
  pawns[1][0] = { status: 'on-path', pos: p1Pos - 3 };
  pawns[2][0] = { status: 'on-path', pos: p2Pos - 2 };

  // Seat 1 lone token lands on Seat 0's 2-token shield: cannot capture Seat 0, sits on that square
  const outB = executePawnMove(pawns, stats, 1, 0, 3, [3, 1], [3, 1]);
  assert.equal(outB.moved, true);
  assert.equal(outB.capturedVictims.length, 0);
  assert.equal(pawns[0][0].status, 'on-path');
  assert.equal(pawns[0][1].status, 'on-path');
  assert.equal(pawns[1][0].status, 'on-path');
  assert.equal(pawns[1][0].pos, p1Pos);

  // Seat 2 lone token lands on the same square: captures Seat 1's lone token (not shielded by Seat 0's pair), while Seat 0's pair stays safe
  const outC = executePawnMove(pawns, stats, 2, 0, 2, [2, 4], [2, 4]);
  assert.equal(outC.moved, true);
  assert.equal(outC.capturedVictims.length, 1);
  assert.deepEqual(outC.capturedVictims[0], { playerIdx: 1, pawnIdx: 0 });
  assert.equal(pawns[1][0].status, 'home');
  assert.equal(pawns[0][0].status, 'on-path');
  assert.equal(pawns[0][1].status, 'on-path');

  // Moving one token from Seat 0's 2-token stack leaves the partner pawn on-path (no automatic sacrifice)
  const outSplit = executePawnMove(pawns, stats, 0, 0, 2, [2, 3], [2, 3]);
  assert.equal(outSplit.moved, true);
  assert.equal(pawns[0][0].pos, p0Pos + 2);
  assert.equal(pawns[0][1].status, 'on-path');
  assert.equal(pawns[0][1].pos, p0Pos);
});

test('Compulsory Capture Penalty penalizes missed capture and forgives when capture succeeded', () => {
  const pawns = createInitialPawns();
  const stats = createInitialPlayerStats();
  pawns[0][0] = { status: 'on-path', pos: 12 };
  const fakeCap = [{ pawnIdx: 0, diceIndices: [0], targetPlayer: 1, targetPawn: 0, targetPos: 15 }];

  // Forgiven when capture happened
  const forgiven = checkCompulsoryCapturePenalty(pawns, stats, 0, fakeCap, true, 'capture');
  assert.equal(forgiven, null);
  assert.equal(stats[0].penalties, 0);

  // Penalized when capture was missed
  const penalized = checkCompulsoryCapturePenalty(pawns, stats, 0, fakeCap, false, null);
  assert.equal(penalized, 0);
  assert.equal(pawns[0][0].status, 'home');
  assert.equal(stats[0].penalties, 1);
});

test('5-Player Rankings, Rank 4-5 Initial/Emoji Helpers, and Supabase Validation', () => {
  const players = cloneDefaultPlayers();
  const pawns = createInitialPawns();
  const stats = createInitialPlayerStats();

  // Seat 2 finishes all 4 pawns to claim rank 1
  for (let i = 0; i < 4; i++) pawns[2][i] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[0][0] = { status: 'on-path', pos: 40 };
  pawns[1][0] = { status: 'on-path', pos: 25 };
  pawns[3][0] = { status: 'on-path', pos: 10 };
  // Seat 4 stays at 0%
  stats[2].captures_made = 2;
  stats[0].times_captured = 1;
  stats[4].times_captured = 1;

  const rankings = getPlayerRankings(pawns, players, stats, 2);
  assert.equal(rankings.length, 5);
  assert.equal(rankings[0].seat, 2);
  assert.equal(rankings[0].rank, 1);
  assert.equal(rankings[4].seat, 4);
  assert.equal(rankings[4].rank, 5);

  // Supabase validator accepts valid 5-player output
  const ok = validateMatchResultsInput(rankings);
  assert.equal(ok.valid, true);
  assert.equal(ok.rows.length, 5);

  // Rejects mismatched captures or out-of-range seats
  const badCapture = validateMatchResultsInput(
    rankings.map((r, i) => (i === 0 ? { ...r, captures_made: 9 } : r)),
  );
  assert.equal(badCapture.valid, false);

  const badSeat = validateMatchResultsInput(
    rankings.map((r, i) => (i === 4 ? { ...r, seat: 5 } : r)),
  );
  assert.equal(badSeat.valid, false);

  // Rank 4 & 5 HUD label formatting rules (emoji without numbers, clean initial)
  assert.equal(extractPlayerEmoji('🔥 Zoi #12ab'), '🔥');
  assert.equal(extractPlayerEmoji('1️⃣ Player'), '');
  assert.equal(extractPlayerInitial('🔥 Zoi #12ab'), 'Z');

  // Supabase network / timeout error detection
  assert.equal(isSupabaseNetworkError(new TypeError('fetch failed')), true);
  assert.equal(isSupabaseNetworkError({ message: '', details: 'TypeError: fetch failed' }), true);
  assert.equal(isSupabaseNetworkError(new Error('Operation timed out after 4500ms')), true);
  assert.equal(isSupabaseNetworkError({ code: '23505', message: 'duplicate key value' }), false);
});

test('Centre Home (Gul) completion marks token finished when reaching pos 69', () => {
  const pawns = createInitialPawns();
  const stats = createInitialPlayerStats();
  pawns[0][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[0][1] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[0][3] = { status: 'on-path', pos: 66 };

  // Single die 3 out of [3, 2] is blocked by Lone Token full-total entry rule
  assert.equal(canMovePawn(pawns, 0, 3, 3, [3, 2], [3, 2]), false);

  // Full combined roll of 3 ([1, 2]) finishes cleanly at pos 69 (Centre Home)
  const out = executePawnMove(pawns, stats, 0, 3, 3, [1, 2], [1, 2]);
  assert.equal(out.moved, true);
  assert.equal(out.reachedCenterHome, true);
  assert.equal(pawns[0][3].status, 'finished');
  assert.equal(pawns[0][3].pos, CENTER_HOME_POS);
  assert.equal(out.wonMatch, true);
});

test('2-Token Pair Capture detection, obligation, Coach check, and multi-token penalty', () => {
  const path0 = getPawnPath(0);
  const path1 = getPawnPath(1);

  let targetP0Pos = -1;
  let targetP1Pos = -1;
  for (let i = 15; i < 45; i++) {
    const sp0 = path0[i];
    if ((sp0.c === 2 && sp0.r === 4) || (sp0.c === 0 && sp0.r === 3)) continue;
    const match = path1.findIndex((s) => !s.isHome && s.arm === sp0.arm && s.c === sp0.c && s.r === sp0.r);
    if (match >= 0) {
      targetP0Pos = i;
      targetP1Pos = match;
      break;
    }
  }
  assert.ok(targetP0Pos >= 15 && targetP1Pos >= 0);

  const pawns = createInitialPawns();
  const stats = createInitialPlayerStats();
  // Seat 0 has Pawn 0 at target - 2, Pawn 1 at target - 4; Seat 1 has a 2-token stack at target
  pawns[0][0] = { status: 'on-path', pos: targetP0Pos - 2 };
  pawns[0][1] = { status: 'on-path', pos: targetP0Pos - 4 };
  pawns[0][2] = { status: 'on-path', pos: 6 };
  pawns[1][0] = { status: 'on-path', pos: targetP1Pos };
  pawns[1][1] = { status: 'on-path', pos: targetP1Pos };

  const pairCaps = getPossiblePairCaptures(pawns, 0, [2, 4], [2, 4]);
  assert.ok(pairCaps.length >= 2);

  const ob = evaluateCaptureObligation(pawns, 0, [2, 4], [2, 4]);
  assert.equal(ob.requiredCaptures, 1);
  assert.equal(ob.singleCaptures.length, 0);
  assert.deepEqual(ob.candidatePawns, [0, 1]);

  // Moving Pawn 0 by die 0 (2 steps) or Pawn 1 by die 1 (4 steps) starts the pair capture (no Coach warning)
  assert.equal(isMovePartOfCaptureSequence(pawns, 0, 0, 2, 0, [2, 4], [2, 4]), true);
  assert.equal(isMovePartOfCaptureSequence(pawns, 0, 1, 4, 1, [2, 4], [2, 4]), true);
  // Moving Pawn 2 instead skips the pair capture (triggers Coach warning)
  assert.equal(isMovePartOfCaptureSequence(pawns, 0, 2, 2, 0, [2, 4], [2, 4]), false);

  // If player skips the pair capture (0 captures made), BOTH candidate pawns [0, 1] go back to base
  const penalized = checkCompulsoryCapturePenalties(pawns, stats, 0, ob.requiredCaptures, 0, ob.candidatePawns);
  assert.deepEqual(penalized, [0, 1]);
  assert.equal(pawns[0][0].status, 'home');
  assert.equal(pawns[0][1].status, 'home');
  assert.equal(pawns[0][2].status, 'on-path');
  assert.equal(stats[0].penalties, 2);
});

test('Compulsory-capture quota (a-h): capturableTokens count, 2-quota threshold, final-square combined, mid-turn unlock, safe squares, and winning bypass', () => {
  const path0 = getPawnPath(0);
  const path1 = getPawnPath(1);
  const path2 = getPawnPath(2);

  // Helper to find shared non-safe squares between Seat 0 and Seat 1 / Seat 2
  const findSharedNonSafe = (targetPath: ReturnType<typeof getPawnPath>, minPos = 10, maxPos = 45) => {
    for (let i = minPos; i < maxPos; i++) {
      const sp0 = path0[i];
      if (!sp0 || isSafeSpaceCheck(sp0)) continue;
      const m = targetPath.findIndex((s) => !s.isHome && s.arm === sp0.arm && s.c === sp0.c && s.r === sp0.r);
      if (m >= 0) return { p0: i, other: m };
    }
    return null;
  };
  const isSafeSpaceCheck = (sp: { arm: number; c: number; r: number; isHome?: boolean }) => {
    if (sp.isHome) return true;
    return (sp.c === 2 && sp.r === 4) || (sp.c === 0 && sp.r === 3);
  };

  // Pick two well-separated shared squares A (Seat 1) and B (Seat 2)
  const hitA = findSharedNonSafe(path1, 10, 28);
  assert.ok(hitA);
  const hitB = findSharedNonSafe(path2, hitA.p0 + 7, 45);
  assert.ok(hitB);

  // a) die 6 hits token A, die 5 hits token B: 2 sequential captures playable -> required = 2; taking both = 0 penalty; taking A and skipping B penalizes ONLY B & cancels bonus turn; taking none penalizes [0, 1]
  {
    const pawns = createInitialPawns();
    const stats = createInitialPlayerStats();
    pawns[0][0] = { status: 'on-path', pos: hitA.p0 - 6 };
    pawns[0][1] = { status: 'on-path', pos: hitB.p0 - 5 };
    pawns[0][2] = { status: 'on-path', pos: 2 };
    pawns[1][0] = { status: 'on-path', pos: hitA.other };
    pawns[2][0] = { status: 'on-path', pos: hitB.other };

    const ob = evaluateCaptureObligation(pawns, 0, [6, 5], [6, 5]);
    assert.equal(ob.capturableTokens, 2);
    assert.equal(ob.requiredCaptures, 2);
    assert.deepEqual(ob.candidatePawns, [0, 1]);

    // Capturing A with die 6, then checking mid-turn update with die 5 still hitting B -> required stays 2, pendingSecondCapturePawns = [1]
    const afterA = pawns.map((row) => row.map((p) => ({ ...p })));
    const afterStats = createInitialPlayerStats();
    const outA = executePawnMove(afterA, afterStats, 0, 0, 6, [6, 5], [6, 5]);
    assert.equal(outA.capturedVictims.length, 1);
    const mid = resolveMidTurnCaptureUpdate(
      afterA,
      0,
      [5],
      [6, 5],
      ob.requiredCaptures,
      1,
      ob.candidatePawns,
      [],
      ob.singleCaptures,
    );
    assert.equal(mid.requiredCaptures, 2);
    assert.deepEqual(mid.pendingSecondCapturePawns, [1]);

    // Skipping B penalizes ONLY pawn 1 (pawn 0 stays safe)
    const onlyBPenalized = checkCompulsoryCapturePenalties(
      afterA,
      afterStats,
      0,
      mid.requiredCaptures,
      1,
      mid.candidatePawns,
      mid.midTurnMissedCandidates,
      [0],
      mid.pendingSecondCapturePawns,
    );
    assert.deepEqual(onlyBPenalized, [1]);
    assert.equal(afterA[0][0].status, 'on-path');
    assert.equal(afterA[0][1].status, 'home');

    // Capturing none penalises each candidate [0, 1]
    const penNone = checkCompulsoryCapturePenalties(pawns, stats, 0, ob.requiredCaptures, 0, ob.candidatePawns);
    assert.deepEqual(penNone, [0, 1]);
    assert.equal(pawns[0][0].status, 'home');
    assert.equal(pawns[0][1].status, 'home');
    assert.equal(pawns[0][2].status, 'on-path');

    // End-to-end store check: capturing BOTH A & B incurs zero penalty and earns bonus turn
    const st0 = useGameStore.getState();
    useGameStore.setState({
      players: st0.players.map((p, i) => ({ ...p, isAI: i !== 0, name: i === 0 ? 'QuotaTester' : `Bot ${i + 1}` })),
      prefs: { ...st0.prefs, captureWarningMode: 'off' },
    });
    useGameStore.getState().startLocalMatch(false);
    const bothPawns = createInitialPawns();
    bothPawns[0][0] = { status: 'on-path', pos: hitA.p0 - 6 };
    bothPawns[0][1] = { status: 'on-path', pos: hitB.p0 - 5 };
    bothPawns[0][2] = { status: 'on-path', pos: 2 };
    bothPawns[1][0] = { status: 'on-path', pos: hitA.other };
    bothPawns[2][0] = { status: 'on-path', pos: hitB.other };
    useGameStore.setState({
      pawns: bothPawns,
      playerStats: createInitialPlayerStats(),
      currentPlayer: 0,
      hasRolled: true,
      isRolling: false,
      dice: [6, 5],
      movesAvailable: [6, 5],
      selectedDieIndex: 0,
      userSelectedDie: true,
      turnStartCaptures: [...ob.singleCaptures, ...ob.combinedCaptures],
      turnRequiredCaptures: ob.requiredCaptures,
      turnCapturesMade: 0,
      turnCandidatePawns: ob.candidatePawns,
      turnMidTurnMissedCandidates: [],
      turnPendingSecondCapturePawns: [],
      turnCapturingPawns: [],
      activeModal: null,
    });
    useGameStore.getState().handleLocalPawnTap(0, 0); // captures A using die 6
    assert.equal(useGameStore.getState().turnRequiredCaptures, 2);
    assert.equal(useGameStore.getState().turnCapturesMade, 1);
    assert.deepEqual(useGameStore.getState().turnPendingSecondCapturePawns, [1]);
    useGameStore.getState().handleLocalPawnTap(0, 1); // captures B using die 5
    assert.equal(useGameStore.getState().playerStats[0].penalties, 0);
    assert.equal(useGameStore.getState().pawns[0][0].status, 'on-path');
    assert.equal(useGameStore.getState().pawns[0][1].status, 'on-path');
    assert.equal(useGameStore.getState().extraTurnEarned, true);

    // End-to-end store check: capturing A with die 6 then moving non-capturing pawn 2 with die 5 penalizes ONLY pawn 1 and cancels bonus turn
    const skipPawns = createInitialPawns();
    skipPawns[0][0] = { status: 'on-path', pos: hitA.p0 - 6 };
    skipPawns[0][1] = { status: 'on-path', pos: hitB.p0 - 5 };
    skipPawns[0][2] = { status: 'on-path', pos: 2 };
    skipPawns[1][0] = { status: 'on-path', pos: hitA.other };
    skipPawns[2][0] = { status: 'on-path', pos: hitB.other };
    useGameStore.setState({
      pawns: skipPawns,
      playerStats: createInitialPlayerStats(),
      currentPlayer: 0,
      hasRolled: true,
      isRolling: false,
      dice: [6, 5],
      movesAvailable: [6, 5],
      selectedDieIndex: 0,
      userSelectedDie: true,
      extraTurnEarned: false,
      extraTurnReason: null,
      turnStartCaptures: [...ob.singleCaptures, ...ob.combinedCaptures],
      turnRequiredCaptures: ob.requiredCaptures,
      turnCapturesMade: 0,
      turnCandidatePawns: ob.candidatePawns,
      turnMidTurnMissedCandidates: [],
      turnPendingSecondCapturePawns: [],
      turnCapturingPawns: [],
      activeModal: null,
    });
    useGameStore.getState().handleLocalPawnTap(0, 0); // captures A using die 6
    assert.equal(useGameStore.getState().extraTurnEarned, true);
    useGameStore.getState().handleLocalPawnTap(0, 2); // moves non-capturing pawn 2 using die 5 -> misses 2nd capture
    assert.equal(useGameStore.getState().playerStats[0].penalties, 1);
    assert.equal(useGameStore.getState().pawns[0][0].status, 'on-path'); // Token A stays safe
    assert.equal(useGameStore.getState().pawns[0][1].status, 'home'); // Only Token B penalized
    assert.equal(useGameStore.getState().extraTurnEarned, false); // Bonus turn cancelled
    useGameStore.getState().exitMatchToMenu();
  }

  // b) stack of 2 enemy tokens capturable with one die + another enemy token with the other die -> required = 2
  {
    const pawns = createInitialPawns();
    const stats = createInitialPlayerStats();
    // Friendly pawn 2 already sits at hitA.p0 so pawn 0 landing via +3 gives myCount=2 >= Seat 1's 2-token stack
    pawns[0][0] = { status: 'on-path', pos: hitA.p0 - 3 };
    pawns[0][2] = { status: 'on-path', pos: hitA.p0 };
    pawns[0][1] = { status: 'on-path', pos: hitB.p0 - 5 };
    pawns[1][0] = { status: 'on-path', pos: hitA.other };
    pawns[1][1] = { status: 'on-path', pos: hitA.other };
    pawns[2][0] = { status: 'on-path', pos: hitB.other };

    const ob = evaluateCaptureObligation(pawns, 0, [3, 5], [3, 5]);
    assert.equal(ob.capturableTokens, 3);
    assert.equal(ob.requiredCaptures, 2);
    assert.deepEqual(ob.candidatePawns, [0, 1]);

    // Execute capture #1 (stack of 2), then verify mid-turn keeps required = 2 and penalizes skipped pawn 1
    const cap1 = executePawnMove(pawns, stats, 0, 0, 3, [3, 5], [3, 5]);
    assert.equal(cap1.capturedVictims.length, 2);
    const mid = resolveMidTurnCaptureUpdate(
      pawns,
      0,
      [5],
      [3, 5],
      ob.requiredCaptures,
      1,
      ob.candidatePawns,
      [],
      ob.singleCaptures,
    );
    assert.equal(mid.requiredCaptures, 2);
    const penalized = checkCompulsoryCapturePenalties(
      pawns,
      stats,
      0,
      mid.requiredCaptures,
      1,
      mid.candidatePawns,
      mid.midTurnMissedCandidates,
      [0],
    );
    assert.deepEqual(penalized, [1]);
    assert.equal(pawns[0][0].status, 'on-path');
    assert.equal(pawns[0][1].status, 'home');
  }

  // c) 3 capturable enemy tokens, but only one capture playable (all hits require the same die 3; die 5 hits nothing) -> required = 1
  {
    const pawns = createInitialPawns();
    pawns[0][0] = { status: 'on-path', pos: hitA.p0 - 3 };
    pawns[0][2] = { status: 'on-path', pos: hitA.p0 }; // Enables capturing Seat 1's 2-token stack with die 3
    pawns[0][1] = { status: 'on-path', pos: hitB.p0 - 3 }; // Also requires die 3 (not die 5!) to capture Seat 2's 1 token
    pawns[1][0] = { status: 'on-path', pos: hitA.other };
    pawns[1][1] = { status: 'on-path', pos: hitA.other };
    pawns[2][0] = { status: 'on-path', pos: hitB.other };

    const ob = evaluateCaptureObligation(pawns, 0, [3, 5], [3, 5]);
    assert.equal(ob.capturableTokens, 3);
    assert.equal(ob.requiredCaptures, 1);
  }

  // d) 1 capturable token -> required = 1
  {
    const pawns = createInitialPawns();
    pawns[0][0] = { status: 'on-path', pos: hitA.p0 - 4 };
    pawns[1][0] = { status: 'on-path', pos: hitA.other };

    const ob = evaluateCaptureObligation(pawns, 0, [4, 2], [4, 2]);
    assert.equal(ob.capturableTokens, 1);
    assert.equal(ob.requiredCaptures, 1);
    assert.deepEqual(ob.candidatePawns, [0]);
  }

  // e) combined total capture lands only on the final square (intermediate square alone is NOT a combined capture)
  {
    const pawnsFinalOnly = createInitialPawns();
    pawnsFinalOnly[0][0] = { status: 'on-path', pos: hitA.p0 - 6 }; // Only 1 runner, [2, 4] combined = 6 -> final square hitA.p0
    pawnsFinalOnly[1][0] = { status: 'on-path', pos: hitA.other };
    const obFinal = evaluateCaptureObligation(pawnsFinalOnly, 0, [2, 4], [2, 4]);
    assert.equal(obFinal.singleCaptures.length, 0);
    assert.ok(obFinal.combinedCaptures.length > 0);
    assert.equal(obFinal.capturableTokens, 1);
    assert.equal(obFinal.requiredCaptures, 1);

    // Enemy on intermediate square (pos + 2) only, none on final square (pos + 6):
    // combinedCaptures must be empty and direct combined jump (steps = 6) must NOT capture intermediate enemy
    const pawnsIntermOnly = createInitialPawns();
    pawnsIntermOnly[0][0] = { status: 'on-path', pos: hitA.p0 - 2 };
    pawnsIntermOnly[1][0] = { status: 'on-path', pos: hitA.other };
    const obInterm = evaluateCaptureObligation(pawnsIntermOnly, 0, [2, 4], [2, 4]);
    assert.equal(obInterm.combinedCaptures.length, 0);
    const outDirect = executePawnMove(
      pawnsIntermOnly,
      createInitialPlayerStats(),
      0,
      0,
      6,
      [2, 4],
      [2, 4],
    );
    assert.equal(outDirect.capturedVictims.length, 0);
    assert.equal(pawnsIntermOnly[1][0].status, 'on-path');
  }

  // f) same-token sequential capture (required = 2 from start) and mid-turn unlock from 0 -> 1
  {
    // Part 1: Same pawn 0 can capture other1 with die 3 and then other2 with die 5 -> required = 2 from turn start
    let midPair: { p0A: number; other1: number; other2: number } | null = null;
    for (let i = 10; i < 45; i++) {
      const spA = path0[i];
      const spB = path0[i + 5];
      if (!spA || !spB || isSafeSpaceCheck(spA) || isSafeSpaceCheck(spB)) continue;
      const m1 = path1.findIndex((s) => !s.isHome && s.arm === spA.arm && s.c === spA.c && s.r === spA.r);
      const m2 = path2.findIndex((s) => !s.isHome && s.arm === spB.arm && s.c === spB.c && s.r === spB.r);
      if (m1 >= 0 && m2 >= 0) {
        midPair = { p0A: i, other1: m1, other2: m2 };
        break;
      }
    }
    assert.ok(midPair);
    const pawns = createInitialPawns();
    pawns[0][0] = { status: 'on-path', pos: midPair.p0A - 3 };
    pawns[1][0] = { status: 'on-path', pos: midPair.other1 };
    pawns[2][0] = { status: 'on-path', pos: midPair.other2 };

    const ob = evaluateCaptureObligation(pawns, 0, [3, 5], [3, 5]);
    assert.equal(ob.capturableTokens, 2);
    assert.equal(ob.requiredCaptures, 2);

    const out1 = executePawnMove(pawns, createInitialPlayerStats(), 0, 0, 3, [3, 5], [3, 5]);
    assert.equal(out1.capturedVictims.length, 1);
    const mid = resolveMidTurnCaptureUpdate(
      pawns,
      0,
      [5],
      [3, 5],
      ob.requiredCaptures,
      1,
      ob.candidatePawns,
      [],
      ob.singleCaptures,
    );
    assert.equal(mid.requiredCaptures, 2);
    assert.deepEqual(mid.pendingSecondCapturePawns, [0]);

    // Part 2: 0 -> 1 when a capture is newly opened mid-turn with 0 captures made
    const pawnsZero = createInitialPawns();
    pawnsZero[0][0] = { status: 'on-path', pos: hitA.p0 - 5 };
    pawnsZero[1][0] = { status: 'on-path', pos: hitA.other };
    const midZero = resolveMidTurnCaptureUpdate(pawnsZero, 0, [5], [2, 5], 0, 0, [], [], []);
    assert.equal(midZero.requiredCaptures, 1);
    assert.deepEqual(midZero.candidatePawns, [0]);
  }

  // g) safe-square targets -> required = 0
  {
    const safePos0 = path0.findIndex((s, idx) => idx > 0 && idx < 63 && isSafeSpaceCheck(s));
    assert.ok(safePos0 > 0);
    const safeSpace = path0[safePos0];
    const safePos1 = path1.findIndex((s) => !s.isHome && s.arm === safeSpace.arm && s.c === safeSpace.c && s.r === safeSpace.r);
    assert.ok(safePos1 >= 0);

    const pawns = createInitialPawns();
    pawns[0][0] = { status: 'on-path', pos: safePos0 - 3 };
    pawns[1][0] = { status: 'on-path', pos: safePos1 };
    const ob = evaluateCaptureObligation(pawns, 0, [3, 4], [3, 4]);
    assert.equal(ob.capturableTokens, 0);
    assert.equal(ob.requiredCaptures, 0);
  }

  // h) winning move -> no penalty
  {
    const st0 = useGameStore.getState();
    const vsAiPlayers = st0.players.map((p, i) => ({
      ...p,
      isAI: i !== 0,
      name: i === 0 ? 'WinnerTester' : `Bot ${i + 1}`,
    }));
    useGameStore.setState({
      players: vsAiPlayers,
      prefs: { ...st0.prefs, captureWarningMode: 'first3' },
    });
    useGameStore.getState().startLocalMatch(false);

    const winPawns = createInitialPawns();
    winPawns[0][0] = { status: 'finished', pos: CENTER_HOME_POS };
    winPawns[0][1] = { status: 'finished', pos: CENTER_HOME_POS };
    winPawns[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
    winPawns[0][3] = { status: 'on-path', pos: CENTER_HOME_POS - 1 };
    // Put a decoy Seat 1 target on an unrelated capture square reachable only by a non-winning pawn? No,
    // simulate an active compulsory obligation (turnRequiredCaptures: 1, turnCapturesMade: 0) before winning move
    useGameStore.setState({
      pawns: winPawns,
      playerStats: createInitialPlayerStats(),
      currentPlayer: 0,
      hasRolled: true,
      isRolling: false,
      dice: [1, 2],
      movesAvailable: [1],
      selectedDieIndex: 0,
      userSelectedDie: true,
      turnRequiredCaptures: 1,
      turnCapturesMade: 0,
      turnCandidatePawns: [3],
      turnMidTurnMissedCandidates: [],
      turnCapturingPawns: [],
      activeModal: null,
    });

    useGameStore.getState().handleLocalPawnTap(0, 3);
    const after = useGameStore.getState();
    assert.equal(after.matchOver, true);
    assert.equal(after.winner, 0);
    assert.equal(after.pawns[0][3].status, 'finished');
    assert.equal(after.playerStats[0].penalties, 0);
    after.exitMatchToMenu();
  }
});

test('evaluateRivalryState escalates across normal, heat, and dethrone tiers with Balanced thresholds & Sole-Leader tie guard', () => {
  const pawns = createInitialPawns();

  // Normal early match (16/280=6% vs 13/280=5%)
  pawns[1][0] = { status: 'on-path', pos: 15 };
  pawns[2][0] = { status: 'on-path', pos: 12 };
  const normal = evaluateRivalryState(pawns, -1);
  assert.equal(normal.leaderIdx, 1);
  assert.equal(normal.tier, 'normal');

  // 55% with small lead (<15%) stays 'normal' under Balanced Heat (58% | 35%+15%)
  // Seat 1: 2 finished (140) + pos 14 (15) = 155/280 = 55%; Seat 2: 2 finished (140) = 50% (margin 5%)
  pawns[1][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[1][1] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[1][2] = { status: 'on-path', pos: 14 };
  pawns[2][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[2][1] = { status: 'finished', pos: CENTER_HOME_POS };
  const oldHeatNowNormal = evaluateRivalryState(pawns, -1);
  assert.equal(oldHeatNowNormal.leaderIdx, 1);
  assert.equal(oldHeatNowNormal.leaderPct, 55);
  assert.equal(oldHeatNowNormal.leadMargin, 5);
  assert.equal(oldHeatNowNormal.tier, 'normal');

  // Sole-Leader tie guard: tied at 60% (2 finished + pos 27 = 168/280 = 60%) stays normal with leaderIdx = -1
  pawns[1][2] = { status: 'on-path', pos: 27 };
  pawns[2][2] = { status: 'on-path', pos: 27 };
  const tiedHeat = evaluateRivalryState(pawns, -1);
  assert.equal(tiedHeat.leaderPct, 60);
  assert.equal(tiedHeat.runnerUpPct, 60);
  assert.equal(tiedHeat.leadMargin, 0);
  assert.equal(tiedHeat.leaderIdx, -1);
  assert.equal(tiedHeat.tier, 'normal');

  // Heat via sole leader >= 58% with small lead (60% vs 56%)
  pawns[2][2] = { status: 'on-path', pos: 16 }; // 157/280 = 56%
  const heatByPct = evaluateRivalryState(pawns, -1);
  assert.equal(heatByPct.leaderIdx, 1);
  assert.equal(heatByPct.leaderPct, 60);
  assert.equal(heatByPct.tier, 'heat');

  // Heat via >= 35% with >= 15% lead (and 54% with 22% lead is still 'heat', not 'dethrone')
  pawns[2][0] = { status: 'on-path', pos: 29 };
  pawns[2][1] = { status: 'on-path', pos: 29 };
  pawns[2][2] = { status: 'on-path', pos: 29 }; // 90/280 = 32% (margin 28% -> Dethrone since leaderPct 60 >= 55 && margin >= 22)
  const dethroneByLead = evaluateRivalryState(pawns, -1);
  assert.equal(dethroneByLead.leaderIdx, 1);
  assert.equal(dethroneByLead.tier, 'dethrone');

  // Lower Seat 1 to 54% (140 + 11 = 151/280 = 54%) with 22% lead -> stays 'heat' (needs 55%+ for lead-dethrone)
  pawns[1][2] = { status: 'on-path', pos: 11 };
  const justBelowDethrone = evaluateRivalryState(pawns, -1);
  assert.equal(justBelowDethrone.leaderPct, 54);
  assert.equal(justBelowDethrone.leadMargin, 22);
  assert.equal(justBelowDethrone.tier, 'heat');

  // Dethrone tier via sole leader >= 78% (3 finished = 210 + pos 10 = 221/280 = 79%)
  pawns[1][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[1][1] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[1][2] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[1][3] = { status: 'on-path', pos: 10 };
  const dethrone = evaluateRivalryState(pawns, -1);
  assert.equal(dethrone.leaderIdx, 1);
  assert.equal(dethrone.tier, 'dethrone');
  assert.ok(dethrone.leaderPct >= 78);

  // Sole-Leader tie guard even at 80% === 80%
  pawns[2][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[2][1] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[2][2] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[2][3] = { status: 'on-path', pos: 10 };
  const tiedHigh = evaluateRivalryState(pawns, -1);
  assert.equal(tiedHigh.leaderIdx, -1);
  assert.equal(tiedHigh.leadMargin, 0);
  assert.equal(tiedHigh.tier, 'normal');
});

test('pickBestAIMove prioritizes Leader capture over neutral and Grudge over neutral', () => {
  const path0 = getPawnPath(0);
  const path1 = getPawnPath(1);
  const path2 = getPawnPath(2);

  let capA0 = -1;
  let capA1 = -1;
  let capB0 = -1;
  let capB2 = -1;
  for (let i = 10; i < 40; i++) {
    const sp0 = path0[i];
    if ((sp0.c === 2 && sp0.r === 4) || (sp0.c === 0 && sp0.r === 3)) continue;
    const m1 = path1.findIndex((s) => !s.isHome && s.arm === sp0.arm && s.c === sp0.c && s.r === sp0.r);
    if (m1 >= 0 && capA0 === -1) {
      capA0 = i;
      capA1 = m1;
      continue;
    }
    const m2 = path2.findIndex((s) => !s.isHome && s.arm === sp0.arm && s.c === sp0.c && s.r === sp0.r);
    if (m2 >= 0 && capA0 !== -1 && i > capA0 + 5) {
      capB0 = i;
      capB2 = m2;
      break;
    }
  }
  assert.ok(capA0 >= 10 && capB0 > capA0);

  // Seat 1 is the clear Leader; Seat 2 is behind, yet closer/higher targetPos normally
  const pawns = createInitialPawns();
  pawns[0][0] = { status: 'on-path', pos: capA0 - 3 }; // can capture Seat 1 (Leader) with die 3
  pawns[0][1] = { status: 'on-path', pos: capB0 - 5 }; // can capture Seat 2 (non-leader, higher pos) with die 5
  pawns[1][0] = { status: 'on-path', pos: capA1 };
  pawns[1][1] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[1][2] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[2][0] = { status: 'on-path', pos: capB2 };

  const leaderPick = pickBestAIMove(pawns, 0, [3, 5], [3, 5], {
    personality: 'Rival',
    grudgeTargetIdx: 2,
  });
  assert.ok(leaderPick.move);
  assert.equal(leaderPick.hitsLeader, true);
  assert.equal(leaderPick.move.pawnIdx, 0);

  // If Seat 1 is NOT leader and Seat 3 holds a distant lead with no capture available on Seat 3,
  // Grudge target Seat 2 beats neutral target Seat 1
  const pawnsGrudge = createInitialPawns();
  pawnsGrudge[0][0] = { status: 'on-path', pos: capA0 - 3 }; // can capture Seat 1 (at lower pos)
  pawnsGrudge[0][1] = { status: 'on-path', pos: capB0 - 5 }; // can capture Seat 2 (grudge target)
  pawnsGrudge[1][0] = { status: 'on-path', pos: capA1 };
  pawnsGrudge[2][0] = { status: 'on-path', pos: capB2 };
  pawnsGrudge[3][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawnsGrudge[3][1] = { status: 'finished', pos: CENTER_HOME_POS };
  const grudgePick = pickBestAIMove(pawnsGrudge, 0, [3, 5], [3, 5], {
    personality: 'Strategist',
    grudgeTargetIdx: 2,
  });
  assert.ok(grudgePick.move);
  assert.equal(grudgePick.hitsGrudge, true);
  assert.equal(grudgePick.hitsLeader, false);
  assert.equal(grudgePick.move.pawnIdx, 1);
});

test('3D Character & Animal Tokens preserve Default by default and resolve all 10 human + 10 animal archetypes', () => {
  const defPrefs = getDefaultPreferences();
  assert.equal(defPrefs.tokenStyle, 'default');
  assert.equal(defPrefs.tokenGenderMode, 'auto');

  assert.equal(HUMAN_CHARACTER_TOKENS.length, 10);
  assert.equal(ANIMAL_TOKENS.length, 10);
  assert.equal(MARVEL_HERO_TOKENS.length, 10);
  assert.equal(CHARACTER_TOKENS.length, 30);
  assert.equal(TOKEN_STYLE_OPTIONS[0].value, 'default');
  assert.equal(resolveCharacterId('default', 0), null);
  assert.equal(resolveCharacterId('belly_dancer', 2), 'belly_dancer');
  assert.equal(resolveCharacterId('animal_lion', 1), 'animal_lion');
  assert.equal(resolveCharacterId('hero_iron', 0), 'hero_iron');

  const mix = [0, 1, 2, 3, 4].map((seat) => resolveCharacterId('squad_mix', seat));
  assert.equal(new Set(mix).size, 5);
  assert.equal(mix.every((id) => !isAnimalCharacter(id)), true);

  const animalMix = [0, 1, 2, 3, 4].map((seat) => resolveCharacterId('animal_mix', seat));
  assert.equal(new Set(animalMix).size, 5);
  assert.equal(animalMix.every((id) => isAnimalCharacter(id)), true);

  const strongmanMeta = HUMAN_CHARACTER_TOKENS.find((c) => c.id === 'strongman');
  assert.ok(strongmanMeta && /twin-dumbbell/i.test(strongmanMeta.poseSummary));

  assert.equal(resolveCharacterGender('auto', 'female'), 'girl');
  assert.equal(resolveCharacterGender('auto', 'male'), 'boy');
  assert.equal(resolveCharacterGender('girl', 'male'), 'girl');
  assert.equal(resolveCharacterGender('boy', 'female'), 'boy');
});

test('Own arm includes corner turn square (c=1,r=5) before coloured path and aligns 70-step indices', () => {
  for (let seat = 0; seat < 5; seat++) {
    const path = getPawnPath(seat);
    assert.equal(path.length, 70);
    assert.deepEqual(path[60], { arm: seat, c: 0, r: 3 }); // safe star before coloured path
    assert.deepEqual(path[62], { arm: seat, c: 0, r: 5 });
    assert.deepEqual(path[63], { arm: seat, c: 1, r: 5 }); // outer middle turn square
    assert.deepEqual(path[COLORED_PATH_START_POS], { arm: seat, c: 1, r: 4 }); // 1st coloured square
    assert.deepEqual(path[68], { arm: seat, c: 1, r: 0 }); // 5th coloured square
    assert.equal(path[CENTER_HOME_POS].isHome, true);
  }
});

test('Lone token on safe square [5, 2] requires double-click for combined 7; single click plays 5 and never blocks second die after split', () => {
  const pawns = createInitialPawns();
  const stats = createInitialPlayerStats();
  pawns[0][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[0][1] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[0][2] = { status: 'on-path', pos: 60 }; // safe star before coloured path
  // pawn 3 stays in base so match is ongoing

  // Single tap strictly moves ONLY a single die (never auto-'combined'); double-click executes combined 7
  const tapChoice = resolvePawnTapMove(pawns, 0, 2, [5, 2], [5, 2], 0, false);
  assert.deepEqual(tapChoice, { dieIdx: 1, steps: 2 });
  assert.equal(canMovePawn(pawns, 0, 2, 7, [5, 2], [5, 2]), true);

  // Even if user explicitly plays 2 first (60 -> 62), remaining 5 is NOT blocked by fullTurnRoll (62 -> 67)
  const out2 = executePawnMove(pawns, stats, 0, 2, 2, [5, 2], [5, 2]);
  assert.equal(out2.moved, true);
  assert.equal(pawns[0][2].pos, 62);
  assert.equal(canMovePawn(pawns, 0, 2, 5, [5, 2], [5]), true);
  const out5 = executePawnMove(pawns, stats, 0, 2, 5, [5, 2], [5]);
  assert.equal(out5.moved, true);
  assert.equal(pawns[0][2].pos, 67);
});

test('Gul or Pass prompts ONLY for lone token on full total roll (via double-click combined), auto-passes unplayable split, and skips prompt for multi-token', () => {
  // 1) Lone token inside coloured path (pos 64) with [3, 2] -> single click plays die 3 (never 'combined'), double-click combined 5 reaches Gul (69) & asks Gul/Pass
  const pawnsLoneCol = createInitialPawns();
  pawnsLoneCol[0][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawnsLoneCol[0][1] = { status: 'on-path', pos: 64 };
  const tapSingle = resolvePawnTapMove(pawnsLoneCol, 0, 1, [3, 2], [3, 2], 0, false);
  assert.deepEqual(tapSingle, { dieIdx: 0, steps: 3 });
  assert.equal(canMovePawn(pawnsLoneCol, 0, 1, 5, [3, 2], [3, 2]), true);
  assert.equal(shouldPromptGulChoice(pawnsLoneCol, 0, 5, 'combined', [3, 2]), true);

  // 2) Lone token 3 away from Gul (pos 66) with [3, 5] -> 3 alone cannot Gul when 5 cannot move -> Auto Pass (no moves)
  const pawnsAutoPass = createInitialPawns();
  pawnsAutoPass[0][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawnsAutoPass[0][1] = { status: 'on-path', pos: 66 };
  assert.equal(canAnyPawnMove(pawnsAutoPass, 0, [3, 5], [3, 5]), false);

  // 3) 2 tokens on track (pos 66 + pos 10) with [3, 2] -> single die 3 enters Gul directly WITHOUT Gul/Pass modal
  const pawnsMulti = createInitialPawns();
  pawnsMulti[0][0] = { status: 'on-path', pos: 66 };
  pawnsMulti[0][1] = { status: 'on-path', pos: 10 };
  assert.equal(canMovePawn(pawnsMulti, 0, 0, 3, [3, 2], [3, 2]), true);
  assert.equal(shouldPromptGulChoice(pawnsMulti, 0, 3, 0, [3, 2]), false);
});

test('Classic backgrounds restored, 10 Board Worlds active, and original non-duplicate BGM tracks restored', () => {
  assert.equal(BACKGROUNDS.length, 7);
  assert.deepEqual(
    BACKGROUNDS.map((b) => b.id),
    [
      'none',
      'bg_led_display',
      'bg_wood_table',
      'bg_royal_velvet',
      'bg_marble_hall',
      'bg_neon_cyber',
      'bg_golden_palace',
    ],
  );

  const expectedBoardIds = [
    'classic',
    'jungle',
    'pool',
    'dance',
    'museum',
    'cliff',
    'galaxy',
    'desert',
    'city',
    'volcano',
    'arctic',
    'royal_crown',
  ];
  assert.deepEqual(Object.keys(BOARD_THEMES), expectedBoardIds);
  assert.equal(BOARD_THEMES.royal_crown.gemsOnly, true);
  assert.equal(DICE_STYLES.crown_royal.gemsOnly, true);
  assert.equal(VALID_ENVIRONMENT_IDS.has('studio_dark'), false);
  assert.equal(VALID_ENVIRONMENT_IDS.has('env_jungle'), false);
  assert.equal(VALID_ENVIRONMENT_IDS.has('bg_led_display'), true);
  assert.equal(VALID_ENVIRONMENT_IDS.has('none'), true);
  assert.equal(DEFAULT_ENVIRONMENT_ID, 'none');
  assert.equal(getDefaultPreferences().backgroundId, DEFAULT_ENVIRONMENT_ID);

  // All 10 bundled BGM tracks + Superhero Orchestra + none + custom (13 options total)
  assert.deepEqual(
    MUSIC_TRACKS.map((t) => t.id),
    [
      'none',
      'heroic-cinema',
      'bgm_classic_ludo',
      'bgm_royal_ambience',
      'bgm_modern_beats',
      'bgm_afro_reggaeton',
      'bgm_downtempo',
      'bgm_guitar_v5',
      'bgm_guitar_v9',
      'bgm_latin',
      'bgm_nature',
      'bgm_rap',
      'custom',
    ],
  );
  Object.values(BOARD_THEMES).forEach((theme) => {
    assert.equal(VALID_ENVIRONMENT_IDS.has(theme.bgId), true);
  });
});

test('Per-seat dice styling computes seat face color, 0.72/0.52 shades, and luminance-aware pips', () => {
  // Classic Bright Yellow seat (4) -> dark charcoal pips; Darker seats (Blue 0, Green 2, Red 3) -> crisp white pips
  const yellowPalette = resolveSeatDicePalette(4, false, 'classic');
  assert.equal(yellowPalette.seatHex, getPlayerColor(4, false));
  assert.deepEqual(yellowPalette.faceRgb, hexToRgb('#f1c40f'));
  assert.equal(yellowPalette.pipColor, '#2a2a2a');
  assert.deepEqual(yellowPalette.sideRgb, shadeRgb(yellowPalette.faceRgb, 0.72));
  assert.deepEqual(yellowPalette.bevelRgb, shadeRgb(yellowPalette.faceRgb, 0.52));

  for (const darkSeat of [0, 1, 2, 3]) {
    const pal = resolveSeatDicePalette(darkSeat, false, 'classic');
    assert.equal(pal.pipColor, '#ffffff');
    assert.deepEqual(pal.faceRgb, hexToRgb(getPlayerColor(darkSeat, false)));
  }

  // Tournament Cyan seat (0) & Neon Yellow seat (4) -> dark charcoal pips
  assert.equal(getContrastPipColor(hexToRgb('#00d4ff')), '#2a2a2a');
  assert.equal(getContrastPipColor(hexToRgb('#ccff00')), '#2a2a2a');

  // Themed styles keep signature material dot contrast while tinting border/glow to active seat color
  const neonSeat2 = resolveSeatDicePalette(2, false, 'neon');
  assert.equal(neonSeat2.borderColor, getPlayerColor(2, false));
  assert.equal(neonSeat2.glowColor, getPlayerColor(2, false));
});

test('Natural token locomotion classifies Classic=skid, Cobra=slither, Eagle=fly, Jumpers=jump, and Walkers=walk', () => {
  assert.equal(getTokenLocomotionMode(null), 'skid');
  assert.equal(getTokenLocomotionMode('animal_cobra'), 'slither');
  assert.equal(getTokenLocomotionMode('animal_eagle'), 'fly');

  for (const jumper of ['animal_frog', 'animal_kangaroo', 'gymnast', 'climber_3d'] as const) {
    assert.equal(getTokenLocomotionMode(jumper), 'jump');
  }

  for (const walker of [
    'animal_lion',
    'animal_elephant',
    'animal_horse',
    'animal_wolf',
    'animal_gorilla',
    'animal_rooster',
    'belly_dancer',
    'sprinter_man',
    'model_runway',
    'wrestler',
    'ninja_fighter',
    'skater_3d',
    'breakdancer',
    'strongman',
  ] as const) {
    assert.equal(getTokenLocomotionMode(walker), 'walk');
  }
});

test('Pass & Play keeps AI Classic when Default is selected, and rotates distinct AI styles every match otherwise', () => {
  const players = [
    { isAI: false },
    { isAI: true },
    { isAI: true },
    { isAI: true },
    { isAI: true },
  ];

  // Classic ('default'): AI bots stay Classic too
  const classicOverrides = pickRandomAiSeatTokenOverrides(players, 'default', undefined, createSeededRng(99));
  assert.deepEqual(classicOverrides, {});
  for (const seat of [0, 1, 2, 3, 4]) {
    assert.equal(resolveCharacterId('default', seat, classicOverrides), null);
  }

  // Non-Classic: AI bots pick distinct randomized styles (excluding human style) and change every match
  const match1 = pickRandomAiSeatTokenOverrides(players, 'animal_lion', undefined, createSeededRng(101));
  assert.equal(match1[0], undefined);
  const match1Ids = [1, 2, 3, 4].map((seat) => match1[seat]!);
  assert.equal(new Set(match1Ids).size, 4);
  assert.ok(!match1Ids.includes('animal_lion'), 'AI bots must not duplicate the human player style');

  assert.equal(resolveCharacterId('animal_lion', 0, match1), 'animal_lion');
  assert.equal(resolveCharacterId('animal_lion', 1, match1), match1[1]);

  const match2 = pickRandomAiSeatTokenOverrides(players, 'animal_lion', match1, createSeededRng(202));
  for (const seat of [1, 2, 3, 4]) {
    assert.notEqual(match2[seat], match1[seat], `Seat ${seat} should pick a different style on the next match`);
  }

  // Store-level verification: Default -> Classic AI; Non-Default -> distinct rotating AI; switching back -> Classic AI
  useGameStore.getState().updatePrefs({ tokenStyle: 'default' });
  useGameStore.getState().startLocalMatch(false);
  assert.deepEqual(useGameStore.getState().aiTokenOverrides, {});

  useGameStore.setState({
    progression: unlockSpecificItem(useGameStore.getState().progression, 'tokens', 'sprinter_man'),
  });
  useGameStore.getState().updatePrefs({ tokenStyle: 'sprinter_man' });
  const firstAiMap = { ...useGameStore.getState().aiTokenOverrides };
  assert.ok(Object.keys(firstAiMap).length > 0);

  useGameStore.getState().startLocalMatch(false);
  const secondAiMap = { ...useGameStore.getState().aiTokenOverrides };
  for (const [seatKey, tokenId] of Object.entries(firstAiMap)) {
    assert.notEqual(secondAiMap[Number(seatKey)], tokenId);
  }

  useGameStore.getState().updatePrefs({ tokenStyle: 'default' });
  assert.deepEqual(useGameStore.getState().aiTokenOverrides, {});
  useGameStore.getState().exitMatchToMenu();
});

test('Animal ground shadow spotlight aura draws larger colored glow, crisp sports ring, and direction chevron', () => {
  const ellipses: Array<{ x: number; y: number; rx: number; ry: number }> = [];
  const polys: number[][] = [];
  const fills: unknown[] = [];
  const strokes: unknown[] = [];
  const chain = {
    fill: (arg: unknown) => {
      fills.push(arg);
      return chain;
    },
    stroke: (arg: unknown) => {
      strokes.push(arg);
      return chain;
    },
  };
  const mockGfx = {
    ellipse: (x: number, y: number, rx: number, ry: number) => {
      ellipses.push({ x, y, rx, ry });
      return chain;
    },
    poly: (pts: number[]) => {
      polys.push(pts);
      return chain;
    },
  } as unknown as Parameters<typeof drawAnimalGroundAura>[0];

  drawAnimalGroundAura(mockGfx, 0xe74c3c, 0.72, 0.65, 1, 0, true, 1200, 0, 0);
  // Larger spotlight aura ellipses (>13.8 old disc) + dynamic dark shadow + 3 crisp sports ring strokes
  assert.ok(ellipses.some((e) => e.rx > 18), 'Ground spotlight aura should be larger than old small disc');
  assert.ok(ellipses.some((e) => e.rx >= 16.5 && e.rx <= 19.0), 'Crisp sports player ring should wrap cleanly around animal');
  assert.equal(polys.length, 1, 'Sports ring directional chevron should be drawn');
  assert.ok(fills.length >= 4 && strokes.length >= 4);
});

test('Double-click combined move (handleLocalCombinedMove) spends both dice on any active on-path pawn across multi-token boards', () => {
  const st0 = useGameStore.getState();
  const fiveHumans = st0.players.map((p, i) => ({ ...p, isAI: false, name: `Human ${i + 1}` }));
  useGameStore.setState({ players: fiveHumans });

  const longCombos: Array<[number, number]> = [
    [6, 5],
    [6, 4],
    [5, 5],
    [6, 3],
    [5, 4],
  ];

  for (const [d1, d2] of longCombos) {
    useGameStore.getState().startLocalMatch(false);
    const pawns = createInitialPawns();
    // Multi-token board: 2 pawns active on-path, 2 in home base
    pawns[0][0] = { status: 'on-path', pos: 4 };
    pawns[0][1] = { status: 'on-path', pos: 18 };
    useGameStore.setState({
      pawns,
      currentPlayer: 0,
      hasRolled: true,
      isRolling: false,
      dice: [d1, d2],
      movesAvailable: [d1, d2],
      selectedDieIndex: 0,
    });

    // Double-clicking a 'home' pawn must not combine dice
    useGameStore.getState().handleLocalCombinedMove(0, 2);
    assert.equal(useGameStore.getState().pawns[0][2].status, 'home');
    assert.deepEqual(useGameStore.getState().movesAvailable, [d1, d2]);

    // Double-clicking on-path pawn #1 moves it by full combined steps (9..11) in one sprint
    useGameStore.getState().handleLocalCombinedMove(0, 1);
    assert.equal(useGameStore.getState().pawns[0][1].pos, 18 + d1 + d2);
    assert.equal(useGameStore.getState().movesAvailable.length, 0);
  }

  useGameStore.getState().exitMatchToMenu();
});

test('pickBestAIMove selects combined 9+ step sprints on multi-token boards so AI triggers burnout acceleration and smoke', () => {
  const pawns = createInitialPawns();
  // Multi-token board for Seat 1: all 4 tokens active on track
  pawns[1][0] = { status: 'on-path', pos: 14 };
  pawns[1][1] = { status: 'on-path', pos: 28 };
  pawns[1][2] = { status: 'on-path', pos: 33 };
  pawns[1][3] = { status: 'on-path', pos: 41 };

  const sprint65 = pickBestAIMove(pawns, 1, [6, 5], [6, 5], { personality: 'Strategist' });
  assert.ok(sprint65.move);
  assert.equal(sprint65.move.dieIdx, 'combined');
  assert.equal(sprint65.move.steps, 11);

  const pawns2 = createInitialPawns();
  pawns2[1][0] = { status: 'on-path', pos: 10 };
  pawns2[1][1] = { status: 'on-path', pos: 20 };
  const sprint54 = pickBestAIMove(pawns2, 1, [5, 4], [5, 4], { personality: 'Rival' });
  assert.ok(sprint54.move);
  assert.equal(sprint54.move.dieIdx, 'combined');
  assert.equal(sprint54.move.steps, 9);
});

test('Ad service gates ads until approved SDK is attached, deduplicates preloads, and enforces readiness/timeout/grace', async () => {
  resetAdServiceForTests();
  const prevWindow = (globalThis as { window?: unknown }).window;
  let preloadCount = 0;
  let ready = false;
  let showCalls = 0;
  let rewardedCalls = 0;

  try {
    // 0. Unapproved / missing SDK gates both rewarded and interstitial ads with zero simulated overlay
    delete (globalThis as { window?: unknown }).window;
    assert.equal(isRewardedAdsEnabled(), false);
    assert.equal(isInterstitialAdsEnabled(), false);
    assert.equal(isRewardedAdReady('wish_set'), false);
    assert.equal(isInterstitialAdReady('replay_restart'), false);

    let unapprovedRewardErr = false;
    const unapprovedReward = await showRewardedAd({
      placement: 'wish_set',
      onAdError: () => {
        unapprovedRewardErr = true;
      },
    });
    assert.equal(unapprovedReward.shown, false);
    assert.equal(unapprovedReward.skippedReason, 'not_ready');
    assert.equal(unapprovedRewardErr, true);
    assert.equal(getAdOverlayState(), null);

    // Explicit approved: false on SDK bridge also keeps ads disabled
    (globalThis as { window?: unknown }).window = {
      __LUDO_AD_SDK__: {
        approved: false,
        showRewarded: async () => true,
        showInterstitial: async () => true,
      },
    };
    assert.equal(isRewardedAdsEnabled(), false);
    assert.equal(isInterstitialAdsEnabled(), false);

    // Attach approved SDK bridge
    (globalThis as { window?: unknown }).window = {
      __LUDO_AD_SDK__: {
        preloadInterstitial: async () => {
          preloadCount += 1;
          await new Promise((r) => setTimeout(r, 15));
          ready = true;
        },
        isInterstitialReady: () => ready,
        showInterstitial: async () => {
          showCalls += 1;
          ready = false;
          return true;
        },
        preloadRewarded: async () => undefined,
        isRewardedReady: () => true,
        showRewarded: async () => {
          rewardedCalls += 1;
          return true;
        },
      },
    };
    assert.equal(isRewardedAdsEnabled(), true);
    assert.equal(isInterstitialAdsEnabled(), true);
    // 1. Strict readiness guard skips unready interstitial and triggers background preload without stalling
    let skippedCompleted = false;
    const skippedRes = await showInterstitialAd({
      placement: 'replay_restart',
      onAdComplete: () => {
        skippedCompleted = true;
      },
    });
    assert.equal(skippedRes.shown, false);
    assert.equal(skippedRes.skippedReason, 'not_ready');
    assert.equal(skippedCompleted, true);
    assert.equal(showCalls, 0);

    // 2. Deduplicated preloading (concurrent calls share single SDK preload)
    const p1 = preloadInterstitialAd('replay_restart');
    const p2 = preloadInterstitialAd('replay_restart');
    assert.equal(p1, p2);
    await Promise.all([p1, p2]);
    assert.equal(isInterstitialAdReady('replay_restart'), true);
    assert.ok(preloadCount >= 1);

    // 3. Rewarded ad completes and starts 35s ad-free grace period
    let rewardedCompleted = false;
    const rewardRes = await showRewardedAd({
      placement: 'wish_set',
      onAdComplete: () => {
        rewardedCompleted = true;
      },
    });
    assert.equal(rewardRes.shown, true);
    assert.equal(rewardedCompleted, true);
    assert.equal(rewardedCalls, 1);
    assert.equal(isWithinAdFreeGracePeriod(), true);
    assert.ok(getAdGraceRemainingMs() > 0 && getAdGraceRemainingMs() <= AD_FREE_GRACE_MS);

    // 4. Non-forced interstitial inside 35s grace period skips cleanly via onAdComplete
    let graceCompleted = false;
    const graceRes = await showInterstitialAd({
      placement: 'replay_restart',
      onAdComplete: () => {
        graceCompleted = true;
      },
    });
    assert.equal(graceRes.shown, false);
    assert.equal(graceRes.skippedReason, 'grace_period');
    assert.equal(graceCompleted, true);
    assert.equal(showCalls, 0);

    // 5. Forced interstitial bypasses grace period when ready
    let forceCompleted = false;
    const forceRes = await showInterstitialAd({
      placement: 'timer_resume',
      force: true,
      onAdComplete: () => {
        forceCompleted = true;
      },
    });
    assert.equal(forceRes.shown, true);
    assert.equal(forceCompleted, true);
    assert.equal(showCalls, 1);

    // 6. Timeout safety (mock stalled SDK showInterstitial resolving after timeout)
    ready = true;
    (globalThis as { window?: { __LUDO_AD_SDK__?: unknown } }).window!.__LUDO_AD_SDK__ = {
      isInterstitialReady: () => ready,
      preloadInterstitial: async () => {
        ready = true;
      },
      showInterstitial: () =>
        new Promise<boolean>((resolve) => {
          setTimeout(() => resolve(true), INTERSTITIAL_SHOW_TIMEOUT_MS + 150);
        }),
    };
    let timeoutCallbackCount = 0;
    const timeoutRes = await showInterstitialAd({
      placement: 'replay_restart',
      force: true,
      onAdComplete: () => {
        timeoutCallbackCount += 1;
      },
    });
    assert.equal(timeoutRes.shown, false);
    assert.equal(timeoutRes.skippedReason, 'timeout');
    assert.equal(timeoutCallbackCount, 1);
    // Ensure background preload was triggered cleanly
    await preloadRewardedAd('wish_roll');
  } finally {
    resetAdServiceForTests();
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('Progression locks all 4 categories except starters + equipped items, rotates Daily Rewards, and enforces 24h + 3-ad bonus', () => {
  // Preserve already-equipped custom items on existing saves
  const existingPrefs = {
    ...getDefaultPreferences(),
    tokenStyle: 'animal_lion' as const,
    backgroundId: 'bg_royal_velvet',
    boardThemeId: 'jungle',
    diceStyle: 'gold',
  };
  const prog = createInitialProgression(existingPrefs);
  assert.equal(isItemUnlocked(prog, 'tokens', 'default'), true);
  assert.equal(isItemUnlocked(prog, 'tokens', 'animal_lion'), true);
  assert.equal(isItemUnlocked(prog, 'tokens', 'animal_wolf'), false);
  assert.equal(isItemUnlocked(prog, 'backgrounds', 'bg_royal_velvet'), true);
  assert.equal(isItemUnlocked(prog, 'boardLayouts', 'jungle'), true);
  assert.equal(isItemUnlocked(prog, 'diceLayouts', 'gold'), true);

  // Clean starter-only progression rotates Day 1 Token -> Day 2 Background -> Day 3 Board Layout -> Day 4 Dice Layout
  let state = createInitialProgression(getDefaultPreferences());
  assert.equal(getCategoryUnlockCounts(state, 'tokens').unlocked, 1);
  assert.equal(getCategoryUnlockCounts(state, 'backgrounds').unlocked, 1);
  assert.equal(getCategoryUnlockCounts(state, 'boardLayouts').unlocked, 1);
  assert.equal(getCategoryUnlockCounts(state, 'diceLayouts').unlocked, 1);

  const dayMs = 24 * 60 * 60 * 1000;
  const t0 = 1_700_000_000_000;
  const claimedCategories: string[] = [];

  for (let day = 0; day < 5; day++) {
    const now = t0 + day * (dayMs + 1000);
    const res = claimDailyReward(state, now);
    assert.equal(res.claimed, true);
    assert.ok(res.unlockedItem);
    claimedCategories.push(res.unlockedItem.category);
    state = res.nextState;

    // Immediate second claim inside 24h must be blocked with HH:MM:SS countdown
    const blocked = claimDailyReward(state, now + 5000);
    assert.equal(blocked.claimed, false);
    const status = getDailyRewardStatus(state, now + 5000);
    assert.equal(status.canClaim, false);
    assert.equal(status.formattedCountdown, formatCooldownHHMMSS(status.cooldownRemainingMs));
    assert.match(status.formattedCountdown, /^\d{2}:\d{2}:\d{2}$/);
  }

  assert.deepEqual(claimedCategories, [
    UNLOCK_ROTATION_ORDER[0],
    UNLOCK_ROTATION_ORDER[1],
    UNLOCK_ROTATION_ORDER[2],
    UNLOCK_ROTATION_ORDER[3],
    UNLOCK_ROTATION_ORDER[0],
  ]);

  // 3 bonus-progress ads unlock 1 item in next rotation category (backgrounds)
  const b1 = recordBonusAdProgress(state, t0 + 6 * dayMs);
  assert.equal(b1.unlockedItem, null);
  assert.equal(b1.nextState.bonusAdProgress, 1);
  const b2 = recordBonusAdProgress(b1.nextState, t0 + 6 * dayMs + 1000);
  assert.equal(b2.unlockedItem, null);
  assert.equal(b2.nextState.bonusAdProgress, 2);
  const b3 = recordBonusAdProgress(b2.nextState, t0 + 6 * dayMs + 2000);
  assert.ok(b3.unlockedItem);
  assert.equal(b3.unlockedItem.category, 'backgrounds');
  assert.equal(b3.nextState.bonusAdProgress, 0);

  // Store updatePrefs rejects locked items and accepts unlocked items
  const unlockedLion = unlockSpecificItem(b3.nextState, 'tokens', 'animal_lion', t0 + 7 * dayMs);
  useGameStore.setState({
    progression: unlockedLion,
    prefs: getDefaultPreferences(),
  });
  useGameStore.getState().updatePrefs({ tokenStyle: 'animal_wolf' });
  assert.equal(useGameStore.getState().prefs.tokenStyle, 'default');
  useGameStore.getState().updatePrefs({ tokenStyle: 'animal_lion' });
  assert.equal(useGameStore.getState().prefs.tokenStyle, 'animal_lion');
});

test('Wish flow enforces 4-roll delay, supports changing wish, and locks 1x per match (No More Wish)', () => {
  const st0 = useGameStore.getState();
  const fiveHumans = st0.players.map((p, i) => ({ ...p, isAI: false, name: `Human ${i + 1}` }));
  useGameStore.setState({ players: fiveHumans });
  useGameStore.getState().startLocalMatch(false);

  // Initially no Wish set this match
  assert.equal(useGameStore.getState().wishSetThisMatch[0], false);
  assert.equal(useGameStore.getState().wishRollsRemaining[0], 0);
  assert.equal(useGameStore.getState().wishUsedThisMatch[0], false);

  // Setting Wish [6, 6] sanitizes to [6, 5] and starts 4-roll countdown
  useGameStore.getState().setMatchWish(0, [6, 6]);
  assert.equal(useGameStore.getState().wishSetThisMatch[0], true);
  assert.equal(useGameStore.getState().wishRollsRemaining[0], 4);
  assert.deepEqual(useGameStore.getState().players[0].wish, [6, 5]);

  // Simulate 4 normal rolls decrementing 4 -> 3 -> 2 -> 1 -> 0 (even if useWish=true is attempted early)
  for (let expectedAfter = 3; expectedAfter >= 0; expectedAfter--) {
    useGameStore.setState({
      currentPlayer: 0,
      hasRolled: false,
      isRolling: false,
      isPaused: false,
      adOverlayOpen: false,
      turnAutoPlay: false,
    });
    useGameStore.getState().rollLocalDice(true);
    assert.equal(useGameStore.getState().wishRollsRemaining[0], expectedAfter);
    assert.equal(useGameStore.getState().wishUsedThisMatch[0], false);
  }

  // Changing Wish before rolling resets countdown back to 4
  useGameStore.getState().setMatchWish(0, [4, 2]);
  assert.equal(useGameStore.getState().wishRollsRemaining[0], 4);
  assert.deepEqual(useGameStore.getState().players[0].wish, [4, 2]);

  // Burn 4 rolls down to 0
  for (let i = 0; i < 4; i++) {
    useGameStore.setState({
      currentPlayer: 0,
      hasRolled: false,
      isRolling: false,
      isPaused: false,
      adOverlayOpen: false,
      turnAutoPlay: false,
    });
    useGameStore.getState().rollLocalDice(false);
  }
  assert.equal(useGameStore.getState().wishRollsRemaining[0], 0);

  // At 0 remaining rolls, Roll the Wish grants exact [4, 2] and locks wishUsedThisMatch[0] = true
  useGameStore.setState({
    currentPlayer: 0,
    hasRolled: false,
    isRolling: false,
    isPaused: false,
    adOverlayOpen: false,
    turnAutoPlay: false,
  });
  useGameStore.getState().rollLocalDice(true);
  assert.deepEqual(useGameStore.getState().dice, [4, 2]);
  assert.equal(useGameStore.getState().wishUsedThisMatch[0], true);

  // Subsequent setMatchWish & clearMatchWish are blocked ("✓ No More Wish")
  useGameStore.getState().setMatchWish(0, [3, 1]);
  assert.deepEqual(useGameStore.getState().players[0].wish, [4, 2]);
  useGameStore.getState().clearMatchWish(0);
  assert.equal(useGameStore.getState().wishUsedThisMatch[0], true);

  // Pre-match Wish set on Seat 1 (human) starts match with 4-roll countdown; AI seat ignores wishSet; clearMatchWish works before rolling
  const mixedPlayers = useGameStore.getState().players.map((p, i) => ({
    ...p,
    isAI: i !== 1,
    wish: [6, 1] as [number, number],
    wishSet: i === 1 || i === 0, // Seat 0 is AI so wishSet must be ignored
  }));
  useGameStore.setState({ players: mixedPlayers });
  useGameStore.getState().startLocalMatch(false);
  assert.equal(useGameStore.getState().wishSetThisMatch[0], false);
  assert.equal(useGameStore.getState().wishRollsRemaining[0], 0);
  assert.equal(useGameStore.getState().wishSetThisMatch[1], true);
  assert.equal(useGameStore.getState().wishRollsRemaining[1], 4);
  useGameStore.getState().clearMatchWish(1);
  assert.equal(useGameStore.getState().wishSetThisMatch[1], false);
  assert.equal(useGameStore.getState().wishRollsRemaining[1], 0);

  useGameStore.getState().exitMatchToMenu();
});

test('Local Pause/Resume and 2x Save Token work in Local/VS Bot and are disabled Online', () => {
  const st0 = useGameStore.getState();
  const setupPlayers = st0.players.map((p, i) => ({
    ...p,
    isAI: i !== 1, // Seat 0 is opponent, Seat 1 is human victim
    name: i === 1 ? 'Human Victim' : `Bot ${i + 1}`,
  }));
  useGameStore.setState({ players: setupPlayers });
  useGameStore.getState().startLocalMatch(false);

  // 1. Pause & Resume in Local match
  useGameStore.getState().pauseLocalMatch();
  assert.equal(useGameStore.getState().isPaused, true);
  assert.equal(useGameStore.getState().activeModal, 'paused');
  // Rolling is blocked while paused
  useGameStore.getState().rollLocalDice(false);
  assert.equal(useGameStore.getState().isRolling, false);

  useGameStore.getState().resumeLocalMatch();
  assert.equal(useGameStore.getState().isPaused, false);
  assert.equal(useGameStore.getState().activeModal, null);

  // 2. 2x Save Token protects human pawn from capture twice per match, third capture succeeds
  const p0Path6 = 6; // Global ring cell for Seat 0 pos 6
  const pawns = createInitialPawns();
  pawns[0][0] = { status: 'on-path', pos: p0Path6 - 1 }; // Moves +1 to reach Seat 0 pos 6 (global cell = 6, non-safe)
  const s1Path = Array.from({ length: 64 }, (_, idx) => idx).find((pos) => {
    const testPawns = createInitialPawns();
    testPawns[0][0] = { status: 'on-path', pos: 5 };
    testPawns[1][0] = { status: 'on-path', pos };
    const res = executePawnMove(testPawns, createInitialPlayerStats(), 0, 0, 1, [1, 2], [1, 2]);
    return res.capturedVictims.some((c) => c.playerIdx === 1);
  });
  assert.ok(typeof s1Path === 'number');

  pawns[1][0] = { status: 'on-path', pos: s1Path };
  useGameStore.setState({
    pawns,
    currentPlayer: 0,
    hasRolled: true,
    isRolling: false,
    dice: [1, 2],
    movesAvailable: [1, 2],
    selectedDieIndex: 0,
    userSelectedDie: true,
    saveTokenUsedThisMatch: [0, 0, 0, 0, 0],
  });

  // Make Seat 0 human for direct tap capture
  useGameStore.setState({
    players: useGameStore.getState().players.map((p, i) => (i === 0 ? { ...p, isAI: false } : p)),
  });
  useGameStore.getState().handleLocalPawnTap(0, 0);
  // 1st Capture paused cleanly into Save Token prompt!
  assert.equal(useGameStore.getState().activeModal, 'saveToken');
  assert.equal(useGameStore.getState().pendingSaveToken?.victimSeat, 1);
  assert.equal(useGameStore.getState().pawns[1][0].status, 'on-path');

  // Victim chooses Save Token #1 -> token stays protected on-path, saveTokenUsedThisMatch[1] becomes 1
  useGameStore.getState().resolveSaveToken('save');
  assert.equal(useGameStore.getState().activeModal, null);
  assert.equal(useGameStore.getState().saveTokenUsedThisMatch[1], 1);
  assert.equal(useGameStore.getState().pawns[1][0].status, 'on-path');
  assert.equal(useGameStore.getState().pawns[0][0].pos, 6);

  // 2nd capture on Seat 1 ALSO triggers Save Token (2x per match limit)
  const pawns2 = createInitialPawns();
  pawns2[0][1] = { status: 'on-path', pos: 5 };
  pawns2[1][0] = { status: 'on-path', pos: s1Path };
  useGameStore.setState({
    pawns: pawns2,
    currentPlayer: 0,
    hasRolled: true,
    isRolling: false,
    dice: [1, 2],
    movesAvailable: [1, 2],
    selectedDieIndex: 0,
    userSelectedDie: true,
    turnRequiredCaptures: 1,
    turnCapturesMade: 0,
    turnCandidatePawns: [1],
  });
  useGameStore.getState().handleLocalPawnTap(0, 1);
  assert.equal(useGameStore.getState().activeModal, 'saveToken');
  assert.equal(useGameStore.getState().pendingSaveToken?.victimSeat, 1);

  // Victim chooses Save Token #2 -> token stays protected on-path, saveTokenUsedThisMatch[1] becomes 2
  useGameStore.getState().resolveSaveToken('save');
  assert.equal(useGameStore.getState().activeModal, null);
  assert.equal(useGameStore.getState().saveTokenUsedThisMatch[1], 2);
  assert.equal(useGameStore.getState().pawns[1][0].status, 'on-path');

  // 3rd capture on Seat 1 bypasses Save Token (2x limit spent) and captures immediately
  const pawns3 = createInitialPawns();
  pawns3[0][2] = { status: 'on-path', pos: 5 };
  pawns3[1][0] = { status: 'on-path', pos: s1Path };
  useGameStore.setState({
    pawns: pawns3,
    currentPlayer: 0,
    hasRolled: true,
    isRolling: false,
    dice: [1, 2],
    movesAvailable: [1, 2],
    selectedDieIndex: 0,
    userSelectedDie: true,
    turnRequiredCaptures: 1,
    turnCapturesMade: 0,
    turnCandidatePawns: [2],
  });
  useGameStore.getState().handleLocalPawnTap(0, 2);
  assert.equal(useGameStore.getState().activeModal, null);
  assert.equal(useGameStore.getState().pawns[1][0].status, 'home');

  // Online mode strictly disables pauseLocalMatch
  useGameStore.setState({ isOnline: true, isPaused: false });
  useGameStore.getState().pauseLocalMatch();
  assert.equal(useGameStore.getState().isPaused, false);

  useGameStore.setState({ isOnline: false });
  useGameStore.getState().exitMatchToMenu();
});

test('Missed-Capture Penalty Protection keeps newcomer warning for first 3 matches, grants 2x saves in VS AI & private Online on Match 4+, and excludes Pass & Play', () => {
  // Find Seat 1 pos matching Seat 0 pos 6 (non-safe capture square)
  const s1Path = Array.from({ length: 64 }, (_, idx) => idx).find((pos) => {
    const testPawns = createInitialPawns();
    testPawns[0][0] = { status: 'on-path', pos: 5 };
    testPawns[1][0] = { status: 'on-path', pos };
    const res = executePawnMove(testPawns, createInitialPlayerStats(), 0, 0, 1, [1, 2], [1, 2]);
    return res.capturedVictims.some((c) => c.playerIdx === 1);
  });
  assert.ok(typeof s1Path === 'number');

  const st0 = useGameStore.getState();
  const vsAiPlayers = st0.players.map((p, i) => ({
    ...p,
    isAI: i !== 0,
    name: i === 0 ? 'VeteranHero' : `Bot ${i + 1}`,
  }));
  const passPlayPlayers = st0.players.map((p, i) => ({
    ...p,
    isAI: i >= 2,
    name: i === 0 ? 'VeteranHero' : i === 1 ? 'Friend Two' : `Bot ${i + 1}`,
  }));

  const setupCompulsoryMissState = () => {
    const pawns = createInitialPawns();
    pawns[0][0] = { status: 'on-path', pos: 5 }; // Captures Seat 1 with +1
    pawns[0][1] = { status: 'on-path', pos: 24 }; // Wrong non-capturing token
    pawns[1][0] = { status: 'on-path', pos: s1Path };
    useGameStore.setState({
      pawns,
      playerStats: createInitialPlayerStats(),
      currentPlayer: 0,
      hasRolled: true,
      isRolling: false,
      dice: [1, 3],
      movesAvailable: [1],
      selectedDieIndex: 0,
      userSelectedDie: true,
      turnRequiredCaptures: 1,
      turnCapturesMade: 0,
      turnCandidatePawns: [0],
      turnSecondsLeft: 45,
      turnAutoPlay: false,
      activeModal: null,
      pendingCoachMove: null,
    });
  };

  // 1. First 3 matches (playedCount < 3) keep free 'coachSkip' warning instead of 'penaltySave'
  useGameStore.setState({
    players: vsAiPlayers,
    prefs: { ...st0.prefs, captureWarningMode: 'first3', turnTimerEnabled: true, turnTimerDuration: 60 },
    winStats: { ...st0.winStats, playerMatches: { VeteranHero: 2 } },
  });
  useGameStore.getState().startLocalMatch(false);
  setupCompulsoryMissState();
  useGameStore.getState().handleLocalPawnTap(0, 1);
  assert.equal(useGameStore.getState().activeModal, 'coachSkip');
  useGameStore.getState().setActiveModal(null);

  // 2. Match 4+ (playedCount >= 3) in User vs AI opens 'penaltySave' (2x per match), pauses turn timer, leaves board untouched
  useGameStore.setState({
    winStats: { ...useGameStore.getState().winStats, playerMatches: { VeteranHero: 3 } },
  });
  useGameStore.getState().startLocalMatch(false);
  setupCompulsoryMissState();

  // Save #1
  useGameStore.getState().handleLocalPawnTap(0, 1);
  assert.equal(useGameStore.getState().activeModal, 'penaltySave');
  assert.equal(useGameStore.getState().pawns[0][1].pos, 24);
  assert.deepEqual(useGameStore.getState().movesAvailable, [1]);

  // Local VS AI turn timer must stay paused while penaltySave modal or ad is open
  useGameStore.getState().tickLocalTimer();
  assert.equal(useGameStore.getState().turnSecondsLeft, 45);
  useGameStore.getState().setAdOverlayOpen(true);
  useGameStore.getState().tickLocalTimer();
  assert.equal(useGameStore.getState().turnSecondsLeft, 45);
  useGameStore.getState().setAdOverlayOpen(false);

  useGameStore.getState().resolvePenaltySave('save');
  assert.equal(useGameStore.getState().activeModal, null);
  assert.equal(useGameStore.getState().penaltySaveUsedThisMatch[0], 1);
  assert.equal(useGameStore.getState().pawns[0][0].status, 'on-path');
  assert.equal(useGameStore.getState().pawns[0][1].pos, 24);

  // Save #2
  useGameStore.getState().handleLocalPawnTap(0, 1);
  assert.equal(useGameStore.getState().activeModal, 'penaltySave');
  useGameStore.getState().resolvePenaltySave('save');
  assert.equal(useGameStore.getState().penaltySaveUsedThisMatch[0], 2);

  // Attempt #3 in same match -> limit exhausted, wrong move executes immediately + applies missed-capture penalty
  useGameStore.getState().handleLocalPawnTap(0, 1);
  assert.equal(useGameStore.getState().activeModal, null);
  assert.equal(useGameStore.getState().pawns[0][1].pos, 25);
  assert.equal(useGameStore.getState().pawns[0][0].status, 'home'); // Penalized back to base
  assert.equal(useGameStore.getState().playerStats[0].penalties, 1);

  // 3. Accept Penalty executes wrong move and applies normal penalty
  useGameStore.getState().startLocalMatch(false);
  setupCompulsoryMissState();
  useGameStore.getState().handleLocalPawnTap(0, 1);
  assert.equal(useGameStore.getState().activeModal, 'penaltySave');
  useGameStore.getState().resolvePenaltySave('accept');
  assert.equal(useGameStore.getState().activeModal, null);
  assert.equal(useGameStore.getState().penaltySaveUsedThisMatch[0], 0);
  assert.equal(useGameStore.getState().pawns[0][1].pos, 25);
  assert.equal(useGameStore.getState().pawns[0][0].status, 'home');

  // 4. captureWarningMode 'always' preserves free coachSkip on Match 4+; 'off' disables all warnings
  useGameStore.getState().updatePrefs({ captureWarningMode: 'always' });
  useGameStore.getState().startLocalMatch(false);
  setupCompulsoryMissState();
  useGameStore.getState().handleLocalPawnTap(0, 1);
  assert.equal(useGameStore.getState().activeModal, 'coachSkip');

  useGameStore.getState().updatePrefs({ captureWarningMode: 'off' });
  setupCompulsoryMissState();
  useGameStore.getState().handleLocalPawnTap(0, 1);
  assert.equal(useGameStore.getState().activeModal, null);
  assert.equal(useGameStore.getState().pawns[0][0].status, 'home');

  // 5. Shared-screen Pass & Play (>= 2 humans) on Match 4+ excludes penaltySave
  useGameStore.setState({ players: passPlayPlayers });
  useGameStore.getState().updatePrefs({ captureWarningMode: 'first3' });
  useGameStore.getState().startLocalMatch(false);
  setupCompulsoryMissState();
  useGameStore.getState().handleLocalPawnTap(0, 1);
  assert.equal(useGameStore.getState().activeModal, null);
  assert.equal(useGameStore.getState().pawns[0][0].status, 'home');

  // 6. Online Multiplayer privately intercepts BEFORE move is sent (returns false) and tracks 2x limit per seat
  useGameStore.setState({
    players: vsAiPlayers,
    isOnline: true,
    mySeat: 0,
    penaltySaveUsedThisMatch: [0, 0, 0, 0, 0],
  });
  setupCompulsoryMissState();
  const canSend1 = useGameStore.getState().attemptOnlineMoveWithCoachCheck(1, 1, 0);
  assert.equal(canSend1, false);
  assert.equal(useGameStore.getState().activeModal, 'penaltySave');
  useGameStore.getState().resolvePenaltySave('save');
  assert.equal(useGameStore.getState().penaltySaveUsedThisMatch[0], 1);

  const canSend2 = useGameStore.getState().attemptOnlineMoveWithCoachCheck(1, 1, 0);
  assert.equal(canSend2, false);
  useGameStore.getState().resolvePenaltySave('save');
  assert.equal(useGameStore.getState().penaltySaveUsedThisMatch[0], 2);

  // Exhausted 2/2 -> online move is allowed through cleanly without modal
  const canSend3 = useGameStore.getState().attemptOnlineMoveWithCoachCheck(1, 1, 0);
  assert.equal(canSend3, true);
  assert.equal(useGameStore.getState().activeModal, null);

  useGameStore.setState({ isOnline: false });
  useGameStore.getState().exitMatchToMenu();
});

test('5-seat Grudge helpers, active-seat evaluateRivalryState, and RIVALRY_CALLOUTS', () => {
  const grudges = createEmptyGrudges();
  assert.equal(grudges.length, 5);
  assert.deepEqual(grudges, [null, null, null, null, null]);

  // Seat 4 captures Seat 2 -> Seat 2 holds grudge against Seat 4 for 6 turns
  const res1 = recordCaptureGrudge(grudges, 4, 2);
  assert.equal(res1.revengeHit, false);
  assert.deepEqual(grudges[2], { targetIdx: 4, turnsLeft: 6 });

  // Seat 2 gets revenge on Seat 4 -> returns revengeHit: true, clears Seat 2 grudge, sets Seat 4 grudge
  const res2 = recordCaptureGrudge(grudges, 2, 4);
  assert.equal(res2.revengeHit, true);
  assert.equal(grudges[2], null);
  assert.deepEqual(grudges[4], { targetIdx: 2, turnsLeft: 6 });

  // Decrement 6 times clears Seat 4's grudge
  for (let i = 0; i < 5; i++) {
    decrementSeatGrudge(grudges, 4);
    assert.ok(grudges[4]);
  }
  decrementSeatGrudge(grudges, 4);
  assert.equal(grudges[4], null);

  // evaluateRivalryState respects active mask across 5 seats
  const pawns = createInitialPawns();
  pawns[4][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[4][1] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[4][2] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[1][0] = { status: 'on-path', pos: 20 };
  const withSeat4Active = evaluateRivalryState(pawns, -1, [true, true, true, true, true]);
  assert.equal(withSeat4Active.leaderIdx, 4);
  assert.equal(withSeat4Active.tier, 'dethrone');

  const withSeat4Inactive = evaluateRivalryState(pawns, -1, [true, true, true, true, false]);
  assert.equal(withSeat4Inactive.leaderIdx, 1);

  // RIVALRY_CALLOUTS, sanitizer, index picker, and both overloads
  assert.ok(RIVALRY_CALLOUTS.Strategist.dethrone_alert.length >= 2);
  assert.equal(removeHahahaOnly('Watch out hahaha {target}!'), 'Watch out {target}!');
  const idx = pickRivalryCalloutIndex('Rival', 'leader_hit');
  assert.ok(idx >= 0 && idx < RIVALRY_CALLOUTS.Rival.leader_hit.length);
  const linePos = getRivalryCalloutLine('Strategist', 'dethrone_alert', 'Zoi', 78, 0);
  const lineObj = getRivalryCalloutLine({
    personality: 'Strategist',
    kind: 'dethrone_alert',
    targetName: 'Zoi',
    leaderPct: 78,
    seedIdx: 0,
  });
  assert.equal(linePos, lineObj);
  assert.ok(linePos.includes('Zoi') && linePos.includes('78'));
});

test('Store emits rivalryBanner, deduplicates dethroneAlertedLeaders, and cleans up on reset/destroy', () => {
  const st0 = useGameStore.getState();
  st0.startLocalMatch(false);
  assert.equal(useGameStore.getState().rivalryBanner, null);
  assert.deepEqual(useGameStore.getState().dethroneAlertedLeaders, []);

  // Simulate synced online rivalry event (leader_hit) populating banner + observer reactions
  useGameStore.setState({ isOnline: true, gameStarted: true, matchOver: false });
  useGameStore.getState().playSyncedRivalryEvent({
    kind: 'leader_hit',
    actorSeat: 3,
    targetSeat: 1,
    leaderPct: 62,
    seedIdx: 0,
  });
  const banner = useGameStore.getState().rivalryBanner;
  assert.ok(banner);
  assert.equal(banner.kind, 'leader_hit');
  assert.equal(banner.icon, '🎯');
  assert.ok(banner.title.startsWith('LEADER DETHRONED • '));

  // Verify scene destroy handler cleanup (setSceneHandlers({})) clears transient banner & reactions
  useGameStore.getState().setSceneHandlers({});
  assert.equal(useGameStore.getState().rivalryBanner, null);
  assert.deepEqual(useGameStore.getState().localReactions, {});

  useGameStore.setState({ isOnline: false });
  useGameStore.getState().exitMatchToMenu();
});

test('All 20 Gen-Z dialogue packs contain 10 authentic lines per event with male/female inflection and zero canned laughs', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { AI_EVENT_LINE_COUNT, getAILine } = await import('../src/game/banter');

  assert.equal(AI_EVENT_LINE_COUNT, 10);

  const langs = [
    'en', 'zh', 'hi', 'es', 'fr', 'ar', 'bn', 'pt', 'ru', 'ur',
    'id', 'de', 'ja', 'tr', 'vi', 'ko', 'it', 'fa', 'ta', 'te',
  ];
  const events = [
    'turn', 'roll', 'lucky_roll', 'lucky7', 'capture', 'captured',
    'pawn_home', 'home_stretch', 'penalty', 'win', 'loss', 'banter',
  ] as const;
  const bannedLaugh = /(hahaha|jajaja|هههه|هاهاها|哈哈哈|あはは)/i;

  for (const lang of langs) {
    const filePath = path.resolve(process.cwd(), 'public', 'dialogues', `${lang}.json`);
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    for (const ev of events) {
      const list = parsed[ev];
      assert.ok(Array.isArray(list) && list.length === 10, `${lang}.${ev} must have 10 lines`);
      for (const entry of list) {
        assert.equal(typeof entry.text, 'string');
        assert.ok(entry.text.trim().length > 0, `${lang}.${ev} text must be non-empty`);
        assert.equal(bannedLaugh.test(entry.text), false, `${lang}.${ev} banned laugh in text`);
        if (entry.male) assert.equal(bannedLaugh.test(entry.male), false);
        if (entry.female) assert.equal(bannedLaugh.test(entry.female), false);
      }
    }
  }

  // English fallback pack supports all 12 events x 10 lines and zero banned laughs
  for (const ev of events) {
    const seen = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const line = getAILine('en', ev, i, 'male');
      assert.ok(line.length > 0);
      assert.equal(bannedLaugh.test(line), false);
      seen.add(line);
    }
    assert.equal(seen.size, 10, `en.${ev} must have 10 unique lines`);
  }

  // Gendered entries in Urdu/Arabic/Hindi JSON packs resolve distinctly when male vs female passed
  const urJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public', 'dialogues', 'ur.json'), 'utf8'),
  );
  const genderedIdx = urJson.turn.findIndex((e: any) => e.male && e.female && e.male !== e.female);
  assert.ok(genderedIdx >= 0, 'ur.json turn should contain gendered male/female phrasing');
});

test('Cosmic Guardians tokens support all 10 guardian styles, locomotion modes, Epic Arena Orchestra BGM, portraits, and WebGL shader celebrations', () => {
  // hero_mix resolves 5 distinct Cosmic Guardians across seats 0..4 including Jade Colossus
  const heroMix = [0, 1, 2, 3, 4].map((seat) => resolveCharacterId('hero_mix', seat));
  assert.equal(new Set(heroMix).size, 5);
  assert.deepEqual(heroMix, ['hero_iron', 'hero_spidey', 'hero_cap', 'hero_thor', 'hero_hulk']);
  assert.equal(heroMix.every((id) => isMarvelHeroCharacter(id)), true);

  // Locomotion classification for Cosmic Guardians
  for (const flyer of ['hero_iron', 'hero_thor', 'hero_strange', 'hero_scarlet'] as const) {
    assert.equal(getTokenLocomotionMode(flyer), 'fly');
  }
  assert.equal(getTokenLocomotionMode('hero_spidey'), 'swing');
  assert.equal(getTokenLocomotionMode('hero_hulk'), 'leap');
  for (const walker of ['hero_cap', 'hero_panther', 'hero_widow', 'hero_wolverine'] as const) {
    assert.equal(getTokenLocomotionMode(walker), 'walk');
  }

  // Epic Arena Orchestra BGM track is registered and persists via runSdk
  const arenaTrack = MUSIC_TRACKS.find((t) => t.id === 'heroic-cinema');
  assert.ok(arenaTrack);
  assert.ok(arenaTrack.label.includes('Epic Arena Orchestra'));

  // Ad-unlock progression locks hero_mix and all 10 Marvel heroes initially, and unlocks per-item cleanly
  let prog = createInitialProgression(getDefaultPreferences());
  assert.equal(isItemUnlocked(prog, 'tokens', 'hero_mix'), false);
  for (const h of MARVEL_HERO_TOKENS) {
    assert.equal(isItemUnlocked(prog, 'tokens', h.id), false);
  }
  prog = unlockSpecificItem(prog, 'tokens', 'hero_iron');
  assert.equal(isItemUnlocked(prog, 'tokens', 'hero_iron'), true);
  useGameStore.setState({ progression: prog, prefs: getDefaultPreferences() });
  useGameStore.getState().updatePrefs({ tokenStyle: 'hero_thor' });
  assert.equal(useGameStore.getState().prefs.tokenStyle, 'default');

  // Equipping Marvel hero auto-activates Superhero Orchestra when music is none or classic default
  useGameStore.getState().updatePrefs({ tokenStyle: 'hero_iron' });
  assert.equal(useGameStore.getState().prefs.tokenStyle, 'hero_iron');
  assert.equal(useGameStore.getState().prefs.musicId, 'heroic-cinema');

  // Explicit custom music preference is preserved when switching Marvel hero
  useGameStore.getState().updatePrefs({ musicId: 'bgm_royal_ambience' });
  prog = unlockSpecificItem(prog, 'tokens', 'hero_hulk');
  useGameStore.setState({ progression: prog });
  useGameStore.getState().updatePrefs({ tokenStyle: 'hero_hulk' });
  assert.equal(useGameStore.getState().prefs.musicId, 'bgm_royal_ambience');

  // runSdk.loadPreferences accepts and preserves heroic-cinema
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const mem = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return mem.size;
    },
    clear: () => mem.clear(),
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    key: (idx: number) => Array.from(mem.keys())[idx] ?? null,
    removeItem: (k: string) => mem.delete(k),
    setItem: (k: string, v: string) => mem.set(k, String(v)),
  };
  Object.defineProperty(globalThis, 'localStorage', { value: mockStorage, configurable: true, writable: true });
  try {
    runSdk.savePreferences({ ...getDefaultPreferences(), musicId: 'heroic-cinema', tokenStyle: 'hero_iron' });
    const loadedPrefs = runSdk.loadPreferences();
    assert.equal(loadedPrefs.musicId, 'heroic-cinema');
  } finally {
    if (prevStorage) {
      Object.defineProperty(globalThis, 'localStorage', { value: prevStorage, configurable: true, writable: true });
    } else {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  }

  // Reset musicId back to none and re-equip hero_iron cleanly
  useGameStore.getState().updatePrefs({ tokenStyle: 'default', musicId: 'none' });
  useGameStore.getState().updatePrefs({ tokenStyle: 'hero_iron' });

  // AI opponents stay within Marvel hero pool when human selects a Marvel hero
  const players = [
    { isAI: false },
    { isAI: true },
    { isAI: true },
    { isAI: true },
    { isAI: true },
  ];
  const aiMarvel = pickRandomAiSeatTokenOverrides(players, 'hero_iron', undefined, createSeededRng(42));
  const aiIds = [1, 2, 3, 4].map((s) => aiMarvel[s]!);
  assert.equal(new Set(aiIds).size, 4);
  assert.ok(!aiIds.includes('hero_iron'));
  assert.equal(aiIds.every((id) => isMarvelHeroCharacter(id)), true);

  // Render every Marvel hero + ground aura cleanly against Graphics surface
  let drawOps = 0;
  const chain = {
    lineTo: () => chain,
    fill: () => {
      drawOps++;
      return chain;
    },
    stroke: () => {
      drawOps++;
      return chain;
    },
  };
  const mockGfx = {
    clear: () => chain,
    circle: () => chain,
    ellipse: () => chain,
    rect: () => chain,
    poly: () => chain,
    moveTo: () => chain,
    lineTo: () => chain,
  } as unknown as Parameters<typeof drawCharacterToken>[0]['gfx'];

  for (const h of MARVEL_HERO_TOKENS) {
    drawMarvelHeroGroundAura(mockGfx, h.id, 0x2980b9, 0.72, 0.9, 1, 0, true, 1200, 0, 0);
    drawCharacterToken({
      gfx: mockGfx,
      charId: h.id,
      gender: 'boy',
      colorHex: 0x2980b9,
      nowMs: 1200,
      seatIdx: 0,
      pawnIdx: 0,
      facing: 1,
      dirX: 0.7,
      dirY: 0.7,
      isMovable: true,
      isMoving: true,
      stepFraction: 0.5,
      moveProgress: 0.55,
      travelPhase: 2.1,
      bounce: 2,
      flightLift: 6,
      celebrateProgress: 0.4,
      celebrateKind: 'center_home',
    });
  }
  assert.ok(drawOps > 200);

  // Full-screen Canvas2D hero portraits + Classic/Animal/Human + WebGL shader fallback render cleanly across all 10 heroes
  let canvasOps = 0;
  const mockCtx2d = {
    clearRect: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {},
    rotate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arc: () => {},
    ellipse: () => {},
    rect: () => {},
    fillRect: () => {},
    fill: () => {
      canvasOps++;
    },
    stroke: () => {
      canvasOps++;
    },
    createRadialGradient: () => ({ addColorStop: () => {} }),
    set fillStyle(_v: string) {},
    set strokeStyle(_v: string) {},
    set lineWidth(_v: number) {},
    set lineCap(_v: CanvasLineCap) {},
    set lineJoin(_v: CanvasLineJoin) {},
    set globalAlpha(_v: number) {},
  } as unknown as CanvasRenderingContext2D;

  for (const h of MARVEL_HERO_TOKENS) {
    drawFullScreenTokenCelebration(mockCtx2d, 1280, 720, {
      charId: h.id,
      gender: 'boy',
      colorHex: 0xf1c40f,
      nowMs: 2500,
      celebrateKind: 'center_home',
      intensity: 1,
    });
    renderMarvelHero2DFallback(mockCtx2d, 1280, 720, {
      heroId: h.id,
      elapsedMs: 420,
      surgeStrength: 0.8,
    });
    const uniforms = computeMarvelShaderUniforms(h.id, 1280, 720, 420, 0.8, false);
    assert.equal(uniforms.u_heroIndex, MARVEL_HERO_SHADER_INDEX[h.id].index);
  }
  for (const sampleId of [null, 'animal_lion', 'ninja_fighter'] as const) {
    drawFullScreenTokenCelebration(mockCtx2d, 1280, 720, {
      charId: sampleId,
      gender: 'boy',
      colorHex: 0xf1c40f,
      nowMs: 2500,
      celebrateKind: 'center_home',
      intensity: 1,
    });
  }
  assert.ok(canvasOps > 250);
  assert.ok(MARVEL_VERTEX_SHADER_SRC.includes('gl_Position'));
  assert.ok(MARVEL_FRAGMENT_SHADER_SRC.includes('gl_FragColor'));

  // Physical camera shake is active for Hulk smash impact and strictly 0 under prefers-reduced-motion
  const hulkShake = getHeroCameraShakeOffset('hero_hulk', 40, false);
  assert.ok(Math.abs(hulkShake.x) > 0 || Math.abs(hulkShake.y) > 0);
  assert.deepEqual(getHeroCameraShakeOffset('hero_hulk', 40, true), { x: 0, y: 0, rotDeg: 0 });

  assert.equal(getTokenDisplayBadge('hero_iron').title, 'Sky Blazer');
  assert.equal(getTokenDisplayBadge(null).title, 'Classic Champion');

  useGameStore.getState().startLocalMatch(false);
  useGameStore.getState().triggerTokenCelebration(0, 'center_home');
  const cel = useGameStore.getState().tokenCelebration;
  assert.ok(cel && cel.charId === 'hero_iron' && cel.tokenTitle === 'Sky Blazer');
  useGameStore.getState().clearTokenCelebration();
  assert.equal(useGameStore.getState().tokenCelebration, null);
  useGameStore.getState().exitMatchToMenu();
});

test('Match History persists to localStorage, tolerates corrupt JSON, deduplicates matchKey, computes 5-seat summaries, and clears cleanly', () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const mem = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return mem.size;
    },
    clear: () => mem.clear(),
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    key: (idx: number) => Array.from(mem.keys())[idx] ?? null,
    removeItem: (k: string) => {
      mem.delete(k);
    },
    setItem: (k: string, v: string) => {
      mem.set(k, String(v));
    },
  };

  try {
    // 1. Missing localStorage degrades gracefully
    delete (globalThis as { localStorage?: Storage }).localStorage;
    clearMatchHistory();
    assert.deepEqual(loadMatchHistory(), []);

    // 2. Corrupted JSON falls back cleanly
    (globalThis as { localStorage?: Storage }).localStorage = mockStorage;
    mockStorage.setItem(MATCH_HISTORY_STORAGE_KEY, '{not-valid-json');
    assert.deepEqual(loadMatchHistory(), []);
    mockStorage.setItem(MATCH_HISTORY_STORAGE_KEY, '{"wrong":"shape"}');
    assert.deepEqual(loadMatchHistory(), []);
    clearMatchHistory();

    const basePlayers = cloneDefaultPlayers();
    basePlayers[0].isAI = true;
    basePlayers[1].isAI = false; // First active human seat in local mode -> seat 1

    // 3. Record local match -> resolves personalSeat = 1, deduplicates same matchKey
    const first = recordCompletedMatch({
      matchKey: 'local:g1:1000',
      playedAt: 1000,
      isOnline: false,
      winnerIdx: 1,
      durationSec: 185,
      players: basePlayers,
      activeSeats: [true, true, true, true, true],
      rankings: [
        { rank: 1, seat: 1, badge: '🥇', label: '1st (Winner)', name: basePlayers[1].name, color: basePlayers[1].color, percentage: 100, playerProgress: 100, captures_made: 4, times_captured: 1, penalties: 0 },
        { rank: 2, seat: 0, badge: '🥈', label: '2nd', name: basePlayers[0].name, color: basePlayers[0].color, percentage: 82, playerProgress: 82, captures_made: 2, times_captured: 2, penalties: 1 },
        { rank: 3, seat: 2, badge: '🥉', label: '3rd', name: basePlayers[2].name, color: basePlayers[2].color, percentage: 60, playerProgress: 60, captures_made: 1, times_captured: 2, penalties: 0 },
        { rank: 4, seat: 3, badge: '', label: '4th', name: basePlayers[3].name, color: basePlayers[3].color, percentage: 45, playerProgress: 45, captures_made: 0, times_captured: 1, penalties: 0 },
        { rank: 5, seat: 4, badge: '', label: '5th', name: basePlayers[4].name, color: basePlayers[4].color, percentage: 30, playerProgress: 30, captures_made: 0, times_captured: 1, penalties: 0 },
      ],
    });
    assert.ok(first);
    assert.equal(first.personalSeat, 1);
    assert.equal(first.won, true);
    assert.equal(first.personalCaptures, 4);
    assert.equal(first.personalTimesCaptured, 1);
    assert.equal(first.players.length, 5);

    // Duplicate matchKey must not double-count
    recordCompletedMatch({
      matchKey: 'local:g1:1000',
      playedAt: 1001,
      isOnline: false,
      winnerIdx: 1,
      durationSec: 185,
      players: basePlayers,
    });
    assert.equal(loadMatchHistory().length, 1);

    // 4. Online match with missing/0 duration ignored in minDurationSec
    const second = recordCompletedMatch({
      matchKey: 'online:ROOM5:2000',
      playedAt: 2000,
      isOnline: true,
      mySeat: 3,
      winnerIdx: 0,
      durationSec: 0,
      players: basePlayers,
      rankings: [
        { rank: 1, seat: 0, badge: '🥇', label: '1st (Winner)', name: basePlayers[0].name, color: basePlayers[0].color, percentage: 100, playerProgress: 100, captures_made: 3, times_captured: 0, penalties: 0 },
        { rank: 2, seat: 3, badge: '🥈', label: '2nd', name: basePlayers[3].name, color: basePlayers[3].color, percentage: 88, playerProgress: 88, captures_made: 2, times_captured: 3, penalties: 0 },
        { rank: 3, seat: 1, badge: '🥉', label: '3rd', name: basePlayers[1].name, color: basePlayers[1].color, percentage: 70, playerProgress: 70, captures_made: 1, times_captured: 1, penalties: 0 },
        { rank: 4, seat: 2, badge: '', label: '4th', name: basePlayers[2].name, color: basePlayers[2].color, percentage: 50, playerProgress: 50, captures_made: 0, times_captured: 1, penalties: 0 },
        { rank: 5, seat: 4, badge: '', label: '5th', name: basePlayers[4].name, color: basePlayers[4].color, percentage: 25, playerProgress: 25, captures_made: 0, times_captured: 1, penalties: 0 },
      ],
    });
    assert.ok(second);
    assert.equal(second.personalSeat, 3);
    assert.equal(second.won, false);
    assert.equal(second.durationSec, null);

    // 5. Third match with longer duration
    recordCompletedMatch({
      matchKey: 'local:g3:3000',
      playedAt: 3000,
      isOnline: false,
      winnerIdx: 2,
      durationSec: 420,
      players: basePlayers,
      rankings: [
        { rank: 1, seat: 2, badge: '🥇', label: '1st (Winner)', name: basePlayers[2].name, color: basePlayers[2].color, percentage: 100, playerProgress: 100, captures_made: 5, times_captured: 0, penalties: 0 },
        { rank: 2, seat: 1, badge: '🥈', label: '2nd', name: basePlayers[1].name, color: basePlayers[1].color, percentage: 90, playerProgress: 90, captures_made: 1, times_captured: 2, penalties: 0 },
        { rank: 3, seat: 0, badge: '🥉', label: '3rd', name: basePlayers[0].name, color: basePlayers[0].color, percentage: 70, playerProgress: 70, captures_made: 0, times_captured: 1, penalties: 0 },
        { rank: 4, seat: 3, badge: '', label: '4th', name: basePlayers[3].name, color: basePlayers[3].color, percentage: 40, playerProgress: 40, captures_made: 0, times_captured: 1, penalties: 0 },
        { rank: 5, seat: 4, badge: '', label: '5th', name: basePlayers[4].name, color: basePlayers[4].color, percentage: 15, playerProgress: 15, captures_made: 0, times_captured: 2, penalties: 0 },
      ],
    });

    const list = loadMatchHistory();
    assert.equal(list.length, 3);
    assert.equal(list[0].matchKey, 'local:g3:3000'); // newest-first

    const summary = computeMatchHistorySummary(list);
    assert.equal(summary.totalGames, 3);
    assert.equal(summary.wins, 1);
    assert.equal(summary.losses, 2);
    assert.equal(summary.winRatePct, 33);
    assert.equal(summary.totalCapturesMade, 4 + 2 + 1);
    assert.equal(summary.totalTimesCaptured, 1 + 3 + 2);
    assert.equal(summary.minDurationSec, 185);
    assert.equal(summary.maxDurationSec, 420);

    // 6. Store online match end + resync deduplication
    const startedAtOnline = 555555;
    useGameStore.setState({
      isOnline: true,
      roomCode: 'HIST5',
      mySeat: 4,
      onlineMatchStartedAt: startedAtOnline,
      players: basePlayers,
      playerStats: createInitialPlayerStats(),
      winStats: useGameStore.getState().winStats,
    });
    const onlineRankings = getPlayerRankings(createInitialPawns(), basePlayers, createInitialPlayerStats(), 4);
    useGameStore.getState().applyServerMatchEnded({
      winner: 4,
      rankings: onlineRankings,
      startedAt: startedAtOnline,
      durationSec: 250,
    });
    // Subsequent state resync with matchEnded=true must not double-record
    useGameStore.getState().applyServerRoomUpdate({
      code: 'HIST5',
      started: true,
      matchEnded: true,
      fillBots: true,
      timerConfig: { enabled: true, duration: 90 },
      startedAt: startedAtOnline,
      seats: {},
      match: {
        winner: 4,
        rankings: onlineRankings,
        pawns: createInitialPawns(),
        playerStats: createInitialPlayerStats(),
        currentPlayer: 4,
      },
    });
    const afterOnline = loadMatchHistory();
    assert.equal(afterOnline.length, 4);
    assert.equal(afterOnline[0].matchKey, `online:HIST5:${startedAtOnline}`);
    assert.equal(afterOnline[0].won, true);
    assert.equal(afterOnline[0].personalSeat, 4);

    // 7. Clear history wipes storage
    clearMatchHistory();
    assert.deepEqual(loadMatchHistory(), []);
    assert.equal(mockStorage.getItem(MATCH_HISTORY_STORAGE_KEY), null);
    useGameStore.getState().leaveOnlineRoomLocal();
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  }
});

test('Daily Missions handle deterministic tasks, midnight rollover, progress caps, matchKey deduplication, streak continuity/reset, chest claim, and gem unlocks across 5 seats', () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const mem = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return mem.size;
    },
    clear: () => mem.clear(),
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    key: (idx: number) => Array.from(mem.keys())[idx] ?? null,
    removeItem: (k: string) => {
      mem.delete(k);
    },
    setItem: (k: string, v: string) => {
      mem.set(k, String(v));
    },
  };
  (globalThis as { localStorage?: Storage }).localStorage = mockStorage;

  try {
    // 1. Deterministic 3-task selection & midnight countdown sanity
    const day1 = new Date(2026, 4, 10, 14, 0, 0).getTime();
    const day2 = new Date(2026, 4, 11, 9, 0, 0).getTime();
    const day4 = new Date(2026, 4, 13, 12, 0, 0).getTime();
    const k1 = getLocalDateKey(day1);
    const k2 = getLocalDateKey(day2);
    const tasks1a = pickDailyMissionsForDate(k1);
    const tasks1b = pickDailyMissionsForDate(k1);
    assert.equal(tasks1a.length, 3);
    assert.equal(new Set(tasks1a.map((t) => t.id)).size, 3);
    assert.deepEqual(tasks1a, tasks1b);
    assert.ok(getTimeUntilLocalMidnightMs(day1) > 0);

    // 2. Progress caps at target, chest unlocks only when 3/3 complete, and awards Streak Gems + Bonus Progress
    let prog = createInitialProgression(getDefaultPreferences(), day1);
    assert.equal(prog.dailyMissions.dateKey, k1);
    assert.equal(areAllDailyMissionsComplete(prog, day1), false);

    // Force-test classic + 5-way tasks cleanly with capping (sum = 25 + 25 + 20 = 70)
    prog = {
      ...prog,
      dailyMissions: {
        dateKey: k1,
        claimedAll: false,
        tasks: [
          { id: 'capture', title: 'Capture 2 opponent tokens', emoji: '⚔️', progress: 0, target: 2, gems: 25 },
          { id: 'lucky7', title: 'Roll a Lucky 7', emoji: '✨', progress: 0, target: 1, gems: 25 },
          { id: 'play', title: 'Play 2 matches', emoji: '🎲', progress: 0, target: 2, gems: 20 },
        ],
      },
    };
    prog = recordMissionProgress(prog, 'capture', 5, undefined, day1).nextState;
    assert.equal(prog.dailyMissions.tasks.find((t) => t.id === 'capture')?.progress, 2);
    prog = recordMissionProgress(prog, 'lucky7', 3, undefined, day1).nextState;
    assert.equal(prog.dailyMissions.tasks.find((t) => t.id === 'lucky7')?.progress, 1);

    // Early chest claim before 3/3 fails
    const earlyClaim = claimDailyMissionsChest(prog, day1);
    assert.equal(earlyClaim.claimed, false);

    // Complete final mission via matchKey (and verify duplicate matchKey never double-counts)
    prog = recordMatchEndMissions(prog, 'online:ROOM1:100', false, day1).nextState;
    assert.equal(prog.dailyMissions.tasks.find((t) => t.id === 'play')?.progress, 1);
    prog = recordMatchEndMissions(prog, 'online:ROOM1:100', false, day1).nextState;
    assert.equal(prog.dailyMissions.tasks.find((t) => t.id === 'play')?.progress, 1);
    prog = recordMatchEndMissions(prog, 'local:m2:200', false, day1).nextState;
    assert.equal(prog.dailyMissions.tasks.find((t) => t.id === 'play')?.progress, 2);
    assert.equal(areAllDailyMissionsComplete(prog, day1), true);

    // Day 1 chest: Missions (70) + Base (50) + Day 1 Streak (10) = 130
    const expectedDay1Gems = 70 + BASE_CHEST_GEMS + DAILY_STREAK_STEP_GEMS;
    const claim1 = claimDailyMissionsChest(prog, day1);
    assert.equal(claim1.claimed, true);
    assert.equal(claim1.newStreak, 1);
    assert.equal(claim1.gemsAwarded, expectedDay1Gems);
    assert.equal(claim1.nextState.dailyStreak.count, 1);
    assert.equal(claim1.nextState.dailyStreak.streakCurrency, expectedDay1Gems);
    assert.equal(claim1.nextState.bonusAdProgress, 1);
    assert.equal(claim1.nextState.dailyMissions.claimedAll, true);

    // Double-claim same day blocked
    assert.equal(claimDailyMissionsChest(claim1.nextState, day1).claimed, false);

    // 3. Midnight rollover resets tasks & claimedAll, preserves streak, and consecutive claim increments streak
    const rolledDay2 = refreshDailyMissionsForDate(claim1.nextState, day2);
    assert.equal(rolledDay2.dailyMissions.dateKey, k2);
    assert.equal(rolledDay2.dailyMissions.claimedAll, false);
    assert.ok(rolledDay2.dailyMissions.tasks.every((t) => t.progress === 0));
    assert.equal(rolledDay2.dailyStreak.count, 1);

    // Reload from localStorage at day2 also handles rollover gracefully
    const reloadedDay2 = loadProgression(getDefaultPreferences(), day2);
    assert.equal(reloadedDay2.dailyMissions.dateKey, k2);

    // Complete all tasks on day2 -> streak increments to 2 and bonus is Day 2 * 10 = +20
    const readyDay2: typeof rolledDay2 = {
      ...rolledDay2,
      dailyMissions: {
        ...rolledDay2.dailyMissions,
        tasks: rolledDay2.dailyMissions.tasks.map((t) => ({ ...t, progress: t.target })),
      },
    };
    const previewDay2 = getDailyChestPreview(readyDay2, day2);
    assert.equal(previewDay2.streakBonusGems, 20);
    const claim2 = claimDailyMissionsChest(readyDay2, day2);
    assert.equal(claim2.claimed, true);
    assert.equal(claim2.newStreak, 2);
    assert.equal(claim2.gemsAwarded, previewDay2.totalGems);
    assert.equal(claim2.nextState.dailyStreak.streakCurrency, expectedDay1Gems + previewDay2.totalGems);

    // 4. Skipping day 3 resets streak immediately to 0 upon day4 rollover while preserving saved Gems; claiming starts Day 1 (+10)
    const rolledDay4 = refreshDailyMissionsForDate(claim2.nextState, day4);
    assert.equal(rolledDay4.dailyStreak.count, 0);
    assert.equal(rolledDay4.dailyStreak.streakCurrency, expectedDay1Gems + previewDay2.totalGems);
    const readyDay4: typeof rolledDay4 = {
      ...rolledDay4,
      dailyMissions: {
        ...rolledDay4.dailyMissions,
        tasks: rolledDay4.dailyMissions.tasks.map((t) => ({ ...t, progress: t.target })),
      },
    };
    const claim4 = claimDailyMissionsChest(readyDay4, day4);
    assert.equal(claim4.claimed, true);
    assert.equal(claim4.newStreak, 1);
    assert.equal(claim4.streakBonus, 10);

    // 5. Streak Gems direct unlock across catalog categories
    const gemBalanceBefore = claim4.nextState.dailyStreak.streakCurrency;
    const failExpensive = unlockItemWithGems(
      {
        ...claim4.nextState,
        dailyStreak: { ...claim4.nextState.dailyStreak, streakCurrency: 10 },
      },
      'tokens',
      'hero_iron',
    );
    assert.equal(failExpensive.unlocked, false);
    assert.equal(failExpensive.reason, 'insufficient_gems');

    const ironCost = getItemGemCost('tokens', 'hero_iron');
    assert.equal(ironCost, 95);
    assert.ok(gemBalanceBefore >= ironCost);
    const buyIron = unlockItemWithGems(claim4.nextState, 'tokens', 'hero_iron', day4);
    assert.equal(buyIron.unlocked, true);
    assert.equal(buyIron.cost, ironCost);
    assert.equal(isItemUnlocked(buyIron.nextState, 'tokens', 'hero_iron'), true);
    assert.equal(buyIron.nextState.dailyStreak.streakCurrency, gemBalanceBefore - ironCost);

    // 6. Store-level online 5-seat hooks & resync deduplication (seat 3)
    const nowProg = createInitialProgression(getDefaultPreferences(), Date.now());
    const allFiveTasksProg: typeof nowProg = {
      ...nowProg,
      dailyMissions: {
        ...nowProg.dailyMissions,
        tasks: [
          { id: 'lucky7', title: 'Roll a Lucky 7', emoji: '✨', progress: 0, target: 1, gems: 25 },
          { id: 'capture', title: 'Capture 2 opponent tokens', emoji: '⚔️', progress: 0, target: 2, gems: 25 },
          { id: 'play', title: 'Play 2 matches', emoji: '🎲', progress: 0, target: 2, gems: 20 },
        ],
      },
      dailyStreak: { count: 0, lastCompletedDateKey: null, streakCurrency: 90 },
    };
    const players = cloneDefaultPlayers();
    const prevPawns = createInitialPawns();
    const prevStats = createInitialPlayerStats();
    const nextStats = createInitialPlayerStats();
    nextStats[3].captures_made = 2; // Seat 3 captured 2 opponents

    useGameStore.setState({
      isOnline: true,
      gameStarted: true,
      matchOver: false,
      roomCode: 'MISS5',
      mySeat: 3,
      onlineMatchStartedAt: 777777,
      players,
      pawns: prevPawns,
      playerStats: prevStats,
      progression: allFiveTasksProg,
      lastActionSeq: 10,
    });

    // Online Lucky 7 for seat 3 with duplicate actionSeq must only count once
    useGameStore.getState().applyServerDiceRoll({
      dice: [6, 6],
      player: 3,
      isLucky7: true,
      actionSeq: 11,
    });
    assert.equal(
      useGameStore.getState().progression.dailyMissions.tasks.find((t) => t.id === 'lucky7')?.progress,
      1,
    );

    // Online capture diff for seat 3
    useGameStore.getState().applyServerRoomUpdate({
      code: 'MISS5',
      started: true,
      matchEnded: false,
      fillBots: true,
      timerConfig: { enabled: true, duration: 90 },
      startedAt: 777777,
      seats: {},
      actionSeq: 12,
      match: {
        currentPlayer: 3,
        dice: [3, 4],
        movesAvailable: [],
        hasRolled: true,
        pawns: prevPawns,
        playerStats: nextStats,
      },
    });
    assert.equal(
      useGameStore.getState().progression.dailyMissions.tasks.find((t) => t.id === 'capture')?.progress,
      2,
    );

    // Online match end + subsequent resync must only increment 'play' once
    const onlineRankings = getPlayerRankings(prevPawns, players, nextStats, 3);
    useGameStore.getState().applyServerMatchEnded({
      winner: 3,
      rankings: onlineRankings,
      startedAt: 777777,
      durationSec: 120,
    });
    useGameStore.getState().applyServerRoomUpdate({
      code: 'MISS5',
      started: true,
      matchEnded: true,
      fillBots: true,
      timerConfig: { enabled: true, duration: 90 },
      startedAt: 777777,
      seats: {},
      actionSeq: 13,
      match: {
        winner: 3,
        rankings: onlineRankings,
        pawns: prevPawns,
        playerStats: nextStats,
        currentPlayer: 3,
      },
    });
    assert.equal(
      useGameStore.getState().progression.dailyMissions.tasks.find((t) => t.id === 'play')?.progress,
      1,
    );

    // Store gem unlock equips item directly
    const gemUnlocked = useGameStore
      .getState()
      .unlockItemWithGemsAction('boardLayouts', 'jungle', 'Emerald Jungle', true);
    assert.equal(gemUnlocked, true);
    assert.equal(isItemUnlocked(useGameStore.getState().progression, 'boardLayouts', 'jungle'), true);
    assert.equal(useGameStore.getState().prefs.boardThemeId, 'jungle');

    useGameStore.getState().leaveOnlineRoomLocal();
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  }
});

test('Daily Missions modal backdrop CSS and local gameplay mission tracking + chest claim work end-to-end', () => {
  const appCss = fs.readFileSync(path.resolve(process.cwd(), 'src/styles/app.css'), 'utf8');
  const backdropMatch = /#modals-backdrop\s*\{([^}]+)\}/.exec(appCss);
  assert.ok(backdropMatch, '#modals-backdrop CSS rule must exist in src/styles/app.css');
  assert.match(backdropMatch[1], /position:\s*absolute/i);
  assert.match(backdropMatch[1], /inset:\s*0/i);
  assert.match(backdropMatch[1], /z-index:\s*4000/i);

  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const mem = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return mem.size;
    },
    clear: () => mem.clear(),
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    key: (idx: number) => Array.from(mem.keys())[idx] ?? null,
    removeItem: (k: string) => {
      mem.delete(k);
    },
    setItem: (k: string, v: string) => {
      mem.set(k, String(v));
    },
  };
  (globalThis as { localStorage?: Storage }).localStorage = mockStorage;

  try {
    const nowProg = createInitialProgression(getDefaultPreferences(), Date.now());
    const localTasksProg: typeof nowProg = {
      ...nowProg,
      dailyMissions: {
        ...nowProg.dailyMissions,
        claimedAll: false,
        tasks: [
          { id: 'capture', title: 'Capture 2 opponent tokens', emoji: '⚔️', progress: 0, target: 2, gems: 25 },
          { id: 'center_home', title: 'Move 1 token to Center Home', emoji: '🏠', progress: 0, target: 1, gems: 25 },
          { id: 'win', title: 'Win 1 match', emoji: '🏆', progress: 0, target: 1, gems: 30 },
        ],
      },
      dailyStreak: { count: 0, lastCompletedDateKey: null, streakCurrency: 0 },
    };

    const players = cloneDefaultPlayers();
    const pawns = createInitialPawns();
    // Seat 0 pawn 0 is 3 steps from Center Home (66 -> 69) and pawn 1 captures Seat 1 pawn 0 on step 1
    pawns[0][0] = { status: 'on-path', pos: CENTER_HOME_POS - 3 };
    pawns[0][1] = { status: 'on-path', pos: 0 };
    pawns[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
    pawns[0][3] = { status: 'finished', pos: CENTER_HOME_POS };
    const seat0Path = getPawnPath(0);
    const targetSq = seat0Path[6];
    pawns[0][1] = { status: 'on-path', pos: 5 };
    const seat1Path = getPawnPath(1);
    const seat1Pos = seat1Path.findIndex(
      (c) => c.arm === targetSq.arm && c.c === targetSq.c && c.r === targetSq.r,
    );
    const seat2Path = getPawnPath(2);
    const seat2Pos = seat2Path.findIndex(
      (c) => c.arm === targetSq.arm && c.c === targetSq.c && c.r === targetSq.r,
    );
    assert.ok(seat1Pos >= 0 && seat2Pos >= 0);
    pawns[1][0] = { status: 'on-path', pos: seat1Pos };
    pawns[2][0] = { status: 'on-path', pos: seat2Pos };

    useGameStore.setState({
      screen: 'playing',
      isOnline: false,
      gameStarted: true,
      matchOver: false,
      currentPlayer: 0,
      hasRolled: true,
      isRolling: false,
      turnAutoPlay: false,
      dice: [1, 3],
      movesAvailable: [1, 3],
      selectedDieIndex: 0,
      userSelectedDie: true,
      players,
      pawns,
      playerStats: createInitialPlayerStats(),
      progression: localTasksProg,
      matchId: 'local_missions_e2e',
      matchStartedAt: Date.now() - 10000,
    });

    // Capture 2 stacked opponent tokens on square 1 -> completes 'capture' (2/2) with +25 💎 toast
    useGameStore.getState().handleLocalPawnTap(0, 1);
    assert.equal(
      useGameStore.getState().progression.dailyMissions.tasks.find((t) => t.id === 'capture')?.progress,
      2,
    );
    assert.match(useGameStore.getState().toastText || '', /Mission Complete.*\+25/i);

    // Move pawn 0 by 3 into Center Home -> completes 'center_home' (1/1)
    useGameStore.setState({ selectedDieIndex: 0, userSelectedDie: true });
    useGameStore.getState().handleLocalPawnTap(0, 0);
    assert.equal(
      useGameStore.getState().progression.dailyMissions.tasks.find((t) => t.id === 'center_home')?.progress,
      1,
    );

    // Move remaining pawn into Center Home to win the match -> completes 'win' (1/1)
    const nextPawnsForWin = useGameStore.getState().pawns.map((row) => row.map((p) => ({ ...p })));
    nextPawnsForWin[0][1] = { status: 'on-path', pos: CENTER_HOME_POS - 1 };
    useGameStore.setState({
      currentPlayer: 0,
      hasRolled: true,
      isRolling: false,
      turnAutoPlay: false,
      dice: [1, 3],
      movesAvailable: [1],
      selectedDieIndex: 0,
      userSelectedDie: true,
      pawns: nextPawnsForWin,
    });
    useGameStore.getState().handleLocalPawnTap(0, 1);
    assert.equal(
      useGameStore.getState().progression.dailyMissions.tasks.find((t) => t.id === 'win')?.progress,
      1,
    );

    const claimRes = useGameStore.getState().claimDailyMissionsChestAction();
    assert.equal(claimRes.claimed, true);
    // Sum(25+25+30=80) + Base(50) + Day1(10) = 140
    assert.equal(claimRes.gemsAwarded, 80 + BASE_CHEST_GEMS + DAILY_STREAK_STEP_GEMS);
    assert.equal(claimRes.newStreak, 1);

    useGameStore.getState().exitMatchToMenu();
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  }
});

test('5-Way Daily Missions pool, match-scoped capture3_5way, Streak Day 5+ cap, updated Gem Shop prices, hero_mix_4, Gems-only royal items, and 20-Gem Lucky Wish spend work correctly', () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const mem = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return mem.size;
    },
    clear: () => mem.clear(),
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    key: (idx: number) => Array.from(mem.keys())[idx] ?? null,
    removeItem: (k: string) => {
      mem.delete(k);
    },
    setItem: (k: string, v: string) => {
      mem.set(k, String(v));
    },
  };
  (globalThis as { localStorage?: Storage }).localStorage = mockStorage;

  try {
    // 1. 8-task pool & exact Gem pricing tier verification
    assert.equal(DAILY_MISSION_POOL.length, 8);
    assert.deepEqual(
      DAILY_MISSION_POOL.map((m) => m.id),
      ['win', 'capture', 'lucky7', 'center_home', 'play', 'play_5way', 'capture3_5way', 'top2_5way'],
    );
    assert.equal(getItemGemCost('backgrounds', 'bg_golden_palace'), 60);
    assert.equal(getItemGemCost('diceLayouts', 'neon'), 65);
    assert.equal(getItemGemCost('boardLayouts', 'jungle'), 75);
    assert.equal(getItemGemCost('tokens', 'animal_lion'), 80);
    assert.equal(getItemGemCost('tokens', 'sprinter_man'), 80);
    assert.equal(getItemGemCost('tokens', 'hero_spidey'), 95);
    assert.equal(getItemGemCost('tokens', 'hero_mix_4'), 120);
    assert.equal(getItemGemCost('tokens', 'hero_mix'), 145);
    assert.equal(getItemGemCost('tokens', 'animal_mix'), 145);
    assert.equal(getItemGemCost('tokens', 'squad_mix'), 145);
    assert.equal(getItemGemCost('boardLayouts', 'royal_crown'), 350);
    assert.equal(getItemGemCost('diceLayouts', 'crown_royal'), 350);

    // 2. hero_mix_4 renders 4 distinct Marvel heroes across seats 0..3 and wraps safely for seat 4
    const packSeats = [0, 1, 2, 3, 4].map((s) => resolveCharacterId('hero_mix_4', s));
    assert.equal(new Set(packSeats.slice(0, 4)).size, 4);
    assert.ok(packSeats[4], '5th seat wraps cleanly without null');

    // 3. 5-Way specific missions: play_5way, top2_5way, and match-scoped capture3_5way
    const day5 = new Date(2026, 6, 15, 14, 0, 0).getTime();
    const yesterdayKey = getLocalDateKey(new Date(2026, 6, 14, 14, 0, 0).getTime());
    const todayKey = getLocalDateKey(day5);
    let prog = createInitialProgression(getDefaultPreferences(), day5);
    prog = {
      ...prog,
      dailyMissions: {
        dateKey: todayKey,
        claimedAll: false,
        tasks: [
          { id: 'play_5way', title: 'Play a 5-Way match', emoji: '🎯', progress: 0, target: 1, gems: 25 },
          {
            id: 'capture3_5way',
            title: 'Capture 3 opponent tokens in a 5-Way match',
            emoji: '💥',
            progress: 0,
            target: 3,
            gems: 30,
          },
          { id: 'top2_5way', title: 'Finish Top 2 in a 5-Way match', emoji: '🥈', progress: 0, target: 1, gems: 25 },
        ],
      },
      dailyStreak: { count: 5, lastCompletedDateKey: yesterdayKey, streakCurrency: 0 },
    };

    // 2 captures mid-match -> 2/3, then match ends with only 2 captures -> resets incomplete 2/3 to 0!
    prog = syncMatchScopedMissionProgress(prog, 'capture3_5way', 2, day5).nextState;
    assert.equal(prog.dailyMissions.tasks.find((t) => t.id === 'capture3_5way')?.progress, 2);
    prog = recordMatchEndMissions(
      prog,
      'local:5way_1:100',
      { won: false, is5Way: true, rank: 2, matchCaptures: 2 },
      day5,
    ).nextState;
    assert.equal(prog.dailyMissions.tasks.find((t) => t.id === 'play_5way')?.progress, 1);
    assert.equal(prog.dailyMissions.tasks.find((t) => t.id === 'top2_5way')?.progress, 1);
    assert.equal(prog.dailyMissions.tasks.find((t) => t.id === 'capture3_5way')?.progress, 0);

    // Partial captures also reset cleanly if a fresh match starts without finishing the prior one
    prog = syncMatchScopedMissionProgress(prog, 'capture3_5way', 2, day5).nextState;
    prog = resetIncompleteMatchScopedMissions(prog, day5);
    assert.equal(prog.dailyMissions.tasks.find((t) => t.id === 'capture3_5way')?.progress, 0);

    // 3 captures in a single 5-Way match completes capture3_5way (3/3) and stays completed
    prog = syncMatchScopedMissionProgress(prog, 'capture3_5way', 3, day5).nextState;
    assert.equal(prog.dailyMissions.tasks.find((t) => t.id === 'capture3_5way')?.progress, 3);
    assert.equal(areAllDailyMissionsComplete(prog, day5), true);

    // Streak Day 6 caps bonus at +50 💎 -> 80 (missions) + 50 (base) + 50 (streak cap) = 180 💎
    const chest5 = claimDailyMissionsChest(prog, day5);
    assert.equal(chest5.claimed, true);
    assert.equal(chest5.newStreak, 6);
    assert.equal(chest5.streakBonus, MAX_STREAK_BONUS_GEMS);
    assert.equal(chest5.gemsAwarded, 80 + BASE_CHEST_GEMS + MAX_STREAK_BONUS_GEMS);

    // 4. Royal Crown Board & Dice are Gems-Only: excluded from Free Daily Reward & Bonus Reward rotation
    assert.equal(isGemsOnlyItem('boardLayouts', 'royal_crown'), true);
    assert.equal(isGemsOnlyItem('diceLayouts', 'crown_royal'), true);
    let spinState = createInitialProgression(getDefaultPreferences(), day5);
    for (let i = 0; i < 60; i++) {
      const spin = claimDailyReward(spinState, day5 + i * 25 * 60 * 60 * 1000);
      if (!spin.unlockedItem) break;
      spinState = spin.nextState;
    }
    assert.equal(isItemUnlocked(spinState, 'boardLayouts', 'royal_crown'), false);
    assert.equal(isItemUnlocked(spinState, 'diceLayouts', 'crown_royal'), false);
    assert.equal(getDailyRewardStatus(spinState, day5 + 70 * 25 * 60 * 60 * 1000).allUnlocked, true);

    // Purchase royal_crown exclusively with 350 Gems
    const richState: typeof spinState = {
      ...spinState,
      dailyStreak: { count: 6, lastCompletedDateKey: todayKey, streakCurrency: 400 },
    };
    const buyRoyal = unlockItemWithGems(richState, 'boardLayouts', 'royal_crown', day5);
    assert.equal(buyRoyal.unlocked, true);
    assert.equal(buyRoyal.cost, 350);
    assert.equal(buyRoyal.nextState.dailyStreak.streakCurrency, 50);

    // 5. In-Match Lucky Wish 20-Gem actions (skip cooldown, roll wish, reject when < 20 Gems)
    const wishProg: typeof richState = {
      ...createInitialProgression(getDefaultPreferences(), day5),
      dailyStreak: { count: 1, lastCompletedDateKey: todayKey, streakCurrency: 45 },
    };
    useGameStore.setState({
      isOnline: false,
      gameStarted: true,
      matchOver: false,
      currentPlayer: 0,
      hasRolled: false,
      isRolling: false,
      turnAutoPlay: false,
      players: cloneDefaultPlayers(),
      wishSetThisMatch: [true, false, false, false, false],
      wishRollsRemaining: [3, 0, 0, 0, 0],
      wishUsedThisMatch: [false, false, false, false, false],
      progression: wishProg,
    });

    const skipOk = useGameStore.getState().useGemsForWishAction('skip_cooldown', 0);
    assert.equal(skipOk, true);
    assert.equal(useGameStore.getState().wishRollsRemaining[0], 0);
    assert.equal(useGameStore.getState().progression.dailyStreak.streakCurrency, 45 - WISH_GEM_COST);

    const rollOk = useGameStore.getState().useGemsForWishAction('roll', 0);
    assert.equal(rollOk, true);
    assert.equal(useGameStore.getState().wishUsedThisMatch[0], true);
    assert.equal(useGameStore.getState().progression.dailyStreak.streakCurrency, 5);

    // Only 5 Gems left -> insufficient for another 20-Gem Wish action
    useGameStore.setState({
      wishUsedThisMatch: [false, false, false, false, false],
      wishSetThisMatch: [false, false, false, false, false],
    });
    const lowGemsFail = useGameStore.getState().useGemsForWishAction('set', 0);
    assert.equal(lowGemsFail, false);
    assert.equal(useGameStore.getState().progression.dailyStreak.streakCurrency, 5);

    useGameStore.getState().exitMatchToMenu();
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  }
});

test('Final outside runner with [6, 4] cannot win via single die when others sit in coloured path (64..68)', () => {
  // 1) 3 pawns already inside coloured home path / finished (66, 67, 68), 4th pawn at pos 60 (4 away from 64, 9 from 69)
  const pawnsBlocked = createInitialPawns();
  pawnsBlocked[0][0] = { status: 'on-path', pos: 66 };
  pawnsBlocked[0][1] = { status: 'on-path', pos: 67 };
  pawnsBlocked[0][2] = { status: 'on-path', pos: 68 };
  pawnsBlocked[0][3] = { status: 'on-path', pos: 60 };
  assert.equal(getFinalOutsideRunnerIdx(pawnsBlocked, 0), 3);

  // Rolling [6, 4] (total 10): 60+4=64 and 60+6=66 must BOTH be blocked (would leave a die unspent), 60+10=70 overshoots 69
  assert.equal(canMovePawn(pawnsBlocked, 0, 3, 4, [6, 4], [6, 4]), false);
  assert.equal(canMovePawn(pawnsBlocked, 0, 3, 6, [6, 4], [6, 4]), false);
  assert.equal(canMovePawn(pawnsBlocked, 0, 3, 10, [6, 4], [6, 4]), false);
  assert.equal(canAnyPawnMove(pawnsBlocked, 0, [6, 4], [6, 4]), false);
  assert.equal(getLegalMoves(pawnsBlocked, 0, [6, 4], [6, 4]).length, 0);

  // Same at pos 63 (6 away from Gul 69): single 6 with 4 unspent cannot win!
  pawnsBlocked[0][3] = { status: 'on-path', pos: 63 };
  assert.equal(canMovePawn(pawnsBlocked, 0, 3, 6, [6, 4], [6, 4]), false);
  assert.equal(canAnyPawnMove(pawnsBlocked, 0, [6, 4], [6, 4]), false);

  // 2) At pos 58 with [6, 4] (total 10): single 6 (58->64) is blocked, single click only uses single die 4 (58->62, never 'combined'), while double-click combined 10 (58->68) wins cleanly!
  const pawnsTotal10Inside = createInitialPawns();
  pawnsTotal10Inside[0][0] = { status: 'on-path', pos: 66 };
  pawnsTotal10Inside[0][1] = { status: 'on-path', pos: 67 };
  pawnsTotal10Inside[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
  pawnsTotal10Inside[0][3] = { status: 'on-path', pos: 58 };
  assert.equal(canMovePawn(pawnsTotal10Inside, 0, 3, 6, [6, 4], [6, 4]), false);
  assert.equal(canMovePawn(pawnsTotal10Inside, 0, 3, 10, [6, 4], [6, 4]), true);
  assert.deepEqual(resolvePawnTapMove(pawnsTotal10Inside, 0, 3, [6, 4], [6, 4], 0, false), {
    dieIdx: 1,
    steps: 4,
  });
  const aiPick58 = pickBestAIMove(pawnsTotal10Inside, 0, [6, 4], [6, 4], { personality: 'Strategist' });
  assert.ok(aiPick58.move);
  assert.equal(aiPick58.move.dieIdx, 'combined');
  assert.equal(aiPick58.move.steps, 10);

  // 3) At pos 59 with [6, 4] (total 10): single click never returns 'combined'; at pos 61 with [5, 3] single click returns null (only double-click 8 wins to 69)
  pawnsTotal10Inside[0][3] = { status: 'on-path', pos: 59 };
  assert.equal(canMovePawn(pawnsTotal10Inside, 0, 3, 6, [6, 4], [6, 4]), false);
  assert.equal(canMovePawn(pawnsTotal10Inside, 0, 3, 10, [6, 4], [6, 4]), true);
  assert.notEqual(resolvePawnTapMove(pawnsTotal10Inside, 0, 3, [6, 4], [6, 4], 0, false)?.dieIdx, 'combined');
  pawnsTotal10Inside[0][3] = { status: 'on-path', pos: 61 };
  assert.equal(resolvePawnTapMove(pawnsTotal10Inside, 0, 3, [5, 3], [5, 3], 0, false), null);
  assert.equal(canMovePawn(pawnsTotal10Inside, 0, 3, 8, [5, 3], [5, 3]), true);

  // 4) If an inner coloured-path token CAN legally spend the other die first (65 + 4 = 69 Gul),
  //    then the outside token MUST NOT jump in first with 4; once 4 is spent on 65->69, remaining 6 enters 60->66!
  const pawnsSplitValid = createInitialPawns();
  const stats = createInitialPlayerStats();
  pawnsSplitValid[0][0] = { status: 'on-path', pos: 65 };
  pawnsSplitValid[0][1] = { status: 'on-path', pos: 67 };
  pawnsSplitValid[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
  pawnsSplitValid[0][3] = { status: 'on-path', pos: 60 };
  assert.equal(canMovePawn(pawnsSplitValid, 0, 3, 4, [6, 4], [6, 4]), false);
  assert.equal(canMovePawn(pawnsSplitValid, 0, 3, 6, [6, 4], [6, 4]), false);
  assert.equal(canMovePawn(pawnsSplitValid, 0, 0, 4, [6, 4], [6, 4]), true);
  const outGul = executePawnMove(pawnsSplitValid, stats, 0, 0, 4, [6, 4], [6, 4]);
  assert.equal(outGul.moved, true);
  assert.equal(outGul.wonMatch, false);
  const outWin = executePawnMove(pawnsSplitValid, stats, 0, 3, 6, [6, 4], [6]);
  assert.equal(outWin.moved, true);
  assert.equal(outWin.wonMatch, true);

  // 5) [6, 2] (total 8):
  //    a) Final runner at 61 + [6, 2] -> total 8 enters Gul (69) and wins cleanly
  const pawns62 = createInitialPawns();
  pawns62[0][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns62[0][1] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns62[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns62[0][3] = { status: 'on-path', pos: 61 };
  assert.equal(canMovePawn(pawns62, 0, 3, 8, [6, 2], [6, 2]), true);
  assert.equal(canMovePawn(pawns62, 0, 3, 6, [6, 2], [6, 2]), false);

  //    b) Final runner at 62 with others at [68, 69, 69] + [6, 2]: 62+8=70 overshoots and inner 68 cannot take 2 -> blocked!
  pawns62[0][0] = { status: 'on-path', pos: 68 };
  pawns62[0][3] = { status: 'on-path', pos: 62 };
  assert.equal(canAnyPawnMove(pawns62, 0, [6, 2], [6, 2]), false);

  //    c) Inner token at 67 (takes 2 -> 69 Gul) + final runner at 63 (takes 6 -> 69 Gul): both dice spent -> valid!
  pawns62[0][0] = { status: 'on-path', pos: 67 };
  pawns62[0][3] = { status: 'on-path', pos: 63 };
  assert.equal(canMovePawn(pawns62, 0, 3, 6, [6, 2], [6, 2]), false); // cannot skip 2
  assert.equal(canMovePawn(pawns62, 0, 0, 2, [6, 2], [6, 2]), true);  // spend 2 inside first
});

test('Strict Full-Total ("Poora-Total") Rule for lone active token inside coloured home stretch (64..68)', () => {
  // Exact scenario from specification:
  // Blue has 1 token in Gul (HOME=69), 2 in Base (IN_BASE=-1), and 1 lone active token inside coloured stretch at pos 65 (4 away from 69).
  const pawnsLoneInside = createInitialPawns();
  pawnsLoneInside[0][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawnsLoneInside[0][1] = { status: 'home', pos: -1 };
  pawnsLoneInside[0][2] = { status: 'home', pos: -1 };
  pawnsLoneInside[0][3] = { status: 'on-path', pos: 65 };

  // Roll [2, 3] (sum = 5 -> overshoots 69): moving 2 (65->67) leaves 3 unplayable; moving 3 (65->68) leaves 2 unplayable.
  assert.equal(canMovePawn(pawnsLoneInside, 0, 3, 2, [2, 3], [2, 3]), false);
  assert.equal(canMovePawn(pawnsLoneInside, 0, 3, 3, [2, 3], [2, 3]), false);
  assert.equal(canMovePawn(pawnsLoneInside, 0, 3, 5, [2, 3], [2, 3]), false);
  assert.equal(canAnyPawnMove(pawnsLoneInside, 0, [2, 3], [2, 3]), false);
  assert.equal(getLegalMoves(pawnsLoneInside, 0, [2, 3], [2, 3]).length, 0);

  // Also at pos 68 (1 away from 69) with [1, 4]: moving 1 reaches Gul (69) leaving 4 completely unspent -> blocked!
  pawnsLoneInside[0][3] = { status: 'on-path', pos: 68 };
  assert.equal(canMovePawn(pawnsLoneInside, 0, 3, 1, [1, 4], [1, 4]), false);
  assert.equal(getLegalMoves(pawnsLoneInside, 0, [1, 4], [1, 4]).length, 0);

  // When combined total fits (e.g. pos 65 rolling [2, 2] -> 69), both single-first and combined 4 keep both dice spendable!
  pawnsLoneInside[0][3] = { status: 'on-path', pos: 65 };
  assert.equal(canMovePawn(pawnsLoneInside, 0, 3, 2, [2, 2], [2, 2]), true);
  assert.equal(canMovePawn(pawnsLoneInside, 0, 3, 4, [2, 2], [2, 2]), true);

  // Rolling [6, 3] with Base tokens available:
  // Option A: spend 6 to deploy Base token (pawn 1/2), leaving 3 for pos 65 -> 68
  // Option B: spend 3 on pos 65 -> 68 (or at pos 66 -> 69), leaving 6 to deploy Base token!
  assert.equal(canMovePawn(pawnsLoneInside, 0, 1, 6, [6, 3], [6, 3]), true);
  assert.equal(canMovePawn(pawnsLoneInside, 0, 3, 3, [6, 3], [6, 3]), true);
  assert.ok(getLegalMoves(pawnsLoneInside, 0, [6, 3], [6, 3]).length >= 3);

  pawnsLoneInside[0][3] = { status: 'on-path', pos: 66 };
  assert.equal(canMovePawn(pawnsLoneInside, 0, 3, 3, [6, 3], [6, 3]), true);
  assert.equal(canMovePawn(pawnsLoneInside, 0, 1, 6, [6, 3], [6, 3]), true);

  // If NO tokens remain in Base (all others finished), [6, 3] at pos 65 is blocked because 6 cannot deploy & 65+3 leaves 6 unplayable!
  const pawnsNoBase = createInitialPawns();
  pawnsNoBase[0][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawnsNoBase[0][1] = { status: 'finished', pos: CENTER_HOME_POS };
  pawnsNoBase[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
  pawnsNoBase[0][3] = { status: 'on-path', pos: 65 };
  assert.equal(getLegalMoves(pawnsNoBase, 0, [6, 3], [6, 3]).length, 0);

  // Multi-token boards also obey Universal Complete-Roll ("Poora-Total"):
  // 1) [finished, home, 67, 65] + [2, 3]: moving 65->67 on 2 strands die 3 (blocked!), while 65->68 on 3 (leaving 67+2) and 67->69 on 2 (leaving 65+3) both spend all dice!
  const pawnsMultiActive = createInitialPawns();
  pawnsMultiActive[0][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawnsMultiActive[0][1] = { status: 'home', pos: -1 };
  pawnsMultiActive[0][2] = { status: 'on-path', pos: 67 };
  pawnsMultiActive[0][3] = { status: 'on-path', pos: 65 };
  assert.equal(canMovePawn(pawnsMultiActive, 0, 3, 2, [2, 3], [2, 3]), false);
  assert.equal(canMovePawn(pawnsMultiActive, 0, 3, 3, [2, 3], [2, 3]), true);
  assert.equal(canMovePawn(pawnsMultiActive, 0, 2, 2, [2, 3], [2, 3]), true);

  // 2) Exact scenario: 2 in Base, 1 needing 2 to Gul (pos 67), 1 needing 4 to Gul (pos 65), dice [5, 3]
  //    -> neither 67 nor 65 nor Base can use 5, so 3 on 65 is ALSO blocked -> 0 legal moves -> turn passes!
  const pawnsTwoBaseTwoColored = createInitialPawns();
  pawnsTwoBaseTwoColored[0][0] = { status: 'home', pos: -1 };
  pawnsTwoBaseTwoColored[0][1] = { status: 'home', pos: -1 };
  pawnsTwoBaseTwoColored[0][2] = { status: 'on-path', pos: 67 };
  pawnsTwoBaseTwoColored[0][3] = { status: 'on-path', pos: 65 };
  assert.equal(canMovePawn(pawnsTwoBaseTwoColored, 0, 3, 3, [5, 3], [5, 3]), false);
  assert.equal(canAnyPawnMove(pawnsTwoBaseTwoColored, 0, [5, 3], [5, 3]), false);
  assert.equal(getLegalMoves(pawnsTwoBaseTwoColored, 0, [5, 3], [5, 3]).length, 0);

  // 3) 3 active tokens inside coloured stretch ([home, 67, 67, 68]) rolling [5, 2] -> 2 cannot complete 5 -> 0 legal moves!
  const pawnsThreeColored = createInitialPawns();
  pawnsThreeColored[0][0] = { status: 'home', pos: -1 };
  pawnsThreeColored[0][1] = { status: 'on-path', pos: 67 };
  pawnsThreeColored[0][2] = { status: 'on-path', pos: 67 };
  pawnsThreeColored[0][3] = { status: 'on-path', pos: 68 };
  assert.equal(canMovePawn(pawnsThreeColored, 0, 1, 2, [5, 2], [5, 2]), false);
  assert.equal(canAnyPawnMove(pawnsThreeColored, 0, [5, 2], [5, 2]), false);
  assert.equal(getLegalMoves(pawnsThreeColored, 0, [5, 2], [5, 2]).length, 0);

  // 4) [home, home, 68, 61] rolling [5, 3] -> single dies blocked on 61, combined 8 (61 -> 69) remains legal!
  const pawns61And68 = createInitialPawns();
  pawns61And68[0][0] = { status: 'home', pos: -1 };
  pawns61And68[0][1] = { status: 'home', pos: -1 };
  pawns61And68[0][2] = { status: 'on-path', pos: 68 };
  pawns61And68[0][3] = { status: 'on-path', pos: 61 };
  assert.equal(canAnyPawnMove(pawns61And68, 0, [5, 3], [5, 3]), true);
  assert.ok(getLegalMoves(pawns61And68, 0, [5, 3], [5, 3]).some((m) => m.pawnIdx === 3 && m.dieIdx === 'combined' && m.steps === 8));
});

test('100% Device-Only Adaptive AI: safe JSON parsing, local learning, online isolation, bounded scoring, and NO/YES Clear Storage flows', () => {
  // 1. Source isolation check: aiAdaptiveProfile.ts code must NEVER reference Supabase, fetch, or sockets
  const moduleSrc = fs
    .readFileSync(path.resolve(process.cwd(), 'src/state/aiAdaptiveProfile.ts'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.equal(/supabase/i.test(moduleSrc), false);
  assert.equal(/\bfetch\s*\(/i.test(moduleSrc), false);
  assert.equal(/socket\.io|multiplayerClient/i.test(moduleSrc), false);

  // 2. Numeric clamping & malformed data sanitization
  const clamped = sanitizeAiAdaptiveProfile({
    skillLevel: 9999,
    aggression: -5,
    riskTolerance: Infinity,
    captureRate: Number.NaN,
    safePlayRate: 2.5,
    gamesPlayed: 4,
    winsAgainstAi: 99,
    wishHabits: {
      recentPairs: [[6, 6], [7, -2], [3, 4]],
      totalWishesSet: -10,
    },
  });
  assert.equal(clamped.skillLevel, 100);
  assert.equal(clamped.aggression, 0);
  assert.equal(clamped.riskTolerance, 0.5);
  assert.equal(clamped.captureRate, 0.25);
  assert.equal(clamped.safePlayRate, 1);
  assert.equal(clamped.winsAgainstAi, 4);
  assert.deepEqual(clamped.wishHabits.recentPairs, [
    [6, 5],
    [6, 1],
    [3, 4],
  ]);

  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const mem = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return mem.size;
    },
    clear: () => mem.clear(),
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    removeItem: (k: string) => {
      mem.delete(k);
    },
    setItem: (k: string, v: string) => {
      mem.set(k, String(v));
    },
  };
  (globalThis as { localStorage?: Storage }).localStorage = mockStorage;

  try {
    // Corrupted JSON never throws
    mem.set(AI_ADAPTIVE_PROFILE_KEY, '{corrupt_json');
    assert.equal(loadAiAdaptiveProfile().skillLevel, createDefaultAiAdaptiveProfile().skillLevel);

    // 3. Gradual offline learning updates profile & marker; online calls strictly no-op
    mem.clear();
    const initial = saveAiAdaptiveProfile(createDefaultAiAdaptiveProfile(1000));
    assert.equal(hasAiAdaptiveTrainedFile(), true);
    assert.ok(loadAiAdaptiveMarker());

    const onlineIgnoredMove = recordHumanMoveObservation(
      { capturedCount: 2, landedSafeOrStack: true, landedExposed: false, enteredColoredOrHome: true },
      true,
      2000,
    );
    assert.equal(onlineIgnoredMove, null);
    assert.equal(loadAiAdaptiveProfile().humanMovesObserved, 0);

    const onlineIgnoredWish = recordHumanWishHabit([4, 3], true, 2500);
    assert.equal(onlineIgnoredWish, null);

    const onlineIgnoredMatch = recordLocalMatchOutcomeAgainstAi(
      { won: true, humanCaptures: 4, humanTimesCaptured: 0, hasAiOpponents: true, isOnline: true },
      3000,
    );
    assert.equal(onlineIgnoredMatch, null);

    // Local human aggressive play + Lucky 7 wish + win vs AI
    const afterMove = recordHumanMoveObservation(
      { capturedCount: 1, landedSafeOrStack: false, landedExposed: false, enteredColoredOrHome: true },
      false,
      4000,
    );
    assert.ok(afterMove && afterMove.humanMovesObserved === 1);
    assert.ok(afterMove.skillLevel > initial.skillLevel);

    const afterWish = recordHumanWishHabit([4, 3], false, 5000);
    assert.ok(afterWish && afterWish.wishHabits.lucky7WishCount === 1);

    const afterWin = recordLocalMatchOutcomeAgainstAi(
      { won: true, humanCaptures: 3, humanTimesCaptured: 1, hasAiOpponents: true, isOnline: false },
      6000,
    );
    assert.ok(afterWin && afterWin.gamesPlayed === 1 && afterWin.winsAgainstAi === 1);

    // 4. Bounded tactical modifiers never break legality or compulsory captures
    const mods = computeAdaptiveAiModifiers(afterWin!);
    assert.ok(mods.ambushWeight >= -35 && mods.ambushWeight <= 45);
    assert.ok(mods.safetyWeight >= -30 && mods.safetyWeight <= 45);
    assert.ok(mods.exposurePenalty >= -25 && mods.exposurePenalty <= 45);
    assert.ok(mods.roadblockBonus >= -20 && mods.roadblockBonus <= 40);
    assert.ok(mods.sprintBonus >= -15 && mods.sprintBonus <= 25);

    const extremeModPick = pickBestAIMove(createInitialPawns(), 0, [6, 2], [6, 2], {
      personality: 'Strategist',
      adaptiveModifiers: {
        ambushWeight: 9999,
        safetyWeight: -9999,
        exposurePenalty: 9999,
        roadblockBonus: 9999,
        sprintBonus: -9999,
      },
    });
    assert.ok(extremeModPick.move);
    assert.equal(extremeModPick.move.steps, 6);

    // 5. Clear Storage NO ("No, Keep AI Trained File"): clears non-AI keys, keeps AI trained file intact
    for (const key of NON_AI_APP_STORAGE_KEYS) {
      mem.set(key, JSON.stringify({ dummy: true }));
    }
    const skillBeforeNo = loadAiAdaptiveProfile().skillLevel;
    const noRes = useGameStore.getState().clearAppStorageSafeAction(false);
    assert.equal(noRes.keptAiProfile, true);
    for (const key of NON_AI_APP_STORAGE_KEYS) {
      assert.equal(mem.has(key), false, `Expected non-AI key ${key} to be deleted`);
    }
    assert.equal(mem.has(AI_ADAPTIVE_PROFILE_KEY), true);
    assert.equal(mem.has(AI_ADAPTIVE_MARKER_KEY), true);
    assert.equal(loadAiAdaptiveProfile().skillLevel, skillBeforeNo);
    assert.equal(useGameStore.getState().aiAdaptiveProfile.gamesPlayed, 1);

    // Direct helper clearStorageKeepingAiProfile also protects AI keys even if passed explicitly
    mem.set(NON_AI_APP_STORAGE_KEYS[0], '1');
    const guardedNo = clearStorageKeepingAiProfile([
      NON_AI_APP_STORAGE_KEYS[0],
      AI_ADAPTIVE_PROFILE_KEY,
      AI_ADAPTIVE_MARKER_KEY,
    ]);
    assert.equal(guardedNo.keptAiProfile, true);
    assert.equal(mem.has(NON_AI_APP_STORAGE_KEYS[0]), false);
    assert.equal(mem.has(AI_ADAPTIVE_PROFILE_KEY), true);

    // 6. Clear Storage YES ("Yes, Delete All"): deletes non-AI + AI profile and initializes fresh default
    mem.set(NON_AI_APP_STORAGE_KEYS[0], '1');
    const yesRes = useGameStore.getState().clearAppStorageSafeAction(true);
    assert.equal(yesRes.keptAiProfile, false);
    assert.match(yesRes.message, /learn again from scratch/i);
    assert.equal(mem.has(NON_AI_APP_STORAGE_KEYS[0]), false);
    assert.equal(yesRes.profile.gamesPlayed, 0);
    assert.equal(yesRes.profile.skillLevel, 35);
    assert.equal(useGameStore.getState().aiAdaptiveProfile.gamesPlayed, 0);

    const directYes = clearAllStorageIncludingAiProfile();
    assert.equal(directYes.keptAiProfile, false);
    assert.equal(directYes.profile.humanMovesObserved, 0);
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  }
});

test('Compliance: Banner ad slot requires loaded banner, Adaptive AI ignores unrevealed Wishes, and Guide texts match rules/UI', () => {
  const prevWindow = (globalThis as { window?: { __LUDO_AD_SDK__?: unknown } }).window;
  try {
    // 1. Banner ad slot only active when real banner has loaded (not when only rewarded/interstitial attached)
    (globalThis as { window?: { __LUDO_AD_SDK__?: unknown } }).window = {
      __LUDO_AD_SDK__: {
        approved: true,
        showInterstitial: () => true,
        showRewarded: () => true,
      },
    };
    assert.equal(isBannerAdLoaded('hud_banner'), false);

    (globalThis as { window?: { __LUDO_AD_SDK__?: unknown } }).window = {
      __LUDO_AD_SDK__: {
        approved: true,
        bannerLoaded: true,
      },
    };
    assert.equal(isBannerAdLoaded('hud_banner'), true);

    (globalThis as { window?: { __LUDO_AD_SDK__?: unknown } }).window = {
      __LUDO_AD_SDK__: {
        approved: false,
        bannerLoaded: true,
      },
    };
    assert.equal(isBannerAdLoaded('hud_banner'), false);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
    resetAdServiceForTests();
  }

  // 2. Adaptive AI must NOT read human unrevealed Wish numbers during setMatchWish; only after Wish is rolled
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return mem.size;
    },
    clear: () => mem.clear(),
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    key: (idx: number) => Array.from(mem.keys())[idx] ?? null,
    removeItem: (k: string) => {
      mem.delete(k);
    },
    setItem: (k: string, v: string) => {
      mem.set(k, String(v));
    },
  };
  try {
    useGameStore.getState().clearAppStorageSafeAction(true);
    const st0 = useGameStore.getState();
    const soloPlayers = st0.players.map((p, i) => ({
      ...p,
      isAI: i !== 0,
      wishSet: false,
      wish: [1, 2] as [number, number],
    }));
    useGameStore.setState({ players: soloPlayers });
    useGameStore.getState().startLocalMatch(false);

    // Human sets an unrevealed Wish [6, 4]: AI must NOT record wishHabits yet
    useGameStore.getState().setMatchWish(0, [6, 4]);
    assert.equal(useGameStore.getState().aiAdaptiveProfile.wishHabits.totalWishesSet, 0);
    assert.equal(useGameStore.getState().aiAdaptiveProfile.wishHabits.recentPairs.length, 0);
    assert.equal(loadAiAdaptiveProfile().wishHabits.totalWishesSet, 0);

    // Advance countdown to 0 and roll the Wish -> now AI may record the revealed Wish [6, 4]
    useGameStore.setState({
      currentPlayer: 0,
      hasRolled: false,
      isRolling: false,
      isPaused: false,
      adOverlayOpen: false,
      turnAutoPlay: false,
      wishRollsRemaining: [0, 0, 0, 0, 0],
    });
    useGameStore.getState().rollLocalDice(true);
    assert.equal(useGameStore.getState().aiAdaptiveProfile.wishHabits.totalWishesSet, 1);
    assert.equal(useGameStore.getState().aiAdaptiveProfile.wishHabits.highSumWishCount, 1);
    assert.equal(loadAiAdaptiveProfile().wishHabits.totalWishesSet, 1);
    assert.equal(loadAiAdaptiveProfile().wishHabits.recentPairs.length, 1);
    useGameStore.getState().exitMatchToMenu();
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  }

  // 3. Guide cards & translations checks (Final Rules v2 alignment)
  const step1 = HOW_TO_PLAY_CARDS.find((c) => c.id === 'step-1');
  const step4 = HOW_TO_PLAY_CARDS.find((c) => c.id === 'step-4');
  const step5 = HOW_TO_PLAY_CARDS.find((c) => c.id === 'step-5');
  const guide1 = HOW_TO_PLAY_CARDS.find((c) => c.id === 'guide-1');
  const guide2 = HOW_TO_PLAY_CARDS.find((c) => c.id === 'guide-2');
  const guide4 = HOW_TO_PLAY_CARDS.find((c) => c.id === 'guide-4');
  const guide6 = HOW_TO_PLAY_CARDS.find((c) => c.id === 'guide-6');
  const guide7 = HOW_TO_PLAY_CARDS.find((c) => c.id === 'guide-7');
  const guide8 = HOW_TO_PLAY_CARDS.find((c) => c.id === 'guide-8');
  const guide10 = HOW_TO_PLAY_CARDS.find((c) => c.id === 'guide-10');
  const guide11 = HOW_TO_PLAY_CARDS.find((c) => c.id === 'guide-11');
  const guide13 = HOW_TO_PLAY_CARDS.find((c) => c.id === 'guide-13');
  const guide14 = HOW_TO_PLAY_CARDS.find((c) => c.id === 'guide-14');
  assert.ok(step1 && step4 && step5 && guide1 && guide2 && guide4 && guide6 && guide7 && guide8 && guide10 && guide11 && guide13 && guide14);
  assert.equal(HOW_TO_PLAY_CARDS.filter((c) => c.section === 'rules').length, 14);
  assert.ok(TRANSLATIONS.en.tab_rules.includes('1–14'));
  assert.ok(TRANSLATIONS.en.start_tourney.toLowerCase().includes('coming soon'));
  assert.ok(TRANSLATIONS.en.step1_desc.includes('0 required') && TRANSLATIONS.en.step1_desc.includes('2 required'));
  assert.ok(TRANSLATIONS.en.step5_desc.includes('58%') && TRANSLATIONS.en.step5_desc.includes('78%'));
  assert.ok(step5.desc.includes('58%') && step5.desc.includes('78%') && step5.bullets?.[0]?.includes('35%') && step5.bullets?.[1]?.includes('22%'));
  assert.ok(step4.bullets?.[1]?.includes('1, 2, or 3+ active tokens') && guide1.desc.includes('1, 2, or 3+ active tokens'));
  assert.ok(guide2.title.includes('Complete-Roll Rule') && guide2.bullets?.[1]?.includes('1, 2, or 3+ active tokens'));
  assert.ok(!/temporary (ally|truce)/i.test(TRANSLATIONS.en.step5_desc));
  assert.ok(TRANSLATIONS.en.guide3_title.startsWith('6. '));
  assert.ok(guide4.desc.includes('ONE bonus turn per capturing move') && guide4.desc.includes('Save Your Token'));
  assert.ok(guide6.desc.includes('exposed 3rd token') && guide6.desc.includes('NO bonus turn'));
  assert.ok(TRANSLATIONS.en.guide3_desc.includes('Pair') && TRANSLATIONS.en.guide3_desc.includes('auto-captures'));
  assert.ok(TRANSLATIONS.en.guide7_b1.includes('whether 2 or 3+ enemy tokens') && TRANSLATIONS.en.guide7_b1.includes('capped at 2'));
  assert.ok(TRANSLATIONS.en.guide7_b3.includes('skipped capture #2') && TRANSLATIONS.en.guide7_b3.includes('cancels any bonus turn'));
  for (const lang of Object.keys(TRANSLATIONS) as Array<keyof typeof TRANSLATIONS>) {
    assert.ok(TRANSLATIONS[lang].step1_desc && TRANSLATIONS[lang].step1_desc.length > 20, `Missing step1_desc in ${lang}`);
    assert.ok(TRANSLATIONS[lang].step4_b2 && TRANSLATIONS[lang].step4_b2.length > 20, `Missing step4_b2 in ${lang}`);
    assert.ok(TRANSLATIONS[lang].guide1_desc && TRANSLATIONS[lang].guide1_desc.length > 20, `Missing guide1_desc in ${lang}`);
    assert.ok(TRANSLATIONS[lang].guide2_title && TRANSLATIONS[lang].guide2_title.length > 5, `Missing guide2_title in ${lang}`);
    assert.ok(TRANSLATIONS[lang].guide2_b2 && TRANSLATIONS[lang].guide2_b2.length > 20, `Missing guide2_b2 in ${lang}`);
    assert.ok(TRANSLATIONS[lang].guide2_b3 && TRANSLATIONS[lang].guide2_b3.length > 20, `Missing guide2_b3 in ${lang}`);
    assert.ok(TRANSLATIONS[lang].step5_desc && TRANSLATIONS[lang].step5_desc.length > 20, `Missing step5_desc in ${lang}`);
    const hasBalancedNums =
      lang === 'fa'
        ? TRANSLATIONS[lang].step5_desc.includes('۵۸') && TRANSLATIONS[lang].step5_desc.includes('۷۸')
        : lang === 'bn'
          ? TRANSLATIONS[lang].step5_desc.includes('৫৮') && TRANSLATIONS[lang].step5_desc.includes('৭৮')
          : TRANSLATIONS[lang].step5_desc.includes('58') && TRANSLATIONS[lang].step5_desc.includes('78');
    assert.ok(hasBalancedNums, `Expected Balanced 58/78 thresholds in step5_desc for ${lang}`);
    assert.ok(TRANSLATIONS[lang].guide7_b1 && TRANSLATIONS[lang].guide7_b1.length > 20, `Missing guide7_b1 in ${lang}`);
    assert.ok(TRANSLATIONS[lang].guide7_b3 && TRANSLATIONS[lang].guide7_b3.length > 20, `Missing guide7_b3 in ${lang}`);
  }
  assert.ok(!guide8.bullets?.some((b) => /single-die Gul rolls auto-pass/i.test(b)));
  assert.ok(guide10.bullets?.some((b) => b.includes('Rewarded Ad') && b.includes('20 Virtual Gems')));
  assert.ok(guide11.bullets?.some((b) => b.includes('automatically chooses PASS')));
  assert.ok(guide14.bullets?.some((b) => b.includes('2x Per Match')));
});

test('3-token stack exposes ONLY 3rd token to 1 attacker while Pair survives; 4-token stack forms 2 Pairs needing 4 attackers', () => {
  // Find a non-safe shared square between Seat 0 and Seat 1
  const path0 = getPawnPath(0);
  const path1 = getPawnPath(1);
  let p0Pos = -1;
  let p1Pos = -1;
  for (let i = 10; i <= 50; i++) {
    const s0 = path0[i];
    const match = path1.findIndex((s1, idx) => idx >= 5 && idx < COLORED_PATH_START_POS && s1.arm === s0.arm && s1.c === s0.c && s1.r === s0.r);
    if (match >= 0) {
      p0Pos = i;
      p1Pos = match;
      break;
    }
  }
  assert.ok(p0Pos >= 10 && p1Pos >= 5);

  // Helper check on getCapturableVictimIndices
  assert.deepEqual(getCapturableVictimIndices([0, 1], 1), []);
  assert.deepEqual(getCapturableVictimIndices([0, 1], 2), [0, 1]);
  assert.deepEqual(getCapturableVictimIndices([0, 1, 2], 1), [2]);
  assert.deepEqual(getCapturableVictimIndices([0, 1, 2], 2), [0, 1, 2]);
  assert.deepEqual(getCapturableVictimIndices([0, 1, 2, 3], 1), []);
  assert.deepEqual(getCapturableVictimIndices([0, 1, 2, 3], 2), []);
  assert.deepEqual(getCapturableVictimIndices([0, 1, 2, 3], 3), []);
  assert.deepEqual(getCapturableVictimIndices([0, 1, 2, 3], 4), [0, 1, 2, 3]);

  // 1) Seat 0 stacks 3 tokens (2 + 1) at p0Pos; Seat 1 lands with 1 attacker -> ONLY 3rd token is captured, Pair survives, Seat 1 stays on square
  const pawns = createInitialPawns();
  const stats = createInitialPlayerStats();
  pawns[0][0] = { status: 'on-path', pos: p0Pos };
  pawns[0][1] = { status: 'on-path', pos: p0Pos };
  pawns[0][2] = { status: 'on-path', pos: p0Pos };
  pawns[1][0] = { status: 'on-path', pos: p1Pos - 3 };
  pawns[1][1] = { status: 'on-path', pos: p1Pos - 4 };

  const out1 = executePawnMove(pawns, stats, 1, 0, 3, [3, 4], [3, 4]);
  assert.equal(out1.moved, true);
  assert.equal(out1.capturedVictims.length, 1);
  assert.equal(out1.capturedVictims[0].playerIdx, 0);
  assert.equal(out1.capturedVictims[0].pawnIdx, 2);
  assert.equal(pawns[0][2].status, 'home');
  assert.equal(pawns[0][0].status, 'on-path');
  assert.equal(pawns[0][1].status, 'on-path');
  assert.equal(pawns[1][0].status, 'on-path');
  assert.equal(pawns[1][0].pos, p1Pos);
  assert.equal(stats[1].captures_made, 1);
  assert.equal(stats[0].times_captured, 1);

  // 2) Seat 1 brings 2nd attacker to that square (forming 2 attackers) -> now captures Seat 0's surviving 2-token Pair!
  const out2 = executePawnMove(pawns, stats, 1, 1, 4, [3, 4], [4]);
  assert.equal(out2.moved, true);
  assert.equal(out2.capturedVictims.length, 2);
  assert.equal(pawns[0][0].status, 'home');
  assert.equal(pawns[0][1].status, 'home');
  assert.equal(stats[1].captures_made, 3);
  assert.equal(stats[0].times_captured, 3);

  // 3) Seat 0 stacks 4 tokens (2 Pairs) -> 1 attacker from Seat 1 captures 0 tokens!
  const pawns4 = createInitialPawns();
  const stats4 = createInitialPlayerStats();
  for (let i = 0; i < 4; i++) pawns4[0][i] = { status: 'on-path', pos: p0Pos };
  pawns4[1][0] = { status: 'on-path', pos: p1Pos - 2 };
  const out4 = executePawnMove(pawns4, stats4, 1, 0, 2, [2, 5], [2, 5]);
  assert.equal(out4.moved, true);
  assert.equal(out4.capturedVictims.length, 0);
  for (let i = 0; i < 4; i++) assert.equal(pawns4[0][i].status, 'on-path');
});

test('Enemy sitting on Pair: split escape keeps both tokens safe, while combined or left-behind abandonment auto-captures leftover token with ZERO enemy credit/bonus turn', () => {
  const path0 = getPawnPath(0);
  const path1 = getPawnPath(1);
  let p0Pos = -1;
  let p1Pos = -1;
  for (let i = 10; i <= 45; i++) {
    const s0 = path0[i];
    const match = path1.findIndex((s1, idx) => idx >= 5 && idx < COLORED_PATH_START_POS && s1.arm === s0.arm && s1.c === s0.c && s1.r === s0.r);
    if (match >= 0) {
      p0Pos = i;
      p1Pos = match;
      break;
    }
  }
  assert.ok(p0Pos >= 10 && p1Pos >= 5);

  const setupStoreContestedPair = (withThirdPawn: boolean) => {
    useGameStore.getState().startLocalMatch({ aiSeats: [], fillBots: false, timerEnabled: false });
    const pawns = createInitialPawns();
    pawns[0][0] = { status: 'on-path', pos: p0Pos };
    pawns[0][1] = { status: 'on-path', pos: p0Pos };
    if (withThirdPawn) {
      pawns[0][2] = { status: 'on-path', pos: p0Pos + 11 };
    }
    pawns[1][0] = { status: 'on-path', pos: p1Pos };
    useGameStore.setState({
      currentPlayer: 0,
      hasRolled: true,
      isRolling: false,
      dice: [3, 5],
      movesAvailable: [3, 5],
      selectedDieIndex: 0,
      userSelectedDie: false,
      extraTurnEarned: false,
      extraTurnReason: null,
      turnContestedStackNodes: [],
      pawns,
      playerStats: createInitialPlayerStats(),
      prefs: {
        ...useGameStore.getState().prefs,
        captureCoachMode: 'off',
      },
    });
  };

  // A) Safe Escape: move pawn 0 by 3 (14->17) then pawn 1 by 5 (14->19) -> BOTH survive!
  setupStoreContestedPair(false);
  useGameStore.getState().handleLocalPawnTap(0, 0);
  assert.equal(useGameStore.getState().pawns[0][0].pos, p0Pos + 3);
  assert.equal(useGameStore.getState().pawns[0][1].status, 'on-path');
  assert.equal(useGameStore.getState().turnContestedStackNodes.length, 1);

  useGameStore.getState().handleLocalPawnTap(0, 1);
  assert.equal(useGameStore.getState().pawns[0][0].status, 'on-path');
  assert.equal(useGameStore.getState().pawns[0][1].status, 'on-path');
  assert.equal(useGameStore.getState().pawns[0][1].pos, p0Pos + 5);
  assert.equal(useGameStore.getState().playerStats[1].captures_made, 0);
  assert.equal(useGameStore.getState().playerStats[0].times_captured, 0);
  useGameStore.getState().exitMatchToMenu();

  // B) Combined Abandonment: double-click combined sprint on pawn 0 (8 steps) -> pawn 1 immediately auto-captures home, ZERO credit/bonus turn for Seat 1!
  setupStoreContestedPair(false);
  useGameStore.getState().handleLocalCombinedMove(0, 0);
  const afterCombined = useGameStore.getState();
  assert.equal(afterCombined.pawns[0][0].status, 'on-path');
  assert.equal(afterCombined.pawns[0][0].pos, p0Pos + 8);
  assert.equal(afterCombined.pawns[0][1].status, 'home');
  assert.equal(afterCombined.pawns[0][1].pos, -1);
  assert.equal(afterCombined.playerStats[1].captures_made, 0);
  assert.equal(afterCombined.playerStats[0].times_captured, 0);
  assert.equal(afterCombined.extraTurnEarned, false);
  useGameStore.getState().exitMatchToMenu();

  // C) Partial Die + Unrelated 3rd Pawn Abandonment: move pawn 0 by 3, then move pawn 2 by 5 -> pawn 1 left alone under Seat 1 auto-captures!
  setupStoreContestedPair(true);
  useGameStore.getState().handleLocalPawnTap(0, 0);
  assert.equal(useGameStore.getState().pawns[0][1].status, 'on-path'); // still has 5 left
  useGameStore.getState().handleLocalPawnTap(0, 2);
  const afterThird = useGameStore.getState();
  assert.equal(afterThird.pawns[0][0].status, 'on-path');
  assert.equal(afterThird.pawns[0][2].status, 'on-path');
  assert.equal(afterThird.pawns[0][1].status, 'home');
  assert.equal(afterThird.pawns[0][1].pos, -1);
  assert.equal(afterThird.playerStats[1].captures_made, 0);
  assert.equal(afterThird.playerStats[0].times_captured, 0);
  useGameStore.getState().exitMatchToMenu();

  // D) Non-pair single token on same square as enemy (e.g. survived via Save Your Token) is NEVER misclassified as contested pair abandonment
  const singlePawns = createInitialPawns();
  singlePawns[0][0] = { status: 'on-path', pos: p0Pos };
  singlePawns[0][2] = { status: 'on-path', pos: p0Pos + 9 };
  singlePawns[1][0] = { status: 'on-path', pos: p1Pos };
  assert.equal(getContestedStackNodeAtPos(singlePawns, 0, p0Pos), null);
});

test('Single-click NEVER executes combined total (including 3-from-safe-star + inner coloured-path [3, 1] case); only double-click combines', () => {
  const pawns = createInitialPawns();
  pawns[0][0] = { status: 'on-path', pos: 57 }; // 3 steps from safe star (pos 60)
  pawns[0][1] = { status: 'on-path', pos: 65 }; // inside coloured path, can move 1 -> 66

  // Single click on outer pawn 0 with [3, 1] -> plays ONLY single die 3 (never combined 4)
  const tapOuter = resolvePawnTapMove(pawns, 0, 0, [3, 1], [3, 1], 0, false);
  assert.deepEqual(tapOuter, { dieIdx: 0, steps: 3 });

  // Single click on inner pawn 1 with die 1 selected (or at pos 67 where 3 overshoots) -> plays ONLY single die 1
  const tapInnerSelected = resolvePawnTapMove(pawns, 0, 1, [3, 1], [3, 1], 1, true);
  assert.deepEqual(tapInnerSelected, { dieIdx: 1, steps: 1 });
  pawns[0][1] = { status: 'on-path', pos: 67 };
  const tapInnerFallback = resolvePawnTapMove(pawns, 0, 1, [3, 1], [3, 1], 0, false);
  assert.deepEqual(tapInnerFallback, { dieIdx: 1, steps: 1 });

  // Even when pawn 0 is the lone active pawn with [3, 1], single click strictly picks single die 3, NEVER 'combined'
  const lonePawns = createInitialPawns();
  lonePawns[0][0] = { status: 'on-path', pos: 57 };
  assert.deepEqual(resolvePawnTapMove(lonePawns, 0, 0, [3, 1], [3, 1], 0, false), { dieIdx: 0, steps: 3 });
  assert.equal(canMovePawn(lonePawns, 0, 0, 4, [3, 1], [3, 1]), true);
});

test('Compulsory capture quota=2 and mid-turn 2nd-capture attribution (same token, both tokens, 3+ capped at 2, and warning popup)', () => {
  const path0 = getPawnPath(0);
  const path1 = getPawnPath(1);
  const path2 = getPawnPath(2);
  const isSafe = (sp: { isHome?: boolean; c: number; r: number }) =>
    Boolean(sp.isHome) || (sp.c === 2 && sp.r === 4) || (sp.c === 0 && sp.r === 3);

  // Find a sequential same-token capture pair (p0 + 3 hits Seat 1, then p0 + 3 + 5 hits Seat 2) AND an independent target C
  let seqPair: { p0: number; m1: number; m2: number } | null = null;
  for (let i = 15; i < 42; i++) {
    const spA = path0[i];
    const spB = path0[i + 5];
    if (!spA || !spB || isSafe(spA) || isSafe(spB)) continue;
    const m1 = path1.findIndex((s) => !s.isHome && s.arm === spA.arm && s.c === spA.c && s.r === spA.r);
    const m2 = path2.findIndex((s) => !s.isHome && s.arm === spB.arm && s.c === spB.c && s.r === spB.r);
    if (m1 >= 0 && m2 >= 0) {
      seqPair = { p0: i, m1, m2 };
      break;
    }
  }
  assert.ok(seqPair);

  // Find a second square hitC far enough away from seqPair so pawn 1 can also capture on remaining die 5
  let hitC: { p0: number; m3: number } | null = null;
  const path3 = getPawnPath(3);
  for (let i = 15; i < 52; i++) {
    if (Math.abs(i - seqPair.p0) < 10) continue;
    const sp = path0[i];
    if (!sp || isSafe(sp)) continue;
    const m3 = path3.findIndex((s) => !s.isHome && s.arm === sp.arm && s.c === sp.c && s.r === sp.r);
    if (m3 >= 0) {
      hitC = { p0: i, m3 };
      break;
    }
  }
  assert.ok(hitC);

  // 1) Same token (Token A = pawn 0) with 2 sequential captures [3, 5]
  {
    const pawns = createInitialPawns();
    pawns[0][0] = { status: 'on-path', pos: seqPair.p0 - 3 };
    pawns[0][2] = { status: 'on-path', pos: 0 }; // decoy pawn 2 out of reach of >=15 targets
    pawns[1][0] = { status: 'on-path', pos: seqPair.m1 };
    pawns[2][0] = { status: 'on-path', pos: seqPair.m2 };

    const ob = evaluateCaptureObligation(pawns, 0, [3, 5], [3, 5]);
    assert.equal(ob.capturableTokens, 2);
    assert.equal(ob.requiredCaptures, 2);
    assert.deepEqual(ob.candidatePawns, [0]);

    // Store case 1A: Token A takes BOTH sequential captures -> 0 penalties, earns bonus turn
    const st0 = useGameStore.getState();
    useGameStore.setState({
      players: st0.players.map((p, i) => ({ ...p, isAI: i !== 0, name: i === 0 ? 'SeqTester' : `Bot ${i + 1}` })),
      prefs: { ...st0.prefs, captureWarningMode: 'off' },
    });
    useGameStore.getState().startLocalMatch(false);
    useGameStore.setState({
      pawns: pawns.map((r) => r.map((p) => ({ ...p }))),
      playerStats: createInitialPlayerStats(),
      currentPlayer: 0,
      hasRolled: true,
      isRolling: false,
      dice: [3, 5],
      movesAvailable: [3, 5],
      selectedDieIndex: 0,
      userSelectedDie: true,
      extraTurnEarned: false,
      extraTurnReason: null,
      turnStartCaptures: [...ob.singleCaptures, ...ob.combinedCaptures],
      turnRequiredCaptures: ob.requiredCaptures,
      turnCapturesMade: 0,
      turnCandidatePawns: ob.candidatePawns,
      turnMidTurnMissedCandidates: [],
      turnPendingSecondCapturePawns: [],
      turnCapturingPawns: [],
      activeModal: null,
    });
    useGameStore.getState().handleLocalPawnTap(0, 0); // capture #1 (die 3)
    assert.deepEqual(useGameStore.getState().turnPendingSecondCapturePawns, [0]);
    useGameStore.getState().handleLocalPawnTap(0, 0); // capture #2 (die 5)
    assert.equal(useGameStore.getState().playerStats[0].penalties, 0);
    assert.equal(useGameStore.getState().pawns[0][0].status, 'on-path');
    assert.equal(useGameStore.getState().extraTurnEarned, true);

    // Store case 1B: Token A takes #1 (die 3), then Token C (pawn 2) moves on die 5 (skipping #2) -> Token A ITSELF returns to base and bonus turn cancels!
    useGameStore.setState({
      pawns: pawns.map((r) => r.map((p) => ({ ...p }))),
      playerStats: createInitialPlayerStats(),
      currentPlayer: 0,
      hasRolled: true,
      isRolling: false,
      dice: [3, 5],
      movesAvailable: [3, 5],
      selectedDieIndex: 0,
      userSelectedDie: true,
      extraTurnEarned: false,
      extraTurnReason: null,
      turnStartCaptures: [...ob.singleCaptures, ...ob.combinedCaptures],
      turnRequiredCaptures: ob.requiredCaptures,
      turnCapturesMade: 0,
      turnCandidatePawns: ob.candidatePawns,
      turnMidTurnMissedCandidates: [],
      turnPendingSecondCapturePawns: [],
      turnCapturingPawns: [],
      activeModal: null,
    });
    useGameStore.getState().handleLocalPawnTap(0, 0); // capture #1 (die 3)
    assert.deepEqual(useGameStore.getState().turnPendingSecondCapturePawns, [0]);
    useGameStore.getState().handleLocalPawnTap(0, 2); // moves decoy Token C instead -> Token A skipped #2
    assert.equal(useGameStore.getState().playerStats[0].penalties, 1);
    assert.equal(useGameStore.getState().pawns[0][0].status, 'home');
    assert.equal(useGameStore.getState().pawns[0][2].status, 'on-path');
    assert.equal(useGameStore.getState().extraTurnEarned, false);
    useGameStore.getState().exitMatchToMenu();
  }

  // 2) Both Token A (pawn 0) and Token B (pawn 1) have capture #2 on remaining die 5 after Token A took capture #1, and Token C (pawn 2) moves -> BOTH [0, 1] return to base
  {
    const pawns = createInitialPawns();
    pawns[0][0] = { status: 'on-path', pos: seqPair.p0 - 3 }; // captures Seat 1 on 3, then Seat 2 on 5
    pawns[0][1] = { status: 'on-path', pos: hitC.p0 - 5 }; // can also capture Seat 3 on remaining die 5
    pawns[0][2] = { status: 'on-path', pos: 0 }; // decoy pawn 2 out of reach
    pawns[1][0] = { status: 'on-path', pos: seqPair.m1 };
    pawns[2][0] = { status: 'on-path', pos: seqPair.m2 };
    pawns[3][0] = { status: 'on-path', pos: hitC.m3 };

    const ob = evaluateCaptureObligation(pawns, 0, [3, 5], [3, 5]);
    assert.equal(ob.capturableTokens, 3);
    assert.equal(ob.requiredCaptures, 2); // 3+ capturable tokens capped at 2

    const after1 = pawns.map((r) => r.map((p) => ({ ...p })));
    const stats = createInitialPlayerStats();
    executePawnMove(after1, stats, 0, 0, 3, [3, 5], [3, 5]);
    const pending2 = evaluateRemainingSecondCaptureCandidates(ob.requiredCaptures, after1, 0, [5], [3, 5], 1);
    assert.deepEqual(pending2, [0, 1]);

    const penalized = checkCompulsoryCapturePenalties(
      after1,
      stats,
      0,
      ob.requiredCaptures,
      1,
      ob.candidatePawns,
      [],
      [0],
      pending2,
    );
    assert.deepEqual(penalized, [0, 1]);
    assert.equal(after1[0][0].status, 'home');
    assert.equal(after1[0][1].status, 'home');
    assert.equal(after1[0][2].status, 'on-path');
  }

  // 3) Coach warning popup ('coachSkip') still fires when skipping capture #2 after taking capture #1
  {
    const st0 = useGameStore.getState();
    useGameStore.setState({
      players: st0.players.map((p, i) => ({ ...p, isAI: i !== 0, name: i === 0 ? 'WarnTester' : `Bot ${i + 1}` })),
      prefs: { ...st0.prefs, captureWarningMode: 'always' },
    });
    useGameStore.getState().startLocalMatch(false);
    const pawns = createInitialPawns();
    pawns[0][0] = { status: 'on-path', pos: seqPair.p0 - 3 };
    pawns[0][1] = { status: 'on-path', pos: hitC.p0 - 5 };
    pawns[0][2] = { status: 'on-path', pos: 2 };
    pawns[1][0] = { status: 'on-path', pos: seqPair.m1 };
    pawns[3][0] = { status: 'on-path', pos: hitC.m3 };
    const ob = evaluateCaptureObligation(pawns, 0, [3, 5], [3, 5]);
    assert.equal(ob.requiredCaptures, 2);

    useGameStore.setState({
      pawns,
      playerStats: createInitialPlayerStats(),
      currentPlayer: 0,
      hasRolled: true,
      isRolling: false,
      dice: [3, 5],
      movesAvailable: [3, 5],
      selectedDieIndex: 0,
      userSelectedDie: true,
      turnStartCaptures: [...ob.singleCaptures, ...ob.combinedCaptures],
      turnRequiredCaptures: ob.requiredCaptures,
      turnCapturesMade: 0,
      turnCandidatePawns: ob.candidatePawns,
      turnMidTurnMissedCandidates: [],
      turnPendingSecondCapturePawns: [],
      turnCapturingPawns: [],
      activeModal: null,
    });
    useGameStore.getState().handleLocalPawnTap(0, 0); // captures #1 (die 3)
    useGameStore.getState().handleLocalPawnTap(0, 2); // attempts non-capturing pawn 2 with remaining die 5
    assert.equal(useGameStore.getState().activeModal, 'coachSkip');
    useGameStore.getState().exitMatchToMenu();
  }
});

test('5-Way Progress Golden Tests: all base=0, [0,0,0,0]=1, [20,base,base,base]=8, [64,64,64,64]=93, 3 finished+1 base=75', () => {
  const players = cloneDefaultPlayers();
  const stats = createInitialPlayerStats();

  // Case 1: all in base -> 0%
  const pawns = createInitialPawns();
  assert.equal(getPlayerProgressPercent(pawns, 0).percentage, 0);

  // Case 2: [0, 0, 0, 0] -> 4 / 280 = 1.428% -> rounds to 1%
  for (let i = 0; i < 4; i++) pawns[0][i] = { status: 'on-path', pos: 0 };
  assert.equal(getPlayerProgressPercent(pawns, 0).percentage, 1);

  // Case 3: [20, base, base, base] -> 21 / 280 = 7.5% -> rounds to 8%
  pawns[1][0] = { status: 'on-path', pos: 20 };
  assert.equal(getPlayerProgressPercent(pawns, 1).percentage, 8);

  // Case 4: [64, 64, 64, 64] -> 260 / 280 = 92.857% -> rounds to 93%
  for (let i = 0; i < 4; i++) pawns[2][i] = { status: 'on-path', pos: 64 };
  assert.equal(getPlayerProgressPercent(pawns, 2).percentage, 93);

  // Case 5: three finished, one in base -> 210 / 280 = 75%
  for (let i = 0; i < 3; i++) pawns[3][i] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[3][3] = { status: 'home', pos: -1 };
  assert.equal(getPlayerProgressPercent(pawns, 3).percentage, 75);

  // Also confirm getPlayerRankings & evaluateRivalryState use exact same shared formula
  const rankings = getPlayerRankings(pawns, players, stats, 2);
  const pctBySeat = new Map(rankings.map((r) => [r.seat, r.percentage]));
  assert.equal(pctBySeat.get(0), 1);
  assert.equal(pctBySeat.get(1), 8);
  assert.equal(pctBySeat.get(2), 93);
  assert.equal(pctBySeat.get(3), 75);
  assert.equal(pctBySeat.get(4), 0);

  const rivalry = evaluateRivalryState(pawns, -1);
  assert.equal(rivalry.leaderIdx, 2);
  assert.equal(rivalry.leaderPct, 93);
  assert.equal(rivalry.runnerUpPct, 75);
});

test('5-Seat Staggered Token Stacking: distinct X lanes, auto-shrink, active-seat front priority, same-seat xN badge collapse, and 3D back-token tap resolution', () => {
  const ss = 40;

  // 1) 5 distinct players on the same Safe Star tile (Seat 3 is currently active & movable)
  const fiveSeats = [
    { pIdx: 0, iIdx: 0, isMovable: false, isSettled: true },
    { pIdx: 1, iIdx: 1, isMovable: false, isSettled: true },
    { pIdx: 2, iIdx: 0, isMovable: false, isSettled: true },
    { pIdx: 3, iIdx: 2, isMovable: true, isSettled: true },
    { pIdx: 4, iIdx: 0, isMovable: false, isSettled: true },
  ];
  const layout5 = buildTileStackLayout(fiveSeats, 3, ss);
  assert.equal(layout5.size, 5);

  const xs = new Set<number>();
  for (const occ of fiveSeats) {
    const slot = layout5.get(occupantKey(occ.pIdx, occ.iIdx))!;
    assert.equal(slot.visible, true);
    assert.equal(slot.badgeCount, 1);
    assert.equal(slot.scale, getClusterScaleForCount(5));
    xs.add(Math.round(slot.offsetX * 100));
  }
  // Every token occupies a distinct screen-X lane so front tokens never stand straight in front of back tokens
  assert.equal(xs.size, 5);

  // Active Seat 3 movable token gets frontmost Slot 0 (+Y)
  const activeSlot = layout5.get(occupantKey(3, 2))!;
  assert.equal(activeSlot.slotRank, 0);
  for (const occ of fiveSeats) {
    if (occ.pIdx !== 3) {
      assert.ok(activeSlot.offsetY > layout5.get(occupantKey(occ.pIdx, occ.iIdx))!.offsetY);
    }
  }

  // 2) Solo Pair (same seat, 2 tokens alone) stays side-by-side without collapsing into a badge
  const soloPair = [
    { pIdx: 0, iIdx: 0, isMovable: true, isSettled: true },
    { pIdx: 0, iIdx: 1, isMovable: true, isSettled: true },
  ];
  const layoutPair = buildTileStackLayout(soloPair, 0, ss);
  assert.equal(layoutPair.get(occupantKey(0, 0))!.visible, true);
  assert.equal(layoutPair.get(occupantKey(0, 1))!.visible, true);
  assert.equal(layoutPair.get(occupantKey(0, 0))!.badgeCount, 1);
  assert.notEqual(layoutPair.get(occupantKey(0, 0))!.offsetX, layoutPair.get(occupantKey(0, 1))!.offsetX);

  // 3) Overcrowded Safe Star with 5 seats + Seat 0 having a 2-token Pair (6 total pawns) collapses Seat 0 into 1 x2 badge
  const crowded6 = [
    { pIdx: 0, iIdx: 0, isMovable: false, isSettled: true },
    { pIdx: 0, iIdx: 3, isMovable: false, isSettled: true },
    { pIdx: 1, iIdx: 0, isMovable: false, isSettled: true },
    { pIdx: 2, iIdx: 0, isMovable: false, isSettled: true },
    { pIdx: 3, iIdx: 0, isMovable: false, isSettled: true },
    { pIdx: 4, iIdx: 0, isMovable: true, isSettled: true },
  ];
  const layoutCrowded = buildTileStackLayout(crowded6, 4, ss);
  const s0a = layoutCrowded.get(occupantKey(0, 0))!;
  const s0b = layoutCrowded.get(occupantKey(0, 3))!;
  assert.equal(s0a.visible, true);
  assert.equal(s0a.badgeCount, 2);
  assert.equal(s0b.visible, false);
  assert.equal(layoutCrowded.get(occupantKey(4, 0))!.slotRank, 0);
  assert.equal(layoutCrowded.get(occupantKey(4, 0))!.tileOccupancy, 5);

  // 4) 3D Back-Token Click Resolution: opponent front blocker never steals click from movable back token
  const pickedBack = pickBestTappedPawn(
    104,
    178,
    [
      // Tall opponent token standing right in front (+Y)
      { pIdx: 1, iIdx: 0, x: 100, y: 204, scale: 0.75, isMovable: false, visible: true },
      // Active player's movable token standing behind (-Y) on the same Safe Star
      { pIdx: 0, iIdx: 2, x: 106, y: 188, scale: 0.75, isMovable: true, visible: true },
    ],
    { pIdx: 1, iIdx: 0 }, // raw Pixi front-most hit was opponent
  );
  assert.deepEqual(pickedBack, { pIdx: 0, iIdx: 2 });

  // When two movable tokens exist near tap, closest visual center wins
  const pickedClosest = pickBestTappedPawn(
    90,
    182,
    [
      { pIdx: 0, iIdx: 0, x: 112, y: 204, scale: 0.75, isMovable: true, visible: true },
      { pIdx: 0, iIdx: 1, x: 89, y: 192, scale: 0.75, isMovable: true, visible: true },
    ],
    { pIdx: 0, iIdx: 0 },
  );
  assert.deepEqual(pickedClosest, { pIdx: 0, iIdx: 1 });

  // 5) 3D Turn Arrow: renders faceted front bevels + extruded side depth walls sorted back-to-front
  const faces = project3DTurnArrowFaces(0xe74c3c, 0.38, -0.22, 1.15);
  assert.ok(faces.length >= 10);
  assert.ok(faces.some((f) => f.isFrontFacet));
  assert.ok(faces.some((f) => !f.isFrontFacet)); // extruded 3D side walls visible under yaw+pitch
  for (let i = 1; i < faces.length; i++) {
    assert.ok(faces[i].depth >= faces[i - 1].depth);
  }
  const distinctFills = new Set(faces.map((f) => f.fill));
  assert.ok(distinctFills.size >= 3);
});

test('Edge Cases: Complete-Roll vs Compulsory Capture, Bounded [6,6] No-Move Rerolls, Base-6 Remaining-Die, Both Penalty Attribution Paths, and AI Legal-Move Parity', async () => {
  const path0 = getPawnPath(0);
  const path1 = getPawnPath(1);
  const path2 = getPawnPath(2);

  // Helper to locate Seat 1/2 open-track positions matching Seat 0's open square
  const findEnemyPosAtSeat0Sq = (enemySeat: number, seat0Pos: number): number => {
    const sq0 = path0[seat0Pos];
    const ePath = getPawnPath(enemySeat);
    return ePath.findIndex(
      (s) => !s.isHome && s.arm === sq0.arm && s.c === sq0.c && s.r === sq0.r,
    );
  };

  // 1) Complete-Roll Rule vs Compulsory Capture:
  // If a capture would leave the other die unplayable, that capture is blocked and creates ZERO obligation or penalty.
  {
    const pawns = createInitialPawns();
    const enemyAt63 = findEnemyPosAtSeat0Sq(1, 63);
    assert.ok(enemyAt63 >= 0);
    pawns[0][0] = { status: 'on-path', pos: 62 }; // 1 step captures Seat 1 at pos 63
    pawns[0][1] = { status: 'finished', pos: CENTER_HOME_POS };
    pawns[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
    pawns[0][3] = { status: 'finished', pos: CENTER_HOME_POS };
    pawns[1][0] = { status: 'on-path', pos: enemyAt63 };

    // A) With valid [1, 6], 62->63 captures AND remaining 6 reaches 69 (playable) -> obligation = 1
    const obPlayable = evaluateCaptureObligation(pawns, 0, [1, 6], [1, 6]);
    assert.equal(obPlayable.requiredCaptures, 1);
    assert.equal(canMovePawn(pawns, 0, 0, 1, [1, 6], [1, 6]), true);

    // B) If the other die cannot be legally played after that capture (simulated unplayable second die 7),
    // Complete-Roll blocks the capture cleanly -> ZERO capture obligation, ZERO candidates, ZERO penalties!
    assert.equal(canMovePawn(pawns, 0, 0, 1, [1, 7], [1, 7]), false);
    const obBlocked = evaluateCaptureObligation(pawns, 0, [1, 7], [1, 7]);
    assert.equal(obBlocked.requiredCaptures, 0);
    assert.equal(obBlocked.capturableTokens, 0);
    assert.deepEqual(obBlocked.singleCaptures, []);
    assert.deepEqual(obBlocked.candidatePawns, []);

    const stats = createInitialPlayerStats();
    const penalized = checkCompulsoryCapturePenalties(
      pawns,
      stats,
      0,
      obBlocked.requiredCaptures,
      0,
      obBlocked.candidatePawns,
    );
    assert.deepEqual(penalized, []);
    assert.equal(stats[0].penalties, 0);
  }

  // 2) [6, 6] with no legal move still gives another roll, and caps cleanly at MAX_NO_MOVE_DOUBLE6_REROLLS (no infinite loop)
  {
    const pawns = createInitialPawns();
    pawns[0][0] = { status: 'on-path', pos: 67 }; // needs 2 to Gul; 6 overshoots 70
    pawns[0][1] = { status: 'finished', pos: CENTER_HOME_POS };
    pawns[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
    pawns[0][3] = { status: 'finished', pos: CENTER_HOME_POS };

    // Roll 1: no moves on [6, 6], grants another roll (streak = 1)
    const r1 = evaluateTurnRollOutcome(pawns, 0, [6, 6], 0);
    assert.equal(r1.hasMoves, false);
    assert.deepEqual(r1.movesAvailable, []);
    assert.equal(r1.extraTurnEarned, true);
    assert.equal(r1.extraTurnReason, 'double6');
    assert.equal(r1.nextNoMoveDouble6Streak, 1);
    assert.equal(r1.cappedDouble6Loop, false);

    // Roll 2: still no moves on [6, 6], grants another roll (streak = 2)
    const r2 = evaluateTurnRollOutcome(pawns, 0, [6, 6], r1.nextNoMoveDouble6Streak);
    assert.equal(r2.hasMoves, false);
    assert.equal(r2.extraTurnEarned, true);
    assert.equal(r2.nextNoMoveDouble6Streak, 2);
    assert.equal(r2.cappedDouble6Loop, false);

    // Roll 3 (= MAX_NO_MOVE_DOUBLE6_REROLLS): cap reached -> extraTurnEarned becomes false so turn advances!
    assert.equal(MAX_NO_MOVE_DOUBLE6_REROLLS, 3);
    const r3 = evaluateTurnRollOutcome(pawns, 0, [6, 6], r2.nextNoMoveDouble6Streak);
    assert.equal(r3.hasMoves, false);
    assert.equal(r3.cappedDouble6Loop, true);
    assert.equal(r3.extraTurnEarned, false);
    assert.equal(r3.extraTurnReason, null);
    assert.equal(r3.nextNoMoveDouble6Streak, 0);

    // Also verify end-to-end inside client Zustand store (rollLocalDice -> turn stays 0 twice, then passes to Seat 1 on 3rd!)
    const waitUntil = async (pred: () => boolean, timeoutMs = 4500) => {
      const start = Date.now();
      while (!pred()) {
        if (Date.now() - start > timeoutMs) {
          throw new Error(`waitUntil timed out after ${timeoutMs}ms`);
        }
        await new Promise((r) => setTimeout(r, 25));
      }
    };
    const origRandom = Math.random;
    Math.random = () => 0.99; // forces [6, 6]
    try {
      const st0 = useGameStore.getState();
      useGameStore.setState({
        players: st0.players.map((p, i) => ({
          ...p,
          isAI: false,
          name: `P${i + 1}`,
        })),
        prefs: { ...st0.prefs, turnTimerEnabled: false },
      });
      useGameStore.getState().startLocalMatch(false);
      useGameStore.setState({
        pawns: pawns.map((row) => row.map((p) => ({ ...p }))),
        currentPlayer: 0,
        noMoveDouble6Streak: 0,
      });

      // Trigger 1st & 2nd [6, 6] no-move rolls -> Seat 0 keeps turn
      for (let attempt = 1; attempt <= 2; attempt++) {
        useGameStore.getState().rollLocalDice(false, false);
        await waitUntil(() => useGameStore.getState().hasRolled && !useGameStore.getState().isRolling);
        assert.equal(useGameStore.getState().movesAvailable.length, 0);
        assert.equal(useGameStore.getState().extraTurnEarned, true);
        assert.equal(useGameStore.getState().noMoveDouble6Streak, attempt);
        await waitUntil(() => !useGameStore.getState().hasRolled);
        assert.equal(useGameStore.getState().currentPlayer, 0);
      }

      // 3rd consecutive [6, 6] no-move roll -> cap stops infinite loop and advances turn to Seat 1!
      useGameStore.getState().rollLocalDice(false, false);
      await waitUntil(() => useGameStore.getState().hasRolled && !useGameStore.getState().isRolling);
      assert.equal(useGameStore.getState().extraTurnEarned, false);
      assert.equal(useGameStore.getState().noMoveDouble6Streak, 0);
      await waitUntil(() => useGameStore.getState().currentPlayer === 1 && !useGameStore.getState().hasRolled);
      useGameStore.getState().exitMatchToMenu();
    } finally {
      Math.random = origRandom;
    }
  }

  // 3) Base tokens on a 6 count as a legal play for the "remaining die" check
  {
    const pawns = createInitialPawns();
    pawns[0][0] = { status: 'on-path', pos: 68 }; // needs 1 to Gul
    pawns[0][1] = { status: 'home', pos: -1 };    // Base token can deploy on 6!
    pawns[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
    pawns[0][3] = { status: 'finished', pos: CENTER_HOME_POS };

    // On [1, 6]: Pawn 0 CAN legally enter 69 on 1 because Base Pawn 1 legally deploys on remaining 6!
    assert.equal(canMovePawn(pawns, 0, 0, 1, [1, 6], [1, 6]), true);
    // Deploying Base Pawn 1 on 6 FIRST is also legal because Pawn 0 (pos 68) or Pawn 1 (pos 0) can play remaining 1
    assert.equal(canMovePawn(pawns, 0, 1, 6, [1, 6], [1, 6]), true);
    // Contrast with [1, 5]: Base Pawn 1 CANNOT use 5 -> Pawn 0 moving 1 leaves 5 unplayable -> blocked!
    assert.equal(canMovePawn(pawns, 0, 0, 1, [1, 5], [1, 5]), false);
    assert.equal(canAnyPawnMove(pawns, 0, [1, 5], [1, 5]), false);

    // And when Pawn 0 is at pos 63 (outside colored path), entering 65 on 2 with [2, 6] is legal ONLY because Base Pawn 1 takes the 6
    pawns[0][0] = { status: 'on-path', pos: 63 };
    assert.equal(canMovePawn(pawns, 0, 0, 2, [2, 6], [2, 6]), true);
    assert.equal(canMovePawn(pawns, 0, 0, 2, [2, 5], [2, 5]), false);
  }

  // 4) Penalty Attribution:
  //    Case A: Token that took capture #1 and skipped its own #2 goes back.
  //    Case B: Token that ONLY took #1 stays; the different token that skipped #2 goes back.
  {
    // Find open non-safe sequential chain: Token A captures on 3, then captures on 5
    let seqA = -1;
    let seqM1 = -1;
    let seqM2 = -1;
    for (let pos = 10; pos < 52; pos++) {
      const s1 = path0[pos + 3];
      const s2 = path0[pos + 8];
      if (!s1 || !s2 || isSafeSpace(s1) || isSafeSpace(s2)) continue;
      const m1 = path1.findIndex((s) => !s.isHome && s.arm === s1.arm && s.c === s1.c && s.r === s1.r);
      const m2 = path2.findIndex((s) => !s.isHome && s.arm === s2.arm && s.c === s2.c && s.r === s2.r);
      if (m1 >= 0 && m2 >= 0) {
        seqA = pos;
        seqM1 = m1;
        seqM2 = m2;
        break;
      }
    }
    assert.ok(seqA >= 10 && seqM1 >= 0 && seqM2 >= 0);

    // Case A: Token A (pawn 0) takes #1, skips its own #2 by moving decoy Token C (pawn 2) -> Token A goes back
    {
      const pawns = createInitialPawns();
      const stats = createInitialPlayerStats();
      pawns[0][0] = { status: 'on-path', pos: seqA };
      pawns[0][2] = { status: 'on-path', pos: 0 };
      pawns[1][0] = { status: 'on-path', pos: seqM1 };
      pawns[2][0] = { status: 'on-path', pos: seqM2 };

      const ob = evaluateCaptureObligation(pawns, 0, [3, 5], [3, 5]);
      assert.equal(ob.requiredCaptures, 2);

      const out1 = executePawnMove(pawns, stats, 0, 0, 3, [3, 5], [3, 5]);
      assert.equal(out1.capturedVictims.length, 1);
      const midA = resolveMidTurnCaptureUpdate(
        pawns,
        0,
        [5],
        [3, 5],
        ob.requiredCaptures,
        1,
        ob.candidatePawns,
        [],
        ob.singleCaptures,
      );
      assert.deepEqual(midA.pendingSecondCapturePawns, [0]);

      // Skip capture #2 by moving decoy Token C on remaining 5
      executePawnMove(pawns, stats, 0, 2, 5, [3, 5], [5]);
      const penalizedA = checkCompulsoryCapturePenalties(
        pawns,
        stats,
        0,
        midA.requiredCaptures,
        1,
        midA.candidatePawns,
        midA.midTurnMissedCandidates,
        [0],
        midA.pendingSecondCapturePawns,
      );
      assert.deepEqual(penalizedA, [0]);
      assert.equal(pawns[0][0].status, 'home'); // Self-skipping Token A sent back
      assert.equal(pawns[0][2].status, 'on-path'); // Decoy Token C stays
    }

    // Case B: Token A (pawn 0) ONLY takes #1 (has NO #2); Token B (pawn 1) has #2; decoy Token C moves -> Token A STAYS, Token B goes back
    {
      // Find separate pos for Token A (capture on 3 only, +5 is safe/empty) and Token B (capture on 5)
      let posAOnly = -1;
      let mA = -1;
      let posBOnly = -1;
      let mB = -1;
      for (let pos = 10; pos < 52; pos++) {
        const s1 = path0[pos + 3];
        const sAfter = path0[pos + 8];
        if (!s1 || isSafeSpace(s1) || !sAfter) continue;
        const m1 = path1.findIndex((s) => !s.isHome && s.arm === s1.arm && s.c === s1.c && s.r === s1.r);
        if (m1 >= 0 && isSafeSpace(sAfter)) {
          posAOnly = pos;
          mA = m1;
          break;
        }
      }
      if (posAOnly < 0) {
        // Fallback: any open pos where +8 doesn't hold an enemy
        posAOnly = seqA;
        mA = seqM1;
      }
      for (let pos = 5; pos < 52; pos++) {
        if (Math.abs(pos - posAOnly) <= 10) continue;
        const sb = path0[pos + 5];
        if (!sb || isSafeSpace(sb)) continue;
        const mb = path2.findIndex((s) => !s.isHome && s.arm === sb.arm && s.c === sb.c && s.r === sb.r);
        if (mb >= 0) {
          posBOnly = pos;
          mB = mb;
          break;
        }
      }
      assert.ok(posAOnly >= 0 && mA >= 0 && posBOnly >= 0 && mB >= 0);

      const pawns = createInitialPawns();
      const stats = createInitialPlayerStats();
      pawns[0][0] = { status: 'on-path', pos: posAOnly }; // Token A: captures Seat 1 on 3 ONLY (no enemy at +8)
      pawns[0][1] = { status: 'on-path', pos: posBOnly }; // Token B: captures Seat 2 on 5
      pawns[0][2] = { status: 'on-path', pos: 0 };        // Decoy Token C
      pawns[1][0] = { status: 'on-path', pos: mA };
      pawns[2][0] = { status: 'on-path', pos: mB };

      const ob = evaluateCaptureObligation(pawns, 0, [3, 5], [3, 5]);
      assert.equal(ob.requiredCaptures, 2);

      const out1 = executePawnMove(pawns, stats, 0, 0, 3, [3, 5], [3, 5]);
      assert.equal(out1.capturedVictims.length, 1);

      const midB = resolveMidTurnCaptureUpdate(
        pawns,
        0,
        [5],
        [3, 5],
        ob.requiredCaptures,
        1,
        ob.candidatePawns,
        [],
        ob.singleCaptures,
      );
      assert.deepEqual(midB.pendingSecondCapturePawns, [1]); // Only Token B owes capture #2

      // Player skips Token B's capture #2 by moving decoy Token C
      executePawnMove(pawns, stats, 0, 2, 5, [3, 5], [5]);
      const penalizedB = checkCompulsoryCapturePenalties(
        pawns,
        stats,
        0,
        midB.requiredCaptures,
        1,
        midB.candidatePawns,
        midB.midTurnMissedCandidates,
        [0],
        midB.pendingSecondCapturePawns,
      );
      assert.deepEqual(penalizedB, [1]);
      assert.equal(pawns[0][0].status, 'on-path'); // Token A (only took #1) STAYS!
      assert.equal(pawns[0][1].status, 'home');    // Token B (skipped #2) goes back to base!
    }
  }

  // 5) AI uses the exact same getLegalMoves list across varied & edge-case states
  {
    const testBoards: Array<{ pawns: ReturnType<typeof createInitialPawns>; dice: [number, number]; moves: number[] }> = [];
    // All-home without 6 -> empty legal moves
    testBoards.push({ pawns: createInitialPawns(), dice: [3, 4], moves: [3, 4] });
    // All-home with 6 -> deploy + move
    testBoards.push({ pawns: createInitialPawns(), dice: [6, 4], moves: [6, 4] });
    // Trapped in colored stretch (no legal moves)
    {
      const p = createInitialPawns();
      p[0][0] = { status: 'on-path', pos: 67 };
      p[0][1] = { status: 'on-path', pos: 68 };
      p[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
      p[0][3] = { status: 'finished', pos: CENTER_HOME_POS };
      testBoards.push({ pawns: p, dice: [5, 3], moves: [5, 3] });
      testBoards.push({ pawns: p, dice: [6, 6], moves: [6, 6] });
    }
    // 25 seeded mixed mid-game states with opponents, captures, pairs, colored runners
    const rng = createSeededRng(20261210);
    for (let s = 0; s < 25; s++) {
      const p = createInitialPawns();
      for (let seat = 0; seat < 5; seat++) {
        for (let k = 0; k < 4; k++) {
          const r = rng();
          if (r < 0.25) p[seat][k] = { status: 'home', pos: -1 };
          else if (r < 0.45) p[seat][k] = { status: 'finished', pos: CENTER_HOME_POS };
          else p[seat][k] = { status: 'on-path', pos: Math.floor(rng() * 68) };
        }
      }
      const d1 = 1 + Math.floor(rng() * 6);
      const d2 = 1 + Math.floor(rng() * 6);
      testBoards.push({ pawns: p, dice: [d1, d2], moves: s % 5 === 0 ? [d2] : [d1, d2] });
    }

    for (const tc of testBoards) {
      const legal = getLegalMoves(tc.pawns, 0, tc.moves, tc.dice);
      const aiRes = pickBestAIMove(tc.pawns, 0, tc.moves, tc.dice);
      if (legal.length === 0) {
        assert.equal(aiRes.move, null);
      } else {
        assert.ok(aiRes.move !== null);
        assert.ok(
          legal.some(
            (lm) =>
              lm.pawnIdx === aiRes.move!.pawnIdx &&
              lm.dieIdx === aiRes.move!.dieIdx &&
              lm.steps === aiRes.move!.steps,
          ),
        );
      }
    }
  }
});

test('Lone active token ALWAYS prompts Gul or Pass (including [1,1] single-click splits and [1,6] with Base), EXCEPT when Gul wins the match (3 already finished)', () => {
  // 1) Pure rules check:
  //    a) 1 active + 0 finished (3 home) -> prompts on both combined and single die
  const pLone0 = createInitialPawns();
  pLone0[0][0] = { status: 'on-path', pos: 68 };
  assert.equal(shouldPromptGulChoice(pLone0, 0, 1, 0, [1, 1]), true);
  assert.equal(shouldPromptGulChoice(pLone0, 0, 2, 'combined', [1, 1]), true);

  //    b) 1 active + 2 finished + 1 home -> still NOT winning -> prompts Gul/Pass
  const pLone2 = createInitialPawns();
  pLone2[0][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pLone2[0][1] = { status: 'finished', pos: CENTER_HOME_POS };
  pLone2[0][2] = { status: 'on-path', pos: 68 };
  assert.equal(shouldPromptGulChoice(pLone2, 0, 1, 0, [1, 1]), true);

  //    c) 1 active + 3 finished -> THIS Gul wins the match -> NEVER prompts Gul/Pass!
  const pWin = createInitialPawns();
  pWin[0][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pWin[0][1] = { status: 'finished', pos: CENTER_HOME_POS };
  pWin[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
  pWin[0][3] = { status: 'on-path', pos: 60 };
  assert.equal(shouldPromptGulChoice(pWin, 0, 9, 'combined', [5, 4]), false);
  pWin[0][3] = { status: 'on-path', pos: 68 };
  assert.equal(shouldPromptGulChoice(pWin, 0, 1, 0, [1, 1]), false);

  // 2) Store flow: Lone token at pos 67 rolls [1, 1] -> single-tap 1 (67->68), single-tap 1 (68->69) -> opens 'gulPass'!
  const st0 = useGameStore.getState();
  useGameStore.setState({
    players: st0.players.map((p, i) => ({ ...p, isAI: false, name: `P${i + 1}` })),
    prefs: { ...st0.prefs, turnTimerEnabled: false },
  });
  useGameStore.getState().startLocalMatch(false);
  const b1 = createInitialPawns();
  b1[0][0] = { status: 'on-path', pos: 67 };
  b1[0][1] = { status: 'finished', pos: CENTER_HOME_POS };
  useGameStore.setState({
    pawns: b1,
    currentPlayer: 0,
    hasRolled: true,
    isRolling: false,
    dice: [1, 1],
    movesAvailable: [1, 1],
    selectedDieIndex: 0,
    activeModal: null,
    pendingGulMove: null,
  });

  useGameStore.getState().handleLocalPawnTap(0, 0); // 67 -> 68
  assert.equal(useGameStore.getState().pawns[0][0].pos, 68);
  assert.deepEqual(useGameStore.getState().movesAvailable, [1]);
  assert.equal(useGameStore.getState().activeModal, null);

  useGameStore.getState().handleLocalPawnTap(0, 0); // 68 -> 69 tries Gul -> prompts 'gulPass'!
  assert.equal(useGameStore.getState().activeModal, 'gulPass');
  assert.equal(useGameStore.getState().pawns[0][0].pos, 68);

  // Choosing PASS keeps token safely at pos 68 and clears pending move
  useGameStore.getState().confirmGulChoice('pass');
  assert.equal(useGameStore.getState().activeModal, null);
  assert.equal(useGameStore.getState().pawns[0][0].pos, 68);
  assert.equal(useGameStore.getState().pawns[0][0].status, 'on-path');

  // 3) Store flow: 3 finished + 1 lone token at pos 60 -> double-click [5, 4] (9 steps -> 69) skips Gul/Pass and wins immediately!
  const bWin = createInitialPawns();
  bWin[0][0] = { status: 'finished', pos: CENTER_HOME_POS };
  bWin[0][1] = { status: 'finished', pos: CENTER_HOME_POS };
  bWin[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
  bWin[0][3] = { status: 'on-path', pos: 60 };
  useGameStore.setState({
    pawns: bWin,
    currentPlayer: 0,
    hasRolled: true,
    isRolling: false,
    dice: [5, 4],
    movesAvailable: [5, 4],
    selectedDieIndex: 0,
    activeModal: null,
    pendingGulMove: null,
    matchOver: false,
    winner: null,
  });
  useGameStore.getState().handleLocalCombinedMove(0, 3); // 60 + 9 -> 69 (4th winning token!)
  assert.equal(useGameStore.getState().pendingGulMove, null);
  assert.equal(useGameStore.getState().matchOver, true);
  assert.equal(useGameStore.getState().winner, 0);
  useGameStore.getState().exitMatchToMenu();
});










