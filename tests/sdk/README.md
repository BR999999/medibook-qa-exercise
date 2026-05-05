# MediBook JavaScript SDK tests (EXERCISE Task 3)

Mocked `fetch` by default — **no servers required** for unit tests.

## Task 3 — minimum scenarios (EXERCISE.md)

| # | Scenario | Test (title prefix) |
|---|----------|---------------------|
| 1 | Authenticate with valid credentials | `[Task3.1]` in `medibook.sdk.test.js` |
| 2 | Authenticate with invalid credentials | `[Task3.2]` |
| 3 | Book appointment after authentication | `[Task3.3]` |
| 4 | Book appointment without authentication | `[Task3.4]` |
| 5 | Cancel an appointment | `[Task3.5]` |

Run tests whose titles reference Task 3 numbering:

```bash
npm run test:sdk:task3
```

## Files

| File | Purpose |
|------|---------|
| `medibook.sdk.test.js` | Core flows, error handling, network failures; Allure tag **`task3`** (from `vitest.config.ts` global labels) plus `@positive` / `@negative` / `@edge` / `@bonus` on suites |
| `medibook.sdk.validation.test.js` | Client-side validation (nested under `@bonus` → `@negative` / `@edge`) |
| `medibook.sdk.extended.test.js` | `getAppointment`, `listAppointments`, `rescheduleAppointment`, default `baseUrl` |
| `medibook.sdk.integration.test.js` | Live API smoke (**opt-in**, see below) |

## Bonus

- Malformed / empty API error bodies, 401 mid-session, 409 booking, cancel 404, `TypeError` on failed `fetch`.
- Extended helpers document SDK quirks (e.g. `rescheduleAppointment` returns JSON without throwing on HTTP errors).

## Live integration (optional)

With the API running:

```bash
MEDIBOOK_SDK_INTEGRATION=1 MEDIBOOK_API_BASE_URL=http://127.0.0.1:3000 npm run test:sdk -- tests/sdk/medibook.sdk.integration.test.js
```

Without `MEDIBOOK_SDK_INTEGRATION=1`, integration tests are **skipped**.

## Tag filter (Vitest)

```bash
npm run test:sdk:positive   # vitest run -t @positive
npm run test:sdk:negative
npm run test:sdk:edge
npm run test:sdk:bonus
```
