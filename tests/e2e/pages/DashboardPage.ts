import type { Page, Locator } from '@playwright/test';

/**
 * Post-login dashboard.
 * - data-testid="dashboard-heading" on main welcome heading
 * - data-testid="nav-book" on Book Appointment link
 * - data-testid="nav-appointments" on My Appointments link
 */
export class DashboardPage {
  readonly page: Page;
  readonly welcomeHeading: Locator;
  readonly bookLink: Locator;
  readonly appointmentsLink: Locator;

  constructor(page: Page) {
    this.page = page;
    this.welcomeHeading = page.getByRole('heading', { name: /Welcome back/i });
    this.bookLink = page.getByRole('link', { name: 'Book Appointment' });
    this.appointmentsLink = page.getByRole('link', { name: 'My Appointments' });
  }

  async expectLoaded() {
    await this.welcomeHeading.waitFor({ state: 'visible' });
  }

  async openBookAppointment() {
    await Promise.all([this.page.waitForURL('**/book'), this.bookLink.first().click()]);
  }

  async openMyAppointments() {
    await Promise.all([this.page.waitForURL('**/appointments'), this.appointmentsLink.click()]);
  }
}
