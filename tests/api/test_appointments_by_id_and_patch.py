"""GET/PATCH /appointments/:id — detail, auth, and reschedule validation."""

import pytest
import requests

from helpers import unique_future_slot_iso


@pytest.mark.bonus
@pytest.mark.positive
def test_should_return_200_and_same_payload__when_get_appointment_by_id(base_url, headers, booking_payload_factory):
    create = requests.post(
        f"{base_url}/appointments",
        json=booking_payload_factory(),
        headers=headers,
        timeout=15,
    )
    assert create.status_code == 201
    apt_id = create.json()["id"]

    got = requests.get(f"{base_url}/appointments/{apt_id}", headers=headers, timeout=15)
    assert got.status_code == 200
    body = got.json()
    assert body["id"] == apt_id
    assert "datetime" in body and "provider" in body and "status" in body
    assert body["provider"] == {
        "id": body.get("provider_id"),
        "name": "Dr. Sarah Chen",
        "specialty": "Cardiology",
    }

    requests.delete(
        f"{base_url}/appointments/{apt_id}",
        json={"cancellation_reason": "get by id cleanup"},
        headers=headers,
        timeout=15,
    )


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_401__when_get_appointment_by_id_without_auth(base_url):
    response = requests.get(f"{base_url}/appointments/apt_any_id", timeout=15)
    assert response.status_code == 401


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_404__when_get_appointment_unknown_id(base_url, headers):
    response = requests.get(f"{base_url}/appointments/apt_nonexistent_zzzzz", headers=headers, timeout=15)
    assert response.status_code == 404
    assert response.json().get("error") == "Appointment not found"


@pytest.mark.bonus
@pytest.mark.edge
def test_should_return_403__when_get_appointment_owned_by_other_patient(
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

    other = {**json_headers, "Authorization": f"Bearer {unverified_token}"}
    response = requests.get(f"{base_url}/appointments/{apt_id}", headers=other, timeout=15)
    assert response.status_code == 403
    assert response.json().get("error") == "Access denied"

    requests.delete(
        f"{base_url}/appointments/{apt_id}",
        json={"cancellation_reason": "403 get cleanup"},
        headers=headers,
        timeout=15,
    )


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_400__when_patch_reschedule_missing_slot_datetime(base_url, headers, booking_payload_factory):
    slot = unique_future_slot_iso(min_hours_ahead=100)
    create = requests.post(
        f"{base_url}/appointments",
        json=booking_payload_factory({"slot_datetime": slot}),
        headers=headers,
        timeout=15,
    )
    assert create.status_code == 201
    apt_id = create.json()["id"]

    patch = requests.patch(f"{base_url}/appointments/{apt_id}", json={}, headers=headers, timeout=15)
    assert patch.status_code == 400
    assert patch.json().get("error") == "New slot_datetime is required"

    requests.delete(
        f"{base_url}/appointments/{apt_id}",
        json={"cancellation_reason": "patch validation cleanup"},
        headers=headers,
        timeout=15,
    )


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_400__when_patch_reschedule_invalid_datetime(base_url, headers, booking_payload_factory):
    slot = unique_future_slot_iso(min_hours_ahead=105)
    create = requests.post(
        f"{base_url}/appointments",
        json=booking_payload_factory({"slot_datetime": slot}),
        headers=headers,
        timeout=15,
    )
    assert create.status_code == 201
    apt_id = create.json()["id"]

    patch = requests.patch(
        f"{base_url}/appointments/{apt_id}",
        json={"slot_datetime": "not-valid-iso"},
        headers=headers,
        timeout=15,
    )
    assert patch.status_code == 400
    assert "datetime" in patch.json().get("error", "").lower() or "format" in patch.json().get("error", "").lower()

    requests.delete(
        f"{base_url}/appointments/{apt_id}",
        json={"cancellation_reason": "patch invalid dt cleanup"},
        headers=headers,
        timeout=15,
    )


@pytest.mark.bonus
@pytest.mark.positive
def test_should_return_200__when_patch_reschedule_with_valid_future_slot(base_url, headers, booking_payload_factory):
    slot_a = unique_future_slot_iso(min_hours_ahead=110)
    slot_b = unique_future_slot_iso(min_hours_ahead=140)
    create = requests.post(
        f"{base_url}/appointments",
        json=booking_payload_factory({"slot_datetime": slot_a}),
        headers=headers,
        timeout=15,
    )
    assert create.status_code == 201
    apt_id = create.json()["id"]

    patch = requests.patch(
        f"{base_url}/appointments/{apt_id}",
        json={"slot_datetime": slot_b},
        headers=headers,
        timeout=15,
    )
    assert patch.status_code == 200
    patched = patch.json()
    assert patched.get("datetime") == slot_b
    assert patched.get("provider") == {
        "id": patched.get("provider_id"),
        "name": "Dr. Sarah Chen",
        "specialty": "Cardiology",
    }
    assert "updated_at" in patched and patched["updated_at"], "PATCH should stamp updated_at when the slot changes."
    assert patched.get("end_time"), "Reschedule should recompute end_time for the new slot."

    fetched = requests.get(f"{base_url}/appointments/{apt_id}", headers=headers, timeout=15)
    assert fetched.status_code == 200
    again = fetched.json()
    assert again.get("datetime") == slot_b
    assert again.get("updated_at") == patched.get("updated_at")
    assert again.get("end_time") == patched.get("end_time")

    requests.delete(
        f"{base_url}/appointments/{apt_id}",
        json={"cancellation_reason": "patch success cleanup"},
        headers=headers,
        timeout=15,
    )


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_409__when_patch_reschedule_targets_taken_provider_slot(
    base_url, headers, booking_payload_factory
):
    slot_a = unique_future_slot_iso(min_hours_ahead=115)
    slot_b = unique_future_slot_iso(min_hours_ahead=145)
    first = requests.post(
        f"{base_url}/appointments",
        json=booking_payload_factory({"slot_datetime": slot_a, "reason": "First patch conflict reason ok"}),
        headers=headers,
        timeout=15,
    )
    second = requests.post(
        f"{base_url}/appointments",
        json=booking_payload_factory({"slot_datetime": slot_b, "reason": "Second patch conflict reason ok"}),
        headers=headers,
        timeout=15,
    )
    assert first.status_code == 201 and second.status_code == 201
    apt_a = first.json()["id"]

    conflict = requests.patch(
        f"{base_url}/appointments/{apt_a}",
        json={"slot_datetime": slot_b},
        headers=headers,
        timeout=15,
    )
    assert conflict.status_code == 409
    assert conflict.json().get("error") == "This time slot is no longer available"

    for aid in (apt_a, second.json()["id"]):
        requests.delete(
            f"{base_url}/appointments/{aid}",
            json={"cancellation_reason": "patch 409 cleanup"},
            headers=headers,
            timeout=15,
        )
