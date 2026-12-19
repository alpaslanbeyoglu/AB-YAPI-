import { describe, expect, it } from 'vitest';
import { FlatItem, LandownerItem, ProjectParams } from '../types';
import { calculateProject, DEFAULT_PARAMS } from './calculatorEngine';
import { buildContractDocumentModel, renderContractDocumentHtml } from './contractDocumentEngine';
import { buildCustomerOfferPayload } from './customerOfferBoundary';
import {
  applyCalculatorParamsUpdate,
  enforceSingleGrantPerOwnerOnFlats,
  transferOwnerCreditToFlat,
  transferOwnerGrantToFlat,
} from './workflowConsistencyUtils';
import { buildLandownerRegistrySummary } from './landownerRegistryEngine';
import {
  buildEk1AnnexRows,
  calculateWeightedLandShares,
  isValidContractPhone,
  isValidContractTcOrTaxNo,
  resolveOwnerForUnitById,
  validateContractOwnerContactRequirements,
} from './ek1LandShareEngine';

function createSixUnitProject(overrides?: Partial<ProjectParams>): ProjectParams {
  const landowners: LandownerItem[] = [
    {
      id: 'owner-shop',
      name: 'Kemal Ticaret',
      tcOrTaxNo: '23456789012',
      phone: '0532 100 20 30',
    },
    {
      id: 'owner-flat-1',
      name: 'Ayşe Yılmaz',
      tcOrTaxNo: '34567890123',
      phone: '0533 200 30 40',
    },
    {
      id: 'owner-flat-2',
      name: 'Mehmet Demir',
      tcOrTaxNo: '45678901234',
      phone: '0534 300 40 50',
    },
    {
      id: 'owner-flat-3',
      name: 'Fatma Kaya',
      tcOrTaxNo: '56789012345',
      phone: '0535 400 50 60',
    },
    {
      id: 'owner-flat-4',
      name: 'Ali Çelik',
      tcOrTaxNo: '67890123456',
      phone: '0536 500 60 70',
    },
    {
      id: 'owner-flat-5',
      name: 'Zeynep Şahin',
      tcOrTaxNo: '78901234567',
      phone: '0537 600 70 80',
    },
  ];

  const flats: FlatItem[] = [
    {
      id: 1,
      name: 'Kemal Ticaret',
      tc: '23456789012',
      ownerId: 'owner-shop',
      area: 140.1,
      downPayment: 0,
      useTransformationCredit: false,
      flatType: 'shop',
      floorNumber: 0,
      landShareNumerator: 283, // kasıtlı bozuk eski değer
      landShareDenominator: 1000,
    },
    {
      id: 2,
      name: 'Ayşe Yılmaz',
      tc: '34567890123',
      ownerId: 'owner-flat-1',
      area: 140.1,
      downPayment: 0,
      useTransformationCredit: false,
      flatType: 'standard',
      floorNumber: 1,
      landShareNumerator: 173,
      landShareDenominator: 1000,
    },
    {
      id: 3,
      name: 'Mehmet Demir',
      tc: '45678901234',
      ownerId: 'owner-flat-2',
      area: 140.1,
      downPayment: 0,
      useTransformationCredit: false,
      flatType: 'standard',
      floorNumber: 2,
      landShareNumerator: 173,
      landShareDenominator: 1000,
    },
    {
      id: 4,
      name: 'Fatma Kaya',
      tc: '56789012345',
      ownerId: 'owner-flat-3',
      area: 140.1,
      downPayment: 0,
      useTransformationCredit: false,
      flatType: 'standard',
      floorNumber: 3,
      landShareNumerator: 173,
      landShareDenominator: 1000,
    },
    {
      id: 5,
      name: 'Ali Çelik',
      tc: '67890123456',
      ownerId: 'owner-flat-4',
      area: 140.1,
      downPayment: 0,
      useTransformationCredit: false,
      flatType: 'standard',
      floorNumber: 4,
      landShareNumerator: 173,
      landShareDenominator: 1000,
    },
    {
      id: 6,
      name: 'Zeynep Şahin',
      tc: '78901234567',
      ownerId: 'owner-flat-5',
      area: 140.1,
      downPayment: 0,
      useTransformationCredit: false,
      flatType: 'standard',
      floorNumber: 5,
      landShareNumerator: 25, // kasıtlı bozuk eski artık
      landShareDenominator: 1000,
    },
  ];

  return {
    ...DEFAULT_PARAMS,
    projectName: 'Ek-1 Test Projesi',
    projectAddress: 'Kadıköy / İstanbul',
    projectModel: 'cash',
    transformationStatus: 'none',
    floorCount: 6,
    flatsPerFloor: 1,
    hasGroundFloorShop: true,
    shopCount: 1,
    shopArea: 140.1,
    flatCount: 6,
    roofType: 'flat',
    basementCount: 0,
    baseBuildArea: 140.1,
    totalLandShareDenominator: 1000,
    contractorFlatIds: [],
    landowners,
    flats,
    ...overrides,
  };
}

describe('ek1LandShareEngine — Arsa Payı ve Malik-Bölüm ID Eşleşmesi', () => {
  describe('Hata 2: m² ağırlıklı arsa payı hesabı ve tam 1000 toplamı', () => {
    it('6 bölümlük örnekte (1 dükkân + 5 eşit 140,1 m² daire) paylar toplamı tam 1000 olur ve eşit dairelerde 25 gibi anomaliler oluşmaz', () => {
      const units = [
        { id: 1, area: 140.1, flatType: 'shop' as const },
        { id: 2, area: 140.1, flatType: 'standard' as const },
        { id: 3, area: 140.1, flatType: 'standard' as const },
        { id: 4, area: 140.1, flatType: 'standard' as const },
        { id: 5, area: 140.1, flatType: 'standard' as const },
        { id: 6, area: 140.1, flatType: 'standard' as const },
      ];

      const result = calculateWeightedLandShares(units, {
        denominator: 1000,
        shopCoefficient: 1.0,
      });

      expect(result.totalNumerator).toBe(1000);
      expect(result.entries).toHaveLength(6);
      const sum = result.entries.reduce((acc, e) => acc + e.numerator, 0);
      expect(sum).toBe(1000);

      // En büyük kalan (Largest Remainder) yöntemiyle 1000 / 6 = 166,666... -> ilk 4 bölüm 167, son 2 bölüm 166 (toplam 1000)
      expect(result.entries.map((e) => e.numerator)).toEqual([167, 167, 167, 167, 166, 166]);
    });

    it('Dükkân için ayrı ve ayarlanabilir katsayı (ör. 1.50x) uygulandığında paylar m² × katsayı ağırlıklı dağılır ve toplam tam 1000 kalır', () => {
      const units = [
        { id: 1, area: 140.1, flatType: 'shop' as const },
        { id: 2, area: 140.1, flatType: 'standard' as const },
        { id: 3, area: 140.1, flatType: 'standard' as const },
        { id: 4, area: 140.1, flatType: 'standard' as const },
        { id: 5, area: 140.1, flatType: 'standard' as const },
        { id: 6, area: 140.1, flatType: 'standard' as const },
      ];

      const result = calculateWeightedLandShares(units, {
        denominator: 1000,
        shopCoefficient: 1.5,
      });

      expect(result.totalNumerator).toBe(1000);
      expect(result.shopCoefficient).toBe(1.5);
      // 1.5 / 6.5 * 1000 = 230.769 (kalan 0.769); her daire 1 / 6.5 * 1000 = 153.846 (kalan 0.846 > 0.769)
      // En büyük kalan yöntemiyle 5 dairenin her biri +1 alır: [230, 154, 154, 154, 154, 154] (toplam 1000)
      expect(result.byUnitId.get(1)?.numerator).toBe(230);
      expect([2, 3, 4, 5, 6].map((id) => result.byUnitId.get(id)?.numerator)).toEqual([
        154, 154, 154, 154, 154,
      ]);
    });

    it('Farklı brüt alanlarda (ör. 220 m² dükkân + 5 × 140,1 m² daire) m² ağırlıklı dağılım tam 1000 verir', () => {
      const units = [
        { id: 1, area: 220, flatType: 'shop' as const },
        { id: 2, area: 140.1, flatType: 'standard' as const },
        { id: 3, area: 140.1, flatType: 'standard' as const },
        { id: 4, area: 140.1, flatType: 'standard' as const },
        { id: 5, area: 140.1, flatType: 'standard' as const },
        { id: 6, area: 140.1, flatType: 'standard' as const },
      ];

      const result = calculateWeightedLandShares(units);
      expect(result.totalNumerator).toBe(1000);
      const flatShares = [2, 3, 4, 5, 6].map((id) => result.byUnitId.get(id)!.numerator);
      // Eşit alana sahip 5 daire arasındaki maksimum yuvarlama farkı 2'yi aşmaz
      expect(Math.max(...flatShares) - Math.min(...flatShares)).toBeLessThanOrEqual(2);
      // Dükkân alanı büyük olduğu için dairelerden yüksek pay alır
      expect(result.byUnitId.get(1)!.numerator).toBeGreaterThan(flatShares[0]);
    });

    it('Sıfır, negatif veya NaN alan/katsayı değerlerinde sıfıra bölünmez ve toplam yine tam 1000 olur', () => {
      const result = calculateWeightedLandShares(
        [
          { id: 1, area: 0, flatType: 'shop' },
          { id: 2, area: -50, flatType: 'standard' },
          { id: 3, area: Number.NaN, flatType: 'standard' },
        ],
        { denominator: 1000, shopCoefficient: Number.NaN }
      );
      expect(result.totalNumerator).toBe(1000);
      expect(result.entries.every((e) => Number.isFinite(e.numerator) && e.numerator >= 0)).toBe(true);
    });
  });

  describe('Hata 1: Malik-bölüm eşleşmesi benzersiz bölüm ID ile korunur', () => {
    it('Bölümlerin veya maliklerin sırası değişse bile dükkâna dükkân maliki, dairelere kendi malikleri yazılır', () => {
      const params = createSixUnitProject();
      // Malik listesini ve bağımsız bölüm sırasını ters çevirip karıştır
      const shuffledLandowners = [...params.landowners!].reverse();
      const reorderedFlats = [
        params.flats[5], // Daire 6 (id: 6)
        params.flats[2], // Daire 3 (id: 3)
        params.flats[0], // Dükkan 1 (id: 1) — ortada!
        params.flats[4], // Daire 5 (id: 5)
        params.flats[1], // Daire 2 (id: 2)
        params.flats[3], // Daire 4 (id: 4)
      ];

      const shopOwner = resolveOwnerForUnitById(
        { id: 1, name: '', tc: '' },
        reorderedFlats,
        shuffledLandowners,
        []
      );
      const flat2Owner = resolveOwnerForUnitById(
        { id: 2, name: '', tc: '' },
        reorderedFlats,
        shuffledLandowners,
        []
      );
      const flat6Owner = resolveOwnerForUnitById(
        { id: 6, name: '', tc: '' },
        reorderedFlats,
        shuffledLandowners,
        []
      );

      expect(shopOwner.ownerName).toBe('Kemal Ticaret');
      expect(shopOwner.ownerTc).toBe('23456789012');
      expect(shopOwner.ownerPhone).toBe('0532 100 20 30');

      expect(flat2Owner.ownerName).toBe('Ayşe Yılmaz');
      expect(flat6Owner.ownerName).toBe('Zeynep Şahin');
    });

    it('ownerId bulunmayan veya silinmiş bir bölüm, sıra numarasına göre başka bir malikin adını çalmaz', () => {
      const params = createSixUnitProject();
      const flatsWithUnassignedShop = params.flats.map((f) =>
        f.id === 1
          ? { ...f, ownerId: undefined, name: 'Malik 1', tc: '10000000001' }
          : f
      );

      const resolvedShop = resolveOwnerForUnitById(
        flatsWithUnassignedShop[0],
        flatsWithUnassignedShop,
        params.landowners!,
        []
      );

      // Sıra 0'daki malik ('Kemal Ticaret') otomatik olarak çalınmamalı
      expect(resolvedShop.matchedLandowner).toBeUndefined();
      expect(resolvedShop.ownerName).toBe('Malik 1');
      expect(resolvedShop.ownerTc).toBe('-');
      expect(resolvedShop.ownerPhone).toBe('-');
    });
  });

  describe('Ek-1 kaynak veriden anlık üretim + Sözleşme T.C./Telefon zorunluluğu', () => {
    it('Ek-1 her seferinde kaynak veriden türetilir; eski bozuk arsa paylarını (283, 173, 25) değil temiz 1000 dağılımını üretir', () => {
      const params = createSixUnitProject();
      const results = calculateProject(params);
      const ek1 = buildEk1AnnexRows(params, results);

      expect(ek1.rows).toHaveLength(6);
      expect(ek1.totalLandShareNumerator).toBe(1000);
      expect(ek1.contactValidation.isValid).toBe(true);

      // Dükkan 1 kendi malikiyle, Daire 2..6 kendi malikleriyle eşleşmiş olmalı
      const shopRow = ek1.rows.find((r) => r.flatId === 1)!;
      const flat6Row = ek1.rows.find((r) => r.flatId === 6)!;
      expect(shopRow.ownerName).toBe('Kemal Ticaret');
      expect(flat6Row.ownerName).toBe('Zeynep Şahin');

      // Eski 25 payı yerine en büyük kalan yöntemiyle 166 pay olmalı
      expect(flat6Row.landShareNumerator).toBe(166);
      expect(ek1.rows.reduce((s, r) => s + r.landShareNumerator, 0)).toBe(1000);

      // Kaynak veride dükkân katsayısı değiştiğinde yeni çağrı anlık güncellenir (kayıtlı kopya yok)
      const updatedParams = { ...params, shopLandShareCoefficient: 1.5 };
      const updatedModel = buildContractDocumentModel(updatedParams, results);
      expect(updatedModel.ek1Meta.totalLandShareNumerator).toBe(1000);
      expect(updatedModel.annexRows.find((r) => r.flatId === 1)?.landShareNumerator).toBe(230);
      const html = renderContractDocumentHtml(updatedModel);
      expect(html).toContain('230/1000');
      expect(html).toContain('1000/1000');
    });

    it('Teklif yer tutucu adlarla çıkabilir; ancak Sözleşme T.C. Kimlik No ve Telefon zorunluluğunu denetler', () => {
      const placeholderParams = createSixUnitProject({
        landowners: [
          { id: 'lo-1', name: 'Malik 1', tcOrTaxNo: '', phone: '' },
          { id: 'lo-2', name: 'Malik 2', tcOrTaxNo: '10000000002', phone: '' },
          { id: 'lo-3', name: 'Malik 3', tcOrTaxNo: '34567890123', phone: '' },
          { id: 'lo-4', name: 'Malik 4', tcOrTaxNo: '', phone: '0532 555 66 77' },
          { id: 'lo-5', name: 'Malik 5', tcOrTaxNo: '56789012345', phone: '0533 111 22 33' },
          { id: 'lo-6', name: 'Malik 6', tcOrTaxNo: '67890123456', phone: '0534 222 33 44' },
        ],
        flats: createSixUnitProject().flats.map((f, idx) => ({
          ...f,
          ownerId: `lo-${idx + 1}`,
          name: `Malik ${idx + 1}`,
          tc: idx === 1 ? '10000000002' : '',
        })),
      });

      const results = calculateProject(placeholderParams);

      // Teklif yer tutucu adlarla sorunsuz üretilebilir
      const offerPayload = buildCustomerOfferPayload(placeholderParams, results);
      expect(offerPayload.sharing.units).toHaveLength(6);

      // Sözleşme tarafında T.C. veya telefonu eksik ilk 4 bölüm hata verir, son 2 bölüm geçerlidir
      const contractModel = buildContractDocumentModel(placeholderParams, results);
      expect(contractModel.contactValidation.isValid).toBe(false);
      expect(contractModel.contactValidation.issues).toHaveLength(4);
      expect(contractModel.contactValidation.missingTcCount).toBe(3); // lo-1, lo-2 (placeholder), lo-4
      expect(contractModel.contactValidation.missingPhoneCount).toBe(3); // lo-1, lo-2, lo-3
    });

    it('T.C. ve telefon doğrulama yardımcıları geçerli/yer tutucu formatları ayırt eder', () => {
      expect(isValidContractTcOrTaxNo('23456789012')).toBe(true);
      expect(isValidContractTcOrTaxNo('1234567890')).toBe(true); // 10 haneli VKN
      expect(isValidContractTcOrTaxNo('01234567890')).toBe(false); // 11 haneli T.C. 0 ile başlayamaz
      expect(isValidContractTcOrTaxNo('10000000001')).toBe(false);
      expect(isValidContractTcOrTaxNo('11111111111')).toBe(false);
      expect(isValidContractTcOrTaxNo('-')).toBe(false);

      expect(isValidContractPhone('0532 111 22 33')).toBe(true);
      expect(isValidContractPhone('+90 532 111 22 33')).toBe(true);
      expect(isValidContractPhone('0000000000')).toBe(false);
      expect(isValidContractPhone('12345')).toBe(false);
      expect(isValidContractPhone('')).toBe(false);

      // Müteahhit bölümleri T.C. / telefon zorunluluğundan muaftır
      const validation = validateContractOwnerContactRequirements([
        {
          flatId: 1,
          unitTitle: 'Daire 1',
          ownerName: 'Müteahhit Payı',
          ownerTc: '-',
          ownerPhone: '-',
          isContractorShare: true,
        },
      ]);
      expect(validation.isValid).toBe(true);
    });

    it('params.flats sırası değiştiğinde (results eski sırada kalsa bile) Ek-1 tüm malik ve finansal satırları benzersiz id ile eşler', () => {
      const baseParams = createSixUnitProject();
      const baseResults = calculateProject(baseParams);

      // params.flats sırasını ters çevir (Daire 6 başa, Dükkan 1 sona)
      const reorderedParams: ProjectParams = {
        ...baseParams,
        flats: [...baseParams.flats].reverse(),
      };

      const ek1 = buildEk1AnnexRows(reorderedParams, baseResults);
      expect(ek1.rows).toHaveLength(6);
      expect(ek1.totalLandShareNumerator).toBe(1000);

      // İlk satır Daire 6 (Zeynep Şahin), son satır Dükkan 1 (Kemal Ticaret) olmalı
      expect(ek1.rows[0].flatId).toBe(6);
      expect(ek1.rows[0].ownerName).toBe('Zeynep Şahin');
      expect(ek1.rows[5].flatId).toBe(1);
      expect(ek1.rows[5].ownerName).toBe('Kemal Ticaret');
      // En büyük kalan yöntemiyle 6 eşit bölümde son satır 166 alır ve toplam tam 1000 olur
      expect(ek1.rows[5].landShareNumerator).toBe(166);
    });

    it('shopLandShareCoefficient değiştiğinde applyCalculatorParamsUpdate params.flats ve Ek-1 arsa paylarını tek kaynaktan senkronize eder', () => {
      const baseParams = createSixUnitProject();
      const updated = applyCalculatorParamsUpdate(baseParams, {
        shopLandShareCoefficient: 1.5,
      });
      const flatsSum = updated.flats.reduce((s, f) => s + (f.landShareNumerator || 0), 0);
      expect(flatsSum).toBe(1000);
      expect(updated.flats.find((f) => f.id === 1)?.landShareNumerator).toBe(230);

      const results = calculateProject(updated);
      const ek1 = buildEk1AnnexRows(updated, results);
      expect(ek1.totalLandShareNumerator).toBe(1000);
      expect(ek1.rows.find((r) => r.flatId === 1)?.landShareNumerator).toBe(230);
    });
  });

  describe('Kabul Testleri: Bodrum-Dükkân Ayarı, En Büyük Kalan (1000), Çoklu Bölüm Toplam Pay ve 6306 Tek Hibe/Kredi', () => {
    it('Senaryo A (Bodrum dükkâna bağlı): 1 bodrum + zemin + 5 normal kat -> 6 bölüm (280,2 m² dükkân + 5 × 140,1 m² konut), paylar [285, 143, 143, 143, 143, 143], toplam 1000', () => {
      const linkedParams = applyCalculatorParamsUpdate(DEFAULT_PARAMS, {
        projectName: 'Örnek 6306 Projesi',
        projectAddress: 'Örnek Mahalle 100 Ada 1 Parsel',
        projectModel: 'urbanTransformation',
        transformationStatus: 'currentSupport',
        baseBuildArea: 140.1,
        floorCount: 6, // Zemin + 5 normal kat
        flatsPerFloor: 1,
        basementCount: 1,
        hasGroundFloorShop: true,
        shopCount: 1,
        shopArea: 140.1,
        basementLinkedToShop: true,
        roofType: 'flat',
        contractorFlatIds: [],
        totalLandShareDenominator: 1000,
      });

      expect(linkedParams.flats).toHaveLength(6);
      const shop = linkedParams.flats.find((f) => f.flatType === 'shop')!;
      const residences = linkedParams.flats.filter((f) => f.flatType === 'standard');

      expect(shop).toBeDefined();
      expect(shop.hasBasementAnnex).toBe(true);
      expect(shop.groundFloorArea).toBe(140.1);
      expect(shop.basementAnnexArea).toBe(140.1);
      expect(shop.area).toBe(280.2);
      expect(residences).toHaveLength(5);
      expect(residences.every((r) => r.area === 140.1)).toBe(true);

      const shares = linkedParams.flats.map((f) => f.landShareNumerator);
      expect(shares).toEqual([285, 143, 143, 143, 143, 143]);
      expect(shares.reduce((s, n) => s + (n || 0), 0)).toBe(1000);

      const results = calculateProject(linkedParams);
      const ek1 = buildEk1AnnexRows(linkedParams, results);
      expect(ek1.rows).toHaveLength(6);
      expect(ek1.rows.map((r) => r.landShareNumerator)).toEqual([285, 143, 143, 143, 143, 143]);
      expect(ek1.totalLandShareNumerator).toBe(1000);
    });

    it('Senaryo B (Bodrum ayrı bağımsız bölüm): basementLinkedToShop=false -> 7 bölüm (7 × 140,1 m²), paylar [143, 143, 143, 143, 143, 143, 142], toplam 1000', () => {
      const separateParams = applyCalculatorParamsUpdate(DEFAULT_PARAMS, {
        projectName: 'Örnek 6306 Projesi',
        projectAddress: 'Örnek Mahalle 100 Ada 1 Parsel',
        projectModel: 'urbanTransformation',
        transformationStatus: 'currentSupport',
        baseBuildArea: 140.1,
        floorCount: 6, // Zemin + 5 normal kat
        flatsPerFloor: 1,
        basementCount: 1,
        hasGroundFloorShop: true,
        shopCount: 1,
        shopArea: 140.1,
        basementLinkedToShop: false,
        roofType: 'flat',
        contractorFlatIds: [],
        totalLandShareDenominator: 1000,
      });

      expect(separateParams.flats).toHaveLength(7);
      expect(separateParams.flats.every((f) => f.area === 140.1)).toBe(true);
      expect(separateParams.flats.filter((f) => f.flatType === 'basement_shop')).toHaveLength(1);
      expect(separateParams.flats.filter((f) => f.flatType === 'shop')).toHaveLength(1);
      expect(separateParams.flats.filter((f) => f.flatType === 'standard')).toHaveLength(5);

      const shares = separateParams.flats.map((f) => f.landShareNumerator);
      expect(shares).toEqual([143, 143, 143, 143, 143, 143, 142]);
      expect(shares.reduce((s, n) => s + (n || 0), 0)).toBe(1000);

      const results = calculateProject(separateParams);
      const ek1 = buildEk1AnnexRows(separateParams, results);
      expect(ek1.rows).toHaveLength(7);
      expect(ek1.rows.map((r) => r.landShareNumerator)).toEqual([143, 143, 143, 143, 143, 143, 142]);
      expect(ek1.totalLandShareNumerator).toBe(1000);
    });

    it('Çoklu bölümlü malik: tek malik kaydı kalır, arsa payları toplanır, en fazla 1 hibe ve 1 kredi alır (en yüksek tutarlı bölüm seçilir ve kullanıcı değiştirebilir)', () => {
      const base = applyCalculatorParamsUpdate(DEFAULT_PARAMS, {
        projectName: 'Örnek Çoklu Bölüm Projesi',
        projectAddress: 'Örnek Mahalle 200 Ada 2 Parsel',
        projectModel: 'urbanTransformation',
        transformationStatus: 'currentSupport',
        baseBuildArea: 140.1,
        floorCount: 6,
        flatsPerFloor: 1,
        basementCount: 1,
        hasGroundFloorShop: true,
        shopCount: 1,
        shopArea: 140.1,
        basementLinkedToShop: true,
        roofType: 'flat',
        contractorFlatIds: [],
        totalLandShareDenominator: 1000,
        grantAmountPerFlat: 700000,
        creditAmountPerFlat: 700000,
        shopGrantAmountPerFlat: 350000,
        shopCreditAmountPerFlat: 350000,
      });

      // 5 kayıtlı malik, 6 bağımsız bölüm: Malik 1 hem Dükkan 1 (285 pay) hem Daire 2 (143 pay) sahibi -> toplam 428 pay
      const landowners: LandownerItem[] = [
        { id: 'm-1', name: 'Ahmet Kaya', tcOrTaxNo: '23456789012', phone: '0532 100 00 01' },
        { id: 'm-2', name: 'Ayşe Demir', tcOrTaxNo: '34567890123', phone: '0532 100 00 02' },
        { id: 'm-3', name: 'Mehmet Yılmaz', tcOrTaxNo: '45678901234', phone: '0532 100 00 03' },
        { id: 'm-4', name: 'Fatma Çelik', tcOrTaxNo: '56789012345', phone: '0532 100 00 04' },
        { id: 'm-5', name: 'Ali Şahin', tcOrTaxNo: '67890123456', phone: '0532 100 00 05' },
      ];
      const ownerAssignmentByUnitId: Record<number, string> = {
        1: 'm-1', // Dükkan (280.2 m², 285/1000)
        2: 'm-1', // 1. Kat Konut (140.1 m², 143/1000)
        3: 'm-2', // 2. Kat Konut (140.1 m², 143/1000)
        4: 'm-3', // 3. Kat Konut (140.1 m², 143/1000)
        5: 'm-4', // 4. Kat Konut (140.1 m², 143/1000)
        6: 'm-5', // 5. Kat Konut (140.1 m², 143/1000)
      };

      const assignedFlats = base.flats.map((f) => {
        const ownerId = ownerAssignmentByUnitId[f.id];
        const owner = landowners.find((o) => o.id === ownerId)!;
        return {
          ...f,
          ownerId: owner.id,
          name: owner.name,
          tc: owner.tcOrTaxNo || '',
          useGrant: true,
          useCredit: true,
          useTransformationCredit: true,
        };
      });

      // 1) Hem hibe hem kredi için en fazla 1 bölüm kuralı ve en yüksek tutar (konut 700k > işyeri 350k) seçimi
      const paramsWithMultiOwner = applyCalculatorParamsUpdate(base, {
        landowners,
        landownerCount: 5,
        flats: assignedFlats,
      });

      const results = calculateProject(paramsWithMultiOwner);
      const m1Results = results.flatResults.filter((fr) => fr.ownerId === 'm-1');
      expect(m1Results).toHaveLength(2);

      // Malik 1: Konut (id=2, 700k) hem hibe hem krediyi alır; Dükkân (id=1, 350k) her ikisinde de engellenir
      expect(m1Results.filter((fr) => (fr.usedGrant || 0) > 0)).toHaveLength(1);
      expect(m1Results.filter((fr) => (fr.usedCredit || 0) > 0)).toHaveLength(1);
      const m1Flat2 = m1Results.find((fr) => fr.id === 2)!;
      const m1Shop1 = m1Results.find((fr) => fr.id === 1)!;
      expect(m1Flat2.usedGrant).toBe(700000);
      expect(m1Flat2.usedCredit).toBe(700000);
      expect(m1Shop1.usedGrant).toBe(0);
      expect(m1Shop1.usedCredit).toBe(0);
      expect(m1Shop1.grantBlockedByOwnerLimit).toBe(true);
      expect(m1Shop1.creditBlockedByOwnerLimit).toBe(true);

      // 2) Konsolide özet ve Malik Kayıt Defteri: tek malik kaydı (5 malik), Malik 1'in arsa payı 285 + 143 = 428/1000
      const registrySummary = buildLandownerRegistrySummary(paramsWithMultiOwner, results.totalArea);
      expect(registrySummary.registeredLandownerCount).toBe(5);
      expect(registrySummary.totalIndependentUnitsCount).toBe(6);
      expect(registrySummary.ownerUnitCountMap.get('m-1')).toBe(2);
      expect(registrySummary.ownerUnitLandShareMap.get('m-1')).toBe(428);
      expect(registrySummary.ownerUnitLandShareMap.get('m-2')).toBe(143);
      expect(registrySummary.totalUnitLandShareNumerator).toBe(1000);

      const m1Summary = results.ownerConsolidatedSummaries?.find((s) => s.ownerId === 'm-1');
      expect(m1Summary).toBeDefined();
      expect(m1Summary?.assignedUnitCount).toBe(2);
      expect(m1Summary?.totalLandShareNumerator).toBe(428);
      expect(m1Summary?.landShareDenominator).toBe(1000);
      expect(m1Summary?.usedGrant).toBe(700000);
      expect(m1Summary?.usedCredit).toBe(700000);

      // 3) İşyeri destek tutarı konuttan yüksek ayarlanırsa otomatik olarak işyeri seçilir
      const commercialHigherParams: ProjectParams = {
        ...paramsWithMultiOwner,
        grantAmountPerFlat: 500000,
        creditAmountPerFlat: 500000,
        shopGrantAmountPerFlat: 900000,
        shopCreditAmountPerFlat: 900000,
        flats: assignedFlats,
      };
      const enforcedCommercial = enforceSingleGrantPerOwnerOnFlats(
        commercialHigherParams.flats,
        commercialHigherParams.landowners,
        [],
        commercialHigherParams
      );
      expect(enforcedCommercial.find((f) => f.id === 1)?.useGrant).toBe(true);
      expect(enforcedCommercial.find((f) => f.id === 1)?.useCredit).toBe(true);
      expect(enforcedCommercial.find((f) => f.id === 2)?.useGrant).toBe(false);
      expect(enforcedCommercial.find((f) => f.id === 2)?.useCredit).toBe(false);

      // 4) Kullanıcı tercihini değiştirebilir (hibeyi ve krediyi dükkâna taşıma)
      const grantMoved = transferOwnerGrantToFlat(paramsWithMultiOwner, 1);
      const creditMoved = transferOwnerCreditToFlat(
        { ...paramsWithMultiOwner, ...grantMoved },
        1
      );
      const overriddenCalc = calculateProject({
        ...paramsWithMultiOwner,
        ...creditMoved,
      });
      expect(overriddenCalc.flatResults.find((fr) => fr.id === 1)?.usedGrant).toBe(350000);
      expect(overriddenCalc.flatResults.find((fr) => fr.id === 1)?.usedCredit).toBe(350000);
      expect(overriddenCalc.flatResults.find((fr) => fr.id === 2)?.usedGrant).toBe(0);
      expect(overriddenCalc.flatResults.find((fr) => fr.id === 2)?.usedCredit).toBe(0);

      // 5) Bölüm sırası karıştırılıp Ek-1 yeniden üretildiğinde malik-bölüm bağı korunur ve pay toplamı 1000 kalır
      const shuffledFlats = [
        paramsWithMultiOwner.flats[4], // id=5 (Fatma Çelik)
        paramsWithMultiOwner.flats[1], // id=2 (Ahmet Kaya)
        paramsWithMultiOwner.flats[5], // id=6 (Ali Şahin)
        paramsWithMultiOwner.flats[0], // id=1 (Ahmet Kaya - Dükkan)
        paramsWithMultiOwner.flats[3], // id=4 (Mehmet Yılmaz)
        paramsWithMultiOwner.flats[2], // id=3 (Ayşe Demir)
      ];
      const ek1Shuffled = buildEk1AnnexRows(
        { ...paramsWithMultiOwner, flats: shuffledFlats },
        results
      );
      expect(ek1Shuffled.totalLandShareNumerator).toBe(1000);
      expect(ek1Shuffled.rows.find((r) => r.flatId === 1)?.ownerName).toBe('Ahmet Kaya');
      expect(ek1Shuffled.rows.find((r) => r.flatId === 2)?.ownerName).toBe('Ahmet Kaya');
      expect(ek1Shuffled.rows.find((r) => r.flatId === 3)?.ownerName).toBe('Ayşe Demir');
      expect(ek1Shuffled.rows.find((r) => r.flatId === 4)?.ownerName).toBe('Mehmet Yılmaz');
      expect(ek1Shuffled.rows.find((r) => r.flatId === 5)?.ownerName).toBe('Fatma Çelik');
      expect(ek1Shuffled.rows.find((r) => r.flatId === 6)?.ownerName).toBe('Ali Şahin');
      expect(ek1Shuffled.rows.find((r) => r.flatId === 1)?.landShareNumerator).toBe(285);
    });
  });
});
