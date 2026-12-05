import type { CompanyProfile, ProjectParams } from '../types';
import { DEFAULT_PARAMS } from './calculatorEngine';

export const priceGroups = {
  'Teklif satış fiyatı': {
    manualFlatUnitPrice: 'Konut · m²', manualShopUnitPrice: 'Dükkân · m²',
  },
  'Kaba yapı ve işçilik': {
    priceConcrete: 'Hazır beton · m³', priceSteel: 'Donatı çeliği · ton', priceSteelLabor: 'Demir işçiliği · ton',
    priceFormworkLabor: 'Kalıp işçiliği · motorun esas aldığı m²', totalLaborUnitPrice: 'Toplu kaba işçilik · m²',
    priceBrickMaterial: 'Duvar malzemesi · m²', priceBrickLabor: 'Duvar işçiliği · m²', priceExcavation: 'Hafriyat · m³',
  },
  'İnce işler ve tesisat': {
    priceKitchen: 'Mutfak · daire', priceDoors: 'İç kapılar · daire', pricePvc: 'Doğrama · m²', priceTiles: 'Seramik · m²',
    pricePaintPlaster: 'Boya ve sıva · m²', pricePlumbing: 'Sıhhi tesisat · daire', priceElectric: 'Elektrik · daire',
    priceGas: 'Doğalgaz · daire', priceSmartHome: 'Akıllı ev · daire', costIntercom: 'Diafon · sistem', costElevator: 'Asansör · sistem',
  },
  'İdari giderler': {
    costNotaryContract: 'Noter · proje', costCompany: 'Şantiye kuruluşu · proje', priceProjectPermit: 'Proje ve ruhsat · m²',
    priceSgk: 'SGK · m²', costInsurance: 'Sigorta · proje', costSalesMarketing: 'Satış ve pazarlama · proje',
  },
} as const;
export type PriceKey = { [G in keyof typeof priceGroups]: keyof typeof priceGroups[G] }[keyof typeof priceGroups];
export type ExtendedPriceKey =
  | 'underfloorHeatingPricePerM2'
  | 'waterFiltrationPrice'
  | 'acCustomPricePerFlat'
  | 'thermostaticMixerPricePerFlat'
  | 'linearDrainPricePerFlat'
  | 'bathroomHumidityFanPricePerFlat'
  | 'touchlessKitchenFaucetPricePerFlat'
  | 'smartDoorLockPricePerFlat'
  | 'generatorPrice'
  | 'porcelainCountertopPricePerFlat'
  | 'soilImprovementCostPerBaseM2';
export type AnyCompanyPriceKey = PriceKey | ExtendedPriceKey;
export const EXTENDED_PRICE_KEYS: readonly ExtendedPriceKey[] = [
  'underfloorHeatingPricePerM2',
  'waterFiltrationPrice',
  'acCustomPricePerFlat',
  'thermostaticMixerPricePerFlat',
  'linearDrainPricePerFlat',
  'bathroomHumidityFanPricePerFlat',
  'touchlessKitchenFaucetPricePerFlat',
  'smartDoorLockPricePerFlat',
  'generatorPrice',
  'porcelainCountertopPricePerFlat',
  'soilImprovementCostPerBaseM2',
];
export type BasePrice = { amount: number; currency: 'TRY' | 'USD'; month: string; source: string };
export type Exchange = { rate: number; date: string };
export type Catalog = Partial<Record<AnyCompanyPriceKey, BasePrice>>;
export type LaborReference = { minimumMonthlyWage: number; minimumWageType: 'net' | 'gross'; artisanDailyPercent: number; updatedAt: string };
export type ConcreteGradeKey = Exclude<NonNullable<ProjectParams['concreteGrade']>, 'custom'>;
export type ReinforcementKey = 's420_nervurlu' | 'b500c_nervurlu' | 'hasir_celik';
export type ConstructionMaterialPriceCatalog = {
  concrete: Partial<Record<ConcreteGradeKey, number>>;
  reinforcement: Partial<Record<ReinforcementKey, number>>;
  month: string;
  source: string;
  updatedAt: string;
};
export type UrbanTransformationSupportReference = {
  homeGrant: number;
  homeCredit: number;
  shopGrant: number;
  shopCredit: number;
  updatedAt: string;
};
export const DEFAULT_URBAN_SUPPORT_REFERENCE: UrbanTransformationSupportReference = {
  homeGrant: 875000,
  homeCredit: 875000,
  shopGrant: 437500,
  shopCredit: 437500,
  updatedAt: '2026-11',
};
declare module '../types' {
  interface CompanyProfile {
    basePrices?: Catalog;
    laborReference?: LaborReference;
    basePriceExchange?: Exchange;
    urbanTransformationSupport?: UrbanTransformationSupportReference;
    constructionMaterialPrices?: ConstructionMaterialPriceCatalog;
  }
}
const concretePriceKey: Record<ConcreteGradeKey, 'priceConcrete'> = {
  c25_30: 'priceConcrete', c30_37: 'priceConcrete', c35_45: 'priceConcrete', c40_50: 'priceConcrete', c50_60: 'priceConcrete',
};
export function getConcreteBasePrice(profile: CompanyProfile, grade: string, exchange: Exchange | null): number | undefined {
  const catalog = profile.constructionMaterialPrices;
  const specific = catalog?.concrete?.[grade as ConcreteGradeKey];
  if (Number.isFinite(specific) && specific! >= 0) return specific;
  const generic = getCatalogParamPrice(profile, concretePriceKey[grade as ConcreteGradeKey] || 'priceConcrete', exchange);
  if (generic !== undefined) return generic;
  return Object.values(catalog?.concrete ?? {}).some(Number.isFinite) ? defaultPrice('priceConcrete') : undefined;
}
export function getReinforcementBasePrice(profile: CompanyProfile, type: string, exchange: Exchange | null): number | undefined {
  const catalog = profile.constructionMaterialPrices;
  const specific = catalog?.reinforcement?.[type as ReinforcementKey];
  if (Number.isFinite(specific) && specific! >= 0) return specific;
  const generic = getCatalogParamPrice(profile, 'priceSteel', exchange);
  if (generic !== undefined) return generic;
  return Object.values(catalog?.reinforcement ?? {}).some(Number.isFinite) ? defaultPrice('priceSteel') : undefined;
}
function getCatalogParamPrice(profile: CompanyProfile, key: AnyCompanyPriceKey, exchange: Exchange | null): number | undefined {
  const item = profile.basePrices?.[key];
  if (!item || !Number.isFinite(item.amount) || item.amount < 0) return undefined;
  if (item.currency === 'USD') {
    const fx = [exchange, profile.basePriceExchange].filter((q): q is Exchange => !!q && Number.isFinite(q.rate) && q.rate > 0).sort((a,b) => b.date.localeCompare(a.date))[0];
    if (!fx) return undefined;
    return Math.round(item.amount * fx.rate * 100) / 100;
  }
  return item.amount;
}
export function projectBasePrices(profile: CompanyProfile, live: Exchange | null): Partial<ProjectParams> {
  const fx = [live, profile.basePriceExchange].filter((q): q is Exchange => !!q && Number.isFinite(q.rate) && q.rate > 0).sort((a,b) => b.date.localeCompare(a.date))[0];
  const prices: Partial<Record<AnyCompanyPriceKey, number>> = {};
  for (const group of Object.values(priceGroups)) {
    for (const key of Object.keys(group) as PriceKey[]) {
      const item = profile.basePrices?.[key];
      if (!item || !Number.isFinite(item.amount) || item.amount < 0) continue;
      if (item.currency === 'USD' && !fx) continue;
      prices[key] = Math.round(item.amount * (item.currency === 'USD' ? fx!.rate : 1) * 100) / 100;
    }
  }
  for (const key of EXTENDED_PRICE_KEYS) {
    const item = profile.basePrices?.[key];
    if (!item || !Number.isFinite(item.amount) || item.amount < 0) continue;
    if (item.currency === 'USD' && !fx) continue;
    prices[key] = Math.round(item.amount * (item.currency === 'USD' ? fx!.rate : 1) * 100) / 100;
  }
  const specificConcrete = profile.constructionMaterialPrices?.concrete?.c30_37;
  if (Number.isFinite(specificConcrete) && specificConcrete! >= 0) prices.priceConcrete = specificConcrete;
  const specificRebar = profile.constructionMaterialPrices?.reinforcement?.s420_nervurlu;
  if (Number.isFinite(specificRebar) && specificRebar! >= 0) prices.priceSteel = specificRebar;
  const support = profile.urbanTransformationSupport ?? DEFAULT_URBAN_SUPPORT_REFERENCE;
  return {
    ...prices,
    grantAmountPerFlat: support.homeGrant,
    creditAmountPerFlat: support.homeCredit,
    shopGrantAmountPerFlat: support.shopGrant,
    shopCreditAmountPerFlat: support.shopCredit,
    ...(fx ? { usdRate: fx.rate } : {}),
  };
}
export function defaultPrice(key: PriceKey): number {
  return DEFAULT_PARAMS[key] ?? 0;
}
export function suggestPrice(base: BasePrice, target: string, series: Record<string, number>) {
  if (base.currency !== 'TRY' || !base.month || base.month >= target || !(series[base.month] > 0)) return null;
  const month = Object.keys(series).filter(m => m <= target && m > base.month && series[m] > 0).sort().pop();
  if (!month) return null;
  const ratio = series[month] / series[base.month];
  return { month, ratio, amount: Math.round(base.amount * ratio * 100) / 100 };
}
