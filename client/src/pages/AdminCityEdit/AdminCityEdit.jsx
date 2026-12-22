import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';

import useAdminApi from '../../hooks/useAdminApi';
import usePageTitle from '../../hooks/usePageTitle';
import slugifyAddress, { typingSlug } from '../../utils/slugify';
import useProductGroupOptions, { tableGroup } from '../../hooks/useProductGroupOptions';
import builtInFamilies from '../../data/productTables.builtin';
import { capacityVolumes } from '../../data/productTables';
import formatNumber from '../../utils/formatNumber';
import tr from '../../i18n/locales/tr';
import Dropdown from '../../components/ui/Dropdown';
import { createCity, getCity, listFamilies, updateCity, uploadCityImage, uploadProductImage } from '../../services/adminContentApi';
import { useConfirm } from '../../components/ui/ConfirmDialog';

const LANGS = [
  { code: 'tr', label: 'Türkçe' },
  { code: 'en', label: 'English' },
  { code: 'ar', label: 'العربية', dir: 'rtl' },
];

const names = () => Object.fromEntries(LANGS.map(({ code }) => [code, { name: '' }]));
const emptyProduct = () => ({ key: Math.random().toString(36).slice(2), group: '', families: [], volume: 0, image: '', i18n: names() });

const NONE_OPTION = { value: '', label: '— Seçilmedi —' };
const volumeOptions = [NONE_OPTION, ...capacityVolumes.map((volume) => ({ value: String(volume), label: `${formatNumber(volume, 'tr')} L` }))];

const sectionTexts = () => Object.fromEntries(LANGS.map(({ code }) => [code, { title: '', body: '' }]));
const emptySection = () => ({ key: Math.random().toString(36).slice(2), i18n: sectionTexts() });

// Başlık önerileri (rakibin sayfa yapısından alınan başlık kalıpları; metni admin yazar)
const SECTION_TEMPLATES = [
  '{sehir} Tonluk Depo Fiyatları',
  '{sehir} Tonluk Depo Modelleri',
  '{sehir} Tonluk Depo Özellikleri',
  '{sehir} Tonluk Su Depoları',
];

// Brochure tables while none are saved in the panel
const BUILT_IN_TABLES = builtInFamilies.map((family) => ({
  familyId: family.id,
  group: family.group,
  rows: family.rows,
  i18n: { tr: { title: tr.productTables.families?.[family.id]?.title || family.id } },
}));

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
  footerFeatured: false,
  image: '',
  i18n: Object.fromEntries(LANGS.map(({ code }) => [code, emptyText()])),
  products: [],
  sections: [],
};

// Shapes a saved/duplicated city into the editable form shape (adds the UI-only
// `key` fields products and sections need). `keepAddress`: false for a
// duplicate draft — the English/Arabic address is permanent once saved, so a
// copy must not silently inherit the source city's address.
function cityToForm(data, { keepAddress } = { keepAddress: true }) {
  return {
    ...emptyCity,
    ...data,
    citySlug: keepAddress ? (data.citySlug || '') : '',
    slugTr: keepAddress ? (data.slugTr || '') : '',
    i18n: Object.fromEntries(LANGS.map(({ code }) => [code, { ...emptyText(), ...data.i18n?.[code] }])),
    products: (data.products || []).map((product) => ({
      ...emptyProduct(),
      group: product.group || '',
      families: product.families || [],
      volume: product.volume || 0,
      image: product.image || '',
      i18n: Object.fromEntries(LANGS.map(({ code }) => [code, { name: product.i18n?.[code]?.name || '' }])),
    })),
    sections: (data.sections || []).map((section) => ({
      ...emptySection(),
      i18n: Object.fromEntries(LANGS.map(({ code }) => [code, {
        title: section.i18n?.[code]?.title || '',
        body: section.i18n?.[code]?.body || '',
      }])),
    })),
  };
}

/* One city page (/sehirler/<slugTr>): own text, image and SEO title/description */
export default function AdminCityEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const location = useLocation();
  const call = useAdminApi();
  const confirm = useConfirm();

  // "Kopyala" (AdminCities list): pre-fills this "new" form with another city's
  // products/sections/image — nothing is saved until the admin presses Kaydet,
  // so they set the new city's own name and address first.
  const duplicateFrom = isNew ? location.state?.duplicateFrom : null;

  usePageTitle(isNew ? 'Yeni Şehir' : 'Şehri düzenle');

  const [form, setForm] = useState(() => (duplicateFrom ? cityToForm(duplicateFrom, { keepAddress: false }) : emptyCity));
  const [originalSlugTr, setOriginalSlugTr] = useState('');
  const [originalCitySlug, setOriginalCitySlug] = useState('');
  const [families, setFamilies] = useState([]);
  const [lang, setLang] = useState('tr');
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState(null);
  const fileRef = useRef(null);

  const { options: groupOptions, labelOf } = useProductGroupOptions();
  const groupOptionsWithClear = useMemo(() => [NONE_OPTION, ...groupOptions], [groupOptions]);

  useEffect(() => {
    call(listFamilies).then(({ data }) => setFamilies(data || [])).catch(() => {});
  }, [call]);

  useEffect(() => {
    if (isNew) return;

    (async () => {
      try {
        const { data } = await call(getCity, id);
        const slugTr = data.slugTr || slugifyAddress(data.i18n?.tr?.title || '');
        setOriginalSlugTr(slugTr);
        setOriginalCitySlug(data.citySlug || '');
        setForm({ ...cityToForm(data), slugTr });
      } catch (err) {
        setMessage({ type: 'error', text: err.message });
      } finally {
        setLoading(false);
      }
    })();
  }, [call, id, isNew]);

  const tables = families.length ? families : BUILT_IN_TABLES;
  const tablesOf = useMemo(
    () => (groupId) => tables.filter((family) => tableGroup(family) === groupId),
    [tables]
  );

  const activeLanguage = LANGS.find((item) => item.code === lang);
  const set = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const setText = (field, value) =>
    setForm((current) => ({ ...current, i18n: { ...current.i18n, [lang]: { ...current.i18n[lang], [field]: value } } }));

  const setProducts = (update) => setForm((current) => ({ ...current, products: update(current.products) }));
  const setProduct = (index, patch) => setProducts((list) => list.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const setName = (index, value) =>
    setProducts((list) => list.map((item, i) => (i === index ? { ...item, i18n: { ...item.i18n, [lang]: { name: value } } } : item)));

  const moveProduct = (index, delta) =>
    setProducts((list) => {
      const target = index + delta;
      if (target < 0 || target >= list.length) return list;
      const next = [...list];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  // Ürün grubu ve hacim bağımsız seçilir — ikisi birlikte, o grup içindeki o
  // hacimdeki modeli gösterir (ör. "Yatay Tanklar" + 1.000 L).
  function chooseGroup(index, value) {
    const product = form.products[index];
    const name = product.i18n.tr.name || (value ? labelOf(value) : '');
    setProducts((list) => list.map((item, i) => (i === index
      ? { ...item, group: value, families: [], i18n: { ...item.i18n, tr: { name } } }
      : item)));
  }

  function chooseVolume(index, value) {
    const volume = Number(value) || 0;
    const product = form.products[index];
    const name = product.i18n.tr.name || (volume ? `${formatNumber(volume, 'tr')} Litre Su Deposu` : '');
    setProducts((list) => list.map((item, i) => (i === index
      ? { ...item, volume, i18n: { ...item.i18n, tr: { name } } }
      : item)));
  }

  function toggleTable(index, familyId) {
    const product = form.products[index];
    const next = product.families.includes(familyId)
      ? product.families.filter((item) => item !== familyId)
      : [...product.families, familyId];
    setProduct(index, { families: next });
  }

  async function removeProduct(index, name) {
    const ok = await confirm({
      title: 'Ürün şehir sayfasından kaldırılsın mı?',
      message: `${name?.trim() || 'Bu ürün'} şehir sayfasından kaldırılır. Değişiklik "Kaydet" ile kalıcı olur.`,
      confirmLabel: 'Kaldır',
      tone: 'danger',
    });
    if (ok) setProducts((list) => list.filter((_, i) => i !== index));
  }

  const setSections = (update) => setForm((current) => ({ ...current, sections: update(current.sections) }));
  const setSectionText = (index, field, value) =>
    setSections((list) => list.map((item, i) => (i === index
      ? { ...item, i18n: { ...item.i18n, [lang]: { ...item.i18n[lang], [field]: value } } }
      : item)));

  const moveSection = (index, delta) =>
    setSections((list) => {
      const target = index + delta;
      if (target < 0 || target >= list.length) return list;
      const next = [...list];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  function addSection(titleTemplate) {
    const section = emptySection();
    if (titleTemplate) {
      const cityTitle = form.i18n.tr.title || 'Şehir';
      section.i18n.tr.title = titleTemplate.replace('{sehir}', cityTitle);
    }
    setSections((list) => [...list, section]);
  }

  async function removeSection(index, title) {
    const ok = await confirm({
      title: 'Bölüm kaldırılsın mı?',
      message: `${title?.trim() || 'Bu bölüm'} şehir sayfasından kaldırılır. Değişiklik "Kaydet" ile kalıcı olur.`,
      confirmLabel: 'Kaldır',
      tone: 'danger',
    });
    if (ok) setSections((list) => list.filter((_, i) => i !== index));
  }

  // Photo of one product: the file input is shared, `uploadFor` is the product's key
  const productFileRef = useRef(null);
  const uploadFor = useRef('');
  const [uploadingProduct, setUploadingProduct] = useState('');

  function pickProductImage(key) {
    uploadFor.current = key;
    productFileRef.current?.click();
  }

  async function uploadProductPhoto(event) {
    const file = event.target.files?.[0];
    const key = uploadFor.current;
    event.target.value = '';
    if (!file || !key) return;

    try {
      setUploadingProduct(key);
      setMessage(null);
      const { data } = await call(uploadProductImage, file);
      setProducts((list) => list.map((item) => (item.key === key ? { ...item, image: data.url } : item)));
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setUploadingProduct('');
    }
  }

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

    const missingGroup = form.products.findIndex((product) => !product.group && !product.volume);
    if (missingGroup >= 0) {
      setMessage({ type: 'error', text: `${missingGroup + 1}. ürün için bir ürün grubu veya hacim seçin.` });
      return;
    }

    const body = {
      ...form,
      citySlug: form.citySlug || slugify(form.i18n.en.title || form.i18n.tr.title),
      slugTr: slugifyAddress(form.slugTr),
      products: form.products.map(({ group, families: list, volume, image, i18n }) => ({ group, families: list, volume, image, i18n })),
      sections: form.sections.map(({ i18n }) => ({ i18n })),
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
        set('citySlug', data.citySlug || '');
        setOriginalCitySlug(data.citySlug || '');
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
            <h1>{isNew ? 'Yeni Şehir' : form.i18n.tr.title || 'Şehri düzenle'}</h1>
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
                <small className="cmsMuted">İç bağlantı eklemek için: [Su Depoları](/water-tanks) gibi yazın; sayfada tıklanabilir link olur.</small>
              </label>
            </div>

            <div className="cmsCard">
              <h2>SEO</h2>
              <div className="cmsSerp">
                <span className="cmsSerpUrl">rmaplastik.com › {lang} › sehirler › {(form.slugTr || form.citySlug) || '…'}</span>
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

              <label className="cmsCheck">
                <input type="checkbox" checked={form.footerFeatured} onChange={(event) => set('footerFeatured', event.target.checked)} />
                <span>Footer'da Göster (Lokasyonlar listesi)</span>
              </label>
              <small className="cmsMuted">Site altındaki "Lokasyonlar" bölümünde listelenir. Çok sayıda şehir işaretlemeyin — birkaç öncelikli şehri seçin.</small>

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
                <input value={form.citySlug} placeholder="otomatik oluşturulur" onChange={(event) => set('citySlug', slugify(event.target.value))} />
                <small>/en/cities/{form.citySlug || '…'} · /ar/cities/{form.citySlug || '…'}</small>
                {originalCitySlug && form.citySlug !== originalCitySlug && (
                  <small className="cmsWarn">Yayındaki şehrin bu adresi değişirse eski İngilizce/Arapça bağlantılar çalışmaz.</small>
                )}
              </label>
            </div>
          </div>
        </div>

        <div className="cmsCard adSectorProducts">
          <div className="adSectorProductsHead">
            <div>
              <h2>Bu Şehirde Öne Çıkan Ürünler ({form.products.length})</h2>
              <p className="cmsMuted">
                Her ürün için <strong>Ürün grubu</strong>, <strong>Hacim</strong> ya da ikisini birden seçebilirsiniz:
                yalnızca grup seçilirse grubun tamamı (veya işaretlediğiniz tablolar) gösterilir; yalnızca hacim seçilirse
                o litredeki gerçek model (su depoları kapasite sayfasına bağlanır); <strong>ikisi birlikte seçilirse</strong> o grup
                içindeki o hacimdeki gerçek model gösterilir (ör. “Yatay Tanklar” + 1.000 L → o grubun 1.000 litrelik modeli).
                Bu şehre özel bir ad yazmak isterseniz (ör. “Mersin’de En Çok Tercih Edilen Dikey Tanklar”) adı değiştirebilirsiniz.
              </p>
            </div>
            <button type="button" className="cmsButton" onClick={() => setProducts((list) => [...list, emptyProduct()])}>
              <Plus aria-hidden="true" /> Ürün ekle
            </button>
          </div>

          <input ref={productFileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={uploadProductPhoto} />

          {form.products.length === 0 ? (
            <p className="cmsEmpty">Henüz ürün seçilmedi. “Ürün ekle” ile başlayın.</p>
          ) : (
            <ol className="adSectorProductList">
              {form.products.map((product, index) => {
                const groupTables = product.group ? tablesOf(product.group) : [];
                const both = Boolean(product.group) && Boolean(product.volume);

                return (
                  <li key={product.key}>
                    <span className="adSectorProductIndex">{index + 1}</span>

                    <div className="adSectorProductFields">
                      <div className="cmsInline cmsInlineEven">
                        <div className="cmsField">
                          <span>Ürün grubu</span>
                          <Dropdown
                            value={product.group}
                            onChange={(value) => chooseGroup(index, value)}
                            label="Ürün grubu"
                            searchable
                            options={groupOptionsWithClear}
                          />
                        </div>

                        <div className="cmsField">
                          <span>Hacim</span>
                          <Dropdown
                            value={product.volume ? String(product.volume) : ''}
                            onChange={(value) => chooseVolume(index, value)}
                            label="Hacim"
                            searchable
                            options={volumeOptions}
                          />
                        </div>
                      </div>

                      <label className="cmsField">
                        <span>Bu şehirdeki adı ({activeLanguage.label}){lang === 'tr' ? ' *' : ''}</span>
                        <input
                          dir={activeLanguage.dir}
                          value={product.i18n[lang].name}
                          maxLength={120}
                          placeholder={lang === 'tr' ? (product.volume ? 'ör. 1.000 Litre Su Deposu' : 'ör. Dikey Su Tankları') : product.i18n.tr.name}
                          onChange={(event) => setName(index, event.target.value)}
                        />
                      </label>

                      {product.group && groupTables.length > 1 && (
                        <div className="adSectorTables">
                          <span>Tablolar:</span>
                          {groupTables.map((family) => (
                            <label key={family.familyId} className={`cmsColumnChip ${product.families.includes(family.familyId) ? 'on' : ''}`}>
                              <input type="checkbox" checked={product.families.includes(family.familyId)} onChange={() => toggleTable(index, family.familyId)} />
                              {family.i18n?.tr?.title || family.familyId}
                            </label>
                          ))}
                          <small className="cmsMuted">{product.families.length ? `${product.families.length} tablo seçili` : 'Grubun tamamı'}</small>
                        </div>
                      )}

                      {both && (
                        <small className="cmsMuted">
                          Bu kart, <strong>{labelOf(product.group)}</strong> grubu içindeki {formatNumber(product.volume, 'tr')} litrelik gerçek modele bağlanır.
                          O grupta bu hacimde model yoksa, grubun genel kartı gösterilir.
                        </small>
                      )}
                      {!both && product.volume > 0 && (
                        <small className="cmsMuted">Bu kart, seçilen hacimdeki gerçek modele ve /water-tanks/{product.volume} sayfasına bağlanır.</small>
                      )}

                      <div className="adSectorImage">
                        <span className="adSectorImageThumb">
                          {product.image ? <img src={product.image} alt="" /> : <span>Görsel yok</span>}
                        </span>
                        <div>
                          <div className="cmsRowActions">
                            <button type="button" className="cmsButton" onClick={() => pickProductImage(product.key)} disabled={Boolean(uploadingProduct)}>
                              {uploadingProduct === product.key ? 'Yükleniyor…' : product.image ? 'Görseli değiştir' : 'Görsel yükle'}
                            </button>
                            {product.image && (
                              <button type="button" className="cmsButton cmsButtonDanger" onClick={() => setProduct(index, { image: '' })}>Kaldır</button>
                            )}
                          </div>
                          <small className="cmsMuted">İsteğe bağlı. Boş bırakılırsa ürün grubunun / tablonun / seçilen hacmin görseli kullanılır.</small>
                        </div>
                      </div>
                    </div>

                    <span className="cmsRowTools adSectorProductActions">
                      <button type="button" onClick={() => moveProduct(index, -1)} disabled={index === 0} aria-label="Yukarı taşı"><ArrowUp aria-hidden="true" /></button>
                      <button type="button" onClick={() => moveProduct(index, 1)} disabled={index === form.products.length - 1} aria-label="Aşağı taşı"><ArrowDown aria-hidden="true" /></button>
                      <button type="button" className="danger" onClick={() => removeProduct(index, product.i18n?.tr?.name)} aria-label="Ürünü kaldır"><Trash2 aria-hidden="true" /></button>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <div className="cmsCard adSectorProducts">
          <div className="adSectorProductsHead">
            <div>
              <h2>Sayfa Bölümleri ({form.sections.length})</h2>
              <p className="cmsMuted">
                Genel açıklamanın altına, kendi başlığı olan ek bölümler ekleyin (ör. fiyat, model, özellik bilgisi).
                Her bölümün başlığını ve metnini kendiniz yazın; bu şehre dair gerçek olmayan bilgi veya rakamsal iddia eklemeyin.
              </p>
            </div>
            <button type="button" className="cmsButton" onClick={() => addSection()}>
              <Plus aria-hidden="true" /> Bölüm ekle
            </button>
          </div>

          <div className="cmsRowActions">
            {SECTION_TEMPLATES.map((template) => (
              <button key={template} type="button" className="cmsButton cmsButtonGhost" onClick={() => addSection(template)}>
                <Plus aria-hidden="true" /> {template.replace('{sehir}', form.i18n.tr.title || 'Şehir')}
              </button>
            ))}
          </div>

          {form.sections.length === 0 ? (
            <p className="cmsEmpty">Henüz bölüm eklenmedi. Yukarıdaki hazır başlıklardan birini seçin veya “Bölüm ekle” ile başlayın.</p>
          ) : (
            <ol className="adSectorProductList">
              {form.sections.map((section, index) => {
                const sectionText = section.i18n[lang];
                return (
                  <li key={section.key}>
                    <span className="adSectorProductIndex">{index + 1}</span>

                    <div className="adSectorProductFields">
                      <label className="cmsField">
                        <span>Başlık ({activeLanguage.label}){lang === 'tr' ? ' *' : ''}</span>
                        <input
                          dir={activeLanguage.dir}
                          value={sectionText.title}
                          maxLength={160}
                          placeholder={lang === 'tr' ? `ör. ${(form.i18n.tr.title || 'Şehir')} Tonluk Depo Fiyatları` : section.i18n.tr.title}
                          onChange={(event) => setSectionText(index, 'title', event.target.value)}
                        />
                      </label>

                      <label className="cmsField">
                        <span>Metin ({activeLanguage.label})</span>
                        <textarea
                          dir={activeLanguage.dir}
                          rows={6}
                          value={sectionText.body}
                          maxLength={3000}
                          placeholder={lang === 'tr' ? 'Bu başlık altında yazılacak gerçek, bu şehre özel bilgi.' : section.i18n.tr.body}
                          onChange={(event) => setSectionText(index, 'body', event.target.value)}
                        />
                        <small>{sectionText.body.length}/3000</small>
                        <small className="cmsMuted">İç bağlantı eklemek için: [Ürün Tabloları](/product-tables) gibi yazın; sayfada tıklanabilir link olur.</small>
                      </label>
                    </div>

                    <span className="cmsRowTools adSectorProductActions">
                      <button type="button" onClick={() => moveSection(index, -1)} disabled={index === 0} aria-label="Yukarı taşı"><ArrowUp aria-hidden="true" /></button>
                      <button type="button" onClick={() => moveSection(index, 1)} disabled={index === form.sections.length - 1} aria-label="Aşağı taşı"><ArrowDown aria-hidden="true" /></button>
                      <button type="button" className="danger" onClick={() => removeSection(index, section.i18n?.tr?.title)} aria-label="Bölümü kaldır"><Trash2 aria-hidden="true" /></button>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <div className="cmsRowActions adSectorSave">
          <button type="submit" className="cmsButton cmsButtonPrimary" disabled={saving}>{saving ? 'Kaydediliyor…' : 'Kaydet'}</button>
        </div>
      </form>
    </section>
  );
}
