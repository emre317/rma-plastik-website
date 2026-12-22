import mongoose from 'mongoose';

import City from '../models/City.js';
import { CONTENT_LANGUAGES } from '../config/languages.js';
import { markContentChanged } from '../models/SiteSettings.js';
import { addressConflict, cleanAddress, freeAddress } from '../services/addressSlug.js';

/*
  Cities (Şehirler): one SEO landing page per city (/tr/sehirler/<slugTr>),
  each with its own text, image and SEO title/description, managed in the
  admin panel. See client/src/pages/CityDetail for the public page.
*/

const IMAGE_PATTERN = /^\/(uploads|images)\/[\w./-]{1,280}$/;
const CITY_TEXT = { title: 120, description: 4000, seoTitle: 70, seoDescription: 170 };
const GROUP_ID = /^[A-Za-z0-9-]{2,60}$/;
const MAX_PRODUCTS = 40;
const MAX_SECTIONS = 12;
const SECTION_TEXT = { title: 160, body: 3000 };

const str = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const fail = (res, status, message) => res.status(status).json({ success: false, message });
const validId = (id) => mongoose.isValidObjectId(id);
const num = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

const cleanImage = (value) => {
  const image = str(value, 300);
  return IMAGE_PATTERN.test(image) && !image.includes('..') ? image : '';
};

const texts = (source, fields) =>
  Object.fromEntries(
    CONTENT_LANGUAGES.map((lang) => [
      lang,
      Object.fromEntries(Object.entries(fields).map(([field, max]) => [field, str(source?.[lang]?.[field], max)])),
    ])
  );

function handleError(res, error, label) {
  if (error instanceof mongoose.Error.ValidationError) {
    return fail(res, 400, Object.values(error.errors)[0]?.message || 'Lütfen alanları kontrol edin.');
  }

  if (error?.code === 11000) {
    return fail(res, 409, 'Bu kimlik başka bir kayıtta kullanılıyor.');
  }

  console.error(`${label}:`, error);
  return fail(res, 500, 'İşlem tamamlanamadı.');
}

// Turkish address: kept when not sent (older screens)
const addressPart = (body) => {
  const slugTr = cleanAddress(body.slugTr);
  return slugTr !== undefined ? { slugTr } : {};
};

function cityPayload(body = {}) {
  const products = (Array.isArray(body.products) ? body.products : [])
    .slice(0, MAX_PRODUCTS)
    .map((product) => {
      const volume = Math.max(0, Math.min(100000, Math.round(Number(product?.volume)) || 0));
      // A product may pick a group/table, a single litre volume, or both — when both
      // are set, the site shows the model of that volume within that group (e.g. a
      // specific "yatay" tank at 1.000 L), falling back to the group if none matches.
      return {
        group: GROUP_ID.test(str(product?.group, 60)) ? str(product.group, 60) : '',
        families: (Array.isArray(product?.families) ? product.families : [])
          .map((id) => str(id, 80))
          .filter((id) => /^[a-z0-9-]{2,80}$/.test(id))
          .slice(0, 20),
        volume,
        image: cleanImage(product?.image),
        i18n: texts(product?.i18n, { name: 120 }),
      };
    })
    .filter((product) => product.group || product.volume > 0);

  const sections = (Array.isArray(body.sections) ? body.sections : [])
    .slice(0, MAX_SECTIONS)
    .map((section) => ({ i18n: texts(section?.i18n, SECTION_TEXT) }))
    .filter((section) => Object.values(section.i18n).some((entry) => entry.title || entry.body));

  return {
    citySlug: str(body.citySlug, 60).toLowerCase(),
    ...addressPart(body),
    order: num(body.order, 0),
    published: body.published === undefined ? true : Boolean(body.published),
    footerFeatured: Boolean(body.footerFeatured),
    image: cleanImage(body.image),
    i18n: texts(body.i18n, CITY_TEXT),
    products,
    sections,
  };
}

/* ---------- Public snapshot ---------- */

export async function publicCities() {
  const cities = await City.find({ published: true }).sort({ order: 1, createdAt: 1 });

  return cities.map((city) => ({
    id: city.citySlug,
    ...(city.slugTr ? { slugTr: city.slugTr } : {}),
    ...(city.footerFeatured ? { footerFeatured: true } : {}),
    image: city.image || '',
    i18n: texts(city.i18n, CITY_TEXT),
    products: city.products.map((product) => ({
      group: product.group,
      families: product.families,
      ...(product.volume ? { volume: product.volume } : {}),
      ...(product.image ? { image: product.image } : {}),
      i18n: texts(product.i18n, { name: 120 }),
    })),
    sections: city.sections.map((section) => ({ i18n: texts(section.i18n, SECTION_TEXT) })),
  }));
}

/* ---------- Admin ---------- */

export async function listCities(req, res) {
  try {
    const cities = await City.find().sort({ order: 1, createdAt: 1 });
    return res.json({ success: true, data: cities });
  } catch (error) {
    return handleError(res, error, 'List cities error');
  }
}

export async function getCity(req, res) {
  try {
    if (!validId(req.params.id)) return fail(res, 404, 'Şehir bulunamadı.');
    const city = await City.findById(req.params.id);
    if (!city) return fail(res, 404, 'Şehir bulunamadı.');
    return res.json({ success: true, data: city });
  } catch (error) {
    return handleError(res, error, 'Get city error');
  }
}

export async function createCity(req, res) {
  try {
    const data = cityPayload(req.body);
    if (!data.i18n.tr.title) return fail(res, 400, 'Türkçe şehir adı zorunludur.');
    if (!data.citySlug) return fail(res, 400, 'Adres zorunludur.');

    const conflict = await addressConflict(City, ['slugTr', 'citySlug'], data.slugTr);
    if (conflict) return fail(res, 409, conflict);
    if (!data.slugTr) data.slugTr = await freeAddress(City, ['slugTr', 'citySlug'], data.i18n.tr.title);

    const city = await City.create(data);
    await markContentChanged();
    return res.status(201).json({ success: true, data: city });
  } catch (error) {
    return handleError(res, error, 'Create city error');
  }
}

export async function updateCity(req, res) {
  try {
    if (!validId(req.params.id)) return fail(res, 404, 'Şehir bulunamadı.');
    const data = cityPayload(req.body);
    if (!data.i18n.tr.title) return fail(res, 400, 'Türkçe şehir adı zorunludur.');

    const current = await City.findById(req.params.id);
    if (!current) return fail(res, 404, 'Şehir bulunamadı.');

    // English/Arabic address: editable, but clearing it keeps the current one (old /en, /ar links stay valid)
    if (!data.citySlug) data.citySlug = current.citySlug;

    const conflict = (await addressConflict(City, ['slugTr', 'citySlug'], data.slugTr, current._id))
      || (await addressConflict(City, ['slugTr', 'citySlug'], data.citySlug, current._id));
    if (conflict) return fail(res, 409, conflict);
    if (data.slugTr === '') data.slugTr = await freeAddress(City, ['slugTr', 'citySlug'], data.i18n.tr.title, current._id);

    Object.assign(current, data);
    await current.save();

    await markContentChanged();
    return res.json({ success: true, data: current });
  } catch (error) {
    return handleError(res, error, 'Update city error');
  }
}

export async function deleteCity(req, res) {
  try {
    if (!validId(req.params.id)) return fail(res, 404, 'Şehir bulunamadı.');
    const city = await City.findByIdAndDelete(req.params.id);
    if (!city) return fail(res, 404, 'Şehir bulunamadı.');

    await markContentChanged();
    return res.json({ success: true });
  } catch (error) {
    return handleError(res, error, 'Delete city error');
  }
}
