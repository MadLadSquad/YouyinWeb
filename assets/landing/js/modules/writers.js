// The characters that write themselves.
//
// layouts/_partials/landing/glyph.html draws every character as a static SVG at
// build time. This swaps each one marked with data-writer for a live
// hanzi-writer (the global `HanziWriter`, concatenated ahead of this bundle
// by layouts/_partials/landing/shell.html) and animates it:
//
//   loop  writes each of its data-keys in turn while it is on screen, and
//         tells a caption beside it ([data-caption]) which one it is on
//   view  writes its character once when it scrolls into view, and again
//         when the pointer comes over it or its card ([data-replay])
//   quiz  left to assets/landing/js/modules/practice.js, which uses createWriter
//
// A visitor who asked for reduced motion keeps the static drawings: nothing
// here runs for them except the practice demo, which only moves when they
// draw.
//
// The stroke data of every character in data/landing/characters.yaml reaches the
// bundle at build time as `@params`, so a writer never fetches anything.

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
function palette() {
  const style = getComputedStyle(document.documentElement);
  const read = (name) => style.getPropertyValue(name).trim();
  return {
    strokeColor: read('--writer-stroke'),
    outlineColor: read('--writer-outline'),
    radicalColor: read('--writer-radical'),
    highlightColor: read('--accent'),
    drawingColor: read('--ink'),
  };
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
  let size = Math.floor(live.clientWidth);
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

  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      const next = Math.floor(live.clientWidth);
      if (next && next !== size) {
        size = next;
        writer.updateDimensions({ width: size, height: size, padding: padding(size) });
      }
    }).observe(live);
  }
  return writer;
}

// Calls back with true when the element comes on screen and false when it
// leaves.
function watch(element, callback, threshold = 0.35) {
  new IntersectionObserver(([entry]) => callback(entry.isIntersecting), { threshold }).observe(element);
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

function initLoop(element) {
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

  watch(element, (onScreen) => {
    visible = onScreen;
    if (visible && !running) run();
  });
}

function initView(element) {
  const writer = createWriter(element, element.dataset.keys);
  let busy = false;
  let seen = false;

  const play = async () => {
    if (busy) return;
    busy = true;
    await writer.animateCharacter();
    busy = false;
  };

  watch(element, (onScreen) => {
    if (onScreen && !seen) {
      seen = true;
      play();
    }
  }, 0.6);
  (element.closest('[data-replay]') || element).addEventListener('pointerenter', play);
}

export function initWriters() {
  if (typeof HanziWriter === 'undefined' || reducedMotion()) return;
  document.querySelectorAll('[data-writer="loop"]').forEach(initLoop);
  document.querySelectorAll('[data-writer="view"]').forEach(initView);
}
