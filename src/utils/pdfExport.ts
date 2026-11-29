import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

export interface PdfExportOptions {
  filename?: string;
  landscape?: boolean;
  quality?: number;
  onProgress?: (step: string) => void;
}

/**
 * Downloads a standalone formatted HTML document
 */
export function downloadHtmlFile(htmlContent: string, filename: string): void {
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
 * Prints HTML content safely, handling sandbox iframes by opening a clean print window
 * or falling back to invisible iframe and direct download if blocked.
 */
export function printHtmlContent(htmlContent: string, documentTitle: string): void {
  // Clean, standard A4 print styling that avoids excessive margins and gaps
  const printStyle = `
    <style media="print">
      @page {
        size: A4 portrait;
        margin: 12mm 10mm 12mm 10mm;
      }
      body {
        margin: 0 !important;
        padding: 0 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .no-print { display: none !important; }
      .avoid-break {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
      table {
        page-break-inside: auto;
      }
      tr {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
    </style>
  `;
  const printControls = `
    <div class="no-print" style="position:fixed; top:16px; right:16px; display:flex; flex-direction:column; align-items:flex-end; gap:6px; z-index:9999; font-family:sans-serif;">
      <button onclick="window.close(); setTimeout(function() { window.history.back(); }, 300);" style="padding:10px 20px; background:#4338ca; color:white; border:none; border-radius:8px; cursor:pointer; font-size:13px; font-weight:bold; box-shadow:0 4px 6px -1px rgb(0 0 0 / 0.1); transition: background 0.2s;" onmouseover="this.style.background='#3730a3'" onmouseout="this.style.background='#4338ca'">
        ← Sekmeyi Kapat / Geri Dön
      </button>
      <span style="font-size:11px; color:#475569; background:rgba(255,255,255,0.95); padding:4px 8px; border-radius:4px; border:1px solid #cbd5e1; box-shadow:0 2px 4px rgb(0 0 0 / 0.05);">
        Yazdırma / PDF Kaydetme Penceresi
      </span>
    </div>
  `;

  let printableHtml = htmlContent;
  if (printableHtml.includes('</head>')) {
    printableHtml = printableHtml.replace('</head>', `${printStyle}</head>`);
  }
  if (printableHtml.includes('</body>')) {
    printableHtml = printableHtml.replace('</body>', `${printControls}</body>`);
  } else {
    printableHtml += printControls;
  }

  // 1. Try window.open (most reliable across browsers and bypasses parent iframe modal restrictions)
  try {
    const printWin = window.open('', '_blank');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(printableHtml);
      printWin.document.close();
      printWin.focus();
      // Invoke print from the opener so an inline script in the generated HTML is not required.
      let printStarted = false;
      const startPrint = () => {
        if (printStarted || printWin.closed) return;
        printStarted = true;
        printWin.focus();
        printWin.print();
      };
      printWin.addEventListener('load', () => setTimeout(startPrint, 250), { once: true });
      setTimeout(startPrint, 900);
      return;
    }
  } catch (err) {
    console.warn('window.open blocked, falling back:', err);
  }

  // 2. Try Blob URL window.open
  try {
    const blob = new Blob([printableHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const printWin = window.open(url, '_blank');
    if (printWin) {
      printWin.focus();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return;
    }
  } catch (err) {
    console.warn('Blob window.open blocked:', err);
  }

  // 3. Try direct window.print() inside current window
  try {
    window.print();
    return;
  } catch (err) {
    console.warn('Direct window.print() failed:', err);
  }

  // 4. Ultimate fallback: download the complete printable HTML file directly
  downloadHtmlFile(htmlContent, `${documentTitle}.html`);
}

/**
 * Converts a modern CSS color function (such as oklch, oklab, color()) to an sRGB format (rgb/rgba/hex)
 * using a temporary canvas context, falling back to pure JS OKLCH/OKLAB conversion math if canvas context is unavailable.
 */
export function convertSingleColor(fullColorCall: string): string {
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
export function sanitizeCssColors(cssText: string): string {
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
export function sanitizeMainDocumentStyles(): void {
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
export function sanitizeClonedDocColors(clonedDoc: Document, clonedElement?: HTMLElement): void {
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
 * Converts a DOM element to an actual downloadable .pdf file using html2canvas & jsPDF.
 * Uses high-resolution rendering and accurate A4 pagination.
 */
export async function exportElementToPdf(
  element: HTMLElement,
  filename: string = 'belge.pdf',
  options?: PdfExportOptions
): Promise<void> {
  const cleanFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;

  if (options?.onProgress) {
    options.onProgress('Görsel hazırlanıyor...');
  }

  // Render DOM element to canvas with high resolution and oklch protection
  const canvas = await renderElementToCanvas(element, {
    scale: 2, // High resolution retina rendering
    useCORS: true,
    allowTaint: true,
    logging: false,
    backgroundColor: '#ffffff',
    windowWidth: element.scrollWidth || 1200,
    onclone: (clonedDoc: Document, clonedElement: HTMLElement) => {
      // Remove/hide screen-only and internal-only elements so they NEVER leak into customer PDFs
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

      // Ensure element in clone is visible with clean white background for print
      clonedElement.style.overflow = 'visible';
      clonedElement.style.maxHeight = 'none';
      clonedElement.style.height = 'auto';
      clonedElement.style.backgroundColor = '#ffffff';
      clonedElement.style.color = '#000000';
    },
  });

  if (options?.onProgress) {
    options.onProgress('PDF sayfaları oluşturuluyor...');
  }

  const isLandscape = options?.landscape || false;
  const pdf = new jsPDF({
    orientation: isLandscape ? 'l' : 'p',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = isLandscape ? 297 : 210;
  const pageHeight = isLandscape ? 210 : 297;
  const margin = 8; // 8mm margin
  const printWidth = pageWidth - margin * 2;
  const printHeight = pageHeight - margin * 2;

  // Calculate scaling
  const canvasWidth = canvas.width;
  const canvasHeight = canvas.height;
  
  // Height of one A4 page in canvas coordinates
  const canvasPageHeight = Math.floor((canvasWidth * printHeight) / printWidth);

  let sourceY = 0;
  let pageIndex = 0;

  while (sourceY < canvasHeight) {
    if (pageIndex > 0) {
      pdf.addPage();
    }

    const currentSliceHeight = Math.min(canvasPageHeight, canvasHeight - sourceY);
    
    // Create temporary canvas for this page slice
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = canvasWidth;
    pageCanvas.height = currentSliceHeight;
    const pageCtx = pageCanvas.getContext('2d');

    if (pageCtx) {
      // Fill white background
      pageCtx.fillStyle = '#ffffff';
      pageCtx.fillRect(0, 0, canvasWidth, currentSliceHeight);

      // Draw slice from the main canvas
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
        margin,
        margin,
        printWidth,
        renderedHeight,
        undefined,
        'FAST'
      );
    }

    sourceY += currentSliceHeight;
    pageIndex++;
  }

  if (options?.onProgress) {
    options.onProgress('İndiriliyor...');
  }

  pdf.save(cleanFilename);
}

/**
 * Renders a complete standalone HTML string (such as generateOfferHtml output) inside a hidden
 * isolated iframe and exports it directly to a downloadable A4 PDF file.
 * Works regardless of which React tab is currently active.
 */
export async function exportHtmlToPdf(
  htmlContent: string,
  filename: string = 'belge.pdf',
  options?: PdfExportOptions
): Promise<void> {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '900px';
  iframe.style.height = '1200px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) {
      throw new Error('PDF oluşturma konteyneri başlatılamadı.');
    }

    iframeDoc.open();
    iframeDoc.write(htmlContent);
    iframeDoc.close();

    // Wait briefly for embedded images/styles to settle
    await new Promise<void>((resolve) => {
      const imgs = Array.from(iframeDoc.images || []);
      if (imgs.length === 0) {
        setTimeout(resolve, 120);
        return;
      }
      let remaining = imgs.length;
      const done = () => {
        remaining -= 1;
        if (remaining <= 0) resolve();
      };
      const safetyTimer = setTimeout(resolve, 1500);
      imgs.forEach((img) => {
        if (img.complete) {
          done();
        } else {
          img.addEventListener('load', () => { done(); if (remaining <= 0) clearTimeout(safetyTimer); }, { once: true });
          img.addEventListener('error', () => { done(); if (remaining <= 0) clearTimeout(safetyTimer); }, { once: true });
        }
      });
    });

    const targetBody = iframeDoc.body;
    if (!targetBody) {
      throw new Error('PDF içeriği yüklenemedi.');
    }

    targetBody.style.width = '840px';
    targetBody.style.padding = '16px';
    targetBody.style.backgroundColor = '#ffffff';

    await exportElementToPdf(targetBody, filename, options);
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}
