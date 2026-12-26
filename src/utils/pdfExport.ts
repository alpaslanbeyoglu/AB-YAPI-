import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

import {
A4_MM,
A4_PX,
collectDocumentLayoutMetrics,
computeSmartPageSlices,
findRepeatingHeaderElement,
} from './a4Pagination';

export interface PdfExportOptions {
  filename?: string;
  landscape?: boolean;
  quality?: number;
  footerLeftText?: string;
  footerDisclaimerText?: string;
  onProgress?: (step: string) => void;
}

/**
 * Downloads a standalone formatted HTML document
 */
function downloadHtmlFile(htmlContent: string, filename: string): void {
  const cleanFilename = filename.endsWith('.html') ? filename : `${filename}.html`;
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = cleanFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Ensures any printable document that defines `[data-print-section="header"]` (and is not already
 * wrapped in `.doc-page-layout`) gets its header promoted into a repeating `<thead>` table layout
 * so the corporate letterhead repeats at the top of EVERY printed page.
 */
function ensureRepeatingPrintHeaderInDoc(doc: Document): void {
  if (!doc.body) return;
  if (doc.querySelector('table.doc-page-layout')) return;

  const headerEl = doc.querySelector<HTMLElement>(
    '[data-repeating-header="true"], [data-print-section="header"]'
  );
  if (!headerEl) return;

  // Preserve cover/intro sections that precede the main header outside the repeating layout table
  const layoutTable = doc.createElement('table');
  layoutTable.className = 'doc-page-layout';

  const thead = doc.createElement('thead');
  thead.className = 'doc-running-head';
  const headRow = doc.createElement('tr');
  headRow.className = 'doc-layout-row';
  const headCell = doc.createElement('td');
  headCell.className = 'doc-running-head-cell';

  const tbody = doc.createElement('tbody');
  const bodyRow = doc.createElement('tr');
  bodyRow.className = 'doc-layout-row';
  const bodyCell = doc.createElement('td');
  bodyCell.className = 'doc-body-cell';

  const parent = headerEl.parentElement;
  if (!parent) return;

  // Collect all siblings after headerEl to move into bodyCell
  const followingSiblings: ChildNode[] = [];
  let sibling = headerEl.nextSibling;
  while (sibling) {
    followingSiblings.push(sibling);
    sibling = sibling.nextSibling;
  }

  parent.insertBefore(layoutTable, headerEl);
  headCell.appendChild(headerEl);
  headRow.appendChild(headCell);
  thead.appendChild(headRow);
  layoutTable.appendChild(thead);

  followingSiblings.forEach((node) => bodyCell.appendChild(node));
  bodyRow.appendChild(bodyCell);
  tbody.appendChild(bodyRow);
  layoutTable.appendChild(tbody);
}

function injectPrintNormalizerCss(htmlContent: string): string {
  const hasExplicitPageRule = /@page\s*\{/i.test(htmlContent);
  const fallbackPageRule = hasExplicitPageRule
    ? ''
    : `@page {
        size: A4 portrait;
        margin: ${A4_MM.marginTop}mm ${A4_MM.marginRight}mm ${A4_MM.marginBottom}mm ${A4_MM.marginLeft}mm;
      }`;

  const printStyle = `
    <style data-print-normalizer="true">
      table.doc-page-layout {
        width: 100% !important;
        border-collapse: collapse !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        table-layout: auto !important;
        font-size: inherit !important;
        break-inside: auto !important;
        page-break-inside: auto !important;
      }
      table.doc-page-layout > thead.doc-running-head {
        display: table-header-group !important;
      }
      table.doc-page-layout > tfoot.doc-running-foot {
        display: table-footer-group !important;
      }
      table.doc-page-layout > thead.doc-running-head > tr.doc-layout-row,
      table.doc-page-layout > tfoot.doc-running-foot > tr.doc-layout-row,
      table.doc-page-layout > tbody > tr.doc-layout-row {
        break-inside: auto !important;
        page-break-inside: auto !important;
      }
      table.doc-page-layout > thead.doc-running-head > tr.doc-layout-row > td.doc-running-head-cell,
      table.doc-page-layout > tfoot.doc-running-foot > tr.doc-layout-row > td.doc-running-foot-cell,
      table.doc-page-layout > tbody > tr.doc-layout-row > td.doc-body-cell {
        padding: 0 !important;
        border: 0 !important;
        vertical-align: top !important;
      }
      @media print {
        ${fallbackPageRule}
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          max-width: 100% !important;
          background: #ffffff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .no-print, .print\\:hidden { display: none !important; }
        .avoid-break {
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        h1, h2, h3, h4, .section-header {
          page-break-after: avoid !important;
          break-after: avoid !important;
        }
        table {
          page-break-inside: auto;
          break-inside: auto;
        }
        thead { display: table-header-group; }
        tfoot { display: table-footer-group; }
        tr:not(.doc-layout-row) {
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
      }
    </style>
  `;

  if (htmlContent.includes('</head>')) {
    return htmlContent.replace('</head>', `${printStyle}</head>`);
  }
  return `${printStyle}${htmlContent}`;
}

/**
 * Synchronously prints an already-loaded, visible preview iframe (preserving the user's
 * click gesture and avoiding blank 0px-frame issues inside `<dialog>` modals).
 * Falls back to `printHtmlContent` if the iframe is unavailable.
 */
export function printIframeElement(
  iframe: HTMLIFrameElement | null,
  fallbackHtml: string,
  documentTitle: string
): void {
  try {
    const win = iframe?.contentWindow;
    const doc = iframe?.contentDocument || win?.document;
    if (win && doc && doc.body && doc.body.innerHTML.trim().length > 0) {
      if (!doc.querySelector('style[data-print-normalizer="true"]')) {
        const hasExplicitPageRule = Array.from(doc.querySelectorAll('style')).some((s) =>
          /@page\s*\{/i.test(s.textContent || '')
        );
        const fallbackPageRule = hasExplicitPageRule
          ? ''
          : `@page { size: A4 portrait; margin: ${A4_MM.marginTop}mm ${A4_MM.marginRight}mm ${A4_MM.marginBottom}mm ${A4_MM.marginLeft}mm; }`;
        const styleEl = doc.createElement('style');
        styleEl.setAttribute('data-print-normalizer', 'true');
        styleEl.textContent = `
          table.doc-page-layout { width: 100% !important; border-collapse: collapse !important; margin: 0 !important; padding: 0 !important; border: 0 !important; table-layout: auto !important; font-size: inherit !important; break-inside: auto !important; page-break-inside: auto !important; }
          table.doc-page-layout > thead.doc-running-head { display: table-header-group !important; }
          table.doc-page-layout > tfoot.doc-running-foot { display: table-footer-group !important; }
          table.doc-page-layout > thead.doc-running-head > tr.doc-layout-row,
          table.doc-page-layout > tfoot.doc-running-foot > tr.doc-layout-row,
          table.doc-page-layout > tbody > tr.doc-layout-row { break-inside: auto !important; page-break-inside: auto !important; }
          table.doc-page-layout > thead.doc-running-head > tr.doc-layout-row > td.doc-running-head-cell,
          table.doc-page-layout > tfoot.doc-running-foot > tr.doc-layout-row > td.doc-running-foot-cell,
          table.doc-page-layout > tbody > tr.doc-layout-row > td.doc-body-cell { padding: 0 !important; border: 0 !important; vertical-align: top !important; }
          @media print {
            ${fallbackPageRule}
            html, body { margin: 0 !important; padding: 0 !important; max-width: 100% !important; background: #ffffff !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            .no-print, .print\\:hidden { display: none !important; }
            .avoid-break { page-break-inside: avoid !important; break-inside: avoid !important; }
            h1, h2, h3, h4, .section-header { page-break-after: avoid !important; break-after: avoid !important; }
            thead { display: table-header-group; }
            tfoot { display: table-footer-group; }
            tr:not(.doc-layout-row) { page-break-inside: avoid !important; break-inside: avoid !important; }
          }
        `;
        doc.head?.appendChild(styleEl);
      }
      ensureRepeatingPrintHeaderInDoc(doc);
      if (documentTitle && !doc.title) {
        doc.title = documentTitle;
      }
      // Trigger synchronously inside the user's click event so browser gesture activation is preserved
      win.focus();
      win.print();
      return;
    }
  } catch (err) {
    console.warn('Direct preview iframe print failed, falling back to printHtmlContent:', err);
  }

  printHtmlContent(fallbackHtml, documentTitle);
}

/**
 * Prints HTML content cleanly in A4 portrait with repeating corporate letterhead on every page.
 * Uses a full-size offscreen same-origin iframe and invokes `print()` synchronously when images
 * are already ready so browser user-activation requirements are always satisfied.
 */
export function printHtmlContent(htmlContent: string, documentTitle: string): void {
  const printableHtml = injectPrintNormalizerCss(htmlContent);

  try {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    // Full A4 dimensions off-screen (NEVER height:0 / opacity:0 which causes blank/blocked prints)
    iframe.style.position = 'fixed';
    iframe.style.left = '-10000px';
    iframe.style.top = '0';
    iframe.style.width = `${Math.round(A4_PX.width)}px`;
    iframe.style.height = `${Math.round(A4_PX.height)}px`;
    iframe.style.border = '0';
    iframe.style.visibility = 'visible';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const frameWin = iframe.contentWindow;
    const frameDoc = iframe.contentDocument || frameWin?.document;
    if (frameWin && frameDoc) {
      frameDoc.open();
      frameDoc.write(printableHtml);
      frameDoc.close();

      ensureRepeatingPrintHeaderInDoc(frameDoc);
      if (documentTitle && !frameDoc.title) {
        frameDoc.title = documentTitle;
      }

      // Force synchronous layout so fonts/tables calculate before print()
      void frameDoc.body?.offsetHeight;

      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        setTimeout(() => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
        }, 800);
      };

      const triggerPrint = () => {
        try {
          frameWin.addEventListener('afterprint', cleanup, { once: true });
          frameWin.focus();
          frameWin.print();
          setTimeout(cleanup, 60000);
        } catch (err) {
          console.warn('Iframe print failed, falling back to HTML download:', err);
          cleanup();
          downloadHtmlFile(printableHtml, `${documentTitle}.html`);
        }
      };

      const pendingImgs = Array.from(frameDoc.images || []).filter(
        (img) => !img.complete && img.src && !img.src.startsWith('data:')
      );

      if (pendingImgs.length === 0) {
        // Synchronous print preserves browser click activation 100%
        triggerPrint();
      } else {
        let remaining = pendingImgs.length;
        let fired = false;
        const done = () => {
          remaining -= 1;
          if (remaining <= 0 && !fired) {
            fired = true;
            triggerPrint();
          }
        };
        setTimeout(() => {
          if (!fired) {
            fired = true;
            triggerPrint();
          }
        }, 1200);
        pendingImgs.forEach((img) => {
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        });
      }
      return;
    }
  } catch (err) {
    console.warn('Hidden iframe print failed:', err);
  }

  downloadHtmlFile(printableHtml, `${documentTitle}.html`);
}

/**
 * Converts a modern CSS color function (such as oklch, oklab, color()) to an sRGB format (rgb/rgba/hex)
 * using a temporary canvas context, falling back to pure JS OKLCH/OKLAB conversion math if canvas context is unavailable.
 */
function convertSingleColor(fullColorCall: string): string {
  if (!fullColorCall) return 'rgb(71, 85, 105)';

  // 1. Try native canvas 2D fillStyle conversion
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#00000000';
      ctx.fillStyle = fullColorCall;
      const res = ctx.fillStyle;
      if (res && res !== '#00000000' && res !== 'rgba(0, 0, 0, 0)') {
        return res;
      }
    }
  } catch {}

  // 2. Pure JS math fallback for oklch(L C H [/ A])
  const oklchMatch = fullColorCall.match(/oklch\s*\(\s*([\d.%]+)\s+([\d.%]+)\s+([\d.%]+)(?:\s*\/\s*([\d.%]+))?\s*\)/i);
  if (oklchMatch) {
    let [, lStr, cStr, hStr, aStr] = oklchMatch;
    let L = lStr.endsWith('%') ? parseFloat(lStr) / 100 : parseFloat(lStr);
    let C = cStr.endsWith('%') ? parseFloat(cStr) / 100 : parseFloat(cStr);
    let H = parseFloat(hStr);
    let A = aStr ? (aStr.endsWith('%') ? parseFloat(aStr) / 100 : parseFloat(aStr)) : 1;

    if (isNaN(L)) L = 0.5;
    if (isNaN(C)) C = 0;
    if (isNaN(H)) H = 0;
    if (isNaN(A)) A = 1;

    const hRad = (H * Math.PI) / 180;
    const a = C * Math.cos(hRad);
    const b = C * Math.sin(hRad);

    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;

    let rLin = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    let gLin = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    let bLin = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

    const gamma = (x: number) => {
      const clamped = Math.max(0, Math.min(1, x));
      return clamped <= 0.0031308
        ? Math.round(clamped * 12.92 * 255)
        : Math.round((1.055 * Math.pow(clamped, 1 / 2.4) - 0.055) * 255);
    };

    const r = gamma(rLin);
    const g = gamma(gLin);
    const bComp = gamma(bLin);

    if (A < 1) {
      return `rgba(${r}, ${g}, ${bComp}, ${A.toFixed(2)})`;
    }
    return `rgb(${r}, ${g}, ${bComp})`;
  }

  // 3. Pure JS math fallback for oklab(L A B [/ Alpha])
  const oklabMatch = fullColorCall.match(/oklab\s*\(\s*([\d.%]+)\s+([\d.-]+)\s+([\d.-]+)(?:\s*\/\s*([\d.%]+))?\s*\)/i);
  if (oklabMatch) {
    let [, lStr, aStr, bStr, alphaStr] = oklabMatch;
    let L = lStr.endsWith('%') ? parseFloat(lStr) / 100 : parseFloat(lStr);
    let aVal = parseFloat(aStr);
    let bVal = parseFloat(bStr);
    let A = alphaStr ? (alphaStr.endsWith('%') ? parseFloat(alphaStr) / 100 : parseFloat(alphaStr)) : 1;

    if (isNaN(L)) L = 0.5;
    if (isNaN(aVal)) aVal = 0;
    if (isNaN(bVal)) bVal = 0;
    if (isNaN(A)) A = 1;

    const l_ = L + 0.3963377774 * aVal + 0.2158037573 * bVal;
    const m_ = L - 0.1055613458 * aVal - 0.0638541728 * bVal;
    const s_ = L - 0.0894841775 * aVal - 1.2914855480 * bVal;

    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;

    let rLin = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    let gLin = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    let bLin = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

    const gamma = (x: number) => {
      const clamped = Math.max(0, Math.min(1, x));
      return clamped <= 0.0031308
        ? Math.round(clamped * 12.92 * 255)
        : Math.round((1.055 * Math.pow(clamped, 1 / 2.4) - 0.055) * 255);
    };

    const r = gamma(rLin);
    const g = gamma(gLin);
    const bComp = gamma(bLin);

    if (A < 1) {
      return `rgba(${r}, ${g}, ${bComp}, ${A.toFixed(2)})`;
    }
    return `rgb(${r}, ${g}, ${bComp})`;
  }

  return 'rgb(71, 85, 105)';
}

/**
 * Parses CSS text and replaces all occurrences of unsupported color functions (oklch, oklab, lch, lab, color)
 * with supported sRGB values.
 */
function sanitizeCssColors(cssText: string): string {
  if (!cssText) return '';
  return cssText.replace(/(?:oklch|oklab|lch|lab|color)\s*\([^)]+\)/gi, (match) => {
    return convertSingleColor(match);
  });
}

function hasUnsupportedColor(text: string): boolean {
  if (!text) return false;
  return (
    text.includes('oklch') ||
    text.includes('oklab') ||
    text.includes('color(') ||
    text.includes('lch(') ||
    text.includes('lab(')
  );
}

/**
 * Cleans style tags in the host document before html2canvas runs.
 */
function sanitizeMainDocumentStyles(): void {
  const styleElements = Array.from(document.querySelectorAll('style'));
  for (const style of styleElements) {
    if (style.textContent && hasUnsupportedColor(style.textContent)) {
      style.textContent = sanitizeCssColors(style.textContent);
    }
  }
}

/**
 * Sanitizes all stylesheets and DOM elements in clonedDoc to prevent html2canvas
 * from throwing "Attempting to parse an unsupported color function 'oklch'".
 */
function sanitizeClonedDocColors(clonedDoc: Document, clonedElement?: HTMLElement): void {
  // 1. Process <link rel="stylesheet"> tags: inline them as <style> so oklch can be scrubbed
  const linkTags = Array.from(clonedDoc.querySelectorAll('link[rel="stylesheet"]')) as HTMLLinkElement[];
  for (const link of linkTags) {
    try {
      if (link.sheet) {
        let combinedCss = '';
        const rules = link.sheet.cssRules;
        for (let r = 0; r < rules.length; r++) {
          combinedCss += rules[r].cssText + '\n';
        }
        if (combinedCss) {
          const styleEl = clonedDoc.createElement('style');
          styleEl.textContent = sanitizeCssColors(combinedCss);
          link.parentNode?.replaceChild(styleEl, link);
        }
      }
    } catch {
      // Cross-origin or restricted stylesheet: remove to prevent html2canvas from crashing when parsing
      try {
        link.disabled = true;
        link.remove();
      } catch {}
    }
  }

  // 2. Process all <style> tags in the cloned document
  const styleTags = Array.from(clonedDoc.querySelectorAll('style'));
  for (const style of styleTags) {
    if (style.textContent && hasUnsupportedColor(style.textContent)) {
      style.textContent = sanitizeCssColors(style.textContent);
    }
  }

  // 3. Process clonedElement and all descendants for inline & computed styles
  const targetElement = clonedElement || (clonedDoc.body as HTMLElement);
  if (targetElement) {
    const allElements = [targetElement, ...Array.from(targetElement.querySelectorAll('*'))] as HTMLElement[];
    const win = clonedDoc.defaultView || window;

    const colorProperties = [
      'color',
      'backgroundColor',
      'borderColor',
      'borderTopColor',
      'borderRightColor',
      'borderBottomColor',
      'borderLeftColor',
      'outlineColor',
      'fill',
      'stroke',
      'boxShadow',
      'textDecorationColor',
      'caretColor',
      'columnRuleColor'
    ];

    for (const el of allElements) {
      // Check inline style attribute
      const inlineStyle = el.getAttribute('style');
      if (inlineStyle && hasUnsupportedColor(inlineStyle)) {
        el.setAttribute('style', sanitizeCssColors(inlineStyle));
      }

      // Check SVG presentation attributes
      if (el.hasAttribute('fill')) {
        const fill = el.getAttribute('fill') || '';
        if (hasUnsupportedColor(fill)) {
          el.setAttribute('fill', sanitizeCssColors(fill));
        }
      }
      if (el.hasAttribute('stroke')) {
        const stroke = el.getAttribute('stroke') || '';
        if (hasUnsupportedColor(stroke)) {
          el.setAttribute('stroke', sanitizeCssColors(stroke));
        }
      }

      // Check computed styles on element
      if (win && win.getComputedStyle) {
        try {
          const computed = win.getComputedStyle(el);
          for (const prop of colorProperties) {
            const val = (computed as any)[prop];
            if (typeof val === 'string' && hasUnsupportedColor(val)) {
              const cssPropName = prop.replace(/([A-Z])/g, '-$1').toLowerCase();
              const sanitizedVal = convertSingleColor(val);
              el.style.setProperty(cssPropName, sanitizedVal, 'important');
            }
          }
        } catch {}
      }
    }
  }
}

/**
 * Safely renders a DOM element to an HTML5 canvas using html2canvas.
 * Guarantees that modern CSS color formats (oklch, oklab, color) are converted
 * or sanitized before html2canvas parses the DOM or stylesheets.
 */
export async function renderElementToCanvas(
  element: HTMLElement,
  customOptions: any = {}
): Promise<HTMLCanvasElement> {
  // Pre-clean host document styles so html2canvas CSS loader does not crash on oklch
  sanitizeMainDocumentStyles();

  const { onclone: userOnClone, ...restOptions } = customOptions;

  return await html2canvas(element, {
    scale: 2,
    useCORS: true,
    allowTaint: true,
    logging: false,
    backgroundColor: '#ffffff',
    ...restOptions,
    onclone: (clonedDoc, clonedElement) => {
      // Run universal oklch/oklab/color sanitizer first
      sanitizeClonedDocColors(clonedDoc, clonedElement);

      // Run any caller-specified custom clone logic
      if (typeof userOnClone === 'function') {
        userOnClone(clonedDoc, clonedElement);
      }
    },
  });
}

/**
 * Renders a crisp, UTF-8 safe (Turkish characters supported) single-line footer strip
 * for A4 PDF pages using an offscreen 2D canvas.
 */
function renderPdfFooterStrip(
  leftText: string,
  rightText: string,
  widthMm: number,
  disclaimerText?: string
): string | null {
  try {
    const dpiScale = 4; // High DPI for sharp vector-like footer text
    const hasDisclaimer = Boolean(disclaimerText && disclaimerText.trim().length > 0);
    const heightMm = hasDisclaimer ? 10.5 : 7;
    const pxWidth = Math.round(widthMm * 3.78 * dpiScale);
    const pxHeight = Math.round(heightMm * 3.78 * dpiScale);
    const canvas = document.createElement('canvas');
    canvas.width = pxWidth;
    canvas.height = pxHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pxWidth, pxHeight);

    // Subtle hairline top rule
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1, dpiScale * 0.6);
    ctx.beginPath();
    ctx.moveTo(0, dpiScale * 2);
    ctx.lineTo(pxWidth, dpiScale * 2);
    ctx.stroke();

    const fontSize = Math.round(8.5 * dpiScale);
    ctx.font = `500 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.fillStyle = '#64748b';
    ctx.textBaseline = 'middle';
    const textY = hasDisclaimer ? Math.round(pxHeight * 0.36) : Math.round(pxHeight * 0.62);

    if (leftText) {
      ctx.textAlign = 'left';
      const maxLeftWidth = pxWidth * 0.72;
      let label = leftText;
      while (label.length > 8 && ctx.measureText(label).width > maxLeftWidth) {
        label = label.slice(0, -4) + '...';
      }
      ctx.fillText(label, 0, textY);
    }

    if (rightText) {
      ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(rightText, pxWidth, textY);
    }

    if (hasDisclaimer && disclaimerText) {
      const note = disclaimerText.trim();
      let noteFontSize = Math.round(7.4 * dpiScale);
      ctx.font = `italic 500 ${noteFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      while (noteFontSize > 14 && ctx.measureText(note).width > pxWidth * 0.98) {
        noteFontSize -= 1;
        ctx.font = `italic 500 ${noteFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      }
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center';
      ctx.fillText(note, Math.round(pxWidth / 2), Math.round(pxHeight * 0.78));
    }

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Converts a DOM element to an actual downloadable .pdf file using html2canvas & jsPDF.
 * Uses high-resolution rendering, standard A4 margins (14/12/16mm), smart non-cutting pagination,
 * and repeats the corporate letterhead (antet) at the top of every non-cover page.
 */
async function exportElementToPdf(
  element: HTMLElement,
  filename: string = 'belge.pdf',
  options?: PdfExportOptions
): Promise<void> {
  const cleanFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;

  if (options?.onProgress) {
    options.onProgress('Görsel hazırlanıyor...');
  }

  const isLandscape = options?.landscape || false;
  const pageWidth = isLandscape ? A4_MM.height : A4_MM.width;
  const pageHeight = isLandscape ? A4_MM.width : A4_MM.height;
  const marginTop = A4_MM.marginTop;
  const marginLeft = A4_MM.marginLeft;
  const marginRight = A4_MM.marginRight;
  const marginBottom = A4_MM.marginBottom;
  const printWidth = pageWidth - marginLeft - marginRight; // 186mm portrait
  const printHeight = pageHeight - marginTop - marginBottom; // 267mm portrait

  const ownerDoc = element.ownerDocument || document;

  // Capture repeating corporate letterhead (antet) separately so it can be stamped crisply
  // at the top of EVERY non-cover PDF page with zero overlap.
  const headerEl = findRepeatingHeaderElement(ownerDoc, element);
  const runningHeadWrapper = headerEl?.closest<HTMLElement>('thead.doc-running-head') || null;
  let headerImgData: string | null = null;
  let headerHeightMm = 0;
  let headerGapMm = 0;
  let prevHeaderDisplay: string | null = null;
  let prevRunningHeadDisplay: string | null = null;

  if (headerEl) {
    const headerRect = headerEl.getBoundingClientRect();
    const maxAllowedHeaderPx = A4_PX.contentHeight * 0.28;
    if (headerRect.height > 10 && headerRect.height <= maxAllowedHeaderPx) {
      try {
        const headerCanvas = await renderElementToCanvas(headerEl, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#ffffff',
          windowWidth: element.scrollWidth || A4_PX.contentWidth,
        });
        if (headerCanvas.width > 0 && headerCanvas.height > 0) {
          headerImgData = headerCanvas.toDataURL('image/png');
          headerHeightMm = (headerCanvas.height * printWidth) / headerCanvas.width;
          headerGapMm = 3.5;
          // Temporarily hide headerEl (and its repeating thead wrapper if present) so Page 1 doesn't duplicate it
          prevHeaderDisplay = headerEl.style.display;
          headerEl.style.display = 'none';
          if (runningHeadWrapper) {
            prevRunningHeadDisplay = runningHeadWrapper.style.display;
            runningHeadWrapper.style.display = 'none';
          }
        }
      } catch (err) {
        console.warn('Repeating header capture skipped:', err);
      }
    }
  }

  try {
    // Force reflow after hiding headerEl so layout metrics & canvas coordinates match 1:1
    void element.offsetHeight;

    const layoutMetrics = collectDocumentLayoutMetrics(ownerDoc, element);
    const effectiveDomWidth = Math.max(element.clientWidth, layoutMetrics.contentWidth);
    const domPageContentHeight = Math.floor((effectiveDomWidth * printHeight) / printWidth);
    const repeatingHeaderReservePx =
      headerImgData && headerHeightMm > 0
        ? Math.ceil((effectiveDomWidth * (headerHeightMm + headerGapMm)) / printWidth)
        : 0;

    const smartSlices = computeSmartPageSlices({
      totalHeight: layoutMetrics.contentHeight,
      pageContentHeight: domPageContentHeight,
      atomicBlocks: layoutMetrics.atomicBlocks,
      forcedBreaksAfter: layoutMetrics.forcedBreaksAfter,
      repeatingHeaderReservePx,
      headerAlreadyInFirstFlowPage: false,
      ownHeaderRanges: layoutMetrics.ownHeaderRanges,
    });

    // Render body DOM to high-resolution canvas with oklch protection
    const canvas = await renderElementToCanvas(element, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      logging: false,
      backgroundColor: '#ffffff',
      windowWidth: element.scrollWidth || A4_PX.contentWidth,
      onclone: (clonedDoc: Document, clonedElement: HTMLElement) => {
        const hiddenSelectors = [
          '.print\\:hidden',
          '.no-print',
          '[data-internal-only="true"]',
        ];
        for (const selector of hiddenSelectors) {
          try {
            clonedDoc.querySelectorAll(selector).forEach((node) => {
              (node as HTMLElement).style.display = 'none';
              node.remove();
            });
          } catch {}
        }

        clonedElement.style.overflow = 'visible';
        clonedElement.style.maxHeight = 'none';
        clonedElement.style.height = 'auto';
        clonedElement.style.backgroundColor = '#ffffff';
      },
    });

    if (options?.onProgress) {
      options.onProgress('PDF sayfaları oluşturuluyor...');
    }

    const pdf = new jsPDF({
      orientation: isLandscape ? 'l' : 'p',
      unit: 'mm',
      format: 'a4',
    });

    const canvasWidth = canvas.width;
    const canvasHeight = canvas.height;
    const domTotalHeight = Math.max(
      1,
      layoutMetrics.contentHeight + layoutMetrics.contentTopOffset
    );
    const domToCanvasY = canvasHeight / domTotalHeight;

    const footerLeft =
      options?.footerLeftText ||
      ownerDoc.title ||
      cleanFilename.replace(/\.pdf$/i, '').replace(/_/g, ' ');
    const totalPages = smartSlices.length;

    smartSlices.forEach((slice, pageIndex) => {
      if (pageIndex > 0) {
        pdf.addPage();
      }

      const stampHeader = Boolean(slice.usesRepeatingHeader && headerImgData && headerHeightMm > 0);
      const bodyStartMm = stampHeader ? marginTop + headerHeightMm + headerGapMm : marginTop;
      const availableBodyHeightMm = stampHeader
        ? Math.max(40, printHeight - headerHeightMm - headerGapMm)
        : printHeight;
      const maxCanvasSliceHeight = Math.floor((canvasWidth * availableBodyHeightMm) / printWidth);

      if (stampHeader && headerImgData) {
        pdf.addImage(
          headerImgData,
          'PNG',
          marginLeft,
          marginTop,
          printWidth,
          headerHeightMm,
          undefined,
          'FAST'
        );
      }

      const sourceY = Math.max(
        0,
        Math.min(
          canvasHeight - 1,
          Math.round((slice.startY + layoutMetrics.contentTopOffset) * domToCanvasY)
        )
      );
      const targetEndY = Math.max(
        sourceY + 1,
        Math.min(
          canvasHeight,
          Math.round((slice.endY + layoutMetrics.contentTopOffset) * domToCanvasY)
        )
      );
      const currentSliceHeight = Math.min(maxCanvasSliceHeight, targetEndY - sourceY);

      if (currentSliceHeight > 0) {
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvasWidth;
        pageCanvas.height = currentSliceHeight;
        const pageCtx = pageCanvas.getContext('2d');

        if (pageCtx) {
          pageCtx.fillStyle = '#ffffff';
          pageCtx.fillRect(0, 0, canvasWidth, currentSliceHeight);
          pageCtx.drawImage(
            canvas,
            0,
            sourceY,
            canvasWidth,
            currentSliceHeight,
            0,
            0,
            canvasWidth,
            currentSliceHeight
          );

          const sliceImgData = pageCanvas.toDataURL('image/jpeg', options?.quality || 0.95);
          const renderedHeight = (currentSliceHeight * printWidth) / canvasWidth;

          pdf.addImage(
            sliceImgData,
            'JPEG',
            marginLeft,
            bodyStartMm,
            printWidth,
            Math.min(availableBodyHeightMm, renderedHeight),
            undefined,
            'FAST'
          );
        }
      }

      // Stamp crisp A4 running footer in bottom 16mm margin
      const disclaimer = options?.footerDisclaimerText?.trim();
      const footerHeightMm = disclaimer ? 10.5 : 7;
      const footerTopMm = disclaimer
        ? pageHeight - marginBottom + 2.5
        : pageHeight - marginBottom + 3.5;
      const footerStrip = renderPdfFooterStrip(
        footerLeft,
        `Sayfa ${pageIndex + 1} / ${totalPages}`,
        printWidth,
        disclaimer
      );
      if (footerStrip) {
        pdf.addImage(
          footerStrip,
          'PNG',
          marginLeft,
          footerTopMm,
          printWidth,
          footerHeightMm,
          undefined,
          'FAST'
        );
      }
    });

    if (options?.onProgress) {
      options.onProgress('İndiriliyor...');
    }

    pdf.save(cleanFilename);
  } finally {
    if (headerEl && prevHeaderDisplay !== null) {
      headerEl.style.display = prevHeaderDisplay;
    }
    if (runningHeadWrapper && prevRunningHeadDisplay !== null) {
      runningHeadWrapper.style.display = prevRunningHeadDisplay;
    }
  }
}

/**
 * Renders a complete standalone HTML string (such as generateOfferHtml / generateContractHtml output)
 * inside a hidden isolated iframe matching exact A4 usable width (186mm / 703px) and exports it
 * directly to a downloadable A4 PDF file with repeating corporate letterhead and smart page breaks.
 */
export async function exportHtmlToPdf(
  htmlContent: string,
  filename: string = 'belge.pdf',
  options?: PdfExportOptions
): Promise<void> {
  const isLandscape = options?.landscape || false;
  const targetContentWidth = isLandscape
    ? Math.round((A4_MM.height - A4_MM.marginLeft - A4_MM.marginRight) * (96 / 25.4))
    : A4_PX.contentWidth; // Exact 186mm (~703px) matching Preview & Print

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = `${targetContentWidth}px`;
  iframe.style.height = '1200px';
  iframe.style.border = '0';
  iframe.style.visibility = 'visible';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) {
      throw new Error('PDF oluşturma konteyneri başlatılamadı.');
    }

    const pdfCaptureStyle = `
      <style data-pdf-capture="true">
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          width: ${targetContentWidth}px !important;
          max-width: ${targetContentWidth}px !important;
          background: #ffffff !important;
        }
        table.doc-page-layout {
          width: 100% !important;
          border-collapse: collapse !important;
          margin: 0 !important;
          border: 0 !important;
          table-layout: auto !important;
        }
        table.doc-page-layout > thead > tr > td,
        table.doc-page-layout > tbody > tr > td {
          padding: 0 !important;
          border: 0 !important;
        }
        table.doc-page-layout > tfoot.doc-running-foot {
          display: none !important;
        }
      </style>
    `;
    const captureHtml = htmlContent.includes('</head>')
      ? htmlContent.replace('</head>', `${pdfCaptureStyle}</head>`)
      : `${pdfCaptureStyle}${htmlContent}`;

    iframeDoc.open();
    iframeDoc.write(captureHtml);
    iframeDoc.close();

    // Wait briefly for embedded images/styles to settle
    await new Promise<void>((resolve) => {
      const imgs = Array.from(iframeDoc.images || []);
      if (imgs.length === 0) {
        setTimeout(resolve, 140);
        return;
      }
      let remaining = imgs.length;
      const done = () => {
        remaining -= 1;
        if (remaining <= 0) resolve();
      };
      const safetyTimer = setTimeout(resolve, 1600);
      imgs.forEach((img) => {
        if (img.complete) {
          done();
        } else {
          img.addEventListener(
            'load',
            () => {
              done();
              if (remaining <= 0) clearTimeout(safetyTimer);
            },
            { once: true }
          );
          img.addEventListener(
            'error',
            () => {
              done();
              if (remaining <= 0) clearTimeout(safetyTimer);
            },
            { once: true }
          );
        }
      });
    });

    const targetBody = iframeDoc.body;
    if (!targetBody) {
      throw new Error('PDF içeriği yüklenemedi.');
    }

    const fullHeight = Math.max(
      targetBody.scrollHeight,
      iframeDoc.documentElement?.scrollHeight || 1200
    );
    iframe.style.height = `${fullHeight + 40}px`;

    const metaDisclaimer =
      iframeDoc
        .querySelector('meta[name="pdf-footer-disclaimer"]')
        ?.getAttribute('content')
        ?.trim() || undefined;

    await exportElementToPdf(targetBody, filename, {
      ...options,
      footerLeftText: options?.footerLeftText || iframeDoc.title || undefined,
      footerDisclaimerText: options?.footerDisclaimerText || metaDisclaimer,
    });
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}
