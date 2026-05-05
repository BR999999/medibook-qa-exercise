import type { Page } from '@playwright/test';

export function formatLocalYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Node-side helper: today + N days in local calendar (aligns with Playwright fill for `type="date"`). */
export function formatDateInput(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return formatLocalYmd(d);
}

export function localYmdFromMaxMinusDays(maxYmd: string, minusDays: number): string {
  const d = new Date(`${maxYmd}T12:00:00`);
  d.setDate(d.getDate() - minusDays);
  return formatLocalYmd(d);
}

/** First calendar day matching `weekday` (0=Sun … 6=Sat) on or after "today" in the browser's local timezone. */
export async function firstBrowserLocalWeekdayOnOrAfter(
  page: Page,
  weekday: number,
  maxDays = 65,
): Promise<string | null> {
  return page.evaluate(
    ({ weekday: wd, maxDays: max }) => {
      function fmt(d: Date) {
        const y = d.getFullYear();
        const mo = String(d.getMonth() + 1).padStart(2, '0');
        const da = String(d.getDate()).padStart(2, '0');
        return `${y}-${mo}-${da}`;
      }
      const start = new Date();
      for (let i = 0; i < max; i++) {
        const d = new Date(start);
        d.setDate(d.getDate() + i);
        if (d.getDay() === wd) return fmt(d);
      }
      return null;
    },
    { weekday, maxDays },
  );
}

/**
 * First `weekday` on or after `minYmd` and on or before `maxYmd` (inclusive, local calendar strings).
 * Keeps schedule tests inside the booking `<input type="date">` window (avoids invalid fills / empty slot lists).
 */
export async function firstBrowserLocalWeekdayBetweenMinMax(
  page: Page,
  weekday: number,
  minYmd: string,
  maxYmd: string,
): Promise<string | null> {
  return page.evaluate(
    ({ weekday: wd, min, max }) => {
      function fmt(d: Date) {
        const y = d.getFullYear();
        const mo = String(d.getMonth() + 1).padStart(2, '0');
        const da = String(d.getDate()).padStart(2, '0');
        return `${y}-${mo}-${da}`;
      }
      const lo = new Date(`${min}T12:00:00`);
      for (let i = 0; i < 70; i++) {
        const d = new Date(lo);
        d.setDate(lo.getDate() + i);
        const ymd = fmt(d);
        if (ymd > max) return null;
        if (d.getDay() === wd) return ymd;
      }
      return null;
    },
    { weekday, min: minYmd, max: maxYmd },
  );
}

/**
 * Mon–Thu local YMD on or after calendar day (today + minAhead).
 * Dr. Chen’s UI only offers 09:00–16:30 starts Mon–Thu; Fri is shorter and weekends are empty — use this for stable afternoon bookings in E2E.
 */
export async function browserLocalMonThuOnOrAfterMinAhead(
  page: Page,
  minAhead: number,
  maxExtra = 8,
): Promise<string> {
  return page.evaluate(
    ({ minAhead: min, maxExtra: maxEx }) => {
      function fmt(d: Date) {
        const y = d.getFullYear();
        const mo = String(d.getMonth() + 1).padStart(2, '0');
        const da = String(d.getDate()).padStart(2, '0');
        return `${y}-${mo}-${da}`;
      }
      const capDate = new Date();
      capDate.setDate(capDate.getDate() + 60);
      const capYmd = fmt(capDate);

      const anchor = new Date();
      anchor.setDate(anchor.getDate() + min);
      for (let extra = 0; extra <= maxEx; extra++) {
        const d = new Date(anchor);
        d.setDate(d.getDate() + extra);
        const ymd = fmt(d);
        if (ymd > capYmd) break;
        const wd = d.getDay();
        if (wd >= 1 && wd <= 4) return ymd;
      }
      for (let back = 0; back <= 35; back++) {
        const d = new Date(capDate);
        d.setDate(capDate.getDate() - back);
        const ymd = fmt(d);
        if (ymd > capYmd) continue;
        const wd = d.getDay();
        if (wd >= 1 && wd <= 4) return ymd;
      }
      return capYmd;
    },
    { minAhead, maxExtra },
  );
}

/** Same calendar semantics as the booking UI: `${ymd}T${time}:00Z`. */
export async function browserLocalMonThuSlotForUi(
  page: Page,
  minAhead: number,
  timeHHMM = '11:30',
): Promise<{ ymd: string; timeHHMM: string; slotDatetime: string }> {
  const ymd = await browserLocalMonThuOnOrAfterMinAhead(page, minAhead);
  return { ymd, timeHHMM, slotDatetime: `${ymd}T${timeHHMM}:00Z` };
}

/**
 * Spreads E2E bookings across the 60-day window so fewer tests share the same calendar day
 * even before DB cleanup (belt-and-suspenders with `cancelAllBookedAppointmentsForPatient`).
 * Capped so `today + minAhead` stays inside the UI max (~60d) even with large `salt` / CI retries /
 * `--repeat-each` (see [testInfo.repeatEachIndex](https://playwright.dev/docs/api/class-testinfo#test-info-repeat-each-index)).
 */
export function e2eMonThuMinAheadBase(salt: number, retry: number, repeatEachIndex = 0): number {
  const raw = 8 + salt * 5 + retry * 9 + repeatEachIndex * 3;
  return Math.min(48, raw);
}

/** A Mon–Fri local Ymd at or before `maxYmd - daysBeforeMax`, so booking UI always has slots for Dr. Chen. */
export async function browserLocalWeekdayNearMax(
  page: Page,
  maxYmd: string,
  daysBeforeMax = 5,
): Promise<string> {
  return page.evaluate(
    ({ max, daysBefore }) => {
      function fmt(d: Date) {
        const y = d.getFullYear();
        const mo = String(d.getMonth() + 1).padStart(2, '0');
        const da = String(d.getDate()).padStart(2, '0');
        return `${y}-${mo}-${da}`;
      }
      const anchor = new Date(`${max}T12:00:00`);
      anchor.setDate(anchor.getDate() - daysBefore);
      for (let i = 0; i < 21; i++) {
        const d = new Date(anchor);
        d.setDate(d.getDate() - i);
        const wd = d.getDay();
        if (wd >= 1 && wd <= 5) return fmt(d);
      }
      return fmt(anchor);
    },
    { max: maxYmd, daysBefore: daysBeforeMax },
  );
}
