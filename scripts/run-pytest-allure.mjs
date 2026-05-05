/**
 * Run API tests with Allure output using the same Python that has allure-pytest installed.
 * Prefers `.venv` when present so `npm run test:all:allure` works after `pip install -r requirements.txt` in that venv.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const allureDir = process.argv[2] || 'allure-results';
const win = process.platform === 'win32';
const venvPython = win
  ? join(root, '.venv', 'Scripts', 'python.exe')
  : join(root, '.venv', 'bin', 'python');
const python =
  process.env.MEDIBOOK_PYTEST_PYTHON ||
  (existsSync(venvPython) ? venvPython : 'python3');

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', ...opts });
  return r.status ?? 1;
}

if (run(python, ['-c', 'import allure_pytest'], { stdio: 'pipe' }) !== 0) {
  console.error(
    '\nMediBook QA: `allure-pytest` is not installed for this interpreter:\n  ',
    python,
    '\n\nFix (recommended — use the project venv):\n',
    '  python3 -m venv .venv\n',
    win ? '  .venv\\Scripts\\pip install -r requirements.txt\n' : '  .venv/bin/pip install -r requirements.txt\n',
    '\nOr install into whatever `python3` points at:\n',
    '  pip3 install -r requirements.txt\n',
  );
  process.exit(1);
}

process.exit(
  run(python, ['-m', 'pytest', 'tests/api', `--alluredir=${allureDir}`]),
);
