import React, { useEffect, useState } from 'react';
import { getPlayerColor, stripSeatTag, type PlayerConfig, type RankingEntry } from '../game/rules';
import type { WinStats } from '../sdk/runSdk';
import { describeAdaptivePlaystyle, loadAiAdaptiveProfile } from '../state/aiAdaptiveProfile';

export interface PostGameSummaryProps {
  winner: number | null;
  winnerName: string;
  winnerColor: string;
  rankings: RankingEntry[];
  players: PlayerConfig[];
  winStats: WinStats;
  isTournament: boolean;
  isOnline: boolean;
  focusSeat: number | null;
  matchDurationSec: number | null;
  onWatchFireworks: () => void;
  onMainMenu: () => void;
  onPlayAgain: () => void;
}

export function formatOrdinalPosition(rank: number): string {
  if (rank === 1) return '1st Place';
  if (rank === 2) return '2nd Place';
  if (rank === 3) return '3rd Place';
  return `${rank}th Place`;
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '--:--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PostGameSummary: React.FC<PostGameSummaryProps> = ({
  winner,
  winnerName,
  winnerColor,
  rankings,
  players,
  winStats,
  isTournament,
  isOnline,
  focusSeat,
  matchDurationSec,
  onWatchFireworks,
  onMainMenu,
  onPlayAgain,
}) => {
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const myRanking =
    focusSeat !== null ? rankings.find((r) => r.seat === focusSeat) || null : null;

  const podiumFirst = rankings.find((r) => r.rank === 1) || rankings[0] || null;
  const podiumSecond = rankings.find((r) => r.rank === 2) || rankings[1] || null;
  const podiumThird = rankings.find((r) => r.rank === 3) || rankings[2] || null;

  const totalMatchCaptures = rankings.reduce((sum, r) => sum + (r.captures_made || 0), 0);
  const hasAiOpponents = !isOnline && players.some((p) => p.isAI);
  const adaptiveInfo = hasAiOpponents ? describeAdaptivePlaystyle(loadAiAdaptiveProfile()) : null;

  return (
    <section
      id="post-game-summary"
      aria-label="Casual Match Standings (Unverified)"
      className={`royal-modal-card modal-scroll relative z-[3] w-full max-w-[560px] max-h-[92%] space-y-3.5 overflow-y-auto transition-all duration-300 ${
        entered ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
      }`}
      style={{
        background: 'linear-gradient(160deg, rgba(5, 18, 29, 0.94) 0%, rgba(2, 7, 10, 0.96) 100%)',
        boxShadow: `0 22px 60px rgba(2, 7, 10, 0.92), 0 0 34px ${winnerColor}33`,
      }}
    >
      {/* Champion Header & Unboxed Match Metadata */}
      <header className="text-center">
        <div className="text-2xl leading-none" aria-hidden="true">
          👑 🏆
        </div>
        <h2 className="royal-modal-title mt-1.5 text-2xl leading-tight">
          {winner !== null ? (
            <>
              <span className="text-[#FC734D]">{winnerName}</span> Wins!
            </>
          ) : (
            'Match Finished'
          )}
        </h2>
        <div className="mt-1 text-[11px] font-bold tracking-wider text-[#38bdf8] uppercase">
          CASUAL — Casual Match Standings (Unverified) • Virtual scores only
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-xs text-[#94a3b8] tabular-nums">
          <span>Post-Game Summary</span>
          <span aria-hidden="true">·</span>
          <span>Match Time: {formatDuration(matchDurationSec)}</span>
          <span aria-hidden="true">·</span>
          <span>Total Captures: {totalMatchCaptures}</span>
        </div>
        {myRanking && (
          <p
            className="mt-1.5 text-xs font-semibold tabular-nums"
            style={{ color: myRanking.rank === 1 ? '#FC734D' : '#38bdf8' }}
          >
            Your Final Position: #{myRanking.rank} ({formatOrdinalPosition(myRanking.rank)}) ·{' '}
            {myRanking.percentage}% progress
          </p>
        )}
        {adaptiveInfo && (
          <div
            id="adaptive-ai-summary-badge"
            className="mt-2 inline-flex flex-wrap items-center justify-center gap-1.5 rounded-lg border border-[#0297DE]/45 bg-[#05121d]/90 px-2.5 py-1 text-[11px] font-semibold text-[#e2e8f0]"
          >
            <span>🧠 Adaptive AI Updated ({adaptiveInfo.tier})</span>
            <span className="text-[#38bdf8] tabular-nums">{adaptiveInfo.summary}</span>
            <span className="text-[#94a3b8]">• 📱 On-Device Only</span>
          </div>
        )}
      </header>

      {/* Top-3 Podium Strip */}
      {podiumFirst && podiumSecond && podiumThird && (
        <div className="grid grid-cols-3 items-end gap-2 border-t border-[#0297DE]/25 pt-3">
          <div className="rounded-lg border border-[#0297DE]/30 bg-[#05121d]/75 px-2 py-2 text-center">
            <div className="text-base leading-none" aria-hidden="true">
              🥈
            </div>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: getPlayerColor(podiumSecond.seat, isTournament) }}
              />
              <span className="truncate font-display text-xs font-bold text-[#f8fafc]">
                {stripSeatTag(podiumSecond.name)}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-[#94a3b8] tabular-nums">
              2nd · {podiumSecond.percentage}%
            </div>
          </div>

          <div
            className="rounded-lg border border-[#FC734D]/80 px-2 py-2.5 text-center"
            style={{
              background: 'linear-gradient(180deg, rgba(252, 115, 77, 0.24), rgba(5, 18, 29, 0.85))',
            }}
          >
            <div className="text-xl leading-none" aria-hidden="true">
              🥇
            </div>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/70"
                style={{ backgroundColor: getPlayerColor(podiumFirst.seat, isTournament) }}
              />
              <span className="truncate font-display text-sm font-bold text-[#ff8866]">
                {stripSeatTag(podiumFirst.name)}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] font-bold text-[#f8fafc] tabular-nums">
              1st · {podiumFirst.percentage}%
            </div>
          </div>

          <div className="rounded-lg border border-[#0297DE]/30 bg-[#05121d]/75 px-2 py-1.5 text-center">
            <div className="text-base leading-none" aria-hidden="true">
              🥉
            </div>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: getPlayerColor(podiumThird.seat, isTournament) }}
              />
              <span className="truncate font-display text-xs font-bold text-[#f8fafc]">
                {stripSeatTag(podiumThird.name)}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-[#38bdf8] tabular-nums">
              3rd · {podiumThird.percentage}%
            </div>
          </div>
        </div>
      )}

      {/* Full 5-Player Casual Match Standings Table */}
      <div className="overflow-hidden rounded-xl border border-[#0297DE]/35 bg-[#02070A]/75">
        <div
          className={`grid items-center gap-2 border-b border-[#0297DE]/25 bg-[#05121d]/80 px-3 py-2 text-[11px] font-semibold text-[#94a3b8] ${
            isTournament
              ? 'grid-cols-[56px_1fr_68px_82px_66px]'
              : 'grid-cols-[56px_1fr_72px_92px]'
          }`}
        >
          <div>Position</div>
          <div>Player</div>
          <div className="text-right">Captures</div>
          <div className="text-right" title="Total times captured by opponents">
            Captured
          </div>
          {isTournament && <div className="text-right">Virtual Pts</div>}
        </div>

        <div className="divide-y divide-[#0297DE]/15">
          {rankings.map((r) => {
            const seatColor = getPlayerColor(r.seat, isTournament);
            const isChamp = r.rank === 1;
            const isMe = focusSeat !== null && focusSeat === r.seat;
            const isAiSeat = !!players[r.seat]?.isAI;

            return (
              <div
                key={r.seat}
                className="px-3 py-2 text-xs transition-colors"
                style={{
                  background: isChamp
                    ? 'rgba(252, 115, 77, 0.14)'
                    : isMe
                      ? 'rgba(2, 151, 222, 0.14)'
                      : 'transparent',
                }}
              >
                <div
                  className={`grid items-center gap-2 ${
                    isTournament
                      ? 'grid-cols-[56px_1fr_68px_82px_66px]'
                      : 'grid-cols-[56px_1fr_72px_92px]'
                  }`}
                >
                  {/* Final Position */}
                  <div className="flex items-center gap-1 font-display font-bold tabular-nums">
                    {r.badge && <span aria-hidden="true">{r.badge}</span>}
                    <span className={isChamp ? 'text-[#ff8866]' : 'text-[#f8fafc]'}>
                      #{r.rank}
                    </span>
                  </div>

                  {/* Player Identity & Progress */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/40"
                        style={{ backgroundColor: seatColor }}
                      />
                      <span className="truncate font-display text-sm font-bold text-[#f8fafc]">
                        {stripSeatTag(r.name)}
                      </span>
                      {isMe && (
                        <span className="shrink-0 text-[10px] font-bold text-[#38bdf8]">
                          · You
                        </span>
                      )}
                      {isAiSeat && (
                        <span className="shrink-0 text-[10px] font-medium text-[#94a3b8]">
                          · Bot
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[10px] text-[#94a3b8] tabular-nums">
                      <span>{r.label}</span>
                      <span aria-hidden="true">·</span>
                      <span>{r.percentage}%</span>
                      {r.penalties > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#ff8866]">
                            {r.penalties} {r.penalties === 1 ? 'penalty' : 'penalties'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Total Captures Made */}
                  <div
                    className="text-right font-display text-sm font-bold text-[#38bdf8] tabular-nums"
                    title={`Total captures by ${stripSeatTag(r.name)}`}
                  >
                    {r.captures_made}
                  </div>

                  {/* Total Times Captured by Opponents */}
                  <div
                    className="text-right tabular-nums"
                    title={`Total times ${stripSeatTag(r.name)} was captured by opponents`}
                  >
                    <span className="font-display text-sm font-bold text-[#ff8866]">
                      {r.times_captured}
                    </span>
                    <span className="block text-[9px] font-medium text-[#94a3b8]">
                      by opp.
                    </span>
                  </div>

                  {/* Casual Virtual Points */}
                  {isTournament && (
                    <div className="text-right font-bold text-[#00ff66] tabular-nums">
                      {winStats.balances[r.name] ?? winStats.balances[stripSeatTag(r.name)] ?? 5} pts
                    </div>
                  )}
                </div>

                {/* Progress Bar */}
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#081f30]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max(3, Math.min(100, r.percentage))}%`,
                      backgroundColor: seatColor,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          onClick={onWatchFireworks}
          className="cursor-pointer rounded-xl border border-[#0297DE]/70 bg-[#0297DE]/20 px-4 py-2.5 font-display text-xs font-bold text-[#38bdf8] transition-colors hover:bg-[#0297DE]/35 hover:text-white focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
        >
          Watch Fireworks
        </button>
        <button
          type="button"
          onClick={onMainMenu}
          className="flex-1 cursor-pointer rounded-xl border border-[#0297DE]/40 bg-[#05121d] px-4 py-2.5 font-display text-sm font-bold text-[#f8fafc] transition-colors hover:border-[#38bdf8] hover:bg-[#081f30] focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
        >
          Main Menu
        </button>
        {!isOnline && (
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-[#FC734D] to-[#ff8866] px-4 py-2.5 font-display text-sm font-bold text-white shadow-lg transition-all hover:brightness-110 focus-visible:outline-2 focus-visible:outline-[#FC734D]"
          >
            Play Again
          </button>
        )}
      </div>
    </section>
  );
};
