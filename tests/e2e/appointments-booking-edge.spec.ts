import { test, expect } from '@playwright/test';
import { DashboardPage } from './pages/DashboardPage';
import { AppointmentPage } from './pages/AppointmentPage';
import { apiDirectOrigin, cancelAllBookedAppointmentsForPatient, loginPatientViaApi, seedAuthToken } from './helpers/session';
import {
  browserLocalMonThuOnOrAfterMinAhead,
  browserLocalMonThuSlotForUi,
  browserLocalWeekdayNearMax,
  e2eMonThuMinAheadBase,
  firstBrowserLocalWeekdayBetweenMinMax,
} from './helpers/dates';

test.describe('Appointment booking edge cases', { tag: ['@bonus'] }, () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await seedAuthToken(page, baseURL);
    await page.goto('/');
    await cancelAllBookedAppointmentsForPatient(page);
  });

  test(
    'date picker min/max match browser local today and today+60 (no UTC "yesterday")',
    { tag: ['@edge', '@bonus'] },
    async ({ page }) => {
      const dashboard = new DashboardPage(page);
      await dashboard.openBookAppointment();

      const bounds = await page.evaluate(() => {
        function formatLocalYmd(d: Date) {
          const y = d.getFullYear();
          const m = String(d.getMonth() + 1).padStart(2, '0');
          const day = String(d.getDate()).padStart(2, '0');
          return `${y}-${m}-${day}`;
        }
        const t = new Date();
        const cap = new Date(t);
        cap.setDate(cap.getDate() + 60);
        return { min: formatLocalYmd(t), max: formatLocalYmd(cap) };
      });

      const dateInput = page.locator('input[type="date"]');
      const min = await dateInput.getAttribute('min');
      const max = await dateInput.getAttribute('max');
      expect(min).toBe(bounds.min);
      expect(max).toBe(bounds.max);
      expect(min! <= max!).toBe(true);
    },
  );

  test('should book successfully on last selectable day with telehealth type', { tag: ['@positive', '@bonus'] }, async ({
    page,
  }, testInfo) => {
    /**
     * Doctor is fixed to Dr. Sarah Chen in UI; data-testid="book-provider" would support multi-doctor flows.
     */
    const dashboard = new DashboardPage(page);
    await dashboard.openBookAppointment();

    const booking = new AppointmentPage(page);
    const maxDate = await page.locator('input[type="date"]').getAttribute('max');
    expect(maxDate).toBeTruthy();
    // UI max is local calendar +60d; server uses rolling 60×24h — pick a weekday inside the window (slots are Mon–Fri).
    const safeYmd = await browserLocalWeekdayNearMax(page, maxDate!, 5 + testInfo.repeatEachIndex);

    await booking.pickSlot(safeYmd, '11:00');
    await page.locator('main form select').nth(1).selectOption('telehealth');
    await booking.reasonTextarea.fill('Telehealth edge case booking reason text');

    await booking.submitBooking();
    await expect(booking.successBanner).toBeVisible({ timeout: 20_000 });
  });

  test('should show client error when reason is too short before hitting network', { tag: ['@negative', '@bonus'] }, async ({
    page,
  }, testInfo) => {
    const dashboard = new DashboardPage(page);
    await dashboard.openBookAppointment();

    const booking = new AppointmentPage(page);
    const ymd = await browserLocalMonThuOnOrAfterMinAhead(page, e2eMonThuMinAheadBase(0, testInfo.retry, testInfo.repeatEachIndex));
    await booking.pickSlot(ymd, '10:00');
    await booking.reasonTextarea.fill('short');

    let posts = 0;
    await page.route('**/api/appointments', async (route) => {
      if (route.request().method() === 'POST') posts += 1;
      await route.continue();
    });

    await booking.submitBooking();
    await expect(booking.errorBanner).toHaveText(
      'Please provide more details about your visit (at least 10 characters)',
    );
    expect(posts, 'validation should block the booking POST').toBe(0);
  });

  test('should disable confirm CTA while booking request is in flight', { tag: ['@edge', '@bonus'] }, async ({
    page,
  }, testInfo) => {
    const dashboard = new DashboardPage(page);
    await dashboard.openBookAppointment();

    const booking = new AppointmentPage(page);
    const ymd = await browserLocalMonThuOnOrAfterMinAhead(page, e2eMonThuMinAheadBase(1, testInfo.retry, testInfo.repeatEachIndex));
    await booking.fillBooking(ymd, '13:00', 'Submitting state booking reason phrase');

    await page.route('**/api/appointments', async (route) => {
      if (route.request().method() === 'POST') {
        await new Promise((r) => setTimeout(r, 600));
      }
      await route.continue();
    });

    const submit = booking.confirmButton;
    await submit.click();
    await expect(submit).toBeDisabled({ timeout: 10_000 });
    await expect(submit).toHaveText(/Booking/i);
  });

  test('should not send duplicate booking POSTs on rapid double activation', { tag: ['@negative', '@bonus'] }, async ({
    page,
  }, testInfo) => {
    const dashboard = new DashboardPage(page);
    await dashboard.openBookAppointment();

    const booking = new AppointmentPage(page);
    const ymd = await browserLocalMonThuOnOrAfterMinAhead(page, e2eMonThuMinAheadBase(2, testInfo.retry, testInfo.repeatEachIndex));
    await booking.fillBooking(ymd, '16:00', 'Double submit race booking reason text');

    let posts = 0;
    await page.route('**/api/appointments', async (route) => {
      if (route.request().method() === 'POST') posts += 1;
      await route.continue();
    });

    const submit = booking.confirmButton;
    await submit.click({ clickCount: 2, delay: 0 });

    await expect(booking.successBanner).toBeVisible({ timeout: 25_000 });
    expect(posts, 'double activation should not create parallel duplicate bookings').toBe(1);
  });

  test('should send booking payload with ISO-UTC slot timestamp and browser timezone', { tag: ['@positive', '@bonus'] }, async ({
    page,
  }, testInfo) => {
    const dashboard = new DashboardPage(page);
    await dashboard.openBookAppointment();

    const booking = new AppointmentPage(page);
    const ymd = await browserLocalMonThuOnOrAfterMinAhead(page, e2eMonThuMinAheadBase(3, testInfo.retry, testInfo.repeatEachIndex));
    await booking.fillBooking(ymd, '10:30', 'Timezone and timestamp payload verification text');

    let capturedBody: Record<string, unknown> | null = null;
    await page.route('**/api/appointments', async (route) => {
      if (route.request().method() === 'POST') {
        capturedBody = route.request().postDataJSON() as Record<string, unknown>;
      }
      await route.continue();
    });

    await booking.submitBooking();
    await expect(booking.successBanner).toBeVisible({ timeout: 20_000 });
    if (!capturedBody) {
      throw new Error('expected booking POST body to be captured');
    }
    expect(String(capturedBody['slot_datetime'] ?? '')).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00Z$/);
    const tz = String(capturedBody['timezone'] ?? '');
    expect(tz.length).toBeGreaterThan(0);
    // IANA zones use Area/City; some environments report "UTC".
    expect(tz === 'UTC' || /^[A-Za-z_]+\/[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+)?$/.test(tz)).toBe(true);
  });

  test('should render appointment datetime exactly as locale formatter output', { tag: ['@positive', '@edge', '@bonus'] }, async ({
    page,
  }) => {
    const fixedIso = '2030-03-15T14:30:00Z';
    await page.route('**/api/appointments?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          appointments: [
            {
              id: 'apt_ui_time_1',
              patient_id: 'pat_123',
              provider_id: 'prov_test123',
              provider: { id: 'prov_test123', name: 'Dr. Sarah Chen', specialty: 'Cardiology' },
              datetime: fixedIso,
              end_time: '2030-03-15T15:00:00Z',
              type: 'telehealth',
              reason: 'Mocked appointment for datetime rendering assertion',
              status: 'confirmed',
              timezone: 'America/New_York',
              created_at: '2030-03-01T12:00:00Z',
            },
          ],
          total: 1,
        }),
      });
    });

    await page.goto('/appointments');
    await expect(page.getByRole('heading', { name: /My Appointments/i })).toBeVisible();
    await expect(page.locator('.appointment-item .datetime').first()).toBeVisible({ timeout: 15_000 });

    const expected = await page.evaluate((iso) => {
      return new Date(iso).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    }, fixedIso);
    await expect(page.locator('.appointment-item .datetime').first()).toHaveText(expected);
  });

  test('should show slot-unavailable copy when API returns 409 for same provider and time', { tag: ['@negative', '@bonus'] }, async ({
    page,
    baseURL,
  }, testInfo) => {
    const { slotDatetime, ymd: dateInput, timeHHMM } = await browserLocalMonThuSlotForUi(
      page,
      e2eMonThuMinAheadBase(5, testInfo.retry, testInfo.repeatEachIndex),
      '11:30',
    );
    const api = apiDirectOrigin();

    const { access_token: token } = await loginPatientViaApi(page, baseURL);

    const seed = await page.request.post(`${api}/appointments`, {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      data: JSON.stringify({
        provider_id: 'prov_test123',
        slot_datetime: slotDatetime,
        type: 'telehealth',
        reason: 'Seeded booking for conflict scenario text',
        timezone: 'America/New_York',
      }),
    });
    expect(seed.ok(), await seed.text()).toBeTruthy();
    const seeded = await seed.json();

    const dashboard = new DashboardPage(page);
    await dashboard.openBookAppointment();

    const booking = new AppointmentPage(page);
    await booking.pickSlot(dateInput, timeHHMM);
    await booking.reasonTextarea.fill('UI conflict retry booking reason phrase');
    await booking.submitBooking();

    await expect(booking.errorBanner).toHaveText(
      'This slot is no longer available. Please select another time.',
    );

    const del = await page.request.fetch(`${api}/appointments/${seeded.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      data: JSON.stringify({ cancellation_reason: 'e2e 409 conflict cleanup' }),
    });
    expect(del.ok()).toBeTruthy();
  });

  test(
    'Friday uses provider schedule end: last selectable slot is 12:30',
    { tag: ['@edge', '@bonus'] },
    async ({ page }) => {
      const dashboard = new DashboardPage(page);
      await dashboard.openBookAppointment();

      const booking = new AppointmentPage(page);
      const minDate = await booking.dateInput.getAttribute('min');
      const maxDate = await booking.dateInput.getAttribute('max');
      expect(minDate && maxDate).toBeTruthy();
      const friday = await firstBrowserLocalWeekdayBetweenMinMax(page, 5, minDate!, maxDate!);
      expect(friday, 'expected a Friday inside the picker window').toBeTruthy();

      await booking.dateInput.fill(friday!);

      await expect(booking.timeSelect.locator('option[value="12:30"]')).toBeAttached({ timeout: 15_000 });
      await expect(booking.timeSelect.locator('option[value="12:30"]')).toHaveCount(1);
      await expect(booking.timeSelect.locator('option[value="13:00"]')).toHaveCount(0);
      await expect(booking.timeSelect.locator('option[value="16:30"]')).toHaveCount(0);
    },
  );

  test(
    'Mon–Thu upper limit: last slot start is 16:30 (09:00–17:00 window, 30m steps)',
    { tag: ['@positive', '@edge', '@bonus'] },
    async ({ page }) => {
      const dashboard = new DashboardPage(page);
      await dashboard.openBookAppointment();

      const booking = new AppointmentPage(page);
      const minDate = await booking.dateInput.getAttribute('min');
      const maxDate = await booking.dateInput.getAttribute('max');
      expect(minDate && maxDate).toBeTruthy();
      const wednesday = await firstBrowserLocalWeekdayBetweenMinMax(page, 3, minDate!, maxDate!);
      expect(wednesday).toBeTruthy();

      await booking.dateInput.fill(wednesday!);

      await expect(booking.timeSelect.locator('option[value="16:30"]')).toBeAttached({ timeout: 15_000 });
      await expect(booking.timeSelect.locator('option[value="16:30"]')).toHaveCount(1);
      await expect(booking.timeSelect.locator('option[value="17:00"]')).toHaveCount(0);
    },
  );

  test(
    'weekend day has no bookable time options (only placeholder)',
    { tag: ['@negative', '@edge', '@bonus'] },
    async ({ page }) => {
      const dashboard = new DashboardPage(page);
      await dashboard.openBookAppointment();

      const booking = new AppointmentPage(page);
      const minDate = await booking.dateInput.getAttribute('min');
      const maxDate = await booking.dateInput.getAttribute('max');
      expect(minDate && maxDate).toBeTruthy();
      const saturday = await firstBrowserLocalWeekdayBetweenMinMax(page, 6, minDate!, maxDate!);
      expect(saturday).toBeTruthy();

      await booking.dateInput.fill(saturday!);

      const options = booking.timeSelect.locator('option');
      await expect(options).toHaveCount(1);
      await expect(options.first()).toHaveAttribute('value', '');
    },
  );
});
