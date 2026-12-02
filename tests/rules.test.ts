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
  evaluateRivalryState,
  executePawnMove,
  extractPlayerEmoji,
  extractPlayerInitial,
  getContrastPipColor,
  getFinalOutsideRunnerIdx,
  getLegalMoves,
  getPawnPath,
  getPlayerColor,
  getPlayerRankings,
  getPossibleCaptures,
  getPossiblePairCaptures,
  hexToRgb,
  isMovePartOfCaptureSequence,
  pickBestAIMove,
  recordCaptureGrudge,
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
import { validateMatchResultsInput } from '../server/supabaseRecords';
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
  INTERSTITIAL_SHOW_TIMEOUT_MS,
  isInterstitialAdReady,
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

test('2 independent single-die captures require 2 captures and penalize only the skipped 2nd candidate', () => {
  const path0 = getPawnPath(0);
  const path1 = getPawnPath(1);
  const path2 = getPawnPath(2);

  let targetA0 = -1;
  let targetA1 = -1;
  let targetB0 = -1;
  let targetB2 = -1;
  for (let i = 10; i < 30; i++) {
    const sp0 = path0[i];
    if ((sp0.c === 2 && sp0.r === 4) || (sp0.c === 0 && sp0.r === 3)) continue;
    const m1 = path1.findIndex((s) => !s.isHome && s.arm === sp0.arm && s.c === sp0.c && s.r === sp0.r);
    if (m1 >= 0 && targetA0 === -1) {
      targetA0 = i;
      targetA1 = m1;
      continue;
    }
    const m2 = path2.findIndex((s) => !s.isHome && s.arm === sp0.arm && s.c === sp0.c && s.r === sp0.r);
    if (m2 >= 0 && i > targetA0 + 4 && targetA0 !== -1) {
      targetB0 = i;
      targetB2 = m2;
      break;
    }
  }
  assert.ok(targetA0 >= 10 && targetB0 > targetA0);

  const pawns = createInitialPawns();
  const stats = createInitialPlayerStats();
  pawns[0][0] = { status: 'on-path', pos: targetA0 - 3 };
  pawns[0][1] = { status: 'on-path', pos: targetB0 - 5 };
  pawns[1][0] = { status: 'on-path', pos: targetA1 };
  pawns[2][0] = { status: 'on-path', pos: targetB2 };

  const ob = evaluateCaptureObligation(pawns, 0, [3, 5], [3, 5]);
  assert.equal(ob.requiredCaptures, 2);
  assert.deepEqual(ob.candidatePawns, [0, 1]);

  // Execute Capture #1 with Pawn 0 (3 steps), then skip Capture #2 with Pawn 1
  const cap1 = executePawnMove(pawns, stats, 0, 0, 3, [3, 5], [3, 5]);
  assert.equal(cap1.capturedVictims.length, 1);

  const penalized = checkCompulsoryCapturePenalties(pawns, stats, 0, 2, 1, ob.candidatePawns, [1], [0]);
  assert.deepEqual(penalized, [1]);
  assert.equal(pawns[0][0].status, 'on-path');
  assert.equal(pawns[0][1].status, 'home');
  assert.equal(stats[0].penalties, 1);
});

test('evaluateRivalryState escalates across normal, heat, and dethrone tiers', () => {
  const pawns = createInitialPawns();

  // Normal early match
  pawns[1][0] = { status: 'on-path', pos: 15 };
  pawns[2][0] = { status: 'on-path', pos: 12 };
  const normal = evaluateRivalryState(pawns, -1);
  assert.equal(normal.leaderIdx, 1);
  assert.equal(normal.tier, 'normal');

  // Heat tier: leader >= 30% with >= 12% margin (2 finished + 1 far runner ~= 65%)
  pawns[1][1] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[1][2] = { status: 'on-path', pos: 45 };
  const heat = evaluateRivalryState(pawns, -1);
  assert.equal(heat.leaderIdx, 1);
  assert.ok(heat.tier === 'heat' || heat.tier === 'dethrone');

  // Dethrone tier: leader >= 75% (3 finished pawns + 1 on path)
  pawns[1][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[1][2] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[1][3] = { status: 'on-path', pos: 30 };
  const dethrone = evaluateRivalryState(pawns, -1);
  assert.equal(dethrone.leaderIdx, 1);
  assert.equal(dethrone.tier, 'dethrone');
  assert.ok(dethrone.leaderPct >= 75);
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

test('Lone token on safe square [5, 2] combines 7 cleanly and never blocks second die after split', () => {
  const pawns = createInitialPawns();
  const stats = createInitialPlayerStats();
  pawns[0][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[0][1] = { status: 'finished', pos: CENTER_HOME_POS };
  pawns[0][2] = { status: 'on-path', pos: 60 }; // safe star before coloured path
  // pawn 3 stays in base so match is ongoing

  // Tapping lone token at pos 60 with [5, 2] prioritizes combined 7 (60 -> 67)
  const tapChoice = resolvePawnTapMove(pawns, 0, 2, [5, 2], [5, 2], 0, false);
  assert.deepEqual(tapChoice, { dieIdx: 'combined', steps: 7 });

  // Even if user explicitly plays 2 first (60 -> 62), remaining 5 is NOT blocked by fullTurnRoll (62 -> 67)
  const out2 = executePawnMove(pawns, stats, 0, 2, 2, [5, 2], [5, 2]);
  assert.equal(out2.moved, true);
  assert.equal(pawns[0][2].pos, 62);
  assert.equal(canMovePawn(pawns, 0, 2, 5, [5, 2], [5]), true);
  const out5 = executePawnMove(pawns, stats, 0, 2, 5, [5, 2], [5]);
  assert.equal(out5.moved, true);
  assert.equal(pawns[0][2].pos, 67);
});

test('Gul or Pass prompts ONLY for lone token on full total roll, auto-passes unplayable split, and skips prompt for multi-token', () => {
  // 1) Lone token inside coloured path (pos 64) with [3, 2] -> combined 5 reaches Gul (69) & asks Gul/Pass
  const pawnsLoneCol = createInitialPawns();
  pawnsLoneCol[0][0] = { status: 'finished', pos: CENTER_HOME_POS };
  pawnsLoneCol[0][1] = { status: 'on-path', pos: 64 };
  const tapGul = resolvePawnTapMove(pawnsLoneCol, 0, 1, [3, 2], [3, 2], 0, false);
  assert.deepEqual(tapGul, { dieIdx: 'combined', steps: 5 });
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

test('Ad service deduplicates preloads, enforces readiness/timeout skip, and respects 35s ad-free grace period', async () => {
  resetAdServiceForTests();
  const prevWindow = (globalThis as { window?: unknown }).window;
  let preloadCount = 0;
  let ready = false;
  let showCalls = 0;
  let rewardedCalls = 0;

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

  try {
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

test('Local Pause/Resume and 1x Save Token work in Local/VS Bot and are disabled Online', () => {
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

  // 2. 1x Save Token protects human pawn from capture once per match, second capture succeeds
  // Put Seat 0 pawn at pos 5 -> moving 1 lands on pos 6 (shared track index matching Seat 1 pos 57? Let's use shared helper!)
  const p0Path6 = 6; // Global ring cell for Seat 0 pos 6
  const pawns = createInitialPawns();
  pawns[0][0] = { status: 'on-path', pos: p0Path6 - 1 }; // Moves +1 to reach Seat 0 pos 6 (global cell = 6, non-safe)
  // Find Seat 1 pos whose track coordinate matches Seat 0 pos 6
  const pawnsCaptureCheck = createInitialPawns();
  pawnsCaptureCheck[0][0] = { status: 'on-path', pos: 6 };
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
    saveTokenUsedThisMatch: [false, false, false, false, false],
  });

  // Make Seat 0 human for direct tap capture
  useGameStore.setState({
    players: useGameStore.getState().players.map((p, i) => (i === 0 ? { ...p, isAI: false } : p)),
  });
  useGameStore.getState().handleLocalPawnTap(0, 0);
  // Capture paused cleanly into Save Token prompt!
  assert.equal(useGameStore.getState().activeModal, 'saveToken');
  assert.equal(useGameStore.getState().pendingSaveToken?.victimSeat, 1);
  assert.equal(useGameStore.getState().pawns[1][0].status, 'on-path');

  // Victim chooses Save Token -> token stays protected on-path, saveTokenUsedThisMatch[1] becomes true
  useGameStore.getState().resolveSaveToken('save');
  assert.equal(useGameStore.getState().activeModal, null);
  assert.equal(useGameStore.getState().saveTokenUsedThisMatch[1], true);
  assert.equal(useGameStore.getState().pawns[1][0].status, 'on-path');
  assert.equal(useGameStore.getState().pawns[0][0].pos, 6);

  // Second capture on Seat 1 bypasses Save Token (1x limit spent) and captures immediately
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

test('Marvel Heroes tokens support all 10 hero styles, locomotion modes, Superhero Orchestra BGM, portraits, and WebGL shader celebrations', () => {
  // hero_mix resolves 5 distinct Marvel heroes across seats 0..4 including Hulk
  const heroMix = [0, 1, 2, 3, 4].map((seat) => resolveCharacterId('hero_mix', seat));
  assert.equal(new Set(heroMix).size, 5);
  assert.deepEqual(heroMix, ['hero_iron', 'hero_spidey', 'hero_cap', 'hero_thor', 'hero_hulk']);
  assert.equal(heroMix.every((id) => isMarvelHeroCharacter(id)), true);

  // Movie-accurate locomotion classification for Marvel heroes
  for (const flyer of ['hero_iron', 'hero_thor', 'hero_strange', 'hero_scarlet'] as const) {
    assert.equal(getTokenLocomotionMode(flyer), 'fly');
  }
  assert.equal(getTokenLocomotionMode('hero_spidey'), 'swing');
  assert.equal(getTokenLocomotionMode('hero_hulk'), 'leap');
  for (const walker of ['hero_cap', 'hero_panther', 'hero_widow', 'hero_wolverine'] as const) {
    assert.equal(getTokenLocomotionMode(walker), 'walk');
  }

  // Superhero Orchestra BGM track is registered and persists via runSdk
  assert.ok(MUSIC_TRACKS.some((t) => t.id === 'heroic-cinema'));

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

  assert.equal(getTokenDisplayBadge('hero_iron').title, 'Iron Man');
  assert.equal(getTokenDisplayBadge(null).title, 'Classic Champion');

  useGameStore.getState().startLocalMatch(false);
  useGameStore.getState().triggerTokenCelebration(0, 'center_home');
  const cel = useGameStore.getState().tokenCelebration;
  assert.ok(cel && cel.charId === 'hero_iron' && cel.tokenTitle === 'Iron Man');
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

    // 4. Royal Crown Board & Dice are Gems-Only: excluded from Free Daily Spin & Bonus Spin rotation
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

  // 2) At pos 58 with [6, 4] (total 10): single 6 (58->64) is blocked, while combined 10 (58->68) wins cleanly!
  const pawnsTotal10Inside = createInitialPawns();
  pawnsTotal10Inside[0][0] = { status: 'on-path', pos: 66 };
  pawnsTotal10Inside[0][1] = { status: 'on-path', pos: 67 };
  pawnsTotal10Inside[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
  pawnsTotal10Inside[0][3] = { status: 'on-path', pos: 58 };
  assert.equal(canMovePawn(pawnsTotal10Inside, 0, 3, 6, [6, 4], [6, 4]), false);
  assert.equal(canMovePawn(pawnsTotal10Inside, 0, 3, 10, [6, 4], [6, 4]), true);
  assert.deepEqual(resolvePawnTapMove(pawnsTotal10Inside, 0, 3, [6, 4], [6, 4], 0, false), {
    dieIdx: 'combined',
    steps: 10,
  });
  const aiPick58 = pickBestAIMove(pawnsTotal10Inside, 0, [6, 4], [6, 4], { personality: 'Strategist' });
  assert.ok(aiPick58.move);
  assert.equal(aiPick58.move.dieIdx, 'combined');
  assert.equal(aiPick58.move.steps, 10);

  // 3) At pos 59 with [6, 4] (total 10): combined 10 reaches Centre Home (Gul 69) cleanly
  pawnsTotal10Inside[0][3] = { status: 'on-path', pos: 59 };
  assert.equal(canMovePawn(pawnsTotal10Inside, 0, 3, 6, [6, 4], [6, 4]), false);
  assert.equal(canMovePawn(pawnsTotal10Inside, 0, 3, 10, [6, 4], [6, 4]), true);
  assert.deepEqual(resolvePawnTapMove(pawnsTotal10Inside, 0, 3, [6, 4], [6, 4], 0, false), {
    dieIdx: 'combined',
    steps: 10,
  });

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





