import { CalculationResult, FlatItem, ProjectParams, SavedProjectData } from '../types';
import { getSafeProjectKey } from './syncKeys';
import { calculateProjectZoningRatios } from './workflowConsistencyUtils';
import { evaluateZoningAudit } from './zoningAudit';

export type ProjectTypeOptionId =
  | 'kentsel'
  | 'kentsel_imar'
  | 'kat_karsiligi'
  | 'muteahhitlik'
  | 'nakit';

/**
 * Resolves the active Stage 1 project type card consistently even for legacy
 * projects where `projectType` may be missing and only `projectModel` is set.
 */
export function resolveSelectedProjectType(
  params: Pick<ProjectParams, 'projectType' | 'projectModel' | 'hasZoningIncrease'>
): ProjectTypeOptionId {
  if (
    params.projectType === 'kentsel' ||
    params.projectType === 'kentsel_imar' ||
    params.projectType === 'kat_karsiligi' ||
    params.projectType === 'muteahhitlik' ||
    params.projectType === 'nakit'
  ) {
    if (params.projectModel === 'contractorShare' && params.projectType !== 'kat_karsiligi') {
      return 'kat_karsiligi';
    }
    if (params.projectModel === 'contractorService' && params.projectType !== 'muteahhitlik') {
      return 'muteahhitlik';
    }
    if (params.projectModel === 'cash' && params.projectType !== 'nakit') {
      return 'nakit';
    }
    if (
      params.projectModel === 'urbanTransformation' &&
      params.hasZoningIncrease &&
      params.projectType === 'kentsel'
    ) {
      return 'kentsel_imar';
    }
    return params.projectType;
  }

  if (params.projectModel === 'contractorShare') return 'kat_karsiligi';
  if (params.projectModel === 'contractorService') return 'muteahhitlik';
  if (params.projectModel === 'cash') return 'nakit';
  if (params.projectModel === 'urbanTransformation' && params.hasZoningIncrease) {
    return 'kentsel_imar';
  }
  return 'kentsel';
}

/**
 * Checks whether the current project address exists in savedProjects using
 * the exact same normalized key rule as App.tsx archive storage.
 */
export function isProjectAddressSaved(
  savedProjects: readonly SavedProjectData[] | undefined,
  projectAddress: string | undefined
): boolean {
  if (!savedProjects || savedProjects.length === 0) return false;
  const normalized = (projectAddress || '').trim().replace(/\s+/g, ' ');
  if (!normalized || normalized === 'Yeni Kentsel Dönüşüm Projesi') return false;
  const targetKey = getSafeProjectKey(normalized);
  if (!targetKey) return false;
  return savedProjects.some(
    (p) => getSafeProjectKey((p.projectAddress || '').trim().replace(/\s+/g, ' ')) === targetKey
  );
}

/**
 * Filters contractor flat IDs against the actual existing flat IDs set instead
 * of assuming sequential 1..N IDs.
 */
export function sanitizeContractorIdsAgainstFlats(
  rawIds: readonly number[] | undefined,
  flats: readonly Pick<FlatItem, 'id'>[]
): number[] {
  if (!Array.isArray(rawIds) || flats.length === 0) return [];
  const validIdSet = new Set(flats.map((f) => f.id));
  const seen = new Set<number>();
  const result: number[] = [];
  for (const id of rawIds) {
    if (validIdSet.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

/**
 * Parses an optional positive numeric input; clearing returns undefined rather than 0 or NaN.
 */
export function parseOptionalPositiveNumber(rawValue: string): number | undefined {
  const trimmed = rawValue.trim();
  if (trimmed === '') return undefined;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return parsed;
}

/**
 * Clamps an integer input safely within [min, max]; empty returns null so inputs can be cleared cleanly.
 */
export function parseClampedInteger(rawValue: string, min: number, max: number): number | null {
  const trimmed = rawValue.trim();
  if (trimmed === '') return null;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed)) return null;
  return Math.min(max, Math.max(min, parsed));
}

export interface ProjectTypeMeta {
  id: ProjectTypeOptionId;
  model: ProjectParams['projectModel'];
  label: string;
  desc: string;
  operatorImpact: string;
}

export const PROJECT_TYPE_OPTIONS: readonly ProjectTypeMeta[] = [
  {
    id: 'kentsel',
    model: 'urbanTransformation',
    label: 'Kentsel Dönüşüm',
    desc: '6306 Sayılı Yasa kapsamında riskli yapı dönüşümü.',
    operatorImpact: '6306 hibe/kredi desteği, harç muafiyeti ve dönüşüm sözleşmesi.',
  },
  {
    id: 'kentsel_imar',
    model: 'urbanTransformation',
    label: 'Kentsel + İmar Artışı',
    desc: 'İlave emsal veya kat artışı teşvikli dönüşüm modeli.',
    operatorImpact: 'Emsal artışı oranıyla ilave alan/bölüm paylaşımı ve 6306 desteği.',
  },
  {
    id: 'kat_karsiligi',
    model: 'contractorShare',
    label: 'Kat Karşılığı',
    desc: 'Arsa payı karşılığı daire ve gelir paylaşım modeli.',
    operatorImpact: '7. Aşamada müteahhit daire tahsisi ve pay oranı gerektirir.',
  },
  {
    id: 'muteahhitlik',
    model: 'contractorService',
    label: 'Müteahhitlik Hizmeti',
    desc: 'Sabit yüzdeli anahtar teslim yapım hizmeti modeli.',
    operatorImpact: 'Maliyet üzerine hizmet bedeli (%) ve şeffaf keşif özeti.',
  },
  {
    id: 'nakit',
    model: 'cash',
    label: 'Nakit / Hakediş',
    desc: 'İlerleme aşamalarına bağlı doğrudan nakit yapım usulü.',
    operatorImpact: 'Daire bazlı peşinat ve taksit/hakediş ödeme takvimi.',
  },
] as const;

const PLACEHOLDER_PROJECT_NAMES = new Set([
  'müşteri / proje adı belirtilmedi',
  'musteri / proje adi belirtilmedi',
  'proje adı belirtilmedi',
  'proje adi belirtilmedi',
  'isimsiz proje',
]);

/**
 * Returns true if the project name is blank or still holds the default placeholder text.
 */
export function isPlaceholderProjectName(name?: string | null): boolean {
  const trimmed = (name || '').trim();
  if (!trimmed) return true;
  return PLACEHOLDER_PROJECT_NAMES.has(trimmed.toLocaleLowerCase('tr-TR'));
}

export interface Stage1ContractPreview {
  projectTitle: string;
  hasCustomProjectTitle: boolean;
  addressText: string;
  hasAddress: boolean;
  contractTitle: string;
  supportLabel: string;
  recipientSummary: string;
}

/**
 * Resolves exactly how Stage 1 identity & model choices will appear to the customer / landowner
 * in Offer, Technical Specification, and Contract documents.
 */
export function resolveStage1ContractPreview(
  params: Pick<
    ProjectParams,
    | 'projectName'
    | 'projectAddress'
    | 'projectModel'
    | 'projectType'
    | 'hasZoningIncrease'
    | 'transformationStatus'
    | 'contractorFeeRate'
    | 'zoningIncreaseRate'
  > & { contractorShareRate?: number }
): Stage1ContractPreview {
  const rawName = (params.projectName || '').trim();
  const hasCustomProjectTitle = !isPlaceholderProjectName(rawName);
  const projectTitle = hasCustomProjectTitle
    ? rawName
    : 'Belirlenmedi — müşteri belgelerinde proje başlığı olarak görünür';

  const rawAddress = (params.projectAddress || '').trim();
  const hasAddress = rawAddress.length > 0;
  const addressText = hasAddress
    ? rawAddress
    : 'Belirlenmedi — sözleşme 1. maddesinde taşınmaz kimliği yer alır';

  const contractTitle =
    params.projectModel === 'contractorShare'
      ? 'ARSA PAYI KARŞILIĞI İNŞAAT VE GAYRİMENKUL SATIŞ VAADİ SÖZLEŞMESİ'
      : params.transformationStatus !== 'none'
      ? '6306 SAYILI KANUN KAPSAMINDA KENTSEL DÖNÜŞÜM BİNA YAPIM SÖZLEŞMESİ'
      : 'ÖZ KAYNAKLI BİNA YAPIM VE TAAHHÜT SÖZLEŞMESİ';

  const supportLabel =
    params.transformationStatus === 'currentSupport'
      ? '6306 Yarısı Bizden (Hibe + Kredi)'
      : params.transformationStatus === 'futureSupport2027'
      ? '6306 Uzun Vadeli Destek (180 Ay)'
      : 'Öz Kaynaklı / 6306 Dışı';

  let recipientSummary: string;
  if (params.projectModel === 'contractorShare') {
    const shareRate = params.contractorShareRate ?? 50;
    recipientSummary = `Maliklere arsa payı karşılığı bağımsız bölüm paylaşımı (%${shareRate} müteahhit payı çerçevesinde) ve ek tapu paylaşım cetveli sunulur.`;
  } else if (params.projectModel === 'urbanTransformation' && params.hasZoningIncrease) {
    const incRate = params.zoningIncreaseRate ?? 20;
    recipientSummary = `Maliklere %${incRate} imar/emsal artışı senaryosu, ${supportLabel} kalemleri ve sabit fiyat güvencesiyle teklif hazırlanır.`;
  } else if (params.projectModel === 'urbanTransformation') {
    recipientSummary = `Maliklere ${supportLabel} düşümü yapılmış net kalan borç tablosu ve 6306 hukuki güvencesi ile sunulur.`;
  } else if (params.projectModel === 'contractorService') {
    const feeRate = params.contractorFeeRate ?? 15;
    recipientSummary = `Müşteriye anahtar teslim yapım bedeli (%${feeRate} hizmet çerçevesi) ve şeffaf teknik şartname sunulur.`;
  } else {
    recipientSummary =
      params.transformationStatus !== 'none'
        ? `Maliklere hakediş/ödeme takvimi ile ${supportLabel} mahsup özeti birlikte sunulur.`
        : 'Müşteriye ilerleme aşamalarına bağlı sabit bedelli nakit hakediş ödeme planı sunulur.';
  }

  return {
    projectTitle,
    hasCustomProjectTitle,
    addressText,
    hasAddress,
    contractTitle,
    supportLabel,
    recipientSummary,
  };
}

/**
 * Keeps flats[].useTransformationCredit synchronized whenever transformationStatus changes.
 */
export function buildTransformationStatusUpdate(
  params: Pick<ProjectParams, 'flats'>,
  nextStatus: ProjectParams['transformationStatus']
): Partial<ProjectParams> {
  const updatedFlats = (params.flats || []).map((f) => ({
    ...f,
    useTransformationCredit: nextStatus !== 'none',
  }));
  return {
    transformationStatus: nextStatus,
    flats: updatedFlats,
  };
}

export interface Stage2ZoningPreview {
  landArea: number;
  baseArea: number;
  taksPercent: number;
  kaksRatio: number;
  footprintExceedsLand: boolean;
  isTaksHigh: boolean;
  isIdentityComplete: boolean;
  existingBuildingsCount: number;
  totalExistingFlats: number;
  totalExistingShops: number;
  totalExistingUnits: number;
  totalExistingArea: number;
  newTotalUnits: number;
  totalUnitDifference: number;
  zoningNotice: {
    tone: 'amber' | 'indigo' | 'neutral';
    title: string;
    text: string;
  };
  recipientLandSummary: string;
  recipientParkingAndZoningNote: string;
}

/**
 * Resolves Stage 2 zoning ratios, operator consistency warnings, and clean
 * customer-facing land/parking assumptions without exposing internal costs.
 */
export function resolveStage2ZoningPreview(
  params: ProjectParams,
  results: Pick<CalculationResult, 'baseArea' | 'totalArea' | 'flatCount'>
): Stage2ZoningPreview {
  const landArea = Math.max(0, params.landArea || 0);
  const baseArea = Math.max(0, results.baseArea || params.baseBuildArea || 0);
  const { taksPercent, kaksRatio } = calculateProjectZoningRatios(params, results);
  const footprintExceedsLand = landArea > 0 && baseArea > landArea;
  const isTaksHigh = landArea > 0 && !footprintExceedsLand && taksPercent > 65;
  const isIdentityComplete = landArea > 0 && baseArea > 0 && !footprintExceedsLand;

  const existingBuildings = Array.isArray(params.existingBuildings)
    ? params.existingBuildings
    : [];
  const totalExistingFlats = existingBuildings.reduce((sum, b) => sum + (b.flatCount || 0), 0);
  const totalExistingShops = existingBuildings.reduce(
    (sum, b) => sum + (b.hasShop ? b.shopCount || 0 : 0),
    0
  );
  const totalExistingUnits = totalExistingFlats + totalExistingShops;
  const totalExistingArea = existingBuildings.reduce(
    (sum, b) =>
      sum +
      (b.totalExistingArea ||
        (b.baseArea || 120) * (b.floorCount || 4) +
          (b.hasShop && b.shopLocation === 'both' ? (b.shopCount || 1) * (b.avgShopArea || 60) : 0)),
    0
  );

  const newTotalUnits = results.flatCount || 0;
  const totalUnitDifference = newTotalUnits - totalExistingUnits;

  const audit = evaluateZoningAudit(params);
  const ctx = audit.istanbulContext;
  const totalFloors = params.floorCount || 0;

  let zoningNotice: Stage2ZoningPreview['zoningNotice'];
  if (ctx.isEminonuExcludedZone) {
    zoningNotice = {
      tone: 'amber',
      title: 'Koruma Bandı / I-43 Kapsam Dışı Riski',
      text: 'Adres Eminönü / Dünya Mirası / 1.-2. Derece Koruma bandında görünüyor. I-43 müktesep hak maddesi uygulanmaz; Koruma Kurulu ve ilçe imar çapı teyidi zorunludur.',
    };
  } else if (ctx.isFatihDistrict && ctx.maxExistingFloors > 0 && totalFloors > ctx.maxExistingFloors + 2) {
    zoningNotice = {
      tone: 'amber',
      title: 'Fatih I-43 İrtifa Sınırı Uyarısı',
      text: `Planlanan ${totalFloors} kat, mevcut yapının (${ctx.maxExistingFloors} kat) +2 kat sınırını aşıyor. I-43 kapsamında belediye imar çapıyla kat teyidi gerekir.`,
    };
  } else if (ctx.isFatihDistrict) {
    zoningNotice = {
      tone: 'indigo',
      title: 'Fatih I-43 Müktesep Hak Kapsamı',
      text: 'Fatih 3. Derece Koruma Bölgesi algılandı. Usulüne uygun eski ruhsat/iskan veya 09.05.1985 öncesi kat mülkiyeti hakları kentsel dönüşümde korunabilir.',
    };
  } else if (ctx.isBosphorusZone) {
    zoningNotice = {
      tone: 'indigo',
      title: 'Boğaziçi Etki Alanı (2960 s. Kanun)',
      text: 'Boğaziçi Öngörünüm / Etkilenme bölgesi algılandı; Boğaziçi İmar Müdürlüğü izni ve mevcut irtifa/emsal kısıtları geçerlidir.',
    };
  } else if (ctx.isNarrowParcel) {
    zoningNotice = {
      tone: 'neutral',
      title: `Dar Parsel ve 6306 Otopark İstisnası (${Math.round(landArea)} m²)`,
      text: '500 m² ve altı riskli yapı parsellerinde otopark parsel içinde çözülemiyorsa ruhsatta otopark bedelinin %25’i ödenir (%75’i bölge otoparkı tamamlandığında).',
    };
  } else {
    zoningNotice = {
      tone: 'neutral',
      title: 'Standart Parsel & İmar Çerçevesi',
      text: 'Yol/komşu parsel çekme mesafeleri, İİY Md. 22/8 %30 emsal harici sınırı ve bodrum/parsel içi otopark çözümü ilçe imar çapına göre uygulanır.',
    };
  }

  const recipientLandSummary =
    landArea > 0 && baseArea > 0
      ? `${Math.round(landArea).toLocaleString('tr-TR')} m² parsel üzerinde ${Math.round(baseArea).toLocaleString('tr-TR')} m² taban oturumu (%${taksPercent.toFixed(1)} TAKS · ~${kaksRatio.toFixed(2)} Emsal)`
      : 'Parsel veya taban oturumu girildiğinde müşteriye sunulacak TAKS ve emsal özeti burada netleşir.';

  const recipientParkingAndZoningNote = ctx.isEminonuExcludedZone
    ? 'Özel koruma bölgesi nedeniyle kesin inşaat oturumu ve kat hakkı Koruma Kurulu / belediye imar çapı onayına tabidir.'
    : ctx.isFatihDistrict
    ? 'Fatih I-43 plan notu çerçevesinde mevcut ruhsatlı/iskanlı müktesep yapılaşma hakları korunarak, parsel otoparkı bodrum veya bölge otoparkı çözümüyle projelendirilir.'
    : ctx.isBosphorusZone
    ? '2960 sayılı Boğaziçi Kanunu siluet ve irtifa esaslarına uygun olarak mevcut imar çapı doğrultusunda projelendirilir.'
    : ctx.isNarrowParcel
    ? '500 m² altı parsel ölçeği nedeniyle parsel içi otopark çözülemezse 6306 sayılı Kanun kapsamındaki %25 peşin bölge otoparkı esas alınır.'
    : 'Belediye imar çapındaki çekme mesafeleri korunarak parsel / bodrum içi otopark ve %30 emsal harici alan kurallarına göre projelendirilir.';

  return {
    landArea,
    baseArea,
    taksPercent,
    kaksRatio,
    footprintExceedsLand,
    isTaksHigh,
    isIdentityComplete,
    existingBuildingsCount: existingBuildings.length,
    totalExistingFlats,
    totalExistingShops,
    totalExistingUnits,
    totalExistingArea,
    newTotalUnits,
    totalUnitDifference,
    zoningNotice,
    recipientLandSummary,
    recipientParkingAndZoningNote,
  };
}

export interface Stage2ArchitecturalPreview {
  floorCount: number;
  floorSummaryLabel: string;
  konutCount: number;
  shopCount: number;
  basementShopCount: number;
  basementFlatCount: number;
  totalUnits: number;
  plannedTotalArea: number;
  roomTypeLabel: string;
  physicalScopeText: string;
  isComplete: boolean;
}

/**
 * Summarizes Stage 2 architectural configuration for both the Stage 3 zoning context
 * banner and the clean customer-facing summary (strictly physical scope, no internal costs).
 */
export function resolveArchitecturalStagePreview(
  params: ProjectParams,
  results: Pick<CalculationResult, 'totalArea' | 'flatCount'>
): Stage2ArchitecturalPreview {
  const floorCount = Math.max(0, params.floorCount || 0);
  const flats = Array.isArray(params.flats) ? params.flats : [];

  const konutCount = flats.filter(
    (f) =>
      f.flatType === 'standard' ||
      f.flatType === 'mansard' ||
      f.flatType === 'duplex' ||
      f.flatType === 'basement_flat'
  ).length;
  const shopCount = flats.filter((f) => f.flatType === 'shop').length;
  const basementShopCount = flats.filter((f) => f.flatType === 'basement_shop').length;
  const basementFlatCount = flats.filter((f) => f.flatType === 'basement_flat').length;

  const totalUnits = results.flatCount || 0;
  const plannedTotalArea = Math.max(0, Math.round(results.totalArea || 0));

  const floorSummaryLabel =
    floorCount > 0
      ? `Zemin + ${Math.max(0, floorCount - 1)} Normal Kat (${floorCount} Kat)`
      : 'Kat sayısı bekleniyor';

  const roomTypeLabel = params.roomType ? `${params.roomType} konut tipolojisi` : 'Standart konut';

  const scopeParts: string[] = [];
  if ((params.basementCount || 0) > 0) {
    scopeParts.push(`${params.basementCount} bodrum kat`);
  }
  if (params.roofType === 'mansard') {
    scopeParts.push('mansart çatı katı');
  } else if (params.roofType === 'duplex') {
    scopeParts.push('çatı dubleksi');
  } else if (params.roofType === 'flat') {
    scopeParts.push('teras çatı');
  }
  if (params.hasCantilever) {
    scopeParts.push('üst kat konsol çıkma');
  }
  if ((params.elevatorCount ?? 1) > 0) {
    scopeParts.push(`${params.elevatorCount ?? 1} asansör`);
  }
  if ((params.balconyDepth ?? 1.4) > 0) {
    scopeParts.push(`${(params.balconyDepth ?? 1.4).toFixed(1)} m balkon`);
  }

  const physicalScopeText =
    scopeParts.length > 0
      ? `${roomTypeLabel} · ${scopeParts.join(' · ')}`
      : `${roomTypeLabel} · Standart taşıyıcı kat planı`;

  const isComplete = floorCount > 0 && (params.flatsPerFloor || 0) > 0 && totalUnits > 0;

  return {
    floorCount,
    floorSummaryLabel,
    konutCount,
    shopCount,
    basementShopCount,
    basementFlatCount,
    totalUnits,
    plannedTotalArea,
    roomTypeLabel,
    physicalScopeText,
    isComplete,
  };
}



