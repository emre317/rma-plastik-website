import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle, ArrowLeft, Building2, Check, FileText, Minus, PackagePlus, Plus, Search, Trash2,
} from 'lucide-react';

import useAdminApi from '../../hooks/useAdminApi';
import usePageTitle from '../../hooks/usePageTitle';
import useModelQuote from '../../hooks/useModelQuote';
import { createManualQuote, getQuoteAssignees, lookupQuoteCustomers } from '../../services/adminApi';
import { getAdminUser, notifyQuotesChanged } from '../../services/adminAuth';
import families, { familyText } from '../../data/productTables';
import { MANUAL_QUOTE_SOURCES } from '../../data/quoteSources';
import {
  LANGUAGE_LABELS, formatDate, quoteReference, statusLabel, statusTone, todayValue,
} from '../../components/admin/quoteStatus';
import Dropdown from '../../components/ui/Dropdown';

/*
  Teklif Talepleri → Yeni Talep: a request sales took by phone, e-mail,
  WhatsApp, at a fair, a factory visit or from a dealer. Saved like a site
  request (server: createManualQuote), without e-mailing anyone; the e-mail
  address is optional when there is a phone number. Catalogue models are
  added the way the site's quote cart adds them, so the proforma recognises
  them and attaches their drawings and datasheets.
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
  const { t } = useTranslation();
  const quoteFor = useModelQuote();
  const me = getAdminUser()?.name || '';

  const [form, setForm] = useState({
    source: '',
    receivedAt: todayValue(),
    company: '',
    name: '',
    phone: '',
    email: '',
    country: 'Türkiye',
    language: 'tr',
    application: '',
    deliveryCity: '',
    message: '',
    assignee: me,
    status: 'reviewing',
    followUpAt: addDays(3),
  });
  const [items, setItems] = useState([]);
  const [custom, setCustom] = useState({ name: '', quantity: 1 });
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

  // Catalogue search
  const [modelQuery, setModelQuery] = useState('');
  const [modelOpen, setModelOpen] = useState(false);
  const modelRef = useRef(null);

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
      if (modelRef.current && !modelRef.current.contains(event.target)) setModelOpen(false);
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
      country: customer.country || form.country,
      language: customer.language || form.language,
    });
  }

  // Every catalogue model, searchable by family title, code and volume
  const models = useMemo(() => families.flatMap((family) => {
    const title = familyText(family, 'title', 'tr', t);
    return (family.rows || []).map((row) => ({
      family,
      row,
      title,
      text: normalize(`${title} ${row.code} ${typeof row.volume === 'number' ? row.volume : ''}`),
    }));
  }), [t]);

  const modelResults = useMemo(() => {
    const words = normalize(modelQuery).split(' ').filter(Boolean);
    if (!words.length) return [];
    return models.filter((model) => words.every((word) => model.text.includes(word))).slice(0, 12);
  }, [modelQuery, models]);

  function addModel({ family, row }) {
    const product = quoteFor(family, row);
    setItems((current) => {
      const existing = current.find((item) => item.name === product.name);
      if (existing) return current.map((item) => (item === existing ? { ...item, quantity: item.quantity + 1 } : item));
      return [...current, {
        name: product.name,
        details: product.summary.join(' · ').slice(0, 600),
        image: product.image,
        capacity: product.capacity,
        quantity: 1,
        catalogue: true,
      }];
    });
    setModelQuery('');
    setModelOpen(false);
  }

  function addCustom() {
    const name = custom.name.trim();
    if (!name) return;
    setItems((current) => [...current, { name: name.slice(0, 150), details: '', image: '', quantity: Math.max(1, Number(custom.quantity) || 1), catalogue: false }]);
    setCustom({ name: '', quantity: 1 });
  }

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
      const response = await call(createManualQuote, {
        ...form,
        company: form.company.trim(),
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        items: items.map(({ name, details, image, quantity }) => ({ name, details, image, quantity })),
        product: items.length === 1 ? items[0].name : items.length ? `${items.length} ürün: ${items.map((item) => item.name).join(', ')}`.slice(0, 150) : '',
        capacity: items.length === 1 ? items[0].capacity || '' : '',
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
                <input type="date" value={form.receivedAt} max={todayValue()} onChange={(event) => update({ receivedAt: event.target.value || todayValue() })} />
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
              <label className="cmsField">
                <span>Ülke</span>
                <input value={form.country} maxLength={80} onChange={(event) => update({ country: event.target.value })} />
              </label>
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

          {/* 3. Products */}
          <div className="adCard">
            <div className="adCardHead">
              <h2><span className="adQnStep">3</span>Ürünler</h2>
              <span className="adHint">{items.length ? `${items.length} kalem · ${pieces} adet` : 'Katalogdan seçin veya özel ürün ekleyin'}</span>
            </div>

            <div className="cmsField adQnSuggest" ref={modelRef}>
              <label htmlFor="qn-model">Katalogdan model ekle</label>
              <div className="adQnInput">
                <Search aria-hidden="true" />
                <input
                  id="qn-model"
                  value={modelQuery}
                  autoComplete="off"
                  placeholder="ör. RD 5000, dikey 1000, silo 15000"
                  onFocus={() => setModelOpen(true)}
                  onChange={(event) => { setModelQuery(event.target.value); setModelOpen(true); }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      if (modelResults[0]) addModel(modelResults[0]);
                    }
                  }}
                />
              </div>
              {modelOpen && modelQuery.trim() && (
                <ul className="adQnMenu" role="listbox" aria-label="Katalog modelleri">
                  {modelResults.length ? modelResults.map((model) => (
                    <li key={`${model.family.id}|${model.row.code}`}>
                      <button type="button" role="option" aria-selected="false" onClick={() => addModel(model)}>
                        <strong>{model.row.code}</strong>
                        <small>{model.title}{typeof model.row.volume === 'number' ? ` · ${new Intl.NumberFormat('tr-TR').format(model.row.volume)} L` : ''}</small>
                      </button>
                    </li>
                  )) : <li className="adQnMenuEmpty">Eşleşen model yok. Katalog dışı bir iş ise aşağıdan özel ürün ekleyin.</li>}
                </ul>
              )}
            </div>

            {items.length > 0 && (
              <ul className="adQnItems">
                {items.map((item, index) => (
                  // eslint-disable-next-line react/no-array-index-key
                  <li key={index}>
                    {item.image ? <img src={item.image} alt="" loading="lazy" /> : <span className="adQnItemIcon" aria-hidden="true"><PackagePlus /></span>}
                    <div>
                      <strong>{item.name}</strong>
                      <small>{item.catalogue ? item.details.split(' · ').slice(2, 5).join(' · ') || 'Katalog modeli' : 'Özel ürün'}</small>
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

            <div className="adQnCustom">
              <label className="cmsField">
                <span>Özel ürün (katalog dışı)</span>
                <input
                  value={custom.name}
                  maxLength={150}
                  placeholder="ör. 3 m³ yatay tank, özel kalıp, yedek kapak"
                  onChange={(event) => setCustom((current) => ({ ...current, name: event.target.value }))}
                  onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addCustom(); } }}
                />
              </label>
              <label className="cmsField adQnCustomQty">
                <span>Adet</span>
                <input type="number" min="1" max="99999" value={custom.quantity} onChange={(event) => setCustom((current) => ({ ...current, quantity: event.target.value }))} />
              </label>
              <button type="button" className="cmsButton" onClick={addCustom} disabled={!custom.name.trim()}>
                <Plus aria-hidden="true" />
                Ekle
              </button>
            </div>

            <div className="adOfferRow">
              <label className="cmsField adOfferWide">
                <span>Kullanım alanı / depolanacak ürün</span>
                <input value={form.application} maxLength={200} onChange={(event) => update({ application: event.target.value })} placeholder="ör. içme suyu, sıvı gübre, AdBlue" />
              </label>
              <label className="cmsField">
                <span>Teslim şehri</span>
                <input value={form.deliveryCity} maxLength={200} onChange={(event) => update({ deliveryCity: event.target.value })} placeholder="ör. Adana" />
              </label>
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
                <input type="date" value={form.followUpAt} min={todayValue()} onChange={(event) => update({ followUpAt: event.target.value })} />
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
              <dd>{items.length ? `${items.length} kalem · ${pieces} adet` : 'Henüz ürün eklenmedi'}</dd>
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
