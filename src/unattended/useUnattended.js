import { useCallback, useEffect, useRef, useState } from 'react';
import knownChanges from './lastChanged.json';
import {
  PROJECTS,
  headlinesFor,
  readStoppedOverride,
  readTime,
  sourcesDown,
  standingsAt,
} from './unattendedModel';

const OWNER = 'keremburakyilmaz';
const SAVED_KEY = 'kby-last-changed';
/* Code changes are rare, so each visitor asks GitHub at most a few times a day. */
const RECHECK_AFTER_MS = 6 * 60 * 60 * 1000;
/* How long the sentence waits for fresh answers before showing what it already knows. */
const REVEAL_AFTER_MS = 900;
/* How long each sentence stays before the hero turns to the next one. */
const TURN_EVERY_MS = 5000;

const prefersNoMotion = () => (
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
);

function readSaved() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SAVED_KEY));
    return saved && typeof saved.changes === 'object' ? saved : null;
  } catch (error) {
    return null;
  }
}

function save(changes) {
  try {
    window.localStorage.setItem(SAVED_KEY, JSON.stringify({ changes, checkedAt: Date.now() }));
  } catch (error) {
    /* Private windows may refuse storage. Nothing here depends on it. */
  }
}

/* The newest commit a person made to the project's repository. */
async function fetchLastChange(project, signal) {
  const author = project.ownCommitsOnly ? `author=${OWNER}&` : '';
  const response = await fetch(
    `https://api.github.com/repos/${OWNER}/${project.repo}/commits?${author}per_page=1`,
    { signal },
  );
  if (!response.ok) throw new Error(String(response.status));
  const [latest] = await response.json();
  const by = latest?.author?.login || latest?.commit?.author?.name || '';
  if (!latest || /\[bot\]$/.test(by)) return null;
  return { at: latest.commit.committer.date, url: latest.html_url };
}

/*
  How long each live project has gone untouched, when it last ran, and the hero's sentences about
  them. `telemetry` is the live data the page already loads, `away` the away switch (usePresence),
  whose sentence comes first once it has tripped.

  `headline` is the sentence showing now. It turns to the next one every few seconds; `hold(key)`
  stops the turning (and shows that project's sentence, if a key is given) until `release()`.
  Visitors who ask for reduced motion get the first sentence and no turning.

  The last code changes start from the copy shipped with the site and are confirmed with GitHub.
  If GitHub cannot be reached, the shipped copy stands, so a very recent change may be missed.
*/
export default function useUnattended(telemetry, away = null) {
  const [pinnedStop] = useState(() => (
    typeof window === 'undefined' ? null : readStoppedOverride(window.location.search)
  ));
  const [saved] = useState(readSaved);
  const savedIsFresh = Boolean(saved) && Date.now() - saved.checkedAt < RECHECK_AFTER_MS;

  const [changed, setChanged] = useState(() => ({ ...knownChanges, ...saved?.changes }));
  const [changesSettled, setChangesSettled] = useState(savedIsFresh || typeof fetch !== 'function');
  const [waited, setWaited] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (savedIsFresh || typeof fetch !== 'function') return undefined;
    const controller = new AbortController();
    Promise.allSettled(PROJECTS.map((project) => fetchLastChange(project, controller.signal)))
      .then((results) => {
        if (controller.signal.aborted) return;
        const found = {};
        results.forEach((result, index) => {
          if (result.status === 'fulfilled' && result.value) found[PROJECTS[index].key] = result.value;
        });
        if (Object.keys(found).length) {
          setChanged((current) => {
            const next = { ...current, ...found };
            /* Only a complete answer counts as checked, so a failed lookup is retried next visit. */
            if (Object.keys(found).length === PROJECTS.length) save(next);
            return next;
          });
        }
        setChangesSettled(true);
      });
    return () => controller.abort();
  }, [savedIsFresh]);

  useEffect(() => {
    const reveal = window.setTimeout(() => setWaited(true), REVEAL_AFTER_MS);
    const clock = window.setInterval(() => setNow(Date.now()), 30000);
    return () => {
      window.clearTimeout(reveal);
      window.clearInterval(clock);
    };
  }, []);

  /* Reachability comes from each source's last finished check, so a refresh in progress changes nothing. */
  const unreachable = useRef({});
  const checking = {};
  for (const { key } of PROJECTS) {
    const { status } = telemetry[key];
    checking[key] = status === 'checking';
    if (status !== 'checking' && status !== 'refreshing') unreachable.current[key] = status === 'unreachable';
  }

  const ran = {
    quantfusion: readTime(telemetry.quantfusion.regime?.ts),
    marketRadar: readTime(telemetry.marketRadar.snapshot?.generatedAt),
    spotify: readTime(telemetry.spotify.data?.generated_at),
  };
  const down = sourcesDown({
    unreachable: unreachable.current,
    spotifyAt: ran.spotify,
    radarAt: ran.marketRadar,
  }, now);

  if (pinnedStop) {
    ran[pinnedStop.key] = now - pinnedStop.elapsed;
    down[pinnedStop.key] = 'stale';
    checking[pinnedStop.key] = false;
  }

  const standings = standingsAt(now, { changed, ran, down, checking });
  const lines = headlinesFor(standings, away);
  const checksSettled = PROJECTS.every(({ key }) => !checking[key]);
  const ready = (waited || (changesSettled && checksSettled)) && away?.ready !== false;

  const [turn, setTurn] = useState(0);
  const [held, setHeld] = useState(false);
  const turning = ready && !held && lines.length > 1;
  useEffect(() => {
    if (!turning || prefersNoMotion()) return undefined;
    const timer = window.setInterval(() => setTurn((current) => current + 1), TURN_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [turning]);

  const linesNow = useRef(lines);
  linesNow.current = lines;
  const hold = useCallback((key) => {
    const index = linesNow.current.findIndex((line) => line.key === key);
    if (index >= 0) setTurn(index);
    setHeld(true);
  }, []);
  const release = useCallback(() => setHeld(false), []);

  return {
    now,
    down,
    standings,
    lines,
    headline: lines[turn % lines.length],
    hold,
    release,
    ready,
  };
}
