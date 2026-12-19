import React,{ useMemo } from 'react';
import {
AlertTriangle,
ArrowRight,
CheckCircle2,
FileCheck2,
Info,
MapPin,
ShieldCheck,
} from 'lucide-react';
import { AppTheme,ProjectParams } from '../../types';
import { evaluateZoningAudit } from '../../utils/zoningAudit';
import {
PROJECT_TYPE_OPTIONS,
buildTransformationStatusUpdate,
isPlaceholderProjectName,
resolveSelectedProjectType,
resolveStage1ContractPreview,
} from '../../utils/workbenchHelpers';
import { WorkbenchEvaluation } from './WorkbenchLiveSummary';

interface Stage1ProjectIdentityProps {
  params: ProjectParams;
  onChangeParams: (updates: Partial<ProjectParams>) => void;
  theme?: AppTheme;
  addressInputRef?: React.RefObject<HTMLInputElement | null>;
  isProjectSaved?: boolean;
  isArchiveAddressConflict?: boolean;
  evaluation?: WorkbenchEvaluation;
  onNextStage?: () => void;
}

export const Stage1ProjectIdentity: React.FC<Stage1ProjectIdentityProps> = ({
  params,
  onChangeParams,
  theme = 'light',
  addressInputRef,
  isProjectSaved = false,
  isArchiveAddressConflict = false,
  evaluation,
  onNextStage,
}) => {
  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const bgCard = isDark
    ? 'bg-slate-900 border-slate-800'
    : isGray
    ? 'bg-white border-stone-300'
    : 'bg-white border-stone-200/90 arch-card';
  const subSurface = isDark
    ? 'bg-slate-950/60 border-slate-800'
    : isGray
    ? 'bg-stone-50 border-stone-300'
    : 'bg-stone-50/75 border-stone-200/80';
  const textTitle = isDark ? 'text-slate-100' : 'text-zinc-900';
  const textBody = isDark ? 'text-slate-300' : 'text-zinc-700';
  const textMuted = isDark ? 'text-slate-400' : 'text-stone-500';
  const dividerClass = isDark
    ? 'border-slate-800'
    : isGray
    ? 'border-stone-300'
    : 'border-stone-200/80';
  const focusRingClass = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-900'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-1';

  const inputClass = `w-full min-h-10 text-xs font-semibold px-3.5 py-2.5 rounded-xl border transition-colors focus:outline-hidden focus:ring-2 ${
    isDark
      ? 'bg-slate-950 text-slate-100 border-slate-700 placeholder:text-slate-500 focus:border-amber-400 focus:ring-amber-400/20'
      : 'bg-white text-zinc-900 border-stone-300 placeholder:text-stone-400 focus:border-zinc-900 focus:ring-zinc-900/10'
  }`;

  const smallNumInputClass = `w-20 min-h-9 text-xs font-mono font-bold tabular-nums px-2.5 py-1.5 rounded-lg border text-center transition-colors focus:outline-hidden focus:ring-2 ${
    isDark
      ? 'bg-slate-950 text-slate-100 border-slate-700 focus:border-amber-400 focus:ring-amber-400/20'
      : 'bg-white text-zinc-900 border-stone-300 focus:border-zinc-900 focus:ring-zinc-900/10'
  }`;

  const selectClass = `min-h-9 text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors focus:outline-hidden focus:ring-2 ${
    isDark
      ? 'bg-slate-950 text-slate-100 border-slate-700 focus:border-amber-400 focus:ring-amber-400/20'
      : 'bg-white text-zinc-900 border-stone-300 focus:border-zinc-900 focus:ring-zinc-900/10'
  }`;

  const activeProjectType = resolveSelectedProjectType(params);
  const contractPreview = useMemo(() => resolveStage1ContractPreview(params), [params]);
  const istanbulContext = useMemo(
    () => evaluateZoningAudit(params).istanbulContext,
    [params]
  );

  const stage1Status = evaluation?.stages?.[1]?.status;
  const isNamePlaceholder = isPlaceholderProjectName(params.projectName);
  const hasRawName = Boolean(params.projectName && params.projectName.trim().length > 0);
  const hasAddress = Boolean(params.projectAddress && params.projectAddress.trim().length > 0);
  const isIdentityComplete = hasRawName && hasAddress;

  const regionalNotice = useMemo(() => {
    if (!hasAddress) return null;
    if (istanbulContext.isEminonuExcludedZone) {
      return {
        tone: 'amber' as const,
        text: 'Eminönü / Dünya Mirası hassas bölge algılandı — 2. Aşamada (Arsa ve İmar Analizi) I-43 istisna ve koruma kurulu denetimi uygulanacaktır.',
      };
    }
    if (istanbulContext.isFatihDistrict) {
      return {
        tone: 'indigo' as const,
        text: 'Fatih / Tarihi Yarımada algılandı — I-43 müktesep kat koruma ve mevcut yapı analizi 2. Aşamada otomatik etkinleştirilir.',
      };
    }
    if (istanbulContext.isBosphorusZone) {
      return {
        tone: 'indigo' as const,
        text: 'Boğaziçi etki alanı algılandı — ön görünüm / siluet ve özel imar kısıtları 2. Aşamada dikkate alınır.',
      };
    }
    return {
      tone: 'neutral' as const,
      text: 'Standart belediye imar mevzuatı (PAİY / İBB) çerçevesinde denetim uygulanır.',
    };
  }, [
    hasAddress,
    istanbulContext.isEminonuExcludedZone,
    istanbulContext.isFatihDistrict,
    istanbulContext.isBosphorusZone,
  ]);

  const stage2Ready = evaluation?.stages?.[2]?.canEnter ?? isIdentityComplete;

  return (
    <div className="space-y-5">
      {/* Ana Kimlik ve Sözleşme Modeli Kartı */}
      <div className={`${bgCard} rounded-2xl p-5 sm:p-6 border space-y-6`}>
        {/* Aşama Başlığı & Durum */}
        <div
          className={`flex flex-wrap items-start justify-between gap-3 pb-4 border-b ${dividerClass}`}
        >
          <div className="space-y-1 min-w-0">
            <h2 className={`text-base sm:text-lg font-bold tracking-tight ${textTitle}`}>
              1. Müşteri ve Proje Tanımlama
            </h2>
            <p className={`text-xs leading-relaxed ${textMuted}`}>
              Proje kimliği, taşınmaz adresi ve sözleşme modeli tüm sonraki aşamaların (imar analizi, mimari plan, malik paylaşımı ve resmi teklif/sözleşme) temelini oluşturur.
            </p>
          </div>
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-lg border shrink-0 flex items-center gap-1.5 ${
              stage1Status === 'completed' && !isNamePlaceholder
                ? isDark
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : isDark
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {stage1Status === 'completed' && !isNamePlaceholder ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Kimlik ve Model Hazır</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>
                  {!hasRawName
                    ? 'Proje Adı Gerekli'
                    : !hasAddress
                    ? 'Adres Gerekli'
                    : isNamePlaceholder
                    ? 'Proje Adını Özelleştirin'
                    : 'Kontrol Gerekli'}
                </span>
              </>
            )}
          </span>
        </div>

        {/* Temel Kimlik Girişleri */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="projectNameInput"
                className={`block text-sm font-bold ${textTitle}`}
              >
                Müşteri / Proje Adı
              </label>
              {isNamePlaceholder && hasRawName && (
                <button
                  type="button"
                  onClick={() => onChangeParams({ projectName: '' })}
                  className={`text-[11px] font-semibold cursor-pointer ${
                    isDark
                      ? 'text-indigo-300 hover:text-indigo-200'
                      : 'text-indigo-600 hover:text-indigo-700'
                  } ${focusRingClass} rounded`}
                >
                  Temizle
                </button>
              )}
            </div>
            <input
              id="projectNameInput"
              type="text"
              value={params.projectName || ''}
              onChange={(e) => onChangeParams({ projectName: e.target.value })}
              placeholder="Örn: Alpaslan Beyoğlu Apartmanı Kentsel Dönüşüm Projesi"
              className={inputClass}
            />
            {!hasRawName ? (
              <p
                className={`text-xs flex items-center gap-1.5 ${
                  isDark ? 'text-rose-300' : 'text-rose-600'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Teklif kapağı ve sözleşme başlığı için müşteri veya apartman adını girin.
                </span>
              </p>
            ) : isNamePlaceholder ? (
              <p
                className={`text-xs flex items-center gap-1.5 ${
                  isDark ? 'text-amber-300' : 'text-amber-700'
                }`}
              >
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Varsayılan metin kullanılıyor; müşteriye teslim öncesi gerçek proje adını yazmanız önerilir.
                </span>
              </p>
            ) : (
              <p className={`text-xs ${textMuted}`}>
                Teklif kapağı, teknik şartname ve resmi yapım sözleşmesinde proje başlığı olarak görünür.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="projectAddressInput"
                className={`block text-sm font-bold ${textTitle}`}
              >
                Yapı Adresi veya Ada / Parsel
              </label>
              {isProjectSaved && !isArchiveAddressConflict && (
                <span
                  className={`text-[11px] font-semibold flex items-center gap-1 ${
                    isDark ? 'text-emerald-300' : 'text-emerald-700'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  Arşivde kayıtlı
                </span>
              )}
            </div>
            <div className="relative">
              <input
                ref={addressInputRef}
                id="projectAddressInput"
                aria-describedby="projectAddressHelp"
                type="text"
                value={params.projectAddress || ''}
                onChange={(e) => onChangeParams({ projectAddress: e.target.value })}
                placeholder="Örn: İstanbul, Kadıköy, Göztepe Mah. 1024 Ada 15 Parsel"
                className={inputClass}
              />
            </div>

            {isArchiveAddressConflict && (
              <p
                role="alert"
                className={`text-xs rounded-lg border px-2.5 py-2 flex items-start gap-2 ${
                  isDark
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500" />
                <span>
                  Bu adres başka bir kayıtlı projeyle çakışıyor. Yeni proje için adresi farklılaştırın veya mevcut kaydı Proje Arşivi&apos;nden açın.
                </span>
              </p>
            )}

            {regionalNotice ? (
              <p
                id="projectAddressHelp"
                className={`text-xs flex items-start gap-1.5 leading-snug ${
                  regionalNotice.tone === 'amber'
                    ? isDark
                      ? 'text-amber-300'
                      : 'text-amber-800'
                    : regionalNotice.tone === 'indigo'
                    ? isDark
                      ? 'text-indigo-300'
                      : 'text-indigo-700'
                    : textMuted
                }`}
              >
                <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{regionalNotice.text}</span>
              </p>
            ) : (
              <p id="projectAddressHelp" className={`text-xs ${textMuted}`}>
                Arşive kaydetmek için ilçe, mahalle ve ada/parsel bilgisini girin; İstanbul bölge mevzuatı otomatik tanınır.
              </p>
            )}
          </div>
        </div>

        {/* İş / Dönüşüm Modeli Seçimi */}
        <div className={`pt-5 border-t space-y-3 ${dividerClass}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className={`text-sm font-bold ${textTitle}`}>İş ve Sözleşme Modeli</h3>
            <span className={`text-xs ${textMuted}`}>
              Seçilen model 4–8. aşamaların paylaşım, maliyet ve sözleşme kurgusunu belirler.
            </span>
          </div>

          <div
            role="group"
            aria-label="İş ve dönüşüm modeli seçimi"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
          >
            {PROJECT_TYPE_OPTIONS.map((type) => {
              const isSel = activeProjectType === type.id;
              return (
                <button
                  key={type.id}
                  type="button"
                  aria-pressed={isSel}
                  onClick={() => {
                    onChangeParams({
                      projectType: type.id,
                      projectModel: type.model,
                      hasZoningIncrease: type.id === 'kentsel_imar',
                    });
                  }}
                  className={`min-h-[96px] p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${focusRingClass} ${
                    isSel
                      ? isDark
                        ? 'bg-amber-500/12 border-amber-400 ring-1 ring-amber-400/30'
                        : 'bg-zinc-900 border-zinc-900 text-white shadow-xs'
                      : isDark
                      ? 'bg-slate-950/60 hover:bg-slate-800/80 border-slate-800 hover:border-slate-700'
                      : isGray
                      ? 'bg-stone-50/80 hover:bg-stone-100 border-stone-300 hover:border-zinc-700'
                      : 'bg-white hover:bg-stone-50/90 border-stone-200 hover:border-zinc-400'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold ${
                          isSel
                            ? isDark
                              ? 'text-amber-200'
                              : 'text-white'
                            : textTitle
                        }`}
                      >
                        {type.label}
                      </span>
                      {isSel && (
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${
                            isDark ? 'text-amber-400' : 'text-amber-400'
                          }`}
                        />
                      )}
                    </div>
                    <p
                      className={`text-xs mt-1 leading-snug ${
                        isSel && !isDark ? 'text-zinc-300' : textBody
                      }`}
                    >
                      {type.desc}
                    </p>
                  </div>
                  <div
                    className={`pt-2 border-t text-[11px] leading-snug ${
                      isSel
                        ? isDark
                          ? 'border-amber-500/30 text-amber-200/90'
                          : 'border-zinc-700 text-amber-300'
                        : `${dividerClass} ${textMuted}`
                    }`}
                  >
                    {type.operatorImpact}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Seçili Modele Bağlı Karar Parametreleri */}
          <div
            className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${subSurface}`}
          >
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="stage1TransformationStatusSelect"
                  className={`text-xs font-semibold ${textBody}`}
                >
                  6306 Devlet Desteği / Sözleşme Kapsamı:
                </label>
                <select
                  id="stage1TransformationStatusSelect"
                  value={params.transformationStatus || 'currentSupport'}
                  onChange={(e) => {
                    const nextStatus = e.target
                      .value as ProjectParams['transformationStatus'];
                    onChangeParams(buildTransformationStatusUpdate(params, nextStatus));
                  }}
                  className={selectClass}
                >
                  <option value="currentSupport">6306 Mevcut Destek (Hibe + Kredi)</option>
                  <option value="futureSupport2027">6306 Uzun Vadeli (180 Ay Vade)</option>
                  <option value="none">Öz Kaynaklı (6306 Desteği Yok)</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="stage1IncludeProfitOwnerSelect"
                  className={`text-xs font-semibold ${textBody}`}
                >
                  Malik Maliyet Hesabı Esası:
                </label>
                <select
                  id="stage1IncludeProfitOwnerSelect"
                  value={params.includeProfitOwner || 'yes'}
                  onChange={(e) =>
                    onChangeParams({
                      includeProfitOwner: e.target
                        .value as ProjectParams['includeProfitOwner'],
                    })
                  }
                  className={selectClass}
                >
                  <option value="yes">Genel Proje Bedeli Üzerinden</option>
                  <option value="no">Yalnızca Net İnşaat Maliyeti Üzerinden</option>
                </select>
              </div>

              {activeProjectType === 'kat_karsiligi' && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="stage1ContractorShareInput"
                    className={`text-xs font-semibold ${textBody}`}
                  >
                    Hedef Müteahhit Payı (%):
                  </label>
                  <input
                    id="stage1ContractorShareInput"
                    type="number"
                    min={0}
                    max={95}
                    value={params.contractorShareRate ?? 50}
                    onChange={(e) =>
                      onChangeParams({
                        contractorShareRate: Math.max(
                          0,
                          Math.min(95, Number(e.target.value) || 0)
                        ),
                      })
                    }
                    className={smallNumInputClass}
                  />
                </div>
              )}

              {activeProjectType === 'kentsel_imar' && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="stage1ZoningIncreaseInput"
                    className={`text-xs font-semibold ${textBody}`}
                  >
                    İmar / Emsal Artışı (%):
                  </label>
                  <input
                    id="stage1ZoningIncreaseInput"
                    type="number"
                    min={0}
                    max={200}
                    value={params.zoningIncreaseRate ?? 20}
                    onChange={(e) =>
                      onChangeParams({
                        zoningIncreaseRate: Math.max(
                          0,
                          Math.min(200, Number(e.target.value) || 0)
                        ),
                      })
                    }
                    className={smallNumInputClass}
                  />
                </div>
              )}

              {(activeProjectType === 'kentsel_imar' || !!params.hasZoningIncrease) && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="stage1ZoningExtraFlatsSelect"
                    className={`text-xs font-semibold ${textBody}`}
                  >
                    Ekstra Bölüm Kullanımı:
                  </label>
                  <select
                    id="stage1ZoningExtraFlatsSelect"
                    value={params.zoningExtraFlatsAction || 'sellForOwners'}
                    onChange={(e) =>
                      onChangeParams({
                        zoningExtraFlatsAction: e.target
                          .value as ProjectParams['zoningExtraFlatsAction'],
                      })
                    }
                    className={selectClass}
                  >
                    <option value="sellForOwners">Satılıp Malik Borcundan Düşülsün</option>
                    <option value="contractor">Müteahhit Payına Aktarılsın</option>
                  </select>
                </div>
              )}

              {activeProjectType === 'muteahhitlik' && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="stage1ContractorFeeInput"
                    className={`text-xs font-semibold ${textBody}`}
                  >
                    Müteahhitlik Hizmet Oranı (%):
                  </label>
                  <input
                    id="stage1ContractorFeeInput"
                    type="number"
                    min={0}
                    max={100}
                    value={params.contractorFeeRate ?? 15}
                    onChange={(e) =>
                      onChangeParams({
                        contractorFeeRate: Math.max(
                          0,
                          Math.min(100, Number(e.target.value) || 0)
                        ),
                      })
                    }
                    className={smallNumInputClass}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Karşı Taraf Perspektifi: Teklif ve Sözleşme Çıktı Kimliği Önizlemesi */}
      <section
        aria-labelledby="stage1-recipient-preview-heading"
        className={`${bgCard} rounded-2xl p-5 sm:p-6 border space-y-4`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileCheck2
              className={`w-4 h-4 ${isDark ? 'text-amber-400' : 'text-amber-700'}`}
            />
            <h3
              id="stage1-recipient-preview-heading"
              className={`text-sm font-bold ${textTitle}`}
            >
              Karşı Taraf Çıktı Önizlemesi (Malik &amp; Müşteri Görünümü)
            </h3>
          </div>
          <span className={`text-xs flex items-center gap-1 ${textMuted}`}>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Teklif, Şartname ve Sözleşmeye otomatik yansır</span>
          </span>
        </div>

        <dl
          className={`divide-y rounded-xl border ${subSurface} ${
            isDark
              ? 'divide-slate-800'
              : isGray
              ? 'divide-stone-300'
              : 'divide-stone-200/80'
          }`}
        >
          <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 text-xs">
            <dt className={`font-semibold ${textMuted}`}>Teklif &amp; Şartname Başlığı</dt>
            <dd
              className={`font-semibold ${
                contractPreview.hasCustomProjectTitle
                  ? textTitle
                  : isDark
                  ? 'text-amber-300'
                  : 'text-amber-700'
              }`}
            >
              {contractPreview.projectTitle}
            </dd>
          </div>
          <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 text-xs">
            <dt className={`font-semibold ${textMuted}`}>Sözleşme Taşınmaz Künyesi</dt>
            <dd
              className={`font-medium ${
                contractPreview.hasAddress
                  ? textTitle
                  : isDark
                  ? 'text-rose-300'
                  : 'text-rose-600'
              }`}
            >
              {contractPreview.addressText}
            </dd>
          </div>
          <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 text-xs">
            <dt className={`font-semibold ${textMuted}`}>Uygulanacak Sözleşme Tipi</dt>
            <dd className="space-y-1">
              <div className={`font-bold ${textTitle}`}>{contractPreview.contractTitle}</div>
              <p className={`leading-relaxed ${textBody}`}>
                {contractPreview.recipientSummary}
              </p>
            </dd>
          </div>
        </dl>
      </section>

      {/* Aşama Alt Geçiş Çubuğu */}
      {onNextStage && (
        <div
          className={`${bgCard} rounded-2xl px-5 py-3.5 border flex flex-wrap items-center justify-between gap-3`}
        >
          <span className={`text-xs ${textMuted}`}>
            {stage2Ready
              ? '1. Aşama bilgileri hazır. Parsel alanı, taban oturumu ve imar analizi için 2. aşamaya geçebilirsiniz.'
              : '2. Aşamaya geçmek için önce proje adını ve yapı adresini girin.'}
          </span>
          <button
            type="button"
            onClick={onNextStage}
            className={`min-h-10 px-4 py-2 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer shrink-0 ${focusRingClass} ${
              stage2Ready
                ? isDark
                  ? 'bg-zinc-100 hover:bg-white text-zinc-950'
                  : 'bg-zinc-900 hover:bg-zinc-800 text-white'
                : isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                : 'bg-stone-100 hover:bg-stone-200 text-zinc-700 border border-stone-300'
            }`}
          >
            <span>2. Aşama: Arsa ve İmar Analizi</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
