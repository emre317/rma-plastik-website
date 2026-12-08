import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

import { memoryModel } from './helpers/memoryModels.js';

process.env.JWT_SECRET = 'w'.repeat(40);
delete process.env.SMTP_HOST;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rma-wa-files-'));
process.env.QUOTE_FILES_DIR = dir;

const models = {};
for (const name of ['AdminUser', 'QuoteRequest', 'AuditLog', 'ProductFamily']) {
  models[name] = (await import(`../models/${name}.js`)).default;
  memoryModel(models[name]);
}
const { AdminUser, QuoteRequest } = models;
const { createToken } = await import('../controllers/authController.js');
const { default: app } = await import('../app.js');

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/quote`;
test.after(() => {
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const sales = await AdminUser.create({ name: 'Serpil', email: 'serpil@rmaplastik.com', password: 'Sifre12345', role: 'sales' });
const content = await AdminUser.create({ name: 'Mehmet', email: 'mehmet@rmaplastik.com', password: 'Sifre12345', role: 'content' });

const makeQuote = (data = {}) => QuoteRequest.create({
  company: 'Arma Kimya', name: 'Ahmet Yılmaz', email: 'ahmet@example.com', phone: '0543 410 04 21', status: 'new',
  offer: { language: 'en', lines: [{ name: 'Silo RS 15000', quantity: 1, unitPrice: 1000 }], savedAt: new Date() },
  ...data,
});

function share(id, user, phone) {
  const form = new FormData();
  if (phone !== undefined) form.append('phone', phone);
  form.append('pdf', new Blob([Buffer.from('%PDF-1.4 proforma')], { type: 'application/pdf' }), 'offer.pdf');
  form.append('datasheets', new Blob([Buffer.from('%PDF-1.4 sheet')], { type: 'application/pdf' }), 'RS 15000 - Datasheet.pdf');
  return fetch(`${base}/${id}/offer/whatsapp`, {
    method: 'POST',
    headers: user ? { Authorization: `Bearer ${createToken(user)}` } : {},
    body: form,
  });
}

test('only a logged-in sales/admin user can prepare a WhatsApp send', async () => {
  const quote = await makeQuote();
  assert.equal((await share(quote._id)).status, 401);
  assert.equal((await share(quote._id, content)).status, 403);
});

test('a WhatsApp send stores the files, marks the request quoted and returns a working link', async () => {
  const quote = await makeQuote();
  const response = await share(quote._id, sales);
  assert.equal(response.status, 200);
  const body = await response.json();

  // Turkish mobile number without country code -> 90…
  assert.equal(body.share.phone, '905434100421');
  assert.match(body.share.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(body.share.files, 2);
  assert.equal(body.data.status, 'quoted');
  assert.equal(body.data.offer.sentVia, 'whatsapp');
  assert.equal(body.data.offer.sentTo, '+905434100421');
  assert.ok(body.data.notes.at(-1).text.includes('WhatsApp ile gönderildi'));

  // Only the hash is stored
  const saved = await QuoteRequest.findById(quote._id);
  assert.notEqual(saved.offer.shareTokenHash, body.share.token);
  assert.equal(saved.offer.shareTokenHash.length, 64);

  // The public page (no login) lists the files in the offer's language
  const page = await fetch(`${base}/offer-files/${body.share.token}`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('Proforma documents'));
  assert.ok(html.includes('RS 15000 - Datasheet.pdf'));

  const list = await (await fetch(`${base}/offer-files/${body.share.token}?format=json`)).json();
  assert.deepEqual(list.data.map((item) => item.filename), [`PF-${String(quote._id).slice(-6).toUpperCase()}-R1.pdf`, 'RS 15000 - Datasheet.pdf']);

  const file = await fetch(`${base}/offer-files/${body.share.token}/0`);
  assert.equal(file.status, 200);
  assert.match(file.headers.get('content-disposition'), /^attachment;/);
  assert.equal(Buffer.from(await file.arrayBuffer()).toString('latin1'), '%PDF-1.4 proforma');

  assert.equal((await fetch(`${base}/offer-files/${body.share.token}/9`)).status, 404);

  // Saving the offer again keeps the link working
  const resave = await fetch(`${base}/${quote._id}/offer`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${createToken(sales)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ language: 'en', lines: [{ name: 'Silo RS 15000', quantity: 2, unitPrice: 1000 }] }),
  });
  assert.equal(resave.status, 200);
  assert.equal((await fetch(`${base}/offer-files/${body.share.token}/0`)).status, 200);
});

test('an unknown, malformed or expired link shows a notice, never files', async () => {
  assert.equal((await fetch(`${base}/offer-files/${'a'.repeat(43)}`)).status, 404);
  assert.equal((await fetch(`${base}/offer-files/short`)).status, 404);

  const quote = await makeQuote();
  const body = await (await share(quote._id, sales, '+44 20 7946 0958')).json();
  assert.equal(body.share.phone, '442079460958');
  const saved = await QuoteRequest.findById(quote._id);
  saved.offer.shareExpiresAt = new Date(Date.now() - 1000);
  await saved.save();
  const expired = await fetch(`${base}/offer-files/${body.share.token}`);
  assert.equal(expired.status, 404);
  assert.ok((await expired.text()).includes('expired'));
  assert.equal((await fetch(`${base}/offer-files/${body.share.token}/0`)).status, 404);
});

test('a missing or too short customer number is refused', async () => {
  const quote = await makeQuote({ phone: '' });
  const response = await share(quote._id, sales, '123');
  assert.equal(response.status, 400);
});

function remindByWhatsapp(id, user, phone) {
  const form = new FormData();
  if (phone !== undefined) form.append('phone', phone);
  form.append('pdf', new Blob([Buffer.from('%PDF-1.4 proforma again')], { type: 'application/pdf' }), 'offer.pdf');
  return fetch(`${base}/${id}/offer/remind-whatsapp`, {
    method: 'POST',
    headers: user ? { Authorization: `Bearer ${createToken(user)}` } : {},
    body: form,
  });
}

test('a WhatsApp reminder makes a new link, keeps the earlier one working and is recorded', async () => {
  const quote = await makeQuote();

  // Not before the proforma has gone out
  assert.equal((await remindByWhatsapp(quote._id, sales)).status, 400);
  assert.equal((await remindByWhatsapp(quote._id)).status, 401);
  assert.equal((await remindByWhatsapp(quote._id, content)).status, 403);

  const first = await (await share(quote._id, sales)).json();

  const response = await remindByWhatsapp(quote._id, sales, '+90 532 111 22 33');
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.share.phone, '905321112233');
  assert.equal(body.share.previousCount, 0);
  assert.notEqual(body.share.token, first.share.token);

  const [reminder] = body.data.offer.reminders;
  assert.equal(reminder.via, 'whatsapp');
  assert.equal(reminder.to, '+905321112233');
  assert.equal(reminder.kind, 'manual');
  assert.equal(reminder.by, 'Serpil');
  assert.ok(body.data.notes.at(-1).text.includes('hatırlatması WhatsApp ile gönderildi'));
  // How the offer itself was sent does not change
  assert.equal(body.data.offer.sentVia, 'whatsapp');

  // Both links open the files; the new one has the files sent with the reminder
  for (const token of [first.share.token, body.share.token]) {
    const file = await fetch(`${base}/offer-files/${token}/0`);
    assert.equal(file.status, 200);
    assert.equal(Buffer.from(await file.arrayBuffer()).toString('latin1'), '%PDF-1.4 proforma again');
  }

  // Saving the offer (a new, unsent revision) keeps both links working
  const resave = await fetch(`${base}/${quote._id}/offer`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${createToken(sales)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ language: 'en', lines: [{ name: 'Silo RS 15000', quantity: 3, unitPrice: 1000 }] }),
  });
  assert.equal(resave.status, 200);
  for (const token of [first.share.token, body.share.token]) {
    assert.equal((await fetch(`${base}/offer-files/${token}/0`)).status, 200);
  }
  // …but the new revision has not been sent: no reminder until it is
  assert.equal((await remindByWhatsapp(quote._id, sales, '+90 532 111 22 33')).status, 400);
  await share(quote._id, sales);

  // A second reminder counts the first; sending the offer again retires the old links
  await remindByWhatsapp(quote._id, sales, '+90 532 111 22 33');
  const second = await (await remindByWhatsapp(quote._id, sales, '+90 532 111 22 33')).json();
  assert.equal(second.share.previousCount, 1);
  const again = await (await share(quote._id, sales)).json();
  assert.equal(again.data.offer.reminders.length, 0);
  assert.equal((await fetch(`${base}/offer-files/${first.share.token}/0`)).status, 404);
  assert.equal((await fetch(`${base}/offer-files/${second.share.token}/0`)).status, 404);
  assert.equal((await fetch(`${base}/offer-files/${again.share.token}/0`)).status, 200);
});

test('no WhatsApp reminder for a decided offer or without a number', async () => {
  const quote = await makeQuote({ phone: '' });
  await share(quote._id, sales, '+90 532 111 22 33');
  assert.equal((await remindByWhatsapp(quote._id, sales, '12')).status, 400);

  const saved = await QuoteRequest.findById(quote._id);
  saved.outcome = 'won';
  await saved.save();
  assert.equal((await remindByWhatsapp(quote._id, sales, '+90 532 111 22 33')).status, 400);
});
