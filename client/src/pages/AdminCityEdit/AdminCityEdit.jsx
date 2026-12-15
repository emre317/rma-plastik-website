import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import useAdminApi from '../../hooks/useAdminApi';
import usePageTitle from '../../hooks/usePageTitle';
import slugifyAddress, { typingSlug } from '../../utils/slugify';
import { createCity, getCity, updateCity, uploadCityImage } from '../../services/adminContentApi';

const LANGS = [
  { code: 'tr', label: 'Türkçe' },
  { code: 'en', label: 'English' },
  { code: 'ar', label: 'العربية', dir: 'rtl' },
];

function slugify(value) {
  return value
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

const emptyText = () => ({ title: '', description: '', seoTitle: '', seoDescription: '' });

const emptyCity = {
  citySlug: '',
  slugTr: '',
  order: 100,
  published: true,
  image: '',
  i18n: Object.fromEntries(LANGS.map(({ code }) => [code, emptyText()])),
};

/* One city page (/sehirler/<slugTr>): own text, image and SEO title/description */
export default function AdminCityEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const call = useAdminApi();

  usePageTitle(isNew ? 'Yeni şehir' : 'Şehri düzenle');

  const [form, setForm] = useState(emptyCity);
  const [originalSlugTr, setOriginalSlugTr] = useState('');
  const [lang, setLang] = useState('tr');
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => {
    if (isNew) return;

    (async () => {
      try {
        const { data } = await call(getCity, id);
        const slugTr = data.slugTr || slugifyAddress(data.i18n?.tr?.title || '');
        setOriginalSlugTr(slugTr);
        setForm({
          ...emptyCity,
          ...data,
          slugTr,
          i18n: Object.fromEntries(LANGS.map(({ code }) => [code, { ...emptyText(), ...data.i18n?.[code] }])),
        });
      } catch (err) {
        setMessage({ type: 'error', text: err.message });
      } finally {
        setLoading(false);
      }
    })();
  }, [call, id, isNew]);

  const activeLanguage = LANGS.find((item) => item.code === lang);
  const set = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const setText = (field, value) =>
    setForm((current) => ({ ...current, i18n: { ...current.i18n, [lang]: { ...current.i18n[lang], [field]: value } } }));

  async function uploadImage(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      setUploading(true);
      setMessage(null);
      const { data } = await call(uploadCityImage, file);
      set('image', data.url);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setUploading(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    setMessage(null);

    if (!form.i18n.tr.title.trim()) {
      setLang('tr');
      setMessage({ type: 'error', text: 'Türkçe şehir adı zorunludur.' });
      return;
    }

    const body = {
      ...form,
      citySlug: form.citySlug || slugify(form.i18n.en.title || form.i18n.tr.title),
      slugTr: slugifyAddress(form.slugTr),
    };

    try {
      setSaving(true);
      if (isNew) {
        const { data } = await call(createCity, body);
        navigate(`/admin/cities/${data._id}`, { replace: true });
      } else {
        const { data } = await call(updateCity, id, body);
        set('slugTr', data.slugTr || '');
        setOriginalSlugTr(data.slugTr || '');
      }
      setMessage({ type: 'success', text: 'Şehir kaydedildi. Sitede görünmesi için “Yayınla”ya basın.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <section className="adminContent"><div className="adminLoading">Yükleniyor…</div></section>;

  const text = form.i18n[lang];
  const seoTitle = text.seoTitle || text.title;
  const seoDescription = text.seoDescription || text.description;

  return (
    <section className="adminContent">
      <form onSubmit={save}>
        <header className="adPageHead">
          <div>
            <span className="adEyebrow"><Link to="/admin/cities">Şehirler</Link></span>
            <h1>{isNew ? 'Yeni şehir' : form.i18n.tr.title || 'Şehri düzenle'}</h1>
            <p>Gerçek ve bu şehre özel bilgi yazın (teslimat süresi, kullanım alanları vb.); genel bir metni şehir adını değiştirerek çoğaltmayın.</p>
          </div>
          <div className="cmsRowActions">
            <Link to="/admin/cities" className="cmsButton">Listeye dön</Link>
            <button type="submit" className="cmsButton cmsButtonPrimary" disabled={saving}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</button>
          </div>
        </header>

        {message && <div className={`cmsMessage ${message.type}`}>{message.text}</div>}

        <div className="cmsTabs" role="tablist">
          {LANGS.map((item) => (
            <button key={item.code} type="button" role="tab" aria-selected={lang === item.code} className={lang === item.code ? 'active' : ''} onClick={() => setLang(item.code)}>
              {item.label}
            </button>
          ))}
        </div>

        <div className="cmsVideoFormGrid">
          <div className="cmsColumn">
            <div className="cmsCard">
              <h2>Tanıtım</h2>

              <label className="cmsField">
                <span>Şehir adı{lang === 'tr' ? ' *' : ' (boşsa Türkçe)'}</span>
                <input dir={activeLanguage.dir} value={text.title} maxLength={120} placeholder={lang === 'tr' ? 'ör. Mersin' : form.i18n.tr.title} onChange={(event) => setText('title', event.target.value)} required={lang === 'tr'} />
              </label>

              <label className="cmsField">
                <span>Açıklama</span>
                <textarea
                  dir={activeLanguage.dir}
                  rows={8}
                  value={text.description}
                  maxLength={4000}
                  placeholder={lang === 'tr'
                    ? 'Bu şehre özel, gerçek bilgi yazın: teslimat süresi/şekli, bu bölgede sık kullanılan ürünler, neden doğrudan üreticiden alınmalı vb.'
                    : form.i18n.tr.description}
                  onChange={(event) => setText('description', event.target.value)}
                />
                <small>{text.description.length}/4000</small>
              </label>
            </div>

            <div className="cmsCard">
              <h2>SEO</h2>
              <div className="cmsSerpPreview">
                <span className="cmsSerpTitle">{(seoTitle || 'Başlık').slice(0, 60)} | RMA Plastik</span>
                <span className="cmsSerpText">{(seoDescription || 'Açıklama…').slice(0, 160)}</span>
              </div>

              <label className="cmsField">
                <span>SEO başlığı (boşsa şehir adı kullanılır) – {seoTitle.length}/60</span>
                <input dir={activeLanguage.dir} value={text.seoTitle} onChange={(event) => setText('seoTitle', event.target.value)} maxLength={70} />
              </label>

              <label className="cmsField">
                <span>SEO açıklaması (boşsa açıklamanın başı kullanılır) – {seoDescription.length}/160</span>
                <textarea rows={2} dir={activeLanguage.dir} value={text.seoDescription} onChange={(event) => setText('seoDescription', event.target.value)} maxLength={170} />
              </label>
            </div>
          </div>

          <div className="cmsColumn">
            <div className="cmsCard">
              <h2>Genel</h2>

              <div className="cmsField">
                <span>Görsel</span>
                <div className="adSectorImage">
                  <span className="adSectorImageThumb">
                    {form.image ? <img src={form.image} alt="" /> : <span>Görsel yok</span>}
                  </span>
                  <div>
                    <div className="cmsRowActions">
                      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={uploadImage} />
                      <button type="button" className="cmsButton" onClick={() => fileRef.current?.click()} disabled={uploading}>
                        {uploading ? 'Yükleniyor…' : form.image ? 'Görseli değiştir' : 'Görsel yükle'}
                      </button>
                      {form.image && (
                        <button type="button" className="cmsButton cmsButtonDanger" onClick={() => set('image', '')}>Kaldır</button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="cmsInline cmsInlineEven">
                <label className="cmsField">
                  <span>Sıra</span>
                  <input type="number" value={form.order} onChange={(event) => set('order', event.target.value)} />
                </label>

                <label className="cmsCheck">
                  <input type="checkbox" checked={form.published} onChange={(event) => set('published', event.target.checked)} />
                  <span>Sitede Göster</span>
                </label>
              </div>

              <label className="cmsField">
                <span>Türkçe adres</span>
                <input value={form.slugTr} placeholder="Türkçe addan otomatik" onChange={(event) => set('slugTr', typingSlug(event.target.value))} onBlur={() => set('slugTr', slugifyAddress(form.slugTr))} />
                <small>/tr/sehirler/{form.slugTr || slugifyAddress(form.i18n.tr.title) || '…'}</small>
                {originalSlugTr && form.slugTr !== originalSlugTr && (
                  <small className="cmsWarn">Yayındaki şehrin adresi değişirse eski bağlantılar çalışmaz.</small>
                )}
              </label>

              <label className="cmsField">
                <span>İngilizce ve Arapça adres</span>
                <input value={form.citySlug} placeholder="otomatik oluşturulur" disabled={!isNew} onChange={(event) => set('citySlug', slugify(event.target.value))} />
                <small>/en/cities/{form.citySlug || '…'} · /ar/cities/{form.citySlug || '…'}{isNew ? '' : ' · Kayıtlı şehrin bu adresi değiştirilemez.'}</small>
              </label>
            </div>
          </div>
        </div>

        <div className="cmsRowActions adSectorSave">
          <button type="submit" className="cmsButton cmsButtonPrimary" disabled={saving}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</button>
        </div>
      </form>
    </section>
  );
}
