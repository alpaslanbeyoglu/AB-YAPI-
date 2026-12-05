import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  FlatItem,
  ProjectParams,
  ExistingBuilding,
  ShopLocation,
  AppTheme,
  PolygonPoint,
  FacadeDetailConfig,
  RoadConfig,
  FootprintInputMode,
  CustomFacadeSide,
  RoomType,
} from '../types';
import {
  FileUp,
  FileDown,
  Building2,
  Building,
  Home,
  Store,
  Compass,
  ShieldAlert,
  Car,
  Box,
  Ruler,
  Plus,
  Trash2,
  Edit2,
  Check,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Layers,
  Layout,
  DollarSign,
  Users,
  Percent,
  Scale,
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
  FileText,
  FileSpreadsheet,
  ScrollText
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { renderElementToCanvas } from '../utils/pdfExport';
import { AC_PRESET_OPTIONS, getAcOptionById } from '../utils/acOptions';
import { ZoningAuditPanel } from './ZoningAuditPanel';
import { calculateCantileverDetails, calculateFlatCount, calculateProject, synchronizeFlats } from '../utils/calculatorEngine';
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
import {
  WorkbenchLiveSummary,
  evaluateWorkbenchProject,
  WorkbenchNavigationRequest,
  WorkbenchStageNavigationOptions,
  resolveStage6SubViewForNavigation,
  resolveStage8SubViewForNavigation,
} from './ProjectWorkbench/WorkbenchLiveSummary';
import { CostDetailsTab } from './CostDetailsTab';
import { BuildingModelTab } from './BuildingModelTab';
import { OwnersTab } from './OwnersTab';
import { OfferTab } from './OfferTab';
import { ConstructionProgressTab } from './ConstructionProgressTab';
import { SpecificationTab } from './SpecificationTab';
import { AdminReportTab } from './AdminReportTab';
import { ContractTab } from './ContractTab';
import { InteractiveFootprintCanvas } from './InteractiveFootprintCanvas';
import { getInitialBuildingModelParams } from '../utils/buildingModelUtils';
import { BuildingModelParams, SavedProjectData } from '../types';
import {
  calculateProjectZoningRatios,
  equalizeFloorAreasPreservingManualValues,
} from '../utils/workflowConsistencyUtils';
import {
  isProjectAddressSaved,
  parseClampedInteger,
  parseOptionalPositiveNumber,
  resolveSelectedProjectType,
  sanitizeContractorIdsAgainstFlats,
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

  const inputClassEmerald = `w-full min-h-10 text-xs font-bold font-mono tabular-nums px-3.5 py-2.5 rounded-xl border transition-colors focus:outline-hidden focus:ring-2 ${
    isDark
      ? 'border-emerald-700/70 bg-slate-950 text-emerald-200 placeholder:text-slate-500 focus:border-emerald-400 focus:ring-emerald-500/20'
      : 'border-emerald-300 bg-white text-emerald-950 placeholder:text-slate-400 focus:border-emerald-500 focus:ring-emerald-500/20'
  }`;

  const inputClassIndigo = `w-full min-h-10 text-xs font-bold font-mono tabular-nums px-3.5 py-2.5 rounded-xl border transition-colors focus:outline-hidden focus:ring-2 ${
    isDark
      ? 'border-indigo-700/70 bg-slate-950 text-indigo-200 placeholder:text-slate-500 focus:border-indigo-400 focus:ring-indigo-500/20'
      : 'border-indigo-300 bg-white text-indigo-950 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-indigo-500/20'
  }`;

  const addressInputRef = useRef<HTMLInputElement>(null);

  // State for new existing building creation (string numeric inputs allow clean clearing & editing)
  const [editingBuildingId, setEditingBuildingId] = useState<string | null>(null);
  const [bldgName, setBldgName] = useState<string>('A Blok (Eski Yapı)');
  const [bldgFloorsStr, setBldgFloorsStr] = useState<string>('4');
  const [bldgFlatsStr, setBldgFlatsStr] = useState<string>('8');
  const [bldgAvgFlatAreaStr, setBldgAvgFlatAreaStr] = useState<string>('85');
  const [bldgHasShop, setBldgHasShop] = useState<boolean>(false);
  const [bldgShopCountStr, setBldgShopCountStr] = useState<string>('1');
  const [bldgShopLocation, setBldgShopLocation] = useState<ShopLocation>('ground');
  const [bldgAvgShopAreaStr, setBldgAvgShopAreaStr] = useState<string>('60');
  const [bldgBaseAreaStr, setBldgBaseAreaStr] = useState<string>('140');
  const [bldgLandShareNumStr, setBldgLandShareNumStr] = useState<string>('50');
  const [bldgLandShareDenomStr, setBldgLandShareDenomStr] = useState<string>('100');
  const [bldgNote, setBldgNote] = useState<string>('');
  const [bldgFormError, setBldgFormError] = useState<string | null>(null);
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

  const [viewMode, setViewMode] = useState<'grid' | 'drawing'>('grid');
  const [selectedDistributionFloor, setSelectedDistributionFloor] = useState('all');
  const [floorOperation, setFloorOperation] = useState<{
    action: 'equalize' | 'auto' | 'owners';
    project: ProjectParams;
  } | null>(null);
  const pendingFloorAction = floorOperation?.project === params ? floorOperation.action : null;
  const [schematicDetailMode, setSchematicDetailMode] = useState<'financial' | 'architectural'>('architectural');
  const schematicRef = useRef<HTMLDivElement>(null);

  const exportSchematic = async (format: 'png' | 'pdf') => {
    if (!schematicRef.current) return;

    try {
      const canvas = await renderElementToCanvas(schematicRef.current, {
        scale: 2,
        backgroundColor: '#f8fafc', // slate-50
        useCORS: true,
        logging: false,
        windowWidth: schematicRef.current.scrollWidth,
        windowHeight: schematicRef.current.scrollHeight
      });

      const imgData = canvas.toDataURL('image/png');
      
      if (format === 'png') {
        const link = document.createElement('a');
        link.download = `bina-sematik-cizimi-${params.projectName || 'proje'}.png`;
        link.href = imgData;
        link.click();
      } else {
        const pdf = new jsPDF({
          orientation: canvas.width > canvas.height ? 'l' : 'p',
          unit: 'px',
          format: [canvas.width, canvas.height]
        });
        pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
        pdf.save(`bina-sematik-cizimi-${params.projectName || 'proje'}.pdf`);
      }
    } catch (error) {
      console.error('Export error:', error);
    }
  };


  // Group flats by floor for visual consistency and layout logic
  // KURAL: Ortak alanlar (sığınak, otopark, depo) hesaplamalara tam dahil edilir, ancak kat planı şemalarında bağımsız daire kutusu olarak gösterilmez.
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

  const distributionFloor = groupedFlats.some(([floor]) => floor === selectedDistributionFloor)
    ? selectedDistributionFloor
    : 'all';
  const visibleDistributionFloors = distributionFloor === 'all'
    ? groupedFlats
    : groupedFlats.filter(([floor]) => floor === distributionFloor);

  const distributionUnits = groupedFlats.flatMap(([, flats]) => flats);
  const contractorIds = new Set([
    ...(params.contractorFlatIds || []),
    ...params.flats.filter(flat => flat.isContractorShare).map(flat => flat.id),
  ]);
  const contractorUnitCount = distributionUnits.filter(flat => contractorIds.has(flat.id)).length;
  const setDistributionShares = (ids: Set<number>) => {
    onChangeParams({
      contractorFlatIds: Array.from(ids),
      flats: params.flats.map(flat => ({ ...flat, isContractorShare: ids.has(flat.id) })),
    });
  };
  const setDistributionPrice = (id: number, field: 'salePrice' | 'manualUnitPrice', rawValue: string) => {
    const amount = Number(rawValue);
    if (!Number.isFinite(amount) || amount < 0) return;
    onChangeParams({
      flats: params.flats.map(flat => flat.id === id ? {
        ...flat,
        [field]: rawValue === '' || (field === 'manualUnitPrice' && amount === 0) ? undefined : amount,
      } : flat),
    });
  };

  const setActiveStep = (step: number) => {
    if (onStepChange) onStepChange(step);
  };

  const [showExistingForm, setShowExistingForm] = useState<boolean>(false);
  const [stage5SubView, setStage5SubView] = useState<'spec' | 'takeoff' | 'comfort'>('spec');
  const [stage6SubView, setStage6SubView] = useState<'cost' | 'admin_report'>('cost');
  const [stage8SubView, setStage8SubView] = useState<'offer' | 'contract'>('offer');
  const [equalizeSuccessToast, setEqualizeSuccessToast] = useState<string | null>(null);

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
      setWorkbenchStage(requestedStep);
    }
  }, [requestedStep]);

  useEffect(() => {
    if (!navigationRequest) return;
    const normalized = Math.min(9, Math.max(1, navigationRequest.step));
    setWorkbenchStage(normalized);

    if (normalized === 6) {
      setStage6SubView((prev) =>
        resolveStage6SubViewForNavigation(prev, {
          focusFieldId: navigationRequest.focusFieldId,
          explicitSubView: navigationRequest.stage6SubView,
        })
      );
    } else if (normalized === 8) {
      setStage8SubView((prev) =>
        resolveStage8SubViewForNavigation(prev, navigationRequest.stage8SubView)
      );
    }

    focusDomTarget(navigationRequest.focusFieldId, true);
    onConsumeNavigationRequest?.(navigationRequest.nonce);
  }, [navigationRequest, onConsumeNavigationRequest]);

  const goToStage = (
    stage: number,
    focusFieldId?: string,
    options?: WorkbenchStageNavigationOptions
  ) => {
    const normalized = Math.min(9, Math.max(1, stage));
    setWorkbenchStage(normalized);
    setActiveStep(normalized);
    setOpenFacadeEditorOnStage4(false);

    if (normalized === 6) {
      setStage6SubView((prev) =>
        resolveStage6SubViewForNavigation(prev, {
          focusFieldId,
          explicitSubView: options?.stage6SubView,
        })
      );
    } else if (normalized === 8) {
      setStage8SubView((prev) =>
        resolveStage8SubViewForNavigation(prev, options?.stage8SubView)
      );
    }

    focusDomTarget(focusFieldId, false);
  };

  const workbenchEvaluation = useMemo(
    () => evaluateWorkbenchProject(params, results, isProjectSaved),
    [params, results, isProjectSaved]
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

  const handleEqualizeFloorAreas = () => {
    const footprintResult = calculateFootprint(params.footprintInputMode, params);
    const baseArea = params.baseBuildArea || footprintResult.area;
    const cantileverInfo = calculateCantileverDetails(params, baseArea, footprintResult);
    const upperFloorArea = cantileverInfo.upperFloorArea;
    const flatsPerFloor = Math.max(1, params.flatsPerFloor || 2);
    const totalFlats = calculateFlatCount(params);
    const upperFlatAvg = parseFloat((upperFloorArea / flatsPerFloor).toFixed(2));

    const updatedFlats = equalizeFloorAreasPreservingManualValues(params, {
      preserveManualAreas: false,
      preserveManualLandShares: true,
    });

    const sanitizedContractorIds = sanitizeContractorIdsAgainstFlats(
      params.contractorFlatIds,
      updatedFlats
    );

    onChangeParams({
      baseBuildArea: baseArea,
      flatCount: totalFlats,
      flats: updatedFlats,
      contractorFlatIds: sanitizedContractorIds,
    });

    setEqualizeSuccessToast(`Tüm kat alanları (${upperFlatAvg} m²/daire) ve ${totalFlats} bağımsız bölümün kat dağılımı (manuel arsa payları korunarak) dengelendi.`);
    setTimeout(() => setEqualizeSuccessToast(null), 4000);
  };

  // Y-5: Bağımsız bölüm sayısı değiştiğinde mevcut dairelerin manuel alan ve arsa payı değerlerini ezmeden senkronize et
  const expectedFlatCount = useMemo(() => calculateFlatCount(params), [params]);
  useEffect(() => {
    if (params.flats && params.flats.length !== expectedFlatCount && expectedFlatCount > 0) {
      onChangeParams({ flatCount: expectedFlatCount });
    }
  }, [expectedFlatCount, params.flats?.length]);

  // Default existing buildings from params
  const existingBuildings: ExistingBuilding[] = useMemo(() => {
    return params.existingBuildings || [];
  }, [params.existingBuildings]);

  // Totals for existing buildings
  const totalExistingFlats = useMemo(
    () => existingBuildings.reduce((sum, b) => sum + (b.flatCount || 0), 0),
    [existingBuildings]
  );
  const totalExistingShops = useMemo(
    () => existingBuildings.reduce((sum, b) => sum + (b.hasShop ? b.shopCount || 0 : 0), 0),
    [existingBuildings]
  );
  const totalExistingUnits = totalExistingFlats + totalExistingShops;
  const totalExistingConstructionArea = useMemo(
    () =>
      existingBuildings.reduce(
        (sum, b) =>
          sum +
          (b.totalExistingArea ||
            (b.baseArea || 120) * (b.floorCount || 4) +
              (b.hasShop && b.shopLocation === 'both' ? (b.shopCount || 1) * (b.avgShopArea || 60) : 0)),
        0
      ),
    [existingBuildings]
  );

  // Reuse single central calculation result (no duplicate calculateProject call)
  const newFloorCount = params.floorCount || 5;
  const newFlatsPerFloor = params.flatsPerFloor || 2;
  const newHasShop = !!params.hasGroundFloorShop;
  const newShopCount = params.shopCount || (newHasShop ? 1 : 0);
  const newShopLocation = params.shopLocation || 'ground';
  const shopRequiresBasement = !!params.hasGroundFloorShop && newShopLocation !== 'ground';
  const resFloors = newHasShop ? Math.max(0, newFloorCount - 1) : newFloorCount;
  const newTotalUnits = results.flatCount;

  const plannedKonutCount = useMemo(() => {
    return (params.flats || []).filter(
      (f) => f.flatType === 'standard' || f.flatType === 'mansard' || f.flatType === 'duplex' || f.flatType === 'basement_flat'
    ).length;
  }, [params.flats]);

  const plannedShopCount = useMemo(() => {
    return (params.flats || []).filter((f) => f.flatType === 'shop').length;
  }, [params.flats]);

  const plannedBasementShopCount = useMemo(() => {
    return (params.flats || []).filter((f) => f.flatType === 'basement_shop').length;
  }, [params.flats]);

  // Konsol Çıkma Alan Etkisi Hesabı (N-Cephe, L-Tipi ve Bitişik Nizam Uyumlu)
  const footprintCalc = calculateFootprint(params.footprintInputMode, params);
  const activeBaseArea = results.baseArea || footprintCalc.area || 100;
  const cantileverInfo = calculateCantileverDetails(params, activeBaseArea, footprintCalc);

  // Calculation difference (New vs Old)
  const totalUnitDifference = newTotalUnits - totalExistingUnits;

  // Add or update existing building with explicit inline validation
  const handleSaveBuilding = () => {
    const trimmedName = bldgName.trim();
    if (!trimmedName) {
      setBldgFormError('Lütfen bina veya blok adını girin.');
      return;
    }

    const parsedFloors = Number.parseInt(bldgFloorsStr, 10);
    const parsedFlats = Number.parseInt(bldgFlatsStr, 10);
    const parsedAvgFlatArea = Number.parseFloat(bldgAvgFlatAreaStr);
    const parsedBaseArea = Number.parseFloat(bldgBaseAreaStr);
    const parsedLandNum = Number.parseInt(bldgLandShareNumStr, 10);
    const parsedLandDenom = Number.parseInt(bldgLandShareDenomStr, 10);
    const parsedShopCount = Number.parseInt(bldgShopCountStr, 10);
    const parsedAvgShopArea = Number.parseFloat(bldgAvgShopAreaStr);

    if (!Number.isFinite(parsedFloors) || parsedFloors < 1 || parsedFloors > 50) {
      setBldgFormError('Kat sayısı 1 ile 50 arasında olmalıdır.');
      return;
    }
    if (!Number.isFinite(parsedFlats) || parsedFlats < 0 || parsedFlats > 500) {
      setBldgFormError('Daire sayısı 0 veya pozitif bir tam sayı olmalıdır.');
      return;
    }
    if (!Number.isFinite(parsedBaseArea) || parsedBaseArea < 10) {
      setBldgFormError('Taban oturumu en az 10 m² olmalıdır.');
      return;
    }
    if (!Number.isFinite(parsedLandDenom) || parsedLandDenom < 1 || !Number.isFinite(parsedLandNum) || parsedLandNum < 0) {
      setBldgFormError('Arsa payı ve payda değerleri geçerli olmalıdır.');
      return;
    }
    if (bldgHasShop && (!Number.isFinite(parsedShopCount) || parsedShopCount < 1)) {
      setBldgFormError('Dükkan seçiliyse dükkan adedi en az 1 olmalıdır.');
      return;
    }

    setBldgFormError(null);

    const safeAvgFlatArea = Number.isFinite(parsedAvgFlatArea) && parsedAvgFlatArea > 0 ? parsedAvgFlatArea : 80;
    const safeShopCount = bldgHasShop ? Math.max(1, parsedShopCount) : 0;
    const safeAvgShopArea = bldgHasShop && Number.isFinite(parsedAvgShopArea) && parsedAvgShopArea > 0 ? parsedAvgShopArea : 60;

    const calcTotalArea =
      parsedBaseArea * parsedFloors +
      (bldgHasShop && bldgShopLocation === 'both' ? safeShopCount * safeAvgShopArea : 0);

    const bldgData: ExistingBuilding = {
      id: editingBuildingId || `bldg-${Date.now()}`,
      name: trimmedName,
      floorCount: parsedFloors,
      flatCount: parsedFlats,
      avgFlatArea: safeAvgFlatArea,
      hasShop: bldgHasShop,
      shopCount: safeShopCount,
      shopLocation: bldgHasShop ? bldgShopLocation : 'ground',
      avgShopArea: bldgHasShop ? safeAvgShopArea : 0,
      baseArea: parsedBaseArea,
      totalExistingArea: calcTotalArea,
      landShareNumerator: parsedLandNum,
      landShareDenominator: parsedLandDenom,
      note: bldgNote.trim(),
    };

    let updatedList: ExistingBuilding[];
    if (editingBuildingId) {
      updatedList = existingBuildings.map((b) => (b.id === editingBuildingId ? bldgData : b));
      setEditingBuildingId(null);
    } else {
      updatedList = [...existingBuildings, bldgData];
    }

    onChangeParams({
      existingBuildings: updatedList,
    });

    // Reset form for next entry
    setBldgName(`Bina ${updatedList.length + 1}`);
    setBldgFloorsStr('4');
    setBldgFlatsStr('6');
    setBldgAvgFlatAreaStr('85');
    setBldgHasShop(false);
    setBldgShopCountStr('1');
    setBldgShopLocation('ground');
    setBldgAvgShopAreaStr('60');
    setBldgBaseAreaStr('130');
    setBldgLandShareNumStr('50');
    setBldgLandShareDenomStr('100');
    setBldgNote('');
    setShowExistingForm(false);
  };

  const handleEditBuilding = (b: ExistingBuilding) => {
    setEditingBuildingId(b.id);
    setBldgFormError(null);
    setBldgName(b.name);
    setBldgFloorsStr(String(b.floorCount));
    setBldgFlatsStr(String(b.flatCount));
    setBldgAvgFlatAreaStr(String(b.avgFlatArea || 85));
    setBldgHasShop(!!b.hasShop);
    setBldgShopCountStr(String(b.shopCount || 1));
    setBldgShopLocation(b.shopLocation || 'ground');
    setBldgAvgShopAreaStr(String(b.avgShopArea || 60));
    setBldgBaseAreaStr(String(b.baseArea || 140));
    setBldgLandShareNumStr(String(b.landShareNumerator || 50));
    setBldgLandShareDenomStr(String(b.landShareDenominator || 100));
    setBldgNote(b.note || '');
    setShowExistingForm(true);
  };

  const handleCancelBuilding = () => {
    setEditingBuildingId(null);
    setBldgFormError(null);
    setShowExistingForm(false);
  };

  const handleConfirmDeleteBuilding = () => {
    if (!pendingDeleteBuilding) return;
    const id = pendingDeleteBuilding.id;
    const updated = existingBuildings.filter((b) => b.id !== id);
    onChangeParams({
      existingBuildings: updated,
    });
    if (editingBuildingId === id) {
      setEditingBuildingId(null);
      setShowExistingForm(false);
    }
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
          {workbenchStage >= 5 && workbenchStage <= 7 && (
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
            <div className="space-y-6">
              <div className={`${bgCard} rounded-2xl p-5 sm:p-6 border space-y-6`}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="projectNameInput"
                      className={`block text-sm font-bold mb-1.5 ${textTitle}`}
                    >
                      Müşteri / Proje Adı
                    </label>
                    <input
                      id="projectNameInput"
                      type="text"
                      value={params.projectName || ''}
                      onChange={(e) => onChangeParams({ projectName: e.target.value })}
                      placeholder="Örn: Alpaslan Beyoğlu Apartmanı Kentsel Dönüşüm Projesi"
                      className={inputClass}
                    />
                    <span className={`text-xs mt-1 block ${textMuted}`}>
                      Teklif çıktılarında ve sözleşme metinlerinde proje başlığı olarak görünecektir.
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="projectAddressInput"
                      className={`block text-sm font-bold mb-1.5 ${textTitle}`}
                    >
                      Yapı Adresi veya Ada / Parsel
                    </label>
                    <div className="relative">
                      <input
                        ref={addressInputRef}
                        id="projectAddressInput"
                        aria-describedby="projectAddressHelp"
                        type="text"
                        value={params.projectAddress || ''}
                        onChange={(e) => onChangeParams({ projectAddress: e.target.value })}
                        placeholder="Örn: İstanbul, Kadıköy, Göztepe Mah. 1024 Ada 15 Parsel"
                        className={inputClass}
                      />
                    </div>
                    <span id="projectAddressHelp" className={`text-xs mt-1 block ${textMuted}`}>
                      Arşive kaydetmek için yapı adresini veya ada/parsel numarasını girin (İstanbul ilçe/mahalle bilgisi I-43 ve mevzuat denetimini otomatik tetikler).
                    </span>
                  </div>
                </div>

                {/* Proje Türü Seçimi (Tek Kaynak — 5 Model) */}
                <div className={`pt-4 border-t space-y-3 ${isDark ? 'border-slate-800' : 'border-slate-200/80'}`}>
                  <span className={`block text-xs font-black uppercase tracking-wider ${textTitle}`}>
                    İş / Dönüşüm Modeli Seçin
                  </span>
                  <div
                    role="group"
                    aria-label="İş ve dönüşüm modeli seçimi"
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5"
                  >
                    {(() => {
                      const activeProjectType = resolveSelectedProjectType(params);
                      return [
                        { id: 'kentsel' as const, model: 'urbanTransformation' as const, label: 'Kentsel Dönüşüm', desc: '6306 Sayılı Yasa kapsamında dönüşüm.' },
                        { id: 'kentsel_imar' as const, model: 'urbanTransformation' as const, label: 'Kentsel + İmar Artışı', desc: 'İlave emsal / kat artışı teşvikli model.' },
                        { id: 'kat_karsiligi' as const, model: 'contractorShare' as const, label: 'Kat Karşılığı', desc: 'Arsa payı karşılığı daire paylaşım modeli.' },
                        { id: 'muteahhitlik' as const, model: 'contractorService' as const, label: 'Müteahhitlik Hizmeti', desc: 'Anahtar teslim yapım bedeli modeli.' },
                        { id: 'nakit' as const, model: 'cash' as const, label: 'Nakit / Hakediş', desc: 'İlerleme bazlı nakit hakediş usulü.' },
                      ].map((type) => {
                        const isSel = activeProjectType === type.id;
                        return (
                          <button
                            key={type.id}
                            type="button"
                            aria-pressed={isSel}
                            onClick={() => {
                              onChangeParams({
                                projectType: type.id,
                                projectModel: type.model,
                                hasZoningIncrease: type.id === 'kentsel_imar',
                              });
                            }}
                            className={`min-h-[68px] p-3 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between ${focusRingClass} ${
                              isSel
                                ? isDark
                                  ? 'bg-indigo-500/15 border-indigo-400 ring-1 ring-indigo-400/30'
                                  : 'bg-indigo-50/40 border-indigo-600 ring-1 ring-indigo-500/20'
                                : isDark
                                ? 'bg-slate-950/60 hover:bg-slate-800 border-slate-800 hover:border-slate-700'
                                : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-indigo-300'
                            }`}
                          >
                            <div>
                              <div className={`text-xs font-bold flex items-center gap-1.5 ${isSel ? (isDark ? 'text-indigo-200' : 'text-indigo-900') : textTitle}`}>
                                {isSel && <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />}
                                <span>{type.label}</span>
                              </div>
                              <div className={`text-[11px] mt-1 leading-snug ${textMuted}`}>{type.desc}</div>
                            </div>
                          </button>
                        );
                      });
                    })()}
                  </div>
                </div>
              </div>
            </div>
          )}

      {/* 2. AŞAMA: ARSA VE İMAR ANALİZİ */}
      {workbenchStage === 2 && (
        <div className={`${bgCard} rounded-2xl p-5 sm:p-6 border space-y-5`}>
          <section
            aria-labelledby="stage2-offer-prices"
            className={`space-y-3 rounded-xl border p-4 ${
              isDark
                ? 'border-indigo-500/30 bg-indigo-500/10'
                : 'border-indigo-200 bg-indigo-50/40'
            }`}
          >
            <h3 id="stage2-offer-prices" className={`text-sm font-bold ${textTitle}`}>
              Teklife yansıyacak m² fiyatları
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label htmlFor="stage2OfferUnitPriceInput" className={`space-y-1 text-xs font-semibold ${textTitle}`}>
                <span className="block">Konut (TL/m²)</span>
                <input
                  id="stage2OfferUnitPriceInput"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={params.manualFlatUnitPrice || ''}
                  onChange={(e) =>
                    onChangeParams({
                      manualFlatUnitPrice: parseOptionalPositiveNumber(e.target.value),
                    })
                  }
                  placeholder="Otomatik hesaplanan fiyat"
                  className={inputClass}
                />
              </label>
              <label htmlFor="stage2ShopOfferUnitPriceInput" className={`space-y-1 text-xs font-semibold ${textTitle}`}>
                <span className="block">Dükkân (TL/m²)</span>
                <input
                  id="stage2ShopOfferUnitPriceInput"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={params.manualShopUnitPrice || ''}
                  onChange={(e) =>
                    onChangeParams({
                      manualShopUnitPrice: parseOptionalPositiveNumber(e.target.value),
                    })
                  }
                  placeholder="Konut fiyatıyla aynı"
                  className={inputClass}
                />
              </label>
            </div>
            <p className={`text-xs ${textMuted}`}>
              Konut fiyatı boşsa otomatik hesap kullanılır. Dükkân fiyatı boşsa konut fiyatı uygulanır.
            </p>
          </section>

          {/* Arsa & Taban Oturumu Temel Girdileri */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              className={`p-4 rounded-xl border space-y-1.5 ${
                isDark
                  ? 'bg-emerald-500/10 border-emerald-500/30'
                  : 'bg-emerald-50/50 border-emerald-200/80'
              }`}
            >
              <label
                htmlFor="projectLandAreaInput"
                className={`block text-xs font-bold ${isDark ? 'text-emerald-200' : 'text-emerald-950'}`}
              >
                Arsa / Parsel Alanı (m²)
              </label>
              <div className="relative flex items-center">
                <input
                  id="projectLandAreaInput"
                  type="number"
                  min="10"
                  value={params.landArea || ''}
                  onChange={(e) => {
                    const newLandArea = Math.max(0, parseFloat(e.target.value) || 0);
                    onChangeParams({ landArea: newLandArea });
                  }}
                  placeholder="Örn: 350"
                  className={inputClassEmerald}
                />
                <span className={`absolute right-3.5 text-xs font-bold font-mono ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                  m²
                </span>
              </div>
              <span className={`text-xs block ${isDark ? 'text-emerald-300/80' : 'text-emerald-800/80'}`}>
                TAKS, KAKS ve arsa payı hesaplamalarını doğrudan günceller.
              </span>
            </div>

            <div
              className={`p-4 rounded-xl border space-y-1.5 ${
                isDark
                  ? 'bg-indigo-500/10 border-indigo-500/30'
                  : 'bg-indigo-50/50 border-indigo-200/80'
              }`}
            >
              <label
                htmlFor="projectBaseAreaInput"
                className={`block text-xs font-bold ${isDark ? 'text-indigo-200' : 'text-indigo-950'}`}
              >
                Taban Oturumu (m²)
              </label>
              <div className="relative flex items-center">
                <input
                  id="projectBaseAreaInput"
                  type="number"
                  min="10"
                  value={params.baseBuildArea || ''}
                  onChange={(e) => handleBaseAreaInputChange(e.target.value)}
                  placeholder="Örn: 140"
                  className={inputClassIndigo}
                />
                <span className={`absolute right-3.5 text-xs font-bold font-mono ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`}>
                  m²
                </span>
              </div>
              <span className={`text-xs block ${isDark ? 'text-indigo-300/80' : 'text-indigo-800/80'}`}>
                Binanın zemin oturum alanı (2D poligon ve 3D model ile eşzamanlıdır).
              </span>
            </div>
          </div>

          {/* Canlı TAKS & KAKS Hızlı İmar Oranları Çubuğu */}
          {params.landArea && params.landArea > 0 ? (() => {
            const zoningRatios = calculateProjectZoningRatios(params, results);
            return (
              <div className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs tabular-nums ${innerCardBg}`}>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className={`font-semibold ${textMuted}`}>TAKS (Taban Oranı):</span>
                    <span
                      className={`font-mono font-bold px-2.5 py-1 rounded-lg border ${
                        isDark
                          ? 'text-indigo-300 bg-indigo-500/15 border-indigo-500/30'
                          : 'text-indigo-700 bg-indigo-50 border-indigo-200'
                      }`}
                    >
                      %{zoningRatios.taksPercent.toFixed(1)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`font-semibold ${textMuted}`}>Tahmini KAKS (Emsal):</span>
                    <span
                      className={`font-mono font-bold px-2.5 py-1 rounded-lg border ${
                        isDark
                          ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
                          : 'text-emerald-700 bg-emerald-50 border-emerald-200'
                      }`}
                    >
                      {zoningRatios.kaksRatio.toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`text-xs font-semibold mr-1 ${textMuted}`}>Hızlı TAKS:</span>
                  {[25, 30, 35, 40, 50].map((taks) => {
                    const calculatedBase = Math.round((params.landArea! * taks) / 100);
                    const isActive = Math.abs(zoningRatios.taksPercent - taks) < 1;
                    return (
                      <button
                        key={taks}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => handleBaseAreaInputChange(String(calculatedBase))}
                        className={`min-h-9 px-2.5 py-1.5 rounded-lg text-xs font-bold font-mono transition-colors cursor-pointer ${focusRingClass} ${
                          isActive
                            ? 'bg-indigo-600 text-white'
                            : isDark
                            ? 'bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-800'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        %{taks} ({calculatedBase} m²)
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })() : null}

          {/* Parsel / Taban Şekli Hızlı Geometri Seçimi */}
          <div className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${innerCardBg}`}>
            <div className="text-xs">
              <span className={`font-bold block ${textTitle}`}>Parsel / Taban Oturum Formu</span>
              <span className={`text-xs font-mono tabular-nums ${textMuted}`}>
                {currentPolyBounds.width.toFixed(1)}m × {currentPolyBounds.depth.toFixed(1)}m · Çevre: {currentPolyPerimeter.toFixed(1)}m · {activePoints.length} Köşe
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { key: 'rectangle', label: 'Dikdörtgen' },
                { key: 'lShape', label: 'L-Tipi' },
                { key: 'trapezoid', label: 'Trapez / Açılı' },
              ].map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => handleApplyPreset(preset.key)}
                  className={`min-h-9 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${focusRingClass} ${
                    isDark
                      ? 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
                      : 'bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2D Akıllı Poligon & Taban Oturumu Editörü */}
          <details className={`rounded-2xl border p-3.5 ${innerCardBg}`}>
            <summary className={`min-h-9 flex items-center cursor-pointer text-sm font-bold ${textTitle}`}>
              Parsel çizimi ve taban oturumu (2D Poligon Editörü)
            </summary>
            <div className="mt-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <Compass className={`w-4 h-4 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                  <span className={`text-xs font-bold uppercase tracking-wider ${textTitle}`}>
                    2D Parsel ve Taban Oturumu Editörü
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => goToStage(4)}
                  className={`min-h-9 px-2.5 text-xs font-bold hover:underline cursor-pointer rounded-lg ${focusRingClass} ${
                    isDark ? 'text-indigo-300' : 'text-indigo-600'
                  }`}
                >
                  3D Önizlemede Gör (4. Aşama) →
                </button>
              </div>
              <InteractiveFootprintCanvas
                points={activePoints}
                onChangePoints={handlePolygonPointsChange}
                facadeConfigs={params.facadeConfigs || activeBuildingModelParams.facadeConfigs}
                onChangeFacadeConfigs={(configs) => {
                  onChangeParams({ facadeConfigs: configs });
                  if (!onUpdateBuildingModelParams) {
                    setInternalBuildingModelParams((prev) => ({ ...prev, facadeConfigs: configs }));
                  }
                }}
                mainEntranceIndex={params.mainEntranceFacadeIndex ?? activeBuildingModelParams.mainEntranceFacadeIndex ?? 0}
                onChangeMainEntranceIndex={(idx) => {
                  onChangeParams({ mainEntranceFacadeIndex: idx });
                  if (!onUpdateBuildingModelParams) {
                    setInternalBuildingModelParams((prev) => ({ ...prev, mainEntranceFacadeIndex: idx }));
                  }
                }}
                flatsPerFloor={params.flatsPerFloor || 2}
                theme={theme}
                compact
                roads={activeBuildingModelParams.roads}
                onChangeRoads={(newRoads) => handleUpdateBuildingModel({ roads: newRoads })}
                stairWidth={activeBuildingModelParams.stairWidth}
                stairDepth={activeBuildingModelParams.stairDepth}
                elevatorWidth={activeBuildingModelParams.elevatorWidth}
                elevatorDepth={activeBuildingModelParams.elevatorDepth}
                elevatorCount={params.elevatorCount ?? activeBuildingModelParams.elevatorCount}
                coreOffsetX={activeBuildingModelParams.coreOffsetX}
                coreOffsetY={activeBuildingModelParams.coreOffsetY}
                corePositionPreset={activeBuildingModelParams.corePositionPreset}
                onChangeCoreParams={(coreUpdates) => handleUpdateBuildingModel(coreUpdates)}
              />
            </div>
          </details>

          <div className="space-y-4">
            {/* MEVCUT BİNALAR & HAK DAĞILIMI ENVANTERİ */}
            <div className={`p-4 rounded-xl border space-y-3 ${innerCardBg}`}>
              <div
                className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b pb-2.5 ${
                  isDark ? 'border-slate-800' : 'border-slate-200'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Building className={`w-4 h-4 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                    <span className={`text-xs font-black uppercase tracking-wider ${textTitle}`}>
                      Mevcut Bina Envanteri ve Hak Dağılımı ({existingBuildings.length} Blok)
                    </span>
                  </div>
                  <p className={`text-xs font-mono tabular-nums ${textMuted}`}>
                    {totalExistingFlats} Daire · {totalExistingShops} Dükkan · {totalExistingConstructionArea.toLocaleString('tr-TR')} m²
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (showExistingForm) {
                      handleCancelBuilding();
                    } else {
                      setBldgFormError(null);
                      setShowExistingForm(true);
                    }
                  }}
                  className={`min-h-9 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${focusRingClass} ${
                    isDark
                      ? 'bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 border-indigo-500/30'
                      : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showExistingForm ? 'Formu Kapat' : 'Mevcut Yapı Ekle'}</span>
                </button>
              </div>

              {/* Mevcut Yapı Listesi */}
              {existingBuildings.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {existingBuildings.map((b) => (
                    <div
                      key={b.id}
                      className={`p-3 rounded-xl border text-xs flex flex-col justify-between gap-2 transition-colors ${
                        editingBuildingId === b.id
                          ? isDark
                            ? 'bg-indigo-500/15 border-indigo-400'
                            : 'bg-indigo-50/60 border-indigo-400'
                          : isDark
                          ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className={`font-bold text-xs truncate ${textTitle}`}>
                            {b.name}
                          </div>
                          <div className={`text-xs font-mono tabular-nums mt-0.5 ${textMuted}`}>
                            Z+{Math.max(0, (b.floorCount || 1) - 1)} Kat · {b.flatCount} Daire ({b.avgFlatArea || 80} m²)
                            {b.hasShop &&
                              ` · ${b.shopCount || 1} Dükkan (${
                                b.shopLocation === 'both'
                                  ? 'Zemin+Bodrum'
                                  : b.shopLocation === 'basement'
                                  ? 'Bodrum'
                                  : 'Zemin'
                              }, ${b.avgShopArea || 60} m²)`}
                          </div>
                          <div className={`text-[11px] tabular-nums mt-0.5 ${textMuted}`}>
                            Taban: {b.baseArea || 140} m² · Arsa Payı: {b.landShareNumerator || 50}/{b.landShareDenominator || 100}
                            {b.note ? ` · ${b.note}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditBuilding(b)}
                            aria-label={`${b.name} yapısını düzenle`}
                            className={`min-h-9 min-w-9 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${focusRingClass} ${
                              isDark
                                ? 'text-slate-400 hover:text-indigo-300 hover:bg-slate-800'
                                : 'text-slate-500 hover:text-indigo-600 hover:bg-slate-100'
                            }`}
                            title="Düzenle"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteBuilding(b)}
                            aria-label={`${b.name} yapısını sil`}
                            className={`min-h-9 min-w-9 flex items-center justify-center rounded-lg transition-colors cursor-pointer ${focusRingClass} ${
                              isDark
                                ? 'text-slate-400 hover:text-rose-300 hover:bg-slate-800'
                                : 'text-slate-500 hover:text-rose-600 hover:bg-slate-100'
                            }`}
                            title="Sil"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  className={`text-xs py-3 px-3 text-center rounded-xl border border-dashed ${
                    isDark
                      ? 'text-slate-400 bg-slate-900/50 border-slate-700'
                      : 'text-slate-500 bg-white/60 border-slate-300'
                  }`}
                >
                  Henüz mevcut bina tanımlanmadı. Hak dağılım dengesini ve Fatih I-43 müktesep kat kıyasını hesaplamak için <strong>&ldquo;Mevcut Yapı Ekle&rdquo;</strong> butonunu kullanabilirsiniz.
                </div>
              )}

              {/* Mevcut Yapı Ekleme / Düzenleme Formu */}
              {showExistingForm && (
                <div
                  className={`p-3.5 rounded-xl border space-y-3 ${
                    isDark
                      ? 'bg-slate-900 border-indigo-500/40'
                      : 'bg-white border-indigo-200'
                  }`}
                >
                  <div
                    className={`flex items-center justify-between text-xs font-bold border-b pb-2 ${
                      isDark ? 'text-slate-100 border-slate-800' : 'text-slate-900 border-slate-200'
                    }`}
                  >
                    <span>{editingBuildingId ? 'Mevcut Yapıyı Düzenle' : 'Yeni Mevcut Yapı Tanımla'}</span>
                    <button
                      type="button"
                      onClick={handleCancelBuilding}
                      aria-label="Formu kapat"
                      className={`min-h-9 min-w-9 flex items-center justify-center rounded-lg cursor-pointer ${focusRingClass} ${
                        isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-500 hover:bg-slate-100'
                      }`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {bldgFormError && (
                    <div
                      role="alert"
                      className={`p-2.5 rounded-lg border text-xs font-semibold ${
                        isDark
                          ? 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                          : 'bg-rose-50 border-rose-200 text-rose-800'
                      }`}
                    >
                      {bldgFormError}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
                    <div className="col-span-2">
                      <label htmlFor="existingBldgName" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                        Bina / Blok Adı
                      </label>
                      <input
                        id="existingBldgName"
                        type="text"
                        value={bldgName}
                        onChange={(e) => {
                          setBldgName(e.target.value);
                          if (bldgFormError) setBldgFormError(null);
                        }}
                        placeholder="Örn: A Blok (Eski Yapı)"
                        className={`w-full min-h-9 text-xs px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                      />
                    </div>

                    <div>
                      <label htmlFor="existingBldgFloors" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                        Kat Sayısı
                      </label>
                      <input
                        id="existingBldgFloors"
                        type="number"
                        min={1}
                        max={50}
                        value={bldgFloorsStr}
                        onChange={(e) => setBldgFloorsStr(e.target.value)}
                        className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                      />
                    </div>

                    <div>
                      <label htmlFor="existingBldgFlats" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                        Daire Sayısı
                      </label>
                      <input
                        id="existingBldgFlats"
                        type="number"
                        min={0}
                        max={500}
                        value={bldgFlatsStr}
                        onChange={(e) => setBldgFlatsStr(e.target.value)}
                        className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                      />
                    </div>

                    <div>
                      <label htmlFor="existingBldgAvgFlat" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                        Ort. Daire m²
                      </label>
                      <input
                        id="existingBldgAvgFlat"
                        type="number"
                        min={15}
                        max={500}
                        value={bldgAvgFlatAreaStr}
                        onChange={(e) => setBldgAvgFlatAreaStr(e.target.value)}
                        className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                      />
                    </div>

                    <div>
                      <label htmlFor="existingBldgBaseArea" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                        Taban m²
                      </label>
                      <input
                        id="existingBldgBaseArea"
                        type="number"
                        min={10}
                        max={5000}
                        value={bldgBaseAreaStr}
                        onChange={(e) => setBldgBaseAreaStr(e.target.value)}
                        className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                      />
                    </div>

                    <div>
                      <label htmlFor="existingBldgShareNum" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                        Arsa Payı (Pay)
                      </label>
                      <input
                        id="existingBldgShareNum"
                        type="number"
                        min={0}
                        value={bldgLandShareNumStr}
                        onChange={(e) => setBldgLandShareNumStr(e.target.value)}
                        className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                      />
                    </div>

                    <div>
                      <label htmlFor="existingBldgShareDenom" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                        Arsa Payı (Payda)
                      </label>
                      <input
                        id="existingBldgShareDenom"
                        type="number"
                        min={1}
                        value={bldgLandShareDenomStr}
                        onChange={(e) => setBldgLandShareDenomStr(e.target.value)}
                        className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                      />
                    </div>

                    <div className="col-span-2 flex items-center gap-2 pt-4">
                      <input
                        type="checkbox"
                        id="bldgHasShopCheck"
                        checked={bldgHasShop}
                        onChange={(e) => setBldgHasShop(e.target.checked)}
                        className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
                      />
                      <label htmlFor="bldgHasShopCheck" className={`text-xs font-semibold cursor-pointer ${textTitle}`}>
                        Dükkan / Ticari Var mı?
                      </label>
                    </div>

                    {bldgHasShop && (
                      <>
                        <div>
                          <label htmlFor="existingBldgShopCount" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                            Dükkan Adedi
                          </label>
                          <input
                            id="existingBldgShopCount"
                            type="number"
                            min={1}
                            max={50}
                            value={bldgShopCountStr}
                            onChange={(e) => setBldgShopCountStr(e.target.value)}
                            className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                          />
                        </div>
                        <div>
                          <label htmlFor="existingBldgShopLocation" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                            Dükkan Konumu
                          </label>
                          <select
                            id="existingBldgShopLocation"
                            value={bldgShopLocation}
                            onChange={(e) => setBldgShopLocation(e.target.value as ShopLocation)}
                            className={`w-full min-h-9 text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                          >
                            <option value="ground">Zemin</option>
                            <option value="basement">Bodrum</option>
                            <option value="both">Zemin + Bodrum</option>
                          </select>
                        </div>
                        <div>
                          <label htmlFor="existingBldgAvgShopArea" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                            Ort. Dükkan m²
                          </label>
                          <input
                            id="existingBldgAvgShopArea"
                            type="number"
                            min={10}
                            max={1000}
                            value={bldgAvgShopAreaStr}
                            onChange={(e) => setBldgAvgShopAreaStr(e.target.value)}
                            className={`w-full min-h-9 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                          />
                        </div>
                      </>
                    )}

                    <div className="col-span-2">
                      <label htmlFor="existingBldgNote" className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                        Açıklama / Not
                      </label>
                      <input
                        id="existingBldgNote"
                        type="text"
                        value={bldgNote}
                        onChange={(e) => setBldgNote(e.target.value)}
                        placeholder="Örn: 1988 yapımı ruhsatlı riskli bina"
                        className={`w-full min-h-9 text-xs px-2.5 py-1.5 rounded-lg border ${inputBg}`}
                      />
                    </div>
                  </div>

                  <div
                    className={`flex justify-end gap-2 pt-2 border-t ${
                      isDark ? 'border-slate-800' : 'border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={handleCancelBuilding}
                      className={`min-h-9 px-3.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${focusRingClass} ${
                        isDark
                          ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Vazgeç
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveBuilding}
                      className={`min-h-9 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer ${focusRingClass}`}
                    >
                      {editingBuildingId ? 'Değişiklikleri Güncelle' : 'Binayı Listeye Ekle'}
                    </button>
                  </div>
                </div>
              )}

              {/* Hak Dağılımı Dengeleme Şeridi */}
              <div
                className={`p-3 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs tabular-nums ${
                  isDark
                    ? 'bg-slate-900 border-slate-800'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Scale className={`w-4 h-4 shrink-0 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                  <span className={`font-semibold ${textTitle}`}>
                    Mevcut ({totalExistingFlats} Konut + {totalExistingShops} Ticari) → Yeni Planlanan ({plannedKonutCount} Konut + {plannedShopCount} Dükkan{plannedBasementShopCount > 0 ? ` + ${plannedBasementShopCount} Bodrum İş Yeri` : ''})
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono font-bold">
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs ${
                      totalUnitDifference >= 0
                        ? isDark
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-emerald-100 text-emerald-800'
                        : isDark
                        ? 'bg-rose-500/15 text-rose-300'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    Fark: {totalUnitDifference >= 0 ? `+${totalUnitDifference}` : totalUnitDifference} Bölüm
                  </span>
                  <span className={`text-xs font-sans font-medium ${textMuted}`}>
                    (Müteahhit Payı: ~%{params.contractorShareRate || 50})
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. AŞAMA: MİMARİ TASARIM VE YAPILANDIRMA */}
      {workbenchStage === 3 && (
        <div className="space-y-5 animate-fade-in">
          <div className={`${bgCard} rounded-2xl border p-4 sm:p-6 space-y-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className={`text-lg font-bold ${textTitle}`}>Yeni bina planı</h2>
                <p className={`mt-0.5 text-xs ${textMuted}`}>
                  Kat sayısı, daire dağılımı, bodrum, çatı ve konsol çıkma kurgusunu belirleyin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => goToStage(2)}
                className={`min-h-10 rounded-lg border px-3 py-2 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${focusRingClass} ${
                  isDark
                    ? 'border-emerald-800/70 bg-emerald-950/50 text-emerald-300 hover:bg-emerald-950'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                }`}
                title="Arsa ve taban oturumunu 2. aşamada düzenle"
              >
                Taban oturumu {params.baseBuildArea.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} m² · 2. aşamada düzenle
              </button>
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
                          onChange={(e) => onChangeParams({ ...params, basementCount: e.target.checked ? 1 : 0 })}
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
                              onChangeParams({ ...params, basementCount: clamped ?? 1 });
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
                              onChangeParams({ ...params, basementConfig: newUnits });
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
                                onChange={(e) => onChangeParams({ ...params, basementPurpose: e.target.value })}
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
                                      onChangeParams({ ...params, basementConfig: newUnits });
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
                                        onChangeParams({ ...params, basementConfig: newUnits });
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
                                      onChangeParams({ ...params, basementConfig: newUnits });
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
                                    onChangeParams({ ...params, basementConfig: newUnits });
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
                            onChangeParams({
                              ...params,
                              hasGroundFloorShop: isChecked,
                              shopCount: isChecked ? params.shopCount || 1 : 0,
                              shopArea: isChecked
                                ? params.shopArea && params.shopArea > 0
                                  ? params.shopArea
                                  : baseArea
                                : params.shopArea,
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
                              onChangeParams({ ...params, shopCount: clamped ?? 1 });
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
                              Konum
                            </label>
                            <select
                              id="stage3ShopLocationSelect"
                              value={params.shopLocation || 'ground'}
                              onChange={(e) => {
                                const shopLocation = e.target.value as ShopLocation;
                                onChangeParams({
                                  shopLocation,
                                  basementCount:
                                    shopLocation === 'ground'
                                      ? params.basementCount
                                      : Math.max(1, params.basementCount ?? 1),
                                });
                              }}
                              className={`w-full min-h-9 text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${inputBg} ${focusRingClass}`}
                            >
                              <option value="ground">Zemin</option>
                              <option value="basement">Bodrum</option>
                              <option value="both">Zemin + Bodrum</option>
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
                        <div className={`flex items-center justify-between gap-2 pt-2.5 border-t ${isDark ? 'border-amber-900/40' : 'border-amber-200/70'}`}>
                          <div>
                            <label htmlFor="stage3ShopAreaInput" className={`text-xs font-semibold block ${textTitle}`}>
                              Ortalama dükkân (brüt m²)
                            </label>
                            <span className={`text-[11px] font-medium font-mono tabular-nums block ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                              Tahmini net: ~{Math.round((params.shopArea || 80) * 0.82)} m² (%82)
                            </span>
                          </div>
                          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${inputBg}`}>
                            <input
                              id="stage3ShopAreaInput"
                              type="number"
                              min={10}
                              max={2000}
                              value={params.shopArea || 80}
                              onChange={(e) => {
                                const parsed = parseFloat(e.target.value);
                                onChangeParams({
                                  shopArea: Number.isFinite(parsed) ? Math.min(2000, Math.max(10, parsed)) : 80,
                                });
                              }}
                              className={`w-16 text-sm font-bold font-mono tabular-nums bg-transparent outline-none ${isDark ? 'text-amber-300' : 'text-amber-800'}`}
                            />
                            <span className={`text-[11px] font-bold ${textMuted}`}>m²</span>
                          </div>
                        </div>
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
              goToStage(4);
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

          <section
            id="stage3FlatsMatrixSection"
            tabIndex={-1}
            aria-labelledby="floor-distribution-title"
            className={`${bgCard} space-y-4 rounded-2xl border p-4 sm:p-5 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="floor-distribution-title" className={`text-base font-bold ${textTitle}`}>
                  Kat dağılımı ve paylaşım
                </h2>
                <p className={`mt-0.5 text-xs tabular-nums ${textMuted}`}>
                  {distributionUnits.length} bölüm · {contractorUnitCount} müteahhit · {distributionUnits.length - contractorUnitCount} hak sahibi
                </p>
              </div>
              <div
                role="group"
                aria-label="Kat paylaşımı görünümü"
                className={`flex gap-1 rounded-lg p-1 ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}
              >
                {([
                  ['grid', 'Kat listesi'],
                  ['drawing', 'Bina şeması'],
                ] as const).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={viewMode === mode}
                    onClick={() => {
                      setFloorOperation(null);
                      setViewMode(mode);
                    }}
                    className={`min-h-9 rounded-md px-3 text-sm font-semibold transition-colors cursor-pointer ${focusRingClass} ${
                      viewMode === mode
                        ? 'bg-indigo-600 text-white'
                        : isDark
                        ? 'text-slate-300 hover:bg-slate-700'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {viewMode === 'grid' && distributionUnits.length > 0 && (
              <div className={`flex flex-wrap items-start gap-2.5 border-y py-3 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                <label className={`flex flex-wrap items-center gap-2 text-sm font-semibold ${textTitle}`}>
                  <span>Kat</span>
                  <select
                    value={distributionFloor}
                    onChange={(e) => setSelectedDistributionFloor(e.target.value)}
                    className={`min-h-10 rounded-lg border px-3 text-sm ${inputBg} ${focusRingClass}`}
                  >
                    <option value="all">Tüm katlar</option>
                    {groupedFlats.map(([floor, flats]) => (
                      <option key={floor} value={floor}>
                        {Number(floor) === 0
                          ? 'Zemin kat'
                          : Number(floor) < 0
                          ? `${Math.abs(Number(floor))}. bodrum kat`
                          : `${floor}. kat`}
                        {' · '}
                        {flats.length} bölüm
                      </option>
                    ))}
                  </select>
                </label>
                <details
                  className={`rounded-lg border px-3 text-sm ${
                    isDark
                      ? 'border-slate-700 bg-slate-950/60 text-slate-200'
                      : 'border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  <summary className={`min-h-10 cursor-pointer py-2 font-semibold select-none ${focusRingClass}`}>
                    Toplu işlemler
                  </summary>
                  <div className="flex flex-wrap items-center gap-2 pb-2.5 pt-1">
                    <button
                      type="button"
                      className={`min-h-9 rounded-md border px-3 text-xs font-semibold transition-colors cursor-pointer ${focusRingClass} ${
                        isDark
                          ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                      }`}
                      onClick={() => setFloorOperation({ action: 'equalize', project: params })}
                    >
                      Alanları eşitle
                    </button>
                    {params.projectModel === 'contractorShare' && (
                      <>
                        <label className="flex items-center gap-1.5 text-xs font-semibold">
                          <span>Müteahhit oranı (%)</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={params.contractorShareRate ?? 50}
                            onChange={(e) =>
                              onChangeParams({
                                contractorShareRate: Math.min(100, Math.max(0, Number(e.target.value))),
                              })
                            }
                            className={`w-16 min-h-9 rounded-md border px-2 font-mono tabular-nums ${inputBg} ${focusRingClass}`}
                          />
                        </label>
                        <button
                          type="button"
                          className={`min-h-9 rounded-md border px-3 text-xs font-semibold transition-colors cursor-pointer ${focusRingClass} ${
                            isDark
                              ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                          }`}
                          onClick={() => setFloorOperation({ action: 'auto', project: params })}
                        >
                          Otomatik paylaştır
                        </button>
                      </>
                    )}
                    {contractorUnitCount > 0 && (
                      <button
                        type="button"
                        className={`min-h-9 rounded-md border px-3 text-xs font-semibold transition-colors cursor-pointer ${focusRingClass} ${
                          isDark
                            ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                        }`}
                        onClick={() => setFloorOperation({ action: 'owners', project: params })}
                      >
                        Tümünü hak sahibine ata
                      </button>
                    )}
                  </div>
                </details>
              </div>
            )}

            {viewMode === 'grid' && pendingFloorAction && (
              <div
                role="group"
                aria-label="Toplu işlem onayı"
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-sm ${
                  isDark
                    ? 'border-amber-800/70 bg-amber-950/30 text-amber-100'
                    : 'border-amber-200 bg-amber-50 text-amber-950'
                }`}
              >
                <p>
                  <strong className="tabular-nums">Tüm katlar · {distributionUnits.length} bölüm</strong>
                  <span className="mt-0.5 block text-xs">
                    {pendingFloorAction === 'equalize'
                      ? 'Bölüm alanları yeniden dağıtılacak. Elle girilmiş alanlar değişebilir.'
                      : pendingFloorAction === 'auto'
                      ? `Üst katlardan başlayarak ${Math.round((distributionUnits.length * (params.contractorShareRate ?? 50)) / 100)} bölüm müteahhide atanacak.`
                      : 'Tüm bağımsız bölümler hak sahibine atanacak.'}
                  </span>
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={`min-h-9 rounded-lg border px-3 text-xs font-semibold cursor-pointer ${focusRingClass} ${
                      isDark
                        ? 'border-amber-700 bg-slate-900 text-amber-200 hover:bg-slate-800'
                        : 'border-amber-300 bg-white text-amber-950 hover:bg-amber-100'
                    }`}
                    onClick={() => setFloorOperation(null)}
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    className={`min-h-9 rounded-lg bg-amber-700 px-3.5 text-xs font-semibold text-white hover:bg-amber-800 cursor-pointer ${focusRingClass}`}
                    onClick={() => {
                      setFloorOperation(null);
                      if (pendingFloorAction === 'equalize') {
                        handleEqualizeFloorAreas();
                      } else if (pendingFloorAction === 'owners') {
                        setDistributionShares(new Set());
                      } else {
                        const count = Math.round((distributionUnits.length * (params.contractorShareRate ?? 50)) / 100);
                        const units = [...distributionUnits].sort(
                          (a, b) => (b.floorNumber ?? 0) - (a.floorNumber ?? 0) || b.id - a.id
                        );
                        setDistributionShares(new Set(units.slice(0, count).map((flat) => flat.id)));
                      }
                    }}
                  >
                    Uygula
                  </button>
                </div>
              </div>
            )}

            {equalizeSuccessToast && (
              <p role="status" className={`text-xs font-semibold ${isDark ? 'text-indigo-300' : 'text-indigo-800'}`}>
                {equalizeSuccessToast}
              </p>
            )}

            {distributionUnits.length === 0 ? (
              <p className={`py-2 text-sm ${textMuted}`}>Henüz bağımsız bölüm yok.</p>
            ) : (
              <div className="relative">
                {viewMode === 'drawing' ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className={`flex flex-wrap items-center gap-2 text-sm font-semibold ${textTitle}`}>
                        <span>Şema içeriği</span>
                        <select
                          value={schematicDetailMode}
                          onChange={(e) => setSchematicDetailMode(e.target.value as 'financial' | 'architectural')}
                          className={`min-h-10 rounded-lg border px-3 text-sm ${inputBg} ${focusRingClass}`}
                        >
                          <option value="architectural">Mimari görünüm</option>
                          <option value="financial">Mali detaylar</option>
                        </select>
                      </label>
                      <button
                        type="button"
                        onClick={() => exportSchematic('png')}
                        className={`min-h-10 rounded-lg border px-3.5 text-sm font-semibold transition-colors cursor-pointer ${focusRingClass} ${
                          isDark
                            ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        PNG indir
                      </button>
                      <button
                        type="button"
                        onClick={() => exportSchematic('pdf')}
                        className={`min-h-10 rounded-lg border px-3.5 text-sm font-semibold transition-colors cursor-pointer ${focusRingClass} ${
                          isDark
                            ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        PDF indir
                      </button>
                      <span className={`text-xs ${textMuted}`}>
                        Pay türünü değiştirmek için daire rozetine tıklayın.
                      </span>
                    </div>

                    <div className={`overflow-x-auto rounded-2xl border p-2 sm:p-4 ${isDark ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'}`}>
                      <div
                        ref={schematicRef}
                        style={{ backgroundColor: '#f8fafc', padding: '16px' }}
                        className="mx-auto min-w-[520px] max-w-4xl rounded-xl"
                      >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-slate-800">Bina paylaşım şeması</h4>
                          <div className="flex flex-wrap gap-2 text-xs font-semibold">
                            <span className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-amber-900">
                              Müteahhit
                            </span>
                            <span className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-800">
                              Hak sahibi
                            </span>
                          </div>
                        </div>

                        {/* Building Floors Stacked */}
                        <div className="flex flex-col w-full border-l-4 border-slate-300">
                          {groupedFlats.map(([floor, floorFlats]) => {
                            const sortedFloorFlats = [...floorFlats].sort((a, b) => a.id - b.id);
                            const floorNum = Number(floor);
                            const isMansard = sortedFloorFlats.some(
                              (f) => f.flatType === 'mansard' || (f.description || '').toLowerCase().includes('mansart')
                            );

                            return (
                              <div key={floor} className="flex group min-h-[82px]">
                                {/* Floor Label (Elevation) */}
                                <div className="w-24 shrink-0 flex items-center justify-end pr-3.5 text-[10px] font-mono border-r-2 border-slate-300 relative bg-slate-50/70 select-none">
                                  <span className="absolute -right-[5px] w-2.5 h-[2px] bg-slate-400" />
                                  <div className="text-right">
                                    <div
                                      className={`text-[9px] font-bold mt-0.5 tracking-wider ${
                                        floorNum === 0 ? 'text-blue-700 font-black' : 'text-slate-500'
                                      }`}
                                    >
                                      {floorNum === 0
                                        ? 'ZEMİN KOTU'
                                        : floorNum > 0
                                        ? `${floorNum}. KAT`
                                        : `B${Math.abs(floorNum)} BODRUM`}
                                    </div>
                                  </div>
                                </div>

                                {/* Floor Structure */}
                                <div
                                  style={{
                                    backgroundColor: floorNum < 0 ? '#f8fafc' : floorNum === 0 ? '#f0f9ff' : '#ffffff',
                                    borderBottom: floorNum === 0 ? '3px solid #64748b' : '2px solid #cbd5e1',
                                  }}
                                  className={`flex-1 flex gap-2 p-2.5 relative transition-colors ${
                                    isMansard ? 'rounded-t-2xl border-t-4 border-slate-400 mt-2' : ''
                                  }`}
                                >
                                  {sortedFloorFlats.map((flat) => {
                                    const isContractor = contractorIds.has(flat.id) || !!flat.isContractorShare;

                                    // Clean architectural hex color palette for html2canvas compatibility
                                    const getFlatStyles = () => {
                                      if (isContractor)
                                        return { backgroundColor: '#fffbeb', borderColor: '#f59e0b', color: '#78350f' };
                                      if (flat.flatType === 'shelter')
                                        return { backgroundColor: '#f0fdf4', borderColor: '#86efac', color: '#14532d' };
                                      if (flat.flatType === 'parking')
                                        return { backgroundColor: '#f1f5f9', borderColor: '#94a3b8', color: '#1e293b' };
                                      if (flat.flatType === 'storage')
                                        return { backgroundColor: '#fff7ed', borderColor: '#fdba74', color: '#9a3412' };
                                      if (flat.flatType === 'shop' || floorNum === 0)
                                        return { backgroundColor: '#f0f7ff', borderColor: '#93c5fd', color: '#1e3a8a' };
                                      if (floorNum < 0)
                                        return { backgroundColor: '#f8fafc', borderColor: '#cbd5e1', color: '#334155' };
                                      return { backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#1e293b' };
                                    };

                                    const flatStyle = getFlatStyles();

                                    return (
                                      <div
                                        key={flat.id}
                                        style={{
                                          backgroundColor: flatStyle.backgroundColor,
                                          borderColor: flatStyle.borderColor,
                                          color: flatStyle.color,
                                          borderWidth: isContractor ? '2px' : '1.5px',
                                          borderStyle: 'solid',
                                        }}
                                        className="flex min-h-[76px] min-w-[125px] flex-1 flex-col justify-between rounded-lg p-2"
                                      >
                                        {/* Kart Üst Başlık & Etkileşimli Paydaş Butonu */}
                                        <div className="flex items-start justify-between gap-1 w-full">
                                          <div className="flex flex-col text-left overflow-hidden">
                                            <span
                                              className="text-[10px] font-extrabold leading-tight text-slate-800 uppercase tracking-tight truncate"
                                              title={flat.name}
                                            >
                                              {flat.name}
                                            </span>
                                            <span className="text-[8.5px] font-medium text-slate-500 leading-none mt-0.5">
                                              {floorNum === 0
                                                ? 'Zemin Kat'
                                                : floorNum < 0
                                                ? 'Bodrum Kat'
                                                : `${floorNum}. Kat`}
                                            </span>
                                          </div>

                                          <button
                                            type="button"
                                            aria-pressed={isContractor}
                                            aria-label={`${flat.name} payını ${isContractor ? 'Hak sahibi' : 'Müteahhit'} olarak değiştir`}
                                            onClick={() => {
                                              const nextIds = new Set(contractorIds);
                                              if (isContractor) nextIds.delete(flat.id);
                                              else nextIds.add(flat.id);
                                              setDistributionShares(nextIds);
                                            }}
                                            className={`shrink-0 px-2 py-1 rounded text-[8.5px] font-black uppercase tracking-wider transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                                              isContractor
                                                ? 'bg-amber-600 text-white hover:bg-amber-700'
                                                : 'bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200'
                                            }`}
                                          >
                                            {isContractor ? 'Müteahhit' : 'Malik'}
                                          </button>
                                        </div>

                                        {/* Alan & Tip Bilgisi */}
                                        <div className="flex items-center justify-between gap-1 mt-1.5 pt-1 border-t border-slate-200/70">
                                          <div className="inline-flex items-center gap-1 text-[9.5px] font-bold text-slate-700 bg-white/90 px-1.5 py-0.5 rounded-md border border-slate-200/70 tabular-nums">
                                            {flat.flatType === 'shop' || flat.flatType === 'basement_shop' ? (
                                              <Store className="w-3 h-3 text-blue-600" />
                                            ) : flat.flatType === 'shelter' ? (
                                              <ShieldAlert className="w-3 h-3 text-emerald-600" />
                                            ) : flat.flatType === 'parking' ? (
                                              <Car className="w-3 h-3 text-slate-600" />
                                            ) : flat.flatType === 'storage' ? (
                                              <Box className="w-3 h-3 text-amber-600" />
                                            ) : (
                                              <Home className="w-3 h-3 text-indigo-600" />
                                            )}
                                            <span>{flat.area} m²</span>
                                          </div>
                                        </div>

                                        {/* Finansal Detaylar (Sadece Hak Sahipleri İçin ve Financial Modda) */}
                                        {(() => {
                                          if (schematicDetailMode !== 'financial') return null;
                                          const fr = results.flatResults?.find((f) => f.id === flat.id);
                                          if (
                                            !fr ||
                                            isContractor ||
                                            flat.flatType === 'shelter' ||
                                            flat.flatType === 'parking' ||
                                            flat.flatType === 'storage'
                                          ) {
                                            return null;
                                          }
                                          return (
                                            <div className="mt-1.5 pt-1 border-t border-slate-200/70 flex flex-col gap-0.5 text-[8.5px] tabular-nums">
                                              <div className="flex items-center justify-between text-slate-600 font-medium">
                                                <span>
                                                  Birim: {new Intl.NumberFormat('tr-TR').format(Math.round(fr.effectiveUnitPrice || 0))} ₺
                                                </span>
                                                <span className="font-bold text-slate-800">
                                                  {((fr.grossPay || 0) / 1_000_000).toFixed(2)}M ₺
                                                </span>
                                              </div>
                                              <div className="bg-emerald-50 text-emerald-800 border border-emerald-300/90 px-1.5 py-0.5 rounded-md font-bold text-center text-[8.5px] tracking-tight">
                                                Destekli: {new Intl.NumberFormat('tr-TR').format(Math.round(fr.netRemainingDebt || 0))} ₺
                                              </div>
                                            </div>
                                          );
                                        })()}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {visibleDistributionFloors.map(([floor, floorFlats]) => {
                      const floorNumber = Number(floor);
                      const title =
                        floorNumber === 0
                          ? 'Zemin kat'
                          : floorNumber < 0
                          ? `${Math.abs(floorNumber)}. bodrum kat`
                          : `${floorNumber}. kat`;
                      const area = floorFlats.reduce((sum, flat) => sum + (flat.area || 0), 0);
                      return (
                        <section
                          key={floor}
                          className={`overflow-hidden rounded-xl border ${
                            isDark ? 'border-slate-800' : 'border-slate-200'
                          }`}
                        >
                          <div
                            className={`flex flex-wrap items-center justify-between gap-1 px-3.5 py-2 ${
                              isDark ? 'bg-slate-800/80 text-slate-100' : 'bg-slate-100 text-slate-800'
                            }`}
                          >
                            <h3 className="text-sm font-bold">
                              {title}
                              {floorFlats.some((flat) => flat.flatType === 'mansard') ? ' · Mansart' : ''}
                            </h3>
                            <span className={`text-xs font-semibold tabular-nums ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                              {floorFlats.length} bölüm · {area.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} m²
                            </span>
                          </div>
                          <ul className={`divide-y ${isDark ? 'divide-slate-800 bg-slate-900' : 'divide-slate-100 bg-white'}`}>
                            {[...floorFlats]
                              .sort((a, b) => a.id - b.id)
                              .map((flat) => {
                                const isContractor = contractorIds.has(flat.id);
                                const result = results.flatResults?.find((item) => item.id === flat.id);
                                const isShop = flat.flatType === 'shop' || flat.flatType === 'basement_shop';
                                return (
                                  <li
                                    key={flat.id}
                                    className="grid grid-cols-2 items-center gap-x-3 gap-y-2 px-3.5 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,1fr)]"
                                  >
                                    <div className="min-w-0">
                                      <p className={`break-words text-sm font-semibold ${textTitle}`}>{flat.name}</p>
                                      <p className={`break-words text-xs ${textMuted}`}>
                                        {flat.description || (isShop ? 'Dükkân' : 'Daire')}
                                      </p>
                                    </div>
                                    <span className={`whitespace-nowrap text-right text-xs font-semibold tabular-nums ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                                      {flat.area.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} m²
                                    </span>
                                    <select
                                      aria-label={`${flat.name} pay türü`}
                                      value={isContractor ? 'contractor' : 'owner'}
                                      onChange={(e) => {
                                        const ids = new Set(contractorIds);
                                        if (e.target.value === 'contractor') ids.add(flat.id);
                                        else ids.delete(flat.id);
                                        setDistributionShares(ids);
                                      }}
                                      className={`min-h-10 w-full min-w-0 rounded-lg border px-2.5 text-xs font-semibold ${focusRingClass} ${
                                        isContractor
                                          ? isDark
                                            ? 'border-amber-700 bg-amber-950/50 text-amber-200'
                                            : 'border-amber-300 bg-amber-50 text-amber-900'
                                          : inputBg
                                      }`}
                                    >
                                      <option value="owner">Hak sahibi</option>
                                      <option value="contractor">Müteahhit</option>
                                    </select>
                                    <label className={`min-w-0 text-xs ${textMuted}`}>
                                      <span>{isContractor ? 'Satış değeri (TL)' : 'Özel fiyat (TL/m²)'}</span>
                                      <input
                                        type="number"
                                        inputMode="decimal"
                                        min={0}
                                        step="any"
                                        aria-label={`${flat.name} ${isContractor ? 'satış değeri (TL)' : 'özel fiyatı (TL/m²)'}`}
                                        value={(isContractor ? flat.salePrice : flat.manualUnitPrice) ?? ''}
                                        placeholder={
                                          isContractor
                                            ? 'Otomatik'
                                            : result
                                            ? String(Math.round(result.effectiveUnitPrice))
                                            : 'Standart'
                                        }
                                        onChange={(e) =>
                                          setDistributionPrice(
                                            flat.id,
                                            isContractor ? 'salePrice' : 'manualUnitPrice',
                                            e.target.value
                                          )
                                        }
                                        className={`mt-1 min-h-9 w-full rounded-lg border px-2.5 text-sm font-mono tabular-nums ${inputBg} ${focusRingClass}`}
                                      />
                                    </label>
                                  </li>
                                );
                              })}
                          </ul>
                        </section>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 2. AŞAMA (DEVAM): OTOPARK HARCI & İMAR MEVZUAT DENETİMİ */}
      {workbenchStage === 2 && (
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

            {/* MEVZUAT VE İMAR DENETİMİ PANELİ (Tek tıkla açık gelir — çift katlama kaldırıldı) */}
            <div className={`pt-4 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
              <ZoningAuditPanel params={params} theme={theme} defaultExpanded />
            </div>
          </div>
        </details>
      )}

      {/* 4. AŞAMA: 3D TASARIM VE GÖRSELLEŞTİRME (2. ve 3. Aşamayla Tek Kaynaktan Senkronize) */}
      {workbenchStage === 4 && (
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
          onNavigateToSpecification={() => goToStage(5)}
          onNavigateToOwners={() => goToStage(7)}
          onNavigateToOffer={() => goToStage(8, undefined, { stage8SubView: 'offer' })}
          theme={theme}
        />
      )}

      {/* 5. AŞAMA: TEKNİK ŞARTNAME VE METRAJ */}
      {workbenchStage === 5 && (
        <div className="space-y-4 animate-fade-in">
          <div className={`${bgCard} rounded-2xl p-2 border shadow-xs flex flex-wrap items-center justify-between gap-2`}>
            <div role="tablist" aria-label="5. Aşama alt görünümleri" className="flex flex-wrap items-center gap-1.5">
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
              onClick={() => goToStage(6)}
              className={`min-h-10 text-xs font-bold px-3.5 py-2 rounded-xl border transition-colors cursor-pointer ${focusRingClass} ${
                isDark
                  ? 'bg-emerald-950/50 hover:bg-emerald-950/80 text-emerald-300 border-emerald-800'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
              }`}
            >
              Maliyet ve Fizibilite (6. Aşama) →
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

      {/* 5. AŞAMA (ALT SEKME): İNOVATİF VE KONFORLU SEÇENEKLER MODÜLÜ */}
      {workbenchStage === 5 && stage5SubView === 'comfort' && (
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
                        onChange={(e) => onChangeParams({ ...params, hasUnderfloorHeating: e.target.checked })}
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
                      <li>Metrekare başına malzeme ve işçilik dahil güncel maliyet: <strong>750 TL/m²</strong>.</li>
                      <li>Hesaplanan konut alanı: <strong>{Math.max(0, results.totalArea - (params.hasGroundFloorShop ? activeBaseArea : 0)).toLocaleString('tr-TR')} m²</strong>.</li>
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
                        onChange={(e) => onChangeParams({ ...params, hasWaterFiltration: e.target.checked })}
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
                        <span className="text-[10px] text-purple-700 font-semibold">Salon İklimlendirme & Konfor</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasAcOption}
                        onChange={(e) => onChangeParams({ ...params, hasAcOption: e.target.checked })}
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
                        <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                          Salon Ölçüsü & BTU Kapasite Seçimi
                        </label>
                        <select
                          value={params.acType || '18k_btu'}
                          onChange={(e) => onChangeParams({ ...params, acType: e.target.value as any })}
                          className="w-full text-xs font-black px-2.5 py-2 rounded-xl border border-purple-200 bg-white text-purple-950 focus:outline-hidden focus:ring-2 focus:ring-purple-500/20 shadow-2xs"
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
                          <div className="text-[11px] text-slate-600 bg-purple-50/60 p-2.5 rounded-lg border border-purple-100 space-y-1.5">
                            <div className="flex items-center justify-between font-bold text-purple-950">
                              <span>{currentAc.btu}</span>
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-200/80 text-purple-900">{currentAc.energyClass}</span>
                            </div>
                            <div className="text-[10px] text-slate-600">
                              <strong>Uygun Alan:</strong> {currentAc.targetArea} ({currentAc.recommendedRoom})
                            </div>
                            <div className="text-[10px] text-slate-500 border-t border-purple-100/80 pt-1">
                              {currentAc.description}
                            </div>
                            <div className="text-[10px] text-purple-800 font-semibold pt-0.5">
                              Gaz / Çevre: {currentAc.refrigerant} • Montaj Payı: %{currentAc.laborShare}
                            </div>
                          </div>
                        );
                      })()}

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div className="space-y-0.5">
                          <label className="text-[9px] font-bold text-slate-500 uppercase block">Klima Kapsamı</label>
                          <select
                            value={params.acScope || 'all_units'}
                            onChange={(e) => onChangeParams({ ...params, acScope: e.target.value as any })}
                            className="w-full text-[11px] font-semibold px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800"
                          >
                            <option value="all_units">Tüm Birimler ({results.flatCount} Adet)</option>
                            <option value="residential_only">Sadece Konutlar</option>
                          </select>
                        </div>

                        <div className="space-y-0.5">
                          <label className="text-[9px] font-bold text-slate-500 uppercase block">Daire Başı Fiyat (TL)</label>
                          <input
                            type="number"
                            value={params.acCustomPricePerFlat ?? ''}
                            onChange={(e) => {
                              const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                              onChangeParams({ ...params, acCustomPricePerFlat: val });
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
                      <span className="text-[9px] text-purple-700 font-bold">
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
                        <span className="text-[10px] text-purple-700 font-semibold">38°C Emniyet Kilitli & Haşlanma Korumalı</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasThermostaticShowerMixer}
                        onChange={(e) => onChangeParams({ ...params, hasThermostaticShowerMixer: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>
                  
                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${isDark ? 'bg-amber-950/40 border-amber-800/70 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <span>Yalnızca Konut Daireleri İçindir</span>
                    <span className="text-amber-600 font-normal">(Dükkanlarda duş olmadığından hariç tutulur)</span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Banyoda su sıcaklığını milisaniyeler içinde dengeleyen, <strong>38°C çocuk/yaşlı haşlanma emniyet kilitli</strong> ve %30 su tasarruflu lüks termostatik banyo bataryası setidir (Pirinç gövde, duş başlığı seti ve montaj dahil).
                  </p>
                  
                  {params.hasThermostaticShowerMixer ? (
                    <div className="space-y-2 pt-1">
                      <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                        <div className="flex items-center justify-between font-bold text-purple-950">
                          <span>38°C SafeStop Emniyet Kilidi</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-200 text-purple-900 font-bold">%30 Su Tasarrufu</span>
                        </div>
                        <ul className="text-[10px] text-slate-600 space-y-0.5 list-disc pl-3.5 pt-0.5">
                          <li>Ani kombi/basınç dalgalanmasında sıcak su şokunu ve yanmayı sıfırlar.</li>
                          <li>İstenen sıcaklığa anında ulaşarak gereksiz su akıtma süresini önler.</li>
                          {(results.shopUnitsCount || 0) > 0 && (
                            <li className="text-amber-800 font-medium font-mono text-[9px]">
                              {results.shopUnitsCount} adet ticari dükkan duş donanımından muaf tutulmuştur ({results.residentialUnitsCount ?? (results.flatCount - (results.shopUnitsCount || 0))} konut daireye uygulanır).
                            </li>
                          )}
                        </ul>
                      </div>

                      <div className="space-y-0.5">
                        <label className="text-[9px] font-bold text-slate-500 uppercase block">Konut Başı Batarya Seti Bedeli (TL)</label>
                        <input
                          type="number"
                          value={params.thermostaticMixerPricePerFlat ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                            onChangeParams({ ...params, thermostaticMixerPricePerFlat: val });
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
                      <span className="text-[9px] text-purple-700 font-bold">
                        {results.thermostaticMixerUnits ?? results.residentialUnitsCount ?? results.flatCount} Konut × {(params.thermostaticMixerPricePerFlat || 6500).toLocaleString('tr-TR')} TL
                        {(results.shopUnitsCount || 0) > 0 && <span className="text-amber-700 block text-[8px] font-medium">({results.shopUnitsCount} dükkan hariç)</span>}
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
                        <span className="text-[10px] text-purple-700 font-semibold">304 Paslanmaz Çelik & Koku Çekvalfli</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasLinearShowerDrain}
                        onChange={(e) => onChangeParams({ ...params, hasLinearShowerDrain: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>
                  
                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${isDark ? 'bg-amber-950/40 border-amber-800/70 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <span>Yalnızca Konut Daireleri İçindir</span>
                    <span className="text-amber-600 font-normal">(Dükkanlarda duş olmadığından hariç tutulur)</span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Klasik noktasal süzgeç yerine duş zeminine sıfır gömülen, <strong>304 kalite paslanmaz çelik ızgaralı</strong>, çift hazneli koku önleyici çekvalfli ve su yalıtım etekli modern lineer duş kanalıdır.
                  </p>
                  
                  {params.hasLinearShowerDrain ? (
                    <div className="space-y-2 pt-1">
                      <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                        <div className="flex items-center justify-between font-bold text-purple-950">
                          <span>304 Paslanmaz Duş Kanalı</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-200 text-purple-900 font-bold">Koku & Böcek Önleyici</span>
                        </div>
                        <ul className="text-[10px] text-slate-600 space-y-0.5 list-disc pl-3.5 pt-0.5">
                          <li>Hemzemin duş zeminlerinde kesintisiz mimari akış ve hızlı tahliye.</li>
                          <li>Giderden gelen kötü kokuları ve böcekleri %100 kesen mekanik çekvalf.</li>
                          {(results.shopUnitsCount || 0) > 0 && (
                            <li className="text-amber-800 font-medium font-mono text-[9px]">
                              {results.shopUnitsCount} adet ticari dükkan duş donanımından muaf tutulmuştur ({results.residentialUnitsCount ?? (results.flatCount - (results.shopUnitsCount || 0))} konut daireye uygulanır).
                            </li>
                          )}
                        </ul>
                      </div>

                      <div className="space-y-0.5">
                        <label className="text-[9px] font-bold text-slate-500 uppercase block">Konut Başı Duş Kanalı Bedeli (TL)</label>
                        <input
                          type="number"
                          value={params.linearDrainPricePerFlat ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                            onChangeParams({ ...params, linearDrainPricePerFlat: val });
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
                      <span className="text-[9px] text-purple-700 font-bold">
                        {results.linearDrainUnits ?? results.residentialUnitsCount ?? results.flatCount} Konut × {(params.linearDrainPricePerFlat || 2800).toLocaleString('tr-TR')} TL
                        {(results.shopUnitsCount || 0) > 0 && <span className="text-amber-700 block text-[8px] font-medium">({results.shopUnitsCount} dükkan hariç)</span>}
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
                        <span className="text-[10px] text-purple-700 font-semibold">Geri Tepme Klapeli & Ultra Sessiz</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasBathroomHumidityFan}
                        onChange={(e) => onChangeParams({ ...params, hasBathroomHumidityFan: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>

                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${isDark ? 'bg-amber-950/40 border-amber-800/70 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <span>Yalnızca Konut Daireleri İçindir</span>
                    <span className="text-amber-600 font-normal">(Dükkanlarda banyo/duş olmadığından hariç tutulur)</span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Banyodaki nem ve buharı otomatik algılayarak çalışan, <strong>25 dB ultra sessiz motorlu</strong> ve şafttan koku geri dönüşünü sıfırlayan çekvalfli akıllı egzoz fanıdır. Küf, mantar ve rutubet kokusunu tamamen yok eder.
                  </p>

                  {params.hasBathroomHumidityFan ? (
                    <div className="space-y-2 pt-1">
                      <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                        <div className="flex items-center justify-between font-bold text-purple-950">
                          <span>Elektronik Nem Sensörü (Higrostat)</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-200 text-purple-900 font-bold">25 dB Sessiz</span>
                        </div>
                        <ul className="text-[10px] text-slate-600 space-y-0.5 list-disc pl-3.5 pt-0.5">
                          <li>Nem %60 eşiğini aştığında otomatik devreye girer, ortam kuruyunca kapanır.</li>
                          <li>Geri tepme klapesi şafttan diğer katların kokusunun ve haşerenin içeri sızmasını önler.</li>
                          {(results.shopUnitsCount || 0) > 0 && (
                            <li className="text-amber-800 font-medium font-mono text-[9px]">
                              {results.shopUnitsCount} adet dükkan muaf tutulmuştur ({results.residentialUnitsCount ?? (results.flatCount - (results.shopUnitsCount || 0))} konuta uygulanır).
                            </li>
                          )}
                        </ul>
                      </div>

                      <div className="space-y-0.5">
                        <label className="text-[9px] font-bold text-slate-500 uppercase block">Konut Başı Nem Sensörlü Fan Bedeli (TL)</label>
                        <input
                          type="number"
                          value={params.bathroomHumidityFanPricePerFlat ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                            onChangeParams({ ...params, bathroomHumidityFanPricePerFlat: val });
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
                      <span className="text-[9px] text-purple-700 font-bold">
                        {results.bathroomHumidityFanUnits ?? results.residentialUnitsCount ?? results.flatCount} Konut × {(params.bathroomHumidityFanPricePerFlat || 3200).toLocaleString('tr-TR')} TL
                        {(results.shopUnitsCount || 0) > 0 && <span className="text-amber-700 block text-[8px] font-medium">({results.shopUnitsCount} dükkan hariç)</span>}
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
                        <span className="text-[10px] text-purple-700 font-semibold">Mutfak ve Banyo Lavabosunda Temassız Konfor</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasTouchlessKitchenFaucet}
                        onChange={(e) => onChangeParams({ ...params, hasTouchlessKitchenFaucet: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>

                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${isDark ? 'bg-amber-950/40 border-amber-800/70 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <span>Yalnızca Konut Daireleri İçindir</span>
                    <span className="text-amber-600 font-normal">(Dükkanlarda konut tipi ıslak hacimler olmadığından hariç tutulur)</span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Mutfak eviyesi ve banyo lavabosunda, el yaklaştırıldığında dokunmadan çalışan <strong>temassız kızılötesi sensörlü</strong> akıllı batarya setidir. Üstün hijyen sağlar, sabun/su lekelerini önler ve %40 su tasarrufu sunar.
                  </p>

                  {params.hasTouchlessKitchenFaucet ? (
                    <div className="space-y-2 pt-1">
                      <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                        <div className="flex items-center justify-between font-bold text-purple-950">
                          <span>Temassız Kızılötesi Sensör Paketi (2 Adet)</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-200 text-purple-900 font-bold">%40 Su Tasarrufu</span>
                        </div>
                        <ul className="text-[10px] text-slate-600 space-y-0.5 list-disc pl-3.5 pt-0.5">
                          <li>Hem mutfak eviyesinde hem banyo lavabosunda hijyenik ve tam otomatik su kontrolü sağlar.</li>
                          <li>Islak/kirli ellerle bataryaya dokunmayı önler, kireç ve su lekesi birikimini sıfırlar.</li>
                          {(results.shopUnitsCount || 0) > 0 && (
                            <li className="text-amber-800 font-medium font-mono text-[9px]">
                              {results.shopUnitsCount} adet dükkan muaf tutulmuştur ({results.residentialUnitsCount ?? (results.flatCount - (results.shopUnitsCount || 0))} konuta uygulanır).
                            </li>
                          )}
                        </ul>
                      </div>

                      <div className="space-y-0.5">
                        <label className="text-[9px] font-bold text-slate-500 uppercase block">Konut Başı Mutfak & Banyo Batarya Seti Bedeli (TL)</label>
                        <input
                          type="number"
                          value={params.touchlessKitchenFaucetPricePerFlat ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                            onChangeParams({ ...params, touchlessKitchenFaucetPricePerFlat: val });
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
                      <span className="text-[9px] text-purple-700 font-bold">
                        {results.touchlessKitchenFaucetUnits ?? results.residentialUnitsCount ?? results.flatCount} Konut × {(params.touchlessKitchenFaucetPricePerFlat || 8500).toLocaleString('tr-TR')} TL
                        {(results.shopUnitsCount || 0) > 0 && <span className="text-amber-700 block text-[8px] font-medium">({results.shopUnitsCount} dükkan hariç)</span>}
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
                        <span className="text-[10px] text-purple-700 font-semibold">Parmak İzli + Şifreli + Mobil Uygulamalı (DESİ / Kale / Smart)</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasSmartDoorLock}
                        onChange={(e) => onChangeParams({ ...params, hasSmartDoorLock: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>

                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${isDark ? 'bg-amber-950/40 border-amber-800/70 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <span>Konut Daire Giriş Kapıları İçin</span>
                    <span className="text-amber-600 font-normal">(Dükkanlar hariç tüm konut çelik kapılarına entegre edilir)</span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Daire giriş çelik kapılarında mekanik anahtar taşıma derdini sona erdiren; <strong>parmak izi okuyucu, dokunmatik şifreli tuş takımı ve mobil uygulama (Bluetooth/Wi-Fi)</strong> erişimli orta segment motorlu akıllı kilit sistemidir (DESİ, Kale veya Smart markaları).
                  </p>

                  {params.hasSmartDoorLock ? (
                    <div className="space-y-2 pt-1">
                      <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                        <div className="flex items-center justify-between font-bold text-purple-950">
                          <span>DESİ / Kale / Smart Akıllı Motorlu Kilit Entegrasyonu</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-200 text-purple-900 font-bold">Orta Segment Konfor</span>
                        </div>
                        <ul className="text-[10px] text-slate-600 space-y-0.5 list-disc pl-3.5 pt-0.5">
                          <li><strong>3 Farklı Giriş Yöntemi:</strong> Biyometrik Parmak İzi, Şifreli Tuş Takımı ve Mobil Uygulama ile Uzaktan Açma.</li>
                          <li>Çelik kapı milini motorlu olarak otomatik kilitler ve açar, kapı açık kaldığında uyarı verir.</li>
                          {(results.shopUnitsCount || 0) > 0 && (
                            <li className="text-amber-800 font-medium font-mono text-[9px]">
                              {results.shopUnitsCount} adet dükkan muaf tutulmuştur ({results.residentialUnitsCount ?? (results.flatCount - (results.shopUnitsCount || 0))} konut çelik kapısına uygulanır).
                            </li>
                          )}
                        </ul>
                      </div>

                      <div className="space-y-0.5">
                        <label className="text-[9px] font-bold text-slate-500 uppercase block">Konut Başı Akıllı Motorlu Kilit Seti Bedeli (TL)</label>
                        <input
                          type="number"
                          value={params.smartDoorLockPricePerFlat ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                            onChangeParams({ ...params, smartDoorLockPricePerFlat: val });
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
                      <span className="text-[9px] text-purple-700 font-bold">
                        {results.smartDoorLockUnits ?? results.residentialUnitsCount ?? results.flatCount} Konut × {(params.smartDoorLockPricePerFlat || 8500).toLocaleString('tr-TR')} TL
                        {(results.shopUnitsCount || 0) > 0 && <span className="text-amber-700 block text-[8px] font-medium">({results.shopUnitsCount} dükkan hariç)</span>}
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
                        <span className="text-[10px] text-purple-700 font-semibold">Kabinli + Otomatik Transfer Panolu (ATS) (Aksa / Alimar / Teksan)</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasGenerator}
                        onChange={(e) => onChangeParams({ ...params, hasGenerator: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>

                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${isDark ? 'bg-amber-950/40 border-amber-800/70 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <span>Kesintisiz Enerji Güvenliği</span>
                    <span className="text-amber-700 font-normal">(Asansör, hidrofor, yangın pompası & ortak alanlar)</span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Şebeke elektriği kesildiğinde 8 saniye içinde otomatik devreye girerek asansörde mahsur kalmayı önleyen, suyun kesilmesini engelleyen ve ortak alanları aydınlatan <strong>ses izolasyon kabinli dizel jeneratör ve ATS transfer panosu</strong> sistemidir.
                  </p>

                  {params.hasGenerator ? (
                    <div className="space-y-2 pt-1">
                      <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                        <div className="flex items-center justify-between font-bold text-purple-950">
                          <span>Jeneratör Besleme Kapsamı</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-200 text-purple-900 font-bold">Kabinli Dizel</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <label className={`flex items-center gap-1.5 p-2 rounded-lg border cursor-pointer text-[10px] ${params.generatorScope !== 'full_building' ? 'bg-purple-100 border-purple-300 font-bold text-purple-900' : 'bg-white border-slate-200 text-slate-600'}`}>
                            <input
                              type="radio"
                              name="generatorScope"
                              checked={params.generatorScope !== 'full_building'}
                              onChange={() => onChangeParams({ ...params, generatorScope: 'common_areas' })}
                              className="sr-only"
                            />
                            <span>Ortak Alan & Asansör + Hidrofor</span>
                          </label>
                          <label className={`flex items-center gap-1.5 p-2 rounded-lg border cursor-pointer text-[10px] ${params.generatorScope === 'full_building' ? 'bg-purple-100 border-purple-300 font-bold text-purple-900' : 'bg-white border-slate-200 text-slate-600'}`}>
                            <input
                              type="radio"
                              name="generatorScope"
                              checked={params.generatorScope === 'full_building'}
                              onChange={() => onChangeParams({ ...params, generatorScope: 'full_building' })}
                              className="sr-only"
                            />
                            <span>Tam Bina & Tüm Daireler</span>
                          </label>
                        </div>
                      </div>

                      <div className="space-y-0.5">
                        <label className="text-[9px] font-bold text-slate-500 uppercase block">Özel Jeneratör Toplam Bütçesi (İsteğe Bağlı TL - Boş bırakılırsa otomatik hesaplanır)</label>
                        <input
                          type="number"
                          value={params.generatorPrice ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                            onChangeParams({ ...params, generatorPrice: val });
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
                      <span className="text-[9px] text-purple-700 font-bold">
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
                        <span className="text-[10px] text-purple-700 font-semibold">12-15mm Çizilmez & Yanmaz Plaka (Lamar / Neolith / Belenco)</span>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!params.hasPorcelainCountertop}
                        onChange={(e) => onChangeParams({ ...params, hasPorcelainCountertop: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                    </label>
                  </div>

                  <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${isDark ? 'bg-amber-950/40 border-amber-800/70 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <span>Konut Mutfakları İçin</span>
                    <span className="text-amber-600 font-normal">(Sıcak tencere yanığına ve çizilmeye %100 dayanıklı)</span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    Standart granit ve akrilik tezgahlara kıyasla gözeneksiz yapısıyla limon, sirke ve yağ lekesi tutmayan; sıcak tencere ve tavayı doğrudan üzerine koyabileceğiniz <strong>12-15 mm kalınlığında 1. sınıf lüks porselen mutfak tezgahı ve süpürgelik/alınlık kaplamasıdır</strong> (Lamar, Neolith veya Belenco muadilleri).
                  </p>

                  {params.hasPorcelainCountertop ? (
                    <div className="space-y-2 pt-1">
                      <div className={`text-[11px] p-2.5 rounded-lg border space-y-1 ${isDark ? 'text-slate-300 bg-purple-950/30 border-purple-800/60' : 'text-slate-600 bg-purple-50/60 border-purple-100'}`}>
                        <div className="flex items-center justify-between font-bold text-purple-950">
                          <span>Lamar / Neolith / Belenco veya muadili Porselen Plaka</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-200 text-purple-900 font-bold">Ultra Dayanıklı</span>
                        </div>
                        <ul className="text-[10px] text-slate-600 space-y-0.5 list-disc pl-3.5 pt-0.5">
                          <li><strong>Yanmaz & Çizilmez:</strong> Bıçakla doğrudan üzerinde kesim yapılabilir, sıcaktan sararmaz ve yanmaz.</li>
                          <li>Bakteri barındırmaz, gıda temasına %100 uygundur ve leke tutmaz.</li>
                          {(results.shopUnitsCount || 0) > 0 && (
                            <li className="text-amber-800 font-medium font-mono text-[9px]">
                              {results.shopUnitsCount} adet dükkan muaf tutulmuştur ({results.residentialUnitsCount ?? (results.flatCount - (results.shopUnitsCount || 0))} konut mutfağına uygulanır).
                            </li>
                          )}
                        </ul>
                      </div>

                      <div className="space-y-0.5">
                        <label className="text-[9px] font-bold text-slate-500 uppercase block">Konut Başı Porselen Mutfak Tezgahı Bedeli (TL)</label>
                        <input
                          type="number"
                          value={params.porcelainCountertopPricePerFlat ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Math.max(0, parseFloat(e.target.value)) : undefined;
                            onChangeParams({ ...params, porcelainCountertopPricePerFlat: val });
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

          {/* 6. AŞAMA: MALİYET VE FİZİBİLİTE */}
          {workbenchStage === 6 && (
            <div className="space-y-4 animate-fade-in">
              <div className={`${bgCard} rounded-2xl p-2 border shadow-xs flex flex-wrap items-center justify-between gap-2`}>
                <div role="tablist" aria-label="6. Aşama alt görünümleri" className="flex flex-wrap items-center gap-1.5">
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
                <button
                  type="button"
                  onClick={() => {
                    setStage5SubView('takeoff');
                    goToStage(5);
                  }}
                  className={`min-h-10 text-xs font-bold px-3.5 py-2 rounded-xl border transition-colors cursor-pointer ${focusRingClass} ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                  }`}
                >
                  ← Metraj Cetveli (5. Aşama)
                </button>
              </div>

              {stage6SubView === 'cost' && (
                <>
                  {/* Yapı Sınıfı, Teslim Süresi ve Birim m² Maliyet Parametre Şeridi */}
                  <div id="stage6CostParamsCard" className={`${bgCard} rounded-2xl p-4 border shadow-xs`}>
                    <div className={`flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                      <div className="flex items-center gap-2">
                        <Sliders className={`w-4 h-4 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                        <span className={`text-xs font-black uppercase tracking-wider ${textTitle}`}>
                          Maliyet Temel Parametreleri
                        </span>
                      </div>
                      <span className={`text-[11px] font-medium ${textMuted}`}>
                        Yapı sınıfı, teslim süresi ve birim m² fiyatı doğrudan maliyet hesabını günceller
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {/* Yapı Sınıfı */}
                      <div>
                        <label htmlFor="stage6BuildingTypeSelect" className={`block text-[11px] font-bold uppercase mb-1 ${textMuted}`}>
                          Yapı Sınıfı
                        </label>
                        <select
                          id="stage6BuildingTypeSelect"
                          value={params.buildingType || 'standard'}
                          onChange={(e) => onChangeParams({ ...params, buildingType: e.target.value as any })}
                          className={`w-full min-h-10 text-xs font-bold px-2.5 py-2 rounded-lg border ${inputBg} ${focusRingClass}`}
                        >
                          <option value="standard">Standart</option>
                          <option value="luxury">Lüks (A+)</option>
                          <option value="commercial">Ticari</option>
                        </select>
                      </div>

                      {/* Teslim Süresi */}
                      <div>
                        <label htmlFor="stage6DurationSelect" className={`block text-[11px] font-bold uppercase mb-1 ${textMuted}`}>
                          Teslim Süresi
                        </label>
                        <div className="flex items-center gap-1.5">
                          <select
                            id="stage6DurationSelect"
                            value={params.durationOption || 'auto'}
                            onChange={(e) => onChangeParams({ ...params, durationOption: e.target.value as any })}
                            className={`flex-1 min-h-10 text-xs font-bold px-2.5 py-2 rounded-lg border ${inputBg} ${focusRingClass}`}
                          >
                            <option value="auto">Otomatik ({results.finalMonths} Ay)</option>
                            <option value="manual">Manuel</option>
                          </select>
                          {params.durationOption === 'manual' && (
                            <input
                              type="number"
                              aria-label="Manuel teslim süresi (ay)"
                              min="1"
                              max="60"
                              value={params.manualMonths || 18}
                              onChange={(e) => onChangeParams({ ...params, manualMonths: Math.max(1, parseFloat(e.target.value) || 1) })}
                              className={`w-16 min-h-10 text-xs font-mono tabular-nums font-bold px-2 py-2 rounded-lg border ${inputBg} ${focusRingClass}`}
                            />
                          )}
                          <span className={`text-xs font-semibold ${textMuted}`}>Ay</span>
                        </div>
                      </div>

                      <div className="self-end">
                        <button
                          type="button"
                          onClick={() => goToStage(2, 'stage2OfferUnitPriceInput')}
                          className={`w-full sm:w-auto min-h-10 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${focusRingClass} ${
                            isDark
                              ? 'border-indigo-700 bg-indigo-950/60 hover:bg-indigo-950 text-indigo-200'
                              : 'border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          Teklif m² fiyatlarını düzenle
                        </button>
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

          {/* 7. AŞAMA: MALİK PAYLAŞIMI VE TİCARİ MODEL */}
          {workbenchStage === 7 && (
            <div className="space-y-4 animate-fade-in">
              {/* Ticari Model & 6306 Destek Parametre Şeridi */}
              <div className={`${bgCard} rounded-2xl p-4 border shadow-xs space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                      Ticari Model & 6306 Destek Parametreleri
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => goToStage(1)}
                    className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                  >
                    İş Modelini Değiştir (1. Aşama) →
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
                  {/* Aktif İş Modeli */}
                  <div className="p-2.5 rounded-xl bg-emerald-50/50 border border-emerald-200 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold text-emerald-700 uppercase block">Aktif Ticari Model</span>
                      <div className="text-xs font-black text-emerald-950">
                        {params.projectType === 'kentsel_imar' || (params.projectModel === 'urbanTransformation' && params.hasZoningIncrease)
                          ? '⚡ Kentsel Dönüşüm + İmar Artışı'
                          : params.projectType === 'kat_karsiligi' || params.projectModel === 'contractorShare'
                          ? '🤝 Kat Karşılığı İnşaat'
                          : params.projectType === 'muteahhitlik' || params.projectModel === 'contractorService'
                          ? '🔨 Anahtar Teslim Müteahhitlik'
                          : params.projectType === 'nakit' || params.projectModel === 'cash'
                          ? '💵 Nakit / Hakediş Usulü'
                          : '🏢 Kentsel Dönüşüm (6306)'}
                      </div>
                    </div>
                  </div>

                  {/* Modele Özel Ticari Oran */}
                  <div>
                    {(params.projectModel === 'contractorService' || params.projectModel === 'cash') && (
                      <div className="p-2.5 bg-emerald-50/60 rounded-xl border border-emerald-200 flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-900">Müteahhit Hizmet Bedeli:</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0"
                            max="50"
                            value={params.contractorFeeRate ?? 15}
                            onChange={(e) => onChangeParams({ ...params, contractorFeeRate: Math.max(0, parseFloat(e.target.value) || 0) })}
                            className="w-16 text-xs font-mono font-bold px-2 py-1 rounded-lg border border-emerald-300 bg-white text-center"
                          />
                          <span className="text-xs text-emerald-800 font-black">%</span>
                        </div>
                      </div>
                    )}

                    {params.projectModel === 'contractorShare' && (
                      <div className="p-2.5 bg-amber-50/60 rounded-xl border border-amber-200 flex items-center justify-between">
                        <span className="text-xs font-bold text-amber-900">Müteahhit Pay Oranı:</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={params.contractorShareRate ?? 50}
                            onChange={(e) => onChangeParams({ ...params, contractorShareRate: Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)) })}
                            className="w-16 text-xs font-mono font-bold px-2 py-1 rounded-lg border border-amber-300 bg-white text-center"
                          />
                          <span className="text-xs text-amber-800 font-black">%</span>
                        </div>
                      </div>
                    )}

                    {params.projectModel === 'urbanTransformation' && (
                      <div className="p-2.5 bg-indigo-50/70 rounded-xl border border-indigo-200 flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 cursor-pointer font-bold text-indigo-900 text-xs">
                          <input
                            type="checkbox"
                            checked={!!params.hasZoningIncrease}
                            onChange={(e) => onChangeParams({ ...params, hasZoningIncrease: e.target.checked })}
                            className="w-3.5 h-3.5 rounded text-indigo-600"
                          />
                          <span>İmar Artışı</span>
                        </label>
                        {params.hasZoningIncrease && (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={params.zoningIncreaseRate ?? 20}
                              onChange={(e) => onChangeParams({ ...params, zoningIncreaseRate: Math.max(0, parseFloat(e.target.value) || 0) })}
                              className="w-14 text-xs font-mono font-bold px-1.5 py-1 rounded-lg border border-indigo-300 bg-white text-center"
                            />
                            <span className="text-xs font-bold text-indigo-800">%</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 6306 Destek Modeli */}
                  <div>
                    <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">
                      🎁 6306 Destek Modeli
                    </label>
                    <select
                      value={params.transformationStatus || 'currentSupport'}
                      onChange={(e) => {
                        const val = e.target.value as any;
                        const updatedFlats = params.flats.map((f) => ({ ...f, useTransformationCredit: val !== 'none' }));
                        onChangeParams({ ...params, transformationStatus: val, flats: updatedFlats });
                      }}
                      className="w-full text-xs font-bold px-2.5 py-2 rounded-lg border bg-white border-slate-200"
                    >
                      <option value="currentSupport">Hibe + Kredi (Yarısı Bizden)</option>
                      <option value="futureSupport2027">180 Ay Vade</option>
                      <option value="none">Desteksiz</option>
                    </select>
                  </div>
                </div>
              </div>

              <OwnersTab
                params={params}
                results={results}
                onChangeParams={onChangeParams}
                onCalculate={onCalculate}
                onNavigateToUnits={() => goToStage(3)}
                onNavigateToCost={() => goToStage(6)}
                onNavigateToOffer={() => goToStage(8, undefined, { stage8SubView: 'offer' })}
                theme={theme}
              />
            </div>
          )}

          {/* 8. AŞAMA: TEKLİF VE SÖZLEŞME */}
          {workbenchStage === 8 && (
            <div className="space-y-4 animate-fade-in">
              <div className={`${bgCard} rounded-2xl p-2 border shadow-xs flex flex-wrap items-center justify-between gap-2`}>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'offer' as const, label: 'Müşteri Teklifi ve Teklif Yönetimi', icon: FileText },
                    { id: 'contract' as const, label: 'Resmi Yapım Sözleşmesi', icon: ScrollText },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const isActive = stage8SubView === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setStage8SubView(tab.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                          isActive
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : isGray
                              ? 'text-slate-300 hover:bg-slate-700/60'
                              : 'text-slate-600 hover:bg-slate-100'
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
                  onClick={() => goToStage(9)}
                  className="text-xs font-bold px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors cursor-pointer"
                >
                  Proje ve Şantiye Yönetimi (9. Aşama) →
                </button>
              </div>

              {stage8SubView === 'offer' && (
                <OfferTab
                  params={params}
                  results={results}
                  onUpdateParam={(k, v) => onChangeParams({ [k]: v })}
                  onUpdateAllParams={(partial) => onChangeParams(partial)}
                  onNavigateToSurec={() => goToStage(9)}
                  onSaveOffer={onSaveOffer}
                  onNavigateToContract={() => setStage8SubView('contract')}
                  onSelectWorkbenchStage={goToStage}
                  evaluation={workbenchEvaluation}
                  theme={theme}
                />
              )}

              {stage8SubView === 'contract' && (
                <ContractTab
                  params={params}
                  results={results}
                  onUpdateParam={(k, v) => onChangeParams({ [k]: v })}
                  theme={theme}
                />
              )}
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
