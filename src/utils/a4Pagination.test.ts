import { describe, it, expect } from 'vitest';
import { A4_MM, A4_PX, computeSmartPageSlices } from './a4Pagination';
import { calculateProject, DEFAULT_PARAMS } from './calculatorEngine';
import { generateOfferHtml } from './offerReportExport';
import { buildContractDocumentModel, renderContractDocumentHtml } from './contractDocumentEngine';

describe('a4Pagination', () => {
  it('defines consistent A4 portrait geometry (210x297mm, 14/12/16mm margins, 186x267mm usable)', () => {
    expect(A4_MM.width).toBe(210);
    expect(A4_MM.height).toBe(297);
    expect(A4_MM.contentWidth).toBe(186);
    expect(A4_MM.contentHeight).toBe(267);
    expect(A4_PX.contentWidth).toBeGreaterThanOrEqual(700);
    expect(A4_PX.contentWidth).toBeLessThanOrEqual(706);
  });

  it('never cuts an atomic block or table row straddling a page boundary', () => {
    const slices = computeSmartPageSlices({
      totalHeight: 1600,
      pageContentHeight: 1000,
      atomicBlocks: [
        { top: 0, bottom: 300 },
        { top: 320, bottom: 720 },
        // Straddles y=1000 boundary -> must move whole block to page 2
        { top: 920, bottom: 1120 },
        { top: 1140, bottom: 1580 },
      ],
    });

    expect(slices).toHaveLength(2);
    expect(slices[0].startY).toBe(0);
    // Page 1 ends strictly BEFORE the straddling block (920)
    expect(slices[0].endY).toBeLessThanOrEqual(920);
    expect(slices[1].startY).toBe(slices[0].endY);
    expect(slices[1].endY).toBe(1600);
  });

  it('pulls orphaned headings onto the next page together with their content', () => {
    const slices = computeSmartPageSlices({
      totalHeight: 1500,
      pageContentHeight: 1000,
      atomicBlocks: [
        { top: 0, bottom: 860 },
        // Heading at 880..910 right before straddling card 920..1120
        { top: 880, bottom: 910, keepWithNext: true },
        { top: 920, bottom: 1120 },
        { top: 1140, bottom: 1480 },
      ],
    });

    expect(slices).toHaveLength(2);
    // Both the heading (880) and its card (920) start cleanly on Page 2
    expect(slices[0].endY).toBeLessThanOrEqual(880);
    expect(slices[1].startY).toBeLessThanOrEqual(880);
  });

  it('respects forced page breaks (e.g. cover/intro pages) without emitting blank pages', () => {
    const slices = computeSmartPageSlices({
      totalHeight: 1850,
      pageContentHeight: 1000,
      atomicBlocks: [
        { top: 0, bottom: 910 },
        { top: 920, bottom: 1830 },
      ],
      forcedBreaksAfter: [915],
    });

    expect(slices).toHaveLength(2);
    expect(slices[0]).toEqual({ startY: 0, endY: 915, pageNumber: 1, usesRepeatingHeader: false });
    expect(slices[1]).toEqual({ startY: 915, endY: 1850, pageNumber: 2, usesRepeatingHeader: false });
  });

  it('reserves repeating header height on every non-cover page while skipping own-header cover pages', () => {
    const slices = computeSmartPageSlices({
      totalHeight: 2600,
      pageContentHeight: 1000,
      atomicBlocks: [
        { top: 0, bottom: 900 },
        { top: 920, bottom: 1700 },
        { top: 1720, bottom: 2560 },
      ],
      forcedBreaksAfter: [910],
      repeatingHeaderReservePx: 120,
      headerAlreadyInFirstFlowPage: false,
      ownHeaderRanges: [{ top: 0, bottom: 905 }],
    });

    // Cover page keeps its own full-page header (no duplicate repeating letterhead)
    expect(slices[0].usesRepeatingHeader).toBe(false);
    expect(slices[0].endY).toBe(910);

    // Every regular page after the cover stamps the repeating corporate letterhead and budgets 1000 - 120 = 880px
    expect(slices.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < slices.length; i++) {
      expect(slices[i].usesRepeatingHeader).toBe(true);
      expect(slices[i].endY - slices[i].startY).toBeLessThanOrEqual(880);
    }
  });

  it('accounts for header already present in first main flow page during live preview', () => {
    const slices = computeSmartPageSlices({
      totalHeight: 2100,
      pageContentHeight: 1000,
      atomicBlocks: [],
      repeatingHeaderReservePx: 120,
      headerAlreadyInFirstFlowPage: true,
    });

    // Page 1 uses full 1000px because the antet DOM node is already measured inside Page 1
    expect(slices[0].usesRepeatingHeader).toBe(true);
    expect(slices[0].endY).toBe(1000);
    // Page 2+ reserves 120px for the repeating antet -> max 880px of body flow per page
    expect(slices[1].usesRepeatingHeader).toBe(true);
    expect(slices[1].endY - slices[1].startY).toBeLessThanOrEqual(880);
    expect(slices[2].usesRepeatingHeader).toBe(true);
  });

  it('ensures Offer and Contract HTML share identical 14/12/16mm A4 margins, anti-split CSS, and repeating corporate letterhead', () => {
    const res = calculateProject(DEFAULT_PARAMS);
    const offerHtml = generateOfferHtml(
      { ...DEFAULT_PARAMS, showIntroPresentation: true, showCompanyHistory: true },
      res
    );
    const contractHtml = renderContractDocumentHtml(buildContractDocumentModel(DEFAULT_PARAMS, res));

    for (const html of [offerHtml, contractHtml]) {
      expect(html).toContain('size: A4 portrait;');
      expect(html).toContain('margin: 14mm 12mm 16mm 12mm;');
      expect(html).toContain('padding: 14mm 12mm 16mm 12mm;');
      expect(html).toContain('@media print');
      expect(html).toContain('break-after: avoid !important');
      expect(html).toContain('thead { display: table-header-group; }');
      expect(html).toContain('<table class="doc-page-layout">');
      expect(html).toContain('<thead class="doc-running-head">');
      expect(html).toContain('data-repeating-header="true"');
      expect(html).toContain('tr:not(.doc-layout-row)');
    }

    // Cover pages have safe min-height inside 267mm usable height + forced page-break & own-header markers
    expect(offerHtml).toContain('data-page-break-after="true"');
    expect(offerHtml).toContain('data-has-own-header="true"');
    expect(offerHtml).not.toContain('min-height: 250mm');

    // Contract Ek-1 uses fixed 10-column colgroup to prevent A4 horizontal overflow
    expect(contractHtml).toContain('table-layout: fixed;');
    expect(contractHtml).toContain('<colgroup>');
  });
});
