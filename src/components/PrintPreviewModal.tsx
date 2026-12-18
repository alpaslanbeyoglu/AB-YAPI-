import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Printer,
  FileDown,
  ZoomIn,
  ZoomOut,
  Loader2,
  SlidersHorizontal,
  CheckSquare,
  RotateCcw,
} from 'lucide-react';
import { AppTheme } from '../types';
import {
  applyPrintSectionFilter,
  extractPrintSections,
  PrintDocumentSection,
} from '../utils/printDocumentSections';
import {
  A4_MM,
  A4_PX,
  collectDocumentLayoutMetrics,
  computeSmartPageSlices,
} from '../utils/a4Pagination';
import { printIframeElement } from '../utils/pdfExport';

interface PrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  htmlContent: string;
  documentTitle: string;
  onPrint: (filteredHtml: string) => void;
  onExportPdf: (filteredHtml: string) => Promise<void>;
  theme?: AppTheme;
  hiddenSectionIds?: string[];
  onChangeHiddenSectionIds?: (ids: string[]) => void;
  exportDisabled?: boolean;
  exportDisabledReason?: string;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  isOpen,
  onClose,
  htmlContent,
  documentTitle,
  onPrint,
  onExportPdf,
  theme = 'light',
  hiddenSectionIds: controlledHiddenIds,
  onChangeHiddenSectionIds,
  exportDisabled = false,
  exportDisabledReason,
}) => {
  const pageWidth = A4_PX.width; // ~793.7px
  const pageHeight = A4_PX.height; // ~1122.5px
  const viewportRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [contentHeight, setContentHeight] = useState<number>(pageHeight);
  const [pageBreakMarkers, setPageBreakMarkers] = useState<
    Array<{ top: number; usesRepeatingHeader: boolean }>
  >([]);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const [showMobileSections, setShowMobileSections] = useState(false);
  const [internalHiddenIds, setInternalHiddenIds] = useState<string[]>([]);

  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const sections: PrintDocumentSection[] = useMemo(
    () => (isOpen ? extractPrintSections(htmlContent) : []),
    [isOpen, htmlContent]
  );

  const hiddenIds = controlledHiddenIds ?? internalHiddenIds;
  const setHiddenIds = (next: string[]) => {
    if (onChangeHiddenSectionIds) {
      onChangeHiddenSectionIds(next);
    } else {
      setInternalHiddenIds(next);
    }
  };

  // Prune any hidden IDs that no longer exist in the current document
  const activeHiddenSet = useMemo(() => {
    const validIds = new Set(sections.map((s) => s.id));
    return new Set(hiddenIds.filter((id) => validIds.has(id)));
  }, [hiddenIds, sections]);

  const includedCount = Math.max(0, sections.length - activeHiddenSet.size);

  const filteredHtml = useMemo(
    () => applyPrintSectionFilter(htmlContent, activeHiddenSet),
    [htmlContent, activeHiddenSet]
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    const viewport = viewportRef.current;
    if (!isOpen || !dialog || !viewport) return;
    if (!dialog.open) {
      dialog.showModal();
    }
    const updateWidth = () => setAvailableWidth(Math.max(240, viewport.clientWidth - 32));
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(viewport);
    return () => {
      observer.disconnect();
      if (dialog.open) {
        dialog.close();
      }
    };
  }, [isOpen]);

  const measureIframeHeight = () => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc || !doc.body) return;
      const bodyHeight = doc.body.scrollHeight || 0;
      const docElHeight = doc.documentElement?.scrollHeight || 0;
      const measured = Math.max(bodyHeight, docElHeight, pageHeight);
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
      setPageBreakMarkers(
        slices.slice(0, -1).map((s, idx) => ({
          top: metrics.contentTopOffset + s.endY,
          usesRepeatingHeader: Boolean(slices[idx + 1]?.usesRepeatingHeader),
        }))
      );
    } catch {
      setContentHeight(pageHeight);
      setPageBreakMarkers([]);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const t1 = window.setTimeout(measureIframeHeight, 120);
    const t2 = window.setTimeout(measureIframeHeight, 450);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isOpen, filteredHtml]);

  if (!isOpen) return null;

  const fitZoom =
    availableWidth > 0 ? Math.min(100, Math.max(30, Math.floor((availableWidth / pageWidth) * 100))) : 90;
  const zoom = manualZoom ?? fitZoom;
  const scale = zoom / 100;
  const estimatedPageCount = Math.max(1, pageBreakMarkers.length + 1);

  const toggleSection = (section: PrintDocumentSection) => {
    if (section.required) return;
    const isCurrentlyHidden = activeHiddenSet.has(section.id);
    if (!isCurrentlyHidden && includedCount <= 1) {
      // Prevent creating an empty document
      return;
    }
    const next = new Set(activeHiddenSet);
    if (isCurrentlyHidden) {
      next.delete(section.id);
    } else {
      next.add(section.id);
    }
    setHiddenIds(Array.from(next));
  };

  const handleSelectAll = () => {
    setHiddenIds([]);
  };

  const handleResetDefaults = () => {
    const defaultHidden = sections
      .filter((s) => !s.required && s.defaultIncluded === false)
      .map((s) => s.id);
    setHiddenIds(defaultHidden);
  };

  const handlePdfClick = async () => {
    if (isExporting || exportDisabled) return;
    setExportError(false);
    setIsExporting(true);
    try {
      await onExportPdf(filteredHtml);
    } catch (err) {
      console.error('PDF export failed:', err);
      setExportError(true);
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrintClick = () => {
    if (exportDisabled) return;
    const iframe = iframeRef.current;
    if (iframe?.contentWindow && iframe.contentDocument?.body?.innerHTML.trim()) {
      printIframeElement(iframe, filteredHtml, documentTitle);
      return;
    }
    onPrint(filteredHtml);
  };

  const dialogBg = isDark
    ? 'bg-slate-900 text-slate-100 border border-slate-700'
    : isGray
    ? 'bg-slate-100 text-slate-900 border border-slate-300'
    : 'bg-white text-slate-900 border border-slate-200';
  const chromeBg = isDark
    ? 'bg-slate-900 border-slate-800'
    : isGray
    ? 'bg-slate-100 border-slate-300'
    : 'bg-white border-slate-200';
  const sidebarBg = isDark
    ? 'bg-slate-900/95 border-slate-800'
    : isGray
    ? 'bg-slate-100 border-slate-300'
    : 'bg-slate-50/80 border-slate-200';
  const canvasBg = isDark ? 'bg-slate-950' : isGray ? 'bg-slate-300/70' : 'bg-slate-200/70';
  const headingCls = isDark ? 'text-white' : 'text-slate-900';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-500';
  const iconBtnCls = isDark
    ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900';

  const hasSections = sections.length > 0;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="print-preview-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={`m-auto max-h-none w-[calc(100%_-_1rem)] max-w-7xl overflow-hidden rounded-2xl p-0 shadow-2xl backdrop:bg-slate-950/75 ${dialogBg}`}
    >
      <div className="flex h-[92dvh] flex-col">
        {/* Top Bar */}
        <header
          className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5 sm:px-5 shrink-0 ${chromeBg}`}
        >
          <div className="min-w-0 flex-1">
            <h2 id="print-preview-title" className={`truncate text-sm font-bold ${headingCls}`}>
              {documentTitle}
            </h2>
            <div className={`mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums ${mutedCls}`}>
              <span>A4 Dikey (14/12/16mm)</span>
              <span aria-hidden="true">·</span>
              <span>{estimatedPageCount} Sayfa</span>
              {hasSections && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {includedCount} / {sections.length} bölüm aktif
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {hasSections && (
              <button
                type="button"
                onClick={() => setShowMobileSections((prev) => !prev)}
                aria-expanded={showMobileSections}
                className={`lg:hidden min-h-10 inline-flex items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  showMobileSections
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : isDark
                    ? 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <SlidersHorizontal className="size-3.5 shrink-0" />
                <span>Evrak İçeriği ({includedCount}/{sections.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setManualZoom(null)}
              aria-pressed={manualZoom === null}
              className={`min-h-10 rounded-lg px-3 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                manualZoom === null
                  ? isDark
                    ? 'bg-indigo-950/70 text-indigo-300'
                    : 'bg-indigo-50 text-indigo-700'
                  : iconBtnCls
              }`}
            >
              Ekrana sığdır
            </button>

            <button
              type="button"
              aria-label="Uzaklaştır"
              disabled={zoom <= Math.min(30, fitZoom)}
              onClick={() => setManualZoom(Math.max(Math.min(30, fitZoom), zoom - 15))}
              className={`grid min-h-10 min-w-10 place-items-center rounded-lg cursor-pointer transition-colors disabled:opacity-40 ${iconBtnCls}`}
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
              className={`grid min-h-10 min-w-10 place-items-center rounded-lg cursor-pointer transition-colors disabled:opacity-40 ${iconBtnCls}`}
            >
              <ZoomIn className="size-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Önizlemeyi kapat"
              className={`grid min-h-10 min-w-10 place-items-center rounded-lg cursor-pointer transition-colors ${iconBtnCls}`}
            >
              <X className="size-5" />
            </button>
          </div>
        </header>

        {/* Main Split: Section Picker + Live A4 Preview */}
        <div className="min-h-0 flex-1 flex flex-col lg:flex-row overflow-hidden">
          {hasSections && (
            <aside
              aria-label="Yazdırılacak evrak bölümleri"
              className={`${
                showMobileSections ? 'flex' : 'hidden'
              } lg:flex flex-col w-full lg:w-72 xl:w-80 shrink-0 border-b lg:border-b-0 lg:border-r max-h-60 lg:max-h-none overflow-hidden ${sidebarBg}`}
            >
              <div
                className={`flex items-center justify-between gap-2 px-4 py-3 border-b ${
                  isDark ? 'border-slate-800' : 'border-slate-200'
                }`}
              >
                <div>
                  <h3 className={`text-xs font-bold ${headingCls}`}>Yazdırılacak Bölümler</h3>
                  <p className={`text-[11px] mt-0.5 ${mutedCls}`}>
                    Çıktıda yer alacak içerikleri seçin
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    disabled={activeHiddenSet.size === 0}
                    title="Tüm bölümleri dahil et"
                    className={`min-h-8 inline-flex items-center gap-1 rounded-md px-2 text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-40 ${
                      isDark
                        ? 'text-indigo-300 hover:bg-slate-800'
                        : 'text-indigo-700 hover:bg-indigo-50'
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
                      className={`min-h-8 grid w-8 place-items-center rounded-md cursor-pointer transition-colors ${iconBtnCls}`}
                    >
                      <RotateCcw className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
                {sections.map((section) => {
                  const isIncluded = !activeHiddenSet.has(section.id);
                  const isLastIncluded = isIncluded && includedCount <= 1;
                  const isLocked = !!section.required || isLastIncluded;

                  return (
                    <label
                      key={section.id}
                      className={`flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-xs transition-colors border ${
                        isLocked ? 'cursor-not-allowed' : 'cursor-pointer'
                      } ${
                        isIncluded
                          ? isDark
                            ? 'bg-slate-800/80 border-slate-700 text-slate-100'
                            : 'bg-white border-slate-200 text-slate-800'
                          : isDark
                          ? 'bg-transparent border-transparent text-slate-500 hover:bg-slate-800/40'
                          : 'bg-transparent border-transparent text-slate-400 hover:bg-white/60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isIncluded}
                        disabled={isLocked}
                        onChange={() => toggleSection(section)}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-400 text-indigo-600 focus:ring-indigo-500 disabled:opacity-60"
                      />
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="font-semibold block">{section.label}</span>
                        {section.required && (
                          <span className={`text-[10px] block mt-0.5 ${mutedCls}`}>
                            Zorunlu başlık bölümü
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>

              <div
                className={`px-4 py-2.5 border-t text-[11px] leading-snug ${
                  isDark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'
                }`}
              >
                Seçimleriniz önizlemeye, yazıcı çıktısına ve PDF dosyasına birebir uygulanır.
              </div>
            </aside>
          )}

          {/* Live A4 Preview Canvas */}
          <div ref={viewportRef} className={`min-h-0 flex-1 overflow-auto p-4 sm:p-6 ${canvasBg}`}>
            <div
              className="relative mx-auto bg-white shadow-lg border border-slate-300/80"
              style={{
                width: pageWidth * scale,
                height: contentHeight * scale,
              }}
            >
              <iframe
                ref={iframeRef}
                srcDoc={filteredHtml}
                title={documentTitle}
                onLoad={measureIframeHeight}
                className="absolute left-0 top-0 origin-top-left border-0 bg-white"
                style={{
                  width: pageWidth,
                  height: contentHeight,
                  transform: `scale(${scale})`,
                }}
              />

              {/* Real non-cutting A4 page-break reference lines matching PDF/Print */}
              {pageBreakMarkers.map((marker, idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-indigo-500/70 flex justify-end"
                  style={{ top: marker.top * scale }}
                >
                  <span className="bg-indigo-600 text-white text-[9px] font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded-bl">
                    Sayfa {idx + 2}{marker.usesRepeatingHeader ? ' · Antet' : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <footer
          className={`flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 sm:px-5 shrink-0 ${chromeBg}`}
        >
          <div className="min-w-0">
            {exportDisabled && exportDisabledReason ? (
              <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                {exportDisabledReason}
              </p>
            ) : exportError ? (
              <p role="alert" className="text-xs font-semibold text-rose-600">
                PDF oluşturulamadı. Lütfen tekrar deneyin.
              </p>
            ) : (
              <p className={`text-xs ${mutedCls}`}>
                Önizlenen belge, yazdırılan çıktı ve indirilen PDF birebir aynıdır.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrintClick}
              disabled={exportDisabled}
              title={exportDisabled ? exportDisabledReason : undefined}
              className={`flex min-h-10 items-center gap-2 rounded-xl border px-4 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${
                isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Printer className="size-4 shrink-0" />
              <span>Yazdır</span>
            </button>
            <button
              type="button"
              onClick={handlePdfClick}
              disabled={isExporting || exportDisabled}
              title={exportDisabled ? exportDisabledReason : undefined}
              className="flex min-h-10 items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 text-xs font-semibold text-white whitespace-nowrap cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isExporting ? (
                <Loader2 className="size-4 animate-spin shrink-0" />
              ) : (
                <FileDown className="size-4 shrink-0" />
              )}
              <span>{isExporting ? 'Hazırlanıyor...' : 'PDF İndir'}</span>
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
};
