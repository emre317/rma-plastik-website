/*
  WhatsApp's text formatting, read the way the app shows it: *bold*, _italic_,
  ~strike~, `code`, ```monospace```, "> " quotes and web links. Used for the
  message preview in the panel; no imports, so the server tests read it too.

  A marker opens only at the start or after a character that is not a letter or
  digit, and must be followed by a non-space; it closes on the same marker after
  a non-space, followed by the end or a non-letter/digit. Formatting never spans
  lines.
*/
const STYLES = { '*': 'bold', _: 'italic', '~': 'strike' };
const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/u;
const URL = /^https?:\/\/[^\s]+/;

function closing(text, mark, from) {
  for (let at = text.indexOf(mark, from); at !== -1; at = text.indexOf(mark, at + 1)) {
    if (!SPACE.test(text[at - 1]) && !(text[at + 1] && WORD.test(text[at + 1]))) return at;
  }
  return -1;
}

export function parseWhatsappInline(text) {
  const parts = [];
  let plain = '';
  const flush = () => {
    if (plain) parts.push({ type: 'text', text: plain });
    plain = '';
  };

  let at = 0;
  while (at < text.length) {
    const char = text[at];
    const free = at === 0 || !WORD.test(text[at - 1]);

    if (free && text.startsWith('```', at)) {
      const end = text.indexOf('```', at + 3);
      if (end > at + 3) {
        flush();
        parts.push({ type: 'mono', text: text.slice(at + 3, end) });
        at = end + 3;
        continue;
      }
    }

    if (free && char === '`' && text[at + 1] && !SPACE.test(text[at + 1])) {
      const end = closing(text, '`', at + 2);
      if (end !== -1) {
        flush();
        parts.push({ type: 'code', text: text.slice(at + 1, end) });
        at = end + 1;
        continue;
      }
    }

    if (free && STYLES[char] && text[at + 1] && !SPACE.test(text[at + 1])) {
      const end = closing(text, char, at + 2);
      if (end !== -1) {
        flush();
        parts.push({ type: STYLES[char], children: parseWhatsappInline(text.slice(at + 1, end)) });
        at = end + 1;
        continue;
      }
    }

    const link = free && text.slice(at).match(URL);
    if (link) {
      flush();
      parts.push({ type: 'link', text: link[0] });
      at += link[0].length;
      continue;
    }

    plain += char;
    at += 1;
  }

  flush();
  return parts;
}

/* One entry per line: { quote, parts } */
export function parseWhatsapp(text) {
  return String(text || '').split('\n').map((line) => {
    const quote = line.startsWith('> ');
    return { quote, parts: parseWhatsappInline(quote ? line.slice(2) : line) };
  });
}
