import { describe, it, expect } from 'vitest';
import {
  extractPrintSections,
  applyPrintSectionFilter,
} from './printDocumentSections';
import { generateOfferHtml } from './offerReportExport';
import { buildContractDocumentModel, renderContractDocumentHtml } from './contractDocumentEngine';
import { calculateProject, DEFAULT_PARAMS } from './calculatorEngine';

describe('printDocumentSections', () => {
  const sampleHtml = `<!DOCTYPE html>
<html lang="tr">
<head><meta charset="UTF-8"><title>Test Belgesi</title></head>
<body>
  <section data-print-section="header" data-print-label="Firma Anteti" data-print-required="true">
    <h1>Antet</h1>
  </section>
  <section data-print-section="financials" data-print-label="Finansal Tablo">
    <p>1.250.000 TL</p>
  </section>
  <section data-print-section="signatures" data-print-label="İmza Bloğu">
    <p>Yetkili İmza</p>
  </section>
</body>
</html>`;

  it('extracts ordered print sections with labels and required flags', () => {
    const sections = extractPrintSections(sampleHtml);
    expect(sections).toHaveLength(3);
    expect(sections[0]).toEqual({
      id: 'header',
      label: 'Firma Anteti',
      required: true,
      defaultIncluded: true,
    });
    expect(sections[1]).toEqual({
      id: 'financials',
      label: 'Finansal Tablo',
      required: false,
      defaultIncluded: true,
    });
    expect(sections[2]).toEqual({
      id: 'signatures',
      label: 'İmza Bloğu',
      required: false,
      defaultIncluded: true,
    });
  });

  it('returns identical HTML when no sections are hidden', () => {
    expect(applyPrintSectionFilter(sampleHtml, [])).toBe(sampleHtml);
  });

  it('hides selected sections consistently in filtered HTML output', () => {
    const filtered = applyPrintSectionFilter(sampleHtml, ['financials']);
    expect(filtered).toContain('data-print-section="header"');
    expect(filtered).toContain('data-print-section="signatures"');
    expect(filtered).toContain('[data-print-section="financials"] { display: none !important;');
  });

  it('tags customer offer HTML with selectable print sections', () => {
    const results = calculateProject(DEFAULT_PARAMS);
    const html = generateOfferHtml(DEFAULT_PARAMS, results);
    const sections = extractPrintSections(html);
    const ids = sections.map((s) => s.id);

    expect(ids).toContain('header');
    expect(ids).toContain('financial_summary');
    expect(ids).toContain('brand_catalog');
    expect(sections.find((s) => s.id === 'header')?.required).toBe(true);
  });

  it('tags official contract HTML with selectable print sections including optional Madde 12', () => {
    const params = {
      ...DEFAULT_PARAMS,
      customContractNotes: 'Özel teslim şartı: Bahçe peyzajı dahildir.',
    };
    const results = calculateProject(params);
    const html = renderContractDocumentHtml(buildContractDocumentModel(params, results));
    const sections = extractPrintSections(html);
    const ids = sections.map((s) => s.id);

    expect(ids).toEqual([
      'header',
      'bolum_1',
      'bolum_2',
      'bolum_3',
      'bolum_4',
      'ozel_sartlar',
      'ek1_tablo',
      'signatures',
    ]);
    expect(sections.find((s) => s.id === 'header')?.required).toBe(true);
  });
});
