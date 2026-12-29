import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check, ChevronLeft, ChevronRight, Download, Inbox, Paperclip, RotateCcw, Search, Tag, UserRound, X,
} from 'lucide-react';

import { exportSupportTickets, getSupportAssignees, getSupportStats, getSupportTickets } from '../../services/adminApi';
import { notifyTicketsChanged } from '../../services/adminAuth';
import { exportSupportTicketsFile } from './supportExcel';
import useAdminApi from '../../hooks/useAdminApi';
import usePageTitle from '../../hooks/usePageTitle';
import {
  TICKET_CATEGORIES, TICKET_STATUSES, categoryLabel, formatDate, statusLabel, statusTone, ticketReference, timeAgo,
} from '../../components/admin/supportStatus';
import Dropdown from '../../components/ui/Dropdown';

const PAGE_SIZE = 20;
const ALLOWED_STATUS = ['all', ...TICKET_STATUSES.map((status) => status.id)];
const ALLOWED_CATEGORY = ['all', ...TICKET_CATEGORIES.map((category) => category.id)];

/* Support tickets: status tabs with counts, search, paged list */
export default function AdminSupportTickets() {
  usePageTitle('Destek Talepleri');

  const call = useAdminApi();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  // "… talebi silindi." after a delete on the detail page (shown once)
  const [notice, setNotice] = useState(location.state?.notice || '');
  useEffect(() => {
    if (location.state?.notice) navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [location, navigate]);

  // The URL is the single source of truth for filters and paging
  const statusFilter = ALLOWED_STATUS.includes(searchParams.get('status')) ? searchParams.get('status') : 'all';
  const categoryFilter = ALLOWED_CATEGORY.includes(searchParams.get('category')) ? searchParams.get('category') : 'all';
  const page = Math.max(Number.parseInt(searchParams.get('page'), 10) || 1, 1);
  const search = searchParams.get('q') || '';
  const assignee = searchParams.get('assignee') || '';

  const filters = {
    status: statusFilter === 'all' ? undefined : statusFilter,
    category: categoryFilter === 'all' ? undefined : categoryFilter,
    search,
    assignee,
  };

  const [searchInput, setSearchInput] = useState(search);
  const [tickets, setTickets] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, pages: 1 });
  const [assignees, setAssignees] = useState([]);
  const [exporting, setExporting] = useState(false);
  const [exportNote, setExportNote] = useState('');

  function updateParams(changes) {
    const next = { status: statusFilter, category: categoryFilter, page, q: search, assignee, ...changes };
    const params = {};

    if (next.status && next.status !== 'all') params.status = next.status;
    if (next.category && next.category !== 'all') params.category = next.category;
    if (next.page > 1) params.page = String(next.page);
    if (next.q?.trim()) params.q = next.q.trim();
    if (next.assignee) params.assignee = next.assignee;

    setSearchParams(params, { replace: true });
  }

  // Keep the input in sync when the URL changes from outside
  useEffect(() => setSearchInput(search), [search]);

  // Debounce typing before hitting the API
  useEffect(() => {
    if (searchInput.trim() === search) return undefined;
    const timeout = setTimeout(() => updateParams({ q: searchInput, page: 1 }), 350);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        setError('');

        const [response, statsResponse] = await Promise.all([
          call(getSupportTickets, { page, limit: PAGE_SIZE, ...filters }),
          call(getSupportStats).catch(() => null),
        ]);

        if (cancelled) return;
        setTickets(Array.isArray(response.data) ? response.data : []);
        setPagination(response.pagination || { page: 1, limit: PAGE_SIZE, total: 0, pages: 1 });
        if (statsResponse) setStats(statsResponse.data);
        notifyTicketsChanged();
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call, page, statusFilter, categoryFilter, search, assignee, reloadKey]);

  useEffect(() => {
    call(getSupportAssignees).then((response) => setAssignees(Array.isArray(response.data) ? response.data : [])).catch(() => {});
  }, [call]);

  async function download() {
    setExporting(true);
    setExportNote('');

    try {
      const response = await call(exportSupportTickets, filters);
      const count = await exportSupportTicketsFile(response.data || []);
      setExportNote(response.truncated ? `İlk ${count} talep indirildi (en fazla 5000).` : `${count} talep Excel dosyasına aktarıldı.`);
    } catch (err) {
      setExportNote(err.message || 'Dışa aktarılamadı.');
    } finally {
      setExporting(false);
    }
  }

  // A page number past the end (e.g. after filtering) falls back to the last page
  useEffect(() => {
    if (!loading && page > pagination.pages) updateParams({ page: pagination.pages });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, page, pagination.pages]);

  const hasFilters = statusFilter !== 'all' || categoryFilter !== 'all' || Boolean(search) || Boolean(assignee);
  const clearFilters = () => {
    setSearchInput('');
    setSearchParams({}, { replace: true });
  };

  const tabs = [
    { id: 'all', label: 'Tümü', count: stats?.total },
    ...TICKET_STATUSES.map((status) => ({ ...status, count: stats?.[status.id] })),
  ];

  return (
    <section className="adminContent adSupportTickets">
      <header className="adPageHead">
        <div>
          <span className="adEyebrow">Destek</span>
          <h1>Destek Talepleri</h1>
          <p>Sitedeki destek formundan gelen iade, değişim, teknik destek, arıza, şikayet ve ürün soruları. Bir talebi açtığınızda okundu olarak işaretlenir.</p>
        </div>
        {stats && (
          <div className="adHeadActions">
            <div className="adHeadStat">
              <strong>{stats.unread}</strong>
              <span>okunmamış</span>
            </div>
          </div>
        )}
      </header>

      {notice && (
        <div className="adNotice success" role="status">
          <Check aria-hidden="true" />
          <span>{notice}</span>
          <button type="button" className="adIconButton" onClick={() => setNotice('')} aria-label="Kapat"><X aria-hidden="true" /></button>
        </div>
      )}

      <div className="adTabs" role="tablist" aria-label="Duruma göre filtrele">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={statusFilter === tab.id}
            className={statusFilter === tab.id ? 'active' : ''}
            onClick={() => updateParams({ status: tab.id, page: 1 })}
          >
            {tab.tone && <span className={`adStatusDot tone-${tab.tone}`} aria-hidden="true" />}
            {tab.label}
            {typeof tab.count === 'number' && <em>{tab.count}</em>}
          </button>
        ))}
      </div>

      <div className="adToolbar">
        <label className="adSearch">
          <Search aria-hidden="true" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Ad, e-posta, firma, konu veya ürün ara…"
            aria-label="Destek taleplerinde ara"
          />
        </label>
        <Dropdown
          className="adDd"
          icon={Tag}
          value={categoryFilter}
          onChange={(value) => updateParams({ category: value, page: 1 })}
          label="Kategoriye göre filtrele"
          options={[{ value: 'all', label: 'Tüm Kategoriler' }, ...TICKET_CATEGORIES.map((item) => ({ value: item.id, label: item.label }))]}
        />
        <Dropdown
          className="adDd"
          icon={UserRound}
          value={assignee}
          onChange={(value) => updateParams({ assignee: value, page: 1 })}
          label="Sorumlu kişiye göre filtrele"
          options={[
            { value: '', label: 'Tüm Sorumlular' },
            { value: '-', label: 'Atanmamış' },
            ...assignees.map((name) => ({ value: name, label: name })),
          ]}
        />
        <span className="adToolbarCount">{pagination.total} talep</span>
        <button type="button" className="cmsButton cmsButtonInfo" onClick={download} disabled={exporting || !pagination.total} title="Görünen filtrelerle Excel dosyası indir">
          <Download aria-hidden="true" />
          {exporting ? 'Hazırlanıyor…' : 'Excel’e aktar'}
        </button>
        {hasFilters && (
          <button type="button" className="cmsButton" onClick={clearFilters}>
            <RotateCcw aria-hidden="true" />
            Filtreleri Temizle
          </button>
        )}
      </div>

      {exportNote && <p className="adExportNote" role="status">{exportNote}</p>}

      {loading && <div className="adSkeletonList" aria-label="Yükleniyor">{[0, 1, 2, 3].map((i) => <span key={i} />)}</div>}

      {!loading && error && (
        <div className="adState error">
          <h2>Talepler Yüklenemedi</h2>
          <p>{error}</p>
          <button type="button" className="cmsButton cmsButtonPrimary" onClick={() => setReloadKey((key) => key + 1)}>Tekrar Dene</button>
        </div>
      )}

      {!loading && !error && tickets.length === 0 && (
        <div className="adState">
          <span className="adStateIcon" aria-hidden="true"><Inbox /></span>
          <h2>{hasFilters ? 'Bu filtrelere uyan talep yok' : 'Henüz destek talebi yok'}</h2>
          <p>{hasFilters ? 'Aramayı veya durum/kategori filtresini değiştirin.' : 'Sitedeki “Destek Talebi” formundan gelen talepler burada listelenir ve e-postayla bildirilir.'}</p>
          {hasFilters && <button type="button" className="cmsButton" onClick={clearFilters}>Filtreleri Temizle</button>}
        </div>
      )}

      {!loading && !error && tickets.length > 0 && (
        <>
          <div className="adTable" role="table" aria-label="Destek talepleri">
            <div className="adTableHead" role="row">
              <span role="columnheader">Kişi / firma</span>
              <span role="columnheader">Konu</span>
              <span role="columnheader">Durum</span>
              <span role="columnheader">Tarih</span>
            </div>

            {tickets.map((ticket) => (
              <Link key={ticket._id} to={`/admin/support/${ticket._id}`} className={`adTableRow ${!ticket.isRead ? 'unread' : ''}`} role="row">
                <span className="adTableMain" role="cell">
                  <span className="adAvatarSm" aria-hidden="true">{(ticket.name || ticket.email || '?').charAt(0).toLocaleUpperCase('tr')}</span>
                  <span>
                    <strong>
                      {!ticket.isRead && <i className="adUnreadDot" aria-label="Okunmamış" />}
                      {ticket.name || ticket.email}
                    </strong>
                    <small>
                      {[ticket.company, ticketReference(ticket._id)].filter(Boolean).join(' · ')}
                    </small>
                    {ticket.assignee && (
                      <span className="adRowTrack">
                        <span><UserRound aria-hidden="true" />{ticket.assignee}</span>
                      </span>
                    )}
                  </span>
                </span>
                <span className="adTableProduct" role="cell">
                  <span className="adProjectTag">{categoryLabel(ticket.category)}</span>
                  <span>{ticket.subject}</span>
                  {ticket.files?.length > 0 && (
                    <span className="adFileCount" title={`${ticket.files.length} ekli dosya`}><Paperclip aria-hidden="true" />{ticket.files.length}</span>
                  )}
                </span>
                <span role="cell">
                  <span className={`adPill tone-${statusTone(ticket.status)}`}>{statusLabel(ticket.status)}</span>
                </span>
                <span className="adTableDate" role="cell" title={formatDate(ticket.createdAt, true)}>
                  {timeAgo(ticket.createdAt)}
                </span>
              </Link>
            ))}
          </div>

          {pagination.pages > 1 && (
            <nav className="adPager" aria-label="Sayfalar">
              <button type="button" onClick={() => updateParams({ page: page - 1 })} disabled={page <= 1} aria-label="Önceki sayfa">
                <ChevronLeft aria-hidden="true" />
              </button>
              <span>Sayfa {pagination.page} / {pagination.pages}</span>
              <button type="button" onClick={() => updateParams({ page: page + 1 })} disabled={page >= pagination.pages} aria-label="Sonraki sayfa">
                <ChevronRight aria-hidden="true" />
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
