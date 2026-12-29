import { categoryLabel, formatDate, statusLabel, ticketReference } from '../../components/admin/supportStatus';

/* Excel file of the support ticket list (list export). The library is loaded only when the button is used. */

const bold = (value) => ({ value, fontWeight: 'bold', backgroundColor: '#E2E7F2' });

// Excel has no time zones: dates are written as Istanbul wall-clock time (UTC+3, no DST)
const date = (value, format = 'dd.mm.yyyy hh:mm') =>
  value ? { value: new Date(new Date(value).getTime() + 3 * 3600 * 1000), type: Date, format } : null;

const text = (value) => (value === null || value === undefined || value === '' ? null : String(value));

const longText = (value) => (text(value) ? { value: String(value), wrap: true } : null);

const stamp = () => new Date().toISOString().slice(0, 10);

async function writer() {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  return writeExcelFile;
}

const COLUMNS = [
  ['Referans', 14],
  ['Tarih', 17],
  ['Durum', 24],
  ['Kategori', 20],
  ['Ad Soyad', 22],
  ['E-posta', 28],
  ['Telefon', 18],
  ['Firma', 26],
  ['Konu', 32],
  ['Ürün', 24],
  ['Sipariş / Fatura No', 18],
  ['Mesaj', 60],
  ['Ekli dosya', 10],
  ['Sorumlu', 18],
  ['Yanıt sayısı', 10],
  ['Not sayısı', 10],
  ['Site dili', 11],
  ['Kanal', 18],
];

function ticketRow(ticket) {
  const replies = Array.isArray(ticket.replies) ? ticket.replies : [];
  const notes = Array.isArray(ticket.notes) ? ticket.notes : [];
  const source = ticket.attribution;

  return [
    ticketReference(ticket._id),
    date(ticket.createdAt),
    statusLabel(ticket.status),
    categoryLabel(ticket.category),
    text(ticket.name),
    text(ticket.email),
    text(ticket.phone),
    text(ticket.company),
    text(ticket.subject),
    text(ticket.product),
    text(ticket.orderRef),
    longText(ticket.message),
    ticket.files?.length ? { value: ticket.files.length, type: Number } : null,
    text(ticket.assignee),
    replies.length ? { value: replies.length, type: Number } : null,
    notes.length ? { value: notes.length, type: Number } : null,
    text(ticket.language),
    text(source?.channel || 'Doğrudan'),
  ];
}

export async function exportSupportTicketsFile(tickets) {
  const writeExcelFile = await writer();

  await writeExcelFile([
    {
      sheet: 'Destek Talepleri',
      data: [COLUMNS.map(([label]) => bold(label)), ...tickets.map(ticketRow)],
      columns: COLUMNS.map(([, width]) => ({ width })),
      stickyRowsCount: 1,
    },
  ]).toFile(`rma-destek-talepleri-${stamp()}.xlsx`);

  return tickets.length;
}
