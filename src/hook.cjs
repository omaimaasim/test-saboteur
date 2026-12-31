// Loaded into Playwright's test workers with NODE_OPTIONS=--require.
// It wraps browser.newContext() so sabotage needs no change to any test file.
'use strict';
const Module = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const { reconScript, reconSnapshot, sabotageScript } = require('./page-scripts.cjs');

const jobFile = process.env.SABOTEUR_JOB;
const patched = new WeakSet();
let testApi;

if (jobFile) {
  const load = Module._load;
  Module._load = function (request, parent, ...rest) {
    const exported = load.call(this, request, parent, ...rest);
    // CommonJS and ES module test files load Playwright by different names, so match them all.
    if (/playwright/.test(request) || /[\\/]playwright[\\/]/.test(parent?.filename)) {
      if (exported?.test?.info) testApi = exported.test;
      for (const name of ['chromium', 'firefox', 'webkit']) patchBrowserType(exported?.[name]);
    }
    return exported;
  };
}

function patchBrowserType(type) {
  if (!type || patched.has(type)) return;
  patched.add(type);
  for (const method of ['launch', 'connect', 'connectOverCDP']) {
    const original = type[method];
    if (typeof original !== 'function') continue;
    type[method] = async function (...args) {
      const browser = await original.apply(this, args);
      patchBrowser(browser);
      return browser;
    };
  }
}

function patchBrowser(browser) {
  if (patched.has(browser)) return;
  patched.add(browser);
  const newContext = browser.newContext;
  browser.newContext = async function (...args) {
    const context = await newContext.apply(this, args);
    const id = currentTestId();
    if (id) await instrument(context, id);
    return context;
  };
}

function currentTestId() {
  try {
    return testApi?.info().testId;
  } catch {
    return undefined; // not inside a test
  }
}

let job;
async function instrument(context, testId) {
  job ??= JSON.parse(fs.readFileSync(jobFile, 'utf8'));
  const sabotage = job.sabotages?.[testId];
  if (job.mode === 'sabotage' && !sabotage) return;

  const log = (entry) =>
    fs.appendFileSync(path.join(job.dir, 'events.jsonl'), JSON.stringify({ testId, ...entry }) + '\n');
  const shot = path.join(job.dir, `${testId}.jpg`);

  if (job.mode === 'recon') await recon(context, log);
  else await sabotageContext(context, sabotage, log);

  const close = context.close;
  context.close = async function (...args) {
    const pages = context.pages().filter((p) => p.url() !== 'about:blank');
    for (const page of pages) {
      if (job.mode === 'recon') {
        const final = await withLimit(page.evaluate(reconSnapshot), 3000);
        if (final) log({ kind: 'final', ...final });
      }
    }
    if (pages.length) await withLimit(pages.at(-1).screenshot({ path: shot, type: 'jpeg', quality: 70, timeout: 3000 }), 4000);
    return close.apply(this, args);
  };
}

/** Evidence is a bonus: never let collecting it change a test's result. */
async function withLimit(promise, ms) {
  let timer;
  const limit = new Promise((resolve) => { timer = setTimeout(resolve, ms); });
  try {
    return await Promise.race([promise, limit]);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
    promise.catch(() => {});
  }
}

const requestKey = (request) => `${request.method()} ${new URL(request.url()).pathname}`;

async function recon(context, log) {
  await context.exposeBinding('__saboteur', (_source, entry) => log(entry));
  await context.addInitScript(reconScript);
  context.on('response', async (response) => {
    const request = response.request();
    if (!['fetch', 'xhr'].includes(request.resourceType())) return;
    let hasList = false;
    try {
      hasList = containsList(await response.json());
    } catch { /* not JSON */ }
    log({ kind: 'request', key: requestKey(request), hasList });
  });
}

const containsList = (v) =>
  Array.isArray(v) ? v.length > 0 : !!v && typeof v === 'object' && Object.values(v).some(containsList);

const emptyLists = (v) =>
  Array.isArray(v) ? []
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, emptyLists(x)]))
      : v;

async function sabotageContext(context, sabotage, log) {
  const hit = () => log({ kind: 'hit' });
  if (sabotage.type === 'api-error' || sabotage.type === 'api-empty') {
    await context.route((url) => sabotage.target.endsWith(` ${url.pathname}`), async (route) => {
      const request = route.request();
      if (requestKey(request) !== sabotage.target || !['fetch', 'xhr'].includes(request.resourceType())) return route.fallback();
      if (sabotage.type === 'api-error') {
        hit();
        return route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Internal Server Error"}' });
      }
      try {
        const response = await route.fetch();
        const json = emptyLists(await response.json());
        hit();
        return await route.fulfill({ response, json });
      } catch {
        return route.fallback().catch(() => {});
      }
    });
    return;
  }
  await context.exposeBinding('__saboteur', hit);
  await context.addInitScript(sabotageScript, sabotage);
}
