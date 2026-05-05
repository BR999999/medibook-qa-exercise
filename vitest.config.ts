import path from 'node:path';
import { defineConfig } from 'vitest/config';

const useAllure = process.env.ALLURE === '1';
const allureResultsDir = process.env.ALLURE_RESULTS_DIR ?? 'allure-results';

export default defineConfig({
  test: {
    /** Tag suites via `describe('@positive', …)` (and @negative, @edge, @bonus). Filter: `vitest run -t @positive`. EXERCISE Task 3 minimum: titles `[Task3.N]` — `npm run test:sdk:task3`. */
    environment: 'node',
    include: ['tests/sdk/**/*.test.js'],
    clearMocks: true,
    restoreMocks: true,
    ...(useAllure
      ? {
          setupFiles: ['allure-vitest/setup'],
          reporters: [
            'verbose',
            [
              'allure-vitest/reporter',
              {
                resultsDir: path.resolve(allureResultsDir),
                globalLabels: {
                  epic: 'Task 3 — SDK tests',
                  /** Same idea as Playwright `@task2` / pytest `task1` — appears on every SDK case in Allure tag filters. */
                  tag: 'task3',
                },
              },
            ],
          ],
        }
      : {}),
  },
});
