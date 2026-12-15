import { BuildingModelParams, ExistingBuilding, ProjectParams } from '../types';
import { calculateBuildingMetrics, DEFAULT_BUILDING_PARAMS } from './buildingModelUtils';
import { calculateUnitAreaBreakdown } from './calculatorEngine';

export type AuditSectionStatus = 'PASS' | 'WARN' | 'INFO';

export interface ZoningAuditItem {
  label: string;
  val: string;
}

export interface ZoningAuditSection {
  id: string;
  number: number;
  title: string;
  status: AuditSectionStatus;
  badgeLabel: string;
  summary: string;
  content: ZoningAuditItem[];
}

export interface IstanbulContextFlags {
  isFatihDistrict: boolean;
  isEminonuExcludedZone: boolean;
  isBosphorusZone: boolean;
  isNarrowParcel: boolean;
  isKentselTransformation: boolean;
  hasIndependentAttic: boolean;
  maxExistingFloors: number;
}

export interface ZoningAuditReport {
  score: number;
  passCount: number;
  warnCount: number;
  infoCount: number;
  sections: ZoningAuditSection[];
  istanbulContext: IstanbulContextFlags;
}

const FATIH_KEYWORDS = [
  'fatih',
  'tarihi yarımada',
  'tarihi yarimada',
  'balat',
  'fener',
  'kadırga',
  'kadirga',
  'aksaray',
  'çapa',
  'capa',
  'fındıkzade',
  'findikzade',
  'şehremini',
  'sehremini',
  'kocamustafapaşa',
  'kocamustafapasa',
  'karagümrük',
  'karagumruk',
  'cerrahpaşa',
  'cerrahpasa',
  'haseki',
  'mevlanakapı',
  'mevlanakapi',
  'silivrikapı',
  'silivrikapi',
  'yedikule',
  'samatya',
  'topkapı',
  'topkapi',
  'yavuz selim',
  'süleymaniye',
  'suleymaniye',
];

const EMINONU_EXCLUDED_KEYWORDS = [
  'eminönü',
  'eminonu',
  'sultanahmet',
  'sirkeci',
  'laleli',
  'beyazıt',
  'beyazit',
  'cankurtaran',
  'kapalıçarşı',
  'kapalicarsi',
  'kara surları',
  'kara surlari',
  'dünya mirası',
  'dunya mirasi',
];

const BOSPHORUS_KEYWORDS = [
  'boğaziçi',
  'bogazici',
  'bebek',
  'arnavutköy',
  'arnavutkoy',
  'ortaköy',
  'ortakoy',
  'kuruçeşme',
  'kurucesme',
  'emirgan',
  'istinye',
  'yeniköy',
  'yenikoy',
  'tarabya',
  'kanlıca',
  'kanlica',
  'anadolu hisarı',
  'anadolu hisari',
  'rumeli hisarı',
  'rumeli hisari',
  'kandilli',
  'çengelköy',
  'cengelkoy',
  'kuzguncuk',
  'beylerbeyi',
  'vaniköy',
  'vanikoy',
];

function normalizeTr(text: string): string {
  return text.toLocaleLowerCase('tr-TR').trim();
}

function hasAnyKeyword(normalizedText: string, keywords: readonly string[]): boolean {
  if (!normalizedText) return false;
  return keywords.some((kw) => normalizedText.includes(kw));
}

export function evaluateZoningAudit(
  params: ProjectParams | BuildingModelParams
): ZoningAuditReport {
  const fullModelParams: BuildingModelParams = {
    ...DEFAULT_BUILDING_PARAMS,
    ...params,
  };
  const metrics = calculateBuildingMetrics(fullModelParams);

  const projectParams = params as Partial<ProjectParams>;
  const normalizedAddress = normalizeTr(projectParams.projectAddress || '');
  const existingBuildings: ExistingBuilding[] = Array.isArray(projectParams.existingBuildings)
    ? projectParams.existingBuildings
    : [];
  const maxExistingFloors = existingBuildings.reduce(
    (max, b) => Math.max(max, b.floorCount || 0),
    0
  );

  const flatsPerFloor = params.flatsPerFloor || 2;
  const residentialFlats = Array.isArray(projectParams.flats)
    ? projectParams.flats.filter(
        (f) => f && f.flatType !== 'shop' && f.flatType !== 'basement_shop' && (f.area || 0) > 0
      )
    : [];
  const netFlatArea =
    residentialFlats.length > 0
      ? Math.round(
          (residentialFlats.reduce(
            (sum, f) =>
              sum +
              calculateUnitAreaBreakdown({
                area: f.area,
                flatType: f.flatType,
                floorNumber: f.floorNumber,
                balconyDepth: params.balconyDepth,
              }).netArea,
            0
          ) /
            residentialFlats.length) *
            100
        ) / 100
      : metrics.flatNetArea;
  const totalFlats =
    Array.isArray(projectParams.flats) && projectParams.flats.length > 0
      ? projectParams.flats.length
      : metrics.totalFlats;
  const totalFloors = params.floorCount || 0;
  const totalGrossArea = metrics.totalGrossArea;
  const landArea = projectParams.landArea || 0;
  const baseArea = metrics.footprintArea > 0 ? metrics.footprintArea : params.baseBuildArea || 0;
  const elevatorCount = params.elevatorCount ?? 1;
  const basementCount = params.basementCount ?? 0;

  const isEminonuExcludedZone = hasAnyKeyword(normalizedAddress, EMINONU_EXCLUDED_KEYWORDS);
  const isFatihDistrict =
    isEminonuExcludedZone || hasAnyKeyword(normalizedAddress, FATIH_KEYWORDS);
  const isBosphorusZone = hasAnyKeyword(normalizedAddress, BOSPHORUS_KEYWORDS);
  const isNarrowParcel = landArea > 0 && landArea <= 500;
  const isKentselTransformation =
    !projectParams.projectModel ||
    projectParams.projectModel === 'urbanTransformation' ||
    projectParams.projectType === 'kentsel' ||
    projectParams.projectType === 'kentsel_imar';

  const isDuplex = params.roofType === 'duplex';
  const isMansard = params.roofType === 'mansard';
  const hasIndependentAttic =
    isMansard ||
    projectParams.roofAtticType === 'independent';

  // 1. Daire Tipleri ve Asgari Net m² Sınırları (WorkbenchLiveSummary ile birebir uyumlu)
  let minNetRequired = 55;
  let flatTypeLabel = '2+1 Standart Daire';
  if (flatsPerFloor === 1) {
    minNetRequired = 55;
    flatTypeLabel = 'Tek Daireli Kat (Geniş Konut)';
  } else if (flatsPerFloor === 2) {
    if (params.roomType === '3+1') {
      minNetRequired = 78;
      flatTypeLabel = '2 Daireli Kat (3+1 Tip)';
    } else {
      minNetRequired = 65;
      flatTypeLabel = '2 Daireli Kat (2+1 Tip)';
    }
  } else if (flatsPerFloor >= 3 && flatsPerFloor <= 4) {
    if (params.roomType === '1+1') {
      minNetRequired = 35;
      flatTypeLabel = '3-4 Daireli Kat (1+1 Tip)';
    } else {
      minNetRequired = 60;
      flatTypeLabel = '3-4 Daireli Kat (2+1 Tip)';
    }
  } else if (flatsPerFloor >= 5) {
    minNetRequired = 28;
    flatTypeLabel = '5+ Daireli Kat (1+0 / 1+1 Stüdyo Tip)';
  }
  const passArea = netFlatArea <= 0 ? false : netFlatArea >= minNetRequired;

  // 2. Asansör ve Engelli Erişimi Denetimi (Gerçek elevatorCount kontrolü)
  let requiredElevators = 0;
  let elevatorRequirementLabel = 'İsteğe Bağlı';
  let elevatorDetail = '3 katın altındaki binalarda asansör yasal zorunluluk değildir.';

  if (totalFloors >= 10 || totalFlats > 20) {
    requiredElevators = 2;
    elevatorRequirementLabel = 'Çift Asansör Zorunlu (TS EN 81-70 Sedye Uyumlu)';
    elevatorDetail =
      '10+ kat veya 20+ bağımsız bölüm içeren yapılarda en az 2 asansör zorunludur; en az biri 90 cm kapı genişlikli sedye/engelli asansörü olmalıdır.';
  } else if (totalFloors >= 4) {
    requiredElevators = 1;
    elevatorRequirementLabel = 'En Az 1 Faal Asansör Zorunlu';
    elevatorDetail =
      '4 ve üzeri katlı yapılarda en az 1 faal yolcu asansörü tesis edilmesi zorunludur.';
  } else if (totalFloors === 3) {
    requiredElevators = 0;
    elevatorRequirementLabel = 'Asansör Boşluğu Bırakılması Zorunlu';
    elevatorDetail =
      '3 katlı yapılarda faal olmasa da mimari projede asansör boşluğu ayrılmalıdır.';
  }

  const passElevator = elevatorCount >= requiredElevators;

  // 3. Bodrum Katlar, İskan ve Sığınak Denetimi (Gerçek basementCount kontrolü)
  const isShelterMandatory = totalFlats >= 12 || totalGrossArea >= 1500;
  const passShelter = !isShelterMandatory || basementCount > 0;
  const shelterStatus = !isShelterMandatory
    ? 'Metrekare / Bölüm Sınırı Altında'
    : basementCount > 0
    ? 'Zorunlu — Bodrum Kat Tanımlı (NBC Filtre & Havalandırma)'
    : 'EKSİK: 12+ bölüm veya 1500+ m² yapıda bodrum/sığınak tanımlanmadı';

  // 4. Çatı Piyesi & 2025/2026 İBB Bağımsız Bölüm Plan Notu Yargı İptali Kontrolü
  let roofStatus: AuditSectionStatus = 'PASS';
  let roofSummary = 'Standart Kırma / Teras Çatı — Çatı piyesi riski yok';
  if (hasIndependentAttic) {
    roofStatus = 'WARN';
    roofSummary =
      'DİKKAT: Çatı arası bağımsız bölüm planlanmış (İBB 2025 çatı plan notu Şubat 2026 yargı kararıyla iptal edildi)';
  } else if (isDuplex) {
    roofSummary =
      'Çatı Dubleksi (Son katla birleşik piyes — maks. %25 alan, %45 eğim, 5.00 m mahya sınırı)';
  }

  // 5. İstanbul Fatih / Tarihi Yarımada — I-43 Plan Notu Analizi
  let i43Status: AuditSectionStatus = 'INFO';
  let i43Badge = 'REFERANS';
  let i43Summary =
    'Mülga Fatih 3. Derece Koruma Bölgelerinde müktesep hak koruma hükmü (İptal edilen I-42 yerine)';

  const fatihExceedsI43FloorMargin =
    isFatihDistrict && maxExistingFloors > 0 && totalFloors > maxExistingFloors + 2;

  if (isEminonuExcludedZone) {
    i43Status = 'WARN';
    i43Badge = 'KAPSAM DIŞI RİSKİ';
    i43Summary =
      'Adres Eski Eminönü / Dünya Mirası / 1.-2. Derece Koruma bandında görünüyor — I-43 uygulanmaz, Koruma Kurulu çapı zorunludur';
  } else if (fatihExceedsI43FloorMargin) {
    i43Status = 'WARN';
    i43Badge = 'İRTİFA KONTROLÜ';
    i43Summary = `Planlanan ${totalFloors} kat, mevcut yapı (${maxExistingFloors} kat) + 2 kat sınırını aşıyor — I-43 müktesep irtifa teyidi gerekli`;
  } else if (isFatihDistrict) {
    i43Status = 'PASS';
    i43Badge = 'FATİH I-43 AKTİF';
    i43Summary =
      'Fatih bölgesi algılandı — 3. Derece Koruma Bölgesinde eski ruhsat/iskan veya 09.05.1985 öncesi kat mülkiyeti hakları korunabilir';
  }

  // 6. İstanbul Geneli Plan Notları, Emsal Harici %30 ve Özel Bölge Etkenleri
  const taksPercent = landArea > 0 && baseArea > 0 ? (baseArea / landArea) * 100 : 0;
  const kaksRatio = landArea > 0 && totalGrossArea > 0 ? totalGrossArea / landArea : 0;
  const hasIstanbulWarning =
    isBosphorusZone ||
    (landArea > 0 && baseArea > landArea) ||
    taksPercent > 65 ||
    kaksRatio > 4.5;

  let istanbulPlanStatus: AuditSectionStatus = hasIstanbulWarning ? 'WARN' : 'PASS';
  let istanbulPlanSummary = isBosphorusZone
    ? 'Boğaziçi Öngörünüm / Etkilenme Bölgesi (2960 s. Kanun) kısıtı algılandı'
    : isNarrowParcel
    ? `Dar parsel (${Math.round(landArea)} m² ≤ 500 m²): Riskli yapı %25 ruhsat otopark harcı istisnası ve kuyu temel/iksa gereksinimi`
    : 'İİY Md. 22/8 emsal harici %30 sınırı, çekme mesafeleri ve ilçe 1/1000 plan notu teyidi';

  // Toplam Uyum Skoru (Gerçek bulgulardan hesaplanır)
  let score = 100;
  if (!passArea) score -= 15;
  if (!passElevator) score -= 20;
  if (!passShelter) score -= 15;
  if (roofStatus === 'WARN') score -= 15;
  if (i43Status === 'WARN') score -= 10;
  if (istanbulPlanStatus === 'WARN') score -= 10;
  score = Math.max(0, score);

  const sections: ZoningAuditSection[] = [
    {
      id: 'unit-area',
      number: 1,
      title: 'Kat Başına Daire Tipleri ve Asgari Metrekare Sınırları',
      status: passArea ? 'PASS' : 'WARN',
      badgeLabel: passArea ? 'UYUMLU' : 'İNCELEME GEREKİR',
      summary: `Katta ${flatsPerFloor} Daire · Mevcut Net: ~${Math.round(netFlatArea)} m² (Asgari: ${minNetRequired} m²)`,
      content: [
        { label: 'Kategori / Tip', val: flatTypeLabel },
        { label: 'Mevcut Daire Net Alanı', val: `~${Math.round(netFlatArea)} m²` },
        { label: 'Yasal Asgari Net Alan', val: `Min ${minNetRequired} m²` },
        {
          label: 'Zorunlu İç Hacimler',
          val: 'En az 1 yaşam alanı, mutfak / niş mutfak ve banyo / WC (Planlı Alanlar İmar Yön. Md. 29).',
        },
        {
          label: 'Mevzuat Değerlendirmesi',
          val: passArea
            ? 'Daire net alanı İstanbul İmar Yönetmeliği asgari sınırlarını karşılamaktadır.'
            : 'UYARI: Daire net alanı yasal asgarinin altındadır. Katta daire sayısı veya taban oturumu revize edilmelidir.',
        },
      ],
    },
    {
      id: 'elevator-accessibility',
      number: 2,
      title: 'Asansör ve Engelli Erişimi Kriterleri (TS EN 81-70)',
      status: passElevator ? 'PASS' : 'WARN',
      badgeLabel: passElevator ? 'UYUMLU' : 'EKSİK ASANSÖR',
      summary: `${elevatorRequirementLabel} · Projede Tanımlı: ${elevatorCount} Adet`,
      content: [
        { label: 'Mevzuat Gereksinimi', val: elevatorRequirementLabel },
        { label: 'Projede Tanımlı Adet', val: `${elevatorCount} Adet (Gereken: ${requiredElevators} Adet)` },
        { label: 'Kriter Açıklaması', val: elevatorDetail },
        {
          label: 'Engelli Erişimi',
          val: 'Kabin net kapı geçişi min. 90 cm (TS EN 81-70), bina giriş engelli rampası maks. %8 eğimli (TSE 9111).',
        },
      ],
    },
    {
      id: 'basement-shelter',
      number: 3,
      title: 'Bodrum Katlar, İskan ve Sığınak Yönetmeliği',
      status: passShelter ? 'PASS' : 'WARN',
      badgeLabel: passShelter ? 'UYUMLU' : 'SIĞINAK KONTROLÜ',
      summary: `Bodrum: ${basementCount} Kat · ${shelterStatus}`,
      content: [
        { label: 'Sığınak Zorunluluğu', val: shelterStatus },
        {
          label: 'Bodrum İskan Koşulu',
          val: 'Tamamen gömülü bodrumlarda konut iskanı yapılamaz; doğrudan ışık, havalandırma ve kot şartlarını sağlayan bodrumlar iskan alabilir.',
        },
        {
          label: 'Emsal & Ortak Alanlar',
          val: 'Bodrumdaki zorunlu otopark, sığınak, tesisat odaları ve su deposu yönetmelik sınırları içinde emsal haricidir; ticari/konut eklentileri emsale dahil edilebilir.',
        },
        {
          label: 'Su & Perde Yalıtımı',
          val: 'Toprakla temaslı perde duvarlarda bohçalama membran su yalıtımı ve drenaj levhası şarttır.',
        },
      ],
    },
    {
      id: 'roof-attic-court',
      number: 4,
      title: 'Çatı Piyesi ve 2025/2026 Bağımsız Bölüm Yargı İptali',
      status: roofStatus,
      badgeLabel: roofStatus === 'PASS' ? 'UYUMLU' : 'RUHSAT RİSKİ',
      summary: roofSummary,
      content: [
        {
          label: 'Aktif Çatı Seçimi',
          val:
            params.roofType === 'mansard'
              ? 'Mansart Çatı (Bağımsız Çatı Bölümü)'
              : params.roofType === 'duplex'
              ? projectParams.roofAtticType === 'independent'
                ? 'Çatı Dubleksi (Bağımsız Ayrı Daire)'
                : 'Çatı Dubleksi (Son Katla Birleşik Piyes)'
              : params.roofType === 'flat'
              ? 'Teras Çatı (Düz)'
              : 'Kırma Çatı',
        },
        {
          label: 'İstanbul İmar Yön. Md. 7.02',
          val: 'Çatı aralarında bağımsız bölüm oluşturulamaz; yalnızca son kat dairelerle irtibatlı çatı piyesi (son kat sınırının maks. %25\'i, maks. %45 eğim, maks. 5.00 m mahya, min. 3.00 m teras) yapılabilir.',
        },
        {
          label: '2025/2026 İBB Plan Notu & İptal Kararı',
          val: 'İBB Meclisi\'nin 13 Mart 2025 tarihli çatı katlarına tapulu bağımsız bölüm hakkı tanıyan plan notu, İstanbul 14. İdare Mahkemesi\'nin 25 Şubat 2026 kararıyla iptal edilmiştir. Çatı katında bağımsız daire kurgusu yüksek ruhsat/iptal riski taşır.',
        },
        {
          label: 'İç Ölçü Standartları',
          val: 'Dubleks iç merdiven net genişliği min. 0.90–1.00 m; ana hacim net tavan yüksekliği min. 2.60 m (en alçak nokta 1.50–1.80 m).',
        },
      ],
    },
    {
      id: 'istanbul-i43',
      number: 5,
      title: 'İstanbul Fatih (Tarihi Yarımada) — I-43 Plan Notu Denetimi',
      status: i43Status,
      badgeLabel: i43Badge,
      summary: i43Summary,
      content: [
        {
          label: 'Hükmün Amacı (I-42 Yerine I-43)',
          val: 'Mahkemece iptal edilen I-42 yerine yürürlüğe giren I-43 plan notu, Tarihi Yarımada\'daki riskli yapıların kentsel dönüşümde hak kaybına uğramadan yenilenmesini sağlayan müktesep (kazanılmış) hak koruma maddesidir. Ek emsal veya ekstra kat artışı hediye etmez.',
        },
        {
          label: 'Coğrafi Kapsam & İstisnalar',
          val: 'Yalnızca mülga Fatih ilçesi 3. Derece Koruma Bölgelerinde uygulanır. Eski Eminönü bölgesi, Dünya Mirası alanları, Kara Surları koruma bandı, 1. ve 2. derece koruma bölgeleri, yenileme alanları, tescilli kültür varlıkları ve tamamı yol/donatı alanındaki parseller kapsam dışıdır.',
        },
        {
          label: 'Yasal Belge & 3194 Şartı',
          val: 'Usulüne uygun yapı ruhsatı / iskan belgesi veya 3194 sayılı İmar Kanunu yürürlüğü öncesi (09.05.1985 öncesi) kurulmuş kat mülkiyeti zorunludur. İmar Barışı / Yapı Kayıt Belgesi (Geçici 16. md.) I-43 kapsamına DAHİL DEĞİLDİR.',
        },
        {
          label: 'İrtifa, Terkin & Otopark Hakkı',
          val: 'Belgesindeki yapılaşma hakları ve irtifa (uygulamada meri plan irtifasının +2 kattan fazla aşılmaması şartıyla) korunur. İmar planı yol/donatı terkleri zorunludur (terk kadar parsel içi öteleme yapılabilir); otopark ihtiyacı için ilave bodrum kat yapılabilir.',
        },
        {
          label: 'Proje Adresi Eşleşmesi',
          val: isEminonuExcludedZone
            ? 'UYARI: Proje adresi I-43 kapsamı dışındaki Eminönü / 1.-2. Derece Koruma bandı anahtar kelimelerini içeriyor. Fatih Belediyesi ve Koruma Kurulu imar durumu zorunludur.'
            : isFatihDistrict
            ? `Fatih bölgesi algılandı (${
                maxExistingFloors > 0
                  ? `Mevcut maks. ${maxExistingFloors} kat → Planlanan ${totalFloors} kat`
                  : 'Mevcut ruhsat/iskan kat bilgisini 2. aşamadaki Mevcut Bina Envanterine girmeniz önerilir'
              }).`
            : 'Proje adresi Fatih dışında görünüyor; Fatih/Tarihi Yarımada projelerinde I-43 kapsamı otomatik devreye alınır.',
        },
      ],
    },
    {
      id: 'istanbul-plan-notes',
      number: 6,
      title: 'İstanbul Geneli Plan Notları, %30 Emsal Harici Sınırı ve Diğer Etkenler',
      status: istanbulPlanStatus,
      badgeLabel: istanbulPlanStatus === 'PASS' ? 'UYUMLU' : 'KONTROL GEREKİR',
      summary: istanbulPlanSummary,
      content: [
        {
          label: 'Emsal Harici Alan %30 Sınırı (İİY Md. 22/8)',
          val: 'Merdiven, asansör boşluğu, ortak alan ve tesisat hacimleri gibi emsal harici tutulan alanların toplamı, parselin emsale esas inşaat alanının %30\'unu aşamaz (yangın merdiveni gibi mevzuat istisnaları hariç).',
        },
        {
          label: '500 m² Altı Parsel & Otopark İstisnası (6306)',
          val: isNarrowParcel
            ? `Parsel alanı (${Math.round(landArea)} m²) 500 m² ve altındadır. Riskli yapı dönüşümünde parsel içi otopark çözülemiyorsa ruhsatta otopark bedelinin %25\'i ödenir (%75\'i bölge otoparkı tamamlandığında). Dar parsellerde rampa kısıtı nedeniyle kuyu temel, iksa veya araç asansörü maliyeti ayrıca bütçelenmelidir.`
            : '500 m² üzerindeki parsellerde otoparkın öncelikle parsel/bodrum içinde karşılanması esastır; 500 m² altı riskli yapılarda %25 peşin bölge otoparkı istisnası uygulanabilir.',
        },
        {
          label: 'Çekme Mesafeleri & Mevcut İstikamet',
          val: '1/1000 uygulama imar planında eski taban oturumunu koruyan özel plan notu yoksa yeni İstanbul İmar Yönetmeliği yol ve komşu parsel çekme mesafelerine uyulması zorunludur.',
        },
        {
          label: 'Özel Bölge & Koruma Etkenleri',
          val: isBosphorusZone
            ? 'UYARI: Adreste Boğaziçi bölgesi algılandı. 2960 sayılı Boğaziçi Kanunu (Öngörünüm / Geri Görünüm / Etkilenme) gereği Boğaziçi İmar Müdürlüğü izni ve sıkı kat/emsal dondurma hükümleri geçerlidir.'
            : 'İlçeye göre 1/1000 uygulama plan notları (Kadıköy/Bakırköy/Beşiktaş/Şişli vb. tevhit ve kentsel dönüşüm notları), 2960 sayılı Boğaziçi Kanunu, Kentsel/Arkeolojik Sit kararları ve Hava Mania (Atatürk/Sabiha Gökçen) kot sınırları parsel imar çapıyla teyit edilmelidir.',
        },
        {
          label: 'Mevcut TAKS / Emsal Durumu',
          val:
            landArea > 0
              ? `TAKS: %${taksPercent.toFixed(1)} · Yaklaşık KAKS (Emsal): ${kaksRatio.toFixed(2)}${
                  taksPercent > 65 || kaksRatio > 4.5
                    ? ' (Yüksek yoğunluk — ilçe imar çapı ile doğrulayın)'
                    : ''
                }`
              : 'TAKS/KAKS hesabı için 2. aşamada arsa alanı girilmelidir.',
        },
      ],
    },
    {
      id: 'circulation-fire',
      number: 7,
      title: 'Sirkülasyon, Koridorlar ve Yangın Merdivenleri (BYKHY)',
      status: 'PASS',
      badgeLabel: 'STANDART',
      summary: 'Engelli Rampası Maks. %8 · Kat Koridoru ve Merdiven Kolu Min. 1.20 m',
      content: [
        { label: 'Bina Ana Giriş Rampası', val: 'TSE 9111 uyumlu, maksimum %8 eğimli engelli rampası.' },
        { label: 'Daire İçi Koridorlar', val: 'Net genişlik en az 1.00 m.' },
        {
          label: 'Ortak Kat Koridorları',
          val: 'Binaların Yangından Korunması Hakkında Yönetmelik gereği min. 1.20 m – 1.50 m.',
        },
        {
          label: 'Merdiven Geometrisi',
          val: 'Konutlarda merdiven kolu net min. 1.20 m; basamak rıhtı maks. 17.5 cm, basamak basısı min. 27.0 cm.',
        },
      ],
    },
  ];

  const passCount = sections.filter((s) => s.status === 'PASS').length;
  const warnCount = sections.filter((s) => s.status === 'WARN').length;
  const infoCount = sections.filter((s) => s.status === 'INFO').length;

  return {
    score,
    passCount,
    warnCount,
    infoCount,
    sections,
    istanbulContext: {
      isFatihDistrict,
      isEminonuExcludedZone,
      isBosphorusZone,
      isNarrowParcel,
      isKentselTransformation,
      hasIndependentAttic,
      maxExistingFloors,
    },
  };
}
