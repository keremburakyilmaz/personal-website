import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { describeMoon, moonPhase, skyAt, sunTimes } from './skyModel';

const PREVIEWS = ['live', 'dawn', 'noon', 'dusk', 'night'];
const TIME_LAPSE_MS = 1800;

/* The night preview lands where the moon rides highest, when it is up at all. */
function nightHour(sun, moon) {
  const dark = sun.sunset + 1.75;
  const length = 24 - (sun.sunset - sun.sunrise) - 3.5;
  let best = sun.sunset + 4.2;
  let height = 0;
  for (let offset = 0; offset <= length; offset += 0.25) {
    const sample = skyAt(dark + offset, sun, moon);
    const arc = sample.moon.visible ? Math.sin(Math.PI * sample.moon.progress) : 0;
    if (arc > height + 0.02) {
      height = arc;
      best = dark + offset;
    }
  }
  return best;
}

function localHour(date = new Date()) {
  return date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
}

/* ?sky=18:30 pins the clock and ?moon=0.5 pins the phase, for checking a look. */
function readOverrides() {
  if (typeof window === 'undefined') return {};
  const params = new URLSearchParams(window.location.search);
  const sky = params.get('sky');
  const moon = params.get('moon');
  const clock = sky?.match(/^(\d{1,2}):(\d{2})$/);
  const hour = clock ? Number(clock[1]) + Number(clock[2]) / 60 : parseFloat(sky);
  const phase = parseFloat(moon);
  return {
    hour: Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : null,
    phase: Number.isFinite(phase) ? phase : null,
  };
}

function formatClock(hour) {
  const minutes = Math.round(hour * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/*
  The sky for the viewer's local time, refreshed as the clock moves.
  `cycle` previews dawn, noon, dusk and night in turn, then returns to live.
  While `asleep` (the away switch has tripped) the sky rests at night instead of following the clock.
*/
export default function useSky({ asleep = false } = {}) {
  const overrides = useRef(null);
  if (!overrides.current) overrides.current = readOverrides();
  const pinnedHour = overrides.current.hour;
  const pinnedPhase = overrides.current.phase;

  const { sun, moon } = useMemo(() => {
    const today = new Date();
    return {
      sun: sunTimes(today),
      moon: pinnedPhase === null ? moonPhase(today) : describeMoon(pinnedPhase),
    };
  }, [pinnedPhase]);

  /* Where the clock rests when nothing is being previewed. */
  const restingHour = useCallback(
    () => pinnedHour ?? (asleep ? nightHour(sun, moon) : localHour()),
    [pinnedHour, asleep, sun, moon],
  );

  const [hour, setHour] = useState(restingHour);
  const [preview, setPreview] = useState(0);
  const hourRef = useRef(hour);
  const frame = useRef(null);
  hourRef.current = hour;

  useEffect(() => {
    if (pinnedHour !== null || preview !== 0 || asleep) return undefined;
    const timer = window.setInterval(() => setHour(localHour()), 30000);
    return () => window.clearInterval(timer);
  }, [pinnedHour, preview, asleep]);

  useEffect(() => () => {
    if (frame.current !== null) window.cancelAnimationFrame(frame.current);
  }, []);

  /* Runs the clock to `target` as a short time-lapse. */
  const travelTo = useCallback((target) => {
    if (frame.current !== null) window.cancelAnimationFrame(frame.current);
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (still || typeof window.requestAnimationFrame !== 'function') {
      setHour(((target % 24) + 24) % 24);
      return;
    }

    /* Always run the clock forwards, so the sun never travels backwards. */
    const from = hourRef.current;
    const distance = (((target - from) % 24) + 24) % 24;
    const startedAt = performance.now();
    const step = (timestamp) => {
      const progress = Math.min(1, (timestamp - startedAt) / TIME_LAPSE_MS);
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - ((-2 * progress + 2) ** 2) / 2;
      setHour((from + distance * eased) % 24);
      frame.current = progress < 1 ? window.requestAnimationFrame(step) : null;
    };
    frame.current = window.requestAnimationFrame(step);
  }, []);

  const cycle = useCallback(() => {
    const next = (preview + 1) % PREVIEWS.length;
    setPreview(next);
    travelTo({
      live: restingHour(),
      dawn: sun.sunrise + 0.05,
      noon: sun.noon,
      dusk: sun.sunset - 0.02,
      night: nightHour(sun, moon),
    }[PREVIEWS[next]]);
  }, [preview, sun, moon, restingHour, travelTo]);

  /* The switch tripping, or being reset, moves the sky to its new resting place. */
  const wasAsleep = useRef(asleep);
  useEffect(() => {
    if (wasAsleep.current === asleep) return;
    wasAsleep.current = asleep;
    if (pinnedHour === null && preview === 0) travelTo(restingHour());
  }, [asleep, pinnedHour, preview, restingHour, travelTo]);

  const sky = useMemo(() => skyAt(hour, sun, moon), [hour, sun, moon]);

  /* The floating nav sits over the sky at the top of the page, so it follows the same ink. */
  useEffect(() => {
    document.documentElement.dataset.scene = sky.tone;
    return () => { delete document.documentElement.dataset.scene; };
  }, [sky.tone]);

  return {
    sky,
    cycle,
    isLive: preview === 0 && pinnedHour === null && !asleep,
    isHeld: preview === 0 && pinnedHour === null && asleep,
    clock: formatClock(sky.hour),
  };
}
