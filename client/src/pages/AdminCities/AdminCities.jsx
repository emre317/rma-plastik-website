import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp } from 'lucide-react';

import useAdminApi from '../../hooks/useAdminApi';
import usePageTitle from '../../hooks/usePageTitle';
import { deleteCity, listCities, updateCity } from '../../services/adminContentApi';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { stripLinks } from '../../components/i18n/LinkedText';

// Same default as the public site (client/src/data/cities.js): shown here too, so the
// list preview matches what visitors actually see when a city has no image of its own.
const DEFAULT_CITY_IMAGE = '/images/products/rma-plastik-su-tanki-kapak-1.webp';

/* Cities (Şehirler): one local SEO landing page per city, each with its own text, image and SEO title/description */
export default function AdminCities() {
  usePageTitle('Şehirler');

  const call = useAdminApi();
  const confirm = useConfirm();

  const [cities, setCities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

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
                <button type="button" className="cmsButton cmsButtonDanger" onClick={() => remove(city)}>Sil</button>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
