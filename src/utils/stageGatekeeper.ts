import { ProjectParams, CalculationResult } from '../types';
import { STANDALONE_TAB_TO_WORKBENCH_STAGE, TabId } from '../config/tabs';
import { calculateBuildingMetrics, DEFAULT_BUILDING_PARAMS } from './buildingModelUtils';
import { isExplicitlyUnassignedFlat } from './workflowConsistencyUtils';
import { isPlaceholderProjectName } from './workbenchHelpers';
import {
  formatTotalSharePercentDisplay,
  resolveEffectiveLandownerShares,
} from './landownerRegistryEngine';

export type StageStatus =
  | 'completed'
  | 'in_progress'
  | 'needs_check'
  | 'incomplete'
  | 'locked';

export interface WorkbenchIssue {
  id: string;
  severity: 'critical' | 'warning';
  stage: number;
  stageLabel: string;
  focusFieldId?: string;
  message: string;
}

export interface StageEvaluation {
  id: number;
  status: StageStatus;
  isOptional: boolean;
  issueCount: number;
  canEnter: boolean;
  blockedByStages: number[];
  lockedReason?: string;
  needsReviewReason?: string;
  hasUpstreamChange?: boolean;
}

export type Stage6SubView = 'cost' | 'admin_report';
export type Stage8SubView = 'offer' | 'contract';

export interface WorkbenchStageNavigationOptions {
  stage6SubView?: Stage6SubView;
  stage8SubView?: Stage8SubView;
  allowLockedFallback?: boolean;
}

export interface WorkbenchNavigationRequest extends WorkbenchStageNavigationOptions {
  step: number;
  focusFieldId?: string;
  nonce: number;
}

export const STAGE6_COST_FOCUS_FIELD_IDS = [
  'stage6CostParamsCard',
  'stage6DurationSelect',
  'stage2OfferUnitPriceInput',
  'stage2ShopOfferUnitPriceInput',
] as const;

export function isStage6CostFocusField(focusFieldId?: string): boolean {
  return Boolean(
    focusFieldId &&
      (STAGE6_COST_FOCUS_FIELD_IDS as readonly string[]).includes(focusFieldId)
  );
}

export function resolveStage6SubViewForNavigation(
  current: Stage6SubView,
  options?: { focusFieldId?: string; explicitSubView?: Stage6SubView }
): Stage6SubView {
  if (options?.explicitSubView) return options.explicitSubView;
  if (isStage6CostFocusField(options?.focusFieldId)) return 'cost';
  return current;
}

export function resolveStage8SubViewForNavigation(
  current: Stage8SubView,
  explicitSubView?: Stage8SubView
): Stage8SubView {
  if (explicitSubView) return explicitSubView;
  return current;
}

export interface WorkbenchEvaluation {
  stages: Record<number, StageEvaluation>;
  issues: WorkbenchIssue[];
  requiredCompleted: number;
  requiredTotal: number;
  requiredPercent: number;
  optionalCompleted: number;
  optionalTotal: number;
  completedStageCount: number;
  isOfferReady: boolean;
  firstIncompleteRequiredStage: number;
  firstIncompleteFocusFieldId?: string;
  upstreamFingerprints: Record<number, string>;
}

const STAGE_TITLES_SHORT: Record<number, string> = {
  1: '1. Aşama (Kimlik & Sözleşme)',
  2: '2. Aşama (Arsa & İmar)',
  3: '3. Aşama (Mimari & Bölümler)',
  4: '4. Aşama (Malik & Tahsis)',
  5: '5. Aşama (3D Tasarım)',
  6: '6. Aşama (Teknik Şartname)',
  7: '7. Aşama (Maliyet & Birim Fiyat)',
  8: '8. Aşama (Teklif & Sözleşme)',
  9: '9. Aşama (Proje & Şantiye)',
};

export function computeStageUpstreamFingerprints(
  params: ProjectParams,
  results: CalculationResult
): Record<number, string> {
  const fp1 = [
    (params.projectName || '').trim(),
    (params.projectAddress || '').trim(),
    params.projectModel || '',
    params.projectType || '',
    params.transformationStatus || '',
    params.includeProfitOwner || '',
    params.contractorShareRate ?? '',
    Boolean(params.hasZoningIncrease) ? 1 : 0,
    params.zoningIncreaseRate ?? '',
    params.zoningExtraFlatsAction || '',
    params.contractorFeeRate ?? '',
  ].join('|');

  const fp2 = [
    Math.round((params.landArea || 0) * 100) / 100,
    Math.round((params.baseBuildArea || 0) * 100) / 100,
    params.footprintInputMode || 'directArea',
    Math.round((params.facadeWidth || 0) * 100) / 100,
    Math.round((params.facadeDepth || 0) * 100) / 100,
    (params.existingBuildings || []).length,
    params.parkingFeeMode || 'none',
  ].join('|');

  const fp3 = [
    params.floorCount || 0,
    params.flatsPerFloor || 0,
    params.basementCount ?? 0,
    params.basementPurpose || '',
    params.basementShopCount || 0,
    (params.basementConfig || []).map((u) => `${u.type}:${u.count}`).join(','),
    Boolean(params.hasGroundFloorShop) ? 1 : 0,
    params.shopCount || 0,
    params.shopLocation || 'ground',
    params.basementLinkedToShop === undefined ? '' : params.basementLinkedToShop ? 1 : 0,
    Math.round((params.shopArea || 0) * 100) / 100,
    Math.round((params.shopBasementAnnexArea || 0) * 100) / 100,
    params.roofType || 'gable',
    params.mansardFlatCount || 0,
    Boolean(params.hasCantilever) ? 1 : 0,
    params.cantileverDepth || 0,
    params.cantileverDirection || 'all',
    params.balconyDepth ?? 0,
    results.flatCount || 0,
    Math.round(results.totalArea || 0),
  ].join('|');

  const fp4 = [
    (params.landowners || [])
      .map(
        (o) =>
          `${o.id}:${(o.name || '').trim()}:${(o.companyName || '').trim()}:${(o.tcOrTaxNo || '').trim()}:${Math.round((o.sharePercent || 0) * 100)}:${o.primaryGrantFlatId ?? ''}:${o.primaryCreditFlatId ?? ''}`
      )
      .join(';'),
    (params.contractorFlatIds || []).join(','),
    (params.flats || [])
      .map(
        (f) =>
          `${f.id}:${f.flatType || 'standard'}:${f.ownerId || ''}:${(f.name || '').trim()}:${(f.tc || '').trim()}:${Math.round((f.area || 0) * 10)}:${
            f.isContractorShare ? 1 : 0
          }:${f.useGrant ? 1 : 0}:${f.useCredit ? 1 : 0}:${Math.round(f.downPayment || 0)}:${f.landShareNumerator ?? ''}`
      )
      .join(';'),
  ].join('|');

  const fp7 = [
    Math.round(results.grandTotal || 0),
    Math.round(results.subTotalCost || 0),
    params.manualFlatUnitPrice || 0,
    params.manualShopUnitPrice || 0,
    params.profitRate || 0,
    params.durationOption || 'auto',
    params.manualMonths || 0,
    params.manualEqualExtraCost || 0,
    params.paymentPlanType || 'stages',
    params.installmentCount || 0,
  ].join('|');

  return {
    1: 'root',
    2: fp1,
    3: `${fp1}::${fp2}`,
    4: `${fp1}::${fp2}::${fp3}`,
    5: `${fp2}::${fp3}`,
    6: `${fp1}::${fp2}::${fp3}::${fp4}`,
    7: `${fp1}::${fp2}::${fp3}::${fp4}`,
    8: `${fp1}::${fp2}::${fp3}::${fp4}::${fp7}`,
    9: `${fp1}::${fp2}::${fp3}::${fp4}::${fp7}`,
  };
}

function getUpstreamChangeHint(stage: number): string {
  if (stage === 2) {
    return '1. Aşamada proje kimliği veya sözleşme modeli güncellendi; parsel ve imar kapsamını kontrol edin.';
  }
  if (stage === 3) {
    return 'Üst aşamada parsel, taban oturumu veya model değiştirildiği için kat ve daire planını kontrol edip onaylayın.';
  }
  if (stage === 4) {
    return '1–3. aşamalardaki değişiklik sonrası bağımsız bölümler güncellendi; malik tahsis ve hisselerini onaylayın.';
  }
  if (stage === 5) {
    return 'Arsa oturumu veya kat planı güncellendiği için 3D model geometrisi otomatik yenilendi.';
  }
  if (stage === 6) {
    return 'Yapı ölçüleri veya model değiştiği için teknik şartname ve metraj özetini gözden geçirin.';
  }
  if (stage === 7) {
    return 'Mimari alanlar veya malik paylaşımı güncellendi; birim m² fiyatları ve maliyet fizibilitesini kontrol edin.';
  }
  if (stage === 8) {
    return 'Önceki aşamalarda yapılan güncelleme sonrası teklif ve sözleşme metinlerini kontrol edin.';
  }
  return 'Proje verilerinde değişiklik yapıldı; şantiye takibini kontrol edin.';
}

export function evaluateWorkbenchProject(
  params: ProjectParams,
  results: CalculationResult,
  isProjectSaved = false
): WorkbenchEvaluation {
  const hasName = Boolean(params.projectName && params.projectName.trim().length > 0);
  const isNamePlaceholder = isPlaceholderProjectName(params.projectName);
  const hasAddress = Boolean(params.projectAddress && params.projectAddress.trim().length > 0);
  const hasLandArea = Boolean(params.landArea && params.landArea > 0);
  const hasBaseArea = Boolean(params.baseBuildArea && params.baseBuildArea > 0);
  const hasFloorCount = Boolean(params.floorCount && params.floorCount > 0);
  const hasFlatsPerFloor = Boolean(params.flatsPerFloor && params.flatsPerFloor > 0);
  const hasFloors = hasFloorCount && hasFlatsPerFloor;
  const hasExistingBuildings = Boolean(params.existingBuildings && params.existingBuildings.length > 0);
  const hasPolygon = Boolean(params.polygonPoints && params.polygonPoints.length >= 3);
  const hasFlats = Boolean(params.flats && params.flats.length > 0 && results.flatCount > 0);
  const flatsAligned = hasFlats && params.flats.length === results.flatCount;
  const hasZeroAreaFlat = hasFlats && params.flats.some((f) => !f.area || f.area <= 0);
  const hasCosts = Boolean(results.totalArea > 0 && results.grandTotal > 0 && results.subTotalCost > 0);

  const baseArea = results.baseArea || params.baseBuildArea || 0;
  const landArea = params.landArea || 0;
  const totalArea = results.totalArea || 0;
  const taksPercent = landArea > 0 ? (baseArea / landArea) * 100 : 0;
  const kaksRatio = landArea > 0 ? totalArea / landArea : 0;
  const footprintExceedsLand = hasLandArea && hasBaseArea && baseArea > landArea;
  const taksHigh = hasLandArea && !footprintExceedsLand && taksPercent > 65;

  const isContractorShare = params.projectModel === 'contractorShare';
  const assignedContractorFlats = (params.contractorFlatIds || []).length;
  const contractorShareRate = params.contractorShareRate || 0;

  const issues: WorkbenchIssue[] = [];

  // =========================================================================
  // 1. AŞAMA: Müşteri ve Proje Tanımlama (Kimlik & Sözleşme Modeli)
  // =========================================================================
  if (!hasName) {
    issues.push({
      id: 'missing-name',
      severity: 'critical',
      stage: 1,
      stageLabel: '1. Aşama',
      focusFieldId: 'projectNameInput',
      message: 'Müşteri / proje adı girilmedi',
    });
  } else if (isNamePlaceholder) {
    issues.push({
      id: 'placeholder-name',
      severity: 'warning',
      stage: 1,
      stageLabel: '1. Aşama',
      focusFieldId: 'projectNameInput',
      message: 'Varsayılan proje adı kullanılıyor — gerçek müşteri/proje adını yazın',
    });
  }
  if (!hasAddress) {
    issues.push({
      id: 'missing-address',
      severity: 'critical',
      stage: 1,
      stageLabel: '1. Aşama',
      focusFieldId: 'projectAddressInput',
      message: 'Proje adresi (ada/parsel) eksik',
    });
  }

  // =========================================================================
  // 2. AŞAMA: Arsa, Parsel ve İmar Analizi
  // =========================================================================
  if (!hasLandArea) {
    issues.push({
      id: 'missing-land',
      severity: 'critical',
      stage: 2,
      stageLabel: '2. Aşama',
      focusFieldId: 'projectLandAreaInput',
      message: 'Arsa alanı girilmedi (TAKS/KAKS hesaplanamıyor)',
    });
  }
  if (!hasBaseArea) {
    issues.push({
      id: 'missing-base',
      severity: 'critical',
      stage: 2,
      stageLabel: '2. Aşama',
      focusFieldId: 'projectBaseAreaInput',
      message: 'Taban oturum alanı girilmedi',
    });
  } else if (footprintExceedsLand) {
    issues.push({
      id: 'base-exceeds-land',
      severity: 'critical',
      stage: 2,
      stageLabel: '2. Aşama',
      focusFieldId: 'projectBaseAreaInput',
      message: `Taban oturumu (${Math.round(baseArea)} m²) arsa alanından (${Math.round(landArea)} m²) büyük`,
    });
  } else if (taksHigh) {
    issues.push({
      id: 'high-taks',
      severity: 'warning',
      stage: 2,
      stageLabel: '2. Aşama',
      focusFieldId: 'projectBaseAreaInput',
      message: `TAKS oranı (%${taksPercent.toFixed(1)}) yüksek — imar sınırını doğrulayın`,
    });
  }

  const totalExistingUnits = (params.existingBuildings || []).reduce(
    (sum, b) => sum + (b.flatCount || 0) + (b.hasShop ? b.shopCount || 0 : 0),
    0
  );
  if (hasExistingBuildings && results.flatCount > 0 && totalExistingUnits > results.flatCount) {
    issues.push({
      id: 'existing-exceeds-planned',
      severity: 'warning',
      stage: 2,
      stageLabel: '2. Aşama',
      message: `Mevcut bölüm sayısı (${totalExistingUnits}) yeni plandan (${results.flatCount}) fazla`,
    });
  }

  if (hasLandArea && hasBaseArea && hasFloors && kaksRatio > 4.5) {
    issues.push({
      id: 'high-kaks',
      severity: 'warning',
      stage: 2,
      stageLabel: '2. Aşama',
      focusFieldId: 'projectBaseAreaInput',
      message: `Emsal (KAKS ${kaksRatio.toFixed(2)}) yüksek — kat/taban hesabını kontrol edin`,
    });
  }

  // =========================================================================
  // 3. AŞAMA: Mimari Tasarım ve Bağımsız Bölüm Planı
  // =========================================================================
  if (!hasFloorCount) {
    issues.push({
      id: 'missing-floors',
      severity: 'critical',
      stage: 3,
      stageLabel: '3. Aşama',
      focusFieldId: 'minimalFloorCountInput',
      message: 'Kat sayısı tanımlanmadı',
    });
  }
  if (!hasFlatsPerFloor) {
    issues.push({
      id: 'missing-flats-per-floor',
      severity: 'critical',
      stage: 3,
      stageLabel: '3. Aşama',
      focusFieldId: 'minimalFlatsPerFloorInput',
      message: 'Katta daire sayısı girilmedi',
    });
  }

  if (hasBaseArea && hasFloors) {
    const metrics = calculateBuildingMetrics({
      ...DEFAULT_BUILDING_PARAMS,
      ...params,
    });
    const flatsPerFloor = params.flatsPerFloor || 2;
    let minNetRequired = 55;
    if (flatsPerFloor === 2) {
      minNetRequired = params.roomType === '3+1' ? 78 : 65;
    } else if (flatsPerFloor >= 3 && flatsPerFloor <= 4) {
      minNetRequired = params.roomType === '1+1' ? 35 : 60;
    } else if (flatsPerFloor >= 5) {
      minNetRequired = 28;
    }

    if (metrics.flatNetArea > 0 && metrics.flatNetArea < minNetRequired) {
      issues.push({
        id: 'min-net-area',
        severity: 'warning',
        stage: 3,
        stageLabel: '3. Aşama',
        focusFieldId: 'minimalFlatsPerFloorInput',
        message: `Daire neti (~${Math.round(metrics.flatNetArea)} m²) imar asgarisi (${minNetRequired} m²) altında`,
      });
    }

    if ((params.floorCount >= 10 || results.flatCount > 20) && (params.elevatorCount ?? 1) < 2) {
      issues.push({
        id: 'double-elevator-required',
        severity: 'warning',
        stage: 3,
        stageLabel: '3. Aşama',
        focusFieldId: 'stage3ElevatorGroup',
        message: '10+ kat / 20+ bölümde çift asansör zorunludur',
      });
    }

    if ((results.flatCount >= 12 || totalArea >= 1500) && params.basementCount === 0) {
      issues.push({
        id: 'shelter-basement-check',
        severity: 'warning',
        stage: 3,
        stageLabel: '3. Aşama',
        focusFieldId: 'stage3BasementCard',
        message: '12+ bölüm veya 1500+ m² yapıda sığınak/bodrum kontrolü gerekli',
      });
    }
  }

  if (!hasFlats) {
    issues.push({
      id: 'missing-flats',
      severity: 'critical',
      stage: 3,
      stageLabel: '3. Aşama',
      focusFieldId: 'minimalFlatsPerFloorInput',
      message: 'Bağımsız bölüm planı oluşturulmadı',
    });
  } else if (!flatsAligned) {
    issues.push({
      id: 'flats-mismatch',
      severity: 'critical',
      stage: 3,
      stageLabel: '3. Aşama',
      focusFieldId: 'minimalFlatsPerFloorInput',
      message: `Bölüm matrisi (${params.flats.length}) kat planıyla (${results.flatCount}) uyuşmuyor`,
    });
  }

  // =========================================================================
  // 4. AŞAMA: Malik Kayıt Defteri, Tahsis ve Paylaşım
  // =========================================================================
  if (flatsAligned && hasZeroAreaFlat) {
    issues.push({
      id: 'zero-area-flat',
      severity: 'warning',
      stage: 4,
      stageLabel: '4. Aşama',
      focusFieldId: 'stage3FlatsMatrixSection',
      message: 'Metrekaresi sıfır olan bağımsız bölüm mevcut',
    });
  }

  const landownersList = params.landowners || [];
  const unassignedUnitsCount = (params.flats || []).filter((f) => {
    const isCont = !!(params.contractorFlatIds?.includes(f.id) || f.isContractorShare);
    if (isCont) return false;
    if (f.ownerId && landownersList.some((o) => o.id === f.ownerId)) return false;
    return isExplicitlyUnassignedFlat(f, params.contractorFlatIds);
  }).length;

  const landownerShareEval = resolveEffectiveLandownerShares(
    landownersList,
    params.totalLandShareDenominator || 1000
  );
  const totalLandownerSharePct = landownerShareEval.totalSharePercent;

  if (landownerShareEval.validLandowners.length > 0 && landownerShareEval.hasShareMismatch) {
    issues.push({
      id: 'landowner-share-mismatch',
      severity: 'warning',
      stage: 4,
      stageLabel: '4. Aşama',
      focusFieldId: 'stage1LandownersSection',
      message: `Malik arsa hisse toplamı (%${formatTotalSharePercentDisplay(totalLandownerSharePct)}) %100 ile uyuşmuyor`,
    });
  }

  if (hasFlats && unassignedUnitsCount > 0 && (landownersList.length > 0 || isContractorShare)) {
    issues.push({
      id: 'unassigned-owner-units',
      severity: 'warning',
      stage: 4,
      stageLabel: '4. Aşama',
      focusFieldId: 'stage3FlatsMatrixSection',
      message: `${unassignedUnitsCount} bağımsız bölüm henüz malik veya müteahhide atanmadı`,
    });
  }

  if (isContractorShare) {
    if (assignedContractorFlats === 0 && contractorShareRate <= 0) {
      issues.push({
        id: 'missing-contractor-share',
        severity: 'critical',
        stage: 4,
        stageLabel: '4. Aşama',
        focusFieldId: 'stage3FlatsMatrixSection',
        message: 'Kat karşılığı için müteahhit payı veya dairesi belirlenmedi',
      });
    } else if (assignedContractorFlats === 0 && contractorShareRate > 0) {
      issues.push({
        id: 'unassigned-contractor-flats',
        severity: 'warning',
        stage: 4,
        stageLabel: '4. Aşama',
        focusFieldId: 'stage3FlatsMatrixSection',
        message: `%${contractorShareRate} oran aktif ancak müteahhit daireleri atanmadı`,
      });
    } else if (assignedContractorFlats > 0 && hasFlats) {
      const totalFlatsArea = (params.flats || []).reduce((s, f) => s + (f.area || 0), 0);
      const contArea = (params.flats || [])
        .filter((f) => !!(params.contractorFlatIds?.includes(f.id) || f.isContractorShare))
        .reduce((s, f) => s + (f.area || 0), 0);
      const actualContPct = totalFlatsArea > 0 ? (contArea / totalFlatsArea) * 100 : 0;
      if (Math.abs(actualContPct - contractorShareRate) > 10) {
        issues.push({
          id: 'contractor-rate-deviation',
          severity: 'warning',
          stage: 4,
          stageLabel: '4. Aşama',
          focusFieldId: 'stage3FlatsMatrixSection',
          message: `Manuel müteahhit payı (%${actualContPct.toFixed(0)}) hedef orandan (%${contractorShareRate}) farklı`,
        });
      }
    }
  }

  // =========================================================================
  // 7. AŞAMA: Maliyet, Birim Fiyat ve Fizibilite
  // =========================================================================
  if (
    params.manualFlatUnitPrice !== undefined &&
    params.manualFlatUnitPrice > 0 &&
    params.manualFlatUnitPrice < 8000
  ) {
    issues.push({
      id: 'low-manual-unit-price',
      severity: 'warning',
      stage: 7,
      stageLabel: '7. Aşama',
      focusFieldId: 'stage2OfferUnitPriceInput',
      message: `Manuel m² birim fiyatı (${params.manualFlatUnitPrice.toLocaleString('tr-TR')} ₺) olağandışı düşük`,
    });
  }

  if (!hasCosts) {
    issues.push({
      id: 'missing-costs',
      severity: 'critical',
      stage: 7,
      stageLabel: '7. Aşama',
      focusFieldId: 'stage6CostParamsCard',
      message: 'İnşaat maliyeti ve teklif bedeli hesaplanamıyor',
    });
  }

  const issueCountByStage = (stageId: number) =>
    issues.filter((i) => i.stage === stageId).length;
  const hasCriticalInStage = (stageId: number) =>
    issues.some((i) => i.stage === stageId && i.severity === 'critical');
  const hasAnyIssueInStage = (stageId: number) =>
    issues.some((i) => i.stage === stageId);

  // Upstream fingerprint tracking & stamp validation
  const upstreamFingerprints = computeStageUpstreamFingerprints(params, results);
  const stamps = params.stageReviewStamps || {};
  const hasUpstreamChange = (stageId: number): boolean => {
    const stamped = stamps[stageId];
    return Boolean(stamped && stamped !== upstreamFingerprints[stageId]);
  };

  // Sequential Gate Matrix (Strict Prerequisite Locking)
  const block1 = hasCriticalInStage(1);
  const block2 = block1 || hasCriticalInStage(2);
  const block3 = block2 || hasCriticalInStage(3);
  const block4 = block3 || hasCriticalInStage(4);
  const block7 = block4 || hasCriticalInStage(7);

  const stageBlockedBy = (stageId: number): number[] => {
    const blockers: number[] = [];
    if (stageId >= 2 && hasCriticalInStage(1)) blockers.push(1);
    if (stageId >= 3 && hasCriticalInStage(2)) blockers.push(2);
    if (stageId >= 4 && hasCriticalInStage(3)) blockers.push(3);
    if (stageId >= 7 && hasCriticalInStage(4)) blockers.push(4);
    if (stageId >= 8 && hasCriticalInStage(7)) blockers.push(7);
    return blockers;
  };

  const buildLockedReason = (stageId: number, blockers: number[]): string | undefined => {
    if (blockers.length > 0) {
      const firstBlocker = blockers[0];
      return `${stageId}. Aşamaya geçmek için önce ${STAGE_TITLES_SHORT[firstBlocker]} içindeki zorunlu eksikleri tamamlayın.`;
    }
    if (stageId === 9 && !isProjectSaved) {
      return '9. Aşama (Şantiye Yönetimi) için önce kurulumu tamamlayıp projeyi arşive kaydedin.';
    }
    return undefined;
  };

  // Required Core Checks
  const requiredChecks: boolean[] = [
    hasName,
    hasAddress,
    hasLandArea && hasBaseArea && !footprintExceedsLand,
    hasFloors,
    flatsAligned && !hasZeroAreaFlat,
    hasCosts,
    ...(isContractorShare ? [assignedContractorFlats > 0 || contractorShareRate > 0] : []),
  ];
  const requiredTotal = requiredChecks.length;
  const requiredCompleted = requiredChecks.filter(Boolean).length;
  const requiredPercent = Math.round((requiredCompleted / requiredTotal) * 100);

  const hasAnyComfort = Boolean(
    params.hasUnderfloorHeating ||
      params.hasWaterFiltration ||
      params.hasAcOption ||
      params.hasThermostaticShowerMixer ||
      params.hasLinearShowerDrain ||
      params.hasBathroomHumidityFan ||
      params.hasTouchlessKitchenFaucet ||
      params.hasSmartDoorLock ||
      params.hasGenerator ||
      params.hasPorcelainCountertop
  );
  const optionalChecks: boolean[] = [
    hasExistingBuildings || hasPolygon,
    assignedContractorFlats > 0 || params.flats.some((f) => Boolean(f.name && f.name.trim())),
    hasAnyComfort,
    isProjectSaved,
  ];
  const optionalTotal = optionalChecks.length;
  const optionalCompleted = optionalChecks.filter(Boolean).length;

  const criticalIssues = issues.filter((i) => i.severity === 'critical');
  const requiredUpstreamNeedsReview = [2, 3, 4, 7].some(hasUpstreamChange);
  const isOfferReady =
    criticalIssues.length === 0 && hasCosts && flatsAligned && !requiredUpstreamNeedsReview;

  // Stage 1: Identity & Contract Model
  const stage1Status: StageStatus =
    !hasName && !hasAddress
      ? 'incomplete'
      : hasCriticalInStage(1)
      ? 'in_progress'
      : hasAnyIssueInStage(1)
      ? 'needs_check'
      : 'completed';

  // Stage 2: Land & Zoning
  const s2Blockers = stageBlockedBy(2);
  const s2CanEnter = !block1;
  const s2UpstreamChanged = hasUpstreamChange(2);
  const stage2Status: StageStatus = !s2CanEnter
    ? 'locked'
    : !hasLandArea && !hasBaseArea
    ? 'incomplete'
    : footprintExceedsLand
    ? 'incomplete'
    : !hasLandArea || !hasBaseArea
    ? 'in_progress'
    : s2UpstreamChanged || hasAnyIssueInStage(2)
    ? 'needs_check'
    : 'completed';

  // Stage 3: Architectural Design & Units
  const s3Blockers = stageBlockedBy(3);
  const s3CanEnter = !block2;
  const s3UpstreamChanged = hasUpstreamChange(3);
  const stage3Status: StageStatus = !s3CanEnter
    ? 'locked'
    : hasCriticalInStage(3)
    ? hasFloorCount || hasFlatsPerFloor || hasFlats
      ? 'in_progress'
      : 'incomplete'
    : s3UpstreamChanged || hasAnyIssueInStage(3)
    ? 'needs_check'
    : hasFloors && flatsAligned
    ? 'completed'
    : 'incomplete';

  // Stage 4: Landowner Registry, Allocation & Sharing
  const s4Blockers = stageBlockedBy(4);
  const s4CanEnter = !block3;
  const s4UpstreamChanged = hasUpstreamChange(4);
  const stage4Status: StageStatus = !s4CanEnter
    ? 'locked'
    : isContractorShare
    ? hasCriticalInStage(4)
      ? 'incomplete'
      : s4UpstreamChanged || hasAnyIssueInStage(4)
      ? 'needs_check'
      : 'completed'
    : hasCriticalInStage(4) || s4UpstreamChanged || hasAnyIssueInStage(4)
    ? 'needs_check'
    : hasFlats && params.flats.some((f) => Boolean(f.name && f.name.trim()))
    ? 'completed'
    : hasFlats
    ? 'in_progress'
    : 'incomplete';

  // Stage 5: 3D Design (Optional; requires Stages 1–3)
  const s5Blockers = stageBlockedBy(5);
  const s5CanEnter = !block3;
  const s5UpstreamChanged = hasUpstreamChange(5);
  const stage5Status: StageStatus = !s5CanEnter
    ? 'locked'
    : !hasBaseArea || !hasFloors
    ? 'incomplete'
    : s5UpstreamChanged
    ? 'needs_check'
    : hasPolygon || (params.facadeWidth > 0 && params.facadeDepth > 0) || hasBaseArea
    ? 'completed'
    : 'in_progress';

  // Stage 6: Technical Spec & Takeoff (Optional; requires Stages 1–3)
  const s6Blockers = stageBlockedBy(6);
  const s6CanEnter = !block3;
  const s6UpstreamChanged = hasUpstreamChange(6);
  const stage6Status: StageStatus = !s6CanEnter
    ? 'locked'
    : !hasBaseArea || !hasFloors || !hasCosts
    ? 'incomplete'
    : s6UpstreamChanged || hasAnyIssueInStage(6)
    ? 'needs_check'
    : hasCosts && hasFlats
    ? 'completed'
    : 'in_progress';

  // Stage 7: Cost, Pricing & Feasibility (Requires Stages 1–4)
  const s7Blockers = stageBlockedBy(7);
  const s7CanEnter = !block4;
  const s7UpstreamChanged = hasUpstreamChange(7);
  const stage7Status: StageStatus = !s7CanEnter
    ? 'locked'
    : !hasCosts
    ? 'incomplete'
    : s7UpstreamChanged || hasAnyIssueInStage(7)
    ? 'needs_check'
    : 'completed';

  // Stage 8: Offer & Contract (Requires Stages 1–4 & 7 critical-free + upstream review confirmed)
  const s8Blockers = stageBlockedBy(8);
  const unreviewedRequiredBlockers = [2, 3, 4, 7].filter(hasUpstreamChange);
  const s8CanEnter = !block7 && unreviewedRequiredBlockers.length === 0 && hasCosts && flatsAligned;
  const s8UpstreamChanged = hasUpstreamChange(8);
  const s8LockedReason =
    s8Blockers.length > 0
      ? buildLockedReason(8, s8Blockers)
      : unreviewedRequiredBlockers.length > 0
      ? `Teklif ve Sözleşme öncesi ${unreviewedRequiredBlockers[0]}. Aşamadaki değişiklikleri kontrol edip onaylayın.`
      : undefined;
  const stage8Status: StageStatus = !s8CanEnter
    ? 'locked'
    : s8UpstreamChanged
    ? 'needs_check'
    : isOfferReady
    ? 'completed'
    : 'incomplete';

  // Stage 9: Site & Execution (Requires OfferReady & Archive Save)
  const s9Blockers = stageBlockedBy(9);
  const s9CanEnter = s8CanEnter && isProjectSaved;
  const s9UpstreamChanged = hasUpstreamChange(9);
  const s9LockedReason =
    s9Blockers.length > 0
      ? buildLockedReason(9, s9Blockers)
      : unreviewedRequiredBlockers.length > 0
      ? `Şantiye yönetimine geçmeden önce ${unreviewedRequiredBlockers[0]}. Aşamadaki değişiklikleri onaylayın.`
      : !isProjectSaved
      ? '9. Aşama (Şantiye Yönetimi) için önce projeyi arşive kaydedin.'
      : undefined;
  const stage9Status: StageStatus = !s9CanEnter
    ? 'locked'
    : s9UpstreamChanged
    ? 'needs_check'
    : isProjectSaved && isOfferReady
    ? 'completed'
    : 'in_progress';

  const stages: Record<number, StageEvaluation> = {
    1: {
      id: 1,
      status: stage1Status,
      isOptional: false,
      issueCount: issueCountByStage(1),
      canEnter: true,
      blockedByStages: [],
    },
    2: {
      id: 2,
      status: stage2Status,
      isOptional: false,
      issueCount: issueCountByStage(2),
      canEnter: s2CanEnter,
      blockedByStages: s2Blockers,
      lockedReason: buildLockedReason(2, s2Blockers),
      hasUpstreamChange: s2UpstreamChanged,
      needsReviewReason: s2UpstreamChanged ? getUpstreamChangeHint(2) : undefined,
    },
    3: {
      id: 3,
      status: stage3Status,
      isOptional: false,
      issueCount: issueCountByStage(3),
      canEnter: s3CanEnter,
      blockedByStages: s3Blockers,
      lockedReason: buildLockedReason(3, s3Blockers),
      hasUpstreamChange: s3UpstreamChanged,
      needsReviewReason: s3UpstreamChanged ? getUpstreamChangeHint(3) : undefined,
    },
    4: {
      id: 4,
      status: stage4Status,
      isOptional: !isContractorShare,
      issueCount: issueCountByStage(4),
      canEnter: s4CanEnter,
      blockedByStages: s4Blockers,
      lockedReason: buildLockedReason(4, s4Blockers),
      hasUpstreamChange: s4UpstreamChanged,
      needsReviewReason: s4UpstreamChanged ? getUpstreamChangeHint(4) : undefined,
    },
    5: {
      id: 5,
      status: stage5Status,
      isOptional: true,
      issueCount: issueCountByStage(5),
      canEnter: s5CanEnter,
      blockedByStages: s5Blockers,
      lockedReason: buildLockedReason(5, s5Blockers),
      hasUpstreamChange: s5UpstreamChanged,
      needsReviewReason: s5UpstreamChanged ? getUpstreamChangeHint(5) : undefined,
    },
    6: {
      id: 6,
      status: stage6Status,
      isOptional: true,
      issueCount: issueCountByStage(6),
      canEnter: s6CanEnter,
      blockedByStages: s6Blockers,
      lockedReason: buildLockedReason(6, s6Blockers),
      hasUpstreamChange: s6UpstreamChanged,
      needsReviewReason: s6UpstreamChanged ? getUpstreamChangeHint(6) : undefined,
    },
    7: {
      id: 7,
      status: stage7Status,
      isOptional: false,
      issueCount: issueCountByStage(7),
      canEnter: s7CanEnter,
      blockedByStages: s7Blockers,
      lockedReason: buildLockedReason(7, s7Blockers),
      hasUpstreamChange: s7UpstreamChanged,
      needsReviewReason: s7UpstreamChanged ? getUpstreamChangeHint(7) : undefined,
    },
    8: {
      id: 8,
      status: stage8Status,
      isOptional: false,
      issueCount: issueCountByStage(8),
      canEnter: s8CanEnter,
      blockedByStages: s8Blockers.length > 0 ? s8Blockers : unreviewedRequiredBlockers,
      lockedReason: s8LockedReason,
      hasUpstreamChange: s8UpstreamChanged,
      needsReviewReason: s8UpstreamChanged ? getUpstreamChangeHint(8) : undefined,
    },
    9: {
      id: 9,
      status: stage9Status,
      isOptional: true,
      issueCount: issueCountByStage(9),
      canEnter: s9CanEnter,
      blockedByStages:
        s9Blockers.length > 0
          ? s9Blockers
          : unreviewedRequiredBlockers.length > 0
          ? unreviewedRequiredBlockers
          : [],
      lockedReason: s9LockedReason,
      hasUpstreamChange: s9UpstreamChanged,
      needsReviewReason: s9UpstreamChanged ? getUpstreamChangeHint(9) : undefined,
    },
  };

  const sortedIssues = [...issues].sort((a, b) => {
    if (a.severity === b.severity) return a.stage - b.stage;
    return a.severity === 'critical' ? -1 : 1;
  });

  const completedStageCount = Object.values(stages).filter((s) => s.status === 'completed').length;

  // Determine first incomplete required stage for archive / smart landing
  const requiredOrder = [1, 2, 3, 4, 7] as const;
  let firstIncompleteRequiredStage = 1;
  let foundIncomplete = false;
  for (const s of requiredOrder) {
    if (
      hasCriticalInStage(s) ||
      stages[s].status === 'incomplete' ||
      stages[s].status === 'in_progress' ||
      stages[s].hasUpstreamChange
    ) {
      firstIncompleteRequiredStage = s;
      foundIncomplete = true;
      break;
    }
  }
  if (!foundIncomplete) {
    firstIncompleteRequiredStage = isOfferReady ? 1 : 8;
  }

  const firstIncompleteIssue =
    sortedIssues.find(
      (i) => i.stage === firstIncompleteRequiredStage && i.severity === 'critical'
    ) || sortedIssues.find((i) => i.stage === firstIncompleteRequiredStage);

  return {
    stages,
    issues: sortedIssues,
    requiredCompleted,
    requiredTotal,
    requiredPercent,
    optionalCompleted,
    optionalTotal,
    completedStageCount,
    isOfferReady,
    firstIncompleteRequiredStage,
    firstIncompleteFocusFieldId: firstIncompleteIssue?.focusFieldId,
    upstreamFingerprints,
  };
}

export interface StageGuardResult {
  allowed: boolean;
  targetStage: number;
  focusFieldId?: string;
  options?: WorkbenchStageNavigationOptions;
  blockedReason?: string;
}

export function resolveGuardedStageTarget(
  evaluation: WorkbenchEvaluation,
  requestedStage: number,
  focusFieldId?: string,
  options?: WorkbenchStageNavigationOptions
): StageGuardResult {
  const normalized = Math.min(9, Math.max(1, Math.round(requestedStage || 1)));
  const stageEval = evaluation.stages[normalized];
  if (!stageEval || stageEval.canEnter) {
    return {
      allowed: true,
      targetStage: normalized,
      focusFieldId,
      options,
    };
  }

  const fallbackStage =
    stageEval.blockedByStages.length > 0
      ? stageEval.blockedByStages[0]
      : evaluation.firstIncompleteRequiredStage || 1;
  const fallbackIssue =
    evaluation.issues.find((i) => i.stage === fallbackStage && i.severity === 'critical') ||
    evaluation.issues.find((i) => i.stage === fallbackStage);

  return {
    allowed: false,
    targetStage: fallbackStage,
    focusFieldId: fallbackIssue?.focusFieldId,
    blockedReason: stageEval.lockedReason,
  };
}

export function resolveGuardedTabTarget(
  evaluation: WorkbenchEvaluation,
  tabId: TabId
): {
  allowed: boolean;
  fallbackStage?: number;
  focusFieldId?: string;
  blockedReason?: string;
} {
  const mappedStage = STANDALONE_TAB_TO_WORKBENCH_STAGE[tabId];
  if (!mappedStage) {
    return { allowed: true };
  }
  const guard = resolveGuardedStageTarget(evaluation, mappedStage);
  if (guard.allowed) {
    return { allowed: true };
  }
  return {
    allowed: false,
    fallbackStage: guard.targetStage,
    focusFieldId: guard.focusFieldId,
    blockedReason: guard.blockedReason,
  };
}

export function buildStageReviewStampPatch(
  params: Pick<ProjectParams, 'stageReviewStamps'>,
  stage: number,
  upstreamFingerprints: Record<number, string>
): Partial<ProjectParams> | null {
  const fp = upstreamFingerprints[stage];
  if (!fp || stage <= 1) return null;
  if (params.stageReviewStamps?.[stage] === fp) return null;
  return {
    stageReviewStamps: {
      ...(params.stageReviewStamps || {}),
      [stage]: fp,
    },
  };
}

export interface ArchiveLandingResolution {
  shouldRedirectToIncomplete: boolean;
  targetStage: number;
  targetTab: TabId;
  focusFieldId?: string;
  summaryItems: string[];
  evaluation: WorkbenchEvaluation;
}

/**
 * Arşivden veya JSON'dan açılan mevcut / yarım kalmış projelerde eksik zorunlu adım denetimi yapar.
 * Eksik veya üst-aşama değişimi varsa kullanıcıyı ilk eksik zorunlu adıma ve ilgili alana yönlendirir.
 */
export function resolveArchiveLandingTarget(
  loadedParams: ProjectParams,
  loadedResults: CalculationResult,
  targetTab: TabId,
  isSaved: boolean
): ArchiveLandingResolution {
  const evaluation = evaluateWorkbenchProject(loadedParams, loadedResults, isSaved);
  const tabGuard = resolveGuardedTabTarget(evaluation, targetTab);

  const hasMissingCriticalOrUnready = !evaluation.isOfferReady;
  const shouldRedirectToIncomplete =
    !tabGuard.allowed || (targetTab === 'kurulum' && hasMissingCriticalOrUnready);

  if (shouldRedirectToIncomplete) {
    const targetStage = !tabGuard.allowed
      ? tabGuard.fallbackStage || evaluation.firstIncompleteRequiredStage
      : evaluation.firstIncompleteRequiredStage;
    const focusFieldId = !tabGuard.allowed
      ? tabGuard.focusFieldId || evaluation.firstIncompleteFocusFieldId
      : evaluation.firstIncompleteFocusFieldId;

    const criticalMessages = evaluation.issues
      .filter((i) => i.severity === 'critical')
      .slice(0, 3)
      .map((i) => i.message);
    const warningMessages = evaluation.issues
      .filter((i) => i.stage === targetStage)
      .slice(0, 2)
      .map((i) => i.message);
    const summaryItems =
      criticalMessages.length > 0
        ? criticalMessages
        : warningMessages.length > 0
        ? warningMessages
        : [
            tabGuard.blockedReason ||
              evaluation.stages[targetStage]?.needsReviewReason ||
              'Kontrol gereken alanlar mevcut',
          ];

    return {
      shouldRedirectToIncomplete: true,
      targetStage,
      targetTab: 'kurulum',
      focusFieldId,
      summaryItems,
      evaluation,
    };
  }

  return {
    shouldRedirectToIncomplete: false,
    targetStage: 1,
    targetTab,
    summaryItems: [],
    evaluation,
  };
}
