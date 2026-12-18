import { describe, it, expect } from 'vitest';
import { DEFAULT_PARAMS, calculateProject } from './calculatorEngine';
import {
  applyCalculatorParamsUpdate,
  enforceSingleGrantPerOwnerOnFlats,
  transferOwnerGrantToFlat,
  syncFlatLandSharesFromLandowners,
  normalizeLandownerSharesTo100,
  buildSpecificationParticipationRows,
  getSelectedSpecificationComfortFeatures,
  buildComfortSystemTakeoffItems,
  formatSpecificationBasementSummary,
} from './workflowConsistencyUtils';
import {
  evaluateWorkbenchProject,
  resolveGuardedStageTarget,
  resolveGuardedTabTarget,
  buildStageReviewStampPatch,
  resolveArchiveLandingTarget,
} from './stageGatekeeper';
import { buildCfoTimelinePhases, calculateLiquidityScore } from './cfoAndReportHelpers';
import {
  buildCustomerOfferPayload,
  findForbiddenCustomerKeys,
  generateCustomerWhatsAppSummary,
} from './customerOfferBoundary';
import { generateOfferHtmlFromPayload } from './offerReportExport';
import { computeDualOffer } from './dualOfferUtils';
import {
  buildContractDocumentModel,
  renderContractDocumentHtml,
} from './contractDocumentEngine';
import type { LandownerItem, ProjectParams } from '../types';

/**
 * Karma Senaryo (Faz 1: 1–4. Aşamalar):
 * - Proje Modeli: Kat Karşılığı (contractorShare)
 * - Arsa & İmar: 420 m² arsa, 240 m² taban oturum (directArea)
 * - Mimari: 1 bodrum kat + 4 normal kat (Zemin + 3 normal), katta 2 daire
 *   + Zemin+Bodrum ticari dükkan (shopLocation: 'both', 140 m² zemin + 70 m² bodrum eki = 210 m²)
 * - Malikler & Tahsis: 4 arsa maliki (Malik 1 hem Dükkan 1 hem Daire 2 sahibi -> çoklu bölüm)
 *   + 2 müteahhit payı bağımsız bölümü
 * - 6306 Yarısı Bizden: transformationStatus='currentSupport', Malik 1 için tek hibe kuralı testi
 */
export function buildPhase1MixedScenario(): ProjectParams {
  // 1. Aşama: Proje Kimliği & Modeli
  let params = applyCalculatorParamsUpdate(DEFAULT_PARAMS, {
    projectName: 'Moda Karma Dönüşüm',
    projectAddress: 'Kadıköy / Moda Karma Kentsel Dönüşüm Projesi',
    projectModel: 'contractorShare',
    contractorShareRate: 30,
    transformationStatus: 'currentSupport',
  });

  // 2. Aşama: Arsa & İmar
  params = applyCalculatorParamsUpdate(params, {
    landArea: 420,
    footprintInputMode: 'directArea',
    baseBuildArea: 240,
  });

  // 3. Aşama: Mimari Kurgu (1 bodrum + 4 kat, katta 2 bölüm + Zemin+Bodrum dükkan)
  params = applyCalculatorParamsUpdate(params, {
    basementCount: 1,
    basementPurpose: 'shelter',
    floorCount: 4,
    flatsPerFloor: 2,
    hasGroundFloorShop: true,
    shopCount: 1,
    shopLocation: 'both',
    shopArea: 140,
    shopBasementAnnexArea: 70,
  });

  // 4. Aşama: Merkezi Malik Kayıt Defteri, Tahsis, Arsa Payı ve Müteahhit Payı
  const landowners: LandownerItem[] = [
    {
      id: 'lo-1',
      name: 'Ahmet Yılmaz',
      tcOrTaxNo: '10000000146',
      phone: '0532 111 22 33',
      sharePercent: 40,
    },
    {
      id: 'lo-2',
      name: 'Ayşe Demir',
      tcOrTaxNo: '20000000292',
      phone: '0533 222 33 44',
      sharePercent: 25,
    },
    {
      id: 'lo-3',
      name: 'Mehmet Kaya',
      tcOrTaxNo: '30000000338',
      phone: '0534 333 44 55',
      sharePercent: 20,
    },
    {
      id: 'lo-4',
      name: 'Zeynep Arslan',
      tcOrTaxNo: '40000000484',
      phone: '0535 444 55 66',
      sharePercent: 15,
    },
  ];

  // Bağımsız bölümleri oluştur: 1 Dükkan (Zemin+Bodrum) + 6 Konut (1-3. katlar x 2) = 7 BB
  // Malik 1: Dükkan (index 0) + Daire 2 (index 1) -> ÇOKLU BÖLÜMLÜ MALİK
  // Malik 2: Daire 3 (index 2)
  // Malik 3: Daire 4 (index 3)
  // Malik 4: Daire 5 (index 4)
  // Müteahhit Payı: Daire 6 (index 5) ve Daire 7 (index 6)
  const contractorIds = params.flats.slice(-2).map((f) => f.id);
  const ownerAssignments = ['lo-1', 'lo-1', 'lo-2', 'lo-3', 'lo-4'];

  const updatedFlats = params.flats.map((flat, idx) => {
    const isContractor = contractorIds.includes(flat.id);
    if (isContractor) {
      return {
        ...flat,
        isContractorShare: true,
        ownerId: undefined,
        name: 'Müteahhit Payı',
        useGrant: false,
        useCredit: false,
      };
    }
    const assignedLoId = ownerAssignments[idx] || 'lo-4';
    const lo = landowners.find((o) => o.id === assignedLoId)!;
    return {
      ...flat,
      isContractorShare: false,
      ownerId: lo.id,
      name: lo.name,
      tc: lo.tcOrTaxNo,
      phone: lo.phone,
      // İlk 2 bölümün ikisinde de useGrant=true dene -> tek hibe kuralı ikinciyi engellemeli!
      useGrant: true,
      useCredit: true,
    };
  });

  const normalizedLandowners = normalizeLandownerSharesTo100(landowners);
  const landShareSynced = syncFlatLandSharesFromLandowners(
    {
      flats: updatedFlats,
      contractorFlatIds: contractorIds,
      totalLandShareDenominator: params.totalLandShareDenominator || 1000,
    },
    normalizedLandowners
  );

  params = applyCalculatorParamsUpdate(params, {
    landowners: landShareSynced.landowners,
    contractorFlatIds: contractorIds,
    flats: landShareSynced.flats,
  });

  return params;
}

describe('Genel İşleyiş E2E — Faz 1: 1–4. Aşamalar (Karma Senaryo)', () => {
  it('1. Eksik zorunlu veriyle ileri adım kilidi, odak alanı yönlendirmesi ve directArea baseBuildArea=0 koruması', () => {
    // 1A. Adres boş -> 1. Aşama kritik eksik -> 2..9 kilitli, odak: projectAddressInput
    const missingStage1 = applyCalculatorParamsUpdate(DEFAULT_PARAMS, {
      projectAddress: '',
    });
    const eval1 = evaluateWorkbenchProject(missingStage1, calculateProject(missingStage1), false);
    expect(eval1.stages[1].status).not.toBe('completed');
    expect(eval1.stages[2].canEnter).toBe(false);
    expect(eval1.stages[2].status).toBe('locked');
    expect(eval1.stages[4].canEnter).toBe(false);
    expect(eval1.stages[8].canEnter).toBe(false);
    expect(eval1.firstIncompleteRequiredStage).toBe(1);
    expect(eval1.firstIncompleteFocusFieldId).toBe('projectAddressInput');

    const guardToStage3 = resolveGuardedStageTarget(eval1, 3);
    expect(guardToStage3.allowed).toBe(false);
    expect(guardToStage3.targetStage).toBe(1);
    expect(guardToStage3.focusFieldId).toBe('projectAddressInput');

    const guardToOfferTab = resolveGuardedTabTarget(eval1, 'teklif');
    expect(guardToOfferTab.allowed).toBe(false);
    expect(guardToOfferTab.fallbackStage).toBe(1);

    // 1B. Adres girildi, ancak directArea modunda baseBuildArea=0 (silinmiş) -> sessizce 252'ye dönmemeli!
    const missingBaseArea = applyCalculatorParamsUpdate(DEFAULT_PARAMS, {
      projectAddress: 'Test Parsel',
      landArea: 420,
      footprintInputMode: 'directArea',
      baseBuildArea: 0,
    });
    expect(missingBaseArea.baseBuildArea).toBe(0);
    const eval2 = evaluateWorkbenchProject(missingBaseArea, calculateProject(missingBaseArea), false);
    expect(eval2.issues.some((i) => i.stage === 2 && i.id === 'missing-base' && i.severity === 'critical')).toBe(true);
    expect(eval2.stages[3].canEnter).toBe(false);
    expect(eval2.stages[3].status).toBe('locked');
    expect(eval2.firstIncompleteRequiredStage).toBe(2);
    expect(eval2.firstIncompleteFocusFieldId).toBe('projectBaseAreaInput');

    // 1C. Kat karşılığı seçilip hiç müteahhit payı/oranı atanmazsa -> 4. Aşama kritik eksik -> 7..8 kilitli
    const noContractorShare = applyCalculatorParamsUpdate(DEFAULT_PARAMS, {
      projectAddress: 'Kat Karşılığı Test',
      projectModel: 'contractorShare',
      contractorShareRate: 0,
      landArea: 400,
      footprintInputMode: 'directArea',
      baseBuildArea: 220,
      floorCount: 4,
      flatsPerFloor: 2,
      contractorFlatIds: [],
    });
    const eval4 = evaluateWorkbenchProject(noContractorShare, calculateProject(noContractorShare), false);
    expect(eval4.issues.some((i) => i.stage === 4 && i.id === 'missing-contractor-share' && i.severity === 'critical')).toBe(true);
    expect(eval4.stages[7].canEnter).toBe(false);
    expect(eval4.stages[8].canEnter).toBe(false);
    const guardToStage7 = resolveGuardedStageTarget(eval4, 7);
    expect(guardToStage7.allowed).toBe(false);
    expect(guardToStage7.targetStage).toBe(4);
    expect(guardToStage7.focusFieldId).toBe('stage3FlatsMatrixSection');
  });

  it('2. Mimari değişikliklerde (dükkan/bodrum/alan) kategori karışmaması ve spread-güvenli müteahhit payı korunumu', () => {
    const base = buildPhase1MixedScenario();
    const initialShop = base.flats.find((f) => f.flatType === 'shop');
    const initialResFlats = base.flats.filter((f) => f.flatType !== 'shop');

    expect(initialShop).toBeDefined();
    expect(initialShop!.hasBasementAnnex).toBe(true);
    expect(initialShop!.groundFloorArea).toBe(140);
    expect(initialShop!.basementAnnexArea).toBe(70);
    expect(initialShop!.area).toBe(210); // 140 zemin + 70 bodrum eki
    expect(initialResFlats.length).toBe(6); // 3 normal kat x 2 daire
    expect(base.contractorFlatIds.length).toBe(2);

    // Konut dairelerinin hiçbiri dükkan alanını (210) kopyalamamalı
    initialResFlats.forEach((f) => {
      expect(f.area).not.toBe(210);
      expect(f.area).toBeGreaterThan(0);
    });

    // Eski spread çağrısı simülasyonu ({ ...base, shopArea: 160 }):
    // flats & contractorFlatIds referansları değişmediği için kategori/pay bozulmamalı
    const afterShopResize = applyCalculatorParamsUpdate(base, {
      ...base,
      shopArea: 160,
    });
    const resizedShop = afterShopResize.flats.find((f) => f.flatType === 'shop');
    const resizedResFlats = afterShopResize.flats.filter((f) => f.flatType !== 'shop');
    expect(resizedShop!.area).toBe(230); // 160 + 70
    expect(resizedResFlats.map((f) => f.area)).toEqual(initialResFlats.map((f) => f.area));
    expect(afterShopResize.contractorFlatIds).toEqual(base.contractorFlatIds);

    // Zemin dükkanı kapatıp tekrar açarken de (spread ile dahi) müteahhit dairelerinin sayısı & kimliği korunmalı
    const withoutShop = applyCalculatorParamsUpdate(afterShopResize, {
      ...afterShopResize,
      hasGroundFloorShop: false,
    });
    expect(withoutShop.flats.some((f) => f.flatType === 'shop')).toBe(false);
    expect(withoutShop.contractorFlatIds.length).toBe(2);
    expect(withoutShop.flats.filter((f) => f.isContractorShare).length).toBe(2);
  });

  it('3. Çoklu bölümlü malik, %100 arsa payı, 6306 tek hibe kuralı, hibe transferi ve müteahhit payı muafiyeti', () => {
    const params = buildPhase1MixedScenario();
    const results = calculateProject(params);

    // Arsa malikleri hisse toplamı tam %100
    const totalSharePercent = (params.landowners || []).reduce((sum, lo) => sum + lo.sharePercent, 0);
    expect(totalSharePercent).toBeCloseTo(100, 2);

    // Malik 1 (lo-1) iki bağımsız bölüme sahip: Dükkan 1 + Daire 2
    const owner1Flats = params.flats.filter((f) => f.ownerId === 'lo-1');
    expect(owner1Flats.length).toBe(2);
    expect(owner1Flats.some((f) => f.flatType === 'shop')).toBe(true);
    expect(owner1Flats.some((f) => f.flatType === 'standard')).toBe(true);

    // Malik 1'in malik havuzundaki arsa payı (%40) iki bölümü arasında m² ağırlıklı paylaştırılmış olmalı (çift sayım yok)
    const ownerPoolFlats = params.flats.filter((f) => !f.isContractorShare);
    const owner1NumeratorSum = owner1Flats.reduce((s, f) => s + (f.landShareNumerator || 0), 0);
    const ownerPoolNumeratorSum = ownerPoolFlats.reduce((s, f) => s + (f.landShareNumerator || 0), 0);
    expect(ownerPoolNumeratorSum).toBeGreaterThan(0);
    expect((owner1NumeratorSum / ownerPoolNumeratorSum) * 100).toBeCloseTo(40, 0);

    // 6306 TEK HİBE KURALI: Malik 1'in her iki bölümünde useGrant=true gönderilmişti;
    // enforceSingleGrantPerOwnerOnFlats & calculateProject yalnızca 1 bölümde hibeye izin vermeli!
    const enforced = enforceSingleGrantPerOwnerOnFlats(params.flats, params.landowners, params.contractorFlatIds);
    const owner1Enforced = enforced.filter((f) => f.ownerId === 'lo-1');
    expect(owner1Enforced.filter((f) => f.useGrant).length).toBe(1);

    const owner1Results = results.flatResults.filter((fr) =>
      owner1Flats.some((f) => f.id === fr.id)
    );
    expect(owner1Results.length).toBe(2);
    const grantCountForOwner1 = owner1Results.filter((fr) => fr.usedGrant > 0).length;
    expect(grantCountForOwner1).toBe(1);
    expect(owner1Results.some((fr) => fr.grantBlockedByOwnerLimit === true)).toBe(true);

    // Hibe transferi: Malik 1'in hibesini mevcut bölümünden diğer bölümüne (konuta) aktar
    const owner1StandardFlat = owner1Flats.find((f) => f.flatType === 'standard')!;
    const owner1ShopFlat = owner1Flats.find((f) => f.flatType === 'shop')!;
    const transferred = transferOwnerGrantToFlat(params, owner1StandardFlat.id);
    const transferredParams = applyCalculatorParamsUpdate(params, {
      flats: transferred.flats,
      landowners: transferred.landowners,
    });
    const transferredResults = calculateProject(transferredParams);
    const standardRes = transferredResults.flatResults.find((fr) => fr.id === owner1StandardFlat.id)!;
    const shopRes = transferredResults.flatResults.find((fr) => fr.id === owner1ShopFlat.id)!;
    expect(standardRes.usedGrant).toBeGreaterThan(0);
    expect(standardRes.grantBlockedByOwnerLimit).toBeFalsy();
    expect(shopRes.usedGrant).toBe(0);
    expect(shopRes.grantBlockedByOwnerLimit).toBe(true);

    // Müteahhit payı daireleri 0 borç, 0 hibe, 0 kredi taşımalı
    const contractorResults = results.flatResults.filter((fr) => fr.isContractorShare);
    expect(contractorResults.length).toBe(2);
    contractorResults.forEach((cr) => {
      expect(cr.netRemainingDebt).toBe(0);
      expect(cr.usedGrant).toBe(0);
      expect(cr.usedCredit).toBe(0);
    });
  });

  it('4. Geriye dönük değişiklik koruması: 2/3/4. aşama düzenlemeleri sonraki aşamaları needs_check yapar ve 8. Aşamayı kilitler', () => {
    let params = buildPhase1MixedScenario();
    // Tüm aşamaları (2, 3, 4, 6, 7) incelenmiş olarak damgala
    for (const stageId of [2, 3, 4, 6, 7]) {
      const currentEval = evaluateWorkbenchProject(params, calculateProject(params), true);
      const stampPatch = buildStageReviewStampPatch(params, stageId, currentEval.upstreamFingerprints);
      if (stampPatch) {
        params = applyCalculatorParamsUpdate(params, stampPatch);
      }
    }

    const cleanEval = evaluateWorkbenchProject(params, calculateProject(params), true);
    expect(cleanEval.stages[2].hasUpstreamChange).toBe(false);
    expect(cleanEval.stages[3].hasUpstreamChange).toBe(false);
    expect(cleanEval.stages[4].hasUpstreamChange).toBe(false);
    expect(cleanEval.stages[6].hasUpstreamChange).toBe(false);
    expect(cleanEval.stages[7].hasUpstreamChange).toBe(false);
    expect(cleanEval.stages[8].canEnter).toBe(true);

    // 4A. 2. Aşamada taban alanını değiştir -> 3, 4, 6, 7 needs_check olmalı, 8 kilitlenmeli
    const editedStage2 = applyCalculatorParamsUpdate(params, { baseBuildArea: 260 });
    const evalAfterS2 = evaluateWorkbenchProject(editedStage2, calculateProject(editedStage2), true);
    expect(evalAfterS2.stages[3].hasUpstreamChange).toBe(true);
    expect(evalAfterS2.stages[3].status).toBe('needs_check');
    expect(evalAfterS2.stages[4].hasUpstreamChange).toBe(true);
    expect(evalAfterS2.stages[6].hasUpstreamChange).toBe(true);
    expect(evalAfterS2.stages[7].hasUpstreamChange).toBe(true);
    expect(evalAfterS2.stages[8].canEnter).toBe(false);
    expect(evalAfterS2.stages[8].status).toBe('locked');

    // 4B. 3. Aşamada dükkan alanını değiştir -> 4, 6, 7 needs_check olmalı, 2 etkilenmemeli
    const editedStage3 = applyCalculatorParamsUpdate(params, { shopArea: 155 });
    const evalAfterS3 = evaluateWorkbenchProject(editedStage3, calculateProject(editedStage3), true);
    expect(evalAfterS3.stages[2].hasUpstreamChange).toBe(false);
    expect(evalAfterS3.stages[4].hasUpstreamChange).toBe(true);
    expect(evalAfterS3.stages[6].hasUpstreamChange).toBe(true);
    expect(evalAfterS3.stages[7].hasUpstreamChange).toBe(true);
    expect(evalAfterS3.stages[8].canEnter).toBe(false);

    // 4C. 4. Aşamada malik T.C. numarasını güncelle -> Şartname (6. Aşama) ve Maliyet (7. Aşama) needs_check olmalı!
    const updatedLandowners = (params.landowners || []).map((lo) =>
      lo.id === 'lo-1' ? { ...lo, tcOrTaxNo: '19999999998' } : lo
    );
    const editedStage4 = applyCalculatorParamsUpdate(params, { landowners: updatedLandowners });
    const evalAfterS4 = evaluateWorkbenchProject(editedStage4, calculateProject(editedStage4), true);
    expect(evalAfterS4.stages[3].hasUpstreamChange).toBe(false);
    expect(evalAfterS4.stages[6].hasUpstreamChange).toBe(true);
    expect(evalAfterS4.stages[6].status).toBe('needs_check');
    expect(evalAfterS4.stages[7].hasUpstreamChange).toBe(true);
    expect(evalAfterS4.stages[8].canEnter).toBe(false);

    // Kullanıcı 6. ve 7. aşamaları yeniden onayladığında 8. Aşama tekrar açılmalı
    let reconfirmed = editedStage4;
    for (const s of [6, 7]) {
      const ev = evaluateWorkbenchProject(reconfirmed, calculateProject(reconfirmed), true);
      const p = buildStageReviewStampPatch(reconfirmed, s, ev.upstreamFingerprints);
      if (p) reconfirmed = applyCalculatorParamsUpdate(reconfirmed, p);
    }
    const evalReconfirmed = evaluateWorkbenchProject(reconfirmed, calculateProject(reconfirmed), true);
    expect(evalReconfirmed.stages[6].hasUpstreamChange).toBe(false);
    expect(evalReconfirmed.stages[7].hasUpstreamChange).toBe(false);
    expect(evalReconfirmed.stages[8].canEnter).toBe(true);
  });

  it('5. Arşivden eski veya yarım kalmış proje açma akışı: eksik adıma yönlendirme ve tam projede temiz açılış', () => {
    // 5A. Yarım arşiv: adres boş -> 1. Aşamaya yönlendir & eksik listele
    const brokenArchive1 = applyCalculatorParamsUpdate(DEFAULT_PARAMS, {
      projectAddress: '',
      landArea: 400,
      baseBuildArea: 220,
    });
    const landing1 = resolveArchiveLandingTarget(
      brokenArchive1,
      calculateProject(brokenArchive1),
      'teklif',
      true
    );
    expect(landing1.shouldRedirectToIncomplete).toBe(true);
    expect(landing1.targetStage).toBe(1);
    expect(landing1.targetTab).toBe('kurulum');
    expect(landing1.focusFieldId).toBe('projectAddressInput');
    expect(landing1.summaryItems.length).toBeGreaterThan(0);

    // 5B. Yarım arşiv: directArea modunda baseBuildArea=0 -> 2. Aşamaya yönlendir
    const brokenArchive2 = applyCalculatorParamsUpdate(DEFAULT_PARAMS, {
      projectAddress: 'Yarım Kalan Arşiv Projesi',
      landArea: 450,
      footprintInputMode: 'directArea',
      baseBuildArea: 0,
    });
    const landing2 = resolveArchiveLandingTarget(
      brokenArchive2,
      calculateProject(brokenArchive2),
      'kurulum',
      true
    );
    expect(landing2.shouldRedirectToIncomplete).toBe(true);
    expect(landing2.targetStage).toBe(2);
    expect(landing2.focusFieldId).toBe('projectBaseAreaInput');
    expect(landing2.summaryItems.some((m) => m.toLowerCase().includes('taban'))).toBe(true);

    // 5C. Yarım arşiv: Kat karşılığı projede müteahhit payı/oranı atanmamış -> 4. Aşamaya yönlendir
    const brokenArchive4 = applyCalculatorParamsUpdate(DEFAULT_PARAMS, {
      projectAddress: 'Kat Karşılığı Eksik Pay',
      projectModel: 'contractorShare',
      contractorShareRate: 0,
      landArea: 450,
      footprintInputMode: 'directArea',
      baseBuildArea: 240,
      floorCount: 4,
      flatsPerFloor: 2,
      contractorFlatIds: [],
    });
    const landing4 = resolveArchiveLandingTarget(
      brokenArchive4,
      calculateProject(brokenArchive4),
      'teklif',
      true
    );
    expect(landing4.shouldRedirectToIncomplete).toBe(true);
    expect(landing4.targetStage).toBe(4);
    expect(landing4.focusFieldId).toBe('stage3FlatsMatrixSection');

    // 5D. Tamamlanmış karma proje arşivi -> yönlendirme olmadan hedef sekmeyi açar
    const completeParams = buildPhase1MixedScenario();
    const landingOk = resolveArchiveLandingTarget(
      completeParams,
      calculateProject(completeParams),
      'teklif',
      true
    );
    expect(landingOk.shouldRedirectToIncomplete).toBe(false);
    expect(landingOk.targetTab).toBe('teklif');
    expect(landingOk.summaryItems).toEqual([]);
  });
});

/**
 * Karma Senaryo (Faz 2: 6–8. Aşamalar):
 * Faz 1'den gelen tamamlanmış karma projenin üzerine:
 * - 6. Aşama: Seçili konfor donanımları (Yerden Isıtma, Klima, Jeneratör, Porselen Tezgah)
 * - 7. Aşama: Manuel süre (18 ay), enflasyon tamponu (%10), manuel konut/dükkan birim fiyatları & ek gider
 * - 8. Aşama: İkili (Baz/Plus) Teklif + Müşteri Gizlilik Sınırı + Kat Karşılığı Sözleşme & Ek-1
 */
function buildPhase2MixedScenario(): ProjectParams {
  const phase1 = buildPhase1MixedScenario();
  return applyCalculatorParamsUpdate(phase1, {
    // 6. Aşama: Konfor & Şartname donanımları
    hasUnderfloorHeating: true,
    hasAcOption: true,
    acType: '18k_btu',
    acScope: 'residential_only',
    hasGenerator: true,
    generatorScope: 'common_areas',
    hasPorcelainCountertop: true,
    hasWaterFiltration: false,
    hasSmartDoorLock: false,
    // 7. Aşama: Süre, maliyet & fiyatlandırma
    durationOption: 'manual',
    manualMonths: 18,
    hasInflationBuffer: true,
    inflationBufferRate: 10,
    profitRate: 25,
    manualEqualExtraCost: 150000,
    manualEqualExtraCostLabel: 'Zemin Etüdü & Harç Destek Fonu',
    // 8. Aşama: Teklif sunum modu
    offerPresentationMode: 'dual',
    parkingFeeMode: 'included',
  });
}

describe('Genel İşleyiş E2E — Faz 2: 6–8. Aşamalar (Şartname, Metraj, Maliyet, CFO, Teklif, Sözleşme)', () => {
  it('6. Aşama (Şartname & Metraj): 04. Katılım Tablosu, konfor donanımları ve bodrum özeti 1–4. aşamalarla birebir uyumlu', () => {
    const params = buildPhase2MixedScenario();
    const results = calculateProject(params);

    // 6A. 04. Hak Sahibi Malikler Katılım Tablosu — 7 bağımsız bölümün her biri kendi kaydından gelir
    const specRows = buildSpecificationParticipationRows(params, results);
    expect(specRows.length).toBe(7);

    // Dükkan 1 (Zemin+Bodrum) -> Ahmet Yılmaz, 210 m², kendi alanı konutlara kopyalanmamış
    const shopSpecRow = specRows.find((r) => r.flatId === params.flats[0].id)!;
    expect(shopSpecRow.ownerName).toContain('Ahmet Yılmaz');
    expect(shopSpecRow.tcOrTaxNo).toBe('10000000146');
    expect(shopSpecRow.area).toBe(210);
    expect(shopSpecRow.unitTypeBadge).toMatch(/Dükkan|Ticari/i);

    // Daire 2 -> aynı malik (Ahmet Yılmaz) ama KONUT alanında (210 m² değil!)
    const flat2SpecRow = specRows.find((r) => r.flatId === params.flats[1].id)!;
    expect(flat2SpecRow.ownerName).toContain('Ahmet Yılmaz');
    expect(flat2SpecRow.area).not.toBe(210);
    expect(flat2SpecRow.area).toBeCloseTo(params.flats[1].area, 1);

    // Son 2 bölüm -> Müteahhit Payı
    const contractorSpecRows = specRows.filter((r) => r.isContractorShare);
    expect(contractorSpecRows.length).toBe(2);

    // 6B. Şartname konfor özellikleri & Metraj kalemleri 1:1 tutarlı (seçililer var, seçilmeyenler yok)
    const specComfort = getSelectedSpecificationComfortFeatures(params, results);
    const specKeys = specComfort.map((c) => c.key);
    expect(specKeys).toContain('underfloorHeating');
    expect(specKeys).toContain('acOption');
    expect(specKeys).toContain('generator');
    expect(specKeys).toContain('porcelainCountertop');
    expect(specKeys).not.toContain('waterFiltration');
    expect(specKeys).not.toContain('smartDoorLock');

    const takeoffComfort = buildComfortSystemTakeoffItems(params, results, results.flatCount);
    const takeoffIds = takeoffComfort.map((item) => item.id);
    expect(takeoffIds).toContain('t5'); // Yerden ısıtma
    expect(takeoffIds).toContain('t7'); // Klima
    expect(takeoffIds).toContain('t12'); // Jeneratör
    expect(takeoffIds).toContain('i8'); // Porselen tezgah
    expect(takeoffIds).not.toContain('t6'); // Su arıtma (kapalı)
    expect(takeoffIds).not.toContain('t11'); // Akıllı kilit (kapalı)

    // 6C. Bodrum özeti 3. aşama verisiyle tutarlı (1 bodrum + sığınak + zemin+bodrum dükkan eki)
    const basementSummary = formatSpecificationBasementSummary(params);
    expect(basementSummary.shortSummary.length).toBeGreaterThan(5);
    expect(basementSummary.detailedSummary.toLowerCase()).toContain('bodrum');
  });

  it('7. Aşama (Maliyet, Manuel Fiyat & Yönetici CFO): Matematiksel tutarlılık, bodrum sığınak izolasyonu ve %100 CFO faz dağılımı', () => {
    const params = buildPhase2MixedScenario();
    const results = calculateProject(params);

    // 7A. Temel maliyet denkliği: subTotalCost + profitAmount + manualEqualExtraCost === grandTotal
    expect(results.subTotalCost).toBeGreaterThan(0);
    expect(results.profitAmount).toBeGreaterThan(0);
    expect(results.inflationBufferAmount).toBeGreaterThan(0);
    expect(results.finalMonths).toBe(18);
    expect(results.subTotalCost + results.profitAmount + (params.manualEqualExtraCost || 0)).toBeCloseTo(
      results.grandTotal,
      0
    );

    // 7B. Manuel Konut/Dükkan m² birim fiyatı + basementConfig'de sığınak (ticari olmayan ortak alan)
    // Sığınak ticari dükkan alanına sızmamalı; dükkan tam 210 m² üzerinden fiyatlanmalı!
    const withManualPricesAndShelter = applyCalculatorParamsUpdate(params, {
      basementConfig: [{ id: 'b-shelter-1', type: 'shelter', count: 1 }],
      manualFlatUnitPrice: 45000,
      manualShopUnitPrice: 65000,
      manualEqualExtraCost: 0,
    });
    const manualRes = calculateProject(withManualPricesAndShelter);
    const expectedManualTotal =
      Math.round(
        (210 * 65000 + Math.max(0, manualRes.totalArea - 210) * 45000) * 100
      ) / 100;
    expect(manualRes.grandTotal).toBeCloseTo(expectedManualTotal, 0);

    // 7C. Yönetici CFO 5 fazlı takvim: % toplamı 100, harcama toplamı cashFlowRows ile birebir eşit
    const cfoPhases = buildCfoTimelinePhases(params, results, 30);
    expect(cfoPhases.length).toBe(5);
    const totalPct = cfoPhases.reduce((s, p) => s + p.expenseSharePercent, 0);
    expect(totalPct).toBe(100);

    const cashFlowExpenseSum = results.cashFlowRows.reduce((s, r) => s + r.expense, 0);
    const cfoExpenseSum = cfoPhases.reduce((s, p) => s + p.estimatedExpense, 0);
    expect(cfoExpenseSum).toBeCloseTo(cashFlowExpenseSum, 0);
    expect(cashFlowExpenseSum).toBeCloseTo(results.subTotalCost, 0);

    const liqScore = calculateLiquidityScore(30, 90, true);
    expect(liqScore).toBeGreaterThanOrEqual(50);
    expect(liqScore).toBeLessThanOrEqual(100);
  });

  it('8. Aşama (Teklif & Sözleşme): Müşteri gizlilik sınırı, İkili Teklif, Ek-1 bağımsız bölüm & malik tam tutarlılığı', () => {
    const params = buildPhase2MixedScenario();
    const results = calculateProject(params);

    // 8A. Müşteri Teklif Payload & Gizlilik Sınırı (0 yasaklı şirket-içi anahtar!)
    const offerPayload = buildCustomerOfferPayload(params, results);
    const forbiddenLeaks = findForbiddenCustomerKeys(offerPayload);
    expect(forbiddenLeaks).toEqual([]);

    expect(offerPayload.project.isContractorShareModel).toBe(true);
    expect(offerPayload.project.finalMonths).toBe(18);
    expect(offerPayload.project.totalArea).toBe(Math.round(results.totalArea));
    expect(offerPayload.pricing.grandTotal).toBe(Math.round(results.grandTotal));

    // Paylaşım özeti 4. aşama ile birebir eşleşmeli
    expect(offerPayload.sharing.totalUnitCount).toBe(7);
    expect(offerPayload.sharing.ownerUnitsCount).toBe(5);
    expect(offerPayload.sharing.contractorUnitsCount).toBe(2);
    expect(offerPayload.sharing.ownerSharePercent + offerPayload.sharing.contractorSharePercent).toBe(100);

    // Çoklu bölümlü malik (Ahmet Yılmaz): 2 bölüm, tek 6306 hibe
    const offerOwner1 = offerPayload.sharing.landowners.find((lo) => lo.id === 'lo-1')!;
    expect(offerOwner1.assignedUnitCount).toBe(2);
    expect(offerOwner1.assignedUnitsSummary).toContain('Zemin+Bodrum Eklentili');
    expect(offerOwner1.usedGrantAmount).toBeGreaterThan(0);

    // 8B. İkili Teklif (Baz / Plus) tutarlılığı — dükkan konut konfor farkından muaf
    const dual = computeDualOffer(params);
    expect(dual.customerPlusGrandTotal).toBeGreaterThan(dual.customerBaseGrandTotal);
    expect(dual.customerPlusFlatShare).toBeGreaterThan(dual.customerBaseFlatShare);
    expect(dual.plusShopShare).toBe(dual.baseShopShare);
    expect(offerPayload.dualOffer).not.toBeNull();
    expect(offerPayload.dualOffer!.customerPlusGrandTotal).toBe(dual.customerPlusGrandTotal);

    // 8C. Müşteri HTML ve WhatsApp çıktıları temiz ve tutarlı
    const offerHtml = generateOfferHtmlFromPayload(offerPayload);
    expect(offerHtml).toContain('Kadıköy / Moda Karma Kentsel Dönüşüm Projesi');
    expect(offerHtml).toContain(offerPayload.identity.proposalNumber);
    expect(offerHtml).toContain('Ahmet Yılmaz');
    expect(offerHtml).not.toContain('subTotalCost');
    expect(offerHtml).not.toContain('contractorNetExtraMargin');

    const waSummary = generateCustomerWhatsAppSummary(offerPayload);
    expect(waSummary).toContain('KAT KARŞILIĞI PAYLAŞIM ÖZETİ');
    expect(waSummary).toContain('18 Ay');

    // 8D. Sözleşme Modeli & Ek-1 Tablosu (Teklif ve 4. Aşama ile tam tutarlı)
    const contractModel = buildContractDocumentModel(params, results);
    expect(contractModel.isContractorShare).toBe(true);
    expect(contractModel.contractTitle).toContain('ARSA PAYI KARŞILIĞI');
    expect(contractModel.proposalNumber).toBe(offerPayload.identity.proposalNumber);

    // Teslim süresi maddesi 7. aşamadaki 18 Ay ile eşleşmeli
    const deliveryArticle = contractModel.allArticles.find((a) => a.id === 'delivery_and_penalty')!;
    expect(deliveryArticle.paragraphs.join(' ')).toContain('18 Ay');

    // Ek-1 tablosu: 7 bağımsız bölüm, 2 müteahhit payı, Dükkan 1 Zemin+Bodrum etiketi & 210 m²
    expect(contractModel.annexRows.length).toBe(7);
    expect(contractModel.annexRows.filter((r) => r.isContractorShare).length).toBe(2);
    const contractShopRow = contractModel.annexRows[0];
    expect(contractShopRow.ownerName).toContain('Ahmet Yılmaz');
    expect(contractShopRow.ownerTc).toBe('10000000146');
    expect(contractShopRow.area).toBe(210);
    expect(contractShopRow.unitTitle).toContain('Zemin+Bodrum');

    // Çoklu bölüm konsolide tablosu: Ahmet Yılmaz (2 bölüm, birleşik alan & tek hibe)
    expect(contractModel.consolidatedOwners.length).toBe(1);
    expect(contractModel.consolidatedOwners[0].ownerName).toBe('Ahmet Yılmaz');
    expect(contractModel.consolidatedOwners[0].totalArea).toBeCloseTo(
      params.flats[0].area + params.flats[1].area,
      1
    );

    const contractHtml = renderContractDocumentHtml(contractModel);
    expect(contractHtml).toContain(contractModel.proposalNumber);
    expect(contractHtml).toContain('Ahmet Yılmaz');
    expect(contractHtml).toContain('10000000146');
    expect(contractHtml).toContain('18 Ay');
  });
});

