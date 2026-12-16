import React, { useMemo } from 'react';
import { ProjectParams, CalculationResult, AppTheme } from '../../types';
import {
  BarChart3,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  ArrowRight,
  FileText,
  Lock,
} from 'lucide-react';
import {
  evaluateWorkbenchProject,
  WorkbenchEvaluation,
  WorkbenchStageNavigationOptions,
} from '../../utils/stageGatekeeper';

export * from '../../utils/stageGatekeeper';

interface WorkbenchLiveSummaryProps {
  params: ProjectParams;
  results: CalculationResult;
  theme?: AppTheme;
  activeStage?: number;
  isProjectSaved?: boolean;
  evaluation?: WorkbenchEvaluation;
  onSelectStage?: (
    stage: number,
    focusFieldId?: string,
    options?: WorkbenchStageNavigationOptions
  ) => void;
}

export const WorkbenchLiveSummary: React.FC<WorkbenchLiveSummaryProps> = ({
  params,
  results,
  theme = 'light',
  activeStage = 1,
  isProjectSaved = false,
  evaluation: propEvaluation,
  onSelectStage,
}) => {
  const [showAllIssues, setShowAllIssues] = React.useState(false);

  const isDark = theme === 'dark';
  const isGray = theme === 'gray';
  const bgCard = isDark
    ? 'bg-slate-900 border-slate-800'
    : isGray
    ? 'bg-white border-slate-300'
    : 'bg-white border-slate-200/90 shadow-xs';
  const textTitle = isDark ? 'text-slate-100' : 'text-slate-900';
  const textMuted = isDark ? 'text-slate-400' : 'text-slate-500';
  const dividerClass = isDark ? 'border-slate-800' : isGray ? 'border-slate-300' : 'border-slate-100';
  const focusRingClass = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-900'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';

  const evaluation = useMemo(
    () => propEvaluation || evaluateWorkbenchProject(params, results, isProjectSaved),
    [propEvaluation, params, results, isProjectSaved]
  );

  const totalArea = results.totalArea || 0;
  const baseArea = results.baseArea || params.baseBuildArea || 0;
  const subTotalCost = results.subTotalCost || 0;
  const grandTotal = results.grandTotal || 0;
  const profitAmount = results.profitAmount || 0;
  const flatCount = results.flatCount || 0;
  const grossCostPerSqM = results.grossCostPerSqM || 0;
  const netCostPerSqM = results.netCostPerSqM || 0;
  const finalMonths = results.finalMonths || 0;

  const taksPercent =
    params.landArea && params.landArea > 0 ? (baseArea / params.landArea) * 100 : 0;
  const kaksRatio =
    params.landArea && params.landArea > 0 ? totalArea / params.landArea : 0;

  const criticalCount = evaluation.issues.filter((i) => i.severity === 'critical').length;
  const visibleIssues = showAllIssues ? evaluation.issues : evaluation.issues.slice(0, 6);
  const hiddenIssueCount = Math.max(0, evaluation.issues.length - 6);

  return (
    <div className={`${bgCard} rounded-2xl p-4 border space-y-3.5`}>
      {/* Başlık & Hazırlık Durumu */}
      <div className={`flex items-center justify-between border-b pb-2.5 ${dividerClass}`}>
        <h3 className={`text-xs font-black uppercase tracking-wider ${textTitle} flex items-center gap-1.5`}>
          <BarChart3 className={`w-4 h-4 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
          Karar Özeti
        </h3>
        <span
          className={`text-[11px] font-bold px-2 py-0.5 rounded-md border tabular-nums ${
            evaluation.isOfferReady
              ? isDark
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : isDark
              ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
              : 'bg-rose-50 text-rose-700 border-rose-200'
          }`}
        >
          {evaluation.isOfferReady ? 'Teklife Hazır' : `${criticalCount} Zorunlu Eksik`}
        </span>
      </div>

      {/* Zorunlu vs İsteğe Bağlı Tamamlanma Çubuğu */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] tabular-nums">
          <span className={`font-bold ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
            Zorunlu Veriler:{' '}
            <strong className={`font-mono ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
              %{evaluation.requiredPercent}
            </strong>
            <span className={`${textMuted} font-normal ml-1`}>
              ({evaluation.requiredCompleted}/{evaluation.requiredTotal})
            </span>
          </span>
          <span className={`text-[11px] font-semibold ${textMuted}`}>
            Detay: {evaluation.optionalCompleted}/{evaluation.optionalTotal}
          </span>
        </div>
        <div className={`h-1.5 w-full rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}>
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              evaluation.isOfferReady ? 'bg-emerald-500' : 'bg-indigo-600'
            }`}
            style={{ width: `${evaluation.requiredPercent}%` }}
          />
        </div>
      </div>

      {/* Finansal Karar Bloğu */}
      <div
        className={`p-3.5 rounded-xl border space-y-2.5 tabular-nums ${
          isDark
            ? 'bg-slate-800/80 border-indigo-500/30'
            : 'bg-indigo-50/50 border-indigo-200/80'
        }`}
      >
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <div className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
              Hedef Teklif Bedeli
            </div>
            <div className={`text-lg font-black font-mono leading-tight mt-0.5 ${isDark ? 'text-white' : 'text-indigo-950'}`}>
              {grandTotal > 0 ? `${Math.round(grandTotal).toLocaleString('tr-TR')} ₺` : '0 ₺'}
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className={`text-[11px] font-semibold ${textMuted}`}>Birim m²</div>
            <div className={`text-xs font-black font-mono ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
              {Math.round(grossCostPerSqM).toLocaleString('tr-TR')} ₺
            </div>
          </div>
        </div>

        <div className={`pt-2 border-t space-y-1.5 text-xs ${isDark ? 'border-slate-700' : 'border-indigo-200/60'}`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`font-medium ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>Net Yapım Maliyeti</span>
            <span className={`font-mono font-bold ${textTitle}`}>
              {Math.round(subTotalCost).toLocaleString('tr-TR')} ₺
              <span className={`text-[11px] font-normal ml-1 ${textMuted}`}>
                ({Math.round(netCostPerSqM).toLocaleString('tr-TR')} ₺/m²)
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className={`font-medium ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>Müteahhit Kâr Payı</span>
            <span className={`font-mono font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
              {Math.round(profitAmount).toLocaleString('tr-TR')} ₺
            </span>
          </div>
        </div>
      </div>

      {/* Fiziksel & İmar Özeti */}
      <div
        className={`grid grid-cols-2 gap-2.5 p-3 rounded-xl border text-xs tabular-nums ${
          isDark
            ? 'bg-slate-950/60 border-slate-800'
            : 'bg-slate-50/80 border-slate-200/70'
        }`}
      >
        <div>
          <div className={`text-[11px] font-semibold ${textMuted}`}>Toplam İnşaat</div>
          <div className={`font-mono font-black ${textTitle}`}>
            {Math.round(totalArea).toLocaleString('tr-TR')} m²
          </div>
        </div>
        <div>
          <div className={`text-[11px] font-semibold ${textMuted}`}>Bağımsız Bölüm</div>
          <div className={`font-mono font-black ${textTitle}`}>{flatCount} Adet</div>
        </div>
        <div>
          <div className={`text-[11px] font-semibold ${textMuted}`}>Teslim Süresi</div>
          <div className={`font-mono font-black ${textTitle}`}>{finalMonths} Ay</div>
        </div>
        <div>
          <div className={`text-[11px] font-semibold ${textMuted}`}>TAKS / Emsal</div>
          <div className={`font-mono font-black ${textTitle}`}>
            {params.landArea && params.landArea > 0
              ? `%${taksPercent.toFixed(0)} / ${kaksRatio.toFixed(2)}`
              : '—'}
          </div>
        </div>
      </div>

      {/* Tek Merkezli Akıllı Proje Kontrolleri (Tıklanabilir Yönlendirme) */}
      <div className={`space-y-2 pt-2.5 border-t ${dividerClass}`}>
        <div className={`text-xs font-bold flex items-center justify-between ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
          <span className="flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
            Akıllı Proje Kontrolü
          </span>
          {evaluation.issues.length > 0 && (
            <span className={`text-[11px] font-medium tabular-nums ${textMuted}`}>
              {evaluation.issues.length} kontrol
            </span>
          )}
        </div>

        {evaluation.issues.length === 0 ? (
          <div
            className={`p-2.5 rounded-xl border text-xs flex items-center gap-2 ${
              isDark
                ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/30'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Zorunlu alanlar ve imar sınırları tutarlı.</span>
          </div>
        ) : (
          <div className="space-y-1.5">
            {visibleIssues.map((item) => {
              const isCritical = item.severity === 'critical';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectStage?.(item.stage, item.focusFieldId)}
                  className={`w-full min-h-10 text-left p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer group ${focusRingClass} ${
                    isCritical
                      ? isDark
                        ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 border-rose-500/30'
                        : 'bg-rose-50/80 hover:bg-rose-100/80 text-rose-950 border-rose-200'
                      : isDark
                      ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 border-amber-500/30'
                      : 'bg-amber-50/90 hover:bg-amber-100/80 text-amber-950 border-amber-200'
                  }`}
                >
                  <span className="flex items-start gap-1.5 min-w-0">
                    {isCritical ? (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                    )}
                    <span className="leading-snug">{item.message}</span>
                  </span>
                  <span
                    className={`text-[11px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                      isCritical
                        ? isDark
                          ? 'bg-slate-900 text-rose-300 border-rose-500/40'
                          : 'bg-white text-rose-700 border-rose-200 group-hover:border-rose-400'
                        : isDark
                        ? 'bg-slate-900 text-amber-300 border-amber-500/40'
                        : 'bg-white text-amber-700 border-amber-200 group-hover:border-amber-400'
                    }`}
                  >
                    {item.stageLabel} →
                  </span>
                </button>
              );
            })}

            {hiddenIssueCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAllIssues((prev) => !prev)}
                className={`w-full min-h-9 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${focusRingClass} ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {showAllIssues
                  ? 'Daha az göster'
                  : `+${hiddenIssueCount} kontrol daha göster`}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Teklif Ekranına Hızlı Geçiş CTA */}
      {activeStage !== 8 && onSelectStage && (
        <button
          type="button"
          onClick={() => onSelectStage(8, undefined, { stage8SubView: 'offer' })}
          title={evaluation.stages[8]?.lockedReason || 'Müşteri teklifi ve sözleşme aşamasına geç'}
          className={`w-full min-h-10 py-2.5 px-3.5 rounded-xl text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${focusRingClass} ${
            evaluation.stages[8]?.canEnter && evaluation.isOfferReady
              ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
              : evaluation.stages[8]?.canEnter
              ? isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700'
                : 'bg-slate-900 hover:bg-slate-800 text-white'
              : isDark
              ? 'bg-slate-800/70 hover:bg-slate-800 text-slate-300 border border-slate-700'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            {evaluation.stages[8]?.canEnter ? (
              <FileText className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 shrink-0 text-amber-500" />
            )}
            <span className="truncate">
              {evaluation.stages[8]?.canEnter
                ? evaluation.isOfferReady
                  ? 'Müşteri Teklifine Geç (Hazır)'
                  : 'Teklif ve Sözleşmeye Geç (8. Aşama)'
                : evaluation.stages[8]?.blockedByStages?.length
                ? `Kilitli · Önce ${evaluation.stages[8].blockedByStages[0]}. Aşama`
                : 'Teklif Kilitli (Ön Koşullar Eksik)'}
            </span>
          </span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      )}
    </div>
  );
};
