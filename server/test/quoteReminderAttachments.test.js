import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

import { memoryModel } from './helpers/memoryModels.js';

// Capture what would be sent instead of talking to an SMTP server
const { default: nodemailer } = await import('nodemailer');
const received = [];
nodemailer.createTransport = () => ({ sendMail: async (message) => { received.push(message); return { messageId: 'x' }; } });
Object.assign(process.env, { SMTP_HOST: 'smtp.example.com', SMTP_USER: 'u', SMTP_PASS: 'p' });

const { default: ProductFamily } = await import('../models/ProductFamily.js');
memoryModel(ProductFamily);
const { UPLOAD_ROOT } = await import('../middleware/upload.js');
const { sendReminderEmail } = await import('../services/quoteEmail.js');


test('a reminder carries proforma + technical drawing + datasheet', async () => {
  fs.mkdirSync(path.join(UPLOAD_ROOT, 'drawings'), { recursive: true });
  const file = path.join(UPLOAD_ROOT, 'drawings', '0f1e2d3c-4b5a-4968-8776-655443322110.pdf');
  fs.writeFileSync(file, '%PDF-1.4 drawing');
  try {
    await ProductFamily.create({ familyId: 'vertical-tanks', published: true, order: 1, i18n: { tr: { title: 'Dikey Tanklar' } }, columns: ['volume'], rows: [{ code: 'RD 5000', drawing: '/uploads/drawings/0f1e2d3c-4b5a-4968-8776-655443322110.pdf', values: {} }] });
    const quote = { _id: '665f1a2b3c4d5e6f7a8b9c0d', name: 'John', email: 'john@example.com' };
    const offer = { language: 'en', currency: 'USD', revision: 1, lines: [{ name: 'RD 5000 water tank', quantity: 1, unitPrice: 100 }], sentAt: new Date(), reminders: [] };
    await sendReminderEmail(quote, offer, {}, { pdf: Buffer.from('%PDF-1.4 p'), datasheets: [{ filename: 'RD 5000 - Datasheet.pdf', content: Buffer.from('%PDF-1.4 d'), contentType: 'application/pdf' }] }, 0);
    const names = (received.at(-1)?.attachments || []).map((item) => item.filename);
    assert.ok(names.some((n) => n.startsWith('PF-')));
    assert.ok(names.includes('RD 5000 - Technical Drawing.pdf'));
    assert.ok(names.includes('RD 5000 - Datasheet.pdf'));
  } finally {
    fs.rmSync(file, { force: true });
  }
});
