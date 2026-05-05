# MediBook QA automation

Automated tests for the **MediBook** healthcare booking app. This submission covers **[EXERCISE.md](./EXERCISE.md) Task 1 (API), Task 2 (E2E), and Task 3 (SDK)** using **pytest + requests**, **Playwright + TypeScript**, and **Vitest** (mocked `fetch` for unit tests).

---

## Prerequisites

Install these on your machine:

| Requirement | Notes |
|-------------|--------|
| **Python** | **3.10+** — used for **Task 1** (`pytest`). Check with `python3 --version`. |
| **Node.js** | **18+** — used for the app, **Task 2** (Playwright), and **Task 3** (Vitest). Check with `node -v`. |
| **npm** | Bundled with Node. Check with `npm -v`. |
| **Chromium** | Required for **Task 2** only. Install once via Playwright after `npm install` (see below). |

**One-time setup** from the **repository root** (do this before running any task):

```bash
# Python env + dependencies for API tests
python3 -m venv .venv
source .venv/bin/activate          # Windows (cmd): .venv\Scripts\activate
pip install -r requirements.txt

# JavaScript dependencies + Playwright browser (Chromium)
npm install
npx playwright install chromium

# Frontend dependencies (Vite app used by E2E)
npm run install:frontend
```

For **Task 1**, use a terminal where the venv is active (`source .venv/bin/activate`) so `pytest` and Python packages resolve correctly.

---

## How to run Task 1, Task 2, and Task 3

Below, **minimum** = exactly what [EXERCISE.md](./EXERCISE.md) lists for that task; **full** = all tests in that folder.

### Task 1 — API (`pytest`)

| | |
|---|---|
| **Code** | `tests/api/` |
| **Minimum (5 scenarios)** | `npm run test:api:task1` |
| **Full API suite** | `npm run test:api` |
| **Needs running servers?** | **Yes** — the Express API must be on **port 3000** (`http://localhost:3000`). |

**Steps**

1. **Terminal A:** start the API and leave it running:

   ```bash
   npm run start:server
   ```

2. **Terminal B:** activate `.venv` if you use it, then run:

   ```bash
   npm run test:api:task1    # minimum
   # or
   npm run test:api          # full suite
   ```

More detail: [tests/api/README.md](./tests/api/README.md).

---

### Task 2 — E2E (`Playwright`)

| | |
|---|---|
| **Code** | `tests/e2e/` |
| **Minimum (3 flows: login, book, cancel)** | `npm run test:e2e:task2` |
| **Full E2E suite** | `npm run test:e2e` |
| **Needs running servers?** | **Usually no** — Playwright starts the API and Vite via `webServer` in `playwright.config.ts`. You must have run **`npm run install:frontend`** once. |

**Steps**

1. From the repo root:

   ```bash
   npm run test:e2e:task2    # minimum
   # or
   npm run test:e2e          # full suite
   ```

If ports **3000** or **5173** are busy, stop other processes using them or the run may fail or attach to the wrong instance.

More detail: [tests/e2e/README.md](./tests/e2e/README.md).

---

### Task 3 — SDK (`Vitest`)

| | |
|---|---|
| **Code** | `tests/sdk/` (SDK under test: `sdk/medibook.js`) |
| **Minimum (5 scenarios)** | `npm run test:sdk:task3` |
| **Full SDK unit suite** | `npm run test:sdk` |
| **Needs running servers?** | **No** — unit tests **mock** HTTP; no MediBook processes required. |

**Steps**

1. From the repo root:

   ```bash
   npm run test:sdk:task3    # minimum
   # or
   npm run test:sdk          # full suite
   ```

Optional live API smoke (not required for the exercise minimum): see **Optional SDK integration** under [Running test suites (reference)](#running-test-suites-reference).

More detail: [tests/sdk/README.md](./tests/sdk/README.md).

---

### Run all three tasks in order

Runs **Task 1 → Task 2 → Task 3** in one chain (`pytest`, then Playwright, then Vitest):

```bash
# Terminal A — API must be up before Task 1 runs
npm run start:server

# Terminal B
source .venv/bin/activate    # if using a venv for pytest
npm run test:all
```

**Important:** `npm run test:all` starts with **API tests**. Start **`npm run start:server`** first; Playwright’s auto-start does **not** help pytest.

---

## Test architecture (high level)

The exercise is implemented as **three independent layers** that exercise the same product through different surfaces. That separation keeps **HTTP contracts**, **browser journeys**, and **SDK unit behavior** testable without blending frameworks in one folder.

| Layer | Code location | Stack | What it validates |
|-------|---------------|-------|-------------------|
| **Task 1 — API** | `tests/api/` | pytest, `requests` | REST endpoints: status codes, JSON shapes, auth rules (direct HTTP to Express). |
| **Task 2 — E2E** | `tests/e2e/` | Playwright (TypeScript) | Real Chromium flows against Vite + proxied API; page objects and helpers under `tests/e2e/`. |
| **Task 3 — SDK** | `tests/sdk/` | Vitest | The booking **SDK** in `sdk/medibook.js`: methods, errors, and parsing using **mocked `fetch`** (optional live smoke: `MEDIBOOK_SDK_INTEGRATION`). |

**Mapping exercise tasks → filters**

| EXERCISE task | How tests are tagged | npm filter (minimum scope) |
|---------------|----------------------|----------------------------|
| Task 1 | pytest marker `task1` (see `pytest.ini`) | `npm run test:api:task1` |
| Task 2 | Playwright tag `@task2` | `npm run test:e2e:task2` |
| Task 3 | Vitest titles `[Task3.1]` … `[Task3.5]` | `npm run test:sdk:task3` |

**Cross-cutting buckets** (optional depth beyond the minimum rows above): the same **positive / negative / edge / bonus** idea is applied in each layer—pytest **markers**, Playwright **`@tags`**, and Vitest **`describe`/title filters**—so you can slice suites consistently (`test:api:positive`, `test:e2e:negative`, `test:sdk:edge`, etc.; see `package.json`).

**Runtime dependencies**

- **API tests** need the API listening (typically `http://localhost:3000`).
- **E2E** usually needs **no manual terminals**: `playwright.config.ts` starts the API and Vite via `webServer` unless ports are already in use.
- **SDK unit tests** need **no servers**; they stub network at the `fetch` boundary.

**Unified Allure report:** pytest, Playwright, and Vitest each emit Allure result JSON into **separate directories**, `scripts/merge-allure-results.mjs` merges into `./allure-results`, and `scripts/rebuild-allure-report.mjs` builds one `./allure-report` (suite labels and ordering are normalized for Task 1 / 2 / 3). Details: [Allure unified report](#allure-unified-report-details).

```mermaid
flowchart LR
  subgraph api[Task 1 API]
    pytest[pytest] --> express[Express API]
  end
  subgraph e2e[Task 2 E2E]
    pw[Playwright] --> vite[Vite UI]
    vite --> express2[Express API]
  end
  subgraph sdk[Task 3 SDK]
    vit[Vitest] --> sdkjs[sdk/medibook.js]
    vit -.->|mocked| fetch[fetch]
  end
```

---

## For reviewers — how to verify this submission

Follow **[Prerequisites](#prerequisites)** and **[How to run Task 1, Task 2, and Task 3](#how-to-run-task-1-task-2-and-task-3)** above. Quick order to validate the exercise minimums: **Task 3** (`npm run test:sdk:task3`) → **Task 2** (`npm run test:e2e:task2`) → **Task 1** (`npm run start:server` plus `npm run test:api:task1`).

- **`npm test`** runs **SDK tests only** (same as `npm run test:sdk`, not the Task 3 minimum filter alone).

### Optional: unified HTML report (Allure)

To generate a **single HTML report** for API + E2E + SDK (with merging and suite labels):

```bash
npm run test:all:allure
npm run allure:open
```

**Important:** open the report via the command above (local HTTP). Do **not** open `allure-report/index.html` as a `file://` URL — the UI may not load. More detail: [Allure unified report](#allure-unified-report-details) below.

### Submission packaging (per EXERCISE.md)

When zipping for submission: **exclude `node_modules/`** and other generated or local-only paths: `.venv/`, `allure-report/`, `allure-results*/`, `tests/playwright-report/`, `tests/test-results/`, `.pytest_cache/`, `__pycache__/`. Include this **README** so reviewers can run the same commands. Regenerate Allure or Playwright reports with the `npm` scripts in this file if needed.

---

## Test credentials (application)

From [EXERCISE.md](./EXERCISE.md):

- **Email:** `patient@example.com`
- **Password:** `password123`

---

## Running test suites (reference)

| Layer | Command | Needs running app? |
|-------|---------|---------------------|
| Task 1 minimum | `npm run test:api:task1` | Yes — API on port 3000 |
| Task 1 full | `npm run test:api` | Yes |
| Task 2 minimum | `npm run test:e2e:task2` | No — Playwright starts API + frontend |
| Task 2 full | `npm run test:e2e` | No — same |
| Task 3 minimum | `npm run test:sdk:task3` | No |
| Task 3 full | `npm run test:sdk` | No |

**Tagged / filtered runs:** `npm run test:api:positive`, `test:e2e:positive`, `test:sdk:positive`, etc. — see `package.json`.

**Playwright HTML report** (after E2E):

```bash
npx playwright show-report tests/playwright-report
```

Screenshots are **`only-on-failure`** in `playwright.config.ts`, so passing tests often have no screenshot — that is expected.

**Optional SDK integration smoke** (live API): `MEDIBOOK_SDK_INTEGRATION=1 npm run test:sdk:integration`

---

## Environment variables

| Variable | Purpose | Default |
|----------|---------|---------|
| `MEDIBOOK_API_BASE_URL` | API base for pytest / Playwright API login | `http://localhost:3000` |
| `PLAYWRIGHT_BASE_URL` | Browser base URL | `http://localhost:5173` |
| `MEDIBOOK_ALLURE_HOST` | Optional **Host** label in Allure | If unset, normalization uses a default label; set to your machine name or empty as needed |
| `MEDIBOOK_PYTEST_PYTHON` | Override Python used for Allure pytest wrapper | Auto: `.venv/bin/python` if present, else `python3` |

---

## CI

GitHub Actions runs the **SDK (Vitest)** suite on push/PR so mocked tests stay green without Python, Playwright, or secrets.

---

## Project layout

```text
tests/
  api/           # Task 1 — pytest
  e2e/           # Task 2 — Playwright (*.spec.ts, pages/)
  sdk/           # Task 3 — Vitest
pytest.ini       # pytest discovery
playwright.config.ts
vitest.config.ts
sdk/medibook.js  # SDK under test (Task 3)
```

---

## Allure unified report (details)

Use this section if you need the **combined** Allure HTML report or hit merge/normalization edge cases.

- **One command** that starts the API if port 3000 is free, runs **API → Playwright → Vitest** with Allure writers, merges results, and builds HTML: **`npm run test:all:allure`**. Then **`npm run allure:open`** (runs generate + opens browser).
- **Task order in the UI:** normalization (`scripts/normalize-allure-task-suites.mjs`) groups results under **Task 1 — API**, **Task 2 — UI / Playwright**, **Task 3 — SDK**, with sub-groups like **positive / negative / edge / bonus** where tags/markers exist.
- **Merging:** Each tool can overwrite shared filenames in `allure-results/`; the pipeline uses separate buckets (`allure-results-task1` / `task2` / `task3`), merges into `./allure-results`, then generates `./allure-report`.
- **No Java required:** reporting uses the **Node-based Allure 3** CLI (`allure` on npm). Python deps include `allure-pytest`.
- **Rebuild HTML only** from existing `./allure-results`: `npm run allure:generate`. **Reopen last build without regenerating:** `npm run allure:open:cached`.
- **Alternative static preview:** after generate, `npm run allure:preview` then open `http://127.0.0.1:5055/`.
- **Partial runs:** if you only ran one framework with Allure, regenerate from that `./allure-results` or re-run `npm run test:all:allure` for a full combined report.

---

## Original exercise brief

Full problem statement, API table, and submission rules: **[EXERCISE.md](./EXERCISE.md)**.
