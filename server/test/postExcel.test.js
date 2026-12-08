import test from 'node:test';
import assert from 'node:assert/strict';

const { COLUMNS, planPostImport, postRows, parseDate, slugify } = await import('../../client/src/pages/AdminPosts/postExcel.js');

const header = COLUMNS.map((column) => column.header);
const row = (values) => COLUMNS.map((column) => values[column.key] ?? null);
const now = new Date('2026-12-08T10:00:00+03:00');

const existing = {
  _id: '6650000000000000000000a1',
  slug: 'rotasyonel-kaliplama-nedir',
  status: 'published',
  publishedAt: '2026-06-12T06:00:00.000Z',
  coverImage: '/uploads/blog/kapak.webp',
  youtubeId: '',
  relatedProducts: ['water-tanks'],
  i18n: {
    tr: { title: 'Rotasyonel kalıplama nedir?', category: 'Üretim', excerpt: 'Kısa özet', body: 'Türkçe metin', seoTitle: '', seoDescription: '' },
    en: { title: '', category: '', excerpt: '', body: '', seoTitle: '', seoDescription: '' },
    ar: {},
  },
};

test('a filled row becomes a new draft post in three languages', () => {
  const { items, errors } = planPostImport([header, row({
    'tr.title': 'Su deposu seçerken dikkat edilmesi gerekenler',
    'tr.body': '## Hacim\n\nİhtiyaca göre seçin.',
    'tr.category': 'Su Depoları',
    'en.title': 'Choosing a water tank',
    'en.body': 'English text',
    'ar.title': 'اختيار خزان المياه',
    'ar.body': 'نص عربي',
    youtube: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  })], [existing], now);

  assert.deepEqual(errors, []);
  assert.equal(items.length, 1);
  const [item] = items;
  assert.equal(item.action, 'create');
  assert.equal(item.slug, 'su-deposu-secerken-dikkat-edilmesi-gerekenler');
  assert.equal(item.payload.status, 'draft');
  assert.equal(item.payload.publishedAt, null);
  assert.equal(item.payload.youtubeId, 'dQw4w9WgXcQ');
  assert.deepEqual(item.langs, { tr: true, en: true, ar: true });
  assert.equal(item.payload.i18n.ar.title, 'اختيار خزان المياه');
  assert.equal(item.payload.i18n.tr.body, '## Hacim\n\nİhtiyaca göre seçin.');
});

test('a row at an existing address updates only the filled cells', () => {
  const { items } = planPostImport([header, row({
    slug: 'rotasyonel-kaliplama-nedir',
    'tr.title': 'Rotasyonel kalıplama nedir?',
    'en.title': 'What is rotational moulding?',
    'en.body': 'English text',
  })], [existing], now);

  const [item] = items;
  assert.equal(item.action, 'update');
  assert.equal(item.post, existing);
  assert.deepEqual(item.changes, ['EN başlık', 'EN metin']);
  // Untouched: Turkish texts, status, date, cover, related products
  assert.equal(item.payload.i18n.tr.body, 'Türkçe metin');
  assert.equal(item.payload.status, 'published');
  assert.equal(item.payload.publishedAt, existing.publishedAt);
  assert.equal(item.payload.coverImage, '/uploads/blog/kapak.webp');
  assert.deepEqual(item.payload.relatedProducts, ['water-tanks']);
});

test('the exported rows import back without changes, also by id after an address change', () => {
  const { rows } = postRows([existing]);
  assert.equal(rows[0][1], 'rotasyonel-kaliplama-nedir');
  assert.equal(rows[0][2], '');
  assert.equal(rows[0][3], 'Yayında');
  assert.equal(rows[0][4], '2026-06-12 09:00');

  assert.equal(planPostImport([header, ...rows], [existing], now).items[0].action, 'unchanged');

  rows[0][1] = 'rotomoulding';
  const [renamed] = planPostImport([header, ...rows], [existing], now).items;
  assert.equal(renamed.action, 'update');
  assert.deepEqual(renamed.changes, ['adres']);
  assert.equal(renamed.post, existing);
});

test('importing the same new rows twice does not add them twice', () => {
  const title = 'Rotasyonel kalıplama nedir?';
  const [item] = planPostImport([header, row({ 'tr.title': title, 'tr.body': 'Türkçe metin' })], [existing], now).items;
  assert.equal(item.action, 'unchanged');
});

test('bad rows are skipped with a reason, odd cells only warn', () => {
  const { items } = planPostImport([
    header,
    row({ 'en.title': 'No Turkish title', 'en.body': 'x' }),
    row({ 'tr.title': 'Aynı adres', slug: 'ayni-adres' }),
    row({ 'tr.title': 'Aynı adres 2', slug: 'ayni-adres' }),
    row({ 'tr.title': 'Tarihli', status: 'Yayında', publishedAt: '31.12.2026 14:30', youtube: 'not a video', coverImage: 'https://example.com/a.jpg' }),
    row({}),
    row({ 'tr.title': 'Garip durum', status: 'belki', publishedAt: '31.02.2026' }),
  ], [existing], now);

  assert.equal(items.length, 5); // the empty row is ignored
  assert.equal(items[0].action, 'skip');
  assert.match(items[0].reason, /Türkçe başlık/);
  assert.equal(items[1].action, 'create');
  assert.equal(items[2].action, 'skip');
  assert.match(items[2].reason, /3\. satırda da var/);

  const dated = items[3];
  assert.equal(dated.payload.status, 'published');
  assert.equal(dated.payload.publishedAt, '2026-12-31T11:30:00.000Z');
  assert.ok(dated.warnings.some((text) => text.startsWith('Zamanlandı')));
  assert.ok(dated.warnings.some((text) => text.startsWith('YouTube')));
  assert.ok(dated.warnings.some((text) => text.startsWith('Kapak görseli')));
  assert.equal(dated.payload.coverImage, '');

  const odd = items[4];
  assert.equal(odd.payload.status, 'draft');
  assert.equal(odd.payload.publishedAt, null);
  assert.ok(odd.warnings.some((text) => text.startsWith('Durum')));
  assert.ok(odd.warnings.some((text) => text.startsWith('Yayın tarihi')));
});

test('a file without the Turkish title column is refused', () => {
  const { items, errors } = planPostImport([['Title', 'Body'], ['a', 'b']], [], now);
  assert.equal(items.length, 0);
  assert.match(errors[0], /Başlık \(TR\)/);
});

test('dates and addresses are read the Turkish way', () => {
  assert.equal(parseDate('2026-12-10').toISOString(), '2026-12-10T06:00:00.000Z');
  assert.equal(parseDate('10.12.2026 14:30').toISOString(), '2026-12-10T11:30:00.000Z');
  // An Excel date cell (wall-clock time read as UTC)
  assert.equal(parseDate(new Date(Date.UTC(2026, 11, 10))).toISOString(), '2026-12-10T06:00:00.000Z');
  assert.equal(parseDate('yarın'), null);
  assert.equal(parseDate(''), '');
  assert.equal(slugify('Çelik mi, Polietilen mi? Şeffaf Karşılaştırma'), 'celik-mi-polietilen-mi-seffaf-karsilastirma');
});

test('English address: kept when empty, set from the cell, never given twice', () => {
  const other = { ...existing, _id: '6650000000000000000000b2', slug: 'baska-yazi', slugEn: 'another-post', i18n: { ...existing.i18n, tr: { ...existing.i18n.tr, title: 'Başka yazı' } } };
  const withEn = { ...existing, slugEn: 'what-is-rotational-moulding' };
  const col = COLUMNS.findIndex((column) => column.key === 'slugEn');
  assert.equal(COLUMNS[col].header, 'İngilizce Adres (EN/AR)');

  const { rows } = postRows([withEn]);
  assert.equal(rows[0][col], 'what-is-rotational-moulding');
  assert.equal(planPostImport([header, ...rows], [withEn, other], now).items[0].action, 'unchanged');

  rows[0][col] = '';
  const [kept] = planPostImport([header, ...rows], [withEn, other], now).items;
  assert.equal(kept.payload.slugEn, 'what-is-rotational-moulding');

  rows[0][col] = 'Rotational Moulding Explained';
  const [changed] = planPostImport([header, ...rows], [withEn, other], now).items;
  assert.equal(changed.action, 'update');
  assert.equal(changed.payload.slugEn, 'rotational-moulding-explained');
  assert.ok(changed.changes.includes('İngilizce adres'));

  rows[0][col] = 'another-post';
  const [taken] = planPostImport([header, ...rows], [withEn, other], now).items;
  assert.equal(taken.action, 'skip');
  assert.match(taken.reason, /başka bir yazıda/);
});
