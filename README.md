# test-saboteur

**Your tests are green. Would they notice if the app broke?**

test-saboteur breaks your web app on purpose, reruns your Playwright tests and shows you which ones still pass. It works on any app you can open in a browser, with no source code access and no changes to your tests.

Think of a smoke alarm. The green light says it has power. Only smoke tells you it works. This is the smoke.

![Report showing a trust score of 52, every test with the breakages it caught or missed, and a test that passed on a broken page](docs/report.png)

## Try the demo

```bash
npm install
npx playwright install chromium
npm run demo
```

The demo shop has nine passing tests. Five only look useful:

```
FAKE        customer can place an order
            still passed: Made the server call POST /api/orders fail with error 500
            still passed: Made the "Place order" button do nothing
            still passed: Replaced the text "Order 1001 confirmed" with "undefined"
...
The app was broken 23 times. The tests noticed 12.
Trust score: 52/100
```

Open `saboteur-report/index.html` for screenshots of the healthy and broken pages side by side, plus a stronger check to start from.

## Use it on your project

The package is not on npm yet. Install it from GitHub, inside a project that already uses `@playwright/test`:

```bash
npm install -D github:omaimaasim/test-saboteur
npx test-saboteur
```

Everything after `--` goes to Playwright:

```bash
npx test-saboteur -- tests/checkout.spec.ts --project=chromium
```

> **Use a test environment, never production.** Your tests run up to five times by default, so any orders or accounts they create are created each time.

| Option | What it does |
|---|---|
| `--max <n>` | Sabotages to try per test (default 3) |
| `--min-score <n>` | Exit with code 1 if the trust score is lower, for use in CI |
| `--out <folder>` | Report folder (default `saboteur-report`) |
| `--ai` | Let Claude choose the sabotages |
| `--model <name>` | Model for `--ai` (default `claude-sonnet-5-6`) |

## Use it with an AI assistant

[`skills/test-saboteur`](skills/test-saboteur/SKILL.md) is a skill for Claude Code. It runs the tool, explains the result, strengthens the weak tests and reruns to prove they improved. To add it for all your projects:

```bash
git clone https://github.com/omaimaasim/test-saboteur
mkdir -p ~/.claude/skills
cp -R test-saboteur/skills/test-saboteur ~/.claude/skills/
```

Then ask: "Would my Playwright tests notice if the app broke?"

## How it works

1. **Check.** Runs your tests twice on the healthy app. Failing and flaky tests are left out.
2. **Watch.** Notes what each test clicks, which server calls it triggers and what appears on the page.
3. **Break.** Picks a sabotage aimed at something that test really touched, applies it in the browser and reruns.
4. **Judge.** If the test fails, it caught the problem. If it passes, it didn't notice.

| Sabotage | What the user would see |
|---|---|
| `wrong-price` | Every price is zero |
| `dead-button` | A button does nothing |
| `api-error` | A server call fails with error 500 |
| `api-empty` | Lists come back empty |
| `wrong-text` | A message says "undefined" |
| `missing-element` | A heading or message is gone (`--ai` only) |

| Verdict | Meaning |
|---|---|
| Strong | Caught every sabotage |
| Weak | Caught some |
| Fake | Caught none |
| Not tested | No sabotage took effect |

The **trust score** is the share of sabotages that made a test fail. A sabotage that never took effect is not counted.

## Rules or AI

By default, built-in rules choose the sabotages. That is free, offline and repeatable.

With `--ai`, Claude reads each test, picks a sabotage, sees the result and decides what to try next. It can only choose from the table above, and only aim at things the test touched.

```bash
ANTHROPIC_API_KEY=... npx test-saboteur --ai
```

`--ai` sends your test source and the text seen on your pages to the Anthropic API, and you pay for the calls: up to one per test per round, plus one for each test that missed something.

## Limits

- A missed sabotage is a reason to look, not proof of a bad test. The breakage may be outside that test's job.
- Requests your tests mock with `page.route()` never reach the saboteur, so sabotaging them has no effect.
- Requests made with Playwright's `request` fixture, or handled by a service worker, are not sabotaged.
- Prices are recognised for $, €, £, ₹, Rs, PKR, USD and EUR when the symbol comes first.
- Only headings and status or alert messages can be targeted as text.
- Tests that run in serial mode may be skipped after an earlier one is sabotaged. Those attempts are not counted.
- Tested with Playwright 1.63 and Chromium on Linux.

## Related projects

[TestGenAI](https://github.com/Anshieee/testgen-ai) generates and mutation-tests Playwright tests for React components. [e2e-skills](https://github.com/voidmatcha/e2e-skills) scans test code for checks that cannot fail. [Stryker](https://stryker-mutator.io) mutates source code. test-saboteur breaks the running app from the browser instead.

## Contributing

New sabotages are welcome. Add one to `src/sabotages.js`, implement it in `src/page-scripts.cjs` or `src/hook.cjs`, then run `npm test` and `npm run demo`.

## Licence

MIT. Copyright (c) 2026 [Omaima Asim](https://github.com/omaimaasim). Keep the copyright notice when you reuse it.
