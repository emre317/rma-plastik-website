import test from 'node:test';
import assert from 'node:assert/strict';

import { whatsappOfferMessage } from '../../client/src/data/offerText.js';

const quote = { _id: '64f0c0ffee00000000abc123', name: 'Ahmet Yılmaz' };
const nbsp = (text) => text.replace(/[  ]/g, ' ');

test('the WhatsApp message lists each line with quantity, unit price, discount and amount', () => {
  const text = nbsp(whatsappOfferMessage(quote, {
    language: 'tr',
    currency: 'TRY',
    vatRate: 20,
    lines: [
      { name: 'RD 5000 Su Deposu', quantity: 2, unitPrice: 18500 },
      { name: 'RD 2000 HK  Su Deposu\n', quantity: 1, unitPrice: 9800, discount: 5 },
      { name: 'Nakliye', quantity: 1, unit: 'sefer', unitPrice: 4000 },
    ],
  }, { url: 'https://example.com/f', reference: 'T-1' }));

  const lines = text.split('\n');
  const heading = lines.indexOf('*Teklif kalemleri:*');
  assert.ok(heading > 0);
  assert.deepEqual(lines.slice(heading + 1, heading + 4), [
    '1. RD 5000 Su Deposu – 2 adet × ₺18.500,00 = ₺37.000,00',
    '2. RD 2000 HK Su Deposu – 1 adet × ₺9.800,00 (%5 iskonto) = ₺9.310,00',
    '3. Nakliye – 1 sefer × ₺4.000,00 = ₺4.000,00',
  ]);
  // The list comes before the total
  assert.ok(lines.findIndex((line) => line.startsWith('Genel Toplam:')) > heading + 3);
});

test('long offers show the first eight lines and count the rest; other languages are translated', () => {
  const lines = Array.from({ length: 12 }, (_, index) => ({ name: `Tank ${index + 1}`, quantity: 1.5, unitPrice: 100, discount: index === 0 ? 10 : 0 }));
  const text = nbsp(whatsappOfferMessage(quote, { language: 'en', currency: 'USD', lines }, { url: 'u', reference: 'T-2' }));

  assert.ok(text.includes('*Items:*'));
  assert.ok(text.includes('1. Tank 1 – 1.5 pcs × $100.00 (10% discount) = $135.00'));
  assert.ok(text.includes('8. Tank 8'));
  assert.ok(!text.includes('9. Tank 9'));
  assert.ok(text.includes('… and 4 more items (full list in the proforma invoice)'));

  // Up to ten lines are all shown
  const ten = whatsappOfferMessage(quote, { language: 'ar', currency: 'EUR', lines: lines.slice(0, 10) }, { url: 'u', reference: 'T-3' });
  assert.ok(ten.includes('*بنود العرض:*'));
  assert.ok(ten.includes('10. Tank 10'));
  assert.ok(ten.includes('خصم 10%'));
});

test('an offer without lines has no list', () => {
  const text = whatsappOfferMessage(quote, { language: 'tr', lines: [] }, { url: 'u', reference: 'T-4' });
  assert.ok(!text.includes('Teklif kalemleri'));
});
