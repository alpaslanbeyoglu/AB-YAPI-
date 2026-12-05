import React from 'react';
import { PanelLeft, PanelLeftClose, Settings2 } from 'lucide-react';
import { Logo } from './Logo';
import { TabCategoryId, TabConfig, TabId } from '../config/tabs';
import { AppTheme } from '../types';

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
  onToggleSidebar: () => void;
  onSelectTab: (tabId: TabId) => void;
  onSelectWorkbenchStage: (stage: number) => void;
  onOpenMenuSettings?: () => void;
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
  onToggleSidebar,
  onSelectTab,
  onSelectWorkbenchStage,
  onOpenMenuSettings,
}) => {
  const isGray = theme === 'gray';

  return (
    <aside
      className={`${
        isHiddenForFlowDiagram ? 'hidden md:flex xl:hidden' : 'hidden md:flex'
      } flex-col shrink-0 border-r transition-all duration-300 print:hidden sticky top-0 h-screen z-20 ${
        sidebarOpen ? 'w-64' : 'w-16'
      } ${
        isGray ? 'bg-slate-100 border-slate-300' : 'bg-white border-slate-200/60'
      }`}
    >
      {/* Sidebar Logo & Branding Header */}
      <div className="h-16 flex items-center justify-between px-3.5 border-b border-slate-100 shrink-0 min-w-0">
        {sidebarOpen ? (
          <div className="flex items-center gap-2 min-w-0 flex-1 animate-fade-in pr-1 overflow-hidden">
            <Logo size="sm" variant="compact" theme={theme} />
          </div>
        ) : (
          <div className="mx-auto">
            <Logo size="sm" variant="icon" theme={theme} />
          </div>
        )}
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors hidden md:block cursor-pointer active:scale-95 shrink-0 ml-1"
          title={sidebarOpen ? 'Menüyü Daralt' : 'Menüyü Genişlet'}
        >
          {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Sidebar Menu Items */}
      <div className="flex-1 overflow-y-auto py-4 px-3 space-y-5 no-scrollbar">
        {categorizedTabs.map((cat, idx) => (
          <div key={cat.id} className="space-y-1.5">
            {sidebarOpen && (
              <div className="flex items-center justify-between px-2 pt-1 mb-1.5">
                <div className="flex items-center gap-1.5">
                  <h4 className="text-[10px] uppercase tracking-wider font-black text-slate-500">
                    {cat.label}
                  </h4>
                  {cat.badge && (
                    <span className="text-[9px] px-1.5 py-0.2 rounded-md font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                      {cat.badge}
                    </span>
                  )}
                </div>
                {idx > 0 && <div className="h-[1px] flex-1 bg-slate-200/60 ml-2" />}
              </div>
            )}
            <div className="space-y-1">
              {cat.tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive =
                  activeTab === tab.id ||
                  (tab.id === 'kurulum' && isStudioContextActive);
                return (
                  <React.Fragment key={tab.id}>
                    <button
                      type="button"
                      onClick={() => onSelectTab(tab.id)}
                      title={tab.label}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap overflow-hidden group cursor-pointer relative ${
                        isActive
                          ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20 font-black scale-[1.01]'
                          : isGray
                          ? 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/80'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/90'
                      }`}
                    >
                      {isActive && (
                        <span className="absolute left-0 top-2 bottom-2 w-1 bg-white rounded-r-full shadow-xs" />
                      )}
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-colors ${
                          isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700'
                        }`}
                      />
                      {sidebarOpen && (
                        <span className="truncate flex-1 text-left animate-fade-in font-semibold">
                          {tab.shortLabel}
                        </span>
                      )}
                      {sidebarOpen && tab.id === 'gecmis' && (
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded-full font-extrabold ${
                            isActive ? 'bg-indigo-500 text-white' : 'bg-pink-100 text-pink-800'
                          }`}
                        >
                          {archiveProjectCount}
                        </span>
                      )}
                    </button>

                    {/* Render Sub-tabs if active and sidebar is open */}
                    {sidebarOpen && isActive && tab.subTabs && (
                      <div className="ml-7 mt-1.5 mb-2 space-y-1 border-l-2 border-indigo-100 pl-2.5 animate-fade-in-up">
                        {tab.subTabs.map((sub) => {
                          const isSubActive = activeSidebarStage === sub.step;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (sub.step) onSelectWorkbenchStage(sub.step);
                              }}
                              className={`w-full text-left py-1.5 px-2 rounded-lg text-[10px] font-bold transition-all flex items-center gap-2 ${
                                isSubActive
                                  ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/50'
                                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/70'
                              }`}
                            >
                              {isSubActive && <div className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-pulse" />}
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
      </div>

      {/* Sidebar Footer: Desktop Menu Settings Access */}
      {onOpenMenuSettings && (
        <div
          className={`p-2.5 border-t shrink-0 ${
            isGray ? 'border-slate-300' : 'border-slate-200/70'
          }`}
        >
          <button
            type="button"
            onClick={onOpenMenuSettings}
            title="Menü Ayarları"
            aria-label="Menü Ayarları"
            className={`w-full flex items-center ${
              sidebarOpen ? 'gap-2.5 px-3 justify-start' : 'justify-center px-0'
            } py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              isGray
                ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/80'
                : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Settings2 className="w-4 h-4 shrink-0" />
            {sidebarOpen && <span className="truncate">Menü Ayarları</span>}
          </button>
        </div>
      )}
    </aside>
  );
});

SidebarNav.displayName = 'SidebarNav';
