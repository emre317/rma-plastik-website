import { Building2, MapPinned, Tractor } from 'lucide-react';

/*
  Delivery regions (/delivery-regions, /delivery-regions/:id): the same
  province grouping already used in the Google Ads campaigns
  (RMA | Su Depoları | Yakın Bölge / Orta Bölge / Büyükşehir), so paid and
  organic traffic land on a matching, honest page. RMA Plastik has one
  production site (Mersin) and ships nationwide — these pages describe
  delivery coverage, never a local branch or office.
*/
const deliveryRegions = [
  {
    id: 'yakin-bolge',
    hue: 165,
    icon: MapPinned,
    provinces: ['Adana', 'Hatay', 'Karaman', 'Mersin', 'Niğde', 'Osmaniye'],
  },
  {
    id: 'orta-bolge',
    hue: 210,
    icon: Tractor,
    provinces: ['Antalya', 'Batman', 'Diyarbakır', 'Gaziantep', 'Kahramanmaraş', 'Kayseri', 'Konya', 'Kıbrıs', 'Malatya', 'Şanlıurfa'],
  },
  {
    id: 'buyuksehir',
    hue: 265,
    icon: Building2,
    provinces: ['Ankara', 'İstanbul', 'İzmir'],
  },
];

export default deliveryRegions;

export function findRegion(id) {
  return deliveryRegions.find((region) => region.id === id) || null;
}
