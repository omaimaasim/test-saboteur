// The menu of ways the saboteur may break an app.
// `target` is what the sabotage aims at; `pool` says which observed values are legal targets.
export const CATALOG = {
  'wrong-price': {
    describe: () => 'Changed every price on the page to zero',
    help: 'Every visible money amount becomes zero. No target.',
    pool: (o) => (o.prices.length ? [''] : []),
  },
  'dead-button': {
    describe: (t) => `Made the "${t}" button do nothing`,
    help: 'Clicks on the target do nothing. Target: a clicked label.',
    pool: (o) => o.clicks,
  },
  'api-error': {
    describe: (t) => `Made the server call ${t} fail with error 500`,
    help: 'The request returns HTTP 500. Target: an observed "METHOD /path".',
    pool: (o) => o.requests.map((r) => r.key),
  },
  'api-empty': {
    describe: (t) => `Made ${t} return empty lists`,
    help: 'Every list in the JSON response becomes empty. Target: an observed "METHOD /path" that returned a list.',
    pool: (o) => o.requests.filter((r) => r.hasList).map((r) => r.key),
  },
  'wrong-text': {
    describe: (t) => `Replaced the text "${t}" with "undefined"`,
    help: 'The text is shown as "undefined". Target: an observed text.',
    pool: (o) => o.texts,
  },
  'missing-element': {
    describe: (t) => `Hid "${t}" from the page`,
    help: 'The element holding the text is hidden. Target: an observed text.',
    pool: (o) => o.texts,
  },
};

export const describe = (s) => CATALOG[s.type].describe(s.target);
export const sameSabotage = (a, b) => a.type === b.type && a.target === b.target;

/** Only sabotages from the menu, aimed at something the test really touched, are allowed. */
export function isLegal(s, observed) {
  return !!s && Object.hasOwn(CATALOG, s.type) && CATALOG[s.type].pool(observed).includes(s.target);
}
