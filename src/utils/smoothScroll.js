import 'lenis/dist/lenis.css';

/*
  Eased wheel scrolling for the page (Lenis, on its default easing): the page follows the wheel or
  trackpad a little behind instead of jumping with it. Touch scrolling stays the browser's own,
  areas that scroll inside the page keep scrolling themselves, and visitors who ask for reduced
  motion get the wheel as it is.

  The library loads after the page has started, so it adds nothing to the first load.
*/
let lenis = null;
let wanted = false;
let paused = false;

export function startSmoothScroll() {
  if (wanted || typeof window === 'undefined' || typeof ResizeObserver !== 'function') return;
  wanted = true;
  import('lenis')
    .then(({ default: Lenis }) => {
      if (!wanted || lenis) return;
      lenis = new Lenis({ autoRaf: true, allowNestedScroll: true });
      if (paused) lenis.stop();
    })
    .catch(() => { wanted = false; });
}

export function stopSmoothScroll() {
  wanted = false;
  lenis?.destroy();
  lenis = null;
}

/*
  Ends a wheel scroll that is still easing. Call it when something else is about to move the page
  (a jump to a section, a glide, a new route), or the easing would carry on to where it was going.
*/
export function settleSmoothScroll() {
  lenis?.reset();
}

/* Holds the page still while something covers it (the phone menu), and lets it go again. */
export function pauseSmoothScroll(pause) {
  paused = pause;
  if (!lenis) return;
  if (pause) lenis.stop();
  else lenis.start();
}
