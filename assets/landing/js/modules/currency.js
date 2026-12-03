// The visitor's starting currency, and the manners of the switcher's popup.
//
// The switcher in layouts/_partials/landing/sections/pricing.html works without this
// module: it is a <details> of radios, and CSS shows the prices of whichever
// is checked. This does two things on top. It checks a better radio than the
// default on load: the currency the visitor picked last time, or else the one
// their time zone points to. The zones come from data/landing/currencies.yaml. And it
// makes the popup behave like a menu, which a <details> does not by itself:
// see initCurrency.
//
// The time zone is the only signal used. The browser's language is a poor one
// (en-US is the default far outside the United States), and anything more
// accurate would need a request to a server.

import { currencies } from '@params';

const STORAGE_KEY = 'currency';

// How long a pause ends a run of typed letters.
const TYPEAHEAD_MS = 700;

const known = (id) => currencies.some((currency) => currency.id === id);

// Storage can be unavailable or blocked; the choice is then simply not kept.
function saved() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function save(id) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Nothing to do.
  }
}

// A zone entry is an exact IANA name, or a prefix when it ends in "/".
const covers = (entry, zone) => (entry.endsWith('/') ? zone.startsWith(entry) : zone === entry);

function guess() {
  let zone;
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return null;
  }
  if (!zone) return null;
  const match = currencies.find((currency) => (currency.zones || []).some((entry) => covers(entry, zone)));
  return match ? match.id : null;
}

export function initCurrency() {
  const switcher = document.getElementById('currency');
  if (!switcher) return;

  const button = switcher.querySelector('summary');
  const list = switcher.querySelector('.currency__list');
  const options = Array.from(switcher.querySelectorAll('input[name="currency"]'));
  const checked = () => options.find((option) => option.checked) || options[0];

  // data-currency on <html> is what the stylesheet follows in a browser
  // without :has().
  const show = (id) => {
    options.forEach((option) => {
      option.checked = option.value === id;
    });
    document.documentElement.dataset.currency = id;
  };

  const choose = (id) => {
    show(id);
    save(id);
  };

  const close = () => {
    switcher.open = false;
    button.focus();
  };

  // Puts the keyboard on the checked row and that row in the middle of the
  // list. The list is scrolled by hand so that the page is not.
  const reveal = () => {
    const option = checked();
    const row = option.closest('label');
    option.focus({ preventScroll: true });
    list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
  };

  const stored = saved();
  // With nothing saved and no match, keep what is checked: the default, or
  // the radio a browser restored on reload.
  show(known(stored) ? stored : guess() || checked().value);

  switcher.addEventListener('toggle', () => {
    if (switcher.open) reveal();
  });

  // The arrow keys move the checked radio, and so the currency, as they go.
  switcher.addEventListener('change', (event) => choose(event.target.value));

  // A click on a row chooses it and closes the popup. The browser passes the
  // click on to the row's radio, and that second click is skipped here, as is
  // the one the arrow keys make on a radio: neither should close anything.
  list.addEventListener('click', (event) => {
    if (options.includes(event.target)) return;
    const row = event.target.closest('label');
    if (!row) return;
    choose(row.control.value);
    close();
  });

  document.addEventListener('click', (event) => {
    if (!switcher.contains(event.target)) switcher.open = false;
  });

  // Tabbing out of the popup.
  switcher.addEventListener('focusout', (event) => {
    if (event.relatedTarget && !switcher.contains(event.relatedTarget)) switcher.open = false;
  });

  // Typing a currency's code jumps to it, open or closed.
  let typed = '';
  let pause;

  switcher.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (switcher.open) close();
      return;
    }
    if (event.key === 'Enter' && options.includes(event.target)) {
      event.preventDefault();
      close();
      return;
    }
    if (event.key.length !== 1 || event.key === ' ' || event.ctrlKey || event.metaKey || event.altKey) return;

    const key = event.key.toLowerCase();
    const starts = (letters) => currencies.find((currency) => currency.code.toLowerCase().startsWith(letters));
    clearTimeout(pause);
    pause = setTimeout(() => {
      typed = '';
    }, TYPEAHEAD_MS);
    // A letter that continues nothing starts a new run.
    typed = starts(typed + key) ? typed + key : key;
    const match = starts(typed);
    if (!match) return;
    choose(match.id);
    if (switcher.open) reveal();
  });

  // Space closes on the way up: by then the radio has had its click, and the
  // button, which takes the focus, does not get one to open the popup again.
  switcher.addEventListener('keyup', (event) => {
    if (event.key === ' ' && options.includes(event.target)) close();
  });
}
