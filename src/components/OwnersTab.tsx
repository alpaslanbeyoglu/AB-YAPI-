import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useCompanyProfile } from '../context/CompanyProfileContext';
import { DEFAULT_URBAN_SUPPORT_REFERENCE } from '../utils/companyPrices';
import {
  Users,
  Percent,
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
import { ReconciliationDiagnosticModal } from './ReconciliationDiagnosticModal';
import { IstanbulRealEstateValuationModal } from './IstanbulRealEstateValuationModal';
import { ConfirmModal } from './ConfirmModal';
import { calculateFootprint } from '../utils/footprintUtils';
import { calculateCantileverDetails, calculateFlatCount } from '../utils/calculatorEngine';
import {
  syncLandownersAndDistributeFlats,
  transferOwnerGrantToFlat,
  enforceSingleGrantPerOwnerOnFlats,
  equalizeFloorAreasPreservingManualValues,
  isExplicitlyUnassignedFlat,
  recalculateCentralLandSharesFromFlats,
  ensureUnifiedOwnersAndFlatsSync,
  distributeCentralLandShares,
  updateCentralFlatLandShare,
  updateCentralOwnerSharePercent,
  updateUnifiedOwnerFieldOnFlat,
  FLAT_TYPE_SELECT_OPTIONS,
  FlatTypeSelectValue,
  resolveFlatTypeSelectValue,
  buildFlatTypeTransitionUpdate,
} from '../utils/workflowConsistencyUtils';
import { sanitizeContractorIdsAgainstFlats } from '../utils/workbenchHelpers';

export const isPlaceholderOwnerName = (name?: string): boolean => {
  const trimmed = (name || '').trim();
  if (!trimmed) return true;
  return /^(atanmamış|atanmamis|boş|bos|seçilmedi|secilmedi|-)$/i.test(trimmed);
};

interface OwnersTabProps {
  params: ProjectParams;
  results: CalculationResult;
  theme?: AppTheme;
  onChangeParams: (newParams: ProjectParams) => void;
  onCalculate?: () => void;
  onNavigateToUnits?: () => void;
  onNavigateToCost?: () => void;
  onNavigateToOffer?: () => void;
  onNavigateToPricing?: () => void;
}

type FilterType = 'all' | 'owners' | 'contractor' | 'unassigned' | 'withDebt' | 'paid' | 'withCredit' | 'shops';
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
  onNavigateToPricing,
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
    onChangeParams({ ...params, ...supportPatch });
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
    const ownerIds = new Set(currentOwners.map((o) => o.id));
    const needsOwnerSync =
      currentOwners.length === 0 ||
      ownerFlatsList.some(
        (f) =>
          !isExplicitlyUnassignedFlat(f, params.contractorFlatIds) &&
          (!f.ownerId || !ownerIds.has(f.ownerId))
      );

    if (!needsOwnerSync) return;

    const synced = ensureUnifiedOwnersAndFlatsSync(params);
    onChangeParams({
      ...params,
      flats: synced.flats,
      landowners: synced.landowners,
      landownerCount: synced.landownerCount,
    });
  }, [params.flats, params.landowners, params.contractorFlatIds]);

  // Official Report Modal State
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);
  const [reportModalFlatId, setReportModalFlatId] = useState<number | null>(null);

  // Reconciliation Diagnostic Modal State
  const [isDiagnosticModalOpen, setIsDiagnosticModalOpen] = useState<boolean>(false);

  // Istanbul Real Estate Valuation Modal State
  const [isValuationModalOpen, setIsValuationModalOpen] = useState<boolean>(false);

  // Pending landowner deletion confirmation state
  const [pendingDeleteOwner, setPendingDeleteOwner] = useState<{ id: string; name: string } | null>(null);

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
  const [selectedFloorFilter, setSelectedFloorFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortType>('id_asc');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [schematicDetailMode, setSchematicDetailMode] = useState<'financial' | 'architectural'>('architectural');
  const [pendingFloorAction, setPendingFloorAction] = useState<'equalize' | 'auto' | 'owners' | null>(null);
  const schematicRef = useRef<HTMLDivElement>(null);

  // States to toggle sections on the unified single screen
  const [isPolicyOpen, setIsPolicyOpen] = useState(false);
  const [isStagesOpen, setIsStagesOpen] = useState(false);
  const [isSerefiyeOpen, setIsSerefiyeOpen] = useState(false);
  const [isOwnersGridOpen, setIsOwnersGridOpen] = useState(true);
  const [isBulkControlOpen, setIsBulkControlOpen] = useState(false);
  const [financialStabilityNotice, setFinancialStabilityNotice] = useState(true);

  // Stage 4: Landowner Registry & Scenario Panel States
  const [isLandownerPanelOpen, setIsLandownerPanelOpen] = useState(true);
  const [isScenarioPanelOpen, setIsScenarioPanelOpen] = useState(false);
  const [editingLandownerId, setEditingLandownerId] = useState<string | null>(null);
  const [isLandownerFormOpen, setIsLandownerFormOpen] = useState(false);
  const [landownerDraft, setLandownerDraft] = useState<LandownerItem>({
    id: '',
    name: '',
    companyName: '',
    phone: '',
    email: '',
    tcOrTaxNo: '',
    landShareNumerator: undefined,
    landShareDenominator: params.totalLandShareDenominator || 1000,
    sharePercent: 0,
    existingUnitInfo: '',
    specialAgreement: '',
  });
  const [draftSelectedFlatIds, setDraftSelectedFlatIds] = useState<number[]>([]);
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
        ? enforceSingleGrantPerOwnerOnFlats(rawUpdatedFlats, params.landowners, params.contractorFlatIds)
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

    const shopAvg = shopCount > 0 ? parseFloat((baseArea / shopCount).toFixed(2)) : 0;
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
      if (flat.flatType === 'shop' || flat.flatType === 'basement_shop') {
        equalArea = shopAvg;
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
        landShareNumerator: Math.round(equalArea * 10),
      };
    });

    onChangeParams({
      ...params,
      flats: updatedFlats,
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
      `Toplam ${nextCount} malik için bağımsız bölümler dağıtıldı ve 6306 tek hibe kuralı (1 Malik = 1 Hibe) uygulandı.`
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

    onChangeParams({ ...params, flats: updatedFlats });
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

    onChangeParams({ ...params, flats: updatedFlats });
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
      params.contractorFlatIds
    );

    onChangeParams({ ...params, flats: updatedFlats });
    if (onCalculate) onCalculate();
  };

  const handleToggleCreditTargets = (enable: boolean, targetIds?: Set<number>) => {
    const ids = targetIds || selectedFlatIds;
    const isTargetAll = !targetIds && selectedFlatIds.size === 0;

    const updatedFlats = params.flats.map((flat) => {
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

    onChangeParams({ ...params, flats: updatedFlats });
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
      params.contractorFlatIds
    );
    onChangeParams({
      ...params,
      flats: updatedFlats,
    });
    if (onCalculate) onCalculate();
  };

  const handleToggleAllCredit = (enable: boolean) => {
    const updatedFlats = params.flats.map((flat) => {
      const isContractor = params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare;
      const currentGrant = flat.useGrant !== undefined ? flat.useGrant : !!flat.useTransformationCredit;
      return {
        ...flat,
        useCredit: isContractor ? false : enable,
        useTransformationCredit: isContractor ? false : (currentGrant || enable),
      };
    });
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
      params.contractorFlatIds
    );
    onChangeParams({ ...params, flats: updatedFlats });
    if (onCalculate) onCalculate();
  };

  const handleToggleFlatsCredit = (enable: boolean) => {
    const updatedFlats = params.flats.map((flat) => {
      const isContractor = params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare;
      if (flat.flatType === 'shop' || flat.flatType === 'basement_shop' || isContractor) return flat;
      const currentGrant = flat.useGrant !== undefined ? flat.useGrant : !!flat.useTransformationCredit;
      return {
        ...flat,
        useCredit: enable,
        useTransformationCredit: currentGrant || enable,
      };
    });
    onChangeParams({ ...params, flats: updatedFlats });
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
      params.contractorFlatIds
    );
    onChangeParams({ ...params, flats: updatedFlats });
    if (onCalculate) onCalculate();
  };

  const handleToggleShopsCredit = (enable: boolean) => {
    const updatedFlats = params.flats.map((flat) => {
      const isContractor = params.contractorFlatIds?.includes(flat.id) || flat.isContractorShare;
      if ((flat.flatType !== 'shop' && flat.flatType !== 'basement_shop') || isContractor) return flat;
      const currentGrant = flat.useGrant !== undefined ? flat.useGrant : !!flat.useTransformationCredit;
      return {
        ...flat,
        useCredit: enable,
        useTransformationCredit: currentGrant || enable,
      };
    });
    onChangeParams({ ...params, flats: updatedFlats });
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

    const updatedFlats = params.flats.map((flat) => {
      const currentArea = Number(flat.area) || 0;
      return {
        ...flat,
        area: currentArea > 0 ? currentArea : ((flat.flatType === 'shop' || flat.flatType === 'basement_shop') ? Math.round(avgArea * 0.8) : avgArea),
      };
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

  const landowners = useMemo(() => params.landowners || [], [params.landowners]);
  const defaultShareDenominator = params.totalLandShareDenominator || 1000;

  const getOwnerSharePercent = (owner: LandownerItem): number => {
    if (owner.sharePercent !== undefined && owner.sharePercent > 0) {
      return Math.round(owner.sharePercent * 100) / 100;
    }
    const den = owner.landShareDenominator || defaultShareDenominator;
    if (owner.landShareNumerator !== undefined && owner.landShareNumerator > 0 && den > 0) {
      return Math.round(((owner.landShareNumerator / den) * 100) * 100) / 100;
    }
    return 0;
  };

  // Stage 7: Comprehensive Share & Allocation Audit
  const shareAudit = useMemo(() => {
    const flats = params.flats || [];
    const flatResMap = new Map((results.flatResults || []).map((fr) => [fr.id, fr]));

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
        if (isExplicitlyUnassignedFlat(f, params.contractorFlatIds)) {
          unassignedFlatsList.push(f);
        }
      }
    });

    const totalAllocatedArea = ownerArea + contractorArea;
    const actualOwnerSharePct = totalAllocatedArea > 0 ? Math.round((ownerArea / totalAllocatedArea) * 1000) / 10 : 100;
    const actualContractorSharePct = totalAllocatedArea > 0 ? Math.round((contractorArea / totalAllocatedArea) * 1000) / 10 : 0;

    const totalLandownerSharePct = Math.round(
      landowners.reduce((sum, o) => sum + getOwnerSharePercent(o), 0) * 100
    ) / 100;

    const hasLandowners = landowners.length > 0;
    const shareTotalMismatch = hasLandowners && Math.abs(totalLandownerSharePct - 100) > 0.5;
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
  }, [params.flats, params.contractorFlatIds, params.projectModel, params.contractorShareRate, results.flatResults, results.grossCostPerSqM, landowners]);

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

  // Unique Unit Allocation Handler (Enforces: 1 unit -> max 1 landowner OR contractor OR unassigned)
  const handleAssignFlatTarget = (flatId: number, targetValue: string) => {
    const linkedIds = new Set(getConnectedShopUnitIds(flatId));
    const currentIds = params.contractorFlatIds ? [...params.contractorFlatIds] : [];
    let nextContractorIds = currentIds;

    if (targetValue === '__CONTRACTOR__') {
      nextContractorIds = [...new Set([...currentIds.filter((id) => !linkedIds.has(id)), ...linkedIds])];
      const nextFlats = params.flats.map((f) =>
        linkedIds.has(f.id)
          ? {
              ...f,
              isContractorShare: true,
              ownerId: undefined,
            }
          : f
      );
      onChangeParams({
        ...params,
        contractorFlatIds: nextContractorIds,
        flats: nextFlats,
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
            }
          : f
      );
      const syncedShares = recalculateCentralLandSharesFromFlats({
        ...params,
        contractorFlatIds: nextContractorIds,
        flats: rawNextFlats,
      });
      onChangeParams({
        ...params,
        contractorFlatIds: nextContractorIds,
        flats: syncedShares.flats,
        landowners: syncedShares.landowners,
      });
      if (onCalculate) onCalculate();
      return;
    }

    if (targetValue === '__NEW_OWNER__') {
      const nextIndex = landowners.length + 1;
      const newOwnerId = `owner_${Date.now()}`;
      const newOwner: LandownerItem = {
        id: newOwnerId,
        name: `Malik ${nextIndex}`,
        tcOrTaxNo: '',
        phone: '',
        landShareDenominator: defaultShareDenominator,
        sharePercent: 0,
        existingUnitInfo: `${nextIndex}. Hak Sahibi`,
        specialAgreement: '',
      };
      const nextLandowners = [...landowners, newOwner];
      const rawNextFlats = params.flats.map((f) =>
        linkedIds.has(f.id)
          ? {
              ...f,
              isContractorShare: false,
              ownerId: newOwner.id,
              name: newOwner.name,
            }
          : f
      );
      const enforced = enforceSingleGrantPerOwnerOnFlats(rawNextFlats, nextLandowners, nextContractorIds);
      const syncedShares = recalculateCentralLandSharesFromFlats({
        ...params,
        contractorFlatIds: nextContractorIds,
        flats: enforced,
        landowners: nextLandowners,
      });
      onChangeParams({
        ...params,
        landownerCount: syncedShares.landowners.length,
        ownerDistributionMode: 'manual',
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
            name: targetOwner.companyName ? `${targetOwner.name} (${targetOwner.companyName})` : targetOwner.name,
            tc: targetOwner.tcOrTaxNo || f.tc || '',
          }
        : f
    );
    const enforcedFlats = enforceSingleGrantPerOwnerOnFlats(rawNextFlats, landowners, nextContractorIds);
    const syncedShares = recalculateCentralLandSharesFromFlats({
      ...params,
      contractorFlatIds: nextContractorIds,
      flats: enforcedFlats,
      landowners,
    });

    onChangeParams({
      ...params,
      ownerDistributionMode: 'manual',
      contractorFlatIds: nextContractorIds,
      flats: syncedShares.flats,
      landowners: syncedShares.landowners,
    });
    if (onCalculate) onCalculate();
  };

  // Landowner Form Actions
  const handleOpenNewLandowner = () => {
    setEditingLandownerId(null);
    setLandownerDraft({
      id: `owner_${Date.now()}`,
      name: '',
      companyName: '',
      phone: '',
      email: '',
      tcOrTaxNo: '',
      landShareNumerator: undefined,
      landShareDenominator: defaultShareDenominator,
      sharePercent: 0,
      existingUnitInfo: '',
      specialAgreement: '',
    });
    setDraftSelectedFlatIds([]);
    setIsLandownerFormOpen(true);
  };

  const handleOpenEditLandowner = (owner: LandownerItem) => {
    setEditingLandownerId(owner.id);
    setLandownerDraft({
      ...owner,
      landShareDenominator: owner.landShareDenominator || defaultShareDenominator,
      sharePercent: getOwnerSharePercent(owner),
    });
    const currentlyOwnedIds = params.flats
      .filter((f) => f.ownerId === owner.id && !(params.contractorFlatIds?.includes(f.id) || f.isContractorShare))
      .map((f) => f.id);
    setDraftSelectedFlatIds(currentlyOwnedIds);
    setIsLandownerFormOpen(true);
  };

  const handleSaveLandowner = () => {
    const trimmedName = (landownerDraft.name || '').trim();
    if (!trimmedName) {
      setAllocationNotice('Lütfen malik adı soyadı veya şirket unvanını girin.');
      return;
    }

    const ownerId = editingLandownerId || landownerDraft.id || `owner_${Date.now()}`;
    const den = landownerDraft.landShareDenominator || defaultShareDenominator;
    let pct = Number(landownerDraft.sharePercent) || 0;
    let num = landownerDraft.landShareNumerator;
    if (pct <= 0 && num && den > 0) {
      pct = Math.round(((num / den) * 100) * 100) / 100;
    } else if (pct > 0 && (!num || num <= 0)) {
      num = Math.round((pct / 100) * den);
    }

    const savedOwner: LandownerItem = {
      ...landownerDraft,
      id: ownerId,
      name: trimmedName,
      companyName: landownerDraft.companyName?.trim() || undefined,
      phone: landownerDraft.phone?.trim() || undefined,
      email: landownerDraft.email?.trim() || undefined,
      tcOrTaxNo: landownerDraft.tcOrTaxNo?.trim() || undefined,
      landShareNumerator: num,
      landShareDenominator: den,
      sharePercent: Math.max(0, Math.min(100, pct)),
      existingUnitInfo: landownerDraft.existingUnitInfo?.trim() || undefined,
      specialAgreement: landownerDraft.specialAgreement?.trim() || undefined,
    };

    const nextLandowners = editingLandownerId
      ? landowners.map((o) => (o.id === editingLandownerId ? savedOwner : o))
      : [...landowners, savedOwner];

    // Enforce tekil tahsis: only allow selecting units not held by contractor or another landowner
    const allowedSelectedSet = new Set(
      draftSelectedFlatIds.filter((fId) => {
        const flatObj = params.flats.find((fl) => fl.id === fId);
        if (!flatObj) return false;
        const isCont = !!(params.contractorFlatIds?.includes(flatObj.id) || flatObj.isContractorShare);
        if (isCont) return false;
        if (flatObj.ownerId && flatObj.ownerId !== ownerId) return false;
        return true;
      })
    );

    const displayName = savedOwner.companyName ? `${savedOwner.name} (${savedOwner.companyName})` : savedOwner.name;
    const rawNextFlats = params.flats.map((f) => {
      if (allowedSelectedSet.has(f.id)) {
        return {
          ...f,
          isContractorShare: false,
          ownerId: savedOwner.id,
          name: displayName,
          tc: savedOwner.tcOrTaxNo || f.tc || '',
        };
      }
      // If previously assigned to this owner and unchecked in the form, release it cleanly with standardized Malik X name
      if (f.ownerId === ownerId) {
        return {
          ...f,
          ownerId: undefined,
          name: `Malik ${f.id}`,
        };
      }
      return f;
    });
    const enforcedFlats = enforceSingleGrantPerOwnerOnFlats(rawNextFlats, nextLandowners, params.contractorFlatIds);
    const syncedShares = recalculateCentralLandSharesFromFlats({
      ...params,
      flats: enforcedFlats,
      landowners: nextLandowners,
    });

    onChangeParams({
      ...params,
      landownerCount: syncedShares.landowners.length,
      ownerDistributionMode: 'manual',
      landowners: syncedShares.landowners,
      flats: syncedShares.flats,
    });
    if (onCalculate) onCalculate();
    setIsLandownerFormOpen(false);
    setEditingLandownerId(null);
    setAllocationNotice(null);
  };

  const handleRequestDeleteLandowner = (ownerId: string, ownerName: string) => {
    setPendingDeleteOwner({ id: ownerId, name: ownerName });
  };

  const handleConfirmDeleteLandowner = () => {
    if (!pendingDeleteOwner) return;
    const ownerId = pendingDeleteOwner.id;
    const nextLandowners = landowners.filter((o) => o.id !== ownerId);
    const rawNextFlats = params.flats.map((f) =>
      f.ownerId === ownerId
        ? {
            ...f,
            ownerId: undefined,
            name: `Malik ${f.id}`,
          }
        : f
    );
    const syncedShares = recalculateCentralLandSharesFromFlats({
      ...params,
      flats: rawNextFlats,
      landowners: nextLandowners,
    });
    onChangeParams({
      ...params,
      landownerCount: Math.max(1, syncedShares.landowners.length),
      landowners: syncedShares.landowners,
      flats: syncedShares.flats,
    });
    if (onCalculate) onCalculate();
    setPendingDeleteOwner(null);
  };

  // Sync existing named flats into Landowner registry without duplicates
  const handleSyncLandownersFromFlats = () => {
    const synced = ensureUnifiedOwnersAndFlatsSync(params);
    onChangeParams({
      ...params,
      landowners: synced.landowners,
      flats: synced.flats,
      landownerCount: synced.landownerCount,
    });
    setAllocationNotice(`${synced.landowners.length} malik ve bağımsız bölüm arsa payları tek merkezden senkronize edildi.`);
    if (onCalculate) onCalculate();
  };

  // Normalize landowner share percentages to total 100% and sync with flats
  const handleNormalizeLandownerShares = () => {
    const synced = recalculateCentralLandSharesFromFlats(params);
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
        const flatNo = `daire ${item.flat.id}`.toLowerCase();
        const shopNo = `dükkan ${item.flat.id}`.toLowerCase();
        const idStr = `${item.flat.id}`;
        const name = (item.flat.name || '').toLowerCase();
        const tc = (item.flat.tc || '').toLowerCase();
        const desc = (item.flat.description || '').toLowerCase();
        const ownerName = (item.linkedOwner?.name || '').toLowerCase();
        return flatNo.includes(q) || shopNo.includes(q) || idStr.includes(q) || name.includes(q) || tc.includes(q) || desc.includes(q) || ownerName.includes(q);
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
  }, [mergedFlats, effectiveFloorFilter, searchQuery, activeFilter, sortBy]);

  const visibleSchematicFloors = useMemo(() => {
    const filteredIds = new Set(filteredFlats.map((item) => item.flat.id));
    return groupedFloorsAll
      .filter(([floor]) => effectiveFloorFilter === 'all' || floor === effectiveFloorFilter)
      .map(([floor, items]) => [floor, items.filter((item) => filteredIds.has(item.flat.id))] as const)
      .filter(([, items]) => items.length > 0);
  }, [groupedFloorsAll, effectiveFloorFilter, filteredFlats]);

  // Dynamic metrics for filtered items
  const filteredMetrics = useMemo(() => {
    const count = filteredFlats.length;
    const totalFlatsCount = params.flats.length;
    const totalAreaFiltered = filteredFlats.reduce((sum, item) => sum + (item.flat.area || 0), 0);
    const totalDownPaymentFiltered = filteredFlats
      .filter((i) => !i.isContractor)
      .reduce((sum, item) => sum + (item.flat.downPayment || 0), 0);
    const totalDebtFiltered = filteredFlats
      .filter((i) => !i.isContractor)
      .reduce((sum, item) => sum + (item.calc?.netRemainingDebt || 0), 0);
    const totalSupportFiltered = filteredFlats
      .filter((i) => !i.isContractor)
      .reduce((sum, item) => sum + (item.calc?.usedGrant || 0) + (item.calc?.usedCredit || 0), 0);

    return {
      count,
      totalFlatsCount,
      totalArea: totalAreaFiltered,
      totalDownPayment: totalDownPaymentFiltered,
      totalDebt: totalDebtFiltered,
      totalSupport: totalSupportFiltered,
    };
  }, [filteredFlats, params.flats.length]);

  // CSV Export Handler (Hem 6306 Hibe hem 6306 Kredi hem de Merkezi Malik Hisse % ayrı sütunlarda dışa aktarılır)
  const handleExportCSV = () => {
    const headers = [
      'Daire No',
      'Mülkiyet Durumu',
      'Kat No',
      'Cephe',
      'Daire Tipi',
      'Hak Sahibi Adı Soyadı',
      'TC Kimlik No',
      'Brüt Alan (m²)',
      'Şerefiye Çarpanı',
      'Tapu Arsa Payı (Pay/Payda)',
      'Malik Arsa Hisse Oranı (%)',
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
        `"${(f.flatType === 'shop' || f.flatType === 'basement_shop') ? 'Dükkan' : 'Daire'} ${f.id}"`,
        isContractor ? '"Müteahhit Payı"' : '"Hak Sahibi"',
        `"${floorText}"`,
        `"${facadeLabel}"`,
        `"${flatType}"`,
        `"${(f.name || '').replace(/"/g, '""')}"`,
        `"${f.tc || '-'}"`,
        f.area,
        f.serefiyeMultiplier || 1.0,
        `"${f.landShareNumerator || 0}/${f.landShareDenominator || params.totalLandShareDenominator || 1000}"`,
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
                %{shareAudit.totalLandownerSharePct.toFixed(1)} Hisse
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
                      • Malik arsa hisse toplamı %{shareAudit.totalLandownerSharePct.toFixed(1)} (%100 olmalı)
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

      {/* TEK EKRAN BİRLEŞİK DÜZEN: Önce Malikler & Paylaşım Tablosu, ardından Politika / Ödeme / Şerefiye Ayarları */}
      <div className="flex flex-col gap-5">
        {/* 4. PAY ORANLARI VE MALİK ÖDEME POLİTİKASI */}
        <div className={`order-4 rounded-3xl border ${cardBg} shadow-sm overflow-hidden`}>
        <button
          type="button"
          onClick={() => setIsPolicyOpen(!isPolicyOpen)}
          className={`w-full px-6 py-4 flex items-center justify-between text-left transition-colors border-b cursor-pointer ${accordionHeaderBg}`}
        >
          <div className="flex items-center gap-2.5">
            <Percent className="w-4 h-4 text-indigo-500" />
            <span className={`text-xs font-bold uppercase tracking-wider ${titleText}`}>
              4. Malik Ödeme Politikası &amp; Müteahhit Pay Oranları
            </span>
          </div>
          <span>{isPolicyOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
        </button>

        {isPolicyOpen && (
          <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(params.projectModel === 'contractorService' || params.projectModel === 'cash') && (
              <div>
                <label className={`block text-xs ${labelColor} mb-1.5 font-bold`}>Müteahhitlik Hizmet Bedeli (%):</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={params.contractorFeeRate ?? 15}
                  onChange={(e) => updateParam('contractorFeeRate', parseFloat(e.target.value) || 0)}
                  className={`w-full text-xs px-3.5 py-2.5 rounded-xl border font-mono font-bold ${inputBg}`}
                />
              </div>
            )}

            {params.projectModel === 'contractorShare' && (
              <div>
                <label className={`block text-xs ${labelColor} mb-1.5 font-bold`}>Müteahhit Pay Oranı (%):</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={params.contractorShareRate ?? 50}
                  onChange={(e) => updateParam('contractorShareRate', parseFloat(e.target.value) || 0)}
                  className={`w-full text-xs px-3.5 py-2.5 rounded-xl border font-mono font-bold ${inputBg}`}
                />
              </div>
            )}

            {params.projectModel === 'urbanTransformation' && (
              <div className="col-span-2 grid grid-cols-2 gap-3 p-2.5 bg-indigo-50/70 rounded-xl border border-indigo-200">
                <div>
                  <label className="text-xs font-bold text-indigo-950 flex items-center gap-1.5 mb-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!params.hasZoningIncrease}
                      onChange={(e) => updateParam('hasZoningIncrease', e.target.checked)}
                      className="w-4 h-4 rounded text-indigo-600"
                    />
                    <span>İmar / Kat Artışı Var</span>
                  </label>
                  {params.hasZoningIncrease && (
                    <div className="flex items-center gap-1 mt-1">
                      <span className="text-[10px] text-indigo-900 font-bold">Artış Oranı (%):</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={params.zoningIncreaseRate ?? 20}
                        onChange={(e) => updateParam('zoningIncreaseRate', parseFloat(e.target.value) || 0)}
                        className="w-16 text-xs px-2 py-1 rounded border border-indigo-300 font-mono font-bold bg-white"
                      />
                    </div>
                  )}
                </div>

                {params.hasZoningIncrease && (
                  <div>
                    <label className="block text-[10px] font-bold text-indigo-950 mb-1">Ekstra Daire Kullanımı:</label>
                    <select
                      value={params.zoningExtraFlatsAction || 'sellForOwners'}
                      onChange={(e) => updateParam('zoningExtraFlatsAction', e.target.value as any)}
                      className="w-full text-xs px-2 py-1 rounded border border-indigo-300 font-bold bg-white text-indigo-950"
                    >
                      <option value="sellForOwners">Satılıp Malik Borcundan Düşülsün</option>
                      <option value="contractor">Müteahhit Payına Aktarılsın</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className={`block text-xs ${labelColor} mb-1.5`}>Malik Maliyet Hesabı Esası:</label>
              <select
                value={params.includeProfitOwner}
                onChange={(e) => updateParam('includeProfitOwner', e.target.value as any)}
                className={`w-full text-xs px-3.5 py-2.5 rounded-xl border ${inputBg}`}
              >
                <option value="yes">Genel Proje Bedeli Üzerinden</option>
                <option value="no">Yalnızca Net İnşaat Maliyeti Üzerinden</option>
              </select>
            </div>

            <div className={`lg:col-span-2 rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${innerCardBg}`}>
              <div className="space-y-1">
                <span className={`block text-[11px] font-bold ${titleText}`}>
                  Birim m² Fiyatları (1. Aşamadan Okunur)
                </span>
                <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] ${mutedText}`}>
                  <span>
                    Konut:{' '}
                    <strong className={strongText}>
                      {params.manualFlatUnitPrice && params.manualFlatUnitPrice > 0
                        ? `${params.manualFlatUnitPrice.toLocaleString('tr-TR')} TL/m²`
                        : `Otomatik (${Math.round(results.grossCostPerSqM || 0).toLocaleString('tr-TR')} TL/m²)`}
                    </strong>
                  </span>
                  <span>
                    Dükkân:{' '}
                    <strong className={strongText}>
                      {params.manualShopUnitPrice && params.manualShopUnitPrice > 0
                        ? `${params.manualShopUnitPrice.toLocaleString('tr-TR')} TL/m²`
                        : 'Konut fiyatıyla aynı'}
                    </strong>
                  </span>
                </div>
              </div>
              {onNavigateToPricing && (
                <button
                  type="button"
                  onClick={onNavigateToPricing}
                  className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-indigo-500/20 hover:bg-indigo-500/30 border-indigo-500/40 text-indigo-200'
                      : 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-700'
                  }`}
                >
                  1. Aşamada Düzenle →
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 5. ÖDEME PLANLARI VE HAKEDİŞ ORANLARI / TAKSİTLİ ÖDEME SEÇENEĞİ */}
      <div className={`order-5 rounded-3xl border ${cardBg} shadow-sm overflow-hidden`}>
        <button
          type="button"
          onClick={() => setIsStagesOpen(!isStagesOpen)}
          className={`w-full px-6 py-4 flex items-center justify-between text-left transition-colors border-b cursor-pointer ${accordionHeaderBg}`}
        >
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4 text-emerald-500" />
            <span className={`text-xs font-bold uppercase tracking-wider ${titleText}`}>
              5. Ödeme Planı Şablonu (Fiziki Hakediş / Aylık Taksitli / Hibrit)
            </span>
          </div>
          <span>{isStagesOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
        </button>

        {isStagesOpen && (
          <div className="p-6 space-y-6">
            {/* Ödeme Modeli Seçici (Aşamalı vs Taksitli vs Hibrit) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Ödeme ve Hakediş Tahsilat Modeli:
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => updateParam('paymentPlanType', 'stages')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    (params.paymentPlanType || 'stages') === 'stages'
                      ? 'bg-indigo-50 border-indigo-500 text-indigo-950 ring-2 ring-indigo-500/20 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-xs flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-indigo-600" />
                      5 Kademeli Fiziki Hakediş
                    </span>
                    {(params.paymentPlanType || 'stages') === 'stages' && (
                      <span className="w-2 h-2 rounded-full bg-indigo-600" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    Sözleşme, temel, kaba, ince ve iskân fiziki inşaat ilerleme yüzdelerine göre 5 kademeli tahsilat.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => updateParam('paymentPlanType', 'installments')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    params.paymentPlanType === 'installments'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/20 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-xs flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-emerald-600" />
                      Aylık Eşit Taksitli Ödeme
                    </span>
                    {params.paymentPlanType === 'installments' && (
                      <span className="w-2 h-2 rounded-full bg-emerald-600" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    Kalan borcun {params.installmentCount || 12} aya bölünerek eşit vadelerle tahsil edilmesi.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => updateParam('paymentPlanType', 'hybrid')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    params.paymentPlanType === 'hybrid'
                      ? 'bg-purple-50 border-purple-500 text-purple-950 ring-2 ring-purple-500/20 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-xs flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-purple-600" />
                      Karma (Ara Ödemeli + Taksit)
                    </span>
                    {params.paymentPlanType === 'hybrid' && (
                      <span className="w-2 h-2 rounded-full bg-purple-600" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-tight">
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
                  className={`p-4 rounded-2xl text-xs flex items-center justify-between font-semibold border ${
                    isStageValid
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                      : 'bg-rose-50 text-rose-900 border-rose-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {isStageValid ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {isStageValid
                        ? 'Ödeme aşaması dağılımı dengelendi (%100)'
                        : `Hatalı Dağılım: Toplam yüzde %100 olmalıdır. (Şu an: %${stageTotal.toFixed(1)})`}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums bg-white/60 px-3 py-1 rounded-lg border border-slate-200/40">
                    {params.stage1Pay} + {params.stage2Pay} + {params.stage3Pay} + {params.stage4Pay} + {params.stage5Pay} = %{stageTotal.toFixed(1)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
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
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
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
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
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
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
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
                    <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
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
                <div className="overflow-x-auto border border-slate-200/60 rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider">
                        <th className="p-3">İnşaat Ödeme Aşaması</th>
                        <th className="p-3 text-right">Oran</th>
                        <th className="p-3 text-right text-indigo-700">Malik Geliri</th>
                        <th className="p-3 text-right text-rose-700">Tahmini Gider</th>
                        <th className="p-3 text-right">Dönem Dengesi</th>
                        <th className="p-3 text-right">Kümülatif Kasa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {results.cashFlowRows?.map((row) => (
                        <tr key={row.stageNumber} className="hover:bg-slate-50/50">
                          <td className="p-3 font-semibold text-slate-800">{row.name}</td>
                          <td className="p-3 text-right font-mono text-slate-600">
                            %{row.stageNumber === 1 ? params.stage1Pay : row.stageNumber === 2 ? params.stage2Pay : row.stageNumber === 3 ? params.stage3Pay : row.stageNumber === 4 ? params.stage4Pay : params.stage5Pay}
                          </td>
                          <td className="p-3 text-right font-mono text-indigo-700">
                            {row.income.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                          </td>
                          <td className="p-3 text-right font-mono text-rose-700">
                            {row.expense.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                          </td>
                          <td className={`p-3 text-right font-mono ${row.periodBalance >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                            {row.periodBalance >= 0 ? '+' : ''}{row.periodBalance.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                          </td>
                          <td className={`p-3 text-right font-mono font-bold ${row.cumulativeBalance >= 0 ? 'text-indigo-700' : 'text-rose-700'}`}>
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
                      <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                        <Clock className="w-4 h-4 text-emerald-600" />
                        Taksit Vadesi & Süresi Seçimi
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Kat maliklerinin net kalan borçları seçilen vade boyunca eşit aylık taksitlere bölünür.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-600">Özel Vade (Ay):</span>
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
                    <span className="block text-[10px] uppercase font-bold text-slate-500 tracking-wider">Toplam Taksitlenecek Borç</span>
                    <span className="block text-lg font-extrabold font-mono text-slate-900">
                      {totalRemainingDebt.toLocaleString('tr-TR')} <span className="text-xs">TL</span>
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      {ownerFlats.length} Hak Sahibi Dairesi
                    </span>
                  </div>

                  <div className={`p-4 rounded-2xl border ${innerCardBg} space-y-1`}>
                    <span className="block text-[10px] uppercase font-bold text-slate-500 tracking-wider">Aylık Toplam Şantiye Geliri</span>
                    <span className="block text-lg font-extrabold font-mono text-emerald-700">
                      {(results.totalMonthlyInstallments || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} <span className="text-xs">TL/Ay</span>
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      Her ay kasaya girecek toplam taksit
                    </span>
                  </div>

                  <div className={`p-4 rounded-2xl border ${innerCardBg} space-y-1`}>
                    <span className="block text-[10px] uppercase font-bold text-slate-500 tracking-wider">Daire Başı Ortalama Taksit</span>
                    <span className="block text-lg font-extrabold font-mono text-indigo-700">
                      {(ownerFlats.length > 0 && results.totalMonthlyInstallments
                        ? results.totalMonthlyInstallments / ownerFlats.length
                        : 0
                      ).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}{' '}
                      <span className="text-xs">TL/Ay</span>
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      Ortalama 1 bağımsız bölüm yükü
                    </span>
                  </div>

                  <div className={`p-4 rounded-2xl border ${innerCardBg} space-y-1`}>
                    <span className="block text-[10px] uppercase font-bold text-slate-500 tracking-wider">Vade & Taksit Süresi</span>
                    <span className="block text-lg font-extrabold font-mono text-purple-700">
                      {params.installmentCount || 12} <span className="text-xs">Ay Vadeli</span>
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      Her ayın 1-5'i arası tahsilat
                    </span>
                  </div>
                </div>

                {/* Daire Bazlı Aylık Taksit Tablosu */}
                <div className="overflow-x-auto border border-slate-200/60 rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider">
                        <th className="p-3">Daire No / Hak Sahibi</th>
                        <th className="p-3 text-right">Daire Payı Bedeli</th>
                        <th className="p-3 text-right text-indigo-700">Peşinat</th>
                        <th className="p-3 text-right text-emerald-700">Dönüşüm Desteği</th>
                        <th className="p-3 text-right">Net Kalan Borç</th>
                        <th className="p-3 text-center">Vade</th>
                        <th className="p-3 text-right text-emerald-800 font-bold bg-emerald-50/50">Aylık Taksit Tutarı</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {results.flatResults
                        .filter((f) => !f.isContractorShare)
                        .map((flat) => {
                          const totalSupport = (flat.usedGrant || 0) + (flat.usedCredit || 0);
                          return (
                            <tr
                              key={flat.id}
                              className="hover:bg-slate-50 transition-colors"
                            >
                              <td className="p-3 font-semibold text-slate-900">
                                <div className="flex items-center gap-2">
                                  <span>Daire {flat.id} ({flat.name})</span>
                                  {(flat.flatType === 'shop' || flat.flatType === 'basement_shop') && (
                                    <span className="text-[9px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-md border border-amber-200">
                                      {flat.flatType === 'basement_shop' ? 'BODRUM İŞYERİ' : 'DÜKKAN'}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="p-3 text-right font-mono text-slate-700">
                                {flat.grossPay.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                              </td>
                              <td className="p-3 text-right font-mono text-indigo-700">
                                {flat.downPayment.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                              </td>
                              <td className="p-3 text-right font-mono text-emerald-700 font-semibold">
                                {totalSupport > 0 ? (
                                  <div>
                                    <div>-{totalSupport.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</div>
                                    <div className="text-[10px] text-slate-500 font-normal">
                                      {(flat.usedGrant || 0) > 0 ? `Hibe: ${(flat.usedGrant || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}` : ''}
                                      {(flat.usedGrant || 0) > 0 && (flat.usedCredit || 0) > 0 ? ' + ' : ''}
                                      {(flat.usedCredit || 0) > 0 ? `Kredi: ${(flat.usedCredit || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}` : ''}
                                    </div>
                                  </div>
                                ) : (
                                  '-'
                                )}
                              </td>
                              <td className="p-3 text-right font-mono font-bold text-slate-900">
                                {flat.netRemainingDebt.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                              </td>
                              <td className="p-3 text-center font-mono text-slate-600">
                                {flat.netRemainingDebt > 0 ? `${params.installmentCount || 12} Ay` : '-'}
                              </td>
                              <td className="p-3 text-right font-mono font-bold text-emerald-800 bg-emerald-50/50">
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
                <div className="bg-purple-50/60 border border-purple-200 rounded-2xl p-4 text-xs text-purple-900 leading-relaxed">
                  <h5 className="font-bold text-purple-900 mb-1 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-purple-600" />
                    Karma / Hibrit Ödeme Modeli Açıklaması:
                  </h5>
                  <p>
                    Bu modelde kat malikleri başlangıçta peşinatlarını öder; inşaatın kritik dönemlerinde 2 adet ara ödeme (%25 Kaba İnşaat Bitiminde + %15 İskân Aşamasında) gerçekleştirir. Kalan bakiye ise {params.installmentCount || 12} eşit aylık taksite bölünerek hafifletilmiş vadelerle tahsil edilir.
                  </p>
                </div>

                <div className="overflow-x-auto border border-slate-200/60 rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider">
                        <th className="p-3">Daire / Malik</th>
                        <th className="p-3 text-right text-indigo-800 bg-indigo-50/30">Peşinat Ödemesi</th>
                        <th className="p-3 text-right">Kalan Net Borç</th>
                        <th className="p-3 text-right text-indigo-700">1. Ara Ödeme (%25)</th>
                        <th className="p-3 text-right text-purple-700">2. Ara Ödeme (%15 İskân)</th>
                        <th className="p-3 text-right text-slate-700">Taksitlendirilen Bakiye (%60)</th>
                        <th className="p-3 text-right text-emerald-800 font-bold bg-emerald-50/50">
                          Aylık Taksit ({params.installmentCount || 12} Ay)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {results.flatResults
                        .filter((f) => !f.isContractorShare)
                        .map((flat) => {
                        const interim1 = Math.round(flat.netRemainingDebt * 0.25);
                        const interim2 = Math.round(flat.netRemainingDebt * 0.15);
                        const remainingToInstallments = Math.max(0, flat.netRemainingDebt - interim1 - interim2);
                        const hybridMonthly = Math.round(remainingToInstallments / Math.max(1, params.installmentCount || 12));

                        return (
                          <tr key={flat.id} className="hover:bg-slate-50 transition-colors">
                            <td className="p-3 font-semibold text-slate-900">
                              <div className="flex items-center gap-2">
                                <span>Daire {flat.id} ({flat.name})</span>
                                {(flat.flatType === 'shop' || flat.flatType === 'basement_shop') && (
                                  <span className="text-[9px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-md border border-amber-200">
                                    {flat.flatType === 'basement_shop' ? 'BODRUM İŞYERİ' : 'DÜKKAN'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="p-2 text-right bg-indigo-50/30">
                              <div className="relative">
                                <input
                                  type="number"
                                  value={params.flats.find(f => f.id === flat.id)?.downPayment || 0}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value) || 0;
                                    const fIdx = params.flats.findIndex(f => f.id === flat.id);
                                    if (fIdx !== -1) handleFlatChange(fIdx, 'downPayment', val);
                                  }}
                                  className="w-full text-right font-mono font-bold text-indigo-700 bg-white border border-indigo-200 rounded-lg px-2 py-1 focus:ring-2 focus:ring-indigo-400 outline-none text-xs"
                                />
                                <span className="absolute left-2 top-1.5 text-[9px] text-indigo-400 font-bold">₺</span>
                              </div>
                            </td>
                            <td className="p-3 text-right font-mono text-slate-900 font-bold">
                              {flat.netRemainingDebt.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                            </td>
                            <td className="p-3 text-right font-mono text-indigo-700">
                              {interim1.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                            </td>
                            <td className="p-3 text-right font-mono text-purple-700">
                              {interim2.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                            </td>
                            <td className="p-3 text-right font-mono text-slate-700 font-semibold">
                              {remainingToInstallments.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                            </td>
                            <td className="p-3 text-right font-mono font-bold text-emerald-800 bg-emerald-50/50">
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

      {/* 6. ŞEREFİYE & KAT/CEPHE DEĞERLEME VE ARSA PAYI (KMK) DENGESİ MODÜLÜ */}
      <div className={`order-6 rounded-3xl border ${cardBg} shadow-sm overflow-hidden`}>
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
                  6. Şerefiye (Kat / Cephe / Manzara) &amp; Arsa Payı (KMK) Değerleme Modülü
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
                    <Award className="w-4 h-4 text-amber-600" />
                    <h4 className="text-xs font-bold uppercase text-slate-800">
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

                <p className="text-xs text-slate-600 leading-relaxed">
                  Şerefiye çarpanı aktif edildiğinde, binanın toplam inşaat maliyet havuzu <strong>asla değişmez</strong>;
                  ancak zemin kat ile manzaralı üst kat ve güney cephe dairelerin katkı payı oranları adil olarak ağırlıklandırılır.
                </p>

                {/* Hızlı Şablon Butonları */}
                <div className="pt-2 border-t border-slate-200/80 space-y-2">
                  <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Hızlı Şerefiye Şablonları:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleApplyAutoSerefiye('standard')}
                      className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      <span>Standart Kat & Cephe Dağıtımı</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyAutoSerefiye('luxury')}
                      className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <TrendingUp className="w-3.5 h-3.5 text-purple-600" />
                      <span>Lüks / Üst Kat Ağırlıklı</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyAutoSerefiye('reset')}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                      <span>Sıfırla (Eşit 1.00)</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* B) Kat Mülkiyeti Kanunu (KMK) Arsa Payı Dengeleme Modülü */}
              <div className={`p-5 rounded-2xl border ${innerCardBg} space-y-4`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Scale className="w-4 h-4 text-emerald-600" />
                    <h4 className="text-xs font-bold uppercase text-slate-800">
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

                <p className="text-xs text-slate-600 leading-relaxed">
                  Kat maliklerinin tapudaki mevcut arsa payı hisse oranı ile yeni projede aldıkları bağımsız bölümün değeri
                  karşılaştırılır. Arsa payından daha küçük daire alan maliklere <strong>alacak/mahsup hakkı</strong>, daha büyük daire alanlara <strong>dengeleme borcu</strong> yansıtılır.
                </p>

                <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-600">Toplam Arsa Paydası:</span>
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
                      className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                      title="Her dairenin arsa payını brüt m² alanına orantılı olarak dağıtır"
                    >
                      <Compass className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                      <span>m² Alanına Orantılı Dağıt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyAutoLandShare('equal')}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                      title="Tüm dairelere eşit hisse payı dağıtır"
                    >
                      <Scale className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                      <span>Eşit Dağıt</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* C) Şerefiye & Arsa Payı Özet Metrik Şeridi */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-amber-50/50 rounded-xl border border-amber-200/70 space-y-0.5">
                <span className="text-[10px] uppercase font-bold text-amber-800 block">Şerefiye Durumu</span>
                <strong className="text-sm font-mono text-amber-950 font-bold">
                  {params.enableSerefiye ? 'Aktif (Ağırlıklı)' : 'Pasif (Eşit Dağılım)'}
                </strong>
                <span className="text-[10px] text-amber-700 block">Toplam inşaat maliyeti korunur</span>
              </div>

              <div className="p-3 bg-indigo-50/50 rounded-xl border border-indigo-200/70 space-y-0.5">
                <span className="text-[10px] uppercase font-bold text-indigo-800 block">En Yüksek Şerefiye</span>
                <strong className="text-sm font-mono text-indigo-950 font-bold">
                  {Math.max(...params.flats.map((f) => f.serefiyeMultiplier || 1.0)).toFixed(2)}x
                </strong>
                <span className="text-[10px] text-indigo-700 block">Üst Kat / Dubleks / Güney</span>
              </div>

              <div className="p-3 bg-slate-100/70 rounded-xl border border-slate-200 space-y-0.5">
                <span className="text-[10px] uppercase font-bold text-slate-600 block">En Düşük Şerefiye</span>
                <strong className="text-sm font-mono text-slate-900 font-bold">
                  {Math.min(...params.flats.map((f) => f.serefiyeMultiplier || 1.0)).toFixed(2)}x
                </strong>
                <span className="text-[10px] text-slate-500 block">Zemin Kat / Arka Cephe</span>
              </div>

              <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-200/70 space-y-0.5">
                <span className="text-[10px] uppercase font-bold text-emerald-800 block">Arsa Payı Dengesi</span>
                <strong className="text-sm font-mono text-emerald-950 font-bold">
                  {params.enableLandShareBalancing ? 'Mahsuplaşma Aktif' : 'Standart'}
                </strong>
                <span className="text-[10px] text-emerald-700 block">Payda: /{params.totalLandShareDenominator || 1000}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 1. ARSA MALİKLERİ VE HİSSE YÖNETİMİ KONTROL PANELİ (Birleşik Tablo İle Tek Merkezden Bağlı) */}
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
                      1. Arsa Malikleri &amp; Hisse Yönetimi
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
                          Toplam Hisse: %{shareAudit.totalLandownerSharePct.toFixed(1)}
                        </span>
                      </>
                    )}
                  </div>
                  <p className={`text-[11px] ${mutedText}`}>
                    Malik kimlik, iletişim, arsa payı m², mevcut bölüm ve özel anlaşma bilgilerini yönetin; yeni bölümleri tekil olarak tahsis edin.
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-2 flex-wrap">
                {landowners.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={handleDistributeLandownerSharesByAssignedArea}
                      className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                      title="Her malikin tapu arsa hissesini kendisine atanan bağımsız bölümlerin toplam m² alanına göre dağıt"
                    >
                      Arsa Payını m²’ye Göre Dağıt
                    </button>
                    <button
                      type="button"
                      onClick={handleDistributeLandownerSharesEqually}
                      className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                      title="Tüm maliklere eşit tapu arsa payı dağıt"
                    >
                      Eşit Hisse Dağıt
                    </button>
                  </>
                )}
                {landowners.length > 0 && shareAudit.shareTotalMismatch && (
                  <button
                    type="button"
                    onClick={handleNormalizeLandownerShares}
                    className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    Hisseleri %100 Yap
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenNewLandowner}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Yeni Malik Ekle</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsLandownerPanelOpen(!isLandownerPanelOpen)}
                  aria-label={isLandownerPanelOpen ? 'Malik listesini daralt' : 'Malik listesini genişlet'}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                >
                  {isLandownerPanelOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isLandownerPanelOpen && (
              <div className="p-5 space-y-4">
                {/* Toplam Malik Sayısı & Otomatik / Manuel Çoklu Bölüm Dağıtım Çubuğu */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
                      <label htmlFor="stage7LandownerCountInput" className="text-xs font-bold text-slate-700 whitespace-nowrap">
                        Toplam Malik Sayısı:
                      </label>
                      <input
                        id="stage7LandownerCountInput"
                        type="number"
                        min={1}
                        max={200}
                        value={params.landownerCount ?? (landowners.length || shareAudit.ownerUnitsCount || 1)}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(200, parseInt(e.target.value, 10) || 1));
                          handleLandownerCountAndDistribute(val, true);
                        }}
                        className="w-16 px-2 py-1 rounded-lg border border-slate-300 font-mono text-xs font-bold text-center text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleLandownerCountAndDistribute(
                            params.landownerCount ?? (landowners.length || shareAudit.ownerUnitsCount || 1),
                            true
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                        title="Malik sayısına göre bağımsız bölümleri otomatik dağıt ve 6306 tek hibe kuralını uygula"
                      >
                        Otomatik Dağıt
                      </button>
                    </div>
                    <div className="text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">{shareAudit.ownerUnitsCount} Malik Bölümü</span>
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span className="font-semibold text-slate-800">
                        {params.landownerCount ?? (landowners.length || shareAudit.ownerUnitsCount)} Malik
                      </span>
                      {shareAudit.ownerUnitsCount > (params.landownerCount ?? (landowners.length || shareAudit.ownerUnitsCount)) ? (
                        <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                          Çoklu Bölüm Seçimi Aktif (Bazı malikler 1’den fazla bölüm alıyor)
                        </span>
                      ) : (
                        <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                          1’e 1 Otomatik Dağıtım
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-900">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>6306 Kuralı: Her malik sadece 1 bağımsız bölüm için hibe alabilir (ek bölümlerde yalnız kredi).</span>
                  </div>
                </div>

                {/* Inline Malik Ekle / Düzenle Formu */}
                {isLandownerFormOpen && (
                  <div className="p-4 rounded-2xl bg-indigo-50/40 border border-indigo-200 space-y-4">
                    <div className="flex items-center justify-between border-b border-indigo-200/60 pb-2.5">
                      <span className="text-xs font-black uppercase tracking-wider text-indigo-950">
                        {editingLandownerId ? 'Malik Bilgilerini Düzenle' : 'Yeni Arsa Maliki Ekle'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsLandownerFormOpen(false)}
                        aria-label="Malik formunu kapat"
                        className="text-slate-400 hover:text-slate-700 cursor-pointer p-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Ad Soyad / Yetkili *</label>
                        <input
                          type="text"
                          value={landownerDraft.name}
                          onChange={(e) => setLandownerDraft({ ...landownerDraft, name: e.target.value })}
                          placeholder="Örn: Ahmet Yılmaz"
                          className={`w-full px-3 py-2 rounded-xl border font-semibold ${inputBg}`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Şirket Unvanı (Opsiyonel)</label>
                        <input
                          type="text"
                          value={landownerDraft.companyName || ''}
                          onChange={(e) => setLandownerDraft({ ...landownerDraft, companyName: e.target.value })}
                          placeholder="Örn: Yılmaz İnşaat A.Ş."
                          className={`w-full px-3 py-2 rounded-xl border ${inputBg}`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Telefon</label>
                        <input
                          type="text"
                          value={landownerDraft.phone || ''}
                          onChange={(e) => setLandownerDraft({ ...landownerDraft, phone: e.target.value })}
                          placeholder="05XX XXX XX XX"
                          className={`w-full px-3 py-2 rounded-xl border font-mono ${inputBg}`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">T.C. / Vergi No</label>
                        <input
                          type="text"
                          maxLength={11}
                          value={landownerDraft.tcOrTaxNo || ''}
                          onChange={(e) => setLandownerDraft({ ...landownerDraft, tcOrTaxNo: e.target.value })}
                          placeholder="11 haneli TC / VKN"
                          className={`w-full px-3 py-2 rounded-xl border font-mono ${inputBg}`}
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">E-posta</label>
                        <input
                          type="email"
                          value={landownerDraft.email || ''}
                          onChange={(e) => setLandownerDraft({ ...landownerDraft, email: e.target.value })}
                          placeholder="ornek@posta.com"
                          className={`w-full px-3 py-2 rounded-xl border ${inputBg}`}
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Hisse Oranı (%)</label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="100"
                            value={landownerDraft.sharePercent ?? ''}
                            onChange={(e) => {
                              const pct = Math.max(0, Math.min(100, parseFloat(e.target.value) || 0));
                              const den = landownerDraft.landShareDenominator || defaultShareDenominator;
                              setLandownerDraft({
                                ...landownerDraft,
                                sharePercent: pct,
                                landShareNumerator: Math.round((pct / 100) * den),
                              });
                            }}
                            placeholder="Örn: 25"
                            className={`w-full px-3 py-2 rounded-xl border font-mono font-bold ${inputBg}`}
                          />
                          <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
                            {params.landArea && params.landArea > 0
                              ? `${Math.round(((params.landArea * (landownerDraft.sharePercent || 0)) / 100) * 10) / 10} m²`
                              : ''}
                          </span>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Tapu Arsa Payı (Pay / Payda)</label>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min="0"
                            value={landownerDraft.landShareNumerator ?? ''}
                            onChange={(e) => {
                              const num = Math.max(0, parseFloat(e.target.value) || 0);
                              const den = landownerDraft.landShareDenominator || defaultShareDenominator;
                              const pct = den > 0 ? Math.round(((num / den) * 100) * 100) / 100 : 0;
                              setLandownerDraft({
                                ...landownerDraft,
                                landShareNumerator: num,
                                sharePercent: pct,
                              });
                            }}
                            placeholder="Pay"
                            className={`w-1/2 px-2 py-2 rounded-xl border font-mono ${inputBg}`}
                          />
                          <span className="text-slate-400 font-bold">/</span>
                          <input
                            type="number"
                            min="1"
                            value={landownerDraft.landShareDenominator ?? defaultShareDenominator}
                            onChange={(e) => {
                              const den = Math.max(1, parseFloat(e.target.value) || defaultShareDenominator);
                              const num = landownerDraft.landShareNumerator || 0;
                              const pct = num > 0 ? Math.round(((num / den) * 100) * 100) / 100 : (landownerDraft.sharePercent || 0);
                              setLandownerDraft({
                                ...landownerDraft,
                                landShareDenominator: den,
                                sharePercent: pct,
                              });
                            }}
                            placeholder="Payda"
                            className={`w-1/2 px-2 py-2 rounded-xl border font-mono ${inputBg}`}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Mevcut Bağımsız Bölüm</label>
                        <input
                          type="text"
                          value={landownerDraft.existingUnitInfo || ''}
                          onChange={(e) => setLandownerDraft({ ...landownerDraft, existingUnitInfo: e.target.value })}
                          placeholder="Örn: 2. Kat Daire 4 • 105 m²"
                          className={`w-full px-3 py-2 rounded-xl border ${inputBg}`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase">Özel Anlaşma, Kira Yardımı & Şerefiye Şartları</label>
                        <input
                          type="text"
                          value={landownerDraft.specialAgreement || ''}
                          onChange={(e) => setLandownerDraft({ ...landownerDraft, specialAgreement: e.target.value })}
                          placeholder="Örn: Kira yardımı, şerefiye farkı veya ek ödeme mutabakatı..."
                          className={`w-full px-3 py-2 rounded-xl border ${inputBg}`}
                        />
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {[
                            'Kira Yardımı + Taşınma Desteği',
                            'Şerefiye Farkı Mahsubu',
                            'Zemin+Bodrum Eklentili Dükkan Tahsisi',
                            'Peşinat İndirim Mutabakatı',
                            'Vekâleten / Mirasçı Hissesi',
                          ].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => {
                                const current = (landownerDraft.specialAgreement || '').trim();
                                const next = current ? (current.includes(preset) ? current : `${current} • ${preset}`) : preset;
                                setLandownerDraft({ ...landownerDraft, specialAgreement: next });
                              }}
                              className="px-2 py-0.5 rounded-md bg-white hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 border border-slate-200 text-[10px] font-semibold cursor-pointer transition-colors"
                            >
                              + {preset}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                          Yeni Projede Tahsis Edilecek Bölümler (Tekil Seçim)
                        </label>
                        <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-white border border-slate-200 max-h-28 overflow-y-auto">
                          {params.flats.map((f) => {
                            const isCont = !!(params.contractorFlatIds?.includes(f.id) || f.isContractorShare);
                            const currentDraftOwnerId = editingLandownerId || landownerDraft.id;
                            const heldByOther = Boolean(f.ownerId && f.ownerId !== currentDraftOwnerId);
                            const otherOwner = heldByOther ? landowners.find((o) => o.id === f.ownerId) : undefined;
                            const isSelected = draftSelectedFlatIds.includes(f.id);
                            const isLocked = isCont || heldByOther;
                            return (
                              <button
                                key={f.id}
                                type="button"
                                disabled={isLocked}
                                onClick={() => {
                                  setDraftSelectedFlatIds((prev) =>
                                    prev.includes(f.id) ? prev.filter((id) => id !== f.id) : [...prev, f.id]
                                  );
                                }}
                                title={
                                  isCont
                                    ? 'Müteahhit payına atanmış — önce tablodan değiştirin'
                                    : heldByOther
                                    ? `${otherOwner?.name || 'Başka malik'} adına atanmış`
                                    : `Bölüm ${f.id} (${f.area} m²)`
                                }
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-all flex items-center gap-1 ${
                                  isLocked
                                    ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                    : isSelected
                                    ? 'bg-indigo-600 text-white border-indigo-600 cursor-pointer'
                                    : 'bg-slate-50 hover:bg-indigo-50 text-slate-700 border-slate-200 cursor-pointer'
                                }`}
                              >
                                {isLocked && <Lock className="w-2.5 h-2.5" />}
                                <span>No {f.id} ({Math.round(f.area)} m²)</span>
                                {isCont && <span className="text-[9px]">• Müt.</span>}
                                {heldByOther && <span className="text-[9px]">• {otherOwner?.name.split(' ')[0] || 'Dolu'}</span>}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsLandownerFormOpen(false)}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        Vazgeç
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveLandowner}
                        className="px-4 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs cursor-pointer"
                      >
                        {editingLandownerId ? 'Maliki Güncelle' : 'Maliki Kaydet'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Kayıtlı Malikler Hızlı Özet & Düzenleme Şeridi (Ayrı İkinci Tablo Yerine Birleşik Tablo Üstü Hızlı Kartlar) */}
                {landowners.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-slate-300 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
                    <div>
                      <strong className="text-slate-800 block">Henüz kayıtlı arsa maliki tanımlanmadı.</strong>
                      <span>
                        Aşağıdaki birleşik tablodan malik bilgilerini doğrudan düzenleyebilir veya yeni malik kaydı oluşturabilirsiniz.
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleSyncLandownersFromFlats}
                        className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 font-bold text-slate-700 cursor-pointer"
                      >
                        Bölümlerden Aktar
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenNewLandowner}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                      >
                        + İlk Maliki Ekle
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className={`flex items-center justify-between text-[11px] px-1 ${mutedText}`}>
                      <span className={`font-bold uppercase tracking-wider ${titleText}`}>
                        Kayıtlı Malikler ({landowners.length}) — Tüm detaylar aşağıdaki birleşik tabloda satır bazında yönetilir:
                      </span>
                      <span>Malik kartına tıklayarak iletişim, özel anlaşma ve çoklu bölüm atamasını düzenleyebilirsiniz</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {landowners.map((owner) => {
                        const sharePct = getOwnerSharePercent(owner);
                        const assignedFlats = params.flats.filter(
                          (f) => f.ownerId === owner.id && !(params.contractorFlatIds?.includes(f.id) || f.isContractorShare)
                        );
                        return (
                          <div
                            key={owner.id}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border shadow-2xs text-xs transition-colors ${
                              isDark
                                ? 'bg-slate-950 border-slate-700 hover:border-indigo-400'
                                : 'bg-white border-slate-200 hover:border-indigo-300'
                            }`}
                          >
                            <span className={`font-bold ${strongText}`}>{owner.name}</span>
                            <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${isDark ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-50 text-indigo-700'}`}>
                              {assignedFlats.length} Bölüm
                            </span>
                            <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-50 text-emerald-800'}`}>
                              %{sharePct.toFixed(1)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenEditLandowner(owner)}
                              aria-label={`${owner.name} kaydını düzenle`}
                              className={`p-1 rounded cursor-pointer ${isDark ? 'hover:bg-indigo-500/20 text-slate-400 hover:text-indigo-300' : 'hover:bg-indigo-50 text-slate-500 hover:text-indigo-700'}`}
                              title="Malik Detay & Çoklu Bölüm Kartını Aç"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRequestDeleteLandowner(owner.id, owner.name)}
                              aria-label={`${owner.name} kaydını sil`}
                              className={`p-1 rounded cursor-pointer ${isDark ? 'hover:bg-rose-500/20 text-slate-400 hover:text-rose-300' : 'hover:bg-rose-50 text-slate-400 hover:text-rose-700'}`}
                              title="Malik Kaydını Sil"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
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
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-center p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <div className="space-y-1.5 lg:col-span-2">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-emerald-800">
                        Arsa Malikleri (Manuel Tahsis): %{shareAudit.actualOwnerSharePct.toFixed(1)} ({shareAudit.ownerUnitsCount} bölüm • {Math.round(shareAudit.ownerArea)} m²)
                      </span>
                      <span className="text-indigo-800">
                        Müteahhit: %{shareAudit.actualContractorSharePct.toFixed(1)} ({shareAudit.contractorUnitsCount} bölüm • {Math.round(shareAudit.contractorArea)} m²)
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-full bg-slate-200 overflow-hidden flex">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, shareAudit.actualOwnerSharePct))}%` }}
                      />
                      <div
                        className="h-full bg-indigo-600 transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, shareAudit.actualContractorSharePct))}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 pt-1">
                      <span>
                        <strong className="text-slate-800">Otomatik Hedef Oran:</strong> %{shareAudit.targetContractorRate} Müteahhit / %{100 - shareAudit.targetContractorRate} Malik
                      </span>
                      <span>•</span>
                      <span>
                        <strong className="text-slate-800">Fiili Tahsis:</strong> %{shareAudit.actualContractorSharePct.toFixed(1)} Müteahhit / %{shareAudit.actualOwnerSharePct.toFixed(1)} Malik
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200">
                      <span className="text-[11px] font-bold text-slate-600">Hedef Müteahhit %:</span>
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
                        className="w-16 text-xs font-mono font-bold text-right px-1.5 py-1 rounded-lg border border-slate-200 bg-slate-50"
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
                <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                        <th className="py-2.5 px-3">Senaryo (Müteahhit / Malik)</th>
                        <th className="py-2.5 px-3 text-right">Müteahhit (Yaklaşık)</th>
                        <th className="py-2.5 px-3 text-right">Malik (Yaklaşık)</th>
                        <th className="py-2.5 px-3 text-right">Tahmini Müteahhit Hasılatı</th>
                        <th className="py-2.5 px-3 text-right">Maliyet Karşılama</th>
                        <th className="py-2.5 px-3 text-center">Uygula</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {scenarioRows.map((row) => (
                        <tr
                          key={row.rate}
                          className={row.isCurrentTarget ? 'bg-indigo-50/70 font-bold' : 'hover:bg-slate-50'}
                        >
                          <td className="py-2 px-3 font-sans">
                            <span className="font-bold text-slate-900">%{row.rate} / %{row.ownerRate}</span>
                            {row.isCurrentTarget && (
                              <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-indigo-600 text-white font-bold">
                                Aktif Hedef
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right text-indigo-800">
                            ~{row.projContractorUnits} Bölüm • {row.projContractorArea.toLocaleString('tr-TR')} m²
                          </td>
                          <td className="py-2 px-3 text-right text-emerald-800">
                            ~{row.projOwnerUnits} Bölüm • {row.projOwnerArea.toLocaleString('tr-TR')} m²
                          </td>
                          <td className="py-2 px-3 text-right text-slate-900">
                            {row.projContractorValue.toLocaleString('tr-TR')} ₺
                          </td>
                          <td className="py-2 px-3 text-right">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                row.costCoverageRatio >= 120
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : row.costCoverageRatio >= 100
                                  ? 'bg-amber-100 text-amber-800'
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
                                  className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-indigo-50 text-indigo-700 text-[10px] font-bold cursor-pointer"
                                >
                                  Hedef Yap
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleAutoAllocateByRate(row.rate)}
                                className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10px] font-bold cursor-pointer"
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
          <div className="p-6 space-y-5">
            {/* 1. KONTROL & ARAMA & FİLTRELEME ÇUBUĞU */}
            <div className="space-y-3">
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                {/* Arama Kutusu */}
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Daire no, malik adı soyadı veya TC ile filtrele..."
                    className={`w-full text-xs pl-9 pr-8 py-2.5 rounded-xl border ${inputBg}`}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Kat Filtresi */}
                <div className="flex items-center gap-2">
                  <span className={`text-[11px] font-bold flex items-center gap-1 shrink-0 ${mutedText}`}>
                    <Layers className="w-3.5 h-3.5 text-slate-400" />
                    Kat:
                  </span>
                  <select
                    aria-label="Kat filtresi"
                    value={effectiveFloorFilter}
                    onChange={(e) => setSelectedFloorFilter(e.target.value)}
                    className={`text-xs px-3 py-2 rounded-xl border font-medium ${inputBg}`}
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
                          {floorLabel} ({floorItems.length} bölüm)
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Sıralama Seçici */}
                <div className="flex items-center gap-2">
                  <span className={`text-[11px] font-bold flex items-center gap-1 shrink-0 ${mutedText}`}>
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                    Sırala:
                  </span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortType)}
                    className={`text-xs px-3 py-2 rounded-xl border font-medium ${inputBg}`}
                  >
                    <option value="id_asc">Daire No (Artan 1-N)</option>
                    <option value="id_desc">Daire No (Azalan N-1)</option>
                    <option value="name_asc">Malik Adı (A - Z)</option>
                    <option value="area_desc">Brüt Alan (Büyükten Küçüğe)</option>
                    <option value="area_asc">Brüt Alan (Küçükten Büyüğe)</option>
                    <option value="debt_desc">Kalan Borç (En Yüksek)</option>
                    <option value="debt_asc">Kalan Borç (En Düşük)</option>
                  </select>
                </div>
              </div>

              {/* Kat Dağılımı & Paylaşım Hızlı İşlemleri */}
              <div className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border ${innerCardBg}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingFloorAction('equalize')}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      isDark
                        ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Alanları Eşitle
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
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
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
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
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
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      isDark
                        ? 'border-slate-700 bg-slate-900 text-indigo-300 hover:bg-slate-800'
                        : 'border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50'
                    }`}
                    title="Kat sayısı, katta daire sayısı, bodrum ve dükkân yapısını 2. aşamada düzenle"
                  >
                    <span>2. Aşama: Kat &amp; Bina Ayarları</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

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

              {/* Akıllı Filtreleme Butonları (Chips) */}
              <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] uppercase font-bold text-slate-400 mr-1 flex items-center gap-1">
                    <Filter className="w-3 h-3" /> Filtrele:
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                      activeFilter === 'all'
                        ? 'bg-slate-800 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    }`}
                  >
                    Tümü ({params.flats.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveFilter('owners')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                      activeFilter === 'owners'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700'
                    }`}
                  >
                    Hak Sahipleri ({ownerFlats.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveFilter('unassigned')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                      activeFilter === 'unassigned'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : shareAudit.unassignedCount > 0
                        ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-500'
                    }`}
                  >
                    Atanmamış ({shareAudit.unassignedCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveFilter('contractor')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                      activeFilter === 'contractor'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-amber-50 hover:bg-amber-100 text-amber-800'
                    }`}
                  >
                    Müteahhit Payı ({contractorFlats.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveFilter('shops')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                      activeFilter === 'shops'
                        ? 'bg-orange-600 text-white shadow-xs'
                        : 'bg-orange-50 hover:bg-orange-100 text-orange-700'
                    }`}
                  >
                    Dükkanlar ({params.flats.filter(f => f.flatType === 'shop' || f.flatType === 'basement_shop').length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveFilter('withDebt')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                      activeFilter === 'withDebt'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                    }`}
                  >
                    Borcu Olanlar ({ownerFlats.filter((f) => f.netRemainingDebt > 0).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveFilter('paid')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                      activeFilter === 'paid'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    Borcu Kapananlar ({ownerFlats.filter((f) => f.netRemainingDebt <= 0).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveFilter('withCredit')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                      activeFilter === 'withCredit'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'bg-sky-50 hover:bg-sky-100 text-sky-800'
                    }`}
                  >
                    Dönüşüm Destekli ({ownerFlats.filter((f) => (f.usedCredit || 0) > 0 || (f.usedGrant || 0) > 0).length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsBulkControlOpen(!isBulkControlOpen)}
                    className={`px-4 py-2 rounded-xl text-[12px] font-bold transition-all cursor-pointer flex items-center gap-2 ml-auto border shadow-sm ${
                      isBulkControlOpen
                        ? 'bg-indigo-700 text-white border-indigo-700 ring-2 ring-indigo-200'
                        : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                    }`}
                  >
                    <Coins className="w-4 h-4" />
                    <span>Toplu Ödeme, Peşinat & Hibe Ayarları</span>
                    {isBulkControlOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* HİBE, KREDİ VE PEŞİNAT MERKEZİ PARAMETRE KONTROL PANELİ */}
              {isBulkControlOpen && (
                <div className="p-4 bg-gradient-to-r from-slate-50 via-indigo-50/20 to-emerald-50/20 rounded-2xl border border-slate-200 shadow-2xs space-y-3.5">
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-2 border-b border-slate-200/60 pb-2.5">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                        <Coins className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                        Hibe, Kredi ve Peşinat Parametreleri
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-[11px] text-indigo-800 font-semibold">
                        Ödeme Önceliği: 1. Peşinat → 2. Hibe → 3. Kredi
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Konut ve dükkanlar için hibe ve kredi tutarları ayrı ayrı belirlenir. Daire borcundan önce peşinat, ardından hibe, kalan bakiyeye kredi mahsup edilir.
                    </p>
                    <p className="text-[10px] font-semibold text-indigo-700">
                      Hibe ve kredi tutarları Firma Ana Sayfası → Kentsel Dönüşüm Destekleri bölümünden otomatik alınır; buradaki proje hesabı da güncel tutarlarla eşitlenir.
                    </p>
                  </div>

                  {/* Financial Security Reminder */}
                  <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl">
                    <div className="flex gap-2.5">
                      <AlertTriangle className="h-4 w-4 text-amber-600 flex-shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <h4 className="text-[10px] font-bold text-amber-800 uppercase tracking-tight">Finansal Güvenlik & İş Sürekliliği Hatırlatması</h4>
                        <div className="mt-0.5 text-[10px] text-amber-700 leading-tight">
                          Kamu desteklerinin (Hibe/Kredi) gecikmesi durumunda, finansmanın Arsa Sahiplerince (Öz kaynakla) ikame edilmesi sözleşme gereği esastır.
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Toplu Peşinat Belirleme */}
                  <div className="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-xl border border-indigo-300 shadow-2xs flex-wrap">
                    <span className="text-[11px] font-bold text-indigo-900">Toplu Peşinat:</span>
                    <input
                      type="number"
                      step="25000"
                      min="0"
                      value={bulkDownPayment || ''}
                      onChange={(e) => setBulkDownPayment(Math.max(0, parseFloat(e.target.value) || 0))}
                      placeholder="Tutar (TL)"
                      className="w-24 text-xs px-2 py-1 rounded-lg border border-slate-200 font-mono font-bold text-right text-indigo-700 focus:border-indigo-500"
                    />
                    <span className="text-[10px] text-slate-400 font-mono">TL</span>
                    <button
                      type="button"
                      onClick={handleApplyBulkDownPayment}
                      className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-[10px] transition-all active:scale-95 cursor-pointer whitespace-nowrap"
                    >
                      Uygula
                    </button>
                    <span className="text-slate-300">|</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleApplyPercentageDownPaymentToTargets(10)}
                        className="px-1.5 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded text-[9px] border border-indigo-200 cursor-pointer"
                        title="Tüm hak sahiplerine %10 peşinat ata"
                      >
                        %10
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyPercentageDownPaymentToTargets(20)}
                        className="px-1.5 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded text-[9px] border border-indigo-200 cursor-pointer"
                        title="Tüm hak sahiplerine %20 peşinat ata"
                      >
                        %20
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyPercentageDownPaymentToTargets(30)}
                        className="px-1.5 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded text-[9px] border border-indigo-200 cursor-pointer"
                        title="Tüm hak sahiplerine %30 peşinat ata"
                      >
                        %30
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyDownPaymentToTargets(0)}
                        className="px-1.5 py-0.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded text-[9px] border border-rose-200 cursor-pointer"
                        title="Tüm peşinatları sıfırla (0 TL)"
                      >
                        0 TL
                      </button>
                    </div>
                  </div>
                </div>

                {/* Hızlı Toplu Destek Butonları */}
                <div className="flex items-center justify-between flex-wrap gap-2 pt-1 border-t border-slate-200/50">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                    <span>Tüm Hak Sahipleri:</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleToggleAllGrant(true)}
                      className="text-[10px] font-bold text-emerald-800 bg-emerald-100/80 hover:bg-emerald-200/80 px-2.5 py-1 rounded-lg border border-emerald-300 transition-all cursor-pointer shadow-2xs"
                      title="Tüm hak sahiplerine hibe desteğini aç"
                    >
                      ✓ Tümüne Hibe Aç
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleAllGrant(false)}
                      className="text-[10px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 px-2 py-1 rounded-lg border border-slate-300 transition-all cursor-pointer"
                      title="Tüm hak sahiplerinden hibeyi kapat"
                    >
                      ✕ Hibe Kapat
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => handleToggleAllCredit(true)}
                      className="text-[10px] font-bold text-sky-800 bg-sky-100/80 hover:bg-sky-200/80 px-2.5 py-1 rounded-lg border border-sky-300 transition-all cursor-pointer shadow-2xs"
                      title="Tüm hak sahiplerine kredi desteğini aç"
                    >
                      ✓ Tümüne Kredi Aç
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleAllCredit(false)}
                      className="text-[10px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 px-2 py-1 rounded-lg border border-slate-300 transition-all cursor-pointer"
                      title="Tüm hak sahiplerinden krediyi kapat"
                    >
                      ✕ Kredi Kapat
                    </button>
                  </div>
                </div>

                {/* Konut ve Dükkan Parametreleri Yan Yana */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {/* 1. KONUT (DAİRE) DESTEKLERİ */}
                  <div className="bg-white p-3.5 rounded-xl border border-emerald-200/80 shadow-2xs space-y-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <span className="text-[11px] font-bold text-emerald-950 flex items-center gap-1.5">
                        <Home className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        Konut (Daire) Destekleri
                      </span>
                      <div className="flex items-center gap-1 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleToggleFlatsGrant(true)}
                          className="text-[9px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-200 transition-all cursor-pointer"
                          title="Tüm dairelere hibe aç"
                        >
                          Hibe Aç
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleFlatsGrant(false)}
                          className="text-[9px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 px-1.5 py-0.5 rounded border border-slate-300 transition-all cursor-pointer"
                          title="Tüm dairelerde hibeyi kapat"
                        >
                          Hibe Kapat
                        </button>
                        <span className="text-slate-200">|</span>
                        <button
                          type="button"
                          onClick={() => handleToggleFlatsCredit(true)}
                          className="text-[9px] font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 px-1.5 py-0.5 rounded border border-sky-200 transition-all cursor-pointer"
                          title="Tüm dairelere kredi aç"
                        >
                          Kredi Aç
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleFlatsCredit(false)}
                          className="text-[9px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 px-1.5 py-0.5 rounded border border-slate-300 transition-all cursor-pointer"
                          title="Tüm dairelerde krediyi kapat"
                        >
                          Kredi Kapat
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex items-center gap-1 bg-slate-50 p-1.5 rounded-lg border border-slate-200/70">
                        <span className="text-[10px] font-bold text-slate-600 whitespace-nowrap">Daire Hibe:</span>
                        <input
                          type="number"
                          step="50000"
                          min="0"
                          value={companySupport.homeGrant}
                          readOnly
                          title="Firma Ana Sayfası > Kentsel Dönüşüm Destekleri"
                          className="w-full text-xs px-1.5 py-0.5 rounded border border-slate-200 font-mono tabular-nums font-bold text-right text-emerald-800 bg-emerald-50"
                        />
                        <span className="text-[9px] text-slate-400 font-mono">TL</span>
                      </div>

                      <div className="flex items-center gap-1 bg-slate-50 p-1.5 rounded-lg border border-slate-200/70">
                        <span className="text-[10px] font-bold text-slate-600 whitespace-nowrap">Daire Kredi:</span>
                        <input
                          type="number"
                          step="50000"
                          min="0"
                          value={companySupport.homeCredit}
                          readOnly
                          title="Firma Ana Sayfası > Kentsel Dönüşüm Destekleri"
                          className="w-full text-xs px-1.5 py-0.5 rounded border border-slate-200 font-mono tabular-nums font-bold text-right text-sky-800 bg-sky-50"
                        />
                        <span className="text-[9px] text-slate-400 font-mono">TL</span>
                      </div>
                    </div>
                  </div>

                  {/* 2. DÜKKAN (TİCARİ) DESTEKLERİ */}
                  <div className="bg-white p-3.5 rounded-xl border border-amber-200/80 shadow-2xs space-y-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <span className="text-[11px] font-bold text-amber-950 flex items-center gap-1.5">
                        <Store className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                        Dükkan (Ticari) Destekleri
                      </span>
                      <div className="flex items-center gap-1 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleToggleShopsGrant(true)}
                          className="text-[9px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-200 transition-all cursor-pointer"
                          title="Tüm dükkanlara hibe aç"
                        >
                          Hibe Aç
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleShopsGrant(false)}
                          className="text-[9px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 px-1.5 py-0.5 rounded border border-slate-300 transition-all cursor-pointer"
                          title="Tüm dükkanlarda hibeyi kapat"
                        >
                          Hibe Kapat
                        </button>
                        <span className="text-slate-200">|</span>
                        <button
                          type="button"
                          onClick={() => handleToggleShopsCredit(true)}
                          className="text-[9px] font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 px-1.5 py-0.5 rounded border border-sky-200 transition-all cursor-pointer"
                          title="Tüm dükkanlara kredi aç"
                        >
                          Kredi Aç
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleShopsCredit(false)}
                          className="text-[9px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 px-1.5 py-0.5 rounded border border-slate-300 transition-all cursor-pointer"
                          title="Tüm dükkanlarda krediyi kapat"
                        >
                          Kredi Kapat
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex items-center gap-1 bg-slate-50 p-1.5 rounded-lg border border-slate-200/70">
                        <span className="text-[10px] font-bold text-slate-600 whitespace-nowrap">Dükkan Hibe:</span>
                        <input
                          type="number"
                          step="50000"
                          min="0"
                          value={companySupport.shopGrant}
                          readOnly
                          title="Firma Ana Sayfası > Kentsel Dönüşüm Destekleri"
                          className="w-full text-xs px-1.5 py-0.5 rounded border border-slate-200 font-mono tabular-nums font-bold text-right text-emerald-800 bg-emerald-50"
                        />
                        <span className="text-[9px] text-slate-400 font-mono">TL</span>
                      </div>

                      <div className="flex items-center gap-1 bg-slate-50 p-1.5 rounded-lg border border-slate-200/70">
                        <span className="text-[10px] font-bold text-slate-600 whitespace-nowrap">Dükkan Kredi:</span>
                        <input
                          type="number"
                          step="50000"
                          min="0"
                          value={companySupport.shopCredit}
                          readOnly
                          title="Firma Ana Sayfası > Kentsel Dönüşüm Destekleri"
                          className="w-full text-xs px-1.5 py-0.5 rounded border border-slate-200 font-mono tabular-nums font-bold text-right text-sky-800 bg-sky-50"
                        />
                        <span className="text-[9px] text-slate-400 font-mono">TL</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              )}

              {/* HAK SAHİPLERİ BRÜT M² UYARI PANELI (Yalnızca metraj aşımı veya 0 m² eksik daire varsa görünür) */}
              {(areaAudit.isOverTotal || areaAudit.zeroOrMissingFlats.length > 0) && (
                <div className="p-3.5 rounded-2xl border bg-rose-50/70 border-rose-200 text-rose-950 transition-all">
                  <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold uppercase tracking-wide flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-rose-600" aria-hidden="true" />
                          {areaAudit.isOverTotal
                            ? 'Kritik: Bağımsız Bölüm Brüt Alanları Toplam İnşaat Alanını Aşıyor'
                            : `${areaAudit.zeroOrMissingFlats.length} Bağımsız Bölümün m² Bilgisi Eksik`}
                        </span>
                      </div>
                      <p className="text-[11px] text-rose-800 font-medium">
                        {areaAudit.isOverTotal
                          ? `Dairelerin brüt alanları toplamı (${areaAudit.totalFlatsArea.toFixed(1)} m²), projenin toplam inşaat alanından (${areaAudit.totalConstructionArea.toFixed(1)} m²) ${Math.abs(areaAudit.difference).toFixed(1)} m² daha fazla.`
                          : `${areaAudit.zeroOrMissingFlats.map((f) => `No ${f.id}`).join(', ')} numaralı bölümlerin m² alanı 0 veya girilmemiş.`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAutoBalanceAreas}
                      className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>Metrajları Otomatik Dengele</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 2. FİLTRE VE ARAMA ÖZET ŞERİDİ */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200/80 text-xs text-slate-600">
              <div className="flex items-center gap-4 flex-wrap">
                <span className="font-semibold">
                  Gösterilen:{' '}
                  <strong className="text-slate-900 font-mono">
                    {filteredMetrics.count} / {filteredMetrics.totalFlatsCount}
                  </strong>{' '}
                  Daire
                </span>
                <span className="text-slate-300">|</span>
                <span>
                  Toplam Alan:{' '}
                  <strong className="text-slate-900 font-mono">
                    {filteredMetrics.totalArea.toLocaleString('tr-TR')} m²
                  </strong>
                </span>
                <span className="text-slate-300">|</span>
                <span>
                  Toplanan Peşinat:{' '}
                  <strong className="text-indigo-700 font-mono">
                    {filteredMetrics.totalDownPayment.toLocaleString('tr-TR')} TL
                  </strong>
                </span>
                <span className="text-slate-300">|</span>
                <span>
                  Kalan Borç:{' '}
                  <strong className="text-amber-700 font-mono">
                    {filteredMetrics.totalDebt.toLocaleString('tr-TR')} TL
                  </strong>
                </span>
                {filteredMetrics.totalSupport > 0 && (
                  <>
                    <span className="text-slate-300">|</span>
                    <span>
                      Hibe/Kredi Desteği:{' '}
                      <strong className="text-emerald-700 font-mono">
                        {filteredMetrics.totalSupport.toLocaleString('tr-TR')} TL
                      </strong>
                    </span>
                  </>
                )}
              </div>

              {(searchQuery || activeFilter !== 'all' || effectiveFloorFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveFilter('all');
                    setSelectedFloorFilter('all');
                  }}
                  className="text-xs text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 cursor-pointer"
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
                <div className="flex flex-wrap items-center gap-2">
                  <label className={`flex flex-wrap items-center gap-2 text-xs font-semibold ${titleText}`}>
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
                  <span className={`text-xs ${mutedText}`}>
                    Pay türünü (Malik ↔ Müteahhit) değiştirmek için daire rozetine tıklayın.
                  </span>
                </div>

                {visibleSchematicFloors.length === 0 ? (
                  <p className={`py-6 text-center text-xs ${mutedText}`}>Seçili filtreye uygun bağımsız bölüm bulunamadı.</p>
                ) : (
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
                            Müteahhit ({contractorFlats.length})
                          </span>
                          <span className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-800">
                            Arsa Malikleri ({ownerFlats.length})
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col w-full border-l-4 border-slate-300">
                        {visibleSchematicFloors.map(([floor, floorItems]) => {
                          const sortedItems = [...floorItems].sort((a, b) => a.flat.id - b.flat.id);
                          const floorNum = Number(floor);
                          const isMansard = sortedItems.some(
                            (it) =>
                              it.flat.flatType === 'mansard' ||
                              (it.flat.description || '').toLowerCase().includes('mansart')
                          );

                          return (
                            <div key={floor} className="flex group min-h-[82px]">
                              <div className="w-24 shrink-0 flex items-center justify-end pr-3.5 text-[10px] font-mono border-r-2 border-slate-300 relative bg-slate-50/70 select-none">
                                <span className="absolute -right-[5px] w-2.5 h-[2px] bg-slate-400" />
                                <div className="text-right">
                                  <div
                                    className={`text-[9px] font-bold mt-0.5 tracking-wider ${
                                      floorNum === 0 ? 'text-blue-700 font-black' : 'text-slate-500'
                                    }`}
                                  >
                                    {floorNum === 0
                                      ? 'Zemin Kat'
                                      : floorNum > 0
                                      ? `${floorNum}. Kat`
                                      : `${Math.abs(floorNum)}. Bodrum Kat`}
                                  </div>
                                </div>
                              </div>

                              <div
                                style={{
                                  backgroundColor: floorNum < 0 ? '#f8fafc' : floorNum === 0 ? '#f0f9ff' : '#ffffff',
                                  borderBottom: floorNum === 0 ? '3px solid #64748b' : '2px solid #cbd5e1',
                                }}
                                className={`flex-1 flex gap-2 p-2.5 relative transition-colors ${
                                  isMansard ? 'rounded-t-2xl border-t-4 border-slate-400 mt-2' : ''
                                }`}
                              >
                                {sortedItems.map(({ flat, calc, isContractor, linkedOwner }) => {
                                  const ownerDisplayLabel = isContractor
                                    ? 'Müteahhit'
                                    : linkedOwner?.name || flat.name || `Malik ${flat.id}`;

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
                                      <div className="flex items-start justify-between gap-1 w-full">
                                        <div className="flex flex-col text-left overflow-hidden">
                                          <span
                                            className="text-[10px] font-extrabold leading-tight text-slate-800 uppercase tracking-tight truncate"
                                            title={ownerDisplayLabel}
                                          >
                                            #{flat.id} · {ownerDisplayLabel}
                                          </span>
                                          <span className="text-[8.5px] font-medium text-slate-500 leading-none mt-0.5 truncate">
                                            {flat.hasBasementAnnex
                                              ? 'Zemin + Bodrum Eklenti (Tek Tapu)'
                                              : floorNum === 0
                                              ? 'Zemin Kat'
                                              : floorNum < 0
                                              ? `${Math.abs(floorNum)}. Bodrum Kat`
                                              : `${floorNum}. Kat`}
                                          </span>
                                        </div>

                                        <button
                                          type="button"
                                          aria-pressed={isContractor}
                                          aria-label={`${ownerDisplayLabel} payını ${isContractor ? 'Malik' : 'Müteahhit'} olarak değiştir`}
                                          onClick={() => handleToggleSchematicShare(flat.id, isContractor)}
                                          className={`shrink-0 px-2 py-1 rounded text-[8.5px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
                                            isContractor
                                              ? 'bg-amber-600 text-white hover:bg-amber-700'
                                              : 'bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200'
                                          }`}
                                        >
                                          {isContractor ? 'Müteahhit' : 'Malik'}
                                        </button>
                                      </div>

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
                                        {(() => {
                                          const den = flat.landShareDenominator || defaultShareDenominator;
                                          const pct =
                                            calc?.landShareRatio !== undefined && calc.landShareRatio > 0
                                              ? calc.landShareRatio
                                              : flat.landShareNumerator !== undefined && flat.landShareNumerator > 0 && den > 0
                                              ? (flat.landShareNumerator / den) * 100
                                              : 0;
                                          return pct > 0 ? (
                                            <span className="text-[8.5px] font-mono font-bold text-slate-500">
                                              %{pct.toFixed(1)}
                                            </span>
                                          ) : null;
                                        })()}
                                      </div>

                                      {schematicDetailMode === 'financial' &&
                                        calc &&
                                        !isContractor &&
                                        flat.flatType !== 'shelter' &&
                                        flat.flatType !== 'parking' &&
                                        flat.flatType !== 'storage' && (
                                          <div className="mt-1.5 pt-1 border-t border-slate-200/70 flex flex-col gap-0.5 text-[8.5px] tabular-nums">
                                            <div className="flex items-center justify-between text-slate-600 font-medium">
                                              <span>
                                                Birim: {new Intl.NumberFormat('tr-TR').format(Math.round(calc.effectiveUnitPrice || 0))} ₺
                                              </span>
                                              <span className="font-bold text-slate-800">
                                                {((calc.grossPay || 0) / 1_000_000).toFixed(2)}M ₺
                                              </span>
                                            </div>
                                            <div className="bg-emerald-50 text-emerald-800 border border-emerald-300/90 px-1.5 py-0.5 rounded-md font-bold text-center text-[8.5px] tracking-tight">
                                              Destekli: {new Intl.NumberFormat('tr-TR').format(Math.round(calc.netRemainingDebt || 0))} ₺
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
              <div className={`overflow-x-auto border ${tableWrapperBorder} rounded-2xl shadow-xs max-h-[650px] overflow-y-auto`}>
                <table className="w-full text-left text-xs border-collapse">
                  <thead className={`sticky top-0 font-bold uppercase tracking-wider z-10 border-b text-[11px] ${tableHeadBg}`}>
                    <tr>
                      <th className="p-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={selectedFlatIds.size === filteredFlats.length && filteredFlats.length > 0}
                          onChange={toggleSelectAllFiltered}
                          title="Tümünü Seç / Kaldır"
                          className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                        />
                      </th>
                      <th className="p-3 w-20 text-center">Bölüm</th>
                      <th className="p-3 w-28 text-center">Bölüm Tipi</th>
                      <th className="p-3 min-w-[230px]">Tahsis Tarafı &amp; Hak Sahibi</th>
                      <th className="p-3 w-24">T.C. Kimlik</th>
                      <th className="p-3 w-24 text-right">Brüt (m²)</th>
                      {params.enableSerefiye && (
                        <th className="p-3 w-24 text-center">Şerefiye</th>
                      )}
                      <th className="p-3 w-32 text-center">Arsa Payı &amp; Hisse %</th>
                      <th className="p-3 w-28 text-right">Peşinat (TL)</th>
                      <th className="p-3 w-20 text-center">
                        <div className="flex flex-col items-center">
                          <span>Hibe</span>
                          <span className="text-[9px] font-normal text-emerald-600 font-mono lowercase">
                            {((params.grantAmountPerFlat !== undefined ? params.grantAmountPerFlat : 700000) / 1000).toFixed(0)}k TL
                          </span>
                        </div>
                      </th>
                      <th className="p-3 w-20 text-center">
                        <div className="flex flex-col items-center">
                          <span>Kredi</span>
                          <span className="text-[9px] font-normal text-sky-600 font-mono lowercase">
                            {((params.creditAmountPerFlat !== undefined ? params.creditAmountPerFlat : 700000) / 1000).toFixed(0)}k TL
                          </span>
                        </div>
                      </th>
                      <th className="p-3 w-28 text-right">İmalat Bedeli</th>
                      {params.enableLandShareBalancing && (
                        <th className="p-3 w-28 text-right text-emerald-700">Arsa Mahsubu</th>
                      )}
                      <th className="p-3 w-28 text-right">Kalan Net Borç</th>
                      <th className="p-3 w-20 text-center">İşlem</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${tableDivide} font-medium`}>
                    {filteredFlats.length === 0 ? (
                      <tr>
                        <td
                          colSpan={
                            13 +
                            (params.enableSerefiye ? 1 : 0) +
                            (params.enableLandShareBalancing ? 1 : 0)
                          }
                          className="p-8 text-center text-slate-400 font-medium"
                        >
                          Arama kriterlerine uygun kat maliki bulunamadı.
                        </td>
                      </tr>
                    ) : (
                      filteredFlats.map(({ flat, originalIndex, calc, isContractor, linkedOwner, isUnassigned }, flatIdx) => {
                        const isSelected = selectedFlatId === flat.id;
                        const netDebt = calc?.netRemainingDebt || 0;
                        const isPaid = !isContractor && netDebt <= 0;
                        const serefiyePct = Math.round(((flat.serefiyeMultiplier || 1.0) - 1.0) * 100);
                        const landShareDiff = calc?.landShareDifference || 0;

                        const prevFlat = flatIdx > 0 ? filteredFlats[flatIdx - 1].flat : null;
                        const isFloorGroupedSort = sortBy === 'id_asc' || sortBy === 'id_desc';
                        const showFloorHeader =
                          isFloorGroupedSort &&
                          (!prevFlat || (prevFlat.floorNumber ?? 0) !== (flat.floorNumber ?? 0));

                        return (
                          <React.Fragment key={`flat-fragment-${flat.id}`}>
                            {showFloorHeader && (
                              <tr key={`floor-header-${flat.floorNumber}-${flat.id}`} className="bg-slate-900 text-white font-bold text-xs">
                                <td
                                  colSpan={
                                    13 +
                                    (params.enableSerefiye ? 1 : 0) +
                                    (params.enableLandShareBalancing ? 1 : 0)
                                  }
                                  className="py-2 px-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border-y border-indigo-900/80 shadow-xs"
                                >
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-3">
                                      <div className="flex items-center gap-1.5 bg-indigo-600 text-white px-2.5 py-0.5 rounded-md text-[11px] font-black tracking-wider uppercase shadow-2xs">
                                        <Building2 className="w-3.5 h-3.5 text-indigo-200" />
                                        <span>
                                          {flat.floorNumber === 0
                                            ? '🏢 ZEMİN KAT'
                                            : flat.floorNumber && flat.floorNumber < 0
                                            ? `🏢 ${Math.abs(flat.floorNumber)}. BODRUM KAT`
                                            : flat.flatType === 'mansard' || (flat.description || '').toLowerCase().includes('mansart')
                                            ? `🏢 ${flat.floorNumber}. KAT (ÇATIKATI MANSART)`
                                            : `🏢 ${flat.floorNumber}. KAT`}
                                        </span>
                                      </div>
                                      <div className="h-0.5 w-24 bg-gradient-to-r from-indigo-500/50 via-slate-700/40 to-transparent"></div>
                                      <span className="text-[10px] text-indigo-200 font-mono">
                                        Kat Bağımsız Bölümleri
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => toggleSelectFloor(flat.floorNumber)}
                                      className="text-[10px] bg-indigo-800/80 hover:bg-indigo-700 text-indigo-100 font-bold px-2.5 py-0.5 rounded-md border border-indigo-600/60 cursor-pointer transition-colors"
                                    >
                                      Bu Katı Seç / Kaldır
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            )}
                            <tr
                              key={flat.id}
                              className={`transition-colors ${
                                isSelected
                                  ? isDark
                                    ? 'bg-indigo-500/20 ring-1 ring-indigo-400/40'
                                    : 'bg-indigo-50/80 ring-1 ring-indigo-400/40'
                                  : isContractor
                                  ? isDark
                                    ? 'bg-amber-500/10 hover:bg-amber-500/15 text-slate-300'
                                    : 'bg-amber-50/20 hover:bg-amber-50/40 text-slate-600'
                                  : isPaid
                                  ? isDark
                                    ? 'bg-emerald-500/10 hover:bg-emerald-500/15'
                                    : 'bg-emerald-50/20 hover:bg-emerald-50/30'
                                  : isDark
                                  ? 'hover:bg-slate-800/60'
                                  : 'hover:bg-slate-50'
                              }`}
                            >
                            {/* Çoklu Seçim Checkbox */}
                            <td className="p-2 text-center">
                              <input
                                type="checkbox"
                                checked={selectedFlatIds.has(flat.id)}
                                onChange={() => toggleSelectFlat(flat.id)}
                                className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                              />
                            </td>
                            {/* Daire No & Rol & Kat */}
                            <td className="p-2 text-center">
                              <div className="flex flex-col items-center">
                                <span className={`font-bold font-mono text-xs ${strongText}`}>
                                  No {flat.id}
                                </span>
                                <span className={`text-[10px] font-semibold mt-0.5 ${mutedText}`}>
                                  {flat.flatType === 'shop' && flat.hasBasementAnnex
                                    ? 'Zemin + Bodrum'
                                    : flat.floorNumber === 0
                                    ? 'Zemin Kat'
                                    : flat.floorNumber && flat.floorNumber < 0
                                    ? `${Math.abs(flat.floorNumber)}. Bodrum Kat`
                                    : flat.flatType === 'mansard'
                                    ? `${flat.floorNumber || params.floorCount}. Kat (Mansart)`
                                    : `${flat.floorNumber !== undefined ? `${flat.floorNumber}. Kat` : (params.hasGroundFloorShop ? (originalIndex < (params.shopCount || 1) ? 'Zemin' : `${1 + Math.floor((originalIndex - (params.shopCount || 1)) / (params.flatsPerFloor || 2))}. Kat`) : `${1 + Math.floor(originalIndex / (params.flatsPerFloor || 2))}. Kat`)}`}
                                </span>
                                {flat.flatType === 'shop' && flat.hasBasementAnnex && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded font-bold mt-0.5 bg-indigo-100 text-indigo-800 border border-indigo-200 whitespace-nowrap">
                                    + Bağımlı Eklenti
                                  </span>
                                )}
                                <span
                                  className={`text-[9px] px-1.5 py-0.5 rounded font-bold mt-0.5 ${
                                    isContractor
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-indigo-100 text-indigo-800'
                                  }`}
                                >
                                  {isContractor ? 'Müteahhit' : 'Malik'}
                                </span>
                              </div>
                            </td>

                            {/* Bölüm Tipi Seçimi */}
                            <td className="p-2 text-center">
                              <select
                                value={resolveFlatTypeSelectValue(flat)}
                                onChange={(e) =>
                                  handleFlatTypeSelectChange(
                                    originalIndex,
                                    flat,
                                    e.target.value as FlatTypeSelectValue
                                  )
                                }
                                className={`text-[10px] px-2 py-1.5 rounded border font-bold ${
                                  flat.flatType === 'shop' || flat.flatType === 'basement_shop'
                                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                                    : inputBg
                                } min-w-[144px] w-36 text-left`}
                              >
                                {FLAT_TYPE_SELECT_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.shortLabel}
                                  </option>
                                ))}
                              </select>
                            </td>

                            {/* Malik / Tahsis Seçimi & Ad Soyad (Tek Tablo Birleşik Malik Yönetimi) */}
                            <td className="p-2">
                              <div className="space-y-1">
                                <div className="flex items-center gap-1">
                                  <select
                                    value={isContractor ? '__CONTRACTOR__' : (linkedOwner?.id || '')}
                                    onChange={(e) => {
                                      if (e.target.value === '__NEW_OWNER__') {
                                        handleOpenNewLandowner();
                                        setDraftSelectedFlatIds([flat.id]);
                                        return;
                                      }
                                      handleAssignFlatTarget(flat.id, e.target.value);
                                    }}
                                    className={`w-full text-[11px] px-2 py-1 rounded-lg border font-bold cursor-pointer ${
                                      isContractor
                                        ? isDark
                                          ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-200'
                                          : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                                        : linkedOwner
                                        ? isDark
                                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                                          : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                        : isUnassigned
                                        ? isDark
                                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                                          : 'bg-amber-50 border-amber-300 text-amber-900'
                                        : inputBg
                                    }`}
                                    title="Bu bağımsız bölümü tekil olarak bir malike veya müteahhit payına tahsis edin"
                                  >
                                    <option value="">
                                      {isUnassigned ? '⚠️ Atanmamış (Serbest İsim)' : '— Serbest İsim / Atanmamış —'}
                                    </option>
                                    <option value="__CONTRACTOR__">🏗️ Müteahhit Payı</option>
                                    {landowners.map((owner) => (
                                      <option key={owner.id} value={owner.id}>
                                        👤 {owner.name} ({getOwnerSharePercent(owner).toFixed(1)}%)
                                      </option>
                                    ))}
                                    <option value="__NEW_OWNER__">➕ Yeni Malik Oluştur & Ata...</option>
                                  </select>
                                  {linkedOwner && !isContractor && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditLandowner(linkedOwner)}
                                      className={`p-1 rounded-lg border shrink-0 cursor-pointer ${
                                        isDark
                                          ? 'bg-slate-800 hover:bg-indigo-500/20 text-slate-300 hover:text-indigo-200 border-slate-700'
                                          : 'bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 border-slate-200'
                                      }`}
                                      title={`${linkedOwner.name} iletişim, özel anlaşma ve çoklu bölüm kartını düzenle`}
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                                <input
                                  type="text"
                                  value={flat.name || ''}
                                  onChange={(e) => handleFlatChange(originalIndex, 'name', e.target.value)}
                                  disabled={isContractor}
                                  placeholder={isContractor ? 'MÜTEAHHİT SATIŞ PAYI' : 'Malik Adı Soyadı'}
                                  className={`w-full text-xs px-2.5 py-1 rounded-lg border font-medium transition-all ${
                                    isContractor
                                      ? isDark
                                        ? 'bg-slate-800/70 text-slate-400 border-transparent italic'
                                        : 'bg-slate-100/80 text-slate-500 border-transparent italic'
                                      : isUnassigned
                                      ? isDark
                                        ? 'bg-amber-500/10 border-amber-500/35 focus:border-indigo-400 text-amber-100'
                                        : 'bg-amber-50/40 border-amber-200 focus:border-indigo-500 text-slate-700'
                                      : `${inputBg} shadow-2xs`
                                  }`}
                                />
                                {linkedOwner && !isContractor && (() => {
                                  const linkedOwnerUnitCount = params.flats.filter(
                                    (f) =>
                                      f.ownerId === linkedOwner.id &&
                                      !(params.contractorFlatIds?.includes(f.id) || f.isContractorShare)
                                  ).length;
                                  return (
                                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                      {linkedOwnerUnitCount > 1 && (
                                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                                          🔗 {linkedOwnerUnitCount} Bölüm
                                        </span>
                                      )}
                                      {linkedOwner.phone && (
                                        <span className={`text-[9px] font-mono ${mutedText}`}>
                                          📞 {linkedOwner.phone}
                                        </span>
                                      )}
                                      {linkedOwner.specialAgreement && (
                                        <span
                                          className="text-[9px] text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 truncate max-w-[170px]"
                                          title={linkedOwner.specialAgreement}
                                        >
                                          📝 {linkedOwner.specialAgreement}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}
                              </div>
                            </td>

                            {/* T.C. Kimlik No (Inline Input) */}
                            <td className="p-2">
                              <input
                                type="text"
                                maxLength={11}
                                value={flat.tc || ''}
                                onChange={(e) => handleFlatChange(originalIndex, 'tc', e.target.value)}
                                disabled={isContractor}
                                placeholder="TC No"
                                className={`w-full text-xs px-2 py-1.5 rounded-lg border font-mono transition-all text-center ${
                                  isContractor
                                    ? isDark
                                      ? 'bg-slate-800/70 text-slate-500 border-transparent'
                                      : 'bg-slate-100/80 text-slate-400 border-transparent'
                                    : `${inputBg} shadow-2xs`
                                }`}
                              />
                            </td>

                            {/* Brüt Alan m² (Inline Input) */}
                            <td className="p-2 text-right">
                              <div className="flex flex-col items-end gap-1">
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
                                    className={`w-16 text-xs px-1.5 py-1.5 rounded-lg border font-mono font-bold text-right ${inputBg} shadow-2xs`}
                                  />
                                  <span className="text-[10px] text-slate-400">m²</span>
                                </div>
                                {calc && (
                                  <div className="text-[9px] text-slate-500 font-mono text-right leading-tight border-t border-slate-200/50 pt-1 mt-1 w-full max-w-[140px]">
                                    {(flat.multiFloorLabel || calc.multiFloorLabel) && (
                                      <div className="text-[9px] font-bold text-indigo-700 bg-indigo-50/80 px-1 py-0.5 rounded mb-0.5 text-right">
                                        {flat.multiFloorLabel || calc.multiFloorLabel}
                                      </div>
                                    )}
                                    <div>Net: <span className="font-bold text-emerald-700">{calc.netArea} m²</span></div>
                                    <div>Ortak: <span className="font-bold text-slate-600">+{calc.commonAreaShare} m²</span></div>
                                    <div>Balkon: <span className="font-bold text-indigo-600">{calc.balconyAreaShare > 0 ? `+${calc.balconyAreaShare} m²` : 'Yok'}</span></div>
                                    <div className="font-bold text-slate-900 border-t border-dashed border-slate-200 pt-0.5 mt-0.5">Topl: {calc.totalGrossArea} m²</div>
                                    {calc.cantileverAreaShare > 0 && (
                                      <div className="text-[8.5px] text-amber-700/90 mt-0.5">(Çıkma dahil: {calc.cantileverAreaShare} m²)</div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Şerefiye Çarpanı (Inline Input & Badge) - Sadece Şerefiye Seçeneği Açıkken */}
                            {params.enableSerefiye && (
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
                                    className="w-16 text-xs px-1 py-1 rounded-lg border font-mono text-center font-bold bg-amber-50/60 border-amber-300 text-amber-950"
                                  />
                                  <span
                                    className={`text-[9px] font-mono font-bold px-1 rounded ${
                                      serefiyePct > 0
                                        ? 'text-emerald-700 bg-emerald-50'
                                        : serefiyePct < 0
                                        ? 'text-amber-700 bg-amber-50'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {serefiyePct > 0 ? `+${serefiyePct}%` : serefiyePct < 0 ? `${serefiyePct}%` : '0%'}
                                  </span>
                                </div>
                              </td>
                            )}

                            {/* Merkezi Arsa Payı (Bölüm KMK Pay/Payda & Malik Hisse % Çift Yönlü Bağlı) */}
                            <td className="p-2 text-center">
                              <div className="flex flex-col items-center gap-1 font-mono text-xs">
                                <div className="flex items-center justify-center gap-1">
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
                                    disabled={isContractor}
                                    placeholder="0"
                                    title="Bağımsız bölüm tapu arsa payı (Pay/Payda) — malik hisse yüzdesiyle otomatik senkronize edilir"
                                    className={`w-12 text-xs px-1 py-1 rounded-lg border text-center font-bold ${
                                      isContractor
                                        ? 'bg-slate-100 text-slate-400 border-transparent'
                                        : 'bg-emerald-50/60 border-emerald-300 text-emerald-950'
                                    }`}
                                  />
                                  <span className="text-[10px] text-slate-400">
                                    /{flat.landShareDenominator || params.totalLandShareDenominator || 1000}
                                  </span>
                                </div>
                                {!isContractor && linkedOwner && (
                                  <div className="flex items-center justify-center gap-0.5 text-[10px]">
                                    <span className="text-slate-400 font-sans">Malik:</span>
                                    <input
                                      type="number"
                                      step="0.5"
                                      min="0"
                                      max="100"
                                      value={getOwnerSharePercent(linkedOwner)}
                                      onChange={(e) =>
                                        handleInlineUpdateLandowner(linkedOwner.id, {
                                          sharePercent: Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)),
                                        })
                                      }
                                      title={`${linkedOwner.name} toplam arsa hisse yüzdesi (%) — değiştirildiğinde malikin bağımsız bölümlerinin arsa payları otomatik güncellenir`}
                                      className="w-12 px-1 py-0.5 rounded border border-slate-200 bg-white text-right font-mono text-[10px] font-bold text-indigo-800"
                                    />
                                    <span className="text-slate-500 font-bold">%</span>
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Peşinat TL (Inline Input) */}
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
                                  className={`w-20 text-xs px-1.5 py-1.5 rounded-lg border font-mono text-right ${
                                    isContractor
                                      ? 'bg-slate-100 text-slate-400 border-transparent'
                                      : 'bg-white border-slate-200 text-indigo-700 font-bold focus:border-indigo-500 shadow-2xs'
                                  }`}
                                />
                                <span className="text-[10px] text-slate-400">₺</span>
                              </div>
                            </td>

                            {/* Hibe Checkbox & Mahsup Tutarı */}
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
                                  <span className="text-[9px] font-mono font-bold text-emerald-700 mt-0.5 whitespace-nowrap">
                                    -{(calc.usedGrant || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                  </span>
                                ) : calc?.grantBlockedByOwnerLimit ? (
                                  <div className="flex flex-col items-center mt-0.5 gap-0.5">
                                    <span className="text-[8px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1 rounded whitespace-nowrap">
                                      6306: No {calc.grantUsedOnFlatId}’de
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleTransferGrantToFlat(flat.id)}
                                      className="text-[8px] font-bold text-indigo-700 hover:text-indigo-900 underline cursor-pointer whitespace-nowrap"
                                      title="Malikin tek hibe hakkını bu bağımsız bölüme taşı"
                                    >
                                      Buraya Taşı
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[9px] text-slate-300 mt-0.5">-</span>
                                )}
                              </div>
                            </td>

                            {/* Kredi Checkbox & Mahsup Tutarı */}
                            <td className="p-2 text-center">
                              <label className="inline-flex flex-col items-center justify-center cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={!!flat.useCredit}
                                  onChange={(e) => handleToggleFlatCredit(originalIndex, e.target.checked)}
                                  disabled={isContractor}
                                  className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 border-slate-300 disabled:opacity-40 cursor-pointer"
                                />
                                {calc && (calc.usedCredit || 0) > 0 ? (
                                  <span className="text-[9px] font-mono font-bold text-sky-700 mt-0.5 whitespace-nowrap">
                                    -{(calc.usedCredit || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                  </span>
                                ) : (
                                  <span className="text-[9px] text-slate-300 mt-0.5">-</span>
                                )}
                              </label>
                            </td>

                            {/* İmalat Bedeli */}
                            <td className="p-2 text-right font-mono text-slate-800 font-semibold">
                              {calc ? (
                                <div>
                                  <div className="text-slate-900 font-bold">
                                    {calc.grossPay.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                  </div>
                                  <div className="text-[9px] text-slate-400 font-normal">
                                    {(calc.unitPrice || results.grossCostPerSqM).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL/m²
                                  </div>
                                  {!isContractor && (
                                    <div className="mt-1 flex items-center justify-end gap-1">
                                      <input
                                        type="number"
                                        step="500"
                                        value={flat.manualUnitPrice || ''}
                                        onChange={(e) => {
                                          const val = parseFloat(e.target.value) || 0;
                                          handleFlatChange(originalIndex, 'manualUnitPrice', val > 0 ? val : undefined);
                                        }}
                                        placeholder={`${Math.round(calc.unitPrice || results.grossCostPerSqM)}`}
                                        title="Daireye özel m² birim maliyeti (TL). Boş bırakılırsa standart proje birim fiyatı uygulanır."
                                        className={`w-20 text-[10px] font-mono px-1 py-0.5 rounded border text-right font-bold transition-colors ${
                                          flat.manualUnitPrice
                                            ? 'bg-amber-50 border-amber-400 text-amber-900 ring-1 ring-amber-300'
                                            : 'bg-white border-slate-200 text-slate-600 focus:border-indigo-400'
                                        }`}
                                      />
                                      <span className="text-[8px] text-slate-400 font-sans">₺/m²</span>
                                    </div>
                                  )}
                                </div>
                              ) : '-'}
                            </td>

                            {/* Arsa Payı Mahsuplaşma Dengesi (+ / - TL) */}
                            {params.enableLandShareBalancing && (
                              <td className="p-2 text-right font-mono text-xs">
                                {isContractor ? (
                                  <span className="text-slate-400">-</span>
                                ) : landShareDiff > 0 ? (
                                  <span className="text-amber-700 font-bold bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                    +{landShareDiff.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                  </span>
                                ) : landShareDiff < 0 ? (
                                  <span className="text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                    {landShareDiff.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                  </span>
                                ) : (
                                  <span className="text-slate-400">0 TL</span>
                                )}
                              </td>
                            )}

                            {/* Kalan Net Borç */}
                            <td className="p-2 text-right font-mono">
                              {isContractor ? (
                                <span className="text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                  Müteahhitte
                                </span>
                              ) : isPaid ? (
                                <span className="text-emerald-700 font-bold flex items-center justify-end gap-1">
                                  <Check className="w-3.5 h-3.5" />
                                  <span>0 TL</span>
                                </span>
                              ) : (
                                <span className="font-extrabold text-slate-900">
                                  {netDebt.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                </span>
                              )}
                            </td>

                            {/* Detay Kartı & A4 Rapor Butonları */}
                            <td className="p-2 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setSelectedFlatId(flat.id)}
                                  className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                                    isSelected
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200'
                                  }`}
                                  title="Ödeme Kartını Aç"
                                >
                                  {isSelected ? 'Açık' : 'Kart'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenReport(flat.id)}
                                  className="p-1 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 border border-slate-200 transition-all cursor-pointer"
                                  title={`Daire ${flat.id} Resmi A4 Taahhütnamesini Yazdır / PDF`}
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              /* 4. KART GÖRÜNÜMÜ */
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredFlats.map(({ flat, originalIndex, calc, isContractor, linkedOwner, isUnassigned }) => {
                  const isSelected = selectedFlatId === flat.id;
                  const netDebt = calc?.netRemainingDebt || 0;

                  return (
                    <div
                      key={flat.id}
                      className={`${innerCardBg} rounded-2xl border p-4 space-y-3 transition-all ${
                        isSelected
                          ? 'ring-2 ring-indigo-500 border-indigo-400 bg-indigo-50/30 shadow-md'
                          : isContractor
                          ? 'ring-1 ring-amber-500/20 border-amber-300'
                          : isUnassigned
                          ? 'border-amber-300 bg-amber-50/20'
                          : 'hover:border-slate-300'
                      }`}
                    >
                      <div className="font-bold text-xs text-slate-800 flex items-center justify-between pb-2 border-b border-slate-200">
                        <span className="flex items-center gap-1.5 flex-wrap">
                          <input
                            type="checkbox"
                            checked={selectedFlatIds.has(flat.id)}
                            onChange={() => toggleSelectFlat(flat.id)}
                            aria-label={`Bölüm ${flat.id} seç`}
                            className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                            title="Bu daireyi seç"
                          />
                          <span className="font-extrabold">
                            {flat.flatType === 'basement_shop'
                              ? `Bodrum İşyeri ${flat.id}`
                              : flat.flatType === 'shop'
                              ? `Dükkan ${flat.id}`
                              : `Daire ${flat.id}`}
                          </span>
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${isDark ? 'bg-slate-800 text-slate-200 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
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
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                              1 Bağımsız + Bağımlı Eklenti
                            </span>
                          )}
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold ${
                              isContractor
                                ? 'bg-amber-100 text-amber-800'
                                : isUnassigned
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : (flat.flatType === 'shop' || flat.flatType === 'basement_shop')
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : 'bg-indigo-100 text-indigo-800'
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
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-slate-600 font-semibold font-mono tabular-nums">
                            {flat.area} m²
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedFlatId(flat.id)}
                            className="flex items-center gap-1 px-2 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-bold rounded-lg border border-indigo-200 transition-all cursor-pointer"
                            title="Uçan Panelde Aç"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Uçan Panel</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                          Tahsis Tarafı & Hak Sahibi:
                        </label>
                        <select
                          value={isContractor ? '__CONTRACTOR__' : (linkedOwner?.id || '')}
                          onChange={(e) => handleAssignFlatTarget(flat.id, e.target.value)}
                          className={`w-full text-xs px-3 py-1.5 rounded-xl border font-bold cursor-pointer ${
                            isContractor
                              ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                              : linkedOwner
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : isUnassigned
                              ? 'bg-amber-50 border-amber-300 text-amber-900'
                              : inputBg
                          }`}
                        >
                          <option value="">— Serbest İsim / Atanmamış —</option>
                          <option value="__CONTRACTOR__">🏗️ Müteahhit Payı</option>
                          {landowners.map((owner) => (
                            <option key={owner.id} value={owner.id}>
                              👤 {owner.name} ({getOwnerSharePercent(owner).toFixed(1)}%)
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={flat.name || ''}
                          onChange={(e) => handleFlatChange(originalIndex, 'name', e.target.value)}
                          className={`w-full text-xs px-3 py-1.5 rounded-xl border ${inputBg}`}
                          disabled={isContractor}
                          placeholder={isContractor ? 'MÜTEAHHİT KONTROLÜNDE' : 'Daire Sahibi Adı Soyadı'}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                            T.C. Kimlik No:
                          </label>
                          <input
                            type="text"
                            maxLength={11}
                            value={flat.tc || ''}
                            onChange={(e) => handleFlatChange(originalIndex, 'tc', e.target.value)}
                            className={`w-full text-xs px-3 py-1.5 rounded-xl border ${inputBg}`}
                            disabled={isContractor}
                            placeholder="-"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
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
                            className={`w-full text-xs px-3 py-1.5 rounded-xl border ${inputBg}`}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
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
                              ? 'bg-amber-50 border-amber-300 text-amber-800'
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
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                  Şerefiye:
                                </label>
                                <span className="text-[9px] font-mono font-bold text-amber-700">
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
                                className="w-full text-xs px-2.5 py-1.5 rounded-xl border font-mono bg-amber-50/50 border-amber-300 font-bold"
                              />
                            </div>
                          ) : <div />}

                          {params.enableLandShareBalancing ? (
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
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
                                  className="w-full text-xs px-2.5 py-1.5 rounded-xl border font-mono text-center bg-emerald-50/50 border-emerald-300 font-bold"
                                />
                                <span className="text-[10px] text-slate-400 font-mono">
                                  /{flat.landShareDenominator || params.totalLandShareDenominator || 1000}
                                </span>
                              </div>
                            </div>
                          ) : <div />}
                        </div>
                      )}

                      {/* Peşinat & Destekler (Ödeme Önceliği: 1. Peşinat -> 2. Hibe -> 3. Kredi) */}
                      <div className="space-y-2 pt-1 border-t border-slate-100">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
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
                            className={`w-full text-xs px-3 py-1.5 rounded-xl border font-mono font-bold text-indigo-700 ${inputBg}`}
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
                                <div className="p-2 rounded-xl bg-emerald-50/40 border border-emerald-200">
                                  <label className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-900 cursor-pointer select-none">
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
                                    <div className="text-[9px] font-mono font-bold text-emerald-700 mt-1">
                                      Mahsup: -{(calc.usedGrant || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                    </div>
                                  )}
                                  {calc?.grantBlockedByOwnerLimit && (
                                    <div className="mt-1 space-y-1">
                                      <div className="text-[9px] font-semibold text-amber-800">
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
                                <div className="p-2 rounded-xl bg-sky-50/40 border border-sky-200">
                                  <label className="flex items-center gap-1.5 text-[10px] font-bold text-sky-900 cursor-pointer select-none">
                                    <input
                                      type="checkbox"
                                      checked={!!flat.useCredit}
                                      onChange={(e) => handleToggleFlatCredit(originalIndex, e.target.checked)}
                                      className="rounded text-sky-600 focus:ring-sky-500 w-3.5 h-3.5 cursor-pointer"
                                      disabled={isContractor}
                                    />
                                    <span>3. Kredi ({(applicableCredit / 1000).toFixed(0)}k TL)</span>
                                  </label>
                                  {calc && (calc.usedCredit || 0) > 0 && (
                                    <div className="text-[9px] font-mono font-bold text-sky-700 mt-1">
                                      Mahsup: -{(calc.usedCredit || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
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
                        <div className="pt-2 border-t border-slate-200/60 space-y-1 text-xs font-mono">
                          {params.enableLandShareBalancing && (calc.landShareDifference || 0) !== 0 && (
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="text-slate-500">Arsa Payı Dengelemesi:</span>
                              <span
                                className={`font-bold ${
                                  (calc.landShareDifference || 0) > 0 ? 'text-amber-700' : 'text-emerald-700'
                                }`}
                              >
                                {(calc.landShareDifference || 0) > 0 ? '+' : ''}
                                {(calc.landShareDifference || 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}{' '}
                                TL
                              </span>
                            </div>
                          )}
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] text-slate-500">Kalan Net Borç:</span>
                            <span
                              className={`font-bold ${
                                netDebt <= 0 ? 'text-emerald-700' : 'text-slate-900'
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
                        <div className="pt-1.5 border-t border-slate-200/50">
                          <label className="flex items-center gap-2 text-[10px] font-bold text-amber-700 cursor-pointer select-none">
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
      {selectedFlatId !== null && selectedFlatResult && (
        <div className="fixed inset-0 z-50 overflow-hidden animate-fade-in">
          {/* Karartma ve Blur Katmanı */}
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity"
            onClick={() => setSelectedFlatId(null)}
          />

          <div className="fixed inset-y-0 right-0 max-w-xl w-full bg-white shadow-2xl flex flex-col z-50 transform transition-transform duration-300 ease-in-out border-l border-slate-200">
            {/* Panel Üst Başlığı */}
            <div className="p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between shadow-md shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0">
                  <Building className="w-5 h-5" />
                </div>
                <div>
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

              <div className="flex items-center gap-1.5">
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
            <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-slate-50/50">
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
                    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                          Malik & Bağımsız Bölüm Bilgileri
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">Daire #{currentFlat.id}</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                            Hak Sahibi Adı Soyadı:
                          </label>
                          <input
                            type="text"
                            value={currentFlat.name || ''}
                            onChange={(e) => handleFlatChange(flatIndex, 'name', e.target.value)}
                            className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 font-bold text-slate-800"
                            placeholder="Malik Adı Soyadı"
                            disabled={selectedFlatResult.isContractorShare}
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                            T.C. Kimlik No:
                          </label>
                          <input
                            type="text"
                            maxLength={11}
                            value={currentFlat.tc || ''}
                            onChange={(e) => handleFlatChange(flatIndex, 'tc', e.target.value)}
                            className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 font-mono font-bold text-slate-800"
                            placeholder="11 Haneli TC"
                            disabled={selectedFlatResult.isContractorShare}
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                              Brüt Alan (m²):
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const flatsPerFloor = Math.max(1, params.flatsPerFloor || 2);
                                const footprintCalc = calculateFootprint(params.footprintInputMode, params);
                                const baseArea = footprintCalc.area;
                                const cantileverInfo = calculateCantileverDetails(params, baseArea, footprintCalc);
                                const upperFloorArea = cantileverInfo.upperFloorArea;
                                const roofType = params.roofType || 'gable';
                                const roofAtticArea = roofType === 'mansard' ? Math.round(upperFloorArea * 0.70 * 100) / 100 : 0;
                                let equalVal = parseFloat((upperFloorArea / flatsPerFloor).toFixed(2));
                                if (currentFlat.flatType === 'shop' || currentFlat.flatType === 'basement_shop') {
                                  const shopCount = Math.max(1, params.shopCount || 1);
                                  equalVal = parseFloat((baseArea / shopCount).toFixed(2));
                                } else if (currentFlat.flatType === 'mansard') {
                                  const mansardFlats = params.flats.filter(f => f.flatType === 'mansard');
                                  const mCount = mansardFlats.length > 0 ? mansardFlats.length : (params.mansardFlatCount || flatsPerFloor);
                                  equalVal = mCount > 0 && roofAtticArea > 0 ? parseFloat((roofAtticArea / mCount).toFixed(2)) : parseFloat(((upperFloorArea * 0.70) / flatsPerFloor).toFixed(2));
                                }
                                handleFlatChange(flatIndex, 'area', equalVal);
                              }}
                              className="text-[10px] text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1 cursor-pointer bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200"
                              title="Kat alanını kattaki daire sayısına bölerek eşit payı atar"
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
                                ? 'bg-rose-50 border-rose-300 text-rose-800'
                                : 'bg-slate-50 focus:bg-white border-slate-200 text-slate-800'
                            }`}
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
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
                              isShop ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-slate-50 border-slate-200 text-slate-800'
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

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                            Bulunduğu Kat:
                          </label>
                          {currentFlat.flatType === 'mansard' ? (
                            <div className="w-full text-xs px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50/80 text-indigo-900 font-bold flex items-center justify-between">
                              <span>{params.floorCount}. Kat (En Üst Kat - Çatı)</span>
                              <span className="text-[9px] bg-indigo-200/70 text-indigo-800 px-1.5 py-0.5 rounded font-semibold">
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
                              className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-800 font-bold"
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
                        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                          {params.enableSerefiye && (
                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                  Şerefiye Çarpanı:
                                </label>
                                <span className="text-[9px] font-mono font-bold text-amber-700">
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
                                className="w-full text-xs px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50/50 font-mono font-bold"
                              />
                            </div>
                          )}

                          {params.enableLandShareBalancing && (
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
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
                                  className="w-full text-xs px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50/50 font-mono font-bold text-center"
                                />
                                <span className="text-[10px] text-slate-400 font-mono">
                                  /{currentFlat.landShareDenominator || params.totalLandShareDenominator || 1000}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* 2. Fiziki Mimari Metraj Dağılımı */}
                    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-2 text-xs">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-indigo-600" />
                          Fiziki Metraj Dağılımı
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">Net / Brüt Oranı: %{((selectedFlatResult.netArea / Math.max(1, selectedFlatResult.totalGrossArea)) * 100).toFixed(0)}</span>
                      </div>

                      <div className="space-y-1.5 text-[11px] pt-1">
                        <div className="flex justify-between">
                          <span className="text-slate-500">İç Net Alan (Süpürülebilir):</span>
                          <strong className="font-mono text-emerald-800">{selectedFlatResult.netArea} m²</strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Ortak Alan & Duvar Payı:</span>
                          <strong className="font-mono text-slate-800">+{selectedFlatResult.commonAreaShare} m²</strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Balkon / Teras Alanı:</span>
                          <strong className="font-mono text-slate-800">
                            {selectedFlatResult.balconyAreaShare > 0 ? `+${selectedFlatResult.balconyAreaShare} m²` : 'Yok'}
                          </strong>
                        </div>
                        <div className="flex justify-between pt-1.5 border-t border-dashed border-slate-200 font-bold text-slate-900 text-xs">
                          <span>Toplam Brüt Alan:</span>
                          <strong className="font-mono text-indigo-900">{selectedFlatResult.totalGrossArea} m²</strong>
                        </div>
                        {selectedFlatResult.cantileverAreaShare > 0 && (
                          <div className="flex justify-between text-[10px] text-amber-700 pt-0.5">
                            <span>Çıkma Payı (Toplam Brüte Dahil):</span>
                            <strong className="font-mono">{selectedFlatResult.cantileverAreaShare} m²</strong>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 3. Ödeme Önceliği & Destek Mahsubu (1. Peşinat -> 2. Hibe -> 3. Kredi) */}
                    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                          <CreditCard className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                          3 Aşamalı Ödeme Önceliği & Mahsup
                        </span>
                        <span className="text-[10px] text-indigo-700 font-semibold">
                          1. Peşinat → 2. Hibe → 3. Kredi
                        </span>
                      </div>

                      <div className="space-y-2.5 text-xs">
                        <div className="flex justify-between items-center bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
                          <span className="text-slate-600 font-semibold">Toplam İnşaat Katkı Payı:</span>
                          <strong className="font-mono text-sm text-slate-900">
                            {selectedFlatResult.grossPay.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                          </strong>
                        </div>

                        {/* 1. Öncelik: Peşinat */}
                        <div className="p-3 bg-indigo-50/40 rounded-xl border border-indigo-200/80 space-y-1.5">
                          <label className="block text-[10px] font-bold text-indigo-900 uppercase tracking-wider">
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
                              className="w-full text-xs px-3 py-1.5 rounded-lg border border-indigo-300 bg-white font-mono font-bold text-indigo-800"
                              disabled={selectedFlatResult.isContractorShare}
                              placeholder="0 TL"
                            />
                            <span className="text-xs font-mono font-bold text-indigo-700 whitespace-nowrap">
                              -{selectedFlatResult.downPayment.toLocaleString('tr-TR')} TL
                            </span>
                          </div>
                        </div>

                        {/* 2. Öncelik: Hibe & 3. Öncelik: Kredi */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {/* 2. Hibe */}
                          <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-1.5">
                            <label className="flex items-center gap-2 text-[10px] font-bold text-emerald-950 cursor-pointer select-none">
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
                              <div className="text-[10px] font-mono font-bold text-emerald-800 pt-1 border-t border-emerald-200/60">
                                Mahsup: -{(selectedFlatResult.usedGrant || 0).toLocaleString('tr-TR')} TL
                              </div>
                            ) : selectedFlatResult.grantBlockedByOwnerLimit ? (
                              <div className="pt-1 border-t border-amber-200/80 space-y-1">
                                <div className="text-[10px] text-amber-900 font-semibold">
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
                              <div className="text-[10px] text-slate-400 font-mono pt-1">Uygulanmadı</div>
                            )}
                          </div>

                          {/* 3. Kredi */}
                          <div className="p-3 bg-sky-50/50 rounded-xl border border-sky-200 space-y-1.5">
                            <label className="flex items-center gap-2 text-[10px] font-bold text-sky-950 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={!!currentFlat.useCredit}
                                onChange={(e) => handleToggleFlatCredit(flatIndex, e.target.checked)}
                                className="rounded text-sky-600 focus:ring-sky-500 w-4 h-4 cursor-pointer"
                                disabled={selectedFlatResult.isContractorShare}
                              />
                              <span>3. Kredi ({(applicableCredit / 1000).toFixed(0)}k TL)</span>
                            </label>
                            {(selectedFlatResult.usedCredit || 0) > 0 ? (
                              <div className="text-[10px] font-mono font-bold text-sky-800 pt-1 border-t border-sky-200/60">
                                Mahsup: -{(selectedFlatResult.usedCredit || 0).toLocaleString('tr-TR')} TL
                              </div>
                            ) : (
                              <div className="text-[10px] text-slate-400 font-mono pt-1">Uygulanmadı</div>
                            )}
                          </div>
                        </div>

                        {/* Net Kalan Borç Kutusu */}
                        <div
                          className={`p-3 rounded-xl border flex items-center justify-between ${
                            selectedFlatResult.netRemainingDebt <= 0
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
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
                      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-indigo-600" />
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
                              <div key={idx} className="flex justify-between p-2 rounded-lg bg-slate-50 border border-slate-200/60 text-slate-700">
                                <span>{idx + 1}. Ay Taksiti:</span>
                                <strong className="text-emerald-800 font-bold">
                                  {selectedFlatResult.monthlyInstallment.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                                </strong>
                              </div>
                            ))}
                          </div>
                        ) : params.paymentPlanType === 'hybrid' ? (
                          <div className="space-y-1.5 font-mono text-[11px]">
                            <div className="flex justify-between p-2 rounded-lg bg-slate-50 border border-slate-200/60 text-slate-700">
                              <span>1. Ara Ödeme (%25 Kaba):</span>
                              <strong className="text-indigo-900">
                                {Math.round(selectedFlatResult.netRemainingDebt * 0.25).toLocaleString('tr-TR')} TL
                              </strong>
                            </div>
                            <div className="flex justify-between p-2 rounded-lg bg-slate-50 border border-slate-200/60 text-slate-700">
                              <span>2. Ara Ödeme (%15 İskân):</span>
                              <strong className="text-purple-900">
                                {Math.round(selectedFlatResult.netRemainingDebt * 0.15).toLocaleString('tr-TR')} TL
                              </strong>
                            </div>
                            <div className="flex justify-between p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 font-bold">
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
                            <div className="flex justify-between p-2 rounded-lg bg-slate-50 border border-slate-200/60 text-slate-700">
                              <span>Aşama 1 (Sözleşme - %{params.stage1Pay}):</span>
                              <strong className="text-slate-900">
                                {selectedFlatResult.stagePayments[0].toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                              </strong>
                            </div>
                            <div className="flex justify-between p-2 rounded-lg bg-slate-50 border border-slate-200/60 text-slate-700">
                              <span>Aşama 2 (Temel - %{params.stage2Pay}):</span>
                              <strong className="text-slate-900">
                                {selectedFlatResult.stagePayments[1].toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                              </strong>
                            </div>
                            <div className="flex justify-between p-2 rounded-lg bg-slate-50 border border-slate-200/60 text-slate-700">
                              <span>Aşama 3 (Kaba - %{params.stage3Pay}):</span>
                              <strong className="text-slate-900">
                                {selectedFlatResult.stagePayments[2].toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                              </strong>
                            </div>
                            <div className="flex justify-between p-2 rounded-lg bg-slate-50 border border-slate-200/60 text-slate-700">
                              <span>Aşama 4 (İnce - %{params.stage4Pay}):</span>
                              <strong className="text-slate-900">
                                {selectedFlatResult.stagePayments[3].toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                              </strong>
                            </div>
                            <div className="flex justify-between p-2 rounded-lg bg-slate-50 border border-slate-200/60 text-slate-700">
                              <span>Aşama 5 (Anahtar - %{params.stage5Pay}):</span>
                              <strong className="text-slate-900">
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
            <div className="p-4 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0 shadow-lg">
              <button
                type="button"
                onClick={() => setSelectedFlatId(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
              >
                Kapat
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenReport(selectedFlatResult.id)}
                  className="flex items-center gap-1.5 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs rounded-xl border border-indigo-200 transition-all cursor-pointer"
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
      )}

      {/* Resmi A4 Kat Maliki Rapor ve Taahhütname Modalı */}
      <OfficialOwnerReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        params={params}
        results={results}
        initialFlatId={reportModalFlatId}
      />

      {/* Anlık Mali Mutabakat Teşhis Paneli Modalı */}
      <ReconciliationDiagnosticModal
        isOpen={isDiagnosticModalOpen}
        onClose={() => setIsDiagnosticModalOpen(false)}
        params={params}
        results={results}
        onSyncParams={onChangeParams}
        theme={theme}
      />

      {/* İstanbul Emlak Değerleme Modalı */}
      <IstanbulRealEstateValuationModal
        isOpen={isValuationModalOpen}
        onClose={() => setIsValuationModalOpen(false)}
        params={params}
        flats={params.flats || []}
        totalConstructionCost={results.grandTotal || 0}
        onUpdateFlats={(updatedFlats) => {
          onChangeParams({
            ...params,
            flats: updatedFlats,
          });
          if (onCalculate) onCalculate();
        }}
        onUpdateParams={(updatedParams) => {
          onChangeParams({
            ...params,
            ...updatedParams,
          });
        }}
        theme={theme}
      />

      <ConfirmModal
        isOpen={pendingDeleteOwner !== null}
        title="Malik Kaydını Sil"
        message={
          pendingDeleteOwner
            ? `"${pendingDeleteOwner.name}" kaydını silmek istediğinize emin misiniz? Bu malike atanmış bağımsız bölümler "Atanmamış" durumuna döndürülecektir.`
            : ''
        }
        confirmLabel="Kaydı Sil"
        cancelLabel="Vazgeç"
        isDestructive
        theme={theme}
        onConfirm={handleConfirmDeleteLandowner}
        onCancel={() => setPendingDeleteOwner(null)}
      />
    </div>
  );
};
