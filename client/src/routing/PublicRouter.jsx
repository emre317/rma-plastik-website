import { startTransition, useLayoutEffect, useRef, useState } from 'react';
import { Router, UNSAFE_createBrowserHistory as createBrowserHistory, createPath, parsePath } from 'react-router-dom';

import { toCanonicalLocation, toCanonicalPath, toPublicLocation, toPublicPath } from '../i18n/publicPaths';

/*
  Routers of the site. Inside the app every address keeps its English words
  (routes, links, useLocation: /tr/contact); the address bar, link hrefs and
  history entries get the page language's words (/tr/iletisim), see
  i18n/routeSlugs.js. The translation happens here only, so pages, links
  and navigate() work with the same paths as before.
*/

// A path given in either form (a link written as /tr/iletisim in a blog post, too) gets the public one
const publicTo = (to) =>
  typeof to === 'string'
    ? toPublicPath(toCanonicalPath(to))
    : toPublicLocation(toCanonicalLocation({ pathname: '', search: '', hash: '', ...to }));

const publicHref = (to) => (typeof to === 'string' ? publicTo(to) : createPath(publicTo(to)));

function createPublicHistory() {
  // An old or other-language address (/tr/contact, /en/iletisim) gets its
  // proper form in the address bar before the first render
  const { pathname, search, hash } = window.location;
  const current = `${pathname}${search}${hash}`;
  const proper = toPublicPath(toCanonicalPath(current));
  if (proper !== current) window.history.replaceState(window.history.state, '', proper);

  const history = createBrowserHistory({ v5Compat: true });

  return {
    get action() {
      return history.action;
    },
    get location() {
      return toCanonicalLocation(history.location);
    },
    listen: (listener) =>
      history.listen(({ action, location, delta }) => listener({ action, location: toCanonicalLocation(location), delta })),
    createHref: publicHref,
    createURL: (to) => history.createURL(publicHref(to)),
    // Used for route matching: stays in the app's own words
    encodeLocation: (to) => history.encodeLocation(to),
    push: (to, state) => history.push(publicTo(to), state),
    replace: (to, state) => history.replace(publicTo(to), state),
    go: (delta) => history.go(delta),
  };
}

export function PublicBrowserRouter({ children }) {
  const historyRef = useRef(null);
  if (!historyRef.current) historyRef.current = createPublicHistory();
  const history = historyRef.current;

  const [state, setState] = useState({ action: history.action, location: history.location });

  useLayoutEffect(() => history.listen((next) => startTransition(() => setState(next))), [history]);

  return (
    <Router location={state.location} navigationType={state.action} navigator={history}>
      {children}
    </Router>
  );
}

const serverOnly = (name) => () => {
  throw new Error(`navigator.${name}() cannot be used while prerendering`);
};

const staticNavigator = {
  createHref: publicHref,
  encodeLocation(to) {
    const path = typeof to === 'string' ? parsePath(to) : to;
    return { pathname: path.pathname || '', search: path.search || '', hash: path.hash || '' };
  },
  push: serverOnly('push'),
  replace: serverOnly('replace'),
  go: serverOnly('go'),
  back: serverOnly('back'),
  forward: serverOnly('forward'),
};

/* Prerendering: `location` in either form (/tr/contact or /tr/iletisim) */
export function PublicStaticRouter({ location, children }) {
  const path = parsePath(toCanonicalPath(location));

  return (
    <Router
      location={{ pathname: path.pathname || '/', search: path.search || '', hash: path.hash || '', state: null, key: 'default' }}
      navigationType="POP"
      navigator={staticNavigator}
      static
    >
      {children}
    </Router>
  );
}
