import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const APP_VERSION = 'v2.7';

function runGit(cmd) {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

const commit = runGit('git rev-parse --short HEAD') || 'dev';
const iso = runGit('git log -1 --format=%cI') || new Date().toISOString();
const dt = new Date(iso);

const datePart = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  day: 'numeric',
  month: 'short',
  year: 'numeric'
}).format(dt);

const timePart = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
}).format(dt);

const payload = {
  version: APP_VERSION,
  commit,
  lastUpdatedIso: dt.toISOString(),
  lastUpdatedThai: `${datePart} ${timePart} น.`
};

const outPath = resolve(process.cwd(), 'data/version.json');
writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
console.log(`VERSION_BUILT | version=${payload.version} commit=${payload.commit} updated="${payload.lastUpdatedThai}"`);
