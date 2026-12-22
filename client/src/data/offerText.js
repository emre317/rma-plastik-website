/*
  Commercial offer (Teklif) texts and totals, shared by the admin offer
  document (PDF) and the server e-mail. Kept free of imports: the server
  reads this file too.
*/

export const OFFER_CURRENCIES = ['TRY', 'USD', 'EUR'];

export const INCOTERMS = ['EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'];

// Latin digits also on the Arabic document (prices, dates)
export const OFFER_LOCALES = { tr: 'tr-TR', en: 'en-GB', ar: 'ar-u-nu-latn' };

export const OFFER_TEXT = {
  tr: {
    title: 'Proforma Fatura',
    number: 'Proforma No',
    date: 'Tarih',
    validUntil: 'Geçerlilik',
    reference: 'Talep No',
    to: 'Sayın',
    seller: 'Satıcı',
    buyer: 'Alıcı',
    origin: 'Menşe',
    originValue: 'Türkiye',
    signature: 'Kaşe / yetkili imza',
    approvalText: 'Okudum, anladım, onaylıyorum.',
    customerSignature: 'İmza',
    disclaimer: 'Bu belge proforma faturadır; mali değeri yoktur.',
    preparedBy: 'Satış Temsilcisi',
    phone: 'Tel',
    phoneWhatsapp: 'Tel / WhatsApp',
    email: 'E-posta',
    percent: (value) => `%${value}`,
    item: 'Ürün',
    qty: 'Miktar',
    unitPrice: 'Birim Fiyat',
    discount: 'İsk.',
    amount: 'Tutar',
    subtotal: 'Ara Toplam',
    vat: 'KDV',
    total: 'Genel Toplam',
    conditions: 'Ticari Koşullar',
    incoterm: 'Teslim Şekli',
    deliveryPlace: 'Teslim Yeri',
    deliveryTime: 'Teslim Süresi',
    payment: 'Ödeme',
    notes: 'Notlar',
    terms: 'Genel Koşullar',
    bank: 'Banka Bilgileri',
    taxOffice: 'Vergi Dairesi',
    taxNumber: 'Vergi No',
    bankName: 'Banka',
    bankBranch: 'Şube',
    accountName: 'Hesap Adı',
    currency: 'Döviz',
    unit: 'adet',
    contact: 'İletişim',
    emailSubject: (number) => `RMA Plastik proforma fatura – ${number}`,
    emailGreeting: (name) => `Sayın ${name},`,
    emailIntro: (reference) => `${reference} numaralı talebiniz için hazırladığımız proforma faturayı ekte PDF olarak bulabilirsiniz. Özeti aşağıdadır.`,
    emailReply: 'Sorularınız veya değişiklik talepleriniz için bu e-postayı yanıtlayabilirsiniz.',
    waIntro: (reference, number) => `${reference} numaralı talebiniz için hazırladığımız proforma faturamız: *${number}*`,
    waFiles: (extra) => (extra ? 'Proforma fatura, teknik çizim ve teknik föy (PDF):' : 'Proforma fatura (PDF):'),
    waReply: 'Sorularınız için bu mesajı yanıtlayabilirsiniz.',
    waItems: 'Teklif kalemleri',
    waDelivery: 'Teslim',
    waRemindBody: (number, date) => `${date} tarihinde ilettiğimiz *${number}* numaralı teklifimizi değerlendirme fırsatınız oldu mu diye nazikçe hatırlatmak istedik.`,
    waRemindPrevious: (date) => `Daha önce ${date} tarihinde de bu teklifle ilgili bir hatırlatma iletmiştik.`,
    waRemindFiles: (extra) => (extra ? 'Proforma faturamız, teknik çizim ve teknik föy (PDF):' : 'Proforma faturamız (PDF):'),
    waRemindReply: (preparedBy) => `Sorularınız için bu mesajı yanıtlayabilir${preparedBy ? ` veya ${preparedBy} ile iletişime geçebilirsiniz` : 'siniz'}.`,
    waDiscount: (value) => `%${value} iskonto`,
    waMore: (count) => `… ve ${count} kalem daha (tamamı proforma faturada)`,
    vatIncluded: (rate) => `KDV %${rate} dahil`,
    filesTitle: 'Proforma belgeleri',
    filesIntro: (number) => `${number} numaralı proforma faturamız ve ilgili belgeler aşağıdadır.`,
    filesExpires: (date) => `Bu bağlantı ${date} tarihine kadar geçerlidir.`,
    filesExpired: 'Bu bağlantının süresi dolmuş veya bağlantı geçersiz. Belgeleri yeniden almak için satış temsilcinizle iletişime geçin.',
    download: 'İndir',
    emailContact: 'Satış temsilciniz',
    emailWhatsapp: 'WhatsApp’tan yazın',
    emailAttachment: (extra) => `Proforma fatura (PDF) ektedir.${extra ? ' İlgili ürün(ler) için teknik çizim ve teknik föy PDF’leri de ekte yer almaktadır.' : ''}`,
  },
  en: {
    title: 'Proforma Invoice',
    number: 'Proforma no.',
    date: 'Date',
    validUntil: 'Valid Until',
    reference: 'Request ref.',
    to: 'To',
    seller: 'Seller',
    buyer: 'Buyer',
    origin: 'Origin',
    originValue: 'Türkiye',
    signature: 'Company stamp / authorised signature',
    approvalText: 'I have read, understood and approve.',
    customerSignature: 'Signature',
    disclaimer: 'This is a proforma invoice and has no fiscal value.',
    preparedBy: 'Sales Representative',
    phone: 'Phone',
    phoneWhatsapp: 'Phone / WhatsApp',
    email: 'Email',
    percent: (value) => `${value}%`,
    item: 'Item',
    qty: 'Qty',
    unitPrice: 'Unit Price',
    discount: 'Disc.',
    amount: 'Amount',
    subtotal: 'Subtotal',
    vat: 'VAT',
    total: 'Total',
    conditions: 'Commercial Terms',
    incoterm: 'Incoterm',
    deliveryPlace: 'Delivery Place',
    deliveryTime: 'Lead Time',
    payment: 'Payment',
    notes: 'Notes',
    terms: 'General Terms',
    bank: 'Bank Details',
    taxOffice: 'Tax Office',
    taxNumber: 'Tax ID',
    bankName: 'Bank',
    bankBranch: 'Branch',
    accountName: 'Account Name',
    currency: 'Currency',
    unit: 'pcs',
    contact: 'Contact',
    emailSubject: (number) => `RMA Plastik proforma invoice – ${number}`,
    emailGreeting: (name) => `Dear ${name},`,
    emailIntro: (reference) => `Please find attached our proforma invoice (PDF) for your request ${reference}. A summary is given below.`,
    emailReply: 'If you have any questions or would like changes, simply reply to this email.',
    waIntro: (reference, number) => `Please find our proforma invoice for your request ${reference}: *${number}*`,
    waFiles: (extra) => (extra ? 'Proforma invoice, technical drawing and datasheet (PDF):' : 'Proforma invoice (PDF):'),
    waReply: 'If you have any questions, simply reply to this message.',
    waItems: 'Items',
    waDelivery: 'Delivery',
    waRemindBody: (number, date) => `We wanted to kindly follow up on our offer *${number}*, sent to you on ${date} — have you had a chance to review it?`,
    waRemindPrevious: (date) => `We also sent a reminder about this offer on ${date}.`,
    waRemindFiles: (extra) => (extra ? 'Our proforma invoice, technical drawing and datasheet (PDF):' : 'Our proforma invoice (PDF):'),
    waRemindReply: (preparedBy) => `If you have any questions, simply reply to this message${preparedBy ? ` or contact ${preparedBy}` : ''}.`,
    waDiscount: (value) => `${value}% discount`,
    waMore: (count) => `… and ${count} more items (full list in the proforma invoice)`,
    vatIncluded: (rate) => `incl. ${rate}% VAT`,
    filesTitle: 'Proforma documents',
    filesIntro: (number) => `Our proforma invoice ${number} and the related documents are below.`,
    filesExpires: (date) => `This link is valid until ${date}.`,
    filesExpired: 'This link has expired or is not valid. Please contact your sales representative to receive the documents again.',
    download: 'Download',
    emailContact: 'Your sales contact',
    emailWhatsapp: 'Message on WhatsApp',
    emailAttachment: (extra) => `The proforma invoice (PDF) is attached.${extra ? ' The technical drawing and datasheet for the relevant product(s) are attached as well.' : ''}`,
  },
  ar: {
    dir: 'rtl',
    title: 'فاتورة مبدئية',
    number: 'رقم الفاتورة المبدئية',
    date: 'التاريخ',
    validUntil: 'صالح حتى',
    reference: 'رقم الطلب',
    to: 'إلى',
    seller: 'البائع',
    buyer: 'المشتري',
    origin: 'بلد المنشأ',
    originValue: 'تركيا',
    signature: 'الختم / التوقيع المعتمد',
    approvalText: 'قرأت وفهمت وأوافق.',
    customerSignature: 'التوقيع',
    disclaimer: 'هذه فاتورة مبدئية وليست لها قيمة ضريبية.',
    preparedBy: 'مندوب المبيعات',
    phone: 'الهاتف',
    phoneWhatsapp: 'الهاتف / واتساب',
    email: 'البريد الإلكتروني',
    percent: (value) => `${value}%`,
    item: 'المنتج',
    qty: 'الكمية',
    unitPrice: 'سعر الوحدة',
    discount: 'خصم',
    amount: 'المبلغ',
    subtotal: 'المجموع الفرعي',
    vat: 'ضريبة القيمة المضافة',
    total: 'الإجمالي',
    conditions: 'الشروط التجارية',
    incoterm: 'شروط التسليم',
    deliveryPlace: 'مكان التسليم',
    deliveryTime: 'مدة التسليم',
    payment: 'الدفع',
    notes: 'ملاحظات',
    terms: 'الشروط العامة',
    bank: 'البيانات المصرفية',
    taxOffice: 'مكتب الضرائب',
    taxNumber: 'الرقم الضريبي',
    bankName: 'البنك',
    bankBranch: 'الفرع',
    accountName: 'اسم الحساب',
    currency: 'العملة',
    unit: 'قطعة',
    contact: 'التواصل',
    emailSubject: (number) => `فاتورة مبدئية من RMA Plastik – ${number}`,
    emailGreeting: (name) => `السيد/السيدة ${name}،`,
    emailIntro: (reference) => `تجدون مرفقاً الفاتورة المبدئية (PDF) الخاصة بطلبكم رقم ${reference}. وفيما يلي ملخصها.`,
    emailReply: 'لأي استفسار أو طلب تعديل، يمكنكم الرد على هذا البريد الإلكتروني.',
    waIntro: (reference, number) => `فاتورتنا المبدئية الخاصة بطلبكم رقم ${reference}: *${number}*`,
    waFiles: (extra) => (extra ? 'الفاتورة المبدئية والرسم الفني وورقة البيانات الفنية (PDF):' : 'الفاتورة المبدئية (PDF):'),
    waReply: 'لأي استفسار، يمكنكم الرد على هذه الرسالة.',
    waItems: 'بنود العرض',
    waDelivery: 'التسليم',
    waRemindBody: (number, date) => `أردنا تذكيركم بلطف بعرضنا رقم *${number}* الذي أرسلناه لكم بتاريخ ${date} — هل أتيحت لكم الفرصة لمراجعته؟`,
    waRemindPrevious: (date) => `كما أرسلنا تذكيراً بخصوص هذا العرض بتاريخ ${date}.`,
    waRemindFiles: (extra) => (extra ? 'فاتورتنا المبدئية والرسم الفني وورقة البيانات الفنية (PDF):' : 'فاتورتنا المبدئية (PDF):'),
    waRemindReply: (preparedBy) => `لأي استفسار، يمكنكم الرد على هذه الرسالة${preparedBy ? ` أو التواصل مع ${preparedBy}` : ''}.`,
    waDiscount: (value) => `خصم ${value}%`,
    waMore: (count) => `… و${count} بنود أخرى (القائمة الكاملة في الفاتورة المبدئية)`,
    vatIncluded: (rate) => `شامل ضريبة القيمة المضافة ${rate}%`,
    filesTitle: 'مستندات الفاتورة المبدئية',
    filesIntro: (number) => `تجدون أدناه فاتورتنا المبدئية رقم ${number} والمستندات المتعلقة بها.`,
    filesExpires: (date) => `هذا الرابط صالح حتى ${date}.`,
    filesExpired: 'انتهت صلاحية هذا الرابط أو أنه غير صالح. يرجى التواصل مع مندوب المبيعات لإرسال المستندات مرة أخرى.',
    download: 'تنزيل',
    emailContact: 'مسؤول المبيعات لديكم',
    emailWhatsapp: 'راسلونا عبر واتساب',
    emailAttachment: (extra) => `الفاتورة المبدئية (PDF) مرفقة.${extra ? ' كما تم إرفاق الرسم الفني وورقة البيانات الفنية للمنتج (المنتجات) المعنية.' : ''}`,
  },
};

export const offerCopy = (lang) => OFFER_TEXT[lang] || OFFER_TEXT.tr;

/* Default general terms for a new proforma in the document's language (site settings);
   the English text stands in for Arabic until an Arabic one is entered */
export function defaultOfferTerms(settings, lang) {
  const s = settings || {};
  if (lang === 'en') return s.offerTermsEn || '';
  if (lang === 'ar') return s.offerTermsAr || s.offerTermsEn || '';
  return s.offerTerms || '';
}

/*
  Names of the files attached to the proforma e-mail, in the document's language:
  "RD 1000 - Teknik Föy.pdf" / "RD 1000 - Datasheet.pdf". Arabic documents get the
  English names: Latin file names survive every mail client and download folder.
*/
const ATTACHMENT_NAMES = {
  tr: { drawing: 'Teknik Çizim', datasheet: 'Teknik Föy' },
  en: { drawing: 'Technical Drawing', datasheet: 'Datasheet' },
};

export function offerAttachmentName(code, kind, lang, ext = 'pdf') {
  const names = ATTACHMENT_NAMES[lang] || ATTACHMENT_NAMES.en;
  return `${code} - ${names[kind] || names.datasheet}.${ext}`;
}

/*
  International digits of a phone number for WhatsApp ("+90 532 …", "0532 …",
  "0090 532 …", "532 …"); '' when it is too short. A Turkish mobile number
  written without the country code gets 90 in front.
*/
export function whatsappNumber(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = `90${digits.slice(1)}`;
  else if (digits.length === 10 && digits.startsWith('5')) digits = `90${digits}`;
  return digits.length >= 10 && digits.length <= 15 ? digits : '';
}

/* wa.me click-to-chat link, optionally with a prepared message */
export function whatsappLink(phone, text = '') {
  const digits = whatsappNumber(phone);
  if (!digits) return '';
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

/*
  The proforma as a WhatsApp message, in the document's language. WhatsApp turns
  *bold*, _italic_ and ~strike~ into formatting when the message is shown:
  greeting, number, the offer lines (name in bold, quantity × unit price, the
  struck-out list price and discount on discounted lines, the amount in bold; long
  offers show the first WA_LINES_SHOWN and a count of the rest), the total, terms
  (validity, delivery, payment; no emoji), the download link, notes, general terms and the signature.
  Text typed in the panel (names, units, terms) has its * _ ~ ` swapped for
  look-alikes so it cannot break the formatting; notes and general terms are left
  as typed, so the sales rep can format them on purpose.
  extra: drawings / datasheets are among the files. company: { phone, email, website }.
*/
const WA_LINES_ALL = 10;
const WA_LINES_SHOWN = 8;

const WA_LOOKALIKES = { '*': '∗', _: 'ˍ', '~': '∼', '`': 'ˋ' };
export const whatsappPlain = (value) => String(value ?? '').replace(/\s+/g, ' ').trim().replace(/[*_~`]/g, (mark) => WA_LOOKALIKES[mark]);

export function whatsappOfferMessage(quote, offer, { url, extra = false, company = {}, reference = '' } = {}) {
  const lang = offer.language || 'tr';
  const copy = offerCopy(lang);
  const totals = offerTotals(offer);
  const money = (value) => formatMoney(value, offer.currency, lang);
  const number = offerNumber(quote._id, offer.revision);
  const name = whatsappPlain(quote.name || quote.company);

  const quantity = (value) => new Intl.NumberFormat(OFFER_LOCALES[lang] || 'tr-TR', { maximumFractionDigits: 3 }).format(Number(value) || 0);
  const offerLines = offer.lines || [];
  const shown = offerLines.length > WA_LINES_ALL ? WA_LINES_SHOWN : offerLines.length;
  const items = offerLines.slice(0, shown).flatMap((line, index) => {
    const discount = Number(line.discount) || 0;
    const price = discount
      ? `~${money(line.unitPrice)}~ ${money(round(Number(line.unitPrice) * (1 - discount / 100)))} _(${copy.waDiscount(line.discount)})_`
      : money(line.unitPrice);
    return [
      `${index + 1}. *${whatsappPlain(line.name) || '—'}*`,
      `    ${quantity(line.quantity)} ${whatsappPlain(line.unit) || copy.unit} × ${price} = *${money(totals.lines[index])}*`,
    ];
  });
  if (offerLines.length > shown) items.push(`_${copy.waMore(offerLines.length - shown)}_`);

  const validUntil = offer.validUntil
    ? formatOfferDate(String(offer.validUntil).length === 10 ? `${offer.validUntil}T12:00:00+03:00` : offer.validUntil, lang)
    : '';
  const delivery = [
    [offer.incoterm, whatsappPlain(offer.deliveryPlace)].filter(Boolean).join(' – '),
    whatsappPlain(offer.deliveryTime),
  ].filter(Boolean).join(' · ');
  const facts = [
    [copy.validUntil, validUntil],
    [copy.waDelivery, delivery],
    [copy.payment, whatsappPlain(offer.paymentTerms)],
  ].filter(([, value]) => value);

  const blocks = [[copy.notes, offer.notes], [copy.terms, offer.terms]]
    .filter(([, value]) => String(value || '').trim())
    .flatMap(([label, value]) => [`*${label}*`, String(value).trim(), '']);

  const signature = [
    [offer.preparedBy, offer.preparedByTitle].map(whatsappPlain).filter(Boolean).join(' · '),
    offer.preparedByEmail,
    ['RMA Plastik', company.phone, company.website].filter(Boolean).join(' · '),
  ].filter(Boolean);

  return [
    ...(name ? [copy.emailGreeting(name), ''] : []),
    copy.waIntro(reference, number),
    '',
    ...(items.length ? [`*${copy.waItems}*`, ...items, ''] : []),
    `*${copy.total}: ${money(totals.total)}*`,
    ...(totals.hasVat ? [`_${copy.vatIncluded(offer.vatRate)}_`] : []),
    '',
    ...(facts.length ? [...facts.map(([label, value]) => `${label}: ${value}`), ''] : []),
    copy.waFiles(extra),
    url,
    '',
    ...blocks,
    copy.waReply,
    '',
    ...signature,
  ].join('\n');
}

/*
  A follow-up on a sent proforma as a WhatsApp message (the WhatsApp twin of the
  reminder e-mail, services/quoteEmail.js): greeting, "have you had a chance to
  review our offer of <date>", the earlier reminder if any, the total and
  validity, the download link, how to reply and the signature.
  previousCount: reminders already sent for this offer (offer.reminders).
*/
export function whatsappReminderMessage(quote, offer, { url, extra = false, company = {}, previousCount = 0 } = {}) {
  const lang = offer.language || 'tr';
  const copy = offerCopy(lang);
  const totals = offerTotals(offer);
  const number = offerNumber(quote._id, offer.revision);
  const name = whatsappPlain(quote.name || quote.company);
  const date = (value) => (value
    ? formatOfferDate(String(value).length === 10 ? `${value}T12:00:00+03:00` : value, lang)
    : '');
  const firstReminder = previousCount > 0 ? date(offer.reminders?.[0]?.sentAt) : '';
  const validUntil = date(offer.validUntil);
  const preparedBy = whatsappPlain(offer.preparedBy);

  const signature = [
    [offer.preparedBy, offer.preparedByTitle].map(whatsappPlain).filter(Boolean).join(' · '),
    offer.preparedByEmail,
    ['RMA Plastik', company.phone, company.website].filter(Boolean).join(' · '),
  ].filter(Boolean);

  return [
    ...(name ? [copy.emailGreeting(name), ''] : []),
    copy.waRemindBody(number, date(offer.sentAt) || '—'),
    ...(firstReminder ? ['', `_${copy.waRemindPrevious(firstReminder)}_`] : []),
    '',
    `*${copy.total}: ${formatMoney(totals.total, offer.currency, lang)}*`,
    ...(totals.hasVat ? [`_${copy.vatIncluded(offer.vatRate)}_`] : []),
    ...(validUntil ? [`${copy.validUntil}: ${validUntil}`] : []),
    '',
    copy.waRemindFiles(extra),
    url,
    '',
    copy.waRemindReply(preparedBy),
    '',
    ...signature,
  ].join('\n');
}

// Proforma invoice number, e.g. PF-AB34CD-R1 (R = revision)
export const offerNumber = (quoteId, revision = 1) => `PF-${String(quoteId || '').slice(-6).toUpperCase()}-R${revision || 1}`;

const round = (value) => Math.round((Number(value) || 0) * 100) / 100;

/* Line amounts, subtotal, VAT and total (rounded to cents) */
export function offerTotals(offer) {
  const lines = (offer?.lines || []).map((line) => {
    const gross = (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0);
    return round(gross * (1 - (Number(line.discount) || 0) / 100));
  });

  const subtotal = round(lines.reduce((sum, value) => sum + value, 0));
  const hasVat = offer?.vatRate !== null && offer?.vatRate !== undefined && offer?.vatRate !== '';
  const vat = hasVat ? round((subtotal * Number(offer.vatRate)) / 100) : 0;

  return { lines, subtotal, hasVat, vat, total: round(subtotal + vat) };
}

export function formatMoney(value, currency, lang) {
  try {
    return new Intl.NumberFormat(OFFER_LOCALES[lang] || 'tr-TR', { style: 'currency', currency: currency || 'TRY', currencyDisplay: 'narrowSymbol' }).format(Number(value) || 0);
  } catch {
    return `${(Number(value) || 0).toFixed(2)} ${currency || ''}`;
  }
}

export function formatOfferDate(value, lang) {
  if (!value) return '';
  return new Intl.DateTimeFormat(OFFER_LOCALES[lang] || 'tr-TR', { dateStyle: 'long', timeZone: 'Europe/Istanbul' }).format(new Date(value));
}
