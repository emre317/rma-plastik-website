import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MapPin, MessageSquare } from 'lucide-react';

import Seo from '../../seo/Seo';
import PageHeader from '../../components/ui/PageHeader';
import { LocalizedLink } from '../../components/i18n/LocalizedLink';
import LinkedText, { stripLinks } from '../../components/i18n/LinkedText';
import Arrow from '../../components/i18n/Arrow';
import { useQuote } from '../../components/quote/QuoteContext';
import useLanguage from '../../hooks/useLanguage';
import cities, { findCity } from '../../data/cities';
import { sectorProduct } from '../../data/industries';
import { capacityProduct, familyText, groupCapacityProduct } from '../../data/productTables';
import formatNumber from '../../utils/formatNumber';

/*
  One city page (/cities/:slug, /tr/sehirler/<slugTr>): the text, image and
  SEO title/description entered for this city in the admin panel (Şehirler).
  Each city is its own, genuinely different page — not one template with the
  city name swapped in.
*/
export default function CityDetail() {
  const { slug } = useParams();
  const { t } = useTranslation();
  const { openQuote } = useQuote();
  const { code: lang } = useLanguage();

  const p = (key, options) => t(`pages.cities.${key}`, options);
  const num = (value) => formatNumber(value, lang);
  const city = findCity(slug);

  if (!city) {
    return (
      <main className="internalPage">
        <Seo title={p('notFoundTitle')} description={p('notFoundText')} noindex />
        <PageHeader
          compact
          crumbs={[{ label: t('nav.cities'), to: '/cities' }, { label: p('notFoundTitle') }]}
          eyebrow={p('eyebrow')}
          title={p('notFoundTitle')}
          lead={p('notFoundText')}
          actions={(
            <LocalizedLink to="/cities" className="button primary">
              <span>{p('backToCities')}</span>
              <Arrow className="buttonArrow" />
            </LocalizedLink>
          )}
        />
      </main>
    );
  }

  const text = city.i18n?.[lang] || {};
  const trText = city.i18n?.tr || {};
  const title = text.title || trText.title || '';
  const description = text.description || trText.description || '';
  const others = cities.filter((item) => item.slug !== city.slug);
  const path = `/cities/${city.slug}`;

  const products = city.products.map((entry) => {
    const name = entry.i18n?.[lang]?.name || entry.i18n?.tr?.name || '';

    // Group + volume together (e.g. "Yatay Tanklar" + 1.000 L): the real model of
    // that volume within that group, not a generic group card or an unrelated
    // model of that volume from a different group. If that group has no model
    // of the exact chosen volume, falls back to the plain group card (never to
    // an unrelated group's model of that volume).
    if (entry.volume > 0 && entry.group) {
      const match = groupCapacityProduct(entry.group, entry.families, entry.volume);
      if (match) {
        return { ...sectorProduct(entry), ...match, image: entry.image || match.image, name: name || `${num(entry.volume)} Litre Su Deposu` };
      }
      return { ...sectorProduct(entry), name };
    }

    if (entry.volume > 0) {
      const capacity = capacityProduct(entry.volume);
      if (!capacity) return null;
      return { ...capacity, image: entry.image || capacity.image, name: name || `${num(entry.volume)} Litre Su Deposu` };
    }

    return { ...sectorProduct(entry), name };
  }).filter((item) => item && item.name);

  const sections = city.sections
    .map((section) => {
      const sectionText = section.i18n?.[lang] || {};
      const sectionTr = section.i18n?.tr || {};
      return {
        title: sectionText.title || sectionTr.title || '',
        body: sectionText.body || sectionTr.body || '',
      };
    })
    .filter((section) => section.title || section.body);

  const cityQuote = () => openQuote(`${title} – ${t('nav.cities')}`);

  return (
    <main className="internalPage industriesPage industryDetailPage">
      <Seo
        title={text.seoTitle || title}
        description={text.seoDescription || stripLinks(description).slice(0, 160)}
        breadcrumbs={[
          { name: t('meta.titles.cities'), path: '/cities' },
          { name: title, path },
        ]}
        noindex={lang !== 'tr'}
      />

      <PageHeader
        crumbs={[{ label: t('nav.cities'), to: '/cities' }, { label: title }]}
        eyebrow={p('eyebrow')}
        icon={MapPin}
        title={title}
        lead={(
          <>
            {description.split(/\n{2,}/).map((paragraph, index) => (
              paragraph.trim() ? <p key={index} className="phLead"><LinkedText text={paragraph.trim()} /></p> : null
            ))}
          </>
        )}
        media={city.image ? [{ src: city.image }] : undefined}
        actions={(
          <>
            <button type="button" className="button primary quoteButton" onClick={cityQuote}>
              <span>{t('common.requestQuote')}</span>
              <Arrow className="buttonArrow" />
            </button>
            <LocalizedLink to="/cities" className="button ghost">
              <span>{p('backToCities')}</span>
              <Arrow className="buttonArrow" />
            </LocalizedLink>
          </>
        )}
      />

      <section className="cmBlock secPage" aria-labelledby="city-capacities">
        <div className="container">
          <div className="cmSectionHead cmSectionHeadSplit">
            <div>
              <p className="eyebrow">{t('meta.titles.waterTanks')}</p>
              <h2 id="city-capacities">{p('capacitiesTitle')}</h2>
            </div>
            <p className="cmLead">{p('capacitiesText')}</p>
          </div>

          {products.length > 0 ? (
            <ul className="pfGrid secGrid">
              {products.map((item, i) => {
                const description = item.familyData
                  ? familyText(item.familyData, 'text', lang, t) || t(`productExplorer.items.${item.groupData?.id}.description`)
                  : item.groupData ? t(`productExplorer.items.${item.groupData.id}.description`)
                  : item.volume ? p('capacityCardText') : '';
                const media = item.image
                  ? <img src={item.image} alt={item.name} loading={i < 4 ? 'eager' : 'lazy'} decoding="async" />
                  : null;

                return (
                  <li key={`${item.name}-${i}`} className="pfCard">
                    {item.link ? (
                      <LocalizedLink to={item.link} className="pfMedia" tabIndex={-1} aria-hidden="true">{media}</LocalizedLink>
                    ) : (
                      <span className="pfMedia" aria-hidden="true">{media}</span>
                    )}

                    <div className="pfBody">
                      <h3>
                        {item.link ? <LocalizedLink to={item.link}>{item.name}</LocalizedLink> : item.name}
                      </h3>
                      <p>{description}</p>

                      <div className="pfActions">
                        {item.link ? (
                          <LocalizedLink to={item.link} className="pfPrimary" aria-label={`${p('capacityLinkLabel')}: ${item.name}`}>
                            {p('capacityLinkLabel')}
                            <Arrow />
                          </LocalizedLink>
                        ) : (
                          <button type="button" className="pfPrimary" onClick={() => openQuote(`${item.name} – ${title}`)} aria-label={`${t('productExplorer.quote')}: ${item.name}`}>
                            {t('productExplorer.quote')}
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <ul className="secOtherList">
              <li>
                <LocalizedLink to="/water-tanks">
                  <span>
                    <strong>{t('meta.titles.waterTanks')}</strong>
                    <small>{p('allCapacitiesLabel')}</small>
                  </span>
                  <Arrow />
                </LocalizedLink>
              </li>
              <li>
                <LocalizedLink to="/product-tables">
                  <span>
                    <strong>{t('meta.titles.productTables')}</strong>
                    <small>{p('allCapacitiesLabel')}</small>
                  </span>
                  <Arrow />
                </LocalizedLink>
              </li>
            </ul>
          )}
        </div>
      </section>

      {sections.length > 0 && (
        <section className="cmBlock secPage cityExtraSections" aria-label={title}>
          <div className="container">
            <div className="cityExtraSectionsGrid">
              {sections.map((section, index) => (
                <article key={index} className="cityExtraSection">
                  {section.title ? <h3>{section.title}</h3> : null}
                  {section.body.split(/\n{2,}/).map((paragraph, i) => (
                    paragraph.trim() ? <p key={i}><LinkedText text={paragraph.trim()} /></p> : null
                  ))}
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {others.length > 0 && (
        <section className="cmBlock secOthers" aria-labelledby="other-cities">
          <div className="container">
            <div className="cmSectionHead">
              <p className="eyebrow">{t('nav.cities')}</p>
              <h2 id="other-cities">{p('otherCities')}</h2>
            </div>

            <ul className="secOtherList">
              {others.map((other) => {
                const otherTitle = other.i18n?.[lang]?.title || other.i18n?.tr?.title || '';
                return (
                  <li key={other.slug}>
                    <LocalizedLink to={`/cities/${other.slug}`}>
                      <span className="secIcon" aria-hidden="true"><MapPin /></span>
                      <span>
                        <strong>{otherTitle}</strong>
                      </span>
                      <Arrow />
                    </LocalizedLink>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      <section className="cmCta">
        <div className="container">
          <div className="cmCtaPanel">
            <div>
              <h2>{p('ctaTitle')}</h2>
              <p>{p('ctaText')}</p>
            </div>

            <div className="cmCtaActions">
              <button type="button" className="button primary quoteButton" onClick={cityQuote}>
                <span>{t('common.requestQuote')}</span>
                <Arrow className="buttonArrow" />
              </button>
              <LocalizedLink to="/contact" className="cmCtaLink">
                <MessageSquare aria-hidden="true" />
                {t('pages.customMolding.ctaContact')}
              </LocalizedLink>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
