import {
  useEffect, useMemo, useRef, useState,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Banknote, Clock3, Crown, Download, Flag, Flame, FlaskConical, FileCheck2, Globe2, Inbox,
  MapPin, Megaphone, Package, Radio, TrendingUp, Trophy, UserRound, XCircle,
} from 'lucide-react';

import { getQuoteAssignees, getQuoteReport } from '../../services/adminApi';
import useAdminApi from '../../hooks/useAdminApi';
import usePageTitle from '../../hooks/usePageTitle';
import { useAdminSession } from '../../components/admin/AdminSession';
import { LANGUAGE_LABELS, QUOTE_STATUSES, lossReasonLabel, todayValue } from '../../components/admin/quoteStatus';
import { formatMoney } from '../../data/offerText';
import { exportReportFile } from '../AdminQuotes/quoteExcel';
import DateField from '../../components/ui/DateField';
import Dropdown from '../../components/ui/Dropdown';

const nf = new Intl.NumberFormat('tr-TR');
const pf = new Intl.NumberFormat('tr-TR', { style: 'percent', maximumFractionDigits: 0 });

// "2026-03" -> "Mar 2026"
const monthLabel = (month, style = 'short') => {
  const [year, number] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('tr-TR', { month: style, year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, number - 1, 1)));
};

// "2026-03" -> "Mar" (the year is shown under the first column and every January)
const shortMonth = (month) => {
  const [year, number] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('tr-TR', { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(year, number - 1, 1)));
};

const shiftMonths = (months) => {
  const [year, month] = todayValue().split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 - months + 1, 1));
  return date.toISOString().slice(0, 10);
};

const year = Number(todayValue().slice(0, 4));

const RANGES = [
  { id: 'month', label: 'Bu Ay', from: () => `${todayValue().slice(0, 7)}-01` },
  { id: '1m', label: 'Son 1 Ay', from: () => shiftMonths(1) },
  { id: '3m', label: 'Son 3 ay', from: () => shiftMonths(3) },
  { id: '6m', label: 'Son 6 ay', from: () => shiftMonths(6) },
  { id: '12m', label: 'Son 12 ay', from: () => shiftMonths(12) },
  { id: 'ytd', label: 'Bu Yıl', from: () => `${year}-01-01` },
  { id: 'last', label: 'Geçen Yıl', from: () => `${year - 1}-01-01`, to: () => `${year - 1}-12-31` },
  { id: 'all', label: 'Tümü', from: () => '' },
];

// Every month between two "YYYY-MM" values, inclusive
function monthsBetween(first, last) {
  const months = [];
  let [y, m] = first.split('-').map(Number);
  const [ly, lm] = last.split('-').map(Number);

  while ((y < ly || (y === ly && m <= lm)) && months.length < 120) {
    months.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }

  return months;
}

/* Ranked horizontal bars (one series): label, bar, value */
function RankList({ rows, label, value, suffix, link, limit = 10 }) {
  const [expanded, setExpanded] = useState(false);
  const max = Math.max(1, ...rows.map(value));
  const shown = expanded ? rows : rows.slice(0, limit);

  if (!rows.length) return <p className="adEmpty">Bu dönemde veri yok.</p>;

  return (
    <>
      <ol className="adRank">
        {shown.map((row) => {
          const name = label(row);
          const content = (
            <>
              <span className="adRankName" title={name}>{name}</span>
              <span className="adRankTrack" aria-hidden="true">
                <span style={{ width: `${(value(row) / max) * 100}%` }} />
              </span>
              <span className="adRankValue">{nf.format(value(row))}{suffix ? <small>{suffix(row)}</small> : null}</span>
            </>
          );

          const to = link?.(row);
          return <li key={name}>{to ? <Link to={to}>{content}</Link> : <div>{content}</div>}</li>;
        })}
      </ol>
      {rows.length > limit && (
        <button type="button" className="adRankMore" onClick={() => setExpanded((open) => !open)}>
          {expanded ? 'Daha az göster' : `Tümünü göster (${rows.length})`}
        </button>
      )}
    </>
  );
}

const AVATAR_COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'];

// A stable color and initials per name, so the same rep always gets the same avatar
function avatarColor(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function initialsOf(name) {
  return name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0].toLocaleUpperCase('tr')).join('');
}

// Counts up from the previously shown value instead of jumping straight to the new one
function useCountUp(value, duration = 700) {
  const [display, setDisplay] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    if (from.current === value) return undefined;
    const start = from.current;
    const startTime = performance.now();
    let frame;

    const tick = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - (1 - t) ** 3;
      setDisplay(Math.round(start + (value - start) * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
      else from.current = value;
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return display;
}

// "▲3" / "▼1 geçen döneme göre": null delta (no comparable previous period) renders nothing.
// `invert` is for metrics where more is bad (e.g. kaybedilen): the arrow still points at the
// real direction, only the color swaps, so a rise there reads red, not a misleading green.
function TrendBadge({ delta, compact = false, unit = '', invert = false }) {
  if (delta == null) return null;
  const up = delta > 0;
  const down = delta < 0;
  const good = invert ? down : up;
  const bad = invert ? up : down;

  return (
    <span className={`adPerfTrend ${good ? 'up' : bad ? 'down' : 'flat'}`}>
      {up ? '▲' : down ? '▼' : '–'}{Math.abs(delta)}{unit}
      {!compact && <small>geçen döneme göre</small>}
    </span>
  );
}

/*
  Top-of-page personal scorecard: the signed-in rep sees their own standing
  first (rank, requests, win rate), with the whole team's board underneath so
  it reads as a real leaderboard, not just a private stat — a nudge, not a
  lecture. The dropdown switches whose card is shown (a manager checking on
  someone, or a rep sizing up the competition); the Adet/Tutar toggle switches
  what the ranking itself is won on.
*/
function PerformanceCard({ leaderboard, ownName, selected, onSelect }) {
  const [mode, setMode] = useState('count');
  const metricOf = (row) => (mode === 'value' ? row.wonValue : row.won);
  const formatMetric = (value) => (mode === 'value' ? formatMoney(value, 'TRY', 'tr') : `${nf.format(value)} kazanım`);

  const sorted = useMemo(
    () => [...leaderboard].sort((a, b) => metricOf(b) - metricOf(a) || b.count - a.count),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [leaderboard, mode]
  );
  const max = Math.max(1, ...sorted.map(metricOf));
  const me = sorted.find((row) => row.assignee === selected);
  const rank = me ? sorted.indexOf(me) + 1 : null;
  const leader = sorted[0];
  const decided = me ? me.won + me.lost : 0;
  const winRate = decided ? me.won / decided : null;
  const wonDelta = me?.prevWon != null ? me.won - me.prevWon : null;

  const mostImproved = useMemo(() => {
    const withDelta = leaderboard.filter((row) => row.prevWon != null).map((row) => ({ assignee: row.assignee, delta: row.won - row.prevWon }));
    if (!withDelta.length) return null;
    const best = withDelta.reduce((a, b) => (b.delta > a.delta ? b : a));
    return best.delta > 0 ? best.assignee : null;
  }, [leaderboard]);

  const nameOf = (assignee) => (assignee === ownName ? `${assignee} (Siz)` : assignee);

  const countDisplay = nf.format(useCountUp(me?.count || 0));
  const quotedDisplay = nf.format(useCountUp(me?.quoted || 0));
  const wonDisplay = nf.format(useCountUp(me?.won || 0));
  const winRateDisplay = useCountUp(winRate != null ? Math.round(winRate * 100) : 0);

  const leadMargin = me && rank === 1 && sorted.length > 1 ? metricOf(me) - metricOf(sorted[1]) : null;
  const gapToLead = me && leader && rank > 1
    ? (mode === 'value' ? Math.max(0, metricOf(leader) - metricOf(me)) : metricOf(leader) - metricOf(me) + 1)
    : null;

  return (
    <div className="adCard adPerf">
      <div className="adCardHead">
        <h2><Trophy aria-hidden="true" />Performans</h2>
        <div className="adPerfHeadActions">
          <div className="adSegment" role="group" aria-label="Sıralama ölçütü">
            <button type="button" className={mode === 'count' ? 'active' : ''} aria-pressed={mode === 'count'} onClick={() => setMode('count')}>Adet</button>
            <button type="button" className={mode === 'value' ? 'active' : ''} aria-pressed={mode === 'value'} onClick={() => setMode('value')}>Tutar (₺)</button>
          </div>
          {sorted.length > 0 && (
            <Dropdown
              className="adDd"
              icon={UserRound}
              value={selected}
              onChange={onSelect}
              label="Satışçı seç"
              options={sorted.map((row) => ({ value: row.assignee, label: nameOf(row.assignee) }))}
            />
          )}
        </div>
      </div>

      {!sorted.length ? (
        <p className="adEmpty">Bu dönemde atanmış talep yok.</p>
      ) : !me ? (
        <p className="adEmpty">Seçilen satışçının bu dönemde talebi yok.</p>
      ) : (
        <>
          <div className="adPerfHero">
            <div className="adPerfRank">
              <span className="adPerfRankIcon" aria-hidden="true">{rank === 1 ? <Crown /> : rank}</span>
              <div>
                <strong>{rank === 1 ? 'Zirvedesiniz' : `${sorted.length} satışçı arasında ${rank}.`}</strong>
                <span>{nameOf(me.assignee)}</span>
                {leadMargin != null && <small className="adPerfSub">2. sıradaki {nameOf(sorted[1].assignee)}’yı {formatMetric(leadMargin)} farkla geride bırakıyorsunuz</small>}
                {gapToLead != null && <small className="adPerfSub">1. sıraya çıkmak için {formatMetric(gapToLead)} daha gerekiyor</small>}
              </div>
            </div>
            <div className="adPerfStats">
              <div><strong>{countDisplay}</strong><span>Talep</span></div>
              <div><strong>{quotedDisplay}</strong><span>Teklif Verildi</span></div>
              <div className="good">
                <strong>{wonDisplay}</strong><span>Kazanılan</span>
                <TrendBadge delta={wonDelta} compact />
              </div>
              <div className={winRate != null && winRate < 0.3 ? 'bad' : ''}>
                <strong>{winRate != null ? `%${winRateDisplay}` : '—'}</strong><span>Kazanma Oranı</span>
              </div>
            </div>
          </div>

          {me.topLossReason && (
            <p className="adPerfNote">En sık kaybetme nedeni: <strong>{lossReasonLabel(me.topLossReason) || 'Belirtilmemiş'}</strong></p>
          )}

          <ol className="adRank adPerfBoard">
            {sorted.map((row, index) => {
              const delta = mode === 'count' && row.prevWon != null ? row.won - row.prevWon : null;
              return (
                <li key={row.assignee} className={row.assignee === selected ? 'me' : ''}>
                  <div>
                    <span className="adPerfPos" aria-hidden="true">{index === 0 ? <Crown /> : index + 1}</span>
                    <span className="adPerfAvatar" aria-hidden="true" style={{ background: avatarColor(row.assignee) }}>{initialsOf(row.assignee)}</span>
                    <span className="adPerfNameWrap">
                      <span className="adRankName" title={row.assignee}>{nameOf(row.assignee)}</span>
                      {row.assignee === mostImproved && (
                        <span className="adPerfBadge improved"><TrendingUp aria-hidden="true" />En çok gelişen</span>
                      )}
                    </span>
                    <span className="adRankTrack" aria-hidden="true"><span style={{ width: `${(metricOf(row) / max) * 100}%` }} /></span>
                    <span className="adRankValue">
                      {mode === 'value' ? formatMoney(row.wonValue, 'TRY', 'tr') : nf.format(row.won)}
                      <small>{mode === 'value' ? 'ciro' : 'kazanıldı'}</small>
                      <TrendBadge delta={delta} compact />
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}

/* Sales report: requests by month, country, product, status and assignee */
export default function AdminQuoteReports() {
  usePageTitle('Satış Raporu');

  const call = useAdminApi();
  const { admin } = useAdminSession();

  const [range, setRange] = useState('month');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [assignee, setAssignee] = useState('');
  const [assignees, setAssignees] = useState([]);
  const [perfSelected, setPerfSelected] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    call(getQuoteAssignees).then((response) => setAssignees(Array.isArray(response.data) ? response.data : [])).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const period = useMemo(() => {
    if (range === 'custom') return { from: custom.from, to: custom.to };
    const preset = RANGES.find((item) => item.id === range);
    return { from: preset.from(), to: preset.to ? preset.to() : '' };
  }, [range, custom]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        setError('');
        const response = await call(getQuoteReport, { ...period, assignee });
        if (!cancelled) setReport(response.data);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [call, period.from, period.to, assignee]);

  // Whose scorecard the performance card shows: the signed-in rep's own by
  // default; falls back to the top performer once their own name has no rows
  // left in the period (e.g. a manager account, or no requests yet)
  useEffect(() => {
    const board = report?.leaderboard || [];
    if (!board.length) {
      if (perfSelected) setPerfSelected('');
      return;
    }
    if (board.some((row) => row.assignee === perfSelected)) return;
    const own = board.find((row) => row.assignee === admin?.name);
    setPerfSelected(own ? own.assignee : board[0].assignee);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report]);

  // Months with no requests are shown as empty columns
  const months = useMemo(() => {
    if (!report) return [];
    const found = new Map(report.byMonth.map((row) => [row.month, row]));
    const first = period.from ? period.from.slice(0, 7) : report.byMonth[0]?.month;
    const last = period.to ? period.to.slice(0, 7) : todayValue().slice(0, 7);
    if (!first) return [];
    return monthsBetween(first, last).map((month) => found.get(month) || { month, count: 0, quoted: 0, won: 0, lost: 0 });
  }, [report, period.from, period.to]);

  const quotedTotal = report ? report.byMonth.reduce((sum, row) => sum + row.quoted, 0) : 0;
  const countries = report ? report.byCountry.filter((row) => row.country !== 'Belirtilmemiş').length : 0;
  const topProduct = report?.byProduct.find((row) => row.name !== 'Genel Talep');
  const maxMonth = Math.max(1, ...months.map((row) => row.count));
  const ticks = [maxMonth, Math.round(maxMonth / 2), 0].filter((tick, index, all) => all.indexOf(tick) === index);
  const statusCount = (id) => report?.byStatus.find((row) => row.status === id)?.count || 0;
  const won = report?.outcomes?.won || 0;
  const lost = report?.outcomes?.lost || 0;
  const decided = won + lost;

  // "vs. last period" arrows for the top KPIs: null (no arrow) when the range has no fixed start
  const prevTotals = report?.previousTotals || null;
  const totalDelta = prevTotals ? report.total - prevTotals.total : null;
  const wonDelta = prevTotals ? won - prevTotals.won : null;
  const lostDelta = prevTotals ? lost - prevTotals.lost : null;
  const prevDecided = prevTotals ? prevTotals.won + prevTotals.lost : 0;
  const winRateDelta = prevTotals && decided && prevDecided
    ? Math.round((won / decided - prevTotals.won / prevDecided) * 100)
    : null;

  // Funnel: how many requests have reached at least this stage (current status is forward-only
  // in normal use, so a request further along counts for every earlier stage too)
  const funnelStages = QUOTE_STATUSES.map((status, index) => ({
    ...status,
    count: QUOTE_STATUSES.slice(index).reduce((sum, item) => sum + statusCount(item.id), 0),
  }));

  const followUps = report?.followUps || { pending: 0, overdue: 0 };

  const rangeLabel = range === 'custom'
    ? [custom.from || 'başlangıç', custom.to || 'bugün'].join(' – ')
    : RANGES.find((item) => item.id === range)?.label;

  async function download() {
    setExporting(true);

    try {
      await exportReportFile({ ...report, byMonth: months, quotedTotal, won, lost }, { rangeLabel, monthLabel: (month) => monthLabel(month, 'long') });
    } catch (err) {
      setError(err.message || 'Rapor indirilemedi.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="adminContent adReport">
      <Link to="/admin/quotes" className="adBack"><ArrowLeft aria-hidden="true" />Teklif Talepleri</Link>

      <header className="adPageHead">
        <div>
          <span className="adEyebrow">Satış</span>
          <h1>Satış Raporu</h1>
          <p>Siteden gelen teklif taleplerinin aya, ülkeye, ürüne, kanala ve sorumluya göre dağılımı; kazanma oranı ve proforma tutarları. Tarihler talebin geldiği güne göredir.</p>
        </div>
        <button type="button" className="cmsButton cmsButtonInfo" onClick={download} disabled={!report || exporting || !report.total}>
          <Download aria-hidden="true" />
          {exporting ? 'Hazırlanıyor…' : 'Excel’e aktar'}
        </button>
      </header>

      {report && (
        <PerformanceCard
          leaderboard={report.leaderboard}
          ownName={admin?.name}
          selected={perfSelected}
          onSelect={setPerfSelected}
        />
      )}

      <div className="adReportFilters">
        <div className="adSegment" role="group" aria-label="Dönem">
          {RANGES.map((item) => (
            <button key={item.id} type="button" className={range === item.id ? 'active' : ''} aria-pressed={range === item.id} onClick={() => setRange(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <div className="adDateRange">
          <DateField value={range === 'custom' ? custom.from : period.from} max={custom.to || undefined} aria-label="Başlangıç tarihi" onChange={(event) => { setCustom({ ...custom, from: event.target.value, to: range === 'custom' ? custom.to : period.to }); setRange('custom'); }} />
          <span aria-hidden="true">–</span>
          <DateField value={range === 'custom' ? custom.to : period.to} min={custom.from || undefined} aria-label="Bitiş tarihi" onChange={(event) => { setCustom({ from: range === 'custom' ? custom.from : period.from, to: event.target.value }); setRange('custom'); }} />
        </div>
        <Dropdown
          className="adDd"
          icon={UserRound}
          value={assignee}
          onChange={setAssignee}
          label="Satışçıya göre filtrele"
          options={[{ value: '', label: 'Tüm Satışçılar' }, ...assignees.map((name) => ({ value: name, label: name }))]}
        />
      </div>

      {error && <div className="adminInlineError" role="alert">{error}</div>}

      {loading && !report && <div className="adSkeletonList" aria-label="Yükleniyor">{[0, 1, 2].map((i) => <span key={i} />)}</div>}

      {report && (
        <div className={`adReportBody ${loading ? 'loading' : ''}`}>
          <div className="adRepKpis">
            <div className="adRepKpi">
              <span className="adRepKpiIcon" aria-hidden="true"><Inbox /></span>
              <span>Toplam Talep</span>
              <strong>{nf.format(report.total)}</strong>
              <TrendBadge delta={totalDelta} compact />
              <small>{rangeLabel}</small>
            </div>
            <div className="adRepKpi">
              <span className="adRepKpiIcon" aria-hidden="true"><FileCheck2 /></span>
              <span>Teklif verildi / kapandı</span>
              <strong>{nf.format(quotedTotal)}</strong>
              <small>{report.total ? `Taleplerin ${pf.format(quotedTotal / report.total)}’i` : '—'}</small>
            </div>
            <div className="adRepKpi">
              <span className="adRepKpiIcon" aria-hidden="true"><Globe2 /></span>
              <span>Ülke</span>
              <strong>{nf.format(countries)}</strong>
              <small>{report.byCountry[0] && report.byCountry[0].country !== 'Belirtilmemiş' ? `En çok: ${report.byCountry[0].country}` : 'Ülkesi belirtilen talep'}</small>
            </div>
            <div className="adRepKpi">
              <span className="adRepKpiIcon" aria-hidden="true"><Flame /></span>
              <span>En çok istenen</span>
              <strong className="adRepKpiText" title={topProduct?.name}>{topProduct?.name || '—'}</strong>
              <small>{topProduct ? `${nf.format(topProduct.requests)} talep · ${nf.format(topProduct.pieces)} adet` : 'Ürün seçilen talep yok'}</small>
            </div>
          </div>

          <div className="adRepKpis adRepKpisFive">
            <div className="adRepKpi accent">
              <span className="adRepKpiIcon" aria-hidden="true"><TrendingUp /></span>
              <span>Kazanma Oranı</span>
              <strong>{decided ? pf.format(won / decided) : '—'}</strong>
              <TrendBadge delta={winRateDelta} compact unit=" puan" />
              <small>{decided ? `Sonuçlanan ${nf.format(decided)} talepten` : 'Henüz sonuçlanan talep yok'}</small>
            </div>
            <div className="adRepKpi good">
              <span className="adRepKpiIcon" aria-hidden="true"><Trophy /></span>
              <span>Kazanılan</span>
              <strong>{nf.format(won)}</strong>
              <TrendBadge delta={wonDelta} compact />
              <small><Link to="/admin/quotes?outcome=won">Talepleri gör</Link></small>
            </div>
            <div className="adRepKpi bad">
              <span className="adRepKpiIcon" aria-hidden="true"><XCircle /></span>
              <span>Kaybedilen</span>
              <strong>{nf.format(lost)}</strong>
              <TrendBadge delta={lostDelta} compact invert />
              <small>{report.byLossReason[0] ? `En sık neden: ${lossReasonLabel(report.byLossReason[0].reason)}` : <Link to="/admin/quotes?outcome=lost">Talepleri gör</Link>}</small>
            </div>
            <div className="adRepKpi">
              <span className="adRepKpiIcon" aria-hidden="true"><Clock3 /></span>
              <span>Sonuçlanmamış</span>
              <strong>{nf.format(Math.max(0, report.total - decided))}</strong>
              <small><Link to="/admin/quotes?outcome=open">Açık talepleri gör</Link></small>
            </div>
            <div className={`adRepKpi ${followUps.overdue ? 'bad' : ''}`}>
              <span className="adRepKpiIcon" aria-hidden="true"><Clock3 /></span>
              <span>Takip Bekleyen</span>
              <strong>{nf.format(followUps.pending)}</strong>
              <small>{followUps.overdue ? `${nf.format(followUps.overdue)} gecikmiş` : 'Gecikmiş takip yok'}</small>
            </div>
          </div>

          {/* Proforma amounts per currency */}
          <div className="adCard">
            <div className="adCardHead">
              <h2><Banknote aria-hidden="true" />Proforma Tutarları</h2>
              <span className="adHint">KDV hariç · para birimine göre{assignee ? ` · ${assignee}` : ''}</span>
            </div>
            {report.byCurrency.length ? (
              <div className="adMoneyTable" role="table" aria-label="Proforma tutarları">
                <div className="adMoneyRow head" role="row">
                  <span role="columnheader">Para Birimi</span>
                  <span role="columnheader">Proforma</span>
                  <span role="columnheader">Teklif Edilen</span>
                  <span role="columnheader">Ortalama</span>
                  <span role="columnheader">Kazanılan</span>
                  <span role="columnheader">Kaybedilen</span>
                </div>
                {report.byCurrency.map((row) => (
                  <div key={row.currency} className="adMoneyRow" role="row">
                    <span role="cell"><strong>{row.currency}</strong></span>
                    <span role="cell">{nf.format(row.offers)}<small>{nf.format(row.sent)} gönderildi</small></span>
                    <span role="cell" dir="ltr">{formatMoney(row.offered, row.currency, 'tr')}</span>
                    <span role="cell">
                      <span dir="ltr">{formatMoney(row.average, row.currency, 'tr')}</span>
                      {row.avgDelta != null && row.avgDelta !== 0 && (
                        <span className={`adPerfTrend ${row.avgDelta > 0 ? 'up' : 'down'}`}>
                          {row.avgDelta > 0 ? '▲' : '▼'}<span dir="ltr">{formatMoney(Math.abs(row.avgDelta), row.currency, 'tr')}</span>
                        </span>
                      )}
                    </span>
                    <span role="cell" className="won">
                      <span dir="ltr">{formatMoney(row.wonValue, row.currency, 'tr')}</span>
                      <small>{nf.format(row.won)} proforma{row.offered ? ` · tutarın ${pf.format(row.wonValue / row.offered)}’i` : ''}</small>
                    </span>
                    <span role="cell" className="lost">
                      <span dir="ltr">{formatMoney(row.lostValue, row.currency, 'tr')}</span>
                      <small>{nf.format(row.lost)} proforma</small>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="adEmpty">Bu dönemde fiyatlı proforma yok. Proformalar talebin detayından hazırlanır.</p>
            )}
          </div>

          {/* Requests per month (single series) */}
          <div className="adCard">
            <div className="adCardHead">
              <h2>Aylık teklif talepleri</h2>
              <span className="adHint"><i className="adLineSwatch" aria-hidden="true" />Çizgi: kazanma oranı · Sütunun üzerine gelince ayrıntı görünür</span>
            </div>

            {months.length ? (
              <div className="adColumns" role="table" aria-label="Aylık teklif talepleri">
                <div className="adColumnsAxis" aria-hidden="true">
                  {ticks.map((tick) => <span key={tick} style={{ bottom: `${(tick / maxMonth) * 100}%` }}>{nf.format(tick)}</span>)}
                </div>
                <div className="adColumnsPlot" onMouseLeave={() => setHover(null)}>
                  {ticks.map((tick) => <i key={tick} className="adColumnsGrid" style={{ bottom: `${(tick / maxMonth) * 100}%` }} aria-hidden="true" />)}
                  {months.some((row) => row.won + row.lost > 0) && (
                    <svg className="adColumnsLine" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                      <polyline
                        vectorEffect="non-scaling-stroke"
                        points={months
                          .map((row, index) => {
                            const decidedMonth = row.won + row.lost;
                            if (!decidedMonth) return null;
                            const x = ((index + 0.5) / months.length) * 100;
                            const y = 100 - (row.won / decidedMonth) * 100;
                            return `${x},${y}`;
                          })
                          .filter(Boolean)
                          .join(' ')}
                      />
                    </svg>
                  )}
                  {months.map((row, index) => (
                    <div
                      key={row.month}
                      role="row"
                      className={`adColumn ${hover === index ? 'active' : ''}`}
                      tabIndex={0}
                      onMouseEnter={() => setHover(index)}
                      onFocus={() => setHover(index)}
                      onBlur={() => setHover(null)}
                    >
                      <span className="adColumnBar" style={{ height: `${(row.count / maxMonth) * 100}%` }} aria-hidden="true" />
                      <span className="adColumnLabel" role="cell">
                        {shortMonth(row.month)}
                        {(index === 0 || row.month.endsWith('-01')) && <em>{row.month.slice(0, 4)}</em>}
                      </span>
                      <span className="visuallyHidden" role="cell">{row.count} talep, {row.quoted} teklif verildi veya kapandı</span>
                      {hover === index && (
                        <span className={`adColumnTip ${index > months.length / 2 ? 'left' : ''}`} role="tooltip">
                          <strong>{monthLabel(row.month, 'long')}</strong>
                          <span><em>Talep</em>{nf.format(row.count)}</span>
                          <span><em>Teklif verildi / kapandı</em>{nf.format(row.quoted)}</span>
                          {row.count > 0 && <span><em>Teklif oranı</em>{pf.format(row.quoted / row.count)}</span>}
                          {row.won + row.lost > 0 && <span><em>Kazanma oranı</em>{pf.format(row.won / (row.won + row.lost))}</span>}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="adEmpty">Bu dönemde talep yok.</p>
            )}
          </div>

          <div className="adReportGrid">
            <div className="adCard">
              <div className="adCardHead">
                <h2><Globe2 aria-hidden="true" />Ülkeler</h2>
                <span className="adHint">Talep Sayısı</span>
              </div>
              <RankList
                rows={report.byCountry}
                label={(row) => row.country}
                value={(row) => row.count}
                suffix={(row) => pf.format(row.count / Math.max(1, report.total))}
                link={(row) => (row.country === 'Belirtilmemiş' ? '/admin/quotes' : `/admin/quotes?q=${encodeURIComponent(row.country)}`)}
              />
            </div>

            <div className="adCard">
              <div className="adCardHead">
                <h2><FlaskConical aria-hidden="true" />Stoklanacak Ürün</h2>
                <span className="adHint">Belirtilen talepler</span>
              </div>
              <RankList
                rows={report.byStored || []}
                label={(row) => row.stored}
                value={(row) => row.count}
                suffix={(row) => pf.format(row.count / Math.max(1, (report.byStored || []).reduce((sum, item) => sum + item.count, 0)))}
                link={(row) => `/admin/quotes?q=${encodeURIComponent(row.stored)}`}
              />
            </div>

            <div className="adCard">
              <div className="adCardHead">
                <h2><MapPin aria-hidden="true" />Teslimat Şehri</h2>
                <span className="adHint">Talep Sayısı</span>
              </div>
              <RankList
                rows={report.byCity || []}
                label={(row) => row.city}
                value={(row) => row.count}
                suffix={(row) => pf.format(row.count / Math.max(1, report.total))}
                link={(row) => `/admin/quotes?q=${encodeURIComponent(row.city)}`}
              />
            </div>

            <div className="adCard">
              <div className="adCardHead">
                <h2><Package aria-hidden="true" />Ürünler</h2>
                <span className="adHint">Talep · toplam adet</span>
              </div>
              <RankList
                rows={report.byProduct}
                label={(row) => row.name}
                value={(row) => row.requests}
                suffix={(row) => `${nf.format(row.pieces)} adet`}
                link={(row) => (row.name === 'Genel Talep' ? null : `/admin/quotes?q=${encodeURIComponent(row.name)}`)}
              />
            </div>

            <div className="adCard">
              <div className="adCardHead">
                <h2>Durumlar</h2>
                <span className="adHint">Huni: aşamaya ulaşan talepler</span>
              </div>
              <ol className="adFunnel">
                {funnelStages.map((stage, index) => {
                  const base = funnelStages[0].count || 1;
                  const share = stage.count / base;
                  const widthPct = funnelStages[0].count ? Math.max(30, share * 100) : 100;
                  const prevStage = funnelStages[index - 1];
                  const dropPct = prevStage && prevStage.count ? Math.round((1 - stage.count / prevStage.count) * 100) : null;
                  return (
                    <li key={stage.id} className={`tone-${stage.tone}`}>
                      {dropPct != null && (
                        <span className="adFunnelDrop">{dropPct > 0 ? `▼ bir önceki aşamadan %${dropPct} eksik` : 'kayıp yok'}</span>
                      )}
                      <Link to={`/admin/quotes?status=${stage.id}`} style={{ width: `${widthPct}%` }}>
                        <span className="adStatusDot" aria-hidden="true" />
                        <span className="adRankName">{stage.label}</span>
                        <span className="adRankValue">{nf.format(stage.count)}<small>%{Math.round(share * 100)}</small></span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className="adCard">
              <div className="adCardHead">
                <h2><Radio aria-hidden="true" />Talep Kaynakları</h2>
                <span className="adHint">Talep · kazanılan</span>
              </div>
              <RankList
                rows={report.bySource || []}
                label={(row) => row.label}
                value={(row) => row.count}
                suffix={(row) => `${nf.format(row.won)} kazanıldı`}
                link={(row) => `/admin/quotes?source=${encodeURIComponent(row.source)}`}
              />
              <p className="adReportNote">Talebin size ulaştığı yol: web sitesi formu, özel üretim formu, toplantı ya da satış ekibinin elle girdiği telefon, e-posta, WhatsApp, fuar, fabrika ziyareti ve bayi talepleri.</p>
            </div>

            <div className="adCard">
              <div className="adCardHead">
                <h2><Megaphone aria-hidden="true" />Kanallar</h2>
                <span className="adHint">Talep · kazanılan</span>
              </div>
              <RankList
                rows={report.byChannel}
                label={(row) => row.channel}
                value={(row) => row.count}
                suffix={(row) => `${nf.format(row.won)} kazanıldı`}
                link={(row) => `/admin/quotes?channel=${encodeURIComponent(row.channel)}`}
              />
              <p className="adReportNote">Kanal, ziyaretçinin siteye ilk geldiği yerdir (Google araması, reklam, sosyal medya, e-posta…). Kaynak bilgisi bu özellik eklendikten sonraki taleplerde kaydedilir; önceki talepler “Doğrudan” sayılır. Panelden elle girilen talepler siteye gelmediği için burada sayılmaz.</p>
            </div>

            <div className="adCard">
              <div className="adCardHead">
                <h2><Flag aria-hidden="true" />Kayıp Nedenleri</h2>
                <span className="adHint">Kaybedilen talep</span>
              </div>
              <RankList
                rows={report.byLossReason}
                label={(row) => lossReasonLabel(row.reason) || 'Belirtilmemiş'}
                value={(row) => row.count}
                suffix={(row) => pf.format(row.count / Math.max(1, lost))}
              />
            </div>

            <div className="adCard">
              <div className="adCardHead">
                <h2><UserRound aria-hidden="true" />Sorumlular</h2>
                <span className="adHint">Talep · açık · gecikmiş takip</span>
              </div>
              <RankList
                rows={report.byAssignee}
                label={(row) => row.assignee || 'Atanmamış'}
                value={(row) => row.count}
                suffix={(row) => `${nf.format(row.open)} açık${row.followUpOverdue ? ` · ${nf.format(row.followUpOverdue)} gecikmiş takip` : ''}`}
                link={(row) => `/admin/quotes?assignee=${encodeURIComponent(row.assignee || '-')}`}
              />
              {report.byLanguage.length > 0 && (
                <p className="adReportNote">
                  Site dili: {report.byLanguage.map((row) => `${LANGUAGE_LABELS[row.language] || 'Belirtilmemiş'} ${nf.format(row.count)}`).join(' · ')}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
