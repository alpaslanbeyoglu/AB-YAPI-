import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  Info,
  MapPin,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppTheme, LandownerItem, ProjectParams } from '../../types';
import { evaluateZoningAudit } from '../../utils/zoningAudit';
import {
  computeBalancedLandownerLandAreas,
  formatLandownerDisplayName,
  normalizeLandownerSharesTo100,
  resizeLandownerRegistryPreservingShares,
  resolveLandownerSharePercent,
  syncFlatLandSharesFromLandowners,
  syncFlatsWithLandownerRegistry,
  syncLandownersAndDistributeFlats,
} from '../../utils/workflowConsistencyUtils';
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
  const { ownerUnitsCount, contractorUnitsCount, unassignedOwnerUnitsCount } = useMemo(() => {
    const flats = params.flats || [];
    let ownerCount = 0;
    let contractorCount = 0;
    let unassignedCount = 0;
    flats.forEach((f) => {
      if (f.isContractorShare || contractorSet.has(f.id)) {
        contractorCount += 1;
      } else {
        ownerCount += 1;
        if (!f.ownerId) unassignedCount += 1;
      }
    });
    return {
      ownerUnitsCount: ownerCount > 0 ? ownerCount : Math.max(1, params.flatCount || 1),
      contractorUnitsCount: contractorCount,
      unassignedOwnerUnitsCount: unassignedCount,
    };
  }, [params.flats, params.flatCount, contractorSet]);

  const landowners = params.landowners || [];
  const defaultShareDenominator = params.totalLandShareDenominator || 1000;
  const [expandedOwnerId, setExpandedOwnerId] = useState<string | null>(null);
  const [confirmDeleteOwnerId, setConfirmDeleteOwnerId] = useState<string | null>(null);
  const [shareDrafts, setShareDrafts] = useState<Record<string, string>>({});

  const effectiveLandownerCount = useMemo(() => {
    if (Array.isArray(params.landowners)) return params.landowners.length;
    if (params.landownerCount !== undefined && params.landownerCount >= 0) return params.landownerCount;
    return ownerUnitsCount;
  }, [params.landownerCount, params.landowners, ownerUnitsCount]);

  const totalLandownerSharePct = useMemo(
    () =>
      Math.round(
        landowners.reduce(
          (sum, owner) => sum + resolveLandownerSharePercent(owner, defaultShareDenominator),
          0
        ) * 100
      ) / 100,
    [landowners, defaultShareDenominator]
  );

  const ownerLandAreaMap = useMemo(
    () =>
      computeBalancedLandownerLandAreas(
        landowners,
        params.landArea || 0,
        defaultShareDenominator
      ),
    [landowners, params.landArea, defaultShareDenominator]
  );

  const totalDistributedLandSqm = useMemo(() => {
    let sum = 0;
    ownerLandAreaMap.forEach((sqm) => {
      sum += sqm;
    });
    return Math.round(sum * 100) / 100;
  }, [ownerLandAreaMap]);

  const shareTotalMismatch = landowners.length > 0 && Math.abs(totalLandownerSharePct - 100) > 0.5;

  const { ownerUnitCountMap, ownerUnitAreaMap, ownerUnitBreakdownMap, totalAssignedOwnerArea } = useMemo(() => {
    const counts = new Map<string, number>();
    const areas = new Map<string, number>();
    const breakdowns = new Map<string, string[]>();
    let totalArea = 0;

    (params.flats || []).forEach((f) => {
      if (f.isContractorShare || contractorSet.has(f.id)) return;
      if (!f.ownerId) return;
      const areaVal = Math.max(0, Number(f.area) || 0);
      counts.set(f.ownerId, (counts.get(f.ownerId) || 0) + 1);
      areas.set(f.ownerId, Math.round(((areas.get(f.ownerId) || 0) + areaVal) * 100) / 100);
      const list = breakdowns.get(f.ownerId) || [];
      list.push(`No ${f.id} (${areaVal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} m²)`);
      breakdowns.set(f.ownerId, list);
      totalArea += areaVal;
    });

    return {
      ownerUnitCountMap: counts,
      ownerUnitAreaMap: areas,
      ownerUnitBreakdownMap: breakdowns,
      totalAssignedOwnerArea: Math.round(totalArea * 100) / 100,
    };
  }, [params.flats, contractorSet]);

  const totalAssignedOwnerUnits = useMemo(() => {
    let sum = 0;
    ownerUnitCountMap.forEach((count) => {
      sum += count;
    });
    return sum;
  }, [ownerUnitCountMap]);

  const isMultiUnitOwnerScenario = effectiveLandownerCount > 0 && ownerUnitsCount > effectiveLandownerCount;
  const extraUnitsForManualAssign = Math.max(0, ownerUnitsCount - effectiveLandownerCount);

  // Mevcut maliklerin özel hisse ve bölüm tahsislerini EZMEDEN yalnızca sayıyı artırır/azaltır
  const handleLandownerCountChange = (nextCountRaw: number) => {
    const clamped = Math.max(0, Math.min(200, Math.round(nextCountRaw || 0)));
    const resized = resizeLandownerRegistryPreservingShares(params, clamped);
    onChangeParams({
      landownerCount: resized.landownerCount,
      ownerDistributionMode: resized.ownerDistributionMode,
      landowners: resized.landowners,
      flats: resized.flats,
    });
  };

  // Mevcut kayıtlı maliklere bağımsız bölümleri otomatik dağıtır (mevcut özel hisse yüzdelerini korur)
  const handleAutoDistributeFlatsToOwners = () => {
    const targetCount = Math.max(1, effectiveLandownerCount || ownerUnitsCount);
    const preservedShareMap = new Map<string, number>();
    landowners.forEach((o) => {
      preservedShareMap.set(o.id, resolveLandownerSharePercent(o, defaultShareDenominator));
    });
    const hadBalancedShares =
      landowners.length === targetCount && Math.abs(totalLandownerSharePct - 100) <= 0.5;

    const synced = syncLandownersAndDistributeFlats(
      {
        ...params,
        landownerCount: targetCount,
      },
      { forceAutoDistribute: true }
    );

    const restoredOwners = hadBalancedShares
      ? synced.landowners.map((o) => {
          const prevPct = preservedShareMap.get(o.id);
          return prevPct !== undefined ? { ...o, sharePercent: prevPct } : o;
        })
      : synced.landowners;

    const shareSynced = syncFlatLandSharesFromLandowners(
      {
        flats: synced.flats,
        contractorFlatIds: params.contractorFlatIds,
        totalLandShareDenominator: defaultShareDenominator,
      },
      restoredOwners
    );

    onChangeParams({
      landownerCount: shareSynced.landowners.length,
      ownerDistributionMode: synced.ownerDistributionMode,
      landowners: shareSynced.landowners,
      flats: shareSynced.flats,
    });
  };

  // Canlı yazım sırasında boşlukların kaybolmaması için ham metni koruyup bağlı bölümleri anlık senkronize eder
  const handleInlineOwnerFieldChange = (ownerId: string, patch: Partial<LandownerItem>) => {
    const nextOwners = landowners.map((owner) => {
      if (owner.id !== ownerId) return owner;
      const merged: LandownerItem = { ...owner, ...patch };
      if (patch.sharePercent !== undefined) {
        const clampedPct = Math.max(0, Math.min(100, parseFloat((Number(patch.sharePercent) || 0).toFixed(2))));
        const den = merged.landShareDenominator || defaultShareDenominator;
        merged.sharePercent = clampedPct;
        merged.landShareNumerator = Math.round((clampedPct / 100) * den);
      }
      return merged;
    });

    const updatedTarget = nextOwners.find((o) => o.id === ownerId);
    const shouldSyncIdentity =
      updatedTarget &&
      (patch.name !== undefined || patch.companyName !== undefined || patch.tcOrTaxNo !== undefined);

    let nextFlats = shouldSyncIdentity
      ? (params.flats || []).map((flat) => {
          if (flat.isContractorShare || contractorSet.has(flat.id)) return flat;
          if (flat.ownerId !== ownerId) return flat;
          return {
            ...flat,
            name: formatLandownerDisplayName(updatedTarget),
            tc: (updatedTarget.tcOrTaxNo || '').trim(),
          };
        })
      : params.flats;

    let finalOwners = nextOwners;
    if (patch.sharePercent !== undefined) {
      const shareSynced = syncFlatLandSharesFromLandowners(
        {
          flats: nextFlats,
          contractorFlatIds: params.contractorFlatIds,
          totalLandShareDenominator: defaultShareDenominator,
        },
        nextOwners
      );
      nextFlats = shareSynced.flats;
      finalOwners = shareSynced.landowners;
    }

    onChangeParams({
      landowners: finalOwners,
      landownerCount: finalOwners.length,
      flats: nextFlats,
    });
  };

  const handleAddLandownerRow = () => {
    const nextIdx = landowners.length + 1;
    const newId = `owner_${Date.now()}_${nextIdx}`;
    const remainingPct = Math.max(0, parseFloat((100 - totalLandownerSharePct).toFixed(2)));
    const newOwner: LandownerItem = {
      id: newId,
      name: `Malik ${nextIdx}`,
      tcOrTaxNo: '',
      phone: '',
      email: '',
      companyName: '',
      landShareDenominator: defaultShareDenominator,
      sharePercent: remainingPct,
      landShareNumerator: Math.round((remainingPct / 100) * defaultShareDenominator),
      existingUnitInfo: '',
      specialAgreement: '',
    };
    const nextOwners = [...landowners, newOwner];
    const synced = syncFlatsWithLandownerRegistry(params, nextOwners, { syncFlatLandShares: false });
    onChangeParams({
      landowners: synced.landowners,
      flats: synced.flats,
      landownerCount: synced.landownerCount,
    });
  };

  const handleDeleteLandownerRow = (ownerId: string) => {
    const nextOwners = landowners.filter((o) => o.id !== ownerId);
    const synced = syncFlatsWithLandownerRegistry(params, nextOwners, { syncFlatLandShares: false });
    onChangeParams({
      landowners: synced.landowners,
      flats: synced.flats,
      landownerCount: synced.landownerCount,
    });
    if (expandedOwnerId === ownerId) setExpandedOwnerId(null);
    setConfirmDeleteOwnerId(null);
    setShareDrafts((prev) => {
      if (!(ownerId in prev)) return prev;
      const next = { ...prev };
      delete next[ownerId];
      return next;
    });
  };

  const handleNormalizeStage1Shares = (mode: 'proportional' | 'equal') => {
    if (landowners.length === 0) return;
    const balanced = normalizeLandownerSharesTo100(landowners, defaultShareDenominator, mode);
    const synced = syncFlatsWithLandownerRegistry(params, balanced, { syncFlatLandShares: true });
    setShareDrafts({});
    onChangeParams({
      landowners: synced.landowners,
      flats: synced.flats,
      landownerCount: synced.landownerCount,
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
                      includeProfitOwner: e.target.value as ProjectParams['includeProfitOwner'],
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
                        zoningExtraFlatsAction: e.target.value as ProjectParams['zoningExtraFlatsAction'],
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
                  min={0}
                  max={200}
                  value={effectiveLandownerCount}
                  onChange={(e) => handleLandownerCountChange(Number(e.target.value))}
                  className={smallNumInputClass}
                />
                <button
                  type="button"
                  onClick={handleAutoDistributeFlatsToOwners}
                  className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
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
                  effectiveLandownerCount === 0
                    ? isDark
                      ? 'text-slate-400'
                      : 'text-slate-600'
                    : isMultiUnitOwnerScenario
                    ? isDark
                      ? 'text-amber-300'
                      : 'text-amber-800'
                    : isDark
                    ? 'text-emerald-300'
                    : 'text-emerald-700'
                }`}
              >
                {effectiveLandownerCount === 0
                  ? `Henüz kayıtlı arsa maliki yok (${ownerUnitsCount} malik payı bağımsız bölüm tanımlı).`
                  : isMultiUnitOwnerScenario
                  ? `Çoklu Bölüm Sahipliği: ${effectiveLandownerCount} Malik · ${ownerUnitsCount} Malik Bölümü (+${extraUnitsForManualAssign} ek bağımsız bölüm için 4. Aşamada manuel malik seçimi aktif · 6306 kuralı gereği her malik en fazla 1 bölüm için hibe alır)`
                  : `Birebir Otomatik Dağıtım: ${effectiveLandownerCount} Malik = ${ownerUnitsCount} Malik Bölümü (Her malike 1 bağımsız bölüm ve 1 adet 6306 hibe hakkı otomatik tanımlanır)`}
              </span>
              <span className={textMuted}>
                4. Aşama (Malik Paylaşımı), Teklif ve Sözleşme ile anlık senkronize edilir.
              </span>
            </div>
          </div>
        </div>

        {/* Merkezi Proje Arsa Malikleri Kayıt Defteri (Tek Veri Kaynağı) */}
        <div id="stage1LandownersSection" className={`pt-5 border-t space-y-4 ${dividerClass}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={`text-sm font-bold flex items-center gap-2 ${textTitle}`}>
                  <Users className={`w-4 h-4 shrink-0 ${isDark ? 'text-indigo-300' : 'text-indigo-600'}`} />
                  <span>Proje Arsa Malikleri (Merkezi Kayıt Defteri)</span>
                </h3>
                <span className={textMuted} aria-hidden="true">·</span>
                <span className={`text-xs font-semibold font-mono tabular-nums ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                  {landowners.length} Kayıtlı Malik
                </span>
                {landowners.length > 0 && (
                  <>
                    <span className={textMuted} aria-hidden="true">·</span>
                    <span
                      className={`text-xs font-semibold font-mono tabular-nums ${
                        shareTotalMismatch
                          ? isDark
                            ? 'text-amber-300'
                            : 'text-amber-700'
                          : isDark
                          ? 'text-indigo-300'
                          : 'text-indigo-700'
                      }`}
                    >
                      Toplam Hisse: %{totalLandownerSharePct.toFixed(1)}
                    </span>
                  </>
                )}
              </div>
              <p className={`text-xs leading-relaxed ${textMuted}`}>
                Malik ad soyad, T.C./Vergi No, telefon ve tapu hisse bilgilerini burada tanımlayın. Kat dağılımı (Tahsis Tarafı), teklif ve sözleşme ekranlarındaki tüm malik verileri doğrudan bu listeden alınır.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {landowners.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleNormalizeStage1Shares('equal')}
                  className={`min-h-9 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${focusRingClass} ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                  }`}
                >
                  Eşit Hisse
                </button>
              )}
              {shareTotalMismatch && (
                <button
                  type="button"
                  onClick={() => handleNormalizeStage1Shares('proportional')}
                  className={`min-h-9 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${focusRingClass} ${
                    isDark
                      ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border-amber-500/40'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                  }`}
                >
                  Hisseleri %100 Yap
                </button>
              )}
              <button
                type="button"
                onClick={handleAddLandownerRow}
                className={`min-h-9 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${focusRingClass}`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Yeni Malik Ekle</span>
              </button>
            </div>
          </div>

          {landowners.length === 0 ? (
            <div
              className={`rounded-xl border border-dashed p-5 flex flex-wrap items-center justify-between gap-3 ${
                isDark ? 'border-slate-700 bg-slate-950/50' : 'border-slate-300 bg-slate-50/70'
              }`}
            >
              <div className="space-y-0.5 text-xs">
                <div className={`font-bold ${textTitle}`}>Henüz kayıtlı arsa maliki tanımlanmadı.</div>
                <p className={textMuted}>
                  Kat dağılımında bağımsız bölümleri maliklere atamak için önce proje maliklerini buradan oluşturun.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoDistributeFlatsToOwners}
                  className={`min-h-9 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  {ownerUnitsCount} Malik Oluştur
                </button>
                <button
                  type="button"
                  onClick={handleAddLandownerRow}
                  className="min-h-9 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  + İlk Maliki Ekle
                </button>
              </div>
            </div>
          ) : (
            <div
              className={`rounded-xl border overflow-x-auto ${
                isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-white'
              }`}
            >
              <table className="w-full text-left border-collapse min-w-[860px]">
                <thead>
                  <tr
                    className={`border-b text-[11px] font-semibold ${
                      isDark
                        ? 'bg-slate-900/90 border-slate-800 text-slate-400'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <th className="py-2.5 px-3 w-10 text-center">#</th>
                    <th className="py-2.5 px-3 min-w-[175px] text-left">Ad Soyad / Yetkili</th>
                    <th className="py-2.5 px-3 w-32 text-left">T.C. / Vergi No</th>
                    <th className="py-2.5 px-3 w-32 text-left">Telefon</th>
                    <th className="py-2.5 px-3 w-28 text-right">Tapu Hisse (%)</th>
                    <th
                      className="py-2.5 px-3 w-28 text-right"
                      title="Parsel (arsa) alanı üzerinden düşen tapu arsa payı m² karşılığı"
                    >
                      Arsa Payı (m²)
                    </th>
                    <th className="py-2.5 px-3 w-24 text-center">Tahsis</th>
                    <th
                      className="py-2.5 px-3 w-28 text-right"
                      title="Malike tahsis edilen bağımsız bölümlerin toplam brüt alanı (m²)"
                    >
                      BB Alanı (m²)
                    </th>
                    <th className="py-2.5 px-3 w-32 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-200/80'}`}>
                  {landowners.map((owner, idx) => {
                    const isExpanded = expandedOwnerId === owner.id;
                    const assignedUnits = ownerUnitCountMap.get(owner.id) || 0;
                    const ownerBbSqm = ownerUnitAreaMap.get(owner.id) || 0;
                    const ownerBbBreakdown = ownerUnitBreakdownMap.get(owner.id) || [];
                    const ownerSharePct = resolveLandownerSharePercent(owner, defaultShareDenominator);
                    const ownerLandSqm = ownerLandAreaMap.get(owner.id) ?? 0;
                    const tcDigits = (owner.tcOrTaxNo || '').trim();
                    const isTcInvalid =
                      tcDigits.length > 0 && tcDigits.length !== 10 && tcDigits.length !== 11;
                    const shareInputValue =
                      shareDrafts[owner.id] !== undefined
                        ? shareDrafts[owner.id]
                        : String(ownerSharePct);

                    const compactInput = `w-full min-h-9 text-xs px-2.5 py-1.5 rounded-lg border transition-colors focus:outline-hidden focus:ring-2 ${
                      isDark
                        ? 'bg-slate-900 text-slate-100 border-slate-700 placeholder:text-slate-500 focus:border-indigo-400 focus:ring-indigo-500/20'
                        : 'bg-white text-slate-900 border-slate-300 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-indigo-500/20'
                    }`;

                    return (
                      <React.Fragment key={owner.id}>
                        <tr className={isDark ? 'hover:bg-slate-900/50' : 'hover:bg-slate-50/60'}>
                          <td className={`py-2 px-3 text-center font-mono text-xs tabular-nums ${textMuted}`}>
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={owner.name}
                              onChange={(e) => handleInlineOwnerFieldChange(owner.id, { name: e.target.value })}
                              placeholder="Ad Soyad / Yetkili"
                              aria-label={`${idx + 1}. malik adı soyadı`}
                              className={`${compactInput} font-semibold`}
                            />
                          </td>
                          <td className="py-2 px-3 align-middle">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={11}
                              value={owner.tcOrTaxNo || ''}
                              onChange={(e) => {
                                const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 11);
                                handleInlineOwnerFieldChange(owner.id, { tcOrTaxNo: digitsOnly });
                              }}
                              placeholder="11 haneli TC / 10 VKN"
                              aria-label={`${owner.name} T.C. veya Vergi No`}
                              aria-invalid={isTcInvalid}
                              className={`${compactInput} font-mono tabular-nums ${
                                isTcInvalid
                                  ? isDark
                                    ? 'border-amber-500/70 focus:border-amber-400'
                                    : 'border-amber-400 focus:border-amber-500'
                                  : ''
                              }`}
                            />
                            {isTcInvalid && (
                              <span className={`block mt-0.5 text-[10px] leading-tight ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                                10 hane VKN / 11 hane T.C.
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="tel"
                              inputMode="tel"
                              maxLength={20}
                              value={owner.phone || ''}
                              onChange={(e) => {
                                const cleanedPhone = e.target.value.replace(/[^0-9+\-() ]/g, '').slice(0, 20);
                                handleInlineOwnerFieldChange(owner.id, { phone: cleanedPhone });
                              }}
                              placeholder="05XX XXX XX XX"
                              aria-label={`${owner.name} telefon`}
                              className={`${compactInput} font-mono tabular-nums`}
                            />
                          </td>
                          <td className="py-2 px-3">
                            <div className="relative flex items-center justify-end">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={shareInputValue}
                                onChange={(e) => {
                                  const raw = e.target.value.replace(',', '.');
                                  if (!/^\d*\.?\d*$/.test(raw)) return;
                                  setShareDrafts((prev) => ({ ...prev, [owner.id]: raw }));
                                  if (raw === '' || raw === '.') {
                                    handleInlineOwnerFieldChange(owner.id, { sharePercent: 0 });
                                    return;
                                  }
                                  const parsed = parseFloat(raw);
                                  if (Number.isFinite(parsed)) {
                                    handleInlineOwnerFieldChange(owner.id, {
                                      sharePercent: Math.max(0, Math.min(100, parsed)),
                                    });
                                  }
                                }}
                                onBlur={() => {
                                  setShareDrafts((prev) => {
                                    if (!(owner.id in prev)) return prev;
                                    const next = { ...prev };
                                    delete next[owner.id];
                                    return next;
                                  });
                                }}
                                aria-label={`${owner.name} tapu hisse yüzdesi`}
                                className={`${compactInput} w-24 pr-6 font-mono font-bold tabular-nums text-right`}
                              />
                              <span
                                aria-hidden="true"
                                className={`pointer-events-none absolute right-2.5 text-[11px] font-mono font-bold ${textMuted}`}
                              >
                                %
                              </span>
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right">
                            {(params.landArea || 0) > 0 ? (
                              <span
                                title={`Parsel alanı (${params.landArea} m²) × %${ownerSharePct.toFixed(2)} arsa payı`}
                                className={`text-xs font-mono font-semibold tabular-nums whitespace-nowrap ${textBody}`}
                              >
                                {ownerLandSqm.toFixed(2)} m²
                              </span>
                            ) : (
                              <span className={`text-[11px] ${textMuted}`}>—</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span
                              className={`text-xs font-mono tabular-nums font-semibold whitespace-nowrap ${
                                assignedUnits > 0
                                  ? isDark
                                    ? 'text-emerald-300'
                                    : 'text-emerald-700'
                                  : textMuted
                              }`}
                            >
                              {assignedUnits > 0 ? `${assignedUnits} Bölüm` : 'Atanmadı'}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right">
                            {assignedUnits > 0 ? (
                              <span
                                title={ownerBbBreakdown.join(' + ')}
                                className={`text-xs font-mono font-semibold tabular-nums whitespace-nowrap ${
                                  isDark ? 'text-indigo-300' : 'text-indigo-700'
                                }`}
                              >
                                {ownerBbSqm.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} m²
                              </span>
                            ) : (
                              <span className={`text-[11px] ${textMuted}`}>—</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {confirmDeleteOwnerId === owner.id ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteLandownerRow(owner.id)}
                                    className="min-h-8 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                  >
                                    Sil
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteOwnerId(null)}
                                    className={`min-h-8 px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                                      isDark
                                        ? 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                                        : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                    }`}
                                  >
                                    İptal
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedOwnerId(isExpanded ? null : owner.id)}
                                    className={`min-h-8 px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                                      isExpanded
                                        ? isDark
                                          ? 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200'
                                          : 'bg-indigo-50 border-indigo-300 text-indigo-700'
                                        : isDark
                                        ? 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                                        : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-600'
                                    }`}
                                    title="Şirket unvanı, e-posta, mevcut bölüm ve özel anlaşma detayları"
                                  >
                                    <span>Detay</span>
                                    {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteOwnerId(owner.id)}
                                    aria-label={`${owner.name} kaydını sil`}
                                    className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                                      isDark
                                        ? 'text-slate-400 hover:text-rose-300 hover:bg-rose-500/15'
                                        : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                                    }`}
                                    title="Maliki listeden çıkar"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className={isDark ? 'bg-slate-900/60' : 'bg-slate-50/80'}>
                            <td colSpan={9} className="p-3">
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                                <div>
                                  <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                                    Şirket Unvanı (Opsiyonel)
                                  </label>
                                  <input
                                    type="text"
                                    value={owner.companyName || ''}
                                    onChange={(e) =>
                                      handleInlineOwnerFieldChange(owner.id, { companyName: e.target.value })
                                    }
                                    placeholder="Kurumsal malik ise unvan"
                                    className={compactInput}
                                  />
                                </div>
                                <div>
                                  <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                                    E-posta
                                  </label>
                                  <input
                                    type="email"
                                    value={owner.email || ''}
                                    onChange={(e) =>
                                      handleInlineOwnerFieldChange(owner.id, { email: e.target.value })
                                    }
                                    placeholder="ornek@posta.com"
                                    className={compactInput}
                                  />
                                </div>
                                <div>
                                  <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                                    Mevcut Bağımsız Bölüm
                                  </label>
                                  <input
                                    type="text"
                                    value={owner.existingUnitInfo || ''}
                                    onChange={(e) =>
                                      handleInlineOwnerFieldChange(owner.id, { existingUnitInfo: e.target.value })
                                    }
                                    placeholder="Örn: 2. Kat Daire 4 · 105 m²"
                                    className={compactInput}
                                  />
                                </div>
                                <div>
                                  <label className={`block text-[11px] font-semibold mb-1 ${textMuted}`}>
                                    Özel Anlaşma / Kira Yardımı Notu
                                  </label>
                                  <input
                                    type="text"
                                    value={owner.specialAgreement || ''}
                                    onChange={(e) =>
                                      handleInlineOwnerFieldChange(owner.id, { specialAgreement: e.target.value })
                                    }
                                    placeholder="Kira yardımı, şerefiye veya vekâlet notu"
                                    className={compactInput}
                                  />
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr
                    className={`border-t text-xs font-semibold ${
                      isDark
                        ? 'bg-slate-900/90 border-slate-800 text-slate-200'
                        : 'bg-slate-50/90 border-slate-200 text-slate-800'
                    }`}
                  >
                    <td colSpan={4} className="py-2.5 px-3">
                      <span className={textMuted}>Toplam ({landowners.length} Malik)</span>
                      {(params.landArea || 0) > 0 && (
                        <span className={`ml-2 text-[11px] font-normal ${textMuted}`}>
                          · Parsel Alanı: {Number(params.landArea).toFixed(2)} m² (arsa payı hesabı)
                        </span>
                      )}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                        shareTotalMismatch
                          ? isDark
                            ? 'text-amber-300'
                            : 'text-amber-700'
                          : isDark
                          ? 'text-emerald-300'
                          : 'text-emerald-700'
                      }`}
                    >
                      %{totalLandownerSharePct.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {(params.landArea || 0) > 0 ? `${totalDistributedLandSqm.toFixed(2)} m²` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-center text-[11px] font-mono tabular-nums whitespace-nowrap">
                      <span className={isDark ? 'text-emerald-300' : 'text-emerald-700'}>
                        {totalAssignedOwnerUnits} Bölüm
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {totalAssignedOwnerArea > 0 ? (
                        <span className={isDark ? 'text-indigo-300' : 'text-indigo-700'}>
                          {totalAssignedOwnerArea.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} m²
                        </span>
                      ) : (
                        <span className={textMuted}>—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[11px] font-mono tabular-nums whitespace-nowrap">
                      <span className={isDark ? 'text-emerald-300' : 'text-emerald-700'}>
                        {totalAssignedOwnerUnits} Malik
                      </span>
                      {contractorUnitsCount > 0 && (
                        <>
                          <span className={`mx-1.5 ${textMuted}`} aria-hidden="true">·</span>
                          <span className={isDark ? 'text-indigo-300' : 'text-indigo-700'}>
                            {contractorUnitsCount} Müteahhit
                          </span>
                        </>
                      )}
                      {unassignedOwnerUnitsCount > 0 && (
                        <>
                          <span className={`mx-1.5 ${textMuted}`} aria-hidden="true">·</span>
                          <span className={isDark ? 'text-amber-300' : 'text-amber-700'}>
                            {unassignedOwnerUnitsCount} Atanmamış
                          </span>
                        </>
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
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
            <dt className={`font-semibold ${textMuted}`}>Kayıtlı Malikler &amp; 6306 Kuralı</dt>
            <dd className={`font-medium tabular-nums space-y-1 ${textTitle}`}>
              <div>
                {effectiveLandownerCount} Arsa Maliki · {ownerUnitsCount} Malik Payı Bağımsız Bölüm ·{' '}
                {isMultiUnitOwnerScenario
                  ? `Çoklu bölüm sahipliği (6306 Kuralı: Her malik en fazla 1 bağımsız bölüm için hibe alabilir)`
                  : `Birebir dağılım (1 Malik = 1 Bağımsız Bölüm = 1 Hibe)`}
              </div>
              {landowners.length > 0 && (
                <div className={`text-[11px] font-normal ${textMuted}`}>
                  {landowners
                    .slice(0, 6)
                    .map(
                      (o) =>
                        `${formatLandownerDisplayName(o)} (%${resolveLandownerSharePercent(
                          o,
                          defaultShareDenominator
                        ).toFixed(1)})`
                    )
                    .join(' · ')}
                  {landowners.length > 6 ? ` · +${landowners.length - 6} malik daha` : ''}
                </div>
              )}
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
