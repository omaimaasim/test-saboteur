#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { sabotageSuite } from '../src/saboteur.js';
import { rulePlanner } from '../src/planner.js';
import { aiPlanner } from '../src/ai.js';
import { writeReport, printSummary } from '../src/report.js';

const HELP = `test-saboteur: break your app on purpose and see which tests notice.

Usage: test-saboteur [options] [-- playwright arguments]

  --max <n>         sabotages to try per test (default 3)
  --min-score <n>   exit with code 1 if the trust score is below n
  --out <folder>    report folder (default saboteur-report)
  --ai              let Claude choose the sabotages (needs ANTHROPIC_API_KEY)
  --model <name>    model for --ai (default claude-sonnet-5-6)
  --help            show this

Example: test-saboteur --max 2 -- tests/checkout.spec.ts --project=chromium

Your tests run several times. Point them at a test environment, never production.`;

async function main() {
  const argv = process.argv.slice(2);
  const split = argv.indexOf('--');
  const { values: o } = parseArgs({
    args: split < 0 ? argv : argv.slice(0, split),
    options: {
      max: { type: 'string', default: '3' }, 'min-score': { type: 'string' }, out: { type: 'string', default: 'saboteur-report' },
      ai: { type: 'boolean' }, model: { type: 'string', default: 'claude-sonnet-5-6' }, help: { type: 'boolean' },
    },
  });
  if (o.help) return console.log(HELP);
  const number = (name, low, high) => {
    const n = Number(o[name]);
    if (!Number.isInteger(n) || n < low || n > high) throw new Error(`--${name} must be a whole number from ${low} to ${high}.`);
    return n;
  };
  const max = number('max', 1, 10);
  const minScore = o['min-score'] === undefined ? null : number('min-score', 0, 100);
  if (o.ai && !process.env.ANTHROPIC_API_KEY) throw new Error('--ai needs the ANTHROPIC_API_KEY environment variable.');

  const say = (m) => console.log(m);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'saboteur-'));
  try {
    const planner = o.ai ? aiPlanner({ key: process.env.ANTHROPIC_API_KEY, model: o.model, say }) : rulePlanner();
    const result = await sabotageSuite({ cwd: process.cwd(), args: split < 0 ? [] : argv.slice(split + 1), max, work, planner, say });
    const file = writeReport(result, path.resolve(o.out));
    printSummary(result, file, say);
    if (minScore !== null && (result.score.percent ?? 0) < minScore) {
      say(`\nTrust score is below the minimum of ${minScore}.`);
      process.exitCode = 1;
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(`\ntest-saboteur: ${e.message}`);
  process.exitCode = 2;
});
