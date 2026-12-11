import React, { useState } from 'react';
import { stripSeatTag } from '../game/rules';
import { sfx } from '../game/sfx';
import { multiplayerClient } from '../network/multiplayerClient';
import { runSdk } from '../sdk/runSdk';
import { useGameStore } from '../state/store';

const QUICK_CHAT_PRESETS = [
  'Good move! 👏',
  'Play fast! ⏱️',
  'So lucky! 🍀',
  'Watch out! 🔥',
  'Oops! 😅',
  'Well played! 👍',
];

export const MultiplayerLobbyModal: React.FC = () => {
  const {
    roomCode,
    mySeat,
    hostSeatIndex,
    amHost,
    fillBots,
    secretWhispers,
    onlineTimerConfig,
    onlineSeats,
    chatMessages,
    pendingInviteCode,
    roomError,
    gameStarted,
    prefs,
    blockedWhisperSeats,
    roomSeatBlocks,
    setActiveModal,
    openWhisperModal,
    toggleSeatMute,
    blockPlayerSeat,
    unblockPlayerSeat,
    openReportModal,
    openPrivacyModal,
    showToast,
  } = useGameStore();

  const [playerName, setPlayerName] = useState(
    () => runSdk.getOnlineName() || (pendingInviteCode ? '' : 'Anees'),
  );
  const [joinCode, setJoinCode] = useState(() => pendingInviteCode || '');
  const [roomEditName, setRoomEditName] = useState('');
  const [wish, setWish] = useState<[number, number]>(() => runSdk.getOnlineWish());
  const [wishSet, setWishSet] = useState<boolean>(() => runSdk.getOnlineWishSet());
  const [pickingDie, setPickingDie] = useState<1 | 2 | null>(null);
  const [chatText, setChatText] = useState('');
  const [busy, setBusy] = useState(false);

  React.useEffect(() => {
    if (pendingInviteCode && !roomCode) {
      setJoinCode(pendingInviteCode);
      if (!runSdk.getOnlineName().trim()) {
        setPlayerName('');
      }
    }
  }, [pendingInviteCode, roomCode]);

  const myCurrentSeatName =
    typeof mySeat === 'number' ? stripSeatTag(onlineSeats[mySeat]?.name || '') : '';

  React.useEffect(() => {
    if (roomCode && myCurrentSeatName) {
      setRoomEditName(myCurrentSeatName);
    }
  }, [roomCode, myCurrentSeatName]);

  const effectiveWishSet = roomCode && typeof mySeat === 'number'
    ? Boolean(onlineSeats[mySeat]?.wishSet)
    : wishSet;

  const handleSelectWishNum = (num: number) => {
    let [w1, w2] = wish;
    if (pickingDie === 1) {
      w1 = num;
      if (w1 === 6 && w2 === 6) {
        w2 = 5;
        showToast('(6, 6) is not allowed as Lucky Wish — adjusted to (6, 5).');
      }
      setPickingDie(2);
    } else {
      w2 = num;
      if (w1 === 6 && w2 === 6) {
        w2 = 5;
        showToast('(6, 6) is not allowed as Lucky Wish — adjusted to (6, 5).');
      }
      setPickingDie(null);
    }
    const next: [number, number] = [w1, w2];
    setWish(next);
    setWishSet(true);
    runSdk.setOnlineWish(next);
    runSdk.setOnlineWishSet(true);
    if (roomCode && !gameStarted) {
      multiplayerClient.updateWish(next);
    }
  };

  const handleClearLobbyWish = () => {
    if (gameStarted) return;
    setWishSet(false);
    setPickingDie(null);
    runSdk.setOnlineWishSet(false);
    if (roomCode) {
      multiplayerClient.clearMatchWish();
    }
    showToast('Pre-match Lucky Wish cleared.');
  };

  const handleHostCreate = async () => {
    setBusy(true);
    await multiplayerClient.createRoom(stripSeatTag(playerName) || 'Host', wish, wishSet);
    setBusy(false);
  };

  const handleJoin = async () => {
    if (!joinCode.trim()) {
      showToast('Enter a room code first.');
      return;
    }
    const cleanName = stripSeatTag(playerName).trim();
    if (!cleanName) {
      showToast('Please write your guest name first.');
      return;
    }
    setBusy(true);
    await multiplayerClient.joinRoom(
      joinCode.trim().toUpperCase(),
      cleanName,
      wish,
      true,
      wishSet,
    );
    setBusy(false);
  };

  const handleUpdateRoomName = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = stripSeatTag(roomEditName).trim();
    if (!clean) {
      showToast('Enter a valid name.');
      return;
    }
    multiplayerClient.updateName(clean, (res) => {
      if (res?.success) {
        showToast(`Name updated to ${res.name}`);
      } else if (res?.error) {
        showToast(res.error);
      }
    });
  };

  const handleCopyInvite = () => {
    if (!roomCode) return;
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomCode);
    navigator.clipboard?.writeText(url.toString()).catch(() => {});
    showToast(`Invite link for ${roomCode} copied!`);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    multiplayerClient.sendChat(chatText.trim());
    setChatText('');
  };

  const mySeatObj = typeof mySeat === 'number' ? onlineSeats[mySeat] : null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && gameStarted) {
          setActiveModal(null);
        }
      }}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 4000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: gameStarted ? 'transparent' : 'rgba(2, 7, 10, 0.84)',
        backdropFilter: gameStarted ? 'none' : 'blur(8px)',
        padding: '16px',
      }}
    >
      <div
        className={`${gameStarted ? 'mirror-message-card' : 'royal-modal-card'} modal-scroll flex max-h-[92vh] w-full max-w-[500px] flex-col gap-3.5 overflow-y-auto`}
        style={{ borderColor: roomCode ? '#38bdf8' : '#0297DE' }}
      >
        <div className="flex items-center justify-between border-b border-[#0297DE]/30 pb-3">
          <h2 className="royal-modal-title text-xl" style={{ color: roomCode ? '#38bdf8' : '#f8fafc' }}>
            {roomCode ? `🌐 ONLINE ROOM: ${roomCode}` : '👥 ONLINE 5-WAY MULTIPLAYER'}
          </h2>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            className={`${gameStarted ? 'mirror-glass-btn' : 'border border-[#0297DE]/45 bg-[#05121d] hover:border-[#38bdf8] hover:bg-[#081f30]'} flex h-9 w-9 cursor-pointer items-center justify-center rounded-full font-bold text-[#f8fafc]`}
          >
            ✕
          </button>
        </div>

        {roomError && (
          <div className="rounded-xl border border-[#FC734D]/70 bg-[#FC734D]/20 px-3 py-2 text-xs font-bold text-[#ff8866]">
            {roomError}
          </div>
        )}

        {/* Two-Box Pre-Match Lucky Wish Selector */}
        <div className="frost-box rounded-2xl p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="font-display text-xs font-bold text-[#FC734D] uppercase">
                ✨ LUCKY WISH (FREE PRE-MATCH)
              </div>
              <div className="text-[11px] text-[#94a3b8]">
                {gameStarted
                  ? 'Use ✨ Wish HUD button during match'
                  : effectiveWishSet
                    ? `Preset (${wish[0]} & ${wish[1]}) • Starts with 4⏳ countdown`
                    : 'Tap a box to set free Wish (6+6 blocked)'}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {([1, 2] as const).map((dieNum) => {
                const val = dieNum === 1 ? wish[0] : wish[1];
                const active = pickingDie === dieNum;
                return (
                  <button
                    key={dieNum}
                    type="button"
                    disabled={gameStarted}
                    onClick={() => setPickingDie(active ? null : dieNum)}
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border-2 font-display text-lg font-bold tabular-nums disabled:opacity-50"
                    style={{
                      background: active ? '#FC734D' : effectiveWishSet ? 'rgba(2, 151, 222, 0.2)' : 'rgba(2, 7, 10, 0.85)',
                      color: active ? '#ffffff' : effectiveWishSet ? '#f8fafc' : '#94a3b8',
                      borderColor: active ? '#ff8866' : effectiveWishSet ? '#FC734D' : 'rgba(2, 151, 222, 0.45)',
                    }}
                  >
                    {val}
                  </button>
                );
              })}
              {!gameStarted && effectiveWishSet && (
                <button
                  type="button"
                  onClick={handleClearLobbyWish}
                  title="Clear pre-match Wish"
                  className="ml-1 flex h-10 cursor-pointer items-center justify-center rounded-xl border border-[#0297DE]/45 bg-[#05121d] px-2.5 font-display text-[11px] font-bold text-[#94a3b8] hover:border-[#FC734D] hover:text-[#ff8866]"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {pickingDie !== null && !gameStarted && (
            <div className="mt-2.5 space-y-2 border-t border-[#0297DE]/25 pt-2.5">
              <div className="flex items-center justify-between gap-1.5">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => handleSelectWishNum(n)}
                    className="h-9 flex-1 cursor-pointer rounded-lg border border-[#0297DE]/55 bg-[#05121d] font-display text-sm font-bold text-[#38bdf8] hover:bg-[#0297DE] hover:text-white"
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="text-[10px] text-[#38bdf8]">
                💡 Tip: Pairs totaling 7 (6+1, 5+2, 4+3) can trigger Lucky 7 if board conditions match!
              </div>
            </div>
          )}
        </div>

        {!roomCode ? (
          <div className="space-y-3.5">
            {pendingInviteCode && (
              <div className="rounded-xl border border-[#0297DE]/65 bg-[#0297DE]/20 px-3 py-2 text-xs font-bold text-[#38bdf8]">
                🎟️ Invited to Room <span className="font-mono tracking-wider text-white">{pendingInviteCode}</span> — write your guest name and tap JOIN ROOM!
              </div>
            )}

            <div>
              <label className="mb-1 block font-display text-xs font-bold text-[#38bdf8] uppercase">
                {pendingInviteCode ? 'YOUR GUEST NAME' : 'YOUR DISPLAY NAME'}
              </label>
              <input
                type="text"
                maxLength={20}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Enter your name..."
                autoFocus={!!pendingInviteCode}
                className="setup-input w-full"
                style={{ width: '100%' }}
              />
            </div>

            {!pendingInviteCode && (
              <button
                type="button"
                disabled={busy}
                onClick={handleHostCreate}
                className="w-full cursor-pointer rounded-2xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] py-3 font-display text-lg font-bold text-white shadow-lg hover:brightness-110 disabled:opacity-50"
              >
                👑 CREATE / HOST ROOM
              </button>
            )}

            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="CODE"
                className="w-36 rounded-xl border-2 border-[#0297DE]/60 bg-[#02070A] px-3 py-2.5 text-center font-mono text-base font-bold tracking-widest text-[#38bdf8] uppercase outline-none focus:border-[#38bdf8]"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleJoin}
                className="flex-1 cursor-pointer rounded-xl bg-[#0297DE] py-3 font-display text-base font-bold text-white hover:bg-[#0284c7] disabled:opacity-50"
              >
                JOIN ROOM
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#0297DE]/50 bg-[#05121d]/80 px-3 py-2">
              <span className="font-mono text-base font-bold tracking-widest text-[#38bdf8]">
                CODE: {roomCode}
              </span>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="cursor-pointer rounded-lg border border-[#0297DE]/65 bg-[#0297DE]/25 px-3 py-1 font-display text-xs font-bold text-[#f8fafc] hover:bg-[#0297DE]/45"
              >
                📋 COPY LINK
              </button>
            </div>

            {!gameStarted && (
              <form
                onSubmit={handleUpdateRoomName}
                className="flex items-center gap-2 rounded-xl border border-[#0297DE]/40 bg-[#05121d]/75 px-3 py-2"
              >
                <span className="font-display text-[11px] font-bold text-[#38bdf8] uppercase shrink-0">
                  {amHost ? 'HOST NAME' : 'GUEST NAME'}
                </span>
                <input
                  type="text"
                  maxLength={20}
                  value={roomEditName}
                  onChange={(e) => setRoomEditName(e.target.value)}
                  placeholder="Enter your name..."
                  className="min-w-0 flex-1 rounded-lg border border-[#0297DE]/35 bg-[#02070A] px-2.5 py-1.5 text-xs font-semibold text-[#f8fafc] outline-none focus:border-[#38bdf8]"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-lg bg-[#FC734D] px-3 py-1.5 font-display text-[11px] font-bold text-white hover:bg-[#ff8866]"
                >
                  SAVE
                </button>
              </form>
            )}

            {/* 5 Seats */}
            <div className="space-y-1.5">
              {[0, 1, 2, 3, 4].map((idx) => {
                const s = onlineSeats[idx];
                const isHostSeat = idx === hostSeatIndex;
                const isRemoteHuman = !s?.isAI && mySeat !== idx;
                const isSeatMuted = prefs.mutedSeats.includes(idx);
                const isBlockedByMe =
                  blockedWhisperSeats.includes(idx) ||
                  (typeof mySeat === 'number' && !!roomSeatBlocks[mySeat]?.includes(idx));
                const isBlockedBilateral =
                  isBlockedByMe ||
                  (typeof mySeat === 'number' && !!roomSeatBlocks[idx]?.includes(mySeat));
                return (
                  <div
                    key={idx}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      gameStarted ? 'border-[#0297DE]/40 bg-[#02070A]/65' : 'border-[#0297DE]/30 bg-[#05121d]/75'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-white/40 text-xs"
                        style={{ backgroundColor: s?.color || '#64748b' }}
                      >
                        {s?.icon || '🤴'}
                      </span>
                      <span className="truncate font-display text-sm font-bold text-[#f8fafc]">
                        {stripSeatTag(s?.name || `Player ${idx + 1}`)}
                      </span>
                      {isHostSeat && (
                        <span className="rounded bg-[#FC734D]/25 px-1.5 py-0.5 text-[10px] font-bold text-[#ff8866]">
                          HOST
                        </span>
                      )}
                      {mySeat === idx && (
                        <span className="rounded bg-[#0297DE]/30 px-1.5 py-0.5 text-[10px] font-bold text-[#38bdf8]">
                          YOU
                        </span>
                      )}
                      {isBlockedBilateral && (
                        <span className="rounded bg-[#FC734D]/25 px-1.5 py-0.5 text-[10px] font-bold text-[#ff8866]">
                          BLOCKED
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isRemoteHuman && (
                        <>
                          {s?.connected && (
                            <button
                              type="button"
                              onClick={() => toggleSeatMute(idx)}
                              title={isSeatMuted ? 'Unmute this player' : 'Mute this player'}
                              className="cursor-pointer rounded-lg border border-[#0297DE]/40 bg-[#02070A]/75 px-2 py-0.5 text-xs text-white hover:border-[#38bdf8]"
                              style={{ opacity: isSeatMuted ? 0.6 : 1 }}
                            >
                              {isSeatMuted ? '🔇' : '🔊'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              isBlockedByMe ? unblockPlayerSeat(idx) : blockPlayerSeat(idx)
                            }
                            title={isBlockedByMe ? 'Unblock player' : 'Block player (chat, voice & whispers)'}
                            className="cursor-pointer rounded-lg border border-[#FC734D]/45 bg-[#02070A]/75 px-2 py-0.5 font-display text-[10px] font-bold text-[#ff8866] hover:border-[#FC734D]"
                          >
                            {isBlockedByMe ? 'Unblock' : '🚫 Block'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openReportModal(idx)}
                            title="Report player"
                            aria-label={`Report Seat ${idx + 1}`}
                            className="cursor-pointer rounded-lg border border-[#ffb703]/45 bg-[#02070A]/75 px-2 py-0.5 font-display text-[10px] font-bold text-[#ffb703] hover:border-[#ffb703]"
                          >
                            🚩 Report
                          </button>
                        </>
                      )}
                      <span
                        className="font-display font-bold"
                        style={{
                          color: s?.tempBotTakeover
                            ? '#FC734D'
                            : s?.isAI
                              ? '#c084fc'
                              : !s?.connected
                                ? '#ff1e42'
                                : s?.ready
                                  ? '#00ff66'
                                  : '#38bdf8',
                        }}
                      >
                        {s?.tempBotTakeover
                          ? 'BOT COVER'
                          : s?.isAI
                            ? 'AI BOT'
                            : !s?.connected
                              ? 'OFFLINE'
                              : s?.ready
                                ? 'READY'
                                : 'WAITING'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Host Controls before start */}
            {!gameStarted && amHost && (
              <div className="frost-box space-y-2.5 rounded-2xl p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-display font-bold text-[#f8fafc]">🤖 FILL EMPTY SEATS WITH BOTS</span>
                  <button
                    type="button"
                    onClick={() => multiplayerClient.toggleFillBots(!fillBots)}
                    className="cursor-pointer rounded-lg px-3 py-1 font-display text-xs font-bold"
                    style={{
                      background: fillBots ? '#0297DE' : 'rgba(2, 7, 10, 0.72)',
                      color: '#ffffff',
                      border: fillBots ? '1px solid #38bdf8' : '1px solid rgba(2, 151, 222, 0.35)',
                    }}
                  >
                    {fillBots ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="font-display font-bold text-[#f8fafc]">🤫 WHISPER PRIVACY</span>
                  <button
                    type="button"
                    onClick={() => multiplayerClient.toggleSecretWhispers(!secretWhispers)}
                    className="cursor-pointer rounded-lg px-3 py-1 font-display text-xs font-bold"
                    style={{
                      background: secretWhispers ? '#c026ff' : 'rgba(2, 7, 10, 0.72)',
                      color: '#ffffff',
                      border: '1px solid rgba(192, 38, 255, 0.45)',
                    }}
                    title="Transparent (Default): Room sees who whispered without audio. Hidden: Room cannot see whispers."
                  >
                    {secretWhispers
                      ? '🕶️ Whispers: Hidden'
                      : '👁️ Whispers: Transparent (Default)'}
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="font-display font-bold text-[#f8fafc]">⏱️ TURN TIMER</span>
                  <div className="flex gap-1">
                    {([60, 90, 120, 0] as const).map((sec) => {
                      const active =
                        (sec === 0 && !onlineTimerConfig.enabled) ||
                        (onlineTimerConfig.enabled && onlineTimerConfig.duration === sec);
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => multiplayerClient.updateTimer(sec)}
                          className="cursor-pointer rounded-lg px-2.5 py-1 font-display text-xs font-bold"
                          style={{
                            background: active ? '#0297DE' : 'rgba(2, 7, 10, 0.72)',
                            color: active ? '#ffffff' : '#94a3b8',
                            border: active ? '1px solid #38bdf8' : '1px solid rgba(2, 151, 222, 0.3)',
                          }}
                        >
                          {sec === 0 ? 'Off' : `${sec}s`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => multiplayerClient.startMatch()}
                  className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] py-3 font-display text-base font-bold text-white shadow-lg hover:brightness-110"
                >
                  🚀 START MATCH
                </button>
              </div>
            )}

            {/* Guest Ready Toggle */}
            {!gameStarted && !amHost && (
              <button
                type="button"
                onClick={() => multiplayerClient.toggleReady()}
                className="w-full cursor-pointer rounded-xl py-3 font-display text-base font-bold"
                style={{
                  background: mySeatObj?.ready ? '#FC734D' : 'rgba(2, 151, 222, 0.2)',
                  color: mySeatObj?.ready ? '#fff' : '#38bdf8',
                  border: mySeatObj?.ready ? '2px solid #ff8866' : '2px solid #0297DE',
                }}
              >
                {mySeatObj?.ready ? '✓ READY (WAITING FOR HOST)' : 'MARK AS READY'}
              </button>
            )}

            {/* Read-Only Whisper Privacy Indicator for Non-Hosts (and In-Match View) */}
            {(gameStarted || !amHost) && (
              <div className="flex items-center justify-between rounded-xl border border-[#c084fc]/35 bg-[#581c87]/20 px-3 py-2 text-xs">
                <span className="font-display font-bold text-[#e9d5ff]">🤫 WHISPERS</span>
                <span className="font-semibold text-white/90">
                  {secretWhispers
                    ? '🕶️ Hidden Mode (Room cannot see whispers)'
                    : '👁️ Transparent (Default) • Room sees who whispered'}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0297DE]/30 bg-[#05121d]/80 px-3 py-2 text-[11px] text-[#94a3b8]">
              <span>🎙️ Room voice notes, text chat &amp; whispers use temporary RAM only — never recorded or stored.</span>
              <button
                type="button"
                onClick={() => openPrivacyModal('lobby')}
                className="cursor-pointer font-bold text-[#38bdf8] underline"
              >
                🛡️ Privacy &amp; Data Safety
              </button>
            </div>

            {/* Live Room Chat */}
            <div className={`space-y-2 rounded-2xl border p-3 ${gameStarted ? 'border-[#0297DE]/45 bg-[#02070A]/65' : 'border-[#0297DE]/30 bg-[#05121d]/75'}`}>
              <div className="flex items-center justify-between border-b border-[#0297DE]/25 pb-1.5">
                <span className="font-display text-xs font-bold text-[#38bdf8] uppercase">
                  💬 Room Chat
                </span>
                <button
                  type="button"
                  onClick={() => openWhisperModal()}
                  className="cursor-pointer rounded-lg border border-[#e9d5ff]/70 bg-[#7e22ce]/85 px-2.5 py-1 font-display text-[11px] font-bold text-white hover:bg-[#9333ea]"
                >
                  🤫 Whisper
                </button>
              </div>
              <div className="modal-scroll max-h-28 space-y-1 overflow-y-auto text-xs">
                {chatMessages.length === 0 ? (
                  <div className="text-[#94a3b8]">No messages yet. Say hello!</div>
                ) : (
                  chatMessages.map((m) => {
                    const kind = m.kind || (m.audioData ? 'voice' : 'text');
                    if (kind === 'whisper_in' || kind === 'whisper_out') {
                      return (
                        <div
                          key={m.id}
                          className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-[#c084fc]/45 bg-[#581c87]/35 px-2 py-1"
                        >
                          <span className="font-bold text-[#f3e8ff]">
                            {kind === 'whisper_in'
                              ? `🤫 ${stripSeatTag(m.sender)} → You`
                              : `🤫 You → ${(m.targetNames || []).join(', ')}`}
                          </span>
                          {m.audioData && (
                            <button
                              type="button"
                              onClick={() => useGameStore.getState().playVoiceNote(m.id)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#e9d5ff]/75 bg-[#7e22ce] px-2 py-0.5 text-[11px] font-bold text-white hover:bg-[#9333ea]"
                            >
                              ▶ {m.duration || 2}s
                            </button>
                          )}
                        </div>
                      );
                    }
                    if (kind === 'whisper_notice') {
                      return (
                        <div key={m.id} className="text-[11px] italic text-[#38bdf8]">
                          {m.sender} {m.text}
                        </div>
                      );
                    }
                    return (
                      <div key={m.id} className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-[#38bdf8]">{stripSeatTag(m.sender)}: </span>
                        {m.audioData ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (m.audioData) {
                                useGameStore.getState().playVoiceNote(m.id);
                              }
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#0297DE]/60 bg-[#0297DE]/30 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-[#0297DE]/55"
                          >
                            <span>▶ {m.duration || 2}s</span>
                          </button>
                        ) : (
                          <span className="text-[#f8fafc]">{m.text}</span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_CHAT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => multiplayerClient.sendChat(preset)}
                    className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-bold text-[#f8fafc] hover:border-[#38bdf8] ${
                      gameStarted ? 'mirror-glass-btn' : 'border-[#0297DE]/35 bg-[#02070A]/75'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <form onSubmit={handleSendChat} className="flex gap-1.5">
                <input
                  type="text"
                  maxLength={100}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Type message..."
                  className={`${gameStarted ? 'mirror-glass-input' : 'border border-[#0297DE]/45 bg-[#02070A] text-[#f8fafc]'} flex-1 rounded-xl px-3 py-2 text-xs outline-none focus:border-[#38bdf8]`}
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-xl bg-[#FC734D] px-4 font-display text-xs font-bold text-white hover:bg-[#ff8866]"
                >
                  SEND
                </button>
              </form>
            </div>

            <button
              type="button"
              onClick={() => multiplayerClient.disconnectAndReset()}
              className="w-full cursor-pointer rounded-xl border border-[#FC734D]/60 bg-[#FC734D]/15 py-2.5 font-display text-xs font-bold text-[#ff8866] hover:bg-[#FC734D]/25"
            >
              LEAVE ROOM
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
