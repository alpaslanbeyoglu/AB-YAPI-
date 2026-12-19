import {
ProjectParams,
BuildingModelParams,
ProposalStatus,
OfferMeta,
FlatItem,
FlatCalcResult,
LandownerItem,
CalculationResult,
RoofType,
PolygonPoint,
} from '../types';
import {
calculateCantileverDetails,
calculateFlatCount,
synchronizeFlats,
resolveCanonicalFlatOwnerIdentity,
resolveLandownerSharePercent,
computeBalancedLandownerLandAreas,
} from './calculatorEngine';
import {
distributeIntegerTotalByWeights,
getValidRegisteredLandowners,
resolveEffectiveLandownerShares,
} from './landownerRegistryEngine';
import {
calculateFootprint,
calculatePolygonArea
} from './footprintUtils';
import {
appendOfferStatusHistory,
buildInitializedOfferMeta,
} from './customerOfferBoundary';
import { getSafeProjectKey } from './syncKeys';
import {
getSpecificationFlatConsentStatus,
SpecificationConsentStatus,
} from './cfoAndReportHelpers';
import {
calculateWeightedLandShares,
resolveOwnerForUnitById,
} from './ek1LandShareEngine';

const ACCEPTED_PROPOSAL_STATUSES: ReadonlySet<ProposalStatus> = new Set<ProposalStatus>([
  'accepted',
  'contracted',
  'active_site',
]);

/**
 * K-3: Teklif durumu ('accepted' | 'contracted' | 'active_site') ve isOfferAccepted
 * bayrağından tutarlı teklif kabul durumunu türetir.
 */
function isAcceptedProposalStatus(status?: ProposalStatus | null): boolean {
  return Boolean(status && ACCEPTED_PROPOSAL_STATUSES.has(status));
}

export function resolveEffectiveOfferAccepted(
  params: Pick<ProjectParams, 'isOfferAccepted' | 'proposalStatus'>
): boolean {
  if (isAcceptedProposalStatus(params.proposalStatus)) {
    return true;
  }
  return Boolean(params.isOfferAccepted);
}

/**
 * K-3: Mevcut projeden anlamlı proposalStatus değerini çözer.
 * Eğer proposalStatus tanımlıysa onu korur; yalnızca isOfferAccepted=true olan eski
 * kayıtlarda 'accepted' olarak yorumlar.
 */
export function resolveEffectiveProposalStatus(
  params: Pick<ProjectParams, 'isOfferAccepted' | 'proposalStatus'>
): ProposalStatus {
  if (params.proposalStatus) {
    if (
      params.isOfferAccepted &&
      !isAcceptedProposalStatus(params.proposalStatus) &&
      params.proposalStatus === 'draft'
    ) {
      return 'accepted';
    }
    return params.proposalStatus;
  }
  return params.isOfferAccepted ? 'accepted' : 'draft';
}

/**
 * K-3: Şantiye veya üst çubuk üzerinden "Teklif Kabul Edildi / Değerlendirmede" veya
 * doğrudan durum geçişi yapıldığında isOfferAccepted, proposalStatus ve offerMeta.statusHistory
 * alanlarını mevcut geçmişi silmeden atomik olarak üretir.
 */
export function buildOfferAcceptanceTransitionPatch(
  params: ProjectParams,
  nextAccepted: boolean,
  options?: {
    companyName?: string;
    targetAcceptedStatus?: 'accepted' | 'contracted' | 'active_site';
    targetUnacceptedStatus?: 'draft' | 'in_review' | 'presented';
    note?: string;
  }
): Pick<ProjectParams, 'isOfferAccepted' | 'proposalStatus' | 'offerMeta'> {
  const prevStatus: ProposalStatus = params.proposalStatus || (params.isOfferAccepted ? 'accepted' : 'draft');

  let nextStatus: ProposalStatus;
  if (nextAccepted) {
    if (options?.targetAcceptedStatus) {
      nextStatus = options.targetAcceptedStatus;
    } else if (isAcceptedProposalStatus(prevStatus)) {
      nextStatus = prevStatus;
    } else {
      nextStatus = 'accepted';
    }
  } else {
    if (options?.targetUnacceptedStatus) {
      nextStatus = options.targetUnacceptedStatus;
    } else if (!isAcceptedProposalStatus(prevStatus)) {
      nextStatus = prevStatus;
    } else {
      // Geçmişte 'presented' veya 'in_review' varsa ona, yoksa 'in_review' durumuna dön
      const history = params.offerMeta?.statusHistory || [];
      let fallbackStatus: ProposalStatus = 'in_review';
      for (let i = history.length - 1; i >= 0; i--) {
        const candidate = history[i].fromStatus;
        if (candidate === 'presented' || candidate === 'in_review' || candidate === 'draft') {
          fallbackStatus = candidate;
          break;
        }
      }
      nextStatus = fallbackStatus;
    }
  }

  let nextOfferMeta: OfferMeta | undefined = params.offerMeta;
  if (prevStatus !== nextStatus) {
    nextOfferMeta = appendOfferStatusHistory(
      params,
      options?.companyName,
      prevStatus,
      nextStatus,
      options?.note ||
        (nextAccepted
          ? 'Şantiye / süreç ekranından teklif onaylandı'
          : 'Teklif değerlendirme aşamasına alındı')
    );
  } else if (params.offerMeta) {
    nextOfferMeta = buildInitializedOfferMeta(params, options?.companyName);
  }

  return {
    isOfferAccepted: nextAccepted,
    proposalStatus: nextStatus,
    ...(nextOfferMeta ? { offerMeta: nextOfferMeta } : {}),
  };
}

/**
 * K-3: Doğrudan ProposalStatus seçildiğinde (Header veya OfferTab) isOfferAccepted,
 * proposalStatus ve offerMeta.statusHistory alanlarını tutarlı şekilde üretir.
 */
export function buildProposalStatusChangePatch(
  params: ProjectParams,
  newStatus: ProposalStatus,
  options?: {
    companyName?: string;
    note?: string;
  }
): Pick<ProjectParams, 'isOfferAccepted' | 'proposalStatus' | 'offerMeta'> {
  const prevStatus: ProposalStatus = params.proposalStatus || (params.isOfferAccepted ? 'accepted' : 'draft');
  const isAccepted = isAcceptedProposalStatus(newStatus);

  const nextOfferMeta =
    prevStatus !== newStatus
      ? appendOfferStatusHistory(
          params,
          options?.companyName,
          prevStatus,
          newStatus,
          options?.note || `Teklif durumu "${newStatus}" olarak güncellendi`
        )
      : params.offerMeta
      ? buildInitializedOfferMeta(params, options?.companyName)
      : undefined;

  return {
    proposalStatus: newStatus,
    isOfferAccepted: isAccepted,
    ...(nextOfferMeta ? { offerMeta: nextOfferMeta } : {}),
  };
}

/**
 * K-4: contractorFlatIds listesini doğrular (1..totalFlats aralığında tam sayı, tekil)
 * ve gerektiğinde flats[].isContractorShare bayraklarıyla senkronize eder.
 */
export function sanitizeContractorFlatIds(
  rawIds: readonly number[] | undefined,
  totalFlats: number
): number[] {
  if (!Array.isArray(rawIds) || totalFlats <= 0) return [];
  const seen = new Set<number>();
  const valid: number[] = [];
  for (const rawId of rawIds) {
    const id = Number(rawId);
    if (Number.isInteger(id) && id >= 1 && id <= totalFlats && !seen.has(id)) {
      seen.add(id);
      valid.push(id);
    }
  }
  return valid;
}

function syncFlatsContractorShareFlags(
  flats: FlatItem[],
  sanitizedContractorIds: readonly number[]
): FlatItem[] {
  const idSet = new Set<number>(sanitizedContractorIds);
  let ownerIdx = 0;
  return flats.map((flat) => {
    const isContractor = idSet.has(flat.id);
    if (isContractor) {
      const nextName =
        !flat.name || isPlaceholderOwnerName(flat.name) || flat.name.trim() === 'Müteahhit'
          ? 'Müteahhit'
          : flat.name;
      return {
        ...flat,
        isContractorShare: true,
        ownerId: undefined,
        name: nextName,
      };
    }
    ownerIdx += 1;
    const nextName =
      !flat.name ||
      flat.name.trim() === 'Müteahhit' ||
      flat.name.trim() === 'Hak sahibi' ||
      flat.name.trim() === 'Hak Sahibi'
        ? `Malik ${ownerIdx}`
        : flat.name;
    if (flat.isContractorShare === false && flat.name === nextName) {
      return flat;
    }
    return {
      ...flat,
      isContractorShare: false,
      name: nextName,
    };
  });
}

/**
 * Y-4: roofType ve roofAtticType alanlarının birbirleriyle ve eski kayıtlarla tutarlı
 * kalmasını sağlayan yardımcı fonksiyon.
 */
function resolveSynchronizedRoofAndAtticType(
  prev: Pick<ProjectParams, 'roofType' | 'roofAtticType'>,
  updates: Partial<Pick<ProjectParams, 'roofType' | 'roofAtticType'>>
): {
  roofType: RoofType;
  roofAtticType?: 'independent' | 'duplex_unified';
} {
  const roofExplicit = Object.prototype.hasOwnProperty.call(updates, 'roofType') && updates.roofType !== undefined;
  const atticExplicit =
    Object.prototype.hasOwnProperty.call(updates, 'roofAtticType') && updates.roofAtticType !== undefined;

  let nextRoofType: RoofType = (updates.roofType || prev.roofType || 'gable') as RoofType;
  let nextAtticType: 'independent' | 'duplex_unified' | undefined =
    updates.roofAtticType !== undefined ? updates.roofAtticType : prev.roofAtticType;

  if (roofExplicit && !atticExplicit) {
    if (nextRoofType === 'mansard') {
      nextAtticType = 'independent';
    } else if (nextRoofType === 'duplex') {
      nextAtticType = 'duplex_unified';
    } else {
      // 'gable' veya 'flat' çatı tiplerinde roofAtticType geçerli bir alt seçenek değildir; temizle
      nextAtticType = undefined;
    }
  } else if (atticExplicit && !roofExplicit) {
    if (nextAtticType === 'independent' && (prev.roofType === 'duplex' || prev.roofType === 'mansard')) {
      nextRoofType = 'mansard';
      nextAtticType = 'independent';
    } else if (nextAtticType === 'duplex_unified' && (prev.roofType === 'mansard' || prev.roofType === 'duplex')) {
      nextRoofType = 'duplex';
      nextAtticType = 'duplex_unified';
    } else if (prev.roofType !== 'mansard' && prev.roofType !== 'duplex') {
      nextAtticType = undefined;
    }
  } else if (roofExplicit && atticExplicit) {
    if (nextRoofType === 'mansard') {
      nextAtticType = 'independent';
    } else if (nextRoofType === 'duplex') {
      nextAtticType = 'duplex_unified';
    } else {
      nextAtticType = undefined;
    }
  } else {
    if (nextRoofType === 'mansard') {
      nextAtticType = 'independent';
    } else if (nextRoofType === 'duplex') {
      nextAtticType = 'duplex_unified';
    } else {
      nextAtticType = undefined;
    }
  }

  return {
    roofType: nextRoofType,
    roofAtticType: nextAtticType,
  };
}

type FlatUnitCategory = 'basement' | 'shop' | 'residential';

function getFlatUnitCategory(flat: Partial<FlatItem>): FlatUnitCategory {
  if (
    flat.flatType === 'basement_shop' ||
    flat.flatType === 'basement_flat' ||
    (flat.floorNumber !== undefined && flat.floorNumber < 0)
  ) {
    return 'basement';
  }
  if (flat.flatType === 'shop') {
    return 'shop';
  }
  return 'residential';
}

function isAutoGeneratedDefaultFlatName(name: string | undefined, id: number | undefined): boolean {
  if (!name) return true;
  const trimmed = name.trim();
  if (!trimmed) return true;
  if (id !== undefined) {
    const defaultsForId = [
      `Malik ${id}`,
      `Kat Maliki ${id}`,
      `Dükkan ${id}`,
      `Bodrum Ticari İşyeri ${id}`,
      `Bodrum Daire ${id}`,
      `Daire ${id}`,
    ];
    if (defaultsForId.some((d) => d.toLocaleLowerCase('tr-TR') === trimmed.toLocaleLowerCase('tr-TR'))) {
      return true;
    }
  }
  return /^(malik|kat maliki|dükkan|dukkan|bodrum ticari işyeri|bodrum daire)\s+\d+$/i.test(trimmed);
}

function isAutoGeneratedDefaultFlatTc(tc: string | undefined, id: number | undefined): boolean {
  if (!tc) return true;
  const trimmed = tc.trim();
  if (!trimmed) return true;
  if (id !== undefined && trimmed === `1000000000${id}`) return true;
  return /^1000000000\d+$/.test(trimmed);
}

function scalePolygonPointsToTargetArea(
  points: readonly PolygonPoint[],
  targetArea: number
): PolygonPoint[] {
  const currentArea = calculatePolygonArea([...points]);
  if (currentArea <= 0 || targetArea <= 0) {
    return [...points];
  }
  const factor = Math.sqrt(targetArea / currentArea);
  return points.map((pt) => ({
    ...pt,
    x: Math.round(pt.x * factor * 100) / 100,
    y: Math.round(pt.y * factor * 100) / 100,
  }));
}

/**
 * Y-5: Yeni bağımsız bölüm eklenirken veya kat/ünite dağılımı değişirken mevcut dairelerin
 * manuel alan (area), arsa payı (landShareNumerator), malik (ownerId, name, tc) ve finansal
 * verilerini kategori sırasına göre koruyan saf yardımcı fonksiyon.
 */
function preserveExistingFlatsOnSynchronize(
  sourceFlats: readonly FlatItem[] | undefined,
  synchronizedFlats: readonly FlatItem[],
  options?: {
    shopParamsChanged?: boolean;
    prevDefaultResidentialArea?: number;
    prevDefaultGroundResidentialArea?: number;
    prevDefaultDuplexArea?: number;
    prevDefaultMansardArea?: number;
    prevDefaultBasementArea?: number;
    geometryAreaChanged?: boolean;
    flatsPerFloorChanged?: boolean;
  }
): FlatItem[] {
  if (!Array.isArray(sourceFlats) || sourceFlats.length === 0) {
    return [...synchronizedFlats];
  }

  const sourceByCategory: Record<FlatUnitCategory, FlatItem[]> = {
    basement: [],
    shop: [],
    residential: [],
  };
  for (const flat of sourceFlats) {
    if (!flat) continue;
    sourceByCategory[getFlatUnitCategory(flat)].push(flat);
  }

  const syncBasementCount = synchronizedFlats.filter(
    (f) => getFlatUnitCategory(f) === 'basement'
  ).length;
  const syncShopCount = synchronizedFlats.filter(
    (f) => getFlatUnitCategory(f) === 'shop'
  ).length;

  const prefixCountsShifted =
    sourceByCategory.basement.length !== syncBasementCount ||
    sourceByCategory.shop.length !== syncShopCount;

  const catIndex: Record<FlatUnitCategory, number> = {
    basement: 0,
    shop: 0,
    residential: 0,
  };

  return synchronizedFlats.map((syncFlat) => {
    const cat = getFlatUnitCategory(syncFlat);
    const idxInCat = catIndex[cat]++;

    const existingFlat = !prefixCountsShifted
      ? sourceFlats.find((f) => f.id === syncFlat.id && getFlatUnitCategory(f) === cat) ||
        sourceByCategory[cat][idxInCat]
      : sourceByCategory[cat][idxInCat];

    if (!existingFlat) {
      return syncFlat;
    }

    const idShifted = existingFlat.id !== syncFlat.id;
    const preservedName =
      idShifted && isAutoGeneratedDefaultFlatName(existingFlat.name, existingFlat.id)
        ? syncFlat.name
        : existingFlat.name || syncFlat.name;

    const preservedTc =
      idShifted && isAutoGeneratedDefaultFlatTc(existingFlat.tc, existingFlat.id)
        ? syncFlat.tc
        : existingFlat.tc || syncFlat.tc;

    const shopAnnexChanged =
      cat === 'shop' &&
      (Boolean(options?.shopParamsChanged) ||
        Boolean(existingFlat.hasBasementAnnex) !== Boolean(syncFlat.hasBasementAnnex) ||
        (syncFlat.groundFloorArea !== undefined &&
          existingFlat.groundFloorArea !== undefined &&
          syncFlat.groundFloorArea !== existingFlat.groundFloorArea) ||
        (syncFlat.basementAnnexArea !== undefined &&
          existingFlat.basementAnnexArea !== undefined &&
          syncFlat.basementAnnexArea !== existingFlat.basementAnnexArea));

    const prevCandidateAutoAreas =
      cat === 'residential'
        ? [
            options?.prevDefaultResidentialArea,
            options?.prevDefaultGroundResidentialArea,
            options?.prevDefaultDuplexArea,
            options?.prevDefaultMansardArea,
          ].filter((v): v is number => v !== undefined && v > 0)
        : cat === 'basement'
        ? [options?.prevDefaultBasementArea].filter((v): v is number => v !== undefined && v > 0)
        : [];
    const existingMatchedPrevAutoArea =
      Boolean(options?.geometryAreaChanged) &&
      existingFlat.area !== undefined &&
      prevCandidateAutoAreas.some((expected) => Math.abs(existingFlat.area - expected) <= 0.15);

    const shouldRefreshAreaFromTemplate =
      shopAnnexChanged ||
      existingMatchedPrevAutoArea ||
      (cat === 'residential' && Boolean(options?.flatsPerFloorChanged));

    const preservedArea =
      !shouldRefreshAreaFromTemplate && existingFlat.area !== undefined && existingFlat.area > 0
        ? existingFlat.area
        : syncFlat.area;

    const preservedLandShareNum =
      !shouldRefreshAreaFromTemplate &&
      existingFlat.landShareNumerator !== undefined &&
      existingFlat.landShareNumerator > 0
        ? existingFlat.landShareNumerator
        : syncFlat.landShareNumerator;

    return {
      ...syncFlat,
      name: preservedName,
      tc: preservedTc,
      ownerId: existingFlat.ownerId !== undefined ? existingFlat.ownerId : syncFlat.ownerId,
      area: preservedArea,
      hasBasementAnnex: syncFlat.hasBasementAnnex,
      groundFloorArea: syncFlat.groundFloorArea,
      basementAnnexArea: syncFlat.basementAnnexArea,
      multiFloorLabel: syncFlat.multiFloorLabel,
      landShareNumerator: preservedLandShareNum,
      landShareDenominator:
        existingFlat.landShareDenominator !== undefined
          ? existingFlat.landShareDenominator
          : syncFlat.landShareDenominator,
      useTransformationCredit:
        existingFlat.useTransformationCredit !== undefined
          ? existingFlat.useTransformationCredit
          : syncFlat.useTransformationCredit,
      useGrant: existingFlat.useGrant !== undefined ? existingFlat.useGrant : syncFlat.useGrant,
      useCredit: existingFlat.useCredit !== undefined ? existingFlat.useCredit : syncFlat.useCredit,
      downPayment:
        existingFlat.downPayment !== undefined ? existingFlat.downPayment : syncFlat.downPayment,
      salePrice: existingFlat.salePrice !== undefined ? existingFlat.salePrice : syncFlat.salePrice,
      manualUnitPrice:
        existingFlat.manualUnitPrice !== undefined
          ? existingFlat.manualUnitPrice
          : syncFlat.manualUnitPrice,
      serefiyeMultiplier:
        existingFlat.serefiyeMultiplier !== undefined
          ? existingFlat.serefiyeMultiplier
          : syncFlat.serefiyeMultiplier,
      facade: existingFlat.facade !== undefined ? existingFlat.facade : syncFlat.facade,
      isContractorShare:
        existingFlat.isContractorShare !== undefined
          ? existingFlat.isContractorShare
          : syncFlat.isContractorShare,
    };
  });
}

export interface SupportLimitConfig {
  transformationStatus?: ProjectParams['transformationStatus'];
  grantAmountPerFlat?: number;
  creditAmountPerFlat?: number;
  shopGrantAmountPerFlat?: number;
  shopCreditAmountPerFlat?: number;
}

function resolveUnitSupportLimitsForEnforcement(
  flat: Pick<FlatItem, 'flatType'>,
  limits?: SupportLimitConfig
): { grantLimit: number; creditLimit: number; isShop: boolean } {
  const isShop = flat.flatType === 'shop' || flat.flatType === 'basement_shop';
  const status = limits?.transformationStatus;
  const defaultGrant = isShop ? 350000 : status === 'futureSupport2027' ? 1000000 : 700000;
  const defaultCredit = isShop ? 350000 : status === 'futureSupport2027' ? 1500000 : 700000;
  const grantLimit = isShop
    ? limits?.shopGrantAmountPerFlat !== undefined && Number.isFinite(limits.shopGrantAmountPerFlat)
      ? Math.max(0, limits.shopGrantAmountPerFlat)
      : 350000
    : limits?.grantAmountPerFlat !== undefined && Number.isFinite(limits.grantAmountPerFlat)
    ? Math.max(0, limits.grantAmountPerFlat)
    : defaultGrant;
  const creditLimit = isShop
    ? limits?.shopCreditAmountPerFlat !== undefined && Number.isFinite(limits.shopCreditAmountPerFlat)
      ? Math.max(0, limits.shopCreditAmountPerFlat)
      : 350000
    : limits?.creditAmountPerFlat !== undefined && Number.isFinite(limits.creditAmountPerFlat)
    ? Math.max(0, limits.creditAmountPerFlat)
    : defaultCredit;

  return { grantLimit, creditLimit, isShop };
}

/**
 * 6306 Kentsel Dönüşüm Destek Kuralı: Her malik en fazla 1 bağımsız bölüm için hibe ve kredi alabilir.
 * Aynı malike (ownerId / TC / isim) ait birden fazla bağımsız bölüm varsa:
 * - Kullanıcının açıkça seçtiği bölüm (`primaryGrantFlatId` / `primaryCreditFlatId`) korunur;
 * - Aksi halde ayarlanabilir tutar tablosuna göre EN YÜKSEK tutarlı bölüm seçilir, diğer bölümler kapatılır.
 */
export function enforceSingleGrantPerOwnerOnFlats(
  flats: readonly FlatItem[],
  landowners?: readonly LandownerItem[],
  contractorFlatIds?: readonly number[],
  supportLimits?: SupportLimitConfig
): FlatItem[] {
  if (!Array.isArray(flats) || flats.length === 0) return [];
  const contractorSet = new Set<number>(contractorFlatIds || []);

  const ownerGroups = new Map<
    string,
    { flat: FlatItem; primaryGrantFlatId?: number; primaryCreditFlatId?: number }[]
  >();
  flats.forEach((flat) => {
    const isContractor = Boolean(flat.isContractorShare) || contractorSet.has(flat.id);
    if (isContractor) return;
    const identity = resolveCanonicalFlatOwnerIdentity(flat, landowners);
    const list = ownerGroups.get(identity.ownerKey) || [];
    list.push({
      flat,
      primaryGrantFlatId: identity.primaryGrantFlatId,
      primaryCreditFlatId: identity.primaryCreditFlatId,
    });
    ownerGroups.set(identity.ownerKey, list);
  });

  const blockedGrantFlatIds = new Set<number>();
  const forcedActiveGrantFlatIds = new Set<number>();
  const blockedCreditFlatIds = new Set<number>();
  const forcedActiveCreditFlatIds = new Set<number>();

  ownerGroups.forEach((group) => {
    if (group.length <= 1) return;

    // 1. Hibe (en fazla 1 bölüm / malik)
    const requestingGrant = group.filter(
      ({ flat }) => (flat.useGrant !== undefined ? flat.useGrant : Boolean(flat.useTransformationCredit))
    );
    const preferredGrantId = group[0]?.primaryGrantFlatId;

    if (preferredGrantId !== undefined && group.some((g) => g.flat.id === preferredGrantId)) {
      if (requestingGrant.length > 0) {
        forcedActiveGrantFlatIds.add(preferredGrantId);
        group.forEach(({ flat }) => {
          if (flat.id !== preferredGrantId) {
            blockedGrantFlatIds.add(flat.id);
          }
        });
      }
    } else if (requestingGrant.length > 1) {
      const sortedGrant = [...requestingGrant].sort((a, b) => {
        const aLimits = resolveUnitSupportLimitsForEnforcement(a.flat, supportLimits);
        const bLimits = resolveUnitSupportLimitsForEnforcement(b.flat, supportLimits);
        if (bLimits.grantLimit !== aLimits.grantLimit) {
          return bLimits.grantLimit - aLimits.grantLimit;
        }
        if (aLimits.isShop !== bLimits.isShop) return aLimits.isShop ? 1 : -1;
        return a.flat.id - b.flat.id;
      });
      const winnerGrantId = sortedGrant[0].flat.id;
      forcedActiveGrantFlatIds.add(winnerGrantId);
      group.forEach(({ flat }) => {
        if (flat.id !== winnerGrantId) {
          blockedGrantFlatIds.add(flat.id);
        }
      });
    }

    // 2. Kredi (en fazla 1 bölüm / malik)
    const requestingCredit = group.filter(({ flat }) => Boolean(flat.useCredit));
    const preferredCreditId = group[0]?.primaryCreditFlatId;

    if (preferredCreditId !== undefined && group.some((g) => g.flat.id === preferredCreditId)) {
      if (requestingCredit.length > 0) {
        forcedActiveCreditFlatIds.add(preferredCreditId);
        group.forEach(({ flat }) => {
          if (flat.id !== preferredCreditId) {
            blockedCreditFlatIds.add(flat.id);
          }
        });
      }
    } else if (requestingCredit.length > 1) {
      const sortedCredit = [...requestingCredit].sort((a, b) => {
        const aLimits = resolveUnitSupportLimitsForEnforcement(a.flat, supportLimits);
        const bLimits = resolveUnitSupportLimitsForEnforcement(b.flat, supportLimits);
        if (bLimits.creditLimit !== aLimits.creditLimit) {
          return bLimits.creditLimit - aLimits.creditLimit;
        }
        if (aLimits.isShop !== bLimits.isShop) return aLimits.isShop ? 1 : -1;
        return a.flat.id - b.flat.id;
      });
      const winnerCreditId = sortedCredit[0].flat.id;
      forcedActiveCreditFlatIds.add(winnerCreditId);
      group.forEach(({ flat }) => {
        if (flat.id !== winnerCreditId) {
          blockedCreditFlatIds.add(flat.id);
        }
      });
    }
  });

  if (
    blockedGrantFlatIds.size === 0 &&
    forcedActiveGrantFlatIds.size === 0 &&
    blockedCreditFlatIds.size === 0 &&
    forcedActiveCreditFlatIds.size === 0
  ) {
    return [...flats];
  }

  return flats.map((flat) => {
    let nextGrant = flat.useGrant;
    let nextCredit = flat.useCredit;
    let changed = false;

    if (forcedActiveGrantFlatIds.has(flat.id) && flat.useGrant !== true) {
      nextGrant = true;
      changed = true;
    } else if (blockedGrantFlatIds.has(flat.id) && flat.useGrant !== false) {
      nextGrant = false;
      changed = true;
    }

    if (forcedActiveCreditFlatIds.has(flat.id) && flat.useCredit !== true) {
      nextCredit = true;
      changed = true;
    } else if (blockedCreditFlatIds.has(flat.id) && flat.useCredit !== false) {
      nextCredit = false;
      changed = true;
    }

    if (!changed) return flat;
    return {
      ...flat,
      useGrant: nextGrant,
      useCredit: nextCredit,
      useTransformationCredit: Boolean(nextGrant) || Boolean(nextCredit),
    };
  });
}

/**
 * Maliğin birden fazla bağımsız bölümü olduğunda 6306 hibesini tek tıkla hedef bölüme taşır.
 */
export function transferOwnerGrantToFlat(
  params: Pick<ProjectParams, 'flats' | 'landowners' | 'contractorFlatIds'>,
  targetFlatId: number
): Pick<ProjectParams, 'flats' | 'landowners'> {
  const flats = Array.isArray(params.flats) ? params.flats : [];
  const landowners = Array.isArray(params.landowners) ? params.landowners : [];
  const targetFlat = flats.find((f) => f.id === targetFlatId);
  if (!targetFlat) {
    return { flats: [...flats], landowners: [...landowners] };
  }

  const targetIdentity = resolveCanonicalFlatOwnerIdentity(targetFlat, landowners);

  const nextFlats = flats.map((flat) => {
    const isContractor =
      Boolean(flat.isContractorShare) || (params.contractorFlatIds || []).includes(flat.id);
    if (isContractor) return flat;
    const identity = resolveCanonicalFlatOwnerIdentity(flat, landowners);
    if (identity.ownerKey !== targetIdentity.ownerKey) return flat;

    if (flat.id === targetFlatId) {
      return {
        ...flat,
        useGrant: true,
        useTransformationCredit: true,
      };
    }
    return {
      ...flat,
      useGrant: false,
      useTransformationCredit: Boolean(flat.useCredit),
    };
  });

  const nextLandowners = landowners.map((owner) => {
    if (targetIdentity.ownerId && owner.id === targetIdentity.ownerId) {
      return {
        ...owner,
        primaryGrantFlatId: targetFlatId,
      };
    }
    return owner;
  });

  return {
    flats: nextFlats,
    landowners: nextLandowners,
  };
}

/**
 * Maliğin birden fazla bağımsız bölümü olduğunda 6306 kredisini tek tıkla hedef bölüme taşır.
 */
export function transferOwnerCreditToFlat(
  params: Pick<ProjectParams, 'flats' | 'landowners' | 'contractorFlatIds'>,
  targetFlatId: number
): Pick<ProjectParams, 'flats' | 'landowners'> {
  const flats = Array.isArray(params.flats) ? params.flats : [];
  const landowners = Array.isArray(params.landowners) ? params.landowners : [];
  const targetFlat = flats.find((f) => f.id === targetFlatId);
  if (!targetFlat) {
    return { flats: [...flats], landowners: [...landowners] };
  }

  const targetIdentity = resolveCanonicalFlatOwnerIdentity(targetFlat, landowners);

  const nextFlats = flats.map((flat) => {
    const isContractor =
      Boolean(flat.isContractorShare) || (params.contractorFlatIds || []).includes(flat.id);
    if (isContractor) return flat;
    const identity = resolveCanonicalFlatOwnerIdentity(flat, landowners);
    if (identity.ownerKey !== targetIdentity.ownerKey) return flat;

    if (flat.id === targetFlatId) {
      return {
        ...flat,
        useCredit: true,
        useTransformationCredit: true,
      };
    }
    const hasGrant = flat.useGrant !== undefined ? flat.useGrant : false;
    return {
      ...flat,
      useCredit: false,
      useTransformationCredit: Boolean(hasGrant),
    };
  });

  const nextLandowners = landowners.map((owner) => {
    if (targetIdentity.ownerId && owner.id === targetIdentity.ownerId) {
      return {
        ...owner,
        primaryCreditFlatId: targetFlatId,
      };
    }
    return owner;
  });

  return {
    flats: nextFlats,
    landowners: nextLandowners,
  };
}

/**
 * 1. aşamada (veya 7. aşamada) belirlenen Toplam Malik Sayısı (landownerCount) ile
 * malik kayıt defterini (landowners) ve malik payı bağımsız bölümleri (flats) senkronize eder.
 * - Malik payı bölüm sayısı == malik sayısı ise birebir (1:1) otomatik dağıtır.
 * - Malik payı bölüm sayısı > malik sayısı ise ilk N bölümü maliklere dağıtır ve çoklu bölüm
 *   sahipliği için manuel seçim modunu ('manual') aktif eder.
 * - 6306 "1 malik = en fazla 1 hibe" kuralını otomatik uygular.
 */
export function syncLandownersAndDistributeFlats(
  params: Pick<
    ProjectParams,
    | 'landownerCount'
    | 'ownerDistributionMode'
    | 'landowners'
    | 'flats'
    | 'contractorFlatIds'
    | 'projectModel'
    | 'contractorShareRate'
    | 'totalLandShareDenominator'
  > &
    Partial<SupportLimitConfig>,
  options?: {
    forceAutoDistribute?: boolean;
  }
): {
  landownerCount?: number;
  ownerDistributionMode: 'auto' | 'manual';
  landowners: LandownerItem[];
  flats: FlatItem[];
} {
  const flats = Array.isArray(params.flats) ? [...params.flats] : [];
  const contractorSet = new Set<number>(params.contractorFlatIds || []);
  const ownerFlats = flats.filter(
    (f) => !f.isContractorShare && !contractorSet.has(f.id)
  );

  const existingLandowners = Array.isArray(params.landowners) ? [...params.landowners] : [];
  const rawRequestedCount = params.landownerCount;

  if (
    (rawRequestedCount === undefined || rawRequestedCount <= 0) &&
    existingLandowners.length === 0 &&
    !options?.forceAutoDistribute
  ) {
    let ownerSeq = 0;
    const normalizedFlats = flats.map((flat) => {
      const isContractor = Boolean(flat.isContractorShare) || contractorSet.has(flat.id);
      if (isContractor) {
        return {
          ...flat,
          isContractorShare: true,
          ownerId: undefined,
          name:
            !flat.name || isPlaceholderOwnerName(flat.name) || flat.name.trim() === 'Müteahhit'
              ? 'Müteahhit'
              : flat.name,
        };
      }
      ownerSeq += 1;
      const trimmed = (flat.name || '').trim();
      const shouldNormalizeToMalik =
        !trimmed ||
        trimmed === 'Müteahhit' ||
        trimmed === 'Hak sahibi' ||
        trimmed === 'Hak Sahibi' ||
        /^(kat maliki|dükkan|dukkan|zemin dükkan|zemin \+ bodrum|bodrum|1\. bodrum)/i.test(trimmed);
      return {
        ...flat,
        isContractorShare: false,
        name: shouldNormalizeToMalik ? `Malik ${ownerSeq}` : flat.name,
      };
    });
    const enforcedFlats = enforceSingleGrantPerOwnerOnFlats(
      normalizedFlats,
      existingLandowners,
      params.contractorFlatIds,
      params
    );
    return {
      landownerCount: params.landownerCount,
      ownerDistributionMode: params.ownerDistributionMode || 'auto',
      landowners: existingLandowners,
      flats: enforcedFlats,
    };
  }

  const targetOwnerCount = Math.max(
    1,
    Math.round(
      rawRequestedCount && rawRequestedCount > 0
        ? rawRequestedCount
        : existingLandowners.length > 0
        ? existingLandowners.length
        : Math.max(1, ownerFlats.length)
    )
  );

  const denominator = Math.max(1, Number(params.totalLandShareDenominator) || 1000);
  const equalSharePercent = 100 / targetOwnerCount;
  const equalNumerators = distributeIntegerTotalByWeights(
    Array.from({ length: targetOwnerCount }, () => 1),
    denominator
  );

  const nextLandowners: LandownerItem[] = Array.from({ length: targetOwnerCount }, (_, idx) => {
    const existing = existingLandowners[idx];
    if (existing) {
      return {
        ...existing,
        name: existing.name && existing.name.trim() ? existing.name : `Malik ${idx + 1}`,
      };
    }
    return {
      id: `owner_auto_${idx + 1}`,
      name: `Malik ${idx + 1}`,
      tcOrTaxNo: '',
      phone: '',
      landShareNumerator: equalNumerators[idx],
      landShareDenominator: denominator,
      sharePercent: equalSharePercent,
      existingUnitInfo: `${idx + 1}. Hak Sahibi`,
      specialAgreement: '',
    };
  });

  // Eğer tüm malikler otomatik üretildiyse veya hisse toplamı 0 ise hisseleri tam hassasiyetle eşit dağıt
  const totalShare = nextLandowners.reduce((s, o) => s + (o.sharePercent || 0), 0);
  if (totalShare <= 0 || existingLandowners.length !== targetOwnerCount) {
    nextLandowners.forEach((owner, idx) => {
      owner.sharePercent = equalSharePercent;
      owner.landShareNumerator = equalNumerators[idx];
      owner.landShareDenominator = denominator;
    });
  }

  const validOwnerIds = new Set(nextLandowners.map((o) => o.id));
  const anyUnassignedOwnerFlat = ownerFlats.some(
    (f) => !f.ownerId || !validOwnerIds.has(f.ownerId)
  );
  const shouldDistribute = Boolean(options?.forceAutoDistribute) || anyUnassignedOwnerFlat;

  let nextDistributionMode: 'auto' | 'manual' =
    ownerFlats.length > targetOwnerCount ? 'manual' : params.ownerDistributionMode || 'auto';

  let nextFlats = flats.map((flat) => {
    const isContractor = Boolean(flat.isContractorShare) || contractorSet.has(flat.id);
    if (!isContractor) return flat;
    return {
      ...flat,
      isContractorShare: true,
      ownerId: undefined,
      name:
        !flat.name || isPlaceholderOwnerName(flat.name) || flat.name.trim() === 'Müteahhit'
          ? 'Müteahhit'
          : flat.name,
    };
  });

  const ownerByIdMap = new Map<string, LandownerItem>();
  nextLandowners.forEach((o) => ownerByIdMap.set(o.id, o));

  if (shouldDistribute && ownerFlats.length > 0 && nextLandowners.length > 0) {
    // Konutları öncelikli olarak Malik 1..N'e birebir ata, kalan (dükkan veya ilave daire) bölümleri ata
    const residentialOwnerFlats = ownerFlats.filter(
      (f) => f.flatType !== 'shop' && f.flatType !== 'basement_shop'
    );
    const commercialOwnerFlats = ownerFlats.filter(
      (f) => f.flatType === 'shop' || f.flatType === 'basement_shop'
    );
    const orderedOwnerFlats = [...residentialOwnerFlats, ...commercialOwnerFlats];

    const assignmentMap = new Map<number, LandownerItem>();
    orderedOwnerFlats.forEach((flat, idx) => {
      if (!options?.forceAutoDistribute && flat.ownerId && validOwnerIds.has(flat.ownerId)) {
        const currentOwner = nextLandowners.find((o) => o.id === flat.ownerId)!;
        assignmentMap.set(flat.id, currentOwner);
        return;
      }
      if (idx < nextLandowners.length) {
        assignmentMap.set(flat.id, nextLandowners[idx]);
      } else {
        // Fazla bağımsız bölümler (örn. zemin+bodrum dükkan veya ek daire) varsayılan olarak 1. malike atanır ve manuel seçim açılır
        assignmentMap.set(flat.id, nextLandowners[0]);
      }
    });

    nextFlats = nextFlats.map((flat) => {
      const assignedOwner = assignmentMap.get(flat.id);
      if (!assignedOwner) return flat;
      const displayName = formatLandownerDisplayName(assignedOwner);
      const ownerTc = (assignedOwner.tcOrTaxNo || '').trim();
      const shouldUpdateName =
        Boolean(options?.forceAutoDistribute) ||
        isPlaceholderOwnerName(flat.name) ||
        flat.name?.trim() === 'Müteahhit' ||
        !flat.ownerId ||
        flat.ownerId !== assignedOwner.id;

      return {
        ...flat,
        isContractorShare: false,
        ownerId: assignedOwner.id,
        name: shouldUpdateName ? displayName : flat.name,
        tc: ownerTc,
      };
    });

    nextDistributionMode = ownerFlats.length > targetOwnerCount ? 'manual' : 'auto';
  } else if (nextLandowners.length > 0) {
    // Dağıtım yeniden çalışmasa bile bağlı bölümlerin ad/TC alanlarını merkezi malik kaydıyla tazele
    nextFlats = nextFlats.map((flat) => {
      if (flat.isContractorShare || contractorSet.has(flat.id)) {
        return isPlaceholderOwnerTc(flat.tc) ? { ...flat, tc: '' } : flat;
      }
      if (flat.ownerId && ownerByIdMap.has(flat.ownerId)) {
        const matched = ownerByIdMap.get(flat.ownerId)!;
        return {
          ...flat,
          name: formatLandownerDisplayName(matched),
          tc: (matched.tcOrTaxNo || '').trim(),
        };
      }
      return isPlaceholderOwnerTc(flat.tc) ? { ...flat, tc: '' } : flat;
    });
  }

  nextFlats = enforceSingleGrantPerOwnerOnFlats(
    nextFlats,
    nextLandowners,
    params.contractorFlatIds,
    params
  );

  const hasDefinedOwnerShares = nextLandowners.some(
    (o) => resolveLandownerSharePercent(o, denominator) > 0
  );
  const syncedShares = hasDefinedOwnerShares
    ? syncFlatLandSharesFromLandowners(
        {
          flats: nextFlats,
          contractorFlatIds: params.contractorFlatIds,
          totalLandShareDenominator: denominator,
        },
        nextLandowners
      )
    : recalculateCentralLandSharesFromFlats({
        flats: nextFlats,
        landowners: nextLandowners,
        contractorFlatIds: params.contractorFlatIds,
        totalLandShareDenominator: denominator,
      });

  return {
    landownerCount: targetOwnerCount,
    ownerDistributionMode: nextDistributionMode,
    landowners: syncedShares.landowners,
    flats: syncedShares.flats,
  };
}

export type FlatTypeSelectValue =
  | 'standard'
  | 'shop'
  | 'shop_with_basement_annex'
  | 'basement_shop'
  | 'basement_flat'
  | 'mansard'
  | 'duplex';

export interface FlatTypeSelectOption {
  value: FlatTypeSelectValue;
  shortLabel: string;
  detailedLabel: string;
}

export const FLAT_TYPE_SELECT_OPTIONS: readonly FlatTypeSelectOption[] = [
  { value: 'standard', shortLabel: '🏠 Konut', detailedLabel: '🏠 Konut (Daire)' },
  { value: 'shop', shortLabel: '🏪 Zemin Dükkan', detailedLabel: '🏪 Ticari (Zemin Dükkan)' },
  {
    value: 'shop_with_basement_annex',
    shortLabel: '🏪 Zemin+Bodrum Dükkan',
    detailedLabel: '🏪 Zemin + Bodrum Eklentili Dükkan',
  },
  {
    value: 'basement_shop',
    shortLabel: '🏬 Bodrum İşyeri',
    detailedLabel: '🏬 Ticari (Bodrum İşyeri)',
  },
  {
    value: 'basement_flat',
    shortLabel: '🏠 Bodrum Daire',
    detailedLabel: '🏠 Konut (Bodrum Daire)',
  },
  {
    value: 'mansard',
    shortLabel: '🏚️ Mansart (En Üst)',
    detailedLabel: '🏚️ Mansart Katı (En Üst Kat)',
  },
  { value: 'duplex', shortLabel: '🏘️ Dubleks', detailedLabel: '🏘️ Çatı Dubleksi' },
];

export function resolveFlatTypeSelectValue(
  flat: Pick<FlatItem, 'flatType' | 'hasBasementAnnex'>
): FlatTypeSelectValue {
  if (flat.flatType === 'shop' && flat.hasBasementAnnex) {
    return 'shop_with_basement_annex';
  }
  if (
    flat.flatType === 'shop' ||
    flat.flatType === 'basement_shop' ||
    flat.flatType === 'basement_flat' ||
    flat.flatType === 'mansard' ||
    flat.flatType === 'duplex'
  ) {
    return flat.flatType;
  }
  return 'standard';
}

export function buildFlatTypeTransitionUpdate(
  flat: Pick<
    FlatItem,
    'flatType' | 'floorNumber' | 'area' | 'hasBasementAnnex' | 'groundFloorArea' | 'basementAnnexArea'
  >,
  selectedValue: FlatTypeSelectValue,
  params: Pick<
    ProjectParams,
    'floorCount' | 'hasGroundFloorShop' | 'roofType' | 'shopArea' | 'shopBasementAnnexArea'
  >
): Partial<FlatItem> {
  const floorCount = Math.max(1, params.floorCount || 1);
  const clearAnnexFields: Partial<FlatItem> = {
    hasBasementAnnex: false,
    groundFloorArea: undefined,
    basementAnnexArea: undefined,
    multiFloorLabel: undefined,
  };

  if (selectedValue === 'mansard') {
    return {
      ...clearAnnexFields,
      flatType: 'mansard',
      floorNumber: floorCount,
      description: `En Üst Kat (${floorCount}. Kat) Mansart`,
    };
  }

  if (selectedValue === 'duplex') {
    const targetFloor =
      flat.floorNumber !== undefined &&
      flat.floorNumber >= 1 &&
      flat.floorNumber < floorCount &&
      flat.flatType !== 'mansard'
        ? flat.floorNumber
        : Math.max(1, floorCount - 1);
    return {
      ...clearAnnexFields,
      flatType: 'duplex',
      floorNumber: targetFloor,
      description: `${targetFloor}. Kat Konut (Çatı Dubleksi)`,
    };
  }

  if (selectedValue === 'basement_shop') {
    const targetFloor =
      flat.floorNumber !== undefined && flat.floorNumber < 0 ? flat.floorNumber : -1;
    return {
      ...clearAnnexFields,
      flatType: 'basement_shop',
      floorNumber: targetFloor,
      description: `${Math.abs(targetFloor)}. Bodrum Kat Ticari İşyeri`,
    };
  }

  if (selectedValue === 'basement_flat') {
    const targetFloor =
      flat.floorNumber !== undefined && flat.floorNumber < 0 ? flat.floorNumber : -1;
    return {
      ...clearAnnexFields,
      flatType: 'basement_flat',
      floorNumber: targetFloor,
      description: `${Math.abs(targetFloor)}. Bodrum Kat Konut (Daire)`,
    };
  }

  if (selectedValue === 'shop') {
    return {
      ...clearAnnexFields,
      flatType: 'shop',
      floorNumber: 0,
      description: 'Zemin Kat Dükkan',
    };
  }

  if (selectedValue === 'shop_with_basement_annex') {
    const totalArea = Math.max(1, Number(flat.area) || 0);
    let groundFloorArea = flat.groundFloorArea;
    let basementAnnexArea = flat.basementAnnexArea;

    if (
      !(
        groundFloorArea &&
        groundFloorArea > 0 &&
        basementAnnexArea &&
        basementAnnexArea > 0 &&
        Math.abs(groundFloorArea + basementAnnexArea - totalArea) < 0.5
      )
    ) {
      if (
        params.shopBasementAnnexArea &&
        params.shopBasementAnnexArea > 0 &&
        params.shopBasementAnnexArea < totalArea
      ) {
        basementAnnexArea = Math.round(params.shopBasementAnnexArea * 100) / 100;
        groundFloorArea = Math.round((totalArea - basementAnnexArea) * 100) / 100;
      } else {
        groundFloorArea = Math.round(totalArea * 0.6 * 100) / 100;
        basementAnnexArea = Math.round((totalArea - groundFloorArea) * 100) / 100;
      }
    }

    return {
      flatType: 'shop',
      floorNumber: 0,
      hasBasementAnnex: true,
      groundFloorArea,
      basementAnnexArea,
      description: 'Zemin Kat Ticari Bağımsız Bölüm (Dükkan/İşyeri)',
      multiFloorLabel: `Zemin ${groundFloorArea} m² + Bodrum Eklenti ${basementAnnexArea} m² (Tek Bağımsız Bölüm)`,
    };
  }

  // 'standard' (Konut / Daire)
  const fallbackAboveGroundFloor = params.hasGroundFloorShop ? 1 : 0;
  let targetFloor: number;
  if (flat.floorNumber === undefined || flat.floorNumber < 0) {
    targetFloor = fallbackAboveGroundFloor;
  } else if (flat.flatType === 'mansard' && params.roofType === 'mansard') {
    targetFloor = Math.max(fallbackAboveGroundFloor, floorCount - 1);
  } else {
    targetFloor = Math.min(floorCount, flat.floorNumber);
  }
  const floorLabel = targetFloor === 0 ? 'Zemin Kat' : `${targetFloor}. Kat`;

  return {
    ...clearAnnexFields,
    flatType: 'standard',
    floorNumber: targetFloor,
    description: `${floorLabel} Konut (Daire)`,
  };
}

function isBasementConfigEqual(
  a: ProjectParams['basementConfig'],
  b: ProjectParams['basementConfig']
): boolean {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b)) {
    return (!a || a.length === 0) && (!b || b.length === 0);
  }
  if (a.length !== b.length) return false;
  return a.every((item, idx) => {
    const other = b[idx];
    return (
      item.id === other.id &&
      item.type === other.type &&
      item.count === other.count &&
      item.description === other.description
    );
  });
}

/**
 * Y-1 / Y-2 / Y-5 / Y-6: Calculator'da `updateCalculatorParams` çağrıldığında gelen
 * kısmi veya tam güncellemeyi birleştirip bağımsız bölümleri, müteahhit paylarını, poligon/taban
 * geometrisini ve çatı/dükkan parametrelerini atomik olarak senkronize eden saf yardımcı fonksiyon.
 */
export function applyCalculatorParamsUpdate(
  prevParams: ProjectParams,
  newParamsOrUpdates: ProjectParams | Partial<ProjectParams>
): ProjectParams {
  const syncedRoof = resolveSynchronizedRoofAndAtticType(prevParams, newParamsOrUpdates);

  const newParams: ProjectParams = {
    ...prevParams,
    ...newParamsOrUpdates,
    roofType: syncedRoof.roofType,
    roofAtticType: syncedRoof.roofAtticType,
  };

  if (
    newParams.hasGroundFloorShop &&
    (newParams.shopLocation === 'basement' ||
      newParams.shopLocation === 'both' ||
      newParams.basementLinkedToShop === true)
  ) {
    newParams.basementCount = Math.max(1, newParams.basementCount ?? 1);
  }

  // Y-6: Poligon / parsel geometrisi ile baseBuildArea senkronizasyonu
  const baseAreaExplicitlyUpdated = Object.prototype.hasOwnProperty.call(
    newParamsOrUpdates,
    'baseBuildArea'
  );
  const polygonExplicitlyUpdated = Object.prototype.hasOwnProperty.call(
    newParamsOrUpdates,
    'polygonPoints'
  );
  const dimensionsExplicitlyUpdated = [
    'facadeWidth',
    'facadeDepth',
    'backFacadeLength',
    'leftFacadeLength',
  ].some((k) => Object.prototype.hasOwnProperty.call(newParamsOrUpdates, k));
  const lShapeOrCustomExplicitlyUpdated = [
    'lShapeFrontMain',
    'lShapeDepthMain',
    'lShapeRecessFront',
    'lShapeRecessDepth',
    'customFacades',
  ].some((k) => Object.prototype.hasOwnProperty.call(newParamsOrUpdates, k));
  const modeExplicitlyUpdated = Object.prototype.hasOwnProperty.call(
    newParamsOrUpdates,
    'footprintInputMode'
  );

  const polygonChanged =
    polygonExplicitlyUpdated &&
    newParams.polygonPoints !== prevParams.polygonPoints &&
    Array.isArray(newParams.polygonPoints) &&
    newParams.polygonPoints.length >= 3;
  const baseAreaChanged =
    baseAreaExplicitlyUpdated && newParams.baseBuildArea !== prevParams.baseBuildArea;
  const dimensionsChanged =
    dimensionsExplicitlyUpdated &&
    (newParams.facadeWidth !== prevParams.facadeWidth ||
      newParams.facadeDepth !== prevParams.facadeDepth ||
      newParams.backFacadeLength !== prevParams.backFacadeLength ||
      newParams.leftFacadeLength !== prevParams.leftFacadeLength);
  const modeChanged =
    modeExplicitlyUpdated && newParams.footprintInputMode !== prevParams.footprintInputMode;

  if (
    newParams.footprintInputMode === 'polygonDraw' &&
    Array.isArray(newParams.polygonPoints) &&
    newParams.polygonPoints.length >= 3
  ) {
    if (baseAreaChanged && !polygonChanged && newParams.baseBuildArea > 0) {
      newParams.polygonPoints = scalePolygonPointsToTargetArea(
        newParams.polygonPoints,
        newParams.baseBuildArea
      );
    } else if (
      polygonChanged ||
      modeChanged ||
      !baseAreaChanged ||
      !newParams.baseBuildArea ||
      newParams.baseBuildArea <= 0
    ) {
      const polyArea = Math.round(calculatePolygonArea(newParams.polygonPoints) * 10) / 10;
      if (polyArea > 0) {
        newParams.baseBuildArea = polyArea;
      }
    }
  } else if (newParams.footprintInputMode === 'dimensions') {
    if ((dimensionsChanged || modeChanged) && !baseAreaChanged) {
      const fp = calculateFootprint('dimensions', newParams);
      if (fp.area > 0) {
        newParams.baseBuildArea = Math.round(fp.area * 10) / 10;
      }
    }
  } else if (
    (newParams.footprintInputMode === 'lShape' ||
      newParams.footprintInputMode === 'customFacades') &&
    (lShapeOrCustomExplicitlyUpdated || modeChanged) &&
    !baseAreaChanged
  ) {
    const fp = calculateFootprint(newParams.footprintInputMode, newParams);
    if (fp.area > 0) {
      newParams.baseBuildArea = Math.round(fp.area * 10) / 10;
    }
  }

  const footprintResult = calculateFootprint(newParams.footprintInputMode, newParams);
  const isDirectModeExplicitZeroBase =
    (!newParams.footprintInputMode || newParams.footprintInputMode === 'directArea') &&
    newParams.baseBuildArea !== undefined &&
    Number(newParams.baseBuildArea) <= 0;
  let activeBaseArea = newParams.baseBuildArea;
  if (!activeBaseArea || activeBaseArea <= 0) {
    activeBaseArea = footprintResult.area;
  }
  const persistedBaseBuildArea = isDirectModeExplicitZeroBase ? 0 : activeBaseArea;

  const cantileverInfo = calculateCantileverDetails(newParams, activeBaseArea, footprintResult);
  const upperFloorArea = cantileverInfo.upperFloorArea;

  const roofType = newParams.roofType || 'gable';
  const isMansard = roofType === 'mansard';
  const isDuplex = roofType === 'duplex';
  const flatsPerFloor = newParams.flatsPerFloor || 2;
  const flatsPerFloorChanged = flatsPerFloor !== (prevParams.flatsPerFloor || 2);
  const explicitCustomLayoutInPatch =
    Object.prototype.hasOwnProperty.call(newParamsOrUpdates, 'customUnitLayout') &&
    Boolean(newParamsOrUpdates.customUnitLayout);
  const explicitFlatsPerFloorChange =
    Object.prototype.hasOwnProperty.call(newParamsOrUpdates, 'flatsPerFloor') &&
    flatsPerFloorChanged;
  const explicitFloorCountChange =
    Object.prototype.hasOwnProperty.call(newParamsOrUpdates, 'floorCount') &&
    newParams.floorCount !== prevParams.floorCount;

  // Kullanıcı 3. Aşamada kat sayısı veya katta daire sayısını açıkça değiştirdiğinde
  // eski özel bölüm kilidi yeni mimari yerleşimi engellemesin
  if (
    !explicitCustomLayoutInPatch &&
    newParams.customUnitLayout &&
    (explicitFlatsPerFloorChange || explicitFloorCountChange)
  ) {
    newParams.customUnitLayout = false;
  }

  const totalFlats = calculateFlatCount(newParams);

  const roofAtticArea = isDuplex
    ? Math.round(upperFloorArea * 0.65 * 100) / 100
    : isMansard
    ? Math.round(upperFloorArea * 0.70 * 100) / 100
    : 0;

  const flatsExplicitlyUpdated =
    Object.prototype.hasOwnProperty.call(newParamsOrUpdates, 'flats') &&
    newParamsOrUpdates.flats !== prevParams.flats;

  const sourceFlats = Array.isArray(newParams.flats) ? newParams.flats : prevParams.flats;

  const geometryAreaChanged =
    activeBaseArea !== prevParams.baseBuildArea ||
    flatsPerFloorChanged ||
    Boolean(newParams.hasCantilever) !== Boolean(prevParams.hasCantilever) ||
    (newParams.cantileverDepth || 0) !== (prevParams.cantileverDepth || 0) ||
    newParams.cantileverDirection !== prevParams.cantileverDirection;

  const structuralArchChanged =
    newParams.floorCount !== prevParams.floorCount ||
    newParams.flatsPerFloor !== prevParams.flatsPerFloor ||
    Boolean(newParams.hasGroundFloorShop) !== Boolean(prevParams.hasGroundFloorShop) ||
    (newParams.shopCount || 1) !== (prevParams.shopCount || 1) ||
    newParams.shopLocation !== prevParams.shopLocation ||
    newParams.basementLinkedToShop !== prevParams.basementLinkedToShop ||
    newParams.shopArea !== prevParams.shopArea ||
    newParams.shopBasementAnnexArea !== prevParams.shopBasementAnnexArea ||
    (newParams.basementCount !== undefined ? newParams.basementCount : 1) !==
      (prevParams.basementCount !== undefined ? prevParams.basementCount : 1) ||
    newParams.basementPurpose !== prevParams.basementPurpose ||
    (newParams.basementShopCount || 1) !== (prevParams.basementShopCount || 1) ||
    !isBasementConfigEqual(newParams.basementConfig, prevParams.basementConfig) ||
    (newParams.roofType || 'gable') !== (prevParams.roofType || 'gable') ||
    newParams.roofAtticType !== prevParams.roofAtticType ||
    newParams.mansardFlatCount !== prevParams.mansardFlatCount ||
    geometryAreaChanged;

  let synchronizedFlats: FlatItem[];
  if ((!structuralArchChanged || newParams.customUnitLayout) && Array.isArray(sourceFlats) && sourceFlats.length === totalFlats) {
    // Yapısal mimari parametreler değişmediyse bağımsız bölüm bazlı tip (flatType), kat (floorNumber),
    // eklenti (hasBasementAnnex) ve açıklama düzenlemelerini satır kayması olmadan doğrudan koru
    synchronizedFlats = sourceFlats.map((flat, idx) => ({
      ...flat,
      id: flat.id ?? idx + 1,
    }));
  } else {
    // Önce temiz yapısal şablonu üret, ardından mevcut bağımsız bölümleri kendi kategorileriyle (bodrum/dükkan/konut) eşleştir
    const structuralFlats = synchronizeFlats(
      [],
      totalFlats,
      activeBaseArea,
      newParams.floorCount,
      newParams.transformationStatus,
      roofType,
      flatsPerFloor,
      newParams.mansardFlatCount,
      roofAtticArea,
      newParams.hasGroundFloorShop,
      newParams.shopCount || 1,
      upperFloorArea,
      newParams.basementPurpose,
      newParams.basementShopCount || 1,
      newParams.basementCount !== undefined ? newParams.basementCount : 1,
      newParams.basementConfig,
      newParams.shopLocation,
      newParams.shopArea,
      newParams.shopBasementAnnexArea,
      newParams.totalLandShareDenominator,
      newParams.shopLandShareCoefficient,
      newParams.basementLinkedToShop
    );

    // Y-5: Mevcut bağımsız bölümlerin manuel alan, arsa payı ve malik verilerini kategori bazlı koru;
    // taban alanı veya kat başına daire sayısı değiştiğinde varsayılan (özelleştirilmemiş) alanları yeni şablonla tazele
    const shopParamsChanged =
      newParams.shopArea !== prevParams.shopArea ||
      newParams.shopBasementAnnexArea !== prevParams.shopBasementAnnexArea ||
      newParams.shopLocation !== prevParams.shopLocation ||
      newParams.basementLinkedToShop !== prevParams.basementLinkedToShop ||
      activeBaseArea !== prevParams.baseBuildArea;
    const prevFootprintResult = calculateFootprint(prevParams.footprintInputMode, prevParams);
    const prevBaseArea = prevFootprintResult.area || prevParams.baseBuildArea || 100;
    const prevFlatsPerFloor = Math.max(1, prevParams.flatsPerFloor || 2);
    const prevCantileverInfo = calculateCantileverDetails(
      prevParams,
      prevBaseArea,
      prevFootprintResult
    );
    const prevEffectiveUpper =
      prevCantileverInfo.upperFloorArea > 0 ? prevCantileverInfo.upperFloorArea : prevBaseArea;
    const prevDefaultResidentialArea = parseFloat(
      (prevEffectiveUpper / prevFlatsPerFloor).toFixed(2)
    );
    const prevDefaultGroundResidentialArea = parseFloat(
      (prevBaseArea / prevFlatsPerFloor).toFixed(2)
    );
    const prevRoofType = prevParams.roofType || 'gable';
    const prevDefaultDuplexArea =
      prevRoofType === 'duplex'
        ? parseFloat(
            (
              prevDefaultResidentialArea +
              Math.round(prevEffectiveUpper * 0.65 * 100) / 100 / prevFlatsPerFloor
            ).toFixed(2)
          )
        : undefined;
    const prevMansardCount =
      prevParams.mansardFlatCount && prevParams.mansardFlatCount > 0
        ? prevParams.mansardFlatCount
        : prevFlatsPerFloor;
    const prevDefaultMansardArea =
      prevRoofType === 'mansard'
        ? parseFloat(((prevEffectiveUpper * 0.7) / Math.max(1, prevMansardCount)).toFixed(2))
        : undefined;
    const prevDefaultBasementArea = parseFloat(
      (prevBaseArea / Math.max(1, prevParams.basementShopCount || 1)).toFixed(2)
    );
    synchronizedFlats = preserveExistingFlatsOnSynchronize(sourceFlats, structuralFlats, {
      shopParamsChanged,
      geometryAreaChanged,
      flatsPerFloorChanged: flatsPerFloorChanged && !flatsExplicitlyUpdated,
      prevDefaultResidentialArea,
      prevDefaultGroundResidentialArea,
      prevDefaultDuplexArea,
      prevDefaultMansardArea,
      prevDefaultBasementArea,
    });
  }

  const contractorIdsExplicitlyUpdated =
    Object.prototype.hasOwnProperty.call(newParamsOrUpdates, 'contractorFlatIds') &&
    newParamsOrUpdates.contractorFlatIds !== prevParams.contractorFlatIds;

  let sanitizedContractorIds = sanitizeContractorFlatIds(
    newParams.contractorFlatIds,
    totalFlats
  );

  if (contractorIdsExplicitlyUpdated && !flatsExplicitlyUpdated) {
    synchronizedFlats = syncFlatsContractorShareFlags(
      synchronizedFlats,
      sanitizedContractorIds
    );
  } else if (contractorIdsExplicitlyUpdated && flatsExplicitlyUpdated) {
    synchronizedFlats = syncFlatsContractorShareFlags(
      synchronizedFlats,
      sanitizedContractorIds
    );
  } else if (flatsExplicitlyUpdated && !contractorIdsExplicitlyUpdated) {
    const hasExplicitFlatFlags = synchronizedFlats.some(
      (f) => f.isContractorShare !== undefined
    );
    if (hasExplicitFlatFlags) {
      sanitizedContractorIds = sanitizeContractorFlatIds(
        synchronizedFlats.filter((f) => Boolean(f.isContractorShare)).map((f) => f.id),
        totalFlats
      );
    }
  } else {
    // Kategori kayması (örn. zemin dükkan veya bodrum ünite eklenmesi) olduğunda
    // dairelerdeki isContractorShare bayraklarıyla contractorFlatIds listesini senkron tut
    const sourceBasementCount = (sourceFlats || []).filter(
      (f) => getFlatUnitCategory(f) === 'basement'
    ).length;
    const sourceShopCount = (sourceFlats || []).filter(
      (f) => getFlatUnitCategory(f) === 'shop'
    ).length;
    const syncBasementCount = synchronizedFlats.filter(
      (f) => getFlatUnitCategory(f) === 'basement'
    ).length;
    const syncShopCount = synchronizedFlats.filter(
      (f) => getFlatUnitCategory(f) === 'shop'
    ).length;

    if (sourceBasementCount !== syncBasementCount || sourceShopCount !== syncShopCount) {
      const hasExplicitFlatFlags = synchronizedFlats.some((f) => Boolean(f.isContractorShare));
      if (hasExplicitFlatFlags) {
        sanitizedContractorIds = sanitizeContractorFlatIds(
          synchronizedFlats.filter((f) => Boolean(f.isContractorShare)).map((f) => f.id),
          totalFlats
        );
      }
    }
  }

  const landownerCountExplicitlyUpdated =
    Object.prototype.hasOwnProperty.call(newParamsOrUpdates, 'landownerCount') &&
    newParams.landownerCount !== prevParams.landownerCount;
  const landownersExplicitlyUpdated =
    Object.prototype.hasOwnProperty.call(newParamsOrUpdates, 'landowners') &&
    newParamsOrUpdates.landowners !== prevParams.landowners;

  let syncedLandowners = newParams.landowners;
  let syncedLandownerCount =
    landownersExplicitlyUpdated && !landownerCountExplicitlyUpdated
      ? Array.isArray(newParams.landowners)
        ? newParams.landowners.length
        : newParams.landownerCount
      : newParams.landownerCount;
  let syncedDistributionMode = newParams.ownerDistributionMode;

  if (landownerCountExplicitlyUpdated && !landownersExplicitlyUpdated) {
    const distResult = syncLandownersAndDistributeFlats(
      {
        ...newParams,
        flats: synchronizedFlats,
        contractorFlatIds: sanitizedContractorIds,
      },
      { forceAutoDistribute: true }
    );
    synchronizedFlats = distResult.flats;
    syncedLandowners = distResult.landowners;
    syncedLandownerCount = distResult.landownerCount;
    syncedDistributionMode = distResult.ownerDistributionMode;
  } else {
    synchronizedFlats = enforceSingleGrantPerOwnerOnFlats(
      synchronizedFlats,
      syncedLandowners,
      sanitizedContractorIds,
      newParams
    );
  }

  const shopCoeffExplicitlyUpdated =
    Object.prototype.hasOwnProperty.call(newParamsOrUpdates, 'shopLandShareCoefficient') &&
    newParams.shopLandShareCoefficient !== prevParams.shopLandShareCoefficient;
  const basementLinkageExplicitlyUpdated =
    Object.prototype.hasOwnProperty.call(newParamsOrUpdates, 'basementLinkedToShop') &&
    newParams.basementLinkedToShop !== prevParams.basementLinkedToShop;

  if ((shopCoeffExplicitlyUpdated || basementLinkageExplicitlyUpdated) && synchronizedFlats.length > 0) {
    const redistributed = distributeCentralLandShares(
      {
        flats: synchronizedFlats,
        landowners: syncedLandowners,
        contractorFlatIds: sanitizedContractorIds,
        totalLandShareDenominator: newParams.totalLandShareDenominator,
        landownerCount: syncedLandownerCount,
        shopLandShareCoefficient: newParams.shopLandShareCoefficient,
      },
      'm2'
    );
    synchronizedFlats = redistributed.flats;
    if (Array.isArray(syncedLandowners) && syncedLandowners.length > 0) {
      syncedLandowners = redistributed.landowners;
    }
  }

  return {
    ...newParams,
    baseBuildArea: persistedBaseBuildArea,
    flatCount: totalFlats,
    flats: synchronizedFlats,
    contractorFlatIds: sanitizedContractorIds,
    ...(syncedLandowners !== undefined ? { landowners: syncedLandowners } : {}),
    ...(syncedLandownerCount !== undefined ? { landownerCount: syncedLandownerCount } : {}),
    ...(syncedDistributionMode !== undefined ? { ownerDistributionMode: syncedDistributionMode } : {}),
  };
}

/**
 * Y-4: ProjectParams'tan BuildingModelParams'a canlı senkronizasyon yaparken
 * mansardFlatCount, shopArea ve roofType dahil tüm ortak mimari parametreleri
 * eksiksiz eşitleyen saf yardımcı fonksiyon.
 */
export function syncProjectParamsToBuildingModel(
  prevModel: BuildingModelParams,
  sanitizedParams: ProjectParams
): BuildingModelParams {
  const resFloors = sanitizedParams.hasGroundFloorShop
    ? Math.max(0, sanitizedParams.floorCount - 1)
    : sanitizedParams.floorCount;
  const totalFlats = sanitizedParams.flatCount;

  const fpSync = calculateFootprint(
    sanitizedParams.footprintInputMode || prevModel.footprintInputMode || 'directArea',
    sanitizedParams
  );
  const isDirectMode =
    !sanitizedParams.footprintInputMode || sanitizedParams.footprintInputMode === 'directArea';

  const newW = isDirectMode
    ? fpSync.effectiveWidth
    : sanitizedParams.facadeWidth || prevModel.facadeWidth;
  const newD = isDirectMode
    ? fpSync.effectiveDepth
    : sanitizedParams.facadeDepth || prevModel.facadeDepth;
  const newBackW = isDirectMode
    ? fpSync.effectiveWidth
    : sanitizedParams.backFacadeLength !== undefined
    ? sanitizedParams.backFacadeLength
    : prevModel.backFacadeLength ?? newW;
  const newLeftD = isDirectMode
    ? fpSync.effectiveDepth
    : sanitizedParams.leftFacadeLength !== undefined
    ? sanitizedParams.leftFacadeLength
    : prevModel.leftFacadeLength ?? newD;

  return {
    ...prevModel,
    footprintInputMode: sanitizedParams.footprintInputMode || prevModel.footprintInputMode,
    facadeWidth: newW,
    facadeDepth: newD,
    backFacadeLength: newBackW,
    leftFacadeLength: newLeftD,
    baseBuildArea: sanitizedParams.baseBuildArea,
    customFacadeCount: sanitizedParams.customFacadeCount || prevModel.customFacadeCount,
    customFacades: sanitizedParams.customFacades || prevModel.customFacades,
    lShapeFrontMain: sanitizedParams.lShapeFrontMain || prevModel.lShapeFrontMain,
    lShapeDepthMain: sanitizedParams.lShapeDepthMain || prevModel.lShapeDepthMain,
    lShapeRecessFront: sanitizedParams.lShapeRecessFront || prevModel.lShapeRecessFront,
    lShapeRecessDepth: sanitizedParams.lShapeRecessDepth || prevModel.lShapeRecessDepth,
    floorCount: sanitizedParams.floorCount,
    floorHeight: sanitizedParams.floorHeight || prevModel.floorHeight || 2.9,
    elevatorCount:
      sanitizedParams.elevatorCount !== undefined
        ? sanitizedParams.elevatorCount
        : prevModel.elevatorCount,
    flatsPerFloor:
      sanitizedParams.flatsPerFloor ||
      Math.max(1, Math.round(totalFlats / Math.max(1, resFloors))),
    hasGroundFloorShop: !!sanitizedParams.hasGroundFloorShop,
    hasBasementShop:
      sanitizedParams.hasBasementShop !== undefined
        ? sanitizedParams.hasBasementShop
        : prevModel.hasBasementShop,
    basementPurpose:
      sanitizedParams.basementPurpose !== undefined
        ? sanitizedParams.basementPurpose
        : prevModel.basementPurpose,
    basementShopCount:
      sanitizedParams.basementShopCount !== undefined
        ? sanitizedParams.basementShopCount
        : prevModel.basementShopCount,
    shopLocation:
      sanitizedParams.shopLocation !== undefined
        ? sanitizedParams.shopLocation
        : prevModel.shopLocation,
    basementConfig:
      sanitizedParams.basementConfig !== undefined
        ? sanitizedParams.basementConfig
        : prevModel.basementConfig,
    shopCount: sanitizedParams.shopCount || 1,
    shopHeight: sanitizedParams.shopHeight || 3.8,
    shopArea:
      sanitizedParams.shopArea !== undefined ? sanitizedParams.shopArea : prevModel.shopArea,
    contractorFlatIds: sanitizedParams.contractorFlatIds,
    showContractorShare3D: sanitizedParams.showContractorShare3D,
    contractorShareRate: sanitizedParams.contractorShareRate,
    projectModel: sanitizedParams.projectModel,
    flatCount: totalFlats,
    roomType: sanitizedParams.roomType || prevModel.roomType,
    hasCantilever: sanitizedParams.hasCantilever,
    cantileverDepth: sanitizedParams.cantileverDepth,
    cantileverDirection: sanitizedParams.cantileverDirection,
    facadeCantilevers: sanitizedParams.facadeCantilevers || prevModel.facadeCantilevers,
    roofType: sanitizedParams.roofType || prevModel.roofType,
    mansardFlatCount:
      sanitizedParams.mansardFlatCount !== undefined
        ? sanitizedParams.mansardFlatCount
        : prevModel.mansardFlatCount,
    wallColor: sanitizedParams.wallColor || prevModel.wallColor,
    roofColor: sanitizedParams.roofColor || prevModel.roofColor,
    accentColor: sanitizedParams.accentColor || prevModel.accentColor,
    frameColor: sanitizedParams.frameColor || prevModel.frameColor,
    slabColor: sanitizedParams.slabColor || prevModel.slabColor,
    basementCount:
      sanitizedParams.basementCount !== undefined
        ? sanitizedParams.basementCount
        : prevModel.basementCount,
    facadeStyle: sanitizedParams.facadeStyle || prevModel.facadeStyle,
    balconyDepth:
      sanitizedParams.balconyDepth !== undefined
        ? sanitizedParams.balconyDepth
        : prevModel.balconyDepth,
    polygonPoints: sanitizedParams.polygonPoints || prevModel.polygonPoints,
    facadeConfigs: sanitizedParams.facadeConfigs || prevModel.facadeConfigs,
    mainEntranceFacadeIndex:
      sanitizedParams.mainEntranceFacadeIndex !== undefined
        ? sanitizedParams.mainEntranceFacadeIndex
        : prevModel.mainEntranceFacadeIndex,
    flats: sanitizedParams.flats || prevModel.flats,
  };
}

/**
 * K-4 & Y-4: 3D Bina Modeli (BuildingModelParams) üzerinden yapılan güncellemeleri
 * ProjectParams'a uygularken contractorFlatIds, flats[].isContractorShare,
 * mansardFlatCount, roofAtticType ve shopArea alanlarını aynı işlemde senkronize eden
 * saf yardımcı fonksiyon.
 */
export function applyBuildingModelUpdateToProjectParams(
  prev: ProjectParams,
  updates: Partial<BuildingModelParams> & Partial<Pick<ProjectParams, 'roofAtticType'>>
): ProjectParams {
  const mergedForFootprint: ProjectParams = {
    ...prev,
    footprintInputMode:
      updates.footprintInputMode !== undefined
        ? updates.footprintInputMode
        : prev.footprintInputMode,
    facadeWidth: updates.facadeWidth !== undefined ? updates.facadeWidth : prev.facadeWidth,
    facadeDepth: updates.facadeDepth !== undefined ? updates.facadeDepth : prev.facadeDepth,
    backFacadeLength:
      updates.backFacadeLength !== undefined ? updates.backFacadeLength : prev.backFacadeLength,
    leftFacadeLength:
      updates.leftFacadeLength !== undefined ? updates.leftFacadeLength : prev.leftFacadeLength,
    customFacadeCount:
      updates.customFacadeCount !== undefined ? updates.customFacadeCount : prev.customFacadeCount,
    customFacades:
      updates.customFacades !== undefined ? updates.customFacades : prev.customFacades,
    lShapeFrontMain:
      updates.lShapeFrontMain !== undefined ? updates.lShapeFrontMain : prev.lShapeFrontMain,
    lShapeDepthMain:
      updates.lShapeDepthMain !== undefined ? updates.lShapeDepthMain : prev.lShapeDepthMain,
    lShapeRecessFront:
      updates.lShapeRecessFront !== undefined ? updates.lShapeRecessFront : prev.lShapeRecessFront,
    lShapeRecessDepth:
      updates.lShapeRecessDepth !== undefined ? updates.lShapeRecessDepth : prev.lShapeRecessDepth,
    polygonPoints:
      updates.polygonPoints !== undefined ? updates.polygonPoints : prev.polygonPoints,
  };

  let activeBaseArea = prev.baseBuildArea;
  if (updates.baseBuildArea !== undefined && updates.baseBuildArea > 0) {
    activeBaseArea = updates.baseBuildArea;
  } else if (
    updates.facadeWidth !== undefined ||
    updates.facadeDepth !== undefined ||
    updates.customFacades !== undefined ||
    updates.lShapeFrontMain !== undefined ||
    updates.lShapeDepthMain !== undefined ||
    updates.lShapeRecessFront !== undefined ||
    updates.lShapeRecessDepth !== undefined ||
    updates.polygonPoints !== undefined
  ) {
    const footprintResult = calculateFootprint(
      mergedForFootprint.footprintInputMode,
      mergedForFootprint
    );
    activeBaseArea = footprintResult.area;
  }

  const nextFloorCount = updates.floorCount !== undefined ? updates.floorCount : prev.floorCount;
  const nextFlatsPerFloor =
    updates.flatsPerFloor !== undefined ? updates.flatsPerFloor : prev.flatsPerFloor || 2;
  const nextHasShop =
    updates.hasGroundFloorShop !== undefined
      ? updates.hasGroundFloorShop
      : prev.hasGroundFloorShop || false;
  const nextShopCount =
    updates.shopCount !== undefined ? updates.shopCount : prev.shopCount || 1;
  const nextShopArea =
    updates.shopArea !== undefined ? updates.shopArea : prev.shopArea;
  const nextBasementCount =
    updates.basementCount !== undefined
      ? updates.basementCount
      : prev.basementCount !== undefined
      ? prev.basementCount
      : 1;
  const nextBasementPurpose =
    updates.basementPurpose !== undefined ? updates.basementPurpose : prev.basementPurpose;
  const nextBasementShopCount =
    updates.basementShopCount !== undefined
      ? updates.basementShopCount
      : prev.basementShopCount || 1;
  const nextBasementConfig =
    updates.basementConfig !== undefined ? updates.basementConfig : prev.basementConfig;

  const syncedRoof = resolveSynchronizedRoofAndAtticType(prev, updates);
  const roofType = syncedRoof.roofType;
  const isMansard = roofType === 'mansard';
  const isDuplex = roofType === 'duplex';
  const nextMansardFlatCount =
    updates.mansardFlatCount !== undefined ? updates.mansardFlatCount : prev.mansardFlatCount;

  const calcParamsMerged: ProjectParams = {
    ...prev,
    ...updates,
    baseBuildArea: activeBaseArea,
    floorCount: nextFloorCount,
    flatsPerFloor: nextFlatsPerFloor,
    hasGroundFloorShop: nextHasShop,
    shopCount: nextShopCount,
    ...(nextShopArea !== undefined ? { shopArea: nextShopArea } : {}),
    roofType: roofType,
    roofAtticType: syncedRoof.roofAtticType,
    mansardFlatCount: nextMansardFlatCount,
    basementCount: nextBasementCount,
    basementPurpose: nextBasementPurpose,
    basementShopCount: nextBasementShopCount,
    basementConfig: nextBasementConfig,
  };

  let nextFlatCount = calculateFlatCount(calcParamsMerged);
  if (
    updates.flatCount !== undefined &&
    updates.flatCount > 0 &&
    updates.floorCount === undefined &&
    updates.flatsPerFloor === undefined &&
    updates.hasGroundFloorShop === undefined &&
    updates.roofType === undefined &&
    updates.roofAtticType === undefined &&
    updates.mansardFlatCount === undefined &&
    updates.shopCount === undefined &&
    updates.basementCount === undefined
  ) {
    nextFlatCount = updates.flatCount;
  }

  const footprintResult = calculateFootprint(
    mergedForFootprint.footprintInputMode,
    mergedForFootprint
  );
  const cantileverInfo = calculateCantileverDetails(
    calcParamsMerged,
    activeBaseArea,
    footprintResult
  );
  const upperFloorArea = cantileverInfo.upperFloorArea;

  const roofAtticArea = isDuplex
    ? Math.round(upperFloorArea * 0.65 * 100) / 100
    : isMansard
    ? Math.round(upperFloorArea * 0.70 * 100) / 100
    : 0;

  const baseFlatsInput = updates.flats !== undefined ? updates.flats : prev.flats;

  let synchronizedFlats = synchronizeFlats(
    baseFlatsInput,
    nextFlatCount,
    activeBaseArea,
    nextFloorCount,
    prev.transformationStatus,
    roofType,
    nextFlatsPerFloor,
    nextMansardFlatCount,
    roofAtticArea,
    nextHasShop,
    nextShopCount,
    upperFloorArea,
    nextBasementPurpose,
    nextBasementShopCount,
    nextBasementCount,
    nextBasementConfig,
    updates.shopLocation !== undefined ? updates.shopLocation : prev.shopLocation,
    nextShopArea,
    updates.shopBasementAnnexArea !== undefined ? updates.shopBasementAnnexArea : prev.shopBasementAnnexArea,
    prev.totalLandShareDenominator,
    prev.shopLandShareCoefficient
  );

  const contractorIdsExplicitlyUpdated = Object.prototype.hasOwnProperty.call(
    updates,
    'contractorFlatIds'
  );

  const rawContractorIds = contractorIdsExplicitlyUpdated
    ? updates.contractorFlatIds
    : prev.contractorFlatIds;

  const sanitizedContractorIds = sanitizeContractorFlatIds(rawContractorIds, nextFlatCount);

  if (contractorIdsExplicitlyUpdated || Array.isArray(prev.contractorFlatIds)) {
    synchronizedFlats = syncFlatsContractorShareFlags(
      synchronizedFlats,
      sanitizedContractorIds
    );
  }

  synchronizedFlats = enforceSingleGrantPerOwnerOnFlats(
    synchronizedFlats,
    prev.landowners,
    sanitizedContractorIds
  );

  return {
    ...prev,
    ...updates,
    baseBuildArea: activeBaseArea,
    floorCount: nextFloorCount,
    flatCount: nextFlatCount,
    flatsPerFloor: nextFlatsPerFloor,
    roofType: roofType,
    roofAtticType: syncedRoof.roofAtticType,
    ...(nextMansardFlatCount !== undefined ? { mansardFlatCount: nextMansardFlatCount } : {}),
    ...(nextShopArea !== undefined ? { shopArea: nextShopArea } : {}),
    flats: synchronizedFlats,
    contractorFlatIds: sanitizedContractorIds,
  };
}

// ============================================================================
// Y-1 & 2B-1: METRAJ / MALİYET TUTARLILIĞI (KONFOR, DÜKKAN MUTFAK/KAPI, ORTAK)
// ============================================================================

export interface ComfortTakeoffItem {
  id: string;
  category: 'kaba' | 'ince' | 'tesisat' | 'resmi' | 'ortak';
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  total: number;
  laborShare: number;
}

/**
 * 2B-1: calculatorEngine.ts içindeki ticari dükkan mutfak (%20) ve kapı (%40)
 * formülleriyle birebir eşleşen ince inşaat mutfak (i5 / i5_shop) ve kapı (i6 / i6_shop)
 * metraj kalemlerini üretir. Konut ve dükkan miktarlarını birbirine karıştırmaz.
 */
export function buildKitchenAndDoorTakeoffItems(
  params: Pick<ProjectParams, 'priceKitchen' | 'priceDoors'>,
  results: Pick<CalculationResult, 'residentialUnitsCount' | 'shopUnitsCount'>,
  flatCount: number,
  inceFactor: number
): ComfortTakeoffItem[] {
  const safeFlatCount = Math.max(1, flatCount || 1);
  const totalShopUnits = Math.max(0, results.shopUnitsCount ?? 0);
  const residentialUnitsCount =
    results.residentialUnitsCount !== undefined
      ? Math.max(0, results.residentialUnitsCount)
      : Math.max(0, safeFlatCount - totalShopUnits);

  const safeKitchenPrice = Math.max(0, params.priceKitchen ?? 135000);
  const safeDoorsPrice = Math.max(0, params.priceDoors ?? 85000);

  const effKitchenPrice = Math.round(safeKitchenPrice * inceFactor * 100) / 100;
  const effDoorsPrice = Math.round(safeDoorsPrice * inceFactor * 100) / 100;

  const shopBaseKitchenPrice = Math.round(safeKitchenPrice * 0.2);
  const shopBaseDoorsPrice = Math.round(safeDoorsPrice * 0.4);
  const effShopKitchenPrice = Math.round(shopBaseKitchenPrice * inceFactor * 100) / 100;
  const effShopDoorsPrice = Math.round(shopBaseDoorsPrice * inceFactor * 100) / 100;

  const items: ComfortTakeoffItem[] = [];

  if (totalShopUnits === 0) {
    items.push(
      {
        id: 'i5',
        category: 'ince',
        name: 'Lake / Akrilik Mutfak Dolabı & Tezgah',
        unit: 'Daire',
        quantity: residentialUnitsCount,
        unitPrice: effKitchenPrice,
        total: Math.round(residentialUnitsCount * effKitchenPrice * 100) / 100,
        laborShare: 20,
      },
      {
        id: 'i6',
        category: 'ince',
        name: 'Ahşap Panel & Çelik Kapı Setleri',
        unit: 'Daire',
        quantity: residentialUnitsCount,
        unitPrice: effDoorsPrice,
        total: Math.round(residentialUnitsCount * effDoorsPrice * 100) / 100,
        laborShare: 20,
      }
    );
    return items;
  }

  // Konut mutfak kalemi
  if (residentialUnitsCount > 0) {
    items.push({
      id: 'i5',
      category: 'ince',
      name: 'Lake / Akrilik Mutfak Dolabı & Tezgah (Konut)',
      unit: 'Daire',
      quantity: residentialUnitsCount,
      unitPrice: effKitchenPrice,
      total: Math.round(residentialUnitsCount * effKitchenPrice * 100) / 100,
      laborShare: 20,
    });
  }

  // Ticari dükkan mutfak/çay ocağı kalemi (%20 katsayı)
  items.push({
    id: 'i5_shop',
    category: 'ince',
    name: 'Ticari Dükkan Çay Ocağı / Mini Mutfak Nişi (%20 Ticari Katsayı)',
    unit: 'Dükkan',
    quantity: totalShopUnits,
    unitPrice: effShopKitchenPrice,
    total: Math.round(totalShopUnits * effShopKitchenPrice * 100) / 100,
    laborShare: 20,
  });

  // Konut kapı kalemi
  if (residentialUnitsCount > 0) {
    items.push({
      id: 'i6',
      category: 'ince',
      name: 'Ahşap Panel & Çelik Kapı Setleri (Konut)',
      unit: 'Daire',
      quantity: residentialUnitsCount,
      unitPrice: effDoorsPrice,
      total: Math.round(residentialUnitsCount * effDoorsPrice * 100) / 100,
      laborShare: 20,
    });
  }

  // Ticari dükkan kapı kalemi (%40 katsayı)
  items.push({
    id: 'i6_shop',
    category: 'ince',
    name: 'Ticari Dükkan Giriş & WC Kapı Doğrama Seti (%40 Ticari Katsayı)',
    unit: 'Dükkan',
    quantity: totalShopUnits,
    unitPrice: effShopDoorsPrice,
    total: Math.round(totalShopUnits * effShopDoorsPrice * 100) / 100,
    laborShare: 20,
  });

  return items;
}

/**
 * 2B-1: Ortak kategori ('ortak') altındaki manualEqualExtraCost (o1) ve
 * inflationBufferAmount (o_inflation_buffer) kalemlerini üretir.
 */
export function buildCommonCategoryTakeoffItems(
  params: Pick<
    ProjectParams,
    | 'manualEqualExtraCost'
    | 'manualEqualExtraCostLabel'
    | 'hasInflationBuffer'
    | 'inflationBufferRate'
  >,
  results: Pick<CalculationResult, 'inflationBufferAmount'>
): ComfortTakeoffItem[] {
  const safeManualExtraCost = Math.max(
    0,
    Number.isFinite(params.manualEqualExtraCost) ? params.manualEqualExtraCost || 0 : 0
  );

  return [
    ...(safeManualExtraCost > 0
      ? [
          {
            id: 'o1',
            category: 'ortak' as const,
            name: params.manualEqualExtraCostLabel || 'Ortak Ekstra Malik Gideri',
            unit: 'Lump-sum',
            quantity: 1,
            unitPrice: safeManualExtraCost,
            total: safeManualExtraCost,
            laborShare: 0,
          },
        ]
      : []),
    ...(params.hasInflationBuffer && results.inflationBufferAmount
      ? [
          {
            id: 'o_inflation_buffer',
            category: 'ortak' as const,
            name: `Fiyat İstikrar Sigortası / Enflasyon Risk Payı (%${params.inflationBufferRate || 15})`,
            unit: 'Risk Payı',
            quantity: 1,
            unitPrice: results.inflationBufferAmount,
            total: results.inflationBufferAmount,
            laborShare: 50,
          },
        ]
      : []),
  ];
}

/**
 * 2B-1: Metraj cetvelindeki tüm kategorilerin ('kaba', 'ince', 'tesisat', 'resmi', 'ortak')
 * toplam tutar, işçilik ve malzeme kırılımlarını çift sayım olmadan hesaplar.
 */
export function computeTakeoffCategoryTotals(items: readonly ComfortTakeoffItem[]): {
  roughCost: number;
  fineCost: number;
  systemsCost: number;
  officialCostCombined: number;
  commonCost: number;
  roughLabor: number;
  roughMaterial: number;
  fineLabor: number;
  fineMaterial: number;
  systemsLabor: number;
  systemsMaterial: number;
  officialLabor: number;
  officialMaterial: number;
  commonLabor: number;
  commonMaterial: number;
  totalSum: number;
  totalLabor: number;
  totalMaterial: number;
} {
  const sumByCategory = (cat: ComfortTakeoffItem['category']) =>
    items.filter((i) => i.category === cat).reduce((sum, i) => sum + i.total, 0);

  const laborByCategory = (cat: ComfortTakeoffItem['category']) =>
    items
      .filter((i) => i.category === cat)
      .reduce((sum, i) => sum + (i.total * i.laborShare) / 100, 0);

  const roughCost = sumByCategory('kaba');
  const fineCost = sumByCategory('ince');
  const systemsCost = sumByCategory('tesisat');
  const officialCostCombined = sumByCategory('resmi');
  const commonCost = sumByCategory('ortak');

  const roughLabor = laborByCategory('kaba');
  const roughMaterial = Math.max(0, roughCost - roughLabor);

  const fineLabor = laborByCategory('ince');
  const fineMaterial = Math.max(0, fineCost - fineLabor);

  const systemsLabor = laborByCategory('tesisat');
  const systemsMaterial = Math.max(0, systemsCost - systemsLabor);

  const officialLabor = laborByCategory('resmi');
  const officialMaterial = Math.max(0, officialCostCombined - officialLabor);

  const commonLabor = laborByCategory('ortak');
  const commonMaterial = Math.max(0, commonCost - commonLabor);

  const totalSum = roughCost + fineCost + systemsCost + officialCostCombined + commonCost;
  const totalLabor = roughLabor + fineLabor + systemsLabor + officialLabor + commonLabor;
  const totalMaterial =
    roughMaterial + fineMaterial + systemsMaterial + officialMaterial + commonMaterial;

  return {
    roughCost,
    fineCost,
    systemsCost,
    officialCostCombined,
    commonCost,
    roughLabor,
    roughMaterial,
    fineLabor,
    fineMaterial,
    systemsLabor,
    systemsMaterial,
    officialLabor,
    officialMaterial,
    commonLabor,
    commonMaterial,
    totalSum,
    totalLabor,
    totalMaterial,
  };
}

/**
 * Y-1: Hesaplama motorunun (calculatorEngine.ts) ürettiği 10 konfor/yenilik
 * maliyeti kalemini CostDetailsTab metraj ve maliyet listesi için tekil ve
 * eksiksiz biçimde üretir (bathroomHumidityFanCost dahil, çift ekleme olmadan).
 */
export function buildComfortSystemTakeoffItems(
  params: ProjectParams,
  results: CalculationResult,
  flatCount: number
): ComfortTakeoffItem[] {
  const safeFlatCount = Math.max(1, flatCount || 1);

  return [
    ...(params.hasUnderfloorHeating && results.underfloorHeatingCost
      ? [
          {
            id: 't5',
            category: 'tesisat' as const,
            name: 'Lüks Sulu Yerden Isıtma Sistemi (Konfor Upgrade)',
            unit: 'm²',
            quantity: (() => {
              const unitP =
                params.underfloorHeatingPricePerM2 !== undefined && params.underfloorHeatingPricePerM2 > 0
                  ? params.underfloorHeatingPricePerM2
                  : 750;
              return Math.round(results.underfloorHeatingCost / unitP);
            })(),
            unitPrice:
              params.underfloorHeatingPricePerM2 !== undefined && params.underfloorHeatingPricePerM2 >= 0
                ? params.underfloorHeatingPricePerM2
                : 750,
            total: results.underfloorHeatingCost,
            laborShare: 30,
          },
        ]
      : []),
    ...(params.hasWaterFiltration && results.waterFiltrationCost
      ? [
          {
            id: 't6',
            category: 'tesisat' as const,
            name: 'Bina Girişi Endüstriyel Merkezi Su Arıtma & Filtrasyon Sistemi',
            unit: 'Sistem',
            quantity: 1,
            unitPrice: results.waterFiltrationCost,
            total: results.waterFiltrationCost,
            laborShare: 10,
          },
        ]
      : []),
    ...(params.hasAcOption && results.acCostTotal
      ? [
          {
            id: 't7',
            category: 'tesisat' as const,
            name: `A++ Inverter Klima Sistemi (${results.acBtuInfo || '18.000 BTU/h'}) - Salon Konfor Paketi`,
            unit: 'Daire',
            quantity: results.acUnitCount || safeFlatCount,
            unitPrice:
              results.acCostPerFlat ||
              Math.round(results.acCostTotal / (results.acUnitCount || safeFlatCount || 1)),
            total: results.acCostTotal,
            laborShare: results.acLaborShare || 15,
          },
        ]
      : []),
    ...(params.hasThermostaticShowerMixer && results.thermostaticMixerCost
      ? [
          {
            id: 't8',
            category: 'tesisat' as const,
            name: 'Termostatik Banyo Duş Bataryası (38°C Emniyet Kilitli, Haşlanma Önleyici Kartuş)',
            unit: 'Daire/Banyo',
            quantity: results.thermostaticMixerUnits || safeFlatCount,
            unitPrice: results.thermostaticMixerPricePerFlat || 6500,
            total: results.thermostaticMixerCost,
            laborShare: 15,
          },
        ]
      : []),
    ...(params.hasLinearShowerDrain && results.linearDrainCost
      ? [
          {
            id: 't9',
            category: 'tesisat' as const,
            name: 'Duş Kabini Lineer Su Süzgeci / Duş Kanalı (304 Paslanmaz Çelik, Koku Çekvalfli, Etekli Yalıtım)',
            unit: 'Daire/Duş',
            quantity: results.linearDrainUnits || safeFlatCount,
            unitPrice: results.linearDrainPricePerFlat || 2800,
            total: results.linearDrainCost,
            laborShare: 25,
          },
        ]
      : []),
    ...(params.hasBathroomHumidityFan && results.bathroomHumidityFanCost
      ? [
          {
            id: 't9b',
            category: 'tesisat' as const,
            name: 'Nem Sensörlü Sessiz Banyo Havalandırma Fanı (Higrostatlı Otomatik Nem Tahliye, Geri Tepme Klapeli)',
            unit: 'Daire/Banyo',
            quantity: results.bathroomHumidityFanUnits || safeFlatCount,
            unitPrice: results.bathroomHumidityFanPricePerFlat || 3200,
            total: results.bathroomHumidityFanCost,
            laborShare: 20,
          },
        ]
      : []),
    ...(params.hasTouchlessKitchenFaucet && results.touchlessKitchenFaucetCost
      ? [
          {
            id: 't10',
            category: 'tesisat' as const,
            name: 'Fotoselli Mutfak & Banyo Batarya Seti (Temassız Kızılötesi Sensörlü, Hijyenik & Su Tasarruflu)',
            unit: 'Daire/Set',
            quantity: results.touchlessKitchenFaucetUnits || safeFlatCount,
            unitPrice: results.touchlessKitchenFaucetPricePerFlat || 8500,
            total: results.touchlessKitchenFaucetCost,
            laborShare: 15,
          },
        ]
      : []),
    ...(params.hasSmartDoorLock && results.smartDoorLockCost
      ? [
          {
            id: 't11',
            category: 'tesisat' as const,
            name: 'Motorlu & Biyometrik Akıllı Daire Kapısı Kilit Sistemi (Parmak İzli + Dokunmatik Şifreli + Mobil Uygulamalı DESİ/Kale/Smart)',
            unit: 'Daire Kapısı',
            quantity: results.smartDoorLockUnits || safeFlatCount,
            unitPrice: results.smartDoorLockPricePerFlat || 8500,
            total: results.smartDoorLockCost,
            laborShare: 15,
          },
        ]
      : []),
    ...(params.hasGenerator && results.generatorCost
      ? [
          {
            id: 't12',
            category: 'tesisat' as const,
            name: `Otomatik Dizel Jeneratör & ATS Transfer Panosu (${params.generatorScope === 'full_building' ? 'Tam Bina & Daireler' : 'Ortak Alan, Asansör & Hidrofor'}) (Aksa / Alimar / Teksan veya muadili)`,
            unit: 'Sistem',
            quantity: 1,
            unitPrice: results.generatorCost,
            total: results.generatorCost,
            laborShare: 15,
          },
        ]
      : []),
    ...(params.hasPorcelainCountertop && results.porcelainCountertopCost
      ? [
          {
            id: 'i8',
            category: 'ince' as const,
            name: '12-15mm Lüks Porselen Mutfak Tezgahı ve Alınlığı (Lamar / Neolith / Belenco veya muadili)',
            unit: 'Daire/Mutfak',
            quantity: results.porcelainCountertopUnits || safeFlatCount,
            unitPrice: results.porcelainCountertopPricePerFlat || 25000,
            total: results.porcelainCountertopCost,
            laborShare: 15,
          },
        ]
      : []),
  ];
}

// ============================================================================
// Y-2 & 2B-2: ON KONFOR ÖZELLİĞİNİN VE BODRUM ETİKETLERİNİN TEKNİK ŞARTNAME TUTARLILIĞI
// ============================================================================

export const SPECIFICATION_EMPTY_COMFORT_MESSAGE =
  'İlave opsiyonel konfor donanımı seçilmemiştir; standart teknik şartname donanımları uygulanacaktır.';

type SpecificationComfortFeatureKey =
  | 'underfloorHeating'
  | 'waterFiltration'
  | 'acOption'
  | 'thermostaticShowerMixer'
  | 'linearShowerDrain'
  | 'bathroomHumidityFan'
  | 'touchlessKitchenFaucet'
  | 'smartDoorLock'
  | 'generator'
  | 'porcelainCountertop';

export interface SpecificationComfortFeatureItem {
  key: SpecificationComfortFeatureKey;
  icon: string;
  title: string;
  description: string;
  selected: boolean;
}

/**
 * Y-2: Uygulamadaki 10 konfor/yenilik özelliğinin tamamını tek bir ortak veri
 * kaynağından üretir. SpecificationTab ekran görünümü ve yazdırma HTML çıktısı
 * bu fonksiyonu kullanarak birebir aynı özellikleri ve seçilme durumlarını gösterir.
 */
export function getSpecificationComfortFeatures(
  params: ProjectParams,
  results?: Pick<CalculationResult, 'acBtuInfo'>
): SpecificationComfortFeatureItem[] {
  const acBtuLabel = results?.acBtuInfo || '18.000 BTU/h';
  const acScopeLabel =
    params.acScope === 'residential_only' ? '(Yalnızca Konutlar)' : '(Tüm Birimler)';
  const generatorScopeLabel =
    params.generatorScope === 'full_building'
      ? '(Tüm Bina & Daireler)'
      : '(Asansör, Hidrofor & Ortak Alanlar)';

  return [
    {
      key: 'underfloorHeating',
      icon: '🔥',
      title: 'Yerden Isıtma',
      description:
        'Sulu yerden ısıtma sistemi ile homojen zemin ısınması ve enerji tasarrufu.',
      selected: Boolean(params.hasUnderfloorHeating),
    },
    {
      key: 'waterFiltration',
      icon: '💧',
      title: 'Su Arıtma',
      description:
        'Bina şebeke girişinde merkezi klor, tortu ve kireç filtrasyon sistemi.',
      selected: Boolean(params.hasWaterFiltration),
    },
    {
      key: 'acOption',
      icon: '❄️',
      title: 'İklimlendirme',
      description: `A++ Inverter klima sistemi (${acBtuLabel}) ${acScopeLabel}.`,
      selected: Boolean(params.hasAcOption),
    },
    {
      key: 'thermostaticShowerMixer',
      icon: '🚿',
      title: 'Banyo Duş Bataryası',
      description:
        '38°C emniyet kilitli, haşlanma korumalı, anlık basınç dengeleyici ve %30 su tasarruflu termostatik duş bataryası seti (Yalnızca Konutlar — Dükkanlar Hariç).',
      selected: Boolean(params.hasThermostaticShowerMixer),
    },
    {
      key: 'linearShowerDrain',
      icon: '📐',
      title: 'Duş Drenajı',
      description:
        'Duş kabinlerinde 304 kalite paslanmaz çelik ızgaralı, koku önleyici çekvalfli hemzemin lineer duş süzgeci (Yalnızca Konutlar — Dükkanlar Hariç).',
      selected: Boolean(params.hasLinearShowerDrain),
    },
    {
      key: 'bathroomHumidityFan',
      icon: '🌀',
      title: 'Banyo Nem Havalandırma Fanı',
      description:
        'Banyo ve ıslak hacimlerde bağıl nem (%60-%90) yükseldiğinde otomatik devreye giren higrostat sensörlü, geri tepme klapeli sessiz buhar/küf tahliye fanı (Yalnızca Konutlar — Dükkanlar Hariç).',
      selected: Boolean(params.hasBathroomHumidityFan),
    },
    {
      key: 'touchlessKitchenFaucet',
      icon: '🚰',
      title: 'Mutfak & Banyo Bataryası',
      description:
        'Mutfak eviyesi ve banyo lavabosunda temassız kızılötesi sensörlü, hijyenik ve %40 su tasarruflu fotoselli akıllı batarya seti veya muadili.',
      selected: Boolean(params.hasTouchlessKitchenFaucet),
    },
    {
      key: 'smartDoorLock',
      icon: '🔑',
      title: 'Akıllı Daire Kapısı Kilidi',
      description:
        'Daire çelik giriş kapılarında parmak izli okuyucu, dokunmatik şifre tuş takımı ve mobil uygulama (Bluetooth/Wi-Fi) kontrollü DESİ / Kale / Smart veya muadili motorlu kilit sistemi.',
      selected: Boolean(params.hasSmartDoorLock),
    },
    {
      key: 'generator',
      icon: '⚡',
      title: 'Jeneratör Sistemi',
      description: `Aksa / Alimar / Teksan veya muadili otomatik transfer panolu (ATS) kabinli dizel jeneratör sistemi ${generatorScopeLabel}.`,
      selected: Boolean(params.hasGenerator),
    },
    {
      key: 'porcelainCountertop',
      icon: '🪨',
      title: 'Mutfak Tezgahı',
      description:
        'Lamar / Neolith / Belenco veya muadili 12-15mm lüks porselen plaka tezgah ve süpürgelik/alınlık kaplaması; sıcağa, yanmaya ve çizilmeye %100 dayanıklı leke tutmaz hijyenik yüzey (Konutlar).',
      selected: Boolean(params.hasPorcelainCountertop),
    },
  ];
}

/**
 * Y-2: Teknik şartnamede yalnızca seçili olan konfor/yenilik özelliklerini döndürür.
 */
export function getSelectedSpecificationComfortFeatures(
  params: ProjectParams,
  results?: Pick<CalculationResult, 'acBtuInfo'>
): SpecificationComfortFeatureItem[] {
  return getSpecificationComfortFeatures(params, results).filter((item) => item.selected);
}

/**
 * 2B-2: Teknik şartname (01. Proje Genel Metraj Künyesi ve 03. Cephe, Çatı ve Mimari Bileşenler)
 * için bodrum kat sözel özetlerini tek kaynaktan üretir.
 * - `basementPurpose === 'residential'` veya `basementConfig` içinde `residential` olduğunda
 *   `"Bodrum Dairesi"` ifadesini kullanır.
 * - Çoklu bodrum (`basementConfig`) kombinasyonlarını ekran, PDF ve yazdırma HTML çıktılarında
 *   birebir aynı mantıkla destekler.
 */
export function formatSpecificationBasementSummary(
  params: Pick<
    ProjectParams,
    'basementCount' | 'basementFloors' | 'basementPurpose' | 'basementShopCount' | 'basementConfig'
  >
): {
  shortSummary: string;
  htmlSummary: string;
  detailedSummary: string;
} {
  const safeBasementCount = Math.max(
    0,
    Number(params.basementCount ?? params.basementFloors ?? 1)
  );

  if (safeBasementCount <= 0) {
    return {
      shortSummary: 'Bodrum Kat Planlanmamıştır',
      htmlSummary: 'Bodrum Kat Yok',
      detailedSummary:
        'Bodrum kat planlanmamış olup sığınak ve teknik hacimler zemin katta yönetmelik şartlarına göre ayrılacaktır.',
    };
  }

  let residentialCount = 0;
  let commercialShopCount = 0;
  let hasParking = false;
  let hasShopDepot = false;
  let hasShelterDepot = false;

  if (Array.isArray(params.basementConfig) && params.basementConfig.length > 0) {
    for (const unit of params.basementConfig) {
      const count = Math.max(1, Number(unit.count) || 1);
      if (unit.type === 'residential') {
        residentialCount += count;
      } else if (unit.type === 'commercial_shop') {
        commercialShopCount += count;
      } else if (unit.type === 'parking') {
        hasParking = true;
      } else if (unit.type === 'shop_storage') {
        hasShopDepot = true;
      } else if (unit.type === 'shelter' || unit.type === 'storage') {
        hasShelterDepot = true;
      }
    }
  } else {
    const unitCount = Math.max(1, Number(params.basementShopCount) || 1);
    if (params.basementPurpose === 'residential') {
      residentialCount = unitCount;
    } else if (params.basementPurpose === 'commercial_shop') {
      commercialShopCount = unitCount;
    } else if (params.basementPurpose === 'parking') {
      hasParking = true;
    } else if (params.basementPurpose === 'shop') {
      hasShopDepot = true;
    } else {
      hasShelterDepot = true;
    }
  }

  const shortParts: string[] = [];
  const detailParts: string[] = [];

  if (residentialCount > 0) {
    shortParts.push(`${residentialCount} Adet Bodrum Dairesi`);
    detailParts.push(`${residentialCount} Adet Bodrum Dairesi (Konut Bağımsız Bölüm)`);
  }
  if (commercialShopCount > 0) {
    shortParts.push(`${commercialShopCount} Adet Ticari İşyeri / Dükkan`);
    detailParts.push(`${commercialShopCount} Adet Bodrum Kat Ticari İşyeri / Dükkan`);
  }
  if (hasParking) {
    shortParts.push('Kapalı Otopark');
    detailParts.push('kapalı otopark alanları');
  }
  if (hasShopDepot) {
    shortParts.push('Dükkan Deposu');
    detailParts.push('dükkan deposu');
  }

  if (shortParts.length === 0 || hasShelterDepot) {
    if (!hasParking && shortParts.length === 0) {
      shortParts.push('Sığınak, Su Deposu, Ortak Alan & Kapalı Otopark');
    } else {
      shortParts.push('Sığınak, Su Deposu & Ortak Alanlar');
    }
  } else {
    shortParts.push('Sığınak & Ortak Alanlar');
  }

  detailParts.push(
    'deprem ve sığınak yönetmeliğine tam uyumlu sığınak, su deposu (hidroforlu), yangın tesisatı ve ortak hacimler'
  );

  const joinedShort = shortParts.join(', ');
  const summaryText = `${safeBasementCount} Kat Bodrum (${joinedShort})`;
  const detailedSummary = `${safeBasementCount} Kat Bodrum İmalatı: ${detailParts.join(', ')}.`;

  return {
    shortSummary: summaryText,
    htmlSummary: summaryText,
    detailedSummary,
  };
}

/**
 * Y-2: Teknik şartname ekran tablosu ve yazdırma HTML tablosu için bağımsız bölüm
 * etiketlerini (bodrum dükkânı ve bodrum dairesi dahil) tek kaynaktan biçimlendirir.
 */
export function formatSpecificationUnitLabels(
  flat: Pick<FlatItem, 'id' | 'flatType' | 'floorNumber' | 'hasBasementAnnex'>,
  flatsPerFloor: number = 2
): {
  floorText: string;
  unitTitle: string;
  unitTypeBadge: string;
} {
  const safeFlatsPerFloor = Math.max(1, flatsPerFloor || 2);

  let floorText: string;
  if (flat.flatType === 'shop' && flat.hasBasementAnnex) {
    floorText = 'Zemin + Bodrum Kat';
  } else if (flat.floorNumber !== undefined) {
    if (flat.floorNumber === 0) {
      floorText = 'Zemin Kat';
    } else if (flat.floorNumber < 0) {
      floorText =
        flat.floorNumber === -1
          ? 'Bodrum Kat'
          : `${Math.abs(flat.floorNumber)}. Bodrum Kat`;
    } else {
      floorText = `${flat.floorNumber}. Kat`;
    }
  } else if (flat.flatType === 'shop') {
    floorText = 'Zemin Kat';
  } else if (flat.flatType === 'basement_shop' || flat.flatType === 'basement_flat') {
    floorText = 'Bodrum Kat';
  } else {
    floorText = `${Math.ceil(flat.id / safeFlatsPerFloor)}. Kat`;
  }

  let unitTitle: string;
  let unitTypeBadge: string;

  if (flat.flatType === 'basement_shop') {
    unitTitle = `🏬 Bodrum İşyeri ${flat.id}`;
    unitTypeBadge = 'Bodrum İşyeri';
  } else if (flat.flatType === 'basement_flat') {
    unitTitle = `🏠 Bodrum Daire ${flat.id}`;
    unitTypeBadge = 'Bodrum Dairesi';
  } else if (flat.flatType === 'shop') {
    unitTitle = `🏪 Dükkan ${flat.id}`;
    unitTypeBadge = flat.hasBasementAnnex ? 'Zemin + Bodrum Eklentili Dükkan' : 'Ticari Dükkan';
  } else if (flat.flatType === 'mansard') {
    unitTitle = `🏚️ Daire ${flat.id}`;
    unitTypeBadge = 'Mansart Katı';
  } else if (flat.flatType === 'duplex') {
    unitTitle = `🏠 Daire ${flat.id}`;
    unitTypeBadge = 'Çatı Dubleksi';
  } else {
    unitTitle = `🏠 Daire ${flat.id}`;
    unitTypeBadge = 'Konut';
  }

  return {
    floorText,
    unitTitle,
    unitTypeBadge,
  };
}

export interface SpecificationParticipationRow {
  flatId: number;
  ownerId?: string;
  floorText: string;
  unitTitle: string;
  unitTypeBadge: string;
  ownerName: string;
  tcOrTaxNo: string;
  area: number;
  isContractorShare: boolean;
  consentStatus: SpecificationConsentStatus;
}

/**
 * Teknik şartname "04. HAK SAHİBİ MALİKLER KATILIM TABLOSU" için bağımsız bölüm bazlı
 * (params.flats + params.landowners) satır kayıtlarını üretir.
 * Her bağımsız bölümün maliki, T.C./Vergi No'su, niteliği ve alanı kendi kaydından gelir;
 * bir bağımsız bölümün alanı veya kimlik bilgisi başka bölüme kopyalanmaz.
 */
export function buildSpecificationParticipationRows(
  params: Pick<
    ProjectParams,
    'flats' | 'landowners' | 'contractorFlatIds' | 'flatsPerFloor'
  >,
  results?: Pick<CalculationResult, 'flatResults'> | null
): SpecificationParticipationRow[] {
  const rawFlats = Array.isArray(params.flats) ? params.flats : [];
  const resultFlats = Array.isArray(results?.flatResults) ? results!.flatResults : [];
  const landowners = Array.isArray(params.landowners) ? params.landowners : [];
  const contractorIds = new Set<number>(
    Array.isArray(params.contractorFlatIds) ? params.contractorFlatIds : []
  );
  const safeFlatsPerFloor = Math.max(1, params.flatsPerFloor || 2);

  const sourceUnits: Array<FlatItem | FlatCalcResult> =
    rawFlats.length > 0 ? rawFlats : resultFlats;

  return sourceUnits.map((unit) => {
    const matchedResult = resultFlats.find((r) => r.id === unit.id);
    const isContractorShare = Boolean(
      unit.isContractorShare ||
        contractorIds.has(unit.id) ||
        matchedResult?.isContractorShare
    );

    const { floorText, unitTitle, unitTypeBadge } = formatSpecificationUnitLabels(
      {
        id: unit.id,
        flatType: unit.flatType || matchedResult?.flatType,
        floorNumber:
          unit.floorNumber !== undefined ? unit.floorNumber : matchedResult?.floorNumber,
        hasBasementAnnex:
          unit.hasBasementAnnex !== undefined
            ? unit.hasBasementAnnex
            : matchedResult?.hasBasementAnnex,
      },
      safeFlatsPerFloor
    );

    const unitArea = Math.max(
      0,
      Number(
        rawFlats.length > 0
          ? unit.area ?? 0
          : matchedResult?.area ?? unit.area ?? 0
      ) || 0
    );

    if (isContractorShare) {
      const rawName = (unit.name || '').trim();
      const ownerName =
        !rawName ||
        /^malik\s*\d*$/i.test(rawName) ||
        /^kat maliki\s*\d*$/i.test(rawName) ||
        /^daire sahibi/i.test(rawName)
          ? 'Müteahhit'
          : rawName;
      const consentStatus = getSpecificationFlatConsentStatus({
        isContractorShare: true,
        name: ownerName,
        tc: '-',
      });

      return {
        flatId: unit.id,
        ownerId: undefined,
        floorText,
        unitTitle,
        unitTypeBadge,
        ownerName,
        tcOrTaxNo: '—',
        area: unitArea,
        isContractorShare: true,
        consentStatus,
      };
    }

    const identity = resolveCanonicalFlatOwnerIdentity(
      {
        id: unit.id,
        ownerId: unit.ownerId,
        name: unit.name,
        tc: unit.tc,
      },
      landowners
    );

    const hasExplicitOwnerOrName = Boolean(
      (unit.ownerId && unit.ownerId.trim()) || (unit.name && unit.name.trim())
    );
    const ownerName = hasExplicitOwnerOrName
      ? (identity.displayName || unit.name || 'Atanmamış').trim()
      : 'Atanmamış';
    const rawTc = (identity.tcOrTaxNo || '').trim();
    const tcOrTaxNo = rawTc && !isPlaceholderOwnerTc(rawTc) ? rawTc : '—';

    const consentStatus = getSpecificationFlatConsentStatus({
      isContractorShare: false,
      name: ownerName,
      tc: tcOrTaxNo === '—' ? '' : tcOrTaxNo,
    });

    return {
      flatId: unit.id,
      ownerId: identity.ownerId,
      floorText,
      unitTitle,
      unitTypeBadge,
      ownerName,
      tcOrTaxNo,
      area: unitArea,
      isContractorShare: false,
      consentStatus,
    };
  });
}

// ============================================================================
// Y-3 & 2B-3: 3D TEKLİF GÖRSELİNİN PROJEYE ÖZEL OLMASI VE İZOLASYONU
// ============================================================================

export const OFFER_3D_PREVIEW_GLOBAL_STORAGE_KEY = 'ab_yapi_offer_3d_preview';
const OFFER_3D_PREVIEW_SCOPED_KEY_PREFIX = 'ab_yapi_offer_3d_preview_';

export interface Offer3DPreviewRecord {
  url: string;
  caption: string;
  projectKey?: string;
  projectAddress?: string;
  projectName?: string;
  updatedAt?: string;
}

/**
 * 2B-3: 3D teklif görseli için doğrulanabilir birincil proje kimliğini çözer.
 * - Hem `projectAddress` hem `projectName` varsa birleşik anahtar (`addr__name`) üretir;
 *   böylece aynı arsa adresindeki farklı proje alternatifleri birbirine karışmaz.
 * - Yalnızca adres veya yalnızca isim varsa mevcut olanı kullanır.
 * - İkisi de boşsa boş string döndürür.
 */
export function resolveOffer3DPreviewProjectId(project: {
  projectAddress?: string | null;
  projectName?: string | null;
}): string {
  const addr = (project.projectAddress || '').trim();
  const name = (project.projectName || '').trim();
  if (!addr && !name) {
    return '';
  }
  if (addr && name) {
    return getSafeProjectKey(`${addr}__${name}`);
  }
  return getSafeProjectKey(addr || name);
}

/**
 * 2B-3: Bir proje için 3D görsel aranırken kontrol edilecek aday storage anahtarlarını
 * öncelik sırasıyla döndürür:
 * 1) Birleşik anahtar (`addr__name`)
 * 2) Yalnızca adres anahtarı (`addr`) — eski kayıt uyumluluğu için
 * 3) Yalnızca proje adı anahtarı (`name`) — önce yalnızca `projectName` ile oluşturulup
 *    sonradan `projectAddress` eklenen projelerde görselin kaybolmaması için
 */
function resolveOffer3DPreviewCandidateKeys(project: {
  projectAddress?: string | null;
  projectName?: string | null;
}): string[] {
  const addr = (project.projectAddress || '').trim();
  const name = (project.projectName || '').trim();
  const keys: string[] = [];

  if (addr && name) {
    const combined = getSafeProjectKey(`${addr}__${name}`);
    if (combined) keys.push(combined);
  }
  if (addr) {
    const addrKey = getSafeProjectKey(addr);
    if (addrKey && !keys.includes(addrKey)) keys.push(addrKey);
  }
  if (name) {
    const nameKey = getSafeProjectKey(name);
    if (nameKey && !keys.includes(nameKey)) keys.push(nameKey);
  }

  return keys;
}

/**
 * Y-3 & 2B-3: Kayıtlı bir 3D teklif görselinin verilen projeye ait olup olmadığını doğrular.
 * - Görsel verisi geçerli bir `data:image/` URL'i içermelidir.
 * - Aktif projenin doğrulanabilir bir kimliği (`projectAddress` veya `projectName`) olmalıdır.
 * - Görsel kaydında `projectKey`, `projectAddress` ve `projectName` alanlarının hiçbiri yoksa
 *   (kimliği doğrulanamayan eski kayıt), başka bir projeye sızmaması için `false` döner.
 * - Hem kayıtta hem aktif projede `projectAddress` VE `projectName` doluysa İKİSİNİN BİRLİKTE
 *   eşleşmesi zorunludur (aynı arsa adresindeki farklı proje alternatiflerini izole eder).
 * - Önce yalnızca `projectName` ile kaydedilmiş bir görsele daha sonra aynı projede
 *   `projectAddress` eklendiğinde `projectName` eşleşmesi üzerinden görseli korur.
 * - Eski kayıtta yalnızca `projectAddress` varsa adres eşleşmesi üzerinden doğrular.
 */
export function doesOffer3DPreviewMatchProject(
  record: unknown,
  project: {
    projectAddress?: string | null;
    projectName?: string | null;
  }
): record is Offer3DPreviewRecord {
  if (!record || typeof record !== 'object') return false;
  const candidate = record as Partial<Offer3DPreviewRecord>;
  if (typeof candidate.url !== 'string' || !candidate.url.startsWith('data:image/')) {
    return false;
  }

  const currentProjectKey = resolveOffer3DPreviewProjectId(project);
  if (!currentProjectKey) {
    return false;
  }

  const currentAddrNorm = (project.projectAddress || '').trim().toLocaleLowerCase('tr-TR');
  const currentNameNorm = (project.projectName || '').trim().toLocaleLowerCase('tr-TR');

  const recordKey = typeof candidate.projectKey === 'string' ? candidate.projectKey.trim() : '';
  const recordAddrNorm =
    typeof candidate.projectAddress === 'string'
      ? candidate.projectAddress.trim().toLocaleLowerCase('tr-TR')
      : '';
  const recordNameNorm =
    typeof candidate.projectName === 'string'
      ? candidate.projectName.trim().toLocaleLowerCase('tr-TR')
      : '';

  // Kimliği hiç olmayan eski görselleri hiçbir projede gösterme
  if (!recordKey && !recordAddrNorm && !recordNameNorm) {
    return false;
  }

  // 1) Hem kayıtta hem aktif projede hem adres hem proje adı varsa İKİSİ BİRLİKTE eşleşmelidir
  // (Aynı arsa adresindeki farklı proje alternatiflerinin görselleri birbirine karışmaz)
  if (currentAddrNorm && currentNameNorm && recordAddrNorm && recordNameNorm) {
    return currentAddrNorm === recordAddrNorm && currentNameNorm === recordNameNorm;
  }

  // 2) Her iki tarafta da adres varsa (ve en az bir tarafta proje adı yoksa) adresler eşleşmelidir
  if (currentAddrNorm && recordAddrNorm) {
    return currentAddrNorm === recordAddrNorm;
  }

  // 3) Her iki tarafta da proje adı varsa (ve en az bir tarafta adres yoksa, örn. önce yalnızca
  // projectName ile kaydedilip sonradan projectAddress eklenen proje) proje adları eşleşmelidir
  if (currentNameNorm && recordNameNorm) {
    return currentNameNorm === recordNameNorm;
  }

  // 4) Bir tarafta yalnızca adres, diğer tarafta yalnızca isim veya yalnızca projectKey varsa
  // güvenli anahtar üzerinden kontrol et
  const candidateKeys = resolveOffer3DPreviewCandidateKeys(project);
  if (recordKey) {
    return candidateKeys.includes(recordKey);
  }

  if (recordAddrNorm) {
    return candidateKeys.includes(getSafeProjectKey(recordAddrNorm));
  }

  if (recordNameNorm) {
    return candidateKeys.includes(getSafeProjectKey(recordNameNorm));
  }

  return false;
}

/**
 * Y-3 & 2B-3: 3D görseli aktif proje kimliğiyle ilişkilendirerek kaydeder.
 */
export function saveProjectScopedOffer3DPreview(
  input: {
    url: string;
    caption: string;
    projectAddress?: string | null;
    projectName?: string | null;
    updatedAt?: string;
  },
  storage?: Pick<Storage, 'setItem'>
): Offer3DPreviewRecord | null {
  if (!input.url || !input.url.startsWith('data:image/')) {
    return null;
  }

  const projectAddress = (input.projectAddress || '').trim();
  const projectName = (input.projectName || '').trim();
  const projectKey = resolveOffer3DPreviewProjectId({ projectAddress, projectName });

  const payload: Offer3DPreviewRecord = {
    url: input.url,
    caption: input.caption || '3D Mimari Model — 3D Perspektif Görünüm',
    projectKey: projectKey || undefined,
    projectAddress,
    projectName: projectName || undefined,
    updatedAt: input.updatedAt || new Date().toISOString(),
  };

  const targetStorage =
    storage || (typeof localStorage !== 'undefined' ? localStorage : undefined);

  if (targetStorage) {
    const serialized = JSON.stringify(payload);
    if (projectKey) {
      try {
        targetStorage.setItem(`${OFFER_3D_PREVIEW_SCOPED_KEY_PREFIX}${projectKey}`, serialized);
      } catch {
        // Ignore quota errors on scoped key and attempt global key fallback
      }
    }
    targetStorage.setItem(OFFER_3D_PREVIEW_GLOBAL_STORAGE_KEY, serialized);
  }

  return payload;
}

/**
 * Y-3 & 2B-3: Yalnızca aktif projeye ait olduğu doğrulanan 3D teklif görselini yükler.
 * - Önce birleşik anahtarı (`addr__name`), ardından adres ve isim aday anahtarlarını kontrol eder.
 * - Her aday kaydı `doesOffer3DPreviewMatchProject` ile doğrular; böylece aynı adresteki farklı
 *   isimli alternatifler reddedilirken, önce yalnızca isimle oluşturulup sonradan adres eklenen
 *   projenin kendi görseli korunur.
 */
export function loadProjectScopedOffer3DPreview(
  project: {
    projectAddress?: string | null;
    projectName?: string | null;
  },
  storage?: Pick<Storage, 'getItem'>
): Offer3DPreviewRecord | null {
  const candidateKeys = resolveOffer3DPreviewCandidateKeys(project);
  if (candidateKeys.length === 0) {
    return null;
  }

  const targetStorage =
    storage || (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!targetStorage) {
    return null;
  }

  // 1. Önce aday proje anahtarlarını sırasıyla kontrol et ve kimlik doğrulamasından geçir
  for (const candidateKey of candidateKeys) {
    try {
      const scopedRaw = targetStorage.getItem(
        `${OFFER_3D_PREVIEW_SCOPED_KEY_PREFIX}${candidateKey}`
      );
      if (scopedRaw) {
        const parsed = JSON.parse(scopedRaw);
        if (doesOffer3DPreviewMatchProject(parsed, project)) {
          return parsed;
        }
      }
    } catch {
      // Ignore parse errors
    }
  }

  // 2. Geriye dönük uyumluluk için global anahtarı kontrol et, ancak yalnızca
  // proje kimliği doğrulanabiliyorsa ve bu projeyle eşleşiyorsa kabul et
  try {
    const globalRaw = targetStorage.getItem(OFFER_3D_PREVIEW_GLOBAL_STORAGE_KEY);
    if (globalRaw) {
      const parsed = JSON.parse(globalRaw);
      if (doesOffer3DPreviewMatchProject(parsed, project)) {
        return parsed;
      }
    }
  } catch {
    // Ignore parse errors
  }

  return null;
}

/**
 * Y-5: Kat alanı eşitleme işleminde kullanıcının manuel girdiği arsa payı (landShareNumerator)
 * ve opsiyonel olarak manuel daire alanlarını (preserveManualAreas=true ise) koruyan saf yardımcı fonksiyon.
 */
export function equalizeFloorAreasPreservingManualValues(
  params: ProjectParams,
  options?: {
    preserveManualAreas?: boolean;
    preserveManualLandShares?: boolean;
  }
): FlatItem[] {
  const preserveManualAreas = options?.preserveManualAreas ?? false;
  const preserveManualLandShares = options?.preserveManualLandShares ?? true;

  const syncedParams = applyCalculatorParamsUpdate(params, {});
  const footprintResult = calculateFootprint(syncedParams.footprintInputMode, syncedParams);
  const baseArea =
    syncedParams.baseBuildArea && syncedParams.baseBuildArea > 0
      ? syncedParams.baseBuildArea
      : footprintResult.area;
  const cantileverInfo = calculateCantileverDetails(syncedParams, baseArea, footprintResult);
  const upperFloorArea = cantileverInfo.upperFloorArea;

  const flatsPerFloor = Math.max(1, syncedParams.flatsPerFloor || 2);
  const floorCount = Math.max(1, syncedParams.floorCount || 5);
  const hasShop = Boolean(syncedParams.hasGroundFloorShop);
  const shopCount = hasShop ? Math.max(1, syncedParams.shopCount || 1) : 0;

  const activeBasementCount =
    syncedParams.basementCount !== undefined ? syncedParams.basementCount : 1;
  let activeBasementUnitCount = 0;
  if (activeBasementCount > 0) {
    if (syncedParams.basementConfig && syncedParams.basementConfig.length > 0) {
      activeBasementUnitCount = syncedParams.basementConfig
        .filter((u) => u.type === 'commercial_shop' || u.type === 'residential')
        .reduce((acc, u) => acc + u.count, 0);
    } else if (
      syncedParams.basementPurpose === 'commercial_shop' ||
      syncedParams.basementPurpose === 'residential'
    ) {
      activeBasementUnitCount = Math.max(1, syncedParams.basementShopCount || 1);
    }
  }

  const groundResFlatAvg = Math.max(10, parseFloat((baseArea / flatsPerFloor).toFixed(2)));
  const upperFlatAvg = Math.max(10, parseFloat((upperFloorArea / flatsPerFloor).toFixed(2)));
  const shopAvg = hasShop
    ? syncedParams.shopArea && syncedParams.shopArea > 0
      ? Math.max(10, parseFloat(syncedParams.shopArea.toFixed(2)))
      : Math.max(10, parseFloat((baseArea / Math.max(1, shopCount)).toFixed(2)))
    : upperFlatAvg;
  const basementUnitAvg =
    activeBasementUnitCount > 0
      ? Math.max(10, parseFloat((baseArea / Math.max(1, activeBasementUnitCount)).toFixed(2)))
      : shopAvg;

  const syncedFlatList = syncedParams.flats || [];
  const roofType = syncedParams.roofType || 'gable';
  const roofAtticArea =
    roofType === 'duplex'
      ? Math.round(upperFloorArea * 0.65 * 100) / 100
      : roofType === 'mansard'
      ? Math.round(upperFloorArea * 0.70 * 100) / 100
      : 0;

  const mansardUnits = syncedFlatList.filter((f) => f.flatType === 'mansard');
  const mansardCount = Math.max(1, mansardUnits.length || syncedParams.mansardFlatCount || 1);
  const mansardAreaShare = Math.max(
    10,
    parseFloat((((roofAtticArea > 0 ? roofAtticArea : upperFloorArea * 0.7)) / mansardCount).toFixed(2))
  );
  const duplexUnits = syncedFlatList.filter((f) => f.flatType === 'duplex');
  const duplexAddArea =
    roofType === 'duplex' && duplexUnits.length > 0 && roofAtticArea > 0
      ? roofAtticArea / duplexUnits.length
      : 0;

  const originalFlats = Array.isArray(params.flats) ? params.flats : [];
  const denom = Math.max(1, Number(syncedParams.totalLandShareDenominator || params.totalLandShareDenominator) || 1000);

  const prelimFlats = syncedFlatList.map((flat, idx) => {
    const rawOriginal = originalFlats.find((f) => f.id === flat.id) || originalFlats[idx];

    let targetFloor = flat.floorNumber;
    if (flat.flatType === 'mansard') {
      targetFloor = floorCount;
    } else if (flat.flatType === 'shop') {
      targetFloor = 0;
    } else if (flat.flatType === 'basement_shop' || flat.flatType === 'basement_flat') {
      targetFloor = -1;
    } else if (targetFloor === undefined) {
      const resIdx = Math.max(0, idx - activeBasementUnitCount - shopCount);
      targetFloor = 1 + Math.floor(resIdx / flatsPerFloor);
    }

    let equalArea = upperFlatAvg;
    if (flat.flatType === 'basement_shop' || flat.flatType === 'basement_flat') {
      equalArea = basementUnitAvg;
    } else if (flat.flatType === 'shop') {
      const hasAnnex = Boolean(flat.hasBasementAnnex);
      if (hasAnnex) {
        const annexArea =
          flat.basementAnnexArea && flat.basementAnnexArea > 0
            ? flat.basementAnnexArea
            : syncedParams.shopBasementAnnexArea && syncedParams.shopBasementAnnexArea > 0
            ? syncedParams.shopBasementAnnexArea
            : Math.round(shopAvg * 0.5);
        equalArea = parseFloat((shopAvg + annexArea).toFixed(2));
      } else {
        equalArea = shopAvg;
      }
    } else if (flat.flatType === 'mansard') {
      equalArea = mansardAreaShare;
    } else if (flat.flatType === 'duplex') {
      equalArea = parseFloat((upperFlatAvg + duplexAddArea).toFixed(2));
    } else if (targetFloor === 1 && !hasShop) {
      equalArea = groundResFlatAvg;
    } else {
      equalArea = upperFlatAvg;
    }

    const oldArea = rawOriginal?.area ?? flat.area ?? equalArea;
    const oldShare = rawOriginal?.landShareNumerator ?? flat.landShareNumerator;
    const hadCustomManualLandShare =
      oldShare !== undefined &&
      oldShare > 0 &&
      oldShare !== Math.round(oldArea * 10) &&
      oldShare !== Math.round(equalArea * 10);

    const nextArea =
      preserveManualAreas && rawOriginal?.area !== undefined && rawOriginal.area > 0
        ? rawOriginal.area
        : equalArea;

    const keepOldShare =
      preserveManualLandShares &&
      oldShare !== undefined &&
      oldShare > 0 &&
      (preserveManualAreas || hadCustomManualLandShare);

    return {
      flat,
      targetFloor,
      nextArea,
      keepOldShare,
      oldShare,
    };
  });

  const totalAutoArea = prelimFlats.reduce((s, item) => s + (item.nextArea || 0), 0);
  const autoShareIndices = prelimFlats
    .map((item, i) => (!item.keepOldShare ? i : -1))
    .filter((i) => i >= 0);

  let remainingAutoShare = denom;
  if (preserveManualLandShares) {
    const keptSum = prelimFlats.reduce(
      (s, item) => s + (item.keepOldShare ? (item.oldShare || 0) : 0),
      0
    );
    remainingAutoShare = Math.max(autoShareIndices.length, denom - keptSum);
  }

  let runningAutoShare = 0;
  const totalAutoSubsetArea = autoShareIndices.reduce(
    (s, i) => s + (prelimFlats[i].nextArea || 0),
    0
  );

  return prelimFlats.map((item, idx) => {
    let nextLandShareNumerator: number;
    if (item.keepOldShare && item.oldShare !== undefined) {
      nextLandShareNumerator = item.oldShare;
    } else if (autoShareIndices[autoShareIndices.length - 1] === idx) {
      nextLandShareNumerator = Math.max(1, remainingAutoShare - runningAutoShare);
    } else {
      const share =
        totalAutoSubsetArea > 0
          ? Math.max(1, Math.round((item.nextArea / totalAutoSubsetArea) * remainingAutoShare))
          : totalAutoArea > 0
          ? Math.max(1, Math.round((item.nextArea / totalAutoArea) * denom))
          : Math.max(1, Math.round(denom / Math.max(1, prelimFlats.length)));
      runningAutoShare += share;
      nextLandShareNumerator = share;
    }

    return {
      ...item.flat,
      floorNumber: item.targetFloor,
      area: item.nextArea,
      landShareNumerator: nextLandShareNumerator,
    };
  });
}

export interface ProjectZoningRatios {
  landArea: number;
  baseArea: number;
  totalConstructionArea: number;
  taksPercent: number;
  kaksRatio: number;
}

/**
 * Y-6: Arsa alanı, poligon/taban oturumu, konsol çıkma ve çatı/mansart/dubleks alanlarıyla
 * tam senkronize TAKS (%) ve KAKS (Emsal) oranlarını hesaplayan saf yardımcı fonksiyon.
 */
export function calculateProjectZoningRatios(
  params: ProjectParams,
  results?: Pick<CalculationResult, 'baseArea' | 'totalArea'> | null
): ProjectZoningRatios {
  const landArea = Math.max(0, Number(params.landArea) || 0);
  const footprintResult = calculateFootprint(params.footprintInputMode, params);

  let baseArea = Number(params.baseBuildArea) || 0;
  if (
    params.footprintInputMode === 'polygonDraw' &&
    Array.isArray(params.polygonPoints) &&
    params.polygonPoints.length >= 3
  ) {
    const polyArea = Math.round(calculatePolygonArea(params.polygonPoints) * 10) / 10;
    if (polyArea > 0) {
      baseArea = polyArea;
    }
  } else if (
    params.footprintInputMode === 'dimensions' ||
    params.footprintInputMode === 'lShape' ||
    params.footprintInputMode === 'customFacades'
  ) {
    if (footprintResult.area > 0) {
      baseArea = Math.round(footprintResult.area * 10) / 10;
    }
  }

  if (!baseArea || baseArea <= 0) {
    baseArea = results?.baseArea || footprintResult.area || 0;
  }

  const cantileverInfo = calculateCantileverDetails(params, baseArea, footprintResult);
  const upperFloorArea = cantileverInfo.upperFloorArea;
  const floorCount = Math.max(1, Number(params.floorCount) || 5);
  const roofType = params.roofType || 'gable';
  const roofExtraArea =
    roofType === 'duplex'
      ? Math.round(upperFloorArea * 0.65 * 100) / 100
      : roofType === 'mansard'
      ? Math.round(upperFloorArea * 0.7 * 100) / 100
      : 0;

  const computedTotalArea =
    Math.round((baseArea + Math.max(0, floorCount - 1) * upperFloorArea + roofExtraArea) * 100) /
    100;

  // Eğer results.totalArea mevcutsa ve results.baseArea ile senkronize baseArea uyuşuyorsa results.totalArea kullan
  const totalConstructionArea =
    results &&
    typeof results.totalArea === 'number' &&
    results.totalArea > 0 &&
    Math.abs((results.baseArea || baseArea) - baseArea) <= 0.5
      ? results.totalArea
      : computedTotalArea;

  const taksPercent = landArea > 0 ? (baseArea / landArea) * 100 : 0;
  const kaksRatio = landArea > 0 ? totalConstructionArea / landArea : 0;

  return {
    landArea,
    baseArea,
    totalConstructionArea,
    taksPercent,
    kaksRatio,
  };
}

/**
 * Y-7 & Y-8: Sözleşme ve Şantiye özetlerinde kullanılacak geçerli teklif numarasını
 * (params.offerMeta?.proposalNumber veya deterministik fallback) döndürür.
 */
export function resolveContractProposalNumber(
  params: ProjectParams,
  _companyName?: string
): string {
  const explicit = params.offerMeta?.proposalNumber?.trim();
  if (explicit) {
    return explicit;
  }
  return buildInitializedOfferMeta(params).proposalNumber;
}

export interface ContractAnnexOwnerResolution {
  isContractor: boolean;
  ownerId?: string;
  ownerName: string;
  ownerTc: string;
  ownerPhone?: string;
  landShareNumerator?: number;
  landShareDenominator: number;
  landShareText: string;
  matchedLandowner?: LandownerItem;
}

function isPlaceholderOwnerName(name?: string | null): boolean {
  if (!name) return true;
  const trimmed = name.trim();
  if (!trimmed) return true;
  return /^(kat maliki|daire|dükkan|dukkan|bodrum ticari işyeri|bodrum daire|bağımsız bölüm|bagimsiz bolum|malik|hak sahibi)\s*\d*$/i.test(
    trimmed
  );
}

export function isPlaceholderOwnerTc(tc?: string | null): boolean {
  if (!tc) return true;
  const trimmed = tc.trim();
  if (!trimmed || trimmed === '-') return true;
  return /^100000000\d+$/.test(trimmed);
}

/**
 * Sözleşme Ek-1 (Bağımsız Bölüm ve Malik Tablosu) için malik bilgilerini çözer.
 * Eşleşme SADECE bağımsız bölümün benzersiz kimliğine (`flat.id`) ve açık malik bağlantısına
 * (`ownerId`, gerekirse bölümün kendi yer tutucu olmayan TC/ad kaydı) göre yapılır;
 * asla dizi sıra numarasına (`flatIndex`) göre başka bir malike düşmez.
 */
export function resolveContractAnnexOwnerInfo(
  flat: Pick<
    FlatCalcResult | FlatItem,
    'id' | 'name' | 'tc' | 'area' | 'landShareNumerator' | 'isContractorShare'
  > & {
    ownerId?: string;
    landShareDenominator?: number;
    phone?: string;
  },
  params: ProjectParams,
  _flatIndex?: number
): ContractAnnexOwnerResolution {
  const allFlats = Array.isArray(params.flats) ? params.flats : [];
  // SADECE benzersiz id ile kaynak bağımsız bölümü bul (sıra numarasıyla fallback yok)
  const rawFlat = allFlats.find((f) => f.id === flat.id);
  const contractorIds = Array.isArray(params.contractorFlatIds) ? params.contractorFlatIds : [];
  const landowners = Array.isArray(params.landowners) ? params.landowners : [];

  const defaultDenominator =
    rawFlat?.landShareDenominator || params.totalLandShareDenominator || 1000;

  const idResolved = resolveOwnerForUnitById(flat, allFlats, landowners, contractorIds);

  if (idResolved.isContractor) {
    const num = flat.landShareNumerator ?? rawFlat?.landShareNumerator;
    return {
      isContractor: true,
      ownerName: idResolved.ownerName,
      ownerTc: '-',
      ownerPhone: '-',
      landShareNumerator: num,
      landShareDenominator: defaultDenominator,
      landShareText: num && defaultDenominator ? `${num}/${defaultDenominator}` : '-',
    };
  }

  const matchedOwner = idResolved.matchedLandowner;
  const candidateOwnerId = idResolved.ownerId;
  const ownerIdWasMissingOrNotFound = !matchedOwner;

  const flatArea = Number(rawFlat?.area ?? flat.area ?? 0);
  const autoAreaShare = flatArea > 0 ? Math.round(flatArea * 10) : 0;
  const flatShareNum = flat.landShareNumerator ?? rawFlat?.landShareNumerator;
  const flatHasCustomShare =
    flatShareNum !== undefined && flatShareNum > 0 && flatShareNum !== autoAreaShare;

  // Çoklu bağımsız bölüme sahip maliklerde malik toplam arsa payını (matchedOwner.landShareNumerator)
  // her satırda tekrarlamak yerine malike bağlı bölümler arasında alana orantılı bölüştür.
  let ownerFallbackShare = matchedOwner?.landShareNumerator;
  if (matchedOwner && ownerFallbackShare !== undefined && ownerFallbackShare > 0) {
    const ownerLinkedFlats = allFlats.filter((f) => {
      if (f.isContractorShare || contractorIds.includes(f.id)) return false;
      if (f.ownerId === matchedOwner.id) return true;
      return false;
    });

    if (ownerLinkedFlats.length > 1) {
      const targetUnitIndex = ownerLinkedFlats.findIndex((f) => f.id === (rawFlat?.id ?? flat.id));
      if (targetUnitIndex >= 0) {
        const totalOwnerArea = ownerLinkedFlats.reduce((s, f) => s + Math.max(0, Number(f.area) || 0), 0);
        let allocated = 0;
        for (let i = 0; i < ownerLinkedFlats.length; i++) {
          const isLast = i === ownerLinkedFlats.length - 1;
          const unitShare = isLast
            ? Math.max(0, ownerFallbackShare - allocated)
            : totalOwnerArea > 0
            ? Math.round((Math.max(0, Number(ownerLinkedFlats[i].area) || 0) / totalOwnerArea) * ownerFallbackShare)
            : Math.round(ownerFallbackShare / ownerLinkedFlats.length);
          if (i === targetUnitIndex) {
            ownerFallbackShare = unitShare;
            break;
          }
          allocated += unitShare;
        }
      }
    }
  }

  const resolvedShareNumerator =
    !ownerIdWasMissingOrNotFound &&
    flatShareNum !== undefined &&
    flatShareNum > 0 &&
    (flatHasCustomShare || matchedOwner?.landShareNumerator === undefined || matchedOwner.landShareNumerator <= 0)
      ? flatShareNum
      : ownerFallbackShare !== undefined && ownerFallbackShare > 0
      ? ownerFallbackShare
      : flatShareNum;

  const resolvedShareDenominator =
    (ownerIdWasMissingOrNotFound || !flatHasCustomShare) &&
    matchedOwner?.landShareNumerator !== undefined &&
    matchedOwner.landShareNumerator > 0 &&
    matchedOwner?.landShareDenominator &&
    matchedOwner.landShareDenominator > 0
      ? matchedOwner.landShareDenominator
      : defaultDenominator;

  const landShareText =
    resolvedShareNumerator && resolvedShareDenominator
      ? `${resolvedShareNumerator}/${resolvedShareDenominator}`
      : '-';

  return {
    isContractor: false,
    ownerId: candidateOwnerId,
    ownerName: idResolved.ownerName,
    ownerTc: idResolved.ownerTc,
    ownerPhone: idResolved.ownerPhone !== '-' ? idResolved.ownerPhone : undefined,
    landShareNumerator: resolvedShareNumerator,
    landShareDenominator: resolvedShareDenominator,
    landShareText,
    matchedLandowner: matchedOwner,
  };
}

// ============================================================================
// 4. AŞAMA: TEK TABLO MALİK SENKRONİZASYONU VE MERKEZİ ARSA PAYI MOTORU
// ============================================================================

/**
 * Bir bağımsız bölümün gerçekten atanmamış (boş) olup olmadığını kontrol eder.
 * "Malik 1", "Malik 2", "Kat Maliki 1" gibi standart malik adları ATANMIŞ kabul edilir.
 */
export function isExplicitlyUnassignedFlat(
  flat: Pick<FlatItem, 'id' | 'name' | 'ownerId' | 'isContractorShare'>,
  contractorFlatIds?: readonly number[]
): boolean {
  const isContractor =
    Boolean(flat.isContractorShare) || Boolean(contractorFlatIds?.includes(flat.id));
  if (isContractor) return false;
  if (flat.ownerId && flat.ownerId.trim()) return false;
  const trimmed = (flat.name || '').trim();
  if (!trimmed) return true;
  return /^(atanmamış|atanmamis|boş|bos|seçilmedi|secilmedi|-)$/i.test(trimmed);
}

/**
 * Bağımsız bölümlerin tapu arsa paylarından (landShareNumerator) maliklerin
 * toplam arsa payı (landShareNumerator) ve hisse yüzdelerini (sharePercent)
 * tek merkezden hesaplar.
 */
export function recalculateCentralLandSharesFromFlats(
  params: Pick<
    ProjectParams,
    'flats' | 'landowners' | 'contractorFlatIds' | 'totalLandShareDenominator'
  >
): {
  flats: FlatItem[];
  landowners: LandownerItem[];
} {
  const denom = Math.max(1, Number(params.totalLandShareDenominator) || 1000);
  const contractorSet = new Set<number>(params.contractorFlatIds || []);
  const totalFlatsArea = (params.flats || []).reduce((s, f) => s + Math.max(0, f.area || 0), 0);
  const flats = (params.flats || []).map((f) => ({
    ...f,
    landShareNumerator:
      f.landShareNumerator !== undefined && f.landShareNumerator >= 0
        ? Math.round(f.landShareNumerator)
        : totalFlatsArea > 0
        ? Math.max(1, Math.round(((f.area || 0) / totalFlatsArea) * denom))
        : Math.max(1, Math.round(denom / Math.max(1, (params.flats || []).length))),
    landShareDenominator: denom,
  }));

  const landowners = Array.isArray(params.landowners) ? [...params.landowners] : [];
  if (landowners.length === 0) {
    return { flats, landowners };
  }

  const ownerFlats = flats.filter(
    (f) => !f.isContractorShare && !contractorSet.has(f.id)
  );
  const totalOwnerFlatsNum = ownerFlats.reduce(
    (sum, f) => sum + (f.landShareNumerator || 0),
    0
  );

  const validOwnerIds = new Set(landowners.map((o) => o.id));
  const ownerNumMap = new Map<string, number>();
  const ownerUnitCountMap = new Map<string, number>();
  let assignedOwnerFlatsNum = 0;

  ownerFlats.forEach((f) => {
    if (!f.ownerId || !validOwnerIds.has(f.ownerId)) return;
    const shareNum = f.landShareNumerator || 0;
    assignedOwnerFlatsNum += shareNum;
    ownerNumMap.set(f.ownerId, (ownerNumMap.get(f.ownerId) || 0) + shareNum);
    ownerUnitCountMap.set(f.ownerId, (ownerUnitCountMap.get(f.ownerId) || 0) + 1);
  });

  const allOwnerFlatsAssigned =
    ownerFlats.length > 0 &&
    ownerFlats.every((f) => Boolean(f.ownerId && validOwnerIds.has(f.ownerId))) &&
    assignedOwnerFlatsNum === totalOwnerFlatsNum;

  const nextLandowners = landowners.map((owner) => {
    const unitCount = ownerUnitCountMap.get(owner.id) || 0;
    const ownerNum = ownerNumMap.get(owner.id) || 0;
    if (unitCount > 0) {
      const exactPct =
        totalOwnerFlatsNum > 0
          ? (ownerNum / totalOwnerFlatsNum) * 100
          : 100 / Math.max(1, landowners.length);
      return {
        ...owner,
        landShareNumerator: ownerNum,
        landShareDenominator: denom,
        sharePercent: exactPct,
      };
    }
    return {
      ...owner,
      landShareDenominator: denom,
    };
  });

  return {
    flats,
    landowners: nextLandowners,
  };
}

/**
 * 2. Aşama ve 4. Aşama arasında bağımsız bölümler ile malik kayıtlarını (landowners)
 * eksiksiz eşleştirir; "Malik 1, Malik 2..." bölümlerini otomatik olarak malik kaydına bağlar
 * ve merkezi arsa payı ile 6306 tek-hibe kuralını uygular.
 */
export function ensureUnifiedOwnersAndFlatsSync(
  params: Pick<
    ProjectParams,
    | 'flats'
    | 'landowners'
    | 'contractorFlatIds'
    | 'totalLandShareDenominator'
    | 'landownerCount'
  >
): {
  flats: FlatItem[];
  landowners: LandownerItem[];
  landownerCount: number;
} {
  const denom = Math.max(1, Number(params.totalLandShareDenominator) || 1000);
  const contractorSet = new Set<number>(params.contractorFlatIds || []);
  const sourceFlats = Array.isArray(params.flats) ? [...params.flats] : [];
  const existingOwners = Array.isArray(params.landowners) ? [...params.landowners] : [];

  const nextOwners: LandownerItem[] = existingOwners.map((o, idx) => ({
    ...o,
    name: o.name && o.name.trim() ? o.name.trim() : `Malik ${idx + 1}`,
    landShareDenominator: denom,
  }));

  const ownerById = new Map<string, LandownerItem>();
  const ownerByNameLower = new Map<string, LandownerItem>();
  nextOwners.forEach((o) => {
    ownerById.set(o.id, o);
    ownerByNameLower.set(o.name.trim().toLocaleLowerCase('tr-TR'), o);
  });

  let ownerSeq = 0;
  const linkedFlats: FlatItem[] = sourceFlats.map((flat) => {
    const isContractor = Boolean(flat.isContractorShare) || contractorSet.has(flat.id);
    if (isContractor) {
      return {
        ...flat,
        isContractorShare: true,
        ownerId: undefined,
        name:
          !flat.name || flat.name.trim() === '' || /^kat maliki/i.test(flat.name.trim())
            ? 'Müteahhit'
            : flat.name,
      };
    }

    ownerSeq += 1;
    if (isExplicitlyUnassignedFlat(flat, params.contractorFlatIds)) {
      return {
        ...flat,
        isContractorShare: false,
      };
    }

    // 1. Geçerli ownerId varsa eşleştir — ad ve TC her zaman merkezi malik kaydından alınır
    if (flat.ownerId && ownerById.has(flat.ownerId)) {
      const matched = ownerById.get(flat.ownerId)!;
      const matchedTc = (matched.tcOrTaxNo || '').trim();
      return {
        ...flat,
        isContractorShare: false,
        ownerId: matched.id,
        name: formatLandownerDisplayName(matched),
        tc: matchedTc || (isPlaceholderOwnerTc(flat.tc) ? '' : (flat.tc || '').trim()),
      };
    }

    // 2. İsim üzerinden eşleştir ("Kat Maliki X" ise "Malik X" olarak normalize et)
    const rawTrimmed = (flat.name || '').trim();
    const normalizedName =
      !rawTrimmed ||
      rawTrimmed === 'Müteahhit' ||
      rawTrimmed === 'Hak sahibi' ||
      rawTrimmed === 'Hak Sahibi' ||
      /^kat\s*maliki\s*\d*$/i.test(rawTrimmed)
        ? `Malik ${ownerSeq}`
        : rawTrimmed;

    const nameKey = normalizedName.toLocaleLowerCase('tr-TR');
    if (ownerByNameLower.has(nameKey)) {
      const matched = ownerByNameLower.get(nameKey)!;
      const matchedTc = (matched.tcOrTaxNo || '').trim();
      return {
        ...flat,
        isContractorShare: false,
        ownerId: matched.id,
        name: formatLandownerDisplayName(matched),
        tc: matchedTc || (isPlaceholderOwnerTc(flat.tc) ? '' : (flat.tc || '').trim()),
      };
    }

    // 3. Yeni malik kaydı oluştur ve bağla
    const newId = `owner_auto_${nextOwners.length + 1}_${flat.id}`;
    const cleanTc =
      flat.tc && !isPlaceholderOwnerTc(flat.tc) ? flat.tc.trim() : '';
    const totalSourceArea = sourceFlats.reduce((s, f) => s + Math.max(0, f.area || 0), 0);
    const fallbackShare =
      totalSourceArea > 0
        ? Math.max(1, Math.round(((flat.area || 0) / totalSourceArea) * denom))
        : Math.max(1, Math.round(denom / Math.max(1, sourceFlats.length)));
    const createdOwner: LandownerItem = {
      id: newId,
      name: normalizedName,
      tcOrTaxNo: cleanTc,
      phone: '',
      landShareNumerator: flat.landShareNumerator || fallbackShare,
      landShareDenominator: denom,
      sharePercent: 0,
      existingUnitInfo: `${nextOwners.length + 1}. Hak Sahibi`,
      specialAgreement: '',
    };
    nextOwners.push(createdOwner);
    ownerById.set(createdOwner.id, createdOwner);
    ownerByNameLower.set(nameKey, createdOwner);

    return {
      ...flat,
      isContractorShare: false,
      ownerId: createdOwner.id,
      name: createdOwner.name,
    };
  });

  const enforcedFlats = enforceSingleGrantPerOwnerOnFlats(
    linkedFlats,
    nextOwners,
    params.contractorFlatIds
  );

  const allOwnersHaveExistingShares =
    existingOwners.length > 0 &&
    nextOwners.length === existingOwners.length &&
    nextOwners.some((o) => resolveLandownerSharePercent(o, denom) > 0);

  const syncedShares = allOwnersHaveExistingShares
    ? syncFlatLandSharesFromLandowners(
        {
          flats: enforcedFlats,
          contractorFlatIds: params.contractorFlatIds,
          totalLandShareDenominator: denom,
        },
        nextOwners
      )
    : recalculateCentralLandSharesFromFlats({
        flats: enforcedFlats,
        landowners: nextOwners,
        contractorFlatIds: params.contractorFlatIds,
        totalLandShareDenominator: denom,
      });

  return {
    flats: syncedShares.flats,
    landowners: syncedShares.landowners,
    landownerCount: syncedShares.landowners.length,
  };
}

/**
 * Tek merkezden hem bağımsız bölümlerin (Pay/Payda) hem de maliklerin (Hisse % ve Pay/Payda)
 * arsa paylarını 'm2' (alan orantılı) veya 'equal' (malikler arası eşit) modda dağıtır.
 */
export function distributeCentralLandShares(
  params: Pick<
    ProjectParams,
    | 'flats'
    | 'landowners'
    | 'contractorFlatIds'
    | 'totalLandShareDenominator'
    | 'landownerCount'
    | 'shopLandShareCoefficient'
  >,
  mode: 'm2' | 'equal'
): {
  flats: FlatItem[];
  landowners: LandownerItem[];
} {
  const denom = Math.max(1, Number(params.totalLandShareDenominator) || 1000);
  const synced = ensureUnifiedOwnersAndFlatsSync(params);
  const flats = [...synced.flats];
  const landowners = [...synced.landowners];
  const contractorSet = new Set<number>(params.contractorFlatIds || []);

  if (flats.length === 0) {
    return { flats, landowners };
  }

  const totalArea = flats.reduce((sum, f) => sum + Math.max(1, f.area || 0), 0);

  if (mode === 'm2' || landowners.length === 0) {
    const weighted = calculateWeightedLandShares(flats, {
      denominator: denom,
      shopCoefficient: params.shopLandShareCoefficient,
    });
    const m2Flats = flats.map((f) => {
      const entry = weighted.byUnitId.get(f.id);
      return {
        ...f,
        landShareNumerator: entry ? entry.numerator : 0,
        landShareDenominator: denom,
      };
    });

    return recalculateCentralLandSharesFromFlats({
      flats: m2Flats,
      landowners,
      contractorFlatIds: params.contractorFlatIds,
      totalLandShareDenominator: denom,
    });
  }

  // 'equal' mod: Müteahhit bölümleri alan oranını korurken, malik payı arsa payı havuzu
  // aktif malikler arasında EŞİT bölüştürülür; çoklu bölümü olan malikin payı kendi bölümlerine m² oranında dağıtılır.
  const contractorFlats = flats.filter(
    (f) => Boolean(f.isContractorShare) || contractorSet.has(f.id)
  );
  const ownerFlats = flats.filter(
    (f) => !f.isContractorShare && !contractorSet.has(f.id)
  );

  if (ownerFlats.length === 0) {
    let acc = 0;
    const eqFlats = flats.map((f, idx) => {
      const isLast = idx === flats.length - 1;
      const share = isLast ? Math.max(0, denom - acc) : Math.round(denom / flats.length);
      acc += share;
      return { ...f, landShareNumerator: share, landShareDenominator: denom };
    });
    return { flats: eqFlats, landowners };
  }

  const contractorArea = contractorFlats.reduce((s, f) => s + Math.max(1, f.area || 0), 0);
  const contractorPool =
    contractorFlats.length > 0
      ? Math.round((contractorArea / Math.max(1, totalArea)) * denom)
      : 0;
  const ownerPool = Math.max(0, denom - contractorPool);

  const flatShareMap = new Map<number, number>();

  // 1. Müteahhit bölümlerinin kendi içindeki payları (Hamilton tam sayı dengeleme)
  if (contractorFlats.length > 0) {
    const contractorShares = distributeIntegerTotalByWeights(
      contractorFlats.map((f) => Math.max(1, f.area || 0)),
      contractorPool
    );
    contractorFlats.forEach((f, idx) => {
      flatShareMap.set(f.id, contractorShares[idx]);
    });
  }

  // 2. Kayıtlı tüm malikler için tam hassasiyetli eşit hisse (100 / N) ve dengeli pay/payda dağıtımı
  const validOwners = getValidRegisteredLandowners(landowners);
  const equalExactSharePct = validOwners.length > 0 ? 100 / validOwners.length : 0;
  const equalOwnerNumerators = distributeIntegerTotalByWeights(
    validOwners.map(() => 1),
    ownerPool
  );
  const ownerNumById = new Map<string, number>();
  validOwners.forEach((o, idx) => {
    ownerNumById.set(o.id, equalOwnerNumerators[idx]);
  });

  const activeOwners = validOwners.filter((o) =>
    ownerFlats.some((f) => f.ownerId === o.id)
  );

  if (activeOwners.length === 0) {
    const flatShares = distributeIntegerTotalByWeights(
      ownerFlats.map(() => 1),
      ownerPool
    );
    ownerFlats.forEach((f, idx) => {
      flatShareMap.set(f.id, flatShares[idx]);
    });
  } else {
    const activeOwnerNumerators = distributeIntegerTotalByWeights(
      activeOwners.map(() => 1),
      ownerPool
    );
    activeOwners.forEach((owner, oIdx) => {
      const ownerTargetShare = activeOwnerNumerators[oIdx];
      if (activeOwners.length === validOwners.length) {
        ownerNumById.set(owner.id, ownerTargetShare);
      }

      const unitsOfOwner = ownerFlats.filter((f) => f.ownerId === owner.id);
      const unitShares = distributeIntegerTotalByWeights(
        unitsOfOwner.map((u) => Math.max(1, u.area || 0)),
        ownerTargetShare
      );
      unitsOfOwner.forEach((u, uIdx) => {
        flatShareMap.set(u.id, unitShares[uIdx]);
      });
    });

    // Atanmamış malik bölümleri varsa 0 kalmaması için kalan havuz korunur (aktif malikler toplamı = ownerPool)
  }

  const nextFlats = flats.map((f) => ({
    ...f,
    landShareNumerator: flatShareMap.get(f.id) ?? f.landShareNumerator ?? 0,
    landShareDenominator: denom,
  }));

  const nextLandowners: LandownerItem[] = validOwners.map((owner) => ({
    ...owner,
    sharePercent: equalExactSharePct,
    landShareNumerator: ownerNumById.get(owner.id) ?? 0,
    landShareDenominator: denom,
  }));

  return {
    flats: nextFlats,
    landowners: nextLandowners,
  };
}

/**
 * Tek tabloda bir bağımsız bölümün arsa payı (Pay) değiştirildiğinde
 * hem o bağımsız bölümü hem de bağlı malikin (ve diğer maliklerin) toplam arsa payı ve % hissesini günceller.
 */
export function updateCentralFlatLandShare(
  params: Pick<
    ProjectParams,
    'flats' | 'landowners' | 'contractorFlatIds' | 'totalLandShareDenominator'
  >,
  flatId: number,
  newNumerator: number
): {
  flats: FlatItem[];
  landowners: LandownerItem[];
} {
  const denom = Math.max(1, Number(params.totalLandShareDenominator) || 1000);
  const safeNum = Math.max(0, Math.round(Number(newNumerator) || 0));
  const nextFlats = (params.flats || []).map((f) =>
    f.id === flatId
      ? {
          ...f,
          landShareNumerator: safeNum,
          landShareDenominator: denom,
        }
      : f
  );

  return recalculateCentralLandSharesFromFlats({
    flats: nextFlats,
    landowners: params.landowners,
    contractorFlatIds: params.contractorFlatIds,
    totalLandShareDenominator: denom,
  });
}

/**
 * Tek tabloda bir malikin arsa hisse yüzdesi (%) değiştirildiğinde,
 * malik payı arsa payı havuzundan o malike düşen Pay miktarını hesaplayıp
 * malikin bağımsız bölümlerine m² oranında yansıtır ve diğer maliklerle senkronize eder.
 */
export function updateCentralOwnerSharePercent(
  params: Pick<
    ProjectParams,
    'flats' | 'landowners' | 'contractorFlatIds' | 'totalLandShareDenominator'
  >,
  ownerId: string,
  newSharePercent: number
): {
  flats: FlatItem[];
  landowners: LandownerItem[];
} {
  const denom = Math.max(1, Number(params.totalLandShareDenominator) || 1000);
  const clampedPct = Math.max(0, Math.min(100, Number(newSharePercent) || 0));
  const contractorSet = new Set<number>(params.contractorFlatIds || []);
  const flats = [...(params.flats || [])];
  const landowners = [...(params.landowners || [])];

  const ownerFlats = flats.filter(
    (f) => !f.isContractorShare && !contractorSet.has(f.id)
  );
  const contractorFlats = flats.filter(
    (f) => Boolean(f.isContractorShare) || contractorSet.has(f.id)
  );
  const rawTotalNum = flats.reduce(
    (s, f) => s + Math.max(0, f.landShareNumerator || 0),
    0
  );
  const rawContractorPoolNum = contractorFlats.reduce(
    (s, f) => s + Math.max(0, f.landShareNumerator || 0),
    0
  );

  const normalizedContractorShareMap = new Map<number, number>();
  let contractorPoolNum = rawContractorPoolNum;
  if (contractorFlats.length > 0 && (rawContractorPoolNum >= denom || rawTotalNum > denom * 1.05)) {
    const totalArea = flats.reduce((s, f) => s + Math.max(1, f.area || 0), 0);
    const contractorArea = contractorFlats.reduce((s, f) => s + Math.max(1, f.area || 0), 0);
    contractorPoolNum = Math.min(
      denom - 1,
      Math.max(0, Math.round((contractorArea / Math.max(1, totalArea)) * denom))
    );
    let cAcc = 0;
    contractorFlats.forEach((cf, idx) => {
      const isLast = idx === contractorFlats.length - 1;
      const share = isLast
        ? Math.max(0, contractorPoolNum - cAcc)
        : Math.round((Math.max(1, cf.area || 0) / Math.max(1, contractorArea)) * contractorPoolNum);
      cAcc += share;
      normalizedContractorShareMap.set(cf.id, share);
    });
  }

  const totalOwnerPoolNum = Math.max(1, denom - Math.min(contractorPoolNum, denom - 1));
  const targetOwnerTotalNum = Math.round((clampedPct / 100) * totalOwnerPoolNum);
  const unitsOfOwner = ownerFlats.filter((f) => f.ownerId === ownerId);

  if (unitsOfOwner.length > 0) {
    const ownerArea = unitsOfOwner.reduce((s, u) => s + Math.max(1, u.area || 0), 0);
    let acc = 0;
    const unitShareMap = new Map<number, number>();
    unitsOfOwner.forEach((u, idx) => {
      const isLast = idx === unitsOfOwner.length - 1;
      const area = Math.max(1, u.area || 0);
      const share = isLast
        ? Math.max(0, targetOwnerTotalNum - acc)
        : Math.round((area / Math.max(1, ownerArea)) * targetOwnerTotalNum);
      acc += share;
      unitShareMap.set(u.id, share);
    });

    const nextFlats = flats.map((f) =>
      unitShareMap.has(f.id)
        ? {
            ...f,
            landShareNumerator: unitShareMap.get(f.id)!,
            landShareDenominator: denom,
          }
        : normalizedContractorShareMap.has(f.id)
        ? {
            ...f,
            landShareNumerator: normalizedContractorShareMap.get(f.id)!,
            landShareDenominator: denom,
          }
        : f
    );

    const nextLandowners = landowners.map((o) =>
      o.id === ownerId
        ? {
            ...o,
            sharePercent: clampedPct,
            landShareNumerator: targetOwnerTotalNum,
            landShareDenominator: denom,
          }
        : o
    );

    return {
      flats: nextFlats,
      landowners: nextLandowners,
    };
  }

  const nextFlats =
    normalizedContractorShareMap.size > 0
      ? flats.map((f) =>
          normalizedContractorShareMap.has(f.id)
            ? {
                ...f,
                landShareNumerator: normalizedContractorShareMap.get(f.id)!,
                landShareDenominator: denom,
              }
            : f
        )
      : flats;

  return {
    flats: nextFlats,
    landowners: landowners.map((o) =>
      o.id === ownerId
        ? {
            ...o,
            sharePercent: clampedPct,
            landShareNumerator: targetOwnerTotalNum,
            landShareDenominator: denom,
          }
        : o
    ),
  };
}

/**
 * Tek tabloda bir satırın malik adı, TC/Vergi No veya Telefon bilgisi düzenlendiğinde
 * ownerId bağını KOPARMADAN doğrudan bağlı LandownerItem kaydını ve aynı malike ait
 * diğer tüm bağımsız bölümleri senkron günceller.
 */
export function updateUnifiedOwnerFieldOnFlat(
  params: Pick<
    ProjectParams,
    'flats' | 'landowners' | 'contractorFlatIds' | 'totalLandShareDenominator' | 'landownerCount'
  >,
  flatId: number,
  field: 'name' | 'tc' | 'phone',
  value: string
): {
  flats: FlatItem[];
  landowners: LandownerItem[];
} {
  const synced = ensureUnifiedOwnersAndFlatsSync(params);
  const targetFlat = synced.flats.find((f) => f.id === flatId);
  if (!targetFlat) {
    return { flats: synced.flats, landowners: synced.landowners };
  }

  const targetOwnerId = targetFlat.ownerId;
  if (!targetOwnerId) {
    const nextFlats = synced.flats.map((f) =>
      f.id === flatId
        ? {
            ...f,
            ...(field === 'name' ? { name: value } : {}),
            ...(field === 'tc' ? { tc: value } : {}),
          }
        : f
    );
    return { flats: nextFlats, landowners: synced.landowners };
  }

  const nextLandowners = synced.landowners.map((o) => {
    if (o.id !== targetOwnerId) return o;
    return {
      ...o,
      ...(field === 'name' ? { name: value } : {}),
      ...(field === 'tc' ? { tcOrTaxNo: value } : {}),
      ...(field === 'phone' ? { phone: value } : {}),
    };
  });

  const nextFlats = synced.flats.map((f) => {
    if (f.ownerId !== targetOwnerId) return f;
    return {
      ...f,
      ...(field === 'name' ? { name: value } : {}),
      ...(field === 'tc' ? { tc: value } : {}),
    };
  });

  return {
    flats: nextFlats,
    landowners: nextLandowners,
  };
}

/**
 * Kayıtlı arsa maliğinin tüm ekranlarda (tablo, kart, şema, sözleşme, teklif)
 * kullanılacak standart görünen adını üretir.
 */
export function formatLandownerDisplayName(
  owner: Pick<LandownerItem, 'name' | 'companyName'>
): string {
  const baseName = (owner.name || '').trim();
  const company = (owner.companyName || '').trim();
  if (!baseName) return company || 'İsimsiz Malik';
  return company ? `${baseName} (${company})` : baseName;
}

export { resolveLandownerSharePercent, computeBalancedLandownerLandAreas };

/**
 * Kayıtlı maliklerin hisse yüzdelerini (`sharePercent`) 4. aşamadaki bağlı bağımsız bölümlerin
 * `landShareNumerator / landShareDenominator` değerlerine m² ağırlıklı ve kayıpsız yansıtır.
 */
export function syncFlatLandSharesFromLandowners(
  params: Pick<ProjectParams, 'flats' | 'contractorFlatIds' | 'totalLandShareDenominator'>,
  landowners: readonly LandownerItem[]
): {
  flats: FlatItem[];
  landowners: LandownerItem[];
} {
  const denom = Math.max(1, Number(params.totalLandShareDenominator) || 1000);
  const contractorSet = new Set<number>(params.contractorFlatIds || []);
  const sourceFlats = Array.isArray(params.flats) ? [...params.flats] : [];

  const contractorFlats = sourceFlats.filter(
    (f) => Boolean(f.isContractorShare) || contractorSet.has(f.id)
  );
  const rawTotalNum = sourceFlats.reduce(
    (sum, f) => sum + Math.max(0, f.landShareNumerator || 0),
    0
  );
  const rawContractorPoolNum = contractorFlats.reduce(
    (sum, f) => sum + Math.max(0, f.landShareNumerator || 0),
    0
  );

  const flatTargetMap = new Map<number, number>();
  let contractorPoolNum = rawContractorPoolNum;

  // Varsayılan (alan*10) gibi payda üstüne taşan ham arsa paylarında müteahhit havuzunu alan oranıyla normalize et
  if (contractorFlats.length > 0 && (rawContractorPoolNum >= denom || rawTotalNum > denom * 1.05)) {
    const totalArea = sourceFlats.reduce((sum, f) => sum + Math.max(1, f.area || 0), 0);
    const contractorArea = contractorFlats.reduce((sum, f) => sum + Math.max(1, f.area || 0), 0);
    contractorPoolNum = Math.min(
      denom - 1,
      Math.max(0, Math.round((contractorArea / Math.max(1, totalArea)) * denom))
    );
    let cAcc = 0;
    contractorFlats.forEach((cf, idx) => {
      const isLast = idx === contractorFlats.length - 1;
      const share = isLast
        ? Math.max(0, contractorPoolNum - cAcc)
        : Math.round((Math.max(1, cf.area || 0) / Math.max(1, contractorArea)) * contractorPoolNum);
      cAcc += share;
      flatTargetMap.set(cf.id, share);
    });
  }

  const ownerPoolNum = Math.max(1, denom - Math.min(contractorPoolNum, denom - 1));
  const ownerTargetNumMap = new Map<string, number>();
  const effectiveShares = resolveEffectiveLandownerShares(landowners, denom);
  const effectivePcts = landowners.map(
    (owner) =>
      effectiveShares.sharePercentByOwnerId.get(owner.id) ??
      resolveLandownerSharePercent(owner, denom)
  );
  const totalEffectivePct = effectivePcts.reduce((s, p) => s + p, 0);
  const balancedOwnerNums =
    effectiveShares.isBalancedTo100 && totalEffectivePct > 0
      ? distributeIntegerTotalByWeights(effectivePcts, ownerPoolNum)
      : effectivePcts.map((pct) => Math.round((pct / 100) * ownerPoolNum));

  landowners.forEach((owner, ownerIdx) => {
    const targetOwnerNum = balancedOwnerNums[ownerIdx] ?? 0;
    ownerTargetNumMap.set(owner.id, targetOwnerNum);

    const units = sourceFlats.filter(
      (f) => !f.isContractorShare && !contractorSet.has(f.id) && f.ownerId === owner.id
    );
    if (units.length === 0) return;

    const unitShares = distributeIntegerTotalByWeights(
      units.map((u) => Math.max(1, u.area || 0)),
      targetOwnerNum
    );
    units.forEach((u, idx) => {
      flatTargetMap.set(u.id, unitShares[idx]);
    });
  });

  const nextFlats = sourceFlats.map((flat) => {
    if (!flatTargetMap.has(flat.id)) return flat;
    return {
      ...flat,
      landShareNumerator: flatTargetMap.get(flat.id)!,
      landShareDenominator: denom,
    };
  });

  const nextLandowners = landowners.map((owner, ownerIdx) => {
    const pct = effectivePcts[ownerIdx] ?? resolveLandownerSharePercent(owner, denom);
    const targetNum = ownerTargetNumMap.get(owner.id) ?? Math.round((pct / 100) * denom);
    return {
      ...owner,
      sharePercent: pct,
      landShareNumerator: targetNum,
      landShareDenominator: denom,
    };
  });

  return {
    flats: nextFlats,
    landowners: nextLandowners,
  };
}

/**
 * Proje başlangıcındaki (1. Aşama) merkezi Arsa Malikleri Kayıt Defteri üzerinde yapılan
 * ekleme, güncelleme veya silme işlemlerini tüm bağımsız bölümlere (flats) tek yönlü olarak yansıtır.
 * - Bağlı bağımsız bölümlerin ad ve TC/VKN alanları her zaman merkezi malik kaydından alınır.
 * - Silinen bir maliğe ait bağımsız bölümler temiz biçimde "Atanmamış" durumuna geçirilir.
 * - Eski veya sahte placeholder TC'ler hiçbir zaman başka malike sızdırılmaz.
 * - `options.syncFlatLandShares` true ise malik hisseleri bağlı daire arsa paylarına da yansıtılır.
 */
export function syncFlatsWithLandownerRegistry(
  params: Pick<
    ProjectParams,
    'flats' | 'contractorFlatIds' | 'totalLandShareDenominator'
  >,
  nextLandowners: readonly LandownerItem[],
  options?: { syncFlatLandShares?: boolean }
): {
  landowners: LandownerItem[];
  flats: FlatItem[];
  landownerCount: number;
} {
  const denom = Math.max(1, Number(params.totalLandShareDenominator) || 1000);
  const contractorSet = new Set<number>(params.contractorFlatIds || []);

  const normalizedOwners: LandownerItem[] = nextLandowners.map((owner, idx) => {
    const shareDenom = Math.max(1, Number(owner.landShareDenominator) || denom);
    const pct = resolveLandownerSharePercent(owner, shareDenom);
    const num =
      owner.sharePercent !== undefined && Number.isFinite(owner.sharePercent)
        ? Math.round((pct / 100) * shareDenom)
        : owner.landShareNumerator !== undefined && owner.landShareNumerator >= 0
        ? Math.round(owner.landShareNumerator)
        : Math.round((pct / 100) * shareDenom);

    return {
      ...owner,
      name: (owner.name || '').trim() || `Malik ${idx + 1}`,
      companyName: owner.companyName?.trim() || undefined,
      phone: owner.phone?.trim() || undefined,
      email: owner.email?.trim() || undefined,
      tcOrTaxNo: owner.tcOrTaxNo?.trim() || '',
      existingUnitInfo: owner.existingUnitInfo?.trim() || undefined,
      specialAgreement: owner.specialAgreement?.trim() || undefined,
      sharePercent: pct,
      landShareNumerator: num,
      landShareDenominator: shareDenom,
    };
  });

  const ownerById = new Map<string, LandownerItem>();
  normalizedOwners.forEach((o) => ownerById.set(o.id, o));

  const syncedFlats: FlatItem[] = (params.flats || []).map((flat) => {
    const isContractor = Boolean(flat.isContractorShare) || contractorSet.has(flat.id);
    if (isContractor) {
      return {
        ...flat,
        isContractorShare: true,
        ownerId: undefined,
        name: 'Müteahhit',
        tc: '',
      };
    }

    if (flat.ownerId && ownerById.has(flat.ownerId)) {
      const matched = ownerById.get(flat.ownerId)!;
      return {
        ...flat,
        isContractorShare: false,
        ownerId: matched.id,
        name: formatLandownerDisplayName(matched),
        tc: matched.tcOrTaxNo || '',
      };
    }

    // Silinmiş malik veya henüz atanmamış bölüm -> temiz Atanmamış durumu
    return {
      ...flat,
      isContractorShare: false,
      ownerId: undefined,
      name: 'Atanmamış',
      tc: '',
    };
  });

  const enforcedFlats = enforceSingleGrantPerOwnerOnFlats(
    syncedFlats,
    normalizedOwners,
    params.contractorFlatIds
  );

  if (options?.syncFlatLandShares && normalizedOwners.length > 0) {
    const shareSynced = syncFlatLandSharesFromLandowners(
      {
        flats: enforcedFlats,
        contractorFlatIds: params.contractorFlatIds,
        totalLandShareDenominator: denom,
      },
      normalizedOwners
    );
    return {
      landowners: shareSynced.landowners,
      flats: shareSynced.flats,
      landownerCount: shareSynced.landowners.length,
    };
  }

  return {
    landowners: normalizedOwners,
    flats: enforcedFlats,
    landownerCount: normalizedOwners.length,
  };
}

/**
 * 1. Aşamadaki "Toplam Malik Sayısı" değiştirildiğinde mevcut maliklerin elle girilen
 * ad, TC/VKN, telefon, özel hisse yüzdelerini ve mevcut bölüm tahsislerini EZMEDEN
 * yalnızca eksik malikleri ekler veya sondan çıkarır.
 */
export function resizeLandownerRegistryPreservingShares(
  params: Pick<
    ProjectParams,
    'flats' | 'landowners' | 'contractorFlatIds' | 'totalLandShareDenominator' | 'ownerDistributionMode'
  >,
  targetCountRaw: number
): {
  landowners: LandownerItem[];
  flats: FlatItem[];
  landownerCount: number;
  ownerDistributionMode: 'auto' | 'manual';
} {
  const denom = Math.max(1, Number(params.totalLandShareDenominator) || 1000);
  const targetCount = Math.max(0, Math.min(200, Math.round(Number(targetCountRaw) || 0)));
  const currentOwners = Array.isArray(params.landowners) ? [...params.landowners] : [];
  const contractorSet = new Set<number>(params.contractorFlatIds || []);

  let nextOwners: LandownerItem[];
  if (targetCount === 0) {
    nextOwners = [];
  } else if (targetCount < currentOwners.length) {
    nextOwners = currentOwners.slice(0, targetCount);
  } else if (targetCount > currentOwners.length) {
    const existingShareSum = resolveEffectiveLandownerShares(
      currentOwners,
      denom
    ).totalSharePercent;
    const addedCount = targetCount - currentOwners.length;
    const remainingPct = Math.max(0, Math.round((100 - existingShareSum) * 1e6) / 1e6);
    const perNewPct = addedCount > 0 && remainingPct > 0 ? remainingPct / addedCount : 0;
    const remainingNumerators = distributeIntegerTotalByWeights(
      Array.from({ length: addedCount }, () => (perNewPct > 0 ? 1 : 0)),
      Math.round((remainingPct / 100) * denom)
    );

    const appended: LandownerItem[] = Array.from({ length: addedCount }, (_, idx) => {
      const globalIdx = currentOwners.length + idx + 1;
      const sharePct = remainingPct <= 0 ? 0 : perNewPct;

      return {
        id: `owner_auto_${globalIdx}_${Date.now()}_${idx}`,
        name: `Malik ${globalIdx}`,
        tcOrTaxNo: '',
        phone: '',
        email: '',
        companyName: '',
        landShareNumerator: remainingNumerators[idx] ?? 0,
        landShareDenominator: denom,
        sharePercent: sharePct,
        existingUnitInfo: '',
        specialAgreement: '',
      };
    });

    nextOwners = [...currentOwners, ...appended];
  } else {
    nextOwners = currentOwners;
  }

  // Mevcut atamaları koru; yeni eklenen malikler varsa yalnızca henüz atanmamış bölümlere sırayla yerleştir
  let workingFlats = Array.isArray(params.flats) ? [...params.flats] : [];
  if (targetCount > currentOwners.length) {
    const newOwners = nextOwners.slice(currentOwners.length);
    let newOwnerCursor = 0;
    workingFlats = workingFlats.map((flat) => {
      if (flat.isContractorShare || contractorSet.has(flat.id)) return flat;
      if (flat.ownerId && currentOwners.some((o) => o.id === flat.ownerId)) return flat;
      if (newOwnerCursor < newOwners.length) {
        const assigned = newOwners[newOwnerCursor++];
        return {
          ...flat,
          isContractorShare: false,
          ownerId: assigned.id,
          name: formatLandownerDisplayName(assigned),
          tc: (assigned.tcOrTaxNo || '').trim(),
        };
      }
      return flat;
    });
  }

  const synced = syncFlatsWithLandownerRegistry(
    {
      flats: workingFlats,
      contractorFlatIds: params.contractorFlatIds,
      totalLandShareDenominator: denom,
    },
    nextOwners,
    { syncFlatLandShares: false }
  );

  const ownerFlatsCount = synced.flats.filter(
    (f) => !f.isContractorShare && !contractorSet.has(f.id)
  ).length;

  return {
    landowners: synced.landowners,
    flats: synced.flats,
    landownerCount: synced.landowners.length,
    ownerDistributionMode:
      ownerFlatsCount > Math.max(1, synced.landowners.length)
        ? 'manual'
        : params.ownerDistributionMode || 'auto',
  };
}

/**
 * Kayıtlı maliklerin hisse yüzdelerini ve arsa payı paylarını toplam %100 ve hedef payda olacak şekilde dengeler.
 */
export function normalizeLandownerSharesTo100(
  landowners: readonly LandownerItem[],
  denominator: number = 1000,
  mode: 'proportional' | 'equal' = 'proportional'
): LandownerItem[] {
  const denom = Math.max(1, Math.round(denominator || 1000));
  const validOwners = getValidRegisteredLandowners(landowners);
  if (validOwners.length === 0) return [];

  const resolvedPcts = validOwners.map((o) => resolveLandownerSharePercent(o, denom));
  const totalCurrent = resolvedPcts.reduce((sum, p) => sum + p, 0);
  const useEqual = mode === 'equal' || totalCurrent <= 0;

  const exactPcts = validOwners.map((_, idx) =>
    useEqual ? 100 / validOwners.length : (resolvedPcts[idx] / totalCurrent) * 100
  );
  const balancedNumerators = distributeIntegerTotalByWeights(exactPcts, denom);

  return validOwners.map((owner, idx) => ({
    ...owner,
    sharePercent: exactPcts[idx],
    landShareNumerator: balancedNumerators[idx],
    landShareDenominator: denom,
  }));
}

/**
 * Bağımsız bölümün tipine (`flatType`) göre tutarlı başlığını üretir.
 * Dükkan, bodrum işyeri, mansart, dubleks gibi birimleri yanlışlıkla "Daire" olarak etiketlemez.
 */
export function formatIndependentUnitTitle(
  flat: Pick<FlatItem, 'id' | 'flatType' | 'hasBasementAnnex'>
): string {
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




