import {
CalculationResult,
CompanyProfile,
ContractConfig,
ContractCustomClause,
ContractDelayPenaltyMode,
ProjectParams,
} from '../types';
import { escapeCssString,escapeHtml,sanitizeUrl } from './customerOfferBoundary';
import { resolveContractProposalNumber } from './workflowConsistencyUtils';
import {
buildEk1AnnexRows,
ContractContactValidationResult,
Ek1AnnexRow,
} from './ek1LandShareEngine';

export interface ResolvedContractConfig {
  evacuationDays: number;
  delayPenaltyMode: ContractDelayPenaltyMode;
  delayPenaltyAmount: number;
  warrantyStructureYears: number;
  warrantyFinishYears: number;
  warrantyMechanicalYears: number;
  authorizedCourt: string;
  paymentGraceDays: number;
  workStopDays: number;
  deedTransferStages: [number, number, number, number, number];
  securityRetentionPercent: number;
  disabledArticleIds: string[];
  customClauses: ContractCustomClause[];
}

interface ContractArticleDefinition {
  id: string;
  sectionId: 'bolum_1' | 'bolum_2' | 'bolum_3' | 'bolum_4' | 'ozel_sartlar';
  sectionTitle: string;
  title: string;
  required: boolean;
  enabled: boolean;
  /** 1-based article number when enabled; null when disabled */
  articleNumber: number | null;
  paragraphs: string[];
  bullets?: Array<{ lead?: string; text: string }>;
  isCustom?: boolean;
  customClauseId?: string;
}

type ContractAnnexRow = Ek1AnnexRow;

interface ContractConsolidatedOwnerRow {
  ownerName: string;
  assignedFlatLabels: string;
  totalArea: number;
  totalGrant: number;
  totalCredit: number;
  totalNetDebt: number;
}

export interface ContractDocumentModel {
  contractTitle: string;
  proposalNumber: string;
  documentNumber: string;
  issueDate: string;
  company: {
    name: string;
    legalName: string;
    showLegal: boolean;
    address: string;
    showAddress: boolean;
    taxInfo: string;
    showTax: boolean;
    chamberNo: string;
    website: string;
    showWebsite: boolean;
    bankName: string;
    iban: string;
    showBank: boolean;
    logoSrc: string;
    showLogo: boolean;
    stampSrc: string;
    showStamp: boolean;
    firstAuth?: { name: string; title: string; chamber?: string };
    secondAuth?: { name: string; title: string; chamber?: string };
  };
  config: ResolvedContractConfig;
  /** All standard + custom articles (including disabled optional ones for editor toggles) */
  allArticles: ContractArticleDefinition[];
  /** Enabled articles only, grouped by section */
  sections: Array<{
    id: 'bolum_1' | 'bolum_2' | 'bolum_3' | 'bolum_4' | 'ozel_sartlar';
    title: string;
    printLabel: string;
    articles: ContractArticleDefinition[];
  }>;
  annexRows: ContractAnnexRow[];
  ek1Meta: {
    totalLandShareNumerator: number;
    landShareDenominator: number;
    shopLandShareCoefficient: number;
    hasCommercialUnit: boolean;
  };
  contactValidation: ContractContactValidationResult;
  consolidatedOwners: ContractConsolidatedOwnerRow[];
  isContractorShare: boolean;
  paymentPlanSummaryLabel: string;
}

export const DEFAULT_DEED_TRANSFER_STAGES: [number, number, number, number, number] = [
  20, 30, 25, 15, 10,
];

export const CONTRACT_DRAFT_FOOTER_NOTE =
  'Bu metin ön taslaktır; noter imzası öncesi gayrimenkul hukuku çalışan bir avukatın son kontrolü önerilir.';

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function clampNonNegative(val: unknown, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, num);
}

function deriveDefaultCourtName(projectAddress?: string): string {
  const raw = (projectAddress || '').trim();
  if (!raw) return 'İstanbul (Çağlayan)';
  const slashParts = raw.split('/').map((p) => p.trim()).filter(Boolean);
  if (slashParts.length >= 2) {
    const last = slashParts[slashParts.length - 1];
    return last.toLocaleLowerCase('tr-TR') === 'istanbul' ? 'İstanbul (Çağlayan)' : last;
  }
  const firstToken = raw.split(/[,-]/)[0]?.trim();
  if (!firstToken || firstToken.toLocaleLowerCase('tr-TR') === 'istanbul') {
    return 'İstanbul (Çağlayan)';
  }
  return firstToken;
}

export function resolveContractConfig(params: ProjectParams): ResolvedContractConfig {
  const raw: ContractConfig = params.contractConfig || {};
  const rawStages = raw.deedTransferStages;
  const deedTransferStages: [number, number, number, number, number] =
    Array.isArray(rawStages) && rawStages.length === 5
      ? [
          clampInt(rawStages[0], 20, 0, 100),
          clampInt(rawStages[1], 30, 0, 100),
          clampInt(rawStages[2], 25, 0, 100),
          clampInt(rawStages[3], 15, 0, 100),
          clampInt(rawStages[4], 10, 0, 100),
        ]
      : [...DEFAULT_DEED_TRANSFER_STAGES];

  const customClauses: ContractCustomClause[] = Array.isArray(raw.customClauses)
    ? raw.customClauses
        .filter((c) => c && typeof c.id === 'string')
        .map((c) => ({
          id: c.id,
          title: (c.title || '').trim(),
          body: (c.body || '').trim(),
        }))
    : [];

  return {
    evacuationDays: clampInt(raw.evacuationDays, 30, 7, 180),
    delayPenaltyMode:
      raw.delayPenaltyMode === 'fixed_monthly' || raw.delayPenaltyMode === 'daily_rate'
        ? raw.delayPenaltyMode
        : 'market_rent',
    delayPenaltyAmount: clampNonNegative(raw.delayPenaltyAmount, 0),
    warrantyStructureYears: clampInt(raw.warrantyStructureYears, 20, 5, 50),
    warrantyFinishYears: clampInt(raw.warrantyFinishYears, 5, 1, 20),
    warrantyMechanicalYears: clampInt(raw.warrantyMechanicalYears, 2, 1, 10),
    authorizedCourt: (raw.authorizedCourt || '').trim() || deriveDefaultCourtName(params.projectAddress),
    paymentGraceDays: clampInt(raw.paymentGraceDays, 15, 5, 90),
    workStopDays: clampInt(raw.workStopDays, 30, 10, 120),
    deedTransferStages,
    securityRetentionPercent: clampInt(raw.securityRetentionPercent, deedTransferStages[4], 0, 30),
    disabledArticleIds: Array.isArray(raw.disabledArticleIds)
      ? Array.from(new Set(raw.disabledArticleIds.filter(Boolean)))
      : [],
    customClauses,
  };
}

function fmtTL(val: number): string {
  return `${Math.round(val || 0).toLocaleString('tr-TR')} TL`;
}

function fmtSqm(val: number): string {
  return `${(val || 0).toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} m²`;
}

export function buildContractDocumentModel(
  params: ProjectParams,
  results: CalculationResult,
  companyProfile?: CompanyProfile
): ContractDocumentModel {
  const opts = companyProfile?.printOptions || {};
  const compName = companyProfile?.companyName || 'AB YAPI';
  const compLegal =
    companyProfile?.legalName || 'AB YAPI MÜTEAHHİTLİK VE MÜHENDİSLİK TİC. LTD. ŞTİ.';
  const compAddress =
    companyProfile?.address ||
    'Kocamustafapaşa Mah. Orgeneral Abdurrahman Nafiz Gürman Cad. No:42 Fatih / İSTANBUL';
  const compTax =
    companyProfile?.taxOffice && companyProfile?.taxNumber
      ? `${companyProfile.taxOffice} / V.No: ${companyProfile.taxNumber}`
      : '';
  const compChamber = companyProfile?.chamberNo || '';
  const rawCompWeb =
    companyProfile?.website ||
    (companyProfile?.companyName === 'AB YAPI' ? 'https://ab-yapi.com.tr/' : '');
  const compWeb = sanitizeUrl(rawCompWeb, { allowDataImage: false });

  const showFirstAuth = opts.showFirstAuthorized !== false && !!companyProfile?.authorizedPerson;
  const showFirstAuthChamber =
    opts.showFirstAuthorizedChamber !== false &&
    !!(companyProfile?.authorizedChamberNo || companyProfile?.authorizedChamber);
  const showSecondAuth = opts.showSecondAuthorized === true && !!companyProfile?.authorizedPerson2;
  const showSecondAuthChamber =
    opts.showSecondAuthorizedChamber !== false &&
    !!(companyProfile?.authorizedChamberNo2 || companyProfile?.authorizedChamber2);

  const firstAuth = showFirstAuth
    ? {
        name: companyProfile!.authorizedPerson,
        title: companyProfile!.authorizedTitle || 'Yetkili Temsilci',
        chamber: showFirstAuthChamber
          ? companyProfile!.authorizedChamberNo || companyProfile!.authorizedChamber
          : undefined,
      }
    : undefined;

  const secondAuth = showSecondAuth
    ? {
        name: companyProfile!.authorizedPerson2!,
        title: companyProfile!.authorizedTitle2 || 'Yetkili Temsilci',
        chamber: showSecondAuthChamber
          ? companyProfile!.authorizedChamberNo2 || companyProfile!.authorizedChamber2
          : undefined,
      }
    : undefined;

  const isContractorShare = params.projectModel === 'contractorShare';
  const contractTitle = isContractorShare
    ? 'ARSA PAYI KARŞILIĞI İNŞAAT VE GAYRİMENKUL SATIŞ VAADİ SÖZLEŞMESİ'
    : params.transformationStatus !== 'none'
    ? '6306 SAYILI KANUN KAPSAMINDA KENTSEL DÖNÜŞÜM BİNA YAPIM SÖZLEŞMESİ'
    : 'ÖZ KAYNAKLI BİNA YAPIM VE TAAHHÜT SÖZLEŞMESİ';

  const proposalNumber = resolveContractProposalNumber(params, compName);
  const currentYear = new Date().getFullYear();
  const documentNumber = `${compName}-${currentYear}/SÖZ-01`;
  const issueDate = results.calculatedAt || new Date().toLocaleDateString('tr-TR');

  const config = resolveContractConfig(params);
  const disabledSet = new Set(config.disabledArticleIds);

  const floorStr = results.floorStructure?.shortLabel || `Z+${Math.max(0, (params.floorCount || 5) - 1)} Katlı`;
  const floorDetail = results.floorStructure?.detailedLabel || `${params.floorCount || 5} Katlı Yapı`;
  const unitDetail = results.unitBreakdown?.detailedLabel || `${results.flatResults.length} Bağımsız Bölüm`;
  const contractorUnitCount = results.flatResults.filter((f) => f.isContractorShare).length;
  const ownerUnitCount = results.flatResults.filter((f) => !f.isContractorShare).length;

  const parcelNotes = Array.isArray(params.existingBuildings)
    ? params.existingBuildings.map((b) => (b.note || '').trim()).filter(Boolean)
    : [];
  const propertyRefLabel = [
    (params.projectAddress || '').trim() ||
      'belirtilen adres (ilçe, mahalle, ada ve parsel bilgileri tapu kaydına göre)',
    parcelNotes.length > 0 ? `(Ada/Parsel Notu: ${parcelNotes.join('; ')})` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const landAreaLabel =
    params.landArea && params.landArea > 0
      ? fmtSqm(params.landArea)
      : 'tapu kaydında yer alan arsa alanı';
  const qualityKey = params.quality || params.buildingType || 'standard';
  const materialSegmentLabel =
    qualityKey === 'premium'
      ? 'Premium'
      : qualityKey === 'luxury'
      ? 'Lüks'
      : qualityKey === 'commercial'
      ? 'Ticari'
      : 'Standart';
  const registeredOwnerCount = (() => {
    const names = new Set(
      (params.landowners || []).map((o) => (o.name || '').trim()).filter(Boolean)
    );
    return names.size > 0 ? names.size : ownerUnitCount;
  })();
  const ownerListRefText =
    registeredOwnerCount > 0
      ? `Ek-1 Hak Sahipleri ve Bağımsız Bölüm Dağılım Listesi'nde belirtilen ${registeredOwnerCount} hak sahibi`
      : "Ek-1 Hak Sahipleri ve Bağımsız Bölüm Dağılım Listesi'nde belirtilen kat malikleri";
  const shareOrPriceSummary = isContractorShare
    ? `Arsa Payı Karşılığı paylaşım oranı (Ek-1'de yer alan ${ownerUnitCount} malik / ${contractorUnitCount} yüklenici bağımsız bölüm dağılımı${
        (params.contractorShareRate || 0) > 0
          ? `; %${Math.round(params.contractorShareRate)} referans yüklenici payı`
          : ''
      })`
    : `toplam ${fmtTL(results.grandTotal)} anahtar teslim imalat bedeli (birim: ${fmtTL(results.grossCostPerSqM)}/m²)`;

  const contractorIdentityParts: string[] = [
    opts.showLegalName !== false ? compLegal : compName,
  ];
  if (opts.showAddress !== false && compAddress) contractorIdentityParts.push(`(${compAddress})`);
  if (opts.showTaxInfo !== false && compTax) contractorIdentityParts.push(`[Vergi Dairesi: ${compTax}]`);
  if (compChamber) contractorIdentityParts.push(`[Sicil/Oda No: ${compChamber}]`);
  if (opts.showWebsite !== false && compWeb) contractorIdentityParts.push(`[Web: ${compWeb}]`);

  const authParts: string[] = [];
  if (firstAuth) {
    authParts.push(
      `${firstAuth.name} (${firstAuth.title}${firstAuth.chamber ? ` - ${firstAuth.chamber}` : ''})`
    );
  }
  if (secondAuth) {
    authParts.push(
      `${secondAuth.name} (${secondAuth.title}${secondAuth.chamber ? ` - ${secondAuth.chamber}` : ''})`
    );
  }

  const partyBullets: Array<{ lead?: string; text: string }> = [
    { lead: '1. YÜKLENİCİ (MÜTEAHHİT):', text: contractorIdentityParts.join(' ') },
  ];
  if (authParts.length > 0) {
    partyBullets.push({ lead: 'Yetkili Temsilci:', text: authParts.join(' / ') });
  }
  if (opts.showBankInfo !== false && companyProfile?.bankName && companyProfile?.iban) {
    partyBullets.push({
      lead: 'Resmî Banka Hesabı:',
      text: `${companyProfile.bankName} — IBAN: ${companyProfile.iban}`,
    });
  }
  partyBullets.push({
    lead: '2. İŞ SAHİBİ / KAT MALİKLERİ:',
    text: "İşbu Sözleşme'nin ayrılmaz parçası olan Ek-1 Hak Sahipleri Listesi'nde ad-soyad, T.C. Kimlik numarası ve arsa payı bilgileri yer alan taşınmaz malikleri.",
  });

  // Payment / Deed schedule article synced 100% with Offer payment plan
  const paymentPlanType = params.paymentPlanType || 'stages';
  const installmentCount = Math.max(1, params.installmentCount || 12);
  const s1 = params.stage1Pay ?? 10;
  const s2 = params.stage2Pay ?? 25;
  const s3 = params.stage3Pay ?? 30;
  const s4 = params.stage4Pay ?? 25;
  const s5 = params.stage5Pay ?? 10;

  let paymentPlanSummaryLabel = '5 Aşamalı Fiziki Hakediş';
  let scheduleTitle = 'DİNAMİK FİZİKİ İLERLEME HAKEDİŞ ORANLARI';
  let scheduleParagraphs: string[] = [];
  let scheduleBullets: Array<{ lead?: string; text: string }> = [];

  if (isContractorShare) {
    const [d1, d2, d3, d4, d5] = config.deedTransferStages;
    paymentPlanSummaryLabel = `Kademeli Tapu Devri (%${d1}/%${d2}/%${d3}/%${d4}/%${d5})`;
    scheduleTitle = 'KADEMELİ TAPU DEVRİ VE TEMİNAT TAKVİMİ';
    scheduleParagraphs = [
      "Yüklenici'ye isabet eden bağımsız bölümlerin arsa payı tapu devirleri, inşaatın fiziki gerçekleşme oranlarına paralel olarak aşağıdaki aşamalarla gerçekleştirilecektir:",
    ];
    scheduleBullets = [
      { lead: `1. Aşama (%${d1}):`, text: 'Radye temel ve subasman seviyesi betonarme vizesi tamamlandığında.' },
      { lead: `2. Aşama (%${d2}):`, text: 'Betonarme karkas ve tuğla duvarların (kaba inşaat) tamamlanmasında.' },
      { lead: `3. Aşama (%${d3}):`, text: 'Çatı örtüsü, doğramalar, tesisatlar ve ince sıvaların tamamlanmasında.' },
      { lead: `4. Aşama (%${d4}):`, text: 'Bağımsız bölümlerin anahtar teslim hale getirilmesinde.' },
      {
        lead: `5. Aşama (%${d5} — İskân Teminatı):`,
        text: "Belediyeden Yapı Kullanım İzin Belgesi'nin (İskân) alınıp bağımsız bölümlerin fiilen eksiksiz tesliminde nihai teminat tapuları devredilir.",
      },
    ];
  } else if (paymentPlanType === 'installments') {
    paymentPlanSummaryLabel = `Aylık Eşit Taksit (${installmentCount} Ay)`;
    scheduleTitle = 'AYLIK EŞİT TAKSİTLİ ÖDEME PLANI VE VADE ESASLARI';
    scheduleParagraphs = [
      `Yüklenici'ye yapılacak ödemeler, kat maliklerinin peşinat ve kentsel dönüşüm destekleri mahsup edildikten sonra kalan net borç tutarları üzerinden toplam ${installmentCount} eşit aylık taksite bölünerek tahsil edilecektir:`,
    ];
    scheduleBullets = [
      { lead: 'Peşinat ve Başlangıç:', text: 'Sözleşme imza ve ruhsat aşamasında kararlaştırılan peşinat tutarları peşinen tahsil edilir.' },
      { lead: 'Aylık Vade Günü:', text: "Taksitler her takvim ayının ilk 5 (beş) iş günü içerisinde Yüklenici'nin bildireceği resmî banka hesabına yatırılacaktır." },
      { lead: 'Gecikme Hali:', text: 'Mücbir sebep olmaksızın vadesinde ödenmeyen taksitlere yasal temerrüt faizi ve TÜİK Yİ-ÜFE farkı yansıtılır.' },
    ];
  } else if (paymentPlanType === 'hybrid') {
    paymentPlanSummaryLabel = `Karma Plan (Ara Ödeme + ${installmentCount} Taksit)`;
    scheduleTitle = 'KARMA (HİBRİT) ÖDEME PLANI VE HAKEDİŞ ESASLARI';
    scheduleParagraphs = [
      "Yüklenici'ye yapılacak ödemeler; peşinat, inşaat ilerleme ara ödemeleri ve aylık eşit taksitlerin birleşimiyle aşağıdaki düzende tahsil edilir:",
    ];
    scheduleBullets = [
      { lead: '1. Peşinat:', text: 'Sözleşme imzasında belirlenen peşinat tutarı.' },
      { lead: '2. Kaba İnşaat Ara Ödemesi (%25):', text: 'Taşıyıcı betonarme sistem ve tuğla duvarların tamamlanmasında.' },
      { lead: '3. İskân Ara Ödemesi (%15):', text: 'Yapı Kullanım İzin Belgesi (İskân) alımı ve teslim aşamasında.' },
      { lead: '4. Aylık Taksitler (%60):', text: `Kalan bakiye toplam ${installmentCount} eşit aylık taksite bölünerek her ayın ilk 5 iş gününde ödenir.` },
    ];
  } else {
    paymentPlanSummaryLabel = `5 Aşamalı Hakediş (%${s1}/%${s2}/%${s3}/%${s4}/%${s5})`;
    scheduleTitle = 'DİNAMİK FİZİKİ İLERLEME HAKEDİŞ ORANLARI';
    scheduleParagraphs = [
      "Yüklenici'ye yapılacak hakediş ödemeleri aşağıdaki 5 fiziki aşama takvimine göre gerçekleştirilir:",
    ];
    scheduleBullets = [
      { lead: `1. Hakediş (%${s1}):`, text: 'Sözleşmenin imzalanması ve ruhsat/mimari projelerin hazırlanması.' },
      { lead: `2. Hakediş (%${s2}):`, text: 'Hafriyatın tamamlanıp radye temel ve subasman seviyesi betonarme vizesinin alınması.' },
      { lead: `3. Hakediş (%${s3}):`, text: 'Betonarme karkas ve tuğla duvar örümünün (Kaba İnşaat) tamamlanması.' },
      { lead: `4. Hakediş (%${s4}):`, text: 'İnce inşaat, tesisatlar, cephe mantolama ve doğramaların tamamlanması.' },
      { lead: `5. Hakediş (%${s5}):`, text: "Yapı Kullanım İzin Belgesi'nin (İskân) belediyeden alınıp bağımsız bölümlerin anahtar teslim kabulünde." },
    ];
  }

  // Delay penalty clause text driven by form
  let penaltyText =
    'İnşaatın taahhüt edilen sürede teslim edilmemesi halinde Yüklenici, gecikilen her bir ay için bağımsız bölüm başına bölgedeki emsal rayiç kira bedeli tutarında gecikme tazminatını Arsa Sahiplerine ödemeyi kabul ve taahhüt eder.';
  if (config.delayPenaltyMode === 'fixed_monthly' && config.delayPenaltyAmount > 0) {
    penaltyText = `İnşaatın taahhüt edilen sürede teslim edilmemesi halinde Yüklenici, gecikilen her bir ay için bağımsız bölüm başına aylık ${fmtTL(config.delayPenaltyAmount)} tutarında sabit gecikme tazminatını Arsa Sahiplerine ödemeyi kabul ve taahhüt eder.`;
  } else if (config.delayPenaltyMode === 'daily_rate' && config.delayPenaltyAmount > 0) {
    penaltyText = `İnşaatın taahhüt edilen sürede teslim edilmemesi halinde Yüklenici, gecikilen her takvim günü için bağımsız bölüm başına günlük ${fmtTL(config.delayPenaltyAmount)} tutarında gecikme tazminatını Arsa Sahiplerine ödemeyi kabul ve taahhüt eder.`;
  }

  const section2Title = isContractorShare
    ? 'BÖLÜM II: KAT KARŞILIĞI MALİ HÜKÜMLER VE TAPU DEVRİ ESASLARI'
    : 'BÖLÜM II: MALİ HÜKÜMLER VE ÖDEME ESASLARI';

  const rawArticles: Array<Omit<ContractArticleDefinition, 'enabled' | 'articleNumber'>> = [
    // BÖLÜM I
    {
      id: 'parties',
      sectionId: 'bolum_1',
      sectionTitle: 'BÖLÜM I: TARAFLAR VE PROJE TANIMI',
      title: 'TARAFLAR',
      required: true,
      paragraphs: [
        'İşbu Sözleşme, aşağıda bilgileri yer alan taraflar arasında 6306 sayılı Afet Riski Altındaki Alanların Dönüştürülmesi Hakkında Kanun ve Türk Borçlar Kanunu hükümleri çerçevesinde imza altına alınmıştır:',
      ],
      bullets: partyBullets,
    },
    {
      id: 'subject',
      sectionId: 'bolum_1',
      sectionTitle: 'BÖLÜM I: TARAFLAR VE PROJE TANIMI',
      title: 'SÖZLEŞME KONUSU VE GAYRİMENKUL BİLGİLERİ',
      required: true,
      paragraphs: [
        `İşbu sözleşmenin konusu; Tapuda ${propertyRefLabel} adresinde kayıtlı, ${landAreaLabel} yüzölçümlü taşınmaz üzerindeki mevcut yapının yıkılması, yerine yürürlükteki imar mevzuatına ve onaylı mimari/statik projesine uygun olarak; taban oturumu ${fmtSqm(results.baseArea)}, toplam brüt inşaat alanı ${fmtSqm(results.totalArea)} olan, ${floorStr} (${floorDetail}) — ${unitDetail} ve ${materialSegmentLabel} malzeme segmentinde yeni depreme dayanıklı binanın Yüklenici tarafından anahtar teslim imal edilmesi ve ${ownerListRefText} ile taraflar arasındaki taahhüt esaslarının düzenlenmesidir.`,
      ],
    },

    // BÖLÜM II
    {
      id: 'financial_terms',
      sectionId: 'bolum_2',
      sectionTitle: section2Title,
      title: isContractorShare
        ? 'KAT KARŞILIĞI İMALAT MODELİ VE FİNANSMAN ESASLARI'
        : 'PROJE İMALAT BEDELİ VE FİYAT ESASLARI',
      required: true,
      paragraphs: [
        ...(isContractorShare
          ? [
              `İşbu yapım Arsa Payı Karşılığı İnşaat Modeli ile gerçekleştirilmekte olup, birim imalat referans bedeli ${fmtTL(results.grossCostPerSqM)}/m², toplam anahtar teslim proje bedeli ${fmtTL(results.grandTotal)}'dir. Yüklenici; yapının projelendirilmesi, şantiye organizasyonu, yıkım, zemin iyileştirme, kaba ve ince imalat ile iskân alımına kadar olan tüm yapım giderlerini üstlenmiştir. Arsa Malikleri, bu yapım karşılığında Ek-1'de belirlenen ${contractorUnitCount} adet bağımsız bölümün mülkiyetini Yüklenici'ye devretmeyi taahhüt eder.`,
            ]
          : [
              `Projede yer alan bağımsız bölümlerin birim imalat teklif fiyatı ${fmtTL(results.grossCostPerSqM)}/m², toplam proje yapım bedeli ${fmtTL(results.grandTotal)}'dir. Maliklerin bağımsız bölüm bazında yapacağı ödemeler Ek-1 tablosunda gösterilen dağılıma ve aşağıda belirlenen ödeme takvimine göre tahsil edilir.`,
            ]),
        ...(params.parkingFeeMode === 'included'
          ? [
              `Otopark Bedeli Sorumluluğu: Otopark Yönetmeliği uyarınca tahakkuk edecek otopark harcı bedeli sözleşme ve teklif bedeline dahil olup Yüklenici tarafından karşılanacaktır.`,
            ]
          : params.parkingFeeMode === 'excluded'
          ? [
              `Otopark Bedeli Sorumluluğu: Otopark Yönetmeliği uyarınca belediye tarafından tahakkuk ettirilecek otopark harcı bedeli işbu yapım bedeli dışında olup İş Sahibi / Kat Malikleri tarafından ödenecektir.`,
            ]
          : []),
        ...((config.securityRetentionPercent || 0) > 0
          ? [
              `Teminat ve Kesinti Oranı: Hakediş ödemelerinden veya iskân aşamasına kadar olan teslim güvencesinden %${config.securityRetentionPercent} oranında kesin teminat kesintisi uygulanır; Yapı Kullanım İzin Belgesi (İskân) alımı ve kesin kabul sonrasında Yüklenici'ye serbest bırakılır.`,
            ]
          : []),
        `Paylaşım ve Maliyet Hesaplarının Güncellenmesi: Taraflarca esas alınan ${shareOrPriceSummary} ile ${materialSegmentLabel} segment teknik kapsamı yasal imar sınırlarına dayanmaktadır. Mevcut yapının ruhsatsız/aykırı kullanımlarından veya imar kısıtlamalarından kaynaklı olarak belediye onayları neticesinde yeni yasal inşaat alanında (${fmtSqm(results.totalArea)} ön etüt alanı) azalma ya da ilave proje/ruhsat gideri oluşması halinde; paylaşım oranları ve maliyet dengesi kesinleşen onaylı projedeki yasal metrekareler esas alınarak yeniden dengelenir.`,
      ],
    },
    ...(!isContractorShare
      ? [
          {
            id: 'support_and_exemptions',
            sectionId: 'bolum_2' as const,
            sectionTitle: section2Title,
            title: 'KENTSEL DÖNÜŞÜM DESTEK MODELİ VE HARÇ MUAFİYETLERİ',
            required: false,
            paragraphs: [
              params.transformationStatus !== 'none'
                ? "İşbu proje 6306 sayılı Kanun kapsamında yürütülmektedir. Projede kamu hibe ve kredi desteği mekanizmaları uygulanacak olup ilgili tutarlar Çevre, Şehircilik ve İklim Değişikliği Bakanlığı ile banka ekspertiz onaylı fiziki tamamlanma oranlarına göre Yüklenici hesabına aktarılır. 6306 sayılı Kanun'un sağladığı Tapu Harcı, Damga Vergisi, Noter Harçları ve Belediye Ruhsat Harç muafiyetleri geçerlidir."
                : 'İşbu proje öz kaynaklı yapım modeliyle yürütülmektedir. İnşaat imalat bedelleri kat malikleri tarafından karşılanacak olup, ilgili belediye ve resmî kurum harçları yürürlükteki mevzuat hükümlerine göre tahakkuk ettirilir.',
            ],
          },
        ]
      : []),
    {
      id: 'payment_or_deed_schedule',
      sectionId: 'bolum_2',
      sectionTitle: section2Title,
      title: scheduleTitle,
      required: true,
      paragraphs: scheduleParagraphs,
      bullets: scheduleBullets,
    },
    {
      id: 'building_inspection',
      sectionId: 'bolum_2',
      sectionTitle: section2Title,
      title: 'YAPI DENETİM ONAYI VE İMALAT VİZELERİ',
      required: false,
      paragraphs: [
        'Hakediş ödemelerinin veya kademeli tapu devirlerinin serbest bırakılmasında T.C. Çevre, Şehircilik ve İklim Değişikliği Bakanlığı onaylı Yapı Denetim Firması seviye tespit raporları ile ilgili belediyenin betonarme ve donatı vize tutanakları esas alınır. Şantiyede onay verilmeyen imalat seviyeleri için ödeme veya devir yapılmaz.',
      ],
    },
    ...(!isContractorShare
      ? [
          {
            id: 'financial_safeguards',
            sectionId: 'bolum_2' as const,
            sectionTitle: section2Title,
            title: 'FİNANSAL GÜVENLİK VE ÖDEME GECİKMESİ ÖNLEMLERİ',
            required: false,
            paragraphs: [
              'Ödeme akışının kesintisiz sürdürülmesi amacıyla taraflar aşağıdaki finansal güvenlik ilkelerinde mutabık kalmıştır:',
            ],
            bullets: [
              {
                lead: 'Kamu Desteği Gecikmeleri:',
                text: `Devlet tarafından sağlanan hibe veya kentsel dönüşüm kredilerinin idari sebeplerle ${config.paymentGraceDays} günü aşan gecikmesi durumunda, inşaatın aksamaması için ilgili ödeme sorumluluğu geçici olarak Arsa Sahiplerince öz kaynaklardan karşılanır.`,
              },
              {
                lead: 'İş Durdurma Yetkisi:',
                text: `Hakediş veya taksit ödemelerinin toplamda ${config.workStopDays} takvim gününü aşacak şekilde aksaması halinde Yüklenici inşaatı geçici olarak durdurma hakkına sahiptir; durdurma süresi teslim süresine ilave edilir.`,
              },
              {
                lead: 'Peşinat Kullanımı:',
                text: 'Alınan peşinatlar şantiye mobilizasyonu ile demir-beton gibi temel imalat kalemlerinin ön alımı ve fiyat sabitlemesi amacıyla kullanılır.',
              },
            ],
          },
        ]
      : []),

    // BÖLÜM III
    {
      id: 'evacuation',
      sectionId: 'bolum_3',
      sectionTitle: 'BÖLÜM III: SÜRE, GECİKME TAZMİNATI, MÜCBİR SEBEPLER VE İŞ GÜVENLİĞİ',
      title: 'BİNANIN TAHLİYESİ VE DEMİRBAŞLAR',
      required: false,
      paragraphs: [
        `İş Sahibi / Kat Malikleri veya kiracıları, yıkım ruhsatı veya tahliye bildiriminin tebliğini müteakip en geç ${config.evacuationDays} takvim günü içerisinde taşınmazı boş ve borçsuz olarak Yüklenici'ye teslim edecektir. Binada bırakılan sökülebilir hurda/demirbaş malzemeler yıkım sözleşmesi kapsamında değerlendirilir. Kat Malikleri'nin taşınmazı süresinde tahliye etmemesi veya ödeme takvimini aksatması halinde iş programı durur ve geçen süre ${results.finalMonths} aylık teslim süresine doğrudan ilave edilir.`,
      ],
    },
    {
      id: 'delivery_and_penalty',
      sectionId: 'bolum_3',
      sectionTitle: 'BÖLÜM III: SÜRE, GECİKME TAZMİNATI, MÜCBİR SEBEPLER VE İŞ GÜVENLİĞİ',
      title: 'İNŞAAT TESLİM SÜRESİ VE GECİKME TAZMİNATI (CEZAİ ŞART)',
      required: true,
      paragraphs: [
        `İnşaatın teslim süresi; eski binanın tamamen tahliye edilmesi, yıkım ruhsatının düzenlenmesi ve yeni yapı ruhsatının onaylandığı tarihten itibaren ${results.finalMonths} Ay olarak kararlaştırılmıştır. Bu sürenin sonunda Yapı Kullanma İzin Belgesi (İskân) başvurusu eksiksiz olarak yapılır. ${penaltyText} Gecikme tazminatı ve kira yardımı yalnızca mücbir sebep bulunmaksızın Yüklenici kusurundan kaynaklanan gecikmeler için uygulanır; maliklerin tahliye veya ödeme planını geciktirmesi halinde iş programı durur ve geçen süre teslim takvimine eklenir.`,
      ],
    },
    {
      id: 'force_majeure',
      sectionId: 'bolum_3',
      sectionTitle: 'BÖLÜM III: SÜRE, GECİKME TAZMİNATI, MÜCBİR SEBEPLER VE İŞ GÜVENLİĞİ',
      title: 'MÜCBİR SEBEPLER VE SÜRE UZATIMI',
      required: false,
      paragraphs: [
        `Deprem, sel, yangın, salgın, savaş ve genel grev gibi olağanüstü haller ile Yüklenici kusurundan kaynaklanmayan belediye, tapu ve resmî kurum onay/askı/itiraz gecikmeleri, malik tahliye gecikmeleri, imar mevzuatı veya imar planı değişiklikleri ve idari durdurmalar mücbir sebep kabul edilir. Mücbir sebep hallerinde geçen süreler ${results.finalMonths} aylık inşaat teslim süresine kendiliğinden ilave edilir.`,
      ],
    },
    {
      id: 'ohs_sgk',
      sectionId: 'bolum_3',
      sectionTitle: 'BÖLÜM III: SÜRE, GECİKME TAZMİNATI, MÜCBİR SEBEPLER VE İŞ GÜVENLİĞİ',
      title: 'İŞ SAĞLIĞI, GÜVENLİĞİ VE SGK YÜKÜMLÜLÜKLERİ',
      required: false,
      paragraphs: [
        'Yüklenici, 6331 sayılı İş Sağlığı ve Güvenliği Kanunu ile 4857 sayılı İş Kanunu hükümlerine uymak zorundadır. Şantiyede meydana gelebilecek iş kazalarından ve üçüncü şahıslara verilebilecek zararlardan münhasıran Yüklenici sorumludur. Tüm çalışanların SGK primleri ve All-Risk şantiye sigortası Yüklenici tarafından karşılanır.',
      ],
    },

    // BÖLÜM IV
    {
      id: 'warranties',
      sectionId: 'bolum_4',
      sectionTitle: 'BÖLÜM IV: GARANTİ SÜRELERİ (TBK m. 478) VE UYUŞMAZLIKLAR',
      title: 'MEVZUATA UYGUN GARANTİ SÜRELERİ',
      required: false,
      paragraphs: [
        'Yüklenici, anahtar teslim tarihinden itibaren Türk Borçlar Kanunu madde 478 ve ilgili hükümleri uyarınca gizli ayıplar ve taşıyıcı sistem için yasal garanti süreleri boyunca aşağıdaki kapsamda sorumludur:',
      ],
      bullets: [
        {
          lead: 'Ağır Kusur ve Gizli Ayıplar (Taşıyıcı Sistem, Beton, Demir):',
          text: `${config.warrantyStructureYears} Yıl Garanti.`,
        },
        {
          lead: 'Açık Ayıplar, İnce İşçilik ve Su/Isı Yalıtımı:',
          text: `${config.warrantyFinishYears} Yıl Garanti.`,
        },
        {
          lead: 'Mekanik, Elektrik Donanım ve Asansör Cihazları:',
          text: `Üretici garantisi uyarınca ${config.warrantyMechanicalYears} Yıl Garanti.`,
        },
      ],
    },
    {
      id: 'condominium_deed',
      sectionId: 'bolum_4',
      sectionTitle: 'BÖLÜM IV: GARANTİ SÜRELERİ (TBK m. 478) VE UYUŞMAZLIKLAR',
      title: 'KAT İRTİFAKI VE KAT MÜLKİYETİ İŞLEMLERİ',
      required: false,
      paragraphs: [
        'Kat irtifakı kurulması, yapı kullanım izin belgesinin (iskân) alınması ve kat mülkiyetine geçiş işlemleri Yüklenici tarafından takip edilir; ilgili yasal harç ve vergiler yürürlükteki mevzuat ve 6306 muafiyet esasları çerçevesinde karşılanır.',
      ],
    },
    {
      id: 'disputes',
      sectionId: 'bolum_4',
      sectionTitle: 'BÖLÜM IV: GARANTİ SÜRELERİ (TBK m. 478) VE UYUŞMAZLIKLAR',
      title: 'UYUŞMAZLIKLARIN ÇÖZÜMÜ',
      required: true,
      paragraphs: [
        `İşbu Sözleşmeden doğabilecek her türlü uyuşmazlığın çözümünde ${config.authorizedCourt} Mahkemeleri ve İcra Daireleri yetkilidir.`,
      ],
    },
    {
      id: 'zoning_basis_ykb',
      sectionId: 'bolum_4',
      sectionTitle: 'BÖLÜM IV: GARANTİ SÜRELERİ (TBK m. 478) VE UYUŞMAZLIKLAR',
      title: 'YASAL İMAR ESASI VE MÜKTESEP HAK İDDİA EDİLEMEMESİ',
      required: false,
      paragraphs: [
        `${propertyRefLabel} adresindeki (${landAreaLabel}) mevcut yapıdaki ruhsatsız, kaçak, onaylı mimari projeye aykırı eklemeler (kaçak katlar, çekme mesafesi ihlalleri, kapatılmış balkon/teraslar, büyütülmüş dükkân veya bağımsız bölüm alanları vb.) ile 3194 sayılı İmar Kanunu Geçici 16. maddesi kapsamında alınmış olabilecek Yapı Kayıt Belgeleri (YKB), yeniden inşa sürecinde kazanılmış imar hakkı (müktesep hak) teşkil etmez.`,
        `Yeni binanın inşaat alanı (${fmtSqm(results.totalArea)} ön etüt alanı), kat sayısı (${floorStr} / ${floorDetail}), bağımsız bölüm adetleri (${unitDetail}) ve metrekareleri yalnızca ilgili belediye tarafından onaylanacak güncel İmar Durumu Belgesi ve onaylı yeni mimari proje ile kesinleşir. Fiili kullanım veya YKB kaynaklı alanların azalması ya da ortadan kalkması halinde ${ownerListRefText} ilave alan, tazminat, bedel indirimi veya sair bir hak talebinde bulunamaz.`,
      ],
    },
    {
      id: 'past_debts_and_encumbrances',
      sectionId: 'bolum_4',
      sectionTitle: 'BÖLÜM IV: GARANTİ SÜRELERİ (TBK m. 478) VE UYUŞMAZLIKLAR',
      title: 'GEÇMİŞ DÖNEM CEZALARI, VERGİLER VE BELEDİYE ŞERHLERİ',
      required: false,
      paragraphs: [
        `Taşınmazın (${propertyRefLabel}) Yüklenici'ye fiilen teslimine (yıkım ruhsatının düzenlenmesine) kadar doğmuş ve doğacak tüm idari para cezaları (3194 sayılı İmar Kanunu madde 32 ve 42 dahil), encümen yıkım kararı giderleri, emlak ve çevre temizlik vergileri, ecrimisil, gecikme zamları ile tapu/belediye şerh, ipotek, haciz ve kısıtlamalarının terkin giderleri münhasıran ilgili Kat Malikleri'ne aittir. Bu borç ve şerhlerin temizlenmemesinden kaynaklanan gecikmeler ${results.finalMonths} aylık teslim süresine doğrudan ilave edilir.`,
      ],
    },
    {
      id: 'demolition_anomalies',
      sectionId: 'bolum_4',
      sectionTitle: 'BÖLÜM IV: GARANTİ SÜRELERİ (TBK m. 478) VE UYUŞMAZLIKLAR',
      title: 'YIKIM SIRASINDA ORTAYA ÇIKABİLECEK STANDART DIŞI DURUMLAR',
      required: false,
      paragraphs: [
        `Mevcut veya ruhsatsız yapı bölümlerinin yıkımı sırasında onaylı projelerde görülmeyen gizli yapısal kusurlar, komşu parsellere tecavüzler ya da çevre güvenliğini tehdit eden standart dışı imalatlar tespit edilmesi halinde; gerekli ilave iksa, güçlendirme veya resmî izin maliyetleri ile bunlardan doğan süre uzatımları işbu sözleşmenin (${shareOrPriceSummary}) kapsamı dışında olup taraflarca ayrıca değerlendirilerek karara bağlanır.`,
      ],
    },
    {
      id: 'price_adjustment_balance',
      sectionId: 'bolum_4',
      sectionTitle: 'BÖLÜM IV: GARANTİ SÜRELERİ (TBK m. 478) VE UYUŞMAZLIKLAR',
      title: 'FİYAT FARKI VE MALİYET GÜNCELLEMESİ (ADALET DENGESİ)',
      required: false,
      paragraphs: [
        `Sözleşme (Teklif No: ${proposalNumber}) tarihinden sonra resmî TÜİK İnşaat Maliyet Endeksi (İME) veya asgari ücret/işçilik maliyetlerinde öngörülemeyen artışlar meydana gelmesi halinde; yalnızca henüz satın alınmamış ve uygulanmamış kalan imalatlar (bakiye imalatlar) için fiyat farkı, karşılıklı mutabakat ve resmî endeks oranları esas alınarak şeffaf biçimde hesaplanır (${materialSegmentLabel} segment kapsamı korunur).`,
      ],
    },
    {
      id: 'unlicensed_request_ban',
      sectionId: 'bolum_4',
      sectionTitle: 'BÖLÜM IV: GARANTİ SÜRELERİ (TBK m. 478) VE UYUŞMAZLIKLAR',
      title: 'RUHSATA AYKIRI TALEP YASAĞI (TCK m. 184)',
      required: false,
      paragraphs: [
        'İnşaat süresince, iskân öncesinde veya sonrasında Kat Malikleri; onaylı projeye ve yapı ruhsatına aykırı hiçbir imalat talebinde (balkon/teras kapatma, çatı piyesi yükseltme, asansör veya havalandırma şaftlarına müdahale vb.) bulunamaz. Yüklenici, 5237 sayılı Türk Ceza Kanunu madde 184 (İmar Kirliliğine Neden Olma) ve 3194 sayılı İmar Kanunu uyarınca ruhsata aykırı her türlü talebi reddetme hakkına sahiptir. Teslim sonrası maliklerce yapılan mevzuata aykırı değişikliklerin tüm hukuki, idari ve cezai sorumluluğu münhasıran ilgili malike aittir.',
      ],
    },
    {
      id: 'termination_notice',
      sectionId: 'bolum_4',
      sectionTitle: 'BÖLÜM IV: GARANTİ SÜRELERİ (TBK m. 478) VE UYUŞMAZLIKLAR',
      title: 'SÖZLEŞMENİN FESHİ VE İHTAR USULÜ',
      required: false,
      paragraphs: [
        'Taraflardan birinin işbu sözleşmenin esaslı yükümlülüklerini ihlal etmesi halinde, diğer taraf noter kanalıyla 30 (otuz) günlük yazılı ihtarname keşide eder. İhtar süresinin sonunda ihlalin giderilmemesi durumunda ilgili tarafın sözleşmeyi fesih hakkı doğar.',
      ],
    },
    {
      id: 'mandatory_annexes',
      sectionId: 'bolum_4',
      sectionTitle: 'BÖLÜM IV: GARANTİ SÜRELERİ (TBK m. 478) VE UYUŞMAZLIKLAR',
      title: 'SÖZLEŞMENİN ZORUNLU EKLERİ LİSTESİ',
      required: false,
      paragraphs: [
        'Aşağıdaki belgeler işbu Sözleşme\'nin ayrılmaz eki ve bütünleyici parçasıdır:',
      ],
      bullets: [
        {
          lead: 'Ek-A:',
          text: `Güncel İmar Durumu Belgesi ve Eski Onaylı Proje / Durum Tespit Tutanağı (${propertyRefLabel} — ${landAreaLabel}).`,
        },
        {
          lead: 'Ek-B:',
          text: `Teknik Şartname ve Malzeme Listesi (${materialSegmentLabel} malzeme segmenti).`,
        },
        {
          lead: 'Ek-C:',
          text: `Bağımsız Bölüm Paylaşım Krokisi / Hakediş Ödeme Planı (Ek-1: ${unitDetail}; Ödeme/Devir Planı: ${paymentPlanSummaryLabel}).`,
        },
      ],
    },
  ];

  // Append structured custom clauses
  config.customClauses.forEach((clause, idx) => {
    if (!clause.title && !clause.body) return;
    rawArticles.push({
      id: `custom_${clause.id}`,
      sectionId: 'ozel_sartlar',
      sectionTitle: 'BÖLÜM V: İLAVE ÖZEL ŞARTLAR VE HÜKÜMLER',
      title: (clause.title || `ÖZEL ŞART ${idx + 1}`).toLocaleUpperCase('tr-TR'),
      required: false,
      paragraphs: clause.body ? clause.body.split(/\n+/).map((l) => l.trim()).filter(Boolean) : [],
      isCustom: true,
      customClauseId: clause.id,
    });
  });

  // Backward-compatible support for legacy customContractNotes
  const legacyNotes = (params.customContractNotes || '').trim();
  if (legacyNotes) {
    rawArticles.push({
      id: 'legacy_custom_notes',
      sectionId: 'ozel_sartlar',
      sectionTitle: 'BÖLÜM V: İLAVE ÖZEL ŞARTLAR VE HÜKÜMLER',
      title: 'İLAVE ÖZEL NOTLAR VE TAAHHÜTLER',
      required: false,
      paragraphs: legacyNotes.split(/\n+/).map((l) => l.trim()).filter(Boolean),
      isCustom: true,
    });
  }

  // Assign contiguous article numbers for enabled articles
  let counter = 1;
  const allArticles: ContractArticleDefinition[] = rawArticles.map((art) => {
    const enabled = art.required || !disabledSet.has(art.id);
    const articleNumber = enabled ? counter++ : null;
    return {
      ...art,
      enabled,
      articleNumber,
    };
  });

  const sectionOrder: Array<{
    id: 'bolum_1' | 'bolum_2' | 'bolum_3' | 'bolum_4' | 'ozel_sartlar';
    title: string;
    printLabel: string;
  }> = [
    {
      id: 'bolum_1',
      title: 'BÖLÜM I: TARAFLAR VE PROJE TANIMI',
      printLabel: 'Bölüm I: Taraflar ve Proje Tanımı',
    },
    {
      id: 'bolum_2',
      title: section2Title,
      printLabel: isContractorShare
        ? 'Bölüm II: Kat Karşılığı Mali Hükümler ve Tapu Devri'
        : 'Bölüm II: Mali Hükümler ve Ödeme Planı',
    },
    {
      id: 'bolum_3',
      title: 'BÖLÜM III: SÜRE, GECİKME TAZMİNATI, MÜCBİR SEBEPLER VE İŞ GÜVENLİĞİ',
      printLabel: 'Bölüm III: Süre, Cezai Şart ve İş Güvenliği',
    },
    {
      id: 'bolum_4',
      title: 'BÖLÜM IV: GARANTİ SÜRELERİ (TBK m. 478) VE UYUŞMAZLIKLAR',
      printLabel: 'Bölüm IV: Garanti Süreleri ve Uyuşmazlıklar',
    },
    {
      id: 'ozel_sartlar',
      title: 'BÖLÜM V: İLAVE ÖZEL ŞARTLAR VE HÜKÜMLER',
      printLabel: 'Bölüm V: İlave Özel Maddeler',
    },
  ];

  const sections = sectionOrder
    .map((sec) => ({
      ...sec,
      articles: allArticles.filter((a) => a.sectionId === sec.id && a.enabled),
    }))
    .filter((sec) => sec.articles.length > 0);

  // Ek-1 satırları hiçbir zaman kayıtlı kopyadan okunmaz; her seferinde kaynak veriden
  // (benzersiz bölüm id'si + m² ağırlıklı 1000 payda hesabı + sözleşme TC/telefon doğrulaması) üretilir.
  const ek1Built = buildEk1AnnexRows(params, results);
  const annexRows: ContractAnnexRow[] = ek1Built.rows;

  const consolidatedOwners: ContractConsolidatedOwnerRow[] = (results.ownerConsolidatedSummaries || [])
    .filter((cs) => cs.assignedFlatIds.length > 1)
    .map((cs) => ({
      ownerName: cs.ownerName,
      assignedFlatLabels: cs.assignedFlatIds.map((id) => `No ${id}`).join(', '),
      totalArea: cs.totalGrossArea,
      totalGrant: cs.usedGrantTotal,
      totalCredit: cs.usedCreditTotal,
      totalNetDebt: cs.totalNetRemainingDebt,
    }));

  return {
    contractTitle,
    proposalNumber,
    documentNumber,
    issueDate,
    company: {
      name: compName,
      legalName: compLegal,
      showLegal: opts.showLegalName !== false,
      address: compAddress,
      showAddress: opts.showAddress !== false,
      taxInfo: compTax,
      showTax: opts.showTaxInfo !== false,
      chamberNo: compChamber,
      website: compWeb,
      showWebsite: opts.showWebsite !== false,
      bankName: companyProfile?.bankName || '',
      iban: companyProfile?.iban || '',
      showBank: opts.showBankInfo !== false,
      logoSrc: companyProfile?.logoBase64 || '',
      showLogo: opts.showLogo !== false,
      stampSrc: companyProfile?.stampBase64 || companyProfile?.stampUrl || '',
      showStamp: opts.showStamp !== false,
      firstAuth,
      secondAuth,
    },
    config,
    allArticles,
    sections,
    annexRows,
    ek1Meta: {
      totalLandShareNumerator: ek1Built.totalLandShareNumerator,
      landShareDenominator: ek1Built.landShareDenominator,
      shopLandShareCoefficient: ek1Built.shopLandShareCoefficient,
      hasCommercialUnit: ek1Built.hasCommercialUnit,
    },
    contactValidation: ek1Built.contactValidation,
    consolidatedOwners,
    isContractorShare,
    paymentPlanSummaryLabel,
  };
}

export function renderContractDocumentHtml(model: ContractDocumentModel): string {
  const { company, sections, annexRows, consolidatedOwners } = model;
  const footerBrand = escapeCssString(
    `${company.name}${company.showWebsite && company.website ? ` • ${company.website}` : ''} — Yapım Sözleşmesi`
  );

  const sectionsHtml = sections
    .map((sec) => {
      const articlesHtml = sec.articles
        .map((art) => {
          const isLongArticle = art.paragraphs.length + (art.bullets?.length || 0) > 6;
          const paragraphsHtml = art.paragraphs
            .map(
              (p) =>
                `<p class="pdf-atomic" style="margin:4px 0 6px 0;break-inside:avoid;page-break-inside:avoid;">${escapeHtml(p)}</p>`
            )
            .join('');
          const bulletsHtml =
            art.bullets && art.bullets.length > 0
              ? `<ul style="margin:4px 0 8px 0;padding-left:18px;">${art.bullets
                  .map(
                    (b) =>
                      `<li class="pdf-atomic" style="margin-bottom:3px;break-inside:avoid;page-break-inside:avoid;">${
                        b.lead ? `<strong>${escapeHtml(b.lead)}</strong> ` : ''
                      }${escapeHtml(b.text)}</li>`
                  )
                  .join('')}</ul>`
              : '';
          return `
            <div class="${isLongArticle ? '' : 'avoid-break'}" style="margin-bottom:8px;">
              <h4 style="color:#0f172a;margin:8px 0 3px 0;font-size:10.5px;font-weight:700;break-after:avoid;page-break-after:avoid;">MADDE ${art.articleNumber}: ${escapeHtml(art.title)}</h4>
              ${paragraphsHtml}
              ${bulletsHtml}
            </div>`;
        })
        .join('');

      return `
        <div data-print-section="${escapeHtml(sec.id)}" data-print-label="${escapeHtml(sec.printLabel)}" style="margin-bottom:12px;">
          <h3 style="color:#0f172a;border-bottom:1.5px solid #0f172a;padding-bottom:3px;margin:14px 0 8px 0;font-size:11px;text-transform:uppercase;letter-spacing:0.02em;break-after:avoid;page-break-after:avoid;">${escapeHtml(sec.title)}</h3>
          ${articlesHtml}
        </div>`;
    })
    .join('');

  const annexRowsHtml = annexRows
    .map((row) => {
      const debtCell = row.isContractorShare
        ? `<span style="color:#047857;font-weight:700;">Müteahhit Uhdesinde</span>`
        : row.isFreeDelivery
        ? `<span style="color:#047857;font-weight:700;">0 TL</span><div style="font-size:7.5px;color:#059669;">(Bedelsiz Teslim)</div>`
        : `<span style="font-weight:700;color:#0f172a;white-space:nowrap;">${escapeHtml(fmtTL(row.netRemainingDebt))}</span>`;

      const deductionCell = `${
        row.totalDeductions > 0 ? `-${escapeHtml(fmtTL(row.totalDeductions))}` : '0 TL'
      }${
        row.grantBlockedByOwnerLimit
          ? `<div style="font-size:7.5px;color:#b45309;">6306 Tek Hibe: No ${row.grantUsedOnFlatId}'de</div>`
          : ''
      }`;

      return `
        <tr>
          <td style="padding:4px 5px;border:1px solid #cbd5e1;font-weight:600;color:#0f172a;">
            ${escapeHtml(row.unitTitle)}
            <div style="font-size:7.5px;color:#64748b;font-weight:400;">${escapeHtml(row.floorText)}</div>
          </td>
          <td style="padding:4px 5px;border:1px solid #cbd5e1;">${escapeHtml(row.ownerName)}</td>
          <td style="padding:4px 5px;border:1px solid #cbd5e1;font-family:monospace;font-size:8px;">
            <div>${escapeHtml(row.ownerTc)}</div>
            <div style="font-size:7.5px;color:#64748b;">${escapeHtml(row.ownerPhone)}</div>
          </td>
          <td style="padding:4px 5px;border:1px solid #cbd5e1;font-size:8px;color:#334155;">
            ${escapeHtml(row.unitTypeLabel)}
            ${row.multiFloorLabel ? `<div style="font-size:7.5px;color:#4338ca;font-weight:600;">${escapeHtml(row.multiFloorLabel)}</div>` : ''}
          </td>
          <td style="padding:4px 4px;border:1px solid #cbd5e1;font-family:monospace;text-align:center;font-size:8px;">${escapeHtml(row.landShareStr)}</td>
          <td style="padding:4px 5px;border:1px solid #cbd5e1;font-family:monospace;text-align:right;white-space:nowrap;">${row.area} m²</td>
          <td style="padding:4px 5px;border:1px solid #cbd5e1;font-family:monospace;text-align:right;white-space:nowrap;">${escapeHtml(fmtTL(row.grossPay))}</td>
          <td style="padding:4px 5px;border:1px solid #cbd5e1;font-family:monospace;text-align:right;color:#047857;">${deductionCell}</td>
          <td style="padding:4px 5px;border:1px solid #cbd5e1;font-family:monospace;text-align:right;">${debtCell}</td>
          <td style="padding:4px 4px;border:1px solid #cbd5e1;text-align:center;color:#94a3b8;font-size:8px;">..........</td>
        </tr>`;
    })
    .join('');

  const totalAnnexArea = Math.round(annexRows.reduce((s, r) => s + (r.area || 0), 0) * 100) / 100;
  const annexFooterHtml =
    annexRows.length > 0
      ? `<tfoot>
          <tr style="background:#f8fafc;font-weight:700;">
            <td colspan="4" style="padding:5px;border:1px solid #cbd5e1;color:#0f172a;">
              TOPLAM (${annexRows.length} Bağımsız Bölüm)${
                model.ek1Meta.hasCommercialUnit && model.ek1Meta.shopLandShareCoefficient !== 1
                  ? ` · Dükkân Katsayısı: ${model.ek1Meta.shopLandShareCoefficient.toFixed(2)}x`
                  : ''
              }
            </td>
            <td style="padding:5px 4px;border:1px solid #cbd5e1;font-family:monospace;text-align:center;color:#0f172a;">
              ${model.ek1Meta.totalLandShareNumerator}/${model.ek1Meta.landShareDenominator}
            </td>
            <td style="padding:5px;border:1px solid #cbd5e1;font-family:monospace;text-align:right;white-space:nowrap;color:#0f172a;">
              ${totalAnnexArea} m²
            </td>
            <td colspan="4" style="padding:5px;border:1px solid #cbd5e1;"></td>
          </tr>
        </tfoot>`
      : '';

  const consolidatedHtml =
    consolidatedOwners.length > 0
      ? `
        <div data-print-section="konsolide_ozet" data-print-label="Ek-1B: Çoklu Bölüm Malik Konsolide Özeti" style="margin-top:12px;">
          <h4 style="color:#0f172a;margin:0 0 6px 0;font-size:10px;font-weight:700;text-transform:uppercase;break-after:avoid;page-break-after:avoid;">Malik Bazlı Konsolide Özet (6306 Tek Hibe Kuralı)</h4>
          <table>
            <thead>
              <tr>
                <th>Arsa Maliki</th>
                <th>Tahsisli Bölümler</th>
                <th style="text-align:right;">Toplam Brüt Alan</th>
                <th style="text-align:right;">6306 Tek Hibe</th>
                <th style="text-align:right;">Toplam Kredi</th>
                <th style="text-align:right;">Konsolide Net Borç</th>
              </tr>
            </thead>
            <tbody>
              ${consolidatedOwners
                .map(
                  (co) => `
                  <tr>
                    <td style="padding:4px 6px;border:1px solid #cbd5e1;font-weight:600;">${escapeHtml(co.ownerName)}</td>
                    <td style="padding:4px 6px;border:1px solid #cbd5e1;font-family:monospace;">${escapeHtml(co.assignedFlatLabels)}</td>
                    <td style="padding:4px 6px;border:1px solid #cbd5e1;font-family:monospace;text-align:right;white-space:nowrap;">${co.totalArea} m²</td>
                    <td style="padding:4px 6px;border:1px solid #cbd5e1;font-family:monospace;text-align:right;color:#047857;white-space:nowrap;">${escapeHtml(fmtTL(co.totalGrant))}</td>
                    <td style="padding:4px 6px;border:1px solid #cbd5e1;font-family:monospace;text-align:right;color:#0369a1;white-space:nowrap;">${escapeHtml(fmtTL(co.totalCredit))}</td>
                    <td style="padding:4px 6px;border:1px solid #cbd5e1;font-family:monospace;text-align:right;font-weight:700;white-space:nowrap;">${escapeHtml(fmtTL(co.totalNetDebt))}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`
      : '';

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="pdf-footer-disclaimer" content="${escapeHtml(CONTRACT_DRAFT_FOOTER_NOTE)}">
  <title>${escapeHtml(model.contractTitle)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 12mm 16mm 12mm;
      @bottom-right {
        content: "Sayfa " counter(page) " / " counter(pages);
        font-size: 8.5px;
        color: #64748b;
        font-weight: 600;
        font-family: sans-serif;
      }
      @bottom-left {
        content: "${footerBrand}";
        font-size: 8.5px;
        color: #64748b;
        font-family: sans-serif;
      }
    }
    * { box-sizing: border-box; }
    html { background: #ffffff; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 14mm 12mm 16mm 12mm;
      color: #0f172a;
      width: 100%;
      max-width: 210mm;
      margin: 0 auto;
      line-height: 1.5;
      font-size: 10px;
      background: #ffffff;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    @media print {
      body {
        padding: 0 !important;
        margin: 0 !important;
        max-width: 100% !important;
      }
    }
    h2, h3, h4 { break-after: avoid !important; page-break-after: avoid !important; }
    table:not(.doc-page-layout) { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 8.5px; table-layout: fixed; }
    table:not(.doc-page-layout) th, table:not(.doc-page-layout) td { overflow-wrap: anywhere; word-break: break-word; }
    table:not(.doc-page-layout) th { background: #0f172a; color: #ffffff; padding: 5px 5px; border: 1px solid #cbd5e1; text-align: left; font-weight: 600; font-size: 8px; }
    tr:not(.doc-layout-row) { break-inside: avoid !important; page-break-inside: avoid !important; }
    thead { display: table-header-group; }
    tfoot { display: table-footer-group; }
    table.doc-page-layout { width: 100%; border-collapse: collapse; margin: 0; padding: 0; border: 0; table-layout: auto; font-size: inherit; break-inside: auto !important; page-break-inside: auto !important; }
    table.doc-page-layout > thead.doc-running-head { display: table-header-group !important; }
    table.doc-page-layout > tfoot.doc-running-foot { display: table-footer-group !important; }
    table.doc-page-layout > thead.doc-running-head > tr.doc-layout-row,
    table.doc-page-layout > tfoot.doc-running-foot > tr.doc-layout-row,
    table.doc-page-layout > tbody > tr.doc-layout-row { break-inside: auto !important; page-break-inside: auto !important; }
    table.doc-page-layout > thead.doc-running-head > tr.doc-layout-row > td.doc-running-head-cell,
    table.doc-page-layout > tfoot.doc-running-foot > tr.doc-layout-row > td.doc-running-foot-cell,
    table.doc-page-layout > tbody > tr.doc-layout-row > td.doc-body-cell { padding: 0; border: 0; vertical-align: top; }
    .avoid-break, .pdf-atomic { page-break-inside: avoid !important; break-inside: avoid !important; }
    .no-print { display: none !important; }
  </style>
</head>
<body>
  <table class="doc-page-layout">
    <thead class="doc-running-head">
      <tr class="doc-layout-row">
        <td class="doc-running-head-cell">
          <div data-print-section="header" data-print-label="Firma Anteti ve Sözleşme Başlığı" data-print-required="true" data-repeating-header="true" class="avoid-break" style="display:flex;align-items:center;justify-content:space-between;gap:14px;border-bottom:2px solid #0f172a;padding-bottom:9px;margin-bottom:12px;">
            <div style="display:flex;align-items:center;gap:11px;min-width:0;">
              ${company.showLogo && company.logoSrc ? `<img src="${escapeHtml(company.logoSrc)}" alt="${escapeHtml(company.name)}" style="max-height:44px;max-width:120px;object-fit:contain;flex-shrink:0;" />` : ''}
              <div style="min-width:0;">
                <h2 style="margin:0;color:#0f172a;text-align:left;font-size:12px;font-weight:700;letter-spacing:0.01em;line-height:1.25;">${escapeHtml(model.contractTitle)}</h2>
                <p style="margin:3px 0 0 0;font-size:8.5px;color:#475569;font-family:monospace;">
                  Tarih: ${escapeHtml(model.issueDate)} · Teklif No: ${escapeHtml(model.proposalNumber)} · Belge No: ${escapeHtml(model.documentNumber)}
                </p>
              </div>
            </div>
            <div style="text-align:right;font-size:8px;color:#475569;line-height:1.35;flex-shrink:0;max-width:210px;">
              <div style="font-weight:700;color:#0f172a;font-size:9px;">${escapeHtml(company.name)}</div>
              ${company.showLegal ? `<div style="color:#334155;">${escapeHtml(company.legalName)}</div>` : ''}
              ${company.showWebsite && company.website ? `<div style="color:#4338ca;">${escapeHtml(company.website)}</div>` : ''}
            </div>
          </div>
        </td>
      </tr>
    </thead>
    <tbody>
      <tr class="doc-layout-row">
        <td class="doc-body-cell">

  ${sectionsHtml}

  <div data-print-section="ek1_tablo" data-print-label="Ek-1: Hak Sahipleri ve Bağımsız Bölüm Dağılımı" style="margin-top:14px;">
    <h3 style="color:#0f172a;border-bottom:1.5px solid #0f172a;padding-bottom:3px;margin:14px 0 8px 0;font-size:11px;text-transform:uppercase;break-after:avoid;page-break-after:avoid;">EK-1: HAK SAHİPLERİ VE BAĞIMSIZ BÖLÜM DAĞILIM LİSTESİ</h3>
    <table>
      <colgroup>
        <col style="width:12%;" />
        <col style="width:13%;" />
        <col style="width:9.5%;" />
        <col style="width:10.5%;" />
        <col style="width:7%;" />
        <col style="width:7%;" />
        <col style="width:11%;" />
        <col style="width:11%;" />
        <col style="width:12%;" />
        <col style="width:7%;" />
      </colgroup>
      <thead>
        <tr>
          <th>Bağımsız Bölüm &amp; Kat</th>
          <th>Hak Sahibi</th>
          <th>T.C. Kimlik / Tel</th>
          <th>Nitelik</th>
          <th style="text-align:center;">Arsa Payı</th>
          <th style="text-align:right;">Brüt Alan</th>
          <th style="text-align:right;">İmalat Bedeli</th>
          <th style="text-align:right;">Peşinat / Mahsup</th>
          <th style="text-align:right;">Net Kalan Borç</th>
          <th style="text-align:center;">İmza</th>
        </tr>
      </thead>
      <tbody>${annexRowsHtml}</tbody>
      ${annexFooterHtml}
    </table>
  </div>

  ${consolidatedHtml}

  <div data-print-section="signatures" data-print-label="Taraf İmzaları ve Firma Kaşesi" class="avoid-break" style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:24px;border-top:2px solid #0f172a;padding-top:14px;font-size:10.5px;">
    <div style="text-align:center;border-right:1px dashed #cbd5e1;padding-right:16px;">
      <p style="font-weight:700;margin:0 0 28px 0;color:#0f172a;">ARSA SAHİPLERİ / KAT MALİKLERİ</p>
      <div style="height:32px;border-bottom:1px solid #94a3b8;margin:0 20px 6px 20px;"></div>
      <p style="color:#64748b;font-size:9px;margin:0;">Tarih: ${escapeHtml(model.issueDate)}</p>
    </div>
    <div style="text-align:center;padding-left:16px;position:relative;">
      <p style="font-weight:700;margin:0 0 4px 0;color:#0f172a;">YÜKLENİCİ FİRMA KAŞE / İMZA</p>
      <p style="font-size:9px;color:#475569;margin:0 0 8px 0;">${escapeHtml(company.showLegal ? company.legalName : company.name)}</p>
      <div style="display:flex;justify-content:center;gap:16px;align-items:center;min-height:48px;position:relative;">
        ${company.showStamp && company.stampSrc ? `<img src="${escapeHtml(company.stampSrc)}" alt="Kaşe/İmza" style="max-height:48px;object-fit:contain;position:absolute;z-index:2;opacity:0.88;" />` : ''}
        ${
          company.firstAuth
            ? `<div style="position:relative;z-index:1;">
                <p style="font-weight:700;color:#0f172a;font-size:10.5px;margin:0;">${escapeHtml(company.firstAuth.name)}</p>
                <p style="font-size:9px;color:#4338ca;margin:0;">${escapeHtml(company.firstAuth.title)}</p>
                ${company.firstAuth.chamber ? `<p style="font-size:8.5px;color:#64748b;margin:0;font-family:monospace;">${escapeHtml(company.firstAuth.chamber)}</p>` : ''}
              </div>`
            : ''
        }
        ${
          company.secondAuth
            ? `<div style="position:relative;z-index:1;border-left:1px solid #e2e8f0;padding-left:12px;">
                <p style="font-weight:700;color:#0f172a;font-size:10.5px;margin:0;">${escapeHtml(company.secondAuth.name)}</p>
                <p style="font-size:9px;color:#047857;margin:0;">${escapeHtml(company.secondAuth.title)}</p>
                ${company.secondAuth.chamber ? `<p style="font-size:8.5px;color:#64748b;margin:0;font-family:monospace;">${escapeHtml(company.secondAuth.chamber)}</p>` : ''}
              </div>`
            : ''
        }
      </div>
    </div>
  </div>
        </td>
      </tr>
    </tbody>
    <tfoot class="doc-running-foot">
      <tr class="doc-layout-row">
        <td class="doc-running-foot-cell">
          <div style="margin-top:8px;padding-top:4px;border-top:1px solid #cbd5e1;font-size:7.5px;color:#64748b;text-align:center;font-style:italic;line-height:1.3;">
            ${escapeHtml(CONTRACT_DRAFT_FOOTER_NOTE)}
          </div>
        </td>
      </tr>
    </tfoot>
  </table>
</body>
</html>`;
}

export function buildContractPlainText(model: ContractDocumentModel): string {
  const lines: string[] = [
    model.contractTitle,
    `Tarih: ${model.issueDate} | Teklif No: ${model.proposalNumber} | Belge No: ${model.documentNumber}`,
    '',
  ];

  model.sections.forEach((sec) => {
    lines.push(sec.title);
    lines.push('-'.repeat(sec.title.length));
    sec.articles.forEach((art) => {
      lines.push(`MADDE ${art.articleNumber}: ${art.title}`);
      art.paragraphs.forEach((p) => lines.push(p));
      if (art.bullets) {
        art.bullets.forEach((b) => {
          lines.push(`  - ${b.lead ? `${b.lead} ` : ''}${b.text}`);
        });
      }
      lines.push('');
    });
  });

  lines.push('EK-1: HAK SAHİPLERİ VE BAĞIMSIZ BÖLÜM DAĞILIM LİSTESİ');
  model.annexRows.forEach((row) => {
    const status = row.isContractorShare
      ? 'Müteahhit Uhdesinde'
      : row.isFreeDelivery
      ? '0 TL (Bedelsiz Teslim)'
      : fmtTL(row.netRemainingDebt);
    lines.push(
      `  • ${row.unitTitle} (${row.floorText}) | ${row.ownerName} (TC: ${row.ownerTc} / Tel: ${row.ownerPhone}) | Arsa Payı: ${row.landShareStr} | ${row.area} m² | Bedel: ${fmtTL(row.grossPay)} | Kalan: ${status}`
    );
  });
  if (model.annexRows.length > 0) {
    lines.push(
      `  TOPLAM ARSA PAYI: ${model.ek1Meta.totalLandShareNumerator}/${model.ek1Meta.landShareDenominator}`
    );
  }

  lines.push('');
  lines.push(CONTRACT_DRAFT_FOOTER_NOTE);

  return lines.join('\n');
}
