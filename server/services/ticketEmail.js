import { emailLogo, sendMail } from './mailer.js';

/*
  E-mails of the support ticket module (server/models/SupportTicket.js):
  team notification on a new ticket, confirmation to the customer with the
  reference number, the customer's copy of a panel reply, and the team's
  notification when the customer adds a message from the public tracking
  page. Same visual language as services/quoteEmail.js (table-based HTML
  with inline styles, dark header band, red accent).
*/

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(date, locale = 'tr-TR') {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Istanbul',
  }).format(date);
}

function siteOrigin() {
  const origin = (process.env.CLIENT_URL || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)[0];

  return origin ? origin.replace(/\/$/, '') : '';
}

function adminUrl(id) {
  const origin = siteOrigin();
  return origin ? `${origin}/admin/support/${id}` : '';
}

/* Public tracking page, with the reference pre-filled (never the e-mail: the visitor types it themselves) */
function trackUrl(reference, lang = 'tr') {
  const origin = siteOrigin();
  const slug = lang === 'tr' ? 'destek' : 'support';
  return origin ? `${origin}/${lang}/${slug}?ref=${encodeURIComponent(reference)}` : '';
}

export const ticketReference = (id) => `DT-${String(id).slice(-6).toUpperCase()}`;

export const CATEGORY_LABELS = {
  return: 'İade Talebi',
  exchange: 'Değişim Talebi',
  technical: 'Teknik Destek / Soru',
  fault: 'Arıza Bildirimi',
  complaint: 'Şikayet',
  product: 'Ürün Sorusu',
  other: 'Diğer',
};

/* ---------- Team notification: a new ticket arrived ---------- */

function emailShell({ eyebrow, reference, title, bodyHtml, actionsHtml, footerHtml, lang = 'tr', dir = 'ltr' }) {
  const align = dir === 'rtl' ? 'right' : 'left';

  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f7f9fa;font-family:Arial,Helvetica,sans-serif;color:#101317;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f9fa;padding:32px 12px;" dir="${dir}">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d5dae0;">

          <tr>
            <td style="background:#101317;border-bottom:4px solid #e4173a;padding:28px 32px;text-align:${align};">
              <div dir="ltr">${emailLogo()}</div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
                <td style="padding-top:22px;">
                  <p style="margin:0;font-size:11px;font-weight:700;color:#e4173a;letter-spacing:0.08em;text-transform:uppercase;">${escapeHtml(eyebrow)}</p>
                </td>
                <td align="${dir === 'rtl' ? 'left' : 'right'}" style="padding-top:22px;font-size:11px;font-weight:700;color:#818b98;letter-spacing:0.08em;text-transform:uppercase;" dir="ltr">${escapeHtml(reference)}</td>
              </tr></table>
              <h1 style="margin:6px 0 0;font-size:22px;line-height:1.35;color:#ffffff;font-weight:600;">${title}</h1>
            </td>
          </tr>

          <tr>
            <td style="padding:26px 32px 4px;text-align:${align};">
              ${bodyHtml}
            </td>
          </tr>

          ${actionsHtml ? `<tr><td style="padding:22px 32px 32px;">${actionsHtml}</td></tr>` : '<tr><td style="padding:0 0 12px;"></td></tr>'}

          ${footerHtml ? `<tr><td style="padding:18px 32px;background:#f7f9fa;border-top:1px solid #e4e8ed;font-size:12px;line-height:1.6;color:#818b98;text-align:${align};">${footerHtml}</td></tr>` : ''}

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function factsHtml(rows, align = 'left') {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e4e8ed;border-radius:12px;border-collapse:separate;margin-top:14px;">
    ${rows
      .map(([label, value, href], index) => {
        const safe = escapeHtml(value);
        const content = href ? `<a href="${escapeHtml(href)}" style="color:#e4173a;text-decoration:none;">${safe}</a>` : safe;
        return `<tr>
          <td style="padding:11px 16px;width:36%;font-size:13px;color:#5c6673;border-top:${index ? '1px solid #e4e8ed' : '0'};vertical-align:top;text-align:${align};">${escapeHtml(label)}</td>
          <td style="padding:11px 16px;font-size:14px;color:#101317;font-weight:600;border-top:${index ? '1px solid #e4e8ed' : '0'};vertical-align:top;text-align:${align};">${content}</td>
        </tr>`;
      })
      .join('')}
  </table>`;
}

function buttonHtml(label, href, primary = true) {
  return `<table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="${primary ? 'background:#e4173a;' : 'border:1px solid #d5dae0;'}border-radius:10px;">
      <a href="${escapeHtml(href)}" style="display:inline-block;padding:13px 22px;font-size:13px;font-weight:700;color:${primary ? '#ffffff' : '#101317'};text-decoration:none;">${escapeHtml(label)}</a>
    </td>
  </tr></table>`;
}

export const DEFAULT_SUPPORT_EMAIL = 'info@rmaplastik.com';
export const supportNotifyAddress = () => String(process.env.SUPPORT_NOTIFY_TO || '').trim() || DEFAULT_SUPPORT_EMAIL;

/* info@ stays visibly Cc'd on every ticket e-mail, unless it is already among the given addresses */
function infoCc(addresses) {
  const already = String(addresses || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return already.includes(DEFAULT_SUPPORT_EMAIL.toLowerCase()) ? undefined : DEFAULT_SUPPORT_EMAIL;
}

export function buildTicketEmail(ticket) {
  const createdAt = formatDate(ticket.createdAt || new Date());
  const reference = ticketReference(ticket._id);
  const link = adminUrl(ticket._id);
  const category = CATEGORY_LABELS[ticket.category] || ticket.category;

  const rows = [
    ['Kategori', category],
    ['Konu', ticket.subject],
    ['Ad Soyad', ticket.name],
    ['Firma', ticket.company],
    ['E-posta', ticket.email, `mailto:${ticket.email}`],
    ['Telefon', ticket.phone, ticket.phone ? `tel:${ticket.phone.replace(/[^\d+]/g, '')}` : ''],
    ['Ürün', ticket.product],
    ['Sipariş / Fatura No', ticket.orderRef],
    ['Ekli Dosyalar', (ticket.files || []).length ? `${ticket.files.length} dosya (panelden indirilebilir)` : ''],
  ].filter(([, value]) => value !== '' && value !== null && value !== undefined);

  const subject = `Yeni destek talebi (${category}): ${ticket.subject}`;

  const bodyHtml = `
    <p style="margin:0;font-size:15px;line-height:1.7;color:#101317;">
      <strong>${escapeHtml(ticket.name)}</strong>${ticket.company ? ` (${escapeHtml(ticket.company)})` : ''} web sitesinden bir destek talebi gönderdi.
    </p>
    <p style="margin:6px 0 0;font-size:13px;color:#5c6673;">${createdAt}</p>
    ${factsHtml(rows)}
    <div style="margin-top:16px;padding:16px 18px;background:#f7f9fa;border-radius:12px;border-left:3px solid #e4173a;font-size:14px;line-height:1.65;color:#101317;">${escapeHtml(ticket.message).replace(/\r?\n/g, '<br>')}</div>
  `;

  const actionsHtml = `<table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td>${buttonHtml('Müşteriye yanıt ver', `mailto:${ticket.email}?subject=${encodeURIComponent(`RMA Plastik destek talebiniz (${reference})`)}`)}</td>
    ${link ? `<td style="width:10px;"></td><td>${buttonHtml('Yönetim panelinde aç', link, false)}</td>` : ''}
  </tr></table>`;

  const html = emailShell({
    eyebrow: 'Yeni Destek Talebi',
    reference,
    title: escapeHtml(category),
    bodyHtml,
    actionsHtml,
    footerHtml: `Bu e-posta web sitesindeki destek formundan otomatik olarak gönderilmiştir. Yanıtla dediğinizde e-posta doğrudan müşteriye (${escapeHtml(ticket.email)}) gider.`,
  });

  const text = [
    `YENİ DESTEK TALEBİ – ${reference}`,
    createdAt,
    '',
    ...rows.map(([label, value]) => `${label}: ${value}`),
    '',
    'Mesaj:',
    ticket.message,
    '',
    link ? `Yönetim paneli: ${link}` : '',
  ].filter((line, index, all) => line !== '' || all[index - 1] !== '').join('\n');

  return { subject, html, text };
}

export async function sendTicketNotification(ticket) {
  const to = supportNotifyAddress();
  const { subject, html, text } = buildTicketEmail(ticket);

  return sendMail({
    to,
    cc: infoCc(to),
    // Reply-To stays on our own domain (see services/quoteEmail.js for why);
    // the "Müşteriye yanıt ver" button covers replying to the customer.
    replyTo: to,
    subject,
    html,
    text,
  });
}

/* ---------- Confirmation sent to the customer (tr / en / ar) ---------- */

const DEFAULT_CONTACT = {
  phoneDisplay: '+90 (324) 676 4500',
  phone: '+903246764500',
  email: 'info@rmaplastik.com',
};

const CONFIRM_TEXT = {
  tr: {
    locale: 'tr-TR',
    subject: (ref) => `Destek talebiniz alındı – ${ref}`,
    eyebrow: 'Talebiniz Alındı',
    title: (name) => `Sayın ${name},`,
    intro: 'RMA Plastik’e ilettiğiniz destek talebi ekibimize ulaştı. Talebinizi inceleyip en kısa sürede sizinle iletişime geçeceğiz.',
    reference: 'Referans Numaranız',
    referenceHint: 'Bizimle iletişime geçtiğinizde, ya da talebinizin durumunu sorgularken bu numarayı kullanın.',
    subjectLabel: 'Konu',
    categoryLabel: 'Talep Türü',
    dateLabel: 'Talep Tarihi',
    track: 'Talebimi Sorgula',
    reply: 'Eklemek istediğiniz bilgi veya fotoğraf varsa bu e-postayı yanıtlayabilir, ya da aşağıdaki bağlantıdan talebinize yeni bir mesaj ekleyebilirsiniz.',
    contact: 'Bize Ulaşın',
    footer: (site) => `Bu e-posta${site ? ` ${site} adresindeki` : ''} destek formunu doldurduğunuz için gönderilmiştir. Bu talebi siz göndermediyseniz e-postayı dikkate almayın.`,
  },
  en: {
    locale: 'en-GB',
    subject: (ref) => `We have received your support request – ${ref}`,
    eyebrow: 'Request Received',
    title: (name) => `Dear ${name},`,
    intro: 'Thank you for contacting RMA Plastik. Your support request has reached our team. We will review it and get back to you as soon as possible.',
    reference: 'Your reference number',
    referenceHint: 'Please use this number whenever you contact us, or to check your request’s status.',
    subjectLabel: 'Subject',
    categoryLabel: 'Request type',
    dateLabel: 'Request date',
    track: 'Track my request',
    reply: 'If you would like to add details or photos, simply reply to this email, or add a new message to your request via the link below.',
    contact: 'Contact Us',
    footer: (site) => `You are receiving this email because you submitted the support form${site ? ` on ${site}` : ''}. If you did not send this request, please ignore this email.`,
  },
  ar: {
    locale: 'ar',
    dir: 'rtl',
    subject: (ref) => `تم استلام طلب الدعم الخاص بكم – ${ref}`,
    eyebrow: 'تم استلام طلبكم',
    title: (name) => `السيد/السيدة ${name}،`,
    intro: 'نشكركم على تواصلكم مع RMA Plastik. وصل طلب الدعم الخاص بكم إلى فريقنا، وسنقوم بدراسته والتواصل معكم في أقرب وقت ممكن.',
    reference: 'رقمكم المرجعي',
    referenceHint: 'يرجى استخدام هذا الرقم عند التواصل معنا، أو عند الاستعلام عن حالة طلبكم.',
    subjectLabel: 'الموضوع',
    categoryLabel: 'نوع الطلب',
    dateLabel: 'تاريخ الطلب',
    track: 'تتبع طلبي',
    reply: 'إذا رغبتم في إضافة تفاصيل أو صور، يمكنكم الرد على هذا البريد، أو إضافة رسالة جديدة إلى طلبكم عبر الرابط أدناه.',
    contact: 'تواصلوا معنا',
    footer: (site) => `تم إرسال هذا البريد لأنكم قمتم بتعبئة نموذج الدعم${site ? ` على ${site}` : ''}. إذا لم تقوموا بإرسال هذا الطلب، يرجى تجاهل هذه الرسالة.`,
  },
};

const CATEGORY_LABELS_I18N = {
  tr: CATEGORY_LABELS,
  en: {
    return: 'Return Request', exchange: 'Exchange Request', technical: 'Technical Support / Question', fault: 'Fault Report', complaint: 'Complaint', product: 'Product Question', other: 'Other',
  },
  ar: {
    return: 'طلب إرجاع', exchange: 'طلب استبدال', technical: 'دعم فني / سؤال', fault: 'بلاغ عن عطل', complaint: 'شكوى', product: 'سؤال عن منتج', other: 'أخرى',
  },
};

export function isCustomerConfirmationEnabled() {
  return process.env.SUPPORT_CONFIRM_CUSTOMER !== 'false';
}

export function buildCustomerConfirmation(ticket, contact = {}) {
  const lang = CONFIRM_TEXT[ticket.language] ? ticket.language : 'en';
  const copy = CONFIRM_TEXT[lang];
  const dir = copy.dir || 'ltr';
  const align = dir === 'rtl' ? 'right' : 'left';
  const reference = ticketReference(ticket._id);
  const origin = siteOrigin();
  const site = origin.replace(/^https?:\/\//, '');
  const phoneDisplay = contact.phoneDisplay || DEFAULT_CONTACT.phoneDisplay;
  const phone = (contact.phone || DEFAULT_CONTACT.phone).replace(/[^\d+]/g, '');
  const email = contact.email || DEFAULT_CONTACT.email;
  const name = String(ticket.name || '').slice(0, 80);
  const date = new Intl.DateTimeFormat(copy.locale, { dateStyle: 'long', timeZone: 'Europe/Istanbul' }).format(ticket.createdAt || new Date());
  const track = trackUrl(reference, lang);

  const rows = [
    [copy.categoryLabel, CATEGORY_LABELS_I18N[lang]?.[ticket.category] || ticket.category],
    [copy.subjectLabel, ticket.subject],
    [copy.dateLabel, date],
  ];

  const subject = copy.subject(reference);

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:15px;line-height:1.7;">${escapeHtml(copy.title(name))}</p>
    <p style="margin:0;font-size:15px;line-height:1.7;">${escapeHtml(copy.intro)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fdecef;border-radius:12px;margin-top:20px;"><tr>
      <td style="padding:18px 20px;text-align:${align};">
        <p style="margin:0 0 4px;font-size:12px;font-weight:700;color:#5c6673;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(copy.reference)}</p>
        <p style="margin:0;font-size:26px;font-weight:700;color:#e4173a;letter-spacing:0.04em;" dir="ltr">${reference}</p>
        <p style="margin:6px 0 0;font-size:13px;color:#5c6673;">${escapeHtml(copy.referenceHint)}</p>
      </td>
    </tr></table>
    ${factsHtml(rows, align)}
    <p style="margin:20px 0 0;font-size:14px;line-height:1.65;">${escapeHtml(copy.reply)}</p>
  `;

  const actionsHtml = `<table role="presentation" cellpadding="0" cellspacing="0"><tr>
    ${track ? `<td>${buttonHtml(copy.track, track)}</td><td style="width:10px;"></td>` : ''}
    <td style="padding-top:${track ? '0' : '0'};"></td>
  </tr></table>
  <p style="margin:18px 0 0;font-size:12px;font-weight:700;color:#5c6673;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(copy.contact)}</p>
  <p style="margin:4px 0 0;font-size:14px;line-height:1.9;">
    <a href="tel:${escapeHtml(phone)}" style="color:#e4173a;text-decoration:none;font-weight:700;" dir="ltr">${escapeHtml(phoneDisplay)}</a><br>
    <a href="mailto:${escapeHtml(email)}" style="color:#e4173a;text-decoration:none;font-weight:700;">${escapeHtml(email)}</a>
  </p>`;

  const html = emailShell({
    eyebrow: copy.eyebrow,
    reference,
    title: escapeHtml(ticket.subject).slice(0, 120),
    bodyHtml,
    actionsHtml,
    footerHtml: escapeHtml(copy.footer(site)),
    lang,
    dir,
  });

  const text = [
    copy.title(name),
    '',
    copy.intro,
    '',
    `${copy.reference}: ${reference}`,
    copy.referenceHint,
    '',
    ...rows.map(([label, value]) => `${label}: ${value}`),
    '',
    copy.reply,
    track ? `${copy.track}: ${track}` : '',
    '',
    `${copy.contact}: ${phoneDisplay} · ${email}`,
    '',
    copy.footer(site),
  ].filter((line, index, all) => line !== '' || all[index - 1] !== '').join('\n');

  return { subject, html, text };
}

export async function sendTicketConfirmation(ticket, contact = {}) {
  if (!isCustomerConfirmationEnabled()) return null;

  const { subject, html, text } = buildCustomerConfirmation(ticket, contact);
  const replyTo = contact.email || supportNotifyAddress().split(',')[0].trim() || undefined;

  return sendMail({
    to: { name: String(ticket.name || '').slice(0, 80), address: ticket.email },
    cc: infoCc(ticket.email),
    ...(replyTo ? { replyTo } : {}),
    subject,
    html,
    text,
  });
}

/* ---------- A reply written in the panel, e-mailed to the customer ---------- */

const REPLY_TEXT = {
  tr: {
    locale: 'tr-TR',
    subject: (ref, subject) => `Re: ${subject} – ${ref}`,
    eyebrow: 'Talebinize Yanıt',
    greeting: (name) => `Sayın ${name},`,
    intro: 'Destek talebinizle ilgili ekibimizden bir yanıt var:',
    track: 'Talebimi Sorgula',
    reply: 'Sorularınız için bu e-postayı yanıtlayabilir, ya da aşağıdaki bağlantıdan talebinize yeni bir mesaj ekleyebilirsiniz.',
  },
  en: {
    locale: 'en-GB',
    subject: (ref, subject) => `Re: ${subject} – ${ref}`,
    eyebrow: 'Reply To Your Request',
    greeting: (name) => `Dear ${name},`,
    intro: 'Our team has replied to your support request:',
    track: 'Track my request',
    reply: 'If you have any questions, simply reply to this email, or add a new message to your request via the link below.',
  },
  ar: {
    locale: 'ar',
    dir: 'rtl',
    subject: (ref, subject) => `رد: ${subject} – ${ref}`,
    eyebrow: 'رد على طلبكم',
    greeting: (name) => `السيد/السيدة ${name}،`,
    intro: 'لدى فريقنا رد على طلب الدعم الخاص بكم:',
    track: 'تتبع طلبي',
    reply: 'لأي استفسار، يمكنكم الرد على هذا البريد، أو إضافة رسالة جديدة إلى طلبكم عبر الرابط أدناه.',
  },
};

export function buildReplyEmail(ticket, replyText) {
  const lang = REPLY_TEXT[ticket.language] ? ticket.language : 'en';
  const copy = REPLY_TEXT[lang];
  const dir = copy.dir || 'ltr';
  const align = dir === 'rtl' ? 'right' : 'left';
  const reference = ticketReference(ticket._id);
  const name = String(ticket.name || '').slice(0, 80);
  const track = trackUrl(reference, lang);
  const subject = copy.subject(reference, ticket.subject);

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:15px;line-height:1.7;">${escapeHtml(copy.greeting(name))}</p>
    <p style="margin:0 0 16px;font-size:15px;line-height:1.7;">${escapeHtml(copy.intro)}</p>
    <div style="padding:16px 18px;background:#f7f9fa;border-radius:12px;border-left:3px solid #e4173a;font-size:14px;line-height:1.65;color:#101317;">${escapeHtml(replyText).replace(/\r?\n/g, '<br>')}</div>
    <p style="margin:20px 0 0;font-size:14px;line-height:1.65;">${escapeHtml(copy.reply)}</p>
  `;

  const html = emailShell({
    eyebrow: copy.eyebrow,
    reference,
    title: escapeHtml(ticket.subject).slice(0, 120),
    bodyHtml,
    actionsHtml: track ? buttonHtml(copy.track, track) : '',
    lang,
    dir,
  });

  const text = [
    copy.greeting(name),
    '',
    copy.intro,
    '',
    replyText,
    '',
    copy.reply,
    track ? `${copy.track}: ${track}` : '',
  ].filter((line, index, all) => line !== '' || all[index - 1] !== '').join('\n');

  return { subject, html, text, align };
}

export async function sendTicketReply(ticket, replyText) {
  const { subject, html, text } = buildReplyEmail(ticket, replyText);
  const sales = supportNotifyAddress().split(',').map((item) => item.trim()).filter(Boolean);
  // info@ goes as a visible Cc; any other configured team address stays a silent Bcc
  const otherTeam = sales.filter((address) => address.toLowerCase() !== DEFAULT_SUPPORT_EMAIL.toLowerCase());

  return sendMail({
    to: { name: String(ticket.name || '').slice(0, 80), address: ticket.email },
    cc: DEFAULT_SUPPORT_EMAIL,
    ...(otherTeam.length ? { bcc: otherTeam } : {}),
    replyTo: sales[0] || undefined,
    subject,
    html,
    text,
  });
}

/* ---------- Team notification: the customer added a message from the tracking page ---------- */

export function buildCustomerFollowupEmail(ticket, messageText) {
  const reference = ticketReference(ticket._id);
  const link = adminUrl(ticket._id);
  const subject = `Müşteri yanıtladı: ${ticket.subject} (${reference})`;

  const bodyHtml = `
    <p style="margin:0;font-size:15px;line-height:1.7;color:#101317;">
      <strong>${escapeHtml(ticket.name)}</strong> talebine "Talebimi Sorgula" sayfasından yeni bir mesaj ekledi.
    </p>
    <div style="margin-top:16px;padding:16px 18px;background:#f7f9fa;border-radius:12px;border-left:3px solid #e4173a;font-size:14px;line-height:1.65;color:#101317;">${escapeHtml(messageText).replace(/\r?\n/g, '<br>')}</div>
  `;

  const actionsHtml = `<table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td>${buttonHtml('Müşteriye yanıt ver', `mailto:${ticket.email}?subject=${encodeURIComponent(`Re: ${ticket.subject} (${reference})`)}`)}</td>
    ${link ? `<td style="width:10px;"></td><td>${buttonHtml('Yönetim panelinde aç', link, false)}</td>` : ''}
  </tr></table>`;

  const html = emailShell({
    eyebrow: 'Müşteriden Yeni Mesaj',
    reference,
    title: escapeHtml(ticket.subject).slice(0, 120),
    bodyHtml,
    actionsHtml,
  });

  const text = [
    `MÜŞTERİ YANITLADI – ${reference}`,
    '',
    messageText,
    '',
    link ? `Yönetim paneli: ${link}` : '',
  ].filter((line, index, all) => line !== '' || all[index - 1] !== '').join('\n');

  return { subject, html, text };
}

export async function sendCustomerFollowupNotification(ticket, messageText) {
  const to = supportNotifyAddress();
  const { subject, html, text } = buildCustomerFollowupEmail(ticket, messageText);

  return sendMail({ to, cc: infoCc(to), replyTo: ticket.email || to, subject, html, text });
}
