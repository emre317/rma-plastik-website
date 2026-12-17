import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, Copy } from 'lucide-react';

import useAdminApi from '../../hooks/useAdminApi';
import usePageTitle from '../../hooks/usePageTitle';
import { createCity, deleteCity, listCities, updateCity } from '../../services/adminContentApi';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { stripLinks } from '../../components/i18n/LinkedText';
import slugify from '../../utils/slugify';
import { exportCities, exportCitiesTemplate, readCitiesFile } from './cityExcel';

// citySlug (/en/cities/<slug>, /ar/cities/<slug>) is required by the server and not
// auto-filled there — generated here the same way AdminCityEdit does when saving.
const citySlugOf = (i18n) => slugify(i18n?.en?.title || i18n?.tr?.title || '', 60);

// Same default as the public site (client/src/data/cities.js): shown here too, so the
// list preview matches what visitors actually see when a city has no image of its own.
const DEFAULT_CITY_IMAGE = '/images/products/rma-plastik-su-tanki-kapak-1.webp';

/* Cities (Şehirler): one local SEO landing page per city, each with its own text, image and SEO title/description */
export default function AdminCities() {
  usePageTitle('Şehirler');

  const call = useAdminApi();
  const confirm = useConfirm();
  const navigate = useNavigate();

  const [cities, setCities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [copyingId, setCopyingId] = useState('');
  const [excelBusy, setExcelBusy] = useState('');
  const [preview, setPreview] = useState(null);
  const fileInput = useRef(null);

  async function load() {
    try {
      const { data } = await call(listCities);
      setCities(data || []);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function togglePublished(city) {
    try {
      const { data } = await call(updateCity, city._id, { ...city, published: !city.published });
      setCities((list) => list.map((item) => (item._id === city._id ? data : item)));
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  async function move(index, direction) {
    const target = index + direction;
    if (target < 0 || target >= cities.length) return;

    const next = [...cities];
    [next[index], next[target]] = [next[target], next[index]];
    const changed = next
      .map((city, position) => ({ ...city, order: (position + 1) * 10 }))
      .filter((city) => city.order !== cities.find((item) => item._id === city._id).order);

    try {
      setSaving(true);
      await Promise.all(changed.map((city) => call(updateCity, city._id, city)));
      await load();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  }

  async function remove(city) {
    if (!(await confirm({ title: 'Şehir silinsin mi?', message: `"${city.i18n?.tr?.title || city.citySlug}" şehir sayfası sitede kaldırılır.`, confirmLabel: 'Şehri Sil', tone: 'danger' }))) return;

    try {
      await call(deleteCity, city._id);
      setCities((list) => list.filter((item) => item._id !== city._id));
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  // Satır kopyalama: ürünleri/bölümleri hazır olan yeni bir şehir oluşturur (gizli),
  // böylece çok sayıda benzer şehir eklerken her şeyi sıfırdan kurmak gerekmez.
  async function duplicate(city) {
    const baseTitle = city.i18n?.tr?.title || city.citySlug;
    const suffix = (text) => (text ? `${text} (Kopya)` : text);
    const maxOrder = cities.reduce((max, item) => Math.max(max, item.order || 0), 0);

    const i18n = Object.fromEntries(Object.entries(city.i18n || {}).map(([langCode, text]) => [langCode, { ...text, title: suffix(text?.title) }]));

    const body = {
      citySlug: citySlugOf(i18n),
      slugTr: '',
      order: maxOrder + 10,
      published: false,
      footerFeatured: false,
      image: city.image || '',
      i18n,
      products: city.products || [],
      sections: city.sections || [],
    };

    try {
      setCopyingId(city._id);
      setMessage(null);
      const { data } = await call(createCity, body);
      setMessage({ type: 'success', text: `"${baseTitle}" kopyalandı. Yeni şehrin adını ve metnini güncelleyip kaydedin.` });
      navigate(`/admin/cities/${data._id}`);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setCopyingId('');
    }
  }

  async function downloadTemplate() {
    try {
      setExcelBusy('template');
      setMessage(null);
      await exportCitiesTemplate();
    } catch (err) {
      setMessage({ type: 'error', text: `Şablon oluşturulamadı: ${err.message}` });
    } finally {
      setExcelBusy('');
    }
  }

  async function downloadExcel() {
    try {
      setExcelBusy('export');
      setMessage(null);
      const count = await exportCities(cities);
      setMessage({ type: 'success', text: `${count} şehir Excel dosyasına aktarıldı.` });
    } catch (err) {
      setMessage({ type: 'error', text: `Excel dosyası oluşturulamadı: ${err.message}` });
    } finally {
      setExcelBusy('');
    }
  }

  async function readExcel(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      setExcelBusy('read');
      setMessage(null);
      setPreview(await readCitiesFile(file, cities));
    } catch (err) {
      setMessage({ type: 'error', text: `Dosya okunamadı: ${err.message}` });
    } finally {
      setExcelBusy('');
    }
  }

  async function applyExcel() {
    const steps = preview.plan.filter((item) => !item.unchanged);
    let done = 0;

    try {
      setExcelBusy('apply');
      setMessage(null);

      for (const item of steps) {
        const payload = { i18n: item.i18n, order: item.order, published: item.published, footerFeatured: item.footerFeatured, slugTr: item.slugTr };

        if (item.existing) {
          // eslint-disable-next-line no-await-in-loop
          await call(updateCity, item.existing._id, { ...item.existing, ...payload });
        } else {
          // eslint-disable-next-line no-await-in-loop
          await call(createCity, { ...payload, citySlug: citySlugOf(item.i18n), image: '', products: [], sections: [] });
        }
        done += 1;
      }

      setPreview(null);
      setMessage({ type: 'success', text: `${done} şehir Excel'den güncellendi. Yeni şehirler "Gizli" eklendi; kontrol edip yayına alın. Sitede görünmesi için "Yayınla"ya basın.` });
      await load();
    } catch (err) {
      setMessage({ type: 'error', text: `${done}/${steps.length} şehir güncellendi, sonra hata oluştu: ${err.message}` });
      await load();
    } finally {
      setExcelBusy('');
    }
  }

  return (
    <section className="adminContent">
      <header className="adPageHead">
        <div>
          <span className="adEyebrow">Katalog</span>
          <h1>Şehirler</h1>
          <p>
            Şehir bazlı SEO sayfaları (ör. “Mersin Su Deposu”): her şehrin kendi açıklaması, görseli ve SEO başlığı/açıklaması.
            Rakiplerin tek şablonla çoğalttığı sayfaların aksine, her şehir için gerçek ve farklı bir metin yazın.
          </p>
        </div>
        <Link to="/admin/cities/new" className="cmsButton cmsButtonPrimary">+ Yeni Şehir</Link>
      </header>

      {message && <div className={`cmsMessage ${message.type}`}>{message.text}</div>}

      <div className="cmsExcelBar">
        <div>
          <strong>Excel ile toplu şehir ekleme/güncelleme</strong>
          <small>
            Çok sayıda şehir ekleyecekseniz: önce boş şablonu indirin (veya mevcutları dışa aktarıp altına yeni satırlar ekleyin),
            Excel'de doldurun, sonra geri yükleyin. Her satırdan önce değişiklikler önizlenir, hiçbir şey otomatik kaydedilmez.
          </small>
        </div>
        <div className="cmsRowActions">
          <button type="button" className="cmsButton" onClick={downloadTemplate} disabled={Boolean(excelBusy)}>
            {excelBusy === 'template' ? 'Hazırlanıyor…' : 'Boş şablon indir'}
          </button>
          {cities.length > 0 && (
            <button type="button" className="cmsButton cmsButtonInfo" onClick={downloadExcel} disabled={Boolean(excelBusy)}>
              {excelBusy === 'export' ? 'Hazırlanıyor…' : 'Mevcutları Excel’e aktar'}
            </button>
          )}
          <button type="button" className="cmsButton cmsButtonInfo" onClick={() => fileInput.current?.click()} disabled={Boolean(excelBusy)}>
            {excelBusy === 'read' ? 'Okunuyor…' : 'Excel’den içe aktar'}
          </button>
          <input ref={fileInput} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={readExcel} />
        </div>
      </div>

      {preview && (
        <div className="cmsExcelPreview">
          <h2>İçe aktarma önizlemesi</h2>

          {preview.errors.length > 0 && (
            <ul className="cmsExcelErrors">
              {preview.errors.slice(0, 12).map((msg) => <li key={msg}>{msg}</li>)}
              {preview.errors.length > 12 && <li>… ve {preview.errors.length - 12} uyarı daha</li>}
            </ul>
          )}

          {preview.plan.length > 0 && (
            <div className="cmsRowsTableWrap">
              <table className="cmsRowsTable">
                <thead>
                  <tr>
                    <th>Şehir</th>
                    <th>Durum</th>
                    <th>Sıra</th>
                    <th>Yayın</th>
                    <th>Footer</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.plan.filter((item) => !item.unchanged).map((item) => (
                    <tr key={item.existing?._id || item.rowTitle}>
                      <td><strong>{item.i18n.tr.title}</strong></td>
                      <td>{item.existing ? 'Güncellenecek' : 'Yeni şehir (gizli)'}</td>
                      <td>{item.order}</td>
                      <td>{item.published ? 'Yayında' : 'Gizli'}</td>
                      <td>{item.footerFeatured ? 'Evet' : 'Hayır'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {preview.plan.some((item) => item.unchanged) && (
            <p className="cmsMuted">{preview.plan.filter((item) => item.unchanged).length} şehirde değişiklik yok.</p>
          )}

          <p className="cmsHint">
            Yeni şehirlerin "Öne Çıkan Ürünler" ve "Sayfa Bölümleri" boş gelir; panelden ekleyin veya önce bir şehri "Kopyala" ile çoğaltıp
            Excel'de yalnızca adını/metnini değiştirin. Mevcut şehirlerin ürünleri, bölümleri ve görseli korunur.
          </p>

          <div className="cmsRowActions">
            <button
              type="button"
              className="cmsButton cmsButtonPrimary"
              onClick={applyExcel}
              disabled={Boolean(excelBusy) || preview.plan.every((item) => item.unchanged)}
            >
              {excelBusy === 'apply' ? 'Uygulanıyor…' : 'Uygula'}
            </button>
            <button type="button" className="cmsButton" onClick={() => setPreview(null)} disabled={excelBusy === 'apply'}>Vazgeç</button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="adSkeletonList" aria-label="Yükleniyor">{[0, 1, 2].map((i) => <span key={i} />)}</div>
      ) : cities.length === 0 ? (
        <div className="cmsEmpty">
          <p>Henüz şehir eklenmedi. “Yeni Şehir” ile başlayın.</p>
        </div>
      ) : (
        <div className="cmsTable">
          <div className="cmsTableHead cmsCityRow">
            <span>Sıra</span>
            <span>Şehir</span>
            <span>Adres</span>
            <span>Durum</span>
            <span />
          </div>

          {cities.map((city, index) => (
            <div key={city._id} className="cmsCityRow">
              <span className="cmsMuted">{city.order}</span>

              <span className="cmsProductName">
                <img src={city.image || DEFAULT_CITY_IMAGE} alt="" className="cmsThumb" />
                <span>
                  <strong>{city.i18n?.tr?.title || city.citySlug}</strong>
                  <small>{stripLinks(city.i18n?.tr?.description)?.slice(0, 80)}</small>
                </span>
              </span>

              <span className="cmsMuted">/sehirler/{city.slugTr || city.citySlug}</span>

              <span>
                <button
                  type="button"
                  className={`cmsStatus ${city.published ? 'on' : 'off'}`}
                  onClick={() => togglePublished(city)}
                  title="Yayın durumunu değiştir"
                >
                  {city.published ? 'Yayında' : 'Gizli'}
                </button>
              </span>

              <span className="cmsRowActions">
                <button type="button" className="adIconButton" onClick={() => move(index, -1)} disabled={saving || index === 0} aria-label="Yukarı al"><ArrowUp aria-hidden="true" /></button>
                <button type="button" className="adIconButton" onClick={() => move(index, 1)} disabled={saving || index === cities.length - 1} aria-label="Aşağı al"><ArrowDown aria-hidden="true" /></button>
                <Link to={`/admin/cities/${city._id}`} className="cmsButton">Düzenle</Link>
                <button
                  type="button"
                  className="adIconButton"
                  onClick={() => duplicate(city)}
                  disabled={Boolean(copyingId)}
                  title="Şehri kopyala (ürün ve bölümleriyle birlikte yeni bir şehir oluşturur)"
                  aria-label="Şehri kopyala"
                >
                  <Copy aria-hidden="true" />
                </button>
                <button type="button" className="cmsButton cmsButtonDanger" onClick={() => remove(city)}>Sil</button>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
