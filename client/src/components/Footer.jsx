import { useTranslation } from 'react-i18next';
import { LifeBuoy, Mail, MapPin, Phone, Send } from 'lucide-react';

import { LocalizedLink } from './i18n/LocalizedLink';
import LanguageSwitcher from './i18n/LanguageSwitcher';
import BrandLogo from './BrandLogo';
import {
  InstagramIcon,
  LinkedinIcon,
  YoutubeIcon,
} from './icons/SocialIcons';
import company from '../data/company';
import portfolio from '../data/productPortfolio';
import cities from '../data/cities';
import useLanguage from '../hooks/useLanguage';
import { CATALOG_PDF } from './ui/CatalogLink';
import { useQuote } from './quote/QuoteContext';
import { openConsentSettings } from '../analytics/consent';

/*
  Layout follows the "footer-4" block: brand column (logo, text, social
  buttons) + four link columns, a separator, then copyright and the
  language switcher.
*/

const linkColumns = [
  {
    group: 'company',
    links: [
      { key: 'about', path: '/company' },
      { key: 'facilities', path: '/company#machinery' },
      { key: 'certificates', path: '/certificates' },
      { key: 'industries', path: '/industries', label: 'nav.industries' },
      { key: 'cities', path: '/cities', label: 'nav.cities' },
      { key: 'customMolding', path: '/custom-molding' },
      { key: 'customProject', path: '/custom-molding/project', label: 'project.footerLink' },
      { key: 'blog', path: '/blog' },
      { key: 'videos', path: '/videos' },
    ],
  },
  {
    group: 'products',
    links: [
      { key: 'waterTanks', path: '/water-tanks' },
      ...portfolio
        .filter((item) => ['silo', 'treatment', 'food', 'textile', 'fuel', 'barriers'].includes(item.id))
        .map((item) => ({ key: item.id, path: item.link, label: `productExplorer.items.${item.id}.label` })),
      { key: 'productTables', path: '/product-tables' },
      { key: 'tankFinder', path: '/tank-finder' },
      { key: 'catalog', href: CATALOG_PDF, label: 'common.catalog' },
    ],
  },
];

export default function Footer() {
  const { t } = useTranslation();
  const { openQuote } = useQuote();
  const { code: lang } = useLanguage();

  // Admin picks which cities show here (Şehirler panelinde "Footer'da Göster")
  const footerCities = cities.filter((city) => city.footerFeatured);

  const socials = [
    {
      key: 'linkedin',
      href: company.social.linkedin,
      label: t('footer.social.linkedin'),
      icon: LinkedinIcon,
      external: true,
    },
    {
      key: 'instagram',
      href: company.social.instagram,
      label: t('footer.social.instagram'),
      icon: InstagramIcon,
      external: true,
    },
    {
      key: 'youtube',
      href: company.social.youtube,
      label: t('footer.social.youtube'),
      icon: YoutubeIcon,
      external: true,
    },
    {
      key: 'email',
      href: `mailto:${company.email}`,
      label: t('footer.social.email'),
      icon: Mail,
    },
  ];

  return (
    <footer className="siteFooter" data-track-area="footer">
      <div className="container">

        <div className={`footerGrid${footerCities.length > 0 ? ' footerGridWithLocations' : ''}`}>

          <div className="footerBrand">

            <LocalizedLink
              to="/"
              className="footerLogo"
              aria-label={t('nav.homeLink')}
            >
              <BrandLogo variant="light" alt="" />
            </LocalizedLink>

            <p>
              {t('footer.description')}
            </p>

            <div className="footerSocials">
              {socials.map((social) => (
                <a
                  key={social.key}
                  href={social.href}
                  className="footerIconButton"
                  aria-label={social.label}
                  title={social.label}
                  {...(social.external
                    ? { target: '_blank', rel: 'noreferrer' }
                    : {})}
                >
                  <social.icon className="footerIcon" />
                </a>
              ))}
            </div>

          </div>

          {linkColumns.map((column) => (
            <nav
              key={column.group}
              className="footerColumn"
              aria-label={t(`footer.groups.${column.group}`)}
            >
              <h3>
                {t(`footer.groups.${column.group}`)}
              </h3>

              <ul>
                {column.links.map((link) => (
                  <li key={link.key}>
                    {link.href ? (
                      <a href={link.href} download>
                        {t(link.label)} (PDF)
                      </a>
                    ) : (
                      <LocalizedLink to={link.path}>
                        {t(link.label || `footer.links.${link.key}`)}
                      </LocalizedLink>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          {footerCities.length > 0 && (
            <nav className="footerColumn" aria-label={t('footer.groups.locations')}>
              <h3>
                <LocalizedLink to="/cities">
                  {t('footer.groups.locations')}
                </LocalizedLink>
              </h3>

              <ul>
                {footerCities.map((city) => {
                  const title = city.i18n?.[lang]?.title || city.i18n?.tr?.title || city.slug;
                  return (
                    <li key={city.slug}>
                      <LocalizedLink to={`/cities/${city.slug}`}>
                        {title} {t('footer.citySuffix')}
                      </LocalizedLink>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}

          <div className="footerColumn footerContact">
            <h3>
              {t('footer.groups.contact')}
            </h3>

            <ul>
              <li className="footerContactItem">
                <Phone className="footerIcon" aria-hidden="true" />
                <a href={company.phone.href} dir="ltr">
                  {company.phone.display}
                </a>
              </li>

              <li className="footerContactItem">
                <Mail className="footerIcon" aria-hidden="true" />
                <a href={`mailto:${company.email}`} dir="ltr">
                  {company.email}
                </a>
              </li>

              <li className="footerAddress">
                <MapPin className="footerIcon" aria-hidden="true" />
                <a href={company.maps.open} target="_blank" rel="noreferrer">
                  {company.address.street}
                  <br />
                  {company.address.district}, {company.address.country}
                </a>
              </li>

              <li className="footerActions">
                <button
                  type="button"
                  className="footerQuoteLink"
                  onClick={() => openQuote()}
                >
                  <Send className="footerQuoteLinkIcon" aria-hidden="true" />
                  {t('footer.links.requestQuote')}
                </button>

                <LocalizedLink to="/support" className="footerQuoteLink footerQuoteLinkGhost">
                  <LifeBuoy className="footerQuoteLinkIcon" aria-hidden="true" />
                  {t('footer.links.support')}
                </LocalizedLink>
              </li>
            </ul>
          </div>

        </div>

        <hr className="footerSeparator" />

        <div className="footerBottom">

          {/* The year can differ from the prerendered page around New Year */}
          <p suppressHydrationWarning>
            © {new Date().getFullYear()} RMA Plastik. {t('footer.rights')}
          </p>

          {/* KVKK: notice, cookie policy and the cookie settings */}
          <nav className="footerLegal" aria-label={t('legal.footerLabel')}>
            <LocalizedLink to="/kvkk" className="footerCookieLink">{t('legal.noticeLink')}</LocalizedLink>
            <LocalizedLink to="/cerez-politikasi" className="footerCookieLink">{t('legal.cookieLink')}</LocalizedLink>
            <button
              type="button"
              className="footerCookieLink"
              onClick={openConsentSettings}
            >
              {t('cookies.settings')}
            </button>
          </nav>

          <LanguageSwitcher placement="top" className="footerLanguage" />

        </div>

      </div>
    </footer>
  );
}
