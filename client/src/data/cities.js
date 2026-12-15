import content from '@content';

/*
  Cities (/sehirler, /sehirler/:slug): local SEO landing pages managed in the
  admin panel (Şehirler) — each city its own text, image and SEO title/description.
  No built-in/brochure fallback: the list is exactly what is published in the panel.
*/

// Same hero product photo for every city unless the panel sets its own image
const DEFAULT_CITY_IMAGE = '/images/products/rma-plastik-dikey-su-tanki-rd-15000.webp';

const source = Array.isArray(content.cities) ? content.cities : [];

const cities = source.map((city) => ({
  slug: city.id,
  // Turkish address (/tr/sehirler/<slugTr>): saved in the panel, else from the title (i18n/publicPaths.js)
  slugTr: city.slugTr || '',
  footerFeatured: Boolean(city.footerFeatured),
  image: city.image || DEFAULT_CITY_IMAGE,
  i18n: city.i18n || {},
  // Products featured on this city page (sectorProduct() in data/industries.js resolves group/family/image/link)
  products: (city.products || []).map((entry) => {
    const families = Array.isArray(entry.families) ? entry.families : [];
    const volume = Number(entry.volume) || 0;
    return {
      group: entry.group || '',
      families,
      family: families[0] || '',
      volume,
      image: typeof entry.image === 'string' ? entry.image : '',
      quote: !entry.group && !volume,
      i18n: entry.i18n || {},
    };
  }),
  // Titled sub-sections (Fiyatları/Modelleri/Özellikleri/Su Depoları etc.), in panel order
  sections: (city.sections || []).map((section) => ({ i18n: section.i18n || {} })),
}));

export function findCity(slug) {
  return cities.find((city) => city.slug === slug) || null;
}

export default cities;
