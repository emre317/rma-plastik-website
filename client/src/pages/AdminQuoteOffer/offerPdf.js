/*
  Turns the rendered offer document into an A4 PDF in the browser.
  The page is drawn as an image (so Turkish and Arabic text look exactly as on
  screen) and split into A4 pages at rows or blocks, never through a line.
  Libraries are loaded only when a PDF is made.
*/

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MARGIN_MM = 12;

/*
  .ofDoc and .dsSheet (the two document containers this draws) both switch
  to flex layout only once global.css has actually loaded and applied; a
  plain block is the browser's default for a div/article, meaning the
  stylesheet is missing (slow or dropped mobile connection, a cached page
  left pointing at a build's CSS file after a newer one replaced it, a
  blocked request, …). Capturing it in that state bakes an unstyled page
  into the PDF a customer receives, so wait for it, retrying the stylesheet
  once on a slow/dropped connection, and fail loudly if it never applies.
*/
function retryStylesheets() {
  document.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
    let loaded;
    try {
      loaded = !!(link.sheet && link.sheet.cssRules.length);
    } catch {
      loaded = true; // cross-origin stylesheet: can't inspect it, so don't touch it
    }
    if (loaded) return;

    const url = new URL(link.href, document.baseURI);
    url.searchParams.set('retry', Date.now().toString());
    link.href = url.toString();
  });
}

async function ensureStylesLoaded(element, { timeoutMs = 10000, intervalMs = 200, retryAfterMs = 2000 } = {}) {
  const stylesApplied = () => window.getComputedStyle(element).display === 'flex';
  const start = Date.now();
  const deadline = start + timeoutMs;
  let retried = false;

  while (!stylesApplied()) {
    if (Date.now() >= deadline) {
      throw new Error('Sayfa tasarımı (CSS) yüklenemedi; PDF biçimsiz çıkardı. Sayfayı yenileyip tekrar deneyin.');
    }
    if (!retried && Date.now() - start >= retryAfterMs) {
      retried = true;
      retryStylesheets();
    }
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => { setTimeout(resolve, intervalMs); });
  }
}

/*
  html2canvas draws from a clone of the page in a hidden iframe, and that
  clone loads every <link rel="stylesheet"> over the network again, on its
  own — the check above only confirms the *live* page is styled. A slow
  connection, an ad blocker, or a stale cached page pointing at a build's CSS
  file a newer deploy has since replaced can make that second load fail
  silently, and the capture still proceeds, just unstyled: the live-page
  check passes, but the PDF a customer receives is plain text with no layout.
  Side-step it: copy the rules the live page already has loaded straight
  into the clone as inline text, so the clone needs no network fetch of its
  own for them.
*/
function inlineLiveStylesheets(clonedDocument) {
  const style = clonedDocument.createElement('style');
  style.textContent = [...document.styleSheets]
    .map((sheet) => {
      try {
        return [...sheet.cssRules].map((rule) => rule.cssText).join('\n');
      } catch {
        return ''; // cross-origin stylesheet: can't read its rules; its own <link> still loads on its own
      }
    })
    .join('\n');
  clonedDocument.head.appendChild(style);
}

export async function makeOfferPdf(element, html2canvasOptions = {}) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);

  await ensureStylesLoaded(element);
  if (document.fonts?.ready) await document.fonts.ready;

  const { onclone, ...restOptions } = html2canvasOptions;
  const scale = 2;
  const canvas = await html2canvas(element, {
    scale,
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false,
    ...restOptions,
    onclone: async (clonedDocument, clonedElement) => {
      inlineLiveStylesheets(clonedDocument);
      if (onclone) await onclone(clonedDocument, clonedElement);
    },
  });

  // CSS px per mm of the printable width
  const cssWidth = element.offsetWidth;
  const pxPerMm = cssWidth / A4_WIDTH_MM;
  // The document's own padding is the top margin of page 1; later pages get MARGIN_MM on top
  const firstPageCss = (A4_HEIGHT_MM - MARGIN_MM) * pxPerMm;
  const pageCss = (A4_HEIGHT_MM - MARGIN_MM * 2) * pxPerMm;

  // Safe break points: the top of every row/block (in CSS px from the top)
  const top = element.getBoundingClientRect().top;
  const breaks = [...element.querySelectorAll('[data-break]')]
    .map((node) => node.getBoundingClientRect().top - top)
    .filter((y) => y > 0)
    .sort((a, b) => a - b);

  const slices = [];
  let start = 0;
  const totalCss = canvas.height / scale;

  while (start < totalCss - 1) {
    const room = slices.length ? pageCss : firstPageCss;
    let end = start + room;

    if (end < totalCss) {
      const candidates = breaks.filter((y) => y > start + room * 0.4 && y <= end);
      if (candidates.length) end = candidates[candidates.length - 1];
    } else {
      end = totalCss;
    }

    slices.push([start, end]);
    start = end;
  }

  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  const contentWidthMm = A4_WIDTH_MM;

  slices.forEach(([from, to], index) => {
    if (index) pdf.addPage();

    const slice = document.createElement('canvas');
    slice.width = canvas.width;
    slice.height = Math.ceil((to - from) * scale);
    const context = slice.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, slice.width, slice.height);
    context.drawImage(canvas, 0, Math.floor(from * scale), canvas.width, slice.height, 0, 0, canvas.width, slice.height);

    const heightMm = (to - from) / pxPerMm;
    pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', 0, index ? MARGIN_MM : 0, contentWidthMm, heightMm);

    if (slices.length > 1) {
      pdf.setFontSize(8);
      pdf.setTextColor(140);
      pdf.text(`${index + 1} / ${slices.length}`, A4_WIDTH_MM - MARGIN_MM, A4_HEIGHT_MM - 6, { align: 'right' });
    }
  });

  return pdf.output('blob');
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
