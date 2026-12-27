// Decides, without anybody, which engine is built next. Run by .github/workflows/watch.yml.
//
// What is followed:
//   - the long version of Chromium (the "Extended" channel), which gets security fixes for months;
//   - the two newest branches already built here: the browser may still be on the older one.
// What is built: the newest official CEF of such a branch, when its Chromium is newer than the one
// built here. A CEF with the same Chromium only has changes of CEF's own and waits for the next one.
//
// A build that failed is carried on from where it stopped, up to ATTEMPTS times, then an issue asks
// for a look. A finished engine is announced by an issue too: GitHub mails both to the owner.
//
//   node scripts/watch.mjs             does it
//   node scripts/watch.mjs --dry-run   only says what it would do
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const PLATFORM = 'windows64';
const ATTEMPTS = 4;
const INDEX = 'https://cef-builds.spotifycdn.com/index.json';
const EXTENDED = 'https://chromiumdash.appspot.com/fetch_releases?channel=Extended&platform=Windows&num=30';
const READY = 'Готов движок ', STUCK = 'Не собирается движок ';

/** "160.1.0+g2ac1e63+chromium-160.0.8195.19", or null for anything else: it ends up in commands. */
export function parse(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)\+g[0-9a-f]+\+chromium-(\d+)\.0\.(\d+)\.(\d+)$/.exec(version);
  return m && { version, cef: [+m[1], +m[2], +m[3]], milestone: +m[4], branch: +m[5], patch: +m[6] };
}

export const newer = (a, b) => a.branch - b.branch || a.patch - b.patch || a.cef[0] - b.cef[0] || a.cef[1] - b.cef[1] || a.cef[2] - b.cef[2];
const last = list => [...list].sort(newer).at(-1);

/** The versions that should exist here: one for each branch followed, newest branch first. */
export function wanted(official, extended, built) {
  const branches = new Set([...new Set(built.map(v => v.branch))].sort((a, b) => b - a).slice(0, 2));
  const long = last(official.filter(v => v.milestone === extended));
  // Never back to an older branch than the one built last.
  if (long && long.branch > Math.max(0, ...branches)) branches.add(long.branch);
  return [...branches].sort((a, b) => b - a).map(b => last(official.filter(v => v.branch === b))).filter(Boolean);
}

/** What to do now. `runs`, newest first: { id, url, version, status, conclusion, attempt }. */
export function decide({ official, extended, built, runs, issues }) {
  const todo = [];
  const asked = title => issues.some(i => i.title === title);
  for (const want of wanted(official, extended, built)) {
    if (built.some(v => v.branch === want.branch && v.patch >= want.patch)) continue;
    const same = runs.filter(r => parse(r.version)?.branch === want.branch);
    const active = same.find(r => r.status !== 'completed');
    if (active) { todo.push({ do: 'wait', version: active.version, url: active.url }); continue; }
    const before = same.find(r => r.version === want.version);
    if (!before) { todo.push({ do: 'start', version: want.version }); continue; }
    // Stopped by a person: left alone. A success without a release: its publishing failed.
    if (before.conclusion === 'cancelled') { todo.push({ do: 'leave', version: want.version, url: before.url }); continue; }
    if (before.conclusion !== 'startup_failure' && before.conclusion !== 'success' && before.attempt < ATTEMPTS) {
      todo.push({ do: 'retry', version: want.version, id: before.id, attempt: before.attempt + 1 });
    } else if (!asked(STUCK + want.version)) {
      todo.push({ do: 'stuck', version: want.version, url: before.url });
    }
  }
  // Only what a run of this watcher built: the engines from before it are in the browser already.
  const ready = last(built.filter(v => runs.some(r => r.version === v.version)));
  if (ready && !asked(READY + ready.version)) todo.push({ do: 'announce', version: ready.version });
  return todo;
}

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
const say = text => { console.log(text); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n\n'); };

async function json(url) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`${r.status}`);
      return await r.json();
    } catch (e) {
      if (i === 4) throw new Error(`${url}: ${e.message}`);
      await new Promise(r => setTimeout(r, 5000 * i));
    }
  }
}

function issue(repo, title, body, old) {
  const owner = repo.split('/')[0];
  const url = gh('issue', 'create', '-R', repo, '--title', title, '--body', `@${owner}\n\n${body}`);
  // Only the watcher's own issues, the older ones of the same kind.
  for (const i of old) gh('issue', 'close', String(i.number), '-R', repo, '--comment', `Есть новее: ${url}`);
  return url;
}

async function main() {
  const dry = process.argv.includes('--dry-run');
  const repo = process.env.GITHUB_REPOSITORY || 'NEXTSINT/AeroBrowser-engine';
  const official = (await json(INDEX))[PLATFORM].versions.map(v => parse(v.cef_version)).filter(Boolean);
  if (!official.length) throw new Error('The CEF index has no version that is understood here.');
  // Without this list the branches known already are still followed.
  const extended = await json(EXTENDED).then(l => Math.max(...l.map(r => r.milestone)), e => (say(`::warning::${e.message}`), 0));
  const releases = JSON.parse(gh('api', `repos/${repo}/releases?per_page=100`));
  const built = releases.filter(r => !r.draft && r.assets.some(a => a.name.endsWith(`_${PLATFORM}_minimal.tar.bz2`))).map(r => parse(r.tag_name)).filter(Boolean);
  const runs = JSON.parse(gh('api', `repos/${repo}/actions/workflows/build.yml/runs?per_page=100`)).workflow_runs
    .map(r => ({ id: r.id, url: r.html_url, version: /^CEF (\S+) /.exec(r.display_title)?.[1] ?? '', status: r.status, conclusion: r.conclusion, attempt: r.run_attempt }));
  const issues = JSON.parse(gh('api', `repos/${repo}/issues?state=all&per_page=100`)).filter(i => !i.pull_request && i.user.login === 'github-actions[bot]');

  say(`Долгая версия Chromium: ${extended || 'не удалось узнать'}. Собрано здесь: ${built.map(v => v.version).join(', ') || 'ничего'}.`);
  const todo = decide({ official, extended, built, runs, issues });
  if (!todo.length) say('Новее собранного ничего нет.');
  for (const t of todo) {
    const v = parse(t.version), open = kind => issues.filter(i => i.state === 'open' && i.title.startsWith(kind));
    if (t.do === 'wait') say(`Уже собирается: ${t.version}, ${t.url}`);
    if (t.do === 'leave') say(`Остановлено вручную, не трогается: ${t.version}, ${t.url}`);
    if (t.do === 'start') {
      say(`Новая версия, запускается сборка: **${t.version}**`);
      if (dry) continue;
      if (readFileSync('CEF_VERSION', 'utf8').trim() !== t.version) {
        writeFileSync('CEF_VERSION', t.version + '\n');
        execFileSync('git', ['commit', '-q', '-m', `Движок ${t.version}`, 'CEF_VERSION'], { stdio: 'inherit' });
        execFileSync('git', ['push', '-q', 'origin', 'HEAD:main'], { stdio: 'inherit' });
      }
      gh('workflow', 'run', 'build.yml', '-R', repo, '--ref', 'main', '-f', `platforms=${PLATFORM}`, '-f', `cef_version=${t.version}`);
    }
    if (t.do === 'retry') {
      say(`Сборка ${t.version} прервалась, продолжается с того же места, попытка ${t.attempt} из ${ATTEMPTS}.`);
      if (!dry) gh('api', '-X', 'POST', `repos/${repo}/actions/runs/${t.id}/rerun-failed-jobs`);
    }
    if (t.do === 'stuck') {
      say(`Сборка ${t.version} не получается: ${t.url}`);
      if (!dry) issue(repo, STUCK + t.version, `Сама сборка не справилась, нужен взгляд человека: ${t.url}\n\nВ браузере напиши Claude: «посмотри, почему не собирается движок».`, open(STUCK));
    }
    if (t.do === 'announce') {
      say(`Готов движок ${t.version}.`);
      if (!dry) issue(repo, READY + t.version, `Chromium ${v.milestone}.0.${v.branch}.${v.patch} с H.264 и AAC собран и лежит в [релизах](https://github.com/${repo}/releases/tag/${encodeURIComponent(t.version)}).\n\nЧтобы он попал к людям, открой Claude в папке браузера и напиши: «обнови движок». Перед выпуском Claude всё проверит и спросит.`, [...open(READY), ...open(STUCK)]);
    }
  }

  // GitHub switches schedules off in a public repository that nobody touched for 60 days.
  const quiet = (Date.now() - new Date(gh('api', `repos/${repo}/commits/main`, '--jq', '.commit.committer.date'))) / 864e5;
  if (quiet > 40 && !dry) gh('api', '-X', 'PUT', `repos/${repo}/actions/workflows/watch.yml/enable`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
