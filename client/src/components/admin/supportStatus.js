import { formatDate, timeAgo } from './quoteStatus';

export { formatDate, timeAgo };

/* Support ticket statuses (server: models/SupportTicket.js TICKET_STATUSES,
   routes/supportRoutes.js STATUS — keep the Turkish labels in step) */
export const TICKET_STATUSES = [
  { id: 'new', label: 'Yeni', tone: 'blue' },
  { id: 'inProgress', label: 'İşlemde', tone: 'amber' },
  { id: 'waitingCustomer', label: 'Müşteriden Yanıt Bekleniyor', tone: 'violet' },
  { id: 'resolved', label: 'Çözüldü', tone: 'green' },
  { id: 'closed', label: 'Kapandı', tone: 'gray' },
];

export const statusLabel = (id) => TICKET_STATUSES.find((status) => status.id === id)?.label || id;
export const statusTone = (id) => TICKET_STATUSES.find((status) => status.id === id)?.tone || 'gray';

/* Categories (server: models/SupportTicket.js TICKET_CATEGORIES,
   services/ticketEmail.js CATEGORY_LABELS — keep the Turkish labels in step) */
export const TICKET_CATEGORIES = [
  { id: 'return', label: 'İade Talebi' },
  { id: 'exchange', label: 'Değişim Talebi' },
  { id: 'technical', label: 'Teknik Destek / Soru' },
  { id: 'fault', label: 'Arıza Bildirimi' },
  { id: 'complaint', label: 'Şikayet' },
  { id: 'product', label: 'Ürün Sorusu' },
  { id: 'other', label: 'Diğer' },
];

export const categoryLabel = (id) => TICKET_CATEGORIES.find((category) => category.id === id)?.label || id;

/* Reference shown to the customer and in e-mails (server: services/ticketEmail.js) */
export const ticketReference = (id) => `DT-${String(id || '').slice(-6).toUpperCase()}`;

/* Marketing channels (server: services/attribution.js) */
export const DIRECT_CHANNEL = 'Doğrudan';
