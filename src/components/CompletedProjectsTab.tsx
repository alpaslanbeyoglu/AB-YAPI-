import React, { useState, useMemo } from 'react';
import {
  Building2,
  Search,
  Plus,
  MapPin,
  Trash2,
  CheckCircle2,
  X,
  RotateCcw,
  ExternalLink,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { AppTheme } from '../types';
import { useCompanyProfile } from '../context/CompanyProfileContext';
import { Logo } from './Logo';
import { ConfirmModal } from './ConfirmModal';
import { PrintAndPdfButtons } from './PrintAndPdfButtons';
import { exportHtmlToPdf, printHtmlContent } from '../utils/pdfExport';
import { escapeHtml } from '../utils/cfoAndReportHelpers';
import {
  ProjectItem,
  loadCompletedProjects,
  saveCompletedProjects,
  removeCompletedProject,
  restoreDefaultCompletedProjects,
  readDeletedDefaultProjectIds,
  parseSafeCoordinates,
  buildSafeMapsUrl,
} from '../utils/completedProjectsData';

interface CompletedProjectsTabProps {
  theme?: AppTheme;
  onTrackProgress?: (title: string, address: string, status: 'completed' | 'ongoing') => void;
}

export const CompletedProjectsTab: React.FC<CompletedProjectsTabProps> = ({
  theme = 'light',
  onTrackProgress,
}) => {
  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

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
  const inputBg = isDark
    ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-indigo-500'
    : isGray
    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500';
  const textTitle = isDark ? 'text-slate-100' : 'text-slate-900';
  const textSecondary = isDark ? 'text-slate-300' : 'text-slate-700';
  const textMuted = isDark ? 'text-slate-400' : 'text-slate-500';
  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';

  const { profile } = useCompanyProfile();

  const [projects, setProjects] = useState<ProjectItem[]>(() => loadCompletedProjects());
  const [deletedDefaultIds, setDeletedDefaultIds] = useState<number[]>(() =>
    readDeletedDefaultProjectIds()
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'ongoing'>('all');
  const [isAddFormOpen, setIsAddFormOpen] = useState(false);
  const [pendingDeleteProject, setPendingDeleteProject] = useState<ProjectItem | null>(null);

  // Add form fields
  const [newTitle, setNewTitle] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newDistrict, setNewDistrict] = useState('Fatih / İstanbul');
  const [newCoords, setNewCoords] = useState('');
  const [newStatus, setNewStatus] = useState<'completed' | 'ongoing'>('completed');
  const [formError, setFormError] = useState<string | null>(null);

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = newTitle.trim();
    const trimmedAddress = newAddress.trim();
    const trimmedDistrict = newDistrict.trim();

    if (!trimmedTitle || !trimmedAddress) {
      setFormError('Lütfen proje başlığı ve açık adres alanlarını doldurun.');
      return;
    }

    let lat = '';
    let lng = '';
    if (newCoords.trim()) {
      const parsedCoords = parseSafeCoordinates(newCoords);
      if (!parsedCoords) {
        setFormError(
          'Koordinat formatı geçersiz. Örnek: "41.0047, 28.9337" şeklinde enlem, boylam girin veya alanı boş bırakın.'
        );
        return;
      }
      lat = parsedCoords.lat;
      lng = parsedCoords.lng;
    }

    const item: ProjectItem = {
      id: Date.now(),
      title: trimmedTitle,
      address: trimmedAddress,
      district: trimmedDistrict || 'İstanbul',
      lat,
      lng,
      isOffice: false,
      status: newStatus,
    };

    const updated = [...projects, item];
    setProjects(updated);
    saveCompletedProjects(updated, deletedDefaultIds);

    setFormError(null);
    setNewTitle('');
    setNewAddress('');
    setNewCoords('');
    setNewStatus('completed');
    setIsAddFormOpen(false);
  };

  const confirmDeleteProject = () => {
    if (!pendingDeleteProject) return;
    const result = removeCompletedProject(projects, pendingDeleteProject.id);
    setProjects(result.projects);
    setDeletedDefaultIds(result.deletedDefaultIds);
    setPendingDeleteProject(null);
  };

  const handleRestoreDefaults = () => {
    const restored = restoreDefaultCompletedProjects(projects);
    setProjects(restored);
    setDeletedDefaultIds([]);
  };

  const completedCount = useMemo(
    () => projects.filter((p) => !p.isOffice && (p.status || 'completed') === 'completed').length,
    [projects]
  );

  const ongoingCount = useMemo(
    () => projects.filter((p) => !p.isOffice && p.status === 'ongoing').length,
    [projects]
  );

  const filteredProjects = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      const matchesSearch =
        !term ||
        p.title.toLowerCase().includes(term) ||
        p.address.toLowerCase().includes(term) ||
        p.district.toLowerCase().includes(term);

      const status = p.status || 'completed';
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'completed' && !p.isOffice && status === 'completed') ||
        (statusFilter === 'ongoing' && !p.isOffice && status === 'ongoing');

      return matchesSearch && matchesStatus;
    });
  }, [projects, searchQuery, statusFilter]);

  const printableReferenceCount = useMemo(
    () => filteredProjects.filter((p) => !p.isOffice).length,
    [filteredProjects]
  );

  const printHeadingLabel =
    statusFilter === 'completed'
      ? `${printableReferenceCount} Tamamlanan Referans Proje Listesi`
      : statusFilter === 'ongoing'
      ? `${printableReferenceCount} Yapılmakta Olan Proje Listesi`
      : `${printableReferenceCount} Referans Proje Listesi`;

  const brandName = profile.companyName?.trim() || 'AB YAPI';
  const legalHeading = profile.legalName?.trim() || brandName;

  const generateReferencesHtml = () => {
    const safeLegal = escapeHtml(legalHeading);
    const safeBrand = escapeHtml(brandName);
    const safeSlogan = escapeHtml(profile.slogan || '');
    const safeHeading = escapeHtml(printHeadingLabel);
    const logoSrc = profile.logoBase64 ? escapeHtml(profile.logoBase64) : '';
    const completedRefs = filteredProjects.filter((p) => !p.isOffice && (p.status || 'completed') === 'completed');
    const ongoingRefs = filteredProjects.filter((p) => !p.isOffice && p.status === 'ongoing');
    const officeRefs = filteredProjects.filter((p) => Boolean(p.isOffice));

    const cardsHtml = filteredProjects
      .map((p) => {
        const badge = p.isOffice
          ? 'Merkez Ofis'
          : p.status === 'ongoing'
          ? 'Yapılmakta Olan'
          : 'Tamamlandı';
        const badgeStyle = p.isOffice
          ? 'background:#e0e7ff;color:#3730a3;'
          : p.status === 'ongoing'
          ? 'background:#fef3c7;color:#92400e;'
          : 'background:#dcfce7;color:#166534;';
        return `<div class="card">
          <div class="card-top">
            <span class="badge" style="${badgeStyle}">${badge}</span>
            <span class="district">${escapeHtml(p.district || '')}</span>
          </div>
          <div class="card-title">${escapeHtml(p.title)}</div>
          <div class="card-addr">${escapeHtml(p.address)}</div>
        </div>`;
      })
      .join('');

    return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <title>${safeBrand} - Referans Projeler Kataloğu</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; font-size: 12px; line-height: 1.5; margin: 0; padding: 14px; background: #ffffff; }
    .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 16px; }
    .header h1 { font-size: 18px; margin: 4px 0 2px; }
    .slogan { font-size: 10px; font-weight: 700; letter-spacing: 1px; color: #4338ca; text-transform: uppercase; }
    .subtitle { font-size: 11px; color: #475569; margin-top: 4px; }
    .summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 16px; }
    .stat { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; background: #f8fafc; text-align: center; }
    .stat-label { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .stat-val { font-size: 16px; font-weight: 800; color: #0f172a; font-variant-numeric: tabular-nums; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
    .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 12px; background: #ffffff; page-break-inside: avoid; }
    .card-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; font-size: 10px; }
    .badge { padding: 2px 6px; border-radius: 4px; font-weight: 700; }
    .district { color: #64748b; }
    .card-title { font-size: 12px; font-weight: 700; color: #0f172a; margin-bottom: 4px; }
    .card-addr { font-size: 10.5px; color: #475569; border-top: 1px solid #e2e8f0; padding-top: 4px; }
    .footer { margin-top: 18px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <section data-print-section="header" data-print-label="Firma Anteti ve Katalog Başlığı" data-print-required="true" class="header">
    ${logoSrc ? `<img src="${logoSrc}" alt="${safeBrand}" style="max-height:48px;max-width:150px;object-fit:contain;margin-bottom:6px;" />` : ''}
    <h1>${safeLegal}</h1>
    ${safeSlogan ? `<div class="slogan">${safeSlogan}</div>` : ''}
    <div class="subtitle">${safeHeading} · ${escapeHtml(new Date().toLocaleDateString('tr-TR'))}</div>
  </section>

  <section data-print-section="summary_counts" data-print-label="Referans Portföy Özeti" class="summary">
    <div class="stat"><div class="stat-label">Tamamlanan Referans</div><div class="stat-val">${completedRefs.length}</div></div>
    <div class="stat"><div class="stat-label">Yapılmakta Olan</div><div class="stat-val">${ongoingRefs.length}</div></div>
    <div class="stat"><div class="stat-label">Toplam Kayıt</div><div class="stat-val">${filteredProjects.length}${officeRefs.length > 0 ? ` (${officeRefs.length} Ofis)` : ''}</div></div>
  </section>

  <section data-print-section="projects_grid" data-print-label="Referans Projeler Listesi">
    <div class="grid">${cardsHtml}</div>
  </section>

  <section data-print-section="contact_footer" data-print-label="Kurumsal İletişim Bilgileri" class="footer">
    <span>${safeLegal}${profile.address ? ` · ${escapeHtml(profile.address)}` : ''}</span>
    <span>${[profile.phone, profile.website].filter(Boolean).map((v) => escapeHtml(v || '')).join(' · ')}</span>
  </section>
</body>
</html>`;
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 pb-16">
      {/* HEADER SECTION FOR PRINTING AND CONTROL */}
      <div className={`${cardBg} rounded-2xl border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden`}>
        <div className="flex items-center gap-3.5">
          <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
            isDark
              ? 'bg-emerald-950/60 border-emerald-800 text-emerald-400'
              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}>
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className={`text-lg sm:text-xl font-bold tracking-tight ${textTitle}`}>
              Referans Projelerimiz
            </h1>
            <p className={`text-xs sm:text-sm mt-0.5 ${textMuted}`}>
              {brandName} tarafından tamamlanan ve devam eden kentsel dönüşüm referans projeleri.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {deletedDefaultIds.length > 0 && (
            <button
              type="button"
              onClick={handleRestoreDefaults}
              className={`min-h-10 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${focusRing} ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="tabular-nums">Varsayılanları Geri Yükle ({deletedDefaultIds.length})</span>
            </button>
          )}

          <button
            type="button"
            aria-expanded={isAddFormOpen}
            aria-controls="add-reference-project-panel"
            onClick={() => {
              setFormError(null);
              setIsAddFormOpen((prev) => !prev);
            }}
            className={`min-h-10 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${focusRing} ${
              isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700'
                : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
            }`}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Yeni Referans Ekle</span>
            {isAddFormOpen ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <PrintAndPdfButtons
            onExportPdf={async (filteredHtml) => {
              const html = filteredHtml ?? generateReferencesHtml();
              const safeName = (profile.companyName || 'AB_YAPI').replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g, '_');
              await exportHtmlToPdf(html, `${safeName}_Referans_Projeler_${new Date().toISOString().slice(0, 10)}.pdf`);
            }}
            onPrint={(filteredHtml) => {
              const html = filteredHtml ?? generateReferencesHtml();
              printHtmlContent(html, `${profile.companyName || 'AB_YAPI'}_Referans_Projeler`);
            }}
            getHtmlContent={generateReferencesHtml}
            documentTitle="Referans Projeler Kataloğu"
            theme={theme}
          />
        </div>
      </div>

      {/* COMPACT PRINT-ONLY HEADER */}
      <div className="hidden print:block text-center space-y-2 pb-6 border-b border-slate-200">
        <div className="flex justify-center mb-2">
          <Logo size="lg" variant="compact" theme="light" />
        </div>
        <h1 className="text-2xl font-black text-slate-900">{legalHeading}</h1>
        {profile.slogan && (
          <p className="text-[11px] font-mono tracking-widest text-indigo-700 uppercase font-semibold">
            {profile.slogan}
          </p>
        )}
        <p className="text-xs font-semibold text-slate-700 tabular-nums">{printHeadingLabel}</p>
      </div>

      {/* COLLAPSIBLE FORM: ADD NEW PROJECT (no-print) */}
      {isAddFormOpen && (
        <section
          id="add-reference-project-panel"
          aria-label="Yeni referans proje ekleme formu"
          className={`${cardBg} rounded-2xl border p-5 space-y-4 print:hidden`}
        >
          <div className={`flex items-center justify-between pb-3 border-b ${borderHairline}`}>
            <h2 className={`text-sm font-bold ${textTitle}`}>Yeni Referans Proje Ekle</h2>
            <button
              type="button"
              aria-label="Formu kapat"
              onClick={() => {
                setIsAddFormOpen(false);
                setFormError(null);
              }}
              className={`min-h-8 min-w-8 inline-flex items-center justify-center rounded-lg cursor-pointer ${textMuted} hover:text-slate-700 ${focusRing}`}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {formError && (
            <div role="alert" className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs font-medium text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleAddProject} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              <div>
                <label htmlFor="ref-project-title" className={`block text-[11px] font-semibold mb-1 ${textSecondary}`}>
                  Proje Başlığı / Apartman Adı *
                </label>
                <input
                  id="ref-project-title"
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => {
                    setNewTitle(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="Örn: Çınar Sk. No: 18"
                  className={`w-full min-h-10 text-xs px-3 py-2 rounded-lg border outline-none transition-colors focus:ring-2 focus:ring-indigo-500/20 ${inputBg}`}
                />
              </div>

              <div>
                <label htmlFor="ref-project-address" className={`block text-[11px] font-semibold mb-1 ${textSecondary}`}>
                  Açık Adres (Sokak & Kapı No) *
                </label>
                <input
                  id="ref-project-address"
                  type="text"
                  required
                  value={newAddress}
                  onChange={(e) => {
                    setNewAddress(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="Örn: Çınar Sk. No: 18, Kocamustafapaşa"
                  className={`w-full min-h-10 text-xs px-3 py-2 rounded-lg border outline-none transition-colors focus:ring-2 focus:ring-indigo-500/20 ${inputBg}`}
                />
              </div>

              <div>
                <label htmlFor="ref-project-district" className={`block text-[11px] font-semibold mb-1 ${textSecondary}`}>
                  İlçe / Şehir *
                </label>
                <input
                  id="ref-project-district"
                  type="text"
                  required
                  value={newDistrict}
                  onChange={(e) => setNewDistrict(e.target.value)}
                  placeholder="Örn: Fatih / İstanbul"
                  className={`w-full min-h-10 text-xs px-3 py-2 rounded-lg border outline-none transition-colors focus:ring-2 focus:ring-indigo-500/20 ${inputBg}`}
                />
              </div>

              <div>
                <label htmlFor="ref-project-coords" className={`block text-[11px] font-semibold mb-1 ${textSecondary}`}>
                  Koordinatlar (Opsiyonel)
                </label>
                <input
                  id="ref-project-coords"
                  type="text"
                  value={newCoords}
                  onChange={(e) => {
                    setNewCoords(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="41.0047, 28.9337"
                  className={`w-full min-h-10 text-xs font-mono tabular-nums px-3 py-2 rounded-lg border outline-none transition-colors focus:ring-2 focus:ring-indigo-500/20 ${inputBg}`}
                />
              </div>

              <div>
                <span className={`block text-[11px] font-semibold mb-1 ${textSecondary}`}>Proje Durumu</span>
                <div
                  role="group"
                  aria-label="Yeni proje durumu"
                  className={`flex items-center gap-1 p-1 rounded-lg border min-h-10 ${
                    isDark ? 'bg-slate-950 border-slate-700' : 'bg-slate-100 border-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={newStatus === 'completed'}
                    onClick={() => setNewStatus('completed')}
                    className={`flex-1 min-h-8 text-xs py-1 px-2 rounded-md font-semibold transition-colors cursor-pointer ${focusRing} ${
                      newStatus === 'completed'
                        ? 'bg-emerald-600 text-white'
                        : isDark
                        ? 'text-slate-300 hover:text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Tamamlandı
                  </button>
                  <button
                    type="button"
                    aria-pressed={newStatus === 'ongoing'}
                    onClick={() => setNewStatus('ongoing')}
                    className={`flex-1 min-h-8 text-xs py-1 px-2 rounded-md font-semibold transition-colors cursor-pointer ${focusRing} ${
                      newStatus === 'ongoing'
                        ? 'bg-amber-600 text-white'
                        : isDark
                        ? 'text-slate-300 hover:text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Yapılmakta
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsAddFormOpen(false);
                  setFormError(null);
                }}
                className={`min-h-9 px-4 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${focusRing} ${
                  isDark
                    ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                }`}
              >
                Vazgeç
              </button>
              <button
                type="submit"
                className={`min-h-9 inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg text-xs transition-colors cursor-pointer ${focusRing}`}
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Projeyi Listeye Ekle</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* SEARCH AND FILTER STATUS TABS (no-print) */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 print:hidden">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Sokak adı, proje başlığı veya ilçe ara"
            placeholder="Sokak adı, proje başlığı veya ilçe ara..."
            className={`w-full min-h-10 text-xs pl-9 pr-8 py-2 rounded-lg border outline-none transition-colors focus:ring-2 focus:ring-indigo-500/20 ${inputBg}`}
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Aramayı temizle"
              onClick={() => setSearchQuery('')}
              className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-600 cursor-pointer ${focusRing}`}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div
            role="group"
            aria-label="Referans durumu filtresi"
            className={`flex items-center gap-1 p-1 rounded-lg border text-xs ${
              isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
            }`}
          >
            <button
              type="button"
              aria-pressed={statusFilter === 'all'}
              onClick={() => setStatusFilter('all')}
              className={`min-h-9 px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${focusRing} ${
                statusFilter === 'all'
                  ? isDark
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-slate-900 shadow-2xs'
                  : isDark
                  ? 'text-slate-300 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tümü <span className="font-mono tabular-nums ml-1">({projects.length})</span>
            </button>
            <button
              type="button"
              aria-pressed={statusFilter === 'completed'}
              onClick={() => setStatusFilter('completed')}
              className={`min-h-9 px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 ${focusRing} ${
                statusFilter === 'completed'
                  ? 'bg-emerald-600 text-white'
                  : isDark
                  ? 'text-slate-300 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Tamamlananlar <span className="font-mono tabular-nums">({completedCount})</span>
              </span>
            </button>
            <button
              type="button"
              aria-pressed={statusFilter === 'ongoing'}
              onClick={() => setStatusFilter('ongoing')}
              className={`min-h-9 px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 ${focusRing} ${
                statusFilter === 'ongoing'
                  ? 'bg-amber-600 text-white'
                  : isDark
                  ? 'text-slate-300 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Yapılmakta <span className="font-mono tabular-nums">({ongoingCount})</span>
              </span>
            </button>
          </div>

          <span className={`text-xs font-mono tabular-nums font-semibold shrink-0 ${textMuted}`}>
            {filteredProjects.length} kayıt
          </span>
        </div>
      </div>

      {/* LIST OF PROJECTS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 print:grid-cols-2 print:gap-4">
        {filteredProjects.length > 0 ? (
          filteredProjects.map((p) => {
            const isOffice = Boolean(p.isOffice);
            const status = p.status || 'completed';

            let statusTextClass = isDark ? 'text-emerald-400' : 'text-emerald-700';
            let statusLabel = 'Tamamlandı';

            if (isOffice) {
              statusTextClass = isDark ? 'text-indigo-400' : 'text-indigo-700';
              statusLabel = 'Merkez Ofis';
            } else if (status === 'ongoing') {
              statusTextClass = isDark ? 'text-amber-400' : 'text-amber-700';
              statusLabel = 'Yapılmakta Olan';
            }

            const mapsUrl = buildSafeMapsUrl(p);

            return (
              <article
                key={p.id}
                className={`${cardBg} rounded-2xl border p-5 flex flex-col justify-between gap-4`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`font-semibold ${statusTextClass}`}>{statusLabel}</span>
                    <span className={`text-[11px] truncate ${textMuted}`}>{p.district}</span>
                  </div>

                  <h2 className={`text-sm font-bold tracking-tight leading-snug ${textTitle}`}>
                    {p.title}
                  </h2>

                  <div className={`pt-2.5 border-t flex items-start gap-2 text-xs leading-relaxed ${borderHairline} ${textSecondary}`}>
                    <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="break-words">{p.address}</span>
                  </div>
                </div>

                <div className={`flex items-center gap-2 pt-3 border-t print:hidden ${borderHairline}`}>
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex-1 min-h-9 inline-flex items-center justify-center gap-1.5 px-3 py-2 font-semibold text-xs rounded-lg transition-colors border ${focusRing} ${
                      isDark
                        ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                    }`}
                  >
                    <span>Haritada Aç</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>

                  {onTrackProgress && !isOffice && status === 'ongoing' && (
                    <button
                      type="button"
                      onClick={() => onTrackProgress(p.title, p.address || p.title, status)}
                      className={`flex-1 min-h-9 px-3 py-2 font-semibold text-xs rounded-lg transition-colors border cursor-pointer ${focusRing} ${
                        isDark
                          ? 'bg-amber-950/60 hover:bg-amber-900/60 text-amber-300 border-amber-800'
                          : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                      }`}
                    >
                      Şantiye Süreci
                    </button>
                  )}

                  {!isOffice && (
                    <button
                      type="button"
                      aria-label={`${p.title} referans kaydını sil`}
                      onClick={() => setPendingDeleteProject(p)}
                      className={`min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg transition-colors border cursor-pointer ${focusRing} ${
                        isDark
                          ? 'bg-slate-800 hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 border-slate-700 hover:border-rose-800'
                          : 'bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 border-slate-200 hover:border-rose-200'
                      }`}
                      title="Projeyi Sil"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </article>
            );
          })
        ) : (
          <div className={`col-span-full py-12 text-center rounded-2xl border border-dashed space-y-2.5 ${cardBg}`}>
            <p className={`text-sm font-semibold ${textTitle}`}>
              Arama ve filtre kriterlerine uygun referans proje kaydı bulunamadı.
            </p>
            {(searchQuery || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                className={`min-h-9 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${focusRing} ${
                  isDark
                    ? 'text-indigo-300 bg-indigo-950/60 hover:bg-indigo-900/60'
                    : 'text-indigo-700 bg-indigo-50 hover:bg-indigo-100'
                }`}
              >
                Filtreleri Temizle
              </button>
            )}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={pendingDeleteProject !== null}
        title="Referans proje kaldırılsın mı?"
        message={`“${pendingDeleteProject?.title || ''}” kaydı referans listesinden kaldırılacak. Varsayılan referanslar gerektiğinde tek tıkla geri yüklenebilir.`}
        confirmLabel="Listeden Kaldır"
        isDestructive
        theme={theme}
        onCancel={() => setPendingDeleteProject(null)}
        onConfirm={confirmDeleteProject}
      />
    </div>
  );
};
