import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Home,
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
import { LiveBuildingSectionSvg } from './LiveBuildingSectionSvg';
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

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Ana Düzen: Sol Tek Veri Giriş Balonu + Sağ Sabit (Sticky) Canlı Bina Kesiti */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Sol: Tüm Mimari Veri Girişleri Tek Balonda */}
        <div className={`lg:col-span-5 ${bgCard} rounded-2xl p-5 sm:p-6 border space-y-5`}>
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

          {/* 1. Temel Yapı & Daire Girdileri */}
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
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
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
              <div className={`px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2.5 ${subSurface}`}>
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
                      className={`w-15 min-h-8 rounded-lg border px-2 py-1 text-xs font-mono font-bold tabular-nums text-right ${inputBg}`}
                    />
                    <span className={`text-[11px] font-semibold ${textMuted}`}>m</span>
                  </div>
                )}
              </div>

              <div
                id="stage3ElevatorGroup"
                tabIndex={-1}
                className={`px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2.5 outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 ${subSurface}`}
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

          {/* 2. Bodrum Kat */}
          <div
            id="stage3BasementCard"
            tabIndex={-1}
            className={`pt-4 border-t ${dividerClass} space-y-3 outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 rounded-lg`}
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

          {/* 3. Zemin Dükkân (Tek Net Bodrum-Dükkân Bağıntı Kontrolü) */}
          <div className={`pt-4 border-t ${dividerClass} space-y-3`}>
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

          {/* 4. Çatı ve Çatı Arası */}
          <div className={`pt-4 border-t ${dividerClass} space-y-3`}>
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

          {/* 5. Konsol Çıkma */}
          <div
            id="stage3CantileverCard"
            tabIndex={-1}
            className={`pt-4 border-t ${dividerClass} space-y-3 outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 rounded-lg`}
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

        {/* Sağ: Veri Girerken Görünümde Kalan (Sticky) Canlı Mimari Kesit & 2D Kat Planı */}
        <div className={`lg:col-span-7 lg:sticky lg:top-5 self-start ${bgCard} rounded-2xl p-3 sm:p-4 border`}>
          <LiveBuildingSectionSvg
            params={params}
            results={results}
            groupedFlats={groupedFlats}
            hasBasement={hasBasement}
            basementCount={basementCount}
            hasShop={hasShop}
            hasBasementAnnex={hasBasementAnnex}
            totalUnitsDisplay={totalUnitsDisplay}
            theme={theme}
          />
        </div>
      </div>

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
