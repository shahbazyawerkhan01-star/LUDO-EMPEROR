import React, { useEffect, useState } from 'react';
import { LANGUAGE_OPTIONS, translate } from '../i18n';
import { preloadRewardedAd } from '../sdk/adService';
import { getDailyRewardStatus, getLocalDateKey } from '../sdk/progression';
import { useGameStore } from '../state/store';

export const MainMenu: React.FC = () => {
  const {
    prefs,
    progression,
    updatePrefs,
    setScreen,
    setActiveModal,
    claimDailyRewardAction,
    watchBonusProgressAdAction,
    refreshDailyMissionsAction,
  } = useGameStore();
  const lang = prefs.language;
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    refreshDailyMissionsAction();
    void preloadRewardedAd('daily_bonus_progress');
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [refreshDailyMissionsAction]);

  const todayKey = getLocalDateKey(nowMs);
  useEffect(() => {
    if (progression.dailyMissions?.dateKey !== todayKey) {
      refreshDailyMissionsAction();
    }
  }, [todayKey, progression.dailyMissions?.dateKey, refreshDailyMissionsAction]);

  const dailyStatus = getDailyRewardStatus(progression, nowMs);
  const missionsState = progression.dailyMissions;
  const missionsDoneCount =
    missionsState?.dateKey === todayKey
      ? missionsState.tasks.filter((t) => t.progress >= t.target).length
      : 0;
  const missionsClaimed = missionsState?.dateKey === todayKey && Boolean(missionsState.claimedAll);
  const streakCount = progression.dailyStreak?.count ?? 0;
  const streakGems = progression.dailyStreak?.streakCurrency ?? 0;

  const isMuted = prefs.volume <= 0.01;
  const toggleMute = () => {
    if (isMuted) {
      updatePrefs({ volume: 0.7 });
    } else {
      updatePrefs({ volume: 0 });
    }
  };

  return (
    <div id="player-setup-overlay">
      {/* Subtle Top-Right Language Switcher matching classic dark glass */}
      <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
        <span className="text-sm opacity-75">🌐</span>
        <select
          value={lang}
          onChange={(e) => updatePrefs({ language: e.target.value })}
          className="rounded-xl border border-white/25 bg-black/70 px-3 py-1.5 text-sm font-semibold text-white outline-none focus:border-[#f1c40f]"
        >
          {LANGUAGE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value} className="bg-[#111] text-white">
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div id="setup-content">
        <div id="main-menu-section">
          <h1 id="setup-title">{translate(lang, 'title')}</h1>
          <p className="setup-subtitle">{translate(lang, 'premium_exp')}</p>

          <div className="feature-badges">
            <div className="feature-badge">
              <span>🎲🎲</span> 2 DICE
            </div>
            <div className="feature-badge">
              <span>🖐️</span> 5 PLAYERS
            </div>
            <div className="feature-badge">
              <span>✨7</span> LUCKY 7
            </div>
          </div>

          <div className="main-menu-layout-grid">
            <div className="main-menu-buttons-col">
              <button
                type="button"
                className="main-menu-btn"
                onClick={() => setScreen('setup')}
                style={{
                  background: 'linear-gradient(135deg, rgba(41, 128, 185, 0.2), rgba(41, 128, 185, 0.1))',
                  borderColor: 'rgba(41, 128, 185, 0.5)',
                }}
              >
                <span className="btn-icon">👥</span>
                <div>
                  <span>{translate(lang, 'pass_play')}</span>
                  <span className="btn-subtitle">{translate(lang, 'pass_play_sub')}</span>
                </div>
              </button>

              <button
                type="button"
                className="main-menu-btn relative"
                onClick={() => setActiveModal('tournamentRules')}
                style={{
                  background: 'linear-gradient(135deg, rgba(39, 174, 96, 0.14), rgba(39, 174, 96, 0.06))',
                  borderColor: 'rgba(39, 174, 96, 0.35)',
                }}
              >
                <span className="btn-icon opacity-85">🏆</span>
                <div className="flex-1 text-left">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>{translate(lang, 'tournament')}</span>
                    <span className="rounded-md border border-[#f1c40f]/50 bg-[#f1c40f]/20 px-2 py-0.5 font-display text-[10px] font-bold tracking-wider text-[#f1c40f] uppercase">
                      Coming Soon
                    </span>
                  </div>
                  <span className="btn-subtitle">{translate(lang, 'tournament_sub')}</span>
                </div>
              </button>

              <button
                type="button"
                className="main-menu-btn"
                onClick={() => setActiveModal('lobby')}
                style={{
                  background: 'linear-gradient(135deg, rgba(241, 196, 15, 0.2), rgba(241, 196, 15, 0.1))',
                  borderColor: 'rgba(241, 196, 15, 0.5)',
                }}
              >
                <span className="btn-icon">🌐</span>
                <div>
                  <span>{translate(lang, 'invite_friends')}</span>
                  <span className="btn-subtitle">{translate(lang, 'invite_friends_sub')}</span>
                </div>
              </button>

              <button
                type="button"
                className="main-menu-btn"
                onClick={() => setActiveModal('howto')}
                style={{
                  background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.02))',
                }}
              >
                <span className="btn-icon">📖</span>
                <div>
                  <span>{translate(lang, 'how_to_play')}</span>
                  <span className="btn-subtitle">{translate(lang, 'how_to_play_sub')}</span>
                </div>
              </button>

              <button
                type="button"
                className="main-menu-btn"
                onClick={() => setActiveModal('history')}
                style={{
                  background: 'linear-gradient(135deg, rgba(155, 89, 182, 0.22), rgba(142, 68, 173, 0.1))',
                  borderColor: 'rgba(187, 143, 206, 0.5)',
                }}
              >
                <span className="btn-icon">📜</span>
                <div>
                  <span>{translate(lang, 'history')}</span>
                  <span className="btn-subtitle">{translate(lang, 'historyD')}</span>
                </div>
              </button>

              <button
                type="button"
                className="main-menu-btn"
                onClick={() => setActiveModal('settings')}
                style={{
                  background: 'linear-gradient(135deg, rgba(149, 165, 166, 0.2), rgba(149, 165, 166, 0.1))',
                  borderColor: 'rgba(149, 165, 166, 0.5)',
                }}
              >
                <span className="btn-icon">⚙️</span>
                <div>
                  <span>{translate(lang, 'settings')}</span>
                  <span className="btn-subtitle">{translate(lang, 'settings_sub')}</span>
                </div>
              </button>
            </div>

            <div className="main-menu-side-col">
              {/* Compact Daily Reward / Spin Card (Rotating 4 Categories) */}
              <div id="daily-reward-card" className="daily-reward-card">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display text-sm font-bold text-[#f1c40f] tracking-wide uppercase">
                    🎁 Daily Reward Spin
                  </div>
                  <span className="text-[11px] font-bold tabular-nums text-white/75">
                    Day {(progression.unlockStepCount % 4) + 1} • {dailyStatus.nextCategoryLabel}
                  </span>
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[11px] text-white/75">
                  <span className="tabular-nums">Claims: {dailyStatus.claimCount}</span>
                  <span className="tabular-nums">
                    Bonus Progress: {dailyStatus.bonusAdProgress}/{dailyStatus.bonusTarget}
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-4 gap-1">
                  {(['Token', 'BG', 'Board', 'Dice'] as const).map((lbl, idx) => {
                    const active = progression.unlockStepCount % 4 === idx;
                    return (
                      <div
                        key={lbl}
                        className={`rounded-lg border px-1.5 py-1 text-center text-[10px] font-bold ${
                          active
                            ? 'border-[#f1c40f] bg-[#f1c40f]/20 text-[#f1c40f]'
                            : 'border-white/10 bg-white/5 text-white/55'
                        }`}
                      >
                        D{idx + 1}: {lbl}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-2.5 flex flex-col gap-2">
                  <button
                    type="button"
                    id="claim-daily-btn"
                    disabled={!dailyStatus.canClaim || dailyStatus.allUnlocked}
                    onClick={() => claimDailyRewardAction()}
                    className="min-h-[42px] w-full cursor-pointer rounded-xl font-display text-sm font-bold tracking-wide transition disabled:cursor-not-allowed"
                    style={{
                      background:
                        dailyStatus.canClaim && !dailyStatus.allUnlocked
                          ? 'linear-gradient(135deg, #f1c40f, #f39c12)'
                          : 'rgba(255, 255, 255, 0.1)',
                      color: dailyStatus.canClaim && !dailyStatus.allUnlocked ? '#0f172a' : 'rgba(255,255,255,0.65)',
                      border: '1px solid rgba(241, 196, 15, 0.45)',
                    }}
                  >
                    {dailyStatus.allUnlocked
                      ? '✅ All Rewards Unlocked'
                      : dailyStatus.canClaim
                        ? `Claim Free ${dailyStatus.nextCategoryLabel}`
                        : `Next Claim in ${dailyStatus.formattedCountdown}`}
                  </button>

                  {!dailyStatus.allUnlocked && (
                    <button
                      type="button"
                      id="bonus-ad-progress-btn"
                      onClick={() => watchBonusProgressAdAction()}
                      className="min-h-[40px] w-full cursor-pointer rounded-xl border border-sky-400/45 bg-sky-500/15 px-3 font-display text-xs font-bold text-sky-200 hover:bg-sky-500/25 transition"
                    >
                      🎬 Watch Ad for Bonus Progress (+{dailyStatus.bonusAdProgress}/{dailyStatus.bonusTarget})
                    </button>
                  )}
                </div>

                {progression.lastUnlockedBanner && (
                  <div className="mt-2 truncate rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-200">
                    Unlocked: {progression.lastUnlockedBanner.itemLabel}
                  </div>
                )}
              </div>

              {/* Compact Daily Missions & Streak Pill */}
              <button
                type="button"
                id="daily-missions-pill"
                onClick={() => setActiveModal('missions')}
                className="daily-missions-pill flex cursor-pointer items-center justify-between gap-2 rounded-2xl border border-amber-400/45 bg-gradient-to-r from-slate-900/90 via-indigo-950/85 to-slate-900/90 px-3.5 py-2.5 text-left font-display text-xs font-bold text-white shadow-lg backdrop-blur-md transition hover:border-amber-300 hover:brightness-110"
              >
                <span className="truncate tabular-nums">
                  🎯 Daily Missions ({missionsDoneCount}/3) • 🔥 {streakCount}d • 💎 {streakGems}
                </span>
                <span
                  className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                    missionsDoneCount >= 3 && !missionsClaimed
                      ? 'bg-[#f1c40f] text-slate-950'
                      : missionsClaimed
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : 'bg-white/10 text-amber-200'
                  }`}
                >
                  {missionsDoneCount >= 3 && !missionsClaimed
                    ? 'Claim!'
                    : missionsClaimed
                      ? 'Done ✅'
                      : 'Open'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom-right Quick Audio, Music & Settings Buttons */}
      <div id="music-controls-overlay">
        <button
          type="button"
          className="music-btn"
          title="Background Music"
          onClick={() => setActiveModal('music')}
          style={{
            opacity: prefs.musicId !== 'none' && prefs.musicVolume > 0.005 ? 1 : 0.72,
          }}
        >
          🎵
        </button>
        <button
          type="button"
          className="music-btn"
          title="Toggle Sound"
          onClick={toggleMute}
        >
          {isMuted ? '🔇' : '🔊'}
        </button>
        <button
          type="button"
          className="music-btn"
          title="Game Settings"
          onClick={() => setActiveModal('settings')}
        >
          ⚙️
        </button>
      </div>
    </div>
  );
};

