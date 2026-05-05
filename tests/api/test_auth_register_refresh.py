"""Positive and negative API validation for /auth/register and /auth/refresh."""

import uuid

import pytest
import requests


@pytest.mark.bonus
@pytest.mark.positive
def test_should_return_201_and_profile__when_register_with_required_fields(base_url, json_headers):
    email = f"apitest_{uuid.uuid4().hex[:10]}@example.com"
    response = requests.post(
        f"{base_url}/auth/register",
        json={"email": email, "password": "secretpass12", "name": "API Test User", "phone": "+15550001111"},
        headers=json_headers,
        timeout=15,
    )
    assert response.status_code == 201
    body = response.json()
    assert body.get("email") == email
    assert body.get("name") == "API Test User"
    assert "password" not in body
    assert "id" in body


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_400__when_register_missing_mandatory_field(base_url, json_headers):
    response = requests.post(
        f"{base_url}/auth/register",
        json={"email": f"missing_{uuid.uuid4().hex[:8]}@example.com", "password": "x"},
        headers=json_headers,
        timeout=15,
    )
    assert response.status_code == 400
    assert response.json().get("error") == "Email, password, and name are required"


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_409__when_register_duplicate_email(base_url, json_headers):
    response = requests.post(
        f"{base_url}/auth/register",
        json={"email": "patient@example.com", "password": "x", "name": "Dup"},
        headers=json_headers,
        timeout=15,
    )
    assert response.status_code == 409
    assert "registered" in response.json().get("error", "").lower()


@pytest.mark.bonus
@pytest.mark.positive
def test_should_return_200_and_new_access_token__when_refresh_with_valid_token(base_url, json_headers):
    login = requests.post(
        f"{base_url}/auth/login",
        json={"email": "patient@example.com", "password": "password123"},
        headers=json_headers,
        timeout=15,
    )
    assert login.status_code == 200
    refresh_token = login.json()["refresh_token"]

    refresh = requests.post(
        f"{base_url}/auth/refresh",
        json={"refresh_token": refresh_token},
        headers=json_headers,
        timeout=15,
    )
    assert refresh.status_code == 200
    body = refresh.json()
    assert "access_token" in body and body["access_token"]
    assert body.get("token_type") == "Bearer"
    assert body.get("expires_in") == 3600


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_401__when_refresh_missing_refresh_token(base_url, json_headers):
    response = requests.post(
        f"{base_url}/auth/refresh",
        json={},
        headers=json_headers,
        timeout=15,
    )
    assert response.status_code == 401
    assert response.json().get("error") == "Invalid refresh token"


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_401__when_refresh_with_unknown_refresh_token(base_url, json_headers):
    response = requests.post(
        f"{base_url}/auth/refresh",
        json={"refresh_token": "definitely.not.a.valid.jwt.token"},
        headers=json_headers,
        timeout=15,
    )
    assert response.status_code == 401
    assert response.json().get("error") == "Invalid refresh token"
