import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building,
  CheckCircle2,
  ChevronDown,
  Compass,
  Edit2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppTheme,
  BuildingModelParams,
  CalculationResult,
  ExistingBuilding,
  PolygonPoint,
  ProjectParams,
  ShopLocation,
} from '../../types';
import { resolveStage2ZoningPreview } from '../../utils/workbenchHelpers';
import { InteractiveFootprintCanvas } from '../InteractiveFootprintCanvas';
import { WorkbenchEvaluation } from './WorkbenchLiveSummary';

interface PolyBoundsSummary {
  width: number;
  depth: number;
}

interface Stage2LandAndZoningProps {
  params: ProjectParams;
  results: Pick<CalculationResult, 'baseArea' | 'totalArea' | 'flatCount'>;
  onChangeParams: (updates: Partial<ProjectParams>) => void;
  theme?: AppTheme;
  evaluation?: WorkbenchEvaluation;
  activePoints: PolygonPoint[];
  currentPolyBounds: PolyBoundsSummary;
  currentPolyPerimeter: number;
  activeBuildingModelParams: BuildingModelParams;
  onBaseAreaInputChange: (valStr: string) => void;
  onPolygonPointsChange: (newPoints: PolygonPoint[]) => void;
  onApplyPreset: (presetKey: string) => void;
  onRequestDeleteBuilding: (building: ExistingBuilding) => void;
  onGoToStage: (stage: number, focusFieldId?: string) => void;
  parkingAndAuditSlot?: React.ReactNode;
}

export const Stage2LandAndZoning: React.FC<Stage2LandAndZoningProps> = ({
  params,
  results,
  onChangeParams,
  theme = 'light',
  evaluation,
  activePoints,
  currentPolyBounds,
  currentPolyPerimeter,
  activeBuildingModelParams,
  onBaseAreaInputChange,
  onPolygonPointsChange,
  onApplyPreset,
  onRequestDeleteBuilding,
  onGoToStage,
  parkingAndAuditSlot,
}) => {
  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const bgCard = isDark
    ? 'bg-slate-900 border-slate-800'
    : isGray
    ? 'bg-white border-slate-300'
    : 'bg-white border-slate-200/90 shadow-xs';
  const subSurface = isDark
    ? 'bg-slate-950/60 border-slate-800'
    : isGray
    ? 'bg-slate-50 border-slate-300'
    : 'bg-slate-50/70 border-slate-200/80';
  const textTitle = isDark ? 'text-slate-100' : 'text-slate-900';
  const textBody = isDark ? 'text-slate-300' : 'text-slate-700';
  const textMuted = isDark ? 'text-slate-400' : 'text-slate-500';
  const dividerClass = isDark
    ? 'border-slate-800'
    : isGray
    ? 'border-slate-300'
    : 'border-slate-200/80';
  const focusRingClass = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-900'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';

  const inputClass = isDark
    ? 'bg-slate-950 text-slate-100 border-slate-700 focus:border-indigo-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20'
    : 'bg-white text-slate-900 border-slate-300 focus:border-indigo-500 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20';

  const preview = useMemo(
    () => resolveStage2ZoningPreview(params, results),
    [params, results]
  );

  const existingBuildings = useMemo(
    () => (Array.isArray(params.existingBuildings) ? params.existingBuildings : []),
    [params.existingBuildings]
  );

  const [isGeometryOpen, setIsGeometryOpen] = useState(false);
  const [isInventoryOpen, setIsInventoryOpen] = useState(existingBuildings.length > 0);
  const [showExistingForm, setShowExistingForm] = useState(false);
  const [editingBuildingId, setEditingBuildingId] = useState<string | null>(null);
  const [bldgName, setBldgName] = useState('A Blok');
  const [bldgFloorsStr, setBldgFloorsStr] = useState('4');
  const [bldgFlatsStr, setBldgFlatsStr] = useState('8');
  const [bldgAvgFlatAreaStr, setBldgAvgFlatAreaStr] = useState('85');
  const [bldgHasShop, setBldgHasShop] = useState(false);
  const [bldgShopCountStr, setBldgShopCountStr] = useState('1');
  const [bldgShopLocation, setBldgShopLocation] = useState<ShopLocation>('ground');
  const [bldgAvgShopAreaStr, setBldgAvgShopAreaStr] = useState('60');
  const [bldgBaseAreaStr, setBldgBaseAreaStr] = useState('140');
  const [bldgLandShareNumStr, setBldgLandShareNumStr] = useState('50');
  const [bldgLandShareDenomStr, setBldgLandShareDenomStr] = useState('100');
  const [bldgNote, setBldgNote] = useState('');
  const [bldgFormError, setBldgFormError] = useState<string | null>(null);

  useEffect(() => {
    if (
      editingBuildingId &&
      !existingBuildings.some((b) => b.id === editingBuildingId)
    ) {
      setEditingBuildingId(null);
      setBldgFormError(null);
      setShowExistingForm(false);
    }
  }, [editingBuildingId, existingBuildings]);

  const handleSaveBuilding = () => {
    const trimmedName = bldgName.trim();
    if (!trimmedName) {
      setBldgFormError('Bina / blok adını girin.');
      return;
    }

    const parsedFloors = Number.parseInt(bldgFloorsStr, 10);
    const parsedFlats = Number.parseInt(bldgFlatsStr, 10);
    const parsedAvgFlatArea = Number.parseFloat(bldgAvgFlatAreaStr);
    const parsedBaseArea = Number.parseFloat(bldgBaseAreaStr);
    const parsedLandNum = Number.parseInt(bldgLandShareNumStr, 10);
    const parsedLandDenom = Number.parseInt(bldgLandShareDenomStr, 10);
    const parsedShopCount = Number.parseInt(bldgShopCountStr, 10);
    const parsedAvgShopArea = Number.parseFloat(bldgAvgShopAreaStr);

    if (!Number.isFinite(parsedFloors) || parsedFloors < 1 || parsedFloors > 50) {
      setBldgFormError('Kat sayısı 1–50 aralığında olmalıdır.');
      return;
    }
    if (!Number.isFinite(parsedFlats) || parsedFlats < 0 || parsedFlats > 500) {
      setBldgFormError('Daire sayısı geçersiz.');
      return;
    }
    if (!Number.isFinite(parsedBaseArea) || parsedBaseArea < 10) {
      setBldgFormError('Taban oturumu en az 10 m² olmalıdır.');
      return;
    }
    if (
      !Number.isFinite(parsedLandDenom) ||
      parsedLandDenom < 1 ||
      !Number.isFinite(parsedLandNum) ||
      parsedLandNum < 0
    ) {
      setBldgFormError('Arsa payı ve payda değerleri geçerli olmalıdır.');
      return;
    }
    if (bldgHasShop && (!Number.isFinite(parsedShopCount) || parsedShopCount < 1)) {
      setBldgFormError('Dükkân adedi en az 1 olmalıdır.');
      return;
    }

    setBldgFormError(null);

    const safeAvgFlatArea =
      Number.isFinite(parsedAvgFlatArea) && parsedAvgFlatArea > 0 ? parsedAvgFlatArea : 80;
    const safeShopCount = bldgHasShop ? Math.max(1, parsedShopCount) : 0;
    const safeAvgShopArea =
      bldgHasShop && Number.isFinite(parsedAvgShopArea) && parsedAvgShopArea > 0
        ? parsedAvgShopArea
        : 60;

    const calcTotalArea =
      parsedBaseArea * parsedFloors +
      (bldgHasShop && bldgShopLocation === 'both' ? safeShopCount * safeAvgShopArea : 0);

    const bldgData: ExistingBuilding = {
      id: editingBuildingId || `bldg-${Date.now()}`,
      name: trimmedName,
      floorCount: parsedFloors,
      flatCount: parsedFlats,
      avgFlatArea: safeAvgFlatArea,
      hasShop: bldgHasShop,
      shopCount: safeShopCount,
      shopLocation: bldgHasShop ? bldgShopLocation : 'ground',
      avgShopArea: bldgHasShop ? safeAvgShopArea : 0,
      baseArea: parsedBaseArea,
      totalExistingArea: calcTotalArea,
      landShareNumerator: parsedLandNum,
      landShareDenominator: parsedLandDenom,
      note: bldgNote.trim(),
    };

    const updatedList = editingBuildingId
      ? existingBuildings.map((b) => (b.id === editingBuildingId ? bldgData : b))
      : [...existingBuildings, bldgData];

    setEditingBuildingId(null);
    onChangeParams({ existingBuildings: updatedList });

    setBldgName(`Bina ${updatedList.length + 1}`);
    setBldgFloorsStr('4');
    setBldgFlatsStr('6');
    setBldgAvgFlatAreaStr('85');
    setBldgHasShop(false);
    setBldgShopCountStr('1');
    setBldgShopLocation('ground');
    setBldgAvgShopAreaStr('60');
    setBldgBaseAreaStr('130');
    setBldgLandShareNumStr('50');
    setBldgLandShareDenomStr('100');
    setBldgNote('');
    setShowExistingForm(false);
  };

  const handleEditBuilding = (b: ExistingBuilding) => {
    setEditingBuildingId(b.id);
    setBldgFormError(null);
    setBldgName(b.name);
    setBldgFloorsStr(String(b.floorCount));
    setBldgFlatsStr(String(b.flatCount));
    setBldgAvgFlatAreaStr(String(b.avgFlatArea || 85));
    setBldgHasShop(!!b.hasShop);
    setBldgShopCountStr(String(b.shopCount || 1));
    setBldgShopLocation(b.shopLocation || 'ground');
    setBldgAvgShopAreaStr(String(b.avgShopArea || 60));
    setBldgBaseAreaStr(String(b.baseArea || 140));
    setBldgLandShareNumStr(String(b.landShareNumerator || 50));
    setBldgLandShareDenomStr(String(b.landShareDenominator || 100));
    setBldgNote(b.note || '');
    setIsInventoryOpen(true);
    setShowExistingForm(true);
  };

  const handleCancelBuilding = () => {
    setEditingBuildingId(null);
    setBldgFormError(null);
    setShowExistingForm(false);
  };

  const stage2Status = evaluation?.stages?.[2]?.status;
  const hasBlockingError =
    preview.footprintExceedsLand || preview.landArea <= 0 || preview.baseArea <= 0;
  const needsZoningReview =
    !hasBlockingError &&
    (preview.isTaksHigh ||
      preview.zoningNotice.tone === 'amber' ||
      stage2Status === 'needs_check');

  const statusBadge = preview.footprintExceedsLand
    ? {
        label: 'Taban > Arsa',
        classes: isDark
          ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
          : 'bg-rose-50 text-rose-700 border-rose-200',
        isOk: false,
      }
    : needsZoningReview
    ? {
        label: 'İmar Kontrolü',
        classes: isDark
          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
          : 'bg-amber-50 text-amber-800 border-amber-200',
        isOk: false,
      }
    : preview.isIdentityComplete
    ? {
        label: 'Hazır',
        classes: isDark
          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200',
        isOk: true,
      }
    : {
        label: 'Veri Eksik',
        classes: isDark
          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
          : 'bg-amber-50 text-amber-800 border-amber-200',
        isOk: false,
      };

  const canProceedToStage3 = evaluation?.stages?.[3]?.canEnter ?? preview.isIdentityComplete;

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Ana Kart: Arsa Alanı, Taban Oturumu ve TAKS / Emsal */}
      <div className={`${bgCard} rounded-2xl p-5 sm:p-6 border space-y-5`}>
        <div className={`flex items-center justify-between gap-3 pb-3.5 border-b ${dividerClass}`}>
          <h2 className={`text-base sm:text-lg font-bold tracking-tight ${textTitle}`}>
            2. Arsa ve İmar Analizi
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

        {/* Temel İki Girdi */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="projectLandAreaInput"
              className={`block text-xs font-semibold ${textBody}`}
            >
              Arsa / Parsel Alanı
            </label>
            <div className="relative flex items-center">
              <input
                id="projectLandAreaInput"
                type="number"
                min="10"
                value={params.landArea || ''}
                onChange={(e) => {
                  const newLandArea = Math.max(0, parseFloat(e.target.value) || 0);
                  onChangeParams({ landArea: newLandArea });
                }}
                placeholder="Örn: 350"
                className={`w-full min-h-11 text-base font-bold font-mono tabular-nums px-3.5 py-2.5 pr-12 rounded-xl border transition-colors ${inputClass}`}
              />
              <span className={`absolute right-3.5 text-xs font-bold font-mono ${textMuted}`}>
                m²
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="projectBaseAreaInput"
              className={`block text-xs font-semibold ${textBody}`}
            >
              Taban Oturum Alanı
            </label>
            <div className="relative flex items-center">
              <input
                id="projectBaseAreaInput"
                type="number"
                min="10"
                value={params.baseBuildArea || ''}
                onChange={(e) => onBaseAreaInputChange(e.target.value)}
                placeholder="Örn: 140"
                className={`w-full min-h-11 text-base font-bold font-mono tabular-nums px-3.5 py-2.5 pr-12 rounded-xl border transition-colors ${inputClass}`}
              />
              <span className={`absolute right-3.5 text-xs font-bold font-mono ${textMuted}`}>
                m²
              </span>
            </div>
          </div>
        </div>

        {/* Canlı TAKS / Emsal ve Hızlı TAKS Seçici */}
        {preview.landArea > 0 && (
          <div
            className={`px-4 py-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums ${subSurface}`}
          >
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className={textMuted}>TAKS</span>
                <span
                  className={`font-mono font-bold px-2 py-0.5 rounded-md border ${
                    preview.footprintExceedsLand
                      ? isDark
                        ? 'text-rose-300 bg-rose-500/15 border-rose-500/30'
                        : 'text-rose-700 bg-rose-50 border-rose-200'
                      : isDark
                      ? 'text-indigo-300 bg-indigo-500/15 border-indigo-500/30'
                      : 'text-indigo-700 bg-indigo-50 border-indigo-200'
                  }`}
                >
                  %{preview.taksPercent.toFixed(1)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className={textMuted}>Emsal (KAKS)</span>
                <span
                  className={`font-mono font-bold px-2 py-0.5 rounded-md border ${
                    isDark
                      ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
                      : 'text-emerald-700 bg-emerald-50 border-emerald-200'
                  }`}
                >
                  {preview.kaksRatio.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-[11px] font-medium mr-1 ${textMuted}`}>Hızlı TAKS:</span>
              {[25, 30, 35, 40, 50].map((taks) => {
                const calculatedBase = Math.round((preview.landArea * taks) / 100);
                const isActive = Math.abs(preview.taksPercent - taks) < 1;
                return (
                  <button
                    key={taks}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onBaseAreaInputChange(String(calculatedBase))}
                    className={`min-h-8 px-2.5 py-1 rounded-lg text-xs font-semibold font-mono transition-colors cursor-pointer ${focusRingClass} ${
                      isActive
                        ? 'bg-indigo-600 text-white'
                        : isDark
                        ? 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    %{taks}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Yalnızca Gerçek Hata veya Yüksek TAKS Varsa Uyarı */}
        {preview.footprintExceedsLand && (
          <div
            role="alert"
            className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
              isDark
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
              <span className="tabular-nums">
                Taban oturumu ({Math.round(preview.baseArea)} m²), arsa alanından ({Math.round(preview.landArea)} m²) büyük olamaz.
              </span>
            </div>
            {preview.landArea > 0 && (
              <button
                type="button"
                onClick={() =>
                  onBaseAreaInputChange(String(Math.max(10, Math.round(preview.landArea * 0.4))))
                }
                className={`min-h-8 px-2.5 py-1 rounded-lg font-bold text-xs cursor-pointer transition-colors ${focusRingClass} ${
                  isDark
                    ? 'bg-rose-500/25 hover:bg-rose-500/35 text-rose-100'
                    : 'bg-white border border-rose-300 hover:bg-rose-100 text-rose-800'
                }`}
              >
                %40 TAKS&apos;a Çek ({Math.max(10, Math.round(preview.landArea * 0.4))} m²)
              </button>
            )}
          </div>
        )}

        {preview.isTaksHigh && (
          <div
            role="alert"
            className={`rounded-xl border px-3.5 py-2.5 flex items-center gap-2 text-xs ${
              isDark
                ? 'bg-amber-500/15 border-amber-500/35 text-amber-200'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
            <span className="tabular-nums">
              TAKS (%{preview.taksPercent.toFixed(1)}) yüksek (%65 üzeri). Çekme mesafelerini teyit edin.
            </span>
          </div>
        )}

        {preview.zoningNotice.tone === 'amber' && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs ${
              isDark
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                : 'bg-amber-50/70 border-amber-200 text-amber-950'
            }`}
          >
            <span className="font-semibold">{preview.zoningNotice.title}: </span>
            <span className="opacity-90">{preview.zoningNotice.text}</span>
          </div>
        )}
      </div>

      {/* İkincil Araç 1: Parsel Formu & 2D Poligon Editörü */}
      <div className={`${bgCard} rounded-2xl border overflow-hidden`}>
        <button
          type="button"
          onClick={() => setIsGeometryOpen((prev) => !prev)}
          aria-expanded={isGeometryOpen}
          className={`w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${focusRingClass} ${
            isDark ? 'hover:bg-slate-800/60' : 'hover:bg-slate-50/80'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Compass className={`w-4 h-4 shrink-0 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
            <span className={`text-sm font-bold ${textTitle}`}>Parsel Formu (2D Poligon)</span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className={`text-xs font-mono tabular-nums ${textMuted}`}>
              {currentPolyBounds.width.toFixed(1)}×{currentPolyBounds.depth.toFixed(1)} m · {activePoints.length} Köşe
            </span>
            <ChevronDown
              className={`w-4 h-4 ${textMuted} transition-transform duration-150 ${
                isGeometryOpen ? 'rotate-180' : ''
              }`}
            />
          </div>
        </button>

        {isGeometryOpen && (
          <div className={`px-5 pb-5 pt-3 border-t space-y-3 ${dividerClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: 'rectangle', label: 'Dikdörtgen' },
                  { key: 'lShape', label: 'L-Tipi' },
                  { key: 'trapezoid', label: 'Trapez' },
                ].map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => onApplyPreset(preset.key)}
                    className={`min-h-8 px-3 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${focusRingClass} ${
                      isDark
                        ? 'bg-slate-950 hover:bg-slate-800 text-slate-200 border-slate-700'
                        : 'bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <span className={`text-xs font-mono tabular-nums ${textMuted}`}>
                Çevre: {currentPolyPerimeter.toFixed(1)} m
              </span>
            </div>

            <InteractiveFootprintCanvas
              points={activePoints}
              onChangePoints={onPolygonPointsChange}
              mainEntranceIndex={
                params.mainEntranceFacadeIndex ??
                activeBuildingModelParams.mainEntranceFacadeIndex ??
                0
              }
              flatsPerFloor={params.flatsPerFloor || 2}
              theme={theme}
              compact
            />
          </div>
        )}
      </div>

      {/* İkincil Araç 2: Mevcut Yapı Envanteri */}
      <div className={`${bgCard} rounded-2xl border overflow-hidden`}>
        <div className="px-5 py-3.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setIsInventoryOpen((prev) => !prev)}
            aria-expanded={isInventoryOpen}
            className={`flex-1 flex items-center justify-between gap-3 text-left cursor-pointer rounded-lg ${focusRingClass}`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Building className={`w-4 h-4 shrink-0 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
              <span className={`text-sm font-bold ${textTitle}`}>Mevcut Yapı Envanteri</span>
              <span className={`text-xs font-mono tabular-nums ${textMuted}`}>
                {existingBuildings.length > 0
                  ? `${existingBuildings.length} Blok · ${preview.totalExistingFlats} Daire${
                      preview.totalExistingShops > 0 ? ` · ${preview.totalExistingShops} Dükkân` : ''
                    }`
                  : 'Opsiyonel'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {existingBuildings.length > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-md text-xs font-mono font-bold tabular-nums ${
                    preview.totalUnitDifference >= 0
                      ? isDark
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-emerald-50 text-emerald-700'
                      : isDark
                      ? 'bg-rose-500/15 text-rose-300'
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  Fark: {preview.totalUnitDifference >= 0 ? `+${preview.totalUnitDifference}` : preview.totalUnitDifference} BB
                </span>
              )}
              <ChevronDown
                className={`w-4 h-4 ${textMuted} transition-transform duration-150 ${
                  isInventoryOpen ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsInventoryOpen(true);
              if (showExistingForm) {
                handleCancelBuilding();
              } else {
                setBldgFormError(null);
                setShowExistingForm(true);
              }
            }}
            className={`min-h-8 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors inline-flex items-center gap-1 cursor-pointer shrink-0 ${focusRingClass} ${
              isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showExistingForm ? 'Kapat' : 'Yapı Ekle'}</span>
          </button>
        </div>

        {isInventoryOpen && (
          <div className={`px-5 pb-5 pt-3 border-t space-y-3 ${dividerClass}`}>
            {existingBuildings.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {existingBuildings.map((b) => (
                  <div
                    key={b.id}
                    className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                      editingBuildingId === b.id
                        ? isDark
                          ? 'bg-indigo-500/10 border-indigo-400'
                          : 'bg-indigo-50/60 border-indigo-400'
                        : subSurface
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className={`font-bold truncate ${textTitle}`}>{b.name}</div>
                      <div className={`font-mono tabular-nums ${textMuted}`}>
                        Z+{Math.max(0, (b.floorCount || 1) - 1)} · {b.flatCount} Daire ({b.avgFlatArea || 80} m²)
                        {b.hasShop ? ` · ${b.shopCount || 1} Dükkân` : ''}
                      </div>
                      <div className={`text-[11px] tabular-nums ${textMuted}`}>
                        Taban {b.baseArea || 140} m² · Pay {b.landShareNumerator || 50}/{b.landShareDenominator || 100}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditBuilding(b)}
                        aria-label={`${b.name} yapısını düzenle`}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${focusRingClass} ${
                          isDark
                            ? 'text-slate-400 hover:text-indigo-300 hover:bg-slate-800'
                            : 'text-slate-500 hover:text-indigo-600 hover:bg-slate-100'
                        }`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteBuilding(b)}
                        aria-label={`${b.name} yapısını sil`}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${focusRingClass} ${
                          isDark
                            ? 'text-slate-400 hover:text-rose-300 hover:bg-slate-800'
                            : 'text-slate-500 hover:text-rose-600 hover:bg-slate-100'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {showExistingForm && (
              <div className={`p-4 rounded-xl border space-y-3 ${subSurface}`}>
                <div className={`flex items-center justify-between text-xs font-bold pb-2 border-b ${dividerClass} ${textTitle}`}>
                  <span>{editingBuildingId ? 'Yapıyı Düzenle' : 'Mevcut Yapı Ekle'}</span>
                  <button
                    type="button"
                    onClick={handleCancelBuilding}
                    aria-label="Formu kapat"
                    className={`p-1 rounded-lg cursor-pointer ${textMuted}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {bldgFormError && (
                  <div
                    role="alert"
                    className={`p-2.5 rounded-lg border text-xs font-semibold ${
                      isDark
                        ? 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                        : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                  >
                    {bldgFormError}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
                  <div className="col-span-2">
                    <label htmlFor="existingBldgName" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      Bina / Blok Adı
                    </label>
                    <input
                      id="existingBldgName"
                      type="text"
                      value={bldgName}
                      onChange={(e) => {
                        setBldgName(e.target.value);
                        if (bldgFormError) setBldgFormError(null);
                      }}
                      className={`w-full min-h-9 text-xs px-2.5 py-1.5 rounded-lg border ${inputClass}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="existingBldgFloors" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      Kat
                    </label>
                    <input
                      id="existingBldgFloors"
                      type="number"
                      min={1}
                      max={50}
                      value={bldgFloorsStr}
                      onChange={(e) => setBldgFloorsStr(e.target.value)}
                      className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputClass}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="existingBldgFlats" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      Daire
                    </label>
                    <input
                      id="existingBldgFlats"
                      type="number"
                      min={0}
                      max={500}
                      value={bldgFlatsStr}
                      onChange={(e) => setBldgFlatsStr(e.target.value)}
                      className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputClass}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="existingBldgAvgFlat" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      Ort. m²
                    </label>
                    <input
                      id="existingBldgAvgFlat"
                      type="number"
                      min={15}
                      max={500}
                      value={bldgAvgFlatAreaStr}
                      onChange={(e) => setBldgAvgFlatAreaStr(e.target.value)}
                      className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputClass}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="existingBldgBaseArea" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      Taban m²
                    </label>
                    <input
                      id="existingBldgBaseArea"
                      type="number"
                      min={10}
                      max={5000}
                      value={bldgBaseAreaStr}
                      onChange={(e) => setBldgBaseAreaStr(e.target.value)}
                      className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputClass}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="existingBldgShareNum" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      Pay
                    </label>
                    <input
                      id="existingBldgShareNum"
                      type="number"
                      min={0}
                      value={bldgLandShareNumStr}
                      onChange={(e) => setBldgLandShareNumStr(e.target.value)}
                      className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputClass}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="existingBldgShareDenom" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      Payda
                    </label>
                    <input
                      id="existingBldgShareDenom"
                      type="number"
                      min={1}
                      value={bldgLandShareDenomStr}
                      onChange={(e) => setBldgLandShareDenomStr(e.target.value)}
                      className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputClass}`}
                    />
                  </div>

                  <div className="col-span-2 flex items-center gap-2 pt-4">
                    <input
                      type="checkbox"
                      id="bldgHasShopCheck"
                      checked={bldgHasShop}
                      onChange={(e) => setBldgHasShop(e.target.checked)}
                      className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
                    />
                    <label htmlFor="bldgHasShopCheck" className={`text-xs font-semibold cursor-pointer ${textTitle}`}>
                      Dükkân Var
                    </label>
                  </div>

                  {bldgHasShop && (
                    <>
                      <div>
                        <label htmlFor="existingBldgShopCount" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                          Dükkân Adet
                        </label>
                        <input
                          id="existingBldgShopCount"
                          type="number"
                          min={1}
                          max={50}
                          value={bldgShopCountStr}
                          onChange={(e) => setBldgShopCountStr(e.target.value)}
                          className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputClass}`}
                        />
                      </div>
                      <div>
                        <label htmlFor="existingBldgShopLocation" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                          Konum
                        </label>
                        <select
                          id="existingBldgShopLocation"
                          value={bldgShopLocation}
                          onChange={(e) => setBldgShopLocation(e.target.value as ShopLocation)}
                          className={`w-full min-h-9 text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${inputClass}`}
                        >
                          <option value="ground">Zemin</option>
                          <option value="basement">Bodrum</option>
                          <option value="both">Zemin + Bodrum</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="existingBldgAvgShopArea" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                          Dükkân m²
                        </label>
                        <input
                          id="existingBldgAvgShopArea"
                          type="number"
                          min={10}
                          max={1000}
                          value={bldgAvgShopAreaStr}
                          onChange={(e) => setBldgAvgShopAreaStr(e.target.value)}
                          className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputClass}`}
                        />
                      </div>
                    </>
                  )}

                  <div className="col-span-2">
                    <label htmlFor="existingBldgNote" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                      Not
                    </label>
                    <input
                      id="existingBldgNote"
                      type="text"
                      value={bldgNote}
                      onChange={(e) => setBldgNote(e.target.value)}
                      placeholder="Opsiyonel..."
                      className={`w-full min-h-9 text-xs px-2.5 py-1.5 rounded-lg border ${inputClass}`}
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleCancelBuilding}
                    className={`min-h-8 px-3 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${focusRingClass} ${
                      isDark
                        ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveBuilding}
                    className={`min-h-8 px-3.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer ${focusRingClass}`}
                  >
                    {editingBuildingId ? 'Güncelle' : 'Ekle'}
                  </button>
                </div>
              </div>
            )}

            {existingBuildings.length === 0 && !showExistingForm && (
              <p className={`text-xs ${textMuted}`}>
                Kayıtlı mevcut yapı yok. Hak dağılımı veya I-43 müktesep kat kıyası için sağ üstten yapı ekleyebilirsiniz.
              </p>
            )}
          </div>
        )}
      </div>

      {/* İkincil Araç 3: Otopark Harcı & İmar Denetimi */}
      {parkingAndAuditSlot}

      {/* Standart Alt Geçiş Çubuğu */}
      <div
        className={`${bgCard} rounded-2xl px-4 py-3 border flex items-center justify-between gap-3`}
      >
        <button
          type="button"
          onClick={() => onGoToStage(1)}
          className={`min-h-10 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer ${focusRingClass} ${
            isDark
              ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>1. Kimlik</span>
        </button>

        <button
          type="button"
          onClick={() => onGoToStage(3)}
          className={`min-h-10 px-4 py-2 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer shrink-0 ${focusRingClass} ${
            canProceedToStage3
              ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
              : isDark
              ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
          }`}
        >
          <span>3. Mimari Tasarım</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
