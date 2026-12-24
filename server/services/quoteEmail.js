import { emailLogo, sendMail } from './mailer.js';
import { projectRows } from '../../client/src/data/projectBrief.js';

/*
  Notification sent to the sales team for every new quote request.
  Table-based HTML with inline styles so it renders the same in
  Gmail, Outlook and mobile mail apps; a plain-text version is included.
*/

const LANGUAGE_NAMES = {
  tr: 'Türkçe',
  en: 'İngilizce',
  ar: 'Arapça',
};

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(date) {
  return new Intl.DateTimeFormat('tr-TR', {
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

  return origin ? `${origin}/admin/quotes/${id}` : '';
}

// Labels of the fixed choices in the quote form (keys are stored)
export const NEED_LABELS = {
  fittings: 'Bağlantı Parçaları',
  color: 'Renk Tercihi',
  installation: 'Montaj',
  shipping: 'Nakliye Dahil',
  urgent: 'Acil Teslim',
};

export const DESIGN_INPUT_LABELS = {
  drawing: 'Teknik Çizim',
  sample: 'Numune',
  idea: 'Sadece Fikir',
};

export const needsText = (needs) => (Array.isArray(needs) ? needs.map((key) => NEED_LABELS[key] || key).join(', ') : '');

function quoteRows(quote) {
  return [
    ['Firma', quote.company],
    ['Yetkili', quote.name],
    ['E-posta', quote.email, `mailto:${quote.email}`],
    ['Telefon', quote.phone, quote.phone ? `tel:${quote.phone.replace(/[^\d+]/g, '')}` : ''],
    ['Ülke', quote.country],
    ['Ürün', quote.product],
    ['Ürün Detayı', quote.productDetails],
    ['Kapasite / Ürün Kodu', quote.capacity],
    ['Adet', quote.quantity ?? ''],
    ['Stoklanacak Ürün', quote.storedProduct],
    ['Özgül Ağırlık / Yoğunluk', quote.density],
    ['Sıcaklık / Maks. Tepkime Sıcaklığı', quote.temperature],
    ['Teslimat Şehri', quote.deliveryCity],
    ['Açık Adres', quote.deliveryAddress],
    // A project brief brings its own rows and the full description
    ...(quote.project
      ? [
          ...projectRows(quote.project),
          ['Ürün Tanımı', quote.project.description],
        ]
      : [['Ürün Tanımı / Ölçüler', quote.customSpec]]),
    ['Müşteride Olan', DESIGN_INPUT_LABELS[quote.designInput] || ''],
    ['Ekli Dosyalar', (quote.files || []).length ? `${quote.files.length} dosya (panelden indirilebilir): ${quote.files.map((file) => file.name).join(', ')}` : ''],
    ['İhtiyaçlar', needsText(quote.needs)],
    ['Uygulama', quote.application],
    ['Site Dili', LANGUAGE_NAMES[quote.language] || ''],
  ].filter(([, value]) => value !== '' && value !== null && value !== undefined);
}

export function buildQuoteEmail(quote) {
  const createdAt = formatDate(quote.createdAt || new Date());
  const reference = quoteReference(quote._id);
  const link = adminUrl(quote._id);
  const rows = quoteRows(quote);

  const isProject = Boolean(quote.project);
  const subject = isProject
    ? `Yeni özel üretim projesi: ${quote.company}${quote.project.title ? ` – ${quote.project.title}` : ''}`
    : `Yeni teklif talebi: ${quote.company}${quote.product ? ` – ${quote.product}` : ''}`;

  const rowsHtml = rows
    .map(([label, value, href], index) => {
      const safe = escapeHtml(value);
      const content = href
        ? `<a href="${escapeHtml(href)}" style="color:#e4173a;text-decoration:none;">${safe}</a>`
        : safe;

      return `
        <tr>
          <td style="padding:12px 16px;width:38%;font-size:13px;color:#5c6673;border-top:${index ? '1px solid #e4e8ed' : '0'};vertical-align:top;">${label}</td>
          <td style="padding:12px 16px;font-size:14px;color:#101317;font-weight:600;border-top:${index ? '1px solid #e4e8ed' : '0'};vertical-align:top;">${content}</td>
        </tr>`;
    })
    .join('');

  const messageHtml = escapeHtml(quote.message).replace(/\r?\n/g, '<br>');

  // Photo of the selected catalogue model (needs CLIENT_URL for an absolute link)
  const imageUrl = quote.productImage && siteOrigin() ? `${siteOrigin()}${quote.productImage}` : '';
  const itemsHtml = (quote.items || []).length
    ? `
          <tr>
            <td style="padding:28px 32px 0;">
              <p style="margin:0 0 14px;font-size:11px;font-weight:700;color:#5c6673;letter-spacing:0.08em;text-transform:uppercase;">Teklif sepeti (${quote.items.length} ürün)</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e4e8ed;border-radius:12px;border-collapse:separate;">
                ${quote.items
                  .map((item, index) => {
                    const src = item.image && siteOrigin() ? `${siteOrigin()}${item.image}` : '';
                    const border = index ? 'border-top:1px solid #e4e8ed;' : '';
                    return `
                <tr>
                  <td style="padding:12px;width:64px;${border}vertical-align:top;">${src ? `<img src="${escapeHtml(src)}" alt="" width="56" style="display:block;width:56px;border-radius:8px;background:#f2f2f2;">` : ''}</td>
                  <td style="padding:12px 12px 12px 0;${border}font-size:13px;color:#101317;vertical-align:top;"><strong style="font-size:14px;">${escapeHtml(item.name)}</strong><br><span style="color:#5c6673;">${escapeHtml(item.details || "")}</span></td>
                  <td align="right" style="padding:12px 16px;${border}font-size:15px;font-weight:700;color:#e4173a;white-space:nowrap;vertical-align:top;">× ${escapeHtml(item.quantity)}</td>
                </tr>`;
                  })
                  .join('')}
              </table>
            </td>
          </tr>`
    : '';

  const imageHtml = imageUrl
    ? `
          <tr>
            <td style="padding:28px 32px 0;">
              <p style="margin:0 0 14px;font-size:11px;font-weight:700;color:#5c6673;letter-spacing:0.08em;text-transform:uppercase;">Seçilen ürün</p>
              <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(quote.product)}" width="180" style="display:block;width:180px;max-width:100%;border-radius:12px;background:#f2f2f2;">
            </td>
          </tr>`
    : '';

  const html = `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f7f9fa;font-family:Arial,Helvetica,sans-serif;color:#101317;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(quote.name)} (${escapeHtml(quote.company)}) web sitesinden teklif talebi gönderdi.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f9fa;padding:32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d5dae0;">

          <tr>
            <td style="background:#101317;border-bottom:4px solid #e4173a;padding:28px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;">${emailLogo()}</td>
                  <td align="right" style="font-size:11px;font-weight:700;color:#818b98;letter-spacing:0.08em;text-transform:uppercase;">${reference}</td>
                </tr>
              </table>
              <p style="margin:22px 0 6px;font-size:11px;font-weight:700;color:#e4173a;letter-spacing:0.08em;text-transform:uppercase;">${isProject ? 'Yeni özel üretim projesi' : 'Yeni teklif talebi'}</p>
              <h1 style="margin:0;font-size:24px;line-height:1.3;color:#ffffff;font-weight:600;">${escapeHtml(quote.company)}</h1>
              <p style="margin:6px 0 0;font-size:13px;color:#afb7c1;">${createdAt}</p>
            </td>
          </tr>

${imageHtml}${itemsHtml}
          <tr>
            <td style="padding:28px 32px 8px;">
              <p style="margin:0 0 14px;font-size:11px;font-weight:700;color:#5c6673;letter-spacing:0.08em;text-transform:uppercase;">Talep bilgileri</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e4e8ed;border-radius:12px;border-collapse:separate;">
                ${rowsHtml}
              </table>
            </td>
          </tr>

${quote.message ? `
          <tr>
            <td style="padding:20px 32px 8px;">
              <p style="margin:0 0 14px;font-size:11px;font-weight:700;color:#5c6673;letter-spacing:0.08em;text-transform:uppercase;">Proje detayları</p>
              <div style="padding:16px 18px;background:#f7f9fa;border-radius:12px;border-left:3px solid #e4173a;font-size:14px;line-height:1.65;color:#101317;">${messageHtml}</div>
            </td>
          </tr>` : ''}

          <tr>
            <td style="padding:24px 32px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:#e4173a;border-radius:10px;">
                    <a href="mailto:${escapeHtml(quote.email)}?subject=${encodeURIComponent(`RMA Plastik teklif talebiniz (${reference})`)}" style="display:inline-block;padding:13px 22px;font-size:13px;font-weight:700;color:#ffffff;text-decoration:none;">Müşteriye yanıt ver</a>
                  </td>
                  ${link ? `<td style="width:10px;"></td>
                  <td style="border:1px solid #d5dae0;border-radius:10px;">
                    <a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;font-size:13px;font-weight:700;color:#101317;text-decoration:none;">Yönetim panelinde aç</a>
                  </td>` : ''}
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:18px 32px;background:#f7f9fa;border-top:1px solid #e4e8ed;font-size:12px;line-height:1.6;color:#818b98;">
              Bu e-posta web sitesindeki teklif formundan otomatik olarak gönderilmiştir. Yanıtla dediğinizde e-posta doğrudan müşteriye (${escapeHtml(quote.email)}) gider.
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `YENİ TEKLİF TALEBİ – ${reference}`,
    createdAt,
    '',
    ...rows.map(([label, value]) => `${label}: ${value}`),
    '',
    ...((quote.items || []).length
      ? ['Teklif sepeti:', ...quote.items.map((item) => `- ${item.name} × ${item.quantity}${item.details ? ` (${item.details})` : ''}`), '']
      : []),
    ...(quote.message ? ['Proje detayları:', quote.message] : []),
    '',
    link ? `Yönetim paneli: ${link}` : '',
    `Yanıtlamak için: ${quote.email}`,
  ]
    .filter((line, index, all) => line !== '' || all[index - 1] !== '')
    .join('\n');

  return { subject, html, text };
}

/* Sales inbox for quote requests: QUOTE_NOTIFY_TO, else info@rmaplastik.com */
export const DEFAULT_SALES_EMAIL = 'info@rmaplastik.com';
export const quoteNotifyAddress = () => String(process.env.QUOTE_NOTIFY_TO || '').trim() || DEFAULT_SALES_EMAIL;

export async function sendQuoteNotification(quote) {
  const to = quoteNotifyAddress();

  const { subject, html, text } = buildQuoteEmail(quote);

  return sendMail({
    to,
    // Reply-To stays on our own domain: a Reply-To on the customer's domain
    // (different from the From domain) gets this notification silently
    // dropped by some providers' anti-spoofing filters before it reaches
    // the inbox. The "Müşteriye yanıt ver" button covers replying to them.
    replyTo: to,
    subject,
    html,
    text,
  });
}

/* ---------- Lost notification, sent to the managers who can re-contact the customer ---------- */

/* Mirrors LOSS_REASONS in client/src/components/admin/quoteStatus.js */
const LOSS_REASON_LABELS = {
  price: 'Fiyat',
  leadTime: 'Teslim Süresi',
  competitor: 'Rakibi Tercih Etti',
  noResponse: 'Yanıt Vermedi',
  specs: 'Ürün / Teknik Uymadı',
  postponed: 'Proje Ertelendi',
  cancelled: 'Proje İptal Edildi',
  other: 'Diğer',
};

export const DEFAULT_LOST_NOTIFY = 'mustafayildiz@rmaplastik.com,emreayranci007@gmail.com,info@rmaplastik.com';
export const lostNotifyAddresses = () => String(process.env.LOST_QUOTE_NOTIFY_TO || '').trim() || DEFAULT_LOST_NOTIFY;

export async function buildLostQuoteEmail(quote) {
  const { formatMoney, offerTotals } = await import('../../client/src/data/offerText.js');
  const reference = quoteReference(quote._id);
  const link = adminUrl(quote._id);
  const reasonLabel = LOSS_REASON_LABELS[quote.lossReason] || '';
  const offer = quote.offer;
  const offerTotal = offer?.lines?.length ? offerTotals(offer).total : null;

  const rows = [
    ['Firma', quote.company],
    ['Yetkili', quote.name],
    ['E-posta', quote.email, quote.email ? `mailto:${quote.email}` : ''],
    ['Telefon', quote.phone, quote.phone ? `tel:${quote.phone.replace(/[^\d+]/g, '')}` : ''],
    ['Ürün', quote.product],
    ['Sorumlu', quote.assignee],
    ...(offerTotal !== null ? [['Verdiğimiz Fiyat', formatMoney(offerTotal, offer.currency, 'tr')]] : []),
    ['Kayıp Nedeni', reasonLabel],
    ...(quote.lossReason === 'price' && quote.lossDesiredPrice
      ? [['Müşterinin İstediği Fiyat', formatMoney(quote.lossDesiredPrice, quote.lossDesiredCurrency, 'tr')]]
      : []),
    ['Açıklama', quote.outcomeNote],
  ].filter(([, value]) => value !== '' && value !== null && value !== undefined);

  const subject = `Teklif kaybedildi: ${quote.company}${reasonLabel ? ` – ${reasonLabel}` : ''} (${reference})`;

  const rowsHtml = rows
    .map(([label, value, href], index) => {
      const safe = escapeHtml(value);
      const content = href
        ? `<a href="${escapeHtml(href)}" style="color:#e4173a;text-decoration:none;">${safe}</a>`
        : safe;

      return `
        <tr>
          <td style="padding:12px 16px;width:40%;font-size:13px;color:#5c6673;border-top:${index ? '1px solid #e4e8ed' : '0'};vertical-align:top;">${label}</td>
          <td style="padding:12px 16px;font-size:14px;color:#101317;font-weight:600;border-top:${index ? '1px solid #e4e8ed' : '0'};vertical-align:top;">${content}</td>
        </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f7f9fa;font-family:Arial,Helvetica,sans-serif;color:#101317;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(quote.company)} ile olan teklif kaybedildi olarak işaretlendi; müşteriyle tekrar irtibata geçebilirsiniz.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f9fa;padding:32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d5dae0;">

          <tr>
            <td style="background:#101317;border-bottom:4px solid #e4173a;padding:28px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;">${emailLogo()}</td>
                  <td align="right" style="font-size:11px;font-weight:700;color:#818b98;letter-spacing:0.08em;text-transform:uppercase;">${reference}</td>
                </tr>
              </table>
              <p style="margin:22px 0 6px;font-size:11px;font-weight:700;color:#e4173a;letter-spacing:0.08em;text-transform:uppercase;">Teklif Kaybedildi</p>
              <h1 style="margin:0;font-size:24px;line-height:1.3;color:#ffffff;font-weight:600;">${escapeHtml(quote.company)}</h1>
            </td>
          </tr>

          <tr>
            <td style="padding:28px 32px 8px;">
              <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#101317;">Bu talep "Kaybedildi" olarak işaretlendi. Yönetici olarak müşteriyle tekrar irtibata geçebilirsiniz.</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e4e8ed;border-radius:12px;border-collapse:separate;">
                ${rowsHtml}
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 32px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  ${quote.email ? `<td style="background:#e4173a;border-radius:10px;">
                    <a href="mailto:${escapeHtml(quote.email)}" style="display:inline-block;padding:13px 22px;font-size:13px;font-weight:700;color:#ffffff;text-decoration:none;">Müşteriyle iletişime geç</a>
                  </td>` : ''}
                  ${link ? `<td style="width:10px;"></td>
                  <td style="border:1px solid #d5dae0;border-radius:10px;">
                    <a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;font-size:13px;font-weight:700;color:#101317;text-decoration:none;">Yönetim panelinde aç</a>
                  </td>` : ''}
                </tr>
              </table>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `TEKLİF KAYBEDİLDİ – ${reference}`,
    '',
    ...rows.map(([label, value]) => `${label}: ${value}`),
    '',
    link ? `Yönetim paneli: ${link}` : '',
  ]
    .filter((line, index, all) => line !== '' || all[index - 1] !== '')
    .join('\n');

  return { subject, html, text };
}

export async function sendLostQuoteNotification(quote) {
  const to = lostNotifyAddresses();
  const { subject, html, text } = await buildLostQuoteEmail(quote);

  return sendMail({ to, subject, html, text });
}

/* ---------- Confirmation sent to the customer (tr / en / ar) ---------- */

export const quoteReference = (id) => `RMA-${String(id).slice(-6).toUpperCase()}`;

// Shown when the admin has not saved contact details (same as client/src/data/company.js)
const DEFAULT_CONTACT = {
  phoneDisplay: '+90 (324) 676 4500',
  phone: '+903246764500',
  email: 'info@rmaplastik.com',
};

const CONFIRM_TEXT = {
  tr: {
    locale: 'tr-TR',
    subject: (ref) => `Teklif talebiniz alındı – ${ref}`,
    preheader: 'Talebiniz satış ekibimize ulaştı.',
    eyebrow: 'Talebiniz Alındı',
    greeting: (name) => `Sayın ${name},`,
    intro: 'RMA Plastik’e gösterdiğiniz ilgi için teşekkür ederiz. Teklif talebiniz satış ekibimize ulaştı. Talebinizi inceleyip en kısa sürede sizinle iletişime geçeceğiz.',
    reference: 'Referans Numaranız',
    referenceHint: 'Bizimle iletişime geçtiğinizde bu numarayı belirtmeniz yeterli.',
    summary: 'Talep Özeti',
    company: 'Firma',
    country: 'Ülke',
    product: 'Ürün / konu',
    quantity: 'Adet',
    capacity: 'Kapasite / Ürün Kodu',
    date: 'Talep Tarihi',
    general: 'Genel Talep',
    project: 'Özel Üretim Projesi',
    files: 'Ekli Dosyalar',
    reply: 'Eklemek istediğiniz bilgi, çizim veya ölçü varsa bu e-postayı yanıtlayabilirsiniz.',
    contact: 'Bize Ulaşın',
    footer: (site) => `Bu e-posta${site ? ` ${site} adresindeki` : ''} teklif formunu doldurduğunuz için gönderilmiştir. Bu talebi siz göndermediyseniz e-postayı dikkate almayın.`,
    privacy: 'Kişisel verilerinizin işlenmesi hakkında bilgi: KVKK Aydınlatma Metni',
  },
  en: {
    locale: 'en-GB',
    subject: (ref) => `We have received your quote request – ${ref}`,
    preheader: 'Your request has reached our sales team.',
    eyebrow: 'Request Received',
    greeting: (name) => `Dear ${name},`,
    intro: 'Thank you for your interest in RMA Plastik. Your quote request has reached our sales team. We will review it and get back to you as soon as possible.',
    reference: 'Your reference number',
    referenceHint: 'Please quote this number whenever you contact us.',
    summary: 'Request Summary',
    company: 'Company',
    country: 'Country',
    product: 'Product / subject',
    quantity: 'Quantity',
    capacity: 'Capacity / Product Code',
    date: 'Request Date',
    general: 'General Enquiry',
    project: 'Custom Manufacturing Project',
    files: 'Attached Files',
    reply: 'If you would like to add details, drawings or dimensions, simply reply to this email.',
    contact: 'Contact Us',
    footer: (site) => `You are receiving this email because you submitted the quote form${site ? ` on ${site}` : ''}. If you did not send this request, please ignore this email.`,
    privacy: 'How we process your personal data: Privacy Notice (KVKK)',
  },
  ar: {
    locale: 'ar',
    dir: 'rtl',
    subject: (ref) => `تم استلام طلب عرض السعر – ${ref}`,
    preheader: 'وصل طلبك إلى فريق المبيعات لدينا.',
    eyebrow: 'تم استلام طلبك',
    greeting: (name) => `السيد/السيدة ${name}،`,
    intro: 'نشكركم على اهتمامكم بـ RMA Plastik. وصل طلب عرض السعر الخاص بكم إلى فريق المبيعات لدينا، وسنقوم بدراسته والتواصل معكم في أقرب وقت ممكن.',
    reference: 'رقمكم المرجعي',
    referenceHint: 'يرجى ذكر هذا الرقم عند التواصل معنا.',
    summary: 'ملخص الطلب',
    company: 'الشركة',
    country: 'الدولة',
    product: 'المنتج / الموضوع',
    quantity: 'الكمية',
    capacity: 'السعة / رمز المنتج',
    date: 'تاريخ الطلب',
    general: 'طلب عام',
    project: 'مشروع تصنيع حسب الطلب',
    files: 'الملفات المرفقة',
    reply: 'إذا رغبتم في إضافة معلومات أو رسومات أو مقاسات، يمكنكم الرد على هذا البريد الإلكتروني.',
    contact: 'تواصلوا معنا',
    footer: (site) => `تم إرسال هذا البريد لأنكم قمتم بتعبئة نموذج طلب عرض السعر${site ? ` على ${site}` : ''}. إذا لم تقوموا بإرسال هذا الطلب، يرجى تجاهل هذه الرسالة.`,
    privacy: 'معلومات عن معالجة بياناتكم الشخصية: نص الإفصاح (KVKK)',
  },
};

export function isCustomerConfirmationEnabled() {
  return process.env.QUOTE_CONFIRM_CUSTOMER !== 'false';
}

export function buildCustomerConfirmation(quote, contact = {}) {
  const lang = CONFIRM_TEXT[quote.language] ? quote.language : 'en';
  const copy = CONFIRM_TEXT[lang];
  const dir = copy.dir || 'ltr';
  const align = dir === 'rtl' ? 'right' : 'left';
  const reference = quoteReference(quote._id);
  const origin = siteOrigin();
  const site = origin.replace(/^https?:\/\//, '');
  // KVKK technical note E: the notice is linked from every confirmation e-mail
  // The page is /tr/kvkk in Turkish, /en|ar/privacy-policy otherwise (client/src/i18n/routeSlugs.js)
  const privacyUrl = `${origin || 'https://www.rmaplastik.com'}/${lang}/${lang === 'tr' ? 'kvkk' : 'privacy-policy'}#teklif-formu`;
  const phoneDisplay = contact.phoneDisplay || DEFAULT_CONTACT.phoneDisplay;
  const phone = (contact.phone || DEFAULT_CONTACT.phone).replace(/[^\d+]/g, '');
  const email = contact.email || DEFAULT_CONTACT.email;

  // The customer's free-text message is not echoed back (the form must not become a way to mail arbitrary text)
  const name = String(quote.name || '').slice(0, 80);
  const items = (quote.items || []).slice(0, 30);
  const date = new Intl.DateTimeFormat(copy.locale, { dateStyle: 'long', timeZone: 'Europe/Istanbul' }).format(quote.createdAt || new Date());

  const rows = [
    [copy.company, quote.company],
    // Countries are stored with their Turkish name
    [copy.country, lang === 'tr' ? quote.country : ''],
    ...(items.length ? [] : [
      // Project title and file names are the visitor's own text: only the kind and the count are sent
      [copy.product, quote.project ? copy.project : quote.product || copy.general],
      [copy.files, (quote.files || []).length || ''],
      [copy.capacity, quote.capacity],
      [copy.quantity, quote.quantity ?? ''],
    ]),
    [copy.date, date],
  ].filter(([, value]) => value !== '' && value !== null && value !== undefined);

  const cell = `padding:11px 16px;font-size:14px;vertical-align:top;text-align:${align};`;

  const rowsHtml = rows
    .map(([label, value], index) => `
                <tr>
                  <td style="${cell}width:40%;color:#5c6673;font-size:13px;border-top:${index ? '1px solid #e4e8ed' : '0'};">${escapeHtml(label)}</td>
                  <td style="${cell}color:#101317;font-weight:600;border-top:${index ? '1px solid #e4e8ed' : '0'};">${escapeHtml(value)}</td>
                </tr>`)
    .join('');

  const itemsHtml = items.length
    ? `
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:14px;border:1px solid #e4e8ed;border-radius:12px;border-collapse:separate;">
                ${items
                  .map((item, index) => {
                    const src = item.image && origin ? `${origin}${item.image}` : '';
                    const border = index ? 'border-top:1px solid #e4e8ed;' : '';
                    return `
                <tr>
                  <td style="padding:10px 12px;width:52px;${border}vertical-align:top;">${src ? `<img src="${escapeHtml(src)}" alt="" width="44" style="display:block;width:44px;border-radius:8px;background:#f2f2f2;">` : ''}</td>
                  <td style="padding:10px 4px;${border}font-size:14px;font-weight:600;color:#101317;vertical-align:middle;text-align:${align};">${escapeHtml(item.name)}</td>
                  <td style="padding:10px 16px;${border}font-size:14px;font-weight:700;color:#e4173a;white-space:nowrap;vertical-align:middle;text-align:${dir === 'rtl' ? 'left' : 'right'};"><span dir="ltr" style="unicode-bidi:isolate;">× ${escapeHtml(item.quantity || 1)}</span></td>
                </tr>`;
                  })
                  .join('')}
              </table>`
    : '';

  const subject = copy.subject(reference);

  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f7f9fa;font-family:Arial,Helvetica,sans-serif;color:#101317;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(copy.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f9fa;padding:32px 12px;" dir="${dir}">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d5dae0;">

          <tr>
            <td style="background:#101317;border-bottom:4px solid #e4173a;padding:28px 32px;text-align:${align};">
              <div dir="ltr" style="text-align:${align};">${emailLogo()}</div>
              <p style="margin:22px 0 6px;font-size:12px;font-weight:700;color:#ff4560;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(copy.eyebrow)}</p>
              <h1 style="margin:0;font-size:22px;line-height:1.35;color:#ffffff;font-weight:600;">${escapeHtml(copy.greeting(name))}</h1>
            </td>
          </tr>

          <tr>
            <td style="padding:26px 32px 4px;text-align:${align};">
              <p style="margin:0;font-size:15px;line-height:1.7;color:#101317;">${escapeHtml(copy.intro)}</p>
            </td>
          </tr>

          <tr>
            <td style="padding:22px 32px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fdecef;border-radius:12px;">
                <tr>
                  <td style="padding:18px 20px;text-align:${align};">
                    <p style="margin:0 0 4px;font-size:12px;font-weight:700;color:#5c6673;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(copy.reference)}</p>
                    <p style="margin:0;font-size:26px;font-weight:700;color:#e4173a;letter-spacing:0.04em;" dir="ltr">${reference}</p>
                    <p style="margin:6px 0 0;font-size:13px;color:#5c6673;">${escapeHtml(copy.referenceHint)}</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:26px 32px 4px;text-align:${align};">
              <p style="margin:0 0 12px;font-size:12px;font-weight:700;color:#5c6673;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(copy.summary)}</p>
              ${itemsHtml}
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e4e8ed;border-radius:12px;border-collapse:separate;">
                ${rowsHtml}
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 32px 6px;text-align:${align};">
              <p style="margin:0;font-size:14px;line-height:1.65;color:#101317;">${escapeHtml(copy.reply)}</p>
            </td>
          </tr>

          <tr>
            <td style="padding:18px 32px 30px;text-align:${align};">
              <p style="margin:0 0 10px;font-size:12px;font-weight:700;color:#5c6673;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(copy.contact)}</p>
              <p style="margin:0;font-size:14px;line-height:1.9;">
                <a href="tel:${escapeHtml(phone)}" style="color:#e4173a;text-decoration:none;font-weight:700;" dir="ltr">${escapeHtml(phoneDisplay)}</a><br>
                <a href="mailto:${escapeHtml(email)}" style="color:#e4173a;text-decoration:none;font-weight:700;">${escapeHtml(email)}</a>${origin ? `<br>
                <a href="${escapeHtml(origin)}" style="color:#e4173a;text-decoration:none;font-weight:700;">${escapeHtml(site)}</a>` : ''}
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:18px 32px;background:#f7f9fa;border-top:1px solid #e4e8ed;font-size:12px;line-height:1.6;color:#818b98;text-align:${align};">
              ${escapeHtml(copy.footer(site))}<br>
              <a href="${escapeHtml(privacyUrl)}" style="color:#5c6673;text-decoration:underline;">${escapeHtml(copy.privacy)}</a>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    copy.greeting(name),
    '',
    copy.intro,
    '',
    `${copy.reference}: ${reference}`,
    copy.referenceHint,
    '',
    `${copy.summary}:`,
    ...items.map((item) => `- ${item.name} × ${item.quantity || 1}`),
    ...rows.map(([label, value]) => `${label}: ${value}`),
    '',
    copy.reply,
    '',
    `${copy.contact}: ${phoneDisplay} · ${email}${site ? ` · ${site}` : ''}`,
    '',
    copy.footer(site),
    `${copy.privacy}: ${privacyUrl}`,
  ].join('\n');

  return { subject, html, text };
}

export async function sendQuoteConfirmation(quote, contact = {}) {
  if (!isCustomerConfirmationEnabled()) return null;

  const { subject, html, text } = buildCustomerConfirmation(quote, contact);

  // Replies go to the sales team, not to the sending mailbox
  const replyTo = contact.email || quoteNotifyAddress().split(',')[0].trim() || undefined;

  return sendMail({
    to: { name: String(quote.name || '').slice(0, 80), address: quote.email },
    ...(replyTo ? { replyTo } : {}),
    subject,
    html,
    text,
  });
}

/* ---------- Commercial offer sent to the customer (PDF attached) ---------- */

/*
  Signature of the proforma and reminder e-mails: the sales representative
  picked on the proforma (name, title, e-mail, phone with a WhatsApp link),
  then the company line. `labels` are the document texts (offerCopy).
*/
function offerSignature(offer, labels, { phoneDisplay, email, whatsappLink }) {
  const name = offer.preparedBy || 'RMA Plastik';
  const phone = offer.preparedByPhone || '';
  const wa = phone && offer.preparedByWhatsapp !== false ? whatsappLink(phone) : '';
  const repEmail = offer.preparedByEmail || '';
  const link = 'color:#e4173a;text-decoration:none;';

  const rows = [
    ...(repEmail ? [`${escapeHtml(labels.email)}: <a href="mailto:${escapeHtml(repEmail)}" style="${link}" dir="ltr">${escapeHtml(repEmail)}</a>`] : []),
    ...(phone
      ? [`${escapeHtml(wa ? labels.phoneWhatsapp : labels.phone)}: <a href="tel:${escapeHtml(phone.replace(/[^\d+]/g, ''))}" style="${link}" dir="ltr">${escapeHtml(phone)}</a>${wa ? ` · <a href="${escapeHtml(wa)}" style="${link}font-weight:700;">${escapeHtml(labels.emailWhatsapp)}</a>` : ''}`]
      : []),
  ];

  const html = `<p style="margin:18px 0 0;padding-top:14px;border-top:1px solid #e4e8ed;font-size:13px;line-height:1.7;color:#5c6673;">
                ${offer.preparedBy ? `<span style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(labels.emailContact)}</span><br>` : ''}<strong style="color:#101317;font-size:14px;">${escapeHtml(name)}</strong>${offer.preparedByTitle ? ` · ${escapeHtml(offer.preparedByTitle)}` : ''}
                ${rows.map((row) => `<br>${row}`).join('')}
                <br><span dir="ltr">${escapeHtml(phoneDisplay)}</span> · ${escapeHtml(email)}
              </p>`;

  const text = [
    ...(offer.preparedBy ? [`${labels.emailContact}:`] : []),
    `${name}${offer.preparedByTitle ? ` · ${offer.preparedByTitle}` : ''}`,
    ...(repEmail ? [`${labels.email}: ${repEmail}`] : []),
    ...(phone ? [`${wa ? labels.phoneWhatsapp : labels.phone}: ${phone}${wa ? ` (${wa})` : ''}`] : []),
    `${phoneDisplay} · ${email}`,
  ];

  return { html, text };
}

// Free text (notes, general terms) as e-mail paragraphs, line breaks kept
const paragraphHtml = (value) => escapeHtml(value).replace(/\r?\n/g, '<br>');

export async function buildOfferEmail(quote, offer, contact = {}, hasExtraAttachments = false) {
  // Shared with the admin offer document (kept free of imports)
  const { offerCopy, offerNumber, offerTotals, formatMoney, formatOfferDate, whatsappLink } = await import('../../client/src/data/offerText.js');

  const lang = offer.language || 'tr';
  const copy = offerCopy(lang);
  const dir = copy.dir || 'ltr';
  const align = dir === 'rtl' ? 'right' : 'left';
  const end = dir === 'rtl' ? 'left' : 'right';
  const number = offerNumber(quote._id, offer.revision);
  const reference = quoteReference(quote._id);
  const totals = offerTotals(offer);
  const money = (value) => formatMoney(value, offer.currency, lang);
  const name = String(quote.name || '').slice(0, 80);
  const email = contact.email || DEFAULT_CONTACT.email;
  const phoneDisplay = contact.phoneDisplay || DEFAULT_CONTACT.phoneDisplay;

  const cell = (extra = '') => `padding:10px 12px;font-size:13px;border-top:1px solid #e4e8ed;vertical-align:top;${extra}`;

  const linesHtml = offer.lines
    .map((line, index) => `
                <tr>
                  <td style="${cell(`text-align:${align};color:#101317;`)}"><strong>${escapeHtml(line.name)}</strong>${line.details ? `<br><span style="color:#5c6673;font-size:12px;">${escapeHtml(line.details)}</span>` : ''}</td>
                  <td style="${cell(`text-align:${end};white-space:nowrap;color:#101317;`)}" dir="ltr">${escapeHtml(line.quantity)} ${escapeHtml(line.unit || copy.unit)}</td>
                  <td style="${cell(`text-align:${end};white-space:nowrap;color:#101317;font-weight:700;`)}" dir="ltr">${escapeHtml(money(totals.lines[index]))}</td>
                </tr>`)
    .join('');

  const totalRows = [
    ...(totals.hasVat ? [[copy.subtotal, money(totals.subtotal)], [`${copy.vat} (${copy.percent(offer.vatRate)})`, money(totals.vat)]] : []),
    [copy.total, money(totals.total)],
  ];

  const facts = [
    [copy.number, number],
    [copy.reference, reference],
    [copy.validUntil, formatOfferDate(offer.validUntil, lang)],
    [copy.incoterm, [offer.incoterm, offer.deliveryPlace].filter(Boolean).join(' – ')],
    [copy.deliveryTime, offer.deliveryTime],
    [copy.payment, offer.paymentTerms],
  ].filter(([, value]) => value);

  const subject = copy.emailSubject(number);
  const signature = offerSignature(offer, copy, { phoneDisplay, email, whatsappLink });

  // Notes and general terms, as on the proforma
  const blocks = [[copy.notes, offer.notes], [copy.terms, offer.terms]].filter(([, value]) => String(value || '').trim());

  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f7f9fa;font-family:Arial,Helvetica,sans-serif;color:#101317;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f9fa;padding:32px 12px;" dir="${dir}">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d5dae0;">
          <tr>
            <td style="background:#101317;border-bottom:4px solid #e4173a;padding:26px 32px;text-align:${align};">
              <div dir="ltr" style="text-align:${align};">${emailLogo()}</div>
              <p style="margin:20px 0 4px;font-size:12px;font-weight:700;color:#ff4560;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(copy.title)}</p>
              <h1 style="margin:0;font-size:22px;color:#ffffff;font-weight:600;" dir="ltr">${escapeHtml(number)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 32px 6px;text-align:${align};font-size:15px;line-height:1.7;">
              <p style="margin:0 0 10px;font-weight:700;">${escapeHtml(copy.emailGreeting(name))}</p>
              <p style="margin:0;">${escapeHtml(copy.emailIntro(reference))}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e4e8ed;border-radius:12px;border-collapse:separate;">
                <tr>
                  <td style="padding:10px 12px;font-size:11px;font-weight:700;color:#5c6673;text-transform:uppercase;text-align:${align};">${escapeHtml(copy.item)}</td>
                  <td style="padding:10px 12px;font-size:11px;font-weight:700;color:#5c6673;text-transform:uppercase;text-align:${end};">${escapeHtml(copy.qty)}</td>
                  <td style="padding:10px 12px;font-size:11px;font-weight:700;color:#5c6673;text-transform:uppercase;text-align:${end};">${escapeHtml(copy.amount)}</td>
                </tr>
                ${linesHtml}
                ${totalRows
                  .map(([label, value], index) => `
                <tr>
                  <td colspan="2" style="${cell(`text-align:${end};color:#5c6673;${index === totalRows.length - 1 ? 'font-weight:700;color:#101317;' : ''}`)}">${escapeHtml(label)}</td>
                  <td style="${cell(`text-align:${end};white-space:nowrap;${index === totalRows.length - 1 ? 'font-size:15px;font-weight:700;color:#e4173a;' : 'color:#101317;'}`)}" dir="ltr">${escapeHtml(value)}</td>
                </tr>`)
                  .join('')}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${facts
                  .map(([label, value]) => `
                <tr>
                  <td style="padding:5px 0;width:40%;font-size:13px;color:#5c6673;text-align:${align};vertical-align:top;">${escapeHtml(label)}</td>
                  <td style="padding:5px 0;font-size:13px;color:#101317;font-weight:600;text-align:${align};vertical-align:top;">${escapeHtml(value)}</td>
                </tr>`)
                  .join('')}
              </table>
            </td>
          </tr>
          ${blocks
            .map(([label, value]) => `
          <tr>
            <td style="padding:18px 32px 0;text-align:${align};">
              <p style="margin:0 0 6px;font-size:11px;font-weight:700;color:#e4173a;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(label)}</p>
              <p style="margin:0;font-size:13px;line-height:1.65;color:#101317;">${paragraphHtml(value)}</p>
            </td>
          </tr>`)
            .join('')}
          <tr>
            <td style="padding:20px 32px 28px;text-align:${align};font-size:14px;line-height:1.65;">
              <p style="margin:0 0 6px;">📎 ${escapeHtml(copy.emailAttachment(hasExtraAttachments))}</p>
              <p style="margin:0;">${escapeHtml(copy.emailReply)}</p>
              ${signature.html}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const plain = [
    copy.emailGreeting(name),
    '',
    copy.emailIntro(reference),
    '',
    ...offer.lines.map((line, index) => `- ${line.name}: ${line.quantity} ${line.unit || copy.unit} = ${money(totals.lines[index])}`),
    ...totalRows.map(([label, value]) => `${label}: ${value}`),
    '',
    ...facts.map(([label, value]) => `${label}: ${value}`),
    '',
    ...blocks.flatMap(([label, value]) => [`${label}:`, String(value).trim(), '']),
    copy.emailAttachment(hasExtraAttachments),
    copy.emailReply,
    '',
    ...signature.text,
  ].join('\n');

  return { subject, html, text: plain, name, number, total: money(totals.total) };
}

export async function sendOfferEmail(quote, offer, contact = {}, pdf, extraAttachments = []) {
  const { subject, html, text, name, number, total } = await buildOfferEmail(quote, offer, contact, extraAttachments.length > 0);

  // Copy to the sales team so the sent offer is also in their inbox
  const sales = quoteNotifyAddress().split(',').map((item) => item.trim()).filter(Boolean);
  const replyTo = contact.email || sales[0] || undefined;

  await sendMail({
    to: { name, address: quote.email },
    ...(sales.length ? { bcc: sales } : {}),
    ...(replyTo ? { replyTo } : {}),
    subject,
    html,
    text,
    // The proforma PDF first, then the matched products' technical drawing(s) and datasheet(s)
    attachments: [{ filename: `${number}.pdf`, content: pdf, contentType: 'application/pdf' }, ...extraAttachments],
  });

  return { number, total };
}

/* ---------- Reminder: the sent proforma is still awaiting a reply ---------- */

const REMINDER_TEXT = {
  tr: {
    locale: 'tr-TR',
    subject: (number, nth) => `Hatırlatma${nth > 1 ? ` (${nth}.)` : ''}: ${number} numaralı teklifimiz`,
    greeting: (name) => `Sayın ${name},`,
    body: (number, sentDate) => `${sentDate} tarihinde ilettiğimiz ${number} numaralı teklifimizi değerlendirme fırsatınız oldu mu diye nazikçe hatırlatmak istedik.`,
    previous: (date) => `Daha önce ${date} tarihinde de bu teklifle ilgili bir hatırlatma iletmiştik.`,
    validUntil: (date) => `Teklifimiz ${date} tarihine kadar geçerlidir.`,
    total: 'Teklif Tutarı',
    attachment: (extra) => `Proforma faturamızı${extra ? ', ilgili ürün(ler)in teknik çizim ve teknik föyleriyle birlikte' : ''} tekrar ekte bulabilirsiniz.`,
    reply: (preparedBy) => `Sorularınız için bu e-postayı yanıtlayabilir${preparedBy ? ` veya ${preparedBy} ile iletişime geçebilirsiniz` : ''}.`,
  },
  en: {
    locale: 'en-GB',
    subject: (number, nth) => `Reminder${nth > 1 ? ` (${nth})` : ''}: our offer ${number}`,
    greeting: (name) => `Dear ${name},`,
    body: (number, sentDate) => `We wanted to kindly follow up on our offer ${number}, sent to you on ${sentDate} — have you had a chance to review it?`,
    previous: (date) => `We also sent a reminder about this offer on ${date}.`,
    validUntil: (date) => `Our offer is valid until ${date}.`,
    total: 'Offer Total',
    attachment: (extra) => `Please find our proforma invoice attached again${extra ? ', together with the technical drawing and datasheet for the relevant product(s)' : ''}.`,
    reply: (preparedBy) => `If you have any questions, simply reply to this e-mail${preparedBy ? ` or contact ${preparedBy}` : ''}.`,
  },
  ar: {
    locale: 'ar',
    dir: 'rtl',
    subject: (number, nth) => `تذكير${nth > 1 ? ` (${nth})` : ''}: عرضنا رقم ${number}`,
    greeting: (name) => `السيد/السيدة ${name}،`,
    body: (number, sentDate) => `أردنا تذكيركم بلطف بعرضنا رقم ${number} الذي أرسلناه لكم بتاريخ ${sentDate} — هل أتيحت لكم الفرصة لمراجعته؟`,
    previous: (date) => `كما أرسلنا تذكيراً بخصوص هذا العرض بتاريخ ${date}.`,
    validUntil: (date) => `يبقى عرضنا سارياً حتى ${date}.`,
    total: 'إجمالي العرض',
    attachment: (extra) => `تجدون مرفقاً الفاتورة المبدئية مرة أخرى${extra ? '، مع الرسم الفني وورقة البيانات الفنية للمنتج (المنتجات) المعنية' : ''}.`,
    reply: (preparedBy) => `لأي استفسار، يمكنكم الرد على هذا البريد الإلكتروني${preparedBy ? ` أو التواصل مع ${preparedBy}` : ''}.`,
  },
};

export async function buildReminderEmail(quote, offer, contact = {}, previousCount = 0, hasExtraAttachments = false) {
  const { offerCopy, offerNumber, offerTotals, formatMoney, formatOfferDate, whatsappLink } = await import('../../client/src/data/offerText.js');

  const lang = REMINDER_TEXT[offer.language] ? offer.language : 'tr';
  const copy = REMINDER_TEXT[lang];
  const dir = copy.dir || 'ltr';
  const align = dir === 'rtl' ? 'right' : 'left';
  const number = offerNumber(quote._id, offer.revision);
  const reference = quoteReference(quote._id);
  const total = formatMoney(offerTotals(offer).total, offer.currency, lang);
  const name = String(quote.name || '').slice(0, 80);
  const email = contact.email || DEFAULT_CONTACT.email;
  const phoneDisplay = contact.phoneDisplay || DEFAULT_CONTACT.phoneDisplay;
  const sentDate = formatOfferDate(offer.sentAt, lang);
  const firstReminderDate = previousCount > 0 ? formatOfferDate(offer.reminders?.[0]?.sentAt, lang) : '';

  const subject = copy.subject(number, previousCount + 1);
  const signature = offerSignature(offer, offerCopy(lang), { phoneDisplay, email, whatsappLink });

  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f7f9fa;font-family:Arial,Helvetica,sans-serif;color:#101317;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f9fa;padding:32px 12px;" dir="${dir}">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d5dae0;">
          <tr>
            <td style="background:#101317;border-bottom:4px solid #e4173a;padding:28px 32px;text-align:${align};">
              <div dir="ltr" style="text-align:${align};">${emailLogo()}</div>
              <p style="margin:20px 0 4px;font-size:12px;font-weight:700;color:#ff4560;letter-spacing:0.06em;text-transform:uppercase;" dir="ltr">${escapeHtml(reference)}</p>
              <h1 style="margin:0;font-size:22px;color:#ffffff;font-weight:600;" dir="ltr">${escapeHtml(number)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px 4px;text-align:${align};font-size:15px;line-height:1.75;">
              <p style="margin:0 0 14px;font-weight:700;">${escapeHtml(copy.greeting(name))}</p>
              <p style="margin:0 0 10px;">${escapeHtml(copy.body(number, sentDate))}</p>
              ${firstReminderDate ? `<p style="margin:0 0 10px;color:#5c6673;">${escapeHtml(copy.previous(firstReminderDate))}</p>` : ''}
              <p style="margin:0;">${escapeHtml(copy.validUntil(formatOfferDate(offer.validUntil, lang) || '—'))}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fdecef;border-radius:12px;">
                <tr>
                  <td style="padding:16px 20px;text-align:${align};">
                    <p style="margin:0 0 4px;font-size:12px;font-weight:700;color:#5c6673;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(copy.total)}</p>
                    <p style="margin:0;font-size:24px;font-weight:700;color:#e4173a;" dir="ltr">${escapeHtml(total)}</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 32px 28px;text-align:${align};font-size:14px;line-height:1.65;">
              <p style="margin:0 0 6px;">📎 ${escapeHtml(copy.attachment(hasExtraAttachments))}</p>
              <p style="margin:0;">${escapeHtml(copy.reply(offer.preparedBy))}</p>
              ${signature.html}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    copy.greeting(name),
    '',
    copy.body(number, sentDate),
    ...(firstReminderDate ? [copy.previous(firstReminderDate)] : []),
    copy.validUntil(formatOfferDate(offer.validUntil, lang) || '—'),
    '',
    `${copy.total}: ${total}`,
    '',
    copy.attachment(hasExtraAttachments),
    copy.reply(offer.preparedBy),
    '',
    ...signature.text,
  ].join('\n');

  return { subject, html, text, name, number };
}

/*
  `attachments`: { pdf, datasheets } as saved by services/offerFiles.js when the offer was sent.
  The technical drawings are collected again from the catalogue, so a reminder carries the
  same three kinds of file as the offer itself: proforma, drawing(s) and datasheet(s).
*/
export async function sendReminderEmail(quote, offer, contact = {}, attachments, previousCount = 0) {
  const { offerNumber } = await import('../../client/src/data/offerText.js');

  let drawings = [];
  try {
    const { collectDrawingAttachments } = await import('./catalogAttachments.js');
    drawings = await collectDrawingAttachments(offer);
  } catch (error) {
    console.error('Reminder drawing attachments error:', error.message);
  }

  const datasheets = attachments.datasheets || [];
  const { subject, html, text, name } = await buildReminderEmail(quote, offer, contact, previousCount, drawings.length + datasheets.length > 0);

  const sales = quoteNotifyAddress().split(',').map((item) => item.trim()).filter(Boolean);
  const replyTo = contact.email || sales[0] || undefined;

  await sendMail({
    to: { name, address: quote.email },
    ...(sales.length ? { bcc: sales } : {}),
    ...(replyTo ? { replyTo } : {}),
    subject,
    html,
    text,
    attachments: [
      { filename: `${offerNumber(quote._id, offer.revision)}.pdf`, content: attachments.pdf, contentType: 'application/pdf' },
      ...drawings,
      ...datasheets,
    ],
  });
}
