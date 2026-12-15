import slugify, { SLUG_PATTERN } from '../utils/slugify.js';
import { BUILT_IN_TR_SLUGS, PAGE_WORDS, SUBPAGE_WORDS } from './routeSlugs.js';

/*
  Converts addresses between the form the app uses inside (English words
  for every language: /tr/product-tables/vertical-tanks) and the public form
  the visitor sees (/tr/urun-tablolari/dikey-tanklar). See routeSlugs.js.

  canonical -> public: toPublicPath('/tr/contact')       = '/tr/iletisim'
  public -> canonical: toCanonicalPath('/tr/iletisim')   = '/tr/contact'

  toCanonicalPath also understands the other forms of an address (an old
  /tr/contact link, /en/iletisim), so they still open the right page and
  can be sent on to the right address. Paths without a language prefix
  (/admin, /) are left as they are.
*/

const LANGUAGES = ['tr', 'en', 'ar'];

// Pages under /:lang (the English route words of routes/AppRoutes.jsx)
const PAGES = new Set([
  'company', 'products', 'water-tanks', 'delivery-regions', 'tank-finder', 'compare', 'product-tables', 'custom-molding',
  'industries', 'cities', 'contact', 'blog', 'videos', 'certificates', 'kvkk', 'cerez-politikasi',
]);

/*
  Two-way word list of one language: { canonical: public }. A word that is
  neither one of its own nor a canonical word is looked up in the other
  languages, so /en/iletisim still means "contact".
*/
function wordTranslator(byLanguage, isCanonical) {
  const reverse = Object.fromEntries(
    Object.entries(byLanguage).map(([lang, words]) => [lang, new Map(Object.entries(words).map(([from, to]) => [to, from]))])
  );

  return {
    toPublic: (lang, word) => byLanguage[lang]?.[word] ?? word,
    toCanonical(lang, word) {
      if (reverse[lang]?.has(word)) return reverse[lang].get(word);
      if (isCanonical(word)) return word;
      for (const other of LANGUAGES) {
        if (reverse[other]?.has(word)) return reverse[other].get(word);
      }
      return word;
    },
  };
}

/*
  Addresses of one kind of item (tables, groups, sectors, posts) in one
  language: [{ id, slug (saved in the panel), title }] -> id <-> address.
  Saved addresses are taken first, then the built-in ones, then the title.
  An address is never given twice, nor one that is another item's id.
*/
function slugTable(items, builtIn = {}) {
  const ids = new Set(items.map((item) => item.id));
  const used = new Set();
  const words = {};

  const ordered = [...items].sort((a, b) => Number(Boolean(b.slug)) - Number(Boolean(a.slug)));

  ordered.forEach((item) => {
    const base =
      [item.slug, builtIn[item.id], slugify(item.title)].find((value) => value && SLUG_PATTERN.test(value)) ||
      slugify(item.id) ||
      item.id;

    let slug = base;
    for (let n = 2; used.has(slug) || (ids.has(slug) && slug !== item.id); n += 1) slug = `${base}-${n}`;

    used.add(slug);
    words[item.id] = slug;
  });

  return words;
}

export function createPathTranslator({ families = [], groups = [], sectors = [], cities = [], posts = [] } = {}) {
  const items = (list, key = 'id') => {
    const ids = new Set(list.map((item) => item[key]));
    return (word) => ids.has(word);
  };

  const family = wordTranslator(
    {
      tr: slugTable(
        families.map((item) => ({ id: item.id, slug: item.slugTr, title: item.i18n?.tr?.title })),
        BUILT_IN_TR_SLUGS.families
      ),
    },
    items(families)
  );

  const group = wordTranslator(
    {
      tr: slugTable(
        groups.map((item) => ({ id: item.id, slug: item.slugTr, title: item.i18n?.tr?.label || item.i18n?.tr?.title })),
        BUILT_IN_TR_SLUGS.groups
      ),
    },
    items(groups)
  );

  const sector = wordTranslator(
    {
      tr: slugTable(
        sectors.map((item) => ({ id: item.slug, slug: item.slugTr, title: item.title })),
        BUILT_IN_TR_SLUGS.sectors
      ),
    },
    items(sectors, 'slug')
  );

  const city = wordTranslator(
    {
      tr: slugTable(cities.map((item) => ({ id: item.slug, slug: item.slugTr, title: item.title }))),
    },
    items(cities, 'slug')
  );

  // A post's own slug is its Turkish address; English and Arabic share the English one
  const postWords = slugTable(
    posts.map((item) => ({ id: item.slug, slug: item.slugEn, title: item.i18n?.en?.title }))
  );
  const post = wordTranslator({ en: postWords, ar: postWords }, items(posts, 'slug'));

  const page = wordTranslator(PAGE_WORDS, (word) => PAGES.has(word));

  const subpages = Object.fromEntries(
    [...PAGES].map((name) => {
      const byLanguage = Object.fromEntries(
        Object.entries(SUBPAGE_WORDS).map(([lang, words]) => [lang, words[name] || {}])
      );
      const canonical = new Set(Object.values(byLanguage).flatMap((words) => Object.keys(words)));
      return [name, wordTranslator(byLanguage, (word) => canonical.has(word))];
    })
  );

  /*
    Which words of an address after the page name are translated, by page:
    the position of the word and the list it is translated with. Model codes
    (rd-200) and old product addresses (/products/<slug>) stay as they are.
  */
  const parts = {
    'product-tables': { 0: family, 2: subpages['product-tables'] },
    'custom-molding': { 0: subpages['custom-molding'] },
    industries: { 0: sector },
    cities: { 0: city },
    blog: { 0: post },
  };

  // Anchors of list pages: /product-tables#<table>, /products#<group>, /industries#<sector>
  const anchors = { 'product-tables': family, products: group, industries: sector };

  function convert(location, direction) {
    const { pathname = '', search = '', hash = '' } = location;
    const segments = pathname.split('/');
    const lang = segments[1];

    if (!LANGUAGES.includes(lang) || segments.length < 3 || !segments[2]) {
      return { ...location, pathname, search, hash };
    }

    const word = (translator, value) =>
      direction === 'public' ? translator.toPublic(lang, value) : translator.toCanonical(lang, value);

    const name = direction === 'public' ? segments[2] : page.toCanonical(lang, segments[2]);
    const rest = segments.slice(3);
    const trailing = rest.length && rest[rest.length - 1] === '';

    const words = rest.map((value, index) => (value && parts[name]?.[index] ? word(parts[name][index], value) : value));

    let nextHash = hash;
    if (hash.length > 1 && anchors[name] && !(rest.length && !trailing)) {
      nextHash = `#${word(anchors[name], hash.slice(1))}`;
    }

    return {
      ...location,
      pathname: ['', lang, direction === 'public' ? page.toPublic(lang, name) : name, ...words].join('/'),
      search,
      hash: nextHash,
    };
  }

  const split = (path) => {
    const hashAt = path.indexOf('#');
    const hash = hashAt >= 0 ? path.slice(hashAt) : '';
    const beforeHash = hashAt >= 0 ? path.slice(0, hashAt) : path;
    const searchAt = beforeHash.indexOf('?');
    return {
      pathname: searchAt >= 0 ? beforeHash.slice(0, searchAt) : beforeHash,
      search: searchAt >= 0 ? beforeHash.slice(searchAt) : '',
      hash,
    };
  };

  const join = ({ pathname, search, hash }) => `${pathname}${search || ''}${hash || ''}`;

  return {
    toPublicLocation: (location) => convert(location, 'public'),
    toCanonicalLocation: (location) => convert(location, 'canonical'),
    toPublicPath: (path) => (typeof path === 'string' ? join(convert(split(path), 'public')) : path),
    toCanonicalPath: (path) => (typeof path === 'string' ? join(convert(split(path), 'canonical')) : path),
  };
}
