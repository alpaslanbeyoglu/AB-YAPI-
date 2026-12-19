import { describe, it, expect } from 'vitest';
import { DEFAULT_PARAMS, calculateProject } from './calculatorEngine';
import { applyCalculatorParamsUpdate } from './workflowConsistencyUtils';

function scenario() {
  const p = applyCalculatorParamsUpdate(DEFAULT_PARAMS, {
    projectModel: 'urbanTransformation', footprintInputMode: 'directArea', landArea: 300,
    baseBuildArea: 140, basementCount: 1, floorCount: 5, flatsPerFloor: 1,
    hasGroundFloorShop: true, shopCount: 1, shopLocation: 'both', shopArea: 140,
    shopBasementAnnexArea: 140, manualFlatUnitPrice: 45000, manualShopUnitPrice: 45000,
  });
  const owners = [{id: 'a', name: 'Test A', sharePercent: 40}, {id: 'b', name: 'Test B', sharePercent: 60}];
  return {...p, landowners: owners, landownerCount: 2, contractorFlatIds: [],
    flats: p.flats.map((f, i) => ({...f, ownerId: i === 0 ? 'a' : 'b', name: i === 0 ? 'Test A' : 'Test B',
      isContractorShare: false, useGrant: false, useCredit: false, useTransformationCredit: false,
      downPayment: 0, area: i === 0 ? 280 : 50}))};
}

describe('Toplam proje bedeli malik yükümlülüğü', () => {
  it('ortak alanlar dahil toplamı hisselere dağıtır, çoklu bölümlerde toplamı korur', () => {
    const r = calculateProject(scenario());
    expect(r.ownerPaymentDistributionStatus).toBe('landShare');
    expect(r.flatResults.reduce((s, f) => s + f.grossPay, 0)).toBe(Math.round(r.grandTotal));
    expect(r.flatResults[0].grossPay).toBe(Math.round(r.grandTotal * 0.4));
    expect(r.flatResults.slice(1).reduce((s, f) => s + f.grossPay, 0)).toBe(Math.round(r.grandTotal) - r.flatResults[0].grossPay);
  });
  it('alternatif alan/fiyat modunda da tam toplamı korur', () => {
    const r = calculateProject({...scenario(), ownerPaymentDistributionMode: 'unitArea'});
    expect(r.ownerPaymentDistributionStatus).toBe('unitArea');
    expect(r.flatResults.reduce((s, f) => s + f.grossPay, 0)).toBe(Math.round(r.grandTotal));
  });
  it('eksik hisseyi tamamlanmış kabul etmez', () => {
    const p = scenario();
    p.landowners[0].sharePercent = 10;
    expect(calculateProject(p).ownerPaymentDistributionStatus).toBe('incomplete');
  });
});
