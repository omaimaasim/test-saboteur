import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, verdict, trustScore, observe } from '../src/saboteur.js';
import { candidates, suggestCheck } from '../src/planner.js';
import { isLegal } from '../src/sabotages.js';
import { html } from '../src/report.js';

const seen = (o = {}) => ({ clicks: [], requests: [], texts: [], appeared: [], prices: [], ...o });

test('a sabotage with no effect counts neither way', () => {
  assert.equal(judge({ status: 'passed' }, false), 'no-effect');
  assert.equal(judge({ status: 'failed' }, false), 'no-effect');
  assert.equal(judge({ status: 'skipped' }, true), 'no-effect');
  assert.equal(judge({ status: 'passed' }, true), 'survived');
  assert.equal(judge({ status: 'timedOut' }, true), 'caught');
});

test('verdicts and score', () => {
  const a = (...o) => o.map((outcome) => ({ outcome }));
  assert.equal(verdict(a('caught', 'no-effect')), 'strong');
  assert.equal(verdict(a('caught', 'survived')), 'weak');
  assert.equal(verdict(a('survived')), 'fake');
  assert.equal(verdict(a('no-effect')), 'untested');
  assert.deepEqual(trustScore([{ attempts: a('caught', 'survived', 'no-effect') }]), { caught: 1, total: 2, percent: 50 });
  assert.equal(trustScore([{ attempts: [] }]).percent, null);
});

test('only money tests get a wrong price', () => {
  const o = seen({ prices: [{ amount: '$5.00', text: '$5.00' }] });
  const types = (title, source) => candidates({ title, source }, o).map((c) => c.type);
  assert.deepEqual(types('cart total is right', ''), ['wrong-price']);
  assert.deepEqual(types('order is confirmed', 'toHaveText(/confirmed$/)'), []);
});

test('sabotage must aim at something the test touched', () => {
  const o = seen({ clicks: ['Buy'] });
  assert.ok(isLegal({ type: 'dead-button', target: 'Buy' }, o));
  assert.ok(!isLegal({ type: 'dead-button', target: 'Delete account' }, o));
  assert.ok(!isLegal({ type: 'constructor', target: '' }, o));
});

test('events are grouped by test, most recent last', () => {
  const o = observe([
    { testId: 'a', kind: 'click', label: 'One' }, { testId: 'a', kind: 'click', label: 'Two' },
    { testId: 'b', kind: 'click', label: 'Other' }, { testId: 'a', kind: 'click', label: 'One' },
  ], 'a');
  assert.deepEqual(o.clicks, ['Two', 'One']);
});

test('suggestions keep short numbers and loosen long ones', () => {
  const s = (target) => suggestCheck({ type: 'wrong-text', target }, seen());
  assert.match(s('Order 1001 confirmed'), /\/Order \\d\+ confirmed\//);
  assert.match(s('10% off applied'), /'10% off applied'/);
});

test('report escapes page text and handles a run with no score', () => {
  const attempt = { what: 'Hid "<img src=x>"', reason: '', outcome: 'no-effect' };
  const page = html({
    planner: 'rules', score: { caught: 0, total: 0, percent: null }, skipped: [{ title: '<b>slow</b>', why: 'flaky' }],
    tests: [{ title: '<script>alert(1)</script>', verdict: 'untested', attempts: [attempt] }],
  });
  assert.ok(!page.includes('<script>alert') && !page.includes('<img src=x>') && !page.includes('<b>slow'));
  assert.match(page, /there is no score/);
  assert.match(page, /1 test left out/);
});
