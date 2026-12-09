import React, { useState, useRef, useEffect } from 'react';
import { CheckCircle2, ShieldCheck, FileText, FileSpreadsheet, Copy, Search, X } from 'lucide-react';
import { ProjectParams, CalculationResult, AppTheme } from '../types';
import { exportHtmlToPdf, printHtmlContent } from '../utils/pdfExport';
import { cloneElementToStandaloneHtml } from '../utils/printDocumentSections';
import { PrintAndPdfButtons } from './PrintAndPdfButtons';
import { Logo } from './Logo';
import { getRoofInfo, getRoomTypeDescription } from '../utils/roofUtils';
import {
  getSelectedSpecificationComfortFeatures,
  formatSpecificationBasementSummary,
  formatSpecificationUnitLabels,
  SPECIFICATION_EMPTY_COMFORT_MESSAGE,
} from '../utils/workflowConsistencyUtils';
import {
  getCantileverDirectionLabel,
  getFloorAreaDistributionSummary,
  getSpecificationFlatConsentStatus,
  resolveCompanyStampSrc,
} from '../utils/cfoAndReportHelpers';
import { useCompanyProfile } from '../context/CompanyProfileContext';

const structuralMaterialsClause = 'Beton ve donatı çeliği, ilgili taşıyıcı eleman için onaylı statik projede belirtilen malzeme sınıflarına uygun olarak kullanılacaktır.';

interface SpecificationTabProps {
  params: ProjectParams;
  results: CalculationResult;
  theme?: AppTheme;
}

export const SpecificationTab: React.FC<SpecificationTabProps> = ({
  params,
  results,
  theme = 'light',
}) => {
  const { profile } = useCompanyProfile();
  const [activeTab, setActiveTab] = useState<'common' | 'project'>('project');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedStatus, setCopiedStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const specContainerRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  // Boundary checks for mathematical metrics to prevent negative or NaN values
  const safeBaseArea = Math.max(0, results.baseArea || 0);
  const safeTotalArea = Math.max(0, results.totalArea || 0);
  const safeFlatCount = Math.max(0, results.flatCount || 0);
  const safeShopCount = Math.max(0, params.shopCount || 0);
  const safeFloorCount = Math.max(1, params.floorCount || 1);
  const safeAddress = params.projectAddress?.trim() || 'İstanbul (Adres Belirtilmemiş)';

  // Authorizations print toggles
  const showFirstAuth = profile.printOptions?.showFirstAuthorized !== false && !!profile.authorizedPerson;
  const showFirstAuthChamber = profile.printOptions?.showFirstAuthorizedChamber !== false && !!(profile.authorizedChamberNo || profile.authorizedChamber);
  const showSecondAuth = profile.printOptions?.showSecondAuthorized === true && !!profile.authorizedPerson2;
  const showSecondAuthChamber = profile.printOptions?.showSecondAuthorizedChamber !== false && !!(profile.authorizedChamberNo2 || profile.authorizedChamber2);

  const companyLegalName = profile.legalName || profile.companyName || 'AB YAPI MÜTEAHHİTLİK';
  const companyStampSrc = resolveCompanyStampSrc(profile);

  const specTitle = 'KENTSEL DÖNÜŞÜM ORTAK TEKNİK ŞARTNAMESİ';
  const projectTitle = 'PROJEYE ÖZEL KENTSEL DÖNÜŞÜM YAPIM ŞARTNAMESİ';

  const currentRoof = getRoofInfo(params.roofType);
  const currentRoom = getRoomTypeDescription(params.roomType);
  const selectedComfortFeatures = getSelectedSpecificationComfortFeatures(params, results);
  const basementSummary = formatSpecificationBasementSummary(params);
  const floorDistributionSummary = getFloorAreaDistributionSummary(params, results);
  const totalUnitsDisplay = results.unitBreakdown?.detailedLabel || (params.hasGroundFloorShop
    ? `${safeFlatCount + (safeShopCount || 1)} Adet, ${safeFlatCount} Daire, ${safeShopCount || 1} Dükkan`
    : `${safeFlatCount} Adet, ${safeFlatCount} Daire, 0 Dükkan`);

  const handleExportPdf = async (filteredHtml?: string) => {
    const html = filteredHtml ?? generateSpecHtml();
    if (!html) return;
    const isCommon = activeTab === 'common';
    const safeAddr = safeAddress.replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g, '_').slice(0, 25);
    const safeName = profile.companyName.replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g, '_');
    const fileName = isCommon
      ? `${safeName}_Ortak_Teknik_Sartname_${new Date().toISOString().slice(0, 10)}.pdf`
      : `${safeName}_Projeye_Ozel_Teknik_Sartname_${safeAddr}_${new Date().toISOString().slice(0, 10)}.pdf`;
    await exportHtmlToPdf(html, fileName);
  };

  const handlePrint = (filteredHtml?: string) => {
    const html = filteredHtml ?? generateSpecHtml();
    if (!html) return;
    const safeName = profile.companyName.replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g, '_');
    const docTitle = activeTab === 'common'
      ? `${safeName}_Ortak_Teknik_Sartname`
      : `${safeName}_Projeye_Ozel_Sartname_${safeAddress}`;
    printHtmlContent(html, docTitle);
  };

  const handleCopyToClipboard = async () => {
    if (!specContainerRef.current) return;
    const textContent = specContainerRef.current.innerText;
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(textContent);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = textContent;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    setCopiedStatus(copied ? 'copied' : 'error');
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedStatus('idle');
      copyTimerRef.current = null;
    }, 2500);
  };

  // Helper to highlight search keywords dynamically
  const highlightText = (text?: string | null) => {
    const safeText = text ?? '';
    if (!safeText || !searchQuery.trim()) return safeText;
    const parts = safeText.split(new RegExp(`(${searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
    return parts.map((part, i) =>
      part.toLowerCase() === searchQuery.toLowerCase() ? (
        <mark key={i} className="bg-amber-200 text-amber-900 rounded font-semibold px-0.5">
          {part}
        </mark>
      ) : (
        part
      )
    );
  };

  const generateSpecHtml = () => {
    const source = specContainerRef.current;
    if (!source) return '';
    return cloneElementToStandaloneHtml(
      source,
      activeTab === 'common' ? specTitle : projectTitle
    );
  };

  const controlsBarBg = isDark
    ? 'bg-slate-900 border-slate-700 text-slate-100 shadow-xs'
    : isGray
    ? 'bg-slate-100 border-slate-300 text-slate-900 shadow-xs'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs';

  const controlsTitle = isDark ? 'text-white' : 'text-slate-900';
  const controlsMuted = isDark ? 'text-slate-400' : 'text-slate-500';
  const controlsDivider = isDark ? 'border-slate-700' : 'border-slate-200/80';
  const tabSwitchContainer = isDark
    ? 'bg-slate-800 border-slate-700'
    : isGray
    ? 'bg-slate-200/90 border-slate-300'
    : 'bg-slate-200/70 border-slate-300/80';

  const searchInputClass = isDark
    ? 'border-slate-700 bg-slate-800 text-slate-100 placeholder:text-slate-400 focus:bg-slate-800'
    : 'border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:bg-white';

  const renderSignatureBlock = () => (
    <div
      data-print-section="signatures"
      data-print-label="İmza ve Onay Bloğu"
      className="grid grid-cols-2 gap-8 pt-8 px-4 text-xs text-slate-700 border-t border-slate-200"
    >
      <div className="text-center border-r border-dashed border-slate-300 pr-4">
        <p className="font-bold mb-10 text-slate-900">KAT MALİKLERİ ONAYI</p>
        <div className="h-10 border-b border-slate-300 mx-8 mb-2" />
        <p className="text-slate-500 text-[10px] font-mono tabular-nums">Tarih: {new Date().toLocaleDateString('tr-TR')}</p>
      </div>

      <div className="text-center pl-4 relative">
        <p className="font-bold mb-1 text-slate-900">YÜKLENİCİ FİRMA KAŞE / İMZA</p>
        <p className="text-[11px] text-slate-600 mb-2 leading-tight">
          {companyLegalName}
        </p>

        <div className="flex items-center justify-center gap-4 min-h-[45px] relative my-1">
          {companyStampSrc && (
            <img
              src={companyStampSrc}
              alt="Firma Kaşe ve İmza"
              referrerPolicy="no-referrer"
              className="max-h-12 object-contain absolute opacity-85 z-10 pointer-events-none"
            />
          )}
          {showFirstAuth && profile.authorizedPerson && (
            <div className="relative z-0">
              <p className="font-bold text-slate-900 text-xs">{profile.authorizedPerson}</p>
              <p className="text-[10px] text-indigo-700">{profile.authorizedTitle}</p>
              {showFirstAuthChamber && (profile.authorizedChamberNo || profile.authorizedChamber) && (
                <p className="text-[9px] text-slate-500 font-mono">{profile.authorizedChamberNo || profile.authorizedChamber}</p>
              )}
            </div>
          )}
          {showSecondAuth && profile.authorizedPerson2 && (
            <div className="relative z-0 border-l border-slate-200 pl-3">
              <p className="font-bold text-slate-900 text-xs">{profile.authorizedPerson2}</p>
              <p className="text-[10px] text-emerald-700">{profile.authorizedTitle2}</p>
              {showSecondAuthChamber && (profile.authorizedChamberNo2 || profile.authorizedChamber2) && (
                <p className="text-[9px] text-slate-500 font-mono">{profile.authorizedChamberNo2 || profile.authorizedChamber2}</p>
              )}
            </div>
          )}
        </div>

        <div className="h-6 border-b border-slate-300 mx-8 mb-2" />
        <p className="text-slate-500 text-[10px] font-mono tabular-nums">Tarih: {new Date().toLocaleDateString('tr-TR')}</p>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Top Controls Bar */}
      <div className={`p-5 rounded-2xl border print:hidden space-y-4 ${controlsBarBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className={`font-semibold text-sm ${controlsTitle}`}>
              {activeTab === 'common' ? 'Ortak Teknik Şartname Belgesi' : 'Projeye Özel Teknik Şartname'}
            </h3>
            <p className={`text-xs mt-0.5 ${controlsMuted}`}>
              {activeTab === 'common'
                ? 'Kentsel dönüşüm bina yapımında esnek ve standart teknik kriterler şartnamesi'
                : 'Projenin geometrik, metraj ve mühendislik detaylarını içeren dinamik şartname'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Tab Switcher */}
            <div className={`flex p-1 rounded-xl border ${tabSwitchContainer}`} role="group" aria-label="Şartname türü seçimi">
              <button
                type="button"
                aria-pressed={activeTab === 'common'}
                onClick={() => setActiveTab('common')}
                className={`min-h-9 flex items-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  activeTab === 'common'
                    ? isDark
                      ? 'bg-slate-700 text-white shadow-xs'
                      : 'bg-white text-indigo-700 shadow-xs'
                    : isDark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Ortak Şartname</span>
              </button>
              <button
                type="button"
                aria-pressed={activeTab === 'project'}
                onClick={() => setActiveTab('project')}
                className={`min-h-9 flex items-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  activeTab === 'project'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Projeye Özel Şartname</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyToClipboard}
              className={`min-h-10 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold shadow-xs border whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                copiedStatus === 'copied'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : copiedStatus === 'error'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
              }`}
            >
              {copiedStatus === 'copied' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {copiedStatus === 'copied'
                  ? 'Metin Kopyalandı'
                  : copiedStatus === 'error'
                  ? 'Kopyalanamadı'
                  : 'Metni Kopyala'}
              </span>
            </button>

            <PrintAndPdfButtons
              onExportPdf={handleExportPdf}
              onPrint={handlePrint}
              getHtmlContent={generateSpecHtml}
              documentTitle={activeTab === 'common' ? 'Ortak Teknik Şartname' : 'Projeye Özel Teknik Şartname'}
              theme={theme}
            />
          </div>
        </div>

        {/* Search Bar */}
        <div className={`flex flex-wrap items-center gap-3 pt-3 border-t ${controlsDivider}`}>
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Teknik şartname metninde ara"
              placeholder="Şartnamede ara (örn: beton, asansör, mantolama, çatı, seramik)..."
              className={`w-full min-h-10 text-xs pl-9 pr-9 py-2 rounded-xl border focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors ${searchInputClass}`}
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Arama metnini temizle"
                onClick={() => setSearchQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          {searchQuery && (
            <span className={`text-xs font-medium ${controlsMuted}`} role="status">
              Kelime vurgulama aktif
            </span>
          )}
        </div>
      </div>

      {/* RENDER ACTIVE TAB BODY */}
      <div ref={specContainerRef}>
      {activeTab === 'common' ? (
        /* COMMON SPECIFICATION DOCUMENT */
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-6 sm:p-10 text-xs leading-relaxed text-slate-800 print:border-none print:shadow-none print:p-0">
          
          {/* Corporate Header Bar */}
          <div
            data-print-section="header"
            data-print-label="Firma Anteti ve Şartname Başlığı"
            data-print-required="true"
            className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-slate-200 pb-5 mb-6 print:border-slate-300"
          >
            <div className="flex items-center gap-3">
              <Logo size="lg" variant="full" theme="light" />
            </div>
            <div className="text-center sm:text-right">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 uppercase tracking-wide">
                {highlightText(specTitle)}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                Tarih: {results.calculatedAt || new Date().toLocaleDateString('tr-TR')} | Belge No: {profile.companyName}-{new Date().getFullYear()}/TŞ-01
              </p>
              <p className="text-[10px] text-slate-600 font-medium mt-0.5">
                {companyLegalName} | Kentsel Dönüşüm Ortak Teknik Standartları
              </p>
            </div>
          </div>

          {/* Content Modules */}
          <div className="space-y-8">
            {/* SECTION 01 */}
            <div data-print-section="common_01" data-print-label="01. Kaba Yapı, Zemin ve Statik" className="space-y-4">
              <h3 className="font-extrabold text-indigo-950 text-xs sm:text-sm border-b-2 border-slate-200 pb-1.5 uppercase tracking-wide flex items-center gap-1.5">
                <span className="text-indigo-600 font-mono">01.</span> {highlightText('KABA YAPI, ZEMİN VE STATİK KRİTERLERİ')}
              </h3>
              
              <div className="pl-1 sm:pl-3 space-y-4">
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 border-l-2 border-indigo-600 pl-2.5 text-xs">
                    {highlightText('Zemin Etüdü ve Statik Projelendirme')}
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>{highlightText('Zemin etütleri ruhsat aşamasında yetkili zemin mekaniği firmalarına yaptırılarak ilgili belediyeye onaylattırılacaktır.')}</li>
                    <li>{highlightText('Statik hesaplamalar; zemin emniyet gerilmeleri ve yürürlükteki Deprem Yönetmeliği esas alınarak hazırlanacaktır.')}</li>
                  </ul>
                  <div className="bg-indigo-50/40 border border-indigo-200/80 rounded-xl p-3 text-[11px] text-slate-800 leading-relaxed mt-2">
                    <span className="font-bold text-indigo-900">{highlightText('Proje Çeşitliliği / Esneklik:')}</span> {highlightText('Parsel oturum alanına ve zemin sınıfına (Z1-Z5) bağlı olarak temel tipi (Radye Jeneral, İyileştirmeli veya projeye göre gerekli görüldüğünde kuyu temel sistemleri) statik gerekler doğrultusunda farklılık gösterebilir.')}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 text-xs">
                    {highlightText('Betonarme Taşıyıcı Sistem ve Malzemeler')}
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>{highlightText('Binanın taşıyıcı sistemi betonarme karkas olup, en son deprem yönetmeliğine uygun projelendirilecektir.')}</li>
                    <li>{highlightText(structuralMaterialsClause)}</li>
                    <li>{highlightText('Beton döküm test sonuçları paydaşlara sunulacaktır.')}</li>
                  </ul>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 text-xs">
                    {highlightText('Su Yalıtımı ve Drenaj Sistemleri')}
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>{highlightText('Temel ve toprak altı bodrum perdelerinde bina ömrünü korumak amacıyla su yalıtımı (bohçalama veya uygun perde yalıtımları) uygulanacaktır.')}</li>
                    <li>{highlightText('Perde duvarlarda yalıtımı korumak amacıyla yüksek dansite XPS levhalar ve drenaj levhaları konumlandırılacaktır.')}</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* SECTION 02 */}
            <div data-print-section="common_02" data-print-label="02. Duvarlar ve Çatı İmalatları" className="space-y-4">
              <h3 className="font-extrabold text-indigo-950 text-xs sm:text-sm border-b-2 border-slate-200 pb-1.5 uppercase tracking-wide flex items-center gap-1.5">
                <span className="text-indigo-600 font-mono">02.</span> {highlightText('DUVARLAR VE ÇATI İMALAT ÇEŞİTLİLİKLERİ')}
              </h3>
              
              <div className="pl-1 sm:pl-3 space-y-4">
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 border-l-2 border-indigo-600 pl-2.5 text-xs">
                    {highlightText('Bölücü Duvarlar ve Ses / Isı Yalıtımı')}
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>{highlightText('Dış duvarlar ve ıslak hacim duvarları projesine uygun tuğla veya yalıtımlı blok elemanlarla örülecektir.')}</li>
                  </ul>
                  <div className="bg-indigo-50/30 border border-slate-200 border-l-4 border-l-indigo-600 rounded-xl p-3 text-[11px] text-slate-800 leading-relaxed mt-2">
                    <span className="font-bold text-indigo-900">{highlightText('Proje Çeşitliliği / Esneklik:')}</span> {highlightText('Duvar kalınlıkları (8.5 cm, 13.5 cm) ve iki daire arası ses/ısı yalıtım detayları (çift duvar uygulaması veya akustik tuğla/taş yünü yalıtım katmanları); mimari akslara ve akustik yönetmelik gereksinimlerine göre her projede farklılık gösterebilir. Kesin bir tek tip duvar detayı dayatılmaz.')}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 border-l-2 border-indigo-600 pl-2.5 text-xs">
                    {highlightText('Çatı Konstrüksiyonu ve Yalıtım Detayları')}
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>{highlightText('Çatı sistemleri onaylı mimari projeye uygun olarak çelik veya ahşap karkas konstrüksiyon şeklinde imal edilecektir.')}</li>
                    <li>{highlightText('Çatı kaplamasında OSB, su yalıtım membranı ve shingle / kenet sac alternatifleri projenin mimari çizgisine göre uygulanacaktır. Isı yalıtımı için taş yünü veya poliüretan köpük sistemleri tercih edilecektir.')}</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* SECTION 03 */}
            <div data-print-section="common_03" data-print-label="03. Dış Cephe ve Doğramalar" className="space-y-4">
              <h3 className="font-extrabold text-indigo-950 text-xs sm:text-sm border-b-2 border-slate-200 pb-1.5 uppercase tracking-wide flex items-center gap-1.5">
                <span className="text-indigo-600 font-mono">03.</span> {highlightText('DIŞ CEPHE VE DOĞRAMA ÇEŞİTLİLİKLERİ')}
              </h3>
              
              <div className="pl-1 sm:pl-3 space-y-4">
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 border-l-2 border-indigo-600 pl-2.5 text-xs">
                    {highlightText('Dış Cephe Mantolama ve Tasarım')}
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>{highlightText('Bina dış cepheleri ısı yalıtım projesi (BEP) değerlerini sağlayacak kalınlık ve yoğunlukta mantolama (EPS veya Taşyünü) ile kaplanacaktır.')}</li>
                    <li>{highlightText('Belediye onaylı dış cephe renk ve kompozit/dekoratif kaplama alternatifleri uygulanarak üst segment dış cephe boyaları tercih edilecektir.')}</li>
                  </ul>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 border-l-2 border-indigo-600 pl-2.5 text-xs">
                    {highlightText('Doğramalar ve Cam Sistemleri')}
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>{highlightText('Pencereler ve balkon kapıları projenin mimari rengine uyumlu üst segment PVC doğrama (Egepen, Fıratpen, Pimapen veya muadili) olacaktır.')}</li>
                    <li>{highlightText('Camlar konfor ısıcam (çift cam kombinasyonları) olarak uygulanacak, Fransız balkon önlerinde projeye uygun lamine/temperli cam korkuluklar yer alacaktır.')}</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* SECTION 04 */}
            <div data-print-section="common_04" data-print-label="04. İç Mekân, Kaplama ve Donatılar" className="space-y-4">
              <h3 className="font-extrabold text-indigo-950 text-xs sm:text-sm border-b-2 border-slate-200 pb-1.5 uppercase tracking-wide flex items-center gap-1.5">
                <span className="text-indigo-600 font-mono">04.</span> {highlightText('İÇ MEKÂN, KAPLAMA VE DONATI SEÇENEKLERİ')}
              </h3>
              
              <div className="pl-1 sm:pl-3 space-y-4">
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 border-l-2 border-indigo-600 pl-2.5 text-xs">
                    {highlightText('Zeminler ve İç Yüzeyler')}
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>{highlightText('Salon ve odalarda 1. sınıf laminat parke (AGT, Çamsan, Terraclick veya muadili), antre ve mutfakta 1. sınıf granit/seramik kaplama kullanılacaktır.')}</li>
                    <li>{highlightText('Duvarlar alçı sıva üzeri su bazlı silinebilir saten boya ile tamamlanacak, ıslak hacimlerde 1. sınıf seramik kaplama tercih edilecektir.')}</li>
                  </ul>
                  <div className="bg-indigo-50/30 border border-slate-200 border-l-4 border-l-indigo-600 rounded-xl p-3 text-[11px] text-slate-800 leading-relaxed mt-2">
                    <span className="font-bold text-indigo-900">{highlightText('Proje Çeşitliliği / Esneklik:')}</span> {highlightText('Daire sahiplerine sunulacak renk, ebat (örn. 60x60 veya 60x120 seramik) ve model alternatifleri; projenin konseptine ve o dönemsel üretici kataloglarına göre çeşitlilik arz edebilir.')}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 border-l-2 border-indigo-600 pl-2.5 text-xs">
                    {highlightText('Mutfak, Banyo ve İç Kapılar')}
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>{highlightText('Mutfak dolapları gövde MDF, kapaklar Highgloss veya Lake; tezgahlar ise 1. sınıf granit/kuvars esaslı malzemeden yapılacaktır.')}</li>
                    <li>{highlightText('Banyolarda gömme rezervuar, TSE belgeli armatürler, duşakabin ve suya dayanıklı banyo dolabı uygulanacaktır. İç kapılar PVC kaplamalı veya Lake ahşap kapı olacaktır.')}</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* SECTION 05 */}
            <div data-print-section="common_05" data-print-label="05. Mekanik, Elektrik ve Asansör" className="space-y-4">
              <h3 className="font-extrabold text-indigo-950 text-xs sm:text-sm border-b-2 border-slate-200 pb-1.5 uppercase tracking-wide flex items-center gap-1.5">
                <span className="text-indigo-600 font-mono">05.</span> {highlightText('MEKANİK, ELEKTRİK VE ASANSÖR STANDARTLARI')}
              </h3>
              
              <div className="pl-1 sm:pl-3 space-y-4">
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 border-l-2 border-indigo-600 pl-2.5 text-xs">
                    {highlightText('Asansör Sistemlerinde Esneklik')}
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>{highlightText('Binaya tesis edilecek asansörler; ilgili belediye imar mevzuatına, Asansör Yönetmeliği\'ne ve TSE standartlarına tam uygun, yeşil etiketli olacaktır.')}</li>
                  </ul>
                  <div className="bg-indigo-50/30 border border-slate-200 border-l-4 border-l-indigo-600 rounded-xl p-3 text-[11px] text-slate-800 leading-relaxed mt-2">
                    <span className="font-bold text-indigo-900">{highlightText('Proje Çeşitliliği / Esneklik:')}</span> {highlightText('Asansörün kişi kapasitesi, taşıma tonajı (örn. 630 kg / 8 kişilik veya parsele/binaya özel mimari kuyu boyutlarına göre 4-6 kişilik alternatifler) ve kabin tasarımı; her binanın arsa oturumuna, kat sayısına ve ruhsat projesine göre değişkenlik gösterir. Sabit bir kişi sayısı dayatılmaz.')}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 border-l-2 border-indigo-600 pl-2.5 text-xs">
                    {highlightText('Isıtma, Elektrik ve Güvenlik Altyapısı')}
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>{highlightText('Her bağımsız bölümde bağımsız kombili doğalgaz ısıtma altyapısı, radyatörler ve klima tesisat altyapısı bulunacaktır.')}</li>
                    <li>{highlightText('Tüm elektrik tesisatında TSE belgeli kablolar, kaçak akım röleleri, merkezi uydu ve fiber internet altyapısı kurulacaktır.')}</li>
                    <li>{highlightText('Audio marka görüntülü diafon sistemi ve bina çevresi güvenlik kamera altyapısı tesis edilecektir.')}</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* SECTION 06 */}
            <div data-print-section="common_06" data-print-label="06. Yıkım ve Uygulama Esasları" className="space-y-4">
              <h3 className="font-extrabold text-indigo-950 text-xs sm:text-sm border-b-2 border-slate-200 pb-1.5 uppercase tracking-wide flex items-center gap-1.5">
                <span className="text-indigo-600 font-mono">06.</span> {highlightText('YIKIM VE UYGULAMA ESASLARI')}
              </h3>
              
              <div className="pl-1 sm:pl-3 space-y-4">
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 border-l-2 border-indigo-600 pl-2.5 text-xs">
                    {highlightText('Yıkım ve Proje Yönetimi')}
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-slate-600">
                    <li>{highlightText(`Eski binaların yıkımı, yasal ruhsatlar alındıktan sonra iş güvenliği kurallarına tam uygun olarak ${profile.companyName} güvencesiyle gerçekleştirilecektir. Hafriyat ve yıkım maliyetleri yükleniciye aittir.`)}</li>
                    <li>{highlightText('Tüm imalatlar onaylı mimari, statik ve tesisat projeleri ile yapı denetim denetiminde yürütülecektir. Yüklenici, kalite standardından ödün vermemek şartıyla eşdeğer muadil malzeme uygulama hakkına sahiptir.')}</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Kurumsal Onay */}
            <div
              data-print-section="common_approval"
              data-print-label="Kurumsal Onay Beyanı"
              className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-700 leading-relaxed mt-6"
            >
              <span className="font-bold text-slate-800 flex items-center gap-1.5 mb-1">
                <ShieldCheck className="w-4 h-4 text-slate-600" aria-hidden="true" />
                Kurumsal Onay:
              </span>
              İşbu Teknik Şartname, {profile.companyName} kentsel dönüşüm projelerinde uygulanacak asgari kalite standartlarını ve parsele özel projeye göre şekillenebilecek esnek yapısal çeşitlilikleri resmi olarak belirlemektedir.
            </div>

            {/* Signature Block */}
            {renderSignatureBlock()}
          </div>
        </div>
      ) : (
        /* PROJECT-SPECIFIC DYNAMIC SPECIFICATION */
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-6 sm:p-10 text-xs leading-relaxed text-slate-800 print:border-none print:shadow-none print:p-0">
          
          {/* Corporate Header Bar */}
          <div
            data-print-section="header"
            data-print-label="Firma Anteti ve Şartname Başlığı"
            data-print-required="true"
            className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-slate-200 pb-5 mb-6 print:border-slate-300"
          >
            <div className="flex items-center gap-3">
              <Logo size="lg" variant="full" theme="light" />
            </div>
            <div className="text-center sm:text-right">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 uppercase tracking-wide">
                {highlightText(projectTitle)}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                Tarih: {results.calculatedAt || new Date().toLocaleDateString('tr-TR')} | Belge No: {profile.companyName}-{new Date().getFullYear()}/TŞ-02
              </p>
              <p className="text-[10px] text-slate-600 font-medium mt-0.5">
                {companyLegalName} | Adres: {highlightText(safeAddress)}
              </p>
            </div>
          </div>

          <div className="space-y-8">
            {/* C-01 */}
            <div data-print-section="project_01" data-print-label="01. Proje Genel Metraj Künyesi">
              <h3 className="font-extrabold text-indigo-900 text-xs sm:text-sm border-b-2 border-slate-200 pb-1.5 uppercase tracking-wide flex items-center gap-1.5">
                <span className="text-indigo-600 font-mono">01.</span> {highlightText('PROJE GENEL METRAJ KÜNYESİ')}
              </h3>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Proje Konumu (Adres)</span>
                  <p className="text-xs font-semibold text-slate-800">{highlightText(safeAddress)}</p>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Yapı Sınıfı ve Standart</span>
                  <p className="text-xs font-semibold text-slate-800">
                    {params.buildingType === 'standard' ? 'Standart Konut (A Sınıfı)' : params.buildingType === 'luxury' ? 'Lüks Konut / Rezidans' : 'Ticari + Konut Karma Yapı'}
                  </p>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Bina Oturumu (Taban Alanı)</span>
                  <p className="text-xs font-semibold text-slate-800 font-mono">
                    {safeBaseArea.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} m²
                  </p>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Toplam Kapalı İnşaat Alanı</span>
                  <p className="text-xs font-semibold text-slate-800 font-mono">
                    {safeTotalArea.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} m²
                  </p>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <span className="block text-[10px] font-bold text-slate-500 uppercase">Kat Yapısı &amp; Dağılımı</span>
                  <p className="text-xs font-semibold text-slate-800">
                    {results.floorStructure?.detailedLabel || `${safeFloorCount} Katlı Yapı`}
                  </p>
                  <p className="text-[11px] text-slate-600 font-medium">
                    {highlightText(floorDistributionSummary)}
                  </p>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Bodrum Kat & Altyapı</span>
                  <p className="text-xs font-semibold text-slate-800">
                    {highlightText(basementSummary.shortSummary)}
                  </p>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Bağımsız Bölüm Sayısı</span>
                  <p className="text-xs font-semibold text-slate-800">{totalUnitsDisplay}</p>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Daire Tipi (Oda + Salon Sayısı)</span>
                  <p className="text-xs font-semibold text-indigo-600 font-bold font-mono">
                    {currentRoom}
                  </p>
                </div>
              </div>
            </div>

            {/* C-02 */}
            <div data-print-section="project_02" data-print-label="02. Taşıyıcı Sistem Malzemeleri">
              <h3 className="font-extrabold text-indigo-900 text-xs sm:text-sm border-b-2 border-slate-200 pb-1.5 uppercase tracking-wide flex items-center gap-1.5">
                <span className="text-indigo-600 font-mono">02.</span> {highlightText('TAŞIYICI SİSTEM MALZEMELERİ')}
              </h3>
              <p className="text-slate-600 text-xs mt-2">
                {highlightText(structuralMaterialsClause)}
              </p>
            </div>

            {/* C-03 */}
            <div data-print-section="project_03" data-print-label="03. Cephe, Dış Geometri ve Donanımlar">
              <h3 className="font-extrabold text-indigo-900 text-xs sm:text-sm border-b-2 border-slate-200 pb-1.5 uppercase tracking-wide flex items-center gap-1.5">
                <span className="text-indigo-600 font-mono">03.</span> {highlightText('CEPHE, DIŞ GEOMETRİ VE MİMARİ BİLEŞENLER')}
              </h3>
              <div className="mt-3 space-y-3">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-start justify-between gap-4">
                  <div>
                    <span className="block text-[10px] font-bold text-slate-400 uppercase">Konsol Çıkma (Tabla Çıkması)</span>
                    <p className="text-xs font-semibold text-slate-800 mt-0.5">
                      {params.hasCantilever 
                        ? `1. Kattan İtibaren Tabla Çıkması Mevcuttur.` 
                        : "Yapıda konsol çıkma planlanmamıştır, düz kütle şeklinde inşa edilecektir."}
                    </p>
                  </div>
                  {params.hasCantilever && (
                    <div className="text-right shrink-0">
                      <span className="block text-xs font-semibold text-indigo-700 font-mono tabular-nums">
                        Derinlik: {Math.max(0, params.cantileverDepth || 0)} m
                      </span>
                      <span className="block text-[11px] text-slate-600 mt-0.5">
                        Yön: {getCantileverDirectionLabel(params.cantileverDirection)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase">Mimari Çatı Konstrüksiyonu</span>
                      <span className="inline-block px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 font-semibold rounded text-[10px]">
                        {currentRoof.badge}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-indigo-900 mt-0.5">
                      {currentRoof.title}
                    </p>
                    <p className="text-[11px] text-slate-600 leading-relaxed pt-1">
                      {currentRoof.technicalSpecification}
                    </p>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Dış Cephe Isı Yalıtımı & Renk Paleti</span>
                  <p className="text-xs font-semibold text-slate-800 mt-0.5">
                    Proje ve kullanıcı onaylı renk kombinasyonları ({params.facadeColor || params.wallColor || 'Kullanıcı Tercihi Renk'}). Isı yalıtım yönetmeliği TS 825 standartlarına uygun <span className="font-semibold text-indigo-700">minimum 5 cm kalınlığında Karbonlu EPS/Taşyünü mantolama</span>, fileli sıva ve nefes alan silikonlu dış cephe boyası tatbikatı yapılacaktır.
                  </p>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">İç Mekân, Banyo & Konfor Donanımları</span>
                  {selectedComfortFeatures.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                      {selectedComfortFeatures.map((feature) => (
                        <div
                          key={feature.key}
                          className="p-2.5 bg-white rounded-xl border border-slate-200 space-y-1"
                        >
                          <span className="font-bold text-slate-800 block text-[11px]">
                            {feature.icon} {highlightText(feature.title)}
                          </span>
                          <p className="text-slate-600 text-[11px]">
                            {highlightText(feature.description)}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs font-medium text-slate-600 italic mt-0.5">
                      {highlightText(SPECIFICATION_EMPTY_COMFORT_MESSAGE)}
                    </p>
                  )}
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Bodrum Kat & Sığınak / Otopark Altyapısı</span>
                  <p className="text-xs font-semibold text-slate-800 mt-0.5">
                    {highlightText(basementSummary.detailedSummary)}
                  </p>
                </div>
              </div>
            </div>

            {/* C-04 */}
            <div data-print-section="project_04" data-print-label="04. Hak Sahibi Malikler Katılım Tablosu">
              <h3 className="font-extrabold text-indigo-900 text-xs sm:text-sm border-b-2 border-slate-200 pb-1.5 uppercase tracking-wide flex items-center gap-1.5">
                <span className="text-indigo-600 font-mono">04.</span> {highlightText('HAK SAHİBİ MALİKLER KATILIM TABLOSU')}
              </h3>
              <p className="text-slate-600 text-xs mt-2 mb-3">
                Bu proje özel teknik şartnamesi, aşağıda hisseleri ve isimleri belirtilen bağımsız bölüm sahiplerinin ortak muvafakati ve onayı ile geçerlilik kazanır:
              </p>
              <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-sm">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 text-slate-700">
                    <tr>
                      <th className="p-3 border-b border-slate-200 font-semibold">Bağımsız Bölüm & Kat</th>
                      <th className="p-3 border-b border-slate-200 font-semibold">Hak Sahibi Adı Soyadı</th>
                      <th className="p-3 border-b border-slate-200 font-semibold">T.C. Kimlik No</th>
                      <th className="p-3 border-b border-slate-200 font-semibold">Nitelik</th>
                      <th className="p-3 border-b border-slate-200 font-semibold text-right">Bölüm Alanı (m²)</th>
                      <th className="p-3 border-b border-slate-200 font-semibold text-center">Durum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {results.flatResults.map((flat) => {
                      const { floorText, unitTitle, unitTypeBadge } =
                        formatSpecificationUnitLabels(flat, params.flatsPerFloor || 2);
                      const consentStatus = getSpecificationFlatConsentStatus(flat);

                      return (
                        <tr key={flat.id} className="hover:bg-slate-50/50">
                          <td className="p-3 font-semibold text-slate-900">
                            <div>{unitTitle}</div>
                            <div className="text-[11px] text-slate-500 font-normal">{floorText}</div>
                          </td>
                          <td className="p-3 font-medium text-slate-900">{highlightText(flat.name || 'Atanmamış')}</td>
                          <td className="p-3 font-mono tabular-nums text-slate-600">{highlightText(flat.tc || '—')}</td>
                          <td className="p-3 text-slate-700 font-medium">{unitTypeBadge}</td>
                          <td className="p-3 text-right font-semibold font-mono tabular-nums">{Math.max(0, flat.area || 0)} m²</td>
                          <td className="p-3 text-center">
                            <span
                              className={`text-[11px] font-semibold ${
                                consentStatus.kind === 'ready'
                                  ? 'text-emerald-700'
                                  : consentStatus.kind === 'contractor'
                                  ? 'text-indigo-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {consentStatus.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Signature Block */}
            {renderSignatureBlock()}

          </div>
        </div>
      )}
      </div>

    </div>
  );
};
