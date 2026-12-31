// Rule-based planner: free, offline and repeatable.
import { CATALOG, isLegal, sameSabotage } from './sabotages.js';

const MONEY_WORDS = /\b(prices?|total|subtotal|costs?|cart|basket|coupon|discount|refund|invoice|amount)\b|[$€£₹]\d/i;

export function candidates(test, observed) {
  const list = [];
  const add = (type, target, reason) => {
    const s = { type, target, reason };
    if (isLegal(s, observed) && !list.some((x) => sameSabotage(x, s))) list.push(s);
  };

  // Prices only matter to a test that is about money.
  if (observed.prices.length && MONEY_WORDS.test(`${test.title}\n${test.source}`)) {
    add('wrong-price', '', 'This test is about money, so a wrong price should fail it.');
  }

  // The last thing the test sent to the server is usually the point of the test.
  const writes = observed.requests.filter((r) => !r.key.startsWith('GET '));
  const reads = observed.requests.filter((r) => r.key.startsWith('GET '));
  if (writes.length) {
    add('api-error', writes.at(-1).key, 'The action this test performs would not be saved.');
  } else if (reads.length) {
    const lists = reads.filter((r) => r.hasList);
    if (lists.length) add('api-empty', lists.at(-1).key, 'The page would have no data to show.');
    else add('api-error', reads.at(-1).key, 'The page would fail to load its data.');
  }

  if (observed.clicks.length) {
    add('dead-button', observed.clicks.at(-1), 'The final step of this test would do nothing.');
  }
  // Text that showed up during the test is normally its result.
  if (observed.appeared.length) {
    add('wrong-text', observed.appeared[0], 'This text appeared because of what the test did.');
  }
  return list;
}

export function rulePlanner() {
  return {
    name: 'rules',
    async next(test, observed, history) {
      return candidates(test, observed).find((c) => !history.some((h) => sameSabotage(h, c))) ?? null;
    },
    async suggest(test, observed, survivors) {
      const checks = [...new Set(survivors.map((s) => suggestCheck(s, observed, test.source)).filter(Boolean))];
      return checks.length ? checks.join('\n\n') : 'Add a check for something that only appears when this step works.';
    },
  };
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** Long numbers often differ on every run (order numbers, dates), so match them by shape. */
const textMatcher = (t) => /\d{3}/.test(t)
  ? `/${escapeRegex(t).replace(/\d{3,}/g, '\\d+')}/`
  : q(t);

/** A starting point for a stronger check, using values seen while the app was healthy. */
export function suggestCheck(s, observed, source = '') {
  if (s.type === 'wrong-price') {
    const p = observed.prices.find((x) => x.testId && new RegExp(`['"\`]${escapeRegex(x.testId)}['"\`]`).test(source))
      ?? observed.prices.find((x) => /total/i.test(x.testId)) ?? observed.prices[0];
    if (!p) return '';
    return p.testId
      ? `// Check the amount, not just that it is there\nawait expect(page.getByTestId(${q(p.testId)})).toContainText(${q(p.amount)});`
      : `// Check the amount, not just that it is there\nawait expect(page.getByText(${q(p.text)})).toBeVisible();`;
  }
  if (s.type === 'wrong-text' || s.type === 'missing-element') {
    return `// Check the result the user should see\nawait expect(page.getByText(${textMatcher(s.target)})).toBeVisible();`;
  }
  const result = observed.appeared[0];
  if (result) {
    return `// Check the result the user should see\nawait expect(page.getByText(${textMatcher(result)})).toBeVisible();`;
  }
  if (s.type === 'api-empty') {
    return '// Check that real data arrived, not just that the page opened\n// (replace the locator with one row or card of your list)\nawait expect(page.getByRole(\'listitem\')).not.toHaveCount(0);';
  }
  return '';
}

export const catalogHelp = () =>
  Object.entries(CATALOG).map(([k, v]) => `- ${k}: ${v.help}`).join('\n');
