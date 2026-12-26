import { describe,it,expect } from 'vitest';
import { DEFAULT_PARAMS,calculateProject } from './calculatorEngine';
import {
buildContractDocumentModel,
renderContractDocumentHtml,
resolveContractConfig,
} from './contractDocumentEngine';
import { extractPrintSections,applyPrintSectionFilter } from './printDocumentSections';
import { ProjectParams } from '../types';

function createBaseParams(overrides: Partial<ProjectParams> = {}): ProjectParams {
  const base: ProjectParams = {
    ...DEFAULT_PARAMS,
    projectName: 'Kadıköy Yenileme Projesi',
    projectAddress: 'Kadıköy / İstanbul',
    landArea: 480,
    baseBuildArea: 190,
    floorCount: 5,
    flatsPerFloor: 2,
    ...overrides,
  };
  const res = calculateProject(base);
  const flats =
    overrides.flats ??
    Array.from({ length: res.flatCount }, (_, i) => ({
      id: i + 1,
      name: `Malik ${i + 1}`,
      tc: '12345678901',
      area: 95,
      downPayment: 100000,
      useTransformationCredit: false,
      flatType: 'standard' as const,
      floorNumber: Math.floor(i / 2) + 1,
    }));
  return { ...base, flats };
}

describe('contractDocumentEngine', () => {
  it('resolves sensible defaults and derives court name from projectAddress', () => {
    const params = createBaseParams({ projectAddress: 'Bağdat Cad. No:12 / Kadıköy' });
    const cfg = resolveContractConfig(params);
    expect(cfg.evacuationDays).toBe(30);
    expect(cfg.warrantyStructureYears).toBe(20);
    expect(cfg.warrantyFinishYears).toBe(5);
    expect(cfg.warrantyMechanicalYears).toBe(2);
    expect(cfg.delayPenaltyMode).toBe('market_rent');
    expect(cfg.authorizedCourt).toBe('Kadıköy');
    expect(cfg.deedTransferStages).toEqual([20, 30, 25, 15, 10]);
  });

  it('re-indexes article numbers contiguously when optional clauses are disabled and custom clauses are added', () => {
    const params = createBaseParams({
      contractConfig: {
        evacuationDays: 45,
        delayPenaltyMode: 'fixed_monthly',
        delayPenaltyAmount: 35000,
        warrantyStructureYears: 25,
        authorizedCourt: 'İstanbul Anadolu',
        disabledArticleIds: ['evacuation', 'ohs_sgk', 'parties'], // parties is required -> must stay enabled
        customClauses: [
          {
            id: 'c1',
            title: 'Asansör ve Kombi Markası',
            body: 'Asansör Schindler, kombi Vaillant marka olacaktır.',
          },
        ],
      },
    });
    const results = calculateProject(params);
    const model = buildContractDocumentModel(params, results);

    // Required article 'parties' cannot be disabled
    const parties = model.allArticles.find((a) => a.id === 'parties');
    expect(parties?.enabled).toBe(true);
    expect(parties?.articleNumber).toBe(1);

    // Optional disabled articles have null number
    expect(model.allArticles.find((a) => a.id === 'evacuation')?.enabled).toBe(false);
    expect(model.allArticles.find((a) => a.id === 'evacuation')?.articleNumber).toBeNull();

    // Enabled articles must be numbered 1..N contiguously with zero gaps
    const enabledNumbers = model.allArticles
      .filter((a) => a.enabled)
      .map((a) => a.articleNumber);
    expect(enabledNumbers).toEqual(
      Array.from({ length: enabledNumbers.length }, (_, idx) => idx + 1)
    );

    // Custom terms appear in rendered HTML
    const html = renderContractDocumentHtml(model);
    expect(html).toContain('35.000 TL');
    expect(html).toContain('25 Yıl Garanti');
    expect(html).toContain('İstanbul Anadolu Mahkemeleri ve İcra Daireleri');
    expect(html).toContain('ASANSÖR VE KOMBİ MARKASI');
    expect(html).toContain('Schindler');
  });

  it('syncs contractorShare model and custom deed transfer stages into both model and A4 HTML', () => {
    const params = createBaseParams({
      projectModel: 'contractorShare',
      contractorFlatIds: [1, 2],
      contractConfig: {
        deedTransferStages: [15, 25, 30, 20, 10],
      },
    });
    const results = calculateProject(params);
    const model = buildContractDocumentModel(params, results);
    const html = renderContractDocumentHtml(model);

    expect(model.isContractorShare).toBe(true);
    expect(model.contractTitle).toContain('ARSA PAYI KARŞILIĞI');
    expect(html).toContain('1. Aşama (%15):');
    expect(html).toContain('5. Aşama (%10 — İskân Teminatı):');
    expect(html).toContain('Müteahhit Uhdesinde');
  });

  it('syncs payment plan type (installments / hybrid / stages) accurately', () => {
    const params = createBaseParams({
      paymentPlanType: 'installments',
      installmentCount: 24,
    });
    const results = calculateProject(params);
    const model = buildContractDocumentModel(params, results);
    const html = renderContractDocumentHtml(model);

    expect(model.paymentPlanSummaryLabel).toContain('24 Ay');
    expect(html).toContain('24 eşit aylık taksite');
  });

  it('produces printable HTML with selectable data-print-section blocks', () => {
    const params = createBaseParams();
    const results = calculateProject(params);
    const html = renderContractDocumentHtml(buildContractDocumentModel(params, results));
    const sections = extractPrintSections(html);

    expect(sections.map((s) => s.id)).toContain('header');
    expect(sections.map((s) => s.id)).toContain('bolum_1');
    expect(sections.map((s) => s.id)).toContain('ek1_tablo');
    expect(sections.map((s) => s.id)).toContain('signatures');

    const filtered = applyPrintSectionFilter(html, ['ek1_tablo']);
    expect(filtered).toContain('[data-print-section="ek1_tablo"] { display: none !important;');
    expect(filtered).toContain('BÖLÜM I: TARAFLAR');
  });

  it('uses 10/25/30/25/10 stage defaults and renders parkingFeeMode and securityRetentionPercent clauses', () => {
    const paramsIncluded = createBaseParams({
      parkingFeeMode: 'included',
      contractConfig: {
        securityRetentionPercent: 5,
      },
    });
    const resIncluded = calculateProject(paramsIncluded);
    const modelIncluded = buildContractDocumentModel(paramsIncluded, resIncluded);
    const htmlIncluded = renderContractDocumentHtml(modelIncluded);

    expect(modelIncluded.paymentPlanSummaryLabel).toBe(
      '5 Aşamalı Hakediş (%10/%25/%30/%25/%10)'
    );
    expect(htmlIncluded).toContain('Otopark Bedeli Sorumluluğu');
    expect(htmlIncluded).toContain('teklif bedeline dahil olup');
    expect(htmlIncluded).toContain('%5 oranında kesin teminat kesintisi');

    const paramsExcluded = createBaseParams({
      parkingFeeMode: 'excluded',
    });
    const htmlExcluded = renderContractDocumentHtml(
      buildContractDocumentModel(paramsExcluded, calculateProject(paramsExcluded))
    );
    expect(htmlExcluded).toContain('yapım bedeli dışında olup');
  });

  it('preserves existing article numbers/titles, merges legal protections, adds missing clauses, and includes per-page draft disclaimer note', () => {
    const params = createBaseParams({
      projectAddress: 'Kadıköy / İstanbul',
      landArea: 480,
      quality: 'luxury',
    });
    const results = calculateProject(params);
    const model = buildContractDocumentModel(params, results);
    const html = renderContractDocumentHtml(model);

    // Existing core article order/numbers preserved
    const byId = (id: string) => model.allArticles.find((a) => a.id === id);
    expect(byId('parties')?.articleNumber).toBe(1);
    expect(byId('subject')?.articleNumber).toBe(2);
    expect(byId('financial_terms')?.articleNumber).toBe(3);
    expect(byId('evacuation')?.articleNumber).toBe(8);
    expect(byId('delivery_and_penalty')?.articleNumber).toBe(9);
    expect(byId('force_majeure')?.articleNumber).toBe(10);
    expect(byId('warranties')?.articleNumber).toBe(12);
    expect(byId('disputes')?.articleNumber).toBe(14);

    // New clauses appended with contiguous numbering
    expect(byId('zoning_basis_ykb')?.articleNumber).toBe(15);
    expect(byId('past_debts_and_encumbrances')?.articleNumber).toBe(16);
    expect(byId('demolition_anomalies')?.articleNumber).toBe(17);
    expect(byId('price_adjustment_balance')?.articleNumber).toBe(18);
    expect(byId('unlicensed_request_ban')?.articleNumber).toBe(19);
    expect(byId('termination_notice')?.articleNumber).toBe(20);
    expect(byId('mandatory_annexes')?.articleNumber).toBe(21);

    // Key legal references & dynamic bindings
    expect(html).toContain('3194 sayılı İmar Kanunu Geçici 16. maddesi');
    expect(html).toContain('Yapı Kayıt Belgeleri (YKB)');
    expect(html).toContain('madde 32 ve 42');
    expect(html).toContain('TÜİK İnşaat Maliyet Endeksi (İME)');
    expect(html).toContain('5237 sayılı Türk Ceza Kanunu madde 184');
    expect(html).toContain('30 (otuz) günlük yazılı ihtarname');
    expect(html).toContain('İstanbul (Çağlayan) Mahkemeleri ve İcra Daireleri');
    expect(html).toContain('480 m²');
    expect(html).toContain('Lüks malzeme segmenti');
    expect(html).toContain('Ek-A:');
    expect(html).toContain('Ek-B:');
    expect(html).toContain('Ek-C:');

    // Exact per-page footer disclaimer metadata + repeating tfoot
    const expectedNote =
      'Bu metin ön taslaktır; noter imzası öncesi gayrimenkul hukuku çalışan bir avukatın son kontrolü önerilir.';
    expect(html).toContain(`<meta name="pdf-footer-disclaimer" content="${expectedNote}">`);
    expect(html).toContain('<tfoot class="doc-running-foot">');
    expect(html).toContain(expectedNote);
  });
});
