export interface InteriorBounds2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface ClampedRect2D {
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface ClampedSpan1D {
  center: number;
  length: number;
  start: number;
  end: number;
}

export interface ClampedLobbySpan {
  start: number;
  end: number;
  center: number;
  length: number;
  windbreakPos: number | null;
}

export interface EntranceStepSpec {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
}

/**
 * Returns the strict interior horizontal bounds of a rectangular floor slab,
 * inset by `wallMargin` so interior finishes, bathrooms, lobbies, and furniture
 * can never protrude outside exterior facade walls or corners.
 */
export function getRectangularInteriorBounds(
  floorW: number,
  floorD: number,
  floorCenterX: number,
  floorCenterZ: number,
  wallMargin: number = 0.24
): InteriorBounds2D {
  const safeMarginX = Math.min(wallMargin, Math.max(0, floorW / 2 - 0.05));
  const safeMarginZ = Math.min(wallMargin, Math.max(0, floorD / 2 - 0.05));
  return {
    minX: floorCenterX - floorW / 2 + safeMarginX,
    maxX: floorCenterX + floorW / 2 - safeMarginX,
    minZ: floorCenterZ - floorD / 2 + safeMarginZ,
    maxZ: floorCenterZ + floorD / 2 - safeMarginZ,
  };
}

/**
 * Clips an axis-aligned 2D rectangle strictly inside `bounds`.
 * Returns null when the intersection is smaller than `minSize` on either axis.
 */
export function clampInteriorRect2D(
  centerX: number,
  centerZ: number,
  width: number,
  depth: number,
  bounds: InteriorBounds2D,
  minSize: number = 0.25
): ClampedRect2D | null {
  if (width <= 0 || depth <= 0) return null;
  const x1 = Math.max(bounds.minX, centerX - width / 2);
  const x2 = Math.min(bounds.maxX, centerX + width / 2);
  const z1 = Math.max(bounds.minZ, centerZ - depth / 2);
  const z2 = Math.min(bounds.maxZ, centerZ + depth / 2);

  const clampedW = x2 - x1;
  const clampedD = z2 - z1;
  if (clampedW < minSize || clampedD < minSize) return null;

  return {
    x: (x1 + x2) / 2,
    z: (z1 + z2) / 2,
    width: clampedW,
    depth: clampedD,
  };
}

/**
 * Checks whether an axis-aligned interior object centered at (x, z) with
 * dimensions (width, depth) fits strictly within `bounds`.
 */
export function isRectInsideBounds2D(
  x: number,
  z: number,
  width: number,
  depth: number,
  bounds: InteriorBounds2D
): boolean {
  return (
    x - width / 2 >= bounds.minX &&
    x + width / 2 <= bounds.maxX &&
    z - depth / 2 >= bounds.minZ &&
    z + depth / 2 <= bounds.maxZ
  );
}

/**
 * Computes a ground-floor entrance lobby span strictly between the building core
 * and the interior face of the entrance wall (`facadeInnerEdge`).
 * Never expands outward beyond `facadeInnerEdge` even when `requestedDepth` exceeds
 * the available space between core and facade.
 *
 * `directionSign`:
 *  +1 when entrance wall is at +Z or +X (`facadeInnerEdge > coreEdge`)
 *  -1 when entrance wall is at -Z or -X (`facadeInnerEdge < coreEdge`)
 */
export function clampLobbySpan(
  coreEdge: number,
  facadeInnerEdge: number,
  requestedDepth: number,
  directionSign: 1 | -1,
  minLength: number = 0.35
): ClampedLobbySpan | null {
  const available = directionSign === 1
    ? facadeInnerEdge - coreEdge
    : coreEdge - facadeInnerEdge;

  if (available < minLength) return null;

  const length = Math.max(minLength, Math.min(requestedDepth, available));
  const start = directionSign === 1 ? facadeInnerEdge - length : facadeInnerEdge;
  const end = directionSign === 1 ? facadeInnerEdge : facadeInnerEdge + length;
  const center = (start + end) / 2;

  // Keep glass windbreak safely inside the lobby (at least 0.35m from exterior wall and 0.25m from core)
  let windbreakPos: number | null = null;
  if (length >= 1.1) {
    const insetFromWall = Math.min(0.85, length * 0.35);
    const candidate = directionSign === 1 ? end - insetFromWall : start + insetFromWall;
    if (candidate > start + 0.2 && candidate < end - 0.2) {
      windbreakPos = candidate;
    }
  }

  return { start, end, center, length, windbreakPos };
}

/**
 * Clamps a facade-mounted element (canopy, step, balcony) horizontally along a wall
 * of length `facadeLength` so it never overhangs past either building corner.
 */
export function clampFacadeElementSpan(
  centerX: number,
  width: number,
  facadeLength: number,
  edgeMargin: number = 0.04
): ClampedSpan1D | null {
  const maxSpan = facadeLength - 2 * edgeMargin;
  if (maxSpan <= 0.1 || width <= 0) return null;

  const clampedWidth = Math.min(width, maxSpan);
  const minCenter = -facadeLength / 2 + edgeMargin + clampedWidth / 2;
  const maxCenter = facadeLength / 2 - edgeMargin - clampedWidth / 2;
  const clampedCenter = Math.max(minCenter, Math.min(maxCenter, centerX));

  return {
    center: clampedCenter,
    length: clampedWidth,
    start: clampedCenter - clampedWidth / 2,
    end: clampedCenter + clampedWidth / 2,
  };
}

/**
 * Computes grounded entrance step boxes sitting cleanly between `y = 0` and
 * `baseY + slabThickness`, starting flush against the outer wall face (`wallOuterZ`),
 * and clamped horizontally within the facade corners.
 */
export function computeEntranceStepsLayout(
  stepsCount: number,
  baseY: number,
  slabThickness: number,
  doorW: number,
  doorX: number,
  facadeLength: number,
  wallOuterZ: number,
  stepTreadD: number = 0.3
): EntranceStepSpec[] {
  const count = Math.max(0, Math.min(8, Math.round(stepsCount)));
  if (count === 0 || slabThickness <= 0.02) return [];

  const totalRise = Math.max(0.05, slabThickness);
  const stepH = totalRise / count;
  const steps: EntranceStepSpec[] = [];

  for (let s = 0; s < count; s++) {
    // s = 0 is top step (closest to door, highest), s = count - 1 is bottom step (widest, deepest, on y = 0)
    const remainingFromTop = count - s;
    const rawW = doorW + 0.36 + (s * 0.12);
    const span = clampFacadeElementSpan(doorX, rawW, facadeLength, 0.04);
    if (!span) continue;

    const depth = (s + 1) * stepTreadD;
    const topY = baseY + totalRise - s * stepH;
    const height = Math.max(0.04, topY - baseY);
    // Stack steps solidly down to baseY so lower steps support upper steps without floating or sinking below y = 0
    const centerY = baseY + height / 2;
    const centerZ = wallOuterZ + depth / 2;

    steps.push({
      x: span.center,
      y: centerY,
      z: centerZ,
      width: span.length,
      height,
      depth,
    });
    void remainingFromTop;
  }

  return steps;
}

/**
 * Insets a 2D polygon inward by `insetDist` along each edge's inward normal.
 * Falls back to scaling slightly toward the centroid if miter intersections degenerate.
 */
export function insetPolygon2D(
  pts: Array<{ x: number; y: number }>,
  insetDist: number
): Array<{ x: number; y: number }> {
  const n = pts.length;
  if (n < 3 || insetDist <= 0) return pts;

  let signedArea = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    signedArea += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  const isCCW = signedArea > 0;

  interface OffsetLine {
    px: number;
    py: number;
    dx: number;
    dy: number;
  }

  const lines: OffsetLine[] = [];
  for (let i = 0; i < n; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const ex = p2.x - p1.x;
    const ey = p2.y - p1.y;
    const len = Math.hypot(ex, ey) || 1;
    const udx = ex / len;
    const udy = ey / len;

    // Inward normal is opposite of outward normal
    const inX = isCCW ? -udy : udy;
    const inY = isCCW ? udx : -udx;

    lines.push({
      px: p1.x + inX * insetDist,
      py: p1.y + inY * insetDist,
      dx: udx,
      dy: udy,
    });
  }

  const result: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < n; i++) {
    const L1 = lines[(i - 1 + n) % n];
    const L2 = lines[i];
    const det = L1.dx * L2.dy - L1.dy * L2.dx;
    const orig = pts[i];

    if (Math.abs(det) < 1e-4) {
      const inX = isCCW ? -L2.dy : L2.dy;
      const inY = isCCW ? L2.dx : -L2.dx;
      result.push({ x: orig.x + inX * insetDist, y: orig.y + inY * insetDist });
    } else {
      const dx = L2.px - L1.px;
      const dy = L2.py - L1.py;
      const t = (dx * L2.dy - dy * L2.dx) / det;
      let ix = L1.px + t * L1.dx;
      let iy = L1.py + t * L1.dy;

      const maxMiter = insetDist * 2.5;
      const dist = Math.hypot(ix - orig.x, iy - orig.y);
      if (dist > maxMiter) {
        const ratio = maxMiter / dist;
        ix = orig.x + (ix - orig.x) * ratio;
        iy = orig.y + (iy - orig.y) * ratio;
      }
      result.push({ x: ix, y: iy });
    }
  }

  // Validate winding didn't invert (polygon collapsed)
  let newArea = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    newArea += result[i].x * result[j].y - result[j].x * result[i].y;
  }
  if (newArea * signedArea <= 0 || Math.abs(newArea) < 0.25) {
    return pts;
  }

  return result;
}

export interface WindowWallLayout {
  winCount: number;
  winWidth: number;
  pierW: number;
}

/**
 * Safely computes window count, window width, and structural pier width along a
 * facade of length `localW` so `pierW` never drops below `0.04m` (preventing
 * `safeBox` 1.0m fallback geometry corruption on narrow polygon edges).
 */
export function computeWindowWallLayout(
  localW: number,
  requestedWinCount: number,
  profileWidth: number,
  capStandardMargin: boolean
): WindowWallLayout {
  const safeLocalW = Math.max(0.05, localW);
  if (requestedWinCount <= 0 || safeLocalW < 0.55) {
    return { winCount: 0, winWidth: 0, pierW: safeLocalW };
  }

  const minPier = 0.08;
  const minWindow = 0.28;
  const maxPossibleWins = Math.max(1, Math.floor((safeLocalW - minPier) / (minWindow + minPier)));
  const winCount = Math.min(requestedWinCount, maxPossibleWins);

  const availForWindows = Math.max(0.2, safeLocalW - (winCount + 1) * minPier);
  const maxPerWindow = availForWindows / winCount;
  const standardCap = capStandardMargin ? Math.max(0.18, (safeLocalW - 1) / (winCount + 1)) : Infinity;
  const winWidth = Math.max(0.18, Math.min(profileWidth, maxPerWindow, standardCap));
  const pierW = Math.max(0.04, (safeLocalW - winCount * winWidth) / (winCount + 1));

  return { winCount, winWidth, pierW };
}

export interface DoorWallPiers {
  doorW: number;
  doorOffsetX: number;
  leftPierW: number;
  rightPierW: number;
}

/**
 * Safely computes entrance door width, offset, and flanking pier widths inside a
 * facade of length `localW`, ensuring leftPierW + doorW + rightPierW === localW
 * with positive non-zero piers even on short polygon facades.
 */
export function computeDoorWallPiers(
  localW: number,
  requestedDoorW: number,
  requestedOffset: number
): DoorWallPiers {
  const safeLocalW = Math.max(0.4, localW);
  const minSidePier = Math.min(0.2, safeLocalW * 0.12);
  const maxDoorW = Math.max(0.3, safeLocalW - 2 * minSidePier);
  const doorW = Math.min(maxDoorW, Math.max(0.5, requestedDoorW));
  const maxOffset = Math.max(0, (safeLocalW - doorW - 2 * minSidePier) / 2);
  const doorOffsetX = Math.max(-maxOffset, Math.min(maxOffset, requestedOffset));
  const leftPierW = Math.max(0.05, safeLocalW / 2 + doorOffsetX - doorW / 2);
  const rightPierW = Math.max(0.05, safeLocalW - doorW - leftPierW);
  return { doorW, doorOffsetX, leftPierW, rightPierW };
}

export interface PolygonEdgeBasis {
  index: number;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  midX: number;
  midZ: number;
  length: number;
  dx: number;
  dz: number;
  normalX: number;
  normalZ: number;
  inwardX: number;
  inwardZ: number;
  rotationY: number;
}

/**
 * Computes canonical Three.js XZ coordinates and unit outward/inward normals for a 2D polygon
 * centered around `(centerX, centerY)`. Uses signed-area winding consistently regardless of
 * CW or CCW input vertex order.
 */
export function computePolygonEdgeBasis(
  pts: Array<{ x: number; y: number }>,
  centerX: number,
  centerY: number
): { isCCW: boolean; edges: PolygonEdgeBasis[] } {
  const n = pts.length;
  let signedArea = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    signedArea += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  const isCCW = signedArea >= 0;
  const winding = isCCW ? 1 : -1;

  const edges: PolygonEdgeBasis[] = [];
  for (let i = 0; i < n; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const x1 = p1.x - centerX;
    const z1 = p1.y - centerY;
    const x2 = p2.x - centerX;
    const z2 = p2.y - centerY;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const length = Math.hypot(dx, dz) || 1;
    const normalX = (winding * dz) / length;
    const normalZ = (-winding * dx) / length;

    edges.push({
      index: i,
      x1,
      z1,
      x2,
      z2,
      midX: (x1 + x2) / 2,
      midZ: (z1 + z2) / 2,
      length,
      dx,
      dz,
      normalX,
      normalZ,
      inwardX: -normalX,
      inwardZ: -normalZ,
      rotationY: Math.atan2(normalX, normalZ),
    });
  }

  return { isCCW, edges };
}

/**
 * Filters roads whose `facadeIndex` no longer exists on the active footprint
 * (e.g. after switching from a 6/8-sided polygon back to a 4-sided rectangle).
 */
export function filterValidRoads<T extends { facadeIndex: number }>(
  roads: readonly T[] | undefined | null,
  activeFacadeCount: number
): T[] {
  if (!Array.isArray(roads) || activeFacadeCount <= 0) return [];
  return roads.filter(
    (road) =>
      Number.isInteger(road.facadeIndex) &&
      road.facadeIndex >= 0 &&
      road.facadeIndex < activeFacadeCount
  );
}

export interface RoadPlacement {
  posX: number;
  posZ: number;
  headingY: number;
  labelFlipZ: boolean;
  clearance: number;
  sidewalkWidth: number;
  nearSidewalkLocalZ: number;
  farSidewalkLocalZ: number;
  labelLocalZ: number;
}

/**
 * Computes exact world placement and Y-axis heading for a road + twin sidewalks
 * aligned strictly parallel to a facade anchored at `(anchorX, anchorZ)` with
 * outward unit normal `(normalX, normalZ)`. Placing road meshes inside a group
 * with `rotation.y = headingY` guarantees local +Z points outward `(normalX, 0, normalZ)`
 * and local +X runs strictly collinear along the facade edge without Euler XYZ-Z sign inversion.
 */
export function computeRoadPlacement(
  anchorX: number,
  anchorZ: number,
  normalX: number,
  normalZ: number,
  roadWidth: number,
  facadeCantilever: number = 0,
  sidewalkWidth: number = 2.5,
  hasCenterLine: boolean = false
): RoadPlacement {
  const len = Math.hypot(normalX, normalZ) || 1;
  const nx = normalX / len;
  const nz = normalZ / len;

  // Keep near sidewalk outer-to-wall clearance larger than entrance steps/canopy/cantilever overhang
  const clearance = Math.max(1.5, Math.max(0, facadeCantilever) + 0.35);
  const centerDist = clearance + sidewalkWidth + roadWidth / 2;
  const headingY = Math.atan2(nx, nz);

  // Under THREE.Group.rotation.y = headingY, local +X maps to world (cos h, 0, -sin h).
  // Dot with default isometric camera screen-right (+1, 0, -1) is cos h + sin h;
  // flipping when negative ensures street text always reads left-to-right.
  const labelFlipZ = Math.cos(headingY) + Math.sin(headingY) < -0.01;

  const swOffset = roadWidth / 2 + sidewalkWidth / 2;
  return {
    posX: anchorX + nx * centerDist,
    posZ: anchorZ + nz * centerDist,
    headingY,
    labelFlipZ,
    clearance,
    sidewalkWidth,
    nearSidewalkLocalZ: -swOffset,
    farSidewalkLocalZ: swOffset,
    labelLocalZ: hasCenterLine ? roadWidth * 0.24 : 0,
  };
}
