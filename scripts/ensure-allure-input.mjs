/**
 * Before `allure generate`, ensure ./allure-results contains Allure test result files.
 * If merged dir is empty but split buckets exist (after `test:all:allure:steps`), run merge.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function countResultFiles(relDir) {
  const dir = join(root, relDir);
  if (!existsSync(dir)) return 0;
  return readdirSync(dir).filter((name) => name.endsWith('-result.json')).length;
}

function anyBucketHasResults() {
  return (
    countResultFiles('allure-results-task1') > 0 ||
    countResultFiles('allure-results-task2') > 0 ||
    countResultFiles('allure-results-task3') > 0
  );
}

let n = countResultFiles('allure-results');
if (n === 0 && anyBucketHasResults()) {
  spawnSync('node', ['scripts/merge-allure-results.mjs'], { cwd: root, stdio: 'inherit' });
  n = countResultFiles('allure-results');
}

if (n === 0) {
  console.error(
    '\nNo Allure raw results found (no *-result.json under ./allure-results).\n',
  );
  if (!anyBucketHasResults()) {
    console.error(
      'Split buckets are also empty: allure-results-task1 / task2 / task3.\n',
    );
  }
  console.error('Run tests with Allure enabled, then generate again:\n');
  console.error('  npm run test:all:allure\n');
  console.error('Or open report in one go:\n');
  console.error('  npm run test:all:allure:open\n');
  process.exit(1);
}
