import React, { useEffect, useState } from 'react';
import { X, Eye, EyeOff, ArrowUp, ArrowDown, RotateCcw } from 'lucide-react';
import {
  DEFAULT_TABS,
  TAB_CATEGORIES,
  TabConfig,
  mergeSavedTabsConfig,
} from '../config/tabs';
import { AppTheme } from '../types';

interface MenuSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  tabs: TabConfig[];
  onSave: (tabs: TabConfig[]) => void;
  theme: AppTheme;
}

export const MenuSettingsModal: React.FC<MenuSettingsModalProps> = ({
  isOpen,
  onClose,
  tabs,
  onSave,
  theme,
}) => {
  const [localTabs, setLocalTabs] = useState<TabConfig[]>(() =>
    tabs.map((tab, idx) => ({ ...tab, order: idx }))
  );
  const isGray = theme === 'gray';

  // Keep draft state synchronized whenever the modal opens or external tabs change
  useEffect(() => {
    if (isOpen) {
      setLocalTabs(tabs.map((tab, idx) => ({ ...tab, order: idx })));
    }
  }, [isOpen, tabs]);

  // Allow closing with Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const visibleCoreCount = localTabs.filter(
    (tab) => tab.category === 'contractor_core' && tab.visible
  ).length;

  const moveUp = (index: number) => {
    if (index <= 0) return;
    setLocalTabs((prev) => {
      const next = prev.map((tab) => ({ ...tab }));
      [next[index - 1], next[index]] = [next[index], next[index - 1]];
      return next.map((tab, idx) => ({ ...tab, order: idx }));
    });
  };

  const moveDown = (index: number) => {
    setLocalTabs((prev) => {
      if (index >= prev.length - 1) return prev;
      const next = prev.map((tab) => ({ ...tab }));
      [next[index], next[index + 1]] = [next[index + 1], next[index]];
      return next.map((tab, idx) => ({ ...tab, order: idx }));
    });
  };

  const toggleVisibility = (index: number) => {
    setLocalTabs((prev) => {
      const target = prev[index];
      if (!target) return prev;
      if (target.category === 'contractor_core' && target.visible) {
        const coreVisible = prev.filter(
          (t) => t.category === 'contractor_core' && t.visible
        ).length;
        if (coreVisible <= 1) return prev;
      }
      return prev.map((tab, idx) =>
        idx === index ? { ...tab, visible: !tab.visible } : tab
      );
    });
  };

  const updateLabel = (index: number, label: string) => {
    setLocalTabs((prev) =>
      prev.map((tab, idx) => (idx === index ? { ...tab, label } : tab))
    );
  };

  const updateShortLabel = (index: number, shortLabel: string) => {
    setLocalTabs((prev) =>
      prev.map((tab, idx) => (idx === index ? { ...tab, shortLabel } : tab))
    );
  };

  const handleResetDefaults = () => {
    const keepWorkbenchVisible = tabs.some((t) => t.id === 'kurulum' && t.visible);
    setLocalTabs(
      DEFAULT_TABS.map((tab, idx) => ({
        ...tab,
        order: idx,
        visible:
          tab.category === 'contractor_core'
            ? true
            : tab.id === 'kurulum'
            ? keepWorkbenchVisible
            : false,
      }))
    );
  };

  const handleSave = () => {
    const sanitized = mergeSavedTabsConfig(
      localTabs.map((tab, idx) => ({
        id: tab.id,
        visible: tab.visible,
        order: idx,
        label: tab.label,
        shortLabel: tab.shortLabel,
      }))
    );
    onSave(sanitized);
    onClose();
  };

  const categoryLabelMap = Object.fromEntries(
    TAB_CATEGORIES.map((c) => [c.id, c.label])
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="menu-settings-title"
    >
      <div
        className={`w-full max-w-lg rounded-2xl shadow-xl flex flex-col max-h-[82vh] border ${
          isGray
            ? 'bg-slate-100 text-slate-800 border-slate-300'
            : 'bg-white text-slate-900 border-slate-200'
        }`}
      >
        <div
          className={`flex items-center justify-between p-4 border-b ${
            isGray ? 'border-slate-300' : 'border-slate-100'
          }`}
        >
          <div>
            <h2 id="menu-settings-title" className="text-base font-bold">
              Menü Ayarları
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sekme adlarını, sırasını ve görünürlüğünü özelleştirin.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Menü ayarlarını kapat"
            className="p-2 rounded-xl hover:bg-slate-200/80 text-slate-500 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {localTabs.map((tab, index) => {
            const Icon = tab.icon;
            const isLastVisibleCore =
              tab.category === 'contractor_core' &&
              tab.visible &&
              visibleCoreCount <= 1;

            return (
              <div
                key={tab.id}
                className={`flex items-center justify-between gap-2 p-3 rounded-xl border transition-opacity ${
                  !tab.visible ? 'opacity-55' : ''
                } ${
                  isGray
                    ? 'bg-white border-slate-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="text-slate-400 shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 flex flex-col gap-1 min-w-0">
                    <span className="text-[10px] font-semibold text-slate-400">
                      {categoryLabelMap[tab.category]}
                    </span>
                    <input
                      type="text"
                      value={tab.label}
                      maxLength={120}
                      aria-label={`${tab.shortLabel} uzun başlık`}
                      onChange={(e) => updateLabel(index, e.target.value)}
                      placeholder="Uzun menü başlığı"
                      className={`text-sm font-semibold bg-transparent border-b border-transparent hover:border-indigo-400 focus:border-indigo-600 focus:outline-none w-full truncate ${
                        isGray ? 'text-slate-800' : 'text-slate-900'
                      }`}
                    />
                    <input
                      type="text"
                      value={tab.shortLabel}
                      maxLength={60}
                      aria-label={`${tab.shortLabel} kısa başlık`}
                      onChange={(e) => updateShortLabel(index, e.target.value)}
                      placeholder="Sol menü kısa adı"
                      className={`text-xs bg-transparent border-b border-transparent hover:border-indigo-400 focus:border-indigo-600 focus:outline-none w-full truncate ${
                        isGray ? 'text-slate-600' : 'text-slate-500'
                      }`}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleVisibility(index)}
                    disabled={isLastVisibleCore}
                    aria-label={tab.visible ? `${tab.shortLabel} gizle` : `${tab.shortLabel} göster`}
                    className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    title={
                      isLastVisibleCore
                        ? 'En az bir ana şirket sekmesi görünür kalmalıdır'
                        : tab.visible
                        ? 'Gizle'
                        : 'Göster'
                    }
                  >
                    {tab.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => moveUp(index)}
                    disabled={index === 0}
                    aria-label={`${tab.shortLabel} yukarı taşı`}
                    className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    title="Yukarı taşı"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveDown(index)}
                    disabled={index === localTabs.length - 1}
                    aria-label={`${tab.shortLabel} aşağı taşı`}
                    className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    title="Aşağı taşı"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div
          className={`p-4 border-t flex items-center justify-between gap-3 ${
            isGray ? 'border-slate-300 bg-slate-200/50' : 'border-slate-100 bg-slate-50'
          }`}
        >
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Varsayılana Sıfırla</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                isGray ? 'hover:bg-slate-300' : 'hover:bg-slate-200'
              }`}
            >
              İptal
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors cursor-pointer"
            >
              Kaydet
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
