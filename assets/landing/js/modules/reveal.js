// Fades sections' parts in as they scroll into view.
//
// Only what starts below the fold is hidden (.reveal-ready), so nothing the
// visitor already sees blinks out while the script boots, and without the
// script nothing is hidden at all. The fade itself, and the decision to have
// none for a visitor who asked for reduced motion, are in
// assets/landing/css/30-components.css. Siblings marked [data-reveal] come in one
// after another, through --reveal-order.

export function initReveal() {
  if (!('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      observer.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });

  document.querySelectorAll('[data-reveal]').forEach((element) => {
    if (element.getBoundingClientRect().top < window.innerHeight) return;
    const siblings = Array.from(element.parentElement.children).filter((child) => child.hasAttribute('data-reveal'));
    element.style.setProperty('--reveal-order', String(Math.min(siblings.indexOf(element), 5)));
    element.classList.add('reveal-ready');
    observer.observe(element);
  });
}
