import content from '@content';

/*
  Cities (/sehirler, /sehirler/:slug): local SEO landing pages managed in the
  admin panel (Şehirler) — each city its own text, image and SEO title/description.
  No built-in/brochure fallback: the list is exactly what is published in the panel.
*/
const source = Array.isArray(content.cities) ? content.cities : [];

const cities = source.map((city) => ({
  slug: city.id,
  // Turkish address (/tr/sehirler/<slugTr>): saved in the panel, else from the title (i18n/publicPaths.js)
  slugTr: city.slugTr || '',
  image: city.image || '',
  i18n: city.i18n || {},
}));

export function findCity(slug) {
  return cities.find((city) => city.slug === slug) || null;
}

export default cities;
