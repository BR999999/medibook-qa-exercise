"""Shared helpers for API tests (not collected as tests)."""

import uuid
from datetime import datetime, timedelta, timezone


def unique_future_slot_iso(min_hours_ahead: int = 72) -> str:
    """UTC slot string that satisfies server lead-time and avoids collisions."""
    base = datetime.now(timezone.utc) + timedelta(hours=min_hours_ahead)
    jitter_minutes = int(uuid.uuid4().hex[:5], 16) % (24 * 60)
    dt = base + timedelta(minutes=jitter_minutes)
    dt = dt.replace(second=0, microsecond=0)
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def stable_pagination_slots(count: int = 3):
    """
    Near the 60-day booking ceiling, spaced apart so sort order is stable and
    collisions with other tests are unlikely (unique minute offset per process).
    """
    jitter = int(uuid.uuid4().hex[:4], 16) % 180
    anchor = datetime.now(timezone.utc) + timedelta(days=59) - timedelta(hours=2, minutes=jitter)
    anchor = anchor.replace(second=0, microsecond=0)
    slots = []
    for i in range(count):
        dt = anchor - timedelta(minutes=15 * i)
        slots.append(dt.strftime("%Y-%m-%dT%H:%M:%SZ"))
    return slots
