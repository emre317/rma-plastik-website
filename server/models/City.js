import mongoose from 'mongoose';

import { CONTENT_LANGUAGES } from '../config/languages.js';
import { addressField } from '../services/addressSlug.js';

/*
  City (Şehir, e.g. "Mersin") managed in the admin panel: one landing page per
  city with its own text, image and SEO title/description. Used for local SEO
  (a visitor searching "<şehir> su deposu" should land on a page that actually
  talks about that city), not a generic templated page repeated for every city.
*/

const textSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, default: '', maxlength: 120 },
    description: { type: String, trim: true, default: '', maxlength: 4000 },
    seoTitle: { type: String, trim: true, default: '', maxlength: 70 },
    seoDescription: { type: String, trim: true, default: '', maxlength: 170 },
  },
  { _id: false }
);

const nameSchema = new mongoose.Schema(
  { name: { type: String, trim: true, default: '', maxlength: 120 } },
  { _id: false }
);

const sectionTextSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, default: '', maxlength: 160 },
    body: { type: String, trim: true, default: '', maxlength: 3000 },
  },
  { _id: false }
);

// A titled sub-section on a city page (e.g. "Mersin Tonluk Depo Fiyatları"): admin
// adds as many as they want, each with its own heading + body text per language
const sectionSchema = new mongoose.Schema(
  {
    i18n: Object.fromEntries(CONTENT_LANGUAGES.map((lang) => [lang, { type: sectionTextSchema, default: () => ({}) }])),
  },
  { _id: false }
);

// A product this city page features: either a product group (optionally only some
// of its tables), or a single litre volume (a real catalogue model of that capacity)
const productSchema = new mongoose.Schema(
  {
    group: { type: String, trim: true, default: '', maxlength: 60 },
    families: { type: [{ type: String, trim: true, maxlength: 80 }], default: [] },
    // Litre volume (e.g. 1000): a card for that capacity's real model, links to /water-tanks/<volume>
    volume: { type: Number, default: 0, min: 0, max: 100000 },
    // Own photo for this product on this city page; empty: the group's/table's/model's photo
    image: { type: String, trim: true, default: '', maxlength: 300 },
    i18n: Object.fromEntries(CONTENT_LANGUAGES.map((lang) => [lang, { type: nameSchema, default: () => ({}) }])),
  },
  { _id: false }
);

const citySchema = new mongoose.Schema(
  {
    // English/Arabic address (/en/cities/<citySlug>, /ar/cities/<citySlug>); also the panel's own key
    citySlug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[a-z0-9-]{2,60}$/, 'Adres yalnızca küçük harf, rakam ve tire içerebilir.'],
    },
    // Turkish address on the site (/tr/sehirler/<slugTr>); empty: from the Turkish title
    slugTr: addressField,
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
    // Shown in the footer's "Lokasyonlar" list (admin picks which cities, usually a handful)
    footerFeatured: { type: Boolean, default: false },
    image: { type: String, trim: true, default: '', maxlength: 300 },
    i18n: Object.fromEntries(CONTENT_LANGUAGES.map((lang) => [lang, { type: textSchema, default: () => ({}) }])),
    products: { type: [productSchema], default: [] },
    // Titled sub-sections (e.g. Fiyatları/Modelleri/Özellikleri/Su Depoları): admin-authored, any number
    sections: { type: [sectionSchema], default: [] },
  },
  { timestamps: true }
);

citySchema.index({ order: 1, createdAt: 1 });

export default mongoose.model('City', citySchema);
