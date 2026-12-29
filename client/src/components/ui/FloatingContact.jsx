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
  the support bubble opens a small choice (new request / track a request)
  instead of navigating straight away.
*/
export default function FloatingContact() {
  const { t } = useTranslation();
  const { openMeeting } = useMeeting();
  const { code: lang } = useLanguage();
  const navigate = useNavigate();
  const [supportOpen, setSupportOpen] = useState(false);
  const supportRef = useRef(null);

  useEffect(() => {
    if (!supportOpen) return undefined;

    const onPointerDown = (event) => {
      if (!supportRef.current?.contains(event.target)) setSupportOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setSupportOpen(false);
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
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
      onClick: () => setSupportOpen((current) => !current),
      ref: supportRef,
      popup: supportOpen && (
        <div className="floatingContactPopover" role="dialog" aria-label={t('floatingContact.supportChoose')}>
          <div className="floatingContactPopoverHead">
            <span>{t('floatingContact.supportChoose')}</span>
            <button type="button" className="floatingContactPopoverHeadClose" onClick={() => setSupportOpen(false)} aria-label={t('floatingContact.supportClose')}>
              <X aria-hidden="true" />
            </button>
          </div>
          <button type="button" className="floatingContactPopoverOption" onClick={() => goToSupport('new')}>
            <span className="floatingContactPopoverIcon" aria-hidden="true"><SquarePen /></span>
            <span>
              <strong>{t('floatingContact.supportNew')}</strong>
              <small>{t('floatingContact.supportNewHint')}</small>
            </span>
          </button>
          <button type="button" className="floatingContactPopoverOption" onClick={() => goToSupport('track')}>
            <span className="floatingContactPopoverIcon" aria-hidden="true"><Search /></span>
            <span>
              <strong>{t('floatingContact.supportTrack')}</strong>
              <small>{t('floatingContact.supportTrackHint')}</small>
            </span>
          </button>
        </div>
      ),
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
              ref={item.ref}
              className={`floatingContactItem floatingContact-${item.key}`}
              style={{ '--bubble-color': item.color, '--bubble-delay': `${index * 90}ms` }}
            >
              {item.onClick ? (
                <button type="button" onClick={item.onClick} aria-label={item.label} aria-haspopup="dialog" aria-expanded={item.popup ? Boolean(supportOpen) : undefined}>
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

              {!item.popup && (
                <span className="floatingContactTooltip" aria-hidden="true">
                  {item.label}
                </span>
              )}

              {item.popup}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
