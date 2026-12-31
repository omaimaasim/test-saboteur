// These functions run inside the browser page, so each one must be self-contained.
'use strict';

function reconScript() {
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  addEventListener('click', (e) => {
    const el = e.target.closest?.('button,a,[role=button],input[type=submit],input[type=button]');
    const label = el && clean(el.innerText || el.value || el.getAttribute('aria-label')).slice(0, 80);
    if (label) window.__saboteur?.({ kind: 'click', label });
  }, true);
}

function reconSnapshot() {
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const visible = (el) => el.checkVisibility ? el.checkVisibility() : !!el.offsetParent;
  const money = /(?:[$€£₹]|\bRs\.?|\bPKR|\bUSD|\bEUR)\s?\d[\d,]*(?:\.\d+)?/;
  const texts = [];
  const appeared = [];
  const prices = [];
  // role=status/alert is where apps announce the result of an action
  for (const el of document.querySelectorAll('[role=status],[role=alert],[aria-live]')) {
    const t = clean(el.innerText);
    if (t && t.length <= 120 && visible(el)) appeared.push(t);
  }
  for (const el of document.querySelectorAll('h1,h2,h3,[role=status],[role=alert],[aria-live]')) {
    const t = clean(el.innerText);
    if (t && t.length <= 120 && visible(el)) texts.push(t);
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode() && prices.length < 40) {
    const el = walker.currentNode.parentElement;
    const found = walker.currentNode.data.match(money);
    if (found && el && visible(el)) {
      prices.push({ amount: found[0], text: clean(el.innerText).slice(0, 80), testId: el.closest('[data-testid]')?.dataset.testid });
    }
  }
  const unique = (a) => [...new Set(a)];
  return { texts: unique(texts).slice(0, 40), appeared: unique(appeared), prices };
}

function sabotageScript({ type, target }) {
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  let reported = false;
  const hit = () => {
    if (reported) return;
    reported = true;
    window.__saboteur?.();
  };

  if (type === 'dead-button') {
    for (const event of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      addEventListener(event, (e) => {
        const el = e.target.closest?.('button,a,[role=button],input[type=submit],input[type=button]');
        if (!el || clean(el.innerText || el.value || el.getAttribute('aria-label')).slice(0, 80) !== target) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (event === 'click') hit();
      }, true);
    }
    return;
  }

  const breakIt = {
    'wrong-price': () => {
      const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
      const money = /((?:[$€£₹]|\bRs\.?|\bPKR|\bUSD|\bEUR)\s?)(\d[\d,]*(?:\.\d+)?)/g;
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (['SCRIPT', 'STYLE'].includes(node.parentElement?.tagName)) continue;
        const next = node.data.replace(money, (_, sign, n) => sign + n.replace(/,/g, '').replace(/\d+/, '0').replace(/\.\d+/, (d) => d.replace(/\d/g, '0')));
        if (next !== node.data) { node.data = next; hit(); }
      }
    },
    'wrong-text': () => {
      for (const el of matches()) {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const nodes = [];
        while (walker.nextNode()) if (walker.currentNode.data.trim()) nodes.push(walker.currentNode);
        nodes.forEach((n, i) => { n.data = i ? '' : 'undefined'; });
        if (nodes.length) hit();
      }
    },
    'missing-element': () => {
      for (const el of matches()) { el.style.setProperty('display', 'none', 'important'); hit(); }
    },
  }[type];

  // Order numbers and dates change between runs, so long numbers are compared loosely.
  function matches() {
    const loose = (t) => t.replace(/\d{3,}/g, '#');
    return [...document.querySelectorAll('h1,h2,h3,[role=status],[role=alert],[aria-live]')]
      .filter((el) => loose(clean(el.innerText)) === loose(target));
  }

  new MutationObserver(breakIt).observe(document, { childList: true, subtree: true, characterData: true });
  addEventListener('DOMContentLoaded', breakIt);
}

module.exports = { reconScript, reconSnapshot, sabotageScript };
