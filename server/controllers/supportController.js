import fs from 'node:fs';

import mongoose from 'mongoose';

import SupportTicket, { TICKET_CATEGORIES, TICKET_STATUSES } from '../models/SupportTicket.js';
import AdminUser from '../models/AdminUser.js';
import { CHANNELS, cleanAttribution } from '../services/attribution.js';
import { getSiteSettings } from '../models/SiteSettings.js';
import { isMailConfigured } from '../services/mailer.js';
import { ticketExpiry } from '../services/retention.js';
import {
  isCustomerConfirmationEnabled,
  sendCustomerFollowupNotification,
  sendTicketConfirmation,
  sendTicketNotification,
  sendTicketReply,
  ticketReference,
} from '../services/ticketEmail.js';
import { removeTicketFiles, ticketFilePath } from '../middleware/ticketFiles.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const OPTIONAL_FIELD_LIMITS = {
  phone: 40,
  company: 150,
  product: 200,
  orderRef: 120,
};

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parsePositiveInt(value, fallback) {
  const number = Number.parseInt(value, 10);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function isValidId(id) {
  return mongoose.isValidObjectId(id);
}

function notFound(res) {
  return res.status(404).json({ success: false, message: 'Support ticket not found.' });
}

/* `attribution` arrives as an object from a JSON request, or as a JSON string
   through a plain multipart field (the public form sends files alongside it) */
function parseAttribution(value) {
  if (value && typeof value === 'object') return value;
  if (typeof value !== 'string' || !value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

/* Records whether a ticket e-mail went out; the ticket itself is always saved first */
const cleanError = (message) => String(message || 'Bilinmeyen hata').replace(/(auth|pass(word)?)[^\s]*\s*[:=]\s*\S+/gi, '$1=***').slice(0, 300);

async function recordMail(ticketId, path, send) {
  let entry;

  try {
    const result = await send();
    entry = { status: result ? 'sent' : 'skipped', at: new Date(), error: result ? '' : 'SMTP ya da alıcı adresi ayarlı değil.' };
  } catch (error) {
    console.error(`Ticket ${path} email error:`, error.message);
    entry = { status: 'failed', at: new Date(), error: cleanError(error.message) };
  }

  try {
    await SupportTicket.updateOne({ _id: ticketId }, { $set: { [path]: entry } });
  } catch (error) {
    console.error(`Ticket ${path} email status could not be saved:`, error.message);
  }

  return entry;
}

/* ---------- PUBLIC: a new ticket from the site ---------- */

export async function createSupportTicket(req, res) {
  const stored = req.ticketFiles || [];

  try {
    const body = req.body || {};

    const name = cleanString(body.name);
    const email = cleanString(body.email).toLowerCase();
    const subject = cleanString(body.subject);
    const message = cleanString(body.message);

    if (!name || !email || !subject || !message) {
      removeTicketFiles(stored);
      return res.status(400).json({ success: false, message: 'Please complete all required fields.' });
    }

    if (!EMAIL_PATTERN.test(email)) {
      removeTicketFiles(stored);
      return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    }

    if (subject.length > 160 || message.length > 5000) {
      removeTicketFiles(stored);
      return res.status(400).json({ success: false, message: 'Please check the submitted information.' });
    }

    const category = TICKET_CATEGORIES.includes(body.category) ? body.category : 'other';

    const optional = {};
    for (const [field, maxLength] of Object.entries(OPTIONAL_FIELD_LIMITS)) {
      const value = cleanString(body[field]);
      if (value.length > maxLength) {
        removeTicketFiles(stored);
        return res.status(400).json({ success: false, message: `${field} must be at most ${maxLength} characters.` });
      }
      optional[field] = value;
    }

    const language = ['tr', 'en', 'ar'].includes(body.language) ? body.language : '';

    const ticket = await SupportTicket.create({
      name,
      email,
      subject,
      message,
      category,
      ...optional,
      files: stored,
      language,
      attribution: cleanAttribution(parseAttribution(body.attribution)),
    });

    // Team and customer e-mails; a mail failure must not fail the ticket itself
    recordMail(ticket._id, 'mail.notification', () => sendTicketNotification(ticket));

    const confirmation = isMailConfigured() && isCustomerConfirmationEnabled();
    if (confirmation) {
      recordMail(ticket._id, 'mail.confirmation', async () => {
        const settings = await getSiteSettings().catch(() => ({}));
        return sendTicketConfirmation(ticket, settings || {});
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Support request received successfully.',
      reference: ticketReference(ticket._id),
      confirmation,
    });
  } catch (error) {
    removeTicketFiles(stored);

    if (error instanceof mongoose.Error.ValidationError) {
      return res.status(400).json({ success: false, message: 'Please check the submitted information.' });
    }

    console.error('Create support ticket error:', error);
    return res.status(500).json({ success: false, message: 'Support request could not be submitted.' });
  }
}

/* The reference the customer was given ("DT-A1B2C3") -> the matching ticket, if any */
async function findByReference(reference, email) {
  const ref = cleanString(reference).toUpperCase();
  const normalizedEmail = cleanString(email).toLowerCase();

  if (!/^DT-[0-9A-F]{6}$/.test(ref) || !normalizedEmail) return null;

  // A customer rarely has more than a handful of tickets, so matching in
  // JS (rather than a database-specific string expression) keeps this
  // simple and the same on every MongoDB version.
  const candidates = await SupportTicket.find({ email: normalizedEmail });

  return candidates.find((ticket) => ticketReference(ticket._id) === ref) || null;
}

const PUBLIC_FILE_FIELDS = ({ id, name, size, type }) => ({ id, name, size, type });

/* PUBLIC: the customer's own copy of their ticket (no internal notes) */
function publicTicketView(ticket) {
  return {
    reference: ticketReference(ticket._id),
    subject: ticket.subject,
    category: ticket.category,
    message: ticket.message,
    product: ticket.product,
    orderRef: ticket.orderRef,
    status: ticket.status,
    createdAt: ticket.createdAt,
    files: (ticket.files || []).map(PUBLIC_FILE_FIELDS),
    replies: (ticket.replies || []).map(({ from, text, createdAt }) => ({ from, text, createdAt })),
  };
}

/* PUBLIC: GET /api/support/lookup?reference=&email= -> the ticket's status and thread */
export async function lookupSupportTicket(req, res) {
  try {
    const reference = cleanString(req.query.reference);
    const email = cleanString(req.query.email).toLowerCase();

    if (!reference || !EMAIL_PATTERN.test(email)) {
      return res.status(400).json({ success: false, message: 'Lütfen referans numaranızı ve e-posta adresinizi girin.' });
    }

    const ticket = await findByReference(reference, email);

    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Bu referans numarası ve e-posta adresiyle bir talep bulunamadı.' });
    }

    return res.json({ success: true, data: publicTicketView(ticket) });
  } catch (error) {
    console.error('Lookup support ticket error:', error);
    return res.status(500).json({ success: false, message: 'Talep sorgulanamadı.' });
  }
}

/* PUBLIC: POST /api/support/lookup/reply { reference, email, text } — the customer adds a message */
export async function addCustomerReply(req, res) {
  try {
    const reference = cleanString(req.body?.reference);
    const email = cleanString(req.body?.email).toLowerCase();
    const text = cleanString(req.body?.text);

    if (!reference || !EMAIL_PATTERN.test(email)) {
      return res.status(400).json({ success: false, message: 'Lütfen referans numaranızı ve e-posta adresinizi girin.' });
    }

    if (!text) {
      return res.status(400).json({ success: false, message: 'Lütfen bir mesaj yazın.' });
    }

    if (text.length > 3000) {
      return res.status(400).json({ success: false, message: 'Mesaj en fazla 3000 karakter olabilir.' });
    }

    const ticket = await findByReference(reference, email);

    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Bu referans numarası ve e-posta adresiyle bir talep bulunamadı.' });
    }

    ticket.replies.push({ from: 'customer', text });
    // There is now something for the team to act on, whatever the earlier status was
    ticket.status = 'inProgress';
    ticket.isRead = false;
    ticket.expireAt = ticketExpiry();
    await ticket.save();

    recordMail(ticket._id, 'mail.notification', () => sendCustomerFollowupNotification(ticket, text));

    return res.status(201).json({ success: true, data: publicTicketView(ticket) });
  } catch (error) {
    console.error('Customer reply error:', error);
    return res.status(500).json({ success: false, message: 'Mesaj gönderilemedi.' });
  }
}

/* ---------- ADMIN ---------- */

/* Filters shared by the list and the Excel export */
export function buildFilter(query = {}) {
  const filter = {};

  if (typeof query.status === 'string' && query.status) {
    if (!TICKET_STATUSES.includes(query.status)) return { error: 'Invalid status.' };
    filter.status = query.status;
  }

  if (typeof query.category === 'string' && query.category) {
    if (!TICKET_CATEGORIES.includes(query.category)) return { error: 'Invalid category.' };
    filter.category = query.category;
  }

  const assignee = cleanString(query.assignee).slice(0, 80);
  if (assignee === '-') filter.assignee = { $in: ['', null] };
  else if (assignee) filter.assignee = assignee;

  const channel = cleanString(query.channel).slice(0, 40);
  if (channel === CHANNELS.direct) filter['attribution.channel'] = { $in: [CHANNELS.direct, '', null] };
  else if (channel) filter['attribution.channel'] = channel;

  const searchTerm = cleanString(query.search).slice(0, 100);
  if (searchTerm) {
    const pattern = new RegExp(escapeRegex(searchTerm), 'i');
    filter.$or = ['name', 'email', 'company', 'subject', 'product', 'orderRef'].map((field) => ({ [field]: pattern }));
  }

  return { filter };
}

export async function getSupportTickets(req, res) {
  try {
    const { filter, error } = buildFilter(req.query);
    if (error) return res.status(400).json({ success: false, message: error });

    const currentPage = parsePositiveInt(req.query.page, 1);
    const pageLimit = Math.min(parsePositiveInt(req.query.limit, 20), 100);
    const skip = (currentPage - 1) * pageLimit;

    const [tickets, total] = await Promise.all([
      SupportTicket.find(filter).sort({ createdAt: -1 }).skip(skip).limit(pageLimit).select('-notes -replies.text'),
      SupportTicket.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: tickets,
      pagination: { page: currentPage, limit: pageLimit, total, pages: Math.max(Math.ceil(total / pageLimit), 1) },
    });
  } catch (error) {
    console.error('Get support tickets error:', error);
    return res.status(500).json({ success: false, message: 'Support tickets could not be loaded.' });
  }
}

const EXPORT_LIMIT = 5000;

export async function exportSupportTickets(req, res) {
  try {
    const { filter, error } = buildFilter(req.query);
    if (error) return res.status(400).json({ success: false, message: error });

    const tickets = await SupportTicket.find(filter).sort({ createdAt: -1 }).limit(EXPORT_LIMIT).select('-notes -replies').lean();

    return res.json({ success: true, data: tickets, truncated: tickets.length === EXPORT_LIMIT });
  } catch (error) {
    console.error('Export support tickets error:', error);
    return res.status(500).json({ success: false, message: 'Support tickets could not be exported.' });
  }
}

export async function getSupportTicketById(req, res) {
  try {
    if (!isValidId(req.params.id)) return notFound(res);

    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return notFound(res);

    if (!ticket.isRead) {
      ticket.isRead = true;
      await ticket.save();
    }

    return res.json({ success: true, data: ticket });
  } catch (error) {
    console.error('Get support ticket error:', error);
    return res.status(500).json({ success: false, message: 'Support ticket could not be loaded.' });
  }
}

export async function updateSupportStatus(req, res) {
  try {
    const { status } = req.body || {};
    if (!TICKET_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }

    if (!isValidId(req.params.id)) return notFound(res);

    const ticket = await SupportTicket.findByIdAndUpdate(
      req.params.id,
      { status, expireAt: ticketExpiry() },
      { returnDocument: 'after', runValidators: true }
    );

    if (!ticket) return notFound(res);

    return res.json({ success: true, data: ticket });
  } catch (error) {
    console.error('Update support status error:', error);
    return res.status(500).json({ success: false, message: 'Status could not be updated.' });
  }
}

/* Any active panel user can take a ticket, whatever their main area is (models/AdminUser.js) */
async function supportTeam() {
  const users = await AdminUser.find({ isActive: true }).select('name').lean();

  const names = new Map();
  for (const { name } of users) {
    const clean = cleanString(name).slice(0, 80);
    if (clean && !names.has(clean.toLocaleLowerCase('tr'))) names.set(clean.toLocaleLowerCase('tr'), clean);
  }

  return [...names.values()].sort((a, b) => a.localeCompare(b, 'tr'));
}

/* Category and assignee (assignee is optional; "" clears it) */
export async function updateSupportTracking(req, res) {
  try {
    if (!isValidId(req.params.id)) return notFound(res);

    const body = req.body || {};
    const update = {};

    if (body.category !== undefined) {
      if (!TICKET_CATEGORIES.includes(body.category)) {
        return res.status(400).json({ success: false, message: 'Invalid category.' });
      }
      update.category = body.category;
    }

    if (body.assignee !== undefined) {
      const wanted = cleanString(body.assignee).slice(0, 80);

      if (wanted) {
        const [users, current] = await Promise.all([
          supportTeam(),
          SupportTicket.findById(req.params.id).select('assignee').lean(),
        ]);

        if (!current) return notFound(res);

        const match = users.find((name) => name.toLocaleLowerCase('tr') === wanted.toLocaleLowerCase('tr'));

        if (!match && wanted !== current.assignee) {
          return res.status(400).json({ success: false, message: 'Sorumlu, kullanıcı listesinden seçilmelidir.' });
        }

        update.assignee = match || wanted;
      } else {
        update.assignee = '';
      }
    }

    update.expireAt = ticketExpiry();

    const ticket = await SupportTicket.findByIdAndUpdate(req.params.id, update, { returnDocument: 'after', runValidators: true });
    if (!ticket) return notFound(res);

    return res.json({ success: true, data: ticket });
  } catch (error) {
    console.error('Update support tracking error:', error);
    return res.status(500).json({ success: false, message: 'Support ticket could not be updated.' });
  }
}

/* Every active panel user, for the assignee picker */
export async function getSupportAssignees(req, res) {
  try {
    const [team, assigned] = await Promise.all([
      supportTeam(),
      SupportTicket.find({ assignee: { $ne: '' } }).select('assignee'),
    ]);
    const used = [...new Set(assigned.map((ticket) => ticket.assignee).filter(Boolean))];

    const all = new Map([...used, ...team].map((name) => [name.toLocaleLowerCase('tr'), name]));

    return res.json({ success: true, data: [...all.values()].sort((a, b) => a.localeCompare(b, 'tr')) });
  } catch (error) {
    console.error('Support assignees error:', error);
    return res.status(500).json({ success: false, message: 'Assignees could not be loaded.' });
  }
}

/* Internal notes (never shown to the customer) */
export async function addSupportNote(req, res) {
  try {
    if (!isValidId(req.params.id)) return notFound(res);

    const text = cleanString(req.body?.text);
    if (!text) return res.status(400).json({ success: false, message: 'Note is empty.' });
    if (text.length > 2000) return res.status(400).json({ success: false, message: 'Note must be at most 2000 characters.' });

    const ticket = await SupportTicket.findByIdAndUpdate(
      req.params.id,
      { $push: { notes: { text, author: req.admin?.name || req.admin?.email || '' } }, $set: { expireAt: ticketExpiry() } },
      { returnDocument: 'after', runValidators: true }
    );

    if (!ticket) return notFound(res);

    return res.status(201).json({ success: true, data: ticket });
  } catch (error) {
    console.error('Add support note error:', error);
    return res.status(500).json({ success: false, message: 'Note could not be saved.' });
  }
}

export async function deleteSupportNote(req, res) {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.noteId)) return notFound(res);

    const ticket = await SupportTicket.findByIdAndUpdate(
      req.params.id,
      { $pull: { notes: { _id: req.params.noteId } }, $set: { expireAt: ticketExpiry() } },
      { returnDocument: 'after' }
    );

    if (!ticket) return notFound(res);

    return res.json({ success: true, data: ticket });
  } catch (error) {
    console.error('Delete support note error:', error);
    return res.status(500).json({ success: false, message: 'Note could not be deleted.' });
  }
}

/* A reply written in the panel: added to the customer-visible thread and e-mailed to them */
export async function addSupportReply(req, res) {
  try {
    if (!isValidId(req.params.id)) return notFound(res);

    const text = cleanString(req.body?.text);
    if (!text) return res.status(400).json({ success: false, message: 'Lütfen bir yanıt yazın.' });
    if (text.length > 3000) return res.status(400).json({ success: false, message: 'Yanıt en fazla 3000 karakter olabilir.' });

    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return notFound(res);

    const author = req.admin?.name || req.admin?.email || '';

    // A reply only matters if the customer actually gets it: no SMTP is a failure here,
    // not a skip (unlike the notification mail on ticket creation, which is a side effect).
    let mailEntry;
    if (!isMailConfigured()) {
      mailEntry = { status: 'failed', at: new Date(), error: 'E-posta (SMTP) ayarlı değil.' };
    } else {
      try {
        await sendTicketReply(ticket, text);
        mailEntry = { status: 'sent', at: new Date(), error: '' };
      } catch (error) {
        console.error('Support reply email error:', error.message);
        mailEntry = { status: 'failed', at: new Date(), error: cleanError(error.message) };
      }
    }

    ticket.replies.push({ from: 'admin', text, author, mail: mailEntry });
    ticket.status = ticket.status === 'closed' ? 'closed' : 'waitingCustomer';
    ticket.isRead = true;
    ticket.expireAt = ticketExpiry();
    await ticket.save();

    return res.status(mailEntry.status === 'failed' ? 502 : 201).json({
      success: mailEntry.status !== 'failed',
      message: mailEntry.status === 'failed' ? 'Yanıt kaydedildi ama e-posta gönderilemedi.' : 'Yanıt müşteriye gönderildi.',
      data: ticket,
    });
  } catch (error) {
    console.error('Add support reply error:', error);
    return res.status(500).json({ success: false, message: 'Yanıt gönderilemedi.' });
  }
}

export async function getSupportStats(req, res) {
  try {
    const [total, unread, ...counts] = await Promise.all([
      SupportTicket.countDocuments(),
      SupportTicket.countDocuments({ isRead: false }),
      ...TICKET_STATUSES.map((status) => SupportTicket.countDocuments({ status })),
    ]);

    const stats = { total, unread };
    TICKET_STATUSES.forEach((status, index) => { stats[status] = counts[index]; });

    return res.json({ success: true, data: stats });
  } catch (error) {
    console.error('Get support stats error:', error);
    return res.status(500).json({ success: false, message: 'Statistics could not be loaded.' });
  }
}

export async function getUnreadSupportCount(req, res) {
  try {
    const unread = await SupportTicket.countDocuments({ isRead: false });
    return res.json({ success: true, data: { unread } });
  } catch (error) {
    console.error('Unread support count error:', error);
    return res.status(500).json({ success: false, message: 'Unread count could not be loaded.' });
  }
}

/* GET /api/support/:id/files/:fileId: a customer's attachment, as a download for the panel */
export async function downloadSupportFile(req, res) {
  try {
    if (!isValidId(req.params.id)) return notFound(res);

    const ticket = await SupportTicket.findById(req.params.id).lean();
    const file = ticket?.files?.find((item) => item.id === req.params.fileId);
    const location = file ? ticketFilePath(file.id) : '';

    if (!location || !fs.existsSync(location)) {
      return res.status(404).json({ success: false, message: 'Dosya bulunamadı.' });
    }

    res.set({
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'X-Content-Type-Options': 'nosniff',
    });
    res.type('application/octet-stream');

    return res.download(location, file.name, { dotfiles: 'deny' });
  } catch (error) {
    console.error('Ticket file download error:', error);
    return res.status(500).json({ success: false, message: 'Dosya indirilemedi.' });
  }
}

/* Removes a ticket for good (admin role only, see routes/supportRoutes.js) */
export async function deleteSupportTicket(req, res) {
  try {
    if (!isValidId(req.params.id)) return notFound(res);

    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return notFound(res);

    await ticket.deleteOne();
    removeTicketFiles(ticket.files || []);

    return res.json({ success: true, reference: ticketReference(ticket._id) });
  } catch (error) {
    console.error('Delete support ticket error:', error);
    return res.status(500).json({ success: false, message: 'Destek talebi silinemedi.' });
  }
}
