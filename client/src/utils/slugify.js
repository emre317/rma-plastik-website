/* "Su Deposu Nasıl Seçilir?" -> "su-deposu-nasil-secilir" (lowercase ASCII, words joined by "-") */
export default function slugify(value, max = 120) {
  return String(value || '')
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
}

/* Same rule as the server: lowercase letters and digits, single dashes between words */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/* While typing in an address box: same rule, but a dash at the end may stay (the next word follows) */
export function typingSlug(value, max = 120) {
  const text = String(value || '');
  const slug = slugify(text, max);
  return /[\s\-_]$/.test(text) && slug ? `${slug}-` : slug;
}
