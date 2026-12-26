// Fades sections' parts in as they scroll into view.
//
// Only what starts below the fold is hidden (.reveal-ready), so nothing the
// visitor already sees blinks out while the script boots, and without the
// script nothing is hidden at all. The fade itself, and the decision to have
// none for a visitor who asked for reduced motion, are in
// assets/landing/css/30-components.css. Siblings marked [data-reveal] come in one
// after another, through --reveal-order. All layout reads are batched ahead of
// DOM writes to avoid layout thrashing on startup.

export function initReveal() {
  if (!('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      observer.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });

  const elements = Array.from(document.querySelectorAll('[data-reveal]'));
  const viewportHeight = window.innerHeight;

  // Phase 1: batch all layout reads
  const belowFold = [];
  for (let i = 0; i < elements.length; i++) {
    if (elements[i].getBoundingClientRect().top >= viewportHeight) {
      belowFold.push(elements[i]);
    }
  }

  // Phase 2: batch all DOM/style writes
  const siblingOrders = new Map();
  for (let i = 0; i < belowFold.length; i++) {
    const element = belowFold[i];
    const parent = element.parentElement;
    const order = siblingOrders.get(parent) || 0;
    siblingOrders.set(parent, order + 1);
    element.style.setProperty('--reveal-order', String(Math.min(order, 5)));
    element.classList.add('reveal-ready');
    observer.observe(element);
  }
}
