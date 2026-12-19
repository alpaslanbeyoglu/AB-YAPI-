import React from 'react';
import { WORKBENCH_STAGES } from '../../config/tabs';
import { ProjectParams, CalculationResult, AppTheme } from '../../types';
import { resolveSelectedProjectType } from '../../utils/workbenchHelpers';
import { WorkbenchEvaluation, WorkbenchStageNavigationOptions } from './WorkbenchLiveSummary';
import {
  FileUp,
  Save,
  CheckCircle2,
  Clock,
  AlertCircle,
  Lock,
  Check,
} from 'lucide-react';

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

const COMPACT_STAGE_LABELS: Record<number, string> = {
  1: 'Kimlik',
  2: 'Arsa & İmar',
  3: 'Mimari',
  4: 'Malik & Paylaşım',
  5: '3D Model',
  6: 'Şartname',
  7: 'Maliyet',
  8: 'Teklif',
  9: 'Şantiye',
};

const getModelLabel = (params: ProjectParams): string => {
  const resolved = resolveSelectedProjectType(params);
  if (resolved === 'kentsel_imar') return 'Kentsel Dönüşüm + İmar';
  if (resolved === 'kat_karsiligi') return `Kat Karşılığı (%${params.contractorShareRate ?? 50})`;
  if (resolved === 'muteahhitlik') return 'Anahtar Teslim';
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
  onSelectStage,
  onOpenTransferModal,
  onQuickSave,
  isSaving = false,
}) => {
  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const bgCard = isDark
    ? 'bg-slate-900 border-slate-800'
    : isGray
    ? 'bg-white border-slate-300'
    : 'bg-white border-stone-200/90 arch-card';
  const textTitle = isDark ? 'text-slate-100' : 'text-zinc-900';
  const textMuted = isDark ? 'text-slate-400' : 'text-stone-500';
  const dividerClass = isDark ? 'border-slate-800' : isGray ? 'border-slate-300' : 'border-stone-200/80';
  const focusRingClass = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-900'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-800 focus-visible:ring-offset-1';
  const secondaryBtnClass = isDark
    ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
    : 'bg-white hover:bg-stone-50 text-zinc-700 border-stone-200';

  const projectName = params.projectName?.trim() || 'İsimsiz Proje';
  const modelLabel = getModelLabel(params);
  const firstCritical = evaluation?.issues.find((i) => i.severity === 'critical');
  const criticalCount = evaluation?.issues.filter((i) => i.severity === 'critical').length || 0;

  return (
    <div className={`${bgCard} rounded-2xl border overflow-hidden`}>
      {/* Üst Satır: Proje Kimliği + Canlı Metrikler + Global Aksiyonlar */}
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Sol: Proje Adı, Durum ve Model */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h1
            className={`text-base sm:text-lg font-extrabold tracking-tight ${textTitle} truncate max-w-[260px] sm:max-w-[340px]`}
            title={projectName}
          >
            {projectName}
          </h1>

          <span
            className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border inline-flex items-center gap-1 shrink-0 ${
              isProjectSaved
                ? isDark
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : isDark
                ? 'bg-slate-800 text-slate-300 border-slate-700'
                : 'bg-stone-100 text-stone-600 border-stone-200'
            }`}
          >
            {isProjectSaved ? (
              <CheckCircle2 className="w-3 h-3" />
            ) : (
              <Clock className="w-3 h-3" />
            )}
            {isProjectSaved ? 'Kayıtlı' : 'Taslak'}
          </span>

          <span
            className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border shrink-0 ${
              isDark
                ? 'bg-amber-500/10 text-amber-300 border-amber-500/25'
                : 'bg-amber-50/80 text-amber-900 border-amber-200/80'
            }`}
          >
            {modelLabel}
          </span>
        </div>

        {/* Orta-Sağ: Salt Okunur Kompakt Metrik Bandı */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs tabular-nums">
          <div className="hidden xl:flex items-center gap-3.5">
            <span className={textMuted}>
              Arsa <strong className={`font-mono ${textTitle}`}>{(params.landArea || 0).toLocaleString('tr-TR')} m²</strong>
            </span>
            <span className={textMuted}>
              İnşaat <strong className={`font-mono ${textTitle}`}>{Math.round(results.totalArea || 0).toLocaleString('tr-TR')} m²</strong>
            </span>
            <span className={textMuted}>
              Bölüm <strong className={`font-mono ${textTitle}`}>{results.flatCount || 0}</strong>
            </span>
            <span className={textMuted}>
              Teklif{' '}
              <strong className={`font-mono ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                {Math.round(results.grandTotal || 0).toLocaleString('tr-TR')} ₺
              </strong>
            </span>
          </div>

          {/* Sağ: Eksik Göstergesi + İçe/Dışa Aktar + Kaydet */}
          <div className="flex items-center gap-2">
            {evaluation && criticalCount > 0 && firstCritical && (
              <button
                type="button"
                onClick={() => onSelectStage?.(firstCritical.stage, firstCritical.focusFieldId)}
                className={`min-h-9 px-2.5 py-1.5 text-xs font-semibold rounded-xl border inline-flex items-center gap-1.5 cursor-pointer transition-colors tabular-nums ${focusRingClass} ${
                  isDark
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30 hover:bg-rose-500/25'
                    : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                }`}
                title={`İlk eksik alana git: ${firstCritical.message}`}
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{criticalCount} Eksik</span>
              </button>
            )}

            {onOpenTransferModal && (
              <button
                type="button"
                onClick={onOpenTransferModal}
                className={`min-h-9 px-3 py-1.5 border rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${focusRingClass} ${secondaryBtnClass}`}
                title="Projeyi İçe veya Dışa Aktar"
              >
                <FileUp className={`w-3.5 h-3.5 ${textMuted}`} />
                <span className="hidden sm:inline">Aktar</span>
              </button>
            )}

            {onQuickSave && (
              <button
                type="button"
                onClick={onQuickSave}
                disabled={isSaving}
                className={`min-h-9 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${focusRingClass} ${
                  isDark
                    ? 'bg-zinc-100 hover:bg-white text-zinc-950 border border-zinc-100'
                    : 'bg-zinc-900 hover:bg-zinc-800 text-white border border-zinc-900'
                }`}
                title="Projeyi Kaydet"
              >
                <Save className={`w-3.5 h-3.5 ${isDark ? 'text-amber-600' : 'text-amber-400'}`} />
                <span>{isSaving ? 'Kaydediliyor...' : 'Kaydet'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Alt Satır: Tek Merkezli Yatay 1→9 Aşama Çubuğu */}
      {onSelectStage && (
        <nav
          aria-label="Proje aşamaları"
          className={`border-t px-3 py-2 overflow-x-auto no-scrollbar ${dividerClass} ${
            isDark ? 'bg-slate-950/40' : 'bg-stone-50/90'
          }`}
        >
          <ol className="flex items-center gap-1 min-w-max">
            {WORKBENCH_STAGES.map((stage) => {
              const stageEval = evaluation?.stages?.[stage.id];
              const isActive = activeStage === stage.id;
              const isLocked = stageEval?.canEnter === false || stageEval?.status === 'locked';
              const isCompleted = stageEval?.status === 'completed';
              const needsCheck =
                !isLocked && (stageEval?.status === 'needs_check' || Boolean(stageEval?.hasUpstreamChange));
              const shortLabel = COMPACT_STAGE_LABELS[stage.id] || stage.title;

              return (
                <li key={stage.id} className="shrink-0">
                  <button
                    type="button"
                    aria-current={isActive ? 'step' : undefined}
                    aria-disabled={isLocked ? true : undefined}
                    onClick={() => onSelectStage(stage.id)}
                    title={
                      isLocked
                        ? stageEval?.lockedReason || 'Önceki zorunlu aşamayı tamamlayın'
                        : needsCheck
                        ? stageEval?.needsReviewReason || 'Üst aşama değişti, kontrol edin'
                        : stage.title
                    }
                    className={`min-h-8 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${focusRingClass} ${
                      isActive
                        ? isDark
                          ? 'bg-zinc-100 text-zinc-950 shadow-2xs'
                          : 'bg-zinc-900 text-white shadow-2xs'
                        : isLocked
                        ? isDark
                          ? 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/60'
                          : 'text-stone-400 hover:text-stone-600 hover:bg-stone-100'
                        : isDark
                        ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                        : 'text-stone-600 hover:text-zinc-900 hover:bg-white'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full text-[11px] font-bold font-mono inline-flex items-center justify-center shrink-0 ${
                        isActive
                          ? isDark
                            ? 'bg-zinc-900 text-amber-400'
                            : 'bg-amber-400 text-zinc-950'
                          : isLocked
                          ? isDark
                            ? 'bg-slate-800 text-slate-500'
                            : 'bg-stone-200/80 text-stone-400'
                          : isCompleted
                          ? isDark
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-emerald-100 text-emerald-700'
                          : needsCheck
                          ? isDark
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-amber-100 text-amber-700'
                          : isDark
                          ? 'bg-slate-800 text-slate-400'
                          : 'bg-stone-200/70 text-stone-600'
                      }`}
                    >
                      {isLocked ? (
                        <Lock className="w-2.5 h-2.5" />
                      ) : isCompleted ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        stage.id
                      )}
                    </span>
                    <span>{shortLabel}</span>
                    {needsCheck && !isActive && (
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      )}
    </div>
  );
};
