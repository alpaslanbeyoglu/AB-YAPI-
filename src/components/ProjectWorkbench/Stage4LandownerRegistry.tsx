import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppTheme, LandownerItem, ProjectParams } from '../../types';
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

interface Stage4LandownerRegistryProps {
  params: ProjectParams;
  onChangeParams: (updates: Partial<ProjectParams>) => void;
  theme?: AppTheme;
}

export const Stage4LandownerRegistry: React.FC<Stage4LandownerRegistryProps> = ({
  params,
  onChangeParams,
  theme = 'light',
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
  const dividerClass = isDark
    ? 'border-slate-800'
    : isGray
    ? 'border-slate-300'
    : 'border-slate-200/80';
  const focusRingClass = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-900'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';

  const smallNumInputClass = `w-20 min-h-9 text-xs font-mono font-bold tabular-nums px-2.5 py-1.5 rounded-lg border text-center transition-colors focus:outline-hidden focus:ring-2 ${
    isDark
      ? 'bg-slate-950 text-slate-100 border-slate-700 focus:border-indigo-400 focus:ring-indigo-500/20'
      : 'bg-white text-slate-900 border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20'
  }`;

  const contractorSet = useMemo(
    () => new Set<number>(params.contractorFlatIds || []),
    [params.contractorFlatIds]
  );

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
    if (params.landownerCount !== undefined && params.landownerCount >= 0) {
      return params.landownerCount;
    }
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

  const shareTotalMismatch =
    landowners.length > 0 && Math.abs(totalLandownerSharePct - 100) > 0.5;

  const { ownerUnitCountMap, ownerUnitAreaMap, ownerUnitBreakdownMap, totalAssignedOwnerArea } =
    useMemo(() => {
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
        list.push(
          `No ${f.id} (${areaVal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} m²)`
        );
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

  const isMultiUnitOwnerScenario =
    effectiveLandownerCount > 0 && ownerUnitsCount > effectiveLandownerCount;
  const extraUnitsForManualAssign = Math.max(0, ownerUnitsCount - effectiveLandownerCount);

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

  const handleInlineOwnerFieldChange = (ownerId: string, patch: Partial<LandownerItem>) => {
    const nextOwners = landowners.map((owner) => {
      if (owner.id !== ownerId) return owner;
      const merged: LandownerItem = { ...owner, ...patch };
      if (patch.sharePercent !== undefined) {
        const clampedPct = Math.max(
          0,
          Math.min(100, parseFloat((Number(patch.sharePercent) || 0).toFixed(2)))
        );
        const den = merged.landShareDenominator || defaultShareDenominator;
        merged.sharePercent = clampedPct;
        merged.landShareNumerator = Math.round((clampedPct / 100) * den);
      }
      return merged;
    });

    const updatedTarget = nextOwners.find((o) => o.id === ownerId);
    const shouldSyncIdentity =
      updatedTarget &&
      (patch.name !== undefined ||
        patch.companyName !== undefined ||
        patch.tcOrTaxNo !== undefined);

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
    const synced = syncFlatsWithLandownerRegistry(params, nextOwners, {
      syncFlatLandShares: false,
    });
    onChangeParams({
      landowners: synced.landowners,
      flats: synced.flats,
      landownerCount: synced.landownerCount,
    });
  };

  const handleDeleteLandownerRow = (ownerId: string) => {
    const nextOwners = landowners.filter((o) => o.id !== ownerId);
    const synced = syncFlatsWithLandownerRegistry(params, nextOwners, {
      syncFlatLandShares: false,
    });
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

  const handleNormalizeShares = (mode: 'proportional' | 'equal') => {
    if (landowners.length === 0) return;
    const balanced = normalizeLandownerSharesTo100(
      landowners,
      defaultShareDenominator,
      mode
    );
    const synced = syncFlatsWithLandownerRegistry(params, balanced, {
      syncFlatLandShares: true,
    });
    setShareDrafts({});
    onChangeParams({
      landowners: synced.landowners,
      flats: synced.flats,
      landownerCount: synced.landownerCount,
    });
  };

  return (
    <section
      id="stage1LandownersSection"
      aria-labelledby="stage4-registry-heading"
      className={`${bgCard} rounded-2xl p-5 sm:p-6 border space-y-4`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="stage4-registry-heading"
              className={`text-base sm:text-lg font-bold flex items-center gap-2 ${textTitle}`}
            >
              <Users
                className={`w-4 h-4 shrink-0 ${
                  isDark ? 'text-indigo-300' : 'text-indigo-600'
                }`}
              />
              <span>4. Malik Kayıt Defteri, Tahsis ve Paylaşım</span>
            </h2>
            <span className={textMuted} aria-hidden="true">
              ·
            </span>
            <span
              className={`text-xs font-semibold font-mono tabular-nums ${
                isDark ? 'text-emerald-300' : 'text-emerald-700'
              }`}
            >
              {landowners.length} Kayıtlı Malik
            </span>
            {landowners.length > 0 && (
              <>
                <span className={textMuted} aria-hidden="true">
                  ·
                </span>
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
            Arsa maliklerinin kimlik ve tapu hisselerini burada tanımlayın; aşağıdaki bölüm matrisinden bağımsız bölümleri maliklere veya müteahhide tek tıkla tahsis edin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {landowners.length > 0 && (
            <button
              type="button"
              onClick={() => handleNormalizeShares('equal')}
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
              onClick={() => handleNormalizeShares('proportional')}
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

      {/* Toplam Malik Sayısı + Otomatik Dağıt Kontrol Barı */}
      <div
        className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${subSurface}`}
      >
        <div className="flex flex-wrap items-center gap-2.5">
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
            className={`min-h-9 text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              isDark
                ? 'bg-slate-900 hover:bg-slate-800 text-indigo-300 border-slate-700'
                : 'bg-white hover:bg-slate-100 text-indigo-700 border-slate-300'
            } ${focusRingClass}`}
          >
            Bölümleri Otomatik Dağıt
          </button>
        </div>

        <div className="text-[11px] font-medium tabular-nums">
          <span
            className={
              effectiveLandownerCount === 0
                ? textMuted
                : isMultiUnitOwnerScenario
                ? isDark
                  ? 'text-amber-300'
                  : 'text-amber-800'
                : isDark
                ? 'text-emerald-300'
                : 'text-emerald-700'
            }
          >
            {effectiveLandownerCount === 0
              ? `Henüz kayıtlı arsa maliki yok (${ownerUnitsCount} malik payı bağımsız bölüm tanımlı).`
              : isMultiUnitOwnerScenario
              ? `Çoklu Bölüm Sahipliği: ${effectiveLandownerCount} Malik · ${ownerUnitsCount} Malik Bölümü (+${extraUnitsForManualAssign} ek bölüm için aşağıdan malik seçin · 6306 kuralı gereği her malik en fazla 1 hibe alır)`
              : `Birebir Dağıtım: ${effectiveLandownerCount} Malik = ${ownerUnitsCount} Malik Bölümü (Her malike 1 bağımsız bölüm ve 1 adet 6306 hibe hakkı)`}
          </span>
        </div>
      </div>

      {landowners.length === 0 ? (
        <div
          className={`rounded-xl border border-dashed p-5 flex flex-wrap items-center justify-between gap-3 ${
            isDark ? 'border-slate-700 bg-slate-950/50' : 'border-slate-300 bg-slate-50/70'
          }`}
        >
          <div className="space-y-0.5 text-xs">
            <div className={`font-bold ${textTitle}`}>
              Henüz kayıtlı arsa maliki tanımlanmadı.
            </div>
            <p className={textMuted}>
              Bağımsız bölümleri maliklere atamak için otomatik malik oluşturun veya tek tek malik ekleyin.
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
            <tbody
              className={`divide-y ${
                isDark ? 'divide-slate-800' : 'divide-slate-200/80'
              }`}
            >
              {landowners.map((owner, idx) => {
                const isExpanded = expandedOwnerId === owner.id;
                const assignedUnits = ownerUnitCountMap.get(owner.id) || 0;
                const ownerBbSqm = ownerUnitAreaMap.get(owner.id) || 0;
                const ownerBbBreakdown = ownerUnitBreakdownMap.get(owner.id) || [];
                const ownerSharePct = resolveLandownerSharePercent(
                  owner,
                  defaultShareDenominator
                );
                const ownerLandSqm = ownerLandAreaMap.get(owner.id) ?? 0;
                const tcDigits = (owner.tcOrTaxNo || '').trim();
                const isTcInvalid =
                  tcDigits.length > 0 &&
                  tcDigits.length !== 10 &&
                  tcDigits.length !== 11;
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
                    <tr
                      className={
                        isDark ? 'hover:bg-slate-900/50' : 'hover:bg-slate-50/60'
                      }
                    >
                      <td
                        className={`py-2 px-3 text-center font-mono text-xs tabular-nums ${textMuted}`}
                      >
                        {idx + 1}
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={owner.name}
                          onChange={(e) =>
                            handleInlineOwnerFieldChange(owner.id, {
                              name: e.target.value,
                            })
                          }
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
                            const digitsOnly = e.target.value
                              .replace(/\D/g, '')
                              .slice(0, 11);
                            handleInlineOwnerFieldChange(owner.id, {
                              tcOrTaxNo: digitsOnly,
                            });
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
                          <span
                            className={`block mt-0.5 text-[10px] leading-tight ${
                              isDark ? 'text-amber-300' : 'text-amber-700'
                            }`}
                          >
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
                            const cleanedPhone = e.target.value
                              .replace(/[^0-9+\-() ]/g, '')
                              .slice(0, 20);
                            handleInlineOwnerFieldChange(owner.id, {
                              phone: cleanedPhone,
                            });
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
                              setShareDrafts((prev) => ({
                                ...prev,
                                [owner.id]: raw,
                              }));
                              if (raw === '' || raw === '.') {
                                handleInlineOwnerFieldChange(owner.id, {
                                  sharePercent: 0,
                                });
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
                            {ownerBbSqm.toLocaleString('tr-TR', {
                              maximumFractionDigits: 2,
                            })}{' '}
                            m²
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
                                onClick={() =>
                                  setExpandedOwnerId(isExpanded ? null : owner.id)
                                }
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
                                {isExpanded ? (
                                  <ChevronUp className="w-3 h-3" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" />
                                )}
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
                              <label
                                className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                              >
                                Şirket Unvanı (Opsiyonel)
                              </label>
                              <input
                                type="text"
                                value={owner.companyName || ''}
                                onChange={(e) =>
                                  handleInlineOwnerFieldChange(owner.id, {
                                    companyName: e.target.value,
                                  })
                                }
                                placeholder="Kurumsal malik ise unvan"
                                className={compactInput}
                              />
                            </div>
                            <div>
                              <label
                                className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                              >
                                E-posta
                              </label>
                              <input
                                type="email"
                                value={owner.email || ''}
                                onChange={(e) =>
                                  handleInlineOwnerFieldChange(owner.id, {
                                    email: e.target.value,
                                  })
                                }
                                placeholder="ornek@posta.com"
                                className={compactInput}
                              />
                            </div>
                            <div>
                              <label
                                className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                              >
                                Mevcut Bağımsız Bölüm
                              </label>
                              <input
                                type="text"
                                value={owner.existingUnitInfo || ''}
                                onChange={(e) =>
                                  handleInlineOwnerFieldChange(owner.id, {
                                    existingUnitInfo: e.target.value,
                                  })
                                }
                                placeholder="Örn: 2. Kat Daire 4 · 105 m²"
                                className={compactInput}
                              />
                            </div>
                            <div>
                              <label
                                className={`block text-[11px] font-semibold mb-1 ${textMuted}`}
                              >
                                Özel Anlaşma / Kira Yardımı Notu
                              </label>
                              <input
                                type="text"
                                value={owner.specialAgreement || ''}
                                onChange={(e) =>
                                  handleInlineOwnerFieldChange(owner.id, {
                                    specialAgreement: e.target.value,
                                  })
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
                  {(params.landArea || 0) > 0
                    ? `${totalDistributedLandSqm.toFixed(2)} m²`
                    : '—'}
                </td>
                <td className="py-2.5 px-3 text-center text-[11px] font-mono tabular-nums whitespace-nowrap">
                  <span className={isDark ? 'text-emerald-300' : 'text-emerald-700'}>
                    {totalAssignedOwnerUnits} Bölüm
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {totalAssignedOwnerArea > 0 ? (
                    <span className={isDark ? 'text-indigo-300' : 'text-indigo-700'}>
                      {totalAssignedOwnerArea.toLocaleString('tr-TR', {
                        maximumFractionDigits: 2,
                      })}{' '}
                      m²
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
                      <span className={`mx-1.5 ${textMuted}`} aria-hidden="true">
                        ·
                      </span>
                      <span className={isDark ? 'text-indigo-300' : 'text-indigo-700'}>
                        {contractorUnitsCount} Müteahhit
                      </span>
                    </>
                  )}
                  {unassignedOwnerUnitsCount > 0 && (
                    <>
                      <span className={`mx-1.5 ${textMuted}`} aria-hidden="true">
                        ·
                      </span>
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
    </section>
  );
};
