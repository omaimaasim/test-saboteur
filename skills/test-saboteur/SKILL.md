---
name: test-saboteur
description: Find Playwright tests that pass even when the app is broken, then strengthen them. Breaks the web app on purpose in the browser, reruns the tests and reports which ones did not notice. Use when the user asks whether their Playwright or end-to-end tests are any good, wants to find fake, weak or useless tests, asks for mutation testing of E2E tests, mentions test-saboteur or a trust score, or wants stronger assertions.
license: MIT. Copyright (c) 2026 Omaima Asim. See LICENSE in this folder.
---

# test-saboteur

A passing test only proves something if it would fail when the app breaks. test-saboteur checks that: it breaks the app in the browser, reruns the Playwright tests, and lists the ones that still pass. It needs no app source code and no changes to the tests.

Made by Omaima Asim: https://github.com/omaimaasim/test-saboteur

## 1. Check it is safe to run

The tests run up to five times by default, so anything they create (orders, accounts, emails) is created each time.

- Find the address the tests use: `baseURL` in the Playwright config, `webServer`, environment variables, and any full URLs in the tests.
- If it is production, or you cannot tell, stop and ask the user. Never run this against production.
- Confirm the project uses `@playwright/test` and Node.js 20 or newer.

## 2. Install

Tell the user this adds a dev dependency, then run it in the folder that has the Playwright config:

```bash
npm install -D github:omaimaasim/test-saboteur
```

## 3. Run

Start with one file. A full suite takes several times its normal run time.

```bash
npx test-saboteur -- tests/checkout.spec.ts
```

Everything after `--` goes to Playwright, such as `--project=chromium` or `--config path/to/config.ts`.

| Option | Use |
|---|---|
| `--max <n>` | Sabotages per test, 1 to 10 (default 3) |
| `--min-score <n>` | Exit with code 1 below this score, for CI |
| `--out <folder>` | Report folder (default `saboteur-report`) |
| `--ai` | Claude picks the sabotages. Needs `ANTHROPIC_API_KEY`, costs money, and sends test source and page text to the Anthropic API. Use only if the user agrees. |

Suggest adding `saboteur-report/` to `.gitignore`.

## 4. Read the result

Read `saboteur-report/results.json`. Point the user to `saboteur-report/index.html` for the before and after screenshots.

| Verdict | Meaning | What to do |
|---|---|---|
| `fake` | Passed every time the app was broken | Fix first |
| `weak` | Missed some breakages | Look at each miss |
| `strong` | Caught every breakage | Leave alone |
| `untested` | No sabotage took effect | Say so; it is not a pass |

Each entry in `attempts` has an `outcome`: `survived` (not noticed), `caught` or `no-effect`. Tests in `skipped` were already failing or flaky, so report them separately.

A miss is a reason to look, not proof of a bad test. Ask: would a user of the feature in this test's title be hurt by this breakage? If not, leave the test alone and say why.

## 5. Strengthen the tests

Show the user what you plan to change before editing. For each real miss:

1. Start from `suggestion` in the results, and adapt it to the test.
2. Check the result the user cares about, not that something exists.

| Weak | Stronger |
|---|---|
| `expect(total).toBeVisible()` | `expect(total).toHaveText('$50.00')` |
| `expect(status).not.toBeEmpty()` | `expect(status).toHaveText('10% off applied')` |
| Page title is right after ordering | `expect(status).toHaveText(/^Order \d+ confirmed$/)` |
| Heading is visible | `expect(rows).toHaveCount(3)` |

Match values that change on every run, such as order numbers and dates, by pattern. Do not add sleeps, delete tests, or add checks only to raise the score.

## 6. Prove it

Rerun the same command. The changed tests must pass on the healthy app and catch what they missed before. Tell the user the score before and after, which tests changed, and anything still missed.

## If something goes wrong

- **Port already used:** another program is on the app's port. Ask the user before stopping it.
- **Everything is `untested`:** the tests may mock the network with `page.route()`, use only the `request` fixture, or go through a service worker. Those requests cannot be sabotaged.
- **Many tests left out as flaky:** fix the flakiness first, or the score means little.
