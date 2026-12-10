/*
  Built-in product groups (order and names of the sectors brief). Used until
  product groups are saved in the admin panel (Ürün Grupları), and imported
  into the database from there. No imports: the server reads this file too.
  Texts live in the locale files under productExplorer.items.<id>.

  page: where "Modelleri İncele" opens – the group's first product table,
        the water tanks page or the custom molding page
  quoteOnly: made to order, no model table yet (the card asks for a quote)
  monoblock: one-piece product (trust badge on model pages)
  category: main category, the tabs above the home page product cards
            (tanks, textile, chemical, food, other – productTables.groups.<id>)
*/

const IMG = '/images/products';
const ILL = '/images/products/illustrations';

const groups = [
  { id: 'vertical', category: 'tanks', image: `${IMG}/rma-plastik-dikey-su-tanki-rd-15000.webp`, hue: 214 },
  { id: 'horizontal', category: 'tanks', image: `${IMG}/rma-plastik-yatay-su-tanki-ry-1000.webp`, hue: 204 },
  { id: 'rectangular', category: 'tanks', image: `${ILL}/rma-plastik-koseli-tank.svg`, hue: 210 },
  { id: 'twoLayer', category: 'tanks', image: `${IMG}/rma-plastik-cift-katmanli-dikey-su-tanki.webp`, hue: 196 },
  { id: 'silo', category: 'chemical', image: `${IMG}/rma-plastik-silo-tanki.webp`, hue: 226 },
  { id: 'textile', category: 'textile', image: `${IMG}/rma-plastik-tekstil-arabasi.webp`, hue: 262, monoblock: false },
  { id: 'copBoxes', category: 'textile', image: `${IMG}/rma-plastik-kops-kutusu.webp`, hue: 250, monoblock: false },
  { id: 'ropeCans', category: 'textile', image: `${IMG}/rma-plastik-halat-boyama-kovasi.webp`, hue: 236, monoblock: false },
  { id: 'confit', category: 'chemical', image: `${ILL}/rma-plastik-konfit-havuzu.svg`, hue: 186 },
  { id: 'food', category: 'food', image: `${IMG}/rma-plastik-tursu-tanki.webp`, hue: 30 },
  { id: 'treatment', category: 'chemical', image: `${IMG}/rma-plastik-klor-tanki.webp`, hue: 190 },
  { id: 'vehicle', category: 'other', image: `${ILL}/rma-plastik-arac-ustu-tank.svg`, hue: 218, quoteOnly: true },
  { id: 'fuel', category: 'other', image: `${IMG}/rma-plastik-adblue-dizel-tanki.webp`, hue: 222 },
  { id: 'pallets', category: 'other', image: `${ILL}/rma-plastik-palet.svg`, hue: 28 },
  { id: 'bins', category: 'other', image: `${ILL}/rma-plastik-cop-kovasi.svg`, hue: 150 },
  { id: 'barriers', category: 'other', image: `${IMG}/rma-plastik-yol-bariyeri.webp`, hue: 0 },
  { id: 'planters', category: 'other', image: `${ILL}/rma-plastik-saksi.svg`, hue: 140 },
  { id: 'custom', category: 'other', image: '/images/custom-molding/rma-plastik-ozel-imalat-tren-su-tanki.webp', hue: 240, page: 'custom' },
].map((group) => ({ page: 'tables', quoteOnly: false, monoblock: true, category: 'other', ...group }));

export default groups;
