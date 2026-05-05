import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

const allureResultsDir = process.env.ALLURE_RESULTS_DIR ?? 'allure-results';

/**
 * E2E base URL is the Vite dev server. Browser calls use `/api` (proxied to Express).
 * Test setup hits Express directly at `PLAYWRIGHT_API_DIRECT_URL` (default `http://127.0.0.1:3000`)
 * so JSON bodies are not dropped; see `tests/e2e/helpers/session.ts`.
 *
 * Tags (use on `test()` / `test.describe()` via `{ tag: ['@positive'] }`, etc.):
 * - @positive — happy paths
 * - @negative — expected failures (validation, auth errors, conflicts)
 * - @edge — boundaries, UX quirks, alternate formats, mocked routes
 * - @bonus — beyond core exercise flows (can combine with others)
 *
 * Run by tag: `npx playwright test --grep @positive` (see package.json `test:e2e:*` scripts).
 * **`@task2`** — EXERCISE.md Task 2 minimum (login + book + cancel); run `npm run test:e2e:task2`.
 */
const htmlReportFolder = 'tests/playwright-report';
const testOutputDir = 'tests/test-results';

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: testOutputDir,
  // Single in-memory patient + shared slots: parallel workers cause 409s on identical slots.
  workers: process.env.PW_WORKERS ? Number(process.env.PW_WORKERS) || 1 : 1,
  // Serial scheduling avoids cross-test interference on the shared in-memory API (single patient).
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter:
    process.env.ALLURE === '1'
      ? [
          ['list'],
          [
            'allure-playwright',
            {
              resultsDir: path.resolve(allureResultsDir),
              globalLabels: {
                epic: 'Task 2 — UI / Playwright tests',
                // One UI bucket in Allure; project name (chromium) must not become a second parentSuite.
                parentSuite: 'Task 2 — UI / Playwright tests',
              },
            },
          ],
          ['html', { open: 'never', outputFolder: htmlReportFolder }],
        ]
      : process.env.CI
        ? 'github'
        : [['list'], ['html', { open: 'never', outputFolder: htmlReportFolder }]],
  /**
   * Start API + Vite so `npm run test:e2e` works without manual terminals.
   * Set CI=1 to always spawn fresh servers; locally reuse if ports are already taken.
   */
  webServer: [
    {
      command: 'node server/index.js',
      port: 3000,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      // Avoid relying on `npm` in PATH (CI/sandbox); call Vite directly.
      command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173',
      cwd: 'frontend',
      port: 5173,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
