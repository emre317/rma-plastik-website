import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MessageSquare, Truck } from 'lucide-react';

import Seo from '../../seo/Seo';
import PageHeader from '../../components/ui/PageHeader';
import { LocalizedLink } from '../../components/i18n/LocalizedLink';
import Arrow from '../../components/i18n/Arrow';
import { useQuote } from '../../components/quote/QuoteContext';
import useLanguage from '../../hooks/useLanguage';
import formatNumber from '../../utils/formatNumber';
import deliveryRegions, { findRegion } from '../../data/deliveryRegions';
import { capacityPath, capacityVolumes } from '../../data/productTables';

// A handful of commonly chosen capacities shown as a starting point (not a region-specific claim)
const FEATURED_VOLUMES = capacityVolumes.slice(0, 6);

// "Adana, Hatay ve Mersin" – Turkish list grammar (comma-separated, "ve" before the last item)
function turkishList(items) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} ve ${items[items.length - 1]}`;
}

/*
  One delivery region (/delivery-regions/:region): the provinces it covers,
  commonly chosen capacities and the provinces of the other two regions.
  Mirrors the "RMA | Su Depoları | <Bölge>" Google Ads structure so paid and
  organic visitors land on a matching, honest page (shipping coverage from
  the Mersin plant, not a local branch).
*/
export default function DeliveryRegionDetail() {
  const { region: regionId } = useParams();
  const { t } = useTranslation();
  const { openQuote } = useQuote();
  const { code: lang } = useLanguage();

  const region = findRegion(regionId);

  const p = (key, options) => t(`pages.deliveryRegions.${key}`, options);
  const r = (id, key) => t(`deliveryRegions.regions.${id}.${key}`);
  const num = (value) => formatNumber(value, lang);

  if (!region) {
    return (
      <main className="internalPage">
        <Seo title={p('notFoundTitle')} description={p('notFoundText')} noindex />
        <PageHeader
          compact
          crumbs={[{ label: t('nav.deliveryRegions'), to: '/delivery-regions' }, { label: p('notFoundTitle') }]}
          eyebrow={p('eyebrow')}
          title={p('notFoundTitle')}
          lead={p('notFoundText')}
          actions={(
            <LocalizedLink to="/delivery-regions" className="button primary">
              <span>{p('backToRegions')}</span>
              <Arrow className="buttonArrow" />
            </LocalizedLink>
          )}
        />
      </main>
    );
  }

  const Icon = region.icon;
  const others = deliveryRegions.filter((item) => item.id !== region.id);
  const path = `/delivery-regions/${region.id}`;
  const name = r(region.id, 'name');
  const description = r(region.id, 'description');
  const faqItems = ['leadTime', 'coverage'].map((key) => ({
    question: p(`faq.${key}.question`),
    answer: p(`faq.${key}.answer`),
  }));

  const regionQuote = () => openQuote(`${name} – ${t('nav.deliveryRegions')}`);

  return (
    <main className="internalPage industriesPage industryDetailPage" style={{ '--hue': region.hue }}>
      <Seo
        title={`${name} – ${t('nav.deliveryRegions')}`}
        description={p('metaDescription', { region: name, provinces: region.provinces.join(', ') })}
        breadcrumbs={[
          { name: t('meta.titles.deliveryRegions'), path: '/delivery-regions' },
          { name, path },
        ]}
        noindex={lang !== 'tr'}
        jsonLd={[{
          '@type': 'FAQPage',
          mainEntity: faqItems.map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: { '@type': 'Answer', text: item.answer },
          })),
        }]}
      />

      <PageHeader
        crumbs={[{ label: t('nav.deliveryRegions'), to: '/delivery-regions' }, { label: name }]}
        eyebrow={p('eyebrow')}
        icon={Icon}
        title={name}
        lead={description}
        actions={(
          <>
            <button type="button" className="button primary quoteButton" onClick={regionQuote}>
              <span>{t('common.requestQuote')}</span>
              <Arrow className="buttonArrow" />
            </button>
            <LocalizedLink to="/delivery-regions" className="button ghost">
              <span>{p('backToRegions')}</span>
              <Arrow className="buttonArrow" />
            </LocalizedLink>
          </>
        )}
        facts={[{ value: region.provinces.length, label: p('provincesLabel') }]}
      />

      <section className="cmBlock secPage" aria-labelledby="region-provinces">
        <div className="container">
          <div className="cmSectionHead">
            <p className="eyebrow"><Truck size={16} aria-hidden="true" /> {p('coverageEyebrow')}</p>
            <h2 id="region-provinces">{p('provincesTitle')}</h2>
          </div>

          <ul className="secCardTags" aria-label={p('provincesTitle')}>
            {region.provinces.map((province) => <li key={province}>{province}</li>)}
          </ul>

          {lang === 'tr' && (
            <p className="cmLead">
              {p('provincesIntro', {
                list: turkishList(region.provinces.slice(0, 4).map((province) => `${province} Su Deposu`)),
              })}
            </p>
          )}
        </div>
      </section>

      <section className="cmBlock secPage" aria-labelledby="region-capacities">
        <div className="container">
          <div className="cmSectionHead cmSectionHeadSplit">
            <div>
              <p className="eyebrow">{p('capacitiesEyebrow')}</p>
              <h2 id="region-capacities">{p('capacitiesTitle')}</h2>
            </div>
            <p className="cmLead">{p('capacitiesText')}</p>
          </div>

          <ul className="secOtherList">
            {FEATURED_VOLUMES.map((volume) => (
              <li key={volume}>
                <LocalizedLink to={capacityPath(volume)}>
                  <span>
                    <strong>{num(volume)} L</strong>
                    <small>{p('capacityLinkLabel')}</small>
                  </span>
                  <Arrow />
                </LocalizedLink>
              </li>
            ))}
            <li>
              <LocalizedLink to="/water-tanks">
                <span>
                  <strong>{t('meta.titles.waterTanks')}</strong>
                  <small>{p('allCapacitiesLabel')}</small>
                </span>
                <Arrow />
              </LocalizedLink>
            </li>
          </ul>
        </div>
      </section>

      <section className="cmBlock secPage" aria-labelledby="region-faq">
        <div className="container">
          <div className="cmSectionHead">
            <p className="eyebrow">{t('meta.titles.faq')}</p>
            <h2 id="region-faq">{t('meta.titles.faq')}</h2>
          </div>

          <dl className="faqList">
            {faqItems.map((item) => (
              <div key={item.question} className="faqItem">
                <dt>{item.question}</dt>
                <dd>{item.answer}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="cmBlock secOthers" aria-labelledby="other-regions">
        <div className="container">
          <div className="cmSectionHead">
            <p className="eyebrow">{t('nav.deliveryRegions')}</p>
            <h2 id="other-regions">{p('otherRegions')}</h2>
          </div>

          <ul className="secOtherList">
            {others.map((other) => {
              const OtherIcon = other.icon;
              return (
                <li key={other.id}>
                  <LocalizedLink to={`/delivery-regions/${other.id}`}>
                    <span className="secIcon" aria-hidden="true"><OtherIcon /></span>
                    <span>
                      <strong>{r(other.id, 'name')}</strong>
                      <small>{other.provinces.length} {p('provincesLabel')}</small>
                    </span>
                    <Arrow />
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
              <button type="button" className="button primary quoteButton" onClick={regionQuote}>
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
