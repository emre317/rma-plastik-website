import { LocalizedLink } from './LocalizedLink';

/*
  Renders admin-written text that may contain [label](/path) links as real,
  clickable links — internal paths via LocalizedLink (so they stay correct in
  en/ar), absolute http(s) links as plain anchors. Anything else is left as
  plain text, never interpreted as HTML.
*/
const LINK_PATTERN = /\[([^\]]+)\]\(([^)]+)\)/g;

/* Plain-text excerpts (card previews, SEO descriptions): [label](url) -> label */
export function stripLinks(text) {
  return text ? text.replace(LINK_PATTERN, '$1') : text;
}

export default function LinkedText({ text }) {
  if (!text) return null;

  const parts = [];
  let lastIndex = 0;
  let match;
  let key = 0;

  LINK_PATTERN.lastIndex = 0;
  while ((match = LINK_PATTERN.exec(text))) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index));

    const [, label, url] = match;
    if (url.startsWith('/')) {
      parts.push(<LocalizedLink key={key++} to={url}>{label}</LocalizedLink>);
    } else if (/^https?:\/\//.test(url)) {
      parts.push(<a key={key++} href={url} target="_blank" rel="noopener noreferrer">{label}</a>);
    } else {
      parts.push(match[0]);
    }

    lastIndex = LINK_PATTERN.lastIndex;
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));

  return parts;
}
