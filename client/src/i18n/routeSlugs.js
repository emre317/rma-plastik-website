/*
  Words of the public addresses. Inside the app every address keeps its
  English form (/tr/product-tables/vertical-tanks/rd-200); the browser, the
  sitemap and Google see the form of the page's language:
    /tr/urun-tablolari/dikey-tanklar/rd-200
    /en/product-tables/vertical-tanks/rd-200
    /ar/product-tables/vertical-tanks/rd-200
  Turkish uses Turkish words, English and Arabic the English ones.
  i18n/pathTranslator.js does the conversion both ways.
*/

// First word of the address (the page)
export const PAGE_WORDS = {
  tr: {
    company: 'kurumsal',
    products: 'urunler',
    'water-tanks': 'su-depolari',
    'delivery-regions': 'teslimat-bolgeleri',
    'tank-finder': 'depo-secici',
    compare: 'karsilastir',
    'product-tables': 'urun-tablolari',
    'custom-molding': 'ozel-uretim',
    industries: 'sektorler',
    cities: 'sehirler',
    contact: 'iletisim',
    videos: 'videolar',
    certificates: 'sertifikalar',
  },
  en: {
    kvkk: 'privacy-policy',
    'cerez-politikasi': 'cookie-policy',
  },
  ar: {
    kvkk: 'privacy-policy',
    'cerez-politikasi': 'cookie-policy',
  },
};

// Fixed sub-pages: page -> { English word: Turkish word }
export const SUBPAGE_WORDS = {
  tr: {
    'custom-molding': { project: 'proje' },
    // /product-tables/<family>/<model>/datasheet
    'product-tables': { datasheet: 'teknik-foy' },
  },
};

/*
  Turkish addresses of the built-in product tables, groups and sectors. A
  Turkish address saved in the admin panel comes first; tables, groups and
  sectors added later without one get it from their Turkish title.
*/
export const BUILT_IN_TR_SLUGS = {
  families: {
    'vertical-tanks': 'dikey-tanklar',
    'underground-vertical-tanks': 'yeralti-dikey-tanklar',
    'horizontal-tanks': 'yatay-tanklar',
    'horizontal-cylinder-tanks': 'yatay-silindir-tanklar',
    'underground-horizontal-tanks': 'yeralti-yatay-tanklar',
    'two-layer-vertical': 'cift-katmanli-dikey-tanklar',
    'two-layer-horizontal': 'cift-katmanli-yatay-tanklar',
    'textile-trolleys': 'tekstil-arabalari',
    'cylinder-trolleys': 'silindir-tekstil-arabalari',
    'stackable-rectangular': 'koseli-istiflenebilir-tekstil-arabalari',
    'stackable-cylinder': 'silindir-istiflenebilir-tekstil-arabalari',
    'cop-boxes': 'kops-kutulari',
    'yarn-boxes': 'telef-kovalari',
    'rope-dyeing-cans': 'halat-boyama-kovalari',
    'silo-tanks': 'silo-tanklar',
    'mixer-silo-tanks': 'karistiricili-silo-tanklar',
    'metal-stand-silo-tanks': 'metal-sehpali-silo-tanklar',
    'salt-tanks': 'tuz-tanklari',
    'chlor-tanks': 'klor-tanklari',
    'brine-tanks': 'salamura-tanklari',
    'pickle-tanks': 'tursu-tanklari',
    'turnip-tanks': 'salgam-tanklari',
    'confit-pools': 'konfit-sistem-havuzlari',
    'rectangular-tanks': 'koseli-tanklar',
    'adblue-tanks': 'adblue-ve-dizel-tanklari',
    'road-barriers': 'yol-bariyerleri',
    'trash-bins': 'cop-kovalari',
    pallets: 'paletler',
    planters: 'saksilar',
  },
  groups: {
    vertical: 'dikey-tanklar',
    horizontal: 'yatay-tanklar',
    rectangular: 'koseli-tanklar',
    twoLayer: 'cift-katmanli-tanklar',
    underground: 'yeralti-tanklari',
    silo: 'silo-tanklar',
    textile: 'tekstil-arabalari',
    copBoxes: 'telef-ve-kops-kutulari',
    ropeCans: 'halat-boyama-kovalari',
    confit: 'konfit-sistem-havuzlari',
    food: 'salamura-ve-tursu-tanklari',
    treatment: 'tuz-ve-klor-tanklari',
    vehicle: 'arac-ustu-tanklar',
    fuel: 'adblue-ve-dizel-tanklari',
    pallets: 'paletler',
    bins: 'cop-kovalari',
    barriers: 'yol-bariyerleri',
    planters: 'saksilar',
    custom: 'ozel-uretim',
  },
  sectors: {
    water: 'su-depolama',
    treatment: 'aritma',
    textile: 'tekstil',
    food: 'gida',
    chemicals: 'kimya',
    traffic: 'trafik',
    landscape: 'peyzaj',
    pallets: 'paletler',
  },
};
