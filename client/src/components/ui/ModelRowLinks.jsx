import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, FileText, PencilRuler } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { LocalizedLink } from '../i18n/LocalizedLink';
import useLanguage from '../../hooks/useLanguage';
import formatNumber from '../../utils/formatNumber';
import { familyText, modelDrawing, modelGallery, modelPath } from '../../data/productTables';

/*
  Small links in a product table row (Product Tables, Water Tanks):
  ModelDocs - what the model page offers: its technical drawing (only when
  one is uploaded) and its datasheet, each opening the document directly;
  ModelDetailLink - the row's own "details" button at the end of the row
  (an arrow on desktop, "View details →" on the phone cards);
  ModelCodeLink - the product code, which on a computer opens a small card
  with the model's photo (its own, else the family's), family and main sizes.
*/

// The sizes shown on the card, in this order (as on the model page)
const PREVIEW_KEYS = ['volume', 'diameter', 'width', 'length', 'height', 'outlet', 'cap'];
const CARD_WIDTH = 320;
const CARD_HEIGHT = 170;

// Mouse or trackpad: touch screens have no hover and go straight to the page
const canHover = () => typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

export function ModelCodeLink({ family, row }) {
  const { t } = useTranslation();
  const { code: lang } = useLanguage();
  const link = useRef(null);
  const timer = useRef(0);
  const [place, setPlace] = useState(null);

  const image = modelGallery(family, row)[0];
  const specs = PREVIEW_KEYS
    .filter((key) => (family.columns || []).includes(key) && row[key] !== undefined && row[key] !== '' && row[key] !== null)
    .slice(0, 4)
    .map((key) => ({ key, label: t(`productTables.columns.${key}`), value: formatNumber(row[key], lang) }));

  const hide = () => {
    clearTimeout(timer.current);
    setPlace(null);
  };

  const show = (delay) => {
    if (!canHover()) return;
    clearTimeout(timer.current);
    if (image) new Image().src = image; // starts loading while the pointer rests
    timer.current = setTimeout(() => {
      const box = link.current?.getBoundingClientRect();
      if (!box) return;
      const rtl = document.documentElement.dir === 'rtl';
      const below = box.bottom + 10 + CARD_HEIGHT < window.innerHeight;
      const x = rtl ? box.right - CARD_WIDTH : box.left;
      setPlace({
        left: Math.max(8, Math.min(x, window.innerWidth - CARD_WIDTH - 8)),
        top: below ? box.bottom + 10 : box.top - 10,
        above: !below,
      });
    }, delay);
  };

  // A scroll or a resize moves the row away from the card: close it
  useEffect(() => {
    if (!place) return undefined;
    window.addEventListener('scroll', hide, { passive: true, capture: true });
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, { capture: true });
      window.removeEventListener('resize', hide);
    };
  }, [place]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <>
      <LocalizedLink
        ref={link}
        to={modelPath(family, row)}
        className="ptCodeLink"
        onMouseEnter={() => show(250)}
        onMouseLeave={hide}
        onFocus={(event) => event.target.matches(':focus-visible') && show(0)}
        onBlur={hide}
        onClick={hide}
      >
        {row.code}
      </LocalizedLink>

      {place && createPortal(
        <div
          className={`ptPreview ${place.above ? 'above' : ''}`}
          style={{ left: place.left, top: place.top, width: CARD_WIDTH }}
          aria-hidden="true"
        >
          <span className="ptPreviewImage">
            {image ? <img src={image} alt={row.code} /> : null}
          </span>
          <span className="ptPreviewBody">
            <strong>{row.code}</strong>
            <small>{familyText(family, 'title', lang, t)}</small>
            {specs.length > 0 && (
              <dl>
                {specs.map((spec) => (
                  <span key={spec.key}>
                    <dt>{spec.label}</dt>
                    <dd>{spec.value}</dd>
                  </span>
                ))}
              </dl>
            )}
            <em>{t('productTables.previewHint')}</em>
          </span>
        </div>,
        document.body
      )}
    </>
  );
}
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
