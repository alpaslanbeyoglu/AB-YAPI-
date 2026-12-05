import React, { useState, useEffect, useRef, useMemo } from 'react';
import * as d3 from 'd3';
import {
  Sparkles,
  TrendingUp,
  Hammer,
  Layers,
  Scale,
  DollarSign,
  Briefcase,
  HardHat,
  ChevronDown,
  ChevronUp,
  Printer,
  ChevronRight,
  Info,
  Package,
  Settings2,
  Coins,
  Wrench,
  Calculator,
  CheckCircle2,
  Building,
  Search,
  X,
  Tag,
  ArrowDownRight,
  Download,
  RefreshCw,
  Sliders,
  ShieldCheck,
  FileSpreadsheet,
  Car,
  Pencil,
  Check,
  RotateCcw,
} from 'lucide-react';
import { ProjectParams, CalculationResult, AppTheme } from '../types';
import { getSteelTypeName, getConcreteGradeName } from '../utils/calculatorEngine';
import {
  buildComfortSystemTakeoffItems,
  buildCommonCategoryTakeoffItems,
  buildKitchenAndDoorTakeoffItems,
  computeTakeoffCategoryTotals,
} from '../utils/workflowConsistencyUtils';
import { DEFAULT_PARAMS as BASE_COSTS } from '../utils/calculatorEngine';
import { useCompanyProfile } from '../context/CompanyProfileContext';
import { getConcreteBasePrice, getReinforcementBasePrice } from '../utils/companyPrices';
import {
  buildCompanyProfilePricePatch,
  buildCompanyProfilePriceResetPatch,
  computeEffectiveUnitPriceFromBase,
  getCommodityPriceSpec,
  getCurrentBasePriceForItem,
  getSavedCompanyPriceForItem,
  parsePriceInput,
} from '../utils/commodityPricePersistence';
import { printHtmlContent } from '../utils/pdfExport';
import { escapeHtml } from '../utils/cfoAndReportHelpers';

interface CostDetailsTabProps {
  params: ProjectParams;
  results: CalculationResult;
  theme?: AppTheme;
  onChangeParams?: (newParams: ProjectParams) => void;
  onCalculate?: () => void;
  viewMode?: 'full' | 'takeoff' | 'cost';
}

interface CostGroup {
  name: string;
  key: string;
  total: number;
  labor: number;
  material: number;
  color: string;
}

interface MaterialTakeoffItem {
  id: string;
  category: 'kaba' | 'ince' | 'tesisat' | 'resmi' | 'ortak';
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  total: number;
  laborShare: number; // percentage
}

export const CostDetailsTab: React.FC<CostDetailsTabProps> = ({
  params,
  results,
  theme = 'light',
  onChangeParams,
  onCalculate,
  viewMode = 'full',
}) => {
  const { profile: companyProfile, updateProfile: updateCompanyProfile } = useCompanyProfile();
  const updateParam = <K extends keyof ProjectParams>(key: K, value: ProjectParams[K]) => {
    if (onChangeParams) {
      onChangeParams({
        ...params,
        [key]: value,
      });
    }
  };

  const changeConcreteGrade = (grade: NonNullable<ProjectParams['concreteGrade']>) => {
    const basePrice = getConcreteBasePrice(companyProfile, grade, null);
    if (onChangeParams) {
      onChangeParams({ ...params, concreteGrade: grade, ...(basePrice !== undefined ? { priceConcrete: basePrice } : {}) });
    } else {
      updateParam('concreteGrade', grade);
    }
  };

  const changeReinforcementType = (type: NonNullable<ProjectParams['steelType']>) => {
    const basePrice = getReinforcementBasePrice(companyProfile, type, null);
    if (onChangeParams) {
      onChangeParams({ ...params, steelType: type, ...(basePrice !== undefined ? { priceSteel: basePrice } : {}) });
    } else {
      updateParam('steelType', type);
    }
  };

  const [currency, setCurrency] = useState<'TL' | 'USD'>('TL');
  const [activeChart, setActiveChart] = useState<'donut' | 'stacked'>('donut');
  const [hoveredData, setHoveredData] = useState<{ label: string; value: number; percent: number } | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isCostSettingsOpen, setIsCostSettingsOpen] = useState(false);
  const [activeSettingsTab, setActiveSettingsTab] = useState<'kaba' | 'ince' | 'tesisat' | 'resmi' | 'ortak' | 'guvence'>('kaba');
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);
  const [showTakeoffInCostView, setShowTakeoffInCostView] = useState(false);
  const isTakeoffOnly = viewMode === 'takeoff';
  const isCostOnly = viewMode === 'cost';

  // Inline commodity card persistent price editing state
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editingPriceDraft, setEditingPriceDraft] = useState<string>('');
  const [saveToCompanyCatalog, setSaveToCompanyCatalog] = useState<boolean>(true);
  const [editingError, setEditingError] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState<{ itemId: string; message: string } | null>(null);

  useEffect(() => {
    if (!savedFeedback) return;
    const timer = window.setTimeout(() => setSavedFeedback(null), 2800);
    return () => window.clearTimeout(timer);
  }, [savedFeedback]);

  const startEditingCard = (itemId: string) => {
    const spec = getCommodityPriceSpec(itemId);
    if (!spec) return;
    const currentBase = getCurrentBasePriceForItem(itemId, params, results);
    setEditingCardId(itemId);
    setEditingPriceDraft(String(currentBase));
    setSaveToCompanyCatalog(Boolean(spec.companyPriceKey));
    setEditingError(null);
  };

  const cancelEditingCard = () => {
    setEditingCardId(null);
    setEditingPriceDraft('');
    setEditingError(null);
  };

  const handleSaveCardPrice = (itemId: string) => {
    const spec = getCommodityPriceSpec(itemId);
    if (!spec) return;
    const parsed = parsePriceInput(editingPriceDraft);
    if (parsed === null) {
      setEditingError('Lütfen 0 veya üzeri geçerli bir fiyat girin.');
      return;
    }
    if (spec.requiresPositiveValue && parsed <= 0) {
      setEditingError('Bu kalem için 0 TL’den büyük bir birim fiyat girin (varsayılana dönmek için Varsayılan butonunu kullanın).');
      return;
    }

    if (onChangeParams) {
      onChangeParams({
        ...params,
        [spec.paramKey]: parsed,
      });
    }

    let persistedToCompany = false;
    if (saveToCompanyCatalog && spec.companyPriceKey) {
      const profilePatch = buildCompanyProfilePricePatch(companyProfile, spec, parsed, params);
      if (profilePatch) {
        updateCompanyProfile(profilePatch);
        persistedToCompany = true;
      }
    }

    setEditingCardId(null);
    setEditingPriceDraft('');
    setEditingError(null);
    setSavedFeedback({
      itemId,
      message: persistedToCompany
        ? 'Kalıcı firma fiyatı ve proje güncellendi'
        : 'Proje birim fiyatı kaydedildi',
    });
  };

  const handleResetCardPrice = (itemId: string) => {
    const spec = getCommodityPriceSpec(itemId);
    if (!spec) return;

    const resetParamValue =
      itemId === 't5' ||
      itemId === 't6' ||
      itemId === 't7' ||
      itemId === 't8' ||
      itemId === 't9' ||
      itemId === 't9b' ||
      itemId === 't10' ||
      itemId === 't11' ||
      itemId === 't12' ||
      itemId === 'i8'
        ? undefined
        : spec.defaultValue;

    if (onChangeParams) {
      onChangeParams({
        ...params,
        [spec.paramKey]: resetParamValue,
      });
    }

    if (spec.companyPriceKey) {
      const resetPatch = buildCompanyProfilePriceResetPatch(companyProfile, spec, params);
      if (resetPatch) {
        updateCompanyProfile(resetPatch);
      }
    }

    setEditingCardId(null);
    setEditingPriceDraft('');
    setEditingError(null);
    setSavedFeedback({
      itemId,
      message: 'Sistem varsayılan fiyatına dönüldü',
    });
  };

  const handleApplySavedCompanyPrice = (itemId: string, amountTry: number) => {
    const spec = getCommodityPriceSpec(itemId);
    if (!spec || !onChangeParams) return;
    onChangeParams({
      ...params,
      [spec.paramKey]: amountTry,
    });
    setSavedFeedback({
      itemId,
      message: 'Kayıtlı firma fiyatı projeye uygulandı',
    });
  };

  // Simulation states
  const [simFx, setSimFx] = useState<number>(10);
  const [simMat, setSimMat] = useState<number>(15);
  const [simLab, setSimLab] = useState<number>(20);

  const donutSvgRef = useRef<SVGSVGElement>(null);
  const stackedSvgRef = useRef<SVGSVGElement>(null);

  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const cardSurface = isDark
    ? 'bg-slate-900 border-slate-700 text-slate-100'
    : isGray
    ? 'bg-slate-100 border-slate-300 text-slate-900'
    : 'bg-white border-slate-200 text-slate-900';

  const subSurface = isDark
    ? 'bg-slate-800/80 border-slate-700 text-slate-200'
    : isGray
    ? 'bg-white border-slate-300 text-slate-800'
    : 'bg-slate-50 border-slate-200 text-slate-800';

  const dividerBorder = isDark ? 'border-slate-700' : 'border-slate-200/80';
  const headingText = isDark ? 'text-white' : 'text-slate-900';
  const bodyText = isDark ? 'text-slate-300' : 'text-slate-700';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';
  const segmentedBg = isDark
    ? 'bg-slate-800 border-slate-700'
    : isGray
    ? 'bg-slate-200/90 border-slate-300'
    : 'bg-slate-100 border-slate-200';
  const segmentedActive = isDark
    ? 'bg-slate-700 text-white shadow-xs'
    : 'bg-white text-indigo-700 shadow-xs';
  const segmentedInactive = isDark
    ? 'text-slate-300 hover:text-white'
    : 'text-slate-600 hover:text-slate-900';
  const inputSurface = isDark
    ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-400 focus:bg-slate-800'
    : 'bg-slate-50 border-slate-300 text-slate-800 placeholder:text-slate-400 focus:bg-white';

  // Currency multiplier
  const effectiveUsdRate = params.usdRate > 0 ? params.usdRate : BASE_COSTS.usdRate;
  const rate = currency === 'TL' ? 1 : 1 / effectiveUsdRate;
  const sym = currency === 'TL' ? '₺' : '$';

  // Extract variables with boundary protection
  const totalArea = Math.max(10, results.totalArea || 100);
  const flatCount = Math.max(1, results.flatCount || params.flatCount || 10);
  const multiplier = Math.max(0.1, params.costMultiplier || 1);
  const activeKabaTypeMult = params.quality === 'luxury' ? 1.15 : params.quality === 'premium' ? 1.08 : 1.0;
  const activeInceTypeMult = params.quality === 'luxury' ? 1.25 : params.quality === 'premium' ? 1.12 : 1.0;

  // Facade ratios
  let activeOpenFacadeRatio = 1.0;
  if (params.facadeConfigs && params.facadeConfigs.length > 0) {
    const totalCount = params.facadeConfigs.length;
    const openCount = params.facadeConfigs.filter((c) => (c.windowCountPerFloor ?? 1) > 0).length;
    activeOpenFacadeRatio = totalCount > 0 ? openCount / totalCount : 1.0;
  } else if (params.customFacades && params.customFacades.length > 0) {
    const totalCount = params.customFacades.length;
    const openCount = params.customFacades.filter((c) => (c.windowCountPerFloor ?? 1) > 0).length;
    activeOpenFacadeRatio = totalCount > 0 ? openCount / totalCount : 1.0;
  }

  const pvcAreaFactor = 0.18 * activeOpenFacadeRatio;
  const paintPlasterAreaFactor = 2.8 + 0.18 * (1 - activeOpenFacadeRatio);

  // Computed Quantities (Metraj)
  const concreteM3 = results.concreteM3 || Math.round(totalArea * 0.42 * 100) / 100;
  const steelTon = results.steelTon || Math.round(totalArea * 0.042 * 100) / 100;
  const brickM2 = results.brickM2 || Math.round(totalArea * 0.75 * 100) / 100;
  const formworkM2 = results.formworkM2 || Math.round(totalArea * 2.65 * 100) / 100;
  const excavationM3 =
    results.excavationM3 ||
    Math.round(
      (results.baseArea || totalArea * 0.3) *
        (Math.max(1, params.basementFloors || 1) * (params.floorHeight || 2.9) + 1.6) *
        1.15 *
        100
    ) / 100;

  // 1. Detailed Takeoff Items (100% synchronized with calculatorEngine)
  const materialItems: MaterialTakeoffItem[] = useMemo(() => {
    const safeConcretePrice = Math.max(0, params.priceConcrete ?? 3850);
    const safeSteelPrice = Math.max(0, params.priceSteel ?? 36200);
    const safeSteelLaborPrice = Math.max(0, params.priceSteelLabor ?? 4800);
    const safeBrickMatPrice = Math.max(0, params.priceBrickMaterial ?? 240);
    const safeBrickLabPrice = Math.max(0, params.priceBrickLabor ?? 420);
    const safeFormworkLabPrice = Math.max(
      0,
      params.priceFormworkLabor ?? (params.costKabaWork ? params.costKabaWork * 0.50 : 1100)
    );
    const safeExcavationPrice = Math.max(0, params.priceExcavation ?? 320);

    const safeElevatorPrice = Math.max(0, params.costElevator ?? 350000);
    const safeSmartHomePrice = Math.max(0, params.priceSmartHome ?? 15000);
    const safeIntercomPrice = Math.max(0, params.costIntercom ?? 50000);
    const safeGasPrice = Math.max(0, params.priceGas ?? 65000);

    const safePlumbingPrice = Math.max(0, params.pricePlumbing ?? 75000);
    const safeElectricPrice = Math.max(0, params.priceElectric ?? 60000);
    const safePvcPrice = Math.max(0, params.pricePvc ?? 4800);
    const safeTilesPrice = Math.max(0, params.priceTiles ?? 850);
    const safeKitchenPrice = Math.max(0, params.priceKitchen ?? 135000);
    const safeDoorsPrice = Math.max(0, params.priceDoors ?? 85000);
    const safePaintPlasterPrice = Math.max(0, params.pricePaintPlaster ?? 520);

    const safeNotaryPrice = Math.max(0, params.costNotaryContract ?? 40000);
    const safeCompanyPrice = Math.max(0, params.costCompany ?? 50000);
    const safeProjectPermitPrice = Math.max(0, params.priceProjectPermit ?? 580);
    const safeSgkPrice = Math.max(0, params.priceSgk ?? 460);
    const safeInsurancePrice = Math.max(0, params.costInsurance ?? 35000);
    const safeSalesMarketingPrice = Math.max(0, params.costSalesMarketing ?? 30000);

    const kabaFactor = activeKabaTypeMult * multiplier;
    const inceFactor = activeInceTypeMult * multiplier;

    const effConcretePrice = Math.round(safeConcretePrice * kabaFactor * 100) / 100;
    const effSteelPrice = Math.round(safeSteelPrice * kabaFactor * 100) / 100;
    const effSteelLaborPrice = Math.round(safeSteelLaborPrice * kabaFactor * 100) / 100;
    const effFormworkLabPrice = Math.round(safeFormworkLabPrice * kabaFactor * 100) / 100;
    const effBrickMatPrice = Math.round(safeBrickMatPrice * kabaFactor * 100) / 100;
    const effBrickLabPrice = Math.round(safeBrickLabPrice * kabaFactor * 100) / 100;
    const effExcavationPrice = Math.round(safeExcavationPrice * kabaFactor * 100) / 100;

    const effPlumbingPrice = Math.round(safePlumbingPrice * inceFactor * 100) / 100;
    const effElectricPrice = Math.round(safeElectricPrice * inceFactor * 100) / 100;
    const effPvcPrice = Math.round(safePvcPrice * inceFactor * 100) / 100;
    const effTilesPrice = Math.round(safeTilesPrice * inceFactor * 100) / 100;
    const effKitchenPrice = Math.round(safeKitchenPrice * inceFactor * 100) / 100;
    const effDoorsPrice = Math.round(safeDoorsPrice * inceFactor * 100) / 100;
    const effPaintPlasterPrice = Math.round(safePaintPlasterPrice * inceFactor * 100) / 100;

    const effElevatorPrice = Math.round(safeElevatorPrice * multiplier * 100) / 100;
    const effGasPrice = Math.round(safeGasPrice * multiplier * 100) / 100;
    const effSmartHomePrice = Math.round(safeSmartHomePrice * multiplier * 100) / 100;
    const effIntercomPrice = Math.round(safeIntercomPrice * multiplier * 100) / 100;

    const effNotaryPrice = Math.round(safeNotaryPrice * multiplier * 100) / 100;
    const effCompanyPrice = Math.round(safeCompanyPrice * multiplier * 100) / 100;
    const effProjectPermitPrice = Math.round(safeProjectPermitPrice * multiplier * 100) / 100;
    const effSgkPrice = Math.round(safeSgkPrice * multiplier * 100) / 100;
    const effInsurancePrice = Math.round(safeInsurancePrice * multiplier * 100) / 100;
    const effSalesMarketingPrice = Math.round(safeSalesMarketingPrice * multiplier * 100) / 100;

    const pvcM2 = Math.round(totalArea * pvcAreaFactor * 10) / 10;
    const paintPlasterM2 = Math.round(totalArea * paintPlasterAreaFactor * 10) / 10;
    const elevatorQty = params.elevatorCount ?? 1;

    return [
      // KABA İNŞAAT
      {
        id: 'k1',
        category: 'kaba',
        name: getConcreteGradeName(params),
        unit: 'm³',
        quantity: concreteM3,
        unitPrice: effConcretePrice,
        total: Math.round(concreteM3 * effConcretePrice * 100) / 100,
        laborShare: 5,
      },
      {
        id: 'k2',
        category: 'kaba',
        name: getSteelTypeName(params),
        unit: 'Ton',
        quantity: steelTon,
        unitPrice: effSteelPrice,
        total: Math.round(steelTon * effSteelPrice * 100) / 100,
        laborShare: 0,
      },
      ...(params.useTotalLaborPrice ? [
        {
          id: 'k_total_labor',
          category: 'kaba',
          name: 'Kaba İnşaat Toplam İşçiliği (Kalıp-Demir-Duvar)',
          unit: 'm²',
          quantity: totalArea,
          unitPrice: Math.round((params.totalLaborUnitPrice || 0) * kabaFactor * 100) / 100,
          total: Math.round(totalArea * (Math.round((params.totalLaborUnitPrice || 0) * kabaFactor * 100) / 100) * 100) / 100,
          laborShare: 100,
        } as MaterialTakeoffItem
      ] : [
        {
          id: 'k3',
          category: 'kaba',
          name: 'İnşaat Demiri Bağlama ve Montaj İşçiliği',
          unit: 'Ton',
          quantity: steelTon,
          unitPrice: effSteelLaborPrice,
          total: Math.round(steelTon * effSteelLaborPrice * 100) / 100,
          laborShare: 100,
        } as MaterialTakeoffItem,
        {
          id: 'k4',
          category: 'kaba',
          name: 'Kalıp, İskele ve Beton Döküm İşçiliği',
          unit: 'm²',
          quantity: totalArea,
          unitPrice: effFormworkLabPrice,
          total: Math.round(totalArea * effFormworkLabPrice * 100) / 100,
          laborShare: 100,
        } as MaterialTakeoffItem,
        {
          id: 'k6',
          category: 'kaba',
          name: 'Tuğla ve Duvar Örme İşçiliği',
          unit: 'm²',
          quantity: brickM2,
          unitPrice: effBrickLabPrice,
          total: Math.round(brickM2 * effBrickLabPrice * 100) / 100,
          laborShare: 100,
        } as MaterialTakeoffItem
      ]),
      {
        id: 'k5',
        category: 'kaba',
        name: 'Tuğla / Bims / Gazbeton Duvar Malzemesi',
        unit: 'm²',
        quantity: brickM2,
        unitPrice: effBrickMatPrice,
        total: Math.round(brickM2 * effBrickMatPrice * 100) / 100,
        laborShare: 0,
      },
      {
        id: 'k7',
        category: 'kaba',
        name: 'Temel & Bodrum Kazı, Hafriyat ve Nakliye',
        unit: 'm³',
        quantity: excavationM3,
        unitPrice: effExcavationPrice,
        total: Math.round(excavationM3 * effExcavationPrice * 100) / 100,
        laborShare: 60,
      },

      // İNCE İNŞAAT
      {
        id: 'i1',
        category: 'ince',
        name: 'Sıhhi ve Temiz Su Tesisat Donanımı',
        unit: 'Daire',
        quantity: flatCount,
        unitPrice: effPlumbingPrice,
        total: Math.round(flatCount * effPlumbingPrice * 100) / 100,
        laborShare: 45,
      },
      {
        id: 'i2',
        category: 'ince',
        name: 'Elektrik Altyapı & Aydınlatma Tesisatı',
        unit: 'Daire',
        quantity: flatCount,
        unitPrice: effElectricPrice,
        total: Math.round(flatCount * effElectricPrice * 100) / 100,
        laborShare: 45,
      },
      {
        id: 'i3',
        category: 'ince',
        name: 'Isıcamlı Konfor PVC Pencere & Doğrama',
        unit: 'm²',
        quantity: pvcM2,
        unitPrice: effPvcPrice,
        total: Math.round(pvcM2 * effPvcPrice * 100) / 100,
        laborShare: 25,
      },
      {
        id: 'i4',
        category: 'ince',
        name: 'Seramik, Granit & Islak Zemin Kaplama',
        unit: 'm²',
        quantity: totalArea,
        unitPrice: effTilesPrice,
        total: Math.round(totalArea * effTilesPrice * 100) / 100,
        laborShare: 50,
      },
      ...buildKitchenAndDoorTakeoffItems(params, results, flatCount, inceFactor),
      {
        id: 'i7',
        category: 'ince',
        name: 'Alçı Sıva, Macun & Saten İç/Dış Boya',
        unit: 'm²',
        quantity: paintPlasterM2,
        unitPrice: effPaintPlasterPrice,
        total: Math.round(paintPlasterM2 * effPaintPlasterPrice * 100) / 100,
        laborShare: 70,
      },

      // MEKANİK & ORTAK SİSTEMLER
      {
        id: 't1',
        category: 'tesisat',
        name: 'TSE Çift Hızlı Otomatik Asansör Sistemi',
        unit: 'Adet',
        quantity: elevatorQty,
        unitPrice: effElevatorPrice,
        total: Math.round(elevatorQty * effElevatorPrice * 100) / 100,
        laborShare: 20,
      },
      {
        id: 't2',
        category: 'tesisat',
        name: 'Doğalgaz & Kalorifer Kolon Dağıtım Hattı',
        unit: 'Daire',
        quantity: flatCount,
        unitPrice: effGasPrice,
        total: Math.round(flatCount * effGasPrice * 100) / 100,
        laborShare: 30,
      },
      {
        id: 't3',
        category: 'tesisat',
        name: 'Akıllı Ev Otomasyonu ve Güvenlik Altyapısı',
        unit: 'Daire',
        quantity: flatCount,
        unitPrice: effSmartHomePrice,
        total: Math.round(flatCount * effSmartHomePrice * 100) / 100,
        laborShare: 15,
      },
      {
        id: 't4',
        category: 'tesisat',
        name: 'Görüntülü Diafon & İnterkom Merkezi',
        unit: 'Sistem',
        quantity: 1,
        unitPrice: effIntercomPrice,
        total: Math.round(effIntercomPrice * 100) / 100,
        laborShare: 20,
      },
      ...buildComfortSystemTakeoffItems(params, results, flatCount),

      // RESMİ & İDARİ GİDERLER
      {
        id: 'r1',
        category: 'resmi',
        name: 'Noter Sözleşmeleri & Hukuki Şerh Harçları',
        unit: 'Proje',
        quantity: 1,
        unitPrice: effNotaryPrice,
        total: Math.round(effNotaryPrice * 100) / 100,
        laborShare: 10,
      },
      {
        id: 'r2',
        category: 'resmi',
        name: 'Şantiye Kuruluşu & Merkez Yönetim Gideri',
        unit: 'Proje',
        quantity: 1,
        unitPrice: effCompanyPrice,
        total: Math.round(effCompanyPrice * 100) / 100,
        laborShare: 40,
      },
      {
        id: 'r3',
        category: 'resmi',
        name: 'Belediye Ruhsatı, Mimari Projeler & Vizeler',
        unit: 'm²',
        quantity: totalArea,
        unitPrice: effProjectPermitPrice,
        total: Math.round(totalArea * effProjectPermitPrice * 100) / 100,
        laborShare: 20,
      },
      {
        id: 'r4',
        category: 'resmi',
        name: 'SGK Asgari İşçilik Yasal Prim Ödemesi',
        unit: 'm²',
        quantity: totalArea,
        unitPrice: effSgkPrice,
        total: Math.round(totalArea * effSgkPrice * 100) / 100,
        laborShare: 100,
      },
      {
        id: 'r5',
        category: 'resmi',
        name: 'All-Risk Şantiye & Mesleki Sorumluluk Sigortası',
        unit: 'Proje',
        quantity: 1,
        unitPrice: effInsurancePrice,
        total: Math.round(effInsurancePrice * 100) / 100,
        laborShare: 0,
      },
      {
        id: 'r6',
        category: 'resmi',
        name: 'Proje Tanıtım, Satış & Pazarlama Gideri',
        unit: 'Daire',
        quantity: flatCount,
        unitPrice: effSalesMarketingPrice,
        total: Math.round(flatCount * effSalesMarketingPrice * 100) / 100,
        laborShare: 50,
      },
      ...(params.parkingFeeMode === 'included' && results.parkingFeeActual !== undefined ? [
        {
          id: 'r7',
          category: 'resmi' as const,
          name: `Yasal Otopark Harcı / Bedeli (${results.parkingRequiredSpaces?.toLocaleString('tr-TR')} Araç İhtiyacı, ${results.parkingDeficientSpaces?.toLocaleString('tr-TR')} Eksik Araç)`,
          unit: 'Adet',
          quantity: results.parkingDeficientSpaces || 0,
          unitPrice: results.parkingFeeIsKentselDiscount ? (results.parkingBirimBedeli || 0) * 0.25 : (results.parkingBirimBedeli || 0),
          total: results.parkingFeeActual || 0,
          laborShare: 0,
        }
      ] : []),
      // ZEMİN İYİLEŞTİRME GİDERLERİ
      ...(params.hasSoilImprovement && results.soilImprovementCost ? [
        {
          id: 'k_soil_improvement',
          category: 'kaba' as const,
          name: `Zemin İyileştirme Uygulaması (${params.soilImprovementType === 'jet_grouting' ? 'Jet Grouting' : params.soilImprovementType === 'bored_pile' ? 'Fore Kazık' : 'Ankrajlı İksa'})`,
          unit: 'm²',
          quantity: results.baseArea || results.activeBaseArea || Math.round(totalArea * 0.3),
          unitPrice: params.soilImprovementCostPerBaseM2 ?? 1800,
          total: results.soilImprovementCost,
          laborShare: 50,
        } as MaterialTakeoffItem
      ] : []),
      ...(params.soilImprovementFixedCost ? [
        {
          id: 'k_soil_fixed',
          category: 'kaba' as const,
          name: 'Zor Kazı / Kaya Kırıcı / Ekstra Hafriyat Sabit Bedeli',
          unit: 'Götürü',
          quantity: 1,
          unitPrice: params.soilImprovementFixedCost,
          total: params.soilImprovementFixedCost,
          laborShare: 50,
        } as MaterialTakeoffItem
      ] : []),
      // ORTAK EKSTRA MALİK GİDERLERİ & ENFLASYON RİSK PAYI
      ...buildCommonCategoryTakeoffItems(params, results),
    ];
  }, [
    params,
    results,
    totalArea,
    flatCount,
    multiplier,
    activeKabaTypeMult,
    activeInceTypeMult,
    concreteM3,
    steelTon,
    brickM2,
    formworkM2,
    excavationM3,
    pvcAreaFactor,
    paintPlasterAreaFactor,
  ]);

  // Sum up exact values per category from materialItems (including 'ortak' without double counting)
  const {
    roughCost,
    fineCost,
    systemsCost,
    officialCostCombined,
    commonCost,
    roughLabor,
    roughMaterial,
    fineLabor,
    fineMaterial,
    systemsLabor,
    systemsMaterial,
    officialLabor,
    officialMaterial,
    commonLabor,
    commonMaterial,
    totalSum,
    totalLabor,
    totalMaterial,
  } = useMemo(() => computeTakeoffCategoryTotals(materialItems), [materialItems]);

  const costGroups: CostGroup[] = [
    {
      name: 'Kaba İnşaat (Beton, Demir, Tuğla, Kalıp)',
      key: 'kaba',
      total: roughCost,
      labor: roughLabor,
      material: roughMaterial,
      color: '#4f46e5', // indigo-600
    },
    {
      name: 'İnce İnşaat (Sıva, Boya, Seramik, PVC, Mutfak)',
      key: 'ince',
      total: fineCost,
      labor: fineLabor,
      material: fineMaterial,
      color: '#10b981', // emerald-500
    },
    {
      name: 'Mekanik, Elektrik & Ortak Sistemler',
      key: 'tesisat',
      total: systemsCost,
      labor: systemsLabor,
      material: systemsMaterial,
      color: '#f59e0b', // amber-500
    },
    {
      name: 'Resmi Harçlar, SGK, Ruhsat & İdari',
      key: 'resmi',
      total: officialCostCombined,
      labor: officialLabor,
      material: officialMaterial,
      color: '#8b5cf6', // purple-500
    },
    ...(commonCost > 0
      ? [
          {
            name: 'Ortak Gider & Enflasyon Risk Payı',
            key: 'ortak',
            total: commonCost,
            labor: commonLabor,
            material: commonMaterial,
            color: '#f43f5e', // rose-500
          },
        ]
      : []),
  ];

  // Filtered items based on active filter category and search query
  const filteredItems = useMemo(() => {
    return materialItems.filter((item) => {
      const matchCategory = filterCategory === 'all' || item.category === filterCategory;
      const matchSearch =
        searchQuery.trim() === '' ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.id.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCategory && matchSearch;
    });
  }, [materialItems, filterCategory, searchQuery]);

  // 2. D3 Chart Renderers
  useEffect(() => {
    if (activeChart === 'donut' && donutSvgRef.current) {
      const svg = d3.select(donutSvgRef.current);
      svg.selectAll('*').remove();

      const width = 300;
      const height = 300;
      const radius = Math.min(width, height) / 2 - 14;

      const g = svg
        .attr('viewBox', `0 0 ${width} ${height}`)
        .append('g')
        .attr('transform', `translate(${width / 2},${height / 2})`);

      const pie = d3
        .pie<CostGroup>()
        .value((d) => d.total)
        .sort(null)
        .padAngle(0.035);

      const arc = d3
        .arc<d3.PieArcDatum<CostGroup>>()
        .innerRadius(radius * 0.65)
        .outerRadius(radius)
        .cornerRadius(6);

      const arcHover = d3
        .arc<d3.PieArcDatum<CostGroup>>()
        .innerRadius(radius * 0.63)
        .outerRadius(radius + 7)
        .cornerRadius(8);

      const paths = g
        .selectAll('path')
        .data(pie(costGroups))
        .enter()
        .append('path')
        .attr('d', arc as any)
        .attr('fill', (d) => d.data.color)
        .attr('stroke', isDark ? '#0f172a' : '#ffffff')
        .attr('stroke-width', 2.5)
        .style('cursor', 'pointer')
        .style('transition', 'all 0.2s ease');

      paths
        .on('mouseenter', function (event, d) {
          d3.select(this)
            .transition()
            .duration(150)
            .attr('d', arcHover as any)
            .attr('stroke-width', 3);

          setHoveredData({
            label: d.data.name,
            value: d.data.total * rate,
            percent: totalSum > 0 ? (d.data.total / totalSum) * 100 : 0,
          });
        })
        .on('mouseleave', function () {
          d3.select(this)
            .transition()
            .duration(150)
            .attr('d', arc as any)
            .attr('stroke-width', 2.5);

          setHoveredData(null);
        })
        .on('click', function (event, d) {
          setFilterCategory(d.data.key);
        });
    }

    if (activeChart === 'stacked' && stackedSvgRef.current) {
      const svg = d3.select(stackedSvgRef.current);
      svg.selectAll('*').remove();

      const margin = { top: 20, right: 25, bottom: 45, left: 110 };
      const width = 360 - margin.left - margin.right;
      const height = 280 - margin.top - margin.bottom;

      const g = svg
        .attr('viewBox', `0 0 360 280`)
        .append('g')
        .attr('transform', `translate(${margin.left},${margin.top})`);

      const categories = costGroups.map((d) => d.name);

      const stackData = costGroups.map((d) => ({
        category: d.name,
        material: d.material * rate,
        labor: d.labor * rate,
      }));

      const stack = d3.stack().keys(['material', 'labor']);
      const series = stack(stackData as any);

      const y = d3.scaleBand().domain(categories).range([0, height]).padding(0.35);

      const maxVal = d3.max(stackData, (d) => d.material + d.labor) || 1;
      const x = d3.scaleLinear().domain([0, maxVal * 1.08]).range([0, width]);

      // Draw Stacked Bars
      g.selectAll('g.series')
        .data(series)
        .enter()
        .append('g')
        .attr('class', 'series')
        .attr('fill', (d) => (d.key === 'material' ? '#3b82f6' : '#10b981'))
        .selectAll('rect')
        .data((d) => d)
        .enter()
        .append('rect')
        .attr('y', (d: any) => y(d.data.category)!)
        .attr('x', (d: any) => x(d[0]))
        .attr('width', (d: any) => Math.max(0, x(d[1]) - x(d[0])))
        .attr('height', y.bandwidth())
        .attr('rx', 3)
        .style('cursor', 'pointer')
        .on('mouseenter', (event, d: any) => {
          const totalVal = d.data.material + d.data.labor;
          setHoveredData({
            label: d.data.category,
            value: totalVal,
            percent: totalSum > 0 ? ((totalVal / rate) / totalSum) * 100 : 0,
          });
        })
        .on('mouseleave', () => setHoveredData(null));

      // Y-Axis
      const yAxisGroup = g.append('g')
        .call(
          d3.axisLeft(y).tickFormat((d) => {
            const str = d.toString();
            return str.length > 14 ? str.substring(0, 13) + '…' : str;
          })
        );
      yAxisGroup.selectAll('text')
        .style('font-size', '10px')
        .style('font-weight', '600')
        .style('fill', isDark ? '#cbd5e1' : '#475569');
      yAxisGroup.selectAll('path, line')
        .style('stroke', isDark ? '#475569' : '#cbd5e1');

      // X-Axis
      const xAxisGroup = g.append('g')
        .attr('transform', `translate(0,${height})`)
        .call(
          d3.axisBottom(x).ticks(4).tickFormat((d) => {
            const num = Number(d);
            return num >= 1000000
              ? `${(num / 1000000).toFixed(1)}M`
              : num >= 1000
              ? `${(num / 1000).toFixed(0)}K`
              : `${num}`;
          })
        );
      xAxisGroup.selectAll('text')
        .style('font-size', '9px')
        .style('fill', isDark ? '#94a3b8' : '#64748b');
      xAxisGroup.selectAll('path, line')
        .style('stroke', isDark ? '#475569' : '#cbd5e1');
    }
  }, [activeChart, costGroups, totalSum, rate, isDark]);

  // Export to CSV
  const handleExportCsv = () => {
    const headers = ['Kalem Kodu', 'Grup', 'Açıklama', 'Miktar', 'Birim', 'Birim Fiyat (' + sym + ')', 'Toplam Tutar (' + sym + ')', 'İşçilik Oranı (%)'];
    const rows = materialItems.map((item) => [
      item.id.toUpperCase(),
      getCategoryName(item.category),
      `"${item.name.replace(/"/g, '""')}"`,
      item.quantity,
      item.unit,
      Math.round(item.unitPrice * rate),
      Math.round(item.total * rate),
      item.laborShare,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Insaat_Maliyet_Metraj_Cetveli_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Clean A4 print export without app chrome
  const handlePrintCostTable = () => {
    const compTitle = escapeHtml(companyProfile?.companyName || 'AB YAPI');
    const projectAddr = escapeHtml(params.projectAddress || 'Proje Adresi Belirtilmedi');
    const calcDate = escapeHtml(results.calculatedAt || new Date().toLocaleDateString('tr-TR'));
    const rowsHtml = filteredItems
      .map((item) => {
        const share = totalSum > 0 ? (item.total / totalSum) * 100 : 0;
        return `<tr>
          <td style="padding:7px;border:1px solid #cbd5e1;font-family:monospace;">${escapeHtml(item.id.toUpperCase())}</td>
          <td style="padding:7px;border:1px solid #cbd5e1;">${escapeHtml(getCategoryName(item.category))}</td>
          <td style="padding:7px;border:1px solid #cbd5e1;font-weight:600;">${escapeHtml(item.name)}</td>
          <td style="padding:7px;border:1px solid #cbd5e1;text-align:right;font-variant-numeric:tabular-nums;">${item.quantity.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} ${escapeHtml(item.unit)}</td>
          <td style="padding:7px;border:1px solid #cbd5e1;text-align:right;font-variant-numeric:tabular-nums;">${sym}${(item.unitPrice * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}</td>
          <td style="padding:7px;border:1px solid #cbd5e1;text-align:right;font-weight:700;font-variant-numeric:tabular-nums;">${sym}${(item.total * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}</td>
          <td style="padding:7px;border:1px solid #cbd5e1;text-align:right;font-variant-numeric:tabular-nums;">%${share.toFixed(1)}</td>
        </tr>`;
      })
      .join('');

    const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <title>${compTitle} - Maliyet ve Metraj Cetveli</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; font-size: 12px; line-height: 1.5; }
    h1 { font-size: 16px; margin: 0 0 4px; }
    .meta { color: #475569; font-size: 11px; margin-bottom: 14px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { background: #1e293b; color: #ffffff; padding: 8px 7px; border: 1px solid #334155; text-align: left; }
    .num { text-align: right; }
    tfoot td { background: #f1f5f9; font-weight: 700; padding: 9px 7px; border: 1px solid #94a3b8; }
  </style>
</head>
<body>
  <h1>${compTitle} — İnşaat Maliyet ve Metraj Cetveli (${currency})</h1>
  <div class="meta">Proje: ${projectAddr} · Tarih: ${calcDate} · Toplam Alan: ${totalArea.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} m² · Kur: ${effectiveUsdRate.toFixed(2)} TL/$</div>
  <table>
    <thead>
      <tr>
        <th>Kod</th>
        <th>Grup</th>
        <th>İmalat Kalemi</th>
        <th class="num">Metraj</th>
        <th class="num">Birim Fiyat</th>
        <th class="num">Toplam Tutar</th>
        <th class="num">Pay</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
    <tfoot>
      <tr>
        <td colspan="5">Kârsız İnşaat İmalat Cetveli Genel Toplamı</td>
        <td class="num">${sym}${(totalSum * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}</td>
        <td class="num">%100,0</td>
      </tr>
    </tfoot>
  </table>
</body>
</html>`;

    printHtmlContent(html, `${companyProfile?.companyName || 'AB_YAPI'}_Maliyet_Metraj_Cetveli`);
  };

  const getCategoryBadgeClass = (category: string) => {
    switch (category) {
      case 'kaba':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'ince':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'tesisat':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'resmi':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'ortak':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  const getCategoryName = (category: string) => {
    switch (category) {
      case 'kaba':
        return 'Kaba İnşaat';
      case 'ince':
        return 'İnce İşçilik';
      case 'tesisat':
        return 'Mekanik/Elektrik';
      case 'resmi':
        return 'Resmi/SGK';
      case 'ortak':
        return 'Ortak/Risk';
      default:
        return category;
    }
  };

  const unitCostPerM2 = totalArea > 0 ? totalSum / totalArea : 0;
  const unitUsdPerM2 = unitCostPerM2 / effectiveUsdRate;

  return (
    <div className="space-y-6 pb-12 animate-fade-in" id="cost-details-container">
      {!isTakeoffOnly && (
      <>
      {/* 1. TOP HEADER & METRIC BANNER */}
      <div className={`p-6 rounded-2xl border shadow-xs ${cardSurface}`}>
        <div className={`flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b ${dividerBorder}`}>
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-xs shrink-0">
                <Calculator className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className={`text-lg font-bold tracking-tight ${headingText}`}>
                  Maliyet &amp; Metraj Detay Analizi
                </h2>
                <p className={`text-xs mt-0.5 ${mutedText}`}>
                  Proje baz fiyatları ile kaba inşaat, ince işler, tesisat ve resmi harçların şeffaf metraj dökümü.
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons: Currency, Rayiç Ayarları, PDF, CSV */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Currency Toggle */}
            <div className={`flex items-center p-1 rounded-xl border ${segmentedBg}`} role="group" aria-label="Para birimi seçimi">
              <button
                type="button"
                id="btn-currency-tl"
                aria-pressed={currency === 'TL'}
                onClick={() => setCurrency('TL')}
                className={`min-h-9 px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  currency === 'TL' ? segmentedActive : segmentedInactive
                }`}
              >
                ₺ Türk Lirası
              </button>
              <button
                type="button"
                id="btn-currency-usd"
                aria-pressed={currency === 'USD'}
                onClick={() => setCurrency('USD')}
                className={`min-h-9 px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap font-mono tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  currency === 'USD' ? segmentedActive : segmentedInactive
                }`}
              >
                $ USD ({effectiveUsdRate.toFixed(2)})
              </button>
            </div>

            {/* Fiyat & Rayiç Ayarları Toggle */}
            <button
              type="button"
              id="btn-toggle-cost-settings"
              aria-expanded={isCostSettingsOpen}
              onClick={() => setIsCostSettingsOpen(!isCostSettingsOpen)}
              className={`min-h-10 flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                isCostSettingsOpen
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
              }`}
            >
              <Settings2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Birim Fiyatları Düzenle</span>
              {isCostSettingsOpen ? (
                <ChevronUp className="w-3.5 h-3.5 ml-0.5 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 ml-0.5 shrink-0" aria-hidden="true" />
              )}
            </button>

            {/* CSV Export */}
            <button
              type="button"
              id="btn-export-csv"
              onClick={handleExportCsv}
              className={`min-h-10 flex items-center gap-1.5 px-3 py-2 border rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                isDark
                  ? 'bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border-emerald-700'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
              }`}
              title="Metraj cetvelini Excel / CSV olarak indir"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Excel / CSV İndir</span>
            </button>

            {/* Print / PDF */}
            <button
              type="button"
              id="btn-print-report"
              onClick={handlePrintCostTable}
              className={`min-h-10 flex items-center gap-1.5 px-3 py-2 border rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
              }`}
              title="A4 formatında yazdır veya PDF kaydet"
            >
              <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Yazdır / PDF</span>
            </button>
          </div>
        </div>

        {/* 4 Ana Maliyet KPI Kartı (Mathematical Grid) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
          {/* Toplam İnşaat Maliyeti */}
          <div className="p-4 rounded-xl bg-slate-900 text-white border border-slate-800 shadow-sm relative overflow-hidden">
            <div className="flex items-center justify-between text-slate-400 mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider">Toplam İmalat Bütçesi</span>
              <Building className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="text-xl font-black text-white font-mono">
              {sym}{(totalSum * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
            </div>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-800 text-[11px] text-slate-300">
              <span>Birim İmalat / m²:</span>
              <span className="font-bold text-amber-400 font-mono">
                {sym}{(unitCostPerM2 * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}/m²
                {currency === 'TL' && ` ($${unitUsdPerM2.toLocaleString('tr-TR', { maximumFractionDigits: 0 })})`}
              </span>
            </div>
          </div>

          {/* Kaba İnşaat Payı */}
          <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 shadow-xs">
            <div className="flex items-center justify-between text-indigo-900 mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider">Kaba İnşaat Payı</span>
              <Hammer className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-lg font-black text-indigo-950 font-mono">
              {sym}{(roughCost * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
            </div>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-indigo-100 text-[11px] text-indigo-800">
              <span>Beton & Demir:</span>
              <span className="font-bold font-mono">
                {concreteM3.toLocaleString('tr-TR')} m³ | {steelTon.toLocaleString('tr-TR')} Ton
              </span>
            </div>
          </div>

          {/* İnce İşçilik & Donanım */}
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 shadow-xs">
            <div className="flex items-center justify-between text-emerald-900 mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider">İnce İşçilik & Donanım</span>
              <Layers className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-lg font-black text-emerald-950 font-mono">
              {sym}{(fineCost * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
            </div>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-emerald-100 text-[11px] text-emerald-800">
              <span>Daire Donatı Payı:</span>
              <span className="font-bold font-mono">
                %{totalSum > 0 ? ((fineCost / totalSum) * 100).toFixed(1) : 0} Oran
              </span>
            </div>
          </div>

          {/* Mekanik, Resmi Harçlar & Ortak Giderler */}
          <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 shadow-xs">
            <div className="flex items-center justify-between text-amber-900 mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider">
                {commonCost > 0 ? 'Tesisat, Resmi & Ortak' : 'Tesisat & Resmi/SGK'}
              </span>
              <ShieldCheck className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-lg font-black text-amber-950 font-mono">
              {sym}{((systemsCost + officialCostCombined + commonCost) * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
            </div>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-amber-100 text-[11px] text-amber-800">
              <span>{commonCost > 0 ? 'Ruhsat/SGK & Ortak:' : 'Ruhsat & SGK:'}</span>
              <span className="font-bold font-mono">
                {sym}{((officialCostCombined + commonCost) * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
              </span>
            </div>
          </div>
        </div>

        <div className={`mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border px-4 py-3 ${subSurface}`}>
          <div className="min-w-0">
            <div className={`text-[11px] font-semibold ${mutedText}`}>Bu projede kullanılan baz fiyatlar</div>
            <div className={`mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs ${bodyText}`}>
              <span>Beton <strong className="font-mono tabular-nums">{(params.priceConcrete ?? 3850).toLocaleString('tr-TR')} ₺/m³</strong></span>
              <span>Demir <strong className="font-mono tabular-nums">{(params.priceSteel ?? 36200).toLocaleString('tr-TR')} ₺/ton</strong></span>
              <span>Kur <strong className="font-mono tabular-nums">{effectiveUsdRate.toLocaleString('tr-TR')} ₺/$</strong></span>
            </div>
            <p className={`mt-1 text-[11px] ${mutedText}`}>Bu değerler bu projenin maliyet hesabında kullanılır; kaynak fiyat listesi ve diğer kalemler düzenleme panelindedir.</p>
          </div>
          <button
            type="button"
            onClick={() => setIsCostSettingsOpen(true)}
            className={`min-h-9 shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              isDark
                ? 'border-indigo-500/40 bg-slate-900 text-indigo-300 hover:bg-slate-800'
                : 'border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50'
            }`}
          >
            Baz fiyatları düzenle
          </button>
        </div>
      </div>

      {/* 2. EXPANDABLE BIRIM FIYAT & RAYIÇ DUZENLEME PANELİ */}
      {isCostSettingsOpen && (
        <div className="p-5 rounded-2xl border border-indigo-200 bg-indigo-50/30 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-indigo-100">
            <div>
              <h3 className="text-sm font-extrabold text-indigo-950 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-indigo-600" />
                Birim Fiyat & Şantiye Rayiç Yönetim Masası
              </h3>
              <p className="text-[11px] text-indigo-800/80 mt-0.5">
                Aşağıdaki malzeme ve işçilik birim fiyatlarını güncellediğinizde tüm metraj cetveli ve toplam bütçe anında yeniden hesaplanır.
              </p>
            </div>

            {/* Tabs for categories */}
            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-indigo-200 shadow-xs self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setActiveSettingsTab('kaba')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  activeSettingsTab === 'kaba' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Kaba İnşaat
              </button>
              <button
                type="button"
                onClick={() => setActiveSettingsTab('ince')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  activeSettingsTab === 'ince' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                İnce İşçilik
              </button>
              <button
                type="button"
                onClick={() => setActiveSettingsTab('tesisat')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  activeSettingsTab === 'tesisat' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mekanik/Elektrik
              </button>
              <button
                type="button"
                onClick={() => setActiveSettingsTab('resmi')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  activeSettingsTab === 'resmi' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Resmi/SGK
              </button>
              <button
                type="button"
                onClick={() => setActiveSettingsTab('ortak')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  activeSettingsTab === 'ortak' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Ortak Gider (Eşit Dağıtılan)
              </button>
              <button
                type="button"
                aria-pressed={activeSettingsTab === 'guvence'}
                onClick={() => setActiveSettingsTab('guvence')}
                className={`min-h-9 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                  activeSettingsTab === 'guvence' ? 'bg-rose-600 text-white shadow-xs' : 'text-rose-700 hover:text-rose-900 hover:bg-rose-50'
                }`}
              >
                Güvence &amp; Risk (Zemin/Enflasyon)
              </button>
            </div>
          </div>

          {/* Form Fields by Tab */}
          <div className="bg-white p-4 rounded-xl border border-indigo-100 shadow-xs text-slate-900">
            {activeSettingsTab === 'kaba' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="col-span-1 sm:col-span-2 lg:col-span-4 flex items-center gap-2 mb-2">
                  <input
                    id="chk-total-labor-price"
                    type="checkbox"
                    checked={!!params.useTotalLaborPrice}
                    onChange={(e) => updateParam('useTotalLaborPrice', e.target.checked)}
                    className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 rounded"
                  />
                  <label htmlFor="chk-total-labor-price" className="text-xs font-semibold text-slate-700 cursor-pointer">
                    Kalıp, Demir, Beton ve Duvar İşçiliğini &ldquo;Toplam Birim Fiyat&rdquo; olarak gir
                  </label>
                </div>
                {params.useTotalLaborPrice && (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                      Toplam İşçilik Fiyatı (₺/m²)
                    </label>
                    <input
                      type="number"
                      value={params.totalLaborUnitPrice ?? 1100}
                      onChange={(e) => updateParam('totalLaborUnitPrice', Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 border border-indigo-500 rounded-lg text-xs font-bold font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                )}
                {/* Hazır Beton Seçimi & Fiyatı */}
                <div className="space-y-1.5 col-span-1 md:col-span-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                        Hazır Beton Sınıfı Seçimi
                      </label>
                      <select
                        value={params.concreteGrade || 'c30_37'}
                        onChange={(e) => changeConcreteGrade(e.target.value as NonNullable<ProjectParams['concreteGrade']>)}
                        className="w-full min-h-9 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="c30_37">C30/37 Hazır Beton (TBDY 2018 Yasal Asgari)</option>
                        <option value="c35_45">C35/45 Yüksek Dayanımlı Kentsel Dönüşüm Betonu</option>
                        <option value="c40_50">C40/50 Özel Deprem &amp; Perde Betonu</option>
                        <option value="c50_60">C50/60 Ultra Yüksek Dayanımlı Beton</option>
                        <option value="c25_30">C25/30 Standart Yapı Betonu</option>
                        <option value="custom">Özel Beton Tanımla...</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                        Hazır Beton Birim Fiyatı (₺/m³)
                      </label>
                      <input
                        type="number"
                        value={params.priceConcrete ?? 3850}
                        onChange={(e) => updateParam('priceConcrete', Math.max(0, Number(e.target.value) || 0))}
                        className="w-full min-h-9 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-bold font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  {params.concreteGrade === 'custom' && (
                    <div className="pt-1">
                      <label className="block text-[10px] font-bold text-indigo-700 uppercase mb-0.5">
                        Özel Beton Sınıfı İsmi:
                      </label>
                      <input
                        type="text"
                        value={params.customConcreteGradeName || ''}
                        onChange={(e) => updateParam('customConcreteGradeName', e.target.value)}
                        placeholder="Örn: C45/55 Sülfata Dayanıklı Özel Sismik Beton"
                        className="w-full min-h-9 px-2.5 py-1.5 border border-indigo-400 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-950 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  )}
                </div>

                {/* Demir Donatı Çeliği Seçimi & Fiyatı */}
                <div className="space-y-1.5 col-span-1 md:col-span-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                        İnşaat Demiri / Donatı Çeliği Seçimi
                      </label>
                      <select
                        value={params.steelType || 's420_nervurlu'}
                        onChange={(e) => changeReinforcementType(e.target.value as NonNullable<ProjectParams['steelType']>)}
                        className="w-full min-h-9 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="s420_nervurlu">S420 / B450C Nervürlü İnşaat Demiri (Q8-Q32 Standart)</option>
                        <option value="b500c_nervurlu">B500C / S500 Yüksek Süneklikli Deprem Çeliği</option>
                        <option value="hasir_celik">Q Tipi Çelik Hasır Mesh Donatısı (B500A)</option>
                        <option value="epoxy_coated">Epoksi Kaplamalı Korozyon Korumalı Donatı</option>
                        <option value="stainless">316L Paslanmaz Çelik İnşaat Donatısı</option>
                        <option value="st37_flat">ST37 / S235 Yapısal Çelik Profil &amp; Karkas</option>
                        <option value="custom">Özel Çelik Malzemesi Tanımla...</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                        Demir Malzeme Birim Fiyatı (₺/Ton)
                      </label>
                      <input
                        type="number"
                        value={params.priceSteel ?? 36200}
                        onChange={(e) => updateParam('priceSteel', Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                      />
                    </div>
                  </div>

                  {params.steelType === 'custom' && (
                    <div className="pt-1">
                      <label className="block text-[10px] font-bold text-indigo-700 uppercase mb-0.5">
                        Özel Çelik / Donatı Malzemesi İsmi:
                      </label>
                      <input
                        type="text"
                        value={params.customSteelTypeName || ''}
                        onChange={(e) => updateParam('customSteelTypeName', e.target.value)}
                        placeholder="Örn: S500-B Galvaniz Kaplamalı Deprem Donatısı (Ø12-Ø28)"
                        className="w-full px-2.5 py-1.5 border border-indigo-400 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-950 focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                {!params.useTotalLaborPrice && (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                      Demir İşçiliği & Montaj (₺/Ton)
                    </label>
                    <input
                      type="number"
                      value={params.priceSteelLabor ?? 4800}
                      onChange={(e) => updateParam('priceSteelLabor', Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                    />
                    <span className="text-[9px] text-slate-400 mt-0.5 block">Usta Ekibi: 4.500 - 5.500 ₺/Ton</span>
                  </div>
                )}

                {!params.useTotalLaborPrice && (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                      Kalıp & Döküm İşçiliği (₺/m²)
                    </label>
                    <input
                      type="number"
                      value={params.priceFormworkLabor ?? 1100}
                      onChange={(e) => updateParam('priceFormworkLabor', Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                    />
                    <span className="text-[9px] text-slate-400 mt-0.5 block">Kalıp & İskele: 950 - 1.300 ₺/m²</span>
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Tuğla / Bims Malzeme (₺/m²)
                  </label>
                  <input
                    type="number"
                    value={params.priceBrickMaterial ?? 240}
                    onChange={(e) => updateParam('priceBrickMaterial', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">13.5'luk Tuğla & Harç: 220 - 280 ₺</span>
                </div>

                {!params.useTotalLaborPrice && (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                      Tuğla Duvar Örme İşçiliği (₺/m²)
                    </label>
                    <input
                      type="number"
                      value={params.priceBrickLabor ?? 420}
                      onChange={(e) => updateParam('priceBrickLabor', Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                    />
                    <span className="text-[9px] text-slate-400 mt-0.5 block">Duvarcı Ustası: 380 - 480 ₺/m²</span>
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Temel Kazı & Hafriyat (₺/m³)
                  </label>
                  <input
                    type="number"
                    value={params.priceExcavation ?? 320}
                    onChange={(e) => updateParam('priceExcavation', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Ekskavatör + Nakliye: 280 - 380 ₺</span>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Genel Şantiye Maliyet Çarpanı
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    value={params.costMultiplier ?? 1.0}
                    onChange={(e) => updateParam('costMultiplier', Math.max(0.1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Bölgesel katsayı (Varsayılan 1.00)</span>
                </div>
              </div>
            )}

            {activeSettingsTab === 'ince' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Sıhhi Tesisat (₺/Daire)
                  </label>
                  <input
                    type="number"
                    value={params.pricePlumbing ?? 75000}
                    onChange={(e) => updateParam('pricePlumbing', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Elektrik Tesisatı (₺/Daire)
                  </label>
                  <input
                    type="number"
                    value={params.priceElectric ?? 60000}
                    onChange={(e) => updateParam('priceElectric', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Isıcamlı PVC Doğrama (₺/m²)
                  </label>
                  <input
                    type="number"
                    value={params.pricePvc ?? 4800}
                    onChange={(e) => updateParam('pricePvc', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Seramik & Fayans (₺/m²)
                  </label>
                  <input
                    type="number"
                    value={params.priceTiles ?? 850}
                    onChange={(e) => updateParam('priceTiles', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Mutfak Dolabı & Tezgah (₺/Daire)
                  </label>
                  <input
                    type="number"
                    value={params.priceKitchen ?? 135000}
                    onChange={(e) => updateParam('priceKitchen', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    İç Kapı Setleri (₺/Daire)
                  </label>
                  <input
                    type="number"
                    value={params.priceDoors ?? 85000}
                    onChange={(e) => updateParam('priceDoors', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Alçı Sıva & Boya (₺/m²)
                  </label>
                  <input
                    type="number"
                    value={params.pricePaintPlaster ?? 520}
                    onChange={(e) => updateParam('pricePaintPlaster', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>
            )}

            {activeSettingsTab === 'tesisat' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Asansör Sistemi (₺/Adet)
                  </label>
                  <input
                    type="number"
                    value={params.costElevator ?? 350000}
                    onChange={(e) => updateParam('costElevator', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Doğalgaz Kolon Tesisatı (₺/Daire)
                  </label>
                  <input
                    type="number"
                    value={params.priceGas ?? 65000}
                    onChange={(e) => updateParam('priceGas', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Akıllı Ev Otomasyonu (₺/Daire)
                  </label>
                  <input
                    type="number"
                    value={params.priceSmartHome ?? 15000}
                    onChange={(e) => updateParam('priceSmartHome', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Görüntülü Diafon Merkezi (₺)
                  </label>
                  <input
                    type="number"
                    value={params.costIntercom ?? 50000}
                    onChange={(e) => updateParam('costIntercom', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>
            )}

            {activeSettingsTab === 'resmi' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Belediye Ruhsat & Projeler (₺/m²)
                  </label>
                  <input
                    type="number"
                    value={params.priceProjectPermit ?? 580}
                    onChange={(e) => updateParam('priceProjectPermit', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    SGK Asgari İşçilik (₺/m²)
                  </label>
                  <input
                    type="number"
                    value={params.priceSgk ?? 460}
                    onChange={(e) => updateParam('priceSgk', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Noter & Sözleşmeler (₺/Proje)
                  </label>
                  <input
                    type="number"
                    value={params.costNotaryContract ?? 40000}
                    onChange={(e) => updateParam('costNotaryContract', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Şirket & Şantiye Kuruluşu (₺/Proje)
                  </label>
                  <input
                    type="number"
                    value={params.costCompany ?? 50000}
                    onChange={(e) => updateParam('costCompany', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>
            )}

            {activeSettingsTab === 'ortak' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Ortak Gider Açıklaması / Başlığı
                  </label>
                  <input
                    type="text"
                    placeholder="Örn: Yıkım, Enkaz Kaldırma, Zemin Etüdü"
                    value={params.manualEqualExtraCostLabel || ''}
                    onChange={(e) => updateParam('manualEqualExtraCostLabel', e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold focus:outline-none focus:border-indigo-600"
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Bu başlık sözleşme ve teklif sayfalarında gösterilecektir.</span>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                    Toplam Ekstra Ortak Gider Tutarı (₺)
                  </label>
                  <input
                    type="number"
                    value={params.manualEqualExtraCost || 0}
                    onChange={(e) => updateParam('manualEqualExtraCost', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                  />
                  <span className="text-[9px] text-slate-400 mt-0.5 block">Tüm maliklere (müteahhit hariç arsa sahiplerine) eşit dağıtılır.</span>
                </div>
              </div>
            )}

            {activeSettingsTab === 'guvence' && (
              <div className="space-y-6">
                {/* 1. Zemin ve Temel Güvencesi */}
                <div className="p-4 rounded-xl border border-rose-100 bg-rose-50/20 space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-rose-100">
                    <span className="text-sm font-extrabold text-rose-950">🌍 Zemin Sınıfı & Ekstra Temel Güçlendirme Önlemleri</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                        Zemin Grubu / Sınıfı
                      </label>
                      <select
                        value={params.soilType || 'solid'}
                        onChange={(e) => updateParam('soilType', e.target.value as any)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold focus:outline-none focus:border-indigo-600 bg-white"
                      >
                        <option value="solid">Sağlam Zemin (Kaya, Sert Kil - İlave Maliyetsiz)</option>
                        <option value="medium">Orta Sert Zemin (Demir & Beton %5 Artışlı)</option>
                        <option value="weak">Zayıf Zemin (Alüvyon/Yumuşak Kil - Demir & Beton %15 Artışlı)</option>
                      </select>
                      <span className="text-[9px] text-slate-400 mt-1 block">Zemin taşıma gücüne göre betonarme kesitleri otomatik büyütülür.</span>
                    </div>

                    <div className="flex flex-col justify-center">
                      <div className="flex items-center gap-2 py-2">
                        <input
                          type="checkbox"
                          id="hasSoilImprovement"
                          checked={!!params.hasSoilImprovement}
                          disabled={params.soilType === 'solid'}
                          onChange={(e) => updateParam('hasSoilImprovement', e.target.checked)}
                          className="h-4 w-4 text-rose-600 focus:ring-rose-500 border-gray-300 rounded"
                        />
                        <label htmlFor="hasSoilImprovement" className="text-xs font-bold text-slate-700 cursor-pointer">
                          Zemin İyileştirme Uygulansın
                        </label>
                      </div>
                      <span className="text-[9px] text-slate-400 block">Zayıf/Orta zeminlerde kazık veya enjeksiyon zorunluluğu için emniyet payı.</span>
                    </div>

                    {params.hasSoilImprovement && params.soilType !== 'solid' && (
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                          İyileştirme / Kazık Yöntemi
                        </label>
                        <select
                          value={params.soilImprovementType || 'none'}
                          onChange={(e) => updateParam('soilImprovementType', e.target.value as any)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold focus:outline-none focus:border-indigo-600 bg-white"
                        >
                          <option value="none">Seçilmedi (0 ₺)</option>
                          <option value="jet_grouting">Jet Grouting (Çimento Enjeksiyonu)</option>
                          <option value="bored_pile">Fore Kazık Sistemi (Raft Öncesi)</option>
                          <option value="anchorage">Ankrajlı İksa / İstinat Çeperi</option>
                        </select>
                      </div>
                    )}

                    {params.hasSoilImprovement && params.soilType !== 'solid' && (
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                          Metrekare Birim Maliyeti (₺/Taban m²)
                        </label>
                        <input
                          type="number"
                          value={params.soilImprovementCostPerBaseM2 ?? 1800}
                          onChange={(e) => updateParam('soilImprovementCostPerBaseM2', Math.max(0, Number(e.target.value) || 0))}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                        />
                        <span className="text-[9px] text-slate-400 mt-1 block">Taban oturum alanına göre hesaplanır.</span>
                      </div>
                    )}

                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                        Beklenmedik Zemin/Kazı Ek Gideri (₺ Sabit)
                      </label>
                      <input
                        type="number"
                        value={params.soilImprovementFixedCost ?? 0}
                        onChange={(e) => updateParam('soilImprovementFixedCost', Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold font-mono focus:outline-none focus:border-indigo-600"
                      />
                      <span className="text-[9px] text-slate-400 mt-1 block">Kaya kırıcı (hidrolik çekiç) kiralama, zor nakliye vb. ek giderler.</span>
                    </div>
                  </div>
                </div>

                {/* 2. Enflasyon ve Risk Rezervi */}
                <div className="p-4 rounded-xl border border-amber-100 bg-amber-50/20 space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-amber-100">
                    <span className="text-sm font-extrabold text-amber-950">📈 Enflasyon, Malzeme Artışı & Risk Güvence Havuzu</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 py-2">
                        <input
                          type="checkbox"
                          id="hasInflationBuffer"
                          checked={!!params.hasInflationBuffer}
                          onChange={(e) => updateParam('hasInflationBuffer', e.target.checked)}
                          className="h-4 w-4 text-amber-600 focus:ring-amber-500 border-gray-300 rounded"
                        />
                        <label htmlFor="hasInflationBuffer" className="text-xs font-bold text-slate-700 cursor-pointer">
                          Fiyat İstikrar Sigortası / Enflasyon Risk Payı Ekle
                        </label>
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        Yapım süresi boyunca oluşabilecek beklenmedik demir, beton ve işçilik fiyat artışlarına karşı maliyeti sigortalayan emniyet payıdır. Projenin genel bütçesine eklenebilir veya devre dışı bırakılabilir.
                      </p>
                    </div>

                    {params.hasInflationBuffer && (
                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <label className="block text-[10px] font-bold text-slate-600 uppercase">
                            Risk Payı Oranı (%)
                          </label>
                          <span className="text-xs font-extrabold text-amber-700 font-mono">%{params.inflationBufferRate ?? 15}</span>
                        </div>
                        <input
                          type="range"
                          min="5"
                          max="50"
                          step="5"
                          value={params.inflationBufferRate ?? 15}
                          onChange={(e) => updateParam('inflationBufferRate', Number(e.target.value))}
                          className="w-full accent-amber-600"
                        />
                        <div className="flex justify-between text-[9px] text-slate-400 mt-1">
                          <span>%5 (Minimum Risk)</span>
                          <span>%15 (Dengeli Piyasa)</span>
                          <span>%50 (Yüksek Enflasyon)</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. CANLI PİYASA GİRDİLERİ & BÜTÇE SAPMA SİMÜLATÖRÜ */}
      <div className="w-full">
        {/* Bütçe & Enflasyon Simülatörü */}
        <div
          className={`p-5 rounded-2xl border shadow-xs transition-colors flex flex-col justify-between ${cardSurface}`}
        >
          {/* Header & Toggle Button */}
          <div className={`flex flex-wrap items-center justify-between gap-3 pb-3 border-b ${dividerBorder}`}>
            <button
              type="button"
              aria-expanded={isSimulatorOpen}
              onClick={() => setIsSimulatorOpen(!isSimulatorOpen)}
              className="flex items-center gap-2.5 text-left cursor-pointer group select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
            >
              <div className="p-2 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <TrendingUp className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className={`text-sm font-bold group-hover:text-indigo-500 transition-colors ${headingText}`}>
                  Bütçe &amp; Sapma Simülatörü
                </h3>
                <span className={`text-[11px] block font-medium ${mutedText}`}>
                  {isSimulatorOpen ? 'Fiyat risk simülasyonu açık' : 'Kapalı · Tıklayarak açın'}
                </span>
              </div>
            </button>

            <div className="flex items-center gap-2.5">
              {(() => {
                const deltaRate = (simFx * 0.2 + simMat * 0.55 + simLab * 0.25) / 100;
                const hasDeviation = simFx > 0 || simMat > 0 || simLab > 0;
                return (
                  <span
                    className={`text-xs font-mono tabular-nums font-bold ${
                      hasDeviation
                        ? isDark
                          ? 'text-rose-400'
                          : 'text-rose-700'
                        : mutedText
                    }`}
                  >
                    {hasDeviation ? `+${(deltaRate * 100).toFixed(1)}% Sapma` : '%0 Standart'}
                  </span>
                );
              })()}
              <button
                type="button"
                aria-expanded={isSimulatorOpen}
                aria-label={isSimulatorOpen ? 'Bütçe simülatörünü daralt' : 'Bütçe simülatörünü genişlet'}
                onClick={() => setIsSimulatorOpen(!isSimulatorOpen)}
                className={`min-h-9 min-w-9 flex items-center justify-center rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  isDark
                    ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {isSimulatorOpen ? (
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {isSimulatorOpen ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4 animate-fade-in">
              <div className="lg:col-span-7 space-y-3.5">
                <p className={`text-xs leading-relaxed ${mutedText}`}>
                  Döviz, malzeme veya işçilik fiyatlarındaki olası artışların projenize etkisini test edin.
                </p>

                {/* Hızlı Senaryo Butonları */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-xs font-semibold mr-1 ${mutedText}`}>Ön Tanım:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSimFx(0);
                      setSimMat(0);
                      setSimLab(0);
                    }}
                    className={`min-h-9 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      isDark
                        ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                    }`}
                  >
                    Sıfırla (%0)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimFx(5);
                      setSimMat(5);
                      setSimLab(5);
                    }}
                    className="min-h-9 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    +%5
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimFx(15);
                      setSimMat(15);
                      setSimLab(15);
                    }}
                    className="min-h-9 px-3 py-1.5 text-xs font-semibold rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-900 border border-orange-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                  >
                    +%15
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimFx(30);
                      setSimMat(35);
                      setSimLab(25);
                    }}
                    className="min-h-9 px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    +%30 Enflasyon
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label htmlFor="sim-input-fx" className={`block text-xs font-semibold mb-1 ${bodyText}`}>
                      Döviz Artışı (%)
                    </label>
                    <input
                      id="sim-input-fx"
                      type="number"
                      min="0"
                      max="500"
                      value={simFx}
                      onChange={(e) => setSimFx(Math.max(0, Number(e.target.value) || 0))}
                      className={`w-full min-h-10 px-3 py-2 border rounded-lg text-xs font-bold font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500 ${inputSurface}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="sim-input-mat" className={`block text-xs font-semibold mb-1 ${bodyText}`}>
                      Malzeme Artışı (%)
                    </label>
                    <input
                      id="sim-input-mat"
                      type="number"
                      min="0"
                      max="500"
                      value={simMat}
                      onChange={(e) => setSimMat(Math.max(0, Number(e.target.value) || 0))}
                      className={`w-full min-h-10 px-3 py-2 border rounded-lg text-xs font-bold font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500 ${inputSurface}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="sim-input-lab" className={`block text-xs font-semibold mb-1 ${bodyText}`}>
                      İşçilik Artışı (%)
                    </label>
                    <input
                      id="sim-input-lab"
                      type="number"
                      min="0"
                      max="500"
                      value={simLab}
                      onChange={(e) => setSimLab(Math.max(0, Number(e.target.value) || 0))}
                      className={`w-full min-h-10 px-3 py-2 border rounded-lg text-xs font-bold font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500 ${inputSurface}`}
                    />
                  </div>
                </div>
              </div>

              {/* Simulation Output */}
              <div className={`lg:col-span-5 p-4 rounded-xl border flex flex-col justify-center space-y-2.5 ${subSurface}`}>
                {(() => {
                  const deltaRate = (simFx * 0.2 + simMat * 0.55 + simLab * 0.25) / 100;
                  const newSimTotal = totalSum * (1 + deltaRate);
                  const diffVal = newSimTotal - totalSum;
                  return (
                    <>
                      <div className={`flex justify-between items-center text-xs ${mutedText}`}>
                        <span>Ağırlıklı Sapma Oranı</span>
                        <span className={`font-bold font-mono tabular-nums ${isDark ? 'text-rose-400' : 'text-rose-700'}`}>
                          +{(deltaRate * 100).toFixed(2)}%
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-sm">
                        <span className={`font-semibold ${bodyText}`}>Yeni Tahmini Bütçe</span>
                        <span className={`font-bold font-mono tabular-nums ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                          {sym}{(newSimTotal * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                        </span>
                      </div>
                      <div className={`flex justify-between items-center text-xs pt-2 border-t ${dividerBorder} ${mutedText}`}>
                        <span>Öngörülen Risk Farkı</span>
                        <span className={`font-bold font-mono tabular-nums ${isDark ? 'text-rose-400' : 'text-rose-700'}`}>
                          +{sym}{(diffVal * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          ) : (
            <div className={`pt-3 flex items-center justify-between gap-3 text-xs ${mutedText}`}>
              <span>Döviz, malzeme ve işçilik artış senaryolarını test etmek için açın.</span>
              <button
                type="button"
                onClick={() => setIsSimulatorOpen(true)}
                className={`min-h-9 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  isDark ? 'text-indigo-300 hover:bg-slate-800' : 'text-indigo-700 hover:bg-indigo-50'
                }`}
              >
                Simülatörü Aç
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4. D3 GRAFİK KIRILIMI (DONUT & STACKED BAR) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Grafik Alanı */}
        <div className={`lg:col-span-7 p-5 rounded-2xl border shadow-xs flex flex-col ${cardSurface}`}>
          <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 mb-3 ${dividerBorder}`}>
            <div>
              <h3 className={`text-sm font-bold flex items-center gap-2 ${headingText}`}>
                <Layers className="w-4 h-4 text-indigo-500" aria-hidden="true" />
                İmalat Gruplarına Göre Maliyet Dağılımı
              </h3>
              <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                Dilimlerin veya grup satırlarının üzerine tıklayarak ilgili imalat grubunun metraj cetvelini filtreleyebilirsiniz.
              </p>
            </div>

            {/* Toggle chart type */}
            <div className={`flex items-center gap-1 p-1 rounded-xl border self-start sm:self-auto ${segmentedBg}`} role="group" aria-label="Grafik türü">
              <button
                type="button"
                aria-pressed={activeChart === 'donut'}
                onClick={() => setActiveChart('donut')}
                className={`min-h-8 px-2.5 py-1 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  activeChart === 'donut' ? segmentedActive : segmentedInactive
                }`}
              >
                İmalat Kırılımı
              </button>
              <button
                type="button"
                aria-pressed={activeChart === 'stacked'}
                onClick={() => setActiveChart('stacked')}
                className={`min-h-8 px-2.5 py-1 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  activeChart === 'stacked' ? segmentedActive : segmentedInactive
                }`}
              >
                Malzeme / İşçilik
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-6 py-2 min-h-[300px]">
            {/* SVG Container */}
            <div className="relative w-64 shrink-0 flex flex-col items-center justify-center">
              <div className="relative w-64 h-64 flex items-center justify-center">
                <svg
                  ref={activeChart === 'donut' ? donutSvgRef : stackedSvgRef}
                  className="w-full h-full"
                  role="img"
                  aria-label={activeChart === 'donut' ? 'İmalat grupları maliyet dağılım grafiği' : 'Malzeme ve işçilik yığılmış çubuk grafiği'}
                />

                {/* Dynamic Center Tooltip for Donut */}
                {activeChart === 'donut' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-6">
                    {hoveredData ? (
                      <>
                        <span className={`text-[11px] font-semibold line-clamp-1 ${mutedText}`}>{hoveredData.label}</span>
                        <span className={`text-sm font-bold font-mono tabular-nums tracking-tight mt-0.5 ${headingText}`}>
                          {sym}
                          {hoveredData.value.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                        </span>
                        <span className={`text-xs font-semibold font-mono tabular-nums mt-0.5 ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                          %{hoveredData.percent.toFixed(1)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className={`text-[10px] font-semibold uppercase tracking-wider ${mutedText}`}>Toplam Bütçe</span>
                        <span className={`text-base font-bold tracking-tight mt-1 font-mono tabular-nums ${headingText}`}>
                          {sym}
                          {(totalSum * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                        </span>
                        <span className={`text-[10px] font-semibold mt-0.5 ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`}>%100 İmalat Payı</span>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Dynamic Hover Readout for Stacked Chart */}
              {activeChart === 'stacked' && (
                <div className={`mt-2 w-full px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${subSurface}`}>
                  {hoveredData ? (
                    <>
                      <span className="font-semibold truncate">{hoveredData.label}</span>
                      <span className="font-mono tabular-nums font-bold shrink-0">
                        {sym}{hoveredData.value.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} (%{hoveredData.percent.toFixed(1)})
                      </span>
                    </>
                  ) : (
                    <>
                      <span className={`flex items-center gap-1.5 ${mutedText}`}>
                        <span className="w-2.5 h-2.5 rounded-xs bg-blue-500 inline-block" /> Malzeme
                      </span>
                      <span className={`flex items-center gap-1.5 ${mutedText}`}>
                        <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" /> İşçilik
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Legend / Category Quick Select */}
            <div className="flex-1 w-full flex flex-col gap-2">
              {costGroups.map((group) => {
                const percent = totalSum > 0 ? (group.total / totalSum) * 100 : 0;
                const isSelected = filterCategory === group.key;
                return (
                  <button
                    key={group.key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setFilterCategory(isSelected ? 'all' : group.key)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer text-xs flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      isSelected
                        ? isDark
                          ? 'border-indigo-500 bg-indigo-950/50'
                          : 'border-indigo-500 bg-indigo-50/70'
                        : isDark
                        ? 'border-slate-700 hover:border-slate-600 bg-slate-800/60'
                        : 'border-slate-200/80 hover:border-slate-300 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: group.color }} aria-hidden="true" />
                      <div className="min-w-0">
                        <span className={`font-semibold block text-xs truncate ${headingText}`}>{group.name}</span>
                        <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                          Malzeme %{group.total > 0 ? Math.round((group.material / group.total) * 100) : 0} · İşçilik %
                          {group.total > 0 ? Math.round((group.labor / group.total) * 100) : 0}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className={`font-bold block font-mono tabular-nums text-xs ${headingText}`}>
                        {sym}
                        {(group.total * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                      </span>
                      <span className={`text-[11px] font-semibold font-mono tabular-nums ${mutedText}`}>%{percent.toFixed(1)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sağ Taraf: Malzeme vs İşçilik Detay Kırılımı */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className={`p-5 rounded-2xl border shadow-xs flex-1 flex flex-col justify-between ${cardSurface}`}>
            <div>
              <h3 className={`text-sm font-bold flex items-center gap-2 border-b pb-3 mb-3.5 ${dividerBorder} ${headingText}`}>
                <Briefcase className="w-4 h-4 text-indigo-500" aria-hidden="true" />
                İşçilik vs Malzeme Şantiye Dengesi
              </h3>

              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl">
                  <span className="text-[10px] font-bold text-blue-900 uppercase block">Toplam Malzeme Gideri</span>
                  <span className="text-sm font-black text-blue-950 font-mono mt-0.5 block">
                    {sym}{(totalMaterial * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                  </span>
                  <span className="text-[10px] font-bold text-blue-600 mt-0.5 block">
                    %{totalSum > 0 ? ((totalMaterial / totalSum) * 100).toFixed(1) : 0} Pay
                  </span>
                </div>

                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                  <span className="text-[10px] font-bold text-emerald-900 uppercase block">Toplam İşçilik Gideri</span>
                  <span className="text-sm font-black text-emerald-950 font-mono mt-0.5 block">
                    {sym}{(totalLabor * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                  </span>
                  <span className="text-[10px] font-bold text-emerald-600 mt-0.5 block">
                    %{totalSum > 0 ? ((totalLabor / totalSum) * 100).toFixed(1) : 0} Pay
                  </span>
                </div>
              </div>

              {/* Progress Bars for Labor Categories */}
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-600 font-medium">Kaba İnşaat (Kalıp, Demir, Tuğla Ekipleri)</span>
                    <span className="font-bold text-slate-800 font-mono">
                      {sym}{(roughLabor * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-indigo-600 h-full rounded-full transition-all"
                      style={{ width: `${totalLabor > 0 ? (roughLabor / totalLabor) * 100 : 0}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-600 font-medium">İnce İşçilik (Sıva, Boya, Seramik, PVC)</span>
                    <span className="font-bold text-slate-800 font-mono">
                      {sym}{(fineLabor * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-emerald-500 h-full rounded-full transition-all"
                      style={{ width: `${totalLabor > 0 ? (fineLabor / totalLabor) * 100 : 0}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-600 font-medium">
                      {commonLabor > 0 ? 'Tesisat, Montaj, SGK & Risk İşçilik' : 'Tesisat, Montaj & SGK İşçilik'}
                    </span>
                    <span className="font-bold text-slate-800 font-mono">
                      {sym}{((systemsLabor + officialLabor + commonLabor) * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-amber-500 h-full rounded-full transition-all"
                      style={{ width: `${totalLabor > 0 ? ((systemsLabor + officialLabor + commonLabor) / totalLabor) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-600 mt-4 flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 text-indigo-600 mt-0.5" />
              <span>
                <strong>Rayiç Uyumluluğu:</strong> Hesaplamalar 2026 ÇŞİDB analiz formatına, SGK asgari işçilik oranlarına ve güncel piyasa malzeme girdi fiyatlarına göre modellenmiştir.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 5. CANLI EMTİA VE NESNE ARAMA MOTORU */}
      <div className={`p-5 rounded-2xl border shadow-xs space-y-4 ${cardSurface}`}>
        <div className={`flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b ${dividerBorder}`}>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-xs shrink-0">
              <Search className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className={`text-sm font-bold ${headingText}`}>
                Emtia, Kalem ve Malzeme Arama
              </h3>
              <p className={`text-xs mt-0.5 ${mutedText}`}>
                Aramak istediğiniz kalemi (beton, demir, tuğla, kalıp, boya, pvc, mutfak, asansör, sgk vb.) yazın veya hızlı filtreleri kullanın; kart üzerinden güncel birim fiyatı kalıcı olarak girebilirsiniz.
              </p>
            </div>
          </div>

          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-h-9 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors cursor-pointer self-start md:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Aramayı Temizle</span>
            </button>
          )}
        </div>

        {/* Search input & tags */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              id="input-commodity-search"
              aria-label="Emtia, malzeme veya işçilik kalemi ara"
              placeholder="Emtia veya nesne adı yazın (Örn: Beton, Demir, Tuğla, Kalıp, Asansör, PVC, Mutfak, SGK...)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`w-full min-h-10 text-xs font-medium pl-10 pr-10 py-2.5 border focus:border-indigo-500 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition-colors ${inputSurface}`}
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Aramayı temizle"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`text-xs font-semibold flex items-center gap-1 mr-1 ${mutedText}`}>
              <Tag className="w-3.5 h-3.5" aria-hidden="true" />
              Hızlı Seç:
            </span>
            {[
              'Beton',
              'Demir',
              'Tuğla',
              'Kalıp',
              'Hafriyat',
              'Asansör',
              'PVC',
              'Mutfak',
              'Kapı',
              'Seramik',
              'Elektrik',
              'Doğalgaz',
              'SGK',
              'Ruhsat',
            ].map((tag) => {
              const isTagActive = searchQuery.toLowerCase() === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={isTagActive}
                  onClick={() => setSearchQuery(isTagActive ? '' : tag)}
                  className={`min-h-8 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    isTagActive
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                      : 'bg-white hover:bg-indigo-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Search Value Spotlight Cards */}
        {searchQuery.trim().length > 0 && (
          <div className="space-y-3 pt-2">
            <div
              className={`flex items-center justify-between rounded-xl px-3.5 py-2 border ${
                isDark
                  ? 'bg-indigo-950/40 border-indigo-800/80'
                  : 'bg-indigo-50/70 border-indigo-200'
              }`}
            >
              <span className={`text-xs font-bold flex items-center gap-2 ${isDark ? 'text-indigo-200' : 'text-indigo-950'}`}>
                <Sparkles className={`w-4 h-4 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} aria-hidden="true" />
                <span>
                  "{searchQuery}" için <strong>{filteredItems.length}</strong> kalem bulundu
                </span>
              </span>
              <span className={`text-xs font-bold font-mono tabular-nums ${isDark ? 'text-indigo-200' : 'text-indigo-900'}`}>
                Toplam Tutar:{' '}
                <span className={`text-sm font-black ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                  {sym}
                  {(filteredItems.reduce((sum, item) => sum + item.total, 0) * rate).toLocaleString('tr-TR', {
                    maximumFractionDigits: 0,
                  })}
                </span>
              </span>
            </div>

            {filteredItems.length === 0 ? (
              <div
                className={`p-6 text-center rounded-xl border text-xs ${
                  isDark
                    ? 'bg-slate-800/60 border-slate-700 text-slate-400'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                "{searchQuery}" ile eşleşen bir malzeme veya işçilik kalemi bulunamadı.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredItems.map((item) => {
                  const sharePercent = totalSum > 0 ? (item.total / totalSum) * 100 : 0;
                  const priceSpec = getCommodityPriceSpec(item.id);
                  const canEditPrice = Boolean(priceSpec && onChangeParams);
                  const isEditing = editingCardId === item.id;
                  const currentBasePrice = priceSpec ? getCurrentBasePriceForItem(item.id, params, results) : 0;
                  const savedCompanyPrice = priceSpec
                    ? getSavedCompanyPriceForItem(item.id, companyProfile, params)
                    : null;
                  const isCompanyPriceSynced =
                    savedCompanyPrice !== null && Math.abs(savedCompanyPrice.amount - currentBasePrice) < 0.01;
                  const hasCustomOrSavedOverride = Boolean(
                    priceSpec &&
                      (savedCompanyPrice !== null || Math.abs(currentBasePrice - priceSpec.defaultValue) > 0.01)
                  );

                  const cardFactors = {
                    kabaFactor: activeKabaTypeMult * multiplier,
                    inceFactor: activeInceTypeMult * multiplier,
                    multiplier,
                  };
                  const parsedDraft = isEditing ? parsePriceInput(editingPriceDraft) : null;
                  const previewEffectiveUnitPrice =
                    isEditing && priceSpec && parsedDraft !== null
                      ? computeEffectiveUnitPriceFromBase(priceSpec, parsedDraft, cardFactors)
                      : item.unitPrice;
                  const previewTotal =
                    isEditing && parsedDraft !== null
                      ? Math.round(previewEffectiveUnitPrice * item.quantity * 100) / 100
                      : item.total;
                  const hasFactorEffect = Boolean(
                    priceSpec &&
                      parsedDraft !== null &&
                      Math.abs(previewEffectiveUnitPrice - parsedDraft) > 0.01
                  );

                  return (
                    <div
                      key={item.id}
                      className={`p-4 rounded-2xl border-2 shadow-xs transition-all space-y-2.5 ${
                        isEditing
                          ? isDark
                            ? 'bg-slate-900 border-indigo-500 ring-2 ring-indigo-500/20'
                            : 'bg-white border-indigo-600 ring-2 ring-indigo-500/15'
                          : isDark
                          ? 'bg-slate-900 border-slate-700 hover:border-indigo-500'
                          : 'bg-white border-indigo-200 hover:border-indigo-600'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 mb-1">
                            <span
                              className={`text-[9px] px-2 py-0.5 rounded-full border ${getCategoryBadgeClass(
                                item.category
                              )} font-bold`}
                            >
                              {getCategoryName(item.category)}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400 font-bold">{item.id.toUpperCase()}</span>
                          </div>
                          <h4 className={`text-xs font-bold leading-tight ${headingText}`}>{item.name}</h4>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 tabular-nums ${
                            isDark ? 'text-indigo-300 bg-indigo-950/70' : 'text-indigo-700 bg-indigo-50'
                          }`}
                        >
                          %{sharePercent.toFixed(1)} Pay
                        </span>
                      </div>

                      <div className="p-3 bg-slate-900 text-white rounded-xl shadow-xs">
                        <span className="text-[9px] font-bold tracking-wider text-slate-400 uppercase block">
                          {isEditing && parsedDraft !== null ? 'Yeni Toplam Gider Tutarı (Önizleme)' : 'Toplam Gider Tutarı'}
                        </span>
                        <div className="text-base font-black text-amber-400 font-mono tabular-nums mt-0.5">
                          {sym}{(previewTotal * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                        </div>
                      </div>

                      {isEditing && priceSpec ? (
                        <div
                          className={`p-3 rounded-xl border space-y-2.5 ${
                            isDark
                              ? 'bg-slate-800/80 border-slate-700'
                              : 'bg-indigo-50/40 border-indigo-200/80'
                          }`}
                        >
                          <div className="space-y-1">
                            <label
                              htmlFor={`commodity-price-input-${item.id}`}
                              className={`block text-[11px] font-semibold ${isDark ? 'text-slate-200' : 'text-slate-700'}`}
                            >
                              {priceSpec.commercialRatio !== undefined
                                ? 'Konut Baz Birim Fiyatı (₺)'
                                : `Güncel Birim Fiyat (₺ / ${item.unit})`}
                            </label>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                                ₺
                              </span>
                              <input
                                id={`commodity-price-input-${item.id}`}
                                type="text"
                                inputMode="decimal"
                                autoFocus
                                value={editingPriceDraft}
                                onChange={(e) => {
                                  setEditingPriceDraft(e.target.value);
                                  if (editingError) setEditingError(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveCardPrice(item.id);
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    cancelEditingCard();
                                  }
                                }}
                                placeholder={String(currentBasePrice)}
                                className={`w-full min-h-9 pl-7 pr-3 py-1.5 text-xs font-bold font-mono tabular-nums rounded-lg border outline-none focus:ring-2 focus:ring-indigo-500 ${
                                  isDark
                                    ? 'bg-slate-950 border-slate-600 text-white focus:border-indigo-400'
                                    : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-600'
                                }`}
                              />
                            </div>
                            {priceSpec.note && (
                              <p className={`text-[10px] leading-snug ${mutedText}`}>{priceSpec.note}</p>
                            )}
                            {hasFactorEffect && (
                              <p className={`text-[10px] font-mono tabular-nums ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                                Katsayı sonrası etkin birim: ₺{previewEffectiveUnitPrice.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} / {item.unit}
                              </p>
                            )}
                            {currency === 'USD' && (
                              <p className={`text-[10px] ${mutedText}`}>
                                Fiyat TL cinsinden kaydedilir, USD görünümü güncel kurla çevrilir.
                              </p>
                            )}
                            {editingError && (
                              <p className="text-[11px] font-semibold text-rose-600" role="alert">
                                {editingError}
                              </p>
                            )}
                          </div>

                          {priceSpec.companyPriceKey ? (
                            <label
                              className={`flex items-start gap-2 text-[11px] cursor-pointer select-none ${
                                isDark ? 'text-slate-300' : 'text-slate-700'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={saveToCompanyCatalog}
                                onChange={(e) => setSaveToCompanyCatalog(e.target.checked)}
                                className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                              />
                              <span className="leading-snug">
                                Kalıcı firma fiyatı olarak kaydet <span className={mutedText}>(yeni projelerde otomatik gelir)</span>
                              </span>
                            </label>
                          ) : (
                            <p className={`text-[10px] ${mutedText}`}>
                              Bu proje için kalıcı olarak kaydedilir.
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <button
                              type="button"
                              onClick={() => handleSaveCardPrice(item.id)}
                              className="min-h-8 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{saveToCompanyCatalog && priceSpec.companyPriceKey ? 'Kalıcı Kaydet' : 'Kaydet'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditingCard}
                              className={`min-h-8 inline-flex items-center justify-center px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 ${
                                isDark
                                  ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              İptal
                            </button>
                            {hasCustomOrSavedOverride && (
                              <button
                                type="button"
                                onClick={() => handleResetCardPrice(item.id)}
                                title="Sistem varsayılan fiyatına dön ve kalıcı kaydı temizle"
                                className={`min-h-8 ml-auto inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                                  isDark
                                    ? 'text-amber-300 hover:bg-amber-950/60'
                                    : 'text-amber-700 hover:bg-amber-50'
                                }`}
                              >
                                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                <span>Varsayılan</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            <div
                              className={`p-2 rounded-lg border ${
                                isDark
                                  ? 'bg-slate-800/80 border-slate-700'
                                  : 'bg-slate-50 border-slate-200/80'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className={`text-[10px] ${mutedText}`}>Birim Fiyat:</span>
                                {canEditPrice && (
                                  <button
                                    type="button"
                                    onClick={() => startEditingCard(item.id)}
                                    aria-label={`${item.name} birim fiyatını düzenle`}
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                                      isDark
                                        ? 'text-indigo-300 hover:bg-indigo-950/70'
                                        : 'text-indigo-600 hover:bg-indigo-100/80'
                                    }`}
                                  >
                                    <Pencil className="w-2.5 h-2.5" aria-hidden="true" />
                                    <span>Düzenle</span>
                                  </button>
                                )}
                              </div>
                              <span className={`font-bold font-mono tabular-nums block mt-0.5 ${headingText}`}>
                                {sym}{(item.unitPrice * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} / {item.unit}
                              </span>
                            </div>
                            <div
                              className={`p-2 rounded-lg border ${
                                isDark
                                  ? 'bg-slate-800/80 border-slate-700'
                                  : 'bg-slate-50 border-slate-200/80'
                              }`}
                            >
                              <span className={`text-[10px] block ${mutedText}`}>Hesaplanan Metraj:</span>
                              <span className={`font-bold font-mono tabular-nums block mt-0.5 ${headingText}`}>
                                {item.quantity.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} {item.unit}
                              </span>
                            </div>
                          </div>

                          {savedFeedback?.itemId === item.id ? (
                            <div
                              className={`flex items-center gap-1.5 text-[11px] font-semibold ${
                                isDark ? 'text-emerald-400' : 'text-emerald-700'
                              }`}
                              role="status"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>{savedFeedback.message}</span>
                            </div>
                          ) : savedCompanyPrice && isCompanyPriceSynced ? (
                            <div className={`flex items-center justify-between gap-2 text-[10px] ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                              <span className="inline-flex items-center gap-1 font-medium">
                                <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                                Kalıcı firma fiyatı aktif{savedCompanyPrice.month ? ` (${savedCompanyPrice.month})` : ''}
                              </span>
                            </div>
                          ) : savedCompanyPrice && !isCompanyPriceSynced && canEditPrice ? (
                            <div className="flex items-center justify-between gap-2 pt-0.5">
                              <span className={`text-[10px] ${mutedText}`}>
                                Kayıtlı firma fiyatı: <strong className="font-mono">₺{savedCompanyPrice.amount.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}</strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleApplySavedCompanyPrice(item.id, savedCompanyPrice.amount)}
                                className={`text-[10px] font-semibold underline underline-offset-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded ${
                                  isDark ? 'text-indigo-300 hover:text-indigo-200' : 'text-indigo-600 hover:text-indigo-800'
                                }`}
                              >
                                Uygula
                              </button>
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      </>
      )}

      {isCostOnly && (
        <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${subSurface}`}>
          <div className={bodyText}>
            <strong className={headingText}>Metraj &amp; Keşif Cetveli ({materialItems.length} kalem):</strong>{' '}
            5. Aşama (Teknik Şartname ve Metraj) ile aynı hesaplama motorundan beslenir.
          </div>
          <button
            type="button"
            aria-expanded={showTakeoffInCostView}
            onClick={() => setShowTakeoffInCostView((prev) => !prev)}
            className={`min-h-9 px-3 py-1.5 rounded-lg border font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              isDark
                ? 'bg-slate-900 hover:bg-slate-700 text-slate-100 border-slate-700'
                : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
            }`}
          >
            {showTakeoffInCostView ? 'Metraj Cetvelini Gizle' : 'Metraj Cetvelini Burada Göster'}
          </button>
        </div>
      )}

      {/* 6. İNŞAAT MALZEME METRAJ VE İMALAT CETVELİ TABLOSU */}
      {(!isCostOnly || showTakeoffInCostView) && (
      <div className={`p-5 rounded-2xl border shadow-xs ${cardSurface}`}>
        <div className={`flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4 pb-4 border-b ${dividerBorder}`}>
          <div>
            <h3 className={`text-sm font-bold flex items-center gap-2 ${headingText}`}>
              <Package className="w-4 h-4 text-indigo-500" aria-hidden="true" />
              İnşaat Malzeme Metraj ve İmalat Cetveli
            </h3>
            <p className={`text-xs mt-0.5 ${mutedText}`}>
              Hesaplama motorundan türetilen net metrajlar, birim fiyatlar ve toplam maliyet dökümleri.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isTakeoffOnly && (
              <>
                <div className={`flex items-center p-1 rounded-xl border ${segmentedBg}`} role="group" aria-label="Para birimi">
                  <button
                    type="button"
                    aria-pressed={currency === 'TL'}
                    onClick={() => setCurrency('TL')}
                    className={`min-h-8 px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      currency === 'TL' ? segmentedActive : segmentedInactive
                    }`}
                  >
                    ₺ TL
                  </button>
                  <button
                    type="button"
                    aria-pressed={currency === 'USD'}
                    onClick={() => setCurrency('USD')}
                    className={`min-h-8 px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      currency === 'USD' ? segmentedActive : segmentedInactive
                    }`}
                  >
                    $ USD
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className={`min-h-9 flex items-center gap-1.5 px-3 py-1.5 border rounded-xl text-xs font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    isDark
                      ? 'bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border-emerald-700'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                  }`}
                  title="Metraj cetvelini Excel / CSV olarak indir"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Excel / CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintCostTable}
                  className={`min-h-9 flex items-center gap-1.5 px-3 py-1.5 border rounded-xl text-xs font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  }`}
                  title="A4 formatında yazdır veya PDF kaydet"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Yazdır / PDF</span>
                </button>
              </>
            )}

          {/* Category Filter Tabs */}
          <div className={`flex flex-wrap items-center gap-1 p-1 rounded-xl border ${segmentedBg}`} role="group" aria-label="İmalat grubu filtresi">
            {([
              ['all', `Hepsi (${materialItems.length})`],
              ['kaba', 'Kaba İnşaat'],
              ['ince', 'İnce İşçilik'],
              ['tesisat', 'Mekanik/Elektrik'],
              ['resmi', 'Resmi/SGK'],
              ['ortak', 'Ortak Gider'],
            ] as const).map(([catKey, catLabel]) => (
              <button
                key={catKey}
                type="button"
                aria-pressed={filterCategory === catKey}
                onClick={() => setFilterCategory(catKey)}
                className={`min-h-8 px-3 py-1 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  filterCategory === catKey ? segmentedActive : segmentedInactive
                }`}
              >
                {catLabel}
              </button>
            ))}
          </div>
          </div>
        </div>

        {/* Tablo */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className={`border-b font-semibold uppercase tracking-wider text-[10px] ${dividerBorder} ${mutedText}`}>
                <th className="py-3 px-3 w-12">Kod</th>
                <th className="py-3 px-3">İmalat Kalemi &amp; Açıklaması</th>
                <th className="py-3 px-3 text-right">Miktar / Metraj</th>
                <th className="py-3 px-3 text-right">Birim Fiyat</th>
                <th className="py-3 px-3 text-right">Toplam Tutar</th>
                <th className="py-3 px-3 text-right">Maliyet Payı</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className={`py-8 text-center font-medium ${mutedText}`}>
                    Filtreye uygun metraj kalemi bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item, index) => {
                  const sharePercent = totalSum > 0 ? (item.total / totalSum) * 100 : 0;
                  return (
                    <tr
                      key={item.id}
                      className={`border-b transition-colors ${
                        isDark
                          ? `border-slate-800 hover:bg-slate-800/70 ${index % 2 === 1 ? 'bg-slate-800/30' : ''}`
                          : `border-slate-100 hover:bg-indigo-50/20 ${index % 2 === 1 ? 'bg-slate-50/40' : ''}`
                      }`}
                    >
                      <td className={`py-3 px-3 font-mono tabular-nums font-bold text-[11px] ${mutedText}`}>
                        {item.id.toUpperCase()}
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className={`text-[11px] font-semibold ${mutedText}`}>
                            {getCategoryName(item.category)} ·
                          </span>
                          <span className={`font-semibold text-xs ${headingText}`}>{item.name}</span>
                        </div>
                      </td>

                      <td className={`py-3 px-3 text-right font-semibold font-mono tabular-nums ${bodyText}`}>
                        {item.quantity.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} {item.unit}
                      </td>

                      <td className={`py-3 px-3 text-right font-medium font-mono tabular-nums ${mutedText}`}>
                        {sym}
                        {(item.unitPrice * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                      </td>

                      <td className={`py-3 px-3 text-right font-bold font-mono tabular-nums text-xs ${headingText}`}>
                        {sym}
                        {(item.total * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                      </td>

                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <div className={`w-12 h-2 rounded-full overflow-hidden shrink-0 ${isDark ? 'bg-slate-800' : 'bg-slate-100'}`}>
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${Math.min(100, Math.max(4, sharePercent * 4))}%`,
                                backgroundColor:
                                  item.category === 'kaba'
                                    ? '#4f46e5'
                                    : item.category === 'ince'
                                    ? '#10b981'
                                    : item.category === 'tesisat'
                                    ? '#f59e0b'
                                    : '#8b5cf6',
                              }}
                            />
                          </div>
                          <span className={`font-bold text-[11px] w-11 font-mono tabular-nums ${bodyText}`}>
                            %{sharePercent.toFixed(1)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-900 text-white font-bold text-xs">
                <td className="py-3.5 px-3 rounded-l-xl">TOPLAM</td>
                <td className="py-3.5 px-3" colSpan={3}>
                  Kârsız İnşaat İmalat Cetveli Genel Toplamı
                </td>
                <td className="py-3.5 px-3 text-right font-bold font-mono tabular-nums text-amber-400">
                  {sym}
                  {(totalSum * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                </td>
                <td className="py-3.5 px-3 rounded-r-xl text-right font-mono tabular-nums text-indigo-200">%100.0</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* OTOPARK HARCI BİLGİ VE MEVZUAT BEYANI */}
        {params.parkingFeeMode !== 'none' && (
          <div className={`mt-4 p-4 rounded-xl border ${params.parkingFeeMode === 'included' ? 'bg-emerald-50/50 border-emerald-200' : 'bg-amber-50/50 border-amber-200'} space-y-2 animate-fade-in`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-black/5 pb-2">
              <span className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${params.parkingFeeMode === 'included' ? 'text-emerald-800' : 'text-amber-800'}`}>
                <Car className="w-4 h-4" />
                Otopark Harcı Mevzuat Beyanı & Analizi
              </span>
              <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${params.parkingFeeMode === 'included' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                {params.parkingFeeMode === 'included' ? 'TEKLİFE DAHİL (Müteahhit Öder)' : 'TEKLİFE HARİÇ (İşveren Öder)'}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              İlgili belediyenin yasal otopark mevzuatına göre imal edilecek yapının zorunlu otopark adedi <strong>{results.parkingRequiredSpaces?.toLocaleString('tr-TR')} araç</strong> olarak hesaplanmıştır. 
              Yapılan/sağlanan otopark sayısı <strong>{params.providedParkingSpaces || 0} adet</strong> olup, <strong>{results.parkingDeficientSpaces?.toLocaleString('tr-TR')} araçlık eksik otopark harcı</strong> ödemesi çıkmaktadır.
              {results.parkingFeeIsKentselDiscount && " Kentsel dönüşüm (6306 sayılı kanun) kapsamında %75 yasal muafiyet/indirim uygulanmıştır."}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
              <div className="p-2.5 rounded-lg bg-white/80 border border-slate-200 space-y-0.5">
                <span className="text-[9px] font-bold text-slate-500 uppercase">1 Araç Birim Bedeli</span>
                <div className="text-xs font-black text-slate-800 font-mono">
                  {sym}{(results.parkingBirimBedeli !== undefined ? results.parkingBirimBedeli * rate : 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                </div>
                <span className="text-[8px] text-slate-400 block leading-none">Tek araç harcı</span>
              </div>
              <div className="p-2.5 rounded-lg bg-blue-50/80 border border-blue-200 space-y-0.5">
                <span className="text-[9px] font-bold text-blue-700 uppercase">Ödenecek Araç Sayısı</span>
                <div className="text-xs font-black text-blue-950 font-mono">
                  {results.parkingDeficientSpaces?.toLocaleString('tr-TR')} Araç
                </div>
                <span className="text-[8px] text-blue-600 block leading-none">Eksik otopark</span>
              </div>
              <div className="p-2.5 rounded-lg bg-indigo-50/80 border border-indigo-200 space-y-0.5">
                <span className="text-[9px] font-bold text-indigo-700 uppercase">Toplam Ödenecek Harç</span>
                <div className="text-xs font-black text-indigo-950 font-mono">
                  {sym}{(results.parkingFeeActual !== undefined ? results.parkingFeeActual * rate : 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                </div>
                <span className="text-[8px] text-indigo-600 block leading-none">{results.parkingDeficientSpaces} araç için</span>
              </div>
              <div className="p-2.5 rounded-lg bg-purple-50/80 border border-purple-200 space-y-0.5">
                <span className="text-[9px] font-bold text-purple-700 uppercase">Daire Başı Harç Payı</span>
                <div className="text-xs font-black text-purple-950 font-mono">
                  {sym}{(results.parkingFeePerFlat !== undefined ? results.parkingFeePerFlat * rate : 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                </div>
                <span className="text-[8px] text-purple-600 block leading-none">Daire başına düşen</span>
              </div>
            </div>
            {params.parkingFeeMode === 'excluded' && (
              <p className="text-[10px] text-amber-700 font-medium mt-1 bg-amber-50 p-2 rounded-lg border border-amber-100">
                ⚠️ Bu tutar teklif genel toplamına <strong>dahil edilmemiştir</strong>. İşveren (arsa sahipleri/ruhsat sahibi) ruhsat aşamasında bu bedeli ilgili belediye hesabına <strong>doğrudan kendisi ödeyecektir</strong>.
              </p>
            )}
            {params.parkingFeeMode === 'included' && (
              <p className="text-[10px] text-emerald-700 font-medium mt-1 bg-emerald-50 p-2 rounded-lg border border-emerald-100">
                ✅ Bu tutar resmi idari harçlar kapsamında <strong>müteahhit teklif bütçesine dahil edilmiştir</strong>. Ruhsat aşamasında bu harç müteahhit tarafından ödenecektir.
              </p>
            )}
          </div>
        )}
      </div>
      )}

      {/* Otopark Harcı Maliyet Beyanı (cost modunda metraj tablosu kapalıyken de görünür kalır) */}
      {isCostOnly && !showTakeoffInCostView && params.parkingFeeMode !== 'none' && (
        <div className={`p-4 rounded-xl border ${params.parkingFeeMode === 'included' ? 'bg-emerald-50/50 border-emerald-200' : 'bg-amber-50/50 border-amber-200'} space-y-2`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${params.parkingFeeMode === 'included' ? 'text-emerald-800' : 'text-amber-800'}`}>
              <Car className="w-4 h-4" />
              Otopark Harcı Maliyet Özeti
            </span>
            <span className="text-xs font-mono font-black text-indigo-950">
              {sym}{(results.parkingFeeActual !== undefined ? results.parkingFeeActual * rate : 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ({results.parkingDeficientSpaces?.toLocaleString('tr-TR') || 0} eksik araç)
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
