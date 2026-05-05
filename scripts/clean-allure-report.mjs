/**
 * Remove ./allure-report before `allure generate` so leftover widget/test-result
 * JSON (from older runs) cannot keep stale labels (e.g. Host) in the browser.
 */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const dir = join(root, 'allure-report');
try {
  rmSync(dir, { recursive: true, force: true });
} catch {
  /* ignore */
}
