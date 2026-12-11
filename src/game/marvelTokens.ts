import type { Graphics } from 'pixi.js';

export type MarvelHeroArchetypeId =
  | 'hero_iron'
  | 'hero_cap'
  | 'hero_thor'
  | 'hero_hulk'
  | 'hero_spidey'
  | 'hero_panther'
  | 'hero_widow'
  | 'hero_strange'
  | 'hero_scarlet'
  | 'hero_wolverine';

export interface MarvelHeroMeta {
  id: MarvelHeroArchetypeId;
  label: string;
  emoji: string;
  poseSummary: string;
  soundSummary: string;
  accentHex: number;
}

export const MARVEL_HERO_TOKENS: MarvelHeroMeta[] = [
  {
    id: 'hero_iron',
    label: 'Sky Blazer',
    emoji: '🦾',
    poseSummary: 'Photon-core armor, thruster jet flight & twin plasma emitters',
    soundSummary: 'Armored servo lock + twin photon thruster jet',
    accentHex: 0x38bdf8,
  },
  {
    id: 'hero_cap',
    label: 'Aegis Knight',
    emoji: '🛡️',
    poseSummary: 'Star-crest tactical march, alloy shield slam & salute',
    soundSummary: 'Heroic march + ringing alloy shield impact',
    accentHex: 0x3b82f6,
  },
  {
    id: 'hero_thor',
    label: 'Storm Titan',
    emoji: '⚡',
    poseSummary: 'Zephyr cape, sky-hammer flight & lightning sky strike',
    soundSummary: 'Storm hammer whoosh + crackling thunderclap',
    accentHex: 0x67e8f9,
  },
  {
    id: 'hero_hulk',
    label: 'Jade Colossus',
    emoji: '💚',
    poseSummary: 'Colossal emerald leap, twin-fist seismic ground smash',
    soundSummary: 'Seismic leap roar + earth-shaking smash thud',
    accentHex: 0x22c55e,
  },
  {
    id: 'hero_spidey',
    label: 'Neon Acrobat',
    emoji: '🌠',
    poseSummary: 'Acrobatic tether-vault jump, mid-air flip & energy grapple',
    soundSummary: 'Crisp tether snap + agile acrobatic vault',
    accentHex: 0xef4444,
  },
  {
    id: 'hero_panther',
    label: 'Night Jaguar',
    emoji: '🐾',
    poseSummary: 'Shadow stealth dash, kinetic violet claws & feline pounce',
    soundSummary: 'Kinetic energy hum + razor claw slash',
    accentHex: 0xa855f7,
  },
  {
    id: 'hero_widow',
    label: 'Crimson Agent',
    emoji: '⚡',
    poseSummary: 'Stealth tactical stride, dual cyan electro-baton strike',
    soundSummary: 'Sleek stealth stride + high-voltage baton spark',
    accentHex: 0x22d3ee,
  },
  {
    id: 'hero_strange',
    label: 'Astral Sage',
    emoji: '🔮',
    poseSummary: 'Floating Astral Cloak, spinning golden rune mandalas',
    soundSummary: 'Crystalline mandala chime + mystic portal hover',
    accentHex: 0xf59e0b,
  },
  {
    id: 'hero_scarlet',
    label: 'Starlight Mystic',
    emoji: '✨',
    poseSummary: 'Starlight diadem hover, orbiting crimson hex spheres',
    soundSummary: 'Resonant starlight pulse + levitation shimmer',
    accentHex: 0xf43f5e,
  },
  {
    id: 'hero_wolverine',
    label: 'Cyber Fang',
    emoji: '⚔️',
    poseSummary: 'Feral berserker lunge & twin triple alloy blade slashes',
    soundSummary: 'Metallic blade lock + ferocious claw slash',
    accentHex: 0xfacc15,
  },
];

export const COSMIC_GUARDIAN_TOKENS = MARVEL_HERO_TOKENS;

export const MARVEL_MIX_BY_SEAT: readonly MarvelHeroArchetypeId[] = [
  'hero_iron',
  'hero_spidey',
  'hero_cap',
  'hero_thor',
  'hero_hulk',
];

export interface MarvelHeroDrawContext {
  gfx: Graphics;
  charId: MarvelHeroArchetypeId;
  gender: 'girl' | 'boy';
  colorHex: number;
  nowMs: number;
  seatIdx: number;
  pawnIdx: number;
  facing: 1 | -1;
  dirX: number;
  dirY: number;
  isMovable: boolean;
  isMoving: boolean;
  stepFraction: number;
  travelPhase: number;
  bounce: number;
  flightLift?: number;
  moveProgress?: number;
  celebrateProgress: number;
  celebrateKind: 'capture' | 'home_stretch' | 'center_home' | 'bonus' | null;
}

function blendHex(hexA: number, hexB: number, t: number): number {
  const rA = (hexA >> 16) & 0xff;
  const gA = (hexA >> 8) & 0xff;
  const bA = hexA & 0xff;
  const rB = (hexB >> 16) & 0xff;
  const gB = (hexB >> 8) & 0xff;
  const bB = hexB & 0xff;
  const r = Math.max(0, Math.min(255, Math.round(rA + (rB - rA) * t)));
  const g = Math.max(0, Math.min(255, Math.round(gA + (gB - gA) * t)));
  const b = Math.max(0, Math.min(255, Math.round(bA + (bB - bA) * t)));
  return (r << 16) | (g << 8) | b;
}

function drawCapsuleLimb(
  gfx: Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  fillHex: number,
  strokeHex = 0x090d16,
): void {
  gfx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: thickness + 2.2, color: strokeHex, cap: 'round' });
  gfx.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: thickness, color: fillHex, cap: 'round' });
}

export function drawMarvelHeroGroundAura(
  gfx: Graphics,
  charId: MarvelHeroArchetypeId,
  seatColorHex: number,
  groundFlatten: number,
  hopLiftScale: number,
  dirX: number,
  dirY: number,
  isMovableIdle: boolean,
  nowMs: number,
  seatIdx: number,
  pawnIdx: number,
): void {
  const heroMeta = MARVEL_HERO_TOKENS.find((m) => m.id === charId);
  const accent = heroMeta?.accentHex ?? seatColorHex;
  const lightTint = blendHex(seatColorHex, 0xffffff, 0.48);
  const pulse = isMovableIdle
    ? 1 + Math.sin(nowMs * 0.0085 + seatIdx * 0.9 + pawnIdx * 0.5) * 0.05
    : 1;

  // Seat-colored primary power aura + hero energy rim
  const auraR = 19.5 * pulse;
  gfx.ellipse(0, 0, auraR * 1.12, auraR * 1.12 * groundFlatten).fill({ color: seatColorHex, alpha: 0.16 });
  gfx.ellipse(0, 0, auraR * 0.86, auraR * 0.86 * groundFlatten).fill({ color: accent, alpha: 0.2 });

  const shadowR = 11.2 * hopLiftScale;
  gfx.ellipse(0, 0, shadowR, shadowR * groundFlatten).fill({ color: 0x000000, alpha: 0.34 * hopLiftScale });

  const ringR = 16.4 * pulse;
  gfx.ellipse(0, 0, ringR, ringR * groundFlatten).stroke({ width: 3.8, color: 0x090d16, alpha: 0.78 });
  gfx.ellipse(0, 0, ringR, ringR * groundFlatten).stroke({ width: 2.5, color: seatColorHex, alpha: 0.98 });
  gfx.ellipse(0, 0, ringR - 1.4, (ringR - 1.4) * groundFlatten).stroke({ width: 1.0, color: lightTint, alpha: 0.82 });

  const rawLen = Math.hypot(dirX, dirY);
  const ux = rawLen > 0.01 ? dirX / rawLen : 1;
  const uy = rawLen > 0.01 ? dirY / rawLen : 0;
  const rx = -uy;
  const ry = ux;
  const tipX = ux * (ringR + 4.8);
  const tipY = uy * (ringR + 4.8) * groundFlatten;
  const b1X = (ux * (ringR - 0.5) + rx * 4.0);
  const b1Y = (uy * (ringR - 0.5) + ry * 4.0) * groundFlatten;
  const b2X = (ux * (ringR - 0.5) - rx * 4.0);
  const b2Y = (uy * (ringR - 0.5) - ry * 4.0) * groundFlatten;
  gfx.poly([tipX, tipY, b1X, b1Y, b2X, b2Y]).fill(accent).stroke({ width: 1, color: 0x090d16 });
}

interface HeroPalette {
  suit: number;
  suitTrim: number;
  pants: number;
  boots: number;
  skin: number;
  mask: number | null;
  cape: number | null;
  aura: number;
}

function getHeroPalette(charId: MarvelHeroArchetypeId, seatColorHex: number): HeroPalette {
  switch (charId) {
    case 'hero_iron':
      return { suit: 0xc81e1e, suitTrim: 0xfacc15, pants: 0xb91c1c, boots: 0xfacc15, skin: 0xf6c9a5, mask: 0xfacc15, cape: null, aura: 0x38bdf8 };
    case 'hero_cap':
      return { suit: 0x1d4ed8, suitTrim: 0xdc2626, pants: 0x1e3a8a, boots: 0x991b1b, skin: 0xf6c9a5, mask: 0x1d4ed8, cape: null, aura: 0x60a5fa };
    case 'hero_thor':
      return { suit: 0x334155, suitTrim: 0xcbd5e1, pants: 0x1e293b, boots: 0x78350f, skin: 0xf6c9a5, mask: 0xe2e8f0, cape: 0xdc2626, aura: 0x67e8f9 };
    case 'hero_hulk':
      return { suit: 0x16a34a, suitTrim: 0x4ade80, pants: 0x7e22ce, boots: 0x15803d, skin: 0x22c55e, mask: null, cape: null, aura: 0x4ade80 };
    case 'hero_spidey':
      return { suit: 0xdc2626, suitTrim: 0x1e3a8a, pants: 0x1d4ed8, boots: 0xdc2626, skin: 0xdc2626, mask: 0xdc2626, cape: null, aura: 0xf8fafc };
    case 'hero_panther':
      return { suit: 0x111827, suitTrim: 0xa855f7, pants: 0x0f172a, boots: 0x1e1b4b, skin: 0x111827, mask: 0x111827, cape: null, aura: 0xc084fc };
    case 'hero_widow':
      return { suit: 0x18181b, suitTrim: 0x22d3ee, pants: 0x09090b, boots: 0x27272a, skin: 0xf6c9a5, mask: null, cape: null, aura: 0x22d3ee };
    case 'hero_strange':
      return { suit: 0x1e40af, suitTrim: 0xf59e0b, pants: 0x172554, boots: 0x451a03, skin: 0xf6c9a5, mask: null, cape: 0xb91c1c, aura: 0xfbbf24 };
    case 'hero_scarlet':
      return { suit: 0x991b1b, suitTrim: 0xf43f5e, pants: 0x450a0a, boots: 0x7f1d1d, skin: 0xf6c9a5, mask: null, cape: 0xdc2626, aura: 0xfb7185 };
    case 'hero_wolverine':
      return { suit: 0xeab308, suitTrim: 0x1e3a8a, pants: 0xeab308, boots: 0x1e3a8a, skin: 0xf6c9a5, mask: 0xeab308, cape: null, aura: 0xfef08a };
    default:
      return { suit: seatColorHex, suitTrim: 0xf1c40f, pants: 0x1e293b, boots: seatColorHex, skin: 0xf6c9a5, mask: null, cape: null, aura: seatColorHex };
  }
}

export function drawMarvelHeroToken(p: MarvelHeroDrawContext): void {
  const {
    gfx,
    charId,
    gender,
    colorHex,
    nowMs,
    seatIdx,
    pawnIdx,
    facing,
    dirX,
    dirY,
    isMovable,
    isMoving,
    stepFraction,
    travelPhase,
    flightLift = 0,
    moveProgress = 0,
    celebrateProgress,
    celebrateKind,
  } = p;

  gfx.clear();

  const pal = getHeroPalette(charId, colorHex);
  const lightSeatTint = blendHex(colorHex, 0xffffff, 0.45);
  const darkSeatTint = blendHex(colorHex, 0x090d16, 0.45);
  const isGirl = gender === 'girl';

  const rawLen = Math.hypot(dirX, dirY);
  const ux = rawLen > 0.01 ? dirX / rawLen : facing;
  const uy = rawLen > 0.01 ? dirY / rawLen : 0;
  const rx = -uy;
  const ry = ux;
  const gFlat = 0.44;
  const effFacing: 1 | -1 = Math.abs(ux) > 0.05 ? (ux >= 0 ? 1 : -1) : facing;

  const celebrating = celebrateProgress > 0 && celebrateProgress < 1;
  const activeCraft = isMoving || celebrating;
  const celWave = celebrating ? Math.sin(celebrateProgress * Math.PI) : 0;
  const craftPhase = isMoving ? travelPhase : celebrating ? celebrateProgress * Math.PI * 4 : nowMs * 0.004;
  const movablePulse = !activeCraft && isMovable ? Math.sin(nowMs * 0.006 + seatIdx * 0.9 + pawnIdx * 0.5) : 0;

  const isFlyer = charId === 'hero_iron' || charId === 'hero_thor' || charId === 'hero_strange' || charId === 'hero_scarlet';
  const isSwing = charId === 'hero_spidey';
  const isLeap = charId === 'hero_hulk';
  const moveT = Math.max(0, Math.min(1, moveProgress > 0 ? moveProgress : stepFraction));

  // Guardian movement elevation: smooth idle & signature locomotion
  let liftY = 0;
  if (isFlyer) {
    if (isMoving) {
      const bankSwell = Math.sin(moveT * Math.PI * 2) * 1.6;
      liftY = Math.max(10, flightLift) + bankSwell;
    } else if (celebrating) {
      liftY = 6 + celWave * 14;
    } else {
      // Smooth sustained aerial hover stance (no hopping)
      liftY = 3.2 + Math.sin(nowMs * 0.0045 + seatIdx + pawnIdx) * 1.4;
    }
  } else if (isSwing && isMoving) {
    // High-arc pendulum tether-swing lift synced with overhead anchor
    liftY = flightLift > 0 ? flightLift : Math.sin(moveT * Math.PI) * 28;
  } else if (isLeap && isMoving) {
    // Single heavy ballistic Jade Leap across the entire move
    liftY = flightLift > 0 ? flightLift : Math.sin(moveT * Math.PI) * 30;
  } else if (celebrating) {
    liftY = celWave * (isLeap ? 18 : 11);
  }

  let leanFwd = 0;
  let swaySide = 0;
  let torsoSquashY = 1;
  let flipTilt = 0;

  if (activeCraft) {
    switch (charId) {
      case 'hero_iron':
      case 'hero_thor':
        leanFwd = isMoving ? 8.4 : -1.2;
        swaySide = isMoving ? Math.sin(moveT * Math.PI * 2) * 3.0 : 0;
        torsoSquashY = 0.94;
        break;
      case 'hero_hulk':
        if (isMoving) {
          // Ballistic launch crouch -> airborne stretch -> heavy smash descent
          leanFwd = moveT < 0.2 ? 3.5 : moveT > 0.78 ? 8.2 : 5.6;
          torsoSquashY = moveT < 0.14 || moveT > 0.86 ? 0.78 : 1.04;
          swaySide = 0;
        } else {
          leanFwd = 1.5;
          torsoSquashY = 0.86;
        }
        break;
      case 'hero_spidey':
        if (isMoving) {
          // Pendulum swing tilt + mid-air acrobatic flip peak
          flipTilt =
            moveT > 0.3 && moveT < 0.78
              ? effFacing * ((moveT - 0.3) / 0.48) * Math.PI * 2
              : effFacing * Math.sin(moveT * Math.PI) * 0.42;
          leanFwd = 5.2;
          torsoSquashY = 0.88;
        } else {
          torsoSquashY = 0.82;
          leanFwd = 2.0;
        }
        break;
      case 'hero_panther':
      case 'hero_wolverine':
        torsoSquashY = 0.8;
        leanFwd = isMoving ? 9.2 : 2.5;
        break;
      case 'hero_widow':
        leanFwd = isMoving ? 6.2 : 1.0;
        swaySide = Math.sin(craftPhase * 1.2) * 1.6;
        break;
      case 'hero_strange':
      case 'hero_scarlet':
        leanFwd = isMoving ? 4.8 : 0;
        swaySide = Math.sin(moveT * Math.PI * 2) * 2.4;
        break;
      case 'hero_cap':
        leanFwd = isMoving ? 5.6 : 0.8;
        break;
    }
  }

  const mapGround = (fwd: number, side: number): { x: number; y: number } => ({
    x: fwd * ux + side * rx,
    y: (fwd * uy + side * ry) * gFlat,
  });

  const centerY = -20 - liftY;
  const mapPt = (fwd: number, side: number, ly: number): { x: number; y: number; depth: number } => {
    const heightFrac = ly < -12 ? (-ly - 12) / 28 : 0;
    const totalFwd = fwd + leanFwd * heightFrac;
    const totalSide = side + swaySide;
    const wx = totalFwd * ux + totalSide * rx;
    const wy = totalFwd * uy + totalSide * ry;
    let sx = wx;
    let sy = wy * gFlat + ly * torsoSquashY - liftY;
    if (Math.abs(flipTilt) > 0.01) {
      const dx = sx;
      const dy = sy - centerY;
      const c = Math.cos(flipTilt);
      const s = Math.sin(flipTilt);
      sx = dx * c - dy * s;
      sy = centerY + dx * s + dy * c;
    }
    return { x: sx, y: sy, depth: wy };
  };

  // Team seat-color pedestal + hero accent pointer
  gfx.ellipse(0, 0, 12.6, 5.2).fill({ color: darkSeatTint, alpha: 0.78 }).stroke({ width: 1.8, color: colorHex });
  const ptrTip = mapGround(14.8, 0);
  const ptrL = mapGround(9.4, -3.5);
  const ptrR = mapGround(9.4, 3.5);
  gfx.poly([ptrTip.x, ptrTip.y, ptrL.x, ptrL.y, ptrR.x, ptrR.y])
    .fill(pal.aura)
    .stroke({ width: 1, color: 0x090d16 });

  // Ground / Aerial Power VFX behind hero while moving or celebrating
  if (isMoving || celebrating) {
    if (charId === 'hero_iron') {
      const jetLen = 11 + Math.sin(nowMs * 0.03) * 3;
      const jL = mapPt(-3, -3.2, -3);
      const jLEnd = mapPt(-7, -3.5, 4 + jetLen);
      const jR = mapPt(-3, 3.2, -3);
      const jREnd = mapPt(-7, 3.5, 4 + jetLen);
      gfx.moveTo(jL.x, jL.y).lineTo(jLEnd.x, jLEnd.y).stroke({ width: 4.5, color: 0x38bdf8, alpha: 0.85, cap: 'round' });
      gfx.moveTo(jR.x, jR.y).lineTo(jREnd.x, jREnd.y).stroke({ width: 4.5, color: 0x38bdf8, alpha: 0.85, cap: 'round' });
      gfx.moveTo(jL.x, jL.y).lineTo(jLEnd.x, jLEnd.y).stroke({ width: 2.0, color: 0xffffff, alpha: 0.9, cap: 'round' });
      gfx.moveTo(jR.x, jR.y).lineTo(jREnd.x, jREnd.y).stroke({ width: 2.0, color: 0xffffff, alpha: 0.9, cap: 'round' });
    } else if (charId === 'hero_thor') {
      const z1 = mapPt(-5, -7, -36);
      const z2 = mapPt(-8, -3, -24);
      const z3 = mapPt(-5, -9, -15);
      gfx.moveTo(z1.x, z1.y).lineTo(z2.x, z2.y).lineTo(z3.x, z3.y)
        .stroke({ width: 2.2, color: 0x67e8f9, alpha: 0.85, cap: 'round', join: 'round' });
    } else if (charId === 'hero_hulk') {
      // Launch/landing seismic ground impact rings during Colossus Leap
      const impactPhase = moveT < 0.25 ? moveT / 0.25 : moveT > 0.72 ? (moveT - 0.72) / 0.28 : 0;
      if (impactPhase > 0 || celebrating) {
        const ringProg = celebrating ? celebrateProgress : impactPhase;
        const gc = mapGround(0, 0);
        const rad = 14 + ringProg * 15;
        gfx.ellipse(gc.x, gc.y, rad, rad * 0.42).stroke({
          width: 2.6,
          color: 0x4ade80,
          alpha: Math.max(0.15, (1 - ringProg) * 0.85),
        });
      }
    } else if (charId === 'hero_spidey') {
      // Taut overhead pendulum energy tether anchored above swing arc
      const webStart = mapPt(4, 2, -28);
      const swingLagFwd = (0.5 - moveT) * 26;
      const webAnchorX = webStart.x + ux * (18 + swingLagFwd);
      const webAnchorY = -liftY * 0.25 - 64;
      gfx.moveTo(webStart.x, webStart.y).lineTo(webAnchorX, webAnchorY)
        .stroke({ width: 1.7, color: 0xf8fafc, alpha: 0.9, cap: 'round' });
      gfx.circle(webAnchorX, webAnchorY, 2.0).fill({ color: 0xffffff, alpha: 0.85 });
    } else if (charId === 'hero_panther' || charId === 'hero_wolverine') {
      const slashC = charId === 'hero_panther' ? 0xc084fc : 0xfef08a;
      const t1 = mapPt(-8, -3, -18);
      const t2 = mapPt(-21, -3, -18);
      const t3 = mapPt(-8, 3, -25);
      const t4 = mapPt(-19, 3, -25);
      gfx.moveTo(t1.x, t1.y).lineTo(t2.x, t2.y).stroke({ width: 2.0, color: slashC, alpha: 0.72, cap: 'round' });
      gfx.moveTo(t3.x, t3.y).lineTo(t4.x, t4.y).stroke({ width: 1.8, color: 0xffffff, alpha: 0.62, cap: 'round' });
    }
  }

  // Flowing Cape for Storm Titan / Astral Sage / Starlight Mystic (drawn behind torso when looking forward)
  const facingAway = uy < -0.35;
  if (pal.cape && !facingAway) {
    const capeWave = isMoving || celebrating ? Math.sin(craftPhase * 1.4) * 3.5 : Math.sin(nowMs * 0.004) * 1.2;
    const cTopL = mapPt(-2, -6.5, -28);
    const cTopR = mapPt(-2, 6.5, -28);
    const cBotR = mapPt(isMoving ? -13 : -7, 8 + capeWave, -6);
    const cBotL = mapPt(isMoving ? -13 : -7, -8 + capeWave, -6);
    gfx.poly([cTopL.x, cTopL.y, cTopR.x, cTopR.y, cBotR.x, cBotR.y, cBotL.x, cBotL.y])
      .fill(pal.cape)
      .stroke({ width: 1.4, color: 0x090d16, join: 'round' });
  }

  // Jade Colossus has extra bulky muscular proportions
  const isHulk = charId === 'hero_hulk';
  const scaleW = isHulk ? 1.32 : isGirl ? 0.88 : 1.04;
  const shoulderHalf = (isHulk ? 10.2 : 7.6) * (isGirl ? 0.86 : 1);
  const waistHalf = (isHulk ? 7.6 : 5.5) * (isGirl ? 0.8 : 1);
  const hipY = isHulk ? -15 : -13;
  const footY = -1.5;
  const shoulderY = isHulk ? -31 : -27.5;
  const legThick = isHulk ? 5.6 : 4.1;
  const armThick = isHulk ? 5.2 : 3.3;

  const stanceSide = isHulk ? 4.8 : 3.5;
  const hipL = mapPt(0, -stanceSide * 0.72, hipY);
  const hipR = mapPt(0, stanceSide * 0.72, hipY);
  const isAerialPose = isFlyer || ((isSwing || isLeap) && isMoving);
  const stride = isMoving && !isAerialPose ? Math.sin(craftPhase * 1.35) * 7.6 : 0;

  const footL = !activeCraft || isAerialPose
    ? mapPt(isAerialPose && isMoving ? -3.0 : 0.4, -stanceSide, footY - (isSwing && isMoving ? 3.5 : 0))
    : mapPt(-stride * 0.7, -stanceSide, footY - Math.max(0, -stride) * 0.4);
  const footR = !activeCraft || isAerialPose
    ? mapPt(isAerialPose && isMoving ? 2.2 : 0.4, stanceSide, footY - (isLeap && isMoving ? 2.5 : 0))
    : mapPt(stride * 0.7, stanceSide, footY - Math.max(0, stride) * 0.4);
  const toeL = mapPt((footL === hipL ? 0 : isAerialPose ? 1 : 3.2) + (!activeCraft || isAerialPose ? 0 : -stride * 0.7), -stanceSide, footY);
  const toeR = mapPt((footR === hipR ? 0 : isAerialPose ? 4.5 : 3.2) + (!activeCraft || isAerialPose ? 0 : stride * 0.7), stanceSide, footY);

  const drawLeg = (hipPt: { x: number; y: number }, footPt: { x: number; y: number }, toePt: { x: number; y: number }) => {
    drawCapsuleLimb(gfx, hipPt.x, hipPt.y, footPt.x, footPt.y, legThick, pal.pants);
    drawCapsuleLimb(gfx, footPt.x, footPt.y, toePt.x, toePt.y, legThick * 0.82, pal.boots, 0x090d16);
  };

  if (footL.depth <= footR.depth) {
    drawLeg(hipL, footL, toeL);
    drawLeg(hipR, footR, toeR);
  } else {
    drawLeg(hipR, footR, toeR);
    drawLeg(hipL, footL, toeL);
  }

  // Arms geometry & hero combat/magic poses
  const shAttach = shoulderHalf * 0.88;
  const shL = mapPt(0, -shAttach, shoulderY + 1.2);
  const shR = mapPt(0, shAttach, shoulderY + 1.2);

  let handLFwd = 0.5;
  let handLSide = -(shAttach + 2.5);
  let handLY = -13.5 + movablePulse * 0.8;
  let handRFwd = 0.5;
  let handRSide = shAttach + 2.5;
  let handRY = -13.5 - movablePulse * 0.8;

  if (celebrating) {
    switch (charId) {
      case 'hero_iron':
        handLFwd = 3; handLSide = -(shAttach + 4); handLY = -40;
        handRFwd = 3; handRSide = shAttach + 4; handRY = -40;
        break;
      case 'hero_thor':
        handLFwd = 0; handLSide = -(shAttach + 2.5); handLY = -18;
        handRFwd = 3; handRSide = shAttach + 2.8; handRY = -43;
        break;
      case 'hero_cap':
        handLFwd = 5; handLSide = -(shAttach + 2.5); handLY = -28;
        handRFwd = 2; handRSide = shAttach + 3; handRY = -39;
        break;
      case 'hero_hulk':
        handLFwd = 4; handLSide = -(shAttach + 5); handLY = -38 + celWave * 6;
        handRFwd = 4; handRSide = shAttach + 5; handRY = -38 + celWave * 6;
        break;
      case 'hero_strange':
      case 'hero_scarlet':
        handLFwd = 7; handLSide = -(shAttach + 4); handLY = -28;
        handRFwd = 7; handRSide = shAttach + 4; handRY = -28;
        break;
      default:
        handLFwd = 3; handLSide = -(shAttach + 4); handLY = -35;
        handRFwd = 3; handRSide = shAttach + 4; handRY = -35;
        break;
    }
  } else if (isMoving) {
    switch (charId) {
      case 'hero_iron':
        handLFwd = -5.5; handLSide = -(shAttach + 2.8); handLY = -16;
        handRFwd = 8.5; handRSide = shAttach + 2.0; handRY = -27;
        break;
      case 'hero_thor':
        handLFwd = -4; handLSide = -(shAttach + 2.2); handLY = -17;
        handRFwd = 9.2; handRSide = shAttach + 2.2; handRY = -31;
        break;
      case 'hero_cap':
        handLFwd = 7.5; handLSide = -(shAttach + 2.5); handLY = -24;
        handRFwd = -stride * 0.4; handRSide = shAttach + 2.4; handRY = -17;
        break;
      case 'hero_strange':
      case 'hero_scarlet': {
        const w = Math.sin(craftPhase * 1.2) * 3.5;
        handLFwd = 6.5; handLSide = -(shAttach + 3.2); handLY = -23 + w;
        handRFwd = 6.5; handRSide = shAttach + 3.2; handRY = -23 - w;
        break;
      }
      case 'hero_panther':
      case 'hero_wolverine':
        handLFwd = 7.5 + stride * 0.4; handLSide = -(shAttach + 2.4); handLY = -20;
        handRFwd = 7.5 - stride * 0.4; handRSide = shAttach + 2.4; handRY = -20;
        break;
      default:
        handLFwd = -stride * 0.65; handLSide = -(shAttach + 2.2); handLY = -18 - stride * 0.4;
        handRFwd = stride * 0.65; handRSide = shAttach + 2.2; handRY = -18 + stride * 0.4;
        break;
    }
  } else {
    // Relaxed ready stance with subtle signature hold
    if (charId === 'hero_cap') {
      handLFwd = 4.2; handLSide = -(shAttach + 2.5); handLY = -20;
    } else if (charId === 'hero_thor') {
      handRFwd = 2.8; handRSide = shAttach + 2.5; handRY = -16;
    }
  }

  const hL = mapPt(handLFwd, handLSide, handLY);
  const hR = mapPt(handRFwd, handRSide, handRY);

  const topSpine = mapPt(0, 0, shoulderY);
  const botSpine = mapPt(0, 0, hipY);
  const shHalfScreen = Math.hypot(shoulderHalf * uy, shoulderHalf * 0.64 * ux);
  const waHalfScreen = Math.hypot(waistHalf * uy, waistHalf * 0.66 * ux);

  const torsoOffset = (pt: { x: number; y: number }, dx: number, dy: number) => {
    if (Math.abs(flipTilt) <= 0.01) return { x: pt.x + dx, y: pt.y + dy };
    const c = Math.cos(flipTilt);
    const s = Math.sin(flipTilt);
    return { x: pt.x + dx * c - dy * s, y: pt.y + dx * s + dy * c };
  };
  const tShL = torsoOffset(topSpine, -shHalfScreen, 0);
  const tShR = torsoOffset(topSpine, shHalfScreen, 0);
  const tWaR = torsoOffset(botSpine, waHalfScreen, 0);
  const tWaL = torsoOffset(botSpine, -waHalfScreen, 0);

  const leftArmBehind = shL.depth + hL.depth < shR.depth + hR.depth;
  if (leftArmBehind) {
    drawCapsuleLimb(gfx, shL.x, shL.y, hL.x, hL.y, armThick, pal.suit);
  } else {
    drawCapsuleLimb(gfx, shR.x, shR.y, hR.x, hR.y, armThick, pal.suit);
  }

  // Torso polygon + hero chest insignia
  gfx.poly([tShL.x, tShL.y, tShR.x, tShR.y, tWaR.x, tWaR.y, tWaL.x, tWaL.y])
    .fill(pal.suit)
    .stroke({ width: 1.8, color: 0x090d16, join: 'round' });

  // Seat team accent shoulder stripe / belt so seat color stays ultra-clear in 5-way play!
  const bL = torsoOffset(botSpine, -(waHalfScreen + 0.5), -1.5);
  const bR = torsoOffset(botSpine, waHalfScreen + 0.5, -1.5);
  drawCapsuleLimb(gfx, bL.x, bL.y, bR.x, bR.y, 2.5, colorHex, 0x090d16);

  if (uy > -0.45) {
    const chestPt = mapPt(2.0, 0, shoulderY + 5.8);
    if (charId === 'hero_iron') {
      gfx.circle(chestPt.x, chestPt.y, 2.7).fill(0x38bdf8).stroke({ width: 1.1, color: 0xfacc15 });
      gfx.circle(chestPt.x, chestPt.y, 1.3).fill(0xffffff);
    } else if (charId === 'hero_cap') {
      gfx.circle(chestPt.x, chestPt.y, 2.4).fill(0xffffff).stroke({ width: 0.9, color: 0xdc2626 });
    } else if (charId === 'hero_thor') {
      gfx.circle(chestPt.x - 2.6, chestPt.y - 1.2, 1.8).fill(0xe2e8f0).stroke({ width: 0.8, color: 0x090d16 });
      gfx.circle(chestPt.x + 2.6, chestPt.y - 1.2, 1.8).fill(0xe2e8f0).stroke({ width: 0.8, color: 0x090d16 });
    } else if (charId === 'hero_spidey') {
      gfx.ellipse(chestPt.x, chestPt.y, 2.0, 2.5).fill(0x090d16);
    } else if (charId === 'hero_panther') {
      gfx.moveTo(chestPt.x - 4, chestPt.y - 2).lineTo(chestPt.x, chestPt.y + 1.5).lineTo(chestPt.x + 4, chestPt.y - 2)
        .stroke({ width: 1.8, color: 0xc084fc, cap: 'round' });
    } else if (charId === 'hero_strange') {
      gfx.circle(chestPt.x, chestPt.y, 2.1).fill(0x22c55e).stroke({ width: 1.1, color: 0xfacc15 });
    } else if (charId === 'hero_wolverine') {
      const sL = mapPt(1.5, -2.5, shoulderY + 6.5);
      const sR = mapPt(1.5, 2.5, shoulderY + 6.5);
      drawCapsuleLimb(gfx, sL.x, sL.y, sR.x, sR.y, 1.6, 0x1e3a8a, 0x090d16);
    }
  }

  // Front arm
  if (leftArmBehind) {
    drawCapsuleLimb(gfx, shR.x, shR.y, hR.x, hR.y, armThick, pal.suit);
  } else {
    drawCapsuleLimb(gfx, shL.x, shL.y, hL.x, hL.y, armThick, pal.suit);
  }

  // Hero Signature Weapons & Power Orbs
  if (charId === 'hero_cap') {
    const shPos = mapPt(handLFwd + 2.5, handLSide - 1.5, handLY);
    gfx.circle(shPos.x, shPos.y, 7.6).fill(0xdc2626).stroke({ width: 1.6, color: 0x090d16 });
    gfx.circle(shPos.x, shPos.y, 5.4).fill(0xffffff);
    gfx.circle(shPos.x, shPos.y, 3.3).fill(0xdc2626);
    gfx.circle(shPos.x, shPos.y, 1.9).fill(0x1d4ed8);
    gfx.circle(shPos.x, shPos.y, 0.9).fill(0xffffff);
  } else if (charId === 'hero_thor') {
    const handleTip = mapPt(handRFwd + 4.5, handRSide + 1.5, handRY - 6.5);
    drawCapsuleLimb(gfx, hR.x, hR.y, handleTip.x, handleTip.y, 2.0, 0x78350f, 0x090d16);
    gfx.rect(handleTip.x - 4.4, handleTip.y - 3.2, 8.8, 5.8).fill(0x94a3b8).stroke({ width: 1.4, color: 0x090d16 });
    if (celebrating || isMoving) {
      gfx.circle(handleTip.x, handleTip.y, 6.2).stroke({ width: 1.4, color: 0x67e8f9, alpha: 0.78 });
    }
  } else if (charId === 'hero_iron') {
    if (isMoving || celebrating) {
      gfx.circle(hR.x, hR.y, 3.2).fill(0x38bdf8);
      gfx.circle(hR.x, hR.y, 1.5).fill(0xffffff);
      if (celebrating) {
        gfx.circle(hL.x, hL.y, 3.2).fill(0x38bdf8);
        gfx.circle(hL.x, hL.y, 1.5).fill(0xffffff);
        const beamEndR = mapPt(handRFwd + 5, handRSide + 4, handRY - 18);
        const beamEndL = mapPt(handLFwd + 5, handLSide - 4, handLY - 18);
        gfx.moveTo(hR.x, hR.y).lineTo(beamEndR.x, beamEndR.y).stroke({ width: 2.8, color: 0x38bdf8, alpha: 0.85, cap: 'round' });
        gfx.moveTo(hL.x, hL.y).lineTo(beamEndL.x, beamEndL.y).stroke({ width: 2.8, color: 0x38bdf8, alpha: 0.85, cap: 'round' });
      }
    }
  } else if (charId === 'hero_strange' || charId === 'hero_scarlet') {
    const magicColor = charId === 'hero_strange' ? 0xf59e0b : 0xf43f5e;
    const magicCore = charId === 'hero_strange' ? 0xfef08a : 0xfda4af;
    const rOrb = celebrating ? 5.6 : isMoving ? 4.4 : 3.0;
    gfx.circle(hL.x, hL.y, rOrb).stroke({ width: 1.7, color: magicColor, alpha: 0.92 });
    gfx.circle(hL.x, hL.y, rOrb * 0.45).fill(magicCore);
    gfx.circle(hR.x, hR.y, rOrb).stroke({ width: 1.7, color: magicColor, alpha: 0.92 });
    gfx.circle(hR.x, hR.y, rOrb * 0.45).fill(magicCore);
  } else if (charId === 'hero_widow') {
    gfx.circle(hL.x, hL.y, 2.2).fill(0x22d3ee);
    gfx.circle(hR.x, hR.y, 2.2).fill(0x22d3ee);
  } else if (charId === 'hero_wolverine' || charId === 'hero_panther') {
    const clawColor = charId === 'hero_panther' ? 0xc084fc : 0xe2e8f0;
    const clawReach = charId === 'hero_wolverine' ? 7.5 : 5.2;
    [-1.4, 0, 1.4].forEach((offset) => {
      const tipR = mapPt(handRFwd + clawReach, handRSide + offset, handRY + 1);
      gfx.moveTo(hR.x, hR.y + offset * 0.7).lineTo(tipR.x, tipR.y)
        .stroke({ width: 1.4, color: clawColor, cap: 'round' });
      const tipL = mapPt(handLFwd + clawReach, handLSide + offset, handLY + 1);
      gfx.moveTo(hL.x, hL.y + offset * 0.7).lineTo(tipL.x, tipL.y)
        .stroke({ width: 1.4, color: clawColor, cap: 'round' });
    });
  }

  // Head + Hero Mask / Helmet / Tiara / Hair
  const headY = isHulk ? -39.5 : -35;
  const headR = isHulk ? 7.2 : 6.2 * (scaleW > 1 ? 1.02 : 1);
  const headCenter = mapPt(activeCraft ? 1.4 : 0.6, 0, headY);
  const headBaseColor = facingAway
    ? pal.mask ?? (charId === 'hero_hulk' ? pal.skin : charId === 'hero_widow' ? 0xb91c1c : 0x1e293b)
    : pal.mask ?? pal.skin;

  if (isGirl && !facingAway && !pal.mask) {
    const hairBack = mapPt(-5.2, 0, headY + 1.4);
    const hairC = charId === 'hero_widow' ? 0xb91c1c : charId === 'hero_scarlet' ? 0x7c2d12 : 0x2b1b17;
    gfx.circle(hairBack.x, hairBack.y, 4.6).fill(hairC).stroke({ width: 1.3, color: 0x090d16 });
  }

  gfx.circle(headCenter.x, headCenter.y, headR)
    .fill(headBaseColor)
    .stroke({ width: 1.7, color: 0x090d16 });

  const eyeShiftX = ux * 2.2;
  const eyeShiftY = Math.max(-1.2, uy * 1.4);
  const sepX = -uy * 1.75;

  if (!facingAway) {
    if (charId === 'hero_iron') {
      // Gold faceplate + glowing cyan eyes
      gfx.ellipse(headCenter.x + eyeShiftX * 0.6, headCenter.y + 0.4, 4.2, 4.6).fill(0xfacc15).stroke({ width: 1.2, color: 0xb91c1c });
      gfx.circle(headCenter.x + eyeShiftX - sepX, headCenter.y - 0.6 + eyeShiftY * 0.4, 1.0).fill(0x38bdf8);
      gfx.circle(headCenter.x + eyeShiftX + sepX, headCenter.y - 0.6 + eyeShiftY * 0.4, 1.0).fill(0x38bdf8);
    } else if (charId === 'hero_spidey') {
      // Crisp angled visor-lenses for Neon Acrobat
      gfx.ellipse(headCenter.x + eyeShiftX - sepX * 1.15, headCenter.y - 0.5 + eyeShiftY * 0.4, 2.0, 1.25).fill(0xffffff).stroke({ width: 0.9, color: 0x090d16 });
      gfx.ellipse(headCenter.x + eyeShiftX + sepX * 1.15, headCenter.y - 0.5 + eyeShiftY * 0.4, 2.0, 1.25).fill(0xffffff).stroke({ width: 0.9, color: 0x090d16 });
    } else if (charId === 'hero_panther') {
      // Glowing violet mask eyes + sharp jaguar ears
      gfx.circle(headCenter.x + eyeShiftX - sepX, headCenter.y - 0.4 + eyeShiftY * 0.4, 1.0).fill(0xc084fc);
      gfx.circle(headCenter.x + eyeShiftX + sepX, headCenter.y - 0.4 + eyeShiftY * 0.4, 1.0).fill(0xc084fc);
      gfx.poly([headCenter.x - 4.5, headCenter.y - 4.2, headCenter.x - 5.5, headCenter.y - 9.2, headCenter.x - 1.5, headCenter.y - 5.6])
        .fill(0x111827).stroke({ width: 1.1, color: 0x090d16 });
      gfx.poly([headCenter.x + 4.5, headCenter.y - 4.2, headCenter.x + 5.5, headCenter.y - 9.2, headCenter.x + 1.5, headCenter.y - 5.6])
        .fill(0x111827).stroke({ width: 1.1, color: 0x090d16 });
    } else if (charId === 'hero_wolverine') {
      // Lower face jaw + sharp winged mask fins
      gfx.ellipse(headCenter.x + eyeShiftX * 0.6, headCenter.y + 2.6, 3.8, 2.6).fill(pal.skin);
      gfx.poly([headCenter.x - 4.2, headCenter.y - 2.0, headCenter.x - 8.6, headCenter.y - 8.6, headCenter.x - 1.6, headCenter.y - 4.2])
        .fill(0x090d16);
      gfx.poly([headCenter.x + 4.2, headCenter.y - 2.0, headCenter.x + 8.6, headCenter.y - 8.6, headCenter.x + 1.6, headCenter.y - 4.2])
        .fill(0x090d16);
      gfx.circle(headCenter.x + eyeShiftX - sepX, headCenter.y - 0.6, 1.0).fill(0xffffff);
      gfx.circle(headCenter.x + eyeShiftX + sepX, headCenter.y - 0.6, 1.0).fill(0xffffff);
    } else if (charId === 'hero_cap') {
      gfx.ellipse(headCenter.x + eyeShiftX * 0.6, headCenter.y + 2.6, 3.6, 2.4).fill(pal.skin);
      gfx.circle(headCenter.x + eyeShiftX * 0.6, headCenter.y - 3.6, 1.2).fill(0xffffff);
      gfx.circle(headCenter.x + eyeShiftX - sepX, headCenter.y - 0.4, 0.85).fill(0x090d16);
      gfx.circle(headCenter.x + eyeShiftX + sepX, headCenter.y - 0.4, 0.85).fill(0x090d16);
    } else if (charId === 'hero_thor') {
      gfx.ellipse(headCenter.x, headCenter.y - 3.5, headR * 0.9, 2.6).fill(0xe2e8f0).stroke({ width: 1, color: 0x090d16 });
      gfx.poly([headCenter.x - 5.2, headCenter.y - 3.5, headCenter.x - 9.4, headCenter.y - 8.5, headCenter.x - 3.4, headCenter.y - 5.0])
        .fill(0xf8fafc).stroke({ width: 0.9, color: 0x090d16 });
      gfx.poly([headCenter.x + 5.2, headCenter.y - 3.5, headCenter.x + 9.4, headCenter.y - 8.5, headCenter.x + 3.4, headCenter.y - 5.0])
        .fill(0xf8fafc).stroke({ width: 0.9, color: 0x090d16 });
      gfx.circle(headCenter.x + eyeShiftX - sepX, headCenter.y - 0.3, 0.9).fill(0x090d16);
      gfx.circle(headCenter.x + eyeShiftX + sepX, headCenter.y - 0.3, 0.9).fill(0x090d16);
    } else {
      const hairC = charId === 'hero_widow'
        ? 0xb91c1c
        : charId === 'hero_scarlet'
          ? 0x7c2d12
          : charId === 'hero_hulk'
            ? 0x14532d
            : 0x1e293b;
      gfx.ellipse(headCenter.x, headCenter.y - 3.6, headR * 0.88, headR * 0.48).fill(hairC);
      if (charId === 'hero_scarlet') {
        // Original peaked Starlight Diadem
        gfx.poly([
          headCenter.x - 4.4, headCenter.y - 2.6,
          headCenter.x - 2.2, headCenter.y - 6.8,
          headCenter.x, headCenter.y - 8.2,
          headCenter.x + 2.2, headCenter.y - 6.8,
          headCenter.x + 4.4, headCenter.y - 2.6,
        ]).fill(0xf43f5e).stroke({ width: 1.0, color: 0x090d16 });
      }
      gfx.circle(headCenter.x + eyeShiftX - sepX, headCenter.y - 0.3 + eyeShiftY * 0.4, 0.9).fill(0x090d16);
      gfx.circle(headCenter.x + eyeShiftX + sepX, headCenter.y - 0.3 + eyeShiftY * 0.4, 0.9).fill(0x090d16);
    }
  } else if (pal.cape) {
    const capeWave = isMoving ? Math.sin(craftPhase * 1.4) * 3 : 0;
    const cTopL = mapPt(-2, -6.5, -28);
    const cTopR = mapPt(-2, 6.5, -28);
    const cBotR = mapPt(-10, 8 + capeWave, -6);
    const cBotL = mapPt(-10, -8 + capeWave, -6);
    gfx.poly([cTopL.x, cTopL.y, cTopR.x, cTopR.y, cBotR.x, cBotR.y, cBotL.x, cBotL.y])
      .fill(pal.cape)
      .stroke({ width: 1.4, color: 0x090d16, join: 'round' });
  }

  // Victory / Capture Hero Aura Sparks
  if (celebrating && (celebrateKind === 'capture' || celebrateKind === 'center_home')) {
    const sparkR = 15 + celWave * 7;
    for (let s = 0; s < 5; s++) {
      const ang = celebrateProgress * Math.PI * 3.5 + (s * Math.PI * 2) / 5;
      const sx = Math.cos(ang) * sparkR;
      const sy = centerY + Math.sin(ang) * sparkR * 0.68;
      gfx.circle(sx, sy, 2.3 * (1 - celebrateProgress * 0.35)).fill(s % 2 === 0 ? pal.aura : lightSeatTint);
    }
  }
}
