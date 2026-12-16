import {
  FileText,
  FileSpreadsheet,
  ScrollText,
  BarChart3,
  Box,
  Compass,
  Building,
  Users,
  Building2,
  Activity,
  Briefcase,
  Layers,
  Home,
  DollarSign,
  Hammer,
  LucideIcon
} from 'lucide-react';

export type TabId = 'profile' | 'malikler' | 'tamamlanan' | 'kurulum' | 'model' | 'sartname' | 'maliyet' | 'surec' | 'raporlar' | 'teklif' | 'sozlesme' | 'gecmis';

export type TabCategoryId = 'contractor_core' | 'project_studio';

export interface SubTabConfig {
  id: string;
  label: string;
  step?: number;
}

export interface WorkbenchStageMeta {
  id: number;
  subTabId: string;
  title: string;
  desc: string;
  icon: LucideIcon;
}

export const WORKBENCH_STAGES: WorkbenchStageMeta[] = [
  { id: 1, subTabId: 'step-1', title: '1. Müşteri ve Proje Tanımlama', desc: 'Kimlik, adres ve sözleşme modeli', icon: Home },
  { id: 2, subTabId: 'step-2', title: '2. Arsa ve İmar Analizi', desc: 'Parsel, oturum, TAKS/KAKS, imar', icon: Compass },
  { id: 3, subTabId: 'step-3', title: '3. Mimari Tasarım ve Yapılandırma', desc: 'Kat, daire, bodrum, çatı ve çıkma', icon: Layers },
  { id: 4, subTabId: 'step-4', title: '4. Malik Kayıt, Tahsis ve Paylaşım', desc: 'Malik defteri, kat dağılımı ve haklar', icon: Users },
  { id: 5, subTabId: 'step-5', title: '5. 3D Tasarım ve Görselleştirme', desc: '3D model, cephe ve güneş analizi', icon: Box },
  { id: 6, subTabId: 'step-6', title: '6. Teknik Şartname ve Metraj', desc: 'Şartname, keşif ve donanım', icon: FileSpreadsheet },
  { id: 7, subTabId: 'step-7', title: '7. Maliyet ve Fizibilite', desc: 'Birim m² fiyatı, bütçe ve CFO', icon: DollarSign },
  { id: 8, subTabId: 'step-8', title: '8. Teklif ve Sözleşme', desc: 'Müşteri teklifi ve sözleşme', icon: FileText },
  { id: 9, subTabId: 'step-9', title: '9. Proje ve Şantiye Yönetimi', desc: 'İcra, taşeron ve arşiv', icon: Hammer },
];

export interface TabConfig {
  id: TabId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  visible: boolean;
  order: number;
  category: TabCategoryId;
  subTabs?: SubTabConfig[];
}

export const TAB_CATEGORIES: { id: TabCategoryId; label: string; badge: string }[] = [
  { id: 'contractor_core', label: 'Şirket Yönetim Merkezi', badge: 'Ana Sayfa & Portföy' },
  { id: 'project_studio', label: 'Aktif Proje Stüdyosu', badge: 'Kronolojik Proje Akışı' },
];

export const DEFAULT_TABS: TabConfig[] = [
  // CATEGORY 1: ŞİRKET YÖNETİM MERKEZİ (ŞİRKET ANA SAYFASI, FİNANSAL PİYASA & PORTFÖY)
  { id: 'profile', label: 'Firma Ana Sayfası, Piyasa Verileri & Projeler', shortLabel: 'Firma Ana Sayfası', icon: Building, visible: true, order: 0, category: 'contractor_core' },
  { id: 'gecmis', label: 'Proje Arşivi & Kayıtlı Projeler', shortLabel: 'Proje Arşivi', icon: Building2, visible: true, order: 1, category: 'contractor_core' },
  { id: 'tamamlanan', label: 'Referans Tamamlanan Projeler', shortLabel: 'Referanslar', icon: Briefcase, visible: true, order: 2, category: 'contractor_core' },

  // CATEGORY 2: AKTİF PROJE HESAPLAMA VE İCRA STÜDYOSU (9 ADIMLI YENİ İŞ AKIŞI)
  { 
    id: 'kurulum', 
    label: 'Proje Çalışma Masası',
    shortLabel: 'Proje Çalışma Masası',
    icon: Compass, 
    visible: false, 
    order: 3,
    category: 'project_studio',
    subTabs: WORKBENCH_STAGES.map((stage) => ({
      id: stage.subTabId,
      label: stage.title,
      step: stage.id,
    })),
  },
  { id: 'malikler', label: 'Müşteriler & Proje Malikleri (CRM)', shortLabel: 'Malik Paylaşımı', icon: Users, visible: false, order: 4, category: 'project_studio' },
  { id: 'model', label: '3D Tasarım ve Görselleştirme', shortLabel: '3D Tasarım', icon: Box, visible: false, order: 5, category: 'project_studio' },
  { id: 'sartname', label: 'Teknik Şartname & Standartlar', shortLabel: 'Teknik Şartname', icon: FileSpreadsheet, visible: false, order: 6, category: 'project_studio' },
  { id: 'maliyet', label: 'Detaylı Maliyet & Metraj Analizi', shortLabel: 'Maliyet Analizi', icon: BarChart3, visible: false, order: 7, category: 'project_studio' },
  { id: 'raporlar', label: 'Yönetici Finansal Raporu (CFO)', shortLabel: 'Yönetici Raporu', icon: BarChart3, visible: false, order: 8, category: 'project_studio' },
  { id: 'teklif', label: 'Resmi Teklif Mektubu (PDF)', shortLabel: 'Teklif Çıktısı', icon: FileText, visible: false, order: 9, category: 'project_studio' },
  { id: 'sozlesme', label: 'Resmi Yapım Sözleşmesi', shortLabel: 'Sözleşme Metni', icon: ScrollText, visible: false, order: 10, category: 'project_studio' },
  { id: 'surec', label: 'İnşaat Aşamaları & Canlı Şantiye İcra', shortLabel: 'Şantiye & Süreç', icon: Activity, visible: false, order: 11, category: 'project_studio' },
];

export const STANDALONE_TAB_TO_WORKBENCH_STAGE: Partial<Record<TabId, number>> = {
  malikler: 4,
  model: 5,
  sartname: 6,
  maliyet: 7,
  raporlar: 7,
  teklif: 8,
  sozlesme: 8,
  surec: 9,
};

export function isProjectStudioTab(tabId: TabId): boolean {
  return tabId === 'kurulum' || STANDALONE_TAB_TO_WORKBENCH_STAGE[tabId] !== undefined;
}

export function resolveSidebarActiveStage(activeTab: TabId, requestedSetupStep?: number): number | null {
  if (activeTab === 'kurulum') {
    return requestedSetupStep ?? 1;
  }
  return STANDALONE_TAB_TO_WORKBENCH_STAGE[activeTab] ?? null;
}

export interface SerializedTabConfig {
  id: TabId;
  visible: boolean;
  order: number;
  label: string;
  shortLabel: string;
}

const LEGACY_WORKBENCH_LABELS = new Set([
  '1. Proje Çalışma Masası',
  '1. Çalışma Masası',
]);

export function serializeTabsConfig(tabs: readonly TabConfig[]): SerializedTabConfig[] {
  return tabs.map((tab, index) => ({
    id: tab.id,
    visible: Boolean(tab.visible),
    order: typeof tab.order === 'number' && Number.isFinite(tab.order) ? tab.order : index,
    label: tab.label,
    shortLabel: tab.shortLabel,
  }));
}

export function mergeSavedTabsConfig(savedTabs: unknown): TabConfig[] {
  if (!Array.isArray(savedTabs)) {
    return DEFAULT_TABS.map((tab, index) => ({ ...tab, order: index }));
  }

  const byId = new Map<string, Partial<SerializedTabConfig>>();
  for (const item of savedTabs) {
    if (item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string') {
      byId.set((item as { id: string }).id, item as Partial<SerializedTabConfig>);
    }
  }

  const merged = DEFAULT_TABS.map((defaultTab, defaultIndex) => {
    const saved = byId.get(defaultTab.id);
    if (!saved) {
      return { ...defaultTab, order: defaultIndex };
    }

    const rawLabel = typeof saved.label === 'string' ? saved.label.trim().slice(0, 120) : '';
    const rawShortLabel = typeof saved.shortLabel === 'string' ? saved.shortLabel.trim().slice(0, 60) : '';

    const normalizedLabel =
      rawLabel && !(defaultTab.id === 'kurulum' && LEGACY_WORKBENCH_LABELS.has(rawLabel))
        ? rawLabel
        : defaultTab.label;
    const normalizedShortLabel =
      rawShortLabel && !(defaultTab.id === 'kurulum' && LEGACY_WORKBENCH_LABELS.has(rawShortLabel))
        ? rawShortLabel
        : defaultTab.shortLabel;

    return {
      ...defaultTab,
      visible: typeof saved.visible === 'boolean' ? saved.visible : defaultTab.visible,
      order: typeof saved.order === 'number' && Number.isFinite(saved.order) ? saved.order : defaultIndex,
      label: normalizedLabel,
      shortLabel: normalizedShortLabel,
    };
  });

  const defaultOrderById = new Map<TabId, number>(DEFAULT_TABS.map((t, idx) => [t.id, idx]));
  merged.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return (defaultOrderById.get(a.id) ?? 0) - (defaultOrderById.get(b.id) ?? 0);
  });

  // Safety guard: ensure at least one core navigation tab stays visible
  const hasVisibleCore = merged.some((tab) => tab.category === 'contractor_core' && tab.visible);
  if (!hasVisibleCore) {
    const profileTab = merged.find((tab) => tab.id === 'profile');
    if (profileTab) profileTab.visible = true;
  }

  return merged.map((tab, index) => ({ ...tab, order: index }));
}


