import { useEffect, useState } from 'react';

import useAdminApi from '../../hooks/useAdminApi';
import usePageTitle from '../../hooks/usePageTitle';
import { getSettings, updateSettings } from '../../services/adminContentApi';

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
      { key: 'taxInfo', label: 'Vergi dairesi / vergi no', placeholder: 'ör. … V.D. – 1234567890' },
      { key: 'offerBankInfo', label: 'Banka Bilgileri', placeholder: 'Banka, şube, IBAN (TL / USD / EUR)…', multiline: 4 },
      { key: 'offerTerms', label: 'Varsayılan genel koşullar (Türkçe)', placeholder: 'Her yeni Türkçe proformaya otomatik eklenir; proformada değiştirilebilir.', multiline: 6 },
      { key: 'offerTermsEn', label: 'Varsayılan genel koşullar (İngilizce)', placeholder: 'General terms added to every new English proforma…', multiline: 6, dir: 'ltr' },
      { key: 'offerTermsAr', label: 'Varsayılan genel koşullar (Arapça)', placeholder: 'Boş bırakılırsa Arapça proformada İngilizce metin kullanılır.', multiline: 6, dir: 'rtl' },
    ],
  },
];

const KEYS = GROUPS.flatMap((group) => group.fields.map((field) => field.key));

// On / off switches for the product photos (client/src/data/features.js)
const SWITCHES = [
  { key: 'productZoom', label: 'Yakınlaştırma', hint: 'Fareyle büyüteç ve tıklayınca tam ekran fotoğraf.' },
  { key: 'product3d', label: '3D görünüm', hint: 'Fotoğrafın döndürülebilir 3D görünümü.' },
];
const SWITCH_KEYS = SWITCHES.map((item) => item.key);
const pickForm = (data) => ({
  ...Object.fromEntries(KEYS.map((key) => [key, data?.[key] || ''])),
  ...Object.fromEntries(SWITCH_KEYS.map((key) => [key, data?.[key] === true])),
});

export default function AdminSettings() {
  usePageTitle('Site Ayarları');

  const call = useAdminApi();

  const [form, setForm] = useState(pickForm({}));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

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
