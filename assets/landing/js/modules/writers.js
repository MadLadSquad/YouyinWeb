// The characters that write themselves.
//
// layouts/_partials/landing/glyph.html draws every character as a static SVG at
// build time. This swaps each one marked with data-writer for a live
// hanzi-writer (the global `HanziWriter`, concatenated ahead of this bundle
// by layouts/_partials/landing/shell.html) and animates it:
//
//   loop  writes each of its data-keys in turn while it is on screen, and
//         tells a caption beside it ([data-caption]) which one it is on
//   view  lazily instantiates when approaching the viewport (or hovered), writes
//         its character once on entry, and again on pointerenter ([data-replay])
//   quiz  left to assets/landing/js/modules/practice.js, which uses createWriter
//
// A visitor who asked for reduced motion keeps the static drawings: nothing
// here runs for them except the practice demo, which only moves when they
// draw.
//
// The stroke data of every character marked with data-writer reaches the
// bundle at build time as `@params` (layouts/_partials/landing/shell.html), so
// a writer never fetches anything.

import { characters } from '@params';

// The writer's settings in the app (YouyinWeb's
// assets/scripts/components/writer.js).
const STROKE_ANIMATION_SPEED = 1.25;
const DELAY_BETWEEN_STROKES = 50;

// How long a looping writer shows a finished character before the next.
const LOOP_PAUSE_MS = 1600;

// The static drawing puts a 1024-unit character in a 1064-unit box, so the
// live writer's padding is the same share of its size.
const padding = (size) => (size * 20) / 1064;

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function characterInfo(key) {
  return characters[key];
}

// hanzi-writer's loader: synchronous, from the bundled data. A key with no
// data (which the build does not let happen) reports an error rather than
// leaving the writer waiting.
function loadCharacter(key, _onLoad, onError) {
  const entry = characters[key];
  if (!entry) {
    if (onError) onError(new Error(`No stroke data for "${key}"`));
    return undefined;
  }
  return { strokes: entry.strokes, medians: entry.medians, radStrokes: entry.radStrokes };
}

// The writer's colours, from the tokens in assets/landing/css/00-tokens.css.
// Read once instead of calling getComputedStyle per writer.
let cachedPalette = null;
function palette() {
  if (cachedPalette) return cachedPalette;
  const style = getComputedStyle(document.documentElement);
  const read = (name) => style.getPropertyValue(name).trim();
  cachedPalette = {
    strokeColor: read('--writer-stroke'),
    outlineColor: read('--writer-outline'),
    radicalColor: read('--writer-radical'),
    highlightColor: read('--accent'),
    drawingColor: read('--ink'),
  };
  return cachedPalette;
}

// One shared ResizeObserver for every live writer on the page.
const resizeRegistry = new WeakMap();
let sharedResizeObserver = null;
function observeWriterResize(live, writer, initialSize) {
  if (!('ResizeObserver' in window)) return;
  if (!sharedResizeObserver) {
    sharedResizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const record = resizeRegistry.get(entry.target);
        if (!record) continue;
        const next = Math.floor(entry.contentRect.width);
        if (next && next !== record.size) {
          record.size = next;
          record.writer.updateDimensions({ width: next, height: next, padding: padding(next) });
        }
      }
    });
  }
  resizeRegistry.set(live, { writer, size: initialSize });
  sharedResizeObserver.observe(live);
}

// Puts a live writer in a .writer element, over its static drawing, sized to
// it and kept that size as the layout changes.
export function createWriter(element, key, overrides = {}) {
  let live = element.querySelector('.writer__live');
  if (!live) {
    live = document.createElement('div');
    live.className = 'writer__live';
    element.append(live);
  }
  const size = Math.floor(live.clientWidth || element.clientWidth);
  const writer = HanziWriter.create(live, key, {
    width: size,
    height: size,
    padding: padding(size),
    showOutline: true,
    strokeAnimationSpeed: STROKE_ANIMATION_SPEED,
    delayBetweenStrokes: DELAY_BETWEEN_STROKES,
    charDataLoader: loadCharacter,
    onLoadCharDataError: () => {},
    ...palette(),
    ...(element.hasAttribute('data-plain') ? { radicalColor: null } : {}),
    ...overrides,
  });
  element.classList.add('is-live');
  observeWriterResize(live, writer, size);
  return writer;
}

function caption(element, key) {
  const host = element.parentElement.querySelector('[data-caption]');
  const info = characters[key];
  if (!host || !info) return;
  host.classList.add('is-changing');
  setTimeout(() => {
    host.querySelector('[data-caption-char]').textContent = info.char;
    host.querySelector('[data-caption-reading]').textContent = info.reading;
    host.querySelector('[data-caption-meaning]').textContent = info.meaning.join(' · ');
    host.classList.remove('is-changing');
  }, 250);
}

function initLoop(element, visibilityCallbacks) {
  const keys = element.dataset.keys.split(' ');
  const writer = createWriter(element, keys[0]);
  let index = 0;
  let visible = false;
  let running = false;

  const run = async () => {
    running = true;
    while (visible) {
      await writer.animateCharacter();
      await wait(LOOP_PAUSE_MS);
      if (!visible) break;
      index = (index + 1) % keys.length;
      caption(element, keys[index]);
      await writer.hideCharacter({ duration: 250 });
      await writer.setCharacter(keys[index]);
    }
    running = false;
  };

  visibilityCallbacks.set(element, (onScreen) => {
    visible = onScreen;
    if (visible && !running) run();
  });
}

function initView(element, hydrateCallbacks, playCallbacks) {
  let writer = null;
  let busy = false;
  let seen = false;

  const ensureWriter = () => {
    if (!writer) writer = createWriter(element, element.dataset.keys);
    return writer;
  };

  const play = async () => {
    const w = ensureWriter();
    if (busy) return;
    busy = true;
    await w.animateCharacter();
    busy = false;
  };

  hydrateCallbacks.set(element, () => {
    ensureWriter();
  });

  playCallbacks.set(element, () => {
    if (seen) return;
    seen = true;
    play();
  });

  (element.closest('[data-replay]') || element).addEventListener('pointerenter', play);
}

// Pause continuous decorative CSS animations (mission marquee, floating hero chips) when offscreen
// to conserve GPU/compositor frames and battery.
function initOffscreenPausing() {
  if (!('IntersectionObserver' in window)) return;
  const targets = [
    { observe: document.querySelector('.hero'), toggle: document.querySelector('.hero') },
    { observe: document.querySelector('.mission'), toggle: document.querySelector('.mission__track') },
  ].filter((item) => item.observe && item.toggle);

  if (targets.length === 0) return;
  const byObserved = new Map(targets.map((item) => [item.observe, item.toggle]));
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const target = byObserved.get(entry.target);
      if (target) target.classList.toggle('is-offscreen', !entry.isIntersecting);
    }
  }, { rootMargin: '100px 0px' });

  for (const item of targets) observer.observe(item.observe);
}

export function initWriters() {
  if (reducedMotion()) return;
  initOffscreenPausing();
  if (typeof HanziWriter === 'undefined') return;

  const loopCallbacks = new Map();
  const hydrateCallbacks = new Map();
  const playCallbacks = new Map();

  document.querySelectorAll('[data-writer="loop"]').forEach((el) => initLoop(el, loopCallbacks));
  document.querySelectorAll('[data-writer="view"]').forEach((el) => initView(el, hydrateCallbacks, playCallbacks));

  if (loopCallbacks.size > 0) {
    const loopObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const cb = loopCallbacks.get(entry.target);
        if (cb) cb(entry.isIntersecting);
      }
    }, { threshold: 0.35 });
    for (const el of loopCallbacks.keys()) loopObserver.observe(el);
  }

  // Hydrate offscreen writers shortly before they enter the viewport (shared observer, zero boot thrash)
  if (hydrateCallbacks.size > 0) {
    const hydrateObserver = new IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        const cb = hydrateCallbacks.get(entry.target);
        hydrateCallbacks.delete(entry.target);
        if (cb) cb();
      }
    }, { rootMargin: '200px 0px' });
    for (const el of hydrateCallbacks.keys()) hydrateObserver.observe(el);
  }

  // Trigger first stroke animation once a view writer is substantially visible
  if (playCallbacks.size > 0) {
    const playObserver = new IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        const cb = playCallbacks.get(entry.target);
        playCallbacks.delete(entry.target);
        if (cb) cb();
      }
    }, { threshold: 0.6 });
    for (const el of playCallbacks.keys()) playObserver.observe(el);
  }
}
