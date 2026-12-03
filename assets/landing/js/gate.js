// The landing page's gate, loaded render-blocking in <head> on every landing
// page (layouts/_partials/landing/head.html).
//
// The landing page is for first-time visitors. A visitor has been through it
// once they have clicked any button into the app (the links marked
// `data-start`), or once they have accepted the app's privacy notice: that
// covers everyone who used the app before the landing page moved to "/",
// and every installed copy of the app. Such a visitor who opens "/" is sent
// straight into the app, in their stored language, before the page paints.
//
// "/?home" always shows the landing page, for links that mean to show it to
// a returning visitor. Without JavaScript, or with storage blocked, the
// landing page is always shown, as it is to crawlers.
//
// Shares localStorage with the app (same origin). The keys are documented in
// the app's privacy policy, section 6.

import { locales } from '@params';

const DONE_KEY = 'landingDone';
// The app's own keys: assets/scripts/components/privacy-consent.js and
// assets/scripts/components/language-selector.js.
const CONSENT_KEY = 'privacyAccepted';
const LANGUAGE_KEY = 'language';

function storage() {
  try {
    return window.localStorage;
  } catch (e) {
    return null;
  }
}

// Remember the click before the browser follows the link. `auxclick` covers a
// middle click, which opens the app in a new tab but is a choice all the same.
function remember(event) {
  const link = event.target instanceof Element && event.target.closest('a[data-start]');
  if (!link) return;
  const s = storage();
  if (!s) return;
  try {
    s.setItem(DONE_KEY, '1');
  } catch (e) {
    // Storage full or refused: the landing page simply shows again next time.
  }
}
document.addEventListener('click', remember, true);
document.addEventListener('auxclick', remember, true);

(function redirect() {
  if (location.pathname !== '/' && location.pathname !== '/index.html') return;
  if (new URLSearchParams(location.search).has('home')) return;
  const s = storage();
  if (!s) return;
  try {
    if (s.getItem(DONE_KEY) === null && s.getItem(CONSENT_KEY) === null) return;
    const stored = s.getItem(LANGUAGE_KEY);
    const language = locales.indexOf(stored) !== -1 ? stored : locales[0];
    location.replace('/' + language + '/' + location.hash);
  } catch (e) {
    // Storage refused on read: show the landing page.
  }
})();
