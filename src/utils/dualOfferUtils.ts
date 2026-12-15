import { ProjectParams, CalculationResult } from '../types';
import { calculateProject } from './calculatorEngine';
import { getAcOptionById } from './acOptions';

export interface DualOfferNamingPresetItem {
  id: 'standard_prestij' | 'klasik_konfor' | 'gumus_altin' | 'temel_akilli' | 'custom';
  label: string;
  baseTitle: string;
  plusTitle: string;
  description: string;
  badgeBase: string;
  badgePlus: string;
}

export const DUAL_OFFER_NAMING_PRESETS: DualOfferNamingPresetItem[] = [
  {
    id: 'standard_prestij',
    label: 'Standart / Prestij',
    baseTitle: 'Standart (Baz) Paket',
    plusTitle: 'Prestij Plus Paket',
    description: 'En çok tercih edilen kurumsal standart: Temel yasal standartlar ile prestijli konfor donanımları karşılaştırması.',
    badgeBase: 'Temel Standart',
    badgePlus: 'Prestij & Konfor',
  },
  {
    id: 'klasik_konfor',
    label: 'Klasik / Konfor',
    baseTitle: 'Klasik Paket (Temel Standartlar)',
    plusTitle: 'Konfor Plus Paket (Lüks & Akıllı Donanım)',
    description: 'Geleneksel konut inşaatı ile ileri teknoloji ve modern konfor çözümleri ayrımı.',
    badgeBase: 'Klasik Yapım',
    badgePlus: 'Lüks & Akıllı',
  },
  {
    id: 'gumus_altin',
    label: 'Gümüş / Altın',
    baseTitle: 'Gümüş Paket (Ekonomik Yapım)',
    plusTitle: 'Altın Plus Paket (Premium Standart)',
    description: 'Bütçe odaklı ekonomik dönüşüm ile yüksek katma değerli yatırım paketi karşılaştırması.',
    badgeBase: 'Ekonomik',
    badgePlus: 'Premium',
  },
  {
    id: 'temel_akilli',
    label: 'Temel / Akıllı',
    baseTitle: 'Temel İmalat Paketi',
    plusTitle: 'Akıllı & Ekolojik Plus Paket',
    description: 'Standart mühendislik yapımı ile enerji tasarruflu, çevre dostu inovatif donanımlar.',
    badgeBase: 'Temel Yapı',
    badgePlus: 'Ekolojik & Akıllı',
  },
];

export interface DualOfferFeatureDiff {
  id: string;
  category?: 'climate' | 'water' | 'bathroom' | 'kitchen' | 'smart' | 'general';
  name: string;
  icon: string;
  baseIncluded: boolean;
  plusIncluded: boolean;
  baseSpec: string;
  plusSpec: string;
  homeownerBenefit: string;
  costDeltaPerFlat: number;
}

export function getBaseParams(params: ProjectParams): ProjectParams {
  return {
    ...params,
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
    priceSmartHome: 0, // Baz pakette akıllı ev yerine standart diafon/otomasyon
  };
}

export function getPlusParams(params: ProjectParams): ProjectParams {
  const plusFeatures = params.plusOfferFeatures || {};

  return {
    ...params,
    hasUnderfloorHeating: plusFeatures.underfloorHeating !== false, // Varsayılan açık
    hasWaterFiltration: plusFeatures.waterFiltration !== false,     // Varsayılan açık
    hasAcOption: plusFeatures.acOption !== false,                   // Varsayılan açık
    acType: plusFeatures.acType || params.acType || '18k_btu',
    hasThermostaticShowerMixer: plusFeatures.thermostaticShowerMixer !== false, // Varsayılan açık
    hasLinearShowerDrain: plusFeatures.linearShowerDrain !== false,       // Varsayılan açık
    hasBathroomHumidityFan: plusFeatures.bathroomHumidityFan !== false, // Varsayılan açık
    hasTouchlessKitchenFaucet: plusFeatures.touchlessKitchenFaucet !== false, // Varsayılan açık
    hasSmartDoorLock: plusFeatures.smartDoorLock !== false,                 // Varsayılan açık
    hasGenerator: plusFeatures.generator !== false,                         // Varsayılan açık
    generatorScope: params.generatorScope || 'common_areas',
    generatorPrice: params.generatorPrice,
    hasPorcelainCountertop: plusFeatures.porcelainCountertop !== false,     // Varsayılan açık
    porcelainCountertopPricePerFlat: params.porcelainCountertopPricePerFlat,
    priceSmartHome: plusFeatures.smartHome !== false ? (params.priceSmartHome || 15000) : 0,
  };
}

export interface ContractorItemCostBreakdown {
  id: string;
  name: string;
  icon: string;
  unitCost: number;
  totalCost: number;
  scope: string;
}

export interface DualOfferComparisonResult {
  baseTitle: string;
  plusTitle: string;
  baseParams: ProjectParams;
  plusParams: ProjectParams;
  baseResult: CalculationResult;
  plusResult: CalculationResult;
  // Gerçek teknik maliyetler (Yüklenicinin iç hesabı)
  calculatedTotalCostDiff: number;
  calculatedAvgCostPerFlatDiff: number;
  // Müşteriye sunulan fiyatlar (Teklif çıktısı)
  customerFlatDelta: number;
  customerTotalCostDiff: number;
  customerBaseGrandTotal: number;
  customerPlusGrandTotal: number;
  customerBaseFlatShare: number;
  customerPlusFlatShare: number;
  customerBaseNetDebtPerFlat: number;
  customerPlusNetDebtPerFlat: number;
  isCustomDeltaApplied: boolean;
  contractorNetExtraMargin: number;
  contractorMarginPercent: number;
  contractorNetMarginPerFlat: number;
  contractorNetTotalProfit: number;
  // Müteahhite Yansıyan Finansal Analiz Metrikleri (Müteahhidin Kazanç & Maliyet Özeti)
  contractorFlatsCount: number;
  ownerFlatsCount: number;
  contractorOwnFlatsCost: number;
  collectedFromOwners: number;
  netContractorBalance: number;
  unitProfitPerFlat: number;
  baseProfitAmount: number;
  plusProfitAmount: number;
  profitDiffAmount: number;
  profitDiffPercent: number;
  itemizedContractorCosts: ContractorItemCostBreakdown[];
  // Geriye dönük uyumluluk alanları
  totalCostDiff: number;
  avgCostPerFlatDiff: number;
  totalNetRemainingDebtDiff: number;
  features: DualOfferFeatureDiff[];
  // Dükkan ve Konut Ayrımı
  hasShops: boolean;
  shopCount: number;
  residentialCount: number;
  baseFlatUnitPrice: number;
  baseShopUnitPrice: number;
  plusFlatUnitPrice: number;
  plusShopUnitPrice: number;
  customerShopDelta: number;
  baseFlatShare: number;
  baseShopShare: number;
  plusFlatShare: number;
  plusShopShare: number;
  baseFlatNetDebt: number;
  baseShopNetDebt: number;
  plusFlatNetDebt: number;
  plusShopNetDebt: number;
}

export function computeDualOffer(params: ProjectParams): DualOfferComparisonResult {
  const preset = DUAL_OFFER_NAMING_PRESETS.find(p => p.id === params.offerNamingPreset) || DUAL_OFFER_NAMING_PRESETS[0];
  const baseTitle = params.baseOfferTitle?.trim() || preset.baseTitle;
  const plusTitle = params.plusOfferTitle?.trim() || preset.plusTitle;

  const baseParams = getBaseParams(params);
  const plusParams = getPlusParams(params);

  const baseResult = calculateProject(baseParams);
  const plusResult = calculateProject(plusParams);

  const baseCost = baseResult.grandTotal || baseResult.subTotalCost;
  const plusCost = plusResult.grandTotal || plusResult.subTotalCost;

  const baseFlatCount = baseResult.flatCount || 1;
  const plusFlatCount = plusResult.flatCount || 1;

  const baseAvgCostPerFlat = Math.round(baseCost / baseFlatCount);
  const plusAvgCostPerFlat = Math.round(plusCost / plusFlatCount);

  const baseNetRemainingDebt = baseResult.flatResults?.reduce((acc, f) => acc + (f.netRemainingDebt || 0), 0) || 0;
  const plusNetRemainingDebt = plusResult.flatResults?.reduce((acc, f) => acc + (f.netRemainingDebt || 0), 0) || 0;

  const acInfo = getAcOptionById(plusParams.acType || '18k_btu');
  const plusFeatures = params.plusOfferFeatures || {};
  const plusResCount =
    plusResult.residentialUnitsCount && plusResult.residentialUnitsCount > 0
      ? plusResult.residentialUnitsCount
      : plusFlatCount;
  const plusHasShops = plusFlatCount > plusResCount;
  const plusCostMult = plusParams.costMultiplier ?? 1.0;

  // Müteahhidin dahil ettiği Plus kalemlerinin kalem bazında şantiye maliyeti
  const itemizedContractorCosts: ContractorItemCostBreakdown[] = [];

  if (plusFeatures.underfloorHeating !== false && (plusResult.underfloorHeatingCost || 0) > 0) {
    itemizedContractorCosts.push({
      id: 'heating',
      name: 'Sulu Yerden Isıtma Sistemi',
      icon: '🔥',
      unitCost: Math.round((plusResult.underfloorHeatingCost || 0) / plusResCount),
      totalCost: Math.round(plusResult.underfloorHeatingCost || 0),
      scope: plusHasShops ? 'Yalnızca Konutlar' : 'Tüm Konutlar',
    });
  }

  if (plusFeatures.acOption !== false && (plusResult.acCostTotal || 0) > 0) {
    const acScopeCount = plusParams.acScope === 'residential_only' ? plusResCount : plusFlatCount;
    itemizedContractorCosts.push({
      id: 'ac',
      name: `A++ Inverter Klima (${acInfo.shortTitle})`,
      icon: '❄️',
      unitCost: Math.round((plusResult.acCostTotal || 0) / Math.max(1, acScopeCount)),
      totalCost: Math.round(plusResult.acCostTotal || 0),
      scope: plusParams.acScope === 'residential_only' ? 'Yalnızca Konutlar' : 'Tüm Birimler',
    });
  }

  if (plusFeatures.waterFiltration !== false && (plusResult.waterFiltrationCost || 0) > 0) {
    itemizedContractorCosts.push({
      id: 'water',
      name: 'Merkezi Su Arıtma İstasyonu',
      icon: '💧',
      unitCost: Math.round((plusResult.waterFiltrationCost || 0) / plusFlatCount),
      totalCost: Math.round(plusResult.waterFiltrationCost || 0),
      scope: 'Bina Girişi (Ortak)',
    });
  }

  if (plusFeatures.thermostaticShowerMixer !== false && (plusResult.thermostaticMixerCost || 0) > 0) {
    itemizedContractorCosts.push({
      id: 'thermostatic_mixer',
      name: 'Termostatik Duş Bataryası (38°C Emniyetli)',
      icon: '🚿',
      unitCost: Math.round((plusResult.thermostaticMixerCost || 0) / plusResCount),
      totalCost: Math.round(plusResult.thermostaticMixerCost || 0),
      scope: 'Yalnızca Konutlar',
    });
  }

  if (plusFeatures.linearShowerDrain !== false && (plusResult.linearDrainCost || 0) > 0) {
    itemizedContractorCosts.push({
      id: 'linear_drain',
      name: 'Paslanmaz Lineer Duş Süzgeci',
      icon: '✨',
      unitCost: Math.round((plusResult.linearDrainCost || 0) / plusResCount),
      totalCost: Math.round(plusResult.linearDrainCost || 0),
      scope: 'Yalnızca Konutlar',
    });
  }

  if (plusFeatures.bathroomHumidityFan !== false && (plusResult.bathroomHumidityFanCost || 0) > 0) {
    itemizedContractorCosts.push({
      id: 'bathroom_fan',
      name: 'Sessiz Nem Sensörlü Banyo Fanı',
      icon: '🌀',
      unitCost: Math.round((plusResult.bathroomHumidityFanCost || 0) / plusResCount),
      totalCost: Math.round(plusResult.bathroomHumidityFanCost || 0),
      scope: 'Yalnızca Konutlar',
    });
  }

  if (plusFeatures.touchlessKitchenFaucet !== false && (plusResult.touchlessKitchenFaucetCost || 0) > 0) {
    itemizedContractorCosts.push({
      id: 'touchless_faucet',
      name: 'Fotoselli Akıllı Mutfak Bataryası',
      icon: '🫧',
      unitCost: Math.round((plusResult.touchlessKitchenFaucetCost || 0) / plusResCount),
      totalCost: Math.round(plusResult.touchlessKitchenFaucetCost || 0),
      scope: 'Yalnızca Konutlar',
    });
  }

  if (plusFeatures.smartDoorLock !== false && (plusResult.smartDoorLockCost || 0) > 0) {
    itemizedContractorCosts.push({
      id: 'smart_door_lock',
      name: 'Motorlu Akıllı Daire Kapısı Kilidi',
      icon: '🔑',
      unitCost: Math.round((plusResult.smartDoorLockCost || 0) / plusResCount),
      totalCost: Math.round(plusResult.smartDoorLockCost || 0),
      scope: 'Yalnızca Konutlar',
    });
  }

  if (plusFeatures.smartHome !== false && (plusParams.priceSmartHome || 0) > 0) {
    const smartHomePerUnit = Math.round((plusParams.priceSmartHome || 15000) * plusCostMult);
    itemizedContractorCosts.push({
      id: 'smart_home',
      name: 'Akıllı Ev & Güvenlik Modülü',
      icon: '🏡',
      unitCost: smartHomePerUnit,
      totalCost: Math.round(smartHomePerUnit * plusFlatCount),
      scope: plusHasShops ? 'Tüm Birimler (Konut & Dükkan)' : 'Tüm Konutlar',
    });
  }

  if (plusFeatures.generator !== false && (plusResult.generatorCost || 0) > 0) {
    itemizedContractorCosts.push({
      id: 'generator',
      name: 'Otomatik Transfer Panolu Jeneratör',
      icon: '⚡',
      unitCost: Math.round((plusResult.generatorCost || 0) / plusFlatCount),
      totalCost: Math.round(plusResult.generatorCost || 0),
      scope: plusResult.generatorScope === 'full_building' ? 'Tüm Bina & Daireler' : 'Ortak Alan & Asansör',
    });
  }

  if (plusFeatures.porcelainCountertop !== false && (plusResult.porcelainCountertopCost || 0) > 0) {
    itemizedContractorCosts.push({
      id: 'porcelain_countertop',
      name: 'Lüks Porselen Mutfak Tezgahı (12-15mm)',
      icon: '🍳',
      unitCost: Math.round((plusResult.porcelainCountertopCost || 0) / plusResCount),
      totalCost: Math.round(plusResult.porcelainCountertopCost || 0),
      scope: 'Yalnızca Konutlar',
    });
  }

  // Gerçek teknik maliyet farkı:
  // Manuel m² birim fiyatı girilse dahi kalem bazlı teknik maliyetler toplamı (technicalItemsTotal)
  // asla 0 olamaz ve gerçek şantiye donanım farkını yansıtır.
  const technicalItemsTotal = itemizedContractorCosts.reduce((sum, item) => sum + item.totalCost, 0);
  const calculatedTotalCostDiff = technicalItemsTotal > 0
    ? technicalItemsTotal
    : Math.max(0, plusCost - baseCost);

  const deltaBillingCount = plusResCount > 0 ? plusResCount : plusFlatCount;
  const calculatedAvgCostPerFlatDiff = deltaBillingCount > 0
    ? Math.round(calculatedTotalCostDiff / deltaBillingCount)
    : 0;

  // Müteahhit özel daire başı fark girdi mi? (0 özellik seçiliyse Plus farkı daima 0 TL olur)
  const hasCustomDelta =
    calculatedTotalCostDiff > 0 &&
    params.plusOfferCustomFlatDelta !== undefined &&
    params.plusOfferCustomFlatDelta > 0;
  const customerFlatDelta = hasCustomDelta 
    ? Math.round(params.plusOfferCustomFlatDelta!) 
    : calculatedAvgCostPerFlatDiff;
  // Dükkanlar Plus konut farkından muaf (customerShopDelta = 0) olduğundan müşteri farkı yalnızca konutlar üzerinden toplam bedele eklenir
  const customerTotalCostDiff = customerFlatDelta * deltaBillingCount;

  // Yüklenicinin ilave kârı ve marjı (Müşteriye teklifte asla gösterilmez!)
  const contractorNetExtraMargin = customerTotalCostDiff - calculatedTotalCostDiff;
  const contractorMarginPercent = calculatedTotalCostDiff > 0 
    ? Math.round((contractorNetExtraMargin / calculatedTotalCostDiff) * 1000) / 10 
    : 0;

  // DÜKKAN VE KONUT AYRIMI (Unit Price & Cost Breakdown)
  const baseShops = baseResult.flatResults?.filter(f => f.flatType === 'shop' || f.flatType === 'basement_shop') || [];
  const baseFlats = baseResult.flatResults?.filter(f => f.flatType !== 'shop' && f.flatType !== 'basement_shop') || [];

  // Kat Maliki dairelerini ve dükkanlarını filtrele (Müteahhit payı olan sıfır borçlu bağımsız bölümler Kat Malikleri ortalamasını saptırmasın)
  const ownerBaseFlats = baseFlats.filter(f => !f.isContractorShare);
  const ownerBaseShops = baseShops.filter(f => !f.isContractorShare);

  const targetBaseFlats = ownerBaseFlats.length > 0 ? ownerBaseFlats : baseFlats;
  const targetBaseShops = ownerBaseShops.length > 0 ? ownerBaseShops : baseShops;

  const hasShops = baseShops.length > 0;
  const shopCount = baseShops.length;
  const residentialCount = baseFlats.length;

  const baseFlatUnitPrice = params.manualFlatUnitPrice && params.manualFlatUnitPrice > 0
    ? params.manualFlatUnitPrice
    : baseResult.grossCostPerSqM;
  const baseShopUnitPrice = params.manualShopUnitPrice && params.manualShopUnitPrice > 0
    ? params.manualShopUnitPrice
    : (params.manualFlatUnitPrice && params.manualFlatUnitPrice > 0 ? params.manualFlatUnitPrice : baseResult.grossCostPerSqM);

  const baseFlatShare = targetBaseFlats.length > 0
    ? Math.round(targetBaseFlats.reduce((s, f) => s + f.grossPay, 0) / targetBaseFlats.length)
    : baseAvgCostPerFlat;
  const baseShopShare = targetBaseShops.length > 0
    ? Math.round(targetBaseShops.reduce((s, f) => s + f.grossPay, 0) / targetBaseShops.length)
    : 0;

  const plusFlatShare = baseFlatShare + customerFlatDelta;
  // Dükkanlar konutlara özel donanımlardan (banyo fanı, duş süzgeci, termostatik batarya, mutfak bataryası vb.) muaf olduğundan kendi ticari standart baz payındadır
  const plusShopShare = baseShopShare;

  const baseFlatNetDebt = targetBaseFlats.length > 0
    ? Math.round(targetBaseFlats.reduce((s, f) => s + (f.netRemainingDebt || 0), 0) / targetBaseFlats.length)
    : (baseFlatCount > 0 ? Math.round(baseNetRemainingDebt / baseFlatCount) : 0);

  // Müşteriye sunulan teklif tutarları (Teklifte ve resmi belgede görünecek rakamlar)
  const ownerBaseFlatCount = baseResult.flatResults?.filter(f => !f.isContractorShare).length || baseFlatCount;
  const customerBaseGrandTotal = baseCost;
  const customerPlusGrandTotal = baseCost + customerTotalCostDiff;
  const customerBaseFlatShare = targetBaseFlats.length > 0 ? baseFlatShare : baseAvgCostPerFlat;
  const customerPlusFlatShare = customerBaseFlatShare + customerFlatDelta;
  const customerBaseNetDebtPerFlat =
    targetBaseFlats.length > 0
      ? baseFlatNetDebt
      : ownerBaseFlatCount > 0
      ? Math.round(baseNetRemainingDebt / ownerBaseFlatCount)
      : Math.round(baseNetRemainingDebt / baseFlatCount);
  const customerPlusNetDebtPerFlat = customerBaseNetDebtPerFlat + customerFlatDelta;
  const baseShopNetDebt = targetBaseShops.length > 0
    ? Math.round(targetBaseShops.reduce((s, f) => s + (f.netRemainingDebt || 0), 0) / targetBaseShops.length)
    : 0;

  const plusFlatNetDebt = baseFlatNetDebt + customerFlatDelta;
  const plusShopNetDebt = baseShopNetDebt;

  // Geriye dönük uyumluluk için totalCostDiff ve avgCostPerFlatDiff müşteriye sunulan farkı yansıtır
  const totalCostDiff = customerTotalCostDiff;
  const avgCostPerFlatDiff = customerFlatDelta;
  const totalNetRemainingDebtDiff = hasCustomDelta
    ? customerTotalCostDiff
    : plusNetRemainingDebt - baseNetRemainingDebt;

  const features: DualOfferFeatureDiff[] = [
    {
      id: 'heating',
      category: 'climate',
      name: 'Isıtma Sistemi',
      icon: '🔥',
      baseIncluded: true,
      plusIncluded: true,
      baseSpec: 'Standart Panel Radyatör ve Kombi Altyapısı',
      plusSpec: 'E.C.A. / Demirdöküm Sulu Yerden Isıtma Sistemi',
      homeownerBenefit: 'Dairenizdeki tüm petekler kalkar, eşyalarınızı dilediğiniz gibi yerleştirirsiniz. Ayaklarınız üşümez ve doğalgaz faturanızdan %20 tasarruf edersiniz.',
      costDeltaPerFlat: Math.round(plusResult.underfloorHeatingCost ? plusResult.underfloorHeatingCost / plusResCount : 0),
    },
    {
      id: 'ac',
      category: 'climate',
      name: 'İklimlendirme & Soğutma',
      icon: '❄️',
      baseIncluded: false,
      plusIncluded: true,
      baseSpec: 'Klimasız (Sadece boru altyapısı)',
      plusSpec: `Salona 1 Adet Sessiz A++ Inverter Klima (${acInfo.shortTitle} · E.C.A. / Mitsubishi / Daikin veya muadili)`,
      homeownerBenefit: 'Sıcak yaz günlerinde salonunuz anında serinler. Altyapısı gizli çekildiği için evinizde kablo veya boru görüntüsü olmaz.',
      costDeltaPerFlat: Math.round(
        plusResult.acCostTotal
          ? plusResult.acCostTotal / Math.max(1, plusParams.acScope === 'residential_only' ? plusResCount : plusFlatCount)
          : 0
      ),
    },
    {
      id: 'water',
      category: 'water',
      name: 'Merkezi Su Arıtma İstasyonu',
      icon: '💧',
      baseIncluded: false,
      plusIncluded: true,
      baseSpec: 'Şebekeden doğrudan gelen filtresiz su',
      plusSpec: 'Bina girişine merkezi arıtma sistemi (Kireç, tortu ve klor filtresi veya muadili)',
      homeownerBenefit: 'Çeşmenizden tertemiz ve yumuşak su akar. Kombiniz, çamaşır ve bulaşık makineniz kireçten bozulmaz, ömürleri uzar.',
      costDeltaPerFlat: Math.round(plusResult.waterFiltrationCost ? plusResult.waterFiltrationCost / plusFlatCount : 0),
    },
    // EVİN BANYOSUNDAKİ YAŞAM KALİTESİNE DEĞER KATAN KONFOR DOKUNUŞLARI
    {
      id: 'thermostatic_mixer',
      category: 'bathroom',
      name: 'Emniyetli Termostatik Duş Bataryası',
      icon: '🚿',
      baseIncluded: true,
      plusIncluded: true,
      baseSpec: 'Standart musluk ve aç-kapa duş bataryası',
      plusSpec: 'E.C.A. / Artema / VitrA veya muadili 38°C Sıcaklık Sabitleyicili Emniyetli Duş Bataryası',
      homeownerBenefit: 'Mutfakta biri su açınca duşta sıcaklık değişmez. Su 38 dereceye sabitlenir, çocukların veya yaşlıların ani sıcak suyla yanmasını engeller.',
      costDeltaPerFlat: Math.round(
        plusResult.thermostaticMixerCost && plusResult.residentialUnitsCount && plusResult.residentialUnitsCount > 0
          ? plusResult.thermostaticMixerCost / plusResult.residentialUnitsCount
          : plusResult.thermostaticMixerCost
          ? plusResult.thermostaticMixerCost / plusFlatCount
          : (params.thermostaticMixerPricePerFlat || 6500)
      ),
    },
    {
      id: 'linear_drain',
      category: 'bathroom',
      name: 'Lineer Duş Süzgeci & Koku Çekvalfi',
      icon: '✨',
      baseIncluded: true,
      plusIncluded: true,
      baseSpec: 'Standart plastik yuvarlak süzgeç',
      plusSpec: 'Hüppe / Geberit veya muadili Çelik Uzun Duş Süzgeci ve Özel Koku Engelleyici',
      homeownerBenefit: 'Banyonuzda eşiksiz, düz ve şık bir duş alanı olur. Özel çekvalf sayesinde giderden banyonuza kesinlikle kötü koku veya böcek gelemez.',
      costDeltaPerFlat: Math.round(
        plusResult.linearDrainCost && plusResult.residentialUnitsCount && plusResult.residentialUnitsCount > 0
          ? plusResult.linearDrainCost / plusResult.residentialUnitsCount
          : plusResult.linearDrainCost
          ? plusResult.linearDrainCost / plusFlatCount
          : (params.linearDrainPricePerFlat || 2800)
      ),
    },
    {
      id: 'bathroom_fan',
      category: 'bathroom',
      name: 'Nem Sensörlü Sessiz Banyo Fanı',
      icon: '🌀',
      baseIncluded: false,
      plusIncluded: true,
      baseSpec: 'Sadece pasif havalandırma deliği (Fansız)',
      plusSpec: 'Vortice / E.C.A. veya muadili nemi algılayıp otomatik çalışan sessiz elektrikli fan',
      homeownerBenefit: 'Duş sonrası banyoda buğu ve ıslaklık kalmaz. Rutubet, küf ve kötü kokular otomatik olarak sessizce tahliye edilir.',
      costDeltaPerFlat: Math.round(
        plusResult.bathroomHumidityFanCost && plusResult.residentialUnitsCount && plusResult.residentialUnitsCount > 0
          ? plusResult.bathroomHumidityFanCost / plusResult.residentialUnitsCount
          : plusResult.bathroomHumidityFanCost
          ? plusResult.bathroomHumidityFanCost / plusFlatCount
          : (params.bathroomHumidityFanPricePerFlat || 3200)
      ),
    },
    // HAYATI KOLAYLAŞTIRAN MUTFAK VE BANYO KONFORU
    {
      id: 'touchless_kitchen',
      category: 'kitchen',
      name: 'Fotoselli Mutfak ve Banyo Bataryaları',
      icon: '🫧',
      baseIncluded: false,
      plusIncluded: true,
      baseSpec: 'Standart elle açılan mutfak ve banyo muslukları',
      plusSpec: 'E.C.A. / Artema / VitrA veya muadili Dokunmadan Çalışan Temassız Fotoselli Musluklar',
      homeownerBenefit: 'Mutfakta köfteli, hamurlu ellerle musluğa dokunmazsınız. Altına elinizi tutunca su akar, çekince durur. Hem musluk tertemiz kalır hem de su faturanız %40 düşer.',
      costDeltaPerFlat: Math.round(
        plusResult.touchlessKitchenFaucetCost && plusResult.residentialUnitsCount && plusResult.residentialUnitsCount > 0
          ? plusResult.touchlessKitchenFaucetCost / plusResult.residentialUnitsCount
          : plusResult.touchlessKitchenFaucetCost
          ? plusResult.touchlessKitchenFaucetCost / plusFlatCount
          : (params.touchlessKitchenFaucetPricePerFlat || 8500)
      ),
    },
    {
      id: 'smart_door_lock',
      category: 'smart',
      name: 'Motorlu Akıllı Daire Kapısı Kilidi',
      icon: '🔑',
      baseIncluded: false,
      plusIncluded: true,
      baseSpec: 'Standart mekanik anahtarlı göbekli çelik kapı kilidi',
      plusSpec: 'DESİ / Kale / Smart veya muadili Parmak İzli, Şifreli & Mobil Uygulamalı Motorlu Akıllı Kilit',
      homeownerBenefit: 'Cebinizde ağır anahtar destesi taşıma derdi biter. Parmak izinizle, şifrenizle veya telefonunuzla kapıyı anında açabilir, misafirlerinize tek tıkla geçici şifre gönderebilirsiniz.',
      costDeltaPerFlat: Math.round(
        plusResult.smartDoorLockCost && plusResult.residentialUnitsCount && plusResult.residentialUnitsCount > 0
          ? plusResult.smartDoorLockCost / plusResult.residentialUnitsCount
          : plusResult.smartDoorLockCost
          ? plusResult.smartDoorLockCost / plusFlatCount
          : (params.smartDoorLockPricePerFlat || 8500)
      ),
    },
    {
      id: 'smart_home',
      category: 'smart',
      name: 'Akıllı Ev & Otomasyon',
      icon: '🏡',
      baseIncluded: false,
      plusIncluded: true,
      baseSpec: 'Standart diafon sistemi (Sadece kapı zili)',
      plusSpec: 'Somfy / Audio / Legrand veya muadili Mobil Entegre Akıllı Ev Sistemi (Uzak Vanalı Kontrol)',
      homeownerBenefit: 'Evden çıktıktan sonra "Suyu açık mı bıraktım?" tasası biter. Telefondan tek tıkla evin ana suyunu ve gazını kapatabilirsiniz.',
      costDeltaPerFlat: Math.round(plusParams.priceSmartHome || 15000),
    },
    {
      id: 'generator',
      category: 'general',
      name: 'Otomatik Jeneratör & ATS Transfer Panosu',
      icon: '⚡',
      baseIncluded: false,
      plusIncluded: true,
      baseSpec: 'Jeneratörsüz (Yalnızca şehir şebeke elektriği)',
      plusSpec: 'Aksa / Alimar / Teksan veya muadili Kabinli Otomatik Jeneratör & Transfer Panosu (ATS)',
      homeownerBenefit: 'Elektrik kesildiğinde 8 saniyede devreye girer. Asansörde mahsur kalmazsınız, hidrofor durmaz suyunuz kesilmez, ortak alanlar kesintisiz aydınlatılır.',
      costDeltaPerFlat: Math.round(
        plusResult.generatorCost ? plusResult.generatorCost / plusFlatCount : (180000 + plusFlatCount * 6000) / plusFlatCount
      ),
    },
    {
      id: 'porcelain_countertop',
      category: 'kitchen',
      name: 'Lüks Porselen Mutfak Tezgahı (12-15mm)',
      icon: '🍳',
      baseIncluded: false,
      plusIncluded: true,
      baseSpec: 'Standart granit veya laminat mutfak tezgahı',
      plusSpec: 'Lamar / Neolith / Belenco veya muadili 12-15mm Çizilmez Porselen Mutfak Tezgahı & Alınlığı',
      homeownerBenefit: 'Sıcak tencere ve tavaları tezgahın üzerine doğrudan koyabilirsiniz; yanmaz ve kabarmaz. Bıçakla çizilmez, asit ve yağ lekesi tutmaz, ömür boyu pırıl pırıl kalır.',
      costDeltaPerFlat: Math.round(
        plusResult.porcelainCountertopCost && plusResult.residentialUnitsCount && plusResult.residentialUnitsCount > 0
          ? plusResult.porcelainCountertopCost / plusResult.residentialUnitsCount
          : plusResult.porcelainCountertopCost
          ? plusResult.porcelainCountertopCost / plusFlatCount
          : (params.porcelainCountertopPricePerFlat || 25000)
      ),
    },
  ];

  // Müteahhite Yansıyan Finansal Analiz Hesaplamaları
  const contractorFlatsCount = baseResult.flatResults?.filter(f => f.isContractorShare).length || 0;
  const ownerResidentialCount =
    baseFlats.length > 0
      ? ownerBaseFlats.length
      : Math.max(0, (baseResult.flatResults?.length || plusFlatCount) - contractorFlatsCount);
  const ownerFlatsCount = Math.max(0, (baseResult.flatResults?.length || plusFlatCount) - contractorFlatsCount);
  const contractorOwnFlatsCost = contractorFlatsCount * calculatedAvgCostPerFlatDiff;
  const collectedFromOwners = ownerResidentialCount * customerFlatDelta;
  const netContractorBalance = contractorFlatsCount > 0 
    ? (collectedFromOwners - calculatedTotalCostDiff) 
    : contractorNetExtraMargin;
  const unitProfitPerFlat = customerFlatDelta - calculatedAvgCostPerFlatDiff;

  const baseProfitAmount = Math.round(baseResult.profitAmount || 0);
  const plusProfitAmount = Math.round(
    hasCustomDelta 
      ? baseProfitAmount + netContractorBalance 
      : (plusResult.profitAmount || baseProfitAmount)
  );
  const profitDiffAmount = Math.round(plusProfitAmount - baseProfitAmount);
  const profitDiffPercent = baseProfitAmount > 0 
    ? Math.round((profitDiffAmount / baseProfitAmount) * 1000) / 10 
    : 0;

  return {
    baseTitle,
    plusTitle,
    baseParams,
    plusParams,
    baseResult,
    plusResult,
    calculatedTotalCostDiff,
    calculatedAvgCostPerFlatDiff,
    customerFlatDelta,
    customerTotalCostDiff,
    customerBaseGrandTotal,
    customerPlusGrandTotal,
    customerBaseFlatShare,
    customerPlusFlatShare,
    customerBaseNetDebtPerFlat,
    customerPlusNetDebtPerFlat,
    isCustomDeltaApplied: hasCustomDelta,
    contractorNetExtraMargin,
    contractorMarginPercent,
    contractorNetMarginPerFlat: unitProfitPerFlat,
    contractorNetTotalProfit: plusProfitAmount,
    contractorFlatsCount,
    ownerFlatsCount,
    contractorOwnFlatsCost,
    collectedFromOwners,
    netContractorBalance,
    unitProfitPerFlat,
    baseProfitAmount,
    plusProfitAmount,
    profitDiffAmount,
    profitDiffPercent,
    itemizedContractorCosts,
    totalCostDiff,
    avgCostPerFlatDiff,
    totalNetRemainingDebtDiff,
    features,
    // Dükkan ve Konut Ayrımı
    hasShops,
    shopCount,
    residentialCount,
    baseFlatUnitPrice,
    baseShopUnitPrice,
    plusFlatUnitPrice: baseFlatUnitPrice + Math.round(
      customerFlatDelta /
        Math.max(
          1,
          targetBaseFlats.length > 0
            ? targetBaseFlats.reduce((sum, f) => sum + (f.grossArea || f.area || 0), 0) / targetBaseFlats.length
            : 100
        )
    ),
    plusShopUnitPrice: baseShopUnitPrice,
    customerShopDelta: 0,
    baseFlatShare,
    baseShopShare,
    plusFlatShare,
    plusShopShare,
    baseFlatNetDebt,
    baseShopNetDebt,
    plusFlatNetDebt,
    plusShopNetDebt,
  };
}
