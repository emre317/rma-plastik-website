import { useEffect, useState } from 'react';
import { Languages, Plus, Trash2 } from 'lucide-react';

import useAdminApi from '../../hooks/useAdminApi';
import usePageTitle from '../../hooks/usePageTitle';
import { getSettings, updateSettings } from '../../services/adminContentApi';
import { getOfferTranslateStatus, googleTranslateUrl, translateOfferTexts } from '../../services/adminApi';

const GROUPS = [
  {
    title: 'İletişim',
    fields: [
      { key: 'phoneDisplay', label: 'Telefon (görünen)', placeholder: '+90 (324) 676 4500' },
      { key: 'phone', label: 'Telefon (arama için, boşluksuz)', placeholder: '+903246764500' },
      { key: 'whatsapp', label: 'WhatsApp numarası (ülke koduyla, yalnızca rakam)', placeholder: '905366700969', hint: 'Boş bırakılırsa WhatsApp balonu gizlenir.' },
      { key: 'email', label: 'E-posta', placeholder: 'info@rmaplastik.com', type: 'email' },
    ],
  },
  {
    title: 'Adres',
    fields: [
      { key: 'addressStreet', label: 'Sokak / OSB', placeholder: 'Nacarlı OSB, Cumhuriyet Cd. No: 22' },
      { key: 'addressDistrict', label: 'İlçe, il', placeholder: 'Akdeniz, Mersin' },
      { key: 'addressCountry', label: 'Ülke', placeholder: 'Türkiye' },
    ],
  },
  {
    title: 'Sosyal Medya',
    fields: [
      { key: 'linkedin', label: 'LinkedIn Adresi', placeholder: 'https://www.linkedin.com/company/…', type: 'url' },
      { key: 'instagram', label: 'Instagram Adresi', placeholder: 'https://www.instagram.com/…', type: 'url' },
      { key: 'instagramHandle', label: 'Instagram kullanıcı adı', placeholder: '@rmaplastik' },
      { key: 'youtube', label: 'YouTube Adresi', placeholder: 'https://www.youtube.com/@…', type: 'url' },
      { key: 'youtubeHandle', label: 'YouTube kullanıcı adı', placeholder: '@rmaplastik5113' },
    ],
  },
  {
    title: 'Proforma Fatura',
    note: 'Yalnızca panelde hazırlanan proforma fatura PDF’lerinde kullanılır, sitede görünmez.',
    fields: [
      { key: 'companyLegalName', label: 'Ticari Unvan', placeholder: 'Proformada satıcı olarak görünen tam unvan' },
      { key: 'taxOffice', label: 'Vergi Dairesi', placeholder: 'ör. Mersin Kurumlar', hint: 'Belgede dile göre “Vergi Dairesi / Tax Office / مكتب الضرائب” etiketiyle yazılır.' },
      { key: 'taxNumber', label: 'Vergi No', placeholder: 'ör. 1234567890' },
    ],
  },
];

// Default general terms of a new proforma, one per document language
const TERMS = [
  { key: 'offerTerms', lang: 'tr', label: 'Türkçe', placeholder: 'Her yeni Türkçe proformaya otomatik eklenir; proformada değiştirilebilir.' },
  { key: 'offerTermsEn', lang: 'en', label: 'İngilizce', placeholder: 'General terms added to every new English proforma…', dir: 'ltr' },
  { key: 'offerTermsAr', lang: 'ar', label: 'Arapça', placeholder: 'Boş bırakılırsa Arapça proformada İngilizce metin kullanılır.', dir: 'rtl' },
];

const BANK_FIELDS = [
  { key: 'bank', label: 'Banka', placeholder: 'ör. … Bankası' },
  { key: 'branch', label: 'Şube', placeholder: 'ör. Mersin Ticari' },
  { key: 'accountName', label: 'Hesap adı', placeholder: 'ör. RMA Plastik …', wide: true },
  { key: 'currency', label: 'Döviz', placeholder: 'TRY / USD / EUR', ltr: true },
  { key: 'iban', label: 'IBAN', placeholder: 'TR00 0000 …', ltr: true, wide: true },
  { key: 'swift', label: 'SWIFT / BIC', placeholder: 'ör. XXXXTRIS', ltr: true },
];
const emptyAccount = () => Object.fromEntries(BANK_FIELDS.map((field) => [field.key, '']));

const KEYS = [...GROUPS.flatMap((group) => group.fields.map((field) => field.key)), ...TERMS.map((item) => item.key), 'taxInfo', 'offerBankInfo'];

/* "Mersin Kurumlar V.D. – 1234567890" (older single field) -> office and number, for the new fields */
function splitTaxInfo(text) {
  const value = String(text || '');
  const number = (value.match(/\d{10,11}/) || [''])[0];
  const office = value
    .replace(number, '')
    .replace(/vergi\s*dairesi(si)?|\bv\.?\s*d\b\.?|vkn|tckn|vergi\s*no(su)?/gi, '')
    .replace(/[:–—\-·,/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { office, number };
}

// On / off switches for the product photos (client/src/data/features.js)
const SWITCHES = [
  { key: 'productZoom', label: 'Yakınlaştırma', hint: 'Fareyle büyüteç ve tıklayınca tam ekran fotoğraf.' },
  { key: 'product3d', label: '3D görünüm', hint: 'Fotoğrafın döndürülebilir 3D görünümü.' },
];
const SWITCH_KEYS = SWITCHES.map((item) => item.key);
const pickForm = (data) => {
  const form = {
    ...Object.fromEntries(KEYS.map((key) => [key, data?.[key] || ''])),
    ...Object.fromEntries(SWITCH_KEYS.map((key) => [key, data?.[key] === true])),
    offerBankAccounts: Array.isArray(data?.offerBankAccounts) ? data.offerBankAccounts.map((row) => ({ ...emptyAccount(), ...row })) : [],
  };

  // Older single tax field: suggested into the new fields (saved with the next "Kaydet")
  if (!form.taxOffice && !form.taxNumber && form.taxInfo) {
    const { office, number } = splitTaxInfo(form.taxInfo);
    form.taxOffice = office;
    form.taxNumber = number;
  }

  return form;
};

export default function AdminSettings() {
  usePageTitle('Site Ayarları');

  const call = useAdminApi();

  const [form, setForm] = useState(pickForm({}));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [translating, setTranslating] = useState(false);
  // true: the server translates; false: Google Translate is opened in a new tab
  const [autoTranslate, setAutoTranslate] = useState(false);

  useEffect(() => {
    call(getOfferTranslateStatus).then((response) => setAutoTranslate(response.data?.enabled === true)).catch(() => {});
  }, [call]);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await call(getSettings);
        setForm(pickForm(data));
      } catch (err) {
        setMessage({ type: 'error', text: err.message });
      } finally {
        setLoading(false);
      }
    })();
  }, [call]);

  const setAccount = (index, key, value) =>
    setForm((current) => ({ ...current, offerBankAccounts: current.offerBankAccounts.map((row, position) => (position === index ? { ...row, [key]: value } : row)) }));

  // Turkish general terms -> English and Arabic, into the fields for review (saved with "Kaydet")
  async function translateTerms() {
    if (!form.offerTerms.trim()) return;

    try {
      setTranslating(true);
      setMessage(null);
      const { data } = await call(translateOfferTexts, { terms: form.offerTerms });
      const answer = data?.terms;
      if (!answer?.en && !answer?.ar) throw new Error('Çeviri alınamadı.');
      setForm((current) => ({ ...current, offerTermsEn: answer.en || current.offerTermsEn, offerTermsAr: answer.ar || current.offerTermsAr }));
      setMessage({ type: 'success', text: 'İngilizce ve Arapça metinler Türkçeden çevrildi. Kontrol edip “Kaydet”e basın.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setTranslating(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    try {
      setSaving(true);
      setMessage(null);
      const { data } = await call(updateSettings, form);
      setForm(pickForm(data));
      setMessage({ type: 'success', text: 'Kaydedildi. Sitede görünmesi için “Yayınla”ya basın.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="adminContent">

      <div className="adminPageHeader">
        <div>
          <span className="adminLabel">İÇERİK YÖNETİMİ</span>
          <h1>Site Ayarları</h1>
        </div>
      </div>

      <p className="cmsHint">Boş bırakılan alanlarda sitedeki mevcut bilgi kullanılır (gri yazı).</p>

      {loading ? (
        <div className="adminLoading">Yükleniyor…</div>
      ) : (
        <form className="cmsForm" onSubmit={handleSubmit}>

          {message && <div className={`cmsMessage ${message.type}`}>{message.text}</div>}

          <div className="cmsSettingsGrid">
            {GROUPS.map((group) => (
              <div key={group.title} className="cmsCard">
                <h2>{group.title}</h2>
                {group.note && <p className="cmsHint">{group.note}</p>}

                {group.fields.map((field) => (
                  <label key={field.key} className="cmsField">
                    <span>{field.label}</span>
                    {field.multiline ? (
                      <textarea
                        rows={field.multiline}
                        dir={field.dir}
                        value={form[field.key]}
                        placeholder={field.placeholder}
                        onChange={(event) => setForm((current) => ({ ...current, [field.key]: event.target.value }))}
                      />
                    ) : (
                      <input
                        type={field.type || 'text'}
                        dir={['phone', 'phoneDisplay', 'whatsapp', 'email'].includes(field.key) ? 'ltr' : undefined}
                        value={form[field.key]}
                        placeholder={field.placeholder}
                        onChange={(event) => setForm((current) => ({ ...current, [field.key]: event.target.value }))}
                      />
                    )}
                    {field.hint && <small>{field.hint}</small>}
                  </label>
                ))}
              </div>
            ))}

            <div className="cmsCard">
              <h2>Proforma – Banka Hesapları</h2>
              <p className="cmsHint">Proformada tablo olarak çıkar; başlıklar belgenin dilinde (Banka / Bank / البنك…) yazılır, banka adı, IBAN ve SWIFT girildiği gibi kalır.</p>
              {form.offerBankAccounts.map((row, index) => (
                // eslint-disable-next-line react/no-array-index-key
                <fieldset key={index} className="cmsBankAccount">
                  <legend>
                    {index + 1}. hesap
                    <button type="button" className="adIconButton danger" onClick={() => setForm((current) => ({ ...current, offerBankAccounts: current.offerBankAccounts.filter((_, position) => position !== index) }))} aria-label={`${index + 1}. hesabı sil`}>
                      <Trash2 aria-hidden="true" />
                    </button>
                  </legend>
                  {BANK_FIELDS.map((field) => (
                    <label key={field.key} className={`cmsField${field.wide ? ' cmsBankWide' : ''}`}>
                      <span>{field.label}</span>
                      <input value={row[field.key]} dir={field.ltr ? 'ltr' : undefined} placeholder={field.placeholder} onChange={(event) => setAccount(index, field.key, event.target.value)} />
                    </label>
                  ))}
                </fieldset>
              ))}
              {form.offerBankAccounts.length < 6 && (
                <button type="button" className="cmsButton" onClick={() => setForm((current) => ({ ...current, offerBankAccounts: [...current.offerBankAccounts, emptyAccount()] }))}>
                  <Plus aria-hidden="true" />
                  Hesap ekle
                </button>
              )}
              {form.offerBankInfo && (
                <label className="cmsField">
                  <span>Eski banka bilgisi metni</span>
                  <textarea rows={4} dir="ltr" value={form.offerBankInfo} onChange={(event) => setForm((current) => ({ ...current, offerBankInfo: event.target.value }))} />
                  <small>Yukarıdaki tabloya hesap eklenene kadar proformada bu metin (girildiği dille) kullanılır. Hesapları tabloya girdikten sonra bu alanı silebilirsiniz.</small>
                </label>
              )}
            </div>

            <div className="cmsCard">
              <h2>Proforma – Genel Koşullar</h2>
              <p className="cmsHint">Yeni proformaya belgenin diline göre eklenir; proformada değiştirilebilir. Türkçe metni yazıp İngilizce ve Arapçaya çevirtebilir, sonra kontrol edip kaydedebilirsiniz.</p>
              {TERMS.map((item) => (
                <label key={item.key} className="cmsField">
                  <span>Varsayılan genel koşullar ({item.label})</span>
                  <textarea rows={6} dir={item.dir} value={form[item.key]} placeholder={item.placeholder} onChange={(event) => setForm((current) => ({ ...current, [item.key]: event.target.value }))} />
                </label>
              ))}
              {autoTranslate ? (
                <button type="button" className="cmsButton" onClick={translateTerms} disabled={translating || !form.offerTerms.trim()}>
                  <Languages aria-hidden="true" />
                  {translating ? 'Çevriliyor…' : 'Türkçe metni İngilizce ve Arapçaya çevir'}
                </button>
              ) : (
                <>
                  <small className="cmsHint">Türkçe metni Google Çeviri’de çevrilmiş olarak açın, çeviriyi kopyalayıp ilgili alana yapıştırın ve kaydedin.</small>
                  <div className="adOfferTranslateLinks">
                    {[['en', 'İngilizceye çevir'], ['ar', 'Arapçaya çevir']].map(([target, label]) => (
                      <a
                        key={target}
                        className={`cmsButton${form.offerTerms.trim() ? '' : ' disabled'}`}
                        href={form.offerTerms.trim() ? googleTranslateUrl(form.offerTerms, target) : undefined}
                        aria-disabled={!form.offerTerms.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Languages aria-hidden="true" />
                        {label}
                      </a>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="cmsCard">
              <h2>Ürün Fotoğrafları</h2>
              <p className="cmsHint">Ürün model sayfalarındaki fotoğraf özellikleri. Kapalıyken fotoğraflar, oklar ve küçük resimler normal çalışır. Değişiklik “Yayınla” sonrası sitede görünür.</p>
              {SWITCHES.map((item) => (
                <label key={item.key} className="cmsCheck">
                  <input type="checkbox" checked={form[item.key]} onChange={(event) => setForm((current) => ({ ...current, [item.key]: event.target.checked }))} />
                  <span>
                    {item.label}
                    <small style={{ display: 'block', fontWeight: 400, color: 'var(--ink-500)' }}>{item.hint}</small>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="cmsSaveBar visible">
            <button type="submit" className="cmsButton cmsButtonPrimary" disabled={saving}>
              {saving ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        </form>
      )}

    </section>
  );
}
