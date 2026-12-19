import type { FlatItem, LandownerItem, ProjectParams } from '../types';
import { calculateWeightedLandShares } from './ek1LandShareEngine';

export const SHARE_TOTAL_EPSILON = 0.005;

export interface EffectiveLandownerSharesResult {
  validLandowners: LandownerItem[];
  sharePercentByOwnerId: Map<string, number>;
  totalSharePercent: number;
  isBalancedTo100: boolean;
  hasShareMismatch: boolean;
  isLegacyRoundedEqualDetected: boolean;
}

export interface LandownerRegistrySummary {
  validLandowners: LandownerItem[];
  registeredLandownerCount: number;
  totalIndependentUnitsCount: number;
  ownerUnitsCount: number;
  assignedOwnerUnitsCount: number;
  contractorUnitsCount: number;
  unassignedUnits: FlatItem[];
  unassignedUnitsCount: number;
  sharePercentByOwnerId: Map<string, number>;
  totalLandownerSharePercent: number;
  isShareTotalBalanced: boolean;
  shareTotalMismatch: boolean;
  ownerLandAreaMap: Map<string, number>;
  totalDistributedLandAreaSqm: number;
  ownerUnitCountMap: Map<string, number>;
  ownerUnitAreaMap: Map<string, number>;
  ownerUnitBreakdownMap: Map<string, string[]>;
  landShareDenominator: number;
  unitLandShareByFlatId: Map<number, number>;
  ownerUnitLandShareMap: Map<string, number>;
  contractorUnitsLandShareNumerator: number;
  unassignedUnitsLandShareNumerator: number;
  totalUnitLandShareNumerator: number;
  assignedOwnerUnitsAreaSqm: number;
  contractorUnitsAreaSqm: number;
  unassignedUnitsAreaSqm: number;
  totalIndependentUnitsAreaSqm: number;
  totalConstructionAreaSqm: number;
  commonAreaDifferenceSqm: number;
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

/**
 * Yalnızca geçerli ve benzersiz kimliğe (`id`) sahip kayıtlı malikleri döndürür.
 * Bağımsız bölüm sayısından tamamen bağımsızdır.
 */
export function getValidRegisteredLandowners(
  landowners?: readonly LandownerItem[] | null
): LandownerItem[] {
  if (!Array.isArray(landowners) || landowners.length === 0) return [];
  const seenIds = new Set<string>();
  const valid: LandownerItem[] = [];
  for (const owner of landowners) {
    if (!owner || typeof owner !== 'object') continue;
    const trimmedId = typeof owner.id === 'string' ? owner.id.trim() : '';
    if (!trimmedId || seenIds.has(trimmedId)) continue;
    seenIds.add(trimmedId);
    valid.push(owner);
  }
  return valid;
}

/**
 * Bir malikin gerçek (yuvarlanmamış, tam hassasiyetli) tapu hisse yüzdesini çözümler.
 * Görüntüleme amaçlı yuvarlama burada ASLA uygulanmaz.
 */
export function resolveExactLandownerSharePercent(
  owner: Pick<LandownerItem, 'sharePercent' | 'landShareNumerator' | 'landShareDenominator'>,
  fallbackDenominator: number = 1000
): number {
  if (
    owner.sharePercent !== undefined &&
    Number.isFinite(owner.sharePercent) &&
    owner.sharePercent > 0
  ) {
    return Math.min(100, Math.max(0, owner.sharePercent));
  }
  const den = Math.max(1, Number(owner.landShareDenominator) || fallbackDenominator || 1000);
  if (
    owner.landShareNumerator !== undefined &&
    Number.isFinite(owner.landShareNumerator) &&
    owner.landShareNumerator > 0
  ) {
    return Math.min(100, Math.max(0, (owner.landShareNumerator / den) * 100));
  }
  return 0;
}

/**
 * Eski sürümlerde 2 ondalığa yuvarlanarak kaydedilmiş eşit hisseleri tespit eder
 * (örn. 6 malik × 16.67 = 100.02 veya 3 malik × 33.33 = 99.99).
 * Manuel farklı değerlerde (örn. 60/40 veya 10×6=60) asla tetiklenmez.
 */
export function isLegacyRoundedEqualShareSet(rawShares: readonly number[]): boolean {
  const n = rawShares.length;
  if (n < 2) return false;
  const exactEqual = 100 / n;
  const rounded2Equal = roundTo(exactEqual, 2);
  // 100/n zaten 2 ondalıkta tam bölünüyorsa (örn. 2->50, 4->25, 5->20) artefakt yoktur
  if (Math.abs(rounded2Equal * n - 100) < 1e-9) return false;
  return rawShares.every((pct) => Math.abs(pct - rounded2Equal) < 1e-6);
}

/**
 * Tüm kayıtlı maliklerin gerçek (tam hassasiyetli) hisse oranlarını ve toplam hisseyi hesaplar.
 * - Eşit hisselerde (100/N) toplam tam 100'dür; 100.02 gibi yuvarlama sapması oluşmaz.
 */
export function resolveEffectiveLandownerShares(
  landowners?: readonly LandownerItem[] | null,
  fallbackDenominator: number = 1000
): EffectiveLandownerSharesResult {
  const validLandowners = getValidRegisteredLandowners(landowners);
  const sharePercentByOwnerId = new Map<string, number>();

  if (validLandowners.length === 0) {
    return {
      validLandowners,
      sharePercentByOwnerId,
      totalSharePercent: 0,
      isBalancedTo100: true,
      hasShareMismatch: false,
      isLegacyRoundedEqualDetected: false,
    };
  }

  const rawShares = validLandowners.map((owner) =>
    resolveExactLandownerSharePercent(owner, fallbackDenominator)
  );
  const isLegacyRoundedEqualDetected = isLegacyRoundedEqualShareSet(rawShares);
  const exactEqual = 100 / validLandowners.length;

  let rawTotal = 0;
  validLandowners.forEach((owner, idx) => {
    const effectivePct = isLegacyRoundedEqualDetected ? exactEqual : rawShares[idx];
    sharePercentByOwnerId.set(owner.id, effectivePct);
    rawTotal += effectivePct;
  });

  // IEEE-754 kayan nokta gürültüsünü temizle (örn. 6 * (100/6) = 100.00000000000001 -> 100)
  const totalSharePercent = roundTo(rawTotal, 6);
  const isBalancedTo100 = Math.abs(totalSharePercent - 100) <= SHARE_TOTAL_EPSILON;

  return {
    validLandowners,
    sharePercentByOwnerId,
    totalSharePercent: isBalancedTo100 ? 100 : totalSharePercent,
    isBalancedTo100,
    hasShareMismatch: !isBalancedTo100,
    isLegacyRoundedEqualDetected,
  };
}

/**
 * Pozitif ağırlıkları tam sayı paydaya (örn. 1000) Hamilton (en büyük kalan) yöntemiyle
 * toplamı tam `targetTotal` olacak şekilde dağıtır.
 */
export function distributeIntegerTotalByWeights(
  weights: readonly number[],
  targetTotal: number
): number[] {
  const count = weights.length;
  const safeTarget = Math.max(0, Math.round(Number(targetTotal) || 0));
  if (count === 0) return [];
  if (safeTarget === 0) return weights.map(() => 0);

  const safeWeights = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const weightSum = safeWeights.reduce((sum, w) => sum + w, 0);
  if (weightSum <= 0) {
    return weights.map(() => 0);
  }

  const exactValues = safeWeights.map((w) => (w / weightSum) * safeTarget);
  const floors = exactValues.map((v) => Math.floor(v));
  const remainder = safeTarget - floors.reduce((sum, v) => sum + v, 0);

  if (remainder > 0) {
    const ranked = exactValues
      .map((exact, idx) => ({
        idx,
        frac: exact - floors[idx],
        positive: safeWeights[idx] > 0,
      }))
      .filter((item) => item.positive)
      .sort((a, b) => {
        if (Math.abs(b.frac - a.frac) > 1e-12) return b.frac - a.frac;
        return a.idx - b.idx;
      });

    for (let i = 0; i < remainder && i < ranked.length; i += 1) {
      floors[ranked[i].idx] += 1;
    }
  }

  return floors;
}

/**
 * Her malikin arsa payını (m²) toplam parsel alanı ve gerçek hisse oranı üzerinden hesaplar.
 * Hisseler toplamı %100 olduğunda tüm maliklerin arsa payları toplamı parsel alanına TAM eşittir
 * ve yuvarlama farkları ±0.01 m² sınırında kontrollü dengelenir.
 */
export function computeBalancedLandownerLandAreasPrecise(
  landowners: readonly LandownerItem[],
  landArea: number,
  fallbackDenominator: number = 1000
): Map<string, number> {
  const result = new Map<string, number>();
  const validOwners = getValidRegisteredLandowners(landowners);
  const safeLandArea = Number.isFinite(landArea) && landArea > 0 ? roundTo(landArea, 2) : 0;

  if (validOwners.length === 0 || safeLandArea <= 0) {
    validOwners.forEach((o) => result.set(o.id, 0));
    return result;
  }

  const effective = resolveEffectiveLandownerShares(validOwners, fallbackDenominator);
  const pcts = validOwners.map((o) => effective.sharePercentByOwnerId.get(o.id) ?? 0);
  const rawTotalPct = pcts.reduce((sum, p) => sum + p, 0);
  const isExact100 = Math.abs(rawTotalPct - 100) <= 0.05;

  const targetHundredths = Math.round(safeLandArea * 100);
  const exactHundredths = pcts.map((pct) => {
    if (pct <= 0) return 0;
    const normalizedPct = isExact100 && rawTotalPct > 0 ? (pct / rawTotalPct) * 100 : pct;
    return safeLandArea * normalizedPct; // (safeLandArea * (pct / 100)) * 100
  });

  const roundedHundredths = exactHundredths.map((val) => (val > 0 ? Math.round(val) : 0));

  if (isExact100) {
    const positiveIndices: number[] = [];
    pcts.forEach((p, idx) => {
      if (p > 0) positiveIndices.push(idx);
    });

    const sumRounded = roundedHundredths.reduce((sum, v) => sum + v, 0);
    const diff = targetHundredths - sumRounded;

    if (diff !== 0 && positiveIndices.length > 0) {
      if (Math.abs(diff) === 1) {
        const lastIdx = positiveIndices[positiveIndices.length - 1];
        roundedHundredths[lastIdx] = Math.max(0, roundedHundredths[lastIdx] + diff);
      } else {
        // |diff| > 1: Yuvarlama hatası en büyük olan kayıtlardan başlayarak ±0.01 m² kontrollü dengeleme
        const step = diff > 0 ? 1 : -1;
        let remaining = Math.abs(diff);
        const ordered = [...positiveIndices].sort((a, b) => {
          const errA = exactHundredths[a] - roundedHundredths[a];
          const errB = exactHundredths[b] - roundedHundredths[b];
          const scoreA = step > 0 ? errA : -errA;
          const scoreB = step > 0 ? errB : -errB;
          if (Math.abs(scoreB - scoreA) > 1e-12) return scoreB - scoreA;
          return b - a;
        });

        let cursor = 0;
        let guard = 0;
        while (remaining > 0 && guard < ordered.length * 4) {
          const targetIdx = ordered[cursor % ordered.length];
          if (step > 0 || roundedHundredths[targetIdx] > 0) {
            roundedHundredths[targetIdx] += step;
            remaining -= 1;
          }
          cursor += 1;
          guard += 1;
        }
      }
    }
  }

  validOwners.forEach((owner, idx) => {
    result.set(owner.id, roundedHundredths[idx] / 100);
  });

  return result;
}

/**
 * Kayıtlı malik hisse oranını arayüzde gösterim amaçlı 2 ondalık basamakla formatlar.
 * Örn: 16.666666... -> "16,67", 25 -> "25", 12.5 -> "12,50".
 * Hesaplamadaki gerçek değeri kesinlikle değiştirmez.
 */
export function formatOwnerSharePercentDisplay(exactPercent: number): string {
  if (!Number.isFinite(exactPercent) || exactPercent <= 0) return '0';
  const rounded2 = roundTo(exactPercent, 2);
  const isExactInt = Math.abs(exactPercent - Math.round(exactPercent)) < 1e-6;
  return rounded2.toLocaleString('tr-TR', {
    minimumFractionDigits: isExactInt ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Toplam hisse oranını arayüzde gösterim amaçlı formatlar.
 * Tam %100 için her zaman "100" döndürür; sapma varsa 2 ondalığa kadar gösterir.
 */
export function formatTotalSharePercentDisplay(totalPercent: number): string {
  if (!Number.isFinite(totalPercent) || totalPercent <= 0) return '0';
  if (Math.abs(totalPercent - 100) <= SHARE_TOTAL_EPSILON) return '100';
  const rounded2 = roundTo(totalPercent, 2);
  const isInt = Math.abs(rounded2 - Math.round(rounded2)) < 1e-6;
  return rounded2.toLocaleString('tr-TR', {
    minimumFractionDigits: isInt ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Parsel / arsa payı alanını (m²) Türkçe iki ondalıklı formatta döndürür (örn. 388,67).
 */
export function formatLandAreaSqmDisplay(sqm: number): string {
  const safe = Number.isFinite(sqm) ? roundTo(sqm, 2) : 0;
  return safe.toLocaleString('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatUnitShortTitle(flat: Pick<FlatItem, 'id' | 'flatType'>): string {
  switch (flat.flatType) {
    case 'basement_shop':
      return `Bodrum İşyeri ${flat.id}`;
    case 'shop':
      return `Dükkan ${flat.id}`;
    case 'basement_flat':
      return `Bodrum Daire ${flat.id}`;
    case 'mansard':
      return `Mansart ${flat.id}`;
    case 'duplex':
      return `Dubleks ${flat.id}`;
    default:
      return `Daire ${flat.id}`;
  }
}

/**
 * 4. Aşama Malik Kayıt Defteri, Tahsis ve Paylaşım modülünün tek gerçek kaynak özetini üretir.
 * - Kayıtlı malik sayısı ile bağımsız bölüm sayısını tamamen ayrı hesaplar.
 * - Tahsisli, müteahhit ve tahsis edilmemiş bağımsız bölümleri eksiksiz ayrıştırır.
 * - Bağımsız bölümler toplam alanı ile toplam inşaat alanı (ortak alan farkı dahil) ayrımını korur.
 */
export function buildLandownerRegistrySummary(
  params: Pick<
    ProjectParams,
    | 'landowners'
    | 'flats'
    | 'contractorFlatIds'
    | 'landArea'
    | 'totalLandShareDenominator'
    | 'shopLandShareCoefficient'
  >,
  totalConstructionAreaSqm: number = 0
): LandownerRegistrySummary {
  const denom = Math.max(1, Number(params.totalLandShareDenominator) || 1000);
  const contractorSet = new Set<number>(params.contractorFlatIds || []);
  const flats = Array.isArray(params.flats) ? params.flats : [];

  const shareResolution = resolveEffectiveLandownerShares(params.landowners, denom);
  const validLandowners = shareResolution.validLandowners;
  const validOwnerIdSet = new Set(validLandowners.map((o) => o.id));

  const weightedUnitShares = calculateWeightedLandShares(flats, {
    denominator: denom,
    shopCoefficient: params.shopLandShareCoefficient,
  });
  const unitLandShareByFlatId = new Map<number, number>();
  weightedUnitShares.entries.forEach((entry) => {
    unitLandShareByFlatId.set(entry.unitId, entry.numerator);
  });

  const ownerLandAreaMap = computeBalancedLandownerLandAreasPrecise(
    validLandowners,
    params.landArea || 0,
    denom
  );

  let rawDistributedLandSqm = 0;
  ownerLandAreaMap.forEach((sqm) => {
    rawDistributedLandSqm += sqm;
  });
  const totalDistributedLandAreaSqm = roundTo(rawDistributedLandSqm, 2);

  const ownerUnitCountMap = new Map<string, number>();
  const ownerUnitAreaMap = new Map<string, number>();
  const ownerUnitBreakdownMap = new Map<string, string[]>();
  const ownerUnitLandShareMap = new Map<string, number>();
  const unassignedUnits: FlatItem[] = [];

  let ownerUnitsCount = 0;
  let assignedOwnerUnitsCount = 0;
  let contractorUnitsCount = 0;
  let assignedOwnerUnitsAreaRaw = 0;
  let contractorUnitsAreaRaw = 0;
  let unassignedUnitsAreaRaw = 0;
  let contractorUnitsLandShareNumerator = 0;
  let unassignedUnitsLandShareNumerator = 0;

  for (const flat of flats) {
    const areaVal = Math.max(0, Number(flat.area) || 0);
    const unitShareNum = unitLandShareByFlatId.get(flat.id) ?? 0;
    const isContractor = Boolean(flat.isContractorShare) || contractorSet.has(flat.id);

    if (isContractor) {
      contractorUnitsCount += 1;
      contractorUnitsAreaRaw += areaVal;
      contractorUnitsLandShareNumerator += unitShareNum;
      continue;
    }

    ownerUnitsCount += 1;
    const ownerId = typeof flat.ownerId === 'string' ? flat.ownerId.trim() : '';

    if (ownerId && validOwnerIdSet.has(ownerId)) {
      assignedOwnerUnitsCount += 1;
      assignedOwnerUnitsAreaRaw += areaVal;
      ownerUnitCountMap.set(ownerId, (ownerUnitCountMap.get(ownerId) || 0) + 1);
      ownerUnitAreaMap.set(
        ownerId,
        roundTo((ownerUnitAreaMap.get(ownerId) || 0) + areaVal, 2)
      );
      // Çoklu bölüm sahibi malikte arsa payları toplanır, tek malik kaydı korunur
      ownerUnitLandShareMap.set(
        ownerId,
        (ownerUnitLandShareMap.get(ownerId) || 0) + unitShareNum
      );
      const list = ownerUnitBreakdownMap.get(ownerId) || [];
      list.push(
        `${formatUnitShortTitle(flat)} (${areaVal.toLocaleString('tr-TR', {
          maximumFractionDigits: 2,
        })} m² · ${unitShareNum}/${denom})`
      );
      ownerUnitBreakdownMap.set(ownerId, list);
    } else {
      unassignedUnits.push(flat);
      unassignedUnitsAreaRaw += areaVal;
      unassignedUnitsLandShareNumerator += unitShareNum;
    }
  }

  const assignedOwnerUnitsAreaSqm = roundTo(assignedOwnerUnitsAreaRaw, 2);
  const contractorUnitsAreaSqm = roundTo(contractorUnitsAreaRaw, 2);
  const unassignedUnitsAreaSqm = roundTo(unassignedUnitsAreaRaw, 2);
  const totalIndependentUnitsAreaSqm = roundTo(
    assignedOwnerUnitsAreaRaw + contractorUnitsAreaRaw + unassignedUnitsAreaRaw,
    2
  );
  const safeConstructionArea =
    Number.isFinite(totalConstructionAreaSqm) && totalConstructionAreaSqm > 0
      ? roundTo(totalConstructionAreaSqm, 2)
      : 0;
  const commonAreaDifferenceSqm =
    safeConstructionArea > 0
      ? roundTo(safeConstructionArea - totalIndependentUnitsAreaSqm, 2)
      : 0;

  return {
    validLandowners,
    registeredLandownerCount: validLandowners.length,
    totalIndependentUnitsCount: flats.length,
    ownerUnitsCount,
    assignedOwnerUnitsCount,
    contractorUnitsCount,
    unassignedUnits,
    unassignedUnitsCount: unassignedUnits.length,
    sharePercentByOwnerId: shareResolution.sharePercentByOwnerId,
    totalLandownerSharePercent: shareResolution.totalSharePercent,
    isShareTotalBalanced: shareResolution.isBalancedTo100,
    shareTotalMismatch: shareResolution.hasShareMismatch,
    ownerLandAreaMap,
    totalDistributedLandAreaSqm,
    ownerUnitCountMap,
    ownerUnitAreaMap,
    ownerUnitBreakdownMap,
    landShareDenominator: denom,
    unitLandShareByFlatId,
    ownerUnitLandShareMap,
    contractorUnitsLandShareNumerator,
    unassignedUnitsLandShareNumerator,
    totalUnitLandShareNumerator: weightedUnitShares.totalNumerator,
    assignedOwnerUnitsAreaSqm,
    contractorUnitsAreaSqm,
    unassignedUnitsAreaSqm,
    totalIndependentUnitsAreaSqm,
    totalConstructionAreaSqm: safeConstructionArea,
    commonAreaDifferenceSqm,
  };
}
