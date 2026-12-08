import mongoose from 'mongoose';

import { CONTENT_LANGUAGES } from '../config/languages.js';
import { addressField } from '../services/addressSlug.js';

/*
  Product table family (e.g. "Dikey Tanklar") managed in the admin panel:
  texts in 3 languages, a column set and rows of measurements.
  Shown on /product-tables; families marked as water tank also feed /water-tanks.
*/

// Categories of the first version; a table now joins a product group (ProductGroup.groupId)
export const LEGACY_GROUPS = ['tanks', 'textile', 'chemical', 'food', 'other'];

export const COLUMN_KEYS = [
  'volume', 'diameter', 'height', 'length', 'width', 'cap', 'outlet', 'wheel', 'conical',
  'reducer', 'upperLength', 'bottomLength', 'upperDiameter', 'bottomDiameter', 'camber', 'throat', 'weight',
  'lengthOrHeight', 'depth',
];

export const WATER_USES = ['water', 'food', 'chemical', 'acid'];

// Photo galleries: the cover stays in `image`, further photos in `images`
// Feature list of a family (one per line in `i18n.<lang>.features`)
export const MAX_FEATURES = 20;
export const MAX_FEATURE_LENGTH = 160;

export const MAX_FAMILY_IMAGES = 16;
export const MAX_ROW_IMAGES = 12;
const IMAGE_PATH = /^\/(uploads|images)\/[\w./-]{1,280}$/;
// Technical drawing uploaded in the panel (PNG, JPG, PDF or DOCX; middleware/upload.js)
export const DRAWING_PATH = /^\/uploads\/drawings\/[0-9a-f-]{36}\.(png|jpg|pdf|docx)$/;
const drawing = {
  type: String,
  trim: true,
  default: '',
  maxlength: 120,
  validate: { validator: (value) => !value || DRAWING_PATH.test(value), message: 'Teknik çizim dosyası geçersiz.' },
};

const imageList = (max) => ({
  type: [{ type: String, trim: true, maxlength: 300, match: IMAGE_PATH }],
  default: [],
  validate: { validator: (list) => list.length <= max, message: `En fazla ${max} ek görsel eklenebilir.` },
});

const textSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, default: '', maxlength: 120 },
    text: { type: String, trim: true, default: '', maxlength: 800 },
    // "Standart özellikler" card of the model pages: a heading and one feature per line
    featuresTitle: { type: String, trim: true, default: '', maxlength: 80 },
    features: { type: String, trim: true, default: '', maxlength: 2400 },
  },
  { _id: false }
);

// Texts of one model (row): its own description and features, added to those of the group and family
const rowTextSchema = new mongoose.Schema(
  {
    text: { type: String, trim: true, default: '', maxlength: 800 },
    features: { type: String, trim: true, default: '', maxlength: 2400 },
  },
  { _id: false }
);

const rowSchema = new mongoose.Schema(
  {
    code: { type: String, trim: true, required: true, maxlength: 60 },
    image: { type: String, trim: true, default: '', maxlength: 300 },
    images: imageList(MAX_ROW_IMAGES),
    // The model's own technical drawing; empty: the family's drawing is offered
    drawing,
    // { volume: 1000, diameter: 102, cap: '40-60', ... } – keys from COLUMN_KEYS
    values: { type: mongoose.Schema.Types.Mixed, default: {} },
    i18n: Object.fromEntries(CONTENT_LANGUAGES.map((lang) => [lang, { type: rowTextSchema, default: () => ({}) }])),
  },
  { _id: false }
);

const productFamilySchema = new mongoose.Schema(
  {
    familyId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[a-z0-9-]{2,80}$/, 'Kimlik yalnızca küçük harf, rakam ve tire içerebilir.'],
    },
    // Turkish address on the site (/tr/urun-tablolari/<slugTr>); empty: from the Turkish title
    slugTr: addressField,
    // Product group the table belongs to (ProductGroup.groupId)
    group: { type: String, trim: true, default: '', maxlength: 60 },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
    image: { type: String, trim: true, default: '', maxlength: 300 },
    images: imageList(MAX_FAMILY_IMAGES),
    // Technical drawing shared by the models that have none of their own
    drawing,
    columns: {
      type: [{ type: String, enum: COLUMN_KEYS }],
      default: ['volume'],
    },
    i18n: Object.fromEntries(CONTENT_LANGUAGES.map((lang) => [lang, { type: textSchema, default: () => ({}) }])),
    rows: { type: [rowSchema], default: [] },
    waterTank: {
      enabled: { type: Boolean, default: false },
      orientation: { type: String, enum: ['vertical', 'horizontal'], default: 'vertical' },
      layer: { type: String, enum: ['single', 'double'], default: 'single' },
      uses: { type: [{ type: String, enum: WATER_USES }], default: ['water'] },
    },
  },
  { timestamps: true }
);

export default mongoose.model('ProductFamily', productFamilySchema);
