/*
  Scrolls to a point in a short, fixed time. The browser's own smooth scrolling takes longer the
  further it has to go, so a jump from the top of the page to the bottom felt slow. Scrolling by
  hand at any moment takes over.
*/
import { settleSmoothScroll } from './smoothScroll';

let frame = null;

export default function glideTo(top) {
  settleSmoothScroll();
  const root = document.documentElement;
  const from = window.scrollY;
  const limit = Math.max(0, root.scrollHeight - window.innerHeight);
  const target = Math.max(0, Math.min(top, limit));
  const distance = target - from;
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

  if (frame !== null) window.cancelAnimationFrame(frame);
  frame = null;
  if (still || Math.abs(distance) < 2 || typeof window.requestAnimationFrame !== 'function') {
    window.scrollTo({ top: target, behavior: 'instant' });
    return;
  }

  const duration = Math.min(460, 220 + Math.abs(distance) / 16);
  const gestures = ['wheel', 'touchstart', 'keydown'];
  let started = null;
  let expected = from;
  let released = false;
  const release = () => { released = true; };
  const finish = () => {
    frame = null;
    gestures.forEach((name) => window.removeEventListener(name, release));
  };

  gestures.forEach((name) => window.addEventListener(name, release, { passive: true }));

  const step = (now) => {
    if (started === null) started = now;
    if (released || Math.abs(window.scrollY - expected) > 2) {
      finish();
      return;
    }
    const progress = Math.min(1, (now - started) / duration);
    const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - ((-2 * progress + 2) ** 3) / 2;
    window.scrollTo({ top: from + distance * eased, behavior: 'instant' });
    expected = window.scrollY;
    if (progress < 1) frame = window.requestAnimationFrame(step);
    else finish();
  };

  frame = window.requestAnimationFrame(step);
}

/* Glides to an element, stopping short by its own scroll margin (the space left for the nav). */
export function glideToElement(element) {
  const margin = parseFloat(window.getComputedStyle(element).scrollMarginTop) || 0;
  glideTo(element.getBoundingClientRect().top + window.scrollY - margin);
}
