import { BuildingModelParams, CalculationResult, FlatCalcResult, ProjectParams } from '../types';
import { getConcreteGradeName } from './calculatorEngine';

export interface LiquidityHealthStatus {
  level: 'stable' | 'caution' | 'critical';
  label: string;
  summary: string;
}

export interface CfoTimelinePhase {
  phaseNumber: number;
  phaseName: string;
  monthsLabel: string;
  expenseSharePercent: number;
  estimatedExpense: number;
  expenseItems: string[];
  incomeItems: string[];
  grantPayoutStatus: string;
  cfoAdvice: string;
  riskLevel: 'Low' | 'Medium' | 'High';
}

export function calculateLiquidityScore(
  grantDelayDays: number,
  ownerTimelinessPercent: number,
  hasPublicSupport = true
): number {
  let score = 92;
  if (hasPublicSupport) {
    if (grantDelayDays > 30) score -= 10;
    if (grantDelayDays > 45) score -= 12;
  }
  if (ownerTimelinessPercent < 90) score -= 8;
  if (ownerTimelinessPercent < 75) score -= 15;
  return Math.max(50, Math.min(100, Math.round(score)));
}

export function getLiquidityHealthStatus(score: number): LiquidityHealthStatus {
  if (score >= 80) {
    return {
      level: 'stable',
      label: 'Stabil',
      summary: 'Grup nakit dengesi ve tahsilat süreleri dengeli.',
    };
  }
  if (score >= 65) {
    return {
      level: 'caution',
      label: 'Dikkat',
      summary: 'Hakediş veya tahsilat gecikmesi nedeniyle köprü rezervi artırılmalı.',
    };
  }
  return {
    level: 'critical',
    label: 'Kritik',
    summary: 'Yüksek nakit baskısı; köprü finansmanı ve gecikme tedbiri zorunlu.',
  };
}

export function calculateSimulatedMinimumReserve(
  recommendedWorkingCapitalBuffer: number,
  ownerTimelinessPercent: number
): number {
  const safeBuffer = Math.max(0, Number.isFinite(recommendedWorkingCapitalBuffer) ? recommendedWorkingCapitalBuffer : 0);
  const clampedTimeliness = Math.max(0, Math.min(100, Number.isFinite(ownerTimelinessPercent) ? ownerTimelinessPercent : 100));
  return safeBuffer * (1 + (100 - clampedTimeliness) / 100);
}

export function buildCfoTimelinePhases(
  params: ProjectParams,
  results: CalculationResult,
  grantDelayDays: number
): CfoTimelinePhase[] {
  const totalMonths = Math.max(4, results.finalMonths || params.manualMonths || 12);

  const flats = results.flatResults || [];
  const ownerFlats = flats.filter((f) => !f.isContractorShare);
  const totalGrants = ownerFlats.reduce((sum, f) => sum + (f.usedGrant || 0), 0);
  const totalCredits = ownerFlats.reduce((sum, f) => sum + (f.usedCredit || 0), 0);
  const totalPublicSupport = totalGrants + totalCredits;
  const hasPublicSupport = params.transformationStatus !== 'none' && totalPublicSupport > 0;
  const isContractorShareModel = params.projectModel === 'contractorShare';
  const totalDownPayments = ownerFlats.reduce((sum, f) => sum + (f.downPayment || 0), 0);

  const concreteLabel = getConcreteGradeName(params);
  const s1 = params.stage1Pay ?? 20;
  const s2 = params.stage2Pay ?? 25;
  const s3 = params.stage3Pay ?? 25;
  const s4 = params.stage4Pay ?? 20;
  const s5 = params.stage5Pay ?? 10;
  const paymentPlanType = params.paymentPlanType || 'stages';

  const formatStageOwnerIncome = (stageIndex: number, pct: number, stageTitle: string): string => {
    const stageRowIncome = results.cashFlowRows?.[stageIndex]?.income ?? 0;
    if (isContractorShareModel && stageRowIncome <= 0) {
      return `${stageTitle} — Müteahhit Payı Satış / Öz Kaynak Finansmanı`;
    }
    if (paymentPlanType === 'installments') {
      return stageRowIncome > 0
        ? `Malikler Aylık Taksit Tahsilatı (${stageTitle}) ~ ${stageRowIncome.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺`
        : `Malikler Aylık Taksit Tahsilatı (${stageTitle})`;
    }
    if (paymentPlanType === 'hybrid') {
      return stageRowIncome > 0
        ? `Malikler Hibrit Taksit + Hakediş Tahsilatı (${stageTitle}) ~ ${stageRowIncome.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺`
        : `Malikler Hibrit Ödeme (${stageTitle})`;
    }
    return stageRowIncome > 0
      ? `Malikler ${stageIndex + 1}. Aşama Ödemesi (%${pct} · ${stageTitle}) ~ ${stageRowIncome.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺`
      : `Malikler ${stageIndex + 1}. Aşama Ödemesi (%${pct} · ${stageTitle})`;
  };

  // Single source of truth: use cashFlowRows expenses whenever available (5 stages), so Section 4 & Section 5 match 1:1.
  // Fall back to category-based allocation when cashFlowRows is not provided (e.g., partial unit fixtures).
  const hasAuthoritativeCashFlow =
    Array.isArray(results.cashFlowRows) &&
    results.cashFlowRows.length === 5 &&
    results.cashFlowRows.reduce((acc, r) => acc + Math.max(0, r.expense || 0), 0) > 0;

  let adjustedExpenses: number[];
  if (hasAuthoritativeCashFlow) {
    adjustedExpenses = results.cashFlowRows.map((row) => Math.max(0, row.expense || 0));
  } else {
    const officialCost = Math.max(0, results.officialCost || 0);
    const sgkSalesCost = Math.max(0, results.sgkSalesCost || 0);
    const kabaTotalCost = Math.max(0, results.kabaTotalCost || 0);
    const systemsCost = Math.max(0, results.systemsCost || 0);
    const finishingTotalCost = Math.max(0, results.finishingTotalCost || 0);

    const baseExpenses = [
      officialCost + sgkSalesCost * 0.15,
      kabaTotalCost * 0.55 + sgkSalesCost * 0.30,
      kabaTotalCost * 0.45 + sgkSalesCost * 0.25,
      systemsCost + finishingTotalCost * 0.40 + sgkSalesCost * 0.15,
      finishingTotalCost * 0.60 + sgkSalesCost * 0.15,
    ];

    const baseSum = baseExpenses.reduce((acc, v) => acc + v, 0);
    const targetSubTotal = Math.max(0, results.subTotalCost || baseSum);
    const residual = targetSubTotal - baseSum;

    adjustedExpenses =
      baseSum > 0 && Math.abs(residual) > 1
        ? baseExpenses.map((amount) => Math.max(0, amount + residual * (amount / baseSum)))
        : baseExpenses;
  }

  const totalPhaseExpense = adjustedExpenses.reduce((acc, v) => acc + v, 0);

  // Compute integer percentages that always sum to 100 when totalPhaseExpense > 0
  let sharePercents = [0, 0, 0, 0, 0];
  if (totalPhaseExpense > 0) {
    const rawShares = adjustedExpenses.map((val) => (val / totalPhaseExpense) * 100);
    const floored = rawShares.map((s) => Math.floor(s));
    const remainder = 100 - floored.reduce((acc, v) => acc + v, 0);
    const fractionalOrder = rawShares
      .map((s, idx) => ({ idx, frac: s - floored[idx] }))
      .sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < remainder; i++) {
      floored[fractionalOrder[i % fractionalOrder.length].idx] += 1;
    }
    sharePercents = floored;
  }

  const m2End = Math.max(3, Math.ceil(totalMonths * 0.4));
  const m3End = Math.max(m2End + 1, Math.ceil(totalMonths * 0.65));
  const m4End = Math.max(m3End + 1, Math.ceil(totalMonths * 0.85));

  const phase1IncomeItems: string[] = isContractorShareModel && totalDownPayments <= 0
    ? [
        'Müteahhit Başlangıç Öz Kaynak Sermayesi',
        'Yüklenici payı bağımsız bölüm ön satış / lansman tahsilatı',
      ]
    : [
        totalDownPayments > 0
          ? `Malikler Peşinat Ödemeleri ~ ${totalDownPayments.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺`
          : formatStageOwnerIncome(0, s1, 'Sözleşme & Peşinat'),
        'Müteahhit Başlangıç Öz Kaynak Sermayesi',
      ];

  return [
    {
      phaseNumber: 1,
      phaseName: 'Ruhsat, Proje & Şantiye Kurulumu',
      monthsLabel: '1 - 2. Aylar',
      expenseSharePercent: sharePercents[0],
      estimatedExpense: adjustedExpenses[0],
      expenseItems: [
        'Mimar, statik, mekanik, elektrik proje müellifleri',
        'Noter sözleşme harçları, YAMBİS, belediye ruhsat harçları',
        'Zemin etüdü, jeoloji raporları & yapı denetim hizmet bedeli',
        'Şantiye kurulumu, konteyner, geçici elektrik/su abonelikleri ve başlangıç SGK dosya açılışı',
      ],
      incomeItems: phase1IncomeItems,
      grantPayoutStatus: hasPublicSupport
        ? 'Henüz Kamu Hakedişi Başlamadı (Sıfır Hakediş)'
        : 'Öz Kaynaklı Finansman (6306 Kamu Hakedişi Yok)',
      cfoAdvice: isContractorShareModel
        ? 'Kat karşılığı modelde ruhsat, proje ve şantiye kurulumu giderleri tamamen yüklenici öz kaynağından karşılandığından başlangıç işletme sermayesi hazır tutulmalıdır.'
        : 'Sözleşme imzasında malik peşinatları eksiksiz tahsil edilmelidir. Resmi harçlar ve proje giderleri peşin ödendiğinden başlangıçta öz kaynak hazır bulundurulmalıdır.',
      riskLevel: 'Low',
    },
    {
      phaseNumber: 2,
      phaseName: 'Hafriyat & Kaba İnşaat (Temel / Bodrum / Subasman)',
      monthsLabel: `3 - ${m2End}. Aylar`,
      expenseSharePercent: sharePercents[1],
      estimatedExpense: adjustedExpenses[1],
      expenseItems: [
        'Hafriyat & kazı firması, kaya kırıcı & nakliye',
        `${concreteLabel} alımları (Radye temel & bodrum perdeleri)`,
        'Nervürlü demir donatı alımı (Ton bazlı demir tüccarı)',
        'Kalıpçı, demirci ve beton döküm taşeron hakedişleri',
        'SGK asgari işçilik stopaj ve prim ödemeleri',
      ],
      incomeItems: [
        formatStageOwnerIncome(1, s2, 'Subasman Vizesi'),
        ...(hasPublicSupport
          ? [
              `1. Kamu / Banka Hakedişi (Temel Vizesi) ~ Tahmini: ${(totalPublicSupport * 0.25).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺`,
            ]
          : []),
      ],
      grantPayoutStatus: hasPublicSupport
        ? `Hakediş vizesi onayından sonra ~${grantDelayDays} gün içinde hesaba geçer`
        : 'Öz Kaynak / Malik Tahsilatı (Kamu Hakedişi Yok)',
      cfoAdvice: hasPublicSupport
        ? `Kamu hakediş ödemelerinde ${grantDelayDays} günlük bürokratik gecikme riski mevcuttur. Beton ve demir tedarikçilerine 30-60 günlük vadeli çek/akreditif verilmeli veya peşinat bakiyesi köprü finansmanı olarak kullanılmalıdır.`
        : 'Hafriyat, beton ve demir yoğun nakit çıkışı gerektirdiğinden tedarikçilerle 30-60 günlük vade planlanmalı; malik/satış tahsilat takvimi temel betonu öncesinde kilitlenmelidir.',
      riskLevel: 'High',
    },
    {
      phaseNumber: 3,
      phaseName: 'Normal Kat Betonları & Kaba Yapı Tamamlanması',
      monthsLabel: `${m2End + 1} - ${m3End}. Aylar`,
      expenseSharePercent: sharePercents[2],
      estimatedExpense: adjustedExpenses[2],
      expenseItems: [
        'Normal kat döşeme betonları ve kolon/perde imalatı',
        'Tuğla / Bims / Gazbeton dış ve iç duvar örme işçiliği',
        'Çatı ahşap/çelik karkas, kiremit/membran su yalıtımı',
        'Dış cephe iskelesi kurulumu, iş güvenliği fileleri ve dönem SGK primleri',
      ],
      incomeItems: [
        formatStageOwnerIncome(2, s3, 'Kaba Yapı Bitimi'),
        ...(hasPublicSupport
          ? [
              `2. Kamu / Banka Hakedişi (Kaba Yapı Bitiş Vizesi) ~ Tahmini: ${(totalPublicSupport * 0.3).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺`,
            ]
          : []),
      ],
      grantPayoutStatus: hasPublicSupport
        ? 'Yapı Denetim kat vizeleri sonrası 15-30 gün içi ödeme'
        : 'Öz Kaynak / Malik Tahsilatı (Kamu Hakedişi Yok)',
      cfoAdvice:
        'Tuğla ve çatı malzemesi toplu alımlarında peşin ödeme iskontoları (%5-%8) değerlendirilmelidir. Kaba yapı bitimindeki tahsilat takvimi aksatılmadan takip edilmelidir.',
      riskLevel: 'Medium',
    },
    {
      phaseNumber: 4,
      phaseName: 'Tesisat, Doğrama & İnce Sıva / Şap Aşaması',
      monthsLabel: `${m3End + 1} - ${m4End}. Aylar`,
      expenseSharePercent: sharePercents[3],
      estimatedExpense: adjustedExpenses[3],
      expenseItems: [
        'Asansör firması avansı & kuyu/ray montaj imalatları',
        'PVC / Alüminyum ısı camlı doğrama imalatı & montajı',
        'Elektrik, su, doğalgaz ve kalorifer iç tesisat ekipleri',
        'Kara sıva, alçı sıva, şap dökümü, dış cephe mantolama ve dönem SGK primleri',
      ],
      incomeItems: [
        formatStageOwnerIncome(3, s4, 'İnce Yapı & Tesisat'),
        ...(hasPublicSupport
          ? [
              `3. Kamu / Banka Hakedişi (Tesisat & Sıva Vizesi) ~ Tahmini: ${(totalPublicSupport * 0.25).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺`,
            ]
          : []),
      ],
      grantPayoutStatus: hasPublicSupport
        ? 'Yapı Denetim tesisat vizesi onayında hesaba yatar'
        : 'Öz Kaynak / Malik Tahsilatı (Kamu Hakedişi Yok)',
      cfoAdvice:
        'Asansör ve PVC doğrama tedarik süreleri uzun olduğundan (45-60 gün), sipariş avansları kaba inşaatın sonunda ödenerek üretim bandına alınmalıdır.',
      riskLevel: 'Medium',
    },
    {
      phaseNumber: 5,
      phaseName: 'İç Bitişler, İskân Alımı & Anahtar Teslim',
      monthsLabel: `${Math.min(m4End + 1, totalMonths)} - ${totalMonths}. Aylar`,
      expenseSharePercent: sharePercents[4],
      estimatedExpense: adjustedExpenses[4],
      expenseItems: [
        'Mutfak dolapları, membran/lake iç kapılar, banyo vitrifiyeleri',
        'Seramik, laminat parke, iç cephe boyası ve armatürler',
        'Asansör yeşil etiket tescili & işletme ruhsatı harçları',
        'SGK ilişiksizlik belgesi kapatma stopajı & belediye iskân harçları',
      ],
      incomeItems: [
        formatStageOwnerIncome(4, s5, 'İskân & Anahtar Teslim'),
        ...(hasPublicSupport
          ? [
              `4. Kamu / Banka Son Hakedişi (İskân Vizesi) ~ Tahmini: ${(totalPublicSupport * 0.2).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺`,
            ]
          : []),
      ],
      grantPayoutStatus: hasPublicSupport
        ? 'Belediye iskân belgesi düzenlendikten sonra kapanış ödemesi'
        : 'Anahtar teslim ve iskân kapanış tahsilatı',
      cfoAdvice:
        'SGK ilişiksizlik primi ve belediye iskân harçları peşin ödenmeden yapı kullanım izni alınamaz. Şantiye kasasında iskân süreci için mutlaka en az %5 nakit rezerv tutulmalıdır.',
      riskLevel: 'Low',
    },
  ];
}

export function escapeHtml(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatSafeUsd(
  tlAmount: number | null | undefined,
  usdRate: number | null | undefined,
  suffix = ''
): string {
  const safeAmount = Number.isFinite(tlAmount) ? Number(tlAmount) : 0;
  if (!usdRate || !Number.isFinite(usdRate) || usdRate <= 0) {
    return '—';
  }
  const usdValue = safeAmount / usdRate;
  return `$${usdValue.toLocaleString('en-US', { maximumFractionDigits: 0 })}${suffix}`;
}

export interface SpecificationConsentStatus {
  kind: 'contractor' | 'ready' | 'pending';
  label: string;
}

const DEFAULT_FLAT_NAME_REGEX =
  /^(kat maliki|daire|dükkan|dukkan|bodrum ticari işyeri|bodrum daire|malik)\s*\d*$/i;
const DEFAULT_TC_REGEX = /^10{8,}\d+$/;

export function getSpecificationFlatConsentStatus(
  flat: Pick<FlatCalcResult, 'isContractorShare' | 'name' | 'tc'>
): SpecificationConsentStatus {
  if (flat.isContractorShare) {
    return { kind: 'contractor', label: 'Yüklenici Payı' };
  }

  const trimmedName = (flat.name || '').trim();
  const trimmedTc = (flat.tc || '').trim();
  const hasRealName = trimmedName.length >= 2 && !DEFAULT_FLAT_NAME_REGEX.test(trimmedName);
  const hasRealTc = /^\d{10,11}$/.test(trimmedTc) && !DEFAULT_TC_REGEX.test(trimmedTc);

  if (hasRealName && hasRealTc) {
    return { kind: 'ready', label: 'Muvafakat Hazır' };
  }

  return { kind: 'pending', label: 'Onay Bekleniyor' };
}

export function getCantileverDirectionLabel(
  direction?: ProjectParams['cantileverDirection']
): string {
  switch (direction) {
    case 'front':
      return 'Ön Cephe';
    case 'front_back':
      return 'Ön ve Arka Cephe';
    case 'custom':
      return 'Cepheye Özel Tanımlı';
    case 'all':
    default:
      return 'Ayrık / Tüm Cepheler';
  }
}

export function getFloorAreaDistributionSummary(
  params: Pick<ProjectParams, 'flatsPerFloor' | 'roofType'>,
  results: Pick<CalculationResult, 'flatResults'>
): string {
  const standardFlats = (results.flatResults || []).filter(
    (f) =>
      f.flatType !== 'shop' &&
      f.flatType !== 'basement_shop' &&
      f.flatType !== 'basement_flat' &&
      f.flatType !== 'mansard'
  );
  const roundedAreas = new Set(standardFlats.map((f) => Math.round((f.area || 0) * 10)));
  const distributionText =
    roundedAreas.size > 1 ? 'Kat içi özel alan dağılımlı' : 'Kat alanı eşit paylaşımlı';
  const mansardSuffix =
    params.roofType === 'mansard' ? ' · En üst katta mansart çatı bağımsız bölümleri' : '';
  return `Katta ${params.flatsPerFloor || 2} bağımsız bölüm (${distributionText})${mansardSuffix}`;
}

export function resolveCompanyStampSrc(
  profile?: { stampBase64?: string; stampUrl?: string } | null
): string {
  return (profile?.stampBase64 || profile?.stampUrl || '').trim();
}

export function getEffectiveModelUnitCount(
  modelParams: Pick<BuildingModelParams, 'flatCount' | 'hasGroundFloorShop' | 'shopCount'>,
  projectParams?: Pick<ProjectParams, 'flatCount' | 'flats'>,
  fallbackResidentialFlats = 0
): number {
  if (projectParams?.flatCount && projectParams.flatCount > 0) {
    return projectParams.flatCount;
  }
  if (projectParams?.flats && projectParams.flats.length > 0) {
    return projectParams.flats.length;
  }
  if (modelParams.flatCount && modelParams.flatCount > 0) {
    return modelParams.flatCount;
  }
  return fallbackResidentialFlats + (modelParams.hasGroundFloorShop ? modelParams.shopCount || 1 : 0);
}
