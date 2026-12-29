import React from 'react';
import ReactDOM from 'react-dom/client';

// Self-hosted fonts: no third-party requests, unicode-range subsets load on demand
// Corporate design system: Manrope (headings, capacities, dimensions,
// product codes), Source Sans 3 (text)
import '@fontsource-variable/manrope';
import '@fontsource-variable/source-sans-3';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';

import i18n, { initialLanguage, loadLanguage } from './i18n';
import App from './App';
import { PublicBrowserRouter } from './routing/PublicRouter';
import './styles/global.css';
import './styles/meetings.css';
import './styles/certificates.css';
import './styles/support.css';

const root = document.getElementById('root');

const app = (
  <React.StrictMode>
    <PublicBrowserRouter>
      <App />
    </PublicBrowserRouter>
  </React.StrictMode>
);

// Prerendered pages are hydrated (the HTML is reused, not drawn again);
// the app shell ("/", admin, unknown URLs) is rendered from scratch
// The page's language texts must be there before the first render (same text as the HTML)
loadLanguage(initialLanguage)
  // Re-applies the language now that its texts exist (resolvedLanguage, used for links)
  .then(() => i18n.changeLanguage(initialLanguage))
  .catch(() => {})
  .then(() => {
    if (root.hasChildNodes()) {
      ReactDOM.hydrateRoot(root, app);
    } else {
      ReactDOM.createRoot(root).render(app);
    }
  });