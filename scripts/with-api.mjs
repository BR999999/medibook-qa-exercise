/**
 * If nothing is listening on 127.0.0.1:3000, start `node server/index.js` for the wrapped command,
 * then stop the child we started. If the port is already in use, assume the user (or another tool)
 * owns the API and do not kill it on exit.
 */
import { spawn } from 'node:child_process';
import net from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const host = '127.0.0.1';
const port = 3000;

function portOpen() {
  return new Promise((resolve) => {
    const s = net.createConnection({ port, host }, () => {
      s.end();
      resolve(true);
    });
    s.on('error', () => resolve(false));
  });
}

function waitForPort(timeoutMs = 45_000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const poll = async () => {
      if (Date.now() - start > timeoutMs) {
        reject(new Error(`Timed out waiting for ${host}:${port}`));
        return;
      }
      if (await portOpen()) resolve();
      else setTimeout(poll, 250);
    };
    poll();
  });
}

const dash = process.argv.indexOf('--');
const childArgv = dash === -1 ? process.argv.slice(2) : process.argv.slice(dash + 1);
if (childArgv.length === 0) {
  console.error('Usage: node scripts/with-api.mjs -- <command> [args...]');
  process.exit(1);
}

const alreadyUp = await portOpen();
let api;
if (!alreadyUp) {
  api = spawn('node', ['server/index.js'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env },
  });
  api.on('error', (err) => {
    console.error(err);
    process.exit(1);
  });
  try {
    await waitForPort();
  } catch (e) {
    console.error(e.message);
    api.kill('SIGTERM');
    process.exit(1);
  }
}

const child = spawn(childArgv[0], childArgv.slice(1), {
  cwd: root,
  stdio: 'inherit',
  shell: false,
  env: { ...process.env },
});

child.on('error', (err) => {
  console.error(err);
  if (api) api.kill('SIGTERM');
  process.exit(1);
});

const code = await new Promise((resolve) => {
  child.on('exit', (c, signal) => {
    resolve(signal ? 1 : (c ?? 1));
  });
});

if (api) {
  api.kill('SIGTERM');
}

process.exit(code);
