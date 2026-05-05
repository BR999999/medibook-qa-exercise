import type { Page, Locator } from '@playwright/test';

/**
 * Booking flow (/book) and list (/appointments) interactions.
 * - data-testid="book-date" on date input
 * - data-testid="book-time" on time select
 * - data-testid="book-reason" on reason textarea
 * - data-testid="book-submit" on confirm button
 * - data-testid="book-success" on success alert
 * - data-testid="appointment-row" wrapping each list row (optional)
 * - data-testid="cancel-appointment" per cancel button
 */
export class AppointmentPage {
  readonly page: Page;
  readonly dateInput: Locator;
  readonly timeSelect: Locator;
  readonly reasonTextarea: Locator;
  readonly confirmButton: Locator;
  readonly successBanner: Locator;
  readonly errorBanner: Locator;

  constructor(page: Page) {
    this.page = page;
    const root = page.locator('main');
    this.dateInput = root.locator('input[type="date"]');
    // First select is slot time; second is appointment type.
    this.timeSelect = root.locator('form select').nth(0);
    this.reasonTextarea = root.locator('textarea');
    // Label switches to "Booking..." while the request is in flight.
    this.confirmButton = root.locator('form button[type="submit"].btn-primary');
    this.successBanner = root.locator('.alert-success');
    this.errorBanner = root.locator('.alert-error');
  }

  /** Set date + time after React has rendered slot options (schedule depends on date). */
  async pickSlot(dateYmd: string, timeHHMM: string) {
    await this.dateInput.fill(dateYmd);
    await this.timeSelect.locator(`option[value="${timeHHMM}"]`).waitFor({ state: 'attached', timeout: 15_000 });
    await this.timeSelect.selectOption(timeHHMM);
  }

  /** Second `<select>` is visit type (`telehealth` | `in-person`). */
  async selectAppointmentType(value: 'telehealth' | 'in-person') {
    const typeSelect = this.page.locator('main form select').nth(1);
    await typeSelect.selectOption(value);
  }

  async fillBooking(dateYmd: string, timeHHMM: string, reason: string) {
    await this.pickSlot(dateYmd, timeHHMM);
    await this.reasonTextarea.fill(reason);
  }

  async submitBooking() {
    await this.confirmButton.click();
  }

  /**
   * Only non-cancelled rows expose Cancel; cancelled rows stay in the list with the same reason text,
   * so we must not use `.first()` on reason alone or repeat-e2e runs time out waiting for a hidden button.
   */
  cancelButtonForProvider(providerName: string, rowContains?: string) {
    let row = this.page
      .locator('.appointment-item')
      .filter({ hasNot: this.page.locator('.status-cancelled') })
      .filter({ hasText: providerName });
    if (rowContains) {
      row = row.filter({ hasText: rowContains });
    }
    return row.first().getByRole('button', { name: 'Cancel' });
  }
}
