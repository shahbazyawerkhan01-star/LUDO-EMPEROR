import type { CharacterCelebrationKind, MarvelHeroArchetypeId } from './characterTokens';
import { MARVEL_HERO_TOKENS } from './marvelTokens';

export interface MarvelPortraitRenderOpts {
  charId: MarvelHeroArchetypeId;
  colorHex: number;
  nowMs: number;
  celebrateKind?: CharacterCelebrationKind;
  intensity?: number;
  reducedMotion?: boolean;
}

function hexToRgba(hex: number, alpha = 1): string {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  const b = hex & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function fillPoly(
  ctx: CanvasRenderingContext2D,
  pts: number[],
  fillStyle: string,
  strokeStyle = '#090d16',
  lineWidth = 2.6,
): void {
  if (pts.length < 4) return;
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) {
    ctx.lineTo(pts[i], pts[i + 1]);
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  if (lineWidth > 0) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function fillCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fillStyle: string,
  strokeStyle = '#090d16',
  lineWidth = 2.4,
): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
  ctx.fillStyle = fillStyle;
  ctx.fill();
  if (lineWidth > 0) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function fillEllipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fillStyle: string,
  strokeStyle = '#090d16',
  lineWidth = 2.4,
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
  ctx.fillStyle = fillStyle;
  ctx.fill();
  if (lineWidth > 0) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawInkStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
  fillStyle: string,
  strokeStyle = '#090d16',
  lineWidth = 2,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = -Math.PI / 2 + (i * Math.PI) / points;
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  if (lineWidth > 0) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function drawHeroEnergyBackdrop(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  S: number,
  heroId: MarvelHeroArchetypeId,
  colorHex: number,
  accentHex: number,
  tSec: number,
  reducedMotion: boolean,
): void {
  const spin = reducedMotion ? 0.35 : tSec * 1.1;
  const pulse = reducedMotion ? 1 : 1 + Math.sin(tSec * 4.2) * 0.05;

  // Radial comic spotlight aura
  const rad = ctx.createRadialGradient(cx, cy, S * 8, cx, cy, S * 150);
  rad.addColorStop(0, hexToRgba(accentHex, 0.52));
  rad.addColorStop(0.45, hexToRgba(colorHex, 0.28));
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, cx * 2 + S * 200, cy * 2 + S * 200);

  // Comic speed rays behind portrait
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(spin * 0.25);
  for (let i = 0; i < 16; i++) {
    ctx.rotate(Math.PI / 8);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-S * 7, -S * 145);
    ctx.lineTo(S * 7, -S * 145);
    ctx.closePath();
    ctx.fillStyle = hexToRgba(i % 2 === 0 ? accentHex : colorHex, i % 2 === 0 ? 0.14 : 0.08);
    ctx.fill();
  }
  ctx.restore();

  // Signature hero comic halo behind bust
  if (heroId === 'hero_thor') {
    for (let b = 0; b < 4; b++) {
      const side = b % 2 === 0 ? -1 : 1;
      const offsetX = side * S * (36 + b * 14);
      ctx.beginPath();
      ctx.moveTo(cx + offsetX * 0.6, cy - S * 110);
      ctx.lineTo(cx + offsetX * 1.15, cy - S * 62);
      ctx.lineTo(cx + offsetX * 0.8, cy - S * 34);
      ctx.lineTo(cx + offsetX * 1.3, cy + S * 8);
      ctx.strokeStyle = b % 2 === 0 ? 'rgba(125, 249, 255, 0.88)' : 'rgba(224, 242, 254, 0.72)';
      ctx.lineWidth = S * 2.8;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  } else if (heroId === 'hero_strange' || heroId === 'hero_scarlet') {
    const runeCol = heroId === 'hero_strange' ? '#fbbf24' : '#f43f5e';
    ctx.save();
    ctx.translate(cx, cy - S * 4);
    ctx.rotate(-spin * 0.75);
    const r = S * 86 * pulse;
    ctx.strokeStyle = runeCol;
    ctx.lineWidth = S * 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.rect(-r * 0.68, -r * 0.68, r * 1.36, r * 1.36);
    ctx.stroke();
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.rect(-r * 0.68, -r * 0.68, r * 1.36, r * 1.36);
    ctx.stroke();
    ctx.restore();
  } else if (heroId === 'hero_iron') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = S * 2;
    ctx.beginPath();
    ctx.arc(0, 0, S * 82 * pulse, -0.4, 1.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, S * 94 * pulse, 2.2, 4.9);
    ctx.stroke();
    ctx.restore();
  } else if (heroId === 'hero_hulk') {
    const smashT = reducedMotion ? 0.45 : (tSec * 0.9) % 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy + S * 74, S * (54 + smashT * 62), S * (18 + smashT * 18), 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(74, 222, 128, ${(1 - smashT) * 0.85})`;
    ctx.lineWidth = S * 3.5;
    ctx.stroke();
  } else if (heroId === 'hero_spidey') {
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.35)';
    ctx.lineWidth = S * 1.6;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * S * 125, cy + Math.sin(a) * S * 125);
      ctx.stroke();
    }
    for (const r of [S * 44, S * 74, S * 104]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (heroId === 'hero_panther' || heroId === 'hero_wolverine') {
    const slashCol = heroId === 'hero_panther' ? 'rgba(192, 132, 252, 0.72)' : 'rgba(250, 204, 21, 0.72)';
    ctx.strokeStyle = slashCol;
    ctx.lineWidth = S * 3.4;
    ctx.lineCap = 'round';
    for (let s = -1; s <= 1; s++) {
      ctx.beginPath();
      ctx.moveTo(cx - S * 95, cy + S * (22 + s * 16));
      ctx.lineTo(cx + S * 95, cy - S * (42 - s * 16));
      ctx.stroke();
    }
  }

  // Ground energy pedestal ellipse
  fillEllipse(
    ctx,
    cx,
    cy + S * 84,
    S * 68 * pulse,
    S * 18 * pulse,
    hexToRgba(colorHex, 0.34),
    hexToRgba(accentHex, 0.92),
    S * 2.6,
  );
}

/**
 * Full-screen movie-accurate cel-shaded cartoon/comic portraits for all 10 Marvel Heroes.
 * Rendered crisply on Retina Canvas2D for both Center Home ("Gul") and Match Victory celebrations across seats 0..4.
 */
export function drawMarvelHeroPortrait(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: MarvelPortraitRenderOpts,
): void {
  const { charId, colorHex, nowMs, intensity = 1, reducedMotion = false } = opts;
  ctx.clearRect(0, 0, width, height);

  const heroMeta = MARVEL_HERO_TOKENS.find((m) => m.id === charId);
  const accentHex = heroMeta?.accentHex ?? colorHex;

  const tSec = nowMs * 0.001;
  const minDim = Math.max(240, Math.min(width, height));
  const S = minDim / 320;
  const cx = width * 0.5;
  const breath = reducedMotion ? 0 : Math.sin(tSec * 3.1) * S * 2.6;
  const cy = height * 0.52 + breath;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, intensity));

  drawHeroEnergyBackdrop(ctx, cx, cy, S, charId, colorHex, accentHex, tSec, reducedMotion);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(S, S);

  const ink = '#090d16';
  const pulseGlow = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(tSec * 6.5);

  switch (charId) {
    case 'hero_iron': {
      // Mk-85 Crimson & Gold Armor Shoulders + Torso
      fillPoly(ctx, [-64, 72, -52, 18, -24, 6, 24, 6, 52, 18, 64, 72], '#991b1b', ink, 3.2);
      // Gold titanium shoulder pauldrons & cel highlights
      fillPoly(ctx, [-62, 34, -46, 8, -24, 10, -28, 36], '#facc15', ink, 2.6);
      fillPoly(ctx, [62, 34, 46, 8, 24, 10, 28, 36], '#facc15', ink, 2.6);
      // Torso armor plates + dark cel shadow band
      fillPoly(ctx, [-26, 20, 26, 20, 34, 68, -34, 68], '#b91c1c', ink, 2.6);
      fillPoly(ctx, [4, 22, 26, 22, 32, 66, 8, 66], '#7f1d1d', ink, 0);
      // Gold collarbone armor trim
      fillPoly(ctx, [-24, 14, 0, 24, 24, 14, 16, 28, 0, 34, -16, 28], '#eab308', ink, 2.2);

      // Glowing Cyan Mk-85 Nanotech Arc Reactor
      fillPoly(ctx, [-13, 33, 13, 33, 8, 52, 0, 58, -8, 52], '#0ea5e9', ink, 2.4);
      fillPoly(ctx, [-8, 36, 8, 36, 5, 48, 0, 52, -5, 48], '#e0f2fe', '#38bdf8', 1.5);

      // Mk-85 Helmet
      fillEllipse(ctx, 0, -26, 28, 34, '#b91c1c', ink, 3.2);
      // Sculpted Gold Faceplate
      fillPoly(ctx, [-20, -44, -6, -34, 6, -34, 20, -44, 22, -16, 12, 4, -12, 4, -22, -16], '#facc15', ink, 2.6);
      // Cel-shaded jaw gold shadow
      fillPoly(ctx, [6, -34, 20, -44, 22, -16, 12, 4, 2, 4], '#ca8a04', ink, 0);
      // Glowing cyan angled eyes
      fillPoly(ctx, [-16, -24, -4, -20, -5, -15, -16, -18], '#e0f2fe', ink, 1.8);
      fillPoly(ctx, [16, -24, 4, -20, 5, -15, 16, -18], '#e0f2fe', ink, 1.8);
      // Forehead crest line
      fillPoly(ctx, [-8, -56, 8, -56, 5, -42, -5, -42], '#fef08a', ink, 1.8);

      // Twin Repulsor Palms blasting forward
      for (const side of [-1, 1]) {
        const hx = side * 58;
        const hy = 22;
        fillEllipse(ctx, hx, hy, 18 * pulseGlow, 18 * pulseGlow, 'rgba(56, 189, 248, 0.35)', '#38bdf8', 2.2);
        fillCircle(ctx, hx, hy, 12, '#991b1b', ink, 2.6);
        fillCircle(ctx, hx, hy, 6.2, '#e0f2fe', '#38bdf8', 2);
      }
      break;
    }

    case 'hero_cap': {
      // Endgame Navy Scale-Mail Chest & Shoulders
      fillPoly(ctx, [-62, 74, -50, 16, 0, 6, 50, 16, 62, 74], '#1e3a8a', ink, 3.2);
      // Crimson & silver tactical abdomen stripes
      for (const sx of [-18, 0, 18]) {
        fillPoly(ctx, [sx - 6, 46, sx + 6, 46, sx + 6, 72, sx - 6, 72], sx === 0 ? '#dc2626' : '#e2e8f0', ink, 1.8);
      }
      // Leather shoulder harness straps
      fillPoly(ctx, [-38, 12, -26, 10, -20, 48, -32, 48], '#78350f', ink, 2);
      fillPoly(ctx, [38, 12, 26, 10, 20, 48, 32, 48], '#78350f', ink, 2);
      // Silver Avengers Chest Star
      drawInkStar(ctx, 0, 30, 13, 5.5, 5, '#e2e8f0', ink, 2.2);

      // Head + Cowl Helmet + Jawline
      fillEllipse(ctx, 0, -26, 26, 32, '#1d4ed8', ink, 3);
      fillPoly(ctx, [-18, -16, 18, -16, 14, 4, 0, 10, -14, 4], '#fed7aa', ink, 2.4);
      // Brow bridge + mask cheek cutouts + chin strap
      fillPoly(ctx, [-20, -18, 20, -18, 18, -28, -18, -28], '#1e3a8a', ink, 2.2);
      fillPoly(ctx, [-5, -18, 5, -18, 4, -8, -4, -8], '#1e3a8a', ink, 1.5);
      // Expressive eyes
      fillCircle(ctx, -9, -22, 3.5, '#ffffff', ink, 1.4);
      fillCircle(ctx, 9, -22, 3.5, '#ffffff', ink, 1.4);
      fillCircle(ctx, -9, -22, 1.5, '#1e3a8a', ink, 0);
      fillCircle(ctx, 9, -22, 1.5, '#1e3a8a', ink, 0);
      // Determined grin & brown beard/stubble hint
      ctx.beginPath();
      ctx.moveTo(-8, -4);
      ctx.lineTo(8, -4);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      // Silver 'A' + helmet wings
      fillPoly(ctx, [-6, -40, 0, -54, 6, -40, 3, -40, 0, -46, -3, -40], '#f8fafc', ink, 1.6);
      fillPoly(ctx, [-26, -30, -34, -42, -23, -38], '#e2e8f0', ink, 1.6);
      fillPoly(ctx, [26, -30, 34, -42, 23, -38], '#e2e8f0', ink, 1.6);

      // Iconic Vibranium Concentric Star Shield raised on left
      const shX = -46;
      const shY = 30;
      fillCircle(ctx, shX, shY, 38, '#dc2626', ink, 3);
      fillCircle(ctx, shX, shY, 29, '#f8fafc', ink, 2);
      fillCircle(ctx, shX, shY, 20, '#dc2626', ink, 2);
      fillCircle(ctx, shX, shY, 12.5, '#1d4ed8', ink, 2);
      drawInkStar(ctx, shX, shY, 11, 4.5, 5, '#f8fafc', ink, 1.6);
      break;
    }

    case 'hero_thor': {
      // Sweeping Crimson Cape
      fillPoly(ctx, [-68, 76, -54, 8, 54, 8, 68, 76], '#991b1b', ink, 3);
      // Asgardian Dark Steel Armor
      fillPoly(ctx, [-52, 74, -44, 14, 0, 6, 44, 14, 52, 74], '#1e293b', ink, 3);
      // 6 Storm-charged Glowing Discs on Armor
      for (const [dx, dy] of [[-18, 24], [18, 24], [-15, 42], [15, 42], [-12, 60], [12, 60]]) {
        fillCircle(ctx, dx, dy, 6.5, '#94a3b8', ink, 2);
        fillCircle(ctx, dx, dy, 3.6, '#e0f2fe', '#38bdf8', 1.4);
      }
      // Golden flowing locks & beard
      fillPoly(ctx, [-34, -22, -26, -58, 0, -64, 26, -58, 34, -22, 30, 6, -30, 6], '#d97706', ink, 2.8);
      fillEllipse(ctx, 0, -24, 24, 30, '#fed7aa', ink, 2.6);
      // Blonde hair bangs
      fillPoly(ctx, [-24, -36, -12, -56, 8, -58, 24, -38, 12, -44, -8, -44], '#fbbf24', ink, 2.2);
      // Warrior beard
      fillPoly(ctx, [-20, -14, -12, 8, 0, 12, 12, 8, 20, -14, 10, -8, -10, -8], '#b45309', ink, 2);
      // Storm-charged cyan eyes
      fillCircle(ctx, -9, -25, 4, '#67e8f9', ink, 1.6);
      fillCircle(ctx, 9, -25, 4, '#67e8f9', ink, 1.6);
      fillCircle(ctx, -9, -25, 1.8, '#ffffff', ink, 0);
      fillCircle(ctx, 9, -25, 1.8, '#ffffff', ink, 0);

      // Mjolnir Hammer raised aloft on right
      fillPoly(ctx, [46, 32, 54, 32, 54, -12, 46, -12], '#78350f', ink, 2.4);
      fillPoly(ctx, [26, -42, 74, -42, 78, -28, 74, -12, 26, -12, 22, -28], '#cbd5e1', ink, 3);
      fillPoly(ctx, [30, -38, 70, -38, 70, -26, 30, -26], '#e2e8f0', ink, 0);
      // Storm lightning around Mjolnir
      ctx.beginPath();
      ctx.moveTo(22, -30);
      ctx.lineTo(12, -16);
      ctx.lineTo(24, -12);
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 2.8;
      ctx.stroke();
      break;
    }

    case 'hero_hulk': {
      // Colossal Gamma Hulk Traps & Chest
      fillPoly(ctx, [-74, 74, -64, 8, -32, -12, 32, -12, 64, 8, 74, 74], '#16a34a', ink, 3.4);
      // Cel-shaded emerald muscle definition
      fillPoly(ctx, [-42, 24, -4, 24, -8, 48, -38, 44], '#22c55e', ink, 2.2);
      fillPoly(ctx, [42, 24, 4, 24, 8, 48, 38, 44], '#22c55e', ink, 2.2);
      // Shredded purple Hulk pants band
      fillPoly(ctx, [-50, 62, -20, 68, 0, 62, 22, 69, 50, 62, 56, 78, -56, 78], '#7e22ce', ink, 2.8);

      // Wild dark green hair & Heavy brow jaw
      fillPoly(ctx, [-26, -48, -16, -64, -4, -56, 8, -66, 20, -56, 28, -46, 22, -34, -22, -34], '#052e16', ink, 2.8);
      fillEllipse(ctx, 0, -24, 28, 32, '#22c55e', ink, 3.2);
      // Heavy brow ridge shadow
      fillPoly(ctx, [-20, -34, 0, -28, 20, -34, 16, -25, -16, -25], '#14532d', ink, 2);
      // Glowing Gamma Eyes
      fillCircle(ctx, -10, -26, 4.2, '#bbf7d0', ink, 1.6);
      fillCircle(ctx, 10, -26, 4.2, '#bbf7d0', ink, 1.6);
      fillCircle(ctx, -10, -26, 1.8, '#22c55e', ink, 0);
      fillCircle(ctx, 10, -26, 1.8, '#22c55e', ink, 0);
      // Roaring Hulk mouth & clenched teeth
      fillPoly(ctx, [-16, -8, 16, -8, 14, 4, -14, 4], '#052e16', ink, 2.2);
      fillPoly(ctx, [-13, -6, 13, -6, 12, -1, -12, -1], '#f8fafc', ink, 1.2);
      fillPoly(ctx, [-11, 0, 11, 0, 10, 3, -10, 3], '#e2e8f0', ink, 1.2);

      // Twin colossal smashing fists
      fillEllipse(ctx, -58, 36, 20, 18, '#16a34a', ink, 3.2);
      fillEllipse(ctx, 58, 36, 20, 18, '#16a34a', ink, 3.2);
      break;
    }

    case 'hero_spidey': {
      // Scarlet & Royal Blue Iron-Spider Suit
      fillPoly(ctx, [-58, 74, -48, 16, 0, 6, 48, 16, 58, 74], '#1d4ed8', ink, 3.2);
      fillPoly(ctx, [-26, 10, 26, 10, 18, 68, -18, 68], '#dc2626', ink, 2.6);
      // Golden Iron-Spider Chest Emblem
      fillPoly(ctx, [0, 22, -12, 34, 0, 48, 12, 34], '#facc15', ink, 2);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.4;
      for (const dy of [-10, 0, 10]) {
        ctx.beginPath();
        ctx.moveTo(-8, 34 + dy * 0.4);
        ctx.lineTo(-22, 26 + dy);
        ctx.moveTo(8, 34 + dy * 0.4);
        ctx.lineTo(22, 26 + dy);
        ctx.stroke();
      }

      // Masked Crimson Head with Comic Web Grid
      fillEllipse(ctx, 0, -26, 25, 31, '#dc2626', ink, 3.2);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.lineWidth = 1.4;
      for (const dx of [-14, 0, 14]) {
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.lineTo(dx * 1.4, -54);
        ctx.moveTo(0, -22);
        ctx.lineTo(dx * 1.3, 2);
        ctx.stroke();
      }
      // Iconic black-outlined white expressive Spidey eyes
      fillPoly(ctx, [-20, -34, -4, -24, -7, -14, -20, -20], '#090d16', ink, 2);
      fillPoly(ctx, [-17, -30, -7, -23, -9, -17, -17, -21], '#ffffff', ink, 0);
      fillPoly(ctx, [20, -34, 4, -24, 7, -14, 20, -20], '#090d16', ink, 2);
      fillPoly(ctx, [17, -30, 7, -23, 9, -17, 17, -21], '#ffffff', ink, 0);

      // Web-shooter "thwip" hands firing white silk strands
      for (const side of [-1, 1]) {
        fillCircle(ctx, side * 48, 30, 11, '#dc2626', ink, 2.6);
        ctx.beginPath();
        ctx.moveTo(side * 48, 30);
        ctx.lineTo(side * 105, -24);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }
      break;
    }

    case 'hero_panther': {
      // Matte Black Vibranium Stealth Suit
      fillPoly(ctx, [-60, 74, -48, 16, 0, 6, 48, 16, 58, 74], '#0f172a', ink, 3.2);
      // Glowing Violet Vibranium Energy Veins + Silver Claw Necklace
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-30, 22);
      ctx.lineTo(0, 42);
      ctx.lineTo(30, 22);
      ctx.moveTo(-22, 48);
      ctx.lineTo(0, 62);
      ctx.lineTo(22, 48);
      ctx.stroke();
      for (let i = -2; i <= 2; i++) {
        const cxTooth = i * 9;
        fillPoly(ctx, [cxTooth - 2.5, 12, cxTooth + 2.5, 12, cxTooth, 24], '#e2e8f0', ink, 1.5);
      }

      // Panther Ears + Geometric Vibranium Mask
      fillPoly(ctx, [-24, -42, -26, -64, -10, -48], '#0f172a', ink, 2.8);
      fillPoly(ctx, [24, -42, 26, -64, 10, -48], '#0f172a', ink, 2.8);
      fillEllipse(ctx, 0, -26, 25, 31, '#111827', ink, 3.2);
      // Silver cat brow/nose accents
      fillPoly(ctx, [-18, -36, 0, -28, 18, -36, 12, -28, 0, -20, -12, -28], '#475569', ink, 1.8);
      // Glowing White/Purple Panther Eye Slits
      fillPoly(ctx, [-17, -28, -5, -24, -7, -19, -16, -22], '#e9d5ff', ink, 1.6);
      fillPoly(ctx, [17, -28, 5, -24, 7, -19, 16, -22], '#e9d5ff', ink, 1.6);

      // Crossed Vibranium Claws
      for (const side of [-1, 1]) {
        fillCircle(ctx, side * 34, 46, 11, '#0f172a', '#c084fc', 2.4);
        for (let c = -1; c <= 1; c++) {
          ctx.beginPath();
          ctx.moveTo(side * 30, 44 + c * 5);
          ctx.lineTo(side * -14, 18 + c * 5);
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 2.8;
          ctx.stroke();
        }
      }
      break;
    }

    case 'hero_widow': {
      // Tactical Charcoal Spy Suit & Red Hourglass Belt
      fillPoly(ctx, [-54, 74, -44, 16, 0, 8, 44, 16, 54, 74], '#1e293b', ink, 3.2);
      fillPoly(ctx, [-22, 60, 22, 60, 22, 70, -22, 70], '#475569', ink, 2);
      // Crimson Hourglass Widow Emblem
      fillPoly(ctx, [-8, 57, 8, 57, 0, 65, 8, 73, -8, 73, 0, 65], '#ef4444', ink, 1.6);

      // Flowing Auburn Hair + Portrait Face
      fillEllipse(ctx, 0, -26, 30, 34, '#b91c1c', ink, 2.8);
      fillEllipse(ctx, 0, -22, 21, 27, '#fed7aa', ink, 2.6);
      // Side swept copper-auburn bangs
      fillPoly(ctx, [-24, -36, -6, -54, 22, -46, 24, -22, 10, -38, -14, -34], '#dc2626', ink, 2.2);
      // Eyes & determined smile
      fillCircle(ctx, -8, -22, 3.5, '#0f172a', ink, 0);
      fillCircle(ctx, 8, -22, 3.5, '#0f172a', ink, 0);
      fillCircle(ctx, -9, -23, 1.2, '#ffffff', ink, 0);
      fillCircle(ctx, 7, -23, 1.2, '#ffffff', ink, 0);
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(6, -8);
      ctx.strokeStyle = '#be123c';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Dual Cyan Electro-Stinger Batons
      for (const side of [-1, 1]) {
        fillCircle(ctx, side * 42, 36, 10, '#334155', '#38bdf8', 2.4);
        ctx.beginPath();
        ctx.moveTo(side * 42, 36);
        ctx.lineTo(side * 66, -16);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4.2;
        ctx.stroke();
        fillCircle(ctx, side * 66, -16, 6 * pulseGlow, '#e0f2fe', '#38bdf8', 2);
      }
      break;
    }

    case 'hero_strange': {
      // High-Collared Crimson Cloak of Levitation
      fillPoly(ctx, [-68, 76, -52, 8, -34, -24, -18, 8, 18, 8, 34, -24, 52, 8, 68, 76], '#b91c1c', ink, 3.2);
      // Navy Sanctum Tunic & Gold Sash
      fillPoly(ctx, [-30, 14, 30, 14, 36, 74, -36, 74], '#1e3a8a', ink, 2.8);
      fillPoly(ctx, [-30, 14, -10, 48, 0, 48, 30, 14, 22, 14, 0, 38, -22, 14], '#fbbf24', ink, 2);
      // Eye of Agamotto Amulet glowing emerald
      fillEllipse(ctx, 0, 32, 9, 6.5, '#facc15', ink, 2);
      fillCircle(ctx, 0, 32, 3.5, '#4ade80', '#166534', 1.2);

      // Dark Hair with Silver Temples + Face + Precision Goatee
      fillEllipse(ctx, 0, -26, 24, 30, '#0f172a', ink, 2.6);
      fillEllipse(ctx, -21, -28, 5, 10, '#cbd5e1', ink, 1.4);
      fillEllipse(ctx, 21, -28, 5, 10, '#cbd5e1', ink, 1.4);
      fillEllipse(ctx, 0, -22, 20, 26, '#fed7aa', ink, 2.6);
      fillPoly(ctx, [-12, -8, 12, -8, 7, 5, 0, 8, -7, 5], '#0f172a', ink, 1.8);
      fillCircle(ctx, -8, -24, 3.2, '#0f172a', ink, 0);
      fillCircle(ctx, 8, -24, 3.2, '#0f172a', ink, 0);

      // Dual Spinning Eldritch Spell Mandalas at hands
      for (const side of [-1, 1]) {
        const mx = side * 52;
        const my = 26;
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate((reducedMotion ? 0.3 : tSec * 2.4) * side);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.rect(-13, -13, 26, 26);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'hero_scarlet': {
      // Flowing Crimson Coat & Corset Armor
      fillPoly(ctx, [-62, 74, -48, 16, 0, 8, 48, 16, 62, 74], '#991b1b', ink, 3.2);
      fillPoly(ctx, [-26, 16, 26, 16, 20, 72, -20, 72], '#dc2626', ink, 2.6);
      // Auburn flowing waves
      fillEllipse(ctx, 0, -24, 32, 36, '#7c2d12', ink, 2.8);
      fillEllipse(ctx, 0, -20, 20, 26, '#fed7aa', ink, 2.6);
      // Iconic Scarlet Witch Tiara Crown
      fillPoly(ctx, [-22, -32, -16, -54, -6, -42, 0, -58, 6, -42, 16, -54, 22, -32, 10, -36, 0, -32, -10, -36], '#dc2626', ink, 2.6);
      // Glowing Chaos Crimson Eyes
      fillCircle(ctx, -8, -22, 3.8, '#f43f5e', ink, 1.4);
      fillCircle(ctx, 8, -22, 3.8, '#f43f5e', ink, 1.4);
      fillCircle(ctx, -8, -22, 1.5, '#ffe4e6', ink, 0);
      fillCircle(ctx, 8, -22, 1.5, '#ffe4e6', ink, 0);
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(6, -8);
      ctx.strokeStyle = '#9f1239';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Twin Chaos Magic Crimson Energy Orbs
      for (const side of [-1, 1]) {
        const ox = side * 52;
        const oy = 24;
        fillCircle(ctx, ox, oy, 18 * pulseGlow, 'rgba(244, 63, 94, 0.36)', '#fb7185', 2.2);
        fillCircle(ctx, ox, oy, 10, '#f43f5e', '#fecdd3', 2);
        fillCircle(ctx, ox, oy, 4.5, '#ffe4e6', '#ffffff', 0);
      }
      break;
    }

    case 'hero_wolverine': {
      // Classic Yellow & Midnight-Blue X-Suit
      fillPoly(ctx, [-62, 74, -50, 16, 0, 6, 50, 16, 62, 74], '#facc15', ink, 3.2);
      // Navy torso tiger stripes + red X belt buckle
      fillPoly(ctx, [-36, 28, -16, 36, -34, 44], '#1e3a8a', ink, 1.8);
      fillPoly(ctx, [36, 28, 16, 36, 34, 44], '#1e3a8a', ink, 1.8);
      fillPoly(ctx, [-50, 16, -28, 10, -24, 34, -48, 34], '#1e3a8a', ink, 2.4);
      fillPoly(ctx, [50, 16, 28, 10, 24, 34, 48, 34], '#1e3a8a', ink, 2.4);
      fillCircle(ctx, 0, 64, 10, '#dc2626', ink, 2.2);

      // Iconic Yellow Mask with Flared Black Wing Ears
      fillEllipse(ctx, 0, -26, 25, 30, '#facc15', ink, 3.2);
      fillPoly(ctx, [-24, -34, -42, -62, -16, -46, -6, -24, -22, -14], '#0f172a', ink, 2.6);
      fillPoly(ctx, [24, -34, 42, -62, 16, -46, 6, -24, 22, -14], '#0f172a', ink, 2.6);
      // Exposed snarling lower jaw
      fillPoly(ctx, [-16, -16, 16, -16, 13, 4, 0, 8, -13, 4], '#fed7aa', ink, 2.2);
      fillPoly(ctx, [-10, -6, 10, -6, 9, 0, -9, 0], '#ffffff', ink, 1.6);
      // Pure white comic eyes inside mask wings
      fillPoly(ctx, [-19, -29, -7, -23, -9, -18, -19, -22], '#ffffff', ink, 1.6);
      fillPoly(ctx, [19, -29, 7, -23, 9, -18, 19, -22], '#ffffff', ink, 1.6);

      // Six gleaming Adamantium Claws crossed across chest
      for (const side of [-1, 1]) {
        const fx = side * 38;
        const fy = 44;
        fillCircle(ctx, fx, fy, 11, '#facc15', ink, 2.6);
        for (let c = -1; c <= 1; c++) {
          fillPoly(
            ctx,
            [
              fx - side * 4,
              fy + c * 6 - 2,
              fx - side * 52,
              fy - 34 + c * 7,
              fx - side * 4,
              fy + c * 6 + 2,
            ],
            '#f8fafc',
            ink,
            1.8,
          );
        }
      }
      break;
    }
  }

  ctx.restore();
  ctx.restore();
}
