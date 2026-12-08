import test from 'node:test';
import assert from 'node:assert/strict';

import { whatsappOfferMessage, whatsappPlain } from '../../client/src/data/offerText.js';
import { parseWhatsapp, parseWhatsappInline } from '../../client/src/utils/whatsappFormat.js';

const quote = { _id: '64f0c0ffee00000000abc123', name: 'Ahmet Yılmaz' };
const nbsp = (text) => text.replace(/[  ]/g, ' ');

test('the WhatsApp message lists each line with the name and amount in bold and the discount struck out', () => {
  const text = nbsp(whatsappOfferMessage(quote, {
    language: 'tr',
    currency: 'TRY',
    vatRate: 20,
    validUntil: '2026-12-31',
    incoterm: 'EXW',
    deliveryTime: '10 iş günü',
    paymentTerms: 'Peşin',
    lines: [
      { name: 'RD 5000 Su Deposu', quantity: 2, unitPrice: 18500 },
      { name: 'RD 2000 HK  Su Deposu\n', quantity: 1, unitPrice: 9800, discount: 5 },
      { name: 'Nakliye', quantity: 1, unit: 'sefer', unitPrice: 4000 },
    ],
  }, { url: 'https://example.com/f', reference: 'T-1' }));

  const lines = text.split('\n');
  const heading = lines.indexOf('*Teklif kalemleri*');
  assert.ok(heading > 0);
  assert.deepEqual(lines.slice(heading + 1, heading + 7), [
    '1. *RD 5000 Su Deposu*',
    '    2 adet × ₺18.500,00 = *₺37.000,00*',
    '2. *RD 2000 HK Su Deposu*',
    '    1 adet × ~₺9.800,00~ ₺9.310,00 _(%5 iskonto)_ = *₺9.310,00*',
    '3. *Nakliye*',
    '    1 sefer × ₺4.000,00 = *₺4.000,00*',
  ]);
  assert.deepEqual(lines.slice(heading + 8, heading + 14), [
    '💰 *Genel Toplam: ₺60.372,00*',
    '_KDV %20 dahil_',
    '',
    '📅 Geçerlilik: 31 Aralık 2026',
    '🚚 Teslim: EXW · 10 iş günü',
    '💳 Ödeme: Peşin',
  ]);
});

test('long offers show the first eight lines and count the rest; other languages are translated', () => {
  const lines = Array.from({ length: 12 }, (_, index) => ({ name: `Tank ${index + 1}`, quantity: 1.5, unitPrice: 100, discount: index === 0 ? 10 : 0 }));
  const text = nbsp(whatsappOfferMessage(quote, { language: 'en', currency: 'USD', lines }, { url: 'u', reference: 'T-2' }));

  assert.ok(text.includes('*Items*'));
  assert.ok(text.includes('1. *Tank 1*\n    1.5 pcs × ~$100.00~ $90.00 _(10% discount)_ = *$135.00*'));
  assert.ok(text.includes('8. *Tank 8*'));
  assert.ok(!text.includes('9. *Tank 9*'));
  assert.ok(text.includes('_… and 4 more items (full list in the proforma invoice)_'));
  assert.ok(text.includes('💰 *Total: $1,785.00*'));
  assert.ok(!text.includes('VAT'));

  const ten = whatsappOfferMessage(quote, { language: 'ar', currency: 'EUR', lines: lines.slice(0, 10) }, { url: 'u', reference: 'T-3' });
  assert.ok(ten.includes('*بنود العرض*'));
  assert.ok(ten.includes('10. *Tank 10*'));
  assert.ok(ten.includes('_(خصم 10%)_'));
});

test('an offer without lines or terms has neither block', () => {
  const text = whatsappOfferMessage(quote, { language: 'tr', lines: [] }, { url: 'u', reference: 'T-4' });
  assert.ok(!text.includes('Teklif kalemleri'));
  assert.ok(!text.includes('📅'));
  assert.ok(!text.includes('🚚'));
});

test('formatting marks typed in names cannot break the message formatting', () => {
  assert.equal(whatsappPlain('Tank 2*500 _HK_ ~x~ `y`'), 'Tank 2∗500 ˍHKˍ ∼x∼ ˋyˋ');
  const text = whatsappOfferMessage({ ...quote, name: '*Ali*' }, {
    language: 'tr',
    lines: [{ name: 'Tank 2*500', unit: 'm_3', quantity: 1, unitPrice: 1 }],
  }, { url: 'u', reference: 'T-5' });
  assert.ok(text.includes('Sayın ∗Ali∗,'));
  assert.ok(text.includes('1. *Tank 2∗500*'));
  assert.ok(text.includes('1 mˍ3 ×'));
});

const plain = (parts) => parts.map((part) => (part.children ? `<${part.type}>${plain(part.children)}</${part.type}>` : part.type === 'text' ? part.text : `<${part.type}>${part.text}</${part.type}>`)).join('');

test('the preview reads WhatsApp formatting the way the app shows it', () => {
  assert.equal(plain(parseWhatsappInline('1 adet × ~₺9.800,00~ ₺9.310,00 _(%5 iskonto)_ = *₺9.310,00*')),
    '1 adet × <strike>₺9.800,00</strike> ₺9.310,00 <italic>(%5 iskonto)</italic> = <bold>₺9.310,00</bold>');
  assert.equal(plain(parseWhatsappInline('💰 *Genel Toplam: ₺60.372,00*')), '💰 <bold>Genel Toplam: ₺60.372,00</bold>');
  assert.equal(plain(parseWhatsappInline('*bold _and italic_*')), '<bold>bold <italic>and italic</italic></bold>');
  // Not formatting: inside words, spaces next to the marks, unpaired marks
  assert.equal(plain(parseWhatsappInline('2*3*4 and * no * and snake_case_name and 5*')), '2*3*4 and * no * and snake_case_name and 5*');
  assert.equal(plain(parseWhatsappInline('`PF-1` and ```mono *x*```')), '<code>PF-1</code> and <mono>mono *x*</mono>');
  assert.equal(plain(parseWhatsappInline('see https://example.com/a?b=1 now')), 'see <link>https://example.com/a?b=1</link> now');

  const lines = parseWhatsapp('> quoted\n\nplain');
  assert.equal(lines.length, 3);
  assert.equal(lines[0].quote, true);
  assert.equal(plain(lines[0].parts), 'quoted');
  assert.deepEqual(lines[1].parts, []);
});
