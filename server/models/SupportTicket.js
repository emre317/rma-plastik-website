import mongoose from 'mongoose';

import attributionSchema from './attributionSchema.js';
import { QUOTE_LANGUAGES } from './QuoteRequest.js';
import { ticketExpiry } from '../services/retention.js';

/*
  Customer support / complaint ticket (İade, Değişim, Teknik Destek, Arıza,
  Şikayet, Ürün Sorusu, Diğer). A visitor opens one from the public /support
  page, without an account: the reference number + e-mail pair (see
  ticketReference() in services/ticketEmail.js) stands in for a login when
  they come back to check the status or add a message.
*/
export const TICKET_CATEGORIES = ['return', 'exchange', 'technical', 'fault', 'complaint', 'product', 'other'];

export const TICKET_STATUSES = ['new', 'inProgress', 'waitingCustomer', 'resolved', 'closed'];

const fileSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, match: /^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/ },
    name: { type: String, trim: true, required: true, maxlength: 140 },
    size: { type: Number, min: 0, default: 0 },
    type: { type: String, trim: true, default: '', maxlength: 8 },
  },
  { _id: false }
);

const mailStatusSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ['sent', 'failed', 'skipped'], required: true },
    at: { type: Date, default: Date.now },
    error: { type: String, trim: true, default: '', maxlength: 300 },
  },
  { _id: false }
);

/*
  One entry of the ticket's thread. "admin" entries are written in the panel
  and e-mailed to the customer; "customer" entries come from the public
  tracking page (the first message is the ticket's own `message`, not an
  entry here).
*/
const replySchema = new mongoose.Schema(
  {
    from: { type: String, enum: ['admin', 'customer'], required: true },
    text: { type: String, trim: true, required: true, maxlength: 3000 },
    author: { type: String, trim: true, default: '', maxlength: 120 },
    mail: { type: mailStatusSchema, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const noteSchema = new mongoose.Schema(
  {
    text: { type: String, trim: true, required: true, maxlength: 2000 },
    author: { type: String, trim: true, default: '', maxlength: 120 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const supportTicketSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, trim: true, default: '', maxlength: 40 },
    company: { type: String, trim: true, default: '', maxlength: 150 },

    category: { type: String, enum: TICKET_CATEGORIES, default: 'other' },
    subject: { type: String, trim: true, required: true, maxlength: 160 },
    message: { type: String, trim: true, required: true, maxlength: 5000 },

    // Free text: which product / which order or invoice this is about (no order system on the site)
    product: { type: String, trim: true, default: '', maxlength: 200 },
    orderRef: { type: String, trim: true, default: '', maxlength: 120 },

    // Photos of the fault / product, a few at most (middleware/ticketFiles.js)
    files: { type: [fileSchema], default: [] },

    status: { type: String, enum: TICKET_STATUSES, default: 'new' },

    // Any active panel user's name (every role can handle tickets; see models/AdminUser.js)
    assignee: { type: String, trim: true, default: '', maxlength: 80 },

    language: { type: String, enum: [...QUOTE_LANGUAGES, ''], default: '' },

    isRead: { type: Boolean, default: false },

    // Customer-visible thread (admin replies + the customer's own follow-up messages)
    replies: { type: [replySchema], default: [] },

    // Internal notes, never shown to the customer
    notes: { type: [noteSchema], default: [] },

    attribution: { type: attributionSchema, default: null },

    // Delivery of the e-mails sent for this ticket (the ticket is saved either way)
    mail: {
      notification: { type: mailStatusSchema, default: null },
      confirmation: { type: mailStatusSchema, default: null },
    },

    // Deleted by MongoDB 3 years after the last activity (services/retention.js)
    expireAt: { type: Date, default: () => ticketExpiry() },
  },
  { timestamps: true }
);

supportTicketSchema.index({ createdAt: -1 });
supportTicketSchema.index({ status: 1 });
supportTicketSchema.index({ isRead: 1 });
supportTicketSchema.index({ email: 1 });
supportTicketSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

const SupportTicket = mongoose.model('SupportTicket', supportTicketSchema);

export default SupportTicket;
