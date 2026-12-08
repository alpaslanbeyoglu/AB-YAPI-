import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Info,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AppTheme, ProjectParams } from '../../types';
import { evaluateZoningAudit } from '../../utils/zoningAudit';
import { syncLandownersAndDistributeFlats } from '../../utils/workflowConsistencyUtils';
import {
  PROJECT_TYPE_OPTIONS,
  buildTransformationStatusUpdate,
  isPlaceholderProjectName,
  parseOptionalPositiveNumber,
  resolveSelectedProjectType,
  resolveStage1ContractPreview,
} from '../../utils/workbenchHelpers';
import { WorkbenchEvaluation } from './WorkbenchLiveSummary';

interface Stage1ProjectIdentityProps {
  params: ProjectParams;
  onChangeParams: (updates: Partial<ProjectParams>) => void;
  onBaseAreaInputChange?: (valStr: string) => void;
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
  onBaseAreaInputChange,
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
    ? 'bg-white border-slate-300'
    : 'bg-white border-slate-200/90 shadow-xs';
  const subSurface = isDark
    ? 'bg-slate-950/60 border-slate-800'
    : isGray
    ? 'bg-slate-50 border-slate-300'
    : 'bg-slate-50/70 border-slate-200/80';
  const textTitle = isDark ? 'text-slate-100' : 'text-slate-900';
  const textBody = isDark ? 'text-slate-300' : 'text-slate-700';
  const textMuted = isDark ? 'text-slate-400' : 'text-slate-500';
  const dividerClass = isDark ? 'border-slate-800' : isGray ? 'border-slate-300' : 'border-slate-200/80';
  const focusRingClass = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-900'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';

  const inputClass = `w-full min-h-10 text-xs font-semibold px-3.5 py-2.5 rounded-xl border transition-colors focus:outline-hidden focus:ring-2 ${
    isDark
      ? 'bg-slate-950 text-slate-100 border-slate-700 placeholder:text-slate-500 focus:border-indigo-400 focus:ring-indigo-500/20'
      : 'bg-white text-slate-900 border-slate-300 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-indigo-500/20'
  }`;

  const smallNumInputClass = `w-20 min-h-9 text-xs font-mono font-bold tabular-nums px-2.5 py-1.5 rounded-lg border text-center transition-colors focus:outline-hidden focus:ring-2 ${
    isDark
      ? 'bg-slate-950 text-slate-100 border-slate-700 focus:border-indigo-400 focus:ring-indigo-500/20'
      : 'bg-white text-slate-900 border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20'
  }`;

  const selectClass = `min-h-9 text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors focus:outline-hidden focus:ring-2 ${
    isDark
      ? 'bg-slate-950 text-slate-100 border-slate-700 focus:border-indigo-400 focus:ring-indigo-500/20'
      : 'bg-white text-slate-900 border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20'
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
  const isIdentityComplete = hasRawName && !isNamePlaceholder && hasAddress;

  const contractorSet = useMemo(() => new Set<number>(params.contractorFlatIds || []), [params.contractorFlatIds]);
  const ownerUnitsCount = useMemo(() => {
    const ownerFlats = (params.flats || []).filter(
      (f) => !f.isContractorShare && !contractorSet.has(f.id)
    );
    return ownerFlats.length > 0 ? ownerFlats.length : Math.max(1, params.flatCount || 1);
  }, [params.flats, params.flatCount, contractorSet]);

  const effectiveLandownerCount = useMemo(() => {
    if (params.landownerCount && params.landownerCount > 0) return params.landownerCount;
    if (params.landowners && params.landowners.length > 0) return params.landowners.length;
    return ownerUnitsCount;
  }, [params.landownerCount, params.landowners, ownerUnitsCount]);

  const isMultiUnitOwnerScenario = ownerUnitsCount > effectiveLandownerCount;
  const extraUnitsForManualAssign = Math.max(0, ownerUnitsCount - effectiveLandownerCount);

  const handleLandownerCountChange = (nextCountRaw: number) => {
    const clamped = Math.max(1, Math.min(200, Math.round(nextCountRaw || 1)));
    const synced = syncLandownersAndDistributeFlats(
      {
        ...params,
        landownerCount: clamped,
      },
      { forceAutoDistribute: true }
    );
    onChangeParams({
      landownerCount: synced.landownerCount,
      ownerDistributionMode: synced.ownerDistributionMode,
      landowners: synced.landowners,
      flats: synced.flats,
    });
  };

  const regionalNotice = useMemo(() => {
    if (!hasAddress) return null;
    if (istanbulContext.isEminonuExcludedZone) {
      return {
        tone: 'amber' as const,
        text: 'Eminönü / Dünya Mirası hassas bölge algılandı — 3. Aşamada (Arsa ve İmar Analizi) I-43 istisna ve koruma kurulu denetimi uygulanacaktır.',
      };
    }
    if (istanbulContext.isFatihDistrict) {
      return {
        tone: 'indigo' as const,
        text: 'Fatih / Tarihi Yarımada algılandı — I-43 müktesep kat koruma ve mevcut yapı analizi 3. Aşamada otomatik etkinleştirilir.',
      };
    }
    if (istanbulContext.isBosphorusZone) {
      return {
        tone: 'indigo' as const,
        text: 'Boğaziçi etki alanı algılandı — ön görünüm / siluet ve özel imar kısıtları 3. Aşamada dikkate alınır.',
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

  return (
    <div className="space-y-5">
      {/* Ana Kimlik ve Sözleşme Modeli Kartı (Uygulayıcı Çalışma Alanı) */}
      <div className={`${bgCard} rounded-2xl p-5 sm:p-6 border space-y-6`}>
        {/* Aşama Başlığı & Durum */}
        <div className={`flex flex-wrap items-start justify-between gap-3 pb-4 border-b ${dividerClass}`}>
          <div className="space-y-1 min-w-0">
            <h2 className={`text-base sm:text-lg font-bold tracking-tight ${textTitle}`}>
              1. Müşteri ve Proje Tanımlama
            </h2>
            <p className={`text-xs leading-relaxed ${textMuted}`}>
              Proje kimliği, taşınmaz adresi, parsel/taban oturumu, birim m² fiyatları ve yapım modeli tüm hesaplama, teknik şartname, malik paylaşımı ve sözleşme çıktılarını belirler.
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
                <span>Kimlik ve Parsel Hazır</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>
                  {!hasRawName || isNamePlaceholder
                    ? 'Müşteri Adı Bekleniyor'
                    : !hasAddress
                    ? 'Adres Gerekli'
                    : !(params.landArea && params.landArea > 0)
                    ? 'Parsel Alanı Gerekli'
                    : !(params.baseBuildArea && params.baseBuildArea > 0)
                    ? 'Taban Oturumu Gerekli'
                    : (params.landArea || 0) > 0 && (params.baseBuildArea || 0) > (params.landArea || 0)
                    ? 'Taban > Parsel Kontrolü'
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
                    isDark ? 'text-indigo-300 hover:text-indigo-200' : 'text-indigo-600 hover:text-indigo-700'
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
              <p className={`text-xs flex items-center gap-1.5 ${isDark ? 'text-rose-300' : 'text-rose-600'}`}>
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Teklif kapağı ve sözleşme başlığı için müşteri veya apartman adını girin.</span>
              </p>
            ) : isNamePlaceholder ? (
              <p className={`text-xs flex items-center gap-1.5 ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>Varsayılan metin kullanılıyor; müşteriye teslim öncesi gerçek proje adını yazmanız önerilir.</span>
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
                <span className={`text-[11px] font-semibold flex items-center gap-1 ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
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

          {/* Parsel Alanı, Taban Oturumu ve Özel Birim m² Fiyatları (4 Temel Veri Girişi) */}
          <div className={`pt-4 border-t ${dividerClass} md:col-span-2 space-y-3`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* 1. Arsa / Parsel Alanı */}
              <div
                className={`p-3.5 rounded-xl border space-y-1.5 ${
                  isDark
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-emerald-50/50 border-emerald-200/80'
                }`}
              >
                <label
                  htmlFor="projectLandAreaInput"
                  className={`block text-xs font-bold ${
                    isDark ? 'text-emerald-200' : 'text-emerald-950'
                  }`}
                >
                  Arsa / Parsel Alanı (m²)
                </label>
                <div className="relative flex items-center">
                  <input
                    id="projectLandAreaInput"
                    type="number"
                    min="10"
                    value={params.landArea || ''}
                    onChange={(e) => {
                      const newLandArea = Math.max(0, parseFloat(e.target.value) || 0);
                      onChangeParams({ landArea: newLandArea });
                    }}
                    placeholder="Örn: 350"
                    className={`w-full min-h-9 text-xs font-bold font-mono tabular-nums px-3 py-2 pr-10 rounded-lg border transition-colors focus:outline-hidden focus:ring-2 ${
                      isDark
                        ? 'border-emerald-700/70 bg-slate-950 text-emerald-200 focus:border-emerald-400 focus:ring-emerald-500/20'
                        : 'border-emerald-300 bg-white text-emerald-950 focus:border-emerald-500 focus:ring-emerald-500/20'
                    }`}
                  />
                  <span
                    className={`absolute right-3 text-xs font-bold font-mono ${
                      isDark ? 'text-emerald-400' : 'text-emerald-600'
                    }`}
                  >
                    m²
                  </span>
                </div>
                <span className={`text-[11px] block ${isDark ? 'text-emerald-300/80' : 'text-emerald-800/80'}`}>
                  TAKS, KAKS ve arsa payı hesabını belirler.
                </span>
              </div>

              {/* 2. Taban Oturumu */}
              <div
                className={`p-3.5 rounded-xl border space-y-1.5 ${
                  isDark
                    ? 'bg-indigo-500/10 border-indigo-500/30'
                    : 'bg-indigo-50/50 border-indigo-200/80'
                }`}
              >
                <label
                  htmlFor="projectBaseAreaInput"
                  className={`block text-xs font-bold ${
                    isDark ? 'text-indigo-200' : 'text-indigo-950'
                  }`}
                >
                  Taban Oturumu (m²)
                </label>
                <div className="relative flex items-center">
                  <input
                    id="projectBaseAreaInput"
                    type="number"
                    min="10"
                    value={params.baseBuildArea || ''}
                    onChange={(e) => {
                      if (onBaseAreaInputChange) {
                        onBaseAreaInputChange(e.target.value);
                      } else {
                        const val = Math.max(0, parseFloat(e.target.value) || 0);
                        onChangeParams({ baseBuildArea: val });
                      }
                    }}
                    placeholder="Örn: 140"
                    className={`w-full min-h-9 text-xs font-bold font-mono tabular-nums px-3 py-2 pr-10 rounded-lg border transition-colors focus:outline-hidden focus:ring-2 ${
                      isDark
                        ? 'border-indigo-700/70 bg-slate-950 text-indigo-200 focus:border-indigo-400 focus:ring-indigo-500/20'
                        : 'border-indigo-300 bg-white text-indigo-950 focus:border-indigo-500 focus:ring-indigo-500/20'
                    }`}
                  />
                  <span
                    className={`absolute right-3 text-xs font-bold font-mono ${
                      isDark ? 'text-indigo-400' : 'text-indigo-600'
                    }`}
                  >
                    m²
                  </span>
                </div>
                <span className={`text-[11px] block ${isDark ? 'text-indigo-300/80' : 'text-indigo-800/80'}`}>
                  Zemin oturum alanı (2D/3D modelle eşzamanlı).
                </span>
              </div>

              {/* 3. Konut Birim m² Fiyatı */}
              <div className={`p-3.5 rounded-xl border space-y-1.5 ${subSurface}`}>
                <label
                  htmlFor="stage2OfferUnitPriceInput"
                  className={`block text-xs font-bold ${textTitle}`}
                >
                  Konut Birim m² Fiyatı (TL/m²)
                </label>
                <input
                  id="stage2OfferUnitPriceInput"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={params.manualFlatUnitPrice || ''}
                  onChange={(e) =>
                    onChangeParams({
                      manualFlatUnitPrice: parseOptionalPositiveNumber(e.target.value),
                    })
                  }
                  placeholder="Otomatik hesaplanan fiyat"
                  className={`${inputClass} min-h-9 font-mono font-bold tabular-nums`}
                />
                <span className={`text-[11px] block ${textMuted}`}>
                  Boşsa 7. Aşama maliyeti kullanılır.
                </span>
              </div>

              {/* 4. Dükkân Birim m² Fiyatı */}
              <div className={`p-3.5 rounded-xl border space-y-1.5 ${subSurface}`}>
                <label
                  htmlFor="stage2ShopOfferUnitPriceInput"
                  className={`block text-xs font-bold ${textTitle}`}
                >
                  Dükkân Birim m² Fiyatı (TL/m²)
                </label>
                <input
                  id="stage2ShopOfferUnitPriceInput"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={params.manualShopUnitPrice || ''}
                  onChange={(e) =>
                    onChangeParams({
                      manualShopUnitPrice: parseOptionalPositiveNumber(e.target.value),
                    })
                  }
                  placeholder="Konut fiyatıyla aynı"
                  className={`${inputClass} min-h-9 font-mono font-bold tabular-nums`}
                />
                <span className={`text-[11px] block ${textMuted}`}>
                  İsteğe bağlı ticari teklif m² fiyatı.
                </span>
              </div>
            </div>

            {(params.landArea || 0) > 0 && (params.baseBuildArea || 0) > (params.landArea || 0) && (
              <div
                role="alert"
                className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                  isDark
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                  <span className="tabular-nums">
                    Taban oturumu ({Math.round(params.baseBuildArea || 0)} m²), parsel alanından ({Math.round(params.landArea || 0)} m²) büyük olamaz.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const targetBase = Math.max(10, Math.round((params.landArea || 0) * 0.4));
                    if (onBaseAreaInputChange) {
                      onBaseAreaInputChange(String(targetBase));
                    } else {
                      onChangeParams({ baseBuildArea: targetBase });
                    }
                  }}
                  className={`min-h-8 px-2.5 py-1 rounded-lg font-bold text-xs cursor-pointer transition-colors ${focusRingClass} ${
                    isDark
                      ? 'bg-rose-500/25 hover:bg-rose-500/35 text-rose-100'
                      : 'bg-white border border-rose-300 hover:bg-rose-100 text-rose-800'
                  }`}
                >
                  %40 TAKS&apos;a Çek ({Math.max(10, Math.round((params.landArea || 0) * 0.4))} m²)
                </button>
              </div>
            )}
          </div>
        </div>

        {/* İş / Dönüşüm Modeli Seçimi */}
        <div className={`pt-5 border-t space-y-3 ${dividerClass}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className={`text-sm font-bold ${textTitle}`}>
              İş ve Sözleşme Modeli
            </h3>
            <span className={`text-xs ${textMuted}`}>
              Seçilen model 6–8. aşamaların finansal ve hukuki kurgusunu belirler.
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
                        ? 'bg-indigo-500/15 border-indigo-400 ring-1 ring-indigo-400/30'
                        : 'bg-indigo-50/45 border-indigo-600 ring-1 ring-indigo-500/20'
                      : isDark
                      ? 'bg-slate-950/60 hover:bg-slate-800/80 border-slate-800 hover:border-slate-700'
                      : isGray
                      ? 'bg-slate-50/80 hover:bg-slate-100 border-slate-300 hover:border-indigo-400'
                      : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold ${
                          isSel ? (isDark ? 'text-indigo-200' : 'text-indigo-950') : textTitle
                        }`}
                      >
                        {type.label}
                      </span>
                      {isSel && (
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${
                            isDark ? 'text-indigo-300' : 'text-indigo-600'
                          }`}
                        />
                      )}
                    </div>
                    <p className={`text-xs mt-1 leading-snug ${textBody}`}>{type.desc}</p>
                  </div>
                  <div
                    className={`pt-2 border-t text-[11px] leading-snug ${
                      isSel
                        ? isDark
                          ? 'border-indigo-500/30 text-indigo-300'
                          : 'border-indigo-200/80 text-indigo-800'
                        : `${dividerClass} ${textMuted}`
                    }`}
                  >
                    {type.operatorImpact}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Seçili Modele Bağlı Hızlı Karar Parametresi */}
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
                    const nextStatus = e.target.value as ProjectParams['transformationStatus'];
                    onChangeParams(buildTransformationStatusUpdate(params, nextStatus));
                  }}
                  className={selectClass}
                >
                  <option value="currentSupport">6306 Mevcut Destek (Hibe + Kredi)</option>
                  <option value="futureSupport2027">6306 Uzun Vadeli (180 Ay Vade)</option>
                  <option value="none">Öz Kaynaklı (6306 Desteği Yok)</option>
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
                        contractorShareRate: Math.max(0, Math.min(95, Number(e.target.value) || 0)),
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
                        zoningIncreaseRate: Math.max(0, Math.min(200, Number(e.target.value) || 0)),
                      })
                    }
                    className={smallNumInputClass}
                  />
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
                        contractorFeeRate: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      })
                    }
                    className={smallNumInputClass}
                  />
                </div>
              )}

              <div className="flex items-center gap-2">
                <label
                  htmlFor="stage1LandownerCountInput"
                  className={`text-xs font-semibold flex items-center gap-1.5 ${textBody}`}
                >
                  <Users className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span>Toplam Malik Sayısı:</span>
                </label>
                <input
                  id="stage1LandownerCountInput"
                  type="number"
                  min={1}
                  max={200}
                  value={effectiveLandownerCount}
                  onChange={(e) => handleLandownerCountChange(Number(e.target.value))}
                  className={smallNumInputClass}
                />
                <button
                  type="button"
                  onClick={() => handleLandownerCountChange(effectiveLandownerCount)}
                  className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-slate-900 hover:bg-slate-800 text-indigo-300 border-slate-700'
                      : 'bg-white hover:bg-slate-100 text-indigo-700 border-slate-300'
                  } ${focusRingClass}`}
                >
                  Otomatik Dağıt
                </button>
              </div>
            </div>

            <div className="w-full pt-2 border-t border-slate-200/60 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span
                className={`font-medium ${
                  isMultiUnitOwnerScenario
                    ? isDark
                      ? 'text-amber-300'
                      : 'text-amber-800'
                    : isDark
                    ? 'text-emerald-300'
                    : 'text-emerald-700'
                }`}
              >
                {isMultiUnitOwnerScenario
                  ? `Çoklu Bölüm Sahipliği: ${effectiveLandownerCount} Malik · ${ownerUnitsCount} Malik Bölümü (+${extraUnitsForManualAssign} ek bağımsız bölüm için 2. ve 7. aşamada manuel malik seçimi aktif · 6306 kuralı gereği her malik en fazla 1 bölüm için hibe alır)`
                  : `Birebir Otomatik Dağıtım: ${effectiveLandownerCount} Malik = ${ownerUnitsCount} Malik Bölümü (Her malike 1 bağımsız bölüm ve 1 adet 6306 hibe hakkı otomatik tanımlanır)`}
              </span>
              <span className={textMuted}>
                7. Aşama ve Sözleşme ile anlık senkronize edilir.
              </span>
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
              className={`w-4 h-4 ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`}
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

        <dl className={`divide-y rounded-xl border ${subSurface} ${isDark ? 'divide-slate-800' : isGray ? 'divide-slate-300' : 'divide-slate-200/80'}`}>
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
              <p className={`leading-relaxed ${textBody}`}>{contractPreview.recipientSummary}</p>
            </dd>
          </div>
          <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-1 sm:gap-4 text-xs">
            <dt className={`font-semibold ${textMuted}`}>Malik &amp; 6306 Hibe Kuralı</dt>
            <dd className={`font-medium tabular-nums ${textTitle}`}>
              {effectiveLandownerCount} Arsa Maliki · {ownerUnitsCount} Malik Payı Bağımsız Bölüm ·{' '}
              {isMultiUnitOwnerScenario
                ? `Çoklu bölüm sahibi malikler için manuel bölüm seçimi (6306 Kuralı: Her malik sadece 1 bağımsız bölüm için hibe alabilir)`
                : `Birebir otomatik malik dağılımı (1 Malik = 1 Bağımsız Bölüm = 1 Hibe)`}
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
            {isIdentityComplete
              ? '1. Aşama bilgileri hazır. Kat sayısı, daire matrisi ve bina kurgusu için devam edebilirsiniz.'
              : 'İsterseniz temel kimlik alanlarını doldurup mimari tasarıma geçebilirsiniz.'}
          </span>
          <button
            type="button"
            onClick={onNextStage}
            className={`min-h-10 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-2 cursor-pointer shrink-0 ${focusRingClass}`}
          >
            <span>2. Aşama: Mimari Tasarım ve Yapılandırma</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
