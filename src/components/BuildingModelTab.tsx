import { ArchitecturalModelDetails } from './ArchitecturalModelDetails';
import React, { useState, useEffect, useRef } from 'react';
import {
  Sliders,
  ArrowRight,
  CheckCircle2,
  Eye,
  Info,
  AlertTriangle,
} from 'lucide-react';
import { BuildingModelParams, ProjectParams, AppTheme } from '../types';
import { saveProjectScopedOffer3DPreview } from '../utils/workflowConsistencyUtils';
import { getEffectiveModelUnitCount } from '../utils/cfoAndReportHelpers';
import {
  DEFAULT_BUILDING_PARAMS,
  calculateBuildingMetrics,
  WALL_COLOR_PRESETS,
  ROOF_COLOR_PRESETS,
  ACCENT_COLOR_PRESETS,
  FRAME_COLOR_PRESETS,
  FACADE_STYLES,
  getFacadeStyleConfig,
  MATERIAL_FINISH_OPTIONS,
  WALL_PATTERN_OPTIONS,
  ROOF_PATTERN_OPTIONS,
} from '../utils/buildingModelUtils';
import { calculateFootprint } from '../utils/footprintUtils';

import { ThreeBuildingView } from './ThreeBuildingView';
import { ZoningAuditPanel } from './ZoningAuditPanel';

const APPEARANCE_PALETTES = [
  { label: 'Açık & Kiremit', wall: '#f8fafc', roof: '#b91c1c', accent: '#b5734c', frame: '#18181b' },
  { label: 'Antrasit & Çinko', wall: '#22252a', roof: '#1e293b', accent: '#b5734c', frame: '#18181b' },
  { label: 'Bej & Kestane', wall: '#f5efe6', roof: '#451a03', accent: '#8c6239', frame: '#334155' },
  { label: 'Beyaz & Grafit', wall: '#f8fafc', roof: '#0f172a', accent: '#334155', frame: '#18181b' },
  { label: 'Tuğla & Kırmızı', wall: '#9a3412', roof: '#7f1d1d', accent: '#451a03', frame: '#18181b' },
];

interface BuildingModelTabProps {
  params?: BuildingModelParams;
  projectParams?: ProjectParams;
  projectName?: string;
  projectAddress?: string;
  landArea?: number;
  onUpdateParams?: (updates: Partial<BuildingModelParams>) => void;
  onNavigateToArchitecture?: () => void;
  onNavigateToSetup?: () => void;
  onNavigateToSpecification?: () => void;
  onNavigateToOwners?: () => void;
  onNavigateToOffer?: () => void;
  onConsumeOpenFacadeEditor?: () => void;
  theme?: AppTheme;
  openFacadeEditorOnMount?: boolean;
}

export const BuildingModelTab: React.FC<BuildingModelTabProps> = ({
  params: propParams,
  projectParams,
  projectName,
  projectAddress,
  landArea,
  onUpdateParams,
  onNavigateToArchitecture,
  onNavigateToSetup,
  onNavigateToSpecification,
  onNavigateToOwners,
  onNavigateToOffer,
  onConsumeOpenFacadeEditor,
  theme = 'light',
  openFacadeEditorOnMount = false,
}) => {
  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const [lightingMode, setLightingMode] = useState<'day' | 'sunset' | 'night'>('day');
  const [showStreetNames, setShowStreetNames] = useState(true);
  const [facadeEditorOpen, setFacadeEditorOpen] = useState(openFacadeEditorOnMount);
  const [selectedFacadeIndex, setSelectedFacadeIndex] = useState(0);
  const facadeDialog = useRef<HTMLDialogElement>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (openFacadeEditorOnMount) {
      setFacadeEditorOpen(true);
      onConsumeOpenFacadeEditor?.();
    }
  }, [openFacadeEditorOnMount, onConsumeOpenFacadeEditor]);

  useEffect(() => {
    const dialog = facadeDialog.current;
    if (facadeEditorOpen && dialog && !dialog.open) dialog.showModal();
  }, [facadeEditorOpen]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // Building Model Parameters (local state if not provided from parent)
  const [internalModelParams, setInternalModelParams] = useState<BuildingModelParams>(() => {
    try {
      const saved = localStorage.getItem('ab_yapi_building_model');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return DEFAULT_BUILDING_PARAMS;
  });

  const modelParams = propParams || internalModelParams;

  // Teknik Düzenleme vs Müşteri Sunumu Modu
  const [presentationMode, setPresentationMode] = useState<boolean>(false);
  const [syncedFeedback, setSyncedFeedback] = useState<string | null>(null);

  // Auto-sync when propParams change
  useEffect(() => {
    if (propParams) {
      setInternalModelParams((prev) => ({ ...prev, ...propParams }));
    }
  }, [propParams]);

  // Save to local storage on change
  const updateParams = (updates: Partial<BuildingModelParams>) => {
    if (onUpdateParams) {
      onUpdateParams(updates);
    } else {
      setInternalModelParams((prev) => {
        const next = { ...prev, ...updates };
        try {
          localStorage.setItem('ab_yapi_building_model', JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    }
  };

  const metrics = calculateBuildingMetrics(modelParams);
  const effectiveLandArea = landArea ?? projectParams?.landArea ?? 0;
  const effectiveProjectName = projectName ?? projectParams?.projectName ?? '';
  const effectiveProjectAddress = projectAddress ?? projectParams?.projectAddress ?? '';
  const effectiveFootprint = calculateFootprint(modelParams.footprintInputMode || 'directArea', modelParams);
  const isProportionalFootprint =
    !modelParams.footprintInputMode || modelParams.footprintInputMode === 'directArea';
  const footprintExceedsLand =
    effectiveLandArea > 0 && metrics.footprintArea > effectiveLandArea * 1.01;
  const totalUnitCount = getEffectiveModelUnitCount(modelParams, projectParams, metrics.totalFlats);

  // Merge projectParams with modelParams for full zoning/İstanbul I-43 audit coverage
  const zoningAuditParams = {
    ...(projectParams || {}),
    ...modelParams,
    projectName: effectiveProjectName,
    projectAddress: effectiveProjectAddress,
    landArea: effectiveLandArea || projectParams?.landArea,
  };

  const showTimedFeedback = (message: string, durationMs: number) => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setSyncedFeedback(message);
    feedbackTimerRef.current = window.setTimeout(() => {
      setSyncedFeedback(null);
      feedbackTimerRef.current = null;
    }, durationMs);
  };

  // Save 3D view snapshot for OfferTab attachments (project-scoped)
  const handleAttachSnapshotToOffer = (dataUrl: string) => {
    try {
      saveProjectScopedOffer3DPreview({
        url: dataUrl,
        caption: `${effectiveProjectName || '3D Mimari Model'} — 3D Perspektif Görünüm`,
        projectAddress: effectiveProjectAddress,
        projectName: effectiveProjectName,
        updatedAt: new Date().toISOString(),
      });
      showTimedFeedback(
        '3D görsel Teklif eklerine kaydedildi. 8. Aşama (Teklif & Sunum) ekranından müşteri teklifine dahil edebilirsiniz.',
        5000
      );
    } catch {
      showTimedFeedback('3D görsel kaydedilemedi (tarayıcı depolama limiti).', 4000);
    }
  };

  // 3-theme design tokens
  const cardBg = isDark
    ? 'bg-slate-900 border-slate-800 shadow-sm'
    : isGray
      ? 'bg-slate-100 border-slate-300 shadow-sm'
      : 'bg-white border-slate-200 shadow-sm';
  const subCardBg = isDark
    ? 'bg-slate-950/70 border-slate-800 text-slate-100'
    : isGray
      ? 'bg-white/95 border-slate-300 text-slate-800'
      : 'bg-slate-50 border-slate-200 text-slate-800';
  const sectionBg = isDark
    ? 'bg-slate-950/60 border-slate-800 text-slate-200'
    : isGray
      ? 'bg-white border-slate-300 text-slate-800'
      : 'bg-white border-slate-200 text-slate-800';
  const borderSubtle = isDark ? 'border-slate-800' : isGray ? 'border-slate-300' : 'border-slate-200';
  const textMuted = isDark ? 'text-slate-400' : 'text-slate-500';
  const textTitle = isDark ? 'text-slate-100' : 'text-slate-900';
  const labelText = isDark ? 'text-slate-300' : 'text-slate-700';
  const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500';
  const appearanceSelectClass = `mt-1 block min-h-10 w-full rounded-lg border px-2.5 text-sm font-medium ${focusRing} ${
    isDark
      ? 'border-slate-700 bg-slate-900 text-slate-100'
      : 'border-slate-300 bg-white text-slate-900'
  }`;

  return (
    <div className="space-y-6">
      {facadeEditorOpen && (
        <dialog
          ref={facadeDialog}
          onClose={() => setFacadeEditorOpen(false)}
          aria-labelledby="facade-editor-title"
          className={`m-auto h-[95dvh] max-h-none w-[min(96vw,90rem)] max-w-none overflow-hidden rounded-xl border shadow-xl backdrop:bg-slate-900/60 ${
            isDark
              ? 'border-slate-700 bg-slate-900 text-slate-100'
              : isGray
                ? 'border-slate-300 bg-slate-100 text-slate-900'
                : 'border-slate-200 bg-white text-slate-900'
          }`}
        >
          <div className="flex h-full min-h-0 flex-col">
            <header className={`flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2.5 sm:px-4 ${borderSubtle}`}>
              <h2 id="facade-editor-title" className="text-sm font-bold sm:text-base">
                Cephe ve giriş düzenleme
              </h2>
              <button
                type="button"
                autoFocus
                onClick={() => facadeDialog.current?.close()}
                className={`min-h-9 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${focusRing} ${
                  isDark
                    ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                }`}
              >
                Düzenlemeyi kapat
              </button>
            </header>
            <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] gap-2 p-2 sm:gap-3 sm:p-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
              <div className="min-h-0 min-w-0">
                <ThreeBuildingView
                  params={modelParams}
                  theme={theme}
                  compactPreview
                  highlightedFacadeIndex={selectedFacadeIndex}
                  projectName={effectiveProjectName}
                  projectAddress={effectiveProjectAddress}
                  landArea={effectiveLandArea}
                  sceneAppearance={{ lightingMode, showStreetNames, onLightingChange: setLightingMode }}
                />
              </div>
              <div
                role="region"
                aria-label="Cephe ve giriş ayarları"
                tabIndex={0}
                className={`min-h-0 min-w-0 overflow-y-auto overscroll-contain rounded-lg border p-2 sm:p-3 ${borderSubtle} ${
                  isDark ? 'bg-slate-950/60' : 'bg-white'
                }`}
              >
                <ArchitecturalModelDetails
                  modelParams={modelParams}
                  updateParams={updateParams}
                  compact
                  theme={theme}
                  selectedFacadeIndex={selectedFacadeIndex}
                  onSelectFacade={setSelectedFacadeIndex}
                />
              </div>
            </div>
          </div>
        </dialog>
      )}

      {/* Feedback Toast */}
      {syncedFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`p-4 rounded-2xl border text-xs flex items-center justify-between shadow-sm animate-fade-in ${
            isDark
              ? 'bg-emerald-950/60 border-emerald-800 text-emerald-200'
              : 'bg-emerald-50 border-emerald-300 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
            <span className="font-semibold">{syncedFeedback}</span>
          </div>
        </div>
      )}

      {/* Main Content Layout: Stacked Layout (3D Visualizer Top, Input Cards Below) */}
      <div className="space-y-6">
        {/* TOP SECTION: 3D Model Canvas */}
        <div className="space-y-4">
          <div className={`border rounded-2xl p-3 sm:p-4 ${cardBg}`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className={`text-sm font-bold ${textTitle}`}>3D Mimari Model Önizleme</h2>
                <p className={`text-xs ${textMuted}`}>
                  2. ve 3. aşama verileriyle anlık senkronize kütle, cephe ve kat görünümü
                </p>
              </div>
              {/* Teknik Düzenleme vs Müşteri Sunumu */}
              <div role="group" aria-label="3D görüntüleme modu" className={`flex items-center p-1 rounded-xl border ${subCardBg}`}>
                <button
                  type="button"
                  aria-pressed={!presentationMode}
                  onClick={() => setPresentationMode(false)}
                  className={`min-h-9 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${focusRing} ${
                    !presentationMode
                      ? isDark
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-900 text-white shadow-xs'
                      : isDark
                        ? 'text-slate-300 hover:text-white'
                        : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Teknik Düzenleme</span>
                </button>
                <button
                  type="button"
                  aria-pressed={presentationMode}
                  onClick={() => setPresentationMode(true)}
                  className={`min-h-9 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${focusRing} ${
                    presentationMode
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : isDark
                        ? 'text-slate-300 hover:text-white'
                        : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Müşteri Sunumu</span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div className={facadeEditorOpen ? 'hidden' : 'block'}>
                <ThreeBuildingView
                  params={modelParams}
                  theme={theme}
                  presentationMode={presentationMode}
                  sceneAppearance={{ lightingMode, showStreetNames, onLightingChange: setLightingMode }}
                  projectName={effectiveProjectName}
                  projectAddress={effectiveProjectAddress}
                  landArea={effectiveLandArea}
                  onAttachToOffer={handleAttachSnapshotToOffer}
                  surfaceRotation={modelParams.surfaceRotation || 0}
                  buildingRotation={modelParams.surfaceRotation || 0}
                  onUpdateColors={(colors) => updateParams(colors)}
                  onUpdateFacadeStyle={(styleId) => {
                    const style = FACADE_STYLES.find((option) => option.id === styleId);
                    if (style) {
                      updateParams({
                        facadeStyle: style.id,
                        wallColor: style.wallColorHex,
                        accentColor: style.accentColorHex,
                        wallPattern: style.wallPattern,
                      });
                    }
                  }}
                  onUpdateBuildingRotation={(rot) => updateParams({ surfaceRotation: rot, buildingRotation: rot })}
                />
              </div>
              {!presentationMode && (
                <div>
                  <button
                    type="button"
                    onClick={() => setFacadeEditorOpen(true)}
                    className={`min-h-10 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors cursor-pointer ${focusRing}`}
                  >
                    Cephe ve girişi düzenle
                  </button>
                </div>
              )}

              <section aria-label="Dış görünüm" className={`space-y-3 rounded-xl border p-3 sm:p-4 ${sectionBg}`}>
                <h3 className={`text-sm font-bold ${textTitle}`}>Dış görünüm</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <label className={`min-w-0 text-xs font-semibold ${labelText}`}>
                    Cephe tarzı
                    <select
                      className={appearanceSelectClass}
                      value={modelParams.facadeStyle || 'modern'}
                      onChange={(event) => {
                        const style = FACADE_STYLES.find((option) => option.id === event.currentTarget.value);
                        if (style) {
                          updateParams({
                            facadeStyle: style.id,
                            wallColor: style.wallColorHex,
                            accentColor: style.accentColorHex,
                            wallPattern: style.wallPattern,
                          });
                        }
                      }}
                    >
                      {FACADE_STYLES.map((style) => (
                        <option key={style.id} value={style.id}>
                          {style.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  {([
                    ['wallPattern', 'Cephe dokusu', modelParams.wallPattern ?? getFacadeStyleConfig(modelParams.facadeStyle || 'modern').wallPattern, WALL_PATTERN_OPTIONS],
                    ['roofPattern', 'Çatı dokusu', modelParams.roofPattern || 'tiles', ROOF_PATTERN_OPTIONS],
                    ['materialFinish', 'Yüzey bitişi', modelParams.materialFinish || 'satin', MATERIAL_FINISH_OPTIONS],
                  ] as const).map(([field, label, value, options]) => (
                    <label key={field} className={`min-w-0 text-xs font-semibold ${labelText}`}>
                      {label}
                      <select
                        className={appearanceSelectClass}
                        value={value}
                        onChange={(event) => {
                          const option = options.find((item) => item.id === event.currentTarget.value);
                          if (option) updateParams({ [field]: option.id });
                        }}
                      >
                        {options.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                <div className={`grid gap-3 border-t pt-3 sm:grid-cols-[minmax(8rem,1fr)_3fr] ${borderSubtle}`}>
                  <label className={`min-w-0 text-xs font-semibold ${labelText}`}>
                    Renk paleti
                    <select
                      className={appearanceSelectClass}
                      value={
                        APPEARANCE_PALETTES.find(
                          (palette) =>
                            palette.wall === modelParams.wallColor &&
                            palette.roof === modelParams.roofColor &&
                            palette.accent === modelParams.accentColor &&
                            palette.frame === modelParams.frameColor
                        )?.label || ''
                      }
                      onChange={(event) => {
                        const palette = APPEARANCE_PALETTES.find((item) => item.label === event.currentTarget.value);
                        if (palette) {
                          updateParams({
                            wallColor: palette.wall,
                            roofColor: palette.roof,
                            accentColor: palette.accent,
                            frameColor: palette.frame,
                          });
                        }
                      }}
                    >
                      <option value="" disabled>
                        Özel renkler
                      </option>
                      {APPEARANCE_PALETTES.map((palette) => (
                        <option key={palette.label}>{palette.label}</option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {([
                      ['wallColor', 'Duvar', '#f1f5f9', WALL_COLOR_PRESETS],
                      ['roofColor', 'Çatı', '#b91c1c', ROOF_COLOR_PRESETS],
                      ['accentColor', 'Söve', '#b5734c', ACCENT_COLOR_PRESETS],
                      ['frameColor', 'Doğrama', '#18181b', FRAME_COLOR_PRESETS],
                    ] as const).map(([field, label, fallback, presets]) => (
                      <label key={field} className={`min-w-0 text-xs font-semibold ${labelText}`}>
                        {label}
                        <input
                          type="color"
                          list={`appearance-${field}`}
                          value={modelParams[field] || fallback}
                          onChange={(event) => updateParams({ [field]: event.currentTarget.value })}
                          className={`mt-1 block h-10 w-full cursor-pointer rounded-lg border p-1 ${focusRing} ${
                            isDark ? 'border-slate-700 bg-slate-900' : 'border-slate-300 bg-white'
                          }`}
                        />
                        <datalist id={`appearance-${field}`}>
                          {presets.map((preset) => (
                            <option key={preset.id} value={preset.hex} label={preset.name} />
                          ))}
                        </datalist>
                      </label>
                    ))}
                  </div>
                </div>
              </section>
            </div>

            <dl className={`mt-3 flex flex-wrap gap-x-5 gap-y-2 rounded-xl border px-3.5 py-2.5 text-xs ${subCardBg}`}>
              {[
                ['Kat', modelParams.floorCount],
                ['Taban', `${metrics.footprintArea.toFixed(2)} m²`],
                ['Toplam inşaat', `${metrics.totalBuiltArea.toFixed(2)} m²`],
                ['Bina yüksekliği', `${metrics.totalHeight.toFixed(2)} m`],
                ['Daire net alanı', `~${metrics.flatNetArea.toFixed(2)} m²`],
                ['Merdiven ve asansör', `${metrics.coreArea.toFixed(2)} m²`],
                ['Bölüm', totalUnitCount],
              ].map(([label, value]) => (
                <div key={String(label)} className="flex flex-wrap items-baseline gap-1.5">
                  <dt className={textMuted}>{label}</dt>
                  <dd className={`font-semibold tabular-nums ${textTitle}`}>{value}</dd>
                </div>
              ))}
            </dl>

            <section aria-labelledby="model-view-settings" className={`mt-3 space-y-3 rounded-xl border p-4 ${sectionBg}`}>
              <h3 id="model-view-settings" className={`text-sm font-bold ${textTitle}`}>
                Görünüm ve sunum
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={`text-xs font-semibold ${labelText}`}>
                  Model görünümü
                  <select
                    className={appearanceSelectClass}
                    value={modelParams.interiorCutMode || 'solid'}
                    onChange={(event) =>
                      updateParams({
                        interiorCutMode: event.currentTarget.value as BuildingModelParams['interiorCutMode'],
                      })
                    }
                  >
                    <option value="solid">Dış görünüm</option>
                    <option value="xray">Şeffaf iç görünüm</option>
                    <option value="cutaway">Açık kesit</option>
                  </select>
                </label>
                <label className={`text-xs font-semibold ${labelText}`}>
                  Işık
                  <select
                    className={appearanceSelectClass}
                    value={lightingMode}
                    onChange={(event) => setLightingMode(event.currentTarget.value as typeof lightingMode)}
                  >
                    <option value="day">Gündüz</option>
                    <option value="sunset">Gün batımı</option>
                    <option value="night">Gece</option>
                  </select>
                </label>
              </div>
              <div className={`flex flex-wrap gap-x-5 gap-y-2 text-sm ${labelText}`}>
                <label className="min-h-9 flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showStreetNames}
                    onChange={(event) => setShowStreetNames(event.currentTarget.checked)}
                    className="h-4 w-4 rounded accent-indigo-600"
                  />
                  <span>Sokak adlarını göster</span>
                </label>
                {modelParams.interiorCutMode && modelParams.interiorCutMode !== 'solid' && (
                  <label className="min-h-9 flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={modelParams.showFurniture ?? true}
                      onChange={(event) => updateParams({ showFurniture: event.currentTarget.checked })}
                      className="h-4 w-4 rounded accent-indigo-600"
                    />
                    <span>Mobilyaları göster</span>
                  </label>
                )}
                {!presentationMode && modelParams.projectModel === 'contractorShare' && (
                  <label className="min-h-9 flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!modelParams.showContractorShare3D}
                      onChange={(event) => updateParams({ showContractorShare3D: event.currentTarget.checked })}
                      className="h-4 w-4 rounded accent-indigo-600"
                    />
                    <span>Malik ve müteahhit paylarını renklendir</span>
                  </label>
                )}
              </div>
            </section>

            {/* Honest Model Data Source & Assumptions Banner */}
            {!presentationMode && (
              <div
                className={`mt-3 px-3.5 py-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  footprintExceedsLand
                    ? isDark
                      ? 'bg-red-950/40 border-red-800 text-red-200'
                      : 'bg-red-50 border-red-200 text-red-900'
                    : isProportionalFootprint || effectiveLandArea <= 0
                      ? isDark
                        ? 'bg-amber-950/40 border-amber-800/70 text-amber-200'
                        : 'bg-amber-50/70 border-amber-200 text-amber-900'
                      : subCardBg
                }`}
              >
                <div className="flex items-start sm:items-center gap-2">
                  {footprintExceedsLand ? (
                    <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${isDark ? 'text-red-400' : 'text-red-600'}`} />
                  ) : (
                    <Info className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                  )}
                  <div className="leading-relaxed">
                    <span className="font-bold">Model Veri Kaynağı: </span>
                    <span className="tabular-nums">
                      Taban oturumu ({Math.round(metrics.footprintArea)} m²), {modelParams.floorCount} kat ve{' '}
                      {effectiveLandArea > 0 ? `${Math.round(effectiveLandArea)} m² arsa` : 'arsa girilmemiş'} verisi proje formundan alınır.
                    </span>
                    {isProportionalFootprint && (
                      <span className="ml-1 font-medium tabular-nums">
                        Ön/yan cephe ölçüleri ({effectiveFootprint.effectiveWidth.toFixed(1)}m × {effectiveFootprint.effectiveDepth.toFixed(1)}m) taban alanından orantılı türetilmiştir (varsayılan oran).
                      </span>
                    )}
                    {footprintExceedsLand && (
                      <span className={`ml-1 font-bold ${isDark ? 'text-red-300' : 'text-red-700'}`}>
                        Uyarı: Bina taban alanı arsa alanını aşıyor!
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {!presentationMode && (
          <details className={`rounded-xl border p-4 ${cardBg}`}>
            <summary className={`cursor-pointer text-sm font-bold ${textTitle} ${focusRing} rounded-md`}>
              Model ve imar mevzuatı denetimi
            </summary>
            <div className="mt-3">
              <ZoningAuditPanel params={zoningAuditParams} theme={theme} defaultExpanded />
            </div>
          </details>
        )}

        {/* Workflow Adım Geçiş Butonları */}
        <div className={`pt-4 border-t flex flex-wrap items-center justify-between gap-3 ${borderSubtle}`}>
          <div className="flex flex-wrap items-center gap-2">
            {onNavigateToArchitecture && (
              <button
                type="button"
                onClick={onNavigateToArchitecture}
                className={`min-h-10 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${focusRing} ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                }`}
              >
                ← 2. Aşama: Mimari Tasarım
              </button>
            )}
            {onNavigateToSetup && (
              <button
                type="button"
                onClick={onNavigateToSetup}
                className={`min-h-10 px-4 py-2 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer ${focusRing} ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                }`}
              >
                <span>← 3. Aşama: Arsa ve İmar</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5 ml-auto flex-wrap">
            {onNavigateToOwners && (
              <button
                type="button"
                onClick={onNavigateToOwners}
                className={`min-h-10 px-3.5 py-2 border font-bold rounded-xl flex items-center gap-1.5 text-xs transition-colors cursor-pointer ${focusRing} ${
                  isDark
                    ? 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                }`}
              >
                <span>4. Aşama: Malik Paylaşımı</span>
              </button>
            )}
            {onNavigateToOffer && (
              <button
                type="button"
                onClick={onNavigateToOffer}
                className={`min-h-10 px-3.5 py-2 border font-bold rounded-xl flex items-center gap-1.5 text-xs transition-colors cursor-pointer ${focusRing} ${
                  isDark
                    ? 'bg-slate-900 hover:bg-slate-800 text-indigo-300 border-indigo-800'
                    : 'bg-white hover:bg-indigo-50 text-indigo-700 border-indigo-200'
                }`}
              >
                <span>8. Aşama: Teklif & Sözleşme</span>
              </button>
            )}
            {onNavigateToSpecification && (
              <button
                type="button"
                onClick={onNavigateToSpecification}
                className={`min-h-10 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-sm flex items-center gap-2 text-xs sm:text-sm transition-colors cursor-pointer ${focusRing}`}
              >
                <span>6. Aşama: Teknik Şartname & Metraj</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
