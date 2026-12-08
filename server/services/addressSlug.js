import slugify, { SLUG_PATTERN } from '../../client/src/utils/slugify.js';

/*
  Language addresses saved in the panel (client/src/i18n/routeSlugs.js):
  slugTr of product tables, groups and sectors (/tr/urun-tablolari/<slugTr>),
  slugEn of blog posts (/en/blog/<slugEn>, /ar/blog/<slugEn>).
  Empty: the site makes the address from the title.
*/

export const ADDRESS_MESSAGE = 'Adres yalnızca küçük harf, rakam ve tire içerebilir.';

// Mongoose field: '' or a slug
export const addressField = {
  type: String,
  trim: true,
  lowercase: true,
  default: '',
  maxlength: 120,
  match: [/^$|^[a-z0-9]+(?:-[a-z0-9]+)*$/, ADDRESS_MESSAGE],
};

/* "Dikey Tanklar" -> "dikey-tanklar"; anything but a string -> undefined (field not sent: kept) */
export function cleanAddress(value) {
  if (typeof value !== 'string') return undefined;
  const slug = slugify(value);
  return SLUG_PATTERN.test(slug) ? slug : '';
}

/*
  Message when `slug` is already the address (or the id) of another record,
  else ''. fields: the record fields to compare with, e.g. ['slugTr', 'familyId'].
*/
export async function addressConflict(Model, fields, slug, excludeId) {
  if (!slug) return '';
  const query = { $or: fields.map((field) => ({ [field]: slug })) };
  if (excludeId) query._id = { $ne: excludeId };
  const taken = await Model.exists(query);
  return taken ? `“${slug}” adresi başka bir kayıtta kullanılıyor; farklı bir adres yazın.` : '';
}

/*
  Address for a record saved with an empty field: made once from its title
  (or the built-in address), then kept even if the title changes later, so
  links stay valid. A taken address gets -2, -3 …
*/
export async function freeAddress(Model, fields, base, excludeId) {
  const start = cleanAddress(base || '');
  if (!start) return '';

  for (let n = 1; n < 100; n += 1) {
    const slug = n === 1 ? start : `${start}-${n}`;
    // eslint-disable-next-line no-await-in-loop
    if (!(await addressConflict(Model, fields, slug, excludeId))) return slug;
  }
  return '';
}
