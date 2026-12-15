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
    image: { type: String, trim: true, default: '', maxlength: 300 },
    i18n: Object.fromEntries(CONTENT_LANGUAGES.map((lang) => [lang, { type: textSchema, default: () => ({}) }])),
  },
  { timestamps: true }
);

citySchema.index({ order: 1, createdAt: 1 });

export default mongoose.model('City', citySchema);
