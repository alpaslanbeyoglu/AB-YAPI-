import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building,
  CheckCircle2,
  Compass,
  Edit2,
  FileCheck2,
  Info,
  Plus,
  Scale,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppTheme,
  BuildingModelParams,
  CalculationResult,
  ExistingBuilding,
  FacadeDetailConfig,
  PolygonPoint,
  ProjectParams,
  RoadConfig,
  ShopLocation,
} from '../../types';
import {
  parseOptionalPositiveNumber,
  resolveStage2ZoningPreview,
} from '../../utils/workbenchHelpers';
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
  onUpdateFacadeConfigs: (configs: FacadeDetailConfig[]) => void;
  onUpdateMainEntranceIndex: (index: number) => void;
  onUpdateRoads: (roads: RoadConfig[]) => void;
  onUpdateCoreParams: (updates: Partial<BuildingModelParams>) => void;
  onRequestDeleteBuilding: (building: ExistingBuilding) => void;
  onGoToStage: (stage: number) => void;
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
  onUpdateFacadeConfigs,
  onUpdateMainEntranceIndex,
  onUpdateRoads,
  onUpdateCoreParams,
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
  const cardSurface = isDark
    ? 'bg-slate-900 border-slate-800'
    : isGray
    ? 'bg-white border-slate-300'
    : 'bg-white border-slate-200';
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

  const inputClass = `w-full min-h-10 text-xs font-semibold px-3.5 py-2.5 rounded-xl border transition-colors focus:outline-hidden focus:ring-2 ${
    isDark
      ? 'bg-slate-950 text-slate-100 border-slate-700 placeholder:text-slate-500 focus:border-indigo-400 focus:ring-indigo-500/20'
      : 'bg-white text-slate-900 border-slate-300 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-indigo-500/20'
  }`;

  const smallInputBg = isDark
    ? 'bg-slate-950 text-slate-100 border-slate-700 focus:border-indigo-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20'
    : 'bg-white text-slate-900 border-slate-300 focus:border-indigo-500 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20';

  const inputClassEmerald = `w-full min-h-10 text-xs font-bold font-mono tabular-nums px-3.5 py-2.5 pr-11 rounded-xl border transition-colors focus:outline-hidden focus:ring-2 ${
    isDark
      ? 'border-emerald-700/70 bg-slate-950 text-emerald-200 placeholder:text-slate-500 focus:border-emerald-400 focus:ring-emerald-500/20'
      : 'border-emerald-300 bg-white text-emerald-950 placeholder:text-slate-400 focus:border-emerald-500 focus:ring-emerald-500/20'
  }`;

  const inputClassIndigo = `w-full min-h-10 text-xs font-bold font-mono tabular-nums px-3.5 py-2.5 pr-11 rounded-xl border transition-colors focus:outline-hidden focus:ring-2 ${
    isDark
      ? 'border-indigo-700/70 bg-slate-950 text-indigo-200 placeholder:text-slate-500 focus:border-indigo-400 focus:ring-indigo-500/20'
      : 'border-indigo-300 bg-white text-indigo-950 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-indigo-500/20'
  }`;

  const preview = useMemo(
    () => resolveStage2ZoningPreview(params, results),
    [params, results]
  );

  const existingBuildings = useMemo(
    () => (Array.isArray(params.existingBuildings) ? params.existingBuildings : []),
    [params.existingBuildings]
  );

  const plannedKonutCount = useMemo(
    () =>
      (params.flats || []).filter(
        (f) =>
          f.flatType === 'standard' ||
          f.flatType === 'mansard' ||
          f.flatType === 'duplex' ||
          f.flatType === 'basement_flat'
      ).length,
    [params.flats]
  );

  const plannedShopCount = useMemo(
    () => (params.flats || []).filter((f) => f.flatType === 'shop').length,
    [params.flats]
  );

  const plannedBasementShopCount = useMemo(
    () => (params.flats || []).filter((f) => f.flatType === 'basement_shop').length,
    [params.flats]
  );

  // Existing building inline editor state
  const [showExistingForm, setShowExistingForm] = useState(false);
  const [editingBuildingId, setEditingBuildingId] = useState<string | null>(null);
  const [bldgName, setBldgName] = useState('A Blok (Eski Yapı)');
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

  // Clear edit state if currently edited building is deleted from ConfirmModal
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
      setBldgFormError('Lütfen bina veya blok adını girin.');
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
      setBldgFormError('Kat sayısı 1 ile 50 arasında olmalıdır.');
      return;
    }
    if (!Number.isFinite(parsedFlats) || parsedFlats < 0 || parsedFlats > 500) {
      setBldgFormError('Daire sayısı 0 veya pozitif bir tam sayı olmalıdır.');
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
      setBldgFormError('Dükkan seçiliyse dükkan adedi en az 1 olmalıdır.');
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
    setShowExistingForm(true);
  };

  const handleCancelBuilding = () => {
    setEditingBuildingId(null);
    setBldgFormError(null);
    setShowExistingForm(false);
  };

  const stage3Status = evaluation?.stages?.[3]?.status;
  const hasBlockingError = preview.footprintExceedsLand;
  const needsZoningReview =
    !hasBlockingError &&
    (preview.isTaksHigh ||
      preview.zoningNotice.tone === 'amber' ||
      stage3Status === 'needs_check');

  const statusBadge = hasBlockingError
    ? {
        label: 'Hata: Taban > Arsa',
        classes: isDark
          ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
          : 'bg-rose-50 text-rose-700 border-rose-200',
        isOk: false,
      }
    : needsZoningReview
    ? {
        label: 'İmar Kontrolü Gerekli',
        classes: isDark
          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
          : 'bg-amber-50 text-amber-800 border-amber-200',
        isOk: false,
      }
    : preview.isIdentityComplete
    ? {
        label: 'Parsel Hazır',
        classes: isDark
          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200',
        isOk: true,
      }
    : {
        label: 'Arsa & Taban Bekleniyor',
        classes: isDark
          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
          : 'bg-amber-50 text-amber-800 border-amber-200',
        isOk: false,
      };

  const zoningStripClasses =
    preview.zoningNotice.tone === 'amber'
      ? isDark
        ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
        : 'bg-amber-50/70 border-amber-200 text-amber-950'
      : preview.zoningNotice.tone === 'indigo'
      ? isDark
        ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-200'
        : 'bg-indigo-50/60 border-indigo-200 text-indigo-950'
      : `${subSurface} ${textBody}`;

  return (
    <div className="space-y-5">
      {/* Uygulayıcı Çalışma Alanı */}
      <div className={`${bgCard} rounded-2xl p-5 sm:p-6 border space-y-6`}>
        {/* Aşama Başlığı ve Durum Göstergesi */}
        <div
          className={`flex flex-wrap items-start justify-between gap-3 pb-4 border-b ${dividerClass}`}
        >
          <div className="space-y-1 min-w-0">
            <h2 className={`text-base sm:text-lg font-bold tracking-tight ${textTitle}`}>
              3. Arsa ve İmar Analizi
            </h2>
            <p className={`text-xs leading-relaxed ${textMuted}`}>
              Parsel büyüklüğü, taban oturumu, 2D parsel geometrisi ve mevcut yapı hak dağılımını belirleyin.
            </p>
          </div>
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-lg border shrink-0 flex items-center gap-1.5 ${statusBadge.classes}`}
          >
            {statusBadge.isOk ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5" />
            )}
            <span>{statusBadge.label}</span>
          </span>
        </div>

        {/* 2. Aşamadan Gelen Bina Tasarımı Özet Şeridi */}
        <div
          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums ${subSurface}`}
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={`font-bold ${textTitle}`}>Planlanan Bina (2. Aşama):</span>
            <span className={textBody}>
              {params.floorCount > 0
                ? `Z+${Math.max(0, params.floorCount - 1)} (${params.floorCount} Kat)`
                : 'Kat tanımlanmadı'}{' '}
              · {results.flatCount} Bağımsız Bölüm ·{' '}
              {Math.round(results.totalArea || 0).toLocaleString('tr-TR')} m² toplam alan
            </span>
          </div>
          <button
            type="button"
            onClick={() => onGoToStage(2)}
            className={`font-bold hover:underline cursor-pointer rounded-md px-1 py-0.5 ${focusRingClass} ${
              isDark ? 'text-indigo-300' : 'text-indigo-600'
            }`}
          >
            2. Aşamada Düzenle →
          </button>
        </div>

        {/* 1. Bölüm: Arsa ve Taban Oturumu Temel Girdileri */}
        <section aria-labelledby="stage2-land-footprint-heading" className="space-y-4">
          <h3 id="stage2-land-footprint-heading" className="sr-only">
            Arsa Alanı ve Taban Oturumu Girdileri
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              className={`p-4 rounded-xl border space-y-1.5 ${
                isDark
                  ? 'bg-emerald-500/10 border-emerald-500/30'
                  : 'bg-emerald-50/50 border-emerald-200/80'
              }`}
            >
              <label
                htmlFor="projectLandAreaInput"
                className={`block text-xs font-bold ${
                  isDark ? 'text-emerald-200' : 'text-emerald-950'
                }`}
              >
                Arsa / Parsel Alanı (m²)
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
                  className={inputClassEmerald}
                />
                <span
                  className={`absolute right-3.5 text-xs font-bold font-mono ${
                    isDark ? 'text-emerald-400' : 'text-emerald-600'
                  }`}
                >
                  m²
                </span>
              </div>
              <span
                className={`text-xs block ${
                  isDark ? 'text-emerald-300/80' : 'text-emerald-800/80'
                }`}
              >
                TAKS, KAKS ve arsa payı hesaplamalarını doğrudan günceller.
              </span>
            </div>

            <div
              className={`p-4 rounded-xl border space-y-1.5 ${
                isDark
                  ? 'bg-indigo-500/10 border-indigo-500/30'
                  : 'bg-indigo-50/50 border-indigo-200/80'
              }`}
            >
              <label
                htmlFor="projectBaseAreaInput"
                className={`block text-xs font-bold ${
                  isDark ? 'text-indigo-200' : 'text-indigo-950'
                }`}
              >
                Taban Oturumu (m²)
              </label>
              <div className="relative flex items-center">
                <input
                  id="projectBaseAreaInput"
                  type="number"
                  min="10"
                  value={params.baseBuildArea || ''}
                  onChange={(e) => onBaseAreaInputChange(e.target.value)}
                  placeholder="Örn: 140"
                  className={inputClassIndigo}
                />
                <span
                  className={`absolute right-3.5 text-xs font-bold font-mono ${
                    isDark ? 'text-indigo-400' : 'text-indigo-600'
                  }`}
                >
                  m²
                </span>
              </div>
              <span
                className={`text-xs block ${
                  isDark ? 'text-indigo-300/80' : 'text-indigo-800/80'
                }`}
              >
                Binanın zemin oturum alanı (2D poligon ve 3D model ile eşzamanlıdır).
              </span>
            </div>
          </div>

          {/* Tutarlılık ve Yüksek TAKS Uyarıları */}
          {preview.footprintExceedsLand && (
            <div
              role="alert"
              className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                isDark
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                <span className="tabular-nums">
                  Taban oturumu ({Math.round(preview.baseArea)} m²), parsel alanından (
                  {Math.round(preview.landArea)} m²) büyük olamaz. Parsel çekme payları için tabanı daraltın.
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
              className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2 text-xs ${
                isDark
                  ? 'bg-amber-500/15 border-amber-500/35 text-amber-200'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
              <span className="tabular-nums">
                Hesaplanan TAKS (%{preview.taksPercent.toFixed(1)}) yüksek (%65 üzeri). Çekme mesafeleri ve ilçe imar çapı sınırını teyit edin.
              </span>
            </div>
          )}

          {/* Canlı TAKS & KAKS Oranları ve Hızlı TAKS Çubuğu */}
          {preview.landArea > 0 && (
            <div
              className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs tabular-nums ${subSurface}`}
            >
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className={`font-semibold ${textMuted}`}>TAKS (Taban Oranı):</span>
                  <span
                    className={`font-mono font-bold px-2.5 py-1 rounded-lg border ${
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
                  <span className={`font-semibold ${textMuted}`}>Tahmini KAKS (Emsal):</span>
                  <span
                    className={`font-mono font-bold px-2.5 py-1 rounded-lg border ${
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
                <span className={`text-xs font-semibold mr-1 ${textMuted}`}>Hızlı TAKS:</span>
                {[25, 30, 35, 40, 50].map((taks) => {
                  const calculatedBase = Math.round((preview.landArea * taks) / 100);
                  const isActive = Math.abs(preview.taksPercent - taks) < 1;
                  return (
                    <button
                      key={taks}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => onBaseAreaInputChange(String(calculatedBase))}
                      className={`min-h-9 px-2.5 py-1.5 rounded-lg text-xs font-bold font-mono transition-colors cursor-pointer ${focusRingClass} ${
                        isActive
                          ? 'bg-indigo-600 text-white'
                          : isDark
                          ? 'bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800'
                          : isGray
                          ? 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      %{taks} ({calculatedBase} m²)
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bölgesel / İstanbul & 6306 Mevzuat Çerçevesi */}
          <div className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs ${zoningStripClasses}`}>
            <Info className="w-4 h-4 shrink-0 mt-0.5 opacity-80" />
            <div className="space-y-0.5">
              <div className="font-bold">{preview.zoningNotice.title}</div>
              <p className="leading-relaxed opacity-90">{preview.zoningNotice.text}</p>
            </div>
          </div>
        </section>

        {/* 2. Bölüm: Birleştirilmiş Parsel Formu ve 2D Taban Oturumu Editörü */}
        <section
          aria-labelledby="stage2-geometry-heading"
          className={`rounded-xl border p-4 space-y-3 ${subSurface}`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Compass
                  className={`w-4 h-4 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`}
                />
                <h3 id="stage2-geometry-heading" className={`text-sm font-bold ${textTitle}`}>
                  Parsel Formu ve 2D Taban Oturumu Editörü
                </h3>
              </div>
              <p className={`text-xs font-mono tabular-nums ${textMuted}`}>
                {currentPolyBounds.width.toFixed(1)}m × {currentPolyBounds.depth.toFixed(1)}m · Çevre:{' '}
                {currentPolyPerimeter.toFixed(1)}m · {activePoints.length} Köşe
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: 'rectangle', label: 'Dikdörtgen' },
                { key: 'lShape', label: 'L-Tipi' },
                { key: 'trapezoid', label: 'Trapez / Açılı' },
              ].map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => onApplyPreset(preset.key)}
                  className={`min-h-9 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${focusRingClass} ${
                    isDark
                      ? 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
                      : isGray
                      ? 'bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-300 hover:border-indigo-400'
                      : 'bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onGoToStage(5)}
                className={`min-h-9 px-2.5 py-1.5 text-xs font-bold hover:underline cursor-pointer rounded-lg ${focusRingClass} ${
                  isDark ? 'text-indigo-300' : 'text-indigo-600'
                }`}
              >
                3D Önizlemede Gör (5. Aşama) →
              </button>
            </div>
          </div>

          <details className={`rounded-xl border p-3 ${cardSurface}`}>
            <summary
              className={`min-h-9 flex items-center justify-between cursor-pointer text-xs font-bold ${textTitle} ${focusRingClass} rounded-lg px-1`}
            >
              <span>2D Poligon, Cephe Yönü ve Yol Editörünü Aç / Düzenle</span>
              <span className={`font-normal ${textMuted}`}>
                Köşe sürükle, cephe çekmesi ve yol tanımla
              </span>
            </summary>
            <div className="mt-3">
              <InteractiveFootprintCanvas
                points={activePoints}
                onChangePoints={onPolygonPointsChange}
                facadeConfigs={
                  params.facadeConfigs || activeBuildingModelParams.facadeConfigs
                }
                onChangeFacadeConfigs={onUpdateFacadeConfigs}
                mainEntranceIndex={
                  params.mainEntranceFacadeIndex ??
                  activeBuildingModelParams.mainEntranceFacadeIndex ??
                  0
                }
                onChangeMainEntranceIndex={onUpdateMainEntranceIndex}
                flatsPerFloor={params.flatsPerFloor || 2}
                theme={theme}
                compact
                roads={activeBuildingModelParams.roads}
                onChangeRoads={onUpdateRoads}
                stairWidth={activeBuildingModelParams.stairWidth}
                stairDepth={activeBuildingModelParams.stairDepth}
                elevatorWidth={activeBuildingModelParams.elevatorWidth}
                elevatorDepth={activeBuildingModelParams.elevatorDepth}
                elevatorCount={params.elevatorCount ?? activeBuildingModelParams.elevatorCount}
                coreOffsetX={activeBuildingModelParams.coreOffsetX}
                coreOffsetY={activeBuildingModelParams.coreOffsetY}
                corePositionPreset={activeBuildingModelParams.corePositionPreset}
                onChangeCoreParams={onUpdateCoreParams}
              />
            </div>
          </details>
        </section>

        {/* 3. Bölüm: Mevcut Bina Envanteri ve Hak Dağılımı */}
        <section
          aria-labelledby="stage2-inventory-heading"
          className={`p-4 rounded-xl border space-y-3 ${subSurface}`}
        >
          <div
            className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b pb-2.5 ${dividerClass}`}
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Building
                  className={`w-4 h-4 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`}
                />
                <h3 id="stage2-inventory-heading" className={`text-sm font-bold ${textTitle}`}>
                  Mevcut Bina Envanteri ve Hak Dağılımı ({existingBuildings.length} Blok)
                </h3>
              </div>
              <p className={`text-xs font-mono tabular-nums ${textMuted}`}>
                {preview.totalExistingFlats} Daire · {preview.totalExistingShops} Dükkan ·{' '}
                {preview.totalExistingArea.toLocaleString('tr-TR')} m²
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (showExistingForm) {
                  handleCancelBuilding();
                } else {
                  setBldgFormError(null);
                  setShowExistingForm(true);
                }
              }}
              className={`min-h-9 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${focusRingClass} ${
                isDark
                  ? 'bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 border-indigo-500/30'
                  : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showExistingForm ? 'Formu Kapat' : 'Mevcut Yapı Ekle'}</span>
            </button>
          </div>

          {existingBuildings.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {existingBuildings.map((b) => (
                <div
                  key={b.id}
                  className={`p-3 rounded-xl border text-xs flex flex-col justify-between gap-2 transition-colors ${
                    editingBuildingId === b.id
                      ? isDark
                        ? 'bg-indigo-500/15 border-indigo-400'
                        : 'bg-indigo-50/60 border-indigo-400'
                      : isDark
                      ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
                      : isGray
                      ? 'bg-white border-slate-300 hover:border-slate-400'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className={`font-bold text-xs truncate ${textTitle}`}>{b.name}</div>
                      <div className={`text-xs font-mono tabular-nums mt-0.5 ${textMuted}`}>
                        Z+{Math.max(0, (b.floorCount || 1) - 1)} Kat · {b.flatCount} Daire (
                        {b.avgFlatArea || 80} m²)
                        {b.hasShop &&
                          ` · ${b.shopCount || 1} Dükkan (${
                            b.shopLocation === 'both'
                              ? 'Zemin+Bodrum'
                              : b.shopLocation === 'basement'
                              ? 'Bodrum'
                              : 'Zemin'
                          }, ${b.avgShopArea || 60} m²)`}
                      </div>
                      <div className={`text-[11px] tabular-nums mt-0.5 ${textMuted}`}>
                        Taban: {b.baseArea || 140} m² · Arsa Payı: {b.landShareNumerator || 50}/
                        {b.landShareDenominator || 100}
                        {b.note ? ` · ${b.note}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditBuilding(b)}
                        aria-label={`${b.name} yapısını düzenle`}
                        className={`min-h-9 min-w-9 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${focusRingClass} ${
                          isDark
                            ? 'text-slate-400 hover:text-indigo-300 hover:bg-slate-800'
                            : 'text-slate-500 hover:text-indigo-600 hover:bg-slate-100'
                        }`}
                        title="Düzenle"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteBuilding(b)}
                        aria-label={`${b.name} yapısını sil`}
                        className={`min-h-9 min-w-9 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${focusRingClass} ${
                          isDark
                            ? 'text-slate-400 hover:text-rose-300 hover:bg-slate-800'
                            : 'text-slate-500 hover:text-rose-600 hover:bg-slate-100'
                        }`}
                        title="Sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div
              className={`text-xs py-3 px-3 text-center rounded-xl border border-dashed ${
                isDark
                  ? 'text-slate-400 bg-slate-900/50 border-slate-700'
                  : isGray
                  ? 'text-slate-600 bg-white border-slate-300'
                  : 'text-slate-500 bg-white/60 border-slate-300'
              }`}
            >
              Henüz mevcut bina tanımlanmadı. Hak dağılım dengesini ve Fatih I-43 müktesep kat kıyasını hesaplamak için{' '}
              <strong>&ldquo;Mevcut Yapı Ekle&rdquo;</strong> butonunu kullanabilirsiniz.
            </div>
          )}

          {showExistingForm && (
            <div
              className={`p-3.5 rounded-xl border space-y-3 ${
                isDark ? 'bg-slate-900 border-indigo-500/40' : 'bg-white border-indigo-200'
              }`}
            >
              <div
                className={`flex items-center justify-between text-xs font-bold border-b pb-2 ${dividerClass} ${textTitle}`}
              >
                <span>
                  {editingBuildingId ? 'Mevcut Yapıyı Düzenle' : 'Yeni Mevcut Yapı Tanımla'}
                </span>
                <button
                  type="button"
                  onClick={handleCancelBuilding}
                  aria-label="Formu kapat"
                  className={`min-h-9 min-w-9 flex items-center justify-center rounded-lg cursor-pointer ${focusRingClass} ${
                    isDark
                      ? 'text-slate-400 hover:bg-slate-800'
                      : 'text-slate-500 hover:bg-slate-100'
                  }`}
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
                  <label
                    htmlFor="existingBldgName"
                    className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                  >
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
                    placeholder="Örn: A Blok (Eski Yapı)"
                    className={`w-full min-h-9 text-xs px-2.5 py-1.5 rounded-lg border ${smallInputBg}`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="existingBldgFloors"
                    className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                  >
                    Kat Sayısı
                  </label>
                  <input
                    id="existingBldgFloors"
                    type="number"
                    min={1}
                    max={50}
                    value={bldgFloorsStr}
                    onChange={(e) => setBldgFloorsStr(e.target.value)}
                    className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${smallInputBg}`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="existingBldgFlats"
                    className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                  >
                    Daire Sayısı
                  </label>
                  <input
                    id="existingBldgFlats"
                    type="number"
                    min={0}
                    max={500}
                    value={bldgFlatsStr}
                    onChange={(e) => setBldgFlatsStr(e.target.value)}
                    className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${smallInputBg}`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="existingBldgAvgFlat"
                    className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                  >
                    Ort. Daire m²
                  </label>
                  <input
                    id="existingBldgAvgFlat"
                    type="number"
                    min={15}
                    max={500}
                    value={bldgAvgFlatAreaStr}
                    onChange={(e) => setBldgAvgFlatAreaStr(e.target.value)}
                    className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${smallInputBg}`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="existingBldgBaseArea"
                    className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                  >
                    Taban m²
                  </label>
                  <input
                    id="existingBldgBaseArea"
                    type="number"
                    min={10}
                    max={5000}
                    value={bldgBaseAreaStr}
                    onChange={(e) => setBldgBaseAreaStr(e.target.value)}
                    className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${smallInputBg}`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="existingBldgShareNum"
                    className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                  >
                    Arsa Payı (Pay)
                  </label>
                  <input
                    id="existingBldgShareNum"
                    type="number"
                    min={0}
                    value={bldgLandShareNumStr}
                    onChange={(e) => setBldgLandShareNumStr(e.target.value)}
                    className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${smallInputBg}`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="existingBldgShareDenom"
                    className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                  >
                    Arsa Payı (Payda)
                  </label>
                  <input
                    id="existingBldgShareDenom"
                    type="number"
                    min={1}
                    value={bldgLandShareDenomStr}
                    onChange={(e) => setBldgLandShareDenomStr(e.target.value)}
                    className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${smallInputBg}`}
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
                  <label
                    htmlFor="bldgHasShopCheck"
                    className={`text-xs font-semibold cursor-pointer ${textTitle}`}
                  >
                    Dükkan / Ticari Var mı?
                  </label>
                </div>

                {bldgHasShop && (
                  <>
                    <div>
                      <label
                        htmlFor="existingBldgShopCount"
                        className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                      >
                        Dükkan Adedi
                      </label>
                      <input
                        id="existingBldgShopCount"
                        type="number"
                        min={1}
                        max={50}
                        value={bldgShopCountStr}
                        onChange={(e) => setBldgShopCountStr(e.target.value)}
                        className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${smallInputBg}`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="existingBldgShopLocation"
                        className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                      >
                        Dükkan Konumu
                      </label>
                      <select
                        id="existingBldgShopLocation"
                        value={bldgShopLocation}
                        onChange={(e) => setBldgShopLocation(e.target.value as ShopLocation)}
                        className={`w-full min-h-9 text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${smallInputBg}`}
                      >
                        <option value="ground">Zemin</option>
                        <option value="basement">Bodrum</option>
                        <option value="both">Zemin + Bodrum</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="existingBldgAvgShopArea"
                        className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                      >
                        Ort. Dükkan m²
                      </label>
                      <input
                        id="existingBldgAvgShopArea"
                        type="number"
                        min={10}
                        max={1000}
                        value={bldgAvgShopAreaStr}
                        onChange={(e) => setBldgAvgShopAreaStr(e.target.value)}
                        className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${smallInputBg}`}
                      />
                    </div>
                  </>
                )}

                <div className="col-span-2">
                  <label
                    htmlFor="existingBldgNote"
                    className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                  >
                    Açıklama / Not
                  </label>
                  <input
                    id="existingBldgNote"
                    type="text"
                    value={bldgNote}
                    onChange={(e) => setBldgNote(e.target.value)}
                    placeholder="Örn: 1988 yapımı ruhsatlı riskli bina"
                    className={`w-full min-h-9 text-xs px-2.5 py-1.5 rounded-lg border ${smallInputBg}`}
                  />
                </div>
              </div>

              <div className={`flex justify-end gap-2 pt-2 border-t ${dividerClass}`}>
                <button
                  type="button"
                  onClick={handleCancelBuilding}
                  className={`min-h-9 px-3.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${focusRingClass} ${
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
                  className={`min-h-9 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer ${focusRingClass}`}
                >
                  {editingBuildingId ? 'Değişiklikleri Güncelle' : 'Binayı Listeye Ekle'}
                </button>
              </div>
            </div>
          )}

          {/* Hak Dağılımı Dengeleme Şeridi */}
          <div
            className={`p-3 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs tabular-nums ${cardSurface}`}
          >
            <div className="flex items-center gap-2">
              <Scale
                className={`w-4 h-4 shrink-0 ${
                  isDark ? 'text-indigo-400' : 'text-indigo-600'
                }`}
              />
              <span className={`font-semibold ${textTitle}`}>
                Mevcut ({preview.totalExistingFlats} Konut + {preview.totalExistingShops} Ticari) →
                Yeni Planlanan ({plannedKonutCount} Konut + {plannedShopCount} Dükkan
                {plannedBasementShopCount > 0
                  ? ` + ${plannedBasementShopCount} Bodrum İş Yeri`
                  : ''}
                )
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono font-bold">
              <span
                className={`px-2 py-0.5 rounded-md text-xs ${
                  preview.totalUnitDifference >= 0
                    ? isDark
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-emerald-100 text-emerald-800'
                    : isDark
                    ? 'bg-rose-500/15 text-rose-300'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                Fark:{' '}
                {preview.totalUnitDifference >= 0
                  ? `+${preview.totalUnitDifference}`
                  : preview.totalUnitDifference}{' '}
                Bölüm
              </span>
              {params.projectModel === 'contractorShare' && (
                <span className={`text-xs font-sans font-medium ${textMuted}`}>
                  (Müteahhit Payı: ~%{params.contractorShareRate ?? 50})
                </span>
              )}
            </div>
          </div>
        </section>

        {/* 4. Bölüm: İsteğe Bağlı Özel Birim m² Fiyatları (focusFieldId erişimi için DOM'da açık tutulur) */}
        <section
          aria-labelledby="stage2-offer-prices"
          className={`space-y-3 rounded-xl border p-4 ${subSurface}`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="stage2-offer-prices" className={`text-sm font-bold ${textTitle}`}>
              Teklife Yansıyacak Özel Birim m² Fiyatları (İsteğe Bağlı)
            </h3>
            <span className={`text-[11px] ${textMuted}`}>
              Boş bırakıldığında 7. Aşama maliyet hesabı otomatik kullanılır.
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label
              htmlFor="stage2OfferUnitPriceInput"
              className={`space-y-1 text-xs font-semibold ${textTitle}`}
            >
              <span className="block">Konut (TL/m²)</span>
              <input
                id="stage2OfferUnitPriceInput"
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={params.manualFlatUnitPrice || ''}
                onChange={(e) =>
                  onChangeParams({
                    manualFlatUnitPrice: parseOptionalPositiveNumber(e.target.value),
                  })
                }
                placeholder="Otomatik hesaplanan fiyat"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </label>
            <label
              htmlFor="stage2ShopOfferUnitPriceInput"
              className={`space-y-1 text-xs font-semibold ${textTitle}`}
            >
              <span className="block">Dükkân (TL/m²)</span>
              <input
                id="stage2ShopOfferUnitPriceInput"
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={params.manualShopUnitPrice || ''}
                onChange={(e) =>
                  onChangeParams({
                    manualShopUnitPrice: parseOptionalPositiveNumber(e.target.value),
                  })
                }
                placeholder="Konut fiyatıyla aynı"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </label>
          </div>
        </section>
      </div>

      {parkingAndAuditSlot}

      {/* Karşı Taraf Perspektifi: Malik & Müşteri İçin Şeffaf Arsa ve İmar Özeti */}
      <section
        aria-labelledby="stage2-recipient-preview-heading"
        className={`${bgCard} rounded-2xl p-5 sm:p-6 border space-y-4`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileCheck2
              className={`w-4 h-4 ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`}
            />
            <h3
              id="stage2-recipient-preview-heading"
              className={`text-sm font-bold ${textTitle}`}
            >
              Karşı Taraf Çıktı Özeti (Malik &amp; Müşteri Görünümü)
            </h3>
          </div>
          <span className={`text-xs flex items-center gap-1 ${textMuted}`}>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Sadece fiziksel imar ve hak verileri yansıtılır</span>
          </span>
        </div>

        <dl
          className={`divide-y rounded-xl border ${subSurface} ${
            isDark
              ? 'divide-slate-800'
              : isGray
              ? 'divide-slate-300'
              : 'divide-slate-200/80'
          }`}
        >
          <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 text-xs">
            <dt className={`font-semibold ${textMuted}`}>Parsel ve İmar Özeti</dt>
            <dd className={`font-semibold tabular-nums ${textTitle}`}>
              {preview.recipientLandSummary}
            </dd>
          </div>
          <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 text-xs">
            <dt className={`font-semibold ${textMuted}`}>Bağımsız Bölüm Dengesi</dt>
            <dd className={`font-medium tabular-nums ${textBody}`}>
              {existingBuildings.length > 0
                ? `Mevcut ${preview.totalExistingUnits} bağımsız bölüm (${preview.totalExistingFlats} konut + ${preview.totalExistingShops} ticari) → Yeni planlanan ${preview.newTotalUnits} bağımsız bölüm (${preview.totalUnitDifference >= 0 ? `+${preview.totalUnitDifference}` : preview.totalUnitDifference} net bölüm farkı).`
                : `Yeni projede toplam ${preview.newTotalUnits} bağımsız bölüm (${plannedKonutCount} konut${plannedShopCount + plannedBasementShopCount > 0 ? ` + ${plannedShopCount + plannedBasementShopCount} ticari` : ''}) planlanmaktadır.`}
            </dd>
          </div>
          <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 text-xs">
            <dt className={`font-semibold ${textMuted}`}>Otopark ve Mevzuat Esası</dt>
            <dd className={`leading-relaxed ${textBody}`}>
              {preview.recipientParkingAndZoningNote}
            </dd>
          </div>
        </dl>
      </section>

      {/* Aşama Alt Geçiş Çubuğu */}
      <div
        className={`${bgCard} rounded-2xl px-5 py-3.5 border flex flex-wrap items-center justify-between gap-3`}
      >
        <button
          type="button"
          onClick={() => onGoToStage(2)}
          className={`min-h-10 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer ${focusRingClass} ${
            isDark
              ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              : isGray
              ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>2. Aşama: Mimari Tasarım</span>
        </button>

        <button
          type="button"
          onClick={() => onGoToStage(4)}
          className={`min-h-10 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer shrink-0 ${focusRingClass}`}
        >
          <span>4. Aşama: Malik Paylaşımı</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
