import { describe,it,expect,beforeEach } from 'vitest';
import {
DEFAULT_PARAMS,
calculateProject,
calculateUnitAreaBreakdown,
synchronizeFlats,
} from './calculatorEngine';
import { DEFAULT_BUILDING_PARAMS,calculateBuildingMetrics } from './buildingModelUtils';
import { evaluateZoningAudit } from './zoningAudit';
import {
resolveProjectProgressKeys,
getLocalProgressItemByKeys,
setLocalProgressItemByKeys,
} from './syncKeys';
import {
applyCalculatorParamsUpdate,
applyBuildingModelUpdateToProjectParams,
buildComfortSystemTakeoffItems,
buildCommonCategoryTakeoffItems,
buildKitchenAndDoorTakeoffItems,
buildOfferAcceptanceTransitionPatch,
buildProposalStatusChangePatch,
buildSpecificationParticipationRows,
calculateProjectZoningRatios,
computeTakeoffCategoryTotals,
equalizeFloorAreasPreservingManualValues,
formatSpecificationBasementSummary,
formatSpecificationUnitLabels,
getSelectedSpecificationComfortFeatures,
getSpecificationComfortFeatures,
loadProjectScopedOffer3DPreview,
OFFER_3D_PREVIEW_GLOBAL_STORAGE_KEY,resolveContractAnnexOwnerInfo,
resolveContractProposalNumber,
resolveEffectiveOfferAccepted,
resolveEffectiveProposalStatus,
saveProjectScopedOffer3DPreview,
sanitizeContractorFlatIds,
SPECIFICATION_EMPTY_COMFORT_MESSAGE,
syncLandownersAndDistributeFlats,
isExplicitlyUnassignedFlat,
ensureUnifiedOwnersAndFlatsSync,
distributeCentralLandShares,
updateCentralFlatLandShare,
updateCentralOwnerSharePercent,
updateUnifiedOwnerFieldOnFlat,
syncProjectParamsToBuildingModel,
transferOwnerGrantToFlat,
resolveFlatTypeSelectValue,
buildFlatTypeTransitionUpdate,
formatLandownerDisplayName,
syncFlatsWithLandownerRegistry,
normalizeLandownerSharesTo100,
resolveLandownerSharePercent,
computeBalancedLandownerLandAreas,
syncFlatLandSharesFromLandowners,
resizeLandownerRegistryPreservingShares,
recalculateCentralLandSharesFromFlats,
formatIndependentUnitTitle
} from './workflowConsistencyUtils';
import { buildCustomerOfferPayload,findForbiddenCustomerKeys } from './customerOfferBoundary';
import { buildContractDocumentModel,renderContractDocumentHtml } from './contractDocumentEngine';
import { calculatePolygonArea } from './footprintUtils';
import type { ProjectParams } from '../types';

function createSampleProject(overrides: Partial<ProjectParams> = {}): ProjectParams {
  return applyCalculatorParamsUpdate(DEFAULT_PARAMS, {
    projectName: 'Fatih Kentsel Dönüşüm',
    projectAddress: 'Cerrahpaşa Mah. 1422 Ada 18 Parsel',
    landArea: 320,
    baseBuildArea: 180,
    floorCount: 5,
    flatsPerFloor: 2,
    projectModel: 'contractorShare',
    contractorShareRate: 40,
    ...overrides,
  });
}

describe('FAZ 3 / UYGULAMA 1: Kritik Veri Tutarlılığı Regresyon Testleri (K-1..K-4)', () => {
  describe('K-1: Stale Closure Önleme ve Atomik Çoklu Alan Güncellemeleri', () => {
    it('Ardışık tekil alan güncellemeleri fonksiyonel state zincirinde birbirini ezmez', () => {
      let state = createSampleProject();

      // Aynı render döngüsünde ardışık çağrılan fonksiyonel güncellemeleri simüle et
      const updateParam = <K extends keyof ProjectParams>(key: K, value: ProjectParams[K]) => {
        state = applyCalculatorParamsUpdate(state, { [key]: value });
      };

      const preset = { id: 'gumus_altin' as const, baseTitle: 'Gümüş Paket', plusTitle: 'Altın Paket' };
      updateParam('offerNamingPreset', preset.id);
      updateParam('baseOfferTitle', preset.baseTitle);
      updateParam('plusOfferTitle', preset.plusTitle);

      expect(state.offerNamingPreset).toBe('gumus_altin');
      expect(state.baseOfferTitle).toBe(preset.baseTitle);
      expect(state.plusOfferTitle).toBe(preset.plusTitle);
    });

    it('Özel Baz ve Plus başlığı yazılırken offerNamingPreset="custom" ile başlık metni birlikte korunur', () => {
      let state = createSampleProject({
        offerNamingPreset: 'standard_prestij',
        baseOfferTitle: 'Standart Paket',
        plusOfferTitle: 'Prestij Paket',
      });

      // Özel Baz başlığı güncellemesi
      state = applyCalculatorParamsUpdate(state, {
        baseOfferTitle: 'Özel Mimari Baz Paket',
        offerNamingPreset: 'custom',
      });

      expect(state.baseOfferTitle).toBe('Özel Mimari Baz Paket');
      expect(state.offerNamingPreset).toBe('custom');
      expect(state.plusOfferTitle).toBe('Prestij Paket');

      // Özel Plus başlığı güncellemesi
      state = applyCalculatorParamsUpdate(state, {
        plusOfferTitle: 'Özel VIP Plus Paket',
        offerNamingPreset: 'custom',
      });

      expect(state.baseOfferTitle).toBe('Özel Mimari Baz Paket');
      expect(state.plusOfferTitle).toBe('Özel VIP Plus Paket');
      expect(state.offerNamingPreset).toBe('custom');
    });

    it('Teklif rapor kartları Tümünü Kaldır / Tümünü Seç ve enflasyon metni sıfırlama atomik olarak tüm alanları günceller', () => {
      const cardKeys = [
        'showProposalHeader',
        'showVisionCards',
        'showTechnicalSummary',
        'showQualityStandards',
        'showInnovativeOptions',
        'showDualOfferMatrix',
        'showFinancialSummary',
        'showPaymentTimeline',
        'showInflationGuaranteeNotice',
        'showLegalTaahhut',
        'showContractorSignature',
      ] as const;

      let state = createSampleProject({
        customInflationNoticeTitle: 'Özel Başlık',
        customInflationNoticeText: 'Özel Açıklama',
      });

      // Tümünü Kaldır
      const disablePatch: Partial<ProjectParams> = {};
      cardKeys.forEach((k) => {
        (disablePatch as Record<string, boolean>)[k] = false;
      });
      state = applyCalculatorParamsUpdate(state, disablePatch);
      cardKeys.forEach((k) => {
        expect(state[k]).toBe(false);
      });

      // Tümünü Seç
      const enablePatch: Partial<ProjectParams> = {};
      cardKeys.forEach((k) => {
        (enablePatch as Record<string, boolean>)[k] = true;
      });
      state = applyCalculatorParamsUpdate(state, enablePatch);
      cardKeys.forEach((k) => {
        expect(state[k]).toBe(true);
      });

      // Enflasyon güvence notunu varsayılana sıfırla
      state = applyCalculatorParamsUpdate(state, {
        customInflationNoticeTitle: undefined,
        customInflationNoticeText: undefined,
      });
      expect(state.customInflationNoticeTitle).toBeUndefined();
      expect(state.customInflationNoticeText).toBeUndefined();
    });
  });

  describe('K-2: Şantiye Verilerinin Projeler Arasında İzolasyonu', () => {
    const storageMap = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => (storageMap.has(key) ? storageMap.get(key)! : null),
      setItem: (key: string, val: string) => {
        storageMap.set(key, val);
      },
      clear: () => storageMap.clear(),
    };

    beforeEach(() => {
      storageMap.clear();
      Object.defineProperty(globalThis, 'localStorage', {
        value: mockStorage,
        configurable: true,
        writable: true,
      });
    });

    it('Proje değişiminde activeLoadedKey kilidi yeni proje yüklenmeden eski projenin verisinin yeni anahtara yazılmasını engeller', () => {
      const projAKeys = resolveProjectProgressKeys({
        projectAddress: 'Cerrahpaşa Mah. 100 Ada 1 Parsel',
        projectName: 'Proje A',
      });
      const projBKeys = resolveProjectProgressKeys({
        projectAddress: 'Kocamustafapaşa Mah. 200 Ada 2 Parsel',
        projectName: 'Proje B',
      });

      const keyA = `ab_yapi_progress_${projAKeys.primaryKey}`;
      const keyB = `ab_yapi_progress_${projBKeys.primaryKey}`;

      expect(keyA).not.toBe(keyB);

      // Proje A için ilerlemiş şantiye verisi ve özel tarihler kaydet
      localStorage.setItem(`${keyA}_stages`, JSON.stringify([{ id: 'stage_1', progressPercent: 95 }]));
      localStorage.setItem(`${keyA}_logs`, JSON.stringify([{ id: 'log_a', title: 'Proje A Raporu' }]));
      localStorage.setItem(`${keyA}_subcontractors`, JSON.stringify([{ id: 'sub_a', name: 'A Taşeron' }]));
      localStorage.setItem(`${keyA}_contract_date`, '2026-01-15');
      localStorage.setItem(`${keyA}_target_date`, '2027-03-15');

      // Proje B için kendi başlangıç aşamaları var ancak kayıtlı tarihi yok
      localStorage.setItem(`${keyB}_stages`, JSON.stringify([{ id: 'stage_1', progressPercent: 10 }]));

      // Proje A'dan Proje B'ye geçiş anında (henüz yükleme tamamlanmadan: activeLoadedKey === keyA, safeProjectKey === keyB)
      const activeLoadedKeyDuringSwitch: string = keyA;
      const nextSafeProjectKey: string = keyB;
      const shouldWriteDuringSwitch = activeLoadedKeyDuringSwitch === nextSafeProjectKey;

      expect(shouldWriteDuringSwitch).toBe(false);

      // Proje B verileri okunduğunda A'nın verileri B'ye karışmamış olmalı
      const loadedBStages = JSON.parse(getLocalProgressItemByKeys(projBKeys.candidateKeys, 'stages')!);
      expect(loadedBStages).toEqual([{ id: 'stage_1', progressPercent: 10 }]);
      expect(getLocalProgressItemByKeys(projBKeys.candidateKeys, 'logs')).toBeNull();

      // Proje B'de kayıtlı tarih olmadığında varsayılan tarihler kullanılmalı (Proje A'nın tarihleri taşınmamalı)
      const defaultStart = '2026-11-22';
      const defaultEnd = '2028-01-16';
      const bContractDate =
        getLocalProgressItemByKeys(projBKeys.candidateKeys, 'contract_date') || defaultStart;
      const bTargetDate =
        getLocalProgressItemByKeys(projBKeys.candidateKeys, 'target_date') || defaultEnd;

      expect(bContractDate).toBe(defaultStart);
      expect(bTargetDate).toBe(defaultEnd);
    });
  });

  describe('K-3: Teklif ve Şantiye Durum Senkronizasyonu (isOfferAccepted <-> proposalStatus)', () => {
    it('accepted, contracted ve active_site durumlarının tümünü onaylı kabul eder', () => {
      expect(
        resolveEffectiveOfferAccepted({ isOfferAccepted: false, proposalStatus: 'accepted' })
      ).toBe(true);
      expect(
        resolveEffectiveOfferAccepted({ isOfferAccepted: false, proposalStatus: 'contracted' })
      ).toBe(true);
      expect(
        resolveEffectiveOfferAccepted({ isOfferAccepted: false, proposalStatus: 'active_site' })
      ).toBe(true);
      expect(
        resolveEffectiveOfferAccepted({ isOfferAccepted: false, proposalStatus: 'presented' })
      ).toBe(false);
      expect(
        resolveEffectiveOfferAccepted({ isOfferAccepted: true, proposalStatus: 'draft' })
      ).toBe(true);
      expect(
        resolveEffectiveProposalStatus({ isOfferAccepted: true, proposalStatus: 'draft' })
      ).toBe('accepted');
    });

    it('Şantiyeden teklif onaylandığında ve tekrar değerlendirmeye alındığında statusHistory geçmişini silmeden korur', () => {
      let state = createSampleProject({
        proposalStatus: 'draft',
        isOfferAccepted: false,
      });

      // 1) Teklif 'presented' durumuna geçsin
      const presentedPatch = buildProposalStatusChangePatch(state, 'presented', {
        companyName: 'AB YAPI',
        note: 'Müşteriye sunuldu',
      });
      state = applyCalculatorParamsUpdate(state, presentedPatch);
      expect(state.proposalStatus).toBe('presented');
      expect(state.isOfferAccepted).toBe(false);
      expect(state.offerMeta?.statusHistory).toHaveLength(1);

      // 2) Şantiye ekranından "Teklif Kabul Edildi" olarak işaretlensin
      const acceptPatch = buildOfferAcceptanceTransitionPatch(state, true, {
        companyName: 'AB YAPI',
      });
      state = applyCalculatorParamsUpdate(state, acceptPatch);
      expect(state.isOfferAccepted).toBe(true);
      expect(state.proposalStatus).toBe('accepted');
      expect(state.offerMeta?.statusHistory).toHaveLength(2);
      expect(state.offerMeta?.statusHistory?.[1].fromStatus).toBe('presented');
      expect(state.offerMeta?.statusHistory?.[1].toStatus).toBe('accepted');

      // 3) Şantiye ekranından tekrar "Değerlendirmede" durumuna alınsın (geçmişteki 'presented' durumuna döner ve geçmiş korunur)
      const revertPatch = buildOfferAcceptanceTransitionPatch(state, false, {
        companyName: 'AB YAPI',
      });
      state = applyCalculatorParamsUpdate(state, revertPatch);
      expect(state.isOfferAccepted).toBe(false);
      expect(state.proposalStatus).toBe('presented');
      expect(state.offerMeta?.statusHistory).toHaveLength(3);
      expect(state.offerMeta?.statusHistory?.[0].toStatus).toBe('presented');
      expect(state.offerMeta?.statusHistory?.[1].toStatus).toBe('accepted');
      expect(state.offerMeta?.statusHistory?.[2].toStatus).toBe('presented');
    });
  });

  describe('K-4: 3D Model ve Hesaplama Arasında Müteahhit Dairesi (contractorFlatIds <-> isContractorShare) Senkronizasyonu', () => {
    it('updateBuildingModelParams üzerinden contractorFlatIds değiştiğinde flats[].isContractorShare, malik bilgileri ve özel daire m² alanları korunarak güncellenir', () => {
      let state = createSampleProject({
        floorCount: 4,
        flatsPerFloor: 2, // 8 bağımsız bölüm
      });

      // Başlangıçta 1. ve 2. daire maliklere özel m² ve isimle atanmış, 7. ve 8. daire müteahhit payı olsun
      const customFlats = state.flats.map((f) => {
        if (f.id === 1) {
          return {
            ...f,
            name: 'Ahmet Yılmaz',
            ownerId: 'owner_1',
            area: 112,
            isContractorShare: false,
          };
        }
        if (f.id === 7 || f.id === 8) {
          return {
            ...f,
            isContractorShare: true,
          };
        }
        return {
          ...f,
          isContractorShare: false,
        };
      });

      state = applyCalculatorParamsUpdate(state, {
        flats: customFlats,
        contractorFlatIds: [7, 8],
      });

      // Şimdi 4. Aşama (3D Model) üzerinden müteahhit daireleri [5, 6] olarak değiştirilsin ve geçersiz [0, -3, 99, 5] kimlikleri gönderilsin
      const after3DUpdate = applyBuildingModelUpdateToProjectParams(state, {
        contractorFlatIds: [5, 6, 0, -3, 99, 5],
      });

      // 1) Geçersiz ve mükerrer kimlikler elenmiş olmalı
      expect(after3DUpdate.contractorFlatIds).toEqual([5, 6]);

      // 2) flats[].isContractorShare bayrakları [5, 6] ile birebir eşleşmeli (eski 7 ve 8 false olmalı)
      const contractorFlagIds = after3DUpdate.flats
        .filter((f) => f.isContractorShare)
        .map((f) => f.id);
      expect(contractorFlagIds).toEqual([5, 6]);

      // 3) Malik adı, ownerId ve özel daire alanı (112 m²) korunmalı
      const flat1 = after3DUpdate.flats.find((f) => f.id === 1)!;
      expect(flat1.name).toBe('Ahmet Yılmaz');
      expect(flat1.ownerId).toBe('owner_1');
      expect(flat1.area).toBe(112);

      // 4) calculatorEngine sonuçlarında (results.flatResults) yeni müteahhit daireleri [5, 6] olarak görünmeli
      const calcResults = calculateProject(after3DUpdate);
      const calcContractorIds = calcResults.flatResults
        .filter((f) => f.isContractorShare)
        .map((f) => f.id);
      expect(calcContractorIds).toEqual([5, 6]);
    });

    it('sanitizeContractorFlatIds geçersiz, negatif, sınır dışı ve tekrarlı kimlikleri filtreler', () => {
      expect(sanitizeContractorFlatIds([3, 1, 3, 0, -2, 11, 10, NaN], 10)).toEqual([3, 1, 10]);
      expect(sanitizeContractorFlatIds(undefined, 10)).toEqual([]);
    });
  });
});

describe('FAZ 3 / UYGULAMA 2A: Yüksek Öncelikli Veri Tutarlılığı Regresyon Testleri (Y-1..Y-4)', () => {
  describe('Y-1: Banyo Nem Fanı Maliyet Kaleminin Metraj ve Sistem Toplamıyla Tutarlılığı', () => {
    it('hasBathroomHumidityFan açıkken bathroomHumidityFanCost tam olarak bir kez eklenir ve konfor sistemleri toplamı motorla eşleşir', () => {
      const paramsWithFan = createSampleProject({
        hasBathroomHumidityFan: true,
        hasUnderfloorHeating: true,
        hasThermostaticShowerMixer: true,
        hasLinearShowerDrain: true,
        hasTouchlessKitchenFaucet: true,
        hasSmartDoorLock: true,
        hasPorcelainCountertop: true,
        hasWaterFiltration: true,
        hasGenerator: true,
        hasAcOption: true,
      });

      const resultsWithFan = calculateProject(paramsWithFan);
      expect(resultsWithFan.bathroomHumidityFanCost).toBeGreaterThan(0);

      const itemsWithFan = buildComfortSystemTakeoffItems(
        paramsWithFan,
        resultsWithFan,
        paramsWithFan.flatCount
      );

      const fanItems = itemsWithFan.filter((item) => item.id === 't9b');
      expect(fanItems).toHaveLength(1);
      expect(fanItems[0].total).toBe(resultsWithFan.bathroomHumidityFanCost);
      expect(fanItems[0].category).toBe('tesisat');

      // Tesisat konfor kalemleri toplamı (t5..t12 + t9b) motorun hesapladığı konfor tesisat toplamına eşit olmalı
      const tesisatComfortSum = itemsWithFan
        .filter((item) => item.category === 'tesisat')
        .reduce((acc, item) => acc + item.total, 0);

      const expectedMotorComfortSystemsSum =
        (resultsWithFan.underfloorHeatingCost || 0) +
        (resultsWithFan.waterFiltrationCost || 0) +
        (resultsWithFan.acCostTotal || 0) +
        (resultsWithFan.thermostaticMixerCost || 0) +
        (resultsWithFan.linearDrainCost || 0) +
        (resultsWithFan.bathroomHumidityFanCost || 0) +
        (resultsWithFan.touchlessKitchenFaucetCost || 0) +
        (resultsWithFan.smartDoorLockCost || 0) +
        (resultsWithFan.generatorCost || 0);

      expect(tesisatComfortSum).toBe(expectedMotorComfortSystemsSum);

      // hasBathroomHumidityFan kapalıyken t9b listeye eklenmemeli
      const paramsWithoutFan = applyCalculatorParamsUpdate(paramsWithFan, {
        hasBathroomHumidityFan: false,
      });
      const resultsWithoutFan = calculateProject(paramsWithoutFan);
      const itemsWithoutFan = buildComfortSystemTakeoffItems(
        paramsWithoutFan,
        resultsWithoutFan,
        paramsWithoutFan.flatCount
      );
      expect(itemsWithoutFan.find((item) => item.id === 't9b')).toBeUndefined();
    });
  });

  describe('Y-2: On Konfor Özelliğinin ve Bodrum Birim Etiketlerinin Teknik Şartname Tutarlılığı', () => {
    it('10 konfor özelliğinin tamamı tek ortak kaynaktan yönetilir ve yalnızca seçili olanlar (bathroomHumidityFan dahil) döner', () => {
      const params = createSampleProject({
        hasUnderfloorHeating: true,
        hasWaterFiltration: false,
        hasAcOption: false,
        hasThermostaticShowerMixer: false,
        hasLinearShowerDrain: true,
        hasBathroomHumidityFan: true,
        hasTouchlessKitchenFaucet: false,
        hasSmartDoorLock: true,
        hasGenerator: false,
        hasPorcelainCountertop: true,
      });
      const results = calculateProject(params);

      const allTen = getSpecificationComfortFeatures(params, results);
      expect(allTen).toHaveLength(10);

      const selected = getSelectedSpecificationComfortFeatures(params, results);
      expect(selected.map((f) => f.key)).toEqual([
        'underfloorHeating',
        'linearShowerDrain',
        'bathroomHumidityFan',
        'smartDoorLock',
        'porcelainCountertop',
      ]);

      const fanFeature = selected.find((f) => f.key === 'bathroomHumidityFan')!;
      expect(fanFeature.title).toContain('Banyo Nem');
      expect(fanFeature.selected).toBe(true);
    });

    it('formatSpecificationUnitLabels bodrum dükkânı ve bodrum dairesi etiketlerini ekran ve yazdırma için doğru üretir', () => {
      const basementShopLabels = formatSpecificationUnitLabels(
        { id: 1, floorNumber: -1, flatType: 'basement_shop' },
        2
      );
      expect(basementShopLabels.floorText).toBe('Bodrum Kat');
      expect(basementShopLabels.unitTitle).toContain('Bodrum İşyeri');
      expect(basementShopLabels.unitTypeBadge).toBe('Bodrum İşyeri');

      const basementFlatLabels = formatSpecificationUnitLabels(
        { id: 2, floorNumber: -1, flatType: 'basement_flat' },
        2
      );
      expect(basementFlatLabels.floorText).toBe('Bodrum Kat');
      expect(basementFlatLabels.unitTitle).toContain('Bodrum Daire');
      expect(basementFlatLabels.unitTypeBadge).toBe('Bodrum Dairesi');
    });
  });

  describe('Y-3: 3D Teklif Görselinin Projeye Özel Olması ve İzolasyonu', () => {
    const storageMap = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => (storageMap.has(key) ? storageMap.get(key)! : null),
      setItem: (key: string, val: string) => {
        storageMap.set(key, val);
      },
      clear: () => storageMap.clear(),
    };

    beforeEach(() => {
      storageMap.clear();
      Object.defineProperty(globalThis, 'localStorage', {
        value: mockStorage,
        configurable: true,
        writable: true,
      });
    });

    it('Proje A için kaydedilen 3D görsel Proje B açıldığında teklif veya PDF önizlemesine sızmaz', () => {
      const projectA = {
        projectName: 'Proje A Konutları',
        projectAddress: 'Cerrahpaşa Mah. 101 Ada 5 Parsel',
      };
      const projectB = {
        projectName: 'Proje B Rezidans',
        projectAddress: 'Kocamustafapaşa Mah. 202 Ada 9 Parsel',
      };

      saveProjectScopedOffer3DPreview({
        url: 'data:image/jpeg;base64,PROJE_A_3D',
        caption: 'Proje A 3D Perspektif',
        ...projectA,
      });

      // Proje A kendi 3D görselini okuyabilmeli
      const loadedForA = loadProjectScopedOffer3DPreview(projectA);
      expect(loadedForA).not.toBeNull();
      expect(loadedForA?.url).toBe('data:image/jpeg;base64,PROJE_A_3D');

      // Proje B açıldığında Proje A'nın 3D görseli kesinlikle yüklenmemeli
      const loadedForB = loadProjectScopedOffer3DPreview(projectB);
      expect(loadedForB).toBeNull();

      // Proje B kendi görselini kaydettiğinde Proje A'nın görseli de kaybolmamalı
      saveProjectScopedOffer3DPreview({
        url: 'data:image/jpeg;base64,PROJE_B_3D',
        caption: 'Proje B 3D Perspektif',
        ...projectB,
      });
      expect(loadProjectScopedOffer3DPreview(projectB)?.url).toBe(
        'data:image/jpeg;base64,PROJE_B_3D'
      );
      expect(loadProjectScopedOffer3DPreview(projectA)?.url).toBe(
        'data:image/jpeg;base64,PROJE_A_3D'
      );
    });

    it('Kimliği doğrulanamayan veya başka projeye ait eski format (legacy) kayıtları reddeder, yalnızca adres eşleşirse kabul eder', () => {
      const activeProject = {
        projectName: 'Fatih Palas',
        projectAddress: 'Haseki Sultan Mah. 500 Ada 12 Parsel',
      };

      // 1) Proje kimliği olmayan eski kayıt -> reddedilmeli
      localStorage.setItem(
        OFFER_3D_PREVIEW_GLOBAL_STORAGE_KEY,
        JSON.stringify({
          url: 'data:image/jpeg;base64,UNKNOWN_LEGACY',
          caption: '3D Model',
        })
      );
      expect(loadProjectScopedOffer3DPreview(activeProject)).toBeNull();

      // 2) Başka projeye ait eski kayıt -> reddedilmeli
      localStorage.setItem(
        OFFER_3D_PREVIEW_GLOBAL_STORAGE_KEY,
        JSON.stringify({
          url: 'data:image/jpeg;base64,OTHER_LEGACY',
          caption: '3D Model',
          projectAddress: 'Fındıkzade Mah. 999 Ada 1 Parsel',
        })
      );
      expect(loadProjectScopedOffer3DPreview(activeProject)).toBeNull();

      // 3) Aktif projeyle adres eşleşmesi olan eski kayıt -> kabul edilmeli
      localStorage.setItem(
        OFFER_3D_PREVIEW_GLOBAL_STORAGE_KEY,
        JSON.stringify({
          url: 'data:image/jpeg;base64,MATCHING_LEGACY',
          caption: '3D Model',
          projectAddress: 'Haseki Sultan Mah. 500 Ada 12 Parsel',
        })
      );
      expect(loadProjectScopedOffer3DPreview(activeProject)?.url).toBe(
        'data:image/jpeg;base64,MATCHING_LEGACY'
      );
    });
  });

  describe('Y-4: Mimari Parametrelerin (mansardFlatCount, roofAtticType, shopArea) Çift Yönlü Senkronizasyonu', () => {
    it('Aşama 3 <-> Aşama 4 arasında mansardFlatCount, roofType/roofAtticType ve shopArea kayıpsız senkronize olur', () => {
      // 1) Aşama 3'te mansard çatı, 3 mansard dairesi ve 135 m² dükkan alanı seçilsin
      let projectState = createSampleProject({
        hasGroundFloorShop: true,
        shopCount: 2,
        shopArea: 135,
        roofType: 'mansard',
        mansardFlatCount: 3,
      });

      expect(projectState.roofType).toBe('mansard');
      expect(projectState.roofAtticType).toBe('independent');
      expect(projectState.mansardFlatCount).toBe(3);
      expect(projectState.shopArea).toBe(135);

      const mansardUnits = projectState.flats.filter((f) => f.flatType === 'mansard');
      expect(mansardUnits).toHaveLength(3);

      // 2) ProjectParams -> BuildingModelParams senkronizasyonu
      let modelState = syncProjectParamsToBuildingModel(DEFAULT_BUILDING_PARAMS, projectState);
      expect(modelState.roofType).toBe('mansard');
      expect(modelState.mansardFlatCount).toBe(3);
      expect(modelState.shopArea).toBe(135);

      // 3) Aşama 4 (3D Model) üzerinden mansardFlatCount=4 ve shopArea=160 olarak güncellensin
      projectState = applyBuildingModelUpdateToProjectParams(projectState, {
        mansardFlatCount: 4,
        shopArea: 160,
      });
      expect(projectState.mansardFlatCount).toBe(4);
      expect(projectState.shopArea).toBe(160);
      expect(projectState.flats.filter((f) => f.flatType === 'mansard')).toHaveLength(4);

      // 4) Aşama 3'te roofAtticType='duplex_unified' seçildiğinde roofType otomatik 'duplex' olmalı ve 3D modele yansımalı
      projectState = applyCalculatorParamsUpdate(projectState, {
        roofAtticType: 'duplex_unified',
      });
      expect(projectState.roofType).toBe('duplex');
      expect(projectState.roofAtticType).toBe('duplex_unified');

      modelState = syncProjectParamsToBuildingModel(modelState, projectState);
      expect(modelState.roofType).toBe('duplex');
    });
  });
});

describe('FAZ 3 / UYGULAMA 2B: Bağımsız Denetim Tutarsızlık Düzeltmeleri Regresyon Testleri', () => {
  describe('2B-1: Dükkan Mutfak/Kapı (i5/i6) ve Ortak Kategori (manualEqualExtraCost, inflationBufferAmount) Maliyet Tutarlılığı', () => {
    it('Dükkansız ve dükkanlı projelerde i5 (mutfak) ve i6 (kapı) kalemleri motorun residential/shop ağırlıklarıyla (%20 mutfak, %40 kapı) birebir eşleşir ve birimleri karıştırmaz', () => {
      // 1) Dükkansız proje: 10 konut dairesi
      const noShopParams = createSampleProject({
        floorCount: 5,
        flatsPerFloor: 2,
        hasGroundFloorShop: false,
        priceKitchen: 135000,
        priceDoors: 85000,
        costMultiplier: 1.0,
      });
      const noShopResults = calculateProject(noShopParams);
      const noShopItems = buildKitchenAndDoorTakeoffItems(
        noShopParams,
        noShopResults,
        noShopParams.flatCount,
        1.0
      );

      expect(noShopItems).toHaveLength(2);
      expect(noShopItems.find((i) => i.id === 'i5')?.quantity).toBe(10);
      expect(noShopItems.find((i) => i.id === 'i5')?.unit).toBe('Daire');
      expect(noShopItems.find((i) => i.id === 'i5')?.total).toBe(10 * 135000);
      expect(noShopItems.find((i) => i.id === 'i6')?.quantity).toBe(10);
      expect(noShopItems.find((i) => i.id === 'i6')?.unit).toBe('Daire');
      expect(noShopItems.find((i) => i.id === 'i6')?.total).toBe(10 * 85000);

      // 2) Zemin katta 2 ticari dükkan + üst katlarda 8 konut dairesi olan proje
      const withShopParams = createSampleProject({
        floorCount: 5,
        flatsPerFloor: 2,
        hasGroundFloorShop: true,
        shopCount: 2,
        priceKitchen: 135000,
        priceDoors: 85000,
        costMultiplier: 1.0,
      });
      const withShopResults = calculateProject(withShopParams);
      expect(withShopResults.residentialUnitsCount).toBe(8);
      expect(withShopResults.shopUnitsCount).toBe(2);

      const withShopItems = buildKitchenAndDoorTakeoffItems(
        withShopParams,
        withShopResults,
        withShopParams.flatCount,
        1.0
      );

      const resKitchen = withShopItems.find((i) => i.id === 'i5')!;
      const shopKitchen = withShopItems.find((i) => i.id === 'i5_shop')!;
      const resDoors = withShopItems.find((i) => i.id === 'i6')!;
      const shopDoors = withShopItems.find((i) => i.id === 'i6_shop')!;

      // Konut ve dükkan miktarları ayrı kalemlerde ve ayrı birimlerde ('Daire' vs 'Dükkan') tutulmalı
      expect(resKitchen.unit).toBe('Daire');
      expect(resKitchen.quantity).toBe(8);
      expect(resKitchen.unitPrice).toBe(135000);
      expect(resKitchen.total).toBe(8 * 135000);

      expect(shopKitchen.unit).toBe('Dükkan');
      expect(shopKitchen.quantity).toBe(2);
      expect(shopKitchen.unitPrice).toBe(Math.round(135000 * 0.2)); // %20 = 27.000
      expect(shopKitchen.total).toBe(2 * 27000);

      expect(resDoors.unit).toBe('Daire');
      expect(resDoors.quantity).toBe(8);
      expect(resDoors.unitPrice).toBe(85000);
      expect(resDoors.total).toBe(8 * 85000);

      expect(shopDoors.unit).toBe('Dükkan');
      expect(shopDoors.quantity).toBe(2);
      expect(shopDoors.unitPrice).toBe(Math.round(85000 * 0.4)); // %40 = 34.000
      expect(shopDoors.total).toBe(2 * 34000);

      // İnce inşaat toplamının motorun finishingTotalCost değeriyle birebir eşleştiğini doğrula
      const totalArea = withShopResults.totalArea;
      const pvcM2 = Math.round(totalArea * 0.18 * 10) / 10;
      const paintPlasterM2 = Math.round(totalArea * 2.8 * 10) / 10;
      const allInceTotal =
        withShopParams.flatCount * (withShopParams.pricePlumbing ?? 75000) +
        withShopParams.flatCount * (withShopParams.priceElectric ?? 60000) +
        pvcM2 * (withShopParams.pricePvc ?? 4800) +
        totalArea * (withShopParams.priceTiles ?? 850) +
        paintPlasterM2 * (withShopParams.pricePaintPlaster ?? 520) +
        withShopItems.reduce((sum, i) => sum + i.total, 0);

      expect(Math.round(allInceTotal)).toBe(withShopResults.finishingTotalCost);
    });

    it('manualEqualExtraCost ve inflationBufferAmount açık/kapalıyken commonCost ve totalSum çift sayım olmadan motorla tutarlıdır', () => {
      // 1) İkisi de kapalıyken
      const baseParams = createSampleProject({
        manualEqualExtraCost: 0,
        hasInflationBuffer: false,
      });
      const baseResults = calculateProject(baseParams);
      const baseCommonItems = buildCommonCategoryTakeoffItems(baseParams, baseResults);
      expect(baseCommonItems).toHaveLength(0);
      const baseTotals = computeTakeoffCategoryTotals([
        {
          id: 'k_all',
          category: 'kaba',
          name: 'Kaba',
          unit: 'Set',
          quantity: 1,
          unitPrice: baseResults.kabaTotalCost,
          total: baseResults.kabaTotalCost,
          laborShare: 30,
        },
        {
          id: 'i_all',
          category: 'ince',
          name: 'İnce',
          unit: 'Set',
          quantity: 1,
          unitPrice: baseResults.finishingTotalCost,
          total: baseResults.finishingTotalCost,
          laborShare: 40,
        },
        {
          id: 't_all',
          category: 'tesisat',
          name: 'Tesisat',
          unit: 'Set',
          quantity: 1,
          unitPrice: baseResults.systemsCost,
          total: baseResults.systemsCost,
          laborShare: 20,
        },
        {
          id: 'r_all',
          category: 'resmi',
          name: 'Resmi',
          unit: 'Set',
          quantity: 1,
          unitPrice: baseResults.officialCost + baseResults.sgkSalesCost,
          total: baseResults.officialCost + baseResults.sgkSalesCost,
          laborShare: 40,
        },
        ...baseCommonItems,
      ]);

      expect(baseTotals.commonCost).toBe(0);
      expect(baseTotals.totalSum).toBe(baseResults.subTotalCost);

      // 2) Her ikisi de açıkken (manualEqualExtraCost = 400.000 TL, hasInflationBuffer = true %15)
      const activeParams = createSampleProject({
        manualEqualExtraCost: 400000,
        manualEqualExtraCostLabel: 'Belediye Trafo Katkı Payı',
        hasInflationBuffer: true,
        inflationBufferRate: 15,
      });
      const activeResults = calculateProject(activeParams);
      expect(activeResults.inflationBufferAmount).toBeGreaterThan(0);

      const activeCommonItems = buildCommonCategoryTakeoffItems(activeParams, activeResults);
      expect(activeCommonItems).toHaveLength(2);

      const activeTotals = computeTakeoffCategoryTotals([
        {
          id: 'k_all',
          category: 'kaba',
          name: 'Kaba',
          unit: 'Set',
          quantity: 1,
          unitPrice: activeResults.kabaTotalCost,
          total: activeResults.kabaTotalCost,
          laborShare: 30,
        },
        {
          id: 'i_all',
          category: 'ince',
          name: 'İnce',
          unit: 'Set',
          quantity: 1,
          unitPrice: activeResults.finishingTotalCost,
          total: activeResults.finishingTotalCost,
          laborShare: 40,
        },
        {
          id: 't_all',
          category: 'tesisat',
          name: 'Tesisat',
          unit: 'Set',
          quantity: 1,
          unitPrice: activeResults.systemsCost,
          total: activeResults.systemsCost,
          laborShare: 20,
        },
        {
          id: 'r_all',
          category: 'resmi',
          name: 'Resmi',
          unit: 'Set',
          quantity: 1,
          unitPrice: activeResults.officialCost + activeResults.sgkSalesCost,
          total: activeResults.officialCost + activeResults.sgkSalesCost,
          laborShare: 40,
        },
        ...activeCommonItems,
      ]);

      expect(activeTotals.commonCost).toBe(400000 + (activeResults.inflationBufferAmount || 0));
      expect(activeTotals.commonLabor).toBe((activeResults.inflationBufferAmount || 0) * 0.5);
      // subTotalCost zaten inflationBufferAmount içerir; manualEqualExtraCost eklendiğinde totalSum ile birebir eşleşir
      expect(activeTotals.totalSum).toBe(activeResults.subTotalCost + 400000);
    });
  });

  describe('2B-2: Teknik Şartname Boş Konfor Bilgi Notu ve Bodrum Sözel Özetleri', () => {
    it('Hiçbir konfor özelliği seçilmediğinde boş liste döner ve standart bilgi mesajı sabiti tanımlıdır', () => {
      const params = createSampleProject({
        hasUnderfloorHeating: false,
        hasWaterFiltration: false,
        hasAcOption: false,
        hasThermostaticShowerMixer: false,
        hasLinearShowerDrain: false,
        hasBathroomHumidityFan: false,
        hasTouchlessKitchenFaucet: false,
        hasSmartDoorLock: false,
        hasGenerator: false,
        hasPorcelainCountertop: false,
      });
      const selected = getSelectedSpecificationComfortFeatures(params);
      expect(selected).toHaveLength(0);
      expect(SPECIFICATION_EMPTY_COMFORT_MESSAGE).toBe(
        'İlave opsiyonel konfor donanımı seçilmemiştir; standart teknik şartname donanımları uygulanacaktır.'
      );
    });

    it('basementPurpose === "residential" ve çoklu basementConfig kombinasyonlarında sözel özetlerde "Bodrum Dairesi" ifadesini tutarlı üretir', () => {
      // 1) Tekli basementPurpose === 'residential'
      const resBasement = formatSpecificationBasementSummary({
        basementCount: 1,
        basementPurpose: 'residential',
        basementShopCount: 2,
      });
      expect(resBasement.shortSummary).toContain('2 Adet Bodrum Dairesi');
      expect(resBasement.htmlSummary).toContain('2 Adet Bodrum Dairesi');
      expect(resBasement.detailedSummary).toContain('2 Adet Bodrum Dairesi');

      // 2) Çoklu basementConfig kombinasyonu (Bodrum Dairesi + Ticari İşyeri + Kapalı Otopark)
      const multiBasement = formatSpecificationBasementSummary({
        basementCount: 2,
        basementConfig: [
          { id: 'b1', type: 'residential', count: 1 },
          { id: 'b2', type: 'commercial_shop', count: 2 },
          { id: 'b3', type: 'parking', count: 1 },
        ],
      });
      expect(multiBasement.shortSummary).toContain('2 Kat Bodrum');
      expect(multiBasement.shortSummary).toContain('1 Adet Bodrum Dairesi');
      expect(multiBasement.shortSummary).toContain('2 Adet Ticari İşyeri / Dükkan');
      expect(multiBasement.shortSummary).toContain('Kapalı Otopark');
      expect(multiBasement.detailedSummary).toContain('1 Adet Bodrum Dairesi');
      expect(multiBasement.detailedSummary).toContain('2 Adet Bodrum Kat Ticari İşyeri / Dükkan');
      expect(multiBasement.detailedSummary).toContain('kapalı otopark alanları');
    });
  });

  describe('2B-3: Aynı Adreste Farklı Proje Alternatiflerinin İzolasyonu ve Sonradan Adres Eklenen Projenin 3D Görsel Koruması', () => {
    const storageMap = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => (storageMap.has(key) ? storageMap.get(key)! : null),
      setItem: (key: string, val: string) => {
        storageMap.set(key, val);
      },
      clear: () => storageMap.clear(),
    };

    beforeEach(() => {
      storageMap.clear();
      Object.defineProperty(globalThis, 'localStorage', {
        value: mockStorage,
        configurable: true,
        writable: true,
      });
    });

    it('Aynı arsa adresinde farklı projectName değerine sahip iki proje alternatifinin 3D görselleri birbirine karışmaz', () => {
      const sharedAddress = 'Cerrahpaşa Mah. 1422 Ada 18 Parsel';
      const alternativeA = {
        projectAddress: sharedAddress,
        projectName: 'Alternatif A - 5 Kat Konut',
      };
      const alternativeB = {
        projectAddress: sharedAddress,
        projectName: 'Alternatif B - Zemin Ticari + 4 Kat',
      };

      saveProjectScopedOffer3DPreview({
        url: 'data:image/jpeg;base64,ALT_A_IMAGE',
        caption: 'Alternatif A 3D',
        ...alternativeA,
      });

      // Alternatif A kendi görselini yükler, ancak aynı adresteki Alternatif B bu görseli yüklemez
      expect(loadProjectScopedOffer3DPreview(alternativeA)?.url).toBe(
        'data:image/jpeg;base64,ALT_A_IMAGE'
      );
      expect(loadProjectScopedOffer3DPreview(alternativeB)).toBeNull();

      // Alternatif B de kendi görselini kaydettiğinde her iki alternatif kendi görselini bağımsız korur
      saveProjectScopedOffer3DPreview({
        url: 'data:image/jpeg;base64,ALT_B_IMAGE',
        caption: 'Alternatif B 3D',
        ...alternativeB,
      });

      expect(loadProjectScopedOffer3DPreview(alternativeA)?.url).toBe(
        'data:image/jpeg;base64,ALT_A_IMAGE'
      );
      expect(loadProjectScopedOffer3DPreview(alternativeB)?.url).toBe(
        'data:image/jpeg;base64,ALT_B_IMAGE'
      );
    });

    it('Önce yalnızca projectName ile oluşturulan projeye daha sonra projectAddress eklendiğinde kaydedilmiş 3D görsel korunur', () => {
      const initialNameOnlyProject = {
        projectName: 'Güneş Rezidans',
        projectAddress: '',
      };

      saveProjectScopedOffer3DPreview({
        url: 'data:image/jpeg;base64,GUNES_3D_IMAGE',
        caption: 'Güneş Rezidans 3D',
        ...initialNameOnlyProject,
      });

      expect(loadProjectScopedOffer3DPreview(initialNameOnlyProject)?.url).toBe(
        'data:image/jpeg;base64,GUNES_3D_IMAGE'
      );

      // Daha sonra aynı projeye arsa adresi eklensin
      const projectAfterAddressAdded = {
        projectName: 'Güneş Rezidans',
        projectAddress: 'Kocamustafapaşa Mah. 777 Ada 4 Parsel',
      };

      const preservedPreview = loadProjectScopedOffer3DPreview(projectAfterAddressAdded);
      expect(preservedPreview).not.toBeNull();
      expect(preservedPreview?.url).toBe('data:image/jpeg;base64,GUNES_3D_IMAGE');
    });
  });

  describe('2B-4: Çatı Tipi (gable/flat) Geçişlerinde roofAtticType Temizliği ve Eski Proje Yükleme Senkronizasyonu', () => {
    it('mansard veya duplex çatı tipinden gable veya flat tipine geçildiğinde roofAtticType temizlenir ve gable altında roofAtticType atanmaz', () => {
      let state = createSampleProject({
        roofType: 'mansard',
        mansardFlatCount: 3,
      });
      expect(state.roofType).toBe('mansard');
      expect(state.roofAtticType).toBe('independent');

      // gable çatıya geçiş
      state = applyCalculatorParamsUpdate(state, { roofType: 'gable' });
      expect(state.roofType).toBe('gable');
      expect(state.roofAtticType).toBeUndefined();

      // duplex çatıya geçiş
      state = applyCalculatorParamsUpdate(state, { roofType: 'duplex' });
      expect(state.roofType).toBe('duplex');
      expect(state.roofAtticType).toBe('duplex_unified');

      // flat çatıya geçiş
      state = applyCalculatorParamsUpdate(state, { roofType: 'flat' });
      expect(state.roofType).toBe('flat');
      expect(state.roofAtticType).toBeUndefined();
    });

    it('Eski proje yüklemede savedData.buildingModelParams mevcut olsa bile params içindeki mansardFlatCount, roofType ve shopArea 3D modele senkronize edilir', () => {
      const legacySavedParams = applyCalculatorParamsUpdate(DEFAULT_PARAMS, {
        projectName: 'Eski Kayıtlı Proje',
        projectAddress: 'Fatih Mah. 300 Ada 1 Parsel',
        hasGroundFloorShop: true,
        shopCount: 2,
        shopArea: 145,
        roofType: 'mansard',
        mansardFlatCount: 3,
      });

      // Eski kayıttaki buildingModelParams içinde mansardFlatCount ve shopArea eksik, roofType eski 'gable' kalmış olsun
      const staleSavedBuildingModel = {
        ...DEFAULT_BUILDING_PARAMS,
        roofType: 'gable' as const,
        mansardFlatCount: undefined,
        shopArea: undefined,
      };

      const syncedOnLoad = syncProjectParamsToBuildingModel(
        staleSavedBuildingModel,
        legacySavedParams
      );

      expect(syncedOnLoad.roofType).toBe('mansard');
      expect(syncedOnLoad.mansardFlatCount).toBe(3);
      expect(syncedOnLoad.shopArea).toBe(145);
      expect(syncedOnLoad.flatCount).toBe(legacySavedParams.flatCount);
    });
  });

  describe('FAZ 3 / UYGULAMA 3 (Y-5–Y-8) Veri Tutarlılığı Testleri', () => {
    describe('Y-5: Mimari Parametrelerin ve Manuel Daire Verilerinin Korunması', () => {
      it('Yeni bağımsız bölüm eklenirken (kat artışı veya zemin dükkan eklenmesi) mevcut dairelerin manuel alan, arsa payı ve malik verileri korunur', () => {
        let state = createSampleProject({
          floorCount: 3,
          flatsPerFloor: 2,
          hasGroundFloorShop: false,
        });
        expect(state.flats).toHaveLength(6);

        // Kullanıcı 1. ve 2. dairede manuel alan, arsa payı ve malik bilgisi tanımlasın
        const customFlats = state.flats.map((f, idx) =>
          idx === 0
            ? {
                ...f,
                name: 'Ahmet Yılmaz',
                tc: '12345678901',
                ownerId: 'owner-ahmet',
                area: 138,
                landShareNumerator: 1750,
                manualUnitPrice: 31500,
              }
            : idx === 1
            ? {
                ...f,
                name: 'Ayşe Kaya',
                tc: '23456789012',
                ownerId: 'owner-ayse',
                area: 112,
                landShareNumerator: 1420,
              }
            : f
        );
        state = applyCalculatorParamsUpdate(state, { flats: customFlats });

        // Kat sayısı 3 -> 4 yapılarak 2 yeni bağımsız bölüm eklensin
        state = applyCalculatorParamsUpdate(state, { floorCount: 4 });
        expect(state.flats).toHaveLength(8);
        expect(state.flats[0].name).toBe('Ahmet Yılmaz');
        expect(state.flats[0].area).toBe(138);
        expect(state.flats[0].landShareNumerator).toBe(1750);
        expect(state.flats[0].ownerId).toBe('owner-ahmet');
        expect(state.flats[0].manualUnitPrice).toBe(31500);
        expect(state.flats[1].name).toBe('Ayşe Kaya');
        expect(state.flats[1].area).toBe(112);
        expect(state.flats[1].landShareNumerator).toBe(1420);

        // Zemin kata dükkan eklendiğinde de konutların manuel verileri ezilmez
        state = applyCalculatorParamsUpdate(state, {
          hasGroundFloorShop: true,
          shopCount: 1,
        });
        const ahmetFlat = state.flats.find((f) => f.ownerId === 'owner-ahmet');
        const ayseFlat = state.flats.find((f) => f.ownerId === 'owner-ayse');
        expect(ahmetFlat).toBeDefined();
        expect(ahmetFlat?.area).toBe(138);
        expect(ahmetFlat?.landShareNumerator).toBe(1750);
        expect(ayseFlat?.area).toBe(112);
        expect(ayseFlat?.landShareNumerator).toBe(1420);
      });

      it('Kat alanı eşitleme işlemi kullanıcının manuel özelleştirdiği arsa paylarını (landShareNumerator) ezmez', () => {
        let state = createSampleProject({
          floorCount: 3,
          flatsPerFloor: 2,
          baseBuildArea: 200,
        });
        const customFlats = state.flats.map((f, idx) =>
          idx === 0
            ? { ...f, area: 125, landShareNumerator: 2450 } // Manuel özel arsa payı (125*10=1250'den farklı)
            : f
        );
        state = applyCalculatorParamsUpdate(state, { flats: customFlats });

        const equalized = equalizeFloorAreasPreservingManualValues(state, {
          preserveManualAreas: false,
          preserveManualLandShares: true,
        });
        // 1. dairenin alanı kat ortalamasına eşitlenirken manuel arsa payı (2450) korunur
        expect(equalized[0].landShareNumerator).toBe(2450);
      });
    });

    describe('Y-6: KAKS Hesaplaması ve Poligon/Arsa Geometrisi Senkronizasyonu', () => {
      it('polygonDraw modunda poligon noktaları değiştiğinde baseBuildArea ve KAKS/TAKS oranları senkronize güncellenir', () => {
        let state = createSampleProject({
          landArea: 500,
          floorCount: 5,
          footprintInputMode: 'polygonDraw',
          hasCantilever: true,
          cantileverDepth: 1.5,
          cantileverDirection: 'front',
        });

        // 20m x 12m = 240 m² dikdörtgen poligon
        const poly240 = [
          { x: 0, y: 0 },
          { x: 20, y: 0 },
          { x: 20, y: 12 },
          { x: 0, y: 12 },
        ];
        state = applyCalculatorParamsUpdate(state, { polygonPoints: poly240 });
        expect(state.baseBuildArea).toBe(240);

        const calcResults = calculateProject(state);
        const ratios = calculateProjectZoningRatios(state, calcResults);

        // TAKS = 240 / 500 = %48.0
        expect(ratios.baseArea).toBe(240);
        expect(ratios.taksPercent).toBeCloseTo(48, 2);
        // KAKS konsol çıkma dahil gerçek toplam inşaat alanı / arsa alanına eşit olmalı
        expect(ratios.totalConstructionArea).toBeCloseTo(calcResults.totalArea, 2);
        expect(ratios.kaksRatio).toBeCloseTo(calcResults.totalArea / 500, 4);
      });

      it('polygonDraw modunda baseBuildArea güncellendiğinde poligon geometrisi yeni taban alanına ölçeklenir', () => {
        let state = createSampleProject({
          footprintInputMode: 'polygonDraw',
          polygonPoints: [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 10, y: 10 },
            { x: 0, y: 10 },
          ],
          baseBuildArea: 100,
        });

        state = applyCalculatorParamsUpdate(state, { baseBuildArea: 225 });
        expect(state.baseBuildArea).toBe(225);
        expect(calculatePolygonArea(state.polygonPoints!)).toBeCloseTo(225, 1);
      });
    });

    describe('Y-7: Sözleşme Teklif Numarası ve Ek-1 Malik Bilgileri (Benzersiz ID Eşleşmesi)', () => {
      it('Sözleşme belgesinde teklif numarası yer alır, Ek-1 malikleri benzersiz ID ile eşleşir ve eksik ownerId sıra numarasıyla başka maliki çalmaz', () => {
        const state = createSampleProject({
          offerMeta: {
            proposalNumber: 'ABY-2026-8842',
            createdAt: '2026-04-01T10:00:00.000Z',
            validUntil: '2026-04-16T10:00:00.000Z',
            validityDays: 15,
            currentVersion: 1,
            statusHistory: [],
          },
          landowners: [
            {
              id: 'real-owner-1',
              name: 'Mustafa Demir',
              tcOrTaxNo: '44556677880',
              phone: '0532 111 22 33',
              landShareNumerator: 320,
              landShareDenominator: 1000,
            },
            {
              id: 'real-owner-2',
              name: 'Zeynep Çelik',
              tcOrTaxNo: '99887766554',
              phone: '0533 444 55 66',
              landShareNumerator: 280,
              landShareDenominator: 1000,
            },
          ],
        });

        // 1. ve 2. daire benzersiz ownerId ile bağlı, 3. dairede ise geçersiz/eksik ownerId var
        state.flats[0] = {
          ...state.flats[0],
          ownerId: 'real-owner-1',
          name: 'Kat Maliki 1',
          tc: '10000000001',
        };
        state.flats[1] = {
          ...state.flats[1],
          ownerId: 'real-owner-2',
          name: 'Kat Maliki 2',
          tc: '10000000002',
        };
        if (state.flats[2]) {
          state.flats[2] = {
            ...state.flats[2],
            ownerId: 'non-existent-owner-id',
            name: 'Kat Maliki 3',
            tc: '10000000003',
          };
        }

        const results = calculateProject(state);

        expect(resolveContractProposalNumber(state, 'AB YAPI')).toBe('ABY-2026-8842');

        // Farklı sıra numarası (99) verilse bile benzersiz flat.id üzerinden doğru malik bulunur
        const owner1Info = resolveContractAnnexOwnerInfo(results.flatResults[0], state, 99);
        expect(owner1Info.ownerName).toBe('Mustafa Demir');
        expect(owner1Info.ownerTc).toBe('44556677880');
        expect(owner1Info.ownerPhone).toBe('0532 111 22 33');

        const owner2Info = resolveContractAnnexOwnerInfo(results.flatResults[1], state, 0);
        expect(owner2Info.ownerName).toBe('Zeynep Çelik');
        expect(owner2Info.ownerTc).toBe('99887766554');
        expect(owner2Info.ownerPhone).toBe('0533 444 55 66');

        // Geçersiz ownerId'li bölüm sıra numarasıyla başka bir maliki çalmaz
        if (results.flatResults[2]) {
          const orphanInfo = resolveContractAnnexOwnerInfo(results.flatResults[2], state, 0);
          expect(orphanInfo.matchedLandowner).toBeUndefined();
          expect(orphanInfo.ownerName).toBe('Kat Maliki 3');
        }

        const contractModel = buildContractDocumentModel(state, results);
        expect(contractModel.ek1Meta.totalLandShareNumerator).toBe(1000);
        const html = renderContractDocumentHtml(contractModel);
        expect(html).toContain('ABY-2026-8842');
        expect(html).toContain('Mustafa Demir');
        expect(html).toContain('44556677880');
        expect(html).toContain('0532 111 22 33');
        expect(html).toContain('1000/1000');
      });
    });

    describe('Y-8: projectAddress Değiştiğinde Şantiye Kayıtlarının Korunması', () => {
      beforeEach(() => {
        localStorage.clear();
      });

      it('Proje adresi değiştiğinde resolveProjectProgressKeys eski şantiye kayıtlarını kaybettirmez, ancak farklı projeleri birbirinden izole tutar', () => {
        const initialKeys = resolveProjectProgressKeys({
          projectAddress: 'Kadıköy Moda Mah. 10 Ada 2 Parsel',
          projectName: 'Moda Sahil Konakları',
          proposalNumber: 'ABY-2026-9901',
        });

        // İlk adres anahtarına şantiye verisi kaydedilsin
        setLocalProgressItemByKeys(
          initialKeys.primaryKey,
          initialKeys.candidateKeys.slice(1),
          'stages',
          JSON.stringify([{ id: 'stage_1', progressPercent: 85 }])
        );

        // Kullanıcı aynı projenin adresini güncellesin
        const updatedAddressKeys = resolveProjectProgressKeys({
          projectAddress: 'Kadıköy Caferağa Mah. 10 Ada 2 Parsel (Yeni Adres)',
          projectName: 'Moda Sahil Konakları',
          proposalNumber: 'ABY-2026-9901',
        });

        const recoveredStages = getLocalProgressItemByKeys(
          updatedAddressKeys.candidateKeys,
          'stages'
        );
        expect(recoveredStages).not.toBeNull();
        expect(JSON.parse(recoveredStages!)[0].progressPercent).toBe(85);

        // Tamamen farklı bir projeye geçildiğinde eski projenin şantiye verisi karışmaz (K-2 koruması)
        const otherProjectKeys = resolveProjectProgressKeys({
          projectAddress: 'Beşiktaş Levent Mah. 55 Ada 9 Parsel',
          projectName: 'Levent Kule',
          proposalNumber: 'ABY-2026-7700',
        });
        expect(
          getLocalProgressItemByKeys(otherProjectKeys.candidateKeys, 'stages')
        ).toBeNull();
      });
    });
  });
});




describe('optional building features', () => {
  it('keeps a basement when the shop extends below ground', () => {
    for (const shopLocation of ['basement', 'both'] as const) {
      const project = createSampleProject({ hasGroundFloorShop: true, shopLocation, basementCount: 0 });
      expect(project.basementCount).toBe(1);
      expect(applyCalculatorParamsUpdate(project, { basementCount: 0 }).basementCount).toBe(1);
      expect(applyCalculatorParamsUpdate(project, { shopLocation: 'ground', basementCount: 0 }).basementCount).toBe(0);
    }
  });

  it('preserves disabled balcony and elevator values in the model and omits elevator cost', () => {
    const without = createSampleProject({ balconyDepth: 0, elevatorCount: 0 });
    const withElevator = { ...without, elevatorCount: 1 };
    const model = syncProjectParamsToBuildingModel(DEFAULT_BUILDING_PARAMS, without);
    expect(model.balconyDepth).toBe(0);
    expect(model.elevatorCount).toBe(0);
    expect(calculateProject(withElevator).systemsCost).toBeGreaterThan(calculateProject(without).systemsCost);
  });
});

describe('Çok Katlı Bağımsız Bölümler (Zemin + Bodrum Eklentili Dükkan & Çatı Dubleksi) ve 6306 Tek Hibe Kuralı', () => {
  it('Zemin + Bodrum Eklentili Dükkan (shopLocation="both") iki ayrı satır yerine birleşik alanlı TEK bağımsız bölüm üretir', () => {
    const project = createSampleProject({
      floorCount: 5,
      flatsPerFloor: 2,
      hasGroundFloorShop: true,
      shopCount: 1,
      shopLocation: 'both',
      shopArea: 90,
      shopBasementAnnexArea: 70,
      roofType: 'duplex',
    });

    // 1 zemin+bodrum eklentili dükkan + 4 normal kat x 2 daire = toplam 9 bağımsız bölüm (ayrı basement_shop satırı yok)
    expect(project.flats).toHaveLength(9);

    const shopFlats = project.flats.filter((f) => f.flatType === 'shop');
    const separateBasementShops = project.flats.filter((f) => f.flatType === 'basement_shop');
    expect(shopFlats).toHaveLength(1);
    expect(separateBasementShops).toHaveLength(0);

    const combinedShop = shopFlats[0];
    expect(combinedShop.hasBasementAnnex).toBe(true);
    expect(combinedShop.groundFloorArea).toBe(90);
    expect(combinedShop.basementAnnexArea).toBe(70);
    expect(combinedShop.area).toBe(160);
    expect(combinedShop.multiFloorLabel).toContain('Zemin 90 m² + Bodrum Eklenti 70 m²');
    expect(combinedShop.multiFloorLabel).toContain('Tek Bağımsız Bölüm');

    // Çatı dubleksi de en üst kat + çatı piyesi birleşik tek bağımsız bölüm olarak etiketlenir
    const duplexFlats = project.flats.filter((f) => f.flatType === 'duplex');
    expect(duplexFlats.length).toBeGreaterThan(0);
    expect(duplexFlats[0].multiFloorLabel).toContain('Çatı Dubleksi');
  });

  it('Toplam Malik Sayısı (landownerCount) girildiğinde otomatik malik oluşturur, 1:1 veya çoklu bölüm dağıtır ve 6306 (1 Malik = En Fazla 1 Hibe) kuralını uygular', () => {
    // 4 kat, katta 2 daire + zemin katta 1 dükkan (zemin+bodrum eklentili) = 9 bölüm, hepsi malik payı olsun
    let project = createSampleProject({
      projectModel: 'urbanTransformation',
      floorCount: 5,
      flatsPerFloor: 2,
      hasGroundFloorShop: true,
      shopCount: 1,
      shopLocation: 'both',
      shopArea: 95,
      shopBasementAnnexArea: 65,
      contractorFlatIds: [],
      grantAmountPerFlat: 700000,
      creditAmountPerFlat: 700000,
      shopGrantAmountPerFlat: 350000,
      shopCreditAmountPerFlat: 350000,
    });

    // Tüm bölümlerde başlangıçta hibe ve kredi açık olsun, ancak toplam malik sayısı 8 olsun (9 bölüm -> 8 malik, Malik 1 iki bölüm alır)
    const flatsWithSupport = project.flats.map((f) => ({
      ...f,
      isContractorShare: false,
      useGrant: true,
      useCredit: true,
      useTransformationCredit: true,
    }));
    project = applyCalculatorParamsUpdate(project, { flats: flatsWithSupport });
    const synced = syncLandownersAndDistributeFlats(
      { ...project, landownerCount: 8 },
      { forceAutoDistribute: true }
    );
    project = { ...project, ...synced };

    expect(project.landownerCount).toBe(8);
    expect(project.landowners).toHaveLength(8);
    expect(project.ownerDistributionMode).toBe('manual'); // 9 malik bölümü > 8 malik -> çoklu bölüm seçimi aktif

    // Malik 1'e 2 bağımsız bölüm atanmış olmalı (ör. No 1 Dükkan ve No 9 Daire)
    const owner1Id = project.landowners![0].id;
    const owner1Flats = project.flats.filter((f) => f.ownerId === owner1Id);
    expect(owner1Flats).toHaveLength(2);

    // 6306 kuralı gereği Malik 1'in 2 bölümünden SADECE 1 tanesinde useGrant aktif kalmalı
    const owner1GrantFlats = owner1Flats.filter((f) => f.useGrant);
    expect(owner1GrantFlats).toHaveLength(1);

    // calculateProject motoru da aynı malikin ikinci bölümünde usedGrant = 0 ve grantBlockedByOwnerLimit = true üretmeli
    // (state üzerinde her iki bölümde useGrant: true zorlansa bile motor 1 hibeyi aşmamalı)
    const forcedDoubleGrantParams: ProjectParams = {
      ...project,
      flats: project.flats.map((f) =>
        f.ownerId === owner1Id ? { ...f, useGrant: true, useCredit: true } : f
      ),
    };
    const calc = calculateProject(forcedDoubleGrantParams);
    const owner1CalcResults = calc.flatResults.filter((fr) => fr.ownerId === owner1Id);
    expect(owner1CalcResults).toHaveLength(2);

    const grantedUnits = owner1CalcResults.filter((fr) => (fr.usedGrant || 0) > 0);
    const blockedUnits = owner1CalcResults.filter((fr) => fr.grantBlockedByOwnerLimit);
    expect(grantedUnits).toHaveLength(1);
    expect(blockedUnits).toHaveLength(1);
    expect(blockedUnits[0].usedGrant).toBe(0);
    expect(blockedUnits[0].grantUsedOnFlatId).toBe(grantedUnits[0].id);
    // 6306 kuralı: Kredi de bir maliğe en fazla 1 bağımsız bölüm için uygulanır
    expect(blockedUnits[0].usedCredit).toBe(0);
    expect(blockedUnits[0].creditBlockedByOwnerLimit).toBe(true);
    expect(blockedUnits[0].creditUsedOnFlatId).toBe(grantedUnits[0].id);

    // Konsolide malik özetinde Malik 1 için 2 bölüm, tek hibe ve tek kredi doğrulanmalı
    const owner1Summary = calc.ownerConsolidatedSummaries?.find((s) => s.ownerId === owner1Id);
    expect(owner1Summary).toBeDefined();
    expect(owner1Summary?.assignedFlatIds).toHaveLength(2);
    expect(owner1Summary?.usedGrant).toBe(grantedUnits[0].usedGrant);
    expect(owner1Summary?.usedCredit).toBe(grantedUnits[0].usedCredit);

    // Kullanıcı "Hibeyi Bu Bölüme Taşı" (transferOwnerGrantToFlat) dediğinde hibe diğer bölüme geçmeli
    const otherFlatId = blockedUnits[0].id;
    const transferPatch = transferOwnerGrantToFlat(forcedDoubleGrantParams, otherFlatId);
    const transferredProject: ProjectParams = {
      ...forcedDoubleGrantParams,
      ...transferPatch,
    };
    const transferredCalc = calculateProject(transferredProject);
    const newGrantedUnit = transferredCalc.flatResults.find((fr) => fr.id === otherFlatId)!;
    const oldGrantedUnit = transferredCalc.flatResults.find((fr) => fr.id === grantedUnits[0].id)!;
    expect(newGrantedUnit.usedGrant).toBeGreaterThan(0);
    expect(oldGrantedUnit.usedGrant).toBe(0);
    expect(oldGrantedUnit.grantBlockedByOwnerLimit).toBe(true);

    // CustomerOfferPayload gizli maliyet sızıntısı içermemeli ve çok katlı/konsolide verileri taşımalı
    const offerPayload = buildCustomerOfferPayload(transferredProject, transferredCalc);
    expect(findForbiddenCustomerKeys(offerPayload)).toEqual([]);
    const shopRow = offerPayload.sharing.units.find((u) => u.id === 1)!;
    expect(shopRow.unitTypeLabel).toContain('Zemin + Bodrum Eklentili Dükkan');
    expect(shopRow.multiFloorLabel).toContain('Tek Bağımsız Bölüm');
    const owner1OfferRow = offerPayload.sharing.landowners.find((o) => o.id === owner1Id)!;
    expect(owner1OfferRow.assignedUnitCount).toBe(2);
    expect(owner1OfferRow.usedGrantAmount).toBe(newGrantedUnit.usedGrant);
  });

  it('Bağımsız bölüm alanı (ör. 58 m²) doğrudan toplam brüt alanı ifade eder ve Net + Ortak + Balkon toplamı 58 m² olur', () => {
    const project = createSampleProject({
      floorCount: 5,
      flatsPerFloor: 2,
      baseBuildArea: 116,
      hasGroundFloorShop: false,
      flats: [],
    });
    const upperFlat = project.flats.find((f) => (f.floorNumber ?? 1) > 0)!;
    expect(upperFlat.area).toBe(58);

    const calc = calculateProject(project);
    const flatResult = calc.flatResults.find((fr) => fr.id === upperFlat.id)!;

    expect(flatResult.totalGrossArea).toBe(58);
    expect(flatResult.grossArea).toBe(58);
    expect(flatResult.netArea).toBe(46.98);
    expect(flatResult.balconyAreaShare).toBe(4.64);
    expect(flatResult.commonAreaShare).toBe(6.38);
    expect(
      Math.round(
        (flatResult.netArea + flatResult.commonAreaShare + flatResult.balconyAreaShare) * 100
      ) / 100
    ).toBe(flatResult.totalGrossArea);
  });

  it('4. Aşama merkezi malik & arsa payı motoru: Malik 1/2 atanmamış sayılmaz ve malik-bölüm arsa payları çift yönlü senkronize çalışır', () => {
    const baseProject = createSampleProject({
      floorCount: 2,
      flatsPerFloor: 2,
      hasGroundFloorShop: false,
      totalLandShareDenominator: 1000,
      landownerCount: 2,
      flats: [],
    });

    // 1. Malik 1, Malik 2 gibi isimler "Atanmamış" olarak işaretlenmemeli
    expect(isExplicitlyUnassignedFlat({ id: 1, name: 'Malik 1' })).toBe(false);
    expect(isExplicitlyUnassignedFlat({ id: 2, name: '' })).toBe(true);
    expect(isExplicitlyUnassignedFlat({ id: 3, name: 'Atanmamış' })).toBe(true);

    // 2. 2 malik arasında 4 bağımsız bölüm dağıtıldığında malik ve bölüm arsa payları birbirine bağlı hesaplanmalı
    const distributed = syncLandownersAndDistributeFlats(baseProject, { forceAutoDistribute: true });
    const distributedWithShares = distributeCentralLandShares({ ...baseProject, ...distributed }, 'm2');
    const projectWith2Owners: ProjectParams = { ...baseProject, ...distributed, ...distributedWithShares };

    expect(projectWith2Owners.landowners).toHaveLength(2);
    const totalFlatNumerators = projectWith2Owners.flats.reduce(
      (s, f) => s + (f.landShareNumerator || 0),
      0
    );
    expect(totalFlatNumerators).toBe(1000);

    const owner1 = projectWith2Owners.landowners![0];
    const owner1Flats = projectWith2Owners.flats.filter((f) => f.ownerId === owner1.id);
    const owner1FlatNumSum = owner1Flats.reduce((s, f) => s + (f.landShareNumerator || 0), 0);
    expect(owner1.landShareNumerator).toBe(owner1FlatNumSum);

    // 3. Tek bir bağımsız bölümün arsa payı (Pay) değiştirildiğinde bağlı malikin toplam hisse % ve payı otomatik güncellenmeli
    const flatPatch = updateCentralFlatLandShare(projectWith2Owners, owner1Flats[0].id, 300);
    const afterFlatShareChange: ProjectParams = { ...projectWith2Owners, ...flatPatch };
    const updatedOwner1 = afterFlatShareChange.landowners!.find((o) => o.id === owner1.id)!;
    const expectedOwner1Num = afterFlatShareChange.flats
      .filter((f) => f.ownerId === owner1.id)
      .reduce((s, f) => s + (f.landShareNumerator || 0), 0);
    expect(updatedOwner1.landShareNumerator).toBe(expectedOwner1Num);

    // 4. Malikin toplam arsa hisse yüzdesi (%) değiştirildiğinde malikin bağımsız bölümlerinin tapu arsa payları (Pay/Payda) orantılı güncellenmeli
    const ownerPatch = updateCentralOwnerSharePercent(afterFlatShareChange, owner1.id, 60);
    const afterOwnerPctChange: ProjectParams = { ...afterFlatShareChange, ...ownerPatch };
    const owner1AfterPct = afterOwnerPctChange.landowners!.find((o) => o.id === owner1.id)!;
    expect(owner1AfterPct.sharePercent).toBe(60);
    expect(owner1AfterPct.landShareNumerator).toBe(600);
    const owner1FlatsNumAfterPct = afterOwnerPctChange.flats
      .filter((f) => f.ownerId === owner1.id)
      .reduce((s, f) => s + (f.landShareNumerator || 0), 0);
    expect(owner1FlatsNumAfterPct).toBe(600);

    // 5. Birleşik tabloda malik adı veya TC değiştirildiğinde ownerId kopmamalı, malik kaydı ve o malike ait tüm bölümler güncellenmeli
    const namePatch = updateUnifiedOwnerFieldOnFlat(afterOwnerPctChange, owner1Flats[0].id, 'name', 'Ahmet Yılmaz');
    const afterNameUpdate: ProjectParams = { ...afterOwnerPctChange, ...namePatch };
    const renamedOwner1 = afterNameUpdate.landowners!.find((o) => o.id === owner1.id)!;
    expect(renamedOwner1.name).toBe('Ahmet Yılmaz');
    const allOwner1Flats = afterNameUpdate.flats.filter((f) => f.ownerId === owner1.id);
    expect(allOwner1Flats.length).toBeGreaterThan(1);
    expect(allOwner1Flats.every((f) => f.name === 'Ahmet Yılmaz')).toBe(true);

    // 6. Eşit ve m² bazlı merkezi arsa payı dağıtımı hem malikleri hem bölümleri senkronize etmeli
    const equalPatch = distributeCentralLandShares(afterNameUpdate, 'equal');
    const afterEqual: ProjectParams = { ...afterNameUpdate, ...equalPatch };
    expect(afterEqual.flats.reduce((s, f) => s + (f.landShareNumerator || 0), 0)).toBe(1000);
    expect(
      Math.round(afterEqual.landowners!.reduce((s, o) => s + (o.sharePercent || 0), 0))
    ).toBe(100);

    const syncCheck = ensureUnifiedOwnersAndFlatsSync(afterEqual);
    expect(syncCheck.landowners).toHaveLength(2);
    expect(syncCheck.landownerCount).toBe(2);
  });
});

describe('Bölüm Tipi (flatType) Açılır Menü Tutarlılığı ve Regresyon Koruması', () => {
  it('applyCalculatorParamsUpdate ile bölüm tipi değiştirildiğinde geri dönmez ve diğer satırların malik/alan/peşinat verileri kaymaz', () => {
    let state = createSampleProject({
      floorCount: 3,
      flatsPerFloor: 2,
      baseBuildArea: 120,
      hasGroundFloorShop: false,
      projectModel: 'cash',
      contractorShareRate: 0,
      contractorFlatIds: [],
      landownerCount: 0,
      landowners: [],
    });

    // Her bağımsız bölüme benzersiz malik, TC, alan, arsa payı ve peşinat ata
    const seededFlats = state.flats.map((f, idx) => ({
      ...f,
      name: `Malik Özel ${idx + 1}`,
      tc: `1000000000${idx + 1}`,
      area: 50 + idx * 5,
      landShareNumerator: 150 + idx * 10,
      downPayment: (idx + 1) * 100000,
    }));
    state = applyCalculatorParamsUpdate(state, { ...state, flats: seededFlats });

    // 2. satırı (No 2) Zemin Dükkan'a çevir (OwnersTab'ın yaptığı gibi tüm params objesini yayarak)
    const shopPatch = buildFlatTypeTransitionUpdate(state.flats[1], 'shop', state);
    const updatedToShop = state.flats.map((f, idx) =>
      idx === 1 ? { ...f, ...shopPatch } : f
    );
    state = applyCalculatorParamsUpdate(state, { ...state, flats: updatedToShop });

    // No 2 kesinlikle 'shop' ve Zemin Kat olarak kalmalı (geri dönmemeli!)
    expect(state.flats[1].flatType).toBe('shop');
    expect(state.flats[1].floorNumber).toBe(0);
    expect(state.flats[1].name).toBe('Malik Özel 2');

    // Diğer TÜM satırların malik adı, TC, alan, arsa payı ve peşinatı milimetrik korunmalı (kayma yok!)
    [0, 2, 3, 4, 5].forEach((idx) => {
      expect(state.flats[idx].name).toBe(`Malik Özel ${idx + 1}`);
      expect(state.flats[idx].tc).toBe(`1000000000${idx + 1}`);
      expect(state.flats[idx].area).toBe(50 + idx * 5);
      expect(state.flats[idx].landShareNumerator).toBe(150 + idx * 10);
      expect(state.flats[idx].downPayment).toBe((idx + 1) * 100000);
      expect(state.flats[idx].flatType).toBe('standard');
    });

    // Sonrasında alakasız bir alan (kâr oranı veya proje adı) güncellense bile özel flatType korunmalı
    state = applyCalculatorParamsUpdate(state, { profitRate: 28, projectName: 'Güncel Proje' });
    expect(state.flats[1].flatType).toBe('shop');
    expect(state.flats[1].floorNumber).toBe(0);
    expect(state.flats[5].name).toBe('Malik Özel 6');
  });

  it('buildFlatTypeTransitionUpdate tüm bölüm tipi geçişlerinde kat, açıklama ve bağımlı eklenti alanlarını eksiksiz temizler/günceller', () => {
    const project = createSampleProject({
      floorCount: 4,
      flatsPerFloor: 2,
      hasGroundFloorShop: true,
      shopCount: 1,
      shopLocation: 'both',
      shopBasementAnnexArea: 30,
    });

    // 1. Zemin + Bodrum Eklentili Dükkan seçeneği doğru tanınmalı
    const annexFlat = project.flats.find((f) => f.flatType === 'shop' && f.hasBasementAnnex)!;
    expect(resolveFlatTypeSelectValue(annexFlat)).toBe('shop_with_basement_annex');

    // 2. Eklentili Dükkandan Konut'a geçince eklenti alanları temizlenmeli
    const toStd = {
      ...annexFlat,
      ...buildFlatTypeTransitionUpdate(annexFlat, 'standard', project),
    };
    expect(toStd.flatType).toBe('standard');
    expect(toStd.hasBasementAnnex).toBe(false);
    expect(toStd.groundFloorArea).toBeUndefined();
    expect(toStd.basementAnnexArea).toBeUndefined();
    expect(toStd.multiFloorLabel).toBeUndefined();
    expect(resolveFlatTypeSelectValue(toStd)).toBe('standard');

    // 3. Konuttan Bodrum İşyeri'ne geçince -1. kata taşınmalı; sonra tekrar Konut'a dönünce bodrumdan çıkmalı
    const toBasementShop = {
      ...toStd,
      ...buildFlatTypeTransitionUpdate(toStd, 'basement_shop', project),
    };
    expect(toBasementShop.flatType).toBe('basement_shop');
    expect(toBasementShop.floorNumber).toBe(-1);
    expect(toBasementShop.description).toContain('Bodrum');

    const backToStd = {
      ...toBasementShop,
      ...buildFlatTypeTransitionUpdate(toBasementShop, 'standard', project),
    };
    expect(backToStd.flatType).toBe('standard');
    expect(backToStd.floorNumber).toBeGreaterThanOrEqual(0);
    expect(backToStd.description).not.toContain('Bodrum');

    // 4. Bodrum Daire geçişi
    const toBasementFlat = {
      ...backToStd,
      ...buildFlatTypeTransitionUpdate(backToStd, 'basement_flat', project),
    };
    expect(toBasementFlat.flatType).toBe('basement_flat');
    expect(toBasementFlat.floorNumber).toBe(-1);

    // 5. Mansart -> Dubleks -> Zemin+Bodrum Eklentili Dükkan geçişleri
    const toMansard = {
      ...toBasementFlat,
      ...buildFlatTypeTransitionUpdate(toBasementFlat, 'mansard', project),
    };
    expect(toMansard.flatType).toBe('mansard');
    expect(toMansard.floorNumber).toBe(project.floorCount);

    const toDuplex = {
      ...toMansard,
      ...buildFlatTypeTransitionUpdate(toMansard, 'duplex', project),
    };
    expect(toDuplex.flatType).toBe('duplex');
    expect(toDuplex.floorNumber).toBe(project.floorCount - 1);

    const toAnnexAgain = {
      ...toDuplex,
      ...buildFlatTypeTransitionUpdate(toDuplex, 'shop_with_basement_annex', project),
    };
    expect(toAnnexAgain.flatType).toBe('shop');
    expect(toAnnexAgain.floorNumber).toBe(0);
    expect(toAnnexAgain.hasBasementAnnex).toBe(true);
    expect((toAnnexAgain.groundFloorArea || 0) + (toAnnexAgain.basementAnnexArea || 0)).toBeCloseTo(
      toAnnexAgain.area,
      1
    );
    expect(resolveFlatTypeSelectValue(toAnnexAgain)).toBe('shop_with_basement_annex');
  });

  it('calculateProject bireysel flatType (shop ve duplex) değişikliklerini manuel fiyat ve alan kırılımına tutarlı yansıtır', () => {
    let state = createSampleProject({
      floorCount: 3,
      flatsPerFloor: 2,
      baseBuildArea: 120,
      hasGroundFloorShop: false,
      roofType: 'gable',
      manualFlatUnitPrice: 30000,
      manualShopUnitPrice: 60000,
      projectModel: 'cash',
      contractorShareRate: 0,
      contractorFlatIds: [],
      landownerCount: 0,
      landowners: [],
    });

    const baselineCalc = calculateProject(state);

    // 1. satırı Zemin Dükkan, son satırı Çatı Dubleksi yap
    const editedFlats = state.flats.map((f, idx) => {
      if (idx === 0) {
        return { ...f, area: 60, ...buildFlatTypeTransitionUpdate(f, 'shop', state) };
      }
      if (idx === state.flats.length - 1) {
        return { ...f, area: 100, ...buildFlatTypeTransitionUpdate(f, 'duplex', state) };
      }
      return f;
    });
    state = applyCalculatorParamsUpdate(state, { ...state, flats: editedFlats });

    const nextCalc = calculateProject(state);
    // Manuel birim fiyat farkı (60.000 - 30.000) * 60 m² = +1.800.000 TL grandTotal'a yansımalı
    expect(nextCalc.grandTotal - baselineCalc.grandTotal).toBeCloseTo(1800000, 0);
    expect(nextCalc.flatResults[0].effectiveUnitPrice).toBe(60000);
    expect(nextCalc.unitBreakdown?.commercialCount).toBe(1);

    // Bireysel Dubleks bölüm (roofType='gable' olsa dahi) dubleks net/teras oranıyla hesaplanmalı
    const duplexResult = nextCalc.flatResults[nextCalc.flatResults.length - 1];
    // 100 m² için %35 çatı piyesi -> alt 65 m² (%8 balkon + %80 net), üst 35 m² (%15 teras + %70 net)
    expect(duplexResult.balconyAreaShare).toBeCloseTo(10.45, 2);
    expect(duplexResult.netArea).toBeCloseTo(76.5, 2);
  });
});

describe('1. Aşama Merkezi Malik Kayıt Defteri (Single Source of Truth) Senkronizasyonu', () => {
  it('formatLandownerDisplayName şirket ve yetkili adını tek biçimde oluşturur', () => {
    expect(formatLandownerDisplayName({ name: 'Ahmet Yılmaz' })).toBe('Ahmet Yılmaz');
    expect(formatLandownerDisplayName({ name: 'Ahmet Yılmaz', companyName: 'Yılmaz A.Ş.' })).toBe(
      'Ahmet Yılmaz (Yılmaz A.Ş.)'
    );
    expect(formatLandownerDisplayName({ name: '', companyName: 'Yılmaz A.Ş.' })).toBe('Yılmaz A.Ş.');
  });

  it('syncFlatsWithLandownerRegistry 1. aşamadaki ad/şirket/TC değişimini bağlı bölümlere yansıtır ve silinen malikin bölümlerini sıfırlar', () => {
    const project = createSampleProject({
      floorCount: 2,
      flatsPerFloor: 2,
      projectModel: 'contractorShare',
      contractorShareRate: 25,
      contractorFlatIds: [4],
      landownerCount: 2,
      landowners: [
        { id: 'lo_1', name: 'Ali Kaya', tcOrTaxNo: '11111111111', sharePercent: 60 },
        { id: 'lo_2', name: 'Ayşe Demir', tcOrTaxNo: '22222222222', sharePercent: 40 },
      ],
    });

    // Bölümleri maliklere bağla (satır 1'de eski/sahte TC kalıntısı olsun)
    const linkedProject: ProjectParams = {
      ...project,
      flats: project.flats.map((f, idx) => {
        if (idx === 0) return { ...f, ownerId: 'lo_1', name: 'Eski İsim', tc: '10000000001' };
        if (idx === 1) return { ...f, ownerId: 'lo_2', name: 'Ayşe Demir', tc: '22222222222' };
        if (idx === 2) return { ...f, ownerId: undefined, name: 'Atanmamış', tc: '10000000003' };
        return { ...f, ownerId: undefined, name: 'Müteahhit', tc: '10000000004' };
      }),
    };

    // 1. Aşamada Ali Kaya güncelleniyor ve Ayşe Demir siliniyor
    const updatedLandowners = [
      {
        id: 'lo_1',
        name: 'Ali Kaya',
        companyName: 'Kaya İnşaat',
        tcOrTaxNo: '33333333333',
        sharePercent: 100,
      },
    ];

    const synced = syncFlatsWithLandownerRegistry(linkedProject, updatedLandowners);

    expect(synced.landownerCount).toBe(1);
    expect(synced.landowners).toHaveLength(1);
    expect(synced.flats[0].ownerId).toBe('lo_1');
    expect(synced.flats[0].name).toBe('Ali Kaya (Kaya İnşaat)');
    expect(synced.flats[0].tc).toBe('33333333333');
    expect(synced.flats[1].ownerId).toBeUndefined();
    expect(synced.flats[1].name).toBe('Atanmamış');
    expect(synced.flats[1].tc).toBe('');
    expect(synced.flats[2].tc).toBe('');
    expect(synced.flats[3].name).toBe('Müteahhit');
    expect(synced.flats[3].tc).toBe('');
  });

  it('syncLandownersAndDistributeFlats TC numarası boş olan malike eski/placeholder TC sızdırmaz', () => {
    const project = createSampleProject({
      floorCount: 2,
      flatsPerFloor: 2,
      projectModel: 'cash',
      contractorShareRate: 0,
      contractorFlatIds: [],
      landownerCount: 2,
      landowners: [
        { id: 'lo_empty', name: 'TC Girilmemiş Malik', tcOrTaxNo: '', sharePercent: 50 },
        { id: 'lo_valid', name: 'TC Girilmiş Malik', tcOrTaxNo: '55544433322', sharePercent: 50 },
      ],
    });

    const dirtyFlats = project.flats.map((f, idx) => ({
      ...f,
      tc: `1000000000${idx + 1}`,
    }));
    const distributed = syncLandownersAndDistributeFlats({
      ...project,
      flats: dirtyFlats,
    });

    const emptyOwnerFlats = distributed.flats.filter((f) => f.ownerId === 'lo_empty');
    const validOwnerFlats = distributed.flats.filter((f) => f.ownerId === 'lo_valid');

    expect(emptyOwnerFlats.length).toBeGreaterThan(0);
    expect(validOwnerFlats.length).toBeGreaterThan(0);
    emptyOwnerFlats.forEach((f) => {
      expect(f.tc).toBe('');
      expect(f.name).toBe('TC Girilmemiş Malik');
    });
    validOwnerFlats.forEach((f) => {
      expect(f.tc).toBe('55544433322');
      expect(f.name).toBe('TC Girilmiş Malik');
    });
  });

  it('normalizeLandownerSharesTo100 eşit ve orantılı modlarda toplamı tam %100 ve hedef paydaya tamamlar', () => {
    const sample = [
      { id: 'a', name: 'A', sharePercent: 20 },
      { id: 'b', name: 'B', sharePercent: 30 },
      { id: 'c', name: 'C', sharePercent: 10 },
    ];

    const equalized = normalizeLandownerSharesTo100(sample, 1000, 'equal');
    const eqSum = equalized.reduce((acc, o) => acc + (o.sharePercent || 0), 0);
    const eqNumSum = equalized.reduce((acc, o) => acc + (o.landShareNumerator || 0), 0);
    expect(eqSum).toBeCloseTo(100, 2);
    expect(eqNumSum).toBe(1000);

    const proportional = normalizeLandownerSharesTo100(sample, 1000, 'proportional');
    const propSum = proportional.reduce((acc, o) => acc + (o.sharePercent || 0), 0);
    const propNumSum = proportional.reduce((acc, o) => acc + (o.landShareNumerator || 0), 0);
    expect(propSum).toBeCloseTo(100, 2);
    expect(propNumSum).toBe(1000);
    expect(proportional[1].sharePercent).toBeCloseTo(50, 1);
  });

  it('DEFAULT_PARAMS başlangıç malikleri ile bölümleri ownerId üzerinden bağlar ve sahte 1000000000x TC içermez', () => {
    expect((DEFAULT_PARAMS.landowners || []).length).toBeGreaterThan(0);
    DEFAULT_PARAMS.flats.forEach((flat) => {
      expect(flat.tc).toBe('');
      expect(flat.ownerId).toBeTruthy();
      expect(DEFAULT_PARAMS.landowners?.some((lo) => lo.id === flat.ownerId)).toBe(true);
    });
  });

  it('resolveLandownerSharePercent ve computeBalancedLandownerLandAreas parsel alanını tam m² toplamıyla dengeler', () => {
    const owners = [
      { id: 'o1', name: 'M1', sharePercent: 33.33 },
      { id: 'o2', name: 'M2', sharePercent: 33.33 },
      { id: 'o3', name: 'M3', sharePercent: 0, landShareNumerator: 333.4, landShareDenominator: 1000 },
    ];
    expect(resolveLandownerSharePercent(owners[2], 1000)).toBeCloseTo(33.34, 2);

    const areas = computeBalancedLandownerLandAreas(owners, 74, 1000);
    const totalSqm = Array.from(areas.values()).reduce((s, v) => s + v, 0);
    expect(totalSqm).toBeCloseTo(74, 2);
    expect(areas.get('o1')).toBeCloseTo(24.66, 2);
    expect(areas.get('o2')).toBeCloseTo(24.66, 2);
    expect(areas.get('o3')).toBeCloseTo(24.68, 2);
  });

  it('syncFlatLandSharesFromLandowners 1. aşamadaki hisse değişimini 4. aşamadaki bağlı daire arsa paylarına yansıtır', () => {
    const project = createSampleProject({
      floorCount: 2,
      flatsPerFloor: 2,
      projectModel: 'cash',
      contractorShareRate: 0,
      contractorFlatIds: [],
      totalLandShareDenominator: 1000,
      landownerCount: 2,
      landowners: [
        { id: 'lo_1', name: 'Malik 1', sharePercent: 60 },
        { id: 'lo_2', name: 'Malik 2', sharePercent: 40 },
      ],
    });
    const assignedFlats = project.flats.map((f, idx) => ({
      ...f,
      area: 100,
      ownerId: idx < 2 ? 'lo_1' : 'lo_2',
      landShareNumerator: 250,
    }));

    const synced = syncFlatLandSharesFromLandowners(
      { ...project, flats: assignedFlats },
      project.landowners!
    );
    const owner1Sum = synced.flats
      .filter((f) => f.ownerId === 'lo_1')
      .reduce((s, f) => s + (f.landShareNumerator || 0), 0);
    const owner2Sum = synced.flats
      .filter((f) => f.ownerId === 'lo_2')
      .reduce((s, f) => s + (f.landShareNumerator || 0), 0);
    expect(owner1Sum).toBe(600);
    expect(owner2Sum).toBe(400);
  });

  it('resizeLandownerRegistryPreservingShares malik sayısını değiştirirken mevcut maliklerin özel hisselerini ve tahsislerini ezmez', () => {
    const project = createSampleProject({
      floorCount: 2,
      flatsPerFloor: 2,
      projectModel: 'cash',
      contractorShareRate: 0,
      contractorFlatIds: [],
      landownerCount: 2,
      landowners: [
        { id: 'lo_1', name: 'Ahmet', tcOrTaxNo: '11111111111', sharePercent: 60 },
        { id: 'lo_2', name: 'Ayşe', tcOrTaxNo: '22222222222', sharePercent: 25 },
      ],
    });
    const baseFlats = project.flats.map((f, idx) =>
      idx === 0
        ? { ...f, ownerId: 'lo_1', name: 'Ahmet', tc: '11111111111' }
        : idx === 1
        ? { ...f, ownerId: 'lo_2', name: 'Ayşe', tc: '22222222222' }
        : { ...f, ownerId: undefined, name: 'Atanmamış', tc: '' }
    );

    const grew = resizeLandownerRegistryPreservingShares(
      { ...project, flats: baseFlats },
      3
    );
    expect(grew.landowners).toHaveLength(3);
    expect(grew.landowners[0].name).toBe('Ahmet');
    expect(grew.landowners[0].sharePercent).toBe(60);
    expect(grew.landowners[1].name).toBe('Ayşe');
    expect(grew.landowners[1].sharePercent).toBe(25);
    // Yeni eklenen 3. malik kalan %15 hisseyi alır
    expect(grew.landowners[2].sharePercent).toBe(15);
    expect(grew.flats[0].ownerId).toBe('lo_1');
    expect(grew.flats[1].ownerId).toBe('lo_2');

    // Tüm malikler silindiğinde (0) sayaç 0 olur ve tüm daireler Atanmamış'a döner
    const cleared = resizeLandownerRegistryPreservingShares(
      { ...project, landowners: grew.landowners, flats: grew.flats },
      0
    );
    expect(cleared.landownerCount).toBe(0);
    expect(cleared.landowners).toHaveLength(0);
    cleared.flats.forEach((f) => {
      expect(f.ownerId).toBeUndefined();
      expect(f.name).toBe('Atanmamış');
    });
  });

  it('formatIndependentUnitTitle dükkan ve diğer bağımsız bölüm tiplerini Daire olarak etiketlemez', () => {
    expect(formatIndependentUnitTitle({ id: 1, flatType: 'shop' })).toBe('Dükkan 1');
    expect(formatIndependentUnitTitle({ id: 1, flatType: 'basement_shop' })).toBe('Bodrum İşyeri 1');
    expect(formatIndependentUnitTitle({ id: 2, flatType: 'basement_flat' })).toBe('Bodrum Daire 2');
    expect(formatIndependentUnitTitle({ id: 5, flatType: 'mansard' })).toBe('Mansart 5');
    expect(formatIndependentUnitTitle({ id: 6, flatType: 'duplex' })).toBe('Dubleks 6');
    expect(formatIndependentUnitTitle({ id: 3, flatType: 'standard' })).toBe('Daire 3');
  });

  it('Zemin iyileştirme ve sabit kazı gideri costMultiplier ile tam 1 kez ölçeklenir (çift çarpım olmaz)', () => {
    const base = createSampleProject({
      buildingType: 'commercial',
      costMultiplier: 1.2,
      soilType: 'weak',
      hasSoilImprovement: false,
      soilImprovementType: 'none',
      soilImprovementCostPerBaseM2: 2000,
      soilImprovementFixedCost: 0,
    });
    const baseRes = calculateProject(base);

    const withSoil = createSampleProject({
      buildingType: 'commercial',
      costMultiplier: 1.2,
      soilType: 'weak',
      hasSoilImprovement: true,
      soilImprovementType: 'bored_pile',
      soilImprovementCostPerBaseM2: 2000,
      soilImprovementFixedCost: 150000,
    });
    const withSoilRes = calculateProject(withSoil);

    const expectedSoilDelta = Math.round(((withSoilRes.soilImprovementCost || 0) + 150000) * 1.2 * 100) / 100;
    const actualKabaDelta = Math.round((withSoilRes.kabaTotalCost - baseRes.kabaTotalCost) * 100) / 100;
    expect(actualKabaDelta).toBeCloseTo(expectedSoilDelta, 1);
  });

  it('Ortak Ekstra Malik Gideri varken subTotalCost + profitAmount + manualEqualExtraCost = grandTotal eşitliği korunur', () => {
    const project = createSampleProject({
      profitRate: 25,
      manualFlatUnitPrice: undefined,
      manualShopUnitPrice: undefined,
      manualEqualExtraCost: 350000,
      manualEqualExtraCostLabel: 'Yıkım ve Enkaz Kaldırma',
    });
    const res = calculateProject(project);
    expect(Math.round((res.subTotalCost + res.profitAmount + 350000) * 100) / 100).toBe(res.grandTotal);
  });

  it('recalculateCentralLandSharesFromFlats atanmamış bölümler varken kalan yüzdeyi son aktif malikin üzerine yığmaz', () => {
    const project = createSampleProject({
      floorCount: 3,
      flatsPerFloor: 2,
      projectModel: 'cash',
      contractorShareRate: 0,
      contractorFlatIds: [],
      totalLandShareDenominator: 1000,
      landownerCount: 3,
      landowners: [
        { id: 'lo_1', name: 'Ahmet', sharePercent: 40 },
        { id: 'lo_2', name: 'Mehmet', sharePercent: 35 },
        { id: 'lo_3', name: 'Ayşe', sharePercent: 25 },
      ],
    });
    const partialFlats = project.flats.map((f, idx) =>
      idx === 0
        ? { ...f, ownerId: 'lo_1', name: 'Ahmet', landShareNumerator: 100 }
        : idx === 1
        ? { ...f, ownerId: 'lo_2', name: 'Mehmet', landShareNumerator: 100 }
        : { ...f, ownerId: undefined, name: 'Atanmamış', landShareNumerator: 100 }
    );

    const recalced = recalculateCentralLandSharesFromFlats({
      flats: partialFlats,
      landowners: project.landowners,
      contractorFlatIds: [],
      totalLandShareDenominator: 1000,
    });

    // 6 dairenin 2'si atanmış (100/600 = %16.67 her biri) -> Mehmet'e kalan %83.33 yığılmamalı
    expect(recalced.landowners[0].sharePercent).toBeCloseTo(16.67, 1);
    expect(recalced.landowners[1].sharePercent).toBeCloseTo(16.67, 1);
    // 0 bölümü olan Ayşe'nin kayıtlı hissesi bozulmamalı
    expect(recalced.landowners[2].sharePercent).toBe(25);
  });

  it('syncLandownersAndDistributeFlats ve ensureUnifiedOwnersAndFlatsSync 1. aşamadaki malik hisse yüzdelerini korur ve müteahhit havuzunu doğru dengeler', () => {
    const project = createSampleProject({
      floorCount: 3,
      flatsPerFloor: 2,
      projectModel: 'contractorShare',
      contractorShareRate: 33,
      contractorFlatIds: [5, 6],
      totalLandShareDenominator: 1000,
      landownerCount: 3,
      landowners: [
        { id: 'lo_1', name: 'Ahmet', sharePercent: 50 },
        { id: 'lo_2', name: 'Mehmet', sharePercent: 30 },
        { id: 'lo_3', name: 'Ayşe', sharePercent: 20 },
      ],
    });

    // Varsayılan area*10 (=500) gibi payda üstüne taşan ham arsa paylarıyla dağıtım testi
    const rawFlats = project.flats.map((f, idx) => ({
      ...f,
      area: idx === 0 ? 120 : 60,
      landShareNumerator: (idx === 0 ? 120 : 60) * 10,
      isContractorShare: idx >= 4,
    }));

    const distributed = syncLandownersAndDistributeFlats(
      { ...project, flats: rawFlats },
      { forceAutoDistribute: true }
    );

    // 1. Aşamadaki tapu hisse yüzdeleri (%50 / %30 / %20) bölüm dağılımı sonrası aynen korunmalı
    expect(distributed.landowners.map((o) => o.sharePercent)).toEqual([50, 30, 20]);

    // Müteahhit havuzu paydaya normalize edildiği için malik daire payları 0'a çökmemeli
    const ownerFlatsNum = distributed.flats
      .filter((f) => !f.isContractorShare)
      .reduce((s, f) => s + (f.landShareNumerator || 0), 0);
    const contractorFlatsNum = distributed.flats
      .filter((f) => f.isContractorShare)
      .reduce((s, f) => s + (f.landShareNumerator || 0), 0);
    expect(ownerFlatsNum).toBeGreaterThan(500);
    expect(ownerFlatsNum + contractorFlatsNum).toBeCloseTo(1000, -1);

    // ensureUnifiedOwnersAndFlatsSync de Stage-1 hisselerini ezmemeli
    const unified = ensureUnifiedOwnersAndFlatsSync({
      ...project,
      flats: distributed.flats,
      landowners: distributed.landowners,
    });
    expect(unified.landowners.map((o) => o.sharePercent)).toEqual([50, 30, 20]);
  });

  it('updateCentralOwnerSharePercent ham (alan*10) müteahhit payı varken malik arsa payını 0/1 seviyesine düşürmez', () => {
    const project = createSampleProject({
      floorCount: 2,
      flatsPerFloor: 2,
      projectModel: 'contractorShare',
      totalLandShareDenominator: 1000,
      landownerCount: 2,
      landowners: [
        { id: 'lo_1', name: 'Malik A', sharePercent: 50 },
        { id: 'lo_2', name: 'Malik B', sharePercent: 50 },
      ],
    });
    const contractorIds = project.flats.slice(2).map((f) => f.id);
    const rawFlats = project.flats.map((f, idx) => ({
      ...f,
      area: 100,
      landShareNumerator: 1000,
      isContractorShare: idx >= 2,
      ownerId: idx === 0 ? 'lo_1' : idx === 1 ? 'lo_2' : undefined,
    }));

    const patched = updateCentralOwnerSharePercent(
      { ...project, flats: rawFlats, contractorFlatIds: contractorIds },
      'lo_1',
      40
    );
    const updatedOwner1 = patched.landowners.find((o) => o.id === 'lo_1')!;
    expect(updatedOwner1.sharePercent).toBe(40);
    expect(updatedOwner1.landShareNumerator).toBe(200);
    expect(patched.flats[0]?.landShareNumerator).toBe(200);
    const contractorSum = patched.flats
      .filter((f) => f.isContractorShare)
      .reduce((s, f) => s + (f.landShareNumerator || 0), 0);
    expect(contractorSum).toBe(500);
  });
});

describe('Hesaplama Tutarlılığı & Sınır Koşulu Denetim Testleri', () => {
  it('DEFAULT_PARAMS ve synchronizeFlats arsa payını 1000 payda ölçeğinde dengeler (area * 10 taşması yapmaz)', () => {
    const defaultSum = DEFAULT_PARAMS.flats.reduce((s, f) => s + (f.landShareNumerator || 0), 0);
    expect(defaultSum).toBe(1000);

    const freshFlats = synchronizeFlats(
      [],
      8,
      180,
      4,
      'kentsel',
      'gable',
      2
    );
    const freshSum = freshFlats.reduce((s, f) => s + (f.landShareNumerator || 0), 0);
    expect(freshSum).toBe(1000);
  });

  it('calculateProject malik bölümlerinde landShareDifference toplamını sıfırlar ve dükkan+konut şerefiye toplam değerini korur', () => {
    const project = createSampleProject({
      floorCount: 3,
      flatsPerFloor: 2,
      baseBuildArea: 140,
      hasGroundFloorShop: true,
      shopCount: 1,
      manualFlatUnitPrice: 30000,
      manualShopUnitPrice: 60000,
      projectModel: 'contractorShare',
      contractorFlatIds: [1],
      landownerCount: 2,
      landowners: [
        { id: 'lo_1', name: 'Malik A', sharePercent: 60 },
        { id: 'lo_2', name: 'Malik B', sharePercent: 40 },
      ],
    });
    const patchedFlats = project.flats.map((f, idx) => ({
      ...f,
      isContractorShare: idx === 0,
      ownerId: idx === 0 ? undefined : idx <= 2 ? 'lo_1' : 'lo_2',
      serefiyeMultiplier: idx % 2 === 0 ? 1.15 : 0.9,
      landShareNumerator: idx === 0 ? 200 : idx === 1 ? 300 : idx === 2 ? 150 : idx === 3 ? 200 : 150,
      landShareDenominator: 1000,
    }));
    const res = calculateProject({ ...project, flats: patchedFlats });
    const ownerDiffSum = res.flatResults
      .filter((f) => !f.isContractorShare)
      .reduce((s, f) => s + (f.landShareDifference || 0), 0);
    const contractorDiffSum = res.flatResults
      .filter((f) => f.isContractorShare)
      .reduce((s, f) => s + (f.landShareDifference || 0), 0);
    expect(Math.abs(ownerDiffSum)).toBeLessThanOrEqual(0.05);
    expect(contractorDiffSum).toBe(0);

    // Dükkan + konut farklı birim fiyatlarında toplam şerefiye çarpanlı bedel, ham inşaat bedellerinin toplamına eşit kalmalı
    const rawGrossSum = res.flatResults.reduce(
      (s, f) => s + (f.area || 0) * (f.effectiveUnitPrice || 0),
      0
    );
    const serefiyeGrossSum = res.flatResults.reduce(
      (s, f) => s + (f.serefiyeAdjustedCost || 0),
      0
    );
    expect(Math.abs(serefiyeGrossSum - rawGrossSum)).toBeLessThan(100);
  });

  it('calculateUnitAreaBreakdown balkon derinliği 0 olduğunda balkon payını 0 döner ve 88% dükkan neti üretir', () => {
    const noBalcony = calculateUnitAreaBreakdown({
      area: 100,
      flatType: 'standard',
      balconyDepth: 0,
    });
    expect(noBalcony.balconyAreaShare).toBe(0);
    expect(noBalcony.netArea).toBe(81);

    const shopUnit = calculateUnitAreaBreakdown({
      area: 100,
      flatType: 'shop',
      balconyDepth: 1.4,
    });
    expect(shopUnit.netArea).toBe(88);
    expect(shopUnit.balconyAreaShare).toBe(0);
  });

  it('resolveContractAnnexOwnerInfo çoklu bölüme sahip maliklerde tapu arsa payını satır başına çift saymadan böler', () => {
    const state = createSampleProject({
      floorCount: 2,
      flatsPerFloor: 2,
      contractorFlatIds: [],
      landowners: [
        {
          id: 'owner_multi',
          name: 'Ayşe Çoklu',
          tcOrTaxNo: '11122233344',
          landShareNumerator: 600,
          landShareDenominator: 1000,
        },
        {
          id: 'owner_single',
          name: 'Mehmet Tek',
          tcOrTaxNo: '55566677788',
          landShareNumerator: 400,
          landShareDenominator: 1000,
        },
      ],
    });
    // Fallback test: ownerId silinmiş ancak isim/TC ile 2 daireye eşleşen Ayşe Çoklu
    state.flats[0] = { ...state.flats[0], area: 100, ownerId: 'owner_multi', landShareNumerator: 1000 };
    state.flats[1] = { ...state.flats[1], area: 100, ownerId: 'owner_multi', landShareNumerator: 1000 };
    state.flats[2] = { ...state.flats[2], area: 100, ownerId: 'owner_single', landShareNumerator: 400 };
    state.flats[3] = { ...state.flats[3], area: 100, ownerId: 'owner_single', landShareNumerator: 400 };

    const info0 = resolveContractAnnexOwnerInfo(state.flats[0], state, 0);
    const info1 = resolveContractAnnexOwnerInfo(state.flats[1], state, 1);
    expect((info0.landShareNumerator || 0) + (info1.landShareNumerator || 0)).toBe(600);
  });

  it('calculateBuildingMetrics & evaluateZoningAudit dükkan/bodrum/imar bonusu ve gerçek kat alanlarıyla senkronize çalışır', () => {
    const project = createSampleProject({
      footprintInputMode: 'dimensions',
      facadeWidth: 10,
      facadeDepth: 12,
      backFacadeLength: 14,
      leftFacadeLength: 12,
      floorCount: 5,
      flatsPerFloor: 2,
      hasGroundFloorShop: true,
      shopCount: 2,
      basementCount: 1,
      basementPurpose: 'commercial_shop',
      basementShopCount: 1,
      balconyDepth: 0,
      municipalIncentives: {
        enabled: true,
        district: 'kadikoy',
        grantedExtraFloors: 0,
        grantedMansardRoof: false,
        grantedFloorAreaBonusPercent: 20,
      },
    });
    const calc = calculateProject(project);
    const metrics = calculateBuildingMetrics(project);
    expect(metrics.footprintArea).toBeCloseTo(calc.baseArea, 1);
    expect(metrics.totalBuiltArea).toBeCloseTo(calc.totalArea, 1);
    expect(metrics.totalFlats).toBe(calc.flatCount);

    const audit = evaluateZoningAudit(project);
    const planNotes = audit.sections.find((s) => s.id === 'istanbul-plan-notes');
    const taksField = planNotes?.content.find((c) => c.label === 'Mevcut TAKS / Emsal Durumu');
    expect(taksField?.val).toContain(`Emsal): ${(calc.totalArea / (project.landArea || 1)).toFixed(2)}`);
  });

  it('Eski Plus ayarları kat karşılığı teklifinin maliyet, malik ve gizlilik sınırını değiştirmez', () => {
    const state = createSampleProject({ floorCount: 3, flatsPerFloor: 2, projectModel: 'contractorShare', contractorFlatIds: [5, 6], offerPresentationMode: 'dual', plusOfferFeatures: { underfloorHeating: true }, plusOfferCustomFlatDelta: 100000 });
    const results = calculateProject(state);
    const offer = buildCustomerOfferPayload(state, results);
    expect(offer.presentation.mode).toBe('single');
    expect(offer.dualOffer).toBeNull();
    expect(offer.pricing.grandTotal).toBe(Math.round(results.grandTotal));
    expect(findForbiddenCustomerKeys(offer)).toEqual([]);
  });

  it('buildSpecificationParticipationRows her bağımsız bölümün maliki, T.C./VKN, niteliği ve alanını kendi kaydından çözer', () => {
    const state = createSampleProject({
      floorCount: 4,
      flatsPerFloor: 1,
      roofType: 'duplex',
      hasGroundFloorShop: true,
      shopCount: 1,
      shopArea: 85,
      basementCount: 1,
      shopLocation: 'both',
      shopBasementAnnexArea: 42.5,
      landowners: [
        { id: 'lo_1', name: 'Ayşe Kaya', tcOrTaxNo: '12345678901', sharePercent: 30 },
        { id: 'lo_2', name: 'Mehmet Demir', companyName: 'Demir A.Ş.', tcOrTaxNo: '1234567890', sharePercent: 35 },
        { id: 'lo_3', name: 'Zeynep Yıldız', tcOrTaxNo: '', sharePercent: 35 },
      ],
      contractorFlatIds: [3],
      flats: [
        {
          id: 1,
          name: 'Eski İsim',
          tc: '10000000001',
          area: 127.5,
          downPayment: 0,
          useTransformationCredit: false,
          flatType: 'shop',
          floorNumber: 0,
          hasBasementAnnex: true,
          groundFloorArea: 85,
          basementAnnexArea: 42.5,
          ownerId: 'lo_2',
        },
        {
          id: 2,
          name: 'Malik 2',
          tc: '',
          area: 140.1,
          downPayment: 0,
          useTransformationCredit: false,
          flatType: 'standard',
          floorNumber: 1,
          ownerId: 'lo_1',
        },
        {
          id: 3,
          name: 'Malik 3',
          tc: '99999999999',
          area: 148,
          downPayment: 0,
          useTransformationCredit: false,
          flatType: 'standard',
          floorNumber: 2,
          isContractorShare: true,
        },
        {
          id: 4,
          name: 'Malik 4',
          tc: '',
          area: 162.5,
          downPayment: 0,
          useTransformationCredit: false,
          flatType: 'duplex',
          floorNumber: 3,
          ownerId: 'lo_3',
        },
      ],
    });

    const calc = calculateProject(state);
    const rows = buildSpecificationParticipationRows(state, calc);

    expect(rows).toHaveLength(4);

    expect(rows[0]).toMatchObject({
      flatId: 1,
      ownerId: 'lo_2',
      ownerName: 'Mehmet Demir (Demir A.Ş.)',
      tcOrTaxNo: '1234567890',
      floorText: 'Zemin + Bodrum Kat',
      unitTypeBadge: 'Zemin + Bodrum Eklentili Dükkan',
      area: 127.5,
      isContractorShare: false,
    });
    expect(rows[0].consentStatus.kind).toBe('ready');

    expect(rows[1]).toMatchObject({
      flatId: 2,
      ownerId: 'lo_1',
      ownerName: 'Ayşe Kaya',
      tcOrTaxNo: '12345678901',
      floorText: '1. Kat',
      unitTypeBadge: 'Konut',
      area: 140.1,
    });
    expect(rows[1].consentStatus.kind).toBe('ready');

    expect(rows[2]).toMatchObject({
      flatId: 3,
      ownerName: 'Müteahhit',
      tcOrTaxNo: '—',
      floorText: '2. Kat',
      unitTypeBadge: 'Konut',
      area: 148,
      isContractorShare: true,
    });
    expect(rows[2].consentStatus.kind).toBe('contractor');

    expect(rows[3]).toMatchObject({
      flatId: 4,
      ownerId: 'lo_3',
      ownerName: 'Zeynep Yıldız',
      tcOrTaxNo: '—',
      floorText: '3. Kat',
      unitTypeBadge: 'Çatı Dubleksi',
      area: 162.5,
    });
    expect(rows[3].consentStatus.kind).toBe('pending');
  });

  it('synchronizeFlats, applyCalculatorParamsUpdate ve equalizeFloorAreasPreservingManualValues daire ile dükkan arasında alan/malik kopyalamaz', () => {
    // 1) Dükkan kapalıyken 3 daire farklı alanlara sahip olsun -> dükkan açıldığında Daire 1 alanı Dükkan 1'e kopyalanmaz
    const existingResFlats = [
      {
        id: 1,
        name: 'Ali Veli',
        tc: '23456789012',
        area: 140.1,
        downPayment: 0,
        useTransformationCredit: false,
        flatType: 'standard' as const,
        floorNumber: 0,
      },
      {
        id: 2,
        name: 'Fatma Can',
        tc: '34567890123',
        area: 155.5,
        downPayment: 0,
        useTransformationCredit: false,
        flatType: 'standard' as const,
        floorNumber: 1,
      },
      {
        id: 3,
        name: 'Hasan Ak',
        tc: '45678901234',
        area: 170.2,
        downPayment: 0,
        useTransformationCredit: false,
        flatType: 'standard' as const,
        floorNumber: 2,
      },
    ];

    const withShopDirect = synchronizeFlats(
      existingResFlats,
      4,
      140.1,
      4,
      'none',
      'gable',
      1,
      0,
      0,
      true,
      1,
      140.1,
      'common',
      0,
      1,
      undefined,
      'ground',
      88
    );

    expect(withShopDirect[0].flatType).toBe('shop');
    expect(withShopDirect[0].area).toBe(88);
    expect(withShopDirect[0].name).toBe('Malik 1');
    expect(withShopDirect[1].flatType).toBe('standard');
    expect(withShopDirect[1].area).toBe(140.1);
    expect(withShopDirect[1].name).toBe('Ali Veli');
    expect(withShopDirect[2].area).toBe(155.5);
    expect(withShopDirect[3].area).toBe(170.2);

    // 2) Dükkan kapatıldığında Daire 1 alanı Dükkan 1'in (88 m²) alanını almaz, kendi konut kaydını korur
    const shopTurnedOffDirect = synchronizeFlats(
      withShopDirect,
      3,
      140.1,
      3,
      'none',
      'gable',
      1,
      0,
      0,
      false,
      0,
      140.1
    );
    expect(shopTurnedOffDirect[0].flatType).toBe('standard');
    expect(shopTurnedOffDirect[0].area).toBe(140.1);
    expect(shopTurnedOffDirect[0].name).toBe('Ali Veli');
    expect(shopTurnedOffDirect[1].area).toBe(155.5);
    expect(shopTurnedOffDirect[2].area).toBe(170.2);

    // 3) applyCalculatorParamsUpdate üzerinden shopArea değiştirildiğinde sadece dükkan güncellenir, dairelerin alanı değişmez
    const initialWithShop = createSampleProject({
      floorCount: 4,
      flatsPerFloor: 1,
      baseBuildArea: 140.1,
      hasGroundFloorShop: true,
      shopCount: 1,
      shopArea: 88,
      flats: withShopDirect,
    });
    const updatedShopAreaParams = applyCalculatorParamsUpdate(initialWithShop, { shopArea: 95 });
    expect(updatedShopAreaParams.flats[0].area).toBe(95);
    expect(updatedShopAreaParams.flats[1].area).toBe(140.1);
    expect(updatedShopAreaParams.flats[2].area).toBe(155.5);
    expect(updatedShopAreaParams.flats[3].area).toBe(170.2);

    // 4) equalizeFloorAreasPreservingManualValues açık shopArea'yı ezmez
    const equalized = equalizeFloorAreasPreservingManualValues(updatedShopAreaParams, {
      preserveManualAreas: false,
    });
    expect(equalized[0].flatType).toBe('shop');
    expect(equalized[0].area).toBe(95);
    expect(equalized[1].area).toBeCloseTo(140.1, 1);
  });

  it('flatsPerFloor 1->2->3->4 değişiminde çıkmalı zemin dahil tüm kat daire alanları doğru bölünür', () => {
    let state = createSampleProject({
      baseBuildArea: 140,
      floorCount: 4,
      flatsPerFloor: 1,
      hasGroundFloorShop: false,
      hasCantilever: true,
      cantileverDepth: 1.5,
    });
    const ground1 = state.flats.filter((f) => f.floorNumber === 0);
    expect(ground1).toHaveLength(1);
    expect(ground1[0].area).toBeCloseTo(140, 1);

    state = applyCalculatorParamsUpdate(state, { flatsPerFloor: 2 });
    const ground2 = state.flats.filter((f) => f.floorNumber === 0);
    expect(ground2).toHaveLength(2);
    expect(ground2.every((f) => Math.abs(f.area - 70) < 0.2)).toBe(true);

    state = applyCalculatorParamsUpdate(state, { flatsPerFloor: 3 });
    const ground3 = state.flats.filter((f) => f.floorNumber === 0);
    const upper3 = state.flats.filter((f) => f.floorNumber === 1);
    expect(ground3).toHaveLength(3);
    expect(upper3).toHaveLength(3);
    expect(ground3.reduce((s, f) => s + f.area, 0)).toBeCloseTo(140, 0);

    state = applyCalculatorParamsUpdate(state, { flatsPerFloor: 4 });
    const ground4 = state.flats.filter((f) => f.floorNumber === 0);
    expect(ground4).toHaveLength(4);
    expect(ground4.every((f) => Math.abs(f.area - 35) < 0.2)).toBe(true);
  });

  it('customUnitLayout aktifken katta daire sayısı değiştirildiğinde yeni bölüm sayısına geçer', () => {
    let state = createSampleProject({
      baseBuildArea: 140,
      floorCount: 4,
      flatsPerFloor: 1,
      hasGroundFloorShop: true,
      shopCount: 1,
    });
    state = { ...state, customUnitLayout: true };

    state = applyCalculatorParamsUpdate(state, { flatsPerFloor: 3 });
    expect(state.customUnitLayout).toBe(false);
    const floor1 = state.flats.filter((f) => f.floorNumber === 1);
    expect(floor1).toHaveLength(3);
    expect(floor1.reduce((s, f) => s + f.area, 0)).toBeCloseTo(140, 0);
  });
});





