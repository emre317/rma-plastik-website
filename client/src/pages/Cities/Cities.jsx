import { useTranslation } from 'react-i18next';
import { MapPin, MessageSquare } from 'lucide-react';

import Seo from '../../seo/Seo';
import PageHeader from '../../components/ui/PageHeader';
import { LocalizedLink } from '../../components/i18n/LocalizedLink';
import { stripLinks } from '../../components/i18n/LinkedText';
import Arrow from '../../components/i18n/Arrow';
import { useQuote } from '../../components/quote/QuoteContext';
import useLanguage from '../../hooks/useLanguage';
import cities from '../../data/cities';

/*
  Cities overview (/cities): one card per city page managed in the admin
  panel (Şehirler), each with its own text, image and SEO title/description.
*/
export default function Cities() {
  const { t } = useTranslation();
  const { openQuote } = useQuote();
  const { code: lang } = useLanguage();

  const p = (key, options) => t(`pages.cities.${key}`, options);

  return (
    <main className="internalPage industriesPage">
      <Seo
        title={t('meta.titles.cities')}
        description={t('meta.descriptions.cities')}
        breadcrumbs={[{ name: t('meta.titles.cities'), path: '/cities' }]}
        noindex={lang !== 'tr' || cities.length === 0}
      />

      <PageHeader
        crumbs={[{ label: t('nav.cities') }]}
        eyebrow={p('eyebrow')}
        title={p('title')}
        accent={p('titleAccent')}
        lead={p('description')}
        actions={(
          <button type="button" className="button primary quoteButton" onClick={() => openQuote()}>
            <span>{t('common.requestQuote')}</span>
            <Arrow className="buttonArrow" />
          </button>
        )}
        facts={[{ value: cities.length, label: p('citiesLabel') }]}
      />

      {cities.length > 0 && (
        <div className="citiesTicker" aria-hidden="true" style={{ '--count': cities.length }}>
          <div className="citiesTickerTrack">
            {[0, 1, 2, 3].map((copy) => (
              <span key={copy} className="citiesTickerGroup">
                {cities.map((city) => (
                  <span key={city.slug}>{city.i18n?.[lang]?.title || city.i18n?.tr?.title || city.slug}</span>
                ))}
              </span>
            ))}
          </div>
        </div>
      )}

      <section className="cmBlock secOverview">
        <div className="container">
          {cities.length === 0 ? (
            <p className="cmLead">{p('empty')}</p>
          ) : (
            <ul className="secCards">
              {cities.map((city, index) => {
                const title = city.i18n?.[lang]?.title || city.i18n?.tr?.title || '';
                const description = stripLinks(city.i18n?.[lang]?.description || city.i18n?.tr?.description || '');

                return (
                  <li key={city.slug}>
                    <LocalizedLink to={`/cities/${city.slug}`} className="secCard">
                      <span className="secCardMedia count0" aria-hidden="true">
                        {city.image ? <img src={city.image} alt="" loading={index < 4 ? 'eager' : 'lazy'} /> : <MapPin className="secMediaIcon" />}
                        <span className="secCardIndex">{String(index + 1).padStart(2, '0')}<small> / {String(cities.length).padStart(2, '0')}</small></span>
                      </span>

                      <div className="secCardBody">
                        <div className="secCardTitle">
                          <span className="secIcon" aria-hidden="true"><MapPin /></span>
                          <div>
                            <h3>{title}</h3>
                          </div>
                        </div>
                        <p className="secCardText">{description.slice(0, 160)}</p>

                        <span className="secCardLink">
                          {p('viewCity')}
                          <Arrow />
                        </span>
                      </div>
                    </LocalizedLink>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <section className="cmCta">
        <div className="container">
          <div className="cmCtaPanel">
            <div>
              <h2>{p('ctaTitle')}</h2>
              <p>{p('ctaText')}</p>
            </div>

            <div className="cmCtaActions">
              <button type="button" className="button primary quoteButton" onClick={() => openQuote()}>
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
