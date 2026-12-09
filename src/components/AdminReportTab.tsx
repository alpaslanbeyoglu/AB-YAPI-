import React, { useState } from 'react';
import { ProjectParams, CalculationResult, AppTheme } from '../types';
import { exportHtmlToPdf, printHtmlContent } from '../utils/pdfExport';
import { PrintAndPdfButtons } from './PrintAndPdfButtons';
import { Logo } from './Logo';
import { useCompanyProfile } from '../context/CompanyProfileContext';
import { CfoFinancialStrategyModule } from './CfoFinancialStrategyModule';
import { getConcreteGradeName } from '../utils/calculatorEngine';
import {
  buildCfoTimelinePhases,
  calculateLiquidityScore,
  calculateSimulatedMinimumReserve,
  escapeHtml,
  formatSafeUsd,
  getLiquidityHealthStatus,
} from '../utils/cfoAndReportHelpers';

interface AdminReportTabProps {
  params: ProjectParams;
  results: CalculationResult;
  theme?: AppTheme;
}

export const AdminReportTab: React.FC<AdminReportTabProps> = ({
  params,
  results,
  theme = 'light',
}) => {
  const { profile } = useCompanyProfile();

  const [cfoGrantDelayDays, setCfoGrantDelayDays] = useState<number>(30);
  const [cfoOwnerTimelinessPercent, setCfoOwnerTimelinessPercent] = useState<number>(90);

  const isDark = theme === 'dark';
  const isGray = theme === 'gray';

  const compName = profile?.companyName || 'AB YAPI';
  const compLegalName = profile?.legalName || compName;
  const compLogo = profile?.logoBase64 || '';
  const currentYear = new Date().getFullYear();
  const safeManualExtraCost = Math.max(0, Number(params.manualEqualExtraCost) || 0);
  const manualExtraCostLabel = params.manualEqualExtraCostLabel?.trim() || 'Ortak Ekstra Malik Gideri';
  const inflationBufferAmount = Math.max(0, Number(results.inflationBufferAmount) || 0);
  const concreteGradeLabel = getConcreteGradeName(params);
  const ownerFlatsForSupport = (results.flatResults || []).filter((f) => !f.isContractorShare);
  const totalPublicSupportTop = ownerFlatsForSupport.reduce(
    (sum, f) => sum + (f.usedGrant || 0) + (f.usedCredit || 0),
    0
  );
  const hasPublicSupport = params.transformationStatus !== 'none' && totalPublicSupportTop > 0;

  const handleExportPdf = async (filteredHtml?: string) => {
    const safeAddr = (params.projectAddress || '')
      .replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ]/g, '_')
      .slice(0, 25);
    const fileName = `${compName.replace(/\s+/g, '_')}_Yonetici_Finans_Raporu_${safeAddr || 'Proje'}_${new Date().toISOString().slice(0, 10)}.pdf`;
    await exportHtmlToPdf(filteredHtml ?? generateAdminReportHtml(), fileName);
  };

  const handlePrint = (filteredHtml?: string) => {
    const html = filteredHtml ?? generateAdminReportHtml();
    printHtmlContent(
      html,
      `${compName}_Yonetici_Finans_Raporu_${params.projectAddress || 'Proje'}`
    );
  };

  const generateAdminReportHtml = () => {
    const safeCompName = escapeHtml(compName);
    const safeLegalName = escapeHtml(compLegalName);
    const safeAddress = escapeHtml(params.projectAddress || 'Adres belirtilmedi');
    const safeCalcAt = escapeHtml(results.calculatedAt || new Date().toLocaleDateString('tr-TR'));
    const safeLogoSrc = compLogo ? escapeHtml(compLogo) : '';

    const cashFlowRowsHtml = results.cashFlowRows
      .map(
        (r) => `
      <tr>
        <td style="padding:8px;border:1px solid #ddd;font-weight:bold;">${escapeHtml(r.name)}</td>
        <td style="padding:8px;border:1px solid #ddd;color:#15803d;font-weight:bold;text-align:right;">${r.income.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</td>
        <td style="padding:8px;border:1px solid #ddd;color:#b91c1c;text-align:right;">${r.expense.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</td>
        <td style="padding:8px;border:1px solid #ddd;font-weight:bold;text-align:right;">${r.periodBalance >= 0 ? '+' : ''}${r.periodBalance.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</td>
        <td style="padding:8px;border:1px solid #ddd;">
          <span style="padding:3px 7px;border-radius:4px;font-weight:bold;background:${r.cumulativeBalance >= 0 ? '#dcfce7;color:#166534;' : '#fee2e2;color:#991b1b;'}">
            ${r.cumulativeBalance.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL (${r.cumulativeBalance >= 0 ? 'Kasa Fazlası' : 'Kasa Açığı'})
          </span>
        </td>
      </tr>`
      )
      .join('');

    const cfoPhases = buildCfoTimelinePhases(params, results, cfoGrantDelayDays);
    const totalPublicSupport = totalPublicSupportTop;
    const totalMonths = Math.max(4, results.finalMonths || params.manualMonths || 12);
    const workingCapitalBuffer = ((results.subTotalCost || 0) / totalMonths) * 1.5;
    const liquidityScore = calculateLiquidityScore(cfoGrantDelayDays, cfoOwnerTimelinessPercent, hasPublicSupport);
    const liquidityStatus = getLiquidityHealthStatus(liquidityScore);
    const minReserve = calculateSimulatedMinimumReserve(workingCapitalBuffer, cfoOwnerTimelinessPercent);
    const bridgeNeed = hasPublicSupport ? totalPublicSupport * (cfoGrantDelayDays / 365) : 0;

    const cfoPhasesHtml = cfoPhases
      .map(
        (p) => `
      <tr>
        <td style="padding:8px;border:1px solid #ddd;"><strong>0${p.phaseNumber}. ${escapeHtml(p.phaseName)}</strong><br><span style="color:#475569;font-size:11px;">${escapeHtml(p.monthsLabel)}</span></td>
        <td style="padding:8px;border:1px solid #ddd;text-align:right;font-weight:bold;white-space:nowrap;">${p.estimatedExpense.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL (%${p.expenseSharePercent})</td>
        <td style="padding:8px;border:1px solid #ddd;">${p.incomeItems.map((i) => escapeHtml(i)).join('<br>')}</td>
        <td style="padding:8px;border:1px solid #ddd;">${escapeHtml(p.cfoAdvice)}</td>
      </tr>`
      )
      .join('');

    return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <title>${safeCompName} - İç Maliyet ve Finans Raporu</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 25px; color: #111; width: 100%; max-width: 100%; margin: 0 auto; line-height: 1.65; font-size: 13px; }
    h2 { color: #b91c1c; text-align: left; }
    h3 { color: #1e3a8a; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 4px; margin-top: 24px; font-size: 13px; text-transform: uppercase; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
    th { background: #334155; color: white; padding: 8px; border: 1px solid #ddd; text-align: left; }
    td { padding: 8px; border: 1px solid #ddd; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .profit-row { background: #fef3c7; font-weight: bold; }
    .total-row { background: #166534; color: white; font-weight: bold; }
    .subtotal-row { background: #f1f5f9; font-weight: bold; }
  </style>
</head>
<body>
  <section data-print-section="header" data-print-label="Firma Anteti ve Rapor Başlığı" data-print-required="true">
    <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #b91c1c;padding-bottom:12px;margin-bottom:16px;">
      <div style="display:flex;align-items:center;gap:12px;">
        ${safeLogoSrc ? `<img src="${safeLogoSrc}" alt="${safeCompName}" style="max-height:50px;max-width:130px;object-fit:contain;" />` : ''}
        <div>
          <h2 style="margin:0;font-size:16px;">${safeCompName} - İÇ MALİYET VE FİNANSAL YÖNETİM RAPORU</h2>
          <p style="margin:2px 0 0 0;font-size:11px;color:#475569;">Rapor Tarihi: ${safeCalcAt} | Proje: ${safeAddress} | Süre: ${totalMonths} Ay</p>
        </div>
      </div>
    </div>
  </section>

  <section data-print-section="summary" data-print-label="Yönetici Özeti">
    <p style="background:#fffbeb;padding:10px 12px;border:1px solid #fde68a;border-radius:6px;">
      <strong>Yönetici Özeti:</strong> Bu rapor şirket içi gizli finansal tablodur. Net inşaat maliyeti, genel hakediş ve aşama bazlı kasa nakit dengesi aşağıda sunulmuştur.
    </p>
  </section>

  <section data-print-section="financial_kpis" data-print-label="1. Proje Finansal Göstergeleri">
    <h3>1. PROJE FİNANSAL GÖSTERGELERİ</h3>
    <table>
      <tr><th>Kalem</th><th class="num">TL Değeri</th><th class="num">USD Değeri ($)</th></tr>
      <tr><td>Net İnşaat Maliyeti</td><td class="num"><strong>${results.subTotalCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</strong></td><td class="num">${formatSafeUsd(results.subTotalCost, params.usdRate)}</td></tr>
      <tr><td>Net Birim m² Maliyeti</td><td class="num"><strong>${results.netCostPerSqM.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL/m²</strong></td><td class="num">${params.usdRate > 0 ? `$${results.netUsdPerSqM.toLocaleString('en-US', { maximumFractionDigits: 0 })}/m²` : '—'}</td></tr>
      <tr class="profit-row"><td>Müteahhitlik Kâr / Hizmet Payı</td><td class="num"><strong>${results.profitAmount.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</strong></td><td class="num">${formatSafeUsd(results.profitAmount, params.usdRate)}</td></tr>
      ${safeManualExtraCost > 0 ? `<tr><td>${escapeHtml(manualExtraCostLabel)} (Kârsız · Maliklere Eşit Dağıtılır)</td><td class="num"><strong>${safeManualExtraCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</strong></td><td class="num">${formatSafeUsd(safeManualExtraCost, params.usdRate)}</td></tr>` : ''}
      <tr class="total-row"><td>Genel Hakediş / Satış Değeri</td><td class="num"><strong>${results.grandTotal.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</strong></td><td class="num">${formatSafeUsd(results.grandTotal, params.usdRate)}</td></tr>
    </table>
  </section>

  <section data-print-section="manufacturing_costs" data-print-label="2. Detaylı İmalat Grubu Harcamaları">
    <h3>2. DETAYLI İMALAT GRUBU HARCAMALARI</h3>
    <table>
      <tr><th>İmalat Grubu</th><th>Kalem İçeriği</th><th class="num">Tutar (TL)</th><th class="num">Tutar (USD)</th></tr>
      <tr><td>Resmi İşlemler &amp; Projelendirme</td><td>Noter, YAMBİS, Harçlar, Ruhsat Projeleri</td><td class="num">${results.officialCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</td><td class="num">${formatSafeUsd(results.officialCost, params.usdRate)}</td></tr>
      <tr><td>SGK, Sigorta &amp; Satış/Pazarlama</td><td>Asgari İşçilik SGK, All-Risk &amp; Ofis</td><td class="num">${results.sgkSalesCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</td><td class="num">${formatSafeUsd(results.sgkSalesCost, params.usdRate)}</td></tr>
      <tr><td>Kaba İnşaat İmalatları</td><td>${escapeHtml(concreteGradeLabel)}, Demir Donatı, Hafriyat &amp; İşçilik</td><td class="num">${results.kabaTotalCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</td><td class="num">${formatSafeUsd(results.kabaTotalCost, params.usdRate)}</td></tr>
      <tr><td>Tesisat &amp; Ortak Sistemler</td><td>Asansör, Akıllı Ev, Diafon, Mekanik Tesisat</td><td class="num">${results.systemsCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</td><td class="num">${formatSafeUsd(results.systemsCost, params.usdRate)}</td></tr>
      <tr><td>İnce İşçilik &amp; Kaplamalar</td><td>PVC, Seramik, Mutfak, Parke, Şap, Boya</td><td class="num">${results.finishingTotalCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</td><td class="num">${formatSafeUsd(results.finishingTotalCost, params.usdRate)}</td></tr>
      ${inflationBufferAmount > 0 ? `<tr><td>Enflasyon &amp; Fiyat İstikrar Risk Payı</td><td>Yapım süresi maliyet artış sigorta rezervi (%${params.inflationBufferRate ?? 15})</td><td class="num">${inflationBufferAmount.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</td><td class="num">${formatSafeUsd(inflationBufferAmount, params.usdRate)}</td></tr>` : ''}
      <tr class="subtotal-row"><td colspan="2">TOPLAM NET İNŞAAT MALİYETİ (KÂRSIZ)</td><td class="num">${results.subTotalCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</td><td class="num">${formatSafeUsd(results.subTotalCost, params.usdRate)}</td></tr>
    </table>
  </section>

  <section data-print-section="security_measures" data-print-label="3. Ödeme ve Finansal Güvenlik Önlemleri">
    <h3>3. ÖDEME VE FİNANSAL GÜVENLİK ÖNLEMLERİ</h3>
    <table>
      <tr><th>Önlem Kalemi</th><th>Detay ve Uygulama</th></tr>
      ${hasPublicSupport ? '<tr><td>Hibe/Kredi Gecikme Garantisi</td><td>Kamu ödemelerindeki gecikmelerde malikler öz kaynak ikamesi sağlamakla yükümlüdür (Sözleşme Finansal Güvence Hükümleri).</td></tr>' : ''}
      <tr><td>Hakediş Odaklı Yapım</td><td>İmalat bedelleri yapı denetim vizelerine göre serbest bırakılarak finansal risk minimize edilmiştir.</td></tr>
      <tr><td>Maliyet Artış Koruması</td><td>Olağanüstü maliyet artışlarında (%20+) taraflar revizyon için bir araya gelme taahhüdü verir (Sözleşme Fiyat Artışı ve Revizyon Esasları).</td></tr>
    </table>
  </section>

  <section data-print-section="cash_flow" data-print-label="4. Şantiye Aşama Bazlı Nakit Akış Dengesi">
    <h3>4. ŞANTİYE AŞAMA BAZLI KASA VE NAKİT AKIŞ DENGESİ</h3>
    <table>
      <tr>
        <th>Şantiye Aşaması</th>
        <th class="num">Giren Tahsilat (Gelir)</th>
        <th class="num">Ödenen İmalat Gideri</th>
        <th class="num">Aşama Net Akışı</th>
        <th>Kümülatif Kasa Durumu</th>
      </tr>
      ${cashFlowRowsHtml}
    </table>
  </section>

  <section data-print-section="cfo_strategy" data-print-label="5. CFO Finansal Strateji ve Likidite Özeti">
    <h3>5. CFO FİNANSAL STRATEJİ, TAKVİM VE LİKİDİTE ÖZETİ</h3>
    <table>
      <tr><th>Likidite Skoru</th><th>Önerilen İhtiyat Akçesi</th><th>Kamu Hibe &amp; Kredi</th><th>Köprü İhtiyacı</th><th>Minimum İşletme Rezervi</th></tr>
      <tr>
        <td><strong>${liquidityScore} / 100</strong> (${escapeHtml(liquidityStatus.label)})</td>
        <td class="num"><strong>${workingCapitalBuffer.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</strong></td>
        <td class="num">${hasPublicSupport ? `${totalPublicSupport.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL (~${cfoGrantDelayDays} Gün)` : 'Öz Kaynak (0 TL)'}</td>
        <td class="num">${bridgeNeed.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</td>
        <td class="num"><strong>${minReserve.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL</strong> (Malik Uyumu %${cfoOwnerTimelinessPercent})</td>
      </tr>
    </table>
    <table>
      <tr><th>Şantiye Aşaması &amp; Süre</th><th class="num">Aşama Bütçesi</th><th>Planlanan Tahsilatlar</th><th>CFO Stratejik Aksiyon Önerisi</th></tr>
      ${cfoPhasesHtml}
    </table>
  </section>

  <section data-print-section="signatures" data-print-label="Onay ve İmza Bloğu">
    <table style="width: 100%; margin-top: 36px; border-collapse: collapse;">
      <tr>
        <td style="width: 50%; text-align: center; vertical-align: top;">
          <strong>PROJE MÜDÜRÜ / HESAPLAYAN</strong><br><br><br><br>
          ${safeLegalName}
        </td>
        <td style="width: 50%; text-align: center; vertical-align: top;">
          <strong>GENEL MÜDÜR ONAYI</strong><br><br><br><br>
          .... / .... / ${currentYear}
        </td>
      </tr>
    </table>
  </section>
</body>
</html>`;
  };

  const actionBarBg = isDark
    ? 'bg-slate-900 border-slate-700 text-slate-100'
    : isGray
    ? 'bg-slate-100 border-slate-300 text-slate-900'
    : 'bg-white border-slate-200 text-slate-900';

  const actionSubtext = isDark ? 'text-slate-400' : 'text-slate-500';
  const actionHeading = isDark ? 'text-rose-400' : 'text-rose-700';

  return (
    <div className="space-y-6">
      {/* Action Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl border shadow-xs print:hidden ${actionBarBg}`}
      >
        <div>
          <h3 className={`font-semibold text-sm ${actionHeading}`}>
            Müteahhit Özel Çıktısı · Şirket İçi / Gizli
          </h3>
          <p className={`text-xs mt-0.5 ${actionSubtext}`}>
            Net maliyet, kâr marjı, harcama kalemleri ve şantiye kasası nakit akış tablosu
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <PrintAndPdfButtons
            onExportPdf={handleExportPdf}
            onPrint={handlePrint}
            getHtmlContent={generateAdminReportHtml}
            documentTitle="Müteahhit Özel / Finans Raporu"
            theme={theme}
          />
        </div>
      </div>

      {/* Admin Document Content — crisp paper-white surface so on-screen reading stays sharp in all themes */}
      <div
        className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 shadow-xs text-xs leading-relaxed text-slate-700 print:bg-white print:border-none print:shadow-none print:p-0 print:text-black"
      >
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-slate-200 pb-5 mb-6 print:border-rose-700">
          <div className="flex items-center gap-3">
            <Logo size="lg" variant="full" theme="light" />
          </div>
          <div className="text-center sm:text-right">
            <h2 className="text-base sm:text-lg font-bold text-rose-700 uppercase tracking-wide">
              {compName} - İÇ MALİYET VE FİNANSAL YÖNETİM RAPORU
            </h2>
            <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
              Rapor Tarihi: {results.calculatedAt} · Proje: {params.projectAddress || 'Adres belirtilmedi'}
            </p>
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl mb-6 text-xs text-amber-950">
          <strong className="font-semibold">Yönetici Özeti:</strong> Bu rapor müşteri teklifinden farklı olarak net inşaat maliyeti, hedeflenen müteahhitlik kârı, tüm alt imalat kalemlerinin maliyet dağılımı ve şantiye aşamalarındaki kasa durumunu içerir.
        </div>

        <div className="space-y-6">
          {/* Section 1 */}
          <div>
            <h3 className="font-semibold text-indigo-800 border-b border-slate-200 pb-2 text-xs uppercase mb-3">
              1. Proje Finansal Veri ve Maliyet Kartları
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-800">
                  <tr>
                    <th className="p-3 border-b border-slate-200 font-semibold">Metrik / Gösterge</th>
                    <th className="p-3 border-b border-slate-200 font-semibold text-right">TL Değeri</th>
                    <th className="p-3 border-b border-slate-200 font-semibold text-right">USD Değeri ($)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr className="hover:bg-slate-50">
                    <td className="p-3 text-slate-700 font-medium">Net İnşaat Maliyeti (Kârsız)</td>
                    <td className="p-3 text-right font-semibold text-slate-900 font-mono tabular-nums">
                      {results.subTotalCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                    </td>
                    <td className="p-3 text-right text-slate-600 font-mono tabular-nums">
                      {formatSafeUsd(results.subTotalCost, params.usdRate)}
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="p-3 text-slate-700 font-medium">Net Birim m² Maliyeti</td>
                    <td className="p-3 text-right font-semibold text-slate-900 font-mono tabular-nums">
                      {results.netCostPerSqM.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL/m²
                    </td>
                    <td className="p-3 text-right text-slate-600 font-mono tabular-nums">
                      {params.usdRate > 0
                        ? `$${results.netUsdPerSqM.toLocaleString('en-US', { maximumFractionDigits: 0 })}/m²`
                        : '—'}
                    </td>
                  </tr>
                  <tr className="bg-amber-50 hover:bg-amber-100/50 font-semibold text-amber-900">
                    <td className="p-3">Müteahhitlik Kâr / Hizmet Payı</td>
                    <td className="p-3 text-right font-mono tabular-nums">
                      {results.profitAmount.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                    </td>
                    <td className="p-3 text-right font-mono tabular-nums">
                      {formatSafeUsd(results.profitAmount, params.usdRate)}
                    </td>
                  </tr>
                  {safeManualExtraCost > 0 && (
                    <tr className="bg-rose-50/70 hover:bg-rose-100/50 font-medium text-rose-900">
                      <td className="p-3">
                        {manualExtraCostLabel}{' '}
                        <span className="text-[11px] font-normal text-rose-700">
                          (Kârsız · Maliklere Eşit Dağıtılır)
                        </span>
                      </td>
                      <td className="p-3 text-right font-mono tabular-nums font-semibold">
                        {safeManualExtraCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                      </td>
                      <td className="p-3 text-right font-mono tabular-nums">
                        {formatSafeUsd(safeManualExtraCost, params.usdRate)}
                      </td>
                    </tr>
                  )}
                  <tr className="bg-emerald-50 hover:bg-emerald-100/50 text-emerald-800 font-bold">
                    <td className="p-3">Genel Proje Hakediş / Satış Değeri</td>
                    <td className="p-3 text-right font-mono tabular-nums">
                      {results.grandTotal.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                    </td>
                    <td className="p-3 text-right font-mono tabular-nums">
                      {formatSafeUsd(results.grandTotal, params.usdRate)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 2 */}
          <div>
            <h3 className="font-semibold text-indigo-800 border-b border-slate-200 pb-2 text-xs uppercase mb-3">
              2. Detaylı İmalat ve Harcama Kalemleri Dökümü
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-800">
                  <tr>
                    <th className="p-3 border-b border-slate-200 font-semibold">İmalat Grubu</th>
                    <th className="p-3 border-b border-slate-200 font-semibold">Açıklama / Kalem İçeriği</th>
                    <th className="p-3 border-b border-slate-200 font-semibold text-right">Maliyet (TL)</th>
                    <th className="p-3 border-b border-slate-200 font-semibold text-right">Maliyet (USD)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr className="hover:bg-slate-50">
                    <td className="p-3 text-slate-900 font-medium">Resmi İşlemler &amp; Projelendirme</td>
                    <td className="p-3 text-slate-600">Noter, YAMBİS, Ruhsat Projeleri &amp; Harçlar</td>
                    <td className="p-3 text-right text-slate-800 font-mono tabular-nums">
                      {results.officialCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                    </td>
                    <td className="p-3 text-right text-slate-600 font-mono tabular-nums">
                      {formatSafeUsd(results.officialCost, params.usdRate)}
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="p-3 text-slate-900 font-medium">SGK, All-Risk &amp; Pazarlama</td>
                    <td className="p-3 text-slate-600">Asgari İşçilik SGK, Sigorta &amp; Satış/Pazarlama</td>
                    <td className="p-3 text-right text-slate-800 font-mono tabular-nums">
                      {results.sgkSalesCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                    </td>
                    <td className="p-3 text-right text-slate-600 font-mono tabular-nums">
                      {formatSafeUsd(results.sgkSalesCost, params.usdRate)}
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="p-3 text-slate-900 font-medium">Kaba İnşaat İmalatı</td>
                    <td className="p-3 text-slate-600">{concreteGradeLabel}, Demir, Hafriyat &amp; İşçilik</td>
                    <td className="p-3 text-right text-slate-800 font-mono tabular-nums">
                      {results.kabaTotalCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                    </td>
                    <td className="p-3 text-right text-slate-600 font-mono tabular-nums">
                      {formatSafeUsd(results.kabaTotalCost, params.usdRate)}
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="p-3 text-slate-900 font-medium">Ortak Tesisat &amp; Donanım</td>
                    <td className="p-3 text-slate-600">Asansör, Akıllı Ev, Diafon, Gaz Tesisatı</td>
                    <td className="p-3 text-right text-slate-800 font-mono tabular-nums">
                      {results.systemsCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                    </td>
                    <td className="p-3 text-right text-slate-600 font-mono tabular-nums">
                      {formatSafeUsd(results.systemsCost, params.usdRate)}
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="p-3 text-slate-900 font-medium">İnce İşçilik &amp; Kaplamalar</td>
                    <td className="p-3 text-slate-600">PVC, Seramik, Mutfak, Kapı, Şap, Sıva, Boya</td>
                    <td className="p-3 text-right text-slate-800 font-mono tabular-nums">
                      {results.finishingTotalCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                    </td>
                    <td className="p-3 text-right text-slate-600 font-mono tabular-nums">
                      {formatSafeUsd(results.finishingTotalCost, params.usdRate)}
                    </td>
                  </tr>
                  {inflationBufferAmount > 0 && (
                    <tr className="bg-amber-50/60 hover:bg-amber-100/40">
                      <td className="p-3 text-amber-950 font-medium">Enflasyon &amp; Fiyat İstikrar Risk Payı</td>
                      <td className="p-3 text-amber-800">
                        Yapım süresi maliyet artış sigorta rezervi (%{params.inflationBufferRate ?? 15})
                      </td>
                      <td className="p-3 text-right text-amber-950 font-semibold font-mono tabular-nums">
                        {inflationBufferAmount.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                      </td>
                      <td className="p-3 text-right text-amber-800 font-mono tabular-nums">
                        {formatSafeUsd(inflationBufferAmount, params.usdRate)}
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
                  <tr>
                    <td colSpan={2} className="p-3 uppercase tracking-wide text-[11px]">
                      Toplam Net İnşaat Maliyeti (Kârsız)
                    </td>
                    <td className="p-3 text-right font-mono tabular-nums">
                      {results.subTotalCost.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                    </td>
                    <td className="p-3 text-right font-mono tabular-nums text-slate-700">
                      {formatSafeUsd(results.subTotalCost, params.usdRate)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Section 3: Financial Security */}
          <div>
            <h3 className="font-semibold text-amber-800 border-b border-slate-200 pb-2 text-xs uppercase mb-3">
              3. Ödeme ve Finansal Güvenlik Önlemleri
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-amber-50 text-amber-950">
                  <tr>
                    <th className="p-3 border-b border-slate-200 font-semibold">Önlem Kalemi</th>
                    <th className="p-3 border-b border-slate-200 font-semibold">Detay ve Uygulama</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {hasPublicSupport && (
                    <tr className="hover:bg-slate-50">
                      <td className="p-3 font-semibold text-slate-900">Hibe/Kredi Gecikme Garantisi</td>
                      <td className="p-3 text-slate-700">
                        Kamu ödemelerindeki gecikmelerde malikler öz kaynak ikamesi sağlamakla yükümlüdür (Sözleşme Finansal Güvence Hükümleri).
                      </td>
                    </tr>
                  )}
                  <tr className="hover:bg-slate-50">
                    <td className="p-3 font-semibold text-slate-900">Hakediş Odaklı Yapım</td>
                    <td className="p-3 text-slate-700">
                      İmalat bedelleri yapı denetim vizelerine göre serbest bırakılarak finansal risk minimize edilmiştir.
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="p-3 font-semibold text-slate-900">Maliyet Artış Koruması</td>
                    <td className="p-3 text-slate-700">
                      Olağanüstü maliyet artışlarında (%20+) taraflar revizyon için bir araya gelme taahhüdü verir (Sözleşme Fiyat Artışı ve Revizyon Esasları).
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 4 */}
          <div>
            <h3 className="font-semibold text-indigo-800 border-b border-slate-200 pb-2 text-xs uppercase mb-3">
              4. Aşama Bazlı Kasa ve Nakit Akış Performansı
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-800">
                  <tr>
                    <th className="p-3 border-b border-slate-200 font-semibold">Şantiye Aşaması</th>
                    <th className="p-3 border-b border-slate-200 font-semibold text-right">Giren Tahsilat (Gelir)</th>
                    <th className="p-3 border-b border-slate-200 font-semibold text-right">Ödenen Gider</th>
                    <th className="p-3 border-b border-slate-200 font-semibold text-right">Aşama Net Akışı</th>
                    <th className="p-3 border-b border-slate-200 font-semibold">Kümülatif Kasa Durumu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {results.cashFlowRows.map((row) => (
                    <tr key={row.stageNumber} className="hover:bg-slate-50">
                      <td className="p-3 font-semibold text-slate-900">{row.name}</td>
                      <td className="p-3 text-right text-emerald-700 font-semibold font-mono tabular-nums">
                        {row.income.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                      </td>
                      <td className="p-3 text-right text-rose-700 font-mono tabular-nums">
                        {row.expense.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                      </td>
                      <td className="p-3 text-right font-semibold text-slate-800 font-mono tabular-nums">
                        {row.periodBalance >= 0 ? '+' : ''}
                        {row.periodBalance.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL
                      </td>
                      <td className="p-3 font-mono tabular-nums">
                        <span
                          className={`font-semibold ${
                            row.cumulativeBalance >= 0 ? 'text-emerald-800' : 'text-rose-800'
                          }`}
                        >
                          {row.cumulativeBalance.toLocaleString('tr-TR', { maximumFractionDigits: 0 })} TL ·{' '}
                          {row.cumulativeBalance >= 0 ? 'Kasa Fazlası' : 'Kasa Açığı'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 5: CFO Financial Strategy & Cash Flow Balance Module (light surface inside A4 document) */}
          <div className="pt-2">
            <CfoFinancialStrategyModule
              params={params}
              results={results}
              theme="light"
              grantDelayDays={cfoGrantDelayDays}
              onChangeGrantDelayDays={setCfoGrantDelayDays}
              ownerTimelinessPercent={cfoOwnerTimelinessPercent}
              onChangeOwnerTimelinessPercent={setCfoOwnerTimelinessPercent}
            />
          </div>

          {/* Signatures */}
          <div className="flex justify-between pt-10 px-6 text-xs text-slate-700">
            <div className="text-center">
              <p className="font-semibold mb-14 text-slate-900">PROJE MÜDÜRÜ / HESAPLAYAN</p>
              <p className="text-slate-600">{compLegalName}</p>
            </div>
            <div className="text-center">
              <p className="font-semibold mb-14 text-slate-900">GENEL MÜDÜR ONAYI</p>
              <p className="text-slate-500 font-mono tabular-nums">.... / .... / {currentYear}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
