// Minimal Playwright reporter: one record per test, including Playwright's own test id.
'use strict';
const fs = require('node:fs');

module.exports = class {
  constructor() { this.tests = new Map(); this.errors = []; }
  printsToStdio() { return true; }
  onError(error) { this.errors.push(error.message ?? String(error)); }
  onTestEnd(test, result) {
    const project = test.parent.project()?.name;
    this.tests.set(test.id, {
      id: test.id,
      title: test.titlePath().slice(3).join(' › ') + (project ? ` [${project}]` : ''),
      file: test.location.file,
      line: test.location.line,
      status: result.status,
      expected: test.expectedStatus,
      duration: result.duration,
      error: result.error?.message,
    });
  }
  onEnd() {
    fs.writeFileSync(process.env.SABOTEUR_RESULTS, JSON.stringify({ tests: [...this.tests.values()], errors: this.errors }));
  }
};
