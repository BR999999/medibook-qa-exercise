import type { Locator } from '@playwright/test';
import { expect } from '@playwright/test';

function hmToMinutes(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  return h * 60 + m;
}

/** Every non-empty `<option value>` must be a slot start on or before `lastStartHm` (e.g. 16:30). */
export async function expectTimeSlotOptionsNotAfter(timeSelect: Locator, lastStartHm: string) {
  const cap = hmToMinutes(lastStartHm);
  const values = await timeSelect.locator('option').evaluateAll((els) =>
    (els as HTMLOptionElement[]).map((e) => e.value).filter(Boolean),
  );
  expect(values.length, 'expected at least one bookable time option').toBeGreaterThan(0);
  for (const v of values) {
    const mins = hmToMinutes(v);
    expect(mins, `slot ${v} must not start after ${lastStartHm}`).toBeLessThanOrEqual(cap);
  }
}
