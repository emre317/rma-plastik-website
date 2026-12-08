/*
  Blog posts in Excel, in Turkish, English and Arabic (admin panel).

  Sheet "Yazılar": one row per post. Common columns (address, status,
  publication date, YouTube, cover image) then, for each language, title,
  category, excerpt, text (Markdown), SEO title and SEO description.

  Import never saves by itself: planPostImport() returns what each row would
  do (new post, update, no change, skipped) for the panel to show, and the
  panel saves the rows the user confirms with the usual post API.
    - A row is matched to a post by "Kimlik" (filled in exported files), else
      by its address; an unmatched row is a new post.
    - On an existing post an empty cell leaves the field as it is.
    - A new post without a status is a draft.
  The Excel libraries are loaded only when the buttons are used; the planning
  part has no imports so the server tests can run it.
*/

export const LANGS = ['tr', 'en', 'ar'];
const LANG_LABELS = { tr: 'TR', en: 'EN', ar: 'AR' };

export const TEXT_FIELDS = [
  { key: 'title', label: 'Başlık', max: 160, width: 34 },
  { key: 'category', label: 'Kategori', max: 60, width: 18 },
  { key: 'excerpt', label: 'Özet', max: 400, width: 40 },
  { key: 'body', label: 'Metin', max: 60000, width: 60 },
  { key: 'seoTitle', label: 'SEO Başlığı', max: 70, width: 30 },
  { key: 'seoDescription', label: 'SEO Açıklaması', max: 170, width: 40 },
];

const COMMON = [
  { key: 'id', label: 'Kimlik (değiştirmeyin)', width: 26 },
  { key: 'slug', label: 'Sayfa Adresi', width: 30 },
  // English and Arabic page address (/en/blog/<slugEn>); `slug` is the Turkish one
  { key: 'slugEn', label: 'İngilizce Adres (EN/AR)', width: 30 },
  { key: 'status', label: 'Durum', width: 12 },
  { key: 'publishedAt', label: 'Yayın Tarihi', width: 18 },
  { key: 'youtube', label: 'YouTube', width: 28 },
  { key: 'coverImage', label: 'Kapak Görseli', width: 30 },
];

// An Excel cell holds at most 32 767 characters
export const CELL_LIMIT = 32000;

const textColumn = (lang, field) => `${field.label} (${LANG_LABELS[lang]})`;

export const COLUMNS = [
  ...COMMON.map((item) => ({ ...item, header: item.label })),
  ...LANGS.flatMap((lang) => TEXT_FIELDS.map((field) => ({ key: `${lang}.${field.key}`, header: textColumn(lang, field), width: field.width, lang, field }))),
];

const normalise = (text) => String(text ?? '').trim().toLocaleLowerCase('tr').replace(/\s+/g, ' ');

// Header text -> column key (the Turkish headers, "tr.title"-style keys and a few short forms)
const HEADERS = new Map([
  ...COLUMNS.flatMap((column) => [[normalise(column.header), column.key], [normalise(column.key), column.key]]),
  ['kimlik', 'id'],
  ['sayfa adresi (slug)', 'slug'],
  ['adres', 'slug'],
  ['slug', 'slug'],
  ['ingilizce adres', 'slugEn'],
  ['slugen', 'slugEn'],
  ['yayın tarihi (gg.aa.yyyy)', 'publishedAt'],
  ['kapak görseli (adres)', 'coverImage'],
]);

export function slugify(value) {
  return String(value || '')
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    .replace(/-+$/g, '');
}

const cellText = (value) => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value;
  return String(value).replace(/\r\n?/g, '\n').trim();
};

/* "Yayında" / "Taslak" (and their English forms) -> status; '' = not given; null = not understood */
function parseStatus(value) {
  const text = normalise(value);
  if (!text) return '';
  if (['yayında', 'yayinda', 'yayın', 'yayin', 'yayınla', 'published', 'publish', 'zamanlandı', 'zamanlandi', 'evet'].includes(text)) return 'published';
  if (['taslak', 'draft', 'hayır', 'hayir'].includes(text)) return 'draft';
  return null;
}

/* Istanbul wall-clock time -> Date */
const istanbul = (y, m, d, hh = 9, mm = 0) => {
  const date = new Date(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+03:00`);
  return Number.isNaN(date.getTime()) ? null : date;
};

/* A date cell (Excel date, "2026-12-10", "10.12.2026 14:30", …) -> Date; '' = empty; null = not understood */
export function parseDate(value) {
  if (value === '' || value === null || value === undefined) return '';

  // Excel dates have no time zone: read-excel-file gives the wall-clock time in UTC
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const hasTime = value.getUTCHours() || value.getUTCMinutes();
    return istanbul(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate(), hasTime ? value.getUTCHours() : 9, hasTime ? value.getUTCMinutes() : 0);
  }

  const text = String(value).trim();
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (match) return valid(match[1], match[2], match[3], match[4], match[5]);

  match = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/);
  if (match) return valid(match[3], match[2], match[1], match[4], match[5]);

  return null;
}

function valid(y, m, d, hh, mm) {
  const [year, month, day] = [Number(y), Number(m), Number(d)];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = istanbul(year, month, day, hh === undefined ? 9 : Number(hh), mm === undefined ? 0 : Number(mm));
  // 31.02 etc. roll over: refuse
  if (!date || new Date(date.getTime() + 3 * 3600000).getUTCDate() !== day) return null;
  return date;
}

export function parseYoutube(value) {
  const text = String(value || '').trim();
  const match = text.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})/) || text.match(/^([A-Za-z0-9_-]{11})$/);
  return match ? match[1] : null;
}

/* "/uploads/…" or a full address of a picture already on the site -> "/uploads/…"; null = not one of ours */
export function parseCover(value) {
  const text = String(value || '').trim();
  const index = text.indexOf('/uploads/');
  if (index === -1 || /\s/.test(text)) return null;
  return text.slice(index, index + 300);
}

/* "2026-12-10 14:30" in Istanbul time, for the export */
export function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() + 3 * 3600000).toISOString();
  return `${local.slice(0, 10)} ${local.slice(11, 16)}`;
}

const statusLabel = (post) => (post.status === 'published' ? 'Yayında' : 'Taslak');

const emptyTexts = () => Object.fromEntries(TEXT_FIELDS.map((field) => [field.key, '']));

/* The fields the post API takes, from a post as the list returns it */
function editable(post) {
  return {
    slug: post.slug || '',
    slugEn: post.slugEn || '',
    status: post.status === 'published' ? 'published' : 'draft',
    publishedAt: post.publishedAt ? new Date(post.publishedAt).toISOString() : null,
    coverImage: post.coverImage || '',
    youtubeId: post.youtubeId || '',
    relatedProducts: post.relatedProducts || [],
    i18n: Object.fromEntries(LANGS.map((lang) => [lang, { ...emptyTexts(), ...Object.fromEntries(TEXT_FIELDS.map((field) => [field.key, post.i18n?.[lang]?.[field.key] || ''])) }])),
  };
}

const FIELD_NAMES = {
  slug: 'adres',
  slugEn: 'İngilizce adres',
  status: 'durum',
  publishedAt: 'yayın tarihi',
  coverImage: 'kapak görseli',
  youtubeId: 'YouTube',
};

/* Which fields differ, as short Turkish names ("EN başlık", "durum") */
function changedFields(before, after) {
  const names = Object.keys(FIELD_NAMES).filter((key) => String(before[key] || '') !== String(after[key] || '')).map((key) => FIELD_NAMES[key]);

  LANGS.forEach((lang) => {
    TEXT_FIELDS.forEach((field) => {
      if ((before.i18n[lang][field.key] || '') !== (after.i18n[lang][field.key] || '')) {
        names.push(`${LANG_LABELS[lang]} ${field.label.toLocaleLowerCase('tr')}`);
      }
    });
  });

  return names;
}

/*
  rows: the sheet as an array of rows (the first is the header).
  posts: the posts in the panel. Returns { items, errors } where each item is
  { line, action: 'create' | 'update' | 'unchanged' | 'skip', title, slug,
    payload, post, changes, langs, warnings, reason }.
*/
export function planPostImport(rows, posts, now = new Date()) {
  const [headerRow = [], ...dataRows] = rows || [];
  const keys = headerRow.map((cell) => HEADERS.get(normalise(cell)) || null);
  const errors = [];

  if (!keys.includes('tr.title')) {
    return { items: [], errors: ['İlk satırda “Başlık (TR)” sütunu bulunamadı. Panelden indirilen şablonu kullanın.'] };
  }

  const byId = new Map(posts.map((post) => [String(post._id), post]));
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  const bySlugEn = new Map(posts.filter((post) => post.slugEn).map((post) => [post.slugEn, post]));
  const usedSlugs = new Map();
  const usedSlugsEn = new Map();
  const items = [];

  dataRows.forEach((cells, index) => {
    const line = index + 2;
    const record = {};
    keys.forEach((key, column) => {
      if (key && record[key] === undefined) record[key] = cellText(cells?.[column]);
    });

    const filled = Object.values(record).some((value) => value !== '' && value !== undefined);
    if (!filled) return; // empty line

    const warnings = [];
    const skip = (reason) => items.push({ line, action: 'skip', title: String(record['tr.title'] || ''), slug: String(record.slug || ''), reason, warnings });

    const id = String(record.id || '').trim();
    let post = id ? byId.get(id) : null;

    if (id && !post) {
      warnings.push('Kimlik panelde bulunamadı; adrese göre eşleştirildi.');
    }

    const slugCell = record.slug ? String(record.slug) : '';
    const slugFromCell = slugify(slugCell);
    if (slugCell && slugFromCell !== slugCell.trim()) warnings.push(`Adres “${slugFromCell}” olarak düzeltildi.`);

    if (!post && slugFromCell) post = bySlug.get(slugFromCell) || null;
    // No address given: a post at the address the title makes is the same post (importing twice adds nothing)
    if (!post && !slugFromCell && record['tr.title']) post = bySlug.get(slugify(record['tr.title'])) || null;

    const base = post ? editable(post) : editable({});
    const next = structuredClone(base);

    // Texts: an empty cell keeps the stored text
    LANGS.forEach((lang) => {
      TEXT_FIELDS.forEach((field) => {
        const value = record[`${lang}.${field.key}`];
        if (value === undefined || value === '') return;
        let text = value instanceof Date ? formatDate(value) : String(value);
        if (text.length > field.max) {
          warnings.push(`${textColumn(lang, field)} ${field.max} karakterden uzun; kısaltılacak.`);
          text = text.slice(0, field.max);
        }
        next.i18n[lang][field.key] = text;
      });
    });

    if (!next.i18n.tr.title) {
      skip(post ? 'Türkçe başlık boş.' : 'Türkçe başlık boş (yeni yazı için zorunlu).');
      return;
    }

    next.slug = slugFromCell || (post ? base.slug : slugify(next.i18n.tr.title));

    if (!next.slug) {
      skip('Adres oluşturulamadı; “Sayfa Adresi” sütununa Latin harflerle bir adres yazın.');
      return;
    }

    const owner = bySlug.get(next.slug);
    if (owner && post && String(owner._id) !== String(post._id)) {
      skip(`“${next.slug}” adresi başka bir yazıda kullanılıyor.`);
      return;
    }

    if (usedSlugs.has(next.slug)) {
      skip(`“${next.slug}” adresi dosyada ${usedSlugs.get(next.slug)}. satırda da var.`);
      return;
    }
    usedSlugs.set(next.slug, line);

    // English address: an empty cell keeps the stored one (a post without one gets it from the English title)
    const slugEnCell = record.slugEn ? String(record.slugEn) : '';
    if (slugEnCell) {
      const slugEn = slugify(slugEnCell);
      if (slugEn !== slugEnCell.trim()) warnings.push(`İngilizce adres “${slugEn}” olarak düzeltildi.`);

      const ownerEn = bySlugEn.get(slugEn);
      if (ownerEn && (!post || String(ownerEn._id) !== String(post._id))) {
        skip(`“${slugEn}” İngilizce adresi başka bir yazıda kullanılıyor.`);
        return;
      }
      if (usedSlugsEn.has(slugEn)) {
        skip(`“${slugEn}” İngilizce adresi dosyada ${usedSlugsEn.get(slugEn)}. satırda da var.`);
        return;
      }
      usedSlugsEn.set(slugEn, line);
      next.slugEn = slugEn;
    }

    const status = parseStatus(record.status);
    if (status === null) warnings.push(`Durum “${record.status}” anlaşılamadı; ${post ? 'mevcut durum korunacak' : 'taslak olarak eklenecek'}.`);
    else if (status) next.status = status;

    const date = parseDate(record.publishedAt);
    if (date === null) warnings.push(`Yayın tarihi “${record.publishedAt instanceof Date ? formatDate(record.publishedAt) : record.publishedAt}” anlaşılamadı; ${post ? 'mevcut tarih korunacak' : 'yayına alınınca o anki tarih kullanılır'}.`);
    else if (date) next.publishedAt = date.toISOString();

    if (next.status === 'published' && !next.publishedAt) next.publishedAt = now.toISOString();

    if (record.youtube) {
      const youtubeId = parseYoutube(record.youtube);
      if (youtubeId) next.youtubeId = youtubeId;
      else warnings.push('YouTube bağlantısı anlaşılamadı; video eklenmeyecek.');
    }

    if (record.coverImage) {
      const cover = parseCover(record.coverImage);
      if (cover) next.coverImage = cover;
      else warnings.push('Kapak görseli sitede yüklü bir görselin adresi değil (…/uploads/…); görsel eklenmeyecek.');
    }

    const langs = Object.fromEntries(LANGS.map((lang) => [lang, Boolean(next.i18n[lang].title && next.i18n[lang].body)]));
    if (!langs.tr) warnings.push('Türkçe metin boş; yazı Türkçe yayınlanmaz.');

    if (next.status === 'published' && new Date(next.publishedAt) > now) {
      warnings.push(`Zamanlandı: ${formatDate(next.publishedAt)} tarihinde yayına girer.`);
    }

    const changes = post ? changedFields(base, next) : [];

    items.push({
      line,
      action: post ? (changes.length ? 'update' : 'unchanged') : 'create',
      title: next.i18n.tr.title,
      slug: next.slug,
      status: next.status,
      payload: next,
      post: post || null,
      changes,
      langs,
      warnings,
    });
  });

  if (!items.length) errors.push('Dosyada yazı satırı bulunamadı.');

  return { items, errors };
}

/* The rows of the sheet for these posts (an empty list = the blank template) */
export function postRows(posts) {
  const skipped = [];

  const rows = posts.map((post) => COLUMNS.map((column) => {
    switch (column.key) {
      case 'id': return String(post._id || '');
      case 'slug': return post.slug || '';
      case 'slugEn': return post.slugEn || '';
      case 'status': return statusLabel(post);
      case 'publishedAt': return formatDate(post.publishedAt);
      case 'youtube': return post.youtubeId ? `https://youtu.be/${post.youtubeId}` : '';
      case 'coverImage': return post.coverImage || '';
      default: {
        const text = post.i18n?.[column.lang]?.[column.field.key] || '';
        // Too long for a cell: left empty (an empty cell keeps the text when imported back)
        if (text.length > CELL_LIMIT) {
          skipped.push(`${post.i18n?.tr?.title || post.slug} – ${column.header}`);
          return '';
        }
        return text;
      }
    }
  }));

  return { rows, skipped };
}

const HELP = [
  'Blog yazıları – Excel ile toplu ekleme ve güncelleme',
  '',
  '1. "Yazılar" sayfasında her satır bir yazıdır. Türkçe başlık zorunludur; diğer sütunlar isteğe bağlıdır.',
  '2. Bir yazı yalnızca başlığı ve metni dolu olan dillerde yayınlanır (TR, EN, AR).',
  '3. Sayfa Adresi Türkçe sayfanın adresidir; boşsa Türkçe başlıktan oluşturulur (ör. su-deposu-secimi). Aynı adreste yazı varsa o yazı güncellenir. İngilizce Adres (EN/AR) İngilizce ve Arapça sayfanın adresidir; boşsa İngilizce başlıktan oluşturulur (ör. choosing-a-water-tank).',
  '4. Kimlik sütunu panelden aktarılan dosyalarda doludur; yazıyı adres değişse de bulmak içindir. Yeni yazıda boş bırakın, değiştirmeyin.',
  '5. Mevcut bir yazıda boş hücre o alanı değiştirmez. Bir metni silmek için panelden düzenleyin.',
  '6. Durum: "Taslak" veya "Yayında". Boş bırakılan yeni yazı taslak olarak eklenir.',
  '7. Yayın Tarihi: 2026-12-10 veya 10.12.2026 (isteğe bağlı saat: 10.12.2026 14:30). İleri bir tarih yazı o gün yayına girer (Zamanlandı).',
  '8. YouTube: video bağlantısı (https://youtu.be/… veya https://www.youtube.com/watch?v=…).',
  '9. Kapak Görseli: sitede yüklü bir görselin adresi (/uploads/…). Excel’e görsel eklenemez; görseli panelden yazıya ekleyin.',
  '10. Metin, paneldeki gibi Markdown ile yazılır; "Markdown" sayfasına bakın. Bir hücre en fazla ~32.000 karakter alır.',
  '11. Panelde Blog Yazıları → "Excel’den İçe Aktar" ile dosyayı seçin, önizlemeyi kontrol edip "Kaydet"e basın. Sitede görünmesi için sonra "Yayınla"ya basın.',
];

const MARKDOWN = [
  ['Yazdığınız', 'Sitede görünen'],
  ['## Ara başlık', 'Büyük ara başlık'],
  ['### Küçük ara başlık', 'Küçük ara başlık'],
  ['**kalın**', 'kalın yazı'],
  ['*italik*', 'italik yazı'],
  ['- madde', 'Madde işaretli liste (her madde yeni satırda)'],
  ['1. madde', 'Numaralı liste'],
  ['> not', 'Vurgulu not kutusu'],
  ['[bağlantı metni](https://www.rmaplastik.com)', 'Bağlantı'],
  ['(boş satır)', 'Yeni paragraf: paragraflar arasında bir boş satır bırakın (hücre içinde Alt+Enter)'],
];

/* Downloads the posts (or, with none, the blank template) as an .xlsx file */
export async function exportPosts(posts, { template = false } = {}) {
  const { default: writeExcelFile } = await import('write-excel-file/browser');

  const bold = (value) => ({ value, fontWeight: 'bold', backgroundColor: '#E2E7F2' });
  const { rows, skipped } = postRows(template ? [] : posts);
  const header = COLUMNS.map((column) => bold(column.header));
  const data = [header, ...rows.map((row) => row.map((value) => (value === '' ? null : { value: String(value), wrap: true })))];

  const date = new Date().toISOString().slice(0, 10);

  await writeExcelFile([
    { sheet: 'Yazılar', data, columns: COLUMNS.map((column) => ({ width: column.width })), stickyRowsCount: 1 },
    { sheet: 'Nasıl Kullanılır', data: HELP.map((text, index) => [index === 0 ? bold(text) : text]), columns: [{ width: 130 }] },
    { sheet: 'Markdown', data: MARKDOWN.map((row, index) => (index === 0 ? row.map(bold) : row)), columns: [{ width: 46 }, { width: 80 }] },
  ]).toFile(template ? 'rma-blog-sablonu.xlsx' : `rma-blog-yazilari-${date}.xlsx`);

  return { count: rows.length, skipped };
}

/* Reads the chosen file and plans the import (nothing is saved) */
export async function readPostsFile(file, posts) {
  const { default: readExcelFile } = await import('read-excel-file/browser');

  const sheets = await readExcelFile(file);
  const sheet = sheets.find((item) => normalise(item.sheet) === 'yazılar') || sheets[0];
  return planPostImport(sheet?.data || [], posts);
}
