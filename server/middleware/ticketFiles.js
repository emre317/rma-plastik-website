import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import multer from 'multer';

import { UPLOAD_ROOT } from './upload.js';
import {
  TICKET_FILE_TYPES,
  TICKET_MAX_FILES,
  TICKET_MAX_FILE_MB,
} from '../../client/src/data/ticketFiles.js';

const serverRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DEFAULT_ROOT = path.join(serverRoot, 'private', 'ticket-files');

const inside = (child, parent) => {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
};

/*
  Photos (and the occasional invoice PDF) a customer attaches to a support
  ticket are their own documents: they are kept OUTSIDE the public /uploads
  folder (TICKET_FILES_DIR) and are only handed out to logged-in panel users.
*/
function resolveRoot() {
  const configured = process.env.TICKET_FILES_DIR ? path.resolve(process.env.TICKET_FILES_DIR) : DEFAULT_ROOT;

  if (inside(configured, UPLOAD_ROOT) || /(^|[\\/])public_html([\\/]|$)/.test(configured)) {
    console.warn('TICKET_FILES_DIR must not be inside a public folder; using server/private/ticket-files instead.');
    return DEFAULT_ROOT;
  }

  return configured;
}

export const TICKET_FILES_ROOT = resolveRoot();

fs.mkdirSync(TICKET_FILES_ROOT, { recursive: true });

const MAX_BYTES = TICKET_MAX_FILE_MB * 1024 * 1024;

const extensionOf = (name) => path.extname(String(name || '')).slice(1).toLowerCase();

const ascii = (bytes, start = 0, end = bytes.length) => bytes.subarray(start, end).toString('latin1');

/* The extension is not trusted: the first bytes must match it too */
const SIGNATURES = {
  pdf: (b) => ascii(b, 0, 5) === '%PDF-',
  jpg: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  png: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  webp: (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP',
};
SIGNATURES.jpeg = SIGNATURES.jpg;

export function matchesTicketFile(extension, bytes) {
  return Boolean(SIGNATURES[extension]?.(bytes));
}

function readHead(file, length = 32) {
  const fd = fs.openSync(file, 'r');
  try {
    const buffer = Buffer.alloc(length);
    const read = fs.readSync(fd, buffer, 0, length, 0);
    return buffer.subarray(0, read);
  } finally {
    fs.closeSync(fd);
  }
}

export function removeTicketFiles(files = []) {
  files.forEach((file) => {
    const id = typeof file === 'string' ? file : file?.id || file?.filename;
    if (!id || !/^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/.test(id)) return;
    fs.rmSync(path.join(TICKET_FILES_ROOT, id), { force: true });
  });
}

/* Absolute path of a stored file, or '' for anything that is not one of ours */
export function ticketFilePath(id) {
  if (!/^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/.test(String(id || ''))) return '';
  const file = path.join(TICKET_FILES_ROOT, id);
  return inside(file, TICKET_FILES_ROOT) ? file : '';
}

/* Original file name made safe for the panel and the download header */
function cleanName(name, extension) {
  const cleaned = String(name || '')
    .replace(/[\\/]/g, '_')
    .replace(/[\u0000-\u001f\u007f"<>|:*?]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(-120);
  return cleaned && extensionOf(cleaned) === extension ? cleaned : `dosya.${extension}`;
}

const upload = multer({
  // Browsers send UTF-8 file names ("fotoğraf.jpg")
  defParamCharset: 'utf8',
  storage: multer.diskStorage({
    destination: TICKET_FILES_ROOT,
    // Random names: nothing from the visitor ends up in the path
    filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}.${extensionOf(file.originalname)}`),
  }),
  limits: { fileSize: MAX_BYTES, files: TICKET_MAX_FILES, fields: 12, fieldSize: 16 * 1024, parts: TICKET_MAX_FILES + 12 },
  fileFilter: (req, file, cb) => {
    if (TICKET_FILE_TYPES.includes(extensionOf(file.originalname))) cb(null, true);
    else cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', 'files'));
  },
}).array('files', TICKET_MAX_FILES);

const MESSAGES = {
  LIMIT_FILE_SIZE: `Each file can be at most ${TICKET_MAX_FILE_MB} MB.`,
  LIMIT_FILE_COUNT: `At most ${TICKET_MAX_FILES} files can be attached.`,
  LIMIT_UNEXPECTED_FILE: 'This file type cannot be attached.',
};

/*
  multipart/form-data: the ticket's own fields plus up to TICKET_MAX_FILES
  `files`. Afterwards req.body keeps its text fields and req.ticketFiles
  holds the checked files. Every stored file is deleted again when anything
  about the request turns out to be wrong.
*/
export function ticketUpload(req, res, next) {
  upload(req, res, (error) => {
    const stored = Array.isArray(req.files) ? req.files : [];
    const fail = (status, message) => {
      removeTicketFiles(stored);
      return res.status(status).json({ success: false, message });
    };

    if (error) {
      return fail(400, MESSAGES[error.code] || 'The files could not be read.');
    }

    for (const file of stored) {
      const extension = extensionOf(file.filename);
      let valid = false;
      try {
        valid = inside(path.resolve(file.path), TICKET_FILES_ROOT) && matchesTicketFile(extension, readHead(file.path));
      } catch {
        valid = false;
      }
      if (!valid) return fail(400, `“${cleanName(file.originalname, extension)}” is not a valid ${extension.toUpperCase()} file.`);
    }

    req.ticketFiles = stored.map((file) => ({
      id: file.filename,
      name: cleanName(file.originalname, extensionOf(file.filename)),
      size: file.size,
      type: extensionOf(file.filename),
    }));

    // A request that is not saved leaves no files behind
    res.on('finish', () => {
      if (res.statusCode >= 400) removeTicketFiles(req.ticketFiles);
    });

    return next();
  });
}
