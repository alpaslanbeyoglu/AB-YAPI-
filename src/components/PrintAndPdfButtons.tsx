import React,{ useEffect,useState } from 'react';
import { Printer,FileDown,Loader2,Eye } from 'lucide-react';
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
            className={`min-h-9 flex items-center gap-1.5 px-3 py-1.5 border rounded-xl text-xs font-semibold whitespace-nowrap transition-colors active:scale-95 cursor-pointer ${
              isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700'
                : 'bg-white hover:bg-stone-50 text-zinc-800 border-stone-200'
            }`}
            title="Çıktıyı önizleyin ve evrakta yer alacak bölümleri seçin"
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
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
          className={`min-h-9 flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors disabled:opacity-50 active:scale-95 cursor-pointer ${
            isDark
              ? 'bg-zinc-100 hover:bg-white text-zinc-950'
              : 'bg-zinc-900 hover:bg-zinc-800 text-white'
          }`}
          title="Önizleme ile birebir aynı A4 PDF belgesini indirin"
        >
          {isExportingPdf ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <FileDown className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{isExportingPdf ? 'PDF Hazırlanıyor...' : pdfLabel}</span>
        </button>

        {/* Yazdır Butonu */}
        <button
          type="button"
          onClick={() => handlePrintClick()}
          disabled={disabled}
          className={`min-h-9 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors active:scale-95 cursor-pointer ${
            isDark
              ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700'
              : isGray
              ? 'bg-stone-100 hover:bg-stone-200 text-zinc-800 border-stone-300'
              : 'bg-stone-50 hover:bg-stone-100 text-zinc-700 border-stone-200'
          }`}
          title="Önizleme ile birebir aynı çıktıyı yazıcıya gönderin"
        >
          <Printer className="w-3.5 h-3.5 shrink-0" />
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
