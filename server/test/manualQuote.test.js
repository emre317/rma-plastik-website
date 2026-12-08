import test from 'node:test';
import assert from 'node:assert/strict';

import { memoryModel } from './helpers/memoryModels.js';

process.env.JWT_SECRET = 'm'.repeat(40);
delete process.env.SMTP_HOST;

const models = {};
for (const name of ['AdminUser', 'QuoteRequest', 'AuditLog', 'Lead']) {
  models[name] = (await import(`../models/${name}.js`)).default;
  memoryModel(models[name]);
}
const { AdminUser, QuoteRequest, AuditLog } = models;
const { createToken } = await import('../controllers/authController.js');
const { default: app } = await import('../app.js');

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/quote`;
test.after(() => server.close());

const sales = await AdminUser.create({ name: 'Serpil İnan', email: 'serpil@rmaplastik.com', password: 'Sifre12345', role: 'sales' });
await AdminUser.create({ name: 'Mehmet Kaya', email: 'mehmet@rmaplastik.com', password: 'Sifre12345', role: 'sales' });
const content = await AdminUser.create({ name: 'Ayşe', email: 'ayse@rmaplastik.com', password: 'Sifre12345', role: 'content' });

const post = (body, user = sales) => fetch(`${base}/manual`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${createToken(user)}` } : {}) },
  body: JSON.stringify(body),
});
const get = (path, user = sales) => fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${createToken(user)}` } });

const phoneCall = {
  source: 'phone',
  company: 'Akdeniz Gıda',
  name: 'Ali Demir',
  phone: '0532 111 22 33',
  items: [{ name: 'Dikey Tanklar · RD 5000', details: 'Hacim (lt): 5000', quantity: 2 }, { name: 'Özel kapak', quantity: 1 }],
  message: 'Telefonda fiyat istedi.',
};

test('only sales users can enter a request', async () => {
  assert.equal((await post(phoneCall, null)).status, 401);
  assert.equal((await post(phoneCall, content)).status, 403);
});

test('a phone request needs no e-mail, is read, assigned to whoever entered it and noted', async () => {
  const response = await post(phoneCall);
  assert.equal(response.status, 201);
  const { data } = await response.json();

  assert.equal(data.source, 'phone');
  assert.equal(data.email, '');
  assert.equal(data.isRead, true);
  assert.equal(data.status, 'reviewing');
  assert.equal(data.assignee, 'Serpil İnan');
  assert.equal(data.createdBy, 'Serpil İnan');
  assert.equal(data.product, 'Dikey Tanklar · RD 5000');
  assert.equal(data.items.length, 2);
  assert.equal(data.language, 'tr');
  assert.match(data.notes[0].text, /Panelden oluşturuldu · Kaynak: Telefon · Serpil İnan/);
  assert.equal(data.mail?.notification ?? null, null); // nobody is e-mailed

  const log = (await AuditLog.find()).find((entry) => entry.action === 'Talebi elle oluşturdu');
  assert.ok(log);
  assert.equal(String(log.targetId), String(data._id));

  // Not shown as a new request to the team, but listed under "elle girilen"
  const recent = await (await get(`/recent?since=${encodeURIComponent(new Date(Date.now() - 60000).toISOString())}`)).json();
  assert.ok(!recent.data.some((item) => String(item._id) === String(data._id)));
  const manual = await (await get('/?source=manual')).json();
  assert.ok(manual.data.some((item) => String(item._id) === String(data._id)));
  const site = await (await get('/?source=website')).json();
  assert.ok(!site.data.some((item) => String(item._id) === String(data._id)));
});

test('a past day, a chosen assignee, status and follow-up are kept', async () => {
  const response = await post({
    ...phoneCall, source: 'factoryVisit', receivedAt: '2026-11-20', assignee: 'mehmet kaya', status: 'contacted',
    followUpAt: '2026-12-20', email: 'Ali@Akdeniz.com', language: 'en', items: [], product: 'Özel tank', quantity: 3,
  });
  assert.equal(response.status, 201);
  const { data } = await response.json();
  assert.equal(new Date(data.createdAt).toISOString(), '2026-11-20T09:00:00.000Z');
  assert.equal(data.assignee, 'Mehmet Kaya');
  assert.equal(data.status, 'contacted');
  assert.equal(data.email, 'ali@akdeniz.com');
  assert.equal(data.language, 'en');
  assert.equal(data.quantity, 3);
  assert.match(data.notes[0].text, /Fabrika ziyareti/);
});

test('the site form questions are kept: tank contents, custom part, needs, address', async () => {
  const response = await post({
    ...phoneCall,
    items: [{ name: 'Dikey Tanklar – RD 1000 HK', details: 'Dikey Tanklar · RD 1000 HK · Hacim (lt): 1.000', image: '/images/products/rd-1000.webp', quantity: 2 }],
    storedProduct: 'Asit – Sülfürik asit %98',
    density: '1,84 g/cm³',
    temperature: 'Bilinmiyor',
    customSpec: 'Ø600 kapak',
    designInput: 'drawing',
    needs: ['fittings', 'shipping', 'made-up', 'fittings'],
    deliveryCity: 'Mersin',
    deliveryAddress: 'Tarsus OSB',
  });
  assert.equal(response.status, 201);
  const { data } = await response.json();
  assert.equal(data.storedProduct, 'Asit – Sülfürik asit %98');
  assert.equal(data.density, '1,84 g/cm³');
  assert.equal(data.temperature, 'Bilinmiyor');
  assert.equal(data.customSpec, 'Ø600 kapak');
  assert.equal(data.designInput, 'drawing');
  assert.deepEqual([...data.needs], ['fittings', 'shipping']);
  assert.equal(data.deliveryAddress, 'Tarsus OSB');
  // One model: its details and picture as on a site request
  assert.equal(data.productDetails, 'Dikey Tanklar · RD 1000 HK · Hacim (lt): 1.000');
  assert.equal(data.productImage, '/images/products/rd-1000.webp');
});

test('bad input is refused with a clear message', async () => {
  const cases = [
    [{ ...phoneCall, source: 'website' }, /nereden geldiğini/],
    [{ ...phoneCall, company: '' }, /Firma/],
    [{ ...phoneCall, phone: '', email: '' }, /en az birini/],
    [{ ...phoneCall, email: 'nope' }, /e-posta/],
    [{ ...phoneCall, receivedAt: '2999-01-01' }, /ileri bir gün/],
    [{ ...phoneCall, assignee: 'Bilinmeyen' }, /kullanıcı listesinden/],
  ];
  for (const [body, message] of cases) {
    const response = await post(body);
    assert.equal(response.status, 400);
    assert.match((await response.json()).message, message);
  }
});

test('lookup suggests earlier customers and finds their open requests', async () => {
  const found = await (await get('/lookup?q=akdeniz')).json();
  assert.ok(found.data.length >= 1);
  const customer = found.data.find((item) => item.phone === '0532 111 22 33' && !item.email);
  assert.ok(customer);
  assert.equal(customer.company, 'Akdeniz Gıda');
  assert.ok(customer.open >= 1);

  // The same number written another way
  const open = await (await get(`/lookup?phone=${encodeURIComponent('+90 (532) 111-2233')}`)).json();
  assert.ok(open.data.length >= 2);
  assert.ok(open.data.every((item) => item.company === 'Akdeniz Gıda'));
  assert.equal((await (await get('/lookup?company=Kimse%20Yok')).json()).data.length, 0);
});

test('a request without e-mail cannot be e-mailed; WhatsApp still works', async () => {
  const quote = await QuoteRequest.create({
    company: 'Tel Firma', name: 'Veli', phone: '0533 000 00 00', source: 'phone',
    offer: { language: 'tr', lines: [{ name: 'RD 1000', quantity: 1, unitPrice: 100 }], savedAt: new Date(), sentAt: new Date(), sentVia: 'whatsapp' },
  });
  Object.assign(process.env, { SMTP_HOST: 'smtp.example.com', SMTP_USER: 'u', SMTP_PASS: 'p' });
  try {
    const form = () => {
      const data = new FormData();
      data.append('pdf', new Blob([Buffer.from('%PDF-1.4 x')], { type: 'application/pdf' }), 'o.pdf');
      return data;
    };
    const send = await fetch(`${base}/${quote._id}/offer/send`, { method: 'POST', headers: { Authorization: `Bearer ${createToken(sales)}` }, body: form() });
    assert.equal(send.status, 400);
    assert.match((await send.json()).message, /e-posta adresi yok/);
    const remind = await fetch(`${base}/${quote._id}/offer/remind`, { method: 'POST', headers: { Authorization: `Bearer ${createToken(sales)}` }, body: form() });
    assert.equal(remind.status, 400);
  } finally {
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
  }

  const { isQuoteReminderDue } = await import('../services/quoteReminders.js');
  assert.equal(isQuoteReminderDue({ ...quote.toObject(), offer: { ...quote.offer.toObject?.() ?? quote.offer, sentAt: new Date('2026-01-01') } }, new Date('2026-02-01')), false);
});

test('the list and report filter by source', async () => {
  const { buildFilter } = await import('../controllers/quoteController.js');
  assert.deepEqual(buildFilter({ source: 'manual' }).filter.source.$in, ['phone', 'email', 'whatsapp', 'visit', 'factoryVisit', 'dealer', 'other']);
  assert.deepEqual(buildFilter({ source: 'website' }).filter.source, { $in: ['website', '', null] });
  assert.equal(buildFilter({ source: 'factoryVisit' }).filter.source, 'factoryVisit');
  assert.equal(buildFilter({}).filter.source, undefined);
});
