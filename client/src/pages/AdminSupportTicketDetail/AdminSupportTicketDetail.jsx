import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Building2, Check, Contact, Download, FileText, Mail, Megaphone, MessageCircle, NotebookPen, Package, Phone, Send, Tag, Trash2, User,
} from 'lucide-react';

import {
  addSupportNote, addSupportReply, deleteSupportNote, deleteSupportTicket, downloadSupportFile, getSupportAssignees, getSupportTicketById, updateSupportStatus, updateSupportTracking,
} from '../../services/adminApi';
import { notifyTicketsChanged } from '../../services/adminAuth';
import useAdminApi from '../../hooks/useAdminApi';
import usePageTitle from '../../hooks/usePageTitle';
import {
  TICKET_CATEGORIES, TICKET_STATUSES, categoryLabel, formatDate, statusLabel, statusTone, ticketReference,
} from '../../components/admin/supportStatus';
import Dropdown from '../../components/ui/Dropdown';
import { useAdminSession } from '../../components/admin/AdminSession';
import { useConfirm } from '../../components/ui/ConfirmDialog';

const fileSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const CLICK_LABELS = { gclid: 'Google Ads tıklaması', fbclid: 'Facebook / Instagram bağlantısı', msclkid: 'Microsoft Ads tıklaması' };

/* One support ticket: status steps, contact actions, conversation and internal notes */
export default function AdminSupportTicketDetail() {
  const confirm = useConfirm();
  usePageTitle('Destek Talebi');

  const { id } = useParams();
  const call = useAdminApi();
  const navigate = useNavigate();
  const { admin } = useAdminSession();
  // Only the admin role may delete a ticket (the server checks it as well)
  const canDelete = (admin?.role || 'admin') === 'admin';

  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState('');
  const [assignees, setAssignees] = useState([]);
  const [note, setNote] = useState('');
  const [reply, setReply] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyNote, setReplyNote] = useState('');
  const [fileBusy, setFileBusy] = useState('');
  const [fileError, setFileError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        setError('');
        const response = await call(getSupportTicketById, id);
        if (cancelled) return;
        setTicket(response.data);
        // Opening a ticket marks it as read on the server
        notifyTicketsChanged();
      } catch (err) {
        if (!cancelled) setError(err.message || 'Destek talebi yüklenemedi.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [call, id]);

  useEffect(() => {
    call(getSupportAssignees).then((response) => setAssignees(Array.isArray(response.data) ? response.data : [])).catch(() => {});
  }, [call]);

  async function changeStatus(status) {
    if (!ticket || status === ticket.status) return;

    setSaving(status);
    setError('');

    try {
      const response = await call(updateSupportStatus, id, status);
      setTicket(response.data);
      notifyTicketsChanged();
    } catch (err) {
      setError(err.message || 'Durum güncellenemedi.');
    } finally {
      setSaving('');
    }
  }

  async function saveTracking(changes, key) {
    setSaving(key);
    setError('');

    try {
      const response = await call(updateSupportTracking, id, changes);
      setTicket(response.data);
      notifyTicketsChanged();
    } catch (err) {
      setError(err.message || 'Takip bilgisi kaydedilemedi.');
    } finally {
      setSaving('');
    }
  }

  async function submitNote(event) {
    event.preventDefault();
    if (!note.trim()) return;

    setSaving('note');
    setError('');

    try {
      const response = await call(addSupportNote, id, note.trim());
      setTicket(response.data);
      setNote('');
    } catch (err) {
      setError(err.message || 'Not kaydedilemedi.');
    } finally {
      setSaving('');
    }
  }

  async function removeNote(noteId) {
    if (!(await confirm({ title: 'Not silinsin mi?', message: 'Bu not kalıcı olarak silinir.', confirmLabel: 'Notu Sil', tone: 'danger' }))) return;

    try {
      const response = await call(deleteSupportNote, id, noteId);
      setTicket(response.data);
    } catch (err) {
      setError(err.message || 'Not silinemedi.');
    }
  }

  async function submitReply(event) {
    event.preventDefault();
    if (!reply.trim()) return;

    setReplyBusy(true);
    setReplyNote('');

    try {
      const response = await call(addSupportReply, id, reply.trim());
      setTicket(response.data);
      setReply('');
      setReplyNote(response.message || 'Yanıt müşteriye gönderildi.');
      notifyTicketsChanged();
    } catch (err) {
      // A 502 still means the reply itself was saved to the thread
      // (server/controllers/supportController.js addSupportReply): reload it either way.
      setReplyNote(err.message || 'Yanıt gönderilemedi.');
      call(getSupportTicketById, id).then((response) => setTicket(response.data)).catch(() => {});
    } finally {
      setReplyBusy(false);
    }
  }

  async function download(file) {
    try {
      setFileBusy(file.id);
      setFileError('');
      await call(downloadSupportFile, id, file);
    } catch (err) {
      setFileError(err.message || 'Dosya indirilemedi.');
    } finally {
      setFileBusy('');
    }
  }

  async function removeTicket() {
    const ok = await confirm({
      title: 'Destek talebi silinsin mi?',
      message: `${ticket.name} (${ticketReference(ticket._id)}) talebi kalıcı olarak silinir.`,
      details: ['Notları, yanıtları ve ekli dosyalarıyla birlikte silinir.', 'Bu işlem geri alınamaz.'],
      confirmLabel: 'Talebi Sil',
      tone: 'danger',
    });
    if (!ok) return;

    setDeleting(true);
    setDeleteError('');

    try {
      await call(deleteSupportTicket, id);
      notifyTicketsChanged();
      navigate('/admin/support', { replace: true, state: { notice: `${ticket.name} (${ticketReference(ticket._id)}) talebi silindi.` } });
    } catch (err) {
      setDeleteError(err.message || 'Destek talebi silinemedi.');
      setDeleting(false);
    }
  }

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(ticket.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked: nothing to do
    }
  }

  if (loading) {
    return (
      <section className="adminContent">
        <div className="adSkeletonList" aria-label="Yükleniyor">{[0, 1, 2].map((i) => <span key={i} />)}</div>
      </section>
    );
  }

  if (!ticket) {
    return (
      <section className="adminContent">
        <Link to="/admin/support" className="adBack"><ArrowLeft aria-hidden="true" />Destek Talepleri</Link>
        <div className="adState error">
          <h2>Talep Yüklenemedi</h2>
          <p>{error}</p>
        </div>
      </section>
    );
  }

  const currentIndex = TICKET_STATUSES.findIndex((status) => status.id === ticket.status);
  const phoneDigits = String(ticket.phone || '').replace(/\D/g, '');
  const subject = encodeURIComponent(`RMA Plastik – ${ticketReference(ticket._id)} numaralı destek talebiniz`);
  const notes = [...(ticket.notes || [])].reverse();
  const thread = ticket.replies || [];
  const files = ticket.files || [];
  const assigneeOptions = [
    { value: '', label: 'Atanmadı' },
    ...(ticket.assignee && !assignees.includes(ticket.assignee) ? [{ value: ticket.assignee, label: `${ticket.assignee} (listede yok)` }] : []),
    ...assignees.map((name) => ({ value: name, label: name })),
  ];
  const source = ticket.attribution;
  const campaign = source && [source.utmCampaign, [source.utmSource, source.utmMedium].filter(Boolean).join(' / ')].filter(Boolean);

  return (
    <section className="adminContent adSupportDetail">
      <Link to="/admin/support" className="adBack"><ArrowLeft aria-hidden="true" />Destek Talepleri</Link>

      <header className="adDetailHead">
        <div>
          <span className="adDetailTags">
            <span className={`adPill tone-${statusTone(ticket.status)}`}>{statusLabel(ticket.status)}</span>
            <span className="adPill tone-violet">{categoryLabel(ticket.category)}</span>
            <span className="adRef">{ticketReference(ticket._id)}</span>
          </span>
          <h1>{ticket.name}</h1>
          <p>{formatDate(ticket.createdAt, true)} tarihinde {ticket.company ? `${ticket.company} firmasından ` : ''}gönderildi</p>
        </div>

        <div className="adContactActions">
          {ticket.email && (
            <a className="cmsButton cmsButtonPrimary" href={`mailto:${ticket.email}?subject=${subject}`}>
              <Mail aria-hidden="true" />
              E-posta Yaz
            </a>
          )}
          {ticket.phone && (
            <a className={`cmsButton ${ticket.email ? '' : 'cmsButtonPrimary'}`} href={`tel:${ticket.phone.replace(/\s/g, '')}`}>
              <Phone aria-hidden="true" />
              Ara
            </a>
          )}
          {phoneDigits.length >= 10 && (
            <a className="cmsButton cmsButtonSuccess" href={`https://wa.me/${phoneDigits}`} target="_blank" rel="noreferrer">
              <MessageCircle aria-hidden="true" />
              WhatsApp
            </a>
          )}
        </div>
      </header>

      {error && <div className="adminInlineError" role="alert">{error}</div>}

      {/* Status steps */}
      <ol className="adSteps" aria-label="Talep durumu">
        {TICKET_STATUSES.map((status, index) => {
          const state = index < currentIndex ? 'done' : index === currentIndex ? 'current' : '';

          return (
            <li key={status.id} className={state}>
              <button type="button" onClick={() => changeStatus(status.id)} disabled={Boolean(saving)} aria-current={state === 'current' ? 'step' : undefined}>
                <span className="adStepMark" aria-hidden="true">
                  {state === 'done' ? <Check /> : index + 1}
                </span>
                <span className="adStepText">
                  <strong>{status.label}</strong>
                  {saving === status.id && <small>Kaydediliyor…</small>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="adDetailGrid">
        <div className="adDetailMain">
          <div className="adCard">
            <div className="adCardHead">
              <h2><Package aria-hidden="true" />Talep Detayı</h2>
            </div>

            <dl className="adFacts">
              <div><dt>Konu</dt><dd>{ticket.subject}</dd></div>
              {ticket.product && <div><dt>Ürün</dt><dd>{ticket.product}</dd></div>}
              {ticket.orderRef && <div><dt>Sipariş / Fatura No</dt><dd>{ticket.orderRef}</dd></div>}
            </dl>

            <div className="adBriefNote">
              <span>Müşterinin Mesajı</span>
              <p>{ticket.message}</p>
            </div>

            <div className="adBriefFiles">
              <span>Ekli Dosyalar</span>
              {files.length ? (
                <ul>
                  {files.map((file) => (
                    <li key={file.id}>
                      <span className="adBriefFileType" aria-hidden="true"><FileText /><em>{file.type}</em></span>
                      <span className="adBriefFileName">
                        <strong>{file.name}</strong>
                        <small>{fileSize(file.size)}</small>
                      </span>
                      <button type="button" className="cmsButton cmsButtonInfo" onClick={() => download(file)} disabled={fileBusy === file.id}>
                        <Download aria-hidden="true" />
                        {fileBusy === file.id ? 'İndiriliyor…' : 'İndir'}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="adHint">Dosya eklenmedi.</p>
              )}
              {fileError && <p className="adminInlineError" role="alert">{fileError}</p>}
            </div>
          </div>

          {/* Customer-visible conversation */}
          <div className="adCard">
            <div className="adCardHead">
              <h2><MessageCircle aria-hidden="true" />Yazışma</h2>
              <span className="adHint">Müşteri görür</span>
            </div>

            {thread.length > 0 ? (
              <ol className="adThread">
                {thread.map((item, index) => (
                  <li key={item._id || index} className={`adBubble ${item.from === 'admin' ? 'admin' : 'customer'}`}>
                    <div className="adBubbleMeta">
                      <strong>{item.from === 'admin' ? (item.author || 'Yönetici') : ticket.name}</strong>
                      <time dateTime={item.createdAt}>{formatDate(item.createdAt, true)}</time>
                    </div>
                    <p>{item.text}</p>
                    {item.mail?.status === 'failed' && <small className="adMailError">E-posta gönderilemedi: {item.mail.error}</small>}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="adNotesEmpty">Henüz mesaj yok.</p>
            )}

            <form className="adNoteForm" onSubmit={submitReply}>
              <textarea
                value={reply}
                onChange={(event) => setReply(event.target.value)}
                rows={3}
                maxLength={3000}
                placeholder="Müşteriye yanıt yazın… (e-posta ile de gönderilir)"
                aria-label="Müşteriye yanıt"
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submitReply(event);
                }}
              />
              <div className="adNoteActions">
                <small>Ctrl + Enter ile gönderin</small>
                <button type="submit" className="cmsButton cmsButtonPrimary" disabled={!reply.trim() || replyBusy}>
                  <Send aria-hidden="true" />
                  {replyBusy ? 'Gönderiliyor…' : 'Yanıt Gönder'}
                </button>
              </div>
            </form>
            {replyNote && <small className="adMailMessage">{replyNote}</small>}
          </div>

          {/* Internal notes */}
          <div className="adCard">
            <div className="adCardHead">
              <h2><NotebookPen aria-hidden="true" />İç Notlar</h2>
              <span className="adHint">Müşteri görmez</span>
            </div>

            <form className="adNoteForm" onSubmit={submitNote}>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="ör. Telefonla arandı, kargo takip no iletildi."
                aria-label="Yeni not"
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submitNote(event);
                }}
              />
              <div className="adNoteActions">
                <small>Ctrl + Enter ile kaydedin</small>
                <button type="submit" className="cmsButton cmsButtonPrimary" disabled={!note.trim() || saving === 'note'}>
                  {saving === 'note' ? 'Kaydediliyor…' : 'Not Ekle'}
                </button>
              </div>
            </form>

            {notes.length > 0 ? (
              <ol className="adNotes">
                {notes.map((item) => (
                  <li key={item._id}>
                    <div className="adNoteMeta">
                      <strong>{item.author || 'Yönetici'}</strong>
                      <time dateTime={item.createdAt}>{formatDate(item.createdAt, true)}</time>
                      <button type="button" className="adIconButton danger" onClick={() => removeNote(item._id)} aria-label="Notu sil" title="Sil">
                        <Trash2 aria-hidden="true" />
                      </button>
                    </div>
                    <p>{item.text}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="adNotesEmpty">Henüz not yok.</p>
            )}
          </div>
        </div>

        <aside className="adDetailSide">
          <div className="adCard adTrackCard">
            <div className="adCardHead"><h2><Tag aria-hidden="true" />Takip</h2></div>

            <div className="cmsField">
              <span>Kategori</span>
              <Dropdown
                value={ticket.category}
                onChange={(value) => {
                  if (value !== ticket.category) saveTracking({ category: value }, 'category');
                }}
                options={TICKET_CATEGORIES.map((item) => ({ value: item.id, label: item.label }))}
                label="Kategori"
              />
            </div>

            <div className="cmsField">
              <span>Sorumlu Kişi</span>
              <Dropdown
                value={ticket.assignee || ''}
                onChange={(value) => {
                  if (value !== (ticket.assignee || '')) saveTracking({ assignee: value }, 'assignee');
                }}
                options={assigneeOptions}
                placeholder="Kullanıcı seçin"
                label="Sorumlu Kişi"
                searchable={assignees.length > 8}
                searchPlaceholder="Kullanıcı ara…"
              />
              <small>
                {saving === 'assignee'
                  ? 'Kaydediliyor…'
                  : 'Aktif panel kullanıcılarından seçilir (her rol destek talebi yönetebilir).'}
              </small>
            </div>
          </div>

          <div className="adCard adCustomerCard">
            <div className="adCardHead"><h2><Contact aria-hidden="true" />Müşteri Kartı</h2></div>
            <ul className="adContactList">
              {ticket.company && <li><Building2 aria-hidden="true" /><span><small>Firma</small><strong>{ticket.company}</strong></span></li>}
              <li><User aria-hidden="true" /><span><small>Ad Soyad</small><strong>{ticket.name}</strong></span></li>
              <li>
                <Mail aria-hidden="true" />
                <span><small>E-posta</small>{ticket.email ? <a href={`mailto:${ticket.email}`}>{ticket.email}</a> : <strong>—</strong>}</span>
                {ticket.email && (
                  <button type="button" className="adIconButton" onClick={copyEmail} aria-label="E-postayı kopyala" title="Kopyala">
                    {copied ? <Check aria-hidden="true" /> : <Mail aria-hidden="true" />}
                  </button>
                )}
              </li>
              <li><Phone aria-hidden="true" /><span><small>Telefon</small>{ticket.phone ? <a href={`tel:${ticket.phone.replace(/\s/g, '')}`} dir="ltr">{ticket.phone}</a> : <strong>—</strong>}</span></li>
            </ul>
          </div>

          <div className="adCard">
            <div className="adCardHead"><h2><Megaphone aria-hidden="true" />Talebin Kaynağı</h2></div>
            {source ? (
              <dl className="adFacts compact adSourceFacts">
                <div><dt>Kanal</dt><dd><span className="adChannel">{source.channel || 'Doğrudan'}</span></dd></div>
                {campaign?.length > 0 && <div><dt>Kampanya</dt><dd>{campaign.join(' · ')}</dd></div>}
                {source.utmTerm && <div><dt>Anahtar Kelime</dt><dd>{source.utmTerm}</dd></div>}
                {source.clickId && <div><dt>Reklam</dt><dd>{CLICK_LABELS[source.clickId]}</dd></div>}
                {source.landingPage && <div><dt>İlk Sayfa</dt><dd><a href={source.landingPage} target="_blank" rel="noreferrer" dir="ltr">{source.landingPage}</a></dd></div>}
              </dl>
            ) : (
              <p className="adNotesEmpty">Bu talep, kaynak bilgisi kaydedilmeden önce geldi.</p>
            )}
          </div>

          <div className="adCard">
            <div className="adCardHead"><h2>Kayıt Bilgileri</h2></div>
            <dl className="adFacts compact">
              <div><dt>Referans</dt><dd>{ticketReference(ticket._id)}</dd></div>
              <div><dt>Site Dili</dt><dd>{ticket.language?.toUpperCase() || '—'}</dd></div>
              <div><dt>Oluşturuldu</dt><dd>{formatDate(ticket.createdAt, true)}</dd></div>
              <div><dt>Son Güncelleme</dt><dd>{formatDate(ticket.updatedAt, true)}</dd></div>
            </dl>
          </div>

          {canDelete && (
            <div className="adCard adDangerCard">
              <div className="adCardHead"><h2><Trash2 aria-hidden="true" />Talebi Sil</h2></div>
              <p>Talep; notları, yanıtları ve ekli dosyalarıyla birlikte kalıcı olarak silinir ve geri alınamaz. Yalnızca test ya da spam talepleri için kullanın; işi biten talepleri durumunu "Kapandı" yaparak saklayın.</p>
              <button type="button" className="cmsButton cmsButtonDanger adDangerButton" onClick={removeTicket} disabled={deleting}>
                <Trash2 aria-hidden="true" />
                {deleting ? 'Siliniyor…' : 'Talebi Kalıcı Olarak Sil'}
              </button>
              {deleteError && <div className="adminInlineError" role="alert">{deleteError}</div>}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
