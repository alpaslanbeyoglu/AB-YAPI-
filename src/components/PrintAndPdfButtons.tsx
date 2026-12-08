import React, { useEffect, useState } from 'react';
import { Printer, FileDown, Loader2, Eye } from 'lucide-react';
import { AppTheme } from '../types';
import { PrintPreviewModal } from './PrintPreviewModal';
import { applyPrintSectionFilter } from '../utils/printDocumentSections';

interface PrintAndPdfButtonsProps {
  onExportPdf: (filteredHtml?: string) => Promise<void>;
  onPrint: (filteredHtml?: string) => void;
  getHtmlContent?: () => string;
  documentTitle?: string;
  pdfFilename?: string;
  pdfLabel?: string;
  printLabel?: string;
  previewLabel?: string;
  theme?: AppTheme;
  className?: string;
  disabled?: boolean;
}

export const PrintAndPdfButtons: React.FC<PrintAndPdfButtonsProps> = ({
  onExportPdf,
  onPrint,
  getHtmlContent,
  documentTitle = 'Yazdırma Çıktısı',
  pdfLabel = 'PDF İndir',
  printLabel = 'Yazdır',
  previewLabel = 'Önizle',
  theme = 'light',
  className = '',
  disabled = false,
}) => {
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [hiddenSectionIds, setHiddenSectionIds] = useState<string[]>([]);

  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  // Reset per-document section filter when switching between distinct documents
  useEffect(() => {
    setHiddenSectionIds([]);
  }, [documentTitle]);

  const buildFilteredHtml = (): string | undefined => {
    if (!getHtmlContent) return undefined;
    const rawHtml = getHtmlContent();
    return applyPrintSectionFilter(rawHtml, hiddenSectionIds);
  };

  const handlePdfClick = async (overrideHtml?: string) => {
    if (isExportingPdf || disabled) return;
    setIsExportingPdf(true);
    setStatusMessage('PDF hazırlanıyor...');
    try {
      const htmlToExport = overrideHtml !== undefined ? overrideHtml : buildFilteredHtml();
      await onExportPdf(htmlToExport);
      setStatusMessage(null);
    } catch (err: any) {
      console.error('PDF export error:', err);
      setStatusMessage('PDF oluşturulamadı');
      setTimeout(() => setStatusMessage(null), 3000);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrintClick = (overrideHtml?: string) => {
    if (disabled) return;
    const htmlToPrint = overrideHtml !== undefined ? overrideHtml : buildFilteredHtml();
    onPrint(htmlToPrint);
  };

  const handlePreviewClick = () => {
    if (disabled || !getHtmlContent) return;
    setIsPreviewOpen(true);
  };

  const currentHtml = isPreviewOpen && getHtmlContent ? getHtmlContent() : '';
  const hasCustomFilter = hiddenSectionIds.length > 0;

  return (
    <>
      <div className={`flex flex-wrap items-center gap-2 ${className}`}>
        {/* Önizleme ve İçerik Seçim Butonu */}
        {getHtmlContent && (
          <button
            type="button"
            onClick={handlePreviewClick}
            disabled={disabled}
            className={`min-h-10 flex items-center gap-2 px-3.5 py-2 border rounded-xl text-xs font-semibold shadow-xs whitespace-nowrap transition-colors active:scale-95 cursor-pointer ${
              isDark
                ? 'bg-indigo-950/60 hover:bg-indigo-900/70 text-indigo-200 border-indigo-700'
                : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
            }`}
            title="Çıktıyı önizleyin ve evrakta yer alacak bölümleri seçin"
          >
            <Eye className="w-4 h-4 shrink-0" />
            <span>{previewLabel}</span>
            {hasCustomFilter && (
              <span className="font-mono tabular-nums text-[10px] opacity-80">
                (-{hiddenSectionIds.length})
              </span>
            )}
          </button>
        )}

        {/* PDF İndir Butonu */}
        <button
          type="button"
          onClick={() => handlePdfClick()}
          disabled={isExportingPdf || disabled}
          className="min-h-10 flex items-center gap-2 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs whitespace-nowrap transition-colors disabled:opacity-50 active:scale-95 cursor-pointer"
          title="Önizleme ile birebir aynı A4 PDF belgesini indirin"
        >
          {isExportingPdf ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <FileDown className="w-4 h-4 shrink-0" />
          )}
          <span>{isExportingPdf ? 'PDF Hazırlanıyor...' : pdfLabel}</span>
        </button>

        {/* Yazdır Butonu */}
        <button
          type="button"
          onClick={() => handlePrintClick()}
          disabled={disabled}
          className={`min-h-10 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors active:scale-95 cursor-pointer ${
            isDark
              ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700'
              : isGray
              ? 'bg-slate-200 hover:bg-slate-300 text-slate-800 border-slate-300'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
          }`}
          title="Önizleme ile birebir aynı çıktıyı yazıcıya gönderin"
        >
          <Printer className="w-4 h-4 shrink-0" />
          <span>{printLabel}</span>
        </button>

        {statusMessage && (
          <span className="text-[11px] text-amber-600 font-medium ml-1">
            {statusMessage}
          </span>
        )}
      </div>

      {getHtmlContent && (
        <PrintPreviewModal
          isOpen={isPreviewOpen}
          onClose={() => setIsPreviewOpen(false)}
          htmlContent={currentHtml}
          documentTitle={documentTitle}
          onPrint={(filteredHtml) => handlePrintClick(filteredHtml)}
          onExportPdf={(filteredHtml) => handlePdfClick(filteredHtml)}
          theme={theme}
          hiddenSectionIds={hiddenSectionIds}
          onChangeHiddenSectionIds={setHiddenSectionIds}
        />
      )}
    </>
  );
};
