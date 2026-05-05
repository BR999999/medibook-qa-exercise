/**
 * Merge split Allure output dirs into ./allure-results for `allure generate`.
 * Order: Task 1 (API) → Task 2 (Playwright) → Task 3 (SDK). Shared filenames
 * (e.g. environment.properties) last-writer-wins per merge step; buckets stay separate until merge.
 */
import { cpSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const out = 'allure-results';
const buckets = ['allure-results-task1', 'allure-results-task2', 'allure-results-task3'];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

for (const dir of buckets) {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    continue;
  }
  for (const name of names) {
    const from = join(dir, name);
    try {
      if (!statSync(from).isFile()) continue;
    } catch {
      continue;
    }
    cpSync(from, join(out, name));
  }
}
