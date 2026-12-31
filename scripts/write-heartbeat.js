/*
  Refreshes the away switch's starting point, src/presence/heartbeat.json, from what this checkout
  already holds: the newest played track in the Spotify data and, when a person made it, the newest
  commit. The page looks for newer signs itself; this is what it shows until those answers arrive,
  and what it falls back on when they cannot be reached.

  It runs on the deploy build only, so a build on a laptop never leaves the file changed. Pass
  --force to run it anywhere. It never fails the build.
*/
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const target = path.join(root, 'src/presence/heartbeat.json');

const timeOf = (sign) => Date.parse(sign.at);
const newest = (signs) => signs
  .filter((sign) => Number.isFinite(timeOf(sign)))
  .sort((a, b) => timeOf(b) - timeOf(a))[0];

function lastPlayed() {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'src/assets/dashboard_data.json'), 'utf8'));
  const played = data.recently_played && data.recently_played[0];
  if (!played || !played.played_at) return null;
  return {
    kind: 'listen',
    at: new Date(played.played_at).toISOString(),
    track: played.track_name,
    artist: played.artist_name,
  };
}

/* The newest commit, unless one of the scheduled jobs made it. */
function lastPush() {
  const [author, at] = execFileSync('git', ['log', '-1', '--format=%an%x09%cI'], { cwd: root, encoding: 'utf8' })
    .trim()
    .split('\t');
  if (!at || /\[bot\]|github-actions/i.test(author)) return null;
  return { kind: 'push', at: new Date(at).toISOString(), repo: 'personal-website' };
}

function attempt(read) {
  try {
    return read();
  } catch (error) {
    return null;
  }
}

function main() {
  if (process.env.GITHUB_ACTIONS !== 'true' && !process.argv.includes('--force')) return;

  const known = attempt(() => JSON.parse(fs.readFileSync(target, 'utf8')).signs) || [];
  const found = [...known, attempt(lastPlayed), attempt(lastPush)].filter(Boolean);
  const signs = ['listen', 'push']
    .map((kind) => newest(found.filter((sign) => sign.kind === kind)))
    .filter(Boolean);

  fs.writeFileSync(target, `${JSON.stringify({ signs }, null, 2)}\n`);
  console.log(`heartbeat: ${signs.map((sign) => `${sign.kind} ${sign.at}`).join(', ') || 'no signs found'}`);
}

try {
  main();
} catch (error) {
  console.warn(`heartbeat not refreshed: ${error.message}`);
}
