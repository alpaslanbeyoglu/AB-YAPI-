import { splitOwnerUnitForContractor } from './ownerAgreementUtils';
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


describe('Malik özel anlaşması ve bölüm devri', () => {
  it('aynı kattaki 150 m² daireyi 75/75 ayırır, eski tapu ve diğer malik bedelini korur', () => {
    const p = scenario();
    const flat = p.flats.find(f => f.ownerId === 'b' && f.flatType === 'standard')!;
    expect(flat).toBeDefined();
    flat.area=150; flat.floorNumber=2;
    const before=calculateProject(p);
    const patch=splitOwnerUnitForContractor(p,flat.id,75);
    const updated=applyCalculatorParamsUpdate(p,patch);
    expect(updated.flats.length).toBe(p.flats.length+1);
    expect(updated.flats.find(f=>f.id===flat.id)?.area).toBe(75);
    const contractor=updated.flats.find(f=>f.transferredFromOwnerId==='b')!;
    expect(contractor.area).toBe(75);
    expect(contractor.floorNumber).toBe(2);
    expect(contractor.isContractorShare).toBe(true);
    expect(updated.landowners?.find(o=>o.id==='b')?.originalSharePercent).toBe(60);
    const after=calculateProject(updated);
    expect(after.flatResults.length).toBe(updated.flats.length);
    expect(after.ownerConsolidatedSummaries?.find(o=>o.ownerId==='a')?.totalGrossPay).toBe(before.ownerConsolidatedSummaries?.find(o=>o.ownerId==='a')?.totalGrossPay);
    expect(()=>splitOwnerUnitForContractor(p,flat.id,150)).toThrow();
  });
  it('sadece hibe ve kredi anlaşmasında nakit borcu sıfır, diğer malik aynı kalır', () => {
    const p=scenario();
    const before=calculateProject(p);
    const updated={...p, transformationStatus:'currentSupport' as const, shopGrantAmountPerFlat:350000, shopCreditAmountPerFlat:350000,
      landowners:p.landowners.map(o=>o.id==='a'?{...o,paymentAgreementMode:'supportOnly' as const}:o),
      flats:p.flats.map((f,i)=>i===0?{...f,useGrant:true,useCredit:true}:f)};
    const r=calculateProject(updated);
    const a=r.ownerConsolidatedSummaries?.find(o=>o.ownerId==='a')!;
    expect(a.usedGrantTotal+a.usedCreditTotal).toBeGreaterThan(0);
    expect(a.totalGrossPay).toBe(a.usedGrantTotal+a.usedCreditTotal);
    expect(a.totalNetRemainingDebt).toBe(0);
    expect(r.ownerConsolidatedSummaries?.find(o=>o.ownerId==='b')?.totalGrossPay).toBe(before.ownerConsolidatedSummaries?.find(o=>o.ownerId==='b')?.totalGrossPay);
  });
  it('nakit anlaşmasında peşinatı düşer ve destek kullanmaz',()=>{
    const p=scenario();
    const r=calculateProject({...p,landowners:p.landowners.map(o=>o.id==='a'?{...o,paymentAgreementMode:'cashOnly' as const,agreedCashPayment:100000}:o),flats:p.flats.map((f,i)=>i===0?{...f,downPayment:25000,useGrant:true,useCredit:true}:f)});
    const a=r.ownerConsolidatedSummaries?.find(o=>o.ownerId==='a')!;
    expect(a.totalGrossPay).toBe(100000); expect(a.totalNetRemainingDebt).toBe(75000); expect(a.usedGrantTotal+a.usedCreditTotal).toBe(0);
  });
});
