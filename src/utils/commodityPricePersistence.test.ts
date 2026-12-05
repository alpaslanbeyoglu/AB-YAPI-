import { describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_PROFILE } from '../context/CompanyProfileContext';
import { calculateProject, DEFAULT_PARAMS } from './calculatorEngine';
import {
  getConcreteBasePrice,
  getReinforcementBasePrice,
  projectBasePrices,
} from './companyPrices';
import {
  buildCompanyProfilePricePatch,
  buildCompanyProfilePriceResetPatch,
  computeEffectiveUnitPriceFromBase,
  getCommodityPriceSpec,
  getCurrentBasePriceForItem,
  getSavedCompanyPriceForItem,
  parsePriceInput,
} from './commodityPricePersistence';

describe('commodityPricePersistence', () => {
  it('parses Turkish and standard price formats safely', () => {
    expect(parsePriceInput('65000')).toBe(65000);
    expect(parsePriceInput('65.000')).toBe(65000);
    expect(parsePriceInput('₺1.250.000,50')).toBe(1250000.5);
    expect(parsePriceInput('4250,75')).toBe(4250.75);
    expect(parsePriceInput('4250.5')).toBe(4250.5);
    expect(parsePriceInput('0')).toBe(0);

    expect(parsePriceInput('')).toBeNull();
    expect(parsePriceInput('   ')).toBeNull();
    expect(parsePriceInput('-150')).toBeNull();
    expect(parsePriceInput('abc')).toBeNull();
  });

  it('persists Doğalgaz (t2) price into CompanyProfile.basePrices and loads it for new projects', () => {
    const spec = getCommodityPriceSpec('t2');
    expect(spec).not.toBeNull();
    expect(spec?.paramKey).toBe('priceGas');
    expect(spec?.companyPriceKey).toBe('priceGas');

    const patch = buildCompanyProfilePricePatch(
      DEFAULT_COMPANY_PROFILE,
      spec!,
      82000,
      DEFAULT_PARAMS,
      '2026-12'
    );
    expect(patch).not.toBeNull();

    const updatedProfile = { ...DEFAULT_COMPANY_PROFILE, ...patch };
    const saved = getSavedCompanyPriceForItem('t2', updatedProfile, DEFAULT_PARAMS);
    expect(saved).toEqual({
      amount: 82000,
      month: '2026-12',
      source: 'Emtia Kartı Güncel Fiyatı',
    });

    const newProjectDefaults = projectBasePrices(updatedProfile, null);
    expect(newProjectDefaults.priceGas).toBe(82000);
  });

  it('synchronizes concrete grade (k1) and steel type (k2) into constructionMaterialPrices', () => {
    const concreteSpec = getCommodityPriceSpec('k1')!;
    const steelSpec = getCommodityPriceSpec('k2')!;
    const params = {
      ...DEFAULT_PARAMS,
      concreteGrade: 'c35_45' as const,
      steelType: 'b500c_nervurlu' as const,
    };

    const concretePatch = buildCompanyProfilePricePatch(
      DEFAULT_COMPANY_PROFILE,
      concreteSpec,
      4650,
      params,
      '2026-12'
    );
    const profileWithConcrete = { ...DEFAULT_COMPANY_PROFILE, ...concretePatch };
    expect(getConcreteBasePrice(profileWithConcrete, 'c35_45', null)).toBe(4650);
    expect(getSavedCompanyPriceForItem('k1', profileWithConcrete, params)?.amount).toBe(4650);

    const steelPatch = buildCompanyProfilePricePatch(
      profileWithConcrete,
      steelSpec,
      41500,
      params,
      '2026-12'
    );
    const profileWithBoth = { ...profileWithConcrete, ...steelPatch };
    expect(getReinforcementBasePrice(profileWithBoth, 'b500c_nervurlu', null)).toBe(41500);
    expect(getSavedCompanyPriceForItem('k2', profileWithBoth, params)?.amount).toBe(41500);
  });

  it('resets a single commodity override without erasing other saved company prices', () => {
    const gasSpec = getCommodityPriceSpec('t2')!;
    const pvcSpec = getCommodityPriceSpec('i3')!;

    const p1 = {
      ...DEFAULT_COMPANY_PROFILE,
      ...buildCompanyProfilePricePatch(DEFAULT_COMPANY_PROFILE, gasSpec, 90000, DEFAULT_PARAMS, '2026-12'),
    };
    const p2 = {
      ...p1,
      ...buildCompanyProfilePricePatch(p1, pvcSpec, 6100, DEFAULT_PARAMS, '2026-12'),
    };

    const resetPatch = buildCompanyProfilePriceResetPatch(p2, gasSpec, DEFAULT_PARAMS);
    const pAfterReset = { ...p2, ...resetPatch };

    expect(getSavedCompanyPriceForItem('t2', pAfterReset, DEFAULT_PARAMS)).toBeNull();
    expect(getSavedCompanyPriceForItem('i3', pAfterReset, DEFAULT_PARAMS)?.amount).toBe(6100);
  });

  it('computes effective unit prices with quality, regional multiplier, and commercial ratios', () => {
    const factors = { kabaFactor: 1.15, inceFactor: 1.25, multiplier: 1.1 };
    expect(computeEffectiveUnitPriceFromBase(getCommodityPriceSpec('t2')!, 80000, factors)).toBe(88000);
    expect(computeEffectiveUnitPriceFromBase(getCommodityPriceSpec('k1')!, 4000, factors)).toBe(4600);
    // Commercial kitchen (20% of 150.000 = 30.000) * 1.25 = 37.500
    expect(computeEffectiveUnitPriceFromBase(getCommodityPriceSpec('i5_shop')!, 150000, factors)).toBe(37500);
  });

  it('recalculates project totals when Doğalgaz, Yerden Isıtma, or Su Arıtma prices are overridden', () => {
    const baseParams = {
      ...DEFAULT_PARAMS,
      flatCount: 5,
      hasUnderfloorHeating: true,
      hasWaterFiltration: true,
    };
    const baseRes = calculateProject(baseParams);

    const updatedParams = {
      ...baseParams,
      priceGas: 95000,
      underfloorHeatingPricePerM2: 1100,
      waterFiltrationPrice: 260000,
    };
    const updatedRes = calculateProject(updatedParams);

    expect(updatedRes.systemsCost).toBeGreaterThan(baseRes.systemsCost);
    expect(updatedRes.waterFiltrationCost).toBe(260000);
    expect(getCurrentBasePriceForItem('t2', updatedParams, updatedRes)).toBe(95000);
    expect(getCurrentBasePriceForItem('t5', updatedParams, updatedRes)).toBe(1100);
    expect(getCurrentBasePriceForItem('t6', updatedParams, updatedRes)).toBe(260000);
  });

  it('persists extended comfort equipment prices (t5, t12, i8) into CompanyProfile and new project defaults', () => {
    const floorHeatSpec = getCommodityPriceSpec('t5')!;
    const generatorSpec = getCommodityPriceSpec('t12')!;
    const porcelainSpec = getCommodityPriceSpec('i8')!;

    expect(generatorSpec.requiresPositiveValue).toBe(true);
    expect(porcelainSpec.requiresPositiveValue).toBe(true);

    let profile = {
      ...DEFAULT_COMPANY_PROFILE,
      ...buildCompanyProfilePricePatch(DEFAULT_COMPANY_PROFILE, floorHeatSpec, 1050, DEFAULT_PARAMS, '2026-12'),
    };
    profile = {
      ...profile,
      ...buildCompanyProfilePricePatch(profile, generatorSpec, 320000, DEFAULT_PARAMS, '2026-12'),
    };
    profile = {
      ...profile,
      ...buildCompanyProfilePricePatch(profile, porcelainSpec, 34000, DEFAULT_PARAMS, '2026-12'),
    };

    const nextProjectDefaults = projectBasePrices(profile, null);
    expect(nextProjectDefaults.underfloorHeatingPricePerM2).toBe(1050);
    expect(nextProjectDefaults.generatorPrice).toBe(320000);
    expect(nextProjectDefaults.porcelainCountertopPricePerFlat).toBe(34000);
  });
});
