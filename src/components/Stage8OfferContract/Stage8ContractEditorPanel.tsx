import React,{ useEffect,useMemo,useState } from 'react';
import {
AlertCircle,
CheckCircle2,
Copy,
FileDown,
Lock,
Plus,
RotateCcw,
Search,
Trash2,
X,
} from 'lucide-react';
import {
AppTheme,
CalculationResult,
ContractConfig,
ContractDelayPenaltyMode,
ProjectParams,
} from '../../types';
import { useCompanyProfile } from '../../context/CompanyProfileContext';
import {
buildContractDocumentModel,
buildContractPlainText,
CONTRACT_DRAFT_FOOTER_NOTE,
DEFAULT_DEED_TRANSFER_STAGES,
} from '../../utils/contractDocumentEngine';

import {
MAX_SHOP_LAND_SHARE_COEFFICIENT,
MIN_SHOP_LAND_SHARE_COEFFICIENT,
normalizeShopLandShareCoefficient,
} from '../../utils/ek1LandShareEngine';

interface Stage8ContractEditorPanelProps {
  params: ProjectParams;
  results: CalculationResult;
  theme: AppTheme;
  onUpdateParam: (key: keyof ProjectParams, val: any) => void;
  onOpenOutputForContract?: () => void;
  onNavigateToOwnersStage?: () => void;
}

function fmtTL(val: number): string {
  return `${Math.round(val || 0).toLocaleString('tr-TR')} TL`;
}

export const Stage8ContractEditorPanel: React.FC<Stage8ContractEditorPanelProps> = ({
  params,
  results,
  theme,
  onUpdateParam,
  onOpenOutputForContract,
  onNavigateToOwnersStage,
}) => {
  const { profile } = useCompanyProfile();
  const [searchQuery, setSearchQuery] = useState('');
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>('idle');
  const [newClauseTitle, setNewClauseTitle] = useState('');
  const [newClauseBody, setNewClauseBody] = useState('');

  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const surfaceCls = isDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : isGray
    ? 'bg-white border-stone-300 text-zinc-900'
    : 'bg-white border-stone-200/90 text-zinc-900 arch-card';

  const subSurfaceCls = isDark
    ? 'bg-slate-950/60 border-slate-800'
    : isGray
    ? 'bg-stone-100 border-stone-300'
    : 'bg-stone-50/75 border-stone-200/80';

  const dividerCls = isDark ? 'border-slate-800' : isGray ? 'border-stone-300' : 'border-stone-200/80';
  const headingCls = isDark ? 'text-slate-100' : 'text-zinc-900';
  const mutedCls = isDark ? 'text-slate-400' : 'text-stone-500';
  const labelCls = isDark ? 'text-slate-300' : 'text-zinc-700';

  const inputCls = isDark
    ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-amber-400'
    : 'bg-white border-stone-300 text-zinc-900 placeholder:text-stone-400 focus:border-zinc-900';

  const model = useMemo(
    () => buildContractDocumentModel(params, results, profile),
    [params, results, profile]
  );

  const [shopCoeffDraft, setShopCoeffDraft] = useState<string>(
    String(model.ek1Meta.shopLandShareCoefficient)
  );

  useEffect(() => {
    setShopCoeffDraft(String(model.ek1Meta.shopLandShareCoefficient));
  }, [model.ek1Meta.shopLandShareCoefficient]);

  const commitShopCoeffDraft = (raw: string) => {
    const normalized = normalizeShopLandShareCoefficient(parseFloat(raw.replace(',', '.')));
    setShopCoeffDraft(String(normalized));
    onUpdateParam('shopLandShareCoefficient', normalized);
  };

  const cfg = model.config;
  const deedSum = cfg.deedTransferStages.reduce((a, b) => a + b, 0);

  const patchConfig = (patch: Partial<ContractConfig>) => {
    const next: ContractConfig = {
      ...(params.contractConfig || {}),
      ...patch,
    };
    onUpdateParam('contractConfig', next);
  };

  const handleDeedStageChange = (index: number, value: number) => {
    const nextStages = [...cfg.deedTransferStages] as [number, number, number, number, number];
    nextStages[index] = Math.max(0, Math.min(100, Math.round(value) || 0));
    patchConfig({
      deedTransferStages: nextStages,
      securityRetentionPercent: nextStages[4],
    });
  };

  const handleToggleArticle = (articleId: string, required: boolean) => {
    if (required) return;
    const current = new Set(cfg.disabledArticleIds);
    if (current.has(articleId)) {
      current.delete(articleId);
    } else {
      current.add(articleId);
    }
    patchConfig({ disabledArticleIds: Array.from(current) });
  };

  const handleAddCustomClause = () => {
    const title = newClauseTitle.trim();
    const body = newClauseBody.trim();
    if (!title && !body) return;
    const nextClauses = [
      ...cfg.customClauses,
      {
        id: `clause-${Date.now()}`,
        title: title || `Özel Şart ${cfg.customClauses.length + 1}`,
        body,
      },
    ];
    patchConfig({ customClauses: nextClauses });
    setNewClauseTitle('');
    setNewClauseBody('');
  };

  const handleUpdateCustomClause = (id: string, field: 'title' | 'body', value: string) => {
    const nextClauses = cfg.customClauses.map((c) => (c.id === id ? { ...c, [field]: value } : c));
    patchConfig({ customClauses: nextClauses });
  };

  const handleDeleteCustomClause = (id: string) => {
    patchConfig({
      customClauses: cfg.customClauses.filter((c) => c.id !== id),
    });
  };

  const handleResetContractDefaults = () => {
    onUpdateParam('contractConfig', undefined);
  };

  const handleCopyText = async () => {
    const plainText = buildContractPlainText(model);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(plainText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = plainText;
        ta.setAttribute('readonly', '');
        ta.className = 'fixed -left-[9999px] opacity-0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (!ok) throw new Error('Clipboard unavailable');
      }
      setCopyFeedback('copied');
      setTimeout(() => setCopyFeedback('idle'), 2500);
    } catch {
      setCopyFeedback('error');
      setTimeout(() => setCopyFeedback('idle'), 3500);
    }
  };

  const highlightText = (text: string): React.ReactNode => {
    if (typeof text !== 'string' || !text) return text ?? '';
    const q = searchQuery.trim();
    if (!q) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map((part, idx) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark key={idx} className="bg-amber-200 text-amber-950 rounded px-0.5 font-semibold">
          {part}
        </mark>
      ) : (
        part
      )
    );
  };

  const standardArticles = model.allArticles.filter((a) => !a.isCustom);
  const enabledCount = model.allArticles.filter((a) => a.enabled).length;

  return (
    <div className="space-y-6">
      {/* 1. Sözleşme Temel Şartları Formu */}
      <section className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${surfaceCls}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className={`text-sm font-semibold ${headingCls}`}>Sözleşme Temel Şartları</h3>
            <p className={`text-xs mt-0.5 ${mutedCls}`}>
              {model.contractTitle} · {model.paymentPlanSummaryLabel} · Belge No: {model.documentNumber}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {params.contractConfig && (
              <button
                type="button"
                onClick={handleResetContractDefaults}
                className={`min-h-9 inline-flex items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  isDark
                    ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <RotateCcw className="size-3.5" />
                <span>Varsayılana Dön</span>
              </button>
            )}
            {onOpenOutputForContract && (
              <button
                type="button"
                onClick={onOpenOutputForContract}
                disabled={!model.contactValidation.isValid}
                title={
                  !model.contactValidation.isValid
                    ? 'Resmi sözleşme çıktısı için tüm hak sahiplerinin T.C. Kimlik No ve telefon bilgisi zorunludur.'
                    : undefined
                }
                className={`min-h-9 inline-flex items-center gap-1.5 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed px-3.5 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-zinc-100 hover:bg-white text-zinc-950'
                    : 'bg-zinc-900 hover:bg-zinc-800 text-white'
                }`}
              >
                <FileDown className="size-3.5" />
                <span>Sözleşme A4 / PDF</span>
              </button>
            )}
          </div>
        </div>

        {/* Sözleşme Zorunlu T.C. ve Telefon Denetim Uyarısı */}
        {!model.contactValidation.isValid && (
          <div
            role="alert"
            className={`rounded-xl border p-4 space-y-2 ${
              isDark
                ? 'bg-rose-950/40 border-rose-900/70 text-rose-200'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <AlertCircle className={`size-4 shrink-0 ${isDark ? 'text-rose-400' : 'text-rose-600'}`} />
                <span>
                  Resmi Sözleşme için Hak Sahiplerinin T.C. Kimlik No ve Telefon Bilgisi Zorunludur
                </span>
              </div>
              {onNavigateToOwnersStage && (
                <button
                  type="button"
                  onClick={onNavigateToOwnersStage}
                  className="min-h-8 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 text-[11px] font-semibold text-white whitespace-nowrap cursor-pointer transition-colors"
                >
                  4. Aşamada Tamamla
                </button>
              )}
            </div>
            <p className={`text-[11px] ${isDark ? 'text-rose-300/90' : 'text-rose-800'}`}>
              Teklif belgesi yer tutucu adlarla hazırlanabilir; ancak resmi sözleşme çıktısı ve Ek-1
              imza listesi için aşağıdaki {model.contactValidation.issues.length} bölümün eksik kimlik/iletişim
              bilgileri tamamlanmalıdır:
            </p>
            <ul className="list-disc pl-5 text-[11px] space-y-0.5 font-mono">
              {model.contactValidation.issues.map((issue) => (
                <li key={issue.flatId}>{issue.message}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Çekirdek Hukuki Parametreler */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="contractEvacuationDays" className={`block text-xs font-medium mb-1.5 ${labelCls}`}>
              Bina Tahliye Süresi (Gün)
            </label>
            <input
              id="contractEvacuationDays"
              type="number"
              min={7}
              max={180}
              value={cfg.evacuationDays}
              onChange={(e) =>
                patchConfig({ evacuationDays: Math.max(7, Math.min(180, Number(e.target.value) || 30)) })
              }
              className={`w-full min-h-10 rounded-xl border px-3 text-xs font-mono tabular-nums focus:outline-none ${inputCls}`}
            />
          </div>

          <div>
            <label htmlFor="contractPenaltyMode" className={`block text-xs font-medium mb-1.5 ${labelCls}`}>
              Gecikme Tazminatı (Cezai Şart)
            </label>
            <select
              id="contractPenaltyMode"
              value={cfg.delayPenaltyMode}
              onChange={(e) =>
                patchConfig({ delayPenaltyMode: e.target.value as ContractDelayPenaltyMode })
              }
              className={`w-full min-h-10 rounded-xl border px-3 text-xs font-medium focus:outline-none ${inputCls}`}
            >
              <option value="market_rent">Bölge Emsal Rayiç Kira Bedeli</option>
              <option value="fixed_monthly">Sabit Aylık Tutar (TL / Bölüm)</option>
              <option value="daily_rate">Günlük Tazminat (TL / Bölüm)</option>
            </select>
          </div>

          {cfg.delayPenaltyMode !== 'market_rent' ? (
            <div>
              <label htmlFor="contractPenaltyAmount" className={`block text-xs font-medium mb-1.5 ${labelCls}`}>
                {cfg.delayPenaltyMode === 'fixed_monthly' ? 'Aylık Ceza Tutarı (TL)' : 'Günlük Ceza Tutarı (TL)'}
              </label>
              <input
                id="contractPenaltyAmount"
                type="number"
                min={0}
                step={cfg.delayPenaltyMode === 'fixed_monthly' ? 1000 : 100}
                value={cfg.delayPenaltyAmount}
                onChange={(e) =>
                  patchConfig({ delayPenaltyAmount: Math.max(0, Number(e.target.value) || 0) })
                }
                placeholder="Örn: 30000"
                className={`w-full min-h-10 rounded-xl border px-3 text-xs font-mono tabular-nums focus:outline-none ${inputCls}`}
              />
            </div>
          ) : (
            <div>
              <label htmlFor="contractDeliveryReadonly" className={`block text-xs font-medium mb-1.5 ${labelCls}`}>
                Teslim Süresi (Projeden)
              </label>
              <input
                id="contractDeliveryReadonly"
                type="text"
                readOnly
                value={`${results.finalMonths} Ay (Ruhsat sonrası)`}
                className={`w-full min-h-10 rounded-xl border px-3 text-xs font-mono tabular-nums opacity-80 ${subSurfaceCls}`}
              />
            </div>
          )}

          <div>
            <label htmlFor="contractCourtInput" className={`block text-xs font-medium mb-1.5 ${labelCls}`}>
              Yetkili Mahkeme ve İcra Daireleri
            </label>
            <input
              id="contractCourtInput"
              type="text"
              value={cfg.authorizedCourt}
              onChange={(e) => patchConfig({ authorizedCourt: e.target.value })}
              placeholder="Örn: İstanbul Anadolu"
              className={`w-full min-h-10 rounded-xl border px-3 text-xs focus:outline-none ${inputCls}`}
            />
          </div>
        </div>

        {/* Garanti Süreleri (TBK m. 478) & Finansal Eşikler / Tapu Devri */}
        <div className={`grid grid-cols-1 lg:grid-cols-2 gap-5 pt-4 border-t ${dividerCls}`}>
          <div className="space-y-2.5">
            <span className={`block text-xs font-semibold ${labelCls}`}>
              Yapı Garanti Süreleri (TBK m. 478 — Yıl)
            </span>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="warrantyStructure" className={`block text-[11px] mb-1 ${mutedCls}`}>
                  Taşıyıcı Sistem
                </label>
                <input
                  id="warrantyStructure"
                  type="number"
                  min={5}
                  max={50}
                  value={cfg.warrantyStructureYears}
                  onChange={(e) =>
                    patchConfig({
                      warrantyStructureYears: Math.max(5, Math.min(50, Number(e.target.value) || 20)),
                    })
                  }
                  className={`w-full min-h-10 rounded-xl border px-3 text-xs font-mono tabular-nums focus:outline-none ${inputCls}`}
                />
              </div>
              <div>
                <label htmlFor="warrantyFinish" className={`block text-[11px] mb-1 ${mutedCls}`}>
                  İnce İşçilik / Yalıtım
                </label>
                <input
                  id="warrantyFinish"
                  type="number"
                  min={1}
                  max={20}
                  value={cfg.warrantyFinishYears}
                  onChange={(e) =>
                    patchConfig({
                      warrantyFinishYears: Math.max(1, Math.min(20, Number(e.target.value) || 5)),
                    })
                  }
                  className={`w-full min-h-10 rounded-xl border px-3 text-xs font-mono tabular-nums focus:outline-none ${inputCls}`}
                />
              </div>
              <div>
                <label htmlFor="warrantyMechanical" className={`block text-[11px] mb-1 ${mutedCls}`}>
                  Mekanik / Asansör
                </label>
                <input
                  id="warrantyMechanical"
                  type="number"
                  min={1}
                  max={10}
                  value={cfg.warrantyMechanicalYears}
                  onChange={(e) =>
                    patchConfig({
                      warrantyMechanicalYears: Math.max(1, Math.min(10, Number(e.target.value) || 2)),
                    })
                  }
                  className={`w-full min-h-10 rounded-xl border px-3 text-xs font-mono tabular-nums focus:outline-none ${inputCls}`}
                />
              </div>
            </div>
          </div>

          {model.isContractorShare ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className={`font-semibold ${labelCls}`}>Kademeli Tapu Devri ve İskân Teminatı (%)</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    deedSum === 100
                      ? isDark
                        ? 'text-emerald-400'
                        : 'text-emerald-700'
                      : 'text-rose-600'
                  }`}
                >
                  Toplam: %{deedSum} {deedSum === 100 ? '(Uyumlu)' : '(%100 olmalı)'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {['1. Temel', '2. Kaba', '3. İnce', '4. Teslim', '5. Teminat'].map((lbl, idx) => (
                  <div key={lbl}>
                    <label htmlFor={`deedStage_${idx}`} className={`block text-[11px] mb-1 truncate ${mutedCls}`}>
                      {lbl}
                    </label>
                    <input
                      id={`deedStage_${idx}`}
                      type="number"
                      min={0}
                      max={100}
                      value={cfg.deedTransferStages[idx]}
                      onChange={(e) => handleDeedStageChange(idx, Number(e.target.value))}
                      className={`w-full min-h-10 rounded-xl border px-2 text-xs font-mono tabular-nums text-center focus:outline-none ${inputCls}`}
                    />
                  </div>
                ))}
              </div>
              {deedSum !== 100 && (
                <button
                  type="button"
                  onClick={() => patchConfig({ deedTransferStages: [...DEFAULT_DEED_TRANSFER_STAGES] })}
                  className={`text-[11px] font-semibold hover:underline cursor-pointer ${
                    isDark ? 'text-amber-300' : 'text-zinc-900'
                  }`}
                >
                  Standart %20 / %30 / %25 / %15 / %10 oranlarını uygula
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <span className={`block text-xs font-semibold ${labelCls}`}>
                Ödeme Güvenliği Süre Eşikleri (Gün)
              </span>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="paymentGraceDays" className={`block text-[11px] mb-1 ${mutedCls}`}>
                    Kamu Desteği Gecikme Eşiği
                  </label>
                  <input
                    id="paymentGraceDays"
                    type="number"
                    min={5}
                    max={90}
                    value={cfg.paymentGraceDays}
                    onChange={(e) =>
                      patchConfig({
                        paymentGraceDays: Math.max(5, Math.min(90, Number(e.target.value) || 15)),
                      })
                    }
                    className={`w-full min-h-10 rounded-xl border px-3 text-xs font-mono tabular-nums focus:outline-none ${inputCls}`}
                  />
                </div>
                <div>
                  <label htmlFor="workStopDays" className={`block text-[11px] mb-1 ${mutedCls}`}>
                    İş Durdurma Hakkı Gecikmesi
                  </label>
                  <input
                    id="workStopDays"
                    type="number"
                    min={10}
                    max={120}
                    value={cfg.workStopDays}
                    onChange={(e) =>
                      patchConfig({
                        workStopDays: Math.max(10, Math.min(120, Number(e.target.value) || 30)),
                      })
                    }
                    className={`w-full min-h-10 rounded-xl border px-3 text-xs font-mono tabular-nums focus:outline-none ${inputCls}`}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. Madde Aç/Kapat ve Özel Madde Yönetimi */}
      <section className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${surfaceCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className={`text-sm font-bold ${headingCls}`}>
              Sözleşme Maddeleri ve Özel Hükümler ({enabledCount} aktif madde)
            </h3>
            <p className={`text-xs mt-0.5 ${mutedCls}`}>
              İsteğe bağlı standart maddeleri tek tıkla açıp kapatabilir, projeye özel yeni maddeler ekleyebilirsiniz. Numaralar otomatik sıralanır.
            </p>
          </div>
        </div>

        {/* Standart Maddeler Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {standardArticles.map((art) => (
            <label
              key={art.id}
              className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                art.required ? 'cursor-not-allowed' : 'cursor-pointer'
              } ${
                art.enabled
                  ? subSurfaceCls
                  : isDark
                  ? 'border-slate-800/70 opacity-55 hover:opacity-80'
                  : 'border-stone-200/70 opacity-60 hover:opacity-90'
              }`}
            >
              <input
                type="checkbox"
                checked={art.enabled}
                disabled={art.required}
                onChange={() => handleToggleArticle(art.id, art.required)}
                className={`mt-0.5 size-4 shrink-0 rounded disabled:opacity-60 ${
                  isDark ? 'accent-amber-400' : 'accent-zinc-900'
                }`}
              />
              <span className="min-w-0 flex-1">
                <span className={`font-semibold block leading-snug ${headingCls}`}>
                  {art.articleNumber !== null ? `Madde ${art.articleNumber} · ` : ''}
                  {art.title}
                </span>
                <span className={`text-[11px] flex items-center gap-1 mt-0.5 ${mutedCls}`}>
                  {art.required ? (
                    <>
                      <Lock className="size-3 shrink-0" aria-hidden="true" />
                      <span>Zorunlu çekirdek madde</span>
                    </>
                  ) : (
                    <span>{art.enabled ? 'Sözleşmede aktif' : 'Devre dışı bırakıldı'}</span>
                  )}
                </span>
              </span>
            </label>
          ))}
        </div>

        {/* Özel Madde Ekleme ve Düzenleme */}
        <div className={`pt-4 border-t ${dividerCls} space-y-4`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-xs font-semibold ${labelCls}`}>
              Özel Sözleşme Maddeleri ({cfg.customClauses.length})
            </span>
          </div>

          {cfg.customClauses.length > 0 && (
            <div className="space-y-3">
              {cfg.customClauses.map((clause, idx) => (
                <div key={clause.id} className={`rounded-xl border p-3.5 space-y-2 ${subSurfaceCls}`}>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={clause.title}
                      onChange={(e) => handleUpdateCustomClause(clause.id, 'title', e.target.value)}
                      aria-label={`${idx + 1}. özel madde başlığı`}
                      placeholder="Özel madde başlığı"
                      className={`flex-1 min-h-9 rounded-xl border px-3 text-xs font-semibold focus:outline-none ${inputCls}`}
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomClause(clause.id)}
                      aria-label="Özel maddeyi sil"
                      className={`min-h-9 min-w-9 grid place-items-center rounded-xl text-rose-600 cursor-pointer shrink-0 ${
                        isDark ? 'hover:bg-rose-950/40' : 'hover:bg-rose-50'
                      }`}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={clause.body}
                    onChange={(e) => handleUpdateCustomClause(clause.id, 'body', e.target.value)}
                    aria-label={`${idx + 1}. özel madde metni`}
                    placeholder="Özel madde hükümleri..."
                    className={`w-full rounded-xl border px-3 py-2 text-xs leading-relaxed focus:outline-none ${inputCls}`}
                  />
                </div>
              ))}
            </div>
          )}

          {/* Yeni Özel Madde Formu */}
          <div className={`rounded-xl border border-dashed p-3.5 space-y-2.5 ${dividerCls}`}>
            <input
              type="text"
              value={newClauseTitle}
              onChange={(e) => setNewClauseTitle(e.target.value)}
              placeholder="Yeni özel madde başlığı (örn: Kombi ve Asansör Marka Taahhüdü)"
              aria-label="Yeni özel madde başlığı"
              className={`w-full min-h-10 rounded-xl border px-3 text-xs font-medium focus:outline-none ${inputCls}`}
            />
            <textarea
              rows={2}
              value={newClauseBody}
              onChange={(e) => setNewClauseBody(e.target.value)}
              placeholder="Madde metnini yazın (örn: Tüm dairelerde Vaillant yoğuşmalı kombi ve 60x120 porselen seramik kullanılacaktır...)"
              aria-label="Yeni özel madde içeriği"
              className={`w-full rounded-xl border px-3 py-2 text-xs leading-relaxed focus:outline-none ${inputCls}`}
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleAddCustomClause}
                disabled={!newClauseTitle.trim() && !newClauseBody.trim()}
                className={`min-h-10 inline-flex items-center gap-1.5 rounded-xl disabled:opacity-40 px-4 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-zinc-100 hover:bg-white text-zinc-950'
                    : 'bg-zinc-900 hover:bg-zinc-800 text-white'
                }`}
              >
                <Plus className="size-4" />
                <span>Özel Madde Ekle</span>
              </button>
            </div>
          </div>

          {/* Geriye Dönük Uyumluluk: Eski Tek Metinlik İlave Not Doluysa Göster */}
          {params.customContractNotes && params.customContractNotes.trim().length > 0 && (
            <div className={`rounded-xl border p-3.5 space-y-2 ${subSurfaceCls}`}>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="legacyContractNotes" className={`text-xs font-semibold ${labelCls}`}>
                  Kayıtlı İlave Sözleşme Notları (Önceki Sürümden)
                </label>
                <button
                  type="button"
                  onClick={() => onUpdateParam('customContractNotes', '')}
                  className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  Temizle
                </button>
              </div>
              <textarea
                id="legacyContractNotes"
                rows={2}
                value={params.customContractNotes}
                onChange={(e) => onUpdateParam('customContractNotes', e.target.value)}
                className={`w-full rounded-xl border px-3 py-2 text-xs focus:outline-none ${inputCls}`}
              />
            </div>
          )}
        </div>
      </section>

      {/* 3. Canlı Sözleşme Metni ve Ek-1 Hak Sahipleri Tablosu */}
      <section className={`rounded-2xl border overflow-hidden ${surfaceCls}`}>
        {/* Arama ve Kopyala Şeridi */}
        <div className={`px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 ${dividerCls}`}>
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search
              className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Sözleşme metni içinde ara"
              placeholder="Sözleşme içinde ara (gecikme, garanti, hakediş, malik)..."
              className={`w-full min-h-10 text-xs pl-9 pr-9 rounded-xl border focus:outline-none ${inputCls}`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Aramayı temizle"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-zinc-600 cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleCopyText}
            disabled={!model.contactValidation.isValid}
            title={
              !model.contactValidation.isValid
                ? 'Sözleşme metnini kopyalamak için tüm hak sahiplerinin T.C. Kimlik No ve telefon bilgisi tamamlanmalıdır.'
                : undefined
            }
            className={`min-h-9 inline-flex items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${
              copyFeedback === 'copied'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : copyFeedback === 'error'
                ? 'bg-rose-600 text-white border-rose-600'
                : isDark
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'border-stone-300 bg-white text-zinc-800 hover:bg-stone-50'
            }`}
          >
            {copyFeedback === 'copied' ? (
              <CheckCircle2 className="size-4" />
            ) : copyFeedback === 'error' ? (
              <AlertCircle className="size-4" />
            ) : (
              <Copy className="size-4" />
            )}
            <span>
              {copyFeedback === 'copied'
                ? 'Metin Kopyalandı'
                : copyFeedback === 'error'
                ? 'Pano Erişimi Engellendi'
                : 'Sözleşme Metnini Kopyala'}
            </span>
          </button>
        </div>

        {/* Canlı Hukuki Metin Gövdesi */}
        <div className="p-5 sm:p-8 space-y-6 text-xs leading-relaxed">
          <div className={`pb-4 border-b ${dividerCls}`}>
            <h2 className={`text-base font-bold tracking-tight ${headingCls}`}>
              {highlightText(model.contractTitle)}
            </h2>
            <p className={`text-[11px] font-mono tabular-nums mt-1 ${mutedCls}`}>
              Tarih: {model.issueDate} · Teklif No: {highlightText(model.proposalNumber)} · Belge No:{' '}
              {model.documentNumber}
            </p>
          </div>

          {model.sections.map((sec) => (
            <div key={sec.id} className="space-y-4">
              <h3 className={`text-xs font-bold uppercase tracking-wide pb-1.5 border-b ${dividerCls} ${
                isDark ? 'text-amber-300' : 'text-zinc-950'
              }`}>
                {highlightText(sec.title)}
              </h3>
              <div className="space-y-4">
                {sec.articles.map((art) => (
                  <article key={art.id} className="space-y-1.5">
                    <h4 className={`font-semibold text-xs ${headingCls}`}>
                      {highlightText(`MADDE ${art.articleNumber}: ${art.title}`)}
                    </h4>
                    {art.paragraphs.map((p, idx) => (
                      <p key={idx} className={isDark ? 'text-slate-300' : 'text-zinc-700'}>
                        {highlightText(p)}
                      </p>
                    ))}
                    {art.bullets && art.bullets.length > 0 && (
                      <ul className={`list-disc pl-5 space-y-1 ${isDark ? 'text-slate-300' : 'text-zinc-700'}`}>
                        {art.bullets.map((b, idx) => (
                          <li key={idx}>
                            {b.lead && <strong className={headingCls}>{highlightText(b.lead)} </strong>}
                            {highlightText(b.text)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}
              </div>
            </div>
          ))}

          {/* Ek-1 Hak Sahipleri ve Bağımsız Bölüm Dağılım Tablosu */}
          <div className="space-y-3 pt-2">
            <div className={`flex flex-wrap items-center justify-between gap-3 pb-1.5 border-b ${dividerCls}`}>
              <h3 className={`text-xs font-bold uppercase tracking-wide ${
                isDark ? 'text-amber-300' : 'text-zinc-950'
              }`}>
                EK-1: HAK SAHİPLERİ VE BAĞIMSIZ BÖLÜM DAĞILIM LİSTESİ
              </h3>
              {model.ek1Meta.hasCommercialUnit && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="shopLandShareCoeffInput"
                    className={`text-[11px] font-medium ${labelCls}`}
                  >
                    Dükkân Arsa Payı Katsayısı:
                  </label>
                  <input
                    id="shopLandShareCoeffInput"
                    type="number"
                    min={MIN_SHOP_LAND_SHARE_COEFFICIENT}
                    max={MAX_SHOP_LAND_SHARE_COEFFICIENT}
                    step={0.05}
                    value={shopCoeffDraft}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setShopCoeffDraft(raw);
                      const parsed = parseFloat(raw.replace(',', '.'));
                      if (
                        raw.trim() !== '' &&
                        Number.isFinite(parsed) &&
                        parsed >= MIN_SHOP_LAND_SHARE_COEFFICIENT &&
                        parsed <= MAX_SHOP_LAND_SHARE_COEFFICIENT
                      ) {
                        onUpdateParam(
                          'shopLandShareCoefficient',
                          normalizeShopLandShareCoefficient(parsed)
                        );
                      }
                    }}
                    onBlur={(e) => commitShopCoeffDraft(e.target.value)}
                    className={`w-20 min-h-8 rounded-lg border px-2 text-xs font-mono tabular-nums text-right focus:outline-none ${inputCls}`}
                  />
                  {model.ek1Meta.shopLandShareCoefficient !== 1 && (
                    <button
                      type="button"
                      onClick={() => onUpdateParam('shopLandShareCoefficient', 1)}
                      className={`text-[11px] underline cursor-pointer ${mutedCls}`}
                    >
                      1.00
                    </button>
                  )}
                </div>
              )}
            </div>

            {model.annexRows.length === 0 ? (
              <p className={`text-xs py-4 ${mutedCls}`}>
                Henüz bağımsız bölüm tanımlanmamış. 4. Aşamadan daire ve malik listesi eklendiğinde Ek-1 otomatik dolar.
              </p>
            ) : (
              <div className={`overflow-x-auto rounded-xl border ${dividerCls}`}>
                <table className="w-full text-left text-xs border-collapse">
                  <thead className={isDark ? 'bg-slate-950 text-slate-300' : 'bg-stone-50 text-zinc-700'}>
                    <tr>
                      <th className={`px-3 py-2.5 font-semibold border-b ${dividerCls}`}>Bölüm &amp; Kat</th>
                      <th className={`px-3 py-2.5 font-semibold border-b ${dividerCls}`}>Hak Sahibi</th>
                      <th className={`px-3 py-2.5 font-semibold border-b ${dividerCls}`}>T.C. Kimlik &amp; Tel</th>
                      <th className={`px-3 py-2.5 font-semibold border-b ${dividerCls}`}>Nitelik</th>
                      <th className={`px-3 py-2.5 font-semibold border-b text-center ${dividerCls}`}>Arsa Payı</th>
                      <th className={`px-3 py-2.5 font-semibold border-b text-right ${dividerCls}`}>Brüt Alan</th>
                      <th className={`px-3 py-2.5 font-semibold border-b text-right ${dividerCls}`}>İmalat Bedeli</th>
                      <th className={`px-3 py-2.5 font-semibold border-b text-right ${dividerCls}`}>Peşinat / Mahsup</th>
                      <th className={`px-3 py-2.5 font-semibold border-b text-right ${dividerCls}`}>Net Kalan</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-stone-200'}`}>
                    {model.annexRows.map((row) => (
                      <tr
                        key={row.flatId}
                        className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-stone-50'}
                      >
                        <td className="px-3 py-2.5">
                          <div className={`font-semibold ${headingCls}`}>{highlightText(row.unitTitle)}</div>
                          <div className={`text-[11px] ${mutedCls}`}>{row.floorText}</div>
                        </td>
                        <td className={`px-3 py-2.5 ${headingCls}`}>{highlightText(row.ownerName)}</td>
                        <td className="px-3 py-2.5 font-mono tabular-nums">
                          <div className={!row.hasValidTc ? `${isDark ? 'text-rose-400' : 'text-rose-600'} font-semibold` : mutedCls}>
                            {highlightText(row.ownerTc)}
                            {!row.hasValidTc && !row.isContractorShare && ' (Eksik)'}
                          </div>
                          <div className={`text-[11px] ${!row.hasValidPhone ? `${isDark ? 'text-rose-400' : 'text-rose-600'} font-semibold` : mutedCls}`}>
                            {highlightText(row.ownerPhone)}
                            {!row.hasValidPhone && !row.isContractorShare && ' (Eksik)'}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span>{row.unitTypeLabel}</span>
                          {row.multiFloorLabel && (
                            <span className={`block text-[10px] font-medium ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                              {row.multiFloorLabel}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-center">{row.landShareStr}</td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-right">{row.area} m²</td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-right font-medium">
                          {fmtTL(row.grossPay)}
                        </td>
                        <td className={`px-3 py-2.5 font-mono tabular-nums text-right ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                          <div>{row.totalDeductions > 0 ? `-${fmtTL(row.totalDeductions)}` : '0 TL'}</div>
                          {row.grantBlockedByOwnerLimit && (
                            <div className={`text-[10px] font-sans ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                              6306 Tek Hibe: No {row.grantUsedOnFlatId}&apos;de
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-right font-semibold">
                          {row.isContractorShare ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-sans">
                              Müteahhit Uhdesinde
                            </span>
                          ) : row.isFreeDelivery ? (
                            <span className="text-emerald-700 dark:text-emerald-400">0 TL (Bedelsiz)</span>
                          ) : (
                            <span className={headingCls}>{fmtTL(row.netRemainingDebt)}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className={isDark ? 'bg-slate-950/80 text-slate-200' : 'bg-slate-50 text-slate-800'}>
                    <tr className={`border-t font-semibold ${dividerCls}`}>
                      <td colSpan={4} className="px-3 py-2">
                        Toplam ({model.annexRows.length} Bağımsız Bölüm)
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums text-center">
                        {model.ek1Meta.totalLandShareNumerator}/{model.ek1Meta.landShareDenominator}
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums text-right">
                        {Math.round(model.annexRows.reduce((s, r) => s + (r.area || 0), 0) * 100) / 100} m²
                      </td>
                      <td colSpan={3} className="px-3 py-2" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {/* Çoklu Bağımsız Bölüm Malik Konsolide Özeti */}
            {model.consolidatedOwners.length > 0 && (
              <div className={`rounded-xl border p-4 space-y-2.5 ${subSurfaceCls}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className={`font-semibold ${headingCls}`}>
                    Malik Bazlı Konsolide Özet (Çoklu Bölüm &amp; 6306 Tek Hibe Kuralı)
                  </span>
                  <span className={`text-[11px] ${mutedCls}`}>
                    Her malik 6306 kapsamında en fazla 1 bağımsız bölüm için hibe alabilir
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className={`border-b ${dividerCls} ${mutedCls}`}>
                        <th className="py-1.5 pr-3 font-semibold">Arsa Maliki</th>
                        <th className="py-1.5 px-3 font-semibold">Tahsisli Bölümler</th>
                        <th className="py-1.5 px-3 font-semibold text-right">Toplam Alan</th>
                        <th className="py-1.5 px-3 font-semibold text-right">6306 Tek Hibe</th>
                        <th className="py-1.5 px-3 font-semibold text-right">Kredi</th>
                        <th className="py-1.5 pl-3 font-semibold text-right">Konsolide Net Borç</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-200'}`}>
                      {model.consolidatedOwners.map((co) => (
                        <tr key={co.ownerName}>
                          <td className={`py-2 pr-3 font-semibold ${headingCls}`}>{co.ownerName}</td>
                          <td className="py-2 px-3 font-mono tabular-nums">{co.assignedFlatLabels}</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-right">{co.totalArea} m²</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-right text-emerald-700 dark:text-emerald-400">
                            {fmtTL(co.totalGrant)}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums text-right">{fmtTL(co.totalCredit)}</td>
                          <td className={`py-2 pl-3 font-mono tabular-nums text-right font-semibold ${headingCls}`}>
                            {fmtTL(co.totalNetDebt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <p className={`pt-4 mt-2 border-t text-[11px] italic text-center ${dividerCls} ${mutedCls}`}>
            {CONTRACT_DRAFT_FOOTER_NOTE}
          </p>
        </div>
      </section>
    </div>
  );
};
