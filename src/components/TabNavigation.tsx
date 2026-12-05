import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { TabConfig, TabId } from '../config/tabs';
import { AppTheme } from '../types';

interface TabNavigationProps {
  activeTab: TabId;
  tabs: TabConfig[];
  onNavigate: (tabId: TabId) => void;
  theme: AppTheme;
  internalStep?: number;
  totalInternalSteps?: number;
  stepLabels?: string[];
  onInternalStepChange?: (step: number) => void;
}

export const TabNavigation: React.FC<TabNavigationProps> = React.memo(({
  activeTab,
  tabs,
  onNavigate,
  theme,
  internalStep,
  totalInternalSteps,
  stepLabels,
  onInternalStepChange,
}) => {
  const studioTabs = tabs.filter(t => t.visible && t.category === 'project_studio').sort((a, b) => a.order - b.order);
  const currentIndex = studioTabs.findIndex(t => t.id === activeTab);
  
  if (currentIndex === -1) return null;

  const isGray = theme === 'gray';
  const isDark = theme === 'dark';

  // Wizard logic: If we are in an internal step and not at the boundaries, we navigate internally.
  const isInternal = internalStep !== undefined && totalInternalSteps !== undefined && onInternalStepChange;
  
  const handlePrev = () => {
    if (isInternal && internalStep > 1) {
      onInternalStepChange(internalStep - 1);
    } else {
      const prevTab = currentIndex > 0 ? studioTabs[currentIndex - 1] : null;
      if (prevTab) onNavigate(prevTab.id);
    }
  };

  const handleNext = () => {
    if (isInternal && internalStep < totalInternalSteps) {
      onInternalStepChange(internalStep + 1);
    } else {
      const nextTab = currentIndex < studioTabs.length - 1 ? studioTabs[currentIndex + 1] : null;
      if (nextTab) onNavigate(nextTab.id);
    }
  };

  const prevTab = currentIndex > 0 ? studioTabs[currentIndex - 1] : null;
  const nextTab = currentIndex < studioTabs.length - 1 ? studioTabs[currentIndex + 1] : null;

  const showPrev = (isInternal && internalStep > 1) || prevTab;
  const showNext = (isInternal && internalStep < totalInternalSteps) || nextTab;

  const prevLabel = (isInternal && internalStep > 1) 
    ? (stepLabels?.[internalStep - 2] ? `${stepLabels[internalStep - 2]}` : `Adım ${internalStep - 1}`)
    : (prevTab ? prevTab.shortLabel : '');
    
  const nextLabel = (isInternal && internalStep < totalInternalSteps)
    ? (stepLabels?.[internalStep] ? `${stepLabels[internalStep]}` : `Adım ${internalStep + 1}`)
    : (nextTab ? nextTab.shortLabel : '');

  const focusRingClass = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-950'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';

  return (
    <div className={`mt-auto pt-8 pb-10 border-t flex items-center justify-between gap-4 print:hidden w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 ${
      isDark ? 'border-slate-800' : isGray ? 'border-slate-300' : 'border-slate-200'
    }`}>
      <div className="shrink min-w-0">
        {showPrev && (
          <button
            type="button"
            onClick={handlePrev}
            className={`flex items-center gap-2 sm:gap-3 px-3 sm:px-6 py-2.5 sm:py-3.5 rounded-2xl border transition-colors group min-w-[120px] sm:min-w-[200px] cursor-pointer active:scale-95 ${focusRingClass} ${
              isDark
                ? 'bg-slate-900 text-slate-200 border-slate-700 hover:bg-slate-800'
                : isGray
                ? 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 shadow-sm'
            }`}
          >
            <ChevronLeft className="w-5 h-5 text-slate-400 group-hover:text-indigo-600 transition-colors shrink-0" />
            <div className="text-left min-w-0">
              <span className="block text-[10px] font-semibold text-slate-400 mb-0.5">
                {isInternal && internalStep > 1 ? 'Geri Dön' : 'Önceki Sekme'}
              </span>
              <span className={`block text-xs sm:text-sm font-bold truncate ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>{prevLabel}</span>
            </div>
          </button>
        )}
      </div>

      <div className="hidden md:flex flex-col items-center shrink-0">
        <div className="mb-1.5">
          <span className={`text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {isInternal ? 'Kurulum Aşaması' : 'Genel Süreç'}
          </span>
        </div>
        {isInternal && totalInternalSteps ? (
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-1.5">
              {Array.from({ length: totalInternalSteps }).map((_, idx) => {
                const stepNum = idx + 1;
                const isPast = stepNum < internalStep;
                const isCurr = stepNum === internalStep;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-current={isCurr ? 'step' : undefined}
                    aria-label={`Adım ${stepNum}${stepLabels?.[idx] ? `: ${stepLabels[idx]}` : ''}`}
                    onClick={() => onInternalStepChange && onInternalStepChange(stepNum)}
                    className={`h-2 rounded-full transition-colors cursor-pointer ${focusRingClass} ${
                      isCurr
                        ? 'w-6 bg-indigo-600'
                        : isPast
                        ? 'w-2 bg-indigo-300 hover:bg-indigo-400'
                        : isDark
                        ? 'w-2 bg-slate-700 hover:bg-slate-600'
                        : 'w-2 bg-slate-200 hover:bg-slate-300'
                    }`}
                    title={`Adım ${stepNum}: ${stepLabels?.[idx] || ''}`}
                  />
                );
              })}
            </div>
            <span className={`text-xs font-semibold tabular-nums ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
              {stepLabels?.[internalStep - 1] ? `${internalStep}. ${stepLabels[internalStep - 1]}` : `${internalStep} / ${totalInternalSteps}`}
            </span>
          </div>
        ) : (
          <div className={`text-sm font-bold font-mono tabular-nums ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
            {currentIndex + 1} / {studioTabs.length}
          </div>
        )}
      </div>

      <div className="shrink min-w-0">
        {showNext && (
          <button
            type="button"
            onClick={handleNext}
            className={`flex items-center gap-2 sm:gap-3 px-3 sm:px-6 py-2.5 sm:py-3.5 rounded-2xl border transition-colors group min-w-[120px] sm:min-w-[200px] cursor-pointer active:scale-95 ${focusRingClass} ${
              isGray
                ? 'bg-indigo-600 text-white border-indigo-500 hover:bg-indigo-700'
                : 'bg-indigo-600 text-white border-indigo-500 hover:bg-indigo-700 shadow-md shadow-indigo-600/20'
            }`}
          >
            <div className="text-right min-w-0">
              <span className="block text-[10px] font-semibold text-indigo-200 mb-0.5">
                {isInternal && internalStep < totalInternalSteps ? 'Sıradaki Adım' : 'Sonraki Sekme'}
              </span>
              <span className="block text-xs sm:text-sm font-bold truncate">{nextLabel}</span>
            </div>
            <ChevronRight className="w-5 h-5 text-indigo-200 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>
        )}
      </div>
    </div>
  );
});

TabNavigation.displayName = 'TabNavigation';
