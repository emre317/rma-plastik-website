import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MessageSquare, MoveHorizontal, MoveVertical } from 'lucide-react';

import Seo from '../../seo/Seo';
import PageHeader from '../../components/ui/PageHeader';
import { LocalizedLink } from '../../components/i18n/LocalizedLink';
import Arrow from '../../components/i18n/Arrow';
import { useQuote } from '../../components/quote/QuoteContext';
import AddToCartButton from '../../components/quote/AddToCartButton';
import CompareButton from '../../components/compare/CompareButton';
import useLanguage from '../../hooks/useLanguage';
import useModelQuote from '../../hooks/useModelQuote';
import formatNumber from '../../utils/formatNumber';
import { capacityPath, capacityVolumes, modelPath, waterTanks } from '../../data/productTables';
import deliveryRegions from '../../data/deliveryRegions';
import { absoluteUrl } from '../../seo/site';

/*
  One water tank capacity (/water-tanks/:volume), e.g. /water-tanks/5000:
  the real models of that volume from the catalogue tables, a short buying
  guide, neighbouring capacities and the delivery regions. No volume or
  measurement here is invented — everything comes from data/productTables.js.
*/
export default function WaterCapacity() {
  const { volume: volumeParam } = useParams();
  const { t } = useTranslation();
  const { code: lang } = useLanguage();
  const { openQuote } = useQuote();
  const quoteForModel = useModelQuote();

  const volume = Number(volumeParam);
  const models = capacityVolumes.includes(volume) ? waterTanks.filter((tank) => tank.volume === volume) : [];

  const p = (key, options) => t(`pages.waterCapacity.${key}`, options);
  const w = (key, options) => t(`waterTanks.${key}`, options);
  const num = (value) => formatNumber(value, lang);

  if (!models.length) {
    return (
      <main className="internalPage">
        <Seo title={p('notFoundTitle')} description={p('notFoundText')} noindex />
        <PageHeader
          compact
          crumbs={[{ label: t('meta.titles.waterTanks'), to: '/water-tanks' }, { label: p('notFoundTitle') }]}
          eyebrow={p('eyebrow')}
          title={p('notFoundTitle')}
          lead={p('notFoundText')}
          actions={(
            <LocalizedLink to="/water-tanks" className="button primary">
              <span>{p('backToWaterTanks')}</span>
              <Arrow className="buttonArrow" />
            </LocalizedLink>
          )}
        />
      </main>
    );
  }

  const index = capacityVolumes.indexOf(volume);
  const neighbours = [capacityVolumes[index - 1], capacityVolumes[index + 1]].filter((value) => value !== undefined);
  const title = p('titleTemplate', { volume: num(volume) });
  const path = capacityPath(volume);
  const image = models.find((tank) => tank.image)?.image;

  const quoteFor = (tank) => quoteForModel(tank.familyData, tank);
  const typeLabel = (tank) => `${w(tank.orientation)} · ${tank.layer === 'double' ? w('double') : w('single')}`;
  const capacityQuote = () => openQuote(p('quoteSubject', { volume: num(volume) }));

  return (
    <main className="internalPage wtPage">
      <Seo
        title={title}
        description={p('metaDescription', { volume: num(volume), count: models.length })}
        type="product"
        image={image ? absoluteUrl(image) : undefined}
        breadcrumbs={[
          { name: t('meta.titles.waterTanks'), path: '/water-tanks' },
          { name: title, path },
        ]}
        jsonLd={[{
          '@type': 'ItemList',
          name: title,
          itemListElement: models.map((tank, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: absoluteUrl(`/${lang}${modelPath(tank.familyData, tank)}`),
            name: tank.code,
          })),
        }]}
        noindex={lang !== 'tr'}
      />

      <PageHeader
        crumbs={[{ label: t('meta.titles.waterTanks'), to: '/water-tanks' }, { label: title }]}
        eyebrow={p('eyebrow')}
        title={title}
        lead={p('leadTemplate', { volume: num(volume), count: models.length })}
        actions={(
          <>
            <button type="button" className="button primary quoteButton" onClick={capacityQuote}>
              <span>{t('common.requestQuote')}</span>
              <Arrow className="buttonArrow" />
            </button>
            <LocalizedLink to="/water-tanks" className="button ghost">
              <span>{p('backToWaterTanks')}</span>
              <Arrow className="buttonArrow" />
            </LocalizedLink>
          </>
        )}
        facts={[{ value: models.length, label: p('modelsLabel') }]}
      />

      <section className="cmBlock secPage" aria-labelledby="capacity-models">
        <div className="container">
          <div className="cmSectionHead">
            <p className="eyebrow">{p('modelsEyebrow')}</p>
            <h2 id="capacity-models">{p('modelsTitle')}</h2>
          </div>

          <ul className="wtCards">
            {models.map((tank) => (
              <li key={tank.code} className="wtCard">
                <LocalizedLink to={modelPath(tank.familyData, tank)} className="wtCardMedia">
                  <img src={tank.image} alt={`${tank.code} – ${num(tank.volume)} L`} loading="lazy" decoding="async" />
                  <span className="wtCardType">{typeLabel(tank)}</span>
                </LocalizedLink>

                <div className="wtCardBody">
                  <div className="wtCardTitle">
                    <h3>
                      <LocalizedLink to={modelPath(tank.familyData, tank)}>{tank.code}</LocalizedLink>
                    </h3>
                    <strong>
                      {num(tank.volume)}
                      <small> L</small>
                    </strong>
                  </div>

                  <ul className="wtDims">
                    <li title={t('productTables.columns.diameter')}><span>Ø</span>{tank.diameter}</li>
                    <li title={t('productTables.columns.height')}><MoveVertical aria-hidden="true" />{tank.height}</li>
                    {tank.length && <li title={t('productTables.columns.length')}><MoveHorizontal aria-hidden="true" />{tank.length}</li>}
                    <li className="wtDimsUnit">cm</li>
                  </ul>

                  <ul className="wtUses" aria-label={w('use')}>
                    {tank.uses.map((use) => <li key={use}>{w(`uses.${use}`)}</li>)}
                  </ul>

                  <div className="wtCardActions">
                    <button type="button" className="wtQuote" onClick={() => openQuote(quoteFor(tank))}>
                      {w('quote')}
                      <Arrow />
                    </button>
                    <AddToCartButton product={quoteFor(tank)} compact iconOnly />
                    <CompareButton family={tank.familyData} row={tank} compact iconOnly />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="cmBlock secPage" aria-labelledby="capacity-guide">
        <div className="container">
          <div className="cmSectionHead">
            <p className="eyebrow">{p('guideEyebrow')}</p>
            <h2 id="capacity-guide">{p('guideTitle', { volume: num(volume) })}</h2>
          </div>
          <p className="cmLead">{p('guideText', { volume: num(volume) })}</p>
        </div>
      </section>

      <section className="cmBlock secPage" aria-labelledby="capacity-regions">
        <div className="container">
          <div className="cmSectionHead cmSectionHeadSplit">
            <div>
              <p className="eyebrow">{t('nav.deliveryRegions')}</p>
              <h2 id="capacity-regions">{p('regionsTitle')}</h2>
            </div>
            <p className="cmLead">{p('regionsText')}</p>
          </div>

          <ul className="secOtherList">
            {deliveryRegions.map((region) => {
              const Icon = region.icon;
              return (
                <li key={region.id}>
                  <LocalizedLink to={`/delivery-regions/${region.id}`}>
                    <span className="secIcon" aria-hidden="true"><Icon /></span>
                    <span>
                      <strong>{t(`deliveryRegions.regions.${region.id}.name`)}</strong>
                      <small>{region.provinces.length} {p('provincesLabel')}</small>
                    </span>
                    <Arrow />
                  </LocalizedLink>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {neighbours.length > 0 && (
        <section className="cmBlock secOthers" aria-labelledby="other-capacities">
          <div className="container">
            <div className="cmSectionHead">
              <p className="eyebrow">{p('modelsEyebrow')}</p>
              <h2 id="other-capacities">{p('otherCapacities')}</h2>
            </div>

            <ul className="secOtherList">
              {neighbours.map((other) => (
                <li key={other}>
                  <LocalizedLink to={capacityPath(other)}>
                    <span>
                      <strong>{num(other)} L</strong>
                      <small>{p('capacityLinkLabel')}</small>
                    </span>
                    <Arrow />
                  </LocalizedLink>
                </li>
              ))}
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
              <button type="button" className="button primary quoteButton" onClick={capacityQuote}>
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
