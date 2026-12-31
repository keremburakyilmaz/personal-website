import { useEffect, useMemo, useState } from 'react';
import heartbeat from './heartbeat.json';
import { presenceAt, readAwayOverride } from './presenceModel';

const GITHUB_LOGIN = 'keremburakyilmaz';
/* The newest commit Kerem wrote in any public repository. Scheduled jobs commit under their own name. */
const LATEST_COMMIT = `https://api.github.com/search/commits?q=author:${GITHUB_LOGIN}&sort=committer-date&order=desc&per_page=1`;
/* If the search is refused (it allows fewer requests), the site's own repository still answers. */
const LATEST_SITE_COMMIT = `https://api.github.com/repos/${GITHUB_LOGIN}/personal-website/commits?author=${GITHUB_LOGIN}&per_page=1`;

const SAVED_KEY = 'kby-presence';
const RECHECK_AFTER_MS = 10 * 60 * 1000;
/* How long the sentence waits for fresh answers before showing what it already knows. */
const REVEAL_AFTER_MS = 900;

function readSaved() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SAVED_KEY));
    return saved && typeof saved === 'object' ? saved : null;
  } catch (error) {
    return null;
  }
}

function save(next) {
  try {
    window.localStorage.setItem(SAVED_KEY, JSON.stringify({ ...readSaved(), ...next }));
  } catch (error) {
    /* Private windows may refuse storage. The switch works without it. */
  }
}

async function fetchLatestPush(signal) {
  const read = async (url) => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  };

  try {
    const found = (await read(LATEST_COMMIT)).items?.[0];
    if (found) {
      return { kind: 'push', at: found.commit.committer.date, repo: found.repository?.name, url: found.html_url };
    }
  } catch (error) {
    if (error.name === 'AbortError') throw error;
  }

  const [latest] = await read(LATEST_SITE_COMMIT);
  return latest
    ? { kind: 'push', at: latest.commit.committer.date, repo: 'personal-website', url: latest.html_url }
    : null;
}

/*
  When Kerem was last active, and whether the away switch has tripped. `spotify` is the Spotify
  Brain feed the page already loads; its newest played track is one of the signs.
*/
export default function usePresence(spotify) {
  const [pinnedElapsed] = useState(() => (
    typeof window === 'undefined' ? null : readAwayOverride(window.location.search)
  ));
  const [saved] = useState(readSaved);
  const savedIsFresh = Boolean(saved?.pushCheckedAt) && Date.now() - saved.pushCheckedAt < RECHECK_AFTER_MS;

  const [push, setPush] = useState(null);
  const [pushSettled, setPushSettled] = useState(savedIsFresh || typeof fetch !== 'function');
  const [waited, setWaited] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (savedIsFresh || typeof fetch !== 'function') return undefined;
    const controller = new AbortController();
    fetchLatestPush(controller.signal)
      .then((found) => {
        if (!found) return;
        setPush(found);
        save({ push: found, pushCheckedAt: Date.now() });
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setPushSettled(true);
      });
    return () => controller.abort();
  }, [savedIsFresh]);

  const played = spotify.data?.recently_played?.[0];
  const playedAt = played?.played_at;
  const track = played?.track_name;
  const artist = played?.artist_name;
  const listen = useMemo(
    () => (playedAt ? { kind: 'listen', at: playedAt, track, artist } : null),
    [playedAt, track, artist],
  );
  const listenSettled = spotify.status !== 'checking';

  useEffect(() => {
    if (listen) save({ listen });
  }, [listen]);

  useEffect(() => {
    const reveal = window.setTimeout(() => setWaited(true), REVEAL_AFTER_MS);
    const clock = window.setInterval(() => setNow(Date.now()), 30000);
    return () => {
      window.clearTimeout(reveal);
      window.clearInterval(clock);
    };
  }, []);

  const signs = useMemo(
    () => [...(heartbeat.signs || []), saved?.push, saved?.listen, push, listen].filter(Boolean),
    [saved, push, listen],
  );
  const presence = useMemo(() => presenceAt(now, signs, pinnedElapsed), [now, signs, pinnedElapsed]);

  /*
    The switch only trips on what this visit has confirmed: a stale copy on its own could claim a
    silence that newer signs, not yet loaded, would end.
  */
  const settled = pushSettled && listenSettled;
  const confirmed = Boolean(push || listen || savedIsFresh);
  const tripped = presence.tripped && (pinnedElapsed !== null || (settled && confirmed));

  return {
    ...presence,
    tripped,
    now,
    ready: settled || waited || pinnedElapsed !== null,
  };
}
