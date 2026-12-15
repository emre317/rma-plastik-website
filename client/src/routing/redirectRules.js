import families from '../data/productTables';
import industries, { LEGACY_INDUSTRIES } from '../data/industries';
import posts from '../data/posts';
import { PAGE_WORDS, SUBPAGE_WORDS } from '../i18n/routeSlugs';
import { toPublicPath } from '../i18n/publicPaths';

/*
  Permanent redirects from the addresses of the earlier site (English words
  in every language: /tr/contact, /tr/product-tables/vertical-tanks/rd-200,
  /en/kvkk, /en/blog/<turkish-slug>) to the current ones. Written into
  dist/.htaccess by scripts/prerender.mjs, so Google results, ads and shared
  links keep working and pass their ranking on. Links without a language
  (/contact) go to the Turkish page as before.

  Rules: [pattern without the leading "/", target path]; $1 in the target
  repeats the pattern's first (...) group. The query string is kept.
*/

const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const TR = '(?:tr/)?';

export function getRedirectRules() {
  const rules = [];
  const add = (pattern, target, canonical) => {
    // Only addresses that changed
    if (canonical && toPublicPath(canonical) === canonical) return;
    rules.push([pattern, target]);
  };

  const trWord = (page) => PAGE_WORDS.tr[page] || page;

  // Model pages and their datasheets
  families.forEach((family) => {
    const id = escape(family.id);
    const base = toPublicPath(`/tr/product-tables/${family.id}`);
    const datasheet = SUBPAGE_WORDS.tr['product-tables'].datasheet;
    add(`^${TR}product-tables/${id}/([^/]+)/datasheet/?$`, `${base}/$1/${datasheet}`);
    add(`^${TR}product-tables/${id}/([^/]+)/?$`, `${base}/$1`);
  });

  // Sector pages
  industries.forEach((sector) => {
    const canonical = `/tr/industries/${sector.slug}`;
    add(`^${TR}industries/${escape(sector.slug)}/?$`, toPublicPath(canonical), canonical);
  });

  // Sector addresses of the earlier list (/industries/agriculture)
  Object.entries(LEGACY_INDUSTRIES).forEach(([old, target]) => {
    ['tr', 'en', 'ar'].forEach((lang) => {
      const pattern = lang === 'tr' ? `^${TR}industries/${escape(old)}/?$` : `^${lang}/industries/${escape(old)}/?$`;
      add(pattern, toPublicPath(`/${lang}/industries${target ? `/${target}` : ''}`));
    });
  });

  add(`^${TR}custom-molding/project/?$`, toPublicPath('/tr/custom-molding/project'));
  add(`^${TR}products/([^/]+)/?$`, `/tr/${trWord('products')}/$1`);

  // Legacy Google Ads / old-site links (su-deposu/10-ton, uretici) that used
  // to dead-end at the homepage: send them to the matching current page
  const LEGACY_TON_VOLUMES = { 1: 1000, 2: 2000, 5: 5000, 10: 10000, 15: 15000, 20: 20000, 25: 25000, 30: 30000, 40: 37500 };
  Object.entries(LEGACY_TON_VOLUMES).forEach(([ton, volume]) => {
    add(`^${TR}su-deposu/${ton}-ton/?$`, toPublicPath(`/tr/water-tanks/${volume}`));
  });
  add(`^${TR}uretici/?$`, toPublicPath('/tr/company'));

  // Turkish page names
  Object.entries(PAGE_WORDS.tr).forEach(([page, word]) => add(`^${TR}${escape(page)}/?$`, `/tr/${word}`));

  // English and Arabic: privacy and cookie pages, blog posts with an English address
  ['en', 'ar'].forEach((lang) => {
    Object.entries(PAGE_WORDS[lang] || {}).forEach(([page, word]) => add(`^${lang}/${escape(page)}/?$`, `/${lang}/${word}`));

    posts.forEach((post) => {
      const canonical = `/${lang}/blog/${post.slug}`;
      add(`^${lang}/blog/${escape(post.slug)}/?$`, toPublicPath(canonical), canonical);
    });
  });

  return rules;
}

/* The rules as .htaccess lines (mod_rewrite, inside <IfModule mod_rewrite.c>) */
export function redirectRulesHtaccess() {
  return getRedirectRules()
    .map(([pattern, target]) => `  RewriteRule ${pattern} https://%{HTTP_HOST}${target} [L,R=301]`)
    .join('\n');
}
