import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Image as ImageIcon,
  Layers,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppTheme, CalculationResult, ProjectParams } from '../../types';
import {
  DEFAULT_INFLATION_NOTICE_TEXT,
  DEFAULT_INFLATION_NOTICE_TITLE,
  DEFAULT_INTRO_TEXT,
} from '../../utils/customerOfferBoundary';
import { DUAL_OFFER_NAMING_PRESETS } from '../../utils/dualOfferUtils';
import { AC_PRESET_OPTIONS } from '../../utils/acOptions';
import { OFFER_SCOPE_COST_ITEMS, OfferScopeMode } from '../../utils/offerScope';
import type { Offer3DPreviewRecord } from '../../utils/workflowConsistencyUtils';
import type { WorkbenchIssue } from '../ProjectWorkbench/WorkbenchLiveSummary';

const PLUS_FEATURE_TOGGLE_ITEMS: Array<{
  key: keyof NonNullable<ProjectParams['plusOfferFeatures']>;
  label: string;
}> = [
  { key: 'underfloorHeating', label: 'Sulu Yerden Isıtma' },
  { key: 'acOption', label: 'A++ Inverter Klima' },
  { key: 'waterFiltration', label: 'Merkezi Su Arıtma' },
  { key: 'thermostaticShowerMixer', label: 'Termostatik Duş Bataryası' },
  { key: 'linearShowerDrain', label: 'Lineer Duş Süzgeci' },
  { key: 'bathroomHumidityFan', label: 'Nem Sensörlü Banyo Fanı' },
  { key: 'touchlessKitchenFaucet', label: 'Fotoselli Mutfak Bataryası' },
  { key: 'smartDoorLock', label: 'Akıllı Kapı Kilidi' },
  { key: 'smartHome', label: 'Akıllı Ev & Otomasyon' },
  { key: 'generator', label: 'Otomatik Jeneratör (ATS)' },
  { key: 'porcelainCountertop', label: '12-15mm Porselen Tezgah' },
];

export interface OfferAttachmentImage {
  id: string;
  url: string;
  name: string;
  caption: string;
  projectKey?: string;
}

interface Stage8OfferPreparePanelProps {
  params: ProjectParams;
  results: CalculationResult;
  theme: AppTheme;
  criticalIssues: WorkbenchIssue[];
  uploadedImages: OfferAttachmentImage[];
  saved3DPreview: Offer3DPreviewRecord | null;
  uploadFeedback: string | null;
  onUpdateParam: (key: keyof ProjectParams, val: any) => void;
  onUpdateAllParams: (partial: Partial<ProjectParams>) => void;
  onSelectWorkbenchStage?: (stage: number, focusFieldId?: string) => void;
  onUploadFiles: (files: FileList | null) => void;
  onAttach3DPreview: () => void;
  onUpdateImageCaption: (id: string, caption: string) => void;
  onRemoveImage: (id: string) => void;
}

function fmtTL(val: number): string {
  return `${Math.round(val || 0).toLocaleString('tr-TR')} TL`;
}

export const Stage8OfferPreparePanel: React.FC<Stage8OfferPreparePanelProps> = ({
  params,
  results,
  theme,
  criticalIssues,
  uploadedImages,
  saved3DPreview,
  uploadFeedback,
  onUpdateParam,
  onUpdateAllParams,
  onSelectWorkbenchStage,
  onUploadFiles,
  onAttach3DPreview,
  onUpdateImageCaption,
  onRemoveImage,
}) => {
  const [newClauseText, setNewClauseText] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const surfaceCls = isDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : isGray
    ? 'bg-slate-50 border-slate-300 text-slate-900'
    : 'bg-white border-slate-200 text-slate-900';

  const subSurfaceCls = isDark
    ? 'bg-slate-950/60 border-slate-800'
    : isGray
    ? 'bg-slate-100 border-slate-300'
    : 'bg-slate-50 border-slate-200';

  const dividerCls = isDark ? 'border-slate-800' : isGray ? 'border-slate-300' : 'border-slate-200';
  const headingCls = isDark ? 'text-slate-100' : 'text-slate-900';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-500';
  const labelCls = isDark ? 'text-slate-300' : 'text-slate-700';

  const inputCls = isDark
    ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-indigo-500'
    : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500';

  const linkBtnCls = isDark
    ? 'text-indigo-300 hover:text-indigo-200'
    : 'text-indigo-700 hover:text-indigo-900';

  const isContractorShare = params.projectModel === 'contractorShare';
  const flatResults = results.flatResults || [];
  const contractorUnits = flatResults.filter((f) => f.isContractorShare).length;
  const ownerUnits = Math.max(0, flatResults.length - contractorUnits);
  const totalNetRemaining = flatResults
    .filter((f) => !f.isContractorShare)
    .reduce((acc, f) => acc + (f.netRemainingDebt || 0), 0);
  const paymentPlanType = params.paymentPlanType || 'stages';
  const isDualMode = params.offerPresentationMode === 'dual';

  const stagePays = [
    params.stage1Pay ?? 10,
    params.stage2Pay ?? 25,
    params.stage3Pay ?? 30,
    params.stage4Pay ?? 25,
    params.stage5Pay ?? 10,
  ];
  const stagePaySum = stagePays.reduce((a, b) => a + b, 0);
  const clauses = params.additionalOfferClauses || [];

  const is3DAlreadyAttached = Boolean(
    saved3DPreview && uploadedImages.some((img) => img.url === saved3DPreview.url)
  );

  const handleAddClause = () => {
    const trimmed = newClauseText.trim();
    if (!trimmed) return;
    onUpdateParam('additionalOfferClauses', [...clauses, trimmed]);
    setNewClauseText('');
  };

  const handleRemoveClause = (idx: number) => {
    onUpdateParam(
      'additionalOfferClauses',
      clauses.filter((_, i) => i !== idx)
    );
  };

  const handleUpdateClause = (idx: number, nextVal: string) => {
    const next = clauses.map((c, i) => (i === idx ? nextVal : c));
    onUpdateParam('additionalOfferClauses', next);
  };

  return (
    <div className="space-y-6">
      {/* Eksik Bilgi Uyarısı (Engelleyici Olmayan Tek Satır Yönlendirme) */}
      {criticalIssues.length > 0 && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
            isDark
              ? 'bg-amber-950/30 border-amber-800/70 text-amber-200'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="size-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span className="font-medium">
              Önceki aşamalarda {criticalIssues.length} zorunlu eksiklik var: {criticalIssues[0].message}
            </span>
          </div>
          {onSelectWorkbenchStage && (
            <button
              type="button"
              onClick={() =>
                onSelectWorkbenchStage(criticalIssues[0].stage, criticalIssues[0].focusFieldId)
              }
              className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{criticalIssues[0].stageLabel} ekranına git</span>
              <ArrowUpRight className="size-3.5" />
            </button>
          )}
        </div>
      )}

      {/* 1. Müşteri Teklif Çerçevesi ve Paket Seçimi */}
      <section className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${surfaceCls}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className={`text-xs font-medium ${mutedCls}`}>
              {isContractorShare
                ? 'Arsa Payı Karşılığı Müşteri Paylaşım Çerçevesi'
                : 'Müşteriye Sunulacak Anahtar Teslim Teklif Bedeli'}
            </p>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <p className={`text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight ${headingCls}`}>
                {isContractorShare
                  ? `${ownerUnits} Malik · ${contractorUnits} Müteahhit`
                  : fmtTL(results.grandTotal)}
              </p>
              <span className={`text-xs font-mono tabular-nums ${mutedCls}`}>
                {results.totalArea.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} m² toplam inşaat · {results.finalMonths} ay teslim
              </span>
            </div>
          </div>

          {/* Tek Paket / İkili Paket Seçici */}
          <div
            role="group"
            aria-label="Teklif sunum paketi"
            className={`inline-flex items-center p-1 rounded-xl border ${subSurfaceCls}`}
          >
            {[
              { id: 'single' as const, label: 'Tek Paket Teklif' },
              { id: 'dual' as const, label: 'İkili Karşılaştırmalı' },
            ].map((mode) => {
              const active = (params.offerPresentationMode || 'single') === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onUpdateParam('offerPresentationMode', mode.id)}
                  className={`min-h-9 px-3.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Salt Okunur Özet Şeridi (İç Maliyet / Kâr Kontrolü Yok — 1., 4., 7. Aşamalara Bağlantı) */}
        <dl className={`grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t ${dividerCls} text-xs`}>
          <div className="space-y-1">
            <dt className={mutedCls}>Birim Teklif Fiyatları (1. Aşama)</dt>
            <dd className={`font-mono tabular-nums font-semibold ${headingCls}`}>
              Konut: {fmtTL(params.manualFlatUnitPrice || results.grossCostPerSqM)}/m²
              {params.hasGroundFloorShop && (
                <span className={`block font-normal ${mutedCls}`}>
                  Dükkan: {fmtTL(params.manualShopUnitPrice || params.manualFlatUnitPrice || results.grossCostPerSqM)}/m²
                </span>
              )}
            </dd>
            {onSelectWorkbenchStage && (
              <button
                type="button"
                onClick={() => onSelectWorkbenchStage(1, 'stage2OfferUnitPriceInput')}
                className={`inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer ${linkBtnCls}`}
              >
                <span>1. Aşamada düzenle</span>
                <ArrowUpRight className="size-3" />
              </button>
            )}
          </div>

          <div className="space-y-1">
            <dt className={mutedCls}>Bağımsız Bölüm ve Malikler (4. Aşama)</dt>
            <dd className={`font-mono tabular-nums font-semibold ${headingCls}`}>
              {flatResults.length} Bağımsız Bölüm · {params.landowners?.length || ownerUnits} Malik
              <span className={`block font-normal ${mutedCls}`}>
                {isContractorShare
                  ? `${contractorUnits} müteahhit payı · ${ownerUnits} arsa sahibi`
                  : `Toplam net kalan: ${fmtTL(totalNetRemaining)}`}
              </span>
            </dd>
            {onSelectWorkbenchStage && (
              <button
                type="button"
                onClick={() => onSelectWorkbenchStage(4)}
                className={`inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer ${linkBtnCls}`}
              >
                <span>4. Aşamada düzenle</span>
                <ArrowUpRight className="size-3" />
              </button>
            )}
          </div>

          <div className="space-y-1">
            <dt className={mutedCls}>Teknik Kapsam ve Maliyet (5 &amp; 7. Aşama)</dt>
            <dd className={`font-semibold ${headingCls}`}>
              {results.floorStructure?.shortLabel || `${params.floorCount || 5} Kat`} · {results.finalMonths} Ay Teslim
              <span className={`block font-normal ${mutedCls}`}>
                İç maliyet ve kâr analizi yalnızca 7. aşamadadır
              </span>
            </dd>
            {onSelectWorkbenchStage && (
              <button
                type="button"
                onClick={() => onSelectWorkbenchStage(7)}
                className={`inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer ${linkBtnCls}`}
              >
                <span>7. Aşama maliyetine git</span>
                <ArrowUpRight className="size-3" />
              </button>
            )}
          </div>
        </dl>

        {/* İkili Paket Ayarları (Yalnızca Müşteriye Yansıyan İsimlendirme ve Paket Farkı) */}
        {isDualMode && (
          <div className={`pt-4 border-t ${dividerCls} space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className={`text-sm font-semibold ${headingCls}`}>İkili Karşılaştırmalı Paket Ayarları</h3>
              <span className={`text-xs ${mutedCls}`}>
                Müşteriye Baz ve Plus olmak üzere iki seçenek yan yana sunulur
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="dualPresetSelect" className={`block text-xs font-medium mb-1.5 ${labelCls}`}>
                  Paket Adlandırma Şablonu
                </label>
                <select
                  id="dualPresetSelect"
                  value={params.offerNamingPreset || 'standard_prestij'}
                  onChange={(e) => {
                    const presetId = e.target.value as ProjectParams['offerNamingPreset'];
                    const found = DUAL_OFFER_NAMING_PRESETS.find((p) => p.id === presetId);
                    onUpdateAllParams({
                      offerNamingPreset: presetId,
                      ...(found ? { baseOfferTitle: found.baseTitle, plusOfferTitle: found.plusTitle } : {}),
                    });
                  }}
                  className={`w-full min-h-10 rounded-lg border px-3 text-xs font-medium focus:outline-none ${inputCls}`}
                >
                  {DUAL_OFFER_NAMING_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.baseTitle} / {p.plusTitle}
                    </option>
                  ))}
                  <option value="custom">Özel Paket İsimleri</option>
                </select>
              </div>
              <div>
                <label htmlFor="baseOfferTitleInput" className={`block text-xs font-medium mb-1.5 ${labelCls}`}>
                  1. Seçenek (Baz) Başlığı
                </label>
                <input
                  id="baseOfferTitleInput"
                  type="text"
                  value={params.baseOfferTitle || 'Standart (Baz) Paket'}
                  onChange={(e) => onUpdateAllParams({ offerNamingPreset: 'custom', baseOfferTitle: e.target.value })}
                  className={`w-full min-h-10 rounded-lg border px-3 text-xs focus:outline-none ${inputCls}`}
                />
              </div>
              <div>
                <label htmlFor="plusOfferTitleInput" className={`block text-xs font-medium mb-1.5 ${labelCls}`}>
                  2. Seçenek (Plus) Başlığı
                </label>
                <input
                  id="plusOfferTitleInput"
                  type="text"
                  value={params.plusOfferTitle || 'Prestij Plus Paket'}
                  onChange={(e) => onUpdateAllParams({ offerNamingPreset: 'custom', plusOfferTitle: e.target.value })}
                  className={`w-full min-h-10 rounded-lg border px-3 text-xs focus:outline-none ${inputCls}`}
                />
              </div>
            </div>
            <div className="max-w-xs">
              <label htmlFor="plusDeltaInput" className={`block text-xs font-medium mb-1.5 ${labelCls}`}>
                Daire Başı Plus Paket Fiyat Farkı (TL — Opsiyonel)
              </label>
              <input
                id="plusDeltaInput"
                type="number"
                min={0}
                step={25000}
                value={params.plusOfferCustomFlatDelta ?? ''}
                placeholder="Otomatik hesaplanan paket farkı"
                onChange={(e) => {
                  const val = e.target.value === '' ? undefined : Math.max(0, Number(e.target.value) || 0);
                  onUpdateParam('plusOfferCustomFlatDelta', val);
                }}
                className={`w-full min-h-10 rounded-lg border px-3 text-xs font-mono tabular-nums focus:outline-none ${inputCls}`}
              />
            </div>

            <div className={`pt-3 border-t ${dividerCls} space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${labelCls}`}>
                  Plus Paket İçerik Donanımları ({PLUS_FEATURE_TOGGLE_ITEMS.filter((item) => params.plusOfferFeatures?.[item.key] !== false).length}/{PLUS_FEATURE_TOGGLE_ITEMS.length})
                </span>
                {params.plusOfferFeatures?.acOption !== false && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="plusAcTypeSelect" className={`text-[11px] font-medium ${mutedCls}`}>
                      Plus Klima Seçimi:
                    </label>
                    <select
                      id="plusAcTypeSelect"
                      value={params.plusOfferFeatures?.acType || params.acType || '18k_btu'}
                      onChange={(e) =>
                        onUpdateParam('plusOfferFeatures', {
                          ...(params.plusOfferFeatures || {}),
                          acType: e.target.value as ProjectParams['acType'],
                        })
                      }
                      className={`min-h-8 rounded-md border px-2 text-[11px] font-medium focus:outline-none ${inputCls}`}
                    >
                      {AC_PRESET_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.shortTitle}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {PLUS_FEATURE_TOGGLE_ITEMS.map((item) => {
                  const checked = params.plusOfferFeatures?.[item.key] !== false;
                  return (
                    <label
                      key={item.key}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition-colors ${subSurfaceCls}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          onUpdateParam('plusOfferFeatures', {
                            ...(params.plusOfferFeatures || {}),
                            [item.key]: e.target.checked,
                          })
                        }
                        className="size-4 rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className={labelCls}>{item.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 2. Ödeme Planı, 6306 Destek Modeli ve Sabit Fiyat Taahhüdü */}
      <section className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${surfaceCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className={`text-sm font-semibold ${headingCls}`}>
              Ödeme Planı ve 6306 Kentsel Dönüşüm Destek Modeli
            </h3>
            <p className={`text-xs mt-0.5 ${mutedCls}`}>
              Burada yapılan değişiklikler hem Müşteri Teklifine hem de Resmi Yapım Sözleşmesine anlık yansır.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Ödeme Planı Tipi */}
          <div className="space-y-3">
            <span className={`block text-xs font-semibold ${labelCls}`}>Ödeme Planı Tipi</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { id: 'stages' as const, label: '5 Aşamalı Hakediş' },
                { id: 'installments' as const, label: 'Aylık Eşit Taksit' },
                { id: 'hybrid' as const, label: 'Karma (Hibrit)' },
              ].map((opt) => {
                const active = paymentPlanType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateParam('paymentPlanType', opt.id)}
                    className={`min-h-10 px-3 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : isDark
                        ? 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {paymentPlanType === 'stages' ? (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className={mutedCls}>Fiziki İlerleme Hakediş Oranları (%)</span>
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      stagePaySum === 100
                        ? isDark
                          ? 'text-emerald-400'
                          : 'text-emerald-700'
                        : 'text-rose-600'
                    }`}
                  >
                    Toplam: %{stagePaySum} {stagePaySum === 100 ? '(Uyumlu)' : '(Toplam %100 olmalı)'}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {(
                    [
                      ['stage1Pay', '1. Sözleşme'],
                      ['stage2Pay', '2. Temel'],
                      ['stage3Pay', '3. Kaba'],
                      ['stage4Pay', '4. İnce'],
                      ['stage5Pay', '5. İskân'],
                    ] as const
                  ).map(([field, lbl], idx) => (
                    <div key={field}>
                      <label htmlFor={`offer_${field}`} className={`block text-[11px] mb-1 truncate ${mutedCls}`}>
                        {lbl}
                      </label>
                      <input
                        id={`offer_${field}`}
                        type="number"
                        min={0}
                        max={100}
                        value={stagePays[idx]}
                        onChange={(e) =>
                          onUpdateParam(field, Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                        }
                        className={`w-full min-h-10 rounded-lg border px-2 text-xs font-mono tabular-nums text-center focus:outline-none ${inputCls}`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="pt-1 max-w-xs">
                <label htmlFor="offerInstallmentCount" className={`block text-xs font-medium mb-1.5 ${labelCls}`}>
                  Aylık Taksit Sayısı (Ay)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="offerInstallmentCount"
                    type="number"
                    min={1}
                    max={120}
                    value={params.installmentCount || 12}
                    onChange={(e) =>
                      onUpdateParam('installmentCount', Math.max(1, Math.min(120, Number(e.target.value) || 12)))
                    }
                    className={`w-28 min-h-10 rounded-lg border px-3 text-xs font-mono tabular-nums focus:outline-none ${inputCls}`}
                  />
                  <span className={`text-xs ${mutedCls}`}>
                    {paymentPlanType === 'hybrid'
                      ? 'Peşinat + %25 Kaba + %15 İskân + %60 Taksit'
                      : 'Eşit aylık taksit'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* 6306 Devlet Desteği Modeli */}
          <div className="space-y-3">
            <label htmlFor="offerTransformationStatus" className={`block text-xs font-semibold ${labelCls}`}>
              6306 Kentsel Dönüşüm Destek Kapsamı
            </label>
            <select
              id="offerTransformationStatus"
              value={params.transformationStatus || 'none'}
              onChange={(e) =>
                onUpdateParam('transformationStatus', e.target.value as ProjectParams['transformationStatus'])
              }
              className={`w-full min-h-10 rounded-lg border px-3 text-xs font-medium focus:outline-none ${inputCls}`}
            >
              <option value="none">Öz Kaynaklı / Devlet Desteksiz Yapım</option>
              <option value="currentSupport">Yarısı Bizden (Hibe + Düşük Faizli Kredi)</option>
              <option value="futureSupport2027">2027 Kentsel Dönüşüm Uzun Vadeli Kredi Modeli</option>
            </select>

            {/* Müşteri Belgesi Sabit Fiyat Taahhüt Notu */}
            <div className={`pt-2 border-t ${dividerCls} space-y-2`}>
              <label className="flex items-center gap-2.5 cursor-pointer text-xs font-medium">
                <input
                  type="checkbox"
                  checked={params.showInflationGuaranteeNotice !== false}
                  onChange={(e) => onUpdateParam('showInflationGuaranteeNotice', e.target.checked)}
                  className="size-4 rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
                />
                <span className={labelCls}>Müşteri teklifinde Sabit Fiyat ve Vade Güvencesi notunu göster</span>
              </label>
              {params.showInflationGuaranteeNotice !== false && (
                <div className="space-y-2">
                  <input
                    type="text"
                    aria-label="Sabit fiyat güvencesi başlığı"
                    value={params.customInflationNoticeTitle ?? DEFAULT_INFLATION_NOTICE_TITLE}
                    onChange={(e) => onUpdateParam('customInflationNoticeTitle', e.target.value)}
                    className={`w-full min-h-9 rounded-lg border px-3 text-xs font-medium focus:outline-none ${inputCls}`}
                  />
                  <textarea
                    rows={2}
                    aria-label="Sabit fiyat güvencesi açıklama metni"
                    value={params.customInflationNoticeText ?? DEFAULT_INFLATION_NOTICE_TEXT}
                    onChange={(e) => onUpdateParam('customInflationNoticeText', e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Teklif Ekleri ve 3D Görseller (En fazla 6 görsel) */}
      <section className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${surfaceCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className={`text-sm font-semibold ${headingCls}`}>
              Teklif Görselleri ve 3D Model Ekleri ({uploadedImages.length}/6)
            </h3>
            <p className={`text-xs mt-0.5 ${mutedCls}`}>
              Eklenen görseller müşteri teklif belgesinin görsel ekler sayfasında yüksek çözünürlükle yer alır.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {saved3DPreview && (
              <button
                type="button"
                onClick={onAttach3DPreview}
                disabled={is3DAlreadyAttached || uploadedImages.length >= 6}
                className={`min-h-10 inline-flex items-center gap-2 rounded-lg border px-3.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  isDark
                    ? 'border-indigo-700 bg-indigo-950/60 text-indigo-200 hover:bg-indigo-900/60'
                    : 'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                }`}
              >
                <Layers className="size-4 shrink-0" />
                <span>{is3DAlreadyAttached ? '3D Model Teklife Eklendi' : '5. Aşama 3D Görselini Ekle'}</span>
              </button>
            )}

            <label
              className={`min-h-10 inline-flex items-center gap-2 rounded-lg border px-3.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                uploadedImages.length >= 6 ? 'opacity-50 pointer-events-none' : ''
              } ${
                isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Upload className="size-4 shrink-0" />
              <span>Görsel Yükle</span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(e) => {
                  onUploadFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>

        {uploadFeedback && (
          <p role="status" className={`text-xs font-medium ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
            {uploadFeedback}
          </p>
        )}

        {uploadedImages.length === 0 ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              onUploadFiles(e.dataTransfer.files);
            }}
            className={`rounded-xl border border-dashed p-6 text-center transition-colors ${
              dragActive
                ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/20'
                : dividerCls
            }`}
          >
            <ImageIcon className={`size-6 mx-auto mb-2 ${mutedCls}`} aria-hidden="true" />
            <p className={`text-xs font-medium ${headingCls}`}>
              Henüz teklif görseli eklenmedi
            </p>
            <p className={`text-xs mt-1 ${mutedCls}`}>
              Kat planı, cephe perspektifi veya saha fotoğrafını buraya sürükleyip bırakabilir ya da 5. aşamadan 3D görünüm ekleyebilirsiniz.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {uploadedImages.map((img) => (
              <div key={img.id} className={`rounded-xl border overflow-hidden ${subSurfaceCls}`}>
                <div className="aspect-[16/10] bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <img
                    src={img.url}
                    alt={img.caption || img.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-2.5 flex items-center gap-2">
                  <input
                    type="text"
                    value={img.caption}
                    onChange={(e) => onUpdateImageCaption(img.id, e.target.value)}
                    aria-label="Görsel açıklaması"
                    placeholder="Görsel başlığı..."
                    className={`flex-1 min-w-0 min-h-9 rounded-md border px-2.5 text-xs focus:outline-none ${inputCls}`}
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveImage(img.id)}
                    aria-label="Görseli kaldır"
                    className="min-h-9 min-w-9 grid place-items-center rounded-md text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Sunum Sayfası, Müşteri Notları ve Teklif Ek Maddeleri */}
      <section className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${surfaceCls}`}>
        <div>
          <h3 className={`text-sm font-semibold ${headingCls}`}>
            Sunum Sayfası ve Teklif Ek Maddeleri
          </h3>
          <p className={`text-xs mt-0.5 ${mutedCls}`}>
            Müşteri teklif kapağına önsöz metni, firma tanıtım sayfası ve projeye özel ek teklif maddeleri ekleyin.
          </p>
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-2.5 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={params.showIntroPresentation !== false}
              onChange={(e) => onUpdateParam('showIntroPresentation', e.target.checked)}
              className="size-4 rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
            />
            <span className={labelCls}>Sunum ve Önsöz Sayfası Dahil Et</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={params.showCompanyHistory !== false}
              onChange={(e) => onUpdateParam('showCompanyHistory', e.target.checked)}
              className="size-4 rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
            />
            <span className={labelCls}>Kurumsal Profil ve Referanslar Sayfası Dahil Et</span>
          </label>
        </div>

        {params.showIntroPresentation !== false && (
          <div>
            <label htmlFor="offerIntroTextarea" className={`block text-xs font-medium mb-1.5 ${labelCls}`}>
              Sunum Önsöz Metni (Müşteriye Açık)
            </label>
            <textarea
              id="offerIntroTextarea"
              rows={3}
              value={params.introExplanation ?? DEFAULT_INTRO_TEXT}
              onChange={(e) => onUpdateParam('introExplanation', e.target.value)}
              className={`w-full rounded-lg border px-3 py-2 text-xs leading-relaxed focus:outline-none ${inputCls}`}
            />
          </div>
        )}

        {/* Teklif Ek Maddeleri */}
        <div className={`pt-4 border-t ${dividerCls} space-y-3`}>
          <span className={`block text-xs font-semibold ${labelCls}`}>
            Teklif Ek Maddeleri ({clauses.length})
          </span>

          {clauses.length > 0 && (
            <ul className="space-y-2">
              {clauses.map((clause, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className={`pt-2.5 text-xs font-mono tabular-nums shrink-0 ${mutedCls}`}>
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    value={clause}
                    onChange={(e) => handleUpdateClause(idx, e.target.value)}
                    aria-label={`${idx + 1}. teklif ek maddesi`}
                    className={`flex-1 min-h-10 rounded-lg border px-3 text-xs focus:outline-none ${inputCls}`}
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveClause(idx)}
                    aria-label={`${idx + 1}. maddeyi sil`}
                    className="min-h-10 min-w-10 grid place-items-center rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newClauseText}
              onChange={(e) => setNewClauseText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddClause();
                }
              }}
              placeholder="Örn: Daire giriş kapıları 1. sınıf monoblok kilitli çelik kapı olacaktır..."
              aria-label="Yeni teklif ek maddesi"
              className={`flex-1 min-h-10 rounded-lg border px-3 text-xs focus:outline-none ${inputCls}`}
            />
            <button
              type="button"
              onClick={handleAddClause}
              disabled={!newClauseText.trim()}
              className="min-h-10 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 px-4 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Plus className="size-4" />
              <span>Madde Ekle</span>
            </button>
          </div>
        </div>
      </section>

      {/* 5. Zorunlu Gider Kapsamı, Marka Tercihleri ve Belge Bölüm Görünürlüğü */}
      <section className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${surfaceCls}`}>
        <div>
          <h3 className={`text-sm font-semibold ${headingCls}`}>
            Zorunlu Gider Kapsamı, Marka Listesi ve Belge Bölümleri
          </h3>
          <p className={`text-xs mt-0.5 ${mutedCls}`}>
            Resmî harç/gider sorumluluklarını, projeye özel marka listesini ve teklif çıktısında görünecek bölümleri seçin.
          </p>
        </div>

        {/* Zorunlu Giderlerin Teklif Kapsamı */}
        <div className="space-y-2.5">
          <span className={`block text-xs font-semibold ${labelCls}`}>Zorunlu Giderlerin Teklif Kapsamı</span>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {OFFER_SCOPE_COST_ITEMS.map((item) => {
              const currentMode: OfferScopeMode =
                item.id === 'parking'
                  ? params.parkingFeeMode === 'included'
                    ? 'included'
                    : params.parkingFeeMode === 'excluded'
                    ? 'excluded'
                    : 'unspecified'
                  : (params.offerCostCoverage?.[item.id] || 'unspecified');

              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${subSurfaceCls}`}
                >
                  <label htmlFor={`scope_${item.id}`} className={`font-medium truncate ${labelCls}`}>
                    {item.label}
                  </label>
                  <select
                    id={`scope_${item.id}`}
                    value={currentMode}
                    onChange={(e) => {
                      const mode = e.target.value as OfferScopeMode;
                      if (item.id === 'parking') {
                        onUpdateParam(
                          'parkingFeeMode',
                          mode === 'included' ? 'included' : mode === 'excluded' ? 'excluded' : 'none'
                        );
                      } else {
                        onUpdateParam('offerCostCoverage', {
                          ...(params.offerCostCoverage || {}),
                          [item.id]: mode,
                        });
                      }
                    }}
                    className={`min-h-8 rounded-md border px-2 text-xs font-medium shrink-0 focus:outline-none ${inputCls}`}
                  >
                    <option value="unspecified">Belirtilmedi</option>
                    <option value="included">Teklife Dahil</option>
                    <option value="excluded">Teklif Dışında</option>
                  </select>
                </div>
              );
            })}
          </div>
        </div>

        {/* Projeye Özel Marka ve Ürün Listesi */}
        <div className={`pt-4 border-t ${dividerCls} space-y-2.5`}>
          <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold">
            <input
              type="checkbox"
              checked={params.showProjectBrands === true}
              onChange={(e) => onUpdateParam('showProjectBrands', e.target.checked)}
              className="size-4 rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
            />
            <span className={labelCls}>Teklif belgesinde projeye özel marka ve malzeme listesini göster</span>
          </label>
          {params.showProjectBrands === true && (
            <textarea
              rows={3}
              aria-label="Projede kullanılacak marka ve ürünler"
              value={params.projectBrandsText || ''}
              onChange={(e) => onUpdateParam('projectBrandsText', e.target.value)}
              placeholder="Örn: Asansör: Kone/Schindler, PVC Doğrama: Rehau/Winsa, Bataryalar: Artema/E.C.A., Vitrifiye: VitrA..."
              className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
            />
          )}
        </div>

        {/* Müşteri Teklifi Bölüm Görünürlüğü */}
        <div className={`pt-4 border-t ${dividerCls} space-y-2.5`}>
          <span className={`block text-xs font-semibold ${labelCls}`}>Teklif Belgesinde Gösterilecek Bölümler</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
            {(
              [
                ['showProposalHeader', 'Teklif Başlığı ve Geçerlilik Künyesi'],
                ['showVisionCards', 'Proje Vizyon ve Değer Kartları'],
                ['showTechnicalSummary', '1. Proje Künyesi ve Bina Özellikleri'],
                ['showQualityStandards', '3. Yapısal Kalite ve Standartlar'],
                ...(isDualMode
                  ? [['showDualOfferMatrix', 'İkili Paket Karşılaştırma Tablosu'] as const]
                  : [['showInnovativeOptions', 'Teklif Kapsamı Donanım Kartları'] as const]),
                ['showFinancialSummary', '4. Proje Özeti ve Finansal Çerçeve'],
                ['showPaymentTimeline', '5. Ödeme ve Teslim Takvimi'],
                ['showLegalTaahhut', '7. Kurumsal Taahhütler ve Garanti'],
                ['showContractorSignature', '9. Yetkili İmza ve Kaşe Protokolü'],
              ] as const
            ).map(([field, lbl]) => (
              <label key={field} className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 cursor-pointer ${subSurfaceCls}`}>
                <input
                  type="checkbox"
                  checked={params[field] !== false}
                  onChange={(e) => onUpdateParam(field, e.target.checked)}
                  className="size-4 rounded border-slate-400 text-indigo-600 focus:ring-indigo-500"
                />
                <span className={labelCls}>{lbl}</span>
              </label>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
