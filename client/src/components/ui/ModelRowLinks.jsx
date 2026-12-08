import { ArrowRight, FileText, PencilRuler } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { LocalizedLink } from '../i18n/LocalizedLink';
import { modelDrawing, modelPath } from '../../data/productTables';

/*
  Small links in a product table row (Product Tables, Water Tanks):
  ModelDocs - what the model page offers: its technical drawing (only when
  one is uploaded) and its datasheet, each opening the document directly;
  ModelDetailLink - the row's own "details" button at the end of the row
  (an arrow on desktop, "View details →" on the phone cards).
*/
export function ModelDocs({ family, row }) {
  const { t } = useTranslation();
  const drawing = modelDrawing(family, row);
  const path = modelPath(family, row);

  return (
    <span className="ptDocs">
      {drawing && (
        <a
          href={drawing.url}
          className="ptDoc"
          title={t('drawing.button')}
          aria-label={`${row.code} – ${t('drawing.button')}`}
          data-track="drawing"
          {...(drawing.kind === 'docx' ? { download: `${row.slug}-${t('drawing.button')}.docx` } : { target: '_blank', rel: 'noopener' })}
        >
          <PencilRuler aria-hidden="true" />
        </a>
      )}
      <LocalizedLink
        to={`${path}/datasheet`}
        target="_blank"
        rel="noopener"
        className="ptDoc"
        title={t('datasheet.button')}
        aria-label={`${row.code} – ${t('datasheet.button')}`}
        data-track="datasheet"
      >
        <FileText aria-hidden="true" />
      </LocalizedLink>
    </span>
  );
}

export function ModelDetailLink({ family, row }) {
  const { t } = useTranslation();
  const label = t('productTables.details');

  return (
    <LocalizedLink to={modelPath(family, row)} className="ptRowDetail" title={label} aria-label={`${row.code} – ${label}`}>
      <span className="ptRowDetailText">{label}</span>
      <ArrowRight aria-hidden="true" />
    </LocalizedLink>
  );
}
