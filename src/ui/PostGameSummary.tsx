import React, { useEffect, useState } from 'react';
import { getPlayerColor, stripSeatTag, type PlayerConfig, type RankingEntry } from '../game/rules';
import type { WinStats } from '../sdk/runSdk';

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

  return (
    <section
      id="post-game-summary"
      aria-label="Post-Game Summary Leaderboard"
      className={`royal-modal-card modal-scroll relative z-[3] w-full max-w-[560px] max-h-[92%] space-y-3.5 overflow-y-auto transition-all duration-300 ${
        entered ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
      }`}
      style={{
        background: 'rgba(8, 10, 18, 0.88)',
        boxShadow: `0 22px 60px rgba(0, 0, 0, 0.9), 0 0 36px ${winnerColor}44`,
      }}
    >
      {/* Champion Header & Unboxed Match Metadata */}
      <header className="text-center">
        <div className="text-2xl leading-none" aria-hidden="true">
          👑 🏆
        </div>
        <h2 className="royal-modal-title mt-1.5 text-2xl leading-tight">
          {winner !== null ? `${winnerName} Wins!` : 'Match Finished'}
        </h2>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-xs text-white/70 tabular-nums">
          <span>Post-Game Summary</span>
          <span aria-hidden="true">·</span>
          <span>Match Time: {formatDuration(matchDurationSec)}</span>
          <span aria-hidden="true">·</span>
          <span>Total Captures: {totalMatchCaptures}</span>
        </div>
        {myRanking && (
          <p
            className="mt-1.5 text-xs font-semibold tabular-nums"
            style={{ color: myRanking.rank === 1 ? '#f1c40f' : '#9beeff' }}
          >
            Your Final Position: #{myRanking.rank} ({formatOrdinalPosition(myRanking.rank)}) ·{' '}
            {myRanking.percentage}% progress
          </p>
        )}
      </header>

      {/* Top-3 Podium Strip */}
      {podiumFirst && podiumSecond && podiumThird && (
        <div className="grid grid-cols-3 items-end gap-2 border-t border-white/10 pt-3">
          <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2 text-center">
            <div className="text-base leading-none" aria-hidden="true">
              🥈
            </div>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: getPlayerColor(podiumSecond.seat, isTournament) }}
              />
              <span className="truncate font-display text-xs font-bold text-white">
                {stripSeatTag(podiumSecond.name)}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-slate-300 tabular-nums">
              2nd · {podiumSecond.percentage}%
            </div>
          </div>

          <div
            className="rounded-lg border border-[#f1c40f]/80 px-2 py-2.5 text-center"
            style={{
              background: 'linear-gradient(180deg, rgba(241, 196, 15, 0.2), rgba(241, 196, 15, 0.06))',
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
              <span className="truncate font-display text-sm font-bold text-[#f1c40f]">
                {stripSeatTag(podiumFirst.name)}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] font-bold text-white tabular-nums">
              1st · {podiumFirst.percentage}%
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-center">
            <div className="text-base leading-none" aria-hidden="true">
              🥉
            </div>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: getPlayerColor(podiumThird.seat, isTournament) }}
              />
              <span className="truncate font-display text-xs font-bold text-white">
                {stripSeatTag(podiumThird.name)}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] font-semibold text-amber-300 tabular-nums">
              3rd · {podiumThird.percentage}%
            </div>
          </div>
        </div>
      )}

      {/* Full 5-Player Post-Game Leaderboard Table */}
      <div className="overflow-hidden rounded-xl border border-white/12 bg-black/30">
        <div
          className={`grid items-center gap-2 border-b border-white/12 bg-white/[0.04] px-3 py-2 text-[11px] font-semibold text-white/65 ${
            isTournament
              ? 'grid-cols-[56px_1fr_68px_82px_54px]'
              : 'grid-cols-[56px_1fr_72px_92px]'
          }`}
        >
          <div>Position</div>
          <div>Player</div>
          <div className="text-right">Captures</div>
          <div className="text-right" title="Total times captured by opponents">
            Captured
          </div>
          {isTournament && <div className="text-right">Purse</div>}
        </div>

        <div className="divide-y divide-white/10">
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
                    ? 'rgba(241, 196, 15, 0.1)'
                    : isMe
                      ? 'rgba(0, 212, 255, 0.08)'
                      : 'transparent',
                }}
              >
                <div
                  className={`grid items-center gap-2 ${
                    isTournament
                      ? 'grid-cols-[56px_1fr_68px_82px_54px]'
                      : 'grid-cols-[56px_1fr_72px_92px]'
                  }`}
                >
                  {/* Final Position */}
                  <div className="flex items-center gap-1 font-display font-bold tabular-nums">
                    {r.badge && <span aria-hidden="true">{r.badge}</span>}
                    <span className={isChamp ? 'text-[#f1c40f]' : 'text-white'}>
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
                      <span className="truncate font-display text-sm font-bold text-white">
                        {stripSeatTag(r.name)}
                      </span>
                      {isMe && (
                        <span className="shrink-0 text-[10px] font-bold text-[#9beeff]">
                          · You
                        </span>
                      )}
                      {isAiSeat && (
                        <span className="shrink-0 text-[10px] font-medium text-white/55">
                          · Bot
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[10px] text-white/60 tabular-nums">
                      <span>{r.label}</span>
                      <span aria-hidden="true">·</span>
                      <span>{r.percentage}%</span>
                      {r.penalties > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300/90">
                            {r.penalties} {r.penalties === 1 ? 'penalty' : 'penalties'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Total Captures Made */}
                  <div
                    className="text-right font-display text-sm font-bold text-white tabular-nums"
                    title={`Total captures by ${stripSeatTag(r.name)}`}
                  >
                    {r.captures_made}
                  </div>

                  {/* Total Times Captured by Opponents */}
                  <div
                    className="text-right tabular-nums"
                    title={`Total times ${stripSeatTag(r.name)} was captured by opponents`}
                  >
                    <span className="font-display text-sm font-bold text-rose-300">
                      {r.times_captured}
                    </span>
                    <span className="block text-[9px] font-medium text-white/50">
                      by opp.
                    </span>
                  </div>

                  {/* Tournament Balance */}
                  {isTournament && (
                    <div className="text-right font-bold text-[#2ecc71] tabular-nums">
                      ${winStats.balances[r.name] ?? winStats.balances[stripSeatTag(r.name)] ?? 5}
                    </div>
                  )}
                </div>

                {/* Progress Bar */}
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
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
          className="cursor-pointer rounded-xl border border-[#f1c40f]/55 bg-[#f1c40f]/15 px-4 py-2.5 font-display text-xs font-bold text-[#f1c40f] transition-colors hover:bg-[#f1c40f]/25 focus-visible:outline-2 focus-visible:outline-[#f1c40f]"
        >
          Watch Fireworks
        </button>
        <button
          type="button"
          onClick={onMainMenu}
          className="flex-1 cursor-pointer rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 font-display text-sm font-bold text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
        >
          Main Menu
        </button>
        {!isOnline && (
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex-1 cursor-pointer rounded-xl bg-[#27ae60] px-4 py-2.5 font-display text-sm font-bold text-white transition-colors hover:bg-[#2ecc71] focus-visible:outline-2 focus-visible:outline-[#2ecc71]"
          >
            Play Again
          </button>
        )}
      </div>
    </section>
  );
};
