import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useCompanyProfile } from '../context/CompanyProfileContext';
import { DEFAULT_URBAN_SUPPORT_REFERENCE } from '../utils/companyPrices';
import {
  Users,
  Coins,
  ShieldCheck,
  ShieldAlert,
  Car,
  Box,
  CreditCard,
  ChevronDown,
  ChevronUp,
  Sliders,
  DollarSign,
  Briefcase,
  FileText,
  UserCheck,
  Building,
  Building2,
  CheckCircle2,
  Trash2,
  Calendar,
  Layers,
  Sparkles,
  Clock,
  Search,
  Filter,
  LayoutGrid,
  Table as TableIcon,
  Download,
  ArrowUpDown,
  Check,
  X,
  Plus,
  RefreshCw,
  Printer,
  Scale,
  Compass,
  Award,
  TrendingUp,
  AlertTriangle,
  Info,
  ExternalLink,
  Store,
  Home,
  Wrench,
  Equal,
  Phone,
  Mail,
  UserPlus,
  Edit3,
  ArrowRight,
  AlertCircle,
  PieChart,
  Lock,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { renderElementToCanvas } from '../utils/pdfExport';
import { ProjectParams, CalculationResult, FlatItem, AppTheme, FlatCalcResult, LandownerItem } from '../types';
import { OfficialOwnerReportModal } from './OfficialOwnerReportModal';
import { calculateFootprint } from '../utils/footprintUtils';
import {
  calculateCantileverDetails,
  calculateFlatCount,
  resolveCanonicalFlatOwnerIdentity,
} from '../utils/calculatorEngine';
import {
  syncLandownersAndDistributeFlats,
  transferOwnerGrantToFlat,
  transferOwnerCreditToFlat,
  enforceSingleGrantPerOwnerOnFlats,
  equalizeFloorAreasPreservingManualValues,
  isExplicitlyUnassignedFlat,
  recalculateCentralLandSharesFromFlats,
  ensureUnifiedOwnersAndFlatsSync,
  distributeCentralLandShares,
  updateCentralFlatLandShare,
  updateCentralOwnerSharePercent,
  updateUnifiedOwnerFieldOnFlat,
  formatLandownerDisplayName,
  resolveLandownerSharePercent,
  syncFlatLandSharesFromLandowners,
  normalizeLandownerSharesTo100,
  syncFlatsWithLandownerRegistry,
  isPlaceholderOwnerTc,
  FLAT_TYPE_SELECT_OPTIONS,
  FlatTypeSelectValue,
  resolveFlatTypeSelectValue,
  buildFlatTypeTransitionUpdate,
  formatIndependentUnitTitle,
} from '../utils/workflowConsistencyUtils';
import { sanitizeContractorIdsAgainstFlats } from '../utils/workbenchHelpers';
import {
  calculateWeightedLandShares,
  normalizeLandShareDenominator,
} from '../utils/ek1LandShareEngine';
import {
  formatOwnerSharePercentDisplay,
  formatTotalSharePercentDisplay,
  getValidRegisteredLandowners,
  resolveEffectiveLandownerShares,
} from '../utils/landownerRegistryEngine';

export const isPlaceholderOwnerName = (name?: string): boolean => {
  const trimmed = (name || '').trim();
  if (!trimmed) return true;
  return /^(atanmamış|atanmamis|boş|bos|seçilmedi|secilmedi|-)$/i.test(trimmed);
};

interface OwnersTabProps {
  params: ProjectParams;
  results: CalculationResult;
  theme?: AppTheme;
  onChangeParams: (newParams: ProjectParams | Partial<ProjectParams>) => void;
  onCalculate?: () => void;
  onNavigateToUnits?: () => void;
  onNavigateToCost?: () => void;
  onNavigateToOffer?: () => void;
  onNavigateToPricing?: () => void;
  onNavigateToLandowners?: () => void;
}

type FilterType = 'all' | 'owners' | 'contractor' | 'unassigned' | 'withDebt' | 'paid' | 'withCredit' | 'shops';
type FinancialStatusFilter = 'all' | 'withDebt' | 'paid' | 'withCredit';
type TableColumnPreset = 'distribution' | 'finance' | 'all';
type SortType = 'id_asc' | 'id_desc' | 'name_asc' | 'area_desc' | 'area_asc' | 'debt_desc' | 'debt_asc';
type ViewMode = 'grid' | 'table' | 'schematic';

export const OwnersTab: React.FC<OwnersTabProps> = ({
  params,
  results,
  theme = 'light',
  onChangeParams,
  onCalculate,
  onNavigateToUnits,
  onNavigateToCost,
  onNavigateToOffer,
  onNavigateToLandowners,
}) => {
  const { profile } = useCompanyProfile();
  const companySupport = profile.urbanTransformationSupport ?? DEFAULT_URBAN_SUPPORT_REFERENCE;
  const isDark = theme === 'dark';
  const isGray = theme === 'gray';
  const cardBg = isDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : isGray
    ? 'bg-slate-100 border-slate-300'
    : 'bg-white border-slate-200';
  const innerCardBg = isDark
    ? 'bg-slate-950/70 border-slate-800 text-slate-100'
    : isGray
    ? 'bg-white border-slate-300'
    : 'bg-slate-50/80 border-slate-200/80';
  const accordionHeaderBg = isDark
    ? 'bg-slate-900/90 hover:bg-slate-800/80 border-slate-800 text-slate-100'
    : 'bg-slate-50 hover:bg-slate-100 border-slate-200/60 text-slate-800';
  const accordionStaticHeaderBg = isDark
    ? 'bg-slate-900/90 border-slate-800 text-slate-100'
    : 'bg-slate-50 border-slate-200/60 text-slate-800';
  const titleText = isDark ? 'text-slate-100' : 'text-slate-800';
  const strongText = isDark ? 'text-white' : 'text-slate-900';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';
  const labelColor = isDark ? 'text-slate-300 font-semibold' : 'text-slate-700 font-semibold';
  const inputBg = isDark
    ? 'bg-slate-950 text-slate-100 border-slate-700 focus:border-indigo-400 placeholder:text-slate-500'
    : isGray
    ? 'bg-white text-slate-900 border-slate-300 focus:border-indigo-500'
    : 'bg-white text-slate-900 border-slate-200 focus:border-indigo-500';
  const tableHeadBg = isDark
    ? 'bg-slate-900 text-slate-300 border-slate-800'
    : 'bg-slate-100 text-slate-700 border-slate-200';
  const tableWrapperBorder = isDark ? 'border-slate-800' : 'border-slate-200';
  const tableDivide = isDark ? 'divide-slate-800' : 'divide-slate-100';

  // Local state for bulk down payment and selected flat detail
  const [bulkDownPayment, setBulkDownPayment] = useState<number>(0);
  const [selectedFlatId, setSelectedFlatId] = useState<number | null>(null);

  // Multi-select state for bulk actions on specific flats
  const [selectedFlatIds, setSelectedFlatIds] = useState<Set<number>>(new Set());
  const [customBulkAmount, setCustomBulkAmount] = useState<number>(0);

  // Stage 7 uses the company home page as the single source for grant and loan amounts.
  // Bring older projects forward when their support panel is opened, then keep them in sync.
  useEffect(() => {
    const supportPatch = {
      grantAmountPerFlat: companySupport.homeGrant,
      creditAmountPerFlat: companySupport.homeCredit,
      shopGrantAmountPerFlat: companySupport.shopGrant,
      shopCreditAmountPerFlat: companySupport.shopCredit,
    };
    if (
      params.grantAmountPerFlat === supportPatch.grantAmountPerFlat &&
      params.creditAmountPerFlat === supportPatch.creditAmountPerFlat &&
      params.shopGrantAmountPerFlat === supportPatch.shopGrantAmountPerFlat &&
      params.shopCreditAmountPerFlat === supportPatch.shopCreditAmountPerFlat
    ) return;
    onChangeParams(supportPatch);
  }, [
    companySupport.homeGrant,
    companySupport.homeCredit,
    companySupport.shopGrant,
    companySupport.shopCredit,
    params.grantAmountPerFlat,
    params.creditAmountPerFlat,
    params.shopGrantAmountPerFlat,
    params.shopCreditAmountPerFlat,
    onChangeParams,
  ]);

  // 2. Aşama ile 4. Aşama malik ve merkezi arsa payı kayıtlarını otomatik senkronize tut
  useEffect(() => {
    const contractorSet = new Set<number>(params.contractorFlatIds || []);
    const ownerFlatsList = (params.flats || []).filter(
      (f) => !f.isContractorShare && !contractorSet.has(f.id)
    );
    if (ownerFlatsList.length === 0) return;

    const currentOwners = params.landowners || [];

    // Eski kayıtlı projede henüz malik defteri yoksa tek seferlik oluştur
    if (currentOwners.length === 0) {
      const hasLegacyNamedOwner = ownerFlatsList.some(
        (f) => !isExplicitlyUnassignedFlat(f, params.contractorFlatIds)
      );
      if (!hasLegacyNamedOwner) return;
      const synced = ensureUnifiedOwnersAndFlatsSync(params);
      onChangeParams({
        ...params,
        flats: synced.flats,
        landowners: synced.landowners,
        landownerCount: synced.landownerCount,
      });
      return;
    }

    // 1. Aşamada tanımlı malik listesi varsa hayalet malik üretme; yalnızca ad/TC veya silinmiş ownerId sapmalarını düzelt
    const ownerById = new Map<string, LandownerItem>();
    currentOwners.forEach((o) => ownerById.set(o.id, o));
    const hasDrift = ownerFlatsList.some((f) => {
      if (f.ownerId) {
        const matched = ownerById.get(f.ownerId);
        if (!matched) return true;
        const expectedName = formatLandownerDisplayName(matched);
        const expectedTc = (matched.tcOrTaxNo || '').trim();
        return (f.name || '') !== expectedName || (f.tc || '') !== expectedTc;
      }
      return Boolean(f.tc && isPlaceholderOwnerTc(f.tc));
    });

    if (!hasDrift) return;

    const syncedFromRegistry = syncFlatsWithLandownerRegistry(params, currentOwners);
    onChangeParams({
      ...params,
      flats: syncedFromRegistry.flats,
      landowners: syncedFromRegistry.landowners,
      landownerCount: syncedFromRegistry.landownerCount,
    });
  }, [params.flats, params.landowners, params.contractorFlatIds]);

  // Official Report Modal State
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);
  const [reportModalFlatId, setReportModalFlatId] = useState<number | null>(null);

  useEffect(() => {
    if (selectedFlatId === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedFlatId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedFlatId]);

  const handleOpenReport = (flatId?: number) => {
    setReportModalFlatId(flatId || selectedFlatId || params.flats[0]?.id || 1);
    setIsReportModalOpen(true);
  };

  // Search, Filter, Sort and View Mode States
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [financialFilter, setFinancialFilter] = useState<FinancialStatusFilter>('all');
  const [selectedFloorFilter, setSelectedFloorFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortType>('id_asc');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [tableColumnPreset, setTableColumnPreset] = useState<TableColumnPreset>('distribution');
  const [collapsedFloors, setCollapsedFloors] = useState<Set<string>>(new Set());
  const [editingUnitPriceFlatId, setEditingUnitPriceFlatId] = useState<number | null>(null);
  const [schematicDetailMode, setSchematicDetailMode] = useState<'financial' | 'architectural'>('architectural');
  const [pendingFloorAction, setPendingFloorAction] = useState<'equalize' | 'auto' | 'owners' | null>(null);
  const schematicRef = useRef<HTMLDivElement>(null);

  const toggleFloorCollapse = (floorKey: string) => {
    setCollapsedFloors((prev) => {
      const next = new Set(prev);
      if (next.has(floorKey)) next.delete(floorKey);
      else next.add(floorKey);
      return next;
    });
  };

  // States to toggle sections on the unified single screen
  const [isStagesOpen, setIsStagesOpen] = useState(false);
  const [isSerefiyeOpen, setIsSerefiyeOpen] = useState(false);
  const [isOwnersGridOpen, setIsOwnersGridOpen] = useState(true);
  const [isBulkControlOpen, setIsBulkControlOpen] = useState(false);
  const [financialStabilityNotice, setFinancialStabilityNotice] = useState(true);

  // Stage 4: Landowner Registry Overview & Scenario Panel States
  const [isLandownerPanelOpen, setIsLandownerPanelOpen] = useState(true);
  const [isScenarioPanelOpen, setIsScenarioPanelOpen] = useState(false);
  const [allocationNotice, setAllocationNotice] = useState<string | null>(null);

  const updateParam = <K extends keyof ProjectParams>(key: K, value: ProjectParams[K]) => {
    onChangeParams({
      ...params,
      [key]: value,
    });
  };

  // Zemin + bodrum eklentili tek bağımsız bölüm (hasBasementAnnex) artık tek satırda tutulur;
  // yalnızca eski projelerde ayrı basement_shop satırı varsa eşleştirilir.
  const getConnectedShopUnitIds = (flatId: number): number[] => {
    const targetFlat = params.flats.find((f) => f.id === flatId);
    if (targetFlat?.hasBasementAnnex) return [flatId];
    if (params.shopLocation !== 'both' || !params.hasGroundFloorShop) return [flatId];
    const groundShops = params.flats.filter((flat) => flat.flatType === 'shop').sort((a, b) => a.id - b.id);
    const basementShops = params.flats.filter((flat) => flat.flatType === 'basement_shop').sort((a, b) => a.id - b.id);
    if (basementShops.length === 0) return [flatId];
    const groundIndex = groundShops.findIndex((flat) => flat.id === flatId);
    const basementIndex = basementShops.findIndex((flat) => flat.id === flatId);
    const pairIndex = groundIndex >= 0 ? groundIndex : basementIndex;
    if (pairIndex < 0 || !groundShops[pairIndex] || !basementShops[pairIndex]) return [flatId];
    return [groundShops[pairIndex].id, basementShops[pairIndex].id];
  };

  const handleFlatChange = (idx: number, fieldOrUpdates: keyof FlatItem | Partial<FlatItem>, val?: any) => {
    const floorCount = Math.max(1, params.floorCount || 1);
    const activeFlat = params.flats[idx];
    const activeFlatId = activeFlat?.id;

    // 1. Tek tabloda malik adı veya TC düzenlendiğinde ownerId bağını koparmadan doğrudan malik kaydıyla senkron güncelle
    if (typeof fieldOrUpdates === 'string' && (fieldOrUpdates === 'name' || fieldOrUpdates === 'tc') && activeFlatId !== undefined) {
      const syncedOwnerEdit = updateUnifiedOwnerFieldOnFlat(
        params,
        activeFlatId,
        fieldOrUpdates,
        String(val ?? '')
      );
      onChangeParams({
        ...params,
        flats: syncedOwnerEdit.flats,
        landowners: syncedOwnerEdit.landowners,
      });
      if (onCalculate) onCalculate();
      return;
    }

    // 2. Tek tabloda bağımsız bölüm arsa payı (landShareNumerator) değiştirildiğinde malik hisseleriyle merkezi senkronize et
    if (typeof fieldOrUpdates === 'string' && fieldOrUpdates === 'landShareNumerator' && activeFlatId !== undefined) {
      const syncedShareEdit = updateCentralFlatLandShare(params, activeFlatId, Number(val) || 0);
      onChangeParams({
        ...params,
        flats: syncedShareEdit.flats,
        landowners: syncedShareEdit.landowners,
      });
      if (onCalculate) onCalculate();
      return;
    }

    const linkedIds = new Set(activeFlatId === undefined ? [] : getConnectedShopUnitIds(activeFlatId));
    const changedKeys = typeof fieldOrUpdates === 'string' ? [fieldOrUpdates] : Object.keys(fieldOrUpdates);
    const mirrorOwnerIdentity = changedKeys.some((key) => ['ownerId', 'name', 'tc'].includes(key));
    const flatTypeChanged = changedKeys.includes('flatType');
    const rawUpdatedFlats = params.flats.map((flat, i) => {
      if (i === idx || (mirrorOwnerIdentity && linkedIds.has(flat.id))) {
        const merged: FlatItem =
          typeof fieldOrUpdates === 'string'
            ? { ...flat, [fieldOrUpdates]: val }
            : { ...flat, ...fieldOrUpdates };

        // KURAL 1: Mansart sadece en üst katta olur; ancak kullanıcı bölüm tipini başka bir tipe çevirdiyse o yeni tipi ezme
        if (merged.flatType === 'mansard') {
          merged.floorNumber = floorCount;
          if (!merged.description || merged.description.includes('Kat')) {
            merged.description = `En Üst Kat (${floorCount}. Kat) Mansart - Ayrı Bağımsız Bölüm`;
          }
        } else if (
          !flatTypeChanged &&
          merged.floorNumber !== undefined &&
          merged.floorNumber < floorCount &&
          flat.flatType === 'mansard'
        ) {
          merged.flatType = 'standard';
        }

        return merged;
      }
      return flat;
    });
    const updatedFlats =
      mirrorOwnerIdentity || flatTypeChanged
        ? enforceSingleGrantPerOwnerOnFlats(rawUpdatedFlats, params.landowners, params.contractorFlatIds, params)
        : rawUpdatedFlats;
    onChangeParams({
      ...params,
      flats: updatedFlats,
    });
    if (onCalculate) onCalculate();
  };

  const handleFlatTypeSelectChange = (
    idx: number,
    flat: FlatItem | FlatCalcResult,
    selectedValue: FlatTypeSelectValue
  ) => {
    handleFlatChange(idx, buildFlatTypeTransitionUpdate(flat, selectedValue, params));
  };

  // KURAL: 1 katta N daire varsa aksi belirtilmemişse o kat alanı eşit olarak kattaki daire sayısına bölünerek bulunur
  const handleDistributeFloorAreasEqually = () => {
    const floorCount = Math.max(1, params.floorCount || 1);
    const flatsPerFloor = Math.max(1, params.flatsPerFloor || 2);
    const hasShop = !!params.hasGroundFloorShop;
    const shopCount = hasShop ? Math.max(1, params.shopCount || 1) : 0;

    // Aktif taban alanı ve çıkmalı üst kat alanı
    const footprintCalc = calculateFootprint(params.footprintInputMode, params);
    const baseArea = footprintCalc.area;
    const cantileverInfo = calculateCantileverDetails(params, baseArea, footprintCalc);
    const upperFloorArea = cantileverInfo.upperFloorArea;
    const roofType = params.roofType || 'gable';
    const isMansard = roofType === 'mansard';
    const isDuplex = roofType === 'duplex';
    const roofAtticArea = isDuplex
      ? Math.round(upperFloorArea * 0.65 * 100) / 100
      : isMansard
      ? Math.round(upperFloorArea * 0.70 * 100) / 100
      : 0;

    const mansardFlats = params.flats.filter((f) => f.flatType === 'mansard');
    const mansardCount = mansardFlats.length > 0 ? mansardFlats.length : (params.mansardFlatCount || flatsPerFloor);
    const mansardAreaShare = mansardCount > 0 && roofAtticArea > 0
      ? parseFloat((roofAtticArea / mansardCount).toFixed(2))
      : parseFloat(((upperFloorArea * 0.70) / Math.max(1, flatsPerFloor)).toFixed(2));

    const shopGroundAvg =
      shopCount > 0
        ? params.shopArea && params.shopArea > 0
          ? parseFloat(params.shopArea.toFixed(2))
          : parseFloat((baseArea / shopCount).toFixed(2))
        : 0;
    const upperFlatAvg = parseFloat((upperFloorArea / flatsPerFloor).toFixed(2));
    const groundResFlatAvg = parseFloat((baseArea / flatsPerFloor).toFixed(2));

    const updatedFlats = params.flats.map((flat, idx) => {
      let targetFloor = flat.floorNumber;
      if (flat.flatType === 'mansard') {
        targetFloor = floorCount; // Kural: Mansart sadece en üst katta olur
      } else if (flat.flatType === 'shop') {
        targetFloor = 0;
      } else if (flat.flatType === 'basement_shop') {
        targetFloor = -1;
      } else if (targetFloor === undefined) {
        const resIdx = hasShop ? Math.max(0, idx - shopCount) : idx;
        targetFloor = 1 + Math.floor(resIdx / flatsPerFloor);
      }

      let equalArea = upperFlatAvg;
      if (flat.flatType === 'shop') {
        if (flat.hasBasementAnnex) {
          const annexVal =
            flat.basementAnnexArea && flat.basementAnnexArea > 0
              ? flat.basementAnnexArea
              : params.shopBasementAnnexArea && params.shopBasementAnnexArea > 0
              ? params.shopBasementAnnexArea
              : Math.round(shopGroundAvg * 0.5);
          equalArea = parseFloat((shopGroundAvg + annexVal).toFixed(2));
        } else {
          equalArea = shopGroundAvg;
        }
      } else if (flat.flatType === 'basement_shop') {
        equalArea = parseFloat((baseArea / Math.max(1, params.basementShopCount || 1)).toFixed(2));
      } else if (flat.flatType === 'mansard') {
        equalArea = mansardAreaShare;
      } else if (targetFloor === 1 && !hasShop) {
        equalArea = groundResFlatAvg;
      } else {
        equalArea = upperFlatAvg;
      }

      return {
        ...flat,
        floorNumber: targetFloor,
        area: equalArea,
      };
    });

    const denom = normalizeLandShareDenominator(params.totalLandShareDenominator);
    const weightedShares = calculateWeightedLandShares(updatedFlats, {
      denominator: denom,
      shopCoefficient: params.shopLandShareCoefficient,
    });
    const shareBalancedFlats = updatedFlats.map((flat) => {
      const entry = weightedShares.byUnitId.get(flat.id);
      return {
        ...flat,
        landShareNumerator: entry ? entry.numerator : 0,
        landShareDenominator: denom,
      };
    });
    const syncedShares = recalculateCentralLandSharesFromFlats({
      flats: shareBalancedFlats,
      landowners: params.landowners,
      contractorFlatIds: params.contractorFlatIds,
      totalLandShareDenominator: denom,
    });

    onChangeParams({
      ...params,
      flats: syncedShares.flats,
      landowners: syncedShares.landowners,
    });
    if (onCalculate) onCalculate();
  };

  const handleTransferGrantToFlat = (flatId: number) => {
    const patch = transferOwnerGrantToFlat(params, flatId);
    onChangeParams({
      ...params,
      ...patch,
    });
    setAllocationNotice(`6306 Kentsel Dönüşüm tek hibe hakkı Bölüm No ${flatId} üzerine taşındı (1 Malik = En Fazla 1 Hibe).`);
    if (onCalculate) onCalculate();
  };

  const handleTransferCreditToFlat = (flatId: number) => {
    const patch = transferOwnerCreditToFlat(params, flatId);
    onChangeParams({
      ...params,
      ...patch,
    });
    setAllocationNotice(`6306 Kentsel Dönüşüm tek kredi hakkı Bölüm No ${flatId} üzerine taşındı (1 Malik = En Fazla 1 Kredi).`);
    if (onCalculate) onCalculate();
  };

  const handleLandownerCountAndDistribute = (nextCount: number, forceRedistribute = false) => {
    const synced = syncLandownersAndDistributeFlats(
      {
        ...params,
        landownerCount: nextCount,
      },
      { forceAutoDistribute: forceRedistribute }
    );
    onChangeParams({
      ...params,
      landownerCount: synced.landownerCount,
      ownerDistributionMode: synced.ownerDistributionMode,
      landowners: synced.landowners,
      flats: synced.flats,
    });
    setAllocationNotice(
      `Toplam ${nextCount} malik için bağımsız bölümler dağıtıldı ve 6306 tek hibe/kredi kuralı (1 Malik = 1 Bölüm) uygulandı.`
    );
    if (onCalculate) onCalculate();
  };

  const handleToggleFlatGrant = (idx: number, enable: boolean) => {
    const targetFlat = params.flats[idx];
    if (enable && targetFlat) {
      const patch = transferOwnerGrantToFlat(params, targetFlat.id);
      onChangeParams({
        ...params,
        ...patch,
      });
      if (onCalculate) onCalculate();
      return;
    }
    const updatedFlats = params.flats.map((flat, i) => {
      if (i === idx) {
        return {
          ...flat,
          useGrant: enable,
          useTransformationCredit: enable || !!flat.useCredit,
        };
      }
      return flat;
    });
    onChangeParams({
      ...params,
      flats: updatedFlats,
    });
    if (onCalculate) onCalculate();
  };

  const handleToggleFlatCredit = (idx: number, enable: boolean) => {
    const targetFlat = params.flats[idx];
    if (enable && targetFlat) {
      const patch = transferOwnerCreditToFlat(params, targetFlat.id);
      onChangeParams({
        ...params,
        ...patch,
      });
      if (onCalculate) onCalculate();
      return;
    }
    const updatedFlats = params.flats.map((flat, i) => {
      if (i === idx) {
        const currentGrant = flat.useGrant !== undefined ? flat.useGrant : !!flat.useTransformationCredit;
        return {
          ...flat,
          useCredit: enable,
          useTransformationCredit: currentGrant || enable,
        };
      }
      return flat;
    });
    onChangeParams({
      ...params,
      flats: updatedFlats,
    });
    if (onCalculate) onCalculate();
  };

  // Auto-Presets for Serefiye
  const handleApplyAutoSerefiye = (preset: 'standard' | 'luxury' | 'reset') => {
    const floorCount = Math.max(1, params.floorCount || 1);
    const flatsPerFloor = Math.max(1, params.flatsPerFloor || 2);

    const updatedFlats = params.flats.map((flat, idx) => {
      if (preset === 'reset') {
        return { ...flat, serefiyeMultiplier: 1.0 };
      }

      const floor = flat.flatType === 'mansard'
        ? floorCount
        : (flat.floorNumber !== undefined
            ? flat.floorNumber
            : (params.hasGroundFloorShop
                ? (idx < (params.shopCount || 1) ? 0 : 1 + Math.floor((idx - (params.shopCount || 1)) / flatsPerFloor))
                : 1 + Math.floor(idx / flatsPerFloor)));
      let mult = 1.0;

      if (preset === 'standard') {
        if (flat.flatType === 'duplex') mult = 1.18;
        else if (flat.flatType === 'mansard') mult = 1.08;
        else if (floor === 0) mult = 0.92; // Zemin
        else if (floor === 1) mult = 0.98; // 1. Kat
        else if (floor >= floorCount - 1) mult = 1.10; // En Üst Kat
        else mult = 1.02; // Ara Katlar

        // Cephe Yön Bonusu
        if (flat.facade === 'guney' || flat.facade === 'guney_bati' || flat.facade === 'guney_dogu' || flat.facade === 'on') {
          mult += 0.03;
        } else if (flat.facade === 'kuzey' || flat.facade === 'arka') {
          mult -= 0.03;
        }
      } else if (preset === 'luxury') {
        if (flat.flatType === 'duplex') mult = 1.25;
        else if (flat.flatType === 'mansard') mult = 1.12;
        else if (floor === 0) mult = 0.88;
        else if (floor === 1) mult = 0.95;
        else if (floor >= floorCount - 1) mult = 1.18;
        else mult = 1.05;

        if (flat.facade === 'guney' || flat.facade === 'guney_bati' || flat.facade === 'on') {
          mult += 0.04;
        }
      }

      return {
        ...flat,
        floorNumber: floor,
        serefiyeMultiplier: parseFloat(mult.toFixed(2)),
      };
    });

    onChangeParams({
      ...params,
      enableSerefiye: preset !== 'reset',
      flats: updatedFlats,
    });
    if (onCalculate) onCalculate();
  };

  // Auto-Presets for Land Shares (Merkezi Arsa Payı Motoru: Hem Daire Pay/Payda hem Malik Hisse % senkron güncellenir)
  const handleApplyAutoLandShare = (mode: 'proportional' | 'equal') => {
    const distributed = distributeCentralLandShares(
      params,
      mode === 'proportional' ? 'm2' : 'equal'
    );
    onChangeParams({
      ...params,
      enableLandShareBalancing: true,
      flats: distributed.flats,
      landowners: distributed.landowners,
    });
    setAllocationNotice(
      mode === 'proportional'
        ? 'Malik ve bağımsız bölüm arsa payları tek merkezden m² alanına orantılı olarak dağıtıldı.'
        : 'Malik ve bağımsız bölüm arsa payları tek merkezden malikler arası eşit hisse olarak dağıtıldı.'
    );
    if (onCalculate) onCalculate();
  };

  const toggleSelectFlat = (flatId: number) => {
    setSelectedFlatIds((prev) => {
      const next = new Set(prev);
      if (next.has(flatId)) {
        next.delete(flatId);
      } else {
        next.add(flatId);
      }
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (selectedFlatIds.size === filteredFlats.length && filteredFlats.length > 0) {
      setSelectedFlatIds(new Set());
    } else {
      setSelectedFlatIds(new Set(filteredFlats.map((f) => f.flat.id)));
    }
  };

  const toggleSelectFloor = (floorNumber?: number) => {
    const floorFlats = filteredFlats.filter((f) => f.flat.floorNumber === floorNumber);
    const floorFlatIds = floorFlats.map((f) => f.flat.id);
    const allSelected = floorFlatIds.length > 0 && floorFlatIds.every((id) => selectedFlatIds.has(id));

    setSelectedFlatIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        floorFlatIds.forEach((id) => next.delete(id));
      } else {
        floorFlatIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleApplyDownPaymentToTargets = (amount: number, targetIds?: Set<number>) => {
    const ids = targetIds || selectedFlatIds;
    const isTargetAll = !targetIds && selectedFlatIds.size === 0;

    const updatedFlats = params.flats.map((flat) => {
      const isContractor = params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare;
      if (isContractor) return flat;
      if (isTargetAll || ids.has(flat.id)) {
        return {
          ...flat,
          downPayment: Math.max(0, amount),
        };
      }
      return flat;
    });

    onChangeParams({ flats: updatedFlats });
    if (onCalculate) onCalculate();
  };

  const handleApplyPercentageDownPaymentToTargets = (percentage: number, targetIds?: Set<number>) => {
    const ids = targetIds || selectedFlatIds;
    const isTargetAll = !targetIds && selectedFlatIds.size === 0;

    const updatedFlats = params.flats.map((flat) => {
      const isContractor = params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare;
      if (isContractor) return flat;
      if (isTargetAll || ids.has(flat.id)) {
        const found = mergedFlats.find((m) => m.flat.id === flat.id);
        const costBase = found?.calc?.grossPay || (flat.area * (results.grossCostPerSqM || 35000));
        const downPaymentVal = Math.round(costBase * (percentage / 100));
        return {
          ...flat,
          downPayment: Math.max(0, downPaymentVal),
        };
      }
      return flat;
    });

    onChangeParams({ flats: updatedFlats });
    if (onCalculate) onCalculate();
  };

  const handleToggleGrantTargets = (enable: boolean, targetIds?: Set<number>) => {
    const ids = targetIds || selectedFlatIds;
    const isTargetAll = !targetIds && selectedFlatIds.size === 0;

    const rawUpdatedFlats = params.flats.map((flat) => {
      const isContractor = params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare;
      if (isContractor) return flat;
      if (isTargetAll || ids.has(flat.id)) {
        return {
          ...flat,
          useGrant: enable,
          useTransformationCredit: enable || !!flat.useCredit,
        };
      }
      return flat;
    });
    const updatedFlats = enforceSingleGrantPerOwnerOnFlats(
      rawUpdatedFlats,
      params.landowners,
      params.contractorFlatIds,
      params
    );

    onChangeParams({ flats: updatedFlats });
    if (onCalculate) onCalculate();
  };

  const handleToggleCreditTargets = (enable: boolean, targetIds?: Set<number>) => {
    const ids = targetIds || selectedFlatIds;
    const isTargetAll = !targetIds && selectedFlatIds.size === 0;

    const rawUpdatedFlats = params.flats.map((flat) => {
      const isContractor = params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare;
      if (isContractor) return flat;
      if (isTargetAll || ids.has(flat.id)) {
        const currentGrant = flat.useGrant !== undefined ? flat.useGrant : !!flat.useTransformationCredit;
        return {
          ...flat,
          useCredit: enable,
          useTransformationCredit: currentGrant || enable,
        };
      }
      return flat;
    });
    const updatedFlats = enforceSingleGrantPerOwnerOnFlats(
      rawUpdatedFlats,
      params.landowners,
      params.contractorFlatIds,
      params
    );

    onChangeParams({ flats: updatedFlats });
    if (onCalculate) onCalculate();
  };

  const handleAdjustSerefiyeTargets = (deltaOrVal: number, isAbsolute = false, targetIds?: Set<number>) => {
    const ids = targetIds || selectedFlatIds;
    const isTargetAll = !targetIds && selectedFlatIds.size === 0;

    const updatedFlats = params.flats.map((flat) => {
      if (isTargetAll || ids.has(flat.id)) {
        const current = flat.serefiyeMultiplier || 1.0;
        const newVal = isAbsolute ? deltaOrVal : Math.max(0.5, Math.min(2.0, current + deltaOrVal));
        return {
          ...flat,
          serefiyeMultiplier: parseFloat(newVal.toFixed(2)),
        };
      }
      return flat;
    });

    onChangeParams({
      ...params,
      enableSerefiye: true,
      flats: updatedFlats,
    });
    if (onCalculate) onCalculate();
  };

  const handleApplyBulkDownPayment = () => {
    const updatedFlats = params.flats.map((flat) => {
      // Don't apply to contractor shares
      const isContractor = params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare;
      return {
        ...flat,
        downPayment: isContractor ? 0 : Math.max(0, bulkDownPayment),
      };
    });
    onChangeParams({
      ...params,
      flats: updatedFlats,
    });
    if (onCalculate) onCalculate();
  };

  const handleToggleAllGrant = (enable: boolean) => {
    const rawUpdatedFlats = params.flats.map((flat) => {
      const isContractor = params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare;
      return {
        ...flat,
        useGrant: isContractor ? false : enable,
        useTransformationCredit: isContractor ? false : (enable || !!flat.useCredit),
      };
    });
    const updatedFlats = enforceSingleGrantPerOwnerOnFlats(
      rawUpdatedFlats,
      params.landowners,
      params.contractorFlatIds,
      params
    );
    onChangeParams({
      ...params,
      flats: updatedFlats,
    });
    if (onCalculate) onCalculate();
  };

  const handleToggleAllCredit = (enable: boolean) => {
    const rawUpdatedFlats = params.flats.map((flat) => {
      const isContractor = params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare;
      const currentGrant = flat.useGrant !== undefined ? flat.useGrant : !!flat.useTransformationCredit;
      return {
        ...flat,
        useCredit: isContractor ? false : enable,
        useTransformationCredit: isContractor ? false : (currentGrant || enable),
      };
    });
    const updatedFlats = enforceSingleGrantPerOwnerOnFlats(
      rawUpdatedFlats,
      params.landowners,
      params.contractorFlatIds,
      params
    );
    onChangeParams({
      ...params,
      flats: updatedFlats,
    });
    if (onCalculate) onCalculate();
  };

  // Konut (Daire) Özel Toggle'ları
  const handleToggleFlatsGrant = (enable: boolean) => {
    const rawUpdatedFlats = params.flats.map((flat) => {
      const isContractor = params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare;
      if (flat.flatType === 'shop' || flat.flatType === 'basement_shop' || isContractor) return flat;
      return {
        ...flat,
        useGrant: enable,
        useTransformationCredit: enable || !!flat.useCredit,
      };
    });
    const updatedFlats = enforceSingleGrantPerOwnerOnFlats(
      rawUpdatedFlats,
      params.landowners,
      params.contractorFlatIds,
      params
    );
    onChangeParams({ flats: updatedFlats });
    if (onCalculate) onCalculate();
  };

  const handleToggleFlatsCredit = (enable: boolean) => {
    const rawUpdatedFlats = params.flats.map((flat) => {
      const isContractor = params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare;
      if (flat.flatType === 'shop' || flat.flatType === 'basement_shop' || isContractor) return flat;
      const currentGrant = flat.useGrant !== undefined ? flat.useGrant : !!flat.useTransformationCredit;
      return {
        ...flat,
        useCredit: enable,
        useTransformationCredit: currentGrant || enable,
      };
    });
    const updatedFlats = enforceSingleGrantPerOwnerOnFlats(
      rawUpdatedFlats,
      params.landowners,
      params.contractorFlatIds,
      params
    );
    onChangeParams({ flats: updatedFlats });
    if (onCalculate) onCalculate();
  };

  // Dükkan (Ticari) Özel Toggle'ları
  const handleToggleShopsGrant = (enable: boolean) => {
    const rawUpdatedFlats = params.flats.map((flat) => {
      const isContractor = params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare;
      if ((flat.flatType !== 'shop' && flat.flatType !== 'basement_shop') || isContractor) return flat;
      return {
        ...flat,
        useGrant: enable,
        useTransformationCredit: enable || !!flat.useCredit,
      };
    });
    const updatedFlats = enforceSingleGrantPerOwnerOnFlats(
      rawUpdatedFlats,
      params.landowners,
      params.contractorFlatIds,
      params
    );
    onChangeParams({ flats: updatedFlats });
    if (onCalculate) onCalculate();
  };

  const handleToggleShopsCredit = (enable: boolean) => {
    const rawUpdatedFlats = params.flats.map((flat) => {
      const isContractor = params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare;
      if ((flat.flatType !== 'shop' && flat.flatType !== 'basement_shop') || isContractor) return flat;
      const currentGrant = flat.useGrant !== undefined ? flat.useGrant : !!flat.useTransformationCredit;
      return {
        ...flat,
        useCredit: enable,
        useTransformationCredit: currentGrant || enable,
      };
    });
    const updatedFlats = enforceSingleGrantPerOwnerOnFlats(
      rawUpdatedFlats,
      params.landowners,
      params.contractorFlatIds,
      params
    );
    onChangeParams({ flats: updatedFlats });
    if (onCalculate) onCalculate();
  };

  // Hak Sahipleri Brüt m² Canlı Denetim ve Uyarı Motoru
  const areaAudit = useMemo(() => {
    const totalFlatsArea = params.flats.reduce((sum, f) => sum + (Number(f.area) || 0), 0);
    const totalConstructionArea = results.totalArea || 0;
    const averageFlatArea = params.flats.length > 0 ? totalFlatsArea / params.flats.length : 0;
    const commonArea = Math.max(0, totalConstructionArea - totalFlatsArea);
    const commonAreaRatio = totalConstructionArea > 0 ? (commonArea / totalConstructionArea) * 100 : 0;
    const zeroOrMissingFlats = params.flats.filter((f) => !f.area || Number(f.area) <= 0 || isNaN(Number(f.area)));
    const isOverTotal = totalFlatsArea > totalConstructionArea && totalConstructionArea > 0;
    const difference = totalConstructionArea - totalFlatsArea;
    const isHealthy = !isOverTotal && zeroOrMissingFlats.length === 0 && (totalConstructionArea === 0 || (commonAreaRatio >= 5 && commonAreaRatio <= 45));

    return {
      totalFlatsArea,
      totalConstructionArea,
      averageFlatArea,
      commonArea,
      commonAreaRatio,
      zeroOrMissingFlats,
      isOverTotal,
      isHealthy,
      difference,
    };
  }, [params.flats, results.totalArea]);

  // Otomatik Metraj Dengeleme Fonksiyonu
  const handleAutoBalanceAreas = () => {
    if (params.flats.length === 0) return;
    const targetUsableTotal = results.totalArea > 0 ? results.totalArea * 0.78 : (params.flats.length * 100);
    const avgArea = Math.max(30, Math.round((targetUsableTotal / params.flats.length) * 10) / 10);
    const hasMissingAreas = params.flats.some((f) => !f.area || Number(f.area) <= 0);
    const currentTotalArea = params.flats.reduce((s, f) => s + Math.max(0, Number(f.area) || 0), 0);

    const updatedFlats = params.flats.map((flat) => {
      const currentArea = Number(flat.area) || 0;
      if (hasMissingAreas) {
        return {
          ...flat,
          area: currentArea > 0 ? currentArea : ((flat.flatType === 'shop' || flat.flatType === 'basement_shop') ? Math.round(avgArea * 0.8) : avgArea),
        };
      }
      if (areaAudit.isOverTotal && currentTotalArea > 0) {
        const scaled = Math.max(10, Math.round(((currentArea / currentTotalArea) * targetUsableTotal) * 10) / 10);
        return {
          ...flat,
          area: scaled,
        };
      }
      return flat;
    });

    onChangeParams({
      ...params,
      flats: updatedFlats,
    });
    if (onCalculate) onCalculate();
  };

  const stageTotal =
    (params.stage1Pay || 0) +
    (params.stage2Pay || 0) +
    (params.stage3Pay || 0) +
    (params.stage4Pay || 0) +
    (params.stage5Pay || 0);
  const isStageValid = Math.abs(stageTotal - 100) < 0.1;

  // Global Owners calculation summaries
  const totalArea = results.totalArea || 0;
  const ownerFlats = results.flatResults?.filter((f) => !f.isContractorShare) || [];
  const contractorFlats = results.flatResults?.filter((f) => f.isContractorShare) || [];

  const totalDownPayments = ownerFlats.reduce((sum, f) => sum + (f.downPayment || 0), 0);
  const totalStateSupport = ownerFlats.reduce((sum, f) => sum + (f.usedGrant || 0) + (f.usedCredit || 0), 0);
  const totalOwnerDebt = ownerFlats.reduce((sum, f) => sum + (f.grossPay || 0), 0);
  const totalRemainingDebt = ownerFlats.reduce((sum, f) => sum + (f.netRemainingDebt || 0), 0);

  const landowners = useMemo(
    () => getValidRegisteredLandowners(params.landowners),
    [params.landowners]
  );
  const defaultShareDenominator = params.totalLandShareDenominator || 1000;

  const effectiveLandownerShares = useMemo(
    () => resolveEffectiveLandownerShares(landowners, defaultShareDenominator),
    [landowners, defaultShareDenominator]
  );

  const getOwnerSharePercent = (owner: LandownerItem): number =>
    effectiveLandownerShares.sharePercentByOwnerId.get(owner.id) ??
    resolveLandownerSharePercent(owner, defaultShareDenominator);

  const formatSharePercentLabel = (pct: number): string =>
    formatOwnerSharePercentDisplay(pct);

  // Stage 7: Comprehensive Share & Allocation Audit
  const shareAudit = useMemo(() => {
    const flats = params.flats || [];
    const flatResMap = new Map((results.flatResults || []).map((fr) => [fr.id, fr]));
    const validOwnerIds = new Set(landowners.map((o) => o.id));

    let ownerUnitsCount = 0;
    let contractorUnitsCount = 0;
    let ownerArea = 0;
    let contractorArea = 0;
    let ownerEstimatedVal = 0;
    let contractorEstimatedVal = 0;
    const unassignedFlatsList: FlatItem[] = [];

    flats.forEach((f) => {
      const isContractor = !!(params.contractorFlatIds?.includes(f.id) || f.isContractorShare);
      const calc = flatResMap.get(f.id);
      const areaVal = f.area || 0;
      const estVal = f.customMarketPrice || f.salePrice || calc?.serefiyeAdjustedCost || calc?.grossPay || (areaVal * (results.grossCostPerSqM || 0));

      if (isContractor) {
        contractorUnitsCount++;
        contractorArea += areaVal;
        contractorEstimatedVal += estVal;
      } else {
        ownerUnitsCount++;
        ownerArea += areaVal;
        ownerEstimatedVal += estVal;
        const hasValidOwner = Boolean(f.ownerId && validOwnerIds.has(f.ownerId));
        if (
          (landowners.length > 0 && !hasValidOwner) ||
          isExplicitlyUnassignedFlat(f, params.contractorFlatIds)
        ) {
          unassignedFlatsList.push(f);
        }
      }
    });

    const totalAllocatedArea = ownerArea + contractorArea;
    const actualOwnerSharePct = totalAllocatedArea > 0 ? Math.round((ownerArea / totalAllocatedArea) * 1000) / 10 : 100;
    const actualContractorSharePct = totalAllocatedArea > 0 ? Math.round((contractorArea / totalAllocatedArea) * 1000) / 10 : 0;

    const totalLandownerSharePct = effectiveLandownerShares.totalSharePercent;
    const hasLandowners = landowners.length > 0;
    const shareTotalMismatch = effectiveLandownerShares.hasShareMismatch;
    const targetContractorRate = params.projectModel === 'contractorShare' ? (params.contractorShareRate ?? 50) : 0;
    const contractorTargetDeviation = params.projectModel === 'contractorShare'
      ? Math.round((actualContractorSharePct - targetContractorRate) * 10) / 10
      : 0;

    return {
      totalUnits: flats.length,
      ownerUnitsCount,
      contractorUnitsCount,
      ownerArea,
      contractorArea,
      totalAllocatedArea,
      ownerEstimatedVal,
      contractorEstimatedVal,
      actualOwnerSharePct,
      actualContractorSharePct,
      unassignedFlatsList,
      unassignedCount: unassignedFlatsList.length,
      totalLandownerSharePct,
      hasLandowners,
      shareTotalMismatch,
      targetContractorRate,
      contractorTargetDeviation,
    };
  }, [params.flats, params.contractorFlatIds, params.projectModel, params.contractorShareRate, results.flatResults, results.grossCostPerSqM, landowners, effectiveLandownerShares]);

  // Read-only scenario projections for Kat Karşılığı comparison (does not modify calculatorEngine)
  const scenarioRows = useMemo(() => {
    const presetRates = [40, 45, 50, 55, 60];
    const currentTarget = params.contractorShareRate ?? 50;
    const uniqueRates = Array.from(new Set([...presetRates, currentTarget])).sort((a, b) => a - b);
    const totalAreaForSplit = shareAudit.totalAllocatedArea || results.totalArea || 0;
    const totalProjectVal = shareAudit.ownerEstimatedVal + shareAudit.contractorEstimatedVal || results.grandTotal || 0;

    return uniqueRates.map((rate) => {
      const ownerRate = 100 - rate;
      const projContractorArea = Math.round((totalAreaForSplit * rate) / 100);
      const projOwnerArea = Math.max(0, Math.round(totalAreaForSplit - projContractorArea));
      const projContractorUnits = Math.round((shareAudit.totalUnits * rate) / 100);
      const projOwnerUnits = Math.max(0, shareAudit.totalUnits - projContractorUnits);
      const projContractorValue = Math.round((totalProjectVal * rate) / 100);
      const costCoverageRatio = results.subTotalCost > 0 ? Math.round((projContractorValue / results.subTotalCost) * 100) : 0;
      return {
        rate,
        ownerRate,
        projContractorArea,
        projOwnerArea,
        projContractorUnits,
        projOwnerUnits,
        projContractorValue,
        costCoverageRatio,
        isCurrentTarget: Math.abs(rate - currentTarget) < 0.1,
      };
    });
  }, [params.contractorShareRate, shareAudit, results.totalArea, results.grandTotal, results.subTotalCost]);

  // Unique Unit Allocation Handler (Enforces: 1 unit -> max 1 Stage-4 registered landowner OR contractor OR unassigned)
  // Bağımsız bölümlerin brüt m² ağırlıklı arsa payları korunur; çoklu bölüm sahibi malikte arsa payları toplanır, tek malik kaydı kalır.
  const handleAssignFlatTarget = (flatId: number, targetValue: string) => {
    const linkedIds = new Set(getConnectedShopUnitIds(flatId));
    const currentIds = params.contractorFlatIds ? [...params.contractorFlatIds] : [];
    let nextContractorIds = currentIds;

    const syncWeightedSharesSummingByOwner = (candidateFlats: FlatItem[], contractorIds: number[]) => {
      const weighted = calculateWeightedLandShares(candidateFlats, {
        denominator: defaultShareDenominator,
        shopCoefficient: params.shopLandShareCoefficient,
      });
      const flatsWithWeightedShares = candidateFlats.map((f) => {
        const entry = weighted.byUnitId.get(f.id);
        return {
          ...f,
          landShareNumerator: entry ? entry.numerator : 0,
          landShareDenominator: defaultShareDenominator,
        };
      });
      return recalculateCentralLandSharesFromFlats({
        ...params,
        contractorFlatIds: contractorIds,
        flats: flatsWithWeightedShares,
        landowners,
        totalLandShareDenominator: defaultShareDenominator,
      });
    };

    if (targetValue === '__CONTRACTOR__') {
      nextContractorIds = [...new Set([...currentIds.filter((id) => !linkedIds.has(id)), ...linkedIds])];
      const rawNextFlats = params.flats.map((f) =>
        linkedIds.has(f.id)
          ? {
              ...f,
              isContractorShare: true,
              ownerId: undefined,
              name: 'Müteahhit',
              tc: '',
            }
          : f
      );
      const syncedShares = syncWeightedSharesSummingByOwner(rawNextFlats, nextContractorIds);
      onChangeParams({
        ...params,
        contractorFlatIds: nextContractorIds,
        flats: syncedShares.flats,
        landowners: syncedShares.landowners,
      });
      if (onCalculate) onCalculate();
      return;
    }

    // Remove from contractor list if assigned to owner or unassigned
    nextContractorIds = currentIds.filter((id) => !linkedIds.has(id));

    if (!targetValue) {
      const rawNextFlats = params.flats.map((f) =>
        linkedIds.has(f.id)
          ? {
              ...f,
              isContractorShare: false,
              ownerId: undefined,
              name: 'Atanmamış',
              tc: '',
            }
          : f
      );
      const syncedShares = syncWeightedSharesSummingByOwner(rawNextFlats, nextContractorIds);
      onChangeParams({
        ...params,
        contractorFlatIds: nextContractorIds,
        flats: syncedShares.flats,
        landowners: syncedShares.landowners,
      });
      if (onCalculate) onCalculate();
      return;
    }

    const targetOwner = landowners.find((o) => o.id === targetValue);
    if (!targetOwner) return;

    const rawNextFlats = params.flats.map((f) =>
      linkedIds.has(f.id)
        ? {
            ...f,
            isContractorShare: false,
            ownerId: targetOwner.id,
            name: formatLandownerDisplayName(targetOwner),
            tc: (targetOwner.tcOrTaxNo || '').trim(),
          }
        : f
    );
    const enforcedFlats = enforceSingleGrantPerOwnerOnFlats(
      rawNextFlats,
      landowners,
      nextContractorIds,
      params
    );
    const syncedShares = syncWeightedSharesSummingByOwner(enforcedFlats, nextContractorIds);

    onChangeParams({
      ...params,
      ownerDistributionMode: 'manual',
      contractorFlatIds: nextContractorIds,
      flats: syncedShares.flats,
      landowners: syncedShares.landowners,
    });
    if (onCalculate) onCalculate();
  };

  // Normalize landowner share percentages to total 100% and sync with flats
  const handleNormalizeLandownerShares = () => {
    const normalizedOwners = normalizeLandownerSharesTo100(
      landowners,
      defaultShareDenominator,
      'proportional'
    );
    const synced = syncFlatLandSharesFromLandowners(
      {
        flats: params.flats,
        contractorFlatIds: params.contractorFlatIds,
        totalLandShareDenominator: defaultShareDenominator,
      },
      normalizedOwners
    );
    onChangeParams({
      ...params,
      flats: synced.flats,
      landowners: synced.landowners,
    });
    setAllocationNotice('Malik ve bağımsız bölüm arsa payları toplam %100 olacak şekilde tek merkezden dengelendi.');
  };

  // Distribute landowner & flat shares proportionally to their assigned unit areas (m²)
  const handleDistributeLandownerSharesByAssignedArea = () => {
    const distributed = distributeCentralLandShares(params, 'm2');
    onChangeParams({
      ...params,
      flats: distributed.flats,
      landowners: distributed.landowners,
    });
    setAllocationNotice('Malik ve bağımsız bölüm arsa payları m² büyüklüğüne göre tek merkezden orantılı dağıtıldı.');
    if (onCalculate) onCalculate();
  };

  // Distribute landowner & flat shares equally across all registered owners
  const handleDistributeLandownerSharesEqually = () => {
    const distributed = distributeCentralLandShares(params, 'equal');
    onChangeParams({
      ...params,
      flats: distributed.flats,
      landowners: distributed.landowners,
    });
    setAllocationNotice(`${distributed.landowners.length} malike eşit arsa payı dağıtıldı ve bağımsız bölümlerle eşitlendi.`);
    if (onCalculate) onCalculate();
  };

  // Inline update for a single landowner field (sharePercent, existingUnitInfo, specialAgreement, etc.)
  const handleInlineUpdateLandowner = (ownerId: string, partial: Partial<LandownerItem>) => {
    if (partial.sharePercent !== undefined) {
      const synced = updateCentralOwnerSharePercent(params, ownerId, partial.sharePercent);
      const nextOwners = synced.landowners.map((o) => (o.id === ownerId ? { ...o, ...partial, sharePercent: o.sharePercent } : o));
      onChangeParams({
        ...params,
        flats: synced.flats,
        landowners: nextOwners,
      });
      if (onCalculate) onCalculate();
      return;
    }

    const nextOwners = landowners.map((o) => (o.id === ownerId ? { ...o, ...partial } : o));
    const nextFlats = partial.name
      ? params.flats.map((f) => (f.ownerId === ownerId ? { ...f, name: partial.name! } : f))
      : params.flats;
    onChangeParams({
      ...params,
      landowners: nextOwners,
      flats: nextFlats,
    });
  };

  // Auto-assign contractor units to match a target percentage (clears ownerId on selected contractor units)
  const handleAutoAllocateByRate = (targetRate: number) => {
    const flats = params.flats || [];
    if (flats.length === 0) return;
    const targetArea = ((shareAudit.totalAllocatedArea || 0) * targetRate) / 100;
    const sortedForContractor = [...flats].sort((a, b) => {
      const floorDiff = (b.floorNumber ?? 0) - (a.floorNumber ?? 0);
      if (floorDiff !== 0) return floorDiff;
      return b.id - a.id;
    });

    const selectedContractorIds: number[] = [];
    let accArea = 0;
    for (const flat of sortedForContractor) {
      if (targetRate <= 0) break;
      const flatArea = flat.area || 0;
      const distBefore = Math.abs(accArea - targetArea);
      const distAfter = Math.abs(accArea + flatArea - targetArea);
      if (distAfter <= distBefore || selectedContractorIds.length === 0) {
        selectedContractorIds.push(flat.id);
        accArea += flatArea;
      }
      if (accArea >= targetArea) break;
    }

    const contractorSet = new Set(selectedContractorIds);
    const rawNextFlats = flats.map((f) => {
      const isCont = contractorSet.has(f.id);
      return {
        ...f,
        isContractorShare: isCont,
        ownerId: isCont ? undefined : f.ownerId,
      };
    });
    const synced = ensureUnifiedOwnersAndFlatsSync({
      ...params,
      contractorFlatIds: selectedContractorIds,
      flats: rawNextFlats,
    });

    onChangeParams({
      ...params,
      contractorShareRate: targetRate,
      contractorFlatIds: selectedContractorIds,
      flats: synced.flats,
      landowners: synced.landowners,
    });
    setAllocationNotice(`Hedef %${targetRate} oranı için ${selectedContractorIds.length} bağımsız bölüm Müteahhit Payına atandı.`);
    if (onCalculate) onCalculate();
  };

  // Floor distribution & schematic actions (consolidated from Stage 2 into Stage 4)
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
      ...params,
      baseBuildArea: baseArea,
      flatCount: totalFlats,
      flats: updatedFlats,
      contractorFlatIds: sanitizedContractorIds,
    });
    setAllocationNotice(
      `Tüm kat alanları (${upperFlatAvg} m²/daire) ve ${totalFlats} bağımsız bölümün kat dağılımı (manuel arsa payları korunarak) dengelendi.`
    );
    if (onCalculate) onCalculate();
  };

  const handleAssignAllToOwners = () => {
    const rawNextFlats = (params.flats || []).map((f) => ({
      ...f,
      isContractorShare: false,
    }));
    const synced = ensureUnifiedOwnersAndFlatsSync({
      ...params,
      contractorFlatIds: [],
      flats: rawNextFlats,
    });
    onChangeParams({
      ...params,
      contractorFlatIds: [],
      flats: synced.flats,
      landowners: synced.landowners,
      landownerCount: synced.landownerCount,
    });
    setAllocationNotice('Tüm bağımsız bölümler Arsa Maliklerine atandı ve merkezi hisse/hibe eşitlemesi güncellendi.');
    if (onCalculate) onCalculate();
  };

  const handleToggleSchematicShare = (flatId: number, isCurrentlyContractor: boolean) => {
    if (!isCurrentlyContractor) {
      handleAssignFlatTarget(flatId, '__CONTRACTOR__');
      return;
    }
    // Switching back from Contractor to Landowner: assign to the landowner with fewest units (or unassigned if none)
    if (landowners.length > 0) {
      const assignedCountByOwner = new Map<string, number>();
      landowners.forEach((o) => assignedCountByOwner.set(o.id, 0));
      (params.flats || []).forEach((f) => {
        if (!f.isContractorShare && !params.contractorFlatIds?.includes(f.id) && f.ownerId && assignedCountByOwner.has(f.ownerId)) {
          assignedCountByOwner.set(f.ownerId, (assignedCountByOwner.get(f.ownerId) || 0) + 1);
        }
      });
      const fallbackOwner = [...landowners].sort(
        (a, b) => (assignedCountByOwner.get(a.id) || 0) - (assignedCountByOwner.get(b.id) || 0)
      )[0];
      handleAssignFlatTarget(flatId, fallbackOwner ? fallbackOwner.id : '');
      return;
    }
    handleAssignFlatTarget(flatId, '');
  };

  const exportSchematic = async (format: 'png' | 'pdf') => {
    if (!schematicRef.current) return;
    try {
      const canvas = await renderElementToCanvas(schematicRef.current, {
        scale: 2,
        backgroundColor: '#f8fafc',
        useCORS: true,
        logging: false,
        windowWidth: schematicRef.current.scrollWidth,
        windowHeight: schematicRef.current.scrollHeight,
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
          format: [canvas.width, canvas.height],
        });
        pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
        pdf.save(`bina-sematik-cizimi-${params.projectName || 'proje'}.pdf`);
      }
    } catch (error) {
      console.error('Export error:', error);
    }
  };

  // Merged flats with calculation results and filter/sort logic
  const mergedFlats = useMemo(() => {
    return params.flats.map((flat, idx) => {
      const isContractor = !!(params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare);
      const calc = results.flatResults?.find((f) => f.id === flat.id);
      const linkedOwner = !isContractor
        ? (flat.ownerId
            ? landowners.find((o) => o.id === flat.ownerId)
            : landowners.find(
                (o) => o.name.trim().toLocaleLowerCase('tr-TR') === (flat.name || '').trim().toLocaleLowerCase('tr-TR')
              ))
        : undefined;
      const isUnassigned = !isContractor && isExplicitlyUnassignedFlat(flat, params.contractorFlatIds);
      return {
        flat,
        originalIndex: idx,
        calc,
        isContractor,
        linkedOwner,
        isUnassigned,
      };
    });
  }, [params.flats, params.contractorFlatIds, results.flatResults, landowners]);

  // All floors grouped from top to bottom (excluding common areas for schematic & floor dropdown)
  const groupedFloorsAll = useMemo(() => {
    const groups: Record<number, typeof mergedFlats> = {};
    mergedFlats.forEach((item) => {
      if (
        item.flat.flatType === 'shelter' ||
        item.flat.flatType === 'parking' ||
        item.flat.flatType === 'storage'
      ) {
        return;
      }
      const floor = item.flat.floorNumber ?? 0;
      if (!groups[floor]) groups[floor] = [];
      groups[floor].push(item);
    });
    return Object.entries(groups).sort((a, b) => Number(b[0]) - Number(a[0]));
  }, [mergedFlats]);

  const effectiveFloorFilter = groupedFloorsAll.some(([floor]) => floor === selectedFloorFilter)
    ? selectedFloorFilter
    : 'all';

  // Filtered & Sorted Flats
  const filteredFlats = useMemo(() => {
    let list = [...mergedFlats];

    // 0. Floor filter
    if (effectiveFloorFilter !== 'all') {
      list = list.filter((item) => String(item.flat.floorNumber ?? 0) === effectiveFloorFilter);
    }

    // 1. Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((item) => {
        const unitTitle = formatIndependentUnitTitle(item.flat).toLowerCase();
        const flatNo = `daire ${item.flat.id}`.toLowerCase();
        const shopNo = `dükkan ${item.flat.id}`.toLowerCase();
        const idStr = `${item.flat.id}`;
        const name = (item.flat.name || '').toLowerCase();
        const tc = (item.flat.tc || '').toLowerCase();
        const desc = (item.flat.description || '').toLowerCase();
        const ownerName = (item.linkedOwner?.name || '').toLowerCase();
        return (
          unitTitle.includes(q) ||
          flatNo.includes(q) ||
          shopNo.includes(q) ||
          idStr.includes(q) ||
          name.includes(q) ||
          tc.includes(q) ||
          desc.includes(q) ||
          ownerName.includes(q)
        );
      });
    }

    // 2. Category filter
    if (activeFilter === 'owners') {
      list = list.filter((item) => !item.isContractor);
    } else if (activeFilter === 'contractor') {
      list = list.filter((item) => item.isContractor);
    } else if (activeFilter === 'unassigned') {
      list = list.filter((item) => item.isUnassigned);
    } else if (activeFilter === 'shops') {
      list = list.filter((item) => item.flat.flatType === 'shop' || item.flat.flatType === 'basement_shop');
    } else if (activeFilter === 'withDebt') {
      list = list.filter((item) => !item.isContractor && (item.calc?.netRemainingDebt || 0) > 0);
    } else if (activeFilter === 'paid') {
      list = list.filter((item) => !item.isContractor && (item.calc?.netRemainingDebt || 0) <= 0);
    } else if (activeFilter === 'withCredit') {
      list = list.filter(
        (item) =>
          !item.isContractor &&
          ((item.calc?.usedCredit || 0) > 0 || (item.calc?.usedGrant || 0) > 0)
      );
    }

    // 2b. Financial status filter (composable with category filter)
    if (financialFilter === 'withDebt') {
      list = list.filter((item) => !item.isContractor && (item.calc?.netRemainingDebt || 0) > 0);
    } else if (financialFilter === 'paid') {
      list = list.filter((item) => !item.isContractor && (item.calc?.netRemainingDebt || 0) <= 0);
    } else if (financialFilter === 'withCredit') {
      list = list.filter(
        (item) =>
          !item.isContractor &&
          ((item.calc?.usedCredit || 0) > 0 || (item.calc?.usedGrant || 0) > 0)
      );
    }

    // 3. Sorting
    list.sort((a, b) => {
      switch (sortBy) {
        case 'id_asc':
          return (a.flat.floorNumber ?? 0) - (b.flat.floorNumber ?? 0) || a.flat.id - b.flat.id;
        case 'id_desc':
          return (b.flat.floorNumber ?? 0) - (a.flat.floorNumber ?? 0) || b.flat.id - a.flat.id;
        case 'name_asc':
          return (a.flat.name || '').localeCompare(b.flat.name || '', 'tr');
        case 'area_desc':
          return b.flat.area - a.flat.area;
        case 'area_asc':
          return a.flat.area - b.flat.area;
        case 'debt_desc':
          return (b.calc?.netRemainingDebt || 0) - (a.calc?.netRemainingDebt || 0);
        case 'debt_asc':
          return (a.calc?.netRemainingDebt || 0) - (b.calc?.netRemainingDebt || 0);
        default:
          return (a.flat.floorNumber ?? 0) - (b.flat.floorNumber ?? 0) || a.flat.id - b.flat.id;
      }
    });

    return list;
  }, [mergedFlats, effectiveFloorFilter, searchQuery, activeFilter, financialFilter, sortBy]);

  const visibleSchematicFloors = useMemo(() => {
    const filteredIds = new Set(filteredFlats.map((item) => item.flat.id));
    return groupedFloorsAll
      .filter(([floor]) => effectiveFloorFilter === 'all' || floor === effectiveFloorFilter)
      .map(([floor, items]) => [floor, items.filter((item) => filteredIds.has(item.flat.id))] as const)
      .filter(([, items]) => items.length > 0);
  }, [groupedFloorsAll, effectiveFloorFilter, filteredFlats]);

  // Per-floor live summary for table floor headers & schematic axis
  const floorSummariesMap = useMemo(() => {
    const map = new Map<
      string,
      {
        count: number;
        area: number;
        ownerCount: number;
        contractorCount: number;
        shopCount: number;
        landShareSum: number;
      }
    >();
    filteredFlats.forEach((item) => {
      const key = String(item.flat.floorNumber ?? 0);
      const prev = map.get(key) || {
        count: 0,
        area: 0,
        ownerCount: 0,
        contractorCount: 0,
        shopCount: 0,
        landShareSum: 0,
      };
      prev.count += 1;
      prev.area = Math.round((prev.area + (item.flat.area || 0)) * 100) / 100;
      if (item.isContractor) prev.contractorCount += 1;
      else prev.ownerCount += 1;
      if (item.flat.flatType === 'shop' || item.flat.flatType === 'basement_shop') prev.shopCount += 1;
      prev.landShareSum += item.flat.landShareNumerator || 0;
      map.set(key, prev);
    });
    return map;
  }, [filteredFlats]);

  // Dynamic metrics for filtered items + project-wide land share check
  const filteredMetrics = useMemo(() => {
    const count = filteredFlats.length;
    const totalFlatsCount = params.flats.length;
    const totalAreaFiltered = Math.round(
      filteredFlats.reduce((sum, item) => sum + (item.flat.area || 0), 0) * 100
    ) / 100;
    const totalDownPaymentFiltered = filteredFlats
      .filter((i) => !i.isContractor)
      .reduce((sum, item) => sum + (item.flat.downPayment || 0), 0);
    const totalGrantFiltered = filteredFlats
      .filter((i) => !i.isContractor)
      .reduce((sum, item) => sum + (item.calc?.usedGrant || 0), 0);
    const totalCreditFiltered = filteredFlats
      .filter((i) => !i.isContractor)
      .reduce((sum, item) => sum + (item.calc?.usedCredit || 0), 0);
    const totalGrossPayFiltered = filteredFlats.reduce(
      (sum, item) => sum + (item.calc?.grossPay || 0),
      0
    );
    const totalDebtFiltered = filteredFlats
      .filter((i) => !i.isContractor)
      .reduce((sum, item) => sum + (item.calc?.netRemainingDebt || 0), 0);
    const totalLandShareDiffFiltered = Math.round(
      filteredFlats
        .filter((i) => !i.isContractor)
        .reduce((sum, item) => sum + (item.calc?.landShareDifference || 0), 0) * 100
    ) / 100;
    const totalSupportFiltered = totalGrantFiltered + totalCreditFiltered;
    const totalLandShareFiltered = filteredFlats.reduce(
      (sum, item) => sum + (item.flat.landShareNumerator || 0),
      0
    );
    const allFlatsLandShareSum = params.flats.reduce(
      (sum, f) => sum + (f.landShareNumerator || 0),
      0
    );
    const targetDenominator = params.totalLandShareDenominator || 1000;
    const isLandShareBalanced =
      params.flats.length > 0 && Math.abs(allFlatsLandShareSum - targetDenominator) <= 1;
    const isFiltered = count !== totalFlatsCount;
    const ownerItems = filteredFlats.filter((f) => !f.isContractor);
    const contractorUnitsCount = filteredFlats.length - ownerItems.length;
    const uniqueOwnerKeys = new Set(
      ownerItems.map(
        (item) =>
          item.flat.ownerId ||
          item.linkedOwner?.id ||
          resolveCanonicalFlatOwnerIdentity(item.flat, params.landowners).ownerKey
      )
    );

    return {
      count,
      totalFlatsCount,
      isFiltered,
      ownerUnitsCount: ownerItems.length,
      contractorUnitsCount,
      uniqueOwnerCount: uniqueOwnerKeys.size,
      totalArea: totalAreaFiltered,
      totalDownPayment: totalDownPaymentFiltered,
      totalGrant: totalGrantFiltered,
      totalCredit: totalCreditFiltered,
      totalGrossPay: totalGrossPayFiltered,
      totalDebt: totalDebtFiltered,
      totalLandShareDiff: totalLandShareDiffFiltered,
      totalSupport: totalSupportFiltered,
      totalLandShareNumerator: totalLandShareFiltered,
      allFlatsLandShareSum,
      targetDenominator,
      isLandShareBalanced,
    };
  }, [filteredFlats, params.flats, params.totalLandShareDenominator, params.landowners, params.contractorFlatIds]);

  // CSV Export Handler (Hem 6306 Hibe hem 6306 Kredi hem de Merkezi Malik Hisse % ayrı sütunlarda dışa aktarılır)
  const handleExportCSV = () => {
    const headers = [
      'Bağımsız Bölüm',
      'Mülkiyet Durumu',
      'Kat No',
      'Cephe',
      'Bölüm Tipi',
      'Hak Sahibi Adı Soyadı',
      'TC Kimlik No',
      'Brüt Alan (m²)',
      'Şerefiye Çarpanı',
      'Tapu Arsa Payı (Pay/Payda)',
      'Bölüm Tapu Pay Oranı (%)',
      'Malik Toplam Tapu Hissesi (%)',
      'Şerefiyeli İnşaat Katkı Payı (TL)',
      'Arsa Payı Mahsuplaşma Farkı (TL)',
      'Ödenen Peşinat (TL)',
      '6306 Kentsel Dönüşüm Hibesi (TL)',
      '6306 Kentsel Dönüşüm Kredisi (TL)',
      'Kalan Net Borç (TL)',
      'Aylık Taksit / Aşama Tutarı (TL)',
    ];

    const rows = (results.flatResults || []).map((f) => {
      const isContractor = !!f.isContractorShare;
      const origFlat = params.flats.find((item) => item.id === f.id);
      const hasAnnex = Boolean(f.hasBasementAnnex || origFlat?.hasBasementAnnex);
      const flatType =
        (f.flatType as any) === 'duplex'
          ? 'Çatı Dubleksi'
          : (f.flatType as any) === 'mansard'
          ? 'Mansart'
          : (f.flatType as any) === 'shop'
          ? hasAnnex
            ? 'Zemin + Bodrum Eklentili Dükkan (Tek Bölüm)'
            : 'Zemin Dükkan'
          : (f.flatType as any) === 'basement_shop'
          ? 'Bodrum İşyeri'
          : (f.flatType as any) === 'basement_flat'
          ? 'Bodrum Daire'
          : 'Standart Daire';
      const facadeLabel = f.facade === 'guney' ? 'Güney' : f.facade === 'kuzey' ? 'Kuzey' : f.facade === 'dogu' ? 'Doğu' : f.facade === 'bati' ? 'Batı' : f.facade === 'on' ? 'Ön Cephe' : f.facade === 'arka' ? 'Arka Cephe' : 'Standart';
      const linkedOwner = !isContractor && f.ownerId ? landowners.find((o) => o.id === f.ownerId) : undefined;
      const ownerSharePct = linkedOwner ? getOwnerSharePercent(linkedOwner) : (f.landShareRatio || 0);
      const floorText =
        f.flatType === 'shop' && hasAnnex
          ? 'Zemin + Bodrum Eklenti'
          : f.floorNumber !== undefined
          ? f.floorNumber === 0
            ? 'Zemin'
            : f.floorNumber < 0
            ? `${Math.abs(f.floorNumber)}. Bodrum`
            : `${f.floorNumber}. Kat`
          : '-';
      return [
        `"${formatIndependentUnitTitle(f)}"`,
        isContractor ? '"Müteahhit Payı"' : '"Hak Sahibi"',
        `"${floorText}"`,
        `"${facadeLabel}"`,
        `"${flatType}"`,
        `"${(f.name || '').replace(/"/g, '""')}"`,
        `"${f.tc || '-'}"`,
        f.area,
        f.serefiyeMultiplier || 1.0,
        `"${f.landShareNumerator || 0}/${f.landShareDenominator || params.totalLandShareDenominator || 1000}"`,
        f.landShareRatio || 0,
        ownerSharePct,
        f.grossPay,
        f.landShareDifference || 0,
        f.downPayment,
        f.usedGrant || 0,
        f.usedCredit || 0,
        f.netRemainingDebt,
        f.monthlyInstallment || 0,
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Kat_Malikleri_Hakedis_Tablosu_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const selectedFlatResult = results.flatResults?.find((f) => f.id === selectedFlatId);

  return (
    <div className="space-y-5 animate-fade-in print:p-0">
      {/* 1. ÜST BAŞLIK, PAYLAŞIM ÖZETİ & AKILLI KONTROL ŞERİDİ */}
      <div className={`p-5 rounded-3xl border ${cardBg} shadow-sm space-y-5`}>
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className={`text-sm font-bold uppercase tracking-wider ${titleText}`}>
                  Malikler ve Kat Karşılığı Paylaşım Yönetimi
                </h2>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${isDark ? 'bg-slate-800 text-slate-200 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                  {params.projectModel === 'contractorShare'
                    ? 'Kat Karşılığı Modeli'
                    : params.projectModel === 'urbanTransformation'
                    ? 'Kentsel Dönüşüm'
                    : params.projectModel === 'contractorService'
                    ? 'Müteahhitlik Hizmeti'
                    : 'Nakit / Hakediş'}
                </span>
              </div>
              <p className={`text-xs mt-0.5 ${mutedText}`}>
                Arsa maliklerini, hisse oranlarını, müteahhit payını ve bağımsız bölüm tahsislerini tek merkezden yönetin.
              </p>
              {params.flats.some((flat) => flat.flatType === 'shop' && flat.hasBasementAnnex) && (
                <div className={`mt-2 max-w-2xl rounded-lg border px-3 py-2 text-[10px] font-medium ${isDark ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-200' : 'border-indigo-200 bg-indigo-50 text-indigo-900'}`}>
                  Zemin + bodrum eklentili dükkânlar <strong>1 bağımsız bölüm (tek tapu)</strong> olarak izlenir; bağlantılı bodrum katı <em>bağımlı eklenti</em> olarak toplam metrekareye dahildir.
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleExportCSV}
              className={`flex items-center gap-1.5 px-3.5 py-2 font-bold text-xs rounded-xl border shadow-xs transition-all cursor-pointer ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
              }`}
              title="Kat Malikleri Hakediş ve Ödeme Planını Excel / CSV Olarak İndir"
            >
              <Download className="w-3.5 h-3.5 text-emerald-500" />
              <span>Excel / CSV İndir</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenReport()}
              className={`flex items-center gap-1.5 px-3.5 py-2 font-bold text-xs rounded-xl border shadow-xs transition-all cursor-pointer ${
                isDark
                  ? 'bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border-indigo-500/40'
                  : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
              }`}
              title="Resmi A4 Kat Maliki Taahhütnamesi ve Genel Kurul Raporunu Aç"
            >
              <Printer className="w-3.5 h-3.5 text-indigo-500" />
              <span>Resmi A4 Malik Raporu</span>
            </button>
          </div>
        </div>

        {/* 4 Karar KPI Kartı: Malik Payı, Müteahhit Payı, Malik & Hisse Kontrolü, Finansal Durum */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className={`p-4 rounded-2xl border ${innerCardBg} space-y-1`}>
            <span className={`block text-[10px] uppercase font-bold tracking-wider ${mutedText}`}>Arsa Malikleri Payı</span>
            <div className="flex items-baseline justify-between gap-2">
              <span className={`text-lg font-extrabold font-mono ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                {shareAudit.ownerUnitsCount} Bölüm
              </span>
              <span className={`text-xs font-bold font-mono px-2 py-0.5 rounded-md border ${isDark ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30' : 'text-emerald-800 bg-emerald-50 border-emerald-200'}`}>
                %{shareAudit.actualOwnerSharePct.toFixed(1)}
              </span>
            </div>
            <span className={`block text-[11px] font-mono ${mutedText}`}>
              {Math.round(shareAudit.ownerArea).toLocaleString('tr-TR')} m² • ~{Math.round(shareAudit.ownerEstimatedVal).toLocaleString('tr-TR')} ₺
            </span>
          </div>

          <div className={`p-4 rounded-2xl border ${innerCardBg} space-y-1`}>
            <span className={`block text-[10px] uppercase font-bold tracking-wider ${mutedText}`}>Müteahhit Payı</span>
            <div className="flex items-baseline justify-between gap-2">
              <span className={`text-lg font-extrabold font-mono ${isDark ? 'text-indigo-400' : 'text-indigo-700'}`}>
                {shareAudit.contractorUnitsCount} Bölüm
              </span>
              <span className={`text-xs font-bold font-mono px-2 py-0.5 rounded-md border ${isDark ? 'text-indigo-300 bg-indigo-500/15 border-indigo-500/30' : 'text-indigo-800 bg-indigo-50 border-indigo-200'}`}>
                %{shareAudit.actualContractorSharePct.toFixed(1)}
              </span>
            </div>
            <span className={`block text-[11px] font-mono ${mutedText}`}>
              {params.projectModel === 'contractorShare'
                ? `${Math.round(shareAudit.contractorArea).toLocaleString('tr-TR')} m² (Hedef: %${shareAudit.targetContractorRate})`
                : `${Math.round(shareAudit.contractorArea).toLocaleString('tr-TR')} m² • ~${Math.round(shareAudit.contractorEstimatedVal).toLocaleString('tr-TR')} ₺`}
            </span>
          </div>

          <div className={`p-4 rounded-2xl border ${innerCardBg} space-y-1`}>
            <span className={`block text-[10px] uppercase font-bold tracking-wider ${mutedText}`}>Malik &amp; Hisse Kontrolü</span>
            <div className="flex items-baseline justify-between gap-2">
              <span className={`text-lg font-extrabold font-mono ${strongText}`}>
                {landowners.length} Malik
              </span>
              <span
                className={`text-xs font-bold font-mono px-2 py-0.5 rounded-md border ${
                  landowners.length === 0
                    ? isDark
                      ? 'bg-slate-800 text-slate-300 border-slate-700'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                    : shareAudit.shareTotalMismatch
                    ? isDark
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      : 'bg-amber-50 text-amber-800 border-amber-300'
                    : isDark
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                %{formatTotalSharePercentDisplay(shareAudit.totalLandownerSharePct)} Hisse
              </span>
            </div>
            <span className={`block text-[11px] ${mutedText}`}>
              {shareAudit.unassignedCount > 0 ? (
                <strong className={isDark ? 'text-amber-300' : 'text-amber-700'}>{shareAudit.unassignedCount} bağımsız bölüm atanmamış</strong>
              ) : (
                <span className={`font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>Tüm bölümler atanmış</span>
              )}
            </span>
          </div>

          <div className={`p-4 rounded-2xl border ${innerCardBg} space-y-1`}>
            <span className={`block text-[10px] uppercase font-bold tracking-wider ${mutedText}`}>
              {params.projectModel === 'contractorShare' ? 'Ek Peşinat / Bakiye' : 'Ödeme & Destek Dengesi'}
            </span>
            <span className={`block text-lg font-extrabold font-mono ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>
              {totalRemainingDebt.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} <span className="text-xs">₺</span>
            </span>
            <span className={`block text-[10px] font-mono ${mutedText}`}>
              Peşinat: {totalDownPayments.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺ • Destek: {totalStateSupport.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺
            </span>
          </div>
        </div>

        {/* Kritik Paylaşım & Eksik Bilgi Uyarı Şeridi (Yalnızca gerçek sorun varsa görünür) */}
        {(shareAudit.unassignedCount > 0 ||
          shareAudit.shareTotalMismatch ||
          (params.projectModel === 'contractorShare' && Math.abs(shareAudit.contractorTargetDeviation) > 5) ||
          allocationNotice) && (
          <div className="space-y-2">
            {allocationNotice && (
              <div className="px-3.5 py-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 flex items-center justify-between gap-2">
                <span className="font-semibold">{allocationNotice}</span>
                <button
                  type="button"
                  onClick={() => setAllocationNotice(null)}
                  aria-label="Bildirimi kapat"
                  className="text-indigo-500 hover:text-indigo-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {(shareAudit.unassignedCount > 0 ||
              shareAudit.shareTotalMismatch ||
              (params.projectModel === 'contractorShare' && Math.abs(shareAudit.contractorTargetDeviation) > 5)) && (
              <div className="p-3 rounded-2xl bg-amber-50/90 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-bold flex items-center gap-1.5 text-amber-900">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    Paylaşım Kontrolü:
                  </span>
                  {shareAudit.unassignedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFilter('unassigned');
                      }}
                      className="underline font-semibold text-amber-900 hover:text-indigo-700 cursor-pointer"
                    >
                      {shareAudit.unassignedCount} bölüm henüz atanmamış (Filtrele)
                    </button>
                  )}
                  {shareAudit.shareTotalMismatch && (
                    <span className="font-semibold text-rose-800">
                      • Malik arsa hisse toplamı %{formatTotalSharePercentDisplay(shareAudit.totalLandownerSharePct)} (%100 olmalı)
                    </span>
                  )}
                  {params.projectModel === 'contractorShare' && Math.abs(shareAudit.contractorTargetDeviation) > 5 && (
                    <span className="font-semibold text-amber-900">
                      • Manuel müteahhit payı (%{shareAudit.actualContractorSharePct.toFixed(1)}) hedef orandan (%{shareAudit.targetContractorRate}) {shareAudit.contractorTargetDeviation > 0 ? '+' : ''}{shareAudit.contractorTargetDeviation}% sapıyor
                    </span>
                  )}
                </div>
                {shareAudit.shareTotalMismatch && (
                  <button
                    type="button"
                    onClick={handleNormalizeLandownerShares}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] cursor-pointer"
                  >
                    Hisseleri %100'e Dengele
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* TEK EKRAN BİRLEŞİK DÜZEN: Önce Malikler & Paylaşım Tablosu, ardından Ödeme Planı / Şerefiye Ayarları */}
      <div className="flex flex-col gap-5">
      {/* 4. ÖDEME PLANLARI VE HAKEDİŞ ORANLARI / TAKSİTLİ ÖDEME SEÇENEĞİ */}
      <div className={`order-4 rounded-3xl border ${cardBg} shadow-sm overflow-hidden`}>
        <button
          type="button"
          onClick={() => setIsStagesOpen(!isStagesOpen)}
          className={`w-full px-6 py-4 flex items-center justify-between text-left transition-colors border-b cursor-pointer ${accordionHeaderBg}`}
        >
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4 text-emerald-500" />
            <span className={`text-xs font-bold uppercase tracking-wider ${titleText}`}>
              4. Ödeme Planı Şablonu (Fiziki Hakediş / Aylık Taksitli / Hibrit)
            </span>
          </div>
          <span>{isStagesOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
        </button>

        {isStagesOpen && (
          <div className="p-6 space-y-6">
            {/* Ödeme Modeli Seçici (Aşamalı vs Taksitli vs Hibrit) */}
            <div>
              <label className={`block text-xs font-bold uppercase tracking-wider mb-2 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                Ödeme ve Hakediş Tahsilat Modeli:
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => updateParam('paymentPlanType', 'stages')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    (params.paymentPlanType || 'stages') === 'stages'
                      ? isDark
                        ? 'bg-indigo-950/50 border-indigo-500 text-indigo-100 ring-2 ring-indigo-500/25 shadow-sm'
                        : 'bg-indigo-50 border-indigo-500 text-indigo-950 ring-2 ring-indigo-500/20 shadow-sm'
                      : isDark
                      ? 'bg-slate-900 border-slate-700 hover:border-slate-600 text-slate-200'
                      : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-xs flex items-center gap-1.5">
                      <Layers className={`w-4 h-4 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                      5 Kademeli Fiziki Hakediş
                    </span>
                    {(params.paymentPlanType || 'stages') === 'stages' && (
                      <span className="w-2 h-2 rounded-full bg-indigo-500" />
                    )}
                  </div>
                  <p className={`text-[11px] leading-tight ${mutedText}`}>
                    Sözleşme, temel, kaba, ince ve iskân fiziki inşaat ilerleme yüzdelerine göre 5 kademeli tahsilat.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => updateParam('paymentPlanType', 'installments')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    params.paymentPlanType === 'installments'
                      ? isDark
                        ? 'bg-emerald-950/50 border-emerald-500 text-emerald-100 ring-2 ring-emerald-500/25 shadow-sm'
                        : 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/20 shadow-sm'
                      : isDark
                      ? 'bg-slate-900 border-slate-700 hover:border-slate-600 text-slate-200'
                      : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-xs flex items-center gap-1.5">
                      <Calendar className={`w-4 h-4 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
                      Aylık Eşit Taksitli Ödeme
                    </span>
                    {params.paymentPlanType === 'installments' && (
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    )}
                  </div>
                  <p className={`text-[11px] leading-tight ${mutedText}`}>
                    Kalan borcun {params.installmentCount || 12} aya bölünerek eşit vadelerle tahsil edilmesi.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => updateParam('paymentPlanType', 'hybrid')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    params.paymentPlanType === 'hybrid'
                      ? isDark
                        ? 'bg-purple-950/50 border-purple-500 text-purple-100 ring-2 ring-purple-500/25 shadow-sm'
                        : 'bg-purple-50 border-purple-500 text-purple-950 ring-2 ring-purple-500/20 shadow-sm'
                      : isDark
                      ? 'bg-slate-900 border-slate-700 hover:border-slate-600 text-slate-200'
                      : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-xs flex items-center gap-1.5">
                      <Sparkles className={`w-4 h-4 ${isDark ? 'text-purple-400' : 'text-purple-600'}`} />
                      Karma (Ara Ödemeli + Taksit)
                    </span>
                    {params.paymentPlanType === 'hybrid' && (
                      <span className="w-2 h-2 rounded-full bg-purple-500" />
                    )}
                  </div>
                  <p className={`text-[11px] leading-tight ${mutedText}`}>
                    Peşinat + Kaba/İskân Ara Ödemesi + Kalan tutarın aylık eşit taksitlere yayılması.
                  </p>
                </button>
              </div>
            </div>

            {/* SEÇENEK 1: 5 KADEMELİ FİZİKİ HAKEDİŞ AYARLARI */}
            {(params.paymentPlanType || 'stages') === 'stages' && (
              <div className="space-y-6 animate-fade-in">
                {/* Live Percentage Validation Bar */}
                <div
                  className={`p-4 rounded-2xl text-xs flex flex-wrap items-center justify-between gap-2 font-semibold border ${
                    isStageValid
                      ? isDark
                        ? 'bg-emerald-950/40 text-emerald-200 border-emerald-800/70'
                        : 'bg-emerald-50 text-emerald-900 border-emerald-300'
                      : isDark
                      ? 'bg-rose-950/40 text-rose-200 border-rose-800/70'
                      : 'bg-rose-50 text-rose-900 border-rose-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {isStageValid ? (
                      <CheckCircle2 className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} aria-hidden="true" />
                    ) : (
                      <AlertTriangle className={`w-4 h-4 shrink-0 ${isDark ? 'text-rose-400' : 'text-rose-600'}`} aria-hidden="true" />
                    )}
                    <span>
                      {isStageValid
                        ? 'Ödeme aşaması dağılımı dengelendi (%100)'
                        : `Hatalı Dağılım: Toplam yüzde %100 olmalıdır. (Şu an: %${stageTotal.toFixed(1)})`}
                    </span>
                  </div>
                  <span className={`font-mono tabular-nums px-3 py-1 rounded-lg border ${
                    isDark ? 'bg-slate-900/70 border-slate-700/80' : 'bg-white/60 border-slate-200/40'
                  }`}>
                    {params.stage1Pay} + {params.stage2Pay} + {params.stage3Pay} + {params.stage4Pay} + {params.stage5Pay} = %{stageTotal.toFixed(1)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
                  <div>
                    <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${mutedText}`}>
                      1. Aşama % (Sözleşme / Peşinat):
                    </label>
                    <input
                      type="number"
                      value={params.stage1Pay}
                      onChange={(e) => updateParam('stage1Pay', parseFloat(e.target.value) || 0)}
                      className={`w-full text-xs px-3.5 py-2.5 rounded-xl border font-mono ${inputBg}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${mutedText}`}>
                      2. Aşama % (Subasman / Temel):
                    </label>
                    <input
                      type="number"
                      value={params.stage2Pay}
                      onChange={(e) => updateParam('stage2Pay', parseFloat(e.target.value) || 0)}
                      className={`w-full text-xs px-3.5 py-2.5 rounded-xl border font-mono ${inputBg}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${mutedText}`}>
                      3. Aşama % (Kaba İnşaat Bitimi):
                    </label>
                    <input
                      type="number"
                      value={params.stage3Pay}
                      onChange={(e) => updateParam('stage3Pay', parseFloat(e.target.value) || 0)}
                      className={`w-full text-xs px-3.5 py-2.5 rounded-xl border font-mono ${inputBg}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${mutedText}`}>
                      4. Aşama % (İnce İnşaat & Tesisat):
                    </label>
                    <input
                      type="number"
                      value={params.stage4Pay}
                      onChange={(e) => updateParam('stage4Pay', parseFloat(e.target.value) || 0)}
                      className={`w-full text-xs px-3.5 py-2.5 rounded-xl border font-mono ${inputBg}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${mutedText}`}>
                      5. Aşama % (İskân & Teslim):
                    </label>
                    <input
                      type="number"
                      value={params.stage5Pay}
                      onChange={(e) => updateParam('stage5Pay', parseFloat(e.target.value) || 0)}
                      className={`w-full text-xs px-3.5 py-2.5 rounded-xl border font-mono ${inputBg}`}
                    />
                  </div>
                </div>

                {/* Cash Flow Projections Table */}
                <div className={`overflow-x-auto border rounded-2xl ${tableWrapperBorder}`}>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className={`border-b font-bold uppercase tracking-wider ${tableHeadBg}`}>
                        <th className="p-3">İnşaat Ödeme Aşaması</th>
                        <th className="p-3 text-right">Oran</th>
                        <th className={`p-3 text-right ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>Malik Geliri</th>
                        <th className={`p-3 text-right ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>Tahmini Gider</th>
                        <th className="p-3 text-right">Dönem Dengesi</th>
                        <th className="p-3 text-right">Kümülatif Kasa</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y font-medium ${tableDivide}`}>
                      {results.cashFlowRows?.map((row) => (
                        <tr key={row.stageNumber} className={isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50/50'}>
                          <td className={`p-3 font-semibold ${strongText}`}>{row.name}</td>
                          <td className={`p-3 text-right font-mono ${mutedText}`}>
                            %{row.stageNumber === 1 ? params.stage1Pay : row.stageNumber === 2 ? params.stage2Pay : row.stageNumber === 3 ? params.stage3Pay : row.stageNumber === 4 ? params.stage4Pay : params.stage5Pay}
                          </td>
                          <td className={`p-3 text-right font-mono ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                            {row.income.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                          </td>
                          <td className={`p-3 text-right font-mono ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>
                            {row.expense.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                          </td>
                          <td className={`p-3 text-right font-mono ${row.periodBalance >= 0 ? (isDark ? 'text-emerald-400' : 'text-emerald-700') : (isDark ? 'text-rose-400' : 'text-rose-600')}`}>
                            {row.periodBalance >= 0 ? '+' : ''}{row.periodBalance.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                          </td>
                          <td className={`p-3 text-right font-mono font-bold ${row.cumulativeBalance >= 0 ? (isDark ? 'text-indigo-300' : 'text-indigo-700') : (isDark ? 'text-rose-400' : 'text-rose-700')}`}>
                            {row.cumulativeBalance.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SEÇENEK 2: AYLIK EŞİT TAKSİTLİ ÖDEME AYARLARI */}
            {params.paymentPlanType === 'installments' && (
              <div className="space-y-6 animate-fade-in">
                {/* Vade & Taksit Sayısı Seçim Çubuğu */}
                <div className={`p-5 rounded-2xl border ${innerCardBg} space-y-4`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h4 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${titleText}`}>
                        <Clock className={`w-4 h-4 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
                        Taksit Vadesi & Süresi Seçimi
                      </h4>
                      <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                        Kat maliklerinin net kalan borçları seçilen vade boyunca eşit aylık taksitlere bölünür.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-bold ${mutedText}`}>Özel Vade (Ay):</span>
                      <input
                        type="number"
                        min="1"
                        max="60"
                        value={params.installmentCount || 12}
                        onChange={(e) => updateParam('installmentCount', Math.max(1, parseInt(e.target.value) || 1))}
                        className={`w-20 text-xs px-3 py-1.5 rounded-xl border font-mono font-bold text-center ${inputBg}`}
                      />
                    </div>
                  </div>

                  {/* Hızlı Vade Butonları */}
                  <div className="flex flex-wrap gap-2">
                    {[6, 12, 18, 24, 36, 48].map((months) => (
                      <button
                        key={months}
                        type="button"
                        onClick={() => updateParam('installmentCount', months)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          (params.installmentCount || 12) === months
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : isDark
                            ? 'bg-slate-900 text-slate-200 border border-slate-700 hover:border-slate-500'
                            : 'bg-white text-slate-700 border border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {months} Ay Taksit
                      </button>
                    ))}
                    {results.finalMonths && (
                      <button
                        type="button"
                        onClick={() => updateParam('installmentCount', results.finalMonths)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          (params.installmentCount || 12) === results.finalMonths
                            ? 'bg-emerald-700 text-white shadow-sm'
                            : isDark
                            ? 'bg-emerald-950/50 text-emerald-300 border border-emerald-800 hover:bg-emerald-900/50'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100'
                        }`}
                      >
                        Proje Süresi Boyunca ({results.finalMonths} Ay)
                      </button>
                    )}
                  </div>
                </div>

                {/* Taksit Finansal Gösterge Kartları */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className={`p-4 rounded-2xl border ${innerCardBg} space-y-1`}>
                    <span className={`block text-[10px] uppercase font-bold tracking-wider ${mutedText}`}>Toplam Taksitlenecek Borç</span>
                    <span className={`block text-lg font-extrabold font-mono ${strongText}`}>
                      {totalRemainingDebt.toLocaleString('tr-TR')} <span className="text-xs">TL</span>
                    </span>
                    <span className={`block text-[10px] ${mutedText}`}>
                      {ownerFlats.length} Hak Sahibi Bölümü
                    </span>
                  </div>

                  <div className={`p-4 rounded-2xl border ${innerCardBg} space-y-1`}>
                    <span className={`block text-[10px] uppercase font-bold tracking-wider ${mutedText}`}>Aylık Toplam Şantiye Geliri</span>
                    <span className={`block text-lg font-extrabold font-mono ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                      {(results.totalMonthlyInstallments || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} <span className="text-xs">TL/Ay</span>
                    </span>
                    <span className={`block text-[10px] ${mutedText}`}>
                      Her ay kasaya girecek toplam taksit
                    </span>
                  </div>

                  <div className={`p-4 rounded-2xl border ${innerCardBg} space-y-1`}>
                    <span className={`block text-[10px] uppercase font-bold tracking-wider ${mutedText}`}>Bölüm Başı Ortalama Taksit</span>
                    <span className={`block text-lg font-extrabold font-mono ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                      {(ownerFlats.length > 0 && results.totalMonthlyInstallments
                        ? results.totalMonthlyInstallments / ownerFlats.length
                        : 0
                      ).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}{' '}
                      <span className="text-xs">TL/Ay</span>
                    </span>
                    <span className={`block text-[10px] ${mutedText}`}>
                      Ortalama 1 bağımsız bölüm yükü
                    </span>
                  </div>

                  <div className={`p-4 rounded-2xl border ${innerCardBg} space-y-1`}>
                    <span className={`block text-[10px] uppercase font-bold tracking-wider ${mutedText}`}>Vade & Taksit Süresi</span>
                    <span className={`block text-lg font-extrabold font-mono ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                      {params.installmentCount || 12} <span className="text-xs">Ay Vadeli</span>
                    </span>
                    <span className={`block text-[10px] ${mutedText}`}>
                      Her ayın 1-5'i arası tahsilat
                    </span>
                  </div>
                </div>

                {/* Bağımsız Bölüm Bazlı Aylık Taksit Tablosu */}
                <div className={`overflow-x-auto border rounded-2xl ${tableWrapperBorder}`}>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className={`border-b font-bold uppercase tracking-wider ${tableHeadBg}`}>
                        <th className="p-3">Bağımsız Bölüm / Hak Sahibi</th>
                        <th className="p-3 text-right">Bölüm Payı Bedeli</th>
                        <th className={`p-3 text-right ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>Peşinat</th>
                        <th className={`p-3 text-right ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>Dönüşüm Desteği</th>
                        <th className="p-3 text-right">Net Kalan Borç</th>
                        <th className="p-3 text-center">Vade</th>
                        <th className={`p-3 text-right font-bold ${isDark ? 'text-emerald-300 bg-emerald-950/30' : 'text-emerald-800 bg-emerald-50/50'}`}>Aylık Taksit Tutarı</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y font-medium ${tableDivide}`}>
                      {results.flatResults
                        .filter((f) => !f.isContractorShare)
                        .map((flat) => {
                          const totalSupport = (flat.usedGrant || 0) + (flat.usedCredit || 0);
                          return (
                            <tr
                              key={flat.id}
                              className={`transition-colors ${isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50'}`}
                            >
                              <td className={`p-3 font-semibold ${strongText}`}>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span>
                                    {formatIndependentUnitTitle(flat)} ({flat.name})
                                  </span>
                                  {flat.flatType === 'shop' && flat.hasBasementAnnex && (
                                    <span className={`text-[10px] font-medium ${mutedText}`}>
                                      · Zemin + Bodrum Eklenti
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className={`p-3 text-right font-mono ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                                {flat.grossPay.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                              </td>
                              <td className={`p-3 text-right font-mono ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                                {flat.downPayment.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                              </td>
                              <td className={`p-3 text-right font-mono font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                                {totalSupport > 0 ? (
                                  <div>
                                    <div>-{totalSupport.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</div>
                                    <div className={`text-[10px] font-normal ${mutedText}`}>
                                      {(flat.usedGrant || 0) > 0 ? `Hibe: ${(flat.usedGrant || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}` : ''}
                                      {(flat.usedGrant || 0) > 0 && (flat.usedCredit || 0) > 0 ? ' + ' : ''}
                                      {(flat.usedCredit || 0) > 0 ? `Kredi: ${(flat.usedCredit || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}` : ''}
                                    </div>
                                  </div>
                                ) : (
                                  '-'
                                )}
                              </td>
                              <td className={`p-3 text-right font-mono font-bold ${strongText}`}>
                                {flat.netRemainingDebt.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                              </td>
                              <td className={`p-3 text-center font-mono ${mutedText}`}>
                                {flat.netRemainingDebt > 0 ? `${params.installmentCount || 12} Ay` : '-'}
                              </td>
                              <td className={`p-3 text-right font-mono font-bold ${isDark ? 'text-emerald-300 bg-emerald-950/25' : 'text-emerald-800 bg-emerald-50/50'}`}>
                                {flat.netRemainingDebt > 0
                                  ? `${flat.monthlyInstallment.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL / Ay`
                                  : '0 TL'}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SEÇENEK 3: KARMA / HİBRİT PLAN (PEŞİNAT + ARA ÖDEMELER + AYLIK TAKSİT) */}
            {params.paymentPlanType === 'hybrid' && (
              <div className="space-y-6 animate-fade-in">
                <div className={`border rounded-2xl p-4 text-xs leading-relaxed ${
                  isDark
                    ? 'bg-purple-950/35 border-purple-800/70 text-purple-200'
                    : 'bg-purple-50/60 border-purple-200 text-purple-900'
                }`}>
                  <h5 className={`font-bold mb-1 flex items-center gap-1.5 ${isDark ? 'text-purple-200' : 'text-purple-900'}`}>
                    <Sparkles className={`w-4 h-4 ${isDark ? 'text-purple-400' : 'text-purple-600'}`} />
                    Karma / Hibrit Ödeme Modeli Açıklaması:
                  </h5>
                  <p>
                    Bu modelde kat malikleri başlangıçta peşinatlarını öder; inşaatın kritik dönemlerinde 2 adet ara ödeme (%25 Kaba İnşaat Bitiminde + %15 İskân Aşamasında) gerçekleştirir. Kalan bakiye ise {params.installmentCount || 12} eşit aylık taksite bölünerek hafifletilmiş vadelerle tahsil edilir.
                  </p>
                </div>

                <div className={`overflow-x-auto border rounded-2xl ${tableWrapperBorder}`}>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className={`border-b font-bold uppercase tracking-wider ${tableHeadBg}`}>
                        <th className="p-3">Bağımsız Bölüm / Malik</th>
                        <th className={`p-3 text-right ${isDark ? 'text-indigo-300 bg-indigo-950/30' : 'text-indigo-800 bg-indigo-50/30'}`}>Peşinat Ödemesi</th>
                        <th className="p-3 text-right">Kalan Net Borç</th>
                        <th className={`p-3 text-right ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>1. Ara Ödeme (%25)</th>
                        <th className={`p-3 text-right ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>2. Ara Ödeme (%15 İskân)</th>
                        <th className="p-3 text-right">Taksitlendirilen Bakiye (%60)</th>
                        <th className={`p-3 text-right font-bold ${isDark ? 'text-emerald-300 bg-emerald-950/30' : 'text-emerald-800 bg-emerald-50/50'}`}>
                          Aylık Taksit ({params.installmentCount || 12} Ay)
                        </th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y font-medium ${tableDivide}`}>
                      {results.flatResults
                        .filter((f) => !f.isContractorShare)
                        .map((flat) => {
                        const interim1 = Math.round(flat.netRemainingDebt * 0.25);
                        const interim2 = Math.round(flat.netRemainingDebt * 0.15);
                        const remainingToInstallments = Math.max(0, flat.netRemainingDebt - interim1 - interim2);
                        const hybridMonthly = Math.round(remainingToInstallments / Math.max(1, params.installmentCount || 12));

                        return (
                          <tr key={flat.id} className={`transition-colors ${isDark ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50'}`}>
                            <td className={`p-3 font-semibold ${strongText}`}>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span>
                                  {formatIndependentUnitTitle(flat)} ({flat.name})
                                </span>
                                {flat.flatType === 'shop' && flat.hasBasementAnnex && (
                                  <span className={`text-[10px] font-medium ${mutedText}`}>
                                    · Zemin + Bodrum Eklenti
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className={`p-2 text-right ${isDark ? 'bg-indigo-950/20' : 'bg-indigo-50/30'}`}>
                              <div className="relative">
                                <input
                                  type="number"
                                  value={params.flats.find(f => f.id === flat.id)?.downPayment || 0}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value) || 0;
                                    const fIdx = params.flats.findIndex(f => f.id === flat.id);
                                    if (fIdx !== -1) handleFlatChange(fIdx, 'downPayment', val);
                                  }}
                                  className={`w-full text-right font-mono font-bold border rounded-lg px-2 py-1 focus:ring-2 focus:ring-indigo-400 outline-none text-xs ${
                                    isDark
                                      ? 'text-indigo-200 bg-slate-900 border-indigo-700/70'
                                      : 'text-indigo-700 bg-white border-indigo-200'
                                  }`}
                                />
                                <span className={`absolute left-2 top-1.5 text-[9px] font-bold ${isDark ? 'text-indigo-400' : 'text-indigo-400'}`}>₺</span>
                              </div>
                            </td>
                            <td className={`p-3 text-right font-mono font-bold ${strongText}`}>
                              {flat.netRemainingDebt.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                            </td>
                            <td className={`p-3 text-right font-mono ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                              {interim1.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                            </td>
                            <td className={`p-3 text-right font-mono ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                              {interim2.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                            </td>
                            <td className={`p-3 text-right font-mono font-semibold ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                              {remainingToInstallments.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                            </td>
                            <td className={`p-3 text-right font-mono font-bold ${isDark ? 'text-emerald-300 bg-emerald-950/25' : 'text-emerald-800 bg-emerald-50/50'}`}>
                              {flat.netRemainingDebt > 0 ? `${hybridMonthly.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL / Ay` : '0 TL'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 5. ŞEREFİYE & KAT/CEPHE DEĞERLEME VE ARSA PAYI (KMK) DENGESİ MODÜLÜ */}
      <div className={`order-5 rounded-3xl border ${cardBg} shadow-sm overflow-hidden`}>
        <button
          type="button"
          onClick={() => setIsSerefiyeOpen(!isSerefiyeOpen)}
          className={`w-full px-6 py-4 flex items-center justify-between text-left transition-colors border-b cursor-pointer ${accordionHeaderBg}`}
        >
          <div className="flex items-center gap-2.5">
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${isDark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-100 text-amber-700'}`}>
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs font-bold uppercase tracking-wider ${titleText}`}>
                  5. Şerefiye (Kat / Cephe / Manzara) &amp; Arsa Payı (KMK) Değerleme Modülü
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span
                  className={`text-[11px] font-semibold font-mono tabular-nums ${
                    params.enableSerefiye
                      ? isDark
                        ? 'text-amber-300'
                        : 'text-amber-800'
                      : mutedText
                  }`}
                >
                  Şerefiye: {params.enableSerefiye ? 'Aktif' : 'Kapalı'}
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span
                  className={`text-[11px] font-semibold font-mono tabular-nums ${
                    params.enableLandShareBalancing
                      ? isDark
                        ? 'text-emerald-300'
                        : 'text-emerald-800'
                      : mutedText
                  }`}
                >
                  Arsa Payı: {params.enableLandShareBalancing ? 'Dengeleniyor' : 'Kapalı'}
                </span>
              </div>
              <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                Kat farkı, güney/kuzey cephe çarpanları ve tapudaki arsa payı (hisse/payda) mahsuplaşmalarını yönetin.
              </p>
            </div>
          </div>
          <span>{isSerefiyeOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
        </button>

        {isSerefiyeOpen && (
          <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* A) Şerefiye Değerleme Çarpanı Kontrolü */}
              <div className={`p-5 rounded-2xl border ${innerCardBg} space-y-4`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Award className={`w-4 h-4 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
                    <h4 className={`text-xs font-bold uppercase ${titleText}`}>
                      A) Şerefiye (Kat, Cephe & Konum) Dağıtımı
                    </h4>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!params.enableSerefiye}
                      onChange={(e) => {
                        updateParam('enableSerefiye', e.target.checked);
                        if (onCalculate) onCalculate();
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                  </label>
                </div>

                <p className={`text-xs leading-relaxed ${mutedText}`}>
                  Şerefiye çarpanı aktif edildiğinde, binanın toplam inşaat maliyet havuzu <strong>asla değişmez</strong>;
                  ancak zemin kat ile manzaralı üst kat ve güney cephe dairelerin katkı payı oranları adil olarak ağırlıklandırılır.
                </p>

                {/* Hızlı Şablon Butonları */}
                <div className={`pt-2 border-t space-y-2 ${isDark ? 'border-slate-800' : 'border-slate-200/80'}`}>
                  <span className={`block text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
                    Hızlı Şerefiye Şablonları:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleApplyAutoSerefiye('standard')}
                      className={`px-3 py-1.5 border rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        isDark
                          ? 'bg-amber-950/40 hover:bg-amber-950/70 text-amber-200 border-amber-700/70'
                          : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                      }`}
                    >
                      <Sparkles className={`w-3.5 h-3.5 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
                      <span>Standart Kat & Cephe Dağıtımı</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyAutoSerefiye('luxury')}
                      className={`px-3 py-1.5 border rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        isDark
                          ? 'bg-purple-950/40 hover:bg-purple-950/70 text-purple-200 border-purple-700/70'
                          : 'bg-purple-50 hover:bg-purple-100 text-purple-800 border-purple-200'
                      }`}
                    >
                      <TrendingUp className={`w-3.5 h-3.5 ${isDark ? 'text-purple-400' : 'text-purple-600'}`} />
                      <span>Lüks / Üst Kat Ağırlıklı</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyAutoSerefiye('reset')}
                      className={`px-3 py-1.5 border rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        isDark
                          ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                      }`}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${mutedText}`} />
                      <span>Sıfırla (Eşit 1.00)</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* B) Kat Mülkiyeti Kanunu (KMK) Arsa Payı Dengeleme Modülü */}
              <div className={`p-5 rounded-2xl border ${innerCardBg} space-y-4`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Scale className={`w-4 h-4 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
                    <h4 className={`text-xs font-bold uppercase ${titleText}`}>
                      B) Arsa Payı (KMK) Mahsuplaşma & Dengeleme
                    </h4>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!params.enableLandShareBalancing}
                      onChange={(e) => {
                        updateParam('enableLandShareBalancing', e.target.checked);
                        if (onCalculate) onCalculate();
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>

                <p className={`text-xs leading-relaxed ${mutedText}`}>
                  Kat maliklerinin tapudaki mevcut arsa payı hisse oranı ile yeni projede aldıkları bağımsız bölümün değeri
                  karşılaştırılır. Arsa payından daha küçük daire alan maliklere <strong>alacak/mahsup hakkı</strong>, daha büyük daire alanlara <strong>dengeleme borcu</strong> yansıtılır.
                </p>

                <div className={`pt-2 border-t flex flex-wrap items-center justify-between gap-3 ${isDark ? 'border-slate-800' : 'border-slate-200/80'}`}>
                  <div className="flex items-center gap-2">
                    <span className={`text-[11px] font-bold ${mutedText}`}>Toplam Arsa Paydası:</span>
                    <input
                      type="number"
                      min="1"
                      value={params.totalLandShareDenominator || 1000}
                      onChange={(e) => {
                        updateParam('totalLandShareDenominator', Math.max(1, parseInt(e.target.value) || 1000));
                        if (onCalculate) onCalculate();
                      }}
                      className={`w-24 text-xs px-2.5 py-1.5 rounded-lg border font-mono font-bold ${inputBg}`}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleApplyAutoLandShare('proportional')}
                      className={`px-3 py-1.5 border rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        isDark
                          ? 'bg-emerald-950/40 hover:bg-emerald-950/70 text-emerald-200 border-emerald-700/70'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                      }`}
                      title="Her dairenin arsa payını brüt m² alanına orantılı olarak dağıtır"
                    >
                      <Compass className={`w-3.5 h-3.5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} aria-hidden="true" />
                      <span>m² Alanına Orantılı Dağıt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyAutoLandShare('equal')}
                      className={`px-3 py-1.5 border rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        isDark
                          ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                      }`}
                      title="Tüm dairelere eşit hisse payı dağıtır"
                    >
                      <Scale className={`w-3.5 h-3.5 ${mutedText}`} aria-hidden="true" />
                      <span>Eşit Dağıt</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* C) Şerefiye & Arsa Payı Özet Metrik Şeridi */}
            {(() => {
              const multipliers = params.flats.map((f) => f.serefiyeMultiplier || 1.0);
              const maxSerefiye = multipliers.length > 0 ? Math.max(...multipliers) : 1.0;
              const minSerefiye = multipliers.length > 0 ? Math.min(...multipliers) : 1.0;
              return (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className={`p-3 rounded-xl border space-y-0.5 ${
                    isDark ? 'bg-amber-950/30 border-amber-800/60' : 'bg-amber-50/50 border-amber-200/70'
                  }`}>
                    <span className={`text-[10px] uppercase font-bold block ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>Şerefiye Durumu</span>
                    <strong className={`text-sm font-mono font-bold ${isDark ? 'text-amber-100' : 'text-amber-950'}`}>
                      {params.enableSerefiye ? 'Aktif (Ağırlıklı)' : 'Pasif (Eşit Dağılım)'}
                    </strong>
                    <span className={`text-[10px] block ${isDark ? 'text-amber-300/80' : 'text-amber-700'}`}>Toplam inşaat maliyeti korunur</span>
                  </div>

                  <div className={`p-3 rounded-xl border space-y-0.5 ${
                    isDark ? 'bg-indigo-950/30 border-indigo-800/60' : 'bg-indigo-50/50 border-indigo-200/70'
                  }`}>
                    <span className={`text-[10px] uppercase font-bold block ${isDark ? 'text-indigo-300' : 'text-indigo-800'}`}>En Yüksek Şerefiye</span>
                    <strong className={`text-sm font-mono font-bold ${isDark ? 'text-indigo-100' : 'text-indigo-950'}`}>
                      {maxSerefiye.toFixed(2)}x
                    </strong>
                    <span className={`text-[10px] block ${isDark ? 'text-indigo-300/80' : 'text-indigo-700'}`}>Üst Kat / Dubleks / Güney</span>
                  </div>

                  <div className={`p-3 rounded-xl border space-y-0.5 ${
                    isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100/70 border-slate-200'
                  }`}>
                    <span className={`text-[10px] uppercase font-bold block ${mutedText}`}>En Düşük Şerefiye</span>
                    <strong className={`text-sm font-mono font-bold ${strongText}`}>
                      {minSerefiye.toFixed(2)}x
                    </strong>
                    <span className={`text-[10px] block ${mutedText}`}>Zemin Kat / Arka Cephe</span>
                  </div>

                  <div className={`p-3 rounded-xl border space-y-0.5 ${
                    isDark ? 'bg-emerald-950/30 border-emerald-800/60' : 'bg-emerald-50/50 border-emerald-200/70'
                  }`}>
                    <span className={`text-[10px] uppercase font-bold block ${isDark ? 'text-emerald-300' : 'text-emerald-800'}`}>Arsa Payı Dengesi</span>
                    <strong className={`text-sm font-mono font-bold ${isDark ? 'text-emerald-100' : 'text-emerald-950'}`}>
                      {params.enableLandShareBalancing ? 'Mahsuplaşma Aktif' : 'Standart'}
                    </strong>
                    <span className={`text-[10px] block ${isDark ? 'text-emerald-300/80' : 'text-emerald-700'}`}>Payda: /{params.totalLandShareDenominator || 1000}</span>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* 1. PROJE ARSA MALİKLERİ ÖZETİ (4. Aşama Merkezi Kayıt Defteri) */}
      <div className={`order-1 rounded-3xl border ${cardBg} shadow-sm overflow-hidden`}>
        <div className={`px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b ${accordionStaticHeaderBg}`}>
          <button
            type="button"
            onClick={() => setIsLandownerPanelOpen(!isLandownerPanelOpen)}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-700'}`}>
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs font-bold uppercase tracking-wider ${titleText}`}>
                  1. Proje Arsa Malikleri (Kayıt Defteri Özeti)
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className={`text-[11px] font-semibold font-mono tabular-nums ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                  {landowners.length} Malik
                </span>
                {landowners.length > 0 && (
                  <>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span
                      className={`text-[11px] font-semibold font-mono tabular-nums ${
                        shareAudit.shareTotalMismatch
                          ? isDark
                            ? 'text-amber-300'
                            : 'text-amber-700'
                          : isDark
                          ? 'text-indigo-300'
                          : 'text-indigo-700'
                      }`}
                    >
                      Toplam Hisse: %{formatTotalSharePercentDisplay(shareAudit.totalLandownerSharePct)}
                    </span>
                  </>
                )}
              </div>
              <p className={`text-[11px] ${mutedText}`}>
                Malik ad soyad, T.C./Vergi No, telefon ve hisse bilgileri 4. Aşama Merkezi Kayıt Defterinden alınır; aşağıda yalnızca bağımsız bölüm tahsisi yapılır.
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            {landowners.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => handleLandownerCountAndDistribute(landowners.length, true)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-indigo-300 border-slate-700'
                      : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
                  }`}
                  title="Kayıtlı maliklere bağımsız bölümleri otomatik dağıt ve 6306 tek hibe kuralını uygula"
                >
                  Bölümleri Otomatik Dağıt
                </button>
                <button
                  type="button"
                  onClick={handleDistributeLandownerSharesByAssignedArea}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/35'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                  }`}
                  title="Her malikin tapu arsa hissesini kendisine atanan bağımsız bölümlerin toplam m² alanına göre dağıt"
                >
                  Arsa Payını m²’ye Göre Dağıt
                </button>
                <button
                  type="button"
                  onClick={handleDistributeLandownerSharesEqually}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                  title="Tüm maliklere eşit tapu arsa payı dağıt"
                >
                  Eşit Hisse
                </button>
              </>
            )}
            {landowners.length > 0 && shareAudit.shareTotalMismatch && (
              <button
                type="button"
                onClick={handleNormalizeLandownerShares}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border-amber-500/35'
                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                }`}
              >
                Hisseleri %100 Yap
              </button>
            )}
            {onNavigateToLandowners && (
              <button
                type="button"
                onClick={onNavigateToLandowners}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Malik Kayıt Defterini Düzenle</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsLandownerPanelOpen(!isLandownerPanelOpen)}
              aria-label={isLandownerPanelOpen ? 'Malik özetini daralt' : 'Malik özetini genişlet'}
              className={`p-1.5 rounded-lg cursor-pointer ${isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-400 hover:text-slate-700'}`}
            >
              {isLandownerPanelOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {isLandownerPanelOpen && (
          <div className="p-5 space-y-3">
            {results.ownerPaymentDistributionStatus !== 'notApplicable' && (
              <div className="space-y-1.5 text-xs">
                <label className="font-semibold" htmlFor="ownerPaymentDistributionMode">Proje bedeli dağıtımı</label>
                <select id="ownerPaymentDistributionMode" disabled={params.customUnitLayout} value={params.customUnitLayout ? 'landShare' : (params.ownerPaymentDistributionMode ?? 'landShare')}
                  onChange={e => onChangeParams({ ownerPaymentDistributionMode: e.target.value as 'landShare' | 'unitArea' })}
                  className={`block w-full max-w-md rounded-lg border p-2 ${isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'}`}>
                  <option value="landShare">Tapu hissesine göre</option>
                  <option value="unitArea">Bağımsız bölüm alanı ve fiyatına göre</option>
                </select>
                {results.ownerPaymentDistributionStatus === 'incomplete' ? (
                  <p className="text-amber-600 font-semibold">Taslak hesap: Tüm maliklerin hisseleri %100 ve bölüm tahsisleri tamamlandığında toplam proje bedeli dağıtılır.</p>
                ) : <p className={mutedText}>{results.ownerPaymentDistributionStatus === 'agreement' ? 'Özel malik anlaşmaları uygulandı. Fark diğer maliklere aktarılmaz.' : 'Ortak alanlar dahil toplam proje bedeli dağıtılmıştır.'}</p>}
              </div>
            )}
            <div
              className={`px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                isDark
                  ? 'bg-slate-950/60 border-slate-800 text-slate-300'
                  : 'bg-slate-50 border-slate-200/90 text-slate-600'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className={`font-semibold ${strongText}`}>{shareAudit.ownerUnitsCount} Malik Bölümü</span>
                <span className={mutedText} aria-hidden="true">·</span>
                <span className={`font-semibold ${strongText}`}>{landowners.length} Kayıtlı Malik</span>
                <span className={mutedText} aria-hidden="true">·</span>
                <span
                  className={`font-semibold ${
                    shareAudit.ownerUnitsCount > Math.max(1, landowners.length)
                      ? isDark
                        ? 'text-amber-300'
                        : 'text-amber-700'
                      : isDark
                      ? 'text-emerald-300'
                      : 'text-emerald-700'
                  }`}
                >
                  {shareAudit.ownerUnitsCount > Math.max(1, landowners.length)
                    ? 'Çoklu bölüm tahsisi aktif'
                    : 'Birebir dağılım'}
                </span>
              </div>
              <div className={`flex items-center gap-1.5 text-[11px] font-semibold ${isDark ? 'text-emerald-300' : 'text-emerald-800'}`}>
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>6306 Kuralı: Her malik en fazla 1 bölüm için hibe alabilir.</span>
              </div>
            </div>

            {landowners.length === 0 ? (
              <div
                className={`p-4 rounded-2xl border border-dashed flex flex-col sm:flex-row items-center justify-between gap-3 text-xs ${
                  isDark
                    ? 'bg-slate-950/50 border-slate-700 text-slate-300'
                    : 'bg-slate-50 border-slate-300 text-slate-600'
                }`}
              >
                <div>
                  <strong className={`block ${strongText}`}>Henüz kayıtlı arsa maliki tanımlanmadı.</strong>
                  <span>
                    Bağımsız bölümleri maliklere tahsis etmek için önce 4. Aşama Malik Kayıt Defterinden proje maliklerini ekleyin.
                  </span>
                </div>
                {onNavigateToLandowners && (
                  <button
                    type="button"
                    onClick={onNavigateToLandowners}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer shrink-0"
                  >
                    Malik Kayıt Defterine Git →
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] px-1 ${mutedText}`}>
                  <span>
                    Tabloyu belirli bir malike göre filtrelemek için ismine tıklayın (aktif filtreyi kaldırmak için tekrar tıklayın).
                  </span>
                  {searchQuery && landowners.some((o) => o.name === searchQuery) && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className={`font-semibold underline cursor-pointer ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}
                    >
                      Malik filtresini temizle
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {landowners.map((owner) => {
                    const sharePct = getOwnerSharePercent(owner);
                    const assignedFlats = params.flats.filter(
                      (f) => f.ownerId === owner.id && !(params.contractorFlatIds?.includes(f.id) || f.isContractorShare)
                    );
                    const isFiltered = searchQuery === owner.name;
                    return (
                      <button
                        key={owner.id}
                        type="button"
                        onClick={() => setSearchQuery(isFiltered ? '' : owner.name)}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition-colors cursor-pointer ${
                          isFiltered
                            ? isDark
                              ? 'bg-indigo-500/20 border-indigo-400 text-indigo-100'
                              : 'bg-indigo-50 border-indigo-400 text-indigo-950'
                            : isDark
                            ? 'bg-slate-950 border-slate-700 hover:border-indigo-400 text-slate-200'
                            : 'bg-white border-slate-200 hover:border-indigo-300 text-slate-800'
                        }`}
                        title={
                          owner.tcOrTaxNo
                            ? `TC/VKN: ${owner.tcOrTaxNo}${owner.phone ? ` · Tel: ${owner.phone}` : ''}`
                            : 'Bu malike atanmış bölümleri filtrele'
                        }
                      >
                        <span className="font-bold">{formatLandownerDisplayName(owner)}</span>
                        <span className={mutedText} aria-hidden="true">·</span>
                        <span className={`font-mono text-[11px] tabular-nums font-semibold ${assignedFlats.length > 0 ? (isDark ? 'text-indigo-300' : 'text-indigo-700') : mutedText}`}>
                          {assignedFlats.length} Bölüm
                        </span>
                        <span className={mutedText} aria-hidden="true">·</span>
                        <span className={`font-mono text-[11px] tabular-nums font-semibold ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                          %{formatSharePercentLabel(sharePct)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

          {/* 3. KAT KARŞILIĞI PAYLAŞIM ÖZETİ & SENARYO KARŞILAŞTIRMA (Yalnızca Kat Karşılığı Modelinde Gösterilir) */}
          {params.projectModel === 'contractorShare' && (
          <div className={`order-3 rounded-3xl border ${cardBg} shadow-sm overflow-hidden`}>
            <button
              type="button"
              onClick={() => setIsScenarioPanelOpen(!isScenarioPanelOpen)}
              className={`w-full px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-left transition-colors border-b cursor-pointer ${accordionHeaderBg}`}
            >
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${isDark ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-100 text-indigo-700'}`}>
                  <PieChart className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-xs font-bold uppercase tracking-wider ${titleText}`}>
                      3. Kat Karşılığı Paylaşım &amp; Senaryo Karşılaştırma
                    </span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className={`text-[11px] font-semibold font-mono tabular-nums ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                      Fiili Malik: %{shareAudit.actualOwnerSharePct.toFixed(1)}
                    </span>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className={`text-[11px] font-semibold font-mono tabular-nums ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                      Fiili Müteahhit: %{shareAudit.actualContractorSharePct.toFixed(1)}
                    </span>
                  </div>
                  <p className={`text-[11px] ${mutedText}`}>
                    Hesaplanan hedef oranlar ile manuel bağımsız bölüm tahsislerinizi karşılaştırın; farklı paylaşım senaryolarını kıyaslayın.
                  </p>
                </div>
              </div>
              <span>{isScenarioPanelOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}</span>
            </button>

            {isScenarioPanelOpen && (
              <div className="p-5 space-y-4">
                {/* Hedef Oran vs Fiili Tahsis Ayrımı ve Görsel Paylaşım Çubuğu */}
                <div className={`grid grid-cols-1 lg:grid-cols-3 gap-4 items-center p-4 rounded-2xl border ${innerCardBg}`}>
                  <div className="space-y-1.5 lg:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                      <span className={isDark ? 'text-emerald-300' : 'text-emerald-800'}>
                        Arsa Malikleri (Manuel Tahsis): %{shareAudit.actualOwnerSharePct.toFixed(1)} ({shareAudit.ownerUnitsCount} bölüm • {Math.round(shareAudit.ownerArea)} m²)
                      </span>
                      <span className={isDark ? 'text-indigo-300' : 'text-indigo-800'}>
                        Müteahhit: %{shareAudit.actualContractorSharePct.toFixed(1)} ({shareAudit.contractorUnitsCount} bölüm • {Math.round(shareAudit.contractorArea)} m²)
                      </span>
                    </div>
                    <div className={`h-3 w-full rounded-full overflow-hidden flex ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, shareAudit.actualOwnerSharePct))}%` }}
                      />
                      <div
                        className="h-full bg-indigo-600 transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, shareAudit.actualContractorSharePct))}%` }}
                      />
                    </div>
                    <div className={`flex flex-wrap items-center gap-3 text-[11px] pt-1 ${mutedText}`}>
                      <span>
                        <strong className={strongText}>Otomatik Hedef Oran:</strong> %{shareAudit.targetContractorRate} Müteahhit / %{100 - shareAudit.targetContractorRate} Malik
                      </span>
                      <span>•</span>
                      <span>
                        <strong className={strongText}>Fiili Tahsis:</strong> %{shareAudit.actualContractorSharePct.toFixed(1)} Müteahhit / %{shareAudit.actualOwnerSharePct.toFixed(1)} Malik
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border ${
                      isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                    }`}>
                      <span className={`text-[11px] font-bold ${mutedText}`}>Hedef Müteahhit %:</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={params.contractorShareRate ?? 50}
                        onChange={(e) => {
                          const rate = Math.max(0, Math.min(100, parseFloat(e.target.value) || 0));
                          updateParam('contractorShareRate', rate);
                          if (onCalculate) onCalculate();
                        }}
                        className={`w-16 text-xs font-mono font-bold text-right px-1.5 py-1 rounded-lg border ${inputBg}`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAutoAllocateByRate(params.contractorShareRate ?? 50)}
                      className="px-3 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-all cursor-pointer"
                      title="Üst katlardan başlayarak hedef yüzdeye en yakın bağımsız bölümleri otomatik müteahhit payına işaretler"
                    >
                      Hedefe Göre Otomatik Bölüm Seç
                    </button>
                  </div>
                </div>

                {/* Paylaşım Senaryosu Karşılaştırma Tablosu */}
                <div className={`overflow-x-auto border rounded-2xl ${tableWrapperBorder}`}>
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className={`border-b text-[10px] font-bold uppercase tracking-wider ${tableHeadBg}`}>
                        <th className="py-2.5 px-3">Senaryo (Müteahhit / Malik)</th>
                        <th className="py-2.5 px-3 text-right">Müteahhit (Yaklaşık)</th>
                        <th className="py-2.5 px-3 text-right">Malik (Yaklaşık)</th>
                        <th className="py-2.5 px-3 text-right">Tahmini Müteahhit Hasılatı</th>
                        <th className="py-2.5 px-3 text-right">Maliyet Karşılama</th>
                        <th className="py-2.5 px-3 text-center">Uygula</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y font-mono ${tableDivide}`}>
                      {scenarioRows.map((row) => (
                        <tr
                          key={row.rate}
                          className={
                            row.isCurrentTarget
                              ? isDark
                                ? 'bg-indigo-950/50 font-bold'
                                : 'bg-indigo-50/70 font-bold'
                              : isDark
                              ? 'hover:bg-slate-800/50'
                              : 'hover:bg-slate-50'
                          }
                        >
                          <td className="py-2 px-3 font-sans">
                            <span className={`font-bold ${strongText}`}>%{row.rate} / %{row.ownerRate}</span>
                            {row.isCurrentTarget && (
                              <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-indigo-600 text-white font-bold">
                                Aktif Hedef
                              </span>
                            )}
                          </td>
                          <td className={`py-2 px-3 text-right ${isDark ? 'text-indigo-300' : 'text-indigo-800'}`}>
                            ~{row.projContractorUnits} Bölüm • {row.projContractorArea.toLocaleString('tr-TR')} m²
                          </td>
                          <td className={`py-2 px-3 text-right ${isDark ? 'text-emerald-300' : 'text-emerald-800'}`}>
                            ~{row.projOwnerUnits} Bölüm • {row.projOwnerArea.toLocaleString('tr-TR')} m²
                          </td>
                          <td className={`py-2 px-3 text-right ${strongText}`}>
                            {row.projContractorValue.toLocaleString('tr-TR')} ₺
                          </td>
                          <td className="py-2 px-3 text-right">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                row.costCoverageRatio >= 120
                                  ? isDark
                                    ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/60'
                                    : 'bg-emerald-100 text-emerald-800'
                                  : row.costCoverageRatio >= 100
                                  ? isDark
                                    ? 'bg-amber-950/60 text-amber-300 border border-amber-800/60'
                                    : 'bg-amber-100 text-amber-800'
                                  : isDark
                                  ? 'bg-rose-950/60 text-rose-300 border border-rose-800/60'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              %{row.costCoverageRatio}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-center font-sans">
                            <div className="flex items-center justify-center gap-1.5">
                              {!row.isCurrentTarget && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateParam('contractorShareRate', row.rate);
                                    if (onCalculate) onCalculate();
                                  }}
                                  className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                                    isDark
                                      ? 'bg-slate-900 border-slate-700 hover:bg-indigo-950/60 text-indigo-300'
                                      : 'bg-white border-slate-200 hover:bg-indigo-50 text-indigo-700'
                                  }`}
                                >
                                  Hedef Yap
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleAutoAllocateByRate(row.rate)}
                                className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                                  isDark
                                    ? 'bg-indigo-950/50 hover:bg-indigo-900/60 text-indigo-200 border-indigo-700/70'
                                    : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
                                }`}
                              >
                                Bölüm Ata
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
          )}

          {/* 2. KAT DAĞILIMI, BAĞIMSIZ BÖLÜM PAYLAŞIM TABLOSU VE BİNA ŞEMASI */}
          <div
            id="stage3FlatsMatrixSection"
            tabIndex={-1}
            className={`order-2 rounded-3xl border ${cardBg} shadow-sm overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-indigo-500`}
          >
        <div className={`w-full px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b ${accordionStaticHeaderBg}`}>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsOwnersGridOpen(!isOwnersGridOpen)}
              className="flex items-center gap-2.5 text-left cursor-pointer group"
            >
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${isDark ? 'bg-purple-500/20 text-purple-300' : 'bg-purple-100 text-purple-700'}`}>
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-xs font-bold uppercase tracking-wider ${titleText}`}>
                    2. Kat Dağılımı, Bağımsız Bölüm Paylaşımı &amp; Ödeme Planı
                  </span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className={`text-[11px] font-semibold font-mono tabular-nums ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
                    {params.flats.length} Bağımsız Bölüm · {contractorFlats.length} Müteahhit · {ownerFlats.length} Malik
                  </span>
                </div>
                <p className={`text-[11px] ${mutedText}`}>
                  Kat dağılımını, bina paylaşım şemasını, malik/müteahhit tahsisini, merkezi arsa payını, peşinat ve 6306 desteklerini tek merkezden yönetin.
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            {/* Görünüm Modu Değiştirici */}
            <div className={`flex items-center p-1 border rounded-xl shadow-xs ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'}`}>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
                title="Kompakt Excel Tablo Görünümü"
              >
                <TableIcon className="w-3.5 h-3.5" />
                <span>Tablo (Excel)</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
                title="Kart Görünümü"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Kartlar</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('schematic')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'schematic'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
                title="Kat Bazlı Bina Paylaşım Şeması (PNG/PDF)"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Bina Şeması</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsOwnersGridOpen(!isOwnersGridOpen)}
              className="p-2 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
            >
              {isOwnersGridOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {isOwnersGridOpen && (
          <div className="p-5 sm:p-6 space-y-4">
            {/* 1. BİRLEŞTİRİLMİŞ KOMPAKT KONTROL & FİLTRE ÇUBUĞU */}
            <div className="space-y-3">
              {/* Satır 1: Arama + Kat + Durum + Sıralama + Toplu İşlemler */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Bölüm no, malik adı soyadı veya TC ile ara..."
                    className={`w-full text-xs pl-9 pr-8 py-2 rounded-xl border ${inputBg}`}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Aramayı temizle"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Kat Filtresi */}
                <select
                  aria-label="Kat filtresi"
                  value={effectiveFloorFilter}
                  onChange={(e) => setSelectedFloorFilter(e.target.value)}
                  className={`text-xs px-3 py-2 rounded-xl border font-medium whitespace-nowrap ${inputBg}`}
                >
                  <option value="all">Tüm Katlar</option>
                  {groupedFloorsAll.map(([floor, floorItems]) => {
                    const floorNum = Number(floor);
                    const floorLabel =
                      floorNum === 0
                        ? 'Zemin Kat'
                        : floorNum < 0
                        ? `${Math.abs(floorNum)}. Bodrum Kat`
                        : `${floorNum}. Kat`;
                    return (
                      <option key={floor} value={floor}>
                        {floorLabel} ({floorItems.length})
                      </option>
                    );
                  })}
                </select>

                {/* Finansal Durum Filtresi */}
                <select
                  aria-label="Ödeme ve destek durumu filtresi"
                  value={financialFilter}
                  onChange={(e) => setFinancialFilter(e.target.value as FinancialStatusFilter)}
                  className={`text-xs px-3 py-2 rounded-xl border font-medium whitespace-nowrap ${inputBg}`}
                >
                  <option value="all">Tüm Ödeme Durumları</option>
                  <option value="withDebt">
                    Borcu Olanlar ({ownerFlats.filter((f) => f.netRemainingDebt > 0).length})
                  </option>
                  <option value="paid">
                    Borcu Kapananlar ({ownerFlats.filter((f) => f.netRemainingDebt <= 0).length})
                  </option>
                  <option value="withCredit">
                    6306 Destekli ({ownerFlats.filter((f) => (f.usedCredit || 0) > 0 || (f.usedGrant || 0) > 0).length})
                  </option>
                </select>

                {/* Sıralama Seçici */}
                <select
                  aria-label="Sıralama"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortType)}
                  className={`text-xs px-3 py-2 rounded-xl border font-medium whitespace-nowrap ${inputBg}`}
                >
                  <option value="id_asc">Kat &amp; Bölüm (Alttan Üste)</option>
                  <option value="id_desc">Kat &amp; Bölüm (Üstten Alta)</option>
                  <option value="name_asc">Malik Adı (A - Z)</option>
                  <option value="area_desc">Brüt Alan (Büyükten Küçüğe)</option>
                  <option value="area_asc">Brüt Alan (Küçükten Büyüğe)</option>
                  <option value="debt_desc">Kalan Borç (En Yüksek)</option>
                  <option value="debt_asc">Kalan Borç (En Düşük)</option>
                </select>

                {/* Birleşik Toplu İşlemler & Paylaşım Araçları Açılır Butonu */}
                <button
                  type="button"
                  onClick={() => setIsBulkControlOpen(!isBulkControlOpen)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
                    isBulkControlOpen
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700'
                      : 'bg-slate-50 hover:bg-indigo-50 text-slate-800 hover:text-indigo-700 border-slate-200 hover:border-indigo-200'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Toplu İşlemler &amp; Paylaşım</span>
                  {isBulkControlOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* Satır 2: Segmentli Kategori Sekmeleri + Tablo Sütun Odak Modu */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div
                  className={`inline-flex items-center gap-1 p-1 rounded-xl border flex-wrap ${
                    isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100/90 border-slate-200/80'
                  }`}
                  role="tablist"
                  aria-label="Bölüm kategorisi filtresi"
                >
                  {(
                    [
                      { id: 'all', label: `Tümü (${params.flats.length})` },
                      { id: 'owners', label: `Malikler (${ownerFlats.length})` },
                      { id: 'contractor', label: `Müteahhit (${contractorFlats.length})` },
                      {
                        id: 'shops',
                        label: `Dükkanlar (${
                          params.flats.filter(
                            (f) => f.flatType === 'shop' || f.flatType === 'basement_shop'
                          ).length
                        })`,
                      },
                    ] as const
                  ).map((tab) => {
                    const isActive = activeFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveFilter(tab.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          isActive
                            ? isDark
                              ? 'bg-slate-800 text-white shadow-2xs'
                              : 'bg-white text-slate-900 shadow-2xs'
                            : isDark
                            ? 'text-slate-400 hover:text-slate-100'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                  {shareAudit.unassignedCount > 0 && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeFilter === 'unassigned'}
                      onClick={() =>
                        setActiveFilter(activeFilter === 'unassigned' ? 'all' : 'unassigned')
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        activeFilter === 'unassigned'
                          ? 'bg-amber-600 text-white shadow-2xs'
                          : isDark
                          ? 'text-amber-300 hover:bg-amber-500/15'
                          : 'text-amber-800 hover:bg-amber-100/70'
                      }`}
                    >
                      Atanmamış ({shareAudit.unassignedCount})
                    </button>
                  )}
                </div>

                {/* Tablo Sütun Odak Modu (yalnızca Tablo görünümünde) */}
                {viewMode === 'table' && (
                  <div className="flex items-center gap-2">
                    <span className={`text-[11px] font-semibold hidden sm:inline ${mutedText}`}>
                      Sütun Odağı:
                    </span>
                    <div
                      className={`inline-flex items-center gap-1 p-1 rounded-xl border ${
                        isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100/90 border-slate-200/80'
                      }`}
                      role="tablist"
                      aria-label="Tablo sütun görünümü"
                    >
                      {(
                        [
                          { id: 'distribution', label: 'Kat & Paylaşım' },
                          { id: 'finance', label: 'Ödeme & Destek' },
                          { id: 'all', label: 'Tüm Sütunlar' },
                        ] as const
                      ).map((preset) => {
                        const isActive = tableColumnPreset === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => setTableColumnPreset(preset.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              isActive
                                ? 'bg-indigo-600 text-white shadow-2xs'
                                : isDark
                                ? 'text-slate-400 hover:text-slate-100'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* BİRLEŞİK TOPLU İŞLEMLER & PAYLAŞIM PANELİ (Kat Dağılımı + Peşinat/Hibe/Kredi) */}
              {isBulkControlOpen && (
                <div
                  className={`p-4 rounded-2xl border space-y-4 ${
                    isDark
                      ? 'bg-slate-950/90 border-slate-800 text-slate-100'
                      : 'bg-slate-50/90 border-slate-200 text-slate-800'
                  }`}
                >
                  {/* Alt Bölüm A: Kat Dağılımı & Paylaşım Araçları */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b ${
                      isDark ? 'border-slate-800' : 'border-slate-200/80'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-[11px] font-bold uppercase tracking-wide mr-1 ${mutedText}`}>
                        Kat &amp; Paylaşım:
                      </span>
                      <button
                        type="button"
                        onClick={() => setPendingFloorAction('equalize')}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          isDark
                            ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Alanları Eşitle
                      </button>
                      <button
                        type="button"
                        onClick={handleDistributeLandownerSharesByAssignedArea}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          isDark
                            ? 'border-slate-700 bg-slate-900 text-emerald-300 hover:bg-slate-800'
                            : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        Arsa Paylarını m²’ye Göre Dengele
                      </button>
                      {params.projectModel === 'contractorShare' && (
                        <>
                          <label className={`flex items-center gap-1.5 text-xs font-semibold ${strongText}`}>
                            <span>Müteahhit %</span>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={params.contractorShareRate ?? 50}
                              onChange={(e) => {
                                const rate = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                                updateParam('contractorShareRate', rate);
                                if (onCalculate) onCalculate();
                              }}
                              className={`w-14 px-2 py-1 rounded-lg border font-mono tabular-nums text-xs text-right ${inputBg}`}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => setPendingFloorAction('auto')}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              isDark
                                ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25'
                                : 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                            }`}
                          >
                            Otomatik Paylaştır
                          </button>
                        </>
                      )}
                      {contractorFlats.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPendingFloorAction('owners')}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            isDark
                              ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          Tümünü Maliklere Ata
                        </button>
                      )}
                    </div>
                    {onNavigateToUnits && (
                      <button
                        type="button"
                        onClick={onNavigateToUnits}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                          isDark
                            ? 'border-slate-700 bg-slate-900 text-indigo-300 hover:bg-slate-800'
                            : 'border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50'
                        }`}
                        title="Kat sayısı, katta daire sayısı, bodrum ve dükkân yapısını 3. aşamada düzenle"
                      >
                        <span>3. Aşama: Kat &amp; Bina Ayarları</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Alt Bölüm B: Hibe, Kredi ve Toplu Peşinat */}
                  <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs font-bold flex items-center gap-1.5 ${titleText}`}>
                          <Coins className="w-4 h-4 text-indigo-500" aria-hidden="true" />
                          Peşinat, Hibe ve 6306 Kredi Ayarları
                        </span>
                        <span className={mutedText} aria-hidden="true">·</span>
                        <span className={`text-[11px] font-semibold ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                          Öncelik: 1. Peşinat → 2. Hibe → 3. Kredi
                        </span>
                      </div>
                      <p className={`text-[11px] ${mutedText}`}>
                        Hibe/kredi tutarları Firma Ana Sayfası ayarlarından otomatik gelir; kamu desteği gecikirse finansman öz kaynakla ikame edilir.
                      </p>
                    </div>

                    {/* Toplu Peşinat Belirleme */}
                    <div
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border flex-wrap ${
                        isDark ? 'bg-slate-900 border-slate-700' : 'bg-white border-indigo-200'
                      }`}
                    >
                      <span className={`text-[11px] font-bold ${isDark ? 'text-indigo-300' : 'text-indigo-900'}`}>
                        Toplu Peşinat:
                      </span>
                      <input
                        type="number"
                        step="25000"
                        min="0"
                        value={bulkDownPayment || ''}
                        onChange={(e) => setBulkDownPayment(Math.max(0, parseFloat(e.target.value) || 0))}
                        placeholder="Tutar (TL)"
                        className={`w-24 text-xs px-2 py-1 rounded-lg border font-mono tabular-nums font-bold text-right ${inputBg}`}
                      />
                      <span className="text-[10px] text-slate-400 font-mono">TL</span>
                      <button
                        type="button"
                        onClick={handleApplyBulkDownPayment}
                        className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-[10px] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Uygula
                      </button>
                      <span className={isDark ? 'text-slate-700' : 'text-slate-300'}>|</span>
                      <div className="flex items-center gap-1">
                        {[10, 20, 30].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => handleApplyPercentageDownPaymentToTargets(pct)}
                            className={`px-1.5 py-0.5 font-bold rounded text-[10px] border cursor-pointer ${
                              isDark
                                ? 'bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 border-indigo-500/30'
                                : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                            }`}
                            title={`Tüm hak sahiplerine %${pct} peşinat ata`}
                          >
                            %{pct}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => handleApplyDownPaymentToTargets(0)}
                          className={`px-1.5 py-0.5 font-bold rounded text-[10px] border cursor-pointer ${
                            isDark
                              ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border-rose-500/30'
                              : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                          }`}
                          title="Tüm peşinatları sıfırla (0 TL)"
                        >
                          0 TL
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Hızlı Toplu Destek Butonları */}
                  <div
                    className={`flex items-center justify-between flex-wrap gap-2 pt-2.5 border-t ${
                      isDark ? 'border-slate-800' : 'border-slate-200/60'
                    }`}
                  >
                    <span className={`text-[11px] font-bold ${titleText}`}>Tüm Hak Sahipleri:</span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleToggleAllGrant(true)}
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                          isDark
                            ? 'text-emerald-200 bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-500/40'
                            : 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                        }`}
                      >
                        Tümüne Hibe Aç
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleAllGrant(false)}
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                          isDark
                            ? 'text-slate-300 bg-slate-900 hover:bg-slate-800 border-slate-700'
                            : 'text-slate-600 bg-white hover:bg-slate-100 border-slate-200'
                        }`}
                      >
                        Hibe Kapat
                      </button>
                      <span className={isDark ? 'text-slate-700' : 'text-slate-300'}>|</span>
                      <button
                        type="button"
                        onClick={() => handleToggleAllCredit(true)}
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                          isDark
                            ? 'text-sky-200 bg-sky-500/20 hover:bg-sky-500/30 border-sky-500/40'
                            : 'text-sky-800 bg-sky-50 hover:bg-sky-100 border-sky-200'
                        }`}
                      >
                        Tümüne Kredi Aç
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleAllCredit(false)}
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                          isDark
                            ? 'text-slate-300 bg-slate-900 hover:bg-slate-800 border-slate-700'
                            : 'text-slate-600 bg-white hover:bg-slate-100 border-slate-200'
                        }`}
                      >
                        Kredi Kapat
                      </button>
                    </div>
                  </div>

                  {/* Konut ve Dükkan Destekleri Yan Yana */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div
                      className={`p-3 rounded-xl border space-y-2 ${
                        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-emerald-200/80'
                      }`}
                    >
                      <div className="flex items-center justify-between flex-wrap gap-1">
                        <span className={`text-[11px] font-bold flex items-center gap-1.5 ${isDark ? 'text-emerald-300' : 'text-emerald-950'}`}>
                          <Home className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                          Konut Destekleri
                        </span>
                        <div className="flex items-center gap-1 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleToggleFlatsGrant(true)}
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border cursor-pointer ${
                              isDark
                                ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30 hover:bg-emerald-500/25'
                                : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            Hibe Aç
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleFlatsGrant(false)}
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border cursor-pointer ${
                              isDark
                                ? 'text-slate-300 bg-slate-800 border-slate-700 hover:bg-slate-700'
                                : 'text-slate-600 bg-slate-100 border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            Kapat
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleFlatsCredit(true)}
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border cursor-pointer ${
                              isDark
                                ? 'text-sky-300 bg-sky-500/15 border-sky-500/30 hover:bg-sky-500/25'
                                : 'text-sky-700 bg-sky-50 border-sky-200 hover:bg-sky-100'
                            }`}
                          >
                            Kredi Aç
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleFlatsCredit(false)}
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border cursor-pointer ${
                              isDark
                                ? 'text-slate-300 bg-slate-800 border-slate-700 hover:bg-slate-700'
                                : 'text-slate-600 bg-slate-100 border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            Kapat
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums pt-1">
                        <span className={mutedText}>
                          Hibe: <strong className={isDark ? 'text-emerald-300' : 'text-emerald-700'}>{companySupport.homeGrant.toLocaleString('tr-TR')} TL</strong>
                        </span>
                        <span className={mutedText}>
                          Kredi: <strong className={isDark ? 'text-sky-300' : 'text-sky-700'}>{companySupport.homeCredit.toLocaleString('tr-TR')} TL</strong>
                        </span>
                      </div>
                    </div>

                    <div
                      className={`p-3 rounded-xl border space-y-2 ${
                        isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-amber-200/80'
                      }`}
                    >
                      <div className="flex items-center justify-between flex-wrap gap-1">
                        <span className={`text-[11px] font-bold flex items-center gap-1.5 ${isDark ? 'text-amber-300' : 'text-amber-950'}`}>
                          <Store className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                          Dükkan (Ticari) Destekleri
                        </span>
                        <div className="flex items-center gap-1 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleToggleShopsGrant(true)}
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border cursor-pointer ${
                              isDark
                                ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30 hover:bg-emerald-500/25'
                                : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            Hibe Aç
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleShopsGrant(false)}
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border cursor-pointer ${
                              isDark
                                ? 'text-slate-300 bg-slate-800 border-slate-700 hover:bg-slate-700'
                                : 'text-slate-600 bg-slate-100 border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            Kapat
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleShopsCredit(true)}
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border cursor-pointer ${
                              isDark
                                ? 'text-sky-300 bg-sky-500/15 border-sky-500/30 hover:bg-sky-500/25'
                                : 'text-sky-700 bg-sky-50 border-sky-200 hover:bg-sky-100'
                            }`}
                          >
                            Kredi Aç
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleShopsCredit(false)}
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border cursor-pointer ${
                              isDark
                                ? 'text-slate-300 bg-slate-800 border-slate-700 hover:bg-slate-700'
                                : 'text-slate-600 bg-slate-100 border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            Kapat
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums pt-1">
                        <span className={mutedText}>
                          Hibe: <strong className={isDark ? 'text-emerald-300' : 'text-emerald-700'}>{companySupport.shopGrant.toLocaleString('tr-TR')} TL</strong>
                        </span>
                        <span className={mutedText}>
                          Kredi: <strong className={isDark ? 'text-sky-300' : 'text-sky-700'}>{companySupport.shopCredit.toLocaleString('tr-TR')} TL</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Toplu Kat Paylaşım İşlemi Onay Şeridi */}
              {pendingFloorAction && (
                <div
                  role="group"
                  aria-label="Toplu kat paylaşım işlemi onayı"
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                    isDark
                      ? 'border-amber-800/70 bg-amber-950/30 text-amber-100'
                      : 'border-amber-200 bg-amber-50 text-amber-950'
                  }`}
                >
                  <p>
                    <strong className="tabular-nums">Tüm katlar · {params.flats.length} bağımsız bölüm</strong>
                    <span className="mt-0.5 block">
                      {pendingFloorAction === 'equalize'
                        ? 'Bölüm alanları kat planına göre yeniden dağıtılacak (manuel arsa payları korunur).'
                        : pendingFloorAction === 'auto'
                        ? `Üst katlardan başlayarak hedef %${params.contractorShareRate ?? 50} oranına en yakın bölümler Müteahhit payına atanacak.`
                        : 'Tüm bağımsız bölümler Arsa Maliklerine atanacak ve merkezi arsa payı eşitlenecek.'}
                    </span>
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingFloorAction(null)}
                      className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                        isDark
                          ? 'border-amber-700 bg-slate-900 text-amber-200 hover:bg-slate-800'
                          : 'border-amber-300 bg-white text-amber-950 hover:bg-amber-100'
                      }`}
                    >
                      Vazgeç
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const action = pendingFloorAction;
                        setPendingFloorAction(null);
                        if (action === 'equalize') {
                          handleEqualizeFloorAreas();
                        } else if (action === 'owners') {
                          handleAssignAllToOwners();
                        } else {
                          handleAutoAllocateByRate(params.contractorShareRate ?? 50);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                    >
                      Uygula
                    </button>
                  </div>
                </div>
              )}

              {/* HAK SAHİPLERİ BRÜT M² UYARI PANELI (Yalnızca metraj aşımı veya 0 m² eksik daire varsa görünür) */}
              {(areaAudit.isOverTotal || areaAudit.zeroOrMissingFlats.length > 0) && (
                <div
                  className={`p-3.5 rounded-2xl border transition-all ${
                    isDark
                      ? 'bg-rose-950/30 border-rose-800/70 text-rose-100'
                      : 'bg-rose-50/70 border-rose-200 text-rose-950'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold uppercase tracking-wide flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-rose-500" aria-hidden="true" />
                          {areaAudit.isOverTotal
                            ? 'Kritik: Bağımsız Bölüm Brüt Alanları Toplam İnşaat Alanını Aşıyor'
                            : `${areaAudit.zeroOrMissingFlats.length} Bağımsız Bölümün m² Bilgisi Eksik`}
                        </span>
                      </div>
                      <p className={`text-[11px] font-medium ${isDark ? 'text-rose-200' : 'text-rose-800'}`}>
                        {areaAudit.isOverTotal
                          ? `Bağımsız bölümlerin brüt alanları toplamı (${areaAudit.totalFlatsArea.toFixed(1)} m²), projenin toplam inşaat alanından (${areaAudit.totalConstructionArea.toFixed(1)} m²) ${Math.abs(areaAudit.difference).toFixed(1)} m² daha fazla.`
                          : `${areaAudit.zeroOrMissingFlats.map((f) => `No ${f.id}`).join(', ')} numaralı bölümlerin m² alanı 0 veya girilmemiş.`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAutoBalanceAreas}
                      className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>Metrajları Otomatik Dengele</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 2. KOMPAKT CANLI METRİK & ARSA PAYI DOĞRULAMA ŞERİDİ */}
            <div
              className={`flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs ${
                isDark
                  ? 'bg-slate-950/70 border-slate-800 text-slate-300'
                  : 'bg-slate-50 border-slate-200/80 text-slate-600'
              }`}
            >
              <div className="flex items-center gap-x-3.5 gap-y-1.5 flex-wrap tabular-nums">
                <span className="font-medium">
                  Gösterilen:{' '}
                  <strong className={`font-mono ${strongText}`}>
                    {filteredMetrics.count} / {filteredMetrics.totalFlatsCount}
                  </strong>{' '}
                  Bağımsız Bölüm
                </span>
                <span className={isDark ? 'text-slate-700' : 'text-slate-300'} aria-hidden="true">·</span>
                <span>
                  Toplam Alan:{' '}
                  <strong className={`font-mono ${strongText}`}>
                    {filteredMetrics.totalArea.toLocaleString('tr-TR')} m²
                  </strong>
                </span>
                <span className={isDark ? 'text-slate-700' : 'text-slate-300'} aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <span>Arsa Payı:</span>
                  <strong
                    className={`font-mono ${
                      filteredMetrics.isLandShareBalanced
                        ? isDark
                          ? 'text-emerald-400'
                          : 'text-emerald-700'
                        : isDark
                        ? 'text-amber-300'
                        : 'text-amber-700'
                    }`}
                  >
                    {filteredMetrics.allFlatsLandShareSum}/{filteredMetrics.targetDenominator}
                    {filteredMetrics.isLandShareBalanced ? ' ✓' : ''}
                  </strong>
                  {!filteredMetrics.isLandShareBalanced && params.flats.length > 0 && (
                    <button
                      type="button"
                      onClick={handleDistributeLandownerSharesByAssignedArea}
                      className={`text-[11px] font-bold underline cursor-pointer ${
                        isDark ? 'text-indigo-300 hover:text-indigo-200' : 'text-indigo-700 hover:text-indigo-900'
                      }`}
                      title="Tüm bağımsız bölümlerin arsa paylarını m² oranına göre paydaya eşitle"
                    >
                      Dengele
                    </button>
                  )}
                </span>
                <span className={isDark ? 'text-slate-700' : 'text-slate-300'} aria-hidden="true">·</span>
                <span>
                  Peşinat:{' '}
                  <strong className={`font-mono ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                    {filteredMetrics.totalDownPayment.toLocaleString('tr-TR')} TL
                  </strong>
                </span>
                <span className={isDark ? 'text-slate-700' : 'text-slate-300'} aria-hidden="true">·</span>
                <span>
                  Kalan Borç:{' '}
                  <strong className={`font-mono ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                    {filteredMetrics.totalDebt.toLocaleString('tr-TR')} TL
                  </strong>
                </span>
                {filteredMetrics.totalSupport > 0 && (
                  <>
                    <span className={isDark ? 'text-slate-700' : 'text-slate-300'} aria-hidden="true">·</span>
                    <span>
                      6306 Destek:{' '}
                      <strong className={`font-mono ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        {filteredMetrics.totalSupport.toLocaleString('tr-TR')} TL
                      </strong>
                    </span>
                  </>
                )}
              </div>

              {(searchQuery || activeFilter !== 'all' || financialFilter !== 'all' || effectiveFloorFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveFilter('all');
                    setFinancialFilter('all');
                    setSelectedFloorFilter('all');
                  }}
                  className={`text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    isDark ? 'text-indigo-300 hover:text-indigo-200' : 'text-indigo-600 hover:text-indigo-800'
                  }`}
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Filtreleri Sıfırla</span>
                </button>
              )}
            </div>

            {/* BAĞLAMSAL HIZLI EYLEM ÇUBUĞU (SEÇİLEN DAİRELER İÇİN TOPLU İŞLEM) */}
            {selectedFlatIds.size > 0 && (
              <div className="sticky top-0 z-20 mb-3 p-3 bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 text-white rounded-2xl shadow-lg border border-indigo-700 flex flex-wrap items-center justify-between gap-3 animate-fade-in">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-indigo-500 flex items-center justify-center text-xs font-black text-white shadow-xs">
                    {selectedFlatIds.size}
                  </span>
                  <div>
                    <div className="font-extrabold text-xs text-white flex items-center gap-1.5">
                      <span>Bağımsız Bölüm Seçildi</span>
                      <span className="text-[10px] text-indigo-300 font-normal">({filteredFlats.length} filtrelenen içinden)</span>
                    </div>
                    <span className="text-[10px] text-indigo-200 block">Aşağıdaki eylemleri seçilenlere anında uygulayın</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap text-xs">
                  {/* Peşinat Hızlı Kısayolları */}
                  <div className="flex items-center gap-1 bg-white/10 px-2.5 py-1 rounded-xl border border-white/15">
                    <span className="text-[10px] font-bold text-indigo-200">Peşinat:</span>
                    <button
                      type="button"
                      onClick={() => handleApplyPercentageDownPaymentToTargets(10)}
                      className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold transition-all cursor-pointer"
                      title="Seçilenlere imalat maliyetinin %10'u kadar peşinat ata"
                    >
                      %10
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyPercentageDownPaymentToTargets(20)}
                      className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold transition-all cursor-pointer"
                      title="Seçilenlere imalat maliyetinin %20'si kadar peşinat ata"
                    >
                      %20
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyPercentageDownPaymentToTargets(30)}
                      className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold transition-all cursor-pointer"
                      title="Seçilenlere imalat maliyetinin %30'u kadar peşinat ata"
                    >
                      %30
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyDownPaymentToTargets(0)}
                      className="px-2 py-0.5 rounded bg-rose-600/90 hover:bg-rose-600 text-white text-[10px] font-bold transition-all cursor-pointer"
                      title="Seçilenlerin peşinatını 0 TL yap"
                    >
                      0 ₺
                    </button>
                  </div>

                  {/* Hibe Aç/Kapat */}
                  <div className="flex items-center gap-1 bg-white/10 px-2.5 py-1 rounded-xl border border-white/15">
                    <span className="text-[10px] font-bold text-emerald-300">Hibe:</span>
                    <button
                      type="button"
                      onClick={() => handleToggleGrantTargets(true)}
                      className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer transition-all"
                    >
                      ✓ Aç
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleGrantTargets(false)}
                      className="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 text-[10px] font-bold cursor-pointer transition-all"
                    >
                      ✕ Kapat
                    </button>
                  </div>

                  {/* Kredi Aç/Kapat */}
                  <div className="flex items-center gap-1 bg-white/10 px-2.5 py-1 rounded-xl border border-white/15">
                    <span className="text-[10px] font-bold text-sky-300">Kredi:</span>
                    <button
                      type="button"
                      onClick={() => handleToggleCreditTargets(true)}
                      className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold cursor-pointer transition-all"
                    >
                      ✓ Aç
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCreditTargets(false)}
                      className="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 text-[10px] font-bold cursor-pointer transition-all"
                    >
                      ✕ Kapat
                    </button>
                  </div>

                  {/* Şerefiye */}
                  <div className="flex items-center gap-1 bg-white/10 px-2.5 py-1 rounded-xl border border-white/15">
                    <span className="text-[10px] font-bold text-purple-200">Şerefiye:</span>
                    <button
                      type="button"
                      onClick={() => handleAdjustSerefiyeTargets(0.05)}
                      className="px-1.5 py-0.5 rounded bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-bold cursor-pointer"
                      title="Seçilenlerin şerefiyesini %5 artır"
                    >
                      +%5
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustSerefiyeTargets(-0.05)}
                      className="px-1.5 py-0.5 rounded bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-bold cursor-pointer"
                      title="Seçilenlerin şerefiyesini %5 azalt"
                    >
                      -%5
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustSerefiyeTargets(1.0, true)}
                      className="px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 text-[10px] font-bold cursor-pointer"
                      title="Seçilenleri 1.00 standart şerefiyeye getir"
                    >
                      1.00
                    </button>
                  </div>

                  {/* Seçimi Kaldır */}
                  <button
                    type="button"
                    onClick={() => setSelectedFlatIds(new Set())}
                    className="px-2.5 py-1 rounded-xl bg-white/20 hover:bg-white/30 text-white text-[11px] font-bold transition-all cursor-pointer"
                  >
                    Seçimi Temizle
                  </button>
                </div>
              </div>
            )}

            {/* 3. BİNA PAYLAŞIM ŞEMASI / EXCEL TABLO / KART GÖRÜNÜMÜ */}
            {viewMode === 'schematic' ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className={`flex items-center gap-2 text-xs font-semibold ${titleText}`}>
                      <span>Şema içeriği</span>
                      <select
                        value={schematicDetailMode}
                        onChange={(e) => setSchematicDetailMode(e.target.value as 'financial' | 'architectural')}
                        className={`min-h-9 rounded-lg border px-3 text-xs font-semibold ${inputBg}`}
                      >
                        <option value="architectural">Mimari görünüm</option>
                        <option value="financial">Mali detaylar</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => exportSchematic('png')}
                      className={`min-h-9 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${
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
                      className={`min-h-9 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                        isDark
                          ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      PDF indir
                    </button>
                  </div>
                  <span className={`text-xs ${mutedText}`}>
                    Detay düzenlemek için karta, Malik ↔ Müteahhit geçişi için pay butonuna tıklayın.
                  </span>
                </div>

                {visibleSchematicFloors.length === 0 ? (
                  <p className={`py-8 text-center text-xs ${mutedText}`}>Seçili filtreye uygun bağımsız bölüm bulunamadı.</p>
                ) : (
                  <div className={`overflow-x-auto rounded-2xl border p-2 sm:p-4 ${isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'}`}>
                    <div
                      ref={schematicRef}
                      style={{ backgroundColor: '#f8fafc', padding: '18px' }}
                      className="mx-auto min-w-[540px] max-w-4xl rounded-xl border border-slate-200"
                    >
                      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900">Bina paylaşım şeması</h4>
                          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {filteredMetrics.count} Bağımsız Bölüm · {filteredMetrics.totalArea.toLocaleString('tr-TR')} m²
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-700">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-xs bg-white border border-slate-400 inline-block" />
                            <span>Malik Konut ({ownerFlats.filter((f) => f.flatType !== 'shop' && f.flatType !== 'basement_shop').length})</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-xs bg-amber-100 border border-amber-500 inline-block" />
                            <span>Müteahhit ({contractorFlats.length})</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-xs bg-sky-100 border border-sky-400 inline-block" />
                            <span>Ticari Dükkan</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-xs bg-indigo-100 border border-indigo-400 inline-block" />
                            <span>Zemin+Bodrum Eklentili</span>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col w-full border border-slate-200 rounded-xl overflow-hidden bg-white">
                        {visibleSchematicFloors.map(([floor, floorItems]) => {
                          const sortedItems = [...floorItems].sort((a, b) => a.flat.id - b.flat.id);
                          const floorNum = Number(floor);
                          const floorAreaSum = Math.round(
                            sortedItems.reduce((sum, it) => sum + (it.flat.area || 0), 0) * 10
                          ) / 10;
                          const isMansard = sortedItems.some(
                            (it) =>
                              it.flat.flatType === 'mansard' ||
                              (it.flat.description || '').toLowerCase().includes('mansart')
                          );

                          return (
                            <div
                              key={floor}
                              className="flex min-h-[88px] border-b last:border-b-0 border-slate-200"
                            >
                              <div className="w-28 shrink-0 flex flex-col items-end justify-center pr-3 pl-2 border-r border-slate-200 bg-slate-50 select-none">
                                <div
                                  className={`text-[11px] font-bold tracking-tight ${
                                    floorNum === 0
                                      ? 'text-slate-900'
                                      : floorNum < 0
                                      ? 'text-slate-600'
                                      : 'text-slate-700'
                                  }`}
                                >
                                  {floorNum === 0
                                    ? 'Zemin Kat'
                                    : floorNum > 0
                                    ? isMansard
                                      ? `${floorNum}. Kat (Mansart)`
                                      : `${floorNum}. Kat`
                                    : `${Math.abs(floorNum)}. Bodrum`}
                                </div>
                                <div className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5">
                                  {floorAreaSum} m²
                                </div>
                              </div>

                              <div
                                style={{
                                  backgroundColor:
                                    floorNum < 0 ? '#f8fafc' : floorNum === 0 ? '#f8fafc' : '#ffffff',
                                }}
                                className="flex-1 flex flex-wrap sm:flex-nowrap gap-2.5 p-2.5 relative transition-colors"
                              >
                                {sortedItems.map(({ flat, calc, isContractor, linkedOwner }) => {
                                  const ownerDisplayLabel = isContractor
                                    ? 'Müteahhit'
                                    : linkedOwner?.name || flat.name || `Malik ${flat.id}`;
                                  const isFlatSelected = selectedFlatId === flat.id;

                                  const getFlatStyles = () => {
                                    if (isContractor)
                                      return { backgroundColor: '#fffbeb', borderColor: '#f59e0b', color: '#78350f' };
                                    if (flat.flatType === 'shop' && flat.hasBasementAnnex)
                                      return { backgroundColor: '#eef2ff', borderColor: '#6366f1', color: '#312e81' };
                                    if (flat.flatType === 'shop' || flat.flatType === 'basement_shop')
                                      return { backgroundColor: '#f0f9ff', borderColor: '#38bdf8', color: '#0c4a6e' };
                                    if (flat.flatType === 'mansard' || flat.flatType === 'duplex')
                                      return { backgroundColor: '#faf5ff', borderColor: '#c084fc', color: '#581c87' };
                                    if (flat.flatType === 'basement_flat' || floorNum < 0)
                                      return { backgroundColor: '#f1f5f9', borderColor: '#94a3b8', color: '#334155' };
                                    return { backgroundColor: '#ffffff', borderColor: '#cbd5e1', color: '#0f172a' };
                                  };

                                  const flatStyle = getFlatStyles();
                                  const unitTypeCaption =
                                    flat.flatType === 'shop' && flat.hasBasementAnnex
                                      ? 'Zemin + Bodrum Eklenti'
                                      : flat.flatType === 'shop'
                                      ? 'Zemin Dükkan'
                                      : flat.flatType === 'basement_shop'
                                      ? 'Bodrum İşyeri'
                                      : flat.flatType === 'basement_flat'
                                      ? 'Bodrum Daire'
                                      : flat.flatType === 'mansard'
                                      ? 'Mansart Konut'
                                      : flat.flatType === 'duplex'
                                      ? 'Çatı Dubleksi'
                                      : 'Konut';

                                  return (
                                    <div
                                      key={flat.id}
                                      role="button"
                                      tabIndex={0}
                                      onClick={() => setSelectedFlatId(flat.id)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          setSelectedFlatId(flat.id);
                                        }
                                      }}
                                      style={{
                                        backgroundColor: flatStyle.backgroundColor,
                                        borderColor: isFlatSelected ? '#4f46e5' : flatStyle.borderColor,
                                        color: flatStyle.color,
                                        borderWidth: isFlatSelected || isContractor ? '2px' : '1.5px',
                                        borderStyle: 'solid',
                                      }}
                                      className="flex min-h-[82px] min-w-[140px] flex-1 flex-col justify-between rounded-xl p-2.5 cursor-pointer transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                                      title={`No ${flat.id} (${ownerDisplayLabel}) detay kartını aç`}
                                    >
                                      <div className="flex items-start justify-between gap-1.5 w-full">
                                        <div className="flex flex-col text-left overflow-hidden">
                                          <span
                                            className="text-[11px] font-bold leading-snug text-slate-900 truncate"
                                            title={ownerDisplayLabel}
                                          >
                                            No {flat.id} · {ownerDisplayLabel}
                                          </span>
                                          <span className="text-[10px] font-medium text-slate-600 leading-tight mt-0.5 truncate">
                                            {unitTypeCaption}
                                          </span>
                                        </div>

                                        <button
                                          type="button"
                                          aria-pressed={isContractor}
                                          aria-label={`${ownerDisplayLabel} payını ${isContractor ? 'Malik' : 'Müteahhit'} olarak değiştir`}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleToggleSchematicShare(flat.id, isContractor);
                                          }}
                                          className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                                            isContractor
                                              ? 'bg-amber-600 text-white hover:bg-amber-700'
                                              : 'bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200'
                                          }`}
                                        >
                                          {isContractor ? 'Müteahhit' : 'Malik'}
                                        </button>
                                      </div>

                                      <div className="flex items-center justify-between gap-1.5 mt-2 pt-1.5 border-t border-slate-200/80">
                                        <div className="inline-flex items-center gap-1 text-[10.5px] font-mono font-bold text-slate-800 tabular-nums">
                                          {flat.flatType === 'shop' || flat.flatType === 'basement_shop' ? (
                                            <Store className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                          ) : (
                                            <Home className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                          )}
                                          <span>{flat.area} m²</span>
                                        </div>
                                        {(() => {
                                          const den = flat.landShareDenominator || defaultShareDenominator;
                                          const pct =
                                            calc?.landShareRatio !== undefined && calc.landShareRatio > 0
                                              ? calc.landShareRatio
                                              : flat.landShareNumerator !== undefined && flat.landShareNumerator > 0 && den > 0
                                              ? (flat.landShareNumerator / den) * 100
                                              : 0;
                                          return pct > 0 ? (
                                            <span className="text-[10px] font-mono font-semibold text-slate-600 tabular-nums">
                                              %{pct.toFixed(1)}
                                            </span>
                                          ) : null;
                                        })()}
                                      </div>

                                      {schematicDetailMode === 'financial' && calc && !isContractor && (
                                        <div className="mt-1.5 pt-1.5 border-t border-slate-200/80 flex flex-col gap-0.5 text-[10px] font-mono tabular-nums">
                                          <div className="flex items-center justify-between text-slate-600">
                                            <span>
                                              {new Intl.NumberFormat('tr-TR').format(Math.round(calc.effectiveUnitPrice || 0))} ₺/m²
                                            </span>
                                            <span className="font-bold text-slate-900">
                                              {((calc.grossPay || 0) / 1_000_000).toFixed(2)}M ₺
                                            </span>
                                          </div>
                                          <div className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded font-bold text-center">
                                            Kalan: {new Intl.NumberFormat('tr-TR').format(Math.round(calc.netRemainingDebt || 0))} ₺
                                          </div>
                                        </div>
                                      )}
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
                )}
              </div>
            ) : viewMode === 'table' ? (
              (() => {
                const showTypeCol = tableColumnPreset === 'distribution' || tableColumnPreset === 'all';
                const showTcCol = tableColumnPreset === 'all';
                const showAreaCol = tableColumnPreset === 'distribution' || tableColumnPreset === 'all';
                const showSerefiyeCol =
                  Boolean(params.enableSerefiye) &&
                  (tableColumnPreset === 'distribution' || tableColumnPreset === 'all');
                const showLandShareCol = tableColumnPreset === 'distribution' || tableColumnPreset === 'all';
                const showFinanceCols = tableColumnPreset === 'finance' || tableColumnPreset === 'all';
                const showLandShareDiffCol =
                  Boolean(params.enableLandShareBalancing) &&
                  (tableColumnPreset === 'finance' || tableColumnPreset === 'all');

                const totalVisibleCols =
                  4 + // Checkbox, Bölüm, Tahsis & Hak Sahibi, İşlem
                  (showTypeCol ? 1 : 0) +
                  (showTcCol ? 1 : 0) +
                  (showAreaCol ? 1 : 0) +
                  (showSerefiyeCol ? 1 : 0) +
                  (showLandShareCol ? 1 : 0) +
                  (showFinanceCols ? 5 : 0) + // Peşinat, Hibe, Kredi, İmalat Bedeli, Kalan Net Borç
                  (showLandShareDiffCol ? 1 : 0);

                const stickyHeadBg = isDark ? 'bg-slate-900' : 'bg-slate-100';
                const stickyFootBg = isDark ? 'bg-slate-900 border-slate-700' : 'bg-slate-100 border-slate-300';

                return (
                  <div className={`overflow-x-auto border ${tableWrapperBorder} rounded-2xl max-h-[680px] overflow-y-auto`}>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className={`sticky top-0 font-bold tracking-wide z-20 border-b text-[11px] ${tableHeadBg}`}>
                        <tr>
                          <th className={`p-2.5 w-10 text-center sticky left-0 z-30 ${stickyHeadBg}`}>
                            <input
                              type="checkbox"
                              checked={selectedFlatIds.size === filteredFlats.length && filteredFlats.length > 0}
                              onChange={toggleSelectAllFiltered}
                              title="Tümünü Seç / Kaldır"
                              className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                            />
                          </th>
                          <th
                            className={`p-2.5 w-24 min-w-[92px] text-center sticky left-10 z-30 border-r ${
                              isDark ? 'border-slate-800' : 'border-slate-200'
                            } ${stickyHeadBg}`}
                          >
                            Bölüm
                          </th>
                          {showTypeCol && (
                            <th className="p-2.5 min-w-[152px] text-left">Bölüm Tipi</th>
                          )}
                          <th className="p-2.5 min-w-[210px]">Tahsis Tarafı &amp; Hak Sahibi</th>
                          {showTcCol && (
                            <th className="p-2.5 w-32 min-w-[128px] text-center">T.C. Kimlik</th>
                          )}
                          {showAreaCol && (
                            <th className="p-2.5 w-32 min-w-[126px] text-right">Brüt / Net (m²)</th>
                          )}
                          {showSerefiyeCol && (
                            <th className="p-2.5 w-24 text-center">Şerefiye</th>
                          )}
                          {showLandShareCol && (
                            <th className="p-2.5 w-36 min-w-[138px] text-center">Arsa Payı &amp; %</th>
                          )}
                          {showFinanceCols && (
                            <>
                              <th className="p-2.5 w-28 text-right">Peşinat</th>
                              <th className="p-2.5 w-24 text-center">
                                <div className="flex flex-col items-center leading-tight">
                                  <span>Hibe</span>
                                  <span className={`text-[10px] font-mono font-normal ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                                    {((params.grantAmountPerFlat !== undefined ? params.grantAmountPerFlat : 700000) / 1000).toFixed(0)}k ₺
                                  </span>
                                </div>
                              </th>
                              <th className="p-2.5 w-24 text-center">
                                <div className="flex flex-col items-center leading-tight">
                                  <span>Kredi</span>
                                  <span className={`text-[10px] font-mono font-normal ${isDark ? 'text-sky-400' : 'text-sky-700'}`}>
                                    {((params.creditAmountPerFlat !== undefined ? params.creditAmountPerFlat : 700000) / 1000).toFixed(0)}k ₺
                                  </span>
                                </div>
                              </th>
                              <th className="p-2.5 w-36 min-w-[136px] text-right">İmalat Bedeli</th>
                            </>
                          )}
                          {showLandShareDiffCol && (
                            <th className="p-2.5 w-28 text-right">Mahsuplaşma</th>
                          )}
                          {showFinanceCols && (
                            <th className="p-2.5 w-32 min-w-[116px] text-right">Kalan Borç</th>
                          )}
                          <th
                            className={`p-2.5 w-24 text-center sticky right-0 z-30 border-l ${
                              isDark ? 'border-slate-800' : 'border-slate-200'
                            } ${stickyHeadBg}`}
                          >
                            İşlem
                          </th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${tableDivide} font-medium`}>
                        {filteredFlats.length === 0 ? (
                          <tr>
                            <td colSpan={totalVisibleCols} className={`p-8 text-center font-medium ${mutedText}`}>
                              Arama ve filtre kriterlerine uygun bağımsız bölüm bulunamadı.
                            </td>
                          </tr>
                        ) : (
                          filteredFlats.map(({ flat, originalIndex, calc, isContractor, linkedOwner, isUnassigned }, flatIdx) => {
                            const isSelected = selectedFlatId === flat.id;
                            const netDebt = calc?.netRemainingDebt || 0;
                            const isPaid = !isContractor && netDebt <= 0;
                            const serefiyePct = Math.round(((flat.serefiyeMultiplier || 1.0) - 1.0) * 100);
                            const landShareDiff = calc?.landShareDifference || 0;
                            const floorKey = String(flat.floorNumber ?? 0);
                            const isFloorCollapsed = collapsedFloors.has(floorKey);
                            const floorSummary = floorSummariesMap.get(floorKey);

                            const prevFlat = flatIdx > 0 ? filteredFlats[flatIdx - 1].flat : null;
                            const isFloorGroupedSort = sortBy === 'id_asc' || sortBy === 'id_desc';
                            const showFloorHeader =
                              isFloorGroupedSort &&
                              (!prevFlat || (prevFlat.floorNumber ?? 0) !== (flat.floorNumber ?? 0));

                            const rowBgClass = isSelected
                              ? isDark
                                ? 'bg-indigo-950/60'
                                : 'bg-indigo-50'
                              : isContractor
                              ? isDark
                                ? 'bg-amber-950/20 hover:bg-amber-950/35'
                                : 'bg-amber-50/30 hover:bg-amber-50/60'
                              : isPaid
                              ? isDark
                                ? 'bg-emerald-950/15 hover:bg-emerald-950/30'
                                : 'bg-emerald-50/20 hover:bg-emerald-50/40'
                              : isDark
                              ? 'bg-slate-900 hover:bg-slate-800/70'
                              : 'bg-white hover:bg-slate-50/90';

                            const stickyCellBgClass = isSelected
                              ? isDark
                                ? 'bg-indigo-950'
                                : 'bg-indigo-50'
                              : isContractor
                              ? isDark
                                ? 'bg-slate-900'
                                : 'bg-amber-50/50'
                              : isDark
                              ? 'bg-slate-900'
                              : 'bg-white';

                            const areaTooltip = calc
                              ? [
                                  `Toplam Brüt: ${calc.totalGrossArea} m²`,
                                  `İç Net Alan: ${calc.netArea} m²`,
                                  `Ortak Alan Payı: +${calc.commonAreaShare} m²`,
                                  `Balkon / Teras: ${calc.balconyAreaShare > 0 ? `+${calc.balconyAreaShare} m²` : 'Yok'}`,
                                  calc.cantileverAreaShare > 0 ? `Çıkma Dahil: ${calc.cantileverAreaShare} m²` : null,
                                  flat.multiFloorLabel || calc.multiFloorLabel || null,
                                ]
                                  .filter(Boolean)
                                  .join('\n')
                              : undefined;

                            const showInlineUnitPriceEditor =
                              !isContractor &&
                              (editingUnitPriceFlatId === flat.id || Boolean(flat.manualUnitPrice));

                            return (
                              <React.Fragment key={`flat-fragment-${flat.id}`}>
                                {showFloorHeader && (
                                  <tr
                                    key={`floor-header-${floorKey}-${flat.id}`}
                                    className={isDark ? 'bg-slate-800/80 text-slate-100' : 'bg-slate-100/95 text-slate-800'}
                                  >
                                    <td
                                      colSpan={totalVisibleCols}
                                      className={`py-2 px-3.5 border-y ${
                                        isDark ? 'border-slate-700' : 'border-slate-200'
                                      }`}
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2.5 flex-wrap">
                                          <button
                                            type="button"
                                            onClick={() => toggleFloorCollapse(floorKey)}
                                            className={`inline-flex items-center gap-1.5 font-bold text-xs cursor-pointer ${
                                              isDark ? 'text-slate-100 hover:text-indigo-300' : 'text-slate-900 hover:text-indigo-700'
                                            }`}
                                            aria-expanded={!isFloorCollapsed}
                                          >
                                            {isFloorCollapsed ? (
                                              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                                            ) : (
                                              <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                                            )}
                                            <Building2 className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                                            <span>
                                              {flat.floorNumber === 0
                                                ? 'Zemin Kat'
                                                : flat.floorNumber && flat.floorNumber < 0
                                                ? `${Math.abs(flat.floorNumber)}. Bodrum Kat`
                                                : flat.flatType === 'mansard' || (flat.description || '').toLowerCase().includes('mansart')
                                                ? `${flat.floorNumber}. Kat (Mansart)`
                                                : `${flat.floorNumber}. Kat`}
                                            </span>
                                          </button>
                                          {floorSummary && (
                                            <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                                              · {floorSummary.count} Bölüm · {floorSummary.area.toLocaleString('tr-TR')} m²
                                              {floorSummary.ownerCount > 0 ? ` · ${floorSummary.ownerCount} Malik` : ''}
                                              {floorSummary.contractorCount > 0 ? ` · ${floorSummary.contractorCount} Müteahhit` : ''}
                                              {floorSummary.landShareSum > 0 ? ` · ${floorSummary.landShareSum}/${defaultShareDenominator} Pay` : ''}
                                            </span>
                                          )}
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => toggleSelectFloor(flat.floorNumber)}
                                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md border cursor-pointer transition-colors whitespace-nowrap ${
                                            isDark
                                              ? 'bg-slate-900 hover:bg-slate-700 text-slate-200 border-slate-700'
                                              : 'bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-200'
                                          }`}
                                        >
                                          Bu Katı Seç / Kaldır
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                )}

                                {!(isFloorGroupedSort && isFloorCollapsed) && (
                                  <tr key={flat.id} className={`transition-colors ${rowBgClass}`}>
                                    {/* Çoklu Seçim Checkbox (Sabit Sol) */}
                                    <td className={`p-2 text-center sticky left-0 z-10 ${stickyCellBgClass}`}>
                                      <input
                                        type="checkbox"
                                        checked={selectedFlatIds.has(flat.id)}
                                        onChange={() => toggleSelectFlat(flat.id)}
                                        className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                                      />
                                    </td>

                                    {/* Bölüm No, Kat & Rol (Sabit Sol) */}
                                    <td
                                      className={`p-2 text-center sticky left-10 z-10 border-r ${
                                        isDark ? 'border-slate-800' : 'border-slate-200/80'
                                      } ${stickyCellBgClass}`}
                                    >
                                      <div className="flex flex-col items-center leading-tight">
                                        <span className={`font-bold font-mono text-xs tabular-nums ${strongText}`}>
                                          No {flat.id}
                                        </span>
                                        <span className={`text-[10px] font-medium mt-0.5 whitespace-nowrap ${mutedText}`}>
                                          {flat.flatType === 'shop' && flat.hasBasementAnnex
                                            ? 'Zemin+Bodrum'
                                            : flat.floorNumber === 0
                                            ? 'Zemin Kat'
                                            : flat.floorNumber && flat.floorNumber < 0
                                            ? `${Math.abs(flat.floorNumber)}. Bodrum`
                                            : flat.flatType === 'mansard'
                                            ? `${flat.floorNumber || params.floorCount}. Kat (M)`
                                            : `${flat.floorNumber !== undefined ? `${flat.floorNumber}. Kat` : '-'}`}
                                        </span>
                                        <span
                                          className={`text-[10px] font-bold mt-0.5 ${
                                            isContractor
                                              ? isDark
                                                ? 'text-amber-400'
                                                : 'text-amber-700'
                                              : isDark
                                              ? 'text-indigo-300'
                                              : 'text-indigo-700'
                                          }`}
                                        >
                                          {isContractor ? 'Müteahhit' : 'Malik'}
                                        </span>
                                      </div>
                                    </td>

                                    {/* Bölüm Tipi Seçimi */}
                                    {showTypeCol && (
                                      <td className="p-2">
                                        <select
                                          value={resolveFlatTypeSelectValue(flat)}
                                          onChange={(e) =>
                                            handleFlatTypeSelectChange(
                                              originalIndex,
                                              flat,
                                              e.target.value as FlatTypeSelectValue
                                            )
                                          }
                                          className={`text-[11px] px-2 py-1.5 rounded-lg border font-semibold w-full min-w-[144px] text-left cursor-pointer ${
                                            flat.flatType === 'shop' || flat.flatType === 'basement_shop'
                                              ? isDark
                                                ? 'bg-amber-950/50 border-amber-700/70 text-amber-200'
                                                : 'bg-amber-50 border-amber-300 text-amber-900'
                                              : inputBg
                                          }`}
                                        >
                                          {FLAT_TYPE_SELECT_OPTIONS.map((opt) => (
                                            <option key={opt.value} value={opt.value}>
                                              {opt.shortLabel}
                                            </option>
                                          ))}
                                        </select>
                                      </td>
                                    )}

                                    {/* Tahsis Tarafı & Hak Sahibi (4. Aşama Malik Defterinden Alınır) */}
                                    <td className="p-2">
                                      <div className="space-y-1">
                                        <div className="flex items-center gap-1">
                                          <select
                                            value={isContractor ? '__CONTRACTOR__' : (linkedOwner?.id || '')}
                                            onChange={(e) => handleAssignFlatTarget(flat.id, e.target.value)}
                                            className={`w-full text-[11px] px-2 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                                              isContractor
                                                ? isDark
                                                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                                                  : 'bg-amber-50 border-amber-200 text-amber-900'
                                                : linkedOwner
                                                ? isDark
                                                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                                                  : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                                                : isUnassigned
                                                ? isDark
                                                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                                                  : 'bg-amber-50 border-amber-300 text-amber-900'
                                                : inputBg
                                            }`}
                                            title="Kayıtlı maliklerden seçin veya Müteahhit Payına tahsis edin"
                                          >
                                            <option value="">— Atanmamış —</option>
                                            <option value="__CONTRACTOR__">Müteahhit Payı</option>
                                            {landowners.map((owner) => (
                                              <option key={owner.id} value={owner.id}>
                                                {formatLandownerDisplayName(owner)} (%{formatSharePercentLabel(getOwnerSharePercent(owner))})
                                              </option>
                                            ))}
                                          </select>
                                          {onNavigateToLandowners && (
                                            <button
                                              type="button"
                                              onClick={onNavigateToLandowners}
                                              className={`p-1.5 rounded-lg border shrink-0 cursor-pointer ${
                                                isDark
                                                  ? 'bg-slate-800 hover:bg-indigo-500/20 text-slate-300 hover:text-indigo-200 border-slate-700'
                                                  : 'bg-slate-50 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 border-slate-200'
                                              }`}
                                              title="Malik bilgilerini Malik Kayıt Defterinde düzenle"
                                            >
                                              <Edit3 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>

                                        {landowners.length === 0 && !isContractor && onNavigateToLandowners && (
                                          <button
                                            type="button"
                                            onClick={onNavigateToLandowners}
                                            className={`text-[10px] font-semibold underline cursor-pointer ${
                                              isDark ? 'text-indigo-300 hover:text-indigo-200' : 'text-indigo-700 hover:text-indigo-900'
                                            }`}
                                          >
                                            Kayıt defterinden malik tanımla →
                                          </button>
                                        )}

                                        {linkedOwner && !isContractor && (() => {
                                          const linkedOwnerUnitCount = params.flats.filter(
                                            (f) =>
                                              f.ownerId === linkedOwner.id &&
                                              !(params.contractorFlatIds?.includes(f.id) || f.isContractorShare)
                                          ).length;
                                          const metaParts: string[] = [];
                                          if (linkedOwnerUnitCount > 1) metaParts.push(`${linkedOwnerUnitCount} Bölüm`);
                                          if (linkedOwner.phone) metaParts.push(linkedOwner.phone);
                                          if (linkedOwner.specialAgreement) metaParts.push(linkedOwner.specialAgreement);
                                          if (metaParts.length === 0) return null;
                                          return (
                                            <div
                                              className={`text-[10px] truncate max-w-[240px] ${mutedText}`}
                                              title={metaParts.join(' · ')}
                                            >
                                              {metaParts.join(' · ')}
                                            </div>
                                          );
                                        })()}
                                      </div>
                                    </td>

                                    {/* T.C. Kimlik No (Malik Kayıt Defterinden Salt Okunur Senkron) */}
                                    {showTcCol && (
                                      <td className="p-2 text-center">
                                        {isContractor || !linkedOwner ? (
                                          <span className={`text-xs font-mono ${mutedText}`}>—</span>
                                        ) : linkedOwner.tcOrTaxNo?.trim() ? (
                                          <span
                                            className={`inline-block min-w-[110px] text-xs font-mono tabular-nums font-semibold ${strongText}`}
                                            title="Malik Kayıt Defterinden alınmaktadır"
                                          >
                                            {linkedOwner.tcOrTaxNo.trim()}
                                          </span>
                                        ) : onNavigateToLandowners ? (
                                          <button
                                            type="button"
                                            onClick={onNavigateToLandowners}
                                            className={`text-[10px] font-medium underline cursor-pointer whitespace-nowrap ${
                                              isDark ? 'text-slate-400 hover:text-indigo-300' : 'text-slate-500 hover:text-indigo-700'
                                            }`}
                                            title="T.C. / Vergi No bilgisini Malik Kayıt Defterinde girin"
                                          >
                                            Kayıt defterinde girin
                                          </button>
                                        ) : (
                                          <span className={`text-[11px] ${mutedText}`}>Girilmedi</span>
                                        )}
                                      </td>
                                    )}

                                    {/* Brüt / Net Alan (Kompakt 2 satır + zengin tooltip) */}
                                    {showAreaCol && (
                                      <td className="p-2 text-right" title={areaTooltip}>
                                        <div className="flex flex-col items-end gap-0.5">
                                          <div className="flex items-center justify-end gap-1">
                                            <input
                                              type="number"
                                              step="0.5"
                                              min="1"
                                              value={flat.area || ''}
                                              onChange={(e) =>
                                                handleFlatChange(
                                                  originalIndex,
                                                  'area',
                                                  Math.max(1, parseFloat(e.target.value) || 0)
                                                )
                                              }
                                              className={`w-16 text-xs px-1.5 py-1 rounded-lg border font-mono tabular-nums font-bold text-right ${inputBg}`}
                                            />
                                            <span className={`text-[10px] ${mutedText}`}>m²</span>
                                          </div>
                                          {calc && (
                                            <div className={`text-[10px] font-mono tabular-nums whitespace-nowrap ${mutedText}`}>
                                              Net{' '}
                                              <span className={`font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                                                {calc.netArea}
                                              </span>
                                              {calc.balconyAreaShare > 0 ? ` · Blk ${calc.balconyAreaShare}` : ''}
                                            </div>
                                          )}
                                          {flat.hasBasementAnnex && flat.groundFloorArea !== undefined && (
                                            <div className={`text-[9.5px] font-mono tabular-nums whitespace-nowrap ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                                              Z:{flat.groundFloorArea} + B:{flat.basementAnnexArea || 0} m²
                                            </div>
                                          )}
                                        </div>
                                      </td>
                                    )}

                                    {/* Şerefiye Çarpanı */}
                                    {showSerefiyeCol && (
                                      <td className="p-2 text-center">
                                        <div className="flex flex-col items-center gap-0.5">
                                          <input
                                            type="number"
                                            step="0.01"
                                            min="0.5"
                                            max="2.5"
                                            value={flat.serefiyeMultiplier !== undefined ? flat.serefiyeMultiplier : 1.0}
                                            onChange={(e) =>
                                              handleFlatChange(
                                                originalIndex,
                                                'serefiyeMultiplier',
                                                Math.max(0.5, parseFloat(e.target.value) || 1.0)
                                              )
                                            }
                                            className={`w-16 text-xs px-1 py-1 rounded-lg border font-mono tabular-nums text-center font-bold ${
                                              isDark
                                                ? 'bg-amber-950/40 border-amber-700/70 text-amber-200'
                                                : 'bg-amber-50/70 border-amber-300 text-amber-950'
                                            }`}
                                          />
                                          <span
                                            className={`text-[10px] font-mono tabular-nums font-semibold ${
                                              serefiyePct > 0
                                                ? isDark
                                                  ? 'text-emerald-400'
                                                  : 'text-emerald-700'
                                                : serefiyePct < 0
                                                ? isDark
                                                  ? 'text-amber-300'
                                                  : 'text-amber-700'
                                                : mutedText
                                            }`}
                                          >
                                            {serefiyePct > 0 ? `+${serefiyePct}%` : `${serefiyePct}%`}
                                          </span>
                                        </div>
                                      </td>
                                    )}

                                    {/* Arsa Payı & Hisse % */}
                                    {showLandShareCol && (
                                      <td className="p-2 text-center">
                                        <div className="flex flex-col items-center gap-1 font-mono tabular-nums text-xs">
                                          <div className="flex items-center justify-center gap-1">
                                            <input
                                              type="number"
                                              min="0"
                                              value={flat.landShareNumerator !== undefined ? flat.landShareNumerator : ''}
                                              onChange={(e) =>
                                                handleFlatChange(
                                                  originalIndex,
                                                  'landShareNumerator',
                                                  Math.max(0, parseInt(e.target.value, 10) || 0)
                                                )
                                              }
                                              disabled={isContractor}
                                              placeholder="0"
                                              title="Bağımsız bölüm tapu arsa payı — malik hissesiyle senkronize edilir"
                                              className={`w-14 text-xs px-1 py-1 rounded-lg border text-center font-bold ${
                                                isContractor
                                                  ? isDark
                                                    ? 'bg-slate-800/60 text-slate-500 border-transparent'
                                                    : 'bg-slate-100 text-slate-400 border-transparent'
                                                  : isDark
                                                  ? 'bg-emerald-950/40 border-emerald-700/70 text-emerald-200'
                                                  : 'bg-emerald-50/60 border-emerald-300 text-emerald-950'
                                              }`}
                                            />
                                            <span className={`text-[10px] ${mutedText}`}>
                                              /{flat.landShareDenominator || defaultShareDenominator}
                                            </span>
                                          </div>
                                          {!isContractor && linkedOwner && (
                                            <div className="flex items-center justify-center gap-1 text-[10px]">
                                              <span className={`font-sans ${mutedText}`}>Hisse:</span>
                                              <input
                                                type="number"
                                                step="0.5"
                                                min="0"
                                                max="100"
                                                value={Number(getOwnerSharePercent(linkedOwner).toFixed(2))}
                                                onChange={(e) =>
                                                  handleInlineUpdateLandowner(linkedOwner.id, {
                                                    sharePercent: Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)),
                                                  })
                                                }
                                                title={`${linkedOwner.name} toplam arsa hisse yüzdesi (Gerçek: %${getOwnerSharePercent(linkedOwner).toLocaleString('tr-TR', { maximumFractionDigits: 6 })})`}
                                                className={`w-14 px-1 py-0.5 rounded border text-right font-mono text-[10px] font-bold ${inputBg}`}
                                              />
                                              <span className={`font-bold ${mutedText}`}>%</span>
                                            </div>
                                          )}
                                        </div>
                                      </td>
                                    )}

                                    {/* Finansal Sütunlar */}
                                    {showFinanceCols && (
                                      <>
                                        {/* Peşinat */}
                                        <td className="p-2 text-right">
                                          <div className="flex items-center justify-end gap-1">
                                            <input
                                              type="number"
                                              step="10000"
                                              min="0"
                                              value={flat.downPayment || ''}
                                              onChange={(e) =>
                                                handleFlatChange(
                                                  originalIndex,
                                                  'downPayment',
                                                  Math.max(0, parseFloat(e.target.value) || 0)
                                                )
                                              }
                                              disabled={isContractor}
                                              placeholder="0"
                                              className={`w-20 text-xs px-1.5 py-1.5 rounded-lg border font-mono tabular-nums text-right ${
                                                isContractor
                                                  ? isDark
                                                    ? 'bg-slate-800/60 text-slate-500 border-transparent'
                                                    : 'bg-slate-100 text-slate-400 border-transparent'
                                                  : `${inputBg} font-bold`
                                              }`}
                                            />
                                            <span className={`text-[10px] ${mutedText}`}>₺</span>
                                          </div>
                                        </td>

                                        {/* Hibe */}
                                        <td className="p-2 text-center">
                                          <div className="inline-flex flex-col items-center justify-center select-none">
                                            <input
                                              type="checkbox"
                                              checked={
                                                !calc?.grantBlockedByOwnerLimit &&
                                                (flat.useGrant !== undefined ? flat.useGrant : (flat.useTransformationCredit ?? false))
                                              }
                                              onChange={(e) => handleToggleFlatGrant(originalIndex, e.target.checked)}
                                              disabled={isContractor}
                                              className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 disabled:opacity-40 cursor-pointer"
                                            />
                                            {calc && (calc.usedGrant || 0) > 0 ? (
                                              <span className={`text-[10px] font-mono tabular-nums font-semibold mt-0.5 whitespace-nowrap ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                                                -{(calc.usedGrant || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺
                                              </span>
                                            ) : calc?.grantBlockedByOwnerLimit ? (
                                              <div className="flex flex-col items-center mt-0.5 gap-0.5">
                                                <span className={`text-[9px] font-semibold whitespace-nowrap ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                                                  No {calc.grantUsedOnFlatId}’de
                                                </span>
                                                <button
                                                  type="button"
                                                  onClick={() => handleTransferGrantToFlat(flat.id)}
                                                  className={`text-[9px] font-bold underline cursor-pointer whitespace-nowrap ${
                                                    isDark ? 'text-indigo-300 hover:text-indigo-200' : 'text-indigo-700 hover:text-indigo-900'
                                                  }`}
                                                  title="Malikin tek hibe hakkını bu bağımsız bölüme taşı"
                                                >
                                                  Buraya Taşı
                                                </button>
                                              </div>
                                            ) : (
                                              <span className={`text-[10px] mt-0.5 ${mutedText}`}>—</span>
                                            )}
                                          </div>
                                        </td>

                                        {/* Kredi */}
                                        <td className="p-2 text-center">
                                          <div className="inline-flex flex-col items-center justify-center select-none">
                                            <input
                                              type="checkbox"
                                              checked={!calc?.creditBlockedByOwnerLimit && !!flat.useCredit}
                                              onChange={(e) => handleToggleFlatCredit(originalIndex, e.target.checked)}
                                              disabled={isContractor}
                                              className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 border-slate-300 disabled:opacity-40 cursor-pointer"
                                            />
                                            {calc && (calc.usedCredit || 0) > 0 ? (
                                              <span className={`text-[10px] font-mono tabular-nums font-semibold mt-0.5 whitespace-nowrap ${isDark ? 'text-sky-400' : 'text-sky-700'}`}>
                                                -{(calc.usedCredit || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺
                                              </span>
                                            ) : calc?.creditBlockedByOwnerLimit ? (
                                              <div className="flex flex-col items-center mt-0.5 gap-0.5">
                                                <span className={`text-[9px] font-semibold whitespace-nowrap ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                                                  No {calc.creditUsedOnFlatId}’de
                                                </span>
                                                <button
                                                  type="button"
                                                  onClick={() => handleTransferCreditToFlat(flat.id)}
                                                  className={`text-[9px] font-bold underline cursor-pointer whitespace-nowrap ${
                                                    isDark ? 'text-indigo-300 hover:text-indigo-200' : 'text-indigo-700 hover:text-indigo-900'
                                                  }`}
                                                  title="Malikin tek kredi hakkını bu bağımsız bölüme taşı"
                                                >
                                                  Buraya Taşı
                                                </button>
                                              </div>
                                            ) : (
                                              <span className={`text-[10px] mt-0.5 ${mutedText}`}>—</span>
                                            )}
                                          </div>
                                        </td>

                                        {/* İmalat Bedeli + İsteğe Bağlı Özel Birim Fiyat */}
                                        <td className="p-2 text-right font-mono tabular-nums">
                                          {calc ? (
                                            <div className="flex flex-col items-end gap-0.5">
                                              <div className={`font-bold ${strongText}`}>
                                                {calc.grossPay.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺
                                              </div>
                                              {showInlineUnitPriceEditor ? (
                                                <div className="flex items-center justify-end gap-1">
                                                  <input
                                                    type="number"
                                                    step="500"
                                                    value={flat.manualUnitPrice || ''}
                                                    onChange={(e) => {
                                                      const val = parseFloat(e.target.value) || 0;
                                                      handleFlatChange(originalIndex, 'manualUnitPrice', val > 0 ? val : undefined);
                                                    }}
                                                    onBlur={() => {
                                                      if (!flat.manualUnitPrice) setEditingUnitPriceFlatId(null);
                                                    }}
                                                    placeholder={`${Math.round(calc.unitPrice || results.grossCostPerSqM)}`}
                                                    title="Bölüme özel m² birim maliyeti (TL)"
                                                    className={`w-20 text-[10px] font-mono px-1.5 py-0.5 rounded border text-right font-bold ${
                                                      flat.manualUnitPrice
                                                        ? isDark
                                                          ? 'bg-amber-950/60 border-amber-500 text-amber-200'
                                                          : 'bg-amber-50 border-amber-400 text-amber-900'
                                                        : inputBg
                                                    }`}
                                                  />
                                                  <span className={`text-[9px] font-sans ${mutedText}`}>₺/m²</span>
                                                </div>
                                              ) : (
                                                <div className="flex items-center justify-end gap-1">
                                                  <span className={`text-[10px] ${mutedText}`}>
                                                    {(calc.unitPrice || results.grossCostPerSqM).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺/m²
                                                  </span>
                                                  {!isContractor && (
                                                    <button
                                                      type="button"
                                                      onClick={() => setEditingUnitPriceFlatId(flat.id)}
                                                      className={`p-0.5 rounded cursor-pointer ${mutedText} hover:text-indigo-500`}
                                                      title="Bu bölüme özel ₺/m² birim fiyatı tanımla"
                                                    >
                                                      <Edit3 className="w-3 h-3" />
                                                    </button>
                                                  )}
                                                </div>
                                              )}
                                            </div>
                                          ) : (
                                            <span className={mutedText}>—</span>
                                          )}
                                        </td>
                                      </>
                                    )}

                                    {/* Arsa Payı Mahsuplaşma Dengesi */}
                                    {showLandShareDiffCol && (
                                      <td className="p-2 text-right font-mono tabular-nums text-xs">
                                        {isContractor ? (
                                          <span className={mutedText}>—</span>
                                        ) : landShareDiff > 0 ? (
                                          <span className={`font-bold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                                            +{landShareDiff.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺
                                          </span>
                                        ) : landShareDiff < 0 ? (
                                          <span className={`font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                                            {landShareDiff.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺
                                          </span>
                                        ) : (
                                          <span className={mutedText}>0 ₺</span>
                                        )}
                                      </td>
                                    )}

                                    {/* Kalan Net Borç */}
                                    {showFinanceCols && (
                                      <td className="p-2 text-right font-mono tabular-nums">
                                        {isContractor ? (
                                          <span className={`text-[11px] font-semibold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                                            Müteahhitte
                                          </span>
                                        ) : isPaid ? (
                                          <span className={`font-bold inline-flex items-center justify-end gap-1 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                                            <Check className="w-3.5 h-3.5" />
                                            <span>0 ₺</span>
                                          </span>
                                        ) : (
                                          <span className={`font-extrabold ${strongText}`}>
                                            {netDebt.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺
                                          </span>
                                        )}
                                      </td>
                                    )}

                                    {/* Detay Kartı & A4 Rapor (Sabit Sağ) */}
                                    <td
                                      className={`p-2 text-center sticky right-0 z-10 border-l ${
                                        isDark ? 'border-slate-800' : 'border-slate-200/80'
                                      } ${stickyCellBgClass}`}
                                    >
                                      <div className="flex items-center justify-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => setSelectedFlatId(flat.id)}
                                          className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                            isSelected
                                              ? 'bg-indigo-600 text-white'
                                              : isDark
                                              ? 'bg-slate-800 hover:bg-indigo-500/25 text-slate-200 border border-slate-700'
                                              : 'bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200'
                                          }`}
                                          title="Ödeme ve bölüm detay kartını aç"
                                        >
                                          {isSelected ? 'Açık' : 'Kart'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleOpenReport(flat.id)}
                                          className={`p-1 rounded-lg border transition-colors cursor-pointer ${
                                            isDark
                                              ? 'text-slate-300 hover:text-indigo-300 hover:bg-slate-800 border-slate-700'
                                              : 'text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 border-slate-200'
                                          }`}
                                          title={`Bölüm ${flat.id} Resmi A4 Taahhütnamesini Yazdır / PDF`}
                                        >
                                          <Printer className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })
                        )}
                      </tbody>

                      {/* SABİT ALT TOPLAM SATIRI (Sütun Hizalı) */}
                      {filteredFlats.length > 0 && (
                        <tfoot className={`sticky bottom-0 z-20 border-t-2 font-bold text-[11px] font-mono tabular-nums ${stickyFootBg}`}>
                          <tr>
                            <td className={`p-2.5 sticky left-0 z-30 ${stickyHeadBg}`} />
                            <td
                              className={`p-2.5 text-center sticky left-10 z-30 border-r font-sans ${
                                isDark ? 'border-slate-800 text-slate-200' : 'border-slate-200 text-slate-800'
                              } ${stickyHeadBg}`}
                            >
                              Toplam
                            </td>
                            {showTypeCol && (
                              <td className={`p-2.5 font-sans ${mutedText}`}>
                                {filteredMetrics.count} Bölüm
                              </td>
                            )}
                            <td className={`p-2.5 font-sans ${mutedText}`}>
                              {filteredMetrics.uniqueOwnerCount} Malik ({filteredMetrics.ownerUnitsCount} Bölüm) ·{' '}
                              {filteredMetrics.contractorUnitsCount} Müteahhit
                            </td>
                            {showTcCol && <td className="p-2.5" />}
                            {showAreaCol && (
                              <td className={`p-2.5 text-right ${strongText}`}>
                                {filteredMetrics.totalArea.toLocaleString('tr-TR')} m²
                              </td>
                            )}
                            {showSerefiyeCol && <td className="p-2.5" />}
                            {showLandShareCol && (
                              <td className="p-2.5 text-center">
                                {filteredMetrics.isFiltered ? (
                                  <div className="leading-tight">
                                    <span className={mutedText}>
                                      Filtre: {filteredMetrics.totalLandShareNumerator}/{filteredMetrics.targetDenominator}
                                    </span>
                                    <span
                                      className={`block text-[10px] ${
                                        filteredMetrics.isLandShareBalanced
                                          ? isDark
                                            ? 'text-emerald-400'
                                            : 'text-emerald-700'
                                          : isDark
                                          ? 'text-amber-300'
                                          : 'text-amber-700'
                                      }`}
                                    >
                                      (Tümü: {filteredMetrics.allFlatsLandShareSum}/{filteredMetrics.targetDenominator}
                                      {filteredMetrics.isLandShareBalanced ? ' ✓' : ''})
                                    </span>
                                  </div>
                                ) : (
                                  <span
                                    className={
                                      filteredMetrics.isLandShareBalanced
                                        ? isDark
                                          ? 'text-emerald-400'
                                          : 'text-emerald-700'
                                        : isDark
                                        ? 'text-amber-300'
                                        : 'text-amber-700'
                                    }
                                  >
                                    {filteredMetrics.totalLandShareNumerator}/{filteredMetrics.targetDenominator}
                                    {filteredMetrics.isLandShareBalanced ? ' ✓' : ''}
                                  </span>
                                )}
                              </td>
                            )}
                            {showFinanceCols && (
                              <>
                                <td className={`p-2.5 text-right ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                                  {filteredMetrics.totalDownPayment.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺
                                </td>
                                <td className={`p-2.5 text-center ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                                  {filteredMetrics.totalGrant > 0
                                    ? `-${filteredMetrics.totalGrant.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺`
                                    : '0 ₺'}
                                </td>
                                <td className={`p-2.5 text-center ${isDark ? 'text-sky-400' : 'text-sky-700'}`}>
                                  {filteredMetrics.totalCredit > 0
                                    ? `-${filteredMetrics.totalCredit.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺`
                                    : '0 ₺'}
                                </td>
                                <td className={`p-2.5 text-right ${strongText}`}>
                                  {filteredMetrics.totalGrossPay.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺
                                </td>
                              </>
                            )}
                            {showLandShareDiffCol && (
                              <td
                                className={`p-2.5 text-right ${
                                  Math.abs(filteredMetrics.totalLandShareDiff) < 1
                                    ? isDark
                                      ? 'text-emerald-400'
                                      : 'text-emerald-700'
                                    : filteredMetrics.totalLandShareDiff > 0
                                    ? isDark
                                      ? 'text-amber-300'
                                      : 'text-amber-700'
                                    : isDark
                                    ? 'text-sky-400'
                                    : 'text-sky-700'
                                }`}
                              >
                                {Math.abs(filteredMetrics.totalLandShareDiff) < 1
                                  ? '0 ₺'
                                  : `${filteredMetrics.totalLandShareDiff > 0 ? '+' : ''}${filteredMetrics.totalLandShareDiff.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺`}
                              </td>
                            )}
                            {showFinanceCols && (
                              <td className={`p-2.5 text-right ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                                {filteredMetrics.totalDebt.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺
                              </td>
                            )}
                            <td
                              className={`p-2.5 sticky right-0 z-30 border-l ${
                                isDark ? 'border-slate-800' : 'border-slate-200'
                              } ${stickyHeadBg}`}
                            />
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                );
              })()
            ) : (
              /* 4. KART GÖRÜNÜMÜ */
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredFlats.map(({ flat, originalIndex, calc, isContractor, linkedOwner, isUnassigned }) => {
                  const isSelected = selectedFlatId === flat.id;
                  const netDebt = calc?.netRemainingDebt || 0;
                  const cardLabelClass = `block text-[10px] font-bold uppercase tracking-wider ${mutedText}`;

                  return (
                    <div
                      key={flat.id}
                      className={`${innerCardBg} rounded-2xl border p-4 space-y-3 transition-all ${
                        isSelected
                          ? isDark
                            ? 'ring-2 ring-indigo-400 border-indigo-500 bg-indigo-950/30 shadow-md'
                            : 'ring-2 ring-indigo-500 border-indigo-400 bg-indigo-50/30 shadow-md'
                          : isContractor
                          ? isDark
                            ? 'ring-1 ring-amber-500/25 border-amber-700/60'
                            : 'ring-1 ring-amber-500/20 border-amber-300'
                          : isUnassigned
                          ? isDark
                            ? 'border-amber-700/60 bg-amber-950/20'
                            : 'border-amber-300 bg-amber-50/20'
                          : isDark
                          ? 'hover:border-slate-600'
                          : 'hover:border-slate-300'
                      }`}
                    >
                      <div
                        className={`font-bold text-xs flex items-center justify-between gap-2 pb-2 border-b ${
                          isDark ? 'text-slate-100 border-slate-700/80' : 'text-slate-800 border-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 flex-wrap">
                          <input
                            type="checkbox"
                            checked={selectedFlatIds.has(flat.id)}
                            onChange={() => toggleSelectFlat(flat.id)}
                            aria-label={`Bölüm ${flat.id} seç`}
                            className={`w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer ${
                              isDark ? 'border-slate-600 bg-slate-800' : 'border-slate-300'
                            }`}
                            title="Bu bölümü seç"
                          />
                          <span className="font-extrabold">
                            {formatIndependentUnitTitle(flat)}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                              isDark
                                ? 'bg-slate-800 text-slate-200 border-slate-700'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {flat.flatType === 'shop' && flat.hasBasementAnnex
                              ? 'Zemin + Bodrum Eklenti'
                              : flat.floorNumber === 0
                              ? 'Zemin Kat'
                              : flat.floorNumber && flat.floorNumber < 0
                              ? `${Math.abs(flat.floorNumber)}. Bodrum Kat`
                              : flat.flatType === 'mansard'
                              ? `${flat.floorNumber || params.floorCount}. Kat (Mansart)`
                              : `${flat.floorNumber !== undefined ? `${flat.floorNumber}. Kat` : (params.hasGroundFloorShop ? (originalIndex < (params.shopCount || 1) ? 'Zemin' : `${1 + Math.floor((originalIndex - (params.shopCount || 1)) / (params.flatsPerFloor || 2))}. Kat`) : `${1 + Math.floor(originalIndex / (params.flatsPerFloor || 2))}. Kat`)}`}
                          </span>
                          {flat.flatType === 'shop' && flat.hasBasementAnnex && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded-md font-bold border ${
                                isDark
                                  ? 'bg-indigo-950/60 text-indigo-300 border-indigo-800/70'
                                  : 'bg-indigo-100 text-indigo-800 border-indigo-200'
                              }`}
                            >
                              1 Bağımsız + Bağımlı Eklenti
                            </span>
                          )}
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold border ${
                              isContractor
                                ? isDark
                                  ? 'bg-amber-950/50 text-amber-300 border-amber-800/60'
                                  : 'bg-amber-100 text-amber-800 border-amber-200'
                                : isUnassigned
                                ? isDark
                                  ? 'bg-amber-950/50 text-amber-200 border-amber-700/60'
                                  : 'bg-amber-100 text-amber-900 border-amber-300'
                                : flat.flatType === 'shop' || flat.flatType === 'basement_shop'
                                ? isDark
                                  ? 'bg-amber-950/50 text-amber-200 border-amber-700/60'
                                  : 'bg-amber-100 text-amber-900 border-amber-300'
                                : isDark
                                ? 'bg-indigo-950/50 text-indigo-300 border-indigo-800/60'
                                : 'bg-indigo-100 text-indigo-800 border-indigo-200'
                            }`}
                          >
                            {isContractor
                              ? 'Müteahhit'
                              : isUnassigned
                              ? 'Atanmamış'
                              : flat.flatType === 'basement_shop'
                              ? 'Bodrum İşyeri'
                              : flat.flatType === 'shop'
                              ? flat.hasBasementAnnex
                                ? 'Eklentili Dükkan'
                                : 'Zemin Dükkan'
                              : 'Hak Sahibi'}
                          </span>
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`text-[11px] font-semibold font-mono tabular-nums ${mutedText}`}>
                            {flat.area} m²
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedFlatId(flat.id)}
                            className={`flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-lg border transition-all cursor-pointer ${
                              isDark
                                ? 'bg-indigo-950/60 hover:bg-indigo-900/70 text-indigo-300 border-indigo-800/70'
                                : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                            }`}
                            title="Detay Panelini Aç"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Detay</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className={cardLabelClass}>
                            Tahsis Tarafı &amp; Hak Sahibi:
                          </label>
                          {onNavigateToLandowners && (
                            <button
                              type="button"
                              onClick={onNavigateToLandowners}
                              className={`text-[10px] font-semibold underline cursor-pointer ${
                                isDark ? 'text-indigo-300' : 'text-indigo-700'
                              }`}
                            >
                              Kayıt Defterinde Düzenle
                            </button>
                          )}
                        </div>
                        <select
                          value={isContractor ? '__CONTRACTOR__' : (linkedOwner?.id || '')}
                          onChange={(e) => handleAssignFlatTarget(flat.id, e.target.value)}
                          className={`w-full text-xs px-3 py-1.5 rounded-xl border font-bold cursor-pointer ${
                            isContractor
                              ? isDark
                                ? 'bg-amber-950/40 border-amber-700/60 text-amber-200'
                                : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                              : linkedOwner
                              ? isDark
                                ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-200'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : isUnassigned
                              ? isDark
                                ? 'bg-amber-950/40 border-amber-700/60 text-amber-200'
                                : 'bg-amber-50 border-amber-300 text-amber-900'
                              : inputBg
                          }`}
                        >
                          <option value="">— Atanmamış —</option>
                          <option value="__CONTRACTOR__">Müteahhit Payı</option>
                          {landowners.map((owner) => (
                            <option key={owner.id} value={owner.id}>
                              {formatLandownerDisplayName(owner)} (%{formatSharePercentLabel(getOwnerSharePercent(owner))})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className={`${cardLabelClass} mb-1`}>
                            T.C. / Vergi No:
                          </label>
                          <div
                            className={`w-full min-h-8 flex items-center text-xs px-3 py-1.5 rounded-xl border font-mono tabular-nums ${
                              isDark
                                ? 'bg-slate-900/60 border-slate-700/80 text-slate-300'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                            title="Malik Kayıt Defterinden alınmaktadır"
                          >
                            {isContractor || !linkedOwner
                              ? '—'
                              : linkedOwner.tcOrTaxNo?.trim() || 'Girilmedi'}
                          </div>
                        </div>
                        <div>
                          <label className={`${cardLabelClass} mb-1`}>
                            Brüt Alan (m²):
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            min="1"
                            value={flat.area || ''}
                            onChange={(e) =>
                              handleFlatChange(
                                originalIndex,
                                'area',
                                Math.max(1, parseFloat(e.target.value) || 0)
                              )
                            }
                            className={`w-full text-xs px-3 py-1.5 rounded-xl border font-mono ${inputBg}`}
                          />
                        </div>
                      </div>

                      <div>
                        <label className={`${cardLabelClass} mb-1`}>
                          Bağımsız Bölüm Tipi:
                        </label>
                        <select
                          value={resolveFlatTypeSelectValue(flat)}
                          onChange={(e) =>
                            handleFlatTypeSelectChange(
                              originalIndex,
                              flat,
                              e.target.value as FlatTypeSelectValue
                            )
                          }
                          className={`w-full text-xs px-3 py-1.5 rounded-xl border font-bold ${
                            flat.flatType === 'shop' || flat.flatType === 'basement_shop'
                              ? isDark
                                ? 'bg-amber-950/40 border-amber-700/60 text-amber-200'
                                : 'bg-amber-50 border-amber-300 text-amber-800'
                              : inputBg
                          }`}
                        >
                          {FLAT_TYPE_SELECT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.value === 'mansard'
                                ? flat.floorNumber === params.floorCount
                                  ? '🏚️ Mansart (En Üst Kat)'
                                  : '🏚️ Mansart (En Üst Kata Taşınır)'
                                : opt.detailedLabel}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Şerefiye & Arsa Payı (Yalnızca seçenekler aktifken görünür) */}
                      {(params.enableSerefiye || params.enableLandShareBalancing) && (
                        <div className="grid grid-cols-2 gap-2">
                          {params.enableSerefiye ? (
                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <label className={`text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
                                  Şerefiye:
                                </label>
                                <span
                                  className={`text-[9px] font-mono font-bold ${
                                    isDark ? 'text-amber-300' : 'text-amber-700'
                                  }`}
                                >
                                  {Math.round(((flat.serefiyeMultiplier || 1.0) - 1.0) * 100) > 0
                                    ? `+${Math.round(((flat.serefiyeMultiplier || 1.0) - 1.0) * 100)}%`
                                    : `${Math.round(((flat.serefiyeMultiplier || 1.0) - 1.0) * 100)}%`}
                                </span>
                              </div>
                              <input
                                type="number"
                                step="0.01"
                                min="0.5"
                                max="2.5"
                                value={flat.serefiyeMultiplier !== undefined ? flat.serefiyeMultiplier : 1.0}
                                onChange={(e) =>
                                  handleFlatChange(
                                    originalIndex,
                                    'serefiyeMultiplier',
                                    Math.max(0.5, parseFloat(e.target.value) || 1.0)
                                  )
                                }
                                className={`w-full text-xs px-2.5 py-1.5 rounded-xl border font-mono font-bold ${
                                  isDark
                                    ? 'bg-amber-950/30 border-amber-700/60 text-amber-200'
                                    : 'bg-amber-50/50 border-amber-300 text-amber-900'
                                }`}
                              />
                            </div>
                          ) : <div />}

                          {params.enableLandShareBalancing ? (
                            <div>
                              <label className={`${cardLabelClass} mb-1`}>
                                Arsa Payı (KMK):
                              </label>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min="0"
                                  value={flat.landShareNumerator !== undefined ? flat.landShareNumerator : ''}
                                  onChange={(e) =>
                                    handleFlatChange(
                                      originalIndex,
                                      'landShareNumerator',
                                      Math.max(0, parseInt(e.target.value) || 0)
                                    )
                                  }
                                  placeholder="0"
                                  className={`w-full text-xs px-2.5 py-1.5 rounded-xl border font-mono text-center font-bold ${
                                    isDark
                                      ? 'bg-emerald-950/30 border-emerald-700/60 text-emerald-200'
                                      : 'bg-emerald-50/50 border-emerald-300 text-emerald-900'
                                  }`}
                                />
                                <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                  /{flat.landShareDenominator || params.totalLandShareDenominator || 1000}
                                </span>
                              </div>
                            </div>
                          ) : <div />}
                        </div>
                      )}

                      {/* Peşinat & Destekler (Ödeme Önceliği: 1. Peşinat -> 2. Hibe -> 3. Kredi) */}
                      <div className={`space-y-2 pt-2 border-t ${isDark ? 'border-slate-700/80' : 'border-slate-100'}`}>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className={`text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
                              1. Öncelik: Peşinat (TL):
                            </label>
                          </div>
                          <input
                            type="number"
                            step="5000"
                            min="0"
                            value={flat.downPayment || ''}
                            onChange={(e) =>
                              handleFlatChange(
                                originalIndex,
                                'downPayment',
                                Math.max(0, parseFloat(e.target.value) || 0)
                              )
                            }
                            className={`w-full text-xs px-3 py-1.5 rounded-xl border font-mono font-bold ${
                              isDark ? 'text-indigo-300' : 'text-indigo-700'
                            } ${inputBg}`}
                            disabled={isContractor}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          {/* Hibe */}
                          {(() => {
                            const isShop = flat.flatType === 'shop' || flat.flatType === 'basement_shop';
                            const applicableGrant = isShop
                              ? (params.shopGrantAmountPerFlat !== undefined ? params.shopGrantAmountPerFlat : 350000)
                              : (params.grantAmountPerFlat !== undefined ? params.grantAmountPerFlat : 700000);
                            const applicableCredit = isShop
                              ? (params.shopCreditAmountPerFlat !== undefined ? params.shopCreditAmountPerFlat : 350000)
                              : (params.creditAmountPerFlat !== undefined ? params.creditAmountPerFlat : 700000);

                            return (
                              <>
                                <div
                                  className={`p-2 rounded-xl border ${
                                    isDark
                                      ? 'bg-emerald-950/30 border-emerald-800/60'
                                      : 'bg-emerald-50/40 border-emerald-200'
                                  }`}
                                >
                                  <label
                                    className={`flex items-center gap-1.5 text-[10px] font-bold cursor-pointer select-none ${
                                      isDark ? 'text-emerald-200' : 'text-emerald-900'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={
                                        !calc?.grantBlockedByOwnerLimit &&
                                        (flat.useGrant !== undefined ? flat.useGrant : (flat.useTransformationCredit ?? false))
                                      }
                                      onChange={(e) => handleToggleFlatGrant(originalIndex, e.target.checked)}
                                      className="rounded text-emerald-600 focus:ring-emerald-500 w-3.5 h-3.5 cursor-pointer"
                                      disabled={isContractor}
                                    />
                                    <span>2. Hibe ({(applicableGrant / 1000).toFixed(0)}k TL)</span>
                                  </label>
                                  {calc && (calc.usedGrant || 0) > 0 && (
                                    <div
                                      className={`text-[9px] font-mono font-bold mt-1 ${
                                        isDark ? 'text-emerald-300' : 'text-emerald-700'
                                      }`}
                                    >
                                      Mahsup: -{(calc.usedGrant || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                    </div>
                                  )}
                                  {calc?.grantBlockedByOwnerLimit && (
                                    <div className="mt-1 space-y-1">
                                      <div
                                        className={`text-[9px] font-semibold ${
                                          isDark ? 'text-amber-300' : 'text-amber-800'
                                        }`}
                                      >
                                        6306 Tek Hibe: No {calc.grantUsedOnFlatId}’de aktif
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleTransferGrantToFlat(flat.id)}
                                        className="px-1.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[9px] font-bold cursor-pointer"
                                      >
                                        Hibeyi Buraya Taşı
                                      </button>
                                    </div>
                                  )}
                                </div>

                                {/* Kredi */}
                                <div
                                  className={`p-2 rounded-xl border ${
                                    isDark
                                      ? 'bg-sky-950/30 border-sky-800/60'
                                      : 'bg-sky-50/40 border-sky-200'
                                  }`}
                                >
                                  <label
                                    className={`flex items-center gap-1.5 text-[10px] font-bold cursor-pointer select-none ${
                                      isDark ? 'text-sky-200' : 'text-sky-900'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={!calc?.creditBlockedByOwnerLimit && !!flat.useCredit}
                                      onChange={(e) => handleToggleFlatCredit(originalIndex, e.target.checked)}
                                      className="rounded text-sky-600 focus:ring-sky-500 w-3.5 h-3.5 cursor-pointer"
                                      disabled={isContractor}
                                    />
                                    <span>3. Kredi ({(applicableCredit / 1000).toFixed(0)}k TL)</span>
                                  </label>
                                  {calc && (calc.usedCredit || 0) > 0 && (
                                    <div
                                      className={`text-[9px] font-mono font-bold mt-1 ${
                                        isDark ? 'text-sky-300' : 'text-sky-700'
                                      }`}
                                    >
                                      Mahsup: -{(calc.usedCredit || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                    </div>
                                  )}
                                  {calc?.creditBlockedByOwnerLimit && (
                                    <div className="mt-1 space-y-1">
                                      <div
                                        className={`text-[9px] font-semibold ${
                                          isDark ? 'text-amber-300' : 'text-amber-800'
                                        }`}
                                      >
                                        6306 Tek Kredi: No {calc.creditUsedOnFlatId}’de aktif
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleTransferCreditToFlat(flat.id)}
                                        className="px-1.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[9px] font-bold cursor-pointer"
                                      >
                                        Krediyi Buraya Taşı
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </>
                            );
                          })()}
                        </div>
                      </div>

                      {/* Canlı Maliyet & Kalan Borç Göstergesi */}
                      {calc && !isContractor && (
                        <div
                          className={`pt-2 border-t space-y-1 text-xs font-mono ${
                            isDark ? 'border-slate-700/80' : 'border-slate-200/60'
                          }`}
                        >
                          {params.enableLandShareBalancing && (calc.landShareDifference || 0) !== 0 && (
                            <div className="flex items-center justify-between text-[10px]">
                              <span className={mutedText}>Arsa Payı Dengelemesi:</span>
                              <span
                                className={`font-bold ${
                                  (calc.landShareDifference || 0) > 0
                                    ? isDark ? 'text-amber-300' : 'text-amber-700'
                                    : isDark ? 'text-emerald-300' : 'text-emerald-700'
                                }`}
                              >
                                {(calc.landShareDifference || 0) > 0 ? '+' : ''}
                                {(calc.landShareDifference || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}{' '}
                                TL
                              </span>
                            </div>
                          )}
                          <div className="flex items-center justify-between">
                            <span className={`text-[11px] ${mutedText}`}>Kalan Net Borç:</span>
                            <span
                              className={`font-bold ${
                                netDebt <= 0
                                  ? isDark ? 'text-emerald-300' : 'text-emerald-700'
                                  : isDark ? 'text-slate-100' : 'text-slate-900'
                              }`}
                            >
                              {netDebt <= 0
                                ? 'Tamamı Ödendi'
                                : `${netDebt.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL`}
                            </span>
                          </div>
                        </div>
                      )}

                      {params.projectModel === 'contractorShare' && (
                        <div className={`pt-1.5 border-t ${isDark ? 'border-slate-700/70' : 'border-slate-200/50'}`}>
                          <label
                            className={`flex items-center gap-2 text-[10px] font-bold cursor-pointer select-none ${
                              isDark ? 'text-amber-300' : 'text-amber-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isContractor}
                              onChange={(e) =>
                                handleAssignFlatTarget(flat.id, e.target.checked ? '__CONTRACTOR__' : '')
                              }
                              className="rounded text-amber-600 focus:ring-amber-500 w-3.5 h-3.5"
                            />
                            <span>Bu Bölüm Müteahhide Ait (Satış Payı)</span>
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      </div>

      {/* UÇAN PANEL (MALİK DETAY VE ÖDEME TAKVİMİ SLIDE-OVER DRAWER) */}
      {selectedFlatId !== null && selectedFlatResult && (() => {
        const drawerCardClass = isDark
          ? 'bg-slate-900 p-4 rounded-2xl border border-slate-800 shadow-2xs'
          : 'bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs';
        const drawerDividerClass = isDark ? 'border-slate-800' : 'border-slate-100';
        const drawerSectionTitleClass = isDark ? 'text-slate-200' : 'text-slate-800';
        const drawerLabelClass = `block text-[10px] font-bold uppercase tracking-wider mb-1 ${
          isDark ? 'text-slate-400' : 'text-slate-500'
        }`;
        const drawerInputClass = isDark
          ? 'w-full text-xs px-3 py-2 rounded-xl border border-slate-700 bg-slate-800/80 focus:bg-slate-800 focus:border-indigo-400 font-bold text-slate-100 placeholder:text-slate-500'
          : 'w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 font-bold text-slate-800';
        const drawerScheduleRowClass = isDark
          ? 'flex justify-between p-2 rounded-lg bg-slate-800/70 border border-slate-700/70 text-slate-300'
          : 'flex justify-between p-2 rounded-lg bg-slate-50 border border-slate-200/60 text-slate-700';

        return (
          <div className="fixed inset-0 z-50 overflow-hidden animate-fade-in">
            {/* Karartma ve Blur Katmanı */}
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
              onClick={() => setSelectedFlatId(null)}
            />

            <div
              className={`fixed inset-y-0 right-0 max-w-xl w-full shadow-2xl flex flex-col z-50 transform transition-transform duration-300 ease-in-out border-l ${
                isDark
                  ? 'bg-slate-900 border-slate-800 text-slate-100'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              {/* Panel Üst Başlığı */}
              <div className="p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between shadow-md shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0">
                    <Building className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold tracking-wide">
                        Bağımsız Bölüm No: {selectedFlatResult.id}
                      </h3>
                      <span className="text-slate-500" aria-hidden="true">·</span>
                      <span
                        className={`text-[11px] font-semibold ${
                          selectedFlatResult.isContractorShare ? 'text-amber-300' : 'text-indigo-300'
                        }`}
                      >
                        {selectedFlatResult.isContractorShare ? 'Müteahhit Payı' : 'Kat Maliki'}
                      </span>
                      <span className="text-slate-500" aria-hidden="true">·</span>
                      <span className="text-[11px] text-slate-300 font-mono tabular-nums">
                        {selectedFlatResult.area} m² Brüt
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 mt-0.5 truncate max-w-sm">
                      {selectedFlatResult.name || 'Hak Sahibi İsimsiz'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleOpenReport(selectedFlatResult.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl transition-all shadow-xs cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                    title="Resmi A4 Taahhütname Yazdır / PDF"
                  >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>A4 Rapor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedFlatId(null)}
                    aria-label="Detay panelini kapat"
                    className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                    title="Paneli Kapat"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Panel Gövdesi (Scrollable) */}
              <div
                className={`flex-1 overflow-y-auto p-5 space-y-5 ${
                  isDark ? 'bg-slate-950/70' : 'bg-slate-50/50'
                }`}
              >
                {(() => {
                  const flatIndex = params.flats.findIndex((f) => f.id === selectedFlatId);
                  const currentFlat = params.flats[flatIndex] || selectedFlatResult;
                  const isShop = currentFlat.flatType === 'shop' || currentFlat.flatType === 'basement_shop';
                  const applicableGrant = isShop
                    ? (params.shopGrantAmountPerFlat !== undefined ? params.shopGrantAmountPerFlat : 350000)
                    : (params.grantAmountPerFlat !== undefined ? params.grantAmountPerFlat : 700000);
                  const applicableCredit = isShop
                    ? (params.shopCreditAmountPerFlat !== undefined ? params.shopCreditAmountPerFlat : 350000)
                    : (params.creditAmountPerFlat !== undefined ? params.creditAmountPerFlat : 700000);

                  return (
                    <>
                      {/* 1. Canlı Malik ve Bölüm Bilgileri */}
                      <div className={`${drawerCardClass} space-y-3`}>
                        <div className={`flex items-center justify-between border-b ${drawerDividerClass} pb-2`}>
                          <span className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${drawerSectionTitleClass}`}>
                            <UserCheck className={`w-3.5 h-3.5 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                            Malik & Bağımsız Bölüm Bilgileri
                          </span>
                          <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            Bölüm #{currentFlat.id}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {(() => {
                            const drawerIsContractor = Boolean(
                              params.contractorFlatIds?.includes(currentFlat.id) || currentFlat.isContractorShare
                            );
                            const drawerLinkedOwner = !drawerIsContractor && currentFlat.ownerId
                              ? landowners.find((o) => o.id === currentFlat.ownerId)
                              : undefined;
                            return (
                              <>
                                <div className="sm:col-span-2 space-y-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <label className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                      Tahsis Tarafı &amp; Kayıtlı Hak Sahibi (4. Aşama):
                                    </label>
                                    {onNavigateToLandowners && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedFlatId(null);
                                          onNavigateToLandowners();
                                        }}
                                        className={`text-[10px] font-bold underline cursor-pointer ${
                                          isDark ? 'text-indigo-300 hover:text-indigo-200' : 'text-indigo-700 hover:text-indigo-900'
                                        }`}
                                      >
                                        Kayıt Defterinde Düzenle →
                                      </button>
                                    )}
                                  </div>
                                  <select
                                    value={drawerIsContractor ? '__CONTRACTOR__' : (drawerLinkedOwner?.id || '')}
                                    onChange={(e) => handleAssignFlatTarget(currentFlat.id, e.target.value)}
                                    className={drawerInputClass}
                                  >
                                    <option value="">— Atanmamış —</option>
                                    <option value="__CONTRACTOR__">Müteahhit Payı</option>
                                    {landowners.map((owner) => (
                                      <option key={owner.id} value={owner.id}>
                                        {formatLandownerDisplayName(owner)} (%{formatSharePercentLabel(getOwnerSharePercent(owner))})
                                      </option>
                                    ))}
                                  </select>

                                  {drawerLinkedOwner && !drawerIsContractor && (
                                    <div
                                      className={`rounded-xl border px-3 py-2 text-[11px] flex flex-wrap items-center gap-x-3 gap-y-1 ${
                                        isDark
                                          ? 'bg-slate-800/60 border-slate-700 text-slate-300'
                                          : 'bg-slate-50 border-slate-200 text-slate-600'
                                      }`}
                                    >
                                      <span>
                                        T.C./VKN:{' '}
                                        <strong className={`font-mono tabular-nums ${strongText}`}>
                                          {drawerLinkedOwner.tcOrTaxNo?.trim() || 'Girilmedi'}
                                        </strong>
                                      </span>
                                      {drawerLinkedOwner.phone && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span>
                                            Tel: <strong className={`font-mono tabular-nums ${strongText}`}>{drawerLinkedOwner.phone}</strong>
                                          </span>
                                        </>
                                      )}
                                      <span aria-hidden="true">·</span>
                                      <span>
                                        Hisse:{' '}
                                        <strong className={`font-mono tabular-nums ${strongText}`}>
                                          %{formatSharePercentLabel(getOwnerSharePercent(drawerLinkedOwner))}
                                        </strong>
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </>
                            );
                          })()}

                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                Brüt Alan (m²):
                              </label>
                              <button
                                type="button"
                                onClick={() => {
                                  const flatsPerFloor = Math.max(1, params.flatsPerFloor || 2);
                                  const footprintCalc = calculateFootprint(params.footprintInputMode, params);
                                  const baseArea = params.baseBuildArea || footprintCalc.area;
                                  const cantileverInfo = calculateCantileverDetails(params, baseArea, footprintCalc);
                                  const upperFloorArea = cantileverInfo.upperFloorArea;
                                  const roofType = params.roofType || 'gable';
                                  const roofAtticArea =
                                    roofType === 'duplex'
                                      ? Math.round(upperFloorArea * 0.65 * 100) / 100
                                      : roofType === 'mansard'
                                      ? Math.round(upperFloorArea * 0.70 * 100) / 100
                                      : 0;
                                  let equalVal = parseFloat((upperFloorArea / flatsPerFloor).toFixed(2));
                                  if (currentFlat.flatType === 'shop') {
                                    const shopCount = Math.max(1, params.shopCount || 1);
                                    const groundShopVal =
                                      params.shopArea && params.shopArea > 0
                                        ? parseFloat(params.shopArea.toFixed(2))
                                        : parseFloat((baseArea / shopCount).toFixed(2));
                                    if (currentFlat.hasBasementAnnex) {
                                      const annexVal =
                                        currentFlat.basementAnnexArea && currentFlat.basementAnnexArea > 0
                                          ? currentFlat.basementAnnexArea
                                          : params.shopBasementAnnexArea && params.shopBasementAnnexArea > 0
                                          ? params.shopBasementAnnexArea
                                          : Math.round(groundShopVal * 0.5);
                                      equalVal = parseFloat((groundShopVal + annexVal).toFixed(2));
                                    } else {
                                      equalVal = groundShopVal;
                                    }
                                  } else if (currentFlat.flatType === 'basement_shop') {
                                    const basementShopCount = Math.max(1, params.basementShopCount || 1);
                                    equalVal = parseFloat((baseArea / basementShopCount).toFixed(2));
                                  } else if (currentFlat.flatType === 'basement_flat' || (currentFlat.floorNumber !== undefined && currentFlat.floorNumber < 0)) {
                                    equalVal = parseFloat((baseArea / flatsPerFloor).toFixed(2));
                                  } else if (currentFlat.flatType === 'mansard') {
                                    const mansardFlats = params.flats.filter(f => f.flatType === 'mansard');
                                    const mCount = mansardFlats.length > 0 ? mansardFlats.length : (params.mansardFlatCount || flatsPerFloor);
                                    equalVal = mCount > 0 && roofAtticArea > 0 ? parseFloat((roofAtticArea / mCount).toFixed(2)) : parseFloat(((upperFloorArea * 0.70) / flatsPerFloor).toFixed(2));
                                  } else if (currentFlat.flatType === 'duplex') {
                                    const duplexFlats = params.flats.filter(f => f.flatType === 'duplex');
                                    const dCount = duplexFlats.length > 0 ? duplexFlats.length : 1;
                                    const duplexAdd = roofType === 'duplex' && roofAtticArea > 0 ? roofAtticArea / dCount : 0;
                                    equalVal = parseFloat(((upperFloorArea / flatsPerFloor) + duplexAdd).toFixed(2));
                                  } else if (currentFlat.floorNumber === 1 && !params.hasGroundFloorShop) {
                                    equalVal = parseFloat((baseArea / flatsPerFloor).toFixed(2));
                                  }
                                  handleFlatChange(flatIndex, 'area', equalVal);
                                }}
                                className={`text-[10px] font-bold flex items-center gap-1 cursor-pointer px-1.5 py-0.5 rounded border ${
                                  isDark
                                    ? 'text-emerald-300 hover:text-emerald-200 bg-emerald-950/50 border-emerald-800/70'
                                    : 'text-emerald-700 hover:text-emerald-900 bg-emerald-50 border-emerald-200'
                                }`}
                                title="Kat alanını kattaki bölüm sayısına bölerek eşit payı atar"
                              >
                                <Equal className="w-2.5 h-2.5" />
                                <span>Eşit Payı Al</span>
                              </button>
                            </div>
                            <input
                              type="number"
                              step="0.5"
                              min="1"
                              value={currentFlat.area || ''}
                              onChange={(e) =>
                                handleFlatChange(
                                  flatIndex,
                                  'area',
                                  Math.max(1, parseFloat(e.target.value) || 0)
                                )
                              }
                              className={`w-full text-xs px-3 py-2 rounded-xl border font-mono font-bold ${
                                !currentFlat.area || currentFlat.area <= 0
                                  ? isDark
                                    ? 'bg-rose-950/50 border-rose-700 text-rose-200'
                                    : 'bg-rose-50 border-rose-300 text-rose-800'
                                  : isDark
                                  ? 'bg-slate-800/80 focus:bg-slate-800 border-slate-700 text-slate-100'
                                  : 'bg-slate-50 focus:bg-white border-slate-200 text-slate-800'
                              }`}
                            />
                          </div>

                          <div>
                            <label className={drawerLabelClass}>
                              Bağımsız Bölüm Tipi:
                            </label>
                            <select
                              value={resolveFlatTypeSelectValue(currentFlat)}
                              onChange={(e) =>
                                handleFlatTypeSelectChange(
                                  flatIndex,
                                  currentFlat,
                                  e.target.value as FlatTypeSelectValue
                                )
                              }
                              className={`w-full text-xs px-3 py-2 rounded-xl border font-bold ${
                                isShop
                                  ? isDark
                                    ? 'bg-amber-950/40 border-amber-700/60 text-amber-200'
                                    : 'bg-amber-50 border-amber-300 text-amber-900'
                                  : isDark
                                  ? 'bg-slate-800/80 border-slate-700 text-slate-100'
                                  : 'bg-slate-50 border-slate-200 text-slate-800'
                              }`}
                            >
                              {FLAT_TYPE_SELECT_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.value === 'mansard'
                                    ? currentFlat.floorNumber === params.floorCount
                                      ? '🏚️ Mansart Katı (En Üst Kat)'
                                      : '🏚️ Mansart Katı (En Üst Kata Taşınır)'
                                    : opt.detailedLabel}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className={drawerLabelClass}>
                              Bulunduğu Kat:
                            </label>
                            {currentFlat.flatType === 'mansard' ? (
                              <div
                                className={`w-full text-xs px-3 py-2 rounded-xl border font-bold flex items-center justify-between ${
                                  isDark
                                    ? 'border-indigo-800/70 bg-indigo-950/40 text-indigo-200'
                                    : 'border-indigo-200 bg-indigo-50/80 text-indigo-900'
                                }`}
                              >
                                <span>{params.floorCount}. Kat (En Üst Kat - Çatı)</span>
                                <span
                                  className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${
                                    isDark
                                      ? 'bg-indigo-900/80 text-indigo-200'
                                      : 'bg-indigo-200/70 text-indigo-800'
                                  }`}
                                >
                                  Mansart Kuralı
                                </span>
                              </div>
                            ) : (
                              <select
                                value={
                                  currentFlat.floorNumber !== undefined
                                    ? currentFlat.floorNumber
                                    : params.hasGroundFloorShop
                                    ? flatIndex < (params.shopCount || 1)
                                      ? 0
                                      : 1 + Math.floor((flatIndex - (params.shopCount || 1)) / (params.flatsPerFloor || 2))
                                    : 1 + Math.floor(flatIndex / (params.flatsPerFloor || 2))
                                }
                                onChange={(e) => handleFlatChange(flatIndex, 'floorNumber', parseInt(e.target.value, 10))}
                                className={drawerInputClass}
                              >
                                {Array.from(
                                  {
                                    length: Math.max(
                                      1,
                                      params.basementCount || 1,
                                      currentFlat.floorNumber !== undefined && currentFlat.floorNumber < 0
                                        ? Math.abs(currentFlat.floorNumber)
                                        : 0
                                    ),
                                  },
                                  (_, i) => -(i + 1)
                                )
                                  .reverse()
                                  .map((bf) => (
                                    <option key={bf} value={bf}>
                                      {Math.abs(bf)}. Bodrum Kat
                                    </option>
                                  ))}
                                <option value={0}>
                                  {params.hasGroundFloorShop || currentFlat.flatType === 'shop'
                                    ? 'Zemin Kat (Dükkan/Ticari)'
                                    : 'Zemin Kat'}
                                </option>
                                {Array.from({ length: Math.max(1, params.floorCount || 1) }, (_, i) => i + 1).map((f) => (
                                  <option key={f} value={f}>
                                    {f}. Kat {f === params.floorCount ? '(En Üst Kat)' : ''}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </div>

                        {/* Şerefiye ve Arsa Payı (Açıksa) */}
                        {(params.enableSerefiye || params.enableLandShareBalancing) && (
                          <div className={`grid grid-cols-2 gap-3 pt-2 border-t ${drawerDividerClass}`}>
                            {params.enableSerefiye && (
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                    Şerefiye Çarpanı:
                                  </label>
                                  <span className={`text-[9px] font-mono font-bold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                                    {Math.round(((currentFlat.serefiyeMultiplier || 1.0) - 1.0) * 100) > 0
                                      ? `+${Math.round(((currentFlat.serefiyeMultiplier || 1.0) - 1.0) * 100)}%`
                                      : `${Math.round(((currentFlat.serefiyeMultiplier || 1.0) - 1.0) * 100)}%`}
                                  </span>
                                </div>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0.5"
                                  max="2.5"
                                  value={currentFlat.serefiyeMultiplier !== undefined ? currentFlat.serefiyeMultiplier : 1.0}
                                  onChange={(e) =>
                                    handleFlatChange(
                                      flatIndex,
                                      'serefiyeMultiplier',
                                      Math.max(0.5, parseFloat(e.target.value) || 1.0)
                                    )
                                  }
                                  className={`w-full text-xs px-3 py-1.5 rounded-xl border font-mono font-bold ${
                                    isDark
                                      ? 'border-amber-700/60 bg-amber-950/30 text-amber-200'
                                      : 'border-amber-300 bg-amber-50/50 text-amber-900'
                                  }`}
                                />
                              </div>
                            )}

                            {params.enableLandShareBalancing && (
                              <div>
                                <label className={drawerLabelClass}>
                                  Arsa Payı (Hisse / Payda):
                                </label>
                                <div className="flex items-center gap-1">
                                  <input
                                    type="number"
                                    min="0"
                                    value={currentFlat.landShareNumerator !== undefined ? currentFlat.landShareNumerator : ''}
                                    onChange={(e) =>
                                      handleFlatChange(
                                        flatIndex,
                                        'landShareNumerator',
                                        Math.max(0, parseInt(e.target.value) || 0)
                                      )
                                    }
                                    placeholder="0"
                                    className={`w-full text-xs px-2.5 py-1.5 rounded-xl border font-mono font-bold text-center ${
                                      isDark
                                        ? 'border-emerald-700/60 bg-emerald-950/30 text-emerald-200'
                                        : 'border-emerald-300 bg-emerald-50/50 text-emerald-900'
                                    }`}
                                  />
                                  <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                    /{currentFlat.landShareDenominator || params.totalLandShareDenominator || 1000}
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* 2. Fiziki Mimari Metraj Dağılımı */}
                      <div className={`${drawerCardClass} space-y-2 text-xs`}>
                        <div className={`flex items-center justify-between border-b ${drawerDividerClass} pb-2`}>
                          <span className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${drawerSectionTitleClass}`}>
                            <Layers className={`w-3.5 h-3.5 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                            Fiziki Metraj Dağılımı
                          </span>
                          <span className={`text-[10px] font-mono ${mutedText}`}>
                            Net / Brüt Oranı: %{((selectedFlatResult.netArea / Math.max(1, selectedFlatResult.totalGrossArea)) * 100).toFixed(0)}
                          </span>
                        </div>

                        <div className="space-y-1.5 text-[11px] pt-1">
                          <div className="flex justify-between">
                            <span className={mutedText}>İç Net Alan (Süpürülebilir):</span>
                            <strong className={`font-mono ${isDark ? 'text-emerald-300' : 'text-emerald-800'}`}>
                              {selectedFlatResult.netArea} m²
                            </strong>
                          </div>
                          <div className="flex justify-between">
                            <span className={mutedText}>Ortak Alan & Duvar Payı:</span>
                            <strong className={`font-mono ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                              +{selectedFlatResult.commonAreaShare} m²
                            </strong>
                          </div>
                          <div className="flex justify-between">
                            <span className={mutedText}>Balkon / Teras Alanı:</span>
                            <strong className={`font-mono ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                              {selectedFlatResult.balconyAreaShare > 0 ? `+${selectedFlatResult.balconyAreaShare} m²` : 'Yok'}
                            </strong>
                          </div>
                          <div
                            className={`flex justify-between pt-1.5 border-t border-dashed font-bold text-xs ${
                              isDark ? 'border-slate-700 text-slate-100' : 'border-slate-200 text-slate-900'
                            }`}
                          >
                            <span>Toplam Brüt Alan:</span>
                            <strong className={`font-mono ${isDark ? 'text-indigo-300' : 'text-indigo-900'}`}>
                              {selectedFlatResult.totalGrossArea} m²
                            </strong>
                          </div>
                          {selectedFlatResult.cantileverAreaShare > 0 && (
                            <div className={`flex justify-between text-[10px] pt-0.5 ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                              <span>Çıkma Payı (Toplam Brüte Dahil):</span>
                              <strong className="font-mono">{selectedFlatResult.cantileverAreaShare} m²</strong>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 3. Ödeme Önceliği & Destek Mahsubu (1. Peşinat -> 2. Hibe -> 3. Kredi) */}
                      <div className={`${drawerCardClass} space-y-3`}>
                        <div className={`flex items-center justify-between border-b ${drawerDividerClass} pb-2`}>
                          <span className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${drawerSectionTitleClass}`}>
                            <CreditCard className={`w-3.5 h-3.5 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} aria-hidden="true" />
                            3 Aşamalı Ödeme Önceliği & Mahsup
                          </span>
                          <span className={`text-[10px] font-semibold ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                            1. Peşinat → 2. Hibe → 3. Kredi
                          </span>
                        </div>

                        <div className="space-y-2.5 text-xs">
                          <div
                            className={`flex justify-between items-center p-2.5 rounded-xl border ${
                              isDark
                                ? 'bg-slate-800/70 border-slate-700/80'
                                : 'bg-slate-50 border-slate-200/80'
                            }`}
                          >
                            <span className={`font-semibold ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                              Toplam İnşaat Katkı Payı:
                            </span>
                            <strong className={`font-mono text-sm ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                              {selectedFlatResult.grossPay.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                            </strong>
                          </div>

                          {/* 1. Öncelik: Peşinat */}
                          <div
                            className={`p-3 rounded-xl border space-y-1.5 ${
                              isDark
                                ? 'bg-indigo-950/30 border-indigo-800/60'
                                : 'bg-indigo-50/40 border-indigo-200/80'
                            }`}
                          >
                            <label
                              className={`block text-[10px] font-bold uppercase tracking-wider ${
                                isDark ? 'text-indigo-300' : 'text-indigo-900'
                              }`}
                            >
                              1. Öncelik: Peşinat Tutarı (TL):
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                step="5000"
                                min="0"
                                value={currentFlat.downPayment || ''}
                                onChange={(e) =>
                                  handleFlatChange(
                                    flatIndex,
                                    'downPayment',
                                    Math.max(0, parseFloat(e.target.value) || 0)
                                  )
                                }
                                className={`w-full text-xs px-3 py-1.5 rounded-lg border font-mono font-bold ${
                                  isDark
                                    ? 'border-indigo-700/70 bg-slate-900 text-indigo-200'
                                    : 'border-indigo-300 bg-white text-indigo-800'
                                }`}
                                disabled={selectedFlatResult.isContractorShare}
                                placeholder="0 TL"
                              />
                              <span
                                className={`text-xs font-mono font-bold whitespace-nowrap ${
                                  isDark ? 'text-indigo-300' : 'text-indigo-700'
                                }`}
                              >
                                -{selectedFlatResult.downPayment.toLocaleString('tr-TR')} TL
                              </span>
                            </div>
                          </div>

                          {/* 2. Öncelik: Hibe & 3. Öncelik: Kredi */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {/* 2. Hibe */}
                            <div
                              className={`p-3 rounded-xl border space-y-1.5 ${
                                isDark
                                  ? 'bg-emerald-950/30 border-emerald-800/60'
                                  : 'bg-emerald-50/50 border-emerald-200'
                              }`}
                            >
                              <label
                                className={`flex items-center gap-2 text-[10px] font-bold cursor-pointer select-none ${
                                  isDark ? 'text-emerald-200' : 'text-emerald-950'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={
                                    !selectedFlatResult.grantBlockedByOwnerLimit &&
                                    (currentFlat.useGrant !== undefined ? currentFlat.useGrant : (currentFlat.useTransformationCredit ?? false))
                                  }
                                  onChange={(e) => handleToggleFlatGrant(flatIndex, e.target.checked)}
                                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                                  disabled={selectedFlatResult.isContractorShare}
                                />
                                <span>2. Hibe ({(applicableGrant / 1000).toFixed(0)}k TL)</span>
                              </label>
                              {(selectedFlatResult.usedGrant || 0) > 0 ? (
                                <div
                                  className={`text-[10px] font-mono font-bold pt-1 border-t ${
                                    isDark
                                      ? 'text-emerald-300 border-emerald-800/60'
                                      : 'text-emerald-800 border-emerald-200/60'
                                  }`}
                                >
                                  Mahsup: -{(selectedFlatResult.usedGrant || 0).toLocaleString('tr-TR')} TL
                                </div>
                              ) : selectedFlatResult.grantBlockedByOwnerLimit ? (
                                <div
                                  className={`pt-1 border-t space-y-1 ${
                                    isDark ? 'border-amber-800/60' : 'border-amber-200/80'
                                  }`}
                                >
                                  <div
                                    className={`text-[10px] font-semibold ${
                                      isDark ? 'text-amber-300' : 'text-amber-900'
                                    }`}
                                  >
                                    6306 Tek Hibe Kuralı: Bu malikin hibesi Bölüm No {selectedFlatResult.grantUsedOnFlatId}’de kullanılıyor.
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleTransferGrantToFlat(currentFlat.id)}
                                    className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold cursor-pointer"
                                  >
                                    Hibeyi Bu Bölüme Taşı
                                  </button>
                                </div>
                              ) : (
                                <div className={`text-[10px] font-mono pt-1 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                                  Uygulanmadı
                                </div>
                              )}
                            </div>

                            {/* 3. Kredi */}
                            <div
                              className={`p-3 rounded-xl border space-y-1.5 ${
                                isDark
                                  ? 'bg-sky-950/30 border-sky-800/60'
                                  : 'bg-sky-50/50 border-sky-200'
                              }`}
                            >
                              <label
                                className={`flex items-center gap-2 text-[10px] font-bold cursor-pointer select-none ${
                                  isDark ? 'text-sky-200' : 'text-sky-950'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={!selectedFlatResult.creditBlockedByOwnerLimit && !!currentFlat.useCredit}
                                  onChange={(e) => handleToggleFlatCredit(flatIndex, e.target.checked)}
                                  className="rounded text-sky-600 focus:ring-sky-500 w-4 h-4 cursor-pointer"
                                  disabled={selectedFlatResult.isContractorShare}
                                />
                                <span>3. Kredi ({(applicableCredit / 1000).toFixed(0)}k TL)</span>
                              </label>
                              {(selectedFlatResult.usedCredit || 0) > 0 ? (
                                <div
                                  className={`text-[10px] font-mono font-bold pt-1 border-t ${
                                    isDark
                                      ? 'text-sky-300 border-sky-800/60'
                                      : 'text-sky-800 border-sky-200/60'
                                  }`}
                                >
                                  Mahsup: -{(selectedFlatResult.usedCredit || 0).toLocaleString('tr-TR')} TL
                                </div>
                              ) : selectedFlatResult.creditBlockedByOwnerLimit ? (
                                <div
                                  className={`pt-1 border-t space-y-1 ${
                                    isDark ? 'border-amber-800/60' : 'border-amber-200/80'
                                  }`}
                                >
                                  <div
                                    className={`text-[10px] font-semibold ${
                                      isDark ? 'text-amber-300' : 'text-amber-900'
                                    }`}
                                  >
                                    6306 Tek Kredi Kuralı: Bu malikin kredisi Bölüm No {selectedFlatResult.creditUsedOnFlatId}’de kullanılıyor.
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleTransferCreditToFlat(currentFlat.id)}
                                    className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold cursor-pointer"
                                  >
                                    Krediyi Bu Bölüme Taşı
                                  </button>
                                </div>
                              ) : (
                                <div className={`text-[10px] font-mono pt-1 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                                  Uygulanmadı
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Net Kalan Borç Kutusu */}
                          <div
                            className={`p-3 rounded-xl border flex items-center justify-between ${
                              selectedFlatResult.netRemainingDebt <= 0
                                ? isDark
                                  ? 'bg-emerald-950/50 border-emerald-700/70 text-emerald-200'
                                  : 'bg-emerald-50 border-emerald-300 text-emerald-950'
                                : isDark
                                ? 'bg-slate-800 text-white border-slate-700'
                                : 'bg-slate-900 text-white border-slate-800'
                            }`}
                          >
                            <span className="text-xs font-bold uppercase tracking-wider">
                              Kalan Net Borç (Taksit):
                            </span>
                            <span className="font-mono text-base font-bold">
                              {selectedFlatResult.netRemainingDebt <= 0
                                ? 'Tamamı Karşılandı'
                                : `${selectedFlatResult.netRemainingDebt.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL`}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* 4. Bireysel Taksit & Hakediş Takvimi */}
                      {selectedFlatResult.netRemainingDebt > 0 && (
                        <div className={`${drawerCardClass} space-y-3`}>
                          <div className={`flex items-center justify-between border-b ${drawerDividerClass} pb-2`}>
                            <span className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${drawerSectionTitleClass}`}>
                              <Calendar className={`w-3.5 h-3.5 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                              {params.paymentPlanType === 'installments'
                                ? `Aylık Eşit Taksit Takvimi (${params.installmentCount || 12} Ay)`
                                : params.paymentPlanType === 'hybrid'
                                ? 'Karma Ödeme Takvimi'
                                : '5 Aşamalı İnşaat Hakediş Takvimi'}
                            </span>
                          </div>

                          {params.paymentPlanType === 'installments' ? (
                            <div className="space-y-1.5 font-mono text-[11px]">
                              {Array.from({ length: Math.min(12, params.installmentCount || 12) }).map((_, idx) => (
                                <div key={idx} className={drawerScheduleRowClass}>
                                  <span>{idx + 1}. Ay Taksiti:</span>
                                  <strong className={`font-bold ${isDark ? 'text-emerald-300' : 'text-emerald-800'}`}>
                                    {selectedFlatResult.monthlyInstallment.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                  </strong>
                                </div>
                              ))}
                              {(params.installmentCount || 12) > 12 && (
                                <div className={`text-center text-[10px] font-sans py-1.5 rounded-lg border ${
                                  isDark
                                    ? 'bg-slate-800/40 border-slate-700/60 text-slate-400'
                                    : 'bg-slate-50 border-slate-200/70 text-slate-500'
                                }`}>
                                  … ve kalan {(params.installmentCount || 12) - 12} ay aynı tutardan (toplam {params.installmentCount} ay vade)
                                </div>
                              )}
                            </div>
                          ) : params.paymentPlanType === 'hybrid' ? (
                            <div className="space-y-1.5 font-mono text-[11px]">
                              <div className={drawerScheduleRowClass}>
                                <span>1. Ara Ödeme (%25 Kaba):</span>
                                <strong className={isDark ? 'text-indigo-300' : 'text-indigo-900'}>
                                  {Math.round(selectedFlatResult.netRemainingDebt * 0.25).toLocaleString('tr-TR')} TL
                                </strong>
                              </div>
                              <div className={drawerScheduleRowClass}>
                                <span>2. Ara Ödeme (%15 İskân):</span>
                                <strong className={isDark ? 'text-purple-300' : 'text-purple-900'}>
                                  {Math.round(selectedFlatResult.netRemainingDebt * 0.15).toLocaleString('tr-TR')} TL
                                </strong>
                              </div>
                              <div
                                className={`flex justify-between p-2 rounded-lg border font-bold ${
                                  isDark
                                    ? 'bg-emerald-950/40 border-emerald-800/70 text-emerald-200'
                                    : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                                }`}
                              >
                                <span>Aylık Taksit ({params.installmentCount || 12} Ay):</span>
                                <span>
                                  {Math.round(
                                    (selectedFlatResult.netRemainingDebt * 0.6) / Math.max(1, params.installmentCount || 12)
                                  ).toLocaleString('tr-TR')}{' '}
                                  TL / Ay
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1.5 font-mono text-[11px]">
                              <div className={drawerScheduleRowClass}>
                                <span>Aşama 1 (Sözleşme - %{params.stage1Pay}):</span>
                                <strong className={isDark ? 'text-slate-100' : 'text-slate-900'}>
                                  {selectedFlatResult.stagePayments[0].toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                </strong>
                              </div>
                              <div className={drawerScheduleRowClass}>
                                <span>Aşama 2 (Temel - %{params.stage2Pay}):</span>
                                <strong className={isDark ? 'text-slate-100' : 'text-slate-900'}>
                                  {selectedFlatResult.stagePayments[1].toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                </strong>
                              </div>
                              <div className={drawerScheduleRowClass}>
                                <span>Aşama 3 (Kaba - %{params.stage3Pay}):</span>
                                <strong className={isDark ? 'text-slate-100' : 'text-slate-900'}>
                                  {selectedFlatResult.stagePayments[2].toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                </strong>
                              </div>
                              <div className={drawerScheduleRowClass}>
                                <span>Aşama 4 (İnce - %{params.stage4Pay}):</span>
                                <strong className={isDark ? 'text-slate-100' : 'text-slate-900'}>
                                  {selectedFlatResult.stagePayments[3].toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                </strong>
                              </div>
                              <div className={drawerScheduleRowClass}>
                                <span>Aşama 5 (Anahtar - %{params.stage5Pay}):</span>
                                <strong className={isDark ? 'text-slate-100' : 'text-slate-900'}>
                                  {selectedFlatResult.stagePayments[4].toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                </strong>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              {/* Panel Alt Eylemler (Sticky Footer) */}
              <div
                className={`p-4 border-t flex items-center justify-between gap-3 shrink-0 shadow-lg ${
                  isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedFlatId(null)}
                  className={`px-4 py-2 font-bold text-xs rounded-xl transition-all cursor-pointer ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  Kapat
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenReport(selectedFlatResult.id)}
                    className={`flex items-center gap-1.5 px-4 py-2 font-bold text-xs rounded-xl border transition-all cursor-pointer ${
                      isDark
                        ? 'bg-indigo-950/60 hover:bg-indigo-900/60 text-indigo-300 border-indigo-800/70'
                        : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                    }`}
                  >
                    <Printer className="w-4 h-4" />
                    <span>Resmi Taahhütname</span>
                  </button>

                  {onCalculate && (
                    <button
                      type="button"
                      onClick={onCalculate}
                      className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Değişiklikleri Kaydet</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Resmi A4 Kat Maliki Rapor ve Taahhütname Modalı */}
      <OfficialOwnerReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        params={params}
        results={results}
        initialFlatId={reportModalFlatId}
      />
    </div>
  );
};
