/*
  Left running. Every live project has two clocks: when a person last changed its code, and when
  it last ran by itself. The hero turns through the projects, starting with the one whose code has
  gone untouched the longest; one that has stopped goes first, and the away switch (src/presence)
  goes before everything once it has tripped.
*/

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/* `ownCommitsOnly`: the project's own job commits to its repository too, and those are not a person. */
export const PROJECTS = [
  { key: 'quantfusion', slug: 'quantfusion', name: 'QuantFusion', repo: 'QuantFusion', to: '/quantfusion' },
  { key: 'marketRadar', slug: 'market-radar', name: 'Market Radar', repo: 'market-radar', to: '/market-radar' },
  { key: 'spotify', slug: 'spotify-brain', name: 'Spotify Brain', repo: 'spotify-brain', to: '/spotify-brain', ownCommitsOnly: true },
];

/*
  Both feeds are written several times a day, but GitHub starts scheduled jobs late: Market Radar's
  runs have been up to 33 hours apart while nothing was wrong. Two days without a new file means
  the job behind a feed has stopped, not that one run is late.
*/
const STOPPED_AFTER = 2 * DAY;

const plural = (count, unit) => `${count} ${unit}${count === 1 ? '' : 's'}`;

/* A timestamp from a feed, in milliseconds. Some feeds write microseconds, some leave the zone off (UTC). */
export function readTime(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const trimmed = value.trim().replace(/(\.\d{3})\d+/, '$1');
  const time = Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed) ? trimmed : `${trimmed}Z`);
  return Number.isFinite(time) ? time : null;
}

/* "237 days": how long something has lasted. */
export function spanWords(elapsed) {
  if (elapsed < HOUR) return plural(Math.max(1, Math.floor(elapsed / MINUTE)), 'minute');
  if (elapsed < DAY) return plural(Math.floor(elapsed / HOUR), 'hour');
  return plural(Math.floor(elapsed / DAY), 'day');
}

/* "13 hours ago", "an hour ago": how long since something happened, for a sentence. */
export function agoWords(elapsed) {
  if (elapsed < 90 * 1000) return 'moments ago';
  const span = spanWords(elapsed);
  return `${span.replace(/^1 (?=hour)/, 'an ').replace(/^1 /, 'a ')} ago`;
}

/* "13h ago": the same, for a table cell. */
export function shortAgo(elapsed) {
  if (elapsed < 90 * 1000) return 'just now';
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)}m ago`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)}h ago`;
  return `${Math.floor(elapsed / DAY)}d ago`;
}

/*
  Which live sources are down, and why: 'unreachable' at their last finished check, or 'stale',
  still answering with a file written (`spotifyAt`, `radarAt`) so long ago that the job behind it
  must have stopped.
*/
export function sourcesDown({ unreachable = {}, spotifyAt = null, radarAt = null }, now) {
  const stale = (writtenAt) => Number.isFinite(writtenAt) && now - writtenAt > STOPPED_AFTER;
  const reason = (key, writtenAt) => (unreachable[key] ? 'unreachable' : stale(writtenAt) ? 'stale' : false);
  return {
    quantfusion: reason('quantfusion', null),
    spotify: reason('spotify', spotifyAt),
    marketRadar: reason('marketRadar', radarAt),
  };
}

/*
  Where each project stands at `now`, longest untouched first. `changed` holds each project's last
  code change ({ at, url }), `ran` when its output was last produced, `down` comes from
  `sourcesDown`, and `checking` marks sources whose first check has not answered yet.
*/
export function standingsAt(now, { changed = {}, ran = {}, down = {}, checking = {} }) {
  return PROJECTS
    .map((project) => {
      const changedAt = readTime(changed[project.key]?.at);
      const ranAt = Number.isFinite(ran[project.key]) ? ran[project.key] : null;
      return {
        ...project,
        changedUrl: changed[project.key]?.url || null,
        untouched: changedAt === null ? null : Math.max(0, now - changedAt),
        sinceRun: ranAt === null ? null : Math.max(0, now - ranAt),
        down: down[project.key] || false,
        checking: Boolean(checking[project.key]),
      };
    })
    .sort((a, b) => (b.untouched ?? -1) - (a.untouched ?? -1));
}

const COUNT_WORDS = ['none', 'one', 'two', 'three'];

/* One project's sentence: how long it has run untouched, or that it has stopped. */
function projectLine(project, standings) {
  if (project.down) {
    const others = standings.length - 1;
    const othersLive = standings.filter((other) => other !== project && !other.down).length;
    /* A project known to have stopped says more than one that simply did not answer. */
    const stale = project.down === 'stale' && project.sinceRun !== null;
    return {
      key: project.key,
      stopped: true,
      lead: stale ? `${project.name} has not run in` : `${project.name} is not answering`,
      value: stale ? `${spanWords(project.sinceRun)}.` : 'right now.',
      rest: othersLive === others
        ? `The other ${COUNT_WORDS[others] || others} are still live.`
        : `${othersLive} of the other ${others} ${othersLive === 1 ? 'is' : 'are'} still live.`,
    };
  }

  if (project.untouched === null) return null;
  return {
    key: project.key,
    stopped: false,
    lead: `Nobody has touched ${project.name} in`,
    value: `${spanWords(project.untouched)}.`,
    rest: project.sinceRun === null ? 'Checking it now.' : `It ran ${agoWords(project.sinceRun)}.`,
  };
}

/*
  The sentences the hero turns through, each in three lines: `lead`, the large `value`, `rest`.
  There is one per project (`key` names it): stopped ones first, the longest stopped leading, then
  the running ones from the longest untouched. Once the away switch has tripped (`away.tripped`,
  silent for `away.elapsed`) the list opens with how long Kerem has been gone.
*/
export function headlinesFor(standings, away = null) {
  const stopped = standings
    .filter((project) => project.down)
    .sort((a, b) => (
      (b.down === 'stale') - (a.down === 'stale') || (b.sinceRun ?? 0) - (a.sinceRun ?? 0)
    ));
  const running = standings.filter((project) => !project.down);
  const lines = [];

  if (away?.tripped) {
    let rest = `${running.length} of ${standings.length} projects ${running.length === 1 ? 'is' : 'are'} still live.`;
    if (!stopped.length) rest = 'Everything is still live.';
    if (!running.length) rest = 'The live projects are not answering.';
    lines.push({
      key: 'away',
      stopped: stopped.length > 0,
      lead: 'Kerem has been away for',
      value: `${spanWords(away.elapsed)}.`,
      rest,
    });
  }

  if (stopped.length && !running.length) {
    /* With nothing reachable the fault is as likely on the visitor's side: no claim about any project. */
    if (!lines.length) {
      lines.push({
        key: 'all',
        stopped: true,
        lead: 'The live projects are not answering',
        value: 'right now.',
        rest: 'Nothing could be reached from here.',
      });
    }
    return lines;
  }

  for (const project of [...stopped, ...running]) {
    const line = projectLine(project, standings);
    if (line) lines.push(line);
  }

  return lines.length ? lines : [{ key: 'plain', stopped: false, lead: 'Systems that', value: 'keep running.', rest: '' }];
}

/* ?stopped=market-radar:13d pretends that project last ran 13 days ago, for looking at that state. */
export function readStoppedOverride(search) {
  const match = new URLSearchParams(search || '').get('stopped')?.trim().match(/^([a-z-]+):(\d+(?:\.\d+)?)([mhd])$/i);
  const project = match && PROJECTS.find((candidate) => candidate.slug === match[1].toLowerCase());
  if (!project) return null;
  return { key: project.key, elapsed: Number(match[2]) * { m: MINUTE, h: HOUR, d: DAY }[match[3].toLowerCase()] };
}
