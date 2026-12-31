import fs from 'node:fs';
import path from 'node:path';
import { runSuite } from './run.js';
import { describe } from './sabotages.js';

const passed = (t) => t?.status === 'passed' && t.expected === 'passed';

export async function sabotageSuite({ cwd, args, max, work, planner, say }) {
  say('Checking that your tests pass on the healthy app...');
  const baseline = await runSuite({ cwd, args, dir: path.join(work, 'baseline') });
  say('Watching what each test touches...');
  const recon = await runSuite({ cwd, args, dir: path.join(work, 'recon'), job: { mode: 'recon' } });

  const second = new Map(recon.tests.map((t) => [t.id, t]));
  const skipped = [];
  const tests = [];
  for (const t of baseline.tests) {
    if (passed(t) && passed(second.get(t.id))) {
      tests.push({ ...t, source: sourceOf(t, baseline.tests), observed: observe(recon.events, t.id), attempts: [],
        healthyShot: image(recon.dir, t.id) });
    } else {
      skipped.push({ title: t.title, why: t.status === 'skipped' ? 'skipped' : passed(t) ? 'flaky' : 'already failing' });
    }
  }
  if (!tests.length) throw new Error('No test passed twice on the healthy app, so there is nothing to sabotage.');

  // Broken apps make tests wait. Three times the slowest healthy run is plenty.
  const timeout = Math.max(10_000, 3 * Math.max(...tests.map((t) => t.duration)));

  for (let round = 0; round < max; round++) {
    const plan = {};
    await eachLimited(tests, 4, async (t) => {
      const next = await planner.next(t, t.observed, t.attempts);
      if (next) plan[t.id] = next;
    });
    const count = Object.keys(plan).length;
    if (!count) break;
    say(`Round ${round + 1}: breaking the app for ${count} test${count === 1 ? '' : 's'}...`);
    const run = await runSuite({ cwd, args, timeout, dir: path.join(work, `round-${round + 1}`), job: { mode: 'sabotage', sabotages: plan } });
    const hits = new Set(run.events.filter((e) => e.kind === 'hit').map((e) => e.testId));
    const after = new Map(run.tests.map((t) => [t.id, t]));
    for (const t of tests) {
      if (!plan[t.id]) continue;
      const outcome = judge(after.get(t.id), hits.has(t.id));
      t.attempts.push({ ...plan[t.id], what: describe(plan[t.id]), outcome,
        error: outcome === 'caught' ? firstLine(after.get(t.id).error) : undefined,
        shot: outcome === 'survived' ? image(run.dir, t.id) : undefined });
    }
  }

  for (const t of tests) {
    t.verdict = verdict(t.attempts);
    const survivors = t.attempts.filter((a) => a.outcome === 'survived');
    if (survivors.length) t.suggestion = await planner.suggest(t, t.observed, survivors);
  }
  return { planner: planner.name, score: trustScore(tests), tests, skipped };
}

/** A sabotage that never took effect proves nothing, so it never counts for or against a test. */
export function judge(result, wasHit) {
  if (!wasHit || !result || result.status === 'skipped' || result.status === 'interrupted') return 'no-effect';
  return result.status === 'passed' ? 'survived' : 'caught';
}

export function verdict(attempts) {
  const counted = attempts.filter((a) => a.outcome !== 'no-effect');
  const caught = counted.filter((a) => a.outcome === 'caught').length;
  if (!counted.length) return 'untested';
  return caught === counted.length ? 'strong' : caught ? 'weak' : 'fake';
}

export function trustScore(tests) {
  const all = tests.flatMap((t) => t.attempts).filter((a) => a.outcome !== 'no-effect');
  const caught = all.filter((a) => a.outcome === 'caught').length;
  return { caught, total: all.length, percent: all.length ? Math.round((100 * caught) / all.length) : null };
}

export function observe(events, testId) {
  const mine = events.filter((e) => e.testId === testId);
  const finals = mine.filter((e) => e.kind === 'final');
  const requests = new Map();
  for (const e of mine) if (e.kind === 'request') {
    // Re-insert so the most recent call is last
    const before = requests.get(e.key);
    requests.delete(e.key);
    requests.set(e.key, { key: e.key, hasList: e.hasList || !!before?.hasList });
  }
  return {
    clicks: lastSeen(mine.filter((e) => e.kind === 'click').map((e) => e.label)),
    requests: [...requests.values()],
    texts: [...new Set(finals.flatMap((f) => f.texts))],
    appeared: [...new Set(finals.flatMap((f) => f.appeared))],
    prices: finals.flatMap((f) => f.prices),
  };
}

const firstLine = (s) => (s ?? '').replace(/\u001b\[[0-9;]*m/g, '').split('\n')[0];
const lastSeen = (a) => a.filter((x, i) => a.lastIndexOf(x) === i);

function sourceOf(test, all) {
  const lines = fs.readFileSync(test.file, 'utf8').split('\n');
  const next = Math.min(...all.filter((t) => t.file === test.file && t.line > test.line).map((t) => t.line), lines.length + 1);
  return lines.slice(test.line - 1, next - 1).join('\n').trim();
}

function image(dir, id) {
  const file = path.join(dir, `${id}.jpg`);
  return fs.existsSync(file) ? `data:image/jpeg;base64,${fs.readFileSync(file).toString('base64')}` : undefined;
}

async function eachLimited(items, limit, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: limit }, async () => {
    while (queue.length) await fn(queue.shift());
  }));
}
