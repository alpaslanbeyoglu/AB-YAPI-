import React from 'react';
import { DEFAULT_TABS } from '../../config/tabs';
import { ProjectParams, CalculationResult, AppTheme } from '../../types';
import { resolveSelectedProjectType } from '../../utils/workbenchHelpers';
import { WorkbenchEvaluation, WorkbenchStageNavigationOptions } from './WorkbenchLiveSummary';
import {
  FileUp,
  Save,
  FileText,
  CheckCircle2,
  Clock,
  ArrowRight,
  MapPin,
  AlertCircle,
  PanelLeftOpen,
  PanelLeftClose,
} from 'lucide-react';

const projectStages = DEFAULT_TABS.find((tab) => tab.id === 'kurulum')?.subTabs ?? [];

interface WorkbenchHeaderProps {
  params: ProjectParams;
  results: CalculationResult;
  theme?: AppTheme;
  isProjectSaved?: boolean;
  activeStage?: number;
  evaluation?: WorkbenchEvaluation;
  isFlowOpen?: boolean;
  onToggleFlow?: () => void;
  onSelectStage?: (
    stage: number,
    focusFieldId?: string,
    options?: WorkbenchStageNavigationOptions
  ) => void;
  onOpenTransferModal?: () => void;
  onExportPdf?: () => void;
  onQuickSave?: () => void;
  onNavigateToSite?: () => void;
  isSaving?: boolean;
}

const getModelLabel = (params: ProjectParams): string => {
  const resolved = resolveSelectedProjectType(params);
  if (resolved === 'kentsel_imar') return 'Kentsel Dönüşüm + İmar';
  if (resolved === 'kat_karsiligi') return `Kat Karşılığı (%${params.contractorShareRate ?? 50})`;
  if (resolved === 'muteahhitlik') return 'Anahtar Teslim Müteahhitlik';
  if (resolved === 'nakit') return 'Nakit / Hakediş';
  return 'Kentsel Dönüşüm (6306)';
};

export const WorkbenchHeader: React.FC<WorkbenchHeaderProps> = ({
  params,
  results,
  theme = 'light',
  isProjectSaved = false,
  activeStage = 1,
  evaluation,
  isFlowOpen = false,
  onToggleFlow,
  onSelectStage,
  onOpenTransferModal,
  onExportPdf,
  onQuickSave,
  onNavigateToSite,
  isSaving = false,
}) => {
  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const bgCard = isDark
    ? 'bg-slate-900 border-slate-800'
    : isGray
    ? 'bg-white border-slate-300'
    : 'bg-white border-slate-200/90 shadow-xs';
  const textTitle = isDark ? 'text-slate-100' : 'text-slate-900';
  const textMuted = isDark ? 'text-slate-400' : 'text-slate-500';
  const textStrong = isDark ? 'text-slate-100' : 'text-slate-900';
  const dividerClass = isDark ? 'border-slate-800' : isGray ? 'border-slate-300' : 'border-slate-200';
  const focusRingClass = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-900'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';
  const secondaryBtnClass = isDark
    ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700'
    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200';

  const projectName = params.projectName?.trim() || 'İsimsiz Proje';
  const projectAddress = params.projectAddress?.trim() || 'Adres henüz girilmedi';
  const modelLabel = getModelLabel(params);
  const firstCritical = evaluation?.issues.find((i) => i.severity === 'critical');
  const criticalCount = evaluation?.issues.filter((i) => i.severity === 'critical').length || 0;

  return (
    <div className={`${bgCard} rounded-2xl border px-3.5 py-3 sm:px-4`}>
      <div className="flex min-w-0 flex-col gap-3">
        {/* Proje Künyesi ve Özet Metrikler */}
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectStage?.(1, 'projectNameInput')}
              className={`text-lg font-black tracking-tight ${textTitle} max-w-full break-words text-left hover:text-indigo-500 transition-colors cursor-pointer rounded-md ${focusRingClass}`}
              title="Proje adını düzenle (1. Aşama)"
            >
              {projectName}
            </button>

            {isProjectSaved ? (
              <span
                className={`px-2 py-0.5 text-[11px] font-bold rounded-md border flex items-center gap-1 shrink-0 ${
                  isDark
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                Kayıtlı
              </span>
            ) : (
              <span
                className={`px-2 py-0.5 text-[11px] font-bold rounded-md border flex items-center gap-1 shrink-0 ${
                  isDark
                    ? 'bg-slate-800 text-slate-300 border-slate-700'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                <Clock className="w-3 h-3" />
                Taslak
              </span>
            )}

            <button
              type="button"
              onClick={() => onSelectStage?.(1)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer shrink-0 ${focusRingClass} ${
                isDark
                  ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 hover:bg-indigo-500/25'
                  : 'bg-indigo-50 text-indigo-700 border-indigo-200/80 hover:bg-indigo-100'
              }`}
              title="Proje modelini değiştirmek için 1. aşamaya gidin"
            >
              {modelLabel}
            </button>

            {evaluation && (
              <button
                type="button"
                onClick={() => {
                  if (firstCritical) {
                    onSelectStage?.(firstCritical.stage, firstCritical.focusFieldId);
                  } else {
                    onSelectStage?.(8, undefined, { stage8SubView: 'offer' });
                  }
                }}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md border flex items-center gap-1 shrink-0 cursor-pointer transition-colors tabular-nums ${focusRingClass} ${
                  evaluation.isOfferReady
                    ? isDark
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                    : isDark
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30 hover:bg-rose-500/25'
                    : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                }`}
                title={
                  evaluation.isOfferReady
                    ? 'Zorunlu bilgiler tamam — teklif ekranına geçebilirsiniz'
                    : 'İlk eksik zorunlu alana git'
                }
              >
                {evaluation.isOfferReady ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Teklife Hazır · %{evaluation.requiredPercent}</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-3 h-3" />
                    <span>{criticalCount} Zorunlu Eksik · %{evaluation.requiredPercent}</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className={`text-xs ${textMuted} flex items-center gap-x-3.5 gap-y-1.5 flex-wrap tabular-nums`}>
            <button
              type="button"
              onClick={() => onSelectStage?.(1, 'projectAddressInput')}
              className={`inline-flex items-center gap-1 font-medium transition-colors cursor-pointer truncate max-w-md rounded-md ${focusRingClass} ${
                isDark ? 'text-slate-300 hover:text-indigo-300' : 'text-slate-600 hover:text-indigo-600'
              }`}
              title="Adresi düzenle (1. Aşama)"
            >
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{projectAddress}</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectStage?.(2, 'projectLandAreaInput')}
              className={`whitespace-nowrap hover:text-indigo-500 transition-colors cursor-pointer rounded-md ${focusRingClass}`}
              title="Arsa alanını düzenle (2. Aşama)"
            >
              Arsa: <strong className={`${textStrong} font-mono`}>{(params.landArea || 0).toLocaleString('tr-TR')} m²</strong>
            </button>
            <button
              type="button"
              onClick={() => onSelectStage?.(3, 'minimalFloorCountInput')}
              className={`whitespace-nowrap hover:text-indigo-500 transition-colors cursor-pointer rounded-md ${focusRingClass}`}
              title="Mimari tasarıma git (3. Aşama)"
            >
              İnşaat: <strong className={`${textStrong} font-mono`}>{Math.round(results.totalArea || 0).toLocaleString('tr-TR')} m²</strong>
            </button>
            <button
              type="button"
              onClick={() => onSelectStage?.(4, 'stage3FlatsMatrixSection')}
              className={`whitespace-nowrap hover:text-indigo-500 transition-colors cursor-pointer rounded-md ${focusRingClass}`}
              title="Kat dağılımı ve paylaşım tablosuna git (4. Aşama)"
            >
              Bölüm: <strong className={`${textStrong} font-mono`}>{results.flatCount || 0} Adet</strong>
            </button>
            <button
              type="button"
              onClick={() => onSelectStage?.(7, 'stage6CostParamsCard')}
              className={`whitespace-nowrap hover:text-indigo-500 transition-colors cursor-pointer rounded-md ${focusRingClass}`}
              title="Maliyet ve fizibiliteye git (7. Aşama)"
            >
              Teklif Bedeli:{' '}
              <strong className={`${isDark ? 'text-indigo-300' : 'text-indigo-700'} font-mono`}>
                {Math.round(results.grandTotal || 0).toLocaleString('tr-TR')} ₺
              </strong>
            </button>
          </div>
        </div>

        {/* Hızlı Aksiyonlar (Tek Ana CTA + Eşit Yükseklikli İkincil Butonlar) */}
        <div className={`flex min-w-0 flex-wrap items-center gap-2 border-t pt-2.5 ${dividerClass}`}>
          {/* Aşama Seçici yalnızca mobil / dar ekranda (md altı) görünür; masaüstünde sol menü mevcuttur */}
          {onSelectStage && (
            <select
              aria-label="Proje aşaması"
              value={activeStage}
              onChange={(event) => onSelectStage(Number(event.currentTarget.value))}
              className={`min-h-10 w-full min-w-0 max-w-full rounded-xl border px-3 text-xs font-semibold md:hidden ${focusRingClass} ${
                isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-100'
                  : 'border-slate-300 bg-white text-slate-800'
              }`}
            >
              {projectStages.map((stage) => {
                const stEval = stage.step ? evaluation?.stages[stage.step] : undefined;
                const suffix =
                  stEval && !stEval.canEnter
                    ? ' (Kilitli)'
                    : stEval?.hasUpstreamChange
                    ? ' (Kontrol)'
                    : '';
                return (
                  <option key={stage.id} value={stage.step}>
                    {stage.label}
                    {suffix}
                  </option>
                );
              })}
            </select>
          )}

          {onToggleFlow && (
            <button
              type="button"
              onClick={onToggleFlow}
              aria-expanded={isFlowOpen}
              className={`min-h-10 px-3 py-2 rounded-xl text-xs font-bold transition-colors hidden lg:inline-flex items-center gap-1.5 cursor-pointer border ${focusRingClass} ${
                isFlowOpen
                  ? isDark
                    ? 'bg-slate-100 text-slate-900 border-slate-100 hover:bg-white'
                    : 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                  : secondaryBtnClass
              }`}
              title={
                isFlowOpen
                  ? 'Proje akış şemasını kapat ve sol menüyü genişlet'
                  : 'Proje akış şemasını aç (sol menü kompakt simge moduna geçer)'
              }
            >
              {isFlowOpen ? (
                <PanelLeftClose className="w-3.5 h-3.5" />
              ) : (
                <PanelLeftOpen className={`w-3.5 h-3.5 ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`} />
              )}
              <span>{isFlowOpen ? 'Akış Şemasını Kapat' : 'Proje Akış Şeması'}</span>
              {evaluation && (
                <span
                  className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-md ${
                    isFlowOpen
                      ? isDark
                        ? 'bg-slate-900/10 text-slate-900'
                        : 'bg-white/15 text-slate-100'
                      : isDark
                      ? 'bg-indigo-500/20 text-indigo-300'
                      : 'bg-indigo-50 text-indigo-700'
                  }`}
                >
                  {evaluation.completedStageCount}/9
                </span>
              )}
            </button>
          )}

          {onOpenTransferModal && (
            <button
              type="button"
              onClick={onOpenTransferModal}
              className={`min-h-10 px-3 py-2 border rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${focusRingClass} ${secondaryBtnClass}`}
              title="Projeyi İçe veya Dışa Aktar"
            >
              <FileUp className={`w-3.5 h-3.5 ${textMuted}`} />
              <span>İçe / Dışa Aktar</span>
            </button>
          )}

          {onExportPdf && (
            <button
              type="button"
              onClick={onExportPdf}
              className={`min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${focusRingClass} ${
                activeStage === 8
                  ? isDark
                    ? 'bg-indigo-500/20 text-indigo-200 border-indigo-400/50'
                    : 'bg-indigo-50 text-indigo-800 border-indigo-300'
                  : secondaryBtnClass
              }`}
              title="Müşteri Teklifi ve PDF Çıktı Ekranına Geç"
            >
              <FileText className={`w-3.5 h-3.5 ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`} />
              <span>Teklif Hazırla</span>
            </button>
          )}

          {onNavigateToSite && (
            <button
              type="button"
              onClick={onNavigateToSite}
              className={`min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${focusRingClass} ${
                activeStage === 9
                  ? isDark
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : secondaryBtnClass
              }`}
              title="Şantiye Aşamasına Geçiş Yap"
            >
              <span>Şantiye</span>
              <ArrowRight className={`w-3.5 h-3.5 ${isDark ? 'text-emerald-300' : 'text-emerald-600'}`} />
            </button>
          )}

          {onQuickSave && (
            <button
              type="button"
              onClick={onQuickSave}
              disabled={isSaving}
              className={`min-h-10 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white border border-indigo-600 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 sm:ml-auto ${focusRingClass}`}
              title="Projeyi Kaydet ve Hesaplamayı Güncelle"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Kaydediliyor...' : 'Kaydet'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
