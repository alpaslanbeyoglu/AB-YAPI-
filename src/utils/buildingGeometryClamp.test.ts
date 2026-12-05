import { describe, it, expect } from 'vitest';
import {
  getRectangularInteriorBounds,
  clampInteriorRect2D,
  isRectInsideBounds2D,
  clampLobbySpan,
  clampFacadeElementSpan,
  computeEntranceStepsLayout,
  insetPolygon2D,
} from './buildingGeometryClamp';

describe('buildingGeometryClamp', () => {
  it('clips overflowing bathroom floor slab strictly inside exterior wall bounds', () => {
    // 8m x 10m building centered at (0, 0) -> interior X in [-3.76, +3.76], Z in [-4.76, +4.76]
    const bounds = getRectangularInteriorBounds(8, 10, 0, 0, 0.24);
    // Previously rightBathFloor was placed at x = 4.4, z = -4.7 (width 1.98, depth 1.98) -> protruding 1.6m outside!
    const clamped = clampInteriorRect2D(4.4, -4.7, 1.98, 1.98, bounds);
    expect(clamped).not.toBeNull();
    if (clamped) {
      expect(clamped.x + clamped.width / 2).toBeLessThanOrEqual(bounds.maxX + 1e-6);
      expect(clamped.x - clamped.width / 2).toBeGreaterThanOrEqual(bounds.minX - 1e-6);
      expect(clamped.z + clamped.depth / 2).toBeLessThanOrEqual(bounds.maxZ + 1e-6);
      expect(clamped.z - clamped.depth / 2).toBeGreaterThanOrEqual(bounds.minZ - 1e-6);
    }

    // Completely outside building should return null
    const outside = clampInteriorRect2D(7.0, -7.0, 1.98, 1.98, bounds);
    expect(outside).toBeNull();
  });

  it('prevents ground-floor lobby and windbreak from protruding past entrance wall', () => {
    // Core front edge at z = 2.4, interior front wall at z = 3.76 -> only 1.36m available, requested 4.0m
    const lobby = clampLobbySpan(2.4, 3.76, 4.0, 1);
    expect(lobby).not.toBeNull();
    if (lobby) {
      expect(lobby.end).toBeLessThanOrEqual(3.76);
      expect(lobby.start).toBeGreaterThanOrEqual(2.4);
      expect(lobby.length).toBeCloseTo(1.36, 5);
      expect(lobby.windbreakPos).not.toBeNull();
      if (lobby.windbreakPos !== null) {
        expect(lobby.windbreakPos).toBeLessThan(3.76);
        expect(lobby.windbreakPos).toBeGreaterThan(2.4);
      }
    }

    // Rear facade (-Z): facade at -3.76, core rear at -2.4
    const rearLobby = clampLobbySpan(-2.4, -3.76, 4.0, -1);
    expect(rearLobby).not.toBeNull();
    if (rearLobby) {
      expect(rearLobby.start).toBeGreaterThanOrEqual(-3.76);
      expect(rearLobby.end).toBeLessThanOrEqual(-2.4);
    }

    // Too tight -> omitted instead of overflowing
    expect(clampLobbySpan(3.6, 3.76, 4.0, 1)).toBeNull();
  });

  it('clamps facade-mounted entrance canopies, steps, and balconies within building corners', () => {
    // Shop entrance pushed near right corner of an 8m facade (doorX = 3.25)
    const canopySpan = clampFacadeElementSpan(3.25, 2.2, 8.0, 0.04);
    expect(canopySpan).not.toBeNull();
    if (canopySpan) {
      expect(canopySpan.end).toBeLessThanOrEqual(4.0 - 0.04 + 1e-6);
      expect(canopySpan.start).toBeGreaterThanOrEqual(-4.0 + 0.04 - 1e-6);
    }

    const steps = computeEntranceStepsLayout(3, 0, 0.25, 1.25, 3.25, 8.0, 0.125);
    expect(steps.length).toBe(3);
    for (const step of steps) {
      // Never protrudes sideways beyond facade corners [-4, +4]
      expect(step.x + step.width / 2).toBeLessThanOrEqual(4.0);
      expect(step.x - step.width / 2).toBeGreaterThanOrEqual(-4.0);
      // Never sinks below y = 0
      expect(step.y - step.height / 2).toBeGreaterThanOrEqual(-1e-6);
      // Starts flush on exterior wall face
      expect(step.z - step.depth / 2).toBeCloseTo(0.125, 5);
    }
  });

  it('checks furniture containment strictly inside interior bounds', () => {
    const bounds = getRectangularInteriorBounds(6, 7, 0, 0, 0.24);
    expect(isRectInsideBounds2D(0, 0, 2.0, 1.0, bounds)).toBe(true);
    expect(isRectInsideBounds2D(2.5, 0, 2.0, 1.0, bounds)).toBe(false);
  });

  it('insets custom polygons strictly inward for both CCW and CW windings', () => {
    const ccwSquare = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    const insetCCW = insetPolygon2D(ccwSquare, 0.25);
    expect(insetCCW[0].x).toBeCloseTo(0.25, 5);
    expect(insetCCW[0].y).toBeCloseTo(0.25, 5);
    expect(insetCCW[2].x).toBeCloseTo(9.75, 5);
    expect(insetCCW[2].y).toBeCloseTo(9.75, 5);

    const cwSquare = [...ccwSquare].reverse();
    const insetCW = insetPolygon2D(cwSquare, 0.25);
    for (const pt of insetCW) {
      expect(pt.x).toBeGreaterThanOrEqual(0.24);
      expect(pt.x).toBeLessThanOrEqual(9.76);
      expect(pt.y).toBeGreaterThanOrEqual(0.24);
      expect(pt.y).toBeLessThanOrEqual(9.76);
    }
  });
});
