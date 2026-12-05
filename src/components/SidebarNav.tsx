import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  ChevronRight,
  ChevronsUpDown,
  PanelLeft,
  PanelLeftClose,
  Plus,
  Settings2,
} from 'lucide-react';
import { Logo } from './Logo';
import { TabCategoryId, TabConfig, TabId } from '../config/tabs';
import { AppTheme, SavedProjectData } from '../types';
import { normalizeArchiveAddressKey } from '../utils/projectArchive';

export interface CategorizedTabGroup {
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
  isHiddenForFlowDiagram: boolean;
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
}

export const SidebarNav: React.FC<SidebarNavProps> = React.memo(({
  categorizedTabs,
  activeTab,
  isStudioContextActive,
  activeSidebarStage,
  sidebarOpen,
  isHiddenForFlowDiagram,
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
}) => {
  const isGray = theme === 'gray';
  const isDark = theme === 'dark';
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const [stageFlyoutPos, setStageFlyoutPos] = useState<{ top: number; left: number } | null>(null);
  const projectMenuRef = useRef<HTMLDivElement>(null);
  const stageFlyoutRef = useRef<HTMLDivElement>(null);
  const stageTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setIsProjectMenuOpen(false);
    setStageFlyoutPos(null);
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

  const workbenchTab = categorizedTabs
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

  const handleToggleCollapsedStages = (buttonEl: HTMLButtonElement) => {
    setIsProjectMenuOpen(false);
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

  return (
    <aside
      className={`${
        isHiddenForFlowDiagram ? 'hidden md:flex xl:hidden' : 'hidden md:flex'
      } flex-col shrink-0 border-r transition-colors duration-150 print:hidden sticky top-0 h-screen z-20 ${
        sidebarOpen ? 'w-64' : 'w-16'
      } ${
        isDark
          ? 'bg-slate-900 border-slate-800 text-slate-100'
          : isGray
          ? 'bg-slate-100 border-slate-300'
          : 'bg-white border-slate-200/80'
      }`}
    >
      {/* Sidebar Logo & Branding Header */}
      <div
        className={`shrink-0 min-w-0 border-b ${
          isDark
            ? 'border-slate-800'
            : isGray
            ? 'border-slate-300'
            : 'border-slate-200/70'
        } ${
          sidebarOpen
            ? 'h-16 flex items-center justify-between px-3.5'
            : 'py-2.5 flex flex-col items-center justify-center gap-1.5 px-2'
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
          aria-expanded={sidebarOpen}
          aria-label={sidebarOpen ? 'Menüyü Daralt' : 'Menüyü Genişlet'}
          className={`p-1.5 rounded-lg transition-colors hidden md:flex items-center justify-center cursor-pointer active:scale-95 shrink-0 ${focusRingClass} ${
            sidebarOpen ? 'ml-1' : 'w-9 h-7'
          } ${
            isDark
              ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
              : isGray
              ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/80'
              : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
          }`}
          title={sidebarOpen ? 'Menüyü Daralt' : 'Menüyü Genişlet'}
        >
          {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Compact Active Project Context & Quick Switcher */}
      <div
        ref={projectMenuRef}
        className={`relative shrink-0 px-2.5 py-2.5 border-b ${
          isDark
            ? 'border-slate-800'
            : isGray
            ? 'border-slate-300'
            : 'border-slate-200/70'
        }`}
      >
        {sidebarOpen ? (
          <button
            type="button"
            onClick={() => {
              setStageFlyoutPos(null);
              setIsProjectMenuOpen((prev) => !prev);
            }}
            aria-expanded={isProjectMenuOpen}
            aria-haspopup="listbox"
            title={`Aktif Proje: ${displayProjectTitle}`}
            className={`w-full text-left rounded-xl border px-2.5 py-2 transition-colors cursor-pointer flex items-center justify-between gap-2 ${focusRingClass} ${
              isProjectMenuOpen
                ? isDark
                  ? 'border-indigo-500 bg-indigo-500/15'
                  : 'border-indigo-400 bg-indigo-50/60'
                : isDark
                ? 'border-slate-700 bg-slate-800/70 hover:bg-slate-800'
                : isGray
                ? 'border-slate-300 bg-white/85 hover:bg-white'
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
                  className={`block text-[10px] font-semibold ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Aktif Proje
                </span>
                <span
                  className={`block text-xs font-bold truncate mt-0.5 ${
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
        ) : (
          <button
            type="button"
            onClick={() => {
              setStageFlyoutPos(null);
              setIsProjectMenuOpen((prev) => !prev);
            }}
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
                ? 'border-slate-300 bg-white/85 text-slate-700 hover:bg-white'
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
              className={`flex items-center justify-between gap-2 px-2 py-1.5 border-b ${
                isDark ? 'border-slate-800' : 'border-slate-100'
              }`}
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
                className={`inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer whitespace-nowrap rounded-md px-1 py-0.5 ${focusRingClass} ${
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

            <div
              className={`pt-1 border-t ${
                isDark ? 'border-slate-800' : 'border-slate-100'
              }`}
            >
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
        {categorizedTabs.map((cat, idx) => (
          <div key={cat.id} className="space-y-1.5">
            {sidebarOpen ? (
              <div className="flex items-center gap-2 px-2 pt-0.5 mb-1">
                <h4
                  className={`text-[11px] uppercase tracking-wider font-semibold whitespace-nowrap ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {cat.label}
                </h4>
                {idx > 0 && (
                  <div
                    className={`h-px flex-1 ${
                      isDark
                        ? 'bg-slate-800'
                        : isGray
                        ? 'bg-slate-300'
                        : 'bg-slate-200/70'
                    }`}
                  />
                )}
              </div>
            ) : (
              idx > 0 && (
                <div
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
                const hasCollapsedStages = !sidebarOpen && tab.id === 'kurulum' && Boolean(tab.subTabs?.length);
                const buttonTitle =
                  tab.id === 'gecmis'
                    ? `${tab.label} (${archiveProjectCount})`
                    : hasCollapsedStages
                    ? `${tab.label} (9 Aşama)`
                    : tab.label;

                return (
                  <React.Fragment key={tab.id}>
                    <button
                      ref={tab.id === 'kurulum' ? stageTriggerRef : undefined}
                      type="button"
                      onClick={(event) => {
                        if (hasCollapsedStages) {
                          handleToggleCollapsedStages(event.currentTarget);
                          return;
                        }
                        setStageFlyoutPos(null);
                        onSelectTab(tab.id);
                      }}
                      title={buttonTitle}
                      aria-current={isActive ? 'page' : undefined}
                      aria-expanded={hasCollapsedStages ? Boolean(stageFlyoutPos) : undefined}
                      className={`w-full flex items-center ${
                        sidebarOpen ? 'gap-2.5 px-3 justify-start' : 'justify-center px-0 h-10'
                      } py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap overflow-hidden group cursor-pointer relative ${focusRingClass} ${
                        isActive
                          ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                          : isDark
                          ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                          : isGray
                          ? 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/80'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/90'
                      }`}
                    >
                      {isActive && sidebarOpen && (
                        <span className="absolute left-0 top-2 bottom-2 w-1 bg-white rounded-r-full" />
                      )}
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-colors ${
                          isActive
                            ? 'text-white'
                            : isDark
                            ? 'text-slate-400 group-hover:text-slate-100'
                            : 'text-slate-500 group-hover:text-slate-800'
                        }`}
                      />
                      {sidebarOpen && (
                        <span className="truncate flex-1 text-left font-semibold">
                          {tab.shortLabel}
                        </span>
                      )}
                      {sidebarOpen && tab.id === 'gecmis' && (
                        <span
                          className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-md font-semibold ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : isDark
                              ? 'bg-slate-800 text-slate-300'
                              : isGray
                              ? 'bg-slate-200/90 text-slate-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {archiveProjectCount}
                        </span>
                      )}
                      {!sidebarOpen && tab.id === 'gecmis' && archiveProjectCount > 0 && (
                        <span
                          className={`absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-mono tabular-nums font-bold flex items-center justify-center leading-none ${
                            isActive
                              ? 'bg-white text-indigo-700'
                              : isDark
                              ? 'bg-indigo-500 text-white'
                              : isGray
                              ? 'bg-slate-700 text-white'
                              : 'bg-slate-800 text-white'
                          }`}
                        >
                          {archiveProjectCount > 99 ? '99+' : archiveProjectCount}
                        </span>
                      )}
                      {hasCollapsedStages && (
                        <ChevronRight
                          className={`w-2.5 h-2.5 absolute right-1 bottom-1.5 ${
                            isActive ? 'text-white/80' : 'text-slate-400'
                          }`}
                        />
                      )}
                    </button>

                    {/* Render Sub-tabs if active and sidebar is open */}
                    {sidebarOpen && isActive && tab.subTabs && (
                      <div
                        className={`ml-6 mt-1.5 mb-2 space-y-1 border-l-2 pl-2.5 ${
                          isDark
                            ? 'border-slate-700'
                            : isGray
                            ? 'border-slate-300'
                            : 'border-indigo-100'
                        }`}
                      >
                        {tab.subTabs.map((sub) => {
                          const isSubActive = activeSidebarStage === sub.step;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              aria-current={isSubActive ? 'step' : undefined}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (sub.step) onSelectWorkbenchStage(sub.step);
                              }}
                              className={`w-full text-left min-h-[36px] py-2 px-2.5 rounded-lg text-xs tabular-nums font-medium transition-colors flex items-center gap-2 cursor-pointer ${focusRingClass} ${
                                isSubActive
                                  ? isDark
                                    ? 'bg-indigo-500/20 text-indigo-200 font-semibold ring-1 ring-indigo-500/40'
                                    : 'bg-indigo-50 text-indigo-700 font-semibold ring-1 ring-indigo-200/70'
                                  : isDark
                                  ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                                  : isGray
                                  ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                              }`}
                            >
                              {isSubActive && (
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    isDark ? 'bg-indigo-400' : 'bg-indigo-600'
                                  }`}
                                />
                              )}
                              <span className="truncate">{sub.label}</span>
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
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border-b transition-colors cursor-pointer text-left ${focusRingClass} ${
              isDark
                ? 'border-slate-800 hover:bg-slate-800'
                : 'border-slate-100 hover:bg-slate-50'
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
              return (
                <button
                  key={sub.id}
                  type="button"
                  role="menuitem"
                  aria-current={isSubActive ? 'step' : undefined}
                  onClick={() => {
                    setStageFlyoutPos(null);
                    if (sub.step) onSelectWorkbenchStage(sub.step);
                  }}
                  className={`w-full text-left min-h-[36px] px-2.5 py-2 rounded-xl text-xs tabular-nums transition-colors flex items-center justify-between gap-2 cursor-pointer ${focusRingClass} ${
                    isSubActive
                      ? isDark
                        ? 'bg-indigo-500/20 text-indigo-200 font-semibold'
                        : 'bg-indigo-50 text-indigo-700 font-semibold'
                      : isDark
                      ? 'text-slate-300 hover:bg-slate-800 hover:text-white font-medium'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium'
                  }`}
                >
                  <span className="truncate">{sub.label}</span>
                  {isSubActive && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isDark ? 'bg-indigo-400' : 'bg-indigo-600'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sidebar Footer: Sayfa Ayarları Access */}
      {onOpenMenuSettings && (
        <div
          className={`p-2.5 border-t shrink-0 ${
            isDark
              ? 'border-slate-800'
              : isGray
              ? 'border-slate-300'
              : 'border-slate-200/70'
          }`}
        >
          <button
            type="button"
            onClick={onOpenMenuSettings}
            title="Sayfa Ayarları"
            aria-label="Sayfa Ayarları"
            className={`w-full flex items-center ${
              sidebarOpen ? 'gap-2.5 px-3 justify-between' : 'justify-center px-0'
            } py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${focusRingClass} ${
              isDark
                ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                : isGray
                ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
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
                className="w-5 h-5 rounded-full object-cover border border-indigo-200/70 shrink-0"
                referrerPolicy="no-referrer"
              />
            )}
          </button>
        </div>
      )}
    </aside>
  );
});

SidebarNav.displayName = 'SidebarNav';
