import { test, expect } from '@playwright/test';
import jwt from 'jsonwebtoken';
import { DashboardPage } from './pages/DashboardPage';
import { AppointmentPage } from './pages/AppointmentPage';
import { LoginPage } from './pages/LoginPage';
import { apiDirectOrigin, appOrigin, cancelAllBookedAppointmentsForPatient, seedAuthToken } from './helpers/session';
import {
  browserLocalMonThuOnOrAfterMinAhead,
  e2eMonThuMinAheadBase,
  firstBrowserLocalWeekdayBetweenMinMax,
} from './helpers/dates';
import { expectTimeSlotOptionsNotAfter } from './helpers/timePicker';

const JWT_SECRET = 'test-secret-key-do-not-use-in-production';

test.describe('Bonus: guest and session edge cases', { tag: ['@bonus'] }, () => {
  test('redirects unauthenticated user from /book to login', { tag: ['@bonus', '@negative'] }, async ({
    page,
  }) => {
    await page.goto('/book');
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe('Bonus: authenticated edge cases', { tag: ['@bonus'] }, () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await seedAuthToken(page, baseURL);
    await page.goto('/');
    await cancelAllBookedAppointmentsForPatient(page);
  });

  test('shows API error when booking with expired access token', { tag: ['@bonus', '@negative'] }, async ({
    page,
  }, testInfo) => {
    const expired = jwt.sign(
      { id: 'pat_test789', email: 'patient@example.com', role: 'patient' },
      JWT_SECRET,
      { expiresIn: '-120s' },
    );

    const dashboard = new DashboardPage(page);
    await dashboard.openBookAppointment();

    await page.evaluate((t) => localStorage.setItem('access_token', t), expired);

    const booking = new AppointmentPage(page);
    const ymd = await browserLocalMonThuOnOrAfterMinAhead(
      page,
      e2eMonThuMinAheadBase(9, testInfo.retry, testInfo.repeatEachIndex),
    );
    await booking.fillBooking(ymd, '09:30', 'Expired token booking reason phrase');

    await booking.submitBooking();
    await expect(booking.errorBanner).toHaveText('Invalid or expired token');
  });

  test('logs out from booking page and leaves protected routes', { tag: ['@bonus', '@positive'] }, async ({
    page,
  }) => {
    const dashboard = new DashboardPage(page);
    await dashboard.openBookAppointment();

    await page.getByRole('button', { name: 'Logout' }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test('unverified patient sees phone verification message on book attempt', { tag: ['@bonus', '@negative'] }, async ({
    page,
    baseURL,
  }, testInfo) => {
    const api = apiDirectOrigin();
    const loginRes = await page.request.post(`${api}/auth/login`, {
      headers: { 'Content-Type': 'application/json' },
      data: JSON.stringify({ email: 'unverified@example.com', password: 'password123' }),
    });
    expect(loginRes.ok()).toBeTruthy();
    const { access_token: token } = await loginRes.json();

    await page.goto(`${appOrigin(baseURL)}/login`);
    await page.evaluate((t) => {
      localStorage.setItem('access_token', t);
    }, token);

    const dashboard = new DashboardPage(page);
    await page.goto('/');
    await dashboard.expectLoaded();
    await dashboard.openBookAppointment();

    const booking = new AppointmentPage(page);
    const ymd = await browserLocalMonThuOnOrAfterMinAhead(
      page,
      e2eMonThuMinAheadBase(10, testInfo.retry, testInfo.repeatEachIndex),
    );
    await booking.fillBooking(ymd, '10:00', 'Unverified patient booking reason text');

    await booking.submitBooking();
    await expect(booking.errorBanner).toHaveText(
      'Phone verification required. Please verify your phone number first.',
    );
  });

  test('server rejects visit reason longer than 500 characters', { tag: ['@bonus', '@negative'] }, async ({
    page,
  }, testInfo) => {
    const dashboard = new DashboardPage(page);
    await dashboard.openBookAppointment();

    const booking = new AppointmentPage(page);
    const ymd = await browserLocalMonThuOnOrAfterMinAhead(
      page,
      e2eMonThuMinAheadBase(11, testInfo.retry, testInfo.repeatEachIndex),
    );
    await booking.pickSlot(ymd, '11:30');
    await booking.reasonTextarea.evaluate((el) => el.removeAttribute('maxLength'));
    await booking.reasonTextarea.fill('x'.repeat(501));

    await booking.submitBooking();
    await expect(booking.errorBanner).toHaveText('Reason must be between 10 and 500 characters');
  });

  test('visit reason field enforces maxLength 500 in the DOM', { tag: ['@bonus', '@edge'] }, async ({ page }) => {
    const dashboard = new DashboardPage(page);
    await dashboard.openBookAppointment();
    const booking = new AppointmentPage(page);
    await expect(booking.reasonTextarea).toHaveAttribute('maxlength', '500');
  });

  test(
    'Mon–Thu time picker: no slot starts after 16:30 (covers Mon Tue Wed Thu)',
    { tag: ['@bonus', '@positive'] },
    async ({ page }) => {
      const dashboard = new DashboardPage(page);
      await dashboard.openBookAppointment();

      const booking = new AppointmentPage(page);
      const minDate = await booking.dateInput.getAttribute('min');
      const maxDate = await booking.dateInput.getAttribute('max');
      expect(minDate && maxDate).toBeTruthy();

      for (const weekday of [1, 2, 3, 4] as const) {
        const ymd = await firstBrowserLocalWeekdayBetweenMinMax(page, weekday, minDate!, maxDate!);
        expect(ymd, `expected weekday ${weekday} inside picker window`).toBeTruthy();
        await booking.dateInput.fill(ymd!);
        await expect(booking.timeSelect.locator('option[value="16:30"]')).toBeAttached({ timeout: 15_000 });
        await expectTimeSlotOptionsNotAfter(booking.timeSelect, '16:30');
        await expect(booking.timeSelect.locator('option[value="17:00"]')).toHaveCount(0);
      }
    },
  );
});
