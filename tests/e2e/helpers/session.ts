import type { Page } from '@playwright/test';

/** Vite dev origin; matches `use.baseURL` in `playwright.config.ts`. */
export function appOrigin(baseURL?: string | null): string {
  return (baseURL ?? 'http://127.0.0.1:5173').replace(/\/$/, '');
}

/**
 * Express origin for test setup calls (login, seed data). Prefer direct HTTP to the API
 * so JSON bodies are not lost via the Vite dev proxy + Playwright's request client.
 * Override with PLAYWRIGHT_API_DIRECT_URL (e.g. http://localhost:3000).
 */
export function apiDirectOrigin(): string {
  return (process.env.PLAYWRIGHT_API_DIRECT_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
}

const loginJson = JSON.stringify({
  email: 'patient@example.com',
  password: 'password123',
});

export async function loginPatientViaApi(
  page: Page,
  _baseURL?: string | null,
): Promise<{ access_token: string }> {
  const api = apiDirectOrigin();
  const res = await page.request.post(`${api}/auth/login`, {
    headers: { 'Content-Type': 'application/json' },
    data: loginJson,
  });
  if (!res.ok()) {
    throw new Error(`Login failed ${res.status()}: ${await res.text()}`);
  }
  return res.json();
}

/**
 * Prime localStorage once. Avoid `addInitScript`: it re-runs on every navigation and would
 * resurrect a token after tests clear `localStorage` (e.g. logout / session expiry cases).
 */
export async function seedAuthToken(page: Page, baseURL?: string | null) {
  const { access_token: token } = await loginPatientViaApi(page, baseURL);
  await page.goto(`${appOrigin(baseURL)}/login`);
  await page.evaluate((t) => {
    localStorage.setItem('access_token', t);
  }, token);
}

/**
 * Clear all appointment rows for the default E2E patient: DELETE confirmed (cancels) and
 * DELETE cancelled (server purges row) so repeat runs never leave duplicate list rows / 409s.
 */
export async function cancelAllBookedAppointmentsForPatient(page: Page): Promise<void> {
  const api = apiDirectOrigin();
  const { access_token: token } = await loginPatientViaApi(page);
  const res = await page.request.get(`${api}/appointments`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok()) return;
  const body = (await res.json()) as { appointments?: { id: string; status?: string }[] };
  const list = body.appointments;
  if (!Array.isArray(list)) return;
  for (const apt of list) {
    if (!apt?.id) continue;
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
    const data = JSON.stringify({ cancellation_reason: 'e2e cleanup between tests' });
    const url = `${api}/appointments/${apt.id}`;
    // First DELETE on a confirmed appointment only sets status to cancelled (row stays).
    // Second DELETE hits the idempotent branch and removes the row (see server/index.js).
    for (let pass = 0; pass < 2; pass++) {
      const del = await page.request.fetch(url, { method: 'DELETE', headers, data });
      if (pass === 1 && del.status() === 404) break;
    }
  }
}
