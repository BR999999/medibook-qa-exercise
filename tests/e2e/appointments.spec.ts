import { test, expect } from '@playwright/test';
import { DashboardPage } from './pages/DashboardPage';
import { AppointmentPage } from './pages/AppointmentPage';
import { cancelAllBookedAppointmentsForPatient, seedAuthToken } from './helpers/session';
import { browserLocalMonThuOnOrAfterMinAhead, e2eMonThuMinAheadBase } from './helpers/dates';

test.describe('Appointments (pre-auth via API)', () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await seedAuthToken(page, baseURL);
    await page.goto('/');
    await cancelAllBookedAppointmentsForPatient(page);
  });

  test('should show confirmation when user books an appointment', { tag: ['@positive', '@task2'] }, async ({
    page,
  }, testInfo) => {
    const dashboard = new DashboardPage(page);
    await dashboard.openBookAppointment();

    const appointments = new AppointmentPage(page);
    const futureDate = await browserLocalMonThuOnOrAfterMinAhead(
      page,
      e2eMonThuMinAheadBase(6, testInfo.retry, testInfo.repeatEachIndex),
    );
    await appointments.fillBooking(
      futureDate,
      '15:00',
      'Playwright booking reason for annual visit',
    );
    await appointments.submitBooking();

    await expect(appointments.successBanner).toBeVisible();
    await expect(appointments.successBanner).toContainText(/Appointment Booked/i);
  });

  test('should remove appointment from list when user cancels', { tag: ['@positive', '@task2'] }, async ({
    page,
  }, testInfo) => {
    const dashboard = new DashboardPage(page);
    await dashboard.openBookAppointment();

    const booking = new AppointmentPage(page);
    const futureDate = await browserLocalMonThuOnOrAfterMinAhead(
      page,
      e2eMonThuMinAheadBase(7, testInfo.retry, testInfo.repeatEachIndex),
    );
    await booking.fillBooking(
      futureDate,
      '14:30',
      'Playwright cancel flow reason text here',
    );
    await booking.submitBooking();
    await expect(booking.successBanner).toBeVisible({ timeout: 15_000 });

    await page.goto('/appointments');
    await expect(page.getByRole('heading', { name: /My Appointments/i })).toBeVisible();

    const reasonSnippet = 'Playwright cancel flow reason text here';
    const cancelBtn = booking.cancelButtonForProvider('Dr. Sarah Chen', reasonSnippet);
    await expect(cancelBtn).toBeVisible({ timeout: 20_000 });

    page.once('dialog', (d) => d.accept());
    await cancelBtn.click();

    // The app keeps cancelled rows; assert the row we cancelled (not an older cancelled duplicate).
    const row = page
      .locator('.appointment-item')
      .filter({ hasText: reasonSnippet })
      .filter({ has: page.locator('.status-cancelled') })
      .first();
    await expect(row.locator('.status-cancelled')).toBeVisible();
    await expect(row.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  });

  test('should redirect to login when session cleared mid-flight', { tag: ['@bonus', '@negative'] }, async ({
    page,
  }) => {
    await page.evaluate(() => {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
    });
    await page.goto('/login');
    await page.goto('/appointments');
    await expect(page).toHaveURL(/\/login/);
  });
});
