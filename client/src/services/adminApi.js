import { ApiError, request } from './http';

export function adminLogin(payload) {
  return request('/auth/login', {
    method: 'POST',
    body: payload,
    fallbackMessage: 'Giriş yapılamadı.',
  });
}

export function getQuoteStats(token) {
  return request('/quote/stats', {
    token,
    fallbackMessage: 'İstatistikler yüklenemedi.',
  });
}

function quoteParams({ status, search, assignee, followUp, from, to, outcome, channel, source } = {}) {
  const params = new URLSearchParams();

  if (status && status !== 'all') {
    params.set('status', status);
  }

  if (search?.trim()) {
    params.set('search', search.trim());
  }

  if (assignee) params.set('assignee', assignee);
  if (followUp) params.set('followUp', followUp);
  if (outcome) params.set('outcome', outcome);
  if (channel) params.set('channel', channel);
  if (source) params.set('source', source);
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  return params;
}

export function getQuotes(
  token,
  {
    page = 1,
    limit = 10,
    ...filters
  } = {}
) {
  const params = quoteParams(filters);

  params.set('page', String(page));
  params.set('limit', String(limit));

  return request(`/quote?${params.toString()}`, {
    token,
    fallbackMessage: 'Teklif talepleri yüklenemedi.',
  });
}

/* A request taken by phone, e-mail, WhatsApp, at a fair or a visit (Teklif Talepleri → Yeni Talep) */
export function createManualQuote(body, token) {
  return request('/quote/manual', {
    method: 'POST',
    token,
    body,
    fallbackMessage: 'Talep oluşturulamadı.',
  });
}

/* { q } -> earlier customers; { email, phone, company } -> that customer's open requests */
export function lookupQuoteCustomers(query, token) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => { if (value) params.set(key, value); });
  return request(`/quote/lookup?${params.toString()}`, {
    token,
    fallbackMessage: 'Müşteri bilgileri alınamadı.',
  });
}

export function getQuoteById(id, token) {
  return request(`/quote/${encodeURIComponent(id)}`, {
    token,
    fallbackMessage: 'Teklif talebi yüklenemedi.',
  });
}

export function updateQuoteStatus(id, status, token) {
  return request(`/quote/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: { status },
    token,
    fallbackMessage: 'Durum güncellenemedi.',
  });
}

export function getUnreadQuoteCount(token) {
  return request('/quote/unread-count', {
    token,
    fallbackMessage: 'Okunmamış sayısı alınamadı.',
  });
}

export function exportQuotes(filters, token) {
  return request(`/quote/export?${quoteParams(filters).toString()}`, {
    token,
    fallbackMessage: 'Talepler dışa aktarılamadı.',
  });
}

export function getQuoteReport({ from, to, assignee } = {}, token) {
  return request(`/quote/report?${quoteParams({ from, to, assignee }).toString()}`, {
    token,
    fallbackMessage: 'Rapor yüklenemedi.',
  });
}

export function getQuoteAssignees(token) {
  return request('/quote/assignees', {
    token,
    fallbackMessage: 'Atanan kişiler yüklenemedi.',
  });
}

/* { enabled }: false = no translation key on the server (Google Translate is opened instead) */
export function getOfferTranslateStatus(token) {
  return request('/quote/offer/translate', { token, fallbackMessage: 'Çeviri durumu alınamadı.' });
}

/* Turkish text opened in Google Translate in a new tab (no key or cost; the user copies the result) */
export const googleTranslateUrl = (text, target) =>
  `https://translate.google.com/?sl=tr&tl=${encodeURIComponent(target)}&op=translate&text=${encodeURIComponent(String(text || '').slice(0, 5000))}`;

/* Turkish proforma texts -> { key: { en, ar } } (shown for review, not saved) */
export function translateOfferTexts(texts, token) {
  return request('/quote/offer/translate', {
    method: 'POST',
    body: { texts },
    token,
    fallbackMessage: 'Metin çevrilemedi.',
  });
}

export function updateQuoteTracking(id, changes, token) {
  return request(`/quote/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: changes,
    token,
    fallbackMessage: 'Takip bilgisi kaydedilemedi.',
  });
}

export function addQuoteNote(id, text, token) {
  return request(`/quote/${encodeURIComponent(id)}/notes`, {
    method: 'POST',
    body: { text },
    token,
    fallbackMessage: 'Not kaydedilemedi.',
  });
}

/* Admin role only */
export function deleteQuote(id, token) {
  return request(`/quote/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
    fallbackMessage: 'Teklif talebi silinemedi.',
  });
}

export function deleteQuoteNote(id, noteId, token) {
  return request(`/quote/${encodeURIComponent(id)}/notes/${encodeURIComponent(noteId)}`, {
    method: 'DELETE',
    token,
    fallbackMessage: 'Not silinemedi.',
  });
}

export function resendQuoteMail(id, kind, token) {
  return request(`/quote/${encodeURIComponent(id)}/resend-mail`, {
    method: 'POST',
    body: { kind },
    token,
    fallbackMessage: 'E-posta gönderilemedi.',
  });
}

export function saveQuoteOffer(id, offer, token) {
  return request(`/quote/${encodeURIComponent(id)}/offer`, {
    method: 'PUT',
    body: offer,
    token,
    fallbackMessage: 'Teklif kaydedilemedi.',
  });
}

/*
  PDFs made in the browser, sent as files (multipart, so not through
  request()): the proforma itself, plus one datasheet per catalogue model
  recognised in its lines (see offerAttachments.js / AdminQuoteOffer.jsx).
  Shared by sendQuoteOffer (the offer itself) and remindQuoteOffer (a
  follow-up note re-sending the same files).
*/
async function postOfferFiles(path, id, pdfBlob, filename, datasheets, token, fallbackMessage, fields = {}) {
  const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  form.append('pdf', pdfBlob, filename);
  datasheets.forEach(({ blob, filename: sheetName }) => form.append('datasheets', blob, sheetName));

  let response;

  try {
    response = await fetch(`${API_BASE_URL}/quote/${encodeURIComponent(id)}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  } catch {
    throw new ApiError('Sunucuya ulaşılamadı.', 0);
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new ApiError(data.message || fallbackMessage, response.status);
  }

  return data;
}

export const sendQuoteOffer = (id, pdfBlob, filename, datasheets = [], token) =>
  postOfferFiles('/offer/send', id, pdfBlob, filename, datasheets, token, 'Teklif gönderilemedi.');

export const remindQuoteOffer = (id, pdfBlob, filename, datasheets = [], token) =>
  postOfferFiles('/offer/remind', id, pdfBlob, filename, datasheets, token, 'Hatırlatma gönderilemedi.');

/* WhatsApp reminder: stores the files again and returns a new link, as shareQuoteOfferWhatsapp */
export const remindQuoteOfferWhatsapp = (id, pdfBlob, filename, datasheets = [], phone, token) =>
  postOfferFiles('/offer/remind-whatsapp', id, pdfBlob, filename, datasheets, token, 'WhatsApp hatırlatması hazırlanamadı.', { phone });

/* WhatsApp: stores the files and returns { data: quote, share: { token, expiresAt, phone, files } } */
export const shareQuoteOfferWhatsapp = (id, pdfBlob, filename, datasheets = [], phone, token) =>
  postOfferFiles('/offer/whatsapp', id, pdfBlob, filename, datasheets, token, 'WhatsApp gönderimi hazırlanamadı.', { phone });

/* Absolute address of the WhatsApp download page (the same API the panel uses) */
export function offerFilesUrl(shareToken) {
  const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
  return new URL(`${API_BASE_URL}/quote/offer-files/${encodeURIComponent(shareToken)}`, window.location.origin).toString();
}

/* The shared files as File objects, for the phone's share menu (no login: the link is public) */
export async function fetchSharedOfferFiles(shareToken) {
  const base = offerFilesUrl(shareToken);
  const listResponse = await fetch(`${base}?format=json`);
  if (!listResponse.ok) throw new ApiError('Dosyalar alınamadı.', listResponse.status);
  const { data = [] } = await listResponse.json();

  return Promise.all(data.map(async (item) => {
    const response = await fetch(`${base}/${item.index}`);
    if (!response.ok) throw new ApiError('Dosyalar alınamadı.', response.status);
    return new File([await response.blob()], item.filename, { type: item.contentType || 'application/pdf' });
  }));
}

/* A drawing sent with a project brief: fetched with the login, saved by the browser */
export async function downloadQuoteFile(id, file, token) {
  const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
  let response;

  try {
    response = await fetch(`${API_BASE_URL}/quote/${encodeURIComponent(id)}/files/${encodeURIComponent(file.id)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError('Sunucuya ulaşılamadı.', 0);
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(data.message || 'Dosya indirilemedi.', response.status);
  }

  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* The proforma PDF an earlier revision was sent with (panel revision history) */
export async function downloadOfferRevisionPdf(id, revision, filename, token) {
  const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
  let response;

  try {
    response = await fetch(`${API_BASE_URL}/quote/${encodeURIComponent(id)}/offer/revisions/${encodeURIComponent(revision)}/pdf`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError('Sunucuya ulaşılamadı.', 0);
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(data.message || 'PDF indirilemedi.', response.status);
  }

  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- Support tickets (Destek Talepleri) ---------- */

function supportParams({ status, category, assignee, channel, search } = {}) {
  const params = new URLSearchParams();

  if (status && status !== 'all') params.set('status', status);
  if (category && category !== 'all') params.set('category', category);
  if (assignee) params.set('assignee', assignee);
  if (channel) params.set('channel', channel);
  if (search?.trim()) params.set('search', search.trim());

  return params;
}

export function getSupportTickets({ page = 1, limit = 20, ...filters } = {}, token) {
  const params = supportParams(filters);
  params.set('page', String(page));
  params.set('limit', String(limit));

  return request(`/support?${params.toString()}`, {
    token,
    fallbackMessage: 'Destek talepleri yüklenemedi.',
  });
}

export function getSupportStats(token) {
  return request('/support/stats', {
    token,
    fallbackMessage: 'İstatistikler yüklenemedi.',
  });
}

export function getUnreadSupportCount(token) {
  return request('/support/unread-count', {
    token,
    fallbackMessage: 'Okunmamış sayısı alınamadı.',
  });
}

export function exportSupportTickets(filters, token) {
  return request(`/support/export?${supportParams(filters).toString()}`, {
    token,
    fallbackMessage: 'Talepler dışa aktarılamadı.',
  });
}

export function getSupportAssignees(token) {
  return request('/support/assignees', {
    token,
    fallbackMessage: 'Atanan kişiler yüklenemedi.',
  });
}

export function getSupportTicketById(id, token) {
  return request(`/support/${encodeURIComponent(id)}`, {
    token,
    fallbackMessage: 'Destek talebi yüklenemedi.',
  });
}

export function updateSupportStatus(id, status, token) {
  return request(`/support/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: { status },
    token,
    fallbackMessage: 'Durum güncellenemedi.',
  });
}

/* { category, assignee } — either or both; assignee: '' clears it */
export function updateSupportTracking(id, changes, token) {
  return request(`/support/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: changes,
    token,
    fallbackMessage: 'Takip bilgisi kaydedilemedi.',
  });
}

export function addSupportNote(id, text, token) {
  return request(`/support/${encodeURIComponent(id)}/notes`, {
    method: 'POST',
    body: { text },
    token,
    fallbackMessage: 'Not kaydedilemedi.',
  });
}

export function deleteSupportNote(id, noteId, token) {
  return request(`/support/${encodeURIComponent(id)}/notes/${encodeURIComponent(noteId)}`, {
    method: 'DELETE',
    token,
    fallbackMessage: 'Not silinemedi.',
  });
}

/* Replies to the customer; a 502 means the reply was saved but the e-mail
   could not be sent (server/controllers/supportController.js addSupportReply) —
   the caller should still reload the ticket to show the saved reply. */
export function addSupportReply(id, text, token) {
  return request(`/support/${encodeURIComponent(id)}/reply`, {
    method: 'POST',
    body: { text },
    token,
    fallbackMessage: 'Yanıt gönderilemedi.',
  });
}

/* Admin role only */
export function deleteSupportTicket(id, token) {
  return request(`/support/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
    fallbackMessage: 'Destek talebi silinemedi.',
  });
}

/* A customer's attachment: fetched with the login, saved by the browser */
export async function downloadSupportFile(id, file, token) {
  const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
  let response;

  try {
    response = await fetch(`${API_BASE_URL}/support/${encodeURIComponent(id)}/files/${encodeURIComponent(file.id)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError('Sunucuya ulaşılamadı.', 0);
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(data.message || 'Dosya indirilemedi.', response.status);
  }

  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* Catalogue downloads (potential customers) */

function leadParams({ search, consent } = {}) {
  const params = new URLSearchParams();
  if (search?.trim()) params.set('search', search.trim());
  if (consent) params.set('consent', consent);
  return params;
}

export function getLeads({ page = 1, limit = 20, ...filters } = {}, token) {
  const params = leadParams(filters);
  params.set('page', String(page));
  params.set('limit', String(limit));

  return request(`/leads?${params.toString()}`, {
    token,
    fallbackMessage: 'Potansiyel müşteriler yüklenemedi.',
  });
}

export function exportLeads(filters, token) {
  return request(`/leads/export?${leadParams(filters).toString()}`, {
    token,
    fallbackMessage: 'Liste dışa aktarılamadı.',
  });
}

export function getUnreadLeadCount(token) {
  return request('/leads/unread-count', {
    token,
    fallbackMessage: 'Yeni kayıt sayısı alınamadı.',
  });
}

export function markLeadsRead(token) {
  return request('/leads/read', {
    method: 'POST',
    token,
    fallbackMessage: 'Kayıtlar güncellenemedi.',
  });
}

export function deleteLead(id, token) {
  return request(`/leads/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
    fallbackMessage: 'Kayıt silinemedi.',
  });
}

/* Password reset (public) and own password */

export function requestPasswordReset(email) {
  return request('/auth/forgot-password', {
    method: 'POST',
    body: { email },
    fallbackMessage: 'İstek gönderilemedi.',
  });
}

export function checkResetToken(token) {
  return request(`/auth/reset-password?token=${encodeURIComponent(token)}`, {
    fallbackMessage: 'Bağlantı kontrol edilemedi.',
  });
}

export function resetPassword(token, password) {
  return request('/auth/reset-password', {
    method: 'POST',
    body: { token, password },
    fallbackMessage: 'Şifre kaydedilemedi.',
  });
}

export function changeOwnPassword(currentPassword, newPassword, token) {
  return request('/auth/password', {
    method: 'PUT',
    body: { currentPassword, newPassword },
    token,
    fallbackMessage: 'Şifre değiştirilemedi.',
  });
}

/* Admin users (Kullanıcılar) */

export function listAdminUsers(token) {
  return request('/admin/users', { token, fallbackMessage: 'Kullanıcılar yüklenemedi.' });
}

export function createAdminUser(body, token) {
  return request('/admin/users', { method: 'POST', body, token, fallbackMessage: 'Kullanıcı eklenemedi.' });
}

export function updateAdminUser(id, body, token) {
  return request(`/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body, token, fallbackMessage: 'Kullanıcı güncellenemedi.' });
}

export function resetAdminUserPassword(id, body, token) {
  return request(`/admin/users/${encodeURIComponent(id)}/password`, { method: 'POST', body, token, fallbackMessage: 'Şifre sıfırlanamadı.' });
}

export function deleteAdminUser(id, token) {
  return request(`/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE', token, fallbackMessage: 'Kullanıcı silinemedi.' });
}

export function getCurrentAdmin(token) {
  return request('/auth/me', { token, fallbackMessage: 'Oturum bilgisi alınamadı.' });
}

/* Activity log (İşlem Geçmişi) */

export function listAudit({ page = 1, limit = 50, user, area, from, to, search } = {}, token) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (user) params.set('user', user);
  if (area) params.set('area', area);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  if (search?.trim()) params.set('search', search.trim());

  return request(`/admin/audit?${params.toString()}`, { token, fallbackMessage: 'İşlem geçmişi yüklenemedi.' });
}

export function getQuoteHistory(id, token) {
  return request(`/quote/${encodeURIComponent(id)}/history`, { token, fallbackMessage: 'Geçmiş yüklenemedi.' });
}

/* Customer card: every request from an e-mail address / company */
/* KVKK consent boxes (A, B, C) of one e-mail address, and taking them back */
export function getConsents(email, token) {
  return request(`/admin/consents?${new URLSearchParams({ email }).toString()}`, { token, fallbackMessage: 'İzin kayıtları yüklenemedi.' });
}

export function withdrawConsents(email, token) {
  return request('/admin/consents/withdraw', {
    method: 'POST',
    body: { email },
    token,
    fallbackMessage: 'Onaylar geri alınamadı.',
  });
}

export function getCustomer({ email = '', company = '' }, token) {
  const params = new URLSearchParams();
  if (email) params.set('email', email);
  if (company) params.set('company', company);
  return request(`/quote/customer?${params.toString()}`, { token, fallbackMessage: 'Müşteri bilgileri yüklenemedi.' });
}

/* New requests after a moment (panel notifications) */
export function getRecentQuotes(since, token) {
  const params = new URLSearchParams();
  if (since) params.set('since', since);
  return request(`/quote/recent?${params.toString()}`, { token, fallbackMessage: 'Yeni talepler alınamadı.' });
}

/* Monthly sales targets ("2026-10") with what was won in each month */
export function getSalesTargets({ from, to, owner } = {}, token) {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  // Empty owner = the company target; a name = that person's target
  if (owner) params.set('owner', owner);
  return request(`/quote/targets?${params.toString()}`, { token, fallbackMessage: 'Satış hedefleri yüklenemedi.' });
}

export function saveSalesTarget(month, target, token) {
  return request(`/quote/targets/${encodeURIComponent(month)}`, { method: 'PUT', body: target, token, fallbackMessage: 'Hedef kaydedilemedi.' });
}

export function deleteSalesTarget(month, owner, token) {
  const query = owner ? `?${new URLSearchParams({ owner }).toString()}` : '';
  return request(`/quote/targets/${encodeURIComponent(month)}${query}`, { method: 'DELETE', token, fallbackMessage: 'Hedef silinemedi.' });
}

/* ---------- Meetings (Toplantı Talepleri) ---------- */

export function getMeetings({ view = 'all', type = '', search = '', page = 1, limit = 30 } = {}, token) {
  const params = new URLSearchParams({ view, page: String(page), limit: String(limit) });
  if (type) params.set('type', type);
  if (search.trim()) params.set('search', search.trim());
  return request(`/meetings?${params.toString()}`, { token, fallbackMessage: 'Toplantılar yüklenemedi.' });
}

export function getMeetingSummary(token) {
  return request('/meetings/summary', { token, fallbackMessage: 'Toplantı özeti yüklenemedi.' });
}

export function getMeetingConfig(token) {
  return request('/meetings/config', { token, fallbackMessage: 'Toplantı ayarları yüklenemedi.' });
}

export function getMeetingStaff(token) {
  return request('/meetings/staff', { token, fallbackMessage: 'Çalışan listesi yüklenemedi.' });
}

export function getMeeting(id, token) {
  return request(`/meetings/${encodeURIComponent(id)}`, { token, fallbackMessage: 'Toplantı yüklenemedi.' });
}

export function confirmMeeting(id, body, token) {
  return request(`/meetings/${encodeURIComponent(id)}/confirm`, { method: 'POST', body, token, fallbackMessage: 'Toplantı onaylanamadı.' });
}

export function cancelMeeting(id, body, token) {
  return request(`/meetings/${encodeURIComponent(id)}/cancel`, { method: 'POST', body, token, fallbackMessage: 'Toplantı iptal edilemedi.' });
}

export function updateMeetingNote(id, internalNote, token) {
  return request(`/meetings/${encodeURIComponent(id)}`, { method: 'PATCH', body: { internalNote }, token, fallbackMessage: 'Not kaydedilemedi.' });
}

export function deleteMeeting(id, token) {
  return request(`/meetings/${encodeURIComponent(id)}`, { method: 'DELETE', token, fallbackMessage: 'Toplantı silinemedi.' });
}

export function saveMeetingResult(id, body, token) {
  return request(`/meetings/${encodeURIComponent(id)}/result`, { method: 'POST', body, token, fallbackMessage: 'Görüşme sonucu kaydedilemedi.' });
}

export function convertMeetingToQuote(id, body, token) {
  return request(`/meetings/${encodeURIComponent(id)}/quote`, { method: 'POST', body, token, fallbackMessage: 'Teklif talebi oluşturulamadı.' });
}

export function getMeetingBlocks(token) {
  return request('/meetings/blocks', { token, fallbackMessage: 'Kapalı zamanlar yüklenemedi.' });
}

export function createMeetingBlock(body, token) {
  return request('/meetings/blocks', { method: 'POST', body, token, fallbackMessage: 'Kapalı zaman eklenemedi.' });
}

export function deleteMeetingBlock(id, token) {
  return request(`/meetings/blocks/${encodeURIComponent(id)}`, { method: 'DELETE', token, fallbackMessage: 'Kapalı zaman silinemedi.' });
}

export function checkMeetingConflicts(id, body, token) {
  return request(`/meetings/${encodeURIComponent(id)}/check`, { method: 'POST', body, token, fallbackMessage: 'Çakışma kontrol edilemedi.' });
}
