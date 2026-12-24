import fs from 'node:fs';

import mongoose from 'mongoose';

import QuoteRequest, {
  DESIGN_INPUTS,
  LOSS_REASONS,
  QUOTE_NEEDS,
  OFFER_CURRENCIES,
  OFFER_HISTORY_LIMIT,
  QUOTE_LANGUAGES,
  QUOTE_OUTCOMES,
  QUOTE_STATUSES,
} from '../models/QuoteRequest.js';
import AdminUser from '../models/AdminUser.js';
import { CHANNELS, cleanAttribution } from '../services/attribution.js';
import { getSiteSettings } from '../models/SiteSettings.js';
import { isMailConfigured } from '../services/mailer.js';
import { trackQuoteMail } from '../services/mailTracking.js';
import { readConsents, recordConsents } from '../services/consents.js';
import { quoteExpiry } from '../services/retention.js';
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
import { MANUAL_SOURCE_IDS, quoteSourceLabel } from '../../client/src/data/quoteSources.js';
import { projectFilePath, removeProjectFiles } from '../middleware/projectFiles.js';
import {
  isCustomerConfirmationEnabled,
  quoteReference,
  sendLostQuoteNotification,
  sendOfferEmail,
  sendQuoteConfirmation,
  sendQuoteNotification,
  sendReminderEmail,
} from '../services/quoteEmail.js';
import { collectDrawingAttachments } from '../services/catalogAttachments.js';
import { archiveOfferPdf, loadArchivedOfferPdf, pruneArchivedOfferPdfs, removeOfferAttachments, saveOfferAttachments } from '../services/offerFiles.js';
import { isTranslationEnabled, translateItems, translationErrorText } from '../services/translator.js';
import {
  SHARE_DAYS, attachmentHeader, findSharedQuote, newShareToken, sharePageHtml, sharedOfferFiles,
} from '../services/offerShare.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const OPTIONAL_FIELD_LIMITS = {
  phone: 40,
  country: 80,
  product: 150,
  productDetails: 600,
  capacity: 80,
  application: 200,
  storedProduct: 200,
  density: 80,
  temperature: 160,
  deliveryCity: 200,
  deliveryAddress: 300,
  customSpec: 300,
  message: 5000,
};

function cleanString(value) {
  return typeof value === 'string'
    ? value.trim()
    : '';
}

function escapeRegex(value) {
  return value.replace(
    /[.*+?^${}()|[\]\\]/g,
    '\\$&'
  );
}

function parsePositiveInt(value, fallback) {
  const number = Number.parseInt(value, 10);

  return Number.isFinite(number) && number > 0
    ? number
    : fallback;
}

function isValidId(id) {
  return mongoose.isValidObjectId(id);
}

function notFound(res) {
  return res.status(404).json({
    success: false,
    message: 'Quote request not found.',
  });
}

export function createQuoteRequest(req, res) {
  return saveQuoteRequest(req, res);
}

/*
  Saves a quote request from the website. `extra` holds fields that only the
  server sets (the project brief, its files and the source of the request).
*/
async function saveQuoteRequest(req, res, extra = {}) {
  try {
    const body = req.body || {};

    const company = cleanString(body.company);
    const name = cleanString(body.name);
    const email = cleanString(body.email).toLowerCase();

    if (!company || !name || !email) {
      return res.status(400).json({
        success: false,
        message:
          'Please complete all required fields.',
      });
    }

    // Phone is required: at least 7 digits (country code and spaces allowed)
    const phone = cleanString(body.phone);

    if (phone.replace(/\D/g, '').length < 7) {
      return res.status(400).json({
        success: false,
        message:
          'Please enter a valid phone number.',
      });
    }

    if (!EMAIL_PATTERN.test(email)) {
      return res.status(400).json({
        success: false,
        message:
          'Please enter a valid email address.',
      });
    }

    const optional = {};

    for (const [field, maxLength] of Object.entries(
      OPTIONAL_FIELD_LIMITS
    )) {
      const value = cleanString(body[field]);

      if (value.length > maxLength) {
        return res.status(400).json({
          success: false,
          message: `${field} must be at most ${maxLength} characters.`,
        });
      }

      optional[field] = value;
    }

    // Only site images (e.g. /images/products/rd-200.webp) are kept
    const siteImage = (value) => {
      const image = cleanString(value);
      return /^\/(images|uploads)\/[\w./-]{1,280}$/.test(image) && !image.includes('..') ? image : '';
    };

    optional.productImage = siteImage(body.productImage);

    // Picked from fixed lists: unknown values are dropped
    optional.designInput = DESIGN_INPUTS.includes(body.designInput) ? body.designInput : '';
    optional.needs = [...new Set((Array.isArray(body.needs) ? body.needs : []).filter((key) => QUOTE_NEEDS.includes(key)))];

    // Quote cart: up to 30 models with quantities
    optional.items = (Array.isArray(body.items) ? body.items : [])
      .slice(0, 30)
      .map((item) => ({
        name: cleanString(item?.name).slice(0, 150),
        details: cleanString(item?.details).slice(0, 600),
        image: siteImage(item?.image),
        quantity: Math.min(99999, Math.max(1, Number.parseInt(item?.quantity, 10) || 1)),
      }))
      .filter((item) => item.name);

    let quantity = null;

    if (
      body.quantity !== undefined &&
      body.quantity !== null &&
      body.quantity !== ''
    ) {
      quantity = Number(body.quantity);

      if (
        !Number.isInteger(quantity) ||
        quantity < 1
      ) {
        return res.status(400).json({
          success: false,
          message:
            'Quantity must be a whole number greater than zero.',
        });
      }
    }

    // Unknown values are ignored rather than rejected
    const language = QUOTE_LANGUAGES.includes(body.language)
      ? body.language
      : '';

    const quoteRequest =
      await QuoteRequest.create({
        company,
        name,
        email,
        ...optional,
        quantity,
        language,
        attribution: cleanAttribution(body.attribution),
        ...extra,
      });

    // KVKK boxes A, B (e-mail / SMS / call) and C, ticked or not (proof of consent)
    try {
      await recordConsents({
        form: 'quote',
        refId: quoteRequest._id,
        consents: readConsents(body.consents, 'quote'),
        contact: { email, phone: quoteRequest.phone, name, company, country: quoteRequest.country },
        language,
      });
    } catch (consentError) {
      console.error('Quote consent record error:', consentError);
    }

    // Email the sales team; a mail failure must not fail the request
    // (the delivery result is saved on the request and shown in the panel)
    trackQuoteMail(quoteRequest._id, 'notification', () => sendQuoteNotification(quoteRequest));

    // Receipt with the reference number for the customer, in the site language
    const confirmation = isMailConfigured() && isCustomerConfirmationEnabled();

    if (confirmation) {
      trackQuoteMail(quoteRequest._id, 'confirmation', async () => {
        const settings = await getSiteSettings().catch(() => ({}));
        return sendQuoteConfirmation(quoteRequest, settings || {});
      });
    }

    return res.status(201).json({
      success: true,

      message:
        'Quote request received successfully.',

      requestId: quoteRequest._id,

      reference: quoteReference(quoteRequest._id),

      confirmation,
    });
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      return res.status(400).json({
        success: false,
        message:
          'Please check the submitted information.',
      });
    }

    console.error(
      'Create quote error:',
      error
    );

    return res.status(500).json({
      success: false,

      message:
        'Quote request could not be submitted.',
    });
  }
}

/* ---------- Requests entered by hand in the panel ---------- */

// Last 10 digits of a phone number as a pattern that ignores spaces, dashes and brackets
function phonePattern(phone) {
  const digits = String(phone || '').replace(/\D/g, '').slice(-10);
  return digits.length >= 7 ? new RegExp(`${digits.split('').join('\\D*')}\\D*$`) : null;
}

/*
  POST /api/quote/manual: a request sales took by phone, e-mail, WhatsApp, at a
  fair or a factory visit, or from a dealer. Like a site request, but nobody is
  e-mailed (the team entered it themselves), it starts as read, the e-mail
  address is optional (a phone number is enough) and the date can be a past
  day (when the customer actually asked). Body: source, receivedAt
  ("2026-12-01"), company, name, email, phone, country, language, items
  [{ name, details, image, quantity }], product, quantity, application,
  deliveryCity, message, assignee, status, followUpAt.
*/
const MANUAL_STATUSES = ['new', 'reviewing', 'contacted'];

export async function createManualQuote(req, res) {
  try {
    const body = req.body || {};
    const who = cleanString(req.admin?.name || req.admin?.email).slice(0, 120);
    const fail = (message) => res.status(400).json({ success: false, message });

    const source = cleanString(body.source);
    if (!MANUAL_SOURCE_IDS.includes(source)) return fail('Talebin nereden geldiğini seçin.');

    const company = cleanString(body.company).slice(0, 150);
    const name = cleanString(body.name).slice(0, 120);
    if (!company) return fail('Firma adını girin (bireysel müşteride kişinin adını yazabilirsiniz).');
    if (!name) return fail('Görüşülen kişinin adını girin.');

    const email = cleanString(body.email).toLowerCase().slice(0, 254);
    const phone = cleanString(body.phone).slice(0, 40);
    if (email && !EMAIL_PATTERN.test(email)) return fail('Geçerli bir e-posta adresi girin ya da alanı boş bırakın.');
    if (phone && phone.replace(/\D/g, '').length < 7) return fail('Geçerli bir telefon numarası girin ya da alanı boş bırakın.');
    if (!email && !phone) return fail('Telefon veya e-posta adresinden en az birini girin.');

    // The day the customer asked: today (now) or an earlier day, not the future
    let createdAt = new Date();
    if (body.receivedAt) {
      const day = parseDay(body.receivedAt);
      if (!day) return fail('Talep tarihi geçersiz.');
      if (day > endOfTodayIstanbul()) return fail('Talep tarihi ileri bir gün olamaz.');
      if (day < new Date(Date.now() - 2 * 365 * 24 * 3600 * 1000)) return fail('Talep tarihi en fazla iki yıl öncesi olabilir.');
      const todayStart = parseDay(new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10));
      if (day < todayStart) createdAt = new Date(`${body.receivedAt}T12:00:00+03:00`);
    }

    const siteImage = (value) => {
      const image = cleanString(value);
      return /^\/(images|uploads)\/[\w./-]{1,280}$/.test(image) && !image.includes('..') ? image : '';
    };

    const items = (Array.isArray(body.items) ? body.items : [])
      .slice(0, 30)
      .map((item) => ({
        name: cleanString(item?.name).slice(0, 150),
        details: cleanString(item?.details).slice(0, 600),
        image: siteImage(item?.image),
        quantity: Math.min(99999, Math.max(1, Number.parseInt(item?.quantity, 10) || 1)),
      }))
      .filter((item) => item.name);

    const product = cleanString(body.product).slice(0, 150) || items[0]?.name || '';
    const quantity = Number.parseInt(body.quantity, 10);

    // The assignee comes from the user list; the person entering it by default
    const team = await assignableUsers();
    const wanted = cleanString(body.assignee).slice(0, 80);
    const assignee = wanted
      ? team.find((person) => person.toLocaleLowerCase('tr') === wanted.toLocaleLowerCase('tr'))
      : team.find((person) => person.toLocaleLowerCase('tr') === String(req.admin?.name || '').toLocaleLowerCase('tr')) || '';
    if (wanted && !assignee) return fail('Sorumlu, kullanıcı listesinden seçilmelidir.');

    let followUpAt = null;
    if (body.followUpAt) {
      followUpAt = parseDay(body.followUpAt);
      if (!followUpAt) return fail('Takip tarihi geçersiz.');
    }

    const label = quoteSourceLabel(source);
    const quote = await QuoteRequest.create({
      company,
      name,
      email,
      phone,
      country: cleanString(body.country).slice(0, 80),
      language: QUOTE_LANGUAGES.includes(body.language) ? body.language : 'tr',
      product,
      items,
      quantity: !items.length && Number.isInteger(quantity) && quantity > 0 ? Math.min(quantity, 10000000) : null,
      capacity: cleanString(body.capacity).slice(0, 80),
      productDetails: items.length === 1 ? items[0].details : '',
      productImage: items.length === 1 ? items[0].image : '',
      application: cleanString(body.application).slice(0, 200),
      // The site form's questions: tank contents, custom part, needs
      storedProduct: cleanString(body.storedProduct).slice(0, 200),
      density: cleanString(body.density).slice(0, 80),
      temperature: cleanString(body.temperature).slice(0, 160),
      customSpec: cleanString(body.customSpec).slice(0, 300),
      designInput: DESIGN_INPUTS.includes(body.designInput) ? body.designInput : '',
      needs: [...new Set((Array.isArray(body.needs) ? body.needs : []).filter((key) => QUOTE_NEEDS.includes(key)))],
      deliveryCity: cleanString(body.deliveryCity).slice(0, 200),
      deliveryAddress: cleanString(body.deliveryAddress).slice(0, 300),
      message: cleanString(body.message).slice(0, 5000),
      source,
      createdBy: who,
      status: MANUAL_STATUSES.includes(body.status) ? body.status : 'reviewing',
      isRead: true,
      assignee: assignee || '',
      followUpAt,
      createdAt,
      notes: [{ text: `Panelden oluşturuldu · Kaynak: ${label}${who ? ` · ${who}` : ''}`, author: who }],
    });

    return res.status(201).json({ success: true, data: quote });
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      return res.status(400).json({ success: false, message: Object.values(error.errors)[0]?.message || 'Lütfen alanları kontrol edin.' });
    }
    console.error('Manual quote error:', error);
    return res.status(500).json({ success: false, message: 'Talep oluşturulamadı.' });
  }
}

/*
  GET /api/quote/lookup, for the new-request form:
  - ?q=arma: customers from earlier requests (company, person, e-mail or phone),
    newest details first, with how many of their requests are still open;
  - ?email=&phone=&company=: the open requests of that customer (duplicate warning).
*/
export async function lookupQuoteCustomers(req, res) {
  try {
    const q = cleanString(req.query.q).slice(0, 80);
    const select = 'company name email phone country language status outcome product items assignee createdAt';
    const isOpen = (quote) => !quote.outcome && quote.status !== 'closed';

    if (q) {
      if (q.length < 2) return res.json({ success: true, data: [] });
      const pattern = new RegExp(escapeRegex(q), 'i');
      const phone = phonePattern(q);
      const quotes = await QuoteRequest.find({
        $or: [{ company: pattern }, { name: pattern }, { email: pattern }, ...(phone ? [{ phone }] : [])],
      }).sort({ createdAt: -1 }).limit(300).select(select).lean();

      // One entry per customer: the e-mail address, else the phone, else the company
      const customers = new Map();
      for (const quote of quotes) {
        const key = quote.email || String(quote.phone || '').replace(/\D/g, '').slice(-10) || quote.company.toLocaleLowerCase('tr');
        const entry = customers.get(key) || {
          company: quote.company, name: quote.name, email: quote.email || '', phone: quote.phone || '',
          country: quote.country || '', language: quote.language || '', quotes: 0, open: 0, lastAt: quote.createdAt,
        };
        entry.quotes += 1;
        if (isOpen(quote)) entry.open += 1;
        customers.set(key, entry);
      }

      return res.json({ success: true, data: [...customers.values()].slice(0, 8) });
    }

    const email = cleanString(req.query.email).toLowerCase().slice(0, 254);
    const phone = phonePattern(req.query.phone);
    const company = cleanString(req.query.company).slice(0, 150);
    const or = [
      ...(email && EMAIL_PATTERN.test(email) ? [{ email }] : []),
      ...(phone ? [{ phone }] : []),
      ...(company.length >= 2 ? [{ company: new RegExp(`^\\s*${company.split(/\s+/).map(escapeRegex).join('\\s+')}\\s*$`, 'i') }] : []),
    ];
    if (!or.length) return res.json({ success: true, data: [] });

    const quotes = await QuoteRequest.find({ $or: or }).sort({ createdAt: -1 }).limit(50).select(select).lean();

    return res.json({
      success: true,
      data: quotes.filter(isOpen).slice(0, 5).map((quote) => ({
        _id: quote._id,
        company: quote.company,
        name: quote.name,
        product: quote.items?.length ? quote.items.map((item) => item.name).join(', ') : quote.product || '',
        status: quote.status,
        assignee: quote.assignee || '',
        createdAt: quote.createdAt,
      })),
    });
  } catch (error) {
    console.error('Quote lookup error:', error);
    return res.status(500).json({ success: false, message: 'Müşteri bilgileri alınamadı.' });
  }
}

/* ---------- Custom project brief ---------- */

const pick = (value, list) => (list.includes(value) ? value : '');
const pickAll = (value, list) => [...new Set((Array.isArray(value) ? value : []).filter((key) => list.includes(key)))];

// A positive number up to `max` (sizes, volume, weight), else null
function measure(value, max) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(String(value).replace(',', '.'));
  return Number.isFinite(number) && number > 0 && number <= max ? Math.round(number * 10) / 10 : null;
}

/* The brief from the wizard, checked field by field; { error } when it cannot be used */
export function cleanProject(input) {
  const project = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const type = pick(project.type, PROJECT_TYPES);
  const description = cleanString(project.description);

  if (!type) return { error: 'Please choose the type of product.' };
  if (description.length < 10) return { error: 'Please describe the product in a few words.' };
  if (description.length > 1500) return { error: 'The description must be at most 1500 characters.' };

  return {
    project: {
      type,
      stage: pick(project.stage, PROJECT_STAGES),
      title: cleanString(project.title).slice(0, 120),
      description,
      length: measure(project.length, 100000),
      width: measure(project.width, 100000),
      height: measure(project.height, 100000),
      volume: measure(project.volume, 1000000),
      weight: measure(project.weight, 100000),
      wall: measure(project.wall, 1000),
      material: pick(project.material, PROJECT_MATERIALS),
      method: cleanString(project.method).slice(0, 80),
      colour: pick(project.colour, PROJECT_COLOURS),
      colourNote: cleanString(project.colourNote).slice(0, 80),
      conditions: pickAll(project.conditions, PROJECT_CONDITIONS),
      features: pickAll(project.features, PROJECT_FEATURES),
      annualVolume: pick(project.annualVolume, PROJECT_VOLUMES),
      needsPrototype: project.needsPrototype === true,
      timeline: pick(project.timeline, PROJECT_TIMELINES),
      nda: project.nda === true,
    },
  };
}

/*
  POST /api/quote/project (multipart, see middleware/projectFiles.js):
  the custom project wizard. Saved as a quote request with source "project",
  so it shows up in the panel, the e-mails and the reports like any other.
*/
export function createProjectRequest(req, res) {
  const body = req.body || {};
  const { project, error } = cleanProject(body.project);

  if (error) {
    return res.status(400).json({ success: false, message: error });
  }

  const firstOrder = Number.parseInt(body.firstOrder, 10);

  req.body = {
    company: body.company,
    name: body.name,
    email: body.email,
    phone: body.phone,
    country: body.country,
    deliveryCity: body.deliveryCity,
    language: body.language,
    attribution: body.attribution,
    // KVKK boxes, recorded with the request like the quote form's
    consents: body.consents,
    product: `Özel Üretim Projesi${project.title ? `: ${project.title}` : ''}`.slice(0, 150),
    customSpec: project.description.slice(0, 300),
    designInput: body.designInput,
    quantity: Number.isInteger(firstOrder) && firstOrder > 0 ? Math.min(firstOrder, 10000000) : '',
    message: cleanString(body.notes).slice(0, 5000),
  };

  return saveQuoteRequest(req, res, {
    project,
    files: req.projectFiles || [],
    source: 'project',
  });
}

/* GET /api/quote/:id/files/:fileId: a project file, as a download for the panel */
export async function downloadProjectFile(req, res) {
  try {
    if (!isValidId(req.params.id)) return notFound(res);

    const quote = await QuoteRequest.findById(req.params.id).lean();
    const file = quote?.files?.find((item) => item.id === req.params.fileId);
    const location = file ? projectFilePath(file.id) : '';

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
    console.error('Project file download error:', error);
    return res.status(500).json({ success: false, message: 'Dosya indirilemedi.' });
  }
}

// Istanbul has no DST (UTC+3): end of the current day there
function endOfTodayIstanbul() {
  const now = new Date(Date.now() + 3 * 3600 * 1000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999) - 3 * 3600 * 1000);
}

// "2026-03-01" -> start (or end) of that day in Istanbul
function parseDay(value, endOfDay = false) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}+03:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dueFilter() {
  return {
    followUpAt: { $ne: null, $lte: endOfTodayIstanbul() },
    status: { $ne: 'closed' },
  };
}

/*
  The same-length window immediately before a report's date range, for a
  "vs. last period" comparison. Null when the range is open-ended ("Tümü" or
  a range with no start date): there is no sensible "previous" window then.
*/
function previousPeriodWindow(query = {}) {
  const to = query.to ? parseDay(query.to, true) : endOfTodayIstanbul();
  const from = parseDay(query.from);
  if (!from || !to) return null;

  const days = Math.max(1, Math.round((to - from) / 86400000) + 1);
  const prevTo = new Date(from.getTime() - 1);
  const prevFrom = new Date(prevTo.getTime() - (days - 1) * 86400000);

  return { createdAt: { $gte: prevFrom, $lte: prevTo } };
}

/* Filters shared by the list, the Excel export and the report */
export function buildFilter(query = {}) {
  const filter = {};
  const { status } = query;

  if (typeof status === 'string' && status) {
    if (!QUOTE_STATUSES.includes(status)) {
      return { error: 'Invalid status.' };
    }

    filter.status = status;
  }

  if (query.outcome === 'open') filter.outcome = { $in: ['', null] };
  else if (QUOTE_OUTCOMES.includes(query.outcome)) filter.outcome = query.outcome;

  const channel = cleanString(query.channel).slice(0, 40);

  // Requests saved before the source was recorded count as "Doğrudan"
  if (channel === CHANNELS.direct) filter['attribution.channel'] = { $in: [CHANNELS.direct, '', null] };
  else if (channel) filter['attribution.channel'] = channel;

  // Where the request came from: "manual" = every source entered by hand in the panel
  const source = cleanString(query.source).slice(0, 40);

  if (source === 'manual') filter.source = { $in: MANUAL_SOURCE_IDS };
  else if (source === 'website') filter.source = { $in: ['website', '', null] };
  else if (source) filter.source = source;

  const assignee = cleanString(query.assignee).slice(0, 80);

  // "-" = unassigned; requests saved before this field existed have no assignee at all
  if (assignee === '-') filter.assignee = { $in: ['', null] };
  else if (assignee) filter.assignee = assignee;

  if (query.followUp === 'due') Object.assign(filter, dueFilter(), filter.status ? { status: filter.status } : {});

  const from = parseDay(query.from);
  const to = parseDay(query.to, true);

  if (from || to) {
    filter.createdAt = {
      ...(from ? { $gte: from } : {}),
      ...(to ? { $lte: to } : {}),
    };
  }

  const searchTerm = cleanString(query.search).slice(0, 100);

  if (searchTerm) {
    const pattern = new RegExp(
      escapeRegex(searchTerm),
      'i'
    );

    filter.$or = [
      'company',
      'name',
      'email',
      'product',
      'country',
      'items.name',
      'storedProduct',
      'deliveryCity',
      'deliveryAddress',
    ].map((field) => ({
      [field]: pattern,
    }));
  }

  return { filter };
}

export async function getQuoteRequests(
  req,
  res
) {
  try {
    const { filter, error } = buildFilter(req.query);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
      });
    }

    const currentPage = parsePositiveInt(
      req.query.page,
      1
    );

    const pageLimit = Math.min(
      parsePositiveInt(req.query.limit, 20),
      100
    );

    const skip =
      (currentPage - 1) * pageLimit;

    const [
      quotes,
      total,
    ] = await Promise.all([
      QuoteRequest.find(filter)
        .sort({
          createdAt: -1,
        })
        .skip(skip)
        .limit(pageLimit)
        .select('-notes -offerHistory'),

      QuoteRequest.countDocuments(
        filter
      ),
    ]);

    return res.json({
      success: true,

      data: quotes,

      pagination: {
        page: currentPage,
        limit: pageLimit,
        total,
        pages: Math.max(
          Math.ceil(total / pageLimit),
          1
        ),
      },
    });
  } catch (error) {
    console.error(
      'Get quotes error:',
      error
    );

    return res.status(500).json({
      success: false,
      message:
        'Quote requests could not be loaded.',
    });
  }
}

const EXPORT_LIMIT = 5000;

/* All requests matching the list filters (newest first) for the Excel file */
export async function exportQuoteRequests(req, res) {
  try {
    const { filter, error } = buildFilter(req.query);

    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const quotes = await QuoteRequest.find(filter)
      .sort({ createdAt: -1 })
      .limit(EXPORT_LIMIT)
      .lean();

    return res.json({
      success: true,
      data: quotes,
      truncated: quotes.length === EXPORT_LIMIT,
    });
  } catch (error) {
    console.error('Export quotes error:', error);

    return res.status(500).json({
      success: false,
      message: 'Quote requests could not be exported.',
    });
  }
}

const UNKNOWN = 'Belirtilmemiş';

/* Counts by month, country, product, status and assignee for a date range */
export async function getQuoteReport(req, res) {
  try {
    const { filter, error } = buildFilter({ from: req.query.from, to: req.query.to, assignee: req.query.assignee });

    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    // Team ranking: every rep's standing in the period, regardless of the assignee filter above
    // (so picking one rep above does not collapse the "who's ahead" leaderboard to just them)
    const { filter: periodFilter } = buildFilter({ from: req.query.from, to: req.query.to });
    const prevWindow = previousPeriodWindow({ from: req.query.from, to: req.query.to });
    // Same scope as the page's own filter (assignee included), just shifted to the previous window
    const prevFilter = prevWindow ? { ...filter, ...prevWindow } : null;
    const NOW = endOfTodayIstanbul();

    const [[result], leaderboardRaw, prevLeaderboardRaw, lossReasonByAssigneeRaw, prevTotalsRaw, prevOffersRaw] = await Promise.all([
      QuoteRequest.aggregate([
        { $match: filter },
        {
          $facet: {
            total: [{ $count: 'count' }],

            followUps: [
              {
                $group: {
                  _id: null,
                  pending: { $sum: { $cond: [{ $and: [{ $ne: ['$followUpAt', null] }, { $ne: ['$status', 'closed'] }] }, 1, 0] } },
                  overdue: {
                    $sum: {
                      $cond: [
                        { $and: [{ $ne: ['$followUpAt', null] }, { $lte: ['$followUpAt', NOW] }, { $ne: ['$status', 'closed'] }] },
                        1,
                        0,
                      ],
                    },
                  },
                },
              },
            ],

            byMonth: [
              {
                $group: {
                  _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'Europe/Istanbul' } },
                  count: { $sum: 1 },
                  quoted: { $sum: { $cond: [{ $in: ['$status', ['quoted', 'closed']] }, 1, 0] } },
                  won: { $sum: { $cond: [{ $eq: ['$outcome', 'won'] }, 1, 0] } },
                  lost: { $sum: { $cond: [{ $eq: ['$outcome', 'lost'] }, 1, 0] } },
                },
              },
              { $sort: { _id: 1 } },
            ],

            byCountry: [
              { $group: { _id: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$country', ''] } }, 0] }, '$country', UNKNOWN] }, count: { $sum: 1 } } },
              { $sort: { count: -1, _id: 1 } },
            ],

            // Stored product type: the part before " – " ("Asit – Sülfürik asit %98" -> "Asit")
            byStored: [
              { $match: { storedProduct: { $nin: ['', null] } } },
              { $group: { _id: { $trim: { input: { $arrayElemAt: [{ $split: ['$storedProduct', ' – '] }, 0] } } }, count: { $sum: 1 } } },
              { $sort: { count: -1, _id: 1 } },
            ],

            byCity: [
              { $match: { deliveryCity: { $nin: ['', null] } } },
              { $group: { _id: { $trim: { input: '$deliveryCity' } }, count: { $sum: 1 } } },
              { $sort: { count: -1, _id: 1 } },
              { $limit: 50 },
            ],

            // Cart items; a request without items counts its product / subject once
            byProduct: [
              {
                $project: {
                  lines: {
                    $cond: [
                      { $gt: [{ $size: { $ifNull: ['$items', []] } }, 0] },
                      '$items',
                      [{
                        name: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$product', ''] } }, 0] }, '$product', 'Genel Talep'] },
                        quantity: { $ifNull: ['$quantity', 1] },
                      }],
                    ],
                  },
                },
              },
              { $unwind: '$lines' },
              {
                $group: {
                  _id: '$lines.name',
                  requests: { $sum: 1 },
                  pieces: { $sum: { $ifNull: ['$lines.quantity', 1] } },
                },
              },
              { $sort: { requests: -1, pieces: -1, _id: 1 } },
            ],

            byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],

            byAssignee: [
              {
                $group: {
                  _id: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$assignee', ''] } }, 0] }, '$assignee', ''] },
                  count: { $sum: 1 },
                  open: { $sum: { $cond: [{ $ne: ['$status', 'closed'] }, 1, 0] } },
                  followUpPending: { $sum: { $cond: [{ $and: [{ $ne: ['$followUpAt', null] }, { $ne: ['$status', 'closed'] }] }, 1, 0] } },
                  followUpOverdue: {
                    $sum: {
                      $cond: [
                        { $and: [{ $ne: ['$followUpAt', null] }, { $lte: ['$followUpAt', NOW] }, { $ne: ['$status', 'closed'] }] },
                        1,
                        0,
                      ],
                    },
                  },
                },
              },
              { $sort: { count: -1 } },
            ],

            byLanguage: [{ $group: { _id: '$language', count: { $sum: 1 } } }, { $sort: { count: -1 } }],

            byOutcome: [{ $group: { _id: { $ifNull: ['$outcome', ''] }, count: { $sum: 1 } } }],

            // No reason recorded merges into "other", the same bucket a sales rep's own
            // explicit "Diğer" choice falls into — otherwise the two show up as two separate
            // "Diğer" rows with split counts instead of one correct total
            byLossReason: [
              { $match: { outcome: 'lost' } },
              { $group: { _id: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$lossReason', ''] } }, 0] }, '$lossReason', 'other'] }, count: { $sum: 1 } } },
              { $sort: { count: -1 } },
            ],

            // Requests saved before the source was recorded count as "Doğrudan";
            // requests entered by hand in the panel had no site visit, so they are left out
            byChannel: [
              { $match: { source: { $nin: MANUAL_SOURCE_IDS } } },
              {
                $group: {
                  _id: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$attribution.channel', ''] } }, 0] }, '$attribution.channel', CHANNELS.direct] },
                  count: { $sum: 1 },
                  quoted: { $sum: { $cond: [{ $in: ['$status', ['quoted', 'closed']] }, 1, 0] } },
                  won: { $sum: { $cond: [{ $eq: ['$outcome', 'won'] }, 1, 0] } },
                },
              },
              { $sort: { count: -1, _id: 1 } },
            ],

            // Site form, project wizard, meeting or a source chosen by sales
            bySource: [
              {
                $group: {
                  _id: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$source', ''] } }, 0] }, '$source', 'website'] },
                  count: { $sum: 1 },
                  quoted: { $sum: { $cond: [{ $in: ['$status', ['quoted', 'closed']] }, 1, 0] } },
                  won: { $sum: { $cond: [{ $eq: ['$outcome', 'won'] }, 1, 0] } },
                },
              },
              { $sort: { count: -1, _id: 1 } },
            ],

            byCampaign: [
              { $match: { 'attribution.utmCampaign': { $nin: ['', null] } } },
              {
                $group: {
                  _id: { campaign: '$attribution.utmCampaign', source: { $ifNull: ['$attribution.utmSource', ''] } },
                  count: { $sum: 1 },
                  won: { $sum: { $cond: [{ $eq: ['$outcome', 'won'] }, 1, 0] } },
                },
              },
              { $sort: { count: -1 } },
              { $limit: 50 },
            ],

            byLanding: [
              { $match: { 'attribution.landingPage': { $nin: ['', null] } } },
              { $group: { _id: '$attribution.landingPage', count: { $sum: 1 } } },
              { $sort: { count: -1, _id: 1 } },
              { $limit: 50 },
            ],

            // Proforma lines: the amounts are added up below
            offers: [
              { $match: { 'offer.lines.0': { $exists: true } } },
              { $project: { _id: 0, assignee: 1, outcome: 1, 'offer.currency': 1, 'offer.lines': 1, 'offer.vatRate': 1, 'offer.sentAt': 1 } },
            ],
          },
        },
      ]),

      QuoteRequest.aggregate([
        { $match: { ...periodFilter, assignee: { $nin: ['', null] } } },
        {
          $group: {
            _id: '$assignee',
            count: { $sum: 1 },
            quoted: { $sum: { $cond: [{ $in: ['$status', ['quoted', 'closed']] }, 1, 0] } },
            won: { $sum: { $cond: [{ $eq: ['$outcome', 'won'] }, 1, 0] } },
            lost: { $sum: { $cond: [{ $eq: ['$outcome', 'lost'] }, 1, 0] } },
          },
        },
        { $sort: { won: -1, count: -1 } },
      ]),

      // Last period's wins per rep, for the "vs. last period" trend arrow
      prevWindow
        ? QuoteRequest.aggregate([
          { $match: { ...prevWindow, assignee: { $nin: ['', null] } } },
          { $group: { _id: '$assignee', won: { $sum: { $cond: [{ $eq: ['$outcome', 'won'] }, 1, 0] } } } },
        ])
        : Promise.resolve([]),

      // Each rep's single most common loss reason, for a coaching note on their card
      QuoteRequest.aggregate([
        { $match: { ...periodFilter, assignee: { $nin: ['', null] }, outcome: 'lost' } },
        { $group: { _id: { assignee: '$assignee', reason: { $ifNull: ['$lossReason', 'other'] } }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),

      // Previous period's totals (same filter, shifted window), for the top KPIs' "vs. last period" arrows
      prevFilter
        ? QuoteRequest.aggregate([
          { $match: prevFilter },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              quoted: { $sum: { $cond: [{ $in: ['$status', ['quoted', 'closed']] }, 1, 0] } },
              won: { $sum: { $cond: [{ $eq: ['$outcome', 'won'] }, 1, 0] } },
              lost: { $sum: { $cond: [{ $eq: ['$outcome', 'lost'] }, 1, 0] } },
            },
          },
        ])
        : Promise.resolve([]),

      // Previous period's proforma lines, for the "Ortalama" trend on the Proforma Tutarları card
      prevFilter
        ? QuoteRequest.aggregate([
          { $match: { ...prevFilter, 'offer.lines.0': { $exists: true } } },
          { $project: { _id: 0, outcome: 1, 'offer.currency': 1, 'offer.lines': 1, 'offer.vatRate': 1, 'offer.sentAt': 1 } },
        ])
        : Promise.resolve([]),
    ]);

    const rename = (list, map) => list.map(({ _id, ...rest }) => ({ ...map(_id), ...rest }));

    // Offered / won amounts per currency, without VAT (VAT rates differ between offers)
    const { offerTotals } = await import('../../client/src/data/offerText.js');

    const prevWonByAssignee = new Map(prevLeaderboardRaw.map((row) => [row._id, row.won]));
    const topLossReasonByAssignee = new Map();
    for (const { _id: { assignee, reason } } of lossReasonByAssigneeRaw) {
      if (!topLossReasonByAssignee.has(assignee)) topLossReasonByAssignee.set(assignee, reason);
    }

    // Won proforma value per rep, by currency (TRY is the ranking toggle's main number;
    // a rep paid in another currency is not just dropped, it is shown alongside it)
    const revenueByAssignee = new Map();
    for (const { assignee, outcome, offer } of result.offers) {
      if (outcome !== 'won' || !assignee) continue;
      const currency = offer.currency || 'TRY';
      if (!revenueByAssignee.has(assignee)) revenueByAssignee.set(assignee, new Map());
      const byCurrency = revenueByAssignee.get(assignee);
      byCurrency.set(currency, (byCurrency.get(currency) || 0) + offerTotals(offer).subtotal);
    }

    const leaderboard = rename(leaderboardRaw, (assignee) => ({ assignee })).map((row) => {
      const byCurrency = revenueByAssignee.get(row.assignee);
      return {
        ...row,
        wonValue: Math.round((byCurrency?.get('TRY') || 0) * 100) / 100,
        wonByCurrency: byCurrency
          ? [...byCurrency.entries()].filter(([currency]) => currency !== 'TRY').map(([currency, value]) => ({ currency, value: Math.round(value * 100) / 100 }))
          : [],
        prevWon: prevWindow ? (prevWonByAssignee.get(row.assignee) ?? 0) : null,
        topLossReason: topLossReasonByAssignee.get(row.assignee) || null,
      };
    });

    const money = new Map();

    for (const { outcome, offer } of result.offers) {
      const currency = offer.currency || 'TRY';
      const row = money.get(currency) || { currency, offers: 0, sent: 0, offered: 0, won: 0, wonValue: 0, lost: 0, lostValue: 0 };
      const value = offerTotals(offer).subtotal;

      row.offers += 1;
      row.offered += value;
      if (offer.sentAt) row.sent += 1;
      if (outcome === 'won') {
        row.won += 1;
        row.wonValue += value;
      } else if (outcome === 'lost') {
        row.lost += 1;
        row.lostValue += value;
      }

      money.set(currency, row);
    }

    // Previous period's average proforma per currency, for the "Ortalama" trend on the Proforma Tutarları card
    const prevMoney = new Map();
    for (const { offer } of prevOffersRaw) {
      const currency = offer.currency || 'TRY';
      const row = prevMoney.get(currency) || { offers: 0, offered: 0 };
      row.offers += 1;
      row.offered += offerTotals(offer).subtotal;
      prevMoney.set(currency, row);
    }

    const round = (value) => Math.round(value * 100) / 100;
    const byCurrency = [...money.values()]
      .map((row) => {
        const prevRow = prevMoney.get(row.currency);
        const prevAverage = prevRow ? round(prevRow.offered / prevRow.offers) : null;
        const average = round(row.offered / row.offers);
        return {
          ...row,
          offered: round(row.offered),
          wonValue: round(row.wonValue),
          lostValue: round(row.lostValue),
          average,
          avgDelta: prevWindow && prevAverage != null ? round(average - prevAverage) : null,
        };
      })
      .sort((a, b) => b.offers - a.offers);

    const outcomeCount = (id) => result.byOutcome.find((row) => (row._id || '') === id)?.count || 0;

    // Whole-report totals for the previous period, for the top KPIs' "vs. last period" arrows
    const previousTotals = prevWindow
      ? {
        total: prevTotalsRaw[0]?.total || 0,
        quoted: prevTotalsRaw[0]?.quoted || 0,
        won: prevTotalsRaw[0]?.won || 0,
        lost: prevTotalsRaw[0]?.lost || 0,
      }
      : null;

    return res.json({
      success: true,
      data: {
        total: result.total[0]?.count || 0,
        followUps: { pending: result.followUps[0]?.pending || 0, overdue: result.followUps[0]?.overdue || 0 },
        byMonth: rename(result.byMonth, (month) => ({ month })),
        byCountry: rename(result.byCountry, (country) => ({ country })),
        byStored: rename(result.byStored, (stored) => ({ stored })),
        byCity: rename(result.byCity, (city) => ({ city })),
        byProduct: rename(result.byProduct, (name) => ({ name })),
        byStatus: rename(result.byStatus, (status) => ({ status })),
        byAssignee: rename(result.byAssignee, (assignee) => ({ assignee })),
        byLanguage: rename(result.byLanguage, (language) => ({ language: language || '' })),
        outcomes: { won: outcomeCount('won'), lost: outcomeCount('lost') },
        byLossReason: rename(result.byLossReason, (reason) => ({ reason })),
        byChannel: rename(result.byChannel, (channel) => ({ channel })),
        bySource: rename(result.bySource || [], (source) => ({ source: source || 'website', label: quoteSourceLabel(source || 'website') })),
        byCampaign: rename(result.byCampaign, ({ campaign, source }) => ({ campaign, source })),
        byLanding: rename(result.byLanding, (page) => ({ page })),
        byCurrency,
        leaderboard,
        previousTotals,
      },
    });
  } catch (error) {
    console.error('Quote report error:', error);

    return res.status(500).json({
      success: false,
      message: 'Report could not be loaded.',
    });
  }
}

/* Active sales and admin users: the people a request can be assigned to */
async function salesTeam() {
  const users = await AdminUser.find({ isActive: true, role: { $in: ['admin', 'sales'] } }).select('name email phone title').lean();

  return users
    .map((user) => ({
      id: String(user._id),
      name: cleanString(user.name).slice(0, 80),
      title: cleanString(user.title).slice(0, 80),
      email: cleanString(user.email).slice(0, 254),
      phone: cleanString(user.phone).slice(0, 40),
    }))
    .filter((user) => user.name)
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

async function assignableUsers(team) {
  const names = new Map();

  for (const { name } of team || (await salesTeam())) {
    if (!names.has(name.toLocaleLowerCase('tr'))) names.set(name.toLocaleLowerCase('tr'), name);
  }

  return [...names.values()];
}

/* Assignees: `users` for the picker, `data` also keeps names used before (list filter) */
export async function getQuoteAssignees(req, res) {
  try {
    const [team, used] = await Promise.all([
      salesTeam(),
      QuoteRequest.distinct('assignee', { assignee: { $ne: '' } }),
    ]);
    const users = await assignableUsers(team);

    const all = new Map([...used, ...users].map((name) => [name.toLocaleLowerCase('tr'), name]));

    return res.json({
      success: true,
      data: [...all.values()].sort((a, b) => a.localeCompare(b, 'tr')),
      users,
      // Contact details for the proforma's sales representative picker
      team,
    });
  } catch (error) {
    console.error('Quote assignees error:', error);

    return res.status(500).json({
      success: false,
      message: 'Assignees could not be loaded.',
    });
  }
}


export async function getQuoteRequestById(
  req,
  res
) {
  try {
    if (!isValidId(req.params.id)) {
      return notFound(res);
    }

    const quote =
      await QuoteRequest.findById(
        req.params.id
      );

    if (!quote) {
      return notFound(res);
    }

    if (!quote.isRead) {
      quote.isRead = true;
      await quote.save();
    }

    return res.json({
      success: true,
      data: quote,
    });
  } catch (error) {
    console.error(
      'Get quote error:',
      error
    );

    return res.status(500).json({
      success: false,
      message:
        'Quote request could not be loaded.',
    });
  }
}


export async function updateQuoteStatus(
  req,
  res
) {
  try {
    const {
      status,
    } = req.body || {};

    if (
      !QUOTE_STATUSES.includes(status)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status.',
      });
    }

    if (!isValidId(req.params.id)) {
      return notFound(res);
    }

    const quote =
      await QuoteRequest.findByIdAndUpdate(
        req.params.id,

        // Re-opening a closed request removes its won / lost result
        // Any change in the panel keeps the request 3 more years (services/retention.js)
        status === 'closed'
          ? { status, expireAt: quoteExpiry() }
          : { status, outcome: '', lossReason: '', outcomeNote: '', outcomeAt: null, expireAt: quoteExpiry() },

        {
          returnDocument: 'after',
          runValidators: true,
        }
      );

    if (!quote) {
      return notFound(res);
    }

    return res.json({
      success: true,
      data: quote,
    });
  } catch (error) {
    console.error(
      'Update quote status error:',
      error
    );

    return res.status(500).json({
      success: false,
      message:
        'Status could not be updated.',
    });
  }
}


/* Assignee and follow-up date (both optional, "" / null clears them) */
export async function updateQuoteTracking(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return notFound(res);
    }

    const body = req.body || {};
    const update = {};

    // The assignee is picked from the user list (an old free-text name may stay as it is)
    if (body.assignee !== undefined) {
      const wanted = cleanString(body.assignee).slice(0, 80);

      if (wanted) {
        const [users, current] = await Promise.all([
          assignableUsers(),
          QuoteRequest.findById(req.params.id).select('assignee').lean(),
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

    if (body.followUpAt !== undefined) {
      if (body.followUpAt === null || body.followUpAt === '') {
        update.followUpAt = null;
      } else {
        const date = parseDay(body.followUpAt, false) || new Date(body.followUpAt);

        if (Number.isNaN(date.getTime())) {
          return res.status(400).json({ success: false, message: 'Invalid follow-up date.' });
        }

        update.followUpAt = date;
      }
    }

    // Won / lost closes the request; "" re-opens the result (the status stays as it is)
    // Managers who can re-contact the customer are emailed the moment it is marked lost,
    // and again once the reason is filled in if it was not chosen yet at that point
    let sendLostMail = false;
    let current = null;

    async function loadCurrent() {
      if (!current) current = await QuoteRequest.findById(req.params.id).select('outcome lossReason').lean();
      return current;
    }

    if (body.outcome !== undefined) {
      const outcome = body.outcome === null ? '' : body.outcome;

      if (outcome && !QUOTE_OUTCOMES.includes(outcome)) {
        return res.status(400).json({ success: false, message: 'Invalid outcome.' });
      }

      if (outcome === 'lost') {
        const existing = await loadCurrent();
        if (!existing) return notFound(res);
        sendLostMail = existing.outcome !== 'lost';
      }

      update.outcome = outcome;
      update.outcomeAt = outcome ? new Date() : null;
      if (outcome) update.status = 'closed';
      if (outcome !== 'lost') {
        update.lossReason = '';
        update.lossDesiredPrice = null;
        update.lossDesiredCurrency = 'TRY';
      }
      if (!outcome) update.outcomeNote = '';
    }

    if (body.lossReason !== undefined) {
      const reason = body.lossReason || '';

      if (reason && !LOSS_REASONS.includes(reason)) {
        return res.status(400).json({ success: false, message: 'Invalid loss reason.' });
      }

      if (update.outcome === undefined || update.outcome === 'lost') {
        update.lossReason = reason;

        // The request was already "lost" without a reason yet: tell managers the reason as soon as it is chosen
        if (!sendLostMail && reason && update.outcome === undefined) {
          const existing = await loadCurrent();
          if (existing?.outcome === 'lost' && !existing.lossReason) sendLostMail = true;
        }
      }
    }

    // Only meaningful when the loss reason is "price" (the customer's own asking price)
    if (body.lossDesiredPrice !== undefined) {
      const raw = body.lossDesiredPrice;

      if (raw === null || raw === '') {
        update.lossDesiredPrice = null;
      } else {
        const price = Number(raw);

        if (!Number.isFinite(price) || price < 0) {
          return res.status(400).json({ success: false, message: 'Invalid desired price.' });
        }

        update.lossDesiredPrice = price;
      }
    }

    if (body.lossDesiredCurrency !== undefined) {
      if (!OFFER_CURRENCIES.includes(body.lossDesiredCurrency)) {
        return res.status(400).json({ success: false, message: 'Invalid currency.' });
      }

      update.lossDesiredCurrency = body.lossDesiredCurrency;
    }

    if (body.outcomeNote !== undefined) {
      update.outcomeNote = cleanString(body.outcomeNote).slice(0, 500);
    }

    update.expireAt = quoteExpiry();

    const quote = await QuoteRequest.findByIdAndUpdate(req.params.id, update, {
      returnDocument: 'after',
      runValidators: true,
    });

    if (!quote) {
      return notFound(res);
    }

    // A mail failure must not fail the request; the delivery result is saved and shown in the panel
    if (sendLostMail) {
      trackQuoteMail(quote._id, 'lost', () => sendLostQuoteNotification(quote));
    }

    return res.json({ success: true, data: quote });
  } catch (error) {
    console.error('Update quote tracking error:', error);

    return res.status(500).json({
      success: false,
      message: 'Quote request could not be updated.',
    });
  }
}

export async function addQuoteNote(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return notFound(res);
    }

    const text = cleanString(req.body?.text);

    if (!text) {
      return res.status(400).json({ success: false, message: 'Note is empty.' });
    }

    if (text.length > 2000) {
      return res.status(400).json({ success: false, message: 'Note must be at most 2000 characters.' });
    }

    const quote = await QuoteRequest.findByIdAndUpdate(
      req.params.id,
      { $push: { notes: { text, author: req.admin?.name || req.admin?.email || '' } }, $set: { expireAt: quoteExpiry() } },
      { returnDocument: 'after', runValidators: true }
    );

    if (!quote) {
      return notFound(res);
    }

    return res.status(201).json({ success: true, data: quote });
  } catch (error) {
    console.error('Add quote note error:', error);

    return res.status(500).json({
      success: false,
      message: 'Note could not be saved.',
    });
  }
}

export async function deleteQuoteNote(req, res) {
  try {
    if (!isValidId(req.params.id) || !isValidId(req.params.noteId)) {
      return notFound(res);
    }

    const quote = await QuoteRequest.findByIdAndUpdate(
      req.params.id,
      { $pull: { notes: { _id: req.params.noteId } }, $set: { expireAt: quoteExpiry() } },
      { returnDocument: 'after' }
    );

    if (!quote) {
      return notFound(res);
    }

    return res.json({ success: true, data: quote });
  } catch (error) {
    console.error('Delete quote note error:', error);

    return res.status(500).json({
      success: false,
      message: 'Note could not be deleted.',
    });
  }
}

/* Removes a request for good (admin role only, see routes/quoteRoutes.js) */
export async function deleteQuoteRequest(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return notFound(res);
    }

    const quote = await QuoteRequest.findById(req.params.id);

    if (!quote) {
      return notFound(res);
    }

    await quote.deleteOne();

    // Project drawings and sent-offer PDFs go with the request
    removeProjectFiles(quote.files || []);
    removeOfferAttachments(quote._id);

    return res.json({ success: true, reference: quoteReference(quote._id) });
  } catch (error) {
    console.error('Delete quote request error:', error);

    return res.status(500).json({
      success: false,
      message: 'Teklif talebi silinemedi.',
    });
  }
}

/* ---------- Commercial offer (Teklif) ---------- */

const num = (value, min, max, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

function offerPayload(body = {}) {
  const lines = (Array.isArray(body.lines) ? body.lines : [])
    .slice(0, 60)
    .map((line) => ({
      name: cleanString(line?.name).slice(0, 200),
      details: cleanString(line?.details).slice(0, 600),
      quantity: num(line?.quantity, 0, 1000000, 1),
      unit: cleanString(line?.unit).slice(0, 20),
      unitPrice: num(line?.unitPrice, 0, 1e10, 0),
      discount: num(line?.discount, 0, 100, 0),
    }))
    .filter((line) => line.name);

  const vat = body.vatRate === null || body.vatRate === undefined || body.vatRate === '' ? null : num(body.vatRate, 0, 100, null);

  return {
    language: QUOTE_LANGUAGES.includes(body.language) ? body.language : 'tr',
    currency: OFFER_CURRENCIES.includes(body.currency) ? body.currency : 'TRY',
    lines,
    vatRate: vat,
    incoterm: cleanString(body.incoterm).slice(0, 20),
    deliveryPlace: cleanString(body.deliveryPlace).slice(0, 160),
    deliveryTime: cleanString(body.deliveryTime).slice(0, 160),
    paymentTerms: cleanString(body.paymentTerms).slice(0, 300),
    validUntil: parseDay(body.validUntil) || null,
    notes: cleanString(body.notes).slice(0, 2000),
    terms: cleanString(body.terms).slice(0, 3000),
    preparedBy: cleanString(body.preparedBy).slice(0, 120),
    preparedByPhone: cleanString(body.preparedByPhone).slice(0, 40),
    preparedByTitle: cleanString(body.preparedByTitle).slice(0, 80),
    preparedByEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanString(body.preparedByEmail)) ? cleanString(body.preparedByEmail).toLowerCase().slice(0, 254) : '',
    preparedByWhatsapp: body.preparedByWhatsapp !== false,
  };
}

/*
  Turkish proforma texts (general terms, notes) -> English and Arabic, for the
  sales team to check before saving: { texts: { key: 'Türkçe metin' } }
  -> { data: { key: { en, ar } } }. Nothing is stored here.
*/
export async function translateOfferTexts(req, res) {
  try {
    if (!isTranslationEnabled()) {
      return res.status(400).json({ success: false, message: 'Otomatik çeviri ayarlı değil (sunucuda ANTHROPIC_API_KEY tanımlı olmalı). Metni elle girin.' });
    }

    const texts = req.body?.texts && typeof req.body.texts === 'object' ? req.body.texts : {};
    const items = Object.entries(texts)
      .slice(0, 6)
      .map(([id, text]) => ({ id: String(id).slice(0, 40), text: cleanString(text).slice(0, 3000), maxLength: 3000 }))
      .filter((item) => item.text);

    if (!items.length) {
      return res.status(400).json({ success: false, message: 'Çevrilecek Türkçe metin yok.' });
    }

    const answers = await translateItems(items);

    return res.json({ success: true, data: Object.fromEntries(answers) });
  } catch (error) {
    console.error('Translate offer texts error:', error.message);

    return res.status(502).json({ success: false, message: translationErrorText(error) });
  }
}

/* Whether the panel can translate by itself; without a key it opens Google Translate instead */
export function offerTranslateStatus(req, res) {
  return res.json({ success: true, data: { enabled: isTranslationEnabled() } });
}

/* Move a sent offer into quote.offerHistory (newest last, at most OFFER_HISTORY_LIMIT) */
function archiveOfferRevision(quote, offer, by) {
  const plain = typeof offer.toObject === 'function' ? offer.toObject() : offer;
  const revision = plain.revision || 1;

  let hasPdf = false;
  try {
    hasPdf = archiveOfferPdf(quote._id, revision);
  } catch (error) {
    console.error('Archive offer PDF error:', error);
  }

  const entry = {
    revision,
    language: plain.language,
    currency: plain.currency,
    lines: (plain.lines || []).map(({ name, details, quantity, unit, unitPrice, discount }) => ({ name, details, quantity, unit, unitPrice, discount })),
    vatRate: plain.vatRate ?? null,
    incoterm: plain.incoterm || '',
    deliveryPlace: plain.deliveryPlace || '',
    deliveryTime: plain.deliveryTime || '',
    paymentTerms: plain.paymentTerms || '',
    validUntil: plain.validUntil || null,
    notes: plain.notes || '',
    terms: plain.terms || '',
    preparedBy: plain.preparedBy || '',
    preparedByTitle: plain.preparedByTitle || '',
    savedAt: plain.savedAt || null,
    sentAt: plain.sentAt || null,
    sentTo: plain.sentTo || '',
    sentVia: plain.sentVia || 'email',
    reminderCount: plain.reminders?.length || 0,
    hasPdf,
    archivedAt: new Date(),
    archivedBy: by,
  };

  // A revision is archived once; a repeat (should not happen) replaces the older copy
  const history = (quote.offerHistory || []).filter((item) => item.revision !== revision);
  history.push(entry);
  quote.offerHistory = history.slice(-OFFER_HISTORY_LIMIT);

  try {
    pruneArchivedOfferPdfs(quote._id, quote.offerHistory.map((item) => item.revision));
  } catch (error) {
    console.error('Prune offer PDFs error:', error);
  }
}

/* The proforma PDF an earlier revision was sent with (panel only) */
export async function downloadOfferRevisionPdf(req, res) {
  try {
    if (!isValidId(req.params.id) || !/^\d{1,3}$/.test(String(req.params.revision || ''))) {
      return notFound(res);
    }

    const revision = Number(req.params.revision);
    const quote = await QuoteRequest.findById(req.params.id).select('offerHistory').lean();

    if (!quote || !(quote.offerHistory || []).some((item) => item.revision === revision && item.hasPdf)) {
      return notFound(res);
    }

    const pdf = loadArchivedOfferPdf(quote._id, revision);

    if (!pdf) {
      return notFound(res);
    }

    const { offerNumber } = await import('../../client/src/data/offerText.js');
    const filename = `${offerNumber(quote._id, revision)}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(pdf);
  } catch (error) {
    console.error('Download offer revision error:', error);

    return res.status(500).json({ success: false, message: 'PDF indirilemedi.' });
  }
}

/* Save the offer; editing an offer that was already sent starts a new revision */
export async function saveQuoteOffer(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return notFound(res);
    }

    const quote = await QuoteRequest.findById(req.params.id);

    if (!quote) {
      return notFound(res);
    }

    const data = offerPayload(req.body);

    if (!data.lines.length) {
      return res.status(400).json({ success: false, message: 'Proformaya en az bir ürün satırı ekleyin.' });
    }

    const previous = quote.offer;
    const revision = previous ? (previous.sentAt ? (previous.revision || 1) + 1 : previous.revision || 1) : 1;

    // The customer has this revision: keep it (and the PDF they got) before it is replaced
    if (previous?.sentAt) {
      archiveOfferRevision(quote, previous, req.admin?.name || req.admin?.email || '');
    }

    quote.offer = {
      ...data,
      revision,
      savedAt: new Date(),
      // Earlier sends stay in the internal notes
      sentAt: null,
      sentTo: '',
      // A WhatsApp link already sent keeps working (it serves the files last sent)
      shareTokenHash: previous?.shareTokenHash || '',
      shareExpiresAt: previous?.shareExpiresAt || null,
      shareTokenHashes: previous?.shareTokenHashes || [],
    };

    quote.expireAt = quoteExpiry();
    await quote.save();

    return res.json({ success: true, data: quote });
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      return res.status(400).json({ success: false, message: 'Proforma bilgilerini kontrol edin.' });
    }

    console.error('Save offer error:', error);

    return res.status(500).json({ success: false, message: 'Proforma kaydedilemedi.' });
  }
}

/* E-mail the saved offer to the customer with the PDF made in the admin panel */
export async function sendQuoteOffer(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return notFound(res);
    }

    if (!isMailConfigured()) {
      return res.status(400).json({ success: false, message: 'E-posta (SMTP) ayarlı değil; PDF’i indirip kendiniz gönderin.' });
    }

    const pdf = req.files?.pdf?.[0]?.buffer;

    if (!pdf || pdf.subarray(0, 5).toString('latin1') !== '%PDF-') {
      return res.status(400).json({ success: false, message: 'Proforma PDF’i oluşturulamadı.' });
    }

    // Datasheet PDFs made in the browser (same design as the site), one per recognised product
    const datasheetFiles = (req.files?.datasheets || []).map((file) => ({
      filename: file.originalname || 'teknik-foy.pdf',
      content: file.buffer,
      contentType: 'application/pdf',
    }));

    const quote = await QuoteRequest.findById(req.params.id);

    if (!quote) {
      return notFound(res);
    }

    // A request entered by hand may have only a phone number
    if (!quote.email) {
      return res.status(400).json({ success: false, message: 'Bu talepte müşterinin e-posta adresi yok; proformayı WhatsApp’tan gönderin ya da talebe e-posta ekleyin.' });
    }

    if (!quote.offer?.lines?.length || !quote.offer.savedAt) {
      return res.status(400).json({ success: false, message: 'Önce proformayı kaydedin.' });
    }

    const settings = await getSiteSettings().catch(() => ({}));

    // Technical drawing of every catalogue model recognised in the offer's lines
    let drawingFiles = [];
    try {
      drawingFiles = await collectDrawingAttachments(quote.offer);
    } catch (attachmentError) {
      console.error('Offer drawing attachments error:', attachmentError);
    }

    const extraAttachments = [...drawingFiles, ...datasheetFiles];

    const { number, total } = await sendOfferEmail(quote, quote.offer, settings || {}, pdf, extraAttachments);

    quote.offer.sentAt = new Date();
    quote.offer.sentTo = quote.email;
    quote.offer.sentVia = 'email';
    // A (re)sent proforma restarts the follow-up clock
    quote.offer.reminders = [];

    if (!['quoted', 'closed'].includes(quote.status)) {
      quote.status = 'quoted';
    }

    quote.notes.push({
      text: `Proforma fatura ${number} e-postayla gönderildi (${quote.email}). Toplam: ${total}${extraAttachments.length ? ` (+${extraAttachments.length} teknik çizim/föy eki)` : ''}`,
      author: req.admin?.name || req.admin?.email || '',
    });

    quote.expireAt = quoteExpiry();
    await quote.save();

    // So a follow-up reminder can re-send the exact same files without a browser
    try {
      saveOfferAttachments(quote._id, pdf, datasheetFiles);
    } catch (storeError) {
      console.error('Save offer attachments error:', storeError);
    }

    return res.json({ success: true, data: quote });
  } catch (error) {
    console.error('Send offer error:', error);

    return res.status(500).json({ success: false, message: 'Proforma e-postası gönderilemedi.' });
  }
}

/*
  WhatsApp: the panel sends the same files as for the e-mail (proforma PDF +
  datasheets made in the browser); they are stored, a download link (token)
  is made, the request is marked as quoted and noted. The panel then opens
  the sales rep's own WhatsApp with the prepared message and the link
  (nothing is sent from the server: WhatsApp cannot be sent this way).
  Body (multipart): pdf, datasheets[], phone (customer's WhatsApp number).
*/
export async function shareQuoteOfferWhatsapp(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return notFound(res);
    }

    const pdf = req.files?.pdf?.[0]?.buffer;

    if (!pdf || pdf.subarray(0, 5).toString('latin1') !== '%PDF-') {
      return res.status(400).json({ success: false, message: 'Proforma PDF’i oluşturulamadı.' });
    }

    const datasheetFiles = (req.files?.datasheets || []).map((file) => ({
      filename: file.originalname || 'datasheet.pdf',
      content: file.buffer,
      contentType: 'application/pdf',
    }));

    const quote = await QuoteRequest.findById(req.params.id);

    if (!quote) {
      return notFound(res);
    }

    if (!quote.offer?.lines?.length || !quote.offer.savedAt) {
      return res.status(400).json({ success: false, message: 'Önce proformayı kaydedin.' });
    }

    const { offerNumber, whatsappNumber } = await import('../../client/src/data/offerText.js');
    const phone = cleanString(req.body?.phone || quote.phone).slice(0, 40);
    const digits = whatsappNumber(phone);

    if (!digits) {
      return res.status(400).json({ success: false, message: 'Müşterinin WhatsApp numarasını ülke koduyla girin (ör. +90 532 000 00 00).' });
    }

    saveOfferAttachments(quote._id, pdf, datasheetFiles);

    const { token, hash, expiresAt } = newShareToken();
    const number = offerNumber(quote._id, quote.offer.revision);

    quote.offer.shareTokenHash = hash;
    quote.offer.shareExpiresAt = expiresAt;
    quote.offer.shareTokenHashes = [];
    quote.offer.sentAt = new Date();
    quote.offer.sentTo = `+${digits}`;
    quote.offer.sentVia = 'whatsapp';
    // A (re)sent proforma restarts the follow-up clock
    quote.offer.reminders = [];

    if (!['quoted', 'closed'].includes(quote.status)) {
      quote.status = 'quoted';
    }

    quote.notes.push({
      text: `Proforma fatura ${number} WhatsApp ile gönderildi (+${digits}); indirme bağlantısı ${SHARE_DAYS} gün geçerli${datasheetFiles.length ? ` (+${datasheetFiles.length} teknik föy, ayrıca varsa teknik çizim)` : ''}.`,
      author: req.admin?.name || req.admin?.email || '',
    });

    quote.expireAt = quoteExpiry();
    await quote.save();

    const files = await sharedOfferFiles(quote);

    return res.json({
      success: true,
      data: quote,
      share: { token, expiresAt, phone: digits, files: files.length },
    });
  } catch (error) {
    console.error('WhatsApp offer error:', error);

    return res.status(500).json({ success: false, message: 'WhatsApp gönderimi hazırlanamadı.' });
  }
}

/* PUBLIC: the page behind the WhatsApp link (?format=json: the file list for the panel) */
export async function offerFilesPage(req, res) {
  try {
    const quote = await findSharedQuote(QuoteRequest, req.params.token);
    const files = quote ? await sharedOfferFiles(quote) : null;
    const lang = quote?.offer?.language || 'en';

    res.set('Cache-Control', 'no-store');
    res.set('X-Robots-Tag', 'noindex, nofollow');

    if (req.query.format === 'json') {
      if (!files?.length) return res.status(404).json({ success: false, message: 'Bağlantı geçersiz.' });
      return res.json({ success: true, data: files.map((file, index) => ({ index, filename: file.filename, contentType: file.contentType, size: file.content.length })) });
    }

    const base = `${req.baseUrl}${req.path}`.replace(/\/$/, '');
    const html = await sharePageHtml({ quote, files: files?.length ? files : null, base, lang });

    return res.status(files?.length ? 200 : 404).type('html').send(html);
  } catch (error) {
    console.error('Offer files page error:', error);

    return res.status(500).type('text').send('Error');
  }
}

/* PUBLIC: one file of the WhatsApp link */
export async function offerFileDownload(req, res) {
  try {
    const quote = await findSharedQuote(QuoteRequest, req.params.token);
    const files = quote ? await sharedOfferFiles(quote) : [];
    const file = files[Number(req.params.index)];

    if (!/^\d{1,2}$/.test(req.params.index) || !file) {
      return res.status(404).type('text').send('Not found');
    }

    res.set('Cache-Control', 'no-store');
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.set('Content-Type', file.contentType || 'application/octet-stream');
    res.set('Content-Disposition', attachmentHeader(file.filename));

    return res.send(file.content);
  } catch (error) {
    console.error('Offer file download error:', error);

    return res.status(500).type('text').send('Error');
  }
}

/*
  Manual "hatırlatma" from the panel: re-sends the proforma's last saved
  files (the proforma PDF + any datasheets, regenerated by the browser the
  same way as sendQuoteOffer) with a short follow-up note instead of the
  full offer. Can be sent any number of times, any time, as long as the
  quote is still open; see services/quoteReminders.js for the single
  automatic one.
*/
export async function remindQuoteOffer(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return notFound(res);
    }

    const quote = await QuoteRequest.findById(req.params.id);

    if (!quote) {
      return notFound(res);
    }

    if (!quote.offer?.sentAt) {
      return res.status(400).json({ success: false, message: 'Bu teklif için önce proforma gönderilmelidir.' });
    }

    if (quote.outcome) {
      return res.status(400).json({ success: false, message: 'Sonuçlandırılmış bir teklif için hatırlatma gönderilemez.' });
    }

    if (!isMailConfigured()) {
      return res.status(400).json({ success: false, message: 'E-posta (SMTP) ayarlı değil.' });
    }

    if (!quote.email) {
      return res.status(400).json({ success: false, message: 'Bu talepte müşterinin e-posta adresi yok; hatırlatmayı WhatsApp’tan gönderin.' });
    }

    const pdf = req.files?.pdf?.[0]?.buffer;

    if (!pdf || pdf.subarray(0, 5).toString('latin1') !== '%PDF-') {
      return res.status(400).json({ success: false, message: 'Proforma PDF’i oluşturulamadı.' });
    }

    const datasheetFiles = (req.files?.datasheets || []).map((file) => ({
      filename: file.originalname || 'teknik-foy.pdf',
      content: file.buffer,
      contentType: 'application/pdf',
    }));

    const settings = await getSiteSettings().catch(() => ({}));
    const previousCount = quote.offer.reminders?.length || 0;

    await sendReminderEmail(quote, quote.offer, settings || {}, { pdf, datasheets: datasheetFiles }, previousCount);

    quote.offer.reminders.push({ sentAt: new Date(), kind: 'manual', by: req.admin?.name || req.admin?.email || '', via: 'email', to: quote.email });
    quote.notes.push({
      text: `Teklif hatırlatması e-postayla gönderildi (${quote.email})${previousCount ? ` (${previousCount + 1}. hatırlatma)` : ''}.`,
      author: req.admin?.name || req.admin?.email || '',
    });
    quote.expireAt = quoteExpiry();
    await quote.save();

    try {
      saveOfferAttachments(quote._id, pdf, datasheetFiles);
    } catch (storeError) {
      console.error('Save offer attachments error:', storeError);
    }

    return res.json({ success: true, data: quote });
  } catch (error) {
    console.error('Remind quote offer error:', error);

    return res.status(500).json({ success: false, message: 'Hatırlatma e-postası gönderilemedi.' });
  }
}


/*
  WhatsApp reminder: like remindQuoteOffer, but nothing is sent from the server.
  The files (proforma + datasheets made in the browser) are stored again, a new
  download link is made (the earlier one keeps working until the new end date)
  and the reminder is recorded; the panel then opens the sales rep's own
  WhatsApp with the follow-up message (whatsappReminderMessage) and the link.
  Body (multipart): pdf, datasheets[], phone (customer's WhatsApp number).
*/
export async function remindQuoteOfferWhatsapp(req, res) {
  try {
    if (!isValidId(req.params.id)) {
      return notFound(res);
    }

    const quote = await QuoteRequest.findById(req.params.id);

    if (!quote) {
      return notFound(res);
    }

    if (!quote.offer?.sentAt) {
      return res.status(400).json({ success: false, message: 'Bu teklif için önce proforma gönderilmelidir.' });
    }

    if (quote.outcome) {
      return res.status(400).json({ success: false, message: 'Sonuçlandırılmış bir teklif için hatırlatma gönderilemez.' });
    }

    const pdf = req.files?.pdf?.[0]?.buffer;

    if (!pdf || pdf.subarray(0, 5).toString('latin1') !== '%PDF-') {
      return res.status(400).json({ success: false, message: 'Proforma PDF’i oluşturulamadı.' });
    }

    const { whatsappNumber } = await import('../../client/src/data/offerText.js');
    const digits = whatsappNumber(cleanString(req.body?.phone || quote.phone).slice(0, 40));

    if (!digits) {
      return res.status(400).json({ success: false, message: 'Müşterinin WhatsApp numarasını ülke koduyla girin (ör. +90 532 000 00 00).' });
    }

    const datasheetFiles = (req.files?.datasheets || []).map((file) => ({
      filename: file.originalname || 'datasheet.pdf',
      content: file.buffer,
      contentType: 'application/pdf',
    }));

    saveOfferAttachments(quote._id, pdf, datasheetFiles);

    const { token, hash, expiresAt } = newShareToken();
    const previousCount = quote.offer.reminders?.length || 0;

    // The link sent before keeps working, until the new end date
    if (quote.offer.shareTokenHash) {
      quote.offer.shareTokenHashes = [...(quote.offer.shareTokenHashes || []), quote.offer.shareTokenHash].slice(-20);
    }
    quote.offer.shareTokenHash = hash;
    quote.offer.shareExpiresAt = expiresAt;
    quote.offer.reminders.push({ sentAt: new Date(), kind: 'manual', by: req.admin?.name || req.admin?.email || '', via: 'whatsapp', to: `+${digits}` });
    quote.notes.push({
      text: `Teklif hatırlatması WhatsApp ile gönderildi (+${digits})${previousCount ? ` (${previousCount + 1}. hatırlatma)` : ''}; indirme bağlantısı ${SHARE_DAYS} gün geçerli.`,
      author: req.admin?.name || req.admin?.email || '',
    });
    quote.expireAt = quoteExpiry();
    await quote.save();

    const files = await sharedOfferFiles(quote);

    return res.json({
      success: true,
      data: quote,
      share: { token, expiresAt, phone: digits, files: files.length, previousCount },
    });
  } catch (error) {
    console.error('WhatsApp reminder error:', error);

    return res.status(500).json({ success: false, message: 'WhatsApp hatırlatması hazırlanamadı.' });
  }
}


export async function getQuoteStats(
  req,
  res
) {
  try {
    const [
      results,
      unread,
      total,
      due,
    ] = await Promise.all([
      QuoteRequest.aggregate([
        {
          $group: {
            _id: '$status',
            count: {
              $sum: 1,
            },
          },
        },
      ]),

      QuoteRequest.countDocuments({
        isRead: false,
      }),

      QuoteRequest.countDocuments(),

      QuoteRequest.countDocuments(dueFilter()),
    ]);

    const stats = {
      total,
      unread,
      due,
    };

    QUOTE_STATUSES.forEach((status) => {
      stats[status] = 0;
    });

    results.forEach((item) => {
      if (QUOTE_STATUSES.includes(item._id)) {
        stats[item._id] = item.count;
      }
    });

    return res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error(
      'Get quote stats error:',
      error
    );

    return res.status(500).json({
      success: false,
      message:
        'Statistics could not be loaded.',
    });
  }
}

export async function getUnreadQuoteCount(req, res) {
  try {
    const unread = await QuoteRequest.countDocuments({
      isRead: false,
    });

    return res.json({
      success: true,
      data: {
        unread,
      },
    });
  } catch (error) {
    console.error(
      'Unread count error:',
      error
    );

    return res.status(500).json({
      success: false,
      message: 'Unread count could not be loaded.',
    });
  }
}


/* Sends a quote e-mail again (after an SMTP failure); returns the new delivery status */
export async function resendQuoteMail(req, res) {
  try {
    const kind = ['confirmation', 'lost'].includes(req.body?.kind) ? req.body.kind : 'notification';

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Quote request not found.' });
    }

    const quote = await QuoteRequest.findById(req.params.id);
    if (!quote) return res.status(404).json({ success: false, message: 'Quote request not found.' });

    if (kind === 'lost' && quote.outcome !== 'lost') {
      return res.status(400).json({ success: false, message: 'Talep kaybedildi olarak işaretli değil.' });
    }

    if (!isMailConfigured()) {
      return res.status(400).json({ success: false, message: 'SMTP ayarlı değil; e-posta gönderilemez.' });
    }

    const entry = await trackQuoteMail(quote._id, kind, async () => {
      if (kind === 'notification') return sendQuoteNotification(quote);
      if (kind === 'lost') return sendLostQuoteNotification(quote);
      const settings = await getSiteSettings().catch(() => ({}));
      return sendQuoteConfirmation(quote, settings || {});
    });

    const fresh = await QuoteRequest.findById(quote._id).select('mail').lean();

    return res.status(entry.status === 'failed' ? 502 : 200).json({
      success: entry.status !== 'failed',
      message: entry.status === 'sent' ? 'E-posta gönderildi.' : entry.error,
      data: fresh?.mail || {},
    });
  } catch (error) {
    console.error('Resend quote mail error:', error);
    return res.status(500).json({ success: false, message: 'E-posta gönderilemedi.' });
  }
}
