import {
  PROJECTS,
  agoWords,
  headlinesFor,
  readStoppedOverride,
  readTime,
  shortAgo,
  sourcesDown,
  spanWords,
  standingsAt,
} from './unattendedModel';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const now = Date.parse('2026-12-31T00:00:00Z');
const changed = {
  quantfusion: { at: '2026-05-07T12:00:00Z', url: 'https://example.com/quantfusion' },
  marketRadar: { at: '2026-08-24T12:00:00Z', url: 'https://example.com/market-radar' },
  spotify: { at: '2026-11-20T12:00:00Z' },
};
const ran = { quantfusion: now - 13 * HOUR, marketRadar: now - HOUR, spotify: now - 6 * HOUR };
const allRunning = { changed, ran, down: {}, checking: {} };

describe('wording of time', () => {
  test('reads feed timestamps, with microseconds and without a zone', () => {
    expect(readTime('2026-12-30T09:03:49.485298Z')).toBe(Date.parse('2026-12-30T09:03:49.485Z'));
    expect(readTime('2026-12-30T16:26:01.840087')).toBe(Date.parse('2026-12-30T16:26:01.840Z'));
    expect(readTime('2026-12-31T01:07:40+03:00')).toBe(Date.parse('2026-12-30T22:07:40Z'));
    expect(readTime('soon')).toBeNull();
    expect(readTime(undefined)).toBeNull();
  });

  test('how long something has lasted', () => {
    expect(spanWords(20 * 1000)).toBe('1 minute');
    expect(spanWords(47 * MINUTE)).toBe('47 minutes');
    expect(spanWords(23.9 * HOUR)).toBe('23 hours');
    expect(spanWords(DAY)).toBe('1 day');
    expect(spanWords(237.4 * DAY)).toBe('237 days');
  });

  test('how long ago, for a sentence and for a cell', () => {
    expect(agoWords(20 * 1000)).toBe('moments ago');
    expect(agoWords(90 * 1000)).toBe('a minute ago');
    expect(agoWords(HOUR)).toBe('an hour ago');
    expect(agoWords(11 * HOUR)).toBe('11 hours ago');
    expect(agoWords(DAY)).toBe('a day ago');
    expect(agoWords(13 * DAY)).toBe('13 days ago');

    expect(shortAgo(20 * 1000)).toBe('just now');
    expect(shortAgo(12 * MINUTE)).toBe('12m ago');
    expect(shortAgo(13 * HOUR)).toBe('13h ago');
    expect(shortAgo(13 * DAY)).toBe('13d ago');
  });
});

describe('live sources', () => {
  const fine = { unreachable: {}, spotifyAt: now - 2 * HOUR, radarAt: now - 5 * HOUR };

  test('nothing is down while every source answers with current data', () => {
    expect(sourcesDown(fine, now)).toEqual({ quantfusion: false, spotify: false, marketRadar: false });
    expect(sourcesDown({}, now)).toEqual({ quantfusion: false, spotify: false, marketRadar: false });
  });

  test('a source that cannot be reached is down', () => {
    expect(sourcesDown({ ...fine, unreachable: { quantfusion: true } }, now).quantfusion).toBe('unreachable');
    expect(sourcesDown({ ...fine, unreachable: { marketRadar: true }, radarAt: now - 13 * DAY }, now).marketRadar)
      .toBe('unreachable');
  });

  test('a late run is not a stop: a feed is stale after two days without a new file', () => {
    expect(sourcesDown({ ...fine, radarAt: now - 33 * HOUR }, now).marketRadar).toBe(false);
    expect(sourcesDown({ ...fine, radarAt: now - 49 * HOUR }, now).marketRadar).toBe('stale');
    expect(sourcesDown({ ...fine, radarAt: now - 13 * DAY }, now).marketRadar).toBe('stale');
    expect(sourcesDown({ ...fine, spotifyAt: now - 1.9 * DAY }, now).spotify).toBe(false);
    expect(sourcesDown({ ...fine, spotifyAt: now - 2.1 * DAY }, now).spotify).toBe('stale');
    expect(sourcesDown({ ...fine, radarAt: null, spotifyAt: NaN }, now)).toMatchObject({ spotify: false, marketRadar: false });
  });
});

describe('standings', () => {
  test('lists every project, longest untouched first', () => {
    const standings = standingsAt(now, allRunning);
    expect(standings.map((project) => project.name)).toEqual(['QuantFusion', 'Market Radar', 'Spotify Brain']);
    expect(standings[0]).toMatchObject({
      key: 'quantfusion',
      changedUrl: 'https://example.com/quantfusion',
      sinceRun: 13 * HOUR,
      down: false,
      checking: false,
    });
    expect(spanWords(standings[0].untouched)).toBe('237 days');
    expect(standings[2].changedUrl).toBeNull();
  });

  test('a project with no known change goes last and claims nothing', () => {
    const standings = standingsAt(now, { ...allRunning, changed: { spotify: changed.spotify } });
    expect(standings[0].key).toBe('spotify');
    expect(standings[1].untouched).toBeNull();
    expect(standingsAt(now, {})).toHaveLength(PROJECTS.length);
  });
});

describe('the headlines', () => {
  const leads = (lines) => lines.map((line) => line.lead);

  test('one per project, from the longest untouched', () => {
    const lines = headlinesFor(standingsAt(now, allRunning));
    expect(lines).toEqual([
      { key: 'quantfusion', stopped: false, lead: 'Nobody has touched QuantFusion in', value: '237 days.', rest: 'It ran 13 hours ago.' },
      { key: 'marketRadar', stopped: false, lead: 'Nobody has touched Market Radar in', value: '128 days.', rest: 'It ran an hour ago.' },
      { key: 'spotify', stopped: false, lead: 'Nobody has touched Spotify Brain in', value: '40 days.', rest: 'It ran 6 hours ago.' },
    ]);
  });

  test('says so while a project is still being checked', () => {
    const waiting = { ...allRunning, ran: { ...ran, quantfusion: null }, checking: { quantfusion: true } };
    expect(headlinesFor(standingsAt(now, waiting))[0]).toMatchObject({
      lead: 'Nobody has touched QuantFusion in',
      rest: 'Checking it now.',
    });
  });

  test('a project with no known change is left out', () => {
    const lines = headlinesFor(standingsAt(now, { ...allRunning, changed: { spotify: changed.spotify } }));
    expect(leads(lines)).toEqual(['Nobody has touched Spotify Brain in']);
  });

  test('a project that has stopped goes first', () => {
    const stopped = {
      ...allRunning,
      ran: { ...ran, marketRadar: now - 13.2 * DAY },
      down: { marketRadar: 'stale' },
    };
    const lines = headlinesFor(standingsAt(now, stopped));
    expect(lines[0]).toEqual({
      key: 'marketRadar',
      stopped: true,
      lead: 'Market Radar has not run in',
      value: '13 days.',
      rest: 'The other two are still live.',
    });
    expect(leads(lines.slice(1))).toEqual(['Nobody has touched QuantFusion in', 'Nobody has touched Spotify Brain in']);
  });

  test('a project that does not answer says only that', () => {
    const silent = { ...allRunning, down: { quantfusion: 'unreachable' } };
    expect(headlinesFor(standingsAt(now, silent))[0]).toMatchObject({
      stopped: true,
      lead: 'QuantFusion is not answering',
      value: 'right now.',
      rest: 'The other two are still live.',
    });
  });

  test('with two down, the one known to have stopped leads', () => {
    const two = {
      ...allRunning,
      ran: { ...ran, spotify: now - 5 * DAY },
      down: { quantfusion: 'unreachable', spotify: 'stale' },
    };
    const lines = headlinesFor(standingsAt(now, two));
    expect(lines[0]).toMatchObject({
      lead: 'Spotify Brain has not run in',
      value: '5 days.',
      rest: '1 of the other 2 is still live.',
    });
    expect(leads(lines)).toEqual([
      'Spotify Brain has not run in',
      'QuantFusion is not answering',
      'Nobody has touched Market Radar in',
    ]);
  });

  test('with nothing reachable it makes no claim about any project', () => {
    const dark = { ...allRunning, down: { quantfusion: 'unreachable', marketRadar: 'unreachable', spotify: 'unreachable' } };
    expect(headlinesFor(standingsAt(now, dark))).toEqual([{
      key: 'all',
      stopped: true,
      lead: 'The live projects are not answering',
      value: 'right now.',
      rest: 'Nothing could be reached from here.',
    }]);
  });

  test('once the away switch has tripped, how long Kerem has been gone comes first', () => {
    const away = { tripped: true, elapsed: 9.4 * DAY };
    const lines = headlinesFor(standingsAt(now, allRunning), away);
    expect(lines).toHaveLength(4);
    expect(lines[0]).toEqual({
      key: 'away',
      stopped: false,
      lead: 'Kerem has been away for',
      value: '9 days.',
      rest: 'Everything is still live.',
    });
    expect(lines[1].lead).toBe('Nobody has touched QuantFusion in');
    expect(headlinesFor(standingsAt(now, allRunning), { tripped: false, elapsed: 3 * DAY })).toHaveLength(3);
  });

  test('a tripped switch still reports projects that have stopped', () => {
    const away = { tripped: true, elapsed: 34 * DAY };
    const one = { ...allRunning, down: { marketRadar: 'stale' } };
    const two = { ...allRunning, down: { marketRadar: 'stale', quantfusion: 'unreachable' } };
    const all = { ...allRunning, down: { marketRadar: 'stale', quantfusion: 'unreachable', spotify: 'stale' } };
    expect(headlinesFor(standingsAt(now, one), away)[0]).toMatchObject({
      stopped: true,
      value: '34 days.',
      rest: '2 of 3 projects are still live.',
    });
    expect(headlinesFor(standingsAt(now, two), away)[0].rest).toBe('1 of 3 projects is still live.');
    expect(headlinesFor(standingsAt(now, all), away)).toEqual([expect.objectContaining({
      key: 'away',
      rest: 'The live projects are not answering.',
    })]);
  });

  test('falls back to the plain line when nothing is known', () => {
    expect(headlinesFor(standingsAt(now, {}))).toEqual([
      { key: 'plain', stopped: false, lead: 'Systems that', value: 'keep running.', rest: '' },
    ]);
  });
});

test('reads a pretended stop from the address', () => {
  expect(readStoppedOverride('?stopped=market-radar:13d')).toEqual({ key: 'marketRadar', elapsed: 13 * DAY });
  expect(readStoppedOverride('?sky=10:30&stopped=spotify-brain:5h')).toEqual({ key: 'spotify', elapsed: 5 * HOUR });
  expect(readStoppedOverride('?stopped=unknown:13d')).toBeNull();
  expect(readStoppedOverride('?stopped=market-radar')).toBeNull();
  expect(readStoppedOverride('')).toBeNull();
});
