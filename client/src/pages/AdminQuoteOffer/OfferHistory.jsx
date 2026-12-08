import { useState } from 'react';
import { ChevronDown, Download, History, RotateCcw } from 'lucide-react';

import { formatDate } from '../../components/admin/quoteStatus';
import { formatMoney, offerNumber, offerTotals } from '../../data/offerText';
import { offerChanges } from '../../data/offerRevisions';

const LANGUAGE_NAMES = { tr: 'Türkçe', en: 'İngilizce', ar: 'Arapça' };

function sentLine(item) {
  if (!item.sentAt) return 'Henüz gönderilmedi (taslak)';
  const when = formatDate(item.sentAt, true);
  return item.sentVia === 'whatsapp' ? `${when} · WhatsApp: ${item.sentTo}` : `${when} · E-posta: ${item.sentTo}`;
}

/* The lines and terms of one revision, as they were sent */
function RevisionDetails({ item }) {
  const money = (value) => formatMoney(value, item.currency, 'tr');
  const totals = offerTotals(item);
  const facts = [
    ['Belge dili', LANGUAGE_NAMES[item.language] || item.language],
    ['Geçerlilik', item.validUntil ? formatDate(item.validUntil) : ''],
    ['Teslim', [item.incoterm, item.deliveryPlace].filter(Boolean).join(' – ')],
    ['Teslim süresi', item.deliveryTime],
    ['Ödeme', item.paymentTerms],
    ['Notlar', item.notes],
    ['Genel koşullar', item.terms],
  ].filter(([, value]) => value);

  return (
    <div className="adOfferRevDetails">
      <table>
        <thead>
          <tr><th>Ürün</th><th>Miktar</th><th>Birim fiyat</th><th>İsk.</th><th>Tutar</th></tr>
        </thead>
        <tbody>
          {(item.lines || []).map((line, index) => (
            <tr key={index}>
              <td>{line.name}{line.details && <small>{line.details}</small>}</td>
              <td>{line.quantity}{line.unit ? ` ${line.unit}` : ''}</td>
              <td dir="ltr">{money(line.unitPrice)}</td>
              <td>{line.discount ? `%${line.discount}` : '—'}</td>
              <td dir="ltr">{money(totals.lines[index])}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><td colSpan={4}>Ara toplam</td><td dir="ltr">{money(totals.subtotal)}</td></tr>
          {totals.hasVat && <tr><td colSpan={4}>KDV %{item.vatRate}</td><td dir="ltr">{money(totals.vat)}</td></tr>}
          <tr><td colSpan={4}><strong>Genel toplam</strong></td><td dir="ltr"><strong>{money(totals.total)}</strong></td></tr>
        </tfoot>
      </table>
      <dl>
        {facts.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
    </div>
  );
}

/*
  The proforma's revisions, newest first: the one in force (saved on the
  request) and the ones sent before it (quote.offerHistory), each with what
  changed against the one before, its lines and terms, the PDF the customer
  got, and a way to bring its content back into the form.
*/
export default function OfferHistory({ quote, onDownload, onRestore, busy }) {
  const [open, setOpen] = useState(null);
  const history = quote.offerHistory || [];

  if (!history.length) return null;

  const items = [
    ...(quote.offer ? [{ ...quote.offer, current: true }] : []),
    ...[...history].reverse(),
  ];

  return (
    <div className="adCard adOfferHistory">
      <div className="adCardHead">
        <h2><History aria-hidden="true" />Revizyon Geçmişi</h2>
        <span className="adHint">{history.length} önceki sürüm müşteriye gönderildi</span>
      </div>

      <ol>
        {items.map((item, position) => {
          const older = items[position + 1];
          const changes = older ? offerChanges(older, item) : [];
          const total = formatMoney(offerTotals(item).total, item.currency, 'tr');
          const key = item.current ? 'current' : item.revision;
          const expanded = open === key;

          return (
            <li key={key} className={item.current ? 'current' : ''}>
              <div className="adOfferRevHead">
                <strong>{offerNumber(quote._id, item.revision)}</strong>
                {item.current ? <span className="adPill tone-green">Güncel</span> : <span className="adPill tone-gray">Önceki</span>}
                <span className="adOfferRevTotal" dir="ltr">{total}</span>
              </div>

              <p className="adOfferRevMeta">
                {sentLine(item)}
                {item.preparedBy && ` · Hazırlayan: ${item.preparedBy}`}
                {(item.current ? item.reminders?.length : item.reminderCount) > 0 && ` · ${item.current ? item.reminders.length : item.reminderCount} hatırlatma`}
                {!item.current && item.archivedAt && ` · ${formatDate(item.archivedAt, true)} tarihinde ${item.archivedBy ? `${item.archivedBy} tarafından ` : ''}revize edildi`}
              </p>

              {older && (
                changes.length ? (
                  <ul className="adOfferRevChanges">
                    <li className="label">R{older.revision} → R{item.revision} değişiklikler:</li>
                    {changes.map((change, index) => (
                      <li key={index} className={change.kind}>{change.text}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="adOfferRevMeta">R{older.revision} ile aynı içerik.</p>
                )
              )}

              <div className="adOfferRevActions">
                <button type="button" className="cmsButton" onClick={() => setOpen(expanded ? null : key)} aria-expanded={expanded}>
                  <ChevronDown aria-hidden="true" className={expanded ? 'open' : ''} />
                  {expanded ? 'Ayrıntıları Gizle' : 'Ayrıntılar'}
                </button>
                {!item.current && item.hasPdf && (
                  <button type="button" className="cmsButton" onClick={() => onDownload(item.revision)} disabled={Boolean(busy)}>
                    <Download aria-hidden="true" />
                    Gönderilen PDF
                  </button>
                )}
                {!item.current && (
                  <button type="button" className="cmsButton" onClick={() => onRestore(item)} disabled={Boolean(busy)}>
                    <RotateCcw aria-hidden="true" />
                    Forma Yükle
                  </button>
                )}
              </div>

              {expanded && <RevisionDetails item={item} />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
