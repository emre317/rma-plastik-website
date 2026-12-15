import { useTranslation } from 'react-i18next';
import { MessageSquare } from 'lucide-react';

import Seo from '../../seo/Seo';
import PageHeader from '../../components/ui/PageHeader';
import { LocalizedLink } from '../../components/i18n/LocalizedLink';
import Arrow from '../../components/i18n/Arrow';
import { useQuote } from '../../components/quote/QuoteContext';
import useLanguage from '../../hooks/useLanguage';
import deliveryRegions from '../../data/deliveryRegions';

/*
  Delivery regions overview (/delivery-regions): one card per region used in
  the Google Ads campaigns, each opening its own page (/delivery-regions/:id)
  with the provinces it covers and the capacities most asked for there.
*/
export default function DeliveryRegions() {
  const { t } = useTranslation();
  const { openQuote } = useQuote();
  const { code: lang } = useLanguage();

  const p = (key, options) => t(`pages.deliveryRegions.${key}`, options);
  const r = (id, key) => t(`deliveryRegions.regions.${id}.${key}`);

  return (
    <main className="internalPage industriesPage">
      <Seo
        title={t('meta.titles.deliveryRegions')}
        description={t('meta.descriptions.deliveryRegions')}
        breadcrumbs={[{ name: t('meta.titles.deliveryRegions'), path: '/delivery-regions' }]}
        noindex={lang !== 'tr'}
      />

      <PageHeader
        crumbs={[{ label: t('nav.deliveryRegions') }]}
        eyebrow={p('eyebrow')}
        title={p('title')}
        accent={p('titleAccent')}
        lead={p('description')}
        actions={(
          <>
            <button type="button" className="button primary quoteButton" onClick={() => openQuote()}>
              <span>{t('common.requestQuote')}</span>
              <Arrow className="buttonArrow" />
            </button>
            <LocalizedLink to="/water-tanks" className="button ghost">
              <span>{t('meta.titles.waterTanks')}</span>
              <Arrow className="buttonArrow" />
            </LocalizedLink>
          </>
        )}
        facts={[
          { value: deliveryRegions.length, label: p('regionsLabel') },
          { value: deliveryRegions.reduce((sum, region) => sum + region.provinces.length, 0), label: p('provincesLabel') },
        ]}
      />

      <section className="cmBlock secOverview">
        <div className="container">
          <ul className="secCards">
            {deliveryRegions.map((region, index) => {
              const Icon = region.icon;

              return (
                <li key={region.id} style={{ '--hue': region.hue }}>
                  <LocalizedLink to={`/delivery-regions/${region.id}`} className="secCard">
                    <span className="secCardMedia count0" aria-hidden="true">
                      <Icon className="secMediaIcon" />
                      <span className="secCardIndex">{String(index + 1).padStart(2, '0')}<small> / {String(deliveryRegions.length).padStart(2, '0')}</small></span>
                    </span>

                    <div className="secCardBody">
                      <div className="secCardTitle">
                        <span className="secIcon" aria-hidden="true"><Icon /></span>
                        <div>
                          <h3>{r(region.id, 'name')}</h3>
                          <small>{region.provinces.length} {p('provincesLabel')}</small>
                        </div>
                      </div>
                      <p className="secCardText">{r(region.id, 'description')}</p>

                      <ul className="secCardTags" aria-label={p('provincesLabel')}>
                        {region.provinces.slice(0, 4).map((province) => <li key={province}>{province}</li>)}
                        {region.provinces.length > 4 && <li className="more">+{region.provinces.length - 4}</li>}
                      </ul>

                      <span className="secCardLink">
                        {p('viewRegion')}
                        <Arrow />
                      </span>
                    </div>
                  </LocalizedLink>
                </li>
              );
            })}
          </ul>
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
