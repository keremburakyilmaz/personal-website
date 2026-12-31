import { memo, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  ChevronDown,
  Github,
  Linkedin,
  Mail,
  MapPin,
  Moon,
  Phone,
  Radio,
  RefreshCw,
  Sun,
} from 'lucide-react';
import resumePdf from '../../assets/resume.pdf';
import { education, experience, projects, skills } from '../../data/constants';
import { SWITCH_DAYS, signWords, whenWords } from '../../presence/presenceModel';
import usePresence from '../../presence/usePresence';
import { shortAgo, spanWords } from '../../unattended/unattendedModel';
import useUnattended from '../../unattended/useUnattended';
import Landscape from '../../sky/Landscape';
import useSky from '../../sky/useSky';
import { glideToElement } from '../../utils/glideTo';
import { settleSmoothScroll } from '../../utils/smoothScroll';
import { fetchLatestSnapshot } from '../MarketRadar/marketRadarData';
import { MinorOmenInterlude, SomewhereInterlude } from './LabInterludes';
import './RunningPortfolio.css';

const LIVE_SURFACES = [
  {
    index: '01',
    name: 'QuantFusion',
    description: 'Risk, optimization, and regime intelligence',
    to: '/quantfusion',
  },
  {
    index: '02',
    name: 'Spotify Brain',
    description: 'Predictions and pipeline history',
    to: '/spotify-brain',
  },
  {
    index: '03',
    name: 'Market Radar',
    description: 'Daily macro briefing and source health',
    to: '/market-radar',
  },
  {
    index: '04',
    name: 'Palimpsest',
    description: 'Interactive narrative state machine',
    to: '/palimpsest',
  },
  {
    index: '05',
    name: 'System',
    description: 'Live client-side process simulation',
    to: '/system',
  },
  {
    index: '06',
    name: 'Lab',
    description: 'Experiments in language, weather, and chance',
    to: '/lab',
  },
];

const LIVE_DATA_SOURCE_COUNT = 3;

const QUANTFUSION_API = 'https://quantfusion-q2as.onrender.com';
const SPOTIFY_BRAIN_FEED = 'https://raw.githubusercontent.com/keremburakyilmaz/spotify-brain/main/export/dashboard_data.json';
const MARKET_RADAR_MANIFEST = process.env.REACT_APP_MARKET_RADAR_MANIFEST_URL?.trim();
const ALLOW_LOCAL_MARKET_RADAR_TRIAL = process.env.NODE_ENV === 'development';

function pad(value) {
  return String(value).padStart(2, '0');
}

/* Whoever calls this re-renders on every tick, so it belongs in the smallest piece that shows the time. */
function useLiveClock(interval = 1000) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), interval);
    return () => window.clearInterval(timer);
  }, [interval]);

  return now;
}

function parseMachineTime(value) {
  if (!value) return null;
  const trimmed = String(value).trim().replace(/(\.\d{3})\d+/, '$1');
  const timestamp = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed) ? trimmed : `${trimmed}Z`;
  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatSourceTime(value) {
  const parsed = value instanceof Date ? value : parseMachineTime(value);
  if (!parsed) return 'waiting';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Istanbul',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(parsed).replace(',', '');
}

function formatDataAge(value, now = new Date()) {
  const parsed = value instanceof Date ? value : parseMachineTime(value);
  if (!parsed) return 'no data';
  const seconds = Math.max(0, Math.floor((now.getTime() - parsed.getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h ${minutes % 60}m ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function asPercent(value, digits = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? `${(number * 100).toFixed(digits)}%` : '—';
}

function useLiveSurfaceTelemetry() {
  const [refreshSequence, setRefreshSequence] = useState(0);
  const [quantfusion, setQuantfusion] = useState({
    status: 'checking',
    health: null,
    regime: null,
    latency: null,
    lastChecked: null,
    error: null,
  });
  const [spotify, setSpotify] = useState({
    status: 'checking',
    data: null,
    latency: null,
    lastChecked: null,
    error: null,
  });
  const [marketRadar, setMarketRadar] = useState({
    status: 'checking',
    snapshot: null,
    publishedAt: null,
    latency: null,
    lastChecked: null,
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    const fetchJson = async (url) => {
      const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      return response.json();
    };

    const loadQuantfusion = async () => {
      const startedAt = performance.now();
      setQuantfusion((current) => ({
        ...current,
        status: current.lastChecked ? 'refreshing' : 'checking',
        error: null,
      }));

      const [healthResult, regimeResult] = await Promise.allSettled([
        fetchJson(`${QUANTFUSION_API}/api/health`),
        fetchJson(`${QUANTFUSION_API}/api/regime/current`),
      ]);
      if (cancelled) return;

      const health = healthResult.status === 'fulfilled' ? healthResult.value : null;
      const regime = regimeResult.status === 'fulfilled' ? regimeResult.value : null;
      const healthy = health?.status === 'ok';
      setQuantfusion((current) => ({
        status: healthy ? (regime ? 'operational' : 'degraded') : 'unreachable',
        health,
        regime: regime || current.regime,
        latency: Math.max(1, Math.round(performance.now() - startedAt)),
        lastChecked: new Date(),
        error: healthy
          ? (regime ? null : 'no regime data')
          : 'unreachable',
      }));
    };

    const loadSpotify = async () => {
      const startedAt = performance.now();
      setSpotify((current) => ({
        ...current,
        status: current.lastChecked ? 'refreshing' : 'checking',
        error: null,
      }));

      try {
        const minuteKey = Math.floor(Date.now() / 60000);
        const data = await fetchJson(`${SPOTIFY_BRAIN_FEED}?v=${minuteKey}`);
        if (cancelled) return;
        setSpotify({
          status: 'published',
          data,
          latency: Math.max(1, Math.round(performance.now() - startedAt)),
          lastChecked: new Date(),
          error: null,
        });
      } catch (error) {
        if (cancelled || error.name === 'AbortError') return;
        setSpotify((current) => ({
          ...current,
          status: 'unreachable',
          latency: Math.max(1, Math.round(performance.now() - startedAt)),
          lastChecked: new Date(),
          error: 'unreachable',
        }));
      }
    };

    const loadMarketRadar = async () => {
      const startedAt = performance.now();
      setMarketRadar((current) => ({
        ...current,
        status: current.lastChecked ? 'refreshing' : 'checking',
        error: null,
      }));

      try {
        const { manifest, snapshot } = await fetchLatestSnapshot({
          manifestUrl: MARKET_RADAR_MANIFEST,
          allowInsecureLocalhost: ALLOW_LOCAL_MARKET_RADAR_TRIAL,
          signal: controller.signal,
        });
        if (cancelled) return;
        setMarketRadar({
          status: 'published',
          snapshot,
          publishedAt: manifest.publishedAt,
          latency: Math.max(1, Math.round(performance.now() - startedAt)),
          lastChecked: new Date(),
          error: null,
        });
      } catch (error) {
        if (cancelled || error.name === 'AbortError') return;
        setMarketRadar((current) => ({
          ...current,
          status: 'unreachable',
          latency: Math.max(1, Math.round(performance.now() - startedAt)),
          lastChecked: new Date(),
          error: 'unreachable',
        }));
      }
    };

    const refresh = () => {
      loadQuantfusion();
      loadSpotify();
      loadMarketRadar();
    };

    refresh();
    const interval = window.setInterval(refresh, 60000);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(interval);
    };
  }, [refreshSequence]);

  return {
    quantfusion,
    spotify,
    marketRadar,
    refresh: () => setRefreshSequence((sequence) => sequence + 1),
  };
}

/*
  Content that opens and closes by growing to its own height. It stays mounted, so nothing has to be
  built at the moment of the click, and the motion itself is one CSS transition (see `.hm-reveal`).
*/
function Reveal({ open, children }) {
  return (
    <div className="hm-reveal" inert={!open}>
      <div className="hm-reveal__inner">{children}</div>
    </div>
  );
}

function SectionHead({ number, name, meta, headingId }) {
  return (
    <div className="hm-head">
      <span className="hm-head__number">{number}</span>
      <h2 id={headingId}>{name}</h2>
      <span className="hm-head__meta">{meta}</span>
    </div>
  );
}

function projectState(project) {
  const links = project.links || [];
  if (links.some((link) => link.type === 'internal')) {
    return { glyph: '●', label: 'Live', signal: true };
  }
  if (links.some((link) => link.type === 'external')) {
    return { glyph: '◐', label: 'Link' };
  }
  if (links.some((link) => link.type === 'github')) {
    return { glyph: '◐', label: 'Source code' };
  }
  return { glyph: '○', label: 'Write-up' };
}

function processName(title) {
  return title.split(' - ')[0];
}

function ProjectLink({ link }) {
  const content = (
    <>
      <span>{link.label}</span>
      <ArrowUpRight aria-hidden="true" size={13} strokeWidth={1.7} />
    </>
  );

  if (link.type === 'internal') {
    return <Link className="rp-text-link" to={link.url}>{content}</Link>;
  }

  return (
    <a className="rp-text-link" href={link.url} target="_blank" rel="noreferrer">
      {content}
    </a>
  );
}

const TINTS = ['mint', 'butter', 'blush', 'lilac', 'sky', 'pistachio'];

function tintStyle(index) {
  const name = TINTS[index % TINTS.length];
  return { '--tint': `var(--${name})`, '--tint-soft': `var(--${name}-soft)` };
}

/*
  Scrolls the page in step with a row as it opens. The page follows the growing panel just far enough
  to show all of it, and never past the point where the row itself reaches the top. A row above that
  folds away at the same time is absorbed, so the clicked row never jumps. Progress is read from the
  panel's own height, which keeps the scroll on the same curve as the CSS transition. Any other
  scrolling (by hand, or a jump to another section) takes over at once.
*/
function followRow(head, opening, closing) {
  if (!head || !head.offsetHeight || typeof window.requestAnimationFrame !== 'function') return;

  settleSmoothScroll();
  const root = document.documentElement;
  const top = head.getBoundingClientRect().top;
  const full = opening ? opening.scrollHeight : 0;
  const ceiling = (document.querySelector('.nav-container')?.getBoundingClientRect().bottom ?? 88) + 12;
  const room = top - ceiling;
  const overflow = top + head.offsetHeight + full + 24 - window.innerHeight;
  let travel = 0;
  if (room < 0) travel = room;
  else if (opening) travel = Math.max(0, Math.min(overflow, room));

  const anchoring = root.style.overflowAnchor;
  const gestures = ['wheel', 'touchmove', 'keydown'];
  let started = null;
  let released = false;
  let expected = window.scrollY;
  const release = () => { released = true; };

  root.style.overflowAnchor = 'none';
  gestures.forEach((name) => window.addEventListener(name, release, { passive: true }));

  const step = (now) => {
    if (started === null) started = now;
    if (Math.abs(window.scrollY - expected) > 2) released = true;

    /* Finished when both panels have arrived, however long the frames took. */
    const grown = opening ? opening.offsetHeight : 0;
    const settled = (!opening || grown >= full - 1) && (!closing || closing.offsetHeight < 1);
    const progress = full ? Math.min(1, grown / full) : 1;
    const drift = head.getBoundingClientRect().top - (top - travel * progress);
    if (!released && Math.abs(drift) > 0.01) {
      window.scrollBy({ top: drift, behavior: 'instant' });
      expected = window.scrollY;
    }
    if (!released && !settled && now - started < 4000) {
      window.requestAnimationFrame(step);
      return;
    }
    root.style.overflowAnchor = anchoring;
    gestures.forEach((name) => window.removeEventListener(name, release));
  };

  window.requestAnimationFrame(step);
}

/*
  One row open at a time. The rows that open and close share one duration, set from how far they have
  to travel.
*/
function useAccordion(initial = 0) {
  const [openIndex, setOpenIndex] = useState(initial);
  const listRef = useRef(null);

  const toggle = (index, event) => {
    const list = listRef.current;
    const opening = index !== openIndex;
    if (list) {
      const panels = list.querySelectorAll('.hm-reveal__inner');
      const travel = Math.max(
        opening ? panels[index]?.scrollHeight ?? 0 : 0,
        openIndex === null ? 0 : panels[openIndex]?.scrollHeight ?? 0,
      );
      const seconds = Math.min(0.44, Math.max(0.26, 0.2 + travel / 3200));
      list.style.setProperty('--acc-dur', `${seconds.toFixed(2)}s`);
      followRow(event?.currentTarget, opening ? panels[index] : null, openIndex === null ? null : panels[openIndex]);
    }
    setOpenIndex(opening ? index : null);
  };

  return { openIndex, toggle, listRef };
}

/* Only a mouse can rest on something: a tap would hold the hero's sentence still for good. */
const withMouse = (act) => (event) => {
  if (event.pointerType === 'mouse') act();
};

/*
  The hero's sentence. It turns through the live projects (how long each has run untouched, or
  that it has stopped) and, once the away switch has tripped, opens with how long Kerem has been
  gone. It is there from the first render; a last line still waiting for its check keeps its place
  empty. Each line fades in as it changes, and the sentence holds still while the pointer rests on
  it. The type is sized for the longest sentence, so nothing moves as it turns.
*/
function UnattendedTitle({ watch }) {
  const { lead, value, rest, pending } = watch.headline;
  const longest = (pick) => Math.max(...watch.lines.map((line) => pick(line).length));

  return (
    <h1
      className="hm-hero__title hm-claim"
      id="hm-title"
      style={{
        '--line-chars': Math.max(longest((line) => line.lead), longest((line) => line.rest)),
        '--chars': longest((line) => line.value),
      }}
      onPointerEnter={withMouse(() => watch.hold())}
      onPointerLeave={watch.release}
    >
      <span key={`lead:${lead}`}>{lead}</span>{' '}
      <strong key={`value:${value}`}>{value}</strong>
      {rest && <>{' '}<span key={`rest:${rest}`}>{rest}</span></>}
      {pending && <span aria-hidden="true" key="rest:pending">{'\u00a0'}</span>}
    </h1>
  );
}

const CHANGE_DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/*
  Every live project's two clocks (when its code last changed, when it last ran), and under them
  the away switch: a segment for each quiet day it still allows, and the sign of life that last
  reset it. The row of the project in the hero's sentence is marked; resting on a row, or moving
  the keyboard focus into it, turns the sentence to that project.
*/
function UnattendedCard({ watch, presence }) {
  const { standings, now } = watch;
  const live = standings.filter((project) => !project.down && !project.checking).length;
  /* Until every first check is in, the count would read as projects being down. */
  const counting = !standings.some((project) => project.down) && standings.some((project) => project.checking);
  const { sign, tripped, daysLeft } = presence;
  const seen = sign ? signWords(sign) : null;

  return (
    <div
      className="hm-watch"
      onPointerEnter={withMouse(() => watch.hold())}
      onPointerLeave={watch.release}
      onBlur={watch.release}
    >
      <div className="hm-watch__top">
        <span>Running unattended</span>
        <span className={`hm-watch__state${!counting && live < standings.length ? ' is-short' : ''}`}>
          <i aria-hidden="true" />
          {counting ? 'Checking' : `${live} of ${standings.length} live`}
        </span>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">Project</th>
            <th scope="col">Code untouched</th>
            <th scope="col">Last ran</th>
          </tr>
        </thead>
        <tbody>
          {standings.map((project) => {
            const untouched = project.untouched === null ? 'unknown' : spanWords(project.untouched);
            let lastRan = project.sinceRun === null ? 'unknown' : shortAgo(project.sinceRun);
            if (project.checking) lastRan = 'checking';
            if (project.down === 'unreachable') lastRan = 'no answer';
            if (project.down === 'stale' && project.sinceRun !== null) lastRan = `stopped ${shortAgo(project.sinceRun)}`;

            return (
              <tr
                className={project.down ? 'is-down' : undefined}
                aria-current={watch.headline.key === project.key ? 'true' : undefined}
                onPointerEnter={withMouse(() => watch.hold(project.key))}
                onFocus={() => watch.hold(project.key)}
                key={project.key}
              >
                <th scope="row"><Link to={project.to}>{project.name}</Link></th>
                <td>
                  {project.changedUrl
                    ? <a href={project.changedUrl} target="_blank" rel="noreferrer" title={`Last code change: ${CHANGE_DATE.format(now - project.untouched)}`}>{untouched}</a>
                    : untouched}
                </td>
                <td>{lastRan}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className={`hm-watch__switch${presence.ready ? ' is-ready' : ''}`}>
        <div className="hm-watch__top">
          <span>Away switch</span>
          <span className={`hm-watch__state${tripped ? ' is-short' : ''}`}>
            <i aria-hidden="true" />
            {tripped ? `Tripped after ${SWITCH_DAYS} quiet days` : `Trips after ${SWITCH_DAYS} quiet days`}
          </span>
        </div>
        <div
          className="hm-watch__meter"
          style={{ '--days': SWITCH_DAYS }}
          role="img"
          aria-label={tripped ? 'No days left: the switch has tripped' : `${daysLeft} of ${SWITCH_DAYS} days left`}
        >
          {Array.from({ length: SWITCH_DAYS }, (_, day) => (
            <i className={day < SWITCH_DAYS - daysLeft ? 'is-spent' : undefined} key={day} />
          ))}
        </div>
        <p>
          {seen ? (
            <>
              Kerem was last seen{' '}
              {sign.kind === 'listen' && <Link to="/spotify-brain">{seen}</Link>}
              {sign.kind !== 'listen' && sign.url && <a href={sign.url} target="_blank" rel="noreferrer">{seen}</a>}
              {sign.kind !== 'listen' && !sign.url && seen}
              , {whenWords(sign.time, now)}.
            </>
          ) : 'No sign of life has reached this page yet.'}
          {tripped && ' The sky stays dark until the next sign.'}
        </p>
      </div>
    </div>
  );
}

function HeroNote({ telemetry, down }) {
  const { quantfusion, spotify, marketRadar } = telemetry;
  /* A source that is down has no current output, whatever it last said. */
  const regime = !down.quantfusion && quantfusion.regime?.regime;
  const mood = !down.spotify && spotify.data?.next_prediction?.mood_label;
  const market = !down.marketRadar && marketRadar.snapshot?.macroConditions?.label;
  const waiting = (source) => (source.status === 'checking' ? 'checking' : null);
  const available = Number(Boolean(regime)) + Number(Boolean(mood)) + Number(Boolean(market));

  return (
    <div className="hm-note">
      <div className="hm-note__top">
        <span>Live note</span>
        <span>Updates every minute</span>
      </div>
      <p>
        QuantFusion reports{' '}
        <Link to="/quantfusion">{regime || waiting(quantfusion) || 'no regime'}</Link>.
        {' '}Spotify Brain predicts{' '}
        <Link to="/spotify-brain">{mood ? mood.toLowerCase() : waiting(spotify) || 'no mood'}</Link>.
        {' '}Market Radar has{' '}
        <Link to="/market-radar">{market ? market.toLowerCase() : waiting(marketRadar) || 'no current read'}</Link>.
      </p>
      <div className="hm-note__meta">
        <span>{available} of {LIVE_DATA_SOURCE_COUNT} sources</span>
        <a href="#live">Full note <ArrowDown size={13} aria-hidden="true" /></a>
      </div>
    </div>
  );
}

function SkyChip({ sky, clock, isLive, isHeld, onCycle }) {
  const Icon = sky.tone === 'dark' ? Moon : Sun;
  const moonName = sky.moon.name.toLowerCase();
  const follows = isHeld
    ? 'The away switch has tripped, so the sky is held at night.'
    : 'The sky follows your local time.';

  return (
    <button
      className="hm-pill hm-sky"
      type="button"
      onClick={onCycle}
      title="Preview dawn, noon, dusk and night"
      aria-label={`${follows} Showing ${sky.label.toLowerCase()}, ${clock}, ${moonName}. Press to preview another time of day.`}
    >
      <span className="hm-sky__name">
        <Icon size={16} aria-hidden="true" />
        <span>
          {isHeld ? 'Held at night' : isLive ? 'Your sky' : 'Preview'}
          <small>{isHeld ? moonName : `${clock} · ${moonName}`}</small>
        </span>
      </span>
      <strong>{sky.label}</strong>
    </button>
  );
}

function LiveSurfaceLauncher() {
  return (
    <div className="hm-surfaces__index">
      <div className="hm-surfaces__head">
        <span><i aria-hidden="true" />Live projects</span>
        <span>{LIVE_SURFACES.length} live</span>
      </div>
      <ol>
        {LIVE_SURFACES.map((surface, index) => (
          <li key={surface.to} style={tintStyle(index)}>
            <Link className="hm-surface" to={surface.to}>
              <span className="hm-surface__index">{surface.index}</span>
              <strong>{surface.name}</strong>
              <small>{surface.description}</small>
              <span className="hm-surface__go">
                <span>Open</span>
                <ArrowUpRight aria-hidden="true" size={18} strokeWidth={1.8} />
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* Counts the seconds by itself, so the rest of the page is left alone. */
function SourceTimes({ regimeAt, spotifyAt, radarAt }) {
  const now = useLiveClock();
  return (
    <div>
      <span>QuantFusion · {formatDataAge(regimeAt, now)}</span>
      <span>Spotify Brain · {formatDataAge(spotifyAt, now)}</span>
      <span>Market Radar · {formatDataAge(radarAt, now)}</span>
      <span>Written {formatSourceTime(now)}</span>
    </div>
  );
}

function MachineNoteView({ quantfusion, spotifyData, marketRadarSnapshot, currentSources }) {
  const regime = quantfusion.regime?.regime;
  const mood = spotifyData.next_prediction?.mood_label;
  const marketConditions = marketRadarSnapshot?.macroConditions;
  return (
    <div className="rp-machine-note">
      <span className="rp-machine-note__label">Latest outputs</span>
      <p>
        QuantFusion reports{' '}
        <Link to="/quantfusion">{regime ? `${regime} (${asPercent(quantfusion.regime?.confidence)})` : 'no current regime'}</Link>.
        {' '}Spotify Brain predicts{' '}
        <Link to="/spotify-brain">{mood ? `${mood.toLowerCase()} (${asPercent(spotifyData.next_prediction?.confidence)})` : 'no current mood'}</Link>.
        {' '}Market Radar reads{' '}
        <Link to="/market-radar">
          {marketConditions
            ? `${marketConditions.label.toLowerCase()} (${Math.round(marketConditions.score)}/100)`
            : 'no current market read'}
        </Link>.
        {' '}{currentSources === LIVE_DATA_SOURCE_COUNT
          ? 'All three sources are available.'
          : `${currentSources} of ${LIVE_DATA_SOURCE_COUNT} sources are available.`}
      </p>
      <SourceTimes
        regimeAt={quantfusion.regime?.ts}
        spotifyAt={spotifyData.generated_at}
        radarAt={marketRadarSnapshot?.generatedAt}
      />
    </div>
  );
}

function LiveOperations({ telemetry }) {
  /* Freshness is measured in hours, so a look at the clock once a minute is plenty. */
  const now = useLiveClock(60000);
  const { quantfusion, spotify, marketRadar, refresh } = telemetry;
  const spotifyData = spotify.data || {};
  const marketRadarSnapshot = marketRadar.snapshot;
  const quantfusionLive = ['operational', 'degraded', 'refreshing'].includes(quantfusion.status)
    && Boolean(quantfusion.lastChecked);
  const spotifyPublished = ['published', 'refreshing'].includes(spotify.status)
    && Boolean(spotify.data);
  const marketRadarPublished = ['published', 'refreshing'].includes(marketRadar.status)
    && Boolean(marketRadarSnapshot);
  const currentSources = Number(quantfusionLive)
    + Number(spotifyPublished)
    + Number(marketRadarPublished);

  const spotifyGeneratedAt = parseMachineTime(spotifyData.generated_at);
  const spotifyAgeHours = spotifyGeneratedAt
    ? Math.max(0, (now.getTime() - spotifyGeneratedAt.getTime()) / 3600000)
    : Infinity;
  const spotifyFreshness = spotifyPublished
    ? (spotifyAgeHours <= 1 ? 100 : spotifyAgeHours <= 24 ? 84 : spotifyAgeHours <= 72 ? 56 : 24)
    : 0;
  const marketRadarGeneratedAt = parseMachineTime(marketRadarSnapshot?.generatedAt);
  const marketRadarAgeHours = marketRadarGeneratedAt
    ? Math.max(0, (now.getTime() - marketRadarGeneratedAt.getTime()) / 3600000)
    : Infinity;
  const marketRadarFreshness = marketRadarPublished
    ? (marketRadarAgeHours <= 1 ? 100 : marketRadarAgeHours <= 24 ? 84 : marketRadarAgeHours <= 72 ? 56 : 24)
    : 0;
  const freshness = Math.round(
    ((quantfusionLive ? 100 : 0) + spotifyFreshness + marketRadarFreshness)
      / LIVE_DATA_SOURCE_COUNT,
  );

  return (
    <section className="hm-live" id="live" aria-labelledby="live-heading">
      <div className="hm-wrap">
        <SectionHead
          headingId="live-heading"
          number="02"
          name="Live note"
          meta={`${currentSources} of ${LIVE_DATA_SOURCE_COUNT} sources live`}
        />

        <div className="hm-live__grid">
          <div className="hm-live__note">
            <div className="hm-live__strip">
              <span><Radio size={13} aria-hidden="true" />From the live projects</span>
              <span>Updates every 60s</span>
            </div>

          <div
            className="hm-live__body"
            id="live-note"
            role="region"
            aria-label="Latest outputs from the live projects"
          >
            <MachineNoteView
              quantfusion={quantfusion}
              spotifyData={spotifyData}
              marketRadarSnapshot={marketRadarSnapshot}
              currentSources={currentSources}
            />
          </div>
          </div>

          <aside className="hm-live__side">
            <span className="hm-label">Live data · {LIVE_DATA_SOURCE_COUNT} sources</span>
            <h3>Latest readings.</h3>
            <p>
              Latest public outputs from QuantFusion, Spotify Brain, and Market Radar. Updated every 60 seconds.
            </p>

            <div className="hm-live__controls">
              <button type="button" onClick={refresh}>
                <RefreshCw size={14} aria-hidden="true" />Refresh data
              </button>
              <Link to="/quantfusion">QuantFusion <ArrowUpRight size={13} aria-hidden="true" /></Link>
              <Link to="/spotify-brain">Spotify Brain <ArrowUpRight size={13} aria-hidden="true" /></Link>
              <Link to="/market-radar">Market Radar <ArrowUpRight size={13} aria-hidden="true" /></Link>
            </div>

            <div className="hm-freshness">
              <div>
                <span>Data freshness</span>
                <span>{freshness}%</span>
              </div>
              <div className="hm-freshness__bar" aria-hidden="true">
                {Array.from({ length: 20 }, (_, index) => (
                  <i className={index < Math.round(freshness / 5) ? 'active' : ''} key={index} />
                ))}
              </div>
              <p>
                {currentSources} of {LIVE_DATA_SOURCE_COUNT} sources up to date.
                <span>
                  QuantFusion {quantfusion.error || 'ok'} · Spotify Brain {spotify.error || 'ok'} · Market Radar {marketRadar.error || 'ok'}
                </span>
              </p>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

function SystemRow({ project, index, open, onSelect, detailId }) {
  const state = projectState(project);

  return (
    <button
      className="hm-system"
      type="button"
      aria-expanded={open}
      aria-controls={detailId}
      onClick={onSelect}
    >
      <span className="hm-system__pid">{pad(index + 1)}</span>
      <span className="hm-system__identity">
        <strong>{processName(project.title)}</strong>
        <span>{project.title.includes(' - ') ? project.title.split(' - ').slice(1).join(' - ') : 'Project'}</span>
      </span>
      <span className={`hm-system__state ${state.signal ? 'hm-system__state--signal' : ''}`}>
        <span aria-hidden="true">{state.glyph}</span>
        {state.label}
      </span>
      <ChevronDown className="hm-system__toggle" aria-hidden="true" size={20} strokeWidth={1.8} />
    </button>
  );
}

/* The detail lives inside its own open row, which already carries the title. */
function SystemDetail({ project, detailId }) {
  const links = project.links || [];
  const liveLink = links.find((link) => link.type === 'internal');
  /* The live page gets the button, so it is not listed a second time as a text link. */
  const otherLinks = links.filter((link) => link !== liveLink);

  return (
    <article className="hm-detail" id={detailId} aria-label={project.title}>
      <div className="hm-detail__main">
        <span className="hm-label">Highlights</span>
        <ol className="hm-detail__statements">
          {project.description.map((point, pointIndex) => (
            <li key={`${project.title}-${pointIndex}`}>
              <span>{pad(pointIndex + 1)}</span>
              <p>{point}</p>
            </li>
          ))}
        </ol>
      </div>

      {links.length > 0 && (
        <div className="hm-detail__actions">
          {liveLink && (
            <Link
              className="hm-btn hm-btn--solid"
              to={liveLink.url}
              aria-label={`Open ${processName(project.title)} live dashboard`}
            >
              <i aria-hidden="true" />Open live
              <ArrowUpRight aria-hidden="true" size={15} strokeWidth={1.8} />
            </Link>
          )}
          {otherLinks.map((link) => <ProjectLink link={link} key={link.url} />)}
        </div>
      )}
    </article>
  );
}

function SystemsCatalogue() {
  const { openIndex, toggle, listRef } = useAccordion(0);

  return (
    <div className="hm-catalogue">
      <ol className="hm-catalogue__list" ref={listRef}>
        {projects.map((project, index) => {
          const open = openIndex === index;
          const detailId = `system-detail-${index}`;
          return (
            <li className={open ? 'is-open' : ''} style={tintStyle(index)} key={project.title}>
              <SystemRow
                project={project}
                index={index}
                open={open}
                detailId={detailId}
                onSelect={(event) => toggle(index, event)}
              />
              <Reveal open={open}>
                <SystemDetail project={project} detailId={detailId} />
              </Reveal>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ExperienceDescription({ point }) {
  if (typeof point === 'string') return <>{point}</>;

  return (
    <>
      {point.text}
      <a href={point.link.url} target="_blank" rel="noreferrer">{point.link.text}</a>
      {point.suffix}
    </>
  );
}

function RecordEntry({ job, index, open, onToggle }) {
  const bodyId = `role-detail-${index}`;

  return (
    <div className={`hm-role ${open ? 'is-open' : ''}`} style={tintStyle(index)}>
      <button
        className="hm-role__head"
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={onToggle}
      >
        <span className="hm-role__period">{job.period}</span>
        <span className="hm-role__company">
          <strong>{job.company}</strong>
          <span>{job.position}</span>
        </span>
        <span className="hm-role__index">{pad(index + 1)}</span>
        <ChevronDown aria-hidden="true" size={20} strokeWidth={1.8} />
      </button>
      <Reveal open={open}>
        <div className="hm-role__body" id={bodyId}>
          <ul>
            {job.description.map((point, pointIndex) => (
              <li key={`${job.company}-${pointIndex}`}>
                <ExperienceDescription point={point} />
              </li>
            ))}
          </ul>
          {job.companyUrl && (
            <a className="rp-text-link" href={job.companyUrl} target="_blank" rel="noreferrer">
              Company site <ArrowUpRight aria-hidden="true" size={13} />
            </a>
          )}
        </div>
      </Reveal>
    </div>
  );
}

function RoleList() {
  const { openIndex, toggle, listRef } = useAccordion(0);

  return (
    <div className="hm-roles" ref={listRef}>
      {experience.map((job, index) => (
        <RecordEntry
          job={job}
          index={index}
          open={openIndex === index}
          onToggle={(event) => toggle(index, event)}
          key={`${job.company}-${job.period}`}
        />
      ))}
    </div>
  );
}

/*
  The contact form is delivered by Web3Forms. This key says which inbox it goes to. It is not a
  secret: Web3Forms means it to sit in the page.
*/
const CONTACT_FORM_KEY = '1204b877-135d-4f95-b9a3-1a9cee93a942';

function ContactConsole() {
  const [formStatus, setFormStatus] = useState('idle');

  const submitMessage = async (event) => {
    event.preventDefault();
    setFormStatus('sending');
    const form = event.currentTarget;

    const message = new FormData(form);
    message.append('access_key', CONTACT_FORM_KEY);

    try {
      const response = await fetch('https://api.web3forms.com/submit', { method: 'POST', body: message });
      const result = await response.json();
      /* A reply that is not a success means nothing was delivered, so say so. */
      if (!result.success) throw new Error(result.message);
      form.reset();
      setFormStatus('sent');
    } catch (error) {
      setFormStatus('error');
    }
  };

  return (
    <div className="hm-contact__grid">
      <div className="hm-contact__copy">
        <p className="hm-contact__lead">Send a brief. Get a human response.</p>
        <p>
          Open to AI engineering, ML systems, product infrastructure, and
          technically ambitious collaborations.
        </p>
        <div className="hm-contact__links">
          <a href="mailto:yilmazkeremburak@gmail.com"><Mail size={16} aria-hidden="true" />yilmazkeremburak@gmail.com</a>
          <a href="tel:+905313792891"><Phone size={16} aria-hidden="true" />+90 (531) 379 28 91</a>
          <span><MapPin size={16} aria-hidden="true" />Istanbul, Turkey</span>
          <a href="https://github.com/keremburakyilmaz" target="_blank" rel="noreferrer"><Github size={16} aria-hidden="true" />GitHub</a>
          <a href="https://linkedin.com/in/keremburakyilmaz" target="_blank" rel="noreferrer"><Linkedin size={16} aria-hidden="true" />LinkedIn</a>
        </div>
      </div>

      <form className="hm-form" onSubmit={submitMessage}>
        <input type="hidden" name="subject" value="New Portfolio Message" />
        <input type="hidden" name="from_name" value="Portfolio contact form" />
        {/* A trap for spam bots: people never see or tick it. */}
        <input type="checkbox" name="botcheck" hidden tabIndex={-1} autoComplete="off" />

        <label>
          <span>Name</span>
          <input name="name" type="text" placeholder="Your name" required />
        </label>
        <label>
          <span>Email</span>
          <input name="email" type="email" placeholder="you@company.com" required />
        </label>
        <label>
          <span>Message</span>
          <textarea name="message" rows="4" placeholder="What are we building?" required />
        </label>

        <button type="submit" disabled={formStatus === 'sending'}>
          <span>
            {formStatus === 'sending' ? 'Sending' : 'Send message'}
          </span>
          <ArrowUpRight aria-hidden="true" size={18} />
        </button>
        <p className={`hm-form__status hm-form__status--${formStatus}`} aria-live="polite">
          {formStatus === 'sent' && <><Check size={14} aria-hidden="true" /> Message sent. I will reply by email.</>}
          {formStatus === 'error' && 'Sending failed. Use the email link instead.'}
        </p>
      </form>
    </div>
  );
}

/*
  These take no props, so they sit out the page's own re-renders (the sky's clock, each live-data
  update) instead of rebuilding every row.
*/
const Launcher = memo(LiveSurfaceLauncher);
const Catalogue = memo(SystemsCatalogue);
const Roles = memo(RoleList);
const Contact = memo(ContactConsole);
const Somewhere = memo(SomewhereInterlude);
const MinorOmen = memo(MinorOmenInterlude);

/* Links to a section of this page glide there quickly. The skip link keeps the browser's own jump. */
function glideToSection(event) {
  const link = event.target.closest?.('a[href^="#"]:not(.hm-skip)');
  if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
  const target = document.getElementById(link.getAttribute('href').slice(1));
  if (!target) return;
  event.preventDefault();
  window.history.replaceState(null, '', link.getAttribute('href'));
  glideToElement(target);
}

export default function RunningPortfolio() {
  const telemetry = useLiveSurfaceTelemetry();
  const presence = usePresence(telemetry.spotify);
  const watch = useUnattended(telemetry, presence);
  const { sky, cycle, isLive, isHeld, clock } = useSky({ asleep: presence.tripped });

  return (
    <div className="hm" id="top" style={sky.vars} data-sky-tone={sky.tone} onClick={glideToSection}>
      <a className="hm-skip" href="#projects">Skip to projects</a>

      <main className="hm-main">
        <section className="hm-hero hm-scene" aria-labelledby="hm-title">
          <Landscape
            phase={sky.moon.phase}
            illumination={sky.moon.illumination}
            litOnLeft={sky.moon.litOnLeft}
            starry={sky.palette.stars > 0.01}
          />

          <div className="hm-wrap hm-hero__grid">
            <div className="hm-hero__copy">
              <p className="hm-hero__kicker">
                <span>AI + Systems Engineering</span>
                <span>Istanbul</span>
              </p>
              <UnattendedTitle watch={watch} />
              <p className="hm-hero__statement">
                I build systems that keep running after I close the laptop.
                Production AI, ML pipelines, financial intelligence backends, and
                product infrastructure.
              </p>
              <div className="hm-hero__actions">
                <a className="hm-btn hm-btn--solid" href="#projects">See projects <ArrowDown size={16} aria-hidden="true" /></a>
                <a className="hm-btn" href={`${resumePdf}?v=1`} target="_blank" rel="noreferrer">Read CV <ArrowUpRight size={16} aria-hidden="true" /></a>
              </div>
            </div>

            <div className="hm-hero__side">
              <UnattendedCard watch={watch} presence={presence} />
              <HeroNote telemetry={telemetry} down={watch.down} />
              <SkyChip sky={sky} clock={clock} isLive={isLive} isHeld={isHeld} onCycle={cycle} />
            </div>
          </div>
        </section>

        <section className="hm-surfaces deep-panel" aria-label="Live projects">
          <div className="hm-wrap">
            <Launcher />
          </div>
        </section>

        <section className="hm-systems" id="projects" aria-labelledby="projects-heading">
          <div className="hm-wrap">
            <SectionHead headingId="projects-heading" number="01" name="Projects" meta={`${projects.length} projects · select one`} />
            <p className="hm-intro">
              Deployed products, open-source code and documented builds. Each label
              says what you can open from here.
            </p>
            <Catalogue />
          </div>
        </section>

        <LiveOperations telemetry={telemetry} />

        <div className="hm-interlude">
          <div className="hm-wrap">
            <Somewhere />
          </div>
        </div>

        <section className="hm-record" id="experience" aria-labelledby="experience-heading">
          <div className="hm-wrap">
            <SectionHead headingId="experience-heading" number="03" name="Experience" meta={`${experience.length} roles · ${education.length} education`} />
            <p className="hm-intro">
              Where I have worked, most recent first. Open a row for the details.
            </p>

            <Roles />

            <div className="hm-credentials">
              <div className="hm-education">
                <span className="hm-label">Education</span>
                <div className="hm-arches">
                  {education.map((item, index) => (
                    <article style={tintStyle(index + 1)} key={`${item.institution}-${item.degree}`}>
                      <span>{pad(index + 1)}</span>
                      <strong>{item.degree}</strong>
                      <p>{item.institution}</p>
                      <small>{item.period}</small>
                      {item.description && <em>{item.description}</em>}
                    </article>
                  ))}
                </div>
              </div>

              {/* Kept in the page but not shown. */}
              <div className="hm-capabilities" hidden>
                <span className="hm-label">Skills · {skills.length}</span>
                <ul>
                  {skills.map((skill, index) => (
                    <li style={tintStyle(index)} key={skill}><i aria-hidden="true">{pad(index + 1)}</i> {skill}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <div className="hm-interlude">
          <div className="hm-wrap">
            <MinorOmen />
          </div>
        </div>

        <section className="hm-contact" id="contact" aria-labelledby="contact-heading">
          <div className="hm-wrap">
            <SectionHead headingId="contact-heading" number="04" name="Get in touch" meta="I reply by email" />
            <Contact />
          </div>
        </section>
      </main>

      <footer className="hm-footer deep-panel">
        <div className="hm-wrap">
          <a href="#top">Return to top <ArrowUpRight size={14} aria-hidden="true" /></a>
        </div>
      </footer>
    </div>
  );
}
