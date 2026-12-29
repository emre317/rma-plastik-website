/*
  Attachments of a support ticket (photos of a fault/complaint, or a PDF such
  as an invoice). Shared by the public form and the upload middleware
  (server/middleware/ticketFiles.js).
*/
export const TICKET_FILE_TYPES = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];
export const TICKET_MAX_FILES = 4;
export const TICKET_MAX_FILE_MB = 8;
