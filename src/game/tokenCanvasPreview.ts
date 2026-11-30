import type { Graphics } from 'pixi.js';
import {
  drawCharacterToken,
  getCharacterMeta,
  isMarvelHeroCharacter,
  type CharacterArchetypeId,
  type CharacterCelebrationKind,
  type CharacterGender,
} from './characterTokens';
import { MARVEL_HERO_TOKENS } from './marvelTokens';

type FillArg = number | { color?: number; alpha?: number };
type StrokeArg = { width?: number; color?: number; alpha?: number; cap?: CanvasLineCap; join?: CanvasLineJoin };

function hexToRgba(hex: number, alpha = 1): string {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  const b = hex & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

/**
 * Lightweight 2D Canvas adapter implementing the exact Pixi Graphics drawing subset
 * used by characterTokens, animalTokens, marvelTokens, and classic pawn tokens.
 * Enables single-source-of-truth high-DPI rendering inside full-screen celebration overlays.
 */
export function createCanvas2DGraphicsAdapter(ctx: CanvasRenderingContext2D): Graphics {
  let pendingSegments: Array<() => void> = [];
  let hasActivePath = false;

  const beginCompoundPath = () => {
    ctx.beginPath();
    for (const seg of pendingSegments) seg();
  };

  const resetPath = () => {
    pendingSegments = [];
    hasActivePath = false;
  };

  const adapter = {
    clear() {
      resetPath();
      return adapter;
    },
    circle(x: number, y: number, r: number) {
      if (!hasActivePath) pendingSegments = [];
      hasActivePath = true;
      pendingSegments.push(() => {
        ctx.moveTo(x + Math.max(0.2, r), y);
        ctx.arc(x, y, Math.max(0.2, r), 0, Math.PI * 2);
      });
      return adapter;
    },
    ellipse(x: number, y: number, rx: number, ry: number) {
      if (!hasActivePath) pendingSegments = [];
      hasActivePath = true;
      pendingSegments.push(() => {
        ctx.moveTo(x + Math.max(0.2, rx), y);
        ctx.ellipse(x, y, Math.max(0.2, rx), Math.max(0.2, ry), 0, 0, Math.PI * 2);
      });
      return adapter;
    },
    rect(x: number, y: number, w: number, h: number) {
      if (!hasActivePath) pendingSegments = [];
      hasActivePath = true;
      pendingSegments.push(() => {
        ctx.rect(x, y, w, h);
      });
      return adapter;
    },
    poly(pts: number[]) {
      if (!hasActivePath) pendingSegments = [];
      hasActivePath = true;
      pendingSegments.push(() => {
        if (pts.length >= 2) {
          ctx.moveTo(pts[0], pts[1]);
          for (let i = 2; i < pts.length; i += 2) {
            ctx.lineTo(pts[i], pts[i + 1]);
          }
          ctx.closePath();
        }
      });
      return adapter;
    },
    moveTo(x: number, y: number) {
      if (!hasActivePath) pendingSegments = [];
      hasActivePath = true;
      pendingSegments.push(() => {
        ctx.moveTo(x, y);
      });
      return adapter;
    },
    lineTo(x: number, y: number) {
      hasActivePath = true;
      pendingSegments.push(() => {
        ctx.lineTo(x, y);
      });
      return adapter;
    },
    fill(arg: FillArg) {
      const color = typeof arg === 'number' ? arg : (arg?.color ?? 0xffffff);
      const alpha = typeof arg === 'number' ? 1 : (arg?.alpha ?? 1);
      beginCompoundPath();
      ctx.fillStyle = hexToRgba(color, alpha);
      ctx.fill();
      hasActivePath = false;
      return adapter;
    },
    stroke(arg?: StrokeArg) {
      const color = arg?.color ?? 0x0f172a;
      const alpha = arg?.alpha ?? 1;
      const width = arg?.width ?? 1;
      beginCompoundPath();
      ctx.strokeStyle = hexToRgba(color, alpha);
      ctx.lineWidth = width;
      ctx.lineCap = arg?.cap ?? 'round';
      ctx.lineJoin = arg?.join ?? 'round';
      ctx.stroke();
      hasActivePath = false;
      return adapter;
    },
  };

  return adapter as unknown as Graphics;
}

export function drawClassicPawnVector(
  gfx: Graphics,
  colorHex: number,
  nowMs: number,
  bounce = 0,
  celebrateProgress = 0,
): void {
  gfx.clear();
  const r = (colorHex >> 16) & 0xff;
  const g = (colorHex >> 8) & 0xff;
  const b = colorHex & 0xff;
  const blend = (tr: number, tg: number, tb: number, t: number) =>
    ((Math.round(r + (tr - r) * t) & 0xff) << 16) |
    ((Math.round(g + (tg - g) * t) & 0xff) << 8) |
    (Math.round(b + (tb - b) * t) & 0xff);

  const lightTint = blend(255, 255, 255, 0.45);
  const darkTint = blend(10, 14, 24, 0.45);
  const wave = celebrateProgress > 0 ? Math.sin(celebrateProgress * Math.PI) : 0;
  const lift = bounce + wave * 10;

  // Ground halo
  gfx.ellipse(0, 0, 13.5, 5.5).fill({ color: darkTint, alpha: 0.72 }).stroke({ width: 1.8, color: lightTint });
  // Base pedestal skirt
  gfx.ellipse(0, -1.5 - lift, 10.5, 4.0).fill(darkTint).stroke({ width: 1.6, color: 0x090d16 });
  // 3D tapered pawn cone
  gfx.poly([-8.8, -2 - lift, 8.8, -2 - lift, 4.6, -21 - lift, -4.6, -21 - lift])
    .fill(colorHex)
    .stroke({ width: 1.8, color: 0x090d16, join: 'round' });
  // Vertical specular facet
  gfx.poly([-2.4, -4 - lift, 0.6, -4 - lift, 0.2, -20 - lift, -1.6, -20 - lift])
    .fill({ color: lightTint, alpha: 0.65 });
  // Collar ring
  gfx.ellipse(0, -21.2 - lift, 6.2, 2.2).fill(0xf1c40f).stroke({ width: 1.3, color: 0x090d16 });
  // Crowned head sphere
  gfx.circle(0, -29.2 - lift, 7.8).fill(colorHex).stroke({ width: 1.9, color: 0x090d16 });
  gfx.circle(-2.4, -31.8 - lift, 2.6).fill({ color: 0xffffff, alpha: 0.52 });

  // Orbiting gold victory stars
  if (celebrateProgress > 0) {
    for (let i = 0; i < 4; i++) {
      const ang = nowMs * 0.005 + (i * Math.PI) / 2;
      gfx.circle(Math.cos(ang) * 16, -22 - lift + Math.sin(ang) * 7, 2.1).fill(0xf1c40f);
    }
  }
}

export interface FullScreenCelebrationRenderOpts {
  charId: CharacterArchetypeId | null;
  gender: CharacterGender;
  colorHex: number;
  nowMs: number;
  celebrateKind?: CharacterCelebrationKind;
  intensity?: number; // 0..1 fade envelope
}

export function drawFullScreenTokenCelebration(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: FullScreenCelebrationRenderOpts,
): void {
  const { charId, gender, colorHex, nowMs, celebrateKind = 'center_home', intensity = 1 } = opts;
  ctx.clearRect(0, 0, width, height);

  const heroMeta = charId && isMarvelHeroCharacter(charId)
    ? MARVEL_HERO_TOKENS.find((m) => m.id === charId)
    : null;
  const accentHex = heroMeta?.accentHex ?? colorHex;

  const cx = width * 0.5;
  const cy = height * 0.56;
  const baseScale = Math.max(2.6, Math.min(5.2, Math.min(width, height) / 108));

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, intensity));

  // 1. Dramatic radial hero spotlight behind token
  const rad = ctx.createRadialGradient(cx, cy - baseScale * 14, baseScale * 4, cx, cy - baseScale * 14, baseScale * 54);
  rad.addColorStop(0, hexToRgba(accentHex, 0.42));
  rad.addColorStop(0.45, hexToRgba(colorHex, 0.24));
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, width, height);

  // 2. Signature Hero / Token Full-Screen Backdrop FX
  const spin = nowMs * 0.0022;
  const ringPulse = 1 + Math.sin(nowMs * 0.007) * 0.06;

  // Rotating sun-ray beams in seat + hero accent color
  ctx.save();
  ctx.translate(cx, cy - baseScale * 15);
  ctx.rotate(spin * 0.5);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-baseScale * 5, -baseScale * 54);
    ctx.lineTo(baseScale * 5, -baseScale * 54);
    ctx.closePath();
    ctx.fillStyle = hexToRgba(i % 2 === 0 ? accentHex : 0xf1c40f, 0.085);
    ctx.fill();
  }
  ctx.restore();

  // Hero-specific full-stage VFX
  if (charId === 'hero_thor') {
    // Crackling lightning bolts striking toward Mjolnir
    for (let b = 0; b < 3; b++) {
      const phase = ((nowMs * 0.004 + b * 0.37) % 1);
      if (phase < 0.55) {
        const bx = cx + (b - 1) * baseScale * 24;
        ctx.beginPath();
        ctx.moveTo(bx - 12, 0);
        ctx.lineTo(bx + 14, cy * 0.35);
        ctx.lineTo(bx - 10, cy * 0.55);
        ctx.lineTo(cx + (b - 1) * 14, cy - baseScale * 22);
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.85)';
        ctx.lineWidth = 3.2;
        ctx.stroke();
      }
    }
  } else if (charId === 'hero_strange' || charId === 'hero_scarlet') {
    // Rotating mystic Eldritch / Chaos runes ring
    ctx.save();
    ctx.translate(cx, cy - baseScale * 15);
    ctx.rotate(-spin * 1.4);
    const runeR = baseScale * 28 * ringPulse;
    ctx.strokeStyle = hexToRgba(accentHex, 0.72);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, runeR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      ctx.rect(
        Math.cos(a) * runeR * 0.72 - runeR * 0.14,
        Math.sin(a) * runeR * 0.72 - runeR * 0.14,
        runeR * 0.28,
        runeR * 0.28,
      );
    }
    ctx.stroke();
    ctx.restore();
  } else if (charId === 'hero_hulk') {
    // Expanding emerald smash shockwave rings on ground
    const smashT = (nowMs * 0.0014) % 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, baseScale * (16 + smashT * 34), baseScale * (6 + smashT * 12), 0, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(0x4ade80, (1 - smashT) * 0.8);
    ctx.lineWidth = 3.5;
    ctx.stroke();
  } else if (charId === 'hero_spidey') {
    // Diagonal silk web anchor strands
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.12);
    ctx.lineTo(cx - baseScale * 6, cy - baseScale * 26);
    ctx.moveTo(width, height * 0.12);
    ctx.lineTo(cx + baseScale * 6, cy - baseScale * 26);
    ctx.stroke();
  } else if (charId === 'hero_wolverine' || charId === 'hero_panther') {
    // Triple diagonal slash ribbons
    const slashCol = charId === 'hero_panther' ? 0xc084fc : 0xfef08a;
    ctx.strokeStyle = hexToRgba(slashCol, 0.58);
    ctx.lineWidth = 3;
    for (let s = -1; s <= 1; s++) {
      ctx.beginPath();
      ctx.moveTo(cx - baseScale * 26, cy - baseScale * (18 + s * 6));
      ctx.lineTo(cx + baseScale * 26, cy - baseScale * (28 + s * 6));
      ctx.stroke();
    }
  }

  // Ground energy platform ring under celebrating token
  ctx.beginPath();
  ctx.ellipse(cx, cy, baseScale * 19 * ringPulse, baseScale * 7.5 * ringPulse, 0, 0, Math.PI * 2);
  ctx.fillStyle = hexToRgba(colorHex, 0.24);
  ctx.fill();
  ctx.strokeStyle = hexToRgba(accentHex, 0.9);
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // 3. Render exact token at large Retina Hero scale
  const gfx = createCanvas2DGraphicsAdapter(ctx);
  const loopCycle = (nowMs % 1500) / 1500;
  const celebWave = Math.abs(Math.sin(nowMs * 0.0045)) * 4;
  const heroStep = (nowMs % 900) / 900;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(baseScale, baseScale);

  if (charId) {
    drawCharacterToken({
      gfx,
      charId,
      gender,
      colorHex,
      nowMs,
      seatIdx: 0,
      pawnIdx: 0,
      facing: 1,
      dirX: Math.sin(nowMs * 0.0018) * 0.38,
      dirY: 0.92,
      isMovable: true,
      isMoving: false,
      stepFraction: heroStep,
      travelPhase: nowMs * 0.008,
      bounce: celebWave,
      flightLift: 5,
      celebrateProgress: Math.max(0.02, Math.min(0.98, loopCycle)),
      celebrateKind,
    });
  } else {
    drawClassicPawnVector(gfx, colorHex, nowMs, celebWave, Math.max(0.02, Math.min(0.98, loopCycle)));
  }

  ctx.restore();
  ctx.restore();
}

export function getTokenDisplayBadge(charId: CharacterArchetypeId | null): { emoji: string; title: string } {
  if (!charId) return { emoji: '♟️', title: 'Classic Champion' };
  const meta = getCharacterMeta(charId);
  return { emoji: meta.emoji, title: meta.label };
}
