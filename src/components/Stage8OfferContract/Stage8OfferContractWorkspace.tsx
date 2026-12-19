import React,{ useEffect,useMemo,useState } from 'react';
import {
ArrowRight,
CheckCircle2,
FileText,
History,
Printer,
Save,
ScrollText,
} from 'lucide-react';
import { AppTheme,CalculationResult,ProjectParams,ProposalStatus } from '../../types';
import { useCompanyProfile } from '../../context/CompanyProfileContext';
import {
appendOfferStatusHistory,
buildCustomerOfferPayload,
buildInitializedOfferMeta,
computeValidUntilIso,
createOfferVersionSnapshot,
formatTurkishDate,
generateCustomerWhatsAppSummary,
} from '../../utils/customerOfferBoundary';
import { generateOfferHtmlFromPayload } from '../../utils/offerReportExport';
import {
buildContractDocumentModel,
renderContractDocumentHtml,
} from '../../utils/contractDocumentEngine';
import { exportHtmlToPdf,printHtmlContent } from '../../utils/pdfExport';
import { sanitizeCustomerMessageText } from '../../utils/textSanitizer';
import {
doesOffer3DPreviewMatchProject,
loadProjectScopedOffer3DPreview,
Offer3DPreviewRecord,
resolveOffer3DPreviewProjectId,
} from '../../utils/workflowConsistencyUtils';
import type { WorkbenchEvaluation } from '../ProjectWorkbench/WorkbenchLiveSummary';
import {
OfferAttachmentImage,
Stage8OfferPreparePanel,
} from './Stage8OfferPreparePanel';
import { Stage8ContractEditorPanel } from './Stage8ContractEditorPanel';
import {
OutputDocumentKind,
Stage8OutputHubPanel,
} from './Stage8OutputHubPanel';
import {
OFFER_STATUS_OPTIONS,
Stage8TrackingPanel,
} from './Stage8TrackingPanel';

type Stage8TabId = 'offer' | 'contract' | 'output' | 'tracking';

export interface Stage8OfferContractWorkspaceProps {
  params: ProjectParams;
  results: CalculationResult;
  onUpdateParam?: (key: keyof ProjectParams, val: any) => void;
  onUpdateAllParams?: (partial: Partial<ProjectParams>) => void;
  onSaveOffer?: (offerMeta: ProjectParams['offerMeta']) => boolean;
  onNavigateToSurec?: () => void;
  onSelectWorkbenchStage?: (stage: number, focusFieldId?: string) => void;
  evaluation?: WorkbenchEvaluation;
  theme?: AppTheme;
  activeSection?: Stage8TabId;
  sectionRequestTick?: number;
  onChangeActiveSection?: (tab: Stage8TabId) => void;
}

export const Stage8OfferContractWorkspace: React.FC<Stage8OfferContractWorkspaceProps> = ({
  params,
  results,
  onUpdateParam,
  onUpdateAllParams,
  onSaveOffer,
  onNavigateToSurec,
  onSelectWorkbenchStage,
  evaluation,
  theme = 'light',
  activeSection,
  sectionRequestTick = 0,
  onChangeActiveSection,
}) => {
  const { profile } = useCompanyProfile();

  const [internalTab, setInternalTab] = useState<Stage8TabId>(activeSection || 'offer');
  const [outputDocKind, setOutputDocKind] = useState<OutputDocumentKind>(
    activeSection === 'contract' ? 'contract' : 'offer'
  );
  const [saveNotice, setSaveNotice] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [versionSavedNotice, setVersionSavedNotice] = useState<string | null>(null);
  const [uploadFeedback, setUploadFeedback] = useState<string | null>(null);

  const currentTab: Stage8TabId = internalTab;

  useEffect(() => {
    if (activeSection) {
      setInternalTab(activeSection);
      if (activeSection === 'contract') setOutputDocKind('contract');
      else if (activeSection === 'offer') setOutputDocKind('offer');
    }
  }, [activeSection, sectionRequestTick]);

  const setActiveTab = (next: Stage8TabId) => {
    setInternalTab(next);
    onChangeActiveSection?.(next);
  };

  // Safe parameter updaters
  const handleUpdateParam = (key: keyof ProjectParams, val: any) => {
    if (onUpdateParam) {
      onUpdateParam(key, val);
    } else if (onUpdateAllParams) {
      onUpdateAllParams({ [key]: val } as Partial<ProjectParams>);
    }
  };

  const handleUpdateAllParams = (partial: Partial<ProjectParams>) => {
    if (onUpdateAllParams) {
      onUpdateAllParams(partial);
    } else if (onUpdateParam) {
      (Object.keys(partial) as Array<keyof ProjectParams>).forEach((k) => {
        onUpdateParam(k, partial[k]);
      });
    }
  };

  // Project-scoped 3D preview & image attachments
  const projectKey = resolveOffer3DPreviewProjectId({
    projectName: params.projectName,
    projectAddress: params.projectAddress,
  });

  const [saved3DPreview, setSaved3DPreview] = useState<Offer3DPreviewRecord | null>(() =>
    loadProjectScopedOffer3DPreview({
      projectName: params.projectName,
      projectAddress: params.projectAddress,
    })
  );

  const [uploadedImages, setUploadedImages] = useState<OfferAttachmentImage[]>(() => {
    const initial3D = loadProjectScopedOffer3DPreview({
      projectName: params.projectName,
      projectAddress: params.projectAddress,
    });
    if (!initial3D?.url) return [];
    return [
      {
        id: `stage6-3d-${initial3D.updatedAt || 'initial'}`,
        url: initial3D.url,
        name: '3D_Bina_Modeli.png',
        caption: initial3D.caption || '3D Mimari Bina Perspektif Görünümü',
        projectKey,
      },
    ];
  });

  useEffect(() => {
    const matched = loadProjectScopedOffer3DPreview({
      projectName: params.projectName,
      projectAddress: params.projectAddress,
    });
    setSaved3DPreview(matched);
    setUploadedImages((prev) => {
      const filtered = prev.filter((img) =>
        img.id.startsWith('stage6-3d-')
          ? Boolean(matched && img.url === matched.url)
          : !img.projectKey || img.projectKey === projectKey
      );
      if (matched?.url && !filtered.some((img) => img.url === matched.url) && filtered.length < 6) {
        return [
          {
            id: `stage6-3d-${matched.updatedAt || 'synced'}`,
            url: matched.url,
            name: '3D_Bina_Modeli.png',
            caption: matched.caption || '3D Mimari Bina Perspektif Görünümü',
            projectKey,
          },
          ...filtered,
        ];
      }
      return filtered;
    });
  }, [params.projectName, params.projectAddress, projectKey]);

  const handleAttach3DPreview = () => {
    if (!saved3DPreview || !doesOffer3DPreviewMatchProject(saved3DPreview, {
      projectName: params.projectName,
      projectAddress: params.projectAddress,
    })) {
      return;
    }
    if (uploadedImages.some((img) => img.url === saved3DPreview.url)) return;
    if (uploadedImages.length >= 6) {
      setUploadFeedback('En fazla 6 görsel eklenebilir. Yeni görsel eklemek için mevcutlardan birini kaldırın.');
      return;
    }
    setUploadedImages((prev) => [
      {
        id: `stage6-3d-${saved3DPreview.updatedAt || Date.now()}`,
        url: saved3DPreview.url,
        name: '3D_Bina_Modeli.png',
        caption: saved3DPreview.caption || '3D Mimari Bina Perspektif Görünümü',
        projectKey,
      },
      ...prev,
    ]);
    setUploadFeedback(null);
  };

  const handleUploadFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = Math.max(0, 6 - uploadedImages.length);
    if (remaining === 0) {
      setUploadFeedback('En fazla 6 görsel eklenebilir.');
      return;
    }
    const toProcess = Array.from(files).slice(0, remaining);
    let skipped = 0;
    toProcess.forEach((file) => {
      if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
        skipped += 1;
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const url = typeof reader.result === 'string' ? reader.result : '';
        if (!url) return;
        setUploadedImages((prev) => {
          if (prev.length >= 6) return prev;
          return [
            ...prev,
            {
              id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              url,
              name: file.name,
              caption: file.name.replace(/\.[^.]+$/, ''),
              projectKey,
            },
          ];
        });
      };
      reader.readAsDataURL(file);
    });
    setUploadFeedback(
      skipped > 0
        ? `${skipped} dosya 5 MB sınırını aştığı veya görsel olmadığı için atlandı.`
        : null
    );
  };

  const handleUpdateImageCaption = (id: string, caption: string) => {
    setUploadedImages((prev) => prev.map((img) => (img.id === id ? { ...img, caption } : img)));
  };

  const handleRemoveImage = (id: string) => {
    setUploadedImages((prev) => prev.filter((img) => img.id !== id));
    setUploadFeedback(null);
  };

  // Offer Meta & Customer Boundary Payload
  const effectiveOfferMeta = useMemo(
    () => params.offerMeta || buildInitializedOfferMeta(params, profile.companyName),
    [params, profile.companyName]
  );

  const currentStatus: ProposalStatus =
    params.proposalStatus || (params.isOfferAccepted ? 'accepted' : 'draft');

  const customerPayload = useMemo(
    () =>
      buildCustomerOfferPayload(
        { ...params, offerMeta: effectiveOfferMeta },
        results,
        profile,
        uploadedImages.map((img) => ({ url: img.url, caption: img.caption }))
      ),
    [params, effectiveOfferMeta, results, profile, uploadedImages]
  );

  // Single-source-of-truth A4 HTML generators for BOTH Offer and Contract
  const offerHtml = useMemo(
    () => generateOfferHtmlFromPayload(customerPayload),
    [customerPayload]
  );

  const contractModel = useMemo(
    () => buildContractDocumentModel({ ...params, offerMeta: effectiveOfferMeta }, results, profile),
    [params, effectiveOfferMeta, results, profile]
  );

  const contractHtml = useMemo(
    () => renderContractDocumentHtml(contractModel),
    [contractModel]
  );

  const whatsAppSummaryText = useMemo(
    () => sanitizeCustomerMessageText(generateCustomerWhatsAppSummary(customerPayload)),
    [customerPayload]
  );

  // Handlers: Save, Validity, Status, Versions, Internal Notes
  const handleSaveOfferClick = () => {
    const initialized = params.offerMeta || effectiveOfferMeta;
    handleUpdateParam('offerMeta', initialized);
    if (onSaveOffer) {
      onSaveOffer(initialized);
    }
    setSaveNotice(true);
    setTimeout(() => setSaveNotice(false), 2600);
  };

  const handleChangeValidityDays = (days: number) => {
    const createdAt = effectiveOfferMeta.createdAt || new Date().toISOString();
    const nextMeta = {
      ...effectiveOfferMeta,
      validityDays: days,
      validUntil: computeValidUntilIso(createdAt, days),
    };
    handleUpdateParam('offerMeta', nextMeta);
  };

  const handleChangeStatus = (nextStatus: ProposalStatus) => {
    const nextMeta = appendOfferStatusHistory(
      { ...params, offerMeta: effectiveOfferMeta },
      profile.companyName,
      currentStatus,
      nextStatus
    );
    handleUpdateAllParams({
      proposalStatus: nextStatus,
      isOfferAccepted:
        nextStatus === 'accepted' || nextStatus === 'contracted' || nextStatus === 'active_site',
      offerMeta: nextMeta,
    });
    const statusLabel = OFFER_STATUS_OPTIONS.find((o) => o.value === nextStatus)?.label || nextStatus;
    setStatusFeedback(`Teklif durumu "${statusLabel}" olarak güncellendi.`);
    setTimeout(() => setStatusFeedback(null), 2800);
  };

  const handleCreateVersion = (note: string) => {
    const { nextOfferMeta, snapshot } = createOfferVersionSnapshot(
      { ...params, offerMeta: effectiveOfferMeta },
      results,
      profile,
      uploadedImages.map((img) => ({ url: img.url, caption: img.caption })),
      note || undefined
    );
    handleUpdateParam('offerMeta', nextOfferMeta);
    onSaveOffer?.(nextOfferMeta);
    setVersionSavedNotice(`Sürüm v${snapshot.version} başarıyla kaydedildi.`);
    setTimeout(() => setVersionSavedNotice(null), 3000);
  };

  const handleUpdateInternalNotes = (notes: string) => {
    handleUpdateParam('offerMeta', {
      ...effectiveOfferMeta,
      internalNotes: notes,
    });
  };

  // Unified Print & PDF Handlers
  const safeProjectSlug = (params.projectAddress || params.projectName || 'Proje')
    .replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g, '_')
    .slice(0, 28);
  const safeCompSlug = (profile.companyName || 'AB_YAPI').replace(
    /[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g,
    '_'
  );

  const handlePrintDocument = (kind: OutputDocumentKind, filteredHtml: string) => {
    if (kind === 'contract' && !contractModel.contactValidation.isValid) {
      return;
    }
    const title =
      kind === 'offer'
        ? `${safeCompSlug}_Teklif_${effectiveOfferMeta.proposalNumber}_v${effectiveOfferMeta.currentVersion || 1}`
        : `${safeCompSlug}_Resmi_Sozlesme_${safeProjectSlug}`;
    printHtmlContent(filteredHtml, title);
  };

  const handleExportPdfDocument = async (kind: OutputDocumentKind, filteredHtml: string) => {
    if (kind === 'contract' && !contractModel.contactValidation.isValid) {
      return;
    }
    const dateSlug = new Date().toISOString().slice(0, 10);
    const fileName =
      kind === 'offer'
        ? `${safeCompSlug}_Teklif_${effectiveOfferMeta.proposalNumber}_v${effectiveOfferMeta.currentVersion || 1}_${safeProjectSlug}.pdf`
        : `${safeCompSlug}_Resmi_Sozlesme_${safeProjectSlug}_${dateSlug}.pdf`;
    await exportHtmlToPdf(filteredHtml, fileName);
  };

  // Theme tokens
  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const headerCardCls = isDark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : isGray
    ? 'bg-white border-stone-300 text-zinc-900'
    : 'bg-white border-stone-200/90 text-zinc-900 arch-card';

  const dividerCls = isDark ? 'border-slate-800' : isGray ? 'border-stone-300' : 'border-stone-200/80';
  const headingCls = isDark ? 'text-slate-100' : 'text-zinc-900';
  const mutedCls = isDark ? 'text-slate-400' : 'text-stone-500';

  const criticalIssues = useMemo(
    () => (evaluation?.issues || []).filter((i) => i.severity === 'critical'),
    [evaluation]
  );

  const statusLabel =
    OFFER_STATUS_OPTIONS.find((o) => o.value === currentStatus)?.label || 'Taslak';

  const tabs: Array<{ id: Stage8TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'offer', label: 'Teklif Hazırla', icon: FileText },
    { id: 'contract', label: 'Resmi Sözleşme', icon: ScrollText },
    { id: 'output', label: 'Çıktı & Paylaşım', icon: Printer },
    { id: 'tracking', label: 'Sürüm & Takip', icon: History },
  ];

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Tek Satırlık Üst Komut Çubuğu + 4 Düz Sekme */}
      <header className={`rounded-2xl border overflow-hidden ${headerCardCls}`}>
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className={`text-base sm:text-lg font-bold tracking-tight truncate ${headingCls}`}>
              8. Teklif ve Sözleşme · {params.projectName?.trim() || params.projectAddress?.trim() || 'Proje Merkezi'}
            </h2>
            <div className={`mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs ${mutedCls}`}>
              <span className="font-mono tabular-nums font-medium">{effectiveOfferMeta.proposalNumber}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">v{effectiveOfferMeta.currentVersion || 1}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium">{statusLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Geçerlilik: {formatTurkishDate(effectiveOfferMeta.validUntil)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSaveOfferClick}
              className={`min-h-9 inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                saveNotice
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                  : 'border-stone-300 bg-white text-zinc-800 hover:bg-stone-50'
              }`}
            >
              {saveNotice ? <CheckCircle2 className="size-3.5" /> : <Save className="size-3.5" />}
              <span>{saveNotice ? 'Kaydedildi' : 'Teklifi Kaydet'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (currentTab === 'contract') setOutputDocKind('contract');
                else setOutputDocKind('offer');
                setActiveTab('output');
              }}
              className={`min-h-9 inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isDark
                  ? 'bg-zinc-100 hover:bg-white text-zinc-950'
                  : 'bg-zinc-900 hover:bg-zinc-800 text-white'
              }`}
            >
              <Printer className="size-3.5" />
              <span>Çıktı &amp; Paylaş</span>
            </button>

            {onNavigateToSurec && (
              <button
                type="button"
                onClick={onNavigateToSurec}
                className={`min-h-9 inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isDark
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-stone-200 bg-stone-50 text-zinc-800 hover:bg-stone-100'
                }`}
              >
                <span>9. Şantiye</span>
                <ArrowRight className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* 4 Tek Katmanlı Ana Sekme */}
        <nav
          aria-label="8. Aşama Teklif ve Sözleşme sekmeleri"
          className={`px-3 sm:px-5 border-t flex items-center gap-1 overflow-x-auto no-scrollbar ${dividerCls}`}
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = currentTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative min-h-10 px-3.5 inline-flex items-center gap-2 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b-2 -mb-px ${
                  active
                    ? isDark
                      ? 'border-amber-400 text-amber-300'
                      : 'border-zinc-900 text-zinc-950'
                    : isDark
                    ? 'border-transparent text-slate-400 hover:text-slate-200'
                    : 'border-transparent text-stone-500 hover:text-zinc-900'
                }`}
              >
                <Icon className="size-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Aktif Sekme İçeriği */}
      {currentTab === 'offer' && (
        <Stage8OfferPreparePanel
          params={params}
          results={results}
          theme={theme}
          criticalIssues={criticalIssues}
          uploadedImages={uploadedImages}
          saved3DPreview={saved3DPreview}
          uploadFeedback={uploadFeedback}
          onUpdateParam={handleUpdateParam}
          onSelectWorkbenchStage={onSelectWorkbenchStage}
          onUploadFiles={handleUploadFiles}
          onAttach3DPreview={handleAttach3DPreview}
          onUpdateImageCaption={handleUpdateImageCaption}
          onRemoveImage={handleRemoveImage}
        />
      )}

      {currentTab === 'contract' && (
        <Stage8ContractEditorPanel
          params={params}
          results={results}
          theme={theme}
          onUpdateParam={handleUpdateParam}
          onOpenOutputForContract={() => {
            setOutputDocKind('contract');
            setActiveTab('output');
          }}
          onNavigateToOwnersStage={
            onSelectWorkbenchStage ? () => onSelectWorkbenchStage(4) : undefined
          }
        />
      )}

      {currentTab === 'output' && (
        <Stage8OutputHubPanel
          activeDocument={outputDocKind}
          onChangeDocument={setOutputDocKind}
          offerHtml={offerHtml}
          contractHtml={contractHtml}
          offerTitle={`${profile.companyName || 'AB YAPI'} — Müşteri Teklif Belgesi (${effectiveOfferMeta.proposalNumber})`}
          contractTitle={`${profile.companyName || 'AB YAPI'} — Resmi Yapım Sözleşmesi`}
          whatsAppSummaryText={whatsAppSummaryText}
          theme={theme}
          contractContactValidation={contractModel.contactValidation}
          onNavigateToOwnersStage={
            onSelectWorkbenchStage ? () => onSelectWorkbenchStage(4) : undefined
          }
          onPrintDocument={handlePrintDocument}
          onExportPdfDocument={handleExportPdfDocument}
        />
      )}

      {currentTab === 'tracking' && (
        <Stage8TrackingPanel
          params={params}
          offerMeta={effectiveOfferMeta}
          currentStatus={currentStatus}
          theme={theme}
          statusFeedback={statusFeedback}
          versionSavedNotice={versionSavedNotice}
          onChangeValidityDays={handleChangeValidityDays}
          onChangeStatus={handleChangeStatus}
          onCreateVersion={handleCreateVersion}
          onUpdateInternalNotes={handleUpdateInternalNotes}
          onSaveOffer={handleSaveOfferClick}
          onNavigateToSurec={onNavigateToSurec}
        />
      )}
    </div>
  );
};
