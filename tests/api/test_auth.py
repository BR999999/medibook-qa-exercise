"""API tests for /auth/login.

EXERCISE.md Task 1 rows 1–2: valid and invalid login (see ``@pytest.mark.task1``).
"""

import pytest
import requests


@pytest.mark.task1
@pytest.mark.positive
def test_should_return_200_and_jwt__when_login_with_valid_credentials(base_url, json_headers):
    response = requests.post(
        f"{base_url}/auth/login",
        json={"email": "patient@example.com", "password": "password123"},
        headers=json_headers,
        timeout=15,
    )
    assert response.status_code == 200
    body = response.json()
    assert "access_token" in body
    # JWTs are long opaque strings; this guards against empty or placeholder tokens.
    assert isinstance(body["access_token"], str) and len(body["access_token"]) > 20
    assert body.get("token_type") == "Bearer"
    assert "refresh_token" in body
    assert body.get("expires_in") == 3600


@pytest.mark.task1
@pytest.mark.negative
def test_should_return_401__when_login_with_invalid_credentials(base_url, json_headers):
    response = requests.post(
        f"{base_url}/auth/login",
        json={"email": "patient@example.com", "password": "wrong-password"},
        headers=json_headers,
        timeout=15,
    )
    assert response.status_code == 401
    body = response.json()
    assert "error" in body
    assert "Invalid" in body["error"] or "invalid" in body["error"].lower()


@pytest.mark.negative
@pytest.mark.bonus
def test_should_return_400__when_login_with_missing_email(base_url, json_headers):
    response = requests.post(
        f"{base_url}/auth/login",
        json={"password": "password123"},
        headers=json_headers,
        timeout=15,
    )
    assert response.status_code == 400
    body = response.json()
    assert "error" in body


@pytest.mark.negative
@pytest.mark.bonus
def test_should_return_400__when_login_with_missing_password(base_url, json_headers):
    response = requests.post(
        f"{base_url}/auth/login",
        json={"email": "patient@example.com"},
        headers=json_headers,
        timeout=15,
    )
    assert response.status_code == 400
    body = response.json()
    assert "error" in body


@pytest.mark.negative
@pytest.mark.bonus
def test_should_return_400__when_login_with_empty_email_string(base_url, json_headers):
    # Empty string is treated as missing so validation fails before credential check.
    response = requests.post(
        f"{base_url}/auth/login",
        json={"email": "", "password": "password123"},
        headers=json_headers,
        timeout=15,
    )
    assert response.status_code == 400
    assert "error" in response.json()
