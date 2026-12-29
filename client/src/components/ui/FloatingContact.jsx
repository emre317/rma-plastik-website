import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, LifeBuoy, Mail, Phone, Search, SquarePen, X } from 'lucide-react';

import { WhatsappIcon } from '../icons/SocialIcons';
import { useMeeting } from '../meeting/MeetingContext';
import useLanguage from '../../hooks/useLanguage';
import company from '../../data/company';

/*
  Floating quick-contact bubbles (support, meeting request, WhatsApp, call,
  email) fixed to the side of the screen: solid, high-contrast bubbles (brand
  red, WhatsApp green, phone blue, e-mail black) with a white ring; a tooltip
  slides out on hover. The meeting bubble opens the meeting request dialog;
  the support bubble opens a centered choice dialog (new request / track a
  request), the same way the meeting dialog opens, instead of navigating
  straight away.
*/
export default function FloatingContact() {
  const { t } = useTranslation();
  const { openMeeting } = useMeeting();
  const { code: lang } = useLanguage();
  const navigate = useNavigate();
  const [supportOpen, setSupportOpen] = useState(false);
  const closeRef = useRef(null);

  // Scroll lock, Escape and starting focus, the same as the meeting dialog
  useEffect(() => {
    if (!supportOpen) return undefined;

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = setTimeout(() => closeRef.current?.focus(), 60);

    const onKeyDown = (event) => {
      if (event.key === 'Escape') setSupportOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus?.();
    };
  }, [supportOpen]);

  const goToSupport = (mode) => {
    setSupportOpen(false);
    navigate(`/${lang}/support${mode === 'track' ? '?mode=track' : ''}`);
  };

  const items = [
    {
      key: 'support',
      label: t('floatingContact.support'),
      icon: LifeBuoy,
      color: '#6d4fe0',
      onClick: () => setSupportOpen(true),
      modal: true,
    },
    {
      key: 'meeting',
      label: t('floatingContact.meeting'),
      icon: CalendarDays,
      color: 'var(--rma-red)',
      onClick: () => openMeeting(),
    },
    company.whatsapp && {
      key: 'whatsapp',
      href: `https://wa.me/${company.whatsapp}?text=${encodeURIComponent(t('floatingContact.whatsappMessage'))}`,
      label: t('floatingContact.whatsapp'),
      icon: WhatsappIcon,
      color: '#25d366',
      external: true,
    },
    {
      key: 'phone',
      href: company.phone.href,
      label: t('floatingContact.phone'),
      icon: Phone,
      color: 'var(--rma-blue)',
    },
    {
      key: 'email',
      href: `mailto:${company.email}`,
      label: t('floatingContact.email'),
      icon: Mail,
      color: 'var(--ink-900)',
    },
  ].filter(Boolean);

  return (
    <>
      <nav className="floatingContact" data-track-area="floating_bubbles" aria-label={t('floatingContact.label')}>
        <ul>
          {items.map((item, index) => {
            const inner = (
              <>
                <span className="floatingContactFill" aria-hidden="true" />
                <item.icon className="floatingContactIcon" aria-hidden="true" />
              </>
            );

            return (
              <li
                key={item.key}
                className={`floatingContactItem floatingContact-${item.key}`}
                style={{ '--bubble-color': item.color, '--bubble-delay': `${index * 90}ms` }}
              >
                {item.onClick ? (
                  <button
                    type="button"
                    onClick={item.onClick}
                    aria-label={item.label}
                    {...(item.modal ? { 'aria-haspopup': 'dialog', 'aria-expanded': supportOpen } : {})}
                  >
                    {inner}
                  </button>
                ) : (
                  <a
                    href={item.href}
                    aria-label={item.label}
                    {...(item.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  >
                    {inner}
                  </a>
                )}

                <span className="floatingContactTooltip" aria-hidden="true">
                  {item.label}
                </span>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className={`spChoiceModal ${supportOpen ? 'open' : ''}`} aria-hidden={!supportOpen} inert={!supportOpen}>
        <div className="spChoiceBackdrop" onClick={() => setSupportOpen(false)} />
        <div className="spChoiceDialog" role="dialog" aria-modal="true" aria-labelledby="support-choice-title">
          <button type="button" ref={closeRef} className="spChoiceClose" onClick={() => setSupportOpen(false)} aria-label={t('floatingContact.supportClose')}>
            <X aria-hidden="true" />
          </button>

          <span className="spChoiceIcon" aria-hidden="true"><LifeBuoy /></span>
          <h2 id="support-choice-title">{t('floatingContact.supportChoose')}</h2>

          <button type="button" className="spChoiceOption" onClick={() => goToSupport('new')}>
            <span className="spChoiceOptionIcon" aria-hidden="true"><SquarePen /></span>
            <span>
              <strong>{t('floatingContact.supportNew')}</strong>
              <small>{t('floatingContact.supportNewHint')}</small>
            </span>
          </button>
          <button type="button" className="spChoiceOption" onClick={() => goToSupport('track')}>
            <span className="spChoiceOptionIcon" aria-hidden="true"><Search /></span>
            <span>
              <strong>{t('floatingContact.supportTrack')}</strong>
              <small>{t('floatingContact.supportTrackHint')}</small>
            </span>
          </button>
        </div>
      </div>
    </>
  );
}
