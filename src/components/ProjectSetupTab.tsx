import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  FlatItem,
  ProjectParams,
  ExistingBuilding,
  ShopLocation,
  AppTheme,
  PolygonPoint,
  FootprintInputMode,
  CustomFacadeSide,
  RoomType,
} from '../types';
import {
  FileUp,
  FileDown,
  Building2,
  Home,
  Store,
  Car,
  Ruler,
  Plus,
  Check,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Layers,
  Layout,
  DollarSign,
  Users,
  Percent,
  Sliders,
  Info,
  Sparkles,
  MapPin,
  Maximize2,
  ArrowDownUp,
  ChevronDown,
  ChevronUp,
  X,
  BarChart3,
  Palette,
  ShieldCheck,
  Flame,
  Droplets,
  Wind,
  Zap,
  Bath,
  Fan,
  ChefHat,
  Lock,
  Printer,
  FileCheck2,
  FileText,
  FileSpreadsheet,
  ScrollText
} from 'lucide-react';
import { AC_PRESET_OPTIONS, getAcOptionById } from '../utils/acOptions';
import { ZoningAuditPanel } from './ZoningAuditPanel';
import {
  calculateCantileverDetails,
  calculateFlatCount,
  calculateProject,
  calculateUnitAreaBreakdown,
  synchronizeFlats,
} from '../utils/calculatorEngine';
import {
  POLYGON_PRESETS,
  calculatePolygonArea,
  calculatePolygonPerimeter,
  getPolygonBounds,
  generateFacadeConfigs,
  syncPolygonToCustomFacades,
  calculateFootprint,
  buildPolygonEditUpdate,
  buildBaseAreaEditUpdate,
  DEFAULT_CUSTOM_FACADES_4,
  DEFAULT_CUSTOM_FACADES_5,
  DEFAULT_CUSTOM_FACADES_6,
  DEFAULT_CUSTOM_FACADES_8,
} from '../utils/footprintUtils';
import { TabId } from '../config/tabs';
import { WorkbenchHeader } from './ProjectWorkbench/WorkbenchHeader';
import { WorkbenchSidebar } from './ProjectWorkbench/WorkbenchSidebar';
import { Stage1ProjectIdentity } from './ProjectWorkbench/Stage1ProjectIdentity';
import { Stage2LandAndZoning } from './ProjectWorkbench/Stage2LandAndZoning';
import { Stage4LandownerRegistry } from './ProjectWorkbench/Stage4LandownerRegistry';
import {
  WorkbenchLiveSummary,
  evaluateWorkbenchProject,
  WorkbenchNavigationRequest,
  WorkbenchStageNavigationOptions,
  resolveStage6SubViewForNavigation,
  resolveStage8SubViewForNavigation,
  resolveGuardedStageTarget,
  buildStageReviewStampPatch,
} from './ProjectWorkbench/WorkbenchLiveSummary';
import { CostDetailsTab } from './CostDetailsTab';
import { BuildingModelTab } from './BuildingModelTab';
import { OwnersTab } from './OwnersTab';
import { Stage8OfferContractWorkspace } from './Stage8OfferContract/Stage8OfferContractWorkspace';
import { ConstructionProgressTab } from './ConstructionProgressTab';
import { SpecificationTab } from './SpecificationTab';
import { AdminReportTab } from './AdminReportTab';
import { getInitialBuildingModelParams } from '../utils/buildingModelUtils';
import { BuildingModelParams, SavedProjectData } from '../types';
import {
  isProjectAddressSaved,
  parseClampedInteger,
  parseOptionalPositiveNumber,
  resolveArchitecturalStagePreview,
} from '../utils/workbenchHelpers';
import { ConfirmModal } from './ConfirmModal';

interface ProjectSetupTabProps {
  params: ProjectParams;
  onChangeParams: (newParams: ProjectParams | Partial<ProjectParams>) => void;
  theme?: AppTheme;
  onNext: () => void;
  onNavigateToModel?: () => void;
  onNavigateToOwners?: () => void;
  onOpenTransferModal?: () => void;
  requestedStep?: number;
  navigationRequest?: WorkbenchNavigationRequest | null;
  onConsumeNavigationRequest?: (nonce: number) => void;
  onStepChange?: (step: number) => void;
  onNavigateToTab?: (tabId: TabId) => void;
  onQuickSave?: () => void;
  onNavigateToSite?: () => void;
  buildingModelParams?: BuildingModelParams;
  onUpdateBuildingModelParams?: (updates: Partial<BuildingModelParams>) => void;
  onCalculate?: () => void;
  onSaveOffer?: (offerMeta: ProjectParams['offerMeta']) => boolean;
  isArchiveAddressConflict?: boolean;
  savedProjects?: SavedProjectData[];
  onSelectProjectForProgress?: (project: SavedProjectData) => void;
  onAddNewConstructionProject?: (newProject: SavedProjectData) => void;
  onDeleteHistoryProject?: (address: string) => void;
  onNavigateToContract?: () => void;
  isFlowOpen?: boolean;
  onToggleFlow?: () => void;
  onGuardBlocked?: (reason: string) => void;
}

export const ProjectSetupTab: React.FC<ProjectSetupTabProps> = ({
  params,
  onChangeParams,
  theme = 'light',
  onNext,
  onNavigateToModel,
  onNavigateToOwners,
  onOpenTransferModal,
  requestedStep,
  navigationRequest,
  onConsumeNavigationRequest,
  onStepChange,
  onNavigateToTab,
  onQuickSave,
  onNavigateToSite,
  buildingModelParams: propBuildingModelParams,
  onUpdateBuildingModelParams,
  onCalculate,
  onSaveOffer,
  isArchiveAddressConflict,
  savedProjects,
  onSelectProjectForProgress,
  onAddNewConstructionProject,
  onDeleteHistoryProject,
  onNavigateToContract,
  isFlowOpen,
  onToggleFlow,
  onGuardBlocked,
}) => {
  const isDark = theme === 'dark';
  const isGray = theme === 'gray';
  const textTitle = isDark ? 'text-slate-100' : 'text-slate-900';
  const textMuted = isDark ? 'text-slate-400' : 'text-slate-500';
  const bgCard = isDark
    ? 'bg-slate-900 border-slate-800'
    : isGray
    ? 'bg-white border-slate-300'
    : 'bg-white border-slate-200/90 shadow-xs';
  const innerCardBg = isDark
    ? 'bg-slate-950/60 border-slate-800'
    : isGray
    ? 'bg-slate-50 border-slate-300'
    : 'bg-slate-50/80 border-slate-200/80';
  const inputBg = isDark
    ? 'bg-slate-950 text-slate-100 border-slate-700 focus:border-indigo-400'
    : 'bg-white text-slate-900 border-slate-300 focus:border-indigo-500';
  const focusRingClass = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-900'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';

  const inputClass = `w-full min-h-10 text-xs font-semibold px-3.5 py-2.5 rounded-xl border transition-colors focus:outline-hidden focus:ring-2 ${
    isDark
      ? 'bg-slate-950 text-slate-100 border-slate-700 placeholder:text-slate-500 focus:border-indigo-400 focus:ring-indigo-500/20'
      : 'bg-white text-slate-900 border-slate-300 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-indigo-500/20'
  }`;

  const addressInputRef = useRef<HTMLInputElement>(null);

  const [pendingDeleteBuilding, setPendingDeleteBuilding] = useState<ExistingBuilding | null>(null);

  // Workbench Flow States
  const [internalFlowOpen, setInternalFlowOpen] = useState<boolean>(false);
  const effectiveFlowOpen = isFlowOpen !== undefined ? isFlowOpen : internalFlowOpen;
  const handleToggleFlow = onToggleFlow || (() => setInternalFlowOpen((prev) => !prev));
  const [workbenchStage, setWorkbenchStage] = useState<number>(() => {
    if (requestedStep && requestedStep >= 1 && requestedStep <= 9) return requestedStep;
    return 1;
  });
  const [openFacadeEditorOnStage4, setOpenFacadeEditorOnStage4] = useState(false);
  const [internalBuildingModelParams, setInternalBuildingModelParams] = useState<BuildingModelParams>(() => {
    return getInitialBuildingModelParams();
  });
  const activeBuildingModelParams = propBuildingModelParams || internalBuildingModelParams;
  const handleUpdateBuildingModel =
    onUpdateBuildingModelParams ||
    ((updates: Partial<BuildingModelParams>) =>
      setInternalBuildingModelParams((prev) => ({ ...prev, ...updates })));
  const isProjectSaved = useMemo(
    () => isProjectAddressSaved(savedProjects, params.projectAddress),
    [savedProjects, params.projectAddress]
  );

  // Calculate live project results once for metrics and feasibility analysis
  const results = useMemo(() => calculateProject(params), [params]);

  // Group flats by floor for read-only architectural summary in Stage 2 (sharing & distribution is managed in Stage 4)
  const groupedFlats = useMemo(() => {
    const groups: Record<number, FlatItem[]> = {};
    params.flats.forEach(flat => {
      if (flat.flatType === 'shelter' || flat.flatType === 'parking' || flat.flatType === 'storage') {
        return;
      }
      const floor = flat.floorNumber ?? 0;
      if (!groups[floor]) groups[floor] = [];
      groups[floor].push(flat);
    });
    // Sort floors from top to bottom (highest floor number first)
    return Object.entries(groups).sort((a, b) => Number(b[0]) - Number(a[0]));
  }, [params.flats]);

  const distributionUnits = groupedFlats.flatMap(([, flats]) => flats);
  const contractorIds = new Set([
    ...(params.contractorFlatIds || []),
    ...params.flats.filter(flat => flat.isContractorShare).map(flat => flat.id),
  ]);
  const contractorUnitCount = distributionUnits.filter(flat => contractorIds.has(flat.id)).length;

  const setActiveStep = (step: number) => {
    if (onStepChange) onStepChange(step);
  };

  const [stage5SubView, setStage5SubView] = useState<'spec' | 'takeoff' | 'comfort'>('spec');
  const [stage6SubView, setStage6SubView] = useState<'cost' | 'admin_report'>('cost');
  const [stage8SubView, setStage8SubView] = useState<'offer' | 'contract'>('offer');
  const [stage8NavTick, setStage8NavTick] = useState<number>(0);
  const [gateNotice, setGateNotice] = useState<string | null>(null);

  const workbenchEvaluation = useMemo(
    () => evaluateWorkbenchProject(params, results, isProjectSaved),
    [params, results, isProjectSaved]
  );
  const latestEvaluationRef = useRef(workbenchEvaluation);
  latestEvaluationRef.current = workbenchEvaluation;
  const latestParamsRef = useRef(params);
  latestParamsRef.current = params;

  const focusDomTarget = (focusFieldId?: string, highlight = false) => {
    if (!focusFieldId) return;
    window.setTimeout(() => {
      const el = document.getElementById(focusFieldId);
      if (el) {
        for (let group = el.closest('details'); group; group = group.parentElement?.closest('details') ?? null) {
          group.open = true;
        }
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (highlight) {
          el.classList.add('ring-4', 'ring-indigo-500/60', 'ring-offset-2', 'transition-all', 'duration-700');
          window.setTimeout(() => {
            el.classList.remove('ring-4', 'ring-indigo-500/60', 'ring-offset-2');
          }, 2500);
        }
        if (
          el instanceof HTMLInputElement ||
          el instanceof HTMLSelectElement ||
          el instanceof HTMLButtonElement ||
          el.tabIndex >= -1
        ) {
          el.focus({ preventScroll: true });
        }
      }
    }, 80);
  };

  useEffect(() => {
    if (requestedStep !== undefined && requestedStep >= 1 && requestedStep <= 9) {
      const evalSnap = latestEvaluationRef.current;
      const guard = resolveGuardedStageTarget(evalSnap, requestedStep);
      setWorkbenchStage(guard.targetStage);
      if (!guard.allowed && guard.blockedReason) {
        setGateNotice(guard.blockedReason);
        if (guard.focusFieldId) focusDomTarget(guard.focusFieldId, true);
      } else {
        setGateNotice(null);
        const stageEval = evalSnap.stages[guard.targetStage];
        if (stageEval && !stageEval.hasUpstreamChange) {
          const stampPatch = buildStageReviewStampPatch(
            latestParamsRef.current,
            guard.targetStage,
            evalSnap.upstreamFingerprints
          );
          if (stampPatch) onChangeParams(stampPatch);
        }
      }
    }
  }, [requestedStep]);

  useEffect(() => {
    if (!navigationRequest) return;
    const evalSnap = latestEvaluationRef.current;
    const normalized = Math.min(9, Math.max(1, navigationRequest.step));
    const guard = resolveGuardedStageTarget(
      evalSnap,
      normalized,
      navigationRequest.focusFieldId,
      navigationRequest
    );
    const targetStage = guard.targetStage;
    const targetFocusId = guard.focusFieldId;

    setWorkbenchStage(targetStage);
    setActiveStep(targetStage);

    if (!guard.allowed && guard.blockedReason) {
      setGateNotice(guard.blockedReason);
      onGuardBlocked?.(guard.blockedReason);
    } else {
      setGateNotice(null);
      const stageEval = evalSnap.stages[targetStage];
      if (stageEval && !stageEval.hasUpstreamChange) {
        const stampPatch = buildStageReviewStampPatch(
          latestParamsRef.current,
          targetStage,
          evalSnap.upstreamFingerprints
        );
        if (stampPatch) onChangeParams(stampPatch);
      }
    }

    if (targetStage === 7 || targetStage === 6) {
      setStage6SubView((prev) =>
        resolveStage6SubViewForNavigation(prev, {
          focusFieldId: targetFocusId,
          explicitSubView: guard.options?.stage6SubView,
        })
      );
    } else if (targetStage === 8) {
      setStage8SubView((prev) =>
        resolveStage8SubViewForNavigation(prev, guard.options?.stage8SubView)
      );
      if (guard.options?.stage8SubView) {
        setStage8NavTick((n) => n + 1);
      }
    }

    focusDomTarget(targetFocusId, true);
    onConsumeNavigationRequest?.(navigationRequest.nonce);
  }, [navigationRequest, onConsumeNavigationRequest]);

  const goToStage = (
    stage: number,
    focusFieldId?: string,
    options?: WorkbenchStageNavigationOptions
  ) => {
    const normalized = Math.min(9, Math.max(1, stage));
    const guard = resolveGuardedStageTarget(
      workbenchEvaluation,
      normalized,
      focusFieldId,
      options
    );
    const targetStage = guard.targetStage;
    const targetFocusId = guard.focusFieldId;

    setWorkbenchStage(targetStage);
    setActiveStep(targetStage);
    setOpenFacadeEditorOnStage4(false);

    if (!guard.allowed && guard.blockedReason) {
      setGateNotice(guard.blockedReason);
      onGuardBlocked?.(guard.blockedReason);
    } else {
      setGateNotice(null);
      const stageEval = workbenchEvaluation.stages[targetStage];
      if (stageEval && !stageEval.hasUpstreamChange) {
        const stampPatch = buildStageReviewStampPatch(
          params,
          targetStage,
          workbenchEvaluation.upstreamFingerprints
        );
        if (stampPatch) onChangeParams(stampPatch);
      }
    }

    if (targetStage === 7 || targetStage === 6) {
      setStage6SubView((prev) =>
        resolveStage6SubViewForNavigation(prev, {
          focusFieldId: targetFocusId,
          explicitSubView: guard.options?.stage6SubView,
        })
      );
    } else if (targetStage === 8) {
      setStage8SubView((prev) =>
        resolveStage8SubViewForNavigation(prev, guard.options?.stage8SubView)
      );
      if (guard.options?.stage8SubView) {
        setStage8NavTick((n) => n + 1);
      }
    }

    focusDomTarget(targetFocusId, !guard.allowed);
  };

  const architecturalPreview = useMemo(
    () => resolveArchitecturalStagePreview(params, results),
    [params, results]
  );

  const activeComfortStats = useMemo(() => {
    const items = [
      { active: !!params.hasUnderfloorHeating, cost: results.underfloorHeatingCost || 0 },
      { active: !!params.hasWaterFiltration, cost: results.waterFiltrationCost || 0 },
      { active: !!params.hasAcOption, cost: results.acCostTotal || 0 },
      { active: !!params.hasThermostaticShowerMixer, cost: results.thermostaticMixerCost || 0 },
      { active: !!params.hasLinearShowerDrain, cost: results.linearDrainCost || 0 },
      { active: !!params.hasBathroomHumidityFan, cost: results.bathroomHumidityFanCost || 0 },
      { active: !!params.hasTouchlessKitchenFaucet, cost: results.touchlessKitchenFaucetCost || 0 },
      { active: !!params.hasSmartDoorLock, cost: results.smartDoorLockCost || 0 },
      { active: !!params.hasGenerator, cost: results.generatorCost || 0 },
      { active: !!params.hasPorcelainCountertop, cost: results.porcelainCountertopCost || 0 },
    ];
    const activeItems = items.filter((i) => i.active);
    return {
      count: activeItems.length,
      totalCost: activeItems.reduce((sum, i) => sum + i.cost, 0),
    };
  }, [params, results]);

  // Y-5: Bağımsız bölüm sayısı değiştiğinde mevcut dairelerin manuel alan ve arsa payı değerlerini ezmeden senkronize et
  const expectedFlatCount = useMemo(() => calculateFlatCount(params), [params]);
  useEffect(() => {
    if (params.flats && params.flats.length !== expectedFlatCount && expectedFlatCount > 0) {
      onChangeParams({ flatCount: expectedFlatCount });
    }
  }, [expectedFlatCount, params.flats?.length]);

  // Reuse single central calculation result (no duplicate calculateProject call)
  const newFloorCount = params.floorCount || 5;
  const newFlatsPerFloor = params.flatsPerFloor || 2;
  const newHasShop = !!params.hasGroundFloorShop;
  const newShopCount = params.shopCount || (newHasShop ? 1 : 0);
  const newShopLocation = params.shopLocation || 'ground';
  const shopRequiresBasement = !!params.hasGroundFloorShop && newShopLocation !== 'ground';
  const resFloors = newHasShop ? Math.max(0, newFloorCount - 1) : newFloorCount;

  // Konsol Çıkma Alan Etkisi Hesabı (N-Cephe, L-Tipi ve Bitişik Nizam Uyumlu)
  const footprintCalc = calculateFootprint(params.footprintInputMode, params);
  const activeBaseArea = results.baseArea || footprintCalc.area || 100;
  const cantileverInfo = calculateCantileverDetails(params, activeBaseArea, footprintCalc);

  const handleConfirmDeleteBuilding = () => {
    if (!pendingDeleteBuilding) return;
    const id = pendingDeleteBuilding.id;
    const updated = (params.existingBuildings || []).filter((b) => b.id !== id);
    onChangeParams({
      existingBuildings: updated,
    });
    setPendingDeleteBuilding(null);
  };

  const handleBaseAreaInputChange = (valStr: string) => {
    if (valStr === '') {
      onChangeParams({ baseBuildArea: 0 });
      return;
    }
    const parsed = parseFloat(valStr);
    if (isNaN(parsed) || parsed <= 0) return;
    const patch = buildBaseAreaEditUpdate(params, parsed, activePoints);
    onChangeParams(patch);
    if (!onUpdateBuildingModelParams) {
      setInternalBuildingModelParams((prev) => ({ ...prev, ...patch }));
    }
  };

  // Polygon & Geometry handling
  const activeInputMode = params.footprintInputMode || 'directArea';
  const activePoints = useMemo(() => {
    if (params.polygonPoints && params.polygonPoints.length >= 3) {
      return params.polygonPoints;
    }
    // Scale the default rectangle to params.baseBuildArea
    const defaultPoints = POLYGON_PRESETS.rectangle.points;
    const targetArea = params.baseBuildArea || 150;
    const currentArea = calculatePolygonArea(defaultPoints);
    if (currentArea > 0 && targetArea > 0) {
      const scaleFactor = Math.sqrt(targetArea / currentArea);
      return defaultPoints.map(p => ({
        ...p,
        x: Math.round(p.x * scaleFactor * 100) / 100,
        y: Math.round(p.y * scaleFactor * 100) / 100,
      }));
    }
    return defaultPoints;
  }, [params.polygonPoints, params.baseBuildArea]);

  const currentPolyArea = calculatePolygonArea(activePoints);
  const currentPolyPerimeter = calculatePolygonPerimeter(activePoints);
  const currentPolyBounds = getPolygonBounds(activePoints);
  const directAreaFootprint = useMemo(
    () => calculateFootprint('directArea', params),
    [params.baseBuildArea, params.facadeWidth, params.facadeDepth]
  );

  useEffect(() => {
    if (params.footprintInputMode === 'polygonDraw' && currentPolyArea > 0) {
      const rounded = Math.round(currentPolyArea * 10) / 10;
      if (Math.abs((params.baseBuildArea || 0) - rounded) > 0.5) {
        onChangeParams({
          baseBuildArea: rounded,
        });
      }
    }
  }, [currentPolyArea, params.footprintInputMode, params.baseBuildArea]);

  const handlePolygonPointsChange = (newPoints: PolygonPoint[]) => {
    const patch = buildPolygonEditUpdate(params, newPoints);
    onChangeParams(patch);
    if (!onUpdateBuildingModelParams) {
      setInternalBuildingModelParams((prev) => ({ ...prev, ...patch }));
    }
  };

  const handleApplyPreset = (presetKey: string) => {
    const preset = POLYGON_PRESETS[presetKey];
    if (!preset) return;

    // Scale points to match params.baseBuildArea if defined
    let pointsToApply = preset.points;
    const targetArea = params.baseBuildArea || 150;
    const currentArea = calculatePolygonArea(pointsToApply);
    if (currentArea > 0 && targetArea > 0) {
      const scaleFactor = Math.sqrt(targetArea / currentArea);
      pointsToApply = pointsToApply.map(p => ({
        ...p,
        x: Math.round(p.x * scaleFactor * 100) / 100,
        y: Math.round(p.y * scaleFactor * 100) / 100,
      }));
    }

    handlePolygonPointsChange(pointsToApply);
  };

  return (
    <div className="space-y-5 pb-12">
      {/* 1. Üst Bölüm: Proje Künyesi ve Hızlı Karar İşlemleri */}
      <WorkbenchHeader
        params={params}
        results={results}
        theme={theme}
        isProjectSaved={isProjectSaved}
        activeStage={workbenchStage}
        evaluation={workbenchEvaluation}
        isFlowOpen={effectiveFlowOpen}
        onToggleFlow={handleToggleFlow}
        onSelectStage={goToStage}
        onOpenTransferModal={onOpenTransferModal}
        onExportPdf={() => goToStage(8, undefined, { stage8SubView: 'offer' })}
        onQuickSave={onQuickSave || onCalculate}
        onNavigateToSite={() => goToStage(9)}
      />

      {/* 2. Ana Çalışma Masası Grid Düzeni (Akış Şeması Açıldığında Sol Navigasyon Kompakt Simge Moduna Geçer) */}
      <div
        className={`grid grid-cols-1 gap-5 items-start ${
          effectiveFlowOpen
            ? 'lg:grid-cols-[240px_minmax(0,1fr)] 2xl:grid-cols-[240px_minmax(0,1fr)_290px]'
            : '2xl:grid-cols-[minmax(0,1fr)_290px]'
        }`}
      >
        {/* Sol Bölüm: Proje Akış Şeması (Genişletildiğinde Gösterilir) */}
        {effectiveFlowOpen && (
          <div className="hidden lg:block lg:sticky lg:top-20">
            <WorkbenchSidebar
              activeWorkbenchStage={workbenchStage}
              onSelectWorkbenchStage={goToStage}
              onClose={handleToggleFlow}
              params={params}
              results={results}
              isProjectSaved={isProjectSaved}
              evaluation={workbenchEvaluation}
              theme={theme}
            />
          </div>
        )}

        {/* Orta Bölüm: Aktif Aşama Çalışma Alanı */}
        <div className="space-y-5 min-w-0">
          {gateNotice && (
            <div
              role="alert"
              className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs ${
                isDark
                  ? 'border-rose-800/80 bg-rose-950/40 text-rose-200'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Lock className="w-4 h-4 shrink-0 text-rose-500" />
                <span className="font-semibold leading-snug">{gateNotice}</span>
              </div>
              <button
                type="button"
                aria-label="Uyarıyı kapat"
                onClick={() => setGateNotice(null)}
                className={`p-1 rounded-lg cursor-pointer shrink-0 ${
                  isDark ? 'hover:bg-rose-900/50 text-rose-300' : 'hover:bg-rose-100 text-rose-700'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {(() => {
            const activeStageEval = workbenchEvaluation.stages[workbenchStage];
            const activeCriticalIssues = workbenchEvaluation.issues.filter(
              (issue) => issue.stage === workbenchStage && issue.severity === 'critical'
            );

            return (
              <>
                {workbenchStage >= 2 && activeStageEval?.hasUpstreamChange && (
                  <div
                    role="status"
                    className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs ${
                      isDark
                        ? 'border-amber-700/70 bg-amber-950/40 text-amber-200'
                        : 'border-amber-300 bg-amber-50 text-amber-950'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                      <div className="space-y-0.5">
                        <div className="font-bold">Önceki Aşamalarda Değişiklik Yapıldı — Kontrol Gerekli</div>
                        <p className={isDark ? 'text-amber-300/90' : 'text-amber-900/80'}>
                          {activeStageEval.needsReviewReason ||
                            'Üst aşamalardaki güncelleme sonrası veriler otomatik senkronize edildi. Değerleri kontrol edip onaylayın.'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const patch = buildStageReviewStampPatch(
                          params,
                          workbenchStage,
                          workbenchEvaluation.upstreamFingerprints
                        );
                        if (patch) onChangeParams(patch);
                        setGateNotice(null);
                      }}
                      className={`min-h-9 px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${focusRingClass}`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Değişiklikleri Onayla</span>
                    </button>
                  </div>
                )}

                {activeCriticalIssues.length > 0 && (
                  <div
                    className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
                      isDark
                        ? 'border-amber-800/70 bg-slate-900 text-amber-200'
                        : 'border-amber-200 bg-amber-50/70 text-amber-950'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>Sonraki aşamaya geçmek için bu adımdaki zorunlu alanları tamamlayın:</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {activeCriticalIssues.map((issue) => (
                        <button
                          key={issue.id}
                          type="button"
                          onClick={() => focusDomTarget(issue.focusFieldId, true)}
                          className={`underline font-semibold cursor-pointer ${
                            isDark ? 'text-amber-300 hover:text-amber-200' : 'text-amber-900 hover:text-indigo-700'
                          }`}
                        >
                          {issue.message}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            );
          })()}

          {workbenchStage >= 4 && workbenchStage <= 7 && (
            <dl
              className={`grid gap-3 rounded-xl border p-4 text-sm sm:grid-cols-3 ${
                isDark
                  ? 'border-slate-800 bg-slate-900'
                  : isGray
                  ? 'border-slate-300 bg-white'
                  : 'border-slate-200 bg-white'
              }`}
            >
              {[
                ['Toplam proje bedeli', results.grandTotal, 'TL'],
                ['Ortalama brüt m² bedeli', results.grossCostPerSqM, 'TL/m²'],
                ['Kalan malik bakiyesi', results.flatResults.reduce((sum, flat) =>
                  sum + (flat.isContractorShare ? 0 : flat.netRemainingDebt || 0), 0), 'TL'],
              ].map(([label, value, unit]) => (
                <div key={String(label)}>
                  <dt className={textMuted}>{label}</dt>
                  <dd className={`mt-1 text-base font-bold tabular-nums ${textTitle}`}>
                    {Number(value).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} {unit}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {/* 1. AŞAMA: MÜŞTERİ VE PROJE TANIMLAMA */}
          {workbenchStage === 1 && (
            <Stage1ProjectIdentity
              params={params}
              onChangeParams={onChangeParams}
              theme={theme}
              addressInputRef={addressInputRef}
              isProjectSaved={isProjectSaved}
              isArchiveAddressConflict={isArchiveAddressConflict}
              evaluation={workbenchEvaluation}
              onNextStage={() => goToStage(2)}
            />
          )}

          {/* 2. AŞAMA: ARSA VE İMAR ANALİZİ (OTOPARK HARCI & MEVZUAT DENETİMİ DAHİL) */}
          {workbenchStage === 2 && (
            <Stage2LandAndZoning
              params={params}
              results={results}
              onChangeParams={onChangeParams}
              theme={theme}
              evaluation={workbenchEvaluation}
              activePoints={activePoints}
              currentPolyBounds={currentPolyBounds}
              currentPolyPerimeter={currentPolyPerimeter}
              activeBuildingModelParams={activeBuildingModelParams}
              onBaseAreaInputChange={handleBaseAreaInputChange}
              onPolygonPointsChange={handlePolygonPointsChange}
              onApplyPreset={handleApplyPreset}
              onRequestDeleteBuilding={(b) => setPendingDeleteBuilding(b)}
              onGoToStage={goToStage}
              parkingAndAuditSlot={
                <details className={`${bgCard} rounded-2xl p-4 border sm:p-6`}>
                  <summary className={`min-h-9 flex items-center cursor-pointer text-sm font-bold ${textTitle}`}>
                    Otopark harcı hesabı ve İstanbul imar mevzuatı denetimi (I-43 dahil)
                  </summary>
                  <div className="mt-4 space-y-5">
                    {/* OTOPARK HARCI HESAPLAMA MODÜLÜ */}
                    <div className="space-y-4">
                      <div
                        className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl border ${
                          isDark
                            ? 'bg-indigo-500/10 border-indigo-500/30'
                            : 'bg-indigo-50/50 border-indigo-200'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                            <Car className="w-5 h-5" />
                          </div>
                          <div>
                            <h3 className={`text-sm font-bold ${textTitle}`}>
                              Otopark Harcı Hesaplama Modülü
                            </h3>
                            <p className={`text-xs leading-relaxed ${textMuted}`}>
                              Otopark Yönetmeliği esaslarına göre arsa payı, yapı yaklaşık maliyeti, bölgesel katsayı ve kentsel dönüşüm %75 yasal indirimiyle harç analizi.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <label htmlFor="parkingFeeModeSelect" className={`text-xs font-bold whitespace-nowrap ${textTitle}`}>
                            Teklife Etkisi:
                          </label>
                          <select
                            id="parkingFeeModeSelect"
                            value={params.parkingFeeMode || 'excluded'}
                            onChange={(e) => onChangeParams({ parkingFeeMode: e.target.value as any })}
                            className={`min-h-10 text-xs font-bold px-3 py-2 rounded-xl border cursor-pointer ${inputBg}`}
                          >
                            <option value="none">Hesaplamayı Kapat</option>
                            <option value="excluded">Teklif Harici (İşveren Öder)</option>
                            <option value="included">Teklife Dahil (Müteahhit Öder)</option>
                          </select>
                        </div>
                      </div>

                      {params.parkingFeeMode !== 'none' && (
                        <div className={`grid grid-cols-1 lg:grid-cols-12 gap-5 p-4 rounded-xl border ${innerCardBg}`}>
                          {/* Parametre Girdileri */}
                          <div className="lg:col-span-6 space-y-4">
                            <h4 className={`text-xs font-bold uppercase tracking-wider ${textTitle}`}>
                              Harcı Etkileyen Mevzuat Parametreleri
                            </h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                              <div className="space-y-1">
                                <label htmlFor="providedParkingSpacesInput" className={`text-xs font-semibold block ${textTitle}`}>
                                  Yapılan Otopark Sayısı (Adet)
                                </label>
                                <input
                                  id="providedParkingSpacesInput"
                                  type="number"
                                  min="0"
                                  value={params.providedParkingSpaces !== undefined ? params.providedParkingSpaces : 0}
                                  onChange={(e) => onChangeParams({ providedParkingSpaces: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                                  placeholder="Yapılan otopark sayısı"
                                  className={`w-full min-h-10 text-xs font-bold font-mono tabular-nums px-3 py-2 rounded-xl border ${inputBg}`}
                                />
                                <span className={`text-[11px] block leading-tight ${textMuted}`}>
                                  Parselde yapılan otopark adedi zorunlu miktarı düşürür.
                                </span>
                              </div>

                              <div className="space-y-1">
                                <label htmlFor="parkingLandTaxValueInput" className={`text-xs font-semibold block ${textTitle}`}>
                                  Emlak Vergisi Arsa m² Değeri (A)
                                </label>
                                <div className="relative flex items-center">
                                  <input
                                    id="parkingLandTaxValueInput"
                                    type="number"
                                    min="0"
                                    value={params.parkingLandTaxValue !== undefined ? params.parkingLandTaxValue : 12000}
                                    onChange={(e) => onChangeParams({ parkingLandTaxValue: Math.max(0, parseFloat(e.target.value) || 0) })}
                                    placeholder="Emlak vergisi değeri"
                                    className={`w-full min-h-10 text-xs font-bold font-mono tabular-nums pl-3 pr-9 py-2 rounded-xl border ${inputBg}`}
                                  />
                                  <span className={`absolute right-3 text-xs font-bold font-mono ${textMuted}`}>TL</span>
                                </div>
                                <span className={`text-[11px] block leading-tight ${textMuted}`}>
                                  Belediye emlak vergisi arsa rayiç m² bedelidir.
                                </span>
                              </div>

                              <div className="space-y-1">
                                <label htmlFor="parkingBuildingCostValueInput" className={`text-xs font-semibold block ${textTitle}`}>
                                  Yapı Yaklaşık Birim Maliyeti (B)
                                </label>
                                <div className="relative flex items-center">
                                  <input
                                    id="parkingBuildingCostValueInput"
                                    type="number"
                                    min="0"
                                    value={params.parkingBuildingCostValue !== undefined ? params.parkingBuildingCostValue : 9000}
                                    onChange={(e) => onChangeParams({ parkingBuildingCostValue: Math.max(0, parseFloat(e.target.value) || 0) })}
                                    placeholder="Maliye birim değeri"
                                    className={`w-full min-h-10 text-xs font-bold font-mono tabular-nums pl-3 pr-9 py-2 rounded-xl border ${inputBg}`}
                                  />
                                  <span className={`absolute right-3 text-xs font-bold font-mono ${textMuted}`}>TL</span>
                                </div>
                                <span className={`text-[11px] block leading-tight ${textMuted}`}>
                                  Bakanlık tebliğindeki otopark birim yapı bedelidir.
                                </span>
                              </div>

                              <div className="space-y-1">
                                <label htmlFor="parkingRegionalRatioInput" className={`text-xs font-semibold block ${textTitle}`}>
                                  Belediye Bölge Katsayısı (Y)
                                </label>
                                <div className="flex items-center gap-2 min-h-10">
                                  <input
                                    id="parkingRegionalRatioInput"
                                    type="range"
                                    min="60"
                                    max="100"
                                    step="5"
                                    value={params.parkingRegionalRatio !== undefined ? params.parkingRegionalRatio : 80}
                                    onChange={(e) => onChangeParams({ parkingRegionalRatio: parseInt(e.target.value, 10) })}
                                    className="flex-1 accent-indigo-600 cursor-pointer h-1.5 bg-slate-300 rounded-lg"
                                  />
                                  <span
                                    className={`text-xs font-bold font-mono tabular-nums px-2 py-1 rounded-md border min-w-[52px] text-center ${
                                      isDark
                                        ? 'text-indigo-300 bg-indigo-500/15 border-indigo-500/30'
                                        : 'text-indigo-700 bg-indigo-50 border-indigo-200'
                                    }`}
                                  >
                                    %{params.parkingRegionalRatio !== undefined ? params.parkingRegionalRatio : 80}
                                  </span>
                                </div>
                                <span className={`text-[11px] block leading-tight ${textMuted}`}>
                                  Belediye meclis kararı bölgesel katsayısı (%60 – %100).
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Canlı Hesaplama Sonuçları */}
                          <div
                            className={`lg:col-span-6 rounded-xl border p-4 space-y-4 flex flex-col justify-between tabular-nums ${
                              isDark
                                ? 'bg-slate-900 border-slate-800'
                                : 'bg-white border-slate-200'
                            }`}
                          >
                            <div>
                              <div
                                className={`text-xs font-bold flex items-center justify-between border-b pb-2 mb-3 ${
                                  isDark ? 'text-slate-100 border-slate-800' : 'text-slate-800 border-slate-100'
                                }`}
                              >
                                <span>Mevzuat Özeti ve Harç Sonucu</span>
                                {results.parkingFeeIsKentselDiscount && (
                                  <span
                                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${
                                      isDark
                                        ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
                                        : 'text-emerald-800 bg-emerald-50 border-emerald-200'
                                    }`}
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    %75 Kentsel İndirim Aktif
                                  </span>
                                )}
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
                                <div className={`p-2.5 rounded-lg border space-y-0.5 ${innerCardBg}`}>
                                  <span className={`text-[10px] font-bold uppercase ${textMuted}`}>Zorunluluk</span>
                                  <div className={`text-xs font-black font-mono ${textTitle}`}>
                                    {results.parkingRequiredSpaces?.toLocaleString('tr-TR')} Araç
                                  </div>
                                </div>

                                <div className={`p-2.5 rounded-lg border space-y-0.5 ${innerCardBg}`}>
                                  <span className={`text-[10px] font-bold uppercase ${textMuted}`}>Eksik Araç</span>
                                  <div className={`text-xs font-black font-mono ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                                    {results.parkingDeficientSpaces?.toLocaleString('tr-TR')} Araç
                                  </div>
                                </div>

                                <div className={`p-2.5 rounded-lg border space-y-0.5 ${innerCardBg}`}>
                                  <span className={`text-[10px] font-bold uppercase ${textMuted}`}>1 Araç Bedeli</span>
                                  <div className={`text-xs font-black font-mono ${textTitle}`}>
                                    {results.parkingBirimBedeli?.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                  </div>
                                </div>

                                <div className={`p-2.5 rounded-lg border space-y-0.5 ${innerCardBg}`}>
                                  <span className={`text-[10px] font-bold uppercase ${textMuted}`}>Daire Başı Pay</span>
                                  <div className={`text-xs font-black font-mono ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                                    {results.parkingFeePerFlat?.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${innerCardBg}`}>
                              <div>
                                <span className={`text-[11px] font-bold uppercase block ${textMuted}`}>
                                  Toplam Ödenecek Otopark Harcı ({results.parkingDeficientSpaces?.toLocaleString('tr-TR')} Araç)
                                </span>
                                <div className="flex items-baseline gap-2 mt-1">
                                  <span className={`text-xl font-black font-mono ${textTitle}`}>
                                    {results.parkingFeeActual?.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                  </span>
                                  <span className={`text-xs font-semibold ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`}>
                                    (Daire başı: {results.parkingFeePerFlat?.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL)
                                  </span>
                                </div>
                                <span className={`text-[11px] block mt-0.5 ${textMuted}`}>
                                  {results.parkingDeficientSpaces} Araç × {results.parkingBirimBedeli?.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL {results.parkingFeeIsKentselDiscount ? '(%75 kentsel indirimli)' : ''}
                                </span>
                              </div>
                              <div className="shrink-0">
                                {params.parkingFeeMode === 'included' ? (
                                  <div className="text-left sm:text-right">
                                    <span
                                      className={`inline-block text-xs font-bold px-2.5 py-1 rounded-lg border ${
                                        isDark
                                          ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
                                          : 'text-emerald-800 bg-emerald-50 border-emerald-200'
                                      }`}
                                    >
                                      Teklife Dahil Edildi
                                    </span>
                                    <span className={`block text-[11px] mt-1 ${textMuted}`}>Müteahhit maliyetine dahil.</span>
                                  </div>
                                ) : (
                                  <div className="text-left sm:text-right">
                                    <span
                                      className={`inline-block text-xs font-bold px-2.5 py-1 rounded-lg border ${
                                        isDark
                                          ? 'text-amber-300 bg-amber-500/15 border-amber-500/30'
                                          : 'text-amber-800 bg-amber-50 border-amber-200'
                                      }`}
                                    >
                                      Teklif Harici (İşveren Öder)
                                    </span>
                                    <span className={`block text-[11px] mt-1 ${textMuted}`}>Malikler/işveren belediyeye öder.</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* MEVZUAT VE İMAR DENETİMİ PANELİ */}
                    <div className={`pt-4 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                      <ZoningAuditPanel params={params} theme={theme} defaultExpanded />
                    </div>
                  </div>
                </details>
              }
            />
          )}

      {/* 3. AŞAMA: MİMARİ TASARIM VE YAPILANDIRMA */}
      {workbenchStage === 3 && (() => {
        const stage3Status = workbenchEvaluation.stages[3]?.status;
        const archBadge =
          stage3Status === 'completed'
            ? {
                label: 'Bina Planı Hazır',
                classes: isDark
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200',
                isOk: true,
              }
            : stage3Status === 'needs_check'
            ? {
                label: 'Bölüm Kontrolü Gerekli',
                classes: isDark
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  : 'bg-amber-50 text-amber-800 border-amber-200',
                isOk: false,
              }
            : {
                label: 'Kat & Daire Bekleniyor',
                classes: isDark
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  : 'bg-amber-50 text-amber-800 border-amber-200',
                isOk: false,
              };

        return (
        <div className="space-y-5 animate-fade-in">
          <div className={`${bgCard} rounded-2xl border p-4 sm:p-6 space-y-5`}>
            <div className={`flex flex-wrap items-start justify-between gap-3 pb-4 border-b ${isDark ? 'border-slate-800' : isGray ? 'border-slate-300' : 'border-slate-200/80'}`}>
              <div className="space-y-1 min-w-0">
                <h2 className={`text-base sm:text-lg font-bold tracking-tight ${textTitle}`}>
                  3. Mimari Tasarım ve Yapılandırma
                </h2>
                <p className={`text-xs leading-relaxed ${textMuted}`}>
                  2. aşamadaki parsel ve taban oturumu sınırlarına göre kat sayısı, daire dağılımı, bodrum, çatı ve konsol çıkma kurgusunu belirleyin.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ${archBadge.classes}`}
                >
                  {archBadge.isOk ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  <span>{archBadge.label}</span>
                </span>
                <button
                  type="button"
                  onClick={() => goToStage(2, 'projectBaseAreaInput')}
                  className={`min-h-9 rounded-lg border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${focusRingClass} ${
                    isDark
                      ? 'border-emerald-800/70 bg-emerald-950/50 text-emerald-300 hover:bg-emerald-950'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  }`}
                  title="Arsa ve taban oturumunu 2. aşamada düzenle"
                >
                  Taban oturumu {params.baseBuildArea.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} m² · 2. aşamada düzenle
                </button>
              </div>
            </div>

            {/* PLANLANAN YENİ BİNA PARAMETRELERİ */}
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                {/* GRUP 1: YAPI GEOMETRİSİ (6 Columns) */}
                <div className={`md:col-span-6 p-4 rounded-xl border space-y-3.5 ${innerCardBg}`}>
                  <div className={`flex items-center justify-between pb-2 border-b ${isDark ? 'border-slate-800' : 'border-slate-200/80'}`}>
                    <div className="flex items-center gap-2">
                      <Ruler className={`w-4 h-4 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                      <span className={`text-sm font-bold ${textTitle}`}>Kat ve yapı ölçüleri</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Normal Kat Sayısı */}
                    <div>
                      <label htmlFor="minimalFloorCountInput" className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        Kat sayısı (zemin dahil, bodrum hariç)
                      </label>
                      <input
                        id="minimalFloorCountInput"
                        type="number"
                        min={1}
                        max={40}
                        value={params.floorCount || ''}
                        onChange={(e) => {
                          const clamped = parseClampedInteger(e.target.value, 1, 40);
                          onChangeParams({
                            floorCount: clamped === null ? 0 : clamped,
                          });
                        }}
                        className={`w-full min-h-10 text-sm font-bold font-mono tabular-nums px-3 py-2 rounded-lg border ${inputBg} ${focusRingClass}`}
                      />
                      {params.floorCount > 0 && (
                        <span className={`mt-1 block text-xs tabular-nums ${textMuted}`}>
                          Zemin + {params.floorCount - 1} normal kat (maks. 40)
                        </span>
                      )}
                    </div>

                    {/* Kat Yüksekliği */}
                    <div>
                      <label htmlFor="minimalFloorHeightInput" className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        Kat yüksekliği (m)
                      </label>
                      <input
                        id="minimalFloorHeightInput"
                        type="number"
                        step={0.05}
                        min={2.5}
                        max={4.5}
                        value={params.floorHeight || 2.9}
                        onChange={(e) => {
                          const parsed = parseFloat(e.target.value);
                          onChangeParams({
                            floorHeight: Number.isFinite(parsed) ? Math.min(4.5, Math.max(2.5, parsed)) : 2.9,
                          });
                        }}
                        className={`w-full min-h-10 text-sm font-bold font-mono tabular-nums px-3 py-2 rounded-lg border ${inputBg} ${focusRingClass}`}
                      />
                    </div>

                    {/* Balkon */}
                    <div>
                      <label className={`flex min-h-9 items-center gap-2 text-sm font-semibold cursor-pointer ${textTitle}`}>
                        <input
                          type="checkbox"
                          checked={(params.balconyDepth ?? 1.4) > 0}
                          onChange={(e) => onChangeParams({ balconyDepth: e.target.checked ? 1.4 : 0 })}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                        />
                        <span>Balkon</span>
                        <span aria-hidden="true" className={`text-xs font-medium ${textMuted}`}>
                          {(params.balconyDepth ?? 1.4) > 0 ? 'Açık' : 'Kapalı'}
                        </span>
                      </label>
                      {(params.balconyDepth ?? 1.4) > 0 && (
                        <input
                          aria-label="Balkon derinliği (m)"
                          type="number"
                          step="0.1"
                          min="0"
                          max="3"
                          value={params.balconyDepth ?? 1.4}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            onChangeParams({ balconyDepth: Number.isFinite(val) ? Math.min(3, Math.max(0, val)) : 1.4 });
                          }}
                          className={`mt-1 w-full min-h-10 rounded-lg border px-3 py-2 text-sm font-mono tabular-nums ${inputBg} ${focusRingClass}`}
                        />
                      )}
                    </div>

                    {/* Asansör */}
                    <div id="stage3ElevatorGroup" tabIndex={-1} className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                      <label className={`flex min-h-9 items-center gap-2 text-sm font-semibold cursor-pointer ${textTitle}`}>
                        <input
                          type="checkbox"
                          checked={(params.elevatorCount ?? 1) > 0}
                          onChange={(e) => onChangeParams({ elevatorCount: e.target.checked ? 1 : 0 })}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                        />
                        <span>Asansör</span>
                        <span aria-hidden="true" className={`text-xs font-medium ${textMuted}`}>
                          {(params.elevatorCount ?? 1) > 0 ? 'Açık' : 'Kapalı'}
                        </span>
                      </label>
                      {(params.elevatorCount ?? 1) > 0 && (
                        <select
                          aria-label="Asansör adedi"
                          value={params.elevatorCount ?? 1}
                          onChange={(e) => onChangeParams({ elevatorCount: Number(e.target.value) })}
                          className={`mt-1 w-full min-h-10 rounded-lg border px-3 py-2 text-sm font-semibold ${inputBg} ${focusRingClass}`}
                        >
                          <option value={1}>1 asansör</option>
                          <option value={2}>2 asansör</option>
                          <option value={3}>3 asansör</option>
                        </select>
                      )}
                    </div>
                  </div>
                </div>

                {/* GRUP 2: BAĞIMSIZ BÖLÜM PLANLAMA (6 Columns) */}
                <div
                  className={`md:col-span-6 p-4 rounded-xl border space-y-3.5 ${
                    isDark
                      ? 'bg-indigo-950/20 border-indigo-900/50'
                      : 'bg-indigo-50/40 border-indigo-200/70'
                  }`}
                >
                  <div className={`flex items-center gap-2 pb-2 border-b ${isDark ? 'border-indigo-900/50' : 'border-indigo-200/60'}`}>
                    <Layout className={`w-4 h-4 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                    <span className={`text-sm font-bold ${textTitle}`}>Daire planı</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                    <div className="space-y-3">
                      {/* Katta Daire Sayısı */}
                      <div>
                        <label htmlFor="minimalFlatsPerFloorInput" className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                          Katta daire sayısı
                        </label>
                        <input
                          id="minimalFlatsPerFloorInput"
                          type="number"
                          min={1}
                          max={10}
                          value={params.flatsPerFloor || ''}
                          onChange={(e) => {
                            const clamped = parseClampedInteger(e.target.value, 1, 10);
                            onChangeParams({
                              flatsPerFloor: clamped === null ? 0 : clamped,
                            });
                          }}
                          className={`w-full min-h-10 text-sm font-bold font-mono tabular-nums px-3 py-2 rounded-lg border ${inputBg} ${focusRingClass}`}
                        />
                      </div>

                      {/* Daire Oda Planı */}
                      <div>
                        <label htmlFor="minimalRoomTypeSelect" className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                          Varsayılan oda planı
                        </label>
                        <select
                          id="minimalRoomTypeSelect"
                          value={params.roomType || '3+1'}
                          onChange={(e) => onChangeParams({ roomType: e.target.value as RoomType })}
                          className={`w-full min-h-10 text-sm font-semibold px-3 py-2 rounded-lg border ${inputBg} ${focusRingClass}`}
                        >
                          <option value="1+1">1+1 Stüdyo</option>
                          <option value="2+1">2+1 Standart</option>
                          <option value="3+1">3+1 Geniş</option>
                          <option value="4+1">4+1 Lüks</option>
                          <option value="5+1">5+1 Büyük</option>
                        </select>
                      </div>
                    </div>

                    {/* Toplam Bağımsız Bölüm (Display) */}
                    <div
                      className={`p-3.5 rounded-xl border space-y-2 flex flex-col justify-between ${
                        isDark
                          ? 'bg-slate-900 border-indigo-900/60'
                          : 'bg-white border-indigo-200/80 shadow-xs'
                      }`}
                    >
                      <span className={`block text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`}>
                        Hesaplanan Toplam
                      </span>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className={`text-3xl font-black font-mono tabular-nums ${textTitle}`}>
                          {results.unitBreakdown?.totalUnits || calculateFlatCount(params)}
                        </span>
                        <span className={`text-[11px] font-bold uppercase ${textMuted}`}>Bölüm</span>
                      </div>
                      <div className={`flex flex-wrap gap-1.5 pt-2 border-t text-xs font-semibold tabular-nums ${isDark ? 'border-slate-800 text-slate-300' : 'border-slate-100 text-slate-700'}`}>
                        <span>
                          {results.unitBreakdown ? results.unitBreakdown.residentialCount : resFloors * newFlatsPerFloor} konut
                        </span>
                        {(results.unitBreakdown ? results.unitBreakdown.commercialCount > 0 : newHasShop) && (
                          <span>
                            · {results.unitBreakdown ? results.unitBreakdown.commercialCount : newShopCount} dükkân
                          </span>
                        )}
                        {results.unitBreakdown?.mansardUnitsCount ? (
                          <span>· {results.unitBreakdown.mansardUnitsCount} mansart</span>
                        ) : null}
                        {(results.unitBreakdown?.basementUnitsCount ?? 0) > 0 && (
                          <span>· {results.unitBreakdown.basementUnitsCount} bodrum</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Alt Satır: Bodrum, Zemin Kat Dükkan, Çatı ve Konsol Çıkma */}
              <section
                aria-labelledby="stage3-building-options"
                className={`space-y-3 border-t pt-4 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}
              >
                <h3 id="stage3-building-options" className={`text-sm font-bold ${textTitle}`}>
                  Bodrum, dükkân, çatı ve çıkma
                </h3>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {/* Bodrum Kat Grubu */}
                  <div
                    id="stage3BasementCard"
                    tabIndex={-1}
                    className={`p-4 rounded-xl border transition-colors space-y-3 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      (params.basementCount !== undefined ? params.basementCount > 0 : true)
                        ? isDark
                          ? 'bg-indigo-950/20 border-indigo-800/70'
                          : 'bg-indigo-50/30 border-indigo-200'
                        : isDark
                        ? 'bg-slate-950/50 border-slate-800'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className={`flex min-h-9 flex-wrap items-center gap-2 text-sm font-semibold cursor-pointer ${textTitle}`}>
                        <input
                          type="checkbox"
                          checked={(params.basementCount ?? 1) > 0}
                          disabled={shopRequiresBasement && (params.basementCount ?? 1) > 0}
                          onChange={(e) => onChangeParams({ basementCount: e.target.checked ? 1 : 0 })}
                          className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
                        />
                        <span>Bodrum kat</span>
                        <span
                          aria-hidden="true"
                          className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                            (params.basementCount ?? 1) > 0
                              ? isDark
                                ? 'bg-emerald-950/70 text-emerald-300'
                                : 'bg-emerald-50 text-emerald-800'
                              : isDark
                              ? 'bg-slate-800 text-slate-400'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {(params.basementCount ?? 1) > 0 ? 'Açık' : 'Kapalı'}
                        </span>
                      </label>
                      {(params.basementCount !== undefined ? params.basementCount > 0 : true) && (
                        <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${inputBg}`}>
                          <input
                            id="stage3BasementCountInput"
                            aria-label="Bodrum kat sayısı"
                            type="number"
                            min={1}
                            max={5}
                            value={params.basementCount || 1}
                            onChange={(e) => {
                              const clamped = parseClampedInteger(e.target.value, 1, 5);
                              onChangeParams({ basementCount: clamped ?? 1 });
                            }}
                            className={`w-10 text-sm font-bold font-mono tabular-nums bg-transparent outline-none ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}
                          />
                          <span className={`text-[11px] font-bold uppercase ${textMuted}`}>Kat</span>
                        </div>
                      )}
                    </div>

                    {shopRequiresBasement && (
                      <p className={`text-xs ${isDark ? 'text-indigo-300' : 'text-indigo-800'}`}>
                        Dükkân konumu bodrum içeriyor. Bodrumu kapatmak için önce dükkân konumunu Zemin yapın veya dükkânı kapatın.
                      </p>
                    )}

                    {(params.basementCount !== undefined ? params.basementCount > 0 : true) ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-xs font-bold uppercase tracking-wide ${textMuted}`}>
                            Ünite Dağılımı
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const newUnits = [...(params.basementConfig || [])];
                              newUnits.push({ id: Date.now().toString(), type: 'commercial_shop', count: 1 });
                              onChangeParams({ basementConfig: newUnits });
                            }}
                            className={`min-h-9 inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors cursor-pointer ${focusRingClass}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Ünite Ekle</span>
                          </button>
                        </div>

                        <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1 custom-scrollbar">
                          {!params.basementConfig || params.basementConfig.length === 0 ? (
                            <div
                              className={`p-3 border border-dashed rounded-lg space-y-2 ${
                                isDark
                                  ? 'border-slate-700 bg-slate-900/60'
                                  : 'border-slate-300 bg-white/70'
                              }`}
                            >
                              <label htmlFor="stage3BasementPurposeSelect" className={`block text-xs font-medium ${textMuted}`}>
                                Varsayılan bodrum kullanım amacı
                              </label>
                              <select
                                id="stage3BasementPurposeSelect"
                                value={params.basementPurpose || 'shelter_depot'}
                                onChange={(e) => onChangeParams({ basementPurpose: e.target.value })}
                                className={`w-full min-h-9 text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${inputBg} ${focusRingClass}`}
                              >
                                <option value="shelter_depot">Sığınak & Depo</option>
                                <option value="parking">Otopark</option>
                                <option value="commercial_shop">Ticari İşyeri</option>
                                <option value="residential">Konut (Daire)</option>
                              </select>
                            </div>
                          ) : (
                            params.basementConfig.map((unit, idx) => (
                              <div
                                key={unit.id}
                                className={`border rounded-lg p-2.5 flex flex-col gap-2 ${
                                  isDark
                                    ? 'bg-slate-900 border-slate-700'
                                    : 'bg-white border-indigo-200/70'
                                }`}
                              >
                                <div className="flex items-center gap-2">
                                  <select
                                    aria-label={`${idx + 1}. bodrum ünitesi türü`}
                                    value={unit.type}
                                    onChange={(e) => {
                                      const newUnits = [...(params.basementConfig || [])];
                                      newUnits[idx] = { ...unit, type: e.target.value as any };
                                      onChangeParams({ basementConfig: newUnits });
                                    }}
                                    className={`flex-1 min-w-0 min-h-9 text-xs font-semibold px-2 rounded-md border ${inputBg} ${focusRingClass}`}
                                  >
                                    <option value="commercial_shop">İşyeri (B.B.)</option>
                                    <option value="shop_storage">Zemin Dükkân Deposu (Bodrum)</option>
                                    <option value="residential">Konut (B.B.)</option>
                                    <option value="shelter">Sığınak</option>
                                    <option value="parking">Otopark</option>
                                    <option value="storage">Depo / Ortak Alan</option>
                                  </select>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <input
                                      aria-label={`${idx + 1}. bodrum ünitesi adedi`}
                                      type="number"
                                      min={1}
                                      max={50}
                                      value={unit.count}
                                      onChange={(e) => {
                                        const newUnits = [...(params.basementConfig || [])];
                                        const clamped = parseClampedInteger(e.target.value, 1, 50);
                                        newUnits[idx] = { ...unit, count: clamped ?? 1 };
                                        onChangeParams({ basementConfig: newUnits });
                                      }}
                                      className={`w-12 min-h-9 text-xs font-bold font-mono tabular-nums text-center rounded-md border ${inputBg} ${focusRingClass}`}
                                    />
                                    <span className={`text-[11px] font-semibold ${textMuted}`}>Adet</span>
                                  </div>
                                  <button
                                    type="button"
                                    aria-label={`${idx + 1}. bodrum ünitesini kaldır`}
                                    onClick={() => {
                                      const newUnits = params.basementConfig?.filter((u) => u.id !== unit.id);
                                      onChangeParams({ basementConfig: newUnits });
                                    }}
                                    className={`min-h-9 min-w-9 shrink-0 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${focusRingClass} ${
                                      isDark
                                        ? 'border-red-900/70 bg-red-950/40 text-red-300 hover:bg-red-950'
                                        : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                                    }`}
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  aria-label={`${idx + 1}. bodrum ünitesi açıklaması`}
                                  placeholder="Açıklama (opsiyonel)..."
                                  value={unit.description || ''}
                                  onChange={(e) => {
                                    const newUnits = [...(params.basementConfig || [])];
                                    newUnits[idx] = { ...unit, description: e.target.value };
                                    onChangeParams({ basementConfig: newUnits });
                                  }}
                                  className={`w-full min-h-9 text-xs px-2.5 py-1.5 rounded-md border ${inputBg} ${focusRingClass}`}
                                />
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className={`text-xs ${textMuted}`}>Bodrum kat planlanmadı.</p>
                    )}
                  </div>

                  {/* Zemin Kat Dükkan Grubu */}
                  <div
                    className={`p-4 rounded-xl border transition-colors space-y-3 ${
                      !!params.hasGroundFloorShop
                        ? isDark
                          ? 'bg-amber-950/20 border-amber-800/60'
                          : 'bg-amber-50/30 border-amber-200'
                        : isDark
                        ? 'bg-slate-950/50 border-slate-800'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className={`flex min-h-9 flex-wrap items-center gap-2 text-sm font-semibold cursor-pointer ${textTitle}`}>
                        <input
                          type="checkbox"
                          checked={!!params.hasGroundFloorShop}
                          onChange={(e) => {
                            const isChecked = e.target.checked;
                            const footprintResult = calculateFootprint(params.footprintInputMode, params);
                            const baseArea = params.baseBuildArea || footprintResult.area || 100;
                            const nextShopCount = isChecked ? params.shopCount || 1 : 0;
                            const hasBasement = (params.basementCount ?? 1) > 0;
                            const defaultShopBase = parseFloat(
                              (baseArea / Math.max(1, nextShopCount)).toFixed(2)
                            );
                            const shouldDefaultLinkBasement =
                              isChecked &&
                              hasBasement &&
                              params.basementLinkedToShop !== false;
                            onChangeParams({
                              hasGroundFloorShop: isChecked,
                              shopCount: nextShopCount,
                              shopArea: isChecked
                                ? params.shopArea && params.shopArea > 0
                                  ? params.shopArea
                                  : defaultShopBase
                                : params.shopArea,
                              ...(shouldDefaultLinkBasement
                                ? {
                                    basementLinkedToShop: true,
                                    shopLocation: 'both' as ShopLocation,
                                    shopBasementAnnexArea:
                                      params.shopBasementAnnexArea && params.shopBasementAnnexArea > 0
                                        ? params.shopBasementAnnexArea
                                        : defaultShopBase,
                                  }
                                : {}),
                            });
                          }}
                          className="w-4 h-4 text-amber-600 rounded cursor-pointer"
                        />
                        <span>Zemin dükkân</span>
                        <span
                          aria-hidden="true"
                          className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                            params.hasGroundFloorShop
                              ? isDark
                                ? 'bg-emerald-950/70 text-emerald-300'
                                : 'bg-emerald-50 text-emerald-800'
                              : isDark
                              ? 'bg-slate-800 text-slate-400'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {params.hasGroundFloorShop ? 'Açık' : 'Kapalı'}
                        </span>
                      </label>
                      {params.hasGroundFloorShop && (
                        <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${inputBg}`}>
                          <input
                            id="stage3ShopCountInput"
                            aria-label="Dükkân adedi"
                            type="number"
                            min={1}
                            max={10}
                            value={params.shopCount || 1}
                            onChange={(e) => {
                              const clamped = parseClampedInteger(e.target.value, 1, 10);
                              onChangeParams({ shopCount: clamped ?? 1 });
                            }}
                            className={`w-10 text-sm font-bold font-mono tabular-nums bg-transparent outline-none ${isDark ? 'text-amber-300' : 'text-amber-800'}`}
                          />
                          <span className={`text-[11px] font-bold uppercase ${textMuted}`}>Adet</span>
                        </div>
                      )}
                    </div>
                    {params.hasGroundFloorShop ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label htmlFor="stage3ShopLocationSelect" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                              Konum &amp; Eklenti Yapısı
                            </label>
                            <select
                              id="stage3ShopLocationSelect"
                              value={
                                params.basementLinkedToShop === true
                                  ? 'both'
                                  : params.shopLocation || 'ground'
                              }
                              onChange={(e) => {
                                const shopLocation = e.target.value as ShopLocation;
                                const perShopBase = parseFloat(
                                  ((params.baseBuildArea || 100) / Math.max(1, params.shopCount || 1)).toFixed(2)
                                );
                                const currentShopArea = params.shopArea || perShopBase;
                                onChangeParams({
                                  shopLocation,
                                  basementLinkedToShop:
                                    shopLocation === 'both'
                                      ? true
                                      : shopLocation === 'ground' && (params.basementCount ?? 1) > 0
                                      ? false
                                      : undefined,
                                  basementCount:
                                    shopLocation === 'ground'
                                      ? params.basementCount
                                      : Math.max(1, params.basementCount ?? 1),
                                  ...(shopLocation === 'both'
                                    ? {
                                        shopArea: currentShopArea,
                                        shopBasementAnnexArea:
                                          params.shopBasementAnnexArea && params.shopBasementAnnexArea > 0
                                            ? params.shopBasementAnnexArea
                                            : perShopBase,
                                      }
                                    : {}),
                                });
                              }}
                              className={`w-full min-h-9 text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${inputBg} ${focusRingClass}`}
                            >
                              <option value="both">Zemin + Bodrum Eklentili (Tek Bölüm)</option>
                              <option value="ground">Zemin Kat (Bodrum Ayrı Bölüm)</option>
                              <option value="basement">Bodrum Kat</option>
                            </select>
                          </div>
                          <div>
                            <label htmlFor="stage3ShopHeightInput" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                              Yükseklik (m)
                            </label>
                            <input
                              id="stage3ShopHeightInput"
                              type="number"
                              step={0.1}
                              min={2.8}
                              max={5.5}
                              value={params.shopHeight || 3.8}
                              onChange={(e) => {
                                const parsed = parseFloat(e.target.value);
                                onChangeParams({
                                  shopHeight: Number.isFinite(parsed) ? Math.min(5.5, Math.max(2.8, parsed)) : 3.8,
                                });
                              }}
                              className={`w-full min-h-9 text-xs font-bold font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputBg} ${focusRingClass}`}
                            />
                          </div>
                        </div>

                        {(params.basementCount ?? 1) > 0 && (
                          <div
                            className={`rounded-lg border p-2.5 flex flex-wrap items-center justify-between gap-2 ${
                              isDark
                                ? 'border-slate-700/80 bg-slate-900/60'
                                : 'border-slate-200 bg-white/80'
                            }`}
                          >
                            <label className={`flex items-center gap-2 text-xs font-semibold cursor-pointer ${textTitle}`}>
                              <input
                                id="stage3BasementLinkedToShopToggle"
                                type="checkbox"
                                checked={
                                  params.basementLinkedToShop !== undefined
                                    ? params.basementLinkedToShop
                                    : params.shopLocation === 'both' ||
                                      Boolean(params.basementConfig?.some((u) => u.type === 'shop_storage'))
                                }
                                onChange={(e) => {
                                  const linked = e.target.checked;
                                  const perShopBase = parseFloat(
                                    ((params.baseBuildArea || 100) / Math.max(1, params.shopCount || 1)).toFixed(2)
                                  );
                                  onChangeParams({
                                    basementLinkedToShop: linked,
                                    shopLocation: linked ? 'both' : 'ground',
                                    ...(linked
                                      ? {
                                          shopArea: params.shopArea || perShopBase,
                                          shopBasementAnnexArea:
                                            params.shopBasementAnnexArea && params.shopBasementAnnexArea > 0
                                              ? params.shopBasementAnnexArea
                                              : perShopBase,
                                        }
                                      : {
                                          basementPurpose:
                                            params.basementPurpose === 'residential'
                                              ? 'residential'
                                              : 'commercial_shop',
                                          basementShopCount: Math.max(1, params.basementShopCount || 1),
                                        }),
                                  });
                                }}
                                className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
                              />
                              <span>Bodrum dükkâna bağlı (eklenti)</span>
                            </label>
                            <span className={`text-[11px] ${textMuted}`}>
                              {params.basementLinkedToShop !== undefined
                                ? params.basementLinkedToShop
                                  ? 'Ayrı bölüm sayılmaz · Brüt alan dükkâna eklenir'
                                  : 'Bodrum ayrı bağımsız bölüm olarak sayılır'
                                : params.shopLocation === 'both'
                                ? 'Ayrı bölüm sayılmaz · Brüt alan dükkâna eklenir'
                                : 'Bağlı değil'}
                            </span>
                          </div>
                        )}

                        {(() => {
                          const hasBasementAnnex =
                            (params.basementCount ?? 1) > 0 &&
                            (params.basementLinkedToShop === true ||
                              (params.basementLinkedToShop === undefined &&
                                (params.shopLocation === 'both' ||
                                  Boolean(params.basementConfig?.some((u) => u.type === 'shop_storage')))));
                          const defaultGroundShopArea = parseFloat(
                            ((params.baseBuildArea || 100) / Math.max(1, params.shopCount || 1)).toFixed(2)
                          );
                          const groundShopAreaVal = params.shopArea || defaultGroundShopArea;
                          const annexShopAreaVal = hasBasementAnnex
                            ? params.shopBasementAnnexArea && params.shopBasementAnnexArea > 0
                              ? params.shopBasementAnnexArea
                              : defaultGroundShopArea
                            : 0;
                          const totalCombinedShopArea = parseFloat(
                            (groundShopAreaVal + annexShopAreaVal).toFixed(2)
                          );

                          return (
                            <div className={`space-y-2.5 pt-2.5 border-t ${isDark ? 'border-amber-900/40' : 'border-amber-200/70'}`}>
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <label htmlFor="stage3ShopAreaInput" className={`text-xs font-semibold block ${textTitle}`}>
                                    {hasBasementAnnex ? 'Zemin kat dükkân alanı (brüt m²)' : 'Ortalama dükkân (brüt m²)'}
                                  </label>
                                  <span className={`text-[11px] font-medium font-mono tabular-nums block ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                                    Tahmini net: ~{Math.round(calculateUnitAreaBreakdown({ area: totalCombinedShopArea, flatType: 'shop' }).netArea)} m²
                                  </span>
                                </div>
                                <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${inputBg}`}>
                                  <input
                                    id="stage3ShopAreaInput"
                                    type="number"
                                    step={0.1}
                                    min={10}
                                    max={2000}
                                    value={groundShopAreaVal}
                                    onChange={(e) => {
                                      const parsed = parseFloat(e.target.value);
                                      onChangeParams({
                                        shopArea: Number.isFinite(parsed) ? Math.min(2000, Math.max(10, parsed)) : defaultGroundShopArea,
                                      });
                                    }}
                                    className={`w-16 text-sm font-bold font-mono tabular-nums bg-transparent outline-none ${isDark ? 'text-amber-300' : 'text-amber-800'}`}
                                  />
                                  <span className={`text-[11px] font-bold ${textMuted}`}>m²</span>
                                </div>
                              </div>

                              {hasBasementAnnex && (
                                <>
                                  <div className="flex items-center justify-between gap-2">
                                    <div>
                                      <label
                                        htmlFor="stage3ShopBasementAnnexAreaInput"
                                        className={`text-xs font-semibold block ${textTitle}`}
                                      >
                                        Bodrum kat eklenti / depo alanı (brüt m²)
                                      </label>
                                      <span className={`text-[11px] block ${textMuted}`}>
                                        Zemin dükkâna bağlı eklenti (ayrı bağımsız bölüm sayılmaz)
                                      </span>
                                    </div>
                                    <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${inputBg}`}>
                                      <input
                                        id="stage3ShopBasementAnnexAreaInput"
                                        type="number"
                                        step={0.1}
                                        min={5}
                                        max={2000}
                                        value={annexShopAreaVal}
                                        onChange={(e) => {
                                          const parsed = parseFloat(e.target.value);
                                          onChangeParams({
                                            shopBasementAnnexArea: Number.isFinite(parsed)
                                              ? Math.min(2000, Math.max(5, parsed))
                                              : defaultGroundShopArea,
                                          });
                                        }}
                                        className={`w-16 text-sm font-bold font-mono tabular-nums bg-transparent outline-none ${isDark ? 'text-amber-300' : 'text-amber-800'}`}
                                      />
                                      <span className={`text-[11px] font-bold ${textMuted}`}>m²</span>
                                    </div>
                                  </div>

                                  <div
                                    className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold tabular-nums ${
                                      isDark
                                        ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-200'
                                        : 'border-indigo-200 bg-indigo-50/70 text-indigo-900'
                                    }`}
                                  >
                                    Tek Bağımsız Bölüm: Zemin {groundShopAreaVal} m² + Bodrum Eklenti {annexShopAreaVal} m² = Toplam {totalCombinedShopArea} m²
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      <p className={`text-xs ${textMuted}`}>Zemin katta konut daireleri planlandı.</p>
                    )}
                  </div>

                  {/* Çatı Tipi Grubu */}
                  <div className={`p-4 rounded-xl border space-y-3 ${innerCardBg}`}>
                    <div className={`text-sm font-bold flex items-center gap-2 ${textTitle}`}>
                      <Home className={`w-4 h-4 ${isDark ? 'text-slate-400' : 'text-slate-600'}`} />
                      <span>Çatı ve çatı arası</span>
                    </div>
                    <div className="space-y-2.5">
                      <div>
                        <label htmlFor="stage3RoofTypeSelect" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                          Çatı formu
                        </label>
                        <select
                          id="stage3RoofTypeSelect"
                          value={params.roofType || 'gable'}
                          onChange={(e) => onChangeParams({ roofType: e.target.value as any })}
                          className={`w-full min-h-10 text-xs font-semibold px-3 py-2 rounded-lg border ${inputBg} ${focusRingClass}`}
                        >
                          <option value="gable">Kırma Çatı</option>
                          <option value="flat">Teras Çatı (Düz)</option>
                          <option value="mansard">Mansart Çatı</option>
                          <option value="duplex">Çatı Dubleksi</option>
                        </select>
                      </div>
                      {(params.roofType === 'mansard' || params.roofType === 'duplex') && (
                        <div>
                          <label htmlFor="stage3RoofAtticSelect" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                            Çatı arası kullanım şekli
                          </label>
                          <select
                            id="stage3RoofAtticSelect"
                            value={params.roofAtticType || (params.roofType === 'mansard' ? 'independent' : 'duplex_unified')}
                            onChange={(e) => onChangeParams({ roofAtticType: e.target.value as any })}
                            className={`w-full min-h-10 text-xs font-semibold px-3 py-2 rounded-lg border ${inputBg} ${focusRingClass}`}
                          >
                            <option value="duplex_unified">Alt katla birleşik (dubleks piyes)</option>
                            <option value="independent">Bağımsız ayrı daire</option>
                          </select>
                        </div>
                      )}
                      {(params.roofType === 'mansard' || params.roofAtticType === 'independent') && (
                        <p
                          className={`rounded-lg border px-2.5 py-2 text-[11px] leading-relaxed ${
                            isDark
                              ? 'border-amber-800/60 bg-amber-950/30 text-amber-200'
                              : 'border-amber-200 bg-amber-50 text-amber-900'
                          }`}
                        >
                          İstanbul uyarısı: Çatı arasında bağımsız bölüm tanımlayan İBB 2025 plan notu Şubat 2026 yargı kararıyla iptal edilmiştir. Ruhsat güvenliği için alt katla birleşik dubleks önerilir.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Konsol Çıkma Grubu */}
                  <div
                    id="stage3CantileverCard"
                    tabIndex={-1}
                    className={`p-4 rounded-xl border transition-colors space-y-3 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      !!params.hasCantilever
                        ? isDark
                          ? 'bg-emerald-950/20 border-emerald-800/60'
                          : 'bg-emerald-50/30 border-emerald-200'
                        : isDark
                        ? 'bg-slate-950/50 border-slate-800'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className={`flex min-h-9 flex-wrap items-center gap-2 text-sm font-semibold cursor-pointer ${textTitle}`}>
                        <input
                          type="checkbox"
                          checked={!!params.hasCantilever}
                          onChange={(e) =>
                            onChangeParams({
                              ...params,
                              hasCantilever: e.target.checked,
                              cantileverDepth: e.target.checked ? params.cantileverDepth || 1.2 : 0,
                            })
                          }
                          className="w-4 h-4 text-emerald-600 rounded cursor-pointer"
                        />
                        <span>Konsol çıkma</span>
                        <span
                          aria-hidden="true"
                          className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                            params.hasCantilever
                              ? isDark
                                ? 'bg-emerald-950/70 text-emerald-300'
                                : 'bg-emerald-50 text-emerald-800'
                              : isDark
                              ? 'bg-slate-800 text-slate-400'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {params.hasCantilever ? 'Açık' : 'Kapalı'}
                        </span>
                      </label>
                      {params.hasCantilever && params.cantileverDirection !== 'custom' && (
                        <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${inputBg}`}>
                          <input
                            type="number"
                            step={0.1}
                            min={0.2}
                            max={3.0}
                            aria-label="Genel çıkma derinliği (m)"
                            value={params.cantileverDepth || 1.2}
                            onChange={(e) => {
                              const parsed = parseFloat(e.target.value);
                              onChangeParams({
                                ...params,
                                cantileverDepth: Number.isFinite(parsed) ? Math.min(3, Math.max(0.2, parsed)) : 1.2,
                              });
                            }}
                            className={`w-12 text-sm font-bold font-mono tabular-nums bg-transparent outline-none ${isDark ? 'text-emerald-300' : 'text-emerald-800'}`}
                          />
                          <span className={`text-[11px] font-bold ${textMuted}`}>m</span>
                        </div>
                      )}
                    </div>
                    {params.hasCantilever ? (
                      <div className="space-y-2.5">
                        <label className={`block text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                          Çıkma yapılacak cepheler
                          <select
                            value={params.cantileverDirection === 'open_facades' ? 'all' : params.cantileverDirection || 'front_back'}
                            onChange={(e) =>
                              onChangeParams({
                                cantileverDirection: e.target.value as ProjectParams['cantileverDirection'],
                                facadeCantilevers:
                                  e.target.value === 'custom'
                                    ? cantileverInfo.facades.map((facade) => facade.cantileverDepth)
                                    : [],
                              })
                            }
                            className={`mt-1 w-full min-h-10 rounded-lg border px-3 py-2 text-xs font-semibold ${inputBg} ${focusRingClass}`}
                          >
                            <option value="all">Uygun tüm cepheler</option>
                            <option value="front">Ön cephe</option>
                            <option value="front_back">Ön ve arka cephe</option>
                            <option value="custom">Cepheye göre ayrı ölçü</option>
                          </select>
                        </label>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {cantileverInfo.facades.map((facade) => (
                            <label
                              key={facade.index}
                              className={`rounded-lg border p-2.5 text-xs ${
                                isDark
                                  ? 'border-slate-700 bg-slate-900 text-slate-200'
                                  : 'border-slate-200 bg-white text-slate-800'
                              }`}
                            >
                              <span className="block font-semibold">{facade.name}</span>
                              {params.cantileverDirection === 'custom' && !facade.isBlind ? (
                                <input
                                  aria-label={`${facade.name} çıkma derinliği (m)`}
                                  type="number"
                                  min="0"
                                  max="3"
                                  step="0.1"
                                  value={facade.cantileverDepth}
                                  onChange={(e) => {
                                    const depth = Math.min(3, Math.max(0, Number(e.target.value)));
                                    onChangeParams({
                                      facadeCantilevers: cantileverInfo.facades.map((item) =>
                                        item.index === facade.index ? depth : item.cantileverDepth
                                      ),
                                    });
                                  }}
                                  className={`mt-1 w-full min-h-9 rounded-md border px-2 py-1 font-mono tabular-nums ${inputBg} ${focusRingClass}`}
                                />
                              ) : (
                                <span className={`mt-1 block tabular-nums ${textMuted}`}>
                                  {facade.isBlind
                                    ? 'Kör / bitişik cephe'
                                    : `${facade.cantileverDepth.toLocaleString('tr-TR')} m`}
                                </span>
                              )}
                            </label>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className={`text-xs ${textMuted}`}>Üst katlarda çıkma tanımlanmadı.</p>
                    )}
                  </div>
                </div>
              </section>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              goToStage(5);
              setOpenFacadeEditorOnStage4(true);
            }}
            className={`min-h-10 inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${focusRingClass} ${
              isDark
                ? 'border-indigo-800/70 bg-slate-900 text-indigo-300 hover:bg-indigo-950/50'
                : 'border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50'
            }`}
          >
            <span>3D’de cephe ve girişi düzenle</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {/* Kat Dağılımı & Paylaşım Köprü Özeti (Tek Merkez: 4. Aşama) */}
          <section
            aria-labelledby="floor-distribution-bridge-title"
            className={`${bgCard} rounded-2xl border p-4 sm:p-5 space-y-3`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <h2 id="floor-distribution-bridge-title" className={`text-sm sm:text-base font-bold ${textTitle}`}>
                  Kat Dağılımı, Bina Şeması ve Malik Paylaşımı
                </h2>
                <p className={`text-xs tabular-nums ${textMuted}`}>
                  {distributionUnits.length} bağımsız bölüm · {contractorUnitCount} Müteahhit · {distributionUnits.length - contractorUnitCount} Malik — Kat bazlı paylaşım, bina şeması (PNG/PDF) ve malik tahsisi 4. Aşama&apos;da tek merkezden yönetilir.
                </p>
              </div>
              <button
                type="button"
                onClick={() => goToStage(4, 'stage3FlatsMatrixSection')}
                className={`min-h-10 inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white transition-colors cursor-pointer shrink-0 ${focusRingClass}`}
              >
                <span>4. Aşamada Kat Dağılımı &amp; Paylaşımı Yönet</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            {groupedFlats.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {groupedFlats.map(([floor, floorFlats]) => {
                  const floorNumber = Number(floor);
                  const floorLabel =
                    floorNumber === 0
                      ? 'Zemin Kat'
                      : floorNumber < 0
                      ? `${Math.abs(floorNumber)}. Bodrum`
                      : `${floorNumber}. Kat`;
                  const floorArea = floorFlats.reduce((sum, flat) => sum + (flat.area || 0), 0);
                  return (
                    <span
                      key={floor}
                      className={`text-xs font-semibold tabular-nums px-2.5 py-1 rounded-lg border ${
                        isDark
                          ? 'border-slate-800 bg-slate-950/60 text-slate-300'
                          : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      {floorLabel}: {floorFlats.length} bölüm · {floorArea.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} m²
                    </span>
                  );
                })}
              </div>
            )}
          </section>

          {/* Karşı Taraf Perspektifi: Planlanan Fiziksel Bina Özeti */}
          <section
            aria-labelledby="stage2-arch-recipient-preview-heading"
            className={`${bgCard} rounded-2xl p-5 sm:p-6 border space-y-4`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCheck2
                  className={`w-4 h-4 ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`}
                />
                <h3
                  id="stage2-arch-recipient-preview-heading"
                  className={`text-sm font-bold ${textTitle}`}
                >
                  Karşı Taraf Çıktı Özeti (Malik &amp; Müşteri Görünümü)
                </h3>
              </div>
              <span className={`text-xs flex items-center gap-1 ${textMuted}`}>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>Yalnızca planlanan fiziksel yapı kapsamı gösterilir</span>
              </span>
            </div>

            <dl
              className={`divide-y rounded-xl border ${innerCardBg} ${
                isDark
                  ? 'divide-slate-800'
                  : isGray
                  ? 'divide-slate-300'
                  : 'divide-slate-200/80'
              }`}
            >
              <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 text-xs">
                <dt className={`font-semibold ${textMuted}`}>Planlanan Kat Kurgusu</dt>
                <dd className={`font-semibold tabular-nums ${textTitle}`}>
                  {architecturalPreview.floorSummaryLabel} · ~{architecturalPreview.plannedTotalArea.toLocaleString('tr-TR')} m² toplam inşaat alanı
                </dd>
              </div>
              <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 text-xs">
                <dt className={`font-semibold ${textMuted}`}>Bağımsız Bölüm Öngörüsü</dt>
                <dd className={`font-medium tabular-nums ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  {architecturalPreview.totalUnits} Bağımsız Bölüm ({architecturalPreview.konutCount} Konut
                  {architecturalPreview.shopCount + architecturalPreview.basementShopCount > 0
                    ? ` + ${architecturalPreview.shopCount + architecturalPreview.basementShopCount} Ticari`
                    : ''}
                  )
                </dd>
              </div>
              <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 text-xs">
                <dt className={`font-semibold ${textMuted}`}>Tipoloji ve Fiziksel Kapsam</dt>
                <dd className={`leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  {architecturalPreview.physicalScopeText}
                </dd>
              </div>
            </dl>
          </section>

          {/* Aşama Alt Geçiş Çubuğu */}
          <div
            className={`${bgCard} rounded-2xl px-5 py-3.5 border flex flex-wrap items-center justify-between gap-3`}
          >
            <button
              type="button"
              onClick={() => goToStage(2)}
              className={`min-h-10 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer ${focusRingClass} ${
                isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : isGray
                  ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>2. Aşama: Arsa ve İmar Analizi</span>
            </button>

            <button
              type="button"
              onClick={() => goToStage(4)}
              className={`min-h-10 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer shrink-0 ${focusRingClass}`}
            >
              <span>4. Aşama: Malik Kayıt &amp; Tahsis</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        );
      })()}

      {/* 4. AŞAMA: MALİK KAYIT DEFTERİ, TAHSİS VE PAYLAŞIM */}
      {workbenchStage === 4 && (
        <div className="space-y-5 animate-fade-in">
          <Stage4LandownerRegistry
            params={params}
            onChangeParams={onChangeParams}
            totalConstructionArea={results.totalArea}
            theme={theme}
          />

          <OwnersTab
            params={params}
            results={results}
            onChangeParams={onChangeParams}
            onCalculate={onCalculate}
            onNavigateToUnits={() => goToStage(3)}
            onNavigateToCost={() => goToStage(7)}
            onNavigateToOffer={() => goToStage(8, undefined, { stage8SubView: 'offer' })}
            onNavigateToPricing={() => goToStage(7, 'stage2OfferUnitPriceInput', { stage6SubView: 'cost' })}
            onNavigateToLandowners={() => focusDomTarget('stage1LandownersSection', true)}
            theme={theme}
          />

          <div
            className={`${bgCard} rounded-2xl px-5 py-3.5 border flex flex-wrap items-center justify-between gap-3`}
          >
            <button
              type="button"
              onClick={() => goToStage(3)}
              className={`min-h-10 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer ${focusRingClass} ${
                isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : isGray
                  ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>3. Aşama: Mimari Tasarım</span>
            </button>

            <button
              type="button"
              onClick={() => goToStage(5)}
              className={`min-h-10 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer shrink-0 ${focusRingClass}`}
            >
              <span>5. Aşama: 3D Tasarım</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 5. AŞAMA: 3D TASARIM VE GÖRSELLEŞTİRME (2. ve 3. Aşamayla Tek Kaynaktan Senkronize) */}
      {workbenchStage === 5 && (
        <BuildingModelTab
          params={activeBuildingModelParams}
          openFacadeEditorOnMount={openFacadeEditorOnStage4}
          onConsumeOpenFacadeEditor={() => setOpenFacadeEditorOnStage4(false)}
          projectParams={params}
          projectName={params.projectName}
          projectAddress={params.projectAddress}
          landArea={params.landArea}
          onUpdateParams={handleUpdateBuildingModel}
          onNavigateToSetup={() => goToStage(2)}
          onNavigateToArchitecture={() => goToStage(3)}
          onNavigateToSpecification={() => goToStage(6)}
          onNavigateToOwners={() => goToStage(4)}
          onNavigateToOffer={() => goToStage(8, undefined, { stage8SubView: 'offer' })}
          theme={theme}
        />
      )}

      {/* 6. AŞAMA: TEKNİK ŞARTNAME VE METRAJ */}
      {workbenchStage === 6 && (
        <div className="space-y-4 animate-fade-in">
          <div className={`${bgCard} rounded-2xl p-2 border shadow-xs flex flex-wrap items-center justify-between gap-2`}>
            <div role="tablist" aria-label="6. Aşama alt görünümleri" className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'spec' as const, label: 'Teknik Şartname', icon: FileText },
                { id: 'takeoff' as const, label: 'Metraj ve Keşif Cetveli', icon: FileSpreadsheet },
                { id: 'comfort' as const, label: `Konfor ve İnovatif Donanımlar (${activeComfortStats.count}/10)`, icon: Sparkles },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = stage5SubView === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setStage5SubView(tab.id)}
                    className={`min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${focusRingClass} ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : isDark
                          ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                          : isGray
                            ? 'text-slate-700 hover:bg-slate-200/80 hover:text-slate-900'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => goToStage(7)}
              className={`min-h-10 text-xs font-bold px-3.5 py-2 rounded-xl border transition-colors cursor-pointer ${focusRingClass} ${
                isDark
                  ? 'bg-emerald-950/50 hover:bg-emerald-950/80 text-emerald-300 border-emerald-800'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
              }`}
            >
              Maliyet ve Fizibilite (7. Aşama) →
            </button>
          </div>

          {stage5SubView === 'spec' && (
            <SpecificationTab
              params={params}
              results={results}
              theme={theme}
            />
          )}

          {stage5SubView === 'takeoff' && (
            <CostDetailsTab
              params={params}
              results={results}
              theme={theme}
              viewMode="takeoff"
              onChangeParams={onChangeParams}
              onCalculate={onCalculate}
            />
          )}
        </div>
      )}

      {/* 6. AŞAMA (ALT SEKME): İNOVATİF VE KONFORLU SEÇENEKLER MODÜLÜ */}
      {workbenchStage === 6 && stage5SubView === 'comfort' && (
        <div className={`${bgCard} rounded-2xl p-5 sm:p-6 border shadow-xs space-y-4 animate-fade-in`}>
          <div className="space-y-4">
            <div
              className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl border ${
                isDark
                  ? 'bg-indigo-950/40 border-indigo-800/70'
                  : 'bg-gradient-to-r from-purple-50 to-indigo-50/50 border-purple-200'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-purple-600 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className={`text-sm font-bold flex flex-wrap items-center gap-2 ${isDark ? 'text-slate-100' : 'text-purple-950'}`}>
                    <span>Teklif Donanım & Konfor Paketleri</span>
                  </h3>
                  <p className={`text-xs ${isDark ? 'text-slate-300' : 'text-purple-800/80'}`}>
                    Yerden ısıtma, klima, jeneratör, akıllı kilit ve ekstra donanımları yönetin.
                  </p>
                </div>
              </div>
              <div
                className={`text-xs font-bold tabular-nums px-3 py-1.5 rounded-lg border shrink-0 ${
                  isDark
                    ? 'bg-slate-900 text-purple-200 border-purple-700/70'
                    : 'bg-white text-purple-800 border-purple-200'
                }`}
              >
                {activeComfortStats.count > 0
                  ? `${activeComfortStats.count}/10 Paket Aktif (+${Math.round(activeComfortStats.totalCost).toLocaleString('tr-TR')} ₺)`
                  : 'Opsiyonel (10 Paket)'}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 animate-fade-in">
              {/* Option 1: Yerden Isıtma */}
              <div className={`p-4 rounded-xl border transition-all duration-200 flex flex-col justify-between ${params.hasUnderfloorHeating ? (isDark ? 'border-purple-700/70 bg-purple-950/25 shadow-xs' : 'border-purple-300 bg-purple-50/20 shadow-xs') : (isDark ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700' : 'border-slate-200 bg-white hover:border-slate-300')}`}>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`p-2 rounded-lg ${params.hasUnderfloorHeating ? (isDark ? 'bg-purple-950/70 text-purple-300' : 'bg-purple-100 text-purple-700') : (isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500')}`}>
                        <Flame className="w-4 h-4" />
                      </div>
                      <span className={`text-xs font-bold ${textTitle}`}>Yerden Isıtma Sistemi (Sulu)</span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasUnderfloorHeating}
                        onChange={(e) => onChangeParams({ hasUnderfloorHeating: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>
                  
                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Petekli (radyatörlü) ısıtma yerine homojen ısı dağılımı ve <strong>%15-20 yakıt tasarrufu</strong> sağlayan, odalarda duvar payı kazandıran lüks sulu yerden ısıtma sistemidir. Toz kalkmasını önlediği için alerji dostudur.
                  </p>
                  
                  <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-slate-900 border-slate-800' : 'text-slate-500 bg-slate-100/60 border-slate-100'}`}>
                    <span className={`font-bold block ${textTitle}`}>Mevzuat & Canlı Piyasa Bilgisi:</span>
                    <ul className="list-disc pl-3.5 space-y-0.5">
                      <li>Metrekare başına malzeme ve işçilik dahil güncel maliyet: <strong>{(params.underfloorHeatingPricePerM2 ?? 750).toLocaleString('tr-TR')} TL/m²</strong>.</li>
                      <li>Hesaplanan konut alanı: <strong>{Math.max(0, Math.round((results.totalArea - (params.hasGroundFloorShop ? activeBaseArea : 0) - (params.basementPurpose === 'commercial_shop' && (params.basementCount ?? 1) > 0 ? activeBaseArea : 0)) * 100) / 100).toLocaleString('tr-TR')} m²</strong>.</li>
                    </ul>
                  </div>
                </div>

                <div className={`pt-3 mt-3 border-t flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Ekstra İmalat Bedeli</span>
                  <div className={`text-sm font-black font-mono tabular-nums ${textTitle}`}>
                    {params.hasUnderfloorHeating ? `${results.underfloorHeatingCost?.toLocaleString('tr-TR')} TL` : 'Pasif'}
                  </div>
                </div>
              </div>

              {/* Option 2: Bina Tipi Su Arıtma */}
              <div className={`p-4 rounded-xl border transition-all duration-200 flex flex-col justify-between ${params.hasWaterFiltration ? (isDark ? 'border-purple-700/70 bg-purple-950/25 shadow-xs' : 'border-purple-300 bg-purple-50/20 shadow-xs') : (isDark ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700' : 'border-slate-200 bg-white hover:border-slate-300')}`}>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`p-2 rounded-lg ${params.hasWaterFiltration ? (isDark ? 'bg-purple-950/70 text-purple-300' : 'bg-purple-100 text-purple-700') : (isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500')}`}>
                        <Droplets className="w-4 h-4" />
                      </div>
                      <span className={`text-xs font-bold ${textTitle}`}>Bina Girişi Merkezi Su Arıtma</span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasWaterFiltration}
                        onChange={(e) => onChangeParams({ hasWaterFiltration: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>
                  
                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Dairelere giren tüm suyu şebeke girişinde tortu, klor, kireç ve ağır metallerden arındıran endüstriyel çok kademeli merkezi filtrasyon sistemidir. Beyaz eşyaların ömrünü uzatır ve her musluktan içilebilir/temiz su akıtır.
                  </p>
                  
                  <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-slate-900 border-slate-800' : 'text-slate-500 bg-slate-100/60 border-slate-100'}`}>
                    <span className={`font-bold block ${textTitle}`}>Mevzuat & Canlı Piyasa Bilgisi:</span>
                    <ul className="list-disc pl-3.5 space-y-0.5">
                      <li>Merkezi aktif karbon / sediment filtrasyon sistemi: <strong>150.000 TL taban</strong> + daire başı <strong>5.000 TL</strong> kartuşlama.</li>
                      <li>Bireysel arıtıcı ve damacana bağımlılığını tamamen ortadan kaldırır.</li>
                    </ul>
                  </div>
                </div>

                <div className={`pt-3 mt-3 border-t flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Ekstra İmalat Bedeli</span>
                  <div className={`text-sm font-black font-mono tabular-nums ${textTitle}`}>
                    {params.hasWaterFiltration ? `${results.waterFiltrationCost?.toLocaleString('tr-TR')} TL` : 'Pasif'}
                  </div>
                </div>
              </div>

              {/* Option 3: İklimlendirme ve Klima Sistemleri */}
              <div className={`p-4 rounded-xl border transition-all duration-200 flex flex-col justify-between ${params.hasAcOption ? (isDark ? 'border-purple-700/70 bg-purple-950/25 shadow-xs' : 'border-purple-300 bg-purple-50/20 shadow-xs') : (isDark ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700' : 'border-slate-200 bg-white hover:border-slate-300')}`}>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`p-2 rounded-lg ${params.hasAcOption ? (isDark ? 'bg-purple-950/70 text-purple-300' : 'bg-purple-100 text-purple-700') : (isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500')}`}>
                        <Wind className="w-4 h-4" />
                      </div>
                      <div>
                        <span className={`text-xs font-bold block ${textTitle}`}>A++ Inverter Klima Paketi</span>
                        <span className={`text-[10px] font-semibold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>Salon İklimlendirme & Konfor</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasAcOption}
                        onChange={(e) => onChangeParams({ hasAcOption: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>
                  
                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Yaz ve kış 4 mevsim bağımsız iklimlendirme sağlayan, <strong>%40 enerji tasarruflu</strong> Inverter A++ split veya multi klima paketidir. Bakır borulama, drenaj hattı ve montaj işçiliği dahildir.
                  </p>
                  
                  {params.hasAcOption ? (
                    <div className="space-y-2.5 pt-1">
                      <div className="space-y-1">
                        <label className={`text-[10px] font-bold uppercase tracking-wider block ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          Salon Ölçüsü & BTU Kapasite Seçimi
                        </label>
                        <select
                          value={params.acType || '18k_btu'}
                          onChange={(e) => onChangeParams({ acType: e.target.value as any })}
                          className={`w-full text-xs font-black px-2.5 py-2 rounded-xl border focus:outline-hidden focus:ring-2 focus:ring-purple-500/20 shadow-2xs ${
                            isDark
                              ? 'border-purple-700/70 bg-slate-900 text-purple-100'
                              : 'border-purple-200 bg-white text-purple-950'
                          }`}
                        >
                          {AC_PRESET_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.shortTitle} — {opt.targetArea} ({opt.avgPricePerFlat.toLocaleString('tr-TR')} TL/Daire)
                            </option>
                          ))}
                        </select>
                      </div>

                      {(() => {
                        const currentAc = getAcOptionById(params.acType || '18k_btu');
                        return (
                          <div className={`text-[11px] p-2.5 rounded-lg border space-y-1.5 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                            <div className={`flex items-center justify-between font-bold ${isDark ? 'text-purple-200' : 'text-purple-950'}`}>
                              <span>{currentAc.btu}</span>
                              <span className={`text-[9px] px-1.5 py-0.5 rounded ${isDark ? 'bg-purple-900/70 text-purple-200' : 'bg-purple-200/80 text-purple-900'}`}>{currentAc.energyClass}</span>
                            </div>
                            <div className={`text-[10px] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                              <strong>Uygun Alan:</strong> {currentAc.targetArea} ({currentAc.recommendedRoom})
                            </div>
                            <div className={`text-[10px] border-t pt-1 ${isDark ? 'text-slate-400 border-purple-800/50' : 'text-slate-500 border-purple-100/80'}`}>
                              {currentAc.description}
                            </div>
                            <div className={`text-[10px] font-semibold pt-0.5 ${isDark ? 'text-purple-300' : 'text-purple-800'}`}>
                              Gaz / Çevre: {currentAc.refrigerant} • Montaj Payı: %{currentAc.laborShare}
                            </div>
                          </div>
                        );
                      })()}

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div className="space-y-0.5">
                          <label className={`text-[9px] font-bold uppercase block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Klima Kapsamı</label>
                          <select
                            value={params.acScope || 'all_units'}
                            onChange={(e) => onChangeParams({ acScope: e.target.value as any })}
                            className={`w-full text-[11px] font-semibold px-2 py-1.5 rounded-lg border ${inputBg}`}
                          >
                            <option value="all_units">Tüm Birimler ({results.flatCount} Adet)</option>
                            <option value="residential_only">Sadece Konutlar</option>
                          </select>
                        </div>

                        <div className="space-y-0.5">
                          <label className={`text-[9px] font-bold uppercase block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Daire Başı Fiyat (TL)</label>
                          <input
                            type="number"
                            value={params.acCustomPricePerFlat ?? ''}
                            onChange={(e) => {
                              const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                              onChangeParams({ acCustomPricePerFlat: val });
                            }}
                            placeholder={getAcOptionById(params.acType || '18k_btu').avgPricePerFlat.toString()}
                            className={`w-full min-h-9 text-xs font-mono tabular-nums font-bold px-2.5 py-1.5 rounded-lg border ${inputBg} ${focusRingClass}`}
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-slate-900 border-slate-800' : 'text-slate-500 bg-slate-100/60 border-slate-100'}`}>
                      <span className={`font-bold block ${textTitle}`}>Piyasa & Salon Standartları:</span>
                      <ul className="list-disc pl-3.5 space-y-0.5">
                        <li>Standart 25-35 m² salonlar için en yaygın: <strong>18.000 BTU/h A++ Inverter (~39.500 TL/Daire)</strong>.</li>
                        <li>12.000 BTU, 24.000 BTU veya Multi-Split seçenekleri teklife entegre edilebilir.</li>
                      </ul>
                    </div>
                  )}
                </div>

                <div className={`pt-3 mt-3 border-t flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Ekstra İmalat Bedeli</span>
                    {params.hasAcOption && (
                      <span className={`text-[9px] font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                        {results.acUnitCount || results.flatCount} Daire × {results.acCostPerFlat?.toLocaleString('tr-TR')} TL
                      </span>
                    )}
                  </div>
                  <div className={`text-sm font-black font-mono tabular-nums ${textTitle}`}>
                    {params.hasAcOption ? `${results.acCostTotal?.toLocaleString('tr-TR')} TL` : 'Pasif'}
                  </div>
                </div>
              </div>

              {/* Option 4: Banyo Duşunda Termostatik Batarya */}
              <div className={`p-4 rounded-xl border transition-all duration-200 flex flex-col justify-between ${params.hasThermostaticShowerMixer ? (isDark ? 'border-purple-700/70 bg-purple-950/25 shadow-xs' : 'border-purple-300 bg-purple-50/20 shadow-xs') : (isDark ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700' : 'border-slate-200 bg-white hover:border-slate-300')}`}>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`p-2 rounded-lg ${params.hasThermostaticShowerMixer ? (isDark ? 'bg-purple-950/70 text-purple-300' : 'bg-purple-100 text-purple-700') : (isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500')}`}>
                        <Bath className="w-4 h-4" />
                      </div>
                      <div>
                        <span className={`text-xs font-bold block ${textTitle}`}>Termostatik Duş Bataryası</span>
                        <span className={`text-[10px] font-semibold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>38°C Emniyet Kilitli & Haşlanma Korumalı</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasThermostaticShowerMixer}
                        onChange={(e) => onChangeParams({ hasThermostaticShowerMixer: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>
                  
                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${isDark ? 'bg-amber-950/40 border-amber-800/70 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <span>Yalnızca Konut Daireleri İçindir</span>
                    <span className={`font-normal ${isDark ? 'text-amber-300/90' : 'text-amber-600'}`}>(Dükkanlarda duş olmadığından hariç tutulur)</span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Banyoda su sıcaklığını milisaniyeler içinde dengeleyen, <strong>38°C çocuk/yaşlı haşlanma emniyet kilitli</strong> ve %30 su tasarruflu lüks termostatik banyo bataryası setidir (Pirinç gövde, duş başlığı seti ve montaj dahil).
                  </p>
                  
                  {params.hasThermostaticShowerMixer ? (
                    <div className="space-y-2 pt-1">
                      <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                        <div className={`flex items-center justify-between font-bold ${isDark ? 'text-purple-200' : 'text-purple-950'}`}>
                          <span>38°C SafeStop Emniyet Kilidi</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${isDark ? 'bg-purple-900/70 text-purple-200' : 'bg-purple-200 text-purple-900'}`}>%30 Su Tasarrufu</span>
                        </div>
                        <ul className={`text-[10px] space-y-0.5 list-disc pl-3.5 pt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          <li>Ani kombi/basınç dalgalanmasında sıcak su şokunu ve yanmayı sıfırlar.</li>
                          <li>İstenen sıcaklığa anında ulaşarak gereksiz su akıtma süresini önler.</li>
                          {(results.shopUnitsCount || 0) > 0 && (
                            <li className={`font-medium font-mono text-[9px] ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                              {results.shopUnitsCount} adet ticari dükkan duş donanımından muaf tutulmuştur ({results.residentialUnitsCount ?? (results.flatCount - (results.shopUnitsCount || 0))} konut daireye uygulanır).
                            </li>
                          )}
                        </ul>
                      </div>

                      <div className="space-y-0.5">
                        <label className={`text-[9px] font-bold uppercase block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Konut Başı Batarya Seti Bedeli (TL)</label>
                        <input
                          type="number"
                          value={params.thermostaticMixerPricePerFlat ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                            onChangeParams({ thermostaticMixerPricePerFlat: val });
                          }}
                          placeholder="6500"
                          className={`w-full min-h-9 text-xs font-mono tabular-nums font-bold px-2.5 py-1.5 rounded-lg border ${inputBg} ${focusRingClass}`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-slate-900 border-slate-800' : 'text-slate-500 bg-slate-100/60 border-slate-100'}`}>
                      <span className={`font-bold block ${textTitle}`}>Konfor & Güvenlik Standardı:</span>
                      <ul className="list-disc pl-3.5 space-y-0.5">
                        <li>Konut başı ortalama maliyet: <strong>6.500 TL</strong> (Malzeme + Montaj).</li>
                        <li>Özellikle çocuklu ve yaşlı aileler için kentsel dönüşümde yüksek ikna edicilik sağlar.</li>
                      </ul>
                    </div>
                  )}
                </div>

                <div className={`pt-3 mt-3 border-t flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Ekstra İmalat Bedeli</span>
                    {params.hasThermostaticShowerMixer && (
                      <span className={`text-[9px] font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                        {results.thermostaticMixerUnits ?? results.residentialUnitsCount ?? results.flatCount} Konut × {(params.thermostaticMixerPricePerFlat || 6500).toLocaleString('tr-TR')} TL
                        {(results.shopUnitsCount || 0) > 0 && <span className={`block text-[8px] font-medium ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>({results.shopUnitsCount} dükkan hariç)</span>}
                      </span>
                    )}
                  </div>
                  <div className={`text-sm font-black font-mono tabular-nums ${textTitle}`}>
                    {params.hasThermostaticShowerMixer ? `${results.thermostaticMixerCost?.toLocaleString('tr-TR')} TL` : 'Pasif'}
                  </div>
                </div>
              </div>

              {/* Option 5: Duş Kabinine Lineer Su Süzgeci (Duş Kanalı) */}
              <div className={`p-4 rounded-xl border transition-all duration-200 flex flex-col justify-between ${params.hasLinearShowerDrain ? (isDark ? 'border-purple-700/70 bg-purple-950/25 shadow-xs' : 'border-purple-300 bg-purple-50/20 shadow-xs') : (isDark ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700' : 'border-slate-200 bg-white hover:border-slate-300')}`}>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`p-2 rounded-lg ${params.hasLinearShowerDrain ? (isDark ? 'bg-purple-950/70 text-purple-300' : 'bg-purple-100 text-purple-700') : (isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500')}`}>
                        <Sliders className="w-4 h-4" />
                      </div>
                      <div>
                        <span className={`text-xs font-bold block ${textTitle}`}>Lineer Duş Süzgeci</span>
                        <span className={`text-[10px] font-semibold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>304 Paslanmaz Çelik & Koku Çekvalfli</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasLinearShowerDrain}
                        onChange={(e) => onChangeParams({ hasLinearShowerDrain: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>
                  
                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${isDark ? 'bg-amber-950/40 border-amber-800/70 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <span>Yalnızca Konut Daireleri İçindir</span>
                    <span className={`font-normal ${isDark ? 'text-amber-300/90' : 'text-amber-600'}`}>(Dükkanlarda duş olmadığından hariç tutulur)</span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Klasik noktasal süzgeç yerine duş zeminine sıfır gömülen, <strong>304 kalite paslanmaz çelik ızgaralı</strong>, çift hazneli koku önleyici çekvalfli ve su yalıtım etekli modern lineer duş kanalıdır.
                  </p>
                  
                  {params.hasLinearShowerDrain ? (
                    <div className="space-y-2 pt-1">
                      <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                        <div className={`flex items-center justify-between font-bold ${isDark ? 'text-purple-200' : 'text-purple-950'}`}>
                          <span>304 Paslanmaz Duş Kanalı</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${isDark ? 'bg-purple-900/70 text-purple-200' : 'bg-purple-200 text-purple-900'}`}>Koku & Böcek Önleyici</span>
                        </div>
                        <ul className={`text-[10px] space-y-0.5 list-disc pl-3.5 pt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          <li>Hemzemin duş zeminlerinde kesintisiz mimari akış ve hızlı tahliye.</li>
                          <li>Giderden gelen kötü kokuları ve böcekleri %100 kesen mekanik çekvalf.</li>
                          {(results.shopUnitsCount || 0) > 0 && (
                            <li className={`font-medium font-mono text-[9px] ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                              {results.shopUnitsCount} adet ticari dükkan duş donanımından muaf tutulmuştur ({results.residentialUnitsCount ?? (results.flatCount - (results.shopUnitsCount || 0))} konut daireye uygulanır).
                            </li>
                          )}
                        </ul>
                      </div>

                      <div className="space-y-0.5">
                        <label className={`text-[9px] font-bold uppercase block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Konut Başı Duş Kanalı Bedeli (TL)</label>
                        <input
                          type="number"
                          value={params.linearDrainPricePerFlat ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                            onChangeParams({ linearDrainPricePerFlat: val });
                          }}
                          placeholder="2800"
                          className={`w-full min-h-9 text-xs font-mono tabular-nums font-bold px-2.5 py-1.5 rounded-lg border ${inputBg} ${focusRingClass}`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-slate-900 border-slate-800' : 'text-slate-500 bg-slate-100/60 border-slate-100'}`}>
                      <span className={`font-bold block ${textTitle}`}>Modern Banyo Mimarisi:</span>
                      <ul className="list-disc pl-3.5 space-y-0.5">
                        <li>Konut başı ortalama maliyet: <strong>2.800 TL</strong> (304 Çelik Kanal + Etekli Yalıtım + Montaj).</li>
                        <li>Duş küveti veya yüksek basamak ihtiyacını ortadan kaldırarak engelsiz ve modern banyo sağlar.</li>
                      </ul>
                    </div>
                  )}
                </div>

                <div className={`pt-3 mt-3 border-t flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Ekstra İmalat Bedeli</span>
                    {params.hasLinearShowerDrain && (
                      <span className={`text-[9px] font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                        {results.linearDrainUnits ?? results.residentialUnitsCount ?? results.flatCount} Konut × {(params.linearDrainPricePerFlat || 2800).toLocaleString('tr-TR')} TL
                        {(results.shopUnitsCount || 0) > 0 && <span className={`block text-[8px] font-medium ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>({results.shopUnitsCount} dükkan hariç)</span>}
                      </span>
                    )}
                  </div>
                  <div className={`text-sm font-black font-mono tabular-nums ${textTitle}`}>
                    {params.hasLinearShowerDrain ? `${results.linearDrainCost?.toLocaleString('tr-TR')} TL` : 'Pasif'}
                  </div>
                </div>
              </div>

              {/* Option 6: Nem Sensörlü Sessiz Banyo Fanı */}
              <div className={`p-4 rounded-xl border transition-all duration-200 flex flex-col justify-between ${params.hasBathroomHumidityFan ? (isDark ? 'border-purple-700/70 bg-purple-950/25 shadow-xs' : 'border-purple-300 bg-purple-50/20 shadow-xs') : (isDark ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700' : 'border-slate-200 bg-white hover:border-slate-300')}`}>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`p-2 rounded-lg ${params.hasBathroomHumidityFan ? (isDark ? 'bg-purple-950/70 text-purple-300' : 'bg-purple-100 text-purple-700') : (isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500')}`}>
                        <Fan className="w-4 h-4" />
                      </div>
                      <div>
                        <span className={`text-xs font-bold block ${textTitle}`}>Nem Sensörlü Banyo Fanı</span>
                        <span className={`text-[10px] font-semibold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>Geri Tepme Klapeli & Ultra Sessiz</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasBathroomHumidityFan}
                        onChange={(e) => onChangeParams({ hasBathroomHumidityFan: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>

                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${isDark ? 'bg-amber-950/40 border-amber-800/70 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <span>Yalnızca Konut Daireleri İçindir</span>
                    <span className={`font-normal ${isDark ? 'text-amber-300/90' : 'text-amber-600'}`}>(Dükkanlarda banyo/duş olmadığından hariç tutulur)</span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Banyodaki nem ve buharı otomatik algılayarak çalışan, <strong>25 dB ultra sessiz motorlu</strong> ve şafttan koku geri dönüşünü sıfırlayan çekvalfli akıllı egzoz fanıdır. Küf, mantar ve rutubet kokusunu tamamen yok eder.
                  </p>

                  {params.hasBathroomHumidityFan ? (
                    <div className="space-y-2 pt-1">
                      <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                        <div className={`flex items-center justify-between font-bold ${isDark ? 'text-purple-200' : 'text-purple-950'}`}>
                          <span>Elektronik Nem Sensörü (Higrostat)</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${isDark ? 'bg-purple-900/70 text-purple-200' : 'bg-purple-200 text-purple-900'}`}>25 dB Sessiz</span>
                        </div>
                        <ul className={`text-[10px] space-y-0.5 list-disc pl-3.5 pt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          <li>Nem %60 eşiğini aştığında otomatik devreye girer, ortam kuruyunca kapanır.</li>
                          <li>Geri tepme klapesi şafttan diğer katların kokusunun ve haşerenin içeri sızmasını önler.</li>
                          {(results.shopUnitsCount || 0) > 0 && (
                            <li className={`font-medium font-mono text-[9px] ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                              {results.shopUnitsCount} adet dükkan muaf tutulmuştur ({results.residentialUnitsCount ?? (results.flatCount - (results.shopUnitsCount || 0))} konuta uygulanır).
                            </li>
                          )}
                        </ul>
                      </div>

                      <div className="space-y-0.5">
                        <label className={`text-[9px] font-bold uppercase block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Konut Başı Nem Sensörlü Fan Bedeli (TL)</label>
                        <input
                          type="number"
                          value={params.bathroomHumidityFanPricePerFlat ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                            onChangeParams({ bathroomHumidityFanPricePerFlat: val });
                          }}
                          placeholder="3200"
                          className={`w-full min-h-9 text-xs font-mono tabular-nums font-bold px-2.5 py-1.5 rounded-lg border ${inputBg} ${focusRingClass}`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-slate-900 border-slate-800' : 'text-slate-500 bg-slate-100/60 border-slate-100'}`}>
                      <span className={`font-bold block ${textTitle}`}>Banyo Havalandırma Konforu:</span>
                      <ul className="list-disc pl-3.5 space-y-0.5">
                        <li>Konut başı ortalama maliyet: <strong>3.200 TL</strong> (Otomatik Higrostatlı Fan + Montaj).</li>
                        <li>Ayna buğulanmasını önler, banyo dolaplarının nemden şişmesini engeller.</li>
                      </ul>
                    </div>
                  )}
                </div>

                <div className={`pt-3 mt-3 border-t flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Ekstra İmalat Bedeli</span>
                    {params.hasBathroomHumidityFan && (
                      <span className={`text-[9px] font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                        {results.bathroomHumidityFanUnits ?? results.residentialUnitsCount ?? results.flatCount} Konut × {(params.bathroomHumidityFanPricePerFlat || 3200).toLocaleString('tr-TR')} TL
                        {(results.shopUnitsCount || 0) > 0 && <span className={`block text-[8px] font-medium ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>({results.shopUnitsCount} dükkan hariç)</span>}
                      </span>
                    )}
                  </div>
                  <div className={`text-sm font-black font-mono tabular-nums ${textTitle}`}>
                    {params.hasBathroomHumidityFan ? `${results.bathroomHumidityFanCost?.toLocaleString('tr-TR')} TL` : 'Pasif'}
                  </div>
                </div>
              </div>

              {/* Option 7: Günlük Hayatı Kolaylaştıran Fotoselli Mutfak ve Banyo Bataryaları */}
              <div className={`p-4 rounded-xl border transition-all duration-200 flex flex-col justify-between ${params.hasTouchlessKitchenFaucet ? (isDark ? 'border-purple-700/70 bg-purple-950/25 shadow-xs' : 'border-purple-300 bg-purple-50/20 shadow-xs') : (isDark ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700' : 'border-slate-200 bg-white hover:border-slate-300')}`}>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`p-2 rounded-lg ${params.hasTouchlessKitchenFaucet ? (isDark ? 'bg-purple-950/70 text-purple-300' : 'bg-purple-100 text-purple-700') : (isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500')}`}>
                        <ChefHat className="w-4 h-4" />
                      </div>
                      <div>
                        <span className={`text-xs font-bold block ${textTitle}`}>Fotoselli Mutfak & Banyo Bataryaları</span>
                        <span className={`text-[10px] font-semibold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>Mutfak ve Banyo Lavabosunda Temassız Konfor</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasTouchlessKitchenFaucet}
                        onChange={(e) => onChangeParams({ hasTouchlessKitchenFaucet: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>

                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${isDark ? 'bg-amber-950/40 border-amber-800/70 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <span>Yalnızca Konut Daireleri İçindir</span>
                    <span className={`font-normal ${isDark ? 'text-amber-300/90' : 'text-amber-600'}`}>(Dükkanlarda konut tipi ıslak hacimler olmadığından hariç tutulur)</span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Mutfak eviyesi ve banyo lavabosunda, el yaklaştırıldığında dokunmadan çalışan <strong>temassız kızılötesi sensörlü</strong> akıllı batarya setidir. Üstün hijyen sağlar, sabun/su lekelerini önler ve %40 su tasarrufu sunar.
                  </p>

                  {params.hasTouchlessKitchenFaucet ? (
                    <div className="space-y-2 pt-1">
                      <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                        <div className={`flex items-center justify-between font-bold ${isDark ? 'text-purple-200' : 'text-purple-950'}`}>
                          <span>Temassız Kızılötesi Sensör Paketi (2 Adet)</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${isDark ? 'bg-purple-900/70 text-purple-200' : 'bg-purple-200 text-purple-900'}`}>%40 Su Tasarrufu</span>
                        </div>
                        <ul className={`text-[10px] space-y-0.5 list-disc pl-3.5 pt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          <li>Hem mutfak eviyesinde hem banyo lavabosunda hijyenik ve tam otomatik su kontrolü sağlar.</li>
                          <li>Islak/kirli ellerle bataryaya dokunmayı önler, kireç ve su lekesi birikimini sıfırlar.</li>
                          {(results.shopUnitsCount || 0) > 0 && (
                            <li className={`font-medium font-mono text-[9px] ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                              {results.shopUnitsCount} adet dükkan muaf tutulmuştur ({results.residentialUnitsCount ?? (results.flatCount - (results.shopUnitsCount || 0))} konuta uygulanır).
                            </li>
                          )}
                        </ul>
                      </div>

                      <div className="space-y-0.5">
                        <label className={`text-[9px] font-bold uppercase block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Konut Başı Mutfak & Banyo Batarya Seti Bedeli (TL)</label>
                        <input
                          type="number"
                          value={params.touchlessKitchenFaucetPricePerFlat ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                            onChangeParams({ touchlessKitchenFaucetPricePerFlat: val });
                          }}
                          placeholder="8500"
                          className={`w-full min-h-9 text-xs font-mono tabular-nums font-bold px-2.5 py-1.5 rounded-lg border ${inputBg} ${focusRingClass}`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-slate-900 border-slate-800' : 'text-slate-500 bg-slate-100/60 border-slate-100'}`}>
                      <span className={`font-bold block ${textTitle}`}>Mutfak & Banyo Hijyeni ve Pratiklik:</span>
                      <ul className="list-disc pl-3.5 space-y-0.5">
                        <li>Konut başı paket maliyeti (2 Adet): <strong>8.500 TL</strong> (Mutfak Eviye + Banyo Lavabo Sensörlü Bataryaları + Kurulum).</li>
                        <li>Mutfakta yemek hazırlığı, banyoda günlük temizlik süreçlerini pratikleştirerek yüksek hijyen sağlar.</li>
                      </ul>
                    </div>
                  )}
                </div>

                <div className={`pt-3 mt-3 border-t flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Ekstra İmalat Bedeli</span>
                    {params.hasTouchlessKitchenFaucet && (
                      <span className={`text-[9px] font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                        {results.touchlessKitchenFaucetUnits ?? results.residentialUnitsCount ?? results.flatCount} Konut × {(params.touchlessKitchenFaucetPricePerFlat || 8500).toLocaleString('tr-TR')} TL
                        {(results.shopUnitsCount || 0) > 0 && <span className={`block text-[8px] font-medium ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>({results.shopUnitsCount} dükkan hariç)</span>}
                      </span>
                    )}
                  </div>
                  <div className={`text-sm font-black font-mono tabular-nums ${textTitle}`}>
                    {params.hasTouchlessKitchenFaucet ? `${results.touchlessKitchenFaucetCost?.toLocaleString('tr-TR')} TL` : 'Pasif'}
                  </div>
                </div>
              </div>

              {/* Option 8: Motorlu & Biyometrik Akıllı Daire Kapısı Kilitleri (DESİ / Kale / Smart) */}
              <div className={`p-4 rounded-xl border transition-all duration-200 flex flex-col justify-between ${params.hasSmartDoorLock ? (isDark ? 'border-purple-700/70 bg-purple-950/25 shadow-xs' : 'border-purple-300 bg-purple-50/20 shadow-xs') : (isDark ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700' : 'border-slate-200 bg-white hover:border-slate-300')}`}>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`p-2 rounded-lg ${params.hasSmartDoorLock ? (isDark ? 'bg-purple-950/70 text-purple-300' : 'bg-purple-100 text-purple-700') : (isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500')}`}>
                        <Lock className="w-4 h-4" />
                      </div>
                      <div>
                        <span className={`text-xs font-bold block ${textTitle}`}>Akıllı Daire Kapısı Motorlu Kilit Sistemi</span>
                        <span className={`text-[10px] font-semibold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>Parmak İzli + Şifreli + Mobil Uygulamalı (DESİ / Kale / Smart)</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasSmartDoorLock}
                        onChange={(e) => onChangeParams({ hasSmartDoorLock: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>

                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${isDark ? 'bg-amber-950/40 border-amber-800/70 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <span>Konut Daire Giriş Kapıları İçin</span>
                    <span className={`font-normal ${isDark ? 'text-amber-300/90' : 'text-amber-600'}`}>(Dükkanlar hariç tüm konut çelik kapılarına entegre edilir)</span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Daire giriş çelik kapılarında mekanik anahtar taşıma derdini sona erdiren; <strong>parmak izi okuyucu, dokunmatik şifreli tuş takımı ve mobil uygulama (Bluetooth/Wi-Fi)</strong> erişimli orta segment motorlu akıllı kilit sistemidir (DESİ, Kale veya Smart markaları).
                  </p>

                  {params.hasSmartDoorLock ? (
                    <div className="space-y-2 pt-1">
                      <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                        <div className={`flex items-center justify-between font-bold ${isDark ? 'text-purple-200' : 'text-purple-950'}`}>
                          <span>DESİ / Kale / Smart Akıllı Motorlu Kilit Entegrasyonu</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${isDark ? 'bg-purple-900/70 text-purple-200' : 'bg-purple-200 text-purple-900'}`}>Orta Segment Konfor</span>
                        </div>
                        <ul className={`text-[10px] space-y-0.5 list-disc pl-3.5 pt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          <li><strong>3 Farklı Giriş Yöntemi:</strong> Biyometrik Parmak İzi, Şifreli Tuş Takımı ve Mobil Uygulama ile Uzaktan Açma.</li>
                          <li>Çelik kapı milini motorlu olarak otomatik kilitler ve açar, kapı açık kaldığında uyarı verir.</li>
                          {(results.shopUnitsCount || 0) > 0 && (
                            <li className={`font-medium font-mono text-[9px] ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                              {results.shopUnitsCount} adet dükkan muaf tutulmuştur ({results.residentialUnitsCount ?? (results.flatCount - (results.shopUnitsCount || 0))} konut çelik kapısına uygulanır).
                            </li>
                          )}
                        </ul>
                      </div>

                      <div className="space-y-0.5">
                        <label className={`text-[9px] font-bold uppercase block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Konut Başı Akıllı Motorlu Kilit Seti Bedeli (TL)</label>
                        <input
                          type="number"
                          value={params.smartDoorLockPricePerFlat ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                            onChangeParams({ smartDoorLockPricePerFlat: val });
                          }}
                          placeholder="8500"
                          className={`w-full min-h-9 text-xs font-mono tabular-nums font-bold px-2.5 py-1.5 rounded-lg border ${inputBg} ${focusRingClass}`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-slate-900 border-slate-800' : 'text-slate-500 bg-slate-100/60 border-slate-100'}`}>
                      <span className={`font-bold block ${textTitle}`}>Daire Kapısı Biyometrik Güvenlik Paketi:</span>
                      <ul className="list-disc pl-3.5 space-y-0.5">
                        <li>Konut başı paket maliyeti: <strong>8.500 TL</strong> (Motorlu Kilit + Parmak İzi Sensörü + Şifre Paneli + Mobil Bağlantı + Montaj).</li>
                        <li>DESİ, Kale veya Smart markalı orta segment yerli/ithal üstün güvenlikli motor kilit seti.</li>
                      </ul>
                    </div>
                  )}
                </div>

                <div className={`pt-3 mt-3 border-t flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Ekstra İmalat Bedeli</span>
                    {params.hasSmartDoorLock && (
                      <span className={`text-[9px] font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                        {results.smartDoorLockUnits ?? results.residentialUnitsCount ?? results.flatCount} Konut × {(params.smartDoorLockPricePerFlat || 8500).toLocaleString('tr-TR')} TL
                        {(results.shopUnitsCount || 0) > 0 && <span className={`block text-[8px] font-medium ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>({results.shopUnitsCount} dükkan hariç)</span>}
                      </span>
                    )}
                  </div>
                  <div className={`text-sm font-black font-mono tabular-nums ${textTitle}`}>
                    {params.hasSmartDoorLock ? `${results.smartDoorLockCost?.toLocaleString('tr-TR')} TL` : 'Pasif'}
                  </div>
                </div>
              </div>

              {/* Option 9: Otomatik Dizel Jeneratör & ATS Transfer Panosu (Aksa / Alimar / Teksan veya muadili) */}
              <div className={`p-4 rounded-xl border transition-all duration-200 flex flex-col justify-between ${params.hasGenerator ? (isDark ? 'border-purple-700/70 bg-purple-950/25 shadow-xs' : 'border-purple-300 bg-purple-50/20 shadow-xs') : (isDark ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700' : 'border-slate-200 bg-white hover:border-slate-300')}`}>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`p-2 rounded-lg ${params.hasGenerator ? (isDark ? 'bg-purple-950/70 text-purple-300' : 'bg-purple-100 text-purple-700') : (isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500')}`}>
                        <Zap className="w-4 h-4" />
                      </div>
                      <div>
                        <span className={`text-xs font-bold block ${textTitle}`}>Otomatik Dizel Jeneratör Sistemi</span>
                        <span className={`text-[10px] font-semibold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>Kabinli + Otomatik Transfer Panolu (ATS) (Aksa / Alimar / Teksan)</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasGenerator}
                        onChange={(e) => onChangeParams({ hasGenerator: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>

                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${isDark ? 'bg-amber-950/40 border-amber-800/70 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <span>Kesintisiz Enerji Güvenliği</span>
                    <span className={`font-normal ${isDark ? 'text-amber-300/90' : 'text-amber-700'}`}>(Asansör, hidrofor, yangın pompası & ortak alanlar)</span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Şebeke elektriği kesildiğinde 8 saniye içinde otomatik devreye girerek asansörde mahsur kalmayı önleyen, suyun kesilmesini engelleyen ve ortak alanları aydınlatan <strong>ses izolasyon kabinli dizel jeneratör ve ATS transfer panosu</strong> sistemidir.
                  </p>

                  {params.hasGenerator ? (
                    <div className="space-y-2 pt-1">
                      <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                        <div className={`flex items-center justify-between font-bold ${isDark ? 'text-purple-200' : 'text-purple-950'}`}>
                          <span>Jeneratör Besleme Kapsamı</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${isDark ? 'bg-purple-900/70 text-purple-200' : 'bg-purple-200 text-purple-900'}`}>Kabinli Dizel</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <label className={`flex items-center gap-1.5 p-2 rounded-lg border cursor-pointer text-[10px] ${
                            params.generatorScope !== 'full_building'
                              ? isDark
                                ? 'bg-purple-900/60 border-purple-600 font-bold text-purple-100'
                                : 'bg-purple-100 border-purple-300 font-bold text-purple-900'
                              : isDark
                              ? 'bg-slate-900 border-slate-700 text-slate-300'
                              : 'bg-white border-slate-200 text-slate-600'
                          }`}>
                            <input
                              type="radio"
                              name="generatorScope"
                              checked={params.generatorScope !== 'full_building'}
                              onChange={() => onChangeParams({ generatorScope: 'common_areas' })}
                              className="sr-only"
                            />
                            <span>Ortak Alan & Asansör + Hidrofor</span>
                          </label>
                          <label className={`flex items-center gap-1.5 p-2 rounded-lg border cursor-pointer text-[10px] ${
                            params.generatorScope === 'full_building'
                              ? isDark
                                ? 'bg-purple-900/60 border-purple-600 font-bold text-purple-100'
                                : 'bg-purple-100 border-purple-300 font-bold text-purple-900'
                              : isDark
                              ? 'bg-slate-900 border-slate-700 text-slate-300'
                              : 'bg-white border-slate-200 text-slate-600'
                          }`}>
                            <input
                              type="radio"
                              name="generatorScope"
                              checked={params.generatorScope === 'full_building'}
                              onChange={() => onChangeParams({ generatorScope: 'full_building' })}
                              className="sr-only"
                            />
                            <span>Tam Bina & Tüm Daireler</span>
                          </label>
                        </div>
                      </div>

                      <div className="space-y-0.5">
                        <label className={`text-[9px] font-bold uppercase block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Özel Jeneratör Toplam Bütçesi (İsteğe Bağlı TL - Boş bırakılırsa otomatik hesaplanır)</label>
                        <input
                          type="number"
                          value={params.generatorPrice ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                            onChangeParams({ generatorPrice: val });
                          }}
                          placeholder={params.generatorScope === 'full_building' ? String(Math.round(250000 + (results.flatCount || 10) * 22000)) : String(Math.round(180000 + (results.flatCount || 10) * 6000))}
                          className={`w-full min-h-9 text-xs font-mono tabular-nums font-bold px-2.5 py-1.5 rounded-lg border ${inputBg} ${focusRingClass}`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-slate-900 border-slate-800' : 'text-slate-500 bg-slate-100/60 border-slate-100'}`}>
                      <span className={`font-bold block ${textTitle}`}>Jeneratör Güvencesi:</span>
                      <ul className="list-disc pl-3.5 space-y-0.5">
                        <li>Aksa / Alimar / Teksan veya muadili kabinli dizel jeneratör & transfer panosu.</li>
                        <li>Elektrik kesintisinde dairelerde suyun akmaya devam etmesi ve asansör güvenliği sağlanır.</li>
                      </ul>
                    </div>
                  )}
                </div>

                <div className={`pt-3 mt-3 border-t flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Ekstra İmalat Bedeli</span>
                    {params.hasGenerator && (
                      <span className={`text-[9px] font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                        {params.generatorScope === 'full_building' ? 'Tam Bina Besleme' : 'Ortak Alanlar & Asansör'}
                      </span>
                    )}
                  </div>
                  <div className={`text-sm font-black font-mono tabular-nums ${textTitle}`}>
                    {params.hasGenerator ? `${results.generatorCost?.toLocaleString('tr-TR')} TL` : 'Pasif'}
                  </div>
                </div>
              </div>

              {/* Option 10: 12-15mm Lüks Porselen Mutfak Tezgahı & Alınlık (Lamar / Neolith / Belenco veya muadili) */}
              <div className={`p-4 rounded-xl border transition-all duration-200 flex flex-col justify-between ${params.hasPorcelainCountertop ? (isDark ? 'border-purple-700/70 bg-purple-950/25 shadow-xs' : 'border-purple-300 bg-purple-50/20 shadow-xs') : (isDark ? 'border-slate-800 bg-slate-950/60 hover:border-slate-700' : 'border-slate-200 bg-white hover:border-slate-300')}`}>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`p-2 rounded-lg ${params.hasPorcelainCountertop ? (isDark ? 'bg-purple-950/70 text-purple-300' : 'bg-purple-100 text-purple-700') : (isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500')}`}>
                        <ChefHat className="w-4 h-4" />
                      </div>
                      <div>
                        <span className={`text-xs font-bold block ${textTitle}`}>Lüks Porselen Mutfak Tezgahı</span>
                        <span className={`text-[10px] font-semibold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>12-15mm Çizilmez & Yanmaz Plaka (Lamar / Neolith / Belenco)</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasPorcelainCountertop}
                        onChange={(e) => onChangeParams({ hasPorcelainCountertop: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>

                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${isDark ? 'bg-amber-950/40 border-amber-800/70 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <span>Konut Mutfakları İçin</span>
                    <span className={`font-normal ${isDark ? 'text-amber-300/90' : 'text-amber-600'}`}>(Sıcak tencere yanığına ve çizilmeye %100 dayanıklı)</span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Standart granit ve akrilik tezgahlara kıyasla gözeneksiz yapısıyla limon, sirke ve yağ lekesi tutmayan; sıcak tencere ve tavayı doğrudan üzerine koyabileceğiniz <strong>12-15 mm kalınlığında 1. sınıf lüks porselen mutfak tezgahı ve süpürgelik/alınlık kaplamasıdır</strong> (Lamar, Neolith veya Belenco muadilleri).
                  </p>

                  {params.hasPorcelainCountertop ? (
                    <div className="space-y-2 pt-1">
                      <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                        <div className={`flex items-center justify-between font-bold ${isDark ? 'text-purple-200' : 'text-purple-950'}`}>
                          <span>Lamar / Neolith / Belenco veya muadili Porselen Plaka</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${isDark ? 'bg-purple-900/70 text-purple-200' : 'bg-purple-200 text-purple-900'}`}>Ultra Dayanıklı</span>
                        </div>
                        <ul className={`text-[10px] space-y-0.5 list-disc pl-3.5 pt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          <li><strong>Yanmaz & Çizilmez:</strong> Bıçakla doğrudan üzerinde kesim yapılabilir, sıcaktan sararmaz ve yanmaz.</li>
                          <li>Bakteri barındırmaz, gıda temasına %100 uygundur ve leke tutmaz.</li>
                          {(results.shopUnitsCount || 0) > 0 && (
                            <li className={`font-medium font-mono text-[9px] ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                              {results.shopUnitsCount} adet dükkan muaf tutulmuştur ({results.residentialUnitsCount ?? (results.flatCount - (results.shopUnitsCount || 0))} konut mutfağına uygulanır).
                            </li>
                          )}
                        </ul>
                      </div>

                      <div className="space-y-0.5">
                        <label className={`text-[9px] font-bold uppercase block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Konut Başı Porselen Mutfak Tezgahı Bedeli (TL)</label>
                        <input
                          type="number"
                          value={params.porcelainCountertopPricePerFlat ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                            onChangeParams({ porcelainCountertopPricePerFlat: val });
                          }}
                          placeholder="25000"
                          className={`w-full min-h-9 text-xs font-mono tabular-nums font-bold px-2.5 py-1.5 rounded-lg border ${inputBg} ${focusRingClass}`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-slate-900 border-slate-800' : 'text-slate-500 bg-slate-100/60 border-slate-100'}`}>
                      <span className={`font-bold block ${textTitle}`}>Porselen Mutfak Tezgahı Standartları:</span>
                      <ul className="list-disc pl-3.5 space-y-0.5">
                        <li>Konut başı paket maliyeti: <strong>25.000 TL</strong> (12-15mm Porselen Plaka + Alınlık + Eviye Altı İmalat + Montaj).</li>
                        <li>Lamar, Neolith veya Belenco gibi A-kalite üretici garantili ürünler.</li>
                      </ul>
                    </div>
                  )}
                </div>

                <div className={`pt-3 mt-3 border-t flex items-center justify-between ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Ekstra İmalat Bedeli</span>
                    {params.hasPorcelainCountertop && (
                      <span className={`text-[9px] font-bold ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                        {results.porcelainCountertopUnits ?? results.residentialUnitsCount ?? results.flatCount} Konut × {(params.porcelainCountertopPricePerFlat || 25000).toLocaleString('tr-TR')} TL
                        {(results.shopUnitsCount || 0) > 0 && <span className={`block text-[8px] font-medium ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>({results.shopUnitsCount} dükkan hariç)</span>}
                      </span>
                    )}
                  </div>
                  <div className={`text-sm font-black font-mono tabular-nums ${textTitle}`}>
                    {params.hasPorcelainCountertop ? `${results.porcelainCountertopCost?.toLocaleString('tr-TR')} TL` : 'Pasif'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {workbenchStage === 6 && (
        <div
          className={`${bgCard} rounded-2xl px-5 py-3.5 border flex flex-wrap items-center justify-between gap-3`}
        >
          <button
            type="button"
            onClick={() => goToStage(5)}
            className={`min-h-10 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer ${focusRingClass} ${
              isDark
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : isGray
                ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>5. Aşama: 3D Tasarım</span>
          </button>

          <button
            type="button"
            onClick={() => goToStage(7)}
            className={`min-h-10 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer shrink-0 ${focusRingClass}`}
          >
            <span>7. Aşama: Maliyet ve Fizibilite</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

          {/* 7. AŞAMA: MALİYET VE FİZİBİLİTE */}
          {workbenchStage === 7 && (
            <div className="space-y-4 animate-fade-in">
              <div className={`${bgCard} rounded-2xl p-2 border shadow-xs flex flex-wrap items-center justify-between gap-2`}>
                <div role="tablist" aria-label="7. Aşama alt görünümleri" className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'cost' as const, label: 'Maliyet ve Rayiç Analizi', icon: DollarSign },
                    { id: 'admin_report' as const, label: 'Yönetici Raporu ve CFO Fizibilite (Firma İçi)', icon: BarChart3 },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const isActive = stage6SubView === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setStage6SubView(tab.id)}
                        className={`min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${focusRingClass} ${
                          isActive
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : isDark
                              ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                              : isGray
                                ? 'text-slate-700 hover:bg-slate-200/80 hover:text-slate-900'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStage5SubView('takeoff');
                      goToStage(6);
                    }}
                    className={`min-h-10 text-xs font-bold px-3.5 py-2 rounded-xl border whitespace-nowrap transition-colors cursor-pointer ${focusRingClass} ${
                      isDark
                        ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                    }`}
                  >
                    ← Metraj Cetveli (6. Aşama)
                  </button>
                  <button
                    type="button"
                    onClick={() => goToStage(8)}
                    className={`min-h-10 text-xs font-bold px-3.5 py-2 rounded-xl border whitespace-nowrap transition-colors cursor-pointer ${focusRingClass} ${
                      isDark
                        ? 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-500'
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-600'
                    }`}
                  >
                    Teklif ve Sözleşme (8. Aşama) →
                  </button>
                </div>
              </div>

              {stage6SubView === 'cost' && (
                <>
                  {/* Teslim Süresi ve Birim m² Maliyet Parametre Şeridi */}
                  <div id="stage6CostParamsCard" className={`${bgCard} rounded-2xl p-4 border shadow-xs`}>
                    <div className={`flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                      <div className="flex items-center gap-2">
                        <Sliders className={`w-4 h-4 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                        <span className={`text-xs font-black uppercase tracking-wider ${textTitle}`}>
                          Maliyet Temel Parametreleri
                        </span>
                      </div>
                      <span className={`text-[11px] font-medium ${textMuted}`}>
                        Teslim süresi ve teklif birim m² fiyatı doğrudan maliyet ve takvim hesabını günceller
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {/* Teslim Süresi */}
                      <div>
                        <label htmlFor="stage6DurationSelect" className={`block text-[11px] font-bold uppercase mb-1 ${textMuted}`}>
                          Teslim Süresi
                        </label>
                        <div className="flex items-center gap-1.5">
                          <select
                            id="stage6DurationSelect"
                            value={params.durationOption || 'auto'}
                            onChange={(e) => onChangeParams({ durationOption: e.target.value as any })}
                            className={`flex-1 min-h-10 text-xs font-bold px-2.5 py-2 rounded-lg border ${inputBg} ${focusRingClass}`}
                          >
                            <option value="auto">Otomatik ({results.finalMonths} Ay)</option>
                            <option value="manual">Manuel</option>
                          </select>
                          {params.durationOption === 'manual' && (
                            <>
                              <input
                                type="number"
                                aria-label="Manuel teslim süresi (ay)"
                                min="1"
                                max="60"
                                value={params.manualMonths || 18}
                                onChange={(e) => onChangeParams({ manualMonths: Math.max(1, parseFloat(e.target.value) || 1) })}
                                className={`w-16 min-h-10 text-xs font-mono tabular-nums font-bold px-2 py-2 rounded-lg border ${inputBg} ${focusRingClass}`}
                              />
                              <span className={`text-xs font-semibold ${textMuted}`}>Ay</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Müteahhit Kâr / Hizmet Payı (%) */}
                      <div>
                        <label htmlFor="stage6ProfitRateInput" className={`block text-[11px] font-bold uppercase mb-1 ${textMuted}`}>
                          Müteahhit Kâr / Hizmet Payı (%)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            id="stage6ProfitRateInput"
                            type="number"
                            min="0"
                            max="100"
                            step="0.5"
                            value={params.profitRate ?? 0}
                            onChange={(e) => {
                              const nextProfit = Math.max(0, Math.min(100, parseFloat(e.target.value) || 0));
                              onChangeParams({ profitRate: nextProfit });
                            }}
                            className={`w-full min-h-10 text-xs font-mono tabular-nums font-bold px-2.5 py-2 rounded-lg border ${inputBg} ${focusRingClass}`}
                          />
                          <span className={`text-xs font-bold shrink-0 ${textMuted}`}>%</span>
                        </div>
                      </div>

                      {/* Konut Teklif Birim m² Fiyatı */}
                      <div>
                        <label htmlFor="stage2OfferUnitPriceInput" className={`block text-[11px] font-bold uppercase mb-1 ${textMuted}`}>
                          Konut Teklif m² Fiyatı
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            id="stage2OfferUnitPriceInput"
                            type="number"
                            min="0"
                            step="500"
                            value={params.manualFlatUnitPrice ?? ''}
                            onChange={(e) =>
                              onChangeParams({
                                manualFlatUnitPrice: parseOptionalPositiveNumber(e.target.value),
                              })
                            }
                            placeholder={`Oto (${Math.round(results.grossCostPerSqM || 0).toLocaleString('tr-TR')})`}
                            className={`w-full min-h-10 text-xs font-mono tabular-nums font-bold px-2.5 py-2 rounded-lg border ${inputBg} ${focusRingClass}`}
                          />
                          <span className={`text-xs font-bold shrink-0 ${textMuted}`}>₺/m²</span>
                        </div>
                      </div>

                      {/* Dükkân Teklif Birim m² Fiyatı */}
                      <div>
                        <label htmlFor="stage2ShopOfferUnitPriceInput" className={`block text-[11px] font-bold uppercase mb-1 ${textMuted}`}>
                          Dükkân Teklif m² Fiyatı
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            id="stage2ShopOfferUnitPriceInput"
                            type="number"
                            min="0"
                            step="500"
                            value={params.manualShopUnitPrice ?? ''}
                            onChange={(e) =>
                              onChangeParams({
                                manualShopUnitPrice: parseOptionalPositiveNumber(e.target.value),
                              })
                            }
                            placeholder={`Oto (${Math.round(results.grossCostPerSqM || 0).toLocaleString('tr-TR')})`}
                            className={`w-full min-h-10 text-xs font-mono tabular-nums font-bold px-2.5 py-2 rounded-lg border ${inputBg} ${focusRingClass}`}
                          />
                          <span className={`text-xs font-bold shrink-0 ${textMuted}`}>₺/m²</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Maliyet Analizi Panosu doğrudan görünür (gizli details kaldırıldı) */}
                  <CostDetailsTab
                    params={params}
                    results={results}
                    theme={theme}
                    viewMode="cost"
                    onChangeParams={onChangeParams}
                    onCalculate={onCalculate}
                  />
                </>
              )}

              {stage6SubView === 'admin_report' && (
                <div className="space-y-3">
                  <div
                    className={`p-3 rounded-xl border flex items-center gap-2.5 text-xs font-semibold ${
                      isDark
                        ? 'bg-amber-950/40 border-amber-800/70 text-amber-200'
                        : 'bg-amber-50 border-amber-200 text-amber-950'
                    }`}
                  >
                    <Lock className={`w-4 h-4 shrink-0 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
                    <span>
                      Bu bölüm yalnızca firma içi finansal fizibilite ve CFO nakit akışı analizi içindir; müşteri teklif belgelerine ve PDF/yazdırma çıktılarına dahil edilmez.
                    </span>
                  </div>
                  <AdminReportTab
                    params={params}
                    results={results}
                    theme={theme}
                  />
                </div>
              )}
            </div>
          )}

          {/* 8. AŞAMA: BİRLEŞİK TEKLİF VE SÖZLEŞME MERKEZİ */}
          {workbenchStage === 8 && (
            <div className="animate-fade-in">
              <Stage8OfferContractWorkspace
                params={params}
                results={results}
                onUpdateParam={(k, v) => onChangeParams({ [k]: v })}
                onUpdateAllParams={(partial) => onChangeParams(partial)}
                onNavigateToSurec={() => goToStage(9)}
                onSaveOffer={onSaveOffer}
                onSelectWorkbenchStage={goToStage}
                evaluation={workbenchEvaluation}
                theme={theme}
                activeSection={stage8SubView}
                sectionRequestTick={stage8NavTick}
                onChangeActiveSection={(tab) => {
                  if (tab === 'offer' || tab === 'contract') {
                    setStage8SubView(tab);
                  }
                }}
              />
            </div>
          )}

          {/* 9. AŞAMA: PROJE VE ŞANTİYE YÖNETİMİ */}
          {workbenchStage === 9 && (isArchiveAddressConflict ? (
            <p role="alert" className="rounded-xl bg-amber-50 p-4 text-amber-900">Bu adresle kayıtlı projeyi şantiye takibi için Proje Arşivi’nden açın.</p>
          ) : (
            <ConstructionProgressTab
              params={params}
              results={results}
              theme={theme}
              savedProjects={savedProjects}
              onSelectProject={onSelectProjectForProgress}
              onAddNewProject={onAddNewConstructionProject}
              onDeleteProject={onDeleteHistoryProject}
              onSaveCurrentProject={onCalculate || onQuickSave}
              onUpdateParam={(k, v) => onChangeParams({ [k]: v })}
              onUpdateAllParams={(partial) => onChangeParams(partial)}
              onNavigateToOffer={() =>
                goToStage(8, undefined, { stage8SubView: 'offer' })
              }
              onNavigateToContract={() =>
                goToStage(8, undefined, { stage8SubView: 'contract' })
              }
            />
          ))}
        </div>

        {/* Sağ Bölüm: Canlı Karar Özeti ve Tıklanabilir Kontroller */}
        <div className="2xl:sticky 2xl:top-24">
          <WorkbenchLiveSummary
            params={params}
            results={results}
            theme={theme}
            activeStage={workbenchStage}
            isProjectSaved={isProjectSaved}
            evaluation={workbenchEvaluation}
            onSelectStage={goToStage}
          />
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingDeleteBuilding)}
        title="Mevcut Yapıyı Sil"
        message={`"${pendingDeleteBuilding?.name || ''}" kaydını mevcut bina envanterinden silmek istediğinize emin misiniz?`}
        confirmLabel="Evet, Sil"
        cancelLabel="Vazgeç"
        isDestructive={true}
        theme={theme}
        onConfirm={handleConfirmDeleteBuilding}
        onCancel={() => setPendingDeleteBuilding(null)}
      />
    </div>
  );
};
