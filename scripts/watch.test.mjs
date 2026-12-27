// node --test scripts/watch.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide, parse, wanted } from './watch.mjs';

const V = (cef, chromium) => `${cef}+gabc1234+chromium-${chromium}`;
const v158 = V('158.0.7', '158.0.8127.108'), v160 = V('160.1.0', '160.0.8195.19'), v160b = V('160.1.3', '160.0.8195.44'), v164 = V('164.0.2', '164.0.8300.12');
const all = [V('150.0.26', '150.0.7871.323'), v160, V('156.0.35', '156.0.8078.149'), v158, V('158.0.3', '158.0.8127.18')].map(parse);
const run = (version, conclusion, attempt = 1, id = 7) => ({ id, url: 'u', version, status: conclusion ? 'completed' : 'in_progress', conclusion, attempt });
const now = (o = {}) => decide({ official: all, extended: 160, built: [parse(v158)], runs: [], issues: [], ...o }).map(t => `${t.do} ${t.version}`);

test('only real versions are understood', () => {
  assert.equal(parse('160.1.0+g2ac1e63+chromium-160.0.8195.19').patch, 19);
  for (const bad of ['', 'v1', '160.1.0+g2ac1e63+chromium-160.0.8195.19; rm -rf /', '$(x)+g1+chromium-1.0.1.1', '160.1.0+g2ac1e63+chromium-160.0.8195.19\n']) assert.equal(parse(bad), null, bad);
});
test('a new long version is built, others are not', () => assert.deepEqual(now(), [`start ${v160}`]));
test('the first build of all', () => assert.deepEqual(now({ built: [] }), [`start ${v160}`]));
test('nothing twice', () => assert.deepEqual(now({ built: [v158, v160].map(parse) }), []));
test('a build under way is waited for', () => assert.deepEqual(now({ runs: [run(v160)] }), [`wait ${v160}`]));
test('a newer one waits for the older of its branch, then starts', () => {
  const official = [...all, parse(v160b)];
  assert.deepEqual(now({ official, runs: [run(v160)] }), [`wait ${v160}`]);
  assert.deepEqual(now({ official, runs: [run(v160, 'success')], built: [v158, v160].map(parse), issues: [{ title: `Готов движок ${v160}` }] }), [`start ${v160b}`]);
});
test('a failed older build does not hold a newer version back', () => assert.deepEqual(now({ official: [...all, parse(v160b)], runs: [run(v160, 'failure', 4)] }), [`start ${v160b}`]));
test('a failure is carried on, four times at most, then a person is asked once', () => {
  assert.deepEqual(now({ runs: [run(v160, 'failure')] }), [`retry ${v160}`]);
  assert.deepEqual(now({ runs: [run(v160, 'timed_out', 3)] }), [`retry ${v160}`]);
  assert.deepEqual(now({ runs: [run(v160, 'failure', 4)] }), [`stuck ${v160}`]);
  assert.deepEqual(now({ runs: [run(v160, 'failure', 4)], issues: [{ title: `Не собирается движок ${v160}` }] }), []);
});
test('what a person stopped stays stopped', () => assert.deepEqual(now({ runs: [run(v160, 'cancelled')] }), [`leave ${v160}`]));
test('a CEF with the same Chromium is not worth a build', () => assert.deepEqual(now({ official: [...all, parse(V('160.1.2', '160.0.8195.19'))], built: [v158, v160].map(parse) }), []));
test('the branch before the last still gets its fixes', () => {
  const more = V('158.0.9', '158.0.8127.140');
  assert.deepEqual(now({ official: [...all, parse(more)], built: [v158, v160].map(parse) }), [`start ${more}`]);
  assert.deepEqual(now({ official: [...all, parse(more), parse(v164)], built: [v158, v160, v164].map(parse), extended: 164 }), []);
});
test('the list of long versions may be missing or behind', () => {
  assert.deepEqual(now({ extended: 0 }), []);
  assert.deepEqual(now({ extended: 156, built: [v158, v160].map(parse) }), []);
  assert.deepEqual(now({ extended: 164 }), []);
});
test('a finished engine is announced once, one from before the watcher never', () => {
  const o = { built: [v158, v160].map(parse), runs: [run(v160, 'success')] };
  assert.deepEqual(now(o), [`announce ${v160}`]);
  assert.deepEqual(now({ ...o, issues: [{ title: `Готов движок ${v160}` }] }), []);
  assert.deepEqual(now({ built: [v158, v160].map(parse) }), []);
});
test('announced while the publishing job of the run still works', () => assert.deepEqual(now({ built: [v158, v160].map(parse), runs: [run(v160)] }), [`announce ${v160}`]));
test('the order of the index does not matter', () => assert.equal(wanted([...all].reverse(), 160, [])[0].version, v160));
