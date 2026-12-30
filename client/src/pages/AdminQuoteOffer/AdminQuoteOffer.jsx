import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft, Bell, Copy, Download, ExternalLink, Languages, Mail, MessageCircle, Plus, Save, Share2, Trash2,
} from 'lucide-react';

import useAdminApi from '../../hooks/useAdminApi';
import usePageTitle from '../../hooks/usePageTitle';
import useModelQuote from '../../hooks/useModelQuote';
import families from '../../data/productTables';
import portfolio from '../../data/productPortfolio';
import { loadLanguage } from '../../i18n';
import { getAdminUser, notifyQuotesChanged } from '../../services/adminAuth';
import {
  downloadOfferRevisionPdf, fetchSharedOfferFiles, getOfferTranslateStatus, getQuoteAssignees, getQuoteById, googleTranslateUrl, offerFilesUrl,
  remindQuoteOffer, remindQuoteOfferWhatsapp, saveQuoteOffer, sendQuoteOffer, shareQuoteOfferWhatsapp, translateOfferTexts,
} from '../../services/adminApi';
import { getSettings } from '../../services/adminContentApi';
import { SITE_URL } from '../../seo/site';
import { dayValue, formatDate, quoteReference, todayValue } from '../../components/admin/quoteStatus';
import builtInCompany from '../../data/company';
import {
  INCOTERMS, OFFER_CURRENCIES, defaultOfferTerms, formatMoney, offerAttachmentName, offerCopy, offerNumber, offerTotals,
  whatsappLink, whatsappNumber, whatsappOfferMessage, whatsappReminderMessage,
} from '../../data/offerText';
import { matchedOfferProducts } from '../../data/offerAttachments';
import OfferDocument from './OfferDocument';
import OfferHistory from './OfferHistory';
import WhatsappPreview from '../../components/admin/WhatsappPreview';
import { downloadBlob, makeOfferPdf } from './offerPdf';
import DatasheetDocument from '../ProductDatasheet/DatasheetDocument';
import { makeDatasheetPdf } from '../ProductDatasheet/datasheetPdf';
import Dropdown from '../../components/ui/Dropdown';
import DateField from '../../components/ui/DateField';

const LANGS = [
  { code: 'tr', label: 'Türkçe' },
  { code: 'en', label: 'English' },
  { code: 'ar', label: 'العربية' },
];

// Proformas are issued either with 20 % VAT or without VAT
const VAT_RATE = 20;

const emptyLine = (language) => ({ name: '', details: '', quantity: 1, unit: offerCopy(language).unit, unitPrice: 0, discount: 0, marketPrice: 0 });

// "2026-03-14" + n days
function addDays(days) {
  const date = new Date(`${todayValue()}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/* The sales representative fields of the offer, from a user of the list */
const repFields = (user) => ({
  preparedBy: user?.name || '',
  preparedByTitle: user?.title || '',
  preparedByEmail: user?.email || '',
  preparedByPhone: user?.phone || '',
  preparedByWhatsapp: true,
});

const DOCUMENT_LANGS = LANGS.map((item) => item.code);

// A technical label in Turkish inside a description
const TURKISH_LABEL = / · (Hacim \(lt\)|Çap \(cm\)|Yükseklik \(cm\)|En \(cm\)|Boy \(cm\)|Tip): /;

/* The signed-in user in the sales team list (fresher than the copy kept at login) */
function currentRep(team) {
  const me = getAdminUser();
  if (!me) return null;
  return team.find((user) => user.id === String(me.id)) || team.find((user) => user.email && user.email === me.email) || me;
}

/* New offer: the requested products with empty prices (prices are entered by the sales team) */
function draftFromQuote(quote, settings, team) {
  const language = ['tr', 'en', 'ar'].includes(quote.language) ? quote.language : 'tr';
  const items = Array.isArray(quote.items) && quote.items.length
    ? quote.items.map((item) => ({ ...emptyLine(language), name: item.name, details: item.details || '', quantity: item.quantity || 1 }))
    : [{ ...emptyLine(language), name: quote.product || '', details: quote.productDetails || '', quantity: quote.quantity || 1 }];

  return {
    language,
    currency: language === 'tr' ? 'TRY' : 'USD',
    lines: items,
    vatRate: VAT_RATE,
    incoterm: '',
    deliveryPlace: '',
    deliveryTime: '',
    paymentTerms: '',
    validUntil: '',
    notes: '',
    // General terms in the document's language (Site ayarları → Proforma fatura)
    terms: defaultOfferTerms(settings, language),
    // Whoever is preparing the proforma right now is its sales representative
    ...repFields(currentRep(team)),
    revision: 1,
  };
}

function fromSaved(offer) {
  return {
    ...offer,
    validUntil: dayValue(offer.validUntil),
    vatRate: offer.vatRate ?? null,
    preparedByTitle: offer.preparedByTitle || '',
    preparedByEmail: offer.preparedByEmail || '',
    preparedByWhatsapp: offer.preparedByWhatsapp !== false,
    lines: (offer.lines || []).map((line) => ({ ...emptyLine(offer.language), ...line })),
  };
}

/* Proforma invoice editor: prices and terms, live A4 preview, PDF and e-mail */
export default function AdminQuoteOffer() {
  usePageTitle('Proforma Fatura');

  const { id } = useParams();
  const { i18n } = useTranslation();
  const call = useAdminApi();
  const quoteFor = useModelQuote();
  const docRef = useRef(null);
  const paperRef = useRef(null);
  const nameBeforeEdit = useRef('');
  const datasheetRefs = useRef({});
  const [scale, setScale] = useState(0.6);

  const [quote, setQuote] = useState(null);
  const [settings, setSettings] = useState(null);
  const [team, setTeam] = useState([]);
  // true: the server translates; false: the texts are opened in Google Translate
  const [autoTranslate, setAutoTranslate] = useState(false);
  const [offer, setOffer] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  // "RMA-… numaralı talep oluşturuldu" when coming from Yeni Talep
  const [message, setMessage] = useState(location.state?.notice ? { type: 'success', text: location.state.notice } : null);
  useEffect(() => {
    if (location.state?.notice) navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);
  const [confirmSend, setConfirmSend] = useState(false);
  const [confirmRemind, setConfirmRemind] = useState(false);
  // How the reminder goes: by e-mail from the server, or prepared for WhatsApp
  const [remindVia, setRemindVia] = useState('email');
  // WhatsApp: the confirm box (customer's number), then the prepared message and link
  const [confirmWhatsapp, setConfirmWhatsapp] = useState(false);
  const [waPhone, setWaPhone] = useState('');
  const [waShare, setWaShare] = useState(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const [quoteResponse, settingsResponse, teamResponse, translateResponse] = await Promise.all([
          call(getQuoteById, id),
          call(getSettings).catch(() => ({ data: {} })),
          call(getQuoteAssignees).catch(() => ({ team: [] })),
          call(getOfferTranslateStatus).catch(() => ({ data: {} })),
        ]);
        if (cancelled) return;
        setAutoTranslate(translateResponse.data?.enabled === true);
        const salesTeam = Array.isArray(teamResponse.team) ? teamResponse.team : [];
        setQuote(quoteResponse.data);
        setSettings(settingsResponse.data || {});
        setTeam(salesTeam);
        setOffer(quoteResponse.data.offer ? fromSaved(quoteResponse.data.offer) : draftFromQuote(quoteResponse.data, settingsResponse.data, salesTeam));
      } catch (err) {
        if (!cancelled) setMessage({ type: 'error', text: err.message });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [call, id]);

  // The preview is the A4 document (794 px) scaled to the column width
  useEffect(() => {
    const element = paperRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / 794)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [offer === null]);

  // Company block of the document: saved settings, otherwise the site defaults
  const company = useMemo(() => {
    const s = settings || {};
    return {
      legalName: s.companyLegalName || '',
      taxOffice: s.taxOffice || '',
      taxNumber: s.taxNumber || '',
      taxInfo: s.taxInfo || '',
      bankAccounts: Array.isArray(s.offerBankAccounts) ? s.offerBankAccounts.filter((row) => row.bank || row.iban) : [],
      bankInfo: s.offerBankInfo || '',
      street: s.addressStreet || builtInCompany.address.street,
      district: s.addressDistrict || builtInCompany.address.district,
      country: s.addressCountry || builtInCompany.address.country,
      phone: s.phoneDisplay || builtInCompany.phone.display,
      email: s.email || builtInCompany.email,
      website: SITE_URL.replace(/^https?:\/\//, ''),
    };
  }, [settings]);

  // Catalogue models recognised in the offer's lines: their technical drawing and
  // datasheet are attached to the e-mail automatically (see send() below)
  const matchedProducts = useMemo(() => matchedOfferProducts(offer), [offer]);
  const datasheetT = useMemo(() => i18n.getFixedT(offer?.language || 'tr'), [i18n, offer?.language]);

  // The catalogue model named in a line, as the quote form describes it
  const catalogueProduct = (name) => {
    const [match] = matchedOfferProducts({ lines: [{ name }] });
    return match ? quoteFor(match.family, match.row, offer.language) : null;
  };
  const catalogueDetails = (name) => catalogueProduct(name)?.summary.join(' · ').slice(0, 600) || '';

  // The panel is Turkish: the other languages' texts have to be loaded before a
  // product can be described in the document's language
  const [textsReady, setTextsReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    Promise.all(DOCUMENT_LANGS.map(loadLanguage))
      .then(() => { if (!cancelled) setTextsReady(true); })
      .catch(() => { if (!cancelled) setMessage({ type: 'error', text: 'Ürün metinleri yüklenemedi. Sayfayı yenileyin.' }); });
    return () => { cancelled = true; };
  }, []);

  // Suggestions while typing a line's product name
  const modelNames = useMemo(
    () => (textsReady && offer?.language ? families.flatMap((family) => family.rows.map((row) => quoteFor(family, row, offer.language).name)) : []),
    [textsReady, offer?.language, quoteFor],
  );

  // A line's catalogue name and description in the document's language. Texts
  // written by hand are left as they are.
  const localizeLine = (line) => {
    const [match] = matchedOfferProducts({ lines: [line] });

    if (!match) {
      const titleIn = (groupId, code) => i18n.getFixedT(code)(`productExplorer.items.${groupId}.title`, { defaultValue: '' });
      const group = portfolio.find((item) => DOCUMENT_LANGS.some((code) => titleIn(item.id, code) === line.name));
      const name = group ? titleIn(group.id, offer.language) : '';
      return name && name !== line.name ? { ...line, name } : line;
    }

    const products = DOCUMENT_LANGS.map((code) => quoteFor(match.family, match.row, code));
    const target = products[DOCUMENT_LANGS.indexOf(offer.language)];
    const summary = (product) => product.summary.join(' · ').slice(0, 600);
    const details = String(line.details || '').trim();
    const automatic = !details
      || products.some((product) => summary(product) === details)
      // Made before the language's texts were loaded: translated title, Turkish labels
      || (offer.language !== 'tr' && details.split(' · ')[1] === match.row.code && TURKISH_LABEL.test(details));
    const name = products.some((product) => product.name === line.name) ? target.name : line.name;
    const nextDetails = automatic ? summary(target) : line.details;

    return name === line.name && nextDetails === line.details ? line : { ...line, name, details: nextDetails };
  };

  // Opening a proforma or changing its language brings the lines into that language
  const localizedFor = useRef('');
  useEffect(() => {
    if (!textsReady || !offer || !quote || quote._id !== id) return;
    const key = `${id}|${offer.language}`;
    if (localizedFor.current === key) return;
    localizedFor.current = key;
    const lines = offer.lines.map(localizeLine);
    if (lines.every((line, index) => line === offer.lines[index])) return;
    setOffer({ ...offer, lines });
    setDirty(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textsReady, id, offer, quote]);

  const update = (changes) => {
    setOffer((current) => ({ ...current, ...changes }));
    setDirty(true);
  };

  // A new document language brings its own default general terms, unless they were edited
  const changeLanguage = (language) => {
    const terms = String(offer.terms || '').trim();
    const untouched = !terms || ['tr', 'en', 'ar'].some((code) => terms === defaultOfferTerms(settings, code).trim());
    update({ language, ...(untouched ? { terms: defaultOfferTerms(settings, language) } : {}) });
  };

  // Turkish notes / general terms -> the document's language (Claude), for review before saving
  async function translateTexts() {
    const lang = offer.language;
    const texts = Object.fromEntries([['notes', offer.notes], ['terms', offer.terms]].filter(([, value]) => String(value || '').trim()));
    if (!Object.keys(texts).length) return;

    setBusy('translate');
    setMessage(null);

    try {
      const { data } = await call(translateOfferTexts, texts);
      const changes = Object.fromEntries(Object.entries(data || {}).map(([key, value]) => [key, value?.[lang] || '']).filter(([, value]) => value));
      if (!Object.keys(changes).length) throw new Error('Çeviri alınamadı.');
      update(changes);
      setMessage({ type: 'success', text: 'Notlar ve genel koşullar çevrildi. Göndermeden önce metni kontrol edin.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy('');
    }
  }

  const pickRep = (userId) => {
    const user = team.find((item) => item.id === userId);
    if (user) update(repFields(user));
  };

  const updateLine = (index, changes) =>
    update({ lines: offer.lines.map((line, position) => (position === index ? { ...line, ...changes } : line)) });

  // Leaving the name field: a recognised model brings its description, unless
  // one was written by hand
  const fillDetails = (index, previousName) => {
    const line = offer.lines[index];
    if (!textsReady) return;
    if (line.name === previousName && line.details.trim()) return;
    const automatic = !line.details.trim() || line.details === catalogueDetails(previousName);
    const details = catalogueDetails(line.name);
    if (automatic && details && details !== line.details) updateLine(index, { details });
  };

  const moveLine = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= offer.lines.length) return;
    const lines = [...offer.lines];
    [lines[index], lines[target]] = [lines[target], lines[index]];
    update({ lines });
  };

  async function downloadRevision(revision) {
    setBusy('revision');
    setMessage(null);

    try {
      await call(downloadOfferRevisionPdf, id, revision, `${offerNumber(quote._id, revision)}.pdf`);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy('');
    }
  }

  // An earlier revision's content back in the form (the representative stays as it is)
  function restoreRevision(item) {
    const validUntil = dayValue(item.validUntil);
    update({
      language: item.language,
      currency: item.currency,
      lines: (item.lines || []).map((line) => ({ ...emptyLine(item.language), ...line })),
      vatRate: item.vatRate ?? null,
      incoterm: item.incoterm || '',
      deliveryPlace: item.deliveryPlace || '',
      deliveryTime: item.deliveryTime || '',
      paymentTerms: item.paymentTerms || '',
      validUntil,
      notes: item.notes || '',
      terms: item.terms || '',
    });
    const next = quote.offer?.sentAt ? (quote.offer.revision || 1) + 1 : quote.offer?.revision || 1;
    setMessage({
      type: 'success',
      text: `R${item.revision} içeriği forma yüklendi. Kaydederseniz R${next} olarak kaydedilir.${validUntil && validUntil < todayValue() ? ' Geçerlilik tarihi geçmiş; yeni bir tarih seçin.' : ''}`,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function save() {
    setBusy('save');
    setMessage(null);

    try {
      const { data } = await call(saveQuoteOffer, id, offer);
      setQuote(data);
      setOffer(fromSaved(data.offer));
      setDirty(false);
      setMessage({ type: 'success', text: `Proforma ${offerNumber(data._id, data.offer.revision)} kaydedildi.` });
      return data;
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
      return null;
    } finally {
      setBusy('');
    }
  }

  async function pdfBlob() {
    // The full-size document (not the scaled preview) is drawn
    return makeOfferPdf(docRef.current);
  }

  // The proforma PDF, plus one datasheet per catalogue model recognised in the
  // offer's lines, captured from the same hidden DatasheetDocument the site
  // itself prints. Shared by send() and remind().
  async function buildAttachments() {
    const blob = await pdfBlob();
    const datasheets = [];

    for (const { family, row } of matchedProducts) {
      const node = datasheetRefs.current[`${family.id}|${row.code}`];
      if (!node) continue;
      // eslint-disable-next-line no-await-in-loop
      const sheetBlob = await makeDatasheetPdf(node);
      datasheets.push({ blob: sheetBlob, filename: offerAttachmentName(row.code, 'datasheet', offer.language) });
    }

    return { blob, datasheets };
  }

  async function download() {
    setBusy('pdf');
    setMessage(null);

    try {
      const blob = await pdfBlob();
      downloadBlob(blob, `${offerNumber(quote._id, offer.revision)}.pdf`);
    } catch (err) {
      setMessage({ type: 'error', text: `PDF oluşturulamadı: ${err.message}` });
    } finally {
      setBusy('');
    }
  }

  async function send() {
    setConfirmSend(false);

    // Always send what is on screen: save first when something changed
    let saved = quote;
    if (dirty || !quote.offer) {
      saved = await save();
      if (!saved) return;
    }

    setBusy('send');
    setMessage(null);

    try {
      // Wait for the re-render so the document shows the saved revision number
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const { blob, datasheets } = await buildAttachments();

      const { data } = await call(sendQuoteOffer, id, blob, `${offerNumber(saved._id, saved.offer.revision)}.pdf`, datasheets);
      setQuote(data);
      setOffer(fromSaved(data.offer));
      setDirty(false);
      notifyQuotesChanged();
      setMessage({ type: 'success', text: `Proforma fatura ${data.email} adresine gönderildi. Talep “Teklif verildi” durumuna alındı.` });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy('');
    }
  }

  // Follow-up note re-sending the same files; unlike send(), it never touches
  // sentAt or the offer status — it just lets the customer know we're still
  // waiting on them. Sales can send as many as they like, any time, while the
  // quote stays open (an automatic one also goes out once, 4 days after
  // sending, if nobody has sent one yet: services/quoteReminders.js).
  /*
    WhatsApp from the sales rep's own WhatsApp: the files are stored on the server
    behind a download link, then the chat with the customer opens with the message
    ready (wa.me). On a phone the files can also be shared directly (share menu).
  */
  async function sendWhatsapp() {
    setConfirmWhatsapp(false);

    let saved = quote;
    if (dirty || !quote.offer) {
      saved = await save();
      if (!saved) return;
    }

    setBusy('whatsapp');
    setMessage(null);
    setWaShare(null);

    try {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const { blob, datasheets } = await buildAttachments();

      const { data, share } = await call(shareQuoteOfferWhatsapp, id, blob, `${offerNumber(saved._id, saved.offer.revision)}.pdf`, datasheets, waPhone);
      setQuote(data);
      setOffer(fromSaved(data.offer));
      setDirty(false);
      notifyQuotesChanged();

      const url = offerFilesUrl(share.token);
      const text = whatsappOfferMessage(data, data.offer, {
        url,
        extra: share.files > 1,
        reference: quoteReference(data._id),
        company: { phone: company.phone, website: company.website },
      });

      showWhatsappShare(data, share, url, text, 'offer');
      setMessage({ type: 'success', text: 'WhatsApp mesajı hazır. “WhatsApp’ı Aç”a basın, açılan sohbette mesajı kontrol edip gönderin. Talep “Teklif verildi” durumuna alındı.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy('');
    }
  }

  // The prepared WhatsApp message (offer or reminder) with its link, ready to open
  function showWhatsappShare(data, share, url, text, kind) {
    setWaShare({ kind, token: share.token, url, text, rtl: data.offer.language === 'ar', link: whatsappLink(share.phone, text), phone: share.phone, files: null });

    // For the phone's share menu: fetched now, so the tap on "Dosyaları Paylaş" can share at once
    if (typeof navigator !== 'undefined' && navigator.canShare) {
      fetchSharedOfferFiles(share.token)
        .then((files) => { if (navigator.canShare({ files })) setWaShare((current) => (current?.token === share.token ? { ...current, files } : current)); })
        .catch(() => {});
    }
  }

  // The reminder by WhatsApp: a new download link, then the follow-up message
  async function remindWhatsapp(saved) {
    setBusy('remind');
    setMessage(null);
    setWaShare(null);

    try {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const { blob, datasheets } = await buildAttachments();

      const { data, share } = await call(remindQuoteOfferWhatsapp, id, blob, `${offerNumber(saved._id, saved.offer.revision)}.pdf`, datasheets, waPhone);
      setQuote(data);
      setDirty(false);
      notifyQuotesChanged();

      const url = offerFilesUrl(share.token);
      const text = whatsappReminderMessage(data, data.offer, {
        url,
        extra: share.files > 1,
        previousCount: share.previousCount || 0,
        company: { phone: company.phone, website: company.website },
      });

      showWhatsappShare(data, share, url, text, 'reminder');
      setMessage({ type: 'success', text: 'WhatsApp hatırlatması hazır. “WhatsApp’ı Aç”a basın, açılan sohbette mesajı kontrol edip gönderin.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy('');
    }
  }

  async function copyWhatsappText() {
    try {
      await navigator.clipboard.writeText(waShare.text);
      setMessage({ type: 'success', text: 'Mesaj kopyalandı.' });
    } catch {
      setMessage({ type: 'error', text: 'Kopyalanamadı; mesajı WhatsApp’ı açarak gönderin.' });
    }
  }

  async function shareWhatsappFiles() {
    try {
      await navigator.share({ files: waShare.files, text: waShare.text });
    } catch (err) {
      if (err?.name !== 'AbortError') setMessage({ type: 'error', text: 'Dosyalar paylaşılamadı; “WhatsApp’ı Aç” ile bağlantılı mesajı gönderin.' });
    }
  }

  async function remind() {
    setConfirmRemind(false);

    // A reminder is about the proforma the customer already has: saving changes would
    // make a new, unsent revision, which needs sending rather than a reminder
    if (dirty) {
      setMessage({ type: 'error', text: 'Kaydedilmemiş değişiklik var. Hatırlatma, müşteriye gönderilmiş proforma içindir; değişikliklerle yeni proformayı “Müşteriye Gönder” ya da “WhatsApp’tan Gönder” ile iletin.' });
      return;
    }

    const saved = quote;

    if (remindVia === 'whatsapp') {
      await remindWhatsapp(saved);
      return;
    }

    setBusy('remind');
    setMessage(null);

    try {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const { blob, datasheets } = await buildAttachments();

      const { data } = await call(remindQuoteOffer, id, blob, `${offerNumber(saved._id, saved.offer.revision)}.pdf`, datasheets);
      setQuote(data);
      setDirty(false);
      notifyQuotesChanged();
      setMessage({ type: 'success', text: `Hatırlatma ${data.email} adresine gönderildi.` });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy('');
    }
  }

  if (!offer || !quote) {
    return (
      <section className="adminContent">
        <Link to={`/admin/quotes/${id}`} className="adBack"><ArrowLeft aria-hidden="true" />Talebe Dön</Link>
        {message ? <div className={`cmsMessage ${message.type}`}>{message.text}</div> : <div className="adSkeletonList" aria-label="Yükleniyor">{[0, 1, 2].map((i) => <span key={i} />)}</div>}
      </section>
    );
  }

  const totals = offerTotals(offer);
  const copy = offerCopy(offer.language);
  // The representative in the list whose details are on the offer ('' = typed by hand)
  const repId = (team.find((user) => user.name === offer.preparedBy && (user.email || '') === (offer.preparedByEmail || '')) || team.find((user) => user.name === offer.preparedBy))?.id || '';
  const money = (value) => formatMoney(value, offer.currency, offer.language);
  const missingPrice = offer.lines.some((line) => !Number(line.unitPrice));
  const number = offerNumber(quote._id, offer.revision);
  const sentInfo = quote.offer?.sentAt
    ? quote.offer.sentVia === 'whatsapp'
      ? `${formatDate(quote.offer.sentAt, true)} tarihinde WhatsApp ile ${quote.offer.sentTo} numarasına gönderildi`
      : `${formatDate(quote.offer.sentAt, true)} tarihinde ${quote.offer.sentTo} adresine gönderildi`
    : '';
  const reminders = quote.offer?.reminders || [];
  // Only once this proforma has gone to the customer (by e-mail or WhatsApp) and while
  // the offer is still open: a won/lost/closed request has nothing to follow up on
  const canRemind = Boolean(quote.offer?.sentAt) && !quote.outcome;
  // Requests entered by hand may have only a phone number: WhatsApp only
  const hasEmail = Boolean(quote.email);

  return (
    <section className="adminContent adOffer">
      <Link to={`/admin/quotes/${id}`} className="adBack"><ArrowLeft aria-hidden="true" />{quote.company}</Link>

      <header className="adPageHead">
        <div>
          <span className="adEyebrow">Proforma Fatura</span>
          <h1>{number}</h1>
          <p>
            {quote.company} için proforma fatura. Fiyatları ve koşulları siz girersiniz; sağdaki önizleme PDF’in aynısıdır.
            {sentInfo && <><br /><strong>{sentInfo}.</strong> Değişiklik yapıp kaydederseniz yeni revizyon (R{(quote.offer.revision || 1) + 1}) oluşur; bu sürüm ve PDF’i Revizyon Geçmişi’nde saklanır.</>}
          </p>
        </div>
      </header>

      {message && <div className={`cmsMessage ${message.type}`}>{message.text}</div>}

      <OfferHistory quote={quote} onDownload={downloadRevision} onRestore={restoreRevision} busy={busy} />

      <div className="adOfferGrid">
        <div className="adOfferForm">
          {/* Document */}
          <div className="adCard">
            <div className="adCardHead"><h2>Belge</h2></div>
            <div className="adOfferRow">
              <div className="cmsField">
                <span>Belge Dili</span>
                <Dropdown
                  value={offer.language}
                  onChange={changeLanguage}
                  label="Belge Dili"
                  options={LANGS.map((item) => ({ value: item.code, label: item.label }))}
                />
              </div>
              <div className="cmsField">
                <span>Para Birimi</span>
                <Dropdown
                  value={offer.currency}
                  onChange={(currency) => update({ currency })}
                  label="Para Birimi"
                  options={OFFER_CURRENCIES.map((code) => ({ value: code, label: code }))}
                />
              </div>
              <label className="cmsField">
                <span>Geçerlilik Tarihi</span>
                <DateField value={offer.validUntil || ''} onChange={(event) => update({ validUntil: event.target.value })} />
              </label>
            </div>
            <div className="adQuickDates">
              {[15, 30, 60].map((days) => (
                <button key={days} type="button" className="adChip" onClick={() => update({ validUntil: addDays(days) })}>{days} gün</button>
              ))}
            </div>
          </div>

          {/* Sales representative: on the proforma and in the e-mail signature */}
          <div className="adCard">
            <div className="adCardHead">
              <h2>Satış Temsilcisi</h2>
              <span className="adHint">Proformada ve e-postada görünür</span>
            </div>
            <div className="cmsField">
              <span>Kullanıcı listesinden seçin</span>
              <Dropdown
                value={repId}
                onChange={pickRep}
                label="Satış temsilcisi"
                placeholder={offer.preparedBy ? `${offer.preparedBy} (elle girildi)` : 'Seçin…'}
                options={team.map((user) => ({ value: user.id, label: [user.name, user.title].filter(Boolean).join(' – ') }))}
              />
              <small>Ad, unvan, e-posta ve telefon kullanıcı listesinden gelir; yeni proformada o an hazırlayan kişi seçilidir. Bu proforma için aşağıda değiştirebilirsiniz.</small>
            </div>
            <div className="adOfferRow">
              <label className="cmsField">
                <span>Ad Soyad</span>
                <input value={offer.preparedBy} maxLength={120} onChange={(event) => update({ preparedBy: event.target.value })} placeholder="ör. Ayşe Demir" />
              </label>
              <label className="cmsField adOfferWide">
                <span>Unvan</span>
                <input value={offer.preparedByTitle} maxLength={80} onChange={(event) => update({ preparedByTitle: event.target.value })} placeholder="ör. İhracat Satış Temsilcisi" />
              </label>
            </div>
            <div className="adOfferRow">
              <label className="cmsField adOfferWide">
                <span>E-posta</span>
                <input type="email" value={offer.preparedByEmail} maxLength={254} dir="ltr" onChange={(event) => update({ preparedByEmail: event.target.value })} placeholder="ad.soyad@rmaplastik.com" />
              </label>
              <label className="cmsField">
                <span>Telefon</span>
                <input type="tel" value={offer.preparedByPhone} maxLength={40} dir="ltr" onChange={(event) => update({ preparedByPhone: event.target.value })} placeholder="+90 532 000 00 00" />
              </label>
            </div>
            <label className="cmsCheck">
              <input type="checkbox" checked={offer.preparedByWhatsapp !== false} onChange={(event) => update({ preparedByWhatsapp: event.target.checked })} />
              <span>Bu numaradan WhatsApp ile ulaşılabilir (belgede “{copy.phoneWhatsapp}”, e-postada WhatsApp bağlantısı)</span>
            </label>
          </div>

          {/* Lines */}
          <div className="adCard">
            <div className="adCardHead">
              <h2>Ürünler ve fiyatlar</h2>
              <span className="adHint">{offer.lines.length} satır</span>
            </div>

            <datalist id="adOfferModels">
              {modelNames.map((name, position) => (
                // eslint-disable-next-line react/no-array-index-key
                <option key={position} value={name} />
              ))}
            </datalist>

            <ol className="adOfferLines">
              {offer.lines.map((line, index) => (
                // eslint-disable-next-line react/no-array-index-key
                <li key={index}>
                  <div className="adOfferLineHead">
                    <span className="adOfferLineIndex">{index + 1}</span>
                    <input className="adOfferName" value={line.name} maxLength={200} placeholder="Ürün / hizmet adı veya model kodu (ör. RSM 24000)" aria-label="Ürün adı" list="adOfferModels" onFocus={(event) => { nameBeforeEdit.current = event.target.value; }} onBlur={() => fillDetails(index, nameBeforeEdit.current)} onChange={(event) => updateLine(index, { name: event.target.value })} />
                    <span className="adOfferLineTools">
                      <button type="button" className="adIconButton" onClick={() => moveLine(index, -1)} disabled={index === 0} aria-label="Yukarı">↑</button>
                      <button type="button" className="adIconButton" onClick={() => moveLine(index, 1)} disabled={index === offer.lines.length - 1} aria-label="Aşağı">↓</button>
                      <button type="button" className="adIconButton danger" onClick={() => update({ lines: offer.lines.filter((_, position) => position !== index) })} disabled={offer.lines.length === 1} aria-label="Satırı sil"><Trash2 aria-hidden="true" /></button>
                    </span>
                  </div>
                  <input className="adOfferDetails" value={line.details} maxLength={600} placeholder="Açıklama (ölçü, renk, aksesuar…)" aria-label="Açıklama" onChange={(event) => updateLine(index, { details: event.target.value })} />
                  <div className="adOfferNumbers">
                    <label><span>Miktar</span><input type="number" min="0" step="any" value={line.quantity} onChange={(event) => updateLine(index, { quantity: event.target.value })} /></label>
                    <label><span>Birim</span><input value={line.unit} maxLength={20} placeholder={copy.unit} onChange={(event) => updateLine(index, { unit: event.target.value.replace(/[0-9]/g, '') })} /></label>
                    <label><span>Birim fiyat ({offer.currency})</span><input type="number" min="0" step="any" value={line.unitPrice} className={!Number(line.unitPrice) ? 'empty' : ''} onChange={(event) => updateLine(index, { unitPrice: event.target.value })} /></label>
                    <label><span>İskonto %</span><input type="number" min="0" max="100" step="any" value={line.discount} onChange={(event) => updateLine(index, { discount: event.target.value })} /></label>
                    <label><span>Piyasa Fiyatı (ort.)</span><input type="number" min="0" step="any" value={line.marketPrice} onChange={(event) => updateLine(index, { marketPrice: event.target.value })} /></label>
                    <span className="adOfferAmount"><small>Tutar</small><strong dir="ltr">{money(totals.lines[index])}</strong></span>
                  </div>
                </li>
              ))}
            </ol>

            <button type="button" className="cmsButton adOfferAdd" onClick={() => update({ lines: [...offer.lines, emptyLine(offer.language)] })}>
              <Plus aria-hidden="true" />
              Satır ekle (ürün, nakliye, kalıp…)
            </button>

            <div className="adOfferVat">
              <span>KDV</span>
              <div className="adQuickDates">
                <button type="button" className={`adChip ${totals.hasVat ? 'active' : ''}`} onClick={() => update({ vatRate: VAT_RATE })}>KDV'li %{totals.hasVat ? offer.vatRate : VAT_RATE}</button>
                <button type="button" className={`adChip ${totals.hasVat ? '' : 'active'}`} onClick={() => update({ vatRate: null })}>KDV'siz</button>
              </div>
            </div>

            <dl className="adOfferTotals">
              {totals.hasVat && <div><dt>Ara Toplam</dt><dd dir="ltr">{money(totals.subtotal)}</dd></div>}
              {totals.hasVat && <div><dt>KDV %{offer.vatRate}</dt><dd dir="ltr">{money(totals.vat)}</dd></div>}
              <div className="grand"><dt>Genel Toplam</dt><dd dir="ltr">{money(totals.total)}</dd></div>
            </dl>
          </div>

          {/* Terms */}
          <div className="adCard">
            <div className="adCardHead"><h2>Ticari Koşullar</h2><span className="adHint">Boş bırakılanlar belgede görünmez</span></div>
            {offer.language !== 'tr' && (offer.notes || offer.terms) && (
              <div className="adOfferTranslate">
                {autoTranslate ? (
                  <>
                    <p className="adHint">Notları ve genel koşulları Türkçe yazdıysanız belge diline çevirebilirsiniz; çeviri kontrolünüz için alanlara yazılır, kaydetmeden önce okuyun.</p>
                    <button type="button" className="cmsButton" onClick={translateTexts} disabled={Boolean(busy)}>
                      <Languages aria-hidden="true" />
                      {busy === 'translate' ? 'Çevriliyor…' : `${offer.language === 'en' ? 'İngilizceye' : 'Arapçaya'} çevir`}
                    </button>
                  </>
                ) : (
                  <>
                    <p className="adHint">Türkçe yazdığınız metni Google Çeviri’de {offer.language === 'en' ? 'İngilizceye' : 'Arapçaya'} çevrilmiş olarak açın, çeviriyi kopyalayıp aşağıdaki alana yapıştırın.</p>
                    <span className="adOfferTranslateLinks">
                      {[['notes', 'Notları çevir'], ['terms', 'Genel koşulları çevir']].filter(([key]) => String(offer[key] || '').trim()).map(([key, label]) => (
                        <a key={key} className="cmsButton" href={googleTranslateUrl(offer[key], offer.language)} target="_blank" rel="noopener noreferrer">
                          <Languages aria-hidden="true" />
                          {label}
                        </a>
                      ))}
                    </span>
                  </>
                )}
              </div>
            )}
            <div className="adOfferRow">
              <div className="cmsField">
                <span>Teslim şekli (Incoterm)</span>
                <Dropdown
                  value={offer.incoterm}
                  onChange={(incoterm) => update({ incoterm })}
                  label="Teslim şekli (Incoterm)"
                  options={[{ value: '', label: '—' }, ...INCOTERMS.map((code) => ({ value: code, label: code }))]}
                />
              </div>
              <label className="cmsField adOfferWide">
                <span>Teslim Yeri</span>
                <input value={offer.deliveryPlace} maxLength={160} placeholder="ör. Mersin fabrika / Mersin Limanı" onChange={(event) => update({ deliveryPlace: event.target.value })} />
              </label>
            </div>
            <label className="cmsField">
              <span>Teslim Süresi</span>
              <input value={offer.deliveryTime} maxLength={160} placeholder="ör. Sipariş onayından sonra … iş günü" onChange={(event) => update({ deliveryTime: event.target.value })} />
            </label>
            <label className="cmsField">
              <span>Ödeme Koşulları</span>
              <input value={offer.paymentTerms} maxLength={300} placeholder="ör. %… peşin, kalanı yüklemeden önce" onChange={(event) => update({ paymentTerms: event.target.value })} />
            </label>
            <label className="cmsField">
              <span>Notlar (belgede ve e-postada görünür)</span>
              <textarea rows={3} value={offer.notes} maxLength={2000} onChange={(event) => update({ notes: event.target.value })} />
            </label>
            <label className="cmsField">
              <span>Genel Koşullar</span>
              <textarea rows={4} value={offer.terms} maxLength={10000} onChange={(event) => update({ terms: event.target.value })} />
              <small>
                Belge diline göre varsayılan metin gelir (Türkçe / İngilizce / Arapça); metinleri ve banka bilgilerini <Link to="/admin/settings">Site ayarları → Proforma fatura</Link> bölümünden girin.
                {offer.language !== 'tr' && !defaultOfferTerms(settings, offer.language) && <strong> Bu dil için varsayılan genel koşul metni girilmemiş.</strong>}
              </small>
            </label>
          </div>
        </div>

        <aside className="adOfferPreview">
          <div className="adOfferActions">
            <button type="button" className="cmsButton" onClick={save} disabled={Boolean(busy)}>
              <Save aria-hidden="true" />
              {busy === 'save' ? 'Kaydediliyor…' : dirty || !quote.offer ? 'Kaydet' : 'Kaydedildi'}
            </button>
            <button type="button" className="cmsButton cmsButtonInfo" onClick={download} disabled={Boolean(busy)}>
              <Download aria-hidden="true" />
              {busy === 'pdf' ? 'Hazırlanıyor…' : 'PDF İndir'}
            </button>
            <button
              type="button"
              className="cmsButton cmsButtonPrimary"
              onClick={() => setConfirmSend(true)}
              disabled={Boolean(busy) || !hasEmail}
              title={hasEmail ? undefined : 'Bu talepte müşterinin e-posta adresi yok; WhatsApp’tan gönderin.'}
            >
              <Mail aria-hidden="true" />
              {busy === 'send' ? 'Gönderiliyor…' : 'Müşteriye Gönder'}
            </button>
            <button type="button" className="cmsButton adWhatsappButton" onClick={() => { setWaPhone(quote.phone || ''); setConfirmWhatsapp(true); }} disabled={Boolean(busy)}>
              <MessageCircle aria-hidden="true" />
              {busy === 'whatsapp' ? 'Hazırlanıyor…' : 'WhatsApp’tan Gönder'}
            </button>
            {canRemind && (
              <button
                type="button"
                className="cmsButton"
                onClick={() => {
                  const byWhatsapp = quote.offer?.sentVia === 'whatsapp' || !hasEmail;
                  setRemindVia(byWhatsapp ? 'whatsapp' : 'email');
                  setWaPhone(byWhatsapp && quote.offer?.sentTo ? quote.offer.sentTo : quote.phone || '');
                  setConfirmRemind(true);
                }}
                disabled={Boolean(busy) || dirty}
                title={dirty ? 'Kaydedilmemiş değişiklik var: hatırlatma, gönderilmiş proforma içindir' : undefined}
              >
                <Bell aria-hidden="true" />
                {busy === 'remind' ? 'Gönderiliyor…' : `Hatırlatma Gönder${reminders.length ? ` (${reminders.length + 1}.)` : ''}`}
              </button>
            )}
          </div>

          {missingPrice && <p className="adOfferWarn">Fiyatı girilmemiş satır var (0 olarak görünür).</p>}
          {!hasEmail && <p className="adHint">Bu talepte müşterinin e-posta adresi yok: proformayı ve hatırlatmayı WhatsApp’tan gönderebilir ya da PDF’i indirebilirsiniz.</p>}

          {reminders.length > 0 && (
            <p className="adHint">
              Hatırlatma geçmişi: {reminders.map((item, index) => (
                <span key={index}>
                  {index > 0 && ', '}
                  {formatDate(item.sentAt, true)}{item.kind === 'manual' ? ` (${[item.via === 'whatsapp' ? 'WhatsApp' : '', item.by || 'elle'].filter(Boolean).join(', ')})` : ' (otomatik)'}
                </span>
              ))}
            </p>
          )}

          {confirmSend && (
            <div className="adOfferConfirm" role="alertdialog" aria-label="Proformayı gönder">
              <p>
                <strong>{number}</strong> PDF olarak <strong>{quote.email}</strong> adresine gönderilecek
                {dirty ? ' (önce kaydedilecek)' : ''}. Toplam: <strong dir="ltr">{money(totals.total)}</strong>
                {matchedProducts.length > 0 && (
                  <> Ayrıca tanınan {matchedProducts.length} ürün için teknik çizim ve teknik föy otomatik eklenecek: {matchedProducts.map(({ row }) => row.code).join(', ')}.</>
                )}
              </p>
              <div>
                <button type="button" className="cmsButton" onClick={() => setConfirmSend(false)}>Vazgeç</button>
                <button type="button" className="cmsButton cmsButtonPrimary" onClick={send}>Gönder</button>
              </div>
            </div>
          )}

          {confirmRemind && (
            <div className="adOfferConfirm" role="alertdialog" aria-label="Hatırlatma gönder">
              <div className="adRemindVia" role="radiogroup" aria-label="Hatırlatma kanalı">
                <button type="button" role="radio" aria-checked={remindVia === 'email'} className={`cmsButton${remindVia === 'email' ? ' cmsButtonPrimary' : ''}`} onClick={() => setRemindVia('email')} disabled={!hasEmail} title={hasEmail ? undefined : 'Müşterinin e-posta adresi yok'}>
                  <Mail aria-hidden="true" />
                  E-posta
                </button>
                <button type="button" role="radio" aria-checked={remindVia === 'whatsapp'} className={`cmsButton adWhatsappButton${remindVia === 'whatsapp' ? ' cmsButtonPrimary' : ''}`} onClick={() => setRemindVia('whatsapp')}>
                  <MessageCircle aria-hidden="true" />
                  WhatsApp
                </button>
              </div>
              {remindVia === 'email' ? (
                <p>
                  <strong>{quote.email}</strong> adresine, teklifimizin hâlâ yanıt beklediğini hatırlatan kısa bir
                  e-posta (proforma PDF’i{matchedProducts.length > 0 ? ', teknik çizim ve teknik föyler' : ''} tekrar ekli) gönderilecek.
                  {reminders.length > 0 && ` Bu, bu teklif için ${reminders.length + 1}. hatırlatma olacak.`}
                </p>
              ) : (
                <>
                  <p>
                    Teklifimizin hâlâ yanıt beklediğini hatırlatan kısa bir mesaj, proforma{matchedProducts.length > 0 ? ', teknik çizim ve teknik föyler' : ''} için
                    yeni bir indirme bağlantısıyla (30 gün geçerli; önceki bağlantı da bu süre boyunca çalışır) kendi WhatsApp’ınızda hazır açılır.
                    {reminders.length > 0 && ` Bu, bu teklif için ${reminders.length + 1}. hatırlatma olacak.`}
                  </p>
                  <label className="cmsField">
                    <span>Müşterinin WhatsApp numarası</span>
                    <input type="tel" dir="ltr" value={waPhone} maxLength={40} placeholder="+90 532 000 00 00" onChange={(event) => setWaPhone(event.target.value)} />
                    <small>{whatsappNumber(waPhone) ? `WhatsApp’ta açılacak numara: +${whatsappNumber(waPhone)}` : 'Yurt dışı numaraları ülke koduyla girin (ör. +44 …).'}</small>
                  </label>
                  <details>
                    <summary>Mesajın önizlemesi</summary>
                    <WhatsappPreview
                      rtl={offer.language === 'ar'}
                      text={whatsappReminderMessage(quote, { ...offer, sentAt: quote.offer?.sentAt, reminders }, {
                        url: `${offerFilesUrl('')}…`,
                        extra: matchedProducts.length > 0,
                        previousCount: reminders.length,
                        company: { phone: company.phone, website: company.website },
                      })}
                    />
                    <small>İndirme bağlantısı “Hazırla”ya basınca oluşturulur.</small>
                  </details>
                </>
              )}
              <div>
                <button type="button" className="cmsButton" onClick={() => setConfirmRemind(false)}>Vazgeç</button>
                <button type="button" className="cmsButton cmsButtonPrimary" onClick={remind} disabled={dirty || (remindVia === 'whatsapp' && !whatsappNumber(waPhone))}>
                  {remindVia === 'whatsapp' ? 'Hazırla' : 'Gönder'}
                </button>
              </div>
            </div>
          )}

          {confirmWhatsapp && (
            <div className="adOfferConfirm" role="alertdialog" aria-label="WhatsApp’tan gönder">
              <p>
                <strong>{number}</strong>{dirty ? ' (önce kaydedilecek)' : ''} ve ekleri{matchedProducts.length > 0 ? ' (teknik çizim ve teknik föy dahil)' : ''} için
                müşteriye özel bir indirme bağlantısı oluşturulacak (30 gün geçerli). Ardından kendi WhatsApp’ınızda müşterinin sohbeti,
                mesaj hazır yazılmış olarak açılır. Toplam: <strong dir="ltr">{money(totals.total)}</strong>
              </p>
              <label className="cmsField">
                <span>Müşterinin WhatsApp numarası</span>
                <input type="tel" dir="ltr" value={waPhone} maxLength={40} placeholder="+90 532 000 00 00" onChange={(event) => setWaPhone(event.target.value)} />
                <small>{whatsappNumber(waPhone) ? `WhatsApp’ta açılacak numara: +${whatsappNumber(waPhone)}` : 'Yurt dışı numaraları ülke koduyla girin (ör. +44 …).'}</small>
              </label>
              <details>
                <summary>Mesajın önizlemesi</summary>
                <WhatsappPreview
                  rtl={offer.language === 'ar'}
                  text={whatsappOfferMessage(quote, offer, {
                    url: `${offerFilesUrl('')}…`,
                    extra: matchedProducts.length > 0,
                    reference: quoteReference(quote._id),
                    company: { phone: company.phone, website: company.website },
                  })}
                />
                <small>İndirme bağlantısı “Hazırla”ya basınca oluşturulur.</small>
              </details>
              <div>
                <button type="button" className="cmsButton" onClick={() => setConfirmWhatsapp(false)}>Vazgeç</button>
                <button type="button" className="cmsButton cmsButtonPrimary" onClick={sendWhatsapp} disabled={!whatsappNumber(waPhone)}>Hazırla</button>
              </div>
            </div>
          )}

          {waShare && (
            <div className="adOfferConfirm adWhatsappReady" role="status">
              <p>
                <strong>{waShare.kind === 'reminder' ? 'WhatsApp hatırlatması hazır.' : 'WhatsApp mesajı hazır.'}</strong> “WhatsApp’ı Aç”a basınca kendi WhatsApp’ınızda <strong dir="ltr">+{waShare.phone}</strong> ile
                sohbet açılır; mesajı kontrol edip gönderin. Müşteri belgeleri mesajdaki bağlantıdan indirir.
              </p>
              <div>
                <a className="cmsButton cmsButtonPrimary adWhatsappButton" href={waShare.link} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden="true" />
                  WhatsApp’ı Aç
                </a>
                {waShare.files && (
                  <button type="button" className="cmsButton" onClick={shareWhatsappFiles}>
                    <Share2 aria-hidden="true" />
                    Dosyaları Paylaş
                  </button>
                )}
                <button type="button" className="cmsButton" onClick={copyWhatsappText}>
                  <Copy aria-hidden="true" />
                  Mesajı Kopyala
                </button>
                <a className="cmsButton" href={waShare.url} target="_blank" rel="noopener noreferrer">Bağlantıyı Gör</a>
                <button type="button" className="cmsButton" onClick={() => setWaShare(null)}>Kapat</button>
              </div>
              <WhatsappPreview text={waShare.text} rtl={waShare.rtl} />
            </div>
          )}

          {/* At least one A4 page tall: the preview page keeps the signature at its foot */}
          <div className="adOfferPaper" ref={paperRef} style={{ height: `${Math.ceil(Math.max(docRef.current?.offsetHeight || 0, 1123) * scale)}px` }}>
            <div className="adOfferScale" style={{ transform: `scale(${scale})` }} aria-hidden="true">
              <OfferDocument quote={quote} offer={offer} company={company} />
            </div>
          </div>

          {/* Full-size copy drawn into the PDF (off screen) */}
          <div className="adOfferCapture" aria-hidden="true">
            <OfferDocument ref={docRef} quote={quote} offer={offer} company={company} />
          </div>

          {/* One hidden datasheet per recognised product, captured the same way when sending */}
          <div className="adOfferCapture" aria-hidden="true">
            {matchedProducts.map(({ family, row }) => (
              <DatasheetDocument
                key={`${family.id}|${row.code}`}
                ref={(node) => { datasheetRefs.current[`${family.id}|${row.code}`] = node; }}
                family={family}
                row={row}
                lang={offer.language}
                t={datasheetT}
              />
            ))}
          </div>
        </aside>
      </div>
    </section>
  );
}
