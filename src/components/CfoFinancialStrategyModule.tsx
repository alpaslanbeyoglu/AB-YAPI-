import React, { useState, useId } from 'react';
import { ProjectParams, CalculationResult, AppTheme } from '../types';
import {
  TrendingUp,
  ShieldAlert,
  Clock,
  Banknote,
  Building2,
  CheckCircle2,
  FileCheck,
  Zap,
  ArrowUpRight,
  ArrowDownRight,
  Scale,
  Calendar,
  Lightbulb,
  Sliders,
} from 'lucide-react';
import {
  buildCfoTimelinePhases,
  calculateLiquidityScore,
  calculateSimulatedMinimumReserve,
  getLiquidityHealthStatus,
} from '../utils/cfoAndReportHelpers';

interface CfoFinancialStrategyModuleProps {
  params: ProjectParams;
  results: CalculationResult;
  theme?: AppTheme;
  grantDelayDays?: number;
  onChangeGrantDelayDays?: (days: number) => void;
  ownerTimelinessPercent?: number;
  onChangeOwnerTimelinessPercent?: (percent: number) => void;
  expandAllForExport?: boolean;
}

export const CfoFinancialStrategyModule: React.FC<CfoFinancialStrategyModuleProps> = ({
  params,
  results,
  theme = 'light',
  grantDelayDays: controlledGrantDelayDays,
  onChangeGrantDelayDays,
  ownerTimelinessPercent: controlledOwnerTimelinessPercent,
  onChangeOwnerTimelinessPercent,
  expandAllForExport = false,
}) => {
  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const delaySliderId = useId();
  const timelinessSliderId = useId();

  // Interactive CFO Simulation States (supports controlled sync with AdminReportTab print/PDF)
  const [internalGrantDelayDays, setInternalGrantDelayDays] = useState<number>(30); // 15, 30, 45, 60
  const [internalOwnerTimelinessPercent, setInternalOwnerTimelinessPercent] = useState<number>(90); // 100, 90, 80, 70, 60
  const [activeTab, setActiveTab] = useState<'timeline' | 'recommendations' | 'simulation'>('timeline');

  const grantDelayDays = controlledGrantDelayDays ?? internalGrantDelayDays;
  const setGrantDelayDays = onChangeGrantDelayDays ?? setInternalGrantDelayDays;
  const ownerTimelinessPercent = controlledOwnerTimelinessPercent ?? internalOwnerTimelinessPercent;
  const setOwnerTimelinessPercent = onChangeOwnerTimelinessPercent ?? setInternalOwnerTimelinessPercent;

  // Key Financial Figures
  const subTotalCost = results.subTotalCost || 0;
  const totalMonths = Math.max(4, results.finalMonths || params.manualMonths || 12);

  // Total Grants & Loans in the Project
  const flats = results.flatResults || [];
  const ownerFlats = flats.filter((f) => !f.isContractorShare);
  const totalGrants = ownerFlats.reduce((sum, f) => sum + (f.usedGrant || 0), 0);
  const totalCredits = ownerFlats.reduce((sum, f) => sum + (f.usedCredit || 0), 0);
  const totalPublicSupport = totalGrants + totalCredits;
  const hasPublicSupport = params.transformationStatus !== 'none' && totalPublicSupport > 0;

  // Financial Health Metrics
  const avgMonthlyExpense = subTotalCost / totalMonths;
  const recommendedWorkingCapitalBuffer = avgMonthlyExpense * 1.5;
  const liquidityScore = calculateLiquidityScore(grantDelayDays, ownerTimelinessPercent, hasPublicSupport);
  const liquidityStatus = getLiquidityHealthStatus(liquidityScore);
  const simulatedMinimumReserve = calculateSimulatedMinimumReserve(
    recommendedWorkingCapitalBuffer,
    ownerTimelinessPercent
  );
  const bridgeFinancingNeed = hasPublicSupport ? totalPublicSupport * (grantDelayDays / 365) : 0;

  const timelinePhases = buildCfoTimelinePhases(params, results, grantDelayDays);

  // Theme surfaces (clean light/gray/dark parity + crisp print output)
  const containerClass = isDark
    ? 'bg-slate-900 border-slate-700 text-slate-100'
    : isGray
    ? 'bg-slate-100 border-slate-300 text-slate-900'
    : 'bg-slate-50 border-slate-200 text-slate-900';

  const surfaceClass = isDark
    ? 'bg-slate-800/80 border-slate-700 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  const dividerClass = isDark ? 'border-slate-700' : 'border-slate-200';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';
  const bodyText = isDark ? 'text-slate-300' : 'text-slate-700';
  const titleText = isDark ? 'text-white' : 'text-slate-900';
  const sectionHeading = isDark ? 'text-indigo-300' : 'text-indigo-800';

  const tabBarBg = isDark
    ? 'bg-slate-800 border-slate-700'
    : isGray
    ? 'bg-slate-200/80 border-slate-300'
    : 'bg-slate-200/70 border-slate-200';

  const inactiveTabClass = isDark
    ? 'text-slate-300 hover:text-white hover:bg-slate-700/70'
    : 'text-slate-700 hover:text-slate-950 hover:bg-white/70';

  const scoreValueColor =
    liquidityStatus.level === 'stable'
      ? isDark
        ? 'text-emerald-400'
        : 'text-emerald-700'
      : liquidityStatus.level === 'caution'
      ? isDark
        ? 'text-amber-400'
        : 'text-amber-700'
      : isDark
      ? 'text-rose-400'
      : 'text-rose-700';

  const scoreTagClass =
    liquidityStatus.level === 'stable'
      ? isDark
        ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
        : 'text-emerald-800 bg-emerald-50 border-emerald-200'
      : liquidityStatus.level === 'caution'
      ? isDark
        ? 'text-amber-300 bg-amber-500/15 border-amber-500/30'
        : 'text-amber-800 bg-amber-50 border-amber-200'
      : isDark
      ? 'text-rose-300 bg-rose-500/15 border-rose-500/30'
      : 'text-rose-800 bg-rose-50 border-rose-200';

  return (
    <div
      className={`rounded-2xl border p-5 sm:p-6 space-y-6 transition-colors print:bg-white print:border-slate-300 print:text-slate-900 ${containerClass}`}
    >
      {/* Module Header */}
      <div
        className={`flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border-b pb-4 ${dividerClass}`}
      >
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-indigo-600 rounded-xl text-white shrink-0">
            <TrendingUp className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className={`text-sm sm:text-base font-bold tracking-tight ${titleText}`}>
              CFO Finansal Strateji ve Nakit Akış Denge Modülü
            </h3>
            <p className={`text-xs mt-0.5 ${mutedText}`}>
              Gelir-gider zamanlaması, hakediş vade analizi ve nakit akış risk dengeleme
            </p>
          </div>
        </div>

        {/* Navigation Tabs inside Module */}
        <div
          role="tablist"
          aria-label="CFO finansal analiz görünümleri"
          className={`flex flex-wrap items-center gap-1 p-1 border rounded-xl text-xs font-semibold print:hidden ${tabBarBg}`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'timeline'}
            onClick={() => setActiveTab('timeline')}
            className={`min-h-9 px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              activeTab === 'timeline' ? 'bg-indigo-600 text-white shadow-xs' : inactiveTabClass
            }`}
          >
            <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Şantiye Takvimi &amp; Nakit Akışı</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'recommendations'}
            onClick={() => setActiveTab('recommendations')}
            className={`min-h-9 px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              activeTab === 'recommendations' ? 'bg-indigo-600 text-white shadow-xs' : inactiveTabClass
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Finans Tavsiyeleri</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'simulation'}
            onClick={() => setActiveTab('simulation')}
            className={`min-h-9 px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              activeTab === 'simulation' ? 'bg-indigo-600 text-white shadow-xs' : inactiveTabClass
            }`}
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Vade &amp; Likidite Simülatörü</span>
          </button>
        </div>
      </div>

      {/* CFO Key Financial KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* KPI 1: Liquidity Health Index */}
        <div className={`p-4 rounded-xl border space-y-1.5 print:bg-white print:border-slate-300 ${surfaceClass}`}>
          <div className={`flex items-center justify-between text-xs font-semibold ${mutedText}`}>
            <span>Likidite Denge Skoru</span>
            <Scale className="w-4 h-4 text-indigo-500" aria-hidden="true" />
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className={`text-2xl font-bold font-mono tabular-nums ${scoreValueColor}`}>
              {liquidityScore}{' '}
              <span className={`text-xs font-normal ${mutedText}`}>/ 100</span>
            </span>
            <span className={`text-[11px] font-semibold border px-2 py-0.5 rounded-md ${scoreTagClass}`}>
              {liquidityStatus.label}
            </span>
          </div>
          <p className={`text-[11px] leading-snug ${mutedText}`}>{liquidityStatus.summary}</p>
        </div>

        {/* KPI 2: Critical Working Capital Buffer */}
        <div className={`p-4 rounded-xl border space-y-1.5 print:bg-white print:border-slate-300 ${surfaceClass}`}>
          <div className={`flex items-center justify-between text-xs font-semibold ${mutedText}`}>
            <span>Önerilen İhtiyat Akçesi</span>
            <Banknote className="w-4 h-4 text-amber-500" aria-hidden="true" />
          </div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums ${
              isDark ? 'text-amber-400' : 'text-amber-700'
            }`}
          >
            {recommendedWorkingCapitalBuffer.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺
          </div>
          <p className={`text-[11px] leading-snug ${mutedText}`}>
            En az 1,5 aylık şantiye işletme gideri rezervi
          </p>
        </div>

        {/* KPI 3: Total Grants & Credits Managed */}
        <div className={`p-4 rounded-xl border space-y-1.5 print:bg-white print:border-slate-300 ${surfaceClass}`}>
          <div className={`flex items-center justify-between text-xs font-semibold ${mutedText}`}>
            <span>Kamu Hibe &amp; Kredi Hakedişi</span>
            <Building2 className="w-4 h-4 text-indigo-500" aria-hidden="true" />
          </div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums ${
              hasPublicSupport
                ? isDark
                  ? 'text-indigo-300'
                  : 'text-indigo-700'
                : mutedText
            }`}
          >
            {hasPublicSupport
              ? `${totalPublicSupport.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺`
              : '0 ₺'}
          </div>
          <p className={`text-[11px] leading-snug ${mutedText}`}>
            {hasPublicSupport
              ? '4 aşamada Bakanlık/Banka hakedişi ile aktarılacak'
              : 'Öz kaynaklı proje · 6306 kamu desteği kapalı'}
          </p>
        </div>

        {/* KPI 4: Public Grant Delay Setting */}
        <div className={`p-4 rounded-xl border space-y-1.5 print:bg-white print:border-slate-300 ${surfaceClass}`}>
          <div className={`flex items-center justify-between text-xs font-semibold ${mutedText}`}>
            <span>Tahmini Hakediş Vadesi</span>
            <Clock className="w-4 h-4 text-slate-500" aria-hidden="true" />
          </div>
          <div className={`text-2xl font-bold font-mono tabular-nums ${hasPublicSupport ? titleText : mutedText}`}>
            {hasPublicSupport ? `~${grantDelayDays} Gün` : 'Uygulanmaz'}
          </div>
          <p className={`text-[11px] leading-snug ${mutedText}`}>
            {hasPublicSupport
              ? 'Vize onayından müteahhit hesabına geçiş süresi'
              : 'Kamu hakediş gecikme riski bulunmuyor'}
          </p>
        </div>
      </div>

      {/* TAB 1: Detailed Timeline & Cash Flow Phase Matrix */}
      <div className={expandAllForExport || activeTab === 'timeline' ? 'space-y-4' : 'hidden print:block space-y-4'}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className={`text-xs font-bold tracking-wide flex items-center gap-2 ${sectionHeading}`}>
              <Calendar className="w-4 h-4" aria-hidden="true" />
              <span>Yapı İlerlemesine Göre Gelir-Gider Zamanlama ve Hakediş Dengesi</span>
            </h4>
            <span className={`text-xs font-mono tabular-nums ${mutedText}`}>
              Toplam Süre: {totalMonths} Ay ({totalMonths * 30} Gün)
            </span>
          </div>

          <div className="space-y-3">
            {timelinePhases.map((phase) => (
              <div
                key={phase.phaseNumber}
                className={`border rounded-xl p-4 sm:p-5 space-y-3 print:bg-white print:border-slate-300 ${surfaceClass}`}
              >
                {/* Phase Header */}
                <div
                  className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b pb-3 ${dividerClass}`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-8 h-8 rounded-lg border font-bold font-mono tabular-nums flex items-center justify-center shrink-0 text-xs ${
                        isDark
                          ? 'bg-indigo-600/20 border-indigo-500/40 text-indigo-300'
                          : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                      }`}
                    >
                      0{phase.phaseNumber}
                    </div>
                    <div>
                      <h5 className={`font-semibold text-sm ${titleText}`}>{phase.phaseName}</h5>
                      <span className={`text-xs font-mono tabular-nums ${mutedText}`}>
                        {phase.monthsLabel}
                      </span>
                    </div>
                  </div>

                  <div className="text-left sm:text-right font-mono tabular-nums">
                    <span className={`text-[11px] block font-sans ${mutedText}`}>
                      Aşama Harcama Bütçesi
                    </span>
                    <span className={`text-xs font-bold ${isDark ? 'text-rose-400' : 'text-rose-700'}`}>
                      ~{phase.estimatedExpense.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺ (%{phase.expenseSharePercent})
                    </span>
                  </div>
                </div>

                {/* Grid: Expenses vs Incomes */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div
                    className={`p-3 rounded-lg border space-y-2 ${
                      isDark
                        ? 'bg-rose-950/20 border-rose-900/40'
                        : 'bg-rose-50/50 border-rose-200/80'
                    }`}
                  >
                    <span
                      className={`text-[11px] font-bold flex items-center gap-1.5 ${
                        isDark ? 'text-rose-300' : 'text-rose-800'
                      }`}
                    >
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Bu Aşamada Çıkacak Giderler &amp; Ödemeler</span>
                    </span>
                    <ul className={`space-y-1 text-xs list-disc list-inside ${bodyText}`}>
                      {phase.expenseItems.map((item, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div
                    className={`p-3 rounded-lg border space-y-2 ${
                      isDark
                        ? 'bg-emerald-950/20 border-emerald-900/40'
                        : 'bg-emerald-50/50 border-emerald-200/80'
                    }`}
                  >
                    <span
                      className={`text-[11px] font-bold flex items-center gap-1.5 ${
                        isDark ? 'text-emerald-300' : 'text-emerald-800'
                      }`}
                    >
                      <ArrowDownRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Bu Aşamada Girecek Tahsilat &amp; Gelirler</span>
                    </span>
                    <ul className={`space-y-1 text-xs list-disc list-inside ${bodyText}`}>
                      {phase.incomeItems.map((item, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* CFO Advice & Public Grant Delay Note */}
                <div
                  className={`p-3 rounded-lg border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs ${
                    isDark
                      ? 'bg-slate-900/60 border-slate-700'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <Lightbulb
                      className={`w-4 h-4 shrink-0 mt-0.5 ${isDark ? 'text-amber-400' : 'text-amber-600'}`}
                      aria-hidden="true"
                    />
                    <div>
                      <span
                        className={`font-semibold text-xs block ${
                          isDark ? 'text-amber-300' : 'text-amber-900'
                        }`}
                      >
                        Finans Sorumlusu Stratejik Tavsiyesi
                      </span>
                      <p className={`text-xs leading-relaxed mt-0.5 ${bodyText}`}>
                        {phase.cfoAdvice}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`shrink-0 text-[11px] font-medium font-mono ${
                      isDark ? 'text-indigo-300' : 'text-indigo-700'
                    }`}
                  >
                    {phase.grantPayoutStatus}
                  </div>
                </div>
              </div>
            ))}
          </div>
      </div>

      {/* TAB 2: Strategic CFO Recommendations */}
      <div className={expandAllForExport || activeTab === 'recommendations' ? 'space-y-4' : 'hidden print:block space-y-4'}>
          <h4 className={`text-xs font-bold tracking-wide flex items-center gap-2 ${sectionHeading}`}>
            <Zap className="w-4 h-4 text-amber-500" aria-hidden="true" />
            <span>Finans Direktörü Nakit &amp; Risk Yönetimi Aksiyon Planı</span>
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className={`p-4 border rounded-xl space-y-2.5 ${surfaceClass}`}>
              <div className={`flex items-center gap-2 font-bold text-xs border-b pb-2 ${dividerClass} ${sectionHeading}`}>
                <Clock className="w-4 h-4" aria-hidden="true" />
                <span>1. Kamu Destekleri &amp; Hakediş Vade Yönetimi</span>
              </div>
              <ul className={`space-y-2 text-xs ${bodyText}`}>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>21-35 Günlük Bürokrasi Tamponu:</strong> Yapı Denetim vizesi onaylandıktan sonra Bakanlık / İl Müdürlüğü / Emlak Konut hakediş ödemeleri ortalama 3-5 hafta sonra hesaba geçer.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Banka Temlik Sözleşmesi:</strong> Kamu hakediş ödemeleri gelene kadar şantiye imalatlarının aksamaması için hakediş temlikli kredi hattı hazır bulundurulmalıdır.
                  </span>
                </li>
              </ul>
            </div>

            <div className={`p-4 border rounded-xl space-y-2.5 ${surfaceClass}`}>
              <div className={`flex items-center gap-2 font-bold text-xs border-b pb-2 ${dividerClass} ${sectionHeading}`}>
                <FileCheck className="w-4 h-4 text-emerald-500" aria-hidden="true" />
                <span>2. Malik Ödemeleri &amp; Taksit Disiplini</span>
              </div>
              <ul className={`space-y-2 text-xs ${bodyText}`}>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Fiziki Vizeye İndeksli Ödeme:</strong> Malik taksitleri doğrudan takvim tarihine değil, şantiye aşamasına (Subasman Vizesi, Kat Betonu vb.) indekslenmelidir.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Gecikme Cezası &amp; Şantiye İhtarı:</strong> Taksitini 15 günden fazla geciktiren maliklere aylık %3 gecikme faizi uygulanacağı sözleşmede netleştirilmelidir.
                  </span>
                </li>
              </ul>
            </div>

            <div className={`p-4 border rounded-xl space-y-2.5 ${surfaceClass}`}>
              <div className={`flex items-center gap-2 font-bold text-xs border-b pb-2 ${dividerClass} ${sectionHeading}`}>
                <Building2 className="w-4 h-4 text-indigo-500" aria-hidden="true" />
                <span>3. Taşeron &amp; Malzeme Satın Alma Stratejisi</span>
              </div>
              <ul className={`space-y-2 text-xs ${bodyText}`}>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Toplu Demir-Beton Peşin Alım İskontosu:</strong> Şantiye başında demir ve hazır beton firmaları ile miktar sabitlemeli anlaşma yapılarak %15&apos;e varan fiyat artış riski azaltılmalıdır.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>30-60 Günlük Tedarikçi Vadeleri:</strong> İnce işçilik (PVC, asansör, mutfak) malzemelerinde peşinat %30, kalan %70 imalat tesliminde ödenmek üzere kademelendirilmelidir.
                  </span>
                </li>
              </ul>
            </div>

            <div className={`p-4 border rounded-xl space-y-2.5 ${surfaceClass}`}>
              <div className={`flex items-center gap-2 font-bold text-xs border-b pb-2 ${dividerClass} ${sectionHeading}`}>
                <ShieldAlert className="w-4 h-4 text-amber-500" aria-hidden="true" />
                <span>4. Çalışma Sermayesi &amp; İskân Kapanış Rezervi</span>
              </div>
              <ul className={`space-y-2 text-xs ${bodyText}`}>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>Kritik Kasa Rezervi:</strong> En az 1,5 aylık şantiye gideri tutarında (
                    <span className="font-mono tabular-nums font-semibold">
                      {recommendedWorkingCapitalBuffer.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺
                    </span>
                    ) acil durum rezervi kasada hazır tutulmalıdır.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong>İskân Harçları ve SGK İlişiksizlik:</strong> Belediye yapı kullanım izni ve SGK asgari işçilik fark primleri için proje sonuna %5&apos;lik iskân rezervi ayrılmalıdır.
                  </span>
                </li>
              </ul>
            </div>
          </div>
      </div>

      {/* TAB 3: Interactive Vade & Likidite Simulator */}
      <div className={expandAllForExport || activeTab === 'simulation' ? 'space-y-4' : 'hidden print:block space-y-4'}>
          <h4 className={`text-xs font-bold tracking-wide flex items-center gap-2 ${sectionHeading}`}>
            <Scale className="w-4 h-4 text-indigo-500" aria-hidden="true" />
            <span>İnteraktif Kamu Hakediş Vadesi ve Tahsilat Simülatörü</span>
          </h4>

          <div className={`p-5 border rounded-xl space-y-6 ${surfaceClass}`}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Slider 1: Public Grant Delay Days */}
              <div className={`space-y-2 ${!hasPublicSupport ? 'opacity-60' : ''}`}>
                <div className="flex justify-between items-center text-xs gap-2">
                  <label htmlFor={delaySliderId} className={`font-semibold ${titleText}`}>
                    Kamu Hakediş Ödeme Vadesi (Gecikme Gün)
                  </label>
                  <span
                    className={`font-mono tabular-nums font-bold ${
                      hasPublicSupport
                        ? isDark
                          ? 'text-indigo-300'
                          : 'text-indigo-700'
                        : mutedText
                    }`}
                  >
                    {hasPublicSupport ? `${grantDelayDays} Gün` : '6306 Yok'}
                  </span>
                </div>
                <input
                  id={delaySliderId}
                  type="range"
                  min={15}
                  max={60}
                  step={15}
                  disabled={!hasPublicSupport}
                  value={grantDelayDays}
                  onChange={(e) => setGrantDelayDays(Number(e.target.value))}
                  className="w-full accent-indigo-600 h-2 rounded-lg cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                />
                {hasPublicSupport ? (
                  <div className={`flex justify-between text-[11px] font-mono tabular-nums ${mutedText}`}>
                    <span>15 Gün (Hızlı)</span>
                    <span>30 Gün (Normal)</span>
                    <span>45 Gün (Bürokratik)</span>
                    <span>60 Gün (Kritik)</span>
                  </div>
                ) : (
                  <p className={`text-[11px] ${mutedText}`}>
                    6306 kamu desteği kapalı olduğundan vade gecikmesi skora ve köprü ihtiyacına etki etmez.
                  </p>
                )}
              </div>

              {/* Slider 2: Owner Payment Timeliness */}
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs gap-2">
                  <label htmlFor={timelinessSliderId} className={`font-semibold ${titleText}`}>
                    Malik Taksit Ödeme Disiplini / Uyum Oranı
                  </label>
                  <span
                    className={`font-mono tabular-nums font-bold ${
                      isDark ? 'text-emerald-400' : 'text-emerald-700'
                    }`}
                  >
                    %{ownerTimelinessPercent} Zamanında
                  </span>
                </div>
                <input
                  id={timelinessSliderId}
                  type="range"
                  min={60}
                  max={100}
                  step={10}
                  value={ownerTimelinessPercent}
                  onChange={(e) => setOwnerTimelinessPercent(Number(e.target.value))}
                  className="w-full accent-emerald-600 h-2 rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
                <div className={`flex justify-between text-[11px] font-mono tabular-nums ${mutedText}`}>
                  <span>%60 (Aksak)</span>
                  <span>%80 (Makul)</span>
                  <span>%100 (Eksiksiz)</span>
                </div>
              </div>
            </div>

            {/* Simulation Result Output Box */}
            <div
              className={`p-4 border rounded-xl space-y-3 ${
                isDark ? 'bg-slate-900 border-slate-700' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className={`text-xs font-bold block ${sectionHeading}`}>
                Simülasyon Sonuç ve Nakit Akış Değerlendirmesi
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                <div className={`p-3 rounded-lg border ${surfaceClass}`}>
                  <span className={`text-[11px] block font-sans ${mutedText}`}>
                    Simüle Edilen Likidite Skoru
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className={`text-lg font-bold ${scoreValueColor}`}>
                      {liquidityScore} / 100
                    </span>
                    <span className={`text-[11px] font-sans font-semibold ${scoreValueColor}`}>
                      {liquidityStatus.label}
                    </span>
                  </div>
                </div>
                <div className={`p-3 rounded-lg border ${surfaceClass}`}>
                  <span className={`text-[11px] block font-sans ${mutedText}`}>
                    Tahmini Vade Köprü İhtiyacı
                  </span>
                  <span
                    className={`text-lg font-bold block mt-1 ${
                      isDark ? 'text-amber-400' : 'text-amber-700'
                    }`}
                  >
                    {bridgeFinancingNeed.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺
                  </span>
                </div>
                <div className={`p-3 rounded-lg border ${surfaceClass}`}>
                  <span className={`text-[11px] block font-sans ${mutedText}`}>
                    Gerekli Minimum İşletme Rezervi
                  </span>
                  <span
                    className={`text-lg font-bold block mt-1 ${
                      isDark ? 'text-indigo-300' : 'text-indigo-700'
                    }`}
                  >
                    {simulatedMinimumReserve.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} ₺
                  </span>
                  <span className={`text-[10px] font-sans block mt-0.5 ${mutedText}`}>
                    Baz rezerv × {(1 + (100 - ownerTimelinessPercent) / 100).toFixed(2)} güvenlik katsayısı
                  </span>
                </div>
              </div>
            </div>
          </div>
      </div>
    </div>
  );
};
