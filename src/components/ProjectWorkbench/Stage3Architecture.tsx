import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Home,
  Layers,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import {
  AppTheme,
  CalculationResult,
  FlatItem,
  ProjectParams,
  RoomType,
  ShopLocation,
} from '../../types';
import {
  calculateCantileverDetails,
  calculateFlatCount,
  calculateUnitAreaBreakdown,
} from '../../utils/calculatorEngine';
import { calculateFootprint } from '../../utils/footprintUtils';
import { parseClampedInteger } from '../../utils/workbenchHelpers';
import { WorkbenchEvaluation } from './WorkbenchLiveSummary';

interface Stage3ArchitectureProps {
  params: ProjectParams;
  results: CalculationResult;
  onChangeParams: (updates: Partial<ProjectParams>) => void;
  theme?: AppTheme;
  evaluation?: WorkbenchEvaluation;
  onGoToStage: (stage: number, focusFieldId?: string) => void;
}

const ToggleSwitch: React.FC<{
  checked: boolean;
  disabled?: boolean;
  isDark?: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
}> = ({ checked, disabled, isDark, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-1 ${
      checked
        ? isDark
          ? 'bg-amber-400'
          : 'bg-zinc-900'
        : isDark
        ? 'bg-slate-700'
        : 'bg-stone-300'
    }`}
  >
    <span
      className={`inline-block h-3.5 w-3.5 transform rounded-full shadow-xs transition-transform ${
        checked && isDark ? 'bg-zinc-950' : 'bg-white'
      } ${checked ? 'translate-x-4.5' : 'translate-x-1'}`}
    />
  </button>
);

export const Stage3Architecture: React.FC<Stage3ArchitectureProps> = ({
  params,
  results,
  onChangeParams,
  theme = 'light',
  evaluation,
  onGoToStage,
}) => {
  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const bgCard = isDark
    ? 'bg-slate-900 border-slate-800'
    : isGray
    ? 'bg-white border-stone-300'
    : 'bg-white border-stone-200/90 arch-card';
  const subSurface = isDark
    ? 'bg-slate-950/60 border-slate-800'
    : isGray
    ? 'bg-stone-50 border-stone-300'
    : 'bg-stone-50/75 border-stone-200/80';
  const textTitle = isDark ? 'text-slate-100' : 'text-zinc-900';
  const textBody = isDark ? 'text-slate-300' : 'text-zinc-700';
  const textMuted = isDark ? 'text-slate-400' : 'text-stone-500';
  const dividerClass = isDark
    ? 'border-slate-800'
    : isGray
    ? 'border-stone-300'
    : 'border-stone-200/80';
  const focusRingClass = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-900'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-1';
  const inputBg = isDark
    ? 'bg-slate-950 text-slate-100 border-slate-700 focus:border-amber-400 focus:outline-hidden focus:ring-2 focus:ring-amber-400/20'
    : 'bg-white text-zinc-900 border-stone-300 focus:border-zinc-900 focus:outline-hidden focus:ring-2 focus:ring-zinc-900/10';
  const stepperBtnClass = isDark
    ? 'w-8 h-full flex items-center justify-center text-slate-300 hover:bg-slate-800 hover:text-white transition-colors disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed'
    : 'w-8 h-full flex items-center justify-center text-zinc-600 hover:bg-stone-100 hover:text-zinc-950 transition-colors disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed';

  const hasBasement = (params.basementCount ?? 1) > 0;
  const basementCount = hasBasement ? Math.max(1, params.basementCount ?? 1) : 0;
  const hasShop = !!params.hasGroundFloorShop;
  const newShopLocation = params.shopLocation || 'ground';
  const shopRequiresBasement = hasShop && (params.basementLinkedToShop === true || newShopLocation !== 'ground');
  const hasBasementAnnex =
    hasBasement &&
    hasShop &&
    (params.basementLinkedToShop === true ||
      (params.basementLinkedToShop === undefined &&
        (params.shopLocation === 'both' ||
          Boolean(params.basementConfig?.some((u) => u.type === 'shop_storage')))));

  const footprintCalc = useMemo(
    () => calculateFootprint(params.footprintInputMode, params),
    [params]
  );
  const activeBaseArea = results.baseArea || footprintCalc.area || 100;
  const cantileverInfo = useMemo(
    () => calculateCantileverDetails(params, activeBaseArea, footprintCalc),
    [params, activeBaseArea, footprintCalc]
  );

  const groupedFlats = useMemo(() => {
    const groups: Record<number, FlatItem[]> = {};
    (params.flats || []).forEach((flat) => {
      if (flat.flatType === 'shelter' || flat.flatType === 'parking' || flat.flatType === 'storage') {
        return;
      }
      const floor = flat.floorNumber ?? 0;
      if (!groups[floor]) groups[floor] = [];
      groups[floor].push(flat);
    });
    return Object.entries(groups).sort((a, b) => Number(b[0]) - Number(a[0]));
  }, [params.flats]);

  const stage3Status = evaluation?.stages?.[3]?.status;
  const statusBadge =
    stage3Status === 'completed'
      ? {
          label: 'Hazır',
          classes: isDark
            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
            : 'bg-emerald-50 text-emerald-700 border-emerald-200',
          isOk: true,
        }
      : stage3Status === 'needs_check'
      ? {
          label: 'Kontrol Gerekli',
          classes: isDark
            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
            : 'bg-amber-50 text-amber-800 border-amber-200',
          isOk: false,
        }
      : {
          label: 'Kat & Daire Eksik',
          classes: isDark
            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
            : 'bg-amber-50 text-amber-800 border-amber-200',
          isOk: false,
        };

  const defaultGroundShopArea = parseFloat(
    ((params.baseBuildArea || 100) / Math.max(1, params.shopCount || 1)).toFixed(2)
  );
  const groundShopAreaVal = params.shopArea || defaultGroundShopArea;
  const annexShopAreaVal = hasBasementAnnex
    ? params.shopBasementAnnexArea && params.shopBasementAnnexArea > 0
      ? params.shopBasementAnnexArea
      : defaultGroundShopArea
    : 0;
  const totalCombinedShopArea = parseFloat((groundShopAreaVal + annexShopAreaVal).toFixed(2));

  const totalUnitsDisplay = results.unitBreakdown?.totalUnits || calculateFlatCount(params);
  const totalFloors = Math.max(1, params.floorCount || 1);
  const upperFloors = Math.max(0, totalFloors - 1);
  const resFloors = hasShop ? upperFloors : totalFloors;
  const residentialCount =
    results.unitBreakdown?.residentialCount ?? resFloors * (params.flatsPerFloor || 2);
  const commercialCount =
    results.unitBreakdown?.commercialCount ?? (hasShop ? params.shopCount || 1 : 0);

  // Canlı 2D Mimari Bina Kesiti Geometrisi (Çoklu Bağımsız Bölüm + Çekirdek Kesiti)
  const sectionGeometry = useMemo(() => {
    const floorHVal = params.floorHeight || 2.9;
    const shopHVal = hasShop ? params.shopHeight || 3.8 : floorHVal;
    const roofType = params.roofType || 'gable';
    const roofAtticType =
      params.roofAtticType || (roofType === 'mansard' ? 'independent' : 'duplex_unified');
    const roofHeightM =
      roofType === 'flat' ? 0.9 : roofType === 'mansard' || roofType === 'duplex' ? 2.6 : 2.0;
    const totalAboveGroundM = shopHVal + upperFloors * floorHVal + roofHeightM;

    const maxDrawnUpper = 7;
    const drawnUpper = Math.min(upperFloors, maxDrawnUpper);
    const hiddenUpper = Math.max(0, upperFloors - maxDrawnUpper);
    const drawnBasements = Math.min(basementCount, 2);
    const hiddenBasements = Math.max(0, basementCount - 2);

    const hasElevator = (params.elevatorCount ?? 1) > 0;
    const hasBalcony = (params.balconyDepth ?? 1.4) > 0;
    const flatsPerFloorCount = Math.max(1, params.flatsPerFloor || 2);
    const shopUnitsCount = hasShop ? Math.max(1, params.shopCount || 1) : 0;

    // Kat bazlı gerçek bağımsız bölüm haritası (params.flats'ten)
    const flatsByFloor = new Map<number, FlatItem[]>();
    groupedFlats.forEach(([floorKey, items]) => {
      flatsByFloor.set(Number(floorKey), items);
    });

    const getFloorUnitCount = (floorNum: number): number => {
      const actual = flatsByFloor.get(floorNum);
      if (actual && actual.length > 0) {
        const nonMansard = actual.filter((f) => f.flatType !== 'mansard');
        if (nonMansard.length > 0) return nonMansard.length;
      }
      if (floorNum === 0 && hasShop) return shopUnitsCount;
      return flatsPerFloorCount;
    };

    const typicalFloorArea = cantileverInfo.upperFloorArea || activeBaseArea;
    const avgFlatSqm = Math.round(typicalFloorArea / Math.max(1, flatsPerFloorCount));

    // ViewBox: 300 × 218
    const canvasW = 300;
    const groundY = drawnBasements > 0 ? 168 : 190;
    const baseW = 166;
    const baseX = (canvasW - baseW) / 2 - 4;
    const cantileverPx = params.hasCantilever
      ? Math.min(16, Math.max(8, (params.cantileverDepth || 1.2) * 8))
      : 0;
    const upperW = baseW + cantileverPx * 2;
    const upperX = baseX - cantileverPx;

    const availableAbove = groundY - 30;
    const roofPx =
      roofType === 'flat' ? 7 : roofType === 'mansard' || roofType === 'duplex' ? 22 : 18;
    const groundPx = hasShop
      ? Math.min(28, Math.max(20, availableAbove * 0.22))
      : Math.min(22, Math.max(15, availableAbove / Math.max(2, drawnUpper + 2)));
    const remainingForUpper = Math.max(0, availableAbove - groundPx - roofPx);
    const upperFloorPx =
      drawnUpper > 0 ? Math.min(21, Math.max(12, remainingForUpper / drawnUpper)) : 0;
    const basementPx =
      drawnBasements > 0 ? Math.min(19, Math.max(13, (208 - groundY) / drawnBasements)) : 0;

    const topOfGroundY = groundY - groundPx;
    const topOfUpperY = topOfGroundY - drawnUpper * upperFloorPx;
    const topOfRoofY = topOfUpperY - roofPx;

    // Merkezi düşey çekirdek (Merdiven + varsa Asansör)
    const coreW = hasElevator ? 22 : 13;
    const coreX =
      flatsPerFloorCount === 1
        ? baseX + 4
        : baseX + (baseW - coreW) / 2;

    // Verilen kat genişliğini çekirdek etrafında N bağımsız bölüme böler
    const buildUnitBays = (
      floorX: number,
      floorW: number,
      unitCount: number,
      includeCore: boolean,
      prefix: string
    ): Array<{ x: number; w: number; label: string; idx: number }> => {
      const safeCount = Math.max(1, unitCount);
      const maxDraw = 6;
      const drawCount = Math.min(safeCount, maxDraw);
      const bays: Array<{ x: number; w: number; label: string; idx: number }> = [];

      if (!includeCore) {
        const w = floorW / drawCount;
        for (let i = 0; i < drawCount; i++) {
          bays.push({
            x: floorX + i * w,
            w,
            label: safeCount <= 4 ? `${prefix}${i + 1}` : `${i + 1}`,
            idx: i,
          });
        }
        return bays;
      }

      if (drawCount === 1) {
        const rightStart = coreX + coreW;
        const rightW = Math.max(10, floorX + floorW - rightStart);
        bays.push({
          x: rightStart,
          w: rightW,
          label: `${prefix}1`,
          idx: 0,
        });
        return bays;
      }

      const leftCount = Math.floor(drawCount / 2);
      const rightCount = drawCount - leftCount;
      const leftSpan = Math.max(12, coreX - floorX);
      const rightStart = coreX + coreW;
      const rightSpan = Math.max(12, floorX + floorW - rightStart);

      const leftBayW = leftSpan / leftCount;
      for (let i = 0; i < leftCount; i++) {
        bays.push({
          x: floorX + i * leftBayW,
          w: leftBayW,
          label: safeCount <= 4 ? `${prefix}${i + 1}` : `${i + 1}`,
          idx: i,
        });
      }

      const rightBayW = rightSpan / rightCount;
      for (let i = 0; i < rightCount; i++) {
        const num = leftCount + i + 1;
        bays.push({
          x: rightStart + i * rightBayW,
          w: rightBayW,
          label: safeCount <= 4 ? `${prefix}${num}` : `${num}`,
          idx: leftCount + i,
        });
      }
      return bays;
    };

    const basementPurposeLabel = hasBasementAnnex
      ? 'Dükkân Eklentisi'
      : params.basementPurpose === 'parking'
      ? 'Otopark'
      : params.basementPurpose === 'commercial_shop'
      ? 'Ticari B.B.'
      : params.basementPurpose === 'residential'
      ? 'Bodrum Konut'
      : 'Sığınak & Depo';

    const mansardUnits =
      results.unitBreakdown?.mansardUnitsCount ||
      (roofType === 'mansard' && roofAtticType === 'independent' ? flatsPerFloorCount : 0);

    return {
      totalAboveGroundM,
      roofType,
      roofAtticType,
      drawnUpper,
      hiddenUpper,
      drawnBasements,
      hiddenBasements,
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
      hasElevator,
      hasBalcony,
      coreX,
      coreW,
      flatsPerFloorCount,
      shopUnitsCount,
      avgFlatSqm,
      basementPurposeLabel,
      mansardUnits,
      getFloorUnitCount,
      buildUnitBays,
    };
  }, [
    params.floorHeight,
    params.shopHeight,
    params.roofType,
    params.roofAtticType,
    params.hasCantilever,
    params.cantileverDepth,
    params.flatsPerFloor,
    params.shopCount,
    params.elevatorCount,
    params.balconyDepth,
    params.basementPurpose,
    hasShop,
    hasBasementAnnex,
    upperFloors,
    basementCount,
    groupedFlats,
    cantileverInfo.upperFloorArea,
    activeBaseArea,
    results.unitBreakdown?.mansardUnitsCount,
  ]);

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Üst Ana Kart: Kat & Daire Kurgusu + Canlı 2D Bina Kesiti */}
      <div className={`${bgCard} rounded-2xl p-5 sm:p-6 border space-y-5`}>
        <div className={`flex items-center justify-between gap-3 pb-3.5 border-b ${dividerClass}`}>
          <h2 className={`text-base sm:text-lg font-bold tracking-tight ${textTitle}`}>
            3. Mimari Tasarım ve Yapılandırma
          </h2>
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-lg border shrink-0 inline-flex items-center gap-1.5 ${statusBadge.classes}`}
          >
            {statusBadge.isOk ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5" />
            )}
            <span>{statusBadge.label}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Sol: Temel Yapı & Daire Girdileri */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Kat Sayısı (- / + Stepper) */}
              <div className="space-y-1.5">
                <label htmlFor="minimalFloorCountInput" className={`block text-xs font-semibold ${textBody}`}>
                  Kat Sayısı (Z+N)
                </label>
                <div
                  className={`flex items-center h-10 rounded-xl border overflow-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-white border-stone-300'
                  }`}
                >
                  <button
                    type="button"
                    aria-label="Kat sayısını azalt"
                    disabled={(params.floorCount || 1) <= 1}
                    onClick={() =>
                      onChangeParams({ floorCount: Math.max(1, (params.floorCount || 1) - 1) })
                    }
                    className={stepperBtnClass}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    id="minimalFloorCountInput"
                    type="number"
                    min={1}
                    max={40}
                    value={params.floorCount || ''}
                    onChange={(e) => {
                      const clamped = parseClampedInteger(e.target.value, 1, 40);
                      onChangeParams({ floorCount: clamped === null ? 0 : clamped });
                    }}
                    className={`w-full min-w-0 h-full text-center text-sm font-bold font-mono tabular-nums bg-transparent focus:outline-none ${textTitle}`}
                  />
                  <button
                    type="button"
                    aria-label="Kat sayısını artır"
                    disabled={(params.floorCount || 1) >= 40}
                    onClick={() =>
                      onChangeParams({ floorCount: Math.min(40, (params.floorCount || 0) + 1) })
                    }
                    className={stepperBtnClass}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                {params.floorCount > 0 && (
                  <span className={`block text-[11px] tabular-nums ${textMuted}`}>
                    Zemin + {params.floorCount - 1} kat
                  </span>
                )}
              </div>

              {/* Katta Daire (- / + Stepper) */}
              <div className="space-y-1.5">
                <label htmlFor="minimalFlatsPerFloorInput" className={`block text-xs font-semibold ${textBody}`}>
                  Katta Daire
                </label>
                <div
                  className={`flex items-center h-10 rounded-xl border overflow-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-white border-stone-300'
                  }`}
                >
                  <button
                    type="button"
                    aria-label="Kattaki daire sayısını azalt"
                    disabled={(params.flatsPerFloor || 1) <= 1}
                    onClick={() =>
                      onChangeParams({ flatsPerFloor: Math.max(1, (params.flatsPerFloor || 1) - 1) })
                    }
                    className={stepperBtnClass}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    id="minimalFlatsPerFloorInput"
                    type="number"
                    min={1}
                    max={10}
                    value={params.flatsPerFloor || ''}
                    onChange={(e) => {
                      const clamped = parseClampedInteger(e.target.value, 1, 10);
                      onChangeParams({ flatsPerFloor: clamped === null ? 0 : clamped });
                    }}
                    className={`w-full min-w-0 h-full text-center text-sm font-bold font-mono tabular-nums bg-transparent focus:outline-none ${textTitle}`}
                  />
                  <button
                    type="button"
                    aria-label="Kattaki daire sayısını artır"
                    disabled={(params.flatsPerFloor || 1) >= 10}
                    onClick={() =>
                      onChangeParams({ flatsPerFloor: Math.min(10, (params.flatsPerFloor || 0) + 1) })
                    }
                    className={stepperBtnClass}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="minimalFloorHeightInput" className={`block text-xs font-semibold ${textBody}`}>
                  Kat Yük. (m)
                </label>
                <input
                  id="minimalFloorHeightInput"
                  type="number"
                  step={0.05}
                  min={2.5}
                  max={4.5}
                  value={params.floorHeight || 2.9}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value);
                    onChangeParams({
                      floorHeight: Number.isFinite(parsed)
                        ? Math.min(4.5, Math.max(2.5, parsed))
                        : 2.9,
                    });
                  }}
                  className={`w-full min-h-10 text-sm font-bold font-mono tabular-nums px-3 py-2 rounded-xl border ${inputBg}`}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="minimalRoomTypeSelect" className={`block text-xs font-semibold ${textBody}`}>
                  Oda Tipi
                </label>
                <select
                  id="minimalRoomTypeSelect"
                  value={params.roomType || '3+1'}
                  onChange={(e) => onChangeParams({ roomType: e.target.value as RoomType })}
                  className={`w-full min-h-10 text-xs font-semibold px-3 py-2 rounded-xl border ${inputBg}`}
                >
                  <option value="1+1">1+1</option>
                  <option value="2+1">2+1</option>
                  <option value="3+1">3+1</option>
                  <option value="4+1">4+1</option>
                  <option value="5+1">5+1</option>
                </select>
              </div>
            </div>

            {/* Balkon & Asansör Satırı */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 ${subSurface}`}>
                <div className="flex items-center gap-2.5">
                  <ToggleSwitch
                    isDark={isDark}
                    checked={(params.balconyDepth ?? 1.4) > 0}
                    onChange={(checked) => onChangeParams({ balconyDepth: checked ? 1.4 : 0 })}
                    ariaLabel="Balkon"
                  />
                  <span className={`text-xs font-semibold ${textTitle}`}>Balkon</span>
                </div>
                {(params.balconyDepth ?? 1.4) > 0 && (
                  <div className="flex items-center gap-1.5">
                    <input
                      aria-label="Balkon derinliği (m)"
                      type="number"
                      step="0.1"
                      min="0.1"
                      max="3"
                      value={params.balconyDepth ?? 1.4}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        onChangeParams({
                          balconyDepth: Number.isFinite(val) ? Math.min(3, Math.max(0, val)) : 1.4,
                        });
                      }}
                      className={`w-16 min-h-8 rounded-lg border px-2 py-1 text-xs font-mono font-bold tabular-nums text-right ${inputBg}`}
                    />
                    <span className={`text-[11px] font-semibold ${textMuted}`}>m</span>
                  </div>
                )}
              </div>

              <div
                id="stage3ElevatorGroup"
                tabIndex={-1}
                className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 ${subSurface}`}
              >
                <div className="flex items-center gap-2.5">
                  <ToggleSwitch
                    isDark={isDark}
                    checked={(params.elevatorCount ?? 1) > 0}
                    onChange={(checked) => onChangeParams({ elevatorCount: checked ? 1 : 0 })}
                    ariaLabel="Asansör"
                  />
                  <span className={`text-xs font-semibold ${textTitle}`}>Asansör</span>
                </div>
                {(params.elevatorCount ?? 1) > 0 && (
                  <select
                    aria-label="Asansör adedi"
                    value={params.elevatorCount ?? 1}
                    onChange={(e) => onChangeParams({ elevatorCount: Number(e.target.value) })}
                    className={`min-h-8 rounded-lg border px-2.5 py-1 text-xs font-semibold ${inputBg}`}
                  >
                    <option value={1}>1 Adet</option>
                    <option value={2}>2 Adet</option>
                    <option value={3}>3 Adet</option>
                  </select>
                )}
              </div>
            </div>

            {/* Kompakt Bölüm Kırılım Özeti */}
            <div className={`px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${subSurface}`}>
              <div className={`flex flex-wrap items-center gap-2 font-semibold ${textBody}`}>
                <span className={`font-mono font-black ${textTitle}`}>{totalUnitsDisplay} Bölüm</span>
                <span className={textMuted}>·</span>
                <span>{residentialCount} Konut</span>
                {commercialCount > 0 && (
                  <>
                    <span className={textMuted}>·</span>
                    <span className={isDark ? 'text-amber-300' : 'text-amber-700'}>
                      {commercialCount} Dükkân{hasBasementAnnex ? ' (Bodrum Bağlı)' : ''}
                    </span>
                  </>
                )}
                {results.unitBreakdown?.mansardUnitsCount ? (
                  <>
                    <span className={textMuted}>·</span>
                    <span>{results.unitBreakdown.mansardUnitsCount} Mansart</span>
                  </>
                ) : null}
                {(results.unitBreakdown?.basementUnitsCount ?? 0) > 0 && (
                  <>
                    <span className={textMuted}>·</span>
                    <span>{results.unitBreakdown.basementUnitsCount} Bodrum</span>
                  </>
                )}
              </div>
              <span className={`font-mono text-[11px] font-semibold ${textMuted}`}>
                Z+{upperFloors} · {hasBasement ? `${basementCount}B` : 'Bodrumsuz'}
              </span>
            </div>
          </div>

          {/* Sağ: Canlı 2D Mimari Bina Kesiti (Çoklu Bağımsız Bölüm & Çekirdek Kesiti) */}
          <div className={`lg:col-span-5 rounded-xl border overflow-hidden ${subSurface}`}>
            <div className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 text-[11px] font-semibold ${dividerClass}`}>
              <span className={`uppercase tracking-wider ${textMuted}`}>
                Canlı Bina Kesiti · {sectionGeometry.flatsPerFloorCount} BB/Kat
              </span>
              <span className={`font-mono tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                H ≈ {sectionGeometry.totalAboveGroundM.toFixed(1)} m
              </span>
            </div>

            <div className="p-2.5 blueprint-surface flex items-center justify-center">
              <svg
                viewBox="0 0 300 218"
                className="w-full max-w-[320px] h-auto"
                role="img"
                aria-label={`Canlı bina kesiti: ${totalFloors} kat, katta ${sectionGeometry.flatsPerFloorCount} bağımsız bölüm, ${basementCount} bodrum, tahmini yükseklik ${sectionGeometry.totalAboveGroundM.toFixed(1)} metre`}
              >
                <defs>
                  <pattern
                    id="stage3BasementHatch"
                    width="6"
                    height="6"
                    patternTransform="rotate(45 0 0)"
                    patternUnits="userSpaceOnUse"
                  >
                    <line
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="6"
                      stroke={isDark ? '#475569' : '#a8a29e'}
                      strokeWidth="1.1"
                    />
                  </pattern>
                  <pattern
                    id="stage3CoreHatch"
                    width="4"
                    height="4"
                    patternTransform="rotate(-45 0 0)"
                    patternUnits="userSpaceOnUse"
                  >
                    <line
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="4"
                      stroke={isDark ? '#64748b' : '#a8a29e'}
                      strokeWidth="0.7"
                    />
                  </pattern>
                </defs>

                {/* Zemin Altı Toprak Bölgesi */}
                <rect
                  x="6"
                  y={sectionGeometry.groundY}
                  width="288"
                  height={214 - sectionGeometry.groundY}
                  fill={isDark ? 'rgba(15,23,42,0.58)' : 'rgba(231,229,224,0.58)'}
                />

                {/* ±0.00 Kot Çizgisi */}
                <line
                  x1="6"
                  y1={sectionGeometry.groundY}
                  x2="294"
                  y2={sectionGeometry.groundY}
                  stroke={isDark ? '#94a3b8' : '#57534e'}
                  strokeWidth="1.3"
                />
                <text
                  x="10"
                  y={sectionGeometry.groundY - 3.5}
                  fill={isDark ? '#94a3b8' : '#78716c'}
                  fontSize="7"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  ±0.00
                </text>

                {/* Bodrum Katları */}
                {Array.from({ length: sectionGeometry.drawnBasements }).map((_, bIdx) => {
                  const y = sectionGeometry.groundY + bIdx * sectionGeometry.basementPx;
                  const isLinkedBasement = hasBasementAnnex && bIdx === 0;
                  return (
                    <g key={`b-${bIdx}`}>
                      <rect
                        x={sectionGeometry.baseX}
                        y={y}
                        width={sectionGeometry.baseW}
                        height={sectionGeometry.basementPx}
                        fill="url(#stage3BasementHatch)"
                        stroke={isLinkedBasement ? '#d97706' : isDark ? '#64748b' : '#78716c'}
                        strokeWidth={isLinkedBasement ? 1.4 : 1.05}
                      />
                      {isLinkedBasement && (
                        <rect
                          x={sectionGeometry.baseX + 1}
                          y={y + 1}
                          width={sectionGeometry.baseW - 2}
                          height={sectionGeometry.basementPx - 2}
                          fill={isDark ? 'rgba(245,158,11,0.12)' : 'rgba(245,158,11,0.14)'}
                        />
                      )}
                      {bIdx === 0 && (
                        <text
                          x={sectionGeometry.baseX + sectionGeometry.baseW / 2}
                          y={y + sectionGeometry.basementPx * 0.68}
                          textAnchor="middle"
                          fill={isLinkedBasement ? (isDark ? '#fbbf24' : '#92400e') : isDark ? '#cbd5e1' : '#44403c'}
                          fontSize="6.8"
                          fontWeight="700"
                          fontFamily="var(--font-sans)"
                        >
                          {sectionGeometry.basementPurposeLabel}
                        </text>
                      )}
                      <text
                        x={sectionGeometry.baseX - 6}
                        y={y + sectionGeometry.basementPx * 0.72}
                        textAnchor="end"
                        fill={isLinkedBasement ? '#d97706' : isDark ? '#64748b' : '#78716c'}
                        fontSize="7"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                      >
                        -{bIdx + 1}B
                      </text>
                    </g>
                  );
                })}

                {sectionGeometry.hiddenBasements > 0 && (
                  <text
                    x={sectionGeometry.baseX + sectionGeometry.baseW / 2}
                    y={214}
                    textAnchor="middle"
                    fill={isDark ? '#94a3b8' : '#78716c'}
                    fontSize="6.8"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    +{sectionGeometry.hiddenBasements} bodrum daha
                  </text>
                )}

                {/* Zemin Kat (Dükkân Bölümleri veya Zemin Konut Bölümleri) */}
                {(() => {
                  const groundUnits = sectionGeometry.getFloorUnitCount(0);
                  const groundBays = sectionGeometry.buildUnitBays(
                    sectionGeometry.baseX,
                    sectionGeometry.baseW,
                    groundUnits,
                    !hasShop,
                    hasShop ? 'Dük' : 'Z'
                  );
                  return (
                    <g>
                      <rect
                        x={sectionGeometry.baseX}
                        y={sectionGeometry.topOfGroundY}
                        width={sectionGeometry.baseW}
                        height={sectionGeometry.groundPx}
                        fill={
                          hasShop
                            ? isDark
                              ? 'rgba(245, 158, 11, 0.16)'
                              : 'rgba(254, 243, 199, 0.75)'
                            : isDark
                            ? '#1e293b'
                            : '#ffffff'
                        }
                        stroke={hasShop ? '#d97706' : isDark ? '#cbd5e1' : '#18181b'}
                        strokeWidth="1.4"
                      />

                      {groundBays.map((bay) => {
                        const isAlt = bay.idx % 2 === 1;
                        return (
                          <g key={`g-bay-${bay.idx}`}>
                            <rect
                              x={bay.x + 1}
                              y={sectionGeometry.topOfGroundY + 1}
                              width={Math.max(4, bay.w - 2)}
                              height={Math.max(4, sectionGeometry.groundPx - 2)}
                              fill={
                                hasShop
                                  ? isAlt
                                    ? isDark
                                      ? 'rgba(245,158,11,0.30)'
                                      : 'rgba(251,191,36,0.28)'
                                    : isDark
                                    ? 'rgba(245,158,11,0.14)'
                                    : 'rgba(254,243,199,0.52)'
                                  : isAlt
                                  ? isDark
                                    ? '#283548'
                                    : '#edeae1'
                                  : isDark
                                  ? '#1e293b'
                                  : '#ffffff'
                              }
                            />
                            {/* Bölüm Ayırıcı Kalın Duvar */}
                            {bay.idx > 0 && (
                              <rect
                                x={bay.x - 1.1}
                                y={sectionGeometry.topOfGroundY}
                                width="2.2"
                                height={sectionGeometry.groundPx}
                                fill={hasShop ? (isDark ? '#fbbf24' : '#b45309') : isDark ? '#e2e8f0' : '#18181b'}
                              />
                            )}
                            {/* Vitrin / Pencere Üst Çizgisi */}
                            <line
                              x1={bay.x + 3.5}
                              y1={sectionGeometry.topOfGroundY + 3.5}
                              x2={bay.x + bay.w - 3.5}
                              y2={sectionGeometry.topOfGroundY + 3.5}
                              stroke={
                                hasShop
                                  ? isDark
                                    ? '#fbbf24'
                                    : '#d97706'
                                  : isDark
                                  ? '#475569'
                                  : '#c7c2b8'
                              }
                              strokeWidth="1.3"
                            />
                            {bay.w >= 16 && (
                              <text
                                x={bay.x + bay.w / 2}
                                y={sectionGeometry.topOfGroundY + sectionGeometry.groundPx * 0.68}
                                textAnchor="middle"
                                fill={
                                  hasShop
                                    ? isDark
                                      ? '#fde68a'
                                      : '#92400e'
                                    : isDark
                                    ? '#e2e8f0'
                                    : '#18181b'
                                }
                                fontSize={groundUnits > 4 ? '6.2' : '7'}
                                fontWeight="800"
                                fontFamily="var(--font-mono)"
                              >
                                {hasShop && groundUnits === 1
                                  ? 'DÜKKÂN'
                                  : hasShop && groundUnits <= 3
                                  ? `Dük ${bay.idx + 1}`
                                  : bay.label}
                              </text>
                            )}
                          </g>
                        );
                      })}

                      {/* Bodrum-Dükkân Bağlantı Merdiven / Geçiş İşareti */}
                      {hasShop && hasBasementAnnex && sectionGeometry.drawnBasements > 0 && (
                        <g>
                          <line
                            x1={sectionGeometry.baseX + sectionGeometry.baseW / 2}
                            y1={sectionGeometry.groundY - 4}
                            x2={sectionGeometry.baseX + sectionGeometry.baseW / 2}
                            y2={sectionGeometry.groundY + 5}
                            stroke="#d97706"
                            strokeWidth="2"
                            strokeDasharray="2 1.2"
                          />
                          <circle
                            cx={sectionGeometry.baseX + sectionGeometry.baseW / 2}
                            cy={sectionGeometry.groundY}
                            r="2.4"
                            fill="#d97706"
                          />
                        </g>
                      )}

                      <text
                        x={sectionGeometry.baseX - 6}
                        y={sectionGeometry.topOfGroundY + sectionGeometry.groundPx * 0.68}
                        textAnchor="end"
                        fill={hasShop ? (isDark ? '#fbbf24' : '#b45309') : isDark ? '#94a3b8' : '#57534e'}
                        fontSize="7"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                      >
                        {hasShop ? 'DÜK' : 'Z'}
                      </text>
                    </g>
                  );
                })()}

                {/* Konsol Çıkma İz Düşümü & Ölçüsü (varsa) */}
                {sectionGeometry.cantileverPx > 0 && sectionGeometry.drawnUpper > 0 && (
                  <g>
                    <line
                      x1={sectionGeometry.upperX}
                      y1={sectionGeometry.topOfGroundY}
                      x2={sectionGeometry.upperX}
                      y2={sectionGeometry.groundY}
                      stroke={isDark ? '#64748b' : '#a8a29e'}
                      strokeWidth="0.85"
                      strokeDasharray="2 2"
                    />
                    <line
                      x1={sectionGeometry.upperX + sectionGeometry.upperW}
                      y1={sectionGeometry.topOfGroundY}
                      x2={sectionGeometry.upperX + sectionGeometry.upperW}
                      y2={sectionGeometry.groundY}
                      stroke={isDark ? '#64748b' : '#a8a29e'}
                      strokeWidth="0.85"
                      strokeDasharray="2 2"
                    />
                    <text
                      x={sectionGeometry.upperX + sectionGeometry.cantileverPx / 2}
                      y={sectionGeometry.topOfGroundY + 9}
                      textAnchor="middle"
                      fill={isDark ? '#94a3b8' : '#78716c'}
                      fontSize="5.8"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      +{(params.cantileverDepth || 1.2).toFixed(1)}m
                    </text>
                  </g>
                )}

                {/* Üst Konut Katları (Her Katta Gerçek Bağımsız Bölüm Bölünmesi) */}
                {Array.from({ length: sectionGeometry.drawnUpper }).map((_, fIdx) => {
                  const floorNum = fIdx + 1;
                  const y = sectionGeometry.topOfGroundY - (fIdx + 1) * sectionGeometry.upperFloorPx;
                  const unitsOnFloor = sectionGeometry.getFloorUnitCount(floorNum);
                  const bays = sectionGeometry.buildUnitBays(
                    sectionGeometry.upperX,
                    sectionGeometry.upperW,
                    unitsOnFloor,
                    true,
                    'D'
                  );
                  const isTopDrawn = floorNum === sectionGeometry.drawnUpper;
                  const displayFloorLabel =
                    isTopDrawn && sectionGeometry.hiddenUpper > 0 ? `${upperFloors}K` : `${floorNum}K`;

                  return (
                    <g key={`f-${floorNum}`}>
                      {/* Dış Balkon Korkulukları (varsa) */}
                      {sectionGeometry.hasBalcony && (
                        <>
                          <rect
                            x={sectionGeometry.upperX - 5}
                            y={y + sectionGeometry.upperFloorPx * 0.42}
                            width="5"
                            height={sectionGeometry.upperFloorPx * 0.58}
                            fill={isDark ? 'rgba(148,163,184,0.16)' : 'rgba(168,162,158,0.22)'}
                            stroke={isDark ? '#64748b' : '#78716c'}
                            strokeWidth="0.8"
                          />
                          <rect
                            x={sectionGeometry.upperX + sectionGeometry.upperW}
                            y={y + sectionGeometry.upperFloorPx * 0.42}
                            width="5"
                            height={sectionGeometry.upperFloorPx * 0.58}
                            fill={isDark ? 'rgba(148,163,184,0.16)' : 'rgba(168,162,158,0.22)'}
                            stroke={isDark ? '#64748b' : '#78716c'}
                            strokeWidth="0.8"
                          />
                        </>
                      )}

                      {/* Kat Dış Çerçevesi (Döşeme + Dış Duvarlar) */}
                      <rect
                        x={sectionGeometry.upperX}
                        y={y}
                        width={sectionGeometry.upperW}
                        height={sectionGeometry.upperFloorPx}
                        fill={isDark ? '#1e293b' : '#ffffff'}
                        stroke={isDark ? '#e2e8f0' : '#18181b'}
                        strokeWidth="1.5"
                      />

                      {/* Bağımsız Bölüm Hücreleri (D1, D2, D3, D4...) */}
                      {bays.map((bay) => {
                        const isAlt = bay.idx % 2 === 1;
                        const isLeftEdge = Math.abs(bay.x - sectionGeometry.upperX) < 0.5;
                        const isCoreRightEdge =
                          Math.abs(bay.x - (sectionGeometry.coreX + sectionGeometry.coreW)) < 0.5;
                        const needsPartyWall = !isLeftEdge && !isCoreRightEdge;
                        return (
                          <g key={`f-${floorNum}-bay-${bay.idx}`}>
                            <rect
                              x={bay.x + 1}
                              y={y + 1}
                              width={Math.max(3, bay.w - 2)}
                              height={Math.max(3, sectionGeometry.upperFloorPx - 2)}
                              fill={
                                isAlt
                                  ? isDark
                                    ? '#283548'
                                    : '#edeae1'
                                  : isDark
                                  ? '#1e293b'
                                  : '#ffffff'
                              }
                            />
                            {/* Komşu Bağımsız Bölümleri Ayıran Kalın Duvar */}
                            {needsPartyWall && (
                              <rect
                                x={bay.x - 1.1}
                                y={y}
                                width="2.2"
                                height={sectionGeometry.upperFloorPx}
                                fill={isDark ? '#e2e8f0' : '#18181b'}
                              />
                            )}
                            {/* Üst Pencere Çizgisi */}
                            <line
                              x1={bay.x + 3}
                              y1={y + 3}
                              x2={bay.x + bay.w - 3}
                              y2={y + 3}
                              stroke={isDark ? '#64748b' : '#c7c2b8'}
                              strokeWidth="1.2"
                            />
                            {bay.w >= 12 && sectionGeometry.upperFloorPx >= 11.5 && (
                              <text
                                x={bay.x + bay.w / 2}
                                y={y + sectionGeometry.upperFloorPx * 0.72}
                                textAnchor="middle"
                                fill={isDark ? '#f1f5f9' : '#18181b'}
                                fontSize={unitsOnFloor > 4 ? '5.8' : '6.6'}
                                fontWeight="800"
                                fontFamily="var(--font-mono)"
                              >
                                {unitsOnFloor === 1 && isTopDrawn
                                  ? `D1 · ~${sectionGeometry.avgFlatSqm}m²`
                                  : bay.label}
                              </text>
                            )}
                          </g>
                        );
                      })}

                      {/* Katta 6'dan Fazla Bölüm Varsa Özet Rozet */}
                      {unitsOnFloor > 6 && isTopDrawn && (
                        <g>
                          <rect
                            x={sectionGeometry.upperX + sectionGeometry.upperW / 2 - 22}
                            y={y + 2}
                            width="44"
                            height="10"
                            rx="2.5"
                            fill="#d97706"
                          />
                          <text
                            x={sectionGeometry.upperX + sectionGeometry.upperW / 2}
                            y={y + 9}
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize="6.5"
                            fontWeight="800"
                            fontFamily="var(--font-mono)"
                          >
                            {unitsOnFloor} BB/KAT
                          </text>
                        </g>
                      )}

                      {/* Sol Kat Kot Etiketi */}
                      <text
                        x={sectionGeometry.upperX - (sectionGeometry.hasBalcony ? 9 : 6)}
                        y={y + sectionGeometry.upperFloorPx * 0.72}
                        textAnchor="end"
                        fill={isDark ? '#94a3b8' : '#78716c'}
                        fontSize="6.8"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                      >
                        {displayFloorLabel}
                      </text>
                    </g>
                  );
                })}

                {/* Düşey Çekirdek: Merdiven & Asansör Şaftı (Bodrumdan Çatıya) */}
                {(sectionGeometry.drawnUpper > 0 || !hasShop) && (
                  <g>
                    <rect
                      x={sectionGeometry.coreX}
                      y={sectionGeometry.topOfUpperY}
                      width={sectionGeometry.coreW}
                      height={
                        (hasShop ? sectionGeometry.topOfGroundY : sectionGeometry.groundY) -
                        sectionGeometry.topOfUpperY +
                        (hasShop ? 0 : sectionGeometry.drawnBasements * sectionGeometry.basementPx)
                      }
                      fill={isDark ? '#0f172a' : '#e7e5e0'}
                      stroke={isDark ? '#94a3b8' : '#27272a'}
                      strokeWidth="1.15"
                    />
                    {/* Merdiven Tarama Şeridi */}
                    <rect
                      x={sectionGeometry.coreX + 1}
                      y={sectionGeometry.topOfUpperY + 1}
                      width={sectionGeometry.hasElevator ? sectionGeometry.coreW * 0.45 : sectionGeometry.coreW - 2}
                      height={Math.max(
                        4,
                        (hasShop ? sectionGeometry.topOfGroundY : sectionGeometry.groundY) -
                          sectionGeometry.topOfUpperY -
                          2
                      )}
                      fill="url(#stage3CoreHatch)"
                    />
                    {/* Asansör Şaftı (varsa) */}
                    {sectionGeometry.hasElevator && (
                      <>
                        <line
                          x1={sectionGeometry.coreX + sectionGeometry.coreW * 0.5}
                          y1={sectionGeometry.topOfUpperY}
                          x2={sectionGeometry.coreX + sectionGeometry.coreW * 0.5}
                          y2={hasShop ? sectionGeometry.topOfGroundY : sectionGeometry.groundY}
                          stroke={isDark ? '#64748b' : '#78716c'}
                          strokeWidth="0.8"
                        />
                        <rect
                          x={sectionGeometry.coreX + sectionGeometry.coreW * 0.5 + 1.5}
                          y={sectionGeometry.topOfUpperY + 2}
                          width={sectionGeometry.coreW * 0.5 - 3}
                          height={Math.max(
                            4,
                            (hasShop ? sectionGeometry.topOfGroundY : sectionGeometry.groundY) -
                              sectionGeometry.topOfUpperY -
                              4
                          )}
                          fill={isDark ? 'rgba(251,191,36,0.22)' : 'rgba(245,158,11,0.22)'}
                          stroke="#d97706"
                          strokeWidth="0.6"
                        />
                      </>
                    )}
                  </g>
                )}

                {sectionGeometry.hiddenUpper > 0 && (
                  <g>
                    <rect
                      x={sectionGeometry.upperX + sectionGeometry.upperW / 2 - 24}
                      y={sectionGeometry.topOfUpperY + (sectionGeometry.drawnUpper * sectionGeometry.upperFloorPx) / 2 - 6.5}
                      width="48"
                      height="13"
                      rx="3"
                      fill={isDark ? '#0f172a' : '#18181b'}
                      stroke={isDark ? '#fbbf24' : '#ffffff'}
                      strokeWidth="0.8"
                    />
                    <text
                      x={sectionGeometry.upperX + sectionGeometry.upperW / 2}
                      y={sectionGeometry.topOfUpperY + (sectionGeometry.drawnUpper * sectionGeometry.upperFloorPx) / 2 + 2.5}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="6.8"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      +{sectionGeometry.hiddenUpper} KAT
                    </text>
                  </g>
                )}

                {/* Çatı Silueti */}
                {sectionGeometry.roofType === 'flat' ? (
                  <g>
                    <rect
                      x={sectionGeometry.upperX - 2}
                      y={sectionGeometry.topOfRoofY}
                      width={sectionGeometry.upperW + 4}
                      height={sectionGeometry.roofPx}
                      fill={isDark ? '#334155' : '#27272a'}
                    />
                    {sectionGeometry.hasElevator && (
                      <rect
                        x={sectionGeometry.coreX}
                        y={sectionGeometry.topOfRoofY - 5}
                        width={sectionGeometry.coreW}
                        height="5"
                        fill={isDark ? '#475569' : '#3f3f46'}
                      />
                    )}
                  </g>
                ) : sectionGeometry.roofType === 'mansard' || sectionGeometry.roofType === 'duplex' ? (
                  <g>
                    <polygon
                      points={`${sectionGeometry.upperX - 3},${sectionGeometry.topOfUpperY} ${sectionGeometry.upperX + 14},${sectionGeometry.topOfRoofY} ${sectionGeometry.upperX + sectionGeometry.upperW - 14},${sectionGeometry.topOfRoofY} ${sectionGeometry.upperX + sectionGeometry.upperW + 3},${sectionGeometry.topOfUpperY}`}
                      fill={isDark ? '#334155' : '#27272a'}
                      stroke={isDark ? '#cbd5e1' : '#18181b'}
                      strokeWidth="1.2"
                    />
                    {/* Çatı Katı Bölümleri / Dormer Pencereleri */}
                    {Array.from({
                      length: Math.min(4, Math.max(2, sectionGeometry.mansardUnits || sectionGeometry.flatsPerFloorCount)),
                    }).map((_, mIdx, arr) => {
                      const spanW = sectionGeometry.upperW - 36;
                      const slotW = spanW / arr.length;
                      const boxW = Math.min(18, Math.max(9, slotW - 6));
                      const x = sectionGeometry.upperX + 18 + mIdx * slotW + (slotW - boxW) / 2;
                      return (
                        <rect
                          key={`roof-win-${mIdx}`}
                          x={x}
                          y={sectionGeometry.topOfRoofY + 6}
                          width={boxW}
                          height="9"
                          rx="1.2"
                          fill={isDark ? '#fbbf24' : '#f59e0b'}
                          fillOpacity="0.88"
                        />
                      );
                    })}
                    {/* Dubleks ise alt katla bağlantıyı gösteren kesikli geçiş çizgileri */}
                    {sectionGeometry.roofType === 'duplex' && (
                      <line
                        x1={sectionGeometry.upperX + 18}
                        y1={sectionGeometry.topOfUpperY}
                        x2={sectionGeometry.upperX + sectionGeometry.upperW - 18}
                        y2={sectionGeometry.topOfUpperY}
                        stroke="#fbbf24"
                        strokeWidth="1.4"
                        strokeDasharray="3 2"
                      />
                    )}
                  </g>
                ) : (
                  <polygon
                    points={`${sectionGeometry.upperX - 5},${sectionGeometry.topOfUpperY} ${sectionGeometry.upperX + sectionGeometry.upperW / 2},${sectionGeometry.topOfRoofY} ${sectionGeometry.upperX + sectionGeometry.upperW + 5},${sectionGeometry.topOfUpperY}`}
                    fill={isDark ? '#334155' : '#27272a'}
                    stroke={isDark ? '#cbd5e1' : '#18181b'}
                    strokeWidth="1.2"
                  />
                )}

                {/* Sağ Yükseklik Ölçü Çizgisi */}
                <g>
                  <line
                    x1={sectionGeometry.upperX + sectionGeometry.upperW + (sectionGeometry.hasBalcony ? 14 : 11)}
                    y1={sectionGeometry.topOfRoofY}
                    x2={sectionGeometry.upperX + sectionGeometry.upperW + (sectionGeometry.hasBalcony ? 14 : 11)}
                    y2={sectionGeometry.groundY}
                    stroke={isDark ? '#64748b' : '#78716c'}
                    strokeWidth="0.9"
                  />
                  <line
                    x1={sectionGeometry.upperX + sectionGeometry.upperW + (sectionGeometry.hasBalcony ? 10 : 7)}
                    y1={sectionGeometry.topOfRoofY}
                    x2={sectionGeometry.upperX + sectionGeometry.upperW + (sectionGeometry.hasBalcony ? 18 : 15)}
                    y2={sectionGeometry.topOfRoofY}
                    stroke={isDark ? '#64748b' : '#78716c'}
                    strokeWidth="0.9"
                  />
                  <line
                    x1={sectionGeometry.upperX + sectionGeometry.upperW + (sectionGeometry.hasBalcony ? 10 : 7)}
                    y1={sectionGeometry.groundY}
                    x2={sectionGeometry.upperX + sectionGeometry.upperW + (sectionGeometry.hasBalcony ? 18 : 15)}
                    y2={sectionGeometry.groundY}
                    stroke={isDark ? '#64748b' : '#78716c'}
                    strokeWidth="0.9"
                  />
                  <text
                    x={sectionGeometry.upperX + sectionGeometry.upperW + (sectionGeometry.hasBalcony ? 20 : 17)}
                    y={(sectionGeometry.topOfRoofY + sectionGeometry.groundY) / 2 + 3}
                    fill={isDark ? '#e2e8f0' : '#18181b'}
                    fontSize="7.6"
                    fontWeight="700"
                    fontFamily="var(--font-mono)"
                  >
                    {sectionGeometry.totalAboveGroundM.toFixed(1)}m
                  </text>
                </g>
              </svg>
            </div>

            {/* Kompakt Kesit Lejantı */}
            <div className={`px-3 py-1.5 border-t flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] ${dividerClass} ${isDark ? 'bg-slate-900/40 text-slate-400' : 'bg-stone-50/70 text-stone-600'}`}>
              <span className="inline-flex items-center gap-1">
                <span className={`w-2 h-2 rounded-[2px] border ${isDark ? 'bg-slate-800 border-slate-500' : 'bg-white border-zinc-700'}`} />
                <span>D1..D{sectionGeometry.flatsPerFloorCount} Konut</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className={`w-2 h-2 rounded-[2px] border ${sectionGeometry.hasElevator ? 'bg-amber-400/50 border-amber-600' : 'bg-stone-300 border-stone-500'}`} />
                <span>{sectionGeometry.hasElevator ? 'Merdiven + Asansör' : 'Merdiven'}</span>
              </span>
              {hasShop && (
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-[2px] bg-amber-400/35 border border-amber-600" />
                  <span>{sectionGeometry.shopUnitsCount} Dükkân</span>
                </span>
              )}
              {sectionGeometry.hasBalcony && (
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-[2px] bg-stone-400/40 border border-stone-500" />
                  <span>Balkon</span>
                </span>
              )}
            </div>

            <div className={`grid grid-cols-3 divide-x border-t text-center py-2 text-xs tabular-nums ${dividerClass} ${isDark ? 'divide-slate-800 bg-slate-900/70' : 'divide-stone-200/80 bg-white/80'}`}>
              <div className="px-2">
                <span className={`block text-[10px] font-medium ${textMuted}`}>Toplam Bölüm</span>
                <strong className={`font-mono font-bold ${textTitle}`}>{totalUnitsDisplay} BB</strong>
              </div>
              <div className="px-2">
                <span className={`block text-[10px] font-medium ${textMuted}`}>Ort. Daire</span>
                <strong className={`font-mono font-bold ${textTitle}`}>
                  ~{sectionGeometry.avgFlatSqm.toLocaleString('tr-TR')} m²
                </strong>
              </div>
              <div className="px-2">
                <span className={`block text-[10px] font-medium ${textMuted}`}>İnşaat</span>
                <strong className={`font-mono font-bold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                  {Math.round(results.totalArea || 0).toLocaleString('tr-TR')} m²
                </strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Yapı Seçenekleri: Bodrum, Dükkân, Çatı, Çıkma (2×2 Temiz Grid) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. Bodrum Kat */}
        <div
          id="stage3BasementCard"
          tabIndex={-1}
          className={`${bgCard} rounded-2xl border p-4 sm:p-5 space-y-3.5 outline-none focus-visible:ring-2 focus-visible:ring-zinc-900`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <ToggleSwitch
                isDark={isDark}
                checked={hasBasement}
                disabled={shopRequiresBasement && hasBasement}
                onChange={(checked) => onChangeParams({ basementCount: checked ? 1 : 0 })}
                ariaLabel="Bodrum kat"
              />
              <span className={`text-sm font-bold ${textTitle}`}>Bodrum Kat</span>
            </div>
            {hasBasement && (
              <div className="flex items-center gap-1.5">
                <div
                  className={`flex items-center h-8 rounded-lg border overflow-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-white border-stone-300'
                  }`}
                >
                  <button
                    type="button"
                    aria-label="Bodrum kat sayısını azalt"
                    disabled={(params.basementCount || 1) <= 1}
                    onClick={() =>
                      onChangeParams({ basementCount: Math.max(1, (params.basementCount || 1) - 1) })
                    }
                    className={`w-6 h-full flex items-center justify-center transition-colors disabled:opacity-35 cursor-pointer ${
                      isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-zinc-600 hover:bg-stone-100'
                    }`}
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    id="stage3BasementCountInput"
                    aria-label="Bodrum kat sayısı"
                    type="number"
                    min={1}
                    max={5}
                    value={params.basementCount || 1}
                    onChange={(e) => {
                      const clamped = parseClampedInteger(e.target.value, 1, 5);
                      onChangeParams({ basementCount: clamped ?? 1 });
                    }}
                    className={`w-9 h-full text-xs font-bold font-mono tabular-nums text-center bg-transparent focus:outline-none ${textTitle}`}
                  />
                  <button
                    type="button"
                    aria-label="Bodrum kat sayısını artır"
                    disabled={(params.basementCount || 1) >= 5}
                    onClick={() =>
                      onChangeParams({ basementCount: Math.min(5, (params.basementCount || 1) + 1) })
                    }
                    className={`w-6 h-full flex items-center justify-center transition-colors disabled:opacity-35 cursor-pointer ${
                      isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-zinc-600 hover:bg-stone-100'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <span className={`text-xs font-medium ${textMuted}`}>Kat</span>
              </div>
            )}
          </div>

          {shopRequiresBasement && (
            <p className={`text-[11px] ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
              Dükkân bodrum kullandığı için bodrum katı kapatılamaz.
            </p>
          )}

          {hasBasement ? (
            <div className="space-y-3">
              {!params.basementConfig || params.basementConfig.length === 0 ? (
                <div className="flex items-end gap-2">
                  <div className="flex-1 space-y-1">
                    <label htmlFor="stage3BasementPurposeSelect" className={`block text-[11px] font-semibold ${textMuted}`}>
                      Kullanım Amacı
                    </label>
                    <select
                      id="stage3BasementPurposeSelect"
                      value={params.basementPurpose || 'shelter_depot'}
                      onChange={(e) => onChangeParams({ basementPurpose: e.target.value })}
                      className={`w-full min-h-9 text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                    >
                      <option value="shelter_depot">Sığınak &amp; Depo</option>
                      <option value="parking">Otopark</option>
                      <option value="commercial_shop">Ticari İşyeri</option>
                      <option value="residential">Konut (Daire)</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeParams({
                        basementConfig: [{ id: Date.now().toString(), type: 'commercial_shop', count: 1 }],
                      })
                    }
                    className={`min-h-9 px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 ${focusRingClass} ${
                      isDark
                        ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                        : 'border-stone-200 bg-stone-50 text-zinc-700 hover:bg-stone-100'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Özel Ünite</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={`text-[11px] font-semibold ${textMuted}`}>Bodrum Üniteleri</span>
                    <button
                      type="button"
                      onClick={() => {
                        const newUnits = [...(params.basementConfig || [])];
                        newUnits.push({ id: Date.now().toString(), type: 'commercial_shop', count: 1 });
                        onChangeParams({ basementConfig: newUnits });
                      }}
                      className={`min-h-7 px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${focusRingClass} ${
                        isDark
                          ? 'bg-zinc-100 hover:bg-white text-zinc-950'
                          : 'bg-zinc-900 hover:bg-zinc-800 text-white'
                      }`}
                    >
                      <Plus className="w-3 h-3" />
                      <span>Ekle</span>
                    </button>
                  </div>

                  <div className="space-y-2 max-h-44 overflow-y-auto pr-0.5">
                    {params.basementConfig.map((unit, idx) => (
                      <div key={unit.id} className={`rounded-lg border p-2 flex items-center gap-2 ${subSurface}`}>
                        <select
                          aria-label={`${idx + 1}. bodrum ünitesi türü`}
                          value={unit.type}
                          onChange={(e) => {
                            const newUnits = [...(params.basementConfig || [])];
                            newUnits[idx] = { ...unit, type: e.target.value as any };
                            onChangeParams({ basementConfig: newUnits });
                          }}
                          className={`flex-1 min-w-0 min-h-8 text-xs font-semibold px-2 rounded-md border ${inputBg}`}
                        >
                          <option value="commercial_shop">İşyeri (B.B.)</option>
                          <option value="shop_storage">Dükkân Deposu (Eklenti)</option>
                          <option value="residential">Konut (B.B.)</option>
                          <option value="shelter">Sığınak</option>
                          <option value="parking">Otopark</option>
                          <option value="storage">Depo / Ortak Alan</option>
                        </select>
                        <input
                          aria-label={`${idx + 1}. bodrum ünitesi adedi`}
                          type="number"
                          min={1}
                          max={50}
                          value={unit.count}
                          onChange={(e) => {
                            const newUnits = [...(params.basementConfig || [])];
                            const clamped = parseClampedInteger(e.target.value, 1, 50);
                            newUnits[idx] = { ...unit, count: clamped ?? 1 };
                            onChangeParams({ basementConfig: newUnits });
                          }}
                          className={`w-12 min-h-8 text-xs font-bold font-mono tabular-nums text-center rounded-md border ${inputBg}`}
                        />
                        <button
                          type="button"
                          aria-label={`${idx + 1}. bodrum ünitesini kaldır`}
                          onClick={() => {
                            const newUnits = params.basementConfig?.filter((u) => u.id !== unit.id);
                            onChangeParams({ basementConfig: newUnits });
                          }}
                          className={`p-1.5 rounded-md cursor-pointer ${
                            isDark
                              ? 'text-rose-300 hover:bg-rose-500/15'
                              : 'text-rose-600 hover:bg-rose-50'
                          }`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className={`text-xs ${textMuted}`}>Bodrum kat planlanmadı.</p>
          )}
        </div>

        {/* 2. Zemin Dükkân (Tek Net Bodrum-Dükkân Bağıntı Kontrolü) */}
        <div className={`${bgCard} rounded-2xl border p-4 sm:p-5 space-y-3.5`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <ToggleSwitch
                isDark={isDark}
                checked={hasShop}
                onChange={(isChecked) => {
                  const baseArea = params.baseBuildArea || footprintCalc.area || 100;
                  const nextShopCount = isChecked ? params.shopCount || 1 : 0;
                  const defaultShopBase = parseFloat(
                    (baseArea / Math.max(1, nextShopCount)).toFixed(2)
                  );
                  const shouldDefaultLinkBasement =
                    isChecked && hasBasement && params.basementLinkedToShop !== false;
                  onChangeParams({
                    hasGroundFloorShop: isChecked,
                    shopCount: nextShopCount,
                    shopArea: isChecked
                      ? params.shopArea && params.shopArea > 0
                        ? params.shopArea
                        : defaultShopBase
                      : params.shopArea,
                    ...(shouldDefaultLinkBasement
                      ? {
                          basementLinkedToShop: true,
                          shopLocation: 'both' as ShopLocation,
                          shopBasementAnnexArea:
                            params.shopBasementAnnexArea && params.shopBasementAnnexArea > 0
                              ? params.shopBasementAnnexArea
                              : defaultShopBase,
                        }
                      : {}),
                  });
                }}
                ariaLabel="Zemin dükkân"
              />
              <span className={`text-sm font-bold ${textTitle}`}>Zemin Dükkân</span>
            </div>

            {hasShop && (
              <div className="flex items-center gap-1.5">
                <div
                  className={`flex items-center h-8 rounded-lg border overflow-hidden ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-white border-stone-300'
                  }`}
                >
                  <button
                    type="button"
                    aria-label="Dükkân adedini azalt"
                    disabled={(params.shopCount || 1) <= 1}
                    onClick={() =>
                      onChangeParams({ shopCount: Math.max(1, (params.shopCount || 1) - 1) })
                    }
                    className={`w-6 h-full flex items-center justify-center transition-colors disabled:opacity-35 cursor-pointer ${
                      isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-zinc-600 hover:bg-stone-100'
                    }`}
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    id="stage3ShopCountInput"
                    aria-label="Dükkân adedi"
                    type="number"
                    min={1}
                    max={10}
                    value={params.shopCount || 1}
                    onChange={(e) => {
                      const clamped = parseClampedInteger(e.target.value, 1, 10);
                      onChangeParams({ shopCount: clamped ?? 1 });
                    }}
                    className={`w-9 h-full text-xs font-bold font-mono tabular-nums text-center bg-transparent focus:outline-none ${textTitle}`}
                  />
                  <button
                    type="button"
                    aria-label="Dükkân adedini artır"
                    disabled={(params.shopCount || 1) >= 10}
                    onClick={() =>
                      onChangeParams({ shopCount: Math.min(10, (params.shopCount || 1) + 1) })
                    }
                    className={`w-6 h-full flex items-center justify-center transition-colors disabled:opacity-35 cursor-pointer ${
                      isDark ? 'text-slate-300 hover:bg-slate-800' : 'text-zinc-600 hover:bg-stone-100'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <span className={`text-xs font-medium ${textMuted}`}>Adet</span>
              </div>
            )}
          </div>

          {hasShop ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="stage3ShopLocationSelect" className={`block text-[11px] font-semibold ${textMuted}`}>
                    Bodrum Bağıntısı &amp; Konum
                  </label>
                  <select
                    id="stage3ShopLocationSelect"
                    value={
                      hasBasementAnnex
                        ? 'both'
                        : params.shopLocation === 'basement'
                        ? 'basement'
                        : 'ground'
                    }
                    onChange={(e) => {
                      const shopLocation = e.target.value as ShopLocation;
                      const perShopBase = parseFloat(
                        ((params.baseBuildArea || 100) / Math.max(1, params.shopCount || 1)).toFixed(2)
                      );
                      const currentShopArea = params.shopArea || perShopBase;
                      if (shopLocation === 'both') {
                        onChangeParams({
                          shopLocation: 'both',
                          basementLinkedToShop: true,
                          basementCount: Math.max(1, params.basementCount ?? 1),
                          shopArea: currentShopArea,
                          shopBasementAnnexArea:
                            params.shopBasementAnnexArea && params.shopBasementAnnexArea > 0
                              ? params.shopBasementAnnexArea
                              : perShopBase,
                        });
                      } else if (shopLocation === 'ground') {
                        onChangeParams({
                          shopLocation: 'ground',
                          basementLinkedToShop: false,
                          ...(hasBasement
                            ? {
                                basementPurpose:
                                  params.basementPurpose === 'residential'
                                    ? 'residential'
                                    : params.basementPurpose || 'commercial_shop',
                              }
                            : {}),
                        });
                      } else {
                        onChangeParams({
                          shopLocation: 'basement',
                          basementLinkedToShop: false,
                          basementCount: Math.max(1, params.basementCount ?? 1),
                        });
                      }
                    }}
                    className={`w-full min-h-9 text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                  >
                    <option value="both">Bodrum Dükkâna Bağlı (Tek Bölüm)</option>
                    <option value="ground">Zemin Kat (Bodrum Ayrı Bölüm)</option>
                    <option value="basement">Bodrum Kat</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="stage3ShopHeightInput" className={`block text-[11px] font-semibold ${textMuted}`}>
                    Yükseklik (m)
                  </label>
                  <input
                    id="stage3ShopHeightInput"
                    type="number"
                    step={0.1}
                    min={2.8}
                    max={5.5}
                    value={params.shopHeight || 3.8}
                    onChange={(e) => {
                      const parsed = parseFloat(e.target.value);
                      onChangeParams({
                        shopHeight: Number.isFinite(parsed)
                          ? Math.min(5.5, Math.max(2.8, parsed))
                          : 3.8,
                      });
                    }}
                    className={`w-full min-h-9 text-xs font-bold font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="stage3ShopAreaInput" className={`block text-[11px] font-semibold ${textMuted}`}>
                    {hasBasementAnnex ? 'Zemin Brüt (m²)' : 'Dükkân Brüt (m²)'}
                  </label>
                  <input
                    id="stage3ShopAreaInput"
                    type="number"
                    step={0.1}
                    min={10}
                    max={2000}
                    value={groundShopAreaVal}
                    onChange={(e) => {
                      const parsed = parseFloat(e.target.value);
                      onChangeParams({
                        shopArea: Number.isFinite(parsed)
                          ? Math.min(2000, Math.max(10, parsed))
                          : defaultGroundShopArea,
                      });
                    }}
                    className={`w-full min-h-9 text-xs font-bold font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                  />
                </div>

                {hasBasementAnnex && (
                  <div className="space-y-1">
                    <label
                      htmlFor="stage3ShopBasementAnnexAreaInput"
                      className={`block text-[11px] font-semibold ${textMuted}`}
                    >
                      Bodrum Eklenti (m²)
                    </label>
                    <input
                      id="stage3ShopBasementAnnexAreaInput"
                      type="number"
                      step={0.1}
                      min={5}
                      max={2000}
                      value={annexShopAreaVal}
                      onChange={(e) => {
                        const parsed = parseFloat(e.target.value);
                        onChangeParams({
                          shopBasementAnnexArea: Number.isFinite(parsed)
                            ? Math.min(2000, Math.max(5, parsed))
                            : defaultGroundShopArea,
                        });
                      }}
                      className={`w-full min-h-9 text-xs font-bold font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                    />
                  </div>
                )}
              </div>

              <div className={`text-[11px] font-mono tabular-nums ${textMuted}`}>
                {hasBasementAnnex
                  ? `Tek Bölüm: ${groundShopAreaVal} + ${annexShopAreaVal} = ${totalCombinedShopArea} m² Brüt · ~${Math.round(
                      calculateUnitAreaBreakdown({ area: totalCombinedShopArea, flatType: 'shop' }).netArea
                    )} m² Net`
                  : `Tahmini Net: ~${Math.round(
                      calculateUnitAreaBreakdown({ area: groundShopAreaVal, flatType: 'shop' }).netArea
                    )} m²`}
              </div>
            </div>
          ) : (
            <p className={`text-xs ${textMuted}`}>Zemin katta konut planlandı.</p>
          )}
        </div>

        {/* 3. Çatı */}
        <div className={`${bgCard} rounded-2xl border p-4 sm:p-5 space-y-3.5`}>
          <div className="flex items-center gap-2">
            <Home className={`w-4 h-4 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
            <span className={`text-sm font-bold ${textTitle}`}>Çatı ve Çatı Arası</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label htmlFor="stage3RoofTypeSelect" className={`block text-[11px] font-semibold ${textMuted}`}>
                Çatı Formu
              </label>
              <select
                id="stage3RoofTypeSelect"
                value={params.roofType || 'gable'}
                onChange={(e) => onChangeParams({ roofType: e.target.value as any })}
                className={`w-full min-h-9 text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${inputBg}`}
              >
                <option value="gable">Kırma Çatı</option>
                <option value="flat">Teras (Düz)</option>
                <option value="mansard">Mansart Çatı</option>
                <option value="duplex">Çatı Dubleksi</option>
              </select>
            </div>

            {(params.roofType === 'mansard' || params.roofType === 'duplex') && (
              <div className="space-y-1">
                <label htmlFor="stage3RoofAtticSelect" className={`block text-[11px] font-semibold ${textMuted}`}>
                  Çatı Arası Kullanımı
                </label>
                <select
                  id="stage3RoofAtticSelect"
                  value={
                    params.roofAtticType ||
                    (params.roofType === 'mansard' ? 'independent' : 'duplex_unified')
                  }
                  onChange={(e) => onChangeParams({ roofAtticType: e.target.value as any })}
                  className={`w-full min-h-9 text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                >
                  <option value="duplex_unified">Alt katla birleşik (dubleks)</option>
                  <option value="independent">Bağımsız ayrı daire</option>
                </select>
              </div>
            )}
          </div>

          {(params.roofType === 'mansard' || params.roofAtticType === 'independent') && (
            <p
              className={`rounded-lg border px-2.5 py-2 text-[11px] ${
                isDark
                  ? 'border-amber-800/60 bg-amber-950/30 text-amber-200'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              İstanbul: Bağımsız çatı dairesi yargı kararıyla iptal edilmiştir; alt katla birleşik dubleks önerilir.
            </p>
          )}
        </div>

        {/* 4. Konsol Çıkma */}
        <div
          id="stage3CantileverCard"
          tabIndex={-1}
          className={`${bgCard} rounded-2xl border p-4 sm:p-5 space-y-3.5 outline-none focus-visible:ring-2 focus-visible:ring-zinc-900`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <ToggleSwitch
                isDark={isDark}
                checked={!!params.hasCantilever}
                onChange={(checked) =>
                  onChangeParams({
                    hasCantilever: checked,
                    cantileverDepth: checked ? params.cantileverDepth || 1.2 : 0,
                  })
                }
                ariaLabel="Konsol çıkma"
              />
              <span className={`text-sm font-bold ${textTitle}`}>Konsol Çıkma</span>
            </div>

            {params.hasCantilever && params.cantileverDirection !== 'custom' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step={0.1}
                  min={0.2}
                  max={3.0}
                  aria-label="Genel çıkma derinliği (m)"
                  value={params.cantileverDepth || 1.2}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value);
                    onChangeParams({
                      cantileverDepth: Number.isFinite(parsed)
                        ? Math.min(3, Math.max(0.2, parsed))
                        : 1.2,
                    });
                  }}
                  className={`w-16 min-h-8 text-xs font-bold font-mono tabular-nums text-right px-2 rounded-lg border ${inputBg}`}
                />
                <span className={`text-xs font-medium ${textMuted}`}>m</span>
              </div>
            )}
          </div>

          {params.hasCantilever ? (
            <div className="space-y-2.5">
              <div className="space-y-1">
                <label className={`block text-[11px] font-semibold ${textMuted}`}>
                  Çıkma Yapılacak Cepheler
                </label>
                <select
                  value={
                    params.cantileverDirection === 'open_facades'
                      ? 'all'
                      : params.cantileverDirection || 'front_back'
                  }
                  onChange={(e) =>
                    onChangeParams({
                      cantileverDirection: e.target.value as ProjectParams['cantileverDirection'],
                      facadeCantilevers:
                        e.target.value === 'custom'
                          ? cantileverInfo.facades.map((facade) => facade.cantileverDepth)
                          : [],
                    })
                  }
                  className={`w-full min-h-9 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${inputBg}`}
                >
                  <option value="all">Uygun tüm cepheler</option>
                  <option value="front">Ön cephe</option>
                  <option value="front_back">Ön ve arka cephe</option>
                  <option value="custom">Cepheye göre ayrı ölçü</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {cantileverInfo.facades.map((facade) => (
                  <div key={facade.index} className={`rounded-lg border px-2.5 py-2 text-xs ${subSurface}`}>
                    <span className={`block font-semibold truncate ${textTitle}`}>{facade.name}</span>
                    {params.cantileverDirection === 'custom' && !facade.isBlind ? (
                      <input
                        aria-label={`${facade.name} çıkma derinliği (m)`}
                        type="number"
                        min="0"
                        max="3"
                        step="0.1"
                        value={facade.cantileverDepth}
                        onChange={(e) => {
                          const depth = Math.min(3, Math.max(0, Number(e.target.value)));
                          onChangeParams({
                            facadeCantilevers: cantileverInfo.facades.map((item) =>
                              item.index === facade.index ? depth : item.cantileverDepth
                            ),
                          });
                        }}
                        className={`mt-1 w-full min-h-8 rounded-md border px-2 py-1 font-mono tabular-nums ${inputBg}`}
                      />
                    ) : (
                      <span className={`mt-0.5 block text-[11px] tabular-nums ${textMuted}`}>
                        {facade.isBlind
                          ? 'Bitişik / Kör'
                          : `${facade.cantileverDepth.toLocaleString('tr-TR')} m`}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className={`text-xs ${textMuted}`}>Üst katlarda çıkma tanımlanmadı.</p>
          )}
        </div>
      </div>

      {/* Salt Okunur Kompakt Kat Şeridi */}
      {groupedFlats.length > 0 && (
        <div className={`${bgCard} rounded-2xl border px-4 py-3 flex flex-wrap items-center gap-2`}>
          <span className={`text-xs font-semibold inline-flex items-center gap-1.5 mr-1 ${textMuted}`}>
            <Layers className="w-3.5 h-3.5" />
            Kat Dağılımı:
          </span>
          {groupedFlats.map(([floor, floorFlats]) => {
            const floorNumber = Number(floor);
            const floorLabel =
              floorNumber === 0
                ? 'Zemin'
                : floorNumber < 0
                ? `${Math.abs(floorNumber)}. Bodrum`
                : `${floorNumber}. Kat`;
            const floorArea = floorFlats.reduce((sum, flat) => sum + (flat.area || 0), 0);
            return (
              <span
                key={floor}
                className={`text-xs font-mono tabular-nums px-2.5 py-1 rounded-lg border ${subSurface} ${textBody}`}
              >
                <strong className={textTitle}>{floorLabel}</strong>: {floorFlats.length} BB ·{' '}
                {floorArea.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} m²
              </span>
            );
          })}
        </div>
      )}

      {/* Standart Alt Geçiş Çubuğu */}
      <div className={`${bgCard} rounded-2xl px-4 py-3 border flex items-center justify-between gap-3`}>
        <button
          type="button"
          onClick={() => onGoToStage(2)}
          className={`min-h-10 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer ${focusRingClass} ${
            isDark
              ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              : 'border-stone-200 bg-white text-zinc-700 hover:bg-stone-50'
          }`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>2. Arsa ve İmar</span>
        </button>

        <button
          type="button"
          onClick={() => onGoToStage(4)}
          className={`min-h-10 px-4 py-2 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer shrink-0 ${focusRingClass} ${
            isDark
              ? 'bg-zinc-100 hover:bg-white text-zinc-950'
              : 'bg-zinc-900 hover:bg-zinc-800 text-white'
          }`}
        >
          <span>4. Malik &amp; Paylaşım</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
