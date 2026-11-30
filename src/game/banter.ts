import enDialoguePack from './dialogues/en.json';

export type BanterEvent =
  | 'turn'
  | 'roll'
  | 'lucky_roll'
  | 'lucky7'
  | 'capture'
  | 'captured'
  | 'pawn_home'
  | 'home_stretch'
  | 'penalty'
  | 'win'
  | 'loss'
  | 'banter';

type DialogueEntry =
  | string
  | {
      text: string;
      male?: string;
      female?: string;
      roman?: string;
    };

type DialogueEventMap = Record<string, DialogueEntry[]>;

const EN_PACK = enDialoguePack as unknown as DialogueEventMap;
const loadedLanguagePacks = new Map<string, DialogueEventMap>([['en', EN_PACK]]);
const loadingPromises = new Map<string, Promise<void>>();
const lastPickedIndex = new Map<string, number>();

export const AI_EVENT_LINE_COUNT = 10;

const PERSONALITY_EMOTES: Record<string, string[]> = {
  Strategist: ['🧐', '📊', '♟️', '⚡', '🎯'],
  Confidante: ['❤️', '✨', '🤗', '🌟', '👏'],
  Rival: ['😏', '🔥', '😎', '💥', '😤'],
  Rideordie: ['🤝', '💪', '🎉', '🙌', '👊'],
};

const FALLBACK_LINES: Record<BanterEvent, string[]> = {
  turn: ['Watch this, my turn now! 🔥', 'Let me cook real quick! 🎲'],
  roll: ['Need a six right here, come on! 🎲', 'Dice gods, bless this roll! ⚡'],
  lucky_roll: ['Double six?! Unreal luck! 🔥', 'Sixes back to back, let’s go! 🚀'],
  lucky7: ['Lucky 7 clutched up! Massive! ✨', 'Rule of 7 saved the whole run! 🎲'],
  capture: ['Back to the lobby, buddy! 💀', 'Clean snipe, straight to base! 🎯'],
  captured: ['Nah, that was foul! Running it back! 😤', 'Bro really sniped me right there?! 💔'],
  pawn_home: ['One locked in home, vibes are immaculate! 🏠', 'Safe inside, zero stress! ✨'],
  home_stretch: ['Home stretch sprint, do not blink! 🏁', 'Almost home, hands off! 🔥'],
  penalty: ['Oof, missed capture tax hurt bad! ⚠️', 'Penalty hit hard, locking back in! 😤'],
  win: ['GGs chat, crown stays here! 🏆', 'Too clean, board cleared! 👑'],
  loss: ['GG well played, run it back! 🤝', 'Dice sold me at the end, rematch! 🎲'],
  banter: ['This lobby is pure chaos, love it! 🔥', 'Stop stalling and drop the dice! 😏'],
};

function resolveDialogueText(entry: DialogueEntry, gender?: 'male' | 'female'): string {
  if (typeof entry === 'string') return entry;
  if (gender === 'female' && typeof entry.female === 'string' && entry.female.trim()) {
    return entry.female;
  }
  if (gender === 'male' && typeof entry.male === 'string' && entry.male.trim()) {
    return entry.male;
  }
  return entry.text;
}

export function preloadDialogueLanguage(lang: string): Promise<void> {
  const safeLang = (lang || 'en').trim().toLowerCase();
  if (!safeLang || loadedLanguagePacks.has(safeLang)) return Promise.resolve();
  if (typeof window === 'undefined' || typeof fetch !== 'function') return Promise.resolve();

  const existing = loadingPromises.get(safeLang);
  if (existing) return existing;

  const p = fetch(`/dialogues/${encodeURIComponent(safeLang)}.json`)
    .then(async (resp) => {
      if (!resp.ok) return;
      const json = (await resp.json()) as DialogueEventMap;
      if (json && typeof json === 'object') {
        loadedLanguagePacks.set(safeLang, json);
      }
    })
    .catch(() => {
      // Fall back cleanly to EN_PACK if offline
    })
    .finally(() => {
      loadingPromises.delete(safeLang);
    });

  loadingPromises.set(safeLang, p);
  return p;
}

export function getAILineWithIndex(
  lang: string,
  event: BanterEvent,
  forcedIdx?: number,
  gender?: 'male' | 'female',
): { text: string; lineIdx: number } {
  const safeLang = (lang || 'en').trim().toLowerCase();
  if (!loadedLanguagePacks.has(safeLang)) {
    void preloadDialogueLanguage(safeLang);
  }
  const langDict = loadedLanguagePacks.get(safeLang) || EN_PACK;
  const list = langDict[event] || langDict['banter'] || EN_PACK[event] || [];
  if (list.length > 0) {
    let idx: number;
    if (typeof forcedIdx === 'number' && Number.isInteger(forcedIdx) && forcedIdx >= 0) {
      idx = forcedIdx % list.length;
    } else {
      const key = `${safeLang}:${event}`;
      idx = Math.floor(Math.random() * list.length);
      if (list.length > 1 && lastPickedIndex.get(key) === idx) {
        idx = (idx + 1) % list.length;
      }
      lastPickedIndex.set(key, idx);
    }
    const pick = list[idx];
    return {
      text: resolveDialogueText(pick, gender),
      lineIdx: idx,
    };
  }
  const fb = FALLBACK_LINES[event] || FALLBACK_LINES.banter;
  const idx =
    typeof forcedIdx === 'number' && Number.isInteger(forcedIdx) && forcedIdx >= 0
      ? forcedIdx % fb.length
      : Math.floor(Math.random() * fb.length);
  return { text: fb[idx], lineIdx: idx };
}

export function getAILine(
  lang: string,
  event: BanterEvent,
  forcedIdx?: number,
  gender?: 'male' | 'female',
): string {
  return getAILineWithIndex(lang, event, forcedIdx, gender).text;
}

export function getStaticAiClipUrl(
  lang: string,
  event: BanterEvent,
  lineIdx: number,
  gender: 'male' | 'female' = 'male',
): string {
  const safeLang = (lang || 'en').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'en';
  const safeGender = gender === 'female' ? 'female' : 'male';
  const safeIdx = Math.max(0, Math.floor(lineIdx));
  return `/audio/tts/${safeLang}/${safeGender}/${event}_${safeIdx}.mp3`;
}

export function getPersonalityEmote(personality: string): string {
  const list = PERSONALITY_EMOTES[personality] || ['🎲', '🔥', '👍'];
  return list[Math.floor(Math.random() * list.length)];
}

export type RivalryCalloutKind = 'dethrone_alert' | 'leader_hit' | 'grudge_hit';

export function removeHahahaOnly(text: string): string {
  return String(text || '')
    .replace(/\b(?:ha){2,}h?\b[!,.?]*|\bhaha+\b[!,.?]*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,!?.])/g, '$1')
    .trim();
}

export const RIVALRY_CALLOUTS: Record<string, Record<RivalryCalloutKind, string[]>> = {
  Strategist: {
    dethrone_alert: [
      'Heads up, {target} is at {pct}%! Stack two tokens and gatekeep that lane!',
      '{target} just hit {pct}% — temporary truce, let us shut their run down!',
      'Math check: {target} is at {pct}%! Cut them off before home stretch!',
    ],
    leader_hit: [
      'Clean snipe! {target} gets sent straight back to base!',
      'Dethroned {target}! The whole board just opened back up!',
      'Calculated ambush on {target} — leader momentum erased!',
    ],
    grudge_hit: [
      'Receipts cashed, {target}. Called that payback five turns ago!',
      'Debt settled, {target}. Never leave loose ends on the board!',
      'Payback complete, {target} — the math always balances out!',
    ],
  },
  Confidante: {
    dethrone_alert: [
      'Y’all see {target} at {pct}%?! Pause the beef and slow them down!',
      'Wait up — {target} is running away at {pct}%! Team up right now!',
      'Code red: {target} hit {pct}%! Nobody let them walk home free!',
    ],
    leader_hit: [
      'Clutch stop! Sorry {target}, the lobby needed a hard reset!',
      'Whew! {target} was way too close — huge snipe!',
      'Saved the whole table right there! Back to yard, {target}!',
    ],
    grudge_hit: [
      'Got my get-back, {target}! Now we’re totally even!',
      'Fair trade, {target} — had to return that favor!',
      'No hard feelings {target}, just balancing the karma!',
    ],
  },
  Rival: {
    dethrone_alert: [
      '{target} at {pct}%?! Nah, nobody walks out with my crown!',
      'Target locked on {target} ({pct}%) — hunting season is open!',
      '{target} is sweating at {pct}% — everybody jump the leader!',
    ],
    leader_hit: [
      'Sit down, {target}! Nobody steals this crown for free!',
      'Target clipped! Back to spawn, {target}!',
      'Crown check failed, {target}! Back to square one!',
    ],
    grudge_hit: [
      'Told you I keep receipts, {target}! Back to the lobby!',
      'Payback served ice cold, {target}! Stay mad!',
      'Remember when you hit me, {target}? Yeah, hold this L!',
    ],
  },
  Rideordie: {
    dethrone_alert: [
      'Yo squad, {target} is at {pct}%! Trap them before they clutch!',
      '{target} is sprinting at {pct}% — all hands on deck right now!',
      'Lock in crew, {target} hit {pct}%! Stop the runaway!',
    ],
    leader_hit: [
      'Boom! Clipped {target} for the whole squad!',
      'Not on my watch, {target}! Straight back to base!',
      'Huge play! Knocked {target} off the throne!',
    ],
    grudge_hit: [
      'Get-back delivered to {target}! Loyalty always remembers!',
      'Receipts collected, {target}! Back to the yard you go!',
      'Called it, {target}! Nobody touches my pieces for free!',
    ],
  },
};

export function pickRivalryCalloutIndex(personality: string, kind: RivalryCalloutKind): number {
  const persona = personality && RIVALRY_CALLOUTS[personality] ? personality : 'Rival';
  const pool = RIVALRY_CALLOUTS[persona]?.[kind] || RIVALRY_CALLOUTS.Rival[kind];
  if (!pool || pool.length === 0) return 0;
  return Math.floor(Math.random() * pool.length);
}

export function getRivalryCalloutLine(opts: {
  kind: RivalryCalloutKind;
  personality?: string;
  targetName: string;
  leaderPct?: number;
  seedIdx?: number;
}): string;
export function getRivalryCalloutLine(
  personality: string,
  kind: RivalryCalloutKind,
  targetName: string,
  leaderPct?: number,
  forcedLineIdx?: number,
): string;
export function getRivalryCalloutLine(
  optsOrPersonality:
    | string
    | {
        kind: RivalryCalloutKind;
        personality?: string;
        targetName: string;
        leaderPct?: number;
        seedIdx?: number;
      },
  kindArg?: RivalryCalloutKind,
  targetNameArg?: string,
  leaderPctArg?: number,
  forcedLineIdxArg?: number,
): string {
  const opts =
    typeof optsOrPersonality === 'string'
      ? {
          personality: optsOrPersonality,
          kind: kindArg || 'dethrone_alert',
          targetName: targetNameArg || 'Leader',
          leaderPct: leaderPctArg,
          seedIdx: forcedLineIdxArg,
        }
      : optsOrPersonality;

  const persona = opts.personality && RIVALRY_CALLOUTS[opts.personality] ? opts.personality : 'Rival';
  const pool = RIVALRY_CALLOUTS[persona][opts.kind] || RIVALRY_CALLOUTS.Rival[opts.kind];
  const idx =
    typeof opts.seedIdx === 'number' && Number.isInteger(opts.seedIdx) && opts.seedIdx >= 0
      ? opts.seedIdx % pool.length
      : Math.floor(Math.random() * pool.length);
  const pctStr = String(Math.max(0, Math.round(opts.leaderPct ?? 0)));
  const rawLine = pool[idx]
    .replace(/\{target\}/g, opts.targetName || 'Leader')
    .replace(/\{pct\}/g, pctStr);
  return removeHahahaOnly(rawLine);
}
