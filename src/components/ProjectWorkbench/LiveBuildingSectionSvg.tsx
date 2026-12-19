import React, { useMemo, useState } from 'react';
import {
  AppTheme,
  CalculationResult,
  FlatItem,
  ProjectParams,
} from '../../types';
import {
  calculateCantileverDetails,
  calculateUnitAreaBreakdown,
} from '../../utils/calculatorEngine';
import { calculateFootprint } from '../../utils/footprintUtils';

interface LiveBuildingSectionSvgProps {
  params: ProjectParams;
  results: CalculationResult;
  groupedFlats: Array<[string, FlatItem[]]>;
  hasBasement: boolean;
  basementCount: number;
  hasShop: boolean;
  hasBasementAnnex: boolean;
  totalUnitsDisplay: number;
  theme?: AppTheme;
}

interface FloorSpec {
  floorNumber: number;
  label: string;
  shortLabel: string;
  kind: 'basement' | 'ground_shop' | 'ground_res' | 'upper_res' | 'mansard';
  elevationM: number;
  heightM: number;
  unitCount: number;
  unitAreas: number[];
  totalGrossArea: number;
  isLinkedBasement?: boolean;
  isDuplexTop?: boolean;
}

const formatKot = (val: number): string => {
  if (Math.abs(val) < 0.005) return '±0.00';
  return `${val > 0 ? '+' : ''}${val.toFixed(2)}`;
};

export const LiveBuildingSectionSvg: React.FC<LiveBuildingSectionSvgProps> = ({
  params,
  results,
  groupedFlats,
  hasBasement,
  basementCount,
  hasShop,
  hasBasementAnnex,
  totalUnitsDisplay,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [viewMode, setViewMode] = useState<'section' | 'plan'>('section');
  const [selectedFloorNum, setSelectedFloorNum] = useState<number | null>(null);
  const [hoveredFloorNum, setHoveredFloorNum] = useState<number | null>(null);

  const footprintCalc = useMemo(
    () => calculateFootprint(params.footprintInputMode, params),
    [params]
  );
  const activeBaseArea = results.baseArea || footprintCalc.area || params.baseBuildArea || 100;
  const cantileverInfo = useMemo(
    () => calculateCantileverDetails(params, activeBaseArea, footprintCalc),
    [params, activeBaseArea, footprintCalc]
  );

  const totalFloors = Math.max(1, params.floorCount || 1);
  const upperFloors = Math.max(0, totalFloors - 1);
  const flatsPerFloor = Math.max(1, params.flatsPerFloor || 2);
  const shopCount = hasShop ? Math.max(1, params.shopCount || 1) : 0;
  const floorHeightM = params.floorHeight || 2.9;
  const shopHeightM = hasShop ? params.shopHeight || 3.8 : floorHeightM;
  const basementHeightM = 3.0;
  const roofType = params.roofType || 'gable';
  const roofAtticType =
    params.roofAtticType || (roofType === 'mansard' ? 'independent' : 'duplex_unified');
  const hasElevator = (params.elevatorCount ?? 1) > 0;
  const hasBalcony = (params.balconyDepth ?? 1.4) > 0;
  const hasCantilever = !!params.hasCantilever;
  const cantileverDepthM = hasCantilever ? params.cantileverDepth || 1.2 : 0;
  const upperFloorGross = cantileverInfo.upperFloorArea || activeBaseArea;

  // Gerçek kat verilerini params.flats + ProjectParams'tan birleştir
  const floorSpecs = useMemo<FloorSpec[]>(() => {
    const flatsByFloor = new Map<number, FlatItem[]>();
    groupedFlats.forEach(([key, items]) => {
      flatsByFloor.set(Number(key), items);
    });

    const list: FloorSpec[] = [];

    // Bodrumlar (-basementCount .. -1)
    for (let b = basementCount; b >= 1; b--) {
      const floorNum = -b;
      const items = flatsByFloor.get(floorNum) || [];
      const isLinked = hasBasementAnnex && b === 1;
      const areas =
        items.length > 0
          ? items.map((f) => Math.round(f.area || 0))
          : [Math.round(activeBaseArea)];
      list.push({
        floorNumber: floorNum,
        label: `${b}. Bodrum`,
        shortLabel: `-${b}B`,
        kind: 'basement',
        elevationM: -b * basementHeightM,
        heightM: basementHeightM,
        unitCount: items.length,
        unitAreas: areas,
        totalGrossArea:
          items.length > 0
            ? items.reduce((s, f) => s + (f.area || 0), 0)
            : activeBaseArea,
        isLinkedBasement: isLinked,
      });
    }

    // Zemin Kat (0)
    const hasAssignedUpperFloors = Array.from({ length: upperFloors }, (_, idx) => idx + 1).some(
      (f) => (flatsByFloor.get(f) || []).some((it) => it.flatType !== 'mansard')
    );
    const rawGroundItems = (flatsByFloor.get(0) || []).filter((f) => f.flatType !== 'mansard');
    const groundItems = hasShop
      ? rawGroundItems.filter((f) => f.flatType === 'shop')
      : upperFloors > 0 && !hasAssignedUpperFloors && rawGroundItems.length > flatsPerFloor
      ? []
      : rawGroundItems;
    const groundUnitCount =
      groundItems.length > 0
        ? groundItems.length
        : hasShop
        ? shopCount
        : flatsPerFloor;
    const defaultGroundUnitArea = hasShop
      ? params.shopArea || activeBaseArea / Math.max(1, shopCount)
      : activeBaseArea / Math.max(1, flatsPerFloor);
    const groundAreas =
      groundItems.length > 0
        ? groundItems.map((f) => Math.round((f.area || defaultGroundUnitArea) * 10) / 10)
        : Array.from({ length: groundUnitCount }, () => Math.round(defaultGroundUnitArea * 10) / 10);

    list.push({
      floorNumber: 0,
      label: hasShop ? 'Zemin Kat (Dükkân)' : 'Zemin Kat',
      shortLabel: hasShop ? 'DÜK' : 'Z',
      kind: hasShop ? 'ground_shop' : 'ground_res',
      elevationM: 0,
      heightM: shopHeightM,
      unitCount: groundUnitCount,
      unitAreas: groundAreas,
      totalGrossArea:
        groundItems.length > 0
          ? groundItems.reduce((s, f) => s + (f.area || 0), 0)
          : activeBaseArea,
    });

    // Normal Üst Katlar (1 .. upperFloors)
    for (let f = 1; f <= upperFloors; f++) {
      const items = (flatsByFloor.get(f) || []).filter((it) => it.flatType !== 'mansard');
      const count = items.length > 0 ? items.length : flatsPerFloor;
      const defaultUnitArea = upperFloorGross / Math.max(1, count);
      const areas =
        items.length > 0
          ? items.map((it) => Math.round((it.area || defaultUnitArea) * 10) / 10)
          : Array.from({ length: count }, () => Math.round(defaultUnitArea * 10) / 10);
      const isTopFloor = f === upperFloors;
      list.push({
        floorNumber: f,
        label: `${f}. Normal Kat`,
        shortLabel: `${f}K`,
        kind: 'upper_res',
        elevationM: shopHeightM + (f - 1) * floorHeightM,
        heightM: floorHeightM,
        unitCount: count,
        unitAreas: areas,
        totalGrossArea:
          items.length > 0
            ? items.reduce((s, it) => s + (it.area || 0), 0)
            : upperFloorGross,
        isDuplexTop: isTopFloor && roofType === 'duplex',
      });
    }

    return list;
  }, [
    groupedFlats,
    basementCount,
    hasBasementAnnex,
    activeBaseArea,
    hasShop,
    shopCount,
    flatsPerFloor,
    params.shopArea,
    shopHeightM,
    upperFloors,
    upperFloorGross,
    floorHeightM,
    roofType,
  ]);

  const roofHeightM =
    roofType === 'flat' ? 1.0 : roofType === 'mansard' || roofType === 'duplex' ? 2.7 : 2.1;
  const eaveElevationM = shopHeightM + upperFloors * floorHeightM;
  const ridgeElevationM = eaveElevationM + roofHeightM;

  // Aktif incelenen kat (hover varsa hover, yoksa tıklanan, yoksa 1. Kat / Zemin)
  const defaultFocusFloor = upperFloors > 0 ? 1 : 0;
  const inspectedFloorNum = hoveredFloorNum ?? selectedFloorNum ?? defaultFocusFloor;
  const inspectedFloor =
    floorSpecs.find((f) => f.floorNumber === inspectedFloorNum) ||
    floorSpecs.find((f) => f.floorNumber === defaultFocusFloor) ||
    floorSpecs[0];

  const basementPurposeLabel = hasBasementAnnex
    ? 'Dükkân Eklentisi / Depo'
    : params.basementPurpose === 'parking'
    ? 'Kapalı Otopark'
    : params.basementPurpose === 'commercial_shop'
    ? 'Bodrum Ticari B.B.'
    : params.basementPurpose === 'residential'
    ? 'Bodrum Konut B.B.'
    : 'Sığınak & Teknik Hacim';

  // Düşey Kesit Geometrisi (viewBox: 460 × 316)
  const sectionLayout = useMemo(() => {
    const upperSpecs = floorSpecs.filter((f) => f.floorNumber >= 1);
    const groundSpec = floorSpecs.find((f) => f.floorNumber === 0)!;
    const basementSpecs = floorSpecs.filter((f) => f.floorNumber < 0).sort((a, b) => b.floorNumber - a.floorNumber); // -1, -2...

    const maxDrawnUpper = 7;
    const drawnUppers =
      upperSpecs.length <= maxDrawnUpper
        ? upperSpecs
        : [...upperSpecs.slice(0, 3), ...upperSpecs.slice(-4)];
    const hiddenUpperCount = Math.max(0, upperSpecs.length - drawnUppers.length);

    const drawnBasements = basementSpecs.slice(0, 2);
    const hiddenBasementCount = Math.max(0, basementSpecs.length - drawnBasements.length);

    const groundY = drawnBasements.length > 0 ? 228 : 262;
    const baseW = 240;
    const baseX = 104;
    const cantileverPx = hasCantilever ? Math.min(18, Math.max(9, cantileverDepthM * 9)) : 0;
    const upperW = baseW + cantileverPx * 2;
    const upperX = baseX - cantileverPx;

    const availableAbove = groundY - 36;
    const roofPx =
      roofType === 'flat' ? 10 : roofType === 'mansard' || roofType === 'duplex' ? 30 : 24;
    const groundPx = hasShop
      ? Math.min(40, Math.max(28, availableAbove * 0.21))
      : Math.min(30, Math.max(22, availableAbove / Math.max(2.5, drawnUppers.length + 1.8)));
    const remainingUpperPx = Math.max(0, availableAbove - groundPx - roofPx);
    const upperFloorPx =
      drawnUppers.length > 0 ? Math.min(29, Math.max(20, remainingUpperPx / drawnUppers.length)) : 0;
    const basementPx =
      drawnBasements.length > 0
        ? Math.min(28, Math.max(20, (292 - groundY) / drawnBasements.length))
        : 0;

    const topOfGroundY = groundY - groundPx;
    const topOfUpperY = topOfGroundY - drawnUppers.length * upperFloorPx;
    const topOfRoofY = topOfUpperY - roofPx;
    const bottomOfBasementY = groundY + drawnBasements.length * basementPx;

    // Düşey Çekirdek (Merdiven + Asansör) — tek/çift daire sayısına göre eşit hücre genişliği verecek konumda
    const coreW = hasElevator ? 28 : 18;
    const typicalUnitCount =
      upperSpecs.length > 0 ? upperSpecs[0].unitCount : Math.max(1, flatsPerFloor);
    const typicalDrawCount = Math.min(Math.max(1, typicalUnitCount), 10);
    const typicalLeftCount = Math.floor(typicalDrawCount / 2);
    const coreX =
      typicalDrawCount === 1
        ? baseX + 5
        : Math.round(baseX + ((baseW - coreW) * typicalLeftCount) / typicalDrawCount);

    const buildBays = (
      x0: number,
      w0: number,
      unitCount: number,
      unitAreas: number[],
      includeCore: boolean,
      prefix: string
    ) => {
      const safeCount = Math.max(1, unitCount);
      const drawCount = Math.min(safeCount, 10);
      const bays: Array<{
        x: number;
        w: number;
        label: string;
        area: number;
        idx: number;
        needsLeftWall: boolean;
      }> = [];

      if (!includeCore) {
        const bw = w0 / drawCount;
        for (let i = 0; i < drawCount; i++) {
          bays.push({
            x: x0 + i * bw,
            w: bw,
            label: safeCount <= 6 ? `${prefix}${i + 1}` : `${i + 1}`,
            area: unitAreas[i] ?? unitAreas[0] ?? 0,
            idx: i,
            needsLeftWall: i > 0,
          });
        }
        return bays;
      }

      if (drawCount === 1) {
        if (coreX <= x0 + 24) {
          const rx = coreX + coreW;
          bays.push({
            x: rx,
            w: Math.max(20, x0 + w0 - rx),
            label: `${prefix}1`,
            area: unitAreas[0] ?? 0,
            idx: 0,
            needsLeftWall: false,
          });
        } else {
          bays.push({
            x: x0,
            w: w0,
            label: `${prefix}1`,
            area: unitAreas[0] ?? 0,
            idx: 0,
            needsLeftWall: false,
          });
        }
        return bays;
      }

      const leftCount = Math.floor(drawCount / 2);
      const rightCount = drawCount - leftCount;
      const leftSpan = Math.max(18, coreX - x0);
      const rightStart = coreX + coreW;
      const rightSpan = Math.max(18, x0 + w0 - rightStart);

      const lw = leftSpan / leftCount;
      for (let i = 0; i < leftCount; i++) {
        bays.push({
          x: x0 + i * lw,
          w: lw,
          label: safeCount <= 6 ? `${prefix}${i + 1}` : `${i + 1}`,
          area: unitAreas[i] ?? unitAreas[0] ?? 0,
          idx: i,
          needsLeftWall: i > 0,
        });
      }

      const rw = rightSpan / rightCount;
      for (let i = 0; i < rightCount; i++) {
        const num = leftCount + i + 1;
        bays.push({
          x: rightStart + i * rw,
          w: rw,
          label: safeCount <= 6 ? `${prefix}${num}` : `${num}`,
          area: unitAreas[leftCount + i] ?? unitAreas[0] ?? 0,
          idx: leftCount + i,
          needsLeftWall: i > 0,
        });
      }

      return bays;
    };

    const approxWidthM =
      footprintCalc.effectiveWidth || Math.sqrt(Math.max(25, activeBaseArea) * 1.25);
    const approxDepthM =
      footprintCalc.effectiveDepth || activeBaseArea / Math.max(4, approxWidthM);

    return {
      drawnUppers,
      hiddenUpperCount,
      groundSpec,
      drawnBasements,
      hiddenBasementCount,
      groundY,
      baseX,
      baseW,
      upperX,
      upperW,
      cantileverPx,
      groundPx,
      upperFloorPx,
      basementPx,
      roofPx,
      topOfGroundY,
      topOfUpperY,
      topOfRoofY,
      bottomOfBasementY,
      coreX,
      coreW,
      buildBays,
      approxWidthM,
      approxDepthM,
    };
  }, [
    floorSpecs,
    hasCantilever,
    cantileverDepthM,
    roofType,
    hasShop,
    hasElevator,
    flatsPerFloor,
    footprintCalc.effectiveWidth,
    footprintCalc.effectiveDepth,
    activeBaseArea,
  ]);

  // Tipik Kat Planı (2D Yatay Şema — viewBox: 460 × 316)
  const planLayout = useMemo(() => {
    const planFloor = inspectedFloor.kind === 'basement'
      ? floorSpecs.find((f) => f.floorNumber === (upperFloors > 0 ? 1 : 0)) || inspectedFloor
      : inspectedFloor;
    const isShopPlan = planFloor.kind === 'ground_shop';
    const units = Math.max(1, planFloor.unitCount);
    const drawUnits = Math.min(units, 10);

    const ratio = Math.min(1.65, Math.max(0.75, sectionLayout.approxWidthM / Math.max(4, sectionLayout.approxDepthM)));
    const planW = ratio >= 1 ? 286 : Math.round(210 * ratio);
    const planH = ratio >= 1 ? Math.round(286 / ratio) : 204;
    const clampedH = Math.min(204, Math.max(146, planH));
    const x = (460 - planW) / 2;
    const y = (316 - clampedH) / 2 + 4;

    const coreW = hasElevator ? 56 : 36;
    const coreH = 54;
    const coreX = units === 1 ? x + 8 : x + (planW - coreW) / 2;
    const coreY = y + (clampedH - coreH) / 2;

    // Kat planında N bağımsız bölümün oda kutuları
    const unitRects: Array<{
      x: number;
      y: number;
      w: number;
      h: number;
      label: string;
      area: number;
      doorSide: 'left' | 'right' | 'top' | 'bottom';
    }> = [];

    const prefix = isShopPlan ? 'Dükkân' : 'Daire';

    if (isShopPlan) {
      const sw = planW / drawUnits;
      for (let i = 0; i < drawUnits; i++) {
        unitRects.push({
          x: x + i * sw,
          y,
          w: sw,
          h: clampedH,
          label: `${prefix} ${i + 1}`,
          area: planFloor.unitAreas[i] ?? planFloor.unitAreas[0] ?? Math.round(activeBaseArea / drawUnits),
          doorSide: 'bottom',
        });
      }
    } else if (drawUnits === 1) {
      unitRects.push({
        x,
        y,
        w: planW,
        h: clampedH,
        label: 'Daire 1 (Tam Kat)',
        area: planFloor.unitAreas[0] ?? Math.round(planFloor.totalGrossArea),
        doorSide: 'left',
      });
    } else if (drawUnits === 2) {
      const half = planW / 2;
      unitRects.push(
        {
          x,
          y,
          w: half,
          h: clampedH,
          label: 'Daire 1',
          area: planFloor.unitAreas[0] ?? Math.round(planFloor.totalGrossArea / 2),
          doorSide: 'right',
        },
        {
          x: x + half,
          y,
          w: half,
          h: clampedH,
          label: 'Daire 2',
          area: planFloor.unitAreas[1] ?? planFloor.unitAreas[0] ?? Math.round(planFloor.totalGrossArea / 2),
          doorSide: 'left',
        }
      );
    } else if (drawUnits === 3) {
      const leftW = planW * 0.45;
      const rightW = planW - leftW;
      const halfH = clampedH / 2;
      unitRects.push(
        {
          x,
          y,
          w: leftW,
          h: clampedH,
          label: 'Daire 1',
          area: planFloor.unitAreas[0] ?? Math.round(planFloor.totalGrossArea / 3),
          doorSide: 'right',
        },
        {
          x: x + leftW,
          y,
          w: rightW,
          h: halfH,
          label: 'Daire 2',
          area: planFloor.unitAreas[1] ?? planFloor.unitAreas[0] ?? Math.round(planFloor.totalGrossArea / 3),
          doorSide: 'left',
        },
        {
          x: x + leftW,
          y: y + halfH,
          w: rightW,
          h: halfH,
          label: 'Daire 3',
          area: planFloor.unitAreas[2] ?? planFloor.unitAreas[0] ?? Math.round(planFloor.totalGrossArea / 3),
          doorSide: 'left',
        }
      );
    } else if (drawUnits === 4) {
      const halfW = planW / 2;
      const halfH = clampedH / 2;
      const coords = [
        { rx: x, ry: y, side: 'right' as const },
        { rx: x + halfW, ry: y, side: 'left' as const },
        { rx: x, ry: y + halfH, side: 'right' as const },
        { rx: x + halfW, ry: y + halfH, side: 'left' as const },
      ];
      coords.forEach((c, idx) => {
        unitRects.push({
          x: c.rx,
          y: c.ry,
          w: halfW,
          h: halfH,
          label: `Daire ${idx + 1}`,
          area: planFloor.unitAreas[idx] ?? planFloor.unitAreas[0] ?? Math.round(planFloor.totalGrossArea / 4),
          doorSide: c.side,
        });
      });
    } else {
      // 5 veya 6 bölüm: üst sırada ceil(N/2), alt sırada floor(N/2)
      const topCount = Math.ceil(drawUnits / 2);
      const bottomCount = drawUnits - topCount;
      const halfH = clampedH / 2;
      for (let i = 0; i < topCount; i++) {
        const w = planW / topCount;
        unitRects.push({
          x: x + i * w,
          y,
          w,
          h: halfH,
          label: `D${i + 1}`,
          area: planFloor.unitAreas[i] ?? planFloor.unitAreas[0] ?? Math.round(planFloor.totalGrossArea / units),
          doorSide: 'bottom',
        });
      }
      for (let i = 0; i < bottomCount; i++) {
        const w = planW / bottomCount;
        const num = topCount + i + 1;
        unitRects.push({
          x: x + i * w,
          y: y + halfH,
          w,
          h: halfH,
          label: `D${num}`,
          area: planFloor.unitAreas[topCount + i] ?? planFloor.unitAreas[0] ?? Math.round(planFloor.totalGrossArea / units),
          doorSide: 'top',
        });
      }
    }

    const blindFacades = cantileverInfo.facades.map((f) => f.isBlind);

    return {
      planFloor,
      isShopPlan,
      units,
      x,
      y,
      planW,
      planH: clampedH,
      coreX,
      coreY,
      coreW,
      coreH,
      unitRects,
      blindFacades,
    };
  }, [inspectedFloor, floorSpecs, upperFloors, sectionLayout.approxWidthM, sectionLayout.approxDepthM, hasElevator, activeBaseArea, cantileverInfo.facades]);

  const dividerClass = isDark ? 'border-slate-800' : 'border-stone-200/80';
  const textTitle = isDark ? 'text-slate-100' : 'text-zinc-900';
  const textMuted = isDark ? 'text-slate-400' : 'text-stone-500';
  const subSurface = isDark
    ? 'bg-slate-950/70 border-slate-800'
    : 'bg-stone-50/75 border-stone-200/80';

  const inspectedAvgNet = useMemo(() => {
    if (!inspectedFloor || inspectedFloor.unitAreas.length === 0) return 0;
    const avgGross =
      inspectedFloor.unitAreas.reduce((s, a) => s + a, 0) / inspectedFloor.unitAreas.length;
    return Math.round(
      calculateUnitAreaBreakdown({
        area: avgGross,
        flatType: inspectedFloor.kind === 'ground_shop' ? 'shop' : 'standard',
        balconyDepth: params.balconyDepth,
      }).netArea
    );
  }, [inspectedFloor, params.balconyDepth]);

  const strokeWall = isDark ? '#e2e8f0' : '#18181b';
  const strokeSlab = isDark ? '#cbd5e1' : '#18181b';
  const strokeDim = isDark ? '#64748b' : '#78716c';

  return (
    <div className={`rounded-2xl border overflow-hidden ${subSurface}`}>
      {/* Üst Teknik Çizim Başlık & Görünüm Seçici */}
      <div className={`px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 ${dividerClass} ${isDark ? 'bg-slate-900/70' : 'bg-white/90'}`}>
        <div className="flex items-center gap-2 min-w-0">
          <span className={`text-[11px] font-bold uppercase tracking-wider ${textTitle}`}>
            {viewMode === 'section' ? 'Mimari Bina Kesiti' : `${planLayout.planFloor.label} · 2D Kat Şeması`}
          </span>
          <span className={`text-[11px] font-mono tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
            H ≈ {ridgeElevationM.toFixed(1)} m
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Mimari çizim görünümü"
          className={`flex items-center p-0.5 rounded-lg border ${
            isDark ? 'bg-slate-950 border-slate-800' : 'bg-stone-100 border-stone-200'
          }`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'section'}
            onClick={() => setViewMode('section')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
              viewMode === 'section'
                ? isDark
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'bg-zinc-900 text-white'
                : isDark
                ? 'text-slate-400 hover:text-white'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Düşey Kesit
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'plan'}
            onClick={() => setViewMode('plan')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
              viewMode === 'plan'
                ? isDark
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'bg-zinc-900 text-white'
                : isDark
                ? 'text-slate-400 hover:text-white'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Kat Planı ({planLayout.units} BB)
          </button>
        </div>
      </div>

      {/* Ana Blueprint Çizim Tuvali */}
      <div className="p-2.5 sm:p-3 blueprint-surface flex items-center justify-center">
        {viewMode === 'section' ? (
          <svg
            viewBox="0 0 460 316"
            className="w-full h-auto max-h-[340px]"
            role="img"
            aria-label={`Mimari bina kesiti: ${totalFloors} kat, katta ${flatsPerFloor} bağımsız bölüm, ${basementCount} bodrum, tahmini yükseklik ${ridgeElevationM.toFixed(1)} metre`}
          >
            <defs>
              {/* Betonarme Tarama (Temel & Perde) */}
              <pattern
                id="archConcreteHatch"
                width="7"
                height="7"
                patternTransform="rotate(45 0 0)"
                patternUnits="userSpaceOnUse"
              >
                <line x1="0" y1="0" x2="0" y2="7" stroke={isDark ? '#64748b' : '#78716c'} strokeWidth="1" />
                <line x1="3.5" y1="0" x2="3.5" y2="7" stroke={isDark ? '#475569' : '#a8a29e'} strokeWidth="0.6" />
              </pattern>
              {/* Zemin Toprak Taraması */}
              <pattern
                id="archEarthHatch"
                width="12"
                height="12"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M0 12 L6 6 M6 12 L12 6 M2 4 L6 8"
                  stroke={isDark ? '#334155' : '#cbc5b9'}
                  strokeWidth="0.8"
                  fill="none"
                />
              </pattern>
              {/* Yumuşak Gökyüzü Derinliği */}
              <linearGradient id="archSkyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isDark ? '#0f172a' : '#eef1f4'} stopOpacity="0.55" />
                <stop offset="100%" stopColor={isDark ? '#0f172a' : '#ffffff'} stopOpacity="0" />
              </linearGradient>
              {/* Pencere Cam Yansıması */}
              <linearGradient id="archGlassGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={isDark ? '#38bdf8' : '#7dd3fc'} stopOpacity={isDark ? '0.22' : '0.28'} />
                <stop offset="100%" stopColor={isDark ? '#0284c7' : '#bae6fd'} stopOpacity={isDark ? '0.08' : '0.14'} />
              </linearGradient>
            </defs>

            {/* Arka Plan Gökyüzü Şeridi */}
            <rect x="6" y="6" width="448" height={sectionLayout.groundY - 6} rx="6" fill="url(#archSkyGrad)" />

            {/* Toprak / Zemin Altı Tarama */}
            <rect
              x="6"
              y={sectionLayout.groundY}
              width="448"
              height={310 - sectionLayout.groundY}
              fill="url(#archEarthHatch)"
            />
            <rect
              x="6"
              y={sectionLayout.groundY}
              width="448"
              height={310 - sectionLayout.groundY}
              fill={isDark ? 'rgba(15,23,42,0.52)' : 'rgba(235,232,224,0.45)'}
            />

            {/* ±0.00 Sokak & Kot Çizgisi */}
            <line
              x1="6"
              y1={sectionLayout.groundY}
              x2="454"
              y2={sectionLayout.groundY}
              stroke={strokeWall}
              strokeWidth="1.6"
            />

            {/* Ölçek Figürü (1.75m İnsan Silueti - Bina Ölçeğini Hissettirir) */}
            {(() => {
              const figX = sectionLayout.baseX - 24;
              const figH = Math.min(18, Math.max(10, (sectionLayout.groundPx / shopHeightM) * 1.75));
              const headR = figH * 0.14;
              return (
                <g opacity="0.72" aria-hidden="true">
                  <circle
                    cx={figX}
                    cy={sectionLayout.groundY - figH + headR}
                    r={headR}
                    fill={isDark ? '#94a3b8' : '#57534e'}
                  />
                  <path
                    d={`M${figX} ${sectionLayout.groundY - figH + headR * 2.2} L${figX} ${sectionLayout.groundY - figH * 0.35} M${figX - figH * 0.16} ${sectionLayout.groundY - figH * 0.62} L${figX + figH * 0.16} ${sectionLayout.groundY - figH * 0.62} M${figX} ${sectionLayout.groundY - figH * 0.35} L${figX - figH * 0.12} ${sectionLayout.groundY} M${figX} ${sectionLayout.groundY - figH * 0.35} L${figX + figH * 0.12} ${sectionLayout.groundY}`}
                    stroke={isDark ? '#94a3b8' : '#57534e'}
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                </g>
              );
            })()}

            {/* Radye Temel Plağı */}
            <g>
              <rect
                x={sectionLayout.baseX - 10}
                y={sectionLayout.bottomOfBasementY}
                width={sectionLayout.baseW + 20}
                height="9"
                fill="url(#archConcreteHatch)"
                stroke={strokeWall}
                strokeWidth="1.4"
              />
              <text
                x={sectionLayout.baseX + sectionLayout.baseW / 2}
                y={sectionLayout.bottomOfBasementY + 17}
                textAnchor="middle"
                fill={strokeDim}
                fontSize="6.8"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                RADYE TEMEL · TABAN ~{sectionLayout.approxWidthM.toFixed(1)}×{sectionLayout.approxDepthM.toFixed(1)} m ({Math.round(activeBaseArea)} m²)
              </text>
            </g>

            {/* BODRUM KATLARI */}
            {sectionLayout.drawnBasements.map((bSpec, bIdx) => {
              const y = sectionLayout.groundY + bIdx * sectionLayout.basementPx;
              const isSelected = inspectedFloor.floorNumber === bSpec.floorNumber;
              return (
                <g
                  key={`b-${bSpec.floorNumber}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredFloorNum(bSpec.floorNumber)}
                  onMouseLeave={() => setHoveredFloorNum(null)}
                  onClick={() => setSelectedFloorNum(bSpec.floorNumber)}
                >
                  {/* Perde Beton Dış Duvarlar + İç Hacim */}
                  <rect
                    x={sectionLayout.baseX}
                    y={y}
                    width={sectionLayout.baseW}
                    height={sectionLayout.basementPx}
                    fill={
                      bSpec.isLinkedBasement
                        ? isDark
                          ? 'rgba(245,158,11,0.16)'
                          : 'rgba(254,243,199,0.75)'
                        : isDark
                        ? '#131c2e'
                        : '#e9e6de'
                    }
                    stroke={bSpec.isLinkedBasement ? '#d97706' : strokeWall}
                    strokeWidth={isSelected ? 2 : 1.5}
                  />
                  {/* Sol & Sağ Kalın Perde Beton */}
                  <rect x={sectionLayout.baseX} y={y} width="4" height={sectionLayout.basementPx} fill="url(#archConcreteHatch)" stroke={strokeWall} strokeWidth="0.8" />
                  <rect x={sectionLayout.baseX + sectionLayout.baseW - 4} y={y} width="4" height={sectionLayout.basementPx} fill="url(#archConcreteHatch)" stroke={strokeWall} strokeWidth="0.8" />

                  {bIdx === 0 && (
                    <text
                      x={sectionLayout.baseX + sectionLayout.baseW / 2}
                      y={y + sectionLayout.basementPx * 0.65}
                      textAnchor="middle"
                      fill={bSpec.isLinkedBasement ? (isDark ? '#fde68a' : '#92400e') : isDark ? '#cbd5e1' : '#44403c'}
                      fontSize="7.6"
                      fontWeight="700"
                      fontFamily="var(--font-sans)"
                    >
                      {basementPurposeLabel}
                    </text>
                  )}

                  {/* Sol Kot Etiketi */}
                  <line
                    x1="56"
                    y1={y + sectionLayout.basementPx}
                    x2={sectionLayout.baseX - 4}
                    y2={y + sectionLayout.basementPx}
                    stroke={strokeDim}
                    strokeWidth="0.6"
                    strokeDasharray="2 2"
                  />
                  <text
                    x="52"
                    y={y + sectionLayout.basementPx + 2.5}
                    textAnchor="end"
                    fill={bSpec.isLinkedBasement ? '#d97706' : strokeDim}
                    fontSize="7.2"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {formatKot(bSpec.elevationM)}
                  </text>
                  <text
                    x={sectionLayout.baseX - 7}
                    y={y + sectionLayout.basementPx * 0.65}
                    textAnchor="end"
                    fill={bSpec.isLinkedBasement ? '#d97706' : strokeDim}
                    fontSize="7.5"
                    fontWeight="800"
                    fontFamily="var(--font-mono)"
                  >
                    {bSpec.shortLabel}
                  </text>
                </g>
              );
            })}

            {/* ZEMİN KAT (DÜKKÂN VEYA KONUT) */}
            {(() => {
              const gSpec = sectionLayout.groundSpec;
              const isSelected = inspectedFloor.floorNumber === 0;
              const groundBays = sectionLayout.buildBays(
                sectionLayout.baseX,
                sectionLayout.baseW,
                gSpec.unitCount,
                gSpec.unitAreas,
                !hasShop,
                hasShop ? 'Dük ' : 'Z'
              );
              return (
                <g
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredFloorNum(0)}
                  onMouseLeave={() => setHoveredFloorNum(null)}
                  onClick={() => setSelectedFloorNum(0)}
                >
                  {/* Kat Çerçevesi */}
                  <rect
                    x={sectionLayout.baseX}
                    y={sectionLayout.topOfGroundY}
                    width={sectionLayout.baseW}
                    height={sectionLayout.groundPx}
                    fill={isDark ? '#1e293b' : '#ffffff'}
                    stroke={isSelected ? '#d97706' : hasShop ? '#b45309' : strokeWall}
                    strokeWidth={isSelected ? 2.1 : 1.7}
                  />

                  {/* Dükkân Saçağı / Tente (varsa) */}
                  {hasShop && (
                    <>
                      <polygon
                        points={`${sectionLayout.baseX},${sectionLayout.topOfGroundY + 5} ${sectionLayout.baseX - 9},${sectionLayout.topOfGroundY + 10} ${sectionLayout.baseX},${sectionLayout.topOfGroundY + 10}`}
                        fill="#d97706"
                      />
                      <polygon
                        points={`${sectionLayout.baseX + sectionLayout.baseW},${sectionLayout.topOfGroundY + 5} ${sectionLayout.baseX + sectionLayout.baseW + 9},${sectionLayout.topOfGroundY + 10} ${sectionLayout.baseX + sectionLayout.baseW},${sectionLayout.topOfGroundY + 10}`}
                        fill="#d97706"
                      />
                    </>
                  )}

                  {groundBays.map((bay) => {
                    const isAlt = bay.idx % 2 === 1;
                    return (
                      <g key={`g-bay-${bay.idx}`}>
                        <rect
                          x={bay.x + 1.5}
                          y={sectionLayout.topOfGroundY + 2}
                          width={Math.max(4, bay.w - 3)}
                          height={Math.max(6, sectionLayout.groundPx - 3.5)}
                          fill={
                            hasShop
                              ? isAlt
                                ? isDark
                                  ? 'rgba(245,158,11,0.24)'
                                  : 'rgba(253,230,138,0.45)'
                                : isDark
                                ? 'rgba(245,158,11,0.14)'
                                : 'rgba(254,249,195,0.55)'
                              : isAlt
                              ? isDark
                                ? '#263348'
                                : '#f1eee7'
                              : isDark
                              ? '#1e293b'
                              : '#ffffff'
                          }
                        />
                        {/* Vitrin / Pencere Camı */}
                        <rect
                          x={bay.x + 5}
                          y={sectionLayout.topOfGroundY + 5}
                          width={Math.max(4, bay.w - 10)}
                          height={hasShop ? Math.max(8, sectionLayout.groundPx - 9) : Math.max(6, sectionLayout.groundPx * 0.42)}
                          rx="1"
                          fill={hasShop ? (isDark ? 'rgba(251,191,36,0.12)' : 'rgba(255,255,255,0.65)') : 'url(#archGlassGrad)'}
                          stroke={hasShop ? (isDark ? '#fbbf24' : '#d97706') : isDark ? '#475569' : '#cbd5e1'}
                          strokeWidth="0.7"
                        />
                        {/* Komşu Bölme Duvarı (Kalın 3px Taşıyıcı/Bölme Duvar) */}
                        {bay.needsLeftWall && (
                          <rect
                            x={bay.x - 1.5}
                            y={sectionLayout.topOfGroundY}
                            width="3"
                            height={sectionLayout.groundPx}
                            fill={hasShop ? (isDark ? '#fbbf24' : '#92400e') : strokeWall}
                          />
                        )}
                        {/* Bölüm Etiketi + m² */}
                        {bay.w >= 16 && (
                          <>
                            <text
                              x={bay.x + bay.w / 2}
                              y={sectionLayout.topOfGroundY + sectionLayout.groundPx * (bay.w >= 34 ? 0.48 : 0.65)}
                              textAnchor="middle"
                              fill={hasShop ? (isDark ? '#fef3c7' : '#78350f') : isDark ? '#f8fafc' : '#18181b'}
                              fontSize={gSpec.unitCount > 4 ? '6.2' : '7.5'}
                              fontWeight="800"
                              fontFamily="var(--font-mono)"
                            >
                              {hasShop && gSpec.unitCount === 1 ? 'DÜKKÂN' : bay.label}
                            </text>
                            {bay.w >= 34 && bay.area > 0 && (
                              <text
                                x={bay.x + bay.w / 2}
                                y={sectionLayout.topOfGroundY + sectionLayout.groundPx * 0.78}
                                textAnchor="middle"
                                fill={hasShop ? (isDark ? '#fcd34d' : '#92400e') : strokeDim}
                                fontSize={bay.w >= 52 ? '6.6' : '5.8'}
                                fontWeight="600"
                                fontFamily="var(--font-mono)"
                              >
                                {Math.round(bay.area)}m²
                              </text>
                            )}
                          </>
                        )}
                      </g>
                    );
                  })}

                  {/* Bodrum-Dükkân Bağlantılı İç Merdiven Kesiti */}
                  {hasShop && hasBasementAnnex && sectionLayout.drawnBasements.length > 0 && (
                    <g>
                      <rect
                        x={sectionLayout.baseX + sectionLayout.baseW * 0.74 - 12}
                        y={sectionLayout.groundY - 2.5}
                        width="24"
                        height="5"
                        fill={isDark ? '#1e293b' : '#fef3c7'}
                        stroke="#d97706"
                        strokeWidth="1"
                        strokeDasharray="2 1"
                      />
                      <path
                        d={`M${sectionLayout.baseX + sectionLayout.baseW * 0.74 - 9} ${sectionLayout.groundY - 3} L${sectionLayout.baseX + sectionLayout.baseW * 0.74 + 9} ${sectionLayout.groundY + sectionLayout.basementPx - 3}`}
                        stroke="#d97706"
                        strokeWidth="1.8"
                      />
                      <path
                        d={`M${sectionLayout.baseX + sectionLayout.baseW * 0.74 - 9} ${sectionLayout.groundY + 1} L${sectionLayout.baseX + sectionLayout.baseW * 0.74 + 5} ${sectionLayout.groundY + sectionLayout.basementPx - 3}`}
                        stroke="#d97706"
                        strokeWidth="0.9"
                        strokeDasharray="2 1.5"
                      />
                    </g>
                  )}

                  {/* Sol ±0.00 Kot Üçgeni */}
                  <polygon
                    points={`44,${sectionLayout.groundY} 40,${sectionLayout.groundY - 6} 48,${sectionLayout.groundY - 6}`}
                    fill={strokeWall}
                  />
                  <text
                    x="37"
                    y={sectionLayout.groundY - 1}
                    textAnchor="end"
                    fill={isDark ? '#f8fafc' : '#18181b'}
                    fontSize="7.4"
                    fontWeight="800"
                    fontFamily="var(--font-mono)"
                  >
                    ±0.00
                  </text>
                  <text
                    x={sectionLayout.baseX - 7}
                    y={sectionLayout.topOfGroundY + sectionLayout.groundPx * 0.62}
                    textAnchor="end"
                    fill={hasShop ? (isDark ? '#fbbf24' : '#b45309') : isDark ? '#cbd5e1' : '#27272a'}
                    fontSize="7.8"
                    fontWeight="800"
                    fontFamily="var(--font-mono)"
                  >
                    {gSpec.shortLabel}
                  </text>
                </g>
              );
            })()}

            {/* KONSOL ÇIKMA İZ DÜŞÜMÜ & ÖLÇÜSÜ */}
            {sectionLayout.cantileverPx > 0 && sectionLayout.drawnUppers.length > 0 && (
              <g>
                <line
                  x1={sectionLayout.upperX}
                  y1={sectionLayout.topOfGroundY}
                  x2={sectionLayout.upperX}
                  y2={sectionLayout.groundY}
                  stroke={strokeDim}
                  strokeWidth="0.9"
                  strokeDasharray="3 2"
                />
                <line
                  x1={sectionLayout.upperX + sectionLayout.upperW}
                  y1={sectionLayout.topOfGroundY}
                  x2={sectionLayout.upperX + sectionLayout.upperW}
                  y2={sectionLayout.groundY}
                  stroke={strokeDim}
                  strokeWidth="0.9"
                  strokeDasharray="3 2"
                />
                <text
                  x={sectionLayout.upperX + sectionLayout.cantileverPx / 2}
                  y={sectionLayout.topOfGroundY + 11}
                  textAnchor="middle"
                  fill={isDark ? '#fbbf24' : '#b45309'}
                  fontSize="6.5"
                  fontWeight="800"
                  fontFamily="var(--font-mono)"
                >
                  +{cantileverDepthM.toFixed(1)}m
                </text>
              </g>
            )}

            {/* NORMAL ÜST KONUT KATLARI */}
            {sectionLayout.drawnUppers.map((fSpec, fIdx) => {
              const y = sectionLayout.topOfGroundY - (fIdx + 1) * sectionLayout.upperFloorPx;
              const isSelected = inspectedFloor.floorNumber === fSpec.floorNumber;
              const bays = sectionLayout.buildBays(
                sectionLayout.upperX,
                sectionLayout.upperW,
                fSpec.unitCount,
                fSpec.unitAreas,
                true,
                'D'
              );
              const showBreakLine =
                sectionLayout.hiddenUpperCount > 0 && fIdx === 3;

              return (
                <g
                  key={`u-${fSpec.floorNumber}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredFloorNum(fSpec.floorNumber)}
                  onMouseLeave={() => setHoveredFloorNum(null)}
                  onClick={() => setSelectedFloorNum(fSpec.floorNumber)}
                >
                  {/* Dış Balkon Plağı & Cam Korkuluklar */}
                  {hasBalcony && (
                    <g>
                      {/* Sol Balkon */}
                      <rect
                        x={sectionLayout.upperX - 10}
                        y={y + sectionLayout.upperFloorPx - 3}
                        width="10"
                        height="3"
                        fill={strokeSlab}
                      />
                      <rect
                        x={sectionLayout.upperX - 10}
                        y={y + sectionLayout.upperFloorPx * 0.45}
                        width="10"
                        height={sectionLayout.upperFloorPx * 0.55 - 3}
                        fill="url(#archGlassGrad)"
                        stroke={strokeDim}
                        strokeWidth="0.85"
                      />
                      <line
                        x1={sectionLayout.upperX - 10}
                        y1={y + sectionLayout.upperFloorPx * 0.45}
                        x2={sectionLayout.upperX}
                        y2={y + sectionLayout.upperFloorPx * 0.45}
                        stroke={strokeWall}
                        strokeWidth="1.2"
                      />
                      {/* Sağ Balkon */}
                      <rect
                        x={sectionLayout.upperX + sectionLayout.upperW}
                        y={y + sectionLayout.upperFloorPx - 3}
                        width="10"
                        height="3"
                        fill={strokeSlab}
                      />
                      <rect
                        x={sectionLayout.upperX + sectionLayout.upperW}
                        y={y + sectionLayout.upperFloorPx * 0.45}
                        width="10"
                        height={sectionLayout.upperFloorPx * 0.55 - 3}
                        fill="url(#archGlassGrad)"
                        stroke={strokeDim}
                        strokeWidth="0.85"
                      />
                      <line
                        x1={sectionLayout.upperX + sectionLayout.upperW}
                        y1={y + sectionLayout.upperFloorPx * 0.45}
                        x2={sectionLayout.upperX + sectionLayout.upperW + 10}
                        y2={y + sectionLayout.upperFloorPx * 0.45}
                        stroke={strokeWall}
                        strokeWidth="1.2"
                      />
                    </g>
                  )}

                  {/* Kat Dış Çerçevesi */}
                  <rect
                    x={sectionLayout.upperX}
                    y={y}
                    width={sectionLayout.upperW}
                    height={sectionLayout.upperFloorPx}
                    fill={isDark ? '#1e293b' : '#ffffff'}
                    stroke={isSelected ? '#d97706' : strokeWall}
                    strokeWidth={isSelected ? 2 : 1.4}
                  />

                  {/* Kalın Betonarme Kat Döşemesi (Alt Slab) */}
                  <rect
                    x={sectionLayout.upperX}
                    y={y + sectionLayout.upperFloorPx - 2.6}
                    width={sectionLayout.upperW}
                    height="2.6"
                    fill={strokeSlab}
                  />

                  {/* Bağımsız Bölüm Hücreleri & Kalın Bölme Duvarları */}
                  {bays.map((bay) => {
                    const isAlt = bay.idx % 2 === 1;
                    return (
                      <g key={`u-${fSpec.floorNumber}-b-${bay.idx}`}>
                        <rect
                          x={bay.x + 1.5}
                          y={y + 1.5}
                          width={Math.max(4, bay.w - 3)}
                          height={Math.max(4, sectionLayout.upperFloorPx - 4.2)}
                          fill={
                            isSelected
                              ? isDark
                                ? 'rgba(245,158,11,0.14)'
                                : 'rgba(254,243,199,0.55)'
                              : isAlt
                              ? isDark
                                ? '#263449'
                                : '#f1eee7'
                              : isDark
                              ? '#1e293b'
                              : '#ffffff'
                          }
                        />
                        {/* Mimari Pencere Cam Bandı */}
                        {bay.w >= 18 && (
                          <rect
                            x={bay.x + 4}
                            y={y + 3.5}
                            width={Math.max(5, bay.w - 8)}
                            height={Math.max(4, (sectionLayout.upperFloorPx - 6) * 0.34)}
                            rx="0.8"
                            fill="url(#archGlassGrad)"
                            stroke={isDark ? '#475569' : '#cbd5e1'}
                            strokeWidth="0.6"
                          />
                        )}
                        {/* Komşu Bağımsız Bölümleri Ayıran KALIN BÖLME DUVARI (3px) */}
                        {bay.needsLeftWall && (
                          <rect
                            x={bay.x - 1.5}
                            y={y}
                            width="3"
                            height={sectionLayout.upperFloorPx}
                            fill={strokeWall}
                          />
                        )}
                        {/* Bölüm Adı & m² */}
                        {bay.w >= 58 && bay.area > 0 ? (
                          <text
                            x={bay.x + bay.w / 2}
                            y={y + sectionLayout.upperFloorPx * 0.74}
                            textAnchor="middle"
                            fill={isDark ? '#f8fafc' : '#18181b'}
                            fontSize="7.3"
                            fontWeight="800"
                            fontFamily="var(--font-mono)"
                          >
                            {bay.label} · {Math.round(bay.area)}m²
                          </text>
                        ) : bay.w >= 30 && bay.area > 0 ? (
                          <>
                            <text
                              x={bay.x + bay.w / 2}
                              y={y + sectionLayout.upperFloorPx * 0.56}
                              textAnchor="middle"
                              fill={isDark ? '#f8fafc' : '#18181b'}
                              fontSize="6.1"
                              fontWeight="800"
                              fontFamily="var(--font-mono)"
                            >
                              {bay.label}
                            </text>
                            <text
                              x={bay.x + bay.w / 2}
                              y={y + sectionLayout.upperFloorPx * 0.84}
                              textAnchor="middle"
                              fill={isDark ? '#fcd34d' : '#92400e'}
                              fontSize="5.6"
                              fontWeight="700"
                              fontFamily="var(--font-mono)"
                            >
                              {Math.round(bay.area)}m²
                            </text>
                          </>
                        ) : bay.w >= 14 ? (
                          <text
                            x={bay.x + bay.w / 2}
                            y={y + sectionLayout.upperFloorPx * 0.74}
                            textAnchor="middle"
                            fill={isDark ? '#f8fafc' : '#18181b'}
                            fontSize="6"
                            fontWeight="800"
                            fontFamily="var(--font-mono)"
                          >
                            {bay.label}
                          </text>
                        ) : null}
                      </g>
                    );
                  })}

                  {/* 10'dan fazla bölüm uyarısı */}
                  {fSpec.unitCount > 10 && fIdx === sectionLayout.drawnUppers.length - 1 && (
                    <g>
                      <rect
                        x={sectionLayout.upperX + sectionLayout.upperW / 2 - 26}
                        y={y + 3}
                        width="52"
                        height="11"
                        rx="3"
                        fill="#d97706"
                      />
                      <text
                        x={sectionLayout.upperX + sectionLayout.upperW / 2}
                        y={y + 10.5}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="6.8"
                        fontWeight="800"
                        fontFamily="var(--font-mono)"
                      >
                        {fSpec.unitCount} BB/KAT
                      </text>
                    </g>
                  )}

                  {/* Yüksek Binalar İçin Kesit Atlama Bandı */}
                  {showBreakLine && (
                    <g>
                      <rect
                        x={sectionLayout.upperX + sectionLayout.upperW / 2 - 30}
                        y={y + sectionLayout.upperFloorPx - 7}
                        width="60"
                        height="13"
                        rx="3.5"
                        fill={isDark ? '#0f172a' : '#18181b'}
                        stroke="#f59e0b"
                        strokeWidth="0.9"
                      />
                      <text
                        x={sectionLayout.upperX + sectionLayout.upperW / 2}
                        y={y + sectionLayout.upperFloorPx + 2}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="7"
                        fontWeight="800"
                        fontFamily="var(--font-mono)"
                      >
                        +{sectionLayout.hiddenUpperCount} ARA KAT
                      </text>
                    </g>
                  )}

                  {/* Sol Kat Kot Çizgisi & Etiketi */}
                  <line
                    x1="56"
                    y1={y + sectionLayout.upperFloorPx}
                    x2={sectionLayout.upperX - (hasBalcony ? 12 : 4)}
                    y2={y + sectionLayout.upperFloorPx}
                    stroke={strokeDim}
                    strokeWidth="0.55"
                    strokeDasharray="2 2"
                  />
                  <text
                    x="52"
                    y={y + sectionLayout.upperFloorPx + 2.5}
                    textAnchor="end"
                    fill={isSelected ? '#d97706' : strokeDim}
                    fontSize="7"
                    fontWeight={isSelected ? '800' : '600'}
                    fontFamily="var(--font-mono)"
                  >
                    {formatKot(fSpec.elevationM)}
                  </text>
                  <text
                    x={sectionLayout.upperX - (hasBalcony ? 14 : 6)}
                    y={y + sectionLayout.upperFloorPx * 0.65}
                    textAnchor="end"
                    fill={isSelected ? '#d97706' : isDark ? '#cbd5e1' : '#3f3f46'}
                    fontSize="7.4"
                    fontWeight="800"
                    fontFamily="var(--font-mono)"
                  >
                    {fSpec.shortLabel}
                  </text>
                </g>
              );
            })}

            {/* DÜŞEY ÇEKİRDEK: MERDİVEN KOVASI (ZİKZAK BASAMAKLI) + ASANSÖR ŞAFTI & KABİNİ */}
            {(sectionLayout.drawnUppers.length > 0 || !hasShop) && (
              <g pointerEvents="none">
                {(() => {
                  const coreTopY = sectionLayout.topOfUpperY;
                  const coreBotY = hasShop
                    ? sectionLayout.topOfGroundY
                    : sectionLayout.bottomOfBasementY;
                  const coreH = Math.max(10, coreBotY - coreTopY);
                  const stairW = hasElevator ? sectionLayout.coreW * 0.52 : sectionLayout.coreW;
                  const elevX = sectionLayout.coreX + stairW;
                  const elevW = sectionLayout.coreW - stairW;
                  const cabinY =
                    sectionLayout.drawnUppers.length >= 2
                      ? sectionLayout.topOfGroundY - sectionLayout.upperFloorPx * 1.85
                      : coreTopY + 4;
                  const cabinH = Math.min(18, Math.max(10, (sectionLayout.upperFloorPx || 20) * 0.72));

                  return (
                    <>
                      {/* Çekirdek Arka Plan & Perde Duvarları */}
                      <rect
                        x={sectionLayout.coreX}
                        y={coreTopY}
                        width={sectionLayout.coreW}
                        height={coreH}
                        fill={isDark ? '#0f172a' : '#e8e5dd'}
                        stroke={strokeWall}
                        strokeWidth="1.6"
                      />

                      {/* Kat Kat Zikzak Mimari Merdiven Kolları */}
                      {sectionLayout.drawnUppers.map((_, idx) => {
                        const fy = sectionLayout.topOfGroundY - (idx + 1) * sectionLayout.upperFloorPx;
                        const fh = sectionLayout.upperFloorPx;
                        return (
                          <g key={`stair-${idx}`}>
                            <line
                              x1={sectionLayout.coreX + 2}
                              y1={fy + fh - 1}
                              x2={sectionLayout.coreX + stairW - 2}
                              y2={fy + fh * 0.5}
                              stroke={isDark ? '#94a3b8' : '#57534e'}
                              strokeWidth="1.2"
                            />
                            <line
                              x1={sectionLayout.coreX + stairW - 2}
                              y1={fy + fh * 0.5}
                              x2={sectionLayout.coreX + 2}
                              y2={fy + 1}
                              stroke={isDark ? '#cbd5e1' : '#18181b'}
                              strokeWidth="1.2"
                            />
                          </g>
                        );
                      })}

                      {/* Asansör Şaftı + Kılavuz Ray + Kabin */}
                      {hasElevator && (
                        <g>
                          <line
                            x1={elevX}
                            y1={coreTopY}
                            x2={elevX}
                            y2={coreBotY}
                            stroke={strokeWall}
                            strokeWidth="1.2"
                          />
                          {/* Halat Çizgisi */}
                          <line
                            x1={elevX + elevW / 2}
                            y1={coreTopY + 1}
                            x2={elevX + elevW / 2}
                            y2={cabinY}
                            stroke="#d97706"
                            strokeWidth="0.9"
                            strokeDasharray="2 1.5"
                          />
                          {/* Asansör Kabini */}
                          <rect
                            x={elevX + 2.5}
                            y={cabinY}
                            width={Math.max(6, elevW - 5)}
                            height={cabinH}
                            rx="1.5"
                            fill="#d97706"
                            stroke={isDark ? '#fef3c7' : '#78350f'}
                            strokeWidth="0.8"
                          />
                          <rect
                            x={elevX + 4.5}
                            y={cabinY + 2.5}
                            width={Math.max(3, elevW - 9)}
                            height={Math.max(3, cabinH * 0.4)}
                            rx="0.6"
                            fill="#fef3c7"
                            fillOpacity="0.85"
                          />
                        </g>
                      )}
                    </>
                  );
                })()}
              </g>
            )}

            {/* ÇATI MİMARİSİ */}
            {roofType === 'flat' ? (
              <g>
                {/* Parapet Duvarları & Teras İzolasyon Plağı */}
                <rect
                  x={sectionLayout.upperX - 3}
                  y={sectionLayout.topOfUpperY - 4}
                  width={sectionLayout.upperW + 6}
                  height="4"
                  fill={strokeWall}
                />
                <rect
                  x={sectionLayout.upperX - 2}
                  y={sectionLayout.topOfRoofY}
                  width="4"
                  height={sectionLayout.roofPx}
                  fill={strokeWall}
                />
                <rect
                  x={sectionLayout.upperX + sectionLayout.upperW - 2}
                  y={sectionLayout.topOfRoofY}
                  width="4"
                  height={sectionLayout.roofPx}
                  fill={strokeWall}
                />
                {/* Asansör Makine Dairesi / Çıkış Kulesi */}
                {hasElevator && (
                  <rect
                    x={sectionLayout.coreX}
                    y={sectionLayout.topOfRoofY - 10}
                    width={sectionLayout.coreW}
                    height="12"
                    fill={isDark ? '#334155' : '#3f3f46'}
                    stroke={strokeWall}
                    strokeWidth="1.2"
                  />
                )}
              </g>
            ) : roofType === 'mansard' || roofType === 'duplex' ? (
              <g>
                {/* Mansart / Dubleks Çatı Kesiti */}
                <polygon
                  points={`${sectionLayout.upperX - 4},${sectionLayout.topOfUpperY} ${sectionLayout.upperX + 22},${sectionLayout.topOfRoofY} ${sectionLayout.upperX + sectionLayout.upperW - 22},${sectionLayout.topOfRoofY} ${sectionLayout.upperX + sectionLayout.upperW + 4},${sectionLayout.topOfUpperY}`}
                  fill={isDark ? '#1e293b' : '#f4f1ea'}
                  stroke={strokeWall}
                  strokeWidth="2.2"
                />
                {/* Çatı İç Bölme Duvarı (Mansart veya Dubleks Odaları) */}
                {flatsPerFloor >= 2 && (
                  <line
                    x1={sectionLayout.upperX + sectionLayout.upperW / 2}
                    y1={sectionLayout.topOfRoofY}
                    x2={sectionLayout.upperX + sectionLayout.upperW / 2}
                    y2={sectionLayout.topOfUpperY}
                    stroke={strokeWall}
                    strokeWidth="2.2"
                  />
                )}
                {/* Çatı Pencereleri / Güvercinlik */}
                {Array.from({ length: Math.min(4, Math.max(2, flatsPerFloor)) }).map((_, idx, arr) => {
                  const innerW = sectionLayout.upperW - 56;
                  const slot = innerW / arr.length;
                  const wx = sectionLayout.upperX + 28 + idx * slot + slot * 0.2;
                  return (
                    <rect
                      key={`rw-${idx}`}
                      x={wx}
                      y={sectionLayout.topOfRoofY + 8}
                      width={Math.min(24, Math.max(10, slot * 0.6))}
                      height="11"
                      rx="1.2"
                      fill="url(#archGlassGrad)"
                      stroke="#d97706"
                      strokeWidth="1.1"
                    />
                  );
                })}
                {/* Dubleks ise Üst Katla İç Merdiven & Açık Tavan Bağlantısı */}
                {roofType === 'duplex' && (
                  <g>
                    <line
                      x1={sectionLayout.upperX + 24}
                      y1={sectionLayout.topOfUpperY}
                      x2={sectionLayout.upperX + sectionLayout.upperW - 24}
                      y2={sectionLayout.topOfUpperY}
                      stroke="#d97706"
                      strokeWidth="2"
                      strokeDasharray="4 2.5"
                    />
                    <path
                      d={`M${sectionLayout.upperX + 34} ${sectionLayout.topOfUpperY + 8} L${sectionLayout.upperX + 54} ${sectionLayout.topOfUpperY - 12}`}
                      stroke="#d97706"
                      strokeWidth="1.8"
                    />
                  </g>
                )}
              </g>
            ) : (
              <g>
                {/* Kırma Çatı: Kesit Çatı Makası & Aşık Detayları */}
                <polygon
                  points={`${sectionLayout.upperX - 8},${sectionLayout.topOfUpperY} ${sectionLayout.upperX + sectionLayout.upperW / 2},${sectionLayout.topOfRoofY} ${sectionLayout.upperX + sectionLayout.upperW + 8},${sectionLayout.topOfUpperY}`}
                  fill={isDark ? '#1e293b' : '#ece8df'}
                  stroke={strokeWall}
                  strokeWidth="2.2"
                />
                {/* Ahşap / Çelik Çatı Dikme & Makas Çizgileri */}
                <line
                  x1={sectionLayout.upperX + sectionLayout.upperW / 2}
                  y1={sectionLayout.topOfRoofY + 2}
                  x2={sectionLayout.upperX + sectionLayout.upperW / 2}
                  y2={sectionLayout.topOfUpperY}
                  stroke={strokeDim}
                  strokeWidth="1.1"
                />
                <line
                  x1={sectionLayout.upperX + sectionLayout.upperW * 0.28}
                  y1={sectionLayout.topOfRoofY + sectionLayout.roofPx * 0.45}
                  x2={sectionLayout.upperX + sectionLayout.upperW * 0.28}
                  y2={sectionLayout.topOfUpperY}
                  stroke={strokeDim}
                  strokeWidth="0.9"
                />
                <line
                  x1={sectionLayout.upperX + sectionLayout.upperW * 0.72}
                  y1={sectionLayout.topOfRoofY + sectionLayout.roofPx * 0.45}
                  x2={sectionLayout.upperX + sectionLayout.upperW * 0.72}
                  y2={sectionLayout.topOfUpperY}
                  stroke={strokeDim}
                  strokeWidth="0.9"
                />
                <line
                  x1={sectionLayout.upperX + sectionLayout.upperW * 0.28}
                  y1={sectionLayout.topOfUpperY}
                  x2={sectionLayout.upperX + sectionLayout.upperW / 2}
                  y2={sectionLayout.topOfRoofY + sectionLayout.roofPx * 0.45}
                  stroke={strokeDim}
                  strokeWidth="0.8"
                />
                <line
                  x1={sectionLayout.upperX + sectionLayout.upperW * 0.72}
                  y1={sectionLayout.topOfUpperY}
                  x2={sectionLayout.upperX + sectionLayout.upperW / 2}
                  y2={sectionLayout.topOfRoofY + sectionLayout.roofPx * 0.45}
                  stroke={strokeDim}
                  strokeWidth="0.8"
                />
              </g>
            )}

            {/* Mahya Kot Etiketi (Sol Üst) */}
            <line
              x1="56"
              y1={sectionLayout.topOfRoofY}
              x2={sectionLayout.upperX + sectionLayout.upperW / 2}
              y2={sectionLayout.topOfRoofY}
              stroke={strokeDim}
              strokeWidth="0.6"
              strokeDasharray="2 2"
            />
            <text
              x="52"
              y={sectionLayout.topOfRoofY + 2.5}
              textAnchor="end"
              fill={isDark ? '#fbbf24' : '#b45309'}
              fontSize="7.4"
              fontWeight="800"
              fontFamily="var(--font-mono)"
            >
              {formatKot(ridgeElevationM)}
            </text>

            {/* SAĞ DÜŞEY ÖLÇÜ ZİNCİRİ (Kat Yükseklikleri + Toplam Gabari H) */}
            {(() => {
              const innerDimX = sectionLayout.upperX + sectionLayout.upperW + (hasBalcony ? 22 : 16);
              const outerDimX = innerDimX + 34;
              return (
                <g>
                  {/* İç Ölçü: Zemin & Tipik Kat Yükseklikleri */}
                  <line x1={innerDimX} y1={sectionLayout.topOfUpperY} x2={innerDimX} y2={sectionLayout.groundY} stroke={strokeDim} strokeWidth="0.8" />
                  <line x1={innerDimX - 3} y1={sectionLayout.groundY} x2={innerDimX + 3} y2={sectionLayout.groundY} stroke={strokeDim} strokeWidth="0.9" />
                  <line x1={innerDimX - 3} y1={sectionLayout.topOfGroundY} x2={innerDimX + 3} y2={sectionLayout.topOfGroundY} stroke={strokeDim} strokeWidth="0.9" />
                  <line x1={innerDimX - 3} y1={sectionLayout.topOfUpperY} x2={innerDimX + 3} y2={sectionLayout.topOfUpperY} stroke={strokeDim} strokeWidth="0.9" />
                  <text
                    x={innerDimX + 4}
                    y={(sectionLayout.topOfGroundY + sectionLayout.groundY) / 2 + 2.5}
                    fill={strokeDim}
                    fontSize="6.5"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {shopHeightM.toFixed(1)}m
                  </text>
                  {sectionLayout.drawnUppers.length > 0 && (
                    <text
                      x={innerDimX + 4}
                      y={sectionLayout.topOfGroundY - sectionLayout.upperFloorPx / 2 + 2.5}
                      fill={strokeDim}
                      fontSize="6.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      {floorHeightM.toFixed(1)}m
                    </text>
                  )}

                  {/* Dış Ölçü: Toplam Bina Yüksekliği H */}
                  <line x1={outerDimX} y1={sectionLayout.topOfRoofY} x2={outerDimX} y2={sectionLayout.groundY} stroke={strokeWall} strokeWidth="1" />
                  <line x1={outerDimX - 4} y1={sectionLayout.topOfRoofY} x2={outerDimX + 4} y2={sectionLayout.topOfRoofY} stroke={strokeWall} strokeWidth="1.2" />
                  <line x1={outerDimX - 4} y1={sectionLayout.groundY} x2={outerDimX + 4} y2={sectionLayout.groundY} stroke={strokeWall} strokeWidth="1.2" />
                  <rect
                    x={outerDimX - 18}
                    y={(sectionLayout.topOfRoofY + sectionLayout.groundY) / 2 - 8}
                    width="38"
                    height="15"
                    rx="3"
                    fill={isDark ? '#0f172a' : '#18181b'}
                  />
                  <text
                    x={outerDimX + 1}
                    y={(sectionLayout.topOfRoofY + sectionLayout.groundY) / 2 + 2.5}
                    textAnchor="middle"
                    fill="#fbbf24"
                    fontSize="7.4"
                    fontWeight="800"
                    fontFamily="var(--font-mono)"
                  >
                    {ridgeElevationM.toFixed(1)}m
                  </text>
                </g>
              );
            })()}
          </svg>
        ) : (
          /* MOD 2: CANLI 2D TİPİK KAT PLANI ŞEMASI */
          <svg
            viewBox="0 0 460 316"
            className="w-full h-auto max-h-[340px]"
            role="img"
            aria-label={`${planLayout.planFloor.label} kat planı şeması: ${planLayout.units} bağımsız bölüm`}
          >
            {/* Üst Genişlik Ölçüsü */}
            <g>
              <line
                x1={planLayout.x}
                y1={planLayout.y - 20}
                x2={planLayout.x + planLayout.planW}
                y2={planLayout.y - 20}
                stroke={strokeDim}
                strokeWidth="0.9"
              />
              <line x1={planLayout.x} y1={planLayout.y - 24} x2={planLayout.x} y2={planLayout.y - 16} stroke={strokeDim} strokeWidth="1" />
              <line x1={planLayout.x + planLayout.planW} y1={planLayout.y - 24} x2={planLayout.x + planLayout.planW} y2={planLayout.y - 16} stroke={strokeDim} strokeWidth="1" />
              <text
                x={planLayout.x + planLayout.planW / 2}
                y={planLayout.y - 25}
                textAnchor="middle"
                fill={isDark ? '#e2e8f0' : '#18181b'}
                fontSize="8.5"
                fontWeight="800"
                fontFamily="var(--font-mono)"
              >
                ~{sectionLayout.approxWidthM.toFixed(1)} m (Ön Cephe)
              </text>
            </g>

            {/* Sol Derinlik Ölçüsü */}
            <g>
              <line
                x1={planLayout.x - 20}
                y1={planLayout.y}
                x2={planLayout.x - 20}
                y2={planLayout.y + planLayout.planH}
                stroke={strokeDim}
                strokeWidth="0.9"
              />
              <line x1={planLayout.x - 24} y1={planLayout.y} x2={planLayout.x - 16} y2={planLayout.y} stroke={strokeDim} strokeWidth="1" />
              <line x1={planLayout.x - 24} y1={planLayout.y + planLayout.planH} x2={planLayout.x - 16} y2={planLayout.y + planLayout.planH} stroke={strokeDim} strokeWidth="1" />
              <text
                x={planLayout.x - 26}
                y={planLayout.y + planLayout.planH / 2 + 3}
                textAnchor="end"
                fill={isDark ? '#e2e8f0' : '#18181b'}
                fontSize="8.2"
                fontWeight="800"
                fontFamily="var(--font-mono)"
              >
                ~{sectionLayout.approxDepthM.toFixed(1)}m
              </text>
            </g>

            {/* Açık Cephelerde Balkon Şeritleri */}
            {hasBalcony && !planLayout.isShopPlan && (
              <g>
                {!planLayout.blindFacades[0] && (
                  <rect
                    x={planLayout.x + 18}
                    y={planLayout.y + planLayout.planH}
                    width={planLayout.planW - 36}
                    height="12"
                    fill={isDark ? 'rgba(56,189,248,0.12)' : 'rgba(214,211,205,0.45)'}
                    stroke={strokeDim}
                    strokeWidth="1"
                    strokeDasharray="3 2"
                  />
                )}
                {!planLayout.blindFacades[2] && (
                  <rect
                    x={planLayout.x + 18}
                    y={planLayout.y - 12}
                    width={planLayout.planW - 36}
                    height="12"
                    fill={isDark ? 'rgba(56,189,248,0.12)' : 'rgba(214,211,205,0.45)'}
                    stroke={strokeDim}
                    strokeWidth="1"
                    strokeDasharray="3 2"
                  />
                )}
              </g>
            )}

            {/* Bağımsız Bölüm Hücreleri (Kalın Bölme Duvarlı) */}
            {planLayout.unitRects.map((u, idx) => {
              const isAlt = idx % 2 === 1;
              const uNet = Math.round(
                calculateUnitAreaBreakdown({
                  area: u.area,
                  flatType: planLayout.isShopPlan ? 'shop' : 'standard',
                  balconyDepth: params.balconyDepth,
                }).netArea
              );
              return (
                <g key={`plan-u-${idx}`}>
                  <rect
                    x={u.x}
                    y={u.y}
                    width={u.w}
                    height={u.h}
                    fill={
                      planLayout.isShopPlan
                        ? isAlt
                          ? isDark
                            ? 'rgba(245,158,11,0.22)'
                            : 'rgba(253,230,138,0.42)'
                          : isDark
                          ? 'rgba(245,158,11,0.12)'
                          : 'rgba(254,249,195,0.55)'
                        : isAlt
                        ? isDark
                          ? '#263449'
                          : '#f2efe8'
                        : isDark
                        ? '#1e293b'
                        : '#ffffff'
                    }
                    stroke={strokeWall}
                    strokeWidth="3.2"
                  />
                  {/* Bölüm Adı, Brüt/Net m² ve Oda Tipi */}
                  <text
                    x={u.x + u.w / 2}
                    y={u.y + u.h / 2 - (u.h >= 75 ? 6 : 2)}
                    textAnchor="middle"
                    fill={isDark ? '#f8fafc' : '#18181b'}
                    fontSize={u.w < 68 ? '8' : planLayout.units > 4 ? '9' : '10.5'}
                    fontWeight="800"
                    fontFamily="var(--font-sans)"
                  >
                    {u.label}
                  </text>
                  <text
                    x={u.x + u.w / 2}
                    y={u.y + u.h / 2 + (u.h >= 75 ? 8 : 10)}
                    textAnchor="middle"
                    fill={isDark ? '#fbbf24' : '#b45309'}
                    fontSize={u.w < 68 ? '7.4' : '8.8'}
                    fontWeight="800"
                    fontFamily="var(--font-mono)"
                  >
                    {u.w < 68 ? `${Math.round(u.area)} m²` : `${Math.round(u.area)} m² brüt`}
                  </text>
                  {u.h >= 80 && u.w >= 86 && (
                    <text
                      x={u.x + u.w / 2}
                      y={u.y + u.h / 2 + 21}
                      textAnchor="middle"
                      fill={strokeDim}
                      fontSize="7.4"
                      fontWeight="600"
                      fontFamily="var(--font-mono)"
                    >
                      ~{uNet} m² net {!planLayout.isShopPlan ? `· ${params.roomType || '3+1'}` : ''}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Dış Kalın Taşıyıcı Çerçeve + Köşe Kolonları */}
            <rect
              x={planLayout.x}
              y={planLayout.y}
              width={planLayout.planW}
              height={planLayout.planH}
              fill="none"
              stroke={strokeWall}
              strokeWidth="4.5"
            />
            {[
              [planLayout.x, planLayout.y],
              [planLayout.x + planLayout.planW - 7, planLayout.y],
              [planLayout.x, planLayout.y + planLayout.planH - 7],
              [planLayout.x + planLayout.planW - 7, planLayout.y + planLayout.planH - 7],
              [planLayout.x + planLayout.planW / 2 - 3.5, planLayout.y],
              [planLayout.x + planLayout.planW / 2 - 3.5, planLayout.y + planLayout.planH - 7],
            ].map(([cx, cy], idx) => (
              <rect key={`col-${idx}`} x={cx} y={cy} width="7" height="7" fill={strokeWall} />
            ))}

            {/* Merkezi Çekirdek (Merdiven Basamakları + Asansör Şaftı) */}
            {!planLayout.isShopPlan && (
              <g>
                <rect
                  x={planLayout.coreX}
                  y={planLayout.coreY}
                  width={planLayout.coreW}
                  height={planLayout.coreH}
                  fill={isDark ? '#0f172a' : '#e7e4dc'}
                  stroke={strokeWall}
                  strokeWidth="2.5"
                />
                {/* Basamak Çizgileri */}
                {Array.from({ length: 6 }).map((_, sIdx) => {
                  const sy = planLayout.coreY + 6 + sIdx * 7.5;
                  return (
                    <line
                      key={`step-${sIdx}`}
                      x1={planLayout.coreX + 3}
                      y1={sy}
                      x2={planLayout.coreX + (hasElevator ? 24 : planLayout.coreW - 3)}
                      y2={sy}
                      stroke={strokeDim}
                      strokeWidth="0.9"
                    />
                  );
                })}
                {/* Asansör Kutusu (X işareti) */}
                {hasElevator && (
                  <g>
                    <rect
                      x={planLayout.coreX + 27}
                      y={planLayout.coreY + 8}
                      width={planLayout.coreW - 32}
                      height={planLayout.coreH - 16}
                      fill={isDark ? 'rgba(245,158,11,0.2)' : 'rgba(245,158,11,0.22)'}
                      stroke="#d97706"
                      strokeWidth="1.2"
                    />
                    <line
                      x1={planLayout.coreX + 27}
                      y1={planLayout.coreY + 8}
                      x2={planLayout.coreX + planLayout.coreW - 5}
                      y2={planLayout.coreY + planLayout.coreH - 8}
                      stroke="#d97706"
                      strokeWidth="0.8"
                    />
                    <line
                      x1={planLayout.coreX + planLayout.coreW - 5}
                      y1={planLayout.coreY + 8}
                      x2={planLayout.coreX + 27}
                      y2={planLayout.coreY + planLayout.coreH - 8}
                      stroke="#d97706"
                      strokeWidth="0.8"
                    />
                    <text
                      x={planLayout.coreX + 27 + (planLayout.coreW - 32) / 2}
                      y={planLayout.coreY + planLayout.coreH / 2 + 2.5}
                      textAnchor="middle"
                      fill={isDark ? '#fde68a' : '#78350f'}
                      fontSize="7"
                      fontWeight="800"
                      fontFamily="var(--font-mono)"
                    >
                      AS
                    </text>
                  </g>
                )}
              </g>
            )}

            {/* Bitişik / Kör Cephe İşareti */}
            {planLayout.blindFacades[1] && (
              <text
                x={planLayout.x + planLayout.planW + 10}
                y={planLayout.y + planLayout.planH / 2}
                fill={strokeDim}
                fontSize="7.2"
                fontWeight="700"
                fontFamily="var(--font-sans)"
              >
                BİTİŞİK
              </text>
            )}
            {planLayout.blindFacades[3] && (
              <text
                x={planLayout.x - 10}
                y={planLayout.y + planLayout.planH - 8}
                textAnchor="end"
                fill={strokeDim}
                fontSize="7.2"
                fontWeight="700"
                fontFamily="var(--font-sans)"
              >
                BİTİŞİK
              </text>
            )}

            {/* Alt Sokak / Giriş Yönü */}
            <text
              x={planLayout.x + planLayout.planW / 2}
              y={planLayout.y + planLayout.planH + (hasBalcony && !planLayout.isShopPlan ? 26 : 16)}
              textAnchor="middle"
              fill={strokeDim}
              fontSize="7.5"
              fontWeight="700"
              fontFamily="var(--font-sans)"
            >
              ▲ BİNA ANA GİRİŞ / YOL CEPHESİ
            </text>
          </svg>
        )}
      </div>

      {/* Etkileşimli Seçili Kat Bilgi Çubuğu (Kesitte kata dokununca güncellenir) */}
      {inspectedFloor && (
        <div
          className={`px-3.5 py-2 border-t flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums ${dividerClass} ${
            isDark ? 'bg-slate-900/80' : 'bg-white'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className={`px-2 py-0.5 rounded-md font-mono font-bold text-[11px] ${
                isDark ? 'bg-amber-400/15 text-amber-300' : 'bg-zinc-900 text-amber-400'
              }`}
            >
              {inspectedFloor.label}
            </span>
            <span className={`font-mono text-[11px] ${textMuted}`}>
              Kot {formatKot(inspectedFloor.elevationM)} m · h={inspectedFloor.heightM.toFixed(1)}m
            </span>
          </div>
          <div className={`font-mono font-semibold text-[11px] ${textTitle}`}>
            {inspectedFloor.kind === 'basement' && inspectedFloor.unitCount === 0 ? (
              <span>{basementPurposeLabel} · {Math.round(inspectedFloor.totalGrossArea)} m²</span>
            ) : inspectedFloor.unitCount > 1 ? (
              <span>
                {inspectedFloor.unitCount} BB ·{' '}
                {Math.round(inspectedFloor.totalGrossArea / inspectedFloor.unitCount)} m²/daire · Kat{' '}
                {Math.round(inspectedFloor.totalGrossArea)} m²
              </span>
            ) : (
              <span>
                1 BB · {Math.round(inspectedFloor.totalGrossArea)} m² brüt
                {inspectedAvgNet > 0 ? ` (~${inspectedAvgNet} m² net)` : ''}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Alt Mimari Özet Bandı */}
      <div
        className={`grid grid-cols-3 divide-x border-t text-center py-2 text-xs tabular-nums ${dividerClass} ${
          isDark ? 'divide-slate-800 bg-slate-950/60' : 'divide-stone-200/80 bg-stone-50/70'
        }`}
      >
        <div className="px-2">
          <span className={`block text-[10px] font-medium ${textMuted}`}>Toplam Bölüm</span>
          <strong className={`font-mono font-bold ${textTitle}`}>{totalUnitsDisplay} BB</strong>
        </div>
        <div className="px-2">
          <span className={`block text-[10px] font-medium ${textMuted}`}>Çıkma Kazancı</span>
          <strong className={`font-mono font-bold ${textTitle}`}>
            {cantileverInfo.singleFloorDiff > 0
              ? `+${Math.round(cantileverInfo.singleFloorDiff)} m²/kat`
              : 'Yok'}
          </strong>
        </div>
        <div className="px-2">
          <span className={`block text-[10px] font-medium ${textMuted}`}>Toplam İnşaat</span>
          <strong className={`font-mono font-bold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
            {Math.round(results.totalArea || 0).toLocaleString('tr-TR')} m²
          </strong>
        </div>
      </div>
    </div>
  );
};
