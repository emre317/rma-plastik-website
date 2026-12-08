import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

import useLanguage from './useLanguage';
import { localizePath } from '../i18n/languages';

/*
  Makes a whole table row open a page, while the row keeps a real link (the
  product code) for keyboards, screen readers and search engines.
    <tr {...rowLink('/products/…')}>
  A click on a button or link inside the row does its own job; selecting text
  does not navigate; Ctrl/⌘/Shift-click and the middle button open a new tab.
*/
export default function useRowLink() {
  const navigate = useNavigate();
  const { code } = useLanguage();

  return useCallback((path) => {
    const url = localizePath(path, code);
    const ownTarget = (event) => event.defaultPrevented || event.target.closest('a, button, input, select, textarea, label, [role="button"]');

    return {
      className: 'ptRowLink',
      onClick: (event) => {
        if (event.button !== 0 || ownTarget(event)) return;
        if (window.getSelection?.().toString()) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey) {
          window.open(url, '_blank', 'noopener');
          return;
        }
        navigate(url);
      },
      onAuxClick: (event) => {
        if (event.button !== 1 || ownTarget(event)) return;
        window.open(url, '_blank', 'noopener');
      },
    };
  }, [navigate, code]);
}
