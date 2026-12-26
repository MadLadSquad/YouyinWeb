// The "Try it" demo: a practice round as the app runs one, on a handful of
// characters (layouts/_partials/landing/sections/practice.html).
//
// The visitor draws each character on a hanzi-writer quiz, which grades
// every stroke against its shape, direction and order. The rules follow the
// app's (YouyinWeb's assets/scripts/pages/main-page.js):
//   - a card's knowledge level sets the aids (setWriterState there): at 0 the
//     radical is coloured, from 2 the outline is gone, and from 3 the hint
//     comes after one miss instead of three
//   - a stroke counts as an error when its misses reach that hint threshold
//   - a finished card earns 10 gems
// Lives are the free tier's daily allowance, which the app is gaining: every error
// costs one, and at none the round stops.
//
// The level picker is plain radios; which description shows under it is CSS
// (assets/landing/css/42-practice.css). Everything else the round shows is written
// here.

import { characterInfo, createWriter, wait } from './writers.js';

const LIVES_PER_DAY = 10;
const GEMS_PER_ITEM = 10;
const HINT_AFTER_MISSES = 3;
const HINT_AFTER_MISSES_LVL_3 = 1;

// How long a finished character stays before the next one.
const NEXT_CARD_MS = 900;

export function initPractice() {
  const root = document.querySelector('[data-practice]');
  if (!root || typeof HanziWriter === 'undefined') return;

  const find = (name) => root.querySelector(`[data-${name}]`);
  const keys = root.dataset.keys.split(' ');
  const stage = root.querySelector('.practice__stage .writer');
  const status = find('status');
  const progress = find('progress');
  const radical = getComputedStyle(document.documentElement).getPropertyValue('--writer-radical').trim();

  let index = 0;
  let errors = 0;
  let strokes = 0;
  let lives = LIVES_PER_DAY;
  let gems = Number(find('gems').textContent);
  let earned = 0;
  let threshold = HINT_AFTER_MISSES;
  // Bumped whenever a quiz is dropped, so that a callback of an old quiz
  // that arrives late does nothing.
  let round = 0;

  // Lazily instantiate the practice HanziWriter once the section approaches the viewport (or on
  // first user interaction), keeping initial page load free of offscreen SVG construction.
  let writer = null;
  let loaded = keys[0];
  let started = false;

  const ensureWriter = () => {
    if (!writer) writer = createWriter(stage, keys[0], { showCharacter: false });
    return writer;
  };

  const level = () => Number(root.querySelector('input[name="level"]:checked').value);

  const unit = (count) => (count === 1 ? 'error' : 'errors');

  const say = (text) => {
    status.textContent = text;
  };

  const paint = () => {
    const info = characterInfo(keys[index]);
    find('reading').textContent = info.reading;
    const list = find('meaning');
    list.replaceChildren(...info.meaning.map((meaning) => {
      const item = document.createElement('li');
      item.textContent = meaning;
      return item;
    }));
    find('count').textContent = `${Math.min(index + 1, keys.length)} / ${keys.length}`;
    find('errors').textContent = String(errors);
    find('errors-unit').textContent = unit(errors);
    find('lives').textContent = String(lives);
    find('gems').textContent = String(gems);
    progress.style.setProperty('--fill', `${(index / keys.length) * 100}%`);
  };

  // The aids of the app's knowledge levels.
  const applyLevel = () => {
    const w = ensureWriter();
    const value = level();
    threshold = value >= 3 ? HINT_AFTER_MISSES_LVL_3 : HINT_AFTER_MISSES;
    w.updateColor('radicalColor', value < 1 ? radical : null);
    if (value >= 2) w.hideOutline();
    else w.showOutline();
  };

  const floatGems = () => {
    const float = find('float');
    float.classList.remove('is-up');
    // Restarts the animation.
    void float.offsetWidth;
    float.classList.add('is-up');
  };

  const show = (panel) => {
    find('done').hidden = panel !== 'done';
    find('out').hidden = panel !== 'out';
    root.classList.toggle('is-paused', Boolean(panel));
  };

  const finish = () => {
    progress.style.setProperty('--fill', '100%');
    const accuracy = strokes ? Math.max(0, Math.round((1 - errors / strokes) * 100)) : 100;
    find('accuracy').textContent = `${accuracy}%`;
    find('earned').textContent = `+${earned}`;
    find('done-errors').textContent = String(errors);
    find('done-errors-unit').textContent = unit(errors);
    show('done');
    say('Round complete.');
    find('done').querySelector('button').focus({ preventScroll: true });
  };

  const outOfLives = () => {
    round += 1;
    writer.cancelQuiz();
    show('out');
    say('Out of lives for today.');
    find('out').querySelector('a, button').focus({ preventScroll: true });
  };

  const quiz = async () => {
    started = true;
    const w = ensureWriter();
    const mine = ++round;
    const key = keys[index];
    const info = characterInfo(key);
    w.cancelQuiz();
    if (key !== loaded) {
      loaded = key;
      await w.setCharacter(key);
      if (mine !== round) return;
    }
    applyLevel();
    paint();
    say(`Write ${info.char}, ${info.reading}: ${info.strokes.length} strokes. Start with the first.`);

    w.quiz({
      showHintAfterMisses: threshold,
      onCorrectStroke: (data) => {
        if (mine !== round) return;
        say(data.strokesRemaining ? `Stroke ${data.strokeNum + 1} of ${info.strokes.length}. Next one.` : 'Done!');
      },
      onMistake: (data) => {
        if (mine !== round) return;
        if (data.mistakesOnStroke === threshold) {
          errors += 1;
          lives = Math.max(0, lives - 1);
          paint();
          if (lives === 0) {
            outOfLives();
            return;
          }
          say(`That counts as an error, and costs a life. Follow the highlighted stroke.`);
        } else {
          say('Not quite. Check the stroke order and direction, and try that stroke again.');
        }
      },
      onComplete: async () => {
        if (mine !== round) return;
        strokes += info.strokes.length;
        gems += GEMS_PER_ITEM;
        earned += GEMS_PER_ITEM;
        floatGems();
        paint();
        await wait(NEXT_CARD_MS);
        if (mine !== round) return;
        index += 1;
        if (index >= keys.length) finish();
        else quiz();
      },
    });
  };

  const restart = () => {
    index = 0;
    errors = 0;
    strokes = 0;
    earned = 0;
    show(null);
    quiz();
  };

  root.addEventListener('change', (event) => {
    if (event.target.name !== 'level') return;
    // The character starts over with the new aids.
    if (!find('done').hidden || !find('out').hidden) return;
    quiz();
  });

  root.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;

    if (action === 'show') {
      if (!find('done').hidden || !find('out').hidden) return;
      const w = ensureWriter();
      round += 1;
      w.cancelQuiz();
      say('Watch the strokes, then write it yourself.');
      await w.animateCharacter();
      await wait(400);
      quiz();
    } else if (action === 'again') {
      restart();
    } else if (action === 'refill') {
      lives = LIVES_PER_DAY;
      show(null);
      quiz();
    }
  });

  root.classList.add('is-ready');

  const startOnce = () => {
    if (started) return;
    quiz();
  };

  if ('IntersectionObserver' in window && location.hash !== '#try') {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        startOnce();
      }
    }, { rootMargin: '250px 0px' });
    observer.observe(root);
    root.addEventListener('pointerdown', startOnce, { once: true });
  } else {
    startOnce();
  }
}
