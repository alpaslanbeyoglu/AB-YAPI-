/**
 * Standard A4 Portrait Geometry & Smart Non-Cutting Pagination Engine.
 *
 * Shared across:
 *  - Live A4 Preview (`Stage8OutputHubPanel` & `PrintPreviewModal`)
 *  - Print output (`printHtmlContent` & `@page`)
 *  - PDF export (`exportHtmlToPdf` / `exportElementToPdf`)
 *
 * Ensures identical content width (186mm), margins (14mm top / 12mm sides / 16mm bottom),
 * repeating corporate letterhead (antet) height budgeting on every page,
 * and clean page breaks that NEVER slice cards, headings, table rows, images, or clauses in half.
 */

export const A4_MM = {
  width: 210,
  height: 297,
  marginTop: 14,
  marginRight: 12,
  marginBottom: 16,
  marginLeft: 12,
  contentWidth: 210 - 12 - 12, // 186mm
  contentHeight: 297 - 14 - 16, // 267mm
} as const;

export const PX_PER_MM = 96 / 25.4; // ~3.779527559 px/mm

export const A4_PX = {
  width: A4_MM.width * PX_PER_MM, // ~793.7px
  height: A4_MM.height * PX_PER_MM, // ~1122.5px
  marginTop: A4_MM.marginTop * PX_PER_MM, // ~52.9px
  marginRight: A4_MM.marginRight * PX_PER_MM, // ~45.4px
  marginBottom: A4_MM.marginBottom * PX_PER_MM, // ~60.5px
  marginLeft: A4_MM.marginLeft * PX_PER_MM, // ~45.4px
  contentWidth: Math.round(A4_MM.contentWidth * PX_PER_MM), // 703px
  contentHeight: Math.round(A4_MM.contentHeight * PX_PER_MM), // 1009px
} as const;

export interface AtomicLayoutBlock {
  top: number;
  bottom: number;
  /** Headings that should never sit orphaned at the bottom of a page */
  keepWithNext?: boolean;
}

export interface VerticalRange {
  top: number;
  bottom: number;
}

export interface PageSlice {
  startY: number;
  endY: number;
  pageNumber: number;
  /** True when the repeating corporate letterhead should be stamped on this page */
  usesRepeatingHeader: boolean;
}

export interface SmartPaginationInput {
  totalHeight: number;
  pageContentHeight: number;
  atomicBlocks: AtomicLayoutBlock[];
  forcedBreaksAfter?: number[];
  /**
   * Height (in DOM px) reserved on every page that stamps the repeating corporate letterhead.
   * For PDF mode (where the header DOM node is hidden and stamped on every non-cover page),
   * set `repeatingHeaderReservePx` AND `headerAlreadyInFirstFlowPage = false`.
   * For Live Preview mode (where the header DOM node sits inside the first main content page),
   * set `repeatingHeaderReservePx` AND `headerAlreadyInFirstFlowPage = true`.
   */
  repeatingHeaderReservePx?: number;
  headerAlreadyInFirstFlowPage?: boolean;
  /** Y ranges of cover/intro pages that already carry their own full-page letterhead */
  ownHeaderRanges?: VerticalRange[];
}

function isInsideOwnHeaderRange(y: number, ranges: VerticalRange[]): boolean {
  return ranges.some((r) => y >= r.top - 4 && y < r.bottom - 8);
}

/**
 * Computes optimal non-cutting vertical page slices for a rendered document.
 *
 * Rules:
 *  1. Respects explicit forced page breaks (`page-break-after: always` / `data-page-break-after="true"`).
 *  2. Accounts for repeating corporate letterhead height on every non-cover page.
 *  3. Never splits an atomic block (`tr`, `.avoid-break`, `.card`, `img`, clause block) whose height fits on a page.
 *  4. Never leaves a heading (`keepWithNext: true`) orphaned at the bottom of a page.
 *  5. Skips tiny trailing gaps (< 4px) so blank trailing pages are never emitted.
 */
export function computeSmartPageSlices(input: SmartPaginationInput): PageSlice[] {
  const totalHeight = Math.max(0, Math.ceil(input.totalHeight));
  const fullPageH = Math.max(100, Math.floor(input.pageContentHeight));
  const headerReserve = Math.max(
    0,
    Math.min(Math.floor(fullPageH * 0.35), Math.ceil(input.repeatingHeaderReservePx || 0))
  );
  const headerInFirstFlow = Boolean(input.headerAlreadyInFirstFlowPage);
  const ownHeaderRanges = (input.ownHeaderRanges || []).filter(
    (r) => Number.isFinite(r.top) && Number.isFinite(r.bottom) && r.bottom > r.top + 10
  );

  if (totalHeight <= 0) {
    return [
      {
        startY: 0,
        endY: fullPageH,
        pageNumber: 1,
        usesRepeatingHeader: headerReserve > 0 && !headerInFirstFlow,
      },
    ];
  }

  const effectiveMinPageH = Math.max(100, fullPageH - headerReserve);
  const maxAtomicHeight = effectiveMinPageH * 0.95;

  const blocks = input.atomicBlocks
    .filter(
      (b) =>
        Number.isFinite(b.top) &&
        Number.isFinite(b.bottom) &&
        b.bottom > b.top + 1 &&
        b.bottom - b.top <= maxAtomicHeight
    )
    .sort((a, b) => a.top - b.top);

  const forcedBreaks = Array.from(
    new Set(
      (input.forcedBreaksAfter || [])
        .filter((y) => Number.isFinite(y) && y > 8 && y < totalHeight - 4)
        .map((y) => Math.round(y))
    )
  ).sort((a, b) => a - b);

  const slices: PageSlice[] = [];
  let cursorY = 0;
  let guard = 0;
  let sawFirstRegularFlowPage = false;
  const MAX_PAGES = 120;

  while (cursorY < totalHeight - 3 && guard < MAX_PAGES) {
    guard += 1;
    const isOwnHeaderPage = isInsideOwnHeaderRange(cursorY, ownHeaderRanges);
    let usesRepeatingHeader = false;
    let pageH = fullPageH;

    if (!isOwnHeaderPage && headerReserve > 0) {
      if (!sawFirstRegularFlowPage && headerInFirstFlow) {
        // Live preview mode: first regular content page already contains the header in DOM flow
        usesRepeatingHeader = true;
        pageH = fullPageH;
      } else {
        usesRepeatingHeader = true;
        pageH = Math.max(120, fullPageH - headerReserve);
      }
      sawFirstRegularFlowPage = true;
    }

    const rawEnd = Math.min(cursorY + pageH, totalHeight);

    // 1. Check for any forced break strictly inside the current page range
    const forcedInPage = forcedBreaks.find((y) => y > cursorY + 8 && y <= rawEnd + 6);
    if (forcedInPage !== undefined && forcedInPage <= totalHeight) {
      const clampedForced = Math.min(forcedInPage, rawEnd);
      slices.push({
        startY: cursorY,
        endY: clampedForced,
        pageNumber: slices.length + 1,
        usesRepeatingHeader,
      });
      cursorY = clampedForced;
      continue;
    }

    // 2. If remaining content fits cleanly on this final page, finish immediately
    if (rawEnd >= totalHeight - 3) {
      slices.push({
        startY: cursorY,
        endY: totalHeight,
        pageNumber: slices.length + 1,
        usesRepeatingHeader,
      });
      break;
    }

    // 3. Find atomic blocks straddling rawEnd and pull the cut above the highest straddling block
    let candidateEnd = rawEnd;
    const minProgressY = cursorY + pageH * 0.2;

    for (let pass = 0; pass < 4; pass++) {
      let earliestStraddleTop = candidateEnd;
      for (const b of blocks) {
        if (b.top >= candidateEnd) break;
        if (b.top > cursorY + 4 && b.bottom > candidateEnd + 1) {
          if (b.top < earliestStraddleTop) {
            earliestStraddleTop = b.top;
          }
        }
      }

      if (earliestStraddleTop < candidateEnd && earliestStraddleTop >= minProgressY) {
        candidateEnd = Math.floor(earliestStraddleTop);
      } else {
        break;
      }
    }

    // 4. Prevent orphan headings right above candidateEnd
    for (let pass = 0; pass < 3; pass++) {
      let pulledForHeading = false;
      for (const b of blocks) {
        if (!b.keepWithNext) continue;
        if (b.top >= candidateEnd) break;
        if (b.top > minProgressY && b.bottom <= candidateEnd + 2 && candidateEnd - b.top <= 115) {
          const hasSubstantialContentAfter = blocks.some(
            (other) =>
              !other.keepWithNext &&
              other.top >= b.bottom - 2 &&
              other.bottom <= candidateEnd + 1 &&
              other.bottom - other.top >= 36
          );
          if (!hasSubstantialContentAfter) {
            candidateEnd = Math.floor(b.top);
            pulledForHeading = true;
            break;
          }
        }
      }
      if (!pulledForHeading) break;
    }

    // 5. Pull back a small breathing buffer (2px) if safe so borders don't get clipped
    if (candidateEnd > cursorY + 12 && candidateEnd < rawEnd) {
      candidateEnd = Math.max(cursorY + 10, candidateEnd - 2);
    }

    if (candidateEnd <= cursorY + 8) {
      candidateEnd = rawEnd;
    }

    slices.push({
      startY: cursorY,
      endY: candidateEnd,
      pageNumber: slices.length + 1,
      usesRepeatingHeader,
    });
    cursorY = candidateEnd;
  }

  return slices.length > 0
    ? slices
    : [
        {
          startY: 0,
          endY: totalHeight,
          pageNumber: 1,
          usesRepeatingHeader: headerReserve > 0,
        },
      ];
}

const ATOMIC_SELECTOR = [
  '.avoid-break',
  '.pdf-atomic',
  'tr',
  '.card',
  '.card-muted',
  '.card-dark',
  'img',
  'h1',
  'h2',
  'h3',
  'h4',
  '.section-header',
].join(', ');

const HEADING_TAGS = new Set(['H1', 'H2', 'H3', 'H4']);

/**
 * Finds the repeating corporate letterhead element in a printable document, if eligible.
 */
export function findRepeatingHeaderElement(
  doc: Document,
  container: HTMLElement
): HTMLElement | null {
  const explicit = container.querySelector<HTMLElement>('[data-repeating-header="true"]');
  if (explicit) {
    const cs = (doc.defaultView || window).getComputedStyle(explicit);
    if (cs.display !== 'none' && cs.visibility !== 'hidden') return explicit;
  }
  const sectionHeader = container.querySelector<HTMLElement>('[data-print-section="header"]');
  if (sectionHeader) {
    const cs = (doc.defaultView || window).getComputedStyle(sectionHeader);
    if (cs.display !== 'none' && cs.visibility !== 'hidden') return sectionHeader;
  }
  return null;
}

/**
 * Inspects a live rendered document (iframe or element container) and extracts
 * atomic block coordinates, forced page breaks, cover ranges, and repeating header height.
 */
export function collectDocumentLayoutMetrics(
  doc: Document,
  container: HTMLElement
): {
  contentWidth: number;
  contentHeight: number;
  contentTopOffset: number;
  repeatingHeaderHeight: number;
  ownHeaderRanges: VerticalRange[];
  atomicBlocks: AtomicLayoutBlock[];
  forcedBreaksAfter: number[];
} {
  const win = doc.defaultView || window;
  const containerRect = container.getBoundingClientRect();
  const containerStyle = win.getComputedStyle(container);
  const padTop = parseFloat(containerStyle.paddingTop) || 0;
  const padBottom = parseFloat(containerStyle.paddingBottom) || 0;
  const padLeft = parseFloat(containerStyle.paddingLeft) || 0;
  const padRight = parseFloat(containerStyle.paddingRight) || 0;

  const originTop = containerRect.top + padTop;
  const contentWidth = Math.max(200, container.clientWidth - padLeft - padRight);
  const rawTotalHeight = Math.max(container.scrollHeight, containerRect.height);
  const contentHeight = Math.max(100, rawTotalHeight - padTop - padBottom);

  const repeatingHeaderEl = findRepeatingHeaderElement(doc, container);
  let repeatingHeaderHeight = 0;
  if (repeatingHeaderEl) {
    const hr = repeatingHeaderEl.getBoundingClientRect();
    if (hr.height > 10 && hr.height <= A4_PX.contentHeight * 0.28) {
      repeatingHeaderHeight = Math.ceil(hr.height);
    }
  }

  const ownHeaderRanges: VerticalRange[] = [];
  container.querySelectorAll<HTMLElement>('[data-has-own-header="true"]').forEach((el) => {
    const cs = win.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 10) return;
    ownHeaderRanges.push({
      top: Math.max(0, rect.top - originTop),
      bottom: Math.min(contentHeight, rect.bottom - originTop),
    });
  });

  const atomicBlocks: AtomicLayoutBlock[] = [];
  const forcedBreaksAfter: number[] = [];

  const nodes = container.querySelectorAll<HTMLElement>(ATOMIC_SELECTOR);
  nodes.forEach((el) => {
    // Skip outer layout table wrapper rows used for repeating print thead
    if (el.classList.contains('doc-layout-row')) return;
    const cs = win.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0 || rect.width <= 0) return;

    const top = rect.top - originTop;
    const bottom = rect.bottom - originTop;
    if (bottom <= 0) return;

    const isHeading =
      HEADING_TAGS.has(el.tagName) ||
      el.classList.contains('section-header') ||
      cs.breakAfter === 'avoid' ||
      cs.pageBreakAfter === 'avoid';

    atomicBlocks.push({
      top: Math.max(0, top),
      bottom: Math.min(contentHeight, bottom),
      keepWithNext: isHeading,
    });
  });

  // Detect forced page breaks (e.g. intro_page, company_history)
  const allDivs = container.querySelectorAll<HTMLElement>(
    '[data-page-break-after="true"], [data-print-section], [style*="page-break-after"], [style*="break-after"]'
  );
  allDivs.forEach((el) => {
    const cs = win.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const styleAttr = el.getAttribute('style') || '';
    const hasForcedBreak =
      el.getAttribute('data-page-break-after') === 'true' ||
      cs.pageBreakAfter === 'always' ||
      cs.breakAfter === 'page' ||
      /page-break-after\s*:\s*always/i.test(styleAttr) ||
      /break-after\s*:\s*page/i.test(styleAttr);

    if (!hasForcedBreak) return;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0) return;
    const marginBottom = parseFloat(cs.marginBottom) || 0;
    const breakY = rect.bottom - originTop + Math.min(marginBottom, 8);
    if (breakY > 20 && breakY < contentHeight - 20) {
      forcedBreaksAfter.push(breakY);
    }
  });

  return {
    contentWidth,
    contentHeight,
    contentTopOffset: padTop,
    repeatingHeaderHeight,
    ownHeaderRanges,
    atomicBlocks,
    forcedBreaksAfter,
  };
}
