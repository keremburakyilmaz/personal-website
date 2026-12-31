import {
  SWITCH_DAYS,
  latestSign,
  presenceAt,
  readAwayOverride,
  signTime,
  signWords,
  whenWords,
} from './presenceModel';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const now = Date.parse('2026-12-31T12:00:00Z');
const push = { kind: 'push', at: '2026-12-31T09:00:00Z', repo: 'personal-website' };
const listen = { kind: 'listen', at: '2026-12-30T09:40:43.477000+00:00', track: 'back to friends', artist: 'sombr' };

describe('signs', () => {
  test('reads times, including the microseconds Spotify writes', () => {
    expect(signTime(push)).toBe(Date.parse('2026-12-31T09:00:00Z'));
    expect(signTime(listen)).toBe(Date.parse('2026-12-30T09:40:43.477Z'));
    expect(signTime({ kind: 'push', at: 'soon' })).toBeNull();
    expect(signTime(null)).toBeNull();
  });

  test('the newest believable sign wins', () => {
    expect(latestSign([listen, push], now)).toMatchObject({ kind: 'push', time: signTime(push) });
    expect(latestSign([push, { kind: 'listen', at: 'never' }, null], now).kind).toBe('push');
    expect(latestSign([], now)).toBeNull();
  });

  test('of two reports of one moment, the later in the list is kept', () => {
    const linked = { ...push, at: '2026-12-31T12:00:00+03:00', url: 'https://example.com/commit' };
    expect(latestSign([push, linked], now).url).toBe('https://example.com/commit');
  });

  test('a sign from the future is ignored, a slightly fast clock is not', () => {
    const tomorrow = { kind: 'push', at: '2027-01-01T12:00:00Z' };
    const fastClock = { kind: 'push', at: '2026-12-31T12:02:00Z' };
    expect(latestSign([tomorrow, listen], now).kind).toBe('listen');
    expect(latestSign([fastClock, listen], now)).toMatchObject({ kind: 'push', time: now });
  });

  test('is worded to follow "Last seen"', () => {
    expect(signWords(push)).toBe('pushing code to personal-website');
    expect(signWords({ kind: 'push' })).toBe('pushing code');
    expect(signWords(listen)).toBe('listening to back to friends by sombr');
    expect(signWords({ kind: 'listen', track: 'Intro' })).toBe('listening to Intro');
    expect(signWords({ kind: 'listen' })).toBe('listening to music');
  });
});

describe('wording of time', () => {
  test('a moment on the calendar', () => {
    const noon = new Date(2026, 11, 31, 12, 0).getTime();
    expect(whenWords(new Date(2026, 11, 31, 1, 7).getTime(), noon)).toBe('today at 01:07');
    expect(whenWords(new Date(2026, 11, 30, 22, 10).getTime(), noon)).toBe('yesterday at 22:10');
    expect(whenWords(new Date(2026, 10, 26, 9, 0).getTime(), noon)).toBe('on 26 Nov');
    expect(whenWords(new Date(2025, 2, 4, 9, 0).getTime(), noon)).toBe('on 4 Mar 2025');
  });
});

describe('the switch', () => {
  test('armed: knows the last sign and how long ago it was', () => {
    const presence = presenceAt(now, [listen, push]);
    expect(presence).toMatchObject({ known: true, tripped: false, elapsed: 3 * HOUR, daysLeft: SWITCH_DAYS });
    expect(presence.sign.kind).toBe('push');
  });

  test('counts the days left down', () => {
    expect(presenceAt(now, [push], 0.5 * DAY).daysLeft).toBe(7);
    expect(presenceAt(now, [push], 2.2 * DAY).daysLeft).toBe(5);
    expect(presenceAt(now, [push], 6.9 * DAY)).toMatchObject({ daysLeft: 1, tripped: false });
  });

  test('trips after a week without a sign', () => {
    expect(presenceAt(now, [push], SWITCH_DAYS * DAY)).toMatchObject({ tripped: true, daysLeft: 0 });
    const old = { kind: 'push', at: '2026-11-27T12:00:00Z' };
    expect(presenceAt(now, [old])).toMatchObject({ tripped: true, elapsed: 34 * DAY });
  });

  test('a pinned gap moves the sign with it', () => {
    const presence = presenceAt(now, [push], 34 * DAY);
    expect(presence.sign.time).toBe(now - 34 * DAY);
    expect(presence.sign.repo).toBe('personal-website');
  });

  test('with no sign at all it claims nothing about time', () => {
    expect(presenceAt(now, [])).toMatchObject({ known: false, tripped: false, sign: null, elapsed: null });
  });
});

test('reads a pinned gap from the address', () => {
  expect(readAwayOverride('?away=34d')).toBe(34 * DAY);
  expect(readAwayOverride('?away=3h')).toBe(3 * HOUR);
  expect(readAwayOverride('?sky=18:30&away=20m')).toBe(20 * MINUTE);
  expect(readAwayOverride('?away=45')).toBe(45 * DAY);
  expect(readAwayOverride('?away=soon')).toBeNull();
  expect(readAwayOverride('')).toBeNull();
});
