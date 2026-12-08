import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

import { memoryModel } from './helpers/memoryModels.js';

process.env.JWT_SECRET = 'h'.repeat(40);
delete process.env.SMTP_HOST;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rma-offer-history-'));
process.env.QUOTE_FILES_DIR = dir;

const models = {};
for (const name of ['AdminUser', 'QuoteRequest', 'AuditLog', 'ProductFamily']) {
  models[name] = (await import(`../models/${name}.js`)).default;
  memoryModel(models[name]);
}
const { AdminUser, QuoteRequest } = models;
const { createToken } = await import('../controllers/authController.js');
const { default: app } = await import('../app.js');
const { offerChanges } = await import('../../client/src/data/offerRevisions.js');

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/quote`;
test.after(() => {
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const sales = await AdminUser.create({ name: 'Serpil', email: 'serpil@rmaplastik.com', password: 'Sifre12345', role: 'sales' });
const admin = await AdminUser.create({ name: 'Emre', email: 'emre@rmaplastik.com', password: 'Sifre12345', role: 'admin' });
const content = await AdminUser.create({ name: 'Mehmet', email: 'mehmet@rmaplastik.com', password: 'Sifre12345', role: 'content' });
const auth = (user) => ({ Authorization: `Bearer ${createToken(user)}` });

const firstOffer = { language: 'tr', currency: 'TRY', vatRate: 20, paymentTerms: '%50 peşin', lines: [{ name: 'Su Deposu 5000 L', quantity: 2, unit: 'adet', unitPrice: 18500 }, { name: 'Nakliye', quantity: 1, unitPrice: 4000 }] };

const save = (id, offer) => fetch(`${base}/${id}/offer`, {
  method: 'PUT',
  headers: { ...auth(sales), 'Content-Type': 'application/json' },
  body: JSON.stringify(offer),
});

function sendByWhatsapp(id, pdfText) {
  const form = new FormData();
  form.append('phone', '0543 410 04 21');
  form.append('pdf', new Blob([Buffer.from(`%PDF-1.4 ${pdfText}`)], { type: 'application/pdf' }), 'offer.pdf');
  return fetch(`${base}/${id}/offer/whatsapp`, { method: 'POST', headers: auth(sales), body: form });
}

test('editing a sent proforma keeps the sent revision and its PDF', async () => {
  const quote = await QuoteRequest.create({ company: 'Arma Kimya', name: 'Ahmet', email: 'ahmet@example.com', phone: '05434100421', status: 'new' });

  // R1: saved, then edited before sending -> still R1, nothing archived
  assert.equal((await save(quote._id, firstOffer)).status, 200);
  const draft = await (await save(quote._id, { ...firstOffer, paymentTerms: '%40 peşin' })).json();
  assert.equal(draft.data.offer.revision, 1);
  assert.equal(draft.data.offerHistory.length, 0);

  assert.equal((await sendByWhatsapp(quote._id, 'R1 as sent')).status, 200);

  // Edited after sending -> R2, R1 archived as it was sent
  const second = await (await save(quote._id, { ...firstOffer, paymentTerms: '%40 peşin', lines: [{ name: 'Su Deposu 5000 L', quantity: 3, unit: 'adet', unitPrice: 17000 }] })).json();
  assert.equal(second.data.offer.revision, 2);
  assert.equal(second.data.offerHistory.length, 1);

  const [r1] = second.data.offerHistory;
  assert.equal(r1.revision, 1);
  assert.equal(r1.sentVia, 'whatsapp');
  assert.equal(r1.sentTo, '+905434100421');
  assert.equal(r1.paymentTerms, '%40 peşin');
  assert.equal(r1.lines.length, 2);
  assert.equal(r1.hasPdf, true);
  assert.equal(r1.archivedBy, 'Serpil');

  // Saving R2 again (not sent yet) does not archive anything more
  const again = await (await save(quote._id, { ...firstOffer, notes: 'Montaj hariç' })).json();
  assert.equal(again.data.offer.revision, 2);
  assert.equal(again.data.offerHistory.length, 1);

  // The panel can download the PDF R1 was sent with; the customer link is not involved
  const pdf = await fetch(`${base}/${quote._id}/offer/revisions/1/pdf`, { headers: auth(sales) });
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.match(pdf.headers.get('content-disposition'), new RegExp(`PF-${String(quote._id).slice(-6).toUpperCase()}-R1\\.pdf`));
  assert.equal(Buffer.from(await pdf.arrayBuffer()).toString('latin1'), '%PDF-1.4 R1 as sent');

  // Sending R2 replaces the latest files but R1's archived copy stays
  await sendByWhatsapp(quote._id, 'R2 as sent');
  const stillR1 = await fetch(`${base}/${quote._id}/offer/revisions/1/pdf`, { headers: auth(sales) });
  assert.equal(Buffer.from(await stillR1.arrayBuffer()).toString('latin1'), '%PDF-1.4 R1 as sent');

  // R3 archives R2
  const third = await (await save(quote._id, { ...firstOffer, vatRate: null })).json();
  assert.equal(third.data.offer.revision, 3);
  assert.deepEqual(third.data.offerHistory.map((item) => item.revision), [1, 2]);
  const r2 = await fetch(`${base}/${quote._id}/offer/revisions/2/pdf`, { headers: auth(sales) });
  assert.equal(Buffer.from(await r2.arrayBuffer()).toString('latin1'), '%PDF-1.4 R2 as sent');

  // Deleting the request removes the archived PDFs too
  assert.equal((await fetch(`${base}/${quote._id}`, { method: 'DELETE', headers: auth(admin) })).status, 200);
  assert.equal(fs.existsSync(path.join(dir, 'offers-history', String(quote._id))), false);
});

test('revision PDFs are for the sales team only, and unknown revisions are 404', async () => {
  const quote = await QuoteRequest.create({ company: 'Deniz', name: 'Ali', email: 'ali@example.com', phone: '05434100421', status: 'new' });
  await save(quote._id, firstOffer);
  await sendByWhatsapp(quote._id, 'R1');
  await save(quote._id, { ...firstOffer, notes: 'yeni' });

  assert.equal((await fetch(`${base}/${quote._id}/offer/revisions/1/pdf`)).status, 401);
  assert.equal((await fetch(`${base}/${quote._id}/offer/revisions/1/pdf`, { headers: auth(content) })).status, 403);
  assert.equal((await fetch(`${base}/${quote._id}/offer/revisions/2/pdf`, { headers: auth(sales) })).status, 404);
  assert.equal((await fetch(`${base}/${quote._id}/offer/revisions/x/pdf`, { headers: auth(sales) })).status, 404);
  assert.equal((await fetch(`${base}/${quote._id}/offer/revisions/..%2F..%2Fx/pdf`, { headers: auth(sales) })).status, 404);
});

test('the change list names what moved between two revisions', () => {
  const older = { ...firstOffer, validUntil: '2026-12-20T09:00:00.000Z', notes: '' };
  const newer = {
    ...firstOffer,
    validUntil: '2027-01-10T09:00:00.000Z',
    paymentTerms: '%30 peşin',
    notes: 'Montaj hariç',
    lines: [
      { name: 'Su Deposu 5000 L', quantity: 3, unit: 'adet', unitPrice: 17000, discount: 5 },
      { name: 'Vana', quantity: 2, unit: 'adet', unitPrice: 750 },
    ],
  };

  const texts = offerChanges(older, newer).map((item) => item.text);
  assert.ok(texts[0].startsWith('Genel toplam: ₺49.200,00 → ₺59.940,00 (+%21,83)'), texts[0]);
  assert.ok(texts.includes('Su Deposu 5000 L birim fiyatı: ₺18.500,00 → ₺17.000,00'));
  assert.ok(texts.includes('Su Deposu 5000 L miktarı: 2 adet → 3 adet'));
  assert.ok(texts.includes('Su Deposu 5000 L iskontosu: %0 → %5'));
  assert.ok(texts.includes('Eklendi: Vana (2 adet × ₺750,00)'));
  assert.ok(texts.includes('Çıkarıldı: Nakliye'));
  assert.ok(texts.includes('Ödeme: %50 peşin → %30 peşin'));
  assert.ok(texts.some((text) => text.startsWith('Geçerlilik: 20 Ara 2026 → 10 Oca 2027')));
  assert.ok(texts.includes('Notlar değişti'));

  assert.deepEqual(offerChanges(firstOffer, { ...firstOffer }), []);
  assert.ok(offerChanges(firstOffer, { ...firstOffer, vatRate: null }).some((item) => item.text === 'KDV: KDV %20 → KDV’siz'));
});
