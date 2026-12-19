import { ProjectParams, CalculationResult, FlatCalcResult, CashFlowRow, FlatItem, FloorStructureSummary, UnitBreakdownSummary, LandownerItem, OwnerConsolidatedSummary } from '../types';
import { calculateNetDebt } from './debtUtils';
import { DEFAULT_CUSTOM_FACADES_4, calculateFootprint, FootprintCalculationResult } from './footprintUtils';
import { getAcOptionById } from './acOptions';
import { getCompletedProjectsText } from './completedProjectsData';
import {
  calculateWeightedLandShares,
  normalizeLandShareDenominator,
  normalizeShopLandShareCoefficient,
} from './ek1LandShareEngine';
import {
  computeBalancedLandownerLandAreasPrecise,
  resolveExactLandownerSharePercent,
  resolveEffectiveLandownerShares,
  distributeIntegerTotalByWeights,
} from './landownerRegistryEngine';

export function isPlaceholderOwnerName(name?: string | null): boolean {
  if (!name) return true;
  const trimmed = name.trim();
  if (!trimmed) return true;
  return /^(kat maliki|daire sahibi|malik|dükkan|dukkan|zemin dükkan|zemin \+ bodrum dükkân|bodrum|1\. bodrum)/i.test(trimmed);
}

export function resolveCanonicalFlatOwnerIdentity(
  flat: Pick<FlatItem, 'id' | 'ownerId' | 'name' | 'tc'>,
  landowners?: readonly LandownerItem[]
): {
  ownerKey: string;
  ownerId?: string;
  displayName: string;
  tcOrTaxNo?: string;
  sharePercent?: number;
  primaryGrantFlatId?: number;
  primaryCreditFlatId?: number;
} {
  const ownersList = Array.isArray(landowners) ? landowners : [];
  const trimmedTc = (flat.tc || '').trim();
  const isDefaultTc = !trimmedTc || trimmedTc === '-' || /^1000000000\d+$/.test(trimmedTc);
  if (flat.ownerId && flat.ownerId.trim()) {
    const matched = ownersList.find((o) => o.id === flat.ownerId);
    if (matched) {
      const displayName = matched.companyName?.trim()
        ? `${matched.name} (${matched.companyName.trim()})`
        : matched.name || flat.name || 'Malik';
      return {
        ownerKey: `ownerId:${matched.id}`,
        ownerId: matched.id,
        displayName,
        tcOrTaxNo: matched.tcOrTaxNo?.trim() || (!isDefaultTc ? trimmedTc : undefined),
        sharePercent: matched.sharePercent,
        primaryGrantFlatId: matched.primaryGrantFlatId,
        primaryCreditFlatId: matched.primaryCreditFlatId,
      };
    }
    return {
      ownerKey: `ownerId:${flat.ownerId.trim()}`,
      ownerId: flat.ownerId.trim(),
      displayName: flat.name || `Kat Maliki ${flat.id}`,
      tcOrTaxNo: !isDefaultTc ? trimmedTc : undefined,
    };
  }
  if (!isDefaultTc) {
    const matchedByTc = ownersList.find((o) => (o.tcOrTaxNo || '').trim() === trimmedTc);
    if (matchedByTc) {
      return {
        ownerKey: `ownerId:${matchedByTc.id}`,
        ownerId: matchedByTc.id,
        displayName: matchedByTc.name || flat.name,
        tcOrTaxNo: matchedByTc.tcOrTaxNo || trimmedTc,
        sharePercent: matchedByTc.sharePercent,
        primaryGrantFlatId: matchedByTc.primaryGrantFlatId,
        primaryCreditFlatId: matchedByTc.primaryCreditFlatId,
      };
    }
    return {
      ownerKey: `tc:${trimmedTc}`,
      displayName: flat.name || `Kat Maliki ${flat.id}`,
      tcOrTaxNo: trimmedTc,
    };
  }

  const trimmedName = (flat.name || '').trim();
  if (trimmedName && !isPlaceholderOwnerName(trimmedName)) {
    const lowerName = trimmedName.toLocaleLowerCase('tr-TR');
    const matchedByName = ownersList.find(
      (o) => (o.name || '').trim().toLocaleLowerCase('tr-TR') === lowerName
    );
    if (matchedByName) {
      return {
        ownerKey: `ownerId:${matchedByName.id}`,
        ownerId: matchedByName.id,
        displayName: matchedByName.name,
        tcOrTaxNo: matchedByName.tcOrTaxNo || flat.tc,
        sharePercent: matchedByName.sharePercent,
        primaryGrantFlatId: matchedByName.primaryGrantFlatId,
        primaryCreditFlatId: matchedByName.primaryCreditFlatId,
      };
    }
    return {
      ownerKey: `name:${lowerName}`,
      displayName: trimmedName,
      tcOrTaxNo: !isDefaultTc ? trimmedTc : undefined,
    };
  }

  // Also check if name is "Malik X" matching a registered landowner named "Malik X"
  if (trimmedName) {
    const lowerName = trimmedName.toLocaleLowerCase('tr-TR');
    const matchedByExactName = ownersList.find(
      (o) => (o.name || '').trim().toLocaleLowerCase('tr-TR') === lowerName
    );
    if (matchedByExactName) {
      return {
        ownerKey: `ownerId:${matchedByExactName.id}`,
        ownerId: matchedByExactName.id,
        displayName: matchedByExactName.name,
        tcOrTaxNo: matchedByExactName.tcOrTaxNo || flat.tc,
        sharePercent: matchedByExactName.sharePercent,
        primaryGrantFlatId: matchedByExactName.primaryGrantFlatId,
        primaryCreditFlatId: matchedByExactName.primaryCreditFlatId,
      };
    }
  }

  return {
    ownerKey: `flat:${flat.id}`,
    displayName: flat.name || `Kat Maliki ${flat.id}`,
    tcOrTaxNo: !isDefaultTc ? trimmedTc : undefined,
  };
}

/**
 * Bodrum katın zemin dükkâna bağlı eklenti mi yoksa ayrı bağımsız bölüm mü olduğunu
 * tek kaynaktan çözümler.
 * - `basementLinkedToShop === true`: bodrum dükkâna bağlıdır, ayrı bölüm sayılmaz ve brüt alanı dükkâna eklenir.
 * - `basementLinkedToShop === false`: bodrum ayrı bağımsız bölüm olarak üretilir (otopark hariç).
 * - `basementLinkedToShop === undefined`: eski kayıtlarla geriye dönük uyumluluk (shopLocation / basementConfig / basementPurpose).
 */
export function resolveBasementLinkageMode(options: {
  hasGroundFloorShop?: boolean;
  basementCount?: number;
  basementLinkedToShop?: boolean;
  shopLocation?: ProjectParams['shopLocation'];
  basementConfig?: ProjectParams['basementConfig'];
  basementPurpose?: string;
}): {
  hasLinkedBasementShopAnnex: boolean;
  hasSeparateBasementUnits: boolean;
} {
  const hasBasement = (options.basementCount || 0) > 0;
  const hasShop = Boolean(options.hasGroundFloorShop);
  const hasExplicitConfig =
    Array.isArray(options.basementConfig) && options.basementConfig.length > 0;
  const hasConfigSeparateUnits =
    hasExplicitConfig &&
    options.basementConfig!.some(
      (u) => u.type === 'commercial_shop' || u.type === 'residential'
    );
  const hasConfigShopStorage =
    hasExplicitConfig && options.basementConfig!.some((u) => u.type === 'shop_storage');

  if (!hasBasement) {
    return {
      hasLinkedBasementShopAnnex: false,
      hasSeparateBasementUnits: false,
    };
  }

  if (options.basementLinkedToShop === true) {
    return {
      hasLinkedBasementShopAnnex: hasShop,
      hasSeparateBasementUnits: hasConfigSeparateUnits,
    };
  }

  if (options.basementLinkedToShop === false) {
    return {
      hasLinkedBasementShopAnnex: false,
      hasSeparateBasementUnits: hasExplicitConfig
        ? hasConfigSeparateUnits
        : options.basementPurpose !== 'parking',
    };
  }

  // Geriye dönük uyumlu varsayılan çözümleme
  const hasLinkedBasementShopAnnex = Boolean(
    hasShop && (options.shopLocation === 'both' || hasConfigShopStorage)
  );
  const hasSeparateBasementUnits = hasExplicitConfig
    ? hasConfigSeparateUnits
    : !hasLinkedBasementShopAnnex &&
      (options.basementPurpose === 'commercial_shop' ||
        options.basementPurpose === 'residential' ||
        options.basementPurpose === 'shop');

  return {
    hasLinkedBasementShopAnnex,
    hasSeparateBasementUnits,
  };
}

export interface FacadeCantileverDetail {
  index: number;
  name: string;
  length: number;
  isAdjacent: boolean;
  isBlind: boolean;
  cantileverDepth: number;
  addedArea: number;
}

export interface CantileverCalculationResult {
  upperFloorArea: number;
  singleFloorDiff: number;
  facades: FacadeCantileverDetail[];
  totalCantileverArea: number;
}

/**
  * Projede seçilen demir donatı çeliği tipinin görünen adını döndürür
  */
export function getSteelTypeName(params: Partial<ProjectParams>): string {
  if (params.steelType === 'custom' && params.customSteelTypeName) {
    return params.customSteelTypeName;
  }
  switch (params.steelType) {
    case 'b500c_nervurlu':
      return 'B500C / S500 Yüksek Süneklikli Deprem Çeliği (Q8-Q32)';
    case 'hasir_celik':
      return 'Q Tipi Çelik Hasır Mesh Donatısı (B500A)';
    case 'epoxy_coated':
      return 'Epoksi Kaplamalı Korozyon Korumalı Donatı Çeliği';
    case 'stainless':
      return '316L Paslanmaz Çelik İnşaat Donatısı';
    case 'st37_flat':
      return 'ST37 / S235 Yapısal Çelik Profil & Karkas';
    case 's420_nervurlu':
    default:
      return 'Nervürlü İnşaat Demiri (S420 / B450C Q8-Q32 Malzeme)';
  }
}

/**
  * Projede seçilen beton sınıfının görünen adını döndürür
  */
export function getConcreteGradeName(params: Partial<ProjectParams>): string {
  if (params.concreteGrade === 'custom' && params.customConcreteGradeName) {
    return params.customConcreteGradeName;
  }
  switch (params.concreteGrade) {
    case 'c35_45':
      return 'Hazır Beton (C35/45 Yüksek Dayanımlı KDV & Pompa Dahil)';
    case 'c40_50':
      return 'Hazır Beton (C40/50 Özel Deprem/Perde Betonu KDV & Pompa Dahil)';
    case 'c50_60':
      return 'Hazır Beton (C50/60 Ultra Yüksek Dayanımlı KDV & Pompa Dahil)';
    case 'c25_30':
      return 'Hazır Beton (C25/30 Standart Sınıf KDV & Pompa Dahil)';
    case 'c30_37':
    default:
      return 'Hazır Beton (C30/37 Sınıfı KDV & Pompa Dahil)';
  }
}

/**
 * Dinamik Konsol Çıkma ve Kat Alanı Hesaplayıcı
 * L-Tipi (6 cephe), U-Tipi (8 cephe), Çokgen (N cephe) ve 4 cepheli yapılarda
 * bitişik nizam ve kör cephe kurallarını (İmar Mevzuatı Md. 41) dikkate alarak
 * her cephenin konsol çıkmasını ve 1. kattan itibaren oluşan kat alanını hesaplar.
 */
export function calculateCantileverDetails(
  params: Partial<ProjectParams>,
  activeBaseArea?: number,
  footprintCalc?: FootprintCalculationResult
): CantileverCalculationResult {
  const calc = footprintCalc || calculateFootprint(params.footprintInputMode, params as ProjectParams);
  const baseArea = activeBaseArea !== undefined && activeBaseArea > 0 ? activeBaseArea : (calc.area || 100);

  const sides = (calc.sidesList && calc.sidesList.length > 0) ? calc.sidesList : [
    { name: '1. Ön Cephe', length: calc.effectiveWidth || 14 },
    { name: '2. Sağ Yan Cephe', length: calc.effectiveDepth || 18 },
    { name: '3. Arka Cephe', length: calc.effectiveWidth || 14 },
    { name: '4. Sol Yan Cephe', length: calc.effectiveDepth || 18 },
  ];

  const totalSides = sides.length;
  const hasCantilever = !!params.hasCantilever;
  const defaultDepth = params.cantileverDepth || 1.2;
  const direction = params.cantileverDirection || 'front_back';

  const facadeDetails: FacadeCantileverDetail[] = sides.map((side, idx) => {
    const cfg = params.facadeConfigs?.[idx];
    const isAdjacent = !!(cfg && (cfg.isAdjacent === true || cfg.isBlankWall === true || (cfg as any).isBlind === true));
    const isZeroWindowBlind = !!(cfg && cfg.windowCountPerFloor === 0);
    const isBlind = isAdjacent || isZeroWindowBlind;
    const len = side.length || cfg?.length || 10;

    let depth = 0;
    if (hasCantilever && !isBlind && defaultDepth > 0) {
      if (params.facadeCantilevers && params.facadeCantilevers[idx] !== undefined) {
        depth = Math.max(0, params.facadeCantilevers[idx]);
      } else if (direction === 'all' || direction === 'open_facades') {
        depth = defaultDepth;
      } else if (direction === 'front') {
        const isEntrance = idx === (params.mainEntranceFacadeIndex || 0) || !!cfg?.isEntrance || idx === 0;
        depth = isEntrance ? defaultDepth : 0;
      } else if (direction === 'front_back') {
        const isEntrance = idx === (params.mainEntranceFacadeIndex || 0) || !!cfg?.isEntrance || idx === 0;
        const isBack = totalSides === 4
          ? idx === 2
          : (idx === Math.floor(totalSides / 2) || (side.name && side.name.toLowerCase().includes('arka')));
        depth = (isEntrance || isBack) ? defaultDepth : 0;
      } else if (direction === 'custom') {
        depth = cfg?.cantileverDepth !== undefined ? cfg.cantileverDepth : 0;
      }
    }

    const addedArea = Math.round(len * depth * 100) / 100;
    return {
      index: idx,
      name: cfg?.name || side.name,
      length: len,
      isAdjacent,
      isBlind,
      cantileverDepth: depth,
      addedArea,
    };
  });

  let singleFloorDiff = 0;
  if (hasCantilever) {
    if (totalSides === 4 && (params.footprintInputMode === 'dimensions' || params.footprintInputMode === 'directArea' || !params.footprintInputMode)) {
      // Classic 4-wall box calculation
      const fC = facadeDetails[0]?.cantileverDepth || 0;
      const rC = facadeDetails[1]?.cantileverDepth || 0;
      const bC = facadeDetails[2]?.cantileverDepth || 0;
      const lC = facadeDetails[3]?.cantileverDepth || 0;
      const w = calc.effectiveWidth || 10;
      const d = calc.effectiveDepth || 10;
      const boxArea = (w + lC + rC) * (d + fC + bC);
      singleFloorDiff = Math.max(0, Math.round((boxArea - (w * d)) * 100) / 100);
    } else {
      // Polygon, L-Shape (6 facades), U-Shape (8 facades)
      const stripsArea = facadeDetails.reduce((sum, f) => sum + f.addedArea, 0);
      let cornerBonus = 0;
      for (let i = 0; i < totalSides; i++) {
        const nextIdx = (i + 1) % totalSides;
        // Skip concave inner corners for L-shape (inner notch)
        const isInnerNotch = totalSides === 6 && (i === 2 || i === 3);
        if (!isInnerNotch && facadeDetails[i].cantileverDepth > 0 && facadeDetails[nextIdx].cantileverDepth > 0) {
          cornerBonus += facadeDetails[i].cantileverDepth * facadeDetails[nextIdx].cantileverDepth;
        }
      }
      singleFloorDiff = Math.round((stripsArea + cornerBonus) * 100) / 100;
    }
  }

  const upperFloorArea = Math.round((baseArea + singleFloorDiff) * 100) / 100;
  const upperFloorsCount = Math.max(0, (params.floorCount || 5) - 1);
  const totalCantileverArea = Math.round(singleFloorDiff * upperFloorsCount * 100) / 100;

  return {
    upperFloorArea,
    singleFloorDiff,
    facades: facadeDetails,
    totalCantileverArea,
  };
}

export const DEFAULT_PARAMS: ProjectParams = {
  projectName: 'Müşteri / Proje Adı Belirtilmedi',
  projectType: 'kentsel',
  basementPurpose: 'shelter_depot',
  roofAtticType: 'duplex_unified',
  projectAddress: 'İstanbul, Fatih Kocamustafapaşa Mah. 1024 Ada 15 Parsel',
  landArea: 350,
  manualFlatUnitPrice: 0,
  manualShopUnitPrice: 0,
  durationOption: 'manual',
  manualMonths: 14,
  transformationStatus: 'currentSupport',
  projectModel: 'cash',
  baseBuildArea: 100,
  floorCount: 5,
  flatCount: 10,
  contractorShareRate: 50,
  buildingType: 'standard',
  roomType: '3+1',
  usdRate: 48.24,
  costMultiplier: 1.0,
  profitRate: 0,
  isOfferAccepted: false,
  proposalStatus: 'draft',

  // Zemin ve Enflasyon Varsayılan Değerleri
  soilType: 'solid',
  hasSoilImprovement: false,
  soilImprovementType: 'none',
  soilImprovementCostPerBaseM2: 1800,
  soilImprovementFixedCost: 0,
  hasInflationBuffer: false,
  inflationBufferRate: 15, // %15 varsayılan risk/enflasyon payı

  // Taban Oturumu ve Çoklu Cephe Seçenekleri
  footprintInputMode: 'directArea',
  facadeWidth: 14.0,
  facadeDepth: 18.0,
  backFacadeLength: 14.0,
  leftFacadeLength: 18.0,
  customFacadeCount: 4,
  customFacades: DEFAULT_CUSTOM_FACADES_4,
  lShapeFrontMain: 16.0,
  lShapeDepthMain: 20.0,
  lShapeRecessFront: 6.0,
  lShapeRecessDepth: 8.0,

  // Dükkan / Ticari Seçeneği
  hasGroundFloorShop: false,
  shopCount: 1,
  shopHeight: 3.80,

  // Çıkma / Tabla Konsolu (1. Kattan sonra tabla çıkması)
  hasCantilever: false,
  cantileverDepth: 1.20,
  cantileverDirection: 'front_back',

  // Mimari Çatı ve Kütle Özellikleri
  roofType: 'gable',
  basementCount: 1,
  floorHeight: 2.90,
  flatsPerFloor: 2,
  facadeStyle: 'wood_anthracite',
  balconyDepth: 1.40,
  elevatorCount: 1,

  // Otopark Harcı Hesaplama Parametreleri
  parkingFeeMode: 'excluded',
  parkingLandTaxValue: 12000,
  parkingBuildingCostValue: 9000,
  parkingRegionalRatio: 80,
  providedParkingSpaces: 0,

  // İnovatif Seçenekler Varsayılan Değerleri
  hasUnderfloorHeating: false,
  hasWaterFiltration: false,
  hasAcOption: false,
  acType: '18k_btu',
  acCustomPricePerFlat: 39500,
  acScope: 'all_units',
  hasThermostaticShowerMixer: false,
  thermostaticMixerPricePerFlat: 6500,
  hasLinearShowerDrain: false,
  linearDrainPricePerFlat: 2800,
  hasSmartDoorLock: false,
  smartDoorLockPricePerFlat: 8500,
  hasGenerator: false,
  generatorScope: 'common_areas',
  generatorPrice: undefined,
  hasPorcelainCountertop: false,
  porcelainCountertopPricePerFlat: 25000,

  // Cost items
  costNotaryContract: 40000,
  costCompany: 50000,
  priceProjectPermit: 580,
  priceSgk: 460,
  costInsurance: 35000,
  costSalesMarketing: 30000,
  manualEqualExtraCost: 0,
  manualEqualExtraCostLabel: 'Malik Ortak Ek Gideri',
  additionalOfferClauses: [
    'Teklifimiz, resmi onayların alınmasını müteakip başlanacak inşaat ruhsat tarihinden itibaren geçerlidir.',
    'Sözleşme tarihinde yürürlükte olan resmi vergi ve harç oranlarındaki değişiklikler hakedişlere yansıtılacaktır.'
  ],

  // Kaba insaat (2026 Güncel Piyasa & ÇŞİDB Rayiçleri)
  priceConcrete: 3850,
  priceSteel: 36200,
  priceSteelLabor: 4800,
  useTotalLaborPrice: false,
  totalLaborUnitPrice: 1100,
  priceBrickMaterial: 240,
  priceBrickLabor: 420,
  priceFormworkLabor: 1100,
  priceExcavation: 320,
  costKabaWork: 2200,

  // Ince insaat & Sistemler
  costElevator: 350000,
  priceSmartHome: 15000,
  costIntercom: 50000,
  priceGas: 65000,
  pricePlumbing: 75000,
  priceElectric: 60000,
  pricePvc: 4800,
  priceTiles: 850,
  priceKitchen: 135000,
  priceDoors: 85000,
  pricePaintPlaster: 520,

  includeProfitOwner: 'yes',
  paymentPlanType: 'stages',
  installmentCount: 12,
  installmentIntervalMonths: 1,
  stage1Pay: 10,
  stage2Pay: 25,
  stage3Pay: 30,
  stage4Pay: 25,
  stage5Pay: 10,

  landownerCount: 10,
  landowners: Array.from({ length: 10 }, (_, i) => ({
    id: `owner_auto_${i + 1}`,
    name: `Malik ${i + 1}`,
    tcOrTaxNo: '',
    phone: '',
    landShareNumerator: 100,
    landShareDenominator: 1000,
    sharePercent: 10,
    existingUnitInfo: `${i + 1}. Hak Sahibi`,
    specialAgreement: '',
  })),
  flats: [
    { id: 1, ownerId: 'owner_auto_1', name: 'Malik 1', tc: '', area: 50, landShareNumerator: 100, landShareDenominator: 1000, downPayment: 0, useTransformationCredit: true, useGrant: true, useCredit: false },
    { id: 2, ownerId: 'owner_auto_2', name: 'Malik 2', tc: '', area: 50, landShareNumerator: 100, landShareDenominator: 1000, downPayment: 0, useTransformationCredit: true, useGrant: true, useCredit: false },
    { id: 3, ownerId: 'owner_auto_3', name: 'Malik 3', tc: '', area: 50, landShareNumerator: 100, landShareDenominator: 1000, downPayment: 0, useTransformationCredit: true, useGrant: true, useCredit: false },
    { id: 4, ownerId: 'owner_auto_4', name: 'Malik 4', tc: '', area: 50, landShareNumerator: 100, landShareDenominator: 1000, downPayment: 0, useTransformationCredit: true, useGrant: true, useCredit: false },
    { id: 5, ownerId: 'owner_auto_5', name: 'Malik 5', tc: '', area: 50, landShareNumerator: 100, landShareDenominator: 1000, downPayment: 0, useTransformationCredit: true, useGrant: true, useCredit: false },
    { id: 6, ownerId: 'owner_auto_6', name: 'Malik 6', tc: '', area: 50, landShareNumerator: 100, landShareDenominator: 1000, downPayment: 0, useTransformationCredit: true, useGrant: true, useCredit: false },
    { id: 7, ownerId: 'owner_auto_7', name: 'Malik 7', tc: '', area: 50, landShareNumerator: 100, landShareDenominator: 1000, downPayment: 0, useTransformationCredit: true, useGrant: true, useCredit: false },
    { id: 8, ownerId: 'owner_auto_8', name: 'Malik 8', tc: '', area: 50, landShareNumerator: 100, landShareDenominator: 1000, downPayment: 0, useTransformationCredit: true, useGrant: true, useCredit: false },
    { id: 9, ownerId: 'owner_auto_9', name: 'Malik 9', tc: '', area: 50, landShareNumerator: 100, landShareDenominator: 1000, downPayment: 0, useTransformationCredit: true, useGrant: true, useCredit: false },
    { id: 10, ownerId: 'owner_auto_10', name: 'Malik 10', tc: '', area: 50, landShareNumerator: 100, landShareDenominator: 1000, downPayment: 0, useTransformationCredit: true, useGrant: true, useCredit: false },
  ],
  companyCompletedProjects: getCompletedProjectsText(),
};

/**
 * Sıfırdan yeni bir proje oluşturulurken kullanılacak fabrika ayarları
 */
export function getInitialProjectParams(customAddress = 'Yeni Kentsel Dönüşüm Projesi'): ProjectParams {
  const initialCount = 10;
  const equalShare = parseFloat((100 / initialCount).toFixed(2));
  const equalNum = Math.round(1000 / initialCount);
  const initialLandowners: LandownerItem[] = Array.from({ length: initialCount }, (_, i) => ({
    id: `owner_auto_${i + 1}`,
    name: `Malik ${i + 1}`,
    tcOrTaxNo: '',
    phone: '',
    landShareNumerator: equalNum,
    landShareDenominator: 1000,
    sharePercent: equalShare,
    existingUnitInfo: `${i + 1}. Hak Sahibi`,
    specialAgreement: '',
  }));

  return {
    ...DEFAULT_PARAMS,
    projectName: '',
    projectAddress: customAddress,
    landArea: 100,
    baseBuildArea: 100,
    facadeWidth: 10.0,
    facadeDepth: 10.0,
    backFacadeLength: 10.0,
    leftFacadeLength: 10.0,
    floorCount: 5,
    flatsPerFloor: 2,
    flatCount: initialCount,
    hasGroundFloorShop: false,
    shopCount: 0,
    basementCount: 1,
    isOfferAccepted: false,
    proposalStatus: 'draft',
    landownerCount: initialCount,
    landowners: initialLandowners,
    flats: generateInitialFlats(100, 5, initialCount, 'currentSupport'),
    existingBuildings: [],
  };
}

export function generateInitialFlats(baseArea: number, floorCount: number, flatCount: number, transStatus: string) {
  const total = baseArea * floorCount;
  const avg = flatCount > 0 ? parseFloat((total / flatCount).toFixed(1)) : 100;
  const denom = 1000;
  let shareAcc = 0;
  return Array.from({ length: flatCount }, (_, i) => {
    const isLast = i === flatCount - 1;
    const shareNum = isLast
      ? Math.max(0, denom - shareAcc)
      : Math.round(denom / Math.max(1, flatCount));
    shareAcc += shareNum;
    return {
      id: i + 1,
      ownerId: `owner_auto_${i + 1}`,
      name: `Malik ${i + 1}`,
      tc: '',
      area: avg,
      landShareNumerator: shareNum,
      landShareDenominator: denom,
      downPayment: 0,
      useTransformationCredit: transStatus !== 'none',
      useGrant: transStatus !== 'none',
      useCredit: false,
    };
  });
}

export function synchronizeFlats(
  flats: FlatItem[] = [],
  flatCount: number,
  baseBuildArea: number,
  floorCount: number,
  transStatus: string,
  roofType?: ProjectParams['roofType'],
  flatsPerFloor: number = 2,
  mansardFlatCount?: number,
  roofAtticArea: number = 0,
  hasGroundFloorShop?: boolean,
  shopCount: number = 1,
  upperFloorArea?: number,
  basementPurpose?: string,
  basementShopCount: number = 1,
  basementCount: number = 1,
  basementConfig?: ProjectParams['basementConfig'],
  shopLocation?: ProjectParams['shopLocation'],
  shopArea?: number,
  shopBasementAnnexArea?: number,
  totalLandShareDenominator?: number,
  shopLandShareCoefficient?: number,
  basementLinkedToShop?: boolean
): FlatItem[] {
  const { hasLinkedBasementShopAnnex, hasSeparateBasementUnits: hasBasementCommercial } =
    resolveBasementLinkageMode({
      hasGroundFloorShop,
      basementCount,
      basementLinkedToShop,
      shopLocation,
      basementConfig,
      basementPurpose,
    });

  let activeBasementShopCount = 0;
  const basementUnits: { type: FlatItem['flatType']; name: string; description: string }[] = [];

  if (basementConfig && basementConfig.length > 0 && (basementCount || 0) > 0) {
    basementConfig.forEach((unit) => {
      // Ortak alanlar (sığınak, otopark, depo) ve zemin dükkâna bağlı bodrum eklentisi (shop_storage)
      // ayrı bağımsız bölüm olarak üretilmez.
      if (unit.type === 'residential' || unit.type === 'commercial_shop') {
        for (let j = 0; j < unit.count; j++) {
          const flatType: FlatItem['flatType'] =
            unit.type === 'residential' ? 'basement_flat' : 'basement_shop';
          const defaultName = `Malik ${basementUnits.length + 1}`;
          const defaultDesc =
            unit.type === 'residential'
              ? '1. Bodrum Kat Konut Bağımsız Bölüm (Daire)'
              : '1. Bodrum Kat Ticari Bağımsız Bölüm (İşyeri/Dükkan)';

          basementUnits.push({
            type: flatType,
            name: defaultName,
            description: unit.description || defaultDesc,
          });
        }
      }
    });
    activeBasementShopCount = basementUnits.length;
  } else {
    activeBasementShopCount = hasBasementCommercial ? Math.max(1, basementShopCount || 1) : 0;
    for (let j = 0; j < activeBasementShopCount; j++) {
      basementUnits.push({
        type: basementPurpose === 'residential' ? 'basement_flat' : 'basement_shop',
        name: `Malik ${j + 1}`,
        description:
          basementPurpose === 'residential'
            ? '1. Bodrum Kat Konut Bağımsız Bölüm (Daire)'
            : '1. Bodrum Kat Ticari Bağımsız Bölüm (İşyeri/Dükkan)',
      });
    }
  }

  const activeShopCount = hasGroundFloorShop ? Math.max(1, shopCount || 1) : 0;
  const isMansard = roofType === 'mansard';
  const isDuplex = roofType === 'duplex';

  // Mansart çatı kuralı: Mansart SADECE en üst katta (çatı katında) yer alır.
  const extraMansardFlats = isMansard
    ? mansardFlatCount && mansardFlatCount > 0
      ? mansardFlatCount
      : Math.max(1, flatsPerFloor)
    : 0;

  const resFloors = hasGroundFloorShop ? Math.max(0, floorCount - 1) : floorCount;

  const standardResidentialUnits = resFloors * flatsPerFloor;
  const calculatedTotalUnits =
    activeBasementShopCount + standardResidentialUnits + activeShopCount + extraMansardFlats;
  const newCount = Math.max(1, flatCount || calculatedTotalUnits);

  const effectiveUpperFloorArea =
    upperFloorArea && upperFloorArea > 0 ? upperFloorArea : baseBuildArea;

  // Dükkan / Bodrum başına alanlar
  const basementShopAvg =
    activeBasementShopCount > 0
      ? parseFloat((baseBuildArea / activeBasementShopCount).toFixed(2))
      : 0;

  const groundShopBaseAvg =
    activeShopCount > 0
      ? shopArea && shopArea > 0
        ? parseFloat(shopArea.toFixed(2))
        : parseFloat((baseBuildArea / activeShopCount).toFixed(2))
      : 0;

  const shopAnnexAvg =
    activeShopCount > 0 && hasLinkedBasementShopAnnex
      ? shopBasementAnnexArea && shopBasementAnnexArea > 0
        ? parseFloat(shopBasementAnnexArea.toFixed(2))
        : basementLinkedToShop === true
        ? parseFloat((baseBuildArea / activeShopCount).toFixed(2))
        : parseFloat((groundShopBaseAvg * 0.5).toFixed(2))
      : 0;

  const shopAvg = parseFloat((groundShopBaseAvg + shopAnnexAvg).toFixed(2));

  // Kural: 1 katta N daire varsa (örn. 2 daire), o katın alanı eşit olarak kattaki daire sayısına bölünür
  const normalFloorFlatAvg = parseFloat(
    (effectiveUpperFloorArea / Math.max(1, flatsPerFloor)).toFixed(2)
  );
  const groundFloorResFlatAvg = parseFloat(
    (baseBuildArea / Math.max(1, flatsPerFloor)).toFixed(2)
  );

  // Mansart bağımsız bölüm alanı
  const mansardAvg =
    extraMansardFlats > 0
      ? roofAtticArea > 0
        ? parseFloat((roofAtticArea / extraMansardFlats).toFixed(2))
        : parseFloat(((effectiveUpperFloorArea * 0.7) / extraMansardFlats).toFixed(2))
      : 0;

  // Dubleks için son kattaki dairelere eklenen çatı teras alanı
  const duplexCount = Math.min(Math.max(1, flatsPerFloor), standardResidentialUnits);
  const duplexAddArea =
    isDuplex && roofAtticArea > 0 ? parseFloat((roofAtticArea / duplexCount).toFixed(2)) : 0;

  type SyncUnitCategory = 'basement' | 'shop' | 'residential';
  const getSyncUnitCategory = (f: FlatItem | undefined): SyncUnitCategory => {
    if (!f) return 'residential';
    const ft = f.flatType;
    if (
      ft === 'basement_shop' ||
      ft === 'basement_flat' ||
      ft === 'shelter' ||
      ft === 'parking' ||
      ft === 'storage'
    ) {
      return 'basement';
    }
    if (ft === 'shop') {
      return 'shop';
    }
    return 'residential';
  };

  const existingByCategory: Record<SyncUnitCategory, FlatItem[]> = {
    basement: [],
    shop: [],
    residential: [],
  };
  for (const existingItem of flats) {
    if (!existingItem) continue;
    existingByCategory[getSyncUnitCategory(existingItem)].push(existingItem);
  }

  const prefixCountsShifted =
    existingByCategory.basement.length !== activeBasementShopCount ||
    existingByCategory.shop.length !== activeShopCount;
  const catCursor: Record<SyncUnitCategory, number> = {
    basement: 0,
    shop: 0,
    residential: 0,
  };

  const rawSynchronized: FlatItem[] = Array.from({ length: newCount }, (_, i) => {
    const isBasementShopFlat = activeBasementShopCount > 0 && i < activeBasementShopCount;
    const groundShopIndex = i - activeBasementShopCount;
    const isShopFlat =
      activeShopCount > 0 && groundShopIndex >= 0 && groundShopIndex < activeShopCount;
    const targetCategory: SyncUnitCategory = isBasementShopFlat
      ? 'basement'
      : isShopFlat
      ? 'shop'
      : 'residential';
    const idxInCategory = catCursor[targetCategory]++;

    // Aynı bağımsız bölüm kategorisi (bodrum / dükkan / konut) içinde eşleştir;
    // farklı bir birimin alanını veya malik kaydını asla başka kategoriye kopyalama.
    const existing = !prefixCountsShifted
      ? flats.find((f) => f.id === i + 1 && getSyncUnitCategory(f) === targetCategory) ||
        existingByCategory[targetCategory][idxInCategory]
      : existingByCategory[targetCategory][idxInCategory];
    const isMansardFlat = isMansard && i >= newCount - extraMansardFlats;
    const residentialIdx = i - activeBasementShopCount - activeShopCount;
    const isDuplexFlat =
      isDuplex &&
      !isBasementShopFlat &&
      !isShopFlat &&
      !isMansardFlat &&
      residentialIdx >= standardResidentialUnits - duplexCount;

    let flatType: FlatItem['flatType'] = 'standard';
    let description: string | undefined;
    let calculatedFloor = 1;
    let defaultSerefiye = 1.0;
    const defaultName = `Malik ${i + 1}`;
    let defaultArea = normalFloorFlatAvg;
    let hasBasementAnnex: boolean | undefined;
    let groundFloorArea: number | undefined;
    let basementAnnexArea: number | undefined;
    let multiFloorLabel: string | undefined;

    if (isBasementShopFlat) {
      const bUnit = basementUnits[i];
      flatType = bUnit.type;
      defaultArea = basementShopAvg;
      calculatedFloor = -1; // 1. Bodrum Kat
      defaultSerefiye = 1.15;
      description = bUnit.description;
    } else if (isShopFlat) {
      flatType = 'shop';
      defaultArea = shopAvg;
      calculatedFloor = 0; // Zemin Kat Dükkan
      defaultSerefiye = hasLinkedBasementShopAnnex ? 1.30 : 1.25;
      hasBasementAnnex = hasLinkedBasementShopAnnex;
      groundFloorArea = groundShopBaseAvg;
      basementAnnexArea = hasLinkedBasementShopAnnex ? shopAnnexAvg : 0;
      description = 'Zemin Kat Ticari Bağımsız Bölüm (Dükkan/İşyeri)';

      if (hasLinkedBasementShopAnnex) {
        multiFloorLabel = `Zemin ${groundShopBaseAvg} m² + Bodrum Eklenti ${shopAnnexAvg} m² (Tek Bağımsız Bölüm)`;
      }
    } else if (isMansardFlat) {
      flatType = 'mansard';
      defaultArea = mansardAvg;
      calculatedFloor = floorCount;
      defaultSerefiye = 1.08;
      description = `${floorCount}. Kat Konut (Daire)`;
    } else if (isDuplexFlat) {
      flatType = 'duplex';
      defaultArea = parseFloat((normalFloorFlatAvg + duplexAddArea).toFixed(2));
      calculatedFloor = Math.max(1, floorCount - 1);
      defaultSerefiye = 1.18;
      description = `${calculatedFloor}. Kat Konut (Çatı Dubleksi)`;
      multiFloorLabel = `${calculatedFloor}. Kat (${normalFloorFlatAvg} m²) + Çatı Piyesi (${duplexAddArea} m²) · Çatı Dubleksi`;
    } else {
      flatType = 'standard';
      const resFloorOffset = Math.floor(
        Math.max(0, residentialIdx) / Math.max(1, flatsPerFloor)
      );

      let rawFloor = 0;
      if (hasGroundFloorShop) {
        rawFloor = 1 + resFloorOffset;
      } else {
        rawFloor = resFloorOffset;
      }

      if (isMansard) {
        calculatedFloor = Math.min(
          rawFloor,
          Math.max(hasGroundFloorShop ? 1 : 0, floorCount - 1)
        );
      } else {
        calculatedFloor = rawFloor;
      }

      defaultArea =
        !hasGroundFloorShop && calculatedFloor === 0 ? groundFloorResFlatAvg : normalFloorFlatAvg;

      const floorLabelStr = calculatedFloor === 0 ? 'Zemin Kat' : `${calculatedFloor}. Kat`;
      description = `${floorLabelStr} Konut (Daire)`;

      if (calculatedFloor === 0 || calculatedFloor === 1) defaultSerefiye = 0.98;
      else if (calculatedFloor >= floorCount - 1) defaultSerefiye = 1.1;
      else defaultSerefiye = 1.02;
    }

    if (existing) {
      const mergedFlatType = flatType;
      const mergedFloor = calculatedFloor;
      const mergedDescription = description;

      const annexStructureChanged =
        isShopFlat &&
        (Boolean(existing.hasBasementAnnex) !== Boolean(hasBasementAnnex) ||
          (existing.groundFloorArea !== undefined &&
            existing.groundFloorArea !== groundFloorArea) ||
          (existing.basementAnnexArea !== undefined &&
            existing.basementAnnexArea !== basementAnnexArea));

      const mergedArea =
        !annexStructureChanged &&
        existing.area !== undefined &&
        existing.area > 0 &&
        getSyncUnitCategory(existing) === targetCategory
          ? existing.area
          : defaultArea;

      const idShifted = existing.id !== i + 1;
      const isExistingContractor = Boolean(existing.isContractorShare);
      let mergedName = existing.name;
      if (
        !mergedName ||
        mergedName === 'Hak sahibi' ||
        mergedName === 'Hak Sahibi' ||
        mergedName.startsWith('Kat Maliki') ||
        mergedName.startsWith('Dükkan') ||
        mergedName.startsWith('Zemin Dükkan') ||
        mergedName.startsWith('Zemin + Bodrum') ||
        mergedName.startsWith('Bodrum') ||
        mergedName.startsWith('1. Bodrum') ||
        (idShifted && isPlaceholderOwnerName(mergedName))
      ) {
        mergedName = isExistingContractor ? 'Müteahhit' : defaultName;
      } else if (isExistingContractor && /^Malik\s+\d+$/i.test(mergedName.trim())) {
        mergedName = 'Müteahhit';
      } else if (!isExistingContractor && mergedName.trim() === 'Müteahhit') {
        mergedName = defaultName;
      }

      const trimmedExistingTc = (existing.tc || '').trim();
      const mergedTc =
        idShifted && /^1000000000\d+$/.test(trimmedExistingTc) ? '' : existing.tc;

      return {
        ...existing,
        id: i + 1,
        tc: mergedTc,
        area: mergedArea,
        flatType: mergedFlatType,
        description: mergedDescription,
        floorNumber: mergedFloor,
        hasBasementAnnex,
        groundFloorArea,
        basementAnnexArea,
        multiFloorLabel,
        facade: existing.facade || (i % 2 === 0 ? 'guney' : 'kuzey'),
        serefiyeMultiplier:
          existing.serefiyeMultiplier !== undefined ? existing.serefiyeMultiplier : defaultSerefiye,
        landShareNumerator: existing.landShareNumerator,
        landShareDenominator:
          existing.landShareDenominator !== undefined ? existing.landShareDenominator : 1000,
        name: mergedName,
        manualUnitPrice: existing.manualUnitPrice,
        useTransformationCredit:
          existing.useTransformationCredit !== undefined
            ? existing.useTransformationCredit
            : transStatus !== 'none',
        useGrant: existing.useGrant !== undefined ? existing.useGrant : transStatus !== 'none',
        useCredit: existing.useCredit !== undefined ? existing.useCredit : transStatus !== 'none',
      };
    }

    return {
      id: i + 1,
      name: defaultName,
      tc: '',
      area: defaultArea,
      downPayment: 0,
      useTransformationCredit: transStatus !== 'none',
      useGrant: transStatus !== 'none',
      useCredit: transStatus !== 'none',
      flatType,
      description,
      floorNumber: calculatedFloor,
      hasBasementAnnex,
      groundFloorArea,
      basementAnnexArea,
      multiFloorLabel,
      facade: i % 2 === 0 ? 'guney' : 'kuzey',
      serefiyeMultiplier: defaultSerefiye,
      landShareNumerator: undefined,
      landShareDenominator: 1000,
    };
  });

  // Varsayılan arsa paylarını (landShareNumerator) payda (1000) üzerine taşmadan m² ağırlıklı (ve opsiyonel dükkân katsayılı) ata;
  // kullanıcının önceden manuel girdiği arsa paylarını koru.
  const denom = normalizeLandShareDenominator(totalLandShareDenominator);
  const shopCoefficient = normalizeShopLandShareCoefficient(shopLandShareCoefficient);
  const weightedShares = calculateWeightedLandShares(rawSynchronized, {
    denominator: denom,
    shopCoefficient,
  });
  const hasAnyExplicitShare = rawSynchronized.some(
    (f) => f.landShareNumerator !== undefined && Number.isFinite(f.landShareNumerator)
  );

  if (!hasAnyExplicitShare) {
    return rawSynchronized.map((f) => {
      const entry = weightedShares.byUnitId.get(f.id);
      return {
        ...f,
        landShareNumerator: entry ? entry.numerator : 0,
        landShareDenominator: f.landShareDenominator || denom,
      };
    });
  }

  return rawSynchronized.map((f) => {
    if (f.landShareNumerator !== undefined && Number.isFinite(f.landShareNumerator)) {
      return f;
    }
    const entry = weightedShares.byUnitId.get(f.id);
    return {
      ...f,
      landShareNumerator: entry ? entry.numerator : 0,
      landShareDenominator: f.landShareDenominator || denom,
    };
  });
}

export interface UnitAreaBreakdown {
  grossArea: number;
  totalGrossArea: number;
  netArea: number;
  balconyAreaShare: number;
  commonAreaShare: number;
}

/**
 * Tüm sayfa, teklif, şartname ve imar denetiminde Bağımsız Bölüm Brüt -> Net / Balkon / Ortak Alan
 * ayrımını tek kaynaktan hesaplar.
 */
export function calculateUnitAreaBreakdown(options: {
  area: number;
  flatType?: FlatItem['flatType'];
  floorNumber?: number;
  balconyDepth?: number;
  duplexAddArea?: number;
}): UnitAreaBreakdown {
  const flatType = options.flatType || 'standard';
  const floorNumber = options.floorNumber;
  const grossArea = Math.round(Math.max(0, options.area || 0) * 100) / 100;
  const totalGrossArea = grossArea;
  const hasBalcony = options.balconyDepth === undefined || options.balconyDepth > 0;

  const isCommercial = flatType === 'shop' || flatType === 'basement_shop';
  const isCommonArea = flatType === 'shelter' || flatType === 'parking' || flatType === 'storage';
  const isBasement =
    (floorNumber !== undefined && floorNumber < 0) ||
    flatType === 'basement_flat' ||
    flatType === 'basement_shop';

  const duplexAddArea = options.duplexAddArea ?? 0;
  const effectiveDuplexAddArea =
    flatType === 'duplex'
      ? duplexAddArea > 0
        ? Math.min(duplexAddArea, Math.round(totalGrossArea * 0.65 * 100) / 100)
        : Math.round(totalGrossArea * 0.35 * 100) / 100
      : 0;

  let balconyAreaShare = 0;
  if (!hasBalcony || isCommercial || isCommonArea || isBasement) {
    balconyAreaShare = 0;
  } else if (flatType === 'mansard') {
    balconyAreaShare = Math.round(totalGrossArea * 0.12 * 100) / 100;
  } else if (flatType === 'duplex') {
    const lowerBase = Math.max(0, totalGrossArea - effectiveDuplexAddArea);
    const lowerBalcony = Math.round(lowerBase * 0.08 * 100) / 100;
    const roofTerrace = Math.round(effectiveDuplexAddArea * 0.15 * 100) / 100;
    balconyAreaShare = Math.round((lowerBalcony + roofTerrace) * 100) / 100;
  } else if (floorNumber === 0) {
    balconyAreaShare = Math.round(totalGrossArea * 0.04 * 100) / 100;
  } else {
    balconyAreaShare = Math.round(totalGrossArea * 0.08 * 100) / 100;
  }

  let netArea = 0;
  if (isCommercial) {
    netArea = Math.round(totalGrossArea * 0.88 * 100) / 100;
  } else if (flatType === 'mansard') {
    netArea = Math.round(totalGrossArea * 0.72 * 100) / 100;
  } else if (flatType === 'duplex') {
    const lowerBase = Math.max(0, totalGrossArea - effectiveDuplexAddArea);
    const lowerNet = lowerBase * 0.80;
    const upperNet = effectiveDuplexAddArea * 0.70;
    netArea = Math.round((lowerNet + upperNet) * 100) / 100;
  } else {
    netArea = Math.round(totalGrossArea * 0.81 * 100) / 100;
  }

  const commonAreaShare = Math.max(
    0,
    Math.round((totalGrossArea - netArea - balconyAreaShare) * 100) / 100
  );

  return {
    grossArea,
    totalGrossArea,
    netArea,
    balconyAreaShare,
    commonAreaShare,
  };
}

export function resolveLandownerSharePercent(
  owner: Pick<LandownerItem, 'sharePercent' | 'landShareNumerator' | 'landShareDenominator'>,
  fallbackDenominator: number = 1000
): number {
  return resolveExactLandownerSharePercent(owner, fallbackDenominator);
}

export function computeBalancedLandownerLandAreas(
  landowners: readonly LandownerItem[],
  landArea: number,
  fallbackDenominator: number = 1000
): Map<string, number> {
  return computeBalancedLandownerLandAreasPrecise(landowners, landArea, fallbackDenominator);
}

export function calculateFlatCount(params: ProjectParams): number {
  if (params.customUnitLayout && Array.isArray(params.flats) && params.flats.length > 0) return params.flats.length;
  const floorCount = Math.max(1, params.floorCount || 5);
  const flatsPerFloor = Math.max(1, params.flatsPerFloor || 2);
  const hasShop = !!params.hasGroundFloorShop;
  const shopCount = hasShop ? Math.max(1, params.shopCount || 1) : 0;

  const basementFloorsCount = Math.max(
    0,
    params.basementCount !== undefined && !isNaN(params.basementCount) ? params.basementCount : 1
  );

  const { hasSeparateBasementUnits } = resolveBasementLinkageMode({
    hasGroundFloorShop: hasShop,
    basementCount: basementFloorsCount,
    basementLinkedToShop: params.basementLinkedToShop,
    shopLocation: params.shopLocation,
    basementConfig: params.basementConfig,
    basementPurpose: params.basementPurpose,
  });

  let basementShopCount = 0;
  if (params.basementConfig && params.basementConfig.length > 0 && basementFloorsCount > 0) {
    basementShopCount = params.basementConfig
      .filter((u) => u.type === 'commercial_shop' || u.type === 'residential')
      .reduce((sum, u) => sum + u.count, 0);
  } else if (hasSeparateBasementUnits) {
    basementShopCount = Math.max(1, params.basementShopCount || 1);
  }

  const isMansard = params.roofType === 'mansard';
  const takenFloors = hasShop ? 1 : 0;
  const resFloors = Math.max(0, floorCount - takenFloors);
  const normalFloorFlats = resFloors * flatsPerFloor;
  const extraMansardFlats = isMansard
    ? params.mansardFlatCount && params.mansardFlatCount > 0
      ? params.mansardFlatCount
      : Math.max(1, flatsPerFloor)
    : 0;

  const totalCalculatedUnits =
    normalFloorFlats + shopCount + basementShopCount + extraMansardFlats;
  return totalCalculatedUnits;
}

export function getFloorStructureSummary(params: ProjectParams): FloorStructureSummary {
  const aboveGround = Math.max(1, params.floorCount || 5);
  const normalFloors = Math.max(0, aboveGround - 1);
  const basementFloors = Math.max(0, params.basementCount !== undefined ? params.basementCount : 1);
  const hasBasement = basementFloors > 0;
  const hasShop = !!params.hasGroundFloorShop;
  const totalStoreys = aboveGround + (hasBasement ? basementFloors : 0);

  const shortLabel = hasBasement 
    ? `${basementFloors}B + Z+${normalFloors} Kat (${totalStoreys} Kat)`
    : `Z+${normalFloors} Kat (${aboveGround} Kat)`;

  const detailedLabel = hasBasement
    ? `${basementFloors} Bodrum Kat + Zemin Kat + ${normalFloors} Normal Kat (Toplam ${totalStoreys} Kat)`
    : `Zemin Kat + ${normalFloors} Normal Kat (Toplam ${aboveGround} Kat)`;

  const aboveGroundLabel = `Zemin + ${normalFloors} Normal Kat (Z+${normalFloors} Kat)`;

  return {
    totalBuildingStoreys: totalStoreys,
    aboveGroundFloors: aboveGround,
    normalFloorsCount: normalFloors,
    basementFloorsCount: basementFloors,
    hasBasement,
    hasGroundFloorShop: hasShop,
    shortLabel,
    detailedLabel,
    aboveGroundLabel,
  };
}

export function getUnitBreakdownSummary(params: ProjectParams, flatResults?: FlatCalcResult[]): UnitBreakdownSummary {
  const flats = flatResults || params.flats || [];
  const totalUnits = flats.length > 0 ? flats.length : calculateFlatCount(params);
  
  let residential = 0;
  let commercial = 0;
  let mansard = 0;
  let basement = 0;
  let contractor = 0;
  let owner = 0;

  if (flats.length > 0) {
    flats.forEach(f => {
      const isShop = f.flatType === 'shop' || f.flatType === 'basement_shop';
      const isMans = f.flatType === 'mansard';
      const isBase = f.flatType === 'basement_flat' || (f.floorNumber !== undefined && f.floorNumber < 0);
      const isCont = !!f.isContractorShare || (params.contractorFlatIds || []).includes(f.id);

      if (isShop) commercial++;
      else if (isMans) { mansard++; residential++; }
      else if (isBase) { basement++; residential++; }
      else residential++;

      if (isCont) contractor++;
      else owner++;
    });
  } else {
    const hasShop = !!params.hasGroundFloorShop;
    const shopCount = hasShop ? Math.max(1, params.shopCount || 1) : 0;
    const floorCount = Math.max(1, params.floorCount || 5);
    const flatsPerFloor = Math.max(1, params.flatsPerFloor || 2);
    const resFloors = Math.max(1, floorCount - (hasShop ? 1 : 0));
    residential = resFloors * flatsPerFloor;
    commercial = shopCount;
    if (params.roofType === 'mansard') {
      mansard = params.mansardFlatCount && params.mansardFlatCount > 0 ? params.mansardFlatCount : flatsPerFloor;
      residential += mansard;
    }
  }

  const parts: string[] = [];
  if (residential > 0) parts.push(`${residential} Konut`);
  if (commercial > 0) parts.push(`${commercial} Dükkan`);

  const shortLabel = parts.length > 0
    ? `${totalUnits} Bağımsız Bölüm (${parts.join(', ')})`
    : `${totalUnits} Bağımsız Bölüm`;

  const detailedParts: string[] = [];
  if (residential > 0) detailedParts.push(`${residential} Adet Konut / Daire`);
  if (commercial > 0) detailedParts.push(`${commercial} Adet Ticari Dükkan`);

  const detailedLabel = detailedParts.length > 0
    ? `${totalUnits} Bağımsız Bölüm (${detailedParts.join(' + ')})`
    : `${totalUnits} Bağımsız Bölüm`;

  const ownershipBreakdownLabel = `${owner} Kat Maliki Payı + ${contractor} Müteahhit Payı`;

  return {
    totalUnits,
    residentialCount: residential,
    commercialCount: commercial,
    contractorUnitsCount: contractor,
    ownerUnitsCount: owner,
    mansardUnitsCount: mansard,
    basementUnitsCount: basement,
    shortLabel,
    detailedLabel,
    ownershipBreakdownLabel,
  };
}

export function calculateProject(params: ProjectParams): CalculationResult {
  const {
    baseBuildArea,
    floorCount,
    flatCount,
    buildingType,
    costMultiplier,
    usdRate,
    profitRate = 0,
    durationOption,
    manualMonths,
    transformationStatus,
    projectModel,
    contractorShareRate,
    includeProfitOwner,
    flats = [],
    stage1Pay,
    stage2Pay,
    stage3Pay,
    stage4Pay,
    stage5Pay,
    paymentPlanType = 'stages',
    installmentCount = 12,
    hasCantilever,
    cantileverDepth = 1.2,
    cantileverDirection = 'front_back',
  } = params;

  // Dynamically calculate active footprint area and dimensions using active footprint mode (Direct, Dimensions, Polygon, Custom Facades, L-Shape)
  const footprintCalc = calculateFootprint(params.footprintInputMode, params);
  const activeBaseArea = footprintCalc.area;
  const estW = footprintCalc.effectiveWidth;
  const estD = footprintCalc.effectiveDepth;

  // Calculate upper floor area if cantilever (tabla çıkması) is present
  // KURAL: Tabla çıkması KÖR CEPHELERDE / BİTİŞİK NİZAMDA (komşu parsel sınırı) kesinlikle yapılamaz!
  const cantileverInfo = calculateCantileverDetails(params, activeBaseArea, footprintCalc);
  const upperFloorArea = cantileverInfo.upperFloorArea;
  const upperFloorsCount = Math.max(0, floorCount - 1);

  // Çatı ve Dubleks İnşaat Alanı Hesabı:
  const roofType = params.roofType || 'gable';
  const isMansard = roofType === 'mansard';
  const isDuplex = roofType === 'duplex';

  const roofAtticArea = isDuplex
    ? Math.round(upperFloorArea * 0.65 * 100) / 100
    : isMansard
    ? Math.round(upperFloorArea * 0.70 * 100) / 100
    : 0;

  const basementFloorsCount = Math.max(0, params.basementCount !== undefined && !isNaN(params.basementCount) ? params.basementCount : 1);
  let rawTotalArea = activeBaseArea * (1 + basementFloorsCount) + upperFloorsCount * upperFloorArea + roofAtticArea;

  // Belediye İmar Teşviki Emsal Bonusu (%):
  if (params.municipalIncentives?.enabled && (params.municipalIncentives.grantedFloorAreaBonusPercent || 0) > 0) {
    const bonusMultiplier = 1 + (params.municipalIncentives.grantedFloorAreaBonusPercent / 100);
    rawTotalArea = rawTotalArea * bonusMultiplier;
  }

  const totalArea = Math.round(Math.max(1, rawTotalArea) * 100) / 100;

  // Bağımsız Bölüm Sayısı Hesabı:
  // KURAL: Zemin dükkan, normal konutlar ve çatı/mansart bağımsız bölümlerinin tamamı eksiksiz toplanır.
  const flatsPerFloor = Math.max(1, params.flatsPerFloor || 2);
  const hasShop = !!params.hasGroundFloorShop;
  const shopCount = hasShop ? Math.max(1, params.shopCount || 1) : 0;
  const resFloors = hasShop ? Math.max(0, floorCount - 1) : floorCount;
  const normalFloorFlats = resFloors * flatsPerFloor;
  const extraMansardFlats = isMansard
    ? (params.mansardFlatCount && params.mansardFlatCount > 0 ? params.mansardFlatCount : Math.max(1, flatsPerFloor))
    : 0;
  const effectiveFlatCount = calculateFlatCount(params);

  // Synchronize flats early to perform parking and other architectural calculations on them
  // If flats already contains the synchronized list matching effectiveFlatCount, preserve it directly to keep IDs aligned with the UI
  const synchronizedFlats = (flats && flats.length > 0 && flats.length === effectiveFlatCount)
    ? flats
    : synchronizeFlats(
        flats,
        effectiveFlatCount,
        activeBaseArea,
        floorCount,
        transformationStatus,
        roofType,
        flatsPerFloor,
        params.mansardFlatCount,
        roofAtticArea,
        params.hasGroundFloorShop,
        params.shopCount || 1,
        upperFloorArea,
        params.basementPurpose,
        params.basementShopCount || 1,
        basementFloorsCount,
        params.basementConfig,
        params.shopLocation,
        params.shopArea,
        params.shopBasementAnnexArea,
        params.totalLandShareDenominator,
        params.shopLandShareCoefficient,
        params.basementLinkedToShop
      );

  // --- OTOPARK HARCI HESAPLAMA MODÜLÜ (Otopark Yönetmeliği 2021 ve Güncel Mevzuat) ---
  const parkingFeeMode = params.parkingFeeMode || 'excluded';
  const parkingLandTaxValue = params.parkingLandTaxValue !== undefined ? params.parkingLandTaxValue : 12000;
  const parkingBuildingCostValue = params.parkingBuildingCostValue !== undefined ? params.parkingBuildingCostValue : 9000;
  const parkingRegionalRatio = params.parkingRegionalRatio !== undefined ? params.parkingRegionalRatio : 80;
  const providedParkingSpaces = params.providedParkingSpaces !== undefined ? params.providedParkingSpaces : 0;

  // Zorunlu Otopark Sayısı Hesabı (Her bağımsız bölümün m² alanına ve dükkanlara göre)
  let parkingRequiredSpaces = 0;
  synchronizedFlats.forEach((flat) => {
    const area = flat.area || 100;
    if (flat.flatType === 'shop' || flat.flatType === 'basement_shop') {
      // Ticari dükkanlar için: 1 araçlık otopark bedeli / 40 m²
      parkingRequiredSpaces += area / 40;
    } else {
      // Konutlar için kademeli zorunluluk (Resmi Gazete 24 Mart 2021)
      if (area < 80) {
        parkingRequiredSpaces += 1 / 3;
      } else if (area >= 80 && area < 120) {
        parkingRequiredSpaces += 1 / 2;
      } else if (area >= 120 && area < 180) {
        parkingRequiredSpaces += 1.0;
      } else {
        parkingRequiredSpaces += 2.0;
      }
    }
  });
  parkingRequiredSpaces = Math.round(parkingRequiredSpaces * 100) / 100;

  // Eksik otopark adedi
  const parkingDeficientSpaces = Math.max(0, Math.round((parkingRequiredSpaces - providedParkingSpaces) * 100) / 100);

  // Birim otopark bedeli formülü: (A + B) * 20 * Y
  // A = (Arsa Alanı * Emlak Vergisi Değeri) / Toplam İnşaat Alanı
  const landAreaVal = params.landArea || 350;
  const A_val = totalArea > 0 ? (landAreaVal * parkingLandTaxValue) / totalArea : 0;
  const B_val = parkingBuildingCostValue;
  const Y_val = parkingRegionalRatio / 100;

  const parkingBirimBedeli = Math.round((A_val + B_val) * 20 * Y_val * 100) / 100;

  // Kentsel dönüşüm (6306 sayılı kanun) kapsamında otopark bedeline %75 yasal indirim uygulanır (Sadece %25 ödenir)
  const parkingFeeIsKentselDiscount = params.projectType === 'kentsel' || transformationStatus !== 'none';
  const totalFeeRaw = parkingBirimBedeli * parkingDeficientSpaces;
  
  const parkingFeeActual = parkingFeeIsKentselDiscount 
    ? Math.round((totalFeeRaw * 0.25) * 100) / 100 
    : Math.round(totalFeeRaw * 100) / 100;

  // Toplam bağımsız bölüm (daire + dükkan) adedine göre daire/bölüm başı otopark harcı payı
  const totalIndependentUnits = synchronizedFlats.length > 0 ? synchronizedFlats.length : ((params.flatCount || 0) + (params.shopCount || 0) || 1);
  const parkingFeePerFlat = totalIndependentUnits > 0
    ? Math.round((parkingFeeActual / totalIndependentUnits) * 100) / 100
    : 0;

  // Yaklaşık Alt ve Üst Sınır Hesaplaması (Belediye grup farklılıkları ve takdir marjlarına göre)
  // Alt Sınır: Y = 0.60, Land Value A = A * 0.8
  const birimMin = (A_val * 0.8 + B_val) * 20 * 0.60;
  const parkingFeeMin = parkingFeeIsKentselDiscount
    ? Math.round((birimMin * parkingDeficientSpaces * 0.25) * 100) / 100
    : Math.round((birimMin * parkingDeficientSpaces) * 100) / 100;

  // Üst Sınır: Y = 1.00, Land Value A = A * 1.2
  const birimMax = (A_val * 1.2 + B_val) * 20 * 1.00;
  const parkingFeeMax = parkingFeeIsKentselDiscount
    ? Math.round((birimMax * parkingDeficientSpaces * 0.25) * 100) / 100
    : Math.round((birimMax * parkingDeficientSpaces) * 100) / 100;

  let kabaDaysPerFloor = 22;
  let inceDaysPerFloor = 28;
  let kabaTypeMult = 1.0;
  let inceTypeMult = 1.0;

  if (buildingType === 'luxury') {
    kabaDaysPerFloor = 25;
    inceDaysPerFloor = 35;
    inceTypeMult = 1.35;
  } else if (buildingType === 'commercial') {
    kabaDaysPerFloor = 26;
    inceDaysPerFloor = 30;
    kabaTypeMult = 1.15;
  }

  const permitDays = 90;
  const iskanDays = 45;
  const kabaDaysTotal = floorCount * kabaDaysPerFloor + 15;
  const inceDaysTotal = floorCount * inceDaysPerFloor + 30;
  const totalDaysAuto = permitDays + kabaDaysTotal + inceDaysTotal + iskanDays;
  const autoDurationMonths = Math.round(totalDaysAuto / 30);

  let finalMonths = autoDurationMonths;
  let totalDays = totalDaysAuto;

  if (durationOption === 'manual') {
    finalMonths = Math.round(manualMonths || 0);
    totalDays = finalMonths * 30;
  } else if (durationOption === 'hide') {
    finalMonths = 0;
    totalDays = 0;
  }

  // Cost items with boundary checks
  const safeNotary = Math.max(0, params.costNotaryContract ?? 40000);
  const safeCompany = Math.max(0, params.costCompany ?? 50000);
  const safeProjectPermit = Math.max(0, params.priceProjectPermit ?? 580);
  const safeSgk = Math.max(0, params.priceSgk ?? 460);
  const safeInsurance = Math.max(0, params.costInsurance ?? 35000);
  const safeSalesMarketing = Math.max(0, params.costSalesMarketing ?? 30000);

  const officialCostNormal =
    (safeNotary + safeCompany + totalArea * safeProjectPermit) * costMultiplier;

  const officialCost = parkingFeeMode === 'included'
    ? Math.round((officialCostNormal + parkingFeeActual) * 100) / 100
    : officialCostNormal;

  const sgkSalesCost =
    (totalArea * safeSgk + safeInsurance + effectiveFlatCount * safeSalesMarketing) * costMultiplier;

  // --- ZEMİN SINIFI & İYİLEŞTİRME HESAPLARI ---
  const soilTypeMultiplier = params.soilType === 'weak' ? 1.15 : (params.soilType === 'medium' ? 1.05 : 1.0);
  
  let soilImprovementCost = 0;
  if (params.hasSoilImprovement && params.soilType !== 'solid') {
    const soilImpType = params.soilImprovementType || 'none';
    if (soilImpType !== 'none') {
      const baseM2Cost = params.soilImprovementCostPerBaseM2 ?? 1800;
      soilImprovementCost = Math.round((activeBaseArea * baseM2Cost) * 100) / 100;
    }
  }
  const extraFixedSoilCost = params.soilImprovementFixedCost || 0;
  const totalSoilExtraCost = Math.round((soilImprovementCost + extraFixedSoilCost) * costMultiplier * 100) / 100;

  // --- KABA İNŞAAT METRAJ & KALEMLERİ ---
  const concreteM3 = Math.round(totalArea * 0.42 * soilTypeMultiplier * 100) / 100;
  const steelTon = Math.round(totalArea * 0.042 * soilTypeMultiplier * 100) / 100;
  const brickM2 = Math.round(totalArea * 0.75 * 100) / 100; // İç ve dış tuğla/gazbeton duvar metrajı
  const formworkM2 = Math.round(totalArea * 2.65 * soilTypeMultiplier * 100) / 100; // Kalıp yüzey alanı
  const excavationM3 = Math.round(activeBaseArea * (Math.max(1, basementFloorsCount) * (params.floorHeight || 2.9) + 1.6) * 1.15 * soilTypeMultiplier * 100) / 100;

  const safePriceConcrete = Math.max(0, params.priceConcrete ?? 3850);
  const safePriceSteel = Math.max(0, params.priceSteel ?? 36200);
  const safePriceSteelLabor = Math.max(0, params.priceSteelLabor ?? 4800);
  const safePriceBrickMat = Math.max(0, params.priceBrickMaterial ?? 240);
  const safePriceBrickLab = Math.max(0, params.priceBrickLabor ?? 420);
  const safePriceFormworkLab = Math.max(
    0,
    params.priceFormworkLabor ?? (params.costKabaWork ? params.costKabaWork * 0.50 : 1100)
  );
  const safePriceExcavation = Math.max(0, params.priceExcavation ?? 320);

  // Kaba İnşaat Malzeme Kalemleri
  const costConcreteMat = concreteM3 * safePriceConcrete;
  const costSteelMat = steelTon * safePriceSteel;
  const costBrickMat = brickM2 * safePriceBrickMat;
  const costExcavationMat = excavationM3 * safePriceExcavation * 0.4; // Akaryakıt, makine aşınma payı & döküm harcı

  // Kaba İnşaat İşçilik Kalemleri
  const costSteelLab = steelTon * safePriceSteelLabor;
  const costBrickLab = brickM2 * safePriceBrickLab;
  const costFormworkLab = totalArea * safePriceFormworkLab;
  const costExcavationLab = excavationM3 * safePriceExcavation * 0.6; // Ekskavatör operatör & kamyon şoför işçiliği

  // Zemin iyileştirme maliyetinin %50'si malzeme %50'si işçilik olarak dağıtılır (costMultiplier zaten totalSoilExtraCost'a uygulanmıştır)
  const kabaMaterialCost =
    Math.round(((costConcreteMat + costSteelMat + costBrickMat + costExcavationMat) * kabaTypeMult * costMultiplier + totalSoilExtraCost * 0.5) * 100) / 100;
  
  let kabaLaborCost = 0;
  if (params.useTotalLaborPrice) {
    kabaLaborCost = Math.round((totalArea * (params.totalLaborUnitPrice || 0) + costExcavationLab) * kabaTypeMult * costMultiplier * 100) / 100;
  } else {
    kabaLaborCost = Math.round((costSteelLab + costBrickLab + costFormworkLab + costExcavationLab) * kabaTypeMult * costMultiplier * 100) / 100;
  }
  kabaLaborCost = Math.round((kabaLaborCost + totalSoilExtraCost * 0.5) * 100) / 100;

  const kabaTotalCost = Math.round((kabaMaterialCost + kabaLaborCost) * 100) / 100;

  // --- SİSTEMLER & MEKANİK ---
  const safeCostElevator = Math.max(0, params.costElevator ?? 350000);
  const safePriceSmartHome = Math.max(0, params.priceSmartHome ?? 15000);
  const safeCostIntercom = Math.max(0, params.costIntercom ?? 50000);
  const safePriceGas = Math.max(0, params.priceGas ?? 65000);

  const costElevatorTotal = safeCostElevator * (params.elevatorCount ?? 1);
  const costSmartHomeTotal = effectiveFlatCount * safePriceSmartHome;
  const costIntercomTotal = safeCostIntercom;
  const costGasTotal = effectiveFlatCount * safePriceGas;

  // İnovatif Seçenekler Canlı Güncel Maliyetleri (2026)
  // Yerden Isıtma: Konut alanlarında uygulanır, m² başına ~750 TL piyasa maliyeti
  const localHasBasementCommercial = params.basementPurpose === 'commercial_shop' && basementFloorsCount > 0;
  const localActiveBasementShopCount = localHasBasementCommercial ? Math.max(1, params.basementShopCount || 1) : 0;
  const localBasementShopTotalArea = localActiveBasementShopCount > 0 ? activeBaseArea : 0;
  const localGroundShopTotalArea = params.hasGroundFloorShop ? activeBaseArea : 0;
  const localShopArea = localGroundShopTotalArea + localBasementShopTotalArea;
  const localFlatArea = Math.max(0, totalArea - localShopArea);

  const localGroundShopCount = params.hasGroundFloorShop ? Math.max(1, params.shopCount || 1) : 0;
  const explicitShopCount = synchronizedFlats.filter(
    (f) => f.flatType === 'shop' || f.flatType === 'basement_shop'
  ).length;
  const totalShopUnits =
    synchronizedFlats.length > 0
      ? explicitShopCount
      : localActiveBasementShopCount + localGroundShopCount;
  const residentialUnitsCount = Math.max(0, effectiveFlatCount - totalShopUnits);

  const underfloorHeatingUnitPrice =
    params.underfloorHeatingPricePerM2 !== undefined && params.underfloorHeatingPricePerM2 >= 0
      ? params.underfloorHeatingPricePerM2
      : 750;
  const underfloorHeatingCost = params.hasUnderfloorHeating
    ? Math.round(localFlatArea * underfloorHeatingUnitPrice)
    : 0;

  // Bina Tipi Merkezi Su Arıtma: Bina girişi merkezi sistem (tortu, klor, kireç filtreli) ~150.000 TL taban + daire başı ~5.000 TL
  const defaultWaterFiltrationCost = Math.round(150000 + effectiveFlatCount * 5000);
  const waterFiltrationCost = params.hasWaterFiltration
    ? (params.waterFiltrationPrice !== undefined && params.waterFiltrationPrice >= 0
        ? Math.round(params.waterFiltrationPrice)
        : defaultWaterFiltrationCost)
    : 0;

  // Klima & İklimlendirme Konfor Seçeneği
  const selectedAcPreset = getAcOptionById(params.acType || '18k_btu');
  const acUnitCount = params.acScope === 'residential_only' 
    ? residentialUnitsCount
    : effectiveFlatCount;
  const acPricePerFlat = params.acCustomPricePerFlat !== undefined && params.acCustomPricePerFlat > 0 
    ? params.acCustomPricePerFlat 
    : selectedAcPreset.avgPricePerFlat;
  const acCostTotal = params.hasAcOption ? Math.round(acUnitCount * acPricePerFlat) : 0;
  const acLaborPercent = selectedAcPreset.laborShare || 15;
  const acLaborCost = params.hasAcOption ? Math.round(acCostTotal * (acLaborPercent / 100)) : 0;

  // Banyo Konforu: Termostatik Duş Bataryası (38°C Emniyet Kilitli, Haşlanma Önleyici)
  // DÜKKANLARDA DUŞ OLMADIĞINDAN SADECE KONUT/DAİRELER HESABA KATILIR
  const thermostaticMixerUnits = residentialUnitsCount;
  const thermostaticMixerPricePerFlat = params.thermostaticMixerPricePerFlat !== undefined && params.thermostaticMixerPricePerFlat > 0
    ? params.thermostaticMixerPricePerFlat
    : 6500;
  const thermostaticMixerCost = params.hasThermostaticShowerMixer ? Math.round(thermostaticMixerUnits * thermostaticMixerPricePerFlat) : 0;
  const thermostaticLabor = Math.round(thermostaticMixerCost * 0.15);

  // Banyo Konforu: Lineer Duş Süzgeci / Kanalı (304 Paslanmaz Çelik, Koku Çekvalfli)
  // DÜKKANLARDA DUŞ KABİNİ OLMADIĞINDAN SADECE KONUT/DAİRELER HESABA KATILIR
  const linearDrainUnits = residentialUnitsCount;
  const linearDrainPricePerFlat = params.linearDrainPricePerFlat !== undefined && params.linearDrainPricePerFlat > 0
    ? params.linearDrainPricePerFlat
    : 2800;
  const linearDrainCost = params.hasLinearShowerDrain ? Math.round(linearDrainUnits * linearDrainPricePerFlat) : 0;
  const linearDrainLabor = Math.round(linearDrainCost * 0.25);

  // Banyo Konforu: Nem Sensörlü Sessiz Banyo Havalandırma Fanı (Geri Tepme Klapeli, Küf & Buğu Önleyici)
  // DÜKKANLARDA BANYO DUŞU OLMADIĞINDAN SADECE KONUT/DAİRELER HESABA KATILIR
  const bathroomHumidityFanUnits = residentialUnitsCount;
  const bathroomHumidityFanPricePerFlat = params.bathroomHumidityFanPricePerFlat !== undefined && params.bathroomHumidityFanPricePerFlat > 0
    ? params.bathroomHumidityFanPricePerFlat
    : 3200;
  const bathroomHumidityFanCost = params.hasBathroomHumidityFan ? Math.round(bathroomHumidityFanUnits * bathroomHumidityFanPricePerFlat) : 0;
  const bathroomHumidityFanLabor = Math.round(bathroomHumidityFanCost * 0.20);

  // Mutfak & Banyo: Mutfak Eviyesi ve Banyo Lavabosunda Fotoselli / Temassız Akıllı Batarya Paketi (Hijyen & %40 Su Tasarrufu)
  // DÜKKANLARDA STANDART KONUT MUTFAK/BANYOSU OLMADIĞINDAN SADECE KONUT/DAİRELER HESABA KATILIR
  const touchlessKitchenFaucetUnits = residentialUnitsCount;
  const touchlessKitchenFaucetPricePerFlat = params.touchlessKitchenFaucetPricePerFlat !== undefined && params.touchlessKitchenFaucetPricePerFlat > 0
    ? params.touchlessKitchenFaucetPricePerFlat
    : 8500;
  const touchlessKitchenFaucetCost = params.hasTouchlessKitchenFaucet ? Math.round(touchlessKitchenFaucetUnits * touchlessKitchenFaucetPricePerFlat) : 0;
  const touchlessKitchenFaucetLabor = Math.round(touchlessKitchenFaucetCost * 0.15);

  // Daire Kapısı Konforu: Parmak İzli + Şifreli + Mobil Uygulamalı (DESİ / Kale / Smart Marka Orta Segment) Motorlu Akıllı Kilit Sistemi
  const smartDoorLockUnits = residentialUnitsCount;
  const smartDoorLockPricePerFlat = params.smartDoorLockPricePerFlat !== undefined && params.smartDoorLockPricePerFlat > 0
    ? params.smartDoorLockPricePerFlat
    : 8500;
  const smartDoorLockCost = params.hasSmartDoorLock ? Math.round(smartDoorLockUnits * smartDoorLockPricePerFlat) : 0;
  const smartDoorLockLabor = Math.round(smartDoorLockCost * 0.15);

  // Jeneratör Konforu: Aksa / Alimar / Teksan veya muadili Otomatik Transfer Panolu (ATS) Kabinli Jeneratör
  const generatorScope = params.generatorScope || 'common_areas';
  const generatorUnits = effectiveFlatCount;
  let defaultGenPrice = 0;
  if (generatorScope === 'full_building') {
    defaultGenPrice = Math.round(250000 + effectiveFlatCount * 22000);
  } else {
    defaultGenPrice = Math.round(180000 + effectiveFlatCount * 6000);
  }
  const generatorCost = params.hasGenerator
    ? (params.generatorPrice !== undefined && params.generatorPrice > 0 ? params.generatorPrice : defaultGenPrice)
    : 0;
  const generatorPricePerFlat = Math.round(generatorCost / Math.max(1, effectiveFlatCount));
  const generatorLabor = Math.round(generatorCost * 0.15);

  const systemsRawTotal = costElevatorTotal + costSmartHomeTotal + costIntercomTotal + costGasTotal;
  const systemsCostNormal = Math.round(systemsRawTotal * costMultiplier * 100) / 100;
  const systemsCost = Math.round((systemsCostNormal + underfloorHeatingCost + waterFiltrationCost + acCostTotal + thermostaticMixerCost + linearDrainCost + bathroomHumidityFanCost + touchlessKitchenFaucetCost + smartDoorLockCost + generatorCost) * 100) / 100;

  const systemsLaborCostNormal = Math.round(
    (costElevatorTotal * 0.20 + costSmartHomeTotal * 0.15 + costIntercomTotal * 0.20 + costGasTotal * 0.30) *
      costMultiplier *
      100
  ) / 100;

  // Yerden ısıtmada işçilik payı %30, su arıtmada %10 işçilik, klimada %15-%40 montaj/işçilik, bataryada %15, süzgeçte %25, banyo fanında %20, mutfak bataryasında %15, akıllı kapı kilidinde %15, jeneratörde %15
  const underfloorLabor = Math.round(underfloorHeatingCost * 0.30);
  const waterLabor = Math.round(waterFiltrationCost * 0.10);
  const systemsLaborCost = Math.round((systemsLaborCostNormal + underfloorLabor + waterLabor + acLaborCost + thermostaticLabor + linearDrainLabor + bathroomHumidityFanLabor + touchlessKitchenFaucetLabor + smartDoorLockLabor + generatorLabor) * 100) / 100;

  const systemsMaterialCost = Math.round((systemsCost - systemsLaborCost) * 100) / 100;

  // Compute blind vs open facade ratio for PVC and paint/plaster takeoff adjustments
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

  // --- İNCE İNŞAAT ---
  const safePricePlumbing = Math.max(0, params.pricePlumbing ?? 75000);
  const safePriceElectric = Math.max(0, params.priceElectric ?? 60000);
  const safePricePvc = Math.max(0, params.pricePvc ?? 4800);
  const safePriceTiles = Math.max(0, params.priceTiles ?? 850);
  const safePriceKitchen = Math.max(0, params.priceKitchen ?? 135000);
  const safePriceDoors = Math.max(0, params.priceDoors ?? 85000);
  const safePricePaintPlaster = Math.max(0, params.pricePaintPlaster ?? 520);

  const costPlumbing = effectiveFlatCount * safePricePlumbing;
  const costElectric = effectiveFlatCount * safePriceElectric;
  const costPvc = totalArea * pvcAreaFactor * safePricePvc;
  const costTiles = totalArea * safePriceTiles;
  // Dükkanlarda konut tipi tam mutfak yerine basit çay ocağı / lavabo tesisi (%20)
  const costKitchen = (residentialUnitsCount * safePriceKitchen) + (totalShopUnits * Math.round(safePriceKitchen * 0.20));
  const costDoors = (residentialUnitsCount * safePriceDoors) + (totalShopUnits * Math.round(safePriceDoors * 0.40));
  const costPaintPlaster = totalArea * paintPlasterAreaFactor * safePricePaintPlaster;

  // Mutfak Tezgahı Konforu: 12-15mm Lüks Porselen Mutfak Tezgahı & Alınlık (Lamar / Neolith / Belenco veya muadili)
  const porcelainCountertopUnits = residentialUnitsCount;
  const porcelainCountertopPricePerFlat = params.porcelainCountertopPricePerFlat !== undefined && params.porcelainCountertopPricePerFlat > 0
    ? params.porcelainCountertopPricePerFlat
    : 25000;
  const porcelainCountertopCost = params.hasPorcelainCountertop ? Math.round(porcelainCountertopUnits * porcelainCountertopPricePerFlat) : 0;
  const porcelainCountertopLabor = Math.round(porcelainCountertopCost * 0.15);

  const finishingRawTotal =
    costPlumbing + costElectric + costPvc + costTiles + costKitchen + costDoors + costPaintPlaster;
  const finishingTotalCost = Math.round((finishingRawTotal * inceTypeMult * costMultiplier + porcelainCountertopCost) * 100) / 100;

  const fineLaborCost = Math.round(
    ((costPlumbing * 0.45 +
      costElectric * 0.45 +
      costPvc * 0.25 +
      costTiles * 0.50 +
      costKitchen * 0.20 +
      costDoors * 0.20 +
      costPaintPlaster * 0.70) *
      inceTypeMult *
      costMultiplier +
      porcelainCountertopLabor) *
      100
  ) / 100;
  const fineMaterialCost = Math.round((finishingTotalCost - fineLaborCost) * 100) / 100;

  // --- RESMİ & İDARİ ---
  const officialCombinedCost = officialCost + sgkSalesCost;
  const officialLaborCost = Math.round((totalArea * safeSgk * costMultiplier + safeSalesMarketing * effectiveFlatCount * 0.5 * costMultiplier) * 100) / 100;
  const officialMaterialCost = Math.round((officialCombinedCost - officialLaborCost) * 100) / 100;

  // --- ENFLASYON & RİSK PAYI HESABI ---
  const constructionCostBeforeInflation = officialCost + sgkSalesCost + kabaTotalCost + systemsCost + finishingTotalCost;
  const inflationBufferAmount = params.hasInflationBuffer
    ? Math.round(constructionCostBeforeInflation * ((params.inflationBufferRate || 15) / 100) * 100) / 100
    : 0;

  // Genel Malzeme vs İşçilik Toplamları
  const totalLaborCost = Math.round((kabaLaborCost + fineLaborCost + systemsLaborCost + officialLaborCost + inflationBufferAmount * 0.5) * 100) / 100;
  const totalMaterialCost = Math.round((kabaMaterialCost + fineMaterialCost + systemsMaterialCost + officialMaterialCost + inflationBufferAmount * 0.5) * 100) / 100;

  const subTotalCost =
    Math.round(
      (constructionCostBeforeInflation + inflationBufferAmount) * 100
    ) / 100;
  const calculatedProfitAmount = Math.round(subTotalCost * (profitRate / 100) * 100) / 100;
  const calculatedGrandTotal = Math.round((subTotalCost + calculatedProfitAmount) * 100) / 100;

  const netCostPerSqM = totalArea > 0 ? Math.round((subTotalCost / totalArea) * 100) / 100 : 0;
  const calculatedGrossCostPerSqM = totalArea > 0 ? Math.round((calculatedGrandTotal / totalArea) * 100) / 100 : 0;

  const hasBasementCommercial = ((params.basementPurpose === 'commercial_shop' || params.basementPurpose === 'residential' || params.basementPurpose === 'shop') || (params.basementConfig && params.basementConfig.some(u => u.type === 'commercial_shop' || u.type === 'residential'))) && (basementFloorsCount > 0);

  let activeBasementShopCount = 0;
  let activeBasementCommercialShopCount = 0;
  if (params.basementConfig && params.basementConfig.length > 0 && basementFloorsCount > 0) {
    params.basementConfig.forEach(unit => {
      if (unit.type === 'commercial_shop' || unit.type === 'residential') {
        activeBasementShopCount += (unit.count || 0);
      }
      if (unit.type === 'commercial_shop') {
        activeBasementCommercialShopCount += (unit.count || 0);
      }
    });
  } else {
    activeBasementShopCount = hasBasementCommercial ? Math.max(1, params.basementShopCount || 1) : 0;
    activeBasementCommercialShopCount =
      hasBasementCommercial && params.basementPurpose !== 'residential' ? activeBasementShopCount : 0;
  }

  const basementShopTotalArea = activeBasementCommercialShopCount > 0 ? activeBaseArea : 0;
  const groundShopTotalArea = params.hasGroundFloorShop ? activeBaseArea : 0;
  const structuralShopArea = groundShopTotalArea + basementShopTotalArea;
  const structuralCommercialCount =
    (params.hasGroundFloorShop ? Math.max(1, params.shopCount || 1) : 0) +
    activeBasementCommercialShopCount;
  const explicitCommercialFlats = synchronizedFlats.filter(
    (f) => f.flatType === 'shop' || f.flatType === 'basement_shop'
  );
  const explicitCommercialDiverged =
    synchronizedFlats.length > 0 &&
    explicitCommercialFlats.length !== structuralCommercialCount;
  const hasExplicitShopSizing =
    explicitCommercialFlats.length > 0 &&
    Boolean(
      (params.shopArea && params.shopArea > 0) ||
        (params.shopBasementAnnexArea && params.shopBasementAnnexArea > 0) ||
        params.shopLocation === 'both'
    );
  const shopArea =
    explicitCommercialDiverged || hasExplicitShopSizing
      ? Math.min(
          totalArea,
          Math.round(
            explicitCommercialFlats.reduce((sum, f) => sum + Math.max(0, f.area || 0), 0) * 100
          ) / 100
        )
      : structuralShopArea;
  const flatArea = Math.max(0, totalArea - shopArea);

  const hasManualFlatPrice = !!(params.manualFlatUnitPrice && params.manualFlatUnitPrice > 0);
  const hasManualShopPrice = !!(params.manualShopUnitPrice && params.manualShopUnitPrice > 0);
  const hasManualPrice = hasManualFlatPrice || hasManualShopPrice;

  const finalFlatPrice = hasManualFlatPrice ? params.manualFlatUnitPrice! : calculatedGrossCostPerSqM;
  const finalShopPrice = hasManualShopPrice ? params.manualShopUnitPrice! : (hasManualFlatPrice ? params.manualFlatUnitPrice! : calculatedGrossCostPerSqM);

  const safeManualExtraCost = Math.max(0, params.manualEqualExtraCost || 0);

  const perFlatManualPriceDelta = synchronizedFlats.reduce((sum, f) => {
    if (f.manualUnitPrice === undefined || f.manualUnitPrice <= 0) return sum;
    const isCommercial = f.flatType === 'shop' || f.flatType === 'basement_shop';
    const defaultUnitPrice = hasManualPrice
      ? (isCommercial ? finalShopPrice : finalFlatPrice)
      : (includeProfitOwner === 'yes' ? calculatedGrossCostPerSqM : netCostPerSqM);
    return sum + (f.manualUnitPrice - defaultUnitPrice) * (f.area || 0);
  }, 0);

  const rawGrandTotal = hasManualPrice
    ? (finalFlatPrice * flatArea + finalShopPrice * shopArea + safeManualExtraCost + perFlatManualPriceDelta)
    : (calculatedGrandTotal + safeManualExtraCost + perFlatManualPriceDelta);

  const grandTotal = Math.round(Math.max(0, rawGrandTotal) * 100) / 100;

  const grossCostPerSqM = totalArea > 0 ? Math.round((grandTotal / totalArea) * 100) / 100 : calculatedGrossCostPerSqM;

  const profitAmount = hasManualPrice
    ? Math.max(0, Math.round((grandTotal - subTotalCost - safeManualExtraCost) * 100) / 100)
    : Math.max(0, Math.round((calculatedProfitAmount + perFlatManualPriceDelta) * 100) / 100);

  const baseCostPerSqM = hasManualPrice
    ? grossCostPerSqM
    : (includeProfitOwner === 'yes' ? grossCostPerSqM : netCostPerSqM);

  const netUsdPerSqM = usdRate > 0 ? Math.round((netCostPerSqM / usdRate) * 100) / 100 : 0;
  const grossUsdPerSqM = usdRate > 0 ? Math.round((grossCostPerSqM / usdRate) * 100) / 100 : 0;

  const s1 = stage1Pay / 100;
  const s2 = stage2Pay / 100;
  const s3 = stage3Pay / 100;
  const s4 = stage4Pay / 100;
  const s5 = stage5Pay / 100;

  const contractorFlatsCount =
    projectModel === 'contractorShare' ? effectiveFlatCount * (contractorShareRate / 100) : 0;
  const ownerFlatsCount = effectiveFlatCount - contractorFlatsCount;

  // Şerefiye (Kat/Konum/Yön Çarpanı) Değer Ağırlıklı Normalizasyon Hesabı:
  // Farklı birim fiyatlı dükkan/daireler bir aradayken de toplam değerin korunmasını sağlar.
  const enableSerefiye = params.enableSerefiye || false;
  const enableLandShare = params.enableLandShareBalancing || false;

  const resolveUnitBaseCostForFlat = (flat: FlatItem): number => {
    if (flat.manualUnitPrice !== undefined && flat.manualUnitPrice > 0) {
      return flat.manualUnitPrice;
    }
    const isCommercial = flat.flatType === 'shop' || flat.flatType === 'basement_shop';
    if (hasManualPrice) {
      return isCommercial ? finalShopPrice : finalFlatPrice;
    }
    if (params.manualFlatUnitPrice && params.manualFlatUnitPrice > 0 && !isCommercial) {
      return params.manualFlatUnitPrice;
    }
    if (params.manualShopUnitPrice && params.manualShopUnitPrice > 0 && isCommercial) {
      return params.manualShopUnitPrice;
    }
    return baseCostPerSqM;
  };

  const totalFlatsArea = synchronizedFlats.reduce((acc, f) => acc + (f.area || 0), 0) || 1;
  const totalUnweightedValue = synchronizedFlats.reduce(
    (acc, f) => acc + (f.area || 0) * resolveUnitBaseCostForFlat(f),
    0
  );
  const totalWeightedValue = synchronizedFlats.reduce((acc, f) => {
    const mult = f.serefiyeMultiplier !== undefined ? f.serefiyeMultiplier : 1.0;
    return acc + (f.area || 0) * resolveUnitBaseCostForFlat(f) * mult;
  }, 0);
  const serefiyeNormFactor =
    enableSerefiye && totalWeightedValue > 0 ? totalUnweightedValue / totalWeightedValue : 1.0;

  // Pre-calculate owner flats count to distribute equal share of manual equal extra cost
  let ownerFlatsCountActual = 0;
  synchronizedFlats.forEach((flat, idx) => {
    let isContractor = false;
    if (projectModel === 'contractorShare') {
      if (flat.isContractorShare !== undefined) {
        isContractor = flat.isContractorShare;
      } else if (params.contractorFlatIds && params.contractorFlatIds.length > 0) {
        isContractor = params.contractorFlatIds.includes(flat.id);
      } else {
        isContractor = idx + 1 > ownerFlatsCount;
      }
    }
    if (!isContractor) {
      ownerFlatsCountActual++;
    }
  });

  const equalShareCost = ownerFlatsCountActual > 0 ? safeManualExtraCost / ownerFlatsCountActual : 0;

  const duplexCount = Math.min(Math.max(1, flatsPerFloor), effectiveFlatCount);
  const duplexAddArea = isDuplex && roofAtticArea > 0
    ? parseFloat((roofAtticArea / duplexCount).toFixed(2))
    : 0;

  const flatResults: FlatCalcResult[] = [];
  const totalStageIncomes = [0, 0, 0, 0, 0];

  // --- 6306 KURALI: HER MALİK EN FAZLA 1 BAĞIMSIZ BÖLÜM İÇİN HİBE VE KREDİ ALABİLİR ---
  interface FlatOwnerGrantPrecalc {
    flatId: number;
    isContractor: boolean;
    ownerKey: string;
    ownerId?: string;
    displayName: string;
    tcOrTaxNo?: string;
    sharePercent?: number;
    primaryGrantFlatId?: number;
    primaryCreditFlatId?: number;
    rawGrantRequested: boolean;
    rawCreditRequested: boolean;
    grantLimit: number;
    creditLimit: number;
    isShop: boolean;
  }

  const flatOwnerMetaList: FlatOwnerGrantPrecalc[] = synchronizedFlats.map((flat, idx) => {
    let isContractor = false;
    if (flat.isContractorShare !== undefined) {
      isContractor = flat.isContractorShare;
    } else if (params.contractorFlatIds && params.contractorFlatIds.length > 0) {
      isContractor = params.contractorFlatIds.includes(flat.id);
    } else if (projectModel === 'contractorShare') {
      isContractor = idx + 1 > ownerFlatsCount;
    }

    const isShop = flat.flatType === 'shop' || flat.flatType === 'basement_shop';
    const defaultGrant = isShop ? 350000 : transformationStatus === 'futureSupport2027' ? 1000000 : 700000;
    const grantLimit = isShop
      ? params.shopGrantAmountPerFlat !== undefined
        ? params.shopGrantAmountPerFlat
        : 350000
      : params.grantAmountPerFlat !== undefined
      ? params.grantAmountPerFlat
      : defaultGrant;

    const defaultCredit = isShop ? 350000 : transformationStatus === 'futureSupport2027' ? 1500000 : 700000;
    const creditLimit = isShop
      ? params.shopCreditAmountPerFlat !== undefined
        ? params.shopCreditAmountPerFlat
        : 350000
      : params.creditAmountPerFlat !== undefined
      ? params.creditAmountPerFlat
      : defaultCredit;

    const rawGrantRequested =
      !isContractor &&
      transformationStatus !== 'none' &&
      (flat.useGrant !== undefined ? flat.useGrant : (flat.useTransformationCredit ?? false));

    const rawCreditRequested =
      !isContractor &&
      transformationStatus !== 'none' &&
      !!flat.useCredit;

    const identity = resolveCanonicalFlatOwnerIdentity(flat, params.landowners);

    return {
      flatId: flat.id,
      isContractor,
      ownerKey: identity.ownerKey,
      ownerId: identity.ownerId,
      displayName: identity.displayName,
      tcOrTaxNo: identity.tcOrTaxNo,
      sharePercent: identity.sharePercent,
      primaryGrantFlatId: identity.primaryGrantFlatId,
      primaryCreditFlatId: identity.primaryCreditFlatId,
      rawGrantRequested,
      rawCreditRequested,
      grantLimit,
      creditLimit,
      isShop,
    };
  });

  const ownerGroupFlatsMap = new Map<string, FlatOwnerGrantPrecalc[]>();
  flatOwnerMetaList.forEach((meta) => {
    if (meta.isContractor) return;
    const list = ownerGroupFlatsMap.get(meta.ownerKey) || [];
    list.push(meta);
    ownerGroupFlatsMap.set(meta.ownerKey, list);
  });

  const ownerWinningGrantFlatIdMap = new Map<string, number>();
  const ownerWinningCreditFlatIdMap = new Map<string, number>();

  ownerGroupFlatsMap.forEach((group, ownerKey) => {
    const requestingGrant = group.filter((m) => m.rawGrantRequested);
    if (requestingGrant.length > 0) {
      const preferredPrimaryGrantId = group[0]?.primaryGrantFlatId;
      const preferredMatch =
        preferredPrimaryGrantId !== undefined
          ? requestingGrant.find((m) => m.flatId === preferredPrimaryGrantId)
          : undefined;
      if (preferredMatch) {
        ownerWinningGrantFlatIdMap.set(ownerKey, preferredMatch.flatId);
      } else {
        const sorted = [...requestingGrant].sort((a, b) => {
          if (b.grantLimit !== a.grantLimit) return b.grantLimit - a.grantLimit;
          if (a.isShop !== b.isShop) return a.isShop ? 1 : -1;
          return a.flatId - b.flatId;
        });
        ownerWinningGrantFlatIdMap.set(ownerKey, sorted[0].flatId);
      }
    }

    const requestingCredit = group.filter((m) => m.rawCreditRequested);
    if (requestingCredit.length > 0) {
      const preferredPrimaryCreditId = group[0]?.primaryCreditFlatId;
      const preferredMatch =
        preferredPrimaryCreditId !== undefined
          ? requestingCredit.find((m) => m.flatId === preferredPrimaryCreditId)
          : undefined;
      if (preferredMatch) {
        ownerWinningCreditFlatIdMap.set(ownerKey, preferredMatch.flatId);
      } else {
        const sorted = [...requestingCredit].sort((a, b) => {
          if (b.creditLimit !== a.creditLimit) return b.creditLimit - a.creditLimit;
          if (a.isShop !== b.isShop) return a.isShop ? 1 : -1;
          return a.flatId - b.flatId;
        });
        ownerWinningCreditFlatIdMap.set(ownerKey, sorted[0].flatId);
      }
    }
  });

  // Kat haritası ve Arsa Payı Mahsuplaşması için malik havuzu ön hesabı (Sıfır Toplamlı)
  const resolvedUnitFloorNumbers = synchronizedFlats.map((flat, idx) => {
    const fType = flat.flatType || 'standard';
    if (fType === 'mansard') return floorCount;
    if (flat.floorNumber !== undefined) return flat.floorNumber;
    if (fType === 'shop') return 0;
    if (fType === 'basement_shop' || fType === 'basement_flat' || fType === 'shelter' || fType === 'parking' || fType === 'storage') {
      return -1;
    }
    const resIdx = Math.max(0, idx - activeBasementShopCount - shopCount);
    const resFloorOffset = Math.floor(resIdx / Math.max(1, flatsPerFloor));
    return (hasShop ? 1 : 0) + resFloorOffset;
  });

  const floorUnitCountsMap = new Map<number, number>();
  resolvedUnitFloorNumbers.forEach((flNum) => {
    floorUnitCountsMap.set(flNum, (floorUnitCountsMap.get(flNum) || 0) + 1);
  });

  const defaultDenom = normalizeLandShareDenominator(params.totalLandShareDenominator);
  const weightedSharesForResults = calculateWeightedLandShares(synchronizedFlats, {
    denominator: defaultDenom,
    shopCoefficient: params.shopLandShareCoefficient,
  });
  let ownerPoolTotalConstructionValue = 0;
  let ownerPoolTotalLandShareNumerators = 0;
  let lastOwnerFlatIdx = -1;

  const flatEffectiveBasePrices = synchronizedFlats.map((flat, idx) => {
    const unitBaseCost = resolveUnitBaseCostForFlat(flat);
    const mult = flat.serefiyeMultiplier !== undefined ? flat.serefiyeMultiplier : 1.0;
    const effectiveUnitPrice = enableSerefiye
      ? Math.round(unitBaseCost * mult * serefiyeNormFactor * 100) / 100
      : unitBaseCost;
    const fallbackNum = weightedSharesForResults.byUnitId.get(flat.id)?.numerator ?? 0;
    const num = flat.landShareNumerator !== undefined ? flat.landShareNumerator : fallbackNum;
    const isContractor = flatOwnerMetaList[idx].isContractor;
    if (!isContractor) {
      ownerPoolTotalConstructionValue += Math.round((flat.area || 0) * effectiveUnitPrice);
      ownerPoolTotalLandShareNumerators += Math.max(0, num);
      lastOwnerFlatIdx = idx;
    }
    return { unitBaseCost, effectiveUnitPrice, num };
  });

  // Müteahhit payı olmayan, tüm malik tahsisleri tamamlanmış projelerde
  // ortak alanlar dahil proje bedelinin tamamını maliklere dağıt.
  const registeredShares = resolveEffectiveLandownerShares(params.landowners?.map(owner =>
    owner.originalSharePercent === undefined ? owner : {...owner, sharePercent: owner.originalSharePercent, landShareNumerator: undefined}), defaultDenom);
  const registeredOwners = registeredShares.validLandowners;
  const ownerLiabilityByUnit = new Map<number, number>();
  const canDistributeFullProject = projectModel !== 'contractorShare' &&
    (Boolean(params.customUnitLayout) || !flatOwnerMetaList.some(meta => meta.isContractor));
  const allOwnersAssigned = registeredOwners.length > 0 &&
    registeredOwners.every(owner => flatOwnerMetaList.some(meta => meta.ownerId === owner.id)) &&
    flatOwnerMetaList.every(meta => meta.isContractor || (!!meta.ownerId && registeredShares.sharePercentByOwnerId.has(meta.ownerId)));
  const weightsByUnit = synchronizedFlats.map((flat, idx) =>
    Math.max(0, flat.area * flatEffectiveBasePrices[idx].effectiveUnitPrice));
  let ownerPaymentDistributionStatus: CalculationResult['ownerPaymentDistributionStatus'] =
    canDistributeFullProject ? 'incomplete' : 'notApplicable';
  if (canDistributeFullProject && allOwnersAssigned && registeredShares.isBalancedTo100 &&
      registeredOwners.every(owner => (registeredShares.sharePercentByOwnerId.get(owner.id) ?? 0) > 0) &&
      weightsByUnit.every(w => Number.isFinite(w) && w > 0)) {
    const liabilityTotal = hasManualPrice || includeProfitOwner === 'yes'
      ? grandTotal : Math.max(0, subTotalCost + safeManualExtraCost + perFlatManualPriceDelta);
    if (params.ownerPaymentDistributionMode === 'unitArea' && !params.customUnitLayout) {
      distributeIntegerTotalByWeights(weightsByUnit, liabilityTotal).forEach((amount, idx) =>
        ownerLiabilityByUnit.set(synchronizedFlats[idx].id, amount));
      ownerPaymentDistributionStatus = 'unitArea';
    } else {
      const ownerAmounts = distributeIntegerTotalByWeights(registeredOwners.map(owner =>
        registeredShares.sharePercentByOwnerId.get(owner.id) ?? 0), liabilityTotal);
      registeredOwners.forEach((owner, ownerIdx) => {
        const indices = flatOwnerMetaList.flatMap((meta, idx) => !meta.isContractor && meta.ownerId === owner.id ? [idx] : []);
        const amounts = distributeIntegerTotalByWeights(indices.map(idx => weightsByUnit[idx]), ownerAmounts[ownerIdx]);
        indices.forEach((idx, i) => ownerLiabilityByUnit.set(synchronizedFlats[idx].id, amounts[i]));
      });
      ownerPaymentDistributionStatus = 'landShare';
    }
  }

  // Özel anlaşma yalnızca kayıtlı malikin ödeyeceği tutarı değiştirir; diğer maliklere fark yüklenmez.
  const specialCashByUnit = new Map<number, number>();
  const noSupportOwners = new Set<string>();
  for (const owner of params.landowners || []) {
    const mode = owner.paymentAgreementMode;
    if (!mode || mode === 'standard') continue;
    if (mode !== 'supportOnly' && mode !== 'fullExchange' && owner.agreedCashPayment === undefined) { ownerPaymentDistributionStatus = 'incomplete'; continue; }
    const indices = flatOwnerMetaList.flatMap((m, i) => !m.isContractor && m.ownerId === owner.id ? [i] : []);
    if (!indices.length) continue;
    if (mode === 'supportOnly' && !indices.some(i => { const m=flatOwnerMetaList[i]; return (ownerWinningGrantFlatIdMap.get(m.ownerKey)===m.flatId && m.grantLimit>0) || (ownerWinningCreditFlatIdMap.get(m.ownerKey)===m.flatId && m.creditLimit>0); })) { ownerPaymentDistributionStatus='incomplete'; continue; }
    const noSupport = mode === 'cashOnly' || mode === 'fullExchange';
    if (noSupport) noSupportOwners.add(owner.id);
    const cash = mode === 'supportOnly' || mode === 'fullExchange' ? 0 : Math.max(0, Math.round(Number(owner.agreedCashPayment) || 0));
    // Ödenmiş peşinatın hibe/krediyi tüketmemesi için nakit payı önce peşinatlara ayrılır.
    const deposits = indices.map(i => Math.max(0, Math.round(synchronizedFlats[i].downPayment || 0)));
    const depositBudget = Math.min(cash, deposits.reduce((sum, n) => sum + n, 0));
    const depositAllocation = distributeIntegerTotalByWeights(deposits, depositBudget);
    const cashRemainder = distributeIntegerTotalByWeights(indices.map(i => weightsByUnit[i] || 1), cash - depositBudget);
    indices.forEach((idx, i) => {
      const meta = flatOwnerMetaList[idx];
      const assignedCash = depositAllocation[i] + cashRemainder[i];
      const grant = !noSupport && ownerWinningGrantFlatIdMap.get(meta.ownerKey) === meta.flatId ? Math.max(0, meta.grantLimit) : 0;
      const credit = !noSupport && ownerWinningCreditFlatIdMap.get(meta.ownerKey) === meta.flatId ? Math.max(0, meta.creditLimit) : 0;
      specialCashByUnit.set(meta.flatId, assignedCash);
      ownerLiabilityByUnit.set(meta.flatId, assignedCash + grant + credit);
    });
    if (ownerPaymentDistributionStatus !== 'incomplete') ownerPaymentDistributionStatus = 'agreement';
  }
  let landShareDiffRunningSum = 0;

  synchronizedFlats.forEach((flat, idx) => {
    const ownerMeta = flatOwnerMetaList[idx];
    const isContractor = ownerMeta.isContractor;
    const isOwner = !isContractor;

    const { unitBaseCost, effectiveUnitPrice, num } = flatEffectiveBasePrices[idx];

    // Merkezi Borç Hesaplama Fonksiyonu Kullanımı
    const grantLimit = ownerMeta.grantLimit;
    const creditLimit = ownerMeta.creditLimit;

    const ownerGroup = ownerGroupFlatsMap.get(ownerMeta.ownerKey) || [];
    const winningGrantFlatId = ownerWinningGrantFlatIdMap.get(ownerMeta.ownerKey);
    const isGrantActive = !isContractor && !noSupportOwners.has(ownerMeta.ownerId || "") && ownerMeta.rawGrantRequested && winningGrantFlatId === flat.id;
    const grantBlockedByOwnerLimit =
      !isContractor &&
      ownerGroup.length > 1 &&
      winningGrantFlatId !== undefined &&
      winningGrantFlatId !== flat.id;

    const winningCreditFlatId = ownerWinningCreditFlatIdMap.get(ownerMeta.ownerKey);
    const isCreditActive = !isContractor && !noSupportOwners.has(ownerMeta.ownerId || "") && ownerMeta.rawCreditRequested && winningCreditFlatId === flat.id;
    const creditBlockedByOwnerLimit =
      !isContractor &&
      ownerGroup.length > 1 &&
      winningCreditFlatId !== undefined &&
      winningCreditFlatId !== flat.id;

    const debtCalc = calculateNetDebt({
      area: flat.area,
      unitPrice: effectiveUnitPrice,
      downPayment: Math.min(Math.max(0, flat.downPayment || 0), specialCashByUnit.get(flat.id) ?? Infinity),
      grant: isGrantActive ? grantLimit : 0,
      credit: isCreditActive ? creditLimit : 0,
      isContractorShare: isContractor,
      grossPayOverride: ownerLiabilityByUnit.get(flat.id),
      extraCosts: isOwner ? equalShareCost : 0
    });

    const { grossPay, netRemainingDebt, usedGrant, usedCredit, usedDownPayment } = debtCalc;
    const paid = usedDownPayment; // debtCalc içinde hesaplanan kullanılan peşinat
    const contractorShareDeduction = isContractor ? grossPay : 0;
    const serefiyeAdjustedCost = grossPay;

    // Arsa Payı Oranı ve Sıfır-Toplamlı Malik Mahsuplaşma Farkı Hesabı
    const den = flat.landShareDenominator !== undefined ? flat.landShareDenominator : defaultDenom;
    const landShareRatio = den > 0 ? (num / den) * 100 : 0;
    const baseGrossPay = Math.round(flat.area * effectiveUnitPrice);
    let landShareDifference = 0;
    if (enableLandShare && !isContractor && ownerPoolTotalLandShareNumerators > 0) {
      if (idx === lastOwnerFlatIdx) {
        landShareDifference = -landShareDiffRunningSum;
      } else {
        const ownerNormalizedRatio = Math.max(0, num) / ownerPoolTotalLandShareNumerators;
        const ownerLandValueEntitlement = ownerNormalizedRatio * ownerPoolTotalConstructionValue;
        landShareDifference = Math.round(baseGrossPay - ownerLandValueEntitlement);
        landShareDiffRunningSum += landShareDifference;
      }
    }

    const totalSupport = usedGrant + usedCredit;

    const p1 = Math.round(netRemainingDebt * s1 * 100) / 100;
    const p2 = Math.round(netRemainingDebt * s2 * 100) / 100;
    const p3 = Math.round(netRemainingDebt * s3 * 100) / 100;
    const p4 = Math.round(netRemainingDebt * s4 * 100) / 100;
    const p5 = Math.round(netRemainingDebt * s5 * 100) / 100;

    const effectiveInstallmentCount = Math.max(1, installmentCount || 12);
    const hybridInterim1 = paymentPlanType === 'hybrid' ? Math.round(netRemainingDebt * 0.25) : 0;
    const hybridInterim2 = paymentPlanType === 'hybrid' ? Math.round(netRemainingDebt * 0.15) : 0;
    const installmentPrincipal = paymentPlanType === 'hybrid'
      ? Math.max(0, netRemainingDebt - hybridInterim1 - hybridInterim2)
      : netRemainingDebt;
    const monthlyInstallment = Math.round((installmentPrincipal / effectiveInstallmentCount) * 100) / 100;

    if (paymentPlanType === 'installments') {
      const perStageInstallment = Math.round((netRemainingDebt / 5) * 100) / 100;
      totalStageIncomes[0] += perStageInstallment + paid;
      totalStageIncomes[1] += perStageInstallment;
      totalStageIncomes[2] += perStageInstallment;
      totalStageIncomes[3] += perStageInstallment;
      totalStageIncomes[4] += Math.round((netRemainingDebt - perStageInstallment * 4) * 100) / 100;
    } else if (paymentPlanType === 'hybrid') {
      const perStageHybridInstallment = Math.round((installmentPrincipal / 5) * 100) / 100;
      totalStageIncomes[0] += perStageHybridInstallment + paid;
      totalStageIncomes[1] += perStageHybridInstallment;
      totalStageIncomes[2] += perStageHybridInstallment + hybridInterim1;
      totalStageIncomes[3] += perStageHybridInstallment;
      totalStageIncomes[4] += Math.round((installmentPrincipal - perStageHybridInstallment * 4) * 100) / 100 + hybridInterim2;
    } else {
      totalStageIncomes[0] += p1 + paid;
      totalStageIncomes[1] += p2;
      totalStageIncomes[2] += p3;
      totalStageIncomes[3] += p4;
      totalStageIncomes[4] += p5;
    }

    const flatType = flat.flatType || 'standard';
    const floorNumber = resolvedUnitFloorNumbers[idx];

    // Çıkma Payı Alanı: Üst katlarda konsol/tabla çıkması varsa o kattaki gerçek bağımsız bölüm sayısına bölünür
    const floorCantileverTotal = upperFloorArea - activeBaseArea;
    const unitsOnThisFloor = floorUnitCountsMap.get(floorNumber) || Math.max(1, params.flatsPerFloor || 2);
    const cantileverAreaShare = (floorNumber > 0 && floorCantileverTotal > 0)
      ? Math.round((floorCantileverTotal / unitsOnThisFloor) * 100) / 100
      : 0;

    const unitBreakdown = calculateUnitAreaBreakdown({
      area: flat.area,
      flatType,
      floorNumber,
      balconyDepth: params.balconyDepth,
      duplexAddArea,
    });
    const {
      grossArea,
      totalGrossArea,
      netArea,
      balconyAreaShare,
      commonAreaShare,
    } = unitBreakdown;

    const resolvedResultName = isContractor
      ? !flat.name ||
        isPlaceholderOwnerName(flat.name) ||
        flat.name.startsWith('Daire Sahibi') ||
        flat.name.trim() === 'Müteahhit'
        ? `Müteahhit Payı (Daire ${flat.id})`
        : flat.name
      : ownerMeta.displayName || flat.name || `Malik ${flat.id}`;
    const resolvedResultTc = isContractor ? '-' : ownerMeta.tcOrTaxNo || '';

    flatResults.push({
      id: flat.id,
      name: resolvedResultName,
      tc: resolvedResultTc,
      area: flat.area,
      unitPrice: Math.round(unitBaseCost * 100) / 100,
      effectiveUnitPrice: Math.round(effectiveUnitPrice * 100) / 100,
      grossPay: Math.round(grossPay * 100) / 100,
      contractorShareDeduction: Math.round(contractorShareDeduction * 100) / 100,
      downPayment: paid,
      usedCredit,
      useGrant: isGrantActive,
      useCredit: isCreditActive,
      usedGrant,
      grantLimit: grantLimit,
      creditLimit: creditLimit,
      totalSupport,
      netRemainingDebt: Math.round(netRemainingDebt * 100) / 100,
      isContractorShare: isContractor,
      salePrice: flat.salePrice !== undefined ? flat.salePrice : Math.round(flat.area * ((flat.flatType === 'shop' || flat.flatType === 'basement_shop') ? finalShopPrice : finalFlatPrice) * 1.5 * (flat.serefiyeMultiplier || 1.0)),
      flatType: (flat.flatType || 'standard') as any,
      description: flat.description,
      floorNumber: floorNumber,
      facade: flat.facade,
      serefiyeMultiplier: flat.serefiyeMultiplier,
      serefiyeAdjustedCost: Math.round(serefiyeAdjustedCost * 100) / 100,
      landShareNumerator: num,
      landShareDenominator: den,
      landShareRatio: Math.round(landShareRatio * 100) / 100,
      landShareDifference: Math.round(landShareDifference * 100) / 100,
      netArea,
      grossArea,
      totalGrossArea,
      commonAreaShare,
      cantileverAreaShare,
      balconyAreaShare,
      stagePayments: [p1, p2, p3, p4, p5],
      monthlyInstallment,
      ownerId: ownerMeta.ownerId,
      ownerKey: ownerMeta.ownerKey,
      hasBasementAnnex: flat.hasBasementAnnex,
      groundFloorArea: flat.groundFloorArea,
      basementAnnexArea: flat.basementAnnexArea,
      multiFloorLabel: flat.multiFloorLabel,
      grantBlockedByOwnerLimit,
      grantUsedOnFlatId: winningGrantFlatId,
      creditBlockedByOwnerLimit,
      creditUsedOnFlatId: winningCreditFlatId,
    });
  });

  // Malik bazlı konsolide özetlerin üretimi (Çoklu bağımsız bölüm sahipliği & 6306 tek hibe/kredi özeti & toplam arsa payı)
  const ownerConsolidatedSummaries: OwnerConsolidatedSummary[] = [];
  const processedOwnerKeys = new Set<string>();

  const buildConsolidatedSummaryForKey = (
    ownerKey: string,
    ownerFlats: FlatCalcResult[],
    landownerRecord?: LandownerItem
  ): OwnerConsolidatedSummary => {
    const assignedFlatIds = ownerFlats.map((f) => f.id);
    const totalGrossArea = Math.round(ownerFlats.reduce((s, f) => s + (f.grossArea || f.area || 0), 0) * 100) / 100;
    const totalNetArea = Math.round(ownerFlats.reduce((s, f) => s + (f.netArea || 0), 0) * 100) / 100;
    const totalGrossPay = Math.round(ownerFlats.reduce((s, f) => s + (f.grossPay || 0), 0) * 100) / 100;
    const totalLandShareNumerator = ownerFlats.reduce(
      (s, f) => s + (weightedSharesForResults.byUnitId.get(f.id)?.numerator ?? f.landShareNumerator ?? 0),
      0
    );
    const usedGrantTotal = Math.round(ownerFlats.reduce((s, f) => s + (f.usedGrant || 0), 0) * 100) / 100;
    const usedCreditTotal = Math.round(ownerFlats.reduce((s, f) => s + (f.usedCredit || 0), 0) * 100) / 100;
    const totalDownPayment = Math.round(ownerFlats.reduce((s, f) => s + (f.downPayment || 0), 0) * 100) / 100;
    const totalNetRemainingDebt = Math.round(ownerFlats.reduce((s, f) => s + (f.netRemainingDebt || 0), 0) * 100) / 100;
    const totalMonthlyInstallment = Math.round(ownerFlats.reduce((s, f) => s + (f.monthlyInstallment || 0), 0) * 100) / 100;
    const stagePaymentsTotal: [number, number, number, number, number] = [0, 0, 0, 0, 0];
    ownerFlats.forEach((f) => {
      for (let sIdx = 0; sIdx < 5; sIdx++) {
        stagePaymentsTotal[sIdx] = Math.round((stagePaymentsTotal[sIdx] + (f.stagePayments[sIdx] || 0)) * 100) / 100;
      }
    });
    const activeGrantFlat = ownerFlats.find((f) => (f.usedGrant || 0) > 0);
    const activeCreditFlat = ownerFlats.find((f) => (f.usedCredit || 0) > 0);
    const firstFlat = ownerFlats[0];

    const resolvedDisplayName = landownerRecord?.name || firstFlat?.name || 'Kat Maliki';
    const resolvedGrantFlatId = activeGrantFlat?.id || ownerWinningGrantFlatIdMap.get(ownerKey);
    const resolvedCreditFlatId = activeCreditFlat?.id || ownerWinningCreditFlatIdMap.get(ownerKey);

    return {
      ownerKey,
      ownerId: landownerRecord?.id || firstFlat?.ownerId,
      displayName: resolvedDisplayName,
      ownerName: resolvedDisplayName,
      tcOrTaxNo: landownerRecord?.tcOrTaxNo || (firstFlat?.tc && firstFlat.tc !== '-' ? firstFlat.tc : undefined),
      sharePercent: landownerRecord?.sharePercent,
      assignedFlatIds,
      assignedUnitCount: assignedFlatIds.length,
      isMultiUnitOwner: assignedFlatIds.length > 1,
      totalGrossArea,
      totalNetArea,
      totalGrossPay,
      totalLandShareNumerator,
      landShareDenominator: defaultDenom,
      activeGrantFlatId: resolvedGrantFlatId,
      grantFlatId: resolvedGrantFlatId,
      activeCreditFlatId: resolvedCreditFlatId,
      creditFlatId: resolvedCreditFlatId,
      usedGrantTotal,
      usedGrant: usedGrantTotal,
      usedCreditTotal,
      usedCredit: usedCreditTotal,
      totalDownPayment,
      totalNetRemainingDebt,
      totalMonthlyInstallment,
      stagePaymentsTotal,
    };
  };

  if (Array.isArray(params.landowners) && params.landowners.length > 0) {
    params.landowners.forEach((owner) => {
      const key = `ownerId:${owner.id}`;
      processedOwnerKeys.add(key);
      const matchingFlats = flatResults.filter((f) => !f.isContractorShare && f.ownerKey === key);
      ownerConsolidatedSummaries.push(buildConsolidatedSummaryForKey(key, matchingFlats, owner));
    });
  }

  flatResults.forEach((f) => {
    if (f.isContractorShare) return;
    const key = f.ownerKey || `flat:${f.id}`;
    if (processedOwnerKeys.has(key)) return;
    processedOwnerKeys.add(key);
    const matchingFlats = flatResults.filter((item) => !item.isContractorShare && (item.ownerKey || `flat:${item.id}`) === key);
    ownerConsolidatedSummaries.push(buildConsolidatedSummaryForKey(key, matchingFlats));
  });

  const totalMonthlyInstallments = flatResults
    .filter((f) => !f.isContractorShare)
    .reduce((sum, f) => sum + f.monthlyInstallment, 0);

  const stagesMeta = [
    { name: '1. Aşama: Sözleşme İmzası / Peşinat', matMult: 0.1, labMult: 0.05 },
    { name: '2. Aşama: Subasman / Temel Seviyesi', matMult: 0.25, labMult: 0.2 },
    { name: '3. Aşama: Kaba İnşaat Bitimi (Betonarme)', matMult: 0.35, labMult: 0.35 },
    { name: '4. Aşama: İnce İnşaat & Tesisatlar (Banka Hakedişi)', matMult: 0.2, labMult: 0.3 },
    { name: '5. Aşama: İskân & Anahtar Teslim', matMult: 0.1, labMult: 0.1 },
  ];

  let cumulativeBalance = 0;
  const cashFlowRows: CashFlowRow[] = stagesMeta.map((st, i) => {
    const income = totalStageIncomes[i];
    const supplierExp = totalMaterialCost * st.matMult;
    const laborExp = totalLaborCost * st.labMult;
    const totalExp = supplierExp + laborExp;
    const periodBalance = income - totalExp;
    cumulativeBalance += periodBalance;

    return {
      stageNumber: i + 1,
      name: st.name,
      income,
      expense: totalExp,
      periodBalance,
      cumulativeBalance,
    };
  });

  return {
    totalArea,
    baseArea: Math.round(activeBaseArea * 100) / 100,
    flatCount: effectiveFlatCount,
    normalFlats: normalFloorFlats,
    extraMansardFlats,
    roofAtticArea,
    upperFloorArea: Math.round(upperFloorArea * 100) / 100,
    isMansardIndependent: isMansard,
    isDuplexUnified: isDuplex,
    autoDurationMonths,
    finalMonths,
    totalDays,
    kabaDaysTotal,
    inceDaysTotal,
    paymentPlanType,
    installmentCount: Math.max(1, installmentCount || 12),
    totalMonthlyInstallments: Math.round(totalMonthlyInstallments * 100) / 100,
    officialCost,
    sgkSalesCost,
    kabaTotalCost,
    systemsCost,
    finishingTotalCost,
    subTotalCost,
    profitAmount,
    grandTotal,
    netCostPerSqM,
    grossCostPerSqM,
    netUsdPerSqM,
    grossUsdPerSqM,
    baseCostPerSqM,
    concreteM3,
    steelTon,
    brickM2,
    formworkM2,
    excavationM3,
    kabaLaborCost,
    kabaMaterialCost,
    fineLaborCost,
    fineMaterialCost,
    systemsLaborCost,
    systemsMaterialCost,
    officialLaborCost,
    officialMaterialCost,
    totalLaborCost,
    totalMaterialCost,
    cashFlowRows,
    flatResults,
    ownerConsolidatedSummaries,
    ownerPaymentDistributionStatus,
    calculatedAt: new Date().toLocaleDateString('tr-TR'),

    // Otopark Harcı Hesaplama Çıktıları
    parkingRequiredSpaces,
    parkingDeficientSpaces,
    parkingBirimBedeli,
    parkingFeeMin,
    parkingFeeMax,
    parkingFeeActual,
    parkingFeePerFlat,
    parkingFeeIsKentselDiscount,

    // Zemin & Enflasyon Çıktıları
    soilTypeMultiplier,
    soilImprovementCost,
    totalSoilExtraCost,
    inflationBufferAmount,
    constructionCostBeforeInflation,
    activeBaseArea,

    // İnovatif Seçenekler Maliyet Çıktıları
    underfloorHeatingCost,
    waterFiltrationCost,
    acCostTotal,
    acCostPerFlat: acPricePerFlat,
    acBtuInfo: selectedAcPreset.btu,
    acTitle: selectedAcPreset.title,
    acTargetArea: selectedAcPreset.targetArea,
    acLaborShare: acLaborPercent,
    acUnitCount,
    residentialUnitsCount,
    shopUnitsCount: totalShopUnits,
    thermostaticMixerCost,
    thermostaticMixerPricePerFlat,
    thermostaticMixerUnits,
    linearDrainCost,
    linearDrainPricePerFlat,
    linearDrainUnits,
    bathroomHumidityFanCost,
    bathroomHumidityFanPricePerFlat,
    bathroomHumidityFanUnits,
    touchlessKitchenFaucetCost,
    touchlessKitchenFaucetPricePerFlat,
    touchlessKitchenFaucetUnits,
    smartDoorLockCost,
    smartDoorLockPricePerFlat,
    smartDoorLockUnits,
    generatorCost,
    generatorPricePerFlat,
    generatorUnits,
    generatorScope,
    porcelainCountertopCost,
    porcelainCountertopPricePerFlat,
    porcelainCountertopUnits,

    // Standart Kat ve Bağımsız Bölüm Tanımları
    floorStructure: getFloorStructureSummary(params),
    unitBreakdown: getUnitBreakdownSummary(params, flatResults),
    floorStructureLabel: getFloorStructureSummary(params).shortLabel,
    detailedFloorLabel: getFloorStructureSummary(params).detailedLabel,
    totalFloorsCount: getFloorStructureSummary(params).totalBuildingStoreys,
    aboveGroundFloorsCount: getFloorStructureSummary(params).aboveGroundFloors,
    basementFloorsCount: getFloorStructureSummary(params).basementFloorsCount,
    normalFloorsCount: getFloorStructureSummary(params).normalFloorsCount,
    totalUnitsCount: getUnitBreakdownSummary(params, flatResults).totalUnits,
    commercialUnitsCount: getUnitBreakdownSummary(params, flatResults).commercialCount,
    contractorUnitsCount: getUnitBreakdownSummary(params, flatResults).contractorUnitsCount,
    ownerUnitsCount: getUnitBreakdownSummary(params, flatResults).ownerUnitsCount,
    unitBreakdownLabel: getUnitBreakdownSummary(params, flatResults).shortLabel,
    ownershipBreakdownLabel: getUnitBreakdownSummary(params, flatResults).ownershipBreakdownLabel,
  };
}
