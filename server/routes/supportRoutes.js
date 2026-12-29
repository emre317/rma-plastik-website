import express from 'express';

import {
  createSupportTicket,
  lookupSupportTicket,
  addCustomerReply,
  getSupportTickets,
  exportSupportTickets,
  getSupportStats,
  getUnreadSupportCount,
  getSupportAssignees,
  getSupportTicketById,
  updateSupportStatus,
  updateSupportTracking,
  addSupportNote,
  deleteSupportNote,
  addSupportReply,
  downloadSupportFile,
  deleteSupportTicket,
} from '../controllers/supportController.js';

import {
  requireAdmin,
  requirePermission,
  requireRole,
} from '../middleware/authMiddleware.js';

import {
  supportLookupLimiter,
  supportSubmitLimiter,
} from '../middleware/rateLimit.js';

import { ticketUpload } from '../middleware/ticketFiles.js';
import SupportTicket from '../models/SupportTicket.js';
import { audit } from '../services/audit.js';
import { CATEGORY_LABELS, ticketReference } from '../services/ticketEmail.js';

const router = express.Router();

// Destek talepleri: every panel role (models/AdminUser.js ROLE_AREAS)
const support = requirePermission('support');

const STATUS = { new: 'Yeni', inProgress: 'İşlemde', waitingCustomer: 'Müşteriden Yanıt Bekleniyor', resolved: 'Çözüldü', closed: 'Kapandı' };

const ticketAudit = (action, details) => audit({ area: 'support', type: 'ticket', action, lookup: SupportTicket, details });

/* PUBLIC */

router.post('/', supportSubmitLimiter, ticketUpload, createSupportTicket);
router.get('/lookup', supportLookupLimiter, lookupSupportTicket);
router.post('/lookup/reply', supportLookupLimiter, addCustomerReply);

/* ADMIN */

router.get('/', requireAdmin, support, getSupportTickets);
router.get('/stats', requireAdmin, support, getSupportStats);
router.get('/unread-count', requireAdmin, support, getUnreadSupportCount);
router.get(
  '/export',
  requireAdmin,
  support,
  audit({ area: 'support', type: 'ticket', action: 'Destek taleplerini Excel’e aktardı', details: (req, data, before, body) => `${body?.data?.length || 0} talep` }),
  exportSupportTickets
);
router.get('/assignees', requireAdmin, support, getSupportAssignees);
router.get('/:id', requireAdmin, support, getSupportTicketById);
router.get(
  '/:id/files/:fileId',
  requireAdmin,
  support,
  ticketAudit('Ek dosyayı indirdi', (req, data, before) => before?.files?.find((file) => file.id === req.params.fileId)?.name || ''),
  downloadSupportFile
);

router.patch('/:id/status', requireAdmin, support, ticketAudit('Durumu değiştirdi', (req, data, before) => `${STATUS[before?.status] || '—'} → ${STATUS[req.body?.status] || req.body?.status}`), updateSupportStatus);
router.patch('/:id', requireAdmin, support, ticketAudit('Takip bilgisini güncelledi', (req) => {
  const parts = [];
  if (req.body?.category !== undefined) parts.push(`Kategori: ${CATEGORY_LABELS[req.body.category] || req.body.category}`);
  if (req.body?.assignee !== undefined) parts.push(req.body.assignee ? `Sorumlu: ${req.body.assignee}` : 'Sorumlu kaldırıldı');
  return parts.join(' · ');
}), updateSupportTracking);
router.post('/:id/notes', requireAdmin, support, ticketAudit('Not ekledi', (req) => String(req.body?.text || '').slice(0, 160)), addSupportNote);
router.delete('/:id/notes/:noteId', requireAdmin, support, ticketAudit('Not sildi'), deleteSupportNote);
router.post('/:id/reply', requireAdmin, support, ticketAudit('Müşteriye yanıt gönderdi', (req) => String(req.body?.text || '').slice(0, 160)), addSupportReply);
// Deleting a ticket: admin role only (everyone else can resolve/close it, not remove it)
router.delete('/:id', requireAdmin, requireRole('admin'), ticketAudit('Destek talebini sildi', (req, data, before) => (before ? `${ticketReference(before._id)} · ${[before.name, before.email].filter(Boolean).join(' · ')}` : '')), deleteSupportTicket);

export default router;
