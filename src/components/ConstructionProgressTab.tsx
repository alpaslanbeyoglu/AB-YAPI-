import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Calendar,
  AlertTriangle,
  Building2,
  Send,
  Share2,
  Printer,
  FileDown,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  Sparkles,
  Phone,
  MessageCircle,
  Mail,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Image,
  Upload,
  Layers,
  ArrowRight,
  ShieldCheck,
  Award,
  RefreshCw,
  TrendingUp,
  Users,
  HardHat,
  FileText,
  Smartphone,
  CheckCheck,
  SlidersHorizontal,
  History,
  Globe,
  HelpCircle,
  Edit3,
  Share,
  Search,
  X,
  Filter,
  Briefcase,
  FolderPlus,
  PlusCircle,
  Layers3,
  ArrowRightCircle,
  RotateCcw,
  CheckCircle,
  Building,
} from 'lucide-react';
import { sanitizeCustomerMessageText, countTypoOccurrences } from '../utils/textSanitizer';
import {
  ProjectParams,
  CalculationResult,
  AppTheme,
  ConstructionStage,
  ConstructionProgressLog,
  ConstructionStageStatus,
  ConstructionPeriodType,
  ClientNotificationDraft,
  ConstructionProgressProjectState,
  Subcontractor,
  SubcontractorPayment,
  SavedProjectData
} from '../types';
import { calculateProject, DEFAULT_PARAMS } from '../utils/calculatorEngine';
import { projectBasePrices } from '../utils/companyPrices';
import { latestExchange } from '../hooks/useMarketData';
import { useCompanyProfile } from '../context/CompanyProfileContext';
import { useFirebaseSync } from '../context/FirebaseSyncContext';
import {
  resolveProjectProgressKeys,
  getLocalProgressItemByKeys,
  setLocalProgressItemByKeys,
} from '../utils/syncKeys';
import {
  buildOfferAcceptanceTransitionPatch,
  resolveContractProposalNumber,
  resolveEffectiveOfferAccepted,
} from '../utils/workflowConsistencyUtils';
import {
  appendOfferStatusHistory,
  buildInitializedOfferMeta,
} from '../utils/customerOfferBoundary';
import { exportHtmlToPdf, printHtmlContent } from '../utils/pdfExport';
import { cloneElementToStandaloneHtml } from '../utils/printDocumentSections';
import { escapeHtml } from '../utils/cfoAndReportHelpers';
import { PrintAndPdfButtons } from './PrintAndPdfButtons';
import { Logo } from './Logo';
import { ConfirmModal } from './ConfirmModal';

interface ConstructionProgressTabProps {
  params: ProjectParams;
  results: CalculationResult;
  theme?: AppTheme;
  onNavigateToOffer?: () => void;
  onNavigateToContract?: () => void;
  onUpdateParam?: (key: keyof ProjectParams, value: any) => void;
  onUpdateAllParams?: (updates: Partial<ProjectParams>) => void;
  savedProjects?: SavedProjectData[];
  onSelectProject?: (project: SavedProjectData) => void;
  onAddNewProject?: (newProject: SavedProjectData) => void;
  onDeleteProject?: (address: string) => void;
  onSaveCurrentProject?: () => void;
}

const getUtcDayNumber = (value?: string) => {
  if (!value) return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  return Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86400000);
};

const formatDateForDisplay = (value?: string) => {
  if (!value) return '—';
  const day = getUtcDayNumber(value);
  if (day === undefined) return value;
  const date = new Date(day * 86400000);
  return date.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
};

// 12 Standard Turkish Urban Transformation & Construction Stages
const DEFAULT_STAGE_DEFINITIONS: Array<Omit<ConstructionStage, 'startDatePlanned' | 'endDatePlanned' | 'startDateActual' | 'endDateActual'>> = [
  {
    id: 'stage_1',
    order: 1,
    name: '1. Proje, Zemin Etüdü & Ruhsat Onayı',
    category: 'proje_ruhsat',
    categoryLabel: 'Proje & Ruhsat',
    progressPercent: 100,
    status: 'completed',
    responsible: 'Mimar & Statik Proje Müellifi',
    weightPercent: 8,
    notes: 'Zemin etüt raporu, mimari, statik ve mekanik projeler belediye onayına sunuldu; yapı ruhsatı alındı.',
    subTasks: [
      { id: 'st1_1', title: 'Zemin Sondajı ve Jeolojik Rapor', completed: true },
      { id: 'st1_2', title: 'Mimari ve Statik Proje Çizimleri', completed: true },
      { id: 'st1_3', title: 'Belediye Ruhsat Harçları & Yapı Denetim Ataması', completed: true },
      { id: 'st1_4', title: 'Resmî İnşaat Ruhsatının Alınması', completed: true },
    ]
  },
  {
    id: 'stage_2',
    order: 2,
    name: '2. Mevcut Yapının Tahliyesi, Güvenlik & Yıkım',
    category: 'proje_ruhsat',
    categoryLabel: 'Yıkım & Güvenlik',
    progressPercent: 100,
    status: 'completed',
    responsible: 'Yıkım Şefi & İSG Uzmanı',
    weightPercent: 6,
    notes: 'Elektrik, su, doğalgaz abonelikleri kesildi. Çevre güvenlik perdeleri çekilerek kontrollü yıkım ve moloz nakli tamamlandı.',
    subTasks: [
      { id: 'st2_1', title: 'İSKİ, BEDAŞ, İGDAŞ İptal & Güvenlik Kesişleri', completed: true },
      { id: 'st2_2', title: 'Çevre Güvenlik Perdeleri & İskele Kurulumu', completed: true },
      { id: 'st2_3', title: 'Kontrollü Yıkım ve Molozların Döküm Sahasına Nakli', completed: true },
      { id: 'st2_4', title: 'Arsa Tesviyesi ve Sıfır Kot Hazırlığı', completed: true },
    ]
  },
  {
    id: 'stage_3',
    order: 3,
    name: '3. Hafriyat, Temel Kazısı & İksa / İstinat',
    category: 'kaba_yapi',
    categoryLabel: 'Temel & Altyapı',
    progressPercent: 100,
    status: 'completed',
    responsible: 'Geoteknik Mühendisi & Hafriyat Ekibi',
    weightPercent: 7,
    notes: 'Derin temel kazısı kotuna inildi. Komşu parsel güvenliği için mini kazık ve istinat perdesi tamamlandı.',
    subTasks: [
      { id: 'st3_1', title: 'Parsel İçi Derin Kazı ve Fazlalık Toprak Nakli', completed: true },
      { id: 'st3_2', title: 'İksa & Komşu Parsel Güçlendirmesi', completed: true },
      { id: 'st3_3', title: 'Grobeton Öncesi Drenaj ve Stabilizasyon Katmanı', completed: true },
    ]
  },
  {
    id: 'stage_4',
    order: 4,
    name: '4. Radye Temel, Bodrum Katlar & Su Yalıtımı',
    category: 'kaba_yapi',
    categoryLabel: 'Temel & Bodrum',
    progressPercent: 85,
    status: 'in_progress',
    responsible: 'Şantiye Şefi & Kalıp-Demir Taşeronu',
    weightPercent: 12,
    notes: 'Membran bohçalama su yalıtımı yapıldı. Radye temel C35 hazır betonu döküldü; bodrum perde duvar donatıları bağlanıyor.',
    subTasks: [
      { id: 'st4_1', title: '10 cm Grobeton & Çift Kat Membran Bohçalama', completed: true },
      { id: 'st4_2', title: 'Radye Temel Çift Sıra Donatı Bağlama ve Topraklama', completed: true },
      { id: 'st4_3', title: 'Radye Temel C35/40 Hazır Beton Dökümü', completed: true },
      { id: 'st4_4', title: 'Bodrum Kat Betonarme Perdeleri ve Su Tutucu Bantlar', completed: false },
    ]
  },
  {
    id: 'stage_5',
    order: 5,
    name: '5. Taşıyıcı Kaba Yapı (Betonarme Karkas & Tablalar)',
    category: 'kaba_yapi',
    categoryLabel: 'Kaba Yapı',
    progressPercent: 40,
    status: 'in_progress',
    responsible: 'İnşaat Mühendisi & Kalıp Ekibi',
    weightPercent: 22,
    notes: 'Zemin ve 1. normal kat betonarme kolon ve döşeme imalatları tamamlandı. 2. kat kalıp imalatı sürüyor.',
    subTasks: [
      { id: 'st5_1', title: 'Zemin Kat Kolon, Perde ve Tablası Dökümü', completed: true },
      { id: 'st5_2', title: '1. ve 2. Normal Kat Taşıyıcı Döşemeleri', completed: true },
      { id: 'st5_3', title: 'Üst Katlar Karkas İskelet ve Merdiven İmalatları', completed: false },
      { id: 'st5_4', title: 'Yapı Denetim Demir-Beton Laboratuvar Kırım Onayları', completed: false },
    ]
  },
  {
    id: 'stage_6',
    order: 6,
    name: '6. Duvar Örümü & Çatı İmalatları',
    category: 'kaba_yapi',
    categoryLabel: 'Duvar & Çatı',
    progressPercent: 0,
    status: 'not_started',
    responsible: 'Duvar ve Çatı Taşeronu',
    weightPercent: 9,
    notes: 'Bölme duvarlarda gazbeton/bims kullanımı planlanmaktadır. Çatı karkası ve ısı yalıtımı projelendirildi.',
    subTasks: [
      { id: 'st6_1', title: 'Daire İçi ve Dış Cephe Gazbeton Duvar Örümleri', completed: false },
      { id: 'st6_2', title: 'Çelik/Ahşap Çatı Karkası Montajı', completed: false },
      { id: 'st6_3', title: 'Çatı Su, Buhar Dengeleyici ve Isı Yalıtım Örtüsü', completed: false },
      { id: 'st6_4', title: 'Kiremit / Shingle / Kenet Metal Çatı Kaplaması', completed: false },
    ]
  },
  {
    id: 'stage_7',
    order: 7,
    name: '7. Tesisat Altyapısı (Elektrik, Sıhhi, Doğalgaz)',
    category: 'tesisat_ince',
    categoryLabel: 'Tesisat Altyapı',
    progressPercent: 0,
    status: 'not_started',
    responsible: 'Mekanik & Elektrik Mühendisi',
    weightPercent: 9,
    notes: 'Sıva altı borulama, yangın ve temiz su altyapısı imalatları başlayacaktır.',
    subTasks: [
      { id: 'st7_1', title: 'Elektrik Borulama, Tava ve Dağıtım Kutuları', completed: false },
      { id: 'st7_2', title: 'Temiz Su (PPRC) ve Pis Su (Sessiz PVC) Hatları', completed: false },
      { id: 'st7_3', title: 'Kombi / Yerden Isıtma / Radyatör Altyapı Döşemesi', completed: false },
      { id: 'st7_4', title: 'Doğalgaz Kolon Hattı ve Sayaç Bağlantı Hazırlığı', completed: false },
    ]
  },
  {
    id: 'stage_8',
    order: 8,
    name: '8. İnce İşler (Kara Sıva, Alçı, Şap, Seramik)',
    category: 'tesisat_ince',
    categoryLabel: 'İnce İmalat',
    progressPercent: 0,
    status: 'not_started',
    responsible: 'İnce İşler Şefi',
    weightPercent: 11,
    notes: 'Daire içi zemin şapı, duvar alçı sıvaları ve ıslak hacim seramik kaplamaları yapılacaktır.',
    subTasks: [
      { id: 'st8_1', title: 'Daire İçi Şap İmalatı ve Mastarlama', completed: false },
      { id: 'st8_2', title: 'Duvar ve Tavan Alçı Sıva / Kartonpiyer İmalatları', completed: false },
      { id: 'st8_3', title: 'Banyo ve Mutfak 1. Sınıf Seramik / Granit Kaplama', completed: false },
      { id: 'st8_4', title: 'Banyo Su İzolasyonu ve Süzgeç Montajları', completed: false },
    ]
  },
  {
    id: 'stage_9',
    order: 9,
    name: '9. Dış Cephe Kaplama & Isı Yalıtımı (Mantolama)',
    category: 'tesisat_ince',
    categoryLabel: 'Dış Cephe & Doğrama',
    progressPercent: 0,
    status: 'not_started',
    responsible: 'Cephe Taşeronu',
    weightPercent: 7,
    notes: 'Taşyünü yangına dayanıklı mantolama, dekoratif cephe ve ısı yalıtımlı PVC doğramalar monte edilecektir.',
    subTasks: [
      { id: 'st9_1', title: 'Taşyünü Dış Cephe Mantolama ve Fileli Sıva', completed: false },
      { id: 'st9_2', title: 'Dekoratif Söve, Kompozit ve Dış Cephe Boyası', completed: false },
      { id: 'st9_3', title: 'Konfor Isıcamlı 70+ Serisi PVC Doğrama ve Balkon Küpeşteleri', completed: false },
    ]
  },
  {
    id: 'stage_10',
    order: 10,
    name: '10. Dekorasyon, Mutfak, Parke & Kapılar',
    category: 'tesisat_ince',
    categoryLabel: 'Dekorasyon & Montaj',
    progressPercent: 0,
    status: 'not_started',
    responsible: 'Mobilya ve İnce İşler Ekibi',
    weightPercent: 5,
    notes: 'Çelik kapılar, oda kapıları, mutfak dolapları, tezgahlar ve lamine parke montajları yapılacaktır.',
    subTasks: [
      { id: 'st10_1', title: 'Merkezi Kilitli Çelik Giriş Kapıları Montajı', completed: false },
      { id: 'st10_2', title: 'Mutfak Dolapları, Çimstone Tezgah ve Evyeler', completed: false },
      { id: 'st10_3', title: 'Laminat/Lamine Parke ve Süpürgelik Döşemesi', completed: false },
      { id: 'st10_4', title: 'Vitrifiyeler, Bataryalar ve Duşakabin Montajları', completed: false },
    ]
  },
  {
    id: 'stage_11',
    order: 11,
    name: '11. Asansör, Çevre Düzenleme & Peyzaj',
    category: 'teslim',
    categoryLabel: 'Mekanik & Çevre',
    progressPercent: 0,
    status: 'not_started',
    responsible: 'Asansör Mühendisi & Peyzaj Mimarı',
    weightPercent: 2,
    notes: 'TSE ve Yeşil Etiket onaylı tam otomatik asansör, bina girişi mermer kaplama ve çevre tanzimi tamamlanacaktır.',
    subTasks: [
      { id: 'st11_1', title: 'Asansör Motoru, Kabin, Ray ve Kapı Montajı', completed: false },
      { id: 'st11_2', title: 'Bina Giriş Holü, Merdiven Mermer Kaplamaları ve Posta Kutuları', completed: false },
      { id: 'st11_3', title: 'Bahçe Duvarları, Aydınlatma ve Peyzaj Düzenlemesi', completed: false },
      { id: 'st11_4', title: 'Bina Dış Sığınak, Otopark ve Su Deposu Bağlantıları', completed: false },
    ]
  },
  {
    id: 'stage_12',
    order: 12,
    name: '12. İskan (Yapı Kullanma İzni) & Anahtar Teslimi',
    category: 'teslim',
    categoryLabel: 'İskan & Teslim',
    progressPercent: 0,
    status: 'not_started',
    responsible: 'Genel Koordinatör & Ruhsat Birimi',
    weightPercent: 2,
    notes: 'Yapı Denetim ve Belediye heyeti incelemesi sonrası İskan Belgesi alınarak daire anahtarları hak sahiplerine teslim edilir.',
    subTasks: [
      { id: 'st12_1', title: 'Yapı Denetim Hakediş Kapanışı ve Belediye Denetimi', completed: false },
      { id: 'st12_2', title: 'İtfaiye, Sivil Savunma ve Enerji Kimlik Belgesi (EKB) Onayı', completed: false },
      { id: 'st12_3', title: 'Resmî İskan (Yapı Kullanma İzin Belgesi) Alınması', completed: false },
      { id: 'st12_4', title: 'Kat Mülkiyeti Tapularının Çıkartılması ve Anahtar Teslim Töreni', completed: false },
    ]
  }
];

const DEFAULT_SUBCONTRACTORS: Subcontractor[] = [
  {
    id: 'sub_1',
    name: 'Yıldız Hafriyat ve Altyapı Ltd.',
    trade: 'Hafriyat, Kazı & Şev Koruma',
    contactPerson: 'Adnan Yıldız',
    phone: '0532 456 78 90',
    contractAmount: 450000,
    contractDate: '2026-03-10',
    startDate: '2026-03-15',
    endDatePlanned: '2026-04-10',
    progressPercent: 100,
    status: 'completed',
    payments: [
      { id: 'p_1_1', date: '2026-03-10', amount: 150000, paymentType: 'bank', paymentTypeLabel: 'Banka Havalesi', description: 'Sözleşme Avansı (%33)' },
      { id: 'p_1_2', date: '2026-04-12', amount: 300000, paymentType: 'bank', paymentTypeLabel: 'Banka Havalesi', description: 'Kazı ve İksa İşleri Teslim Hakedişi' }
    ],
    notes: 'Hafriyat işleri kotunda ve komşu binalara zarar vermeden mini kazık sistemiyle başarıyla tamamlandı.'
  },
  {
    id: 'sub_2',
    name: 'Karadeniz Betonarme Yapı',
    trade: 'Kaba İnşaat, Kalıp & Demir İşleri',
    contactPerson: 'Mustafa Temel',
    phone: '0542 987 65 43',
    contractAmount: 3200000,
    contractDate: '2026-04-05',
    startDate: '2026-04-15',
    endDatePlanned: '2026-09-30',
    progressPercent: 65,
    status: 'in_progress',
    payments: [
      { id: 'p_2_1', date: '2026-04-05', amount: 500000, paymentType: 'bank', paymentTypeLabel: 'Banka Havalesi', description: 'Mobilizasyon ve Demir Avansı' },
      { id: 'p_2_2', date: '2026-05-20', amount: 750000, paymentType: 'check', paymentTypeLabel: 'Şirket Çeki', description: 'Temel & Bodrum Kat Betonu Hakedişi' },
      { id: 'p_2_3', date: '2026-07-15', amount: 800000, paymentType: 'bank', paymentTypeLabel: 'Banka Havalesi', description: '1. ve 2. Normal Kat Döşeme Betonu Hakedişi' }
    ],
    notes: 'Şu an 4. kat kalıp imalatı devam etmektedir. Çelik hasır ve donatı denetimleri yapı denetim tarafından onaylıdır.'
  },
  {
    id: 'sub_3',
    name: 'Öz Aras Elektrik & Mekanik Tesisat',
    trade: 'Elektrik & Sıhhi Tesisat Altyapısı',
    contactPerson: 'Yılmaz Aras',
    phone: '0533 111 22 33',
    contractAmount: 1800000,
    contractDate: '2026-05-10',
    startDate: '2026-06-01',
    endDatePlanned: '2026-11-15',
    progressPercent: 30,
    status: 'in_progress',
    payments: [
      { id: 'p_3_1', date: '2026-05-12', amount: 300000, paymentType: 'bank', paymentTypeLabel: 'Banka Havalesi', description: 'Sözleşme İmza Avansı' },
      { id: 'p_3_2', date: '2026-07-01', amount: 200000, paymentType: 'cash', paymentTypeLabel: 'Kasa Nakit', description: 'Kaba Tesisat Borulama Malzeme Desteği' }
    ],
    notes: 'Kaba inşaatla eş zamanlı olarak beton içi borulama ve sorti çalışmaları yürütülmektedir.'
  }
];

export const ConstructionProgressTab: React.FC<ConstructionProgressTabProps> = ({
  params,
  results,
  theme = 'light',
  onNavigateToOffer,
  onNavigateToContract,
  onUpdateParam,
  onUpdateAllParams,
  savedProjects = [],
  onSelectProject,
  onAddNewProject,
  onDeleteProject,
  onSaveCurrentProject,
}) => {
  const { profile } = useCompanyProfile();
  const { user, saveProjectToCloud } = useFirebaseSync();
  const isGray = theme === 'gray';
  const isDark = theme === 'dark';
  const cardBg = isDark ? 'bg-slate-50 border-slate-300' : isGray ? 'bg-slate-100 border-slate-300' : 'bg-white border-slate-200';
  const focusRingClass =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';
  const printDocRef = useRef<HTMLDivElement>(null);

  const proposalNumber = useMemo(
    () => resolveContractProposalNumber(params, profile.companyName),
    [params, profile.companyName]
  );

  const matchingSavedAddresses = useMemo(() => {
    const pName = (params.projectName || '').trim().toLocaleLowerCase('tr-TR');
    const pNum = (params.offerMeta?.proposalNumber || '').trim();
    return savedProjects
      .filter((sp) => {
        const spName = (sp.params?.projectName || '').trim().toLocaleLowerCase('tr-TR');
        const spNum = (sp.params?.offerMeta?.proposalNumber || '').trim();
        if (pNum && spNum && pNum === spNum) return true;
        if (
          pName &&
          spName &&
          pName === spName &&
          pName !== 'müşteri / proje adı belirtilmedi' &&
          pName !== 'proje adı belirtilmedi'
        ) {
          return true;
        }
        return false;
      })
      .map((sp) => sp.projectAddress || sp.params?.projectAddress);
  }, [savedProjects, params.projectName, params.offerMeta?.proposalNumber]);

  // Storage key anchored on canonical projectAddress with backward-compatible fallback keys (Turkish-safe)
  const progressKeys = useMemo(
    () =>
      resolveProjectProgressKeys({
        projectAddress: params.projectAddress,
        projectName: params.projectName,
        proposalNumber: params.offerMeta?.proposalNumber,
        additionalCandidateAddresses: matchingSavedAddresses,
      }),
    [
      params.projectAddress,
      params.projectName,
      params.offerMeta?.proposalNumber,
      matchingSavedAddresses,
    ]
  );
  const safeSlugKey = progressKeys.primaryKey;
  const safeProjectKey = 'ab_yapi_progress_' + safeSlugKey;

  // Project Duration in Months
  const totalMonths = useMemo(() => {
    return results.finalMonths || params.manualMonths || 14;
  }, [results.finalMonths, params.manualMonths]);

  // Compute realistic target dates
  const defaultDates = useMemo(() => {
    const now = new Date();
    const startDateStr = now.toISOString().slice(0, 10);
    const targetDate = new Date(now.getTime() + totalMonths * 30 * 24 * 60 * 60 * 1000);
    const endDateStr = targetDate.toISOString().slice(0, 10);
    return { startDateStr, endDateStr };
  }, [totalMonths]);

  // Track which project key the current in-memory state belongs to so we never overwrite a newly selected project's localStorage with the previous project's state
  const [activeLoadedKey, setActiveLoadedKey] = useState<string>(safeProjectKey);
  const lastLoadedKeyRef = useRef<string>(safeProjectKey);

  // Main State
  const [stages, setStages] = useState<ConstructionStage[]>(() => {
    try {
      const saved = getLocalProgressItemByKeys(progressKeys.candidateKeys, 'stages');
      if (saved) {
        const parsed: ConstructionStage[] = JSON.parse(saved);
        return parsed.map(s => ({
          ...s,
          name: sanitizeCustomerMessageText(s.name),
          notes: s.notes ? sanitizeCustomerMessageText(s.notes) : s.notes,
          subTasks: s.subTasks?.map(st => ({
            ...st,
            title: sanitizeCustomerMessageText(st.title),
          })),
        }));
      }
    } catch (e) {}

    // Initialize clean 0% stages with distributed dates across total duration
    const startDate = new Date();
    const totalDays = totalMonths * 30;

    return DEFAULT_STAGE_DEFINITIONS.map((def, idx) => {
      const startDayOffset = Math.floor((idx / DEFAULT_STAGE_DEFINITIONS.length) * totalDays);
      const stageDuration = Math.max(20, Math.floor((def.weightPercent / 100) * totalDays * 1.3));
      
      const stDate = new Date(startDate.getTime() + startDayOffset * 24 * 60 * 60 * 1000);
      const enDate = new Date(stDate.getTime() + stageDuration * 24 * 60 * 60 * 1000);

      const cleanSubTasks = def.subTasks ? def.subTasks.map(sub => ({ ...sub, completed: false })) : undefined;

      return {
        ...def,
        status: 'not_started',
        progressPercent: 0,
        subTasks: cleanSubTasks,
        startDatePlanned: stDate.toISOString().slice(0, 10),
        endDatePlanned: enDate.toISOString().slice(0, 10),
        startDateActual: undefined,
        endDateActual: undefined,
      };
    });
  });

  // Logs (Weekly & Monthly Reports)
  const [logs, setLogs] = useState<ConstructionProgressLog[]>(() => {
    try {
      const saved = getLocalProgressItemByKeys(progressKeys.candidateKeys, 'logs');
      if (saved) return JSON.parse(saved);
    } catch (e) {}

    return [];
  });

  // Project Info State - Syncs bidirectionally with params.isOfferAccepted & params.proposalStatus
  const isOfferAccepted = resolveEffectiveOfferAccepted(params);

  const setIsOfferAccepted = (val: boolean) => {
    const compName = profile.companyName || 'AB YAPI';
    const patch = buildOfferAcceptanceTransitionPatch(params, val, {
      companyName: compName,
    });
    if (onUpdateAllParams) {
      onUpdateAllParams(patch);
    } else if (onUpdateParam) {
      onUpdateParam('isOfferAccepted', patch.isOfferAccepted);
      onUpdateParam('proposalStatus', patch.proposalStatus);
      if (patch.offerMeta) {
        onUpdateParam('offerMeta', patch.offerMeta);
      }
    }
    try {
      localStorage.setItem(safeProjectKey + '_offer_accepted', JSON.stringify(val));
    } catch (e) {}
  };

  const [contractDate, setContractDate] = useState<string>(() => {
    try {
      const saved = getLocalProgressItemByKeys(progressKeys.candidateKeys, 'contract_date');
      if (saved) return saved;
    } catch (e) {}
    return new Date().toISOString().slice(0, 10);
  });

  const [plannedCompletionDate, setPlannedCompletionDate] = useState<string>(() => {
    try {
      const saved = getLocalProgressItemByKeys(progressKeys.candidateKeys, 'target_date');
      if (saved) return saved;
    } catch (e) {}
    return defaultDates.endDateStr;
  });

  // View Mode: 'admin' (can edit everything) vs 'client' (clean view for clients)
  const [isClientMode, setIsClientMode] = useState<boolean>(false);

  // Active Sub-Tab: 'timeline' | 'portfolio' | 'logs' | 'notification' | 'report' | 'subcontractors'
  const [activeSubTab, setActiveSubTab] = useState<'timeline' | 'portfolio' | 'logs' | 'notification' | 'report' | 'subcontractors'>('timeline');

  // Interactive Reset Modal state
  const [isResetModalOpen, setIsResetModalOpen] = useState<boolean>(false);
  const [resetModeOption, setResetModeOption] = useState<'clean' | 'demo'>('clean');
  const [resetLogsOption, setResetLogsOption] = useState<boolean>(false);

  // Interactive New Project / Site Modal state
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState<boolean>(false);
  const [newSiteName, setNewSiteName] = useState<string>('');
  const [newSiteAddress, setNewSiteAddress] = useState<string>('');
  const [newSiteBaseArea, setNewSiteBaseArea] = useState<number>(120);
  const [newSiteFloorCount, setNewSiteFloorCount] = useState<number>(5);
  const [newSiteFlatsPerFloor, setNewSiteFlatsPerFloor] = useState<number>(2);
  const [newSiteMonths, setNewSiteMonths] = useState<number>(14);

  // Toast feedback state
  const [toastNotification, setToastNotification] = useState<{ type: 'success' | 'info'; text: string } | null>(null);

  const showToast = (text: string, type: 'success' | 'info' = 'success') => {
    setToastNotification({ type, text });
    setTimeout(() => setToastNotification(null), 3500);
  };

  type PendingDeleteAction =
    | { kind: 'log'; id: string; title: string }
    | { kind: 'subcontractor'; id: string; name: string }
    | { kind: 'payment'; subId: string; paymentId: string; description: string }
    | { kind: 'site'; siteKey: string; name: string };

  const [pendingDeleteAction, setPendingDeleteAction] = useState<PendingDeleteAction | null>(null);

  // Portfolio filter states
  const [portfolioSearchQuery, setPortfolioSearchQuery] = useState<string>('');
  const [portfolioStatusFilter, setPortfolioStatusFilter] = useState<'all' | 'in_progress' | 'completed' | 'preparing'>('all');

  // Subcontractor State
  const [subcontractors, setSubcontractors] = useState<Subcontractor[]>(() => {
    try {
      const saved = getLocalProgressItemByKeys(progressKeys.candidateKeys, 'subcontractors');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return DEFAULT_SUBCONTRACTORS.map(sub => ({
      ...sub,
      progressPercent: 0,
      status: 'not_started',
      payments: [],
      notes: ''
    }));
  });

  // Watch for project key changes to cleanly reload project data without overwriting
  useEffect(() => {
    if (lastLoadedKeyRef.current !== safeProjectKey) {
      lastLoadedKeyRef.current = safeProjectKey;

      try {
        const savedStages = getLocalProgressItemByKeys(progressKeys.candidateKeys, 'stages');
        if (savedStages) {
          const parsed: ConstructionStage[] = JSON.parse(savedStages);
          setStages(parsed.map(s => ({
            ...s,
            name: sanitizeCustomerMessageText(s.name),
            notes: s.notes ? sanitizeCustomerMessageText(s.notes) : s.notes,
            subTasks: s.subTasks?.map(st => ({
              ...st,
              title: sanitizeCustomerMessageText(st.title),
            })),
          })));
        } else {
          // Initialize clean 0% stages for this new project
          const startDate = new Date();
          const totalDays = totalMonths * 30;
          const cleanStages = DEFAULT_STAGE_DEFINITIONS.map((def, idx) => {
            const startDayOffset = Math.floor((idx / DEFAULT_STAGE_DEFINITIONS.length) * totalDays);
            const stageDuration = Math.max(20, Math.floor((def.weightPercent / 100) * totalDays * 1.3));
            const stDate = new Date(startDate.getTime() + startDayOffset * 24 * 60 * 60 * 1000);
            const enDate = new Date(stDate.getTime() + stageDuration * 24 * 60 * 60 * 1000);
            return {
              ...def,
              status: 'not_started' as ConstructionStageStatus,
              progressPercent: 0,
              subTasks: def.subTasks ? def.subTasks.map(t => ({ ...t, completed: false })) : undefined,
              startDatePlanned: stDate.toISOString().slice(0, 10),
              endDatePlanned: enDate.toISOString().slice(0, 10),
              startDateActual: undefined,
              endDateActual: undefined,
            };
          });
          setStages(cleanStages);
        }

        const savedLogs = getLocalProgressItemByKeys(progressKeys.candidateKeys, 'logs');
        if (savedLogs) {
          const parsed: ConstructionProgressLog[] = JSON.parse(savedLogs);
          setLogs(parsed.map(l => ({
            ...l,
            periodLabel: sanitizeCustomerMessageText(l.periodLabel),
            title: sanitizeCustomerMessageText(l.title),
            completedWork: sanitizeCustomerMessageText(l.completedWork),
            plannedNextWork: sanitizeCustomerMessageText(l.plannedNextWork),
          })));
        } else {
          setLogs([]);
        }

        const savedSubs = getLocalProgressItemByKeys(progressKeys.candidateKeys, 'subcontractors');
        setSubcontractors(savedSubs ? JSON.parse(savedSubs) : DEFAULT_SUBCONTRACTORS.map(sub => ({
          ...sub,
          progressPercent: 0,
          status: 'not_started',
          payments: [],
          notes: ''
        })));

        const savedNotif = getLocalProgressItemByKeys(progressKeys.candidateKeys, 'notif_history');
        setNotificationHistory(savedNotif ? JSON.parse(savedNotif) : []);

        const savedContract = getLocalProgressItemByKeys(progressKeys.candidateKeys, 'contract_date');
        setContractDate(savedContract || defaultDates.startDateStr);

        const savedTarget = getLocalProgressItemByKeys(progressKeys.candidateKeys, 'target_date');
        setPlannedCompletionDate(savedTarget || defaultDates.endDateStr);
      } catch (err) {
        console.error("Proje verisi yüklenirken hata:", err);
      } finally {
        setActiveLoadedKey(safeProjectKey);
      }
    }
  }, [safeProjectKey, progressKeys, totalMonths, defaultDates.startDateStr, defaultDates.endDateStr]);

  // Selected subcontractor for viewing/editing details
  const [selectedSubcontractorId, setSelectedSubcontractorId] = useState<string | null>(null);

  // Stage Search & Filter states for Timeline
  const [stageSearchQuery, setStageSearchQuery] = useState<string>('');
  const [stageStatusFilter, setStageStatusFilter] = useState<'all' | 'in_progress' | 'completed' | 'delayed' | 'not_started'>('all');

  const filteredStages = useMemo(() => {
    return stages.filter((stage) => {
      const q = stageSearchQuery.toLowerCase().trim();
      const matchesSearch = !q ||
        stage.name.toLowerCase().includes(q) ||
        stage.categoryLabel.toLowerCase().includes(q) ||
        stage.responsible.toLowerCase().includes(q) ||
        stage.subTasks.some(st => st.title.toLowerCase().includes(q));

      const matchesStatus = stageStatusFilter === 'all' || stage.status === stageStatusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [stages, stageSearchQuery, stageStatusFilter]);

  // Subcontractor Modal/Form states
  const [isAddSubOpen, setIsAddSubOpen] = useState<boolean>(false);
  const [subName, setSubName] = useState('');
  const [subTrade, setSubTrade] = useState('');
  const [subContact, setSubContact] = useState('');
  const [subPhone, setSubPhone] = useState('');
  const [subContractAmount, setSubContractAmount] = useState<number>(0);
  const [subContractDate, setSubContractDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [subStartDate, setSubStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [subEndDatePlanned, setSubEndDatePlanned] = useState(() => new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10));
  const [subProgress, setSubProgress] = useState<number>(0);
  const [subStatus, setSubStatus] = useState<'not_started' | 'in_progress' | 'completed' | 'paused'>('not_started');
  const [subNotes, setSubNotes] = useState('');

  // Payment Form states inside subcontractor detail
  const [isAddPaymentOpen, setIsAddPaymentOpen] = useState<boolean>(false);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payType, setPayType] = useState<'cash' | 'bank' | 'check' | 'other'>('bank');
  const [payDescription, setPayDescription] = useState('');

  // New Log Form Modal / State
  const [isAddLogOpen, setIsAddLogOpen] = useState<boolean>(false);
  const [newLogTitle, setNewLogTitle] = useState('');
  const [newLogPeriodType, setNewLogPeriodType] = useState<ConstructionPeriodType>('weekly');
  const [newLogPeriodLabel, setNewLogPeriodLabel] = useState('');
  const [newLogCompleted, setNewLogCompleted] = useState('');
  const [newLogPlanned, setNewLogPlanned] = useState('');
  const [newLogWorkDays, setNewLogWorkDays] = useState<number>(6);
  const [newLogWeather, setNewLogWeather] = useState('Güneşli / Çalışmaya Uygun');

  // -------------------------------------------------------------
  // ADVANCED NOTIFICATION TEMPLATE ENGINE STATE
  // -------------------------------------------------------------
  type PeriodSelectMode =
    | 'active_stage_live'
    | 'milestone_stage'
    | 'stage_payment_call'
    | 'full_stage_scorecard'
    | 'weekly_current'
    | 'monthly_current'
    | 'specific_log'
    | 'custom_period';

  const [periodMode, setPeriodMode] = useState<PeriodSelectMode>('weekly_current');
  const [selectedLogId, setSelectedLogId] = useState<string>(() => logs[0]?.id || '');
  const [selectedStageId, setSelectedStageId] = useState<string>(() => 'stage_4');
  const [customPeriodTitle, setCustomPeriodTitle] = useState<string>('Özel Dönem Şantiye Raporu');
  const [customNote, setCustomNote] = useState<string>('');

  // Format & Channel
  const [messageChannel, setMessageChannel] = useState<'whatsapp' | 'sms' | 'email'>('whatsapp');

  // Content Modular Toggles
  const [includeProgressBar, setIncludeProgressBar] = useState<boolean>(true);
  const [includeRemainingDays, setIncludeRemainingDays] = useState<boolean>(true);
  const [includeCompleted, setIncludeCompleted] = useState<boolean>(true);
  const [includePlanned, setIncludePlanned] = useState<boolean>(true);
  const [includeWeather, setIncludeWeather] = useState<boolean>(true);
  const [includeContact, setIncludeContact] = useState<boolean>(true);

  // Recipient details
  const [recipientType, setRecipientType] = useState<'all' | 'individual'>('all');
  const [selectedFlatId, setSelectedFlatId] = useState<number | undefined>(undefined);
  const [recipientName, setRecipientName] = useState<string>('');
  const [recipientPhone, setRecipientPhone] = useState<string>('');

  // Editable Draft Text & Manual Edit Flag
  const [messageBody, setMessageBody] = useState<string>('');
  const [isManuallyEdited, setIsManuallyEdited] = useState<boolean>(false);

  // Notification Generator History
  const [notificationHistory, setNotificationHistory] = useState<Array<{
    id: string;
    timestamp: string;
    channel: 'whatsapp' | 'sms' | 'email';
    periodLabel: string;
    recipientLabel: string;
    text: string;
  }>>(() => {
    try {
      const saved = getLocalProgressItemByKeys(progressKeys.candidateKeys, 'notif_history');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [];
  });

  const [copySuccess, setCopySuccess] = useState<boolean>(false);
  const [shareSuccess, setShareSuccess] = useState<boolean>(false);

  // Close open modals/drawers on Escape key
  useEffect(() => {
    if (
      !isResetModalOpen &&
      !isNewProjectModalOpen &&
      !isAddLogOpen &&
      !selectedSubcontractorId &&
      !pendingDeleteAction
    ) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (pendingDeleteAction) {
        setPendingDeleteAction(null);
      } else if (isNewProjectModalOpen) {
        setIsNewProjectModalOpen(false);
      } else if (isResetModalOpen) {
        setIsResetModalOpen(false);
      } else if (isAddLogOpen) {
        setIsAddLogOpen(false);
      } else if (selectedSubcontractorId) {
        setSelectedSubcontractorId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isResetModalOpen,
    isNewProjectModalOpen,
    isAddLogOpen,
    selectedSubcontractorId,
    pendingDeleteAction,
  ]);

  // Save history to localStorage (only when state is synchronized to current safeProjectKey)
  useEffect(() => {
    if (activeLoadedKey !== safeProjectKey) return;
    setLocalProgressItemByKeys(
      safeSlugKey,
      progressKeys.candidateKeys.slice(1),
      'notif_history',
      JSON.stringify(notificationHistory)
    );
  }, [notificationHistory, safeProjectKey, safeSlugKey, progressKeys.candidateKeys, activeLoadedKey]);

  // Save to LocalStorage whenever state changes (guarded against cross-project write during key change)
  useEffect(() => {
    if (activeLoadedKey !== safeProjectKey) return;
    const mirrorKeys = progressKeys.candidateKeys.slice(1);
    setLocalProgressItemByKeys(safeSlugKey, mirrorKeys, 'stages', JSON.stringify(stages));
    setLocalProgressItemByKeys(safeSlugKey, mirrorKeys, 'logs', JSON.stringify(logs));
    setLocalProgressItemByKeys(safeSlugKey, mirrorKeys, 'offer_accepted', JSON.stringify(isOfferAccepted));
    setLocalProgressItemByKeys(safeSlugKey, mirrorKeys, 'contract_date', contractDate);
    setLocalProgressItemByKeys(safeSlugKey, mirrorKeys, 'target_date', plannedCompletionDate);
    setLocalProgressItemByKeys(safeSlugKey, mirrorKeys, 'subcontractors', JSON.stringify(subcontractors));
  }, [
    stages,
    logs,
    isOfferAccepted,
    contractDate,
    plannedCompletionDate,
    subcontractors,
    safeProjectKey,
    safeSlugKey,
    progressKeys.candidateKeys,
    activeLoadedKey,
  ]);

  const matchingSavedProject = savedProjects.find(project =>
    project.projectAddress === params.projectAddress
  );

  // An unsaved workspace cannot become an archive entry by opening this screen.
  useEffect(() => {
    if (!user || activeLoadedKey !== safeProjectKey || !matchingSavedProject) return;
    const timer = setTimeout(() => {
      const currentSnapshot: SavedProjectData = {
        ...matchingSavedProject,
        updatedAt: new Date().toISOString(),
        params,
        results,
      };
      saveProjectToCloud(currentSnapshot).catch(err => {
        console.warn("Cloud construction progress sync error:", err);
        if (err instanceof Error && err.message.includes('1 MB belge sınırını')) {
          showToast(err.message, 'info');
        }
      });
    }, 1500); // 1.5 seconds debounce
    return () => clearTimeout(timer);
  }, [stages, logs, isOfferAccepted, contractDate, plannedCompletionDate, subcontractors, safeProjectKey, activeLoadedKey, user, matchingSavedProject]);

  // Overall progress calculation (weighted sum of stages)
  const overallProgress = useMemo(() => {
    const weightedSum = stages.reduce((acc, stage) => {
      return acc + (stage.progressPercent * (stage.weightPercent || 1));
    }, 0);
    const totalWeight = stages.reduce((acc, s) => acc + (s.weightPercent || 1), 0);
    return Math.min(100, Math.round(weightedSum / (totalWeight || 100)));
  }, [stages]);

  // Active stage (first stage that is not completed, or last if all completed)
  const currentActiveStage = useMemo(() => {
    return stages.find(s => s.status === 'in_progress') ||
           stages.find(s => s.status === 'delayed') ||
           stages.find(s => s.status === 'not_started') ||
           stages[stages.length - 1];
  }, [stages]);

  // Days remaining calculation
  const remainingDays = useMemo(() => {
    if (!plannedCompletionDate) return 0;
    const target = new Date(plannedCompletionDate).getTime();
    const now = new Date().getTime();
    const diff = Math.ceil((target - now) / (1000 * 60 * 60 * 24));
    return diff > 0 ? diff : 0;
  }, [plannedCompletionDate]);

  // Subcontractor financial summary calculation
  const subcontractorSummary = useMemo(() => {
    let totalContract = 0;
    let totalPaid = 0;
    subcontractors.forEach(sub => {
      totalContract += sub.contractAmount;
      const subPaid = sub.payments.reduce((acc, p) => acc + p.amount, 0);
      totalPaid += subPaid;
    });
    const totalRemaining = totalContract - totalPaid;
    const paymentProgress = totalContract > 0 ? Math.round((totalPaid / totalContract) * 100) : 0;
    return {
      totalContract,
      totalPaid,
      totalRemaining,
      paymentProgress
    };
  }, [subcontractors]);

  // Update Stage Progress
  const handleUpdateStageProgress = (id: string, percent: number) => {
    setStages(prev => prev.map(stage => {
      if (stage.id !== id) return stage;
      const clamped = Math.min(100, Math.max(0, percent));
      let newStatus = stage.status;
      if (clamped === 100) newStatus = 'completed';
      else if (clamped > 0 && newStatus === 'not_started') newStatus = 'in_progress';
      const today = new Date().toISOString().slice(0, 10);
      return {
        ...stage,
        progressPercent: clamped,
        status: newStatus,
        startDateActual: clamped > 0 ? (stage.startDateActual || today) : undefined,
        endDateActual: clamped === 100 ? today : undefined,
      };
    }));
  };

  // Update Stage Status
  const handleUpdateStageStatus = (id: string, status: ConstructionStageStatus) => {
    setStages(prev => prev.map(stage => {
      if (stage.id !== id) return stage;
      let newPercent = stage.progressPercent;
      if (status === 'completed') newPercent = 100;
      else if (status === 'not_started') newPercent = 0;
      else if (status === 'in_progress' && newPercent === 0) newPercent = 25;
      const today = new Date().toISOString().slice(0, 10);
      return {
        ...stage,
        status,
        progressPercent: newPercent,
        startDateActual: status === 'not_started' ? undefined : (stage.startDateActual || today),
        endDateActual: status === 'completed' ? (stage.endDateActual || today) : undefined,
      };
    }));
  };

  // Toggle Stage Subtask
  const handleToggleSubtask = (stageId: string, subTaskId: string) => {
    setStages(prev => prev.map(stage => {
      if (stage.id !== stageId || !stage.subTasks) return stage;
      const updatedSubTasks = stage.subTasks.map(st => 
        st.id === subTaskId ? { ...st, completed: !st.completed } : st
      );
      // Auto compute stage progress from subtasks
      const completedCount = updatedSubTasks.filter(t => t.completed).length;
      const autoPercent = Math.round((completedCount / updatedSubTasks.length) * 100);
      return {
        ...stage,
        subTasks: updatedSubTasks,
        progressPercent: autoPercent,
        status: autoPercent === 100 ? 'completed' : autoPercent > 0 ? 'in_progress' : stage.status,
      };
    }));
  };

  // Add Log Entry
  const handleAddLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLogTitle.trim()) return;

    const newEntry: ConstructionProgressLog = {
      id: 'log_' + Date.now(),
      date: new Date().toISOString().slice(0, 10),
      periodType: newLogPeriodType,
      periodLabel: sanitizeCustomerMessageText(newLogPeriodLabel.trim() || `${newLogPeriodType === 'weekly' ? 'Haftalık' : 'Aylık'} Rapor`),
      title: sanitizeCustomerMessageText(newLogTitle.trim()),
      overallProgress: overallProgress,
      completedWork: sanitizeCustomerMessageText(newLogCompleted.trim()),
      plannedNextWork: sanitizeCustomerMessageText(newLogPlanned.trim()),
      workDaysCount: Number(newLogWorkDays) || 6,
      weatherStatus: newLogWeather.trim(),
      isSharedWithClients: true,
    };

    setLogs([newEntry, ...logs]);
    setIsAddLogOpen(false);

    // Reset fields
    setNewLogTitle('');
    setNewLogPeriodLabel('');
    setNewLogCompleted('');
    setNewLogPlanned('');
  };

  // Delete Log Entry (opens ConfirmModal)
  const handleDeleteLog = (id: string) => {
    const targetLog = logs.find(l => l.id === id);
    setPendingDeleteAction({
      kind: 'log',
      id,
      title: targetLog?.title || 'Şantiye günlüğü kaydı',
    });
  };

  // Add Subcontractor
  const handleAddSubcontractor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim() || !subTrade.trim()) return;

    const newSub: Subcontractor = {
      id: 'sub_' + Date.now(),
      name: subName.trim(),
      trade: subTrade.trim(),
      contactPerson: subContact.trim(),
      phone: subPhone.trim(),
      contractAmount: Number(subContractAmount) || 0,
      contractDate: subContractDate,
      startDate: subStartDate,
      endDatePlanned: subEndDatePlanned,
      progressPercent: Number(subProgress) || 0,
      status: subStatus,
      payments: [],
      notes: subNotes.trim()
    };

    setSubcontractors([...subcontractors, newSub]);
    setIsAddSubOpen(false);

    // Reset fields
    setSubName('');
    setSubTrade('');
    setSubContact('');
    setSubPhone('');
    setSubContractAmount(0);
    setSubNotes('');
    setSubProgress(0);
    setSubStatus('not_started');
  };

  // Delete Subcontractor (opens ConfirmModal)
  const handleDeleteSubcontractor = (id: string) => {
    const targetSub = subcontractors.find(s => s.id === id);
    setPendingDeleteAction({
      kind: 'subcontractor',
      id,
      name: targetSub?.name || 'Taşeron kaydı',
    });
  };

  // Add Subcontractor Payment
  const handleAddPayment = (e: React.FormEvent, subId: string) => {
    e.preventDefault();
    if (payAmount <= 0) return;

    const newPayment: SubcontractorPayment = {
      id: 'p_' + Date.now(),
      date: payDate,
      amount: payAmount,
      paymentType: payType,
      paymentTypeLabel: payType === 'cash' ? 'Kasa Nakit' : payType === 'bank' ? 'Banka Havalesi' : payType === 'check' ? 'Şirket Çeki' : 'Diğer',
      description: payDescription.trim() || 'Hakediş Ödemesi'
    };

    setSubcontractors(prev => prev.map(sub => {
      if (sub.id !== subId) return sub;
      return {
        ...sub,
        payments: [...sub.payments, newPayment]
      };
    }));

    setIsAddPaymentOpen(false);
    // Reset fields
    setPayAmount(0);
    setPayDescription('');
  };

  // Delete Subcontractor Payment (opens ConfirmModal)
  const handleDeletePayment = (subId: string, paymentId: string) => {
    const targetSub = subcontractors.find(s => s.id === subId);
    const targetPay = targetSub?.payments.find(p => p.id === paymentId);
    setPendingDeleteAction({
      kind: 'payment',
      subId,
      paymentId,
      description: targetPay?.description || 'Ödeme kaydı',
    });
  };

  // Execute confirmed deletion from ConfirmModal
  const handleConfirmDelete = () => {
    if (!pendingDeleteAction) return;
    if (pendingDeleteAction.kind === 'log') {
      setLogs(prev => prev.filter(l => l.id !== pendingDeleteAction.id));
      showToast('Şantiye günlüğü kaydı silindi.', 'info');
    } else if (pendingDeleteAction.kind === 'subcontractor') {
      setSubcontractors(prev => prev.filter(s => s.id !== pendingDeleteAction.id));
      if (selectedSubcontractorId === pendingDeleteAction.id) {
        setSelectedSubcontractorId(null);
      }
      showToast(`"${pendingDeleteAction.name}" taşeron kaydı silindi.`, 'info');
    } else if (pendingDeleteAction.kind === 'payment') {
      setSubcontractors(prev => prev.map(sub => {
        if (sub.id !== pendingDeleteAction.subId) return sub;
        return {
          ...sub,
          payments: sub.payments.filter(p => p.id !== pendingDeleteAction.paymentId)
        };
      }));
      showToast('Ödeme kaydı silindi.', 'info');
    } else if (pendingDeleteAction.kind === 'site') {
      if (onDeleteProject) {
        onDeleteProject(pendingDeleteAction.siteKey);
        showToast(`"${pendingDeleteAction.name}" şantiyesi silindi.`, 'info');
      }
    }
    setPendingDeleteAction(null);
  };

  // Execute Reset with either Clean 0% or Demo state
  const handleExecuteReset = (mode: 'clean' | 'demo') => {
    const startDate = new Date();
    const totalDays = totalMonths * 30;

    let nextStages: ConstructionStage[];
    if (mode === 'clean') {
      // 0% - Brand new construction site (all 12 stages at 0%, not_started, clean subtasks)
      nextStages = DEFAULT_STAGE_DEFINITIONS.map((def, idx) => {
        const startDayOffset = Math.floor((idx / DEFAULT_STAGE_DEFINITIONS.length) * totalDays);
        const stageDuration = Math.max(20, Math.floor((def.weightPercent / 100) * totalDays * 1.3));
        const stDate = new Date(startDate.getTime() + startDayOffset * 24 * 60 * 60 * 1000);
        const enDate = new Date(stDate.getTime() + stageDuration * 24 * 60 * 60 * 1000);
        return {
          ...def,
          progressPercent: 0,
          status: 'not_started' as ConstructionStageStatus,
          startDatePlanned: stDate.toISOString().slice(0, 10),
          endDatePlanned: enDate.toISOString().slice(0, 10),
          startDateActual: undefined,
          endDateActual: undefined,
          subTasks: def.subTasks ? def.subTasks.map(t => ({ ...t, completed: false })) : undefined,
        };
      });
    } else {
      // Demo / sample state
      nextStages = DEFAULT_STAGE_DEFINITIONS.map((def, idx) => {
        const startDayOffset = Math.floor((idx / DEFAULT_STAGE_DEFINITIONS.length) * totalDays);
        const stageDuration = Math.max(20, Math.floor((def.weightPercent / 100) * totalDays * 1.3));
        const stDate = new Date(startDate.getTime() + startDayOffset * 24 * 60 * 60 * 1000);
        const enDate = new Date(stDate.getTime() + stageDuration * 24 * 60 * 60 * 1000);
        return {
          ...def,
          startDatePlanned: stDate.toISOString().slice(0, 10),
          endDatePlanned: enDate.toISOString().slice(0, 10),
          startDateActual: def.status !== 'not_started' ? stDate.toISOString().slice(0, 10) : undefined,
          endDateActual: def.status === 'completed' ? enDate.toISOString().slice(0, 10) : undefined,
        };
      });
    }

    setStages(nextStages);
    try {
      localStorage.setItem(safeProjectKey + '_stages', JSON.stringify(nextStages));
    } catch (e) {}

    if (resetLogsOption) {
      setLogs([]);
      try {
        localStorage.setItem(safeProjectKey + '_logs', JSON.stringify([]));
      } catch (e) {}
    }

    setIsResetModalOpen(false);
    showToast(
      mode === 'clean'
        ? 'İnşaat aşamaları başarıyla %0 olarak sıfırlandı. Yeni şantiye takvimi hazır!'
        : 'İnşaat aşamaları örnek demo takvimine güncellendi.'
    );
  };

  // Quick notify for a specific stage from the timeline card
  const handleQuickNotifyStage = (stage: ConstructionStage) => {
    setSelectedStageId(stage.id);
    setPeriodMode('milestone_stage');
    setIsManuallyEdited(false);
    setActiveSubTab('notification');
    showToast(`"${stage.name}" aşaması için bilgilendirme mesajı hazırlandı.`);
  };

  // Create a new concurrent construction site
  const handleCreateNewSite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSiteAddress.trim()) {
      showToast('Lütfen şantiye adresini veya ada/parsel bilgisini girin.', 'info');
      return;
    }

    const cleanName = newSiteName.trim() || newSiteAddress.trim().slice(0, 40);
    const months = Number(newSiteMonths) || 14;
    const baseArea = Number(newSiteBaseArea) || 120;
    const flCount = Number(newSiteFloorCount) || 5;
    const fPerFloor = Number(newSiteFlatsPerFloor) || 2;
    const totalFlats = flCount * fPerFloor;

    const baseNewParams: ProjectParams = {
      ...DEFAULT_PARAMS,
      ...projectBasePrices(profile, latestExchange()),
      projectName: cleanName,
      projectAddress: newSiteAddress.trim(),
      manualMonths: months,
      baseBuildArea: baseArea,
      floorCount: flCount,
      flatsPerFloor: fPerFloor,
      flatCount: totalFlats,
      isOfferAccepted: true,
      proposalStatus: 'active_site',
      flats: Array.from({ length: totalFlats }, (_, i) => ({
        id: i + 1,
        name: `Kat Maliki ${i + 1}`,
        area: Math.round((baseArea * 0.8) / fPerFloor),
        tc: '',
        phone: '',
        downPayment: 0,
        useTransformationCredit: false,
      })),
    };

    const compName = profile.companyName || 'AB YAPI';
    const initialOfferMeta = appendOfferStatusHistory(
      {
        ...baseNewParams,
        offerMeta: buildInitializedOfferMeta(baseNewParams, compName),
      },
      compName,
      'draft',
      'active_site',
      'Yeni şantiye oluşturuldu ve süreç başlatıldı'
    );

    const newParams: ProjectParams = {
      ...baseNewParams,
      offerMeta: initialOfferMeta,
    };

    const calculated = calculateProject(newParams);

    const newSnapshot: SavedProjectData = {
      version: '1.0.0',
      savedAt: new Date().toISOString(),
      projectAddress: newSiteAddress.trim(),
      params: newParams,
      results: calculated,
    };

    // Pre-initialize clean 0% stages in localStorage for this new site
    const newKey =
      'ab_yapi_progress_' +
      resolveProjectProgressKeys({
        projectAddress: newSiteAddress.trim(),
        projectName: cleanName,
      }).primaryKey;
    const startDate = new Date();
    const totalDays = months * 30;
    const startIso = startDate.toISOString().slice(0, 10);
    const targetIso = new Date(startDate.getTime() + totalDays * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const freshStages = DEFAULT_STAGE_DEFINITIONS.map((def, idx) => {
      const startDayOffset = Math.floor((idx / DEFAULT_STAGE_DEFINITIONS.length) * totalDays);
      const stageDuration = Math.max(20, Math.floor((def.weightPercent / 100) * totalDays * 1.3));
      const stDate = new Date(startDate.getTime() + startDayOffset * 24 * 60 * 60 * 1000);
      const enDate = new Date(stDate.getTime() + stageDuration * 24 * 60 * 60 * 1000);
      return {
        ...def,
        progressPercent: 0,
        status: 'not_started' as ConstructionStageStatus,
        startDatePlanned: stDate.toISOString().slice(0, 10),
        endDatePlanned: enDate.toISOString().slice(0, 10),
        startDateActual: undefined,
        endDateActual: undefined,
        subTasks: def.subTasks ? def.subTasks.map(t => ({ ...t, completed: false })) : undefined,
      };
    });

    try {
      localStorage.setItem(newKey + '_stages', JSON.stringify(freshStages));
      localStorage.setItem(newKey + '_logs', JSON.stringify([]));
      localStorage.setItem(newKey + '_subcontractors', JSON.stringify([]));
      localStorage.setItem(newKey + '_offer_accepted', JSON.stringify(true));
      localStorage.setItem(newKey + '_contract_date', startIso);
      localStorage.setItem(newKey + '_target_date', targetIso);
    } catch (e) {}

    if (onAddNewProject) {
      onAddNewProject(newSnapshot);
    } else if (onSelectProject) {
      onSelectProject(newSnapshot);
    }

    setIsNewProjectModalOpen(false);
    setNewSiteName('');
    setNewSiteAddress('');
    showToast(`"${cleanName}" yeni şantiyesi başarıyla oluşturuldu ve yüklendi!`);
  };

  // Multi-Project Portfolio projects list
  const portfolioList = useMemo(() => {
    const currentItem = {
      id: safeProjectKey,
      name: params.projectName || params.projectAddress || 'Mevcut Şantiye',
      address: params.projectAddress || 'Adres Belirtilmedi',
      totalArea: results.totalArea || 0,
      flatCount: results.flatCount || params.flatCount || 0,
      floorCount: params.floorCount || 5,
      overallProgress: overallProgress,
      activeStageName: currentActiveStage?.name || 'Kaba Yapı',
      status: overallProgress === 100 ? ('completed' as const) : overallProgress > 0 ? ('in_progress' as const) : ('preparing' as const),
      remainingDays: remainingDays,
      targetDate: plannedCompletionDate,
      contractDate: contractDate,
      subcontractorCount: subcontractors.length,
      isCurrent: true,
      rawProject: undefined as SavedProjectData | undefined,
    };

    const list: typeof currentItem[] = [currentItem];

    if (savedProjects && savedProjects.length > 0) {
      savedProjects.forEach(sp => {
        const spKeys = resolveProjectProgressKeys({
          projectAddress: sp.projectAddress,
          projectName: sp.params?.projectName,
        });
        const spSlug = spKeys.primaryKey;
        const spKey = 'ab_yapi_progress_' + spSlug;
        if (spKey === safeProjectKey) {
          currentItem.rawProject = sp;
          return;
        }

        let spProgress = 0;
        let spActiveStageName = '1. Proje & Ruhsat';
        try {
          const spStagesStr = getLocalProgressItemByKeys(spKeys.candidateKeys, 'stages');
          if (spStagesStr) {
            const spStages: ConstructionStage[] = JSON.parse(spStagesStr);
            const wSum = spStages.reduce((acc, s) => acc + (s.progressPercent * (s.weightPercent || 1)), 0);
            const tW = spStages.reduce((acc, s) => acc + (s.weightPercent || 1), 0);
            spProgress = Math.min(100, Math.round(wSum / (tW || 100)));
            const activeSt = spStages.find(s => s.status === 'in_progress') || spStages.find(s => s.status === 'not_started') || spStages[0];
            if (activeSt) spActiveStageName = activeSt.name;
          }
        } catch (e) {}

        let spSubsCount = 0;
        try {
          const spSubsStr = getLocalProgressItemByKeys(spKeys.candidateKeys, 'subcontractors');
          if (spSubsStr) {
            spSubsCount = JSON.parse(spSubsStr).length;
          }
        } catch (e) {}

        const targetDate = getLocalProgressItemByKeys(spKeys.candidateKeys, 'target_date') || defaultDates.endDateStr;
        const targetMs = new Date(targetDate).getTime();
        const nowMs = Date.now();
        const remDays = Math.max(0, Math.ceil((targetMs - nowMs) / (1000 * 60 * 60 * 24)));

        list.push({
          id: spKey,
          name: sp.params.projectName || sp.projectAddress,
          address: sp.projectAddress,
          totalArea: sp.results?.totalArea || 0,
          flatCount: sp.results?.flatCount || sp.params?.flatCount || 0,
          floorCount: sp.params?.floorCount || 5,
          overallProgress: spProgress,
          activeStageName: spActiveStageName,
          status: spProgress === 100 ? ('completed' as const) : spProgress > 0 ? ('in_progress' as const) : ('preparing' as const),
          remainingDays: remDays,
          targetDate: targetDate,
          contractDate: (sp.params as any)?.contractDate || new Date().toISOString().slice(0, 10),
          subcontractorCount: spSubsCount,
          isCurrent: false,
          rawProject: sp,
        });
      });
    }

    return list;
  }, [safeProjectKey, params, results, overallProgress, currentActiveStage, remainingDays, plannedCompletionDate, contractDate, subcontractors.length, savedProjects, defaultDates]);

  // Filtered portfolio list
  const filteredPortfolio = useMemo(() => {
    return portfolioList.filter(item => {
      const q = portfolioSearchQuery.toLowerCase().trim();
      const matchesSearch = !q || item.name.toLowerCase().includes(q) || item.address.toLowerCase().includes(q);
      const matchesStatus = portfolioStatusFilter === 'all' || item.status === portfolioStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [portfolioList, portfolioSearchQuery, portfolioStatusFilter]);

  // Aggregate metrics for multiple construction sites
  const portfolioAggregates = useMemo(() => {
    const totalSites = portfolioList.length;
    const totalArea = portfolioList.reduce((acc, s) => acc + (s.totalArea || 0), 0);
    const totalFlats = portfolioList.reduce((acc, s) => acc + (s.flatCount || 0), 0);
    const avgProgress = Math.round(portfolioList.reduce((acc, s) => acc + (s.overallProgress || 0), 0) / (totalSites || 1));
    const totalSubs = portfolioList.reduce((acc, s) => acc + (s.subcontractorCount || 0), 0);
    const inProgressCount = portfolioList.filter(s => s.status === 'in_progress').length;
    const completedCount = portfolioList.filter(s => s.status === 'completed').length;
    const preparingCount = portfolioList.filter(s => s.status === 'preparing').length;
    return {
      totalSites,
      totalArea,
      totalFlats,
      avgProgress,
      totalSubs,
      inProgressCount,
      completedCount,
      preparingCount,
    };
  }, [portfolioList]);

  // Aggregate Category percentages for stage scorecards
  const categoryProgress = useMemo(() => {
    const getCatPct = (cat: string) => {
      const catStages = stages.filter(s => s.category === cat);
      if (catStages.length === 0) return 0;
      const wSum = catStages.reduce((acc, s) => acc + (s.progressPercent * (s.weightPercent || 1)), 0);
      const tW = catStages.reduce((acc, s) => acc + (s.weightPercent || 1), 0);
      return Math.min(100, Math.round(wSum / (tW || 1)));
    };
    return {
      projeRuhsat: getCatPct('proje_ruhsat'),
      kabaYapi: getCatPct('kaba_yapi'),
      tesisatInce: getCatPct('tesisat_ince'),
      teslim: getCatPct('teslim'),
    };
  }, [stages]);

  // Ascii / Unicode Progress Bar Generator for SMS & WhatsApp
  const makeAsciiProgressBar = (pct: number) => {
    const total = 10;
    const filled = Math.min(total, Math.max(0, Math.round((pct / 100) * total)));
    return '▓'.repeat(filled) + '░'.repeat(total - filled);
  };

  // Generate Message Template aligned with construction stages and payment milestones
  const generateMessageContent = () => {
    const compName = profile.companyName || 'AB YAPI';
    const projName = params.projectName || params.projectAddress || 'İstanbul Kentsel Dönüşüm Projemiz';
    const todayStr = new Date().toLocaleDateString('tr-TR', { day: '2-digit', month: 'long', year: 'numeric' });
    const selectedLog = logs.find(l => l.id === selectedLogId) || logs[0];
    const selectedStage = stages.find(s => s.id === selectedStageId) || currentActiveStage;

    // Determine period label & title
    let periodLabel = 'Haftalık İnşaat İlerleme Bülteni';
    let periodIcon = '🏗️';
    let completedText = '';
    let plannedText = '';
    let effectiveProgress = overallProgress;

    if (periodMode === 'active_stage_live') {
      periodLabel = sanitizeCustomerMessageText(`Mevcut Faz Durumu: ${currentActiveStage?.name || 'Kaba Yapı'}`);
      periodIcon = '🏗️';
      effectiveProgress = overallProgress;
      const completedSub = currentActiveStage?.subTasks?.filter(t => t.completed).map(t => `• ${t.title}`).join('\n');
      const pendingSub = currentActiveStage?.subTasks?.filter(t => !t.completed).map(t => `• ${t.title}`).join('\n');
      completedText = completedSub ? `Tamamlanan İmalat Adımları:\n${completedSub}` : (currentActiveStage?.notes || 'İmalatlar devam etmektedir.');
      plannedText = pendingSub ? `Aynı Aşamada Devam Eden / Sıradaki İşler:\n${pendingSub}` : 'Aşama tamamlanmak üzeredir, sonraki faza geçilecektir.';
    } else if (periodMode === 'milestone_stage') {
      periodLabel = sanitizeCustomerMessageText(`Aşama Tamamlandı: ${selectedStage?.name || 'İnşaat Fazı'}`);
      periodIcon = '🎉';
      effectiveProgress = overallProgress;
      const allSub = selectedStage?.subTasks?.map(t => `• ${t.title} (Tamamlandı)`).join('\n');
      completedText = `"${selectedStage?.name}" etabı şantiyemizde Yapı Denetim ve Şantiye Şefliğimiz kontrolünde eksiksiz tamamlanmıştır.\n${allSub || selectedStage?.notes || ''}`;
      plannedText = 'Bir sonraki imalat etabına derhal başlanmış olup şantiye takvimine uygun şekilde hızla ilerlenmektedir.';
    } else if (periodMode === 'stage_payment_call') {
      periodLabel = sanitizeCustomerMessageText(`Hakediş & Ödeme Bilgilendirmesi (${selectedStage?.name || 'Aşama Ödemesi'})`);
      periodIcon = '💳';
      effectiveProgress = overallProgress;
      completedText = `Sözleşmemizin hakediş protokolü uyarınca "${selectedStage?.name}" imalatları başarıyla tamamlanmış olup ilgili aşama hakediş taksiti muaccel hale gelmiştir.\nKat maliklerimizin sözleşmede kararlaştırılan hakediş bedellerini şirket hesabına intikal ettirmesi rica olunur.`;
      plannedText = 'Ödemelerin tamamlanmasının ardından bir sonraki etap imalatlarına aralıksız devam edilecektir.';
    } else if (periodMode === 'full_stage_scorecard') {
      periodLabel = '12 Aşamalı Genel Şantiye Süreç Karnesi';
      periodIcon = '📊';
      effectiveProgress = overallProgress;
      completedText = `Kategori Bazlı Şantiye Fiziki Gerçekleşme:\n` +
        `1️⃣ Proje, Zemin & Ruhsat: %${categoryProgress.projeRuhsat}\n` +
        `2️⃣ Temel, Kaba Yapı & Duvar: %${categoryProgress.kabaYapi}\n` +
        `3️⃣ Tesisat, Mantolama & İnce İşler: %${categoryProgress.tesisatInce}\n` +
        `4️⃣ Asansör, Peyzaj & İskan: %${categoryProgress.teslim}`;
      plannedText = `Mevcut aktif çalışılan aşama: "${currentActiveStage?.name}". İmalatlarımız yürürlükteki Deprem Yönetmeliği standartlarında devam etmektedir.`;
    } else if (periodMode === 'weekly_current') {
      periodLabel = `Haftalık İnşaat Bülteni (${todayStr})`;
      periodIcon = '🏗️';
      completedText = selectedLog?.completedWork || (currentActiveStage ? `"${currentActiveStage.name}" etabında imalatlar devam etmektedir.` : 'Kaba yapı kalıp ve donatı işleri tamamlandı.');
      plannedText = selectedLog?.plannedNextWork || 'Önümüzdeki hafta takvime uygun imalatlara devam edilecektir.';
      effectiveProgress = overallProgress;
    } else if (periodMode === 'monthly_current') {
      const monthName = new Date().toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
      periodLabel = `Aylık İnşaat Faaliyet Raporu (${monthName})`;
      periodIcon = '🏢';
      completedText = selectedLog?.completedWork || 'Aylık hakediş ve imalat programındaki tüm betonarme işleri tamamlanmıştır.';
      plannedText = selectedLog?.plannedNextWork || 'Sonraki ay tesisat altyapı ve duvar örüm imalatlarına geçilecektir.';
      effectiveProgress = overallProgress;
    } else if (periodMode === 'specific_log') {
      periodLabel = sanitizeCustomerMessageText(selectedLog?.periodLabel || 'Şantiye Bülteni');
      periodIcon = '📝';
      completedText = selectedLog?.completedWork || '';
      plannedText = selectedLog?.plannedNextWork || '';
      effectiveProgress = selectedLog?.overallProgress || overallProgress;
    } else if (periodMode === 'custom_period') {
      periodLabel = sanitizeCustomerMessageText(customPeriodTitle || 'Şantiye Özel Duyurusu');
      periodIcon = '📢';
    }

    // Sanitize any potential typos (e.g. 'imaalat' -> 'imalat') in completed & planned texts
    completedText = sanitizeCustomerMessageText(completedText);
    plannedText = sanitizeCustomerMessageText(plannedText);

    // Recipient Greeting
    let greeting = 'Sayın Kat Maliklerimiz,';
    if (recipientType === 'individual' && recipientName.trim()) {
      const flatInfo = selectedFlatId ? ` (Daire ${selectedFlatId})` : '';
      greeting = `Sayın ${recipientName.trim()}${flatInfo},`;
    }

    // 1. WHATSAPP FORMAT (Rich with Emojis & Bold structure)
    if (messageChannel === 'whatsapp') {
      let msg = `${periodIcon} *${compName.toUpperCase()} - ${periodLabel.toUpperCase()}*\n`;
      msg += `📍 *Proje:* ${projName}\n`;
      msg += `📅 *Tarih:* ${todayStr}\n\n`;

      msg += `${greeting}\n`;

      if (periodMode === 'milestone_stage') {
        msg += `Binamızın inşaat yolculuğunda önemli bir dönüm noktasını daha başarıyla tamamladık:\n`;
        msg += `🎯 *${selectedStage?.name}* aşaması tamamlandı!\n\n`;
      } else {
        msg += `Kentsel dönüşüm projemizin seçili dönem saha ilerleme ve şantiye bülteni bilgilerinize sunulmuştur:\n\n`;
      }

      if (includeProgressBar) {
        const bar = makeAsciiProgressBar(effectiveProgress);
        msg += `📊 *Fiziki İlerleme:* [${bar}] *%${effectiveProgress}*\n`;
      }

      if (includeRemainingDays) {
        msg += `⏱️ *Kalan Süre:* ${remainingDays} Gün (Hedef Teslim: ${plannedCompletionDate})\n`;
        msg += `🏗️ *Mevcut Faz:* ${currentActiveStage?.name || 'Kaba Yapı'}\n\n`;
      } else {
        msg += `\n`;
      }

      if (includeCompleted && completedText) {
        msg += `✅ *Tamamlanan İmalatlar:*\n${completedText}\n\n`;
      }

      if (includePlanned && plannedText) {
        msg += `🔜 *Gelecek Dönem Hedefleri:*\n${plannedText}\n\n`;
      }

      if (includeWeather && selectedLog?.weatherStatus) {
        msg += `🌤️ *Şantiye Şartları:* ${selectedLog.weatherStatus} (${selectedLog.workDaysCount || 6} aktif iş günü)\n\n`;
      }

      if (customNote.trim()) {
        msg += `📌 *Özel Şantiye Notu:*\n${customNote.trim()}\n\n`;
      }

      if (includeContact) {
        msg += `Tüm imalatlarımız yürürlükteki Deprem Yönetmeliği ve Yapı Denetim standartlarına uygun olarak sürdürülmektedir.\n\n`;
        msg += `*${compName} Şantiye Yönetimi*\n`;
        if (profile.authorizedPerson) msg += `Yetkili: ${profile.authorizedPerson}\n`;
        if (profile.phone) msg += `📞 İletişim: ${profile.phone}\n`;
        if (profile.website) msg += `🌐 ${profile.website}\n`;
      }

      return sanitizeCustomerMessageText(msg.trim());
    }

    // 2. SMS FORMAT (Concise, character-optimized)
    if (messageChannel === 'sms') {
      let sms = `${compName} - ${projName.slice(0, 30)}: `;
      if (recipientType === 'individual' && recipientName.trim()) {
        sms = `Sn. ${recipientName.trim()}, ${sms}`;
      }
      sms += `${periodLabel}. `;
      if (includeProgressBar) {
        sms += `Ilerleme: %${effectiveProgress}. `;
      }
      if (includeCompleted && completedText) {
        const shortCompleted = completedText.length > 90 ? completedText.slice(0, 87) + '...' : completedText;
        sms += `Yapilan: ${shortCompleted} `;
      }
      if (includeRemainingDays) {
        sms += `Kalan: ${remainingDays} gun (Hedef: ${plannedCompletionDate}). `;
      }
      if (customNote.trim()) {
        sms += `Not: ${customNote.trim()} `;
      }
      if (includeContact && profile.phone) {
        sms += `Bilgi: ${profile.phone}`;
      }
      return sanitizeCustomerMessageText(sms.trim());
    }

    // 3. EMAIL FORMAT (Formal corporate letter)
    if (messageChannel === 'email') {
      let em = `Konu: ${projName} - ${periodLabel}\n\n`;
      em += `${greeting}\n\n`;
      em += `${profile.legalName || compName} olarak yapımını üstlendiğimiz ${projName} adresindeki kentsel dönüşüm projemizin ${periodLabel} özeti aşağıda bilgilerinize sunulmuştur.\n\n`;

      em += `GENEL ŞANTİYE DURUMU:\n`;
      em += `----------------------------------------\n`;
      em += `• Toplam Fiziki Gerçekleşme: %${effectiveProgress}\n`;
      em += `• Aktif Çalışılan Aşama: ${currentActiveStage?.name || 'Kaba Yapı'}\n`;
      em += `• Sözleşme Bitiş & Teslim Tarihi: ${plannedCompletionDate} (${remainingDays} gün kalmıştır)\n`;
      if (includeWeather && selectedLog?.weatherStatus) {
        em += `• Saha Koşulları: ${selectedLog.weatherStatus}\n`;
      }
      em += `\n`;

      if (includeCompleted && completedText) {
        em += `TAMAMLANAN İMALATLAR:\n`;
        em += `${completedText}\n\n`;
      }

      if (includePlanned && plannedText) {
        em += `ÖNÜMÜZDEKİ PERİYOTTA GERÇEKLEŞTİRİLECEK İŞLER:\n`;
        em += `${plannedText}\n\n`;
      }

      if (customNote.trim()) {
        em += `ŞANTİYE VE YÖNETİM DUYURUSU:\n`;
        em += `${customNote.trim()}\n\n`;
      }

      em += `Tüm aşamalar yapı denetim firması ve mühendislerimiz kontrolünde titizlikle sürdürülmektedir. Canlı süreç karnemizi inceleyebilir, her türlü sorunuz için şantiye ofisimiz ile iletişime geçebilirsiniz.\n\n`;
      em += `Saygılarımızla,\n`;
      em += `${profile.legalName || compName}\n`;
      em += `${profile.authorizedPerson || 'Şantiye Yönetimi'} - ${profile.authorizedTitle || 'İnşaat Mühendisi'}\n`;
      em += `Telefon: ${profile.phone || '+90 (212) 585 10 20'}\n`;
      const webUrl = profile.website || (profile.companyName === 'AB YAPI' ? 'https://ab-yapi.com.tr/' : '');
      if (webUrl) {
        em += `Web: ${webUrl}\n`;
      }

      return sanitizeCustomerMessageText(em.trim());
    }

    return '';
  };

  // Automatically update message body whenever parameters change unless user made manual edits
  useEffect(() => {
    if (!isManuallyEdited) {
      const generated = generateMessageContent();
      setMessageBody(generated);
    }
  }, [
    periodMode,
    selectedLogId,
    selectedStageId,
    customPeriodTitle,
    customNote,
    messageChannel,
    includeProgressBar,
    includeRemainingDays,
    includeCompleted,
    includePlanned,
    includeWeather,
    includeContact,
    recipientType,
    recipientName,
    overallProgress,
    remainingDays,
    plannedCompletionDate,
    params.projectAddress,
    profile.companyName,
    isManuallyEdited
  ]);

  // Record a sent notification in history
  const recordNotificationSent = (channel: 'whatsapp' | 'sms' | 'email', text: string) => {
    const periodLabel = periodMode === 'weekly_current' ? 'Haftalık Bülten' :
      periodMode === 'monthly_current' ? 'Aylık Rapor' :
      periodMode === 'specific_log' ? 'Şantiye Günlüğü' :
      periodMode === 'milestone_stage' ? 'Aşama Müjdesi' : 'Özel Bildirim';

    const recLabel = recipientType === 'all'
      ? 'Tüm Kat Malikleri (Grup)'
      : (recipientName ? `${recipientName} (${recipientPhone || 'Telefon yok'})` : 'Bireysel Malik');

    const newHistoryItem = {
      id: 'notif_' + Date.now(),
      timestamp: new Date().toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
      channel,
      periodLabel,
      recipientLabel: recLabel,
      text,
    };

    setNotificationHistory(prev => [newHistoryItem, ...prev.slice(0, 19)]);
  };

  // Safe clipboard helper with execCommand fallback for iframe environments
  const copyTextSafely = async (rawText: string): Promise<boolean> => {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(rawText);
        return true;
      } catch {
        // Fallback below
      }
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = rawText;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  };

  // Copy to clipboard
  const handleCopyMessage = async () => {
    const cleanText = sanitizeCustomerMessageText(messageBody);
    if (cleanText !== messageBody) {
      setMessageBody(cleanText);
    }
    const ok = await copyTextSafely(cleanText);
    if (ok) {
      setCopySuccess(true);
      recordNotificationSent(messageChannel, cleanText);
      setTimeout(() => setCopySuccess(false), 2500);
    } else {
      showToast('Pano kopyalama izni alınamadı. Metni manuel kopyalayabilirsiniz.', 'info');
    }
  };

  // Declarative WhatsApp URL (avoids iframe-restricted window.open)
  const whatsAppShareUrl = useMemo(() => {
    const cleanText = sanitizeCustomerMessageText(messageBody);
    const text = encodeURIComponent(cleanText);
    const cleanPhone = recipientPhone ? recipientPhone.replace(/[^0-9]/g, '') : '';
    return cleanPhone
      ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${text}`
      : `https://api.whatsapp.com/send?text=${text}`;
  }, [messageBody, recipientPhone]);

  const handleWhatsAppLinkClick = () => {
    const cleanText = sanitizeCustomerMessageText(messageBody);
    if (cleanText !== messageBody) {
      setMessageBody(cleanText);
    }
    recordNotificationSent('whatsapp', cleanText);
  };

  // Send SMS
  const handleSendSMS = () => {
    const cleanText = sanitizeCustomerMessageText(messageBody);
    if (cleanText !== messageBody) {
      setMessageBody(cleanText);
    }
    const text = encodeURIComponent(cleanText);
    const cleanPhone = recipientPhone ? recipientPhone.replace(/[^0-9]/g, '') : '';
    const url = cleanPhone ? `sms:${cleanPhone}?body=${text}` : `sms:?body=${text}`;
    window.location.href = url;
    recordNotificationSent('sms', cleanText);
  };

  // Send Email
  const handleSendEmail = () => {
    const cleanText = sanitizeCustomerMessageText(messageBody);
    if (cleanText !== messageBody) {
      setMessageBody(cleanText);
    }
    const subject = encodeURIComponent(`${params.projectAddress || 'Projemiz'} İnşaat İlerleme Raporu`);
    const body = encodeURIComponent(cleanText);
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
    recordNotificationSent('email', cleanText);
  };

  // Native Web Share API
  const handleNativeShare = async () => {
    const cleanText = sanitizeCustomerMessageText(messageBody);
    if (cleanText !== messageBody) {
      setMessageBody(cleanText);
    }
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${params.projectAddress || 'Projemiz'} İnşaat İlerleme Raporu`,
          text: cleanText,
        });
        setShareSuccess(true);
        recordNotificationSent(messageChannel, cleanText);
        setTimeout(() => setShareSuccess(false), 2500);
      } catch (e) {
        // User cancelled share
      }
    } else {
      handleCopyMessage();
    }
  };

  // Canonical A4 HTML for Preview, Print, and PDF (identical across all 3 outputs)
  const generateProgressReportHtml = () => {
    const docTitle = 'Resmî Şantiye Durum Raporu';
    if (printDocRef.current) {
      return cloneElementToStandaloneHtml(printDocRef.current, docTitle);
    }

    const safeComp = escapeHtml(profile.companyName || 'AB YAPI');
    const safeSlogan = escapeHtml(profile.slogan || 'Güvene Yükselen Yapılar');
    const safeCompAddr = escapeHtml(profile.address || 'Kocamustafapaşa Mah. Fatih / İSTANBUL');
    const safePhone = escapeHtml(profile.phone || '+90 (212) 585 10 20');
    const safeProjAddr = escapeHtml(params.projectAddress || 'İstanbul Kentsel Dönüşüm Projesi');
    const safeProposalNo = escapeHtml(proposalNumber);
    const safeDate = escapeHtml(
      new Date().toLocaleDateString('tr-TR', { day: '2-digit', month: 'long', year: 'numeric' })
    );
    const logoSrc = profile.logoBase64 ? escapeHtml(profile.logoBase64) : '';
    const stampSrc = profile.stampBase64 || profile.stampUrl ? escapeHtml(profile.stampBase64 || profile.stampUrl || '') : '';

    const stageRowsHtml = stages
      .map((stage) => {
        const statusText =
          stage.status === 'completed'
            ? 'Tamamlandı'
            : stage.status === 'in_progress'
            ? 'Devam Ediyor'
            : 'Planlandı';
        const statusStyle =
          stage.status === 'completed'
            ? 'background:#dcfce7;color:#166534;'
            : stage.status === 'in_progress'
            ? 'background:#fef3c7;color:#92400e;'
            : 'background:#f1f5f9;color:#475569;';
        return `<tr>
          <td style="padding:7px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${escapeHtml(stage.name)}</td>
          <td style="padding:7px;border-bottom:1px solid #e2e8f0;color:#475569;">${escapeHtml(stage.responsible)}</td>
          <td style="padding:7px;border-bottom:1px solid #e2e8f0;text-align:center;font-family:monospace;font-weight:700;">%${stage.weightPercent}</td>
          <td style="padding:7px;border-bottom:1px solid #e2e8f0;text-align:center;"><span style="padding:2px 6px;border-radius:4px;font-size:10px;font-weight:700;${statusStyle}">${statusText}</span></td>
          <td style="padding:7px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:800;font-variant-numeric:tabular-nums;">%${stage.progressPercent}</td>
        </tr>`;
      })
      .join('');

    const latestLogHtml = logs[0]
      ? `<section data-print-section="latest_log" data-print-label="Son Şantiye Günlüğü Özeti" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;margin-top:16px;">
          <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:#4338ca;margin-bottom:6px;">
            Son Şantiye Raporu Özeti (${escapeHtml(logs[0].periodLabel)} • ${escapeHtml(logs[0].date)})
          </div>
          <p style="margin:0 0 6px;color:#334155;font-size:11.5px;">${escapeHtml(logs[0].completedWork)}</p>
          <p style="margin:0;color:#64748b;font-size:11px;border-top:1px solid #e2e8f0;padding-top:6px;"><strong>Sıradaki Adım:</strong> ${escapeHtml(logs[0].plannedNextWork)}</p>
        </section>`
      : '';

    return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <title>${safeComp} - ${docTitle}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; font-size: 12px; line-height: 1.5; margin: 0; padding: 16px; background: #ffffff; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { text-align: left; font-size: 10px; text-transform: uppercase; color: #64748b; border-bottom: 2px solid #cbd5e1; padding: 7px; }
  </style>
</head>
<body>
  <section data-print-section="header" data-print-label="Firma Anteti ve Rapor Künyesi" data-print-required="true" style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:14px;margin-bottom:18px;">
    <div>
      ${logoSrc ? `<img src="${logoSrc}" alt="${safeComp}" style="max-height:46px;max-width:140px;object-fit:contain;margin-bottom:4px;" />` : `<div style="font-size:16px;font-weight:900;color:#0f172a;">${safeComp}</div>`}
      <div style="font-size:10px;font-weight:700;letter-spacing:1px;color:#4f46e5;text-transform:uppercase;">${safeSlogan}</div>
      <div style="font-size:10px;color:#64748b;margin-top:2px;">${safeCompAddr} • ${safePhone}</div>
    </div>
    <div style="text-align:right;">
      <div style="display:inline-block;background:#0f172a;color:#ffffff;font-size:10px;font-weight:800;padding:4px 10px;border-radius:6px;text-transform:uppercase;">Resmî Şantiye Durum Raporu</div>
      <div style="font-size:11px;font-weight:700;margin-top:6px;">Rapor Tarihi: ${safeDate}</div>
      <div style="font-size:10px;color:#64748b;font-family:monospace;">Ref: RAPOR-${new Date().getFullYear()}-${params.flatCount || 10}</div>
    </div>
  </section>

  <section data-print-section="project_summary" data-print-label="Proje Özeti ve Fiziki İlerleme" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin-bottom:18px;">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
      <div>
        <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;">Proje Adresi &amp; İmar</div>
        <div style="font-size:15px;font-weight:800;color:#0f172a;">${safeProjAddr}</div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;">Toplam Fiziki Gerçekleşme</div>
        <div style="font-size:22px;font-weight:900;color:#4f46e5;font-variant-numeric:tabular-nums;">%${overallProgress}</div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;border-top:1px solid #e2e8f0;padding-top:10px;font-size:11px;">
      <div><span style="color:#64748b;font-size:10px;display:block;">Kat Adedi</span><strong>${params.floorCount} Kat</strong></div>
      <div><span style="color:#64748b;font-size:10px;display:block;">Bağımsız Bölüm</span><strong>${params.flatCount} Daire</strong></div>
      <div><span style="color:#64748b;font-size:10px;display:block;">Sözleşme Tarihi</span><strong>${escapeHtml(contractDate)}</strong></div>
      <div><span style="color:#64748b;font-size:10px;display:block;">Hedef Teslim</span><strong>${escapeHtml(plannedCompletionDate)}</strong></div>
    </div>
    <div style="border-top:1px solid #e2e8f0;margin-top:10px;padding-top:8px;font-size:11px;">
      <span style="color:#64748b;font-size:10px;font-weight:700;text-transform:uppercase;">Teklif Numarası:</span>
      <strong style="font-family:monospace;color:#4338ca;margin-left:4px;">${safeProposalNo}</strong>
      ${params.customContractNotes?.trim() ? `<div style="margin-top:4px;color:#334155;"><strong>Sözleşme Özel Notları:</strong> ${escapeHtml(params.customContractNotes.trim())}</div>` : ''}
    </div>
  </section>

  <section data-print-section="stages_table" data-print-label="İnşaat Aşamaları ve Gerçekleşme Tablosu">
    <h3 style="font-size:11.5px;font-weight:800;text-transform:uppercase;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin:0 0 8px;">İnşaat Aşamaları ve Gerçekleşme Oranları</h3>
    <table>
      <thead>
        <tr>
          <th>No &amp; İmalat Aşaması</th>
          <th>Sorumlu</th>
          <th style="text-align:center;">Ağırlık</th>
          <th style="text-align:center;">Durum</th>
          <th style="text-align:right;">Tamamlanma</th>
        </tr>
      </thead>
      <tbody>${stageRowsHtml}</tbody>
    </table>
  </section>

  ${latestLogHtml}

  <section data-print-section="signatures" data-print-label="Yetkili Onay ve İmza Bloğu" style="margin-top:24px;padding-top:16px;border-top:2px solid #cbd5e1;display:grid;grid-template-columns:1fr 1fr;gap:24px;font-size:11px;">
    <div>
      <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;">Yapı Denetim &amp; İSG Sorumlusu</div>
      <div style="font-weight:700;margin-top:2px;">Teknik Kontrolör</div>
      <div style="font-size:10px;color:#64748b;">İnşaat Ruhsatı &amp; Şantiye Denetimi</div>
      <div style="height:40px;border-bottom:1px dashed #cbd5e1;margin:8px 0 4px;"></div>
      <div style="font-size:9.5px;color:#64748b;">İmza / Tarih</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;">Yüklenici Firma Yetkilisi</div>
      <div style="font-weight:700;margin-top:2px;">${escapeHtml(profile.authorizedPerson || 'Müh. Alpaslan Beyoğlu')}</div>
      <div style="font-size:10px;color:#64748b;">${escapeHtml(profile.authorizedTitle || 'Genel Müdür / İnşaat Mühendisi')}</div>
      <div style="height:40px;border-bottom:1px dashed #cbd5e1;margin:8px 0 4px;display:flex;justify-content:flex-end;align-items:center;">
        ${stampSrc ? `<img src="${stampSrc}" alt="Firma kaşesi" style="height:34px;object-fit:contain;" />` : ''}
      </div>
      <div style="font-size:9.5px;color:#64748b;">Kaşe / Islak İmza</div>
    </div>
  </section>
</body>
</html>`;
  };

  const handlePrintProgressReport = (filteredHtml?: string) => {
    const html = filteredHtml ?? generateProgressReportHtml();
    const safeComp = (profile.companyName || 'AB_YAPI').replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g, '_');
    printHtmlContent(html, `${safeComp}_Santiye_Durum_Raporu_${params.projectAddress || 'Proje'}`);
  };

  const handleExportProgressPdf = async (filteredHtml?: string) => {
    const html = filteredHtml ?? generateProgressReportHtml();
    const safeComp = (profile.companyName || 'AB_YAPI').replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g, '_');
    const safeAddr = (params.projectAddress || 'Proje').replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g, '_').slice(0, 25);
    const fileName = `${safeComp}_Santiye_Durum_Raporu_${safeAddr}_${new Date().toISOString().slice(0, 10)}.pdf`;
    await exportHtmlToPdf(html, fileName);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <section aria-label="Şantiye özeti" className="rounded-xl border border-slate-200 bg-white p-4 print:hidden">
        <dl className="mb-4 grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-slate-600">İlerleme</dt><dd className="font-bold text-slate-900">%{overallProgress}</dd></div>
          <div><dt className="text-slate-600">Sıradaki iş</dt><dd className="font-bold text-slate-900">{overallProgress === 100 ? 'Tamamlandı' : currentActiveStage?.name || 'Planlanmadı'}</dd></div>
          <div><dt className="text-slate-600">Hedef teslim</dt><dd className="font-bold text-slate-900">{plannedCompletionDate ? plannedCompletionDate.split('-').reverse().join('.') : 'Belirlenmedi'}</dd></div>
        </dl>
      <nav aria-label="Şantiye bölümleri" className="flex flex-wrap gap-2 print:hidden">
        {([
          ['timeline', 'İş Programı'],
          ['logs', 'Şantiye Günlüğü'],
          ['subcontractors', 'Taşeronlar ve Ödemeler'],
          ['portfolio', 'Tüm Şantiyeler'],
          ['notification', 'Müşteri Bildirimi'],
          ['report', 'A4 Rapor'],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={activeSubTab === id}
            onClick={() => setActiveSubTab(id)}
            className={`min-h-11 rounded-lg border px-3 text-xs font-semibold ${activeSubTab === id
              ? 'border-indigo-600 bg-indigo-600 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
            {label}
          </button>
        ))}
      </nav>

      </section>
      {/* TOAST FEEDBACK */}
      {toastNotification && (
        <div className={`p-4 rounded-2xl border flex items-center justify-between text-xs font-bold transition-all shadow-md animate-fade-in print:hidden ${
          toastNotification.type === 'success' ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-indigo-600 text-white border-indigo-700'
        }`}>
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{toastNotification.text}</span>
          </div>
          <button type="button" onClick={() => setToastNotification(null)} aria-label="Bildirimi kapat" className={`text-white/80 hover:text-white font-black text-sm px-1.5 rounded ${focusRingClass}`}>&times;</button>
        </div>
      )}



      {/* TOP HEADER & ACTION CONTROLS */}
      <div className={`${cardBg} rounded-3xl border p-6 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 print:hidden`}>
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-black bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase tracking-wider">
              <HardHat className="w-3.5 h-3.5" />
              İnşaat Süreç & İlerleme Portalı
            </span>
            {isOfferAccepted ? (
              <button
                type="button"
                disabled={isClientMode}
                onClick={() => setIsOfferAccepted(false)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 transition-all ${focusRingClass} ${
                  !isClientMode ? 'hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 cursor-pointer' : ''
                }`}
                title={!isClientMode ? "Teklif durumunu 'Değerlendirmede' olarak değiştirmek için tıklayın" : undefined}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Teklif Kabul Edildi (İnşaat Fazı)
              </button>
            ) : (
              <button
                type="button"
                disabled={isClientMode}
                onClick={() => setIsOfferAccepted(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 transition-all ${focusRingClass} ${
                  !isClientMode ? 'hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 cursor-pointer' : ''
                }`}
                title={!isClientMode ? "Teklif durumunu 'Kabul Edildi' olarak değiştirmek için tıklayın" : undefined}
              >
                <Clock className="w-3.5 h-3.5" />
                Teklif Değerlendirme Aşamasında
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200 tabular-nums">
              <FileText className="w-3.5 h-3.5 text-indigo-600" />
              Teklif No: {proposalNumber}
            </span>
            <span className="text-xs text-slate-400 font-medium">
              Sözleşme Süresi: {totalMonths} Ay ({totalMonths * 30} Gün)
            </span>
          </div>

          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
            {params.projectAddress || 'Proje Süreç Takibi'}
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Teklif kabulü sonrası 12 resmî imalat aşamasının, haftalık şantiye bültenlerinin ve hak sahipleri bilgilendirme süreçlerinin canlı takip platformu.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => setIsClientMode(!isClientMode)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              isClientMode
                ? 'bg-indigo-600 text-white border-indigo-700 shadow-md shadow-indigo-600/20'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {isClientMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            <span>{isClientMode ? 'Yönetici Moduna Dön' : 'Müşteri Canlı Modu'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveSubTab('notification');
              // scroll into view
            }}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Müşterilere Mesaj Gönder</span>
          </button>

          <PrintAndPdfButtons
            onExportPdf={handleExportProgressPdf}
            onPrint={handlePrintProgressReport}
            getHtmlContent={generateProgressReportHtml}
            documentTitle="Resmî Şantiye Durum Raporu"
            theme={theme}
          />
        </div>
      </div>

      {/* OVERALL METRICS BANNER */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Overall Progress */}
        <div className={`${cardBg} rounded-2xl border p-5 shadow-xs flex flex-col justify-between relative overflow-hidden`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Fiziki İlerleme</span>
            <span className="p-2 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="my-2">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-slate-900 tabular-nums">%{overallProgress}</span>
              <span className="text-xs font-bold text-emerald-600">
                {overallProgress >= 100 ? 'Teslime Hazır' : 'Faal Şantiye'}
              </span>
            </div>
            {/* Progress bar */}
            <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden mt-3 border border-slate-200">
              <div
                className="bg-indigo-600 h-full rounded-full transition-all duration-500 ease-out"
                style={{ width: `${overallProgress}%` }}
              />
            </div>
          </div>
          <div className="text-[10px] text-slate-500 flex justify-between">
            <span>12 Aşamadan Ağırlıklı</span>
            <span>Hedef: %100</span>
          </div>
        </div>

        {/* Metric 2: Active Stage */}
        <div className={`${cardBg} rounded-2xl border p-5 shadow-xs flex flex-col justify-between`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Aktif İmalat Fazı</span>
            <span className="p-2 rounded-xl bg-amber-50 text-amber-600 border border-amber-100">
              <Activity className="w-4 h-4" />
            </span>
          </div>
          <div className="my-2">
            <h4 className="text-sm font-extrabold text-slate-900 line-clamp-2 leading-snug">
              {currentActiveStage?.name || 'Temel & Bodrum'}
            </h4>
            <div className="mt-2 flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-600 tabular-nums">
                Aşama İlerlemesi: %{currentActiveStage?.progressPercent || 0}
              </span>
            </div>
          </div>
          <div className="text-[10px] text-slate-500 flex items-center gap-1">
            <span>Sorumlu:</span>
            <span className="font-semibold text-slate-700 truncate">{currentActiveStage?.responsible}</span>
          </div>
        </div>

        {/* Metric 3: Target Completion & Remaining Days */}
        <div className={`${cardBg} rounded-2xl border p-5 shadow-xs flex flex-col justify-between`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Kalan Süre & Hedef</span>
            <span className="p-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-100">
              <Calendar className="w-4 h-4" />
            </span>
          </div>
          <div className="my-2">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-slate-900 tabular-nums">{remainingDays}</span>
              <span className="text-xs font-bold text-slate-500">Gün Kaldı</span>
            </div>
            <p className="text-xs text-slate-600 font-semibold mt-1">
              Teslim: {new Date(plannedCompletionDate).toLocaleDateString('tr-TR', { day: '2-digit', month: 'long', year: 'numeric' })}
            </p>
          </div>
          <div className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
            <Check className="w-3 h-3" />
            <span>Resmî Takvime Tam Uyumlu</span>
          </div>
        </div>

        {/* Metric 4: Stage Completion Ratio */}
        <div className={`${cardBg} rounded-2xl border p-5 shadow-xs flex flex-col justify-between`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Aşama Durumu</span>
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="my-2">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-slate-900 tabular-nums">
                {stages.filter(s => s.status === 'completed').length} / {stages.length}
              </span>
              <span className="text-xs font-bold text-slate-500">Tamamlandı</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {stages.filter(s => s.status === 'in_progress').length} Devam Ediyor &bull; {stages.filter(s => s.status === 'not_started').length} Planlandı
            </p>
          </div>
          <div className="text-[10px] text-slate-500 flex items-center justify-between">
            <span>Bölüm: {results.unitBreakdown?.shortLabel || `${params.flatCount} Adet`}</span>
            <span>Kat: {results.floorStructure?.shortLabel || `${params.floorCount} Kat`}</span>
          </div>
        </div>
      </div>

      {/* Y-8: TEKLİF NUMARASI VE ÖZEL SÖZLEŞME ŞARTLARI / NOTLARI ÖZET ŞERİDİ */}
      <div className={`${cardBg} rounded-2xl border p-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs`}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono font-bold">
            <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span>Teklif No: {proposalNumber}</span>
          </div>
          <div className="text-slate-600 font-medium">
            <span className="font-bold text-slate-800">Sözleşme Özel Şartları / Notları: </span>
            <span className="text-slate-700">
              {params.customContractNotes && params.customContractNotes.trim()
                ? params.customContractNotes.trim()
                : 'Özel sözleşme notu belirtilmedi (Standart teknik ve idari şartname hükümleri geçerlidir).'}
            </span>
          </div>
        </div>
        {onNavigateToContract && (
          <button
            type="button"
            onClick={onNavigateToContract}
            className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline shrink-0 cursor-pointer"
          >
            Sözleşme Metnini Gör →
          </button>
        )}
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 0. SUB-TAB: MULTI-PROJECT PORTFOLIO DASHBOARD                 */}
      {/* ------------------------------------------------------------- */}
      {activeSubTab === 'portfolio' && (
        <div className="space-y-6">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-6 shadow-xl border border-indigo-900/40 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-indigo-500/30 text-indigo-300 border border-indigo-500/40">
                  Çoklu Şantiye & Portföy Portalı
                </span>
                <span className="text-xs text-slate-400 font-medium tabular-nums">
                  {portfolioList.length} Şantiye Kayıtlı
                </span>
              </div>
              <h3 className="text-xl font-extrabold text-white tracking-tight">
                Eşzamanlı İnşaat Süreçleri ve Şantiye Portföyü
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Aynı anda birden fazla inşaat ve kentsel dönüşüm projesini başlatın, her şantiyenin 12 aşamasını bağımsız yönetin, kat maliklerine projeye özel bildirimler gönderin.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsNewProjectModalOpen(true)}
              className={`flex items-center gap-2 px-5 py-3 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white rounded-2xl text-xs font-black shadow-lg shadow-indigo-600/30 transition-all cursor-pointer shrink-0 ${focusRingClass}`}
            >
              <PlusCircle className="w-4 h-4" />
              <span>Yeni Şantiye Başlat</span>
            </button>
          </div>

          {/* BENTO STATS CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1">
              <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">
                Aktif Şantiye Sayısı
              </span>
              <div className="text-2xl font-black font-mono tabular-nums text-slate-900 tracking-tight">
                {portfolioAggregates.totalSites} <span className="text-xs font-bold text-slate-500">Proje</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 tabular-nums">
                <span className="text-emerald-600 font-bold">{portfolioAggregates.inProgressCount} Devam Eden</span>
                <span>&bull;</span>
                <span className="text-slate-400">{portfolioAggregates.completedCount} Tamamlandı</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1">
              <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">
                Toplam İnşaat Alanı
              </span>
              <div className="text-2xl font-black font-mono tabular-nums text-slate-900 tracking-tight">
                {portfolioAggregates.totalArea.toLocaleString('tr-TR')} <span className="text-xs font-bold text-slate-500">m²</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Portföydeki tüm şantiyelerin toplam inşaat sahası
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1">
              <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">
                Bağımsız Bölüm Hacmi
              </span>
              <div className="text-2xl font-black font-mono tabular-nums text-slate-900 tracking-tight">
                {portfolioAggregates.totalFlats} <span className="text-xs font-bold text-slate-500">Daire / Bölüm</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Hak sahiplerine teslim edilecek toplam daire sayısı
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">
                  Ortalama Fiziki İlerleme
                </span>
                <div className="text-2xl font-black font-mono tabular-nums text-indigo-600 tracking-tight">
                  %{portfolioAggregates.avgProgress}
                </div>
              </div>
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden mt-1 border border-slate-200">
                <div
                  className="bg-indigo-600 h-full rounded-full transition-all duration-500"
                  style={{ width: `${portfolioAggregates.avgProgress}%` }}
                />
              </div>
            </div>
          </div>

          {/* SEARCH & STATUS FILTER */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 bg-white border border-slate-200 rounded-2xl shadow-xs">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={portfolioSearchQuery}
                onChange={(e) => setPortfolioSearchQuery(e.target.value)}
                aria-label="Şantiye ara"
                placeholder="Şantiye adı, adres veya ada/parsel ara..."
                className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 placeholder:text-slate-400"
              />
              {portfolioSearchQuery && (
                <button
                  type="button"
                  onClick={() => setPortfolioSearchQuery('')}
                  aria-label="Şantiye aramasını temizle"
                  className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer ${focusRingClass}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0 scrollbar-none">
              {[
                { id: 'all', label: `Tüm Şantiyeler (${portfolioList.length})` },
                { id: 'in_progress', label: `Devam Eden (${portfolioAggregates.inProgressCount})` },
                { id: 'preparing', label: `Hazırlık / Ruhsat (${portfolioAggregates.preparingCount})` },
                { id: 'completed', label: `Tamamlanan (${portfolioAggregates.completedCount})` },
              ].map((filter) => {
                const isActive = portfolioStatusFilter === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setPortfolioStatusFilter(filter.id as any)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    }`}
                  >
                    {filter.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* SITES GRID */}
          {filteredPortfolio.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 p-12 text-center text-xs space-y-3 bg-white text-slate-500">
              <Building2 className="w-10 h-10 text-slate-400 mx-auto" />
              <h4 className="text-sm font-bold text-slate-800">Filtre kriterlerine uygun şantiye bulunamadı.</h4>
              <p className="text-slate-400 max-w-sm mx-auto">
                Arama terimini değiştirebilir veya yeni bir inşaat projesi başlatabilirsiniz.
              </p>
              <button
                type="button"
                onClick={() => setIsNewProjectModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 shadow-sm cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Yeni Şantiye Ekle</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredPortfolio.map((site) => {
                const isCurrent = site.isCurrent;

                return (
                  <div
                    key={site.id}
                    className={`rounded-3xl border p-5 shadow-xs transition-all duration-200 flex flex-col justify-between space-y-4 relative ${
                      isCurrent
                        ? 'bg-indigo-50/20 border-indigo-500 ring-2 ring-indigo-500/20 shadow-md'
                        : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-md'
                    }`}
                  >
                    {/* Header line */}
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        {isCurrent ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider bg-indigo-600 text-white shadow-xs">
                            Aktif Yönetilen Şantiye
                          </span>
                        ) : (
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider border ${
                            site.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : site.status === 'in_progress'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}>
                            {site.status === 'completed' ? 'Tamamlandı' : site.status === 'in_progress' ? 'Devam Ediyor' : 'Hazırlık Fazı'}
                          </span>
                        )}

                        <span className="text-[11px] font-mono tabular-nums font-bold text-slate-400">
                          {site.remainingDays > 0 ? `${site.remainingDays} Gün Kaldı` : 'Süre Doldu'}
                        </span>
                      </div>

                      <div>
                        <h4 className="text-base font-extrabold text-slate-900 leading-snug line-clamp-1">
                          {site.name}
                        </h4>
                        <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                          {site.address}
                        </p>
                      </div>
                    </div>

                    {/* Progress Bar & Current Phase */}
                    <div className="space-y-2 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500 font-semibold">Fiziki Gerçekleşme</span>
                        <span className="font-mono tabular-nums font-black text-slate-900">%{site.overallProgress}</span>
                      </div>
                      <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            site.overallProgress === 100 ? 'bg-emerald-600' : 'bg-indigo-600'
                          }`}
                          style={{ width: `${site.overallProgress}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/60 text-slate-600">
                        <span className="truncate max-w-[180px]">
                          <b>Mevcut Faz:</b> {site.activeStageName}
                        </span>
                        <span><b>Hedef:</b> {site.targetDate}</span>
                      </div>
                    </div>

                    {/* Quick Specs */}
                    <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
                      <div className="bg-slate-50/70 p-2 rounded-xl border border-slate-100">
                        <span className="text-[10px] text-slate-400 font-bold block">Alan</span>
                        <span className="font-bold text-slate-800">{site.totalArea} m²</span>
                      </div>
                      <div className="bg-slate-50/70 p-2 rounded-xl border border-slate-100">
                        <span className="text-[10px] text-slate-400 font-bold block">Daire</span>
                        <span className="font-bold text-slate-800">{site.flatCount} Adet</span>
                      </div>
                      <div className="bg-slate-50/70 p-2 rounded-xl border border-slate-100">
                        <span className="text-[10px] text-slate-400 font-bold block">Taşeron</span>
                        <span className="font-bold text-slate-800">{site.subcontractorCount} Ekip</span>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      {!isCurrent ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (site.rawProject && onSelectProject) {
                              onSelectProject(site.rawProject);
                              showToast(`"${site.name}" şantiyesine geçildi.`);
                            }
                          }}
                          className={`w-full py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white rounded-xl text-xs font-black shadow-md shadow-indigo-600/20 transition-all cursor-pointer flex items-center justify-center gap-1.5 ${focusRingClass}`}
                        >
                          <Building className="w-3.5 h-3.5" />
                          <span>Bu Şantiyeye Geç & Yönet</span>
                        </button>
                      ) : (
                        <div className="w-full py-2 px-3 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-black flex items-center justify-center gap-1.5">
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Mevcut Şantiye Seçili</span>
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isCurrent && site.rawProject && onSelectProject) {
                              onSelectProject(site.rawProject);
                            }
                            setActiveSubTab('timeline');
                          }}
                          className={`py-1.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition text-center cursor-pointer ${focusRingClass}`}
                          title="12 Aşamalı Süreç Takvimini Aç"
                        >
                          Aşamalar
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (!isCurrent && site.rawProject && onSelectProject) {
                              onSelectProject(site.rawProject);
                            }
                            setActiveSubTab('notification');
                          }}
                          className={`py-1.5 px-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg text-[11px] font-bold transition text-center cursor-pointer ${focusRingClass}`}
                          title="Kat Maliklerine Bildirim Gönder"
                        >
                          Malik Bildir
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (!isCurrent && site.rawProject && onSelectProject) {
                              onSelectProject(site.rawProject);
                            }
                            setActiveSubTab('report');
                          }}
                          className={`py-1.5 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition text-center cursor-pointer ${focusRingClass}`}
                          title="Resmî A4 Durum Raporunu Aç"
                        >
                          A4 Rapor
                        </button>
                      </div>

                      {/* Delete project button if not current */}
                      {!isCurrent && onDeleteProject && (
                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setPendingDeleteAction({
                                kind: 'site',
                                siteKey: site.rawProject?.projectAddress || site.address || site.id,
                                name: site.name,
                              });
                            }}
                            aria-label={`${site.name} şantiyesini sil`}
                            className={`text-[10px] font-bold text-rose-500 hover:text-rose-700 flex items-center gap-1 cursor-pointer px-1.5 py-0.5 rounded ${focusRingClass}`}
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Şantiyeyi Sil</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick CTA Footer */}
          <div className="bg-slate-50 border border-slate-200 rounded-3xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-indigo-600 text-white shrink-0">
                <FolderPlus className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  Yeni Bir Şantiye Daha Mı Başlatmak İstiyorsunuz?
                </h4>
                <p className="text-xs text-slate-500">
                  Her şantiye için ayrı ayrı 12 aşama ilerlemesi, alt görevler, hak sahipleri bildirimleri ve taşeron hakedişleri tutulur.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsNewProjectModalOpen(true)}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black shadow-sm transition-all cursor-pointer shrink-0"
            >
              + Yeni Şantiye / İnşaat Başlat
            </button>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 1. SUB-TAB: 12 CONSTRUCTION STAGES & TIMELINE                  */}
      {/* ------------------------------------------------------------- */}
      {activeSubTab === 'timeline' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-indigo-50/70 border border-indigo-100 rounded-2xl p-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-sm shrink-0">
                12
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-slate-900">
                  Resmî Kentsel Dönüşüm & İnşaat İmalat Fazları
                </h4>
                <p className="text-[11px] text-slate-600">
                  Her aşamanın ilerleme yüzdesini güncelleyebilir, alt görevleri işaretleyerek fiziki gerçekleşmeyi takip edebilirsiniz.
                </p>
              </div>
            </div>

            {!isClientMode && (
              <button
                type="button"
                onClick={() => setIsResetModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-200 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer shadow-xs"
                title="İnşaat aşamalarını %0 temiz başlangıç veya demo olarak sıfırlayın"
              >
                <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                <span>Aşamaları Sıfırla</span>
              </button>
            )}
          </div>

          {/* Arama & Durum Filtre Çubuğu */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 bg-white border border-slate-200 rounded-2xl shadow-xs">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={stageSearchQuery}
                onChange={(e) => setStageSearchQuery(e.target.value)}
                aria-label="Aşama veya sorumlu ara"
                placeholder="Aşama, görev veya sorumlu ara..."
                className="w-full pl-9 pr-8 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 placeholder:text-slate-400"
              />
              {stageSearchQuery && (
                <button
                  type="button"
                  onClick={() => setStageSearchQuery('')}
                  aria-label="Aşama aramasını temizle"
                  className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer ${focusRingClass}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Durum Filtre Butonları */}
            <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0 scrollbar-none">
              {[
                { id: 'all', label: `Tümü (${stages.length})` },
                { id: 'in_progress', label: `Devam Eden (${stages.filter(s => s.status === 'in_progress').length})` },
                { id: 'delayed', label: `Geciken (${stages.filter(s => s.status === 'delayed').length})` },
                { id: 'completed', label: `Tamamlanan (${stages.filter(s => s.status === 'completed').length})` },
                { id: 'not_started', label: `Planlanan (${stages.filter(s => s.status === 'not_started').length})` },
              ].map((filter) => {
                const isActive = stageStatusFilter === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setStageStatusFilter(filter.id as any)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    }`}
                  >
                    {filter.label}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredStages.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs space-y-2 bg-white text-slate-500">
              <Search className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="font-bold text-slate-800">Filtre kriterlerine uygun inşaat aşaması bulunamadı.</p>
              <button
                type="button"
                onClick={() => { setStageSearchQuery(''); setStageStatusFilter('all'); }}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-800 underline cursor-pointer"
              >
                Filtreleri Temizle
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredStages.map((stage) => {
              const isCompleted = stage.status === 'completed';
              const isInProgress = stage.status === 'in_progress';
              const isDelayed = stage.status === 'delayed';
              const plannedEndDay = getUtcDayNumber(stage.endDatePlanned);
              const actualEndDay = getUtcDayNumber(stage.endDateActual);
              const todayDay = getUtcDayNumber(new Date().toISOString().slice(0, 10));
              const scheduleDifference = actualEndDay !== undefined && plannedEndDay !== undefined
                ? actualEndDay - plannedEndDay
                : undefined;
              const overdueDays = !isCompleted && plannedEndDay !== undefined && todayDay !== undefined && todayDay > plannedEndDay
                ? todayDay - plannedEndDay
                : 0;

              let statusBadgeClass = 'bg-slate-100 text-slate-700 border-slate-200';
              let statusLabel = 'Planlandı';

              if (isCompleted) {
                statusBadgeClass = 'bg-emerald-50 text-emerald-800 border-emerald-200';
                statusLabel = 'Tamamlandı';
              } else if (isInProgress) {
                statusBadgeClass = 'bg-amber-50 text-amber-800 border-amber-200';
                statusLabel = 'Devam Ediyor';
              } else if (isDelayed) {
                statusBadgeClass = 'bg-rose-50 text-rose-800 border-rose-200';
                statusLabel = 'Gecikmede';
              }

              return (
                <div
                  key={stage.id}
                  className={`${cardBg} rounded-2xl border p-5 shadow-xs transition-all duration-200 flex flex-col justify-between space-y-4`}
                >
                  <div className="space-y-3">
                    {/* Header line */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold tracking-widest uppercase text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
                          {stage.categoryLabel} &bull; Ağırlık: %{stage.weightPercent}
                        </span>
                        <h4 className="text-sm font-extrabold text-slate-900 mt-1.5 leading-snug">
                          {stage.name}
                        </h4>
                      </div>
                      <span className={`px-2.5 py-1 rounded-md border text-[10px] font-black uppercase tracking-wider shrink-0 ${statusBadgeClass}`}>
                        {statusLabel}
                      </span>
                    </div>

                    {/* Progress Bar & Percentage */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500 font-semibold">İlerleme Oranı</span>
                        <span className="font-extrabold text-slate-900 tabular-nums">%{stage.progressPercent}</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden border border-slate-200">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isCompleted ? 'bg-emerald-600' : isInProgress ? 'bg-indigo-600' : 'bg-slate-300'
                          }`}
                          style={{ width: `${stage.progressPercent}%` }}
                        />
                      </div>

                      {/* Admin Slider Control */}
                      {!isClientMode && (
                        <div className="pt-1 flex items-center gap-2">
                          <input
                            type="range"
                            min="0"
                            max="100"
                            step="5"
                            value={stage.progressPercent}
                            onChange={(e) => handleUpdateStageProgress(stage.id, Number(e.target.value))}
                            className="w-full accent-indigo-600 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
                          />
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleUpdateStageProgress(stage.id, 0)}
                              className="px-1.5 py-0.5 text-[10px] rounded bg-slate-100 hover:bg-slate-200 font-bold text-slate-600 cursor-pointer"
                            >
                              0%
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateStageProgress(stage.id, 50)}
                              className="px-1.5 py-0.5 text-[10px] rounded bg-slate-100 hover:bg-slate-200 font-bold text-slate-600 cursor-pointer"
                            >
                              50%
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateStageProgress(stage.id, 100)}
                              className="px-1.5 py-0.5 text-[10px] rounded bg-emerald-100 hover:bg-emerald-200 font-bold text-emerald-800 cursor-pointer"
                            >
                              100%
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Subtasks checklist */}
                    {stage.subTasks && stage.subTasks.length > 0 && (
                      <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-100 space-y-2">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          İmalat Adımları & Kontrol Noktaları
                        </span>
                        <div className="space-y-1.5">
                          {stage.subTasks.map((task) => (
                            <label
                              key={task.id}
                              className={`flex items-start gap-2 text-xs transition-colors ${
                                isClientMode ? 'cursor-default' : 'cursor-pointer hover:text-indigo-600'
                              }`}
                            >
                              <input
                                type="checkbox"
                                disabled={isClientMode}
                                checked={task.completed}
                                onChange={() => handleToggleSubtask(stage.id, task.id)}
                                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0 cursor-pointer disabled:cursor-default"
                              />
                              <span className={task.completed ? 'line-through text-slate-400 font-medium' : 'text-slate-700 font-semibold'}>
                                {task.title}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Notes & details */}
                    <div className="text-xs text-slate-600 space-y-1">
                      <p className="text-[11px] text-slate-500 italic bg-slate-50 p-2 rounded-lg border border-slate-100">
                        &ldquo;{stage.notes}&rdquo;
                      </p>
                    </div>
                  </div>

                  {/* Stage Footer: Dates, Notify Button & Status changer */}
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <div className="flex min-w-0 flex-col gap-1">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>Plan: {formatDateForDisplay(stage.startDatePlanned)} → {formatDateForDisplay(stage.endDatePlanned)}</span>
                      </div>
                      {(stage.startDateActual || stage.endDateActual) && (
                        <div className="flex items-center gap-1.5 pl-5 text-slate-600">
                          <Clock className="w-3 h-3 text-indigo-500 shrink-0" />
                          <span>Gerçekleşen: {formatDateForDisplay(stage.startDateActual)} → {stage.endDateActual ? formatDateForDisplay(stage.endDateActual) : 'Devam ediyor'}</span>
                        </div>
                      )}
                      {scheduleDifference !== undefined && (
                        <span className={`pl-5 text-[10px] font-bold ${scheduleDifference > 0 ? 'text-rose-600' : scheduleDifference < 0 ? 'text-emerald-700' : 'text-slate-500'}`}>
                          {scheduleDifference > 0 ? `Planın ${scheduleDifference} gün gerisinde tamamlandı` : scheduleDifference < 0 ? `Planın ${Math.abs(scheduleDifference)} gün önünde tamamlandı` : 'Planlanan tarihte tamamlandı'}
                        </span>
                      )}
                      {scheduleDifference === undefined && overdueDays > 0 && (
                        <span className="pl-5 text-[10px] font-bold text-rose-600">Plan bitişini {overdueDays} gündür geçti</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleQuickNotifyStage(stage)}
                        className="flex items-center gap-1 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-bold transition-all cursor-pointer"
                        title="Bu aşama için kat maliklerine anında bildirim oluştur"
                      >
                        <Send className="w-3 h-3 text-indigo-600" />
                        <span>Maliklere Bildir</span>
                      </button>

                      {!isClientMode ? (
                        <select
                          value={stage.status}
                          onChange={(e) => handleUpdateStageStatus(stage.id, e.target.value as ConstructionStageStatus)}
                          className="text-[11px] font-bold px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 outline-none cursor-pointer"
                        >
                          <option value="not_started">Planlandı</option>
                          <option value="in_progress">Devam Ediyor</option>
                          <option value="completed">Tamamlandı</option>
                          <option value="delayed">Gecikmede</option>
                        </select>
                      ) : (
                        <span className="font-semibold text-slate-600">
                          Yetkili: {stage.responsible}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 2. SUB-TAB: WEEKLY / MONTHLY CONSTRUCTION LOGS (BÜLTENLER)    */}
      {/* ------------------------------------------------------------- */}
      {activeSubTab === 'logs' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-3xl p-5 shadow-xs">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Şantiye İlerleme Günlüğü & Faaliyet Bültenleri
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Haftalık ve aylık periyotlarla kaydedilen şantiye raporları, tamamlanan imalatlar ve hak sahipleri paylaşımları.
              </p>
            </div>

            {!isClientMode && (
              <button
                type="button"
                onClick={() => setIsAddLogOpen(true)}
                className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-600/20 transition-all cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Yeni Bülten / Rapor Ekle</span>
              </button>
            )}
          </div>

          {/* Add Log Modal */}
          {isAddLogOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fade-in">
              <div className="w-full max-w-xl bg-white rounded-3xl p-6 shadow-xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                    <h4 className="text-sm font-extrabold text-slate-900">Yeni Şantiye Bülteni Ekle</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddLogOpen(false)}
                    aria-label="Bülten ekleme penceresini kapat"
                    className={`text-slate-400 hover:text-slate-700 text-lg leading-none px-1.5 rounded cursor-pointer ${focusRingClass}`}
                  >
                    &times;
                  </button>
                </div>

                <form onSubmit={handleAddLog} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Rapor Periyodu</label>
                      <select
                        value={newLogPeriodType}
                        onChange={(e) => setNewLogPeriodType(e.target.value as ConstructionPeriodType)}
                        className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                      >
                        <option value="weekly">Haftalık İlerleme Raporu</option>
                        <option value="monthly">Aylık Şantiye Özeti</option>
                        <option value="milestone">Kritik Aşama / Milat Duyurusu</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Dönem Başlığı</label>
                      <input
                        type="text"
                        required
                        value={newLogPeriodLabel}
                        onChange={(e) => setNewLogPeriodLabel(e.target.value)}
                        placeholder="Örn: 4. Hafta (1-7 Kasım) veya Kasım Ayı"
                        className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                      >
                      </input>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Bülten Konu Başlığı</label>
                    <input
                      type="text"
                      required
                      value={newLogTitle}
                      onChange={(e) => setNewLogTitle(e.target.value)}
                      placeholder="Örn: 1. Kat Tablası Betonu Döküldü ve Laboratuvar Onayı Alındı"
                      className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Bu Periyotta Tamamlanan İmalatlar</label>
                    <textarea
                      required
                      rows={3}
                      value={newLogCompleted}
                      onChange={(e) => setNewLogCompleted(e.target.value)}
                      placeholder="Bu hafta/ay şantiyede tamamlanan tüm işleri detaylandırın..."
                      className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Önümüzdeki Periyot Hedefleri</label>
                    <textarea
                      required
                      rows={2}
                      value={newLogPlanned}
                      onChange={(e) => setNewLogPlanned(e.target.value)}
                      placeholder="Önümüzdeki hafta başlayacak veya tamamlanacak işler..."
                      className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Çalışılan Gün</label>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={newLogWorkDays}
                        onChange={(e) => setNewLogWorkDays(Number(e.target.value))}
                        className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Hava / Zemin Şartları</label>
                      <input
                        type="text"
                        value={newLogWeather}
                        onChange={(e) => setNewLogWeather(e.target.value)}
                        placeholder="Örn: Açık, Sıcaklık 18°C"
                        className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsAddLogOpen(false)}
                      className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                    >
                      İptal
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-md cursor-pointer"
                    >
                      Bülteni Kaydet
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Logs List */}
          <div className="space-y-4">
            {logs.length > 0 ? (
              logs.map((log, index) => (
                <div
                  key={log.id}
                  className={`${cardBg} rounded-2xl border p-5 shadow-xs space-y-3 relative`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center font-black text-xs shrink-0">
                        #{logs.length - index}
                      </span>
                      <div>
                        <span className="text-[10px] font-bold tracking-wider uppercase text-indigo-600 bg-indigo-50/80 px-2 py-0.5 rounded border border-indigo-100">
                          {log.periodLabel} &bull; {log.date}
                        </span>
                        <h4 className="text-sm font-extrabold text-slate-900 mt-1">
                          {log.title}
                        </h4>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-extrabold rounded-md tabular-nums">
                        İlerleme: %{log.overallProgress}
                      </span>
                      {!isClientMode && (
                        <button
                          type="button"
                          onClick={() => handleDeleteLog(log.id)}
                          aria-label={`${log.title} bültenini sil`}
                          className={`p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer ${focusRingClass}`}
                          title="Bülteni Sil"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                      <span className="text-[10px] font-extrabold text-emerald-700 uppercase flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        Tamamlanan İmalatlar
                      </span>
                      <p className="text-slate-700 font-medium leading-relaxed">
                        {log.completedWork}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                      <span className="text-[10px] font-extrabold text-indigo-700 uppercase flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        Önümüzdeki Periyot Hedefleri
                      </span>
                      <p className="text-slate-700 font-medium leading-relaxed">
                        {log.plannedNextWork}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-[11px] text-slate-500 border-t border-slate-100">
                    <div className="flex items-center gap-3">
                      <span>Çalışılan Gün: <b>{log.workDaysCount || 6} Gün</b></span>
                      <span>Hava Durumu: <b>{log.weatherStatus || 'Uygun'}</b></span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setPeriodMode('specific_log');
                        setSelectedLogId(log.id);
                        setMessageChannel('whatsapp');
                        setIsManuallyEdited(false);
                        setActiveSubTab('notification');
                      }}
                      className="flex items-center gap-1 text-indigo-600 font-bold hover:underline cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Bu Bülteni Bildirim Şablonunda Aç & Paylaş &rarr;</span>
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-12 text-slate-400 text-xs">
                Henüz kayıtlı şantiye bülteni bulunmamaktadır.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 3. SUB-TAB: CLIENT NOTIFICATION & AUTOMATED MESSAGING ENGINE   */}
      {/* ------------------------------------------------------------- */}
      {activeSubTab === 'notification' && (
        <div className="space-y-6">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-indigo-50/60 border border-emerald-200/80 rounded-3xl p-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold shadow-md shadow-emerald-600/20 shrink-0">
                <MessageCircle className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-slate-900">
                    Otomatik Müşteri & Hak Sahibi Bilgilendirme Motoru
                  </h3>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Canlı Şantiye Senkron
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Seçili periyotlar (haftalık, aylık, kayıtlı bülten veya aşama müjdesi) için şablonlar oluşturun; WhatsApp, SMS veya E-posta ile paylaşın.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="bg-white/80 backdrop-blur-xs border border-slate-200 px-3 py-1.5 rounded-xl text-right">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Şantiye İlerlemesi</span>
                <span className="text-xs font-black text-emerald-600 tabular-nums">%{overallProgress} Tamamlandı</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* ----------------------------------------------------------- */}
            {/* LEFT COLUMN: PERIOD & TEMPLATE SETTINGS (5 Cols)           */}
            {/* ----------------------------------------------------------- */}
            <div className="lg:col-span-5 space-y-5">
              {/* Adım 1: Periyot & Rapor Türü */}
              <div className={`${cardBg} rounded-2xl border p-5 shadow-xs space-y-4`}>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <label className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-indigo-600" />
                    <span>1. Şantiye Süreci & Bilgilendirme Formatı</span>
                  </label>
                  <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">
                    {periodMode === 'active_stage_live' ? 'Canlı Aşama' :
                     periodMode === 'milestone_stage' ? 'Aşama Müjdesi' :
                     periodMode === 'stage_payment_call' ? 'Hakediş & Taksit' :
                     periodMode === 'full_stage_scorecard' ? '12 Aşamalı Karne' :
                     periodMode === 'weekly_current' ? 'Haftalık' :
                     periodMode === 'monthly_current' ? 'Aylık' :
                     periodMode === 'specific_log' ? 'Kayıtlı Bülten' : 'Özel Dönem'}
                  </span>
                </div>

                {/* İnşaat Aşamalarıyla Uyumlu 8 Temel Bilgilendirme Modu */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPeriodMode('active_stage_live');
                      setIsManuallyEdited(false);
                    }}
                    className={`p-3 rounded-xl border text-left text-xs transition cursor-pointer ${focusRingClass} ${
                      periodMode === 'active_stage_live'
                        ? 'bg-indigo-50/90 border-indigo-300 text-indigo-900 font-bold shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">Canlı Aşama Durumu</span>
                      {periodMode === 'active_stage_live' && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1 font-normal">
                      Aktif fazdaki tamamlanan & sıradaki alt görevler
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPeriodMode('milestone_stage');
                      setIsManuallyEdited(false);
                    }}
                    className={`p-3 rounded-xl border text-left text-xs transition cursor-pointer ${focusRingClass} ${
                      periodMode === 'milestone_stage'
                        ? 'bg-indigo-50/90 border-indigo-300 text-indigo-900 font-bold shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">Aşama Tamamlandı Müjdesi</span>
                      {periodMode === 'milestone_stage' && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1 font-normal">
                      Bir etabın başarıyla ve denetim onayıyla bitişi
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPeriodMode('stage_payment_call');
                      setIsManuallyEdited(false);
                    }}
                    className={`p-3 rounded-xl border text-left text-xs transition cursor-pointer ${focusRingClass} ${
                      periodMode === 'stage_payment_call'
                        ? 'bg-amber-50/90 border-amber-300 text-amber-900 font-bold shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">Aşama Hakediş / Taksit Çağrısı</span>
                      {periodMode === 'stage_payment_call' && <Check className="w-3.5 h-3.5 text-amber-600" />}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1 font-normal">
                      Aşama tamamlanmasına bağlı resmi taksit çağrısı
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPeriodMode('full_stage_scorecard');
                      setIsManuallyEdited(false);
                    }}
                    className={`p-3 rounded-xl border text-left text-xs transition cursor-pointer ${focusRingClass} ${
                      periodMode === 'full_stage_scorecard'
                        ? 'bg-indigo-50/90 border-indigo-300 text-indigo-900 font-bold shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">12 Aşamalı Süreç Karnesi</span>
                      {periodMode === 'full_stage_scorecard' && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1 font-normal">
                      Ruhsat, kaba, ince, teslim 4 faz ilerleme özeti
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPeriodMode('weekly_current');
                      setIsManuallyEdited(false);
                    }}
                    className={`p-3 rounded-xl border text-left text-xs transition cursor-pointer ${focusRingClass} ${
                      periodMode === 'weekly_current'
                        ? 'bg-indigo-50/90 border-indigo-300 text-indigo-900 font-bold shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">Haftalık Şantiye Bülteni</span>
                      {periodMode === 'weekly_current' && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1 font-normal">
                      Haftalık tamamlanan işler ve saha hedefleri
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPeriodMode('monthly_current');
                      setIsManuallyEdited(false);
                    }}
                    className={`p-3 rounded-xl border text-left text-xs transition cursor-pointer ${focusRingClass} ${
                      periodMode === 'monthly_current'
                        ? 'bg-indigo-50/90 border-indigo-300 text-indigo-900 font-bold shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">Aylık Faaliyet Raporu</span>
                      {periodMode === 'monthly_current' && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1 font-normal">
                      Aylık genel gerçekleşme & takvim durumu
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPeriodMode('specific_log');
                      setIsManuallyEdited(false);
                    }}
                    className={`p-3 rounded-xl border text-left text-xs transition cursor-pointer ${focusRingClass} ${
                      periodMode === 'specific_log'
                        ? 'bg-indigo-50/90 border-indigo-300 text-indigo-900 font-bold shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">Kayıtlı Şantiye Günlüğü</span>
                      {periodMode === 'specific_log' && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1 font-normal">
                      Geçmiş şantiye raporlarından biri
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPeriodMode('custom_period');
                      setIsManuallyEdited(false);
                    }}
                    className={`p-3 rounded-xl border text-left text-xs transition cursor-pointer ${focusRingClass} ${
                      periodMode === 'custom_period'
                        ? 'bg-indigo-50/90 border-indigo-300 text-indigo-900 font-bold shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">Özel Şantiye Duyurusu</span>
                      {periodMode === 'custom_period' && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1 font-normal">
                      Serbest şantiye notu veya ara duyuru
                    </p>
                  </button>
                </div>

                {/* Sub-selectors based on mode */}
                {periodMode === 'active_stage_live' && (
                  <div className="bg-indigo-50/70 p-3.5 rounded-xl border border-indigo-100 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-indigo-950">Mevcut Canlı Şantiye Fazı:</span>
                      <span className="text-xs font-black text-indigo-600 bg-white px-2 py-0.5 rounded-md border border-indigo-200 tabular-nums">
                        {currentActiveStage?.name} (%{currentActiveStage?.progressPercent})
                      </span>
                    </div>
                    <p className="text-[11px] text-indigo-800 leading-snug">
                      Bu şablon doğrudan şantiye veritabanından <b>{currentActiveStage?.name}</b> aşamasındaki tamamlanan alt imalatları otomatik çeker ve hak sahiplerine şeffaf şekilde raporlar.
                    </p>
                  </div>
                )}

                {(periodMode === 'milestone_stage' || periodMode === 'stage_payment_call') && (
                  <div className={`p-3.5 rounded-xl border space-y-2 ${
                    periodMode === 'stage_payment_call' ? 'bg-amber-50/80 border-amber-200' : 'bg-emerald-50/70 border-emerald-200'
                  }`}>
                    <label className="text-[11px] font-black text-slate-900 block">
                      {periodMode === 'stage_payment_call' ? 'Ödemesi / Taksiti Talep Edilen İnşaat Etabı:' : 'Tamamlanan & Kutlanacak İnşaat Etabı:'}
                    </label>
                    <select
                      value={selectedStageId}
                      onChange={(e) => {
                        setSelectedStageId(e.target.value);
                        setIsManuallyEdited(false);
                      }}
                      className="w-full text-xs p-2 rounded-lg border border-slate-300 bg-white font-bold text-slate-800"
                    >
                      {stages.map((stage) => (
                        <option key={stage.id} value={stage.id}>
                          {stage.name} (%{stage.progressPercent} - {stage.status === 'completed' ? 'Tamamlandı' : 'Devam Ediyor'})
                        </option>
                      ))}
                    </select>
                    {periodMode === 'stage_payment_call' && (
                      <p className="text-[10px] text-amber-800 font-medium">
                        <b>Not:</b> Mesajda şirket unvanınız ve sözleşme protokolü uyarınca ilgili aşamanın hakediş taksitinin ödeneceği belirtilir.
                      </p>
                    )}
                  </div>
                )}

                {periodMode === 'full_stage_scorecard' && (
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                    <span className="text-[11px] font-black text-slate-800 block">4 Ana İnşaat Fazı İlerleme Özeti:</span>
                    <div className="grid grid-cols-2 gap-2 text-[10px]">
                      <div className="bg-white p-2 rounded-lg border border-slate-200">
                        <span className="text-slate-500 block">1. Proje & Ruhsat</span>
                        <span className="font-bold text-indigo-700">%{categoryProgress.projeRuhsat}</span>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-slate-200">
                        <span className="text-slate-500 block">2. Kaba Yapı & Duvar</span>
                        <span className="font-bold text-indigo-700">%{categoryProgress.kabaYapi}</span>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-slate-200">
                        <span className="text-slate-500 block">3. Tesisat & İnce İşler</span>
                        <span className="font-bold text-indigo-700">%{categoryProgress.tesisatInce}</span>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-slate-200">
                        <span className="text-slate-500 block">4. Asansör, Çevre & İskan</span>
                        <span className="font-bold text-indigo-700">%{categoryProgress.teslim}</span>
                      </div>
                    </div>
                  </div>
                )}

                {periodMode === 'specific_log' && (
                  <div className="bg-indigo-50/60 p-3 rounded-xl border border-indigo-100 space-y-1.5">
                    <label className="text-[11px] font-extrabold text-indigo-950 block">
                      Paylaşılacak Şantiye Bültenini Seçin:
                    </label>
                    <select
                      value={selectedLogId}
                      onChange={(e) => {
                        setSelectedLogId(e.target.value);
                        setIsManuallyEdited(false);
                      }}
                      className="w-full text-xs p-2 rounded-lg border border-indigo-200 bg-white font-medium text-slate-800"
                    >
                      {logs.map((log) => (
                        <option key={log.id} value={log.id}>
                          {log.periodLabel} ({log.date}) &bull; {log.title.slice(0, 40)}...
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {periodMode === 'custom_period' && (
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5">
                    <label className="text-[11px] font-extrabold text-slate-800 block">
                      Özel Rapor / Dönem Başlığı:
                    </label>
                    <input
                      type="text"
                      value={customPeriodTitle}
                      onChange={(e) => {
                        setCustomPeriodTitle(e.target.value);
                        setIsManuallyEdited(false);
                      }}
                      placeholder="Örn: 1-15 Eylül Ara Denetim Raporu"
                      className="w-full text-xs p-2 rounded-lg border border-slate-300 bg-white font-medium text-slate-800"
                    />
                  </div>
                )}
              </div>

              {/* Adım 2: İletişim Kanalı & Format */}
              <div className={`${cardBg} rounded-2xl border p-5 shadow-xs space-y-3`}>
                <label className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2.5">
                  <Smartphone className="w-4 h-4 text-emerald-600" />
                  <span>2. Gönderim Kanalı & Format</span>
                </label>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMessageChannel('whatsapp');
                      setIsManuallyEdited(false);
                    }}
                    className={`py-2.5 px-2 rounded-xl border text-center transition cursor-pointer flex flex-col items-center gap-1 ${
                      messageChannel === 'whatsapp'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-black shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs">WhatsApp</span>
                    <span className="text-[9px] text-slate-400 font-normal">Zengin Emoji</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMessageChannel('sms');
                      setIsManuallyEdited(false);
                    }}
                    className={`py-2.5 px-2 rounded-xl border text-center transition cursor-pointer flex flex-col items-center gap-1 ${
                      messageChannel === 'sms'
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-900 font-black shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 text-indigo-600" />
                    <span className="text-xs">Kısa SMS</span>
                    <span className="text-[9px] text-slate-400 font-normal">Karakter Net</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMessageChannel('email');
                      setIsManuallyEdited(false);
                    }}
                    className={`py-2.5 px-2 rounded-xl border text-center transition cursor-pointer flex flex-col items-center gap-1 ${
                      messageChannel === 'email'
                        ? 'bg-slate-100 border-slate-300 text-slate-900 font-black shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Mail className="w-4 h-4 text-slate-700" />
                    <span className="text-xs">E-Posta</span>
                    <span className="text-[9px] text-slate-400 font-normal">Resmî Mektup</span>
                  </button>
                </div>
              </div>

              {/* Adım 3: Alıcı ve Kişiselleştirme */}
              <div className={`${cardBg} rounded-2xl border p-5 shadow-xs space-y-3`}>
                <label className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2.5">
                  <Users className="w-4 h-4 text-indigo-600" />
                  <span>3. Alıcı & Kişiselleştirme</span>
                </label>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      name="recipientType"
                      checked={recipientType === 'all'}
                      onChange={() => {
                        setRecipientType('all');
                        setRecipientName('');
                        setRecipientPhone('');
                        setIsManuallyEdited(false);
                      }}
                      className="text-indigo-600"
                    />
                    <span>Tüm Kat Malikleri (WhatsApp Grubu / Genel Bülten)</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      name="recipientType"
                      checked={recipientType === 'individual'}
                      onChange={() => {
                        setRecipientType('individual');
                        setIsManuallyEdited(false);
                      }}
                      className="text-indigo-600"
                    />
                    <span>Belirli Bir Hak Sahibi (Bireysel İletişim)</span>
                  </label>
                </div>

                {recipientType === 'individual' && (
                  <div className="pt-2 space-y-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <div>
                      <label className="text-[10px] font-extrabold text-slate-500 uppercase block mb-1">
                        Daire & Hak Sahibi Seçin:
                      </label>
                      <select
                        value={selectedFlatId || ''}
                        onChange={(e) => {
                          const flatId = Number(e.target.value);
                          const flat = params.flats.find(f => f.id === flatId);
                          setSelectedFlatId(flatId || undefined);
                          if (flat) {
                            setRecipientName(flat.name || `Kat Maliki ${flat.id}`);
                          }
                          setIsManuallyEdited(false);
                        }}
                        className="w-full text-xs p-2 rounded-lg border border-slate-200 bg-white font-medium"
                      >
                        <option value="">-- Hak Sahibi Seçin --</option>
                        {params.flats.map((flat, i) => (
                          <option key={flat.id || i} value={flat.id}>
                            Daire {flat.id}: {flat.name || `Malik ${flat.id}`} ({flat.area} m²)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-slate-400 block mb-0.5">Alıcı İsmi:</label>
                        <input
                          type="text"
                          value={recipientName}
                          onChange={(e) => {
                            setRecipientName(e.target.value);
                            setIsManuallyEdited(false);
                          }}
                          placeholder="Örn: Ahmet Bey"
                          className="w-full text-xs p-2 rounded-lg border border-slate-200 bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-400 block mb-0.5">Telefon No:</label>
                        <input
                          type="tel"
                          value={recipientPhone}
                          onChange={(e) => setRecipientPhone(e.target.value)}
                          placeholder="Örn: 0532 123 45 67"
                          className="w-full text-xs p-2 rounded-lg border border-slate-200 bg-white"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Adım 4: Mesaj İçerik Bileşenleri (Modüler Toggles) */}
              <div className={`${cardBg} rounded-2xl border p-5 shadow-xs space-y-3`}>
                <label className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-2.5">
                  <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
                  <span>4. Şablon İçerik Bileşenleri</span>
                </label>

                <div className="space-y-2 text-xs">
                  <label className="flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer">
                    <span className="text-slate-700 font-medium">Görsel İlerleme Çubuğu ([▓▓░░] %{overallProgress})</span>
                    <input
                      type="checkbox"
                      checked={includeProgressBar}
                      onChange={(e) => {
                        setIncludeProgressBar(e.target.checked);
                        setIsManuallyEdited(false);
                      }}
                      className="rounded text-indigo-600"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer">
                    <span className="text-slate-700 font-medium">Kalan Süre & Hedef Teslim Tarihi</span>
                    <input
                      type="checkbox"
                      checked={includeRemainingDays}
                      onChange={(e) => {
                        setIncludeRemainingDays(e.target.checked);
                        setIsManuallyEdited(false);
                      }}
                      className="rounded text-indigo-600"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer">
                    <span className="text-slate-700 font-medium">Tamamlanan İmalatlar Bölümü</span>
                    <input
                      type="checkbox"
                      checked={includeCompleted}
                      onChange={(e) => {
                        setIncludeCompleted(e.target.checked);
                        setIsManuallyEdited(false);
                      }}
                      className="rounded text-indigo-600"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer">
                    <span className="text-slate-700 font-medium">Önümüzdeki Periyot Hedefleri</span>
                    <input
                      type="checkbox"
                      checked={includePlanned}
                      onChange={(e) => {
                        setIncludePlanned(e.target.checked);
                        setIsManuallyEdited(false);
                      }}
                      className="rounded text-indigo-600"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer">
                    <span className="text-slate-700 font-medium">Şantiye Şartları & Çalışılan Gün</span>
                    <input
                      type="checkbox"
                      checked={includeWeather}
                      onChange={(e) => {
                        setIncludeWeather(e.target.checked);
                        setIsManuallyEdited(false);
                      }}
                      className="rounded text-indigo-600"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer">
                    <span className="text-slate-700 font-medium">Firma & Yetkili İletişim Bilgileri</span>
                    <input
                      type="checkbox"
                      checked={includeContact}
                      onChange={(e) => {
                        setIncludeContact(e.target.checked);
                        setIsManuallyEdited(false);
                      }}
                      className="rounded text-indigo-600"
                    />
                  </label>
                </div>

                {/* Özel Müteahhit / Şantiye Notu */}
                <div className="pt-2 border-t border-slate-100 space-y-1">
                  <label className="text-[11px] font-bold text-slate-700 block">
                    Özel Şantiye Notu / Duyuru Ekle (İsteğe Bağlı):
                  </label>
                  <input
                    type="text"
                    value={customNote}
                    onChange={(e) => {
                      setCustomNote(e.target.value);
                      setIsManuallyEdited(false);
                    }}
                    placeholder="Örn: Cuma günü beton dökümü nedeniyle sokak 09:00-14:00 arası trafiğe kapalı olacaktır."
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-slate-50 placeholder:text-slate-400 focus:bg-white transition"
                  />
                </div>
              </div>
            </div>

            {/* ----------------------------------------------------------- */}
            {/* RIGHT COLUMN: INTERACTIVE PREVIEW & SHARING ACTIONS (7 Cols)*/}
            {/* ----------------------------------------------------------- */}
            <div className="lg:col-span-7 space-y-5 flex flex-col justify-between">
              {/* Preview Window */}
              <div className={`${cardBg} rounded-2xl border p-5 shadow-xs space-y-4`}>
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Eye className="w-4 h-4 text-indigo-600" />
                    <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                      Canlı Mesaj Önizlemesi ({messageChannel.toUpperCase()})
                    </h4>
                    <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-md">
                      <Sparkles className="w-3 h-3 text-emerald-600" />
                      <span>İmla Düzeltme Aktif (İmalat Standartı)</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Character & SMS count badge */}
                    <div className="flex items-center gap-1 text-[11px] font-mono tabular-nums text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                      <span>{messageBody.length} Karakter</span>
                      {messageChannel === 'sms' && (
                        <span className="font-bold text-indigo-700">
                          &bull; {Math.ceil(messageBody.length / 160) || 1} SMS
                        </span>
                      )}
                    </div>

                    {isManuallyEdited && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsManuallyEdited(false);
                          setMessageBody(generateMessageContent());
                        }}
                        className={`text-[11px] font-bold text-amber-700 hover:text-amber-800 flex items-center gap-1 cursor-pointer rounded px-1 ${focusRingClass}`}
                        title="Manuel düzenlemeleri sıfırlayıp şablon ayarlarına döner"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Şablonu Sıfırla</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* VISUAL DEVICE MOCKUP */}
                {messageChannel === 'whatsapp' ? (
                  // WhatsApp Chat Balloon Mockup
                  <div className="rounded-2xl border border-emerald-200 bg-[#efeae2] p-4 shadow-inner space-y-2">
                    {/* WhatsApp Top bar */}
                    <div className="flex items-center justify-between pb-2 border-b border-black/5 text-xs text-slate-800">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-[10px]">
                          AB
                        </div>
                        <div>
                          <p className="font-bold text-[11px] leading-tight">
                            {recipientType === 'all' ? `${profile.companyName || 'AB Yapı'} - Kat Malikleri Grubu` : recipientName || 'Sayın Hak Sahibi'}
                          </p>
                          <span className="text-[9px] text-emerald-700 font-medium">çevrimiçi</span>
                        </div>
                      </div>
                      <span className="text-[10px] text-slate-500">Şantiye Canlı</span>
                    </div>

                    {/* Chat Bubble */}
                    <div className="flex justify-end">
                      <div className="max-w-[95%] bg-[#d9fdd3] rounded-2xl rounded-tr-xs p-3.5 shadow-xs text-xs text-slate-900 font-sans whitespace-pre-wrap leading-relaxed relative">
                        {messageBody}
                        <div className="flex items-center justify-end gap-1 text-[10px] text-slate-500 mt-2 font-mono">
                          <span>{new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</span>
                          <CheckCheck className="w-3.5 h-3.5 text-sky-500 inline" />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : messageChannel === 'sms' ? (
                  // SMS Phone Bubble Mockup
                  <div className="rounded-2xl border border-slate-200 bg-slate-100 p-4 shadow-inner space-y-2">
                    <div className="text-center text-[10px] text-slate-400 font-mono pb-1">
                      Kısa Mesaj (SMS) &bull; {new Date().toLocaleDateString('tr-TR')}
                    </div>
                    <div className="flex justify-end">
                      <div className="max-w-[95%] bg-indigo-600 text-white rounded-2xl rounded-br-xs p-3.5 shadow-sm text-xs font-sans whitespace-pre-wrap leading-relaxed">
                        {messageBody}
                        <div className="text-[9px] text-indigo-200 text-right mt-1.5 font-mono">
                          Teslim Edildi
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  // Email Formal Mockup
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 font-sans text-xs">
                    <div className="border-b border-slate-100 pb-2 space-y-1 text-[11px] text-slate-600">
                      <div><b className="text-slate-900">Kimden:</b> {profile.authorizedPerson || 'Şantiye Yönetimi'} &lt;bilgi@{(profile.website || (profile.companyName === 'AB YAPI' ? 'https://ab-yapi.com.tr/' : '')).replace(/https?:\/\//, '').replace(/\/$/, '') || 'ab-yapi.com.tr'}&gt;</div>
                      <div><b className="text-slate-900">Kime:</b> {recipientType === 'all' ? 'Tüm Hak Sahipleri & Kat Malikleri' : `${recipientName || 'Kat Maliki'}`}</div>
                      <div><b className="text-slate-900">Konu:</b> {params.projectAddress || 'Projemiz'} - İnşaat İlerleme Raporu</div>
                    </div>
                    <div className="whitespace-pre-wrap leading-relaxed text-slate-800 font-mono text-[11px] pt-1">
                      {messageBody}
                    </div>
                  </div>
                )}

                {/* Direct Editing Box */}
                <div className="space-y-1.5 pt-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-extrabold text-slate-700 flex items-center gap-1">
                      <Edit3 className="w-3.5 h-3.5 text-slate-500" />
                      <span>Metni Doğrudan Düzenle (Son Rötuşlar)</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const sanitized = sanitizeCustomerMessageText(messageBody);
                          setMessageBody(sanitized);
                        }}
                        className="text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-lg flex items-center gap-1 transition cursor-pointer"
                        title="Metindeki 'imaalat' gibi hatalı yazımları standart 'imalat' terminolojisine dönüştürür"
                      >
                        <Sparkles className="w-3 h-3 text-emerald-600" />
                        <span>Yazımı Düzelt (İmaalat ➔ İmalat)</span>
                      </button>
                      <span className="text-[10px] text-slate-400">
                        {isManuallyEdited ? 'Özel düzenlendi' : 'Otomatik şablon'}
                      </span>
                    </div>
                  </div>
                  <textarea
                    rows={5}
                    value={messageBody}
                    onChange={(e) => {
                      setMessageBody(e.target.value);
                      setIsManuallyEdited(true);
                    }}
                    onBlur={() => {
                      setMessageBody(prev => sanitizeCustomerMessageText(prev));
                    }}
                    aria-label="Müşteri bilgilendirme mesajı metni"
                    className="w-full font-mono text-xs p-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-indigo-500 transition outline-none"
                    placeholder="Mesaj metnini burada doğrudan değiştirebilirsiniz..."
                  />
                </div>

                {/* ACTIONS & MULTI-CHANNEL SHARE BAR */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyMessage}
                      className={`flex items-center gap-1.5 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer active:scale-95 ${focusRingClass}`}
                    >
                      {copySuccess ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      <span>{copySuccess ? 'Metin Kopyalandı!' : 'Metni Kopyala'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleNativeShare}
                      className={`flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition cursor-pointer ${focusRingClass}`}
                      title="Cihazınızın paylaşım menüsünü açar"
                    >
                      {shareSuccess ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
                      <span>Paylaş</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSendSMS}
                      className={`flex items-center gap-1.5 px-3.5 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-bold transition cursor-pointer ${focusRingClass}`}
                      title="Varsayılan SMS uygulamasını açar"
                    >
                      <Smartphone className="w-4 h-4" />
                      <span>SMS Gönder</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSendEmail}
                      className={`flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer ${focusRingClass}`}
                    >
                      <Mail className="w-4 h-4" />
                      <span>E-Posta</span>
                    </button>

                    <a
                      href={whatsAppShareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={handleWhatsAppLinkClick}
                      className={`flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl text-xs font-extrabold shadow-md shadow-emerald-600/20 transition cursor-pointer ${focusRingClass}`}
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>WhatsApp ile Gönder</span>
                    </a>
                  </div>
                </div>
              </div>

              {/* RECENT NOTIFICATIONS ARCHIVE (Tarihçe) */}
              <div className={`${cardBg} rounded-2xl border p-5 shadow-xs space-y-3`}>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 uppercase tracking-wider">
                    <History className="w-4 h-4 text-slate-500" />
                    <span>Son Gönderilen / Kopyalanan Bildirimler</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                    {notificationHistory.length} Kayıt
                  </span>
                </div>

                {notificationHistory.length > 0 ? (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {notificationHistory.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/70 text-xs flex items-center justify-between gap-3 transition"
                      >
                        <div className="space-y-0.5 overflow-hidden">
                          <div className="flex items-center gap-1.5">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                              item.channel === 'whatsapp' ? 'bg-emerald-100 text-emerald-800' :
                              item.channel === 'sms' ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-200 text-slate-800'
                            }`}>
                              {item.channel}
                            </span>
                            <span className="font-bold text-slate-800 truncate">
                              {item.periodLabel} &bull; {item.recipientLabel}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate max-w-md">
                            {item.text.replace(/\n/g, ' ')}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] text-slate-400 font-mono tabular-nums">{item.timestamp}</span>
                          <button
                            type="button"
                            onClick={async () => {
                              setMessageBody(item.text);
                              setIsManuallyEdited(true);
                              const ok = await copyTextSafely(item.text);
                              if (ok) {
                                setCopySuccess(true);
                                setTimeout(() => setCopySuccess(false), 2000);
                              } else {
                                showToast('Bildirim taslağa yüklendi ancak panoya kopyalanamadı.', 'info');
                              }
                            }}
                            aria-label={`${item.periodLabel} bildirimini kopyala`}
                            className={`p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 transition cursor-pointer ${focusRingClass}`}
                            title="Bu bildirimi yeniden yükle ve kopyala"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-4 text-center text-slate-400 text-xs">
                    Henüz paylaşılmış veya kopyalanmış bir bildirim kaydı bulunmamaktadır.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 4. SUB-TAB: OFFICIAL PRINTABLE LIVE PROGRESS REPORT (A4)       */}
      {/* ------------------------------------------------------------- */}
      {activeSubTab === 'report' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white border border-slate-200 rounded-2xl p-4 shadow-xs print:hidden">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-indigo-600" />
              <div>
                <h4 className="text-xs font-extrabold text-slate-900">
                  Resmî Müşteri Canlı İlerleme Karnesi (A4 Formatı)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Kat maliklerine, bankalara veya genel kurullara sunulabilecek resmî antetli inşaat durum raporu.
                </p>
              </div>
            </div>

            <PrintAndPdfButtons
              onExportPdf={handleExportProgressPdf}
              onPrint={handlePrintProgressReport}
              getHtmlContent={generateProgressReportHtml}
              documentTitle="Resmî Şantiye Durum Raporu"
              theme={theme}
            />
          </div>

          {/* Printable Container */}
          <div
            ref={printDocRef}
            className="bg-white border border-slate-200 rounded-3xl p-8 sm:p-12 shadow-sm space-y-8 max-w-4xl mx-auto print:p-0 print:border-none print:shadow-none print:m-0 print:max-w-none text-slate-900"
          >
            {/* Header / Logo */}
            <div
              data-print-section="header"
              data-print-label="Firma Anteti ve Rapor Künyesi"
              data-print-required="true"
              className="flex items-start justify-between border-b-2 border-slate-900 pb-6"
            >
              <div className="space-y-1">
                <Logo />
                <p className="text-xs font-mono font-bold tracking-widest text-indigo-600 uppercase mt-1">
                  {profile.slogan || 'Güvene Yükselen Yapılar'}
                </p>
                <p className="text-[10px] text-slate-500 max-w-sm leading-tight">
                  {profile.address || 'Kocamustafapaşa Mah. Fatih / İSTANBUL'} &bull; {profile.phone || '+90 (212) 585 10 20'}
                </p>
              </div>

              <div className="text-right space-y-1">
                <span className="inline-block px-3 py-1 rounded-md bg-slate-900 text-white text-[10px] font-black uppercase tracking-wider">
                  Resmî Şantiye Durum Raporu
                </span>
                <p className="text-xs font-bold text-slate-800">
                  Rapor Tarihi: {new Date().toLocaleDateString('tr-TR', { day: '2-digit', month: 'long', year: 'numeric' })}
                </p>
                <p className="text-[10px] text-slate-400 font-mono">
                  Ref: RAPOR-{new Date().getFullYear()}-{params.flatCount || 10}
                </p>
              </div>
            </div>

            {/* Project Summary Banner */}
            <div
              data-print-section="project_summary"
              data-print-label="Proje Özeti ve Fiziki İlerleme"
              className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Proje Adresi & İmar</span>
                  <h3 className="text-base font-black text-slate-900">
                    {params.projectAddress || 'İstanbul Kentsel Dönüşüm Projesi'}
                  </h3>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Toplam Fiziki Gerçekleşme</span>
                  <div className="text-2xl font-black text-indigo-600 tabular-nums">
                    %{overallProgress}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-200 text-xs tabular-nums">
                <div>
                  <span className="text-slate-400 text-[10px] block">Kat Adedi</span>
                  <span className="font-bold text-slate-800">{params.floorCount} Kat</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] block">Bağımsız Bölüm</span>
                  <span className="font-bold text-slate-800">{params.flatCount} Daire</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] block">Sözleşme Tarihi</span>
                  <span className="font-bold text-slate-800">{contractDate}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] block">Hedef Teslim</span>
                  <span className="font-bold text-slate-800">{plannedCompletionDate}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-slate-400 text-[10px] font-bold uppercase tracking-wider mr-1.5">Teklif Numarası:</span>
                  <span className="font-mono font-bold text-indigo-700">{proposalNumber}</span>
                </div>
                {params.customContractNotes && params.customContractNotes.trim() && (
                  <div className="text-slate-700">
                    <span className="text-slate-400 text-[10px] font-bold uppercase tracking-wider mr-1.5">Sözleşme Özel Notları:</span>
                    <span className="font-medium">{params.customContractNotes.trim()}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Stages Table */}
            <div
              data-print-section="stages_table"
              data-print-label="İnşaat Aşamaları ve Gerçekleşme Tablosu"
              className="space-y-3"
            >
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 border-b pb-1">
                İnşaat Aşamaları ve Gerçekleşme Oranları
              </h4>

              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b-2 border-slate-300 text-[10px] uppercase text-slate-500 font-black">
                    <th className="py-2">No & İmalat Aşaması</th>
                    <th className="py-2">Sorumlu</th>
                    <th className="py-2 text-center">Ağırlık</th>
                    <th className="py-2 text-center">Durum</th>
                    <th className="py-2 text-right">Tamamlanma</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {stages.map((stage) => (
                    <tr key={stage.id} className="hover:bg-slate-50">
                      <td className="py-2 font-semibold text-slate-900 pr-2">
                        {stage.name}
                      </td>
                      <td className="py-2 text-slate-600 text-[11px]">
                        {stage.responsible}
                      </td>
                      <td className="py-2 text-center font-mono font-bold text-slate-500">
                        %{stage.weightPercent}
                      </td>
                      <td className="py-2 text-center">
                        <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                          stage.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : stage.status === 'in_progress'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}>
                          {stage.status === 'completed' ? 'Tamamlandı' : stage.status === 'in_progress' ? 'Devam Ediyor' : 'Planlandı'}
                        </span>
                      </td>
                      <td className="py-2 text-right font-black text-slate-900">
                        %{stage.progressPercent}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Latest Update & Notes */}
            {logs[0] && (
              <div
                data-print-section="latest_log"
                data-print-label="Son Şantiye Günlüğü Özeti"
                className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs"
              >
                <span className="text-[10px] font-black uppercase text-indigo-700 block">
                  Son Şantiye Raporu Özeti ({logs[0].periodLabel} &bull; {logs[0].date})
                </span>
                <p className="text-slate-700 leading-relaxed font-medium">
                  {logs[0].completedWork}
                </p>
                <p className="text-slate-500 text-[11px] pt-1 border-t border-slate-200">
                  <b>Sıradaki Adım:</b> {logs[0].plannedNextWork}
                </p>
              </div>
            )}

            {/* Signatures & Certification */}
            <div
              data-print-section="signatures"
              data-print-label="Yetkili Onay ve İmza Bloğu"
              className="pt-8 border-t-2 border-slate-300 grid grid-cols-2 gap-8 text-xs"
            >
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Yapı Denetim & İSG Sorumlusu</span>
                <p className="font-bold text-slate-900">Teknik Kontrolör</p>
                <p className="text-[10px] text-slate-500">İnşaat Ruhsatı & Şantiye Denetimi</p>
                <div className="h-12 border-b border-dashed border-slate-300 mt-2" />
                <span className="text-[9px] text-slate-400">İmza / Tarih</span>
              </div>

              <div className="space-y-1 text-right">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Yüklenici Firma Yetkilisi</span>
                <p className="font-bold text-slate-900">{profile.authorizedPerson || 'Müh. Alpaslan Beyoğlu'}</p>
                <p className="text-[10px] text-slate-500">{profile.authorizedTitle || 'Genel Müdür / İnşaat Mühendisi'}</p>
                <div className="h-12 border-b border-dashed border-slate-300 mt-2 flex justify-end items-center">
                  {(profile.stampBase64 || profile.stampUrl) && (
                    <img
                      src={profile.stampBase64 || profile.stampUrl}
                      alt={`${profile.companyName || 'Firma'} kaşesi`}
                      className="h-10 object-contain"
                      referrerPolicy="no-referrer"
                    />
                  )}
                </div>
                <span className="text-[9px] text-slate-400">Kaşe / Islak İmza</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 5. SUB-TAB: INTERNAL TRACKING & SUBCONTRACTORS                 */}
      {/* ------------------------------------------------------------- */}
      {activeSubTab === 'subcontractors' && (
        <div className="space-y-6">
          {/* TOP ANALYTICS BENTO GRID */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-1">
              <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider block">
                Toplam Taşeron Taahhütleri
              </span>
              <div className="text-xl sm:text-2xl font-black font-mono tabular-nums text-slate-900 tracking-tight">
                {subcontractorSummary.totalContract.toLocaleString('tr-TR')} <span className="text-xs font-bold text-slate-500">TL</span>
              </div>
              <p className="text-[10px] text-slate-400 font-medium">
                Aktif şantiyedeki toplam sözleşmeli taşeron iş bedeli.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/40 border border-emerald-100 shadow-2xs space-y-1">
              <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider block">
                Toplam Yapılan Ödemeler
              </span>
              <div className="text-xl sm:text-2xl font-black font-mono tabular-nums text-emerald-900 tracking-tight">
                {subcontractorSummary.totalPaid.toLocaleString('tr-TR')} <span className="text-xs font-bold text-emerald-600">TL</span>
              </div>
              <p className="text-[10px] text-emerald-700 font-medium">
                Taşeronlara bugüne kadar kasa ve bankadan ödenen miktar.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/40 border border-amber-100 shadow-2xs space-y-1">
              <span className="text-[10px] font-black uppercase text-amber-800 tracking-wider block">
                Kalan Finansal Bakiye
              </span>
              <div className="text-xl sm:text-2xl font-black font-mono tabular-nums text-amber-900 tracking-tight">
                {subcontractorSummary.totalRemaining.toLocaleString('tr-TR')} <span className="text-xs font-bold text-amber-600">TL</span>
              </div>
              <p className="text-[10px] text-amber-700 font-medium">
                Sözleşmelere göre taşeronlara yapılacak kalan borç tutarı.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-indigo-50/40 border border-indigo-100 shadow-2xs flex flex-col justify-between min-h-[105px]">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase text-indigo-800 tracking-wider flex items-center justify-between">
                  <span>Ödeme Oranı</span>
                  <span className="font-mono tabular-nums text-xs font-extrabold text-indigo-700">%{subcontractorSummary.paymentProgress}</span>
                </span>
                <div className="w-full bg-indigo-100 h-2 rounded-full overflow-hidden mt-1.5">
                  <div 
                    className="bg-indigo-600 h-full transition-all duration-500 rounded-full" 
                    style={{ width: `${subcontractorSummary.paymentProgress}%` }}
                  />
                </div>
              </div>
              <p className="text-[10px] text-indigo-700 font-medium mt-1">
                Kaba ve ince yapı taşeron hakedişlerinin ödenme yüzdesi.
              </p>
            </div>
          </div>

          {/* ADD NEW SUBCONTRACTOR COLLAPSIBLE PANEL */}
          {isAddSubOpen && (
            <div className="bg-white rounded-2xl border border-emerald-200/80 p-5 shadow-sm space-y-4 animate-fadeIn">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <HardHat className="w-5 h-5 text-emerald-600" />
                  <h3 className="text-sm font-black text-slate-800">Yeni Alt Yüklenici / Taşeron Tanımla</h3>
                </div>
                <button 
                  type="button" 
                  onClick={() => setIsAddSubOpen(false)}
                  className="text-xs font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  Kapat
                </button>
              </div>

              <form onSubmit={handleAddSubcontractor} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Taşeron / Firma Adı</label>
                    <input 
                      type="text"
                      required
                      value={subName}
                      onChange={(e) => setSubName(e.target.value)}
                      placeholder="Örn: Kuzey Yapı Doğrama A.Ş."
                      className="w-full text-xs font-bold px-3.5 py-3 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all duration-200"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Yapacağı İş Kolu / Kategori</label>
                    <input 
                      type="text"
                      required
                      value={subTrade}
                      onChange={(e) => setSubTrade(e.target.value)}
                      placeholder="Örn: PVC Pencere ve Cam Çözümleri"
                      className="w-full text-xs font-bold px-3.5 py-3 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all duration-200"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Yetkili Kişi & İletişim</label>
                    <input 
                      type="text"
                      value={subContact}
                      onChange={(e) => setSubContact(e.target.value)}
                      placeholder="Örn: Serkan Demir (Şantiye Sorumlusu)"
                      className="w-full text-xs font-bold px-3.5 py-3 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all duration-200"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Telefon Numarası</label>
                    <input 
                      type="text"
                      value={subPhone}
                      onChange={(e) => setSubPhone(e.target.value)}
                      placeholder="Örn: 0532 123 45 67"
                      className="w-full text-xs font-bold px-3.5 py-3 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all duration-200"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Toplam Sözleşme Tutarı (TL)</label>
                    <div className="relative flex items-center">
                      <input 
                        type="number"
                        min="0"
                        required
                        value={subContractAmount || ''}
                        onChange={(e) => setSubContractAmount(Math.max(0, parseFloat(e.target.value) || 0))}
                        placeholder="Örn: 750000"
                        className="w-full text-xs font-black font-mono tabular-nums pl-3.5 pr-8 py-3 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all duration-200"
                      />
                      <span className="absolute right-3.5 text-xs font-black text-slate-400 font-mono">TL</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Sözleşme İmza Tarihi</label>
                    <input 
                      type="date"
                      value={subContractDate}
                      onChange={(e) => setSubContractDate(e.target.value)}
                      className="w-full text-xs font-bold px-3.5 py-3 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all duration-200"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">İşe Başlama Tarihi</label>
                    <input 
                      type="date"
                      value={subStartDate}
                      onChange={(e) => setSubStartDate(e.target.value)}
                      className="w-full text-xs font-bold px-3.5 py-3 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all duration-200"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Planlanan İmalat Bitiş Tarihi</label>
                    <input 
                      type="date"
                      value={subEndDatePlanned}
                      onChange={(e) => setSubEndDatePlanned(e.target.value)}
                      className="w-full text-xs font-bold px-3.5 py-3 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all duration-200"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Başlangıç İlerleme Yüzdesi (%)</label>
                    <input 
                      type="number"
                      min="0"
                      max="100"
                      value={subProgress}
                      onChange={(e) => setSubProgress(Math.min(100, Math.max(0, parseInt(e.target.value) || 0)))}
                      placeholder="Örn: 0"
                      className="w-full text-xs font-bold tabular-nums px-3.5 py-3 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all duration-200"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Taşeronun Aktif Durumu</label>
                    <select 
                      value={subStatus}
                      onChange={(e) => setSubStatus(e.target.value as any)}
                      className="w-full text-xs font-bold px-3.5 py-3 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all duration-200"
                    >
                      <option value="not_started">Henüz Başlamadı</option>
                      <option value="in_progress">Aktif Çalışıyor (Şantiyede)</option>
                      <option value="completed">İşini Tamamladı / Devretti</option>
                      <option value="paused">Geçici Olarak Durduruldu / Askıda</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Genel Notlar & Sözleşme Detayları</label>
                    <input 
                      type="text"
                      value={subNotes}
                      onChange={(e) => setSubNotes(e.target.value)}
                      placeholder="Örn: Ödemeler 3 ara hakedişle yapılacaktır."
                      className="w-full text-xs font-bold px-3.5 py-3 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all duration-200"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button 
                    type="button" 
                    onClick={() => setIsAddSubOpen(false)}
                    className="px-4 py-2 text-xs font-bold bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 cursor-pointer animate-scaleIn"
                  >
                    Vazgeç
                  </button>
                  <button 
                    type="submit" 
                    className="px-4 py-2 text-xs font-bold bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 shadow-md shadow-emerald-600/10 cursor-pointer animate-scaleIn"
                  >
                    Taşeronu Kaydet
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* MAIN GRID COLLABORATION VIEW */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* LEFT 2 COLUMNS: LIST OF SUBCONTRACTORS */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                    <span>Aktif Alt Yükleniciler & Sözleşmeler</span>
                    <span className="text-[10px] font-black bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md tabular-nums">
                      {subcontractors.length} Firma
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Projede görevli alt yükleniciler, taahhüt tutarları ve finansal durum hakedişleri.
                  </p>
                </div>
                {!isClientMode && (
                  <button 
                    type="button" 
                    onClick={() => setIsAddSubOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 text-white rounded-xl text-xs font-black hover:bg-emerald-700 shadow-xs transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Yeni Taşeron Ekle</span>
                  </button>
                )}
              </div>

              {subcontractors.length === 0 ? (
                <div className="p-12 border-2 border-dashed border-slate-200 rounded-2xl text-center space-y-2">
                  <HardHat className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-bold text-slate-500">Tanımlı Alt Yüklenici Bulunamadı</p>
                  <p className="text-[11px] text-slate-400">Yeni bir taşeron eklemek için sağ üstteki butona tıklayın.</p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-100 rounded-xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100 text-slate-600 font-bold">
                        <th className="p-3">Taşeron / Firma</th>
                        <th className="p-3">Sözleşme Bedeli</th>
                        <th className="p-3">Ödenen Tutar</th>
                        <th className="p-3">Kalan Borç</th>
                        <th className="p-3 text-center">İş İlerleme</th>
                        <th className="p-3">Durum</th>
                        <th className="p-3 text-right">İşlemler</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subcontractors.map((sub) => {
                        const subPaid = sub.payments.reduce((acc, p) => acc + p.amount, 0);
                        const subRemaining = sub.contractAmount - subPaid;
                        const isSelected = selectedSubcontractorId === sub.id;

                        return (
                          <tr 
                            key={sub.id}
                            onClick={() => setSelectedSubcontractorId(sub.id)}
                            className={`border-b border-slate-50 hover:bg-slate-50/50 cursor-pointer transition-colors ${
                              isSelected ? 'bg-indigo-50/40 hover:bg-indigo-50/50' : ''
                            }`}
                          >
                            <td className="p-3 space-y-1">
                              <div className="font-black text-slate-900 flex items-center gap-1.5">
                                <HardHat className="w-3.5 h-3.5 text-slate-500" />
                                <span>{sub.name}</span>
                              </div>
                              <div className="text-[10px] text-slate-500 font-semibold bg-slate-100 px-2 py-0.5 rounded w-max">
                                {sub.trade}
                              </div>
                            </td>
                            <td className="p-3 font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                              {sub.contractAmount.toLocaleString('tr-TR')} <span className="text-[10px] font-bold text-slate-400">TL</span>
                            </td>
                            <td className="p-3 font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap">
                              {subPaid.toLocaleString('tr-TR')} <span className="text-[10px] font-bold text-emerald-400">TL</span>
                            </td>
                            <td className="p-3 font-mono tabular-nums font-bold text-amber-700 whitespace-nowrap">
                              {subRemaining.toLocaleString('tr-TR')} <span className="text-[10px] font-bold text-amber-400">TL</span>
                            </td>
                            <td className="p-3 text-center space-y-1 min-w-[80px]">
                              <span className="font-mono tabular-nums font-black text-[11px] text-slate-800">%{sub.progressPercent}</span>
                              <div className="w-16 bg-slate-100 h-1 rounded-full overflow-hidden mx-auto">
                                <div 
                                  className="bg-emerald-500 h-full" 
                                  style={{ width: `${sub.progressPercent}%` }}
                                />
                              </div>
                            </td>
                            <td className="p-3">
                              <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md ${
                                sub.status === 'completed' 
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : sub.status === 'in_progress'
                                  ? 'bg-blue-100 text-blue-800'
                                  : sub.status === 'paused'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}>
                                {sub.status === 'completed' ? 'Tamamlandı' : sub.status === 'in_progress' ? 'Çalışıyor' : sub.status === 'paused' ? 'Askıda' : 'Başlamadı'}
                              </span>
                            </td>
                            <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-end gap-1">
                                <button 
                                  type="button"
                                  onClick={() => setSelectedSubcontractorId(sub.id)}
                                  aria-label={`${sub.name} detay ve ödemeleri`}
                                  className={`p-1 text-slate-400 hover:text-indigo-600 rounded hover:bg-slate-100 cursor-pointer ${focusRingClass}`}
                                  title="Detay ve Ödemeler"
                                >
                                  <FileText className="w-4 h-4" />
                                </button>
                                {!isClientMode && (
                                  <button 
                                    type="button"
                                    onClick={() => handleDeleteSubcontractor(sub.id)}
                                    aria-label={`${sub.name} taşeron kaydını sil`}
                                    className={`p-1 text-slate-400 hover:text-red-600 rounded hover:bg-slate-100 cursor-pointer ${focusRingClass}`}
                                    title="Taşeronu Sil"
                                  >
                                    <Trash2 className="w-4 h-4" />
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
              )}
            </div>

            {/* RIGHT COLUMN: INSPECTOR PANEL FOR SELECTED SUBCONTRACTOR */}
            <div className="space-y-6">
              {(() => {
                const selectedSub = subcontractors.find(s => s.id === selectedSubcontractorId);

                if (!selectedSub) {
                  return (
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 text-center space-y-3.5 shadow-2xs h-full flex flex-col justify-center items-center py-16">
                      <div className="p-3 bg-slate-50 text-slate-400 rounded-full">
                        <HardHat className="w-8 h-8" />
                      </div>
                      <div className="space-y-1 max-w-[240px]">
                        <h4 className="text-xs font-black text-slate-800">Taşeron Detay Paneli</h4>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          Ödeme hakediş geçmişi kaydetmek, sözleşme taahhüt detaylarını ve iletişim bilgilerini yönetmek için soldaki tablodan bir taşeron seçin.
                        </p>
                      </div>
                    </div>
                  );
                }

                const subPaid = selectedSub.payments.reduce((acc, p) => acc + p.amount, 0);
                const subRemaining = selectedSub.contractAmount - subPaid;

                return (
                  <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden divide-y divide-slate-100">
                    {/* PANEL HEADER */}
                    <div className="p-5 bg-slate-50/50 space-y-3">
                      <div className="flex items-start justify-between">
                        <div className="space-y-1">
                          <span className="text-[9px] font-black bg-indigo-100 text-indigo-800 px-2.5 py-0.5 rounded uppercase tracking-wide inline-block">
                            {selectedSub.trade}
                          </span>
                          <h4 className="text-xs font-black text-slate-900">{selectedSub.name}</h4>
                        </div>
                        <button 
                          type="button" 
                          onClick={() => setSelectedSubcontractorId(null)}
                          className="text-[10px] font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          Kapat
                        </button>
                      </div>

                      {/* CALL INFO */}
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="bg-white p-2.5 rounded-xl border border-slate-100 space-y-0.5">
                          <span className="text-[9px] text-slate-400 font-bold block">İletişim Yetkilisi</span>
                          <span className="font-bold text-slate-800 truncate block">{selectedSub.contactPerson || 'Belirtilmedi'}</span>
                        </div>
                        <div className="bg-white p-2.5 rounded-xl border border-slate-100 space-y-0.5">
                          <span className="text-[9px] text-slate-400 font-bold block">Telefon</span>
                          <a 
                            href={`tel:${selectedSub.phone}`}
                            className="font-bold text-indigo-600 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Phone className="w-3 h-3 flex-shrink-0" />
                            <span className="truncate">{selectedSub.phone || 'Girilmedi'}</span>
                          </a>
                        </div>
                      </div>
                    </div>

                    {/* INTERACTIVE STATE MODIFIERS */}
                    {!isClientMode && (
                      <div className="p-4 bg-white space-y-3">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 block">İş Tamamlama %</label>
                            <input 
                              type="number"
                              min="0"
                              max="100"
                              value={selectedSub.progressPercent}
                              onChange={(e) => {
                                const val = Math.min(100, Math.max(0, parseInt(e.target.value) || 0));
                                setSubcontractors(prev => prev.map(s => s.id === selectedSub.id ? { ...s, progressPercent: val, status: val === 100 ? 'completed' : s.status } : s));
                              }}
                              className="w-full text-xs font-bold px-3 py-2 rounded-xl border border-slate-200 bg-white"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-slate-500 block">Şantiye Durumu</label>
                            <select 
                              value={selectedSub.status}
                              onChange={(e) => {
                                const val = e.target.value as any;
                                setSubcontractors(prev => prev.map(s => s.id === selectedSub.id ? { ...s, status: val } : s));
                              }}
                              className="w-full text-xs font-bold px-3 py-2 rounded-xl border border-slate-200 bg-white"
                            >
                              <option value="not_started">Başlamadı</option>
                              <option value="in_progress">Çalışıyor</option>
                              <option value="completed">Tamamlandı</option>
                              <option value="paused">Askıda</option>
                            </select>
                          </div>
                        </div>

                        {selectedSub.notes && (
                          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-[10px] text-slate-500 font-medium leading-relaxed">
                            <b>Sözleşme Notu:</b> {selectedSub.notes}
                          </div>
                        )}
                      </div>
                    )}

                    {/* FINANCES COMPARISON */}
                    <div className="p-4 bg-slate-50/30 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 font-bold">Sözleşme Tutarı:</span>
                        <span className="font-mono font-black text-slate-900">{selectedSub.contractAmount.toLocaleString('tr-TR')} TL</span>
                      </div>
                      <div className="flex items-center justify-between text-emerald-700">
                        <span className="font-bold">Ödenen Tutar:</span>
                        <span className="font-mono font-black">{subPaid.toLocaleString('tr-TR')} TL</span>
                      </div>
                      <div className="flex items-center justify-between text-amber-700 pt-1.5 border-t border-slate-100">
                        <span className="font-bold">Kalan Bakiye:</span>
                        <span className="font-mono font-black">{subRemaining.toLocaleString('tr-TR')} TL</span>
                      </div>
                    </div>

                    {/* PAYMENTS HISTORY LIST */}
                    <div className="p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h5 className="text-[10px] font-black text-slate-800 uppercase tracking-wider tabular-nums">
                          Ödeme & Hakediş Geçmişi ({selectedSub.payments.length})
                        </h5>
                        {!isClientMode && (
                          <button 
                            type="button"
                            onClick={() => setIsAddPaymentOpen(!isAddPaymentOpen)}
                            className={`text-[10px] font-black text-indigo-600 hover:text-indigo-800 flex items-center gap-0.5 cursor-pointer rounded px-1 ${focusRingClass}`}
                          >
                            <Plus className="w-3 h-3" />
                            <span>Ödeme Ekle</span>
                          </button>
                        )}
                      </div>

                      {/* COMPACT ADD PAYMENT FORM INLINE */}
                      {isAddPaymentOpen && !isClientMode && (
                        <form 
                          onSubmit={(e) => handleAddPayment(e, selectedSub.id)} 
                          className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-3 space-y-2.5 animate-fadeIn"
                        >
                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-0.5">
                              <label className="text-[9px] font-bold text-slate-600">Ödeme Tutarı (TL)</label>
                              <input 
                                type="number"
                                min="1"
                                required
                                value={payAmount || ''}
                                onChange={(e) => setPayAmount(Math.max(0, parseFloat(e.target.value) || 0))}
                                placeholder="Tutar"
                                className="w-full text-xs font-black px-2 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-hidden"
                              />
                            </div>
                            <div className="space-y-0.5">
                              <label className="text-[9px] font-bold text-slate-600">Ödeme Tarihi</label>
                              <input 
                                type="date"
                                required
                                value={payDate}
                                onChange={(e) => setPayDate(e.target.value)}
                                className="w-full text-xs font-bold px-2 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-hidden"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-0.5">
                              <label className="text-[9px] font-bold text-slate-600">Ödeme Yöntemi</label>
                              <select 
                                value={payType}
                                onChange={(e) => setPayType(e.target.value as any)}
                                className="w-full text-[10px] font-bold px-2 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-hidden"
                              >
                                <option value="bank">Banka Havalesi</option>
                                <option value="cash">Kasa Nakit</option>
                                <option value="check">Şirket Çeki</option>
                                <option value="other">Diğer</option>
                              </select>
                            </div>
                            <div className="space-y-0.5">
                              <label className="text-[9px] font-bold text-slate-600">Açıklama / Hakediş</label>
                              <input 
                                type="text"
                                value={payDescription}
                                onChange={(e) => setPayDescription(e.target.value)}
                                placeholder="Örn: 2. Kat Döşeme Hakedişi"
                                className="w-full text-xs font-bold px-2 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-hidden"
                              />
                            </div>
                          </div>

                          <div className="flex justify-end gap-1.5 pt-1">
                            <button 
                              type="button" 
                              onClick={() => setIsAddPaymentOpen(false)}
                              className="px-2.5 py-1 text-[10px] font-bold bg-slate-200 text-slate-700 rounded-md hover:bg-slate-300 cursor-pointer"
                            >
                              İptal
                            </button>
                            <button 
                              type="submit" 
                              className="px-2.5 py-1 text-[10px] font-black bg-indigo-600 text-white rounded-md hover:bg-indigo-700 shadow-xs cursor-pointer"
                            >
                              Kaydet
                            </button>
                          </div>
                        </form>
                      )}

                      {/* COMPACT PAYMENTS HISTORY ROWS */}
                      {selectedSub.payments.length === 0 ? (
                        <p className="text-[11px] text-slate-400 text-center py-4 bg-slate-50 rounded-xl border border-dashed border-slate-100">
                          Henüz hiçbir ödeme veya avans kaydı yapılmadı.
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                          {selectedSub.payments.map((p) => (
                            <div 
                              key={p.id}
                              className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-100 hover:bg-slate-100/50 transition-colors"
                            >
                              <div className="space-y-0.5 min-w-0 flex-1 pr-2">
                                <div className="text-[11px] font-black text-slate-800 flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono text-emerald-700">{p.amount.toLocaleString('tr-TR')} TL</span>
                                  <span className="text-[9px] bg-indigo-100 text-indigo-800 px-1.5 py-0.2 rounded font-bold">{p.paymentTypeLabel}</span>
                                </div>
                                <div className="text-[10px] text-slate-500 font-medium truncate">
                                  {p.description} &bull; <span className="text-slate-400 font-semibold">{p.date}</span>
                                </div>
                              </div>
                              {!isClientMode && (
                                <button 
                                  type="button"
                                  onClick={() => handleDeletePayment(selectedSub.id, p.id)}
                                  aria-label={`${p.description} ödeme kaydını sil`}
                                  className={`p-1 text-slate-400 hover:text-red-600 rounded-md cursor-pointer hover:bg-white flex-shrink-0 ${focusRingClass}`}
                                  title="Ödeme Kaydını Sil"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL 1: RESET CONSTRUCTION STAGES & TIMELINE MODAL           */}
      {/* ------------------------------------------------------------- */}
      {isResetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in print:hidden">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5 animate-scale-up">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">
                    İnşaat Aşamaları ve Takvim Sıfırlama
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    {params.projectName || params.projectAddress || 'Mevcut Şantiye'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsResetModalOpen(false)}
                aria-label="Sıfırlama penceresini kapat"
                className={`w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center text-sm font-bold transition cursor-pointer ${focusRingClass}`}
              >
                &times;
              </button>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 space-y-1">
              <p className="font-extrabold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Bu işlem şantiye ilerleme durumunu yeniden yapılandırır.</span>
              </p>
              <p className="text-[11px] text-amber-800 leading-relaxed">
                Aşağıdaki sıfırlama türünü seçip onayladığınızda, seçilen şantiyenin 12 aşaması güncellenecektir.
              </p>
            </div>

            {/* Reset Mode Selection */}
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-slate-800 block">
                Sıfırlama Şablonunu Seçin:
              </label>

              <label
                onClick={() => setResetModeOption('clean')}
                className={`p-3.5 rounded-2xl border flex items-start gap-3 cursor-pointer transition ${
                  resetModeOption === 'clean'
                    ? 'bg-indigo-50/80 border-indigo-400 ring-2 ring-indigo-500/20'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <input
                  type="radio"
                  name="resetOption"
                  checked={resetModeOption === 'clean'}
                  onChange={() => setResetModeOption('clean')}
                  className="mt-0.5 text-indigo-600"
                />
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-extrabold text-slate-900">%0 Temiz Şantiye Başlangıcı</span>
                    <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-emerald-100 text-emerald-800">
                      Önerilen
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    Tüm 12 inşaat aşamasını <b>%0</b> durumuna çeker, işaretlenmiş alt görevleri temizler ve bugünün tarihinden itibaren sözleşme süresine ({totalMonths} ay) göre gerçekçi yeni bir şantiye takvimi oluşturur.
                  </p>
                </div>
              </label>

              <label
                onClick={() => setResetModeOption('demo')}
                className={`p-3.5 rounded-2xl border flex items-start gap-3 cursor-pointer transition ${
                  resetModeOption === 'demo'
                    ? 'bg-indigo-50/80 border-indigo-400 ring-2 ring-indigo-500/20'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <input
                  type="radio"
                  name="resetOption"
                  checked={resetModeOption === 'demo'}
                  onChange={() => setResetModeOption('demo')}
                  className="mt-0.5 text-indigo-600"
                />
                <div className="space-y-0.5">
                  <span className="text-xs font-extrabold text-slate-900">Örnek Demo Takvimi</span>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    Örnek imalat yüzdeleri (kaba yapı devam eden, ruhsat tamamlanan vb.) içeren tanıtım verisini yükler.
                  </p>
                </div>
              </label>
            </div>

            {/* Checkbox to also clear logs */}
            <label className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={resetLogsOption}
                onChange={(e) => setResetLogsOption(e.target.checked)}
                className="rounded text-indigo-600"
              />
              <span>Şantiye bültenlerini ve haftalık rapor geçmişini de temizle</span>
            </label>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsResetModalOpen(false)}
                className={`px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition cursor-pointer ${focusRingClass}`}
              >
                Vazgeç
              </button>

              <button
                type="button"
                onClick={() => handleExecuteReset(resetModeOption)}
                className={`px-5 py-2.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-xl text-xs font-extrabold shadow-md shadow-rose-600/20 transition cursor-pointer flex items-center gap-1.5 ${focusRingClass}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Sıfırlamayı Onayla & Uygula</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL 2: ADD NEW CONCURRENT CONSTRUCTION SITE / PROJECT        */}
      {/* ------------------------------------------------------------- */}
      {isNewProjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in print:hidden">
          <div className="w-full max-w-lg bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5 animate-scale-up max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <PlusCircle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">
                    Yeni Şantiye / İnşaat Projesi Başlat
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Portföye ekleyin, eşzamanlı olarak bağımsız yönetin
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsNewProjectModalOpen(false)}
                aria-label="Yeni şantiye penceresini kapat"
                className={`w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center text-sm font-bold transition cursor-pointer ${focusRingClass}`}
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleCreateNewSite} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">
                  Proje / Şantiye Adı
                </label>
                <input
                  type="text"
                  value={newSiteName}
                  onChange={(e) => setNewSiteName(e.target.value)}
                  placeholder="Örn: Moda Kentsel Dönüşüm Projesi"
                  className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700">
                  Şantiye Adresi / Ada-Parsel <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newSiteAddress}
                  onChange={(e) => setNewSiteAddress(e.target.value)}
                  placeholder="Örn: Kadıköy Caferağa Mah. Moda Cad. No: 42 (Ada 124 / Parsel 8)"
                  className="w-full text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Sözleşme Süresi (Ay)
                  </label>
                  <input
                    type="number"
                    min="6"
                    max="48"
                    value={newSiteMonths}
                    onChange={(e) => setNewSiteMonths(Math.max(6, parseInt(e.target.value) || 12))}
                    className="w-full text-xs font-bold tabular-nums px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Taban Oturumu (m²)
                  </label>
                  <input
                    type="number"
                    min="50"
                    max="5000"
                    value={newSiteBaseArea}
                    onChange={(e) => setNewSiteBaseArea(Math.max(50, parseInt(e.target.value) || 120))}
                    className="w-full text-xs font-bold tabular-nums px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Kat Sayısı
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={newSiteFloorCount}
                    onChange={(e) => setNewSiteFloorCount(Math.max(1, parseInt(e.target.value) || 5))}
                    className="w-full text-xs font-bold tabular-nums px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-700">
                    Kat Başı Daire Sayısı
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={newSiteFlatsPerFloor}
                    onChange={(e) => setNewSiteFlatsPerFloor(Math.max(1, parseInt(e.target.value) || 2))}
                    className="w-full text-xs font-bold tabular-nums px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white"
                  />
                </div>
              </div>

              {/* Dynamic summary */}
              <div className="bg-indigo-50/70 p-3.5 rounded-2xl border border-indigo-100 flex items-center justify-between text-xs tabular-nums">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Hesaplanan Hacim</span>
                  <span className="font-extrabold text-slate-800">
                    {newSiteFloorCount * newSiteFlatsPerFloor} Bağımsız Bölüm &bull; {Math.round(newSiteBaseArea * newSiteFloorCount * 1.35)} m² İnşaat
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Başlangıç Durumu</span>
                  <span className="font-extrabold text-emerald-700">%0 Temiz Takvim</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsNewProjectModalOpen(false)}
                  className={`px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition cursor-pointer ${focusRingClass}`}
                >
                  İptal
                </button>

                <button
                  type="submit"
                  className={`px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white rounded-xl text-xs font-extrabold shadow-md shadow-indigo-600/20 transition cursor-pointer flex items-center gap-1.5 ${focusRingClass}`}
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Şantiyeyi Başlat & Portföye Ekle</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={pendingDeleteAction !== null}
        title={
          pendingDeleteAction?.kind === 'log'
            ? 'Şantiye Bültenini Sil'
            : pendingDeleteAction?.kind === 'subcontractor'
            ? 'Taşeron Kaydını Sil'
            : pendingDeleteAction?.kind === 'payment'
            ? 'Ödeme Kaydını Sil'
            : 'Şantiye Projesini Sil'
        }
        message={
          pendingDeleteAction?.kind === 'log'
            ? `"${pendingDeleteAction.title}" şantiye günlüğü kaydını silmek istediğinize emin misiniz?`
            : pendingDeleteAction?.kind === 'subcontractor'
            ? `"${pendingDeleteAction.name}" taşeron kaydını ve yapılan tüm ödeme geçmişini silmek istediğinize emin misiniz?`
            : pendingDeleteAction?.kind === 'payment'
            ? `"${pendingDeleteAction.description}" ödeme kaydını silmek istediğinize emin misiniz?`
            : pendingDeleteAction?.kind === 'site'
            ? `"${pendingDeleteAction.name}" şantiyesini ve tüm verilerini silmek istediğinize emin misiniz?`
            : ''
        }
        confirmLabel="Evet, Sil"
        cancelLabel="Vazgeç"
        isDestructive
        theme={theme}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDeleteAction(null)}
      />
    </div>
  );
};
