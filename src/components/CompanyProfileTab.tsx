import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Building,
  Upload,
  Trash2,
  Save,
  CheckCircle2,
  UserCheck,
  Users,
  CreditCard,
  FileText,
  Phone,
  Mail,
  Globe,
  MapPin,
  RotateCcw,
  Download,
  UploadCloud,
  Stamp,
  Award,
  ShieldCheck,
  Plus,
  AlertCircle,
  AlertTriangle,
  HardHat,
  ArrowRight,
  Settings2,
  Search,
  Archive,
  ChevronRight,
  FolderOpen,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useCompanyProfile } from '../context/CompanyProfileContext';
import {
  CompanyProfile,
  CompanyProfilePrintOptions,
  SavedProjectData,
  ProjectParams,
  CalculationResult,
  AppTheme,
} from '../types';
import { FIRESTORE_MEDIA_CHAR_LIMIT } from '../utils/syncKeys';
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
  formatCompactCurrency,
  aggregatePortfolioMetrics,
} from '../utils/projectStatus';
import { LiveMarketPricesBar } from './LiveMarketPricesBar';
import { ConfirmModal } from './ConfirmModal';
import { evaluateWorkbenchProject, WorkbenchIssue } from './ProjectWorkbench/WorkbenchLiveSummary';

export interface CompanyProfileTabProps {
  theme?: AppTheme | string;
  historyList?: SavedProjectData[];
  onNavigateToNewWorkOrder?: () => void;
  onOpenQuickProposal?: () => void;
  onContinueActiveProject?: (targetTab?: string, setupStep?: number, focusFieldId?: string) => void;
  onNavigateToArchive?: () => void;
  onNavigateToPortfolio?: () => void;
  onNavigateToCRM?: () => void;
  onNavigateToCost?: () => void;
  onSelectProject?: (project: SavedProjectData, targetTab?: string) => void;
  onDeleteProject?: (addressOrKey: string | number) => void;
  params?: ProjectParams;
  results?: CalculationResult;
}

type DashboardView = 'overview' | 'profile';
type ProjectSortKey = 'newest' | 'area' | 'budget' | 'name';

type ProfileConfirmAction =
  | { type: 'reset' }
  | { type: 'delete_profile'; companyName: string };

const AUTHORIZED_TITLE_PRESETS = [
  'Yönetim Kurulu Başkanı',
  'Şirket Müdürü / Genel Müdür',
  'İnşaat Mühendisi',
  'Proje Müdürü',
  'Mimar',
  'Teknik Müdür'
];

const SECOND_TITLE_PRESETS = [
  'Şantiye Şefi',
  'Proje Müdürü',
  'İş Geliştirme Sorumlusu',
  'Finans Müdürü',
  'Kalite Güvence Sorumlusu',
  'Sözleşmeler Yöneticisi'
];

export const mapIssueToTarget = (
  issue: WorkbenchIssue
): { tab: string; setupStep?: number; focusFieldId?: string } => {
  const normalizedStage = Math.min(9, Math.max(1, Math.round(issue.stage || 1)));
  return {
    tab: 'kurulum',
    setupStep: normalizedStage,
    focusFieldId: issue.focusFieldId,
  };
};

export const CompanyProfileTab: React.FC<CompanyProfileTabProps> = ({
  theme = 'light',
  historyList = [],
  onNavigateToNewWorkOrder,
  onContinueActiveProject,
  onNavigateToArchive,
  onNavigateToPortfolio,
  onSelectProject,
  params,
  results,
}) => {
  const {
    profile,
    profiles,
    updateProfile,
    setLogo,
    removeLogo,
    setStamp,
    removeStamp,
    resetToDefault,
    importProfile,
    switchProfile,
    createNewProfile,
    deleteProfile,
    cloudSyncWarning,
    clearCloudSyncWarning,
  } = useCompanyProfile();

  const normalizedTheme: AppTheme = theme === 'dark' || theme === 'gray' ? theme : 'light';
  const isDark = normalizedTheme === 'dark';
  const isGray = normalizedTheme === 'gray';

  const [formData, setFormData] = useState<CompanyProfile>(profile);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<ProfileConfirmAction | null>(null);

  // Multi-profile state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newCompanyLegalName, setNewCompanyLegalName] = useState('');
  const [newAuthorizedPerson, setNewAuthorizedPerson] = useState('');
  const [createModalError, setCreateModalError] = useState<string | null>(null);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const stampInputRef = useRef<HTMLInputElement>(null);
  const jsonImportRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setFormData(profile);
  }, [profile]);

  useEffect(() => {
    if (!showCreateModal) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCreateModal(false);
        setCreateModalError(null);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [showCreateModal]);

  const showTransientFeedback = (type: 'success' | 'error', message: string) => {
    setProfileFeedback({ type, message });
    window.setTimeout(() => {
      setProfileFeedback((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === 'legalName' || name === 'companyName') {
      setValidationError(null);
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handlePrintOptionToggle = (key: keyof CompanyProfilePrintOptions) => {
    setFormData((prev) => ({
      ...prev,
      printOptions: {
        ...(prev.printOptions || {}),
        [key]: prev.printOptions?.[key] === false ? true : false,
      },
    }));
  };

  const handleSave = () => {
    const trimmedLegalName = (formData.legalName || '').trim();
    const trimmedCompanyName = (formData.companyName || '').trim();

    if (!trimmedLegalName) {
      setValidationError('Tam Ticari Ünvan (Resmî Şirket Adı) boş bırakılamaz. Kaydetmeden önce lütfen şirket unvanını giriniz.');
      setSaveSuccess(false);
      return;
    }
    if (trimmedLegalName.length > 250) {
      setValidationError('Tam Ticari Ünvan en fazla 250 karakter olabilir.');
      setSaveSuccess(false);
      return;
    }
    if (!trimmedCompanyName) {
      setValidationError('Kısa Firma Adı (Marka) boş bırakılamaz. Kaydetmeden önce lütfen kısa firma adını giriniz.');
      setSaveSuccess(false);
      return;
    }
    if (trimmedCompanyName.length > 100) {
      setValidationError('Kısa Firma Adı en fazla 100 karakter olabilir.');
      setSaveSuccess(false);
      return;
    }

    setValidationError(null);
    updateProfile({
      ...formData,
      legalName: trimmedLegalName,
      companyName: trimmedCompanyName,
    });
    setSaveSuccess(true);
    window.setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setMediaWarning('Logo boyutu 2 MB altında olmalıdır.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        if (base64.length > FIRESTORE_MEDIA_CHAR_LIMIT) {
          setMediaWarning(
            `Yüklenen logo görseli (${base64.length.toLocaleString('tr-TR')} karakter) bulut güvenlik sınırını (800.000 karakter) aşıyor. Görsel yalnızca yerel cihazda saklanacak ve buluta gönderilmeyecektir; bulut senkronizasyonu için lütfen daha küçük boyutlu bir görsel yükleyin.`
          );
        } else {
          setMediaWarning(null);
        }
        setLogo(base64);
        setFormData((prev) => ({ ...prev, logoBase64: base64 }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleStampUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setMediaWarning('Kaşe görseli 2 MB altında olmalıdır.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        if (base64.length > FIRESTORE_MEDIA_CHAR_LIMIT) {
          setMediaWarning(
            `Yüklenen kaşe/imza görseli (${base64.length.toLocaleString('tr-TR')} karakter) bulut güvenlik sınırını (800.000 karakter) aşıyor. Görsel yalnızca yerel cihazda saklanacak ve buluta gönderilmeyecektir; bulut senkronizasyonu için lütfen daha küçük boyutlu bir görsel yükleyin.`
          );
        } else {
          setMediaWarning(null);
        }
        setStamp(base64);
        setFormData((prev) => ({ ...prev, stampBase64: base64 }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(formData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `${formData.companyName || 'firma'}_profili.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const parsed = JSON.parse(event.target?.result as string);
          if (!parsed || typeof parsed !== 'object' || (!parsed.companyName && !parsed.legalName)) {
            showTransientFeedback('error', 'Geçersiz profil dosyası: firma adı veya ticari unvan bulunamadı.');
            return;
          }
          importProfile(parsed);
          setFormData(parsed);
          showTransientFeedback('success', 'Firma profili başarıyla içe aktarıldı.');
        } catch {
          showTransientFeedback('error', 'Geçersiz profil dosyası formatı. Lütfen geçerli bir JSON dosyası seçin.');
        }
      };
      reader.readAsText(file);
    }
  };

  const handleCreateNewProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newCompanyName.trim();
    if (!trimmedName) {
      setCreateModalError('Lütfen kısa firma adını giriniz.');
      return;
    }

    const nameExists = profiles.some(
      (p) => p.companyName.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (nameExists) {
      setCreateModalError(`"${trimmedName}" isminde bir firma zaten kayıtlı. Lütfen farklı bir isim giriniz.`);
      return;
    }

    const templateProfile: CompanyProfile = {
      ...profile,
      companyName: trimmedName,
      legalName: newCompanyLegalName.trim() || `${trimmedName} MÜTEAHHİTLİK VE DÖNÜŞÜM HİZMETLERİ LTD. ŞTİ.`,
      authorizedPerson: newAuthorizedPerson.trim() || 'Yeni Yetkili Kişi',
      website: '',
      logoBase64: '',
      stampBase64: '',
    };

    createNewProfile(templateProfile);
    setCreateModalError(null);
    setNewCompanyName('');
    setNewCompanyLegalName('');
    setNewAuthorizedPerson('');
    setShowCreateModal(false);
    showTransientFeedback('success', `"${trimmedName}" firma profili oluşturuldu ve aktif edildi.`);
  };

  const handleConfirmAction = () => {
    if (!confirmAction) return;
    if (confirmAction.type === 'reset') {
      resetToDefault();
      showTransientFeedback('success', 'Firma bilgileri varsayılan ayarlara döndürüldü.');
    } else if (confirmAction.type === 'delete_profile') {
      deleteProfile(confirmAction.companyName);
      showTransientFeedback('success', `"${confirmAction.companyName}" firma profili silindi.`);
    }
    setConfirmAction(null);
  };

  // Dashboard view & project list controls
  const [activeView, setActiveView] = useState<DashboardView>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProjectFilterStatus>('all');
  const [sortKey, setSortKey] = useState<ProjectSortKey>('newest');
  const [showAllProjects, setShowAllProjects] = useState(false);

  const safeHistory = useMemo(
    () => (Array.isArray(historyList) ? historyList : []),
    [historyList]
  );

  // Unified company-wide KPI aggregation from historyList
  const companyMetrics = useMemo(
    () => aggregatePortfolioMetrics(safeHistory),
    [safeHistory]
  );

  // Real filtered & sorted project list
  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = safeHistory.filter((proj) => {
      if (!matchesProjectStatusFilter(proj, statusFilter)) {
        return false;
      }

      if (!q) return true;
      const name = (proj.params?.projectName || '').toLowerCase();
      const address = (proj.projectAddress || '').toLowerCase();
      const model = getProjectModelLabel(proj.params?.projectModel).toLowerCase();
      return name.includes(q) || address.includes(q) || model.includes(q);
    });

    return [...filtered].sort((a, b) => {
      if (sortKey === 'area') {
        return Number(b.results?.totalArea || 0) - Number(a.results?.totalArea || 0);
      }
      if (sortKey === 'budget') {
        return Number(b.results?.grandTotal || 0) - Number(a.results?.grandTotal || 0);
      }
      if (sortKey === 'name') {
        const nameA = (a.params?.projectName || a.projectAddress || '').toLocaleLowerCase('tr-TR');
        const nameB = (b.params?.projectName || b.projectAddress || '').toLocaleLowerCase('tr-TR');
        return nameA.localeCompare(nameB, 'tr-TR');
      }
      return getProjectTimestamp(b) - getProjectTimestamp(a);
    });
  }, [safeHistory, searchQuery, statusFilter, sortKey]);

  const visibleProjects = showAllProjects ? filteredProjects : filteredProjects.slice(0, 8);

  // Active in-memory workspace evaluation (real smart check)
  const isActiveProjectSaved = useMemo(
    () => Boolean(params?.projectAddress && safeHistory.some((p) => p.projectAddress === params.projectAddress)),
    [safeHistory, params?.projectAddress]
  );

  const activeEvaluation = useMemo(() => {
    if (!params || !results) return null;
    return evaluateWorkbenchProject(params, results, isActiveProjectSaved);
  }, [params, results, isActiveProjectSaved]);

  const activeCriticalIssues = useMemo(
    () => (activeEvaluation ? activeEvaluation.issues.filter((i) => i.severity === 'critical') : []),
    [activeEvaluation]
  );
  const activeWarningIssues = useMemo(
    () => (activeEvaluation ? activeEvaluation.issues.filter((i) => i.severity === 'warning') : []),
    [activeEvaluation]
  );

  // Pending proposals for right-side Work Tracking panel (matches presented + draft KPI count)
  const pendingProposalProjects = useMemo(() => {
    return safeHistory
      .filter((proj) => {
        const bucket = getProjectStatusBucket(resolveProjectStatus(proj));
        return bucket === 'presented' || bucket === 'draft';
      })
      .sort((a, b) => {
        const bucketA = getProjectStatusBucket(resolveProjectStatus(a)) === 'presented' ? 0 : 1;
        const bucketB = getProjectStatusBucket(resolveProjectStatus(b)) === 'presented' ? 0 : 1;
        if (bucketA !== bucketB) return bucketA - bucketB;
        return getProjectTimestamp(b) - getProjectTimestamp(a);
      })
      .slice(0, 4);
  }, [safeHistory]);

  // Corporate profile completeness check (real data from CompanyProfile)
  const missingProfileFields = useMemo(() => {
    const missing: string[] = [];
    if (!profile.logoBase64) missing.push('Firma logosu');
    if (!profile.taxNumber?.trim()) missing.push('Vergi numarası');
    if (!profile.iban?.trim()) missing.push('Banka / IBAN bilgisi');
    if (!profile.phone?.trim()) missing.push('Telefon bilgisi');
    return missing;
  }, [profile]);

  const companyInitials = useMemo(() => {
    const words = (profile.companyName || 'AB').trim().split(/\s+/).filter(Boolean);
    return words.slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || 'AB';
  }, [profile.companyName]);

  const activeSitesBreakdown = useMemo(() => {
    const parts: string[] = [];
    if (companyMetrics.activeSites > 0) parts.push(`${companyMetrics.activeSites} sahada`);
    if (companyMetrics.contractedCount > 0) parts.push(`${companyMetrics.contractedCount} sözleşmeli`);
    if (companyMetrics.acceptedCount > 0) parts.push(`${companyMetrics.acceptedCount} onaylı`);
    return parts.length > 0 ? parts.join(' · ') : 'Onaylanmış ve devam eden';
  }, [companyMetrics]);

  const filterButtons: { id: ProjectFilterStatus; label: string; count: number }[] = [
    { id: 'all', label: 'Tümü', count: companyMetrics.totalProjects },
    { id: 'active_site', label: 'Aktif Şantiye', count: companyMetrics.activeAndAccepted },
    { id: 'presented', label: 'Teklif Sunuldu', count: companyMetrics.presentedCount },
    { id: 'draft', label: 'Taslak', count: companyMetrics.draftCount },
    { id: 'archived', label: 'Arşiv', count: companyMetrics.archivedCount },
  ];

  // Theme tokens
  const surfaceCard = isDark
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
  const textPrimary = isDark ? 'text-slate-100' : 'text-slate-900';
  const textSecondary = isDark ? 'text-slate-300' : 'text-slate-700';
  const textMuted = isDark ? 'text-slate-400' : 'text-slate-500';
  const inputSurface = isDark
    ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:bg-slate-900'
    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:bg-white';
  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';
  const secondaryBtn = isDark
    ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700'
    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300';

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-16">
      {/* ========================================================
          TOP COMPANY HEADER & VIEW SWITCHER (GENEL BAKIŞ | FİRMA PROFİLİ)
         ======================================================== */}
      <div className={`flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b ${borderHairline}`}>
        <div className="flex items-center gap-3.5 min-w-0">
          {profile.logoBase64 ? (
            <img
              src={profile.logoBase64}
              alt={profile.companyName || 'Firma Logosu'}
              referrerPolicy="no-referrer"
              className={`w-11 h-11 rounded-xl object-contain bg-white border p-1 shrink-0 ${borderHairline}`}
            />
          ) : (
            <div className={`w-11 h-11 rounded-xl font-bold text-sm flex items-center justify-center shrink-0 tracking-tight ${
              isDark ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-white'
            }`}>
              {companyInitials}
            </div>
          )}

          <div className="min-w-0">
            <h1 className={`text-xl sm:text-2xl font-bold tracking-tight truncate ${textPrimary}`}>
              {profile.companyName || 'AB-YAPI'}
            </h1>
            <div className={`flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs mt-0.5 ${textMuted}`}>
              <span className="truncate max-w-md">{profile.legalName || 'Şirket Genel Yönetim Paneli'}</span>
              {profile.authorizedPerson && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap">{profile.authorizedPerson}</span>
                </>
              )}
              {profiles.length > 1 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap tabular-nums">{profiles.length} kayıtlı firma profili</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Segmented View Switcher */}
        <div
          role="group"
          aria-label="Görünüm seçici"
          className={`flex items-center gap-1 p-1 rounded-lg border self-start md:self-auto shrink-0 ${
            isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-100 border-slate-200/80'
          }`}
        >
          <button
            type="button"
            aria-pressed={activeView === 'overview'}
            onClick={() => setActiveView('overview')}
            className={`min-h-9 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${focusRing} ${
              activeView === 'overview'
                ? isDark
                  ? 'bg-slate-950 text-white shadow-2xs'
                  : 'bg-white text-slate-900 shadow-2xs'
                : isDark
                ? 'text-slate-300 hover:text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Genel Bakış
          </button>
          <button
            type="button"
            aria-pressed={activeView === 'profile'}
            onClick={() => setActiveView('profile')}
            className={`min-h-9 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${focusRing} ${
              activeView === 'profile'
                ? isDark
                  ? 'bg-slate-950 text-white shadow-2xs'
                  : 'bg-white text-slate-900 shadow-2xs'
                : isDark
                ? 'text-slate-300 hover:text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Firma Profili & Ayarları</span>
            {missingProfileFields.length > 0 && (
              <span className={`text-[11px] font-mono tabular-nums font-bold ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>
                ({missingProfileFields.length})
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ========================================================
          VIEW 1: GENEL BAKIŞ (EXECUTIVE COMPANY DASHBOARD)
         ======================================================== */}
      {activeView === 'overview' && (
        <div className="space-y-6">
          {/* 2. ANA İŞLEM ALANI: HIZLI İŞLEMLER & AKTİF PROJEYE DEVAM ET */}
          <section
            aria-label="Ana İşlemler"
            className={`${surfaceCard} border rounded-xl p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-5`}
          >
            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onNavigateToNewWorkOrder && (
                <button
                  type="button"
                  onClick={onNavigateToNewWorkOrder}
                  className={`inline-flex items-center gap-2 min-h-10 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${focusRing}`}
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Yeni Proje Oluştur</span>
                </button>
              )}
              {onNavigateToArchive && (
                <button
                  type="button"
                  onClick={onNavigateToArchive}
                  className={`min-h-10 rounded-lg border px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${secondaryBtn} ${focusRing}`}
                >
                  Proje Arşivi
                </button>
              )}
            </div>

            {/* Active Workspace Project Resume Strip (does not overwrite active params) */}
            {params && results && (
              <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 xl:pl-5 xl:border-l flex-1 min-w-0 ${borderHairline}`}>
                <div className="min-w-0">
                  <div className={`flex items-center flex-wrap gap-2 text-xs ${textMuted}`}>
                    <span className={`font-medium ${textSecondary}`}>Çalışma Masasında Açık</span>
                    <span aria-hidden="true">·</span>
                    <span>{getProjectModelLabel(params.projectModel)}</span>
                    {activeEvaluation && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-mono tabular-nums font-semibold ${
                            activeEvaluation.isOfferReady
                              ? isDark ? 'text-emerald-400' : 'text-emerald-700'
                              : isDark ? 'text-amber-400' : 'text-amber-700'
                          }`}
                        >
                          %{activeEvaluation.requiredPercent} tamamlandı
                        </span>
                      </>
                    )}
                  </div>
                  <p className={`text-sm font-semibold truncate mt-0.5 ${textPrimary}`}>
                    {params.projectName || params.projectAddress || 'Adsız Çalışma Taslağı'}
                  </p>
                  <div className={`flex items-center flex-wrap gap-x-2 text-xs font-mono tabular-nums mt-0.5 ${textMuted}`}>
                    <span>{results.totalArea ? `${Math.round(results.totalArea).toLocaleString('tr-TR')} m²` : '0 m²'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{results.flatCount || 0} bölüm</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-medium ${textSecondary}`}>{formatCompactCurrency(results.grandTotal)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {onContinueActiveProject && (
                    <button
                      type="button"
                      onClick={() => onContinueActiveProject('kurulum')}
                      className={`inline-flex items-center gap-1.5 min-h-9 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${focusRing} ${
                        isDark
                          ? 'text-indigo-300 bg-indigo-950/60 hover:bg-indigo-900/60 border-indigo-800'
                          : 'text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border-indigo-200'
                      }`}
                    >
                      <span>Aktif Projeye Devam Et</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* 1. ÜST BÖLÜM: GERÇEK ŞİRKET KPI ŞERİDİ (historyList) */}
          <section aria-label="Şirket Genel Özeti" className="space-y-3">
            <div className={`grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 border rounded-xl divide-y md:divide-y-0 md:divide-x overflow-hidden ${surfaceCard} ${divideHairline}`}>
              <div className="p-4 flex flex-col justify-between gap-1">
                <span className={`text-xs font-medium ${textMuted}`}>Toplam Proje</span>
                <span className={`text-2xl font-bold font-mono tabular-nums ${textPrimary}`}>
                  {companyMetrics.totalProjects}
                </span>
                <span className={`text-xs font-mono tabular-nums ${textMuted}`}>
                  {companyMetrics.totalPortfolioArea > 0
                    ? `${Math.round(companyMetrics.totalPortfolioArea).toLocaleString('tr-TR')} m² aktif portföy`
                    : 'Kayıtlı proje yok'}
                </span>
              </div>

              <div className="p-4 flex flex-col justify-between gap-1">
                <span className={`text-xs font-medium ${textMuted}`}>Aktif Şantiye</span>
                <span className={`text-2xl font-bold font-mono tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                  {companyMetrics.activeAndAccepted}
                </span>
                <span className={`text-xs ${textMuted}`}>
                  {activeSitesBreakdown}
                </span>
              </div>

              <div className="p-4 flex flex-col justify-between gap-1">
                <span className={`text-xs font-medium ${textMuted}`}>Sunulan Teklif</span>
                <span className={`text-2xl font-bold font-mono tabular-nums ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>
                  {companyMetrics.presentedCount}
                </span>
                <span className={`text-xs ${textMuted}`}>Müşteri dönüşü bekleyen</span>
              </div>

              <div className="p-4 flex flex-col justify-between gap-1">
                <span className={`text-xs font-medium ${textMuted}`}>Taslak / Hazırlanan</span>
                <span className={`text-2xl font-bold font-mono tabular-nums ${textPrimary}`}>
                  {companyMetrics.draftCount}
                </span>
                <span className={`text-xs ${textMuted}`}>Fizibilite ve teklif aşaması</span>
              </div>

              <div className="p-4 flex flex-col justify-between gap-1 col-span-2 md:col-span-1">
                <span className={`text-xs font-medium ${textMuted}`}>Aktif Portföy Hacmi</span>
                <span className={`text-xl font-bold font-mono tabular-nums truncate ${textPrimary}`}>
                  {formatCompactCurrency(companyMetrics.activePortfolioBudget)}
                </span>
                <span className={`text-xs ${textMuted}`}>
                  {companyMetrics.archivedCount > 0
                    ? `${companyMetrics.archivedCount} arşiv/red hariç`
                    : 'Kayıtlı projeler toplamı'}
                </span>
              </div>
            </div>

            {/* Kompakt Canlı Piyasa Referans Şeridi */}
            <LiveMarketPricesBar theme={normalizedTheme} />
          </section>

          {/* 3 & 4. ANA YÖNETİM ALANI: SOL (PROJE YÖNETİMİ) + SAĞ (İŞ TAKİBİ) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* SOL 8 KOLON: PROJE YÖNETİMİ (SON VE DEVAM EDEN PROJELER) */}
            <section
              aria-label="Proje Yönetimi"
              className={`xl:col-span-8 border rounded-xl overflow-hidden ${surfaceCard}`}
            >
              {/* Header + Search + Sort */}
              <div className={`p-4 sm:p-5 border-b space-y-3.5 ${borderHairline}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className={`text-base font-bold ${textPrimary}`}>
                      Son ve Devam Eden Projeler
                    </h2>
                    <p className={`text-xs mt-0.5 ${textMuted}`}>
                      Kayıtlı projelerinizi durumuna göre filtreleyin, doğrudan çalışma masası, teklif veya şantiye ekranına geçin.
                    </p>
                  </div>

                  {onNavigateToArchive && safeHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={onNavigateToArchive}
                      className={`min-h-9 px-2 text-xs font-semibold inline-flex items-center gap-1 rounded-md whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer ${focusRing} ${
                        isDark ? 'text-indigo-400 hover:text-indigo-300' : 'text-indigo-600 hover:text-indigo-700'
                      }`}
                    >
                      <span className="tabular-nums">Tüm Arşiv ({safeHistory.length})</span>
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Search + Sort Row */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      aria-label="Proje adı, adres veya yapım türü ara"
                      placeholder="Proje adı, adres veya yapım türü ara..."
                      className={`w-full min-h-9 pl-9 pr-8 py-2 text-xs sm:text-sm border rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 ${inputSurface}`}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        aria-label="Aramayı temizle"
                        onClick={() => setSearchQuery('')}
                        className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded cursor-pointer ${textMuted} hover:text-slate-700 ${focusRing}`}
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block" aria-hidden="true" />
                    <select
                      aria-label="Projeleri sırala"
                      value={sortKey}
                      onChange={(e) => setSortKey(e.target.value as ProjectSortKey)}
                      className={`min-h-9 px-3 py-2 text-xs font-medium border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer ${
                        isDark ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-700'
                      }`}
                    >
                      <option value="newest">En Yeni Güncelleme</option>
                      <option value="budget">En Yüksek Bütçe</option>
                      <option value="area">En Büyük İnşaat Alanı</option>
                      <option value="name">Proje Adı (A-Z)</option>
                    </select>
                  </div>
                </div>

                {/* Segmented Status Filter Bar */}
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5" role="group" aria-label="Proje durumu filtresi">
                  {filterButtons.map((btn) => {
                    const isActive = statusFilter === btn.id;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => {
                          setStatusFilter(btn.id);
                          setShowAllProjects(false);
                        }}
                        className={`min-h-9 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${focusRing} ${
                          isActive
                            ? isDark
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-900 text-white'
                            : isDark
                            ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        {btn.label}{' '}
                        <span
                          className={`font-mono tabular-nums ml-1 ${
                            isActive ? 'text-slate-200' : 'text-slate-400'
                          }`}
                        >
                          {btn.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Project Data Table / Empty States */}
              {safeHistory.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className={`text-sm font-semibold ${textPrimary}`}>
                      Henüz kayıtlı proje bulunmuyor
                    </p>
                    <p className={`text-xs max-w-md mx-auto ${textMuted}`}>
                      Yeni bir proje oluşturup kaydettiğinizde projeleriniz burada durumlarına göre listelenir.
                    </p>
                  </div>
                  {onNavigateToNewWorkOrder && (
                    <button
                      type="button"
                      onClick={onNavigateToNewWorkOrder}
                      className={`inline-flex items-center gap-1.5 min-h-9 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer ${focusRing}`}
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>İlk Projeyi Oluştur</span>
                    </button>
                  )}
                </div>
              ) : filteredProjects.length === 0 ? (
                <div className="p-10 text-center space-y-2.5">
                  <p className={`text-sm font-semibold ${textPrimary}`}>
                    Arama ve filtre kriterlerine uyan proje bulunamadı
                  </p>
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
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className={`border-b text-[11px] font-semibold ${borderHairline} ${
                          isDark ? 'bg-slate-800/60 text-slate-400' : 'bg-slate-50/70 text-slate-500'
                        }`}>
                          <th className="py-2.5 px-4">Proje / Adres</th>
                          <th className="py-2.5 px-3 whitespace-nowrap">Durum</th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">Alan · Bölüm</th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">Proje Bedeli</th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap hidden sm:table-cell">Güncelleme</th>
                          <th className="py-2.5 px-4 text-right whitespace-nowrap">İşlemler</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y text-xs ${divideHairline}`}>
                        {visibleProjects.map((proj, idx) => {
                          const status = resolveProjectStatus(proj);
                          const statusBucket = getProjectStatusBucket(status);
                          const statusMeta = getProjectStatusMeta(status, isDark);
                          const isCurrentActive =
                            Boolean(params?.projectAddress) &&
                            params?.projectAddress === proj.projectAddress;
                          const displayName =
                            proj.params?.projectName?.trim() ||
                            proj.projectAddress ||
                            'İsimsiz Proje';
                          const flatCount = getProjectFlatCount(proj);
                          const area = proj.results?.totalArea || 0;

                          return (
                            <tr
                              key={`${proj.projectAddress}-${proj.savedAt || idx}`}
                              className={`transition-colors ${
                                isCurrentActive
                                  ? isDark
                                    ? 'bg-indigo-950/40 hover:bg-indigo-950/60'
                                    : 'bg-indigo-50/40 hover:bg-indigo-50/70'
                                  : isDark
                                  ? 'hover:bg-slate-800/50'
                                  : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className="py-3 px-4 max-w-[260px]">
                                <button
                                  type="button"
                                  onClick={() => onSelectProject?.(proj, 'kurulum')}
                                  className={`text-left group block w-full rounded cursor-pointer ${focusRing}`}
                                >
                                  <div className={`font-semibold transition-colors truncate ${
                                    isDark ? 'text-slate-100 group-hover:text-indigo-400' : 'text-slate-900 group-hover:text-indigo-600'
                                  }`}>
                                    {displayName}
                                  </div>
                                  <div className={`text-[11px] truncate mt-0.5 ${textMuted}`}>
                                    <span>{proj.projectAddress || 'Adres girilmedi'}</span>
                                    <span aria-hidden="true"> · </span>
                                    <span>{getProjectModelLabel(proj.params?.projectModel)}</span>
                                    {isCurrentActive && (
                                      <>
                                        <span aria-hidden="true"> · </span>
                                        <span className={`font-semibold ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`}>Açık</span>
                                      </>
                                    )}
                                  </div>
                                </button>
                              </td>

                              <td className="py-3 px-3 whitespace-nowrap">
                                <span className={`text-xs ${statusMeta.textClass}`}>
                                  {statusMeta.label}
                                </span>
                              </td>

                              <td className={`py-3 px-3 text-right whitespace-nowrap font-mono tabular-nums ${textSecondary}`}>
                                <span>{area > 0 ? `${Math.round(area).toLocaleString('tr-TR')} m²` : '—'}</span>
                                <span className="text-slate-400"> · </span>
                                <span>{flatCount} blm</span>
                              </td>

                              <td className={`py-3 px-3 text-right whitespace-nowrap font-mono tabular-nums font-semibold ${textPrimary}`}>
                                {proj.results?.grandTotal
                                  ? formatCompactCurrency(proj.results.grandTotal)
                                  : '—'}
                              </td>

                              <td className={`py-3 px-3 text-right whitespace-nowrap font-mono tabular-nums hidden sm:table-cell ${textMuted}`}>
                                {formatProjectDate(proj.updatedAt || proj.savedAt)}
                              </td>

                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onSelectProject?.(proj, 'kurulum')}
                                    className={`min-h-9 px-3 py-1.5 text-xs font-semibold border rounded-md transition-colors cursor-pointer ${focusRing} ${
                                      isDark
                                        ? 'text-slate-200 hover:text-indigo-300 bg-slate-800 hover:bg-slate-700 border-slate-700'
                                        : 'text-slate-700 hover:text-indigo-700 bg-white hover:bg-indigo-50 border-slate-200 hover:border-indigo-200'
                                    }`}
                                  >
                                    Aç
                                  </button>

                                  {statusBucket === 'active_site' && (
                                    <button
                                      type="button"
                                      onClick={() => onSelectProject?.(proj, 'surec')}
                                      className={`min-h-9 px-3 py-1.5 text-xs font-semibold border rounded-md transition-colors cursor-pointer ${focusRing} ${
                                        isDark
                                          ? 'text-emerald-300 bg-emerald-950/60 hover:bg-emerald-900/60 border-emerald-800'
                                          : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                                      }`}
                                    >
                                      Şantiye
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {filteredProjects.length > 8 && (
                    <div className={`px-4 py-3 border-t flex items-center justify-between text-xs ${borderHairline} ${
                      isDark ? 'bg-slate-800/40' : 'bg-slate-50/50'
                    }`}>
                      <span className={`font-mono tabular-nums ${textMuted}`}>
                        {visibleProjects.length} / {filteredProjects.length} proje gösteriliyor
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAllProjects((prev) => !prev)}
                        className={`min-h-9 px-2 font-semibold rounded-md cursor-pointer ${focusRing} ${
                          isDark ? 'text-indigo-400 hover:text-indigo-300' : 'text-indigo-600 hover:text-indigo-700'
                        }`}
                      >
                        {showAllProjects ? 'Daha Az Göster' : `Tümünü Göster (${filteredProjects.length})`}
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>

            {/* SAĞ 4 KOLON: İŞ TAKİBİ (GERÇEK ÖNCELİKLER VE UYARILAR) */}
            <aside aria-label="İş Takibi ve Öncelikler" className="xl:col-span-4 space-y-4">
              {/* 4A. Aktif Proje Kritik Kontrolleri */}
              <div className={`${surfaceCard} border rounded-xl p-4 sm:p-5 space-y-3`}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className={`text-sm font-bold ${textPrimary}`}>Aktif Proje Kontrolleri</h2>
                  {activeEvaluation && (
                    <span className={`text-xs font-mono tabular-nums ${textMuted}`}>
                      {activeEvaluation.requiredCompleted}/{activeEvaluation.requiredTotal} zorunlu
                    </span>
                  )}
                </div>

                {activeEvaluation ? (
                  activeCriticalIssues.length > 0 ? (
                    <div className={`divide-y ${divideHairline}`}>
                      {activeCriticalIssues.slice(0, 4).map((issue) => {
                        const target = mapIssueToTarget(issue);
                        return (
                          <button
                            key={issue.id}
                            type="button"
                            onClick={() => onContinueActiveProject?.(target.tab, target.setupStep, target.focusFieldId)}
                            className={`w-full py-2.5 first:pt-1 last:pb-0 flex items-start justify-between gap-2.5 text-left group rounded cursor-pointer ${focusRing}`}
                          >
                            <div className="flex items-start gap-2 min-w-0">
                              <AlertCircle className={`w-4 h-4 shrink-0 mt-0.5 ${isDark ? 'text-rose-400' : 'text-rose-600'}`} aria-hidden="true" />
                              <div className="min-w-0">
                                <p className={`text-xs font-medium transition-colors leading-snug ${
                                  isDark ? 'text-slate-200 group-hover:text-indigo-400' : 'text-slate-800 group-hover:text-indigo-600'
                                }`}>
                                  {issue.message}
                                </p>
                                <span className={`text-[11px] ${textMuted}`}>{issue.stageLabel}</span>
                              </div>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-500 shrink-0 mt-0.5" aria-hidden="true" />
                          </button>
                        );
                      })}
                      {activeWarningIssues.length > 0 && (
                        <p className={`pt-2.5 text-[11px] flex items-center gap-1.5 ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Ayrıca {activeWarningIssues.length} teknik kontrol uyarısı var.</span>
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className={`flex items-start gap-2 text-xs ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          Aktif projede kritik eksik yok; teklif ve sözleşme çıktısı hazırlanabilir.
                        </span>
                      </div>
                      {activeWarningIssues.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const firstTarget = mapIssueToTarget(activeWarningIssues[0]);
                            onContinueActiveProject?.(firstTarget.tab, firstTarget.setupStep, firstTarget.focusFieldId);
                          }}
                          className={`w-full min-h-9 text-left text-xs flex items-center justify-between gap-2 pt-2 border-t rounded cursor-pointer ${borderHairline} ${focusRing} ${
                            isDark ? 'text-amber-400 hover:text-amber-300' : 'text-amber-700 hover:text-amber-800'
                          }`}
                        >
                          <span className="truncate">{activeWarningIssues[0].message}</span>
                          <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )
                ) : (
                  <p className={`text-xs ${textMuted}`}>
                    Aktif proje verisi yüklendiğinde eksik ve kritik kontroller burada listelenir.
                  </p>
                )}
              </div>

              {/* 4B. Takip / Onay Bekleyen Teklifler */}
              <div className={`${surfaceCard} border rounded-xl p-4 sm:p-5 space-y-3`}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className={`text-sm font-bold ${textPrimary}`}>Bekleyen Teklifler</h2>
                  <span className={`text-xs font-mono tabular-nums ${textMuted}`}>
                    {companyMetrics.presentedCount + companyMetrics.draftCount} proje
                  </span>
                </div>

                {pendingProposalProjects.length > 0 ? (
                  <div className={`divide-y ${divideHairline}`}>
                    {pendingProposalProjects.map((proj, idx) => {
                      const status = resolveProjectStatus(proj);
                      const statusMeta = getProjectStatusMeta(status, isDark);
                      return (
                        <button
                          key={`pending-${proj.projectAddress}-${idx}`}
                          type="button"
                          onClick={() => onSelectProject?.(proj, 'teklif')}
                          className={`w-full py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-3 text-left group rounded cursor-pointer ${focusRing}`}
                        >
                          <div className="min-w-0">
                            <p className={`text-xs font-semibold transition-colors truncate ${
                              isDark ? 'text-slate-200 group-hover:text-indigo-400' : 'text-slate-800 group-hover:text-indigo-600'
                            }`}>
                              {proj.params?.projectName || proj.projectAddress || 'İsimsiz Proje'}
                            </p>
                            <div className={`flex items-center gap-1.5 text-[11px] mt-0.5 ${textMuted}`}>
                              <span className={statusMeta.textClass}>{statusMeta.label}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {formatCompactCurrency(proj.results?.grandTotal || 0)}
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-500 shrink-0" aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className={`text-xs ${textMuted}`}>
                    Onay veya teklif hazırlığı bekleyen kayıtlı proje bulunmuyor.
                  </p>
                )}
              </div>

              {/* 4C. Kurumsal Profil Eksikliği (Yalnızca gerçekten eksik varsa gösterilir) */}
              {missingProfileFields.length > 0 && (
                <div className={`${surfaceCard} border rounded-xl p-4 sm:p-5 space-y-2.5`}>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className={`text-sm font-bold ${textPrimary}`}>Kurumsal Çıktı Hazırlığı</h2>
                    <span className={`text-xs font-mono tabular-nums font-semibold ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>
                      {missingProfileFields.length} eksik
                    </span>
                  </div>
                  <p className={`text-xs leading-relaxed ${textSecondary}`}>
                    Teklif ve sözleşme PDF çıktılarında görünmesi için şu bilgiler eksik:{' '}
                    <span className={`font-medium ${textPrimary}`}>
                      {missingProfileFields.join(', ')}
                    </span>
                    .
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveView('profile')}
                    className={`inline-flex items-center gap-1.5 min-h-9 text-xs font-semibold rounded-md cursor-pointer ${focusRing} ${
                      isDark ? 'text-indigo-400 hover:text-indigo-300' : 'text-indigo-600 hover:text-indigo-700'
                    }`}
                  >
                    <span>Firma Profilini Tamamla</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </aside>
          </div>

          {/* 5. ALT BÖLÜM: ARŞİV VE GEÇMİŞ İŞLEMLER */}
          <footer className={`pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${borderHairline}`}>
            <div className={`flex items-center flex-wrap gap-x-3 gap-y-1 ${textMuted}`}>
              <span className={`font-medium ${textSecondary}`}>Arşiv ve Portföy</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {companyMetrics.totalProjects} kayıtlı proje
              </span>
              {companyMetrics.archivedCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {companyMetrics.archivedCount} arşivlenmiş
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center flex-wrap gap-2">
              {onNavigateToArchive && (
                <button
                  type="button"
                  onClick={onNavigateToArchive}
                  className={`inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 text-xs font-semibold border rounded-lg transition-colors cursor-pointer ${secondaryBtn} ${focusRing}`}
                >
                  <Archive className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>Proje Arşivi & Yedekleme</span>
                </button>
              )}
              {onNavigateToPortfolio && (
                <button
                  type="button"
                  onClick={onNavigateToPortfolio}
                  className={`inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 text-xs font-semibold border rounded-lg transition-colors cursor-pointer ${secondaryBtn} ${focusRing}`}
                >
                  <HardHat className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>Referans Tamamlanan Projeler</span>
                </button>
              )}
            </div>
          </footer>
        </div>
      )}

      {/* ========================================================
          VIEW 2: FİRMA PROFİLİ & AYARLARI (MEVCUT TÜM ÖZELLİKLER KORUNUR)
         ======================================================== */}
      {activeView === 'profile' && (
      <div className="space-y-6">
      {/* HEADER & ACTIONS */}
      <div className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b ${borderHairline}`}>
        <div className="flex items-center gap-3">
          <div className={`p-3 border rounded-xl ${
            isDark ? 'bg-indigo-950/60 border-indigo-800 text-indigo-400' : 'bg-indigo-50 border-indigo-100 text-indigo-600'
          }`}>
            <Building className="w-7 h-7" aria-hidden="true" />
          </div>
          <div>
            <h2 className={`text-xl font-black tracking-tight ${textPrimary}`}>Firma & Yetkili Profili</h2>
            <p className={`text-xs ${textMuted}`}>
              Yazdırma, resmî teklif, sözleşme ve keşif raporlarında yer alacak kurumsal kimlik ve imza yetkilileri.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          <button
            type="button"
            onClick={handleExportJson}
            title="Yedekle / JSON İndir"
            className={`min-h-9 flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border rounded-lg transition cursor-pointer ${secondaryBtn} ${focusRing}`}
          >
            <Download className="w-4 h-4" aria-hidden="true" /> JSON İndir
          </button>
          <button
            type="button"
            onClick={() => jsonImportRef.current?.click()}
            title="Geri Yükle / JSON Yükle"
            className={`min-h-9 flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border rounded-lg transition cursor-pointer ${secondaryBtn} ${focusRing}`}
          >
            <UploadCloud className="w-4 h-4" aria-hidden="true" /> İçe Aktar
          </button>
          <input
            type="file"
            ref={jsonImportRef}
            onChange={handleImportJson}
            accept=".json"
            className="hidden"
          />
          <button
            type="button"
            onClick={() => setConfirmAction({ type: 'reset' })}
            title="Varsayılanlara Sıfırla"
            className={`min-h-9 flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border rounded-lg transition cursor-pointer ${focusRing} ${
              isDark
                ? 'text-rose-300 bg-rose-950/50 border-rose-800 hover:bg-rose-900/50'
                : 'text-rose-700 bg-rose-50 border-rose-200 hover:bg-rose-100'
            }`}
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" /> Sıfırla
          </button>
          <button
            type="button"
            onClick={handleSave}
            className={`min-h-9 flex items-center gap-2 px-5 py-2 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition cursor-pointer ${focusRing}`}
          >
            <Save className="w-4 h-4" aria-hidden="true" /> Kaydet
          </button>
        </div>
      </div>

      {profileFeedback && (
        <div
          role={profileFeedback.type === 'error' ? 'alert' : 'status'}
          className={`p-4 border rounded-xl flex items-center justify-between gap-3 text-sm font-medium ${
            profileFeedback.type === 'error'
              ? isDark
                ? 'bg-rose-950/50 border-rose-800 text-rose-200'
                : 'bg-rose-50 border-rose-200 text-rose-800'
              : isDark
              ? 'bg-emerald-950/50 border-emerald-800 text-emerald-200'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {profileFeedback.type === 'error' ? (
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            )}
            <span>{profileFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setProfileFeedback(null)}
            className={`min-h-8 px-2 text-xs font-semibold rounded cursor-pointer ${focusRing}`}
          >
            Kapat
          </button>
        </div>
      )}

      {validationError && (
        <div role="alert" className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 text-rose-800 text-sm font-medium">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{validationError}</span>
        </div>
      )}

      {(cloudSyncWarning || mediaWarning) && (
        <div role="status" className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start justify-between gap-3 text-amber-900 text-sm font-medium">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{mediaWarning || cloudSyncWarning}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setMediaWarning(null);
              clearCloudSyncWarning();
            }}
            className={`min-h-8 px-2 text-xs font-bold text-amber-700 hover:text-amber-900 shrink-0 rounded cursor-pointer ${focusRing}`}
          >
            Kapat
          </button>
        </div>
      )}

      {saveSuccess && (
        <div role="status" className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 text-emerald-800 text-sm font-medium">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>Firma ve yetkili bilgileri başarıyla kaydedildi. Tüm teklif, rapor ve sözleşmeler otomatik güncellendi.</span>
        </div>
      )}

      {/* ========================================================
          MULTI-COMPANY PROFILE SWITCHING & REGISTRATION DECK
         ======================================================== */}
      <div className={`${surfaceCard} border rounded-2xl p-6 shadow-xs space-y-4`}>
        <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b ${borderHairline}`}>
          <div>
            <h3 className={`text-sm font-extrabold flex items-center gap-2 ${textPrimary}`}>
              <Users className="w-4 h-4 text-indigo-600" aria-hidden="true" />
              <span>Firma Kayıt ve Geçiş Havuzu</span>
            </h3>
            <p className={`text-xs mt-1 ${textMuted}`}>
              Farklı ticari unvanlar veya konsorsiyum ortaklıkları tanımlayıp aralarında anında geçiş yapabilirsiniz. Aktif seçilen firma tüm teklif, sözleşme ve raporlara otomatik yansır.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreateModalError(null);
              setShowCreateModal(true);
            }}
            className={`shrink-0 min-h-9 flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg shadow-sm transition cursor-pointer ${focusRing}`}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Yeni Firma Kaydet
          </button>
        </div>

        {/* Profiles Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {profiles.map((p) => {
            const isActive = p.companyName === profile.companyName;
            return (
              <div
                key={p.companyName}
                className={`relative border rounded-xl p-4 transition-all flex flex-col justify-between gap-3 ${
                  isActive
                    ? isDark
                      ? 'border-indigo-500 bg-indigo-950/30 ring-1 ring-indigo-500/40'
                      : 'border-indigo-600 bg-indigo-50/30 ring-1 ring-indigo-600/20'
                    : isDark
                    ? 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                    : 'border-slate-200 bg-white hover:border-indigo-300'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => !isActive && switchProfile(p.companyName)}
                  className={`text-left w-full space-y-2 rounded-lg cursor-pointer ${focusRing}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {p.logoBase64 ? (
                        <img src={p.logoBase64} alt={p.companyName} className="h-6 max-w-[60px] object-contain rounded shrink-0" />
                      ) : (
                        <div className={`p-1.5 rounded shrink-0 ${isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-500'}`}>
                          <Building className="w-4 h-4" aria-hidden="true" />
                        </div>
                      )}
                      <span className={`font-bold text-xs truncate ${textPrimary}`}>{p.companyName}</span>
                    </div>
                    {isActive && (
                      <span className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                        isDark ? 'text-indigo-400' : 'text-indigo-700'
                      }`}>
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Aktif
                      </span>
                    )}
                  </div>
                  <p className={`text-[11px] line-clamp-2 min-h-[32px] leading-relaxed ${textMuted}`}>{p.legalName}</p>
                </button>

                <div className={`flex items-center justify-between pt-2.5 border-t ${borderHairline}`}>
                  <span className={`text-[11px] font-mono truncate ${textMuted}`}>
                    Temsilci: {p.authorizedPerson || 'Belirtilmedi'}
                  </span>
                  {profiles.length > 1 && (
                    <button
                      type="button"
                      aria-label={`${p.companyName} firmasını sil`}
                      onClick={() => setConfirmAction({ type: 'delete_profile', companyName: p.companyName })}
                      className={`min-h-8 min-w-8 inline-flex items-center justify-center rounded-lg transition cursor-pointer shrink-0 ${focusRing} ${
                        isDark
                          ? 'text-slate-400 hover:text-rose-400 hover:bg-rose-950/60'
                          : 'text-slate-500 hover:text-rose-600 hover:bg-rose-50'
                      }`}
                      title="Firmayı Sil"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* NEW COMPANY REGISTRATION MODAL/OVERLAY */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-company-modal-title"
          onClick={() => {
            setShowCreateModal(false);
            setCreateModalError(null);
          }}
        >
          <div
            className={`${surfaceCard} border rounded-2xl p-6 shadow-xl w-full max-w-md space-y-4`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`flex items-center justify-between pb-3 border-b ${borderHairline}`}>
              <div className="flex items-center gap-2">
                <Building className="w-5 h-5 text-indigo-600" aria-hidden="true" />
                <h3 id="create-company-modal-title" className={`text-sm font-extrabold ${textPrimary}`}>
                  Yeni Firma Profil Kaydı
                </h3>
              </div>
              <button
                type="button"
                aria-label="Kapat"
                onClick={() => {
                  setShowCreateModal(false);
                  setCreateModalError(null);
                }}
                className={`min-h-8 min-w-8 inline-flex items-center justify-center rounded-lg text-sm font-semibold cursor-pointer ${textMuted} hover:text-slate-700 ${focusRing}`}
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {createModalError && (
              <div role="alert" className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs font-medium text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{createModalError}</span>
              </div>
            )}

            <form onSubmit={handleCreateNewProfileSubmit} className="space-y-4">
              <div className="space-y-1">
                <label htmlFor="new-company-name" className={`block text-[11px] font-bold uppercase tracking-wider ${textSecondary}`}>
                  Kısa Firma Adı / Marka *
                </label>
                <input
                  id="new-company-name"
                  type="text"
                  required
                  placeholder="Örn: AB GÜVEN YAPI"
                  value={newCompanyName}
                  onChange={(e) => {
                    setNewCompanyName(e.target.value);
                    setCreateModalError(null);
                  }}
                  className={`w-full min-h-10 text-xs font-semibold px-3 py-2 border rounded-xl focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition ${inputSurface}`}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="new-company-legal-name" className={`block text-[11px] font-bold uppercase tracking-wider ${textSecondary}`}>
                  Tam Resmî Şirket Ünvanı *
                </label>
                <input
                  id="new-company-legal-name"
                  type="text"
                  required
                  placeholder="Örn: AB GÜVEN YAPI TAAHHÜT MÜHENDİSLİK A.Ş."
                  value={newCompanyLegalName}
                  onChange={(e) => setNewCompanyLegalName(e.target.value)}
                  className={`w-full min-h-10 text-xs font-semibold px-3 py-2 border rounded-xl focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition ${inputSurface}`}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="new-authorized-person" className={`block text-[11px] font-bold uppercase tracking-wider ${textSecondary}`}>
                  İmza Yetkilisi / Temsilci Personel *
                </label>
                <input
                  id="new-authorized-person"
                  type="text"
                  required
                  placeholder="Örn: İnş. Müh. Alpaslan Beyoğlu"
                  value={newAuthorizedPerson}
                  onChange={(e) => setNewAuthorizedPerson(e.target.value)}
                  className={`w-full min-h-10 text-xs font-semibold px-3 py-2 border rounded-xl focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition ${inputSurface}`}
                />
              </div>

              <div className={`p-3 rounded-xl flex items-start gap-2.5 border ${
                isDark ? 'bg-indigo-950/40 border-indigo-900' : 'bg-indigo-50/50 border-indigo-100'
              }`}>
                <AlertCircle className={`w-4 h-4 shrink-0 mt-0.5 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} aria-hidden="true" />
                <p className={`text-[11px] leading-relaxed font-medium ${isDark ? 'text-indigo-200' : 'text-indigo-900'}`}>
                  Yeni firma profili kaydedildiğinde mevcut adres, iletişim, banka ve vergi dairesi şablon bilgileri otomatik olarak kopyalanacaktır. Kayıt işleminden sonra bu alanları dilediğiniz gibi güncelleyebilirsiniz.
                </p>
              </div>

              <div className={`flex items-center justify-end gap-2.5 pt-2 border-t ${borderHairline}`}>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setCreateModalError(null);
                  }}
                  className={`min-h-10 px-4 py-2 text-xs font-bold border rounded-lg transition cursor-pointer ${secondaryBtn} ${focusRing}`}
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className={`min-h-10 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition cursor-pointer ${focusRing}`}
                >
                  Firma Kaydet ve Aktif Et
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2-COLUMN GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* LEFT 2 COLS: FORMS */}
        <div className="lg:col-span-2 space-y-8">
          {/* 1. SECTION: RESMİ FİRMA BİLGİLERİ */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
              <div className="flex items-center gap-2.5">
                <Building className="w-5 h-5 text-indigo-600" />
                <h2 className="text-base font-bold text-slate-900">1. Resmî Ticari & Kurumsal Bilgiler</h2>
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 cursor-pointer bg-slate-100 px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={formData.printOptions?.showLegalName !== false}
                    onChange={() => handlePrintOptionToggle('showLegalName')}
                    className="w-3.5 h-3.5 text-indigo-600 rounded border-slate-300"
                  />
                  Unvan Göster
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer bg-slate-100 px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={formData.printOptions?.showTaxInfo !== false}
                    onChange={() => handlePrintOptionToggle('showTaxInfo')}
                    className="w-3.5 h-3.5 text-indigo-600 rounded border-slate-300"
                  />
                  Vergi Bilgisi
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Tam Ticari Ünvan (Resmî Şirket Adı) *
                </label>
                <input
                  type="text"
                  name="legalName"
                  required
                  value={formData.legalName || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: AB YAPI MÜTEAHHİTLİK VE MÜHENDİSLİK TİC. LTD. ŞTİ."
                  className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-lg text-sm text-slate-900 font-medium focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition ${
                    validationError && !(formData.legalName || '').trim() ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Kısa Firma Adı (Marka) *
                </label>
                <input
                  type="text"
                  name="companyName"
                  required
                  value={formData.companyName || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: AB YAPI"
                  className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-lg text-sm text-slate-900 font-semibold focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition ${
                    validationError && !(formData.companyName || '').trim() ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Slogan / Motto
                </label>
                <input
                  type="text"
                  name="slogan"
                  value={formData.slogan || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: Depreme Dayanıklı, Güvenli ve Modern Yaşam Alanları"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Faaliyet Tanımı / Alt Başlık
                </label>
                <input
                  type="text"
                  name="tagline"
                  value={formData.tagline || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: Kentsel Dönüşüm, Statik Projelendirme ve Kat Karşılığı İnşaat Taahhüt"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Vergi Dairesi
                </label>
                <input
                  type="text"
                  name="taxOffice"
                  value={formData.taxOffice || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: Fatih Vergi Dairesi"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Vergi Numarası
                </label>
                <input
                  type="text"
                  name="taxNumber"
                  value={formData.taxNumber || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: 0010523491"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm font-mono text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Ticaret Sicil No
                </label>
                <input
                  type="text"
                  name="tradeRegistryNo"
                  value={formData.tradeRegistryNo || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: İTO-412580"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm font-mono text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  MERSİS Numarası
                </label>
                <input
                  type="text"
                  name="mersisNo"
                  value={formData.mersisNo || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: 0001052349100012"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm font-mono text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Müteahhitlik Yetki Belge No (YAMBİS)
                </label>
                <input
                  type="text"
                  name="contractorLicenceNo"
                  value={formData.contractorLicenceNo || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: YAMBİS: 0034125890"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Oda Sicil / Kayıt No
                </label>
                <input
                  type="text"
                  name="chamberNo"
                  value={formData.chamberNo || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: İTO Sicil No: 412580"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />
              </div>
            </div>
          </div>

          {/* 2. SECTION: 1. YETKİLİ KİŞİ VE ÜNVANLARI */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
              <div className="flex items-center gap-2.5">
                <UserCheck className="w-5 h-5 text-indigo-600" />
                <h2 className="text-base font-bold text-slate-900">2. Birinci Yetkili & İmza Sahibi (Teklif / Sözleşme)</h2>
              </div>
              <label className="flex items-center gap-2 cursor-pointer bg-indigo-50 px-3 py-1.5 rounded-lg border border-indigo-200 text-indigo-800 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={formData.printOptions?.showFirstAuthorized !== false}
                  onChange={() => handlePrintOptionToggle('showFirstAuthorized')}
                  className="w-4 h-4 text-indigo-600 rounded border-slate-300"
                />
                Çıktılarda Göster
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Yetkili Adı Soyadı *
                </label>
                <input
                  type="text"
                  name="authorizedPerson"
                  value={formData.authorizedPerson || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: Müh. Alpaslan Beyoğlu"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Oda / Meslek Sicil No
                </label>
                <input
                  type="text"
                  name="authorizedChamberNo"
                  value={formData.authorizedChamberNo || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: İMO-74120"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />
              </div>

              <div className="sm:col-span-2 space-y-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Yetkili Ünvanı *
                </label>
                <input
                  type="text"
                  name="authorizedTitle"
                  value={formData.authorizedTitle || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: Genel Müdür / İnşaat Mühendisi"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 font-semibold focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />

                {/* Quick Title Presets */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="text-[11px] text-slate-500 font-medium self-center mr-1">Hızlı Seç:</span>
                  {AUTHORIZED_TITLE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, authorizedTitle: preset }))}
                      className={`text-[11px] px-2.5 py-1 rounded-md border font-medium transition ${
                        formData.authorizedTitle === preset
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 3. SECTION: 2. YETKİLİ / ŞANTİYE ŞEFİ */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
              <div className="flex items-center gap-2.5">
                <Users className="w-5 h-5 text-emerald-600" />
                <h2 className="text-base font-bold text-slate-900">3. İkinci Yetkili / Şantiye Şefi / Teknik Sorumlu (Opsiyonel)</h2>
              </div>
              <label className="flex items-center gap-2 cursor-pointer bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 text-emerald-800 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={formData.printOptions?.showSecondAuthorized !== false}
                  onChange={() => handlePrintOptionToggle('showSecondAuthorized')}
                  className="w-4 h-4 text-emerald-600 rounded border-slate-300"
                />
                Çıktılarda Göster
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  2. Yetkili Adı Soyadı
                </label>
                <input
                  type="text"
                  name="authorizedPerson2"
                  value={formData.authorizedPerson2 || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: Yetkili / Şantiye Sorumlusu (İsteğe Bağlı)"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Oda / Meslek Sicil No
                </label>
                <input
                  type="text"
                  name="authorizedChamberNo2"
                  value={formData.authorizedChamberNo2 || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: MO-55210"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
                />
              </div>

              <div className="sm:col-span-2 space-y-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  2. Yetkili Ünvanı
                </label>
                <input
                  type="text"
                  name="authorizedTitle2"
                  value={formData.authorizedTitle2 || ''}
                  onChange={handleInputChange}
                  placeholder="Örn: Şantiye Sorumlusu / Yetkili"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 font-semibold focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
                />

                {/* Quick Title Presets */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="text-[11px] text-slate-500 font-medium self-center mr-1">Hızlı Seç:</span>
                  {SECOND_TITLE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, authorizedTitle2: preset }))}
                      className={`text-[11px] px-2.5 py-1 rounded-md border font-medium transition ${
                        formData.authorizedTitle2 === preset
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 4. SECTION: İLETİŞİM & BANKA */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <CreditCard className="w-5 h-5 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">4. İletişim, Adres ve Resmî Banka Hesabı</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Telefon Numarası
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    name="phone"
                    value={formData.phone || ''}
                    onChange={handleInputChange}
                    placeholder="+90 (212) 585 10 20"
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Kurumsal E-posta
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="email"
                    name="email"
                    value={formData.email || ''}
                    onChange={handleInputChange}
                    placeholder="info@abyapi.com.tr"
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Web Sitesi
                </label>
                <div className="relative">
                  <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    name="website"
                    value={formData.website || ''}
                    onChange={handleInputChange}
                    placeholder="https://ab-yapi.com.tr/"
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Resmî Tebligat & Ofis Adresi
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <textarea
                    rows={2}
                    name="address"
                    value={formData.address || ''}
                    onChange={handleInputChange}
                    placeholder="Kocamustafapaşa Mah. Orgeneral Abdurrahman Nafiz Gürman Cad. No:42 Fatih / İSTANBUL"
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Banka Adı & Şubesi
                </label>
                <input
                  type="text"
                  name="bankName"
                  value={formData.bankName || ''}
                  onChange={handleInputChange}
                  placeholder="T.C. Ziraat Bankası A.Ş. (Fatih Şubesi)"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  IBAN Numarası
                </label>
                <input
                  type="text"
                  name="iban"
                  value={formData.iban || ''}
                  onChange={handleInputChange}
                  placeholder="TR42 0001 0002 1234 5678 9050 01"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm font-mono text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                />
              </div>
            </div>
          </div>

          {/* 5. SECTION: ÇIKTILARDA GÖRÜNECEK BİLGİ TERCİHLERİ */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <FileText className="w-5 h-5 text-indigo-600" />
                <h2 className="text-base font-bold text-slate-900">5. Çıktılarda Görünecek Bilgi Tercihleri</h2>
              </div>
              <span className="text-xs text-slate-500 font-medium">Teklif ve sözleşme çıktıları için alan seçimi</span>
            </div>

            <p className="text-xs text-slate-600">
              Aşağıdaki anahtarları kullanarak resmî teklif, hakediş raporu ve sözleşme çıktılarında hangi firma bilgilerinin ve yetkililerin yer alacağını özelleştirebilirsiniz.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { key: 'showLogo', label: 'Kurumsal Logo' },
                { key: 'showLegalName', label: 'Resmi Unvan' },
                { key: 'showSlogan', label: 'Firma Sloganı' },
                { key: 'showTagline', label: 'Alt Açıklama (Tagline)' },
                { key: 'showTaxInfo', label: 'Vergi Dairesi ve No' },
                { key: 'showTradeRegistry', label: 'Ticaret Sicil No' },
                { key: 'showMersis', label: 'MERSİS No' },
                { key: 'showContractorLicence', label: 'Müteahhitlik Yetki Belgesi' },
                { key: 'showChamberNo', label: 'Oda Sicil No' },
                { key: 'showFirstAuthorized', label: '1. Yetkili Kişi & Ünvanı' },
                { key: 'showFirstAuthorizedChamber', label: '1. Yetkili Oda Sicil' },
                { key: 'showSecondAuthorized', label: '2. Yetkili Kişi & Ünvanı' },
                { key: 'showSecondAuthorizedChamber', label: '2. Yetkili Oda Sicil' },
                { key: 'showStamp', label: 'Resmî Kaşe & İmza' },
                { key: 'showPhone', label: 'Telefon Numarası' },
                { key: 'showEmail', label: 'E-posta Adresi' },
                { key: 'showWebsite', label: 'Web Sitesi' },
                { key: 'showAddress', label: 'İş Adresi' },
                { key: 'showBankInfo', label: 'Banka & IBAN Bilgileri' },
                { key: 'showFloorAndFacade', label: 'Kat ve Cephe Bilgisi' },
                { key: 'showLandShareAndSerefiye', label: 'Arsa Payı & Şerefiye' },
              ].map((item) => {
                const isChecked = (formData.printOptions?.[item.key as keyof CompanyProfilePrintOptions] !== false);
                return (
                  <label
                    key={item.key}
                    className={`flex items-center justify-between p-3 rounded-xl border transition cursor-pointer ${
                      isChecked
                        ? 'bg-indigo-50/50 border-indigo-200 text-slate-900'
                        : 'bg-slate-50 border-slate-200 text-slate-400 opacity-75'
                    }`}
                  >
                    <span className="text-xs font-semibold">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handlePrintOptionToggle(item.key as keyof CompanyProfilePrintOptions)}
                      className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT 1 COL: LOGO, STAMP & LIVE SIGNATURE PREVIEW */}
        <div className="space-y-6">
          {/* LOGO CARD */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <span className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Award className="w-4 h-4 text-indigo-600" aria-hidden="true" /> Kurumsal Logo
              </span>
              <span className="text-[11px] text-slate-500 font-medium">PNG / JPG</span>
            </div>

            <div className="w-full h-36 border-2 border-dashed border-slate-300 rounded-xl flex items-center justify-center overflow-hidden bg-slate-50 relative group">
              {formData.logoBase64 ? (
                <img
                  src={formData.logoBase64}
                  alt="Firma Logosu"
                  className="max-w-full max-h-full object-contain p-2"
                />
              ) : (
                <div className="text-center p-4 text-slate-400 space-y-1">
                  <Building className="w-8 h-8 mx-auto stroke-1" aria-hidden="true" />
                  <p className="text-xs font-medium">Logo Yüklenmedi</p>
                  <p className="text-[11px] text-slate-400">Teklif, sözleşme, şartname ve başlıklarda kurumsal monogram gösterilir</p>
                </div>
              )}
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              <strong className="text-slate-800">Tek Merkezden Yönetim:</strong> Yüklediğiniz logo; üst başlık, mobil ekran, teklif, sözleşme, şartname, şantiye takip ve PDF çıktılarının tamamında otomatik olarak kullanılır.
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className={`flex-1 min-h-9 flex items-center justify-center gap-1.5 px-3 py-2 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 rounded-lg text-xs font-bold transition cursor-pointer ${focusRing}`}
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" /> Logo Yükle / Değiştir
              </button>
              {formData.logoBase64 && (
                <button
                  type="button"
                  aria-label="Logoyu kaldır"
                  onClick={() => {
                    removeLogo();
                    setFormData((prev) => ({ ...prev, logoBase64: '' }));
                  }}
                  className={`min-h-9 min-w-9 inline-flex items-center justify-center bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 rounded-lg text-xs transition cursor-pointer ${focusRing}`}
                  title="Logoyu Kaldır"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <input
                type="file"
                ref={logoInputRef}
                onChange={handleLogoUpload}
                accept="image/*"
                className="hidden"
              />
            </div>
          </div>

          {/* STAMP / SIGNATURE CARD */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <span className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Stamp className="w-4 h-4 text-emerald-600" aria-hidden="true" /> Resmî Kaşe & İmza
              </span>
              <span className="text-[11px] text-slate-500 font-medium">Saydam PNG</span>
            </div>

            <div className="w-full h-36 border-2 border-dashed border-slate-300 rounded-xl flex items-center justify-center overflow-hidden bg-slate-50 relative group">
              {formData.stampBase64 ? (
                <img
                  src={formData.stampBase64}
                  alt="Dijital Kaşe & İmza"
                  className="max-w-full max-h-full object-contain p-2"
                />
              ) : (
                <div className="text-center p-4 text-slate-400 space-y-1">
                  <Stamp className="w-8 h-8 mx-auto stroke-1" aria-hidden="true" />
                  <p className="text-xs font-medium">Kaşe / İmza Yüklenmedi</p>
                  <p className="text-[11px] text-slate-400">Raporlarda imza çizgisi görünür</p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stampInputRef.current?.click()}
                className={`flex-1 min-h-9 flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-xs font-bold transition cursor-pointer ${focusRing}`}
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" /> Kaşe/İmza Yükle
              </button>
              {formData.stampBase64 && (
                <button
                  type="button"
                  aria-label="Kaşeyi kaldır"
                  onClick={() => {
                    removeStamp();
                    setFormData((prev) => ({ ...prev, stampBase64: '' }));
                  }}
                  className={`min-h-9 min-w-9 inline-flex items-center justify-center bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 rounded-lg text-xs transition cursor-pointer ${focusRing}`}
                  title="Kaşeyi Kaldır"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <input
                type="file"
                ref={stampInputRef}
                onChange={handleStampUpload}
                accept="image/*"
                className="hidden"
              />
            </div>
          </div>

          {/* LIVE SIGNATURE PREVIEW */}
          <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" /> Resmî Belge İmza Bloğu
              </span>
              <span className="text-[11px] text-emerald-400 font-semibold">
                Canlı Önizleme
              </span>
            </div>

            <div className="bg-white text-slate-900 rounded-xl p-4 space-y-3 text-xs shadow-inner">
              {formData.printOptions?.showLegalName !== false && (
                <div className="text-center font-bold text-slate-900 border-b border-slate-200 pb-2">
                  {formData.legalName || 'FİRMA ÜNVANI'}
                </div>
              )}

              <div className={`grid gap-3 pt-2 ${
                (formData.printOptions?.showFirstAuthorized !== false) && (formData.printOptions?.showSecondAuthorized !== false) && formData.authorizedPerson2
                  ? 'grid-cols-2'
                  : 'grid-cols-1'
              }`}>
                {formData.printOptions?.showFirstAuthorized !== false && (
                  <div className={`text-center ${formData.printOptions?.showSecondAuthorized !== false && formData.authorizedPerson2 ? 'border-r border-slate-200 pr-2' : ''}`}>
                    <p className="text-[10px] text-slate-500 font-bold uppercase">1. İmza / Yetkili</p>
                    <p className="font-bold text-slate-900 mt-1">{formData.authorizedPerson || 'Yetkili Adı'}</p>
                    <p className="text-[10px] text-indigo-600 font-semibold leading-tight">{formData.authorizedTitle || 'Ünvan'}</p>
                    {formData.printOptions?.showFirstAuthorizedChamber !== false && formData.authorizedChamberNo && (
                      <p className="text-[9px] text-slate-400 font-mono mt-0.5">{formData.authorizedChamberNo}</p>
                    )}
                    {formData.printOptions?.showStamp !== false && formData.stampBase64 ? (
                      <img src={formData.stampBase64} alt="Kaşe" className="h-10 mx-auto mt-2 object-contain" />
                    ) : (
                      <div className="h-8 border-b border-dashed border-slate-300 mt-2 flex items-end justify-center text-[9px] text-slate-400">
                        (İmza / Kaşe)
                      </div>
                    )}
                  </div>
                )}

                {formData.printOptions?.showSecondAuthorized !== false && formData.authorizedPerson2 && (
                  <div className="text-center pl-2">
                    <p className="text-[10px] text-slate-500 font-bold uppercase">2. İmza / Teknik</p>
                    <p className="font-bold text-slate-900 mt-1">{formData.authorizedPerson2}</p>
                    <p className="text-[10px] text-emerald-600 font-semibold leading-tight">{formData.authorizedTitle2 || 'Teknik Ünvan'}</p>
                    {formData.printOptions?.showSecondAuthorizedChamber !== false && formData.authorizedChamberNo2 && (
                      <p className="text-[9px] text-slate-400 font-mono mt-0.5">{formData.authorizedChamberNo2}</p>
                    )}
                    <div className="h-8 border-b border-dashed border-slate-300 mt-2 flex items-end justify-center text-[9px] text-slate-400">
                      (İmza)
                    </div>
                  </div>
                )}
              </div>
            </div>

            {validationError && (
              <div role="alert" className="p-3 bg-rose-500/20 border border-rose-400/50 rounded-lg text-[11px] text-rose-100 leading-relaxed">
                {validationError}
              </div>
            )}

            <button
              type="button"
              onClick={handleSave}
              className={`w-full min-h-10 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm cursor-pointer ${focusRing}`}
            >
              <Save className="w-4 h-4" aria-hidden="true" /> Tüm Değişiklikleri Kaydet
            </button>
          </div>
        </div>
      </div>
      </div>
      )}

      <ConfirmModal
        isOpen={confirmAction !== null}
        title={
          confirmAction?.type === 'reset'
            ? 'Firma bilgileri sıfırlansın mı?'
            : 'Firma profili silinsin mi?'
        }
        message={
          confirmAction?.type === 'reset'
            ? 'Aktif firma profilindeki tüm unvan, yetkili, banka ve çıktı tercihleri varsayılan fabrika ayarlarına döndürülecek.'
            : `“${confirmAction?.type === 'delete_profile' ? confirmAction.companyName : ''}” firma profili havuzdan kalıcı olarak silinecek.`
        }
        confirmLabel={confirmAction?.type === 'reset' ? 'Varsayılanlara Sıfırla' : 'Firmayı Sil'}
        isDestructive
        theme={normalizedTheme}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
};
