# MediBook API tests (Task 1)

Integration tests against the running Express API (`npm run start:server`). Base URL: `MEDIBOOK_API_BASE_URL` or `http://localhost:3000`.

## Run commands

```bash
# From repo root — full API suite (requires server)
npm run test:api

# EXERCISE.md Task 1 — five minimum scenarios only (`@pytest.mark.task1`)
pytest -m task1 tests/api

# By category (markers)
pytest -m positive tests/api
pytest -m negative tests/api
pytest -m edge tests/api
pytest -m bonus tests/api
```

## EXERCISE Task 1 — minimum scenario coverage

| # | Scenario | Test (primary assertion) |
|---|----------|---------------------------|
| 1 | Login with valid credentials | `test_auth.py::test_should_return_200_and_jwt__when_login_with_valid_credentials` |
| 2 | Login with invalid credentials | `test_auth.py::test_should_return_401__when_login_with_invalid_credentials` |
| 3 | Book appointment (authenticated) | `test_appointments.py::test_should_return_201__when_book_appointment_authenticated` |
| 4 | Book appointment without authentication | `test_appointments.py::test_should_return_401__when_book_appointment_without_token` |
| 5 | Book with invalid data | `test_appointments.py::test_should_return_400__when_book_appointment_missing_required_fields` (empty reason / missing semantics) |

**Additional “invalid data” cases** (same scenario class; `@pytest.mark.task1` is only on the row above so `-m task1` stays exactly five tests):

- `test_appointments.py::test_should_return_400__when_book_appointment_invalid_type`
- `test_appointments.py::test_should_return_400_or_422__when_book_appointment_past_slot`
- `test_appointments_edge_cases.py` — reason length, unknown provider, bad ISO datetime, lead-time / window limits, conflicts, pagination, etc.

## Setup / auth handling

Shared fixtures live in `conftest.py`: session login, `headers` / `json_headers`, `booking_payload_factory`, and a startup check that the API matches this project’s contracts.

## Bonus (beyond Task 1)

Other modules under `tests/api/` cover register/refresh, `GET/PATCH` appointment by id, `GET/PATCH /patients/me`, and deeper appointment behaviour — see files and `pytest.ini` marker descriptions.
