import test from 'node:test';
import assert from 'node:assert/strict';

const { createPathTranslator } = await import('../../client/src/i18n/pathTranslator.js');
const { PAGE_WORDS } = await import('../../client/src/i18n/routeSlugs.js');

const t = createPathTranslator({
  families: [
    { id: 'vertical-tanks', i18n: { tr: { title: 'Dikey Tanklar' } } },
    { id: 'underground-vertical-tanks', i18n: { tr: { title: 'Yeraltı Tankları' } } },
    { id: 'underground-horizontal-tanks', i18n: { tr: { title: 'Yeraltı Tankları' } } },
    { id: 'new-family', i18n: { tr: { title: 'Yeni Şişe Tankları' } } },
    { id: 'other-family', i18n: { tr: { title: 'Yeni Şişe Tankları' } } },
    { id: 'saved-family', slugTr: 'kayitli-adres', i18n: { tr: { title: 'Başka' } } },
  ],
  groups: [{ id: 'twoLayer' }, { id: 'myGroup', i18n: { tr: { title: 'Benim Grubum' } } }],
  sectors: [{ slug: 'water', title: 'Su Depolama' }, { slug: 'mining', title: 'Madencilik' }],
  posts: [
    { slug: 'su-deposu-nasil-secilir', i18n: { en: { title: 'How to choose a water tank' } } },
    { slug: 'yalniz-turkce', i18n: { tr: { title: 'Yalnız Türkçe' } } },
    { slug: 'kayitli', slugEn: 'saved-english', i18n: { en: { title: 'Whatever' } } },
  ],
});

test('Turkish pages get Turkish words, English and Arabic keep the English ones', () => {
  assert.equal(t.toPublicPath('/tr/contact'), '/tr/iletisim');
  assert.equal(t.toPublicPath('/tr/products'), '/tr/urunler');
  assert.equal(t.toPublicPath('/tr/custom-molding/project'), '/tr/ozel-uretim/proje');
  assert.equal(t.toPublicPath('/tr/blog'), '/tr/blog');
  assert.equal(t.toPublicPath('/tr/kvkk'), '/tr/kvkk');
  assert.equal(t.toPublicPath('/tr/cerez-politikasi'), '/tr/cerez-politikasi');
  assert.equal(t.toPublicPath('/en/contact'), '/en/contact');
  assert.equal(t.toPublicPath('/ar/custom-molding/project'), '/ar/custom-molding/project');
  assert.equal(t.toPublicPath('/en/kvkk'), '/en/privacy-policy');
  assert.equal(t.toPublicPath('/ar/cerez-politikasi'), '/ar/cookie-policy');
  assert.equal(t.toPublicPath('/tr'), '/tr');
  assert.equal(t.toPublicPath('/admin/posts'), '/admin/posts');
});

test('model pages: table name in Turkish, model code unchanged, datasheet translated', () => {
  assert.equal(t.toPublicPath('/tr/product-tables/vertical-tanks/rd-200'), '/tr/urun-tablolari/dikey-tanklar/rd-200');
  assert.equal(t.toPublicPath('/tr/product-tables/vertical-tanks/rd-200/datasheet'), '/tr/urun-tablolari/dikey-tanklar/rd-200/teknik-foy');
  assert.equal(t.toPublicPath('/en/product-tables/vertical-tanks/rd-200/datasheet'), '/en/product-tables/vertical-tanks/rd-200/datasheet');
});

test('addresses come from the panel, the built-in list, else the Turkish title, never twice', () => {
  assert.equal(t.toPublicPath('/tr/product-tables/saved-family/x'), '/tr/urun-tablolari/kayitli-adres/x');
  assert.equal(t.toPublicPath('/tr/product-tables/underground-vertical-tanks/x'), '/tr/urun-tablolari/yeralti-dikey-tanklar/x');
  assert.equal(t.toPublicPath('/tr/product-tables/underground-horizontal-tanks/x'), '/tr/urun-tablolari/yeralti-yatay-tanklar/x');
  assert.equal(t.toPublicPath('/tr/product-tables/new-family/x'), '/tr/urun-tablolari/yeni-sise-tanklari/x');
  assert.equal(t.toPublicPath('/tr/product-tables/other-family/x'), '/tr/urun-tablolari/yeni-sise-tanklari-2/x');
  assert.equal(t.toPublicPath('/tr/industries/water'), '/tr/sektorler/su-depolama');
  assert.equal(t.toPublicPath('/tr/industries/mining'), '/tr/sektorler/madencilik');
  assert.equal(t.toPublicPath('/en/industries/mining'), '/en/industries/mining');
});

test('blog: Turkish slug in Turkish, English slug in English and Arabic', () => {
  assert.equal(t.toPublicPath('/tr/blog/su-deposu-nasil-secilir'), '/tr/blog/su-deposu-nasil-secilir');
  assert.equal(t.toPublicPath('/en/blog/su-deposu-nasil-secilir'), '/en/blog/how-to-choose-a-water-tank');
  assert.equal(t.toPublicPath('/ar/blog/su-deposu-nasil-secilir'), '/ar/blog/how-to-choose-a-water-tank');
  assert.equal(t.toPublicPath('/en/blog/kayitli'), '/en/blog/saved-english');
  // No English title: the Turkish slug is kept
  assert.equal(t.toPublicPath('/ar/blog/yalniz-turkce'), '/ar/blog/yalniz-turkce');
});

test('anchors of the list pages, search and hash kept', () => {
  assert.equal(t.toPublicPath('/tr/product-tables#vertical-tanks'), '/tr/urun-tablolari#dikey-tanklar');
  assert.equal(t.toPublicPath('/tr/products#twoLayer'), '/tr/urunler#cift-katmanli-tanklar');
  assert.equal(t.toPublicPath('/tr/products#myGroup'), '/tr/urunler#benim-grubum');
  assert.equal(t.toPublicPath('/tr/industries#water'), '/tr/sektorler#su-depolama');
  assert.equal(t.toPublicPath('/tr/contact?topic=x#teklif-formu'), '/tr/iletisim?topic=x#teklif-formu');
  assert.equal(t.toPublicPath('/en/product-tables#vertical-tanks'), '/en/product-tables#vertical-tanks');
});

test('every public address leads back to the same page', () => {
  const paths = [
    '/tr', '/tr/company', '/tr/products', '/tr/water-tanks', '/tr/tank-finder', '/tr/compare',
    '/tr/product-tables', '/tr/product-tables/vertical-tanks/rd-200', '/tr/product-tables/vertical-tanks/rd-200/datasheet',
    '/tr/custom-molding', '/tr/custom-molding/project', '/tr/industries', '/tr/industries/water', '/tr/contact',
    '/tr/blog', '/tr/blog/su-deposu-nasil-secilir', '/tr/videos', '/tr/certificates', '/tr/kvkk', '/tr/cerez-politikasi',
    '/tr/product-tables#other-family', '/tr/products#twoLayer?x', '/tr/unknown/page',
  ];

  ['tr', 'en', 'ar'].forEach((lang) => {
    paths.forEach((path) => {
      const canonical = path.replace(/^\/tr/, `/${lang}`);
      const published = t.toPublicPath(canonical);
      assert.equal(t.toCanonicalPath(published), canonical, `${canonical} -> ${published}`);
      assert.equal(t.toPublicPath(t.toCanonicalPath(published)), published);
    });
  });
});

test('old and mixed addresses are understood (and can be sent on)', () => {
  assert.equal(t.toCanonicalPath('/tr/contact'), '/tr/contact');
  assert.equal(t.toCanonicalPath('/tr/product-tables/vertical-tanks/rd-200'), '/tr/product-tables/vertical-tanks/rd-200');
  assert.equal(t.toCanonicalPath('/en/iletisim'), '/en/contact');
  assert.equal(t.toCanonicalPath('/en/urun-tablolari/dikey-tanklar/rd-200/teknik-foy'), '/en/product-tables/vertical-tanks/rd-200/datasheet');
  assert.equal(t.toCanonicalPath('/tr/privacy-policy'), '/tr/kvkk');
  assert.equal(t.toCanonicalPath('/tr/blog/how-to-choose-a-water-tank'), '/tr/blog/su-deposu-nasil-secilir');
  assert.equal(t.toCanonicalPath('/en/blog/su-deposu-nasil-secilir'), '/en/blog/su-deposu-nasil-secilir');
});

test('Turkish page words are unique and valid', () => {
  const words = Object.values(PAGE_WORDS.tr);
  assert.equal(new Set(words).size, words.length);
  words.forEach((word) => assert.match(word, /^[a-z0-9]+(?:-[a-z0-9]+)*$/));
});
