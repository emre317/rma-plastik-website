import mongoose from 'mongoose';

import attributionSchema from './attributionSchema.js';
import {
  PROJECT_COLOURS,
  PROJECT_CONDITIONS,
  PROJECT_FEATURES,
  PROJECT_MATERIALS,
  PROJECT_STAGES,
  PROJECT_TIMELINES,
  PROJECT_TYPES,
  PROJECT_VOLUMES,
} from '../../client/src/data/projectBrief.js';
import { quoteExpiry } from '../services/retention.js';

export const DESIGN_INPUTS = ['drawing', 'sample', 'idea'];
export const QUOTE_NEEDS = ['fittings', 'color', 'installation', 'shipping', 'urgent'];

export const QUOTE_LANGUAGES = [
  'tr',
  'en',
  'ar',
];

export const OFFER_CURRENCIES = ['TRY', 'USD', 'EUR'];

// Result of a closed request; lost requests keep the main reason
export const QUOTE_OUTCOMES = ['won', 'lost'];

export const LOSS_REASONS = ['price', 'leadTime', 'competitor', 'noResponse', 'specs', 'postponed', 'cancelled', 'other'];

export const QUOTE_STATUSES = [
  'new',
  'reviewing',
  'contacted',
  'quoted',
  'closed',
];

const mailStatusSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ['sent', 'failed', 'skipped'], required: true },
    at: { type: Date, default: Date.now },
    error: { type: String, trim: true, default: '', maxlength: 300 },
    attempts: { type: Number, default: 1 },
  },
  { _id: false }
);

// One product line of a proforma
const offerLineSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true, maxlength: 200 },
    details: { type: String, trim: true, default: '', maxlength: 600 },
    quantity: { type: Number, min: 0, max: 1000000, default: 1 },
    unit: { type: String, trim: true, default: '', maxlength: 20 },
    unitPrice: { type: Number, min: 0, max: 1e10, default: 0 },
    discount: { type: Number, min: 0, max: 100, default: 0 },
    // Sales team's own reference, never shown to the customer: the product's average market price
    marketPrice: { type: Number, min: 0, max: 1e10, default: 0 },
  },
  { _id: false }
);

/*
  A revision the customer was sent, kept when the offer is edited into the
  next one (controllers/quoteController.js saveQuoteOffer), so the panel can
  show what changed. The PDF that was sent is kept next to it
  (services/offerFiles.js archiveOfferPdf) when hasPdf is true.
*/
export const OFFER_HISTORY_LIMIT = 20;

const offerRevisionSchema = new mongoose.Schema(
  {
    revision: { type: Number, required: true, min: 1 },
    language: { type: String, enum: QUOTE_LANGUAGES, default: 'tr' },
    currency: { type: String, enum: OFFER_CURRENCIES, default: 'TRY' },
    lines: { type: [offerLineSchema], default: [] },
    vatRate: { type: Number, min: 0, max: 100, default: null },
    incoterm: { type: String, trim: true, default: '' },
    deliveryPlace: { type: String, trim: true, default: '' },
    deliveryTime: { type: String, trim: true, default: '' },
    paymentTerms: { type: String, trim: true, default: '' },
    validUntil: { type: Date, default: null },
    notes: { type: String, trim: true, default: '' },
    terms: { type: String, trim: true, default: '' },
    preparedBy: { type: String, trim: true, default: '' },
    preparedByTitle: { type: String, trim: true, default: '' },
    savedAt: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    sentTo: { type: String, trim: true, default: '' },
    sentVia: { type: String, enum: ['email', 'whatsapp'], default: 'email' },
    reminderCount: { type: Number, default: 0 },
    hasPdf: { type: Boolean, default: false },
    // When it was replaced, and by whom
    archivedAt: { type: Date, default: null },
    archivedBy: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const quoteRequestSchema = new mongoose.Schema(
  {
    company: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    // Required for requests from the site; optional for ones sales enter by hand
    // (a phone call), which need a phone number or an e-mail address
    email: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
      maxlength: 254,
    },

    phone: {
      type: String,
      trim: true,
      default: '',
      maxlength: 40,
    },

    country: {
      type: String,
      trim: true,
      default: '',
      maxlength: 80,
    },

    product: {
      type: String,
      trim: true,
      default: '',
      maxlength: 150,
    },

    // Selected catalogue model, e.g. "Dikey Tanklar · RD 100 · Hacim (lt): 100 · Çap (cm): 48"
    productDetails: {
      type: String,
      trim: true,
      default: '',
      maxlength: 600,
    },

    // Quote cart: several catalogue models with quantities
    items: {
      type: [
        new mongoose.Schema(
          {
            name: { type: String, trim: true, maxlength: 150, required: true },
            details: { type: String, trim: true, default: '', maxlength: 600 },
            image: { type: String, trim: true, default: '', maxlength: 300 },
            quantity: { type: Number, min: 1, max: 99999, default: 1 },
          },
          { _id: false }
        ),
      ],
      default: [],
    },

    // Site-relative image of the selected model (/images/...)
    productImage: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },

    capacity: {
      type: String,
      trim: true,
      default: '',
      maxlength: 80,
    },

    quantity: {
      type: Number,
      min: 1,
      default: null,
    },

    application: {
      type: String,
      trim: true,
      default: '',
      maxlength: 200,
    },

    // Tank contents: what is stored, its density and temperatures
    storedProduct: {
      type: String,
      trim: true,
      default: '',
      maxlength: 200,
    },

    density: {
      type: String,
      trim: true,
      default: '',
      maxlength: 80,
    },

    temperature: {
      type: String,
      trim: true,
      default: '',
      maxlength: 160,
    },

    deliveryCity: {
      type: String,
      trim: true,
      default: '',
      maxlength: 200,
    },

    // Optional full delivery address (the city is enough for a price)
    deliveryAddress: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },

    // Custom part: description / dimensions and what the customer already has
    customSpec: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },

    designInput: {
      type: String,
      enum: ['', ...DESIGN_INPUTS],
      default: '',
    },

    // Custom project brief (/custom-molding/project); null for other requests
    project: {
      type: new mongoose.Schema(
        {
          type: { type: String, enum: PROJECT_TYPES, required: true },
          stage: { type: String, enum: ['', ...PROJECT_STAGES], default: '' },
          title: { type: String, trim: true, default: '', maxlength: 120 },
          description: { type: String, trim: true, default: '', maxlength: 1500 },
          // Sizes in mm, volume in litres, weight in kg, wall thickness in mm
          length: { type: Number, min: 0, max: 100000, default: null },
          width: { type: Number, min: 0, max: 100000, default: null },
          height: { type: Number, min: 0, max: 100000, default: null },
          volume: { type: Number, min: 0, max: 1000000, default: null },
          weight: { type: Number, min: 0, max: 100000, default: null },
          wall: { type: Number, min: 0, max: 1000, default: null },
          material: { type: String, enum: ['', ...PROJECT_MATERIALS], default: '' },
          method: { type: String, trim: true, default: '', maxlength: 80 },
          colour: { type: String, enum: ['', ...PROJECT_COLOURS], default: '' },
          colourNote: { type: String, trim: true, default: '', maxlength: 80 },
          conditions: { type: [{ type: String, enum: PROJECT_CONDITIONS }], default: [] },
          features: { type: [{ type: String, enum: PROJECT_FEATURES }], default: [] },
          annualVolume: { type: String, enum: ['', ...PROJECT_VOLUMES], default: '' },
          needsPrototype: { type: Boolean, default: false },
          timeline: { type: String, enum: ['', ...PROJECT_TIMELINES], default: '' },
          nda: { type: Boolean, default: false },
        },
        { _id: false }
      ),
      default: null,
    },

    // Drawings / photos of a project brief, stored privately (QUOTE_FILES_DIR)
    files: {
      type: [
        new mongoose.Schema(
          {
            id: { type: String, required: true, match: /^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/ },
            name: { type: String, trim: true, required: true, maxlength: 140 },
            size: { type: Number, min: 0, default: 0 },
            type: { type: String, trim: true, default: '', maxlength: 8 },
          },
          { _id: false }
        ),
      ],
      default: [],
    },

    // Follow-up needs picked with one click (fittings, colour, installation…)
    needs: {
      type: [{ type: String, enum: QUOTE_NEEDS }],
      default: [],
    },

    // Optional since the form asks structured questions (needs, stored product…)
    message: {
      type: String,
      trim: true,
      default: '',
      maxlength: 5000,
    },

    status: {
      type: String,

      enum: QUOTE_STATUSES,

      default: 'new',
    },

    source: {
      type: String,
      default: 'website',
    },

    // Who entered a request by hand in the panel (sources in client/src/data/quoteSources.js)
    createdBy: {
      type: String,
      trim: true,
      default: '',
      maxlength: 120,
    },

    // Made in the panel from a held meeting (source "meeting")
    meetingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Meeting',
      default: null,
    },

    // Site language the customer used when submitting the request
    language: {
      type: String,
      enum: [...QUOTE_LANGUAGES, ''],
      default: '',
    },

    isRead: {
      type: Boolean,
      default: false,
    },

    // Sales follow-up (admin only, never shown to the customer)
    assignee: {
      type: String,
      trim: true,
      default: '',
      maxlength: 80,
    },

    followUpAt: {
      type: Date,
      default: null,
    },

    // Won / lost (set together with the "closed" status)
    outcome: {
      type: String,
      enum: [...QUOTE_OUTCOMES, ''],
      default: '',
    },

    lossReason: {
      type: String,
      enum: [...LOSS_REASONS, ''],
      default: '',
    },

    // Only meaningful when lossReason is "price": what the customer said they wanted to pay
    lossDesiredPrice: {
      type: Number,
      min: 0,
      max: 1e10,
      default: null,
    },
    lossDesiredCurrency: { type: String, enum: OFFER_CURRENCIES, default: 'TRY' },

    outcomeNote: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },

    outcomeAt: {
      type: Date,
      default: null,
    },

    // Where the visitor came from (first page of the visit, campaign tags)
    attribution: {
      type: attributionSchema,
      default: null,
    },

    // Commercial offer prepared in the admin panel (prices are entered by the sales team)
    offer: {
      type: new mongoose.Schema(
        {
          revision: { type: Number, default: 1, min: 1 },
          language: { type: String, enum: QUOTE_LANGUAGES, default: 'tr' },
          currency: { type: String, enum: OFFER_CURRENCIES, default: 'TRY' },
          lines: { type: [offerLineSchema], default: [] },
          vatRate: { type: Number, min: 0, max: 100, default: null },
          incoterm: { type: String, trim: true, default: '', maxlength: 20 },
          deliveryPlace: { type: String, trim: true, default: '', maxlength: 160 },
          deliveryTime: { type: String, trim: true, default: '', maxlength: 160 },
          paymentTerms: { type: String, trim: true, default: '', maxlength: 300 },
          validUntil: { type: Date, default: null },
          notes: { type: String, trim: true, default: '', maxlength: 2000 },
          terms: { type: String, trim: true, default: '', maxlength: 10000 },
          preparedBy: { type: String, trim: true, default: '', maxlength: 120 },
          preparedByPhone: { type: String, trim: true, default: '', maxlength: 40 },
          // The sales representative shown on the proforma and in the e-mail (picked
          // from the user list; the phone is offered as a WhatsApp number too)
          preparedByTitle: { type: String, trim: true, default: '', maxlength: 80 },
          preparedByEmail: { type: String, trim: true, lowercase: true, default: '', maxlength: 254 },
          preparedByWhatsapp: { type: Boolean, default: true },
          savedAt: { type: Date, default: null },
          sentAt: { type: Date, default: null },
          sentTo: { type: String, trim: true, default: '', maxlength: 254 },
          // How it was last sent: e-mail (sentTo = address) or WhatsApp (sentTo = phone)
          sentVia: { type: String, enum: ['email', 'whatsapp'], default: 'email' },
          // WhatsApp download link (services/offerShare.js): SHA-256 of the token and its end
          shareTokenHash: { type: String, default: '' },
          shareExpiresAt: { type: Date, default: null },
          // Earlier links for the same offer (a WhatsApp reminder makes a new one): they
          // keep working until shareExpiresAt; cleared when the offer is sent again
          shareTokenHashes: { type: [String], default: [] },
          // "Değerlendirme fırsatınız oldu mu" follow-ups: one auto 4 days after sending
          // (services/quoteReminders.js) if the outcome is still open, plus as many
          // manual ones as sales sends from the panel
          reminders: {
            type: [
              new mongoose.Schema(
                {
                  sentAt: { type: Date, required: true },
                  kind: { type: String, enum: ['auto', 'manual'], default: 'manual' },
                  by: { type: String, trim: true, default: '', maxlength: 120 },
                  // E-mail (from the server) or WhatsApp (prepared for the sales rep's own WhatsApp)
                  via: { type: String, enum: ['email', 'whatsapp'], default: 'email' },
                  to: { type: String, trim: true, default: '', maxlength: 254 },
                },
                { _id: false }
              ),
            ],
            default: [],
          },
          // Set the moment the automatic reminder is sent (services/quoteReminders.js),
          // atomically, so the in-process timer and the cron fallback never send it twice
          autoReminderAt: { type: Date, default: null },
        },
        { _id: false }
      ),
      default: null,
    },

    // Earlier revisions of the offer that were sent to the customer (oldest first)
    offerHistory: { type: [offerRevisionSchema], default: [] },

    // Delivery of the e-mails sent for this request (the request is saved either way)
    mail: {
      notification: { type: mailStatusSchema, default: null },
      confirmation: { type: mailStatusSchema, default: null },
      // Sent to the managers (lostNotifyAddresses in services/quoteEmail.js) when the request is marked lost
      lost: { type: mailStatusSchema, default: null },
    },

    // Deleted by MongoDB 3 years after the last activity (services/retention.js);
    // moved forward whenever the request is changed in the panel
    expireAt: {
      type: Date,
      default: () => quoteExpiry(),
    },

    notes: {
      type: [
        new mongoose.Schema(
          {
            text: { type: String, trim: true, required: true, maxlength: 2000 },
            author: { type: String, trim: true, default: '', maxlength: 120 },
          },
          { timestamps: { createdAt: true, updatedAt: false } }
        ),
      ],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

quoteRequestSchema.index({
  createdAt: -1,
});

quoteRequestSchema.index({
  status: 1,
});

quoteRequestSchema.index({
  isRead: 1,
});

quoteRequestSchema.index({
  followUpAt: 1,
});

quoteRequestSchema.index({
  email: 1,
});

quoteRequestSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

// A way to reach the customer: an e-mail address or a phone number
quoteRequestSchema.pre('validate', function requireContact() {
  if (!this.email && !this.phone) {
    this.invalidate('email', 'Telefon veya e-posta adresinden en az birini girin.');
  }
});

const QuoteRequest = mongoose.model(
  'QuoteRequest',
  quoteRequestSchema
);

export default QuoteRequest;