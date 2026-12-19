export type AppTheme = 'light' | 'gray' | 'dark';

export interface CompanyProfilePrintOptions {
  showLogo?: boolean;
  showLegalName?: boolean;
  showSlogan?: boolean;
  showTagline?: boolean;
  showTaxInfo?: boolean;
  showTradeRegistry?: boolean;
  showMersis?: boolean;
  showContractorLicence?: boolean;
  showChamberNo?: boolean;
  showFirstAuthorized?: boolean;
  showFirstAuthorizedChamber?: boolean;
  showSecondAuthorized?: boolean;
  showSecondAuthorizedChamber?: boolean;
  showStamp?: boolean;
  showPhone?: boolean;
  showEmail?: boolean;
  showWebsite?: boolean;
  showAddress?: boolean;
  showBankInfo?: boolean;
  showFloorAndFacade?: boolean;
  showLandShareAndSerefiye?: boolean;
}

export interface CompanyProfile {
  companyName: string;          // Örn: "AB YAPI"
  legalName: string;            // Örn: "AB YAPI MÜTEAHHİTLİK VE MÜHENDİSLİK TİC. LTD. ŞTİ."
  slogan: string;               // Örn: "Güvene Yükselen Yapılar"
  tagline: string;              // Örn: "Kentsel Dönüşüm, Mühendislik ve Kat Karşılığı Projeler"
  authorizedPerson: string;     // Örn: "Alpaslan Beyoğlu"
  authorizedTitle: string;      // Örn: "Genel Müdür / Firma Yetkilisi"
  authorizedChamberNo?: string; // Örn: "Sicil No"
  authorizedChamber?: string;   // Alias
  authorizedPerson2?: string;   // Örn: "2. Yetkili (İsteğe bağlı)"
  authorizedTitle2?: string;    // Örn: "Proje Koordinatörü"
  authorizedChamberNo2?: string;// Örn: "Sicil No"
  authorizedChamber2?: string;  // Alias
  phone: string;                // Örn: "+90 (212) 585 10 20"
  email: string;                // Örn: "info@abyapi.com.tr"
  website: string;              // Örn: "https://ab-yapi.com.tr/"
  address: string;              // Örn: "Fatih Kocamustafapaşa Mah. İstanbul"
  taxOffice: string;            // Örn: "Fatih V.D."
  taxNumber: string;            // Örn: "0010523491"
  tradeRegistryNo?: string;     // Örn: "İTO-412580"
  mersisNo?: string;            // Örn: "0001052349100012"
  contractorLicenceNo?: string; // Örn: "YAMBİS: 0034125890" (Müteahhitlik Yetki Belge No)
  chamberNo?: string;           // Örn: "İTO Sicil: 412580"
  iban?: string;                // Örn: "TR42 0001 0002 1234 5678 9050 01"
  bankName?: string;            // Örn: "Ziraat Bankası A.Ş."
  logoBase64?: string;          // Yüklenen özel firma logosu (Base64 dataURL formatında)
  stampBase64?: string;         // Yüklenen dijital kaşe ve imza görseli (Base64 dataURL formatında)
  stampUrl?: string;            // Alias
  printOptions?: CompanyProfilePrintOptions; // Çıktılarda hangi alanların görüneceği tercihleri
  updatedAt?: string;           // Bulut/yerel tarih karşılaştırması için ISO zaman damgası
}

export type FootprintInputMode = 'directArea' | 'dimensions' | 'customFacades' | 'lShape' | 'polygonDraw';

export interface PolygonPoint {
  id?: string;
  x: number; // Metre cinsinden X koordinatı
  y: number; // Metre cinsinden Y (veya Z derinlik) koordinatı
}

export interface GeometricValidationMetrics {
  area: number;
  perimeter: number;
  edgeCount: number;
  boundingBox: { width: number; depth: number; centerX: number; centerY: number };
  centroid: { x: number; y: number };
  isSelfIntersecting: boolean;
  isConvex: boolean;
  isOrthogonal: boolean;
  minEdgeLength: number;
  maxEdgeLength: number;
  avgEdgeLength: number;
}

export interface GeometricValidationResult {
  isValid: boolean;
  healthScore: number; // 0 - 100
  issues: string[];    // Critical errors (blocking)
  warnings: string[];  // Non-blocking quality warnings
  recommendations: string[];
  metrics: GeometricValidationMetrics;
  gridAlignment: {
    totalVertices: number;
    alignedVertices: number;
    alignmentPercentage: number;
    axesX: number[];
    axesY: number[];
  };
}

export type BalconyType =
  | 'standard'        // Açık Konsol Balkon (Klasik Çıkma)
  | 'cantilever'      // Açık Konsol Balkon
  | 'glass_enclosed'  // Katlanır Cam Balkon (Camlama / Kış Bahçesi - TR Mimarisinde En Yaygın)
  | 'recessed'        // Gömme / Lojya Balkon (İçerlek Cephe)
  | 'french'          // Fransız Balkon (Minimal Emniyet Korkuluklu Zemin Camı)
  | 'corner'          // Köşe / L-Tipi Balkon
  | 'cumba';          // Cumba / Kapalı Çıkma Balkon (Pencereli Kapalı Yaşam Alanı)

export interface FacadeDetailConfig {
  id: number;
  name: string;               // Örn: "1. Ön Cephe (Yol / Ana Giriş)", "2. Sağ Yan Cephe", vb.
  length: number;             // Metre cinsinden cephe uzunluğu
  windowCountPerFloor: number;// Katta bu cephedeki pencere adedi (0, 1, 2, 3, 4, 5)
  hasBalcony: boolean;        // Bu cephede balkon var mı?
  balconyCountPerFloor: number;// Katta bu cephedeki balkon adedi (0, 1, 2, 3)
  balconyType?: BalconyType;  // Türkiye mimarisinde yaygın balkon tipleri
  isEntrance?: boolean;       // Bina ana giriş kapısı bu cephede mi?
  isAdjacent?: boolean;       // Bitişik nizam / Komşu parsele bitişik cephe (İmar mevzuatı gereği çıkma ve pencere yapılamaz)
  isBlankWall?: boolean;      // Sağır duvar / Kör cephe
  cantileverDepth?: number;   // Bu cephedeki konsol çıkma derinliği (m)
}

export interface CustomFacadeSide {
  id: number;
  name: string;        // Örn: "1. Ön Cephe (Yol)", "2. Sağ Yan Cephe (Komşu)", "3. Arka Cephe (Bahçe)", "4. Sol Yan Cephe"
  length: number;      // Uzunluk (metre)
  windowCountPerFloor?: number;
  hasBalcony?: boolean;
  balconyCountPerFloor?: number;
  balconyType?: BalconyType;
  isEntrance?: boolean;
  isAdjacent?: boolean;
  isBlankWall?: boolean;
  cantileverDepth?: number;
}

export interface FlatItem {
  transferredFromOwnerId?: string;

  id: number;
  name: string;
  tc: string;
  area: number;
  downPayment: number;
  useTransformationCredit: boolean;
  useGrant?: boolean; // 6306 Kentsel Dönüşüm Hibesi kullanımı
  useCredit?: boolean; // Kentsel Dönüşüm Faiz Destekli Kredisi kullanımı
  isContractorShare?: boolean; // true = Müteahhit Dairesi, false = Hak Sahibi Dairesi
  salePrice?: number; // Müteahhit dairesi için satış fiyatı (TL)
  manualUnitPrice?: number; // Daireye/bağımsız bölüme özel m² birim maliyeti (TL/m²)
  flatType?: 'standard' | 'mansard' | 'duplex' | 'shop' | 'basement_shop' | 'basement_flat' | 'shelter' | 'parking' | 'storage'; // Daire tipi
  description?: string; // Ek açıklama (örn: "Çatı Katı Mansart - Ayrı Bağımsız Bölüm", "Çatı Dubleksi - Tek Bağımsız Bölüm")
  floorNumber?: number; // Bulunduğu Kat No (örn: 0 Zemin, 1, 2, 3...)
  facade?: 'guney' | 'kuzey' | 'dogu' | 'bati' | 'guney_bati' | 'guney_dogu' | 'kuzey_bati' | 'kuzey_dogu' | 'kose' | 'on' | 'arka'; // Cephe / Yön
  serefiyeMultiplier?: number; // Şerefiye Değerleme Çarpanı (Varsayılan 1.00; Örn: 1.15 = %15 daha değerli/üst kat, 0.90 = %10 zemin/arka)
  customMarketPrice?: number; // Kullanıcının belirlediği serbest satış rayiç fiyatı (TL)
  marketUnitPrice?: number; // AI / Emlak piyasası m² birim satış fiyatı (TL/m²)
  marketValuationNotes?: string; // Emlak değerleme notu/özeti
  landShareNumerator?: number; // Mevcut Arsa Payı Payı (Örn: 10)
  landShareDenominator?: number; // Mevcut Arsa Payı Paydası (Örn: 240)
  ownerId?: string; // Stage 7: Kayıtlı Arsa Maliki ID bağlantısı (tekil tahsis için)
  hasBasementAnnex?: boolean; // Zemin katta yer alıp bodrum katta bağlantılı eklenti/depo alanı bulunan dükkan
  groundFloorArea?: number; // Zemin kat alanı (m²)
  basementAnnexArea?: number; // Bodrum kat eklenti alanı (m²)
  multiFloorLabel?: string; // Çok katlı birim etiketi (Örn: "Zemin 120 m² + Bodrum Eklenti 60 m²" veya "Son Kat + Çatı Piyesi")
}

export interface LandownerItem {
  originalSharePercent?: number; // Mevcut tapu; yeni tahsisten bağımsız
  originalUnitArea?: number;
  paymentAgreementMode?: 'standard' | 'cashOnly' | 'supportAndCash' | 'transferAndCash' | 'supportOnly' | 'fullExchange';
  agreedCashPayment?: number; // Peşinat dahil, destek hariç toplam nakit anlaşması

  id: string;
  name: string; // Ad Soyad / Şirket Unvanı
  companyName?: string; // Şirket unvanı (kurumsal malik ise opsiyonel ek bilgi)
  phone?: string;
  email?: string;
  tcOrTaxNo?: string; // T.C. Kimlik / Vergi No
  landShareNumerator?: number; // Tapu arsa payı payı
  landShareDenominator?: number; // Tapu arsa payı paydası
  sharePercent?: number; // Hisse oranı (%)
  existingUnitInfo?: string; // Mevcut bağımsız bölüm bilgisi (Örn: "2. Kat Daire 4 • 105 m²")
  specialAgreement?: string; // Özel anlaşma ve açıklamalar
  primaryGrantFlatId?: number; // 6306 kuralı gereği maliğin birden fazla bağımsız bölümü varsa hibe kullanacağı tekil bölüm ID'si
  primaryCreditFlatId?: number; // 6306 kuralı gereği maliğin birden fazla bağımsız bölümü varsa kredi kullanacağı tekil bölüm ID'si
}

export type FacadeStyleType =
  | 'modern'
  | 'wood_anthracite'
  | 'glass_minimal'
  | 'brick_stone'
  | 'travertine_luxury'
  | 'terracotta_warm'
  | 'nordic_black'
  | 'concrete_brutalist'
  | 'mediterranean_white'
  | 'cappadocia_tuff';

export type LightingPresetType = 'sunset' | 'midday' | 'sunrise' | 'blue_hour' | 'custom';

export type ShopLocation = 'ground' | 'basement' | 'both';

export type MunicipalIncentiveDistrict = 'none' | 'gungoren' | 'kadikoy' | 'esenler' | 'zeytinburnu' | 'custom';

export interface MunicipalIncentiveConfig {
  enabled: boolean;
  district: MunicipalIncentiveDistrict;
  customDistrictName?: string;
  minMergingParcelCount?: number; // Tevhit için gereken min parsel/bina sayısı (örn: 2 veya 3)
  grantedExtraFloors: number; // Verilen ek normal kat hakkı (+1, +2 vb.)
  grantedMansardRoof: boolean; // Mansart / çatı piyesi bağımsız bölüm teşviki
  grantedFloorAreaBonusPercent: number; // Emsal / KAKS artış bonusu (%) (örn: %20, %25)
  description?: string;
}

export interface ExistingBuilding {
  id: string;
  name: string;
  floorCount: number;
  flatCount: number;
  avgFlatArea?: number; // Ortalama daire m² (Net/Brüt)
  hasShop?: boolean; // Mevcut binada dükkan var mı?
  shopCount?: number; // Dükkan adedi
  shopLocation?: ShopLocation; // 'ground': Zemin Kat, 'basement': Bodrum Kat, 'both': Zemin + Bodrum Depolu
  avgShopArea?: number; // Ortalama dükkan m²
  baseArea?: number; // Taban oturum alanı (m²)
  totalExistingArea?: number; // Toplam mevcut inşaat / bağımsız bölüm alanı (m²)
  landShareNumerator?: number; // Arsa payı payı (örn: 10)
  landShareDenominator?: number; // Arsa payı paydası (örn: 100)
  note?: string; // Ek açıklama / ada parsel notu
}

export type CantileverDirection = 'open_facades' | 'front_back' | 'front' | 'all' | 'custom';

export interface BasementUnit {
  id: string;
  type: 'commercial_shop' | 'shelter' | 'parking' | 'residential' | 'storage' | 'shop_storage';
  count: number;
  description?: string;
}

export interface ProjectParams {
  customUnitLayout?: boolean; // Kat bazında elle bölünmüş bağımsız bölüm tahsisi

  ownerPaymentDistributionMode?: 'landShare' | 'unitArea';
  projectName?: string;        // Müşteri / Proje Adı
  projectType?: string;        // Proje Türü: 'kentsel' | 'kat_karsiligi' | 'muteahhitlik' vb.
  basementPurpose?: string;    // Bodrum kullanım amacı: 'shelter_depot' | 'parking' | 'shop' | 'commercial_shop'
  basementShopCount?: number;  // Bodrum kat işyeri/dükkan adedi
  basementConfig?: BasementUnit[]; // Detaylı bodrum ünitesi konfigürasyonu
  roofAtticType?: 'independent' | 'duplex_unified'; // Çatı arası bağımsız mı yoksa dubleks mi
  projectAddress: string;
  landArea?: number;           // Arsa Alanı (m²)
  apartmentSize?: number;      // Ortalama Daire Büyüklüğü (m²)
  existingBuildings?: ExistingBuilding[]; // Mevcut birleşecek binalar
  manualFlatUnitPrice?: number;    // Manuel daire birim m2 maliyet fiyatı
  manualShopUnitPrice?: number;    // Manuel dükkan birim m2 maliyet fiyatı
  durationOption: 'auto' | 'manual' | 'hide';
  manualMonths: number;
  transformationStatus: 'currentSupport' | 'futureSupport2027' | 'none';
  projectModel: 'cash' | 'contractorShare' | 'contractorService' | 'urbanTransformation';
  contractorFeeRate?: number;       // Müteahhitlik hizmeti % kâr/komisyon oranı (örn. %15)
  hasZoningIncrease?: boolean;      // İmar / Kat Artışı var mı?
  zoningIncreaseRate?: number;     // İmar artış oranı (%)
  zoningExtraFlatsAction?: 'contractor' | 'sellForOwners'; // Ekstra dairelerin kullanımı ('contractor': Müteahhide kalsın, 'sellForOwners': Satılıp malik borcundan düşülsün)

  // Zemin ve Enflasyon Parametreleri
  soilType?: 'solid' | 'medium' | 'weak'; // Zemin Grubu / Sınıfı (Sağlam, Orta, Zayıf/Çürük)
  hasSoilImprovement?: boolean; // Zemin İyileştirme/Güçlendirme Önlemi Var mı?
  soilImprovementType?: 'jet_grouting' | 'bored_pile' | 'anchorage' | 'none'; // Kazık tipi vb.
  soilImprovementCostPerBaseM2?: number; // Zemin iyileştirme m2 birim maliyeti (₺/m²)
  soilImprovementFixedCost?: number; // Ekstra sabit zemin/hafriyat/kaya kırıcı maliyeti (₺)
  hasInflationBuffer?: boolean; // Enflasyon / Risk Beklenmedik Artış Payı uygulansın mı?
  inflationBufferRate?: number; // Enflasyon / Risk Payı Oranı (%)
  baseBuildArea: number;
  floorCount: number;
  flatCount: number;
  contractorShareRate: number;
  contractorFlatIds?: number[]; // IDs of flats designated for contractor
  showContractorShare3D?: boolean; // Show contractor share on 3D model
  buildingType: 'standard' | 'luxury' | 'commercial';
  quality?: 'standard' | 'luxury' | 'premium';
  roomType?: RoomType;
  usdRate: number;
  costMultiplier: number;
  profitRate?: number;
  basementFloors?: number;

  // İstanbul Emlak Değerleme Parametreleri
  valuationDistrict?: string; // Örn: 'kadikoy', 'besiktas', 'umraniye'
  valuationStreetTier?: 'prime_avenue' | 'wide_street' | 'standard_street' | 'side_alley';

  // Taban Oturumu ve Cephe Ölçü Giriş Seçenekleri
  footprintInputMode?: FootprintInputMode; // 'directArea': Doğrudan m², 'dimensions': Ön x Yan Cephe, 'customFacades': Çoklu Cepheler, 'lShape': L-Tipi Kademeli, 'polygonDraw': Serbest Çizim
  facadeWidth?: number;       // Ön Cephe Genişliği (m) [Ön]
  facadeDepth?: number;       // Sağ Yan Cephe Derinliği (m) [Sağ]
  backFacadeLength?: number;  // Arka Cephe Genişliği (m) [Arka]
  leftFacadeLength?: number;  // Sol Yan Cephe Derinliği (m) [Sol]
  customFacadeCount?: number; // Cephe adedi (4, 5, 6, 8 vb.)
  customFacades?: CustomFacadeSide[]; // Cephe uzunlukları listesi
  lShapeFrontMain?: number;   // L-Tipi Ana Ön Cephe (m)
  lShapeDepthMain?: number;   // L-Tipi Ana Yan Derinlik (m)
  lShapeRecessFront?: number; // L-Tipi Girinti Eni (m)
  lShapeRecessDepth?: number; // L-Tipi Girinti Derinliği (m)
  polygonPoints?: PolygonPoint[]; // Serbest çizilen köşe noktaları (m)
  facadeConfigs?: FacadeDetailConfig[]; // Her cephe için pencere, balkon ve giriş konfigürasyonları
  mainEntranceFacadeIndex?: number; // Ana bina giriş kapısının bulunduğu cephe indeksi (0, 1, 2, ... N)
  roads?: RoadConfig[]; // Parsel çevresindeki yollar
  realWorldLocation?: {
    lat: number;
    lng: number;
    altitude?: number;
    address?: string;
  };

  // Dükkan / Ticari Seçeneği (Normal kat harici dükkan)
  hasGroundFloorShop?: boolean;
  hasBasementShop?: boolean;
  shopLocation?: ShopLocation; // 'ground' | 'basement' | 'both'
  shopCount?: number;
  shopHeight?: number;
  shopArea?: number; // Dükkan zemin kat / ortalama m²
  shopBasementAnnexArea?: number; // Zemin + Bodrum bağlantılı dükkân için bodrum eklenti brüt alanı (m²)
  basementLinkedToShop?: boolean; // Bodrum kat zemin dükkâna bağlı eklenti mi? (true: ayrı bölüm sayılmaz ve brüt alanı dükkâna eklenir; false: ayrı bağımsız bölüm olur)

  // Belediye Teşvikleri & Tevhit İmar Bonusları (Güngören, Kadıköy, Esenler vb.)
  municipalIncentives?: MunicipalIncentiveConfig;

  // Çıkma / Tabla Konsolu (1. kattan sonra tabla çıkması)
  hasCantilever?: boolean;
  cantileverDepth?: number;
  cantileverDirection?: CantileverDirection;
  facadeCantilevers?: number[]; // Her cephe için ayrı çıkma mesafesi (m)

  // Mimari Çatı ve Kütle Özellikleri
  roofType?: RoofType;
  mansardFlatCount?: number; // Mansart çatı tek seçildiğinde ortaya çıkan bağımsız bölüm sayısı (varsayılan katta daire sayısı kadar)
  basementCount?: number;
  floorHeight?: number;
  flatsPerFloor?: number;
  flatDistributionMode?: FlatDistributionMode;
  balconyDepth?: number;
  facadeStyle?: FacadeStyleType;
  wallColor?: string; // Dış cephe ana duvar rengi (#hex)
  facadeColor?: string; // Dış cephe renk tercihi (alias)
  roofColor?: string; // Çatı rengi (#hex)
  accentColor?: string; // Söve / Ahşap / Vurgu rengi (#hex)
  frameColor?: string; // Pencere, kapı ve korkuluk doğrama rengi (#hex)
  slabColor?: string; // Kat silmesi ve taban döşeme rengi (#hex)
  elevatorCount?: number;
  showDebugOverlay3D?: boolean; // Geometrik sınır kutusu ve kesişim noktaları hata ayıklama katmanı

  // Cost items
  costNotaryContract: number;
  costCompany: number;
  priceProjectPermit: number;
  priceSgk: number;
  costInsurance: number;
  costSalesMarketing: number;
  manualEqualExtraCost?: number;
  manualEqualExtraCostLabel?: string;
  additionalOfferClauses?: string[];

  // Kaba insaat
  steelType?: 's420_nervurlu' | 'b500c_nervurlu' | 'hasir_celik' | 'epoxy_coated' | 'stainless' | 'st37_flat' | 'custom';
  customSteelTypeName?: string;
  concreteGrade?: 'c30_37' | 'c35_45' | 'c40_50' | 'c50_60' | 'c25_30' | 'custom';
  customConcreteGradeName?: string;
  priceConcrete: number;
  priceSteel: number;
  costKabaWork: number; // Toplam kaba işçilik / kalıp-demir-duvar referansı
  useTotalLaborPrice?: boolean; // Kalıp, demir, beton ve duvar işçiliği tek fiyat
  totalLaborUnitPrice?: number; // Toplam işçilik birim m2 fiyatı (TL/m²)
  priceSteelLabor?: number; // Demir bağlama ve montaj işçiliği (₺/Ton)
  priceBrickMaterial?: number; // Tuğla / Bims / Gazbeton duvar malzemesi (₺/m²)
  priceBrickLabor?: number; // Tuğla / Duvar örme işçiliği (₺/m²)
  priceFormworkLabor?: number; // Kalıp, iskele ve beton döküm işçiliği (₺/m²)
  priceExcavation?: number; // Temel ve bodrum kazı / hafriyat (₺/m³)

  // Ince insaat
  costElevator: number;
  priceSmartHome: number;
  costIntercom: number;
  priceGas: number;
  pricePlumbing: number;
  priceElectric: number;
  pricePvc: number;
  priceTiles: number;
  priceKitchen: number;
  priceDoors: number;
  pricePaintPlaster: number;

  // Policies, payment plan & stages
  includeProfitOwner: 'yes' | 'no';
  paymentPlanType?: 'stages' | 'installments' | 'hybrid'; // 'stages': 5 Aşamalı Fiziki Hakediş, 'installments': Aylık Eşit Taksit, 'hybrid': Peşinat + Ara Ödeme + Taksit
  installmentCount?: number; // Taksit sayısı (Örn: 6, 12, 18, 24, 36 ay)
  installmentIntervalMonths?: number; // Taksit aralığı (ay)
  stage1Pay: number;
  stage2Pay: number;
  stage3Pay: number;
  stage4Pay: number;
  stage5Pay: number;

  // Şerefiye & Arsa Payı Dengeleme Modülü
  enableSerefiye?: boolean; // Şerefiye (Kat/Konum/Cephe) çarpanını maliyet ve pay dağılımına yansıt
  enableLandShareBalancing?: boolean; // Arsa Payı Mahsuplaşma ve Dengelemesini uygula
  totalLandShareDenominator?: number; // Toplam arsa payı paydası (örn: 240, 1000)
  shopLandShareCoefficient?: number; // Dükkân/ticari bağımsız bölümler için ayarlanabilir arsa payı ağırlık katsayısı (varsayılan 1.0)

  // Manuel Daire ve Dükkan Hibe & Kredi Desteği Parametreleri (Tek bir yerden belirlenir)
  grantAmountPerFlat?: number; // Konut (Daire) başı manuel belirlenen hibe tutarı (TL) - Örn: 700.000 TL
  creditAmountPerFlat?: number; // Konut (Daire) başı manuel belirlenen kredi tutarı (TL) - Örn: 700.000 TL
  shopGrantAmountPerFlat?: number; // Dükkan (Ticari) başı manuel belirlenen hibe tutarı (TL) - Örn: 350.000 TL
  shopCreditAmountPerFlat?: number; // Dükkan (Ticari) başı manuel belirlenen kredi tutarı (TL) - Örn: 350.000 TL

  // Özel Sözleşme Notları & Yapılandırılmış Sözleşme Şartları
  customContractNotes?: string;
  contractConfig?: ContractConfig;

  // Otopark Harcı Hesaplama Parametreleri
  parkingFeeMode?: 'included' | 'excluded' | 'none'; // Otopark harcı teklife dahil, hariç veya hesaplanmasın
  parkingLandTaxValue?: number;     // Emlak Vergisi Arsa m² Değeri (A bileşeni için)
  parkingBuildingCostValue?: number; // Yapı Yaklaşık Birim Maliyeti (B bileşeni için, TL/m²)
  parkingRegionalRatio?: number;     // Belediye bölgesel grup katsayısı (%)
  providedParkingSpaces?: number;    // Yapılan / sağlanan otopark sayısı

  // İnovatif Seçenekler (Yerden Isıtma, Su Arıtma, Klima, Banyo & Mutfak Konforu)
  hasUnderfloorHeating?: boolean;
  underfloorHeatingPricePerM2?: number; // Yerden ısıtma m² birim fiyatı (TL/m²)
  hasWaterFiltration?: boolean;
  waterFiltrationPrice?: number; // Merkezi su arıtma sistem toplam fiyatı (TL)
  hasAcOption?: boolean; // Klima konfor paketi aktif mi?
  acType?: '12k_btu' | '18k_btu' | '24k_btu' | 'multi_split' | 'infrastructure_only'; // Seçilen klima tipi ve BTU gücü
  acCustomPricePerFlat?: number; // Daire başı özel klima birim fiyatı (opsiyonel)
  acScope?: 'all_units' | 'residential_only'; // Klima uygulama kapsamı (tüm birimler veya sadece konutlar)
  hasThermostaticShowerMixer?: boolean; // Banyo duşunda 38°C emniyetli termostatik batarya
  thermostaticMixerPricePerFlat?: number; // Daire başı termostatik batarya birim fiyatı
  hasLinearShowerDrain?: boolean; // Duş kabininde paslanmaz çelik lineer su süzgeci / duş kanalı
  linearDrainPricePerFlat?: number; // Daire başı lineer süzgeç birim fiyatı
  hasBathroomHumidityFan?: boolean; // Banyoda nem sensörlü, geri tepme klapeli sessiz havalandırma fanı (Konutlar)
  bathroomHumidityFanPricePerFlat?: number; // Konut başı nem sensörlü fan birim fiyatı
  hasTouchlessKitchenFaucet?: boolean; // Mutfakta fotoselli / temassız akıllı eviye bataryası (Konutlar)
  touchlessKitchenFaucetPricePerFlat?: number; // Konut başı fotoselli mutfak bataryası birim fiyatı
  hasSmartDoorLock?: boolean; // Motorlu & Biyometrik Akıllı Daire Giriş Kapısı Kilit Sistemi (Parmak İzli + Şifreli + Mobil Uygulamalı DESİ/Kale/Smart markaları)
  smartDoorLockPricePerFlat?: number; // Daire başı motorlu akıllı kilit birim fiyatı (TL)
  hasGenerator?: boolean; // Merkezi Otomatik Transfer Panolu (ATS) Kabinli Jeneratör Sistemi (Aksa / Alimar veya muadili)
  generatorScope?: 'common_areas' | 'full_building'; // 'common_areas': Asansör, hidrofor, yangın pompası, ortak aydınlatmalar; 'full_building': Tam daire içi besleme
  generatorPrice?: number; // Özel jeneratör toplam bütçesi (TL)
  hasPorcelainCountertop?: boolean; // Mutfakta 12-15mm Lüks Porselen Mutfak Tezgahı & Alınlık (Lamar / Neolith / Belenco veya muadili)
  porcelainCountertopPricePerFlat?: number; // Daire başı porselen mutfak tezgahı birim fiyatı (TL)

  // Çift Teklif (Dual Offer) & Paket Seçenekleri
  offerPresentationMode?: 'single' | 'dual'; // 'single' = Tek Seçenekli Sunum, 'dual' = 2 Seçenekli (Baz & Plus) Karşılaştırmalı Teklif
  baseOfferTitle?: string; // Örn: 'Standart (Baz) Paket' / 'Klasik Teklif'
  plusOfferTitle?: string; // Örn: 'Prestij Plus Paket' / 'Konfor Plus Teklif'
  offerNamingPreset?: 'standard_prestij' | 'klasik_konfor' | 'gumus_altin' | 'temel_akilli' | 'custom';
  plusOfferCustomFlatDelta?: number; // Müteahhidin müşteriye sunacağı daire başı özel Plus paket fiyat farkı (TL). Teklifte bu tutar görünür, iç maliyet gizli kalır.
  plusOfferFeatures?: {
    underfloorHeating?: boolean;
    waterFiltration?: boolean;
    acOption?: boolean;
    acType?: '12k_btu' | '18k_btu' | '24k_btu' | 'multi_split' | 'infrastructure_only';
    thermostaticShowerMixer?: boolean;
    linearShowerDrain?: boolean;
    bathroomHumidityFan?: boolean;
    touchlessKitchenFaucet?: boolean;
    smartDoorLock?: boolean;
    smartHome?: boolean;
    highEndElevator?: boolean;
    generator?: boolean;
    porcelainCountertop?: boolean;
  };

  // Sunum Sayfası & Firma Geçmişi Seçenekleri
  showIntroPresentation?: boolean; // Teklif öncesi giriş sunum sayfasını göster
  introExplanation?: string; // "Neleri Neden Yaptık?" sunum metni
  showCompanyHistory?: boolean; // Firma geçmişi seçeneği
  companyHistoryText?: string; // Firma geçmişi metni
  companyCompletedProjects?: string; // Tamamlanan projeler metni
  companyMission?: string; // Misyon metni
  companyVision?: string; // Vizyon metni
  isOfferAccepted?: boolean; // Teklif kabul edilip edilmediği (Süreç takibi ile ilişkilendirilmiş)
  proposalStatus?: ProposalStatus; // Teklif yaşam döngüsü durumu: 'draft' | 'presented' | 'accepted' | 'active_site' | 'archived'

  // Teklif Raporu Görünürlük Kontrolleri (Tüm Kartları Seçebilme)
  showProposalHeader?: boolean;   // Teklif Başlığı & Künye (Her zaman açık önerilir)
  showVisionCards?: boolean;     // Proje Vizyon ve Değer Kartları
  showTechnicalSummary?: boolean; // I. Mimari ve Teknik Künye
  showQualityStandards?: boolean; // III. Yapısal Kalite ve Teknik Standartlar
  showInnovativeOptions?: boolean; // İnovatif Teknoloji Seçenekleri (Tek Teklifte)
  showDualOfferMatrix?: boolean;   // İkili Teklif Karşılaştırma Matrisi (Çift Teklifte)
  showFinancialSummary?: boolean;  // II. Proje Özeti ve Finansal Çerçeve
  showPaymentTimeline?: boolean;   // IV. Ödeme ve Teslim Takvimi
  showInflationGuaranteeNotice?: boolean; // TEFE/TÜFE ve Vade Farkı Güvencesi Notu (Çıktıda Görünsün mü?)
  customInflationNoticeTitle?: string; // Özel başlık
  customInflationNoticeText?: string;  // Özel açıklama metni
  showLegalTaahhut?: boolean;      // 6. Kurumsal Taahhütler ve Hukuki Protokol
  showContractorSignature?: boolean; // Yetkili İmza ve Kaşe Alanı

  // Teklif Kimliği, Geçerlilik, Sürüm & Şirket İçi Gizli Notlar (Faz 1 - Geriye Dönük Uyumlu)
  offerMeta?: OfferMeta;
  showProjectBrands?: boolean;
  projectBrandsText?: string;
  offerCostCoverage?: Record<string, 'included' | 'excluded' | 'unspecified'>;
  priceAdjustmentMode?: 'fixed' | 'indexed';

  // Landowners (Arsa Malikleri Kayıt Defteri - Opsiyonel)
  landownerCount?: number; // 4. aşamada belirlenen toplam arsa sahibi (malik) sayısı
  ownerDistributionMode?: 'auto' | 'manual'; // Maliklerin bağımsız bölümlere dağıtım modu
  landowners?: LandownerItem[];

  // Aşama Onay ve Üst Adım Bağımlılık İzleri (Gatekeeper)
  stageReviewStamps?: Partial<Record<number, string>>;

  // Flats
  flats: FlatItem[];
}

export interface CashFlowRow {
  stageNumber: number;
  name: string;
  income: number;
  expense: number;
  periodBalance: number;
  cumulativeBalance: number;
}

export interface FlatCalcResult {
  id: number;
  name: string;
  tc: string;
  area: number;
  unitPrice?: number; // Müteahhit m² birim teklif fiyatı (TL/m²)
  effectiveUnitPrice?: number; // Şerefiye vb. ile düzeltilmiş birim fiyat (TL/m²)
  grossPay: number; // İmalat Bedeli (Brüt Alan * Birim Fiyat) (TL)
  contractorShareDeduction?: number; // Müteahhit / Kat Karşılığı Mahsubu (TL)
  downPayment: number;
  usedCredit: number;
  useGrant?: boolean;
  useTransformationCredit?: boolean;
  useCredit?: boolean;
  usedGrant?: number; // Kullanılan hibe tutarı (TL)
  grantLimit?: number; // Uygulanabilir azami hibe limiti (TL) - Daire için örn: 700k, Dükkan için: 350k
  creditLimit?: number; // Uygulanabilir azami kredi limiti (TL) - Daire için örn: 700k, Dükkan için: 350k
  totalSupport?: number; // Toplam destek tutarı (Hibe + Kredi)
  netRemainingDebt: number;
  isContractorShare?: boolean;
  salePrice?: number; // Müteahhit dairesi için satış fiyatı (TL)
  flatType?: 'standard' | 'mansard' | 'duplex' | 'shop' | 'basement_shop' | 'basement_flat';
  description?: string;
  floorNumber?: number;
  facade?: string;
  serefiyeMultiplier?: number;
  serefiyeAdjustedCost?: number;
  landShareNumerator?: number;
  landShareDenominator?: number;
  landShareRatio?: number; // Arsa payı oranı (%)
  landShareDifference?: number; // Arsa payı ile bağımsız bölüm değeri arasındaki mahsuplaşma farkı (+ / - TL)
  netArea: number; // Bağımsız bölüm net alanı (m²)
  grossArea: number; // Bağımsız bölüm brüt alanı (m²)
  totalGrossArea: number; // Proportional share of total building gross area (m²)
  commonAreaShare: number; // Proportional share of common building areas (m²)
  cantileverAreaShare: number; // Area gained from cantilevers / çıkmalar (m²)
  balconyAreaShare: number; // Balcony / terrace area (m²)
  stagePayments: [number, number, number, number, number];
  monthlyInstallment: number; // Aylık taksit tutarı (TL)
  ownerId?: string;
  ownerKey?: string;
  hasBasementAnnex?: boolean;
  groundFloorArea?: number;
  basementAnnexArea?: number;
  multiFloorLabel?: string;
  grantBlockedByOwnerLimit?: boolean; // 6306 kuralı: 1 malik en fazla 1 bağımsız bölüm için hibe alabilir
  grantUsedOnFlatId?: number; // Maliğin hibesinin aktif olarak kullanıldığı bağımsız bölüm ID'si
  creditBlockedByOwnerLimit?: boolean; // 6306 kuralı: 1 malik en fazla 1 bağımsız bölüm için kredi alabilir
  creditUsedOnFlatId?: number; // Maliğin kredisinin aktif olarak kullanıldığı bağımsız bölüm ID'si
}

export interface OwnerConsolidatedSummary {
  ownerKey: string;
  ownerId?: string;
  displayName: string;
  ownerName: string;
  tcOrTaxNo?: string;
  sharePercent?: number;
  assignedFlatIds: number[];
  assignedUnitCount: number;
  isMultiUnitOwner: boolean;
  totalGrossArea: number;
  totalNetArea: number;
  totalGrossPay: number;
  totalLandShareNumerator?: number; // Maliğin sahip olduğu tüm bağımsız bölümlerin toplanmış arsa payı payı (örn. 428)
  landShareDenominator?: number; // Toplam arsa payı paydası (varsayılan 1000)
  activeGrantFlatId?: number;
  grantFlatId?: number;
  activeCreditFlatId?: number;
  creditFlatId?: number;
  usedGrantTotal: number;
  usedGrant: number;
  usedCreditTotal: number;
  usedCredit: number;
  totalDownPayment: number;
  totalNetRemainingDebt: number;
  totalMonthlyInstallment: number;
  stagePaymentsTotal: [number, number, number, number, number];
}

export interface CalculationResult {
  ownerPaymentDistributionStatus?: 'landShare' | 'unitArea' | 'incomplete' | 'notApplicable' | 'agreement';
  totalArea: number;
  baseArea: number;
  upperFloorArea?: number;
  flatCount: number;
  normalFlats?: number;
  extraMansardFlats?: number;
  roofAtticArea?: number;
  isMansardIndependent?: boolean;
  isDuplexUnified?: boolean;
  autoDurationMonths: number;
  finalMonths: number;
  totalDays: number;
  kabaDaysTotal: number;
  inceDaysTotal: number;
  paymentPlanType?: 'stages' | 'installments' | 'hybrid';
  installmentCount?: number;
  totalMonthlyInstallments?: number;
  
  // Costs
  officialCost: number;
  sgkSalesCost: number;
  kabaTotalCost: number;
  systemsCost: number;
  finishingTotalCost: number;
  subTotalCost: number;
  profitAmount: number;
  grandTotal: number;

  // Unit costs
  netCostPerSqM: number;
  grossCostPerSqM: number;
  netUsdPerSqM: number;
  grossUsdPerSqM: number;
  baseCostPerSqM: number;

  // Material estimates & Metraj
  concreteM3: number;
  steelTon: number;
  brickM2?: number;
  formworkM2?: number;
  excavationM3?: number;

  // Exact Labor vs Material breakdown
  kabaLaborCost?: number;
  kabaMaterialCost?: number;
  fineLaborCost?: number;
  fineMaterialCost?: number;
  systemsLaborCost?: number;
  systemsMaterialCost?: number;
  officialLaborCost?: number;
  officialMaterialCost?: number;
  totalLaborCost?: number;
  totalMaterialCost?: number;

  // Cash flow & flats
  cashFlowRows: CashFlowRow[];
  flatResults: FlatCalcResult[];
  ownerConsolidatedSummaries?: OwnerConsolidatedSummary[];
  calculatedAt: string;

  // Otopark Harcı Hesaplama Çıktıları
  parkingRequiredSpaces?: number;      // Mevzuata göre zorunlu otopark adedi
  parkingDeficientSpaces?: number;     // Eksik otopark adedi
  parkingBirimBedeli?: number;         // 1 araçlık otopark bedeli
  parkingFeeMin?: number;              // Yaklaşık alt sınır bedeli
  parkingFeeMax?: number;              // Yaklaşık üst sınır bedeli
  parkingFeeActual?: number;           // Teklife yansıyan veya hesaplanan yasal bedel (Toplam araç için)
  parkingFeePerFlat?: number;          // Daire / Bağımsız bölüm başına düşen otopark harcı tutarı
  parkingFeeIsKentselDiscount?: boolean; // Kentsel dönüşüm %75 indirim uygulandı mı?

  // Zemin & Enflasyon Çıktıları
  soilTypeMultiplier?: number;
  soilImprovementCost?: number;
  totalSoilExtraCost?: number;
  inflationBufferAmount?: number;
  constructionCostBeforeInflation?: number;
  activeBaseArea?: number;

  // İnovatif Seçenekler Maliyet Çıktıları
  underfloorHeatingCost?: number;
  waterFiltrationCost?: number;
  acCostTotal?: number;
  acCostPerFlat?: number;
  acBtuInfo?: string;
  acTitle?: string;
  acTargetArea?: string;
  acLaborShare?: number;
  acUnitCount?: number;
  residentialUnitsCount?: number;
  shopUnitsCount?: number;
  thermostaticMixerCost?: number;
  thermostaticMixerPricePerFlat?: number;
  thermostaticMixerUnits?: number;
  linearDrainCost?: number;
  linearDrainPricePerFlat?: number;
  linearDrainUnits?: number;
  bathroomHumidityFanCost?: number;
  bathroomHumidityFanPricePerFlat?: number;
  bathroomHumidityFanUnits?: number;
  touchlessKitchenFaucetCost?: number;
  touchlessKitchenFaucetPricePerFlat?: number;
  touchlessKitchenFaucetUnits?: number;
  smartDoorLockCost?: number;
  smartDoorLockPricePerFlat?: number;
  smartDoorLockUnits?: number;
  generatorCost?: number;
  generatorPricePerFlat?: number;
  generatorUnits?: number;
  generatorScope?: string;
  porcelainCountertopCost?: number;
  porcelainCountertopPricePerFlat?: number;
  porcelainCountertopUnits?: number;

  // Standart Kat ve Bağımsız Bölüm Tanımları (Tüm sayfalarda yeknesaklık)
  floorStructure?: FloorStructureSummary;
  unitBreakdown?: UnitBreakdownSummary;
  floorStructureLabel?: string;
  detailedFloorLabel?: string;
  totalFloorsCount?: number;
  aboveGroundFloorsCount?: number;
  basementFloorsCount?: number;
  normalFloorsCount?: number;
  totalUnitsCount?: number;
  commercialUnitsCount?: number;
  contractorUnitsCount?: number;
  ownerUnitsCount?: number;
  unitBreakdownLabel?: string;
  ownershipBreakdownLabel?: string;
}

export interface FloorStructureSummary {
  totalBuildingStoreys: number;
  aboveGroundFloors: number;
  normalFloorsCount: number;
  basementFloorsCount: number;
  hasBasement: boolean;
  hasGroundFloorShop: boolean;
  shortLabel: string;
  detailedLabel: string;
  aboveGroundLabel: string;
}

export interface UnitBreakdownSummary {
  totalUnits: number;
  residentialCount: number;
  commercialCount: number;
  contractorUnitsCount: number;
  ownerUnitsCount: number;
  mansardUnitsCount: number;
  basementUnitsCount: number;
  shortLabel: string;
  detailedLabel: string;
  ownershipBreakdownLabel: string;
}

export interface SavedProjectData {
  version: string;
  savedAt: string;
  updatedAt?: string;
  projectAddress: string;
  params: ProjectParams;
  results: CalculationResult;
  buildingModelParams?: BuildingModelParams;
}

export type RoomType = '1+1' | '2+1' | '3+1' | '4+1' | '5+1';

export type RoofType = 'gable' | 'flat' | 'mansard' | 'duplex';

export type RoadType = 'street' | 'road' | 'avenue' | 'highway';

export interface RoadConfig {
  id: string;
  facadeIndex: number; // Hangi cephede olduğu (0: Ön, 1: Sağ, 2: Arka, 3: Sol vb.)
  type: RoadType;
  name?: string;
  width?: number; // Yol genişliği (m)
}

export type PredefinedViewDirection = 'front' | 'rear' | 'right' | 'left' | 'top' | 'iso';
export type CameraPresetType = PredefinedViewDirection | 'side';

export type FlatDistributionMode =
  | 'equal'             // Kat Alanı Eşit Dağılım (Standart - Örn: 4 dairede %25 / %25 / %25 / %25)
  | 'front_large'       // Ön Cephe Daireleri Büyük / Arka Daireler Kompakt (Örn: Ön 2 daire %30'ar 3+1, Arka 2 daire %20'şer)
  | 'asymmetric_master' // 1 Adet Geniş Master Daire (%40) + Kalan Daireler Eşit (%20'şer)
  | 'custom_proportions'; // Özel / Tablodan Yönetilen Dağılım

export type MaterialFinishType = 'matte' | 'satin' | 'glossy';
export type WallPatternType = 'smooth' | 'stone' | 'brick' | 'concrete' | 'wood_slat' | 'composite_panel';
export type RoofPatternType = 'tiles' | 'metal_seam' | 'shingle';

export interface BuildingModelParams {
  facadeWidth: number;       // Ön cephe genişliği (m)
  facadeDepth: number;       // Sağ yan cephe derinlik (m)
  backFacadeLength?: number;  // Arka cephe genişliği (m)
  leftFacadeLength?: number;  // Sol yan cephe derinlik (m)
  floorHeight: number;       // Kat yüksekliği (m)
  floorCount: number;        // Normal kat sayısı
  basementCount: number;     // Bodrum kat sayısı
  flatsPerFloor: number;     // Katta daire sayısı (1, 2, 3, 4)
  flatDistributionMode?: FlatDistributionMode; // Kattaki dairelerin alan ve oda dağılım stratejisi
  roomType: RoomType;        // Daire oda tipi
  stairWidth: number;        // Merdiven kovası genişliği (m)
  stairDepth: number;        // Merdiven kovası derinliği (m)
  staircaseLandingWidth?: number; // Merdiven sahanlığı genişliği (m)
  staircaseLandingDepth?: number; // Merdiven sahanlığı derinliği (m)
  elevatorWidth: number;     // Asansör kuyu genişliği (m)
  elevatorDepth: number;     // Asansör kuyu derinliği (m)
  elevatorCount: number;     // Asansör sayısı (1, 2)
  corePositionPreset?: 'center' | 'entrance' | 'rear' | 'left' | 'right' | 'custom'; // Çekirdek yerleşim şablonu
  coreOffsetX?: number;      // Çekirdek merkezinden X kaçıklığı (m)
  coreOffsetY?: number;      // Çekirdek merkezinden Y kaçıklığı (m)
  // Bina Girişi & Giriş Holü Parametreleri
  entranceOffset?: number;       // Girişin cephedeki yatay konumu (m, negatif = sol, pozitif = sağ)
  entranceDoorWidth?: number;   // Giriş kapısı genişliği (m, varsayılan 2.20m)
  entranceDoorHeight?: number;  // Giriş kapısı yüksekliği (m, varsayılan 2.40m)
  entranceLobbyWidth?: number;  // Giriş holü / rüzgarlık genişliği (m, varsayılan 3.20m)
  entranceLobbyDepth?: number;  // Giriş holü derinliği (m, varsayılan 4.00m)
  entranceCanopyDepth?: number; // Giriş markiz / saçak derinliği (m, varsayılan 1.20m)
  entranceStepsCount?: number;  // Giriş basamak sayısı (varsayılan 3)
  surfaceRotation?: number;     // Yüzey / Parsel Rotasyonu (° açı, 0-360)
  buildingRotation?: number;    // (Geriye dönük uyumluluk alias)
  balconyDepth: number;      // Balkon / çıkma payı (m)
  roofType: RoofType;        // Çatı tipi: Kırma, Teras, Mansart, Çatı Dubleksi
  mansardFlatCount?: number; // Mansart çatı tek seçildiğinde ortaya çıkan bağımsız bölüm sayısı
  facadeStyle?: FacadeStyleType;
  wallColor?: string;        // Dış cephe ana duvar rengi (#hex)
  roofColor?: string;        // Çatı kaplama rengi (#hex)
  accentColor?: string;      // Söve / Ahşap / Vurgu panelleri rengi (#hex)
  frameColor?: string;       // Pencere, kapı ve korkuluk doğrama rengi (#hex)
  slabColor?: string;        // Kat silmesi ve döşeme rengi (#hex)
  glassColor?: string;       // Cam rengi / tonu (#hex)
  materialFinish?: MaterialFinishType; // 'matte' | 'satin' | 'glossy' - Yüzey mat / parlak ayrımı
  wallPattern?: WallPatternType;       // Dış cephe doku ve desen seçeneği
  roofPattern?: RoofPatternType;       // Çatı doku ve desen seçeneği
  showAppearancePanel?: boolean;       // Görünüm & Renk paneli açık/kapalı durumu
  wallThickness: number;     // Dış duvar kalınlığı (m)
  showFurniture: boolean;    // Mobilya katmanı
  showDimensions: boolean;   // Ölçülendirme çizgileri
  showInteriorRooms: boolean;// 3D modelde odaların ve bölmelerin görünmesi
  showDebugOverlay3D?: boolean; // Geometri ve sınır kutusu hata ayıklama katmanı
  interiorCutMode: 'solid' | 'xray' | 'cutaway'; // 'solid': dolu cephe, 'xray': şeffaf dış duvar, 'cutaway': açık kat kesiti

  // Taban Oturumu ve Çoklu Cephe Parametreleri
  footprintInputMode?: FootprintInputMode;
  baseBuildArea?: number;
  customFacadeCount?: number;
  customFacades?: CustomFacadeSide[];
  lShapeFrontMain?: number;
  lShapeDepthMain?: number;
  lShapeRecessFront?: number;
  lShapeRecessDepth?: number;
  polygonPoints?: PolygonPoint[];
  facadeConfigs?: FacadeDetailConfig[];
  mainEntranceFacadeIndex?: number;

  // Dükkan / Ticari Seçeneği (Normal kat harici dükkan)
  hasGroundFloorShop?: boolean;
  hasBasementShop?: boolean;
  basementPurpose?: string;
  basementShopCount?: number;
  shopLocation?: ShopLocation; // 'ground' | 'basement' | 'both'
  shopCount?: number;
  shopHeight?: number;
  shopArea?: number;
  shopBasementAnnexArea?: number;
  basementConfig?: BasementUnit[];
  // Çıkma / Tabla Konsolu (1. kattan itibaren konsol çıkması)
  hasCantilever?: boolean;
  cantileverDepth?: number;
  cantileverDirection?: CantileverDirection;
  facadeCantilevers?: number[]; // Her cephe için ayrı çıkma mesafesi (m)
  // Müteahhit Payı / Daire Paylaşımı
  contractorFlatIds?: number[];          // Müteahhite kalacak dairelerin ID listesi
  showContractorShare3D?: boolean;       // 3D model üzerinde müteahhit ve hak sahibi dairelerini görselleştirme seçeneği
  projectModel?: 'cash' | 'contractorShare' | 'contractorService' | 'urbanTransformation';
  projectType?: string;
  hasZoningIncrease?: boolean;
  contractorShareRate?: number;
  flatCount?: number;
  flats?: FlatItem[];
  roads?: RoadConfig[];
  realWorldLocation?: {
    lat: number;
    lng: number;
    altitude?: number;
    address?: string;
  };
}

// -------------------------------------------------------------
// İNŞAAT SÜREÇ & İLERLEME TAKİBİ (TEKLİF KABUL SONRASI) TİPLERİ
// -------------------------------------------------------------

export type ConstructionStageStatus = 'not_started' | 'in_progress' | 'completed' | 'delayed';
export type ConstructionPeriodType = 'weekly' | 'monthly' | 'milestone';

export interface ConstructionStage {
  id: string;
  order: number;
  name: string;
  category: 'proje_ruhsat' | 'kaba_yapi' | 'tesisat_ince' | 'teslim';
  categoryLabel: string;
  progressPercent: number; // 0 - 100
  status: ConstructionStageStatus;
  startDatePlanned: string;
  endDatePlanned: string;
  startDateActual?: string;
  endDateActual?: string;
  responsible: string;
  weightPercent: number; // Toplam projedeki ağırlık payı (%)
  notes: string;
  subTasks?: { id: string; title: string; completed: boolean }[];
}

export interface ConstructionProgressLog {
  id: string;
  date: string;
  periodType: ConstructionPeriodType;
  periodLabel: string; // Örn: "12. Hafta", "Ekim 2026 Bülteni"
  title: string;
  overallProgress: number; // %
  completedWork: string; // Bu periyotta tamamlanan imalatlar
  plannedNextWork: string; // Önümüzdeki periyotta yapılacak işler
  workDaysCount?: number; // Şantiye aktif çalışma günü
  weatherStatus?: string; // Hava ve zemin koşulları
  photoUrls?: string[]; // Şantiye fotoğrafları (data URL veya link)
  isSharedWithClients?: boolean;
}

export interface ClientNotificationDraft {
  channel: 'whatsapp' | 'sms' | 'email';
  recipientType: 'all' | 'individual';
  selectedFlatId?: number;
  recipientName?: string;
  recipientPhone?: string;
  templateType: 'weekly' | 'monthly' | 'milestone' | 'custom';
  messageSubject?: string;
  messageBody: string;
}

export interface ConstructionProgressProjectState {
  projectAddress: string;
  contractDate: string; // Teklif kabul / Sözleşme tarihi
  startDate: string; // Şantiye başlama tarihi
  plannedCompletionDate: string; // Planlanan teslim tarihi
  actualCompletionDate?: string;
  isOfferAccepted: boolean;
  overallProgress: number; // 0 - 100
  stages: ConstructionStage[];
  logs: ConstructionProgressLog[];
  lastUpdated: string;
}

export type SubcontractorPaymentType = 'cash' | 'bank' | 'check' | 'other';

export interface SubcontractorPayment {
  id: string;
  date: string;
  amount: number;
  paymentType: SubcontractorPaymentType;
  paymentTypeLabel: string;
  description: string;
}

export interface Subcontractor {
  id: string;
  name: string;
  trade: string;
  contactPerson: string;
  phone: string;
  contractAmount: number;
  contractDate: string;
  startDate: string;
  endDatePlanned: string;
  progressPercent: number;
  status: 'not_started' | 'in_progress' | 'completed' | 'paused';
  payments: SubcontractorPayment[];
  notes?: string;
}

// -------------------------------------------------------------
// MÜTEAHHİT YÖNETİM MERKEZİ (CRM, CARİ & FİNANS) ŞEMALARI
// -------------------------------------------------------------

export type CRMContactRole = 'landowner' | 'buyer' | 'subcontractor' | 'supplier' | 'consultant';

export type ProposalStatus =
  | 'draft'
  | 'in_review'
  | 'presented'
  | 'accepted'
  | 'rejected'
  | 'contracted'
  | 'active_site'
  | 'archived';

// -------------------------------------------------------------
// TEKLİF SÜRÜM, KİMLİK VE MÜŞTERİ VERİ SINIRI (CUSTOMER PAYLOAD)
// -------------------------------------------------------------

export interface OfferStatusHistoryEntry {
  fromStatus: ProposalStatus;
  toStatus: ProposalStatus;
  changedAt: string; // ISO 8601
  note?: string;
}

export interface CustomerOfferBranding {
  companyName: string;
  legalName: string;
  slogan: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  taxInfo: string;
  bankName: string;
  iban: string;
  logoBase64: string;
  stampBase64: string;
  authorizedPerson: string;
  authorizedTitle: string;
  authorizedChamberNo: string;
  authorizedPerson2: string;
  authorizedTitle2: string;
  authorizedChamberNo2: string;
  visibility: {
    showLogo: boolean;
    showLegal: boolean;
    showSlogan: boolean;
    showTagline: boolean;
    showPhone: boolean;
    showEmail: boolean;
    showWebsite: boolean;
    showAddress: boolean;
    showTax: boolean;
    showBank: boolean;
    showFirstAuth: boolean;
    showFirstAuthChamber: boolean;
    showSecondAuth: boolean;
    showSecondAuthChamber: boolean;
    showStamp: boolean;
  };
}

export interface CustomerOfferLandownerRow {
  id: string;
  displayName: string;
  sharePercent: number;
  landShareArea: number;
  existingUnitInfo: string;
  assignedUnitsSummary: string;
  specialAgreement: string;
  assignedUnitCount?: number;
  totalAssignedGrossArea?: number;
  usedGrantAmount?: number;
  usedCreditAmount?: number;
  totalNetRemainingDebt?: number;
  totalMonthlyInstallment?: number;
}

export interface CustomerOfferUnitRow {
  id: number;
  displayLabel: string;
  floorLabel: string;
  unitTypeLabel: string;
  grossArea: number;
  netArea: number;
  allocationType: 'contractor' | 'owner_assigned' | 'owner_pending';
  allocationBadge: string;
  netRemainingDebt?: number; // Yalnızca nakit/hakedişli modelde malik birimi için
  ownerName?: string;
  multiFloorLabel?: string;
  grantStatusLabel?: string;
}

export interface CustomerOfferInnovativeOption {
  id: string;
  icon: string;
  title: string;
  included: boolean;
  statusLabel: string;
  description: string;
  scopeBadge?: string;
}

export interface CustomerOfferDualFeature {
  id: string;
  name: string;
  icon: string;
  baseIncluded: boolean;
  baseSpec: string;
  plusIncluded: boolean;
  plusSpec: string;
}

export interface CustomerOfferDualData {
  baseTitle: string;
  plusTitle: string;
  customerBaseGrandTotal: number;
  customerPlusGrandTotal: number;
  customerFlatDelta: number;
  customerTotalCostDiff: number;
  customerBaseFlatShare: number;
  customerPlusFlatShare: number;
  customerBaseShopShare: number;
  customerPlusShopShare: number;
  customerBaseNetDebtPerFlat: number;
  customerPlusNetDebtPerFlat: number;
  hasShops: boolean;
  features: CustomerOfferDualFeature[];
}

export interface CustomerOfferImageAttachment {
  url: string;
  caption: string;
}

/**
 * Müşteriye sunulan tüm teklif çıktılarının (React önizleme, PDF, yazdırma, HTML, WhatsApp)
 * TEK ve ZORUNLU veri sınırıdır.
 * İç maliyet (subTotalCost, birim donanım maliyetleri), kâr oranı/tutarı, enflasyon tamponu,
 * şirket içi gizli notlar ve dahili teşhis verileri bu şemada yapısal olarak YER ALMAZ.
 */
export interface CustomerOfferPayload {
  schemaVersion: 1;
  branding: CustomerOfferBranding;
  identity: {
    proposalNumber: string;
    createdAt: string;
    proposalDateFormatted: string;
    validityDays: number;
    validUntil: string;
    validUntilFormatted: string;
    version: number;
    status: ProposalStatus;
  };
  project: {
    projectName: string;
    projectAddress: string;
    isContractorShareModel: boolean;
    modelTitle: string;
    supportModelTitle: string;
    landArea: number;
    baseArea: number;
    taksText: string;
    kaksText: string;
    floorCount: number;
    flatsPerFloor: number;
    floorStructureShort: string;
    floorStructureDetailed: string;
    unitBreakdownShort: string;
    totalArea: number;
    finalMonths: number;
    hasGroundFloorShop: boolean;
    shopUnitsCount: number;
    normalUnitsCount: number;
    mansardUnitsCount: number;
    avgShopArea: number;
    avgNormalArea: number;
    avgMansardArea: number;
    basementShopUnitsCount?: number;
    basementFlatUnitsCount?: number;
    avgBasementUnitArea?: number;
    hasZoningOrIncentiveBonus?: boolean;
  };
  sharing: {
    totalUnitCount: number;
    totalAllocatedArea: number;
    ownerUnitsCount: number;
    ownerAllocatedArea: number;
    ownerSharePercent: number;
    contractorUnitsCount: number;
    contractorAllocatedArea: number;
    contractorSharePercent: number;
    landowners: CustomerOfferLandownerRow[];
    units: CustomerOfferUnitRow[];
  };
  pricing: {
    grandTotal: number;
    constructionScopeAmount: number;
    permitAndConsultancyAmount: number;
    displayFlatUnitPrice: number;
    displayShopUnitPrice: number;
    avgFlatShare: number;
    firstOwnerNetDebt: number;
    firstOwnerMonthlyInstallment: number;
    paymentPlanType: 'stages' | 'installments' | 'hybrid';
    paymentPlanLabel: string;
    installmentCount: number;
    parkingFeeMode: 'included' | 'excluded' | 'none';
    parkingFeeActual: number;
    parkingFeePerFlat: number;
    parkingDeficientSpaces: number;
    parkingBirimBedeli: number;
  };
  presentation: {
    mode: 'single' | 'dual';
    showIntroPresentation: boolean;
    introText: string;
    showCompanyHistory: boolean;
    companyHistoryText: string;
    completedProjects: string[];
    companyMission: string;
    companyVision: string;
    showProposalHeader: boolean;
    showVisionCards: boolean;
    showTechnicalSummary: boolean;
    showQualityStandards: boolean;
    showInnovativeOptions: boolean;
    showDualOfferMatrix: boolean;
    showFinancialSummary: boolean;
    showPaymentTimeline: boolean;
    showInflationGuaranteeNotice: boolean;
    inflationNoticeTitle: string;
    inflationNoticeText: string;
    showLegalTaahhut: boolean;
    showContractorSignature: boolean;
  };
  innovativeOptions: CustomerOfferInnovativeOption[];
  dualOffer: CustomerOfferDualData | null;
  publicNotes: string;
  additionalClauses: string[];
  commitments?: {
    warrantyStructureYears: number;
    warrantyFinishYears: number;
    warrantyMechanicalYears: number;
    delayPenaltyText: string;
    concreteGradeLabel: string;
    steelTypeLabel: string;
  };
  attachments: CustomerOfferImageAttachment[];
}

export interface OfferVersionSnapshot {
  version: number;
  proposalNumber: string;
  createdAt: string;
  validUntil: string;
  status: ProposalStatus;
  summaryNote?: string;
  grandTotal: number;
  presentationMode: 'single' | 'dual';
  customerPayload: CustomerOfferPayload;
}

export interface OfferMeta {
  proposalNumber: string;
  createdAt: string;       // ISO 8601
  validityDays: number;    // Varsayılan: 30
  validUntil: string;      // ISO 8601
  currentVersion: number;  // Varsayılan: 1
  internalNotes?: string;  // YALNIZCA FİRMA İÇİ — müşteri çıktısına ASLA aktarılmaz
  versions?: OfferVersionSnapshot[];
  statusHistory?: OfferStatusHistoryEntry[];
}

export type ContractDelayPenaltyMode = 'market_rent' | 'fixed_monthly' | 'daily_rate';

export interface ContractCustomClause {
  id: string;
  title: string;
  body: string;
}

export interface ContractConfig {
  evacuationDays?: number;
  delayPenaltyMode?: ContractDelayPenaltyMode;
  delayPenaltyAmount?: number;
  warrantyStructureYears?: number;
  warrantyFinishYears?: number;
  warrantyMechanicalYears?: number;
  authorizedCourt?: string;
  paymentGraceDays?: number;
  workStopDays?: number;
  deedTransferStages?: [number, number, number, number, number];
  securityRetentionPercent?: number;
  disabledArticleIds?: string[];
  customClauses?: ContractCustomClause[];
}

export interface UnifiedCRMContact {
  id: string;
  name: string;
  companyName?: string;
  role: CRMContactRole;
  roleLabel: string;
  phone: string;
  email?: string;
  address?: string;
  taxNumber?: string;
  taxOffice?: string;
  iban?: string;
  associatedProjectAddress?: string;
  totalReceivable?: number; // Müteahhitten alacak / Borç bakiyesi (₺)
  totalPayable?: number;    // Müteahhide ödenecek bakiye (₺)
  notes?: string;
  createdAt: string;
}

export type ProjectLifecycleStatus = 
  | 'lead'          // Ön Görüşme / Keşif Aşaması
  | 'feasibility'   // Fizibilite & Maliyet Hesabı
  | 'proposal'      // Teklif Verildi / Karar Bekleniyor
  | 'contracted'    // Sözleşme İmzalandı / Ruhsat Sürecinde
  | 'active_site'   // Aktif Şantiye / İnşaat Yapımında
  | 'completed'     // İskan Alındı / Teslim Edildi (Referans)
  | 'archived';     // Arşivlendi

export interface UnifiedContractorProject {
  id: string;
  version: string;
  title: string;
  projectAddress: string;
  status: ProjectLifecycleStatus;
  statusLabel: string;
  customerName?: string;
  customerPhone?: string;
  createdAt: string;
  updatedAt: string;
  params: ProjectParams;
  results: CalculationResult;
  buildingModel?: BuildingModelParams;
  construction?: ConstructionProgressProjectState;
}

