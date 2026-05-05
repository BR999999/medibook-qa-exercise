"""Shared pytest fixtures for MediBook API tests.

Setup / auth handling (EXERCISE.md Task 1 deliverable):
- ``pytest_sessionstart`` — fails fast if ``MEDIBOOK_API_BASE_URL`` (default ``http://localhost:3000``)
  is unreachable or not this repo's MediBook API (login + profile shape checks).
- ``auth_token`` (session) — logs in as ``patient@example.com`` once; JWT reused for the session.
- ``headers`` — ``Authorization: Bearer …`` + ``Content-Type: application/json`` for authenticated calls.
- ``json_headers`` — JSON only (negative paths: no bearer).
- ``booking_payload_factory`` — valid default booking body with a unique future ``slot_datetime`` per call.
- ``unverified_token`` — second patient JWT for cross-user tests.

Run Task 1 minimum only: ``pytest -m task1`` (see ``tests/api/README.md``).
"""

import os

import pytest
import requests

from helpers import unique_future_slot_iso


def pytest_runtest_setup(item):
    """Tag each API case in Allure under Task 1 (requires ``allure-pytest``).

    The parameter must be named ``item`` — pytest/pluggy validates hookimpl
    signatures against the hookspec (``_item`` raises PluginValidationError).
    """
    try:
        import allure  # type: ignore[import-not-found,import-untyped]

        allure.dynamic.epic("Task 1 — API tests")
    except Exception:
        pass


def pytest_sessionstart(session):
    """Fail fast when the live server is not this repo's API (avoids flaky partial assertions)."""
    base_url = os.environ.get("MEDIBOOK_API_BASE_URL", "http://localhost:3000")
    try:
        login = requests.post(
            f"{base_url}/auth/login",
            json={"email": "patient@example.com", "password": "password123"},
            headers={"Content-Type": "application/json"},
            timeout=10,
        )
    except requests.RequestException as exc:
        pytest.exit(
            f"Cannot reach MediBook API at {base_url}: {exc}\n"
            "Start the server from the project root: npm run start:server",
            returncode=1,
        )
    if login.status_code != 200:
        pytest.exit(
            f"Login failed against {base_url} ({login.status_code}): {login.text}\n"
            "Start the server from the project root: npm run start:server",
            returncode=1,
        )
    token = login.json().get("access_token")
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    me = requests.get(f"{base_url}/patients/me", headers=headers, timeout=10)
    physician = (me.json() or {}).get("primary_physician")
    expected = {"name": "Dr. Sarah Chen", "specialty": "Cardiology"}
    if me.status_code != 200 or physician != expected:
        pytest.exit(
            f"GET /patients/me on {base_url} must return primary_physician == {expected!r} (got {physician!r}).\n"
            "Restart Node with the current server/index.js: npm run start:server",
            returncode=1,
        )
    lst = requests.get(f"{base_url}/appointments", headers=headers, timeout=10)
    body = lst.json() if lst.headers.get("content-type", "").startswith("application/json") else {}
    if lst.status_code != 200 or "total" not in body:
        pytest.exit(
            f"GET /appointments on {base_url} must include a total count (keys: {list(body.keys())}).\n"
            "Restart Node with the current server/index.js: npm run start:server",
            returncode=1,
        )
    for row in (body.get("appointments") or [])[:50]:
        prov = row.get("provider") or {}
        if prov.get("specialty") != "Cardiology" or prov.get("name") != "Dr. Sarah Chen":
            pytest.exit(
                "Each appointment must expose provider.name and provider.specialty "
                f"(row id={row.get('id')!r} had provider={prov!r}). Restart the API from this repo.",
                returncode=1,
            )


@pytest.fixture(scope="session")
def base_url():
    """API origin; override with MEDIBOOK_API_BASE_URL for non-default hosts."""
    return os.environ.get("MEDIBOOK_API_BASE_URL", "http://localhost:3000")


@pytest.fixture(scope="session")
def auth_token(base_url):
    """Log in once per session and reuse JWT (read-only for tests)."""
    response = requests.post(
        f"{base_url}/auth/login",
        json={"email": "patient@example.com", "password": "password123"},
        headers={"Content-Type": "application/json"},
        timeout=15,
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert "access_token" in payload and payload["access_token"], payload
    return payload["access_token"]


@pytest.fixture
def headers(auth_token):
    """Authenticated JSON request headers."""
    return {
        "Authorization": f"Bearer {auth_token}",
        "Content-Type": "application/json",
    }


@pytest.fixture
def json_headers():
    """JSON headers without auth (negative paths)."""
    return {"Content-Type": "application/json"}


@pytest.fixture
def unverified_token(base_url):
    """Second patient JWT for cross-user authorization checks."""
    response = requests.post(
        f"{base_url}/auth/login",
        json={"email": "unverified@example.com", "password": "password123"},
        headers={"Content-Type": "application/json"},
        timeout=15,
    )
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


@pytest.fixture
def booking_payload_factory():
    """Factory so each test uses an independent slot (no shared mutable booking state)."""

    def _make(overrides=None):
        payload = {
            "provider_id": "prov_test123",
            "slot_datetime": unique_future_slot_iso(),
            "type": "telehealth",
            "reason": "Annual checkup visit today",
            "timezone": "America/New_York",
        }
        if overrides:
            payload.update(overrides)
        return payload

    return _make
