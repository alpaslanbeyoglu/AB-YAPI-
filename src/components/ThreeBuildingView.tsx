import { FACADE_ACCENTS, FACADE_WINDOW_PROFILES, getFacadeSceneOptions, getNeighborBuildingCount, getNeighborFloorCount } from '../utils/facadeSceneOptions';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  RotateCcw,
  Layers,
  Eye,
  Camera,
  Compass,
  Download,
  Armchair,
  Maximize2,
  Box,
  Home,
  Sliders,
  Smartphone,
  Sparkles,
  CheckCircle2,
  Ruler,
  Bug,
  Palette,
  ChevronDown,
  ChevronUp,
  Check,
  Sun,
  Clock,
  Play,
  Pause,
  MapPin,
  Globe,
  Sunset,
  Sunrise,
  Moon,
  Image as ImageIcon,
} from 'lucide-react';
import { BuildingModelParams, CameraPresetType, FacadeStyleType, LightingPresetType } from '../types';
import { calculateFootprint, generateFacadeConfigs, getPolygonEdges, getPolygonBounds, isPointInPolygon, getPolygonCentroid, resolveThreeBuildingFootprint } from '../utils/footprintUtils';
import { getFacadeStyleConfig, WALL_COLOR_PRESETS, ROOF_COLOR_PRESETS, ACCENT_COLOR_PRESETS, FRAME_COLOR_PRESETS, calculateBuildingMetrics } from '../utils/buildingModelUtils';
import {
  getRectangularInteriorBounds,
  clampInteriorRect2D,
  isRectInsideBounds2D,
  clampLobbySpan,
  clampFacadeElementSpan,
  computeEntranceStepsLayout,
  insetPolygon2D,
  computeWindowWallLayout,
  computeDoorWallPiers,
  computePolygonEdgeBasis,
  filterValidRoads,
  computeRoadPlacement,
} from '../utils/buildingGeometryClamp';
import { PhotorealisticRenderModal } from './PhotorealisticRenderModal';

// Safe geometry constructors to completely prevent any NaN/null/zero bounding sphere errors in Three.js
function safeBox(w: number, h: number, d: number, ws: number = 1, hs: number = 1, ds: number = 1): THREE.BoxGeometry {
  const safeW = (typeof w === 'number' && !isNaN(w) && Number.isFinite(w) && w > 0.001) ? w : 1.0;
  const safeH = (typeof h === 'number' && !isNaN(h) && Number.isFinite(h) && h > 0.001) ? h : 1.0;
  const safeD = (typeof d === 'number' && !isNaN(d) && Number.isFinite(d) && d > 0.001) ? d : 1.0;
  return new THREE.BoxGeometry(safeW, safeH, safeD, ws, hs, ds);
}

function safeCylinder(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments: number = 8,
  heightSegments: number = 1,
  openEnded: boolean = false
): THREE.CylinderGeometry {
  const rt = (typeof radiusTop === 'number' && !isNaN(radiusTop) && Number.isFinite(radiusTop) && radiusTop >= 0) ? radiusTop : 0.1;
  const rb = (typeof radiusBottom === 'number' && !isNaN(radiusBottom) && Number.isFinite(radiusBottom) && radiusBottom >= 0) ? radiusBottom : 0.1;
  const h = (typeof height === 'number' && !isNaN(height) && Number.isFinite(height) && height > 0.001) ? height : 1.0;
  return new THREE.CylinderGeometry(rt, rb, h, radialSegments, heightSegments, openEnded);
}

function safeCone(
  radius: number,
  height: number,
  radialSegments: number = 4,
  heightSegments: number = 1,
  openEnded: boolean = false
): THREE.ConeGeometry {
  const r = (typeof radius === 'number' && !isNaN(radius) && Number.isFinite(radius) && radius > 0.001) ? radius : 1.0;
  const h = (typeof height === 'number' && !isNaN(height) && Number.isFinite(height) && height > 0.001) ? height : 1.0;
  return new THREE.ConeGeometry(r, h, radialSegments, heightSegments, openEnded);
}

function safeNum(val: any, fallback: number, minVal: number = 0.001): number {
  if (val === null || val === undefined) return fallback;
  const num = typeof val === 'number' ? val : parseFloat(val);
  if (!isNaN(num) && Number.isFinite(num) && num >= minVal) {
    return num;
  }
  return fallback;
}

function createShapeFromPolygon(pts: Array<{ x: number; y: number }>, centerX: number, centerY: number): THREE.Shape {
  const shape = new THREE.Shape();
  const n = pts.length;
  if (n < 3) return shape;

  // Calculate signed area to check winding direction
  let signedArea = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x1 = pts[i].x - centerX;
    const y1 = pts[i].y - centerY;
    const x2 = pts[j].x - centerX;
    const y2 = pts[j].y - centerY;
    signedArea += (x1 * y2 - x2 * y1);
  }

  // Three.js ExtrudeGeometry expects COUNTER-CLOCKWISE winding for outer path shape.
  // In 2D plane with Y going UP, signedArea > 0 means CCW. If signedArea < 0 (CW), reverse.
  const pointsToUse = signedArea < 0 ? [...pts].reverse() : pts;

  pointsToUse.forEach((p, idx) => {
    const px = p.x - centerX;
    const py = p.y - centerY;
    if (idx === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  });

  const first = pointsToUse[0];
  shape.lineTo(first.x - centerX, first.y - centerY);

  return shape;
}

/**
 * Clips a 2D polygon against half-plane `a * x + b * y + c >= 0` (Sutherland-Hodgman).
 */
function clipPolygonHalfPlane2D(
  pts: Array<{ x: number; y: number }>,
  a: number,
  b: number,
  c: number
): Array<{ x: number; y: number }> {
  if (pts.length < 3) return [];
  const evalFn = (p: { x: number; y: number }) => a * p.x + b * p.y + c;
  const output: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < pts.length; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const dc = evalFn(curr);
    const dn = evalFn(next);
    const currIn = dc >= -1e-6;
    const nextIn = dn >= -1e-6;
    if (currIn && nextIn) {
      output.push(next);
    } else if (currIn && !nextIn) {
      const denom = dc - dn;
      const t = Math.abs(denom) > 1e-9 ? dc / denom : 0;
      output.push({ x: curr.x + t * (next.x - curr.x), y: curr.y + t * (next.y - curr.y) });
    } else if (!currIn && nextIn) {
      const denom = dc - dn;
      const t = Math.abs(denom) > 1e-9 ? dc / denom : 0;
      output.push({ x: curr.x + t * (next.x - curr.x), y: curr.y + t * (next.y - curr.y) });
      output.push(next);
    }
  }
  return output.length >= 3 ? output : [];
}

function disposeObject3DTree(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  const textureProps = [
    'map',
    'lightMap',
    'bumpMap',
    'normalMap',
    'specularMap',
    'roughnessMap',
    'metalnessMap',
    'aoMap',
    'emissiveMap',
    'alphaMap',
    'envMap',
    'displacementMap',
  ] as const;

  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      if (obj.geometry) geometries.add(obj.geometry);
      obj.dispose();
    } else if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments || obj instanceof THREE.LineLoop) {
      if (obj.geometry) geometries.add(obj.geometry);
    }
    const meshAny = obj as { material?: THREE.Material | THREE.Material[] };
    if (meshAny.material) {
      const mats = Array.isArray(meshAny.material) ? meshAny.material : [meshAny.material];
      mats.forEach((m) => {
        if (!m) return;
        materials.add(m);
        const rec = m as unknown as Record<string, unknown>;
        textureProps.forEach((prop) => {
          const val = rec[prop];
          if (val && typeof val === 'object' && 'isTexture' in (val as Record<string, unknown>)) {
            textures.add(val as THREE.Texture);
          }
        });
      });
    }
  });

  geometries.forEach((g) => g.dispose());
  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
}

function pointToSegmentDistance(x: number, y: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return Math.sqrt((x - x1) * (x - x1) + (y - y1) * (y - y1));
  }
  let t = ((x - x1) * dx + (y - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.sqrt((x - projX) * (x - projX) + (y - projY) * (y - projY));
}

function isPointInsideFootprint(
  x: number, z: number,
  isCustomPoly: boolean,
  activePolyPts: any[] | null,
  bounds: any,
  floorW: number, floorD: number, floorCenterX: number, floorCenterZ: number,
  margin: number = 0.4
): boolean {
  if (isCustomPoly && activePolyPts && bounds) {
    const gx = x + bounds.centerX;
    const gy = z + bounds.centerY;
    
    if (!isPointInPolygon(gx, gy, activePolyPts)) {
      return false;
    }
    
    const nPts = activePolyPts.length;
    for (let i = 0; i < nPts; i++) {
      const p1 = activePolyPts[i];
      const p2 = activePolyPts[(i + 1) % nPts];
      const dist = pointToSegmentDistance(gx, gy, p1.x, p1.y, p2.x, p2.y);
      if (dist < margin) {
        return false;
      }
    }
    return true;
  } else {
    const minX = floorCenterX - floorW / 2 + margin;
    const maxX = floorCenterX + floorW / 2 - margin;
    const minZ = floorCenterZ - floorD / 2 + margin;
    const maxZ = floorCenterZ + floorD / 2 - margin;
    return x >= minX && x <= maxX && z >= minZ && z <= maxZ;
  }
}

function getSafePoint(
  tx: number, tz: number, 
  cx: number, cz: number, 
  isCustomPoly: boolean, 
  activePolyPts: any[] | null, 
  bounds: any, 
  floorW: number, floorD: number, floorCenterX: number, floorCenterZ: number,
  margin: number = 0.4
): { x: number; z: number } {
  if (isPointInsideFootprint(tx, tz, isCustomPoly, activePolyPts, bounds, floorW, floorD, floorCenterX, floorCenterZ, margin)) {
    return { x: tx, z: tz };
  }
  
  let low = 0.0;
  let high = 1.0;
  let bestX = cx;
  let bestZ = cz;
  
  for (let iter = 0; iter < 12; iter++) {
    const mid = (low + high) / 2;
    const px = cx + (tx - cx) * mid;
    const pz = cz + (tz - cz) * mid;
    if (isPointInsideFootprint(px, pz, isCustomPoly, activePolyPts, bounds, floorW, floorD, floorCenterX, floorCenterZ, margin)) {
      bestX = px;
      bestZ = pz;
      low = mid;
    } else {
      high = mid;
    }
  }
  return { x: bestX, z: bestZ };
}

function setRoofGeometrySurface(geometry: THREE.BufferGeometry, positions: number[]) {
  const uv: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    uv.push(positions[i] / 6, positions[i + 2] / 6);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
}

function createRectangularHipRoofGeometry(
  W: number,
  D: number,
  roofHeight: number,
  eavesOverhang: number = 0.35
): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();

  const halfW = W / 2 + eavesOverhang;
  const halfD = D / 2 + eavesOverhang;

  // Eaves vertices at Y = 0
  const eFL = { x: -halfW, z: halfD };  // Front Left
  const eFR = { x: halfW, z: halfD };   // Front Right
  const eRL = { x: -halfW, z: -halfD }; // Rear Left
  const eRR = { x: halfW, z: -halfD };  // Rear Right

  // Ridge line endpoints at Y = roofHeight
  let r1: { x: number; z: number };
  let r2: { x: number; z: number };

  if (W >= D) {
    const ridgeHalfLen = Math.max(0.1, (W - D) / 2);
    r1 = { x: -ridgeHalfLen, z: 0 };
    r2 = { x: ridgeHalfLen, z: 0 };
  } else {
    const ridgeHalfLen = Math.max(0.1, (D - W) / 2);
    r1 = { x: 0, z: -ridgeHalfLen };
    r2 = { x: 0, z: ridgeHalfLen };
  }

  const positions: number[] = [];

  if (W >= D) {
    // Front face (trapezoid: eFL, eFR, r2, r1)
    positions.push(eFL.x, 0, eFL.z, eFR.x, 0, eFR.z, r2.x, roofHeight, r2.z);
    positions.push(eFL.x, 0, eFL.z, r2.x, roofHeight, r2.z, r1.x, roofHeight, r1.z);

    // Rear face (trapezoid: eRR, eRL, r1, r2)
    positions.push(eRR.x, 0, eRR.z, eRL.x, 0, eRL.z, r1.x, roofHeight, r1.z);
    positions.push(eRR.x, 0, eRR.z, r1.x, roofHeight, r1.z, r2.x, roofHeight, r2.z);

    // Left face (triangle: eRL, eFL, r1)
    positions.push(eRL.x, 0, eRL.z, eFL.x, 0, eFL.z, r1.x, roofHeight, r1.z);

    // Right face (triangle: eFR, eRR, r2)
    positions.push(eFR.x, 0, eFR.z, eRR.x, 0, eRR.z, r2.x, roofHeight, r2.z);
  } else {
    // Front face (triangle: eFL, eFR, r2)
    positions.push(eFL.x, 0, eFL.z, eFR.x, 0, eFR.z, r2.x, roofHeight, r2.z);

    // Rear face (triangle: eRR, eRL, r1)
    positions.push(eRR.x, 0, eRR.z, eRL.x, 0, eRL.z, r1.x, roofHeight, r1.z);

    // Left face (trapezoid: eRL, eFL, r2, r1)
    positions.push(eRL.x, 0, eRL.z, eFL.x, 0, eFL.z, r2.x, roofHeight, r2.z);
    positions.push(eRL.x, 0, eRL.z, r2.x, roofHeight, r2.z, r1.x, roofHeight, r1.z);

    // Right face (trapezoid: eFR, eRR, r1, r2)
    positions.push(eFR.x, 0, eFR.z, eRR.x, 0, eRR.z, r1.x, roofHeight, r1.z);
    positions.push(eFR.x, 0, eFR.z, r1.x, roofHeight, r1.z, r2.x, roofHeight, r2.z);
  }

  setRoofGeometrySurface(geom, positions);

  return geom;
}

function createOffsetPolygon(
  pts: Array<{ x: number; y: number }>,
  getDepthForEdge: (edgeIndex: number) => number
): Array<{ x: number; y: number }> {
  const n = pts.length;
  if (n < 3) return pts;

  let hasAnyOffset = false;
  for (let i = 0; i < n; i++) {
    if (getDepthForEdge(i) > 0.001) {
      hasAnyOffset = true;
      break;
    }
  }
  if (!hasAnyOffset) return pts;

  let signedArea = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    signedArea += (pts[i].x * pts[j].y - pts[j].x * pts[i].y);
  }
  const isCCW = signedArea > 0;

  interface Line2D {
    px: number;
    py: number;
    dx: number;
    dy: number;
    depth: number;
  }

  const lines: Line2D[] = [];
  for (let i = 0; i < n; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const ex = p2.x - p1.x;
    const ey = p2.y - p1.y;
    const len = Math.sqrt(ex * ex + ey * ey) || 1;
    const udx = ex / len;
    const udy = ey / len;

    // Outward normal: for CCW polygon, right perpendicular is (udy, -udx); for CW polygon, left perpendicular is (-udy, udx)
    const nx = isCCW ? udy : -udy;
    const ny = isCCW ? -udx : udx;

    const depth = Math.max(0, getDepthForEdge(i));
    lines.push({
      px: p1.x + nx * depth,
      py: p1.y + ny * depth,
      dx: udx,
      dy: udy,
      depth,
    });
  }

  const newPts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < n; i++) {
    const prevIdx = (i - 1 + n) % n;
    const L1 = lines[prevIdx];
    const L2 = lines[i];

    const det = L1.dx * L2.dy - L1.dy * L2.dx;
    const origPt = pts[i];

    if (Math.abs(det) < 1e-4) {
      const avgDepth = (L1.depth + L2.depth) / 2;
      const nx = isCCW ? L2.dy : -L2.dy;
      const ny = isCCW ? -L2.dx : L2.dx;
      newPts.push({
        x: origPt.x + nx * avgDepth,
        y: origPt.y + ny * avgDepth,
      });
    } else {
      const dx = L2.px - L1.px;
      const dy = L2.py - L1.py;
      const t = (dx * L2.dy - dy * L2.dx) / det;
      let ix = L1.px + t * L1.dx;
      let iy = L1.py + t * L1.dy;

      const maxDist = Math.max(L1.depth, L2.depth) * 2.5;
      const distFromOrig = Math.sqrt((ix - origPt.x) ** 2 + (iy - origPt.y) ** 2);
      if (distFromOrig > maxDist && maxDist > 0) {
        const ratio = maxDist / distFromOrig;
        ix = origPt.x + (ix - origPt.x) * ratio;
        iy = origPt.y + (iy - origPt.y) * ratio;
      }

      newPts.push({
        x: Math.round(ix * 100) / 100,
        y: Math.round(iy * 100) / 100,
      });
    }
  }

  return newPts;
}

function createPolygonHipRoofGeometry(
  pts: Array<{ x: number; y: number }>,
  centerX: number,
  centerY: number,
  roofHeight: number,
  eavesOverhang: number = 0.35,
  ridgeInsetRatio: number = 0.25
): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const n = pts.length;
  if (n < 3) return geom;

  // 1. Calculate polygon bounding box and span
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  pts.forEach(p => {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  });
  const width = maxX - minX;
  const depth = maxY - minY;
  const minSpan = Math.max(2, Math.min(width, depth));

  // 2. Winding order (signed area)
  let signedArea = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    signedArea += (pts[i].x * pts[j].y - pts[j].x * pts[i].y);
  }
  const isCCW = signedArea > 0;

  // 3. Edge vectors and inward unit normals
  const inwardNormals: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const dx = pts[next].x - pts[i].x;
    const dy = pts[next].y - pts[i].y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;

    if (isCCW) {
      inwardNormals.push({ x: -dy / len, y: dx / len });
    } else {
      inwardNormals.push({ x: dy / len, y: -dx / len });
    }
  }

  // 4. Eaves Points (at Y = 0)
  const eavesPts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < n; i++) {
    const prevIdx = (i - 1 + n) % n;
    const inPrev = inwardNormals[prevIdx];
    const inCurr = inwardNormals[i];

    const outPrev = { x: -inPrev.x, y: -inPrev.y };
    const outCurr = { x: -inCurr.x, y: -inCurr.y };

    let bisectX = outPrev.x + outCurr.x;
    let bisectY = outPrev.y + outCurr.y;
    const bLen = Math.sqrt(bisectX * bisectX + bisectY * bisectY) || 1;
    bisectX /= bLen;
    bisectY /= bLen;

    const dot = outPrev.x * outCurr.x + outPrev.y * outCurr.y;
    const sinHalf = Math.sqrt(Math.max(0.15, (1 + dot) / 2));
    const dist = Math.min(eavesOverhang * 1.5, eavesOverhang / sinHalf);

    eavesPts.push({
      x: (pts[i].x - centerX) + bisectX * dist,
      z: (pts[i].y - centerY) + bisectY * dist,
    });
  }

  // 5. Peak / Ridge Points (at Y = roofHeight)
  const ridgeInset = minSpan * ridgeInsetRatio;
  const peakPts: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < n; i++) {
    const prevIdx = (i - 1 + n) % n;
    const inPrev = inwardNormals[prevIdx];
    const inCurr = inwardNormals[i];

    let bisectX = inPrev.x + inCurr.x;
    let bisectY = inPrev.y + inCurr.y;
    const bLen = Math.sqrt(bisectX * bisectX + bisectY * bisectY) || 1;
    bisectX /= bLen;
    bisectY /= bLen;

    const dot = inPrev.x * inCurr.x + inPrev.y * inCurr.y;
    const sinHalf = Math.sqrt(Math.max(0.15, (1 + dot) / 2));
    const dist = Math.min(minSpan * 0.42, ridgeInset / sinHalf);

    peakPts.push({
      x: (pts[i].x - centerX) + bisectX * dist,
      z: (pts[i].y - centerY) + bisectY * dist,
    });
  }

  // Helper function to push triangles with guaranteed upward/outward normal
  const positions: number[] = [];
  const pushTriangle = (
    p1: { x: number; y: number; z: number },
    p2: { x: number; y: number; z: number },
    p3: { x: number; y: number; z: number }
  ) => {
    const v1x = p2.x - p1.x, v1y = p2.y - p1.y, v1z = p2.z - p1.z;
    const v2x = p3.x - p1.x, v2y = p3.y - p1.y, v2z = p3.z - p1.z;
    const ny = v1z * v2x - v1x * v2z;

    if (ny < 0) {
      positions.push(p1.x, p1.y, p1.z);
      positions.push(p3.x, p3.y, p3.z);
      positions.push(p2.x, p2.y, p2.z);
    } else {
      positions.push(p1.x, p1.y, p1.z);
      positions.push(p2.x, p2.y, p2.z);
      positions.push(p3.x, p3.y, p3.z);
    }
  };

  // 6. Sloping Roof Faces
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;

    const e1 = { x: eavesPts[i].x, y: 0, z: eavesPts[i].z };
    const e2 = { x: eavesPts[next].x, y: 0, z: eavesPts[next].z };
    const p1 = { x: peakPts[i].x, y: roofHeight, z: peakPts[i].z };
    const p2 = { x: peakPts[next].x, y: roofHeight, z: peakPts[next].z };

    pushTriangle(e1, e2, p2);
    pushTriangle(e1, p2, p1);
  }

  // 7. Top Ridge Cap Triangulation
  for (let i = 1; i < n - 1; i++) {
    const p0 = { x: peakPts[0].x, y: roofHeight, z: peakPts[0].z };
    const p1 = { x: peakPts[i].x, y: roofHeight, z: peakPts[i].z };
    const p2 = { x: peakPts[i + 1].x, y: roofHeight, z: peakPts[i + 1].z };

    pushTriangle(p0, p1, p2);
  }

  setRoofGeometrySurface(geom, positions);

  return geom;
}

const SKY_PALETTES = {
  day: { zenith: '#6494c4', horizon: '#dae6ec', ground: '#aab6ae' },
  sunset: { zenith: '#535c82', horizon: '#f1bd95', ground: '#9a8277' },
  night: { zenith: '#10192d', horizon: '#344660', ground: '#303847' },
};

function paintSky(texture: THREE.CanvasTexture, palette: typeof SKY_PALETTES.day) {
  const canvas = texture.image as HTMLCanvasElement;
  const context = canvas.getContext('2d');
  if (!context) return;
  const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, palette.zenith);
  gradient.addColorStop(0.51, palette.horizon);
  gradient.addColorStop(1, palette.ground);
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  texture.needsUpdate = true;
}

interface ThreeBuildingViewProps {
  params: BuildingModelParams;
  theme?: 'light' | 'gray' | 'dark';
  solarMode?: boolean;
  sunAltitude?: number;
  sunAzimuth?: number;
  sunTimeHour?: number;
  buildingRotation?: number;
  surfaceRotation?: number;
  isSolarHeatmap?: boolean;
  forcedCameraPreset?: CameraPresetType;
  hideControls?: boolean;
  compactPreview?: boolean;
  highlightedFacadeIndex?: number;
  presentationMode?: boolean;
  sceneAppearance?: {
    lightingMode: 'day' | 'sunset' | 'night';
    showStreetNames: boolean;
    onLightingChange: (mode: 'day' | 'sunset' | 'night') => void;
  };
  projectName?: string;
  projectAddress?: string;
  landArea?: number;
  onAttachToOffer?: (dataUrl: string) => void;
  onUpdateColors?: (colors: { wallColor?: string; roofColor?: string; accentColor?: string; frameColor?: string; slabColor?: string }) => void;
  onUpdateFacadeStyle?: (style: FacadeStyleType) => void;
  onUpdateSunTimeHour?: (hour: number) => void;
  onUpdateBuildingRotation?: (rotation: number) => void;
  isPlayingSun?: boolean;
  onToggleSunPlay?: () => void;
}

export const ThreeBuildingView: React.FC<ThreeBuildingViewProps> = ({
  params,
  theme = 'light',
  solarMode = false,
  sunAltitude = 45,
  sunAzimuth = 180,
  sunTimeHour = 12.0,
  buildingRotation = 0,
  surfaceRotation,
  isSolarHeatmap = false,
  forcedCameraPreset,
  hideControls = false,
  compactPreview = false,
  highlightedFacadeIndex,
  presentationMode = false,
  sceneAppearance,
  projectName,
  projectAddress,
  landArea,
  onAttachToOffer,
  onUpdateColors,
  onUpdateFacadeStyle,
  onUpdateSunTimeHour,
  onUpdateBuildingRotation,
  isPlayingSun = false,
  onToggleSunPlay,
}) => {
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [rendererAttempt, setRendererAttempt] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const buildingGroupRef = useRef<THREE.Group | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const sunSphereMeshRef = useRef<THREE.Mesh | null>(null);
  const compassGroupRef = useRef<THREE.Group | null>(null);
  const roadsGroupRef = useRef<THREE.Group | null>(null);
  const groundGridRef = useRef<THREE.GridHelper | null>(null);
  const skyMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const pmremGeneratorRef = useRef<THREE.PMREMGenerator | null>(null);
  const envRenderTargetRef = useRef<THREE.WebGLRenderTarget | null>(null);
  const isSoftwareGlRef = useRef<boolean>(false);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const explodeRatioRef = useRef<number>(0);
  const isPlayingSunRef = useRef<boolean>(isPlayingSun);
  const cameraAnimRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(32, 24, 38),
    target: new THREE.Vector3(0, 7, 0),
  });

  // View settings
  const [explodeRatio, setExplodeRatio] = useState<number>(0);
  explodeRatioRef.current = explodeRatio;
  isPlayingSunRef.current = isPlayingSun;
  const resolvedFootprint = React.useMemo(() => resolveThreeBuildingFootprint(params || {}), [params]);
  const footprintCalc = React.useMemo(
    () => calculateFootprint(params.footprintInputMode || 'directArea', params as any),
    [params]
  );
  const [isWireframe, setIsWireframe] = useState<boolean>(false);
  const [showDebugOverlay, setShowDebugOverlay] = useState<boolean>(params.showDebugOverlay3D || false);
  const [selectedFloor, setSelectedFloor] = useState<number | 'all' | 'basement'>('all');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetType>(forcedCameraPreset || 'iso');
  const [localLightingMode, setLocalLightingMode] = useState<'day' | 'sunset' | 'night'>('day');
  const [localStreetNames, setShowStreetNames] = useState<boolean>(true);
  const [isExportingUSDZ, setIsExportingUSDZ] = useState<boolean>(false);
  const [isExportingGLTF, setIsExportingGLTF] = useState<boolean>(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const [isColorQuickPickerOpen, setIsColorQuickPickerOpen] = useState<boolean>(false);
  const [isAutoRotate, setIsAutoRotate] = useState<boolean>(false);
  const [isPhotorealisticModalOpen, setIsPhotorealisticModalOpen] = useState<boolean>(false);
  const [activeLightingPreset, setActiveLightingPreset] = useState<LightingPresetType>('sunset');

  const lightingMode = sceneAppearance?.lightingMode ?? localLightingMode;
  const showStreetNames = sceneAppearance?.showStreetNames ?? localStreetNames;
  const setLightingMode = sceneAppearance?.onLightingChange ?? setLocalLightingMode;
  const effectiveLightingPreset: LightingPresetType = solarMode
    ? activeLightingPreset
    : lightingMode === 'day'
    ? 'midday'
    : lightingMode === 'night'
    ? 'blue_hour'
    : activeLightingPreset === 'sunrise'
    ? 'sunrise'
    : 'sunset';

  const effectiveSurfaceRotation = surfaceRotation !== undefined ? surfaceRotation : (params.surfaceRotation !== undefined ? params.surfaceRotation : (buildingRotation || params.buildingRotation || 0));

  const isDark = theme === 'dark';
  const isGray = theme === 'gray';
  const isLight = !isGray && !isDark;

  const isNightScene = (!solarMode && lightingMode === 'night') || (solarMode && sunAltitude <= 0);
  const effectiveWireframe = !presentationMode && isWireframe;
  const effectiveDebugOverlay = !presentationMode && showDebugOverlay;

  // Helper to grab live high-res canvas image for renders
  const getCanvasDataUrl = useCallback((): string | null => {
    if (!rendererRef.current || !sceneRef.current || !cameraRef.current) return null;
    rendererRef.current.render(sceneRef.current, cameraRef.current);
    return rendererRef.current.domElement.toDataURL('image/png');
  }, []);

  // Lighting preset switcher
  const handleApplyLightingPreset = useCallback((preset: LightingPresetType) => {
    setActiveLightingPreset(preset);
    if (!solarMode) {
      if (preset === 'sunset' || preset === 'sunrise') setLightingMode('sunset');
      else if (preset === 'blue_hour') setLightingMode('night');
      else setLightingMode('day');
    }
    if (preset === 'sunset') {
      onUpdateSunTimeHour?.(19.2);
    } else if (preset === 'midday') {
      onUpdateSunTimeHour?.(12.5);
    } else if (preset === 'sunrise') {
      onUpdateSunTimeHour?.(7.2);
    } else if (preset === 'blue_hour') {
      onUpdateSunTimeHour?.(20.8);
    }
  }, [onUpdateSunTimeHour, setLightingMode, solarMode]);

  // Helper to parse hex colors
  const parseHexColor = (hex?: string, fallback: number = 0xf1f5f9): number => {
    if (!hex) return fallback;
    const clean = hex.replace('#', '').trim();
    const num = parseInt(clean, 16);
    return isNaN(num) ? fallback : num;
  };

  // Construct 3D Building Geometry with Rooms, Duplex, Mansard & Cut Modes
  const buildScene = useCallback(() => {
    if (!sceneRef.current) return;
    const scene = sceneRef.current;

    const previousBuildingRotation = buildingGroupRef.current?.rotation.y ?? roadsGroupRef.current?.rotation.y ?? 0;

    // Remove existing building group & free all GPU resources including textures
    if (buildingGroupRef.current) {
      scene.remove(buildingGroupRef.current);
      disposeObject3DTree(buildingGroupRef.current);
    }

    const buildingGroup = new THREE.Group();
    buildingGroupRef.current = buildingGroup;

    const colors = {
      wall: parseHexColor(params.wallColor, 0xf1f5f9),
      roof: parseHexColor(params.roofColor, 0xb91c1c),
      woodAccent: parseHexColor(params.accentColor, 0xb5734c),
      slab: parseHexColor(params.slabColor, 0xcbd5e1),
      frame: parseHexColor(params.frameColor, 0x18181b),
      glass: parseHexColor(params.glassColor, 0xbae6fd),
      column: 0x475569,
      balcony: parseHexColor(params.accentColor, 0x18181b),
    };
    const {
      W,
      D,
      isCustomPoly,
      activePolyPts,
    } = resolveThreeBuildingFootprint(params || {});

    const H = safeNum(params?.floorHeight, 2.95, 1.5);
    const N = Math.max(1, Math.round(safeNum(params?.floorCount, 5, 1)));
    const B = Math.max(0, Math.round(safeNum(params?.basementCount, 1, 0)));
    const sW = safeNum(params?.stairWidth, 2.6, 0.5);
    const sD = safeNum(params?.stairDepth, 4.8, 0.5);
    const eW = safeNum(params?.elevatorWidth, 1.8, 0.5);
    const eD = safeNum(params?.elevatorDepth, 2.0, 0.5);
    const bD = safeNum(params?.balconyDepth, 1.4, 0);
    const roofType = params?.roofType || 'gable';
    const interiorCutMode = params?.interiorCutMode || 'solid';
    const showFurniture = params?.showFurniture ?? true;
    const flatsPerFloor = safeNum(params?.flatsPerFloor, 2, 1);
    const hasGroundFloorShop = params?.hasGroundFloorShop ?? false;
    const shopCount = Math.max(1, Math.round(safeNum(params?.shopCount, 1, 1)));
    const shopHeight = safeNum(params?.shopHeight, 3.8, 2.0);
    const hasCantilever = params?.hasCantilever ?? false;
    const cantileverDepth = safeNum(params?.cantileverDepth, 1.2, 0.2);
    const cantileverDirection = params?.cantileverDirection || 'front_back';
    const facadeCantilevers = params?.facadeCantilevers;

    // Helper to get cantilever depth for a specific facade
    // KURAL: Tabla çıkması KÖR CEPHELERDE ve BİTİŞİK NİZAM (yangın duvarı) yüzeylerde kesinlikle yapılamaz!
    const isBlindFacade = (idx: number) => {
      const cfg = params?.facadeConfigs?.[idx];
      return cfg && (cfg.windowCountPerFloor === 0 || (cfg as any).isBlankWall === true || (cfg as any).isAdjacent === true);
    };

    const getFacadeCantilever = (idx: number) => {
      if (!hasCantilever || isBlindFacade(idx)) return 0;
      if (facadeCantilevers && facadeCantilevers[idx] !== undefined) return Math.max(0, facadeCantilevers[idx]);
      if (cantileverDirection === 'all' || cantileverDirection === 'open_facades') return cantileverDepth;
      if (cantileverDirection === 'front_back' && (idx === 0 || idx === 2)) return cantileverDepth;
      if (cantileverDirection === 'front' && idx === 0) return cantileverDepth;
      return 0;
    };

    const cF = getFacadeCantilever(0); // +Z
    const cR = getFacadeCantilever(1); // +X
    const cB = getFacadeCantilever(2); // -Z
    const cL = getFacadeCantilever(3); // -X

    const isXRay = interiorCutMode === 'xray';
    const isCutaway = interiorCutMode === 'cutaway';

    // Procedural Facade Wall Pattern Textures
    const createWallPatternTexture = (pattern: string, baseHex: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      // Keep the same grain whenever changing the scene rebuilds the walls.
      let seed = 1828;
      const random = () => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        return seed / 0x100000000;
      };

      // Base background fill
      ctx.fillStyle = baseHex || '#f1f5f9';
      ctx.fillRect(0, 0, 512, 512);

      if (pattern === 'stone') {
        // Doğal Taş & Traverten
        // 1. Subtle mineral speckles & veins
        for (let i = 0; i < 9000; i++) {
          const alpha = random() * 0.06 + 0.01;
          ctx.fillStyle = random() > 0.5 ? `rgba(60, 45, 30, ${alpha})` : `rgba(255, 255, 255, ${alpha * 1.6})`;
          ctx.fillRect(random() * 512, random() * 512, random() * 6 + 1, random() * 2 + 1);
        }
        // 2. Travertine stone organic horizontal veins
        for (let v = 0; v < 16; v++) {
          const y = random() * 512;
          ctx.strokeStyle = `rgba(100, 80, 60, ${random() * 0.12 + 0.04})`;
          ctx.lineWidth = random() * 2.5 + 1;
          ctx.beginPath();
          ctx.moveTo(0, y);
          let curY = y;
          for (let x = 0; x <= 512; x += 32) {
            curY += (random() - 0.5) * 8;
            ctx.lineTo(x, curY);
          }
          ctx.stroke();
        }
        // 3. Horizontal block joints (yatay taş derz hatları)
        const rowCount = 4;
        const rowH = 512 / rowCount;
        ctx.strokeStyle = 'rgba(40, 30, 20, 0.35)';
        ctx.lineWidth = 3;
        for (let r = 1; r < rowCount; r++) {
          ctx.beginPath();
          ctx.moveTo(0, r * rowH);
          ctx.lineTo(512, r * rowH);
          ctx.stroke();
        }
        // 4. Staggered vertical joints
        for (let r = 0; r < rowCount; r++) {
          const offset = (r % 2) * 128 + 64;
          for (let x = offset; x < 512; x += 256) {
            ctx.beginPath();
            ctx.moveTo(x, r * rowH);
            ctx.lineTo(x, (r + 1) * rowH);
            ctx.stroke();
          }
        }
      } else if (pattern === 'brick') {
        // Klinker & Rustik Tuğla
        const rowCount = 12;
        const rowH = 512 / rowCount;
        const brickW = 85;

        for (let r = 0; r < rowCount; r++) {
          const isShifted = r % 2 === 1;
          const startX = isShifted ? -brickW / 2 : 0;
          for (let x = startX; x < 512 + brickW; x += brickW + 4) {
            const shadeVar = (random() - 0.5) * 0.16;
            ctx.fillStyle = shadeVar > 0 ? `rgba(255, 255, 255, ${shadeVar})` : `rgba(0, 0, 0, ${-shadeVar})`;
            ctx.fillRect(x + 2, r * rowH + 2, brickW, rowH - 4);

            for (let s = 0; s < 10; s++) {
              ctx.fillStyle = `rgba(0, 0, 0, ${random() * 0.08})`;
              ctx.fillRect(x + 2 + random() * brickW, r * rowH + 2 + random() * (rowH - 4), 2, 2);
            }
          }
        }
        ctx.strokeStyle = 'rgba(20, 15, 10, 0.45)';
        ctx.lineWidth = 2.5;
        for (let r = 0; r <= rowCount; r++) {
          ctx.beginPath();
          ctx.moveTo(0, r * rowH);
          ctx.lineTo(512, r * rowH);
          ctx.stroke();
        }
        for (let r = 0; r < rowCount; r++) {
          const isShifted = r % 2 === 1;
          const startX = isShifted ? brickW / 2 : brickW;
          for (let x = startX; x < 512; x += brickW + 4) {
            ctx.beginPath();
            ctx.moveTo(x, r * rowH);
            ctx.lineTo(x, (r + 1) * rowH);
            ctx.stroke();
          }
        }
      } else if (pattern === 'concrete') {
        // Brüt Beton Panel
        for (let i = 0; i < 15000; i++) {
          const isDark = random() > 0.45;
          const alpha = random() * 0.08 + 0.02;
          ctx.fillStyle = isDark ? `rgba(15, 23, 42, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
          ctx.fillRect(random() * 512, random() * 512, random() * 2 + 1, random() * 2 + 1);
        }
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.32)';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(3, 3, 506, 506);
        ctx.beginPath();
        ctx.moveTo(256, 0); ctx.lineTo(256, 512);
        ctx.moveTo(0, 256); ctx.lineTo(512, 256);
        ctx.stroke();

        const tiePoints = [
          [35, 35], [221, 35], [291, 35], [477, 35],
          [35, 221], [221, 221], [291, 221], [477, 221],
          [35, 291], [221, 291], [291, 291], [477, 291],
          [35, 477], [221, 477], [291, 477], [477, 477],
        ];
        tiePoints.forEach(([tx, ty]) => {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
          ctx.beginPath(); ctx.arc(tx, ty, 4, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
          ctx.beginPath(); ctx.arc(tx, ty, 2.5, 0, Math.PI * 2); ctx.fill();
        });
      } else if (pattern === 'wood_slat') {
        // Dikey Ahşap Lambriler (Vertical Slats)
        const slatW = 16;
        for (let x = 0; x < 512; x += slatW) {
          ctx.fillStyle = 'rgba(20, 10, 5, 0.45)';
          ctx.fillRect(x + slatW - 3, 0, 3, 512);
          for (let g = 0; g < 3; g++) {
            ctx.strokeStyle = `rgba(40, 20, 10, ${random() * 0.15 + 0.05})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x + g * 4 + 2, 0);
            ctx.lineTo(x + g * 4 + 2, 512);
            ctx.stroke();
          }
        }
      } else if (pattern === 'composite_panel') {
        // Modern Mimari Kompozit Panel & Fuga
        const panelSize = 128;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.lineWidth = 3;
        for (let x = 0; x <= 512; x += panelSize) {
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
        }
        for (let y = 0; y <= 512; y += panelSize) {
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
        }
        for (let x = panelSize; x < 512; x += panelSize) {
          for (let y = panelSize; y < 512; y += panelSize) {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
            ctx.beginPath(); ctx.arc(x - 8, y - 8, 2, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(x + 8, y + 8, 2, 0, Math.PI * 2); ctx.fill();
          }
        }
      } else {
        // 'smooth' - Pürüzsüz Sıva / Mineral Gren Dokusu
        for (let i = 0; i < 10000; i++) {
          const alpha = random() * 0.04 + 0.01;
          ctx.fillStyle = random() > 0.5 ? `rgba(0, 0, 0, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
          ctx.fillRect(random() * 512, random() * 512, 1.5, 1.5);
        }
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2.0, 2.0);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, rendererRef.current?.capabilities.getMaxAnisotropy() || 1);
      return tex;
    };

    // Procedural Roof Pattern Textures
    const createRoofPatternTexture = (pattern: string, baseHex: string) => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.fillStyle = baseHex || '#b91c1c';
      ctx.fillRect(0, 0, 512, 512);

      if (pattern === 'metal_seam') {
        // Kenet Çinko Metal Panel (Standing seam lines)
        const seamW = 32;
        for (let x = 0; x < 512; x += seamW) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
          ctx.fillRect(x + seamW - 3, 0, 3, 512);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
          ctx.fillRect(x + 1, 0, 2, 512);
        }
      } else if (pattern === 'shingle') {
        // Shingle & Arduvaz Pul Kaplama
        const tileH = 24;
        const tileW = 48;
        for (let y = 0; y < 512; y += tileH) {
          const isShifted = (y / tileH) % 2 === 1;
          const startX = isShifted ? -tileW / 2 : 0;
          for (let x = startX; x < 512 + tileW; x += tileW) {
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(x, y, tileW, tileH);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
            ctx.fillRect(x, y + tileH - 4, tileW, 4);
          }
        }
      } else {
        // 'tiles' - Klasik Oluklu Kiremit
        const rowH = 28;
        for (let y = 0; y < 512; y += rowH) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
          ctx.fillRect(0, y + rowH - 4, 512, 4);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
          ctx.fillRect(0, y + 1, 512, 2);

          const colW = 32;
          for (let x = 0; x < 512; x += colW) {
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + rowH);
            ctx.stroke();
          }
        }
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3.0, 3.0);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, rendererRef.current?.capabilities.getMaxAnisotropy() || 1);
      return tex;
    };

    // Material Finish Calibration (Matte / Satin / Glossy)
    const finish = params?.materialFinish || 'satin';
    let wallRoughness = 0.55;
    let wallMetalness = 0.08;
    let roofRoughness = 0.45;
    let roofMetalness = 0.18;
    let woodRoughness = 0.45;
    let woodMetalness = 0.12;
    let frameRoughness = 0.25;
    let frameMetalness = 0.70;
    let slabRoughness = 0.75;
    let slabMetalness = 0.08;

    if (finish === 'matte') {
      wallRoughness = 0.95;
      wallMetalness = 0.02;
      roofRoughness = 0.90;
      roofMetalness = 0.02;
      woodRoughness = 0.85;
      woodMetalness = 0.02;
      frameRoughness = 0.60;
      frameMetalness = 0.20;
      slabRoughness = 0.92;
      slabMetalness = 0.02;
    } else if (finish === 'glossy') {
      wallRoughness = 0.12;
      wallMetalness = 0.45;
      roofRoughness = 0.15;
      roofMetalness = 0.65;
      woodRoughness = 0.18;
      woodMetalness = 0.30;
      frameRoughness = 0.06;
      frameMetalness = 0.95;
      slabRoughness = 0.25;
      slabMetalness = 0.35;
    }

    // Textures
    const wallEffectivePattern = params.wallPattern ?? getFacadeStyleConfig(params.facadeStyle || 'modern').wallPattern;
    const wallTexture = !isXRay ? createWallPatternTexture(wallEffectivePattern, '#' + colors.wall.toString(16).padStart(6, '0')) : null;
    const roofTexture = !isXRay ? createRoofPatternTexture(params?.roofPattern || 'tiles', '#' + colors.roof.toString(16).padStart(6, '0')) : null;

    // Materials
    const slabMaterial = new THREE.MeshStandardMaterial({
      color: colors.slab,
      roughness: slabRoughness,
      metalness: slabMetalness,
      wireframe: effectiveWireframe,
      side: THREE.DoubleSide,
    });

    // Exterior Wall Material (Transparent in X-Ray mode so rooms are visible!)
    const wallMaterial = new THREE.MeshStandardMaterial({
      color: isXRay ? (isLight ? 0x94a3b8 : 0x38bdf8) : wallTexture ? 0xffffff : colors.wall,
      roughness: wallRoughness,
      metalness: wallMetalness,
      map: wallTexture,
      wireframe: effectiveWireframe,
      transparent: isXRay,
      opacity: isXRay ? 0.18 : 1.0,
      depthWrite: !isXRay,
    });

    const roofMaterial = new THREE.MeshStandardMaterial({
      color: roofTexture ? 0xffffff : colors.roof,
      roughness: roofRoughness,
      metalness: roofMetalness,
      map: roofTexture,
      wireframe: effectiveWireframe,
      side: THREE.DoubleSide,
    });

    const woodMaterial = new THREE.MeshStandardMaterial({
      color: colors.woodAccent,
      roughness: woodRoughness,
      metalness: woodMetalness,
      wireframe: effectiveWireframe,
      transparent: isXRay,
      opacity: isXRay ? 0.22 : 1.0,
      depthWrite: !isXRay,
    });

    const columnMaterial = new THREE.MeshStandardMaterial({
      color: colors.column,
      roughness: slabRoughness,
      metalness: slabMetalness,
      wireframe: effectiveWireframe,
      transparent: isXRay,
      opacity: isXRay ? 0.45 : 1.0,
    });

    const isSoftGl = isSoftwareGlRef.current;
    const glassMaterial = isSoftGl
      ? new THREE.MeshStandardMaterial({
          color: new THREE.Color(0xf1f5f9).lerp(new THREE.Color(colors.glass), 0.35),
          emissive: isNightScene ? 0xf59e0b : 0x000000,
          emissiveIntensity: isNightScene ? 0.14 : 0,
          roughness: 0.25,
          metalness: 0.25,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          wireframe: effectiveWireframe,
        })
      : new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(0xf1f5f9).lerp(new THREE.Color(colors.glass), 0.22),
          emissive: isNightScene ? 0xf59e0b : 0x000000,
          emissiveIntensity: isNightScene ? 0.14 : 0,
          // Rough transmission softens the view through the pane and keeps glass reflections.
          transmission: 0.9,
          roughness: 0.68,
          thickness: 0.08,
          clearcoat: 0.2,
          clearcoatRoughness: 0.32,
          wireframe: effectiveWireframe,
        });

    const frameMaterial = new THREE.MeshStandardMaterial({
      color: colors.frame,
      roughness: frameRoughness,
      metalness: frameMetalness
    });

    const antraciteAluminumMat = new THREE.MeshStandardMaterial({
      color: 0x27272a, // RAL 7016 Antrasit profil
      roughness: 0.35,
      metalness: 0.6,
    });

    const cumbaTrimMat = new THREE.MeshStandardMaterial({
      color: 0x78350f, // Sıcak ahşap / kompozit detay
      roughness: 0.55,
    });

    // Interior Partition Walls Material (Solid and crisp!)
    const interiorWallMat = new THREE.MeshStandardMaterial({
      color: isLight ? 0xe2e8f0 : 0xd4d4d8,
      roughness: 0.85,
      metalness: 0.05,
      wireframe: effectiveWireframe,
    });

    const interiorDoorFrameMat = new THREE.MeshStandardMaterial({
      color: 0x854d0e, // Warm wood door frame
      roughness: 0.6,
    });

    // Room Floor Zone Materials
    const salonFloorMat = new THREE.MeshStandardMaterial({
      color: 0xb45309, // Warm Oak parquet
      roughness: 0.6,
    });
    const roomFloorMat = new THREE.MeshStandardMaterial({
      color: 0xd97706, // Natural light maple parquet
      roughness: 0.65,
    });
    const bathFloorMat = new THREE.MeshStandardMaterial({
      color: 0x0f766e, // Teal ceramic tile
      roughness: 0.3,
    });
    const kitchenFloorMat = new THREE.MeshStandardMaterial({
      color: 0x71717a, // Grey porcelain slab
      roughness: 0.4,
    });

    // Furniture Materials
    const sofaMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb, // Royal Blue fabric
      roughness: 0.8,
    });
    const bedMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc, // Crisp white linens
      roughness: 0.7,
    });
    const woodFurnitureMat = new THREE.MeshStandardMaterial({
      color: 0x78350f, // Walnut
      roughness: 0.5,
    });
    const kitchenCounterMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b, // Charcoal quartz countertop
      roughness: 0.25,
      metalness: 0.3,
    });
    const sanitaryMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.1,
      metalness: 0.1,
    });

    // Commercial Shop Materials
    const commercialFloorMat = new THREE.MeshStandardMaterial({
      color: 0x334155, // Polished slate grey terrazzo
      roughness: 0.25,
      metalness: 0.1,
    });
    const shopSignFasciaMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a, // Dark anthracite fascia band
      roughness: 0.3,
      metalness: 0.4,
    });
    const shopSignGlowMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa, // Illuminated LED blue-white sign
    });
    const shopCounterMat = new THREE.MeshStandardMaterial({
      color: 0x475569, // Modern commercial retail desk
      roughness: 0.3,
      metalness: 0.2,
    });
    const shopSpotlightMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a, // Warm yellow ceiling spot
    });
    const soffitMaterial = new THREE.MeshStandardMaterial({
      color: 0x1e293b, // Dark composite soffit under cantilever
      roughness: 0.4,
      metalness: 0.2,
    });
    const downlightMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7, // Warm white downlight
    });

    const lobbyFloorMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.1,
      metalness: 0.15,
    });
    const stairConcreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6, metalness: 0.1 });
    const landingMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.2 });
    const coreShearWallMat = new THREE.MeshStandardMaterial({ color: 0xcfd8dc, roughness: 0.9 });
    const elevatorDoorMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.2 });
    const handrailMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.9, roughness: 0.1 });
    const handleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.12 });
    const stepMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.72, metalness: 0.08 });
    const bsMat = new THREE.MeshStandardMaterial({
      color: 0x52525b,
      roughness: 0.9,
      wireframe: effectiveWireframe,
      transparent: isXRay,
      opacity: isXRay ? 0.24 : 1.0,
      depthWrite: !isXRay,
    });
    const parapetSolidMat = new THREE.MeshStandardMaterial({
      color: isLight ? 0xcbd5e1 : 0x475569,
      roughness: 0.6,
    });
    const elevIndicatorMat = new THREE.MeshBasicMaterial({ color: 0x0284c7 });
    const canopyLedMat = new THREE.MeshBasicMaterial({ color: 0xffedd5 });
    const entrySignMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const balconyEdgeLineMat = new THREE.LineBasicMaterial({ color: colors.frame });
    const accentBandMatCache = new Map<number, THREE.MeshStandardMaterial>();

    // Floor thickness
    const slabThickness = 0.25;
    const colSize = 0.45;
    const totalFloors = N + B;

    // Pre-calculate floor heights and nominal base Y positions (explodeRatio applied on floorGroup.position.y)
    const floorHeights: number[] = [];
    const floorBaseYs: number[] = [];

    // First populate heights
    for (let f = 0; f < totalFloors; f++) {
      const isBasement = f < B;
      const floorIndex = f - B;
      const isShop = !isBasement && floorIndex === 0 && hasGroundFloorShop;
      const fh = isShop ? shopHeight : H;
      floorHeights.push(fh);
    }

    // Calculate nominal baseY relative to ground floor (index B) at Y = 0
    for (let f = 0; f < totalFloors; f++) {
      let heightOffset = 0;
      if (f >= B) {
        for (let i = B; i < f; i++) {
          heightOffset += floorHeights[i];
        }
      } else {
        for (let i = f; i < B; i++) {
          heightOffset -= floorHeights[i];
        }
      }
      floorBaseYs.push(heightOffset);
    }

    // Stable ground-floor polygon bounds so cantilevered upper floors expand outward instead of shifting backward
    const basePolyBounds = isCustomPoly && activePolyPts ? getPolygonBounds(activePolyPts) : null;

    for (let f = 0; f < totalFloors; f++) {
      const isBasement = f < B;
      const floorIndex = f - B; // 0 = Ground floor, 1 = 1st floor...
      const isShopFloor = !isBasement && floorIndex === 0 && hasGroundFloorShop;
      const isTopFloor = f === totalFloors - 1;
      const currentFloorH = floorHeights[f];
      const isVisible =
        selectedFloor === 'all' ||
        (selectedFloor === 'basement' && isBasement) ||
        selectedFloor === floorIndex;

      if (!isVisible) continue;

      const floorGroup = new THREE.Group();
      floorGroup.name = `Floor_${floorIndex}`;
      floorGroup.userData = {
        isFloorGroup: true,
        floorOrderFromGround: floorIndex,
      };
      floorGroup.position.y = floorIndex * (explodeRatioRef.current * 4.5);

      const baseY = floorBaseYs[f];

      // Determine floor dimensions accounting for cantilevers on upper floors
      let floorW = W;
      let floorD = D;
      let floorCenterX = 0;
      let floorCenterZ = 0;

      const isCantileverFloor = !isBasement && floorIndex >= 1 && hasCantilever;
      if (isCantileverFloor) {
        floorW = W + cR + cL;
        floorD = D + cF + cB;
        floorCenterX = (cR - cL) / 2;
        floorCenterZ = (cF - cB) / 2;
      }

      // 1. FLOOR SLAB (Döşeme Betonu)
      let slabGeo: THREE.BufferGeometry;
      let slabMesh: THREE.Mesh;
      const currentFloorPts = (isCustomPoly && activePolyPts)
        ? (isCantileverFloor ? createOffsetPolygon(activePolyPts, (i) => getFacadeCantilever(i)) : activePolyPts)
        : null;

      if (isCustomPoly && currentFloorPts && basePolyBounds) {
        const shape = createShapeFromPolygon(currentFloorPts, basePolyBounds.centerX, basePolyBounds.centerY);

        slabGeo = new THREE.ExtrudeGeometry(shape, { depth: slabThickness, bevelEnabled: false });
        slabMesh = new THREE.Mesh(slabGeo, isShopFloor ? commercialFloorMat : slabMaterial);
        
        slabMesh.rotation.x = Math.PI / 2;
        slabMesh.position.set(0, baseY + slabThickness, 0);
      } else {
        slabGeo = safeBox(floorW, slabThickness, floorD);
        slabMesh = new THREE.Mesh(slabGeo, isShopFloor ? commercialFloorMat : slabMaterial);
        slabMesh.position.set(floorCenterX, baseY + slabThickness / 2, floorCenterZ);
      }
      
      slabMesh.castShadow = true;
      slabMesh.receiveShadow = true;
      floorGroup.add(slabMesh);

      // Under-slab Cantilever Soffit (Konsol Altı Kaplama) on 1st Floor
      if (hasCantilever && floorIndex === 1) {
        if (isCustomPoly && currentFloorPts && basePolyBounds) {
          const cShape = createShapeFromPolygon(currentFloorPts, basePolyBounds.centerX, basePolyBounds.centerY);
          const soffitGeo = new THREE.ExtrudeGeometry(cShape, { depth: 0.08, bevelEnabled: false });
          const soffitMesh = new THREE.Mesh(soffitGeo, soffitMaterial);
          soffitMesh.rotation.x = Math.PI / 2;
          soffitMesh.position.set(0, baseY + 0.04, 0);
          floorGroup.add(soffitMesh);
        } else {
          const soffitGeo = safeBox(floorW, 0.08, floorD);
          const soffitMesh = new THREE.Mesh(soffitGeo, soffitMaterial);
          soffitMesh.position.set(floorCenterX, baseY - 0.04, floorCenterZ);
          floorGroup.add(soffitMesh);

          // Recessed downlights under cantilever overhang
          const dlCount = Math.max(3, Math.floor(floorW / 2.5));
          for (let d = 0; d < dlCount; d++) {
            const dlX = floorCenterX - floorW / 2 + (floorW / (dlCount + 1)) * (d + 1);
            const dlMesh = new THREE.Mesh(
              safeCylinder(0.12, 0.12, 0.04, 12),
              downlightMat
            );
            dlMesh.position.set(dlX, baseY - 0.07, floorCenterZ + floorD / 2 - 0.4);
            floorGroup.add(dlMesh);
          }
        }
      }

      // Ceiling slab (Kat Tablası) if top floor or when floor is isolated (omitted in cutaway so rooms stay open)
      const shouldRenderTopSlab = (isTopFloor && !isCutaway) || (selectedFloor !== 'all' && !isCutaway);
      if (shouldRenderTopSlab) {
        const topSlab = new THREE.Mesh(slabGeo, slabMaterial);
        if (isCustomPoly) {
          topSlab.rotation.x = Math.PI / 2;
          topSlab.position.set(0, baseY + currentFloorH + slabThickness, 0);
        } else {
          topSlab.position.set(floorCenterX, baseY + currentFloorH + slabThickness / 2, floorCenterZ);
        }
        topSlab.castShadow = true;
        floorGroup.add(topSlab);
      }

      const roomHeight = currentFloorH - slabThickness;
      const midY = baseY + slabThickness + roomHeight / 2;

      // 2. COLUMNS (Taşıyıcı Kolonlar)
      const colGeo = safeBox(colSize, roomHeight, colSize);
      if (isCustomPoly && activePolyPts) {
        const bounds = getPolygonBounds(activePolyPts);
        const edges = getPolygonEdges(activePolyPts);
        const nPts = activePolyPts.length;

        // Calculate signed area to know winding direction
        let signedArea = 0;
        for (let i = 0; i < nPts; i++) {
          const j = (i + 1) % nPts;
          signedArea += (activePolyPts[i].x * activePolyPts[j].y - activePolyPts[j].x * activePolyPts[i].y);
        }
        const isCCW = signedArea > 0;

        // A. Corner Structural Columns along true inward angle bisector
        activePolyPts.forEach((p: any, i: number) => {
          const px = p.x - bounds.centerX;
          const pz = p.y - bounds.centerY;

          const pPrev = activePolyPts[(i - 1 + nPts) % nPts];
          const pNext = activePolyPts[(i + 1) % nPts];

          // Edge 1 vector & true inward normal (opposite of outward normal)
          const dx1 = p.x - pPrev.x, dy1 = p.y - pPrev.y;
          const l1 = Math.sqrt(dx1 * dx1 + dy1 * dy1) || 1;
          const inN1X = isCCW ? -dy1 / l1 : dy1 / l1;
          const inN1Z = isCCW ? dx1 / l1 : -dx1 / l1;

          // Edge 2 vector & true inward normal
          const dx2 = pNext.x - p.x, dy2 = pNext.y - p.y;
          const l2 = Math.sqrt(dx2 * dx2 + dy2 * dy2) || 1;
          const inN2X = isCCW ? -dy2 / l2 : dy2 / l2;
          const inN2Z = isCCW ? dx2 / l2 : -dx2 / l2;

          // Bisector vector
          let bisectX = (inN1X + inN2X) / 2;
          let bisectZ = (inN1Z + inN2Z) / 2;
          const bLen = Math.sqrt(bisectX * bisectX + bisectZ * bisectZ) || 1;
          bisectX /= bLen;
          bisectZ /= bLen;

          const projection = Math.abs(bisectX * inN1X + bisectZ * inN1Z);
          const halfSpan = colSize / 2 * Math.max(Math.abs(inN1X) + Math.abs(inN1Z), Math.abs(inN2X) + Math.abs(inN2Z));
          const inset = (halfSpan + 0.015) / Math.max(0.15, projection);
          const colX = px + bisectX * inset;
          const colZ = pz + bisectZ * inset;
          if (!isPointInPolygon(colX + bounds.centerX, colZ + bounds.centerY, activePolyPts)) return;

          const colMesh = new THREE.Mesh(colGeo, columnMaterial);
          colMesh.position.set(colX, midY, colZ);
          colMesh.castShadow = true;
          floorGroup.add(colMesh);
        });

        // B. Internal Structural Skeleton Columns (Inside Polygon)
        const gridStepX = Math.max(4.0, bounds.width / 3);
        const gridStepZ = Math.max(4.0, bounds.depth / 3);
        for (let gx = bounds.minX + gridStepX; gx < bounds.maxX - 1.0; gx += gridStepX) {
          for (let gy = bounds.minY + gridStepZ; gy < bounds.maxY - 1.0; gy += gridStepZ) {
            if (isPointInPolygon(gx, gy, activePolyPts)) {
              let farEnough = true;
              for (const edge of edges) {
                const x1 = edge.start.x, y1 = edge.start.y;
                const x2 = edge.end.x, y2 = edge.end.y;
                const C = x2 - x1, D = y2 - y1;
                const lenSq = C * C + D * D;
                let param = lenSq !== 0 ? ((gx - x1) * C + (gy - y1) * D) / lenSq : -1;
                let xx = param < 0 ? x1 : (param > 1 ? x2 : x1 + param * C);
                let yy = param < 0 ? y1 : (param > 1 ? y2 : y1 + param * D);
                const dist = Math.sqrt((gx - xx) * (gx - xx) + (gy - yy) * (gy - yy));
                if (dist < 1.3) {
                  farEnough = false;
                  break;
                }
              }
              if (farEnough) {
                const colMesh = new THREE.Mesh(colGeo, columnMaterial);
                colMesh.position.set(gx - bounds.centerX, midY, gy - bounds.centerY);
                colMesh.castShadow = true;
                floorGroup.add(colMesh);
              }
            }
          }
        }
      } else {
        // Keep perimeter columns just behind the facade plane.
        const inset = colSize / 2 + 0.015;
        const colX = Math.max(0, floorW / 2 - inset);
        const colZ = Math.max(0, floorD / 2 - inset);
        const colXCoords = [floorCenterX - colX, floorCenterX, floorCenterX + colX];
        const colZCoords = [floorCenterZ - colZ, floorCenterZ, floorCenterZ + colZ];

        colXCoords.forEach((cx) => {
          colZCoords.forEach((cz) => {
            const colMesh = new THREE.Mesh(colGeo, columnMaterial);
            colMesh.position.set(cx, midY, cz);
            colMesh.castShadow = true;
            floorGroup.add(colMesh);
          });
        });
      }

      // 3. CORE: STAIRCASE & ELEVATOR SHAFT (Merdiven ve Asansör Çekirdeği)
      let coreCenterX = 0;
      let coreCenterZ = 0;
      const bounds = isCustomPoly && activePolyPts ? getPolygonBounds(activePolyPts) : null;

      if (isCustomPoly && activePolyPts && bounds) {
        const centroid = getPolygonCentroid(activePolyPts);
        if (isPointInPolygon(centroid.x, centroid.y, activePolyPts)) {
          coreCenterX = centroid.x - bounds.centerX;
          coreCenterZ = centroid.y - bounds.centerY;
        }
      }

      if (params.coreOffsetX !== undefined && !isNaN(params.coreOffsetX)) {
        coreCenterX += params.coreOffsetX;
      }
      if (params.coreOffsetY !== undefined && !isNaN(params.coreOffsetY)) {
        coreCenterZ += params.coreOffsetY;
      }

      // Shift core and scale dynamically to NEVER overflow building footprint limits!
      let safeCoreCenterX = coreCenterX;
      let safeCoreCenterZ = coreCenterZ;
      let safeSW = sW;
      let safeSD = sD;
      let safeEW = eW;
      let safeED = eD;
      let safeHallDist = 1.2;

      const minSW = 1.5;
      const minSD = 3.2;
      const minEW = 1.0;
      const minED = 1.0;
      const minHall = 0.8;

      const buildingCentroidX = isCustomPoly && activePolyPts && bounds ? (getPolygonCentroid(activePolyPts).x - bounds.centerX) : 0;
      const buildingCentroidZ = isCustomPoly && activePolyPts && bounds ? (getPolygonCentroid(activePolyPts).y - bounds.centerY) : floorCenterZ;

      const elevCountTarget = Math.max(0, Math.min(3, params.elevatorCount ?? 1));
      const interiorBounds = getRectangularInteriorBounds(floorW, floorD, floorCenterX, floorCenterZ, 0.24);

      // Iteratively shrink core and shift towards building centroid if it overflows
      for (let scaleIter = 0; scaleIter < 16; scaleIter++) {
        const elevSpanX = elevCountTarget > 0
          ? 0.3 + elevCountTarget * safeEW * 1.15 + 0.25
          : 0.2;
        const minX = safeCoreCenterX - safeSW / 2 - 0.25;
        const maxX = safeCoreCenterX + safeSW / 2 + elevSpanX;
        const minZ = safeCoreCenterZ - Math.max(safeSD, safeED) / 2 - safeHallDist;
        const maxZ = safeCoreCenterZ + Math.max(safeSD, safeED) / 2 + safeHallDist;

        // Check 4 corners of bounds
        const c1 = isPointInsideFootprint(minX, minZ, isCustomPoly, activePolyPts, bounds, floorW, floorD, floorCenterX, floorCenterZ, 0.24);
        const c2 = isPointInsideFootprint(maxX, minZ, isCustomPoly, activePolyPts, bounds, floorW, floorD, floorCenterX, floorCenterZ, 0.24);
        const c3 = isPointInsideFootprint(minX, maxZ, isCustomPoly, activePolyPts, bounds, floorW, floorD, floorCenterX, floorCenterZ, 0.24);
        const c4 = isPointInsideFootprint(maxX, maxZ, isCustomPoly, activePolyPts, bounds, floorW, floorD, floorCenterX, floorCenterZ, 0.24);

        if (c1 && c2 && c3 && c4) {
          break; // Fitting perfectly!
        }

        // Shift towards safe centroid
        safeCoreCenterX = safeCoreCenterX * 0.72 + buildingCentroidX * 0.28;
        safeCoreCenterZ = safeCoreCenterZ * 0.72 + buildingCentroidZ * 0.28;

        // Shrink dimensions safely
        safeSW = Math.max(minSW, safeSW * 0.88);
        safeSD = Math.max(minSD, safeSD * 0.88);
        safeEW = Math.max(minEW, safeEW * 0.88);
        safeED = Math.max(minED, safeED * 0.88);
        safeHallDist = Math.max(minHall, safeHallDist * 0.88);
      }

      // 4. INTERIOR ROOMS & PARTITION WALLS (İç Mekan & Bölmeler)
      if (isShopFloor) {
        // COMMERCIAL SHOP INTERIOR (ZEMİN KAT TİCARİ MAĞAZA / DÜKKAN İÇİ)
        if (!isCustomPoly) {
          const shopFloorGeo = safeBox(Math.max(0.4, floorW - 0.48), 0.02, Math.max(0.4, floorD - 0.48));
          const shopFloorMesh = new THREE.Mesh(shopFloorGeo, commercialFloorMat);
          shopFloorMesh.position.set(floorCenterX, baseY + slabThickness + 0.01, floorCenterZ);
          floorGroup.add(shopFloorMesh);
        }

        // Commercial partition if shopCount > 1
        if (shopCount > 1 && !isCustomPoly) {
          const divThick = 0.2;
          const divLen = Math.max(0.5, floorD - 1.2);
          const divGeo = safeBox(divThick, roomHeight, divLen);
          const divMesh = new THREE.Mesh(divGeo, interiorWallMat);
          divMesh.position.set(floorCenterX, midY, floorCenterZ);
          divMesh.castShadow = true;
          floorGroup.add(divMesh);
        }

        // Retail Checkout Counters / Reception Desks
        const activeShops = Math.min(2, shopCount);
        for (let s = 0; s < activeShops; s++) {
          const sSign = activeShops === 1 ? 0 : s === 0 ? -1 : 1;
          const deskX = floorCenterX + sSign * (floorW * 0.25);
          const deskZ = floorCenterZ - floorD * 0.15;
          const counterW = Math.min(2.4, Math.max(0.8, floorW * 0.28));

          if (isCustomPoly && activePolyPts && basePolyBounds) {
            if (!isPointInsideFootprint(deskX, deskZ, true, activePolyPts, basePolyBounds, floorW, floorD, floorCenterX, floorCenterZ, counterW / 2 + 0.25)) {
              continue;
            }
          } else if (!isRectInsideBounds2D(deskX, deskZ, counterW + 0.2, 1.1, interiorBounds)) {
            continue;
          }

          // Counter
          const counterGeo = safeBox(counterW, 1.1, 0.9);
          const counterMesh = new THREE.Mesh(counterGeo, shopCounterMat);
          counterMesh.position.set(deskX, baseY + slabThickness + 0.55, deskZ);
          counterMesh.castShadow = true;
          floorGroup.add(counterMesh);

          // POS display
          const posGeo = safeBox(0.4, 0.35, 0.1);
          const posMesh = new THREE.Mesh(posGeo, frameMaterial);
          posMesh.position.set(deskX, baseY + slabThickness + 1.28, deskZ);
          floorGroup.add(posMesh);

          // Display Islands in Showroom
          const islandZ = floorCenterZ + floorD * 0.12;
          const islandW = Math.min(1.6, Math.max(0.7, floorW * 0.2));
          if (isCustomPoly || isRectInsideBounds2D(deskX, islandZ, islandW + 0.2, 1.3, interiorBounds)) {
            const islandGeo = safeBox(islandW, 0.8, 1.2);
            const islandMesh = new THREE.Mesh(islandGeo, woodFurnitureMat);
            islandMesh.position.set(deskX, baseY + slabThickness + 0.4, islandZ);
            islandMesh.castShadow = true;
            floorGroup.add(islandMesh);
          }

          // Ceiling Track Lighting
          const trackW = Math.min(floorW * 0.32, Math.max(0.8, interiorBounds.maxX - interiorBounds.minX - 0.6));
          const trackGeo = safeBox(trackW, 0.08, 0.08);
          const trackMesh = new THREE.Mesh(trackGeo, frameMaterial);
          trackMesh.position.set(deskX, baseY + currentFloorH - 0.2, floorCenterZ);
          floorGroup.add(trackMesh);

          for (let sp = -1; sp <= 1; sp++) {
            const spotX = deskX + sp * Math.min(0.9, trackW * 0.35);
            if (!isCustomPoly && (spotX < interiorBounds.minX + 0.15 || spotX > interiorBounds.maxX - 0.15)) continue;
            const spotMesh = new THREE.Mesh(
              safeCylinder(0.08, 0.12, 0.15, 8),
              shopSpotlightMat
            );
            spotMesh.position.set(spotX, baseY + currentFloorH - 0.3, floorCenterZ);
            floorGroup.add(spotMesh);
          }
        }
      } else if (!isBasement) {
        const intWallThick = 0.12;
        const intWallH = isCutaway ? Math.max(1.05, roomHeight * 0.72) : roomHeight;
        const floorFinishY = baseY + slabThickness + 0.02;

        // Helper to clamp any rectangular room finish slab strictly inside exterior walls
        const addClampedFloorFinish = (
          cx: number,
          cz: number,
          w: number,
          d: number,
          mat: THREE.Material,
          yPos: number = floorFinishY
        ) => {
          if (isCustomPoly) return;
          const clamped = clampInteriorRect2D(cx, cz, w, d, interiorBounds, 0.3);
          if (!clamped) return;
          const mesh = new THREE.Mesh(safeBox(clamped.width, 0.02, clamped.depth), mat);
          mesh.position.set(clamped.x, yPos, clamped.z);
          mesh.receiveShadow = true;
          floorGroup.add(mesh);
        };

        const addInterior = (obj: THREE.Object3D, lx: number, lz: number, halfW: number = 0.6, halfD: number = 0.6) => {
          const targetX = isCustomPoly ? lx : floorCenterX + lx;
          const targetZ = isCustomPoly ? lz : floorCenterZ + lz;
          if (isCustomPoly && activePolyPts && basePolyBounds) {
            const margin = Math.max(halfW, halfD) + 0.22;
            if (!isPointInsideFootprint(targetX, targetZ, true, activePolyPts, basePolyBounds, floorW, floorD, floorCenterX, floorCenterZ, margin)) {
              return;
            }
          } else {
            if (!isRectInsideBounds2D(targetX, targetZ, halfW * 2, halfD * 2, interiorBounds)) {
              return;
            }
          }
          obj.position.x = targetX;
          obj.position.z = targetZ;
          floorGroup.add(obj);
        };

        if (isCustomPoly && currentFloorPts && basePolyBounds) {
          const insetFinishPts = insetPolygon2D(currentFloorPts, 0.24);
          const shape = createShapeFromPolygon(insetFinishPts, basePolyBounds.centerX, basePolyBounds.centerY);
          const finishGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
          const finishMesh = new THREE.Mesh(finishGeo, salonFloorMat);
          finishMesh.rotation.x = Math.PI / 2;
          finishMesh.position.set(0, floorFinishY + 0.01, 0);
          finishMesh.receiveShadow = true;
          floorGroup.add(finishMesh);
        } else if (!isCustomPoly) {
          addClampedFloorFinish(floorCenterX, floorCenterZ, Math.max(0.4, floorW - 0.48), Math.max(0.4, floorD - 0.48), salonFloorMat, floorFinishY + 0.01);
        }

        // Function to create a wall segment with an optional door opening
        const createWallWithDoor = (
          length: number,
          isAlongX: boolean,
          centerX: number,
          centerZ: number,
          hasDoor: boolean = false,
          doorOffset: number = 0
        ) => {
          let x1 = isAlongX ? (centerX - length / 2) : centerX;
          let z1 = isAlongX ? centerZ : (centerZ - length / 2);
          let x2 = isAlongX ? (centerX + length / 2) : centerX;
          let z2 = isAlongX ? centerZ : (centerZ + length / 2);

          // Skip partition walls that lie completely outside the floor's perpendicular interior bounds
          if (!isCustomPoly) {
            if (isAlongX && (centerZ < interiorBounds.minZ + 0.08 || centerZ > interiorBounds.maxZ - 0.08)) return;
            if (!isAlongX && (centerX < interiorBounds.minX + 0.08 || centerX > interiorBounds.maxX - 0.08)) return;
            if (isAlongX) {
              x1 = Math.max(interiorBounds.minX, Math.min(interiorBounds.maxX, x1));
              x2 = Math.max(interiorBounds.minX, Math.min(interiorBounds.maxX, x2));
            } else {
              z1 = Math.max(interiorBounds.minZ, Math.min(interiorBounds.maxZ, z1));
              z2 = Math.max(interiorBounds.minZ, Math.min(interiorBounds.maxZ, z2));
            }
          }

          const p1Safe = getSafePoint(x1, z1, buildingCentroidX, buildingCentroidZ, isCustomPoly, activePolyPts, bounds, floorW, floorD, floorCenterX, floorCenterZ, 0.24);
          const p2Safe = getSafePoint(x2, z2, buildingCentroidX, buildingCentroidZ, isCustomPoly, activePolyPts, bounds, floorW, floorD, floorCenterX, floorCenterZ, 0.24);

          // Re-calculate actual safe length and center
          const newCenterX = (p1Safe.x + p2Safe.x) / 2;
          const newCenterZ = (p1Safe.z + p2Safe.z) / 2;
          const newLength = Math.sqrt((p1Safe.x - p2Safe.x) ** 2 + (p1Safe.z - p2Safe.z) ** 2);

          if (newLength < 0.2) {
            return; // Too small/outside to render
          }

          if (!hasDoor) {
            const wGeo = isAlongX
              ? safeBox(newLength, intWallH, intWallThick)
              : safeBox(intWallThick, intWallH, newLength);
            const wMesh = new THREE.Mesh(wGeo, interiorWallMat);
            wMesh.position.set(newCenterX, midY, newCenterZ);
            wMesh.castShadow = true;
            wMesh.receiveShadow = true;
            floorGroup.add(wMesh);
            return;
          }

          // Wall with 0.9m wide x 2.1m high doorway
          const doorW = 0.9;
          const doorH = Math.min(2.1, intWallH * 0.85);
          const leftLen = Math.max(0.2, (newLength - doorW) / 2 + doorOffset);
          const rightLen = Math.max(0.2, newLength - doorW - leftLen);

          // Left wall chunk
          if (isAlongX) {
            const leftGeo = safeBox(leftLen, intWallH, intWallThick);
            const leftM = new THREE.Mesh(leftGeo, interiorWallMat);
            leftM.position.set(newCenterX - newLength / 2 + leftLen / 2, midY, newCenterZ);
            floorGroup.add(leftM);

            const rightGeo = safeBox(rightLen, intWallH, intWallThick);
            const rightM = new THREE.Mesh(rightGeo, interiorWallMat);
            rightM.position.set(newCenterX + newLength / 2 - rightLen / 2, midY, newCenterZ);
            floorGroup.add(rightM);

            // Lintel over door
            const lintelH = intWallH - doorH;
            if (lintelH > 0.05) {
              const lintelGeo = safeBox(doorW, lintelH, intWallThick);
              const lintelM = new THREE.Mesh(lintelGeo, interiorWallMat);
              lintelM.position.set(
                newCenterX - newLength / 2 + leftLen + doorW / 2,
                baseY + slabThickness + doorH + lintelH / 2,
                newCenterZ
              );
              floorGroup.add(lintelM);
            }
          } else {
            const leftGeo = safeBox(intWallThick, intWallH, leftLen);
            const leftM = new THREE.Mesh(leftGeo, interiorWallMat);
            leftM.position.set(newCenterX, midY, newCenterZ - newLength / 2 + leftLen / 2);
            floorGroup.add(leftM);

            const rightGeo = safeBox(intWallThick, intWallH, rightLen);
            const rightM = new THREE.Mesh(rightGeo, interiorWallMat);
            rightM.position.set(newCenterX, midY, newCenterZ + newLength / 2 - rightLen / 2);
            floorGroup.add(rightM);

            const lintelH = intWallH - doorH;
            if (lintelH > 0.05) {
              const lintelGeo = safeBox(intWallThick, lintelH, doorW);
              const lintelM = new THREE.Mesh(lintelGeo, interiorWallMat);
              lintelM.position.set(
                newCenterX,
                baseY + slabThickness + doorH + lintelH / 2,
                newCenterZ - newLength / 2 + leftLen + doorW / 2
              );
              floorGroup.add(lintelM);
            }
          }
        };

        // Layout the apartments dynamically based on flatsPerFloor:
        const coreHallDistZ = safeSD / 2 + safeHallDist;
        const isGroundFloor = floorIndex === 0;

        if (isGroundFloor && !isShopFloor) {
          // ================= LOBBY & GROUND FLOOR ENTRANCE (Giriş Holü, Rüzgarlık, Posta Kutuları) =================
          const mainEntranceIdx = params.mainEntranceFacadeIndex || 0;
          const lobbyDepthReq = Math.max(1.2, Math.min(D * 0.65, params.entranceLobbyDepth || 4.0));

          let entWallX = floorCenterX;
          let entWallZ = floorCenterZ + floorD / 2;
          let entRotY = 0;
          let entLen = floorW;

          if (isCustomPoly && activePolyPts && bounds) {
            const polyBasis = computePolygonEdgeBasis(activePolyPts, bounds.centerX, bounds.centerY);
            const entEdge = polyBasis.edges[mainEntranceIdx % polyBasis.edges.length] || polyBasis.edges[0];
            if (entEdge) {
              entWallX = entEdge.midX;
              entWallZ = entEdge.midZ;
              entRotY = entEdge.rotationY;
              entLen = entEdge.length;
            }
          } else {
            const rectIdx = ((mainEntranceIdx % 4) + 4) % 4;
            if (rectIdx === 0) {
              entWallX = floorCenterX;
              entWallZ = floorCenterZ + floorD / 2;
              entRotY = 0;
              entLen = floorW;
            } else if (rectIdx === 1) {
              entWallX = floorCenterX + floorW / 2;
              entWallZ = floorCenterZ;
              entRotY = Math.PI / 2;
              entLen = floorD;
            } else if (rectIdx === 2) {
              entWallX = floorCenterX;
              entWallZ = floorCenterZ - floorD / 2;
              entRotY = Math.PI;
              entLen = floorW;
            } else {
              entWallX = floorCenterX - floorW / 2;
              entWallZ = floorCenterZ;
              entRotY = -Math.PI / 2;
              entLen = floorD;
            }
          }

          if (entLen >= 1.5) {
            const lobbyW = Math.max(1.2, Math.min(entLen - 0.5, floorW * 0.65, params.entranceLobbyWidth || 3.2));
            const entDoor = computeDoorWallPiers(entLen, params.entranceDoorWidth || 2.2, params.entranceOffset || 0);
            const maxLocalShift = Math.max(0, (entLen - lobbyW) / 2 - 0.25);
            const localDoorX = Math.max(-maxLocalShift, Math.min(maxLocalShift, entDoor.doorOffsetX));

            const sinR = Math.sin(entRotY);
            const cosR = Math.cos(entRotY);
            const toWorldXZ = (lx: number, lz: number) => ({
              wx: entWallX + lx * cosR + lz * sinR,
              wz: entWallZ - lx * sinR + lz * cosR,
            });

            const coreRadiusX = safeSW / 2 + (elevCountTarget > 0 ? safeEW + 0.45 : 0.25);
            const coreRadiusZ = Math.max(safeSD, safeED) / 2 + 0.25;
            let actualDepth = 0;
            const stepDepth = 0.25;
            for (let dTry = 0.7; dTry <= lobbyDepthReq; dTry += stepDepth) {
              const probeZ = -(0.25 + dTry);
              const leftProbe = toWorldXZ(localDoorX - lobbyW / 2 + 0.1, probeZ);
              const midProbe = toWorldXZ(localDoorX, probeZ);
              const rightProbe = toWorldXZ(localDoorX + lobbyW / 2 - 0.1, probeZ);

              const insideFootprint =
                isPointInsideFootprint(leftProbe.wx, leftProbe.wz, isCustomPoly, activePolyPts, bounds, floorW, floorD, floorCenterX, floorCenterZ, 0.24) &&
                isPointInsideFootprint(midProbe.wx, midProbe.wz, isCustomPoly, activePolyPts, bounds, floorW, floorD, floorCenterX, floorCenterZ, 0.24) &&
                isPointInsideFootprint(rightProbe.wx, rightProbe.wz, isCustomPoly, activePolyPts, bounds, floorW, floorD, floorCenterX, floorCenterZ, 0.24);

              const hitsCore =
                Math.abs(midProbe.wx - safeCoreCenterX) < coreRadiusX &&
                Math.abs(midProbe.wz - safeCoreCenterZ) < coreRadiusZ;

              if (!insideFootprint || hitsCore) break;
              actualDepth = dTry;
            }

            if (actualDepth >= 0.85) {
              const lobbyGroup = new THREE.Group();
              lobbyGroup.position.set(entWallX, 0, entWallZ);
              lobbyGroup.rotation.y = entRotY;
              floorGroup.add(lobbyGroup);

              const centerLocalZ = -0.25 - actualDepth / 2;
              const finishMesh = new THREE.Mesh(safeBox(lobbyW, 0.02, actualDepth), lobbyFloorMat);
              finishMesh.position.set(localDoorX, floorFinishY + 0.015, centerLocalZ);
              finishMesh.receiveShadow = true;
              lobbyGroup.add(finishMesh);

              for (const sideSign of [-1, 1]) {
                const sideWall = new THREE.Mesh(safeBox(intWallThick, intWallH, actualDepth), interiorWallMat);
                sideWall.position.set(localDoorX + sideSign * (lobbyW / 2), midY, centerLocalZ);
                sideWall.castShadow = true;
                sideWall.receiveShadow = true;
                lobbyGroup.add(sideWall);
              }

              if (actualDepth >= 1.55) {
                const windbreakZ = -0.25 - Math.min(1.6, actualDepth * 0.48);
                const windbreakW = Math.max(0.6, lobbyW - 0.16);
                const windbreakMesh = new THREE.Mesh(safeBox(windbreakW, roomHeight * 0.9, 0.08), glassMaterial);
                windbreakMesh.position.set(localDoorX, midY, windbreakZ);
                lobbyGroup.add(windbreakMesh);
              }

              const mbDepth = Math.min(1.4, actualDepth * 0.55);
              if (mbDepth >= 0.4) {
                const mbMesh = new THREE.Mesh(safeBox(0.2, 1.2, mbDepth), woodFurnitureMat);
                mbMesh.position.set(localDoorX - lobbyW / 2 + 0.14, baseY + slabThickness + 0.9, centerLocalZ);
                lobbyGroup.add(mbMesh);
              }
            }
          }

          // Connecting general circulation walls (kat holü) so everything is enclosed properly
          createWallWithDoor(W * 0.85, true, safeCoreCenterX, safeCoreCenterZ + coreHallDistZ, true, 0);
          createWallWithDoor(W * 0.85, true, safeCoreCenterX, safeCoreCenterZ - coreHallDistZ, true, 0);


        } else if (flatsPerFloor === 1) {
          // ================= SINGLE FLAT (Tam Kat Lüks Rezidans) =================
          createWallWithDoor(floorW * 0.85, true, floorCenterX, safeCoreCenterZ + coreHallDistZ, true, 0);
          createWallWithDoor(floorW * 0.85, true, floorCenterX, safeCoreCenterZ - coreHallDistZ, true, 0);

          const grandSalonW = floorW * 0.86;
          const grandSalonD = floorD * 0.36;
          addClampedFloorFinish(floorCenterX, floorCenterZ + floorD * 0.27, grandSalonW, grandSalonD, salonFloorMat, floorFinishY + 0.015);

          const rearRoomD = floorD * 0.32;
          createWallWithDoor(floorW * 0.42, true, floorCenterX - floorW * 0.25, floorCenterZ - floorD * 0.2, true, 0);
          createWallWithDoor(floorW * 0.42, true, floorCenterX + floorW * 0.25, floorCenterZ - floorD * 0.2, true, 0);

          addClampedFloorFinish(floorCenterX - floorW * 0.25, floorCenterZ - floorD * 0.29, floorW * 0.38, rearRoomD * 0.82, roomFloorMat, floorFinishY + 0.015);
          addClampedFloorFinish(floorCenterX + floorW * 0.25, floorCenterZ - floorD * 0.29, floorW * 0.38, rearRoomD * 0.82, roomFloorMat, floorFinishY + 0.015);

          // Clamped bathroom zones inside available space behind the core (never protruding outside corners!)
          const availRearBathD = Math.max(0, (safeCoreCenterZ - coreHallDistZ) - interiorBounds.minZ - 0.15);
          const bathD = Math.min(2.0, availRearBathD);
          if (bathD >= 0.85) {
            const bathCenterZ = (safeCoreCenterZ - coreHallDistZ) - bathD / 2;
            const leftBathAvailW = Math.max(0, (safeCoreCenterX - safeSW / 2 - 0.1) - interiorBounds.minX);
            const leftBathW = Math.min(2.0, leftBathAvailW);
            if (leftBathW >= 0.85) {
              const leftBathCenterX = (safeCoreCenterX - safeSW / 2 - 0.1) - leftBathW / 2;
              createWallWithDoor(bathD, false, safeCoreCenterX - safeSW / 2 - 0.1, bathCenterZ, true, 0);
              createWallWithDoor(leftBathW, true, leftBathCenterX, bathCenterZ - bathD / 2, false);
              addClampedFloorFinish(leftBathCenterX, bathCenterZ, leftBathW * 0.9, bathD * 0.9, bathFloorMat, floorFinishY + 0.018);
            }

            const rightCoreEdgeX = safeCoreCenterX + safeSW / 2 + (elevCountTarget > 0 ? safeEW + 0.35 : 0.1);
            const rightBathAvailW = Math.max(0, interiorBounds.maxX - rightCoreEdgeX);
            const rightBathW = Math.min(2.0, rightBathAvailW);
            if (rightBathW >= 0.85) {
              const rightBathCenterX = rightCoreEdgeX + rightBathW / 2;
              createWallWithDoor(bathD, false, rightCoreEdgeX, bathCenterZ, true, 0);
              createWallWithDoor(rightBathW, true, rightBathCenterX, bathCenterZ - bathD / 2, false);
              addClampedFloorFinish(rightBathCenterX, bathCenterZ, rightBathW * 0.9, bathD * 0.9, bathFloorMat, floorFinishY + 0.018);
            }
          }

          if (showFurniture) {
            const sofaMain = new THREE.Mesh(safeBox(3.0, 0.55, 0.95), sofaMat);
            sofaMain.position.y = floorFinishY + 0.28;
            addInterior(sofaMain, -W * 0.18, D * 0.32, 1.55, 0.52);

            const table = new THREE.Mesh(safeBox(1.5, 0.38, 0.8), woodFurnitureMat);
            table.position.y = floorFinishY + 0.19;
            addInterior(table, -W * 0.18, D * 0.23, 0.8, 0.45);

            const dining = new THREE.Mesh(safeBox(2.0, 0.75, 0.95), woodFurnitureMat);
            dining.position.y = floorFinishY + 0.38;
            addInterior(dining, W * 0.22, D * 0.3, 1.05, 0.52);

            const islandKitchen = new THREE.Mesh(safeBox(2.8, 0.88, 0.75), kitchenCounterMat);
            islandKitchen.position.y = floorFinishY + 0.44;
            addInterior(islandKitchen, W * 0.22, D * 0.18, 1.45, 0.42);

            const bed1 = new THREE.Mesh(safeBox(1.9, 0.45, 2.1), bedMat);
            bed1.position.y = floorFinishY + 0.23;
            addInterior(bed1, -W * 0.28, -D * 0.3, 1.0, 1.1);

            const bed2 = new THREE.Mesh(safeBox(1.9, 0.45, 2.1), bedMat);
            bed2.position.y = floorFinishY + 0.23;
            addInterior(bed2, W * 0.28, -D * 0.3, 1.0, 1.1);
          }
        } else if (flatsPerFloor === 2) {
          // ================= 2 FLATS (Dual Symmetrical Flats) =================
          createWallWithDoor(floorW * 0.85, true, floorCenterX, safeCoreCenterZ + coreHallDistZ, true, -floorW * 0.2);
          createWallWithDoor(floorW * 0.85, true, floorCenterX, safeCoreCenterZ - coreHallDistZ, true, floorW * 0.2);

          const frontDividingLen = Math.max(0.2, (floorCenterZ + floorD / 2) - (safeCoreCenterZ + coreHallDistZ));
          createWallWithDoor(frontDividingLen, false, floorCenterX, (safeCoreCenterZ + coreHallDistZ + floorCenterZ + floorD / 2) / 2, false);
          const backDividingLen = Math.max(0.2, (safeCoreCenterZ - coreHallDistZ) - (floorCenterZ - floorD / 2));
          createWallWithDoor(backDividingLen, false, floorCenterX, (floorCenterZ - floorD / 2 + safeCoreCenterZ - coreHallDistZ) / 2, false);

          const leftSalonWidth = floorW * 0.44;
          const salonDepth = floorD * 0.36;
          createWallWithDoor(leftSalonWidth * 0.8, true, floorCenterX - floorW * 0.25, floorCenterZ + floorD * 0.15, true, 0.4);
          createWallWithDoor(salonDepth * 0.7, false, floorCenterX - floorW * 0.28, floorCenterZ + floorD * 0.3, true, -0.2);

          const rightSalonWidth = floorW * 0.44;
          createWallWithDoor(rightSalonWidth * 0.8, true, floorCenterX + floorW * 0.25, floorCenterZ + floorD * 0.15, true, -0.4);
          createWallWithDoor(salonDepth * 0.7, false, floorCenterX + floorW * 0.28, floorCenterZ + floorD * 0.3, true, 0.2);

          const rearRoomDepth = floorD * 0.32;
          createWallWithDoor(floorW * 0.4, true, floorCenterX - floorW * 0.25, floorCenterZ - floorD * 0.2, true, 0);
          createWallWithDoor(floorW * 0.4, true, floorCenterX + floorW * 0.25, floorCenterZ - floorD * 0.2, true, 0);

          const availRearBathD = Math.max(0, (safeCoreCenterZ - coreHallDistZ) - interiorBounds.minZ - 0.15);
          const bathD = Math.min(2.0, availRearBathD);
          if (bathD >= 0.85) {
            const bathCenterZ = (safeCoreCenterZ - coreHallDistZ) - bathD / 2;
            const leftBathW = Math.min(2.0, Math.max(0, (safeCoreCenterX - safeSW / 2 - 0.1) - interiorBounds.minX));
            if (leftBathW >= 0.85) {
              createWallWithDoor(bathD, false, safeCoreCenterX - safeSW / 2 - 0.1, bathCenterZ, true, 0);
              createWallWithDoor(leftBathW, true, (safeCoreCenterX - safeSW / 2 - 0.1) - leftBathW / 2, bathCenterZ - bathD / 2, false);
            }
            const rightCoreEdgeX = safeCoreCenterX + safeSW / 2 + (elevCountTarget > 0 ? safeEW + 0.35 : 0.1);
            const rightBathW = Math.min(2.0, Math.max(0, interiorBounds.maxX - rightCoreEdgeX));
            if (rightBathW >= 0.85) {
              createWallWithDoor(bathD, false, rightCoreEdgeX, bathCenterZ, true, 0);
              createWallWithDoor(rightBathW, true, rightCoreEdgeX + rightBathW / 2, bathCenterZ - bathD / 2, false);
            }
          }

          addClampedFloorFinish(floorCenterX - floorW * 0.24, floorCenterZ + floorD * 0.28, leftSalonWidth * 0.88, salonDepth * 0.82, salonFloorMat, floorFinishY + 0.015);
          addClampedFloorFinish(floorCenterX + floorW * 0.24, floorCenterZ + floorD * 0.28, rightSalonWidth * 0.88, salonDepth * 0.82, salonFloorMat, floorFinishY + 0.015);
          addClampedFloorFinish(floorCenterX - floorW * 0.25, floorCenterZ - floorD * 0.29, floorW * 0.38, rearRoomDepth * 0.8, roomFloorMat, floorFinishY + 0.015);
          addClampedFloorFinish(floorCenterX + floorW * 0.25, floorCenterZ - floorD * 0.29, floorW * 0.38, rearRoomDepth * 0.8, roomFloorMat, floorFinishY + 0.015);

          if (showFurniture) {
            const sofaMainGeo = safeBox(2.2, 0.55, 0.85);
            const sofaLeft = new THREE.Mesh(sofaMainGeo, sofaMat);
            sofaLeft.position.y = floorFinishY + 0.28;
            addInterior(sofaLeft, -W * 0.26, D * 0.34, 1.15, 0.48);

            const sofaRight = new THREE.Mesh(sofaMainGeo, sofaMat);
            sofaRight.position.y = floorFinishY + 0.28;
            addInterior(sofaRight, W * 0.26, D * 0.34, 1.15, 0.48);

            const tableGeo = safeBox(1.2, 0.38, 0.7);
            const tableLeft = new THREE.Mesh(tableGeo, woodFurnitureMat);
            tableLeft.position.y = floorFinishY + 0.19;
            addInterior(tableLeft, -W * 0.24, D * 0.25, 0.65, 0.4);

            const tableRight = new THREE.Mesh(tableGeo, woodFurnitureMat);
            tableRight.position.y = floorFinishY + 0.19;
            addInterior(tableRight, W * 0.24, D * 0.25, 0.65, 0.4);

            const bedBaseGeo = safeBox(1.8, 0.45, 2.0);
            const bedLeft = new THREE.Mesh(bedBaseGeo, bedMat);
            bedLeft.position.y = floorFinishY + 0.23;
            addInterior(bedLeft, -W * 0.26, -D * 0.3, 0.95, 1.05);

            const bedRight = new THREE.Mesh(bedBaseGeo, bedMat);
            bedRight.position.y = floorFinishY + 0.23;
            addInterior(bedRight, W * 0.26, -D * 0.3, 0.95, 1.05);
          }
        } else if (flatsPerFloor === 3) {
          // ================= 3 FLATS (Front-Left, Front-Right, Rear-Garden) =================
          createWallWithDoor(floorW * 0.85, true, floorCenterX, safeCoreCenterZ + coreHallDistZ, true, -floorW * 0.2);
          createWallWithDoor(floorW * 0.85, true, floorCenterX, safeCoreCenterZ - coreHallDistZ, true, floorW * 0.2);

          const frontDivLen = Math.max(0.2, (floorCenterZ + floorD / 2) - (safeCoreCenterZ + coreHallDistZ));
          createWallWithDoor(frontDivLen, false, floorCenterX, (safeCoreCenterZ + coreHallDistZ + floorCenterZ + floorD / 2) / 2, false);

          addClampedFloorFinish(floorCenterX, floorCenterZ - floorD * 0.29, floorW * 0.84, floorD * 0.34, salonFloorMat, floorFinishY + 0.015);
          addClampedFloorFinish(floorCenterX - floorW * 0.24, floorCenterZ + floorD * 0.29, floorW * 0.4, floorD * 0.34, salonFloorMat, floorFinishY + 0.015);
          addClampedFloorFinish(floorCenterX + floorW * 0.24, floorCenterZ + floorD * 0.29, floorW * 0.4, floorD * 0.34, salonFloorMat, floorFinishY + 0.015);

          if (showFurniture) {
            const sL = new THREE.Mesh(safeBox(2.0, 0.5, 0.8), sofaMat);
            sL.position.y = floorFinishY + 0.25;
            addInterior(sL, -W * 0.24, D * 0.33, 1.05, 0.45);

            const sR = new THREE.Mesh(safeBox(2.0, 0.5, 0.8), sofaMat);
            sR.position.y = floorFinishY + 0.25;
            addInterior(sR, W * 0.24, D * 0.33, 1.05, 0.45);

            const sRear = new THREE.Mesh(safeBox(2.2, 0.5, 0.8), sofaMat);
            sRear.position.y = floorFinishY + 0.25;
            addInterior(sRear, -W * 0.2, -D * 0.31, 1.15, 0.45);

            const bedRear = new THREE.Mesh(safeBox(1.8, 0.45, 1.9), bedMat);
            bedRear.position.y = floorFinishY + 0.23;
            addInterior(bedRear, W * 0.22, -D * 0.31, 0.95, 1.0);
          }
        } else {
          // ================= 4 FLATS (4 Quadrants: FL, FR, RL, RR) =================
          createWallWithDoor(floorW * 0.85, true, floorCenterX, safeCoreCenterZ + coreHallDistZ, true, -floorW * 0.2);
          createWallWithDoor(floorW * 0.85, true, floorCenterX, safeCoreCenterZ - coreHallDistZ, true, floorW * 0.2);

          const frontDivLen = Math.max(0.2, (floorCenterZ + floorD / 2) - (safeCoreCenterZ + coreHallDistZ));
          createWallWithDoor(frontDivLen, false, floorCenterX, (safeCoreCenterZ + coreHallDistZ + floorCenterZ + floorD / 2) / 2, false);
          const backDivLen = Math.max(0.2, (safeCoreCenterZ - coreHallDistZ) - (floorCenterZ - floorD / 2));
          createWallWithDoor(backDivLen, false, floorCenterX, (floorCenterZ - floorD / 2 + safeCoreCenterZ - coreHallDistZ) / 2, false);

          const qW = floorW * 0.4;
          const qD = floorD * 0.34;
          addClampedFloorFinish(floorCenterX - floorW * 0.24, floorCenterZ + floorD * 0.29, qW, qD, salonFloorMat, floorFinishY + 0.015);
          addClampedFloorFinish(floorCenterX + floorW * 0.24, floorCenterZ + floorD * 0.29, qW, qD, salonFloorMat, floorFinishY + 0.015);
          addClampedFloorFinish(floorCenterX - floorW * 0.24, floorCenterZ - floorD * 0.29, qW, qD, roomFloorMat, floorFinishY + 0.015);
          addClampedFloorFinish(floorCenterX + floorW * 0.24, floorCenterZ - floorD * 0.29, qW, qD, roomFloorMat, floorFinishY + 0.015);

          if (showFurniture) {
            const sofaFL = new THREE.Mesh(safeBox(1.8, 0.48, 0.75), sofaMat);
            sofaFL.position.y = floorFinishY + 0.24;
            addInterior(sofaFL, -W * 0.24, D * 0.32, 0.95, 0.42);

            const sofaFR = new THREE.Mesh(safeBox(1.8, 0.48, 0.75), sofaMat);
            sofaFR.position.y = floorFinishY + 0.24;
            addInterior(sofaFR, W * 0.24, D * 0.32, 0.95, 0.42);

            const bedRL = new THREE.Mesh(safeBox(1.6, 0.45, 1.8), bedMat);
            bedRL.position.y = floorFinishY + 0.23;
            addInterior(bedRL, -W * 0.24, -D * 0.31, 0.85, 0.95);

            const bedRR = new THREE.Mesh(safeBox(1.6, 0.45, 1.8), bedMat);
            bedRR.position.y = floorFinishY + 0.23;
            addInterior(bedRR, W * 0.24, -D * 0.31, 0.85, 0.95);
          }
        }

        // If this is the Top Floor and Roof Type is DUPLEX, add internal duplex staircase
        if (isTopFloor && roofType === 'duplex') {
          const dStepCount = 10;
          const dStepH = roomHeight / dStepCount;
          const dStepGeo = safeBox(1.1, dStepH * 0.85, 0.3);
          for (let ds = 0; ds < dStepCount; ds++) {
            const dStepMesh = new THREE.Mesh(dStepGeo, woodFurnitureMat);
            dStepMesh.position.y = baseY + slabThickness + (ds + 0.5) * dStepH;
            addInterior(dStepMesh, -W * 0.12, -coreHallDistZ + ds * 0.26, 0.6, 0.2);
          }
        }

        // ================= 5. CENTRAL BUILDING CORE (ÇEKİRDEK: MERDİVEN KOVASI, SAHANLIKLAR & ASANSÖR) =================
        const coreGroup = new THREE.Group();
        coreGroup.position.set(safeCoreCenterX, 0, safeCoreCenterZ);

        // Use the clamped safeSW / safeSD / safeEW / safeED so core never overflows exterior walls!
        const maxCoreW = isCustomPoly ? safeSW : Math.max(1.2, (interiorBounds.maxX - interiorBounds.minX) * 0.45);
        const maxCoreD = isCustomPoly ? safeSD : Math.max(2.0, (interiorBounds.maxZ - interiorBounds.minZ) * 0.65);
        const coreStairW = Math.max(1.2, Math.min(safeSW, maxCoreW));
        const coreStairD = Math.max(2.0, Math.min(safeSD, maxCoreD));
        const landingW = Math.max(1.1, Math.min(coreStairW, params.staircaseLandingWidth || coreStairW));
        const landingD = Math.max(0.7, Math.min(coreStairD * 0.32, params.staircaseLandingDepth || 1.4));

        const flightWidth = Math.max(0.45, (landingW - 0.2) / 2);
        const flightSteps = 8;
        const halfHeight = roomHeight / 2;
        const stepRise = halfHeight / flightSteps;
        const flightRun = Math.max(0.8, coreStairD - landingD * 2);
        const stepTread = flightRun / flightSteps;

        // --- Intermediate Landing (Ara Sahanlık) ---
        const intermediateLandingY = baseY + slabThickness + halfHeight;
        const midLandingMesh = new THREE.Mesh(safeBox(landingW, 0.15, landingD), landingMat);
        midLandingMesh.position.set(0, intermediateLandingY - 0.075, -coreStairD / 2 + landingD / 2);
        midLandingMesh.castShadow = true;
        midLandingMesh.receiveShadow = true;
        coreGroup.add(midLandingMesh);

        // --- Floor Landing (Kat Sahanlığı / Hol Çıkışı) ---
        const floorLandingMesh = new THREE.Mesh(safeBox(landingW, 0.15, landingD), landingMat);
        floorLandingMesh.position.set(0, baseY + slabThickness + 0.075, coreStairD / 2 - landingD / 2);
        floorLandingMesh.castShadow = true;
        floorLandingMesh.receiveShadow = true;
        coreGroup.add(floorLandingMesh);

        // --- Flight 1: Ascending steps (Gidiş Kolu) ---
        for (let s = 0; s < flightSteps; s++) {
          const stepMesh = new THREE.Mesh(safeBox(flightWidth, stepRise * 0.95, stepTread), stairConcreteMat);
          stepMesh.position.set(
            -landingW / 2 + flightWidth / 2,
            baseY + slabThickness + (s + 0.5) * stepRise,
            coreStairD / 2 - landingD - (s + 0.5) * stepTread
          );
          stepMesh.castShadow = true;
          stepMesh.receiveShadow = true;
          coreGroup.add(stepMesh);
        }

        // --- Flight 2: Returning steps to next floor (Dönüş Kolu) ---
        for (let s = 0; s < flightSteps; s++) {
          const stepMesh = new THREE.Mesh(safeBox(flightWidth, stepRise * 0.95, stepTread), stairConcreteMat);
          stepMesh.position.set(
            landingW / 2 - flightWidth / 2,
            intermediateLandingY + (s + 0.5) * stepRise,
            -coreStairD / 2 + landingD + (s + 0.5) * stepTread
          );
          stepMesh.castShadow = true;
          stepMesh.receiveShadow = true;
          coreGroup.add(stepMesh);
        }

        // --- Stair Handrails / Railings (Merdiven ve Sahanlık Korkulukları) ---
        const railingGeo = safeBox(0.04, 0.9, coreStairD);
        const railingMesh = new THREE.Mesh(railingGeo, handrailMat);
        railingMesh.position.set(0, baseY + slabThickness + roomHeight * 0.5, 0);
        coreGroup.add(railingMesh);

        // --- Elevator Shaft & Doors (Asansör Boşluğu ve Otomatik Kat Kapısı) ---
        const elevW = Math.max(0.95, Math.min(safeEW, maxCoreW * 0.8));
        const elevD = Math.max(0.95, Math.min(safeED, maxCoreD * 0.6));
        const elevCount = elevCountTarget;

        for (let e = 0; e < elevCount; e++) {
          const elevPosX = coreStairW / 2 + elevW / 2 + 0.25 + e * (elevW + 0.22);
          const elevPosZ = 0;
          const worldElevX = safeCoreCenterX + elevPosX;
          const worldElevZ = safeCoreCenterZ + elevPosZ;

          // Never let elevator shaft protrude outside the building exterior wall
          const fitsInFloor = isCustomPoly && activePolyPts && basePolyBounds
            ? isPointInsideFootprint(worldElevX, worldElevZ, true, activePolyPts, basePolyBounds, floorW, floorD, floorCenterX, floorCenterZ, Math.max(elevW, elevD) / 2 + 0.24)
            : isRectInsideBounds2D(worldElevX, worldElevZ, elevW + 0.24, elevD + 0.28, interiorBounds);

          if (!fitsInFloor) continue;

          // Elevator Shaft Enclosure (Asansör Kuyusu Perdesi)
          const shaftWall = new THREE.Mesh(safeBox(elevW + 0.2, roomHeight, elevD + 0.2), coreShearWallMat);
          shaftWall.position.set(elevPosX, midY, elevPosZ);
          shaftWall.castShadow = true;
          coreGroup.add(shaftWall);

          // Telescopic Stainless Steel Sliding Door (Teleskopik Paslanmaz Kat Kapısı)
          const doorMesh = new THREE.Mesh(safeBox(elevW * 0.7, 2.1, 0.08), elevatorDoorMat);
          doorMesh.position.set(elevPosX, baseY + slabThickness + 1.05, elevPosZ + elevD / 2 + 0.06);
          coreGroup.add(doorMesh);

          // Digital Call Button & Indicator (Kat Göstergesi)
          const indicatorMesh = new THREE.Mesh(
            safeBox(0.2, 0.35, 0.04),
            elevIndicatorMat
          );
          indicatorMesh.position.set(elevPosX + elevW * 0.45, baseY + slabThickness + 1.3, elevPosZ + elevD / 2 + 0.08);
          coreGroup.add(indicatorMesh);
        }

        floorGroup.add(coreGroup);
      }

      // 6. EXTERIOR FAÇADE WALLS & WINDOWS
      if (isShopFloor) {
        // A shop on the ground floor still needs a separate common entrance
        // for the apartments above. Keep it at one end of the selected facade
        // so it cannot be mistaken for the shop's central storefront door.
        const addShopBuildingEntrance = (wallGroup: THREE.Group, facadeLength: number, wallThickness: number) => {
          const doorW = Math.max(0.9, Math.min(params.entranceDoorWidth || 1.25, facadeLength * 0.28));
          const doorH = Math.min(params.entranceDoorHeight || 2.4, roomHeight - 0.2);
          const side = (params.entranceOffset || 0) > 0 ? 1 : -1;
          const doorX = side * Math.max(0, facadeLength / 2 - doorW / 2 - 0.12);
          const facadeZ = wallThickness / 2 + 0.08;

          // Side piers and lintel distinguish the residential entry from the shop glazing.
          const pierW = Math.max(0.08, Math.min(0.16, doorW * 0.1));
          for (const sign of [-1, 1]) {
            const pier = new THREE.Mesh(safeBox(pierW, roomHeight, 0.08), wallMaterial);
            pier.position.set(doorX + sign * (doorW / 2 + pierW / 2), midY, facadeZ);
            pier.castShadow = !isXRay;
            wallGroup.add(pier);
          }
          const lintelH = Math.max(0.05, roomHeight - doorH);
          const lintel = new THREE.Mesh(safeBox(doorW + pierW * 2, lintelH, 0.08), wallMaterial);
          lintel.position.set(doorX, baseY + slabThickness + doorH + lintelH / 2, facadeZ);
          lintel.castShadow = !isXRay;
          wallGroup.add(lintel);

          const frame = new THREE.Mesh(safeBox(doorW, doorH, 0.12), frameMaterial);
          frame.position.set(doorX, baseY + slabThickness + doorH / 2, facadeZ + 0.06);
          wallGroup.add(frame);
          const glass = new THREE.Mesh(safeBox(Math.max(0.5, doorW - 0.16), doorH - 0.16, 0.05), glassMaterial);
          glass.position.set(doorX, frame.position.y, facadeZ + 0.13);
          wallGroup.add(glass);

          const handle = new THREE.Mesh(safeCylinder(0.022, 0.022, 0.75, 8), handleMat);
          handle.position.set(doorX + side * doorW * 0.28, baseY + slabThickness + 1.1, facadeZ + 0.17);
          wallGroup.add(handle);

          const canopyDepth = Math.max(0.65, Math.min(1.5, params.entranceCanopyDepth || 1.0));
          const canopySpan = clampFacadeElementSpan(doorX, doorW + 0.45, facadeLength, 0.04);
          if (canopySpan) {
            const canopy = new THREE.Mesh(safeBox(canopySpan.length, 0.08, canopyDepth), frameMaterial);
            canopy.position.set(canopySpan.center, baseY + slabThickness + doorH + 0.06, facadeZ + canopyDepth / 2);
            canopy.castShadow = true;
            wallGroup.add(canopy);
          }

          const stepsCount = Math.max(0, Math.min(8, params.entranceStepsCount ?? 3));
          const shopSteps = computeEntranceStepsLayout(stepsCount, baseY, slabThickness, doorW, doorX, facadeLength, facadeZ, 0.3);
          shopSteps.forEach((st) => {
            const stepMesh = new THREE.Mesh(safeBox(st.width, st.height, st.depth), stepMat);
            stepMesh.position.set(st.x, st.y, st.z);
            stepMesh.receiveShadow = true;
            wallGroup.add(stepMesh);
          });

          const sign = new THREE.Mesh(safeBox(Math.min(doorW + 0.25, 1.5), 0.12, 0.035), shopSignGlowMat);
          sign.position.set(doorX, baseY + slabThickness + doorH + 0.19, facadeZ + 0.08);
          wallGroup.add(sign);
          return { doorW, doorX, side };
        };

        // COMMERCIAL STOREFRONT FAÇADE (VİTRİN, TABELA BANDI VE GİRİŞ MARKİZİ)
        const renderShopFacade = (
          wallGroup: THREE.Group,
          length: number,
          wallThick: number,
          isEntrance: boolean,
          isBlind: boolean,
          hasBuildingEntrance: boolean,
          isCutawayFace: boolean
        ) => {
          if (isCutawayFace) {
            const curb = new THREE.Mesh(safeBox(length, 0.32, wallThick), wallMaterial);
            curb.position.set(0, baseY + slabThickness + 0.16, 0);
            curb.castShadow = !isXRay;
            wallGroup.add(curb);
            return;
          }

          const buildingEntrance = hasBuildingEntrance && !isBlind
            ? {
                doorW: Math.max(0.9, Math.min(params.entranceDoorWidth || 1.25, length * 0.28)),
                side: (params.entranceOffset || 0) > 0 ? 1 : -1,
              }
            : null;

          if (isBlind) {
            const solidShopWall = new THREE.Mesh(safeBox(length, roomHeight, wallThick), wallMaterial);
            solidShopWall.position.set(0, midY, 0);
            solidShopWall.castShadow = !isXRay;
            wallGroup.add(solidShopWall);
          } else {
            const vitrineHeight = roomHeight - 0.75;
            const fasciaHeight = 0.75;

            const fasciaGeo = safeBox(length, fasciaHeight, wallThick);
            const fasciaMesh = new THREE.Mesh(fasciaGeo, shopSignFasciaMat);
            fasciaMesh.position.set(0, baseY + slabThickness + vitrineHeight + fasciaHeight / 2, 0);
            fasciaMesh.castShadow = true;
            wallGroup.add(fasciaMesh);

            if (isEntrance) {
              const signBarGeo = safeBox(Math.min(length * 0.7, 4.0), 0.35, 0.03);
              const signBarMesh = new THREE.Mesh(signBarGeo, shopSignGlowMat);
              signBarMesh.position.set(0, baseY + slabThickness + vitrineHeight + fasciaHeight / 2, wallThick / 2 + 0.025);
              wallGroup.add(signBarMesh);

              const canopyDepth = Math.max(0.6, Math.min(1.6, params.entranceCanopyDepth || 1.0));
              const maxCanopyLen = buildingEntrance
                ? Math.max(0, length - buildingEntrance.doorW - 0.85)
                : length * 0.82;
              if (maxCanopyLen >= 0.8) {
                const canopyW = Math.min(maxCanopyLen, 3.2);
                const canopyX = buildingEntrance ? -buildingEntrance.side * Math.min(0.65, length * 0.18) : 0;
                const canopySpan = clampFacadeElementSpan(canopyX, canopyW, length, 0.06);
                if (canopySpan) {
                  const canopyMesh = new THREE.Mesh(safeBox(canopySpan.length, 0.06, canopyDepth), frameMaterial);
                  canopyMesh.position.set(canopySpan.center, baseY + slabThickness + vitrineHeight + 0.03, wallThick / 2 + canopyDepth / 2);
                  canopyMesh.castShadow = true;
                  wallGroup.add(canopyMesh);
                }
              }
            }

            if (length > 0.3) {
              const glassVitrineGeo = safeBox(length - 0.2, vitrineHeight, 0.08);
              const glassVitrineMesh = new THREE.Mesh(glassVitrineGeo, glassMaterial);
              glassVitrineMesh.position.set(0, baseY + slabThickness + vitrineHeight / 2, 0);
              wallGroup.add(glassVitrineMesh);

              const mullionCount = Math.max(2, Math.floor(length / 2));
              for (let m = 0; m <= mullionCount; m++) {
                const mx = -(length - 0.2) / 2 + ((length - 0.2) / mullionCount) * m;
                const mulGeo = safeBox(0.08, vitrineHeight, 0.12);
                const mulMesh = new THREE.Mesh(mulGeo, frameMaterial);
                mulMesh.position.set(mx, baseY + slabThickness + vitrineHeight / 2, 0);
                wallGroup.add(mulMesh);
              }
            }

            if (isEntrance) {
              const doorW = Math.min(1.8, length * 0.5, buildingEntrance ? Math.max(0.8, length - buildingEntrance.doorW - 0.55) : Infinity);
              const doorH = Math.min(2.4, vitrineHeight - 0.2);
              const shopDoorX = buildingEntrance ? -buildingEntrance.side * Math.min(0.65, length * 0.18) : 0;
              const doorFrameMesh = new THREE.Mesh(safeBox(doorW, doorH, 0.1), frameMaterial);
              doorFrameMesh.position.set(shopDoorX, baseY + slabThickness + doorH / 2, 0.04);
              wallGroup.add(doorFrameMesh);

              const doorGlass = new THREE.Mesh(safeBox(Math.max(0.4, doorW - 0.15), Math.max(0.5, doorH - 0.15), 0.05), glassMaterial);
              doorGlass.position.set(shopDoorX, baseY + slabThickness + doorH / 2, 0.055);
              wallGroup.add(doorGlass);

              for (const hSide of [-0.15, 0.15]) {
                const handle = new THREE.Mesh(safeCylinder(0.025, 0.025, 0.9, 8), handleMat);
                handle.position.set(shopDoorX + hSide, baseY + slabThickness + 1.1, 0.115);
                wallGroup.add(handle);
              }
            }
          }

          if (hasBuildingEntrance && !isBlind) {
            addShopBuildingEntrance(wallGroup, length, wallThick);
          }
        };

        if (isCustomPoly && activePolyPts) {
          const bounds = getPolygonBounds(activePolyPts);
          const polyBasis = computePolygonEdgeBasis(activePolyPts, bounds.centerX, bounds.centerY);
          const activeFacadeConfigs = generateFacadeConfigs(
            activePolyPts.length,
            params.facadeConfigs,
            params.mainEntranceFacadeIndex || 0
          );

          polyBasis.edges.forEach((edge, idx) => {
            const wallThick = 0.25;
            const wallCenterX = edge.midX - edge.normalX * (wallThick / 2);
            const wallCenterZ = edge.midZ - edge.normalZ * (wallThick / 2);

            const cfg = activeFacadeConfigs[idx] || {
              isEntrance: idx === (params.mainEntranceFacadeIndex || 0),
              windowCountPerFloor: 2,
            };
            const isEntrance = cfg.isEntrance || idx === (params.mainEntranceFacadeIndex || 0);
            const isBlind = (cfg as any).windowCountPerFloor === 0;
            const hasBuildingEntrance = idx === (params.mainEntranceFacadeIndex || 0);
            const isCutawayFace = isCutaway && (edge.normalZ > 0.15 || edge.normalX > 0.15);

            const wallGroup = new THREE.Group();
            wallGroup.position.set(wallCenterX, 0, wallCenterZ);
            wallGroup.rotation.y = edge.rotationY;
            floorGroup.add(wallGroup);

            renderShopFacade(wallGroup, edge.length, wallThick, isEntrance, isBlind, hasBuildingEntrance, isCutawayFace);
          });
        } else {
          // Standard Rectangular Shop
          const backWallThick = 0.25;
          const activeFacadeConfigs = generateFacadeConfigs(
            4,
            params.facadeConfigs,
            params.mainEntranceFacadeIndex || 0
          );

          const wallDefs = [
            { name: 'Ön Cephe', length: floorW, x: floorCenterX, z: floorCenterZ + floorD / 2 - backWallThick / 2, rotationY: 0, idx: 0 },
            { name: 'Sağ Cephe', length: Math.max(0.1, floorD - 2 * backWallThick), x: floorCenterX + floorW / 2 - backWallThick / 2, z: floorCenterZ, rotationY: Math.PI / 2, idx: 1 },
            { name: 'Arka Cephe', length: floorW, x: floorCenterX, z: floorCenterZ - floorD / 2 + backWallThick / 2, rotationY: Math.PI, idx: 2 },
            { name: 'Sol Cephe', length: Math.max(0.1, floorD - 2 * backWallThick), x: floorCenterX - floorW / 2 + backWallThick / 2, z: floorCenterZ, rotationY: -Math.PI / 2, idx: 3 },
          ];

          wallDefs.forEach((wall) => {
            const cfg = activeFacadeConfigs[wall.idx] || {
              isEntrance: wall.idx === (params.mainEntranceFacadeIndex || 0),
              windowCountPerFloor: 2,
            };
            const isEntrance = cfg.isEntrance || wall.idx === (params.mainEntranceFacadeIndex || 0);
            const isBlind = (cfg as any).windowCountPerFloor === 0;
            const hasBuildingEntrance = wall.idx === (params.mainEntranceFacadeIndex || 0);
            const isCutawayFace = isCutaway && (wall.idx === 0 || wall.idx === 1);

            const wallGroup = new THREE.Group();
            wallGroup.position.set(wall.x, 0, wall.z);
            wallGroup.rotation.y = wall.rotationY;
            floorGroup.add(wallGroup);

            renderShopFacade(wallGroup, wall.length, backWallThick, isEntrance, isBlind, hasBuildingEntrance, isCutawayFace);
          });
        }
      } else if (!isBasement) {
        const wallThick = 0.22;
        const isGroundFloor = floorIndex === 0;

        // Resolve active facade configurations
        const activeFacadeConfigs = generateFacadeConfigs(
          activePolyPts ?? 4,
          params.facadeConfigs,
          params.mainEntranceFacadeIndex || 0
        );

        let wallDefs: Array<{ name: string; length: number; x: number; z: number; rotationY: number; nx: number; nz: number; isCustom: boolean }> = [];
        if (isCustomPoly && activePolyPts && basePolyBounds) {
          const currentFloorWallPts = isCantileverFloor
            ? createOffsetPolygon(activePolyPts, (i) => getFacadeCantilever(i))
            : activePolyPts;
          const polyBasis = computePolygonEdgeBasis(currentFloorWallPts, basePolyBounds.centerX, basePolyBounds.centerY);

          wallDefs = polyBasis.edges.map((edge, idx) => {
            const wallCenterX = edge.midX - edge.normalX * (wallThick / 2);
            const wallCenterZ = edge.midZ - edge.normalZ * (wallThick / 2);
            return {
              name: `Cephe ${idx + 1}`,
              length: edge.length,
              x: wallCenterX,
              z: wallCenterZ,
              rotationY: edge.rotationY,
              nx: edge.normalX,
              nz: edge.normalZ,
              isCustom: true,
            };
          });
        } else {
          wallDefs = [
            { name: 'Ön Cephe', length: floorW, x: floorCenterX, z: floorCenterZ + floorD / 2 - wallThick / 2, rotationY: 0, nx: 0, nz: 1, isCustom: false },
            { name: 'Sağ Cephe', length: Math.max(0.1, floorD - 2 * wallThick), x: floorCenterX + floorW / 2 - wallThick / 2, z: floorCenterZ, rotationY: Math.PI / 2, nx: 1, nz: 0, isCustom: false },
            { name: 'Arka Cephe', length: floorW, x: floorCenterX, z: floorCenterZ - floorD / 2 + wallThick / 2, rotationY: Math.PI, nx: 0, nz: -1, isCustom: false },
            { name: 'Sol Cephe', length: Math.max(0.1, floorD - 2 * wallThick), x: floorCenterX - floorW / 2 + wallThick / 2, z: floorCenterZ, rotationY: -Math.PI / 2, nx: -1, nz: 0, isCustom: false },
          ];
        }

        wallDefs.forEach((wDef, wIdx) => {
          const cfg = activeFacadeConfigs[wIdx] || {
            windowCountPerFloor: wIdx === 0 ? 3 : 2,
            hasBalcony: wIdx === 0,
            balconyCountPerFloor: wIdx === 0 ? 1 : 0,
            balconyType: 'standard',
            isEntrance: wIdx === (params.mainEntranceFacadeIndex || 0),
            isAdjacent: false,
          };

          const isEntranceFacade = !cfg.isAdjacent && (cfg.isEntrance || wIdx === (params.mainEntranceFacadeIndex || 0));
          const winCount = typeof cfg.windowCountPerFloor === 'number' ? cfg.windowCountPerFloor : (wIdx === 0 ? 3 : 2);
          
          const wallGroup = new THREE.Group();
          wallGroup.position.set(wDef.x, 0, wDef.z);
          wallGroup.rotation.y = wDef.rotationY;
          floorGroup.add(wallGroup);

          const localW = wDef.length;

          // Cutaway mode: lower front/right exterior walls to a low sill curb so interior rooms are open to view
          if (isCutaway && (wDef.nz > 0.15 || wDef.nx > 0.15)) {
            const curb = new THREE.Mesh(safeBox(localW, 0.32, wallThick), wallMaterial);
            curb.position.set(0, baseY + slabThickness + 0.16, 0);
            curb.castShadow = !isXRay;
            wallGroup.add(curb);
            return;
          }

          const { groundFacade, accentBand, windowProfile } = getFacadeSceneOptions(activeFacadeConfigs[wIdx]);
          const accent = accentBand ? FACADE_ACCENTS[accentBand] : undefined;
          if (accent && !cfg.isAdjacent && !isXRay) {
            let accentMat = accentBandMatCache.get(accent.color);
            if (!accentMat) {
              accentMat = new THREE.MeshStandardMaterial({ color: accent.color, roughness: 0.75 });
              accentBandMatCache.set(accent.color, accentMat);
            }
            const band = new THREE.Mesh(safeBox(localW, 0.12, 0.035), accentMat);
            band.position.set(0, baseY + slabThickness / 2, wallThick / 2 + 0.03);
            wallGroup.add(band);
          }

          let facadeHasWindowOpening = winCount > 0;
          const groundTreatment = isGroundFloor && !isEntranceFacade && !cfg.isAdjacent ? groundFacade : 'project';
          if ((groundTreatment === 'garage' || groundTreatment === 'storefront') && localW >= 2.6) {
            facadeHasWindowOpening = false;
            const garage = groundTreatment === 'garage';
            const openingWidth = Math.max(0.8, Math.min(garage ? 3.6 : 5.4, localW - 0.6));
            const openingHeight = Math.min(garage ? 2.45 : 2.7, roomHeight - 0.15);
            const pierWidth = Math.max(0.1, (localW - openingWidth) / 2);
            for (const sign of [-1, 1]) {
              const pier = new THREE.Mesh(safeBox(pierWidth, roomHeight, wallThick), wallMaterial);
              pier.position.set(sign * (openingWidth + pierWidth) / 2, midY, 0);
              wallGroup.add(pier);
            }
            const lintelHeight = roomHeight - openingHeight;
            if (lintelHeight > 0.05) {
              const lintel = new THREE.Mesh(safeBox(openingWidth, lintelHeight, wallThick), wallMaterial);
              lintel.position.set(0, baseY + slabThickness + openingHeight + lintelHeight / 2, 0);
              wallGroup.add(lintel);
            }

            const panel = new THREE.Mesh(safeBox(openingWidth, openingHeight, 0.06), garage ? frameMaterial : glassMaterial);
            panel.position.set(0, baseY + slabThickness + openingHeight / 2, 0);
            wallGroup.add(panel);
            for (let bar = 1; bar <= (garage ? 5 : 2); bar++) {
              const trim = new THREE.Mesh(
                garage ? safeBox(openingWidth, 0.025, 0.025) : safeBox(0.055, openingHeight, 0.045),
                garage ? columnMaterial : frameMaterial,
              );
              trim.position.set(garage ? 0 : openingWidth * (bar / 3 - 0.5),
                baseY + slabThickness + openingHeight * (garage ? bar / 6 : 0.5), 0.045);
              wallGroup.add(trim);
            }
          } else if (isGroundFloor && isEntranceFacade) {
            facadeHasWindowOpening = false;
            const { doorW, doorOffsetX, leftPierW, rightPierW } = computeDoorWallPiers(
              localW,
              params.entranceDoorWidth || 2.2,
              params.entranceOffset || 0
            );
            const doorH = Math.min(params.entranceDoorHeight || 2.4, roomHeight - 0.2);

            // Left pier
            const leftPier = new THREE.Mesh(safeBox(leftPierW, roomHeight, wallThick), wallMaterial);
            leftPier.position.set(-localW / 2 + leftPierW / 2, midY, 0);
            leftPier.castShadow = !isXRay; leftPier.receiveShadow = true;
            wallGroup.add(leftPier);

            // Right pier
            const rightPier = new THREE.Mesh(safeBox(rightPierW, roomHeight, wallThick), wallMaterial);
            rightPier.position.set(localW / 2 - rightPierW / 2, midY, 0);
            rightPier.castShadow = !isXRay; rightPier.receiveShadow = true;
            wallGroup.add(rightPier);
            
            // Lintel above entrance
            const lintelH = roomHeight - doorH;
            if (lintelH > 0.05) {
              const lintelMesh = new THREE.Mesh(safeBox(doorW, lintelH, wallThick), wallMaterial);
              lintelMesh.position.set(doorOffsetX, baseY + slabThickness + doorH + lintelH / 2, 0);
              wallGroup.add(lintelMesh);
            }

            const recessZ = -wallThick / 4; 

            // Double Leaf Aluminum / Steel Entrance Door Frame
            const doorFrameMesh = new THREE.Mesh(safeBox(doorW, doorH, 0.12), frameMaterial);
            doorFrameMesh.position.set(doorOffsetX, baseY + slabThickness + doorH / 2, recessZ);
            wallGroup.add(doorFrameMesh);

            // Entrance Door Safety Glass
            const doorGlass = new THREE.Mesh(safeBox(Math.max(0.35, doorW - 0.2), Math.max(0.5, doorH - 0.2), 0.06), glassMaterial);
            doorGlass.position.copy(doorFrameMesh.position);
            doorGlass.position.z += 0.04;
            wallGroup.add(doorGlass);

            // Vertical Center Mullion for Double Leaf Entrance Door
            const centerMullion = new THREE.Mesh(safeBox(0.06, Math.max(0.5, doorH - 0.1), 0.1), frameMaterial);
            centerMullion.position.copy(doorGlass.position);
            centerMullion.position.z += 0.01;
            wallGroup.add(centerMullion);

            // Stainless Steel Door Pull Handles (Krom Giriş Kapısı Kolları)
            for (const hSign of [-0.08, 0.08]) {
              const handleMesh = new THREE.Mesh(safeCylinder(0.02, 0.02, 0.85, 8), handleMat);
              handleMesh.position.set(doorOffsetX + hSign, baseY + slabThickness + 1.1, recessZ + 0.08);
              wallGroup.add(handleMesh);
            }

            // Modern Entrance Canopy / Marquee (Giriş Saçağı / Markiz)
            const canopyDepth = Math.max(0.6, Math.min(2.5, params.entranceCanopyDepth || 1.2));
            const canopySpan = clampFacadeElementSpan(doorOffsetX, doorW + 0.6, localW, 0.04);
            if (canopySpan) {
              const canopyMesh = new THREE.Mesh(safeBox(canopySpan.length, 0.08, canopyDepth), frameMaterial);
              canopyMesh.position.set(canopySpan.center, baseY + slabThickness + doorH + 0.06, wallThick / 2 + canopyDepth / 2);
              canopyMesh.castShadow = true;
              wallGroup.add(canopyMesh);

              // Canopy Underside LED Spotlight Strip
              const ledStrip = new THREE.Mesh(
                safeBox(canopySpan.length * 0.8, 0.02, 0.1),
                canopyLedMat
              );
              ledStrip.position.set(canopySpan.center, baseY + slabThickness + doorH + 0.015, wallThick / 2 + canopyDepth * 0.6);
              wallGroup.add(ledStrip);
            }

            // Entrance Steps / Landing (Giriş Basamakları & Sahanlığı)
            const stepsCount = Math.max(0, Math.min(8, params.entranceStepsCount ?? 3));
            if (stepsCount > 0) {
              const resSteps = computeEntranceStepsLayout(stepsCount, baseY, slabThickness, doorW, doorOffsetX, localW, wallThick / 2, 0.32);
              resSteps.forEach((st) => {
                const stepMesh = new THREE.Mesh(safeBox(st.width, st.height, st.depth), stepMat);
                stepMesh.position.set(st.x, st.y, st.z);
                stepMesh.receiveShadow = true;
                wallGroup.add(stepMesh);
              });
            }

            // Illuminated Building Name & Address Plate (Işıklı Bina Giriş Tabelası)
            const signMesh = new THREE.Mesh(safeBox(Math.max(0.4, doorW * 0.85), 0.35, 0.04), entrySignMat);
            signMesh.position.set(doorOffsetX, baseY + slabThickness + doorH + 0.38, wallThick / 2 + 0.021);
            wallGroup.add(signMesh);
          } else {
            const profile = FACADE_WINDOW_PROFILES[windowProfile ?? 'standard']
              ?? FACADE_WINDOW_PROFILES.standard;
            const winLayout = computeWindowWallLayout(
              localW,
              winCount,
              profile.width,
              profile === FACADE_WINDOW_PROFILES.standard
            );

            if (winLayout.winCount === 0) {
              facadeHasWindowOpening = false;
              const solidWall = new THREE.Mesh(safeBox(localW, roomHeight, wallThick), wallMaterial);
              solidWall.position.set(0, midY, 0);
              solidWall.castShadow = !isXRay; solidWall.receiveShadow = true;
              wallGroup.add(solidWall);
            } else {
              const effectiveWinCount = winLayout.winCount;
              const winWidth = winLayout.winWidth;
              const pierW = winLayout.pierW;
              const winSill = Math.min(profile.sill, roomHeight * 0.45);
              const winHeight = Math.min(profile.height, roomHeight - winSill);

              const balcCountWall = cfg.balconyCountPerFloor || 1;
              const canPlaceBalcony = !cfg.isAdjacent && cfg.hasBalcony && floorIndex > 0 && bD > 0.3;
              const balcXPositions: number[] = [];
              if (canPlaceBalcony) {
                for (let b = 0; b < balcCountWall; b++) {
                  const bx = balcCountWall === 1 ? -localW * 0.22 : (b === 0 ? -localW * 0.25 : localW * 0.25);
                  balcXPositions.push(bx);
                }
              }

              const balconyOpeningIndices = new Set<number>();
              balcXPositions.forEach((bx) => {
                let closestIdx = 0;
                let minDist = Infinity;
                for (let p = 0; p < effectiveWinCount; p++) {
                  const px = -localW / 2 + pierW / 2 + p * (pierW + winWidth);
                  const wx = px + pierW / 2 + winWidth / 2;
                  const dist = Math.abs(wx - bx);
                  if (dist < minDist) {
                    minDist = dist;
                    closestIdx = p;
                  }
                }
                balconyOpeningIndices.add(closestIdx);
              });

              if (canPlaceBalcony && balconyOpeningIndices.size === 0) {
                balconyOpeningIndices.add(0);
              }

              for (let p = 0; p <= effectiveWinCount; p++) {
                const px = -localW / 2 + pierW / 2 + p * (pierW + winWidth);
                const pierMesh = new THREE.Mesh(safeBox(pierW, roomHeight, wallThick), wallMaterial);
                pierMesh.position.set(px, midY, 0);
                pierMesh.castShadow = !isXRay; pierMesh.receiveShadow = true;
                wallGroup.add(pierMesh);

                if (p < effectiveWinCount) {
                  const wx = px + pierW / 2 + winWidth / 2;
                  const isBalconyDoor = balconyOpeningIndices.has(p);

                  if (isBalconyDoor) {
                    const thresholdH = 0.05;
                    const doorH = Math.min(2.15, roomHeight - 0.05);
                    const glassH = Math.max(0.5, doorH - thresholdH);

                    const thresholdMesh = new THREE.Mesh(safeBox(winWidth, thresholdH, wallThick), wallMaterial);
                    thresholdMesh.position.set(wx, baseY + slabThickness + thresholdH / 2, 0);
                    wallGroup.add(thresholdMesh);

                    const lintelH = roomHeight - doorH;
                    if (lintelH > 0.05) {
                      const lintelMesh = new THREE.Mesh(safeBox(winWidth, lintelH, wallThick), wallMaterial);
                      lintelMesh.position.set(wx, baseY + slabThickness + doorH + lintelH / 2, 0);
                      wallGroup.add(lintelMesh);
                    }

                    const glassMesh = new THREE.Mesh(safeBox(Math.max(0.15, winWidth - 0.08), glassH, 0.06), glassMaterial);
                    glassMesh.position.set(wx, baseY + slabThickness + thresholdH + glassH / 2, 0);
                    wallGroup.add(glassMesh);

                    const frameGeo = safeBox(winWidth, glassH, 0.08);
                    const line = new THREE.LineSegments(
                      new THREE.EdgesGeometry(frameGeo),
                      balconyEdgeLineMat
                    );
                    line.position.copy(glassMesh.position);
                    wallGroup.add(line);

                    if (winWidth > 1.0) {
                      const dividerMesh = new THREE.Mesh(safeBox(0.06, glassH, 0.08), frameMaterial);
                      dividerMesh.position.copy(glassMesh.position);
                      wallGroup.add(dividerMesh);
                    }

                    const handleX = wx + (winWidth > 1.0 ? 0.08 : winWidth * 0.25);
                    const handleY = baseY + slabThickness + 1.05;
                    const handleZ = wallThick / 2 + 0.04;

                    const handleBar = new THREE.Mesh(safeCylinder(0.018, 0.018, 0.35, 8), handleMat);
                    handleBar.position.set(handleX, handleY, handleZ);
                    handleBar.castShadow = true;
                    wallGroup.add(handleBar);

                    for (const hY of [-0.12, 0.12]) {
                      const mount = new THREE.Mesh(safeBox(0.02, 0.02, 0.04), handleMat);
                      mount.position.set(handleX, handleY + hY, wallThick / 2 + 0.02);
                      wallGroup.add(mount);
                    }
                  } else {
                    const sillMesh = new THREE.Mesh(safeBox(winWidth, winSill, wallThick), wallMaterial);
                    sillMesh.position.set(wx, baseY + slabThickness + winSill / 2, 0);
                    wallGroup.add(sillMesh);

                    const lintelH = roomHeight - (winSill + winHeight);
                    if (lintelH > 0.05) {
                      const lintelMesh = new THREE.Mesh(safeBox(winWidth, lintelH, wallThick), wallMaterial);
                      lintelMesh.position.set(wx, baseY + slabThickness + winSill + winHeight + lintelH / 2, 0);
                      wallGroup.add(lintelMesh);
                    }

                    const frameWidth = Math.min(0.055, winWidth * 0.13, winHeight * 0.13);
                    const centerY = baseY + slabThickness + winSill + winHeight / 2;
                    const glass = new THREE.Mesh(
                      safeBox(Math.max(0.08, winWidth - 2 * frameWidth), Math.max(0.08, winHeight - 2 * frameWidth), 0.025),
                      glassMaterial
                    );
                    glass.position.set(wx, centerY, wallThick / 2 - 0.06);
                    wallGroup.add(glass);

                    for (const sign of [-1, 1]) {
                      const jamb = new THREE.Mesh(safeBox(frameWidth, winHeight, 0.09), frameMaterial);
                      jamb.position.set(wx + sign * (winWidth - frameWidth) / 2, centerY, wallThick / 2 - 0.035);
                      wallGroup.add(jamb);
                      const rail = new THREE.Mesh(
                        safeBox(Math.max(0.08, winWidth - 2 * frameWidth), frameWidth, 0.09), frameMaterial
                      );
                      rail.position.set(wx, centerY + sign * (winHeight - frameWidth) / 2, wallThick / 2 - 0.035);
                      wallGroup.add(rail);
                    }

                    if (winWidth >= 1.4) {
                      const mullion = new THREE.Mesh(safeBox(frameWidth, Math.max(0.08, winHeight - 2 * frameWidth), 0.09), frameMaterial);
                      mullion.position.set(wx, centerY, wallThick / 2 - 0.035);
                      wallGroup.add(mullion);
                    }
                    if (winSill > 0.2) {
                      const exteriorSill = new THREE.Mesh(safeBox(winWidth + 0.08, 0.045, 0.12), slabMaterial);
                      exteriorSill.position.set(wx, baseY + slabThickness + winSill - 0.025, wallThick / 2 + 0.025);
                      wallGroup.add(exteriorSill);
                    }
                  }
                }
              }
            }
          }

          // Under TR regulations & clamped layout, a blind/adjacent/narrow facade cannot spawn dangling balconies
          const hasBalc = !cfg.isAdjacent && facadeHasWindowOpening && cfg.hasBalcony && floorIndex > 0;
          const balcCount = facadeHasWindowOpening ? (cfg.balconyCountPerFloor || 1) : 0;

          if (hasBalc && bD > 0.3) {
            const rawType = (cfg.balconyType || 'standard').toLowerCase();
            const balcType = rawType === 'cantilever' ? 'standard' : rawType;
            const rawBalcWidth = Math.min(localW * 0.45, 4.5);
            const effectiveCount = Math.min(2, Math.max(1, balcCount));
            
            for (let b = 0; b < effectiveCount; b++) {
              const rawBalcX = effectiveCount === 1 ? -localW * 0.22 : (b === 0 ? -localW * 0.25 : localW * 0.25);
              const clampedSpan = clampFacadeElementSpan(
                rawBalcX,
                balcType === 'corner' ? rawBalcWidth * 1.15 : rawBalcWidth,
                localW,
                0.08
              );
              if (!clampedSpan) continue;
              const balcX = clampedSpan.center;
              const balcWidth = balcType === 'corner' ? clampedSpan.length / 1.15 : clampedSpan.length;

              if (balcType === 'french') {
                // ================= 1. FRANSIZ BALKON (Minimal Emniyet Korkuluklu Zemin Balkonu) =================
                const fDepth = 0.24;
                const fWidth = Math.min(balcWidth * 0.75, 2.2);
                const fOffsetZ = fDepth / 2 + wallThick / 2;

                // Mermer / beton denizlik bazası
                const sillMesh = new THREE.Mesh(safeBox(fWidth, 0.08, fDepth), slabMaterial);
                sillMesh.position.set(balcX, baseY + slabThickness + 0.04, fOffsetZ);
                wallGroup.add(sillMesh);

                // Antrasit şık emniyet korkuluğu (1.10m standart yönetmelik yüksekliği)
                const railH = 1.1;
                const railZ = fOffsetZ + fDepth / 2;
                const glassRail = new THREE.Mesh(safeBox(fWidth, railH, 0.03), glassMaterial);
                glassRail.position.set(balcX, baseY + slabThickness + railH / 2 + 0.05, railZ);
                wallGroup.add(glassRail);

                // Üst küpeşte ve 2 adet yatay antrasit güvenlik emniyet mili
                const handrail = new THREE.Mesh(safeBox(fWidth + 0.04, 0.04, 0.06), antraciteAluminumMat);
                handrail.position.set(balcX, baseY + slabThickness + railH + 0.05, railZ);
                wallGroup.add(handrail);

                for (const hFrac of [0.35, 0.7]) {
                  const bar = new THREE.Mesh(safeBox(fWidth, 0.025, 0.025), antraciteAluminumMat);
                  bar.position.set(balcX, baseY + slabThickness + railH * hFrac, railZ);
                  wallGroup.add(bar);
                }

                // Dikey yan sabitleme profilleri
                for (const sideSign of [-1, 1]) {
                  const post = new THREE.Mesh(safeBox(0.04, railH, 0.04), antraciteAluminumMat);
                  post.position.set(balcX + sideSign * (fWidth / 2 - 0.02), baseY + slabThickness + railH / 2 + 0.05, railZ);
                  wallGroup.add(post);
                }

              } else if (balcType === 'glass_enclosed') {
                // ================= 2. KATLANIR CAM BALKON (Türkiye'de En Yaygın Kış Bahçesi / Camlama) =================
                const balcOffsetZ = bD / 2 + wallThick / 2;

                // Betonarme konsol döşeme
                const balcSlab = new THREE.Mesh(safeBox(balcWidth, 0.22, bD), slabMaterial);
                balcSlab.position.set(balcX, baseY + 0.11, balcOffsetZ);
                balcSlab.castShadow = true;
                wallGroup.add(balcSlab);

                // Üst tavan saçağı ve kılavuz profili
                const topSoffit = new THREE.Mesh(safeBox(balcWidth + 0.04, 0.1, bD + 0.04), antraciteAluminumMat);
                topSoffit.position.set(balcX, baseY + slabThickness + roomHeight - 0.05, balcOffsetZ);
                wallGroup.add(topSoffit);

                // Alt mermer küpeşte bazası / parapet
                const parapetH = 0.35;
                const parapetMesh = new THREE.Mesh(safeBox(balcWidth, parapetH, 0.08), woodMaterial);
                parapetMesh.position.set(balcX, baseY + slabThickness + parapetH / 2, balcOffsetZ + bD / 2 - 0.04);
                wallGroup.add(parapetMesh);

                // Yan parapetler
                for (const sideSign of [-1, 1]) {
                  const sideParapet = new THREE.Mesh(safeBox(0.08, parapetH, bD), wallMaterial);
                  sideParapet.position.set(balcX + sideSign * (balcWidth / 2 - 0.04), baseY + slabThickness + parapetH / 2, balcOffsetZ);
                  wallGroup.add(sideParapet);
                }

                // Katlanır camlama yüksekliği (alt parapetten tavana kadar)
                const glassHeight = roomHeight - parapetH - 0.12;
                const glassCenterY = baseY + slabThickness + parapetH + glassHeight / 2;

                // Ön katlanır cam panelleri (4 adet temperli katlanır kanat)
                const glassFrontZ = balcOffsetZ + bD / 2 - 0.04;
                const frontGlass = new THREE.Mesh(safeBox(balcWidth - 0.08, glassHeight, 0.03), glassMaterial);
                frontGlass.position.set(balcX, glassCenterY, glassFrontZ);
                wallGroup.add(frontGlass);

                // Dikey katlanır antrasit alüminyum profil çizgileri / fitilleri
                const panelCount = 4;
                const panelStep = (balcWidth - 0.1) / panelCount;
                for (let pi = 1; pi < panelCount; pi++) {
                  const px = balcX - balcWidth / 2 + 0.05 + pi * panelStep;
                  const jointProfile = new THREE.Mesh(safeBox(0.025, glassHeight, 0.04), antraciteAluminumMat);
                  jointProfile.position.set(px, glassCenterY, glassFrontZ);
                  wallGroup.add(jointProfile);
                }

                // İki yan katlanır cam panelleri
                for (const sideSign of [-1, 1]) {
                  const sideGlass = new THREE.Mesh(safeBox(0.03, glassHeight, bD - 0.08), glassMaterial);
                  sideGlass.position.set(balcX + sideSign * (balcWidth / 2 - 0.04), glassCenterY, balcOffsetZ);
                  wallGroup.add(sideGlass);

                  // Yan köşe dikey antrasit profil
                  const cornerPost = new THREE.Mesh(safeBox(0.05, glassHeight + parapetH, 0.05), antraciteAluminumMat);
                  cornerPost.position.set(balcX + sideSign * (balcWidth / 2 - 0.025), baseY + slabThickness + (glassHeight + parapetH) / 2, glassFrontZ);
                  wallGroup.add(cornerPost);
                }

              } else if (balcType === 'recessed') {
                // ================= 3. GÖMME / LOJYA BALKON (İki Yanı Masif Duvarlı Mahremiyetli İç Balkon) =================
                const recDepth = bD * 0.85;
                const balcOffsetZ = recDepth / 2 + wallThick / 2;

                // Masif döşeme
                const balcSlab = new THREE.Mesh(safeBox(balcWidth, 0.22, recDepth), slabMaterial);
                balcSlab.position.set(balcX, baseY + 0.11, balcOffsetZ);
                balcSlab.castShadow = true;
                wallGroup.add(balcSlab);

                // İki yanda masif cephe duvarı kanatları (mahremiyet sağlayan lojya yan duvarları)
                const wingThick = 0.25;
                for (const sideSign of [-1, 1]) {
                  const sideWall = new THREE.Mesh(safeBox(wingThick, roomHeight, recDepth), wallMaterial);
                  sideWall.position.set(balcX + sideSign * (balcWidth / 2 - wingThick / 2), midY, balcOffsetZ);
                  sideWall.castShadow = true;
                  wallGroup.add(sideWall);
                }

                // Ön cam veya dikey antrasit emniyet korkuluğu
                const railH = 1.05;
                const railZ = balcOffsetZ + recDepth / 2;
                const railWidth = balcWidth - wingThick * 2;
                const railMesh = new THREE.Mesh(safeBox(railWidth, railH, 0.04), glassMaterial);
                railMesh.position.set(balcX, baseY + slabThickness + railH / 2, railZ);
                wallGroup.add(railMesh);

                const handrail = new THREE.Mesh(safeBox(railWidth + 0.02, 0.05, 0.08), antraciteAluminumMat);
                handrail.position.set(balcX, baseY + slabThickness + railH, railZ);
                wallGroup.add(handrail);

                // Üst tavan örtüsü
                const ceilingSlab = new THREE.Mesh(safeBox(balcWidth, 0.12, recDepth), slabMaterial);
                ceilingSlab.position.set(balcX, baseY + slabThickness + roomHeight - 0.06, balcOffsetZ);
                wallGroup.add(ceilingSlab);

              } else if (balcType === 'cumba') {
                // ================= 4. CUMBA / KAPALI ÇIKMA (Pencereli Kapalı Yaşam Alanı) =================
                const cDepth = bD * 0.9;
                const balcOffsetZ = cDepth / 2 + wallThick / 2;

                // Cumba alt konsol tabliyesi
                const baseSlab = new THREE.Mesh(safeBox(balcWidth, 0.22, cDepth), slabMaterial);
                baseSlab.position.set(balcX, baseY + 0.11, balcOffsetZ);
                baseSlab.castShadow = true;
                wallGroup.add(baseSlab);

                // Taşıyıcı mimari payandalar / konsol pahları
                const corbelW = 0.18;
                const corbelH = 0.55;
                for (const sideSign of [-1, 1]) {
                  const corbel = new THREE.Mesh(safeBox(corbelW, corbelH, cDepth * 0.8), cumbaTrimMat);
                  corbel.position.set(balcX + sideSign * (balcWidth * 0.35), baseY - corbelH / 2 + 0.05, balcOffsetZ);
                  corbel.castShadow = true;
                  wallGroup.add(corbel);
                }

                // 0.85m Masif alt parapet duvarı
                const parapetH = 0.85;
                const parapetFront = new THREE.Mesh(safeBox(balcWidth, parapetH, 0.12), woodMaterial);
                parapetFront.position.set(balcX, baseY + slabThickness + parapetH / 2, balcOffsetZ + cDepth / 2 - 0.06);
                wallGroup.add(parapetFront);

                // Yan parapetler
                for (const sideSign of [-1, 1]) {
                  const sideP = new THREE.Mesh(safeBox(0.12, parapetH, cDepth), wallMaterial);
                  sideP.position.set(balcX + sideSign * (balcWidth / 2 - 0.06), baseY + slabThickness + parapetH / 2, balcOffsetZ);
                  wallGroup.add(sideP);
                }

                // Cumba geniş pencereleri
                const winH = roomHeight - parapetH - 0.15;
                const winY = baseY + slabThickness + parapetH + winH / 2;

                const cWindowFront = new THREE.Mesh(safeBox(balcWidth - 0.1, winH, 0.04), glassMaterial);
                cWindowFront.position.set(balcX, winY, balcOffsetZ + cDepth / 2 - 0.06);
                wallGroup.add(cWindowFront);

                for (const sideSign of [-1, 1]) {
                  const cWinSide = new THREE.Mesh(safeBox(0.04, winH, cDepth - 0.1), glassMaterial);
                  cWinSide.position.set(balcX + sideSign * (balcWidth / 2 - 0.06), winY, balcOffsetZ);
                  wallGroup.add(cWinSide);
                }

                // Üst tavan saçağı ve ahşap/antrasit silme taç
                const roofTrim = new THREE.Mesh(safeBox(balcWidth + 0.1, 0.14, cDepth + 0.1), cumbaTrimMat);
                roofTrim.position.set(balcX, baseY + slabThickness + roomHeight - 0.07, balcOffsetZ);
                wallGroup.add(roofTrim);

              } else if (balcType === 'corner') {
                // ================= 5. KÖŞE / L-TİPİ BALKON (Panoramik Köşe Balkonu) =================
                const balcOffsetZ = bD / 2 + wallThick / 2;
                const cornerWidth = balcWidth * 1.15;

                const balcSlab = new THREE.Mesh(safeBox(cornerWidth, 0.22, bD), slabMaterial);
                balcSlab.position.set(balcX, baseY + 0.11, balcOffsetZ);
                balcSlab.castShadow = true;
                wallGroup.add(balcSlab);

                // Köşe aksında silindirik antrasit taşıyıcı kolon
                const colRadius = 0.08;
                const colMesh = new THREE.Mesh(safeCylinder(colRadius, colRadius, roomHeight, 16), antraciteAluminumMat);
                colMesh.position.set(balcX + cornerWidth / 2 - colRadius - 0.05, midY, balcOffsetZ + bD / 2 - colRadius - 0.05);
                colMesh.castShadow = true;
                wallGroup.add(colMesh);

                // Ön ve yan cam korkuluk
                const railH = 1.05;
                const railZ = balcOffsetZ + bD / 2;
                const railMesh = new THREE.Mesh(safeBox(cornerWidth, railH, 0.04), glassMaterial);
                railMesh.position.set(balcX, baseY + slabThickness + railH / 2, railZ);
                wallGroup.add(railMesh);

                // Yan cam korkuluk
                const sideRail = new THREE.Mesh(safeBox(0.04, railH, bD), glassMaterial);
                sideRail.position.set(balcX + cornerWidth / 2, baseY + slabThickness + railH / 2, balcOffsetZ);
                wallGroup.add(sideRail);

                // Üst antrasit alüminyum küpeşteler
                const handrail = new THREE.Mesh(safeBox(cornerWidth + 0.05, 0.06, 0.08), antraciteAluminumMat);
                handrail.position.set(balcX, baseY + slabThickness + railH, railZ);
                wallGroup.add(handrail);

                const sideHandrail = new THREE.Mesh(safeBox(0.08, 0.06, bD + 0.05), antraciteAluminumMat);
                sideHandrail.position.set(balcX + cornerWidth / 2, baseY + slabThickness + railH, balcOffsetZ);
                wallGroup.add(sideHandrail);

              } else {
                // ================= 6. AÇIK KONSOL BALKON (Klasik Çıkma - Standard) =================
                const balcOffsetZ = bD / 2 + wallThick / 2;

                const balcSlab = new THREE.Mesh(safeBox(balcWidth, 0.2, bD), slabMaterial);
                balcSlab.position.set(balcX, baseY + 0.1, balcOffsetZ);
                balcSlab.castShadow = true;
                wallGroup.add(balcSlab);

                const railH = 1.05;
                const railZ = balcOffsetZ + bD / 2;

                // Ön cam korkuluk
                const railMesh = new THREE.Mesh(safeBox(balcWidth, railH, 0.04), glassMaterial);
                railMesh.position.set(balcX, baseY + slabThickness + railH / 2, railZ);
                wallGroup.add(railMesh);

                // İki yan kenar güvenlik korkulukları
                for (const sideSign of [-1, 1]) {
                  const sideRail = new THREE.Mesh(safeBox(0.04, railH, bD), glassMaterial);
                  sideRail.position.set(balcX + sideSign * (balcWidth / 2), baseY + slabThickness + railH / 2, balcOffsetZ);
                  wallGroup.add(sideRail);

                  // Yan küpeşte
                  const sideHandrail = new THREE.Mesh(safeBox(0.06, 0.05, bD + 0.04), antraciteAluminumMat);
                  sideHandrail.position.set(balcX + sideSign * (balcWidth / 2), baseY + slabThickness + railH, balcOffsetZ);
                  wallGroup.add(sideHandrail);
                }

                // Ön üst küpeşte
                const handrail = new THREE.Mesh(safeBox(balcWidth + 0.04, 0.05, 0.08), antraciteAluminumMat);
                handrail.position.set(balcX, baseY + slabThickness + railH, railZ);
                wallGroup.add(handrail);
              }
            }
          }        });
      } else {
        // Basement Retaining Wall (Perde Beton) — hollow perimeter walls, lowered in cutaway mode
        if (isCustomPoly && activePolyPts) {
          const bounds = getPolygonBounds(activePolyPts);
          const polyBasis = computePolygonEdgeBasis(activePolyPts, bounds.centerX, bounds.centerY);

          polyBasis.edges.forEach((edge) => {
            const wallCenterX = edge.midX - edge.normalX * (0.25 / 2);
            const wallCenterZ = edge.midZ - edge.normalZ * (0.25 / 2);
            const wallH = (isCutaway && (edge.normalZ > 0.15 || edge.normalX > 0.15))
              ? Math.min(0.45, roomHeight)
              : roomHeight;

            const bsWall = new THREE.Mesh(safeBox(edge.length, wallH, 0.25), bsMat);
            bsWall.position.set(wallCenterX, baseY + slabThickness + wallH / 2, wallCenterZ);
            bsWall.rotation.y = edge.rotationY;
            bsWall.castShadow = !isXRay;
            floorGroup.add(bsWall);
          });
        } else {
          const bsThick = 0.25;
          const bsWalls = [
            { len: W, x: 0, z: D / 2 - bsThick / 2, rotY: 0, isCutFace: true },
            { len: Math.max(0.1, D - 2 * bsThick), x: W / 2 - bsThick / 2, z: 0, rotY: Math.PI / 2, isCutFace: true },
            { len: W, x: 0, z: -D / 2 + bsThick / 2, rotY: Math.PI, isCutFace: false },
            { len: Math.max(0.1, D - 2 * bsThick), x: -W / 2 + bsThick / 2, z: 0, rotY: -Math.PI / 2, isCutFace: false },
          ];
          bsWalls.forEach((bw) => {
            const wallH = (isCutaway && bw.isCutFace) ? Math.min(0.45, roomHeight) : roomHeight;
            const bsWall = new THREE.Mesh(safeBox(bw.len, wallH, bsThick), bsMat);
            bsWall.position.set(bw.x, baseY + slabThickness + wallH / 2, bw.z);
            bsWall.rotation.y = bw.rotY;
            bsWall.castShadow = !isXRay;
            floorGroup.add(bsWall);
          });
        }
      }

      // 7. CONTRACTOR AND OWNER FLAT OVERLAYS (Müteahhit ve Hak Sahibi Daire Bölmeleri)
      const resFloors = hasGroundFloorShop ? Math.max(1, N - 1) : N;
      if (params.showContractorShare3D && !isBasement && !isShopFloor) {
        const resFloorSeq = hasGroundFloorShop ? floorIndex - 1 : floorIndex;
        const totalFlats = resFloors * flatsPerFloor;
        const defaultCount = Math.round(totalFlats * (params.contractorShareRate || 50) / 100);

        const hasLinkedBasementShopAnnex = Boolean(
          hasGroundFloorShop &&
            B > 0 &&
            (params.shopLocation === 'both' ||
              (params.basementConfig && params.basementConfig.some((u) => u.type === 'shop_storage')))
        );
        const hasBasementCommercial =
          B > 0 &&
          (params.basementConfig && params.basementConfig.length > 0
            ? params.basementConfig.some((u) => u.type === 'commercial_shop' || u.type === 'residential')
            : !hasLinkedBasementShopAnnex &&
              (params.basementPurpose === 'commercial_shop' ||
                params.basementPurpose === 'residential' ||
                params.basementPurpose === 'shop'));
        let activeBasementUnitCount = 0;
        if (B > 0) {
          if (params.basementConfig && params.basementConfig.length > 0) {
            activeBasementUnitCount = params.basementConfig.reduce(
              (sum, u) => (u.type === 'residential' || u.type === 'commercial_shop') ? sum + (u.count || 0) : sum,
              0
            );
          } else if (hasBasementCommercial) {
            activeBasementUnitCount = Math.max(1, params.basementShopCount || 1);
          }
        }
        const activeGroundShopCount = hasGroundFloorShop ? Math.max(1, shopCount || 1) : 0;
        const residentialIdOffset = activeBasementUnitCount + activeGroundShopCount;

        if (isCustomPoly && activePolyPts) {
          const bounds = getPolygonBounds(activePolyPts);
          const centroid = getPolygonCentroid(activePolyPts);
          const sliceCount = Math.max(1, Math.min(4, flatsPerFloor));

          const slices: Array<Array<{ x: number; y: number }>> = [];
          if (sliceCount === 1) {
            slices.push(activePolyPts);
          } else if (sliceCount === 2) {
            slices.push(
              clipPolygonHalfPlane2D(activePolyPts, -1, 0, centroid.x),
              clipPolygonHalfPlane2D(activePolyPts, 1, 0, -centroid.x)
            );
          } else if (sliceCount === 3) {
            const frontHalf = clipPolygonHalfPlane2D(activePolyPts, 0, 1, -centroid.y);
            slices.push(
              clipPolygonHalfPlane2D(frontHalf, -1, 0, centroid.x),
              clipPolygonHalfPlane2D(frontHalf, 1, 0, -centroid.x),
              clipPolygonHalfPlane2D(activePolyPts, 0, -1, centroid.y)
            );
          } else {
            const frontHalf = clipPolygonHalfPlane2D(activePolyPts, 0, 1, -centroid.y);
            const rearHalf = clipPolygonHalfPlane2D(activePolyPts, 0, -1, centroid.y);
            slices.push(
              clipPolygonHalfPlane2D(frontHalf, -1, 0, centroid.x),
              clipPolygonHalfPlane2D(frontHalf, 1, 0, -centroid.x),
              clipPolygonHalfPlane2D(rearHalf, -1, 0, centroid.x),
              clipPolygonHalfPlane2D(rearHalf, 1, 0, -centroid.x)
            );
          }

          slices.forEach((rawSlice, flatSeq) => {
            const slicePts = rawSlice.length >= 3 ? insetPolygon2D(rawSlice, 0.14) : [];
            if (slicePts.length < 3) return;
            const flatSeqIndex = resFloorSeq * flatsPerFloor + flatSeq + 1;
            const flatId = residentialIdOffset + flatSeqIndex;
            const isContractor = params.contractorFlatIds && params.contractorFlatIds.length > 0
              ? params.contractorFlatIds.includes(flatId)
              : flatSeqIndex > (totalFlats - defaultCount);

            const overlayColor = isContractor ? 0xf59e0b : 0x10b981;
            const shape = createShapeFromPolygon(slicePts, bounds.centerX, bounds.centerY);
            const overlayGeo = new THREE.ExtrudeGeometry(shape, { depth: roomHeight * 0.92, bevelEnabled: false });
            const overlayMat = new THREE.MeshBasicMaterial({
              color: overlayColor,
              transparent: true,
              opacity: isContractor ? 0.35 : 0.16,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            const overlayMesh = new THREE.Mesh(overlayGeo, overlayMat);
            overlayMesh.rotation.x = Math.PI / 2;
            overlayMesh.position.set(0, baseY + slabThickness + roomHeight * 0.92, 0);
            floorGroup.add(overlayMesh);

            const wire = new THREE.LineSegments(
              new THREE.EdgesGeometry(overlayGeo),
              new THREE.LineBasicMaterial({ color: overlayColor, transparent: true, opacity: 0.85 })
            );
            wire.rotation.x = Math.PI / 2;
            wire.position.set(0, baseY + slabThickness + roomHeight * 0.92, 0);
            floorGroup.add(wire);
          });
        } else {
          for (let flatSeq = 0; flatSeq < flatsPerFloor; flatSeq++) {
            const flatSeqIndex = resFloorSeq * flatsPerFloor + flatSeq + 1;
            const flatId = residentialIdOffset + flatSeqIndex;
            const isContractor = params.contractorFlatIds && params.contractorFlatIds.length > 0
              ? params.contractorFlatIds.includes(flatId)
              : flatSeqIndex > (totalFlats - defaultCount);

            // Get dimensions and center offsets for this specific apartment zone
            let zoneW = floorW * 0.95;
            let zoneD = floorD * 0.95;
            let zoneX = floorCenterX;
            let zoneZ = floorCenterZ;

            if (flatsPerFloor === 2) {
              zoneW = floorW * 0.44;
              zoneX = floorCenterX + ((flatSeq === 0) ? -floorW / 4 : floorW / 4);
            } else if (flatsPerFloor === 3) {
              if (flatSeq === 0) { // Left Front
                zoneW = floorW * 0.42;
                zoneD = floorD * 0.44;
                zoneX = floorCenterX - floorW * 0.24;
                zoneZ = floorCenterZ + floorD / 4;
              } else if (flatSeq === 1) { // Right Front
                zoneW = floorW * 0.42;
                zoneD = floorD * 0.44;
                zoneX = floorCenterX + floorW * 0.24;
                zoneZ = floorCenterZ + floorD / 4;
              } else { // Rear
                zoneW = floorW * 0.85;
                zoneD = floorD * 0.44;
                zoneX = floorCenterX;
                zoneZ = floorCenterZ - floorD / 4;
              }
            } else if (flatsPerFloor === 4) {
              zoneW = floorW * 0.44;
              zoneD = floorD * 0.44;
              if (flatSeq === 0) { // Front Left
                zoneX = floorCenterX - floorW / 4;
                zoneZ = floorCenterZ + floorD / 4;
              } else if (flatSeq === 1) { // Front Right
                zoneX = floorCenterX + floorW / 4;
                zoneZ = floorCenterZ + floorD / 4;
              } else if (flatSeq === 2) { // Rear Left
                zoneX = floorCenterX - floorW / 4;
                zoneZ = floorCenterZ - floorD / 4;
              } else { // Rear Right
                zoneX = floorCenterX + floorW / 4;
                zoneZ = floorCenterZ - floorD / 4;
              }
            }

            // Create translucent overlay box
            const overlayGeo = safeBox(zoneW, roomHeight * 0.92, zoneD);
            const overlayColor = isContractor ? 0xf59e0b : 0x10b981; // Orange vs Emerald Green
            const overlayMat = new THREE.MeshBasicMaterial({
              color: overlayColor,
              transparent: true,
              opacity: isContractor ? 0.35 : 0.15,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            const overlayMesh = new THREE.Mesh(overlayGeo, overlayMat);
            overlayMesh.position.set(zoneX, midY, zoneZ);
            floorGroup.add(overlayMesh);

            // Technical wireframe around the box to make it look premium
            const edgesGeo = new THREE.EdgesGeometry(overlayGeo);
            const edgesMat = new THREE.LineBasicMaterial({
              color: overlayColor,
              linewidth: 1.5,
              transparent: true,
              opacity: 0.8,
            });
            const wireframe = new THREE.LineSegments(edgesGeo, edgesMat);
            wireframe.position.set(zoneX, midY, zoneZ);
            floorGroup.add(wireframe);
          }
        }
      }

      buildingGroup.add(floorGroup);
    }

    // 8. ROOF TYPES: GABLE, FLAT, MANSARD, DUPLEX PENTHOUSE
    // (Only render roof if not isolated to a lower floor or cutaway)
    const shouldRenderRoof = selectedFloor === 'all' || selectedFloor === N - 1;
    if (shouldRenderRoof && !isCutaway) {
      const topFloorY = floorBaseYs[totalFloors - 1] + floorHeights[totalFloors - 1] + slabThickness;
      const roofGroup = new THREE.Group();
      roofGroup.name = 'RoofGroup';
      roofGroup.userData = {
        isRoofGroup: true,
        floorOrderFromGround: totalFloors - 1 - B,
      };
      roofGroup.position.y = (totalFloors - 1 - B) * (explodeRatioRef.current * 4.5);

      const isTopFloorCantilever = totalFloors >= 2 && hasCantilever;
      let topFloorW = W;
      let topFloorD = D;
      let topFloorCenterX = 0;
      let topFloorCenterZ = 0;
      if (isTopFloorCantilever) {
        topFloorW = W + cR + cL;
        topFloorD = D + cF + cB;
        topFloorCenterX = (cR - cL) / 2;
        topFloorCenterZ = (cF - cB) / 2;
      }

      // 50cm standard Turkish eaves overhang (Çatı Saçağı)
      const eavesOverhang = 0.5;

      const roofPolyPts = (isCustomPoly && activePolyPts)
        ? (isTopFloorCantilever ? createOffsetPolygon(activePolyPts, (i) => getFacadeCantilever(i)) : activePolyPts)
        : null;

      const minSpan = isCustomPoly && roofPolyPts
        ? Math.min(getPolygonBounds(roofPolyPts).width, getPolygonBounds(roofPolyPts).depth)
        : Math.min(topFloorW, topFloorD);

      if (roofType === 'gable') {
        // 1. Classic Turkish Gable / Kırma Çatı
        const roofHeight = Math.max(1.8, Math.min(4.2, minSpan * 0.28 + 0.8));
        if (isCustomPoly && roofPolyPts && basePolyBounds) {
          const roofGeo = createPolygonHipRoofGeometry(roofPolyPts, basePolyBounds.centerX, basePolyBounds.centerY, roofHeight, eavesOverhang, 0.25);
          const roofMesh = new THREE.Mesh(roofGeo, roofMaterial);
          roofMesh.position.set(0, topFloorY, 0);
          roofMesh.castShadow = true;
          roofGroup.add(roofMesh);
        } else {
          const roofGeom = createRectangularHipRoofGeometry(topFloorW, topFloorD, roofHeight, eavesOverhang);
          const roofMesh = new THREE.Mesh(roofGeom, roofMaterial);
          roofMesh.position.set(topFloorCenterX, topFloorY, topFloorCenterZ);
          roofMesh.castShadow = true;
          roofGroup.add(roofMesh);
        }
      } else if (roofType === 'mansard') {
        // 2. MANSARD ROOF (Fransız Mansart Çatı - Dik Alt Eğimler + Üst Kırma Başlık + Güvercinlik Pencereleri)
        const mansardLowerH = Math.max(2.0, Math.min(3.5, minSpan * 0.22 + 0.8));
        const upperHeight = Math.min(0.8, minSpan * 0.08);
        const mansardInset = Math.min(1.25, minSpan * 0.2);

        if (isCustomPoly && roofPolyPts && basePolyBounds) {
          const bounds = basePolyBounds;
          const lowerGeo = createPolygonHipRoofGeometry(
            roofPolyPts,
            bounds.centerX,
            bounds.centerY,
            mansardLowerH,
            eavesOverhang,
            Math.max(0.28, 1 - (mansardInset * 2) / Math.max(2, minSpan))
          );
          const lowerMesh = new THREE.Mesh(lowerGeo, roofMaterial);
          lowerMesh.position.set(0, topFloorY, 0);
          lowerMesh.castShadow = true;
          roofGroup.add(lowerMesh);

          const shoulderPts = insetPolygon2D(roofPolyPts, mansardInset);
          if (shoulderPts.length >= 3) {
            const upperGeo = createPolygonHipRoofGeometry(shoulderPts, bounds.centerX, bounds.centerY, upperHeight, 0, 0.25);
            const upperMesh = new THREE.Mesh(upperGeo, roofMaterial);
            upperMesh.position.set(0, topFloorY + mansardLowerH, 0);
            upperMesh.castShadow = true;
            roofGroup.add(upperMesh);
          }

          // Rotated dormers aligned strictly along entrance edge
          const polyBasis = computePolygonEdgeBasis(roofPolyPts, bounds.centerX, bounds.centerY);
          const mainEntranceIdx = params.mainEntranceFacadeIndex || 0;
          const mainEdge = polyBasis.edges[mainEntranceIdx % polyBasis.edges.length] || polyBasis.edges[0];
          if (mainEdge && mainEdge.length >= 2.2) {
            const dormerCount = Math.max(1, Math.floor(mainEdge.length / 4));
            const dormerW = Math.min(1.2, mainEdge.length * 0.3);
            const dormerH = 1.4;
            const dormerD = 1.1;

            for (let d = 0; d < dormerCount; d++) {
              const t = (d + 1) / (dormerCount + 1);
              const px = mainEdge.x1 + t * mainEdge.dx + mainEdge.inwardX * (dormerD * 0.4);
              const pz = mainEdge.z1 + t * mainEdge.dz + mainEdge.inwardZ * (dormerD * 0.4);

              const dormerGroup = new THREE.Group();
              dormerGroup.position.set(px, topFloorY, pz);
              dormerGroup.rotation.y = mainEdge.rotationY;

              const dBody = new THREE.Mesh(safeBox(dormerW, dormerH, dormerD), wallMaterial);
              dBody.position.set(0, dormerH / 2 + 0.3, 0);
              dBody.castShadow = true;
              dormerGroup.add(dBody);

              const dGlass = new THREE.Mesh(safeBox(dormerW * 0.75, dormerH * 0.7, 0.05), glassMaterial);
              dGlass.position.set(0, dormerH / 2 + 0.3, dormerD / 2 + 0.02);
              dormerGroup.add(dGlass);

              const dRoofGeo = safeCone(dormerW * 0.8, 0.5, 4);
              dRoofGeo.rotateY(Math.PI / 4);
              const dRoof = new THREE.Mesh(dRoofGeo, roofMaterial);
              dRoof.position.set(0, dormerH + 0.3 + 0.25, 0);
              dormerGroup.add(dRoof);

              roofGroup.add(dormerGroup);
            }
          }
        } else {
          const lowerHalfW = topFloorW / 2 + eavesOverhang;
          const lowerHalfD = topFloorD / 2 + eavesOverhang;
          const shoulderHalfW = lowerHalfW - mansardInset;
          const shoulderHalfD = lowerHalfD - mansardInset;
          const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
          const outer = corners.map(([x, z]) => [x * lowerHalfW, 0, z * lowerHalfD]);
          const shoulder = corners.map(([x, z]) => [x * shoulderHalfW, mansardLowerH, z * shoulderHalfD]);
          const positions: number[] = [];
          for (let i = 0; i < corners.length; i++) {
            const next = (i + 1) % corners.length;
            positions.push(...outer[i], ...outer[next], ...shoulder[next]);
            positions.push(...outer[i], ...shoulder[next], ...shoulder[i]);
          }

          const lowerGeo = new THREE.BufferGeometry();
          setRoofGeometrySurface(lowerGeo, positions);
          const lowerMesh = new THREE.Mesh(lowerGeo, roofMaterial);
          lowerMesh.position.set(topFloorCenterX, topFloorY, topFloorCenterZ);
          lowerMesh.castShadow = true;
          roofGroup.add(lowerMesh);

          const upperGeo = createRectangularHipRoofGeometry(shoulderHalfW * 2, shoulderHalfD * 2, upperHeight, 0);
          const upperMesh = new THREE.Mesh(upperGeo, roofMaterial);
          upperMesh.position.set(topFloorCenterX, topFloorY + mansardLowerH, topFloorCenterZ);
          upperMesh.castShadow = true;
          roofGroup.add(upperMesh);

          const dormerCount = Math.max(2, Math.floor(topFloorW / 4));
          const dormerW = 1.2;
          const dormerH = 1.4;
          const dormerD = 1.1;

          for (let d = 0; d < dormerCount; d++) {
            const dx = topFloorCenterX - topFloorW / 2 + (topFloorW / (dormerCount + 1)) * (d + 1);

            const dBodyGeo = safeBox(dormerW, dormerH, dormerD);
            const dBody = new THREE.Mesh(dBodyGeo, wallMaterial);
            dBody.position.set(dx, topFloorY + dormerH / 2 + 0.3, topFloorCenterZ + topFloorD / 2 - dormerD / 2 + 0.1);
            dBody.castShadow = true;
            roofGroup.add(dBody);

            const dGlassGeo = safeBox(dormerW * 0.75, dormerH * 0.7, 0.05);
            const dGlass = new THREE.Mesh(dGlassGeo, glassMaterial);
            dGlass.position.set(dx, topFloorY + dormerH / 2 + 0.3, topFloorCenterZ + topFloorD / 2 + 0.12);
            roofGroup.add(dGlass);

            const dRoofGeo = safeCone(dormerW * 0.8, 0.5, 4);
            dRoofGeo.rotateY(Math.PI / 4);
            const dRoof = new THREE.Mesh(dRoofGeo, roofMaterial);
            dRoof.position.set(dx, topFloorY + dormerH + 0.3 + 0.25, topFloorCenterZ + topFloorD / 2 - dormerD / 2 + 0.1);
            roofGroup.add(dRoof);
          }
        }
      } else if (roofType === 'duplex') {
        // 3. DUPLEX PENTHOUSE ROOF (Çatı Dubleksi - Teras, Pergola, Çatı Katı Dairesi)
        const duplexFloorH = 2.7;
        const terraceDepth = topFloorD * 0.45;
        const livingDepth = topFloorD - terraceDepth;

        if (isCustomPoly && roofPolyPts && basePolyBounds) {
          const bounds = basePolyBounds;
          const centroid = getPolygonCentroid(roofPolyPts);
          const insetDuplexPts = insetPolygon2D(roofPolyPts, Math.min(0.85, minSpan * 0.12));

          // Clip penthouse living mass to rear half relative to entrance facade normal so L/U/T cutouts never overhang
          const polyBasis = computePolygonEdgeBasis(roofPolyPts, bounds.centerX, bounds.centerY);
          const entIdx = params.mainEntranceFacadeIndex || 0;
          const entEdge = polyBasis.edges[entIdx % polyBasis.edges.length] || polyBasis.edges[0];
          const inX = entEdge ? entEdge.inwardX : 0;
          const inY = entEdge ? entEdge.inwardZ : -1;
          const clippedRearPts = clipPolygonHalfPlane2D(
            insetDuplexPts,
            inX,
            inY,
            -(inX * centroid.x + inY * centroid.y)
          );
          const livingPts = clippedRearPts.length >= 3 ? clippedRearPts : insetDuplexPts;

          if (livingPts.length >= 3) {
            const livingShape = createShapeFromPolygon(livingPts, bounds.centerX, bounds.centerY);
            const livingGeo = new THREE.ExtrudeGeometry(livingShape, { depth: duplexFloorH, bevelEnabled: false });
            const livingMesh = new THREE.Mesh(livingGeo, wallMaterial);
            livingMesh.rotation.x = Math.PI / 2;
            livingMesh.position.set(0, topFloorY + duplexFloorH, 0);
            livingMesh.castShadow = true;
            roofGroup.add(livingMesh);

            const capGeo = new THREE.ExtrudeGeometry(livingShape, { depth: 0.18, bevelEnabled: false });
            const capMesh = new THREE.Mesh(capGeo, roofMaterial);
            capMesh.rotation.x = Math.PI / 2;
            capMesh.position.set(0, topFloorY + duplexFloorH + 0.18, 0);
            capMesh.castShadow = true;
            roofGroup.add(capMesh);
          }

          // Terrace glass perimeter railing on outer polygon roof slab edges
          const railH = 1.05;
          polyBasis.edges.forEach((edge) => {
            const wallCenterX = edge.midX - edge.normalX * 0.08;
            const wallCenterZ = edge.midZ - edge.normalZ * 0.08;
            const rail = new THREE.Mesh(safeBox(edge.length, railH, 0.04), glassMaterial);
            rail.position.set(wallCenterX, topFloorY + railH / 2, wallCenterZ);
            rail.rotation.y = edge.rotationY;
            roofGroup.add(rail);

            const handrail = new THREE.Mesh(safeBox(edge.length + 0.02, 0.05, 0.08), antraciteAluminumMat);
            handrail.position.set(wallCenterX, topFloorY + railH, wallCenterZ);
            handrail.rotation.y = edge.rotationY;
            roofGroup.add(handrail);
          });
        } else {
          // Duplex Enclosed Penthouse Living Suite (Back half)
          const livingGeo = safeBox(topFloorW * 0.85, duplexFloorH, livingDepth);
          const livingMesh = new THREE.Mesh(livingGeo, wallMaterial);
          livingMesh.position.set(topFloorCenterX, topFloorY + duplexFloorH / 2, topFloorCenterZ - terraceDepth / 2);
          livingMesh.castShadow = true;
          roofGroup.add(livingMesh);

          const slidingGlassGeo = safeBox(topFloorW * 0.7, duplexFloorH * 0.85, 0.06);
          const slidingGlass = new THREE.Mesh(slidingGlassGeo, glassMaterial);
          slidingGlass.position.set(topFloorCenterX, topFloorY + duplexFloorH * 0.48, topFloorCenterZ - terraceDepth / 2 + livingDepth / 2);
          roofGroup.add(slidingGlass);

          const pRoofGeo = safeBox(topFloorW * 0.9, 0.2, livingDepth + 0.4);
          const pRoof = new THREE.Mesh(pRoofGeo, roofMaterial);
          pRoof.position.set(topFloorCenterX, topFloorY + duplexFloorH + 0.1, topFloorCenterZ - terraceDepth / 2);
          pRoof.rotation.x = -0.05;
          roofGroup.add(pRoof);

          const skyGeo = safeBox(1.4, 0.15, 1.2);
          const skyMesh = new THREE.Mesh(skyGeo, glassMaterial);
          skyMesh.position.set(topFloorCenterX + topFloorW * 0.22, topFloorY + duplexFloorH + 0.25, topFloorCenterZ - terraceDepth / 2);
          skyMesh.rotation.x = -0.05;
          roofGroup.add(skyMesh);

          const terraceSlabGeo = safeBox(topFloorW, 0.12, terraceDepth);
          const terraceSlab = new THREE.Mesh(terraceSlabGeo, stepMat);
          terraceSlab.position.set(topFloorCenterX, topFloorY + 0.06, topFloorCenterZ + topFloorD / 2 - terraceDepth / 2);
          roofGroup.add(terraceSlab);

          const railH = 1.1;
          const terraceFrontRailGeo = safeBox(topFloorW, railH, 0.05);
          const terraceFrontRail = new THREE.Mesh(terraceFrontRailGeo, glassMaterial);
          terraceFrontRail.position.set(topFloorCenterX, topFloorY + 0.12 + railH / 2, topFloorCenterZ + topFloorD / 2);
          roofGroup.add(terraceFrontRail);

          const pergolaBeamCount = 7;
          const beamGeo = safeBox(0.12, 0.22, terraceDepth * 0.85);
          for (let b = 0; b < pergolaBeamCount; b++) {
            const bx = topFloorCenterX - topFloorW * 0.35 + (topFloorW * 0.7 / (pergolaBeamCount - 1)) * b;
            const beam = new THREE.Mesh(beamGeo, woodMaterial);
            beam.position.set(bx, topFloorY + 2.5, topFloorCenterZ + topFloorD / 2 - terraceDepth / 2);
            beam.castShadow = true;
            roofGroup.add(beam);
          }

          const postGeo = safeBox(0.16, 2.5, 0.16);
          const post1 = new THREE.Mesh(postGeo, woodMaterial);
          post1.position.set(topFloorCenterX - topFloorW * 0.35, topFloorY + 1.25, topFloorCenterZ + topFloorD / 2 - 0.2);
          roofGroup.add(post1);

          const post2 = new THREE.Mesh(postGeo, woodMaterial);
          post2.position.set(topFloorCenterX + topFloorW * 0.35, topFloorY + 1.25, topFloorCenterZ + topFloorD / 2 - 0.2);
          roofGroup.add(post2);
        }
      } else {
        // 4. Flat Roof with Parapet (Teras Çatı)
        const parapetHeight = 0.9;
        if (isCustomPoly && roofPolyPts && basePolyBounds) {
          const bounds = basePolyBounds;
          const polyBasis = computePolygonEdgeBasis(roofPolyPts, bounds.centerX, bounds.centerY);

          polyBasis.edges.forEach((edge) => {
            const wallCenterX = edge.midX - edge.normalX * (0.22 / 2);
            const wallCenterZ = edge.midZ - edge.normalZ * (0.22 / 2);

            const pWall = new THREE.Mesh(safeBox(edge.length, parapetHeight, 0.22), parapetSolidMat);
            pWall.position.set(wallCenterX, topFloorY + parapetHeight / 2, wallCenterZ);
            pWall.rotation.y = edge.rotationY;
            pWall.castShadow = true;
            roofGroup.add(pWall);

            const pCap = new THREE.Mesh(safeBox(edge.length + 0.04, 0.08, 0.28), frameMaterial);
            pCap.position.set(wallCenterX, topFloorY + parapetHeight + 0.04, wallCenterZ);
            pCap.rotation.y = edge.rotationY;
            roofGroup.add(pCap);
          });
        } else {
          const parapetGeo = safeBox(topFloorW, parapetHeight, topFloorD);
          const parapetEdges = new THREE.EdgesGeometry(parapetGeo);
          const parapetLine = new THREE.LineSegments(parapetEdges, balconyEdgeLineMat);
          parapetLine.position.set(topFloorCenterX, topFloorY + parapetHeight / 2, topFloorCenterZ);
          roofGroup.add(parapetLine);
        }
      }

      buildingGroup.add(roofGroup);
    }

    // -------------------------------------------------------------------------
    // HATA AYIKLAMA KATMANI (DEBUG OVERLAY) - Geometrik Sınırlar & Kesişim Noktaları
    // -------------------------------------------------------------------------
    if (effectiveDebugOverlay) {
      const debugGroup = new THREE.Group();

      let bbMinX = -W / 2;
      let bbMaxX = W / 2;
      let bbMinZ = -D / 2;
      let bbMaxZ = D / 2;

      if (isCustomPoly && activePolyPts) {
        const bounds = getPolygonBounds(activePolyPts);
        bbMinX = bounds.minX - bounds.centerX;
        bbMaxX = bounds.maxX - bounds.centerX;
        bbMinZ = bounds.minY - bounds.centerY;
        bbMaxZ = bounds.maxY - bounds.centerY;
      }

      const totalBuildingH = floorBaseYs[totalFloors - 1] + floorHeights[totalFloors - 1];
      const roofH = roofType !== 'flat' ? 2.8 : 0.2;
      const bbMinY = 0;
      const bbMaxY = totalBuildingH + roofH;

      const bbWidth = bbMaxX - bbMinX;
      const bbDepth = bbMaxZ - bbMinZ;
      const bbHeight = bbMaxY - bbMinY;

      // 1. 3D Global Geometrik Sınır Kutusu (Bounding Box Wireframe)
      const bbBoxGeo = safeBox(bbWidth + 0.4, bbHeight, bbDepth + 0.4);
      const bbBoxEdges = new THREE.EdgesGeometry(bbBoxGeo);
      const bbBoxLineMat = new THREE.LineBasicMaterial({ color: 0x00f0ff, linewidth: 2 });
      const bbBoxLine = new THREE.LineSegments(bbBoxEdges, bbBoxLineMat);
      bbBoxLine.position.set((bbMinX + bbMaxX) / 2, (bbMinY + bbMaxY) / 2, (bbMinZ + bbMaxZ) / 2);
      debugGroup.add(bbBoxLine);

      // 8 Köşe Sınır Noktaları
      const cornerGeo = new THREE.SphereGeometry(0.18, 8, 8);
      const cyanMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
      const cornerCoords = [
        [bbMinX - 0.2, bbMinY, bbMinZ - 0.2],
        [bbMaxX + 0.2, bbMinY, bbMinZ - 0.2],
        [bbMinX - 0.2, bbMinY, bbMaxZ + 0.2],
        [bbMaxX + 0.2, bbMinY, bbMaxZ + 0.2],
        [bbMinX - 0.2, bbMaxY, bbMinZ - 0.2],
        [bbMaxX + 0.2, bbMaxY, bbMinZ - 0.2],
        [bbMinX - 0.2, bbMaxY, bbMaxZ + 0.2],
        [bbMaxX + 0.2, bbMaxY, bbMaxZ + 0.2],
      ];
      cornerCoords.forEach(([cx, cy, cz]) => {
        const cMesh = new THREE.Mesh(cornerGeo, cyanMat);
        cMesh.position.set(cx, cy, cz);
        debugGroup.add(cMesh);
      });

      // 2. Kat Tablaları Sınır Hatları & Köşe Düğümleri
      const slabCornerGeo = new THREE.SphereGeometry(0.16, 8, 8);
      const limeMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
      const lineSlabMat = new THREE.LineBasicMaterial({ color: 0x10b981 });

      floorBaseYs.forEach((yLevel) => {
        if (isCustomPoly && activePolyPts) {
          const bounds = getPolygonBounds(activePolyPts);
          const points3D = activePolyPts.map(p => new THREE.Vector3(p.x - bounds.centerX, yLevel, p.y - bounds.centerY));
          points3D.push(points3D[0]);
          const slabLineGeo = new THREE.BufferGeometry().setFromPoints(points3D);
          const slabLine = new THREE.Line(slabLineGeo, lineSlabMat);
          debugGroup.add(slabLine);

          points3D.slice(0, -1).forEach(pt => {
            const nodeMesh = new THREE.Mesh(slabCornerGeo, limeMat);
            nodeMesh.position.copy(pt);
            debugGroup.add(nodeMesh);
          });
        } else {
          const rectBoxGeo = safeBox(W, 0.05, D);
          const rectEdges = new THREE.EdgesGeometry(rectBoxGeo);
          const rectLine = new THREE.LineSegments(rectEdges, lineSlabMat);
          rectLine.position.set(0, yLevel, 0);
          debugGroup.add(rectLine);

          [
            [-W / 2, yLevel, -D / 2],
            [W / 2, yLevel, -D / 2],
            [-W / 2, yLevel, D / 2],
            [W / 2, yLevel, D / 2],
          ].forEach(([kx, ky, kz]) => {
            const nodeMesh = new THREE.Mesh(slabCornerGeo, limeMat);
            nodeMesh.position.set(kx, ky, kz);
            debugGroup.add(nodeMesh);
          });
        }
      });

      // 3. Çatı ve En Üst Kat Tablası Kesişim Noktaları
      const topSlabY = totalBuildingH;
      const roofPeakY = topSlabY + roofH;

      const roofIntersectGeo = new THREE.SphereGeometry(0.22, 10, 10);
      const redIntersectMat = new THREE.MeshBasicMaterial({ color: 0xff0055 });
      const magentaPeakMat = new THREE.MeshBasicMaterial({ color: 0xec4899 });

      const isTopFloorCantilever = totalFloors >= 2 && hasCantilever;
      let topFloorW = W;
      let topFloorD = D;
      let topFloorCenterX = 0;
      let topFloorCenterZ = 0;
      if (isTopFloorCantilever) {
        topFloorW = W + cR + cL;
        topFloorD = D + cF + cB;
        topFloorCenterX = (cR - cL) / 2;
        topFloorCenterZ = (cF - cB) / 2;
      }
      const eavesOverhang = 0.5;

      if (isCustomPoly && activePolyPts) {
        const bounds = getPolygonBounds(activePolyPts);
        activePolyPts.forEach((p) => {
          const eX = p.x - bounds.centerX;
          const eZ = p.y - bounds.centerY;

          const eMesh = new THREE.Mesh(roofIntersectGeo, redIntersectMat);
          eMesh.position.set(eX, topSlabY, eZ);
          debugGroup.add(eMesh);

          const vLineGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(eX, topSlabY, eZ),
            new THREE.Vector3(eX, roofPeakY, eZ),
          ]);
          const vLineMat = new THREE.LineDashedMaterial({ color: 0xff0055, dashSize: 0.3, gapSize: 0.2 });
          const vLine = new THREE.Line(vLineGeo, vLineMat);
          vLine.computeLineDistances();
          debugGroup.add(vLine);
        });

        const centroid = getPolygonCentroid(activePolyPts);
        const pMesh = new THREE.Mesh(roofIntersectGeo, magentaPeakMat);
        pMesh.position.set(centroid.x - bounds.centerX, roofPeakY, centroid.y - bounds.centerY);
        debugGroup.add(pMesh);
      } else {
        const eaveNodes = [
          [topFloorCenterX - topFloorW / 2 - eavesOverhang, topSlabY, topFloorCenterZ - topFloorD / 2 - eavesOverhang],
          [topFloorCenterX + topFloorW / 2 + eavesOverhang, topSlabY, topFloorCenterZ - topFloorD / 2 - eavesOverhang],
          [topFloorCenterX - topFloorW / 2 - eavesOverhang, topSlabY, topFloorCenterZ + topFloorD / 2 + eavesOverhang],
          [topFloorCenterX + topFloorW / 2 + eavesOverhang, topSlabY, topFloorCenterZ + topFloorD / 2 + eavesOverhang],
        ];

        let r1X = topFloorCenterX, r2X = topFloorCenterX, r1Z = topFloorCenterZ, r2Z = topFloorCenterZ;
        if (topFloorW >= topFloorD) {
          const ridgeHalfLen = Math.max(0.1, (topFloorW - topFloorD) / 2);
          r1X = topFloorCenterX - ridgeHalfLen;
          r2X = topFloorCenterX + ridgeHalfLen;
        } else {
          const ridgeHalfLen = Math.max(0.1, (topFloorD - topFloorW) / 2);
          r1Z = topFloorCenterZ - ridgeHalfLen;
          r2Z = topFloorCenterZ + ridgeHalfLen;
        }

        eaveNodes.forEach(([ex, ey, ez]) => {
          const eMesh = new THREE.Mesh(roofIntersectGeo, redIntersectMat);
          eMesh.position.set(ex, ey, ez);
          debugGroup.add(eMesh);

          const targetRidgeX = ex < 0 ? r1X : r2X;
          const targetRidgeZ = topFloorW >= topFloorD ? topFloorCenterZ : (ez < topFloorCenterZ ? r1Z : r2Z);

          const lineGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(ex, ey, ez),
            new THREE.Vector3(targetRidgeX, roofPeakY, targetRidgeZ),
          ]);
          const lineMat = new THREE.LineBasicMaterial({ color: 0xff0055 });
          const lineMesh = new THREE.Line(lineGeo, lineMat);
          debugGroup.add(lineMesh);
        });

        const ridgeMesh1 = new THREE.Mesh(roofIntersectGeo, magentaPeakMat);
        ridgeMesh1.position.set(r1X, roofPeakY, r1Z);
        debugGroup.add(ridgeMesh1);

        const ridgeMesh2 = new THREE.Mesh(roofIntersectGeo, magentaPeakMat);
        ridgeMesh2.position.set(r2X, roofPeakY, r2Z);
        debugGroup.add(ridgeMesh2);

        // Visual Eaves Boundary Box (dashed line segments) in 3D representing the limit
        const limitW = topFloorW + 2 * eavesOverhang;
        const limitD = topFloorD + 2 * eavesOverhang;
        const limitBoxGeo = safeBox(limitW, totalBuildingH + roofH, limitD);
        const limitEdges = new THREE.EdgesGeometry(limitBoxGeo);
        const limitLineMat = new THREE.LineDashedMaterial({
          color: 0xff0055,
          dashSize: 0.5,
          gapSize: 0.2,
        });
        const limitLine = new THREE.LineSegments(limitEdges, limitLineMat);
        limitLine.computeLineDistances();
        limitLine.position.set(topFloorCenterX, (totalBuildingH + roofH) / 2, topFloorCenterZ);
        debugGroup.add(limitLine);
      }

      buildingGroup.add(debugGroup);
    }

    // 6.3 Render Roads
    if (roadsGroupRef.current) {
      const roadsGroup = roadsGroupRef.current;
      // Clear existing roads and dispose GPU resources
      while (roadsGroup.children.length > 0) {
        const child = roadsGroup.children[0];
        child.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => {
              const stdMat = m as THREE.MeshStandardMaterial;
              if (stdMat.map) stdMat.map.dispose();
              if (stdMat.emissiveMap && stdMat.emissiveMap !== stdMat.map) stdMat.emissiveMap.dispose();
              m.dispose();
            });
          }
        });
        roadsGroup.remove(child);
      }

      const activeFacadeCount = isCustomPoly && activePolyPts ? activePolyPts.length : 4;
      const validRoads = filterValidRoads(params.roads, activeFacadeCount);
      if (validRoads.length > 0) {
        const roadPolyBasis = (isCustomPoly && activePolyPts && basePolyBounds)
          ? computePolygonEdgeBasis(activePolyPts, basePolyBounds.centerX, basePolyBounds.centerY)
          : null;

        validRoads.forEach((road) => {
          const roadWidth = road.width || 7;
          const roadLength = 300;
          const hasCenterLine = road.type !== 'street';
          const facadeCantilever = getFacadeCantilever(road.facadeIndex);

          let anchorX = 0;
          let anchorZ = 0;
          let normalX = 0;
          let normalZ = 1;

          if (roadPolyBasis) {
            const edge = roadPolyBasis.edges[road.facadeIndex];
            if (!edge) return;
            anchorX = edge.midX;
            anchorZ = edge.midZ;
            normalX = edge.normalX;
            normalZ = edge.normalZ;
          } else {
            if (road.facadeIndex === 0) {
              anchorZ = D / 2;
              normalX = 0; normalZ = 1;
            } else if (road.facadeIndex === 1) {
              anchorX = W / 2;
              normalX = 1; normalZ = 0;
            } else if (road.facadeIndex === 2) {
              anchorZ = -D / 2;
              normalX = 0; normalZ = -1;
            } else if (road.facadeIndex === 3) {
              anchorX = -W / 2;
              normalX = -1; normalZ = 0;
            }
          }

          const placement = computeRoadPlacement(
            anchorX,
            anchorZ,
            normalX,
            normalZ,
            roadWidth,
            facadeCantilever,
            2.5,
            hasCenterLine
          );

          const roadGroup = new THREE.Group();
          roadGroup.position.set(placement.posX, 0, placement.posZ);
          roadGroup.rotation.y = placement.headingY;

          // Road Surface
          const roadGeo = new THREE.PlaneGeometry(roadLength, roadWidth);
          const roadMat = new THREE.MeshStandardMaterial({
            color: 0x334155,
            roughness: 0.9,
            metalness: 0.05,
          });
          const roadMesh = new THREE.Mesh(roadGeo, roadMat);
          roadMesh.rotation.x = -Math.PI / 2;
          roadMesh.position.set(0, 0.005, 0);
          roadMesh.receiveShadow = true;
          roadGroup.add(roadMesh);

          // Road Markings (White center line)
          if (hasCenterLine) {
            const lineGeo = new THREE.PlaneGeometry(roadLength, 0.15);
            const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 });
            const lineMesh = new THREE.Mesh(lineGeo, lineMat);
            lineMesh.rotation.x = -Math.PI / 2;
            lineMesh.position.set(0, 0.012, 0);
            roadGroup.add(lineMesh);
          }

          // Side Curbs / Sidewalks (Tretuvar)
          const swGeo = new THREE.PlaneGeometry(roadLength, placement.sidewalkWidth);
          const swMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });

          const s1 = new THREE.Mesh(swGeo, swMat);
          s1.rotation.x = -Math.PI / 2;
          s1.position.set(0, 0.05, placement.nearSidewalkLocalZ);
          s1.receiveShadow = true;
          roadGroup.add(s1);

          const s2 = new THREE.Mesh(swGeo, swMat);
          s2.rotation.x = -Math.PI / 2;
          s2.position.set(0, 0.05, placement.farSidewalkLocalZ);
          s2.receiveShadow = true;
          roadGroup.add(s2);

          // Road-surface painted street name (directly on asphalt, aligned parallel with facade)
          const roadTypeLabel = road.type === 'highway' ? 'Bulvar / Anayol' : road.type === 'avenue' ? 'Cadde' : road.type === 'road' ? 'İmar Yolu' : 'Sokak';
          const roadDisplayName = (road.name !== undefined ? road.name : `${road.facadeIndex + 1}. Cephe ${roadTypeLabel}`).trim();

          if (roadDisplayName.length > 0) {
            const canvas = document.createElement('canvas');
            canvas.width = 1024;
            canvas.height = 256;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.clearRect(0, 0, canvas.width, canvas.height);

              const labelText = roadDisplayName.toLocaleUpperCase('tr-TR');
              const maxTextWidth = canvas.width - 80;
              let fontSize = 96;
              ctx.font = `800 ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
              while (fontSize > 42 && ctx.measureText(labelText).width > maxTextWidth) {
                fontSize -= 4;
                ctx.font = `800 ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
              }

              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.lineJoin = 'round';
              ctx.lineWidth = Math.max(6, fontSize * 0.11);
              ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
              ctx.strokeText(labelText, canvas.width / 2, canvas.height / 2, maxTextWidth);

              ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
              ctx.fillText(labelText, canvas.width / 2, canvas.height / 2, maxTextWidth);

              const roadTex = new THREE.CanvasTexture(canvas);
              roadTex.colorSpace = THREE.SRGBColorSpace;
              roadTex.anisotropy = Math.min(8, rendererRef.current?.capabilities.getMaxAnisotropy() || 1);
              roadTex.needsUpdate = true;

              const labelHeight = hasCenterLine
                ? Math.min(roadWidth * 0.28, 2.2)
                : Math.min(roadWidth * 0.36, 2.2);
              const labelWidth = labelHeight * (canvas.width / canvas.height);

              const labelMat = new THREE.MeshStandardMaterial({
                map: roadTex,
                emissiveMap: roadTex,
                emissive: new THREE.Color(0xffffff),
                emissiveIntensity: isNightScene ? 0.35 : 0.12,
                transparent: true,
                opacity: 0.95,
                roughness: 0.92,
                metalness: 0.0,
                depthWrite: false,
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -1,
              });

              const labelMesh = new THREE.Mesh(
                new THREE.PlaneGeometry(labelWidth, labelHeight),
                labelMat
              );
              labelMesh.rotation.x = -Math.PI / 2;
              if (placement.labelFlipZ) {
                labelMesh.rotation.z = Math.PI;
              }
              labelMesh.position.set(0, 0.02, placement.labelLocalZ);
              labelMesh.receiveShadow = true;
              labelMesh.userData.isRoadLabel = true;
              labelMesh.visible = showStreetNames;
              roadGroup.add(labelMesh);
            }
          }

          roadsGroup.add(roadGroup);
        });
      }
    }

    // Schematic Parcel / Land Boundary Ring (using true polygon area when available)
    if (landArea && landArea > 0 && !isXRay) {
      const actualFootprintArea = footprintCalc.area > 0 ? footprintCalc.area : Math.max(1, W * D);
      const scaleFactor = Math.sqrt(landArea / Math.max(1, actualFootprintArea));
      const exceedsLand = actualFootprintArea > landArea * 1.01;

      const ringColor = exceedsLand ? 0xef4444 : 0x6366f1;
      const padMat = new THREE.MeshStandardMaterial({
        color: exceedsLand ? 0xfee2e2 : 0xe2e8f0,
        roughness: 0.95,
        metalness: 0.0,
        transparent: true,
        opacity: exceedsLand ? 0.28 : 0.22,
        side: THREE.DoubleSide,
      });

      if (isCustomPoly && activePolyPts && basePolyBounds) {
        const scaledPolyPts = activePolyPts.map((pt) => ({
          x: basePolyBounds.centerX + (pt.x - basePolyBounds.centerX) * scaleFactor,
          y: basePolyBounds.centerY + (pt.y - basePolyBounds.centerY) * scaleFactor,
        }));
        const parcelLoopGeo = new THREE.BufferGeometry().setFromPoints(
          scaledPolyPts.map((p) => new THREE.Vector3(p.x - basePolyBounds.centerX, 0.04, p.y - basePolyBounds.centerY))
        );
        const parcelLoop = new THREE.LineLoop(
          parcelLoopGeo,
          new THREE.LineBasicMaterial({ color: ringColor, transparent: true, opacity: exceedsLand ? 0.85 : 0.55 })
        );
        buildingGroup.add(parcelLoop);

        const padShape = createShapeFromPolygon(scaledPolyPts, basePolyBounds.centerX, basePolyBounds.centerY);
        const parcelPad = new THREE.Mesh(new THREE.ShapeGeometry(padShape), padMat);
        parcelPad.rotation.x = Math.PI / 2;
        parcelPad.position.set(0, -0.02, 0);
        parcelPad.receiveShadow = true;
        buildingGroup.add(parcelPad);
      } else {
        const parcelW = Math.max(2, W * scaleFactor);
        const parcelD = Math.max(2, D * scaleFactor);

        const parcelEdges = new THREE.EdgesGeometry(safeBox(parcelW, 0.08, parcelD));
        const parcelLine = new THREE.LineSegments(
          parcelEdges,
          new THREE.LineBasicMaterial({
            color: ringColor,
            transparent: true,
            opacity: exceedsLand ? 0.85 : 0.55,
          })
        );
        parcelLine.position.set(0, 0.04, 0);
        buildingGroup.add(parcelLine);

        const parcelPad = new THREE.Mesh(new THREE.PlaneGeometry(parcelW, parcelD), padMat);
        parcelPad.rotation.x = -Math.PI / 2;
        parcelPad.position.set(0, -0.02, 0);
        parcelPad.receiveShadow = true;
        buildingGroup.add(parcelPad);
      }
    }

    const showFacadeContext = selectedFloor === 'all' && !isXRay && !isCutaway;
    if (showFacadeContext || highlightedFacadeIndex !== undefined) {
      const polygon = activePolyPts;
      const bounds = polygon ? getPolygonBounds(polygon) : null;
      const polygonEdges = polygon ? getPolygonEdges(polygon) : [];
      const signedArea = polygonEdges.reduce((sum, edge) =>
        sum + edge.start.x * edge.end.y - edge.end.x * edge.start.y, 0);
      const facadeEdges = bounds ? polygonEdges.map(edge => {
        const dx = edge.end.x - edge.start.x;
        const dz = edge.end.y - edge.start.y;
        const length = Math.hypot(dx, dz);
        const winding = signedArea >= 0 ? 1 : -1;
        return {
          x: edge.midpoint.x - bounds.centerX, z: edge.midpoint.y - bounds.centerY,
          nx: winding * dz / (length || 1), nz: -winding * dx / (length || 1), length,
        };
      }) : [
        { x: 0, z: D / 2, nx: 0, nz: 1, length: W },
        { x: W / 2, z: 0, nx: 1, nz: 0, length: D },
        { x: 0, z: -D / 2, nx: 0, nz: -1, length: W },
        { x: -W / 2, z: 0, nx: -1, nz: 0, length: D },
      ];

      facadeEdges.forEach(({ x, z, nx, nz, length }, index) => {
        if (!showFacadeContext || length < 0.2) return;
        const config = params.facadeConfigs?.[index];
        const { neighborBuildingCount, neighborFloorCounts, showGarden } = getFacadeSceneOptions(config);
        const count = config?.isAdjacent ? getNeighborBuildingCount(neighborBuildingCount) : 0;
        const heading = Math.atan2(nx, nz);
        if (count > 0) {
          const depth = Math.min(10, Math.max(5, length * 0.75));
          for (let i = 0; i < count; i++) {
            const floors = getNeighborFloorCount(neighborFloorCounts?.[i], N);
            const height = H * floors;
            const distance = (i + 0.5) * depth + 0.025;
            const neighbor = new THREE.Group();
            neighbor.name = `Komşu bina · ${index + 1}. cephe · ${i + 1}`;
            neighbor.position.set(x + nx * distance, 0, z + nz * distance);
            neighbor.rotation.y = heading;

            const walls = new THREE.Mesh(safeBox(length, height, depth - 0.025), new THREE.MeshStandardMaterial({
              color: [0xb9ada0, 0xabaeae, 0xc3b9ae][i % 3],
              roughness: 0.9,
            }));
            walls.position.y = height / 2;
            neighbor.add(walls);
            const roof = new THREE.Mesh(safeBox(length + 0.12, 0.22, depth - 0.04),
              new THREE.MeshStandardMaterial({ color: 0x696663, roughness: 0.9 }));
            roof.position.y = height + 0.11;
            neighbor.add(roof);

            const bays = Math.max(1, Math.min(5, Math.floor(depth / 2)));
            const hasOuterFace = i === count - 1;
            const endBays = hasOuterFace ? Math.max(1, Math.min(5, Math.floor(length / 2))) : 0;
            const paneWidth = Math.min(0.92, length * 0.5);
            const panes = new THREE.InstancedMesh(safeBox(paneWidth, Math.min(1.24, H * 0.48), 0.07),
              new THREE.MeshStandardMaterial({ color: 0x445665, roughness: 0.48, metalness: 0.18 }),
              floors * (2 * bays + endBays));
            const trim = new THREE.InstancedMesh(safeBox(length + 0.075, 0.075, depth - 0.04),
              new THREE.MeshStandardMaterial({ color: 0xe1d9cc, roughness: 0.8 }), floors);
            const transform = new THREE.Object3D();
            let paneIndex = 0;
            for (let level = 0; level < floors; level++) {
              transform.rotation.y = 0;
              transform.position.set(0, level * H + 0.12, 0);
              transform.updateMatrix();
              trim.setMatrixAt(level, transform.matrix);
              const sillY = (level + 0.54) * H;
              for (const side of [-1, 1]) {
                transform.rotation.y = side * Math.PI / 2;
                for (let bay = 0; bay < bays; bay++) {
                  transform.position.set(side * (length / 2 + 0.02), sillY, ((bay + 0.5) / bays - 0.5) * depth);
                  transform.updateMatrix();
                  panes.setMatrixAt(paneIndex++, transform.matrix);
                }
              }
              transform.rotation.y = 0;
              for (let bay = 0; bay < endBays; bay++) {
                transform.position.set(((bay + 0.5) / endBays - 0.5) * length, sillY, depth / 2 + 0.02);
                transform.updateMatrix();
                panes.setMatrixAt(paneIndex++, transform.matrix);
              }
            }
            panes.instanceMatrix.needsUpdate = true;
            trim.instanceMatrix.needsUpdate = true;
            neighbor.add(panes, trim);
            buildingGroup.add(neighbor);
          }
        } else if (showGarden && !config?.isAdjacent && !params.roads?.some(road => road.facadeIndex === index)) {
          const depth = Math.min(5, Math.max(2, length * 0.3));
          const garden = new THREE.Mesh(safeBox(length, 0.04, depth), new THREE.MeshStandardMaterial({
            color: 0x638747,
            roughness: 1,
          }));
          garden.name = `Bahçe · ${index + 1}. cephe`;
          garden.position.set(x + nx * depth / 2, 0.01, z + nz * depth / 2);
          garden.rotation.y = heading;
          buildingGroup.add(garden);
        }
      });

      if (highlightedFacadeIndex !== undefined) {
        const edge = facadeEdges[highlightedFacadeIndex];
        if (edge && edge.length > 0.2) {
          const top = floorBaseYs[totalFloors - 1] + floorHeights[totalFloors - 1];
          const halfWidth = edge.length / 2;
          const halfHeight = top / 2;
          const markerGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(-halfWidth, -halfHeight, 0),
            new THREE.Vector3(halfWidth, -halfHeight, 0),
            new THREE.Vector3(halfWidth, halfHeight, 0),
            new THREE.Vector3(-halfWidth, halfHeight, 0),
          ]);
          const marker = new THREE.LineLoop(markerGeo, new THREE.LineBasicMaterial({
            color: 0x45e8ff, depthTest: false, toneMapped: false,
          }));
          marker.position.set(edge.x + edge.nx * 0.08, top / 2, edge.z + edge.nz * 0.08);
          marker.rotation.y = Math.atan2(edge.nx, edge.nz);
          marker.renderOrder = 5;
          buildingGroup.add(marker);
        }
      }
    }

    // Center building at origin
    buildingGroup.position.set(0, 0, 0);
    buildingGroup.rotation.y = previousBuildingRotation;

    // Explicitly enable shadows for all meshes in the building group
    buildingGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = !isXRay;
        child.receiveShadow = true;
      }
    });

    scene.add(buildingGroup);

    // Adjust orbit target height when building changes
    if (cameraRef.current && controlsRef.current && !cameraAnimRef.current.active) {
      const focusY = selectedFloor === 'basement' ? -1.5 : (N * H) / 2;
      controlsRef.current.target.set(0, focusY, 0);
      controlsRef.current.update();
    }
    requestRenderRef.current?.();
  }, [params, effectiveWireframe, effectiveDebugOverlay, selectedFloor, isLight, isNightScene, landArea, showStreetNames, highlightedFacadeIndex, footprintCalc]);

  // Initialize Three.js Canvas & On-Demand Render Loop
  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 550;

    // Pre-probe WebGL software renderer before initializing main WebGLRenderer
    let isSoftwareGl = false;
    try {
      const probeCanvas = document.createElement('canvas');
      const probeGl = (probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl')) as WebGLRenderingContext | null;
      if (probeGl) {
        const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
        const info = dbg ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
        isSoftwareGl = /SwiftShader|llvmpipe|Software|Mesa/i.test(info);
        probeGl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      isSoftwareGl = false;
    }
    isSoftwareGlRef.current = isSoftwareGl;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        preserveDrawingBuffer: true,
        logarithmicDepthBuffer: !isSoftwareGl,
        powerPreference: isSoftwareGl ? 'default' : 'high-performance',
      });
    } catch (error) {
      console.warn('3D görüntüleyici başlatılamadı:', error);
      setWebglUnavailable(true);
      return;
    }

    // 1. Scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 4;
    skyCanvas.height = 256;
    const skyTexture = new THREE.CanvasTexture(skyCanvas);
    skyTexture.colorSpace = THREE.SRGBColorSpace;
    paintSky(skyTexture, SKY_PALETTES.day);
    scene.background = new THREE.Color(SKY_PALETTES.day.horizon);
    scene.fog = new THREE.Fog(SKY_PALETTES.day.horizon, 55, 165);

    const skyGeo = new THREE.SphereGeometry(450, 32, 32);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTexture,
      side: THREE.BackSide,
      fog: false,
      toneMapped: false,
    });
    skyMatRef.current = skyMat;
    const sky = new THREE.Mesh(skyGeo, skyMat);
    scene.add(sky);

    // 2. Camera
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.5, 1200);
    cameraRef.current = camera;
    camera.position.set(32, 24, 38);

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isLight ? 1.1 : 1.25;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Studio IBL Environment for realistic glass, aluminum & facade reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    scene.environment = envRenderTarget.texture;
    scene.environmentIntensity = 0.82;
    pmremGeneratorRef.current = pmremGenerator;
    envRenderTargetRef.current = envRenderTarget;

    rendererRef.current = renderer;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 4. OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.05; // Stay slightly above ground
    controls.minDistance = 8;
    controls.maxDistance = 350;
    controls.autoRotate = isAutoRotate;
    controls.autoRotateSpeed = 0.65;
    const cancelCameraAnim = () => {
      cameraAnimRef.current.active = false;
    };
    controls.addEventListener('start', cancelCameraAnim);

    // 5. Lighting
    const hemiLight = new THREE.HemisphereLight(
      isLight ? 0xe0f2fe : 0xd1d5db,
      isLight ? 0x9ca287 : 0x737984,
      isLight ? 0.78 : 0.58
    );
    hemiLightRef.current = hemiLight;
    scene.add(hemiLight);

    const ambientLight = new THREE.AmbientLight(
      isLight ? 0xffffff : 0xd4d4d8,
      isLight ? 0.35 : 0.25
    );
    ambientLightRef.current = ambientLight;
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(
      isLight ? 0xfffaed : 0xffffff,
      isLight ? 2.1 : 1.7
    );
    sunLight.position.set(35, 60, 45);
    sunLight.castShadow = !isSoftwareGl;
    const shadowSize = isSoftwareGl ? 1024 : 2048;
    sunLight.shadow.mapSize.width = shadowSize;
    sunLight.shadow.mapSize.height = shadowSize;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 250;
    const d = 35;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.00015;
    sunLight.shadow.normalBias = 0.035;
    sunLightRef.current = sunLight;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xb5c8df, 0.18);
    fillLight.position.set(-30, 20, -30);
    scene.add(fillLight);

    // 5.1 3D Sun Sphere Mesh in the sky
    const sunSphereGeo = new THREE.SphereGeometry(3.5, 16, 16);
    const sunSphereMat = new THREE.MeshBasicMaterial({
      color: 0xffdd55,
      wireframe: false,
    });
    const sunSphereMesh = new THREE.Mesh(sunSphereGeo, sunSphereMat);
    sunSphereMesh.position.set(35, 60, 45);
    sunSphereMeshRef.current = sunSphereMesh;
    scene.add(sunSphereMesh);

    // 6. Ground & Environment
    const createGroundTexture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = isLight ? '#626b4e' : '#60646a';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 8000; i++) {
        ctx.fillStyle = `rgba(0, 0, 0, ${Math.random() * 0.1})`;
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(12, 12);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
      return tex;
    };

    const groundGeo = new THREE.CircleGeometry(180, 64);
    const groundMat = new THREE.MeshStandardMaterial({
      map: createGroundTexture(),
      roughness: 0.9,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.15;
    ground.receiveShadow = true;
    scene.add(ground);

    const gridColor1 = isLight ? 0xffffff : 0x94a3b8;
    const gridColor2 = isLight ? 0x16a34a : 0x475569;
    const grid = new THREE.GridHelper(100, 50, gridColor1, gridColor2);
    grid.position.y = -0.12;
    grid.material.opacity = 0.10;
    groundGridRef.current = grid;
    grid.material.transparent = true;
    scene.add(grid);

    // 6.1 3D Ground Compass Rose
    const compassGroup = new THREE.Group();
    compassGroup.position.y = -0.04;
    compassGroupRef.current = compassGroup;

    const ringGeo = new THREE.RingGeometry(24, 24.6, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: isLight ? 0x6366f1 : 0x818cf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.5,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    compassGroup.add(ringMesh);

    const northArrowShape = new THREE.Shape();
    northArrowShape.moveTo(0, 27);
    northArrowShape.lineTo(2.2, 23);
    northArrowShape.lineTo(-2.2, 23);
    northArrowShape.closePath();
    const northGeo = new THREE.ShapeGeometry(northArrowShape);
    const northMat = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide });
    const northMesh = new THREE.Mesh(northGeo, northMat);
    northMesh.rotation.x = -Math.PI / 2;
    compassGroup.add(northMesh);

    const southArrowShape = new THREE.Shape();
    southArrowShape.moveTo(0, -27);
    southArrowShape.lineTo(2.2, -23);
    southArrowShape.lineTo(-2.2, -23);
    southArrowShape.closePath();
    const southGeo = new THREE.ShapeGeometry(southArrowShape);
    const southMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, side: THREE.DoubleSide });
    const southMesh = new THREE.Mesh(southGeo, southMat);
    southMesh.rotation.x = -Math.PI / 2;
    compassGroup.add(southMesh);

    scene.add(compassGroup);
    
    // 6.2 Roads Group
    const roadsGroup = new THREE.Group();
    roadsGroup.position.y = 0;
    roadsGroupRef.current = roadsGroup;
    scene.add(roadsGroup);

    const planeGeo = new THREE.PlaneGeometry(200, 200);
    const planeMat = new THREE.ShadowMaterial({ opacity: isLight ? 0.25 : 0.4 });
    const shadowPlane = new THREE.Mesh(planeGeo, planeMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.06;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    // Coalesced On-Demand Rendering Loop (0% GPU/CPU usage when static!)
    let renderRequested = false;
    let isDisposed = false;
    let prevTime = performance.now();
    const prevCamPos = new THREE.Vector3().copy(camera.position);
    const prevTarget = new THREE.Vector3().copy(controls.target);

    const renderFrame = () => {
      renderRequested = false;
      animationFrameRef.current = null;
      if (isDisposed || !rendererRef.current || !sceneRef.current || !cameraRef.current || !controlsRef.current) return;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      let keepAnimating = false;
      if (cameraAnimRef.current.active) {
        const cam = cameraRef.current;
        const ctrl = controlsRef.current;
        const targetPos = cameraAnimRef.current.pos;
        const targetLook = cameraAnimRef.current.target;

        cam.position.x = THREE.MathUtils.damp(cam.position.x, targetPos.x, 8, dt);
        cam.position.y = THREE.MathUtils.damp(cam.position.y, targetPos.y, 8, dt);
        cam.position.z = THREE.MathUtils.damp(cam.position.z, targetPos.z, 8, dt);
        ctrl.target.x = THREE.MathUtils.damp(ctrl.target.x, targetLook.x, 8, dt);
        ctrl.target.y = THREE.MathUtils.damp(ctrl.target.y, targetLook.y, 8, dt);
        ctrl.target.z = THREE.MathUtils.damp(ctrl.target.z, targetLook.z, 8, dt);

        if (cam.position.distanceTo(targetPos) < 0.08 && ctrl.target.distanceTo(targetLook) < 0.08) {
          cam.position.copy(targetPos);
          ctrl.target.copy(targetLook);
          cameraAnimRef.current.active = false;
        } else {
          keepAnimating = true;
        }
      }

      const controlsUpdated = controlsRef.current.update();
      const camMoved =
        prevCamPos.distanceToSquared(cameraRef.current.position) > 1e-8 ||
        prevTarget.distanceToSquared(controlsRef.current.target) > 1e-8;
      prevCamPos.copy(cameraRef.current.position);
      prevTarget.copy(controlsRef.current.target);

      rendererRef.current.render(sceneRef.current, cameraRef.current);

      if (keepAnimating || controlsUpdated || camMoved || controlsRef.current.autoRotate) {
        scheduleRender();
      }
    };

    const scheduleRender = () => {
      if (isDisposed || renderRequested) return;
      renderRequested = true;
      animationFrameRef.current = requestAnimationFrame(renderFrame);
    };
    requestRenderRef.current = scheduleRender;
    controls.addEventListener('change', scheduleRender);

    // Build initial model & render first frame
    buildScene();
    scheduleRender();

    // Resize observer & window resize handler
    const handleResize = () => {
      if (!containerRef.current || !rendererRef.current || !cameraRef.current) return;
      const w = containerRef.current.clientWidth || 800;
      const h = containerRef.current.clientHeight || 550;
      if (w > 0 && h > 0) {
        cameraRef.current.aspect = w / h;
        cameraRef.current.updateProjectionMatrix();
        rendererRef.current.setSize(w, h);
        scheduleRender();
      }
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', handleResize);

    return () => {
      isDisposed = true;
      requestRenderRef.current = null;
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      
      window.removeEventListener('resize', handleResize);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelCameraAnim);
      controls.removeEventListener('change', scheduleRender);

      if (controlsRef.current) {
        controlsRef.current.dispose();
        controlsRef.current = null;
      }

      if (envRenderTargetRef.current) {
        envRenderTargetRef.current.dispose();
        envRenderTargetRef.current = null;
      }
      if (pmremGeneratorRef.current) {
        pmremGeneratorRef.current.dispose();
        pmremGeneratorRef.current = null;
      }
      hemiLightRef.current = null;

      if (sceneRef.current) {
        disposeObject3DTree(sceneRef.current);
        sceneRef.current.clear();
        sceneRef.current = null;
      }

      if (rendererRef.current) {
        rendererRef.current.dispose();
        if (typeof rendererRef.current.forceContextLoss === 'function') {
          rendererRef.current.forceContextLoss();
        }
        if (rendererRef.current.domElement && rendererRef.current.domElement.parentNode) {
          rendererRef.current.domElement.parentNode.removeChild(rendererRef.current.domElement);
        }
        rendererRef.current = null;
      }

      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
    };
  }, [isLight, rendererAttempt]);

  // Re-build geometry on params change (without rebuilding on explodeRatio slider)
  useEffect(() => {
    buildScene();
  }, [buildScene]);

  // Lightweight floor & roof Y-offset update when explodeRatio slider changes
  useEffect(() => {
    if (!buildingGroupRef.current) return;
    const stepOffset = explodeRatio * 4.5;
    buildingGroupRef.current.children.forEach((child) => {
      if (child.userData?.isFloorGroup || child.userData?.isRoofGroup) {
        const order = typeof child.userData.floorOrderFromGround === 'number' ? child.userData.floorOrderFromGround : 0;
        child.position.y = order * stepOffset;
      }
    });
    requestRenderRef.current?.();
  }, [explodeRatio, params, selectedFloor]);

  // Lightweight toggle for road labels without rebuilding building geometry
  useEffect(() => {
    if (!roadsGroupRef.current) return;
    roadsGroupRef.current.traverse((child) => {
      if (child.userData?.isRoadLabel) {
        child.visible = showStreetNames;
      }
    });
    requestRenderRef.current?.();
  }, [showStreetNames]);

  // Synchronize Auto-Rotate & request fresh frame
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = isAutoRotate;
      requestRenderRef.current?.();
    }
  }, [isAutoRotate]);

  useEffect(() => {
    // 1. Rotate building group and roads according to surface / parcel rotation
    if (buildingGroupRef.current) {
      buildingGroupRef.current.rotation.y = (effectiveSurfaceRotation * Math.PI) / 180;
    }
    if (roadsGroupRef.current) {
      roadsGroupRef.current.rotation.y = (effectiveSurfaceRotation * Math.PI) / 180;
    }

    // 2. Adjust Sun Position and Lighting (solar mode or quick day/sunset/night mood)
    const effectiveSunAltitude = solarMode
      ? (sunAltitude !== undefined ? sunAltitude : 45)
      : lightingMode === 'sunset'
      ? 10
      : lightingMode === 'night'
      ? -8
      : 48;
    const effectiveSunAzimuth = solarMode
      ? (sunAzimuth !== undefined ? sunAzimuth : 180)
      : lightingMode === 'sunset'
      ? 255
      : lightingMode === 'night'
      ? 220
      : 165;

    const R = 85;
    const altRad = (effectiveSunAltitude * Math.PI) / 180;
    const azRad = (effectiveSunAzimuth * Math.PI) / 180;

    const y = Math.max(1.5, R * Math.sin(altRad));
    const rGround = R * Math.cos(altRad);
    const x = rGround * Math.sin(azRad);
    const z = -rGround * Math.cos(azRad);

    if (sunLightRef.current) {
      sunLightRef.current.position.set(x, y, z);
      
      if (effectiveSunAltitude > 0) {
        if (effectiveSunAltitude < 15) {
          sunLightRef.current.intensity = Math.max(1.8, Math.sin(altRad) * 3.6);
          sunLightRef.current.color.setHex(0xff7b25);
        } else if (effectiveSunAltitude < 32) {
          sunLightRef.current.intensity = Math.max(1.3, Math.sin(altRad) * 2.2);
          sunLightRef.current.color.setHex(0xffdf99);
        } else {
          sunLightRef.current.intensity = isLight ? 1.85 : 1.55;
          sunLightRef.current.color.setHex(0xfffaed);
        }
      } else {
        sunLightRef.current.intensity = 0.25;
        sunLightRef.current.color.setHex(0x38bdf8);
      }
    }

    if (sunSphereMeshRef.current) {
      sunSphereMeshRef.current.visible = effectiveSunAltitude > -2;
      sunSphereMeshRef.current.position.set(x, y, z);
      const mat = sunSphereMeshRef.current.material as THREE.MeshBasicMaterial;
      if (mat) {
        mat.color.setHex(effectiveSunAltitude < 15 ? 0xff5500 : 0xffdd55);
      }
    }

    if (ambientLightRef.current) {
      if (effectiveSunAltitude < 15 && effectiveSunAltitude > 0) {
        ambientLightRef.current.intensity = 0.45;
        ambientLightRef.current.color.setHex(0xffeedd);
      } else if (effectiveSunAltitude <= 0) {
        ambientLightRef.current.intensity = 0.22;
        ambientLightRef.current.color.setHex(0x334155);
      } else {
        ambientLightRef.current.intensity = isLight ? 0.45 : 0.35;
        ambientLightRef.current.color.setHex(isLight ? 0xffffff : 0xd4d4d8);
      }
    }

    if (hemiLightRef.current) {
      if (effectiveSunAltitude <= 0) {
        hemiLightRef.current.intensity = 0.32;
        hemiLightRef.current.color.setHex(0x1e293b);
      } else if (effectiveSunAltitude < 16) {
        hemiLightRef.current.intensity = 0.65;
        hemiLightRef.current.color.setHex(0xfdba74);
      } else {
        hemiLightRef.current.intensity = isLight ? 0.78 : 0.58;
        hemiLightRef.current.color.setHex(isLight ? 0xe0f2fe : 0xd1d5db);
      }
    }

    if (sceneRef.current) {
      sceneRef.current.environmentIntensity =
        effectiveSunAltitude <= 0 ? 0.28 : effectiveSunAltitude < 16 ? 0.65 : 0.82;
    }

    const skyPalette = effectiveSunAltitude <= 0
      ? SKY_PALETTES.night
      : effectiveSunAltitude < 16 ? SKY_PALETTES.sunset : SKY_PALETTES.day;
    const skyTexture = skyMatRef.current?.map;
    if (skyTexture instanceof THREE.CanvasTexture) paintSky(skyTexture, skyPalette);
    if (sceneRef.current?.fog instanceof THREE.Fog) {
      sceneRef.current.fog.color.set(skyPalette.horizon);
    }
    if (groundGridRef.current) groundGridRef.current.visible = !presentationMode || solarMode;
    if (compassGroupRef.current) compassGroupRef.current.visible = !presentationMode || solarMode;

    requestRenderRef.current?.();
  }, [solarMode, lightingMode, sunAltitude, sunAzimuth, effectiveSurfaceRotation, isLight, isGray, presentationMode, rendererAttempt]);

  // Smooth Camera presets (supports immediate snap for studio capture)
  const applyCameraPreset = useCallback((preset: CameraPresetType, immediate: boolean = false) => {
    if (!cameraRef.current || !controlsRef.current) return;
    setCameraPreset(preset);
    const H = (params?.floorHeight || 2.95) * (params?.floorCount || 5);
    const targetY = selectedFloor === 'basement' ? -1.5 : H / 2;

    const { W, D } = resolveThreeBuildingFootprint(params || {});
    const dist = Math.max(W, D, H) * 1.8;

    const nextTarget = new THREE.Vector3(0, targetY, 0);
    const nextPos = new THREE.Vector3();

    switch (preset) {
      case 'front':
        nextPos.set(0, targetY + 2, dist);
        break;
      case 'rear':
        nextPos.set(0, targetY + 2, -dist);
        break;
      case 'right':
      case 'side':
        nextPos.set(dist, targetY + 2, 0);
        break;
      case 'left':
        nextPos.set(-dist, targetY + 2, 0);
        break;
      case 'top':
        nextPos.set(0, dist * 1.35, 0.05);
        break;
      case 'iso':
      default:
        nextPos.set(dist * 0.72, dist * 0.65, dist * 0.72);
        break;
    }

    if (immediate) {
      cameraAnimRef.current.active = false;
      cameraRef.current.position.copy(nextPos);
      controlsRef.current.target.copy(nextTarget);
      controlsRef.current.update();
      if (rendererRef.current && sceneRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
      requestRenderRef.current?.();
      return;
    }

    cameraAnimRef.current = {
      active: true,
      pos: nextPos,
      target: nextTarget,
    };
    requestRenderRef.current?.();
  }, [params, selectedFloor]);

  const zoomCamera = (factor: number) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    cameraAnimRef.current.active = false;
    const offset = camera.position.clone().sub(controls.target);
    const distance = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
    camera.position.copy(controls.target).add(offset.setLength(distance));
    controls.update();
    requestRenderRef.current?.();
  };

  useEffect(() => {
    if (forcedCameraPreset) {
      const timer = setTimeout(() => {
        applyCameraPreset(forcedCameraPreset);
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [forcedCameraPreset, applyCameraPreset]);

  // Download screenshot as PNG
  const handleDownloadSnapshot = () => {
    if (!rendererRef.current || !sceneRef.current || !cameraRef.current) return;
    rendererRef.current.render(sceneRef.current, cameraRef.current);
    const dataUrl = rendererRef.current.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `AB_YAPI_3D_Model_${params.roomType}_${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
  };

  // Export 3D model as Apple USDZ (Native AR Quick Look for iPhone / iPad)
  const handleExportUSDZ = async () => {
    if (!buildingGroupRef.current) return;
    setIsExportingUSDZ(true);
    setExportFeedback('iPhone AR / USDZ modeli derleniyor...');
    try {
      buildingGroupRef.current.updateMatrixWorld(true);
      const exporter = new USDZExporter();
      // Three.js USDZExporter uses parseAsync
      const arrayBuffer = await exporter.parseAsync(buildingGroupRef.current, {
        quickLookCompatible: true,
        maxTextureSize: 1024,
      });
      const blob = new Blob([arrayBuffer], { type: 'model/vnd.usdz+zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.setAttribute('rel', 'ar');
      a.download = `AB_YAPI_${params.floorCount}Kat_Bina.usdz`;
      const img = document.createElement('img');
      img.alt = 'AR Quick Look';
      a.appendChild(img);
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 500);
      setExportFeedback('iPhone AR Quick Look (.usdz) başarıyla oluşturuldu ve indirildi!');
      setTimeout(() => setExportFeedback(null), 4000);
    } catch (err: any) {
      console.error('USDZ export error:', err);
      setExportFeedback('USDZ hatası: ' + (err?.message || 'Dönüştürme yapılamadı'));
      setTimeout(() => setExportFeedback(null), 4000);
    } finally {
      setIsExportingUSDZ(false);
    }
  };

  // Export 3D model as universal GLTF/GLB
  const handleExportGLTF = () => {
    if (!buildingGroupRef.current) return;
    setIsExportingGLTF(true);
    setExportFeedback('3D GLB dosyası oluşturuluyor...');
    try {
      const exporter = new GLTFExporter();
      exporter.parse(
        buildingGroupRef.current,
        (gltf) => {
          const blob = new Blob([gltf as ArrayBuffer], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `AB_YAPI_${params.floorCount}Kat_Bina.glb`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          setIsExportingGLTF(false);
          setExportFeedback('3D GLB modeli indirildi!');
          setTimeout(() => setExportFeedback(null), 4000);
        },
        (error) => {
          console.error('GLTF export error:', error);
          setIsExportingGLTF(false);
          setExportFeedback('GLTF dışa aktarma hatası.');
          setTimeout(() => setExportFeedback(null), 3000);
        },
        { binary: true }
      );
    } catch (err) {
      console.error('GLTF export error:', err);
      setIsExportingGLTF(false);
    }
  };

  const hudFocusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';
  const hudSurface = isDark
    ? 'bg-slate-900/95 border-slate-700 text-slate-100'
    : isGray
      ? 'bg-white/95 border-slate-300 text-slate-800'
      : 'bg-white/95 border-slate-200 text-slate-800';
  const hudBtnInactive = isDark
    ? 'text-slate-300 hover:text-white hover:bg-slate-800'
    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100';
  const hudControlBtn = isDark
    ? 'border-slate-700 bg-slate-900 text-slate-100 hover:bg-slate-800'
    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50';
  const hudDivider = isDark ? 'bg-slate-700/80' : 'bg-slate-200/70';

  const cameraPresetButtons: Array<{ id: CameraPresetType; label: string; title: string }> = [
    { id: 'iso', label: 'İZO', title: '3D İzometrik Görünüm' },
    { id: 'front', label: 'ÖN', title: 'Ön Cephe' },
    { id: 'rear', label: 'ARKA', title: 'Arka Cephe' },
    { id: 'right', label: 'SAĞ', title: 'Sağ Cephe' },
    { id: 'left', label: 'SOL', title: 'Sol Cephe' },
    { id: 'top', label: 'ÜST', title: 'Kuş Bakışı / Vaziyet' },
  ];

  if (webglUnavailable) {
    return (
      <div
        role="status"
        className={`rounded-xl border p-4 text-sm ${
          isDark
            ? 'border-slate-700 bg-slate-900 text-slate-100'
            : 'border-slate-200 bg-slate-50 text-slate-800'
        }`}
      >
        <p className="font-semibold">3D önizleme açılamadı</p>
        <p className={`mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Tarayıcı WebGL başlatamadı.</p>
        {!hideControls && (
          <button
            type="button"
            className={`mt-3 min-h-9 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${hudControlBtn} ${hudFocusRing}`}
            onClick={() => {
              setWebglUnavailable(false);
              setRendererAttempt(attempt => attempt + 1);
            }}
          >
            3D önizlemeyi yeniden dene
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={compactPreview ? 'flex h-full min-h-0 flex-col' : 'contents'}>
      {!hideControls && (
        <div className="mb-2 space-y-2">
          <div role="group" aria-label="3D kamera kontrolleri" className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsAutoRotate(false);
                applyCameraPreset('iso');
              }}
              className={`min-h-9 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${hudControlBtn} ${hudFocusRing}`}
            >
              Kamerayı sıfırla
            </button>
            <button
              type="button"
              aria-label="Yakınlaştır"
              onClick={() => zoomCamera(0.8)}
              className={`min-h-9 min-w-9 rounded-lg border text-base font-bold transition-colors cursor-pointer ${hudControlBtn} ${hudFocusRing}`}
            >
              +
            </button>
            <button
              type="button"
              aria-label="Uzaklaştır"
              onClick={() => zoomCamera(1.25)}
              className={`min-h-9 min-w-9 rounded-lg border text-base font-bold transition-colors cursor-pointer ${hudControlBtn} ${hudFocusRing}`}
            >
              −
            </button>

            {!compactPreview && (
              <div className="sm:hidden flex flex-wrap items-center gap-1.5 ml-auto">
                <button
                  type="button"
                  aria-pressed={isAutoRotate}
                  aria-label={isAutoRotate ? 'Otomatik 360° dönüşü durdur' : 'Otomatik 360° dönüşü başlat'}
                  onClick={() => setIsAutoRotate(!isAutoRotate)}
                  className={`min-h-9 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${hudFocusRing} ${
                    isAutoRotate ? 'bg-indigo-600 text-white border-indigo-600' : hudControlBtn
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>360°</span>
                </button>
                <button
                  type="button"
                  aria-label="Sunum stüdyosu ve render al"
                  onClick={() => setIsPhotorealisticModalOpen(true)}
                  className={`min-h-9 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer ${hudFocusRing}`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Render</span>
                </button>
                <button
                  type="button"
                  aria-label="3D görüntüyü PNG olarak indir"
                  onClick={handleDownloadSnapshot}
                  className={`min-h-9 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${hudControlBtn} ${hudFocusRing}`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PNG</span>
                </button>
                {onAttachToOffer && (
                  <button
                    type="button"
                    aria-label="Bu 3D görünümü müşteri teklifine ekle"
                    onClick={() => {
                      const url = getCanvasDataUrl();
                      if (url) onAttachToOffer(url);
                    }}
                    className={`min-h-9 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${hudFocusRing} ${
                      isDark
                        ? 'border-indigo-700 bg-indigo-950/60 text-indigo-200'
                        : 'border-indigo-200 bg-indigo-50 text-indigo-700'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Teklif</span>
                  </button>
                )}
                {!presentationMode && (
                  <button
                    type="button"
                    disabled={isExportingGLTF}
                    aria-label="3D modeli GLB olarak indir"
                    onClick={handleExportGLTF}
                    className={`min-h-9 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${hudControlBtn} ${hudFocusRing}`}
                  >
                    <Box className="w-3.5 h-3.5" />
                    <span>GLB</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {!compactPreview && (
            <div role="group" aria-label="Mobil kamera açıları" className="sm:hidden flex flex-wrap items-center gap-1">
              {cameraPresetButtons.map((camBtn) => (
                <button
                  key={camBtn.id}
                  type="button"
                  aria-pressed={cameraPreset === camBtn.id}
                  aria-label={camBtn.title}
                  onClick={() => applyCameraPreset(camBtn.id)}
                  className={`min-h-9 px-2.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${hudFocusRing} ${
                    cameraPreset === camBtn.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : hudControlBtn
                  }`}
                >
                  {camBtn.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    <div
      className={`relative w-full ${compactPreview ? 'min-h-0 flex-1' : 'h-[540px] sm:h-[620px]'} rounded-3xl overflow-hidden border ${
        isDark ? 'border-slate-700' : isGray ? 'border-slate-300' : 'border-slate-200'
      } shadow-lg transition-colors duration-300`}
    >
      {/* Three.js canvas container */}
      <div
        ref={containerRef}
        className={`w-full h-full cursor-grab active:cursor-grabbing ${
          isDark ? 'bg-slate-950' : isGray ? 'bg-slate-200/50' : 'bg-slate-50'
        }`}
      />

      {compactPreview && highlightedFacadeIndex !== undefined && (
        <div className="pointer-events-none absolute left-2 top-2 z-10 rounded-md border border-cyan-400 bg-slate-900/90 px-2 py-1 text-xs font-semibold text-white">
          Seçili cephe · {highlightedFacadeIndex + 1}
        </div>
      )}

      {/* Export Status Toast */}
      {exportFeedback && !hideControls && !compactPreview && (
        <div role="status" aria-live="polite" className="absolute top-4 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div
            className={`px-4 py-2 rounded-2xl text-xs font-semibold shadow-xl border flex items-center gap-2 animate-fade-in ${
              isDark
                ? 'bg-slate-900 text-indigo-300 border-indigo-700'
                : 'bg-white text-indigo-700 border-indigo-200'
            }`}
          >
            <Sparkles className="w-4 h-4 text-indigo-500 animate-spin" />
            <span>{exportFeedback}</span>
          </div>
        </div>
      )}

      {/* Top Left Overlay: Building Status & Interactive Facade Style Selector */}
      {!hideControls && !compactPreview && (
        <div className="absolute top-4 left-4 flex flex-col gap-2 pointer-events-none z-20 max-w-[calc(100%-32px)] sm:max-w-md">
          {/* Status Badge */}
          <div className={`px-3.5 py-2.5 rounded-2xl border shadow-md flex items-center gap-3 ${hudSurface}`}>
            <div className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
            <div className="text-xs min-w-0">
              {(projectName || projectAddress) && (
                <div className={`text-[11px] font-bold truncate ${isDark ? 'text-indigo-400' : 'text-indigo-700'}`}>
                  {projectName || 'Proje Modeli'}
                  {projectAddress ? ` · ${projectAddress}` : ''}
                </div>
              )}
              <span className="font-bold tracking-wide block">
                Zemin{params.floorCount > 1 ? ` + ${params.floorCount - 1} Normal Kat` : ''}{params.basementCount > 0 ? ` + ${params.basementCount} Bodrum` : ''} ({params.roomType}) · Kat Başına {params.flatsPerFloor} Daire
              </span>
              <span className={`text-[10px] font-mono tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Ön: {resolvedFootprint.W.toFixed(1)}m × Yan: {resolvedFootprint.D.toFixed(1)}m
                {landArea && landArea > 0 ? ` · Arsa: ${Math.round(landArea)} m²` : ''}
                {' '}· Çatı:{' '}
                {params.roofType === 'duplex'
                  ? 'Çatı Dubleksi'
                  : params.roofType === 'mansard'
                  ? 'Mansart Çatı'
                  : params.roofType === 'gable'
                  ? 'Kırma Çatı'
                  : 'Teras Çatı'}
              </span>
            </div>
          </div>

          {/* Canlı Dış Cephe & Çatı Rengi Canlı Seçim Paneli */}
          <div className="pointer-events-auto relative">
            <button
              type="button"
              aria-expanded={isColorQuickPickerOpen}
              aria-label="Dış görünüm ve çatı renk seçiciyi aç veya kapat"
              onClick={() => setIsColorQuickPickerOpen(!isColorQuickPickerOpen)}
              className={`min-h-10 px-3 py-2 rounded-2xl border shadow-md flex items-center gap-2 transition-all cursor-pointer ${hudFocusRing} ${
                isColorQuickPickerOpen
                  ? 'bg-indigo-600 text-white border-indigo-500 ring-2 ring-indigo-300'
                  : `${hudSurface} ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'}`
              }`}
            >
              <Palette className={`w-4 h-4 ${isColorQuickPickerOpen ? 'text-white' : isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />

              {/* Color dots preview */}
              <div className="flex items-center -space-x-1 shrink-0">
                <span
                  className="w-3.5 h-3.5 rounded-full border border-white/80 shadow-xs"
                  style={{ backgroundColor: params.wallColor || '#f1f5f9' }}
                  title="Dış Cephe Duvarı"
                />
                <span
                  className="w-3.5 h-3.5 rounded-full border border-white/80 shadow-xs"
                  style={{ backgroundColor: params.roofColor || '#b91c1c' }}
                  title="Çatı Kaplaması"
                />
              </div>

              <div className="text-left leading-tight pr-1">
                <div className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                  Renk Seçimi
                </div>
                <div className="text-xs font-bold truncate max-w-[130px] sm:max-w-[170px]">
                  Dış Görünüm & Çatı
                </div>
              </div>

              {isColorQuickPickerOpen ? (
                <ChevronUp className="w-3.5 h-3.5 opacity-70" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              )}
            </button>

            {/* Quick Color Picker Popover */}
            {isColorQuickPickerOpen && (
              <div className={`mt-2 p-3.5 rounded-2xl border shadow-2xl animate-fade-in w-72 sm:w-80 space-y-3 ${hudSurface}`}>
                <div className={`flex items-center justify-between pb-2 border-b ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <Palette className={`w-4 h-4 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                    <span>Dış Görünüm & Çatı Renkleri</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsColorQuickPickerOpen(false)}
                    className={`min-h-8 text-xs px-2 py-1 rounded-md cursor-pointer ${hudBtnInactive} ${hudFocusRing}`}
                  >
                    Kapat
                  </button>
                </div>

                {/* Duvar Rengi */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full border border-black/20" style={{ backgroundColor: params.wallColor || '#f1f5f9' }} />
                      Dış Cephe Duvarı
                    </span>
                    <input
                      type="color"
                      aria-label="Dış cephe duvar rengi seç"
                      value={params.wallColor || '#f1f5f9'}
                      onChange={(e) => onUpdateColors?.({ wallColor: e.target.value })}
                      className="w-6 h-6 rounded cursor-pointer border-0 p-0"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
                    {WALL_COLOR_PRESETS.slice(0, 6).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        aria-label={`Duvar rengi: ${p.name}`}
                        onClick={() => onUpdateColors?.({ wallColor: p.hex })}
                        title={p.name}
                        className={`w-6 h-6 rounded-full border border-black/20 hover:scale-110 transition-transform shrink-0 cursor-pointer ${hudFocusRing}`}
                        style={{ backgroundColor: p.hex }}
                      />
                    ))}
                  </div>
                </div>

                {/* Çatı Rengi */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full border border-black/20" style={{ backgroundColor: params.roofColor || '#b91c1c' }} />
                      Çatı Kaplaması
                    </span>
                    <input
                      type="color"
                      aria-label="Çatı kaplama rengi seç"
                      value={params.roofColor || '#b91c1c'}
                      onChange={(e) => onUpdateColors?.({ roofColor: e.target.value })}
                      className="w-6 h-6 rounded cursor-pointer border-0 p-0"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
                    {ROOF_COLOR_PRESETS.slice(0, 6).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        aria-label={`Çatı rengi: ${p.name}`}
                        onClick={() => onUpdateColors?.({ roofColor: p.hex })}
                        title={p.name}
                        className={`w-6 h-6 rounded-full border border-black/20 hover:scale-110 transition-transform shrink-0 cursor-pointer ${hudFocusRing}`}
                        style={{ backgroundColor: p.hex }}
                      />
                    ))}
                  </div>
                </div>

                {/* Vurgu & Söve Rengi */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full border border-black/20" style={{ backgroundColor: params.accentColor || '#b5734c' }} />
                      Ahşap & Söve Detayları
                    </span>
                    <input
                      type="color"
                      aria-label="Ahşap ve söve rengi seç"
                      value={params.accentColor || '#b5734c'}
                      onChange={(e) => onUpdateColors?.({ accentColor: e.target.value })}
                      className="w-6 h-6 rounded cursor-pointer border-0 p-0"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
                    {ACCENT_COLOR_PRESETS.slice(0, 6).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        aria-label={`Söve rengi: ${p.name}`}
                        onClick={() => onUpdateColors?.({ accentColor: p.hex })}
                        title={p.name}
                        className={`w-6 h-6 rounded-full border border-black/20 hover:scale-110 transition-transform shrink-0 cursor-pointer ${hudFocusRing}`}
                        style={{ backgroundColor: p.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Right Toolbar: Camera & Lighting & Render & Export Controls */}
      {!hideControls && !compactPreview && (
        <div className="absolute top-4 right-4 flex-col gap-2 pointer-events-auto z-10 hidden sm:flex">
          {/* Lighting Moods & Street Names */}
          {!sceneAppearance && (
            <div className={`flex flex-col gap-1 p-1.5 rounded-2xl border shadow-md ${hudSurface}`}>
              {!solarMode && (
                <>
                  <button
                    type="button"
                    aria-label="Gündüz ışığı"
                    aria-pressed={lightingMode === 'day'}
                    onClick={() => setLightingMode('day')}
                    className={`min-h-8 min-w-8 p-1.5 rounded-xl text-xs flex items-center justify-center transition-colors cursor-pointer ${hudFocusRing} ${
                      lightingMode === 'day' ? 'bg-sky-600 text-white shadow-sm' : hudBtnInactive
                    }`}
                    title="Gündüz Işığı"
                  >
                    <Sun className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Gün batımı ışığı"
                    aria-pressed={lightingMode === 'sunset'}
                    onClick={() => setLightingMode('sunset')}
                    className={`min-h-8 min-w-8 p-1.5 rounded-xl text-xs flex items-center justify-center transition-colors cursor-pointer ${hudFocusRing} ${
                      lightingMode === 'sunset' ? 'bg-orange-500 text-white shadow-sm' : hudBtnInactive
                    }`}
                    title="Gün Batımı Işığı"
                  >
                    <Sunset className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Gece aydınlatmalı görünüm"
                    aria-pressed={lightingMode === 'night'}
                    onClick={() => setLightingMode('night')}
                    className={`min-h-8 min-w-8 p-1.5 rounded-xl text-xs flex items-center justify-center transition-colors cursor-pointer ${hudFocusRing} ${
                      lightingMode === 'night' ? 'bg-slate-900 text-amber-300 shadow-sm' : hudBtnInactive
                    }`}
                    title="Gece / Aydınlatmalı Görünüm"
                  >
                    <Moon className="w-4 h-4" />
                  </button>
                  <div className={`h-px my-0.5 mx-1 ${hudDivider}`} />
                </>
              )}
              <button
                type="button"
                aria-label="Cadde ve sokak isimlerini göster veya gizle"
                aria-pressed={showStreetNames}
                onClick={() => setShowStreetNames(!showStreetNames)}
                className={`min-h-8 min-w-8 p-1.5 rounded-xl text-xs flex items-center justify-center transition-colors cursor-pointer ${hudFocusRing} ${
                  showStreetNames ? 'bg-emerald-600 text-white' : hudBtnInactive
                }`}
                title="Cadde ve Sokak İsimlerini Göster / Gizle"
              >
                <MapPin className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Camera presets */}
          <div className={`flex flex-col gap-1 p-1.5 rounded-2xl border shadow-md ${hudSurface}`}>
            <button
              type="button"
              aria-label={isAutoRotate ? 'Otomatik 360 derece sunumu durdur' : 'Otomatik 360 derece sunumu başlat'}
              aria-pressed={isAutoRotate}
              onClick={() => setIsAutoRotate(!isAutoRotate)}
              className={`min-h-8 min-w-8 p-1.5 rounded-xl text-xs flex items-center justify-center transition-colors cursor-pointer ${hudFocusRing} ${
                isAutoRotate ? 'bg-indigo-600 text-white shadow-sm' : hudBtnInactive
              }`}
              title={isAutoRotate ? 'Otomatik Sunumu Durdur' : 'Otomatik Sunumu Başlat (360°)'}
            >
              <RotateCcw className={`w-4 h-4 ${isAutoRotate ? 'animate-spin' : ''}`} style={{ animationDuration: '3s' }} />
            </button>
            <div className={`h-px my-0.5 mx-1 ${hudDivider}`} />
            {cameraPresetButtons.map((camBtn) => (
              <button
                key={camBtn.id}
                type="button"
                aria-label={camBtn.title}
                aria-pressed={cameraPreset === camBtn.id}
                onClick={() => applyCameraPreset(camBtn.id)}
                className={`min-h-7 px-1.5 py-1 rounded-xl text-[10px] font-bold flex items-center justify-center transition-colors cursor-pointer ${hudFocusRing} ${
                  cameraPreset === camBtn.id ? 'bg-indigo-600 text-white shadow-sm' : hudBtnInactive
                }`}
                title={camBtn.title}
              >
                {camBtn.label}
              </button>
            ))}
          </div>

          {/* Fotogerçekçi Stüdyo Render */}
          <div className={`flex flex-col gap-1 p-1.5 rounded-2xl border shadow-lg ${isDark ? 'bg-slate-900/95 border-amber-500/70' : 'bg-white/95 border-amber-400'}`}>
            <button
              type="button"
              aria-label="Sunum stüdyosu ve yüksek çözünürlüklü render al"
              onClick={() => setIsPhotorealisticModalOpen(true)}
              className={`p-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-indigo-600 hover:from-amber-400 hover:to-indigo-500 text-white shadow-md shadow-amber-500/25 transition-all flex flex-col items-center gap-0.5 cursor-pointer ${hudFocusRing}`}
              title="Sunum Stüdyosu & Yüksek Çözünürlüklü Render Al"
            >
              <Camera className="w-4 h-4" />
              <span className="text-[8px] font-black uppercase tracking-wider">RENDER</span>
            </button>
          </div>

          {/* Visibility & Offer Attach tools */}
          <div className={`flex flex-col gap-1 p-1.5 rounded-2xl border shadow-md ${hudSurface}`}>
            {!presentationMode && (
              <>
                <button
                  type="button"
                  aria-label="Tel kafes görünümünü aç veya kapat"
                  aria-pressed={isWireframe}
                  onClick={() => setIsWireframe(!isWireframe)}
                  className={`min-h-8 min-w-8 p-2 rounded-xl text-xs transition-colors flex items-center justify-center cursor-pointer ${hudFocusRing} ${
                    isWireframe ? 'bg-amber-600 text-white' : hudBtnInactive
                  }`}
                  title="Tel Kafes (Wireframe) Modu"
                >
                  <Layers className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Hata ayıklama geometrik katmanını aç veya kapat"
                  aria-pressed={showDebugOverlay}
                  onClick={() => setShowDebugOverlay(!showDebugOverlay)}
                  className={`min-h-8 min-w-8 p-2 rounded-xl text-xs transition-colors flex items-center justify-center cursor-pointer ${hudFocusRing} ${
                    showDebugOverlay ? 'bg-cyan-600 text-white shadow-md shadow-cyan-500/20' : hudBtnInactive
                  }`}
                  title="Hata Ayıklama Katmanı (Geometrik Sınır Kutusu & Kesişim Noktaları)"
                >
                  <Bug className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              type="button"
              aria-label="3D model görüntüsünü PNG olarak indir"
              onClick={handleDownloadSnapshot}
              className={`min-h-8 min-w-8 p-2 rounded-xl transition-colors flex items-center justify-center text-xs cursor-pointer ${hudFocusRing} ${
                isDark
                  ? 'text-slate-300 hover:text-emerald-400 hover:bg-slate-800'
                  : 'text-slate-600 hover:text-emerald-600 hover:bg-slate-100'
              }`}
              title="3D Model Görüntüsünü İndir (PNG)"
            >
              <Download className="w-4 h-4" />
            </button>
            {onAttachToOffer && (
              <button
                type="button"
                aria-label="Bu 3D görünümü müşteri teklifine ekle"
                onClick={() => {
                  const url = getCanvasDataUrl();
                  if (url) onAttachToOffer(url);
                }}
                className={`p-2 rounded-xl transition-colors text-xs flex flex-col items-center gap-0.5 cursor-pointer ${hudFocusRing} ${
                  isDark
                    ? 'text-indigo-400 hover:bg-indigo-950/60'
                    : 'text-indigo-600 hover:bg-indigo-50'
                }`}
                title="Bu 3D Görünümü Müşteri Teklifine Ekle"
              >
                <ImageIcon className="w-4 h-4" />
                <span className="text-[8px] font-bold">TEKLİF</span>
              </button>
            )}
          </div>

          {/* 3D Exports for iOS / AR Quick Look (Teknik modda) */}
          {!presentationMode && (
            <div className={`flex flex-col gap-1 p-1.5 rounded-2xl border shadow-md ${hudSurface}`}>
              <button
                type="button"
                aria-label="iPhone ve iPad AR Quick Look USDZ indir"
                onClick={handleExportUSDZ}
                disabled={isExportingUSDZ}
                className={`p-2 rounded-xl transition-colors text-xs flex flex-col items-center gap-0.5 cursor-pointer ${hudFocusRing} ${
                  isExportingUSDZ
                    ? 'opacity-50 cursor-not-allowed'
                    : isDark
                      ? 'text-indigo-400 hover:bg-indigo-950/60'
                      : 'text-indigo-600 hover:bg-indigo-50 hover:text-indigo-800'
                }`}
                title="iPhone/iPad AR Quick Look (.usdz)"
              >
                <Smartphone className="w-4 h-4" />
                <span className="text-[8px] font-bold">AR</span>
              </button>

              <button
                type="button"
                aria-label="Evrensel 3D modeli GLB olarak indir"
                onClick={handleExportGLTF}
                disabled={isExportingGLTF}
                className={`p-2 rounded-xl transition-colors text-xs flex flex-col items-center gap-0.5 cursor-pointer ${hudFocusRing} ${
                  isExportingGLTF ? 'opacity-50 cursor-not-allowed' : hudBtnInactive
                }`}
                title="Evrensel 3D Modeli İndir (.glb)"
              >
                <Box className="w-4 h-4" />
                <span className="text-[8px] font-bold">GLB</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Bottom Bar: Explode Floors Slider & Floor Isolation */}
      {!hideControls && !compactPreview && (
        <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-center sm:justify-between gap-3 pointer-events-none">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
            {/* Explode Floors Slider (Teknik modda) */}
            {!presentationMode && (
              <div className={`pointer-events-auto flex items-center gap-3 px-4 py-2 rounded-2xl border shadow-md text-xs ${hudSurface}`}>
                <span className={`text-[11px] font-semibold flex items-center gap-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  <Layers className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Katları Patlat:</span>
                </span>
                <input
                  type="range"
                  aria-label="Katları patlatma oranı"
                  min="0"
                  max="1"
                  step="0.05"
                  value={explodeRatio}
                  onChange={(e) => setExplodeRatio(parseFloat(e.target.value))}
                  className="w-24 sm:w-36 accent-indigo-600 cursor-pointer"
                />
                <span className={`font-mono tabular-nums text-[11px] font-bold ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`}>
                  {Math.round(explodeRatio * 100)}%
                </span>
              </div>
            )}

            {/* Surface / Parcel Rotation Slider (Overlay) */}
            {!presentationMode && onUpdateBuildingRotation && (
              <div className={`pointer-events-auto flex items-center gap-3 px-4 py-2 rounded-2xl border shadow-md text-xs ring-1 ring-indigo-500/20 ${hudSurface}`}>
                <span className={`text-[11px] font-bold flex items-center gap-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  <Compass className={`w-4 h-4 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                  <span className="uppercase tracking-tight">Yüzey Rotasyonu:</span>
                </span>

                <input
                  type="range"
                  aria-label="Yüzey rotasyon açısı"
                  min="0"
                  max="359"
                  step="1"
                  value={effectiveSurfaceRotation}
                  onChange={(e) => onUpdateBuildingRotation(parseInt(e.target.value, 10))}
                  className={`w-24 sm:w-40 accent-indigo-600 cursor-pointer h-1.5 rounded-lg appearance-none ${isDark ? 'bg-slate-700' : 'bg-slate-100'}`}
                />
                <span
                  className={`font-mono tabular-nums text-xs font-black px-2 py-0.5 rounded-md border ${
                    isDark
                      ? 'text-indigo-300 bg-indigo-950/60 border-indigo-800'
                      : 'text-indigo-700 bg-indigo-50 border-indigo-100'
                  }`}
                >
                  {effectiveSurfaceRotation}°
                </span>
              </div>
            )}
          </div>

          {/* Floor selector */}
          <div className={`pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-2xl border shadow-md text-xs ${hudSurface}`}>
            <span className={`text-[11px] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              Kat İncele:
            </span>
            <select
              aria-label="Kat inceleme seçimi"
              value={selectedFloor === 'all' ? 'all' : selectedFloor === 'basement' ? 'basement' : String(selectedFloor)}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedFloor(val === 'all' ? 'all' : val === 'basement' ? 'basement' : Number(val));
              }}
              className={`min-h-8 rounded-xl px-2.5 py-1 text-xs font-semibold border ${hudFocusRing} ${
                isDark
                  ? 'bg-slate-950 border-slate-700 text-slate-100'
                  : 'bg-slate-50 border-slate-300 text-slate-900'
              }`}
            >
              <option value="all">Tüm Bina</option>
              {params.basementCount > 0 && <option value="basement">Bodrum Kat</option>}
              {Array.from({ length: params.floorCount }).map((_, i) => (
                <option key={i} value={i}>
                  {i === 0
                    ? params.hasGroundFloorShop
                      ? 'Zemin Kat (Dükkan / Mağaza)'
                      : 'Zemin Kat (Giriş / Daireler)'
                    : i === params.floorCount - 1 && params.roofType === 'duplex'
                    ? `${i}. Kat (Dubleks Alt Kat)`
                    : `${i}. Normal Kat`}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      {/* Bottom Left: Debug Overlay Legend Panel */}
      {effectiveDebugOverlay && !hideControls && !compactPreview && (
        <div className="absolute bottom-4 left-4 z-20 pointer-events-auto bg-slate-900/95 text-white px-3.5 py-3 rounded-2xl border border-cyan-500/40 shadow-xl max-w-xs text-xs space-y-1.5 animate-fade-in">
          <div className="flex items-center gap-2 font-bold text-cyan-400 border-b border-slate-700/80 pb-1.5">
            <Bug className="w-4 h-4 text-cyan-400" />
            <span>HATA AYIKLAMA (DEBUG MODE)</span>
          </div>
          <div className="text-[11px] text-slate-300 space-y-1 font-mono tabular-nums">
            <p className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400 inline-block shrink-0" />
              <span><strong>Geometrik Sınır Kutusu (BB):</strong> {resolvedFootprint.W.toFixed(1)}m × {resolvedFootprint.D.toFixed(1)}m</span>
            </p>
            <p className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block shrink-0" />
              <span><strong>Kat Tablaları:</strong> {params.floorCount} Kat Düğüm Noktası</span>
            </p>
            <p className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-pink-500 inline-block shrink-0" />
              <span><strong>Kesişim Noktaları:</strong> Çatı Saçak & Mahya Düğümleri</span>
            </p>
          </div>
        </div>
      )}

      {/* 📸 Fotogerçekçi 4K Stüdyo & AI ArchViz Render Modal */}
      <PhotorealisticRenderModal
        isOpen={isPhotorealisticModalOpen}
        onClose={() => setIsPhotorealisticModalOpen(false)}
        params={params}
        projectName={projectName}
        projectAddress={projectAddress}
        getCanvasDataUrl={getCanvasDataUrl}
        onAttachToOffer={onAttachToOffer}
        onApplyFacadeStyle={(style) => {
          onUpdateFacadeStyle?.(style);
        }}
        onApplyLightingPreset={(preset) => {
          handleApplyLightingPreset(preset);
        }}
        onApplyCameraPreset={(preset) => applyCameraPreset(preset, true)}
        currentLightingPreset={effectiveLightingPreset}
        currentSunTimeHour={sunTimeHour}
      />
    </div>
    </div>
  );
};
