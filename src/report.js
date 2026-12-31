import fs from 'node:fs';
import path from 'node:path';

const LABEL = {
  fake: ['Fake', 'Passed every time the app was broken'],
  weak: ['Weak', 'Missed some breakages'],
  strong: ['Strong', 'Caught every breakage'],
  untested: ['Not tested', 'No sabotage took effect'],
};
const ORDER = ['fake', 'weak', 'untested', 'strong'];
const OUTCOME = { survived: 'Not noticed', caught: 'Caught', 'no-effect': 'No effect' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const sorted = (tests) => [...tests].sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict));

export function headline({ caught, total }) {
  if (!total) return 'No sabotage took effect, so there is no score.';
  return `The app was broken ${total} time${total === 1 ? '' : 's'}. The tests noticed ${caught}.`;
}

export function printSummary(result, file, say) {
  say('');
  for (const t of sorted(result.tests)) {
    say(`${LABEL[t.verdict][0].toUpperCase().padEnd(10)}  ${t.title}`);
    for (const a of t.attempts) if (a.outcome === 'survived') say(`            still passed: ${a.what}`);
  }
  for (const s of result.skipped) say(`${'LEFT OUT'.padEnd(10)}  ${s.title} (${s.why})`);
  say(`\n${headline(result.score)}`);
  if (result.score.percent !== null) say(`Trust score: ${result.score.percent}/100`);
  say(`Report: ${file}`);
}

export function writeReport(result, out) {
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, 'index.html');
  fs.writeFileSync(file, html(result));
  const plain = { ...result, tests: result.tests.map(({ healthyShot, source, observed, attempts, ...t }) =>
    ({ ...t, attempts: attempts.map(({ shot, ...a }) => a) })) };
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(plain, null, 2));
  return file;
}

function testCard(t) {
  const [label, meaning] = LABEL[t.verdict];
  const best = t.attempts.find((a) => a.outcome === 'survived' && a.shot);
  return `<article class="${t.verdict}">
  <header><h2>${esc(t.title)}</h2><p><b class="tag">${label}</b> ${meaning}</p></header>
  <ul>${t.attempts.map((a) => `<li class="${a.outcome}"><b>${OUTCOME[a.outcome]}</b><span>${esc(a.what)}<small>${esc(a.reason)}</small></span></li>`).join('')}</ul>
  ${best && t.healthyShot ? `<div class="shots">
    <figure><img src="${t.healthyShot}" alt="The page while the app was healthy"><figcaption>Healthy app: test passed</figcaption></figure>
    <figure class="broken"><img src="${best.shot}" alt="The page after sabotage"><figcaption>Broken app: test still passed. ${esc(best.what)}.</figcaption></figure></div>` : ''}
  ${t.suggestion ? `<h3>A stronger check to start from</h3><pre>${esc(t.suggestion)}</pre>` : ''}
</article>`;
}

function html(r) {
  const n = (v) => r.tests.filter((t) => t.verdict === v).length;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Test Saboteur report</title><style>
:root{--ink:#1c1b22;--soft:#5c5a68;--page:#f3f2f6;--card:#fff;--line:#dcdae4;--bad:#b3261e;--mid:#8a5a00;--good:#1d6b45}
@media(prefers-color-scheme:dark){:root{--ink:#eceaf2;--soft:#aaa7b8;--page:#17161c;--card:#22212a;--line:#3a3845;--bad:#ff8a80;--mid:#f0b94d;--good:#7ed6a5}}
*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
main{max-width:960px;margin:auto;padding:40px 20px}.top{display:grid;grid-template-columns:auto 1fr;gap:32px;align-items:center;margin-bottom:32px}
.score{font-size:104px;line-height:1;font-weight:800;letter-spacing:-4px}.score small{font-size:24px;font-weight:500;letter-spacing:0;color:var(--soft)}
h1{font-size:28px;line-height:1.25;margin:0 0 8px;text-wrap:balance}p{margin:0}.top p{color:var(--soft)}
article{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:20px;margin-bottom:16px}
h2{font-size:18px;margin:0 0 4px;overflow-wrap:anywhere}article header p{color:var(--soft)}h3{font-size:15px;margin:20px 0 8px}
.fake .tag,.survived b{color:var(--bad)}.weak .tag{color:var(--mid)}.strong .tag,.caught b{color:var(--good)}.no-effect b{color:var(--soft)}
ul{list-style:none;margin:16px 0 0;padding:0}li{display:grid;grid-template-columns:110px 1fr;gap:12px;padding:8px 0;border-top:1px solid var(--line)}
li small{display:block;color:var(--soft);font-size:14px}.shots{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px}
figure{margin:0}img{width:100%;display:block;border:1px solid var(--line);border-radius:6px}.broken img{border-color:var(--bad)}figcaption{font-size:14px;color:var(--soft);margin-top:6px}
pre{margin:0;padding:14px;background:var(--page);border-radius:6px;overflow:auto;font-size:13px}
.note{color:var(--soft);font-size:14px;margin-top:24px}
@media(max-width:640px){.top,.shots{grid-template-columns:1fr}.top{gap:12px}li{grid-template-columns:1fr;gap:0}}
</style><main><div class="top"><div class="score">${r.score.percent ?? '–'}<small> / 100</small></div>
<div><h1>${esc(headline(r.score))}</h1><p>${n('fake')} fake, ${n('weak')} weak, ${n('strong')} strong${n('untested') ? `, ${n('untested')} not tested` : ''}</p></div></div>
${sorted(r.tests).map(testCard).join('\n')}
${r.skipped.length ? `<article><h2>Left out</h2><ul>${r.skipped.map((s) => `<li><b>${esc(s.why)}</b><span>${esc(s.title)}</span></li>`).join('')}</ul></article>` : ''}
<p class="note">Trust score is the share of sabotages that made a test fail. Sabotages that took no effect are not counted. A missed sabotage is a prompt to look: the test may be weak, or that breakage may be outside its job. Sabotages chosen by: ${esc(r.planner)}.</p>
</main></html>`;
}
