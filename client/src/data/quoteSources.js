/*
  Where a quote request came from. "website", "project" and "meeting" are set by
  the site and the panel; the others are chosen by sales when they enter a
  request by hand (Teklif Talepleri → Yeni Talep). No imports: the server
  reads this file too.
*/
export const MANUAL_QUOTE_SOURCES = [
  { id: 'phone', label: 'Telefon' },
  { id: 'email', label: 'E-posta' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'visit', label: 'Fuar / Müşteri ziyareti' },
  { id: 'factoryVisit', label: 'Fabrika ziyareti' },
  { id: 'dealer', label: 'Bayi' },
  { id: 'other', label: 'Diğer' },
];

export const QUOTE_SOURCES = [
  { id: 'website', label: 'Web sitesi' },
  { id: 'project', label: 'Özel üretim formu' },
  { id: 'meeting', label: 'Toplantı' },
  ...MANUAL_QUOTE_SOURCES,
];

export const MANUAL_SOURCE_IDS = MANUAL_QUOTE_SOURCES.map((item) => item.id);

export const isManualSource = (id) => MANUAL_SOURCE_IDS.includes(id);

export const quoteSourceLabel = (id) => QUOTE_SOURCES.find((item) => item.id === (id || 'website'))?.label || id;
