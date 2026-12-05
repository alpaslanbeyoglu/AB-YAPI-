import { describe, it, expect } from 'vitest';
import {
  calculateLiquidityScore,
  getLiquidityHealthStatus,
  calculateSimulatedMinimumReserve,
  buildCfoTimelinePhases,
  escapeHtml,
  formatSafeUsd,
  getSpecificationFlatConsentStatus,
  getCantileverDirectionLabel,
  getFloorAreaDistributionSummary,
  resolveCompanyStampSrc,
  getEffectiveModelUnitCount,
} from './cfoAndReportHelpers';
import { CalculationResult, ProjectParams } from '../types';

describe('cfoAndReportHelpers', () => {
  it('computes liquidity score and maps dynamic health status accurately', () => {
    const highScore = calculateLiquidityScore(30, 90);
    expect(highScore).toBe(92);
    expect(getLiquidityHealthStatus(highScore).level).toBe('stable');

    const cautionScore = calculateLiquidityScore(45, 80);
    expect(cautionScore).toBe(74);
    expect(getLiquidityHealthStatus(cautionScore).level).toBe('caution');

    const criticalScore = calculateLiquidityScore(60, 60);
    expect(criticalScore).toBe(50);
    expect(getLiquidityHealthStatus(criticalScore).level).toBe('critical');
  });

  it('increases simulated reserve as owner timeliness drops instead of inverting', () => {
    const base = 1_000_000;
    expect(calculateSimulatedMinimumReserve(base, 100)).toBeCloseTo(1_000_000, 2);
    expect(calculateSimulatedMinimumReserve(base, 90)).toBeCloseTo(1_100_000, 2);
    expect(calculateSimulatedMinimumReserve(base, 60)).toBeCloseTo(1_400_000, 2);
  });

  it('distributes 100% of SGK/sales and subtotal across the 5 CFO phases with percentages summing to 100', () => {
    const params = { manualMonths: 14 } as ProjectParams;
    const results = {
      grandTotal: 30_000_000,
      subTotalCost: 22_000_000,
      officialCost: 2_000_000,
      sgkSalesCost: 3_000_000,
      kabaTotalCost: 8_000_000,
      systemsCost: 3_000_000,
      finishingTotalCost: 5_000_000, // sum of 5 groups = 21M, 1M extra common/buffer residual
      finalMonths: 14,
      flatResults: [],
    } as unknown as CalculationResult;

    const phases = buildCfoTimelinePhases(params, results, 30);
    expect(phases).toHaveLength(5);

    const totalExpense = phases.reduce((sum, p) => sum + p.estimatedExpense, 0);
    expect(totalExpense).toBeCloseTo(22_000_000, 0);

    const totalPercent = phases.reduce((sum, p) => sum + p.expenseSharePercent, 0);
    expect(totalPercent).toBe(100);
  });

  it('escapes HTML special characters and guards USD division by zero', () => {
    expect(escapeHtml('<script>"alert" & \'xss\'</script>')).toBe(
      '&lt;script&gt;&quot;alert&quot; &amp; &#39;xss&#39;&lt;/script&gt;'
    );
    expect(formatSafeUsd(350_000, 0)).toBe('—');
    expect(formatSafeUsd(350_000, -10)).toBe('—');
    expect(formatSafeUsd(350_000, 35)).toBe('$10,000');
  });

  it('distinguishes contractor share, ready consent, and pending flats in technical specification', () => {
    expect(
      getSpecificationFlatConsentStatus({ isContractorShare: true, name: 'Müteahhit', tc: '12345678901' }).kind
    ).toBe('contractor');

    expect(
      getSpecificationFlatConsentStatus({ isContractorShare: false, name: 'Kat Maliki 1', tc: '10000000001' }).kind
    ).toBe('pending');

    expect(
      getSpecificationFlatConsentStatus({ isContractorShare: false, name: 'Ahmet Yılmaz', tc: '24567891234' }).kind
    ).toBe('ready');
  });

  it('formats cantilever direction, floor area distribution, stamp resolution, and effective unit count', () => {
    expect(getCantileverDirectionLabel('custom')).toBe('Cepheye Özel Tanımlı');
    expect(getCantileverDirectionLabel('front_back')).toBe('Ön ve Arka Cephe');

    const unequalSummary = getFloorAreaDistributionSummary(
      { flatsPerFloor: 2, roofType: 'gable' },
      {
        flatResults: [
          { flatType: 'normal', area: 90 } as any,
          { flatType: 'normal', area: 120 } as any,
        ],
      }
    );
    expect(unequalSummary).toContain('özel alan dağılımlı');

    expect(resolveCompanyStampSrc({ stampBase64: 'data:image/png;base64,abc', stampUrl: 'https://x' })).toBe(
      'data:image/png;base64,abc'
    );
    expect(getEffectiveModelUnitCount({ flatCount: 12, hasGroundFloorShop: true, shopCount: 2 }, { flatCount: 14, flats: [] }, 8)).toBe(14);
  });
});
