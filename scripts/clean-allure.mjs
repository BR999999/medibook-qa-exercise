import { rmSync } from 'node:fs';

for (const dir of [
  'allure-results',
  'allure-report',
  'allure-results-task1',
  'allure-results-task2',
  'allure-results-task3',
]) {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}
