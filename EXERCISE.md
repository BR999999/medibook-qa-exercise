# QA Automation Exercise: MediBook Application

## Overview

This exercise evaluates your ability to write automated tests for a healthcare appointment booking application. You will write tests across three layers: API, Frontend (E2E), and SDK.

**Requirements:**
- Use any tools/frameworks you're comfortable with
- You may use AI tools (ChatGPT, Copilot, etc.) to assist you
- Write clean, maintainable test code
- Include both positive and negative test cases
- Go beyond the minimum scenarios if you identify important cases to cover

---

## Application Overview

**MediBook** is a healthcare appointment booking platform:

| Layer | Tech | URL |
|-------|------|-----|
| Frontend | React + Vite | http://localhost:5173 |
| Backend | Node.js + Express | http://localhost:3000 |

---

## Quick Start

```bash
# Terminal 1: Start Backend
npm install && npm run start:server

# Terminal 2: Start Frontend
npm run install:frontend && npm run start:frontend
```

**Test Credentials:**
- Email: `patient@example.com`
- Password: `password123`

---

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/login` | Login, returns JWT |
| GET | `/appointments` | List appointments |
| POST | `/appointments` | Book appointment |
| DELETE | `/appointments/:id` | Cancel appointment |

**Sample Booking Request:**
```json
{
  "provider_id": "prov_test123",
  "slot_datetime": "2025-01-20T14:00:00Z",
  "type": "telehealth",
  "reason": "Annual checkup",
  "timezone": "America/New_York"
}
```

---

## Exercise Tasks

### Task 1: API Test Automation

Write automated API tests using any framework you prefer (e.g., Postman, REST Assured, Cypress, SuperTest, etc.).

**Minimum scenarios to cover:**

| # | Scenario |
|---|----------|
| 1 | Login with valid credentials |
| 2 | Login with invalid credentials |
| 3 | Book appointment (authenticated) |
| 4 | Book appointment without authentication |
| 5 | Book with invalid data |

**Deliverable:** Working test code with assertions. Include setup/auth handling.

**Bonus:** Add additional test cases you think are important (edge cases, error handling, etc.).

---

### Task 2: Frontend E2E Test Automation

Write automated E2E tests using any framework you prefer (e.g., Cypress, Playwright, Selenium, etc.).

**Minimum user flows to cover:**

| # | Flow |
|---|------|
| 1 | User login |
| 2 | Book an appointment |
| 3 | Cancel an appointment |

**Deliverable:** Working test code.

**Bonus:** Add additional user flows or edge cases (e.g., validation errors, session expiry, etc.).

---

### Task 3: SDK Test Automation

Write tests for the JavaScript SDK (`sdk/medibook.js`).

**Minimum scenarios to cover:**

| # | Scenario |
|---|----------|
| 1 | Authenticate with valid credentials |
| 2 | Authenticate with invalid credentials |
| 3 | Book appointment after authentication |
| 4 | Book appointment without authentication |
| 5 | Cancel an appointment |

**Deliverable:** Working test code with mocks/stubs for API calls (or integration tests against running server).

**Bonus:** Add tests for error handling, token refresh, network failures, etc.

---

## Submission

Submit your work as a **ZIP file** named `yourname-qa-exercise.zip`.

**Important:**
- Do NOT include `node_modules/` folders
- Include a README with instructions to run your tests