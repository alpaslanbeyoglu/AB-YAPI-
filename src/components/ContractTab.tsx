import React, { useState, useRef } from 'react';
import { CheckCircle2, AlertCircle, Copy, Search, FileText, PlusCircle, X } from 'lucide-react';
import { ProjectParams, CalculationResult, AppTheme } from '../types';
import { generateContractHtml } from '../utils/reportExport';
import { exportElementToPdf, printHtmlContent } from '../utils/pdfExport';
import { PrintAndPdfButtons } from './PrintAndPdfButtons';
import { Logo } from './Logo';
import { useCompanyProfile } from '../context/CompanyProfileContext';
import {
  resolveContractAnnexOwnerInfo,
  resolveContractProposalNumber,
} from '../utils/workflowConsistencyUtils';

interface ContractTabProps {
  params: ProjectParams;
  results: CalculationResult;
  onUpdateParam?: (key: keyof ProjectParams, value: any) => void;
  theme?: AppTheme;
}

export const ContractTab: React.FC<ContractTabProps> = ({
  params,
  results,
  onUpdateParam,
  theme = 'light',
}) => {
  const { profile } = useCompanyProfile();
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>('idle');
  const [searchQuery, setSearchQuery] = useState('');
  const [showNotesEditor, setShowNotesEditor] = useState(false);
  const contractRef = useRef<HTMLDivElement>(null);

  const isGray = theme === 'gray';
  const isDark = theme === 'dark';

  const showFirstAuth = profile.printOptions?.showFirstAuthorized !== false && !!profile.authorizedPerson;
  const showFirstAuthChamber = profile.printOptions?.showFirstAuthorizedChamber !== false && !!(profile.authorizedChamberNo || profile.authorizedChamber);
  const showSecondAuth = profile.printOptions?.showSecondAuthorized === true && !!profile.authorizedPerson2;
  const showSecondAuthChamber = profile.printOptions?.showSecondAuthorizedChamber !== false && !!(profile.authorizedChamberNo2 || profile.authorizedChamber2);

  const stampSrc = profile.stampBase64 || profile.stampUrl || '';
  const proposalNumber = resolveContractProposalNumber(params, profile.companyName);

  const contractTitle =
    params.projectModel === 'contractorShare'
      ? 'ARSA PAYI KARŞILIĞI İNŞAAT VE GAYRİMENKUL SATIŞ VAADİ SÖZLEŞMESİ'
      : params.transformationStatus !== 'none'
      ? '6306 SAYILI KANUN KAPSAMINDA KENTSEL DÖNÜŞÜM BİNA YAPIM SÖZLEŞMESİ'
      : 'ÖZ KAYNAKLI BİNA YAPIM VE TAAHHÜT SÖZLEŞMESİ';

  const handleExportPdf = async () => {
    if (!contractRef.current) return;
    const safeAddr = params.projectAddress.replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g, '_').slice(0, 25);
    const safeName = (profile.companyName || 'AB_YAPI').replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g, '_');
    const fileName = `${safeName}_Resmi_Sozlesme_${safeAddr || 'Proje'}_${new Date().toISOString().slice(0, 10)}.pdf`;
    await exportElementToPdf(contractRef.current, fileName);
  };

  const handlePrint = () => {
    const html = generateContractHtml(params, results, profile);
    const safeName = (profile.companyName || 'AB_YAPI').replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g, '_');
    printHtmlContent(html, `${safeName}_Resmi_Sozlesme_${params.projectAddress || 'Proje'}`);
  };

  const handleCopyToClipboard = async () => {
    if (!contractRef.current) return;
    const textContent = contractRef.current.innerText;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(textContent);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = textContent;
        textarea.setAttribute('readonly', '');
        textarea.className = 'fixed -left-[9999px] opacity-0';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (!copied) throw new Error('Clipboard unavailable');
      }
      setCopyFeedback('copied');
      setTimeout(() => setCopyFeedback('idle'), 2500);
    } catch {
      setCopyFeedback('error');
      setTimeout(() => setCopyFeedback('idle'), 3500);
    }
  };

  // Helper to render text with search keyword highlight
  const highlightText = (text: string) => {
    if (!searchQuery.trim()) return text;
    const parts = text.split(new RegExp(`(${searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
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

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div
        className={`p-5 rounded-3xl border shadow-sm print:hidden space-y-4 ${
          isDark
            ? 'bg-slate-900 border-slate-800 text-slate-100'
            : isGray
            ? 'bg-slate-100/90 border-slate-300'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className={`font-semibold text-sm ${isDark ? 'text-slate-100' : isGray ? 'text-slate-900' : 'text-slate-800'}`}>
              Resmi İnşaat Yapım Sözleşmesi
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              TBK m. 478 ve 6306 sayılı kanun hükümlerine tam uyumlu 12 maddelik hukuki sözleşme metni ve Ek-1 tablosu
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyToClipboard}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold shadow-sm border transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                copyFeedback === 'copied'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : copyFeedback === 'error'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
              }`}
            >
              {copyFeedback === 'copied' ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : copyFeedback === 'error' ? (
                <AlertCircle className="w-4 h-4" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>
                {copyFeedback === 'copied'
                  ? 'Metin Kopyalandı'
                  : copyFeedback === 'error'
                  ? 'Pano Erişimi Engellendi'
                  : 'Metni Kopyala'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowNotesEditor(!showNotesEditor)}
              aria-expanded={showNotesEditor || !!params.customContractNotes}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold shadow-sm border transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                showNotesEditor || params.customContractNotes
                  ? isDark
                    ? 'bg-amber-500/15 text-amber-200 border-amber-500/40'
                    : 'bg-amber-50 text-amber-900 border-amber-300'
                  : isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
              }`}
            >
              <PlusCircle className="w-4 h-4 text-amber-600" />
              <span>İlave Özel Şartlar {params.customContractNotes ? '(Aktif)' : ''}</span>
            </button>

            <PrintAndPdfButtons
              onExportPdf={handleExportPdf}
              onPrint={handlePrint}
              getHtmlContent={() => generateContractHtml(params, results, profile)}
              documentTitle={`${profile.companyName || 'AB YAPI'} - Yapım Sözleşmesi`}
              theme={theme}
            />
          </div>
        </div>

        {/* In-Contract Search Bar */}
        <div className={`flex items-center gap-3 pt-2 border-t ${isDark ? 'border-slate-800' : 'border-slate-200/80'}`}>
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Sözleşme metni içinde ara"
              placeholder="Sözleşme içerisinde ara (örn: gecikme, hakediş, garanti, iskân, ceza)..."
              className={`w-full text-xs pl-9 pr-9 py-2 rounded-xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                isDark
                  ? 'border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500 focus:bg-slate-900'
                  : 'border-slate-300 bg-slate-50 focus:bg-white text-slate-900'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Aramayı temizle"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {searchQuery && (
            <span className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Kelime Vurgulama Aktif
            </span>
          )}
        </div>

        {/* Custom Contract Notes Editor Box */}
        {(showNotesEditor || params.customContractNotes) && onUpdateParam && (
          <div
            className={`p-4 border rounded-2xl space-y-2 mt-3 animate-fade-in ${
              isDark
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-100'
                : 'bg-amber-50/80 border-amber-200'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="contract-custom-notes"
                className={`text-xs font-bold flex items-center gap-1.5 ${isDark ? 'text-amber-200' : 'text-amber-900'}`}
              >
                <FileText className="w-4 h-4 text-amber-600" aria-hidden="true" />
                <span>Sözleşmeye İlave Özel Maddeler ve Notlar (Madde 13):</span>
              </label>
              {params.customContractNotes && (
                <button
                  type="button"
                  onClick={() => onUpdateParam('customContractNotes', '')}
                  className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded px-1"
                >
                  Temizle
                </button>
              )}
            </div>
            <textarea
              id="contract-custom-notes"
              rows={3}
              value={params.customContractNotes || ''}
              onChange={(e) => onUpdateParam('customContractNotes', e.target.value)}
              placeholder="Örn: Kombi markası Vaillant olacaktır. Hafriyat aşamasında komşu binaya perde beton çekilecektir. Ortak alan seramikleri Kütahya Seramik 60x120 yapılacaktır..."
              className={`w-full text-xs p-3 rounded-xl border font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                isDark
                  ? 'border-amber-500/40 bg-slate-950 text-slate-100 placeholder:text-slate-500'
                  : 'border-amber-300 bg-white text-slate-800'
              }`}
            />
            <p className={`text-[10px] ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
              Girilen bu metin otomatik olarak sözleşmenin son maddesi olarak ekran ve PDF çıktılarına eklenir.
            </p>
          </div>
        )}
      </div>

      {/* Contract Document Content */}
      <div
        ref={contractRef}
        className={`border rounded-3xl p-6 sm:p-10 shadow-sm text-xs leading-relaxed text-slate-700 text-justify print:bg-white print:border-none print:shadow-none print:p-0 print:text-black ${
          isGray ? 'bg-slate-50 border-slate-300' : 'bg-white border-slate-200'
        }`}
      >
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-slate-200 pb-5 mb-6 print:border-slate-300">
          <div className="flex items-center gap-3">
            <Logo size="lg" variant="full" theme={theme} />
          </div>
          <div className="text-center sm:text-right">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 uppercase tracking-wide text-balance">
              {highlightText(contractTitle)}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
              Tarih: {results.calculatedAt} · Teklif No: {highlightText(proposalNumber)} · Belge No: {profile.companyName}-{new Date().getFullYear()}/SÖZ-01
            </p>
          </div>
        </div>

        <div className="space-y-6">
          {/* SECTION I */}
          <h3 className="font-semibold text-indigo-700 border-b border-slate-200 pb-2 text-xs uppercase">
            {highlightText('BÖLÜM I: TARAFLAR VE PROJE TANIMI')}
          </h3>

          <div>
            <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 1: TARAFLAR')}</h4>
            <p className="text-slate-700">
              {highlightText(
                'İşbu Sözleşme, aşağıda bilgileri yer alan taraflar arasında 6306 sayılı Afet Riski Altındaki Alanların Dönüştürülmesi Hakkında Kanun ve Türk Borçlar Kanunu hükümleri çerçevesinde imza altına alınmıştır:'
              )}
            </p>
            <div className="mt-2.5 p-3.5 bg-slate-50/80 rounded-2xl border border-slate-200/80 space-y-1.5 text-slate-800">
              <p>
                <strong className="text-slate-900">1. YÜKLENİCİ (MÜTEAHHİT):</strong>{' '}
                {highlightText(profile.legalName || profile.companyName)}{' '}
                {profile.address && `(${highlightText(profile.address)})`}{' '}
                {profile.taxOffice && profile.taxNumber && `[Vergi Dairesi: ${highlightText(profile.taxOffice)} / V.No: ${highlightText(profile.taxNumber)}]`}
                {profile.chamberNo && ` [Sicil/Oda No: ${highlightText(profile.chamberNo)}]`}
                {profile.printOptions?.showWebsite !== false && (profile.website || (profile.companyName === 'AB YAPI' ? 'https://ab-yapi.com.tr/' : '')) && (
                  <span> [Web: <a href={(profile.website || (profile.companyName === 'AB YAPI' ? 'https://ab-yapi.com.tr/' : '')).startsWith('http') ? (profile.website || (profile.companyName === 'AB YAPI' ? 'https://ab-yapi.com.tr/' : '')) : `https://${profile.website || (profile.companyName === 'AB YAPI' ? 'https://ab-yapi.com.tr/' : '')}`} target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:text-indigo-800 underline font-semibold">{highlightText(profile.website || (profile.companyName === 'AB YAPI' ? 'https://ab-yapi.com.tr/' : ''))}</a>]</span>
                )}
              </p>
              {(showFirstAuth || showSecondAuth) && (
                <p>
                  <strong className="text-slate-900">Yetkili Temsilci:</strong>{' '}
                  {showFirstAuth && `${highlightText(profile.authorizedPerson)} (${highlightText(profile.authorizedTitle)}${showFirstAuthChamber ? ` - ${highlightText(profile.authorizedChamberNo || profile.authorizedChamber || '')}` : ''})`}
                  {showFirstAuth && showSecondAuth && ' / '}
                  {showSecondAuth && `${highlightText(profile.authorizedPerson2!)} (${highlightText(profile.authorizedTitle2 || '')}${showSecondAuthChamber ? ` - ${highlightText(profile.authorizedChamberNo2 || profile.authorizedChamber2 || '')}` : ''})`}
                </p>
              )}
              {profile.bankName && profile.iban && (
                <p className="font-mono tabular-nums text-[11px] text-indigo-900">
                  <strong>Resmî Banka Hesabı:</strong> {highlightText(profile.bankName)} - IBAN: {highlightText(profile.iban)}
                </p>
              )}
            </div>
            <p className="mt-2 text-slate-700">
              <strong className="text-slate-900">2. İŞ SAHİBİ / KAT MALİKLERİ:</strong>{' '}
              {highlightText("İşbu Sözleşme'nin ayrılmaz parçası olan Ek-1 Hak Sahipleri Listesi'nde isim, T.C. Kimlik numarası ve arsa payı oranları yer alan gayrimenkul malikleri.")}
            </p>
          </div>

          <div>
            <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 2: SÖZLEŞME KONUSU VE GAYRİMENKUL BİLGİLERİ')}</h4>
            <p className="text-slate-700">
              {(() => {
                const floorStr = results.floorStructure?.shortLabel || `Z+${(params.floorCount || 5) - 1} Katlı`;
                const floorDetail = results.floorStructure?.detailedLabel || `${params.floorCount || 5} Katlı`;
                const unitDetail = results.unitBreakdown?.detailedLabel || `${results.flatResults.length} Bağımsız Bölüm`;
                return (
                  <>
                    {highlightText('İşbu sözleşmenin konusu; Tapuda')} <strong className="text-indigo-700">{highlightText(params.projectAddress)}</strong> {highlightText('adresinde kayıtlı bulunan taşınmaz üzerindeki mevcut yapının yıkılması, yerine yürürlükteki imar mevzuatına ve onaylı mimari/statik projesine uygun olarak; taban oturumu')} <strong className="text-slate-900 font-mono tabular-nums">{results.baseArea.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} m²</strong>, {highlightText('toplam brüt inşaat alanı')} <strong className="text-slate-900 font-mono tabular-nums">{results.totalArea.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} m²</strong> {highlightText('olan,')} <strong className="text-slate-900 font-mono tabular-nums">{floorStr} ({floorDetail})</strong> {highlightText(`(${unitDetail}; kat alanı kattaki bağımsız bölüm sayısına [katta ${params.flatsPerFloor || 2} daire] eşit bölünerek projelendirilen)`)} {highlightText('yeni depreme dayanıklı binanın Yüklenici tarafından anahtar teslim imal edilmesi ve taahhüt esaslarının düzenlenmesidir.')}
                  </>
                );
              })()}
            </p>
          </div>

          {/* SECTION II */}
          <h3 className="font-semibold text-indigo-700 border-b border-slate-200 pb-2 text-xs uppercase pt-2">
            {highlightText(params.projectModel === 'contractorShare' ? 'BÖLÜM II: KAT KARŞILIĞI MALİ HÜKÜMLER VE TAPU DEVRİ ESASLARI' : 'BÖLÜM II: MALİ HÜKÜMLER VE HAKEDİŞ ESASLARI')}
          </h3>

          {params.projectModel === 'contractorShare' ? (
            <>
              <div>
                <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 3: KAT KARŞILIĞI İMALAT MODELİ VE FİNANSMAN ESASLARI')}</h4>
                <p className="text-slate-700">
                  {highlightText('İşbu yapım Arsa Payı Karşılığı İnşaat Modeli ile gerçekleştirilmekte olup, birim imalat fiyatı')} <strong className="text-slate-900 font-mono tabular-nums">{results.grossCostPerSqM.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL/m²</strong>, {highlightText('toplam anahtar teslim yapım bedeli (KDV ve harçlar dahil)')} <strong className="text-emerald-700 font-mono tabular-nums">{results.grandTotal.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</strong>{highlightText("'dir. Yüklenici, yapının projelendirilmesi, şantiye organizasyonu, yıkım, zemin iyileştirme, kaba ve ince imalat ile iskân alımına kadar olan tüm yapım giderlerini üstlenmiştir. Arsa Malikleri, bu yapım karşılığında Ek-1'de belirlenen")} <strong className="text-indigo-700 font-mono tabular-nums">{results.flatResults.filter(f => f.isContractorShare).length} adet</strong> {highlightText("bağımsız bölümün mülkiyetini Yüklenici'ye devretmeyi taahhüt eder. Maliklerin standart proje için nakit borçlanması veya ek yapım bedeli ödeme yükümlülüğü bulunmamaktadır.")}
                </p>
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 4: KADEMELİ TAPU DEVRİ VE TEMİNAT TAKVİMİ')}</h4>
                <p className="text-slate-700">
                  {highlightText("Yüklenici'ye isabet eden bağımsız bölümlerin arsa payı tapu devirleri, inşaatın fiziki gerçekleşme oranlarına paralel olarak aşağıdaki aşamalarla gerçekleştirilecektir:")}
                </p>
                <ul className="list-disc pl-5 mt-2 space-y-1.5 text-slate-700">
                  <li>
                    <strong className="text-slate-900">1. Aşama (%20):</strong> {highlightText('Radye temel ve subasman seviyesi betonarme vizesi tamamlandığında.')}
                  </li>
                  <li>
                    <strong className="text-slate-900">2. Aşama (%30):</strong> {highlightText('Betonarme karkas ve tuğla duvarların (kaba inşaat) tamamlanmasında.')}
                  </li>
                  <li>
                    <strong className="text-slate-900">3. Aşama (%25):</strong> {highlightText('Çatı örtüsü, doğramalar, tesisatlar ve ince sıvaların tamamlanmasında.')}
                  </li>
                  <li>
                    <strong className="text-slate-900">4. Aşama (%15):</strong> {highlightText('Bağımsız bölümlerin anahtar teslim hale getirilmesinde.')}
                  </li>
                  <li>
                    <strong className="text-slate-900">5. Aşama (%10 - Teminat):</strong> {highlightText("Belediyeden Yapı Kullanım İzin Belgesi'nin (İskân) alınıp bağımsız bölümlerin fiilen eksiksiz tesliminde nihai teminat tapuları devredilir.")}
                  </li>
                </ul>
              </div>
            </>
          ) : (
            <>
              <div>
                <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 3: PROJE İMALAT BEDELİ VE ENFLASYON UYARLAMASI')}</h4>
                <p className="text-slate-700">
                  {highlightText('Projede yer alan bağımsız bölümlerin birim imalat fiyatı')} <strong className="text-slate-900 font-mono tabular-nums">{results.grossCostPerSqM.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL/m²</strong> {highlightText('olarak tespit edilmiştir. Toplam proje yapım bedeli')} <strong className="text-emerald-700 font-mono tabular-nums">{results.grandTotal.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</strong>{highlightText("'dir. Maliklerin daire başı yapacağı ödemeler inşaatın fiziki ilerleme seviyesine (hakedişe) göre tahsil edilir. Vadesinde ödenmeyen tutarlara TÜİK Yİ-ÜFE oranında fark yansıtılır.")}
                </p>
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 4: KENTSEL DÖNÜŞÜM DESTEK MODELİ VE HARÇ MUAFİYETLERİ')}</h4>
                <p className="text-slate-700">
                  {highlightText(params.transformationStatus !== 'none'
                    ? "İşbu proje 6306 sayılı Afet Riski Altındaki Alanların Dönüştürülmesi Hakkında Kanun kapsamında yürütülmektedir. Projede kamu hibe ve kredi desteği mekanizmaları uygulanacaktır. İlgili kamu hibeleri ve banka kredileri topluca müteahhide ödenmeyip, Çevre ve Şehircilik Bakanlığı ile banka ekspertiz yetkililerinin şantiyede onayladığı fiziki tamamlanma oranlarına göre Yüklenici hesabına aktarılır. 6306 sayılı Kanun'un sağladığı Tapu Harcı, Damga Vergisi, Noter Harçları ve Belediye Ruhsat Harç muafiyetleri aynen uygulanır."
                    : "İşbu proje öz kaynaklı yapım modeliyle yürütülmektedir. İnşaat imalat bedelleri kat malikleri tarafından karşılanacak olup, ilgili belediye ve resmî kurum harçları yasal mevzuat hükümlerine göre tahakkuk ettirilir.")}
                </p>
              </div>

              <div>
                {params.paymentPlanType === 'installments' ? (
                  <>
                    <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 5: AYLIK EŞİT TAKSİTLİ ÖDEME PLANI VE VADE ESASLARI')}</h4>
                    <p className="text-slate-700">
                      {highlightText('Müteahhite yapılacak ödemeler, kat maliklerinin peşinat ve kentsel dönüşüm destekleri mahsup edildikten sonra kalan net borç tutarları üzerinden toplam')} <strong className="text-indigo-700 font-mono tabular-nums">{params.installmentCount || 12} eşit aylık taksite</strong> {highlightText('bölünerek tahsil edilecektir:')}
                    </p>
                    <ul className="list-disc pl-5 mt-2 space-y-1.5 text-slate-700">
                      <li>
                        <strong className="text-slate-900">Peşinat ve Başlangıç:</strong> {highlightText('Sözleşme imza ve ruhsat aşamasında kararlaştırılan peşinat tutarları peşinen tahsil edilir.')}
                      </li>
                      <li>
                        <strong className="text-slate-900">Aylık Vade Günü:</strong> {highlightText("Taksitler her takvim ayının ilk 5 (beş) iş günü içerisinde Yüklenici'nin bildireceği resmi banka hesabına yatırılacaktır.")}
                      </li>
                      <li>
                        <strong className="text-slate-900">Gecikme Hali:</strong> {highlightText('Mücbir sebep olmaksızın vadesinde ödenmeyen taksitlere yasal temerrüt faizi ve Yİ-ÜFE farkı yansıtılır.')}
                      </li>
                    </ul>
                  </>
                ) : params.paymentPlanType === 'hybrid' ? (
                  <>
                    <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 5: KARMA (HİBRİT) ÖDEME PLANI VE HAKEDİŞ ESASLARI')}</h4>
                    <p className="text-slate-700">
                      {highlightText('Müteahhite yapılacak ödemeler peşinat, inşaat ilerleme ara ödemeleri ve aylık taksitlerin kombinasyonu ile gerçekleştirilir:')}
                    </p>
                    <ul className="list-disc pl-5 mt-2 space-y-1.5 text-slate-700">
                      <li>
                        <strong className="text-slate-900">1. Peşinat:</strong> {highlightText('Sözleşme imzasında belirlenen tutar.')}
                      </li>
                      <li>
                        <strong className="text-slate-900">2. Kaba İnşaat Ara Ödemesi (%25):</strong> {highlightText('Taşıyıcı betonarme sistem ve duvarların tamamlanmasında.')}
                      </li>
                      <li>
                        <strong className="text-slate-900">3. İskân Ara Ödemesi (%15):</strong> {highlightText('İskân ruhsatının alınması ve teslim aşamasında.')}
                      </li>
                      <li>
                        <strong className="text-slate-900">4. Aylık Taksitler (%60):</strong> {highlightText('Kalan bakiye toplam')} <strong className="text-indigo-700 font-mono tabular-nums">{params.installmentCount || 12} eşit aylık taksite</strong> {highlightText('bölünerek tahsil edilir.')}
                      </li>
                    </ul>
                  </>
                ) : (
                  <>
                    <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 5: DİNAMİK FİZİKİ İLERLEME HAKEDİŞ ORANLARI')}</h4>
                    <p className="text-slate-700">{highlightText('Müteahhite yapılacak hakediş ödemeleri aşağıdaki 5 fiziki aşama takvimine göre gerçekleştirilir:')}</p>
                    <ul className="list-disc pl-5 mt-2 space-y-1.5 text-slate-700">
                      <li>
                        <strong className="text-slate-900">1. Hakediş (%{params.stage1Pay !== undefined ? params.stage1Pay : 20}):</strong> {highlightText('Sözleşmenin imzalanması ve ruhsat/mimari projelerin hazırlanması.')}
                      </li>
                      <li>
                        <strong className="text-slate-900">2. Hakediş (%{params.stage2Pay !== undefined ? params.stage2Pay : 20}):</strong> {highlightText('Hafriyatın tamamlanıp radye temel ve subasman seviyesi betonarme vizesinin alınması.')}
                      </li>
                      <li>
                        <strong className="text-slate-900">3. Hakediş (%{params.stage3Pay !== undefined ? params.stage3Pay : 30}):</strong> {highlightText('Betonarme karkas ve tuğla duvar örümünün (Kaba İnşaat) tamamlanması.')}
                      </li>
                      <li>
                        <strong className="text-slate-900">4. Hakediş (%{params.stage4Pay !== undefined ? params.stage4Pay : 20}):</strong> {highlightText('İnce inşaat, Tesisatlar, cephe mantolama ve doğramalar.')}
                      </li>
                      <li>
                        <strong className="text-slate-900">5. Hakediş (%{params.stage5Pay !== undefined ? params.stage5Pay : 10}):</strong> {highlightText("Yapı Kullanım İzin Belgesi'nin (İskân) belediyeden alınıp bağımsız bölümlerin anahtar teslim kabulünde.")}
                      </li>
                    </ul>
                  </>
                )}
              </div>
            </>
          )}

          <div>
            <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 6: YAPI DENETİM ONAYI VE İMALAT VİZELERİ')}</h4>
            <p className="text-slate-700">
              {highlightText('Hakediş ödemelerinin serbest bırakılmasında T.C. Çevre, Şehircilik ve İklim Değişikliği Bakanlığı onaylı Yapı Denetim Firması hakediş seviye raporları ile ilgili belediyenin betonarme ve donatı vize tutanakları esas alınır. Şantiyede onay verilmeyen seviyelerin ödemesi serbest bırakılmaz.')}
            </p>
          </div>

          {/* SECTION III */}
          <h3 className="font-semibold text-indigo-700 border-b border-slate-200 pb-2 text-xs uppercase pt-2">
            {highlightText('BÖLÜM III: SÜRE, GECİKME TAZMİNATI, MÜCBİR SEBEPLER VE İŞ GÜVENLİĞİ')}
          </h3>

          <div>
            <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 7: BİNANIN TAHLİYESİ VE DEMİRBAŞLAR')}</h4>
            <p className="text-slate-700">
              {highlightText('İş Sahibi / Kat Malikleri veya kiracıları, yıkım ruhsatı alınmasını müteakip en geç 30 gün içerisinde binayı boş teslim edecektir. Sökülebilir demirbaş malzemeler yıkım sözleşmesi gereğince yıkıcı firmaya verilmek üzere Yüklenici uhdesindedir.')}
            </p>
          </div>

          <div>
            <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 8: İNŞAAT TESLİM SÜRESİ VE GECİKME TAZMİNATI (CEZAİ ŞART)')}</h4>
            <p className="text-slate-700">
              {highlightText('İnşaatın teslim süresi, belediye inşaat ruhsatının alındığı tarihten itibaren')} <strong className="text-slate-900 font-mono tabular-nums">{results.finalMonths} Ay</strong> {highlightText('olarak kararlaştırılmıştır. İnşaatın bu süre içerisinde teslim edilmemesi halinde Yüklenici, taahhüt edilen teslim tarihinden itibaren gecikilen her bir ay için bağımsız bölüm başına bölgedeki emsal rayiç kira bedeli tutarında gecikme tazminatını Arsa Sahiplerine ödemeyi kabul ve taahhüt eder.')}
            </p>
          </div>

          <div>
            <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 9: MÜCBİR SEBEPLER VE SÜRE UZATIMI')}</h4>
            <p className="text-slate-700">
              {highlightText('Deprem, sel, salgın gibi doğal afetler ile T.C. Belediyeleri ve resmî kurumlar nezdinde yürütülen ruhsat/imar planı askı ve itiraz süreçleri, imar planı değişiklikleri ve idari durdurmalar mücbir sebep kabul edilir. Mücbir sebep hallerinde geçen süreler inşaat teslim süresine ilave edilir.')}
            </p>
          </div>

          <div>
            <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 10: İŞ SAĞLIĞI VE SGK YÜKÜMLÜLÜKLERİ')}</h4>
            <p className="text-slate-700">
              {highlightText('Yüklenici, 4857 sayılı İş Kanunu ve İş Sağlığı Tüzüğü hükümlerine uymak zorundadır. Şantiyede meydana gelebilecek iş kazalarından ve 3. şahıslara verilebilecek zararlardan tamamen Yüklenici sorumludur. Tüm personelin SGK primleri ve All-Risk şantiye sigortası Yüklenici tarafından karşılanacaktır.')}
            </p>
          </div>

          {/* SECTION IV */}
          <h3 className="font-semibold text-indigo-700 border-b border-slate-200 pb-2 text-xs uppercase pt-2">
            {highlightText('BÖLÜM IV: GARANTİ SÜRELERİ (TBK m. 478) VE İHTİLAFLAR')}
          </h3>

          <div>
            <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 11: MEVZUATA UYGUN GARANTİ SÜRELERİ')}</h4>
            <ul className="list-disc pl-5 mt-2 space-y-1.5 text-slate-700">
              <li>
                <strong className="text-slate-900">Ağır Kusur ve Gizli Ayıplar (Taşıyıcı Sistem, Beton, Demir):</strong> {highlightText('20 (Yirmi) Yıl Garanti.')}
              </li>
              <li>
                <strong className="text-slate-900">Açık Ayıplar, İnce İşçilik ve Su/Isı Yalıtımı:</strong> {highlightText('5 (Beş) Yıl Garanti.')}
              </li>
              <li>
                <strong className="text-slate-900">Mekanik, Elektrik Donanım ve Asansör Cihazları:</strong> {highlightText('Üretici garantisi uyarınca 2 (İki) Yıl Garanti.')}
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-slate-900 text-xs mb-1.5">{highlightText('MADDE 12: UYUŞMAZLIKLARIN ÇÖZÜMÜ')}</h4>
            <p className="text-slate-700">
              {highlightText('İşbu Sözleşmeden doğabilecek tüm uyuşmazlıklarda')} <strong className="text-slate-900">{highlightText(params.projectAddress?.split('/')[0] || 'Yerel')} Mahkemeleri ve İcra Daireleri</strong> {highlightText('yetkilidir.')}
            </p>
          </div>

          {params.customContractNotes && (
            <div>
              <h4 className="font-semibold text-amber-900 text-xs mb-1.5">{highlightText('MADDE 13: İLAVE ÖZEL ŞARTLAR VE HÜKÜMLER')}</h4>
              <p className="p-3 bg-amber-50/80 rounded-xl border border-amber-200 text-slate-800 font-mono text-xs whitespace-pre-wrap">
                {highlightText(params.customContractNotes)}
              </p>
            </div>
          )}

          {/* Section V: Ek-1 Hak Sahipleri Listesi */}
          <div className="pt-2">
            <h4 className="font-semibold text-indigo-700 text-xs mb-3 uppercase">
              {highlightText('BÖLÜM V: EK-1 HAK SAHİPLERİ VE BAĞIMSIZ BÖLÜM DAĞILIM LİSTESİ')}
            </h4>
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="p-2.5 border-b border-slate-200 font-semibold">Bağımsız Bölüm & Kat</th>
                    <th className="p-2.5 border-b border-slate-200 font-semibold">Hak Sahibi Adı</th>
                    <th className="p-2.5 border-b border-slate-200 font-semibold">T.C. Kimlik No</th>
                    <th className="p-2.5 border-b border-slate-200 font-semibold">Nitelik</th>
                    <th className="p-2.5 border-b border-slate-200 font-semibold text-center">Arsa Payı</th>
                    <th className="p-2.5 border-b border-slate-200 font-semibold text-right">Brüt Alan</th>
                    <th className="p-2.5 border-b border-slate-200 font-semibold text-right">Birim Fiyat</th>
                    <th className="p-2.5 border-b border-slate-200 font-semibold text-right">İmalat Bedeli</th>
                    <th className="p-2.5 border-b border-slate-200 font-semibold text-right">Peşinat / Mahsup</th>
                    <th className="p-2.5 border-b border-slate-200 font-semibold text-right">Net Kalan Borç</th>
                    <th className="p-2.5 border-b border-slate-200 font-semibold text-center">İmza</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {results.flatResults.map((f, idx) => {
                    const resolvedOwner = resolveContractAnnexOwnerInfo(f, params, idx);
                    const landShareStr =
                      resolvedOwner.landShareText && resolvedOwner.landShareText !== '-'
                        ? resolvedOwner.landShareText
                        : f.landShareNumerator && params.totalLandShareDenominator
                        ? `${f.landShareNumerator}/${params.totalLandShareDenominator}`
                        : `1/${results.flatResults.length}`;

                    const origFlat = params.flats?.find((fl) => fl.id === f.id);
                    const hasBasementAnnex = Boolean(f.hasBasementAnnex || origFlat?.hasBasementAnnex);
                    const multiFloorLabel = f.multiFloorLabel || origFlat?.multiFloorLabel;

                    const floorText =
                      f.flatType === 'shop' && hasBasementAnnex
                        ? 'Zemin + Bodrum Kat'
                        : f.floorNumber !== undefined
                        ? f.floorNumber === 0
                          ? 'Zemin Kat'
                          : f.floorNumber < 0
                          ? `${Math.abs(f.floorNumber)}. Bodrum Kat`
                          : f.flatType === 'duplex'
                          ? `${f.floorNumber}. Kat + Çatı Piyesi`
                          : `${f.floorNumber}. Kat`
                        : f.flatType === 'shop'
                        ? 'Zemin Kat'
                        : f.flatType === 'basement_shop' || f.flatType === 'basement_flat'
                        ? 'Bodrum Kat'
                        : `${Math.ceil(f.id / (params.flatsPerFloor || 2))}. Kat`;

                    const unitTitle = f.flatType === 'basement_shop'
                      ? `Bodrum İşyeri ${f.id}`
                      : f.flatType === 'basement_flat'
                      ? `Bodrum Daire ${f.id}`
                      : f.flatType === 'shop'
                      ? hasBasementAnnex
                        ? `Dükkan ${f.id} (Zemin+Bodrum)`
                        : `Dükkan ${f.id}`
                      : f.flatType === 'mansard'
                      ? `Daire ${f.id} (Mansart)`
                      : f.flatType === 'duplex'
                      ? `Daire ${f.id} (Çatı Dubleks)`
                      : `Daire ${f.id}`;

                    const unitTypeLabel = f.flatType === 'basement_shop'
                      ? 'Bodrum İşyeri'
                      : f.flatType === 'basement_flat'
                      ? 'Bodrum Dairesi'
                      : f.flatType === 'shop'
                      ? hasBasementAnnex
                        ? 'Zemin + Bodrum Eklentili Dükkan'
                        : 'Ticari Dükkan'
                      : f.flatType === 'mansard'
                      ? 'Mansart Katı'
                      : f.flatType === 'duplex'
                      ? 'Çatı Dubleksi'
                      : 'Konut';

                    const unitCost = f.unitPrice || results.grossCostPerSqM;
                    const totalDeductions = (f.downPayment || 0) + (f.usedGrant || 0) + (f.usedCredit || 0) + (f.contractorShareDeduction || 0);

                    return (
                      <tr key={f.id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-2.5 font-semibold text-slate-900">
                          <div>{unitTitle}</div>
                          <div className="text-[10px] text-slate-500 font-normal">{floorText}</div>
                        </td>
                        <td className="p-2.5 text-slate-900">{highlightText(resolvedOwner.ownerName)}</td>
                        <td className="p-2.5 text-slate-500 font-mono tabular-nums">{highlightText(resolvedOwner.ownerTc)}</td>
                        <td className="p-2.5 text-slate-600 font-medium text-[11px]">
                          <div>{unitTypeLabel}</div>
                          {multiFloorLabel && (
                            <div className="text-[9px] text-indigo-700 font-semibold">{multiFloorLabel}</div>
                          )}
                        </td>
                        <td className="p-2.5 text-slate-700 font-mono tabular-nums text-center">{landShareStr}</td>
                        <td className="p-2.5 text-slate-700 font-mono tabular-nums text-right">{f.area} m²</td>
                        <td className="p-2.5 text-slate-700 font-mono tabular-nums text-right text-[11px]">
                          {unitCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                        </td>
                        <td className="p-2.5 text-slate-900 font-mono tabular-nums font-semibold text-right">
                          {f.grossPay.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                        </td>
                        <td className="p-2.5 text-emerald-700 font-mono tabular-nums text-right">
                          <div>
                            {totalDeductions > 0 ? `-${totalDeductions.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL` : '0 TL'}
                          </div>
                          {f.grantBlockedByOwnerLimit && (
                            <div className="text-[9px] font-sans text-amber-800">
                              6306 Tek Hibe: No {f.grantUsedOnFlatId}’de
                            </div>
                          )}
                        </td>
                        <td className="p-2.5 font-bold font-mono tabular-nums text-right">
                          {f.isContractorShare ? (
                            <span className="text-[11px] font-semibold text-emerald-700">
                              Müteahhit Uhdesinde
                            </span>
                          ) : params.projectModel === 'contractorShare' && f.netRemainingDebt === 0 ? (
                            <div className="text-emerald-700">
                              0 TL
                              <span className="text-[9px] text-emerald-600 block font-normal">(Bedelsiz Teslim)</span>
                            </div>
                          ) : (
                            <span className="text-slate-900">
                              {f.netRemainingDebt.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 text-center text-slate-300 font-mono text-[10px]">
                          ........................
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {(results.ownerConsolidatedSummaries || []).some((cs) => cs.assignedFlatIds.length > 1) && (
              <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/30 p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-indigo-950">
                  <span>MALİK BAZLI KONSOLİDE ÖZET (ÇOKLU BAĞIMSIZ BÖLÜM & 6306 TEK HİBE KURALI)</span>
                  <span className="text-[10px] font-semibold text-emerald-800">
                    6306 Sayılı Kanun Gereği Her Malik En Fazla 1 Bağımsız Bölüm İçin Hibe Alır
                  </span>
                </div>
                <table className="w-full text-[11px] border-collapse bg-white rounded-lg overflow-hidden border border-indigo-100">
                  <thead className="bg-indigo-100/60 text-indigo-950 font-bold">
                    <tr>
                      <th className="p-2 text-left">Arsa Maliki</th>
                      <th className="p-2 text-left">Tahsisli Bölümler</th>
                      <th className="p-2 text-right">Toplam Brüt Alan</th>
                      <th className="p-2 text-right">6306 Tek Hibe</th>
                      <th className="p-2 text-right">Toplam Kredi</th>
                      <th className="p-2 text-right">Konsolide Kalan Net Borç</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {(results.ownerConsolidatedSummaries || []).map((cs) => (
                      <tr key={cs.ownerKey}>
                        <td className="p-2 font-sans font-bold text-slate-900">
                          {cs.ownerName} ({cs.assignedFlatIds.length} Bölüm)
                        </td>
                        <td className="p-2 font-sans text-slate-700">
                          {cs.assignedFlatIds.map((id) => `No ${id}`).join(', ')}
                        </td>
                        <td className="p-2 text-right">{Math.round(cs.totalGrossArea)} m²</td>
                        <td className="p-2 text-right text-emerald-700 font-bold">
                          {cs.usedGrant > 0
                            ? `-${Math.round(cs.usedGrant).toLocaleString('tr-TR')} TL (No ${cs.grantFlatId})`
                            : '0 TL'}
                        </td>
                        <td className="p-2 text-right text-sky-700">
                          {cs.usedCredit > 0 ? `-${Math.round(cs.usedCredit).toLocaleString('tr-TR')} TL` : '0 TL'}
                        </td>
                        <td className="p-2 text-right font-bold text-slate-900">
                          {Math.round(cs.totalNetRemainingDebt).toLocaleString('tr-TR')} TL
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Signatures */}
          <div className="grid grid-cols-2 gap-8 pt-10 px-4 text-xs text-slate-700 border-t border-slate-200">
            <div className="text-center border-r border-dashed border-slate-300 pr-4">
              <p className="font-bold mb-10 text-slate-900">ARSA SAHİPLERİ / KAT MALİKLERİ</p>
              <div className="h-10 border-b border-slate-300 mx-8 mb-2"></div>
              <p className="text-slate-400 text-[10px] tabular-nums">Tarih: {new Date().toLocaleDateString('tr-TR')}</p>
            </div>

            <div className="text-center pl-4 relative">
              <p className="font-bold mb-1 text-slate-900">YÜKLENİCİ FİRMA KAŞE / İMZA</p>
              <p className="text-[11px] text-slate-600 mb-2 leading-tight">
                {profile.legalName || profile.companyName}
              </p>

              <div className="flex items-center justify-center gap-4 min-h-[50px] relative my-1">
                {stampSrc && (
                  <img
                    src={stampSrc}
                    alt="Yüklenici firma kaşe ve imzası"
                    referrerPolicy="no-referrer"
                    className="max-h-12 object-contain absolute opacity-80 z-10 pointer-events-none"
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

              <div className="h-6 border-b border-slate-300 mx-8 mb-2"></div>
              <p className="text-slate-400 text-[10px] tabular-nums">Tarih: {new Date().toLocaleDateString('tr-TR')}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
