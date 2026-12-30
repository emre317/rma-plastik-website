import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle, ArrowLeft, Building2, Check, FileText, LayoutGrid, Minus, Package, Plus, Search, Trash2, X,
} from 'lucide-react';

import useAdminApi from '../../hooks/useAdminApi';
import usePageTitle from '../../hooks/usePageTitle';
import useModelQuote from '../../hooks/useModelQuote';
import { loadLanguage } from '../../i18n';
import { createManualQuote, getQuoteAssignees, lookupQuoteCustomers } from '../../services/adminApi';
import { getAdminUser, notifyQuotesChanged } from '../../services/adminAuth';
import portfolio from '../../data/productPortfolio';
import { familyText } from '../../data/productTables';
import { COUNTRY_CODES, countryNameTr, countryOptions } from '../../data/countries';
import {
  DESIGN_INPUTS, QUOTE_NEEDS, STORED_PRODUCTS, TANK_GROUPS, TR_PROVINCES, storedProduct,
} from '../../data/quoteForm';
import { MANUAL_QUOTE_SOURCES } from '../../data/quoteSources';
import {
  LANGUAGE_LABELS, formatDate, quoteReference, statusLabel, statusTone, todayValue,
} from '../../components/admin/quoteStatus';
import Dropdown from '../../components/ui/Dropdown';
import DateField from '../../components/ui/DateField';

/*
  Teklif Talepleri → Yeni Talep: a request sales took by phone, e-mail,
  WhatsApp, at a fair, a factory visit or from a dealer. Saved like a site
  request (server: createManualQuote), without e-mailing anyone; the e-mail
  address is optional when there is a phone number. The products are chosen
  the way the site's quote form chooses them (group → model, the catalogue
  picker, what is stored in the tank, custom part, needs), so the request
  reads the same as one from the site and the proforma recognises the
  models (drawings and datasheets are attached).
*/

const STATUSES = ['new', 'reviewing', 'contacted'];

const addDays = (days) => {
  const date = new Date(`${todayValue()}T12:00:00+03:00`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const normalize = (value) => String(value || '')
  .toLocaleLowerCase('tr')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

const digits = (value) => String(value || '').replace(/\D/g, '');

// Family id -> product group id (picked models carry "family|code" in `ref`)
const FAMILY_GROUP = Object.fromEntries(portfolio.flatMap((group) => group.families.map((family) => [family, group.id])));
const CUSTOM = 'Custom Requirement';
const PAGE = 24;

// Turkish country name (saved on earlier requests) -> code
let countryCodes = null;
function countryCode(name) {
  if (!name) return '';
  countryCodes ||= Object.fromEntries(COUNTRY_CODES.map((code) => [countryNameTr(code).toLocaleLowerCase('tr'), code]));
  return countryCodes[String(name).trim().toLocaleLowerCase('tr')] || '';
}
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export default function AdminQuoteNew() {
  usePageTitle('Yeni Teklif Talebi');
  const call = useAdminApi();
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const tr = i18n.getFixedT('tr');
  const quoteFor = useModelQuote();
  const me = getAdminUser()?.name || '';

  const [form, setForm] = useState({
    source: '',
    receivedAt: todayValue(),
    company: '',
    name: '',
    phone: '',
    email: '',
    country: 'TR',
    language: 'tr',
    // Products, as on the site's quote form
    group: '',
    capacity: '',
    quantity: '',
    storedKey: '',
    storedDetail: '',
    density: '',
    temperature: '',
    customSpec: '',
    designInput: '',
    needs: [],
    deliveryCity: '',
    deliveryAddress: '',
    message: '',
    assignee: me,
    status: 'reviewing',
    followUpAt: addDays(3),
  });
  const [items, setItems] = useState([]);
  const [capacityOther, setCapacityOther] = useState(false);
  const [addressOpen, setAddressOpen] = useState(false);
  const [assignees, setAssignees] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [touched, setTouched] = useState(false);

  // Customer suggestions (company field) and open requests of the same customer
  const [suggestions, setSuggestions] = useState([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [picked, setPicked] = useState(false);
  const [openQuotes, setOpenQuotes] = useState([]);
  const suggestRef = useRef(null);

  // Catalogue picker ("Katalogdan Seç"), as on the site
  const [picker, setPicker] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerGroup, setPickerGroup] = useState('all');
  const [pickerLimit, setPickerLimit] = useState(PAGE);
  const pickerRef = useRef(null);

  const update = (changes) => setForm((current) => ({ ...current, ...changes }));

  useEffect(() => {
    call(getQuoteAssignees).then((response) => setAssignees(Array.isArray(response.users) ? response.users : [])).catch(() => {});
  }, [call]);

  const companyQuery = useDebounced(form.company);
  useEffect(() => {
    if (picked || companyQuery.trim().length < 2) {
      setSuggestions([]);
      return undefined;
    }
    let cancelled = false;
    call(lookupQuoteCustomers, { q: companyQuery.trim() })
      .then((response) => { if (!cancelled) setSuggestions(response.data || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [call, companyQuery, picked]);

  const contactKey = useDebounced(`${form.email.trim()}|${digits(form.phone)}|${form.company.trim()}`, 500);
  useEffect(() => {
    const [email, phone, company] = contactKey.split('|');
    if (!EMAIL_PATTERN.test(email) && phone.length < 7 && company.length < 2) {
      setOpenQuotes([]);
      return undefined;
    }
    let cancelled = false;
    call(lookupQuoteCustomers, {
      email: EMAIL_PATTERN.test(email) ? email : '',
      phone: phone.length >= 7 ? phone : '',
      company: company.length >= 2 ? company : '',
    })
      .then((response) => { if (!cancelled) setOpenQuotes(response.data || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [call, contactKey]);

  // Closing the suggestion lists on an outside click
  useEffect(() => {
    const close = (event) => {
      if (suggestRef.current && !suggestRef.current.contains(event.target)) setSuggestOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  function pickCustomer(customer) {
    setPicked(true);
    setSuggestOpen(false);
    update({
      company: customer.company,
      name: customer.name || form.name,
      phone: customer.phone || form.phone,
      email: customer.email || form.email,
      country: countryCode(customer.country) || form.country,
      language: customer.language || form.language,
    });
  }

  const groupTitle = (id) => tr(`productExplorer.items.${id}.title`);
  const familyTitle = (family) => familyText(family, 'title', 'tr', tr);
  const countries = useMemo(() => countryOptions('tr'), []);

  // Every catalogue model, by product group (as in the site's picker)
  const catalogue = useMemo(() => portfolio.flatMap((group) => group.members.flatMap((family) => family.rows.map((row) => ({
    group: group.id,
    search: normalize(`${row.code} ${typeof row.volume === 'number' ? row.volume : ''}`).replace(/\s/g, ''),
    family,
    row,
  })))), []);
  const pickerGroups = portfolio.filter((group) => !group.custom && group.models > 0);

  const pickerResults = useMemo(() => {
    const needle = normalize(pickerQuery.replace(/\s*l(itre)?$/i, '')).replace(/\s/g, '');
    return catalogue.filter((entry) => (pickerGroup === 'all' || entry.group === pickerGroup) && (!needle || entry.search.includes(needle)));
  }, [catalogue, pickerGroup, pickerQuery]);

  useEffect(() => {
    if (picker) pickerRef.current?.focus();
  }, [picker]);

  const toItem = (family, row, quantity = 1) => {
    const product = quoteFor(family, row, form.language);
    return {
      name: product.name,
      ref: product.ref,
      code: product.code,
      details: product.summary.join(' · ').slice(0, 600),
      image: product.image,
      capacity: product.capacity,
      quantity,
    };
  };
  const inList = (ref) => items.some((item) => item.ref === ref);

  function toggleModel(family, row) {
    const item = toItem(family, row);
    setItems((current) => (current.some((entry) => entry.ref === item.ref)
      ? current.filter((entry) => entry.ref !== item.ref)
      : [...current, item]));
  }

  // The chosen request language changed: keep already-added catalogue models'
  // stored name/details in step with it (the picker's own labels stay Turkish)
  useEffect(() => {
    let cancelled = false;
    // The language's texts first, otherwise the labels stay Turkish
    loadLanguage(form.language).then(() => {
      if (cancelled) return;
      setItems((current) => current.map((item) => {
        if (!item.ref) return item;
        const [familyId, code] = item.ref.split('|');
        const entry = catalogue.find((candidate) => candidate.family.id === familyId && candidate.row.code === code);
        if (!entry) return item;
        const product = quoteFor(entry.family, entry.row, form.language);
        return { ...item, name: product.name, details: product.summary.join(' · ').slice(0, 600) };
      }));
    }).catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.language]);

  // Group of the form (or the list): which questions apply
  const chosenGroup = form.group === CUSTOM ? 'custom' : form.group;
  const groups = items.length
    ? [...new Set(items.map((item) => FAMILY_GROUP[String(item.ref || '').split('|')[0]]).filter(Boolean))]
    : chosenGroup ? [chosenGroup] : [];
  const showTank = !groups.length || groups.some((id) => TANK_GROUPS.includes(id));
  const showCustom = groups.includes('custom');
  const stored = storedProduct(form.storedKey);
  const showProperties = showTank && stored && stored.properties !== 'hidden';

  // Models of the chosen group: picking one puts it on the list
  const groupModels = !items.length && chosenGroup && chosenGroup !== 'custom'
    ? catalogue.filter((entry) => entry.group === chosenGroup)
    : [];
  const modelPicker = groupModels.length > 0 && !capacityOther;

  function chooseModel(value) {
    if (value === '__other') {
      setCapacityOther(true);
      return;
    }
    const entry = groupModels.find(({ family, row }) => `${family.id}|${row.code}` === value);
    if (!entry) return;
    setItems([toItem(entry.family, entry.row, Math.max(1, Number(form.quantity) || 1))]);
    update({ capacity: '', quantity: '' });
  }

  function chooseGroup(value) {
    setCapacityOther(false);
    update({ group: value, capacity: '', quantity: '' });
  }

  function chooseCountry(code) {
    setForm((current) => ({
      ...current,
      country: code,
      // A province picked for Türkiye does not fit another country
      deliveryCity: current.country === 'TR' && code !== 'TR' && TR_PROVINCES.includes(current.deliveryCity) ? '' : current.deliveryCity,
    }));
  }

  const toggleNeed = (key) => setForm((current) => ({
    ...current,
    needs: current.needs.includes(key) ? current.needs.filter((item) => item !== key) : [...current.needs, key],
  }));

  const setQuantity = (index, quantity) => setItems((current) => current.map((item, i) => (i === index ? { ...item, quantity: Math.min(99999, Math.max(1, Math.round(Number(quantity) || 1))) } : item)));
  const removeItem = (index) => setItems((current) => current.filter((_, i) => i !== index));

  const pieces = items.reduce((sum, item) => sum + item.quantity, 0);
  const sourceLabel = MANUAL_QUOTE_SOURCES.find((item) => item.id === form.source)?.label || '';

  const problems = {
    source: !form.source ? 'Talebin nereden geldiğini seçin.' : '',
    company: !form.company.trim() ? 'Firma adını girin (bireysel müşteride kişinin adı).' : '',
    name: !form.name.trim() ? 'Görüşülen kişinin adını girin.' : '',
    contact: !form.phone.trim() && !form.email.trim() ? 'Telefon veya e-postadan en az birini girin.' : '',
    phone: form.phone.trim() && digits(form.phone).length < 7 ? 'Telefon numarası eksik görünüyor.' : '',
    email: form.email.trim() && !EMAIL_PATTERN.test(form.email.trim()) ? 'E-posta adresi geçersiz.' : '',
    receivedAt: form.receivedAt > todayValue() ? 'Talep tarihi ileri bir gün olamaz.' : '',
    products: !items.length && !form.group ? 'Ürün grubunu seçin veya katalogdan model ekleyin.' : '',
    storedDetail: showTank && stored?.detailRequired && !form.storedDetail.trim() ? 'Depolanacak ürünün adını yazın.' : '',
  };
  const firstProblem = Object.values(problems).find(Boolean);
  const show = (key) => touched && problems[key];

  async function submit(next) {
    setTouched(true);
    setError('');
    if (firstProblem) return;

    setBusy(next);
    setError('');

    try {
      // The same fields the site's quote form sends
      const single = items.length === 1 ? items[0] : null;
      const productFields = items.length
        ? {
            product: single ? single.name : `${items.length} ürün: ${items.map((item) => item.code || item.name).join(', ')}`.slice(0, 150),
            capacity: single?.capacity || '',
            productDetails: single?.details || '',
            productImage: single?.image || '',
            items: items.map(({ name, details, image, quantity }) => ({ name, details, image, quantity })),
          }
        : {
            product: form.group === CUSTOM ? CUSTOM : groupTitle(form.group),
            capacity: form.capacity.trim(),
            quantity: form.quantity,
            items: [],
          };

      const response = await call(createManualQuote, {
        source: form.source,
        receivedAt: form.receivedAt,
        company: form.company.trim(),
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        country: form.country ? countryNameTr(form.country) : '',
        language: form.language,
        ...productFields,
        storedProduct: showTank && stored
          ? [tr(`contact.stored.${form.storedKey}`), stored.detail ? form.storedDetail.trim() : ''].filter(Boolean).join(' – ').slice(0, 200)
          : '',
        density: showProperties ? form.density.trim() : '',
        temperature: showProperties ? form.temperature.trim() : '',
        customSpec: showCustom ? form.customSpec.trim() : '',
        designInput: showCustom ? form.designInput : '',
        needs: form.needs,
        deliveryCity: form.deliveryCity.trim(),
        deliveryAddress: form.deliveryAddress.trim(),
        message: form.message,
        assignee: form.assignee,
        status: form.status,
        followUpAt: form.followUpAt,
      });
      notifyQuotesChanged();
      const id = response.data._id;
      navigate(next === 'offer' ? `/admin/quotes/${id}/offer` : `/admin/quotes/${id}`, {
        state: { notice: `${quoteReference(id)} numaralı talep oluşturuldu.` },
      });
    } catch (err) {
      setError(err.message);
      setBusy('');
    }
  }

  return (
    <section className="adminContent adQuoteNew">
      <Link to="/admin/quotes" className="adBack"><ArrowLeft aria-hidden="true" />Teklif Talepleri</Link>

      <header className="adPageHead">
        <div>
          <span className="adEyebrow">Satış</span>
          <h1>Yeni Teklif Talebi</h1>
          <p>Telefonla, e-postayla, WhatsApp’tan, fuarda, fabrika ziyaretinde ya da bayiden gelen talebi kaydedin. Müşteriye e-posta gönderilmez; talep listeye okunmuş olarak eklenir.</p>
        </div>
      </header>

      {(error || (touched && firstProblem)) && <div className="cmsMessage error" role="alert">{error || firstProblem}</div>}

      <div className="adOfferGrid adQnGrid">
        <div className="adOfferForm">
          {/* 1. Source */}
          <div className={`adCard ${show('source') ? 'adQnInvalid' : ''}`}>
            <div className="adCardHead">
              <h2><span className="adQnStep">1</span>Talep Kaynağı</h2>
              <span className="adHint">Müşteri size nereden ulaştı?</span>
            </div>
            <div className="adQnSources" role="radiogroup" aria-label="Talep kaynağı">
              {MANUAL_QUOTE_SOURCES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={form.source === item.id}
                  className={`adChip ${form.source === item.id ? 'active' : ''}`}
                  onClick={() => update({ source: item.id })}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {show('source') && <small className="adQnError">{problems.source}</small>}
            <div className="adOfferRow">
              <label className="cmsField">
                <span>Talep tarihi</span>
                <DateField value={form.receivedAt} max={todayValue()} onChange={(event) => update({ receivedAt: event.target.value || todayValue() })} />
                {show('receivedAt') ? <small className="adQnError">{problems.receivedAt}</small> : <small>Müşterinin talebi ilettiği gün; raporlarda bu tarih kullanılır.</small>}
              </label>
            </div>
          </div>

          {/* 2. Customer */}
          <div className="adCard">
            <div className="adCardHead">
              <h2><span className="adQnStep">2</span>Müşteri</h2>
              <span className="adHint">Kayıtlı müşteriler yazarken önerilir</span>
            </div>

            <div className="adOfferRow">
              <div className="cmsField adOfferWide adQnSuggest" ref={suggestRef}>
                <label htmlFor="qn-company">Firma <em>*</em></label>
                <div className="adQnInput">
                  <Building2 aria-hidden="true" />
                  <input
                    id="qn-company"
                    value={form.company}
                    maxLength={150}
                    autoComplete="off"
                    placeholder="Firma adı, kişi, e-posta veya telefonla arayın"
                    aria-invalid={Boolean(show('company'))}
                    aria-autocomplete="list"
                    onFocus={() => setSuggestOpen(true)}
                    onChange={(event) => { setPicked(false); setSuggestOpen(true); update({ company: event.target.value }); }}
                  />
                </div>
                {suggestOpen && suggestions.length > 0 && (
                  <ul className="adQnMenu" role="listbox" aria-label="Kayıtlı müşteriler">
                    {suggestions.map((customer) => (
                      <li key={`${customer.email}|${customer.phone}|${customer.company}`}>
                        <button type="button" role="option" aria-selected="false" onClick={() => pickCustomer(customer)}>
                          <strong>{customer.company}</strong>
                          <small>{[customer.name, customer.email, customer.phone, customer.country].filter(Boolean).join(' · ')}</small>
                          <em>{customer.quotes} talep{customer.open ? ` · ${customer.open} açık` : ''} · son {formatDate(customer.lastAt)}</em>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {show('company') && <small className="adQnError">{problems.company}</small>}
              </div>
              <label className="cmsField">
                <span>Kişi <em>*</em></span>
                <input value={form.name} maxLength={120} aria-invalid={Boolean(show('name'))} onChange={(event) => update({ name: event.target.value })} placeholder="Ad Soyad" />
                {show('name') && <small className="adQnError">{problems.name}</small>}
              </label>
            </div>

            <div className="adOfferRow">
              <label className="cmsField">
                <span>Telefon</span>
                <input type="tel" dir="ltr" value={form.phone} maxLength={40} aria-invalid={Boolean(show('phone') || show('contact'))} onChange={(event) => update({ phone: event.target.value })} placeholder="+90 532 000 00 00" />
                {show('phone') && <small className="adQnError">{problems.phone}</small>}
              </label>
              <label className="cmsField">
                <span>E-posta <small className="adQnOptional">(opsiyonel)</small></span>
                <input type="email" dir="ltr" value={form.email} maxLength={254} aria-invalid={Boolean(show('email') || show('contact'))} onChange={(event) => update({ email: event.target.value })} placeholder="ornek@firma.com" />
                {show('email') && <small className="adQnError">{problems.email}</small>}
              </label>
              <div className="cmsField">
                <span>Ülke</span>
                <Dropdown
                  value={form.country}
                  onChange={chooseCountry}
                  options={countries.map((item) => ({ value: item.code, label: item.name }))}
                  placeholder="Ülke seçin"
                  label="Ülke"
                  searchable
                  searchPlaceholder="Ülke ara…"
                />
              </div>
            </div>
            {show('contact') ? (
              <small className="adQnError">{problems.contact}</small>
            ) : (
              <small className="adQnNote">Telefon veya e-postadan biri yeterli. E-postası olmayan müşteriye proforma ve hatırlatma WhatsApp’tan gönderilir.</small>
            )}

            <div className="cmsField adQnLanguage">
              <span>Proforma ve yazışma dili</span>
              <div className="adQuickDates">
                {Object.entries(LANGUAGE_LABELS).map(([code, label]) => (
                  <button key={code} type="button" className={`adChip ${form.language === code ? 'active' : ''}`} aria-pressed={form.language === code} onClick={() => update({ language: code })}>{label}</button>
                ))}
              </div>
            </div>

            {openQuotes.length > 0 && (
              <div className="adQnDuplicate" role="status">
                <AlertTriangle aria-hidden="true" />
                <div>
                  <strong>Bu müşterinin {openQuotes.length} açık talebi var.</strong> Aynı iş için yeni talep açmak yerine mevcut talebe not ekleyebilirsiniz.
                  <ul>
                    {openQuotes.map((quote) => (
                      <li key={quote._id}>
                        <Link to={`/admin/quotes/${quote._id}`} target="_blank" rel="noopener noreferrer">{quoteReference(quote._id)}</Link>
                        {' '}{quote.product || 'Genel talep'} · {formatDate(quote.createdAt)}
                        {' '}<span className={`adPill tone-${statusTone(quote.status)}`}>{statusLabel(quote.status)}</span>
                        {quote.assignee && ` · ${quote.assignee}`}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>

          {/* 3. Products: as on the site's quote form */}
          <div className={`adCard ${show('products') ? 'adQnInvalid' : ''}`}>
            <div className="adCardHead">
              <h2><span className="adQnStep">3</span>Ürünler</h2>
              <div className="adQnHeadActions">
                {items.length > 0 && <span className="adHint">{items.length} model · {pieces} adet</span>}
                {items.length > 0 && (
                  <button type="button" className="adLinkButton" onClick={() => { setItems([]); setCapacityOther(false); }}>Listeyi temizle</button>
                )}
                <button type="button" className={`cmsButton ${picker ? 'active' : ''}`} onClick={() => setPicker((open) => !open)} aria-expanded={picker}>
                  <LayoutGrid aria-hidden="true" />
                  Katalogdan Seç
                </button>
              </div>
            </div>

            {/* Catalogue picker: search, group chips, click to add or remove */}
            {picker && (
              <div className="adQnPicker" role="region" aria-label="Katalogdan seç">
                <div className="adQnPickerHead">
                  <div className="adQnInput">
                    <Search aria-hidden="true" />
                    <input
                      ref={pickerRef}
                      type="search"
                      value={pickerQuery}
                      placeholder="Model kodu veya hacim ara (ör. RD 5000, 1000)"
                      aria-label="Model ara"
                      onChange={(event) => { setPickerQuery(event.target.value); setPickerLimit(PAGE); }}
                    />
                  </div>
                  <span className="adHint">{pickerResults.length} model</span>
                  <button type="button" className="adIconButton" onClick={() => setPicker(false)} aria-label="Kataloğu kapat"><X aria-hidden="true" /></button>
                </div>
                <div className="adQuickDates adQnPickerGroups" role="group" aria-label="Ürün grupları">
                  {[{ id: 'all' }, ...pickerGroups].map((group) => (
                    <button
                      key={group.id}
                      type="button"
                      className={`adChip ${pickerGroup === group.id ? 'active' : ''}`}
                      aria-pressed={pickerGroup === group.id}
                      onClick={() => { setPickerGroup(group.id); setPickerLimit(PAGE); }}
                    >
                      {group.id === 'all' ? 'Tümü' : tr(`productExplorer.items.${group.id}.label`)}
                    </button>
                  ))}
                </div>
                {pickerResults.length === 0 ? (
                  <p className="adQnPickerEmpty">Eşleşen model yok.</p>
                ) : (
                  <ul className="adQnResults">
                    {pickerResults.slice(0, pickerLimit).map(({ family, row }) => {
                      const model = quoteFor(family, row);
                      const added = inList(model.ref);
                      return (
                        <li key={model.ref}>
                          <button type="button" className={`adQnResult ${added ? 'added' : ''}`} onClick={() => toggleModel(family, row)} aria-pressed={added}>
                            <span className="adQnThumb">{model.image ? <img src={model.image} alt="" loading="lazy" decoding="async" /> : <Package aria-hidden="true" />}</span>
                            <span className="adQnResultText">
                              <strong>{model.code}</strong>
                              <small>{[familyTitle(family), model.capacity].filter(Boolean).join(' · ')}</small>
                            </span>
                            <span className="adQnAdd">{added ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}{added ? 'Eklendi' : 'Ekle'}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {pickerResults.length > pickerLimit && (
                  <button type="button" className="cmsButton adQnMore" onClick={() => setPickerLimit((value) => value + PAGE)}>
                    {pickerResults.length - pickerLimit} model daha göster
                  </button>
                )}
                <div className="adQnPickerFoot">
                  <span>{items.length ? `${items.length} model · ${pieces} adet seçildi` : 'Henüz model seçilmedi'}</span>
                  <button type="button" className="cmsButton cmsButtonPrimary" onClick={() => setPicker(false)}><Check aria-hidden="true" />Tamam</button>
                </div>
              </div>
            )}

            {/* The list: models with quantities */}
            {items.length > 0 && (
              <ul className="adQnItems">
                {items.map((item, index) => (
                  <li key={item.name}>
                    {item.image ? <img src={item.image} alt="" loading="lazy" /> : <span className="adQnItemIcon" aria-hidden="true"><Package /></span>}
                    <div>
                      <strong>{item.name}</strong>
                      <small>{item.details.split(' · ').slice(2, 5).join(' · ') || item.capacity}</small>
                    </div>
                    <div className="adQnQty" role="group" aria-label={`${item.name} adedi`}>
                      <button type="button" className="adIconButton" onClick={() => setQuantity(index, item.quantity - 1)} disabled={item.quantity <= 1} aria-label="Azalt"><Minus aria-hidden="true" /></button>
                      <input type="number" min="1" max="99999" value={item.quantity} onChange={(event) => setQuantity(index, event.target.value)} aria-label="Adet" />
                      <button type="button" className="adIconButton" onClick={() => setQuantity(index, item.quantity + 1)} aria-label="Artır"><Plus aria-hidden="true" /></button>
                    </div>
                    <button type="button" className="adIconButton danger" onClick={() => removeItem(index)} aria-label={`${item.name} kalemini kaldır`}><Trash2 aria-hidden="true" /></button>
                  </li>
                ))}
              </ul>
            )}

            {/* Without a list: group, then model (or capacity) and quantity */}
            {!items.length && (
              <div className="adOfferRow">
                <div className={`cmsField ${modelPicker || showCustom ? '' : 'adOfferWide'}`}>
                  <span>Ürün grubu</span>
                  <Dropdown
                    value={form.group}
                    onChange={chooseGroup}
                    options={[
                      { value: '', label: 'Seçiniz…' },
                      ...portfolio.map((group) => ({ value: group.id, label: groupTitle(group.id) })),
                      { value: CUSTOM, label: tr('contact.customRequirement') },
                    ]}
                    placeholder="Seçiniz…"
                    label="Ürün grubu"
                  />
                </div>
                {!showCustom && (modelPicker ? (
                  <div className="cmsField adOfferWide">
                    <span>Model / Kapasite</span>
                    <Dropdown
                      value=""
                      onChange={chooseModel}
                      options={[
                        ...groupModels.map(({ family, row }) => ({
                          value: `${family.id}|${row.code}`,
                          label: [row.code, typeof row.volume === 'number' ? `${new Intl.NumberFormat('tr-TR').format(row.volume)} L` : ''].filter(Boolean).join(' · '),
                        })),
                        { value: '__other', label: 'Listede yok – kapasiteyi yazacağım' },
                      ]}
                      placeholder="Model seçin"
                      label="Model / Kapasite"
                      searchable={groupModels.length > 8}
                      searchPlaceholder="Model veya hacim ara…"
                    />
                  </div>
                ) : form.group && (
                  <label className="cmsField">
                    <span>Kapasite / Ürün kodu</span>
                    <input value={form.capacity} maxLength={80} onChange={(event) => update({ capacity: event.target.value })} placeholder="ör. 5000" />
                  </label>
                ))}
                {!modelPicker && form.group && (
                  <label className="cmsField">
                    <span>Adet</span>
                    <input type="number" min="1" value={form.quantity} onChange={(event) => update({ quantity: event.target.value })} placeholder="ör. 10" />
                  </label>
                )}
              </div>
            )}
            {show('products') && <small className="adQnError">{problems.products}</small>}

            {/* Custom part: description and what the customer has */}
            {showCustom && (
              <>
                <label className="cmsField">
                  <span>Ürün tanımı / ölçüler</span>
                  <input value={form.customSpec} maxLength={300} onChange={(event) => update({ customSpec: event.target.value })} placeholder="ör. 120 × 80 × 60 cm, yaklaşık 15 kg, siyah" />
                </label>
                <div className="cmsField">
                  <span>Müşteride ne var?</span>
                  <div className="adQuickDates" role="radiogroup" aria-label="Müşteride ne var?">
                    {DESIGN_INPUTS.map((key) => (
                      <button key={key} type="button" role="radio" aria-checked={form.designInput === key} className={`adChip ${form.designInput === key ? 'active' : ''}`} onClick={() => update({ designInput: form.designInput === key ? '' : key })}>
                        {tr(`contact.design.${key}`)}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Tank contents: picked from the site's list */}
            {showTank && (
              <div className="cmsField">
                <span>Tankta depolanacak ürün</span>
                <div className="adQuickDates" role="radiogroup" aria-label="Tankta depolanacak ürün">
                  {STORED_PRODUCTS.map((item) => (
                    <button key={item.key} type="button" role="radio" aria-checked={form.storedKey === item.key} className={`adChip ${form.storedKey === item.key ? 'active' : ''}`} onClick={() => update({ storedKey: form.storedKey === item.key ? '' : item.key })}>
                      {tr(`contact.stored.${item.key}`)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {showTank && (stored?.detail || showProperties) && (
              <div className="adOfferRow">
                {stored?.detail && (
                  <label className="cmsField">
                    <span>Ürün adı / konsantrasyon{stored.detailRequired && <em> *</em>}</span>
                    <input value={form.storedDetail} maxLength={160} aria-invalid={Boolean(show('storedDetail'))} onChange={(event) => update({ storedDetail: event.target.value })} placeholder={tr(`contact.placeholders.storedDetail.${form.storedKey}`)} />
                    {show('storedDetail') && <small className="adQnError">{problems.storedDetail}</small>}
                  </label>
                )}
                {showProperties && (
                  <>
                    <div className="cmsField">
                      <span className="adQnLabelRow"><label htmlFor="qn-density">Özgül ağırlık / yoğunluk</label><button type="button" className="adLinkButton" onClick={() => update({ density: 'Bilinmiyor' })}>Bilinmiyor</button></span>
                      <input id="qn-density" value={form.density} maxLength={80} onChange={(event) => update({ density: event.target.value })} placeholder="ör. 1,2 g/cm³" />
                    </div>
                    <div className="cmsField">
                      <span className="adQnLabelRow"><label htmlFor="qn-temperature">Sıcaklık</label><button type="button" className="adLinkButton" onClick={() => update({ temperature: 'Bilinmiyor' })}>Bilinmiyor</button></span>
                      <input id="qn-temperature" value={form.temperature} maxLength={160} onChange={(event) => update({ temperature: event.target.value })} placeholder="ör. 25 °C, tepkimede en fazla 60 °C" />
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Delivery: the 81 provinces for Türkiye, free text elsewhere */}
            <div className="adOfferRow">
              {form.country === 'TR' ? (
                <div className="cmsField">
                  <span>Teslimat şehri</span>
                  <Dropdown
                    value={form.deliveryCity}
                    onChange={(deliveryCity) => update({ deliveryCity })}
                    options={[
                      { value: '', label: 'Belirtilmedi' },
                      ...(form.deliveryCity && !TR_PROVINCES.includes(form.deliveryCity) ? [{ value: form.deliveryCity, label: form.deliveryCity }] : []),
                      ...TR_PROVINCES.map((city) => ({ value: city, label: city })),
                    ]}
                    placeholder="İl seçin"
                    label="Teslimat şehri"
                    searchable
                    searchPlaceholder="İl ara…"
                  />
                </div>
              ) : (
                <label className="cmsField">
                  <span>Teslimat şehri</span>
                  <input value={form.deliveryCity} maxLength={200} onChange={(event) => update({ deliveryCity: event.target.value })} />
                </label>
              )}
              {addressOpen || form.deliveryAddress ? (
                <label className="cmsField adOfferWide">
                  <span>Açık adres <small className="adQnOptional">(opsiyonel)</small></span>
                  <input value={form.deliveryAddress} maxLength={300} onChange={(event) => update({ deliveryAddress: event.target.value })} placeholder="Mahalle, cadde / sokak, no, ilçe, posta kodu" autoFocus={addressOpen && !form.deliveryAddress} />
                </label>
              ) : (
                <div className="cmsField adOfferWide">
                  <span>&nbsp;</span>
                  <button type="button" className="adLinkButton adQnAddress" onClick={() => setAddressOpen(true)}><Plus aria-hidden="true" />Açık adres ekle</button>
                </div>
              )}
            </div>

            {/* Follow-up needs: one click, as on the site */}
            <div className="cmsField">
              <span>İhtiyaçlar</span>
              <div className="adQuickDates" role="group" aria-label="İhtiyaçlar">
                {QUOTE_NEEDS.map((key) => (
                  <button key={key} type="button" aria-pressed={form.needs.includes(key)} className={`adChip ${form.needs.includes(key) ? 'active' : ''}`} onClick={() => toggleNeed(key)}>
                    {form.needs.includes(key) && <Check aria-hidden="true" />}
                    {tr(`contact.needs.${key}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 4. Request / notes */}
          <div className="adCard">
            <div className="adCardHead">
              <h2><span className="adQnStep">4</span>Müşterinin Talebi</h2>
              <span className="adHint">Talep detayında “Mesaj” olarak görünür</span>
            </div>
            <label className="cmsField">
              <span>Görüşmede konuşulanlar</span>
              <textarea rows={5} value={form.message} maxLength={5000} onChange={(event) => update({ message: event.target.value })} placeholder="Ne istedi, ne zaman lazım, fiyat beklentisi, teknik notlar…" />
            </label>
          </div>

          {/* 5. Follow-up */}
          <div className="adCard">
            <div className="adCardHead">
              <h2><span className="adQnStep">5</span>Takip</h2>
            </div>
            <div className="adOfferRow">
              <div className="cmsField">
                <span>Sorumlu</span>
                <Dropdown
                  value={form.assignee}
                  onChange={(assignee) => update({ assignee })}
                  label="Sorumlu"
                  options={[{ value: '', label: 'Atanmamış' }, ...[...new Set([...assignees, me].filter(Boolean))].map((name) => ({ value: name, label: name }))]}
                />
              </div>
              <div className="cmsField adOfferWide">
                <span>Durum</span>
                <div className="adQuickDates">
                  {STATUSES.map((status) => (
                    <button key={status} type="button" className={`adChip ${form.status === status ? 'active' : ''}`} aria-pressed={form.status === status} onClick={() => update({ status })}>{statusLabel(status)}</button>
                  ))}
                </div>
              </div>
            </div>
            <div className="adOfferRow">
              <label className="cmsField">
                <span>Takip tarihi</span>
                <DateField value={form.followUpAt} min={todayValue()} onChange={(event) => update({ followUpAt: event.target.value })} />
              </label>
              <div className="cmsField adOfferWide">
                <span>&nbsp;</span>
                <div className="adQuickDates">
                  {[['Yarın', 1], ['3 gün', 3], ['1 hafta', 7], ['2 hafta', 14]].map(([label, days]) => (
                    <button key={days} type="button" className={`adChip ${form.followUpAt === addDays(days) ? 'active' : ''}`} onClick={() => update({ followUpAt: addDays(days) })}>{label}</button>
                  ))}
                  <button type="button" className={`adChip ${!form.followUpAt ? 'active' : ''}`} onClick={() => update({ followUpAt: '' })}>Yok</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Summary and actions */}
        <aside className="adOfferPreview">
          <div className="adCard adQnSummary">
            <div className="adCardHead"><h2>Özet</h2></div>
            <dl>
              <dt>Kaynak</dt>
              <dd>{sourceLabel || <span className="adQnMissing">Seçilmedi</span>}</dd>
              <dt>Talep tarihi</dt>
              <dd>{formatDate(`${form.receivedAt}T12:00:00+03:00`)}</dd>
              <dt>Müşteri</dt>
              <dd>
                {form.company.trim() || <span className="adQnMissing">Firma girilmedi</span>}
                {form.name.trim() && <small>{form.name.trim()}</small>}
                {(form.phone.trim() || form.email.trim()) && <small dir="ltr">{[form.phone.trim(), form.email.trim()].filter(Boolean).join(' · ')}</small>}
              </dd>
              <dt>Ürünler</dt>
              <dd>
                {items.length ? `${items.length} model · ${pieces} adet` : form.group ? (form.group === CUSTOM ? tr('contact.customRequirement') : groupTitle(form.group)) : <span className="adQnMissing">Seçilmedi</span>}
                {!items.length && form.group && (form.capacity.trim() || form.quantity) && <small>{[form.capacity.trim(), form.quantity && `${form.quantity} adet`].filter(Boolean).join(' · ')}</small>}
                {form.storedKey && showTank && <small>{tr(`contact.stored.${form.storedKey}`)}</small>}
              </dd>
              <dt>Dil</dt>
              <dd>{LANGUAGE_LABELS[form.language]}</dd>
              <dt>Sorumlu</dt>
              <dd>{form.assignee || 'Atanmamış'}</dd>
              <dt>Durum</dt>
              <dd><span className={`adPill tone-${statusTone(form.status)}`}>{statusLabel(form.status)}</span></dd>
              <dt>Takip</dt>
              <dd>{form.followUpAt ? formatDate(`${form.followUpAt}T12:00:00+03:00`) : 'Yok'}</dd>
            </dl>

            <div className="adQnActions">
              <button type="button" className="cmsButton cmsButtonPrimary" onClick={() => submit('offer')} disabled={Boolean(busy)}>
                <FileText aria-hidden="true" />
                {busy === 'offer' ? 'Kaydediliyor…' : 'Kaydet ve Proforma Hazırla'}
              </button>
              <button type="button" className="cmsButton" onClick={() => submit('detail')} disabled={Boolean(busy)}>
                <Check aria-hidden="true" />
                {busy === 'detail' ? 'Kaydediliyor…' : 'Kaydet'}
              </button>
              <Link to="/admin/quotes" className="cmsButton">Vazgeç</Link>
            </div>
            {touched && firstProblem && <p className="adQnError">{firstProblem}</p>}
          </div>
        </aside>
      </div>
    </section>
  );
}
