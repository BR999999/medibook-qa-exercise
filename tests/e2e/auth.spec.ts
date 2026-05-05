import { test, expect } from '@playwright/test';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { AppointmentPage } from './pages/AppointmentPage';
import { cancelAllBookedAppointmentsForPatient } from './helpers/session';
import { browserLocalMonThuOnOrAfterMinAhead, e2eMonThuMinAheadBase } from './helpers/dates';

test.describe('Authentication UI', () => {
  test('should land on dashboard when user logs in successfully', { tag: ['@positive', '@task2'] }, async ({
    page,
  }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('patient@example.com', 'password123');

    const dashboard = new DashboardPage(page);
    await dashboard.expectLoaded();
    await expect(page).toHaveURL(/\//);
    await expect(dashboard.welcomeHeading).toContainText('John Doe');
  });

  test('should show error message when user logs in with wrong password', { tag: ['@negative'] }, async ({
    page,
  }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.login('patient@example.com', 'not-the-right-password');

    await expect(login.errorBanner).toBeVisible();
    await expect(login.errorBanner).toContainText(/invalid|password|credentials/i);
    await expect(page).toHaveURL(/\/login/);
  });

  test('should surface HTML5 validation when login submitted with empty fields', { tag: ['@edge'] }, async ({
    page,
  }) => {
    const login = new LoginPage(page);
    await login.goto();
    await login.emailInput.fill('');
    await login.passwordInput.fill('');
    await login.submitButton.click();

    // Native `required` validation should block submit and mark fields invalid.
    const emailInvalid = await login.emailInput.evaluate((el: HTMLInputElement) => !el.validity.valid);
    expect(emailInvalid).toBe(true);
  });

  test('should complete login on mobile viewport', { tag: ['@positive', '@edge'] }, async ({ page }) => {
    const desktop = { width: 1280, height: 720 };
    try {
      await page.setViewportSize({ width: 375, height: 667 });

      const login = new LoginPage(page);
      await login.goto();
      await login.login('patient@example.com', 'password123');

      const dashboard = new DashboardPage(page);
      await dashboard.expectLoaded();
      await expect(dashboard.welcomeHeading).toBeVisible();
    } finally {
      await page.setViewportSize(desktop);
    }
  });
});

test.describe('Booking validation (unauthenticated entry)', { tag: ['@bonus'] }, () => {
  test.beforeEach(async ({ page }) => {
    await cancelAllBookedAppointmentsForPatient(page);
  });

  test('should show validation error when booking with missing date or time', { tag: ['@negative'] }, async ({
    page,
  }) => {
    /**
     * Expected selectors if we add test ids:
     * data-testid="book-date", data-testid="book-time", data-testid="book-submit"
     */
    await page.goto('/login');
    const login = new LoginPage(page);
    await login.login('patient@example.com', 'password123');

    const dashboard = new DashboardPage(page);
    await dashboard.expectLoaded();
    await dashboard.openBookAppointment();

    await page.locator('textarea').fill('Playwright visit reason text');
    await page.getByRole('button', { name: /Confirm Booking/i }).click();

    const dateInput = page.locator('input[type="date"]');
    const timeSelect = page.locator('form select').nth(0);
    const dateInvalid = await dateInput.evaluate((el: HTMLInputElement) => !el.validity.valid);
    const timeInvalid = await timeSelect.evaluate((el: HTMLSelectElement) => !el.validity.valid);
    // Native `required` on date/time usually blocks submit before React sets `.alert-error`.
    const alert = page.locator('.alert-error');
    if (await alert.isVisible().catch(() => false)) {
      await expect(alert).toContainText(/date and time/i);
    } else {
      expect(dateInvalid || timeInvalid).toBe(true);
    }
  });

  test('should show exact visit reason hint when reason has fewer than 10 characters', { tag: ['@negative'] }, async ({
    page,
  }, testInfo) => {
    await page.goto('/login');
    const login = new LoginPage(page);
    await login.login('patient@example.com', 'password123');

    const dashboard = new DashboardPage(page);
    await dashboard.expectLoaded();
    await dashboard.openBookAppointment();

    const booking = new AppointmentPage(page);
    const ymd = await browserLocalMonThuOnOrAfterMinAhead(
      page,
      e2eMonThuMinAheadBase(8, testInfo.retry, testInfo.repeatEachIndex),
    );
    await booking.pickSlot(ymd, '11:00');
    await booking.reasonTextarea.fill('123456789');

    await booking.submitBooking();

    await expect(booking.errorBanner).toHaveText(
      'Please provide more details about your visit (at least 10 characters)',
    );
  });
});
