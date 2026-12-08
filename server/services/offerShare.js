import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { collectDrawingAttachments } from './catalogAttachments.js';
import { loadOfferAttachments } from './offerFiles.js';

/*
  Proforma files shared by WhatsApp: the message carries one link,
  /api/quote/offer-files/<token>, that opens a small page listing the files
  sent with the offer (proforma, technical drawing(s), datasheet(s)), each
  downloadable on its own. No login: the token is the key.

  - The token is 32 random bytes (base64url); only its SHA-256 is stored on
    the offer (offer.shareTokenHash), so the database alone cannot open it.
  - It expires after SHARE_DAYS days (offer.shareExpiresAt). A WhatsApp reminder
    makes a new link and moves the earlier one to offer.shareTokenHashes, so
    both work until the new end date.
  - The files are the ones saved when the offer was last sent (offerFiles.js),
    the drawings are taken from the catalogue, as for the e-mail.
*/

export const SHARE_DAYS = 30;

export const hashShareToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

/* { token, hash, expiresAt } for a new share link */
export function newShareToken(now = new Date()) {
  const token = crypto.randomBytes(32).toString('base64url');
  return { token, hash: hashShareToken(token), expiresAt: new Date(now.getTime() + SHARE_DAYS * 24 * 3600 * 1000) };
}

export const isShareTokenShape = (token) => /^[A-Za-z0-9_-]{43}$/.test(String(token || ''));

/* The quote whose live share link this token is, or null (unknown, expired, or the offer was withdrawn) */
export async function findSharedQuote(QuoteRequest, token, now = new Date()) {
  if (!isShareTokenShape(token)) return null;
  const hash = hashShareToken(token);
  const quote = await QuoteRequest.findOne({ $or: [{ 'offer.shareTokenHash': hash }, { 'offer.shareTokenHashes': hash }] });
  if (!quote?.offer?.shareExpiresAt || new Date(quote.offer.shareExpiresAt) <= now) return null;
  return quote;
}

/* [{ filename, content, contentType }]: proforma first, then drawings, then datasheets (as in the e-mail) */
export async function sharedOfferFiles(quote) {
  const { offerNumber } = await import('../../client/src/data/offerText.js');
  const saved = loadOfferAttachments(quote._id);
  if (!saved) return [];

  let drawings = [];
  try {
    drawings = await collectDrawingAttachments(quote.offer);
  } catch (error) {
    console.error('Shared offer drawings error:', error.message);
  }

  return [
    { filename: `${offerNumber(quote._id, quote.offer.revision)}.pdf`, content: saved.pdf, contentType: 'application/pdf' },
    ...drawings,
    ...saved.datasheets,
  ];
}

/* ---------- The page the customer opens ---------- */

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

let logoDataUri = null;
function logo() {
  if (logoDataUri === null) {
    try {
      const file = fileURLToPath(new URL('../assets/email-logo.png', import.meta.url));
      logoDataUri = `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
    } catch {
      logoDataUri = '';
    }
  }
  return logoDataUri;
}

const sizeText = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/*
  HTML page in the offer's language. files: as sharedOfferFiles(); null = the
  link is not valid (expired / unknown), shown as a short notice.
*/
export async function sharePageHtml({ quote, files, base, lang = 'en' }) {
  const { offerCopy, offerNumber, formatOfferDate } = await import('../../client/src/data/offerText.js');
  const copy = offerCopy(lang);
  const dir = copy.dir || 'ltr';
  const number = quote ? offerNumber(quote._id, quote.offer.revision) : '';

  const body = files
    ? `
      <h1>${escapeHtml(copy.filesTitle)}</h1>
      <p class="lead">${escapeHtml(copy.filesIntro(number))}</p>
      <ul>
        ${files.map((file, index) => `
        <li>
          <span class="name" dir="ltr">${escapeHtml(file.filename)}</span>
          <span class="size">${escapeHtml(sizeText(file.content.length))}</span>
          <a href="${escapeHtml(`${base}/${index}`)}" download>${escapeHtml(copy.download)}</a>
        </li>`).join('')}
      </ul>
      <p class="note">${escapeHtml(copy.filesExpires(formatOfferDate(quote.offer.shareExpiresAt, lang)))}</p>
      ${quote.offer.preparedBy ? `<p class="contact"><strong>${escapeHtml(quote.offer.preparedBy)}</strong>${quote.offer.preparedByTitle ? ` · ${escapeHtml(quote.offer.preparedByTitle)}` : ''}${quote.offer.preparedByEmail ? `<br><a href="mailto:${escapeHtml(quote.offer.preparedByEmail)}" dir="ltr">${escapeHtml(quote.offer.preparedByEmail)}</a>` : ''}</p>` : ''}`
    : `<h1>${escapeHtml(copy.filesTitle)}</h1><p class="lead">${escapeHtml(copy.filesExpired)}</p>`;

  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer">
<title>${escapeHtml(`${copy.filesTitle}${number ? ` – ${number}` : ''} · RMA Plastik`)}</title>
<style>
  body { margin: 0; background: #f7f9fa; color: #101317; font: 15px/1.6 Arial, Helvetica, sans-serif; }
  .card { max-width: 620px; margin: 32px auto; background: #fff; border: 1px solid #d5dae0; border-radius: 16px; overflow: hidden; }
  header { background: #101317; border-bottom: 4px solid #e4173a; padding: 24px 28px; }
  header img { width: 150px; height: auto; display: block; }
  main { padding: 26px 28px 30px; }
  h1 { margin: 0 0 6px; font-size: 21px; }
  .lead { margin: 0 0 18px; color: #3b444f; }
  ul { list-style: none; margin: 0; padding: 0; border: 1px solid #e4e8ed; border-radius: 12px; }
  li { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-top: 1px solid #e4e8ed; }
  li:first-child { border-top: 0; }
  .name { flex: 1; font-weight: 700; word-break: break-word; }
  .size { color: #5c6673; font-size: 13px; white-space: nowrap; }
  li a { background: #e4173a; color: #fff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 8px 14px; border-radius: 8px; white-space: nowrap; }
  .note { margin: 16px 0 0; color: #5c6673; font-size: 13px; }
  .contact { margin: 18px 0 0; padding-top: 14px; border-top: 1px solid #e4e8ed; font-size: 14px; color: #3b444f; }
  .contact a { color: #e4173a; text-decoration: none; }
  @media (max-width: 520px) { .card { margin: 0; border-radius: 0; border: 0; } li { flex-wrap: wrap; } .name { flex-basis: 100%; } }
</style>
</head>
<body>
  <div class="card">
    <header>${logo() ? `<img src="${logo()}" alt="RMA Plastik">` : '<strong style="color:#fff;font-size:20px;">RMA Plastik</strong>'}</header>
    <main>${body}
    </main>
  </div>
</body>
</html>`;
}

/* Content-Disposition with a UTF-8 file name ("RD 1000 - Teknik Föy.pdf") and an ASCII fallback */
export function attachmentHeader(filename) {
  const ascii = String(filename).normalize('NFKD').replace(/[^\x20-\x7E]/g, '').replace(/["\\]/g, '') || 'document.pdf';
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}
