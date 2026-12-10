import { useTranslation } from 'react-i18next';

import { LocalizedLink } from '../components/i18n/LocalizedLink';
import Arrow from '../components/i18n/Arrow';
import { serviceIcons } from '../data/customMolding';
import projects, { projectText } from '../data/projects';
import useLanguage from '../hooks/useLanguage';
import SectionDeco from '../components/ui/SectionDeco';

/*
  Home: custom molding teaser – intro with key figures on one side,
  the reference projects and the service list on the other.
*/
export default function CustomMoldingSection() {
  const { t } = useTranslation();
  const { code: lang } = useLanguage();

  const figures = t('customMolding.figures', { returnObjects: true });
  const services = t('pages.customMolding.services', { returnObjects: true });

  return (
    <section className="cmHome" id="custom-molding">
      <SectionDeco tone="light" ring="end" />
      <div className="container">
        <div className="cmHomeGrid">

          <div className="cmHomeIntro">
            <span className="sectionIndex">{t('customMolding.index')}</span>
            <p className="eyebrow">{t('customMolding.eyebrow')}</p>

            <h2>
              {t('customMolding.title')}
              <span>{t('customMolding.titleAccent')}</span>
            </h2>

            <p className="cmHomeText">{t('customMolding.text')}</p>

            <dl className="cmFigures">
              {Array.isArray(figures) &&
                figures.map((figure) => (
                  <div key={figure.label}>
                    <dt>{figure.value}</dt>
                    <dd>{figure.label}</dd>
                  </div>
                ))}
            </dl>

            <div className="cmHomeActions">
              <LocalizedLink to="/custom-molding" className="button primary">
                <span>{t('customMolding.link')}</span>
                <Arrow className="buttonArrow" />
              </LocalizedLink>
              <LocalizedLink to="/custom-molding/project" className="button ghost">
                <span>{t('project.cta.button')}</span>
              </LocalizedLink>
            </div>
          </div>

          <div className="cmHomeVisual">
            <p className="cmLabel">{t('customMolding.referencesLabel')}</p>

            <ul className="cmHomeProjects">
              {projects.slice(0, 4).map((project, index) => (
                <li key={`${projectText(project, 'client', 'tr')}-${index}`} className="cmHomeProject" style={{ '--i': index }}>
                  <span className="cmDisc">
                    {project.image && <img src={project.image} alt={projectText(project, 'title', lang)} loading="lazy" decoding="async" width="400" height="400" />}
                  </span>
                  <span className="cmHomeProjectText">
                    <strong>{projectText(project, 'client', lang)}</strong>
                    <span>{projectText(project, 'title', lang)}</span>
                  </span>
                </li>
              ))}
            </ul>

            <ul className="cmServiceChips">
              {Array.isArray(services) &&
                services.map((service, index) => {
                  const Icon = serviceIcons[index % serviceIcons.length];

                  return (
                    <li key={service}>
                      <Icon aria-hidden="true" />
                      {service}
                    </li>
                  );
                })}
            </ul>
          </div>

        </div>
      </div>
    </section>
  );
}
