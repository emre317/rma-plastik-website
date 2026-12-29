import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle, CheckCircle2, CloudUpload, FileImage, FileText, Loader2, Mail, MessageCircle,
  Paperclip, Phone, Search, Send, ShieldCheck, Trash2,
} from 'lucide-react';

import Seo from '../../seo/Seo';
import PageHeader from '../../components/ui/PageHeader';
import Arrow from '../../components/i18n/Arrow';
import Dropdown from '../../components/ui/Dropdown';
import { LocalizedLink } from '../../components/i18n/LocalizedLink';
import useLanguage from '../../hooks/useLanguage';
import company from '../../data/company';
import portfolio from '../../data/productPortfolio';
import formatNumber from '../../utils/formatNumber';
import { TICKET_FILE_TYPES, TICKET_MAX_FILES, TICKET_MAX_FILE_MB } from '../../data/ticketFiles';
import { lookupSupportTicket, replySupportTicket, submitSupportTicket } from '../../services/api';
import { visitAttribution } from '../../analytics/attribution';
import { track } from '../../analytics/track';

const CATEGORIES = ['return', 'exchange', 'technical', 'fault', 'complaint', 'product', 'other'];
const OTHER_PRODUCT = '__other__';
const STATUSES = ['new', 'inProgress', 'waitingCustomer', 'resolved', 'closed'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REFERENCE_PATTERN = /^DT-[0-9A-F]{6}$/i;

const emptyForm = { name: '', email: '', phone: '', company: '', category: '', subject: '', product: '', orderRef: '', message: '' };

const extensionOf = (name) => String(name).split('.').pop().toLowerCase();

const fileSize = (bytes, lang) => {
  const format = (value, digits) => value.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US', { maximumFractionDigits: digits });
  return bytes >= 1024 * 1024 ? `${format(bytes / 1024 / 1024, 1)} MB` : `${format(Math.max(1, bytes / 1024), 0)} KB`;
};

function FileIcon({ name }) {
  const extension = extensionOf(name);
  const Icon = ['jpg', 'jpeg', 'png', 'webp'].includes(extension) ? FileImage : FileText;
  return <Icon aria-hidden="true" />;
}

function Field({ label, hint, optional, error, children, htmlFor, className = '' }) {
  const { t } = useTranslation();
  return (
    <div className={`spField ${error ? 'invalid' : ''} ${className}`}>
      <span className="spLabel">
        {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}
        {optional && <small>{t('contact.optional')}</small>}
      </span>
      {children}
      {error ? <p className="spError" role="alert">{error}</p> : hint ? <p className="spHint">{hint}</p> : null}
    </div>
  );
}

function StatusBadge({ status }) {
  const { t } = useTranslation();
  return <span className={`spStatus tone-${status}`}>{t(`support.status.${status}`)}</span>;
}

/* ---------- "Yeni Talep" form ---------- */

function NewTicketForm({ onSent }) {
  const { t, i18n } = useTranslation();
  const { code: lang } = useLanguage();
  const uid = useId();
  const s = (key, options) => t(`support.${key}`, options);
  const id = (name) => `${uid}-${name}`;
  // The Turkish title is stored regardless of site language, so the panel
  // always shows the same product name whatever language the visitor used
  const trT = i18n.getFixedT('tr');

  const [form, setForm] = useState(emptyForm);
  const [productGroupId, setProductGroupId] = useState('');
  const [productModelKey, setProductModelKey] = useState('');
  const [files, setFiles] = useState([]);
  const [fileNotes, setFileNotes] = useState([]);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState('idle');
  const [feedback, setFeedback] = useState('');
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef(null);
  const formRef = useRef(null);

  const set = (name, value) => {
    setForm((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: '' }));
  };
  const onInput = (name) => (event) => set(name, event.target.value);

  const groupTitle = (groupId, tf) => tf(`productExplorer.items.${groupId}.title`);

  const productOptions = portfolio.map((item) => ({
    value: item.id,
    label: groupTitle(item.id, t),
  }));

  // Specific models of the chosen group, for the second "exact model" dropdown
  const chosenGroup = portfolio.find((item) => item.id === productGroupId);
  const modelOptions = (chosenGroup?.members || []).flatMap((family) =>
    family.rows.map((row) => ({
      value: `${family.id}|${row.code}`,
      label: typeof row.volume === 'number' ? `${row.code} · ${formatNumber(row.volume, lang)} L` : row.code,
    }))
  );

  function chooseProductGroup(value) {
    setProductGroupId(value);
    setProductModelKey('');
    if (!value || value === OTHER_PRODUCT) {
      set('product', '');
    } else {
      set('product', groupTitle(value, trT));
    }
  }

  function chooseProductModel(key) {
    setProductModelKey(key);
    if (!key) {
      set('product', productGroupId ? groupTitle(productGroupId, trT) : '');
      return;
    }
    const [familyId, code] = key.split('|');
    const row = chosenGroup?.members.find((family) => family.id === familyId)?.rows.find((item) => item.code === code);
    const volume = row && typeof row.volume === 'number' ? ` · ${formatNumber(row.volume, 'tr')} L` : '';
    set('product', `${groupTitle(productGroupId, trT)} – ${code}${volume}`);
  }

  function addFiles(list) {
    const notes = [];
    const next = [...files];

    [...list].forEach((file) => {
      const extension = extensionOf(file.name);
      if (!TICKET_FILE_TYPES.includes(extension)) {
        notes.push(s('files.errors.type', { name: file.name }));
      } else if (file.size > TICKET_MAX_FILE_MB * 1024 * 1024) {
        notes.push(s('files.errors.size', { name: file.name, size: TICKET_MAX_FILE_MB }));
      } else if (next.some((item) => item.name === file.name && item.size === file.size)) {
        notes.push(s('files.errors.duplicate', { name: file.name }));
      } else if (next.length >= TICKET_MAX_FILES) {
        if (!notes.includes(s('files.errors.count', { count: TICKET_MAX_FILES }))) notes.push(s('files.errors.count', { count: TICKET_MAX_FILES }));
      } else {
        next.push(file);
      }
    });

    setFiles(next);
    setFileNotes(notes);
  }

  function onDrop(event) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer?.files?.length) addFiles(event.dataTransfer.files);
  }

  function focusFirstError(problems) {
    const first = Object.keys(problems)[0];
    if (!first) return;
    setTimeout(() => {
      const element = formRef.current?.querySelector(`[data-field="${first}"] input, [data-field="${first}"] select, [data-field="${first}"] textarea`);
      element?.focus({ preventScroll: true });
      element?.closest('[data-field]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 30);
  }

  async function submit(event) {
    event.preventDefault();

    const problems = {};
    if (!form.name.trim()) problems.name = s('errors.required');
    if (!EMAIL_PATTERN.test(form.email.trim())) problems.email = s('errors.email');
    if (!form.subject.trim()) problems.subject = s('errors.required');
    if (form.message.trim().length < 10) problems.message = s('errors.message');

    setErrors(problems);
    if (Object.keys(problems).length) {
      focusFirstError(problems);
      return;
    }

    setStatus('loading');
    setFeedback('');

    const payload = {
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim(),
      company: form.company.trim(),
      category: form.category,
      subject: form.subject.trim(),
      product: form.product.trim(),
      orderRef: form.orderRef.trim(),
      message: form.message.trim(),
      language: lang,
      attribution: visitAttribution(),
    };

    try {
      const response = await submitSupportTicket(payload, files);
      track('generate_lead', { form_name: 'support', product: `support:${form.category || 'other'}`, site_language: lang });
      onSent({ reference: response.reference, email: payload.email, confirmation: Boolean(response.confirmation) });
    } catch (error) {
      setStatus('error');
      const key = error?.status === 0 ? 'network' : error?.status === 429 ? 'rateLimited' : error?.status === 400 ? 'validation' : 'generic';
      setFeedback(t(`contact.errors.${key}`));
    }
  }

  return (
    <form className="spCard" ref={formRef} onSubmit={submit} noValidate>
      <div className="spGrid2">
        <Field label={`${s('fields.name')} *`} error={errors.name} htmlFor={id('name')}>
          <span data-field="name"><input id={id('name')} type="text" maxLength={120} autoComplete="name" value={form.name} onChange={onInput('name')} placeholder={s('placeholders.name')} aria-invalid={Boolean(errors.name)} /></span>
        </Field>
        <Field label={`${s('fields.email')} *`} error={errors.email} htmlFor={id('email')}>
          <span data-field="email"><input id={id('email')} type="email" maxLength={254} dir="ltr" autoComplete="email" value={form.email} onChange={onInput('email')} placeholder={s('placeholders.email')} aria-invalid={Boolean(errors.email)} /></span>
        </Field>
        <Field label={s('fields.phone')} optional htmlFor={id('phone')}>
          <input id={id('phone')} type="tel" maxLength={40} dir="ltr" autoComplete="tel" value={form.phone} onChange={onInput('phone')} placeholder={s('placeholders.phone')} />
        </Field>
        <Field label={s('fields.company')} optional htmlFor={id('company')}>
          <input id={id('company')} type="text" maxLength={150} autoComplete="organization" value={form.company} onChange={onInput('company')} placeholder={s('placeholders.company')} />
        </Field>
      </div>

      <Field label={s('fields.category')} optional>
        <Dropdown
          value={form.category}
          onChange={(value) => set('category', value)}
          options={[
            { value: '', label: s('placeholders.category') },
            ...CATEGORIES.map((key) => ({ value: key, label: s(`categories.${key}`) })),
          ]}
          placeholder={s('placeholders.category')}
          label={s('fields.category')}
        />
      </Field>

      <Field label={`${s('fields.subject')} *`} error={errors.subject} htmlFor={id('subject')}>
        <span data-field="subject"><input id={id('subject')} type="text" maxLength={160} value={form.subject} onChange={onInput('subject')} placeholder={s('placeholders.subject')} aria-invalid={Boolean(errors.subject)} /></span>
      </Field>

      <div className="spGrid2">
        <Field label={s('fields.productGroup')} optional>
          <Dropdown
            value={productGroupId}
            onChange={chooseProductGroup}
            options={[
              { value: '', label: s('placeholders.productChoose') },
              ...productOptions,
              { value: OTHER_PRODUCT, label: s('placeholders.productOther') },
            ]}
            placeholder={s('placeholders.productChoose')}
            label={s('fields.productGroup')}
            searchable
            searchPlaceholder={s('placeholders.productSearch')}
          />
          {productGroupId === OTHER_PRODUCT && (
            <input
              className="spFieldExtra"
              type="text"
              maxLength={200}
              value={form.product}
              onChange={onInput('product')}
              placeholder={s('placeholders.product')}
            />
          )}
          {modelOptions.length > 0 && (
            <Dropdown
              className="spFieldExtra"
              value={productModelKey}
              onChange={chooseProductModel}
              options={[
                { value: '', label: s('placeholders.productModel') },
                ...modelOptions,
              ]}
              placeholder={s('placeholders.productModel')}
              label={s('fields.product')}
              searchable
              searchPlaceholder={s('placeholders.productModelSearch')}
            />
          )}
        </Field>
        <Field label={s('fields.orderRef')} optional htmlFor={id('orderRef')}>
          <input id={id('orderRef')} type="text" maxLength={120} value={form.orderRef} onChange={onInput('orderRef')} placeholder={s('placeholders.orderRef')} />
        </Field>
      </div>

      <Field label={`${s('fields.message')} *`} error={errors.message} htmlFor={id('message')}>
        <span data-field="message" className="spTextarea">
          <textarea id={id('message')} rows="5" maxLength={5000} value={form.message} onChange={onInput('message')} placeholder={s('placeholders.message')} aria-invalid={Boolean(errors.message)} />
          <em aria-hidden="true">{form.message.length} / 5000</em>
        </span>
      </Field>

      <Field label={s('files.label')} optional>
        <div
          className={`spDrop ${dragging ? 'dragging' : ''} ${files.length >= TICKET_MAX_FILES ? 'full' : ''}`}
          onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
          onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
          onDrop={onDrop}
        >
          <span className="spDropIcon" aria-hidden="true"><CloudUpload /></span>
          <strong>{s('files.drop')}</strong>
          <span className="spDropOr">
            {s('files.or')}{' '}
            <button type="button" onClick={() => fileInputRef.current?.click()} disabled={files.length >= TICKET_MAX_FILES}>
              {s('files.browse')}
            </button>
          </span>
          <small>{s('files.types')}</small>
          <small>{s('files.limits', { count: TICKET_MAX_FILES, size: TICKET_MAX_FILE_MB })}</small>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            accept={TICKET_FILE_TYPES.map((extension) => `.${extension}`).join(',')}
            onChange={(event) => { addFiles(event.target.files); event.target.value = ''; }}
          />
        </div>

        {fileNotes.length > 0 && (
          <ul className="spFileNotes" role="alert">
            {fileNotes.map((note) => <li key={note}>{note}</li>)}
          </ul>
        )}

        {files.length > 0 && (
          <ul className="spFiles">
            {files.map((file) => (
              <li key={`${file.name}-${file.size}`}>
                <span className="spFileIcon"><FileIcon name={file.name} /></span>
                <span className="spFileName">
                  <strong dir="auto">{file.name}</strong>
                  <small>{fileSize(file.size, lang)}</small>
                </span>
                <button type="button" className="spFileRemove" onClick={() => setFiles(files.filter((item) => item !== file))} aria-label={`${s('files.remove')}: ${file.name}`}>
                  <Trash2 aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <p className="spPrivacy"><ShieldCheck aria-hidden="true" />{s('files.privacy')}</p>
      </Field>

      <p className="spKvkk">
        {s('kvkk.text')}{' '}
        <LocalizedLink to="/kvkk">{s('kvkk.link')}</LocalizedLink>
      </p>

      {feedback && <div className="spFeedback" role="alert"><AlertCircle aria-hidden="true" />{feedback}</div>}

      <button type="submit" className="button primary spSubmit" disabled={status === 'loading'}>
        {status === 'loading' ? <Loader2 aria-hidden="true" className="spSpinner" /> : <Send aria-hidden="true" className="buttonIcon" />}
        <span>{status === 'loading' ? s('sending') : s('submit')}</span>
      </button>
    </form>
  );
}

/* ---------- "Talebimi Sorgula" (track) ---------- */

function TrackTicket({ initialReference }) {
  const { t } = useTranslation();
  const { code: lang } = useLanguage();
  const localeTag = lang === 'tr' ? 'tr-TR' : lang === 'ar' ? 'ar' : 'en-US';
  const uid = useId();
  const s = (key, options) => t(`support.${key}`, options);
  const id = (name) => `${uid}-${name}`;

  const [form, setForm] = useState({ reference: initialReference || '', email: '' });
  const [status, setStatus] = useState('idle');
  const [feedback, setFeedback] = useState('');
  const [ticket, setTicket] = useState(null);
  const [reply, setReply] = useState('');
  const [replyStatus, setReplyStatus] = useState('idle');
  const [replyFeedback, setReplyFeedback] = useState('');

  async function search(event) {
    event?.preventDefault();

    const reference = form.reference.trim().toUpperCase();
    const email = form.email.trim().toLowerCase();

    if (!REFERENCE_PATTERN.test(reference) || !EMAIL_PATTERN.test(email)) {
      setStatus('error');
      setFeedback(s('track.invalid'));
      return;
    }

    setStatus('loading');
    setFeedback('');

    try {
      const response = await lookupSupportTicket(reference, email);
      setTicket(response.data);
      setStatus('success');
    } catch (error) {
      setStatus('error');
      setTicket(null);
      setFeedback(error?.status === 404 ? s('track.notFound') : t('contact.errors.generic'));
    }
  }

  async function sendReply(event) {
    event.preventDefault();
    if (!reply.trim()) return;

    setReplyStatus('loading');
    setReplyFeedback('');

    try {
      const response = await replySupportTicket(form.reference.trim().toUpperCase(), form.email.trim().toLowerCase(), reply.trim());
      setTicket(response.data);
      setReply('');
      setReplyStatus('idle');
    } catch (error) {
      setReplyStatus('error');
      setReplyFeedback(t('contact.errors.generic'));
    }
  }

  if (ticket) {
    return (
      <div className="spCard spTicket">
        <header className="spTicketHead">
          <div>
            <p className="spTicketRef">{ticket.reference}</p>
            <h3>{ticket.subject}</h3>
            <p className="spTicketMeta">
              {s(`categories.${ticket.category}`)} · {new Date(ticket.createdAt).toLocaleDateString(localeTag)}
            </p>
          </div>
          <StatusBadge status={ticket.status} />
        </header>

        <p className="spTicketMessage">{ticket.message}</p>

        {ticket.files?.length > 0 && (
          <ul className="spTicketFiles">
            {ticket.files.map((file) => (
              <li key={file.id}><Paperclip aria-hidden="true" /><span>{file.name}</span></li>
            ))}
          </ul>
        )}

        {ticket.replies?.length > 0 && (
          <ol className="spThread">
            {ticket.replies.map((item, index) => (
              <li key={index} className={`spBubble ${item.from}`}>
                <span className="spBubbleFrom">{s(`track.from.${item.from}`)}</span>
                <p>{item.text}</p>
                <time>{new Date(item.createdAt).toLocaleString(localeTag)}</time>
              </li>
            ))}
          </ol>
        )}

        {!['resolved', 'closed'].includes(ticket.status) && (
          <form className="spReplyForm" onSubmit={sendReply}>
            <textarea
              rows="3"
              maxLength={3000}
              value={reply}
              onChange={(event) => setReply(event.target.value)}
              placeholder={s('track.replyPlaceholder')}
            />
            {replyFeedback && <p className="spError" role="alert">{replyFeedback}</p>}
            <button type="submit" className="button primary" disabled={replyStatus === 'loading' || !reply.trim()}>
              {replyStatus === 'loading' ? <Loader2 aria-hidden="true" className="spSpinner" /> : <MessageCircle aria-hidden="true" className="buttonIcon" />}
              <span>{replyStatus === 'loading' ? s('track.replySending') : s('track.replySubmit')}</span>
            </button>
          </form>
        )}

        <button type="button" className="spTextLink" onClick={() => setTicket(null)}>{s('track.newLookup')}</button>
      </div>
    );
  }

  return (
    <form className="spCard" onSubmit={search} noValidate>
      <p className="spHint spTrackHint">{s('track.hint')}</p>

      <div className="spGrid2">
        <Field label={`${s('track.referenceLabel')} *`} htmlFor={id('reference')}>
          <input
            id={id('reference')}
            type="text"
            dir="ltr"
            maxLength={9}
            value={form.reference}
            onChange={(event) => setForm((current) => ({ ...current, reference: event.target.value.toUpperCase() }))}
            placeholder={s('track.referencePlaceholder')}
          />
        </Field>
        <Field label={`${s('track.emailLabel')} *`} htmlFor={id('trackEmail')}>
          <input
            id={id('trackEmail')}
            type="email"
            dir="ltr"
            maxLength={254}
            value={form.email}
            onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
            placeholder={s('track.emailPlaceholder')}
          />
        </Field>
      </div>

      {feedback && <div className="spFeedback" role="alert"><AlertCircle aria-hidden="true" />{feedback}</div>}

      <button type="submit" className="button primary spSubmit" disabled={status === 'loading'}>
        {status === 'loading' ? <Loader2 aria-hidden="true" className="spSpinner" /> : <Search aria-hidden="true" className="buttonIcon" />}
        <span>{status === 'loading' ? s('track.searching') : s('track.submit')}</span>
      </button>
    </form>
  );
}

/* ---------- Page ---------- */

export default function Support() {
  const { t } = useTranslation();
  const s = (key, options) => t(`support.${key}`, options);
  const [searchParams] = useSearchParams();

  const initialReference = (searchParams.get('ref') || '').toUpperCase();
  const initialMode = searchParams.get('mode') === 'track' || initialReference ? 'track' : 'new';

  const [mode, setMode] = useState(initialMode);
  const [sent, setSent] = useState(null);

  useEffect(() => {
    if (sent) {
      const card = document.querySelector('.spSuccess');
      const top = (card?.getBoundingClientRect().top || 0) + window.scrollY - 110;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }
  }, [sent]);

  return (
    <main className="internalPage spPage">
      <Seo
        title={t('meta.titles.support')}
        description={t('meta.descriptions.support')}
        breadcrumbs={[{ name: t('meta.titles.support'), path: '/support' }]}
      />

      <PageHeader
        crumbs={[{ label: t('nav.support') }]}
        eyebrow={s('eyebrow')}
        title={s('title')}
        accent={s('titleAccent')}
        lead={s('lead')}
      />

      <section className="spSection">
        <div className="container spLayout">
          <div className="spMain">
            {sent ? (
              <div className="spCard spSuccess" role="status">
                <span className="spSuccessIcon" aria-hidden="true"><CheckCircle2 /></span>
                <p className="eyebrow">{s('success.eyebrow')}</p>
                <h2>{s('success.title')}</h2>
                <p>{s('success.text', { email: sent.email })}</p>

                <p className="spTicketRef spCenter">
                  <span>{s('success.reference')}</span>
                  <strong dir="ltr">{sent.reference}</strong>
                </p>

                {sent.confirmation && <p className="spMailNote"><Mail aria-hidden="true" />{s('success.mail', { email: sent.email })}</p>}

                <div className="spSuccessActions">
                  <button type="button" className="button primary" onClick={() => setMode('track')}>
                    <span>{s('success.trackThis')}</span>
                    <Arrow className="buttonArrow" />
                  </button>
                  <button type="button" className="button ghost" onClick={() => setSent(null)}>
                    <span>{s('success.newRequest')}</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <nav className="spTabs" aria-label={s('title')}>
                  <button type="button" className={mode === 'new' ? 'active' : ''} onClick={() => setMode('new')}>{s('tabs.new')}</button>
                  <button type="button" className={mode === 'track' ? 'active' : ''} onClick={() => setMode('track')}>{s('tabs.track')}</button>
                </nav>

                {mode === 'new' ? <NewTicketForm onSent={setSent} /> : <TrackTicket initialReference={initialReference} />}
              </>
            )}
          </div>

          <aside className="spSide">
            <div className="spSideCard">
              <p className="spSideTitle">{s('needHelpTitle')}</p>
              <p className="spSideText">{s('needHelp')}</p>
              <a href={company.phone.href} dir="ltr"><Phone aria-hidden="true" />{company.phone.display}</a>
              <a href={`mailto:${company.email}`} dir="ltr"><Mail aria-hidden="true" />{company.email}</a>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}
