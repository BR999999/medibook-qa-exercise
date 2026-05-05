"""Negative tests and edge cases for appointments API (validation, payloads, listing, timestamps)."""

from datetime import datetime, timedelta, timezone

import pytest
import requests

from helpers import stable_pagination_slots, unique_future_slot_iso

REQUIRED_APPOINTMENT_KEYS = {
    "id",
    "patient_id",
    "provider_id",
    "provider",
    "datetime",
    "end_time",
    "type",
    "reason",
    "status",
    "timezone",
    "created_at",
}


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_400__when_reason_shorter_than_minimum(base_url, headers, booking_payload_factory):
    payload = booking_payload_factory({"reason": "short"})
    response = requests.post(f"{base_url}/appointments", json=payload, headers=headers, timeout=15)
    assert response.status_code == 400
    assert response.json().get("error") == "Reason must be between 10 and 500 characters"


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_400__when_reason_exceeds_max_length(base_url, headers, booking_payload_factory):
    payload = booking_payload_factory({"reason": "x" * 501})
    response = requests.post(f"{base_url}/appointments", json=payload, headers=headers, timeout=15)
    assert response.status_code == 400
    assert response.json().get("error") == "Reason must be between 10 and 500 characters"


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_404__when_provider_id_unknown(base_url, headers, booking_payload_factory):
    payload = booking_payload_factory({"provider_id": "prov_does_not_exist"})
    response = requests.post(f"{base_url}/appointments", json=payload, headers=headers, timeout=15)
    assert response.status_code == 404
    assert "provider" in response.json().get("error", "").lower()


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_400__when_slot_datetime_invalid_format(base_url, headers, booking_payload_factory):
    payload = booking_payload_factory({"slot_datetime": "not-a-valid-iso8601"})
    response = requests.post(f"{base_url}/appointments", json=payload, headers=headers, timeout=15)
    assert response.status_code == 400
    assert "datetime" in response.json().get("error", "").lower() or "format" in response.json().get(
        "error", ""
    ).lower()


@pytest.mark.bonus
@pytest.mark.edge
def test_should_return_400__when_slot_inside_minimum_lead_time(base_url, headers, booking_payload_factory):
    soon = datetime.now(timezone.utc) + timedelta(minutes=30)
    payload = booking_payload_factory({"slot_datetime": soon.strftime("%Y-%m-%dT%H:%M:%SZ")})
    response = requests.post(f"{base_url}/appointments", json=payload, headers=headers, timeout=15)
    assert response.status_code == 400
    assert "2 hours" in response.json().get("error", "") or "advance" in response.json().get("error", "").lower()


@pytest.mark.bonus
@pytest.mark.edge
def test_should_return_400__when_slot_beyond_maximum_advance_window(base_url, headers, booking_payload_factory):
    too_far = datetime.now(timezone.utc) + timedelta(days=61)
    payload = booking_payload_factory(
        {"slot_datetime": too_far.replace(minute=0, second=0, microsecond=0).strftime("%Y-%m-%dT%H:%M:%SZ")}
    )
    response = requests.post(f"{base_url}/appointments", json=payload, headers=headers, timeout=15)
    assert response.status_code == 400
    assert "60 days" in response.json().get("error", "") or "advance" in response.json().get("error", "").lower()


@pytest.mark.bonus
@pytest.mark.negative
def test_should_return_409__when_double_booking_same_provider_slot(base_url, headers, booking_payload_factory):
    slot = unique_future_slot_iso(min_hours_ahead=80)
    first = booking_payload_factory({"slot_datetime": slot})
    r1 = requests.post(f"{base_url}/appointments", json=first, headers=headers, timeout=15)
    assert r1.status_code == 201
    dup = booking_payload_factory({"slot_datetime": slot})
    r2 = requests.post(f"{base_url}/appointments", json=dup, headers=headers, timeout=15)
    assert r2.status_code == 409
    # Stable API contract for provider double-booking (UI maps 409 to a patient-friendly sentence).
    assert r2.json().get("error") == "This time slot is no longer available"

    cleanup = requests.delete(
        f"{base_url}/appointments/{r1.json()['id']}",
        json={"cancellation_reason": "edge test cleanup"},
        headers=headers,
        timeout=15,
    )
    assert cleanup.status_code == 200


@pytest.mark.bonus
@pytest.mark.edge
def test_should_return_409_with_patient_same_time_message__when_patient_reuses_slot_datetime(
    base_url, headers, booking_payload_factory
):
    """Same instant for the same patient with a different provider hits the patient-conflict branch."""
    slot = unique_future_slot_iso(min_hours_ahead=85)
    first = booking_payload_factory(
        {"slot_datetime": slot, "provider_id": "prov_test123", "reason": "First booking reason text ok"}
    )
    r1 = requests.post(f"{base_url}/appointments", json=first, headers=headers, timeout=15)
    assert r1.status_code == 201
    second = booking_payload_factory(
        {
            "slot_datetime": slot,
            "provider_id": "prov_456",
            "type": "telehealth",
            "reason": "Second booking reason text ok",
        }
    )
    r2 = requests.post(f"{base_url}/appointments", json=second, headers=headers, timeout=15)
    assert r2.status_code == 409
    assert r2.json().get("error") == "You already have an appointment at this time"

    requests.delete(
        f"{base_url}/appointments/{r1.json()['id']}",
        json={"cancellation_reason": "patient conflict cleanup"},
        headers=headers,
        timeout=15,
    )


@pytest.mark.bonus
@pytest.mark.positive
def test_should_return_complete_appointment_payload__when_booking_succeeds(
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
    missing = REQUIRED_APPOINTMENT_KEYS - body.keys()
    assert not missing, f"Response missing keys: {missing}"
    assert isinstance(body["provider"], dict)
    assert body["provider"]["name"] == "Dr. Sarah Chen"
    assert body["provider"]["specialty"] == "Cardiology"
    assert body["provider"]["id"] == payload["provider_id"]
    assert body["timezone"] == payload["timezone"]
    # Timestamps must round-trip as ISO instants for clients and reporting.
    datetime.fromisoformat(body["datetime"].replace("Z", "+00:00"))
    datetime.fromisoformat(body["end_time"].replace("Z", "+00:00"))
    datetime.fromisoformat(body["created_at"].replace("Z", "+00:00"))

    requests.delete(
        f"{base_url}/appointments/{body['id']}",
        json={"cancellation_reason": "payload completeness cleanup"},
        headers=headers,
        timeout=15,
    )


@pytest.mark.bonus
@pytest.mark.edge
def test_should_return_list_sorted_desc_by_datetime__when_multiple_appointments_exist(
    base_url, headers, booking_payload_factory
):
    earlier = unique_future_slot_iso(min_hours_ahead=100)
    later = unique_future_slot_iso(min_hours_ahead=200)
    r_early = requests.post(
        f"{base_url}/appointments",
        json=booking_payload_factory({"slot_datetime": earlier, "reason": "First booking reason text"}),
        headers=headers,
        timeout=15,
    )
    r_late = requests.post(
        f"{base_url}/appointments",
        json=booking_payload_factory({"slot_datetime": later, "reason": "Second booking reason text"}),
        headers=headers,
        timeout=15,
    )
    assert r_early.status_code == 201 and r_late.status_code == 201

    listing = requests.get(f"{base_url}/appointments", headers=headers, timeout=15)
    assert listing.status_code == 200
    items = listing.json()["appointments"]
    id_early, id_late = r_early.json()["id"], r_late.json()["id"]
    idx_early = next((i for i, a in enumerate(items) if a["id"] == id_early), None)
    idx_late = next((i for i, a in enumerate(items) if a["id"] == id_late), None)
    assert idx_early is not None and idx_late is not None
    # Descending sort means the later appointment appears before the earlier one.
    assert idx_late < idx_early

    for apt_id in (r_early.json()["id"], r_late.json()["id"]):
        requests.delete(
            f"{base_url}/appointments/{apt_id}",
            json={"cancellation_reason": "edge sort cleanup"},
            headers=headers,
            timeout=15,
        )


@pytest.mark.bonus
@pytest.mark.edge
def test_should_return_total_and_slice__when_limit_and_offset_provided(
    base_url, headers, booking_payload_factory
):
    """Unknown keys like page/cursor are ignored; limit/offset drive slicing."""
    snap = requests.get(f"{base_url}/appointments", headers=headers, timeout=15)
    assert snap.status_code == 200
    total_before = snap.json()["total"]

    ids = []
    for slot in stable_pagination_slots(3):
        r = requests.post(
            f"{base_url}/appointments",
            json=booking_payload_factory(
                {"slot_datetime": slot, "reason": "Pagination isolation booking reason ok"}
            ),
            headers=headers,
            timeout=15,
        )
        assert r.status_code == 201, r.text
        ids.append(r.json()["id"])

    full = requests.get(f"{base_url}/appointments", headers=headers, timeout=15)
    assert full.status_code == 200
    body = full.json()
    assert body["total"] >= total_before + 3
    assert len(body["appointments"]) == body["total"]

    paged = requests.get(
        f"{base_url}/appointments",
        params={"limit": 2, "offset": 0, "page": 99, "cursor": "ignored"},
        headers=headers,
        timeout=15,
    )
    assert paged.status_code == 200
    pb = paged.json()
    assert set(pb.keys()) == {"appointments", "total", "limit", "offset"}
    assert pb["limit"] == 2 and pb["offset"] == 0
    assert pb["total"] == body["total"]
    assert len(pb["appointments"]) == min(2, pb["total"])

    page2 = requests.get(
        f"{base_url}/appointments",
        params={"limit": 2, "offset": 2},
        headers=headers,
        timeout=15,
    )
    assert page2.status_code == 200
    p2 = page2.json()
    assert p2["total"] == pb["total"]
    assert len(p2["appointments"]) == min(2, max(0, p2["total"] - 2))
    first_page_ids = {a["id"] for a in pb["appointments"]}
    second_page_ids = {a["id"] for a in p2["appointments"]}
    assert not first_page_ids.intersection(second_page_ids)

    ours = set(ids)
    listed = {a["id"] for a in body["appointments"]}
    assert ours.issubset(listed), "Created rows must appear in the unfiltered list."

    for apt_id in ids:
        requests.delete(
            f"{base_url}/appointments/{apt_id}",
            json={"cancellation_reason": "pagination test cleanup"},
            headers=headers,
            timeout=15,
        )


@pytest.mark.bonus
@pytest.mark.edge
def test_should_clamp_limit_and_coerce_offset__when_pagination_params_invalid(base_url, headers):
    r = requests.get(
        f"{base_url}/appointments",
        params={"limit": 500, "offset": -5},
        headers=headers,
        timeout=15,
    )
    assert r.status_code == 200
    b = r.json()
    assert b["limit"] == 100
    assert b["offset"] == 0


@pytest.mark.bonus
@pytest.mark.edge
def test_should_filter_by_status_and_date_range__when_query_params_provided(
    base_url, headers, booking_payload_factory
):
    slot = unique_future_slot_iso(min_hours_ahead=120)
    create = requests.post(
        f"{base_url}/appointments",
        json=booking_payload_factory({"slot_datetime": slot}),
        headers=headers,
        timeout=15,
    )
    assert create.status_code == 201
    apt_id = create.json()["id"]

    anchor = datetime.fromisoformat(slot.replace("Z", "+00:00"))
    window_start = (anchor - timedelta(days=1)).strftime("%Y-%m-%dT00:00:00Z")
    window_end = (anchor + timedelta(days=1)).strftime("%Y-%m-%dT23:59:59Z")

    filtered = requests.get(
        f"{base_url}/appointments",
        params={"status": "confirmed", "from": window_start, "to": window_end},
        headers=headers,
        timeout=15,
    )
    assert filtered.status_code == 200
    ids = {a["id"] for a in filtered.json()["appointments"]}
    assert apt_id in ids

    inverted = requests.get(
        f"{base_url}/appointments",
        params={"from": "2099-01-01T00:00:00Z", "to": "2000-01-01T00:00:00Z"},
        headers=headers,
        timeout=15,
    )
    assert inverted.status_code == 200
    # Inverted window yields empty set rather than error — documents tolerant filtering behaviour.
    assert apt_id not in {a["id"] for a in inverted.json()["appointments"]}

    requests.delete(
        f"{base_url}/appointments/{apt_id}",
        json={"cancellation_reason": "filter test cleanup"},
        headers=headers,
        timeout=15,
    )


@pytest.mark.bonus
@pytest.mark.edge
def test_should_accept_offset_datetime_string__when_slot_is_parseable(base_url, headers, booking_payload_factory):
    base = datetime.now(timezone.utc) + timedelta(days=10)
    base = base.replace(minute=0, second=0, microsecond=0)
    # Explicit offset instead of Z — server uses Date parsing; ensures clients can send TZ-aware strings.
    payload = booking_payload_factory(
        {"slot_datetime": base.strftime("%Y-%m-%dT%H:%M:%S+00:00"), "reason": "Offset datetime reason phrase"}
    )
    response = requests.post(f"{base_url}/appointments", json=payload, headers=headers, timeout=15)
    assert response.status_code == 201
    body = response.json()
    assert "datetime" in body
    requests.delete(
        f"{base_url}/appointments/{body['id']}",
        json={"cancellation_reason": "offset datetime cleanup"},
        headers=headers,
        timeout=15,
    )
