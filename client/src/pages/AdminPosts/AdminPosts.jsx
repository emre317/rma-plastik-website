import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownUp, CircleDot, Download, FileSpreadsheet, Languages, Search, Tag, Upload } from 'lucide-react';

import useAdminApi from '../../hooks/useAdminApi';
import usePageTitle from '../../hooks/usePageTitle';
import { createPost, deletePost, listPosts, updatePost } from '../../services/adminContentApi';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import Dropdown from '../../components/ui/Dropdown';
import { exportPosts, readPostsFile } from './postExcel';

const LANGS = ['tr', 'en', 'ar'];

const formatDate = (value) =>
  value ? new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value)) : '—';

function statusOf(post) {
  if (post.status !== 'published') return { key: 'draft', label: 'Taslak', cls: 'off' };
  if (post.publishedAt && new Date(post.publishedAt) > new Date()) return { key: 'scheduled', label: 'Zamanlandı', cls: 'scheduled' };
  return { key: 'published', label: 'Yayında', cls: 'on' };
}

const hasLang = (post, lang) => Boolean(post.i18n?.[lang]?.title && post.i18n?.[lang]?.body);

// Folded for search: case and Turkish letters (İ/ı, ş, ğ…) do not matter
const fold = (value) => String(value || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');

const time = (value) => (value ? new Date(value).getTime() : 0);

const SORTS = {
  newest: { label: 'Eklenme: Yeniden Eskiye', key: (post) => time(post.createdAt), dir: -1 },
  oldest: { label: 'Eklenme: Eskiden Yeniye', key: (post) => time(post.createdAt), dir: 1 },
  published: { label: 'Yayın Tarihi: Yeniden Eskiye', key: (post) => time(post.publishedAt), dir: -1 },
  publishedOld: { label: 'Yayın Tarihi: Eskiden Yeniye', key: (post) => time(post.publishedAt), dir: 1 },
  updated: { label: 'Son Düzenleme', key: (post) => time(post.updatedAt), dir: -1 },
};

const STATUS_OPTIONS = [
  { value: '', label: 'Tüm Durumlar' },
  { value: 'published', label: 'Yayında' },
  { value: 'scheduled', label: 'Zamanlandı' },
  { value: 'draft', label: 'Taslak' },
];

const LANG_OPTIONS = [
  { value: '', label: 'Tüm Diller' },
  { value: 'en', label: 'İngilizcesi Var' },
  { value: '!en', label: 'İngilizcesi Eksik' },
  { value: 'ar', label: 'Arapçası Var' },
  { value: '!ar', label: 'Arapçası Eksik' },
];

export default function AdminPosts() {
  usePageTitle('Blog Yazıları');

  const call = useAdminApi();
  const confirm = useConfirm();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [lang, setLang] = useState('');
  const [sort, setSort] = useState('newest');

  const fileInput = useRef(null);
  const [excelBusy, setExcelBusy] = useState('');
  const [notice, setNotice] = useState('');
  // { items, errors } from postExcel.js, shown before anything is saved
  const [preview, setPreview] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await call(listPosts);
      setPosts(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [call]);

  useEffect(() => {
    load();
  }, [load]);

  async function downloadExcel(template) {
    try {
      setExcelBusy(template ? 'template' : 'export');
      setError('');
      setNotice('');
      const { count, skipped } = await exportPosts(posts, { template });
      setNotice(template
        ? 'Boş şablon indirildi. Doldurup “Excel’den İçe Aktar” ile yükleyin.'
        : `${count} yazı Excel’e aktarıldı.${skipped.length ? ` Excel hücresine sığmayan ${skipped.length} metin boş bırakıldı (geri yüklerken değişmez): ${skipped.join(', ')}.` : ''}`);
    } catch (err) {
      setError(`Excel dosyası oluşturulamadı: ${err.message}`);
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
      setError('');
      setNotice('');
      setPreview(await readPostsFile(file, posts));
    } catch (err) {
      setError(`Dosya okunamadı: ${err.message}`);
    } finally {
      setExcelBusy('');
    }
  }

  async function applyExcel() {
    const steps = preview.items.filter((item) => item.action === 'create' || item.action === 'update');
    let created = 0;
    let updated = 0;
    const failed = [];

    setExcelBusy('apply');
    setError('');

    for (const item of steps) {
      try {
        if (item.action === 'create') {
          await call(createPost, item.payload);
          created += 1;
        } else {
          await call(updatePost, item.post._id, item.payload);
          updated += 1;
        }
      } catch (err) {
        failed.push(`${item.line}. satır (${item.title}): ${err.message}`);
      }
    }

    setExcelBusy('');
    setPreview(null);
    setNotice(`Excel’den ${created} yeni yazı eklendi, ${updated} yazı güncellendi. Kontrol edip sitede görünmesi için “Yayınla”ya basın.`);
    if (failed.length) setError(`Kaydedilemeyen satırlar: ${failed.join(' · ')}`);
    await load();
  }

  const categories = useMemo(
    () => [...new Set(posts.map((post) => String(post.i18n?.tr?.category || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr')),
    [posts]
  );

  const shown = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const order = SORTS[sort] || SORTS.newest;

    return posts
      .filter((post) => {
        if (status && statusOf(post).key !== status) return false;
        if (category && String(post.i18n?.tr?.category || '').trim() !== category) return false;
        if (lang && (lang.startsWith('!') ? hasLang(post, lang.slice(1)) : !hasLang(post, lang))) return false;
        if (!words.length) return true;
        const haystack = fold([post.slug, ...LANGS.flatMap((code) => [post.i18n?.[code]?.title, post.i18n?.[code]?.category])].join(' '));
        return words.every((word) => haystack.includes(word));
      })
      .sort((a, b) => (order.key(a) - order.key(b)) * order.dir);
  }, [posts, query, status, category, lang, sort]);

  const filtered = Boolean(query.trim() || status || category || lang);
  const clearFilters = () => { setQuery(''); setStatus(''); setCategory(''); setLang(''); };

  // The date column follows the chosen order
  const order = SORTS[sort] || SORTS.newest;
  const dateColumn = sort === 'published' || sort === 'publishedOld' ? 'Yayın' : sort === 'updated' ? 'Düzenleme' : 'Eklenme';
  const dateOf = (post) => (sort === 'published' || sort === 'publishedOld' ? post.publishedAt : sort === 'updated' ? post.updatedAt : post.createdAt);

  async function remove(post) {
    if (!(await confirm({ title: 'Blog yazısı silinsin mi?', message: `"${post.i18n?.tr?.title || post.slug}" kalıcı olarak silinir; bu işlem geri alınamaz.`, confirmLabel: 'Yazıyı Sil', tone: 'danger' }))) return;

    try {
      await call(deletePost, post._id);
      setPosts((list) => list.filter((item) => item._id !== post._id));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="adminContent">
      <div className="adminPageHeader">
        <div>
          <span className="adminLabel">İÇERİK YÖNETİMİ</span>
          <h1>Blog Yazıları</h1>
        </div>
        <Link to="/admin/posts/new" className="cmsButton cmsButtonPrimary">+ Yeni yazı</Link>
      </div>

      <p className="cmsHint">
        Yazı yalnızca başlığı ve metni dolu olan dillerde yayınlanır. Değişiklikler <strong>Yayınla</strong> ile siteye yansır.
      </p>

      {error && <div className="adminInlineError">{error}</div>}
      {notice && <div className="cmsMessage success">{notice}</div>}

      {!loading && (
        <div className="cmsExcelBar">
          <div>
            <strong><FileSpreadsheet aria-hidden="true" /> Excel ile toplu ekleme</strong>
            <small>Yazıları Türkçe, İngilizce ve Arapça olarak Excel’de hazırlayıp toplu yükleyin. Kaydetmeden önce önizlersiniz.</small>
          </div>
          <div className="cmsRowActions">
            <button type="button" className="cmsButton" onClick={() => downloadExcel(true)} disabled={Boolean(excelBusy)}>
              <Download aria-hidden="true" />
              {excelBusy === 'template' ? 'Hazırlanıyor…' : 'Boş Şablon'}
            </button>
            {posts.length > 0 && (
              <button type="button" className="cmsButton cmsButtonInfo" onClick={() => downloadExcel(false)} disabled={Boolean(excelBusy)}>
                <Download aria-hidden="true" />
                {excelBusy === 'export' ? 'Hazırlanıyor…' : 'Yazıları Excel’e Aktar'}
              </button>
            )}
            <button type="button" className="cmsButton cmsButtonInfo" onClick={() => fileInput.current?.click()} disabled={Boolean(excelBusy)}>
              <Upload aria-hidden="true" />
              {excelBusy === 'read' ? 'Okunuyor…' : 'Excel’den İçe Aktar'}
            </button>
            <input ref={fileInput} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={readExcel} />
          </div>
        </div>
      )}

      {preview && (
        <div className="cmsExcelPreview cmsPostImport">
          <h2>İçe aktarma önizlemesi</h2>

          {preview.errors.length > 0 && (
            <ul className="cmsExcelErrors">
              {preview.errors.map((message) => <li key={message}>{message}</li>)}
            </ul>
          )}

          {preview.items.length > 0 && (
            <>
              <p className="cmsPostImportSummary">
                {[
                  ['create', 'yeni yazı eklenecek'],
                  ['update', 'yazı güncellenecek'],
                  ['unchanged', 'yazıda değişiklik yok'],
                  ['skip', 'satır atlanacak'],
                ].map(([action, label]) => {
                  const count = preview.items.filter((item) => item.action === action).length;
                  return count ? <span key={action} className={`cmsImport-${action}`}><strong>{count}</strong> {label}</span> : null;
                })}
              </p>

              <div className="cmsRowsTableWrap">
                <table className="cmsRowsTable">
                  <thead>
                    <tr>
                      <th>Satır</th>
                      <th>Yazı</th>
                      <th>İşlem</th>
                      <th>Diller</th>
                      <th>Ayrıntı</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.items.map((item) => (
                      <tr key={item.line} className={`cmsImport-${item.action}`}>
                        <td>{item.line}</td>
                        <td>
                          <strong>{item.title || '(başlıksız)'}</strong>
                          {item.slug && <small className="cmsMuted">/blog/{item.slug}</small>}
                        </td>
                        <td>
                          {item.action === 'create' && `Yeni (${item.status !== 'published' ? 'Taslak' : new Date(item.payload.publishedAt) > new Date() ? 'Zamanlandı' : 'Yayında'})`}
                          {item.action === 'update' && 'Güncellenecek'}
                          {item.action === 'unchanged' && 'Değişiklik yok'}
                          {item.action === 'skip' && 'Atlanacak'}
                        </td>
                        <td>
                          {item.langs ? (
                            <span className="cmsLangs">
                              {LANGS.map((lang) => <span key={lang} className={item.langs[lang] ? 'on' : ''}>{lang.toUpperCase()}</span>)}
                            </span>
                          ) : '—'}
                        </td>
                        <td className="cmsPostImportNotes">
                          {item.reason && <span className="cmsMinus">{item.reason}</span>}
                          {item.action === 'update' && <span>Değişen: {item.changes.join(', ')}</span>}
                          {item.warnings.map((warning) => <span key={warning} className="cmsWarn">{warning}</span>)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <p className="cmsHint">Dosyada olmayan yazılar değişmez. Mevcut bir yazıda boş hücre o alanı değiştirmez; kapak görseli ve bağlantılı ürünler korunur.</p>

          <div className="cmsRowActions">
            <button
              type="button"
              className="cmsButton cmsButtonPrimary"
              onClick={applyExcel}
              disabled={Boolean(excelBusy) || !preview.items.some((item) => item.action === 'create' || item.action === 'update')}
            >
              {excelBusy === 'apply' ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
            <button type="button" className="cmsButton" onClick={() => setPreview(null)} disabled={excelBusy === 'apply'}>Vazgeç</button>
          </div>
        </div>
      )}

      {!loading && posts.length > 0 && (
        <div className="adToolbar cmsPostToolbar">
          <label className="adSearch">
            <Search aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Başlık, adres veya kategori ara…"
              aria-label="Blog yazılarında ara"
            />
          </label>
          <Dropdown className="adDd" icon={CircleDot} value={status} onChange={setStatus} label="Duruma göre filtrele" options={STATUS_OPTIONS} />
          {categories.length > 0 && (
            <Dropdown
              className="adDd"
              icon={Tag}
              value={category}
              onChange={setCategory}
              label="Kategoriye göre filtrele"
              options={[{ value: '', label: 'Tüm Kategoriler' }, ...categories.map((name) => ({ value: name, label: name }))]}
            />
          )}
          <Dropdown className="adDd" icon={Languages} value={lang} onChange={setLang} label="Dile göre filtrele" options={LANG_OPTIONS} />
          <Dropdown
            className="adDd"
            icon={ArrowDownUp}
            value={sort}
            onChange={setSort}
            label="Sırala"
            options={Object.entries(SORTS).map(([value, item]) => ({ value, label: item.label }))}
          />
          <span className="adToolbarCount">{filtered ? `${shown.length} / ${posts.length} yazı` : `${posts.length} yazı`}</span>
          {filtered && <button type="button" className="cmsButton" onClick={clearFilters}>Filtreleri Temizle</button>}
        </div>
      )}

      {loading ? (
        <div className="adminLoading">Yükleniyor…</div>
      ) : posts.length === 0 ? (
        <div className="cmsEmpty"><p>Henüz yazı yok. “Yeni yazı” ile ilk yazınızı ekleyin.</p></div>
      ) : shown.length === 0 ? (
        <div className="cmsEmpty"><p>Bu filtreye uyan yazı yok.</p></div>
      ) : (
        <div className="cmsTable">
          <div className="cmsTableHead cmsPostRow">
            <span>Yazı</span>
            <span>Kategori</span>
            <span>Diller</span>
            <span>
              <button
                type="button"
                className="cmsSortHead"
                onClick={() => setSort(sort === 'newest' ? 'oldest' : 'newest')}
                title="Eklenme tarihine göre sırala"
              >
                {dateColumn} {order.dir === 1 ? '↑' : '↓'}
              </button>
            </span>
            <span>Durum</span>
            <span />
          </div>

          {shown.map((post) => {
            const state = statusOf(post);

            return (
              <div key={post._id} className="cmsPostRow">
                <span className="cmsProductName">
                  {post.coverImage ? <img src={post.coverImage} alt="" /> : <span className="cmsThumbEmpty" aria-hidden="true" />}
                  <span>
                    <strong>{post.i18n?.tr?.title || '(başlıksız)'}</strong>
                    <small>/blog/{post.slug}</small>
                  </span>
                </span>

                <span className="cmsMuted">{post.i18n?.tr?.category || '—'}</span>

                <span className="cmsLangs">
                  {LANGS.map((lang) => (
                    <span key={lang} className={post.i18n?.[lang]?.title && post.i18n?.[lang]?.body ? 'on' : ''}>
                      {lang.toUpperCase()}
                    </span>
                  ))}
                </span>

                <span className="cmsMuted">{formatDate(dateOf(post))}</span>

                <span className="cmsPostStatus">
                  <span className={`cmsStatus ${state.cls}`}>{state.label}</span>
                  {state.key !== 'draft' && post.publishedAt && sort !== 'published' && sort !== 'publishedOld' && <small>{formatDate(post.publishedAt)}</small>}
                </span>

                <span className="cmsRowActions">
                  <Link to={`/admin/posts/${post._id}`} className="cmsButton">Düzenle</Link>
                  <button type="button" className="cmsButton cmsButtonDanger" onClick={() => remove(post)}>Sil</button>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
