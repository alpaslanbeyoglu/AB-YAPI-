import {
  CalculationResult,
  FlatCalcResult,
  FlatItem,
  LandownerItem,
  ProjectParams,
} from '../types';

export const DEFAULT_LAND_SHARE_DENOMINATOR = 1000;
export const DEFAULT_SHOP_LAND_SHARE_COEFFICIENT = 1.0;
export const MIN_SHOP_LAND_SHARE_COEFFICIENT = 0.5;
export const MAX_SHOP_LAND_SHARE_COEFFICIENT = 3.0;

export interface WeightedLandShareUnitInput {
  id: number;
  area?: number;
  flatType?: FlatItem['flatType'];
}

export interface WeightedLandShareEntry {
  unitId: number;
  area: number;
  isCommercial: boolean;
  coefficient: number;
  effectiveWeight: number;
  numerator: number;
  denominator: number;
  shareText: string;
}

export interface WeightedLandShareResult {
  entries: WeightedLandShareEntry[];
  byUnitId: Map<number, WeightedLandShareEntry>;
  totalNumerator: number;
  denominator: number;
  shopCoefficient: number;
}

export interface UnitOwnerIdResolution {
  unitId: number;
  isContractor: boolean;
  ownerId?: string;
  ownerName: string;
  ownerTc: string;
  ownerPhone: string;
  matchedLandowner?: LandownerItem;
  isUnassigned: boolean;
}

export interface Ek1AnnexRow {
  flatId: number;
  unitTitle: string;
  floorText: string;
  ownerId?: string;
  ownerName: string;
  ownerTc: string;
  ownerPhone: string;
  hasValidTc: boolean;
  hasValidPhone: boolean;
  unitTypeLabel: string;
  multiFloorLabel?: string;
  landShareNumerator: number;
  landShareDenominator: number;
  landShareStr: string;
  area: number;
  unitCost: number;
  grossPay: number;
  totalDeductions: number;
  grantBlockedByOwnerLimit?: boolean;
  grantUsedOnFlatId?: number;
  creditBlockedByOwnerLimit?: boolean;
  creditUsedOnFlatId?: number;
  isContractorShare: boolean;
  isFreeDelivery: boolean;
  netRemainingDebt: number;
}

export interface ContractContactValidationIssue {
  flatId: number;
  unitTitle: string;
  ownerName: string;
  missingTc: boolean;
  missingPhone: boolean;
  message: string;
}

export interface ContractContactValidationResult {
  isValid: boolean;
  missingTcCount: number;
  missingPhoneCount: number;
  issues: ContractContactValidationIssue[];
}

export interface Ek1AnnexBuildResult {
  rows: Ek1AnnexRow[];
  totalLandShareNumerator: number;
  landShareDenominator: number;
  shopLandShareCoefficient: number;
  hasCommercialUnit: boolean;
  contactValidation: ContractContactValidationResult;
}

/**
 * Ticari bağımsız bölüm (zemin dükkân veya bodrum işyeri) kontrolü.
 */
export function isCommercialUnitType(flatType?: FlatItem['flatType']): boolean {
  return flatType === 'shop' || flatType === 'basement_shop';
}

/**
 * Dükkân arsa payı katsayısını güvenli sayısal aralığa normalize eder.
 * Boş, NaN, negatif veya 0 değerler için varsayılan 1.0 (saf brüt m² ağırlığı) döner.
 */
export function normalizeShopLandShareCoefficient(raw?: number): number {
  if (raw === undefined || raw === null || !Number.isFinite(raw) || raw <= 0) {
    return DEFAULT_SHOP_LAND_SHARE_COEFFICIENT;
  }
  const clamped = Math.min(
    MAX_SHOP_LAND_SHARE_COEFFICIENT,
    Math.max(MIN_SHOP_LAND_SHARE_COEFFICIENT, raw)
  );
  return Math.round(clamped * 100) / 100;
}

/**
 * Arsa payı paydasını güvenli pozitif tam sayıya normalize eder (varsayılan 1000).
 */
export function normalizeLandShareDenominator(raw?: number): number {
  if (raw === undefined || raw === null || !Number.isFinite(raw) || raw < 1) {
    return DEFAULT_LAND_SHARE_DENOMINATOR;
  }
  return Math.max(1, Math.round(raw));
}

function isPlaceholderOwnerTcValue(tc?: string): boolean {
  const cleaned = (tc || '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '—') return true;
  if (/^10{8,9}\d{1,2}$/.test(cleaned)) return true;
  if (/^0+$/.test(cleaned) || /^1+$/.test(cleaned) || cleaned === '12345678901') return true;
  return false;
}

function isPlaceholderOwnerNameValue(name?: string): boolean {
  const cleaned = (name || '').trim().toLocaleLowerCase('tr-TR');
  if (!cleaned) return true;
  return (
    /^kat\s*maliki\s*\d*$/i.test(cleaned) ||
    /^malik\s*\d*$/i.test(cleaned) ||
    /^daire\s*sahibi\s*\d*$/i.test(cleaned) ||
    /^hak\s*sahibi\s*\d*$/i.test(cleaned) ||
    cleaned === 'atanmamış' ||
    cleaned === 'atanmamis' ||
    cleaned === 'müteahhit' ||
    cleaned === 'muteahhit'
  );
}

/**
 * Sözleşme için geçerli T.C. Kimlik No (11 hane) veya Vergi Kimlik No (10 hane) denetimi.
 * Yer tutucu (10000000001, 11111111111, '-', boş vb.) değerler geçersiz sayılır.
 */
export function isValidContractTcOrTaxNo(tc?: string): boolean {
  const raw = (tc || '').trim();
  if (!raw || isPlaceholderOwnerTcValue(raw)) return false;
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 10 && digits.length !== 11) return false;
  if (digits.length === 11 && digits[0] === '0') return false;
  if (isPlaceholderOwnerTcValue(digits)) return false;
  if (/^(\d)\1+$/.test(digits)) return false;
  return true;
}

/**
 * Sözleşme için geçerli telefon numarası denetimi (en az 10 rakam, tekrarlayan sahte rakam değil).
 */
export function isValidContractPhone(phone?: string): boolean {
  const raw = (phone || '').trim();
  if (!raw || raw === '-' || raw === '—') return false;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) return false;
  if (/^(\d)\1+$/.test(digits)) return false;
  return true;
}

/**
 * Bağımsız bölümlerin arsa paylarını brüt alana (m²) göre ağırlıklı hesaplar.
 * - Dükkân / ticari bölümler için ayrı ve ayarlanabilir `shopCoefficient` uygulanır (varsayılan 1.0).
 * - Toplam her zaman TAM olarak `denominator` (varsayılan 1000) olur.
 * - Yuvarlamada en büyük kalan (Largest Remainder / Hamilton) yöntemi kullanılır.
 * - Sıfır, negatif veya NaN alan değerlerinde güvenli eşit ağırlık yedeği devreye girer.
 */
export function calculateWeightedLandShares<T extends WeightedLandShareUnitInput>(
  units: readonly T[],
  options?: {
    denominator?: number;
    shopCoefficient?: number;
  }
): WeightedLandShareResult {
  const denominator = normalizeLandShareDenominator(options?.denominator);
  const shopCoefficient = normalizeShopLandShareCoefficient(options?.shopCoefficient);

  if (!units || units.length === 0) {
    return {
      entries: [],
      byUnitId: new Map(),
      totalNumerator: 0,
      denominator,
      shopCoefficient,
    };
  }

  const rawWeights = units.map((unit) => {
    const safeArea =
      typeof unit.area === 'number' && Number.isFinite(unit.area) && unit.area > 0
        ? unit.area
        : 0;
    const isCommercial = isCommercialUnitType(unit.flatType);
    const coefficient = isCommercial ? shopCoefficient : 1.0;
    return {
      unitId: unit.id,
      area: safeArea,
      isCommercial,
      coefficient,
      effectiveWeight: safeArea * coefficient,
    };
  });

  const totalEffectiveWeight = rawWeights.reduce((sum, w) => sum + w.effectiveWeight, 0);
  const useEqualFallback = !Number.isFinite(totalEffectiveWeight) || totalEffectiveWeight <= 0;
  const safeDenominatorWeight = useEqualFallback ? units.length : totalEffectiveWeight;

  // En büyük kalan (Largest Remainder / Hamilton) yöntemi:
  // Her bölümün tam kota değeri hesaplanır, taban değerleri (Math.floor) atanır ve kalan tam sayı paylar
  // kesirli kalanı en büyük olan bölümlere (eşitlikte sıra sırasına göre deterministik olarak) dağıtılır.
  const exactQuotas = rawWeights.map((w) => {
    const weight = useEqualFallback ? 1 : w.effectiveWeight;
    return (weight / safeDenominatorWeight) * denominator;
  });
  const numerators = exactQuotas.map((q) => Math.max(0, Math.floor(q + 1e-12)));
  const floorSum = numerators.reduce((sum, n) => sum + n, 0);
  const remainder = denominator - floorSum;

  if (remainder > 0) {
    const ranked = exactQuotas
      .map((exact, idx) => ({
        idx,
        frac: exact - numerators[idx],
      }))
      .sort((a, b) => {
        if (Math.abs(b.frac - a.frac) > 1e-12) return b.frac - a.frac;
        return a.idx - b.idx;
      });

    for (let i = 0; i < remainder; i += 1) {
      const target = ranked[i % ranked.length];
      numerators[target.idx] += 1;
    }
  } else if (remainder < 0) {
    // 1e-12 kayan nokta toleransı nadiren fazla +1 üretirse en küçük kalanlı pozitif paydan düş
    let excess = -remainder;
    const rankedAsc = exactQuotas
      .map((exact, idx) => ({
        idx,
        frac: exact - numerators[idx],
      }))
      .sort((a, b) => {
        if (Math.abs(a.frac - b.frac) > 1e-12) return a.frac - b.frac;
        return b.idx - a.idx;
      });
    for (let i = 0; i < rankedAsc.length && excess > 0; i += 1) {
      const idx = rankedAsc[i].idx;
      if (numerators[idx] > 0) {
        numerators[idx] -= 1;
        excess -= 1;
      }
    }
  }

  const entries: WeightedLandShareEntry[] = rawWeights.map((w, idx) => {
    const numerator = numerators[idx];
    return {
      unitId: w.unitId,
      area: w.area,
      isCommercial: w.isCommercial,
      coefficient: w.coefficient,
      effectiveWeight: w.effectiveWeight,
      numerator,
      denominator,
      shareText: `${numerator}/${denominator}`,
    };
  });

  const byUnitId = new Map<number, WeightedLandShareEntry>();
  entries.forEach((entry) => {
    byUnitId.set(entry.unitId, entry);
  });

  const totalNumerator = entries.reduce((sum, e) => sum + e.numerator, 0);

  return {
    entries,
    byUnitId,
    totalNumerator,
    denominator,
    shopCoefficient,
  };
}

function formatOwnerDisplayName(owner: LandownerItem): string {
  const baseName = (owner.name || '').trim();
  const company = (owner.companyName || '').trim();
  if (!baseName) return '';
  return company ? `${baseName} (${company})` : baseName;
}

/**
 * Bağımsız bölüm ile malik eşleşmesini SADECE bağımsız bölümün benzersiz kimliğine (`unit.id`)
 * ve açık `ownerId` bağlantısına (gerekirse bölümün kendi yer tutucu olmayan TC/ad kaydına) göre kurar.
 *
 * KRİTİK: Asla dizi sıra numarasına (`flatIndex`, `nonContractorIdx`, `landowners[i]`) düşmez!
 * Bölüm sırası veya malik listesi sırası değişse bile bağ asla bozulmaz.
 */
export function resolveOwnerForUnitById(
  unit: Pick<FlatCalcResult | FlatItem, 'id' | 'name' | 'tc' | 'isContractorShare'> & {
    ownerId?: string;
    phone?: string;
  },
  rawFlats: readonly FlatItem[],
  landowners: readonly LandownerItem[],
  contractorFlatIds?: readonly number[]
): UnitOwnerIdResolution {
  const contractorSet = new Set<number>(contractorFlatIds || []);
  // SADECE benzersiz id ile kaynak bölümü bul (asla index ile değil)
  const rawFlat = rawFlats.find((f) => f && f.id === unit.id);
  const isContractor = Boolean(
    unit.isContractorShare || rawFlat?.isContractorShare || contractorSet.has(unit.id)
  );

  if (isContractor) {
    const contractorName =
      (rawFlat?.name || unit.name || '').trim() && !isPlaceholderOwnerNameValue(rawFlat?.name || unit.name)
        ? (rawFlat?.name || unit.name || '').trim()
        : 'Müteahhit Payı';
    return {
      unitId: unit.id,
      isContractor: true,
      ownerId: undefined,
      ownerName: contractorName,
      ownerTc: '-',
      ownerPhone: '-',
      matchedLandowner: undefined,
      isUnassigned: false,
    };
  }

  // 1. Birincil eşleşme: bölümün kendi unique id'sine bağlı rawFlat.ownerId -> landowners.find(o => o.id === ownerId)
  const rawOwnerId = (rawFlat?.ownerId || '').trim() || undefined;
  const candidateOwnerId = rawFlat ? rawOwnerId : (unit.ownerId || '').trim() || undefined;
  let matchedOwner: LandownerItem | undefined = candidateOwnerId
    ? landowners.find((o) => o && o.id === candidateOwnerId)
    : undefined;

  const rawFlatExplicitlyUnassigned = Boolean(
    rawFlat &&
      !rawOwnerId &&
      (!rawFlat.name?.trim() ||
        rawFlat.name.trim().toLocaleLowerCase('tr-TR') === 'atanmamış' ||
        rawFlat.name.trim().toLocaleLowerCase('tr-TR') === 'atanmamis')
  );

  // 2. İkincil (sıra bağımsız) eşleşme: yalnızca bölüm açıkça atanmamış değilse ve kendi kaydında yer tutucu olmayan açık TC varsa
  if (!matchedOwner && !rawFlatExplicitlyUnassigned && landowners.length > 0) {
    const unitTc = (rawFlat ? rawFlat.tc || '' : unit.tc || '').trim();
    if (unitTc && !isPlaceholderOwnerTcValue(unitTc)) {
      matchedOwner = landowners.find(
        (o) => o && o.tcOrTaxNo && o.tcOrTaxNo.trim() === unitTc
      );
    }
  }

  // 3. Üçüncül (sıra bağımsız) eşleşme: yalnızca bölüm açıkça atanmamış değilse, stale ownerId taşımıyorsa ve kendi kaydında yer tutucu olmayan açık ad varsa
  if (!matchedOwner && !rawFlatExplicitlyUnassigned && !candidateOwnerId && landowners.length > 0) {
    const unitNameLower = (rawFlat ? rawFlat.name || '' : unit.name || '').trim().toLocaleLowerCase('tr-TR');
    if (unitNameLower && !isPlaceholderOwnerNameValue(unitNameLower)) {
      matchedOwner = landowners.find((o) => {
        if (!o?.name) return false;
        const base = o.name.trim().toLocaleLowerCase('tr-TR');
        const withCompany = formatOwnerDisplayName(o).toLocaleLowerCase('tr-TR');
        return base === unitNameLower || withCompany === unitNameLower;
      });
    }
  }

  // DİKKAT: Sıra numarasına (flatIndex / nonContractorIdx) göre fallback KESİNLİKLE YOKTUR.
  const matchedDisplayName = matchedOwner ? formatOwnerDisplayName(matchedOwner) : '';
  const rawUnitName = (rawFlat ? rawFlat.name || '' : unit.name || '').trim();
  const ownerName = matchedDisplayName || rawUnitName || 'Atanmamış';

  const matchedTc = (matchedOwner?.tcOrTaxNo || '').trim();
  const rawUnitTc = (rawFlat?.tc || unit.tc || '').trim();
  const ownerTc =
    matchedTc && !isPlaceholderOwnerTcValue(matchedTc)
      ? matchedTc
      : rawUnitTc && !isPlaceholderOwnerTcValue(rawUnitTc)
      ? rawUnitTc
      : '-';

  const ownerPhone = (matchedOwner?.phone || unit.phone || '').trim() || '-';

  const isUnassigned = !matchedOwner && (!rawUnitName || isPlaceholderOwnerNameValue(rawUnitName));

  return {
    unitId: unit.id,
    isContractor: false,
    ownerId: matchedOwner?.id || candidateOwnerId,
    ownerName,
    ownerTc,
    ownerPhone,
    matchedLandowner: matchedOwner,
    isUnassigned,
  };
}

/**
 * Sözleşme için Ek-1 hak sahiplerinin zorunlu T.C. Kimlik No ve Telefon bilgilerini denetler.
 * Teklif çıktısında bu denetim zorunlu değildir (yer tutucu adlar kullanılabilir).
 */
export function validateContractOwnerContactRequirements(
  rows: readonly Pick<
    Ek1AnnexRow,
    'flatId' | 'unitTitle' | 'ownerName' | 'ownerTc' | 'ownerPhone' | 'isContractorShare'
  >[]
): ContractContactValidationResult {
  const issues: ContractContactValidationIssue[] = [];
  let missingTcCount = 0;
  let missingPhoneCount = 0;

  rows.forEach((row) => {
    if (row.isContractorShare) return;
    const missingTc = !isValidContractTcOrTaxNo(row.ownerTc);
    const missingPhone = !isValidContractPhone(row.ownerPhone);
    if (missingTc) missingTcCount += 1;
    if (missingPhone) missingPhoneCount += 1;
    if (missingTc || missingPhone) {
      const missingParts: string[] = [];
      if (missingTc) missingParts.push('T.C. Kimlik / Vergi No');
      if (missingPhone) missingParts.push('Telefon');
      issues.push({
        flatId: row.flatId,
        unitTitle: row.unitTitle,
        ownerName: row.ownerName,
        missingTc,
        missingPhone,
        message: `${row.unitTitle} (${row.ownerName}): ${missingParts.join(' ve ')} eksik veya geçersiz.`,
      });
    }
  });

  return {
    isValid: issues.length === 0,
    missingTcCount,
    missingPhoneCount,
    issues,
  };
}

function formatEk1UnitLabels(
  unit: {
    id: number;
    flatType?: FlatItem['flatType'];
    floorNumber?: number;
    hasBasementAnnex?: boolean;
  },
  flatsPerFloor: number
): { unitTitle: string; floorText: string; unitTypeLabel: string } {
  const hasBasementAnnex = Boolean(unit.hasBasementAnnex);
  const safeFlatsPerFloor = Math.max(1, flatsPerFloor || 2);

  const floorText =
    unit.flatType === 'shop' && hasBasementAnnex
      ? 'Zemin + Bodrum Kat'
      : unit.floorNumber !== undefined
      ? unit.floorNumber === 0
        ? 'Zemin Kat'
        : unit.floorNumber < 0
        ? `${Math.abs(unit.floorNumber)}. Bodrum Kat`
        : unit.flatType === 'duplex'
        ? `${unit.floorNumber}. Kat + Çatı Piyesi`
        : `${unit.floorNumber}. Kat`
      : unit.flatType === 'shop'
      ? 'Zemin Kat'
      : unit.flatType === 'basement_shop' || unit.flatType === 'basement_flat'
      ? 'Bodrum Kat'
      : `${Math.ceil(unit.id / safeFlatsPerFloor)}. Kat`;

  const unitTitle =
    unit.flatType === 'basement_shop'
      ? `Bodrum İşyeri ${unit.id}`
      : unit.flatType === 'basement_flat'
      ? `Bodrum Daire ${unit.id}`
      : unit.flatType === 'shop'
      ? hasBasementAnnex
        ? `Dükkan ${unit.id} (Zemin+Bodrum)`
        : `Dükkan ${unit.id}`
      : unit.flatType === 'mansard'
      ? `Daire ${unit.id} (Mansart)`
      : unit.flatType === 'duplex'
      ? `Daire ${unit.id} (Çatı Dubleks)`
      : `Daire ${unit.id}`;

  const unitTypeLabel =
    unit.flatType === 'basement_shop'
      ? 'Bodrum İşyeri'
      : unit.flatType === 'basement_flat'
      ? 'Bodrum Dairesi'
      : unit.flatType === 'shop'
      ? hasBasementAnnex
        ? 'Zemin + Bodrum Eklentili Dükkan'
        : 'Ticari Dükkan'
      : unit.flatType === 'mansard'
      ? 'Mansart Katı'
      : unit.flatType === 'duplex'
      ? 'Çatı Dubleksi'
      : 'Konut';

  return { unitTitle, floorText, unitTypeLabel };
}

/**
 * Ek-1 Hak Sahipleri ve Bağımsız Bölüm Dağılım Listesi'ni her seferinde doğrudan kaynak veriden
 * (params.flats, params.landowners, results.flatResults) anlık olarak üretir.
 * Kayıtlı/önceden saklanmış bir Ek-1 kopyası kullanmaz.
 */
export function buildEk1AnnexRows(
  params: ProjectParams,
  results: CalculationResult,
  options?: {
    denominator?: number;
    shopCoefficient?: number;
  }
): Ek1AnnexBuildResult {
  const rawFlats = Array.isArray(params.flats) ? params.flats : [];
  const landowners = Array.isArray(params.landowners) ? params.landowners : [];
  const resultFlats = Array.isArray(results?.flatResults) ? results.flatResults : [];
  const contractorFlatIds = Array.isArray(params.contractorFlatIds) ? params.contractorFlatIds : [];
  const isContractorShareModel = params.projectModel === 'contractorShare';

  const denominator = normalizeLandShareDenominator(
    options?.denominator ?? params.totalLandShareDenominator ?? DEFAULT_LAND_SHARE_DENOMINATOR
  );
  const shopCoefficient = normalizeShopLandShareCoefficient(
    options?.shopCoefficient ?? params.shopLandShareCoefficient ?? DEFAULT_SHOP_LAND_SHARE_COEFFICIENT
  );

  // Kaynak birim listesi her zaman canlı params.flats (boşsa results.flatResults) üzerinden alınır;
  // finansal sonuçlar yalnızca benzersiz bölüm id'si (r.id === sourceUnit.id) ile eşleştirilir.
  const sourceUnits: Array<FlatItem | FlatCalcResult> =
    rawFlats.length > 0 ? rawFlats : resultFlats;
  const resultByUnitId = new Map<number, FlatCalcResult>();
  resultFlats.forEach((r) => {
    if (r && typeof r.id === 'number') {
      resultByUnitId.set(r.id, r);
    }
  });

  // Her bölümün brüt alanı ve niteliği kendi kaynak kaydından benzersiz id ile alınır
  const shareInputs: WeightedLandShareUnitInput[] = sourceUnits.map((sourceUnit) => {
    const matchedResult = resultByUnitId.get(sourceUnit.id);
    return {
      id: sourceUnit.id,
      area:
        sourceUnit.area !== undefined && Number.isFinite(sourceUnit.area)
          ? sourceUnit.area
          : matchedResult?.area,
      flatType: sourceUnit.flatType || matchedResult?.flatType,
    };
  });

  const weightedShares = calculateWeightedLandShares(shareInputs, {
    denominator,
    shopCoefficient,
  });

  const hasCommercialUnit = shareInputs.some((u) => isCommercialUnitType(u.flatType));

  const rows: Ek1AnnexRow[] = sourceUnits.map((sourceUnit) => {
    const matchedResult = resultByUnitId.get(sourceUnit.id);
    const resolvedOwner = resolveOwnerForUnitById(
      sourceUnit,
      rawFlats,
      landowners,
      contractorFlatIds
    );
    const shareEntry = weightedShares.byUnitId.get(sourceUnit.id);
    const landShareNumerator = shareEntry ? shareEntry.numerator : 0;
    const landShareStr = shareEntry ? shareEntry.shareText : `0/${denominator}`;

    const hasBasementAnnex = Boolean(
      sourceUnit.hasBasementAnnex || matchedResult?.hasBasementAnnex
    );
    const multiFloorLabel = sourceUnit.multiFloorLabel || matchedResult?.multiFloorLabel;

    const { unitTitle, floorText, unitTypeLabel } = formatEk1UnitLabels(
      {
        id: sourceUnit.id,
        flatType: sourceUnit.flatType || matchedResult?.flatType,
        floorNumber:
          sourceUnit.floorNumber !== undefined
            ? sourceUnit.floorNumber
            : matchedResult?.floorNumber,
        hasBasementAnnex,
      },
      params.flatsPerFloor || 2
    );

    const area =
      sourceUnit.area !== undefined && Number.isFinite(sourceUnit.area)
        ? sourceUnit.area
        : matchedResult?.area !== undefined && Number.isFinite(matchedResult.area)
        ? matchedResult.area
        : 0;

    const unitCost = matchedResult?.unitPrice || results?.grossCostPerSqM || 0;
    const grossPay = matchedResult?.grossPay ?? 0;
    const totalDeductions =
      (matchedResult?.downPayment ?? sourceUnit.downPayment ?? 0) +
      (matchedResult?.usedGrant ?? 0) +
      (matchedResult?.usedCredit ?? 0) +
      (matchedResult?.contractorShareDeduction ?? 0);
    const netRemainingDebt = matchedResult?.netRemainingDebt ?? 0;

    const hasValidTc = resolvedOwner.isContractor
      ? true
      : isValidContractTcOrTaxNo(resolvedOwner.ownerTc);
    const hasValidPhone = resolvedOwner.isContractor
      ? true
      : isValidContractPhone(resolvedOwner.ownerPhone);

    return {
      flatId: sourceUnit.id,
      unitTitle,
      floorText,
      ownerId: resolvedOwner.ownerId,
      ownerName: resolvedOwner.ownerName,
      ownerTc: resolvedOwner.ownerTc,
      ownerPhone: resolvedOwner.ownerPhone,
      hasValidTc,
      hasValidPhone,
      unitTypeLabel,
      multiFloorLabel,
      landShareNumerator,
      landShareDenominator: denominator,
      landShareStr,
      area,
      unitCost,
      grossPay,
      totalDeductions,
      grantBlockedByOwnerLimit: matchedResult?.grantBlockedByOwnerLimit,
      grantUsedOnFlatId: matchedResult?.grantUsedOnFlatId,
      creditBlockedByOwnerLimit: matchedResult?.creditBlockedByOwnerLimit,
      creditUsedOnFlatId: matchedResult?.creditUsedOnFlatId,
      isContractorShare: resolvedOwner.isContractor,
      isFreeDelivery:
        isContractorShareModel && !resolvedOwner.isContractor && netRemainingDebt === 0,
      netRemainingDebt,
    };
  });

  const contactValidation = validateContractOwnerContactRequirements(rows);

  return {
    rows,
    totalLandShareNumerator: weightedShares.totalNumerator,
    landShareDenominator: denominator,
    shopLandShareCoefficient: shopCoefficient,
    hasCommercialUnit,
    contactValidation,
  };
}
