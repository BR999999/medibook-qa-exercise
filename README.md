# MediBook QA automation

Automated tests for the **MediBook** healthcare booking app. This submission covers **[EXERCISE.md](./EXERCISE.md) Task 1 (API), Task 2 (E2E), and Task 3 (SDK)** using **pytest + requests**, **Playwright + TypeScript**, and **Vitest** (mocked `fetch` for unit tests).

**Submitting your work:** package a ZIP per [Submission ZIP (EXERCISE.md)](#submission-zip-exercisemd) — include **README** instructions, omit **`node_modules/`**, and optionally add a pre-built **`allure-report/`** so reviewers can open the combined report instantly.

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

#### Allure unified report (optional)

[EXERCISE.md](./EXERCISE.md) does **not** require this; it is an **optional** single HTML report that combines **Task 1 + Task 2 + Task 3**. Folders like `allure-report/` and `allure-results/` are **generated** (and gitignored). If they are missing, run the Allure pipeline first — **`npm run allure:open` alone will fail** until `*-result.json` files exist under `./allure-results`.

**How it relates to `npm run test:all`:** `npm run test:all:allure` runs the same three layers in order (pytest → Playwright → Vitest) but with Allure reporters enabled, merges raw output from **`allure-results-task1` / `task2` / `task3`** into **`./allure-results`**, then builds **`./allure-report`**. Suite labels are normalized so the UI groups **Task 1 — API**, **Task 2 — UI / Playwright**, and **Task 3 — SDK** (see `scripts/normalize-allure-task-suites.mjs`). **No Java / JDK required** — reporting uses the Node-based **Allure 3** CLI (`allure` on npm); Python deps include `allure-pytest`.

**Create the report and open it (one command):**

```bash
npm run test:all:allure:open
```

**Or in two steps:**

```bash
npm run test:all:allure
npm run allure:open
```

**Prerequisites:** same as [Prerequisites](#prerequisites) — Python venv + `pip install -r requirements.txt`, `npm install`, `npx playwright install chromium`, `npm run install:frontend`. **`npm run test:all:allure`** uses `scripts/with-api.mjs`: if nothing is listening on port **3000**, it starts the API for the run.

**Viewing the report:** use Allure’s server (`allure:open`), **`npm run allure:preview`** (then **http://127.0.0.1:5055/**), or serve `allure-report/` with Python (see [Submission ZIP (EXERCISE.md)](#submission-zip-exercisemd)). Do **not** open `allure-report/index.html` as a **`file://`** URL — the UI may not load.

**Regenerate HTML only** from an existing merged `./allure-results/`: `npm run allure:generate`. **Reopen the last build** without regenerating: `npm run allure:open:cached`. **Partial runs:** if only one framework wrote Allure results, re-run **`npm run test:all:allure`** for a full combined report, or merge/regenerate from the results you have.

**Bundle `allure-report/` in your submission ZIP** (optional, for reviewers): see [Submission ZIP (EXERCISE.md)](#submission-zip-exercisemd).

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

**Optional combined report:** for one HTML report spanning all tasks, see **[Allure unified report (optional)](#allure-unified-report-optional)** under [Run all three tasks in order](#run-all-three-tasks-in-order).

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

| | |
|---|---|
| Setup | [Prerequisites](#prerequisites) |
| Per-task commands | [How to run Task 1, Task 2, and Task 3](#how-to-run-task-1-task-2-and-task-3) |
| All three + Allure | [Run all three tasks in order](#run-all-three-tasks-in-order) |
| Command table only | [Running test suites (reference)](#running-test-suites-reference) |

Fastest check of **minimums**: Task 3 → Task 2 → Task 1. **`npm test`** = **`npm run test:sdk`** (not `test:sdk:task3`). Bundled **`allure-report/`**: open via [Submission ZIP](#submission-zip-exercisemd).

---

## Submission ZIP (EXERCISE.md)

Name: **`yourname-qa-exercise.zip`**. No **`node_modules/`** anywhere. Include **README** (this file).

**Include:** app + tests + configs (`server/`, `frontend/` without `frontend/node_modules`, `tests/`, `sdk/`, `scripts/`, `package.json`, `package-lock.json`, `pytest.ini`, `playwright.config.ts`, `vitest.config.ts`, `requirements.txt`, `tsconfig.json`, …). Optionally **`allure-report/`** (build with `npm run test:all:allure` — see [Allure unified report (optional)](#allure-unified-report-optional)).

**Exclude:** `node_modules/`, `.venv/`, `allure-results*`, `tests/playwright-report/`, `tests/test-results/`, `.pytest_cache/`, `__pycache__/`, `.DS_Store`.

**View bundled Allure (no install):** `python3 -m http.server 8765 --bind 127.0.0.1 --directory allure-report` → **http://127.0.0.1:8765/** (not `file://`). Or **`npm run allure:preview`** after `npm install`.

---

## Test credentials (application)

`patient@example.com` / `password123` ([EXERCISE.md](./EXERCISE.md)).

---

## Running test suites (reference)

Same commands as [How to run Task 1, Task 2, and Task 3](#how-to-run-task-1-task-2-and-task-3).

| Layer | Minimum | Full | App running? |
|-------|---------|------|--------------|
| Task 1 | `npm run test:api:task1` | `npm run test:api` | Yes |
| Task 2 | `npm run test:e2e:task2` | `npm run test:e2e` | Usually no (Playwright starts servers) |
| Task 3 | `npm run test:sdk:task3` | `npm run test:sdk` | No |

Filters: `test:api:positive`, `test:e2e:negative`, … — **`package.json`**. After E2E: **`npx playwright show-report tests/playwright-report`**. Screenshots: failure-only (`playwright.config.ts`). Live SDK smoke: **`MEDIBOOK_SDK_INTEGRATION=1 npm run test:sdk:integration`**.

---

## Environment variables

| Var | Default |
|-----|---------|
| `MEDIBOOK_API_BASE_URL` | `http://localhost:3000` |
| `PLAYWRIGHT_BASE_URL` | `http://localhost:5173` |
| `MEDIBOOK_ALLURE_HOST` | optional Allure host label |
| `MEDIBOOK_PYTEST_PYTHON` | `.venv/bin/python` or `python3` |

---

## CI

Push/PR: SDK (`vitest`) only.

---

## Project layout

```text
tests/api   tests/e2e   tests/sdk
pytest.ini  playwright.config.ts  vitest.config.ts  sdk/medibook.js
```

---

## Original exercise brief

**[EXERCISE.md](./EXERCISE.md)**
