import { ArchitecturalModelDetails } from './ArchitecturalModelDetails';
import React,{ useState,useEffect,useRef } from 'react';
import {
Sliders,
ArrowRight,
CheckCircle2,
Eye,
Info,
AlertTriangle,
} from 'lucide-react';
import { BuildingModelParams,ProjectParams,AppTheme } from '../types';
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

  // 3-theme architectural design tokens
  const cardBg = isDark
    ? 'bg-slate-900 border-slate-800'
    : isGray
      ? 'bg-white border-stone-300'
      : 'bg-white border-stone-200/90 arch-card';
  const subCardBg = isDark
    ? 'bg-slate-950/60 border-slate-800 text-slate-100'
    : isGray
      ? 'bg-stone-50 border-stone-300 text-zinc-800'
      : 'bg-stone-50/75 border-stone-200/80 text-zinc-800';
  const sectionBg = isDark
    ? 'bg-slate-950/60 border-slate-800 text-slate-200'
    : isGray
      ? 'bg-stone-50 border-stone-300 text-zinc-800'
      : 'bg-stone-50/60 border-stone-200/80 text-zinc-800';
  const borderSubtle = isDark ? 'border-slate-800' : isGray ? 'border-stone-300' : 'border-stone-200/80';
  const textMuted = isDark ? 'text-slate-400' : 'text-stone-500';
  const textTitle = isDark ? 'text-slate-100' : 'text-zinc-900';
  const labelText = isDark ? 'text-slate-300' : 'text-zinc-700';
  const focusRing = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900';
  const appearanceSelectClass = `mt-1 block min-h-9 w-full rounded-xl border px-2.5 text-xs font-semibold ${focusRing} ${
    isDark
      ? 'border-slate-700 bg-slate-950 text-slate-100'
      : 'border-stone-300 bg-white text-zinc-900'
  }`;

  return (
    <div className="space-y-4 animate-fade-in">
      {facadeEditorOpen && (
        <dialog
          ref={facadeDialog}
          onClose={() => setFacadeEditorOpen(false)}
          aria-labelledby="facade-editor-title"
          className={`m-auto h-[95dvh] max-h-none w-[min(96vw,90rem)] max-w-none overflow-hidden rounded-2xl border shadow-xl backdrop:bg-zinc-950/65 ${
            isDark
              ? 'border-slate-700 bg-slate-900 text-slate-100'
              : isGray
                ? 'border-stone-300 bg-stone-100 text-zinc-900'
                : 'border-stone-200 bg-white text-zinc-900'
          }`}
        >
          <div className="flex h-full min-h-0 flex-col">
            <header className={`flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3 ${borderSubtle}`}>
              <h2 id="facade-editor-title" className="text-sm font-bold sm:text-base">
                Cephe ve Giriş Düzenleme
              </h2>
              <button
                type="button"
                autoFocus
                onClick={() => facadeDialog.current?.close()}
                className={`min-h-9 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${focusRing} ${
                  isDark
                    ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                    : 'border-stone-300 bg-white text-zinc-800 hover:bg-stone-50'
                }`}
              >
                Kapat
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
                className={`min-h-0 min-w-0 overflow-y-auto overscroll-contain rounded-xl border p-2 sm:p-3 ${borderSubtle} ${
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
          className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between animate-fade-in ${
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

      {/* Ana 3D Mimari Stüdyo Kartı */}
      <div className={`border rounded-2xl p-4 sm:p-5 space-y-4 ${cardBg}`}>
        <div className={`flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b ${borderSubtle}`}>
          <div className="min-w-0">
            <h2 className={`text-base sm:text-lg font-bold tracking-tight ${textTitle}`}>
              5. 3D Tasarım ve Görselleştirme
            </h2>
            <p className={`text-xs ${textMuted}`}>
              Arsa, kat, çıkma ve çatı verileriyle anlık senkronize 3D kütle ve cephe önizlemesi
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!presentationMode && (
              <button
                type="button"
                onClick={() => setFacadeEditorOpen(true)}
                className={`min-h-9 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${focusRing} ${
                  isDark
                    ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100'
                    : 'border-stone-300 bg-white hover:bg-stone-50 text-zinc-800'
                }`}
              >
                Cephe &amp; Giriş Düzenle
              </button>
            )}

            {/* Teknik Düzenleme vs Müşteri Sunumu */}
            <div role="group" aria-label="3D görüntüleme modu" className={`flex items-center p-1 rounded-xl border ${subCardBg}`}>
              <button
                type="button"
                aria-pressed={!presentationMode}
                onClick={() => setPresentationMode(false)}
                className={`min-h-8 flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${focusRing} ${
                  !presentationMode
                    ? isDark
                      ? 'bg-zinc-100 text-zinc-950 shadow-2xs'
                      : 'bg-zinc-900 text-white shadow-2xs'
                    : isDark
                      ? 'text-slate-400 hover:text-white'
                      : 'text-stone-600 hover:text-zinc-950'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Teknik</span>
              </button>
              <button
                type="button"
                aria-pressed={presentationMode}
                onClick={() => setPresentationMode(true)}
                className={`min-h-8 flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${focusRing} ${
                  presentationMode
                    ? isDark
                      ? 'bg-amber-400 text-zinc-950 shadow-2xs'
                      : 'bg-zinc-900 text-white shadow-2xs'
                    : isDark
                      ? 'text-slate-400 hover:text-white'
                      : 'text-stone-600 hover:text-zinc-950'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Sunum</span>
              </button>
            </div>
          </div>
        </div>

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

        {/* Kompakt Teknik Metrik Şeridi */}
        <dl className={`flex flex-wrap gap-x-5 gap-y-1.5 rounded-xl border px-3.5 py-2.5 text-xs ${subCardBg}`}>
          {[
            ['Kat', modelParams.floorCount],
            ['Taban', `${metrics.footprintArea.toFixed(1)} m²`],
            ['Toplam İnşaat', `${metrics.totalBuiltArea.toFixed(1)} m²`],
            ['Yükseklik', `${metrics.totalHeight.toFixed(1)} m`],
            ['Daire Net', `~${metrics.flatNetArea.toFixed(1)} m²`],
            ['Çekirdek', `${metrics.coreArea.toFixed(1)} m²`],
            ['Bölüm', totalUnitCount],
          ].map(([label, value]) => (
            <div key={String(label)} className="flex items-baseline gap-1.5">
              <dt className={textMuted}>{label}:</dt>
              <dd className={`font-mono font-bold tabular-nums ${textTitle}`}>{value}</dd>
            </div>
          ))}
        </dl>

        {/* Tek Birleşik Görünüm & Cephe Malzeme Kontrol Paneli */}
        <div className={`rounded-2xl border p-4 grid grid-cols-1 lg:grid-cols-12 gap-5 ${sectionBg}`}>
          {/* Sol: Cephe Tarzı, Doku ve Renk Paleti */}
          <section aria-label="Dış görünüm" className="lg:col-span-7 space-y-3">
            <h3 className={`text-xs font-bold uppercase tracking-wider ${textMuted}`}>Cephe Malzemesi &amp; Renk Paleti</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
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

            <div className={`grid gap-2.5 border-t pt-3 sm:grid-cols-[minmax(8rem,1fr)_2.5fr] ${borderSubtle}`}>
              <label className={`min-w-0 text-xs font-semibold ${labelText}`}>
                Hazır palet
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
                      className={`mt-1 block h-9 w-full cursor-pointer rounded-xl border p-1 ${focusRing} ${
                        isDark ? 'border-slate-700 bg-slate-950' : 'border-stone-300 bg-white'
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

          {/* Sağ: Kamera Kesit Modu, Işık ve Katmanlar */}
          <section
            aria-labelledby="model-view-settings"
            className={`lg:col-span-5 space-y-3 lg:pl-5 lg:border-l ${borderSubtle}`}
          >
            <h3 id="model-view-settings" className={`text-xs font-bold uppercase tracking-wider ${textMuted}`}>
              Kesit, Işık &amp; Sahne Katmanları
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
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
            <div className={`space-y-1.5 pt-1 text-xs font-medium ${labelText}`}>
              <label className="flex items-center gap-2 cursor-pointer py-0.5">
                <input
                  type="checkbox"
                  checked={showStreetNames}
                  onChange={(event) => setShowStreetNames(event.currentTarget.checked)}
                  className={`h-4 w-4 rounded ${isDark ? 'accent-amber-400' : 'accent-zinc-900'}`}
                />
                <span>Sokak adlarını göster</span>
              </label>
              {modelParams.interiorCutMode && modelParams.interiorCutMode !== 'solid' && (
                <label className="flex items-center gap-2 cursor-pointer py-0.5">
                  <input
                    type="checkbox"
                    checked={modelParams.showFurniture ?? true}
                    onChange={(event) => updateParams({ showFurniture: event.currentTarget.checked })}
                    className={`h-4 w-4 rounded ${isDark ? 'accent-amber-400' : 'accent-zinc-900'}`}
                  />
                  <span>Mobilyaları göster</span>
                </label>
              )}
              {!presentationMode && modelParams.projectModel === 'contractorShare' && (
                <label className="flex items-center gap-2 cursor-pointer py-0.5">
                  <input
                    type="checkbox"
                    checked={!!modelParams.showContractorShare3D}
                    onChange={(event) => updateParams({ showContractorShare3D: event.currentTarget.checked })}
                    className={`h-4 w-4 rounded ${isDark ? 'accent-amber-400' : 'accent-zinc-900'}`}
                  />
                  <span>Malik ve müteahhit paylarını renklendir</span>
                </label>
              )}
            </div>
          </section>
        </div>

        {/* Model Veri Kaynağı Bandı */}
        {!presentationMode && (
          <div
            className={`px-3.5 py-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              footprintExceedsLand
                ? isDark
                  ? 'bg-red-950/40 border-red-800 text-red-200'
                  : 'bg-red-50 border-red-200 text-red-900'
                : subCardBg
            }`}
          >
            <div className="flex items-start sm:items-center gap-2">
              {footprintExceedsLand ? (
                <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${isDark ? 'text-red-400' : 'text-red-600'}`} />
              ) : (
                <Info className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${isDark ? 'text-amber-400' : 'text-zinc-600'}`} />
              )}
              <div className="leading-relaxed">
                <span className="font-bold">Veri Kaynağı: </span>
                <span className="tabular-nums">
                  {Math.round(metrics.footprintArea)} m² taban, {modelParams.floorCount} kat,{' '}
                  {effectiveLandArea > 0 ? `${Math.round(effectiveLandArea)} m² arsa` : 'arsa girilmemiş'}.
                </span>
                {isProportionalFootprint && (
                  <span className={`ml-1 tabular-nums ${textMuted}`}>
                    ({effectiveFootprint.effectiveWidth.toFixed(1)}m × {effectiveFootprint.effectiveDepth.toFixed(1)}m orantılı oturum)
                  </span>
                )}
                {footprintExceedsLand && (
                  <span className={`ml-1 font-bold ${isDark ? 'text-red-300' : 'text-red-700'}`}>
                    Bina taban alanı arsa alanını aşıyor!
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {!presentationMode && (
        <details className={`rounded-2xl border p-4 ${cardBg}`}>
          <summary className={`cursor-pointer text-xs sm:text-sm font-bold ${textTitle} ${focusRing} rounded-md`}>
            Model ve İmar Mevzuatı Denetimi
          </summary>
          <div className="mt-3">
            <ZoningAuditPanel params={zoningAuditParams} theme={theme} defaultExpanded />
          </div>
        </details>
      )}

      {/* Standart Alt Geçiş Çubuğu */}
      {(onNavigateToOwners || onNavigateToArchitecture || onNavigateToSpecification) && (
        <div className={`${cardBg} rounded-2xl px-4 py-3 border flex items-center justify-between gap-3`}>
          <div>
            {(onNavigateToOwners || onNavigateToArchitecture) && (
              <button
                type="button"
                onClick={onNavigateToOwners || onNavigateToArchitecture}
                className={`min-h-10 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${focusRing} ${
                  isDark
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-stone-200 bg-white text-zinc-700 hover:bg-stone-50'
                }`}
              >
                ← {onNavigateToOwners ? '4. Malik & Paylaşım' : '3. Mimari Tasarım'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {onNavigateToSpecification && (
              <button
                type="button"
                onClick={onNavigateToSpecification}
                className={`min-h-10 px-4 py-2 font-bold rounded-xl flex items-center gap-2 text-xs transition-colors cursor-pointer ${focusRing} ${
                  isDark
                    ? 'bg-zinc-100 hover:bg-white text-zinc-950'
                    : 'bg-zinc-900 hover:bg-zinc-800 text-white'
                }`}
              >
                <span>6. Teknik Şartname</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
