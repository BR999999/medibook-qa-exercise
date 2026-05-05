"""GET/PATCH /patients/me — auth, happy path, and field validation edges."""

import pytest
import requests


@pytest.mark.bonus
@pytest.mark.positive
def test_should_return_200_and_profile_shape__when_get_patients_me_authenticated(base_url, headers):
    response = requests.get(f"{base_url}/patients/me", headers=headers, timeout=15)
    assert response.status_code == 200
    body = response.json()
    assert body.get("email") == "patient@example.com"
    assert "password" not in body
    assert "name" in body and "id" in body
    assert body.get("primary_physician") == {"name": "Dr. Sarah Chen", "specialty": "Cardiology"}


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_401__when_get_patients_me_without_token(base_url):
    response = requests.get(f"{base_url}/patients/me", timeout=15)
    assert response.status_code == 401


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_401__when_get_patients_me_with_invalid_token(base_url, json_headers):
    response = requests.get(
        f"{base_url}/patients/me",
        headers={**json_headers, "Authorization": "Bearer not-a-jwt"},
        timeout=15,
    )
    assert response.status_code == 401
    assert "token" in response.json().get("error", "").lower() or "invalid" in response.json().get("error", "").lower()


@pytest.mark.bonus
@pytest.mark.positive
def test_should_return_200_and_update_allowed_fields__when_patch_patients_me(base_url, headers):
    response = requests.patch(
        f"{base_url}/patients/me",
        json={"name": "John Doe", "phone": "+1234567890"},
        headers=headers,
        timeout=15,
    )
    assert response.status_code == 200
    body = response.json()
    assert body.get("name") == "John Doe"
    assert body.get("phone") == "+1234567890"
    assert body.get("primary_physician") == {"name": "Dr. Sarah Chen", "specialty": "Cardiology"}

    refetch = requests.get(f"{base_url}/patients/me", headers=headers, timeout=15)
    assert refetch.status_code == 200
    persisted = refetch.json()
    assert persisted.get("name") == body.get("name")
    assert persisted.get("phone") == body.get("phone")
    assert persisted.get("primary_physician") == {"name": "Dr. Sarah Chen", "specialty": "Cardiology"}


@pytest.mark.bonus
@pytest.mark.edge
def test_should_ignore_disallowed_fields__when_patch_patients_me_sends_email(base_url, headers):
    """Server only allows name/phone; email must not be writable via this endpoint."""
    before = requests.get(f"{base_url}/patients/me", headers=headers, timeout=15).json()
    original_email = before["email"]

    response = requests.patch(
        f"{base_url}/patients/me",
        json={"email": "hacker@evil.com", "name": before.get("name", "John Doe")},
        headers=headers,
        timeout=15,
    )
    assert response.status_code == 200
    after = response.json()
    assert after.get("email") == original_email
    assert after.get("primary_physician") == {"name": "Dr. Sarah Chen", "specialty": "Cardiology"}


@pytest.mark.bonus
@pytest.mark.edge
def test_should_return_200__when_patch_patients_me_empty_body(base_url, headers):
    response = requests.patch(f"{base_url}/patients/me", json={}, headers=headers, timeout=15)
    assert response.status_code == 200
    body = response.json()
    assert "id" in body
    assert body.get("primary_physician") == {"name": "Dr. Sarah Chen", "specialty": "Cardiology"}
