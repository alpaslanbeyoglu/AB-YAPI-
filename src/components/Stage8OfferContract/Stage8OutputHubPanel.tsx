import React,{ useEffect,useMemo,useRef,useState } from 'react';
import {
AlertCircle,
CheckCircle2,
CheckSquare,
Copy,
ExternalLink,
FileDown,
Loader2,
Maximize2,
MessageSquare,
Printer,
RotateCcw,
ZoomIn,
ZoomOut,
} from 'lucide-react';
import { AppTheme } from '../../types';
import { ContractContactValidationResult } from '../../utils/ek1LandShareEngine';
import {
applyPrintSectionFilter,
extractPrintSections,
PrintDocumentSection,
} from '../../utils/printDocumentSections';
import { PrintPreviewModal } from '../PrintPreviewModal';
import {
A4_MM,
A4_PX,
collectDocumentLayoutMetrics,
computeSmartPageSlices,
} from '../../utils/a4Pagination';
import { printIframeElement } from '../../utils/pdfExport';

export type OutputDocumentKind = 'offer' | 'contract';

interface Stage8OutputHubPanelProps {
  activeDocument: OutputDocumentKind;
  onChangeDocument: (doc: OutputDocumentKind) => void;
  offerHtml: string;
  contractHtml: string;
  offerTitle: string;
  contractTitle: string;
  whatsAppSummaryText: string;
  theme: AppTheme;
  contractContactValidation?: ContractContactValidationResult;
  onNavigateToOwnersStage?: () => void;
  onPrintDocument: (kind: OutputDocumentKind, filteredHtml: string) => void;
  onExportPdfDocument: (kind: OutputDocumentKind, filteredHtml: string) => Promise<void>;
}

export const Stage8OutputHubPanel: React.FC<Stage8OutputHubPanelProps> = ({
  activeDocument,
  onChangeDocument,
  offerHtml,
  contractHtml,
  offerTitle,
  contractTitle,
  whatsAppSummaryText,
  theme,
  contractContactValidation,
  onNavigateToOwnersStage,
  onPrintDocument,
  onExportPdfDocument,
}) => {
  const pageWidth = A4_PX.width;
  const pageHeight = A4_PX.height;

  const viewportRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const [hiddenByDoc, setHiddenByDoc] = useState<Record<OutputDocumentKind, string[]>>({
    offer: [],
    contract: [],
  });
  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [contentHeight, setContentHeight] = useState<number>(pageHeight);
  const [pageBreakMarkers, setPageBreakMarkers] = useState<
    Array<{ top: number; usesRepeatingHeader: boolean }>
  >([]);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const [isFullModalOpen, setIsFullModalOpen] = useState(false);
  const [whatsAppPhone, setWhatsAppPhone] = useState('');
  const [whatsAppCopyState, setWhatsAppCopyState] = useState<'idle' | 'copied' | 'error'>('idle');

  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const surfaceCls = isDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : isGray
    ? 'bg-white border-stone-300 text-zinc-900'
    : 'bg-white border-stone-200/90 text-zinc-900 arch-card';

  const dividerCls = isDark ? 'border-slate-800' : isGray ? 'border-stone-300' : 'border-stone-200/80';
  const headingCls = isDark ? 'text-slate-100' : 'text-zinc-900';
  const mutedCls = isDark ? 'text-slate-400' : 'text-stone-500';
  const canvasBg = isDark ? 'bg-slate-950' : isGray ? 'bg-stone-200/70' : 'bg-stone-100/90';
  const inputCls = isDark
    ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-amber-400'
    : 'bg-white border-stone-300 text-zinc-900 placeholder:text-stone-400 focus:border-zinc-900';

  const currentHtml = activeDocument === 'offer' ? offerHtml : contractHtml;
  const currentTitle = activeDocument === 'offer' ? offerTitle : contractTitle;
  const currentHiddenIds = hiddenByDoc[activeDocument];

  const sections: PrintDocumentSection[] = useMemo(
    () => extractPrintSections(currentHtml),
    [currentHtml]
  );

  const activeHiddenSet = useMemo(() => {
    const valid = new Set(sections.map((s) => s.id));
    return new Set(currentHiddenIds.filter((id) => valid.has(id)));
  }, [currentHiddenIds, sections]);

  const includedCount = Math.max(0, sections.length - activeHiddenSet.size);

  const filteredHtml = useMemo(
    () => applyPrintSectionFilter(currentHtml, activeHiddenSet),
    [currentHtml, activeHiddenSet]
  );

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const updateWidth = () => setAvailableWidth(Math.max(260, vp.clientWidth - 32));
    updateWidth();
    const obs = new ResizeObserver(updateWidth);
    obs.observe(vp);
    return () => obs.disconnect();
  }, []);

  const measureIframeHeight = () => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc || !doc.body) return;
      const measured = Math.max(
        doc.body.scrollHeight || 0,
        doc.documentElement?.scrollHeight || 0,
        pageHeight
      );
      setContentHeight(measured + 16);

      const metrics = collectDocumentLayoutMetrics(doc, doc.body);
      const domPageContentHeight = Math.floor(
        (metrics.contentWidth * A4_MM.contentHeight) / A4_MM.contentWidth
      );
      const repeatingHeaderReservePx =
        metrics.repeatingHeaderHeight > 0 ? metrics.repeatingHeaderHeight + 14 : 0;
      const slices = computeSmartPageSlices({
        totalHeight: metrics.contentHeight,
        pageContentHeight: domPageContentHeight,
        atomicBlocks: metrics.atomicBlocks,
        forcedBreaksAfter: metrics.forcedBreaksAfter,
        repeatingHeaderReservePx,
        headerAlreadyInFirstFlowPage: true,
        ownHeaderRanges: metrics.ownHeaderRanges,
      });
      const markers = slices.slice(0, -1).map((s, idx) => ({
        top: metrics.contentTopOffset + s.endY,
        usesRepeatingHeader: Boolean(slices[idx + 1]?.usesRepeatingHeader),
      }));
      setPageBreakMarkers(markers);
    } catch {
      setContentHeight(pageHeight);
      setPageBreakMarkers([]);
    }
  };

  useEffect(() => {
    const t1 = window.setTimeout(measureIframeHeight, 120);
    const t2 = window.setTimeout(measureIframeHeight, 450);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [filteredHtml]);

  const fitZoom =
    availableWidth > 0 ? Math.min(100, Math.max(32, Math.floor((availableWidth / pageWidth) * 100))) : 80;
  const zoom = manualZoom ?? fitZoom;
  const scale = zoom / 100;
  const estimatedPages = Math.max(1, pageBreakMarkers.length + 1);

  const setHiddenForCurrent = (nextIds: string[]) => {
    setHiddenByDoc((prev) => ({ ...prev, [activeDocument]: nextIds }));
  };

  const toggleSection = (section: PrintDocumentSection) => {
    if (section.required) return;
    const isHidden = activeHiddenSet.has(section.id);
    if (!isHidden && includedCount <= 1) return;
    const next = new Set(activeHiddenSet);
    if (isHidden) next.delete(section.id);
    else next.add(section.id);
    setHiddenForCurrent(Array.from(next));
  };

  const handleSelectAll = () => setHiddenForCurrent([]);
  const handleResetDefaults = () => {
    const defaults = sections
      .filter((s) => !s.required && s.defaultIncluded === false)
      .map((s) => s.id);
    setHiddenForCurrent(defaults);
  };

  const isContractBlocked =
    activeDocument === 'contract' &&
    contractContactValidation !== undefined &&
    !contractContactValidation.isValid;

  const handlePdfClick = async () => {
    if (isExporting || isContractBlocked) return;
    setExportError(false);
    setIsExporting(true);
    try {
      await onExportPdfDocument(activeDocument, filteredHtml);
    } catch (err) {
      console.error('PDF export failed:', err);
      setExportError(true);
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyWhatsApp = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(whatsAppSummaryText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = whatsAppSummaryText;
        ta.setAttribute('readonly', '');
        ta.className = 'fixed -left-[9999px] opacity-0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (!ok) throw new Error('Clipboard unavailable');
      }
      setWhatsAppCopyState('copied');
      setTimeout(() => setWhatsAppCopyState('idle'), 2500);
    } catch {
      setWhatsAppCopyState('error');
      setTimeout(() => setWhatsAppCopyState('idle'), 3500);
    }
  };

  const normalizedPhone = whatsAppPhone.replace(/\D/g, '');
  const formattedWaPhone = normalizedPhone.startsWith('0')
    ? `90${normalizedPhone.slice(1)}`
    : normalizedPhone.length === 10
    ? `90${normalizedPhone}`
    : normalizedPhone;
  const whatsAppHref = `https://wa.me/${formattedWaPhone}?text=${encodeURIComponent(whatsAppSummaryText)}`;

  return (
    <div className="space-y-6">
      {/* Ana Çıktı Merkezi: Belge Seçici + Bölüm Seçimi + Canlı A4 Önizleme */}
      <section className={`rounded-2xl border overflow-hidden ${surfaceCls}`}>
        {/* Üst Araç Çubuğu */}
        <div className={`px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${dividerCls}`}>
          {/* Belge Türü Seçici */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Çıktı belgesi seçimi"
              className={`inline-flex items-center p-1 rounded-xl border ${
                isDark ? 'bg-slate-950 border-slate-800' : 'bg-stone-100 border-stone-200'
              }`}
            >
              {[
                { id: 'offer' as const, label: 'Müşteri Teklif Belgesi' },
                { id: 'contract' as const, label: 'Resmi Yapım Sözleşmesi' },
              ].map((docBtn) => {
                const active = activeDocument === docBtn.id;
                return (
                  <button
                    key={docBtn.id}
                    type="button"
                    onClick={() => onChangeDocument(docBtn.id)}
                    className={`min-h-8 px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? isDark
                          ? 'bg-zinc-100 text-zinc-950 shadow-2xs'
                          : 'bg-zinc-900 text-white shadow-2xs'
                        : isDark
                        ? 'text-slate-400 hover:text-white'
                        : 'text-stone-600 hover:text-zinc-950'
                    }`}
                  >
                    {docBtn.label}
                  </button>
                );
              })}
            </div>

            <span className={`text-xs font-mono tabular-nums ${mutedCls}`}>
              A4 Dikey · {estimatedPages} Sayfa · {includedCount}/{sections.length} bölüm
            </span>
          </div>

          {/* Yakınlaştırma & Çıktı Aksiyonları */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setManualZoom(null)}
              className={`min-h-9 px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                manualZoom === null
                  ? isDark
                    ? 'bg-slate-800 text-amber-300'
                    : 'bg-stone-200/80 text-zinc-900'
                  : mutedCls
              }`}
            >
              Sığdır
            </button>
            <button
              type="button"
              aria-label="Uzaklaştır"
              disabled={zoom <= Math.min(32, fitZoom)}
              onClick={() => setManualZoom(Math.max(Math.min(32, fitZoom), zoom - 15))}
              className={`min-h-9 min-w-9 grid place-items-center rounded-lg disabled:opacity-40 cursor-pointer ${
                isDark ? 'hover:bg-slate-800' : 'hover:bg-stone-100'
              }`}
            >
              <ZoomOut className="size-4" />
            </button>
            <span className={`w-10 text-center text-xs font-mono tabular-nums font-semibold ${headingCls}`}>
              %{zoom}
            </span>
            <button
              type="button"
              aria-label="Yakınlaştır"
              disabled={zoom >= 130}
              onClick={() => setManualZoom(Math.min(130, zoom + 15))}
              className={`min-h-9 min-w-9 grid place-items-center rounded-lg disabled:opacity-40 cursor-pointer ${
                isDark ? 'hover:bg-slate-800' : 'hover:bg-stone-100'
              }`}
            >
              <ZoomIn className="size-4" />
            </button>

            <div className={`w-px h-5 mx-1 ${isDark ? 'bg-slate-800' : 'bg-stone-200'}`} />

            <button
              type="button"
              onClick={() => setIsFullModalOpen(true)}
              className={`min-h-9 inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'border-stone-300 bg-white text-zinc-800 hover:bg-stone-50'
              }`}
            >
              <Maximize2 className="size-3.5" />
              <span>Tam Ekran</span>
            </button>

            <button
              type="button"
              disabled={isContractBlocked}
              title={
                isContractBlocked
                  ? 'Resmi sözleşme yazdırma için tüm hak sahiplerinin T.C. Kimlik No ve telefon bilgisi zorunludur.'
                  : undefined
              }
              onClick={() => {
                if (isContractBlocked) return;
                if (iframeRef.current?.contentWindow) {
                  printIframeElement(iframeRef.current, filteredHtml, currentTitle);
                } else {
                  onPrintDocument(activeDocument, filteredHtml);
                }
              }}
              className={`min-h-9 inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${
                isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'border-stone-300 bg-white text-zinc-800 hover:bg-stone-50'
              }`}
            >
              <Printer className="size-3.5" />
              <span>Yazdır</span>
            </button>

            <button
              type="button"
              onClick={handlePdfClick}
              disabled={isExporting || isContractBlocked}
              title={
                isContractBlocked
                  ? 'Resmi sözleşme PDF çıktısı için tüm hak sahiplerinin T.C. Kimlik No ve telefon bilgisi zorunludur.'
                  : undefined
              }
              className={`min-h-9 inline-flex items-center gap-1.5 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed px-3.5 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                isDark
                  ? 'bg-zinc-100 hover:bg-white text-zinc-950'
                  : 'bg-zinc-900 hover:bg-zinc-800 text-white'
              }`}
            >
              {isExporting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <FileDown className="size-3.5" />
              )}
              <span>{isExporting ? 'Hazırlanıyor...' : 'PDF İndir'}</span>
            </button>
          </div>
        </div>

        {isContractBlocked && contractContactValidation && (
          <div
            role="alert"
            className={`px-5 py-3 border-b space-y-1.5 ${
              isDark
                ? 'bg-rose-950/40 border-rose-900/70 text-rose-200'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <AlertCircle className={`size-4 shrink-0 ${isDark ? 'text-rose-400' : 'text-rose-600'}`} />
                <span>
                  Resmi Sözleşme çıktısı için tüm hak sahiplerinin T.C. Kimlik No ve telefon bilgisi zorunludur ({contractContactValidation.issues.length} eksik kayıt).
                </span>
              </span>
              {onNavigateToOwnersStage && (
                <button
                  type="button"
                  onClick={onNavigateToOwnersStage}
                  className="min-h-8 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 text-[11px] font-semibold text-white whitespace-nowrap cursor-pointer transition-colors"
                >
                  4. Aşamaya Git
                </button>
              )}
            </div>
            <p className={`text-[11px] font-mono ${isDark ? 'text-rose-300/90' : 'text-rose-800'}`}>
              {contractContactValidation.issues.slice(0, 4).map((i) => i.message).join(' · ')}
              {contractContactValidation.issues.length > 4
                ? ` (+${contractContactValidation.issues.length - 4} bölüm daha)`
                : ''}
            </p>
          </div>
        )}

        {exportError && (
          <p role="alert" className={`px-5 py-2 text-xs font-semibold ${isDark ? 'text-rose-300 bg-rose-950/40' : 'text-rose-600 bg-rose-50'}`}>
            PDF oluşturulamadı. Lütfen tekrar deneyin.
          </p>
        )}

        {/* Sol: Bölüm Seçici · Sağ: Canlı A4 Önizleme */}
        <div className="flex flex-col lg:flex-row min-h-[620px] max-h-[780px]">
          <aside
            aria-label="Evrakta yer alacak bölümler"
            className={`w-full lg:w-72 xl:w-80 shrink-0 border-b lg:border-b-0 lg:border-r flex flex-col max-h-64 lg:max-h-none ${dividerCls} ${
              isDark ? 'bg-slate-900/90' : isGray ? 'bg-stone-100/80' : 'bg-stone-50/70'
            }`}
          >
            <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${dividerCls}`}>
              <div>
                <h3 className={`text-xs font-bold ${headingCls}`}>Evrak Bölüm Seçimi</h3>
                <p className={`text-[11px] ${mutedCls}`}>Önizleme, yazıcı ve PDF birebir eşleşir</p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  disabled={activeHiddenSet.size === 0}
                  className={`min-h-8 inline-flex items-center gap-1 px-2 rounded-md text-[11px] font-semibold disabled:opacity-40 cursor-pointer ${
                    isDark ? 'text-amber-300 hover:bg-slate-800' : 'text-zinc-800 hover:bg-stone-100'
                  }`}
                >
                  <CheckSquare className="size-3.5" />
                  <span>Tümü</span>
                </button>
                {activeHiddenSet.size > 0 && (
                  <button
                    type="button"
                    onClick={handleResetDefaults}
                    title="Varsayılana dön"
                    className={`min-h-8 w-8 grid place-items-center rounded-md cursor-pointer ${
                      isDark ? 'hover:bg-slate-800' : 'hover:bg-stone-200/70'
                    }`}
                  >
                    <RotateCcw className="size-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
              {sections.map((section) => {
                const isIncluded = !activeHiddenSet.has(section.id);
                const isLocked = Boolean(section.required) || (isIncluded && includedCount <= 1);
                return (
                  <label
                    key={section.id}
                    className={`flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-xs border transition-colors ${
                      isLocked ? 'cursor-not-allowed' : 'cursor-pointer'
                    } ${
                      isIncluded
                        ? isDark
                          ? 'bg-slate-800/80 border-slate-700 text-slate-100'
                          : 'bg-white border-stone-200 text-zinc-800'
                        : isDark
                        ? 'border-transparent text-slate-500 hover:bg-slate-800/40'
                        : 'border-transparent text-stone-400 hover:bg-white/60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isIncluded}
                      disabled={isLocked}
                      onChange={() => toggleSection(section)}
                      className={`mt-0.5 size-4 shrink-0 rounded disabled:opacity-60 ${
                        isDark ? 'accent-amber-400' : 'accent-zinc-900'
                      }`}
                    />
                    <span className="min-w-0 flex-1 leading-snug">
                      <span className="font-medium block">{section.label}</span>
                      {section.required && (
                        <span className={`text-[10px] block mt-0.5 ${mutedCls}`}>Zorunlu başlık</span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          </aside>

          {/* Canlı A4 Önizleme Tuvali */}
          <div ref={viewportRef} className={`flex-1 min-w-0 overflow-auto p-4 sm:p-6 ${canvasBg}`}>
            <div
              className="relative mx-auto bg-white shadow-md border border-stone-300/80"
              style={{
                width: pageWidth * scale,
                height: contentHeight * scale,
              }}
            >
              <iframe
                ref={iframeRef}
                srcDoc={filteredHtml}
                title={currentTitle}
                onLoad={measureIframeHeight}
                className="absolute left-0 top-0 origin-top-left border-0 bg-white"
                style={{
                  width: pageWidth,
                  height: contentHeight,
                  transform: `scale(${scale})`,
                }}
              />
              {pageBreakMarkers.map((marker, idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-zinc-700/60 flex justify-end"
                  style={{ top: marker.top * scale }}
                >
                  <span className="bg-zinc-900 text-white text-[9px] font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded-bl">
                    Sayfa {idx + 2}{marker.usesRepeatingHeader ? ' · Antet' : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* WhatsApp Müşteri Özeti Paylaşım Kartı */}
      <section className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${surfaceCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className={`text-sm font-semibold flex items-center gap-2 ${headingCls}`}>
              <MessageSquare className="size-4 text-emerald-600" aria-hidden="true" />
              <span>WhatsApp Müşteri Teklif Özeti</span>
            </h3>
            <p className={`text-xs mt-0.5 ${mutedCls}`}>
              Yalnızca müşteriye açık teklif rakamları ve ödeme özeti yer alır; şirket içi maliyet ve kâr verisi içermez.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="tel"
              value={whatsAppPhone}
              onChange={(e) => setWhatsAppPhone(e.target.value)}
              placeholder="Alıcı tel (05XX XXX XX XX)"
              aria-label="WhatsApp alıcı telefon numarası"
              className={`w-48 min-h-10 rounded-lg border px-3 text-xs font-mono tabular-nums focus:outline-none ${inputCls}`}
            />
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className={`min-h-10 inline-flex items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                whatsAppCopyState === 'copied'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              {whatsAppCopyState === 'copied' ? (
                <CheckCircle2 className="size-4" />
              ) : (
                <Copy className="size-4" />
              )}
              <span>{whatsAppCopyState === 'copied' ? 'Kopyalandı' : 'Metni Kopyala'}</span>
            </button>
            <a
              href={whatsAppHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-10 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 text-xs font-semibold text-white whitespace-nowrap transition-colors"
            >
              <ExternalLink className="size-4" />
              <span>WhatsApp&apos;ta Aç</span>
            </a>
          </div>
        </div>

        <pre
          className={`rounded-xl border p-4 text-xs font-mono whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto ${
            isDark
              ? 'bg-slate-950 border-slate-800 text-slate-300'
              : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          {whatsAppSummaryText}
        </pre>
      </section>

      {/* Tam Ekran Önizleme Modalı (Seçili Bölümlerle Birebir Senkronize) */}
      <PrintPreviewModal
        isOpen={isFullModalOpen}
        onClose={() => setIsFullModalOpen(false)}
        htmlContent={currentHtml}
        documentTitle={currentTitle}
        onPrint={(html) => onPrintDocument(activeDocument, html)}
        onExportPdf={(html) => onExportPdfDocument(activeDocument, html)}
        theme={theme}
        hiddenSectionIds={currentHiddenIds}
        onChangeHiddenSectionIds={setHiddenForCurrent}
        exportDisabled={isContractBlocked}
        exportDisabledReason={
          isContractBlocked && contractContactValidation
            ? `Resmi sözleşme çıktısı için tüm hak sahiplerinin T.C. Kimlik No ve telefon bilgisi zorunludur (${contractContactValidation.issues.length} eksik kayıt).`
            : undefined
        }
      />
    </div>
  );
};
