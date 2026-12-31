/*
  The away switch. Working and listening to music leave signs of life: a pushed commit, a played
  track. Each one resets the switch. After SWITCH_DAYS without one it trips, and the page says so
  by itself: the headline turns to how long Kerem has been away and the sky is held at night.
*/

export const SWITCH_DAYS = 7;

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* A clock a few minutes ahead is forgiven. A sign from further in the future is not believed. */
const CLOCK_SKEW = 5 * MINUTE;

const twoDigits = (value) => String(value).padStart(2, '0');

/* When a sign happened, in milliseconds, or null if its time cannot be read. */
export function signTime(sign) {
  if (typeof sign?.at !== 'string') return null;
  /* Spotify writes microseconds, which not every browser parses. */
  const time = Date.parse(sign.at.replace(/(\.\d{3})\d+/, '$1'));
  return Number.isFinite(time) ? time : null;
}

/*
  The newest believable sign, with its time in `time`. Of two reports of the same moment the later
  one in the list wins: fresher sources come last and know more (a link to the commit).
*/
export function latestSign(signs, now) {
  let latest = null;
  for (const sign of signs) {
    const time = signTime(sign);
    if (time === null || time > now + CLOCK_SKEW) continue;
    if (!latest || Math.min(time, now) >= latest.time) latest = { ...sign, time: Math.min(time, now) };
  }
  return latest;
}

/* "today at 01:07", "yesterday at 22:10", "on 26 Nov": a moment on the viewer's own calendar. */
export function whenWords(time, now) {
  const then = new Date(time);
  const today = new Date(now);
  const dayStart = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const daysApart = Math.round((dayStart(today) - dayStart(then)) / DAY);
  const clock = `${twoDigits(then.getHours())}:${twoDigits(then.getMinutes())}`;
  if (daysApart <= 0) return `today at ${clock}`;
  if (daysApart === 1) return `yesterday at ${clock}`;
  const date = `${then.getDate()} ${MONTHS[then.getMonth()]}`;
  return then.getFullYear() === today.getFullYear() ? `on ${date}` : `on ${date} ${then.getFullYear()}`;
}

/* What the sign was, worded to follow "Last seen". */
export function signWords(sign) {
  if (sign.kind === 'listen') {
    const track = sign.track ? `listening to ${sign.track}` : 'listening to music';
    return sign.track && sign.artist ? `${track} by ${sign.artist}` : track;
  }
  return sign.repo ? `pushing code to ${sign.repo}` : 'pushing code';
}

/*
  Where things stand at `now`. `pinnedElapsed` overrides how long ago the last sign was, for
  looking at a state without waiting for it.
*/
export function presenceAt(now, signs, pinnedElapsed = null) {
  const sign = latestSign(signs, now);
  if (!sign) {
    return { known: false, tripped: false, sign: null, elapsed: null, daysLeft: SWITCH_DAYS };
  }

  const elapsed = pinnedElapsed ?? Math.max(0, now - sign.time);
  const tripped = elapsed >= SWITCH_DAYS * DAY;
  return {
    known: true,
    tripped,
    sign: { ...sign, time: now - elapsed },
    elapsed,
    daysLeft: Math.max(0, SWITCH_DAYS - Math.floor(elapsed / DAY)),
  };
}

/* ?away=34d, ?away=3h or ?away=20m pins how long ago the last sign was. A bare number is days. */
export function readAwayOverride(search) {
  const match = new URLSearchParams(search || '').get('away')?.trim().match(/^(\d+(?:\.\d+)?)\s*([mhd]?)$/i);
  if (!match) return null;
  const unit = { m: MINUTE, h: HOUR, d: DAY }[match[2].toLowerCase() || 'd'];
  return Number(match[1]) * unit;
}
