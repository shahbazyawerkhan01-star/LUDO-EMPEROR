import React from 'react';
import { AI_PERSONALITIES, getPlayerColor, PLAYER_ICONS } from '../game/rules';
import { translate } from '../i18n';
import { useGameStore } from '../state/store';

export const SetupScreen: React.FC = () => {
  const {
    players,
    winStats,
    prefs,
    updatePlayer,
    updatePrefs,
    setScreen,
    openWishModal,
    startLocalMatch,
  } = useGameStore();
  const lang = prefs.language;

  const myGender = players[0]?.gender || 'male';

  const setGender = (gender: 'male' | 'female') => {
    updatePlayer(0, {
      gender,
      icon: gender === 'female' ? '👸' : '🤴',
    });
  };

  return (
    <div id="player-setup-overlay">
      <div id="setup-content" className="modal-scroll">
        <div id="local-setup-section">
          {/* Top Bar: Title + Gender + Turn Timer (stacks in portrait, horizontal row in landscape) */}
          <div className="setup-top-bar">
            <h2 className="setup-section-heading font-display font-bold text-white">
              {translate(lang, 'local_setup')}
            </h2>

            {/* Gender Selector (#gender-setup) */}
            <div id="gender-setup">
              <span className="mr-1.5 font-semibold text-white">I AM:</span>
              <button
                type="button"
                onClick={() => setGender('male')}
                className={`gender-btn ${myGender === 'male' ? 'active' : ''}`}
              >
                MALE 🤴
              </button>
              <button
                type="button"
                onClick={() => setGender('female')}
                className={`gender-btn ${myGender === 'female' ? 'active' : ''}`}
              >
                FEMALE 👸
              </button>
            </div>

            {/* Turn Timer Strip */}
            <div className="setup-timer-strip">
              <span className="font-display text-sm font-bold text-[#38bdf8] uppercase">
                Turn Timer
              </span>
              <div className="flex items-center gap-1.5">
                {([60, 90, 120, 0] as const).map((sec) => {
                  const active =
                    (sec === 0 && !prefs.turnTimerEnabled) ||
                    (prefs.turnTimerEnabled && prefs.turnTimerDuration === sec);
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() =>
                        updatePrefs({
                          turnTimerEnabled: sec !== 0,
                          turnTimerDuration: sec,
                        })
                      }
                      className={`cursor-pointer rounded-full px-3 py-1 font-display text-xs font-bold transition ${
                        active
                          ? 'border border-[#38bdf8] bg-[#0297DE] text-white'
                          : 'border border-[#0297DE]/40 bg-[#02070A]/75 text-[#f8fafc] hover:border-[#38bdf8] hover:bg-[#081f30]'
                      }`}
                    >
                      {sec === 0 ? 'Off' : `${sec}s`}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 5 Player Setup Cards (1 column in portrait, 2-column wide grid in landscape) */}
          <div className="setup-players-grid">
            {players.map((p, idx) => {
              const bal = winStats.balances[p.name] ?? 5;
              const wins = winStats.wins[p.name] ?? 0;
              return (
                <div
                  key={idx}
                  className={`setup-row ${idx === 4 ? 'setup-row-fifth' : ''}`}
                >
                  <div
                    className="setup-color-dot"
                    style={{ backgroundColor: getPlayerColor(idx, false) }}
                  />

                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={20}
                        value={p.name}
                        onChange={(e) => updatePlayer(idx, { name: e.target.value })}
                        placeholder={`Player ${idx + 1} Name`}
                        className="setup-input"
                      />
                      <span className="shrink-0 text-xs font-bold text-[#38bdf8] tabular-nums">
                        {bal} pts • {wins}W
                      </span>
                    </div>

                    {/* Player Icon Selector Strip */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      {PLAYER_ICONS.map((icon) => (
                        <button
                          key={icon}
                          type="button"
                          onClick={() => updatePlayer(idx, { icon })}
                          className={`cursor-pointer text-lg transition ${
                            (p.icon || '🤴') === icon ? 'scale-110 opacity-100' : 'opacity-40 hover:opacity-80'
                          }`}
                        >
                          {icon}
                        </button>
                      ))}
                    </div>

                    {/* Lucky Wish (Humans Only) & AI Personality Controls */}
                    <div className="flex flex-wrap items-center gap-2">
                      {!p.isAI && (
                        <button
                          type="button"
                          onClick={() => openWishModal(idx)}
                          className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 font-display text-xs font-semibold transition ${
                            p.wishSet
                              ? 'border-[#FC734D]/90 bg-[#FC734D]/25 text-[#f8fafc] hover:bg-[#FC734D]/35'
                              : 'border-[#0297DE]/70 bg-[#0297DE]/18 text-[#38bdf8] hover:bg-[#0297DE]/30 hover:text-white'
                          }`}
                        >
                          <span>
                            {p.wishSet
                              ? `✨ WISH (${(p.wish || [6, 5]).join(', ')}) • 4⏳`
                              : `${translate(lang, 'set_lucky_wish')} (Free)`}
                          </span>
                        </button>
                      )}

                      {p.isAI && (
                        <select
                          value={p.personality}
                          onChange={(e) =>
                            updatePlayer(idx, {
                              personality: e.target.value as typeof p.personality,
                            })
                          }
                          className="rounded-md border border-[#0297DE]/45 bg-[#02070A]/85 px-2 py-1 text-xs text-[#f8fafc] outline-none focus:border-[#38bdf8]"
                        >
                          {AI_PERSONALITIES.map((ap) => (
                            <option key={ap.value} value={ap.value} className="bg-[#05121d]">
                              {ap.value}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  {/* AI Checkbox Toggle (.setup-ai-toggle) */}
                  <label className={`setup-ai-toggle ${p.isAI ? 'active' : ''}`}>
                    <input
                      type="checkbox"
                      checked={p.isAI}
                      onChange={(e) => updatePlayer(idx, { isAI: e.target.checked })}
                      className="h-5 w-5 cursor-pointer accent-[#0297DE]"
                    />
                    <span>AI</span>
                  </label>
                </div>
              );
            })}
          </div>

          <div className="setup-footer-bar">
            <button
              id="start-game-btn"
              type="button"
              onClick={() => startLocalMatch(false)}
            >
              {translate(lang, 'start_match')}
            </button>

            <button
              id="back-to-menu-btn"
              type="button"
              onClick={() => setScreen('menu')}
            >
              {translate(lang, 'back_menu')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
