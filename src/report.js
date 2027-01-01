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

const MARK = { survived: '✕', caught: '✓', 'no-effect': '–' };
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One row per test, one mark per sabotage: the whole result at a glance. */
function board(tests) {
  return `<ol class="board">${tests.map((t, i) => `<li><a href="#t${i}"><span class="name">${esc(t.title)}</span>
    <span class="marks">${t.attempts.map((a) => `<i class="${a.outcome}" role="img" aria-label="${OUTCOME[a.outcome]}: ${esc(a.what)}" title="${esc(a.what)}">${MARK[a.outcome]}</i>`).join('')}</span>
    <b class="tag ${t.verdict}">${LABEL[t.verdict][0]}</b></a></li>`).join('')}</ol>`;
}

function testCard(t, i) {
  const [label, meaning] = LABEL[t.verdict];
  const best = t.attempts.find((a) => a.outcome === 'survived' && a.shot);
  return `<article id="t${i}" class="${t.verdict}">
  <header><b class="tag ${t.verdict}">${label}</b><div><h2>${esc(t.title)}</h2><p>${meaning}</p></div></header>
  ${best && t.healthyShot ? `<div class="shots">
    <figure><figcaption><b>Healthy app</b>Test passed</figcaption><img src="${t.healthyShot}" alt="The page while the app was healthy"></figure>
    <figure class="broken"><figcaption><b>Broken app</b>Test still passed</figcaption><img src="${best.shot}" alt="The page after sabotage"><p>${esc(best.what)}</p></figure></div>` : ''}
  <ul>${t.attempts.map((a) => `<li class="${a.outcome}"><i aria-hidden="true">${MARK[a.outcome]}</i><span>${esc(a.what)}<small>${esc(a.reason)}</small></span><b>${OUTCOME[a.outcome]}</b></li>`).join('')}</ul>
  ${t.suggestion ? `<div class="fix"><h3>A stronger check to start from</h3><button type="button">Copy</button><pre>${esc(t.suggestion)}</pre></div>` : ''}
</article>`;
}

const CSS = `
:root{color-scheme:light dark;--ink:#10272d;--soft:#51666c;--page:#fff;--card:#fff;--line:#d3dddd;--tint:#eef4f3;--bad:#c5341a;--mid:#8a5a00;--good:#0b7350;--code:#0c2b33}
@media(prefers-color-scheme:dark){:root{--ink:#e6f0ef;--soft:#9db3b6;--page:#081b20;--card:#0e2930;--line:#24454d;--tint:#143640;--bad:#ff8a70;--mid:#f2c14e;--good:#5fe0a8;--code:#05141a}}
*{box-sizing:border-box;min-width:0}html{scroll-behavior:smooth}
body{margin:0;background:var(--page);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
h1,h2,h3,p,ul,ol,figure{margin:0;padding:0}ul,ol{list-style:none}i{font-style:normal}
.hero{background:#0c2b33;color:#fff;padding:clamp(28px,5vw,64px) max(16px,calc((100vw - 1120px)/2))}
.hero>div{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(28px,5vw,64px);align-items:center}
.score{font-size:clamp(112px,17vw,208px);line-height:.82;font-weight:800;letter-spacing:-.06em;margin-left:-.04em}
.score small{font-size:.16em;font-weight:600;letter-spacing:0;color:#a9c3c6;margin-left:.5em}
.label{color:#a9c3c6;margin-bottom:20px;font-weight:600}
h1{font-size:clamp(24px,3vw,34px);line-height:1.15;letter-spacing:-.02em;margin-top:28px;text-wrap:balance}
.totals{display:flex;flex-wrap:wrap;gap:8px;margin-top:20px}
.tag{display:inline-block;border-radius:99px;padding:3px 12px;font-size:14px;font-weight:700;white-space:nowrap;background:#ffd166;color:#3a2600}
.tag.fake{background:#ff6b4a;color:#2b0800}.tag.strong{background:#5fe0a8;color:#00281a}.tag.untested{background:#c4d2d4;color:#10272d}
.board a{display:grid;grid-template-columns:minmax(0,1fr) auto 92px;gap:16px;align-items:center;padding:9px 0;color:inherit;text-decoration:none;border-top:1px solid #285059}
.board li:last-child a{border-bottom:1px solid #285059}.board a:hover .name,.board a:focus-visible .name{text-decoration:underline}
.board .tag{justify-self:end}.name{overflow-wrap:anywhere}.marks{display:flex;gap:6px}
.marks i,li>i{display:grid;place-items:center;width:28px;height:28px;border-radius:7px;font-weight:800;font-size:15px;flex:none}
.survived>i,i.survived{background:#ff6b4a;color:#2b0800}.caught>i,i.caught{background:#5fe0a8;color:#00281a}
.no-effect>i,i.no-effect{background:none;color:inherit;border:1px dashed currentColor;opacity:.6}
.key{display:flex;flex-wrap:wrap;gap:6px 18px;color:#a9c3c6;font-size:14px;margin-top:12px}
main{max-width:1152px;margin:auto;padding:clamp(24px,4vw,48px) 16px}
article{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:clamp(18px,3vw,32px);margin-bottom:24px;scroll-margin-top:16px}
header{display:flex;gap:14px;align-items:flex-start}header .tag{margin-top:4px}
h2{font-size:clamp(20px,2.4vw,26px);line-height:1.25;letter-spacing:-.01em;overflow-wrap:anywhere}header p{color:var(--soft)}
.shots{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:24px}
figcaption{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 12px;margin-bottom:8px;color:var(--good);font-weight:600}
figcaption b{color:var(--ink)}.broken figcaption,.broken p{color:var(--bad)}.broken p{margin-top:8px;font-size:15px}
img{width:100%;display:block;border-radius:10px;border:3px solid #5fe0a8}.broken img{border-color:#ff6b4a}
article ul{margin-top:20px}article li{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:14px;align-items:center;padding:12px 0;border-top:1px solid var(--line)}
li span{overflow-wrap:anywhere}li small{display:block;color:var(--soft);font-size:14px}
li.survived>b{color:var(--bad)}li.caught>b{color:var(--good)}li.no-effect>b{color:var(--soft)}li>b{font-size:15px}
.fix{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;margin-top:16px}h3{font-size:17px}
button{font:600 15px/1 inherit;font-family:inherit;min-height:40px;padding:0 18px;border-radius:99px;border:1px solid var(--line);background:var(--tint);color:var(--ink);cursor:pointer}
:focus-visible{outline:3px solid #ff6b4a;outline-offset:2px}
pre{grid-column:1/-1;margin:0;padding:18px;background:var(--code);color:#dff3ee;border-radius:10px;overflow:auto;font:14px/1.6 ui-monospace,Menlo,Consolas,monospace}
.pass{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));gap:24px}.pass article{margin:0}
.out{margin-top:24px}.out li{grid-template-columns:minmax(0,1fr) auto}.note{color:var(--soft);font-size:15px;margin-top:32px;max-width:75ch}.note a{color:inherit}
@media(max-width:800px){.hero>div,.shots{grid-template-columns:minmax(0,1fr)}}
@media(max-width:520px){.board a{grid-template-columns:minmax(0,1fr) auto;gap:6px 12px}.name{grid-column:1/-1}header{flex-direction:column;gap:8px}article li{grid-template-columns:28px minmax(0,1fr)}article li>b{grid-column:2}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
@media print{.hero,.tag,i,pre{print-color-adjust:exact;-webkit-print-color-adjust:exact}article{break-inside:avoid}button{display:none}}`;

// The page is often opened straight from disk, where the clipboard API can be missing.
const SCRIPT = `for (const b of document.querySelectorAll('.fix button')) b.onclick = async () => {
  const pre = b.nextElementSibling;
  try { await navigator.clipboard.writeText(pre.textContent); b.textContent = 'Copied'; }
  catch { getSelection().selectAllChildren(pre); b.textContent = 'Selected'; }
  setTimeout(() => { b.textContent = 'Copy'; }, 2000);
};`;

export function html(r) {
  const tests = sorted(r.tests);
  const n = (v) => tests.filter((t) => t.verdict === v).length;
  const cards = tests.map((t, i) => [t, testCard(t, i)]);
  const pick = (strong) => cards.filter(([t]) => (t.verdict === 'strong') === strong).map(([, c]) => c).join('\n');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Test Saboteur report</title><style>${CSS}</style>
<div class="hero"><div>
  <div><p class="label">Trust score</p><div class="score">${r.score.percent ?? '–'}<small>/ 100</small></div>
  <h1>${esc(headline(r.score))}</h1>
  <p class="totals">${ORDER.filter(n).map((v) => `<b class="tag ${v}">${n(v)} ${LABEL[v][0].toLowerCase()}</b>`).join('')}</p></div>
  <div>${board(tests)}<p class="key"><span>✕ Not noticed</span><span>✓ Caught</span>${tests.some((t) => t.attempts.some((a) => a.outcome === 'no-effect')) ? '<span>– No effect</span>' : ''}</p></div>
</div></div>
<main>${pick(false)}
<div class="pass">${pick(true)}</div>
${r.skipped.length ? `<article class="out"><h2>${count(r.skipped.length, 'test')} left out</h2><ul>${r.skipped.map((s) => `<li><span>${esc(s.title)}</span><b>${esc(s.why)}</b></li>`).join('')}</ul></article>` : ''}
<p class="note">Trust score is the share of sabotages that made a test fail. Sabotages that took no effect are not counted. A missed sabotage is a prompt to look: the test may be weak, or that breakage may be outside its job. Sabotages chosen by: ${esc(r.planner)}. Made with <a href="https://github.com/omaimaasim/test-saboteur">test-saboteur</a>.</p>
</main><script>${SCRIPT}</script></html>`;
}
