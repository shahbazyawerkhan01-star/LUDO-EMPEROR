export interface TileOccupant {
  pIdx: number;
  iIdx: number;
  isMovable: boolean;
  isSettled: boolean;
}

export interface TileSlotAssignment {
  offsetX: number;
  offsetY: number;
  scale: number;
  visible: boolean;
  badgeCount: number;
  slotRank: number;
  tileOccupancy: number;
}

export interface TapCandidate {
  pIdx: number;
  iIdx: number;
  x: number;
  y: number;
  scale: number;
  isMovable: boolean;
  visible: boolean;
}

// Normalized tile offsets (multiplied by spaceSize) arranged in screen-aligned
// horizontal/staggered lanes so no back token shares the exact X column of a front token.
const STAGGERED_SLOTS: Record<number, ReadonlyArray<{ x: number; y: number }>> = {
  1: [{ x: 0, y: 0 }],
  2: [
    { x: 0.22, y: 0.06 },
    { x: -0.22, y: -0.06 },
  ],
  3: [
    { x: 0, y: 0.2 },
    { x: -0.27, y: -0.15 },
    { x: 0.27, y: -0.15 },
  ],
  4: [
    { x: 0.18, y: 0.22 },
    { x: -0.24, y: 0.17 },
    { x: 0.28, y: -0.17 },
    { x: -0.15, y: -0.23 },
  ],
  5: [
    { x: 0, y: 0.27 },
    { x: 0.31, y: 0.07 },
    { x: -0.31, y: 0.07 },
    { x: 0.17, y: -0.24 },
    { x: -0.17, y: -0.24 },
  ],
};

export function getClusterScaleForCount(visibleCount: number): number {
  if (visibleCount <= 1) return 1.0;
  if (visibleCount === 2) return 0.88;
  if (visibleCount === 3) return 0.8;
  if (visibleCount === 4) return 0.76;
  if (visibleCount === 5) return 0.71;
  return 0.66;
}

export function occupantKey(pIdx: number, iIdx: number): string {
  return `${pIdx}-${iIdx}`;
}

/**
 * Computes screen-aligned staggered coordinates, dynamic scale, active-seat front priority,
 * and overcrowded same-seat Pair/Stack badge collapsing for all tokens sharing one board square.
 */
export function buildTileStackLayout(
  occupants: readonly TileOccupant[],
  activeSeat: number,
  spaceSize: number,
): Map<string, TileSlotAssignment> {
  const result = new Map<string, TileSlotAssignment>();
  if (occupants.length === 0) return result;

  if (occupants.length === 1) {
    const only = occupants[0];
    result.set(occupantKey(only.pIdx, only.iIdx), {
      offsetX: 0,
      offsetY: 0,
      scale: 1.0,
      visible: true,
      badgeCount: 1,
      slotRank: 0,
      tileOccupancy: 1,
    });
    return result;
  }

  const distinctSeats = new Set(occupants.map((o) => o.pIdx)).size;
  const collapseMultiSeatStacks = distinctSeats >= 2 && occupants.length >= 4;

  // Group settled occupants by seat when multiple seats crowd the same square (>= 4 pawns)
  const settledBySeat = new Map<number, TileOccupant[]>();
  if (collapseMultiSeatStacks) {
    for (const occ of occupants) {
      if (!occ.isSettled) continue;
      const list = settledBySeat.get(occ.pIdx) || [];
      list.push(occ);
      settledBySeat.set(occ.pIdx, list);
    }
  }

  interface ClusterNode {
    rep: TileOccupant;
    hiddenMembers: TileOccupant[];
    badgeCount: number;
    hasMovable: boolean;
  }

  const clusters: ClusterNode[] = [];
  const handledSettledSeats = new Set<number>();

  for (const occ of occupants) {
    if (collapseMultiSeatStacks && occ.isSettled) {
      const seatGroup = settledBySeat.get(occ.pIdx);
      if (seatGroup && seatGroup.length >= 2) {
        if (handledSettledSeats.has(occ.pIdx)) continue;
        handledSettledSeats.add(occ.pIdx);
        // Prefer a movable token as representative, otherwise lowest pawn index
        const sortedGroup = [...seatGroup].sort((a, b) => {
          if (a.isMovable !== b.isMovable) return a.isMovable ? -1 : 1;
          return a.iIdx - b.iIdx;
        });
        const rep = sortedGroup[0];
        clusters.push({
          rep,
          hiddenMembers: sortedGroup.slice(1),
          badgeCount: sortedGroup.length,
          hasMovable: sortedGroup.some((m) => m.isMovable),
        });
        continue;
      }
    }

    clusters.push({
      rep: occ,
      hiddenMembers: [],
      badgeCount: 1,
      hasMovable: occ.isMovable,
    });
  }

  // Order clusters so active seat (and especially its movable tokens) steps into Slot 0 (frontmost),
  // while inactive seats keep calm, deterministic seat order (no per-turn jitter).
  clusters.sort((a, b) => {
    const aActive = a.rep.pIdx === activeSeat;
    const bActive = b.rep.pIdx === activeSeat;
    if (aActive !== bActive) return aActive ? -1 : 1;
    if (aActive && bActive && a.hasMovable !== b.hasMovable) {
      return a.hasMovable ? -1 : 1;
    }
    if (a.rep.pIdx !== b.rep.pIdx) return a.rep.pIdx - b.rep.pIdx;
    return a.rep.iIdx - b.rep.iIdx;
  });

  const visibleCount = clusters.length;
  const scale = getClusterScaleForCount(visibleCount);
  const preset = STAGGERED_SLOTS[visibleCount];

  clusters.forEach((cluster, slotRank) => {
    let offsetX = 0;
    let offsetY = 0;

    if (preset && preset[slotRank]) {
      offsetX = preset[slotRank].x * spaceSize;
      offsetY = preset[slotRank].y * spaceSize;
    } else if (visibleCount > 1) {
      // Generalized 6+ cluster staggered ellipse starting at front-bottom (+90 deg)
      const ang = (slotRank / visibleCount) * Math.PI * 2 + Math.PI / 2 + 0.22;
      offsetX = Math.cos(ang) * spaceSize * 0.33;
      offsetY = Math.sin(ang) * spaceSize * 0.27;
    }

    result.set(occupantKey(cluster.rep.pIdx, cluster.rep.iIdx), {
      offsetX,
      offsetY,
      scale,
      visible: true,
      badgeCount: cluster.badgeCount,
      slotRank,
      tileOccupancy: visibleCount,
    });

    for (const hidden of cluster.hiddenMembers) {
      result.set(occupantKey(hidden.pIdx, hidden.iIdx), {
        offsetX,
        offsetY,
        scale,
        visible: false,
        badgeCount: 1,
        slotRank,
        tileOccupancy: visibleCount,
      });
    }
  });

  return result;
}

/**
 * Resolves 3D perspective tap overlap: when a front token's tall body overlaps a
 * back token (e.g., on a Safe Star), prioritizes movable tokens within tap range
 * and selects the closest visual token center rather than letting front blockers swallow clicks.
 */
export function pickBestTappedPawn(
  tapX: number,
  tapY: number,
  candidates: readonly TapCandidate[],
  fallback: { pIdx: number; iIdx: number },
): { pIdx: number; iIdx: number } {
  const scoredMovable: Array<{ pIdx: number; iIdx: number; dist: number }> = [];

  for (const c of candidates) {
    if (!c.visible || !c.isMovable) continue;
    const centerX = c.x;
    const centerY = c.y - 14 * c.scale;
    const maxRadius = Math.max(20, 32 * c.scale);
    const dx = tapX - centerX;
    const dy = (tapY - centerY) * 0.85;
    const dist = Math.hypot(dx, dy);
    if (dist <= maxRadius) {
      scoredMovable.push({ pIdx: c.pIdx, iIdx: c.iIdx, dist });
    }
  }

  if (scoredMovable.length > 0) {
    scoredMovable.sort((a, b) => a.dist - b.dist);
    return { pIdx: scoredMovable[0].pIdx, iIdx: scoredMovable[0].iIdx };
  }

  return fallback;
}

export interface Arrow3DFace {
  points: number[];
  fill: number;
  strokeColor: number;
  depth: number;
  isFrontFacet: boolean;
}

function mixHex(a: number, b: number, t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * clamped);
  const g = Math.round(ag + (bg - ag) * clamped);
  const bl = Math.round(ab + (bb - ab) * clamped);
  return (r << 16) | (g << 8) | bl;
}

// Watertight 3D arrow prism (7-point perimeter extruded along Z + raised center bevel ridge)
const ARROW_PERIMETER: ReadonlyArray<readonly [number, number]> = [
  [-3.2, -15.0], // 0: shaft top-left
  [3.2, -15.0],  // 1: shaft top-right
  [3.2, -7.5],   // 2: shaft neck-right
  [8.8, -7.5],   // 3: wing tip-right
  [0.0, 2.8],    // 4: bottom pointer tip
  [-8.8, -7.5],  // 5: wing tip-left
  [-3.2, -7.5],  // 6: shaft neck-left
];

const ARROW_Z_FRONT = 1.5;
const ARROW_Z_BACK = -3.4;

const ARROW_VERTICES_3D: ReadonlyArray<readonly [number, number, number]> = [
  // 0..6: Front perimeter
  ...ARROW_PERIMETER.map(([x, y]) => [x, y, ARROW_Z_FRONT] as const),
  // 7..13: Back perimeter
  ...ARROW_PERIMETER.map(([x, y]) => [x, y, ARROW_Z_BACK] as const),
  // 14: Raised spine top
  [0.0, -14.1, 4.4],
  // 15: Raised spine mid-junction
  [0.0, -6.7, 5.0],
];

// Outward-wound faces in (x right, y down, z toward camera) space
const ARROW_FACES: ReadonlyArray<{ indices: readonly number[]; isFrontFacet: boolean }> = [
  // 9 front bevel facets
  { indices: [0, 1, 14], isFrontFacet: true },
  { indices: [1, 2, 15], isFrontFacet: true },
  { indices: [1, 15, 14], isFrontFacet: true },
  { indices: [6, 0, 14], isFrontFacet: true },
  { indices: [6, 14, 15], isFrontFacet: true },
  { indices: [2, 3, 15], isFrontFacet: true },
  { indices: [3, 4, 15], isFrontFacet: true },
  { indices: [5, 6, 15], isFrontFacet: true },
  { indices: [4, 5, 15], isFrontFacet: true },
  // 7 extruded 3D side wall quads (B_i, B_next, F_next, F_i)
  ...Array.from({ length: 7 }, (_, i) => {
    const next = (i + 1) % 7;
    return {
      indices: [7 + i, 7 + next, next, i] as const,
      isFrontFacet: false,
    };
  }),
];

/**
 * Projects a watertight, studio-lit 3D beveled pointer arrow pointing downward (+Y)
 * onto 2D screen coordinates, culled and depth-sorted back-to-front.
 */
export function project3DTurnArrowFaces(
  colorHex: number,
  yawRad: number,
  pitchRad = -0.22,
  scale = 1,
): Arrow3DFace[] {
  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  const cp = Math.cos(pitchRad);
  const sp = Math.sin(pitchRad);

  // Transform all vertices by yaw (around Y) then pitch (around X)
  const transformed = ARROW_VERTICES_3D.map(([vx, vy, vz]) => {
    // Yaw around Y axis
    const x1 = vx * cy + vz * sy;
    const z1 = -vx * sy + vz * cy;
    const y1 = vy;
    // Pitch around X axis (tilts top away, bottom tip slightly forward)
    const y2 = y1 * cp - z1 * sp;
    const z2 = y1 * sp + z1 * cp;
    return { x: x1, y: y2, z: z2 };
  });

  // Perspective camera distance
  const camDist = 78;
  const projected = transformed.map((v) => {
    const persp = camDist / (camDist - v.z);
    return {
      x: v.x * persp * scale,
      y: v.y * persp * scale,
    };
  });

  // Top-left-front studio key light direction (normalized)
  const lx = -0.45;
  const ly = -0.62;
  const lz = 0.64;

  const visibleFaces: Arrow3DFace[] = [];
  const strokeColor = mixHex(colorHex, 0x050811, 0.72);

  for (const face of ARROW_FACES) {
    const v0 = transformed[face.indices[0]];
    const v1 = transformed[face.indices[1]];
    const v2 = transformed[face.indices[2]];

    const ax = v1.x - v0.x;
    const ay = v1.y - v0.y;
    const az = v1.z - v0.z;
    const bx = v2.x - v0.x;
    const by = v2.y - v0.y;
    const bz = v2.z - v0.z;

    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    nx /= nLen;
    ny /= nLen;
    nz /= nLen;

    // Cull back-facing polygons
    if (nz <= -0.02) continue;

    const ndotl = nx * lx + ny * ly + nz * lz;
    let fill: number;
    if (face.isFrontFacet) {
      if (ndotl >= 0.12) {
        fill = mixHex(colorHex, 0xffffff, Math.min(0.56, 0.14 + ndotl * 0.52));
      } else {
        fill = mixHex(colorHex, 0x090d16, Math.min(0.38, (-ndotl + 0.08) * 0.42));
      }
    } else {
      // Extruded 3D side walls stay slightly darker for unmistakable 3D depth separation
      const sideShade = Math.max(0.28, Math.min(0.66, 0.56 - ndotl * 0.25));
      fill = mixHex(colorHex, 0x070b14, sideShade);
    }

    let depthSum = 0;
    const points: number[] = [];
    for (const idx of face.indices) {
      depthSum += transformed[idx].z;
      points.push(projected[idx].x, projected[idx].y);
    }

    visibleFaces.push({
      points,
      fill,
      strokeColor,
      depth: depthSum / face.indices.length,
      isFrontFacet: face.isFrontFacet,
    });
  }

  visibleFaces.sort((a, b) => a.depth - b.depth);
  return visibleFaces;
}

