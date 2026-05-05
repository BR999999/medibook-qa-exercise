# MediBook Playwright E2E (EXERCISE Task 2)

## Prerequisites

Backend (`npm run start:server`) and frontend (`npm run start:frontend`), or rely on `playwright.config.ts` `webServer` when running `npm run test:e2e`.

## Task 2 — minimum flows (EXERCISE.md)

| # | Flow | Test | Playwright tag |
|---|------|------|----------------|
| 1 | User login | `auth.spec.ts` — *should land on dashboard when user logs in successfully* | `@task2` |
| 2 | Book an appointment | `appointments.spec.ts` — *should show confirmation when user books an appointment* | `@task2` |
| 3 | Cancel an appointment | `appointments.spec.ts` — *should remove appointment from list when user cancels* | `@task2` |

Run **only** those three checks:

```bash
npm run test:e2e:task2
# same as:
npx playwright test --grep @task2
```

## Bonus / extra coverage (selection-friendly)

| Area | Spec files |
|------|------------|
| Validation, mobile login, booking hints | `auth.spec.ts` |
| Session cleared, pre-seeded auth | `appointments.spec.ts` |
| Slots, double-submit, 409 UI, schedule bounds | `appointments-booking-edge.spec.ts` |
| Guest redirect, expired JWT, unverified user, long reason, time picker | `bonus-flows.spec.ts` |
| Dashboard nav → appointments, telehealth switch, cancel dialog dismiss | `navigation-and-dialogs.spec.ts` |

## Tags

`@positive`, `@negative`, `@edge`, `@bonus`, and **`@task2`** on the three minimum flows. Filter examples:

```bash
npx playwright test --grep @bonus
npx playwright test --grep "@positive"
```

## Report

```bash
npx playwright show-report tests/playwright-report
```
