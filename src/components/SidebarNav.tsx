import React,{ useEffect,useRef,useState } from 'react';
import {
Building2,
Check,
ChevronRight,
ChevronsUpDown,
Lock,
PanelLeft,
PanelLeftClose,
Plus,
Settings2,
} from 'lucide-react';
import { Logo } from './Logo';
import {
  APP_BUILD_SHA,
  APP_VERSION_DETAIL,
  APP_VERSION_LABEL,
  APP_VERSION_SHORT,
} from '../config/appVersion';
import { STANDALONE_TAB_TO_WORKBENCH_STAGE,TabCategoryId,TabConfig,TabId } from '../config/tabs';
import { AppTheme,SavedProjectData } from '../types';
import { normalizeArchiveAddressKey } from '../utils/projectArchive';
import { WorkbenchEvaluation } from './ProjectWorkbench/WorkbenchLiveSummary';

interface CategorizedTabGroup {
  id: TabCategoryId;
  label: string;
  badge: string;
  tabs: TabConfig[];
}

export interface SidebarNavProps {
  categorizedTabs: CategorizedTabGroup[];
  activeTab: TabId;
  isStudioContextActive: boolean;
  activeSidebarStage: number | null;
  sidebarOpen: boolean;
  theme: AppTheme;
  archiveProjectCount: number;
  activeProjectName: string;
  activeProjectAddress: string;
  projects: SavedProjectData[];
  onToggleSidebar: () => void;
  onSelectTab: (tabId: TabId) => void;
  onSelectWorkbenchStage: (stage: number) => void;
  onSelectProject: (project: SavedProjectData) => void;
  onNewProject: () => void;
  onOpenMenuSettings?: () => void;
  userPhotoUrl?: string | null;
  userName?: string | null;
  evaluation?: WorkbenchEvaluation;
}

interface CollapsedTooltipState {
  label: string;
  detail?: string;
  top: number;
  left: number;
}

export const SidebarNav: React.FC<SidebarNavProps> = React.memo(({
  categorizedTabs,
  activeTab,
  isStudioContextActive,
  activeSidebarStage,
  sidebarOpen,
  theme,
  archiveProjectCount,
  activeProjectName,
  activeProjectAddress,
  projects,
  onToggleSidebar,
  onSelectTab,
  onSelectWorkbenchStage,
  onSelectProject,
  onNewProject,
  onOpenMenuSettings,
  userPhotoUrl,
  userName,
  evaluation,
}) => {
  const isGray = theme === 'gray';
  const isDark = theme === 'dark';
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const [stageFlyoutPos, setStageFlyoutPos] = useState<{ top: number; left: number } | null>(null);
  const [collapsedTooltip, setCollapsedTooltip] = useState<CollapsedTooltipState | null>(null);
  const projectMenuRef = useRef<HTMLDivElement>(null);
  const projectTriggerRef = useRef<HTMLButtonElement>(null);
  const stageFlyoutRef = useRef<HTMLDivElement>(null);
  const stageTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setIsProjectMenuOpen(false);
    setStageFlyoutPos(null);
    setCollapsedTooltip(null);
  }, [sidebarOpen]);

  useEffect(() => {
    if (!isProjectMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        projectMenuRef.current &&
        !projectMenuRef.current.contains(event.target as Node)
      ) {
        setIsProjectMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsProjectMenuOpen(false);
        projectTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isProjectMenuOpen]);

  useEffect(() => {
    if (!stageFlyoutPos) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        stageFlyoutRef.current &&
        !stageFlyoutRef.current.contains(target) &&
        stageTriggerRef.current &&
        !stageTriggerRef.current.contains(target)
      ) {
        setStageFlyoutPos(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setStageFlyoutPos(null);
        stageTriggerRef.current?.focus();
      }
    };
    const handleResize = () => setStageFlyoutPos(null);

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [stageFlyoutPos]);

  const visibleCategories = categorizedTabs.filter((cat) => cat.tabs.length > 0);
  const workbenchTab = visibleCategories
    .flatMap((cat) => cat.tabs)
    .find((tab) => tab.id === 'kurulum');

  const trimmedName = activeProjectName.trim();
  const trimmedAddress = activeProjectAddress.trim();
  const isGenericUntitled =
    !trimmedName &&
    (!trimmedAddress || trimmedAddress === 'Yeni Kentsel Dönüşüm Projesi');
  const displayProjectTitle = isGenericUntitled
    ? 'Yeni Proje'
    : trimmedName || trimmedAddress;
  const displayProjectSubtitle = isGenericUntitled
    ? 'Arşivden seç veya yeni başlat'
    : trimmedAddress && trimmedAddress !== displayProjectTitle
    ? trimmedAddress
    : `${projects.length} kayıtlı proje`;

  const normalizedActiveAddress = normalizeArchiveAddressKey(trimmedAddress);

  const showCollapsedTooltip = (
    element: HTMLElement,
    label: string,
    detail?: string
  ) => {
    if (sidebarOpen || isProjectMenuOpen || stageFlyoutPos) return;
    const rect = element.getBoundingClientRect();
    setCollapsedTooltip({
      label,
      detail,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  };

  const hideCollapsedTooltip = () => {
    setCollapsedTooltip(null);
  };

  const handleToggleCollapsedStages = (buttonEl: HTMLButtonElement) => {
    setIsProjectMenuOpen(false);
    setCollapsedTooltip(null);
    if (stageFlyoutPos) {
      setStageFlyoutPos(null);
      return;
    }
    const rect = buttonEl.getBoundingClientRect();
    const estimatedHeight = 420;
    const top = Math.max(12, Math.min(rect.top, window.innerHeight - estimatedHeight - 12));
    setStageFlyoutPos({ top, left: rect.right + 10 });
  };

  const focusRingClass = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-900'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';

  const sectionDividerClass = isDark
    ? 'border-slate-800'
    : isGray
    ? 'border-slate-300'
    : 'border-slate-200/80';

  const popoverDividerClass = isDark
    ? 'border-slate-800'
    : isGray
    ? 'border-slate-200'
    : 'border-slate-100';

  return (
    <aside
      className={`hidden md:flex flex-col shrink-0 border-r transition-colors duration-150 print:hidden sticky top-0 h-screen z-20 ${
        sidebarOpen ? 'w-64' : 'w-16'
      } ${
        isDark
          ? 'bg-slate-900 border-slate-800 text-slate-100'
          : isGray
          ? 'bg-slate-100 border-slate-300 text-slate-900'
          : 'bg-white border-slate-200/80 text-slate-900'
      }`}
    >
      {/* Sidebar Logo & Branding Header */}
      <div
        className={`shrink-0 min-w-0 border-b ${sectionDividerClass} ${
          sidebarOpen
            ? 'h-16 flex items-center justify-between px-3.5'
            : 'py-2.5 flex flex-col items-center justify-center gap-2 px-2'
        }`}
      >
        {sidebarOpen ? (
          <div className="flex items-center gap-2 min-w-0 flex-1 pr-1 overflow-hidden">
            <Logo size="sm" variant="compact" theme={theme} />
          </div>
        ) : (
          <div className="flex items-center justify-center">
            <Logo size="sm" variant="icon" theme={theme} />
          </div>
        )}
        <button
          type="button"
          onClick={onToggleSidebar}
          onMouseEnter={(e) =>
            showCollapsedTooltip(e.currentTarget, 'Menüyü Genişlet')
          }
          onMouseLeave={hideCollapsedTooltip}
          onFocus={(e) =>
            showCollapsedTooltip(e.currentTarget, 'Menüyü Genişlet')
          }
          onBlur={hideCollapsedTooltip}
          aria-expanded={sidebarOpen}
          aria-label={sidebarOpen ? 'Menüyü Daralt' : 'Menüyü Genişlet'}
          className={`rounded-lg transition-colors flex items-center justify-center cursor-pointer active:scale-95 shrink-0 ${focusRingClass} ${
            sidebarOpen ? 'ml-1 w-8 h-8' : 'w-10 h-9'
          } ${
            isDark
              ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
              : isGray
              ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/80'
              : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
          }`}
          title={sidebarOpen ? 'Menüyü Daralt' : 'Menüyü Genişlet'}
        >
          {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Compact Active Project Context & Quick Switcher */}
      <div
        ref={projectMenuRef}
        className={`relative shrink-0 px-2.5 py-2.5 border-b ${sectionDividerClass}`}
      >
        {sidebarOpen ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <span
                className={`text-[11px] font-semibold ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Aktif Proje
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsProjectMenuOpen(false);
                  onNewProject();
                }}
                className={`inline-flex items-center gap-0.5 text-[11px] font-semibold rounded-md px-1.5 py-0.5 transition-colors cursor-pointer whitespace-nowrap ${focusRingClass} ${
                  isDark
                    ? 'text-indigo-400 hover:text-indigo-300 hover:bg-slate-800'
                    : 'text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50/80'
                }`}
                title="Yeni proje başlat"
              >
                <Plus className="w-3 h-3 shrink-0" />
                <span>Yeni</span>
              </button>
            </div>
            <button
              ref={projectTriggerRef}
              type="button"
              onClick={() => {
                setStageFlyoutPos(null);
                setCollapsedTooltip(null);
                setIsProjectMenuOpen((prev) => !prev);
              }}
              aria-expanded={isProjectMenuOpen}
              aria-haspopup="listbox"
              aria-label={`Aktif Proje: ${displayProjectTitle}. Proje değiştir`}
              title={`Aktif Proje: ${displayProjectTitle}`}
              className={`w-full text-left rounded-xl border px-2.5 py-2 transition-colors cursor-pointer flex items-center justify-between gap-2 ${focusRingClass} ${
                isProjectMenuOpen
                  ? isDark
                    ? 'border-indigo-500 bg-indigo-500/15'
                    : 'border-indigo-400 bg-indigo-50/60'
                  : isDark
                  ? 'border-slate-700 bg-slate-800/70 hover:bg-slate-800'
                  : isGray
                  ? 'border-slate-300 bg-white/90 hover:bg-white'
                  : 'border-slate-200 bg-slate-50/80 hover:bg-slate-100/80'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    isDark ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-50 text-indigo-600'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1 leading-tight">
                  <span
                    className={`block text-xs font-bold truncate ${
                      isDark ? 'text-slate-100' : 'text-slate-900'
                    }`}
                  >
                    {displayProjectTitle}
                  </span>
                  <span
                    className={`block text-[11px] truncate mt-0.5 tabular-nums ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {displayProjectSubtitle}
                  </span>
                </div>
              </div>
              <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>
          </div>
        ) : (
          <button
            ref={projectTriggerRef}
            type="button"
            onClick={() => {
              setStageFlyoutPos(null);
              setCollapsedTooltip(null);
              setIsProjectMenuOpen((prev) => !prev);
            }}
            onMouseEnter={(e) =>
              showCollapsedTooltip(e.currentTarget, displayProjectTitle, displayProjectSubtitle)
            }
            onMouseLeave={hideCollapsedTooltip}
            onFocus={(e) =>
              showCollapsedTooltip(e.currentTarget, displayProjectTitle, displayProjectSubtitle)
            }
            onBlur={hideCollapsedTooltip}
            aria-expanded={isProjectMenuOpen}
            aria-haspopup="listbox"
            aria-label={`Aktif Proje: ${displayProjectTitle}`}
            title={`Aktif Proje: ${displayProjectTitle}`}
            className={`w-full h-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${focusRingClass} ${
              isProjectMenuOpen
                ? isDark
                  ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                  : 'border-indigo-400 bg-indigo-50 text-indigo-700'
                : isDark
                ? 'border-slate-700 bg-slate-800/70 text-slate-200 hover:bg-slate-800'
                : isGray
                ? 'border-slate-300 bg-white/90 text-slate-700 hover:bg-white'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Building2 className={`w-4 h-4 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
          </button>
        )}

        {isProjectMenuOpen && (
          <div
            role="listbox"
            aria-label="Projeler arasında hızlı geçiş"
            className={`absolute z-40 rounded-2xl border shadow-xl p-2 space-y-1.5 text-xs ${
              sidebarOpen
                ? 'left-2.5 right-2.5 top-full mt-1.5'
                : 'left-full ml-2 top-2 w-72'
            } ${
              isDark
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : isGray
                ? 'bg-white border-slate-300 text-slate-800'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div
              className={`flex items-center justify-between gap-2 px-2 py-1.5 border-b ${popoverDividerClass}`}
            >
              <span
                className={`text-[11px] font-bold tabular-nums ${
                  isDark ? 'text-slate-400' : 'text-slate-600'
                }`}
              >
                Projeler ({projects.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsProjectMenuOpen(false);
                  onNewProject();
                }}
                className={`inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer whitespace-nowrap rounded-md px-1.5 py-0.5 ${focusRingClass} ${
                  isDark
                    ? 'text-indigo-400 hover:text-indigo-300'
                    : 'text-indigo-600 hover:text-indigo-800'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Yeni Proje</span>
              </button>
            </div>

            {projects.length === 0 ? (
              <div className="px-2.5 py-4 text-center text-slate-500 text-xs">
                Henüz kayıtlı proje bulunmuyor.
              </div>
            ) : (
              <div className="max-h-60 overflow-y-auto space-y-1 pr-0.5">
                {projects.map((proj, index) => {
                  const projTitle =
                    proj.params?.projectName?.trim() ||
                    proj.projectAddress ||
                    'İsimsiz Proje';
                  const projAddress = proj.projectAddress || '';
                  const isCurrent =
                    Boolean(normalizedActiveAddress) &&
                    normalizeArchiveAddressKey(projAddress) === normalizedActiveAddress;
                  const flatCount = proj.params?.flatCount || proj.results?.flatCount || 0;

                  return (
                    <button
                      key={`${projAddress}-${index}`}
                      type="button"
                      role="option"
                      aria-selected={isCurrent}
                      onClick={() => {
                        setIsProjectMenuOpen(false);
                        onSelectProject(proj);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-xl transition-colors flex items-center justify-between gap-2 cursor-pointer ${focusRingClass} ${
                        isCurrent
                          ? isDark
                            ? 'bg-indigo-500/20 text-indigo-200 font-semibold'
                            : 'bg-indigo-50 text-indigo-900 font-semibold'
                          : isDark
                          ? 'hover:bg-slate-800 text-slate-200'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-xs font-semibold truncate ${
                            isDark ? 'text-slate-100' : 'text-slate-900'
                          }`}
                        >
                          {projTitle}
                        </div>
                        <div
                          className={`text-[11px] truncate tabular-nums mt-0.5 ${
                            isDark ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          {projAddress}
                          {flatCount > 0 ? ` · ${flatCount} Daire` : ''}
                        </div>
                      </div>
                      {isCurrent && (
                        <Check
                          className={`w-4 h-4 shrink-0 ${
                            isDark ? 'text-indigo-400' : 'text-indigo-600'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className={`pt-1 border-t ${popoverDividerClass}`}>
              <button
                type="button"
                onClick={() => {
                  setIsProjectMenuOpen(false);
                  onSelectTab('gecmis');
                }}
                className={`w-full py-1.5 px-2 text-center text-xs font-semibold rounded-lg transition-colors cursor-pointer ${focusRingClass} ${
                  isDark
                    ? 'text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/15'
                    : 'text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50/70'
                }`}
              >
                Tüm Proje Arşivini Gör
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Sidebar Menu Items */}
      <nav
        aria-label="Ana navigasyon"
        className={`flex-1 overflow-y-auto py-4 space-y-5 no-scrollbar ${
          sidebarOpen ? 'px-3' : 'px-2'
        }`}
      >
        {visibleCategories.map((cat, idx) => (
          <div key={cat.id} className="space-y-1.5">
            {sidebarOpen ? (
              <div className="flex items-center gap-2 px-2 pt-0.5 mb-1">
                <h4
                  className={`text-[11px] tracking-wide font-semibold whitespace-nowrap ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {cat.label}
                </h4>
                {idx > 0 && (
                  <div
                    aria-hidden="true"
                    className={`h-px flex-1 ${
                      isDark
                        ? 'bg-slate-800'
                        : isGray
                        ? 'bg-slate-300'
                        : 'bg-slate-200/80'
                    }`}
                  />
                )}
              </div>
            ) : (
              idx > 0 && (
                <div
                  aria-hidden="true"
                  className={`mx-2 my-1 h-px ${
                    isDark
                      ? 'bg-slate-800'
                      : isGray
                      ? 'bg-slate-300'
                      : 'bg-slate-200/80'
                  }`}
                />
              )
            )}
            <div className="space-y-1">
              {cat.tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive =
                  activeTab === tab.id ||
                  (tab.id === 'kurulum' && isStudioContextActive);
                const mappedStage =
                  tab.id !== 'kurulum' ? STANDALONE_TAB_TO_WORKBENCH_STAGE[tab.id] : undefined;
                const tabStageEval = mappedStage ? evaluation?.stages?.[mappedStage] : undefined;
                const isTabLocked = Boolean(tabStageEval && !tabStageEval.canEnter);
                const hasCollapsedStages = !sidebarOpen && tab.id === 'kurulum' && Boolean(tab.subTabs?.length);
                const activeStageLabel =
                  tab.id === 'kurulum' && activeSidebarStage
                    ? tab.subTabs?.find((s) => s.step === activeSidebarStage)?.label
                    : undefined;
                const tooltipDetail = isTabLocked
                  ? tabStageEval?.lockedReason || 'Önceki zorunlu adımları tamamlayın'
                  : tab.id === 'gecmis'
                  ? `${archiveProjectCount} kayıtlı proje`
                  : hasCollapsedStages
                  ? activeStageLabel || '9 aşamalı stüdyo akışı'
                  : undefined;
                const buttonTitle =
                  tab.id === 'gecmis'
                    ? `${tab.shortLabel} (${archiveProjectCount})`
                    : hasCollapsedStages
                    ? `${tab.shortLabel} (9 Aşama)`
                    : isTabLocked
                    ? `${tab.shortLabel} (Kilitli)`
                    : tab.shortLabel;

                return (
                  <React.Fragment key={tab.id}>
                    <button
                      ref={tab.id === 'kurulum' ? stageTriggerRef : undefined}
                      type="button"
                      onClick={(event) => {
                        setCollapsedTooltip(null);
                        if (hasCollapsedStages) {
                          handleToggleCollapsedStages(event.currentTarget);
                          return;
                        }
                        setStageFlyoutPos(null);
                        onSelectTab(tab.id);
                      }}
                      onMouseEnter={(e) =>
                        showCollapsedTooltip(e.currentTarget, tab.shortLabel, tooltipDetail)
                      }
                      onMouseLeave={hideCollapsedTooltip}
                      onFocus={(e) =>
                        showCollapsedTooltip(e.currentTarget, tab.shortLabel, tooltipDetail)
                      }
                      onBlur={hideCollapsedTooltip}
                      title={
                        sidebarOpen
                          ? isTabLocked && tabStageEval?.lockedReason
                            ? tabStageEval.lockedReason
                            : tab.label
                          : buttonTitle
                      }
                      aria-label={!sidebarOpen ? buttonTitle : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      aria-expanded={hasCollapsedStages ? Boolean(stageFlyoutPos) : undefined}
                      aria-haspopup={hasCollapsedStages ? 'menu' : undefined}
                      className={`w-full flex items-center ${
                        sidebarOpen ? 'gap-2.5 px-3 min-h-[38px] justify-start' : 'justify-center px-0 h-10'
                      } py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap overflow-hidden group cursor-pointer relative ${focusRingClass} ${
                        isActive
                          ? isDark
                            ? 'bg-zinc-100 text-zinc-950 shadow-xs'
                            : 'bg-zinc-900 text-white shadow-xs'
                          : isTabLocked
                          ? isDark
                            ? 'text-slate-400 opacity-75 hover:text-slate-200 hover:bg-slate-800/70'
                            : isGray
                            ? 'text-slate-600 opacity-75 hover:text-slate-900 hover:bg-slate-200/70'
                            : 'text-slate-500 opacity-75 hover:text-slate-800 hover:bg-stone-100/80'
                          : isDark
                          ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                          : isGray
                          ? 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/80'
                          : 'text-slate-600 hover:text-zinc-900 hover:bg-stone-100/90'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-colors ${
                          isActive
                            ? isDark
                              ? 'text-zinc-950'
                              : 'text-amber-400'
                            : isDark
                            ? 'text-slate-400 group-hover:text-slate-100'
                            : 'text-slate-500 group-hover:text-zinc-900'
                        }`}
                      />
                      {sidebarOpen && (
                        <span className="truncate flex-1 text-left font-semibold">
                          {tab.shortLabel}
                        </span>
                      )}
                      {sidebarOpen && isTabLocked && !isActive && (
                        <Lock
                          aria-hidden="true"
                          className="w-3.5 h-3.5 shrink-0 text-amber-500"
                        />
                      )}
                      {!sidebarOpen && isTabLocked && !isActive && (
                        <Lock
                          aria-hidden="true"
                          className="w-2.5 h-2.5 absolute top-1.5 right-1.5 text-amber-500"
                        />
                      )}
                      {sidebarOpen && tab.id === 'gecmis' && (
                        <span
                          className={`text-xs font-mono tabular-nums font-semibold shrink-0 ${
                            isActive
                              ? isDark
                                ? 'text-zinc-700'
                                : 'text-zinc-300'
                              : isDark
                              ? 'text-slate-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {archiveProjectCount}
                        </span>
                      )}
                      {!sidebarOpen && tab.id === 'gecmis' && archiveProjectCount > 0 && (
                        <span
                          aria-hidden="true"
                          className={`absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-md text-[10px] font-mono tabular-nums font-bold flex items-center justify-center leading-none ${
                            isActive
                              ? 'bg-amber-400 text-zinc-950'
                              : isDark
                              ? 'bg-slate-700 text-slate-100'
                              : isGray
                              ? 'bg-slate-700 text-white'
                              : 'bg-zinc-800 text-white'
                          }`}
                        >
                          {archiveProjectCount > 99 ? '99+' : archiveProjectCount}
                        </span>
                      )}
                      {hasCollapsedStages && (
                        <ChevronRight
                          aria-hidden="true"
                          className={`w-2.5 h-2.5 absolute right-1 bottom-1.5 ${
                            isActive ? 'text-white/85' : 'text-slate-400'
                          }`}
                        />
                      )}
                    </button>

                    {/* Render Sub-tabs if active and sidebar is open */}
                    {sidebarOpen && isActive && tab.subTabs && (
                      <div
                        className={`ml-4 mt-1.5 mb-2 space-y-1 border-l pl-2.5 ${
                          isDark
                            ? 'border-slate-700'
                            : isGray
                            ? 'border-slate-300'
                            : 'border-stone-300/90'
                        }`}
                      >
                        {tab.subTabs.map((sub) => {
                          const isSubActive = activeSidebarStage === sub.step;
                          const subEval = sub.step ? evaluation?.stages?.[sub.step] : undefined;
                          const isSubLocked = Boolean(subEval && !subEval.canEnter);
                          const needsCheck = Boolean(!isSubLocked && subEval?.hasUpstreamChange);
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              aria-current={isSubActive ? 'step' : undefined}
                              title={
                                isSubLocked
                                  ? subEval?.lockedReason || sub.label
                                  : needsCheck
                                  ? subEval?.needsReviewReason || 'Üst adım güncellendi; kontrol gerekli'
                                  : sub.label
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                if (sub.step) onSelectWorkbenchStage(sub.step);
                              }}
                              className={`w-full text-left min-h-[36px] py-2 px-2.5 rounded-lg text-xs tabular-nums font-medium transition-colors flex items-center justify-between gap-2 cursor-pointer ${focusRingClass} ${
                                isSubActive
                                  ? isDark
                                    ? 'bg-amber-500/15 text-amber-200 font-semibold ring-1 ring-amber-500/40'
                                    : 'bg-stone-100 text-zinc-950 font-semibold ring-1 ring-stone-300/90'
                                  : isSubLocked
                                  ? isDark
                                    ? 'text-slate-500 opacity-75 hover:text-slate-300 hover:bg-slate-800/60'
                                    : 'text-slate-500 opacity-75 hover:text-slate-800 hover:bg-stone-100/70'
                                  : isDark
                                  ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                                  : isGray
                                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                                  : 'text-slate-600 hover:text-zinc-900 hover:bg-stone-100/80'
                              }`}
                            >
                              <span className="truncate">{sub.label}</span>
                              <span className="flex items-center gap-1 shrink-0">
                                {isSubLocked && (
                                  <Lock aria-hidden="true" className="w-3 h-3 text-amber-500" />
                                )}
                                {needsCheck && (
                                  <span
                                    aria-label="Kontrol gerekli"
                                    className="w-1.5 h-1.5 rounded-full bg-amber-500"
                                  />
                                )}
                                {isSubActive && (
                                  <ChevronRight
                                    aria-hidden="true"
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      isDark ? 'text-indigo-300' : 'text-indigo-600'
                                    }`}
                                  />
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Collapsed Mode Hover/Focus Tooltip (fixed outside scroll container to prevent clipping) */}
      {!sidebarOpen && collapsedTooltip && !stageFlyoutPos && !isProjectMenuOpen && (
        <div
          role="tooltip"
          style={{
            top: collapsedTooltip.top,
            left: collapsedTooltip.left,
            transform: 'translateY(-50%)',
          }}
          className={`fixed z-50 pointer-events-none px-2.5 py-1.5 rounded-lg border shadow-lg text-xs whitespace-nowrap ${
            isDark
              ? 'bg-slate-800 border-slate-700 text-slate-100'
              : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          <div className="font-semibold leading-tight">{collapsedTooltip.label}</div>
          {collapsedTooltip.detail && (
            <div className="text-[11px] text-slate-300 tabular-nums mt-0.5 leading-tight">
              {collapsedTooltip.detail}
            </div>
          )}
        </div>
      )}

      {/* Collapsed Mode 9-Stage Flyout Popover (fixed outside scroll container to prevent clipping) */}
      {!sidebarOpen && stageFlyoutPos && workbenchTab?.subTabs && (
        <div
          ref={stageFlyoutRef}
          role="menu"
          aria-label="Proje Çalışma Masası 9 Aşama"
          style={{ top: stageFlyoutPos.top, left: stageFlyoutPos.left }}
          className={`fixed z-50 w-64 rounded-2xl border shadow-xl p-2 space-y-1 text-xs ${
            isDark
              ? 'bg-slate-900 border-slate-700 text-slate-100'
              : isGray
              ? 'bg-white border-slate-300 text-slate-800'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setStageFlyoutPos(null);
              onSelectTab('kurulum');
            }}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border-b transition-colors cursor-pointer text-left ${focusRingClass} ${popoverDividerClass} ${
              isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50'
            }`}
          >
            <span
              className={`text-xs font-bold truncate ${
                isDark ? 'text-slate-100' : 'text-slate-900'
              }`}
            >
              {workbenchTab.shortLabel}
            </span>
            <span
              className={`text-[11px] font-semibold shrink-0 ${
                isDark ? 'text-indigo-400' : 'text-indigo-600'
              }`}
            >
              Aç
            </span>
          </button>

          <div className="space-y-0.5 pt-0.5 max-h-[340px] overflow-y-auto">
            {workbenchTab.subTabs.map((sub) => {
              const isSubActive = isStudioContextActive && activeSidebarStage === sub.step;
              const subEval = sub.step ? evaluation?.stages?.[sub.step] : undefined;
              const isSubLocked = Boolean(subEval && !subEval.canEnter);
              const needsCheck = Boolean(!isSubLocked && subEval?.hasUpstreamChange);
              return (
                <button
                  key={sub.id}
                  type="button"
                  role="menuitem"
                  aria-current={isSubActive ? 'step' : undefined}
                  title={
                    isSubLocked
                      ? subEval?.lockedReason || sub.label
                      : needsCheck
                      ? subEval?.needsReviewReason || 'Üst adım güncellendi; kontrol gerekli'
                      : sub.label
                  }
                  onClick={() => {
                    setStageFlyoutPos(null);
                    if (sub.step) onSelectWorkbenchStage(sub.step);
                  }}
                  className={`w-full text-left min-h-[36px] px-2.5 py-2 rounded-xl text-xs tabular-nums transition-colors flex items-center justify-between gap-2 cursor-pointer ${focusRingClass} ${
                    isSubActive
                      ? isDark
                        ? 'bg-indigo-500/20 text-indigo-200 font-semibold'
                        : 'bg-indigo-50 text-indigo-700 font-semibold'
                      : isSubLocked
                      ? isDark
                        ? 'text-slate-500 opacity-75 hover:bg-slate-800/70 font-medium'
                        : 'text-slate-500 opacity-75 hover:bg-slate-50 font-medium'
                      : isDark
                      ? 'text-slate-300 hover:bg-slate-800 hover:text-white font-medium'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium'
                  }`}
                >
                  <span className="truncate">{sub.label}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    {isSubLocked && (
                      <Lock aria-hidden="true" className="w-3 h-3 text-amber-500" />
                    )}
                    {needsCheck && (
                      <span
                        aria-label="Kontrol gerekli"
                        className="w-1.5 h-1.5 rounded-full bg-amber-500"
                      />
                    )}
                    {isSubActive && (
                      <ChevronRight
                        aria-hidden="true"
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isDark ? 'text-indigo-300' : 'text-indigo-600'
                        }`}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sidebar Footer: Sayfa Ayarları & Sürüm Bilgisi */}
      <div className={`p-2.5 border-t shrink-0 space-y-1.5 ${sectionDividerClass}`}>
        {onOpenMenuSettings && (
          <button
            type="button"
            onClick={() => {
              setCollapsedTooltip(null);
              onOpenMenuSettings();
            }}
            onMouseEnter={(e) =>
              showCollapsedTooltip(e.currentTarget, 'Sayfa Ayarları', 'Tema, menü ve hesap')
            }
            onMouseLeave={hideCollapsedTooltip}
            onFocus={(e) =>
              showCollapsedTooltip(e.currentTarget, 'Sayfa Ayarları', 'Tema, menü ve hesap')
            }
            onBlur={hideCollapsedTooltip}
            title="Sayfa Ayarları"
            aria-label="Sayfa Ayarları"
            className={`w-full flex items-center min-h-[38px] ${
              sidebarOpen ? 'gap-2.5 px-3 justify-between' : 'justify-center px-0 h-10'
            } py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${focusRingClass} ${
              isDark
                ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                : isGray
                ? 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/80'
                : 'text-zinc-600 hover:text-zinc-950 hover:bg-stone-100'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Settings2 className="w-4 h-4 shrink-0" />
              {sidebarOpen && <span className="truncate">Sayfa Ayarları</span>}
            </span>
            {sidebarOpen && userPhotoUrl && (
              <img
                src={userPhotoUrl}
                alt={userName || 'Kullanıcı'}
                className="w-5 h-5 rounded-full object-cover border border-stone-300 shrink-0"
                referrerPolicy="no-referrer"
              />
            )}
          </button>
        )}

        {sidebarOpen ? (
          <div
            title={`Uygulama Sürümü: ${APP_VERSION_DETAIL}`}
            className={`px-3 py-1.5 rounded-lg flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${
              isDark
                ? 'bg-slate-950/60 text-slate-400 border border-slate-800/80'
                : 'bg-stone-50/90 text-stone-500 border border-stone-200/80'
            }`}
          >
            <span className={`font-bold ${isDark ? 'text-amber-300' : 'text-zinc-800'}`}>
              {APP_VERSION_LABEL}
            </span>
            <span className="truncate opacity-80">#{APP_BUILD_SHA}</span>
          </div>
        ) : (
          <div
            title={`Uygulama Sürümü: ${APP_VERSION_DETAIL}`}
            onMouseEnter={(e) =>
              showCollapsedTooltip(e.currentTarget, `Sürüm ${APP_VERSION_LABEL}`, `Build #${APP_BUILD_SHA}`)
            }
            onMouseLeave={hideCollapsedTooltip}
            className={`w-full py-1 rounded-lg text-center text-[10px] font-mono font-bold tabular-nums select-none ${
              isDark
                ? 'bg-slate-950/60 text-amber-300 border border-slate-800/80'
                : 'bg-stone-50 text-zinc-700 border border-stone-200/80'
            }`}
          >
            {APP_VERSION_SHORT}
          </div>
        )}
      </div>
    </aside>
  );
});

SidebarNav.displayName = 'SidebarNav';
