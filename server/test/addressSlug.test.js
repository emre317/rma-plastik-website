import test from 'node:test';
import assert from 'node:assert/strict';

import { memoryModel } from './helpers/memoryModels.js';

process.env.JWT_SECRET = 'a'.repeat(40);
delete process.env.ANTHROPIC_API_KEY;

const models = {};
for (const name of ['AdminUser', 'AuditLog', 'ProductFamily', 'ProductGroup', 'Sector', 'Post', 'SiteSettings']) {
  models[name] = (await import(`../models/${name}.js`)).default;
  memoryModel(models[name]);
}
const { AdminUser } = models;
const { createToken } = await import('../controllers/authController.js');
const { toPublicFamily } = await import('../controllers/productFamilyController.js');
const { publicPosts } = await import('../controllers/mediaController.js');
const { publicSectors } = await import('../controllers/catalogueController.js');
const { cleanAddress } = await import('../services/addressSlug.js');
const { default: app } = await import('../app.js');

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/admin`;
test.after(() => server.close());

const editor = await AdminUser.create({ name: 'Mehmet', email: 'mehmet@rmaplastik.com', password: 'Sifre12345', role: 'content' });
const send = (method, path, body) =>
  fetch(`${base}${path}`, {
    method,
    headers: { Authorization: `Bearer ${createToken(editor)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then(async (res) => ({ status: res.status, body: await res.json() }));

const family = (familyId, title, extra = {}) => ({ familyId, columns: ['volume'], i18n: { tr: { title }, en: { title: familyId } }, rows: [], ...extra });

test('typed addresses are cleaned', () => {
  assert.equal(cleanAddress('Dikey Şişe Tankları '), 'dikey-sise-tanklari');
  assert.equal(cleanAddress(''), '');
  assert.equal(cleanAddress(undefined), undefined);
});

test('product table: Turkish address from the built-in list or the title, kept, never twice', async () => {
  const builtIn = await send('POST', '/product-families', family('vertical-tanks', 'Dikey Depolar'));
  assert.equal(builtIn.status, 201);
  assert.equal(builtIn.body.data.slugTr, 'dikey-tanklar');

  const fromTitle = await send('POST', '/product-families', family('bottle-tanks', 'Şişe Tankları'));
  assert.equal(fromTitle.body.data.slugTr, 'sise-tanklari');

  // Same title: the next free address
  const twin = await send('POST', '/product-families', family('bottle-tanks-2', 'Şişe Tankları'));
  assert.equal(twin.body.data.slugTr, 'sise-tanklari-2');

  // Typed address of another table: refused
  const taken = await send('PUT', `/product-families/${twin.body.data._id}`, family('bottle-tanks-2', 'Şişe Tankları', { slugTr: 'sise-tanklari' }));
  assert.equal(taken.status, 409);
  assert.match(taken.body.message, /başka bir kayıtta/);

  // Not sent (older screen): kept, even when the title changes
  const renamed = await send('PUT', `/product-families/${fromTitle.body.data._id}`, family('bottle-tanks', 'Cam Şişe Tankları'));
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.data.slugTr, 'sise-tanklari');

  // Typed one: saved and published with the table
  const typed = await send('PUT', `/product-families/${fromTitle.body.data._id}`, family('bottle-tanks', 'Cam Şişe Tankları', { slugTr: 'Cam Şişe' }));
  assert.equal(typed.body.data.slugTr, 'cam-sise');
  assert.equal(toPublicFamily(typed.body.data).slugTr, 'cam-sise');
});

test('sector and blog post addresses', async () => {
  const sector = await send('POST', '/sectors', { sectorId: 'mining', i18n: { tr: { title: 'Madencilik' }, en: { title: 'Mining' } }, products: [] });
  assert.equal(sector.status, 201);
  assert.equal(sector.body.data.slugTr, 'madencilik');
  assert.equal((await publicSectors()).find((item) => item.id === 'mining').slugTr, 'madencilik');

  const post = await send('POST', '/posts', {
    slug: 'su-deposu-secimi',
    status: 'published',
    i18n: { tr: { title: 'Su deposu seçimi', body: 'x' }, en: { title: 'Choosing a water tank', body: 'x' } },
  });
  assert.equal(post.status, 201);
  assert.equal(post.body.data.slugEn, 'choosing-a-water-tank');
  assert.equal((await publicPosts())[0].slugEn, 'choosing-a-water-tank');

  const other = await send('POST', '/posts', {
    slug: 'baska',
    slugEn: 'choosing-a-water-tank',
    i18n: { tr: { title: 'Başka', body: 'x' } },
  });
  assert.equal(other.status, 409);
});
