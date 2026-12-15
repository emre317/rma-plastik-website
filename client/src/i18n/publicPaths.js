import families from '../data/productTables';
import groups from '../data/productPortfolio';
import industries from '../data/industries';
import cities from '../data/cities';
import posts from '../data/posts';
import { localizePath } from './languages';
import { createPathTranslator } from './pathTranslator';

/*
  Public addresses of this build's pages (see i18n/routeSlugs.js): the app
  works with English words inside, the browser shows each language's own.
  routing/publicHistory.js applies it to every link and navigation; use
  publicPath() where an address leaves the router (new tab, share text,
  canonical URL, sitemap).
*/
const translator = createPathTranslator({
  families,
  groups,
  sectors: industries.map((sector) => ({ slug: sector.slug, slugTr: sector.slugTr, title: sector.trTitle })),
  cities: cities.map((city) => ({ slug: city.slug, slugTr: city.slugTr, title: city.i18n?.tr?.title || '' })),
  posts,
});

export const { toPublicPath, toCanonicalPath, toPublicLocation, toCanonicalLocation } = translator;

/* "/contact", "tr" -> "/tr/iletisim" */
export const publicPath = (path, code) => toPublicPath(localizePath(path, code));
