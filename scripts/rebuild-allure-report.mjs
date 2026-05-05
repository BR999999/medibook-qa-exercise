/**
 * Single, ordered pipeline to rebuild ./allure-report from ./allure-results.
 * Used by `npm run allure:generate` and `npm run allure:open` so the HTML is never
 * a mix of old widget files and new `index.html` (no reliance on nested npm pre-hooks).
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const reportName = 'QA Automation Exercise: MediBook Application';

function runNode(script, args = []) {
  const r = spawnSync(process.execPath, [join(root, 'scripts', script), ...args], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  });
  if (r.error) throw r.error;
  if (r.status !== 0) process.exit(r.status === null ? 1 : r.status);
}

function runNpxAllureGenerate() {
  const r = spawnSync(
    'npx',
    ['allure', 'generate', './allure-results', '--output', 'allure-report', '--name', reportName],
    {
      cwd: root,
    stdio: 'inherit',
    env: process.env,
    shell: process.platform === 'win32',
  },
  );
  if (r.error) throw r.error;
  if (r.status !== 0) process.exit(r.status === null ? 1 : r.status);
}

runNode('ensure-allure-input.mjs');
runNode('normalize-allure-task-suites.mjs');
runNode('clean-allure-report.mjs');
runNpxAllureGenerate();
runNode('strip-allure-gtag-from-report.mjs');
runNode('inject-report-banner.mjs');
