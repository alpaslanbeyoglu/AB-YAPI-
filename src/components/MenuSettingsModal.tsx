import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Sun,
  Moon,
  Layers,
  FileUp,
  FileDown,
  Cloud,
  LogIn,
  LogOut,
  ShieldCheck,
  Check,
} from 'lucide-react';
import {
  DEFAULT_TABS,
  TAB_CATEGORIES,
  TabConfig,
  mergeSavedTabsConfig,
} from '../config/tabs';
import { AppTheme } from '../types';
import { useFirebaseSync } from '../context/FirebaseSyncContext';

interface MenuSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  tabs: TabConfig[];
  onSave: (tabs: TabConfig[]) => void;
  theme: AppTheme;
  onChangeTheme?: (theme: AppTheme) => void;
  onOpenTransferModal?: () => void;
  onExportJson?: () => void;
  onImportJson?: (file: File) => void;
  onOpenAdminLicenses?: () => void;
}

const THEME_OPTIONS: ReadonlyArray<{
  id: AppTheme;
  label: string;
  description: string;
  icon: typeof Sun;
  swatchBg: string;
  swatchBar: string;
  swatchAccent: string;
}> = [
  {
    id: 'light',
    label: 'Açık',
    description: 'Parlak beyaz yüzeyler',
    icon: Sun,
    swatchBg: 'bg-white border-slate-200',
    swatchBar: 'bg-slate-100',
    swatchAccent: 'bg-indigo-600',
  },
  {
    id: 'gray',
    label: 'Sade',
    description: 'Yumuşak nötr gri ton',
    icon: Layers,
    swatchBg: 'bg-slate-100 border-slate-300',
    swatchBar: 'bg-slate-200',
    swatchAccent: 'bg-slate-700',
  },
  {
    id: 'dark',
    label: 'Koyu',
    description: 'Göz yormayan koyu mod',
    icon: Moon,
    swatchBg: 'bg-slate-900 border-slate-700',
    swatchBar: 'bg-slate-800',
    swatchAccent: 'bg-indigo-500',
  },
];

export const MenuSettingsModal: React.FC<MenuSettingsModalProps> = ({
  isOpen,
  onClose,
  tabs,
  onSave,
  theme,
  onChangeTheme,
  onOpenTransferModal,
  onExportJson,
  onImportJson,
  onOpenAdminLicenses,
}) => {
  const [localTabs, setLocalTabs] = useState<TabConfig[]>(() =>
    tabs.map((tab, idx) => ({ ...tab, order: idx }))
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { user, signInWithGoogle, signOut, syncStatus, isAdmin } = useFirebaseSync();
  const isGray = theme === 'gray';
  const isDark = theme === 'dark';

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

  const isPrimarySidebarTab = (tab: TabConfig) =>
    tab.category === 'contractor_core' || tab.id === 'kurulum';

  const editableIndices = localTabs
    .map((tab, idx) => (isPrimarySidebarTab(tab) ? idx : -1))
    .filter((idx) => idx !== -1);

  const visibleCoreCount = localTabs.filter(
    (tab) => tab.category === 'contractor_core' && tab.visible
  ).length;

  const moveEditableUp = (editablePos: number) => {
    if (editablePos <= 0) return;
    const fromIdx = editableIndices[editablePos];
    const toIdx = editableIndices[editablePos - 1];
    setLocalTabs((prev) => {
      const next = prev.map((tab) => ({ ...tab }));
      [next[toIdx], next[fromIdx]] = [next[fromIdx], next[toIdx]];
      return next.map((tab, idx) => ({ ...tab, order: idx }));
    });
  };

  const moveEditableDown = (editablePos: number) => {
    if (editablePos >= editableIndices.length - 1) return;
    const fromIdx = editableIndices[editablePos];
    const toIdx = editableIndices[editablePos + 1];
    setLocalTabs((prev) => {
      const next = prev.map((tab) => ({ ...tab }));
      [next[fromIdx], next[toIdx]] = [next[toIdx], next[fromIdx]];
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onImportJson?.(e.target.files[0]);
      onClose();
    }
  };

  const categoryLabelMap = Object.fromEntries(
    TAB_CATEGORIES.map((c) => [c.id, c.label])
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="page-settings-title"
    >
      <div
        className={`w-full max-w-xl rounded-2xl shadow-2xl flex flex-col max-h-[88vh] border ${
          isDark
            ? 'bg-slate-900 text-slate-100 border-slate-700'
            : isGray
            ? 'bg-slate-100 text-slate-800 border-slate-300'
            : 'bg-white text-slate-900 border-slate-200'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-5 py-4 border-b shrink-0 ${
            isDark
              ? 'border-slate-800'
              : isGray
              ? 'border-slate-300'
              : 'border-slate-100'
          }`}
        >
          <div>
            <h2 id="page-settings-title" className="text-base font-bold">
              Sayfa Ayarları
            </h2>
            <p
              className={`text-xs mt-0.5 ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              Renk teması, veri aktarımı, hesap ve sol menü düzenini yönetin.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sayfa ayarlarını kapat"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              isDark
                ? 'hover:bg-slate-800 text-slate-400 hover:text-slate-100'
                : 'hover:bg-slate-200/80 text-slate-500'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* 1. Sayfa Renk Teması */}
          {onChangeTheme && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3
                  className={`text-xs font-bold uppercase tracking-wider ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Sayfa Renk Teması
                </h3>
                <span
                  className={`text-[11px] font-medium ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Anında uygulanır
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {THEME_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const isSelected = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeTheme(opt.id)}
                      aria-pressed={isSelected}
                      className={`text-left p-3 rounded-xl border transition-colors cursor-pointer flex flex-col gap-2 ${
                        isSelected
                          ? isDark
                            ? 'border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500/40'
                            : 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30'
                          : isDark
                          ? 'border-slate-700 bg-slate-800/60 hover:bg-slate-800'
                          : isGray
                          ? 'border-slate-300 bg-white hover:bg-slate-50'
                          : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                          <Icon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          {opt.label}
                        </span>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        )}
                      </div>
                      <div
                        className={`h-7 rounded-lg border p-1.5 flex items-center gap-1.5 ${opt.swatchBg}`}
                      >
                        <div className={`w-2.5 h-full rounded-sm ${opt.swatchAccent}`} />
                        <div className="flex-1 space-y-1">
                          <div className={`h-1.5 w-3/4 rounded-full ${opt.swatchBar}`} />
                          <div className={`h-1.5 w-1/2 rounded-full ${opt.swatchBar}`} />
                        </div>
                      </div>
                      <span
                        className={`text-[11px] leading-snug ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {opt.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 2. Veri Aktarımı ve Hesap */}
          <section className="space-y-2.5">
            <h3
              className={`text-xs font-bold uppercase tracking-wider ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              Veri Aktarımı ve Hesap
            </h3>

            <div className="space-y-2">
              {/* İçe / Dışa Aktar */}
              <div
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                  isDark
                    ? 'bg-slate-800/60 border-slate-700'
                    : isGray
                    ? 'bg-white border-slate-300'
                    : 'bg-slate-50/80 border-slate-200'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold">Proje İçe / Dışa Aktarma</div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    JSON yedeği alın, proje aktarın veya şablon yükleyin.
                  </div>
                </div>
                {onOpenTransferModal ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenTransferModal();
                    }}
                    className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                      isDark
                        ? 'bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border-indigo-500/40'
                        : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
                    }`}
                  >
                    <FileUp className="w-4 h-4 shrink-0" />
                    <span>İçe / Dışa Aktar</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2 shrink-0">
                    {onExportJson && (
                      <button
                        type="button"
                        onClick={() => {
                          onExportJson();
                          onClose();
                        }}
                        className="h-9 px-3 rounded-xl border border-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileDown className="w-4 h-4 text-indigo-500" />
                        <span>Dışa Aktar</span>
                      </button>
                    )}
                    {onImportJson && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-9 px-3 rounded-xl border border-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileUp className="w-4 h-4 text-emerald-500" />
                        <span>İçe Aktar</span>
                      </button>
                    )}
                  </div>
                )}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  className="hidden"
                  accept=".json"
                />
              </div>

              {/* Kullanıcı Oturumu & Bulut Senkronizasyonu */}
              <div
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                  isDark
                    ? 'bg-slate-800/60 border-slate-700'
                    : isGray
                    ? 'bg-white border-slate-300'
                    : 'bg-slate-50/80 border-slate-200'
                }`}
              >
                {user ? (
                  <>
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <img
                        src={user.photoURL || 'https://www.gravatar.com/avatar/?d=mp'}
                        alt={user.displayName || 'Kullanıcı'}
                        className="w-9 h-9 rounded-full border border-indigo-200 object-cover shrink-0"
                        referrerPolicy="no-referrer"
                      />
                      <div className="min-w-0 flex-1 leading-tight">
                        <div className="text-xs font-bold truncate">
                          {user.displayName || user.email}
                        </div>
                        <div
                          className={`text-[11px] font-semibold inline-flex items-center gap-1 mt-0.5 ${
                            syncStatus === 'error'
                              ? 'text-rose-500'
                              : syncStatus === 'syncing'
                              ? 'text-amber-500'
                              : 'text-emerald-600'
                          }`}
                        >
                          <Cloud className="w-3 h-3 shrink-0" />
                          <span>
                            {syncStatus === 'error'
                              ? 'Bulut Hatası'
                              : syncStatus === 'syncing'
                              ? 'Kaydediliyor...'
                              : 'Bulut Senkronize'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isAdmin && onOpenAdminLicenses && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenAdminLicenses();
                          }}
                          className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                            isDark
                              ? 'bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border-indigo-500/40'
                              : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
                          }`}
                          title="Müşteri ve Kullanıcı Lisanslarını Yönet"
                        >
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>Lisans</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          signOut();
                          onClose();
                        }}
                        className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          isDark
                            ? 'border-rose-500/40 text-rose-300 hover:bg-rose-500/15'
                            : 'border-rose-200 text-rose-600 hover:bg-rose-50'
                        }`}
                        title="Bulut Oturumunu Kapat"
                      >
                        <LogOut className="w-4 h-4 shrink-0" />
                        <span>Çıkış</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="min-w-0">
                      <div className="text-xs font-bold">Bulut Oturumu</div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        Projelerinizi bulutta saklamak ve eşitlemek için giriş yapın.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        signInWithGoogle();
                        onClose();
                      }}
                      className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      <LogIn className="w-4 h-4 text-indigo-400 shrink-0" />
                      <span>Google ile Giriş</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* 3. Sol Menü Sekmeleri Özelleştirme */}
          <section className="space-y-2.5">
            <div>
              <h3
                className={`text-xs font-bold uppercase tracking-wider ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Sol Menü Sekmeleri
              </h3>
              <p
                className={`text-[11px] mt-0.5 ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Ana menü adlarını, sırasını ve görünürlüğünü düzenleyip Kaydet&apos;e basın. 3D Tasarım, Maliyet, Malik Paylaşımı, Teklif, Sözleşme ve Şantiye ekranları Proje Çalışma Masası altındaki 9 aşamadan yönetilir.
              </p>
            </div>

            <div className="space-y-2">
              {editableIndices.map((index, editablePos) => {
                const tab = localTabs[index];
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
                      isDark
                        ? 'bg-slate-800/60 border-slate-700'
                        : isGray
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
                          className={`text-sm font-semibold bg-transparent border-b border-transparent hover:border-indigo-400 focus:border-indigo-500 focus:outline-none w-full truncate ${
                            isDark
                              ? 'text-slate-100'
                              : isGray
                              ? 'text-slate-800'
                              : 'text-slate-900'
                          }`}
                        />
                        <input
                          type="text"
                          value={tab.shortLabel}
                          maxLength={60}
                          aria-label={`${tab.shortLabel} kısa başlık`}
                          onChange={(e) => updateShortLabel(index, e.target.value)}
                          placeholder="Sol menü kısa adı"
                          className={`text-xs bg-transparent border-b border-transparent hover:border-indigo-400 focus:border-indigo-500 focus:outline-none w-full truncate ${
                            isDark
                              ? 'text-slate-400'
                              : isGray
                              ? 'text-slate-600'
                              : 'text-slate-500'
                          }`}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleVisibility(index)}
                        disabled={isLastVisibleCore}
                        aria-label={
                          tab.visible ? `${tab.shortLabel} gizle` : `${tab.shortLabel} göster`
                        }
                        className={`p-1.5 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          isDark
                            ? 'hover:bg-slate-700 text-slate-400 hover:text-slate-100'
                            : 'hover:bg-slate-200 text-slate-500'
                        }`}
                        title={
                          isLastVisibleCore
                            ? 'En az bir ana şirket sekmesi görünür kalmalıdır'
                            : tab.visible
                            ? 'Gizle'
                            : 'Göster'
                        }
                      >
                        {tab.visible ? (
                          <Eye className="w-4 h-4" />
                        ) : (
                          <EyeOff className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => moveEditableUp(editablePos)}
                        disabled={editablePos === 0}
                        aria-label={`${tab.shortLabel} yukarı taşı`}
                        className={`p-1.5 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          isDark
                            ? 'hover:bg-slate-700 text-slate-400 hover:text-slate-100'
                            : 'hover:bg-slate-200 text-slate-500'
                        }`}
                        title="Yukarı taşı"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveEditableDown(editablePos)}
                        disabled={editablePos === editableIndices.length - 1}
                        aria-label={`${tab.shortLabel} aşağı taşı`}
                        className={`p-1.5 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          isDark
                            ? 'hover:bg-slate-700 text-slate-400 hover:text-slate-100'
                            : 'hover:bg-slate-200 text-slate-500'
                        }`}
                        title="Aşağı taşı"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div
          className={`px-5 py-3.5 border-t flex items-center justify-between gap-3 shrink-0 ${
            isDark
              ? 'border-slate-800 bg-slate-950/60'
              : isGray
              ? 'border-slate-300 bg-slate-200/50'
              : 'border-slate-100 bg-slate-50'
          }`}
        >
          <button
            type="button"
            onClick={handleResetDefaults}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              isDark
                ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Varsayılana Sıfırla</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                isDark
                  ? 'hover:bg-slate-800 text-slate-300'
                  : isGray
                  ? 'hover:bg-slate-300'
                  : 'hover:bg-slate-200'
              }`}
            >
              Kapat
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors cursor-pointer"
            >
              Menüyü Kaydet
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
