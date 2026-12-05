import { ProposalStatus, SavedProjectData } from '../types';

export type ProjectStatusBucket = 'active_site' | 'presented' | 'draft' | 'archived';
export type ProjectFilterStatus = 'all' | ProjectStatusBucket;

export const resolveProjectStatus = (proj: SavedProjectData): ProposalStatus => {
  const status = proj.params?.proposalStatus;
  if (status === 'archived') return 'archived';
  if (status === 'active_site') return 'active_site';
  if (status === 'contracted') return 'contracted';
  if (status === 'accepted') return 'accepted';
  if (status === 'rejected') return 'rejected';
  if (status === 'presented') return 'presented';
  if (status === 'in_review') return 'in_review';
  if (proj.params?.isOfferAccepted) return 'active_site';
  return 'draft';
};

export const getProjectStatusBucket = (status: ProposalStatus): ProjectStatusBucket => {
  if (status === 'active_site' || status === 'contracted' || status === 'accepted') {
    return 'active_site';
  }
  if (status === 'presented' || status === 'in_review') {
    return 'presented';
  }
  if (status === 'archived' || status === 'rejected') {
    return 'archived';
  }
  return 'draft';
};

export const matchesProjectStatusFilter = (
  proj: SavedProjectData,
  filter: ProjectFilterStatus
): boolean => {
  if (filter === 'all') return true;
  return getProjectStatusBucket(resolveProjectStatus(proj)) === filter;
};

export const isProjectAcceptedOrActive = (proj: SavedProjectData): boolean =>
  getProjectStatusBucket(resolveProjectStatus(proj)) === 'active_site';

export const getProjectStatusMeta = (
  status: ProposalStatus,
  isDark = false
): { label: string; textClass: string } => {
  switch (status) {
    case 'active_site':
      return {
        label: 'Aktif Şantiye',
        textClass: isDark ? 'text-emerald-400 font-semibold' : 'text-emerald-700 font-semibold',
      };
    case 'contracted':
      return {
        label: 'Sözleşmeli',
        textClass: isDark ? 'text-indigo-400 font-semibold' : 'text-indigo-700 font-semibold',
      };
    case 'accepted':
      return {
        label: 'Kabul Edildi',
        textClass: isDark ? 'text-emerald-400 font-medium' : 'text-emerald-700 font-medium',
      };
    case 'rejected':
      return {
        label: 'Reddedildi',
        textClass: isDark ? 'text-rose-400 font-medium' : 'text-rose-700 font-medium',
      };
    case 'presented':
      return {
        label: 'Teklif Sunuldu',
        textClass: isDark ? 'text-amber-400 font-semibold' : 'text-amber-700 font-semibold',
      };
    case 'in_review':
      return {
        label: 'İncelemede',
        textClass: isDark ? 'text-violet-400 font-medium' : 'text-violet-700 font-medium',
      };
    case 'archived':
      return {
        label: 'Arşiv',
        textClass: isDark ? 'text-slate-400 font-medium' : 'text-slate-500 font-medium',
      };
    default:
      return {
        label: 'Taslak',
        textClass: isDark ? 'text-slate-300 font-medium' : 'text-slate-600 font-medium',
      };
  }
};

export const getProjectModelLabel = (model?: string): string => {
  if (model === 'contractorShare') return 'Kat Karşılığı';
  if (model === 'urbanTransformation') return 'Kentsel Dönüşüm';
  if (model === 'turnkey') return 'Anahtar Teslim';
  if (model === 'cash') return 'Nakit / Hakediş';
  return 'Müteahhitlik';
};

export const getProjectFlatCount = (proj: SavedProjectData): number =>
  Number(proj.results?.flatCount || proj.params?.flatCount || 0);

export const getProjectTimestamp = (proj: SavedProjectData): number => {
  const raw = proj.updatedAt || proj.savedAt;
  if (!raw) return 0;
  const parsed = new Date(raw).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
};

export const formatProjectDate = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

export const formatCompactCurrency = (amount: number): string => {
  if (!amount || !Number.isFinite(amount)) return '0 ₺';
  return `${Math.round(amount).toLocaleString('tr-TR')} ₺`;
};

export const formatShortBudget = (amount: number): string => {
  if (!amount || !Number.isFinite(amount)) return '0 ₺';
  if (Math.abs(amount) >= 1_000_000) {
    return `${(amount / 1_000_000).toLocaleString('tr-TR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}M ₺`;
  }
  return `${Math.round(amount).toLocaleString('tr-TR')} ₺`;
};

export interface PortfolioMetrics {
  totalProjects: number;
  activeAndAccepted: number;
  activeSites: number;
  contractedCount: number;
  acceptedCount: number;
  presentedCount: number;
  draftCount: number;
  archivedCount: number;
  totalPortfolioArea: number;
  totalFlats: number;
  activePortfolioBudget: number;
  totalPortfolioBudget: number;
}

export const aggregatePortfolioMetrics = (
  projects: readonly SavedProjectData[]
): PortfolioMetrics => {
  let activeSites = 0;
  let contractedCount = 0;
  let acceptedCount = 0;
  let presentedCount = 0;
  let draftCount = 0;
  let archivedCount = 0;
  let totalPortfolioArea = 0;
  let totalFlats = 0;
  let activePortfolioBudget = 0;
  let totalPortfolioBudget = 0;

  for (const proj of projects) {
    const status = resolveProjectStatus(proj);
    const bucket = getProjectStatusBucket(status);
    const area = Number(proj.results?.totalArea || 0);
    const flats = getProjectFlatCount(proj);
    const budget = Number(proj.results?.grandTotal || 0);

    if (bucket === 'active_site') {
      if (status === 'active_site') activeSites += 1;
      else if (status === 'contracted') contractedCount += 1;
      else acceptedCount += 1;
    } else if (bucket === 'presented') {
      presentedCount += 1;
    } else if (bucket === 'archived') {
      archivedCount += 1;
    } else {
      draftCount += 1;
    }

    totalFlats += flats;
    totalPortfolioBudget += budget;

    if (bucket !== 'archived') {
      totalPortfolioArea += area;
      activePortfolioBudget += budget;
    }
  }

  return {
    totalProjects: projects.length,
    activeAndAccepted: activeSites + contractedCount + acceptedCount,
    activeSites,
    contractedCount,
    acceptedCount,
    presentedCount,
    draftCount,
    archivedCount,
    totalPortfolioArea,
    totalFlats,
    activePortfolioBudget,
    totalPortfolioBudget,
  };
};
