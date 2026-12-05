import React, { useState, useMemo } from 'react';
import {
  Download,
  Trash2,
  MapPin,
  Building2,
  FileUp,
  Search,
  X,
  Activity,
  Plus,
} from 'lucide-react';
import { SavedProjectData, AppTheme } from '../types';
import { TabId } from '../config/tabs';
import { getLocalProgressItemByKeys, resolveProjectProgressKeys } from '../utils/syncKeys';
import { ConfirmModal } from './ConfirmModal';
import { getCurrentArchiveProjects } from '../utils/projectArchive';
import {
  ProjectFilterStatus,
  resolveProjectStatus,
  getProjectStatusBucket,
  matchesProjectStatusFilter,
  getProjectStatusMeta,
  getProjectModelLabel,
  getProjectFlatCount,
  getProjectTimestamp,
  formatProjectDate,
  formatShortBudget,
  aggregatePortfolioMetrics,
} from '../utils/projectStatus';

interface HistoryTabProps {
  historyList: SavedProjectData[];
  onLoadItem: (data: SavedProjectData) => void;
  onClearHistory?: () => void;
  onDeleteItem: (identifier: number | string) => void;
  onOpenTransferModal?: () => void;
  theme?: AppTheme;
  onNavigate?: (tab: TabId, project?: SavedProjectData) => void;
  onNewProject?: () => void;
}

type ArchiveFilterSegment = ProjectFilterStatus | 'site-record';
type ArchiveSortKey = 'newest' | 'oldest' | 'area' | 'amount';

export const HistoryTab: React.FC<HistoryTabProps> = ({
  historyList,
  onLoadItem,
  onDeleteItem,
  onOpenTransferModal,
  theme = 'light',
  onNavigate,
  onNewProject,
}) => {
  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const visibleHistory = useMemo(() => getCurrentArchiveProjects(historyList), [historyList]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSegment, setFilterSegment] = useState<ArchiveFilterSegment>('all');
  const [pendingDeletion, setPendingDeletion] = useState<SavedProjectData | null>(null);
  const [sortBy, setSortBy] = useState<ArchiveSortKey>('newest');

  const cardBg = isDark
    ? 'bg-slate-900 border-slate-800'
    : isGray
    ? 'bg-white border-slate-300'
    : 'bg-white border-slate-200';
  const borderHairline = isDark
    ? 'border-slate-800'
    : isGray
    ? 'border-slate-300'
    : 'border-slate-200';
  const divideHairline = isDark
    ? 'divide-slate-800'
    : isGray
    ? 'divide-slate-200'
    : 'divide-slate-100';
  const textTitle = isDark ? 'text-slate-100' : 'text-slate-900';
  const textSecondary = isDark ? 'text-slate-300' : 'text-slate-700';
  const textMuted = isDark ? 'text-slate-400' : 'text-slate-500';
  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';

  // Unified Portfolio Aggregates (matches CompanyProfileTab KPIs)
  const portfolioStats = useMemo(
    () => aggregatePortfolioMetrics(visibleHistory),
    [visibleHistory]
  );

  const archiveItems = useMemo(() => {
    const keyCounts = new Map<string, number>();
    const projects = historyList.map((item, originalIndex) => {
      const keys = resolveProjectProgressKeys({
        projectAddress: item.projectAddress,
        projectName: item.params?.projectName,
        proposalNumber: item.params?.offerMeta?.proposalNumber,
        registerAliases: false,
      });
      for (const key of keys.candidateKeys) {
        keyCounts.set(key, (keyCounts.get(key) ?? 0) + 1);
      }
      return { item, originalIndex, keys };
    });

    const visible = new Set(visibleHistory);
    return projects
      .filter(({ item }) => visible.has(item))
      .map(({ item, originalIndex, keys }) => {
        const candidateKeys = keys.candidateKeys.filter(
          (key) => key === keys.primaryKey || keyCounts.get(key) === 1
        );
        const hasSiteRecord = getLocalProgressItemByKeys(candidateKeys, 'stages') !== null;
        return { item, originalIndex, hasSiteRecord };
      });
  }, [historyList, visibleHistory]);

  const siteRecordCount = useMemo(
    () => archiveItems.filter(({ hasSiteRecord }) => hasSiteRecord).length,
    [archiveItems]
  );

  const confirmDeletion = () => {
    if (!pendingDeletion) return;
    const index = historyList.indexOf(pendingDeletion);
    if (index !== -1) {
      onDeleteItem(index);
    } else if (pendingDeletion.projectAddress) {
      onDeleteItem(pendingDeletion.projectAddress);
    }
    setPendingDeletion(null);
  };

  const filteredHistory = useMemo(() => {
    let items = [...archiveItems];

    if (filterSegment === 'site-record') {
      items = items.filter(({ hasSiteRecord }) => hasSiteRecord);
    } else if (filterSegment !== 'all') {
      items = items.filter(({ item }) => matchesProjectStatusFilter(item, filterSegment));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      items = items.filter(({ item }) => {
        const address = (item.projectAddress || '').toLowerCase();
        const name = (item.params?.projectName || '').toLowerCase();
        const model = getProjectModelLabel(item.params?.projectModel).toLowerCase();
        const dateStr = formatProjectDate(item.updatedAt || item.savedAt).toLowerCase();
        return address.includes(q) || name.includes(q) || model.includes(q) || dateStr.includes(q);
      });
    }

    items.sort((a, b) => {
      if (sortBy === 'newest') {
        return getProjectTimestamp(b.item) - getProjectTimestamp(a.item);
      }
      if (sortBy === 'oldest') {
        return getProjectTimestamp(a.item) - getProjectTimestamp(b.item);
      }
      if (sortBy === 'area') {
        return Number(b.item.results?.totalArea || 0) - Number(a.item.results?.totalArea || 0);
      }
      if (sortBy === 'amount') {
        return Number(b.item.results?.grandTotal || 0) - Number(a.item.results?.grandTotal || 0);
      }
      return 0;
    });

    return items;
  }, [archiveItems, filterSegment, searchQuery, sortBy]);

  const filterSegments: { id: ArchiveFilterSegment; label: string; count: number }[] = [
    { id: 'all', label: 'Tümü', count: portfolioStats.totalProjects },
    { id: 'active_site', label: 'Aktif Şantiye', count: portfolioStats.activeAndAccepted },
    { id: 'presented', label: 'Teklif Sunuldu', count: portfolioStats.presentedCount },
    { id: 'draft', label: 'Taslak', count: portfolioStats.draftCount },
    { id: 'archived', label: 'Arşiv', count: portfolioStats.archivedCount },
    { id: 'site-record', label: 'Şantiye Kayıtlı', count: siteRecordCount },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 pb-16">
      {/* EXECUTIVE TOP HEADER */}
      <div className={`p-5 sm:p-6 rounded-2xl border ${cardBg} flex flex-col md:flex-row items-start md:items-center justify-between gap-4`}>
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-indigo-600 text-white shrink-0">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className={`font-bold text-lg sm:text-xl tracking-tight ${textTitle}`}>Proje Arşivi</h1>
            <p className={`text-xs sm:text-sm font-mono tabular-nums ${textMuted}`}>
              {visibleHistory.length} kayıtlı proje
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full md:w-auto">
          {onNewProject && (
            <button
              type="button"
              onClick={onNewProject}
              className={`min-h-10 flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer ${focusRing}`}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Yeni Proje Başlat</span>
            </button>
          )}

          {onOpenTransferModal && (
            <button
              type="button"
              onClick={onOpenTransferModal}
              className={`min-h-10 flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${focusRing} ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
              }`}
            >
              <FileUp className="w-4 h-4 text-indigo-600" aria-hidden="true" />
              <span>İçe / Dışa Aktar</span>
            </button>
          )}
        </div>
      </div>

      {/* SEARCH, SEGMENT TABS & SORT CONTROLS */}
      <div className={`p-4 rounded-2xl border ${cardBg} flex flex-col lg:flex-row lg:items-center justify-between gap-3`}>
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Proje durumu filtresi">
          {filterSegments.map((tab) => {
            const isActive = filterSegment === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setFilterSegment(tab.id)}
                className={`min-h-9 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${focusRing} ${
                  isActive
                    ? isDark
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-900 text-white'
                    : isDark
                    ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}{' '}
                <span className={`font-mono tabular-nums ml-1 ${isActive ? 'text-slate-200' : 'text-slate-400'}`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Sort */}
        <div className="flex items-center gap-2.5 w-full lg:w-auto justify-between lg:justify-end">
          <div className="relative flex-1 lg:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Proje adı, adres veya tarih ara"
              placeholder="Proje adı veya adres ara..."
              className={`w-full min-h-9 pl-9 pr-8 py-1.5 text-xs rounded-lg border focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 ${
                isDark
                  ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500'
                  : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:bg-white'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Aramayı temizle"
                onClick={() => setSearchQuery('')}
                className={`absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded cursor-pointer ${focusRing}`}
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <select
            aria-label="Projeleri sırala"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ArchiveSortKey)}
            className={`min-h-9 text-xs font-semibold py-1.5 px-3 rounded-lg border focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer shrink-0 ${
              isDark
                ? 'bg-slate-950 border-slate-700 text-slate-200'
                : 'bg-white border-slate-300 text-slate-700'
            }`}
          >
            <option value="newest">En Yeni Güncelleme</option>
            <option value="oldest">En Eski</option>
            <option value="area">İnşaat Alanı</option>
            <option value="amount">Proje Tutarı</option>
          </select>
        </div>
      </div>

      {/* PROJECT CARDS GRID */}
      {visibleHistory.length === 0 ? (
        <div className={`rounded-2xl border border-dashed p-12 text-center text-xs space-y-3 ${cardBg}`}>
          <div className={`w-12 h-12 rounded-xl border flex items-center justify-center mx-auto ${
            isDark ? 'bg-indigo-950/60 border-indigo-800 text-indigo-400' : 'bg-indigo-50 border-indigo-200 text-indigo-600'
          }`}>
            <Building2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <p className={`font-bold text-sm ${textTitle}`}>
            Henüz portföyünüzde kayıtlı proje bulunmuyor.
          </p>
          <p className={`max-w-sm mx-auto leading-relaxed ${textMuted}`}>
            Yeni Proje Başlat butonu ile ilk kentsel dönüşüm veya müteahhitlik işinizi oluşturabilir, maliyet ve teklif hesaplamalarını buradan takip edebilirsiniz.
          </p>
          {onNewProject && (
            <button
              type="button"
              onClick={onNewProject}
              className={`min-h-10 inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700 transition cursor-pointer ${focusRing}`}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>İlk Projenizi Oluşturun</span>
            </button>
          )}
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className={`rounded-2xl border border-dashed p-10 text-center text-xs space-y-3 ${cardBg}`}>
          <Search className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
          <p className={`font-semibold text-sm ${textTitle}`}>
            Arama ve filtre kriterlerine uygun proje kaydı bulunamadı.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFilterSegment('all');
            }}
            className={`min-h-9 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${focusRing} ${
              isDark
                ? 'text-indigo-300 bg-indigo-950/60 hover:bg-indigo-900/60'
                : 'text-indigo-700 bg-indigo-50 hover:bg-indigo-100'
            }`}
          >
            Filtreleri Temizle
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredHistory.map(({ item, originalIndex, hasSiteRecord }) => {
            const status = resolveProjectStatus(item);
            const bucket = getProjectStatusBucket(status);
            const statusMeta = getProjectStatusMeta(status, isDark);
            const projName = item.params?.projectName?.trim() || item.projectAddress || 'İsimsiz Proje';
            const totalArea = Number(item.results?.totalArea || 0);
            const flatCount = getProjectFlatCount(item);
            const grandTotal = Number(item.results?.grandTotal || 0);

            return (
              <article
                key={`${item.projectAddress}-${originalIndex}`}
                className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                  bucket === 'active_site'
                    ? isDark
                      ? 'bg-slate-900 border-emerald-800/80'
                      : 'bg-white border-emerald-300'
                    : cardBg
                }`}
              >
                {/* Card Header & Unboxed Status Metadata */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      <span className={statusMeta.textClass}>{statusMeta.label}</span>
                      {hasSiteRecord && (
                        <>
                          <span aria-hidden="true" className={textMuted}>·</span>
                          <span className={`inline-flex items-center gap-1 font-medium ${isDark ? 'text-sky-400' : 'text-sky-700'}`}>
                            <Activity className="w-3 h-3" aria-hidden="true" />
                            Şantiye kaydı
                          </span>
                        </>
                      )}
                    </div>

                    <span className={`text-[11px] font-mono tabular-nums shrink-0 ${textMuted}`}>
                      {formatProjectDate(item.updatedAt || item.savedAt)}
                    </span>
                  </div>

                  <div>
                    <h2 className={`text-sm font-bold line-clamp-1 leading-snug ${textTitle}`}>
                      {projName}
                    </h2>
                    <p className={`text-xs flex items-center gap-1 mt-1 line-clamp-1 ${textMuted}`}>
                      <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.projectAddress || 'Adres girilmedi'}</span>
                    </p>
                  </div>
                </div>

                {/* Single-Elevation Hairline Metrics Row */}
                <div className={`grid grid-cols-3 divide-x border-y py-2.5 text-center ${borderHairline} ${divideHairline}`}>
                  <div className="px-1.5">
                    <span className={`block text-[10px] font-medium ${textMuted}`}>Alan</span>
                    <span className={`font-mono tabular-nums font-bold text-xs mt-0.5 block ${textTitle}`}>
                      {totalArea > 0 ? `${Math.round(totalArea).toLocaleString('tr-TR')} m²` : '—'}
                    </span>
                  </div>
                  <div className="px-1.5">
                    <span className={`block text-[10px] font-medium ${textMuted}`}>Bölüm</span>
                    <span className={`font-mono tabular-nums font-bold text-xs mt-0.5 block ${textTitle}`}>
                      {flatCount} adet
                    </span>
                  </div>
                  <div className="px-1.5">
                    <span className={`block text-[10px] font-medium ${textMuted}`}>Bütçe</span>
                    <span className={`font-mono tabular-nums font-bold text-xs mt-0.5 block ${isDark ? 'text-indigo-400' : 'text-indigo-700'}`}>
                      {grandTotal > 0 ? formatShortBudget(grandTotal) : '—'}
                    </span>
                  </div>
                </div>

                {/* Direct Action Hub */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onLoadItem(item)}
                      className={`flex-1 min-h-9 py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${focusRing}`}
                      title="Bu projeyi aktif çalışma ekranına yükler"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Projeyi Aç</span>
                    </button>

                    <button
                      type="button"
                      aria-label={`${projName} projesini sil`}
                      onClick={() => setPendingDeletion(item)}
                      className={`min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${focusRing} ${
                        isDark
                          ? 'text-slate-400 hover:text-rose-400 hover:bg-rose-950/60 border-slate-700 hover:border-rose-800'
                          : 'text-slate-500 hover:text-rose-600 hover:bg-rose-50 border-slate-200 hover:border-rose-200'
                      }`}
                      title="Projeyi Sil"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Lifecycle jump buttons */}
                  {onNavigate && (
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onNavigate('teklif', item)}
                        className={`min-h-9 px-2 rounded-lg text-xs font-semibold border text-center transition-colors cursor-pointer ${focusRing} ${
                          isDark
                            ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                        title="Teklif Mektubunu Aç"
                      >
                        Teklif
                      </button>

                      <button
                        type="button"
                        onClick={() => onNavigate('sozlesme', item)}
                        className={`min-h-9 px-2 rounded-lg text-xs font-semibold border text-center transition-colors cursor-pointer ${focusRing} ${
                          isDark
                            ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                        title="Yapım Sözleşmesini Aç"
                      >
                        Sözleşme
                      </button>

                      <button
                        type="button"
                        onClick={() => onNavigate('surec', item)}
                        className={`min-h-9 px-2 rounded-lg text-xs font-semibold border text-center transition-colors cursor-pointer ${focusRing} ${
                          isDark
                            ? 'bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-300 border-emerald-800'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                        }`}
                        title="İnşaat Süreci ve Şantiyeyi Yönet"
                      >
                        Şantiye
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ARCHIVE TOTALS SUMMARY (Single-elevation divided strip) */}
      <details className={`rounded-2xl border p-4 sm:p-5 ${cardBg}`}>
        <summary className={`cursor-pointer text-sm font-semibold select-none ${textTitle} ${focusRing} rounded`}>
          Arşiv Toplamları
        </summary>
        <div className={`mt-4 pt-4 border-t grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x ${borderHairline} ${divideHairline}`}>
          <div className="py-2 sm:py-0 sm:px-4 first:sm:pl-0 space-y-1">
            <span className={`text-xs font-medium block ${textMuted}`}>Toplam Portföy</span>
            <div className={`text-xl font-bold font-mono tabular-nums ${textTitle}`}>
              {portfolioStats.totalProjects} <span className={`text-xs font-normal ${textMuted}`}>proje</span>
            </div>
            <p className={`text-xs ${textSecondary}`}>
              {portfolioStats.activeAndAccepted} aktif · {portfolioStats.presentedCount} sunuldu · {portfolioStats.draftCount} taslak
            </p>
          </div>

          <div className="py-2 sm:py-0 sm:px-4 space-y-1">
            <span className={`text-xs font-medium block ${textMuted}`}>Aktif İnşaat Alanı</span>
            <div className={`text-xl font-bold font-mono tabular-nums ${textTitle}`}>
              {Math.round(portfolioStats.totalPortfolioArea).toLocaleString('tr-TR')}{' '}
              <span className={`text-xs font-normal ${textMuted}`}>m²</span>
            </div>
            <p className={`text-xs ${textMuted}`}>Arşiv ve reddedilenler hariç toplam alan</p>
          </div>

          <div className="py-2 sm:py-0 sm:px-4 space-y-1">
            <span className={`text-xs font-medium block ${textMuted}`}>Bağımsız Bölüm</span>
            <div className={`text-xl font-bold font-mono tabular-nums ${textTitle}`}>
              {portfolioStats.totalFlats} <span className={`text-xs font-normal ${textMuted}`}>daire / dükkan</span>
            </div>
            <p className={`text-xs ${textMuted}`}>Kayıtlı tüm projelerdeki toplam bölüm sayısı</p>
          </div>

          <div className="py-2 sm:py-0 sm:px-4 last:sm:pr-0 space-y-1">
            <span className={`text-xs font-medium block ${textMuted}`}>Aktif Portföy Bedeli</span>
            <div className={`text-xl font-bold font-mono tabular-nums ${isDark ? 'text-indigo-400' : 'text-indigo-700'}`}>
              {formatShortBudget(portfolioStats.activePortfolioBudget)}
            </div>
            <p className={`text-xs ${textMuted}`}>Hesaplanan yaklaşık inşaat bütçesi toplamı</p>
          </div>
        </div>
      </details>

      <ConfirmModal
        isOpen={pendingDeletion !== null}
        title="Proje silinsin mi?"
        message={`“${pendingDeletion?.params?.projectName || pendingDeletion?.projectAddress || 'İsimsiz Proje'}” projesi, şantiye kayıtları ve 3D önizlemesi silinecek.`}
        confirmLabel="Projeyi sil"
        isDestructive
        theme={theme}
        onCancel={() => setPendingDeletion(null)}
        onConfirm={confirmDeletion}
      />
    </div>
  );
};
