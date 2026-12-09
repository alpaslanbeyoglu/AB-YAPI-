import {
  ProjectParams,
  CalculationResult,
  CompanyProfile,
  CustomerOfferPayload,
} from '../types';
import {
  buildCustomerOfferPayload,
  escapeHtml,
  escapeCssString,
} from './customerOfferBoundary';

/**
 * Müşteriye sunulacak resmî teklif HTML belgesini YALNIZCA güvenli CustomerOfferPayload
 * veri sınırı üzerinden üretir. İç maliyet, kâr, enflasyon tamponu ve şirket içi notlar
 * bu katmana yapısal olarak erişemez.
 */
export function generateOfferHtmlFromPayload(payload: CustomerOfferPayload): string {
  const extendedPayload = payload as CustomerOfferPayload & {
    projectBrands?: { show: boolean; text: string };
    offerCostCoverage?: Array<{ id: string; label: string; mode: 'included' | 'excluded' }>;
  };
  const {
    branding,
    identity,
    project,
    sharing,
    pricing,
    presentation,
    innovativeOptions,
    dualOffer,
    publicNotes,
    additionalClauses,
    commitments,
    attachments,
  } = payload;

  const warrantyStructureYears = commitments?.warrantyStructureYears ?? 20;
  const warrantyFinishYears = commitments?.warrantyFinishYears ?? 5;
  const warrantyMechanicalYears = commitments?.warrantyMechanicalYears ?? 2;
  const delayPenaltyText =
    commitments?.delayPenaltyText ||
    'Süresi aşılırsa gecikilen her ay için hak sahiplerine emsal kira bedeli tutarında gecikme tazminatı nakden ödenir.';

  const vis = branding.visibility;
  const e = escapeHtml;
  const compNameEsc = e(branding.companyName);
  const compLegalEsc = e(branding.legalName);
  const compSloganEsc = e(branding.slogan);
  const compTaglineEsc = e(branding.tagline);
  const compAddrEsc = e(branding.address);
  const compPhoneEsc = e(branding.phone);
  const compEmailEsc = e(branding.email);
  const compWebEsc = e(branding.website);
  const compTaxEsc = e(branding.taxInfo);
  const compBankEsc = e(branding.bankName);
  const compIbanEsc = e(branding.iban);
  const compAuthEsc = e(branding.authorizedPerson);
  const compAuthTitleEsc = e(branding.authorizedTitle);
  const compAuthChamberEsc = e(branding.authorizedChamberNo);
  const compAuth2Esc = e(branding.authorizedPerson2);
  const compAuthTitle2Esc = e(branding.authorizedTitle2);
  const compAuthChamber2Esc = e(branding.authorizedChamberNo2);
  const compLogoEsc = e(branding.logoBase64);
  const compStampEsc = e(branding.stampBase64);

  const isDualOffer = presentation.mode === 'dual' && dualOffer !== null;
  const includedInnovativeOptions = innovativeOptions.filter((opt) => opt.included);
  const isContractorShareModel = project.isContractorShareModel;
  const projectBrands = extendedPayload.projectBrands;
  const offerCostCoverage = extendedPayload.offerCostCoverage || [];

  let introPageHtml = '';
  if (presentation.showIntroPresentation) {
    introPageHtml = `
  <!-- SUNUM VE GİRİŞ SAYFASI -->
  <div data-print-section="intro_page" data-print-label="Sunum ve Önsöz Sayfası" data-page-break-after="true" data-has-own-header="true" style="page-break-after: always; break-after: page; padding: 20px; border: 1px solid #e2e8f0; border-radius: 16px; margin-bottom: 0; background: #faf5ff; display: flex; flex-direction: column; justify-content: space-between; min-height: 244mm; box-sizing: border-box;">
    <div>
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #6b21a8; padding-bottom:15px; margin-bottom:25px;">
        <div style="display:flex; align-items:center; gap:12px;">
          ${vis.showLogo && compLogoEsc ? `<img src="${compLogoEsc}" alt="${compNameEsc}" style="max-height:50px; max-width:130px; object-fit:contain;" />` : ''}
          <div>
            <span style="font-size:16px; font-weight:900; color:#6b21a8; letter-spacing:-0.2px; font-family:sans-serif;">${compNameEsc}</span>
            <div style="font-size:9px; color:#5b21b6; font-weight:bold; text-transform:uppercase; letter-spacing:0.5px; font-family:sans-serif; margin-top:2px;">PROJE ÖNSÖZÜ VE DEĞER SUNUMU</div>
          </div>
        </div>
        <span style="font-size:9.5px; font-weight:bold; padding:4px 10px; background:#f3e8ff; border:1px solid #d8b4fe; color:#6b21a8; border-radius:20px; font-family:sans-serif;">Özel Sunum</span>
      </div>

      <div style="text-align:center; padding:30px 20px; margin-bottom:25px; background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); border-radius:16px; color:#ffffff; box-shadow:0 4px 12px rgba(124, 58, 237, 0.15);">
        <div style="font-size:22px; font-weight:bold; letter-spacing:-0.5px; margin-bottom:8px; font-family:sans-serif;">Geleceği Güvenle İnşa Ediyoruz</div>
        <div style="font-size:11.5px; opacity:0.9; max-width:500px; margin:0 auto; line-height:1.5; font-family:sans-serif;">${e(project.projectAddress)} Kentsel Dönüşüm ve Yaşam Projesi Değer Teklifi</div>
      </div>

      <div style="background:#ffffff; border:1px solid #ddd6fe; padding:20px; border-radius:16px; box-shadow:0 2px 8px rgba(0,0,0,0.02); margin-bottom:20px;">
        <h2 style="font-size:13px; font-weight:bold; color:#4c1d95; margin-top:0; margin-bottom:10px; border-bottom:1px solid #f3e8ff; padding-bottom:6px; text-transform:uppercase; font-family:sans-serif;">Neleri, Neden ve Nasıl Yapıyoruz?</h2>
        <p style="font-size:10.5px; color:#334155; line-height:1.6; margin:0; text-align:justify; white-space:pre-wrap; font-family:sans-serif;">${e(presentation.introText)}</p>
      </div>

      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
        <div style="background:#ffffff; border:1px solid #e2e8f0; padding:12px; border-radius:12px; box-shadow:0 1px 3px rgba(0,0,0,0.01);">
          <strong style="color:#6b21a8; font-size:11px; display:block; margin-bottom:4px; font-family:sans-serif;">🛡️ Deprem Güvenliği Odaklılık</strong>
          <span style="font-size:9.5px; color:#475569; line-height:1.4; display:block; font-family:sans-serif;">Taşıyıcı sistem ve malzeme sınıfları, onaylı statik proje, zemin verileri ve yürürlükteki mevzuata göre belirlenir.</span>
        </div>
        <div style="background:#ffffff; border:1px solid #e2e8f0; padding:12px; border-radius:12px; box-shadow:0 1px 3px rgba(0,0,0,0.01);">
          <strong style="color:#6b21a8; font-size:11px; display:block; margin-bottom:4px; font-family:sans-serif;">🌱 Sürdürülebilirlik & Enerji Verimliliği</strong>
          <span style="font-size:9.5px; color:#475569; line-height:1.4; display:block; font-family:sans-serif;">Yalıtım, mekanik sistemler ve konfor özellikleri, teklif kapsamında açıkça belirtilen tercihlere göre uygulanır.</span>
        </div>
      </div>
    </div>

    <div style="display:flex; justify-content:space-between; font-size:9px; color:#94a3b8; border-top:1px solid #f1f5f9; padding-top:12px; margin-top:20px; font-family:sans-serif;">
      <span>${compLegalEsc}</span>
      <span>Sayfa I</span>
    </div>
  </div>
    `;
  }

  let historyPageHtml = '';
  if (presentation.showCompanyHistory) {
    const projectList = presentation.completedProjects
      .map(
        (p) => `
      <div style="font-size:8px; color:#334155; background:#f8fafc; border:1px solid #e2e8f0; padding:4px 7px; border-radius:6px; font-family:sans-serif; box-sizing:border-box; display:flex; align-items:center; gap:5px; overflow:hidden;">
        <span style="color:#6b21a8; font-weight:bold; font-size:9px; flex-shrink:0;">📍</span>
        <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:500;">${e(p)}</span>
      </div>
    `
      )
      .join('');

    historyPageHtml = `
  <!-- FİRMA GEÇMİŞİ VE KURUMSAL PROFİL SAYFASI -->
  <div data-print-section="company_history" data-print-label="Kurumsal Profil ve Referanslar" data-page-break-after="true" data-has-own-header="true" style="page-break-after: always; break-after: page; padding: 18px; border: 1px solid #e2e8f0; border-radius: 16px; margin-bottom: 0; background: #ffffff; display: flex; flex-direction: column; justify-content: space-between; min-height: 244mm; box-sizing: border-box;">
    <div>
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #6b21a8; padding-bottom:12px; margin-bottom:16px;">
        <div style="display:flex; align-items:center; gap:12px;">
          ${vis.showLogo && compLogoEsc ? `<img src="${compLogoEsc}" alt="${compNameEsc}" style="max-height:46px; max-width:130px; object-fit:contain;" />` : ''}
          <div>
            <span style="font-size:15px; font-weight:900; color:#6b21a8; letter-spacing:-0.2px; font-family:sans-serif;">${compNameEsc}</span>
            <div style="font-size:8.5px; color:#5b21b6; font-weight:bold; text-transform:uppercase; letter-spacing:0.5px; font-family:sans-serif; margin-top:2px;">KURUMSAL ŞİRKET PROFİLİ & GEÇMİŞİ</div>
          </div>
        </div>
        <span style="font-size:9px; font-weight:bold; padding:4px 10px; background:#f3e8ff; border:1px solid #d8b4fe; color:#6b21a8; border-radius:20px; font-family:sans-serif;">Kurumsal Profil</span>
      </div>

      <div style="display:grid; grid-template-columns: 1.15fr 0.85fr; gap:14px; margin-bottom:14px; box-sizing: border-box;">
        <div style="background:#faf5ff; border:1px solid #e9d5ff; padding:14px; border-radius:12px;">
          <h3 style="font-size:11px; font-weight:bold; color:#5b21b6; margin-top:0; margin-bottom:6px; text-transform:uppercase; border-bottom:1px solid #d8b4fe; padding-bottom:4px; font-family:sans-serif;">🏢 Biz Kimiz? Şirket Tarihçemiz</h3>
          <p style="font-size:9.5px; color:#334155; line-height:1.5; margin:0; text-align:justify; white-space:pre-wrap; font-family:sans-serif;">${e(presentation.companyHistoryText)}</p>
        </div>

        <div style="display:flex; flex-direction:column; gap:8px; justify-content:space-between;">
          <div style="background:#ffffff; border:1px solid #e2e8f0; border-left:4px solid #6b21a8; padding:10px 12px; border-radius:10px;">
            <h3 style="font-size:10.5px; font-weight:bold; color:#5b21b6; margin-top:0; margin-bottom:4px; text-transform:uppercase; font-family:sans-serif;">🎯 Misyonumuz</h3>
            <p style="font-size:9px; color:#475569; line-height:1.45; margin:0; text-align:justify; white-space:pre-wrap; font-family:sans-serif;">${e(presentation.companyMission)}</p>
          </div>

          <div style="background:#ffffff; border:1px solid #e2e8f0; border-left:4px solid #4f46e5; padding:10px 12px; border-radius:10px;">
            <h3 style="font-size:10.5px; font-weight:bold; color:#4f46e5; margin-top:0; margin-bottom:4px; text-transform:uppercase; font-family:sans-serif;">🚀 Vizyonumuz</h3>
            <p style="font-size:9px; color:#475569; line-height:1.45; margin:0; text-align:justify; white-space:pre-wrap; font-family:sans-serif;">${e(presentation.companyVision)}</p>
          </div>

          <div style="background:linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%); border:1px solid #cbd5e1; padding:8px 10px; border-radius:10px; display:flex; align-items:center; gap:8px;">
            <span style="font-size:16px;">⭐</span>
            <div>
              <strong style="color:#0f172a; font-size:9.5px; display:block; font-family:sans-serif;">Yüksek Mühendislik & Kalite Güvencesi</strong>
          <span style="font-size:8px; color:#475569; line-height:1.3; display:block; font-family:sans-serif;">Projeler, yetkin ekipler tarafından hazırlanır ve yürürlükteki mevzuata uygun şekilde yürütülür.</span>
            </div>
          </div>
        </div>
      </div>

      <div style="background:#ffffff; border:1px solid #e2e8f0; padding:12px 14px; border-radius:12px; box-sizing: border-box;">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #f1f5f9; padding-bottom:5px; margin-bottom:8px;">
          <h3 style="font-size:10.5px; font-weight:bold; color:#1e1b4b; margin:0; text-transform:uppercase; font-family:sans-serif;">🏆 Tamamlanan Referans Projeler (İstanbul Geneli)</h3>
          <span style="font-size:8px; color:#6b21a8; font-weight:bold; background:#f3e8ff; padding:2px 8px; border-radius:12px; font-family:sans-serif;">Güven Mirası</span>
        </div>
        <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:6px; box-sizing: border-box;">
          ${projectList || '<span style="font-size:8.5px; color:#94a3b8; font-family:sans-serif;">Henüz proje eklenmedi.</span>'}
        </div>
      </div>
    </div>

    <div style="display:flex; justify-content:space-between; font-size:9px; color:#94a3b8; border-top:1px solid #f1f5f9; padding-top:10px; margin-top:12px; font-family:sans-serif;">
      <span>${compLegalEsc}</span>
      <span>Sayfa II</span>
    </div>
  </div>
    `;
  }

  const footerCssLeft = escapeCssString(
    `${branding.companyName}${vis.showWebsite && branding.website ? ` • ${branding.website}` : ''} - Teklif No: ${identity.proposalNumber} (v${identity.version})`
  );

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <title>${compNameEsc} - Bina Yapım ve Kentsel Dönüşüm Teklifi (${e(identity.proposalNumber)})</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 12mm 16mm 12mm;
      @bottom-right {
        content: "Sayfa " counter(page) " / " counter(pages);
        font-size: 8.5px;
        color: #64748b;
        font-weight: 600;
        font-family: sans-serif;
      }
      @bottom-left {
        content: "${footerCssLeft}";
        font-size: 8.5px;
        color: #64748b;
        font-family: sans-serif;
      }
    }
    * { box-sizing: border-box; }
    html { background: #ffffff; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 14mm 12mm 16mm 12mm;
      color: #0f172a;
      width: 100%;
      max-width: 210mm;
      margin: 0 auto;
      line-height: 1.5;
      font-size: 10.5px;
      background: #ffffff;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    @media print {
      body {
        padding: 0 !important;
        margin: 0 !important;
        max-width: 100% !important;
      }
    }
    .avoid-break, .pdf-atomic { page-break-inside: avoid !important; break-inside: avoid !important; }
    h1, h2, h3, h4, .section-header { page-break-after: avoid !important; break-after: avoid !important; }
    table { width: 100%; border-collapse: collapse; page-break-inside: auto; break-inside: auto; }
    thead { display: table-header-group; }
    tfoot { display: table-footer-group; }
    tr:not(.doc-layout-row) { page-break-inside: avoid !important; break-inside: avoid !important; }
    table.doc-page-layout { width: 100%; border-collapse: collapse; margin: 0; padding: 0; border: 0; table-layout: auto; break-inside: auto !important; page-break-inside: auto !important; }
    table.doc-page-layout > thead.doc-running-head { display: table-header-group !important; }
    table.doc-page-layout > thead.doc-running-head > tr.doc-layout-row,
    table.doc-page-layout > tbody > tr.doc-layout-row { break-inside: auto !important; page-break-inside: auto !important; }
    table.doc-page-layout > thead.doc-running-head > tr.doc-layout-row > td.doc-running-head-cell,
    table.doc-page-layout > tbody > tr.doc-layout-row > td.doc-body-cell { padding: 0; border: 0; vertical-align: top; }
    .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 11px 13px; page-break-inside: avoid; break-inside: avoid; }
    .card-muted { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 11px 13px; page-break-inside: avoid; break-inside: avoid; }
    .card-dark { background: #0f172a; border: 1px solid #1e293b; border-radius: 10px; padding: 14px; color: #f8fafc; page-break-inside: avoid; break-inside: avoid; }
    .badge { display: inline-block; padding: 3px 8px; border-radius: 9999px; font-size: 9.5px; font-weight: 600; }
    .badge-indigo { background: #e0e7ff; color: #3730a3; border: 1px solid #c7d2fe; }
    .badge-emerald { background: #d1fae5; color: #065f46; border: 1px solid #a7f3d0; }
    .section-header { font-size: 11px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.4px; border-bottom: 2px solid #0f172a; padding-bottom: 4px; margin-top: 16px; margin-bottom: 10px; }
    .text-muted { color: #64748b; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }
    .grid-4 { display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 9px; }
  </style>
</head>
<body>
  ${introPageHtml}
  ${historyPageHtml}

  <!-- REPEATING LETTERHEAD & MAIN OFFER FLOW -->
  <table class="doc-page-layout">
    <thead class="doc-running-head">
      <tr class="doc-layout-row">
        <td class="doc-running-head-cell">
          <div data-print-section="header" data-print-label="Firma Anteti ve İletişim Bilgileri" data-print-required="true" data-repeating-header="true" class="avoid-break" style="border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:12px;">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:14px;">
              <div style="display:flex;align-items:center;gap:12px;">
                ${vis.showLogo && compLogoEsc ? `<img src="${compLogoEsc}" alt="${compNameEsc}" style="max-height:50px;max-width:136px;object-fit:contain;" />` : ''}
                <div>
                  <div style="font-size:15.5px;font-weight:bold;color:#0f172a;letter-spacing:-0.2px;">${compNameEsc}</div>
                  ${vis.showLegal ? `<div style="font-size:9px;font-weight:600;color:#334155;margin-top:1px;">${compLegalEsc}</div>` : ''}
                  ${vis.showSlogan ? `<div style="font-size:8.5px;color:#64748b;font-style:italic;margin-top:1px;">"${compSloganEsc}"</div>` : ''}
                  ${vis.showTagline ? `<div style="font-size:8px;color:#475569;margin-top:1px;">${compTaglineEsc}</div>` : ''}
                </div>
              </div>
              <div style="text-align:right;font-size:8.5px;color:#475569;line-height:1.4;">
                <div style="font-size:8.5px;font-weight:700;color:#0f172a;font-family:monospace;margin-bottom:1px;">Teklif No: ${e(identity.proposalNumber)} (v${identity.version}) • ${e(identity.proposalDateFormatted)}</div>
                ${vis.showAddress && compAddrEsc ? `<div>${compAddrEsc}</div>` : ''}
                <div>${vis.showPhone && compPhoneEsc ? `Tel: ${compPhoneEsc}` : ''} ${vis.showEmail && compEmailEsc ? `• E-posta: ${compEmailEsc}` : ''}</div>
                <div>${vis.showWebsite && compWebEsc ? `Web: <a href="${compWebEsc}" target="_blank" rel="noopener noreferrer" style="color:#4338ca;text-decoration:none;font-weight:600;">${compWebEsc}</a>` : ''} ${vis.showTax && compTaxEsc ? `• ${compTaxEsc}` : ''}</div>
                ${vis.showBank && compBankEsc && compIbanEsc ? `<div style="font-family:monospace;color:#334155;">${compBankEsc} - IBAN: ${compIbanEsc}</div>` : ''}
              </div>
            </div>
          </div>
        </td>
      </tr>
    </thead>
    <tbody>
      <tr class="doc-layout-row">
        <td class="doc-body-cell">

  <!-- PROPOSAL TITLE & METADATA BAR -->
  ${presentation.showProposalHeader ? `
  <div data-print-section="proposal_meta" data-print-label="Teklif Başlığı ve Geçerlilik Künyesi" class="avoid-break" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-bottom:14px;">
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
      <div>
        <span class="badge ${isContractorShareModel ? 'badge-emerald' : 'badge-indigo'}">
          ${e(isContractorShareModel ? 'Kat Karşılığı İnşaat ve Bağımsız Bölüm Paylaşım Modeli' : project.supportModelTitle)}
        </span>
        <h1 style="font-size:16px;font-weight:bold;color:#0f172a;margin:6px 0 2px 0;">
          ${project.projectName ? `${e(project.projectName)} — ` : ''}BİNA YAPIM VE KENTSEL DÖNÜŞÜM TEKLİFİ
        </h1>
        <p style="font-size:10px;color:#64748b;margin:0;">
          ${e(project.modelTitle)} • Adres: <strong>${e(project.projectAddress)}</strong>
        </p>
      </div>
      <div style="text-align:right;font-size:9.5px;line-height:1.4;color:#475569;">
        <div>Teklif No: <strong style="font-family:monospace;color:#0f172a;">${e(identity.proposalNumber)}</strong> <span style="font-size:8.5px;color:#6366f1;font-weight:bold;">(v${identity.version})</span></div>
        <div>Düzenleme Tarihi: <strong>${e(identity.proposalDateFormatted)}</strong></div>
        <div>Geçerlilik: <strong>${e(identity.validUntilFormatted)} (${identity.validityDays} Gün)</strong></div>
        ${vis.showFirstAuth ? `<div>Yetkili: <strong>${compAuthEsc}</strong> (${compAuthTitleEsc})</div>` : ''}
      </div>
    </div>
  </div>` : ''}

  <!-- PROJE VİZYON VE YAŞAM DEĞERLERİ (3 CARDS) -->
  ${presentation.showVisionCards ? `
  <div data-print-section="vision_cards" data-print-label="Proje Vizyon ve Değer Kartları" class="avoid-break" style="margin-bottom:14px;">
    <div class="grid-3">
      <div class="card-muted" style="border-left:3px solid #4f46e5;">
        <div style="font-weight:bold;font-size:11px;color:#1e1b4b;margin-bottom:4px;">✨ Yaşam Odaklı Tasarım</div>
        <p style="font-size:9.5px;color:#475569;margin:0;line-height:1.45;">
          Her metrekaresi huzurunuz için tasarlandı. Sadece bir yapı değil, nesiller boyu güvenle yaşayacağınız modern bir yuva inşa ediyoruz.
        </p>
      </div>
      <div class="card-muted" style="border-left:3px solid #059669;">
        <div style="font-weight:bold;font-size:11px;color:#064e3b;margin-bottom:4px;">🛡️ Maksimum Güvenlik</div>
        <p style="font-size:9.5px;color:#475569;margin:0;line-height:1.45;">
          Taşıyıcı sistem ve beton sınıfı, onaylı statik proje, zemin verileri ve yürürlükteki mevzuata göre belirlenir.
        </p>
      </div>
      <div class="card-muted" style="border-left:3px solid #0284c7;">
        <div style="font-weight:bold;font-size:11px;color:#082f49;margin-bottom:4px;">🤝 Şeffaf ve Adil Süreç</div>
        <p style="font-size:9.5px;color:#475569;margin:0;line-height:1.45;">
          Tüm teknik kapsamı ve planlamayı en başından paylaşıyor, her aşamada tam şeffaflıkla haklarınızı ve geleceğinizi koruyoruz.
        </p>
      </div>
    </div>
  </div>` : ''}

  <!-- 1. PROJE KÜNYESİ, ARSA VE BİNA ÖZELLİKLERİ -->
  ${presentation.showTechnicalSummary ? `
  <div data-print-section="project_specs" data-print-label="1. Proje Künyesi, Arsa ve Bina Özellikleri" class="avoid-break" style="margin-bottom:14px;">
    <div class="section-header">1. Proje Künyesi, Arsa ve Bina Özellikleri</div>
    <div class="grid-4" style="margin-bottom:8px;">
      <div class="card-muted">
        <div class="text-muted" style="font-size:9px;font-weight:bold;text-transform:uppercase;">Arsa & İmar Alanı</div>
        <div style="font-size:11.5px;font-weight:bold;color:#0f172a;margin-top:2px;">
          ${project.landArea > 0 ? `${project.landArea.toLocaleString('tr-TR')} m² Arsa` : 'Belirtilmedi'}
        </div>
        <div class="text-muted" style="font-size:9px;margin-top:2px;">
          Taban: ${project.baseArea.toLocaleString('tr-TR')} m²${project.landArea > 0 ? ` • TAKS ${e(project.taksText)}` : ''}
        </div>
      </div>
      <div class="card-muted">
        <div class="text-muted" style="font-size:9px;font-weight:bold;text-transform:uppercase;">Kat & Yapı Düzeni</div>
        <div style="font-size:11.5px;font-weight:bold;color:#0f172a;margin-top:2px;">
          ${e(project.floorStructureShort)}
        </div>
        <div class="text-muted" style="font-size:9px;margin-top:2px;">
          ${e(project.floorStructureDetailed)}${project.landArea > 0 ? ` • KAKS ${e(project.kaksText)}` : ''}
        </div>
      </div>
      <div class="card-muted">
        <div class="text-muted" style="font-size:9px;font-weight:bold;text-transform:uppercase;">Bağımsız Bölüm & Metraj</div>
        <div style="font-size:11.5px;font-weight:bold;color:#0f172a;margin-top:2px;">
          ${e(project.unitBreakdownShort)}
        </div>
        <div class="text-muted" style="font-size:9px;margin-top:2px;">
          ${project.totalArea.toLocaleString('tr-TR')} m² Toplam İnşaat Alanı
        </div>
      </div>
      <div class="card-muted" style="background:#eef2ff;border-color:#c7d2fe;">
        <div style="color:#4338ca;font-size:9px;font-weight:bold;text-transform:uppercase;">Teslim & Birim Teklif</div>
        <div style="font-size:11.5px;font-weight:bold;color:#1e1b4b;margin-top:2px;">
          ${project.finalMonths} Ay Anahtar Teslim
        </div>
        <div style="font-size:9px;color:#4338ca;margin-top:1px;">
          Konut: ~${pricing.displayFlatUnitPrice.toLocaleString('tr-TR')} ₺/m²${project.hasGroundFloorShop ? ` • Dükkan: ~${pricing.displayShopUnitPrice.toLocaleString('tr-TR')} ₺/m²` : ''}
        </div>
      </div>
    </div>
  </div>` : ''}

  <!-- 2. BAĞIMSIZ BÖLÜM PAYLAŞIMI VE KAT DAĞILIMI -->
  ${sharing.totalUnitCount > 0 ? `
  <div data-print-section="unit_sharing" data-print-label="2. Bağımsız Bölüm Paylaşımı ve Kat Dağılımı" style="margin-bottom:14px;">
    <div class="section-header">2. Bağımsız Bölüm Paylaşımı ve Kat Dağılımı</div>
    <div class="grid-3 avoid-break" style="margin-bottom:8px;">
      <div class="card-muted">
        <div class="text-muted" style="font-size:8.5px;font-weight:bold;text-transform:uppercase;">Toplam Bağımsız Bölüm</div>
        <div style="font-size:11.5px;font-weight:bold;color:#0f172a;margin-top:2px;">${sharing.totalUnitCount} Bölüm (${sharing.totalAllocatedArea.toLocaleString('tr-TR')} m²)</div>
      </div>
      <div class="card-muted" style="background:#ecfdf5;border-color:#a7f3d0;">
        <div style="font-size:8.5px;font-weight:bold;text-transform:uppercase;color:#065f46;">Arsa Sahiplerine Ayrılan</div>
        <div style="font-size:11.5px;font-weight:bold;color:#064e3b;margin-top:2px;">${sharing.ownerUnitsCount} Bölüm • ${sharing.ownerAllocatedArea.toLocaleString('tr-TR')} m² (%${sharing.ownerSharePercent})</div>
      </div>
      <div class="card-muted" style="background:#eef2ff;border-color:#c7d2fe;">
        <div style="font-size:8.5px;font-weight:bold;text-transform:uppercase;color:#3730a3;">Yüklenici Payı (Kat Karşılığı)</div>
        <div style="font-size:11.5px;font-weight:bold;color:#1e1b4b;margin-top:2px;">${sharing.contractorUnitsCount > 0 ? `${sharing.contractorUnitsCount} Bölüm • ${sharing.contractorAllocatedArea.toLocaleString('tr-TR')} m² (%${sharing.contractorSharePercent})` : 'Tamamı Arsa Sahiplerine Tahsisli'}</div>
      </div>
    </div>
    ${sharing.landowners.length > 0 ? `
    <table style="width:100%;border-collapse:collapse;font-size:8.5px;background:#ffffff;border:1px solid #a7f3d0;border-radius:8px;overflow:hidden;margin-bottom:8px;">
      <thead>
        <tr style="background:#ecfdf5;color:#064e3b;border-bottom:1.5px solid #a7f3d0;text-align:left;">
          <th style="padding:5px 8px;">Arsa Maliki / Şirket</th>
          <th style="padding:5px 8px;text-align:right;">Arsa Hisse / Payı</th>
          <th style="padding:5px 8px;">Mevcut Bölüm</th>
          <th style="padding:5px 8px;">Tahsis Edilen Yeni Bölümler</th>
          <th style="padding:5px 8px;">Özel Mutabakat</th>
        </tr>
      </thead>
      <tbody>
        ${sharing.landowners
          .map(
            (owner) => `
        <tr style="border-bottom:1px solid #e2e8f0;page-break-inside:avoid;">
          <td style="padding:4px 8px;font-weight:bold;color:#0f172a;">${e(owner.displayName)}</td>
          <td style="padding:4px 8px;text-align:right;font-family:monospace;color:#0f172a;">%${owner.sharePercent.toFixed(1)}${owner.landShareArea > 0 ? ` (${owner.landShareArea} m²)` : ''}</td>
          <td style="padding:4px 8px;color:#475569;">${e(owner.existingUnitInfo)}</td>
          <td style="padding:4px 8px;font-family:monospace;font-weight:bold;color:#065f46;">${e(owner.assignedUnitsSummary)}</td>
          <td style="padding:4px 8px;color:#475569;">${e(owner.specialAgreement)}</td>
        </tr>`
          )
          .join('')}
      </tbody>
    </table>` : ''}
    <table style="width:100%;border-collapse:collapse;font-size:8.5px;background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;">
      <thead>
        <tr style="background:#f1f5f9;color:#0f172a;border-bottom:1.5px solid #cbd5e1;text-align:left;">
          <th style="padding:5px 8px;">Bölüm / Tahsis</th>
          <th style="padding:5px 8px;">Kat</th>
          <th style="padding:5px 8px;">Bölüm Türü</th>
          <th style="padding:5px 8px;text-align:right;">Brüt / Net Alan</th>
          <th style="padding:5px 8px;text-align:center;">Tahsis Tarafı</th>
          ${!isContractorShareModel ? `<th style="padding:5px 8px;text-align:right;">Destek Sonrası Net Pay</th>` : ''}
        </tr>
      </thead>
      <tbody>
        ${sharing.units
          .map((unit, idx) => {
            const isContractor = unit.allocationType === 'contractor';
            const isPending = unit.allocationType === 'owner_pending';
            return `
        <tr style="border-bottom:1px solid #e2e8f0;background:${isContractor ? '#f5f3ff' : idx % 2 === 0 ? '#ffffff' : '#f8fafc'};page-break-inside:avoid;">
          <td style="padding:4px 8px;font-weight:bold;color:#0f172a;">${e(unit.displayLabel)}</td>
          <td style="padding:4px 8px;color:#475569;">${e(unit.floorLabel)}</td>
          <td style="padding:4px 8px;color:#334155;">${e(unit.unitTypeLabel)}</td>
          <td style="padding:4px 8px;text-align:right;font-family:monospace;color:#0f172a;">${unit.grossArea} m² / ${unit.netArea} m²</td>
          <td style="padding:4px 8px;text-align:center;">
            <span style="display:inline-block;padding:1.5px 6px;border-radius:10px;font-weight:bold;font-size:8px;background:${isContractor ? '#e0e7ff' : isPending ? '#fef3c7' : '#d1fae5'};color:${isContractor ? '#3730a3' : isPending ? '#92400e' : '#065f46'};">
              ${e(unit.allocationBadge)}
            </span>
          </td>
          ${!isContractorShareModel ? `<td style="padding:4px 8px;text-align:right;font-family:monospace;font-weight:bold;color:#0f172a;">${isContractor ? '—' : `${(unit.netRemainingDebt || 0).toLocaleString('tr-TR')} ₺`}</td>` : ''}
        </tr>`;
          })
          .join('')}
      </tbody>
    </table>
  </div>` : ''}

  ${projectBrands?.show ? `
  <div data-print-section="project_brands" data-print-label="Projede Kullanılacak Marka ve Ürünler" class="avoid-break" style="margin-bottom:14px;border:1px solid #c7d2fe;border-radius:12px;background:#f8faff;padding:14px;">
    <div class="section-header" style="margin-top:0;">Projede Kullanılacak Marka ve Ürünler</div>
    <p style="font-size:9.5px;color:#334155;line-height:1.55;white-space:pre-wrap;margin:0;">${e(projectBrands.text || 'Marka ve ürün bilgileri teklif aşamasında belirtilmemiştir.')}</p>
  </div>
  ` : ''}

  ${offerCostCoverage.length > 0 ? `
  <div data-print-section="cost_coverage" data-print-label="Zorunlu Giderlerin Teklif Kapsamı" class="avoid-break" style="margin-bottom:14px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;padding:14px;">
    <div class="section-header" style="margin-top:0;">Zorunlu Giderlerin Teklif Kapsamı</div>
    <table style="width:100%;border-collapse:collapse;font-size:9.5px;">
      <tbody>
        ${offerCostCoverage.map((item) => `<tr style="border-bottom:1px solid #f1f5f9;"><td style="padding:6px 8px;color:#334155;">${e(item.label)}</td><td style="padding:6px 8px;text-align:right;font-weight:bold;color:${item.mode === 'included' ? '#047857' : '#b45309'};">${item.mode === 'included' ? 'Teklife dahil' : 'Teklif dışında — işveren öder'}</td></tr>`).join('')}
      </tbody>
    </table>
    <p style="font-size:8px;color:#64748b;margin:7px 0 0;">Dahil olarak belirtilen giderlerin teklif bedeline yansıtılmış olması gerekir. Teklif dışındaki giderler toplam bedele eklenmemiştir.</p>
  </div>
  ` : ''}

  <!-- 3. YAPISAL KALİTE VE TEKNİK STANDARTLAR -->
  ${presentation.showQualityStandards ? `
  <div data-print-section="quality_standards" data-print-label="3. Yapısal Kalite ve Teknik Standartlar" style="margin-bottom:14px;">
    <div class="avoid-break">
      <div class="section-header">3. Yapısal Kalite ve Teknik Standartlar</div>
      <div class="grid-2">
        <div class="card-muted" style="border-left:3px solid #3b82f6;">
          <div style="font-weight:bold;font-size:11px;color:#1e293b;margin-bottom:3px;">🏗️ Deprem Güvenliği ve Altyapı</div>
          <p style="font-size:9.5px;color:#475569;margin:0;line-height:1.45;">
            Yapı beton sınıfı, donatı çeliği ve taşıyıcı sistem; onaylı statik proje, zemin verileri ve yürürlükteki mevzuata uygun olarak uygulanacaktır.
          </p>
        </div>
        <div class="card-muted" style="border-left:3px solid #10b981;">
          <div style="font-weight:bold;font-size:11px;color:#1e293b;margin-bottom:3px;">🌿 Enerji Verimliliği ve Konfor</div>
          <p style="font-size:9.5px;color:#475569;margin:0;line-height:1.45;">
            Isı ve su yalıtımı, pencere/doğrama ve mekanik tesisat çözümleri teknik şartnameye ve proje performans gereksinimlerine uygun olarak seçilecektir.
          </p>
        </div>
      </div>
    </div>

    <!-- TEKLİ PAKET KAPSAMINDAKİ TEKNİK KONFOR DONANIMLARI (YALNIZCA DAHİL ÖZELLİKLER) -->
    ${!isDualOffer && presentation.showInnovativeOptions && includedInnovativeOptions.length > 0 ? `
    <div data-testid="single-offer-comfort-section" style="margin-top:10px;background:linear-gradient(135deg, #fdf8ff 0%, #f4f5ff 100%);border:1px solid #e9d5ff;border-radius:12px;padding:12px;box-shadow:0 1px 3px rgba(0,0,0,0.02);">
      <h4 style="font-weight:900;font-size:11px;color:#581c87;margin:0 0 8px 0;text-transform:uppercase;display:flex;align-items:center;gap:4px;">
        ✨ Teklif Kapsamındaki Yapısal Kalite ve Yaşam Konforu Donanımları
      </h4>
      <div class="grid-3" style="display:grid;grid-template-columns:repeat(3, 1fr);gap:8px;">
        ${includedInnovativeOptions
          .map(
            (opt) => `
        <div class="card avoid-break" style="background:#ffffff;border:1px solid #f3e8ff;padding:8px 10px;border-radius:8px;display:flex;flex-direction:column;justify-content:space-between;min-height:82px;">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;margin-bottom:4px;">
              <span style="font-size:9.5px;font-weight:bold;color:#1e1b4b;">${e(opt.icon)} ${e(opt.title)}${opt.scopeBadge ? ` (${e(opt.scopeBadge)})` : ''}</span>
              <span style="font-size:8px;font-weight:900;text-transform:uppercase;padding:1px 5px;border-radius:10px;white-space:nowrap;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0">Teklife Dahil</span>
            </div>
            <p style="font-size:8.5px;color:#4b5563;margin:0 0 6px 0;line-height:1.35;">
              ${e(opt.description)}
            </p>
          </div>
          <div style="font-size:8px;color:#065f46;border-top:1px solid #f3f4f6;padding-top:4px;font-weight:600;">
            ✓ Teklif kapsamına dahildir
          </div>
        </div>`
          )
          .join('')}
      </div>
    </div>
    ` : ''}

    <!-- ÇİFT TEKLİF & SEÇENEK KARŞILAŞTIRMA MATRİSİ (DUAL OFFER İÇİN) -->
    ${isDualOffer && dualOffer && presentation.showDualOfferMatrix ? `
    <div data-testid="dual-offer-matrix-section" style="margin-top:12px;background:#ffffff;border:2px solid #818cf8;border-radius:12px;padding:12px;box-shadow:0 2px 6px rgba(99,102,241,0.08);">
      <div class="avoid-break">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;border-bottom:1.5px solid #e0e7ff;padding-bottom:6px;">
          <h4 style="font-weight:900;font-size:11.5px;color:#312e81;margin:0;text-transform:uppercase;display:flex;align-items:center;gap:6px;">
            📑 İkili Teklif & Paket Karşılaştırma Matrisi (Seçenekli Sunum)
          </h4>
          <span style="font-size:8.5px;font-weight:bold;background:#e0e7ff;color:#3730a3;padding:2px 8px;border-radius:12px;">2 Alternatifli Resmî Teklif</span>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
        <div style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:10px;padding:10px;display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
              <span style="font-size:11px;font-weight:800;color:#1e293b;">1. SEÇENEK: ${e(dualOffer.baseTitle)}</span>
              <span style="font-size:8px;font-weight:bold;background:#e2e8f0;color:#334155;padding:1px 6px;border-radius:10px;">Temel Standart</span>
            </div>
            <p style="font-size:8.5px;color:#64748b;margin:0 0 8px 0;line-height:1.35;">
              Yasal mevzuat ve şartnamelere uygun, ekonomik ve güvenilir temel yapım paketi.
            </p>
            <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:8px;margin-bottom:8px;">
              <div style="display:flex;justify-content:space-between;font-size:9px;color:#475569;margin-bottom:4px;">
                <span>Toplam Teklif Bedeli:</span>
                <strong style="color:#0f172a;font-family:monospace;">${dualOffer.customerBaseGrandTotal.toLocaleString('tr-TR')} ₺</strong>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:9px;color:#475569;margin-bottom:4px;">
                <span>Daire Başı Ortalama Pay:</span>
                <strong style="color:#0f172a;font-family:monospace;">${dualOffer.customerBaseFlatShare.toLocaleString('tr-TR')} ₺</strong>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:9.5px;color:#0f172a;font-weight:bold;border-top:1px dashed #cbd5e1;padding-top:4px;">
                <span>Hibe/Kredi Sonrası Net:</span>
                <span style="color:#16a34a;font-family:monospace;">${dualOffer.customerBaseNetDebtPerFlat.toLocaleString('tr-TR')} ₺</span>
              </div>
            </div>
          </div>
        </div>

        <div style="background:linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%);border:2px solid #8b5cf6;border-radius:10px;padding:10px;display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
              <span style="font-size:11px;font-weight:900;color:#5b21b6;">2. SEÇENEK: ✨ ${e(dualOffer.plusTitle)}</span>
              <span style="font-size:8px;font-weight:900;background:#7c3aed;color:#ffffff;padding:1px 6px;border-radius:10px;">Prestij & Konfor</span>
            </div>
            <p style="font-size:8.5px;color:#6d28d9;margin:0 0 8px 0;line-height:1.35;">
              ${dualOffer.features.length > 0
                ? `Seçili konfor donanımları (${e(dualOffer.features.map((f) => f.name).join(', '))}) ile donatılmış üst segment yaşam paketi.`
                : 'Plus paket kapsamında ek konfor donanımı seçilmemiştir.'}
            </p>
            <div style="background:#ffffff;border:1px solid #ddd6fe;border-radius:6px;padding:8px;margin-bottom:8px;">
              <div style="display:flex;justify-content:space-between;font-size:9px;color:#475569;margin-bottom:4px;">
                <span>Toplam Teklif Bedeli:</span>
                <strong style="color:#5b21b6;font-family:monospace;">${dualOffer.customerPlusGrandTotal.toLocaleString('tr-TR')} ₺</strong>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:9px;color:#475569;margin-bottom:4px;">
                <span>Daire Başı Ortalama Pay:</span>
                <strong style="color:#5b21b6;font-family:monospace;">${dualOffer.customerPlusFlatShare.toLocaleString('tr-TR')} ₺</strong>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:9.5px;color:#5b21b6;font-weight:bold;border-top:1px dashed #ddd6fe;padding-top:4px;">
                <span>Hibe/Kredi Sonrası Net:</span>
                <span style="color:#7c3aed;font-family:monospace;">${dualOffer.customerPlusNetDebtPerFlat.toLocaleString('tr-TR')} ₺</span>
              </div>
            </div>
          </div>
          <div style="font-size:8.5px;color:#6d28d9;font-weight:bold;text-align:right;">
            Daire Başı Paket Farkı: +${dualOffer.customerFlatDelta.toLocaleString('tr-TR')} ₺
          </div>
        </div>
        </div>
      </div>

      ${dualOffer.features.length > 0 ? `
      <table style="width:100%;border-collapse:collapse;font-size:8.5px;background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;overflow:hidden;">
        <thead>
          <tr style="background:#f1f5f9;color:#1e293b;border-bottom:1.5px solid #cbd5e1;text-align:left;">
            <th style="padding:5px 8px;width:24%;">Teknik Donanım & Sistem</th>
            <th style="padding:5px 8px;width:34%;color:#475569;">1. Seçenek: ${e(dualOffer.baseTitle)}</th>
            <th style="padding:5px 8px;width:42%;color:#6d28d9;background:#f5f3ff;">2. Seçenek: ${e(dualOffer.plusTitle)}</th>
          </tr>
        </thead>
        <tbody>
          ${dualOffer.features
            .map(
              (f, idx) => `
          <tr style="border-bottom:1px solid #e2e8f0;background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
            <td style="padding:5px 8px;font-weight:bold;color:#0f172a;">
              ${e(f.icon)} ${e(f.name)}
            </td>
            <td style="padding:5px 8px;color:#475569;">
              <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${f.baseIncluded ? '#94a3b8' : '#e2e8f0'};margin-right:4px;"></span>
              ${e(f.baseSpec)}
            </td>
            <td style="padding:5px 8px;color:#4c1d95;font-weight:600;background:${idx % 2 === 0 ? '#faf5ff' : '#f3e8ff'};">
              <span style="display:inline-block;color:#7c3aed;font-weight:900;margin-right:4px;">✓</span>
              ${e(f.plusSpec)}
            </td>
          </tr>`
            )
            .join('')}
        </tbody>
      </table>
      ` : ''}
    </div>
    ` : ''}
  </div>` : ''}

  <!-- 4. PROJE ÖZETİ VE FİNANSAL ÇERÇEVE -->
  ${presentation.showFinancialSummary ? `
  <div data-print-section="financial_summary" data-print-label="4. Proje Özeti ve Finansal Çerçeve" class="avoid-break" style="margin-bottom:14px;">
    <div class="section-header">4. Proje Özeti ve Finansal Çerçeve</div>
    <div class="grid-2" style="align-items:stretch;">
      <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div style="font-size:11px;font-weight:bold;color:#0f172a;margin-bottom:8px;">Kullanım ve Yaşam Alanları</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${project.shopUnitsCount > 0 ? `
            <div style="background:#f8fafc;padding:6px 10px;border-radius:8px;border:1px solid #f1f5f9;display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:10px;font-weight:600;color:#334155;">🏪 Ticari Dükkanlar:</span>
              <span style="font-size:10px;font-weight:bold;color:#0f172a;">${project.shopUnitsCount} adet dükkan, yaklaşık ~${project.avgShopArea} m²</span>
            </div>` : ''}
            ${project.normalUnitsCount > 0 ? `
            <div style="background:#f8fafc;padding:6px 10px;border-radius:8px;border:1px solid #f1f5f9;display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:10px;font-weight:600;color:#334155;">🏢 Modern Yaşam Daireleri:</span>
              <span style="font-size:10px;font-weight:bold;color:#0f172a;">${project.normalUnitsCount} adet daire (Kat başına ${project.flatsPerFloor}), yaklaşık ~${project.avgNormalArea} m² brüt</span>
            </div>` : ''}
            ${(project.basementFlatUnitsCount || 0) > 0 ? `
            <div style="background:#f8fafc;padding:6px 10px;border-radius:8px;border:1px solid #f1f5f9;display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:10px;font-weight:600;color:#334155;">🧱 Bodrum Kat Konut Birimleri:</span>
              <span style="font-size:10px;font-weight:bold;color:#0f172a;">${project.basementFlatUnitsCount} adet, yaklaşık ~${project.avgBasementUnitArea || 0} m² brüt</span>
            </div>` : ''}
            ${project.mansardUnitsCount > 0 ? `
            <div style="background:#f8fafc;padding:6px 10px;border-radius:8px;border:1px solid #f1f5f9;display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:10px;font-weight:600;color:#334155;">🏚️ Mansart ve Çatı Özel Birimler:</span>
              <span style="font-size:10px;font-weight:bold;color:#0f172a;">${project.mansardUnitsCount} adet, yaklaşık ~${project.avgMansardArea} m² brüt alan</span>
            </div>` : ''}
          </div>

          <div style="margin-top:10px;background:#f0fdf4;border:1px solid #bbf7d0;border-left:3px solid #16a34a;border-radius:8px;padding:8px 10px;">
            <div style="font-size:10px;font-weight:bold;color:#166534;margin-bottom:2px;">💎 ${project.hasZoningOrIncentiveBonus ? 'İmar Teşvik Avantajı ve Finansman Modeli' : 'Yapım ve Finansman Modeli'}</div>
            <p style="font-size:9px;color:#14532d;margin:0;line-height:1.4;">
              ${sharing.contractorUnitsCount > 0
                ? (project.hasZoningOrIncentiveBonus
                    ? `Mevcut imar planındaki teşviklerden yararlanılarak kazanılan ${sharing.contractorUnitsCount} adet bağımsız bölümün mülkiyeti finansman karşılığı olarak yükleniciye tahsis edilmiştir. Bu model sayesinde hak sahiplerinin finansman yükü azaltılmıştır.`
                    : `Arsa payı karşılığı model kapsamında ${sharing.contractorUnitsCount} adet bağımsız bölümün mülkiyeti yapım finansmanı karşılığı yükleniciye tahsis edilmiştir; hak sahiplerinden nakit yapım bedeli talep edilmez.`)
                : 'Projede tüm bağımsız bölümler hak sahiplerine tahsis edilmiş olup yapım bedeli belirlenen ödeme planı dahilinde karşılanacaktır.'}
            </p>
          </div>
        </div>

        <div style="margin-top:10px;padding-top:6px;border-top:1px dashed #e2e8f0;font-size:8.5px;color:#64748b;">
          * Belirtilen alanlar mimari ön etüt projesi baz alınarak hesaplanmış olup resmî ruhsat projesi ile kesinleşecektir.
        </div>
      </div>

      <div class="card-dark" style="display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div style="color:#94a3b8;font-size:9.5px;font-weight:bold;text-transform:uppercase;letter-spacing:0.5px;">
            ${isContractorShareModel ? 'Proje Yapım Hacmi ve Finansman Modeli' : 'Teklif Bedeli ve Finansman Özeti'}
          </div>
          <div style="font-size:20px;font-weight:800;color:#ffffff;margin-top:6px;font-family:monospace;">
            ${pricing.grandTotal.toLocaleString('tr-TR')} ₺
          </div>
          <div style="font-size:9.5px;color:#cbd5e1;margin-top:1px;">
            ${isContractorShareModel ? 'Toplam Tahmini Yapım Değeri (Yüklenici Tarafından Finanse Edilir)' : 'Toplam Anahtar Teslim Teklif Bedeli'}
          </div>

          <div style="margin-top:12px;border-top:1px solid #334155;padding-top:10px;display:flex;flex-direction:column;gap:6px;font-size:10px;">
            <div style="display:flex;justify-content:space-between;color:#cbd5e1;">
              <span>Yapım & İmalat Kapsamı (%85):</span>
              <span style="font-family:monospace;font-weight:bold;color:#ffffff;">${pricing.constructionScopeAmount.toLocaleString('tr-TR')} ₺</span>
            </div>
            <div style="display:flex;justify-content:space-between;color:#cbd5e1;">
              <span>Proje, Ruhsat ve Müşavirlik (%15):</span>
              <span style="font-family:monospace;font-weight:bold;color:#ffffff;">${pricing.permitAndConsultancyAmount.toLocaleString('tr-TR')} ₺</span>
            </div>
            ${pricing.parkingFeeMode !== 'none' && pricing.parkingFeeActual > 0 ? `
            <div style="display:flex;justify-content:space-between;color:#93c5fd;font-size:9px;padding-top:4px;border-top:1px dashed #334155;">
              <span>Otopark Harcı (${pricing.parkingFeeMode === 'included' ? 'Teklife Dahil' : 'Teklif Harici'}):</span>
              <span style="font-family:monospace;font-weight:bold;">${pricing.parkingFeeActual.toLocaleString('tr-TR')} ₺</span>
            </div>` : ''}
            ${isContractorShareModel ? `
            <div style="margin-top:4px;padding:6px 8px;background:#064e3b;border:1px solid #059669;border-radius:6px;font-size:9px;color:#d1fae5;">
              ✓ Kat Karşılığı Model: Hak sahiplerinden nakit inşaat bedeli talep edilmez.
            </div>` : ''}
          </div>
        </div>

        <div style="margin-top:12px;padding:8px 10px;background:#1e293b;border-radius:8px;font-size:9px;color:#cbd5e1;border:1px solid #334155;">
          <strong style="color:#38bdf8;">Finansman Modeli:</strong> ${e(isContractorShareModel ? `Kat Karşılığı (${sharing.ownerUnitsCount} Malik / ${sharing.contractorUnitsCount} Yüklenici)` : project.supportModelTitle)}
        </div>
      </div>
    </div>
  </div>` : ''}

  <!-- 5. ÖDEME VE TESLİM TAKVİMİ -->
  ${presentation.showPaymentTimeline ? `
  <div data-print-section="payment_timeline" data-print-label="5. Ödeme ve Teslim Takvimi" class="avoid-break" style="margin-bottom:14px;">
    <div class="section-header">5. Ödeme ve Teslim Takvimi</div>
    <div class="grid-2">
      <div class="card-muted">
        <div style="font-weight:bold;font-size:11px;color:#0f172a;margin-bottom:3px;">📅 Uygulama Süreci</div>
        <p style="font-size:9.5px;color:#475569;margin:0;line-height:1.45;">
          Belediyeden inşaat ruhsatı onayından itibaren <strong>${project.finalMonths} Ay</strong> içerisinde iskânı alınmış, kat mülkiyeti kurulmuş ve bağımsız bölümleri anahtar teslim olarak hak sahiplerine devredilecektir.
        </p>
      </div>
      <div class="card-muted">
        <div style="font-weight:bold;font-size:11px;color:#0f172a;margin-bottom:3px;">💳 Ödeme Prensibi</div>
        <p style="font-size:9.5px;color:#475569;margin:0;line-height:1.45;">
          ${isContractorShareModel
            ? 'Arsa payı karşılığı modelde kat maliklerinin nakit yapım ödemesi yükümlülüğü yoktur; tüm imalat finansmanı yüklenici tarafından karşılanır.'
            : `Seçili ödeme planı: <strong>${e(pricing.paymentPlanLabel)}</strong>. Ödemeler sözleşmede kararlaştırılan takvim ve fiziki ilerleme seviyelerine paralel olarak şeffaf biçimde yürütülür.`}
        </p>
      </div>
    </div>
    ${presentation.showInflationGuaranteeNotice ? `
    <div style="margin-top:8px; background:#faf5ff; border:1px solid #e9d5ff; padding:8px 10px; border-radius:6px;">
      <div style="font-weight:bold; font-size:10px; color:#5b21b6; margin-bottom:2px;">
        🛡️ ${e(presentation.inflationNoticeTitle)}
      </div>
      <p style="font-size:8.5px; color:#5b21b6; margin:0; line-height:1.4;">
        ${e(presentation.inflationNoticeText)}
      </p>
    </div>` : ''}
  </div>` : ''}

  <!-- 6. TEKLİF EKLERİ VE GÖRSELLERİ -->
  ${attachments.length > 0 ? `
  <div data-print-section="attachments" data-print-label="6. Teklif Ekleri ve Görselleri" style="margin-bottom:14px;">
    <div class="section-header">6. Teklif Ekleri ve Görselleri</div>
    <div style="display:grid;grid-template-columns:${attachments.length === 1 ? '1fr' : '1fr 1fr'};gap:10px;">
      ${attachments
        .map(
          (img, idx) => `
        <div class="card avoid-break" style="text-align:center;">
          <img src="${e(img.url)}" alt="${e(img.caption)}" style="max-height:220px;max-width:100%;object-fit:contain;border-radius:6px;margin-bottom:6px;" />
          <div style="font-size:9.5px;font-weight:bold;color:#334155;">Ek ${idx + 1}: ${e(img.caption)}</div>
        </div>`
        )
        .join('')}
    </div>
  </div>
  ` : ''}

  <!-- 7. KURUMSAL TAAHHÜTLER VE HUKUKİ KORUMA PROTOKOLÜ -->
  ${presentation.showLegalTaahhut ? `
  <div data-print-section="legal_commitments" data-print-label="7. Kurumsal Taahhütler ve Hukuki Koruma" style="margin-bottom:14px;">
    <div class="section-header">7. Kurumsal Taahhütler ve Hukuki Koruma Protokolü</div>
    <div class="grid-3">
      <div class="card-muted" style="border-left:3px solid #4f46e5; margin-bottom:8px;">
        <div style="font-weight:bold;font-size:10px;color:#1e1b4b;margin-bottom:2px;">🏛️ Yasal Garanti (TBK m. 478)</div>
        <p style="font-size:8.5px;color:#475569;margin:0;line-height:1.35;">
          Taşıyıcı karkas sistemde <strong>${warrantyStructureYears} Yıl</strong>, ince işçilik ve cephede <strong>${warrantyFinishYears} Yıl</strong>, mekanik/asansör sistemlerinde <strong>${warrantyMechanicalYears} Yıl</strong> resmî garanti geçerlidir.
        </p>
      </div>
      <div class="card-muted" style="border-left:3px solid #059669; margin-bottom:8px;">
        <div style="font-weight:bold;font-size:10px;color:#064e3b;margin-bottom:2px;">🏠 Kesin Teslim &amp; Gecikme Tazminatı</div>
        <p style="font-size:8.5px;color:#475569;margin:0;line-height:1.35;">
          ${e(delayPenaltyText)}
        </p>
      </div>
      <div class="card-muted" style="border-left:3px solid #0284c7; margin-bottom:8px;">
        <div style="font-weight:bold;font-size:10px;color:#082f49;margin-bottom:2px;">📜 Noter Onaylı Sözleşme</div>
        <p style="font-size:8.5px;color:#475569;margin:0;line-height:1.35;">
          Teklif onaylandığında taraflar arasında ilgili Noterlik nezdinde resmî Düzenleme Şeklinde İnşaat Sözleşmesi imzalanacaktır.
        </p>
      </div>
      <div class="card-muted" style="border-left:3px solid #7c3aed; margin-bottom:8px;">
        <div style="font-weight:bold;font-size:10px;color:#5b21b6;margin-bottom:2px;">👥 Mirasçı Bağlayıcılığı</div>
        <p style="font-size:8.5px;color:#475569;margin:0;line-height:1.35;">
          Maliklerin vefatı, devri veya kısıtlanması durumunda mirasçılar veya yeni malikler sözleşmeye aynen tabidir, süreç durdurulamaz.
        </p>
      </div>
      <div class="card-muted" style="border-left:3px solid #b45309; margin-bottom:8px;">
        <div style="font-weight:bold;font-size:10px;color:#78350f;margin-bottom:2px;">⚖️ Yasal Salt Çoğunluk Kararı</div>
        <p style="font-size:8.5px;color:#475569;margin:0;line-height:1.35;">
          Teklif ve sözleşme yürürlüğü, kentsel dönüşüm mevzuatına göre arsa payı oranında yasal salt çoğunluğun (%50+1) onayına tabidir.
        </p>
      </div>
      <div class="card-muted" style="border-left:3px solid #db2777; margin-bottom:8px;">
        <div style="font-weight:bold;font-size:10px;color:#831843;margin-bottom:2px;">📈 Fiyat Sabitleme & Süreklilik</div>
        <p style="font-size:8.5px;color:#475569;margin:0;line-height:1.35;">
          Ödeme planına uyulduğu sürece fiyat artışı maliklere yansıtılmaz. Malik kaynaklı gecikmelerde güncel piyasa koşulları esas alınır.
        </p>
      </div>
      <div class="card-muted" style="border-left:3px solid #f59e0b; margin-bottom:8px;">
        <div style="font-weight:bold;font-size:10px;color:#78350f;margin-bottom:2px;">🛡️ Ödeme Güvenliği & İş Programı</div>
        <p style="font-size:8.5px;color:#475569;margin:0;line-height:1.35;">
          Devlet desteği/kredi gecikmelerinde inşaatın aksamaması için tarafların iş programına uygun finansman akışını sürdürmesi esastır.
        </p>
      </div>
    </div>
    <div class="avoid-break" style="margin-top:4px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;font-size:8.5px;color:#64748b;line-height:1.4;">
      <strong>📌 Mücbir Sebep & Resmî Süreç Bilgilendirmesi:</strong> Belirtilen teslim süresi, belediye yapı ruhsatının kesinleştiği tarihten itibaren başlar. Doğal afetler, resmî kurum (Belediye, Bakanlık vb.) imar onay veya askı süreçleri ve altyapı sağlayıcı kurumların (İSKİ, İGDAŞ, BEDAŞ vb.) resmî onay süreçlerindeki gecikmeler yasal olarak süreye ilave edilir.
    </div>
  </div>` : ''}

  <!-- TEKLİF EK MADDELERİ VE ÖZEL AÇIKLAMALAR -->
  ${publicNotes.length > 0 ? `
  <div data-print-section="public_notes" data-print-label="Proje Açıklamaları ve Özel Notlar" style="margin-bottom:14px;">
    <div class="section-header">Proje Açıklamaları ve Özel Notlar</div>
    <div class="card-muted" style="font-size:9.5px;color:#334155;line-height:1.5;white-space:pre-wrap;break-inside:auto;page-break-inside:auto;">${e(publicNotes)}</div>
  </div>
  ` : ''}
  ${additionalClauses.length > 0 ? `
  <div data-print-section="additional_clauses" data-print-label="Teklif Ek Maddeleri ve Özel Hükümler" style="margin-bottom:14px;">
    <div class="section-header">Teklif Ek Maddeleri ve Özel Hükümler</div>
    <div class="card-muted" style="break-inside:auto;page-break-inside:auto;">
      <ol style="margin:0;padding-left:16px;font-size:9.5px;color:#334155;line-height:1.45;">
        ${additionalClauses.map((clause) => `<li class="pdf-atomic" style="margin-bottom:4px;break-inside:avoid;page-break-inside:avoid;">${e(clause)}</li>`).join('')}
      </ol>
    </div>
  </div>
  ` : ''}

  <!-- 8. MARKA KATALOĞU VE KALİTE ÇÖZÜM ORTAKLARI (VEYA MUADİLLERİ) -->
  <div data-print-section="brand_catalog" data-print-label="8. Marka Kataloğu ve Çözüm Ortakları" style="margin-bottom:16px;">
    <div class="section-header">8. Marka Kataloğu ve Çözüm Ortakları (Veya Muadilleri)</div>
    <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:12px; padding:12px; margin-bottom:8px;">
      <div class="avoid-break" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; border-bottom:1px solid #e2e8f0; padding-bottom:6px;">
        <span style="font-size:10.5px; font-weight:800; color:#0f172a; text-transform:uppercase; font-family:sans-serif;">
          🏆 Projede Kullanılacak A-Kalite Marka Grupları
        </span>
        <span style="font-size:8.5px; font-weight:bold; background:#e0e7ff; color:#3730a3; padding:2.5px 8px; border-radius:12px; border:1px solid #c7d2fe; font-family:sans-serif;">
          ✓ Bütün Markalar "Veya Muadili" Standartlarındadır
        </span>
      </div>

      <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:8px;">
        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 100 30" style="background:#1e3a8a; border-radius:4px;">
              <text x="50" y="21" font-family="sans-serif" font-weight="900" font-size="16" fill="#ffffff" text-anchor="middle">E.C.A.</text>
              <circle cx="82" cy="15" r="3" fill="#dc2626"/>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">E.C.A. veya muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">Armatür, Batarya & Isıtma</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 110 30" style="background:#0d9488; border-radius:4px;">
              <text x="55" y="21" font-family="sans-serif" font-weight="900" font-size="15" fill="#ffffff" text-anchor="middle">ARTEMA</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">Artema veya muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">Banyo & Mutfak Armatürleri</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 100 30" style="background:#0f172a; border-radius:4px;">
              <text x="50" y="21" font-family="sans-serif" font-weight="900" font-size="16" fill="#ffffff" text-anchor="middle">VitrA</text>
              <circle cx="74" cy="12" r="2" fill="#ef4444"/>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">VitrA veya muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">Vitrifiye, Seramik & Banyo</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 100 30" style="background:#dc2626; border-radius:4px;">
              <text x="50" y="21" font-family="sans-serif" font-weight="900" font-size="16" fill="#ffffff" text-anchor="middle">KALE</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">Kale veya muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">Seramik, Çelik Kapı & Kilit</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 100 30" style="background:#e11d48; border-radius:4px;">
              <text x="50" y="21" font-family="sans-serif" font-weight="900" font-size="15" fill="#ffffff" text-anchor="middle">REHAU</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">Rehau veya muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">A Sınıfı Alman PVC Profil</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 100 30" style="background:#0284c7; border-radius:4px;">
              <text x="50" y="21" font-family="sans-serif" font-weight="900" font-size="15" fill="#ffffff" text-anchor="middle">WINSA</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">Winsa veya muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">PVC Pencere & Kapı Sistemleri</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 110 30" style="background:#2563eb; border-radius:4px;">
              <text x="55" y="20" font-family="sans-serif" font-weight="900" font-size="13" fill="#ffffff" text-anchor="middle">ŞİŞECAM</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">Şişecam veya muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">Isıcam Konfor Çift Cam</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 100 30" style="background:#0369a1; border-radius:4px;">
              <text x="50" y="20" font-family="sans-serif" font-weight="900" font-size="14" fill="#ffffff" text-anchor="middle">GEBERIT</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">Geberit veya muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">Gömme Rezervuar & Tesisat</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 120 30" style="background:#4f46e5; border-radius:4px;">
              <text x="60" y="20" font-family="sans-serif" font-weight="900" font-size="11" fill="#ffffff" text-anchor="middle">KÜTAHYA SERAMİK</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">Kütahya Seramik / muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">Porselen & Granit Kaplama</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 125 30" style="background:#059669; border-radius:4px;">
              <text x="62" y="20" font-family="sans-serif" font-weight="900" font-size="10" fill="#ffffff" text-anchor="middle">ÇANAKKALE SERAMİK</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">Çanakkale Seramik / muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">Zemin & Duvar Kaplamaları</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 100 30" style="background:#0284c7; border-radius:4px;">
              <text x="50" y="21" font-family="sans-serif" font-weight="900" font-size="15" fill="#ffffff" text-anchor="middle">DAIKIN</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">Daikin veya muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">Inverter Klima & Soğutma</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 120 30" style="background:#dc2626; border-radius:4px;">
              <text x="60" y="20" font-family="sans-serif" font-weight="900" font-size="11" fill="#ffffff" text-anchor="middle">MITSUBISHI</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">Mitsubishi veya muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">İklimlendirme & Isı Pompası</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 120 30" style="background:#ea580c; border-radius:4px;">
              <text x="60" y="20" font-family="sans-serif" font-weight="900" font-size="11" fill="#ffffff" text-anchor="middle">VIESSMANN</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">Viessmann / Vaillant veya muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">Yoğuşmalı Kombi & Isıtma</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 100 30" style="background:#15803d; border-radius:4px;">
              <text x="50" y="21" font-family="sans-serif" font-weight="900" font-size="16" fill="#ffffff" text-anchor="middle">DESİ</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">DESİ / Kale Kilit / muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">Motorlu Akıllı Kilit Sistemleri</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 100 30" style="background:#b45309; border-radius:4px;">
              <text x="50" y="20" font-family="sans-serif" font-weight="900" font-size="14" fill="#ffffff" text-anchor="middle">SOMFY</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">Somfy / Audio veya muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">Akıllı Ev & İnterkom Sistemleri</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 100 30" style="background:#4338ca; border-radius:4px;">
              <text x="50" y="21" font-family="sans-serif" font-weight="900" font-size="16" fill="#ffffff" text-anchor="middle">KONE</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">KONE / Schindler veya muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">Sessiz Otomatik Asansör</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 110 30" style="background:#0f766e; border-radius:4px;">
              <text x="55" y="21" font-family="sans-serif" font-weight="900" font-size="15" fill="#ffffff" text-anchor="middle">AKSA</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">Aksa Jeneratör / muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">Otomatik Dizel Jeneratör & ATS</div>
        </div>

        <div class="pdf-atomic" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:8px; text-align:center;">
          <div style="height:26px; display:flex; align-items:center; justify-content:center; margin-bottom:4px;">
            <svg width="85" height="22" viewBox="0 0 110 30" style="background:#334155; border-radius:4px;">
              <text x="55" y="20" font-family="sans-serif" font-weight="900" font-size="13" fill="#ffffff" text-anchor="middle">LAMAR</text>
            </svg>
          </div>
          <div style="font-size:9px; font-weight:bold; color:#0f172a; font-family:sans-serif;">Lamar Porselen / muadili</div>
          <div style="font-size:7.5px; color:#64748b; font-family:sans-serif;">12-15mm Porselen Tezgah</div>
        </div>
      </div>

      <div class="avoid-break" style="margin-top:10px; padding:8px 10px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; font-size:8.5px; color:#1e40af; line-height:1.45; font-family:sans-serif;">
        <strong>📌 Noter Onaylı Şartname Beyanı:</strong> Teklif dosyasında ve şartnamede ismi geçen tüm markalar veya dengi teknik standartlara sahip 1. sınıf TSE / CE / ISO belgeli muadilleri imalat sürecinde yüklenici firma tarafından kullanılacaktır. Marka seçimlerinde stok durumu, tedarik imkanları ve mimari uyum esas alınır.
      </div>
    </div>
  </div>

  <!-- 9. YETKİLİ İMZA VE KAŞE PROTOKOLÜ -->
  ${presentation.showContractorSignature ? `
  <div data-print-section="signatures" data-print-label="9. Yetkili İmza ve Kaşe Protokolü" class="avoid-break" style="margin-top:16px;border-top:2px solid #0f172a;padding-top:14px;">
    <div class="grid-2">
      <div style="text-align:center;border-right:1px dashed #cbd5e1;padding-right:16px;">
        <div style="font-weight:bold;font-size:11px;color:#0f172a;">ARSA SAHİPLERİ / BİNA YÖNETİMİ</div>
        <div style="color:#64748b;font-size:9.5px;margin:2px 0 6px 0;">Kat Malikleri Kurulu / Temsilci Heyeti</div>

        ${isDualOffer && dualOffer ? `
        <div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:6px;padding:5px 8px;margin:0 auto 10px auto;font-size:8.5px;text-align:left;display:inline-block;">
          <strong style="color:#1e293b;display:block;margin-bottom:3px;text-align:center;">Muvafakat Edilen Teklif Paketi:</strong>
          <div style="display:flex;gap:12px;justify-content:center;">
            <label style="display:flex;align-items:center;gap:3px;color:#334155;">
              <span style="display:inline-block;width:10px;height:10px;border:1.5px solid #64748b;border-radius:2px;"></span>
              1. Seçenek (${e(dualOffer.baseTitle)})
            </label>
            <label style="display:flex;align-items:center;gap:3px;color:#6d28d9;font-weight:bold;">
              <span style="display:inline-block;width:10px;height:10px;border:1.5px solid #7c3aed;border-radius:2px;"></span>
              2. Seçenek (${e(dualOffer.plusTitle)})
            </label>
          </div>
        </div>
        ` : ''}

        <div style="height:28px;border-bottom:1px solid #94a3b8;margin:0 24px 6px 24px;"></div>
        <div style="color:#64748b;font-size:9px;">(İmza / Tarih / TC)</div>
      </div>

      <div style="text-align:center;padding-left:16px;position:relative;">
        <div style="font-weight:bold;font-size:11px;color:#0f172a;">YÜKLENİCİ FİRMA KAŞE / İMZA</div>
        <div style="font-size:9.5px;color:#475569;margin:2px 0 4px 0;font-weight:600;">${vis.showLegal ? compLegalEsc : compNameEsc}</div>

        <div style="display:flex;justify-content:center;gap:14px;align-items:center;min-height:48px;position:relative;">
          ${vis.showStamp && compStampEsc ? `
            <img src="${compStampEsc}" alt="Kaşe/İmza" style="max-height:52px;object-fit:contain;position:absolute;z-index:2;opacity:0.9;" />
          ` : ''}
          ${vis.showFirstAuth ? `
          <div style="position:relative;z-index:1;">
            <div style="font-weight:bold;color:#0f172a;font-size:10.5px;">${compAuthEsc}</div>
            <div style="font-size:9px;color:#4338ca;font-weight:600;">${compAuthTitleEsc}</div>
            ${vis.showFirstAuthChamber && compAuthChamberEsc ? `<div style="font-size:8.5px;color:#64748b;font-family:monospace;">${compAuthChamberEsc}</div>` : ''}
          </div>
          ` : ''}
          ${vis.showSecondAuth && compAuth2Esc ? `
          <div style="position:relative;z-index:1;border-left:1px solid #e2e8f0;padding-left:10px;">
            <div style="font-weight:bold;color:#0f172a;font-size:10.5px;">${compAuth2Esc}</div>
            <div style="font-size:9px;color:#065f46;font-weight:600;">${compAuthTitle2Esc}</div>
            ${vis.showSecondAuthChamber && compAuthChamber2Esc ? `<div style="font-size:8.5px;color:#64748b;font-family:monospace;">${compAuthChamber2Esc}</div>` : ''}
          </div>
          ` : ''}
        </div>
        <div style="height:12px;border-bottom:1px solid #94a3b8;margin:2px 24px 6px 24px;"></div>
        <div style="color:#64748b;font-size:9px;">Tarih: ${e(identity.proposalDateFormatted)} • Teklif No: ${e(identity.proposalNumber)} (v${identity.version})</div>
      </div>
    </div>
  </div>` : ''}
        </td>
      </tr>
    </tbody>
  </table>
</body>
</html>`;
}

/**
 * Geriye dönük uyumlu giriş noktası: ProjectParams + CalculationResult'ı önce
 * güvenli CustomerOfferPayload sınırından geçirir, ardından HTML üretir.
 */
export function generateOfferHtml(
  params: ProjectParams,
  res: CalculationResult,
  _showDrawings: boolean = false,
  companyProfile?: CompanyProfile,
  uploadedImages?: Array<{ url: string; caption?: string }>
): string {
  const payload = buildCustomerOfferPayload(params, res, companyProfile, uploadedImages);
  return generateOfferHtmlFromPayload(payload);
}
