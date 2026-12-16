import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback, Suspense } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Settings2,
  Menu as MenuIcon,
  Check,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Header } from './components/Header';
import { SidebarNav } from './components/SidebarNav';
import { AdminLicenseManager } from './components/AdminLicenseManager';
import { CompactSummaryBar } from './components/CompactSummaryBar';
import { TabLoadingSkeleton } from './components/TabLoadingSkeleton';

import { ErrorBoundary } from './components/ErrorBoundary';
import { useFirebaseSync } from './context/FirebaseSyncContext';
import { getSafeProjectKey, getLegacySafeProjectKey, resolveProjectProgressKeys } from './utils/syncKeys';

// Primary tabs imported directly for instant, rock-solid mobile & Safari initial paint
import { ProjectSetupTab } from './components/ProjectSetupTab';
import { LiteMobileView } from './components/LiteMobileView';
import { ProjectTransferModal } from './components/ProjectTransferModal';
import {
  evaluateWorkbenchProject,
  WorkbenchNavigationRequest,
  WorkbenchStageNavigationOptions,
  WorkbenchEvaluation,
  isStage6CostFocusField,
  resolveGuardedStageTarget,
  resolveGuardedTabTarget,
  buildStageReviewStampPatch,
} from './components/ProjectWorkbench/WorkbenchLiveSummary';

// Resilient lazy loader for secondary tabs that retries once on network hiccups
function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return React.lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      console.warn('Sekme modülü yüklenirken ağ gecikmesi, tekrar deneniyor...', err);
      await new Promise((res) => setTimeout(res, 1200));
      return await factory();
    }
  });
}

const BuildingModelTab = lazyWithRetry(() => import('./components/BuildingModelTab').then(m => ({ default: m.BuildingModelTab })));
const CostDetailsTab = lazyWithRetry(() => import('./components/CostDetailsTab').then(m => ({ default: m.CostDetailsTab })));
const OwnersTab = lazyWithRetry(() => import('./components/OwnersTab').then(m => ({ default: m.OwnersTab })));
const Stage8OfferContractWorkspace = lazyWithRetry(() => import('./components/Stage8OfferContract/Stage8OfferContractWorkspace').then(m => ({ default: m.Stage8OfferContractWorkspace })));
const ConstructionProgressTab = lazyWithRetry(() => import('./components/ConstructionProgressTab').then(m => ({ default: m.ConstructionProgressTab })));
const SpecificationTab = lazyWithRetry(() => import('./components/SpecificationTab').then(m => ({ default: m.SpecificationTab })));
const AdminReportTab = lazyWithRetry(() => import('./components/AdminReportTab').then(m => ({ default: m.AdminReportTab })));
const CompanyProfileTab = lazyWithRetry(() => import('./components/CompanyProfileTab').then(m => ({ default: m.CompanyProfileTab })));
const CompletedProjectsTab = lazyWithRetry(() => import('./components/CompletedProjectsTab').then(m => ({ default: m.CompletedProjectsTab })));
const HistoryTab = lazyWithRetry(() => import('./components/HistoryTab').then(m => ({ default: m.HistoryTab })));
const MenuSettingsModal = lazyWithRetry(() => import('./components/MenuSettingsModal').then(m => ({ default: m.MenuSettingsModal })));

import {
  DEFAULT_TABS,
  TabConfig,
  TabId,
  TAB_CATEGORIES,
  STANDALONE_TAB_TO_WORKBENCH_STAGE,
  isProjectStudioTab,
  mergeSavedTabsConfig,
  resolveSidebarActiveStage,
  serializeTabsConfig,
} from './config/tabs';


import { DEFAULT_PARAMS, calculateProject, synchronizeFlats, calculateFlatCount, calculateCantileverDetails, getInitialProjectParams } from './utils/calculatorEngine';
import { DEFAULT_BUILDING_PARAMS, getInitialBuildingModelParams } from './utils/buildingModelUtils';
import { calculateFootprint } from './utils/footprintUtils';
import { mergeProjectLists, shouldApplyCloudActiveState } from './utils/syncKeys';
import {
  ARCHIVE_RETAIN_PURGE_ID,
  getArchiveDeletionKeys,
  getCurrentArchiveProjects,
  getProjectDeletionKeys,
  isArchiveProjectDeleted,
  isLegacyAutomaticArchiveEntry,
  isProjectDeletedByMarkers,
  isRetainedArchiveProject,
  mergeCompletedPurges,
  mergeDeletionMarkers,
  partitionProjectsForRetainPurge,
  removeMatchingArchiveProjects,
  sanitizeCompletedPurges,
  sanitizeDeletionMarkers,
} from './utils/projectArchive';
import {
  applyCalculatorParamsUpdate,
  applyBuildingModelUpdateToProjectParams,
  sanitizeContractorFlatIds,
  syncFlatsContractorShareFlags,
  syncProjectParamsToBuildingModel,
} from './utils/workflowConsistencyUtils';
import { isProjectAddressSaved } from './utils/workbenchHelpers';
import {
  ProjectParams,
  CalculationResult,
  SavedProjectData,
  BuildingModelParams,
  AppTheme,
} from './types';

import { useCompanyProfile } from './context/CompanyProfileContext';
import { projectBasePrices } from './utils/companyPrices';
import { latestExchange } from './hooks/useMarketData';

const ARCHIVE_DELETED_STORAGE_KEY = 'ab_yapi_archive_deleted';
const COMPLETED_PURGES_STORAGE_KEY = 'ab_yapi_completed_archive_purges';
const PROGRESS_ALIAS_STORAGE_KEY = 'ab_yapi_progress_key_aliases_v1';
const PROGRESS_STORAGE_SUFFIXES = [
  'stages',
  'logs',
  'subcontractors',
  'notif_history',
  'contract_date',
  'target_date',
  'offer_accepted',
] as const;

let hasCheckedLocalRetainPurge = false;

function readLocalDeletionMarkers(): Record<string, string> {
  try {
    const stored = localStorage.getItem(ARCHIVE_DELETED_STORAGE_KEY);
    const parsed = stored ? JSON.parse(stored) : {};
    return sanitizeDeletionMarkers(parsed);
  } catch {
    return {};
  }
}

function writeLocalDeletionMarkers(markers: Record<string, string>): boolean {
  try {
    localStorage.setItem(
      ARCHIVE_DELETED_STORAGE_KEY,
      JSON.stringify(sanitizeDeletionMarkers(markers))
    );
    return true;
  } catch {
    return false;
  }
}

function readLocalCompletedPurges(): string[] {
  try {
    const stored = localStorage.getItem(COMPLETED_PURGES_STORAGE_KEY);
    const parsed = stored ? JSON.parse(stored) : [];
    return sanitizeCompletedPurges(parsed);
  } catch {
    return [];
  }
}

function writeLocalCompletedPurges(purges: string[]): void {
  try {
    localStorage.setItem(
      COMPLETED_PURGES_STORAGE_KEY,
      JSON.stringify(sanitizeCompletedPurges(purges))
    );
  } catch {
    // Ignore storage errors
  }
}

function getProjectProgressCandidateKeys(project: SavedProjectData): string[] {
  return resolveProjectProgressKeys({
    projectAddress: project.projectAddress,
    projectName: project.params?.projectName,
    proposalNumber: project.params?.offerMeta?.proposalNumber,
    registerAliases: false,
  }).candidateKeys;
}

function cleanupLocalProgressForPurgedProjects(
  purgedProjects: SavedProjectData[],
  retainedProjects: SavedProjectData[]
): boolean {
  const retainedKeys = new Set(retainedProjects.flatMap(getProjectProgressCandidateKeys));
  const purgedKeys = new Set<string>();
  let hadError = false;

  for (const project of purgedProjects) {
    for (const key of getProjectProgressCandidateKeys(project)) {
      if (!key || retainedKeys.has(key)) continue;
      purgedKeys.add(key);
      for (const suffix of PROGRESS_STORAGE_SUFFIXES) {
        try {
          localStorage.removeItem(`ab_yapi_progress_${key}_${suffix}`);
        } catch {
          hadError = true;
        }
      }
      try {
        localStorage.removeItem(`ab_yapi_offer_3d_${key}`);
        localStorage.removeItem(`ab_yapi_offer_3d_preview_${key}`);
      } catch {
        hadError = true;
      }
    }
  }

  if (purgedKeys.size > 0) {
    try {
      const rawAliases = localStorage.getItem(PROGRESS_ALIAS_STORAGE_KEY);
      if (rawAliases) {
        const parsed = JSON.parse(rawAliases);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const nextAliases: Record<string, string[]> = {};
          for (const [token, list] of Object.entries(parsed as Record<string, unknown>)) {
            if (purgedKeys.has(token) && !retainedKeys.has(token)) continue;
            if (!Array.isArray(list)) continue;
            const filtered = list.filter(
              (entry): entry is string =>
                typeof entry === 'string' && (!purgedKeys.has(entry) || retainedKeys.has(entry))
            );
            if (filtered.length > 0) {
              nextAliases[token] = filtered;
            }
          }
          localStorage.setItem(PROGRESS_ALIAS_STORAGE_KEY, JSON.stringify(nextAliases));
        }
      }
    } catch {
      hadError = true;
    }
  }

  return hadError;
}

function runOneTimeLocalRetainPurge(): void {
  try {
    const completed = readLocalCompletedPurges();
    if (completed.includes(ARCHIVE_RETAIN_PURGE_ID)) {
      return;
    }

    const nowIso = new Date().toISOString();
    const markers = readLocalDeletionMarkers();
    let keptProjects: SavedProjectData[] = [];
    let purgedProjects: SavedProjectData[] = [];

    const rawHistory = localStorage.getItem('ab_yapi_history');
    if (rawHistory) {
      const parsed = JSON.parse(rawHistory);
      if (Array.isArray(parsed)) {
        const partition = partitionProjectsForRetainPurge(parsed);
        keptProjects = partition.kept;
        purgedProjects = partition.purged;

        for (const project of purgedProjects) {
          for (const key of getProjectDeletionKeys(project)) {
            markers[key] = nowIso;
          }
        }
        localStorage.setItem('ab_yapi_history', JSON.stringify(keptProjects));
        cleanupLocalProgressForPurgedProjects(purgedProjects, keptProjects);
      }
    }

    const rawLastParams = localStorage.getItem('ab_yapi_last_params');
    if (rawLastParams) {
      try {
        const parsedParams = JSON.parse(rawLastParams);
        const rawAddr = typeof parsedParams?.projectAddress === 'string' ? parsedParams.projectAddress.trim() : '';
        const isBlankOrDefault = !rawAddr || rawAddr === 'Yeni Kentsel Dönüşüm Projesi';
        if (
          !isBlankOrDefault &&
          !isRetainedArchiveProject({ projectAddress: rawAddr, params: parsedParams })
        ) {
          for (const key of getProjectDeletionKeys({ projectAddress: rawAddr, params: parsedParams })) {
            markers[key] = nowIso;
          }
          const visibleKept = getCurrentArchiveProjects(keptProjects);
          const preferredKept =
            visibleKept.find((project) =>
              String(project.params?.projectName || project.projectAddress || '')
                .toLocaleLowerCase('tr-TR')
                .includes('gürani')
            ) || visibleKept[0];

          if (preferredKept?.params) {
            localStorage.setItem('ab_yapi_last_params', JSON.stringify(preferredKept.params));
            if (preferredKept.buildingModelParams) {
              localStorage.setItem(
                'ab_yapi_building_model',
                JSON.stringify(preferredKept.buildingModelParams)
              );
            } else {
              localStorage.removeItem('ab_yapi_building_model');
            }
          } else {
            localStorage.removeItem('ab_yapi_last_params');
            localStorage.removeItem('ab_yapi_building_model');
          }
        }
      } catch {
        // Ignore malformed last params
      }
    }

    writeLocalDeletionMarkers(markers);
    writeLocalCompletedPurges([...completed, ARCHIVE_RETAIN_PURGE_ID]);
  } catch (err) {
    console.warn('Yerel arşiv temizliği sırasında hata:', err);
  }
}

export default function App() {
  if (!hasCheckedLocalRetainPurge) {
    hasCheckedLocalRetainPurge = true;
    runOneTimeLocalRetainPurge();
  }

  const { profile } = useCompanyProfile();
  const newPriceDefaults = () => projectBasePrices(profile, latestExchange());
  const { 
    user, 
    isLicensed,
    saveProjectToCloud, 
    loadProjectsFromCloud, 
    deleteProjectFromCloud,
    purgeCloudProjectsExcept,
    saveActiveStateToCloud,
    loadActiveStateFromCloud,
    isAuthInitialized
  } = useFirebaseSync();
  const [isAdminLicensesOpen, setIsAdminLicensesOpen] = useState(false);
  const [theme, setTheme] = useState<AppTheme>(() => {
    try {
      const saved = localStorage.getItem('ab_yapi_theme');
      if (saved === 'gray' || saved === 'light' || saved === 'dark') {
        return saved as AppTheme;
      }
    } catch (e) {}
    return 'light';
  });

  useEffect(() => {
    document.documentElement.classList.remove('dark', 'theme-dark', 'theme-gray', 'theme-light');
    if (theme === 'dark') {
      document.documentElement.classList.add('dark', 'theme-dark');
      document.documentElement.style.colorScheme = 'dark';
    } else if (theme === 'gray') {
      document.documentElement.classList.add('theme-gray');
      document.documentElement.style.colorScheme = 'light';
    } else {
      document.documentElement.classList.add('theme-light');
      document.documentElement.style.colorScheme = 'light';
    }
  }, [theme]);

  const handleSelectTheme = useCallback((next: AppTheme) => {
    setTheme(next);
    try {
      localStorage.setItem('ab_yapi_theme', next);
    } catch (e) {}
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: AppTheme = prev === 'light' ? 'gray' : prev === 'gray' ? 'dark' : 'light';
      try {
        localStorage.setItem('ab_yapi_theme', next);
      } catch (e) {}
      return next;
    });
  }, []);

  const isGray = theme === 'gray';
  const isDark = theme === 'dark';

  const [tabsConfig, setTabsConfig] = useState<TabConfig[]>(() => {
    try {
      const saved = localStorage.getItem('ab_yapi_tabs');
      if (saved) {
        return mergeSavedTabsConfig(JSON.parse(saved));
      }
    } catch (e) {}
    return mergeSavedTabsConfig(null);
  });

  const [activeTab, setActiveTab] = useState<TabId>('profile');
  const [requestedSetupStep, setRequestedSetupStep] = useState<number | undefined>(1);
  const [workbenchNavRequest, setWorkbenchNavRequest] = useState<WorkbenchNavigationRequest | null>(null);
  const workbenchNavNonceRef = useRef<number>(0);
  const [isProjectFlowOpen, setIsProjectFlowOpen] = useState<boolean>(false);
  const [isMenuSettingsOpen, setIsMenuSettingsOpen] = useState(false);
  const [isProjectTransferOpen, setIsProjectTransferOpen] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('ab_yapi_sidebar');
      if (saved !== null) return saved === 'true';
    } catch (e) {}
    return true;
  });

  const isFlowCompactMode = activeTab === 'kurulum' && isProjectFlowOpen;
  const effectiveSidebarOpen = sidebarOpen && !isFlowCompactMode;

  const toggleSidebar = useCallback(() => {
    if (isFlowCompactMode) {
      setIsProjectFlowOpen(false);
      setSidebarOpen(true);
      try {
        localStorage.setItem('ab_yapi_sidebar', 'true');
      } catch (e) {}
      return;
    }
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ab_yapi_sidebar', String(next));
      } catch (e) {}
      return next;
    });
  }, [isFlowCompactMode]);

  const focusElementById = (targetId?: string) => {
    if (!targetId) return;
    setTimeout(() => {
      const element = document.getElementById(targetId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        element.classList.add('ring-4', 'ring-indigo-500/60', 'ring-offset-2', 'transition-all', 'duration-700');
        if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement) {
          element.focus();
        }
        setTimeout(() => {
          element.classList.remove('ring-4', 'ring-indigo-500/60', 'ring-offset-2');
        }, 2500);
      }
    }, 120);
  };

  const latestEvaluationRef = useRef<WorkbenchEvaluation | null>(null);
  const latestParamsRef = useRef<ProjectParams | null>(null);
  const showNotificationRef = useRef<(type: 'success' | 'error', message: string) => void>(() => {});
  const updateCalculatorParamsRef = useRef<(updates: ProjectParams | Partial<ProjectParams>) => void>(() => {});

  const dispatchWorkbenchNavigation = useCallback((
    stage: number,
    focusFieldId?: string,
    options?: WorkbenchStageNavigationOptions
  ) => {
    const normalized = Math.min(9, Math.max(1, stage));
    workbenchNavNonceRef.current += 1;
    const stage6SubView =
      options?.stage6SubView ??
      ((normalized === 7 || normalized === 6) && isStage6CostFocusField(focusFieldId) ? 'cost' : undefined);
    setRequestedSetupStep(normalized);
    setWorkbenchNavRequest({
      step: normalized,
      focusFieldId,
      stage6SubView,
      stage8SubView: options?.stage8SubView,
      nonce: workbenchNavNonceRef.current,
    });
    setActiveTab('kurulum');
  }, []);

  const navigateToWorkbenchStage = useCallback((
    stage: number,
    focusFieldId?: string,
    options?: WorkbenchStageNavigationOptions
  ) => {
    const normalized = Math.min(9, Math.max(1, stage));
    const evalSnap = latestEvaluationRef.current;
    if (!evalSnap) {
      dispatchWorkbenchNavigation(normalized, focusFieldId, options);
      return;
    }

    const guard = resolveGuardedStageTarget(evalSnap, normalized, focusFieldId, options);
    if (!guard.allowed && guard.blockedReason) {
      showNotificationRef.current('error', guard.blockedReason);
      dispatchWorkbenchNavigation(guard.targetStage, guard.focusFieldId);
      return;
    }

    if (guard.targetStage > 1 && !evalSnap.stages[guard.targetStage]?.hasUpstreamChange && latestParamsRef.current) {
      const stampPatch = buildStageReviewStampPatch(
        latestParamsRef.current,
        guard.targetStage,
        evalSnap.upstreamFingerprints
      );
      if (stampPatch) {
        updateCalculatorParamsRef.current(stampPatch);
      }
    }

    dispatchWorkbenchNavigation(guard.targetStage, guard.focusFieldId, guard.options);
  }, [dispatchWorkbenchNavigation]);

  const handleSummaryChipNavigate = (itemId: string) => {
    let targetTab: TabId = 'kurulum';
    let targetId = '';
    let setupStep: number | undefined = undefined;

    switch (itemId) {
      case 'taban-alani':
        targetTab = 'kurulum';
        setupStep = 2;
        targetId = 'projectBaseAreaInput';
        break;
      case 'cikmali-taban':
        targetTab = 'kurulum';
        setupStep = 3;
        targetId = 'stage3CantileverCard';
        break;
      case 'kat-bolum':
        targetTab = 'kurulum';
        setupStep = 3;
        targetId = 'minimalFloorCountInput';
        break;
      case 'toplam-insaat':
        targetTab = 'kurulum';
        setupStep = 3;
        targetId = 'minimalFloorCountInput';
        break;
      case 'birim-satis':
        targetTab = 'kurulum';
        setupStep = 7;
        targetId = 'stage2OfferUnitPriceInput';
        break;
      case 'net-maliyet':
        targetTab = 'maliyet';
        targetId = 'cost-details-container';
        break;
      case 'hedef-bedel':
        targetTab = 'kurulum';
        setupStep = 7;
        targetId = 'stage6CostParamsCard';
        break;
      case 'teslim-suresi':
        targetTab = 'kurulum';
        setupStep = 7;
        targetId = 'stage6DurationSelect';
        break;
      default:
        break;
    }

    if (targetTab === 'kurulum' && setupStep !== undefined) {
      navigateToWorkbenchStage(setupStep, targetId || undefined, setupStep === 7 ? { stage6SubView: 'cost' } : undefined);
      return;
    }

    const evalSnap = latestEvaluationRef.current;
    if (evalSnap) {
      const tabGuard = resolveGuardedTabTarget(evalSnap, targetTab);
      if (!tabGuard.allowed) {
        showNotificationRef.current('error', tabGuard.blockedReason || 'Önceki zorunlu adımları tamamlayın.');
        dispatchWorkbenchNavigation(tabGuard.fallbackStage || 1, tabGuard.focusFieldId);
        return;
      }
    }

    setActiveTab(targetTab);
    focusElementById(targetId);
  };

  const activateProjectTabs = () => {
    setTabsConfig(prev => prev.map(t => {
      if (t.id === 'kurulum') return { ...t, visible: true };
      return t;
    }));
  };

  // App mode: 'full' (standart tam sürüm)
  // Kullanıcı isteği doğrultusunda uygulama hem mobil hem masaüstü cihazlarda daima 'full' (tam) sürüm olarak açılır.
  const [appMode, setAppMode] = useState<'full' | 'lite'>('full');

  const handleSaveTabs = (newTabs: TabConfig[]) => {
    const mergedTabs = mergeSavedTabsConfig(serializeTabsConfig(newTabs));
    const serialized = serializeTabsConfig(mergedTabs);
    const nowIso = new Date().toISOString();
    setTabsConfig(mergedTabs);
    try {
      localStorage.setItem('ab_yapi_tabs', JSON.stringify(serialized));
      localStorage.setItem('ab_yapi_active_updated_at', nowIso);
    } catch (e) {}
    lastLocalSignatureRef.current = JSON.stringify({
      params,
      buildingModelParams,
      activeTab,
      tabs: serialized,
    });
    if (user && isAuthInitialized && isLicensed) {
      saveActiveStateToCloud(
        params,
        buildingModelParams,
        {
          activeTab,
          tabsConfig: serialized,
          deletedProjects: readLocalDeletionMarkers(),
          completedPurges: readLocalCompletedPurges(),
        },
        nowIso
      ).catch((err) => {
        console.warn('Menü ayarları buluta kaydedilemedi:', err);
      });
    }
    showNotification('success', 'Menü ayarları kaydedildi.');
  };

  const [params, setParams] = useState<ProjectParams>(() => {
    try {
      const saved = localStorage.getItem('ab_yapi_last_params');
      if (saved) {
        const parsed = JSON.parse(saved);
        const fc = parsed.floorCount || 5;
        const fpf = parsed.flatsPerFloor || 2;
        const hasShop = !!parsed.hasGroundFloorShop;
        const rf = hasShop ? Math.max(1, fc - 1) : fc;
        const normalFlats = rf * fpf;
        let fcCorrected = parsed.flatCount;
        if (!fcCorrected || fcCorrected <= 0 || (fcCorrected === fc && fpf > 1)) {
          fcCorrected = normalFlats;
        }
        return {
          ...DEFAULT_PARAMS,
          ...parsed,
          profitRate: Number.isFinite(Number(parsed.profitRate))
            ? Math.max(0, Math.min(100, Number(parsed.profitRate)))
            : DEFAULT_PARAMS.profitRate,
          floorCount: fc,
          flatsPerFloor: fpf,
          flatCount: fcCorrected,
          roofType: parsed.roofType || 'gable',
          basementCount: parsed.basementCount !== undefined ? parsed.basementCount : 1,
        };
      }
    } catch (e) {}
    return { ...DEFAULT_PARAMS, ...newPriceDefaults() };
  });

  const [buildingModelParams, setBuildingModelParams] = useState<BuildingModelParams>(() => {
    try {
      const saved = localStorage.getItem('ab_yapi_building_model');
      if (saved) {
        const parsed = JSON.parse(saved);
        const fpInit = calculateFootprint(params.footprintInputMode || 'directArea', params);
        const isDirectInit = !params.footprintInputMode || params.footprintInputMode === 'directArea';
        return {
          ...DEFAULT_BUILDING_PARAMS,
          ...parsed,
          floorCount: params.floorCount,
          floorHeight: params.floorHeight || 2.90,
          flatsPerFloor: params.flatsPerFloor || 2,
          roomType: params.roomType || '3+1',
          roofType: params.roofType || 'gable',
          mansardFlatCount: params.mansardFlatCount !== undefined ? params.mansardFlatCount : parsed.mansardFlatCount,
          wallColor: parsed.wallColor || params.wallColor || DEFAULT_BUILDING_PARAMS.wallColor,
          roofColor: parsed.roofColor || params.roofColor || DEFAULT_BUILDING_PARAMS.roofColor,
          accentColor: parsed.accentColor || params.accentColor || DEFAULT_BUILDING_PARAMS.accentColor,
          frameColor: parsed.frameColor || params.frameColor || DEFAULT_BUILDING_PARAMS.frameColor,
          slabColor: parsed.slabColor || params.slabColor || DEFAULT_BUILDING_PARAMS.slabColor,
          facadeStyle: params.facadeStyle || 'wood_anthracite',
          facadeWidth: isDirectInit ? fpInit.effectiveWidth : (params.facadeWidth || 14.0),
          facadeDepth: isDirectInit ? fpInit.effectiveDepth : (params.facadeDepth || 18.0),
          backFacadeLength: isDirectInit ? fpInit.effectiveWidth : (params.backFacadeLength !== undefined ? params.backFacadeLength : (params.facadeWidth || 14.0)),
          leftFacadeLength: isDirectInit ? fpInit.effectiveDepth : (params.leftFacadeLength !== undefined ? params.leftFacadeLength : (params.facadeDepth || 18.0)),
          baseBuildArea: params.baseBuildArea,
          basementCount: params.basementCount !== undefined ? params.basementCount : 1,
          elevatorCount: params.elevatorCount !== undefined ? params.elevatorCount : 1,
          balconyDepth: params.balconyDepth !== undefined ? params.balconyDepth : 1.4,
          hasGroundFloorShop: !!params.hasGroundFloorShop,
          hasBasementShop: params.hasBasementShop,
          basementPurpose: params.basementPurpose,
          basementShopCount: params.basementShopCount,
          shopLocation: params.shopLocation,
          basementConfig: params.basementConfig,
          shopCount: params.shopCount || 1,
          shopArea: params.shopArea !== undefined ? params.shopArea : parsed.shopArea,
          shopHeight: params.shopHeight || 3.8,
          flatCount: params.flatCount,
          hasCantilever: params.hasCantilever,
          cantileverDepth: params.cantileverDepth,
          cantileverDirection: params.cantileverDirection,
          facadeCantilevers: params.facadeCantilevers,
          footprintInputMode: params.footprintInputMode,
          customFacadeCount: params.customFacadeCount,
          customFacades: params.customFacades,
          lShapeFrontMain: params.lShapeFrontMain,
          lShapeDepthMain: params.lShapeDepthMain,
          lShapeRecessFront: params.lShapeRecessFront,
          lShapeRecessDepth: params.lShapeRecessDepth,
          polygonPoints: params.polygonPoints,
          facadeConfigs: params.facadeConfigs,
          mainEntranceFacadeIndex: params.mainEntranceFacadeIndex,
          contractorShareRate: params.contractorShareRate,
          contractorFlatIds: params.contractorFlatIds,
          showContractorShare3D: params.showContractorShare3D,
          projectModel: params.projectModel,
          flats: params.flats,
        };
      }
    } catch (e) {}
    const fpFallback = calculateFootprint(params.footprintInputMode || 'directArea', params);
    const isDirectFallback = !params.footprintInputMode || params.footprintInputMode === 'directArea';
    return {
      ...DEFAULT_BUILDING_PARAMS,
      floorCount: params.floorCount,
      floorHeight: params.floorHeight || 2.90,
      flatsPerFloor: params.flatsPerFloor || 2,
      roomType: params.roomType || '3+1',
      roofType: params.roofType || 'gable',
      mansardFlatCount: params.mansardFlatCount,
      wallColor: params.wallColor || DEFAULT_BUILDING_PARAMS.wallColor,
      roofColor: params.roofColor || DEFAULT_BUILDING_PARAMS.roofColor,
      accentColor: params.accentColor || DEFAULT_BUILDING_PARAMS.accentColor,
      frameColor: params.frameColor || DEFAULT_BUILDING_PARAMS.frameColor,
      slabColor: params.slabColor || DEFAULT_BUILDING_PARAMS.slabColor,
      facadeStyle: params.facadeStyle || 'wood_anthracite',
      facadeWidth: isDirectFallback ? fpFallback.effectiveWidth : (params.facadeWidth || 14.0),
      facadeDepth: isDirectFallback ? fpFallback.effectiveDepth : (params.facadeDepth || 18.0),
      backFacadeLength: isDirectFallback ? fpFallback.effectiveWidth : (params.backFacadeLength !== undefined ? params.backFacadeLength : (params.facadeWidth || 14.0)),
      leftFacadeLength: isDirectFallback ? fpFallback.effectiveDepth : (params.leftFacadeLength !== undefined ? params.leftFacadeLength : (params.facadeDepth || 18.0)),
      baseBuildArea: params.baseBuildArea,
      basementCount: params.basementCount !== undefined ? params.basementCount : 1,
      elevatorCount: params.elevatorCount !== undefined ? params.elevatorCount : 1,
      balconyDepth: params.balconyDepth !== undefined ? params.balconyDepth : 1.4,
      hasGroundFloorShop: !!params.hasGroundFloorShop,
      shopCount: params.shopCount || 1,
      shopArea: params.shopArea,
      shopHeight: params.shopHeight || 3.8,
      flatCount: params.flatCount,
      flats: params.flats,
      hasCantilever: params.hasCantilever,
      cantileverDepth: params.cantileverDepth,
      cantileverDirection: params.cantileverDirection,
      footprintInputMode: params.footprintInputMode,
      customFacadeCount: params.customFacadeCount,
      customFacades: params.customFacades,
      lShapeFrontMain: params.lShapeFrontMain,
      lShapeDepthMain: params.lShapeDepthMain,
      lShapeRecessFront: params.lShapeRecessFront,
      lShapeRecessDepth: params.lShapeRecessDepth,
      polygonPoints: params.polygonPoints,
      facadeConfigs: params.facadeConfigs,
      mainEntranceFacadeIndex: params.mainEntranceFacadeIndex,
      contractorShareRate: params.contractorShareRate,
      contractorFlatIds: params.contractorFlatIds,
      showContractorShare3D: params.showContractorShare3D,
      projectModel: params.projectModel,
    };
  });

  // Keep Building Model and Calculator synchronized LIVE bidirectionally
  const updateCalculatorParams = (newParamsOrUpdates: ProjectParams | Partial<ProjectParams>) => {
    setParams((prevParams) => {
      const sanitizedParams = applyCalculatorParamsUpdate(prevParams, newParamsOrUpdates);

      // Live Sync from Proje Künyesi / Hesap to Building Model:
      setBuildingModelParams((prevModel) => syncProjectParamsToBuildingModel(prevModel, sanitizedParams));

      return sanitizedParams;
    });
  };
  updateCalculatorParamsRef.current = updateCalculatorParams;

  // Live Sync from Building Model to Calculator: Synchronize all shared/matching data instantly
  const updateBuildingModelParams = (updates: Partial<BuildingModelParams>) => {
    // 1. Synchronize all matching parameters live to Calculator (ProjectParams)
    setParams((prev) => {
      const nextParams = applyBuildingModelUpdateToProjectParams(prev, updates);

      // 2. Update 3D Building Model state with validated contractorFlatIds & synchronized architectural params
      setBuildingModelParams((prevModel) => ({
        ...prevModel,
        ...updates,
        roofType: nextParams.roofType || prevModel.roofType,
        mansardFlatCount: nextParams.mansardFlatCount,
        shopArea: nextParams.shopArea !== undefined ? nextParams.shopArea : prevModel.shopArea,
        flatCount: nextParams.flatCount,
        flats: nextParams.flats,
        contractorFlatIds: nextParams.contractorFlatIds,
      }));

      return nextParams;
    });
  };

  const results: CalculationResult = useMemo(() => {
    return calculateProject(params);
  }, [params]);

  // LITE SURUM GENEL HESAPLAMADAN BAGIMSIZ PARAMETRELER VE HESAP MOTORU
  const [liteParams, setLiteParams] = useState<ProjectParams>(() => {
    try {
      const saved = localStorage.getItem('ab_yapi_lite_params');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {}
    return {
      ...DEFAULT_PARAMS, ...newPriceDefaults(),
      projectName: 'Hızlı Sözlü Teklif',
      projectAddress: 'Hızlı Teklif Sahası',
      floorCount: 5,
      flatsPerFloor: 2,
      hasGroundFloorShop: false,
      shopCount: 0,
      flatCount: 10,
    };
  });

  const liteResults: CalculationResult = useMemo(() => {
    return calculateProject(liteParams);
  }, [liteParams]);

  const updateLiteCalculatorParams = (newParamsOrUpdates: ProjectParams | Partial<ProjectParams>) => {
    const newParams: ProjectParams = {
      ...liteParams,
      ...newParamsOrUpdates,
    };
    
    const footprintResult = calculateFootprint(newParams.footprintInputMode, newParams);
    let activeBaseArea = newParams.baseBuildArea;
    if (!activeBaseArea || activeBaseArea <= 0) {
      activeBaseArea = footprintResult.area;
    }

    const cantileverInfo = calculateCantileverDetails(newParams, activeBaseArea, footprintResult);
    const upperFloorArea = cantileverInfo.upperFloorArea;

    const resFloors = newParams.hasGroundFloorShop
      ? Math.max(0, newParams.floorCount - 1)
      : newParams.floorCount;

    const roofType = newParams.roofType || 'gable';
    const isMansard = roofType === 'mansard';
    const isDuplex = roofType === 'duplex';
    const flatsPerFloor = newParams.flatsPerFloor || 2;

    const totalFlats = calculateFlatCount(newParams);

    const roofAtticArea = isDuplex
      ? Math.round(upperFloorArea * 0.65 * 100) / 100
      : isMansard
      ? Math.round(upperFloorArea * 0.70 * 100) / 100
      : 0;

    const synchronizedFlats = synchronizeFlats(
      newParams.flats,
      totalFlats,
      activeBaseArea,
      newParams.floorCount,
      newParams.transformationStatus,
      roofType,
      flatsPerFloor,
      newParams.mansardFlatCount,
      roofAtticArea,
      newParams.hasGroundFloorShop,
      newParams.shopCount || 1,
      upperFloorArea,
      newParams.basementPurpose,
      newParams.basementShopCount || 1,
      newParams.basementCount !== undefined ? newParams.basementCount : 1,
      newParams.basementConfig,
      newParams.shopLocation,
      newParams.shopArea,
      newParams.shopBasementAnnexArea
    );

    const sanitizedContractorIds = (newParams.contractorFlatIds || []).filter(
      (id) => id <= totalFlats
    );

    const sanitizedParams: ProjectParams = {
      ...newParams,
      baseBuildArea: activeBaseArea,
      flatCount: totalFlats,
      flats: synchronizedFlats,
      contractorFlatIds: sanitizedContractorIds,
    };

    setLiteParams(sanitizedParams);
    try {
      localStorage.setItem('ab_yapi_lite_params', JSON.stringify(sanitizedParams));
    } catch (e) {}
  };

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const archiveDeletedKey = ARCHIVE_DELETED_STORAGE_KEY;
  const transientDeletedArchiveAddressesRef = useRef(new Set<string>());
  const readArchiveDeletionMarkers = (): Record<string, string> => readLocalDeletionMarkers();
  const isAddressDeleted = (address?: string | null) =>
    isArchiveProjectDeleted(address, readArchiveDeletionMarkers(), transientDeletedArchiveAddressesRef.current);
  const clearArchiveDeletionMarker = (address: string) => {
    const markers = readArchiveDeletionMarkers();
    let changed = false;
    for (const key of getArchiveDeletionKeys(address)) {
      if (key in markers) {
        delete markers[key];
        changed = true;
      }
      transientDeletedArchiveAddressesRef.current.delete(key);
    }
    writeLocalDeletionMarkers(markers);
    return { markers, changed };
  };
  const buildActiveUiState = (overrides?: {
    activeTab?: TabId;
    tabsConfig?: ReturnType<typeof serializeTabsConfig>;
    deletedProjects?: Record<string, string>;
    completedPurges?: string[];
  }) => ({
    activeTab: overrides?.activeTab ?? activeTab,
    tabsConfig: overrides?.tabsConfig ?? serializeTabsConfig(tabsConfig),
    deletedProjects: sanitizeDeletionMarkers(
      overrides?.deletedProjects ?? readArchiveDeletionMarkers()
    ),
    completedPurges: sanitizeCompletedPurges(
      overrides?.completedPurges ?? readLocalCompletedPurges()
    ),
  });

  const [historyList, setHistoryList] = useState<SavedProjectData[]>(() => {
    try {
      const saved = localStorage.getItem('ab_yapi_history');
      const list = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(list)) return [];
      const markers = readArchiveDeletionMarkers();
      return list.filter(
        (project) => !isProjectDeletedByMarkers(project, markers)
      );
    } catch (e) {}
    return [];
  });

  const currentArchive = useMemo(() => getCurrentArchiveProjects(historyList), [historyList]);
  const archiveProjectCount = currentArchive.length;

  const isCurrentProjectSaved = useMemo(
    () => isProjectAddressSaved(historyList, params.projectAddress),
    [historyList, params.projectAddress]
  );
  const workbenchEvaluation = useMemo(
    () => evaluateWorkbenchProject(params, results, isCurrentProjectSaved),
    [params, results, isCurrentProjectSaved]
  );
  latestEvaluationRef.current = workbenchEvaluation;
  latestParamsRef.current = params;

  const openedArchiveKeyRef = useRef<string | null>(null);
  const latestHistoryRef = useRef(historyList);
  useLayoutEffect(() => {
    latestHistoryRef.current = historyList;
  }, [historyList]);

  const isCloudInitialSyncDoneRef = useRef(false);
  const lastLocalSignatureRef = useRef<string>('');

  // Keep open tabs synchronized when a project is added or deleted in another tab
  useEffect(() => {
    const handleStorageSync = (event: StorageEvent) => {
      if (event.key !== 'ab_yapi_history' && event.key !== archiveDeletedKey) return;
      try {
        const markers = readArchiveDeletionMarkers();
        const rawHistory = localStorage.getItem('ab_yapi_history');
        const parsed = rawHistory ? JSON.parse(rawHistory) : [];
        const nextList = Array.isArray(parsed)
          ? parsed.filter((project) =>
              !isProjectDeletedByMarkers(project, markers, transientDeletedArchiveAddressesRef.current)
            )
          : [];
        latestHistoryRef.current = nextList;
        setHistoryList(nextList);
      } catch {
        // Ignore cross-tab parse errors
      }
    };
    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, []);

  // Synchronize calculation history and active state with Firebase on login (with cross-origin tombstones)
  useEffect(() => {
    if (!user || !isAuthInitialized || !isLicensed) {
      isCloudInitialSyncDoneRef.current = false;
      return;
    }

    let cancelled = false;
    const syncWithFirebase = async () => {
      try {
        // 1. Load Active State FIRST so cloud deletion tombstones & purge history prevent any stale-device resurrection
        const cloudActiveState = await loadActiveStateFromCloud();
        if (cancelled) return;

        const localMarkersBeforeMerge = readArchiveDeletionMarkers();
        const cloudMarkersRaw = sanitizeDeletionMarkers(cloudActiveState?.uiState?.deletedProjects);
        let mergedDeletionMarkers = mergeDeletionMarkers(localMarkersBeforeMerge, cloudMarkersRaw);

        const localPurgesBeforeMerge = readLocalCompletedPurges();
        const cloudPurgesRaw = sanitizeCompletedPurges(cloudActiveState?.uiState?.completedPurges);
        let mergedCompletedPurges = mergeCompletedPurges(localPurgesBeforeMerge, cloudPurgesRaw);

        const cloudHadRetainPurge = cloudPurgesRaw.includes(ARCHIVE_RETAIN_PURGE_ID);
        let metadataNeedsCloudPush =
          !cloudHadRetainPurge ||
          Object.keys(mergedDeletionMarkers).some(
            (key) => cloudMarkersRaw[key] !== mergedDeletionMarkers[key]
          ) ||
          mergedCompletedPurges.some((purgeId) => !cloudPurgesRaw.includes(purgeId));

        writeLocalDeletionMarkers(mergedDeletionMarkers);
        writeLocalCompletedPurges(mergedCompletedPurges);

        // 2. One-time account-wide cloud purge keeping only Kasım Gürani and Güngören 6529/6557
        if (!cloudHadRetainPurge) {
          const purgeResult = await purgeCloudProjectsExcept((project) =>
            isRetainedArchiveProject(project)
          );
          if (cancelled) return;

          const purgeTimestamp = new Date().toISOString();
          for (const { project, docId } of purgeResult.purged) {
            for (const key of getProjectDeletionKeys(project, docId)) {
              mergedDeletionMarkers[key] = purgeTimestamp;
              transientDeletedArchiveAddressesRef.current.add(key);
            }
          }
          mergedDeletionMarkers = sanitizeDeletionMarkers(mergedDeletionMarkers);
          mergedCompletedPurges = mergeCompletedPurges(mergedCompletedPurges, [
            ARCHIVE_RETAIN_PURGE_ID,
          ]);
          writeLocalDeletionMarkers(mergedDeletionMarkers);
          writeLocalCompletedPurges(mergedCompletedPurges);

          if (purgeResult.purged.length > 0) {
            const retainedPool = [
              ...purgeResult.kept,
              ...latestHistoryRef.current.filter((p) => isRetainedArchiveProject(p)),
            ];
            cleanupLocalProgressForPurgedProjects(
              purgeResult.purged.map((entry) => entry.project),
              retainedPool
            );
          }
          metadataNeedsCloudPush = true;
        }

        const isDeletedProject = (
          project?: SavedProjectData | null,
          docId?: string | null
        ) =>
          isProjectDeletedByMarkers(
            project,
            mergedDeletionMarkers,
            transientDeletedArchiveAddressesRef.current,
            docId
          );

        // 3. Sync History with savedAt / updatedAt comparison using merged local+cloud tombstones
        const cloudProjects = await loadProjectsFromCloud({
          isDeleted: (_projectAddress, project, docId) => isDeletedProject(project, docId),
        });
        if (cancelled) return;

        // Keep explicit deletions from being re-imported AND actively purge leftover cloud copies.
        const deletedCloudProjects: SavedProjectData[] = [];
        const availableCloudProjects: SavedProjectData[] = [];
        for (const project of cloudProjects || []) {
          if (isDeletedProject(project)) {
            deletedCloudProjects.push(project);
          } else {
            availableCloudProjects.push(project);
          }
        }

        if (deletedCloudProjects.length > 0) {
          Promise.allSettled(
            deletedCloudProjects.map((project) =>
              deleteProjectFromCloud(project.projectAddress, project.params?.projectName)
            )
          ).catch(() => {});
        }

        const activeLocalHistory = latestHistoryRef.current.filter(
          (project) => !isDeletedProject(project)
        );
        const { merged, toUpload } = mergeProjectLists(activeLocalHistory, availableCloudProjects);
        const filteredMerged = merged.filter((project) => !isDeletedProject(project));
        latestHistoryRef.current = filteredMerged;
        setHistoryList(filteredMerged);
        try {
          localStorage.setItem('ab_yapi_history', JSON.stringify(filteredMerged));
        } catch (e) {}

        for (const projToUpload of toUpload) {
          if (cancelled) return;
          if (isLegacyAutomaticArchiveEntry(projToUpload) || isDeletedProject(projToUpload)) {
            continue;
          }
          try {
            await saveProjectToCloud(projToUpload);
          } catch (uploadErr) {
            console.warn('Yerel proje buluta aktarılamadı:', projToUpload.projectAddress, uploadErr);
          }
        }

        // 4. Sync Active State (compare local updatedAt vs cloud updatedAt) and ensure tombstones persist to cloud
        let localUpdatedAt: string | null = null;
        try {
          localUpdatedAt = localStorage.getItem('ab_yapi_active_updated_at');
        } catch (e) {}

        const cloudActiveAddressDeleted = Boolean(cloudActiveState?.params) &&
          isProjectDeletedByMarkers(
            { projectAddress: cloudActiveState?.params?.projectAddress, params: cloudActiveState?.params },
            mergedDeletionMarkers,
            transientDeletedArchiveAddressesRef.current
          );

        const localActiveAddressDeleted = isProjectDeletedByMarkers(
          { projectAddress: params.projectAddress, params },
          mergedDeletionMarkers,
          transientDeletedArchiveAddressesRef.current
        );

        if (
          cloudActiveState &&
          !cloudActiveAddressDeleted &&
          shouldApplyCloudActiveState(localUpdatedAt, cloudActiveState.updatedAt)
        ) {
          const nextParams = cloudActiveState.params || params;
          const nextModel = cloudActiveState.buildingModel || buildingModelParams;
          const cloudActiveTab = cloudActiveState.uiState?.activeTab;
          const nextActiveTab = cloudActiveTabValid(cloudActiveTab) ? cloudActiveTab : activeTab;
          const cloudTabsConfig = cloudActiveState.uiState?.tabsConfig;

          if (cloudActiveState.params) {
            openedArchiveKeyRef.current = null;
            setParams(cloudActiveState.params);
            try {
              localStorage.setItem('ab_yapi_last_params', JSON.stringify(cloudActiveState.params));
            } catch (e) {}
          }
          if (cloudActiveState.buildingModel) {
            setBuildingModelParams(cloudActiveState.buildingModel);
            try {
              localStorage.setItem('ab_yapi_building_model', JSON.stringify(cloudActiveState.buildingModel));
            } catch (e) {}
          }
          let syncedTabs = tabsConfig;
          if (cloudActiveState.uiState) {
            if (cloudTabsConfig) {
              syncedTabs = mergeSavedTabsConfig(cloudTabsConfig);
              setTabsConfig(syncedTabs);
              try {
                localStorage.setItem('ab_yapi_tabs', JSON.stringify(serializeTabsConfig(syncedTabs)));
              } catch (e) {}
            }
            if (cloudActiveTabValid(cloudActiveTab)) {
              const cloudEval = evaluateWorkbenchProject(
                nextParams,
                calculateProject(nextParams),
                isProjectAddressSaved(filteredMerged, nextParams.projectAddress)
              );
              const tabGuard = resolveGuardedTabTarget(cloudEval, cloudActiveTab);
              if (!tabGuard.allowed) {
                dispatchWorkbenchNavigation(
                  tabGuard.fallbackStage || cloudEval.firstIncompleteRequiredStage,
                  tabGuard.focusFieldId || cloudEval.firstIncompleteFocusFieldId
                );
              } else {
                setActiveTab(cloudActiveTab);
              }
            }
          }

          const resolvedTimestamp = cloudActiveState.updatedAt || new Date().toISOString();
          try {
            localStorage.setItem('ab_yapi_active_updated_at', resolvedTimestamp);
          } catch (e) {}
          lastLocalSignatureRef.current = JSON.stringify({
            params: nextParams,
            buildingModelParams: nextModel,
            activeTab: nextActiveTab,
            tabs: serializeTabsConfig(syncedTabs),
          });

          if (metadataNeedsCloudPush) {
            const metaPushTs = new Date().toISOString();
            try {
              localStorage.setItem('ab_yapi_active_updated_at', metaPushTs);
            } catch (e) {}
            await saveActiveStateToCloud(
              nextParams,
              nextModel,
              buildActiveUiState({
                activeTab: nextActiveTab,
                tabsConfig: serializeTabsConfig(syncedTabs),
                deletedProjects: mergedDeletionMarkers,
                completedPurges: mergedCompletedPurges,
              }),
              metaPushTs
            ).catch((err) => {
              console.warn('Silme kayıtları buluta yazılamadı:', err);
            });
          }
        } else {
          // Local state is newer (or cloud is empty/deleted); back up safe active state + tombstones to cloud
          let effectiveParams = params;
          let effectiveModel = buildingModelParams;

          if (localActiveAddressDeleted) {
            const visibleRemaining = getCurrentArchiveProjects(filteredMerged);
            const fallbackProject = visibleRemaining[0];
            if (fallbackProject?.params) {
              effectiveParams = applyCalculatorParamsUpdate(DEFAULT_PARAMS, fallbackProject.params);
              effectiveModel = fallbackProject.buildingModelParams
                ? syncProjectParamsToBuildingModel(fallbackProject.buildingModelParams, effectiveParams)
                : syncProjectParamsToBuildingModel(DEFAULT_BUILDING_PARAMS, effectiveParams);
              openedArchiveKeyRef.current = getSafeProjectKey(fallbackProject.projectAddress);
            } else {
              effectiveParams = { ...getInitialProjectParams(''), ...newPriceDefaults() };
              effectiveModel = getInitialBuildingModelParams();
              openedArchiveKeyRef.current = null;
            }
            setParams(effectiveParams);
            setBuildingModelParams(effectiveModel);
            try {
              localStorage.setItem('ab_yapi_last_params', JSON.stringify(effectiveParams));
              localStorage.setItem('ab_yapi_building_model', JSON.stringify(effectiveModel));
            } catch (e) {}
            lastLocalSignatureRef.current = JSON.stringify({
              params: effectiveParams,
              buildingModelParams: effectiveModel,
              activeTab,
              tabs: serializeTabsConfig(tabsConfig),
            });
          }

          const pushTs = metadataNeedsCloudPush || localActiveAddressDeleted
            ? new Date().toISOString()
            : localUpdatedAt || new Date().toISOString();
          try {
            localStorage.setItem('ab_yapi_active_updated_at', pushTs);
          } catch (e) {}
          await saveActiveStateToCloud(
            effectiveParams,
            effectiveModel,
            buildActiveUiState({
              activeTab,
              tabsConfig: serializeTabsConfig(tabsConfig),
              deletedProjects: mergedDeletionMarkers,
              completedPurges: mergedCompletedPurges,
            }),
            pushTs
          ).catch(err => {
            console.warn('Yerel aktif durum buluta yüklenemedi:', err);
          });
        }
      } catch (err) {
        console.warn('Failed to sync with Firebase:', err);
      } finally {
        if (!cancelled) {
          isCloudInitialSyncDoneRef.current = true;
        }
      }
    };

    function cloudActiveTabValid(tabId: any): tabId is TabId {
      return typeof tabId === 'string' && DEFAULT_TABS.some(t => t.id === tabId);
    }

    syncWithFirebase();
    return () => {
      cancelled = true;
    };
  }, [user, isAuthInitialized, isLicensed]);

  // High-performance debounced persistence (Local Storage & Cloud)
  useEffect(() => {
    const serializedTabs = serializeTabsConfig(tabsConfig);
    const currentSignature = JSON.stringify({ params, buildingModelParams, activeTab, tabs: serializedTabs });
    if (!lastLocalSignatureRef.current) {
      lastLocalSignatureRef.current = currentSignature;
    }

    const timer = setTimeout(() => {
      const hasChanged = currentSignature !== lastLocalSignatureRef.current;
      const nowIso = new Date().toISOString();

      try {
        localStorage.setItem('ab_yapi_last_params', JSON.stringify(params));
        localStorage.setItem('ab_yapi_building_model', JSON.stringify(buildingModelParams));
        localStorage.setItem('ab_yapi_tabs', JSON.stringify(serializedTabs));
        if (hasChanged) {
          localStorage.setItem('ab_yapi_active_updated_at', nowIso);
          lastLocalSignatureRef.current = currentSignature;
        }
      } catch (e) {}

      if (user && isAuthInitialized && isLicensed && isCloudInitialSyncDoneRef.current && hasChanged) {
        saveActiveStateToCloud(
          params,
          buildingModelParams,
          buildActiveUiState({
            activeTab,
            tabsConfig: serializedTabs,
          }),
          nowIso
        ).catch(err => {
          console.warn('Aktif çalışma bulut senkronizasyonu başarısız oldu:', err);
        });
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [params, buildingModelParams, tabsConfig, activeTab, user, isAuthInitialized, isLicensed]);

  // Flush pending data immediately if page closes
  useEffect(() => {
    const flushData = () => {
      try {
        const serializedTabs = serializeTabsConfig(tabsConfig);
        const currentSignature = JSON.stringify({ params, buildingModelParams, activeTab, tabs: serializedTabs });
        const nextTabs = JSON.stringify(serializedTabs);
        const prevTabs = localStorage.getItem('ab_yapi_tabs');
        const hasPendingChanges =
          (Boolean(lastLocalSignatureRef.current) && currentSignature !== lastLocalSignatureRef.current) ||
          (prevTabs !== null && prevTabs !== nextTabs);

        localStorage.setItem('ab_yapi_last_params', JSON.stringify(params));
        localStorage.setItem('ab_yapi_building_model', JSON.stringify(buildingModelParams));
        localStorage.setItem('ab_yapi_tabs', nextTabs);

        if (hasPendingChanges || !localStorage.getItem('ab_yapi_active_updated_at')) {
          localStorage.setItem('ab_yapi_active_updated_at', new Date().toISOString());
          lastLocalSignatureRef.current = currentSignature;
        }
      } catch (e) {}
    };
    window.addEventListener('beforeunload', flushData);
    return () => window.removeEventListener('beforeunload', flushData);
  }, [params, buildingModelParams, tabsConfig, activeTab]);

  const showNotification = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback(null);
    }, 4500);
  };
  showNotificationRef.current = showNotification;

  // The address identifies the archive entry both locally and in Firestore.
  const activeAddressKey = getSafeProjectKey(params.projectAddress);
  const addressBelongsToAnotherProject = activeAddressKey !== openedArchiveKeyRef.current &&
    historyList.some(project => getSafeProjectKey(project.projectAddress) === activeAddressKey);

  const canSaveArchiveAddress = (address: string, allowedKey: string | null = null) => {
    const key = getSafeProjectKey(address);
    if (key === allowedKey || !latestHistoryRef.current.some(project => getSafeProjectKey(project.projectAddress) === key)) {
      return true;
    }
    showNotification('error', 'Bu adresle kayıtlı bir proje var. Güncellemek için projeyi arşivden açın veya yeni proje için farklı bir adres girin.');
    return false;
  };

  const saveProjectToArchive = (offerMeta?: ProjectParams['offerMeta']) => {
    if (!params.projectAddress.trim() || params.projectAddress === 'Yeni Kentsel Dönüşüm Projesi') {
      showNotification('error', 'Projeyi arşive kaydetmek için 1. aşamada yapı adresini veya ada ve parsel bilgisini girin.');
      return false;
    }

    if (!canSaveArchiveAddress(params.projectAddress, openedArchiveKeyRef.current)) return false;

    const existingProject = latestHistoryRef.current.find(project => getSafeProjectKey(project.projectAddress) === activeAddressKey);
    const nowIso = new Date().toISOString();
    const newSnapshot: SavedProjectData = {
      version: '1.0.0',
      savedAt: existingProject?.savedAt || nowIso,
      updatedAt: nowIso,
      projectAddress: params.projectAddress,
      params: offerMeta ? { ...params, offerMeta } : params,
      results,
      buildingModelParams, // 3D model parametrelerini de snapshot'a dahil ediyoruz!
    };
    const updatedHistory = [newSnapshot, ...latestHistoryRef.current.filter(project => project !== existingProject)];
    try {
      localStorage.setItem('ab_yapi_history', JSON.stringify(updatedHistory));
    } catch (error) {
      console.warn('Proje arşive yazılamadı:', error);
      showNotification('error', 'Proje yerel arşive kaydedilemedi. Tarayıcı depolama alanını ve izinlerini kontrol edin.');
      return false;
    }
    const cleared = clearArchiveDeletionMarker(params.projectAddress);
    openedArchiveKeyRef.current = getSafeProjectKey(params.projectAddress);
    latestHistoryRef.current = updatedHistory;
    setHistoryList(updatedHistory);
    try {
      localStorage.setItem('ab_yapi_active_updated_at', nowIso);
    } catch (e) {}

    // Back up calculated project to cloud
    if (user && isLicensed) {
      saveProjectToCloud(newSnapshot, { allowRestore: true }).catch(err => {
        console.warn('Failed to save calculated project to cloud:', err);
        showNotification('error', 'Yerel kayıt tamamlandı ancak bulut senkronizasyonu başarısız oldu.');
      });
      if (cleared.changed) {
        saveActiveStateToCloud(
          params,
          buildingModelParams,
          buildActiveUiState({ deletedProjects: cleared.markers }),
          nowIso
        ).catch(() => {});
      }
    }
    showNotification('success', 'Proje arşive kaydedildi.');
    return true;
  };

  const handleCalculate = () => {
    saveProjectToArchive();
  };

 
const handleQuickSave = () => {
  const nowIso = new Date().toISOString();

  const existingProject = historyList.find(
    p => p.projectAddress === liteParams.projectAddress
  );
  const cleared = clearArchiveDeletionMarker(liteParams.projectAddress);

  const newSnapshot: SavedProjectData = {
    version: '1.0.0',
    savedAt: existingProject?.savedAt || nowIso,
    updatedAt: nowIso,
    projectAddress: liteParams.projectAddress,
    params: liteParams,
    results: liteResults,
    buildingModelParams: existingProject?.buildingModelParams || buildingModelParams,
  };

  const updatedHistory = [
    newSnapshot,
    ...historyList.filter(p => p.projectAddress !== liteParams.projectAddress),
  ];

  latestHistoryRef.current = updatedHistory;
  setHistoryList(updatedHistory);

  try {
    localStorage.setItem('ab_yapi_history', JSON.stringify(updatedHistory));
    localStorage.setItem('ab_yapi_lite_params', JSON.stringify(liteParams));
    localStorage.setItem('ab_yapi_active_updated_at', nowIso);
  } catch (e) {}

  if (user && isLicensed) {
    saveProjectToCloud(newSnapshot, { allowRestore: true }).catch(err => {
      console.warn('Failed to save mobile project to cloud:', err);
      showNotification('error', 'Yerel kayıt tamamlandı ancak bulut senkronizasyonu başarısız oldu.');
    });
    if (cleared.changed) {
      saveActiveStateToCloud(
        params,
        buildingModelParams,
        buildActiveUiState({ deletedProjects: cleared.markers }),
        nowIso
      ).catch(() => {});
    }
  }

  showNotification('success', 'Mobil proje başarıyla kaydedildi!');
};


  const handleStartNewProject = (
    customAddress?: string,
    options?: { targetTab?: TabId; projectName?: string }
  ) => {
    if (
      !addressBelongsToAnotherProject &&
      !isAddressDeleted(params.projectAddress) &&
      params.projectAddress.trim() &&
      params.projectAddress !== 'Yeni Kentsel Dönüşüm Projesi'
    ) {
      if (!saveProjectToArchive()) return;
    }

    openedArchiveKeyRef.current = null;
    const baseInitial = { ...getInitialProjectParams(customAddress ?? ''), ...newPriceDefaults() };
    const initialP = options?.projectName
      ? { ...baseInitial, projectName: options.projectName }
      : baseInitial;
    const initialModel = getInitialBuildingModelParams();

    setParams(initialP);
    setBuildingModelParams(initialModel);
    try {
      localStorage.setItem('ab_yapi_last_params', JSON.stringify(initialP));
      localStorage.setItem('ab_yapi_building_model', JSON.stringify(initialModel));
    } catch (e) {}

    activateProjectTabs();
    const targetTab = options?.targetTab ?? 'kurulum';
    setActiveTab(targetTab);
    if (targetTab === 'kurulum') {
      setRequestedSetupStep(1);
    }
    showNotification(
      'success',
      options?.targetTab === 'surec' && options?.projectName
        ? `"${options.projectName}" için yeni şantiye takip alanı açıldı.`
        : addressBelongsToAnotherProject
        ? 'Kayıtlı proje korunarak yeni çalışma alanı açıldı.'
        : 'Yeni proje çalışma alanı açıldı.'
    );
  };

  const handleExportJson = (includeHistory = false) => {
    const exportData = {
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
      params,
      buildingModelParams,
      ...(includeHistory ? { historyList } : {}),
    };
    const data = JSON.stringify(exportData, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const cleanAddress = (params.projectAddress || 'AB_YAPI_Proje')
      .replace(/[^a-zA-Z0-9]/g, '_')
      .slice(0, 30);
    a.download = `${cleanAddress}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotification('success', 'Proje verileri başarıyla dışa aktarıldı (JSON).');
  };

  const applySmartLandingAfterLoad = (
    loadedParams: ProjectParams,
    targetTab: TabId,
    isSaved: boolean,
    projectLabel: string,
    successMessage: string
  ) => {
    const loadedResults = calculateProject(loadedParams);
    const evalRes = evaluateWorkbenchProject(loadedParams, loadedResults, isSaved);
    const tabGuard = resolveGuardedTabTarget(evalRes, targetTab);

    const hasMissingCriticalOrUnready = !evalRes.isOfferReady;
    const mustRedirectToFirstIncomplete =
      !tabGuard.allowed || (targetTab === 'kurulum' && hasMissingCriticalOrUnready);

    if (mustRedirectToFirstIncomplete) {
      const targetStage = !tabGuard.allowed
        ? tabGuard.fallbackStage || evalRes.firstIncompleteRequiredStage
        : evalRes.firstIncompleteRequiredStage;
      const targetFocusId = !tabGuard.allowed
        ? tabGuard.focusFieldId || evalRes.firstIncompleteFocusFieldId
        : evalRes.firstIncompleteFocusFieldId;

      const criticalMessages = evalRes.issues
        .filter((i) => i.severity === 'critical')
        .slice(0, 3)
        .map((i) => i.message);
      const warningMessages = evalRes.issues
        .filter((i) => i.stage === targetStage)
        .slice(0, 2)
        .map((i) => i.message);
      const summaryItems =
        criticalMessages.length > 0
          ? criticalMessages
          : warningMessages.length > 0
          ? warningMessages
          : [tabGuard.blockedReason || evalRes.stages[targetStage]?.needsReviewReason || 'Kontrol gereken alanlar mevcut'];

      dispatchWorkbenchNavigation(targetStage, targetFocusId);
      showNotification(
        'error',
        `"${projectLabel}" açıldı. Eksik/kontrol gerekenler (${summaryItems.join(' · ')}) — ${targetStage}. Aşamaya yönlendirildi.`
      );
      return;
    }

    if (targetTab === 'kurulum') {
      dispatchWorkbenchNavigation(1);
    } else {
      setActiveTab(targetTab);
    }
    showNotification('success', successMessage);
  };

  const handleImportJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const data = JSON.parse(content);
        const paramsObj = data.params || data;
        if (paramsObj && (paramsObj.landArea !== undefined || paramsObj.projectAddress)) {
          const sanitizedLoadedParams = applyCalculatorParamsUpdate(DEFAULT_PARAMS, paramsObj);
          openedArchiveKeyRef.current = null;
          setParams(sanitizedLoadedParams);
          if (data.buildingModelParams) {
            setBuildingModelParams(
              syncProjectParamsToBuildingModel(data.buildingModelParams, sanitizedLoadedParams)
            );
          } else {
            setBuildingModelParams(
              syncProjectParamsToBuildingModel(DEFAULT_BUILDING_PARAMS, sanitizedLoadedParams)
            );
          }
          const nextHistory =
            data.historyList && Array.isArray(data.historyList) ? data.historyList : historyList;
          if (data.historyList && Array.isArray(data.historyList)) {
            setHistoryList(data.historyList);
            try {
              localStorage.setItem('ab_yapi_history', JSON.stringify(data.historyList));
            } catch (err) {}
          }
          const projectLabel = paramsObj.projectName || paramsObj.projectAddress || 'Proje';
          const isSaved = isProjectAddressSaved(nextHistory, sanitizedLoadedParams.projectAddress);
          activateProjectTabs();
          applySmartLandingAfterLoad(
            sanitizedLoadedParams,
            'kurulum',
            isSaved,
            projectLabel,
            `"${projectLabel}" başarıyla yüklendi.`
          );
        } else {
          throw new Error('Geçersiz veya eksik dosya formatı.');
        }
      } catch (err: any) {
        showNotification('error', 'Dosya okunamadı: ' + err.message);
      }
    };
    reader.readAsText(file);
  };

  const handleImportProjectData = (imported: {
    params: ProjectParams;
    buildingModelParams?: BuildingModelParams;
    historyList?: SavedProjectData[];
  }) => {
    try {
      if (imported.params) {
        const sanitizedLoadedParams = applyCalculatorParamsUpdate(DEFAULT_PARAMS, imported.params);
        openedArchiveKeyRef.current = null;
        setParams(sanitizedLoadedParams);
        if (imported.buildingModelParams) {
          setBuildingModelParams(
            syncProjectParamsToBuildingModel(imported.buildingModelParams, sanitizedLoadedParams)
          );
        } else {
          setBuildingModelParams(
            syncProjectParamsToBuildingModel(DEFAULT_BUILDING_PARAMS, sanitizedLoadedParams)
          );
        }
        const nextHistory =
          imported.historyList && Array.isArray(imported.historyList)
            ? imported.historyList
            : historyList;
        if (imported.historyList && Array.isArray(imported.historyList)) {
          setHistoryList(imported.historyList);
          try {
            localStorage.setItem('ab_yapi_history', JSON.stringify(imported.historyList));
          } catch (e) {}
        }
        const projectLabel =
          imported.params.projectName || imported.params.projectAddress || 'Proje';
        const isSaved = isProjectAddressSaved(nextHistory, sanitizedLoadedParams.projectAddress);
        activateProjectTabs();
        applySmartLandingAfterLoad(
          sanitizedLoadedParams,
          'kurulum',
          isSaved,
          projectLabel,
          `"${projectLabel}" verileri çalışma alanına yüklendi.`
        );
      }
    } catch (err: any) {
      showNotification('error', 'Proje aktarılamadı: ' + err.message);
    }
  };

  const handleLoadProject = (savedData: SavedProjectData, targetTab: TabId = 'kurulum') => {
    if (savedData && savedData.params) {
      openedArchiveKeyRef.current = getSafeProjectKey(savedData.projectAddress);
      const sanitizedLoadedParams = applyCalculatorParamsUpdate(DEFAULT_PARAMS, savedData.params);
      setParams(sanitizedLoadedParams);
      if (savedData.buildingModelParams) {
        const syncedModel: BuildingModelParams = syncProjectParamsToBuildingModel(
          savedData.buildingModelParams,
          sanitizedLoadedParams
        );
        setBuildingModelParams(syncedModel);
        try {
          localStorage.setItem('ab_yapi_building_model', JSON.stringify(syncedModel));
        } catch (e) {}
      } else {
        // Eğer kayıtlı projede 3D model yoksa, o projenin params verileriyle sıfırdan oluştur
        const freshModel: BuildingModelParams = syncProjectParamsToBuildingModel(
          DEFAULT_BUILDING_PARAMS,
          sanitizedLoadedParams
        );
        setBuildingModelParams(freshModel);
        try {
          localStorage.setItem('ab_yapi_building_model', JSON.stringify(freshModel));
        } catch (e) {}
      }
      try {
        localStorage.setItem('ab_yapi_last_params', JSON.stringify(sanitizedLoadedParams));
      } catch (e) {}

      activateProjectTabs();
      const projectLabel =
        savedData.params.projectName || savedData.projectAddress || 'Proje';
      applySmartLandingAfterLoad(
        sanitizedLoadedParams,
        targetTab,
        true,
        projectLabel,
        `"${projectLabel}" projesi ve 3D modeli başarıyla yüklendi.`
      );
    }
  };

  const handleLoadProjectForProgress = (savedData: SavedProjectData) => {
    handleLoadProject(savedData, 'surec');
  };

  const handleAddNewConstructionProject = (newProj: SavedProjectData) => {
    if (!canSaveArchiveAddress(newProj.projectAddress)) return;
    const cleared = clearArchiveDeletionMarker(newProj.projectAddress);
    openedArchiveKeyRef.current = getSafeProjectKey(newProj.projectAddress);
    const updated = [newProj, ...historyList.filter(p => p.projectAddress !== newProj.projectAddress)];
    latestHistoryRef.current = updated;
    setHistoryList(updated);
    try {
      localStorage.setItem('ab_yapi_history', JSON.stringify(updated));
    } catch (e) {}
    const sanitizedNewParams = applyCalculatorParamsUpdate(DEFAULT_PARAMS, newProj.params);
    const nextModel = newProj.buildingModelParams
      ? syncProjectParamsToBuildingModel(newProj.buildingModelParams, sanitizedNewParams)
      : syncProjectParamsToBuildingModel(DEFAULT_BUILDING_PARAMS, sanitizedNewParams);
    setParams(sanitizedNewParams);
    setBuildingModelParams(nextModel);
    if (user && isLicensed) {
      saveProjectToCloud(newProj, { allowRestore: true }).catch(err => {
        console.warn('Yeni şantiye buluta kaydedilemedi:', err);
        showNotification('error', 'Şantiye yerel olarak oluşturuldu ancak buluta kaydedilemedi.');
      });
      if (cleared.changed) {
        saveActiveStateToCloud(
          sanitizedNewParams,
          nextModel,
          buildActiveUiState({ activeTab: 'surec', deletedProjects: cleared.markers }),
          new Date().toISOString()
        ).catch(() => {});
      }
    }
    activateProjectTabs();
    showNotification('success', `Yeni şantiye "${newProj.projectAddress}" başarıyla oluşturuldu ve yüklendi.`);
    setActiveTab('surec');
  };

  const deleteArchivedProjects = (targets: SavedProjectData[]) => {
    const currentHistory = latestHistoryRef.current;
    const updated = removeMatchingArchiveProjects(currentHistory, targets);

    const deletedAt = new Date().toISOString();
    const deletionMarkers = readArchiveDeletionMarkers();
    for (const project of targets) {
      for (const key of getProjectDeletionKeys(project)) {
        transientDeletedArchiveAddressesRef.current.add(key);
        deletionMarkers[key] = deletedAt;
      }
    }
    const sanitizedMarkers = sanitizeDeletionMarkers(deletionMarkers);
    const deletionMarkerSaveFailed = !writeLocalDeletionMarkers(sanitizedMarkers);

    let historyStorageError: unknown = null;
    try {
      localStorage.setItem('ab_yapi_history', JSON.stringify(updated));
    } catch (error) {
      historyStorageError = error;
    }

    latestHistoryRef.current = updated;
    setHistoryList(updated);

    const progressCleanupFailed = cleanupLocalProgressForPurgedProjects(targets, updated);

    const activeProjectKey = getSafeProjectKey(params.projectAddress);
    const deletedActiveProject = targets.some(
      project =>
        getSafeProjectKey(project.projectAddress) === activeProjectKey ||
        getProjectDeletionKeys(project).some(key =>
          getArchiveDeletionKeys(params.projectAddress).includes(key)
        )
    );
    let nextCloudParams = params;
    let nextCloudModel = buildingModelParams;
    let nextCloudTab: TabId = activeTab;

    if (deletedActiveProject) {
      const visibleRemaining = getCurrentArchiveProjects(updated);
      if (visibleRemaining.length > 0 && activeTab !== 'gecmis') {
        const replacement = visibleRemaining[0];
        handleLoadProjectForProgress(replacement);
        if (replacement.params) {
          nextCloudParams = applyCalculatorParamsUpdate(DEFAULT_PARAMS, replacement.params);
          nextCloudModel = replacement.buildingModelParams
            ? syncProjectParamsToBuildingModel(replacement.buildingModelParams, nextCloudParams)
            : syncProjectParamsToBuildingModel(DEFAULT_BUILDING_PARAMS, nextCloudParams);
          nextCloudTab = 'surec';
        }
      } else {
        const blankParams = { ...getInitialProjectParams(''), ...newPriceDefaults() };
        const blankModel = getInitialBuildingModelParams();
        openedArchiveKeyRef.current = null;
        setParams(blankParams);
        setBuildingModelParams(blankModel);
        setActiveTab('gecmis');
        try {
          localStorage.setItem('ab_yapi_last_params', JSON.stringify(blankParams));
          localStorage.setItem('ab_yapi_building_model', JSON.stringify(blankModel));
          localStorage.setItem('ab_yapi_active_updated_at', deletedAt);
        } catch (e) {}
        lastLocalSignatureRef.current = JSON.stringify({
          params: blankParams,
          buildingModelParams: blankModel,
          activeTab: 'gecmis',
          tabs: serializeTabsConfig(tabsConfig),
        });
        nextCloudParams = blankParams;
        nextCloudModel = blankModel;
        nextCloudTab = 'gecmis';
      }
    }

    if (user && isLicensed) {
      try {
        localStorage.setItem('ab_yapi_active_updated_at', deletedAt);
      } catch (e) {}
      saveActiveStateToCloud(
        nextCloudParams,
        nextCloudModel,
        buildActiveUiState({
          activeTab: nextCloudTab,
          tabsConfig: serializeTabsConfig(tabsConfig),
          deletedProjects: sanitizedMarkers,
        }),
        deletedAt
      ).catch(() => {});
    }

    if (historyStorageError) {
      showNotification('error', 'Projeler bu oturumda arşivden kaldırıldı ancak tarayıcı yerel arşive yazamadı. Sayfa yenilenince kayıtlar geri gelebilir; tarayıcı site verisi izinlerini kontrol edin.');
    } else if (deletionMarkerSaveFailed || progressCleanupFailed) {
      showNotification('error', 'Projeler arşivden silindi; bazı eşitleme veya şantiye kayıtları temizlenemedi.');
    } else {
      showNotification('success', `${targets.length} proje arşivden silindi.`);
    }

    if (user && isLicensed) {
      Promise.allSettled(
        targets.map(project => deleteProjectFromCloud(project.projectAddress, project.params?.projectName))
      ).then(outcomes => {
        const failedCount = outcomes.filter(outcome => outcome.status === 'rejected').length;
        if (failedCount > 0) {
          showNotification('error', `${failedCount} proje buluttan silinemedi; bir sonraki eşitlemede tekrar denenecek.`);
        }
      });
    }
  };

  const handleClearHistory = () => {
    deleteArchivedProjects(latestHistoryRef.current);
  };

  const handleDeleteHistoryItem = (identifier: number | string) => {
    const currentHistory = latestHistoryRef.current;
    let targetIndex = -1;
    if (typeof identifier === 'number') {
      targetIndex = identifier;
    } else {
      const rawId = String(identifier || '').trim();
      const queryStr = rawId.toLowerCase();
      const strippedId = rawId.replace(/^ab_yapi_progress_/, '');
      const querySafeKey = getSafeProjectKey(strippedId);
      const queryDeletionKeys = new Set(getArchiveDeletionKeys(strippedId));
      targetIndex = currentHistory.findIndex(p => {
        const pAddr = String(p.projectAddress || '').trim().toLowerCase();
        const pSafeKey = getSafeProjectKey(p.projectAddress || '');
        const pLegacyKey = getLegacySafeProjectKey(p.projectAddress || '').slice(0, 128);
        const pDeletionKeys = getArchiveDeletionKeys(p.projectAddress);
        return (
          pAddr === queryStr ||
          pAddr === strippedId.toLowerCase() ||
          pSafeKey === querySafeKey ||
          pLegacyKey === querySafeKey ||
          pDeletionKeys.some(key => queryDeletionKeys.has(key)) ||
          p.projectAddress === identifier ||
          p.params?.projectName?.trim().toLowerCase() === queryStr
        );
      });
    }

    if (targetIndex === -1 || targetIndex >= currentHistory.length) {
      showNotification('error', 'Silinecek proje kaydı bulunamadı.');
      return;
    }

    const targetProject = currentHistory[targetIndex];
    if (!targetProject) return;

    deleteArchivedProjects([targetProject]);
  };

  // Group tabs by category (omit empty categories so no ghost headers appear)
  const workbenchVisible = useMemo(
    () => tabsConfig.some(tab => tab.id === 'kurulum' && tab.visible),
    [tabsConfig]
  );
  const isStudioContextActive = isProjectStudioTab(activeTab);
  const activeSidebarStage = resolveSidebarActiveStage(activeTab, requestedSetupStep);
  const effectiveWorkbenchVisible = workbenchVisible || isStudioContextActive;
  const categorizedTabs = useMemo(
    () =>
      TAB_CATEGORIES.map(cat => ({
        ...cat,
        tabs: tabsConfig.filter(tab => {
          if (tab.category !== cat.id) return false;
          if (cat.id !== 'project_studio') return tab.visible;
          if (activeTab === 'profile') return false;
          if (effectiveWorkbenchVisible) return tab.id === 'kurulum';
          return tab.visible;
        }).sort((a, b) => a.order - b.order)
      })).filter(cat => cat.tabs.length > 0),
    [tabsConfig, activeTab, effectiveWorkbenchVisible]
  );

  const handleSidebarSelectTab = useCallback((tabId: TabId) => {
    const evalSnap = latestEvaluationRef.current;
    if (tabId !== 'kurulum' && evalSnap) {
      const tabGuard = resolveGuardedTabTarget(evalSnap, tabId);
      if (!tabGuard.allowed) {
        showNotificationRef.current('error', tabGuard.blockedReason || 'Önceki zorunlu adımları tamamlayın.');
        navigateToWorkbenchStage(tabGuard.fallbackStage || 1, tabGuard.focusFieldId);
        return;
      }
    }

    if (tabId === 'kurulum' && activeTab !== 'kurulum') {
      navigateToWorkbenchStage(activeSidebarStage ?? requestedSetupStep ?? 1);
    } else {
      setActiveTab(tabId);
    }
  }, [activeTab, activeSidebarStage, requestedSetupStep, navigateToWorkbenchStage]);

  const handleRootErrorReset = () => {
    setIsProjectTransferOpen(false);
    setIsMenuSettingsOpen(false);
    setIsAdminLicensesOpen(false);
  };

  const handleOpenMenuSettings = useCallback(() => {
    setIsMenuSettingsOpen(true);
  }, []);

  const handleLoadProjectRef = useRef(handleLoadProject);
  const handleStartNewProjectRef = useRef(handleStartNewProject);
  useLayoutEffect(() => {
    handleLoadProjectRef.current = handleLoadProject;
    handleStartNewProjectRef.current = handleStartNewProject;
  });

  const handleSidebarSelectProject = useCallback((project: SavedProjectData) => {
    handleLoadProjectRef.current(project, isProjectStudioTab(activeTab) ? activeTab : 'kurulum');
  }, [activeTab]);

  const handleSidebarNewProject = useCallback(() => {
    handleStartNewProjectRef.current();
  }, []);

  // If mobile Lite mode is active, render the dedicated LiteMobileView
  if (appMode === 'lite') {
    return (
      <ErrorBoundary
        fallbackTitle="Mobil Görünümde Bir Sorun Oluştu"
        onReset={handleRootErrorReset}
      >
        <Suspense fallback={<TabLoadingSkeleton theme={theme} title="Mobil Lite Sürüm Hazırlanıyor..." />}>
          <LiteMobileView
            params={liteParams}
            results={liteResults}
            onChangeParams={updateLiteCalculatorParams}
            onSwitchToFull={() => {
              setAppMode('full');
              try {
                localStorage.removeItem('ab_yapi_mode');
              } catch (e) {}
            }}
            theme={theme}
            onToggleTheme={toggleTheme}
            onQuickSave={handleQuickSave}
            onOpenTransferModal={() => setIsProjectTransferOpen(true)}
          />
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary
      fallbackTitle="Uygulama Arayüzünde Bir Sorun Oluştu"
      onReset={handleRootErrorReset}
    >
    <div
      className={`min-h-screen flex flex-col font-sans transition-colors duration-200 selection:bg-indigo-500/30 selection:text-indigo-800 w-full max-w-full overflow-x-clip ${
        isDark
          ? 'bg-slate-950 text-slate-100'
          : isGray
          ? 'bg-slate-100 text-slate-900'
          : 'bg-[#fafafa] text-slate-900'
      }`}
    >
      <div className="flex flex-1 relative w-full min-w-0">
        {/* DESKTOP SIDEBAR (Isolated memoized component; automatically compacts to w-16 rail when Project Flow Diagram is open) */}
        <SidebarNav
          categorizedTabs={categorizedTabs}
          activeTab={activeTab}
          isStudioContextActive={isStudioContextActive}
          activeSidebarStage={activeSidebarStage}
          sidebarOpen={effectiveSidebarOpen}
          theme={theme}
          archiveProjectCount={archiveProjectCount}
          activeProjectName={params.projectName || ''}
          activeProjectAddress={params.projectAddress || ''}
          projects={currentArchive}
          onToggleSidebar={toggleSidebar}
          onSelectTab={handleSidebarSelectTab}
          onSelectWorkbenchStage={navigateToWorkbenchStage}
          onSelectProject={handleSidebarSelectProject}
          onNewProject={handleSidebarNewProject}
          onOpenMenuSettings={handleOpenMenuSettings}
          userPhotoUrl={user?.photoURL}
          userName={user?.displayName}
          evaluation={workbenchEvaluation}
        />

        {/* RIGHT CONTENT BODY COLUMN */}
        <div className="flex-1 flex flex-col min-w-0 overflow-x-clip relative">
          {/* Compact Top Bar (mobile only; desktop navigation lives persistently in SidebarNav) */}
          <div className="sticky top-0 z-30 print:hidden w-full max-w-full">
            <Header
              theme={theme}
              onOpenPageSettings={handleOpenMenuSettings}
            />

            <nav
              aria-label="Mobil ana menü"
              className={`flex items-center gap-2 border-b px-3 py-2 md:hidden print:hidden ${
                isDark
                  ? 'border-slate-800 bg-slate-900'
                  : isGray
                  ? 'border-slate-300 bg-slate-100'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <select
                aria-label="Uygulama bölümü"
                value={activeTab}
                onChange={(event) => handleSidebarSelectTab(event.currentTarget.value as TabId)}
                className={`min-h-11 min-w-0 flex-1 rounded-lg border px-3 text-sm font-semibold ${
                  isDark
                    ? 'border-slate-700 bg-slate-800 text-slate-100'
                    : 'border-slate-300 bg-white text-slate-800'
                }`}
              >
                {TAB_CATEGORIES.map(category => {
                  const categoryTabs = tabsConfig.filter(tab =>
                    tab.category === category.id && (
                      tab.id === activeTab ||
                      (category.id === 'contractor_core' && tab.visible) ||
                      (category.id === 'project_studio' && tab.id === 'kurulum' && effectiveWorkbenchVisible && activeTab !== 'profile')
                    )
                  );
                  if (categoryTabs.length === 0) return null;
                  return (
                    <optgroup key={category.id} label={category.label}>
                      {categoryTabs.map(tab => {
                        const mappedStage = tab.id !== 'kurulum' ? STANDALONE_TAB_TO_WORKBENCH_STAGE[tab.id] : undefined;
                        const isTabLocked = Boolean(
                          mappedStage &&
                            workbenchEvaluation.stages[mappedStage] &&
                            !workbenchEvaluation.stages[mappedStage].canEnter
                        );
                        return (
                          <option key={tab.id} value={tab.id}>
                            {isTabLocked ? `${tab.shortLabel} (Kilitli)` : tab.shortLabel}
                          </option>
                        );
                      })}
                    </optgroup>
                  );
                })}
              </select>
              <button
                type="button"
                aria-label="Sayfa ayarları"
                onClick={handleOpenMenuSettings}
                className={`grid min-h-11 min-w-11 place-items-center rounded-lg border ${
                  isDark
                    ? 'border-slate-700 text-slate-200'
                    : 'border-slate-300 text-slate-700'
                }`}
              >
                <Settings2 className="h-4 w-4" />
              </button>
            </nav>
          </div>

          {/* Global Live Summary Bar */}
          {activeTab !== 'profile' && (
            <div className="md:sticky md:top-0 z-10 print:hidden w-full max-w-full overflow-hidden">
              <CompactSummaryBar
                results={results}
                params={params}
                theme={theme}
                onNavigateToItem={handleSummaryChipNavigate}
              />
            </div>
          )}

          <main className={`flex-1 w-full ${activeTab === 'kurulum' ? (isProjectFlowOpen ? 'max-w-none' : 'max-w-[1600px]') : 'max-w-7xl'} mx-auto p-3 sm:p-6 pb-12 print:p-0 print:m-0 print:max-w-none print:w-full print:pb-0 flex flex-col gap-6 overflow-x-hidden min-w-0`}>
            {/* Tab Views */}
            <div className="flex-1 w-full min-w-0 max-w-full overflow-x-hidden">
          {feedback && (
            <div
              className={`mb-5 p-4 rounded-2xl text-xs flex items-center justify-between border shadow-sm transition-all animate-fade-in print:hidden ${
                feedback.type === 'success'
                  ? isGray
                    ? 'bg-emerald-100/90 text-emerald-900 border-emerald-300'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                  : isGray
                  ? 'bg-red-100/90 text-red-900 border-red-300'
                  : 'bg-red-50 text-red-900 border-red-200'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                )}
                <span className="font-semibold text-slate-800">
                  {feedback.message}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-slate-400 hover:text-slate-700 text-base leading-none px-1"
              >
                &times;
              </button>
            </div>
          )}

        {/* Tab Views */}
        <ErrorBoundary fallbackTitle="Sekme Yüklenirken Bir Hata Oluştu">
          <Suspense fallback={<TabLoadingSkeleton theme={theme} />}>
            {activeTab === 'kurulum' && (
            <ProjectSetupTab
              params={params}
              onChangeParams={updateCalculatorParams}
              onNext={() => handleSidebarSelectTab('model')}
              onNavigateToModel={() => handleSidebarSelectTab('model')}
              onNavigateToOwners={() => handleSidebarSelectTab('malikler')}
              onOpenTransferModal={() => setIsProjectTransferOpen(true)}
              theme={theme}
              requestedStep={requestedSetupStep}
              navigationRequest={workbenchNavRequest}
              onConsumeNavigationRequest={(nonce) =>
                setWorkbenchNavRequest((prev) => (prev && prev.nonce === nonce ? null : prev))
              }
              onStepChange={setRequestedSetupStep}
              onNavigateToTab={handleSidebarSelectTab}
              onQuickSave={handleCalculate}
              onNavigateToSite={() => handleSidebarSelectTab('surec')}
              buildingModelParams={buildingModelParams}
              onUpdateBuildingModelParams={updateBuildingModelParams}
              onCalculate={handleCalculate}
              onSaveOffer={saveProjectToArchive}
              isArchiveAddressConflict={addressBelongsToAnotherProject}
              savedProjects={historyList}
              onSelectProjectForProgress={handleLoadProjectForProgress}
              onAddNewConstructionProject={handleAddNewConstructionProject}
              onDeleteHistoryProject={handleDeleteHistoryItem}
              onNavigateToContract={() => handleSidebarSelectTab('sozlesme')}
              isFlowOpen={isProjectFlowOpen}
              onToggleFlow={() => setIsProjectFlowOpen((prev) => !prev)}
              onGuardBlocked={(reason) => showNotification('error', reason)}
            />
          )}

          {activeTab === 'model' && (
            <BuildingModelTab
              params={buildingModelParams}
              projectParams={params}
              projectName={params.projectName}
              projectAddress={params.projectAddress}
              landArea={params.landArea}
              onUpdateParams={updateBuildingModelParams}
              onNavigateToSetup={() => navigateToWorkbenchStage(2)}
              onNavigateToArchitecture={() => navigateToWorkbenchStage(3)}
              onNavigateToOwners={() => handleSidebarSelectTab('malikler')}
              onNavigateToOffer={() => handleSidebarSelectTab('teklif')}
              theme={theme}
            />
          )}

          {activeTab === 'maliyet' && (
            <CostDetailsTab
              params={params}
              results={results}
              theme={theme}
              onChangeParams={updateCalculatorParams}
              onCalculate={handleCalculate}
            />
          )}

          {activeTab === 'malikler' && (
            <OwnersTab
              params={params}
              results={results}
              onChangeParams={updateCalculatorParams}
              onCalculate={handleCalculate}
              onNavigateToUnits={() => navigateToWorkbenchStage(3)}
              onNavigateToLandowners={() => navigateToWorkbenchStage(4, 'stage1LandownersSection')}
              onNavigateToCost={() => handleSidebarSelectTab('maliyet')}
              onNavigateToOffer={() => handleSidebarSelectTab('teklif')}
              theme={theme}
            />
          )}

          {activeTab === 'teklif' && (
            <Stage8OfferContractWorkspace
              params={params}
              results={results}
              onUpdateParam={(key, val) => updateCalculatorParams({ [key]: val })}
              onUpdateAllParams={updateCalculatorParams}
              onNavigateToSurec={() => handleSidebarSelectTab('surec')}
              onSaveOffer={saveProjectToArchive}
              evaluation={workbenchEvaluation}
              onSelectWorkbenchStage={(stage, focusFieldId) => {
                navigateToWorkbenchStage(stage, focusFieldId);
              }}
              theme={theme}
              activeSection="offer"
            />
          )}

          {activeTab === 'surec' && (addressBelongsToAnotherProject ? (
            <p role="alert" className="rounded-xl bg-amber-50 p-4 text-amber-900">Bu adresle kayıtlı projeyi şantiye takibi için Proje Arşivi’nden açın.</p>
          ) : (
            <ConstructionProgressTab
              params={params}
              results={results}
              theme={theme}
              savedProjects={historyList}
              onSelectProject={handleLoadProjectForProgress}
              onAddNewProject={handleAddNewConstructionProject}
              onDeleteProject={handleDeleteHistoryItem}
              onSaveCurrentProject={handleCalculate}
              onUpdateParam={(key, val) => updateCalculatorParams({ [key]: val })}
              onUpdateAllParams={updateCalculatorParams}
              onNavigateToOffer={() => handleSidebarSelectTab('teklif')}
              onNavigateToContract={() => handleSidebarSelectTab('sozlesme')}
            />
          ))}

          {activeTab === 'sozlesme' && (
            <Stage8OfferContractWorkspace
              params={params}
              results={results}
              onUpdateParam={(key, val) => updateCalculatorParams({ [key]: val })}
              onUpdateAllParams={updateCalculatorParams}
              onNavigateToSurec={() => handleSidebarSelectTab('surec')}
              onSaveOffer={saveProjectToArchive}
              evaluation={workbenchEvaluation}
              onSelectWorkbenchStage={(stage, focusFieldId) => {
                navigateToWorkbenchStage(stage, focusFieldId);
              }}
              theme={theme}
              activeSection="contract"
            />
          )}

          {activeTab === 'sartname' && (
            <SpecificationTab
              params={params}
              results={results}
              theme={theme}
            />
          )}

          {activeTab === 'raporlar' && (
            <AdminReportTab
              params={params}
              results={results}
              theme={theme}
            />
          )}

          {activeTab === 'profile' && (
            <CompanyProfileTab
              theme={theme}
              params={params}
              results={results}
              historyList={currentArchive}
              onSelectProject={(project, targetTab) => {
                handleLoadProject(project, (targetTab as TabId) || 'kurulum');
              }}
              onNavigateToNewWorkOrder={() => handleStartNewProject()}
              onContinueActiveProject={(targetTab, setupStep, focusFieldId) => {
                activateProjectTabs();
                const resolvedTab = (targetTab as TabId) || 'kurulum';
                if (resolvedTab === 'kurulum' && setupStep !== undefined) {
                  navigateToWorkbenchStage(setupStep, focusFieldId);
                  return;
                }
                const guard = resolveGuardedTabTarget(workbenchEvaluation, resolvedTab);
                if (!guard.allowed) {
                  showNotification('error', guard.blockedReason || 'Önceki zorunlu adımları tamamlayın.');
                  navigateToWorkbenchStage(guard.fallbackStage || 1, guard.focusFieldId);
                  return;
                }
                if (setupStep !== undefined) {
                  setRequestedSetupStep(setupStep);
                }
                setActiveTab(resolvedTab);
                focusElementById(focusFieldId);
              }}
              onNavigateToArchive={() => setActiveTab('gecmis')}
              onNavigateToPortfolio={() => setActiveTab('tamamlanan')}
              onDeleteProject={handleDeleteHistoryItem}
            />
          )}

          {activeTab === 'tamamlanan' && (
            <CompletedProjectsTab
              theme={theme}
              onTrackProgress={(title, address) => {
                const targetAddress = (address || title || '').trim();
                const targetAddressKey = getSafeProjectKey(targetAddress);
                const targetTitleKey = getSafeProjectKey(title || '');
                const normalizedTitle = (title || '').trim().toLowerCase();

                const matchedProject = currentArchive.find((proj) => {
                  const projAddressKey = getSafeProjectKey(proj.projectAddress || '');
                  const projName = (proj.params?.projectName || '').trim().toLowerCase();
                  return (
                    (targetAddressKey && projAddressKey === targetAddressKey) ||
                    (targetTitleKey && projAddressKey === targetTitleKey) ||
                    (normalizedTitle && projName === normalizedTitle)
                  );
                });

                if (matchedProject) {
                  handleLoadProject(matchedProject, 'surec');
                  return;
                }

                handleStartNewProject(targetAddress, {
                  targetTab: 'surec',
                  projectName: title,
                });
              }}
            />
          )}

          {activeTab === 'gecmis' && (
            <HistoryTab
              historyList={historyList}
              onLoadItem={handleLoadProject}
              onClearHistory={handleClearHistory}
              onDeleteItem={handleDeleteHistoryItem}
              onOpenTransferModal={() => setIsProjectTransferOpen(true)}
              theme={theme}
              onNavigate={(targetTab, project) => {
                if (project) {
                  handleLoadProject(project, targetTab);
                } else {
                  setActiveTab(targetTab);
                }
              }}
              onNewProject={() => handleStartNewProject()}
            />
          )}
          </Suspense>
        </ErrorBoundary>
        
      </div>
    </main>
    </div>
    </div>

    {isMenuSettingsOpen && (
      <Suspense fallback={null}>
        <MenuSettingsModal
          isOpen={isMenuSettingsOpen}
          onClose={() => setIsMenuSettingsOpen(false)}
          tabs={tabsConfig}
          onSave={handleSaveTabs}
          theme={theme}
          onChangeTheme={handleSelectTheme}
          onOpenTransferModal={() => setIsProjectTransferOpen(true)}
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onOpenAdminLicenses={() => setIsAdminLicensesOpen(true)}
        />
      </Suspense>
    )}

    <ProjectTransferModal
      isOpen={isProjectTransferOpen}
      onClose={() => setIsProjectTransferOpen(false)}
      currentParams={params}
      currentBuildingModelParams={buildingModelParams}
      onImportProject={handleImportProjectData}
      onExportProject={handleExportJson}
      historyList={historyList}
      theme={theme}
    />

    {isAdminLicensesOpen && (
      <div className="fixed inset-0 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs z-50 p-4">
        <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
            <h3 className="font-bold text-slate-950 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-indigo-600" />
              Yönetici Lisans Paneli
            </h3>
            <button 
              onClick={() => setIsAdminLicensesOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-6">
            <AdminLicenseManager />
          </div>
        </div>
      </div>
    )}

    </div>
    </ErrorBoundary>
  );
}
