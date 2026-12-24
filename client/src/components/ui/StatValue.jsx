/*
  A figure with its unit set apart: "7,5 m" → 7,5 + m, "40.000 L" → 40.000 + L,
  "500+" → 500 + "+". Text without a leading number ("Mersin") stays as it is.
  The value reads left to right also on the Arabic site.
  plain: a phrase like "1 – 2 Gün" (a day range, not a number+unit pair) –
  rendered in one colour instead of splitting off an accent-coloured "unit".
*/
const PATTERN = /^([+−-]?[\d][\d.,\s]*)(.*)$/;

export default function StatValue({ value, plain = false }) {
  const text = String(value ?? '').trim();
  const match = plain ? null : text.match(PATTERN);

  if (!match || !match[2].trim()) {
    return <bdi className={`statValue${plain ? ' statValuePlain' : ''}`}>{text}</bdi>;
  }

  return (
    <bdi className="statValue" dir="ltr">
      <span className="statNumber">{match[1].trim()}</span>
      <span className="statUnit">{match[2].trim()}</span>
    </bdi>
  );
}
