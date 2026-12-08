/*
  What changed between two revisions of a proforma, as short Turkish lines for
  the panel's revision history (pages/AdminQuoteOffer/OfferHistory.jsx).
  Shared with the server tests; no imports but offerText.js.
*/
import { formatMoney, offerTotals } from './offerText.js';

const LANGUAGE_NAMES = { tr: 'Türkçe', en: 'İngilizce', ar: 'Arapça' };

const text = (value) => String(value ?? '').trim();
const day = (value) => (value ? String(new Date(value).toISOString()).slice(0, 10) : '');
const number = (value) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(Number(value) || 0);

function dayLabel(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Europe/Istanbul' }).format(new Date(value));
}

const lineKey = (line) => text(line.name).toLocaleLowerCase('tr-TR');

/* Lines of a revision by product name (the first of any repeated name) */
function linesByName(lines) {
  const map = new Map();
  (lines || []).forEach((line, index) => {
    const key = lineKey(line);
    if (!map.has(key)) map.set(key, { line, index });
  });
  return map;
}

/*
  [{ kind, text }] from the older revision to the newer one. kind is one of
  total, added, removed, price, quantity, discount, field: the panel only uses
  it to colour the line.
*/
export function offerChanges(older, newer) {
  if (!older || !newer) return [];

  const changes = [];
  const sameCurrency = older.currency === newer.currency;
  const money = (value, currency) => formatMoney(value, currency, 'tr');

  if (!sameCurrency) {
    changes.push({ kind: 'field', text: `Para birimi: ${older.currency} → ${newer.currency}` });
  }

  const before = offerTotals(older);
  const after = offerTotals(newer);

  if (before.total !== after.total || !sameCurrency) {
    const percent = sameCurrency && before.total ? ((after.total - before.total) / before.total) * 100 : null;
    const change = percent === null ? '' : ` (${percent < 0 ? '−' : '+'}%${number(Math.abs(percent))})`;
    changes.push({
      kind: 'total',
      text: `Genel toplam: ${money(before.total, older.currency)} → ${money(after.total, newer.currency)}${change}`,
    });
  }

  const oldVat = older.vatRate ?? null;
  const newVat = newer.vatRate ?? null;
  if (oldVat !== newVat) {
    const label = (rate) => (rate === null ? 'KDV’siz' : `KDV %${number(rate)}`);
    changes.push({ kind: 'field', text: `KDV: ${label(oldVat)} → ${label(newVat)}` });
  }

  const oldLines = linesByName(older.lines);
  const newLines = linesByName(newer.lines);

  newLines.forEach(({ line }, key) => {
    const previous = oldLines.get(key)?.line;

    if (!previous) {
      changes.push({ kind: 'added', text: `Eklendi: ${text(line.name)} (${number(line.quantity)}${line.unit ? ` ${line.unit}` : ''} × ${money(line.unitPrice, newer.currency)})` });
      return;
    }

    if (Number(previous.unitPrice) !== Number(line.unitPrice) || !sameCurrency) {
      changes.push({ kind: 'price', text: `${text(line.name)} birim fiyatı: ${money(previous.unitPrice, older.currency)} → ${money(line.unitPrice, newer.currency)}` });
    }

    if (Number(previous.quantity) !== Number(line.quantity) || text(previous.unit) !== text(line.unit)) {
      changes.push({ kind: 'quantity', text: `${text(line.name)} miktarı: ${number(previous.quantity)}${previous.unit ? ` ${previous.unit}` : ''} → ${number(line.quantity)}${line.unit ? ` ${line.unit}` : ''}` });
    }

    if (Number(previous.discount || 0) !== Number(line.discount || 0)) {
      changes.push({ kind: 'discount', text: `${text(line.name)} iskontosu: %${number(previous.discount)} → %${number(line.discount)}` });
    }

    if (text(previous.details) !== text(line.details)) {
      changes.push({ kind: 'field', text: `${text(line.name)} açıklaması değişti` });
    }
  });

  oldLines.forEach(({ line }, key) => {
    if (!newLines.has(key)) {
      changes.push({ kind: 'removed', text: `Çıkarıldı: ${text(line.name)}` });
    }
  });

  const fields = [
    ['language', 'Belge dili', (value) => LANGUAGE_NAMES[value] || value],
    ['validUntil', 'Geçerlilik', dayLabel, day],
    ['incoterm', 'Incoterm'],
    ['deliveryPlace', 'Teslim yeri'],
    ['deliveryTime', 'Teslim süresi'],
    ['paymentTerms', 'Ödeme'],
    ['preparedBy', 'Hazırlayan'],
  ];

  fields.forEach(([field, label, show = (value) => text(value) || '—', compare = text]) => {
    if (compare(older[field]) !== compare(newer[field])) {
      changes.push({ kind: 'field', text: `${label}: ${show(older[field])} → ${show(newer[field])}` });
    }
  });

  if (text(older.notes) !== text(newer.notes)) changes.push({ kind: 'field', text: 'Notlar değişti' });
  if (text(older.terms) !== text(newer.terms)) changes.push({ kind: 'field', text: 'Genel koşullar değişti' });

  return changes;
}
