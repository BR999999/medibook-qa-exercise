import { test, expect } from '@playwright/test';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { AppointmentPage } from './pages/AppointmentPage';
import { cancelAllBookedAppointmentsForPatient, seedAuthToken } from './helpers/session';
import { browserLocalMonThuOnOrAfterMinAhead, e2eMonThuMinAheadBase } from './helpers/dates';

test.describe('Navigation and confirm-dialog edge cases', { tag: ['@bonus'] }, () => {
  test('should reach My Appointments via dashboard nav after login', { tag: ['@positive', '@edge'] }, async ({
    page,
  }) => {
    await page.goto('/login');
    const login = new LoginPage(page);
    await login.login('patient@example.com', 'password123');

    const dashboard = new DashboardPage(page);
    await dashboard.expectLoaded();
    await dashboard.openMyAppointments();

    await expect(page).toHaveURL(/\/appointments/);
    await expect(page.getByRole('heading', { name: /My Appointments/i })).toBeVisible();
  });

  test('should book telehealth after switching type from default', { tag: ['@positive', '@edge'] }, async ({
    page,
    baseURL,
  }, testInfo) => {
    await seedAuthToken(page, baseURL);
    await page.goto('/');
    await cancelAllBookedAppointmentsForPatient(page);

    const dashboard = new DashboardPage(page);
    await dashboard.openBookAppointment();

    const booking = new AppointmentPage(page);
    const ymd = await browserLocalMonThuOnOrAfterMinAhead(
      page,
      e2eMonThuMinAheadBase(12, testInfo.retry, testInfo.repeatEachIndex),
    );
    await booking.pickSlot(ymd, '12:00');
    await booking.selectAppointmentType('telehealth');
    await booking.reasonTextarea.fill('Telehealth navigation flow booking reason text');

    await booking.submitBooking();
    await expect(booking.successBanner).toBeVisible({ timeout: 20_000 });
  });

  test('should keep appointment active when cancel confirm dialog is dismissed', { tag: ['@negative', '@edge'] }, async ({
    page,
    baseURL,
  }, testInfo) => {
    await seedAuthToken(page, baseURL);
    await page.goto('/');
    await cancelAllBookedAppointmentsForPatient(page);

    const dashboard = new DashboardPage(page);
    await dashboard.openBookAppointment();

    const booking = new AppointmentPage(page);
    const ymd = await browserLocalMonThuOnOrAfterMinAhead(
      page,
      e2eMonThuMinAheadBase(13, testInfo.retry, testInfo.repeatEachIndex),
    );
    const reason = `Dialog dismiss cancel flow reason text here [${testInfo.testId}]`;
    await booking.fillBooking(ymd, '15:30', reason);
    await booking.submitBooking();
    await expect(booking.successBanner).toBeVisible({ timeout: 15_000 });

    await dashboard.openMyAppointments();
    const cancelBtn = booking.cancelButtonForProvider('Dr. Sarah Chen', reason);
    await expect(cancelBtn).toBeVisible({ timeout: 20_000 });

    page.once('dialog', (d) => d.dismiss());
    await cancelBtn.click();

    await expect(cancelBtn).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.appointment-item').filter({ hasText: reason }).locator('.status-cancelled')).toHaveCount(
      0,
    );

    page.once('dialog', (d) => d.accept());
    await cancelBtn.click();
    await expect(
      page.locator('.appointment-item').filter({ hasText: reason }).locator('.status-cancelled').first(),
    ).toBeVisible({ timeout: 15_000 });
  });
});
