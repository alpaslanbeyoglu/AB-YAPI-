import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMS, calculateProject } from './calculatorEngine';
import {
  buildLandownerRegistrySummary,
  computeBalancedLandownerLandAreasPrecise,
  distributeIntegerTotalByWeights,
  formatLandAreaSqmDisplay,
  formatOwnerSharePercentDisplay,
  formatTotalSharePercentDisplay,
  getValidRegisteredLandowners,
  resolveEffectiveLandownerShares,
  resolveExactLandownerSharePercent,
} from './landownerRegistryEngine';
import {
  applyCalculatorParamsUpdate,
  distributeCentralLandShares,
  normalizeLandownerSharesTo100,
  resizeLandownerRegistryPreservingShares,
  syncFlatLandSharesFromLandowners,
  syncFlatsWithLandownerRegistry,
  syncLandownersAndDistributeFlats,
  updateCentralOwnerSharePercent,
} from './workflowConsistencyUtils';
import { evaluateWorkbenchProject } from './stageGatekeeper';
import { buildCustomerOfferPayload } from './customerOfferBoundary';
import type { FlatItem, LandownerItem, ProjectParams } from '../types';

function createOzbeylarScenario(): ProjectParams {
  const base = applyCalculatorParamsUpdate(DEFAULT_PARAMS, {
    projectName: 'Özbeylar Apt',
    projectAddress: 'Fatih / İstanbul',
    landArea: 388.67,
    baseBuildArea: 185,
    floorCount: 6,
    flatsPerFloor: 1,
    hasGroundFloorShop: true,
    shopCount: 2,
    basementCount: 1,
    basementPurpose: 'shelter_depot',
    projectModel: 'urbanTransformation',
    contractorShareRate: 0,
    contractorFlatIds: [],
    totalLandShareDenominator: 1000,
  });

  // 7 bağımsız bölüm (2 zemin dükkan + 5 normal kat daire) ve 6 kayıtlı malik
  const flats: FlatItem[] = Array.from({ length: 7 }, (_, idx) => {
    const id = idx + 1;
    const isShop = id <= 2;
    return {
      id,
      name: `Malik ${Math.min(id, 6)}`,
      tc: '',
      area: isShop ? 92.5 : 140.1,
      floorNumber: isShop ? 0 : id - 2,
      flatType: isShop ? 'shop' : 'standard',
      downPayment: 0,
      useTransformationCredit: false,
      isContractorShare: false,
      ownerId: `ozbeylar_owner_${Math.min(id, 6)}`, // 6. malik iki bölüme sahip (6 ve 7)
      landShareNumerator: 0,
      landShareDenominator: 1000,
    };
  });

  const rawOwners: LandownerItem[] = Array.from({ length: 6 }, (_, idx) => ({
    id: `ozbeylar_owner_${idx + 1}`,
    name: `Malik ${idx + 1}`,
    tcOrTaxNo: '',
    phone: '',
    sharePercent: 100 / 6,
    landShareDenominator: 1000,
  }));

  const normalizedOwners = normalizeLandownerSharesTo100(rawOwners, 1000, 'equal');
  const synced = syncFlatsWithLandownerRegistry(
    { flats, contractorFlatIds: [], totalLandShareDenominator: 1000 },
    normalizedOwners,
    { syncFlatLandShares: true }
  );

  return {
    ...base,
    flatCount: synced.flats.length,
    flats: synced.flats,
    landowners: synced.landowners,
    landownerCount: synced.landownerCount,
    contractorFlatIds: [],
  };
}

describe('Malik Kayıt Defteri, Tahsis ve Paylaşım — Kabul ve Regresyon Testleri', () => {
  it('KABUL TESTİ (Özbeylar Apt): 6 kayıtlı malik, 7 bağımsız bölüm, %100 tam hisse, %16,67 gösterim ve 388,67 m² arsa payı', () => {
    const project = createOzbeylarScenario();
    const results = calculateProject(project);
    const summary = buildLandownerRegistrySummary(project, results.totalArea);

    // 1. Malik sayısı ile bağımsız bölüm sayısı tamamen ayrı
    expect(summary.registeredLandownerCount).toBe(6);
    expect(summary.totalIndependentUnitsCount).toBe(7);
    expect(summary.ownerUnitsCount).toBe(7);
    expect(summary.assignedOwnerUnitsCount).toBe(7);
    expect(summary.unassignedUnitsCount).toBe(0);
    expect(summary.contractorUnitsCount).toBe(0);

    // Bir malike (6. malik) birden fazla bağımsız bölüm tahsis edilmesi malik sayısını artırmaz
    expect(summary.ownerUnitCountMap.get('ozbeylar_owner_6')).toBe(2);
    expect(summary.registeredLandownerCount).toBe(6);

    // 2. Eşit hisse: gerçek değer tam 100/6 (%16.666666...), gösterim %16,67, toplam tam %100
    summary.validLandowners.forEach((owner) => {
      const exactPct = summary.sharePercentByOwnerId.get(owner.id)!;
      expect(exactPct).toBeCloseTo(100 / 6, 10);
      expect(formatOwnerSharePercentDisplay(exactPct)).toBe('16,67');
    });
    expect(summary.totalLandownerSharePercent).toBe(100);
    expect(summary.isShareTotalBalanced).toBe(true);
    expect(summary.shareTotalMismatch).toBe(false);
    expect(formatTotalSharePercentDisplay(summary.totalLandownerSharePercent)).toBe('100');

    // 3. Arsa payı hesabı: toplam tam 388,67 m², her malik tam hassasiyetten türetilir
    expect(summary.totalDistributedLandAreaSqm).toBe(388.67);
    expect(formatLandAreaSqmDisplay(summary.totalDistributedLandAreaSqm)).toBe('388,67');
    const perOwnerAreas = Array.from(summary.ownerLandAreaMap.values());
    expect(perOwnerAreas).toHaveLength(6);
    const exactPerOwner = 388.67 / 6;
    perOwnerAreas.forEach((sqm) => {
      expect(Math.abs(sqm - exactPerOwner)).toBeLessThanOrEqual(0.01);
    });
    const rawSumSqm = Math.round(perOwnerAreas.reduce((s, v) => s + v, 0) * 100) / 100;
    expect(rawSumSqm).toBe(388.67);

    // 4. Bağımsız bölüm alanı ile toplam inşaat alanı ayrı tutulur; ortak alan farkı hesaplanır
    const expectedBbArea = Math.round((2 * 92.5 + 5 * 140.1) * 100) / 100; // 885.5 m²
    expect(summary.assignedOwnerUnitsAreaSqm).toBe(expectedBbArea);
    expect(summary.totalIndependentUnitsAreaSqm).toBe(expectedBbArea);
    expect(summary.totalConstructionAreaSqm).toBe(results.totalArea);
    expect(summary.commonAreaDifferenceSqm).toBe(
      Math.round((results.totalArea - expectedBbArea) * 100) / 100
    );
    expect(summary.commonAreaDifferenceSqm).toBeGreaterThan(0);

    // 5. Stage gatekeeper ve müşteri teklifi tutarlılığı
    const gateEval = evaluateWorkbenchProject(project, results, true);
    expect(gateEval.issues.find((i) => i.id === 'landowner-share-mismatch')).toBeUndefined();

    const offerPayload = buildCustomerOfferPayload(project, results);
    expect(offerPayload.sharing.landowners).toHaveLength(6);
    const offerLandSum =
      Math.round(
        offerPayload.sharing.landowners.reduce((s, o) => s + o.landShareArea, 0) * 100
      ) / 100;
    expect(offerLandSum).toBe(388.67);
  });

  it('Sayfa yenileme / Firebase-localStorage JSON kayıt-açma döngüsünde hesaplamalar birebir korunur', () => {
    const project = createOzbeylarScenario();
    const resultsBefore = calculateProject(project);
    const summaryBefore = buildLandownerRegistrySummary(project, resultsBefore.totalArea);

    // JSON serileştirme / geri yükleme simülasyonu
    const reloaded: ProjectParams = JSON.parse(JSON.stringify(project));
    const resultsAfter = calculateProject(reloaded);
    const summaryAfter = buildLandownerRegistrySummary(reloaded, resultsAfter.totalArea);

    expect(summaryAfter.registeredLandownerCount).toBe(summaryBefore.registeredLandownerCount);
    expect(summaryAfter.totalIndependentUnitsCount).toBe(summaryBefore.totalIndependentUnitsCount);
    expect(summaryAfter.totalLandownerSharePercent).toBe(100);
    expect(summaryAfter.totalDistributedLandAreaSqm).toBe(388.67);
    summaryAfter.validLandowners.forEach((o) => {
      expect(summaryAfter.sharePercentByOwnerId.get(o.id)).toBeCloseTo(100 / 6, 10);
      expect(summaryAfter.ownerLandAreaMap.get(o.id)).toBe(
        summaryBefore.ownerLandAreaMap.get(o.id)
      );
    });
  });

  it('Eski kayıtta 6 malik 16.67 (toplam 100.02) olarak saklanmışsa yuvarlama sapmasını temizler ve 388,67 m² dengeler', () => {
    const legacyOwners: LandownerItem[] = Array.from({ length: 6 }, (_, idx) => ({
      id: `legacy_${idx + 1}`,
      name: `Malik ${idx + 1}`,
      sharePercent: 16.67, // Eski 2 ondalıklı kayıt -> ham toplam 100.02
      landShareDenominator: 1000,
    }));

    const resolved = resolveEffectiveLandownerShares(legacyOwners, 1000);
    expect(resolved.isLegacyRoundedEqualDetected).toBe(true);
    expect(resolved.totalSharePercent).toBe(100);
    expect(resolved.isBalancedTo100).toBe(true);
    expect(resolved.hasShareMismatch).toBe(false);

    legacyOwners.forEach((o) => {
      expect(resolved.sharePercentByOwnerId.get(o.id)).toBeCloseTo(100 / 6, 10);
    });

    const areas = computeBalancedLandownerLandAreasPrecise(legacyOwners, 388.67, 1000);
    const sum = Math.round(Array.from(areas.values()).reduce((s, v) => s + v, 0) * 100) / 100;
    expect(sum).toBe(388.67);
  });

  it('Manuel hisse dağıtımını eşit hisseden ayrı değerlendirir ve sapmaları doğru yakalar', () => {
    const manualBalanced: LandownerItem[] = [
      { id: 'm1', name: 'Malik 1', sharePercent: 40 },
      { id: 'm2', name: 'Malik 2', sharePercent: 25 },
      { id: 'm3', name: 'Malik 3', sharePercent: 20 },
      { id: 'm4', name: 'Malik 4', sharePercent: 15 },
    ];
    const balancedEval = resolveEffectiveLandownerShares(manualBalanced, 1000);
    expect(balancedEval.totalSharePercent).toBe(100);
    expect(balancedEval.hasShareMismatch).toBe(false);
    expect(balancedEval.isLegacyRoundedEqualDetected).toBe(false);

    const balancedAreas = computeBalancedLandownerLandAreasPrecise(manualBalanced, 388.67, 1000);
    expect(
      Math.round(Array.from(balancedAreas.values()).reduce((s, v) => s + v, 0) * 100) / 100
    ).toBe(388.67);

    // Manuel hatalı toplam (örn. %90 veya %100.05) -> uyumsuzluk uyarısı vermeli
    const manualImbalanced: LandownerItem[] = [
      { id: 'm1', name: 'Malik 1', sharePercent: 30 },
      { id: 'm2', name: 'Malik 2', sharePercent: 30 },
      { id: 'm3', name: 'Malik 3', sharePercent: 30 },
    ];
    const imbalancedEval = resolveEffectiveLandownerShares(manualImbalanced, 1000);
    expect(imbalancedEval.totalSharePercent).toBe(90);
    expect(imbalancedEval.hasShareMismatch).toBe(true);

    // Orantılı %100'e tamamlama: 30/30/30 -> 33.333333... × 3 = tam 100
    const normalizedProp = normalizeLandownerSharesTo100(manualImbalanced, 1000, 'proportional');
    const propEval = resolveEffectiveLandownerShares(normalizedProp, 1000);
    expect(propEval.totalSharePercent).toBe(100);
    expect(propEval.hasShareMismatch).toBe(false);
    expect(
      normalizedProp.reduce((s, o) => s + (o.landShareNumerator || 0), 0)
    ).toBe(1000);
  });

  it('Malik ekleme, silme, hisse değiştirme, otomatik dağıtım ve eşit hisse işlemlerinin tamamı tutarlıdır', () => {
    let project = createOzbeylarScenario();

    // A) distributeCentralLandShares('equal') 6 malikte tam 100/6 ve toplam 1000 payda üretir
    const eqDist = distributeCentralLandShares(project, 'equal');
    expect(eqDist.landowners).toHaveLength(6);
    eqDist.landowners.forEach((o) => {
      expect(resolveExactLandownerSharePercent(o, 1000)).toBeCloseTo(100 / 6, 10);
    });
    expect(
      eqDist.flats.reduce((s, f) => s + (f.landShareNumerator || 0), 0)
    ).toBe(1000);

    project = { ...project, flats: eqDist.flats, landowners: eqDist.landowners };

    // B) Malik ekleme (6 -> 7) mevcut 6 malikin hisselerini korur, yeni malik 0 alır
    const resizedUp = resizeLandownerRegistryPreservingShares(project, 7);
    expect(resizedUp.landownerCount).toBe(7);
    expect(resizedUp.landowners).toHaveLength(7);
    expect(resizedUp.landowners[6].sharePercent).toBe(0);

    // C) 7 malik için Eşit Hisse (100/7)
    const eq7Owners = normalizeLandownerSharesTo100(resizedUp.landowners, 1000, 'equal');
    const eq7Eval = resolveEffectiveLandownerShares(eq7Owners, 1000);
    expect(eq7Eval.totalSharePercent).toBe(100);
    expect(eq7Owners.reduce((s, o) => s + (o.landShareNumerator || 0), 0)).toBe(1000);
    const eq7Areas = computeBalancedLandownerLandAreasPrecise(eq7Owners, 388.67, 1000);
    expect(
      Math.round(Array.from(eq7Areas.values()).reduce((s, v) => s + v, 0) * 100) / 100
    ).toBe(388.67);

    // D) Manuel hisse değiştirme (owner 1 -> %25)
    const manualUpdated = updateCentralOwnerSharePercent(
      { ...project, landowners: eq7Owners, flats: resizedUp.flats },
      eq7Owners[0].id,
      25
    );
    expect(manualUpdated.landowners[0].sharePercent).toBe(25);

    // E) Malik silme -> o malike bağlı bölümler Atanmamış olarak ayrılır
    const withoutOwner6 = project.landowners!.filter((o) => o.id !== 'ozbeylar_owner_6');
    const afterDelete = syncFlatsWithLandownerRegistry(project, withoutOwner6);
    expect(afterDelete.landownerCount).toBe(5);
    const summaryAfterDelete = buildLandownerRegistrySummary(
      {
        ...project,
        landowners: afterDelete.landowners,
        flats: afterDelete.flats,
      },
      1200
    );
    expect(summaryAfterDelete.registeredLandownerCount).toBe(5);
    expect(summaryAfterDelete.totalIndependentUnitsCount).toBe(7);
    expect(summaryAfterDelete.assignedOwnerUnitsCount).toBe(5);
    expect(summaryAfterDelete.unassignedUnitsCount).toBe(2);
    expect(summaryAfterDelete.unassignedUnits.map((u) => u.id)).toEqual([6, 7]);
    expect(summaryAfterDelete.unassignedUnitsAreaSqm).toBe(280.2);

    // F) Otomatik dağıtım (6 malik, 7 bölüm) -> tam 6 malik, 7 tahsisli bölüm, tam 100/6 hisse
    const autoDist = syncLandownersAndDistributeFlats(
      {
        ...project,
        landowners: [],
        landownerCount: 6,
      },
      { forceAutoDistribute: true }
    );
    expect(autoDist.landowners).toHaveLength(6);
    expect(autoDist.landownerCount).toBe(6);
    const autoEval = resolveEffectiveLandownerShares(autoDist.landowners, 1000);
    expect(autoEval.totalSharePercent).toBe(100);
    autoDist.landowners.forEach((o) => {
      expect(autoEval.sharePercentByOwnerId.get(o.id)).toBeCloseTo(100 / 6, 10);
    });

    // G) syncFlatLandSharesFromLandowners 6 eşit malik için toplamı 1002 değil tam 1000 yapar
    const shareSync = syncFlatLandSharesFromLandowners(
      {
        flats: autoDist.flats,
        contractorFlatIds: [],
        totalLandShareDenominator: 1000,
      },
      autoDist.landowners
    );
    expect(
      shareSync.flats.reduce((s, f) => s + (f.landShareNumerator || 0), 0)
    ).toBe(1000);
  });

  it('Geçersiz/yinelenen malik kayıtlarını ayıklar ve Hamilton dağıtımı her zaman tam toplam verir', () => {
    const dirty: LandownerItem[] = [
      { id: 'o1', name: 'Ali', sharePercent: 50 },
      { id: 'o1', name: 'Ali Kopya', sharePercent: 50 },
      { id: '   ', name: 'Bozuk', sharePercent: 10 },
      { id: 'o2', name: 'Veli', sharePercent: 50 },
    ];
    const valid = getValidRegisteredLandowners(dirty);
    expect(valid).toHaveLength(2);
    expect(valid.map((o) => o.id)).toEqual(['o1', 'o2']);

    const dist = distributeIntegerTotalByWeights([1, 1, 1, 1, 1, 1], 1000);
    expect(dist.reduce((s, v) => s + v, 0)).toBe(1000);
    expect(dist).toEqual([167, 167, 167, 167, 166, 166]);

    // 15 eşit malik × 100 m² için kontrollü ±0.01 m² dengeleme (son malike büyük artık yığılmaz)
    const fifteenOwners: LandownerItem[] = Array.from({ length: 15 }, (_, idx) => ({
      id: `f_${idx + 1}`,
      name: `Malik ${idx + 1}`,
      sharePercent: 100 / 15,
    }));
    const fifteenAreas = computeBalancedLandownerLandAreasPrecise(fifteenOwners, 100, 1000);
    const vals = Array.from(fifteenAreas.values());
    expect(Math.round(vals.reduce((s, v) => s + v, 0) * 100) / 100).toBe(100);
    vals.forEach((v) => {
      expect(Math.abs(v - 100 / 15)).toBeLessThanOrEqual(0.01);
    });
  });
});
