"""API tests for /appointments (list, book, cancel).

EXERCISE.md Task 1 minimum rows 3–5 map here (book authenticated, unauthenticated, invalid payloads).
"""

from datetime import datetime, timedelta, timezone

import pytest
import requests


@pytest.mark.task1
@pytest.mark.positive
def test_should_return_201__when_book_appointment_authenticated(
    base_url, headers, booking_payload_factory
):
    payload = booking_payload_factory()
    response = requests.post(
        f"{base_url}/appointments",
        json=payload,
        headers=headers,
        timeout=15,
    )
    assert response.status_code == 201
    body = response.json()
    assert body.get("status") == "confirmed"
    assert body.get("provider_id") == payload["provider_id"]
    assert body.get("datetime") == payload["slot_datetime"]
    assert "id" in body
    assert body.get("provider") == {
        "id": payload["provider_id"],
        "name": "Dr. Sarah Chen",
        "specialty": "Cardiology",
    }


@pytest.mark.task1
@pytest.mark.negative
def test_should_return_401__when_book_appointment_without_token(
    base_url, json_headers, booking_payload_factory
):
    payload = booking_payload_factory()
    response = requests.post(
        f"{base_url}/appointments",
        json=payload,
        headers=json_headers,
        timeout=15,
    )
    assert response.status_code == 401
    assert "error" in response.json()


@pytest.mark.task1
@pytest.mark.negative
def test_should_return_400__when_book_appointment_missing_required_fields(
    base_url, headers, booking_payload_factory
):
    payload = booking_payload_factory({"reason": ""})
    response = requests.post(
        f"{base_url}/appointments",
        json=payload,
        headers=headers,
        timeout=15,
    )
    assert response.status_code == 400
    err = response.json().get("error", "")
    assert "required" in err.lower() or "missing" in err.lower()


@pytest.mark.negative
def test_should_return_400__when_book_appointment_invalid_type(
    base_url, headers, booking_payload_factory
):
    payload = booking_payload_factory({"type": "invalid-type"})
    response = requests.post(
        f"{base_url}/appointments",
        json=payload,
        headers=headers,
        timeout=15,
    )
    assert response.status_code == 400
    assert "error" in response.json()


@pytest.mark.negative
def test_should_return_400_or_422__when_book_appointment_past_slot(
    base_url, headers, booking_payload_factory
):
    # Server uses 400 today; 422 is accepted so the suite stays stable if validation semantics change.
    past = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
    payload = booking_payload_factory({"slot_datetime": past})
    response = requests.post(
        f"{base_url}/appointments",
        json=payload,
        headers=headers,
        timeout=15,
    )
    assert response.status_code in (400, 422)
    assert "error" in response.json()


@pytest.mark.negative
@pytest.mark.bonus
def test_should_return_401__when_list_appointments_unauthenticated(base_url):
    response = requests.get(f"{base_url}/appointments", timeout=15)
    assert response.status_code == 401
    assert "error" in response.json()


@pytest.mark.positive
@pytest.mark.bonus
def test_should_return_200_and_list__when_list_appointments_authenticated(base_url, headers):
    response = requests.get(f"{base_url}/appointments", headers=headers, timeout=15)
    assert response.status_code == 200
    body = response.json()
    assert "appointments" in body
    assert isinstance(body["appointments"], list)
    assert body.get("total") == len(body["appointments"])
    assert set(body.keys()) == {"appointments", "total"}


@pytest.mark.positive
@pytest.mark.bonus
def test_should_return_200_and_cancelled_shape__when_cancel_existing_appointment(
    base_url, headers, booking_payload_factory
):
    create = requests.post(
        f"{base_url}/appointments",
        json=booking_payload_factory(),
        headers=headers,
        timeout=15,
    )
    assert create.status_code == 201
    apt_id = create.json()["id"]

    delete = requests.delete(
        f"{base_url}/appointments/{apt_id}",
        json={"cancellation_reason": "Test cleanup"},
        headers=headers,
        timeout=15,
    )
    assert delete.status_code in (200, 204)
    if delete.status_code == 200:
        body = delete.json()
        assert body.get("status") == "cancelled"
        assert body.get("id") == apt_id


@pytest.mark.negative
@pytest.mark.bonus
def test_should_return_404__when_cancel_nonexistent_appointment(base_url, headers):
    response = requests.delete(
        f"{base_url}/appointments/apt_does_not_exist_00000",
        json={"cancellation_reason": "none"},
        headers=headers,
        timeout=15,
    )
    assert response.status_code == 404
    assert "error" in response.json()


@pytest.mark.edge
@pytest.mark.bonus
def test_should_return_403__when_cancel_appointment_owned_by_another_user(
    base_url, headers, unverified_token, booking_payload_factory, json_headers
):
    create = requests.post(
        f"{base_url}/appointments",
        json=booking_payload_factory(),
        headers=headers,
        timeout=15,
    )
    assert create.status_code == 201
    apt_id = create.json()["id"]

    other_headers = {
        **json_headers,
        "Authorization": f"Bearer {unverified_token}",
    }
    response = requests.delete(
        f"{base_url}/appointments/{apt_id}",
        json={"cancellation_reason": "should be denied"},
        headers=other_headers,
        timeout=15,
    )
    assert response.status_code == 403
    assert "error" in response.json()

    cleanup = requests.delete(
        f"{base_url}/appointments/{apt_id}",
        json={"cancellation_reason": "Test cleanup"},
        headers=headers,
        timeout=15,
    )
    assert cleanup.status_code == 200


@pytest.mark.negative
@pytest.mark.bonus
def test_should_return_400__when_post_malformed_json_body(base_url, headers):
    # Raw body must not be valid JSON so express.json rejects it.
    response = requests.post(
        f"{base_url}/appointments",
        data="{not-json",
        headers={"Authorization": headers["Authorization"], "Content-Type": "application/json"},
        timeout=15,
    )
    assert response.status_code == 400
    assert "error" in response.json()
