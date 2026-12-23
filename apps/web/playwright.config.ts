import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  use: { baseURL: 'http://localhost:4173' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit-ipad', use: { ...devices['iPad (gen 7) landscape'], viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 } },
  ],
  webServer: [
    {
      command: 'npm run preview -- --host localhost --port 4173 --strictPort',
      url: 'http://localhost:4173',
      reuseExistingServer: false,
    },
    {
      command: 'vite build --config vite.e2e.config.ts && vite preview --config vite.e2e.config.ts --host localhost --port 4174 --strictPort',
      url: 'http://localhost:4174',
      reuseExistingServer: false,
    },
  ],
});
