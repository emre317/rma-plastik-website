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

/* wa.me click-to-chat link for a phone number ("+90 532 …", "0532 …", "0090 532 …") */
export function whatsappLink(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = `90${digits.slice(1)}`;
  return digits.length >= 10 ? `https://wa.me/${digits}` : '';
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
