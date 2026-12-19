import React,{ useState,useEffect,useRef,useMemo } from 'react';
import * as d3 from 'd3';
import {
Sparkles,
TrendingUp,
Hammer,
Layers,Briefcase,ChevronDown,
ChevronUp,Info,
Package,
Settings2,Calculator,
CheckCircle2,
Building,
Search,
X,
Tag,Sliders,
ShieldCheck,
FileSpreadsheet,
Car,
Pencil,
Check,
RotateCcw
} from 'lucide-react';
import { ProjectParams,CalculationResult,AppTheme } from '../types';
import { getSteelTypeName,getConcreteGradeName } from '../utils/calculatorEngine';
import {
buildComfortSystemTakeoffItems,
buildCommonCategoryTakeoffItems,
buildKitchenAndDoorTakeoffItems,
computeTakeoffCategoryTotals,
} from '../utils/workflowConsistencyUtils';
import { DEFAULT_PARAMS as BASE_COSTS } from '../utils/calculatorEngine';
import { useCompanyProfile } from '../context/CompanyProfileContext';
import { getConcreteBasePrice,getReinforcementBasePrice } from '../utils/companyPrices';
import {
buildCompanyProfilePricePatch,
buildCompanyProfilePriceResetPatch,
computeEffectiveUnitPriceFromBase,
getCommodityPriceSpec,
getCurrentBasePriceForItem,
getSavedCompanyPriceForItem,
parsePriceInput,
} from '../utils/commodityPricePersistence';
import { exportHtmlToPdf,printHtmlContent } from '../utils/pdfExport';
import { escapeHtml } from '../utils/cfoAndReportHelpers';
import { PrintAndPdfButtons } from './PrintAndPdfButtons';

interface CostDetailsTabProps {
  params: ProjectParams;
  results: CalculationResult;
  theme?: AppTheme;
  onChangeParams?: (newParams: ProjectParams | Partial<ProjectParams>) => void;
  onCalculate?: () => void;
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
}) => {
  const { profile: companyProfile, updateProfile: updateCompanyProfile } = useCompanyProfile();
  const updateParam = <K extends keyof ProjectParams>(key: K, value: ProjectParams[K]) => {
    if (onChangeParams) {
      onChangeParams({
        [key]: value,
      });
    }
  };

  const changeConcreteGrade = (grade: NonNullable<ProjectParams['concreteGrade']>) => {
    const basePrice = getConcreteBasePrice(companyProfile, grade, null);
    if (onChangeParams) {
      onChangeParams({ concreteGrade: grade, ...(basePrice !== undefined ? { priceConcrete: basePrice } : {}) });
    } else {
      updateParam('concreteGrade', grade);
    }
  };

  const changeReinforcementType = (type: NonNullable<ProjectParams['steelType']>) => {
    const basePrice = getReinforcementBasePrice(companyProfile, type, null);
    if (onChangeParams) {
      onChangeParams({ steelType: type, ...(basePrice !== undefined ? { priceSteel: basePrice } : {}) });
    } else {
      updateParam('steelType', type);
    }
  };

  const [currency, setCurrency] = useState<'TL' | 'USD'>('TL');
  const [activeCostTab, setActiveCostTab] = useState<'overview' | 'takeoff' | 'rates'>('overview');
  const [activeChart, setActiveChart] = useState<'donut' | 'stacked'>('donut');
  const [hoveredData, setHoveredData] = useState<{ label: string; value: number; percent: number } | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isCostSettingsOpen, setIsCostSettingsOpen] = useState(true);
  const [activeSettingsTab, setActiveSettingsTab] = useState<'kaba' | 'ince' | 'tesisat' | 'resmi' | 'ortak' | 'guvence'>('kaba');
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);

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

  // Simulation states (default to 0% so closed simulator stays neutral until user tests a scenario)
  const [simFx, setSimFx] = useState<number>(0);
  const [simMat, setSimMat] = useState<number>(0);
  const [simLab, setSimLab] = useState<number>(0);

  const donutSvgRef = useRef<SVGSVGElement>(null);
  const stackedSvgRef = useRef<SVGSVGElement>(null);
  const costSettingsRef = useRef<HTMLDivElement>(null);

  const handleToggleCostSettings = () => {
    setActiveCostTab((prev) => {
      const next = prev === 'rates' ? 'overview' : 'rates';
      if (next === 'rates') {
        setIsCostSettingsOpen(true);
        requestAnimationFrame(() => {
          costSettingsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }
      return next;
    });
  };

  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const cardSurface = isDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : isGray
    ? 'bg-stone-100 border-stone-300 text-zinc-900'
    : 'bg-white border-stone-200/90 text-zinc-900 arch-card';

  const subSurface = isDark
    ? 'bg-slate-950/60 border-slate-800 text-slate-200'
    : isGray
    ? 'bg-white border-stone-300 text-zinc-800'
    : 'bg-stone-50/75 border-stone-200/80 text-zinc-800';

  const dividerBorder = isDark ? 'border-slate-800' : 'border-stone-200/80';
  const headingText = isDark ? 'text-white' : 'text-zinc-900';
  const bodyText = isDark ? 'text-slate-300' : 'text-zinc-700';
  const mutedText = isDark ? 'text-slate-400' : 'text-stone-500';
  const segmentedBg = isDark
    ? 'bg-slate-950 border-slate-800'
    : isGray
    ? 'bg-stone-200/90 border-stone-300'
    : 'bg-stone-100/90 border-stone-200';
  const segmentedActive = isDark
    ? 'bg-zinc-100 text-zinc-950 shadow-xs'
    : 'bg-zinc-900 text-white shadow-xs';
  const segmentedInactive = isDark
    ? 'text-slate-300 hover:text-white'
    : 'text-zinc-600 hover:text-zinc-950';
  const inputSurface = isDark
    ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-400 focus:bg-slate-950 focus:border-amber-400'
    : 'bg-white border-stone-300 text-zinc-900 placeholder:text-stone-400 focus:bg-white focus:border-zinc-900';

  const settingsLabelClass = `block text-[10px] font-bold uppercase mb-1 ${
    isDark ? 'text-slate-300' : 'text-stone-600'
  }`;
  const settingsInputClass = `w-full px-3 py-2 border rounded-lg text-xs font-bold font-mono tabular-nums focus:outline-none focus:ring-2 ${
    isDark
      ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-400 focus:border-amber-400 focus:ring-amber-400/20'
      : 'bg-white border-stone-300 text-zinc-900 placeholder:text-stone-400 focus:border-zinc-900 focus:ring-zinc-900/10'
  }`;
  const settingsTextInputClass = `w-full px-3 py-2 border rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 ${
    isDark
      ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-400 focus:border-amber-400 focus:ring-amber-400/20'
      : 'bg-white border-stone-300 text-zinc-900 placeholder:text-stone-400 focus:border-zinc-900 focus:ring-zinc-900/10'
  }`;
  const settingsSelectClass = `w-full min-h-9 px-2.5 py-1.5 border rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 ${
    isDark
      ? 'bg-slate-950 border-slate-700 text-slate-100 focus:border-amber-400 focus:ring-amber-400/20'
      : 'bg-white border-stone-300 text-zinc-900 focus:border-zinc-900 focus:ring-zinc-900/10'
  }`;
  const settingsSubCardClass = isDark
    ? 'bg-slate-950/60 border-slate-800'
    : 'bg-stone-50/75 border-stone-200/80';
  const settingsHintClass = `text-[9px] mt-0.5 block ${isDark ? 'text-slate-400' : 'text-slate-500'}`;

  // Currency multiplier
  const effectiveUsdRate = params.usdRate > 0 ? params.usdRate : BASE_COSTS.usdRate;
  const rate = currency === 'TL' ? 1 : 1 / effectiveUsdRate;
  const sym = currency === 'TL' ? '₺' : '$';

  // Extract variables with boundary protection
  const totalArea = Math.max(10, results.totalArea || 100);
  const flatCount = Math.max(1, results.flatCount || params.flatCount || 10);
  const multiplier = Math.max(0.1, params.costMultiplier || 1);
  // Synchronized 1:1 with calculatorEngine.ts buildingType multipliers
  const activeKabaTypeMult = params.buildingType === 'commercial' ? 1.15 : 1.0;
  const activeInceTypeMult = params.buildingType === 'luxury' ? 1.35 : 1.0;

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
      // ZEMİN İYİLEŞTİRME GİDERLERİ (calculatorEngine ile birebir aynı şekilde costMultiplier ile ölçeklenir)
      ...(params.hasSoilImprovement && results.soilImprovementCost ? [
        {
          id: 'k_soil_improvement',
          category: 'kaba' as const,
          name: `Zemin İyileştirme Uygulaması (${params.soilImprovementType === 'jet_grouting' ? 'Jet Grouting' : params.soilImprovementType === 'bored_pile' ? 'Fore Kazık' : 'Ankrajlı İksa'})`,
          unit: 'm²',
          quantity: results.baseArea || results.activeBaseArea || Math.round(totalArea * 0.3),
          unitPrice: Math.round((params.soilImprovementCostPerBaseM2 ?? 1800) * multiplier * 100) / 100,
          total: Math.round(results.soilImprovementCost * multiplier * 100) / 100,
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
          unitPrice: Math.round(params.soilImprovementFixedCost * multiplier * 100) / 100,
          total: Math.round(params.soilImprovementFixedCost * multiplier * 100) / 100,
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
      color: isDark ? '#e4e4e7' : '#18181b', // architectural charcoal
    },
    {
      name: 'İnce İnşaat (Sıva, Boya, Seramik, PVC, Mutfak)',
      key: 'ince',
      total: fineCost,
      labor: fineLabor,
      material: fineMaterial,
      color: '#059669', // emerald-600
    },
    {
      name: 'Mekanik, Elektrik & Ortak Sistemler',
      key: 'tesisat',
      total: systemsCost,
      labor: systemsLabor,
      material: systemsMaterial,
      color: '#d97706', // amber-600
    },
    {
      name: 'Resmi Harçlar, SGK, Ruhsat & İdari',
      key: 'resmi',
      total: officialCostCombined,
      labor: officialLabor,
      material: officialMaterial,
      color: isDark ? '#94a3b8' : '#78716c', // warm stone
    },
    ...(commonCost > 0
      ? [
          {
            name: 'Ortak Gider & Enflasyon Risk Payı',
            key: 'ortak',
            total: commonCost,
            labor: commonLabor,
            material: commonMaterial,
            color: '#be123c', // rose-700
          },
        ]
      : []),
  ];

  // Filtered items based on active filter category and search query
  const filteredItems = useMemo(() => {
    return materialItems.filter((item) => {
      const matchSearch =
        searchQuery.trim() === '' ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.id.toLowerCase().includes(searchQuery.toLowerCase());
      return matchSearch;
    });
  }, [materialItems, searchQuery]);

  const safeManualExtraCost = Math.max(0, Number(params.manualEqualExtraCost) || 0);
  const netConstructionBudget = Math.max(0, totalSum - safeManualExtraCost);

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
        .padAngle(0.032);

      const arc = d3
        .arc<d3.PieArcDatum<CostGroup>>()
        .innerRadius(radius * 0.68)
        .outerRadius(radius)
        .cornerRadius(6);

      const arcHover = d3
        .arc<d3.PieArcDatum<CostGroup>>()
        .innerRadius(radius * 0.66)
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
        .on('click', (_event, d) => {
          setSearchQuery(d.data.key);
          setActiveCostTab('takeoff');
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
        key: d.key,
        category: d.name,
        material: d.material * rate,
        labor: d.labor * rate,
      }));

      const stack = d3.stack().keys(['material', 'labor']);
      const series = stack(stackData as any);

      const y = d3.scaleBand().domain(categories).range([0, height]).padding(0.36);

      const maxVal = d3.max(stackData, (d) => d.material + d.labor) || 1;
      const x = d3.scaleLinear().domain([0, maxVal * 1.08]).range([0, width]);

      // Draw Stacked Bars (Architectural Charcoal Material vs Warm Amber Labor)
      g.selectAll('g.series')
        .data(series)
        .enter()
        .append('g')
        .attr('class', 'series')
        .attr('fill', (d) =>
          d.key === 'material' ? (isDark ? '#e4e4e7' : '#18181b') : '#d97706'
        )
        .selectAll('rect')
        .data((d) => d)
        .enter()
        .append('rect')
        .attr('y', (d: any) => y(d.data.category)!)
        .attr('x', (d: any) => x(d[0]))
        .attr('width', (d: any) => Math.max(0, x(d[1]) - x(d[0])))
        .attr('height', y.bandwidth())
        .attr('rx', 4)
        .style('cursor', 'pointer')
        .on('mouseenter', (event, d: any) => {
          const totalVal = d.data.material + d.data.labor;
          setHoveredData({
            label: d.data.category,
            value: totalVal,
            percent: totalSum > 0 ? ((totalVal / rate) / totalSum) * 100 : 0,
          });
        })
        .on('mouseleave', () => setHoveredData(null))
        .on('click', (_event, d: any) => {
          setSearchQuery(d.data.key);
          setActiveCostTab('takeoff');
        });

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
  }, [activeCostTab, activeChart, costGroups, totalSum, rate, isDark]);

  // Canonical A4 HTML for Preview, Print, and PDF (identical across all 3 channels)
  const generateCostTableHtml = () => {
    const compTitle = escapeHtml(companyProfile?.companyName || 'AB YAPI');
    const projectAddr = escapeHtml(params.projectAddress || 'Proje Adresi Belirtilmedi');
    const calcDate = escapeHtml(results.calculatedAt || new Date().toLocaleDateString('tr-TR'));
    const unitCostDisplay = totalArea > 0 ? (netConstructionBudget / totalArea) * rate : 0;
    const matPercent = totalSum > 0 ? (totalMaterial / totalSum) * 100 : 0;
    const labPercent = totalSum > 0 ? (totalLabor / totalSum) * 100 : 0;

    const groupSummaryRowsHtml = costGroups
      .map((grp) => {
        const share = totalSum > 0 ? (grp.total / totalSum) * 100 : 0;
        return `<tr>
          <td style="padding:7px;border:1px solid #cbd5e1;font-weight:600;">${escapeHtml(grp.name)}</td>
          <td style="padding:7px;border:1px solid #cbd5e1;text-align:right;font-variant-numeric:tabular-nums;">${sym}${(grp.material * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}</td>
          <td style="padding:7px;border:1px solid #cbd5e1;text-align:right;font-variant-numeric:tabular-nums;">${sym}${(grp.labor * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}</td>
          <td style="padding:7px;border:1px solid #cbd5e1;text-align:right;font-weight:700;font-variant-numeric:tabular-nums;">${sym}${(grp.total * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}</td>
          <td style="padding:7px;border:1px solid #cbd5e1;text-align:right;font-variant-numeric:tabular-nums;">%${share.toFixed(1)}</td>
        </tr>`;
      })
      .join('');

    const hasParkingNotice = params.parkingFeeMode && params.parkingFeeMode !== 'none' && (results.parkingFeeActual || 0) > 0;

    return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <title>${compTitle} - Maliyet Özeti</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; font-size: 12px; line-height: 1.5; margin: 0; padding: 14px; background: #ffffff; }
    h1 { font-size: 16px; margin: 0 0 4px; color: #0f172a; }
    h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.4px; color: #1e3a8a; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 4px; margin: 18px 0 10px; }
    .meta { color: #475569; font-size: 11px; margin-bottom: 12px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
    .kpi-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; background: #f8fafc; }
    .kpi-label { font-size: 9.5px; font-weight: 700; text-transform: uppercase; color: #475569; }
    .kpi-val { font-size: 13px; font-weight: 800; color: #0f172a; margin-top: 2px; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 9.5px; color: #64748b; margin-top: 1px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 12px; }
    th { background: #1e293b; color: #ffffff; padding: 8px 7px; border: 1px solid #334155; text-align: left; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    tfoot td { background: #f1f5f9; font-weight: 700; padding: 9px 7px; border: 1px solid #94a3b8; }
    .notice-box { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 10px 12px; font-size: 11px; color: #1e3a8a; margin-top: 10px; }
  </style>
</head>
<body>
  <section data-print-section="header" data-print-label="Proje Başlığı ve Maliyet Künyesi" data-print-required="true">
    <h1>${compTitle} — İnşaat Maliyet Özeti (${currency})</h1>
    <div class="meta">Proje: ${projectAddr} · Tarih: ${calcDate} · Toplam Alan: ${totalArea.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} m² · Kur: ${effectiveUsdRate.toFixed(2)} TL/$</div>
  </section>

  <section data-print-section="kpi_summary" data-print-label="Özet Maliyet ve Grup Dağılımı">
    <h2>1. Özet Maliyet Göstergeleri ve İmalat Grupları</h2>
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Toplam İmalat Bütçesi</div>
        <div class="kpi-val">${sym}${(totalSum * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}</div>
        <div class="kpi-sub">Kârsız doğrudan maliyet</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Net Birim m² Maliyeti</div>
        <div class="kpi-val">${sym}${unitCostDisplay.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}/m²</div>
        <div class="kpi-sub">${totalArea.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} m² baz alınmıştır</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Malzeme Payı</div>
        <div class="kpi-val">${sym}${(totalMaterial * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}</div>
        <div class="kpi-sub">Toplamın %${matPercent.toFixed(1)}'i</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">İşçilik ve Uygulama</div>
        <div class="kpi-val">${sym}${(totalLabor * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}</div>
        <div class="kpi-sub">Toplamın %${labPercent.toFixed(1)}'i</div>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>İmalat Grubu</th>
          <th class="num">Malzeme</th>
          <th class="num">İşçilik</th>
          <th class="num">Grup Toplamı</th>
          <th class="num">Pay</th>
        </tr>
      </thead>
      <tbody>${groupSummaryRowsHtml}</tbody>
    </table>
  </section>

  ${hasParkingNotice ? `
  <section data-print-section="parking_fee" data-print-label="Otopark Harcı Mevzuat Beyanı">
    <div class="notice-box">
      <strong>Otopark Harcı Mevzuat Beyanı (${params.parkingFeeMode === 'included' ? 'Teklife Dahil' : 'Teklif Harici — Malik Sorumluluğu'}):</strong>
      ${results.parkingRequiredSpaces || 0} araç gereksinimi (${results.parkingDeficientSpaces || 0} eksik araç) üzerinden hesaplanan tahmini belediye otopark harcı tutarı
      <strong>${sym}${((results.parkingFeeActual || 0) * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}</strong> olarak belirlenmiştir.
    </div>
  </section>` : ''}
</body>
</html>`;
  };

  const handlePrintCostTable = (filteredHtml?: string) => {
    const html = filteredHtml ?? generateCostTableHtml();
    printHtmlContent(html, `${companyProfile?.companyName || 'AB_YAPI'}_Maliyet_Ozeti`);
  };

  const handleExportCostPdf = async (filteredHtml?: string) => {
    const html = filteredHtml ?? generateCostTableHtml();
    const safeComp = (companyProfile?.companyName || 'AB_YAPI').replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g, '_');
    const safeAddr = (params.projectAddress || 'Proje').replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g, '_').slice(0, 25);
    const fileName = `${safeComp}_Maliyet_Ozeti_${safeAddr}_${new Date().toISOString().slice(0, 10)}.pdf`;
    await exportHtmlToPdf(html, fileName);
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

  // Net birim m² maliyeti (kârsız inşaat imalatı / m² — Yönetici Raporu ile birebir eşleşir)
  const unitCostPerM2 = totalArea > 0 ? netConstructionBudget / totalArea : 0;
  const unitUsdPerM2 = unitCostPerM2 / effectiveUsdRate;

  return (
    <div className="space-y-5 pb-12 animate-fade-in" id="cost-details-container">
      <>
      {/* 1. TEK MERKEZLİ MALİYET BAŞLIĞI, 4 KPI VE 3 SEKMELİ ÇALIŞMA ALANI */}
      <div className={`rounded-2xl border overflow-hidden ${cardSurface}`}>
        <div className="p-5 sm:p-6 space-y-4">
          <div className={`flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b ${dividerBorder}`}>
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`p-2 rounded-xl shrink-0 ${
                  isDark ? 'bg-amber-400 text-zinc-950' : 'bg-zinc-900 text-amber-400'
                }`}
              >
                <Calculator className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className={`text-base sm:text-lg font-bold tracking-tight ${headingText}`}>
                  Maliyet ve Keşif Özeti
                </h2>
                <div className={`mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums ${mutedText}`}>
                  <span>Beton {(params.priceConcrete ?? 3850).toLocaleString('tr-TR')} ₺/m³</span>
                  <span>·</span>
                  <span>Demir {(params.priceSteel ?? 36200).toLocaleString('tr-TR')} ₺/ton</span>
                  <span>·</span>
                  <span>Kur {effectiveUsdRate.toLocaleString('tr-TR')} ₺/$</span>
                </div>
              </div>
            </div>

            {/* Aksiyonlar: Para Birimi, Birim Fiyatlar, A4/PDF */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className={`flex items-center p-1 rounded-xl border ${segmentedBg}`} role="group" aria-label="Para birimi seçimi">
                <button
                  type="button"
                  id="btn-currency-tl"
                  aria-pressed={currency === 'TL'}
                  onClick={() => setCurrency('TL')}
                  className={`min-h-8 px-2.5 py-1 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                    currency === 'TL' ? segmentedActive : segmentedInactive
                  }`}
                >
                  ₺ TL
                </button>
                <button
                  type="button"
                  id="btn-currency-usd"
                  aria-pressed={currency === 'USD'}
                  onClick={() => setCurrency('USD')}
                  className={`min-h-8 px-2.5 py-1 text-xs font-semibold rounded-lg whitespace-nowrap font-mono tabular-nums transition-colors cursor-pointer ${
                    currency === 'USD' ? segmentedActive : segmentedInactive
                  }`}
                >
                  $ USD
                </button>
              </div>

              <button
                type="button"
                id="btn-toggle-cost-settings"
                aria-expanded={activeCostTab === 'rates'}
                onClick={handleToggleCostSettings}
                className={`min-h-9 flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border whitespace-nowrap transition-colors cursor-pointer ${
                  activeCostTab === 'rates'
                    ? isDark
                      ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                      : 'bg-zinc-900 text-white border-zinc-900'
                    : isDark
                    ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700'
                    : 'bg-white hover:bg-stone-50 text-zinc-800 border-stone-300'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Birim Fiyatlar</span>
              </button>

              <PrintAndPdfButtons
                onExportPdf={handleExportCostPdf}
                onPrint={handlePrintCostTable}
                getHtmlContent={generateCostTableHtml}
                documentTitle="Maliyet Özeti"
                theme={theme}
              />
            </div>
          </div>

          {/* 4 Ana Maliyet KPI Kartı */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* 1. Toplam İmalat Bütçesi (Hero Charcoal) */}
            <div className="p-4 rounded-xl bg-zinc-950 text-white border border-zinc-800 relative overflow-hidden">
              <div className="flex items-center justify-between text-zinc-400 mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider">
                  {safeManualExtraCost > 0 ? 'İmalat + Ortak Ek' : 'Toplam İmalat Bütçesi'}
                </span>
                <Building className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-xl font-black text-white font-mono tabular-nums">
                {sym}{(totalSum * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
              </div>
              {safeManualExtraCost > 0 && (
                <div className="mt-1 text-[10px] text-zinc-400 font-mono tabular-nums">
                  Net: {sym}{(netConstructionBudget * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} · Ek: {sym}{(safeManualExtraCost * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                </div>
              )}
              <div className="flex items-center justify-between mt-2 pt-2 border-t border-zinc-800 text-[11px] text-zinc-300">
                <span>Net Birim / m²:</span>
                <span className="font-bold text-amber-400 font-mono tabular-nums">
                  {sym}{(unitCostPerM2 * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                  {currency === 'TL' && ` ($${unitUsdPerM2.toLocaleString('tr-TR', { maximumFractionDigits: 0 })})`}
                </span>
              </div>
            </div>

            {/* 2. Kaba İnşaat Payı */}
            <div className={`p-4 rounded-xl border ${subSurface}`}>
              <div className={`flex items-center justify-between mb-1.5 ${mutedText}`}>
                <span className="text-[10px] font-bold uppercase tracking-wider">Kaba İnşaat</span>
                <Hammer className={`w-4 h-4 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
              </div>
              <div className={`text-lg font-black font-mono tabular-nums ${headingText}`}>
                {sym}{(roughCost * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
              </div>
              <div className={`flex items-center justify-between mt-2 pt-2 border-t text-[11px] ${dividerBorder} ${mutedText}`}>
                <span>Beton &amp; Demir</span>
                <span className={`font-bold font-mono tabular-nums ${bodyText}`}>
                  {concreteM3.toLocaleString('tr-TR')} m³ · {steelTon.toLocaleString('tr-TR')} t
                </span>
              </div>
            </div>

            {/* 3. İnce İşçilik & Donanım */}
            <div className={`p-4 rounded-xl border ${subSurface}`}>
              <div className={`flex items-center justify-between mb-1.5 ${mutedText}`}>
                <span className="text-[10px] font-bold uppercase tracking-wider">İnce İşler &amp; Donanım</span>
                <Layers className={`w-4 h-4 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
              </div>
              <div className={`text-lg font-black font-mono tabular-nums ${headingText}`}>
                {sym}{(fineCost * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
              </div>
              <div className={`flex items-center justify-between mt-2 pt-2 border-t text-[11px] ${dividerBorder} ${mutedText}`}>
                <span>Bütçe Payı</span>
                <span className={`font-bold font-mono tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                  %{totalSum > 0 ? ((fineCost / totalSum) * 100).toFixed(1) : 0}
                </span>
              </div>
            </div>

            {/* 4. Tesisat, Resmi Harçlar & Ortak Giderler */}
            <div className={`p-4 rounded-xl border ${subSurface}`}>
              <div className={`flex items-center justify-between mb-1.5 ${mutedText}`}>
                <span className="text-[10px] font-bold uppercase tracking-wider">
                  {commonCost > 0 ? 'Tesisat, Resmi & Ortak' : 'Tesisat & Resmi/SGK'}
                </span>
                <ShieldCheck className={`w-4 h-4 ${isDark ? 'text-sky-400' : 'text-zinc-700'}`} />
              </div>
              <div className={`text-lg font-black font-mono tabular-nums ${headingText}`}>
                {sym}{((systemsCost + officialCostCombined + commonCost) * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
              </div>
              <div className={`flex items-center justify-between mt-2 pt-2 border-t text-[11px] ${dividerBorder} ${mutedText}`}>
                <span>{commonCost > 0 ? 'Ruhsat/SGK & Ortak' : 'Ruhsat & SGK'}</span>
                <span className={`font-bold font-mono tabular-nums ${bodyText}`}>
                  {sym}{((officialCostCombined + commonCost) * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 3 Temiz Alt Sekme Çubuğu */}
        <div
          role="tablist"
          aria-label="Maliyet ve keşif görünümleri"
          className={`px-5 pt-1.5 border-t flex items-center gap-1 overflow-x-auto no-scrollbar ${
            isDark ? 'border-slate-800 bg-slate-900' : 'border-stone-200/80 bg-white'
          }`}
        >
          {(
            [
              { id: 'overview' as const, label: 'Özet & Grafikler', count: null },
              { id: 'takeoff' as const, label: 'Metraj & Kalemler', count: materialItems.length },
              {
                id: 'rates' as const,
                label: 'Birim Fiyatlar & Simülatör',
                count: simFx > 0 || simMat > 0 || simLab > 0 ? 'Aktif' : null,
              },
            ]
          ).map((tab) => {
            const isActive = activeCostTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCostTab(tab.id)}
                className={`px-3.5 py-2.5 text-xs font-bold border-b-2 transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap -mb-px ${
                  isActive
                    ? isDark
                      ? 'border-amber-400 text-amber-300'
                      : 'border-zinc-900 text-zinc-950'
                    : isDark
                    ? 'border-transparent text-slate-400 hover:text-slate-200'
                    : 'border-transparent text-stone-500 hover:text-zinc-800'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                      isActive
                        ? isDark
                          ? 'bg-amber-400/20 text-amber-200'
                          : 'bg-zinc-900 text-white'
                        : isDark
                        ? 'bg-slate-800 text-slate-400'
                        : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* SEKME 3: BİRİM FİYATLAR & SİMÜLATÖR */}
      {activeCostTab === 'rates' && (
        <div
          ref={costSettingsRef}
          className={`p-5 rounded-2xl border space-y-4 ${cardSurface}`}
        >
          <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b ${dividerBorder}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 w-full sm:w-auto">
              <div>
                <h3 className={`text-sm font-extrabold flex items-center gap-2 ${headingText}`}>
                  <Sliders className={`w-4 h-4 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
                  Birim Fiyat &amp; Şantiye Rayiç Yönetim Masası
                </h3>
                <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                  Malzeme ve işçilik birim fiyatlarını güncellediğinizde toplam bütçe anında yeniden hesaplanır.
                </p>
              </div>
              <div className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border shadow-xs shrink-0 ${
                isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-indigo-200'
              }`}>
                <label htmlFor="cost-settings-usd-rate" className={`text-[10px] font-bold uppercase whitespace-nowrap ${
                  isDark ? 'text-slate-300' : 'text-slate-600'
                }`}>
                  USD Kuru (₺/$)
                </label>
                <input
                  id="cost-settings-usd-rate"
                  type="number"
                  step="0.1"
                  min="1"
                  value={params.usdRate ?? BASE_COSTS.usdRate}
                  onChange={(e) => updateParam('usdRate', Math.max(1, Number(e.target.value) || BASE_COSTS.usdRate))}
                  className={`w-20 px-2 py-1 border rounded-lg text-xs font-bold font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    isDark
                      ? 'bg-slate-900 border-slate-700 text-slate-100 focus:border-indigo-400'
                      : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-600'
                  }`}
                />
              </div>
            </div>

            {/* Tabs for categories */}
            <div className={`flex flex-wrap items-center gap-1 p-1 rounded-xl border shadow-xs self-start sm:self-auto ${
              isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-indigo-200'
            }`}>
              <button
                type="button"
                onClick={() => setActiveSettingsTab('kaba')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  activeSettingsTab === 'kaba'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Kaba İnşaat
              </button>
              <button
                type="button"
                onClick={() => setActiveSettingsTab('ince')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  activeSettingsTab === 'ince'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                İnce İşçilik
              </button>
              <button
                type="button"
                onClick={() => setActiveSettingsTab('tesisat')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  activeSettingsTab === 'tesisat'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mekanik/Elektrik
              </button>
              <button
                type="button"
                onClick={() => setActiveSettingsTab('resmi')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  activeSettingsTab === 'resmi'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Resmi/SGK
              </button>
              <button
                type="button"
                onClick={() => setActiveSettingsTab('ortak')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  activeSettingsTab === 'ortak'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Ortak Gider (Eşit Dağıtılan)
              </button>
              <button
                type="button"
                aria-pressed={activeSettingsTab === 'guvence'}
                onClick={() => setActiveSettingsTab('guvence')}
                className={`min-h-9 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                  activeSettingsTab === 'guvence'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : isDark
                    ? 'text-rose-300 hover:text-rose-200 hover:bg-rose-950/60'
                    : 'text-rose-700 hover:text-rose-900 hover:bg-rose-50'
                }`}
              >
                Güvence &amp; Risk (Zemin/Enflasyon)
              </button>
            </div>
          </div>

          {/* Form Fields by Tab */}
          <div className={`p-4 rounded-xl border shadow-xs ${
            isDark
              ? 'bg-slate-900 border-slate-800 text-slate-100'
              : 'bg-white border-indigo-100 text-slate-900'
          }`}>
            {activeSettingsTab === 'kaba' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="col-span-1 sm:col-span-2 lg:col-span-4 flex items-center gap-2 mb-2">
                  <input
                    id="chk-total-labor-price"
                    type="checkbox"
                    checked={!!params.useTotalLaborPrice}
                    onChange={(e) => updateParam('useTotalLaborPrice', e.target.checked)}
                    className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-slate-400 rounded"
                  />
                  <label htmlFor="chk-total-labor-price" className={`text-xs font-semibold cursor-pointer ${bodyText}`}>
                    Kalıp, Demir, Beton ve Duvar İşçiliğini &ldquo;Toplam Birim Fiyat&rdquo; olarak gir
                  </label>
                </div>
                {params.useTotalLaborPrice && (
                  <div>
                    <label className={settingsLabelClass}>
                      Toplam İşçilik Fiyatı (₺/m²)
                    </label>
                    <input
                      type="number"
                      value={params.totalLaborUnitPrice ?? 1100}
                      onChange={(e) => updateParam('totalLaborUnitPrice', Math.max(0, Number(e.target.value) || 0))}
                      className={settingsInputClass}
                    />
                  </div>
                )}
                {/* Hazır Beton Seçimi & Fiyatı */}
                <div className={`space-y-1.5 col-span-1 md:col-span-2 p-3 rounded-xl border ${settingsSubCardClass}`}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className={settingsLabelClass}>
                        Hazır Beton Sınıfı Seçimi
                      </label>
                      <select
                        value={params.concreteGrade || 'c30_37'}
                        onChange={(e) => changeConcreteGrade(e.target.value as NonNullable<ProjectParams['concreteGrade']>)}
                        className={settingsSelectClass}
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
                      <label className={settingsLabelClass}>
                        Hazır Beton Birim Fiyatı (₺/m³)
                      </label>
                      <input
                        type="number"
                        value={params.priceConcrete ?? 3850}
                        onChange={(e) => updateParam('priceConcrete', Math.max(0, Number(e.target.value) || 0))}
                        className={settingsInputClass}
                      />
                    </div>
                  </div>

                  {params.concreteGrade === 'custom' && (
                    <div className="pt-1">
                      <label className={`block text-[10px] font-bold uppercase mb-0.5 ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                        Özel Beton Sınıfı İsmi:
                      </label>
                      <input
                        type="text"
                        value={params.customConcreteGradeName || ''}
                        onChange={(e) => updateParam('customConcreteGradeName', e.target.value)}
                        placeholder="Örn: C45/55 Sülfata Dayanıklı Özel Sismik Beton"
                        className={`w-full min-h-9 px-2.5 py-1.5 border rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                          isDark
                            ? 'border-indigo-500/60 bg-indigo-950/50 text-indigo-100 placeholder:text-indigo-300/60'
                            : 'border-indigo-400 bg-indigo-50 text-indigo-950'
                        }`}
                      />
                    </div>
                  )}
                </div>

                {/* Demir Donatı Çeliği Seçimi & Fiyatı */}
                <div className={`space-y-1.5 col-span-1 md:col-span-2 p-3 rounded-xl border ${settingsSubCardClass}`}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className={settingsLabelClass}>
                        İnşaat Demiri / Donatı Çeliği Seçimi
                      </label>
                      <select
                        value={params.steelType || 's420_nervurlu'}
                        onChange={(e) => changeReinforcementType(e.target.value as NonNullable<ProjectParams['steelType']>)}
                        className={settingsSelectClass}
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
                      <label className={settingsLabelClass}>
                        Demir Malzeme Birim Fiyatı (₺/Ton)
                      </label>
                      <input
                        type="number"
                        value={params.priceSteel ?? 36200}
                        onChange={(e) => updateParam('priceSteel', Math.max(0, Number(e.target.value) || 0))}
                        className={settingsInputClass}
                      />
                    </div>
                  </div>

                  {params.steelType === 'custom' && (
                    <div className="pt-1">
                      <label className={`block text-[10px] font-bold uppercase mb-0.5 ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>
                        Özel Çelik / Donatı Malzemesi İsmi:
                      </label>
                      <input
                        type="text"
                        value={params.customSteelTypeName || ''}
                        onChange={(e) => updateParam('customSteelTypeName', e.target.value)}
                        placeholder="Örn: S500-B Galvaniz Kaplamalı Deprem Donatısı (Ø12-Ø28)"
                        className={`w-full min-h-9 px-2.5 py-1.5 border rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                          isDark
                            ? 'border-indigo-500/60 bg-indigo-950/50 text-indigo-100 placeholder:text-indigo-300/60'
                            : 'border-indigo-400 bg-indigo-50 text-indigo-950'
                        }`}
                      />
                    </div>
                  )}
                </div>

                {!params.useTotalLaborPrice && (
                  <div>
                    <label className={settingsLabelClass}>
                      Demir İşçiliği &amp; Montaj (₺/Ton)
                    </label>
                    <input
                      type="number"
                      value={params.priceSteelLabor ?? 4800}
                      onChange={(e) => updateParam('priceSteelLabor', Math.max(0, Number(e.target.value) || 0))}
                      className={settingsInputClass}
                    />
                    <span className={settingsHintClass}>Usta Ekibi: 4.500 - 5.500 ₺/Ton</span>
                  </div>
                )}

                {!params.useTotalLaborPrice && (
                  <div>
                    <label className={settingsLabelClass}>
                      Kalıp &amp; Döküm İşçiliği (₺/m²)
                    </label>
                    <input
                      type="number"
                      value={params.priceFormworkLabor ?? 1100}
                      onChange={(e) => updateParam('priceFormworkLabor', Math.max(0, Number(e.target.value) || 0))}
                      className={settingsInputClass}
                    />
                    <span className={settingsHintClass}>Kalıp &amp; İskele: 950 - 1.300 ₺/m²</span>
                  </div>
                )}

                <div>
                  <label className={settingsLabelClass}>
                    Tuğla / Bims Malzeme (₺/m²)
                  </label>
                  <input
                    type="number"
                    value={params.priceBrickMaterial ?? 240}
                    onChange={(e) => updateParam('priceBrickMaterial', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                  <span className={settingsHintClass}>13.5&apos;luk Tuğla &amp; Harç: 220 - 280 ₺</span>
                </div>

                {!params.useTotalLaborPrice && (
                  <div>
                    <label className={settingsLabelClass}>
                      Tuğla Duvar Örme İşçiliği (₺/m²)
                    </label>
                    <input
                      type="number"
                      value={params.priceBrickLabor ?? 420}
                      onChange={(e) => updateParam('priceBrickLabor', Math.max(0, Number(e.target.value) || 0))}
                      className={settingsInputClass}
                    />
                    <span className={settingsHintClass}>Duvarcı Ustası: 380 - 480 ₺/m²</span>
                  </div>
                )}

                <div>
                  <label className={settingsLabelClass}>
                    Temel Kazı &amp; Hafriyat (₺/m³)
                  </label>
                  <input
                    type="number"
                    value={params.priceExcavation ?? 320}
                    onChange={(e) => updateParam('priceExcavation', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                  <span className={settingsHintClass}>Ekskavatör + Nakliye: 280 - 380 ₺</span>
                </div>

                <div>
                  <label className={settingsLabelClass}>
                    Genel Şantiye Maliyet Çarpanı
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    value={params.costMultiplier ?? 1.0}
                    onChange={(e) => updateParam('costMultiplier', Math.max(0.1, Number(e.target.value) || 1))}
                    className={settingsInputClass}
                  />
                  <span className={settingsHintClass}>Bölgesel katsayı (Varsayılan 1.00)</span>
                </div>
              </div>
            )}

            {activeSettingsTab === 'ince' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className={settingsLabelClass}>
                    Sıhhi Tesisat (₺/Daire)
                  </label>
                  <input
                    type="number"
                    value={params.pricePlumbing ?? 75000}
                    onChange={(e) => updateParam('pricePlumbing', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    Elektrik Tesisatı (₺/Daire)
                  </label>
                  <input
                    type="number"
                    value={params.priceElectric ?? 60000}
                    onChange={(e) => updateParam('priceElectric', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    Isıcamlı PVC Doğrama (₺/m²)
                  </label>
                  <input
                    type="number"
                    value={params.pricePvc ?? 4800}
                    onChange={(e) => updateParam('pricePvc', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    Seramik &amp; Fayans (₺/m²)
                  </label>
                  <input
                    type="number"
                    value={params.priceTiles ?? 850}
                    onChange={(e) => updateParam('priceTiles', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    Mutfak Dolabı &amp; Tezgah (₺/Daire)
                  </label>
                  <input
                    type="number"
                    value={params.priceKitchen ?? 135000}
                    onChange={(e) => updateParam('priceKitchen', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    İç Kapı Setleri (₺/Daire)
                  </label>
                  <input
                    type="number"
                    value={params.priceDoors ?? 85000}
                    onChange={(e) => updateParam('priceDoors', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    Alçı Sıva &amp; Boya (₺/m²)
                  </label>
                  <input
                    type="number"
                    value={params.pricePaintPlaster ?? 520}
                    onChange={(e) => updateParam('pricePaintPlaster', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
              </div>
            )}

            {activeSettingsTab === 'tesisat' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className={settingsLabelClass}>
                    Asansör Sistemi (₺/Adet)
                  </label>
                  <input
                    type="number"
                    value={params.costElevator ?? 350000}
                    onChange={(e) => updateParam('costElevator', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    Doğalgaz Kolon Tesisatı (₺/Daire)
                  </label>
                  <input
                    type="number"
                    value={params.priceGas ?? 65000}
                    onChange={(e) => updateParam('priceGas', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    Akıllı Ev Otomasyonu (₺/Daire)
                  </label>
                  <input
                    type="number"
                    value={params.priceSmartHome ?? 15000}
                    onChange={(e) => updateParam('priceSmartHome', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    Görüntülü Diafon Merkezi (₺)
                  </label>
                  <input
                    type="number"
                    value={params.costIntercom ?? 50000}
                    onChange={(e) => updateParam('costIntercom', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
              </div>
            )}

            {activeSettingsTab === 'resmi' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div>
                  <label className={settingsLabelClass}>
                    Belediye Ruhsat &amp; Projeler (₺/m²)
                  </label>
                  <input
                    type="number"
                    value={params.priceProjectPermit ?? 580}
                    onChange={(e) => updateParam('priceProjectPermit', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    SGK Asgari İşçilik (₺/m²)
                  </label>
                  <input
                    type="number"
                    value={params.priceSgk ?? 460}
                    onChange={(e) => updateParam('priceSgk', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    Noter &amp; Sözleşmeler (₺/Proje)
                  </label>
                  <input
                    type="number"
                    value={params.costNotaryContract ?? 40000}
                    onChange={(e) => updateParam('costNotaryContract', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    Şirket &amp; Şantiye Kuruluşu (₺/Proje)
                  </label>
                  <input
                    type="number"
                    value={params.costCompany ?? 50000}
                    onChange={(e) => updateParam('costCompany', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    All-Risk Şantiye Sigortası (₺/Proje)
                  </label>
                  <input
                    type="number"
                    value={params.costInsurance ?? 35000}
                    onChange={(e) => updateParam('costInsurance', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    Satış &amp; Pazarlama Gideri (₺/Daire)
                  </label>
                  <input
                    type="number"
                    value={params.costSalesMarketing ?? 30000}
                    onChange={(e) => updateParam('costSalesMarketing', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                </div>
              </div>
            )}

            {activeSettingsTab === 'ortak' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={settingsLabelClass}>
                    Ortak Gider Açıklaması / Başlığı
                  </label>
                  <input
                    type="text"
                    placeholder="Örn: Yıkım, Enkaz Kaldırma, Zemin Etüdü"
                    value={params.manualEqualExtraCostLabel || ''}
                    onChange={(e) => updateParam('manualEqualExtraCostLabel', e.target.value)}
                    className={settingsTextInputClass}
                  />
                  <span className={settingsHintClass}>Bu başlık sözleşme ve teklif sayfalarında gösterilecektir.</span>
                </div>
                <div>
                  <label className={settingsLabelClass}>
                    Toplam Ekstra Ortak Gider Tutarı (₺)
                  </label>
                  <input
                    type="number"
                    value={params.manualEqualExtraCost || 0}
                    onChange={(e) => updateParam('manualEqualExtraCost', Math.max(0, Number(e.target.value) || 0))}
                    className={settingsInputClass}
                  />
                  <span className={settingsHintClass}>Tüm maliklere (müteahhit hariç arsa sahiplerine) eşit dağıtılır.</span>
                </div>
              </div>
            )}

            {activeSettingsTab === 'guvence' && (
              <div className="space-y-6">
                {/* 1. Zemin ve Temel Güvencesi */}
                <div className={`p-4 rounded-xl border space-y-4 ${
                  isDark ? 'border-rose-800/60 bg-rose-950/30' : 'border-rose-100 bg-rose-50/20'
                }`}>
                  <div className={`flex items-center gap-2 pb-2 border-b ${
                    isDark ? 'border-rose-800/50' : 'border-rose-100'
                  }`}>
                    <span className={`text-sm font-extrabold ${isDark ? 'text-rose-200' : 'text-rose-950'}`}>
                      Zemin Sınıfı &amp; Ekstra Temel Güçlendirme Önlemleri
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className={settingsLabelClass}>
                        Zemin Grubu / Sınıfı
                      </label>
                      <select
                        value={params.soilType || 'solid'}
                        onChange={(e) => updateParam('soilType', e.target.value as any)}
                        className={settingsSelectClass}
                      >
                        <option value="solid">Sağlam Zemin (Kaya, Sert Kil - İlave Maliyetsiz)</option>
                        <option value="medium">Orta Sert Zemin (Demir &amp; Beton %5 Artışlı)</option>
                        <option value="weak">Zayıf Zemin (Alüvyon/Yumuşak Kil - Demir &amp; Beton %15 Artışlı)</option>
                      </select>
                      <span className={settingsHintClass}>Zemin taşıma gücüne göre betonarme kesitleri otomatik büyütülür.</span>
                    </div>

                    <div className="flex flex-col justify-center">
                      <div className="flex items-center gap-2 py-2">
                        <input
                          type="checkbox"
                          id="hasSoilImprovement"
                          checked={!!params.hasSoilImprovement}
                          disabled={params.soilType === 'solid'}
                          onChange={(e) => updateParam('hasSoilImprovement', e.target.checked)}
                          className="h-4 w-4 text-rose-600 focus:ring-rose-500 border-slate-400 rounded"
                        />
                        <label htmlFor="hasSoilImprovement" className={`text-xs font-bold cursor-pointer ${bodyText}`}>
                          Zemin İyileştirme Uygulansın
                        </label>
                      </div>
                      <span className={settingsHintClass}>Zayıf/Orta zeminlerde kazık veya enjeksiyon zorunluluğu için emniyet payı.</span>
                    </div>

                    {params.hasSoilImprovement && params.soilType !== 'solid' && (
                      <div>
                        <label className={settingsLabelClass}>
                          İyileştirme / Kazık Yöntemi
                        </label>
                        <select
                          value={params.soilImprovementType || 'none'}
                          onChange={(e) => updateParam('soilImprovementType', e.target.value as any)}
                          className={settingsSelectClass}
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
                        <label className={settingsLabelClass}>
                          Metrekare Birim Maliyeti (₺/Taban m²)
                        </label>
                        <input
                          type="number"
                          value={params.soilImprovementCostPerBaseM2 ?? 1800}
                          onChange={(e) => updateParam('soilImprovementCostPerBaseM2', Math.max(0, Number(e.target.value) || 0))}
                          className={settingsInputClass}
                        />
                        <span className={settingsHintClass}>Taban oturum alanına göre hesaplanır.</span>
                      </div>
                    )}

                    <div>
                      <label className={settingsLabelClass}>
                        Beklenmedik Zemin/Kazı Ek Gideri (₺ Sabit)
                      </label>
                      <input
                        type="number"
                        value={params.soilImprovementFixedCost ?? 0}
                        onChange={(e) => updateParam('soilImprovementFixedCost', Math.max(0, Number(e.target.value) || 0))}
                        className={settingsInputClass}
                      />
                      <span className={settingsHintClass}>Kaya kırıcı (hidrolik çekiç) kiralama, zor nakliye vb. ek giderler.</span>
                    </div>
                  </div>
                </div>

                {/* 2. Enflasyon ve Risk Rezervi */}
                <div className={`p-4 rounded-xl border space-y-4 ${
                  isDark ? 'border-amber-800/60 bg-amber-950/30' : 'border-amber-100 bg-amber-50/20'
                }`}>
                  <div className={`flex items-center gap-2 pb-2 border-b ${
                    isDark ? 'border-amber-800/50' : 'border-amber-100'
                  }`}>
                    <span className={`text-sm font-extrabold ${isDark ? 'text-amber-200' : 'text-amber-950'}`}>
                      Enflasyon, Malzeme Artışı &amp; Risk Güvence Havuzu
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 py-2">
                        <input
                          type="checkbox"
                          id="hasInflationBuffer"
                          checked={!!params.hasInflationBuffer}
                          onChange={(e) => updateParam('hasInflationBuffer', e.target.checked)}
                          className="h-4 w-4 text-amber-600 focus:ring-amber-500 border-slate-400 rounded"
                        />
                        <label htmlFor="hasInflationBuffer" className={`text-xs font-bold cursor-pointer ${bodyText}`}>
                          Fiyat İstikrar Sigortası / Enflasyon Risk Payı Ekle
                        </label>
                      </div>
                      <p className={`text-[11px] leading-relaxed ${mutedText}`}>
                        Yapım süresi boyunca oluşabilecek beklenmedik demir, beton ve işçilik fiyat artışlarına karşı maliyeti sigortalayan emniyet payıdır. Projenin genel bütçesine eklenebilir veya devre dışı bırakılabilir.
                      </p>
                    </div>

                    {params.hasInflationBuffer && (
                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <label className={settingsLabelClass}>
                            Risk Payı Oranı (%)
                          </label>
                          <span className={`text-xs font-extrabold font-mono tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                            %{params.inflationBufferRate ?? 15}
                          </span>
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
                        <div className={`flex justify-between text-[9px] mt-1 ${mutedText}`}>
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

      {/* 3. BÜTÇE & SAPMA SİMÜLATÖRÜ (SEKME 3 ALTINDA) */}
      {activeCostTab === 'rates' && (
      <div className="w-full">
        {/* Bütçe & Enflasyon Simülatörü */}
        <div
          className={`p-5 rounded-2xl border transition-colors flex flex-col justify-between ${cardSurface}`}
        >
          {/* Header & Toggle Button */}
          <div className={`flex flex-wrap items-center justify-between gap-3 pb-3 border-b ${dividerBorder}`}>
            <button
              type="button"
              aria-expanded={isSimulatorOpen}
              onClick={() => setIsSimulatorOpen(!isSimulatorOpen)}
              className="flex items-center gap-2.5 text-left cursor-pointer group select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 rounded-lg"
            >
              <div className={`p-2 rounded-lg ${isDark ? 'bg-amber-500/15 text-amber-400' : 'bg-amber-100/80 text-amber-700'}`}>
                <TrendingUp className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className={`text-sm font-bold transition-colors ${headingText}`}>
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
                className={`min-h-9 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  isDark ? 'text-amber-300 hover:bg-slate-800' : 'text-zinc-800 hover:bg-stone-100'
                }`}
              >
                Simülatörü Aç
              </button>
            </div>
          )}
        </div>
      </div>
      )}

      {/* 4. D3 GRAFİK KIRILIMI (SEKME 1: ÖZET & GRAFİKLER) */}
      {activeCostTab === 'overview' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Grafik Alanı */}
        <div className={`lg:col-span-7 p-5 rounded-2xl border flex flex-col ${cardSurface}`}>
          <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 mb-3 ${dividerBorder}`}>
            <div>
              <h3 className={`text-sm font-bold flex items-center gap-2 ${headingText}`}>
                <Layers className={`w-4 h-4 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} aria-hidden="true" />
                İmalat Gruplarına Göre Maliyet Dağılımı
              </h3>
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
                        <span className={`text-xs font-bold font-mono tabular-nums mt-0.5 ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                          %{hoveredData.percent.toFixed(1)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className={`text-[10px] font-semibold uppercase tracking-wider ${mutedText}`}>Toplam Bütçe</span>
                        <span className={`text-base font-black tracking-tight mt-1 font-mono tabular-nums ${headingText}`}>
                          {sym}
                          {(totalSum * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                        </span>
                        <span className={`text-[10px] font-semibold mt-0.5 ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>Dilime tıklayın</span>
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
                        <span className={`w-2.5 h-2.5 rounded-xs inline-block ${isDark ? 'bg-zinc-200' : 'bg-zinc-900'}`} /> Malzeme
                      </span>
                      <span className={`flex items-center gap-1.5 ${mutedText}`}>
                        <span className="w-2.5 h-2.5 rounded-xs bg-amber-600 inline-block" /> İşçilik
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* İmalat grubu özeti (Tıklanabilir + Oran Çubuklu) */}
            <div className="flex-1 w-full flex flex-col gap-2">
              {costGroups.map((group) => {
                const percent = totalSum > 0 ? (group.total / totalSum) * 100 : 0;
                return (
                  <button
                    key={group.key}
                    type="button"
                    onClick={() => {
                      setSearchQuery(group.key);
                      setActiveCostTab('takeoff');
                    }}
                    title="Bu grubun kalemlerini Metraj & Kalemler sekmesinde aç"
                    className={`w-full text-left p-3 rounded-xl border text-xs space-y-1.5 transition-colors cursor-pointer ${
                      isDark
                        ? 'border-slate-800 bg-slate-950/60 hover:bg-slate-800/80 hover:border-slate-700'
                        : 'border-stone-200/80 bg-stone-50/75 hover:bg-stone-100/90 hover:border-stone-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: group.color }} aria-hidden="true" />
                        <span className={`font-bold text-xs truncate ${headingText}`}>{group.name}</span>
                      </div>
                      <div className="flex items-baseline gap-2 shrink-0 font-mono tabular-nums">
                        <span className={`font-bold text-xs ${headingText}`}>
                          {sym}
                          {(group.total * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                        </span>
                        <span className={`text-[11px] font-semibold ${mutedText}`}>%{percent.toFixed(1)}</span>
                      </div>
                    </div>
                    <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-stone-200/80'}`}>
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.min(100, percent)}%`, backgroundColor: group.color }}
                      />
                    </div>
                    <div className={`text-[10px] font-mono tabular-nums flex items-center justify-between ${mutedText}`}>
                      <span>
                        Malzeme %{group.total > 0 ? Math.round((group.material / group.total) * 100) : 0} · İşçilik %
                        {group.total > 0 ? Math.round((group.labor / group.total) * 100) : 0}
                      </span>
                      <span className={isDark ? 'text-amber-300' : 'text-zinc-600'}>Kalemleri gör →</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sağ Taraf: Malzeme vs İşçilik Detay Kırılımı */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className={`p-5 rounded-2xl border flex-1 flex flex-col justify-between ${cardSurface}`}>
            <div>
              <h3 className={`text-sm font-bold flex items-center gap-2 border-b pb-3 mb-3.5 ${dividerBorder} ${headingText}`}>
                <Briefcase className={`w-4 h-4 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} aria-hidden="true" />
                Malzeme &amp; İşçilik Dengesi
              </h3>

              {/* Yatay Malzeme / İşçilik Oran Çubuğu */}
              {(() => {
                const matShare = totalSum > 0 ? (totalMaterial / totalSum) * 100 : 50;
                const labShare = totalSum > 0 ? (totalLabor / totalSum) * 100 : 50;
                return (
                  <div className="mb-3.5 space-y-1.5">
                    <div className={`h-2.5 w-full rounded-full overflow-hidden flex ${isDark ? 'bg-slate-800' : 'bg-stone-200/80'}`}>
                      <div
                        style={{ width: `${matShare}%` }}
                        className={`${isDark ? 'bg-zinc-200' : 'bg-zinc-900'} transition-all duration-300`}
                        title={`Malzeme: %${matShare.toFixed(1)}`}
                      />
                      <div
                        style={{ width: `${labShare}%` }}
                        className="bg-amber-600 transition-all duration-300"
                        title={`İşçilik: %${labShare.toFixed(1)}`}
                      />
                    </div>
                    <div className={`flex items-center justify-between text-[11px] font-mono tabular-nums ${mutedText}`}>
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${isDark ? 'bg-zinc-200' : 'bg-zinc-900'}`} />
                        Malzeme <strong className={headingText}>%{matShare.toFixed(1)}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-600" />
                        İşçilik <strong className={headingText}>%{labShare.toFixed(1)}</strong>
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className={`p-3 border rounded-xl ${subSurface}`}>
                  <span className={`text-[10px] font-bold uppercase block ${mutedText}`}>Toplam Malzeme</span>
                  <span className={`text-sm font-black font-mono tabular-nums mt-0.5 block ${headingText}`}>
                    {sym}{(totalMaterial * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                  </span>
                </div>

                <div className={`p-3 border rounded-xl ${subSurface}`}>
                  <span className={`text-[10px] font-bold uppercase block ${mutedText}`}>Toplam İşçilik</span>
                  <span className={`text-sm font-black font-mono tabular-nums mt-0.5 block ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                    {sym}{(totalLabor * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                  </span>
                </div>
              </div>

              {/* İşçilik Kırılım Barları */}
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className={`font-medium ${bodyText}`}>Kaba İnşaat Ekipleri</span>
                    <span className={`font-bold font-mono tabular-nums ${headingText}`}>
                      {sym}{(roughLabor * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                  <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-stone-200/80'}`}>
                    <div
                      className={`${isDark ? 'bg-zinc-200' : 'bg-zinc-900'} h-full rounded-full transition-all`}
                      style={{ width: `${totalLabor > 0 ? (roughLabor / totalLabor) * 100 : 0}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className={`font-medium ${bodyText}`}>İnce İşçilik Ekipleri</span>
                    <span className={`font-bold font-mono tabular-nums ${headingText}`}>
                      {sym}{(fineLabor * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                  <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-stone-200/80'}`}>
                    <div
                      className="bg-emerald-600 h-full rounded-full transition-all"
                      style={{ width: `${totalLabor > 0 ? (fineLabor / totalLabor) * 100 : 0}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className={`font-medium ${bodyText}`}>
                      {commonLabor > 0 ? 'Tesisat, Montaj, SGK & Risk' : 'Tesisat, Montaj & SGK'}
                    </span>
                    <span className={`font-bold font-mono tabular-nums ${headingText}`}>
                      {sym}{((systemsLabor + officialLabor + commonLabor) * rate).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                  <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-stone-200/80'}`}>
                    <div
                      className="bg-amber-600 h-full rounded-full transition-all"
                      style={{ width: `${totalLabor > 0 ? ((systemsLabor + officialLabor + commonLabor) / totalLabor) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className={`border rounded-xl p-3 text-[11px] mt-4 flex items-start gap-2 ${subSurface}`}>
              <Info className={`w-4 h-4 shrink-0 mt-0.5 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
              <span>
                <strong className={headingText}>Rayiç Uyumluluğu:</strong> Hesaplamalar 2026 ÇŞİDB analiz formatına, SGK asgari işçilik oranlarına ve güncel piyasa malzeme girdi fiyatlarına göre modellenmiştir.
              </span>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* 5. METRAJ & KALEMLER (SEKME 2: CANLI EMTİA ARAMA & FİYAT DÜZENLEME) */}
      {activeCostTab === 'takeoff' && (
      <div className={`p-5 rounded-2xl border space-y-4 ${cardSurface}`}>
        <div className={`flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b ${dividerBorder}`}>
          <div className="flex items-center gap-2.5">
            <div
              className={`p-2 rounded-xl shrink-0 ${
                isDark ? 'bg-amber-400 text-zinc-950' : 'bg-zinc-900 text-amber-400'
              }`}
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className={`text-sm font-bold ${headingText}`}>
                Metraj, Emtia ve Kalem Listesi
              </h3>
              <p className={`text-xs mt-0.5 ${mutedText}`}>
                Kalem adı yazarak arayın veya kategori filtrelerini kullanın; kart üzerinden birim fiyatı kalıcı güncelleyebilirsiniz.
              </p>
            </div>
          </div>

          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-h-9 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors cursor-pointer self-start md:self-auto"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Aramayı Temizle</span>
            </button>
          )}
        </div>

        {/* Search input & tags */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${isDark ? 'text-amber-400' : 'text-stone-500'}`} aria-hidden="true" />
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
      )}
      </>

        {/* OTOPARK HARCI BİLGİ VE MEVZUAT BEYANI (KATLANABİLİR ÖZET) */}
        {activeCostTab === 'overview' && params.parkingFeeMode !== 'none' && (
          <details
            className={`rounded-2xl border overflow-hidden animate-fade-in ${cardSurface}`}
          >
            <summary
              className={`px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer select-none list-none ${
                isDark ? 'hover:bg-slate-800/50' : 'hover:bg-stone-50/80'
              }`}
            >
              <span className={`text-xs font-bold flex items-center gap-2 ${headingText}`}>
                <Car className={`w-4 h-4 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
                <span>Otopark Harcı Mevzuat Beyanı</span>
                <span className={`font-mono font-bold tabular-nums ${mutedText}`}>
                  · {results.parkingDeficientSpaces?.toLocaleString('tr-TR')} Eksik Araç ·{' '}
                  {sym}{(results.parkingFeeActual !== undefined ? results.parkingFeeActual * rate : 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                </span>
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                  params.parkingFeeMode === 'included'
                    ? isDark
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : isDark
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {params.parkingFeeMode === 'included' ? 'Teklife Dahil (Müteahhit)' : 'Teklife Hariç (İşveren)'}
              </span>
            </summary>

            <div className={`px-5 pb-4 pt-3 border-t space-y-3 ${dividerBorder}`}>
              <p className={`text-xs leading-relaxed ${bodyText}`}>
                Zorunlu otopark adedi <strong className={headingText}>{results.parkingRequiredSpaces?.toLocaleString('tr-TR')} araç</strong>, sağlanan otopark <strong className={headingText}>{params.providedParkingSpaces || 0} adet</strong> olup <strong className={headingText}>{results.parkingDeficientSpaces?.toLocaleString('tr-TR')} araçlık eksik otopark harcı</strong> hesaplanmıştır.
                {results.parkingFeeIsKentselDiscount && ' 6306 sayılı kanun kapsamında %75 kentsel dönüşüm indirimi uygulanmıştır.'}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className={`p-2.5 rounded-xl border space-y-0.5 ${subSurface}`}>
                  <span className={`text-[10px] font-semibold uppercase ${mutedText}`}>1 Araç Bedeli</span>
                  <div className={`text-xs font-black font-mono tabular-nums ${headingText}`}>
                    {sym}{(results.parkingBirimBedeli !== undefined ? results.parkingBirimBedeli * rate : 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                  </div>
                </div>
                <div className={`p-2.5 rounded-xl border space-y-0.5 ${subSurface}`}>
                  <span className={`text-[10px] font-semibold uppercase ${mutedText}`}>Eksik Araç</span>
                  <div className={`text-xs font-black font-mono tabular-nums ${headingText}`}>
                    {results.parkingDeficientSpaces?.toLocaleString('tr-TR')} Araç
                  </div>
                </div>
                <div className={`p-2.5 rounded-xl border space-y-0.5 ${subSurface}`}>
                  <span className={`text-[10px] font-semibold uppercase ${mutedText}`}>Toplam Harç</span>
                  <div className={`text-xs font-black font-mono tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                    {sym}{(results.parkingFeeActual !== undefined ? results.parkingFeeActual * rate : 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                  </div>
                </div>
                <div className={`p-2.5 rounded-xl border space-y-0.5 ${subSurface}`}>
                  <span className={`text-[10px] font-semibold uppercase ${mutedText}`}>Daire Başı Pay</span>
                  <div className={`text-xs font-black font-mono tabular-nums ${headingText}`}>
                    {sym}{(results.parkingFeePerFlat !== undefined ? results.parkingFeePerFlat * rate : 0).toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                  </div>
                </div>
              </div>
              <p className={`text-[11px] font-medium p-2.5 rounded-lg border ${
                params.parkingFeeMode === 'included'
                  ? isDark
                    ? 'text-emerald-200 bg-emerald-950/40 border-emerald-800/60'
                    : 'text-emerald-800 bg-emerald-50 border-emerald-200'
                  : isDark
                  ? 'text-amber-200 bg-amber-950/40 border-amber-800/60'
                  : 'text-amber-800 bg-amber-50 border-amber-200'
              }`}>
                {params.parkingFeeMode === 'included'
                  ? 'Bu tutar resmi idari harçlar kapsamında müteahhit teklif bütçesine dahil edilmiştir.'
                  : 'Bu tutar teklif genel toplamına dahil edilmemiştir; ruhsat aşamasında işveren tarafından belediyeye ödenir.'}
              </p>
            </div>
          </details>
        )}

    </div>
  );
};
