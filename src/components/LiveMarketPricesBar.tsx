import React, { useState } from 'react';
import { ChevronDown, ChevronUp, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { useCompanyProfile } from '../context/CompanyProfileContext';
import { indexUrl, useMarketData } from '../hooks/useMarketData';
import { AppTheme } from '../types';
import {
  defaultPrice,
  priceGroups,
  suggestPrice,
  DEFAULT_URBAN_SUPPORT_REFERENCE,
  type BasePrice,
  type PriceKey,
  type LaborReference,
  type ConcreteGradeKey,
  type ReinforcementKey,
  type ConstructionMaterialPriceCatalog,
  type UrbanTransformationSupportReference,
} from '../utils/companyPrices';

const yfk = 'https://yfk.csb.gov.tr/aylik-guncel-rayic-ve-birim-fiyat-listeleri-113351';
const monthNow = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }).slice(0, 7);
const money = (value: number) =>
  Number.isFinite(value) ? value.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) : '0';

interface LiveMarketPricesBarProps {
  theme?: AppTheme;
  defaultExpanded?: boolean;
}

export function LiveMarketPricesBar({
  theme = 'light',
  defaultExpanded = false,
}: LiveMarketPricesBarProps) {
  const { profile } = useCompanyProfile();
  return <PriceEditor key={profile.companyName} theme={theme} defaultExpanded={defaultExpanded} />;
}

function PriceEditor({
  theme,
  defaultExpanded,
}: {
  theme: AppTheme;
  defaultExpanded: boolean;
}) {
  const { profile, updateProfile } = useCompanyProfile();
  const market = useMarketData();
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [key, setKey] = useState<PriceKey>('manualFlatUnitPrice');
  const [target, setTarget] = useState(monthNow);
  const [edit, setEdit] = useState<BasePrice | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const defaultLabor: LaborReference = {
    minimumMonthlyWage: 28075.5,
    minimumWageType: 'net',
    artisanDailyPercent: 8,
    updatedAt: '2026-01',
  };
  const labor = profile.laborReference ?? defaultLabor;
  const [laborEdit, setLaborEdit] = useState<LaborReference | null>(null);
  const laborDraft = laborEdit ?? labor;

  const support = profile.urbanTransformationSupport ?? DEFAULT_URBAN_SUPPORT_REFERENCE;
  const [supportEdit, setSupportEdit] = useState<UrbanTransformationSupportReference | null>(null);
  const supportDraft = supportEdit ?? support;

  const materialPrices: ConstructionMaterialPriceCatalog = profile.constructionMaterialPrices ?? {
    concrete: {},
    reinforcement: {},
    month: '',
    source: '',
    updatedAt: '',
  };
  const [materialPriceEdit, setMaterialPriceEdit] = useState<ConstructionMaterialPriceCatalog | null>(null);
  const materialDraft = materialPriceEdit ?? materialPrices;

  const artisanDay =
    Number.isFinite(laborDraft.minimumMonthlyWage) && Number.isFinite(laborDraft.artisanDailyPercent)
      ? (laborDraft.minimumMonthlyWage * laborDraft.artisanDailyPercent) / 100
      : 0;

  const saved = profile.basePrices?.[key];
  const row = edit ?? saved ?? { amount: defaultPrice(key), currency: 'TRY', month: '', source: '' };
  const offer = key in priceGroups['Teklif satış fiyatı'];
  const indexed = !offer && !(key in priceGroups['İdari giderler']);
  const proposal = indexed && row.amount > 0 ? suggestPrice(row, target, market.series) : null;
  const latest = Object.keys(market.series).sort().pop();

  const isGray = theme === 'gray';
  const isDark = theme === 'dark';

  const focusRingClass = isDark
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-900'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1';

  const inputClass = `mt-1 min-h-9 w-full rounded-lg border px-2.5 py-1.5 text-xs font-medium tabular-nums transition-colors ${focusRingClass} ${
    isDark
      ? 'border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500'
      : isGray
      ? 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
      : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
  }`;

  const dividerClass = isDark
    ? 'border-slate-800'
    : isGray
    ? 'border-slate-300'
    : 'border-slate-200';

  const secondaryBtnClass = `min-h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${focusRingClass} ${
    isDark
      ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
      : isGray
      ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
  }`;

  const primaryBtnClass = `min-h-9 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap ${focusRingClass}`;

  function change(patch: Partial<BasePrice>) {
    setEdit({ ...row, ...patch });
    setNotice(null);
  }

  function save(item: BasePrice) {
    if (!Number.isFinite(item.amount) || item.amount < 0 || !item.month || item.month > monthNow()) {
      setNotice({ type: 'error', text: 'Geçerli bir fiyat ve baz ay girin.' });
      return;
    }
    if (item.currency === 'USD' && !market.fx) {
      setNotice({ type: 'error', text: 'USD fiyatı kaydetmek için önce güncel kur alınmalı.' });
      return;
    }
    updateProfile({
      basePrices: { ...profile.basePrices, [key]: item },
      ...(market.fx && { basePriceExchange: market.fx }),
    });
    setEdit(null);
    setNotice({ type: 'success', text: 'Firma baz fiyatı kaydedildi. Yeni projelerde kullanılacak.' });
  }

  function saveLaborReference() {
    if (
      !Number.isFinite(laborDraft.minimumMonthlyWage) ||
      laborDraft.minimumMonthlyWage <= 0 ||
      !Number.isFinite(laborDraft.artisanDailyPercent) ||
      laborDraft.artisanDailyPercent <= 0 ||
      laborDraft.artisanDailyPercent > 100
    ) {
      setNotice({
        type: 'error',
        text: 'Geçerli bir aylık asgari ücret ve 0–100 arasında yevmiye oranı girin.',
      });
      return;
    }
    updateProfile({ laborReference: { ...laborDraft, updatedAt: monthNow() } });
    setLaborEdit(null);
    setNotice({
      type: 'success',
      text: 'Asgari ücret ve usta yevmiyesi ayarları kaydedildi.',
    });
  }

  return (
    <section
      aria-label="Piyasa Referans Verileri ve Firma Baz Fiyatları"
      className={`rounded-xl border transition-colors ${
        isDark
          ? 'border-slate-800 bg-slate-900 text-slate-200'
          : isGray
          ? 'border-slate-300 bg-white text-slate-800'
          : 'border-slate-200 bg-white text-slate-800'
      }`}
    >
      {/* Compact 1-Row Summary Bar */}
      <div className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs min-w-0">
          <span className={`font-semibold whitespace-nowrap ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
            Piyasa &amp; Rayiç Özeti
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span className="font-mono tabular-nums whitespace-nowrap">
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>USD/TL </span>
            <strong className={isDark ? 'text-slate-100' : 'text-slate-900'}>
              {market.fx ? market.fx.rate.toLocaleString('tr-TR', { maximumFractionDigits: 4 }) : '—'}
            </strong>
            {market.fx?.date && (
              <span className={`ml-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>({market.fx.date})</span>
            )}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span className="font-mono tabular-nums whitespace-nowrap">
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Maliyet Endeksi </span>
            <strong className={isDark ? 'text-slate-100' : 'text-slate-900'}>{latest ?? '—'}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span className="font-mono tabular-nums whitespace-nowrap">
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>Usta Yevmiyesi </span>
            <strong className={isDark ? 'text-slate-100' : 'text-slate-900'}>{money(artisanDay)} ₺/gün</strong>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={market.busy}
            onClick={market.refresh}
            className={secondaryBtnClass}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${market.busy ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{market.busy ? 'Kontrol ediliyor…' : 'Kuru Doğrula'}</span>
          </button>
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-controls="company-base-prices-panel"
            onClick={() => setIsExpanded((prev) => !prev)}
            className={`min-h-9 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${focusRingClass} ${
              isExpanded
                ? isDark
                  ? 'border-indigo-500/40 bg-indigo-500/20 text-indigo-200'
                  : 'border-indigo-200 bg-indigo-50 text-indigo-700'
                : isDark
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isExpanded ? 'Fiyat Panelini Gizle' : 'Baz Fiyatları Yönet'}</span>
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Full Base-Price & Support Reference Editor */}
      {isExpanded && (
        <div
          id="company-base-prices-panel"
          className={`border-t px-4 py-5 space-y-6 text-xs ${dividerClass}`}
        >
          {/* Reference Sources */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={`leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Kaynaklar: TCMB / Frankfurter USD kuru ve Eurostat Türkiye konut inşaat maliyet endeksi. {market.message}
            </p>
            <div className="flex flex-wrap items-center gap-4 font-semibold">
              <a
                href={yfk}
                target="_blank"
                rel="noreferrer"
                className={`underline underline-offset-2 rounded ${focusRingClass} ${
                  isDark ? 'text-indigo-400 hover:text-indigo-300' : 'text-indigo-600 hover:text-indigo-800'
                }`}
              >
                Bakanlık aylık rayiçleri
              </a>
              <a
                href={indexUrl}
                target="_blank"
                rel="noreferrer"
                className={`underline underline-offset-2 rounded ${focusRingClass} ${
                  isDark ? 'text-indigo-400 hover:text-indigo-300' : 'text-indigo-600 hover:text-indigo-800'
                }`}
              >
                Endeks verisi
              </a>
            </div>
          </div>

          {notice && (
            <div
              role="status"
              className={`rounded-lg border px-3 py-2.5 text-xs font-semibold ${
                notice.type === 'error'
                  ? isDark
                    ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                  : isDark
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {notice.text}
            </div>
          )}

          {/* 1. Asgari ücret ve usta yevmiyesi */}
          <div className={`pt-4 border-t space-y-3 ${dividerClass}`}>
            <div>
              <h4 className={`text-sm font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                Asgari ücret ve usta yevmiyesi
              </h4>
              <p className={`mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Başlangıç asgari ücret değeri 2026 dönemi için Çalışma Bakanlığı verisidir. Yeni resmî ücret açıklandığında güncelleyebilirsiniz.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="block font-medium">
                Aylık asgari ücret (TL)
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  step="any"
                  value={Number.isFinite(laborDraft.minimumMonthlyWage) ? laborDraft.minimumMonthlyWage : ''}
                  onChange={(e) => {
                    setNotice(null);
                    setLaborEdit({
                      ...laborDraft,
                      minimumMonthlyWage: e.target.value === '' ? NaN : Number(e.target.value),
                    });
                  }}
                />
              </label>
              <label className="block font-medium">
                Ücret türü
                <select
                  className={inputClass}
                  value={laborDraft.minimumWageType}
                  onChange={(e) =>
                    setLaborEdit({
                      ...laborDraft,
                      minimumWageType: e.target.value as LaborReference['minimumWageType'],
                    })
                  }
                >
                  <option value="net">Net</option>
                  <option value="gross">Brüt</option>
                </select>
              </label>
              <label className="block font-medium">
                Usta yevmiyesi (% aylık)
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={Number.isFinite(laborDraft.artisanDailyPercent) ? laborDraft.artisanDailyPercent : ''}
                  onChange={(e) => {
                    setNotice(null);
                    setLaborEdit({
                      ...laborDraft,
                      artisanDailyPercent: e.target.value === '' ? NaN : Number(e.target.value),
                    });
                  }}
                />
              </label>
              <div
                className={`self-end rounded-lg border px-3 py-2 ${
                  isDark
                    ? 'border-slate-800 bg-slate-950/60'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <span className={`block text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  Önerilen yevmiye
                </span>
                <strong className="font-mono tabular-nums text-sm">
                  {money(artisanDay)} ₺ / gün
                </strong>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a
                className={`underline underline-offset-2 font-medium rounded ${focusRingClass} ${
                  isDark ? 'text-indigo-400 hover:text-indigo-300' : 'text-indigo-600 hover:text-indigo-800'
                }`}
                href="https://www.csgb.gov.tr/poco-pages/asgari-ucret/"
                target="_blank"
                rel="noreferrer"
              >
                Çalışma Bakanlığı asgari ücret kaynağı
              </a>
              <button type="button" className={primaryBtnClass} onClick={saveLaborReference}>
                Ücret ayarlarını kaydet
              </button>
            </div>
          </div>

          {/* 2. Kentsel dönüşüm desteği */}
          <div className={`pt-4 border-t space-y-3 ${dividerClass}`}>
            <div>
              <h4 className={`text-sm font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                Kentsel dönüşüm desteği · Yarısı Bizden (İstanbul)
              </h4>
              <p className={`mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                İlk uygun konut ve işyeri için resmî başlangıç tutarları. Ek konut (1.750.000 TL) ve ek işyeri (875.000 TL) kredi imkânları için malik bazında uygunluğu doğrulayın.
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <h5 className={`text-xs font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-800'}`}>
                  Konut · bölüm başına
                </h5>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block font-medium">
                    Hibe (TL)
                    <input
                      className={inputClass}
                      type="number"
                      min="0"
                      step="25000"
                      value={supportDraft.homeGrant}
                      onChange={(e) =>
                        setSupportEdit({
                          ...supportDraft,
                          homeGrant: Math.max(0, e.target.valueAsNumber || 0),
                        })
                      }
                    />
                  </label>
                  <label className="block font-medium">
                    Kredi (TL)
                    <input
                      className={inputClass}
                      type="number"
                      min="0"
                      step="25000"
                      value={supportDraft.homeCredit}
                      onChange={(e) =>
                        setSupportEdit({
                          ...supportDraft,
                          homeCredit: Math.max(0, e.target.valueAsNumber || 0),
                        })
                      }
                    />
                  </label>
                </div>
              </div>
              <div className="space-y-2">
                <h5 className={`text-xs font-bold ${isDark ? 'text-amber-400' : 'text-amber-800'}`}>
                  Dükkân / işyeri · bölüm başına
                </h5>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block font-medium">
                    Hibe (TL)
                    <input
                      className={inputClass}
                      type="number"
                      min="0"
                      step="25000"
                      value={supportDraft.shopGrant}
                      onChange={(e) =>
                        setSupportEdit({
                          ...supportDraft,
                          shopGrant: Math.max(0, e.target.valueAsNumber || 0),
                        })
                      }
                    />
                  </label>
                  <label className="block font-medium">
                    Kredi (TL)
                    <input
                      className={inputClass}
                      type="number"
                      min="0"
                      step="25000"
                      value={supportDraft.shopCredit}
                      onChange={(e) =>
                        setSupportEdit({
                          ...supportDraft,
                          shopCredit: Math.max(0, e.target.valueAsNumber || 0),
                        })
                      }
                    />
                  </label>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a
                className={`underline underline-offset-2 font-medium rounded ${focusRingClass} ${
                  isDark ? 'text-indigo-400 hover:text-indigo-300' : 'text-indigo-600 hover:text-indigo-800'
                }`}
                href="https://csb.gov.tr/haberler/yarisi-bizden-icin-vatandaslara-riskli-yapi-kolayligi-303996"
                target="_blank"
                rel="noreferrer"
              >
                Bakanlığın Yarısı Bizden açıklaması
              </a>
              <button
                type="button"
                className={primaryBtnClass}
                onClick={() => {
                  updateProfile({
                    urbanTransformationSupport: { ...supportDraft, updatedAt: monthNow() },
                  });
                  setSupportEdit(null);
                  setNotice({
                    type: 'success',
                    text: 'Kentsel dönüşüm tutarları kaydedildi. Yeni projelere aktarılacak; mevcut projelerin kayıtları korunur.',
                  });
                }}
              >
                Destek tutarlarını kaydet
              </button>
            </div>
          </div>

          {/* 3. Beton sınıfı ve donatı çeliği baz fiyatları */}
          <div className={`pt-4 border-t space-y-3 ${dividerClass}`}>
            <div>
              <h4 className={`text-sm font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                Beton sınıfı ve donatı çeliği baz fiyatları
              </h4>
              <p className={`mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Fiyatı girilmeyen sınıflar genel hazır beton/demir baz fiyatına döner.
              </p>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                <h5 className={`text-xs font-bold ${isDark ? 'text-sky-400' : 'text-sky-900'}`}>
                  Hazır beton · TL/m³
                </h5>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      ['c25_30', 'C25/30'],
                      ['c30_37', 'C30/37'],
                      ['c35_45', 'C35/45'],
                      ['c40_50', 'C40/50'],
                      ['c50_60', 'C50/60'],
                    ] as Array<[ConcreteGradeKey, string]>
                  ).map(([grade, label]) => (
                    <label key={grade} className="block font-medium">
                      {label}
                      <input
                        className={inputClass}
                        type="number"
                        min="0"
                        step="any"
                        value={materialDraft.concrete[grade] ?? ''}
                        placeholder={`Genel: ${money(
                          Number(profile.basePrices?.priceConcrete?.amount ?? defaultPrice('priceConcrete'))
                        )} ₺`}
                        onChange={(e) => {
                          const concrete = { ...materialDraft.concrete };
                          if (e.target.value === '') delete concrete[grade];
                          else concrete[grade] = Math.max(0, e.target.valueAsNumber || 0);
                          setMaterialPriceEdit({ ...materialDraft, concrete });
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <h5 className={`text-xs font-bold ${isDark ? 'text-amber-400' : 'text-amber-900'}`}>
                  Donatı çeliği · TL/ton
                </h5>
                <div className="grid grid-cols-1 gap-2.5">
                  {(
                    [
                      ['s420_nervurlu', 'S420 / B450C nervürlü'],
                      ['b500c_nervurlu', 'B500C yüksek süneklikli nervürlü'],
                      ['hasir_celik', 'Nervürlü çelik hasır'],
                    ] as Array<[ReinforcementKey, string]>
                  ).map(([steel, label]) => (
                    <label key={steel} className="block font-medium">
                      {label}
                      <input
                        className={inputClass}
                        type="number"
                        min="0"
                        step="any"
                        value={materialDraft.reinforcement[steel] ?? ''}
                        placeholder={`Genel: ${money(
                          Number(profile.basePrices?.priceSteel?.amount ?? defaultPrice('priceSteel'))
                        )} ₺`}
                        onChange={(e) => {
                          const reinforcement = { ...materialDraft.reinforcement };
                          if (e.target.value === '') delete reinforcement[steel];
                          else reinforcement[steel] = Math.max(0, e.target.valueAsNumber || 0);
                          setMaterialPriceEdit({ ...materialDraft, reinforcement });
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
              <label className="block font-medium">
                Baz ay
                <input
                  className={inputClass}
                  type="month"
                  max={monthNow()}
                  value={materialDraft.month}
                  onChange={(e) => setMaterialPriceEdit({ ...materialDraft, month: e.target.value })}
                />
              </label>
              <label className="block font-medium">
                Kaynak / tedarikçi
                <input
                  className={inputClass}
                  value={materialDraft.source}
                  placeholder="Örn. Bakanlık rayici veya hazır beton tedarikçisi"
                  onChange={(e) => setMaterialPriceEdit({ ...materialDraft, source: e.target.value })}
                />
              </label>
              <button
                type="button"
                className={primaryBtnClass}
                onClick={() => {
                  const hasSpecificPrice =
                    Object.values(materialDraft.concrete).some(Number.isFinite) ||
                    Object.values(materialDraft.reinforcement).some(Number.isFinite);
                  if (hasSpecificPrice && (!materialDraft.month || !materialDraft.source.trim())) {
                    setNotice({
                      type: 'error',
                      text: 'Sınıfa özel fiyatları kaydetmek için baz ayı ve fiyat kaynağını girin.',
                    });
                    return;
                  }
                  if (materialDraft.month && materialDraft.month > monthNow()) {
                    setNotice({ type: 'error', text: 'Gelecek bir baz ay seçilemez.' });
                    return;
                  }
                  updateProfile({
                    constructionMaterialPrices: { ...materialDraft, updatedAt: monthNow() },
                  });
                  setMaterialPriceEdit(null);
                  setNotice({
                    type: 'success',
                    text: 'Beton sınıfı ve donatı baz fiyatları kaydedildi. Yeni projelerde kullanılacak; mevcut proje kayıtları korunur.',
                  });
                }}
              >
                Malzeme fiyatlarını kaydet
              </button>
            </div>
          </div>

          {/* 4. Genel Firma Baz Fiyat Kalemleri ve Endeks Önerisi */}
          <div className={`pt-4 border-t space-y-3 ${dividerClass}`}>
            <h4 className={`text-sm font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
              Genel firma baz fiyatları ve endeks uyarlaması
            </h4>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block font-medium">
                Fiyat kalemi
                <select
                  className={inputClass}
                  value={key}
                  onChange={(e) => {
                    setKey(e.target.value as PriceKey);
                    setEdit(null);
                    setNotice(null);
                  }}
                >
                  {Object.entries(priceGroups).map(([group, items]) => (
                    <optgroup key={group} label={group}>
                      {Object.entries(items).map(([id, label]) => (
                        <option value={id} key={id}>
                          {label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              <label className="block font-medium">
                {offer ? 'Teklif fiyatı / m²' : 'Baz birim fiyat'}
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  step="any"
                  value={Number.isFinite(row.amount) ? row.amount : ''}
                  onChange={(e) => change({ amount: e.target.valueAsNumber })}
                />
              </label>
              {offer && (
                <label className="block font-medium">
                  Para birimi
                  <select
                    className={inputClass}
                    value={row.currency}
                    onChange={(e) =>
                      change({ currency: e.target.value as BasePrice['currency'], amount: NaN })
                    }
                  >
                    <option value="TRY">TL</option>
                    <option value="USD">USD</option>
                  </select>
                </label>
              )}
              <label className="block font-medium">
                Baz fiyat ayı
                <input
                  className={inputClass}
                  type="month"
                  max={monthNow()}
                  value={row.month}
                  onChange={(e) => change({ month: e.target.value })}
                />
              </label>
              <label className="block font-medium">
                Fiyat kaynağı
                <input
                  className={inputClass}
                  placeholder={offer ? 'Firma satış listesi' : 'Tedarikçi veya rayiç poz no'}
                  value={row.source}
                  onChange={(e) => change({ source: e.target.value })}
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                {!saved && !edit ? 'Başlangıç değeri. ' : ''}
                {offer
                  ? 'Sıfır girildiğinde projenin fiyat hesaplama kuralı kullanılır. USD tutarı yeni projeye alınırken TL’ye çevrilir.'
                  : 'Yeni projeye bu baz fiyat aktarılır. Mevcut projede yapılan özel fiyat girişi o projeye aittir.'}
              </p>
              <button type="button" className={primaryBtnClass} onClick={() => save(row)}>
                Baz fiyatı kaydet
              </button>
            </div>

            {indexed && (
              <div className={`space-y-2 pt-3 border-t ${dividerClass}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 font-semibold">
                    <span>Teklif ayı</span>
                    <input
                      className={`min-h-9 rounded-lg border px-2.5 py-1 text-xs font-mono tabular-nums ${focusRingClass} ${
                        isDark
                          ? 'border-slate-700 bg-slate-950 text-slate-100'
                          : 'border-slate-300 bg-white text-slate-900'
                      }`}
                      type="month"
                      value={target}
                      onChange={(e) => setTarget(e.target.value)}
                    />
                  </label>
                  {proposal && (
                    <p className="font-mono tabular-nums">
                      {row.month} → {proposal.month} · %{money((proposal.ratio - 1) * 100)} · Fark{' '}
                      {money(proposal.amount - row.amount)} ₺ ·{' '}
                      <strong>Öneri {money(proposal.amount)} ₺</strong>
                    </p>
                  )}
                </div>
                {proposal ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {proposal.month < target ? (
                      <p className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                        {target} için endeks henüz yayımlanmadı. Fark yalnızca {proposal.month} dönemine kadar hesaplandı.
                      </p>
                    ) : (
                      <p className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                        Genel konut maliyeti değişimine dayanan bütçe tahminidir.
                      </p>
                    )}
                    <button
                      type="button"
                      className={secondaryBtnClass}
                      disabled={market.busy || !market.indexVerified}
                      onClick={() =>
                        save({
                          ...row,
                          amount: proposal.amount,
                          month: proposal.month,
                          source:
                            'Eurostat konut inşaat maliyet endeksi · ' +
                            row.month +
                            ' baz fiyatı ' +
                            money(row.amount) +
                            ' TL' +
                            (row.source ? ' · ' + row.source : ''),
                        })
                      }
                    >
                      Öneriyi firma baz fiyatına uygula
                    </button>
                  </div>
                ) : (
                  <p className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                    Fark önerisi için baz ayda ve sonrasında yayımlanmış endeks ile pozitif bir TL fiyatı gerekir.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
