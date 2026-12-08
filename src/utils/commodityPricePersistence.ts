import type { CalculationResult, CompanyProfile, ProjectParams } from '../types';
import { DEFAULT_PARAMS } from './calculatorEngine';
import type {
  AnyCompanyPriceKey,
  BasePrice,
  ConcreteGradeKey,
  ConstructionMaterialPriceCatalog,
  ReinforcementKey,
} from './companyPrices';

export type CommodityFactorType = 'kaba' | 'ince' | 'multiplier' | 'none';

export interface CommodityPriceSpec {
  itemId: string;
  paramKey: keyof ProjectParams;
  /** Company-wide persistent catalog key (saved in CompanyProfile.basePrices & synced to Firestore). */
  companyPriceKey?: AnyCompanyPriceKey;
  /** Also synchronize grade/type specific concrete or reinforcement catalog entries. */
  materialCatalogKind?: 'concrete' | 'reinforcement';
  factorType: CommodityFactorType;
  /** For commercial variants (i5_shop = 20% of priceKitchen, i6_shop = 40% of priceDoors). */
  commercialRatio?: number;
  /** Items whose engine fallback triggers on 0 require > 0 input (use Reset to revert to default). */
  requiresPositiveValue?: boolean;
  note?: string;
  defaultValue: number;
}

const CONCRETE_GRADE_KEYS: readonly ConcreteGradeKey[] = [
  'c25_30',
  'c30_37',
  'c35_45',
  'c40_50',
  'c50_60',
];

const REINFORCEMENT_KEYS: readonly ReinforcementKey[] = [
  's420_nervurlu',
  'b500c_nervurlu',
  'hasir_celik',
];

export const COMMODITY_PRICE_SPECS: Record<string, CommodityPriceSpec> = {
  // Kaba İnşaat
  k1: {
    itemId: 'k1',
    paramKey: 'priceConcrete',
    companyPriceKey: 'priceConcrete',
    materialCatalogKind: 'concrete',
    factorType: 'kaba',
    defaultValue: DEFAULT_PARAMS.priceConcrete ?? 3850,
  },
  k2: {
    itemId: 'k2',
    paramKey: 'priceSteel',
    companyPriceKey: 'priceSteel',
    materialCatalogKind: 'reinforcement',
    factorType: 'kaba',
    defaultValue: DEFAULT_PARAMS.priceSteel ?? 36200,
  },
  k_total_labor: {
    itemId: 'k_total_labor',
    paramKey: 'totalLaborUnitPrice',
    companyPriceKey: 'totalLaborUnitPrice',
    factorType: 'kaba',
    defaultValue: DEFAULT_PARAMS.totalLaborUnitPrice ?? 0,
  },
  k3: {
    itemId: 'k3',
    paramKey: 'priceSteelLabor',
    companyPriceKey: 'priceSteelLabor',
    factorType: 'kaba',
    defaultValue: DEFAULT_PARAMS.priceSteelLabor ?? 4800,
  },
  k4: {
    itemId: 'k4',
    paramKey: 'priceFormworkLabor',
    companyPriceKey: 'priceFormworkLabor',
    factorType: 'kaba',
    defaultValue: DEFAULT_PARAMS.priceFormworkLabor ?? 1100,
  },
  k5: {
    itemId: 'k5',
    paramKey: 'priceBrickMaterial',
    companyPriceKey: 'priceBrickMaterial',
    factorType: 'kaba',
    defaultValue: DEFAULT_PARAMS.priceBrickMaterial ?? 240,
  },
  k6: {
    itemId: 'k6',
    paramKey: 'priceBrickLabor',
    companyPriceKey: 'priceBrickLabor',
    factorType: 'kaba',
    defaultValue: DEFAULT_PARAMS.priceBrickLabor ?? 420,
  },
  k7: {
    itemId: 'k7',
    paramKey: 'priceExcavation',
    companyPriceKey: 'priceExcavation',
    factorType: 'kaba',
    defaultValue: DEFAULT_PARAMS.priceExcavation ?? 320,
  },
  k_soil_improvement: {
    itemId: 'k_soil_improvement',
    paramKey: 'soilImprovementCostPerBaseM2',
    companyPriceKey: 'soilImprovementCostPerBaseM2',
    factorType: 'multiplier',
    defaultValue: 1800,
  },
  k_soil_fixed: {
    itemId: 'k_soil_fixed',
    paramKey: 'soilImprovementFixedCost',
    factorType: 'multiplier',
    defaultValue: 0,
  },

  // İnce İnşaat
  i1: {
    itemId: 'i1',
    paramKey: 'pricePlumbing',
    companyPriceKey: 'pricePlumbing',
    factorType: 'ince',
    defaultValue: DEFAULT_PARAMS.pricePlumbing ?? 75000,
  },
  i2: {
    itemId: 'i2',
    paramKey: 'priceElectric',
    companyPriceKey: 'priceElectric',
    factorType: 'ince',
    defaultValue: DEFAULT_PARAMS.priceElectric ?? 60000,
  },
  i3: {
    itemId: 'i3',
    paramKey: 'pricePvc',
    companyPriceKey: 'pricePvc',
    factorType: 'ince',
    defaultValue: DEFAULT_PARAMS.pricePvc ?? 4800,
  },
  i4: {
    itemId: 'i4',
    paramKey: 'priceTiles',
    companyPriceKey: 'priceTiles',
    factorType: 'ince',
    defaultValue: DEFAULT_PARAMS.priceTiles ?? 850,
  },
  i5: {
    itemId: 'i5',
    paramKey: 'priceKitchen',
    companyPriceKey: 'priceKitchen',
    factorType: 'ince',
    defaultValue: DEFAULT_PARAMS.priceKitchen ?? 135000,
  },
  i5_shop: {
    itemId: 'i5_shop',
    paramKey: 'priceKitchen',
    companyPriceKey: 'priceKitchen',
    factorType: 'ince',
    commercialRatio: 0.2,
    note: 'Konut mutfak baz fiyatı düzenlenir; ticari dükkânlara otomatik %20 katsayısı uygulanır.',
    defaultValue: DEFAULT_PARAMS.priceKitchen ?? 135000,
  },
  i6: {
    itemId: 'i6',
    paramKey: 'priceDoors',
    companyPriceKey: 'priceDoors',
    factorType: 'ince',
    defaultValue: DEFAULT_PARAMS.priceDoors ?? 85000,
  },
  i6_shop: {
    itemId: 'i6_shop',
    paramKey: 'priceDoors',
    companyPriceKey: 'priceDoors',
    factorType: 'ince',
    commercialRatio: 0.4,
    note: 'Konut kapı baz fiyatı düzenlenir; ticari dükkânlara otomatik %40 katsayısı uygulanır.',
    defaultValue: DEFAULT_PARAMS.priceDoors ?? 85000,
  },
  i7: {
    itemId: 'i7',
    paramKey: 'pricePaintPlaster',
    companyPriceKey: 'pricePaintPlaster',
    factorType: 'ince',
    defaultValue: DEFAULT_PARAMS.pricePaintPlaster ?? 520,
  },
  i8: {
    itemId: 'i8',
    paramKey: 'porcelainCountertopPricePerFlat',
    companyPriceKey: 'porcelainCountertopPricePerFlat',
    factorType: 'none',
    requiresPositiveValue: true,
    defaultValue: 25000,
  },

  // Mekanik / Elektrik / Konfor Sistemleri
  t1: {
    itemId: 't1',
    paramKey: 'costElevator',
    companyPriceKey: 'costElevator',
    factorType: 'multiplier',
    defaultValue: DEFAULT_PARAMS.costElevator ?? 350000,
  },
  t2: {
    itemId: 't2',
    paramKey: 'priceGas',
    companyPriceKey: 'priceGas',
    factorType: 'multiplier',
    defaultValue: DEFAULT_PARAMS.priceGas ?? 65000,
  },
  t3: {
    itemId: 't3',
    paramKey: 'priceSmartHome',
    companyPriceKey: 'priceSmartHome',
    factorType: 'multiplier',
    defaultValue: DEFAULT_PARAMS.priceSmartHome ?? 15000,
  },
  t4: {
    itemId: 't4',
    paramKey: 'costIntercom',
    companyPriceKey: 'costIntercom',
    factorType: 'multiplier',
    defaultValue: DEFAULT_PARAMS.costIntercom ?? 50000,
  },
  t5: {
    itemId: 't5',
    paramKey: 'underfloorHeatingPricePerM2',
    companyPriceKey: 'underfloorHeatingPricePerM2',
    factorType: 'none',
    defaultValue: 750,
  },
  t6: {
    itemId: 't6',
    paramKey: 'waterFiltrationPrice',
    companyPriceKey: 'waterFiltrationPrice',
    factorType: 'none',
    defaultValue: 150000,
  },
  t7: {
    itemId: 't7',
    paramKey: 'acCustomPricePerFlat',
    companyPriceKey: 'acCustomPricePerFlat',
    factorType: 'none',
    requiresPositiveValue: true,
    defaultValue: 45000,
  },
  t8: {
    itemId: 't8',
    paramKey: 'thermostaticMixerPricePerFlat',
    companyPriceKey: 'thermostaticMixerPricePerFlat',
    factorType: 'none',
    requiresPositiveValue: true,
    defaultValue: 6500,
  },
  t9: {
    itemId: 't9',
    paramKey: 'linearDrainPricePerFlat',
    companyPriceKey: 'linearDrainPricePerFlat',
    factorType: 'none',
    requiresPositiveValue: true,
    defaultValue: 2800,
  },
  t9b: {
    itemId: 't9b',
    paramKey: 'bathroomHumidityFanPricePerFlat',
    companyPriceKey: 'bathroomHumidityFanPricePerFlat',
    factorType: 'none',
    requiresPositiveValue: true,
    defaultValue: 3200,
  },
  t10: {
    itemId: 't10',
    paramKey: 'touchlessKitchenFaucetPricePerFlat',
    companyPriceKey: 'touchlessKitchenFaucetPricePerFlat',
    factorType: 'none',
    requiresPositiveValue: true,
    defaultValue: 8500,
  },
  t11: {
    itemId: 't11',
    paramKey: 'smartDoorLockPricePerFlat',
    companyPriceKey: 'smartDoorLockPricePerFlat',
    factorType: 'none',
    requiresPositiveValue: true,
    defaultValue: 8500,
  },
  t12: {
    itemId: 't12',
    paramKey: 'generatorPrice',
    companyPriceKey: 'generatorPrice',
    factorType: 'none',
    requiresPositiveValue: true,
    defaultValue: 240000,
  },

  // Resmi & İdari Giderler
  r1: {
    itemId: 'r1',
    paramKey: 'costNotaryContract',
    companyPriceKey: 'costNotaryContract',
    factorType: 'multiplier',
    defaultValue: DEFAULT_PARAMS.costNotaryContract ?? 40000,
  },
  r2: {
    itemId: 'r2',
    paramKey: 'costCompany',
    companyPriceKey: 'costCompany',
    factorType: 'multiplier',
    defaultValue: DEFAULT_PARAMS.costCompany ?? 50000,
  },
  r3: {
    itemId: 'r3',
    paramKey: 'priceProjectPermit',
    companyPriceKey: 'priceProjectPermit',
    factorType: 'multiplier',
    defaultValue: DEFAULT_PARAMS.priceProjectPermit ?? 580,
  },
  r4: {
    itemId: 'r4',
    paramKey: 'priceSgk',
    companyPriceKey: 'priceSgk',
    factorType: 'multiplier',
    defaultValue: DEFAULT_PARAMS.priceSgk ?? 460,
  },
  r5: {
    itemId: 'r5',
    paramKey: 'costInsurance',
    companyPriceKey: 'costInsurance',
    factorType: 'multiplier',
    defaultValue: DEFAULT_PARAMS.costInsurance ?? 35000,
  },
  r6: {
    itemId: 'r6',
    paramKey: 'costSalesMarketing',
    companyPriceKey: 'costSalesMarketing',
    factorType: 'multiplier',
    defaultValue: DEFAULT_PARAMS.costSalesMarketing ?? 30000,
  },

  // Ortak Ekstra Giderler
  o1: {
    itemId: 'o1',
    paramKey: 'manualEqualExtraCost',
    factorType: 'none',
    defaultValue: 0,
  },
};

export function getCommodityPriceSpec(itemId: string): CommodityPriceSpec | null {
  return COMMODITY_PRICE_SPECS[itemId] ?? null;
}

export function getCurrentMonthIstanbul(date: Date = new Date()): string {
  return date.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }).slice(0, 7);
}

/**
 * Parses user-typed Turkish or standard numeric strings into a finite non-negative number.
 * Examples: "85000" -> 85000, "85.000" -> 85000, "1.250.000,50" -> 1250000.5, "4250,75" -> 4250.75, "4250.5" -> 4250.5
 */
export function parsePriceInput(raw: string): number | null {
  const cleaned = raw.replace(/[₺$\s]/g, '').trim();
  if (!cleaned) return null;

  let normalized = cleaned;
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    // Decide which is the decimal separator by last occurrence
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    normalized = cleaned.replace(',', '.');
  } else if (hasDot) {
    // In Turkish input, "65.000" or "1.250.000" uses dots as thousands separators
    if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100) / 100;
}

/**
 * Returns the active base TL price currently backing a takeoff item.
 */
export function getCurrentBasePriceForItem(
  itemId: string,
  params: ProjectParams,
  results: CalculationResult
): number {
  const spec = getCommodityPriceSpec(itemId);
  if (!spec) return 0;

  if (itemId === 'k4') {
    const explicit = params.priceFormworkLabor;
    if (explicit !== undefined && Number.isFinite(explicit)) return Math.max(0, explicit);
    return Math.max(0, params.costKabaWork ? params.costKabaWork * 0.5 : spec.defaultValue);
  }
  if (itemId === 't6') {
    if (params.waterFiltrationPrice !== undefined && Number.isFinite(params.waterFiltrationPrice)) {
      return Math.max(0, params.waterFiltrationPrice);
    }
    return results.waterFiltrationCost || spec.defaultValue;
  }
  if (itemId === 't7') {
    if (params.acCustomPricePerFlat !== undefined && params.acCustomPricePerFlat > 0) {
      return params.acCustomPricePerFlat;
    }
    return results.acCostPerFlat || spec.defaultValue;
  }
  if (itemId === 't12') {
    if (params.generatorPrice !== undefined && params.generatorPrice > 0) {
      return params.generatorPrice;
    }
    return results.generatorCost || spec.defaultValue;
  }

  const rawValue = params[spec.paramKey];
  if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
    return Math.max(0, rawValue);
  }
  return spec.defaultValue;
}

export interface SavedCompanyCommodityPrice {
  amount: number;
  month: string;
  source: string;
}

/**
 * Resolves the company-wide persistent price (in TL) saved for a takeoff item, if any.
 */
export function getSavedCompanyPriceForItem(
  itemId: string,
  profile: CompanyProfile,
  params: ProjectParams
): SavedCompanyCommodityPrice | null {
  const spec = getCommodityPriceSpec(itemId);
  if (!spec?.companyPriceKey) return null;

  if (spec.materialCatalogKind === 'concrete') {
    const grade = (params.concreteGrade || 'c30_37') as ConcreteGradeKey;
    const specific = CONCRETE_GRADE_KEYS.includes(grade)
      ? profile.constructionMaterialPrices?.concrete?.[grade]
      : undefined;
    if (typeof specific === 'number' && Number.isFinite(specific) && specific >= 0) {
      return {
        amount: specific,
        month: profile.constructionMaterialPrices?.month || '',
        source: profile.constructionMaterialPrices?.source || 'Firma Kalıcı Fiyatı',
      };
    }
  }

  if (spec.materialCatalogKind === 'reinforcement') {
    const steelType = (params.steelType || 's420_nervurlu') as ReinforcementKey;
    const specific = REINFORCEMENT_KEYS.includes(steelType)
      ? profile.constructionMaterialPrices?.reinforcement?.[steelType]
      : undefined;
    if (typeof specific === 'number' && Number.isFinite(specific) && specific >= 0) {
      return {
        amount: specific,
        month: profile.constructionMaterialPrices?.month || '',
        source: profile.constructionMaterialPrices?.source || 'Firma Kalıcı Fiyatı',
      };
    }
  }

  const saved = profile.basePrices?.[spec.companyPriceKey];
  if (!saved || !Number.isFinite(saved.amount) || saved.amount < 0) return null;

  let amountInTry = saved.amount;
  if (saved.currency === 'USD') {
    const fxRate = profile.basePriceExchange?.rate || params.usdRate || 0;
    if (fxRate <= 0) return null;
    amountInTry = Math.round(saved.amount * fxRate * 100) / 100;
  }

  return {
    amount: amountInTry,
    month: saved.month || '',
    source: saved.source || 'Firma Kalıcı Fiyatı',
  };
}

/**
 * Builds the CompanyProfile partial update to persist a commodity unit price across sessions and new projects.
 */
export function buildCompanyProfilePricePatch(
  profile: CompanyProfile,
  spec: CommodityPriceSpec,
  newAmountTry: number,
  params: ProjectParams,
  monthStr: string = getCurrentMonthIstanbul()
): Partial<CompanyProfile> | null {
  if (!spec.companyPriceKey || !Number.isFinite(newAmountTry) || newAmountTry < 0) {
    return null;
  }

  const roundedAmount = Math.round(newAmountTry * 100) / 100;
  const entry: BasePrice = {
    amount: roundedAmount,
    currency: 'TRY',
    month: monthStr,
    source: 'Emtia Kartı Güncel Fiyatı',
  };

  const patch: Partial<CompanyProfile> = {
    basePrices: {
      ...(profile.basePrices || {}),
      [spec.companyPriceKey]: entry,
    },
  };

  if (spec.materialCatalogKind === 'concrete') {
    const grade = (params.concreteGrade || 'c30_37') as ConcreteGradeKey;
    if (CONCRETE_GRADE_KEYS.includes(grade)) {
      const existingCatalog: ConstructionMaterialPriceCatalog = profile.constructionMaterialPrices ?? {
        concrete: {},
        reinforcement: {},
        month: monthStr,
        source: 'Emtia Kartı Güncel Fiyatı',
        updatedAt: monthStr,
      };
      patch.constructionMaterialPrices = {
        ...existingCatalog,
        concrete: {
          ...(existingCatalog.concrete || {}),
          [grade]: roundedAmount,
        },
        month: monthStr,
        source: 'Emtia Kartı Güncel Fiyatı',
        updatedAt: monthStr,
      };
    }
  } else if (spec.materialCatalogKind === 'reinforcement') {
    const steelType = (params.steelType || 's420_nervurlu') as ReinforcementKey;
    if (REINFORCEMENT_KEYS.includes(steelType)) {
      const existingCatalog: ConstructionMaterialPriceCatalog = profile.constructionMaterialPrices ?? {
        concrete: {},
        reinforcement: {},
        month: monthStr,
        source: 'Emtia Kartı Güncel Fiyatı',
        updatedAt: monthStr,
      };
      patch.constructionMaterialPrices = {
        ...existingCatalog,
        reinforcement: {
          ...(existingCatalog.reinforcement || {}),
          [steelType]: roundedAmount,
        },
        month: monthStr,
        source: 'Emtia Kartı Güncel Fiyatı',
        updatedAt: monthStr,
      };
    }
  }

  return patch;
}

/**
 * Builds the CompanyProfile partial update to remove a saved persistent override for a commodity item.
 */
export function buildCompanyProfilePriceResetPatch(
  profile: CompanyProfile,
  spec: CommodityPriceSpec,
  params: ProjectParams
): Partial<CompanyProfile> | null {
  if (!spec.companyPriceKey) return null;

  const nextBasePrices = { ...(profile.basePrices || {}) };
  delete nextBasePrices[spec.companyPriceKey];

  const patch: Partial<CompanyProfile> = {
    basePrices: nextBasePrices,
  };

  if (spec.materialCatalogKind === 'concrete' && profile.constructionMaterialPrices) {
    const grade = (params.concreteGrade || 'c30_37') as ConcreteGradeKey;
    if (CONCRETE_GRADE_KEYS.includes(grade)) {
      const nextConcrete = { ...(profile.constructionMaterialPrices.concrete || {}) };
      delete nextConcrete[grade];
      patch.constructionMaterialPrices = {
        ...profile.constructionMaterialPrices,
        concrete: nextConcrete,
      };
    }
  } else if (spec.materialCatalogKind === 'reinforcement' && profile.constructionMaterialPrices) {
    const steelType = (params.steelType || 's420_nervurlu') as ReinforcementKey;
    if (REINFORCEMENT_KEYS.includes(steelType)) {
      const nextReinforcement = { ...(profile.constructionMaterialPrices.reinforcement || {}) };
      delete nextReinforcement[steelType];
      patch.constructionMaterialPrices = {
        ...profile.constructionMaterialPrices,
        reinforcement: nextReinforcement,
      };
    }
  }

  return patch;
}

/**
 * Computes the effective unit price (in TL) shown on the card given a candidate base TL price.
 */
export function computeEffectiveUnitPriceFromBase(
  spec: CommodityPriceSpec,
  basePriceTry: number,
  factors: { kabaFactor: number; inceFactor: number; multiplier: number }
): number {
  const adjustedBase =
    spec.commercialRatio !== undefined ? Math.round(basePriceTry * spec.commercialRatio) : basePriceTry;
  const mult =
    spec.factorType === 'kaba'
      ? factors.kabaFactor
      : spec.factorType === 'ince'
      ? factors.inceFactor
      : spec.factorType === 'multiplier'
      ? factors.multiplier
      : 1;
  return Math.round(adjustedBase * mult * 100) / 100;
}
