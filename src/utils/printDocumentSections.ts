export interface PrintDocumentSection {
  id: string;
  label: string;
  required?: boolean;
  defaultIncluded?: boolean;
}

function escapeCssAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function decodeBasicHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/**
 * Extracts ordered, unique printable section definitions from standalone HTML
 * using `data-print-section` and `data-print-label` attributes.
 */
export function extractPrintSections(htmlContent: string): PrintDocumentSection[] {
  if (!htmlContent) return [];

  const seen = new Set<string>();
  const sections: PrintDocumentSection[] = [];

  if (typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlContent, 'text/html');
      const nodes = doc.querySelectorAll<HTMLElement>('[data-print-section]');
      nodes.forEach((el) => {
        const id = (el.getAttribute('data-print-section') || '').trim();
        if (!id || seen.has(id)) return;
        seen.add(id);
        const label = (el.getAttribute('data-print-label') || id).trim();
        const required = el.getAttribute('data-print-required') === 'true';
        const defaultIncluded = el.getAttribute('data-print-default') !== 'false';
        sections.push({ id, label, required, defaultIncluded });
      });
      return sections;
    } catch {
      // Fallback to lightweight tag parser below
    }
  }

  const tagRegex = /<([a-zA-Z0-9-]+)\b([^>]*\bdata-print-section\s*=\s*["'][^"']+["'][^>]*)>/g;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(htmlContent)) !== null) {
    const attrs = match[2];
    const idMatch = attrs.match(/\bdata-print-section\s*=\s*["']([^"']+)["']/);
    if (!idMatch) continue;
    const id = idMatch[1].trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const labelMatch = attrs.match(/\bdata-print-label\s*=\s*["']([^"']+)["']/);
    const reqMatch = attrs.match(/\bdata-print-required\s*=\s*["']([^"']+)["']/);
    const defMatch = attrs.match(/\bdata-print-default\s*=\s*["']([^"']+)["']/);

    sections.push({
      id,
      label: decodeBasicHtmlEntities((labelMatch ? labelMatch[1] : id).trim()),
      required: reqMatch ? reqMatch[1].trim() === 'true' : false,
      defaultIncluded: defMatch ? defMatch[1].trim() !== 'false' : true,
    });
  }

  return sections;
}

/**
 * Returns a filtered copy of the standalone HTML with every hidden `data-print-section`
 * cleanly removed (so no blank gaps or orphan page breaks remain in Preview, Print, or PDF).
 */
export function applyPrintSectionFilter(
  htmlContent: string,
  hiddenSectionIds: ReadonlySet<string> | string[]
): string {
  if (!htmlContent) return '';
  const hiddenSet = Array.isArray(hiddenSectionIds)
    ? new Set(hiddenSectionIds.filter(Boolean))
    : hiddenSectionIds;

  if (hiddenSet.size === 0) return htmlContent;

  const hideRules = Array.from(hiddenSet)
    .map(
      (id) =>
        `[data-print-section="${escapeCssAttrValue(id)}"] { display: none !important; page-break-after: auto !important; break-after: auto !important; }`
    )
    .join('\n');

  if (typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlContent, 'text/html');
      hiddenSet.forEach((id) => {
        const selector = `[data-print-section="${escapeCssAttrValue(id)}"]`;
        doc.querySelectorAll(selector).forEach((node) => {
          node.remove();
        });
      });

      const styleEl = doc.createElement('style');
      styleEl.setAttribute('data-print-section-filter', 'true');
      styleEl.textContent = hideRules;
      if (doc.head) {
        doc.head.appendChild(styleEl);
      }
      return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
    } catch {
      // Fallback to CSS injection below
    }
  }

  const styleTag = `<style data-print-section-filter="true">${hideRules}</style>`;
  if (htmlContent.includes('</head>')) {
    return htmlContent.replace('</head>', `${styleTag}</head>`);
  }
  return `${styleTag}${htmlContent}`;
}

/**
 * Clones a rendered printable DOM container (such as A4 specification, progress report,
 * or owner commitment sheet) into a standalone A4 HTML document with active stylesheets
 * and resolved image sources so Preview, Print, and PDF produce identical output.
 */
export function cloneElementToStandaloneHtml(
  source: HTMLElement | null,
  documentTitle: string,
  extraCss: string = ''
): string {
  if (!source || typeof document === 'undefined') return '';

  const output = document.implementation.createHTMLDocument(documentTitle);
  output.documentElement.lang = 'tr';

  const charset = output.createElement('meta');
  charset.setAttribute('charset', 'utf-8');
  output.head.prepend(charset);

  for (const sheet of document.querySelectorAll<HTMLStyleElement | HTMLLinkElement>(
    'style, link[rel="stylesheet"]'
  )) {
    const copy = sheet.cloneNode(true) as HTMLStyleElement | HTMLLinkElement;
    if (sheet instanceof HTMLLinkElement && copy instanceof HTMLLinkElement) {
      copy.href = sheet.href;
    }
    output.head.append(copy);
  }

  const style = output.createElement('style');
  style.textContent = `
    @page { size: A4 portrait; margin: 14mm 12mm 16mm 12mm; }
    * { box-sizing: border-box; }
    html, body {
      background: #ffffff !important;
      color: #0f172a;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body { padding: 14mm 12mm 16mm 12mm; max-width: 210mm; margin: 0 auto; }
    @media print { body { padding: 0 !important; max-width: 100% !important; } }
    .no-print, .print\\:hidden { display: none !important; }
    .overflow-x-auto { overflow: visible !important; }
    table { break-inside: auto !important; page-break-inside: auto !important; }
    thead { display: table-header-group; }
    tr { break-inside: avoid !important; page-break-inside: avoid !important; }
    h1, h2, h3, h4 { break-after: avoid !important; page-break-after: avoid !important; }
    ${extraCss}
  `;
  output.head.append(style);

  const copy = source.cloneNode(true) as HTMLElement;
  // Remove UI-only controls inside cloned node
  copy.querySelectorAll('.no-print, .print\\:hidden').forEach((el) => el.remove());

  // Strip outer rounded card frame shadow/border for clean paper edge
  copy.style.maxWidth = '100%';
  copy.style.margin = '0 auto';
  copy.style.boxShadow = 'none';
  copy.style.border = 'none';
  copy.style.borderRadius = '0';

  const originalImages = source.querySelectorAll('img');
  copy.querySelectorAll('img').forEach((image, index) => {
    const orig = originalImages[index];
    if (orig) {
      image.src = orig.currentSrc || orig.src;
    }
  });

  output.body.append(copy);
  return '<!DOCTYPE html>\n' + output.documentElement.outerHTML;
}
