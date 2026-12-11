import React, { useEffect, useState } from 'react';
import { LANGUAGE_OPTIONS, translate } from '../i18n';
import { isRewardedAdsEnabled, preloadRewardedAd } from '../sdk/adService';
import { getDailyRewardStatus, getLocalDateKey } from '../sdk/progression';
import { useGameStore } from '../state/store';

export const MainMenu: React.FC = () => {
  const {
    prefs,
    progression,
    updatePrefs,
    setScreen,
    setActiveModal,
    refreshDailyMissionsAction,
  } = useGameStore();
  const lang = prefs.language;
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    refreshDailyMissionsAction();
    if (isRewardedAdsEnabled()) {
      void preloadRewardedAd('daily_bonus_progress');
    }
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
  const dailySpinReady = dailyStatus.canClaim && !dailyStatus.allUnlocked;
  const missionsState = progression.dailyMissions;
  const missionsDoneCount =
    missionsState?.dateKey === todayKey
      ? missionsState.tasks.filter((t) => t.progress >= t.target).length
      : 0;
  const missionsClaimed = missionsState?.dateKey === todayKey && Boolean(missionsState.claimedAll);
  const missionsChestReady = missionsDoneCount >= 3 && !missionsClaimed;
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
      {/* Subtle Top-Right Language Switcher matching Midnight Black dark glass */}
      <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
        <span className="text-sm text-[#38bdf8]">🌐</span>
        <select
          value={lang}
          onChange={(e) => updatePrefs({ language: e.target.value })}
          className="rounded-xl border border-[#0297DE]/55 bg-[#02070A]/90 px-3 py-1.5 text-sm font-semibold text-[#f8fafc] outline-none focus:border-[#38bdf8]"
        >
          {LANGUAGE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value} className="bg-[#05121d] text-[#f8fafc]">
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div id="setup-content">
        <div id="main-menu-section">
          <div className="brand-logo-hero" aria-hidden="true">
            <div className="brand-logo-frame">
              <img
                src="/assets/aistudio/image_2573a872.png"
                alt="Ludo 3D Logo"
                className="brand-logo-img"
              />
            </div>
          </div>
          <h1 id="setup-title">
            {(() => {
              const titleStr = translate(lang, 'title');
              const parts = titleStr.trim().split(/\s+/);
              if (parts.length <= 1) return titleStr;
              const last = parts.pop();
              return (
                <>
                  {parts.join(' ')}{' '}
                  <span className="title-highlight">{last}</span>
                </>
              );
            })()}
          </h1>
          <p className="setup-subtitle">{translate(lang, 'premium_exp')}</p>

          <div className="feature-badges">
            <div className="feature-badge dice-silver-badge">
              <span>🎲🎲</span> 2 DICE
            </div>
            <div className="feature-badge dice-silver-badge">
              <span>🖐️</span> 5 PLAYERS
            </div>
            <div className="feature-badge dice-silver-badge">
              <span>✨7</span> LUCKY 7
            </div>
          </div>

          <div className="main-menu-layout-grid">
            <div className="main-menu-buttons-col">
              <button
                type="button"
                className="main-menu-btn main-menu-cta"
                onClick={() => setScreen('setup')}
              >
                <span className="btn-icon">👥</span>
                <div className="min-w-0 flex-1">
                  <span className="text-[#f8fafc]">{translate(lang, 'pass_play')}</span>
                  <span className="btn-subtitle">{translate(lang, 'pass_play_sub')}</span>
                </div>
              </button>

              <button
                type="button"
                className="main-menu-btn relative"
                onClick={() => setActiveModal('tournamentRules')}
              >
                <span className="btn-icon">🏆</span>
                <div className="min-w-0 flex-1 text-left">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>{translate(lang, 'tournament')}</span>
                    <span className="dice-silver-badge rounded-md px-2 py-0.5 font-display text-[10px] font-extrabold tracking-wider uppercase whitespace-nowrap shrink-0">
                      Coming soon
                    </span>
                  </div>
                  <span className="btn-subtitle">{translate(lang, 'tournament_sub')}</span>
                </div>
              </button>

              <button
                type="button"
                className="main-menu-btn"
                onClick={() => setActiveModal('lobby')}
              >
                <span className="btn-icon">🌐</span>
                <div className="min-w-0 flex-1">
                  <span>{translate(lang, 'invite_friends')}</span>
                  <span className="btn-subtitle">{translate(lang, 'invite_friends_sub')}</span>
                </div>
              </button>

              <button
                type="button"
                className="main-menu-btn"
                onClick={() => setActiveModal('howto')}
              >
                <span className="btn-icon">📖</span>
                <div className="min-w-0 flex-1">
                  <span>{translate(lang, 'how_to_play')}</span>
                  <span className="btn-subtitle">{translate(lang, 'how_to_play_sub')}</span>
                </div>
              </button>
            </div>

            <div className="main-menu-buttons-col">
              <button
                type="button"
                id="daily-reward-slide-btn"
                className={`main-menu-btn ${dailySpinReady ? 'main-menu-ready' : ''}`}
                onClick={() => setActiveModal('dailyReward')}
              >
                <span className="btn-icon">🎁</span>
                <div className="min-w-0 flex-1 text-left">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">Daily Reward</span>
                    <span
                      className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 font-display text-[11px] font-bold uppercase ${
                        dailySpinReady
                          ? 'bg-[#FC734D] text-white'
                          : dailyStatus.allUnlocked
                            ? 'dice-silver-badge'
                            : 'border border-[#0297DE]/45 bg-[#0297DE]/20 text-[#38bdf8]'
                      }`}
                    >
                      {dailySpinReady
                        ? 'Ready'
                        : dailyStatus.allUnlocked
                          ? 'Maxed'
                          : `Day ${(progression.unlockStepCount % 4) + 1}`}
                    </span>
                  </div>
                  <span className="btn-subtitle truncate tabular-nums">
                    {dailyStatus.allUnlocked
                      ? 'All virtual cosmetic rewards unlocked'
                      : dailyStatus.canClaim
                        ? `Free ${dailyStatus.nextCategoryLabel} unlock ready • Claims: ${dailyStatus.claimCount}`
                        : `Next in ${dailyStatus.formattedCountdown} • Bonus ${dailyStatus.bonusAdProgress}/${dailyStatus.bonusTarget}`}
                  </span>
                </div>
              </button>

              <button
                type="button"
                id="daily-missions-slide-btn"
                className={`main-menu-btn ${missionsChestReady ? 'main-menu-ready' : ''}`}
                onClick={() => setActiveModal('missions')}
              >
                <span className="btn-icon">🎯</span>
                <div className="min-w-0 flex-1 text-left">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">Daily Missions</span>
                    <span
                      className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 font-display text-[11px] font-bold uppercase ${
                        missionsChestReady
                          ? 'bg-[#FC734D] text-white'
                          : missionsClaimed
                            ? 'dice-silver-badge'
                            : 'border border-[#0297DE]/45 bg-[#0297DE]/20 text-[#38bdf8]'
                      }`}
                    >
                      {missionsChestReady
                        ? 'Claim!'
                        : missionsClaimed
                          ? 'Done ✅'
                          : `${missionsDoneCount}/3`}
                    </span>
                  </div>
                  <span className="btn-subtitle truncate tabular-nums">
                    {missionsDoneCount}/3 Complete · 🔥 {streakCount}d Streak · 💎 {streakGems} Virtual Gems
                  </span>
                </div>
              </button>

              <button
                type="button"
                className="main-menu-btn"
                onClick={() => setActiveModal('history')}
              >
                <span className="btn-icon">📜</span>
                <div className="min-w-0 flex-1">
                  <span>{translate(lang, 'history')}</span>
                  <span className="btn-subtitle">{translate(lang, 'historyD')}</span>
                </div>
              </button>

              <button
                type="button"
                className="main-menu-btn"
                onClick={() => setActiveModal('settings')}
              >
                <span className="btn-icon">⚙️</span>
                <div className="min-w-0 flex-1">
                  <span>{translate(lang, 'settings')}</span>
                  <span className="btn-subtitle">{translate(lang, 'settings_sub')}</span>
                </div>
              </button>

              <button
                type="button"
                id="privacy-safety-menu-btn"
                className="main-menu-btn"
                onClick={() => setActiveModal('privacy')}
              >
                <span className="btn-icon">🛡️</span>
                <div className="min-w-0 flex-1 text-left">
                  <span>Privacy &amp; Data Safety</span>
                  <span className="btn-subtitle">RAM-only voice/whispers • Virtual-only rewards</span>
                </div>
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
          title="Privacy & Data Safety"
          onClick={() => setActiveModal('privacy')}
        >
          🛡️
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

