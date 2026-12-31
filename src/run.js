import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const here = (f) => fileURLToPath(new URL(f, import.meta.url));

function playwrightCli(cwd) {
  try {
    const require = createRequire(path.join(cwd, 'package.json'));
    return path.join(path.dirname(require.resolve('@playwright/test/package.json')), 'cli.js');
  } catch {
    throw new Error('Playwright was not found here. Run this inside a project that has @playwright/test installed.');
  }
}

/** Run the suite once. `job` is null for an untouched run. */
export async function runSuite({ cwd, args, dir, job, timeout }) {
  fs.mkdirSync(dir, { recursive: true });
  const results = path.join(dir, 'results.json');
  const env = { ...process.env, SABOTEUR_RESULTS: results };
  delete env.SABOTEUR_JOB;
  if (job) {
    env.SABOTEUR_JOB = path.join(dir, 'job.json');
    fs.writeFileSync(env.SABOTEUR_JOB, JSON.stringify({ ...job, dir }));
    const hook = here('./hook.cjs').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ''} --require "${hook}"`.trim();
  }
  const cli = [playwrightCli(cwd), 'test', ...args, `--reporter=${here('./reporter.cjs')}`, '--retries=0', '--trace=off',
    `--output=${path.join(dir, 'artifacts')}`];
  if (timeout) cli.push(`--timeout=${timeout}`);

  let output = '';
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, cli, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => { output += d; });
    child.stderr.on('data', (d) => { output += d; });
    child.on('error', reject);
    child.on('close', resolve);
  });
  if (!fs.existsSync(results)) throw new Error(`Playwright did not finish:\n${output.slice(-2000)}`);
  const { tests, errors } = JSON.parse(fs.readFileSync(results, 'utf8'));
  if (!tests.length) throw new Error(`Playwright ran no tests.\n${errors.join('\n') || output.slice(-2000)}`);
  const events = path.join(dir, 'events.jsonl');
  return {
    tests,
    dir,
    events: fs.existsSync(events) ? fs.readFileSync(events, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [],
  };
}
