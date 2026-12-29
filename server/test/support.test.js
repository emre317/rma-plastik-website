import test from 'node:test';
import assert from 'node:assert/strict';

import { memoryModel } from './helpers/memoryModels.js';

process.env.JWT_SECRET = 's'.repeat(40);
process.env.CLIENT_URL = 'https://www.rmaplastik.com';
delete process.env.SMTP_HOST;

const models = {};
for (const name of ['AdminUser', 'SupportTicket', 'AuditLog']) {
  models[name] = (await import(`../models/${name}.js`)).default;
  memoryModel(models[name]);
}
const { AdminUser, SupportTicket } = models;
const { createToken } = await import('../controllers/authController.js');
const { default: app } = await import('../app.js');
const {
  ticketReference, buildTicketEmail, buildCustomerConfirmation, buildReplyEmail, buildCustomerFollowupEmail,
} = await import('../services/ticketEmail.js');

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/support`;
test.after(() => server.close());

const admin = await AdminUser.create({ name: 'Yönetici', email: 'admin@rmaplastik.com', password: 'Sifre12345', role: 'admin' });
const sales = await AdminUser.create({ name: 'Satışçı', email: 'sales@rmaplastik.com', password: 'Sifre12345', role: 'sales' });
const content = await AdminUser.create({ name: 'İçerikçi', email: 'content@rmaplastik.com', password: 'Sifre12345', role: 'content' });

const authed = (user) => ({ Authorization: `Bearer ${createToken(user)}` });
const post = (path, body, user) => fetch(`${base}${path}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(user ? authed(user) : {}) },
  body: JSON.stringify(body),
});
const patch = (path, body, user) => fetch(`${base}${path}`, {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json', ...(user ? authed(user) : {}) },
  body: JSON.stringify(body),
});

const validTicket = {
  name: 'Ali Veli',
  email: 'ali@example.com',
  phone: '0532 000 00 00',
  category: 'fault',
  subject: 'Depo kapağı çatladı',
  message: 'RD 5000 depoda kapak kısmında çatlak oluştu, fotoğrafını da ekliyorum.',
  product: 'RD 5000',
  language: 'tr',
};

test('the public form needs a name, e-mail, subject and message', async () => {
  for (const body of [
    { ...validTicket, name: '' },
    { ...validTicket, email: 'not-an-email' },
    { ...validTicket, subject: '' },
    { ...validTicket, message: '' },
  ]) {
    const res = await post('/', body);
    assert.equal(res.status, 400, JSON.stringify(body));
  }
});

let reference;

test('a valid ticket is saved and gets a DT- reference number', async () => {
  const res = await post('/', validTicket);
  assert.equal(res.status, 201);

  const data = await res.json();
  assert.ok(data.success);
  reference = data.reference;
  assert.match(reference, /^DT-[0-9A-F]{6}$/);

  const saved = await SupportTicket.findOne({ email: 'ali@example.com' });
  assert.equal(saved.category, 'fault');
  assert.equal(saved.status, 'new');
  assert.equal(saved.isRead, false);
  assert.equal(ticketReference(saved._id), reference);
  // No SMTP in tests: the e-mail is recorded as skipped, never fails the ticket
  assert.equal(saved.mail.notification.status, 'skipped');
});

test('an unknown category falls back to "other"', async () => {
  const res = await post('/', { ...validTicket, email: 'other@example.com', category: 'bogus' });
  assert.equal(res.status, 201);

  const saved = await SupportTicket.findOne({ email: 'other@example.com' });
  assert.equal(saved.category, 'other');
});

test('the public tracking page needs the right reference and e-mail together', async () => {
  let res = await fetch(`${base}/lookup?reference=${reference}&email=wrong@example.com`);
  assert.equal(res.status, 404);

  res = await fetch(`${base}/lookup?reference=DT-000000&email=ali@example.com`);
  assert.equal(res.status, 404);

  res = await fetch(`${base}/lookup?reference=${reference}&email=ali@example.com`);
  assert.equal(res.status, 200);

  const data = await res.json();
  assert.equal(data.data.subject, validTicket.subject);
  assert.equal(data.data.status, 'new');
  // Internal/contact fields never reach the public view
  assert.equal(data.data.notes, undefined);
  assert.equal(data.data.email, undefined);
  assert.equal(data.data.assignee, undefined);
});

test('a customer can add a message to their own ticket, which reopens it', async () => {
  const res = await post('/lookup/reply', { reference, email: 'ali@example.com', text: 'Ne zaman değişim yapılabilir?' });
  assert.equal(res.status, 201);

  const saved = await SupportTicket.findOne({ email: 'ali@example.com' });
  assert.equal(saved.status, 'inProgress');
  assert.equal(saved.replies.length, 1);
  assert.equal(saved.replies[0].from, 'customer');
  assert.equal(saved.isRead, false);
});

test('a customer cannot reply to someone else’s ticket', async () => {
  const res = await post('/lookup/reply', { reference, email: 'someone-else@example.com', text: 'deneme' });
  assert.equal(res.status, 404);
});

test('the panel needs a session, but every role (admin, sales, content) can open the list', async () => {
  let res = await fetch(base);
  assert.equal(res.status, 401);

  for (const user of [admin, sales, content]) {
    res = await fetch(base, { headers: authed(user) });
    assert.equal(res.status, 200, user.role);
    const data = await res.json();
    assert.ok(data.data.length >= 2);
  }
});

test('an invalid status or category filter is refused', async () => {
  let res = await fetch(`${base}?status=bogus`, { headers: authed(sales) });
  assert.equal(res.status, 400);
  res = await fetch(`${base}?category=bogus`, { headers: authed(sales) });
  assert.equal(res.status, 400);
});

test('opening a ticket in the panel marks it read', async () => {
  const ticket = await SupportTicket.findOne({ email: 'ali@example.com' });
  assert.equal(ticket.isRead, false);

  const res = await fetch(`${base}/${ticket._id}`, { headers: authed(sales) });
  assert.equal(res.status, 200);

  const fresh = await SupportTicket.findById(ticket._id);
  assert.equal(fresh.isRead, true);
});

test('status, category and assignee can be updated by any role', async () => {
  const ticket = await SupportTicket.findOne({ email: 'ali@example.com' });

  let res = await patch(`/${ticket._id}/status`, { status: 'resolved' }, content);
  assert.equal(res.status, 200);

  res = await patch(`/${ticket._id}/status`, { status: 'bogus' }, content);
  assert.equal(res.status, 400);

  res = await patch(`/${ticket._id}`, { category: 'exchange', assignee: sales.name }, sales);
  assert.equal(res.status, 200);

  const saved = await SupportTicket.findById(ticket._id);
  assert.equal(saved.category, 'exchange');
  assert.equal(saved.assignee, sales.name);

  // An assignee not in the panel's user list is refused
  res = await patch(`/${ticket._id}`, { assignee: 'Bilinmeyen Kişi' }, sales);
  assert.equal(res.status, 400);
});

test('internal notes are saved but never reach the public tracking view', async () => {
  const ticket = await SupportTicket.findOne({ email: 'ali@example.com' });

  const res = await post(`/${ticket._id}/notes`, { text: 'Müşteriyi telefonla aradık.' }, sales);
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.data.notes.length, 1);

  const pub = await (await fetch(`${base}/lookup?reference=${ticketReference(ticket._id)}&email=ali@example.com`)).json();
  assert.equal(pub.data.notes, undefined);
});

test('a reply cannot be e-mailed to the customer without SMTP configured', async () => {
  const ticket = await SupportTicket.findOne({ email: 'ali@example.com' });

  const res = await post(`/${ticket._id}/reply`, { text: 'Değişim için kargo bilgisi gönderiyoruz.' }, sales);
  assert.equal(res.status, 502);

  const data = await res.json();
  assert.match(data.message, /e-posta/i);

  // The reply is still written to the thread, only the e-mail delivery failed
  const saved = await SupportTicket.findById(ticket._id);
  assert.equal(saved.replies.at(-1).from, 'admin');
  assert.equal(saved.replies.at(-1).mail.status, 'failed');
});

test('only the admin role can delete a ticket', async () => {
  const ticket = await SupportTicket.findOne({ email: 'other@example.com' });

  let res = await fetch(`${base}/${ticket._id}`, { method: 'DELETE', headers: authed(sales) });
  assert.equal(res.status, 403);

  res = await fetch(`${base}/${ticket._id}`, { method: 'DELETE', headers: authed(admin) });
  assert.equal(res.status, 200);
  assert.equal(await SupportTicket.findById(ticket._id), null);
});

test('stats, unread count and assignees load for any role', async () => {
  const stats = await (await fetch(`${base}/stats`, { headers: authed(content) })).json();
  assert.ok(stats.success);
  assert.ok(typeof stats.data.total === 'number');

  const unread = await (await fetch(`${base}/unread-count`, { headers: authed(content) })).json();
  assert.ok(unread.success);

  const assignees = await (await fetch(`${base}/assignees`, { headers: authed(content) })).json();
  assert.ok(assignees.data.includes('Satışçı'));
});

/* ---------- E-mail templates build without throwing, in every language ---------- */

test('ticket e-mails build for tr / en / ar without throwing', () => {
  const ticket = { _id: '507f1f77bcf86cd799439011', name: 'Ali Veli', email: 'ali@example.com', company: '', phone: '', product: 'RD 5000', orderRef: '', category: 'fault', subject: 'Depo kapağı çatladı', message: 'Mesaj metni', files: [], createdAt: new Date(), language: 'tr' };

  const team = buildTicketEmail(ticket);
  assert.match(team.subject, /fault|Arıza/i);
  assert.ok(team.html.includes(ticketReference(ticket._id)));

  for (const language of ['tr', 'en', 'ar']) {
    const customer = buildCustomerConfirmation({ ...ticket, language });
    assert.ok(customer.html.includes(ticketReference(ticket._id)));
    assert.ok(customer.subject.length > 0);

    const reply = buildReplyEmail({ ...ticket, language }, 'Değişim kargoya verildi.');
    assert.ok(reply.html.includes('Değişim kargoya verildi.'));
  }

  const followup = buildCustomerFollowupEmail(ticket, 'Fotoğrafı ekledim.');
  assert.ok(followup.html.includes('Fotoğrafı ekledim.'));
});
