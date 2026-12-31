import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  use: { baseURL: 'http://localhost:4173', viewport: { width: 1000, height: 640 } },
  webServer: { command: 'node server.js', url: 'http://localhost:4173', reuseExistingServer: false },
});
