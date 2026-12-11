import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import {
  CENTER_HOME_POS,
  COLORED_PATH_START_POS,
  createInitialPawns,
  createSeededRng,
  evaluateTurnRollOutcome,
  getPawnPath,
  MAX_NO_MOVE_DOUBLE6_REROLLS,
} from '../src/game/rules';
import { createLudoCoreServer } from '../server/server.js';

import { useGameStore } from '../src/state/store';

async function emitAck<T = any>(socket: ClientSocket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${event}`)), 5000);
    socket.emit(event, payload, (res: T) => {
      clearTimeout(timer);
      resolve(res);
    });
  });
}

function createFixedDiceRng(sequence: number[]): () => number {
  let idx = 0;
  return () => {
    const face = sequence[idx % sequence.length];
    idx++;
    return (face - 0.5) / 6;
  };
}

async function waitFor(predicate: () => boolean, timeoutMs = 4000, intervalMs = 15): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`waitFor timed out after ${timeoutMs}ms`);
}

test('Authoritative multiplayer lifecycle: actionSeq ordering, duplicate action suppression, disconnect takeover + reconnect reclaim, and /api/tts rate limit', async () => {
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createSeededRng(777),
      disconnectGraceMs: 120,
    },
    ttsMaxPerMin: 4,
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let hostSocket: ClientSocket | null = null;
  let guestSocket: ClientSocket | null = null;
  let reconnectSocket: ClientSocket | null = null;

  try {
    hostSocket = ioClient(baseUrl, { transports: ['websocket'] });
    guestSocket = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => hostSocket!.on('connect', () => r())),
      new Promise<void>((r) => guestSocket!.on('connect', () => r())),
    ]);

    // 1. Create room & verify clean display name + 5 seats + actionSeq
    const createRes = await emitAck(hostSocket, 'ludo:create_room', {
      hostName: 'Anees',
      wish: [6, 5],
      timerConfig: { enabled: false, duration: 0 },
    });
    assert.equal(createRes.success, true);
    assert.ok(createRes.roomCode);
    assert.equal(createRes.roomState.seats[0].name, 'Anees');

    // 2. Join guest (Seat 1)
    const joinRes = await emitAck(guestSocket, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'Shahbaz',
      wish: [6, 4],
    });
    assert.equal(joinRes.success, true);
    assert.equal(joinRes.seatIndex, 1);
    assert.ok(joinRes.roomState.actionSeq > createRes.roomState.actionSeq);

    // 3. Start match -> collects monotonic actionSeq events
    const observedSeqs: number[] = [];
    const rollEvents: any[] = [];
    guestSocket.on('ludo:state_sync', (p) => {
      if (typeof p.actionSeq === 'number') observedSeqs.push(p.actionSeq);
    });
    guestSocket.on('ludo:dice_roll', (p) => rollEvents.push(p));

    const startRes = await emitAck(hostSocket, 'ludo:start_match', {
      token: createRes.playerToken,
    });
    assert.equal(startRes.success, true);

    // 4. Emit duplicate roll_dice with SAME clientActionId -> server executes ONLY ONCE
    const actionId = 'dup-test-roll-1';
    hostSocket.emit('ludo:roll_dice', {
      token: createRes.playerToken,
      useWish: false,
      clientActionId: actionId,
    });
    hostSocket.emit('ludo:roll_dice', {
      token: createRes.playerToken,
      useWish: false,
      clientActionId: actionId,
    });

    await new Promise((r) => setTimeout(r, 250));
    assert.equal(rollEvents.length, 1);
    assert.ok(observedSeqs.length >= 1);
    for (let i = 1; i < observedSeqs.length; i++) {
      assert.ok(observedSeqs[i] >= observedSeqs[i - 1]);
    }

    // 5. Disconnect Host while timer is OFF -> after 120ms grace, tempBotTakeover activates (isAI === true)
    let latestRoomState: any = null;
    guestSocket.on('ludo:room_updated', (s) => {
      latestRoomState = s;
    });
    hostSocket.disconnect();

    await new Promise((r) => setTimeout(r, 320));
    assert.ok(latestRoomState);
    assert.equal(latestRoomState.seats[0].connected, false);
    assert.equal(latestRoomState.seats[0].tempBotTakeover, true);
    assert.equal(latestRoomState.seats[0].isAI, true);

    // 6. Host reconnects with token -> tempBotTakeover clears and restores human control
    reconnectSocket = ioClient(baseUrl, { transports: ['websocket'] });
    await new Promise<void>((r) => reconnectSocket!.on('connect', () => r()));

    const reconRes = await emitAck(reconnectSocket, 'ludo:reconnect', {
      roomCode: createRes.roomCode,
      seatIndex: 0,
      playerToken: createRes.playerToken,
    });
    assert.equal(reconRes.success, true);
    assert.equal(reconRes.roomState.seats[0].connected, true);
    assert.equal(reconRes.roomState.seats[0].tempBotTakeover, false);
    assert.equal(reconRes.roomState.seats[0].isAI, false);

    // 7. Verify /api/tts validation & per-IP rate limiting (limit set to 3/min for test)
    const tooLongRes = await fetch(`${baseUrl}/api/tts?text=${'a'.repeat(210)}&lang=en`);
    assert.equal(tooLongRes.status, 400);

    // 3 allowed hits (upstream fetch may return 200 or 502 depending on network; status != 429)
    for (let i = 0; i < 3; i++) {
      const okRes = await fetch(`${baseUrl}/api/tts?text=hello&lang=en`);
      assert.notEqual(okRes.status, 429);
    }
    const throttledRes = await fetch(`${baseUrl}/api/tts?text=hello&lang=en`);
    assert.equal(throttledRes.status, 429);
  } finally {
    hostSocket?.disconnect();
    guestSocket?.disconnect();
    reconnectSocket?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Online timeout before rolling triggers authoritative auto-roll + AI move (not a skipped turn)', async () => {
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createFixedDiceRng([4, 2]),
      tickIntervalMs: 25,
      autoPlayRollDelayMs: 60,
      autoPlayMoveDelayMs: 50,
      turnPassDelayMs: 40,
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let hostSocket: ClientSocket | null = null;
  let guestSocket: ClientSocket | null = null;

  try {
    hostSocket = ioClient(baseUrl, { transports: ['websocket'] });
    guestSocket = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => hostSocket!.on('connect', () => r())),
      new Promise<void>((r) => guestSocket!.on('connect', () => r())),
    ]);

    const createRes = await emitAck(hostSocket, 'ludo:create_room', {
      hostName: 'Anees',
      wish: [6, 5],
      timerConfig: { enabled: true, duration: 60 },
    });
    assert.equal(createRes.success, true);

    const joinRes = await emitAck(guestSocket, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'Shahbaz',
      wish: [6, 4],
    });
    assert.equal(joinRes.success, true);

    const rollEvents: any[] = [];
    hostSocket.on('ludo:dice_roll', (ev) => rollEvents.push(ev));

    const startRes = await emitAck(hostSocket, 'ludo:start_match', {
      token: createRes.playerToken,
    });
    assert.equal(startRes.success, true);

    const room = roomManager.getInternalRoomForTest(createRes.roomCode);
    assert.ok(room && room.match);
    // Place Seat 0 pawn 0 on open track so dice [4, 2] move it cleanly from pos 5 -> 11
    room.match.pawns[0][0] = { status: 'on-path', pos: 5 };
    // Force immediate timeout before rolling
    room.match.turnExpiresAt = Date.now() - 20;

    // Wait for auto-roll + both moves + clean advance to Seat 1
    await waitFor(
      () => room.match!.currentPlayer === 1 && !room.match!.turnAutoPlay && !room.match!.hasRolled,
      3000,
    );

    assert.equal(rollEvents.length, 1);
    assert.equal(rollEvents[0].player, 0);
    assert.equal(rollEvents[0].isAutoPlay, true);
    assert.deepEqual(rollEvents[0].dice, [4, 2]);
    assert.equal(room.match.pawns[0][0].pos, 11);
    assert.ok(room.match.turnExpiresAt && room.match.turnExpiresAt > Date.now());
  } finally {
    hostSocket?.disconnect();
    guestSocket?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Online timeout after rolling auto-plays remaining dice and handles normal advance + earned extra turn cleanly', async () => {
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createFixedDiceRng([3, 2, 6, 6]),
      tickIntervalMs: 25,
      autoPlayRollDelayMs: 60,
      autoPlayMoveDelayMs: 50,
      turnPassDelayMs: 40,
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let hostSocket: ClientSocket | null = null;
  let guestSocket: ClientSocket | null = null;

  try {
    hostSocket = ioClient(baseUrl, { transports: ['websocket'] });
    guestSocket = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => hostSocket!.on('connect', () => r())),
      new Promise<void>((r) => guestSocket!.on('connect', () => r())),
    ]);

    const createRes = await emitAck(hostSocket, 'ludo:create_room', {
      hostName: 'Anees',
      wish: [6, 5],
      timerConfig: { enabled: true, duration: 60 },
    });
    const joinRes = await emitAck(guestSocket, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'Shahbaz',
      wish: [6, 4],
    });
    assert.equal(joinRes.success, true);

    await emitAck(hostSocket, 'ludo:start_match', { token: createRes.playerToken });
    const room = roomManager.getInternalRoomForTest(createRes.roomCode);
    assert.ok(room && room.match);

    // Part A: Seat 0 has 2 pawns on track, manually rolls [3, 2], plays die 0 (3 steps), then times out with [2] left
    room.match.pawns[0][0] = { status: 'on-path', pos: 5 };
    room.match.pawns[0][1] = { status: 'on-path', pos: 12 };

    const rollAck = await emitAck(hostSocket, 'ludo:roll_dice', {
      token: createRes.playerToken,
      useWish: false,
      clientActionId: 'after-roll-1',
    });
    assert.equal(rollAck.success, true);
    assert.deepEqual(room.match.dice, [3, 2]);

    await new Promise((r) => setTimeout(r, 140));
    const moveAck = await emitAck(hostSocket, 'ludo:move_pawn', {
      token: createRes.playerToken,
      pawnIdx: 0,
      steps: 3,
      dieIndex: 0,
      clientActionId: 'after-roll-move-1',
    });
    assert.equal(moveAck.success, true);
    assert.equal(room.match.pawns[0][0].pos, 8);
    assert.deepEqual(room.match.movesAvailable, [2]);

    // Expire clock with 1 die remaining -> auto-plays remaining 2 steps and advances to Seat 1
    room.match.turnExpiresAt = Date.now() - 20;
    await waitFor(
      () => room.match!.currentPlayer === 1 && !room.match!.turnAutoPlay && !room.match!.hasRolled,
      3000,
    );
    const totalSeat0Pos = room.match.pawns[0][0].pos + room.match.pawns[0][1].pos;
    assert.equal(totalSeat0Pos, 22); // 8 + 12 + 2

    // Part B: Seat 1 rolls Double 6 [6, 6] manually, then times out before moving -> auto-plays both 6s & keeps Bonus Turn!
    room.match.pawns[1][0] = { status: 'on-path', pos: 5 };
    room.match.pawns[1][1] = { status: 'on-path', pos: 12 };

    const roll66 = await emitAck(guestSocket, 'ludo:roll_dice', {
      token: joinRes.playerToken,
      useWish: false,
      clientActionId: 'after-roll-66',
    });
    assert.equal(roll66.success, true);
    assert.deepEqual(room.match.dice, [6, 6]);
    assert.equal(room.match.extraTurnEarned, true);

    room.match.turnExpiresAt = Date.now() - 20;
    await waitFor(
      () =>
        room.match!.currentPlayer === 1 &&
        !room.match!.hasRolled &&
        !room.match!.turnAutoPlay &&
        room.match!.turnExpiresAt !== null &&
        room.match!.turnExpiresAt > Date.now(),
      3000,
    );
    // Both 6s were executed (either deploying from base to pos 0 or advancing +6/+6)
    const seat1Progress = room.match.pawns[1].reduce(
      (sum, p) => sum + (p.status === 'on-path' ? p.pos + 1 : p.status === 'finished' ? 70 : 0),
      0,
    );
    assert.ok(seat1Progress > (5 + 1) + (12 + 1));
  } finally {
    hostSocket?.disconnect();
    guestSocket?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Online timeout on pendingGul auto-resolves as Pass (pos 64) without hanging the match', async () => {
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createFixedDiceRng([3, 2]),
      tickIntervalMs: 25,
      autoPlayRollDelayMs: 60,
      autoPlayMoveDelayMs: 50,
      turnPassDelayMs: 40,
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let hostSocket: ClientSocket | null = null;
  let guestSocket: ClientSocket | null = null;

  try {
    hostSocket = ioClient(baseUrl, { transports: ['websocket'] });
    guestSocket = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => hostSocket!.on('connect', () => r())),
      new Promise<void>((r) => guestSocket!.on('connect', () => r())),
    ]);

    const createRes = await emitAck(hostSocket, 'ludo:create_room', {
      hostName: 'Anees',
      wish: [6, 5],
      timerConfig: { enabled: true, duration: 60 },
    });
    await emitAck(guestSocket, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'Shahbaz',
      wish: [6, 4],
    });
    await emitAck(hostSocket, 'ludo:start_match', { token: createRes.playerToken });

    const room = roomManager.getInternalRoomForTest(createRes.roomCode);
    assert.ok(room && room.match);

    // Seat 0 has 1 lone active runner 5 steps from Centre Home (64 + 5 = 69)
    room.match.pawns[0][0] = { status: 'on-path', pos: 64 };

    let gulPromptReceived: any = null;
    hostSocket.on('ludo:gul_prompt', (p) => {
      gulPromptReceived = p;
    });

    await emitAck(hostSocket, 'ludo:roll_dice', {
      token: createRes.playerToken,
      useWish: false,
      clientActionId: 'gul-roll',
    });
    await new Promise((r) => setTimeout(r, 140));

    // Move lone pawn 0 by full combined sum (3 + 2 = 5) -> enters pendingGul prompt
    await emitAck(hostSocket, 'ludo:move_pawn', {
      token: createRes.playerToken,
      pawnIdx: 0,
      steps: 5,
      dieIndex: 'combined',
      clientActionId: 'gul-move',
    });

    await waitFor(() => !!gulPromptReceived && !!room.match!.pendingGul, 2000);
    assert.equal(room.match.pendingGul?.pawnIdx, 0);

    // Expire clock while pendingGul is awaiting user decision -> must auto-resolve as PASS and advance turn
    room.match.turnExpiresAt = Date.now() - 20;

    await waitFor(
      () =>
        room.match!.pendingGul === null &&
        room.match!.pawns[0][0].status === 'on-path' &&
        room.match!.pawns[0][0].pos === 64 &&
        room.match!.currentPlayer === 1 &&
        !room.match!.hasRolled &&
        !room.match!.turnAutoPlay,
      3000,
    );

    assert.ok(room.match.turnExpiresAt && room.match.turnExpiresAt > Date.now());
  } finally {
    hostSocket?.disconnect();
    guestSocket?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Late manual roll_dice, move_pawn, and gul_choice inputs during turnAutoPlay are rejected', async () => {
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createFixedDiceRng([4, 2]),
      tickIntervalMs: 25,
      autoPlayRollDelayMs: 420,
      autoPlayMoveDelayMs: 200,
      turnPassDelayMs: 50,
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let hostSocket: ClientSocket | null = null;
  let guestSocket: ClientSocket | null = null;

  try {
    hostSocket = ioClient(baseUrl, { transports: ['websocket'] });
    guestSocket = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => hostSocket!.on('connect', () => r())),
      new Promise<void>((r) => guestSocket!.on('connect', () => r())),
    ]);

    const createRes = await emitAck(hostSocket, 'ludo:create_room', {
      hostName: 'Anees',
      wish: [6, 5],
      timerConfig: { enabled: true, duration: 60 },
    });
    await emitAck(guestSocket, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'Shahbaz',
      wish: [6, 4],
    });
    await emitAck(hostSocket, 'ludo:start_match', { token: createRes.playerToken });

    const room = roomManager.getInternalRoomForTest(createRes.roomCode);
    assert.ok(room && room.match);
    room.match.pawns[0][0] = { status: 'on-path', pos: 5 };

    const rejectedEvents: any[] = [];
    hostSocket.on('ludo:action_rejected', (ev) => rejectedEvents.push(ev));

    // Expire turn timer -> server enters turnAutoPlay and auto-rolls, waiting 420ms before moving
    room.match.turnExpiresAt = Date.now() - 20;
    await waitFor(() => room.match!.turnAutoPlay === true && room.match!.hasRolled === true, 2000);

    // Send late manual roll, move, and gul_choice while turnAutoPlay === true
    const [lateRoll, lateMove, lateGul] = await Promise.all([
      emitAck(hostSocket, 'ludo:roll_dice', {
        token: createRes.playerToken,
        useWish: false,
        clientActionId: 'late-roll',
      }),
      emitAck(hostSocket, 'ludo:move_pawn', {
        token: createRes.playerToken,
        pawnIdx: 0,
        steps: 4,
        dieIndex: 0,
        clientActionId: 'late-move',
      }),
      emitAck(hostSocket, 'ludo:gul_choice', {
        token: createRes.playerToken,
        choice: 'pass',
        clientActionId: 'late-gul',
      }),
    ]);

    assert.deepEqual(lateRoll, { success: false, error: 'Turn timed out, auto-playing' });
    assert.deepEqual(lateMove, { success: false, error: 'Turn timed out, auto-playing' });
    assert.deepEqual(lateGul, { success: false, error: 'Turn timed out, auto-playing' });
    assert.equal(rejectedEvents.length, 3);

    // Ensure auto-play still finishes cleanly after rejecting late manual inputs
    await waitFor(
      () => room.match!.currentPlayer === 1 && !room.match!.turnAutoPlay,
      3000,
    );
    assert.equal(room.match.pawns[0][0].pos, 11);
  } finally {
    hostSocket?.disconnect();
    guestSocket?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Local Pass & Play timeout auto-resolves gulPass, dismisses coachSkip, and auto-plays remaining moves', async () => {
  // Prepare a 5-human local match so AI seats do not interfere with assertions
  const st0 = useGameStore.getState();
  const fiveHumans = st0.players.map((p, i) => ({ ...p, isAI: false, name: `Human ${i + 1}` }));
  useGameStore.setState({
    players: fiveHumans,
    prefs: { ...st0.prefs, turnTimerEnabled: true, turnTimerDuration: 60 },
  });

  useGameStore.getState().startLocalMatch(false);

  // Case 1: Timeout on pendingGulMove ('gulPass' modal open) -> closes modal and auto-PASSES (keeps pawn on pos 64, advances turn)
  const pawnsGul = useGameStore.getState().pawns.map((row) => row.map((p) => ({ ...p })));
  pawnsGul[0][0] = { status: 'on-path', pos: 64 };
  useGameStore.setState({
    pawns: pawnsGul,
    currentPlayer: 0,
    hasRolled: true,
    isRolling: false,
    dice: [3, 2],
    movesAvailable: [3, 2],
    selectedDieIndex: 0,
    activeModal: 'gulPass',
    pendingGulMove: { pawnIdx: 0, steps: 5, dieIdx: 'combined' },
    turnSecondsLeft: 1,
    turnAutoPlay: false,
  });

  useGameStore.getState().tickLocalTimer();
  assert.equal(useGameStore.getState().activeModal, null);
  assert.equal(useGameStore.getState().pendingGulMove, null);
  assert.equal(useGameStore.getState().pawns[0][0].status, 'on-path');
  assert.equal(useGameStore.getState().pawns[0][0].pos, 64);
  assert.equal(useGameStore.getState().turnAutoPlay, true);

  // Wait for turn to pass to seat 1 cleanly
  await waitFor(
    () =>
      useGameStore.getState().currentPlayer === 1 &&
      !useGameStore.getState().hasRolled &&
      !useGameStore.getState().turnAutoPlay &&
      useGameStore.getState().turnSecondsLeft === 60,
    3000,
  );

  // Restore currentPlayer to 0 for Case 2
  useGameStore.setState({ currentPlayer: 0 });

  // Case 2: Timeout with coachSkip modal open after rolling -> dismisses coachSkip, auto-plays remaining die, advances turn
  const pawnsCoach = useGameStore.getState().pawns.map((row) => row.map((p) => ({ ...p })));
  pawnsCoach[0][0] = { status: 'home', pos: -1 };
  pawnsCoach[0][1] = { status: 'on-path', pos: 12 };
  useGameStore.setState({
    pawns: pawnsCoach,
    currentPlayer: 0,
    hasRolled: true,
    isRolling: false,
    dice: [4, 2],
    movesAvailable: [4],
    selectedDieIndex: 0,
    activeModal: 'coachSkip',
    pendingCoachMove: { pawnIdx: 1, steps: 4, dieIdx: 0 },
    turnSecondsLeft: 1,
    turnAutoPlay: false,
  });

  useGameStore.getState().tickLocalTimer();
  assert.equal(useGameStore.getState().activeModal, null);
  assert.equal(useGameStore.getState().turnAutoPlay, true);

  // Late manual tap while turnAutoPlay === true must be ignored
  useGameStore.getState().handleLocalPawnTap(0, 1);
  assert.equal(useGameStore.getState().pawns[0][1].pos, 12);

  await waitFor(
    () =>
      useGameStore.getState().currentPlayer === 1 &&
      !useGameStore.getState().turnAutoPlay &&
      useGameStore.getState().turnSecondsLeft === 60,
    3000,
  );
  assert.equal(useGameStore.getState().pawns[0][1].pos, 16);

  // Case 3: Timeout before rolling -> auto-rolls & plays (or transitions cleanly) without forfeiting before rolling
  const pawnsBeforeRoll = useGameStore.getState().pawns.map((row) => row.map((p) => ({ ...p })));
  pawnsBeforeRoll[1][0] = { status: 'on-path', pos: 5 };
  useGameStore.setState({
    pawns: pawnsBeforeRoll,
    currentPlayer: 1,
    hasRolled: false,
    isRolling: false,
    movesAvailable: [],
    turnSecondsLeft: 1,
    turnAutoPlay: false,
  });

  useGameStore.getState().tickLocalTimer();
  assert.equal(useGameStore.getState().turnAutoPlay, true);
  assert.equal(useGameStore.getState().isRolling, true);

  // Wait for roll + auto-play move(s) to finish and reset turnAutoPlay cleanly
  await waitFor(
    () =>
      !useGameStore.getState().turnAutoPlay &&
      !useGameStore.getState().isRolling &&
      useGameStore.getState().turnSecondsLeft === 60,
    6000,
  );
  // Total seat 1 progress increased from initial pos 5 (score 6) — either advancing pawn 0 or deploying a new pawn on a 6
  const seat1LocalProgress = useGameStore.getState().pawns[1].reduce(
    (sum, p) => sum + (p.status === 'on-path' ? p.pos + 1 : p.status === 'finished' ? 70 : 0),
    0,
  );
  assert.ok(seat1LocalProgress > 6);

  useGameStore.getState().exitMatchToMenu();
});

test('Room-scoped WebRTC voice signaling relay: join/leave/mute broadcasts, offer/answer/ICE relay, cross-room isolation, and disconnect cleanup', async () => {
  const { getVoiceIceServers } = await import('../src/network/voiceCallManager');
  const defaultIce = getVoiceIceServers();
  assert.ok(
    defaultIce.some((s) =>
      Array.isArray(s.urls)
        ? s.urls.includes('stun:stun.l.google.com:19302')
        : s.urls === 'stun:stun.l.google.com:19302',
    ),
  );
  assert.ok(
    defaultIce.some((s) =>
      Array.isArray(s.urls)
        ? s.urls.includes('stun:stun1.l.google.com:19302')
        : s.urls === 'stun:stun1.l.google.com:19302',
    ),
  );

  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createSeededRng(404),
      disconnectGraceMs: 120,
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let roomAHost: ClientSocket | null = null;
  let roomAGuest: ClientSocket | null = null;
  let roomBHost: ClientSocket | null = null;

  try {
    roomAHost = ioClient(baseUrl, { transports: ['websocket'] });
    roomAGuest = ioClient(baseUrl, { transports: ['websocket'] });
    roomBHost = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => roomAHost!.on('connect', () => r())),
      new Promise<void>((r) => roomAGuest!.on('connect', () => r())),
      new Promise<void>((r) => roomBHost!.on('connect', () => r())),
    ]);

    // Create Room A (host + guest) and separate Room B (host)
    const createA = await emitAck(roomAHost, 'ludo:create_room', {
      hostName: 'Anees',
      wish: [6, 5],
      timerConfig: { enabled: false, duration: 0 },
    });
    assert.equal(createA.success, true);

    const joinA = await emitAck(roomAGuest, 'ludo:join_room', {
      roomCode: createA.roomCode,
      playerName: 'Shahbaz',
      wish: [6, 4],
    });
    assert.equal(joinA.success, true);

    const createB = await emitAck(roomBHost, 'ludo:create_room', {
      hostName: 'Intruder',
      wish: [6, 5],
      timerConfig: { enabled: false, duration: 0 },
    });
    assert.equal(createB.success, true);

    let latestParticipantsA: any[] = [];
    const offersToGuest: any[] = [];
    const answersToHost: any[] = [];
    const iceToGuest: any[] = [];
    const muteBroadcastsA: any[] = [];
    const offersToRoomAHost: any[] = [];

    roomAHost.on('voice:participants', (p) => {
      latestParticipantsA = p.participants || [];
    });
    roomAHost.on('voice:answer', (p) => answersToHost.push(p));
    roomAHost.on('voice:offer', (p) => offersToRoomAHost.push(p));
    roomAHost.on('voice:mute-state', (p) => muteBroadcastsA.push(p));

    roomAGuest.on('voice:offer', (p) => offersToGuest.push(p));
    roomAGuest.on('voice:ice', (p) => iceToGuest.push(p));

    // 1. Both Room A players opt in to live voice call
    const joinVoiceHost = await emitAck(roomAHost, 'voice:join', {
      token: createA.playerToken,
      isMuted: false,
    });
    assert.equal(joinVoiceHost.success, true);
    assert.equal(joinVoiceHost.participants.length, 1);

    const joinVoiceGuest = await emitAck(roomAGuest, 'voice:join', {
      token: joinA.playerToken,
      isMuted: false,
    });
    assert.equal(joinVoiceGuest.success, true);
    assert.equal(joinVoiceGuest.participants.length, 2);

    await waitFor(() => latestParticipantsA.length === 2, 1500);

    // 2. Same-room WebRTC signaling relay: offer, answer, ICE
    const offerAck = await emitAck(roomAHost, 'voice:offer', {
      token: createA.playerToken,
      targetSocketId: roomAGuest.id,
      sdp: { type: 'offer', sdp: 'v=0\r\nfake-offer-sdp' },
    });
    assert.equal(offerAck.success, true);

    const answerAck = await emitAck(roomAGuest, 'voice:answer', {
      token: joinA.playerToken,
      targetSocketId: roomAHost.id,
      sdp: { type: 'answer', sdp: 'v=0\r\nfake-answer-sdp' },
    });
    assert.equal(answerAck.success, true);

    const iceAck = await emitAck(roomAHost, 'voice:ice', {
      token: createA.playerToken,
      targetSocketId: roomAGuest.id,
      candidate: { candidate: 'candidate:1 1 udp 2122260223 192.0.2.1 54400 typ host' },
    });
    assert.equal(iceAck.success, true);

    await waitFor(
      () => offersToGuest.length === 1 && answersToHost.length === 1 && iceToGuest.length === 1,
      1500,
    );
    assert.equal(offersToGuest[0].fromSocketId, roomAHost.id);
    assert.equal(offersToGuest[0].fromSeat, 0);
    assert.equal(answersToHost[0].fromSocketId, roomAGuest.id);
    assert.equal(answersToHost[0].fromSeat, 1);
    assert.equal(iceToGuest[0].fromSocketId, roomAHost.id);

    // 3. Cross-room isolation: Room B host CANNOT relay offer/answer/ICE into Room A
    const [crossOffer, crossAnswer, crossIce] = await Promise.all([
      emitAck(roomBHost, 'voice:offer', {
        token: createB.playerToken,
        targetSocketId: roomAHost.id,
        sdp: { type: 'offer', sdp: 'cross-room-attempt' },
      }),
      emitAck(roomBHost, 'voice:answer', {
        token: createB.playerToken,
        targetSocketId: roomAHost.id,
        sdp: { type: 'answer', sdp: 'cross-room-attempt' },
      }),
      emitAck(roomBHost, 'voice:ice', {
        token: createB.playerToken,
        targetSocketId: roomAGuest.id,
        candidate: { candidate: 'cross-room-ice' },
      }),
    ]);
    assert.equal(crossOffer.success, false);
    assert.equal(crossAnswer.success, false);
    assert.equal(crossIce.success, false);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(offersToRoomAHost.length, 0);
    assert.equal(iceToGuest.length, 1);

    // 4. Mute state sync enforces authoritative seat index
    const muteAck = await emitAck(roomAGuest, 'voice:mute-state', {
      token: joinA.playerToken,
      seat: 0, // Attempt to spoof seat 0 -> server must override with seat 1
      isMuted: true,
    });
    assert.equal(muteAck.success, true);
    assert.equal(muteAck.seat, 1);
    assert.equal(muteAck.isMuted, true);
    await waitFor(
      () =>
        muteBroadcastsA.some((m) => m.seat === 1 && m.isMuted === true) &&
        latestParticipantsA.some((p) => p.seatIndex === 1 && p.isMuted === true),
      1500,
    );

    // 5. Disconnect cleans up voice participant and notifies room
    roomAGuest.disconnect();
    await waitFor(() => latestParticipantsA.length === 1 && latestParticipantsA[0].seatIndex === 0, 1500);

    // 6. Explicit voice:leave removes remaining host cleanly
    const leaveAck = await emitAck(roomAHost, 'voice:leave', { token: createA.playerToken });
    assert.equal(leaveAck.success, true);
    await waitFor(() => latestParticipantsA.length === 0, 1500);
  } finally {
    roomAHost?.disconnect();
    roomAGuest?.disconnect();
    roomBHost?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Private voice:whisper delivers clip only to target seat, emits metadata-only transparent notice by default, and enforces bot/disconnect/rate-limit/size guards', async () => {
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createSeededRng(707),
      disconnectGraceMs: 120,
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let hostSock: ClientSocket | null = null;
  let guest1Sock: ClientSocket | null = null;
  let guest2Sock: ClientSocket | null = null;

  try {
    hostSock = ioClient(baseUrl, { transports: ['websocket'] });
    guest1Sock = ioClient(baseUrl, { transports: ['websocket'] });
    guest2Sock = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => hostSock!.on('connect', () => r())),
      new Promise<void>((r) => guest1Sock!.on('connect', () => r())),
      new Promise<void>((r) => guest2Sock!.on('connect', () => r())),
    ]);

    const createRes = await emitAck(hostSock, 'ludo:create_room', {
      hostName: 'HostOne',
      wish: [6, 5],
      fillBots: true,
      timerConfig: { enabled: false, duration: 0 },
    });
    assert.equal(createRes.success, true);

    const join1 = await emitAck(guest1Sock, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'GuestOne',
      wish: [6, 4],
    });
    const join2 = await emitAck(guest2Sock, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'GuestTwo',
      wish: [5, 4],
    });
    assert.equal(join1.success, true);
    assert.equal(join2.success, true);

    // Start match so seats 3 and 4 become AI bots
    const startRes = await emitAck(hostSock, 'ludo:start_match', { token: createRes.playerToken });
    assert.equal(startRes.success, true);

    const guest1Whispers: any[] = [];
    const guest2Whispers: any[] = [];
    const guest2Notices: any[] = [];
    guest1Sock.on('voice:whisper', (p) => guest1Whispers.push(p));
    guest2Sock.on('voice:whisper', (p) => guest2Whispers.push(p));
    guest2Sock.on('ludo:whisper_notice', (p) => guest2Notices.push(p));

    const sampleClip = Buffer.alloc(4800, 0x2a);

    // 1. Reject targeting a bot seat (seat 3)
    const botAttempt = await emitAck(hostSock, 'voice:whisper', {
      token: createRes.playerToken,
      toSeats: [3],
      clip: sampleClip,
      mimeType: 'audio/webm',
      duration: 2,
    });
    assert.equal(botAttempt.success, false);

    // 2. Reject oversized clip (> 60_000 bytes)
    const hugeAttempt = await emitAck(hostSock, 'voice:whisper', {
      token: createRes.playerToken,
      toSeats: [1],
      clip: Buffer.alloc(60_500, 0x41),
      mimeType: 'audio/webm',
      duration: 6,
    });
    assert.equal(hugeAttempt.success, false);

    // 3. Valid binary whisper from Host (seat 0) -> GuestOne (seat 1) with spoofed duration overridden by server
    const okRes = await emitAck(hostSock, 'voice:whisper', {
      token: createRes.playerToken,
      toSeats: [1],
      clip: sampleClip,
      mimeType: 'audio/mp4',
      duration: 999,
    });
    assert.equal(okRes.success, true);
    assert.deepEqual(okRes.deliveredTo, [1]);
    assert.equal(okRes.duration, 2); // 4800 / 2500 rounded = 2s (ignores spoofed 999)

    await waitFor(() => guest1Whispers.length === 1 && guest2Notices.length === 1, 1500);
    assert.equal(Buffer.compare(Buffer.from(guest1Whispers[0].clip), sampleClip), 0);
    assert.equal(guest1Whispers[0].mimeType, 'audio/mp4');
    assert.equal(guest1Whispers[0].duration, 2);
    assert.equal(guest1Whispers[0].fromSeat, 0);
    // GuestTwo must NEVER receive the private audio clip, only the metadata notice
    assert.equal(guest2Whispers.length, 0);
    assert.equal(guest2Notices[0].fromSeat, 0);
    assert.deepEqual(guest2Notices[0].toSeats, [1]);
    assert.equal((guest2Notices[0] as any).clip, undefined);

    // 4. 5s rate limit prevents immediate repeat whisper from Host
    const rateLimited = await emitAck(hostSock, 'voice:whisper', {
      token: createRes.playerToken,
      toSeats: [2],
      clip: sampleClip,
      mimeType: 'audio/webm',
      duration: 2,
    });
    assert.equal(rateLimited.success, false);

    // 5. Host enables Secret Whispers -> GuestOne whispers to Host, GuestTwo sees NO notice
    let roomUpdatedSecret = false;
    hostSock.on('ludo:room_updated', (r) => {
      if (r?.secretWhispers === true) roomUpdatedSecret = true;
    });
    hostSock.emit('ludo:toggle_secret_whispers', {
      token: createRes.playerToken,
      secretWhispers: true,
    });
    await waitFor(() => roomUpdatedSecret, 1500);

    const hostWhispers: any[] = [];
    hostSock.on('voice:whisper', (p) => hostWhispers.push(p));

    const secretWhisper = await emitAck(guest1Sock, 'voice:whisper', {
      token: join1.playerToken,
      toSeats: [0],
      clip: sampleClip,
      mimeType: 'audio/webm',
      duration: 2,
    });
    assert.equal(secretWhisper.success, true);
    await waitFor(() => hostWhispers.length === 1, 1500);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(guest2Notices.length, 1); // No new notice in secret mode
    assert.equal(guest2Whispers.length, 0);

    // 6. Disconnected player cannot receive whispers
    let guest1Disconnected = false;
    hostSock.on('ludo:room_updated', (r) => {
      if (r?.seats?.[1]?.connected === false) guest1Disconnected = true;
    });
    guest1Sock.disconnect();
    await waitFor(() => guest1Disconnected, 1500);
    const offlineTargetAttempt = await emitAck(guest2Sock, 'voice:whisper', {
      token: join2.playerToken,
      toSeats: [1],
      clip: sampleClip,
      mimeType: 'audio/webm',
      duration: 2,
    });
    assert.equal(offlineTargetAttempt.success, false);
  } finally {
    hostSock?.disconnect();
    guest1Sock?.disconnect();
    guest2Sock?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Binary ludo:voice enforces 80KB limit & server duration, and server syncs AI dialogue lineIdx identically to all players', async () => {
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createSeededRng(909),
      tickIntervalMs: 25,
      autoPlayRollDelayMs: 50,
      autoPlayMoveDelayMs: 50,
      turnPassDelayMs: 40,
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let hostSock: ClientSocket | null = null;
  let guestSock: ClientSocket | null = null;

  try {
    hostSock = ioClient(baseUrl, { transports: ['websocket'] });
    guestSock = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => hostSock!.on('connect', () => r())),
      new Promise<void>((r) => guestSock!.on('connect', () => r())),
    ]);

    const createRes = await emitAck(hostSock, 'ludo:create_room', {
      hostName: 'Anees',
      wish: [6, 5],
      fillBots: true,
      timerConfig: { enabled: true, duration: 60 },
    });
    const joinRes = await emitAck(guestSock, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'Shahbaz',
      wish: [6, 4],
    });
    assert.equal(joinRes.success, true);

    const hostVoices: any[] = [];
    const guestVoices: any[] = [];
    const hostAiLines: any[] = [];
    const guestAiLines: any[] = [];

    hostSock.on('ludo:voice', (v) => hostVoices.push(v));
    guestSock.on('ludo:voice', (v) => guestVoices.push(v));
    hostSock.on('ludo:ai_dialogue', (d) => hostAiLines.push(d));
    guestSock.on('ludo:ai_dialogue', (d) => guestAiLines.push(d));

    // 1. Public voice note > 80_000 bytes is rejected
    const tooLargeVoice = await emitAck(hostSock, 'ludo:voice', {
      token: createRes.playerToken,
      audio: Buffer.alloc(81_000, 0x33),
      mimeType: 'audio/webm',
    });
    assert.equal(tooLargeVoice.success, false);

    // 2. Valid binary MP4/AAC voice note <= 80_000 bytes is broadcast as binary with computed duration
    const voicePayload = Buffer.alloc(7500, 0x55);
    const okVoice = await emitAck(hostSock, 'ludo:voice', {
      token: createRes.playerToken,
      audio: voicePayload,
      mimeType: 'audio/mp4;codecs=mp4a.40.2',
      duration: 99,
    });
    assert.equal(okVoice.success, true);
    assert.equal(okVoice.duration, 3); // 7500 / 2500 = 3s

    await waitFor(() => hostVoices.length === 1 && guestVoices.length === 1, 1500);
    assert.equal(Buffer.compare(Buffer.from(guestVoices[0].audio), voicePayload), 0);
    assert.equal(guestVoices[0].mimeType, 'audio/mp4');
    assert.equal(guestVoices[0].duration, 3);

    // 3. Start match & advance turns to Seat 2 (AI Bot) -> Host & Guest receive identical synced AI dialogue lineIdx
    await emitAck(hostSock, 'ludo:start_match', { token: createRes.playerToken });
    const room = roomManager.getInternalRoomForTest(createRes.roomCode);
    assert.ok(room && room.match);

    // Trigger Seat 0 and Seat 1 quick turns or jump to Seat 1 turn finishing so Seat 2 bot takes turn & rolls
    room.match.currentPlayer = 1;
    room.match.hasRolled = true;
    room.match.movesAvailable = [];
    room.match.extraTurnEarned = false;
    room.match.turnExpiresAt = Date.now() - 10;

    await waitFor(() => hostAiLines.length >= 1 && guestAiLines.length >= 1, 2500);
    assert.equal(hostAiLines[0].seatIdx, guestAiLines[0].seatIdx);
    assert.equal(hostAiLines[0].event, guestAiLines[0].event);
    assert.equal(hostAiLines[0].lineIdx, guestAiLines[0].lineIdx);
    assert.ok(hostAiLines[0].lineIdx >= 0 && hostAiLines[0].lineIdx < 10);
    assert.equal((hostAiLines[0] as any).text, undefined);
  } finally {
    hostSock?.disconnect();
    guestSock?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Online multiplayer allows dieIndex combined sprints (e.g. 6+5=11) on multi-token boards without triggering lone-token Gul', async () => {
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createFixedDiceRng([6, 5]),
      tickIntervalMs: 50,
      turnPassDelayMs: 60,
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let hostSock: ClientSocket | null = null;
  let guestSock: ClientSocket | null = null;

  try {
    hostSock = ioClient(baseUrl, { transports: ['websocket'] });
    guestSock = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => hostSock!.on('connect', () => r())),
      new Promise<void>((r) => guestSock!.on('connect', () => r())),
    ]);

    const createRes = await emitAck(hostSock, 'ludo:create_room', {
      hostName: 'Anees',
      wish: [6, 5],
      timerConfig: { enabled: true, duration: 60 },
    });
    await emitAck(guestSock, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'Shahbaz',
      wish: [6, 4],
    });
    await emitAck(hostSock, 'ludo:start_match', { token: createRes.playerToken });

    const room = roomManager.getInternalRoomForTest(createRes.roomCode);
    assert.ok(room && room.match);
    // Multi-token board: two active on-path tokens for seat 0
    room.match.pawns[0][0] = { status: 'on-path', pos: 6 };
    room.match.pawns[0][1] = { status: 'on-path', pos: 20 };

    const rollAck = await emitAck(hostSock, 'ludo:roll_dice', {
      token: createRes.playerToken,
      useWish: false,
      clientActionId: 'combo-roll',
    });
    assert.equal(rollAck.success, true);
    assert.deepEqual(room.match.movesAvailable, [6, 5]);
    await new Promise((r) => setTimeout(r, 140));

    // Double-click combined sprint on pawn #1 while pawn #0 is also on-path
    const moveAck = await emitAck(hostSock, 'ludo:move_pawn', {
      token: createRes.playerToken,
      pawnIdx: 1,
      steps: 11,
      dieIndex: 'combined',
      clientActionId: 'combo-sprint',
    });
    assert.equal(moveAck.success, true);
    assert.equal(room.match.pawns[0][1].pos, 31);
    assert.equal(room.match.movesAvailable.length, 0);
    assert.equal(room.match.pendingGul, null);
  } finally {
    hostSock?.disconnect();
    guestSock?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Online multiplayer enforces Wish 4-roll delay, wish change reset, and 1x No More Wish lock', async () => {
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createFixedDiceRng([2, 3]),
      tickIntervalMs: 50,
      turnPassDelayMs: 60,
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let hostSock: ClientSocket | null = null;
  let guestSock: ClientSocket | null = null;

  try {
    hostSock = ioClient(baseUrl, { transports: ['websocket'] });
    guestSock = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => hostSock!.on('connect', () => r())),
      new Promise<void>((r) => guestSock!.on('connect', () => r())),
    ]);

    const createRes = await emitAck(hostSock, 'ludo:create_room', {
      hostName: 'HostWish',
      timerConfig: { enabled: false, duration: 30 },
    });
    const joinRes = await emitAck(guestSock, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'GuestWish',
    });
    await emitAck(hostSock, 'ludo:start_match', { token: createRes.playerToken });

    const room = roomManager.getInternalRoomForTest(createRes.roomCode);
    assert.ok(room && room.match);
    assert.equal(room.seats[0].wishSet, false);
    assert.equal(room.seats[0].wishRollsRemaining, 0);

    // Setting Wish during match starts 4-roll delay (6,6 sanitizes to 6,5)
    const setAck = await emitAck(hostSock, 'ludo:update_wish', {
      token: createRes.playerToken,
      wish: [6, 6],
    });
    assert.equal(setAck.success, true);
    assert.equal(room.seats[0].wishSet, true);
    assert.equal(room.seats[0].wishRollsRemaining, 4);
    assert.deepEqual(room.seats[0].wish, [6, 5]);

    // Roll 1 with useWish=true while countdown=4: ignored and decrements to 3
    room.match.currentPlayer = 0;
    room.match.hasRolled = false;
    room.seats[0].lastActionTime = 0;
    const earlyAck = await emitAck(hostSock, 'ludo:roll_dice', {
      token: createRes.playerToken,
      useWish: true,
      clientActionId: 'wish-early-1',
    });
    assert.equal(earlyAck.success, true);
    assert.deepEqual(room.match.dice, [2, 3]);
    assert.equal(room.seats[0].wishRollsRemaining, 3);
    assert.equal(room.seats[0].wishUsed, false);

    // Changing Wish resets countdown back to 4
    const changeAck = await emitAck(hostSock, 'ludo:update_wish', {
      token: createRes.playerToken,
      wish: [5, 4],
    });
    assert.equal(changeAck.success, true);
    assert.equal(room.seats[0].wishRollsRemaining, 4);
    assert.deepEqual(room.seats[0].wish, [5, 4]);

    // Burn 4 rolls down to 0
    for (let i = 0; i < 4; i++) {
      room.match.currentPlayer = 0;
      room.match.hasRolled = false;
      room.match.movesAvailable = [];
      room.seats[0].lastActionTime = 0;
      const burnAck = await emitAck(hostSock, 'ludo:roll_dice', {
        token: createRes.playerToken,
        useWish: false,
        clientActionId: `wish-burn-${i}`,
      });
      assert.equal(burnAck.success, true);
    }
    assert.equal(room.seats[0].wishRollsRemaining, 0);
    assert.equal(room.seats[0].wishUsed, false);

    // Now rolling with useWish=true grants [5, 4] and locks wishUsed=true
    room.match.currentPlayer = 0;
    room.match.hasRolled = false;
    room.match.movesAvailable = [];
    room.seats[0].lastActionTime = 0;
    const grantAck = await emitAck(hostSock, 'ludo:roll_dice', {
      token: createRes.playerToken,
      useWish: true,
      clientActionId: 'wish-grant',
    });
    assert.equal(grantAck.success, true);
    assert.deepEqual(room.match.dice, [5, 4]);
    assert.equal(room.seats[0].wishUsed, true);

    // Guest can set and then clear their Wish before using it
    const guestSetAck = await emitAck(guestSock, 'ludo:update_wish', {
      token: joinRes.playerToken,
      wish: [4, 3],
    });
    assert.equal(guestSetAck.success, true);
    assert.equal(room.seats[1].wishSet, true);
    assert.equal(room.seats[1].wishRollsRemaining, 4);

    const guestClearAck = await emitAck(guestSock, 'ludo:update_wish', {
      token: joinRes.playerToken,
      clear: true,
    });
    assert.equal(guestClearAck.success, true);
    assert.equal(room.seats[1].wishSet, false);
    assert.equal(room.seats[1].wishRollsRemaining, 0);

    // Further wish changes/clears are rejected once wishUsed=true ("✓ No More Wish")
    const lockedAck = await emitAck(hostSock, 'ludo:update_wish', {
      token: createRes.playerToken,
      wish: [3, 2],
    });
    assert.equal(lockedAck.success, false);
    const lockedClearAck = await emitAck(hostSock, 'ludo:update_wish', {
      token: createRes.playerToken,
      clear: true,
    });
    assert.equal(lockedClearAck.success, false);
  } finally {
    hostSock?.disconnect();
    guestSock?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('5-seat multiplayer enforces Transparent Whispers default, bilateral Block/Unblock filtering, and rate-limited Reports', async () => {
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createSeededRng(2026),
      tickIntervalMs: 50,
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let s0: ClientSocket | null = null;
  let s1: ClientSocket | null = null;
  let s2: ClientSocket | null = null;

  try {
    s0 = ioClient(baseUrl, { transports: ['websocket'] });
    s1 = ioClient(baseUrl, { transports: ['websocket'] });
    s2 = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => s0!.on('connect', () => r())),
      new Promise<void>((r) => s1!.on('connect', () => r())),
      new Promise<void>((r) => s2!.on('connect', () => r())),
    ]);

    const createRes = await emitAck(s0, 'ludo:create_room', {
      hostName: 'SeatZero',
      timerConfig: { enabled: false, duration: 0 },
    });
    assert.equal(createRes.success, true);
    // Transparent mode must be the default
    assert.equal(createRes.roomState.secretWhispers, false);

    const join1 = await emitAck(s1, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'SeatOne',
    });
    const join2 = await emitAck(s2, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'SeatTwo',
    });
    assert.equal(join1.seatIndex, 1);
    assert.equal(join2.seatIndex, 2);

    const s0Chats: any[] = [];
    const s1Chats: any[] = [];
    const s2Chats: any[] = [];
    const s0Reactions: any[] = [];
    const s2Voices: any[] = [];
    const s1Notices: any[] = [];
    const s2Offers: any[] = [];

    s0.on('ludo:chat', (m) => s0Chats.push(m));
    s1.on('ludo:chat', (m) => s1Chats.push(m));
    s2.on('ludo:chat', (m) => s2Chats.push(m));
    s0.on('ludo:reaction', (r) => s0Reactions.push(r));
    s2.on('ludo:voice', (v) => s2Voices.push(v));
    s1.on('ludo:whisper_notice', (n) => s1Notices.push(n));
    s2.on('voice:offer', (o) => s2Offers.push(o));

    // Seat 0 blocks Seat 2
    const blockAck = await emitAck(s0, 'ludo:block_seat', {
      token: createRes.playerToken,
      targetSeat: 2,
    });
    assert.equal(blockAck.success, true);
    assert.deepEqual(blockAck.seatBlocks[0], [2]);

    // Self-block and out-of-range seats rejected
    const selfBlock = await emitAck(s0, 'ludo:block_seat', {
      token: createRes.playerToken,
      targetSeat: 0,
    });
    assert.equal(selfBlock.success, false);
    const invalidSeatBlock = await emitAck(s0, 'ludo:block_seat', {
      token: createRes.playerToken,
      targetSeat: 5,
    });
    assert.equal(invalidSeatBlock.success, false);

    // Chat from Seat 2 -> delivered to Seat 1, filtered from Seat 0
    s2.emit('ludo:chat', { token: join2.playerToken, text: 'Ping from 2' });
    // Chat from Seat 0 -> delivered to Seat 1, filtered from Seat 2 (bilateral!)
    s0.emit('ludo:chat', { token: createRes.playerToken, text: 'Ping from 0' });
    // Reaction from Seat 2 -> filtered from Seat 0
    s2.emit('ludo:reaction', { token: join2.playerToken, emoji: '🔥' });
    // Voice note from Seat 0 -> filtered from Seat 2
    s0.emit('ludo:voice', {
      token: createRes.playerToken,
      clip: Buffer.alloc(64, 0xab),
      mimeType: 'audio/webm',
    });
    // WebRTC offer targeting Seat 2's socket -> filtered by bilateral block
    s0.emit('voice:offer', {
      token: createRes.playerToken,
      toSocketId: s2.id,
      sdp: { type: 'offer', sdp: 'v=0' },
    });

    await waitFor(() => s1Chats.length >= 2);
    await new Promise((r) => setTimeout(r, 80));

    assert.equal(s0Chats.some((c) => c.seatIndex === 2), false);
    assert.equal(s2Chats.some((c) => c.seatIndex === 0), false);
    assert.equal(s1Chats.some((c) => c.seatIndex === 0), true);
    assert.equal(s1Chats.some((c) => c.seatIndex === 2), true);
    assert.equal(s0Reactions.some((r) => r.seatIndex === 2), false);
    assert.equal(s2Voices.some((v) => v.seatIndex === 0), false);
    assert.equal(s2Offers.length, 0);

    // Whisper from Seat 0 -> Seat 2 fails bilaterally; Seat 0 -> Seat 1 succeeds and emits transparent notice
    const blockedWhisper = await emitAck(s0, 'voice:whisper', {
      token: createRes.playerToken,
      toSeats: [2],
      clip: Buffer.alloc(64, 0xcd),
      mimeType: 'audio/webm',
    });
    assert.equal(blockedWhisper.success, false);
    assert.match(String(blockedWhisper.error), /Blocked between players/i);

    const okWhisper = await emitAck(s0, 'voice:whisper', {
      token: createRes.playerToken,
      toSeats: [1],
      clip: Buffer.alloc(64, 0xef),
      mimeType: 'audio/webm',
    });
    assert.equal(okWhisper.success, true);
    await waitFor(() => s1Notices.length >= 1);
    assert.equal(s1Notices[0].fromSeat, 0);

    // Unblock Seat 2 restores delivery
    const unblockAck = await emitAck(s0, 'ludo:unblock_seat', {
      token: createRes.playerToken,
      targetSeat: 2,
    });
    assert.equal(unblockAck.success, true);
    assert.deepEqual(unblockAck.seatBlocks[0], []);

    // Report Seat validation + sanitization + 15s cooldown
    const badReason = await emitAck(s0, 'ludo:report_seat', {
      token: createRes.playerToken,
      targetSeat: 2,
      reason: 'Made Up Reason',
    });
    assert.equal(badReason.success, false);

    const goodReport = await emitAck(s0, 'ludo:report_seat', {
      token: createRes.playerToken,
      targetSeat: 2,
      reason: 'Harassment / Bullying',
      details: '<script>rude</script> behavior',
    });
    assert.equal(goodReport.success, true);

    const cooldownReport = await emitAck(s0, 'ludo:report_seat', {
      token: createRes.playerToken,
      targetSeat: 1,
      reason: 'Spam / Disruptive',
    });
    assert.equal(cooldownReport.success, false);
    assert.match(String(cooldownReport.error), /wait/i);
  } finally {
    s0?.disconnect();
    s1?.disconnect();
    s2?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Authoritative server enforces Strict Full-Total ("Poora-Total") rule for lone active token inside coloured stretch (64..68)', async () => {
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      // Roll 1: [2, 3] (blocked on lone pos 65) -> Roll 2: [6, 3] (legal with Base tokens) -> Roll 3: [5, 3] (blocked on [home, home, 67, 65])
      rng: createFixedDiceRng([2, 3, 6, 3, 5, 3]),
      tickIntervalMs: 30,
      turnPassDelayMs: 60,
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let hostSock: ClientSocket | null = null;
  let guestSock: ClientSocket | null = null;

  try {
    hostSock = ioClient(baseUrl, { transports: ['websocket'] });
    guestSock = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => hostSock!.on('connect', () => r())),
      new Promise<void>((r) => guestSock!.on('connect', () => r())),
    ]);

    const createRes = await emitAck(hostSock, 'ludo:create_room', {
      hostName: 'PooraHost',
      timerConfig: { enabled: false, duration: 0 },
    });
    await emitAck(guestSock, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'PooraGuest',
    });
    await emitAck(hostSock, 'ludo:start_match', { token: createRes.playerToken });

    const room = roomManager.getInternalRoomForTest(createRes.roomCode);
    assert.ok(room && room.match);

    // 1. Lone active token inside coloured home stretch (pos 65), 1 finished (69), 2 in Base (-1)
    room.match.pawns[0][0] = { status: 'finished', pos: 69 };
    room.match.pawns[0][1] = { status: 'home', pos: -1 };
    room.match.pawns[0][2] = { status: 'home', pos: -1 };
    room.match.pawns[0][3] = { status: 'on-path', pos: 65 };

    // Roll [2, 3] -> 0 legal moves -> server marks "No usable moves!", ignores illegal single-die move, and auto-passes turn
    const rollBlocked = await emitAck(hostSock, 'ludo:roll_dice', {
      token: createRes.playerToken,
      useWish: false,
      clientActionId: 'poora-blocked-roll',
    });
    assert.equal(rollBlocked.success, true);
    assert.deepEqual(room.match.dice, [2, 3]);
    assert.match(room.match.lastEventText, /No usable moves!/i);

    room.seats[0].lastActionTime = 0;
    await emitAck(hostSock, 'ludo:move_pawn', {
      token: createRes.playerToken,
      pawnIdx: 3,
      steps: 2,
      dieIndex: 0,
      clientActionId: 'poora-reject-2',
    });
    assert.equal(room.match.pawns[0][3].pos, 65);
    assert.deepEqual(room.match.movesAvailable, []);

    // Turn auto-passes cleanly to Seat 1
    await waitFor(() => room.match!.currentPlayer === 1, 2000);
    assert.equal(room.match.pawns[0][3].pos, 65);

    // 2. Same lone-token board rolling [6, 3] -> legal because 6 deploys Base token and 3 advances pos 65->68
    room.match.currentPlayer = 0;
    room.match.hasRolled = false;
    room.match.movesAvailable = [];
    room.seats[0].lastActionTime = 0;
    const roll63 = await emitAck(hostSock, 'ludo:roll_dice', {
      token: createRes.playerToken,
      useWish: false,
      clientActionId: 'poora-63-roll',
    });
    assert.equal(roll63.success, true);
    assert.deepEqual(room.match.dice, [6, 3]);
    assert.deepEqual(room.match.movesAvailable, [6, 3]);

    room.seats[0].lastActionTime = 0;
    const move3First = await emitAck(hostSock, 'ludo:move_pawn', {
      token: createRes.playerToken,
      pawnIdx: 3,
      steps: 3,
      dieIndex: 1,
      clientActionId: 'poora-63-move3',
    });
    assert.equal(move3First.success, true);
    assert.equal(room.match.pawns[0][3].pos, 68);
    assert.deepEqual(room.match.movesAvailable, [6]);

    room.seats[0].lastActionTime = 0;
    const deploy6Second = await emitAck(hostSock, 'ludo:move_pawn', {
      token: createRes.playerToken,
      pawnIdx: 1,
      steps: 6,
      dieIndex: 0,
      clientActionId: 'poora-63-deploy6',
    });
    assert.equal(deploy6Second.success, true);
    await waitFor(() => room.match!.pawns[0][1].pos === 0, 1000).catch(() => {});
    assert.equal(room.match.pawns[0][1].pos, 0);

    // 3. Multi-token board: 2 in Base, pos 67 (needs 2) and pos 65 (needs 4), rolling [5, 3]
    //    -> 0 usable complete-roll moves -> rejects single die 3 and auto-passes turn!
    room.match.pawns[0][0] = { status: 'home', pos: -1 };
    room.match.pawns[0][1] = { status: 'home', pos: -1 };
    room.match.pawns[0][2] = { status: 'on-path', pos: 67 };
    room.match.pawns[0][3] = { status: 'on-path', pos: 65 };
    room.match.currentPlayer = 0;
    room.match.hasRolled = false;
    room.match.movesAvailable = [];
    room.seats[0].lastActionTime = 0;

    const roll53 = await emitAck(hostSock, 'ludo:roll_dice', {
      token: createRes.playerToken,
      useWish: false,
      clientActionId: 'poora-53-multi-blocked',
    });
    assert.equal(roll53.success, true);
    assert.deepEqual(room.match.dice, [5, 3]);
    assert.match(room.match.lastEventText, /No usable moves!/i);

    room.seats[0].lastActionTime = 0;
    await emitAck(hostSock, 'ludo:move_pawn', {
      token: createRes.playerToken,
      pawnIdx: 3,
      steps: 3,
      dieIndex: 1,
      clientActionId: 'poora-53-reject-3',
    });
    assert.equal(room.match.pawns[0][3].pos, 65);
    await waitFor(() => room.match!.currentPlayer === 1, 2000);
  } finally {
    hostSock?.disconnect();
    guestSock?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Sync hardening: actionSeq deduplication, match_started/state_sync flags, request_sync, and leave_room cleanup', async () => {
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createFixedDiceRng([4, 2]),
      tickIntervalMs: 30,
      autoPlayRollDelayMs: 60,
      autoPlayMoveDelayMs: 50,
      turnPassDelayMs: 40,
      disconnectGraceMs: 15_000,
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let hostSock: ClientSocket | null = null;
  let guestSock: ClientSocket | null = null;
  let guest2Sock: ClientSocket | null = null;

  try {
    hostSock = ioClient(baseUrl, { transports: ['websocket'] });
    guestSock = ioClient(baseUrl, { transports: ['websocket'] });
    guest2Sock = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => hostSock!.on('connect', () => r())),
      new Promise<void>((r) => guestSock!.on('connect', () => r())),
      new Promise<void>((r) => guest2Sock!.on('connect', () => r())),
    ]);

    const createRes = await emitAck(hostSock, 'ludo:create_room', {
      hostName: 'SyncHost',
      fillBots: false,
      secretWhispers: true,
      timerConfig: { enabled: false, duration: 0 },
    });
    assert.equal(createRes.success, true);

    const joinRes = await emitAck(guestSock, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'TempGuest',
    });
    assert.equal(joinRes.success, true);
    assert.equal(joinRes.seatIndex, 1);

    // 1. Pre-match ludo:leave_room frees Seat 1 cleanly so a new guest can claim Seat 1
    const leavePre = await emitAck(guestSock, 'ludo:leave_room', {
      token: joinRes.playerToken,
    });
    assert.equal(leavePre.success, true);

    const join2Res = await emitAck(guest2Sock, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'SyncGuest',
    });
    assert.equal(join2Res.success, true);
    assert.equal(join2Res.seatIndex, 1);

    // 2. match_started & state_sync payloads carry authoritative fillBots & secretWhispers
    let matchStartedPayload: any = null;
    let stateSyncPayload: any = null;
    guest2Sock.on('ludo:match_started', (p) => {
      matchStartedPayload = p;
    });
    guest2Sock.on('ludo:state_sync', (p) => {
      stateSyncPayload = p;
    });

    await emitAck(hostSock, 'ludo:start_match', { token: createRes.playerToken });
    await waitFor(() => !!matchStartedPayload, 1500);
    assert.equal(matchStartedPayload.fillBots, false);
    assert.equal(matchStartedPayload.secretWhispers, true);

    await emitAck(hostSock, 'ludo:roll_dice', {
      token: createRes.playerToken,
      useWish: false,
      clientActionId: 'sync-roll-1',
    });
    await waitFor(() => !!stateSyncPayload, 1500);
    assert.equal(stateSyncPayload.fillBots, false);
    assert.equal(stateSyncPayload.secretWhispers, true);

    // 3. ludo:request_sync returns authoritative current snapshot
    const syncRes = await emitAck(guest2Sock, 'ludo:request_sync', {
      token: join2Res.playerToken,
    });
    assert.equal(syncRes.success, true);
    assert.equal(syncRes.roomState.started, true);
    assert.equal(syncRes.roomState.fillBots, false);
    assert.equal(syncRes.roomState.secretWhispers, true);

    // 4. Client store deduplicates identical actionSeq (room_updated + state_sync) and preserves reconnect state
    useGameStore.getState().setRoomJoined({
      roomCode: createRes.roomCode,
      seatIndex: 1,
      amHost: false,
      roomState: syncRes.roomState,
    });
    useGameStore.setState({ penaltySaveUsedThisMatch: [0, 1, 0, 0, 0] });

    const seqNow = useGameStore.getState().lastActionSeq;
    // Same actionSeq with stale event text must be ignored unless forceSync: true
    useGameStore.getState().applyServerRoomUpdate({
      ...syncRes.roomState,
      actionSeq: seqNow,
      match: { ...syncRes.roomState.match, lastEventText: 'SHOULD_BE_DEDUPED' },
    });
    assert.notEqual(useGameStore.getState().bannerText, 'SHOULD_BE_DEDUPED');

    // Reconnecting to same room via setRoomJoined preserves local match-scoped penaltySave count & updates via forceSync
    useGameStore.getState().setRoomJoined({
      roomCode: createRes.roomCode,
      seatIndex: 1,
      amHost: false,
      roomState: {
        ...syncRes.roomState,
        match: { ...syncRes.roomState.match, lastEventText: 'RECONNECTED_SYNCED' },
      },
    });
    assert.deepEqual(useGameStore.getState().penaltySaveUsedThisMatch, [0, 1, 0, 0, 0]);
    assert.equal(useGameStore.getState().bannerText, 'RECONNECTED_SYNCED');

    useGameStore.getState().leaveOnlineRoomLocal();

    // 5. Mid-match ludo:leave_room immediately activates bot takeover (no 15s grace stall)
    const room = roomManager.getInternalRoomForTest(createRes.roomCode);
    assert.ok(room);
    assert.equal(room.seats[1].isAI, false);
    const leaveActive = await emitAck(guest2Sock, 'ludo:leave_room', {
      token: join2Res.playerToken,
    });
    assert.equal(leaveActive.success, true);
    assert.equal(room.seats[1].connected, false);
    assert.equal(room.seats[1].tempBotTakeover, true);
    assert.equal(room.seats[1].isAI, true);
  } finally {
    hostSock?.disconnect();
    guestSock?.disconnect();
    guest2Sock?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Authoritative multiplayer enforces 3-token partial capture and contested-pair abandonment auto-capture without enemy bonus turn', async () => {
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createSeededRng(101),
      disconnectGraceMs: 2000,
      turnPassDelayMs: 60,
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let hostSock: ClientSocket | null = null;
  let guestSock: ClientSocket | null = null;

  try {
    hostSock = ioClient(baseUrl, { transports: ['websocket'] });
    guestSock = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => hostSock!.on('connect', () => r())),
      new Promise<void>((r) => guestSock!.on('connect', () => r())),
    ]);

    const createRes = await emitAck(hostSock, 'ludo:create_room', {
      hostName: 'HostOne',
      wish: [6, 5],
      fillBots: false,
      timerConfig: { enabled: false, duration: 0 },
    });
    assert.equal(createRes.success, true);

    const joinRes = await emitAck(guestSock, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'GuestTwo',
      wish: [6, 4],
    });
    assert.equal(joinRes.success, true);

    const startRes = await emitAck(hostSock, 'ludo:start_match', { token: createRes.playerToken });
    assert.equal(startRes.success, true);

    const room = roomManager.getInternalRoomForTest(createRes.roomCode);
    assert.ok(room && room.match);

    // Find a shared non-safe square between Seat 0 and Seat 1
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

    // Case 1: Seat 1 attacks Seat 0's 3-token stack -> captures ONLY 3rd token, 2 survive
    room.match.currentPlayer = 1;
    room.match.hasRolled = true;
    room.match.dice = [3, 4];
    room.match.movesAvailable = [3, 4];
    room.match.pawns[0][0] = { status: 'on-path', pos: p0Pos };
    room.match.pawns[0][1] = { status: 'on-path', pos: p0Pos };
    room.match.pawns[0][2] = { status: 'on-path', pos: p0Pos };
    room.match.pawns[1][0] = { status: 'on-path', pos: p1Pos - 3 };

    guestSock.emit('ludo:move_pawn', {
      token: joinRes.playerToken,
      pawnIdx: 0,
      steps: 3,
      dieIndex: 0,
      autoConfirmGul: false,
      clientActionId: 'mp-cap-3rd-1',
    });

    await waitFor(() => room.match!.pawns[0][2].status === 'home', 1500);
    assert.equal(room.match.pawns[0][0].status, 'on-path');
    assert.equal(room.match.pawns[0][1].status, 'on-path');
    assert.equal(room.match.pawns[1][0].pos, p1Pos);
    assert.equal(room.match.playerStats[1].captures_made, 1);

    // Case 2: Now Seat 0 has Pair (pawns 0 & 1) at p0Pos with Seat 1 token (pawn 0) sitting on it.
    // Seat 0 rolls [3, 5] and moves pawn 0 via 'combined' (8 steps) -> pawn 1 auto-captures back to base with ZERO enemy credit/bonus turn!
    room.match.currentPlayer = 0;
    room.match.hasRolled = true;
    room.match.extraTurnEarned = false;
    room.match.extraTurnReason = null;
    room.match.dice = [3, 5];
    room.match.movesAvailable = [3, 5];
    room.match.turnContestedStackNodes = [];
    room.match.turnStartCaptures = [];
    room.match.turnRequiredCaptures = 0;
    room.match.turnCapturesMade = 0;
    room.match.turnCandidatePawns = [];
    room.match.turnMidTurnMissedCandidates = [];
    room.match.turnCapturingPawns = [];
    // Reset stats to isolate abandonment credit check
    room.match.playerStats[1].captures_made = 0;
    room.match.playerStats[0].times_captured = 0;

    hostSock.emit('ludo:move_pawn', {
      token: createRes.playerToken,
      pawnIdx: 0,
      steps: 8,
      dieIndex: 'combined',
      autoConfirmGul: false,
      clientActionId: 'mp-abandon-pair-1',
    });

    await waitFor(() => room.match!.pawns[0][1].status === 'home' && room.match!.currentPlayer !== 0, 2000);
    assert.equal(room.match.pawns[0][0].pos, p0Pos + 8);
    assert.equal(room.match.pawns[0][1].status, 'home');
    assert.equal(room.match.pawns[0][1].pos, -1);
    assert.equal(room.match.playerStats[1].captures_made, 0);
    assert.equal(room.match.playerStats[0].times_captured, 0);
    assert.equal(room.match.currentPlayer, 1); // Normal clockwise turn advance, no enemy bonus turn
  } finally {
    hostSock?.disconnect();
    guestSock?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Authoritative multiplayer enforces required=2 quota, attributes mid-turn 2nd-capture penalty accurately, and cancels bonus turn', async () => {
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createFixedDiceRng([3, 5, 3, 5]),
      tickIntervalMs: 25,
      disconnectGraceMs: 2000,
      turnPassDelayMs: 40,
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  let hostSock: ClientSocket | null = null;
  let guestSock: ClientSocket | null = null;

  try {
    hostSock = ioClient(baseUrl, { transports: ['websocket'] });
    guestSock = ioClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => hostSock!.on('connect', () => r())),
      new Promise<void>((r) => guestSock!.on('connect', () => r())),
    ]);

    const createRes = await emitAck(hostSock, 'ludo:create_room', {
      hostName: 'HostQuota',
      wish: [6, 5],
      fillBots: false,
      timerConfig: { enabled: false, duration: 0 },
    });
    assert.equal(createRes.success, true);

    const joinRes = await emitAck(guestSock, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'GuestQuota',
      wish: [6, 4],
    });
    assert.equal(joinRes.success, true);

    const startRes = await emitAck(hostSock, 'ludo:start_match', { token: createRes.playerToken });
    assert.equal(startRes.success, true);

    const room = roomManager.getInternalRoomForTest(createRes.roomCode);
    assert.ok(room && room.match);

    const path0 = getPawnPath(0);
    const path1 = getPawnPath(1);
    const isSafe = (sp: { isHome?: boolean; c: number; r: number }) =>
      Boolean(sp.isHome) || (sp.c === 2 && sp.r === 4) || (sp.c === 0 && sp.r === 3);

    // Find sequential pair (p0 + 3 hits seqA, p0 + 3 + 5 hits seqB) and independent square sepB
    let seqA0 = -1;
    let seqA1 = -1;
    let seqB1 = -1;
    for (let i = 15; i <= 42; i++) {
      const sA = path0[i];
      const sB = path0[i + 5];
      if (!sA || !sB || isSafe(sA) || isSafe(sB)) continue;
      const mA = path1.findIndex((s, idx) => idx >= 5 && idx < COLORED_PATH_START_POS && s.arm === sA.arm && s.c === sA.c && s.r === sA.r);
      const mB = path1.findIndex((s, idx) => idx >= 5 && idx < COLORED_PATH_START_POS && s.arm === sB.arm && s.c === sB.c && s.r === sB.r);
      if (mA >= 0 && mB >= 0 && Math.abs(mA - mB) > 2) {
        seqA0 = i;
        seqA1 = mA;
        seqB1 = mB;
        break;
      }
    }
    assert.ok(seqA0 >= 15 && seqA1 >= 5 && seqB1 >= 5);

    let sepB0 = -1;
    let sepB1 = -1;
    for (let i = 15; i <= 50; i++) {
      if (Math.abs(i - seqA0) < 10) continue;
      const sp = path0[i];
      if (!sp || isSafe(sp)) continue;
      const m = path1.findIndex((s, idx) => idx >= 5 && idx < COLORED_PATH_START_POS && s.arm === sp.arm && s.c === sp.c && s.r === sp.r);
      if (m >= 0) {
        sepB0 = i;
        sepB1 = m;
        break;
      }
    }
    assert.ok(sepB0 >= 15 && sepB1 >= 5);

    // Case 1: 2 separate tokens (Token A = pawn 0 captures with 3, Token B = pawn 1 has capture with 5, Token C = pawn 2 skips with 5)
    room.match.pawns = createInitialPawns();
    room.match.pawns[0][0] = { status: 'on-path', pos: seqA0 - 3 };
    room.match.pawns[0][1] = { status: 'on-path', pos: sepB0 - 5 };
    room.match.pawns[0][2] = { status: 'on-path', pos: 0 };
    room.match.pawns[1][0] = { status: 'on-path', pos: seqA1 };
    room.match.pawns[1][1] = { status: 'on-path', pos: sepB1 };

    const roll1 = await emitAck(hostSock, 'ludo:roll_dice', {
      token: createRes.playerToken,
      useWish: false,
      clientActionId: 'mp-q2-roll-1',
    });
    assert.equal(roll1.success, true);
    assert.equal(room.match.turnRequiredCaptures, 2);

    await new Promise((r) => setTimeout(r, 120));
    const moveA = await emitAck(hostSock, 'ludo:move_pawn', {
      token: createRes.playerToken,
      pawnIdx: 0,
      steps: 3,
      dieIndex: 0,
      clientActionId: 'mp-q2-cap-a',
    });
    assert.equal(moveA.success, true);
    assert.equal(room.match.extraTurnEarned, true);
    assert.deepEqual(room.match.turnPendingSecondCapturePawns, [1]);

    await new Promise((r) => setTimeout(r, 120));
    const skipC = await emitAck(hostSock, 'ludo:move_pawn', {
      token: createRes.playerToken,
      pawnIdx: 2,
      steps: 5,
      dieIndex: 0,
      clientActionId: 'mp-q2-skip-c',
    });
    assert.equal(skipC.success, true);

    await waitFor(() => room.match!.currentPlayer === 1 && !room.match!.hasRolled, 1500);
    assert.equal(room.match.pawns[0][0].status, 'on-path'); // Token A stays safe
    assert.equal(room.match.pawns[0][1].status, 'home'); // ONLY Token B penalized
    assert.equal(room.match.playerStats[0].penalties, 1);
    assert.equal(room.match.currentPlayer, 1); // Bonus turn cancelled

    // Case 2: Same token (Token A = pawn 0) has sequential captures on 3 then 5, takes #1 then Token C skips #2 -> Token A returns to base & bonus turn cancels
    room.match.currentPlayer = 0;
    room.match.hasRolled = false;
    room.match.movesAvailable = [];
    room.match.extraTurnEarned = false;
    room.match.extraTurnReason = null;
    room.match.playerStats[0].penalties = 0;
    room.match.pawns = createInitialPawns();
    room.match.pawns[0][0] = { status: 'on-path', pos: seqA0 - 3 };
    room.match.pawns[0][2] = { status: 'on-path', pos: 0 };
    room.match.pawns[1][0] = { status: 'on-path', pos: seqA1 };
    room.match.pawns[1][1] = { status: 'on-path', pos: seqB1 };

    room.seats[0].lastActionTime = 0;
    const roll2 = await emitAck(hostSock, 'ludo:roll_dice', {
      token: createRes.playerToken,
      useWish: false,
      clientActionId: 'mp-q2-roll-2',
    });
    assert.equal(roll2.success, true);
    assert.equal(room.match.turnRequiredCaptures, 2);

    await new Promise((r) => setTimeout(r, 120));
    const moveSeq1 = await emitAck(hostSock, 'ludo:move_pawn', {
      token: createRes.playerToken,
      pawnIdx: 0,
      steps: 3,
      dieIndex: 0,
      clientActionId: 'mp-q2-seq-1',
    });
    assert.equal(moveSeq1.success, true);
    assert.deepEqual(room.match.turnPendingSecondCapturePawns, [0]);

    await new Promise((r) => setTimeout(r, 120));
    const moveSeqSkip = await emitAck(hostSock, 'ludo:move_pawn', {
      token: createRes.playerToken,
      pawnIdx: 2,
      steps: 5,
      dieIndex: 0,
      clientActionId: 'mp-q2-seq-skip',
    });
    assert.equal(moveSeqSkip.success, true);

    await waitFor(() => room.match!.currentPlayer === 1 && !room.match!.hasRolled, 1500);
    assert.equal(room.match.pawns[0][0].status, 'home'); // Same Token A returns to base
    assert.equal(room.match.pawns[0][2].status, 'on-path');
    assert.equal(room.match.playerStats[0].penalties, 1);
    assert.equal(room.match.currentPlayer, 1);
  } finally {
    hostSock?.disconnect();
    guestSock?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Client and Server produce identical roll outcomes across edge cases, and server bounds [6,6] no-move rerolls cleanly', async () => {
  // Sequence:
  // 1) [1, 6] (base-deploy + colored entry parity)
  // 2) [5, 3] (complete-roll blocked no-move roll parity)
  // 3) [6, 6] x3 (no-move double-6: rerolls twice, caps on 3rd to pass turn to Seat 1!)
  const diceSeq = [1, 6, 5, 3, 6, 6, 6, 6, 6, 6];
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createFixedDiceRng(diceSeq),
      turnPassDelayMs: 60,
      aiDelayMs: 60,
    },
  });

  let hostSock: ClientSocket | null = null;
  let guestSock: ClientSocket | null = null;

  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const url = `http://127.0.0.1:${addr.port}`;

    hostSock = ioClient(url, { transports: ['websocket'] });
    guestSock = ioClient(url, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((res) => hostSock!.once('connect', () => res())),
      new Promise<void>((res) => guestSock!.once('connect', () => res())),
    ]);

    const createRes = await emitAck(hostSock, 'ludo:create_room', {
      hostName: 'HostParity',
      fillBots: false,
      timerConfig: { enabled: false, duration: 0 },
    });
    assert.equal(createRes.success, true);
    const joinRes = await emitAck(guestSock, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'GuestParity',
    });
    assert.equal(joinRes.success, true);

    const startRes = await emitAck(hostSock, 'ludo:start_match', {
      token: createRes.playerToken,
    });
    assert.equal(startRes.success, true);

    const room = roomManager.getInternalRoomForTest(createRes.roomCode);
    assert.ok(room && room.match);

    // Prepare client store cleanly for mirrored rolls
    const origRandom = Math.random;
    try {
      const st0 = useGameStore.getState();
      useGameStore.setState({
        players: st0.players.map((p, i) => ({ ...p, isAI: false, name: `P${i + 1}` })),
        prefs: { ...st0.prefs, turnTimerEnabled: false },
      });
      useGameStore.getState().startLocalMatch(false);

      // Parity Case A: Seat 0 has Pawn 0 at pos 68, Pawn 1 in base, others finished, rolls [1, 6]
      const boardA = createInitialPawns();
      boardA[0][0] = { status: 'on-path', pos: 68 };
      boardA[0][1] = { status: 'home', pos: -1 };
      boardA[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
      boardA[0][3] = { status: 'finished', pos: CENTER_HOME_POS };
      room.match.pawns = boardA.map((r) => r.map((p) => ({ ...p })));
      room.seats[0].lastActionTime = 0;

      const rollA = await emitAck(hostSock, 'ludo:roll_dice', {
        token: createRes.playerToken,
        useWish: false,
        clientActionId: 'parity-roll-a',
      });
      assert.equal(rollA.success, true);

      let clientIdx = 0;
      const seqA = [1, 6];
      Math.random = () => (seqA[clientIdx++ % 2] - 0.5) / 6;
      useGameStore.setState({
        pawns: boardA.map((r) => r.map((p) => ({ ...p }))),
        currentPlayer: 0,
        hasRolled: false,
        noMoveDouble6Streak: 0,
      });
      useGameStore.getState().rollLocalDice(false, false);
      await waitFor(() => useGameStore.getState().hasRolled && !useGameStore.getState().isRolling, 2500);

      const clientA = useGameStore.getState();
      const pureA = evaluateTurnRollOutcome(boardA, 0, [1, 6], 0);
      assert.deepEqual(room.match.dice, clientA.dice);
      assert.deepEqual(room.match.movesAvailable, clientA.movesAvailable);
      assert.deepEqual(room.match.movesAvailable, pureA.movesAvailable);
      assert.equal(room.match.turnRequiredCaptures, clientA.turnRequiredCaptures);
      assert.deepEqual(room.match.turnCandidatePawns, clientA.turnCandidatePawns);
      assert.equal(room.match.extraTurnEarned, clientA.extraTurnEarned);

      // Parity Case B: Complete-roll blocked roll [5, 3] on Seat 0 with runner at pos 67 & 3 finished -> no moves
      const boardB = createInitialPawns();
      boardB[0][0] = { status: 'on-path', pos: 67 };
      boardB[0][1] = { status: 'finished', pos: CENTER_HOME_POS };
      boardB[0][2] = { status: 'finished', pos: CENTER_HOME_POS };
      boardB[0][3] = { status: 'finished', pos: CENTER_HOME_POS };
      room.match.pawns = boardB.map((r) => r.map((p) => ({ ...p })));
      room.match.hasRolled = false;
      room.match.movesAvailable = [];
      room.match.extraTurnEarned = false;
      room.match.extraTurnReason = null;
      room.seats[0].lastActionTime = 0;

      const rollB = await emitAck(hostSock, 'ludo:roll_dice', {
        token: createRes.playerToken,
        useWish: false,
        clientActionId: 'parity-roll-b',
      });
      assert.equal(rollB.success, true);

      clientIdx = 0;
      const seqB = [5, 3];
      Math.random = () => (seqB[clientIdx++ % 2] - 0.5) / 6;
      useGameStore.setState({
        pawns: boardB.map((r) => r.map((p) => ({ ...p }))),
        currentPlayer: 0,
        hasRolled: false,
        noMoveDouble6Streak: 0,
      });
      useGameStore.getState().rollLocalDice(false, false);
      await waitFor(() => useGameStore.getState().hasRolled && !useGameStore.getState().isRolling, 2500);

      const clientB = useGameStore.getState();
      assert.deepEqual(room.match.dice, clientB.dice);
      assert.deepEqual(room.match.movesAvailable, []);
      assert.deepEqual(clientB.movesAvailable, []);
      assert.equal(room.match.extraTurnEarned, false);
      assert.equal(clientB.extraTurnEarned, false);

      // Wait for server turn pass after [5, 3] and reset back to Seat 0 for Case C ([6, 6] x3 loop cap)
      await waitFor(() => room.match!.currentPlayer === 1 && !room.match!.hasRolled, 2000);
      room.match.currentPlayer = 0;
      room.match.hasRolled = false;
      room.match.movesAvailable = [];
      room.match.extraTurnEarned = false;
      room.match.noMoveDouble6Streak = 0;
      room.match.pawns = boardB.map((r) => r.map((p) => ({ ...p })));

      // Roll 1 & Roll 2 of [6, 6] with no legal move -> server keeps Seat 0!
      for (let step = 1; step <= 2; step++) {
        room.seats[0].lastActionTime = 0;
        const rStep = await emitAck(hostSock, 'ludo:roll_dice', {
          token: createRes.playerToken,
          useWish: false,
          clientActionId: `parity-66-${step}`,
        });
        assert.equal(rStep.success, true);
        assert.deepEqual(room.match.dice, [6, 6]);
        assert.deepEqual(room.match.movesAvailable, []);
        assert.equal(room.match.extraTurnEarned, true);
        assert.equal(room.match.noMoveDouble6Streak, step);
        await waitFor(() => room.match!.currentPlayer === 0 && !room.match!.hasRolled, 2000);
      }

      // Roll 3 (= MAX_NO_MOVE_DOUBLE6_REROLLS) of [6, 6] with no legal move -> server caps loop and passes to Seat 1!
      room.seats[0].lastActionTime = 0;
      const rCap = await emitAck(hostSock, 'ludo:roll_dice', {
        token: createRes.playerToken,
        useWish: false,
        clientActionId: `parity-66-${MAX_NO_MOVE_DOUBLE6_REROLLS}`,
      });
      assert.equal(rCap.success, true);
      assert.equal(room.match.extraTurnEarned, false);
      assert.equal(room.match.noMoveDouble6Streak, 0);
      await waitFor(() => room.match!.currentPlayer === 1 && !room.match!.hasRolled, 2000);

      useGameStore.getState().exitMatchToMenu();
    } finally {
      Math.random = origRandom;
    }
  } finally {
    hostSock?.disconnect();
    guestSock?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('Online Guest gets Gul or Pass prompt on [1,1] split single clicks, and skips prompt when 4th Gul wins the match', async () => {
  // Roll 1 (Seat 0 skipped/manual advance), Roll 2 (Guest Seat 1): [1, 1] at pos 67; Roll 3 (Guest Seat 1): [5, 4] at pos 60 with 3 finished
  const { server, io, roomManager } = createLudoCoreServer({
    rootDir: path.resolve(process.cwd()),
    roomOptions: {
      rng: createFixedDiceRng([1, 1, 5, 4]),
      tickIntervalMs: 30,
      turnPassDelayMs: 60,
    },
  });

  let hostSock: ClientSocket | null = null;
  let guestSock: ClientSocket | null = null;

  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const url = `http://127.0.0.1:${addr.port}`;

    hostSock = ioClient(url, { transports: ['websocket'] });
    guestSock = ioClient(url, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((res) => hostSock!.once('connect', () => res())),
      new Promise<void>((res) => guestSock!.once('connect', () => res())),
    ]);

    const createRes = await emitAck(hostSock, 'ludo:create_room', {
      hostName: 'HostGul',
      fillBots: false,
      timerConfig: { enabled: false, duration: 0 },
    });
    const joinRes = await emitAck(guestSock, 'ludo:join_room', {
      roomCode: createRes.roomCode,
      playerName: 'GuestGul',
    });
    assert.equal(joinRes.success, true);
    await emitAck(hostSock, 'ludo:start_match', { token: createRes.playerToken });

    const room = roomManager.getInternalRoomForTest(createRes.roomCode);
    assert.ok(room && room.match);

    let guestGulPrompts = 0;
    guestSock.on('ludo:gul_prompt', () => {
      guestGulPrompts++;
    });

    // Give Guest (Seat 1) lone active token at pos 67 (1 finished, 2 home, 1 on-path) and roll [1, 1]
    room.match.currentPlayer = 1;
    room.match.hasRolled = false;
    room.match.movesAvailable = [];
    room.match.pawns[1] = [
      { status: 'finished', pos: CENTER_HOME_POS },
      { status: 'home', pos: -1 },
      { status: 'home', pos: -1 },
      { status: 'on-path', pos: 67 },
    ];
    room.seats[1].lastActionTime = 0;

    const r1 = await emitAck(guestSock, 'ludo:roll_dice', {
      token: joinRes.playerToken,
      useWish: false,
      clientActionId: 'guest-11-roll',
    });
    assert.equal(r1.success, true);
    assert.deepEqual(room.match.dice, [1, 1]);

    // Single-click 1 (67 -> 68)
    room.seats[1].lastActionTime = 0;
    const m1 = await emitAck(guestSock, 'ludo:move_pawn', {
      token: joinRes.playerToken,
      pawnIdx: 3,
      steps: 1,
      dieIndex: 0,
      clientActionId: 'guest-11-step1',
    });
    assert.equal(m1.success, true);
    assert.equal(room.match.pawns[1][3].pos, 68);
    assert.equal(room.match.pendingGul, null);

    // Single-click 1 (68 -> 69) -> MUST trigger ludo:gul_prompt for Guest!
    room.seats[1].lastActionTime = 0;
    const m2 = await emitAck(guestSock, 'ludo:move_pawn', {
      token: joinRes.playerToken,
      pawnIdx: 3,
      steps: 1,
      dieIndex: 0,
      clientActionId: 'guest-11-step2',
    });
    assert.equal(m2.success, true);
    await waitFor(() => guestGulPrompts === 1 && !!room.match!.pendingGul, 2000);
    assert.equal(room.match.pendingGul?.seatIdx, 1);
    assert.equal(room.match.pendingGul?.pawnIdx, 3);

    // Guest chooses PASS -> stays at 68, moves cleared
    room.seats[2].isAI = false;
    room.seats[1].lastActionTime = 0;
    const passRes = await emitAck(guestSock, 'ludo:gul_choice', {
      token: joinRes.playerToken,
      choice: 'pass',
      clientActionId: 'guest-11-pass',
    });
    assert.equal(passRes.success, true);
    assert.equal(room.match.pendingGul, null);
    assert.equal(room.match.pawns[1][3].pos, 68);
    assert.equal(room.match.pawns[1][3].status, 'on-path');

    // Now set Guest to 3 finished + 1 lone active at pos 60 and roll [5, 4] -> combined 9 to win skips Gul/Pass prompt!
    await waitFor(() => room.match!.currentPlayer === 2 && !room.match!.hasRolled, 2000);
    room.match.currentPlayer = 1;
    room.match.hasRolled = false;
    room.match.movesAvailable = [];
    room.match.pawns[1] = [
      { status: 'finished', pos: CENTER_HOME_POS },
      { status: 'finished', pos: CENTER_HOME_POS },
      { status: 'finished', pos: CENTER_HOME_POS },
      { status: 'on-path', pos: 60 },
    ];
    room.seats[1].lastActionTime = 0;

    const rWin = await emitAck(guestSock, 'ludo:roll_dice', {
      token: joinRes.playerToken,
      useWish: false,
      clientActionId: 'guest-win-roll',
    });
    assert.equal(rWin.success, true);
    assert.deepEqual(room.match.dice, [5, 4]);

    room.seats[1].lastActionTime = 0;
    const mWin = await emitAck(guestSock, 'ludo:move_pawn', {
      token: joinRes.playerToken,
      pawnIdx: 3,
      steps: 9,
      dieIndex: 'combined',
      clientActionId: 'guest-win-move',
    });
    assert.equal(mWin.success, true);
    assert.equal(guestGulPrompts, 1); // No extra Gul/Pass prompt on winning move!
    assert.equal(room.match.pendingGul, null);
    assert.equal(room.matchEnded, true);
    assert.equal(room.match.winner, 1);
  } finally {
    hostSock?.disconnect();
    guestSock?.disconnect();
    roomManager.dispose();
    io.close();
    await new Promise<void>((r) => server.close(() => r()));
  }
});







