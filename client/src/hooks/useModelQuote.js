import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import useLanguage from './useLanguage';
import formatNumber from '../utils/formatNumber';
import { familyText } from '../data/productTables';

/*
  (family, row) -> product object for the quote form / quote cart:
  { name, title, code, image, capacity, specs (site language), summary,
    ref ("family id|model code", used by shared list links) }

  `name` and `summary` are what gets stored on the quote request (and, from
  there, copied into the proforma's lines), so they stay in Turkish by
  default — stable across a site-language switch, which keeps a cart item
  recognised as already added regardless of language. Pass `storedLang` (e.g.
  the manual "Yeni Talep" panel's chosen request language) to store them in
  that language instead; `title` / `capacity` / `specs` (on-screen only) are
  unaffected and always follow the site's current language.
*/
export default function useModelQuote() {
  const { t, i18n } = useTranslation();
  const { code: lang } = useLanguage();

  return useCallback(
    (family, row, storedLang) => {
      const tr = i18n.getFixedT('tr');
      const storedLanguage = storedLang || 'tr';
      const storedT = storedLanguage === 'tr' ? tr : i18n.getFixedT(storedLanguage);
      const keys = (family.columns || []).filter((key) => key !== 'code' && key !== 'volume' && row[key] !== undefined && row[key] !== '');

      const specsIn = (tf, language) => [
        ...(family.waterTank
          ? [{
              label: tf('waterTanks.orientation'),
              value: [tf(`waterTanks.${family.waterTank.orientation}`), tf(`waterTanks.${family.waterTank.layer}`)].join(' · '),
            }]
          : []),
        ...keys.map((key) => ({ label: tf(`productTables.columns.${key}`), value: String(formatNumber(row[key], language)) })),
      ];

      const hasVolume = typeof row.volume === 'number';
      const storedTitle = familyText(family, 'title', storedLanguage, storedT);

      return {
        name: `${storedTitle} – ${row.code}`,
        ref: `${family.id}|${row.code}`,
        title: familyText(family, 'title', lang, t),
        code: row.code,
        image: row.image || family.image || '',
        capacity: hasVolume ? `${formatNumber(row.volume, lang)} L` : '',
        specs: specsIn(t, lang),
        summary: [
          storedTitle,
          row.code,
          ...(hasVolume ? [`${storedT('productTables.columns.volume')}: ${formatNumber(row.volume, storedLanguage)}`] : []),
          ...specsIn(storedT, storedLanguage).map((spec) => `${spec.label}: ${spec.value}`),
        ],
      };
    },
    [i18n, lang, t]
  );
}
