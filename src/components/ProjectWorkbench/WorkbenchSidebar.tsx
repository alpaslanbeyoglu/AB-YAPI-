import React, { useMemo } from 'react';
import { ProjectParams, CalculationResult, AppTheme } from '../../types';
import { WORKBENCH_STAGES } from '../../config/tabs';
import { evaluateWorkbenchProject, StageStatus, WorkbenchEvaluation } from './WorkbenchLiveSummary';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  ChevronRight,
  PanelLeftClose,
  Lock,
} from 'lucide-react';

interface WorkbenchSidebarProps {
  activeWorkbenchStage: number;
  onSelectWorkbenchStage: (stage: number) => void;
  onClose?: () => void;
  params: ProjectParams;
  results: CalculationResult;
  isProjectSaved?: boolean;
  evaluation?: WorkbenchEvaluation;
  theme?: AppTheme;
}

export const WorkbenchSidebar: React.FC<WorkbenchSidebarProps> = ({
  activeWorkbenchStage,
  onSelectWorkbenchStage,
  onClose,
  params,
  results,
  isProjectSaved = false,
  evaluation: propEvaluation,
  theme = 'light',
}) => {
  const isGray = theme === 'gray';
  const isDark = theme === 'dark';
  const bgCard = isDark
    ? 'bg-slate-900 border-slate-800'
    : isGray
    ? 'bg-white border-slate-300'
    : 'bg-white border-slate-200/90 shadow-xs';
  const textTitle = isDark ? 'text-slate-100' : 'text-slate-900';
  const focusRingClass = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-900'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';

  const evaluation = useMemo(
    () => propEvaluation || evaluateWorkbenchProject(params, results, isProjectSaved),
    [propEvaluation, params, results, isProjectSaved]
  );

  const stages = WORKBENCH_STAGES;

  const statusMeta: Record<StageStatus, { label: string }> = {
    completed: { label: 'Tamamlandı' },
    in_progress: { label: 'Devam ediyor' },
    needs_check: { label: 'Kontrol gerekli' },
    incomplete: { label: 'Eksik' },
    locked: { label: 'Kilitli (Ön aşama eksik)' },
  };

  return (
    <nav
      aria-label="Proje akış aşamaları"
      className={`${bgCard} rounded-2xl p-3 border space-y-2`}
    >
      <div
        className={`px-2 py-1.5 border-b flex items-center justify-between gap-2 ${
          isDark
            ? 'border-slate-800'
            : isGray
            ? 'border-slate-300'
            : 'border-slate-200/80'
        }`}
      >
        <div className="min-w-0">
          <h3 className={`text-xs font-bold tracking-tight ${textTitle} truncate`}>
            Proje Akış Şeması
          </h3>
          <p className={`text-[11px] tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Zorunlu: <strong className={isDark ? 'text-indigo-300 font-mono' : 'text-indigo-700 font-mono'}>%{evaluation.requiredPercent}</strong>
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`text-xs font-bold font-mono tabular-nums ${
              isDark ? 'text-indigo-300' : 'text-indigo-700'
            }`}
          >
            {evaluation.completedStageCount}/9
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${focusRingClass} ${
                isDark
                  ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
              }`}
              title="Akış şemasını kapat ve sol menüyü genişlet"
              aria-label="Proje akış şemasını kapat"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-1">
        {stages.map((stage) => {
          const Icon = stage.icon;
          const stageEval = evaluation.stages[stage.id] || {
            id: stage.id,
            status: 'incomplete' as StageStatus,
            isOptional: false,
            issueCount: 0,
            canEnter: true,
            blockedByStages: [],
          };
          const status = stageEval.status;
          const isActive = activeWorkbenchStage === stage.id;
          const isLocked = status === 'locked' || stageEval.canEnter === false;
          const isCompleted = status === 'completed';
          const isCheck = status === 'needs_check' || Boolean(stageEval.hasUpstreamChange);

          const subtitleText = isLocked
            ? stageEval.blockedByStages.length > 0
              ? `Kilitli · Önce ${stageEval.blockedByStages[0]}. Aşama`
              : stage.id === 9
              ? 'Kilitli · Önce arşive kaydedin'
              : 'Kilitli · Ön koşul eksik'
            : isCheck && stageEval.hasUpstreamChange
            ? 'Üst aşama değişti · Kontrol edin'
            : stageEval.isOptional && !isCompleted && !isCheck
            ? `${stage.desc} (İsteğe bağlı)`
            : stage.desc;

          return (
            <button
              key={stage.id}
              type="button"
              aria-current={isActive ? 'step' : undefined}
              aria-disabled={isLocked ? true : undefined}
              title={isLocked ? stageEval.lockedReason || statusMeta.locked.label : stage.desc}
              onClick={() => onSelectWorkbenchStage(stage.id)}
              className={`w-full text-left min-h-[40px] px-2.5 py-2 rounded-xl transition-colors flex items-center justify-between gap-2 cursor-pointer ${focusRingClass} ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                  : isLocked
                  ? isDark
                    ? 'bg-slate-950/60 hover:bg-slate-900 text-slate-400 border border-slate-800/80 opacity-75'
                    : 'bg-slate-50/70 hover:bg-slate-100/80 text-slate-500 border border-slate-200/70 opacity-80'
                  : isDark
                  ? 'bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800'
                  : isCompleted
                  ? 'bg-slate-50/80 hover:bg-slate-100 text-slate-800 border border-slate-200/70'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/50'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : isLocked
                      ? isDark
                        ? 'bg-slate-900 text-slate-500 border border-slate-800'
                        : 'bg-slate-100 text-slate-400 border border-slate-200'
                      : isCompleted
                      ? isDark
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                      : isCheck
                      ? isDark
                        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                        : 'bg-amber-50 text-amber-600 border border-amber-200'
                      : isDark
                      ? 'bg-slate-800 text-slate-400'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-xs font-bold truncate leading-tight tabular-nums ${
                      isActive ? 'text-white' : isLocked ? (isDark ? 'text-slate-400' : 'text-slate-500') : textTitle
                    }`}
                  >
                    {stage.title}
                  </div>
                  <div
                    className={`text-[11px] truncate leading-tight mt-0.5 ${
                      isActive
                        ? 'text-indigo-100'
                        : isCheck
                        ? isDark
                          ? 'text-amber-300'
                          : 'text-amber-700'
                        : isDark
                        ? 'text-slate-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {subtitleText}
                  </div>
                </div>
              </div>

              <div
                className="shrink-0 flex items-center gap-1"
                title={stageEval.lockedReason || statusMeta[status].label}
              >
                {isLocked ? (
                  <Lock className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                ) : isCompleted ? (
                  <CheckCircle2
                    className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-emerald-500'}`}
                  />
                ) : isCheck ? (
                  <AlertCircle
                    className={`w-3.5 h-3.5 ${isActive ? 'text-amber-200' : 'text-amber-500'}`}
                  />
                ) : (
                  <Clock
                    className={`w-3.5 h-3.5 ${
                      isActive
                        ? 'text-indigo-200'
                        : stageEval.isOptional
                        ? 'text-slate-400'
                        : 'text-amber-500'
                    }`}
                  />
                )}
                <ChevronRight className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
              </div>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
