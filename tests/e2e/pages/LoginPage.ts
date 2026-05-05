import type { Page, Locator } from '@playwright/test';

/**
 * Login screen. Prefer stable selectors:
 * - data-testid="login-email" on email input
 * - data-testid="login-password" on password input
 * - data-testid="login-submit" on submit button
 * - data-testid="login-error" on error banner
 */
export class LoginPage {
  readonly page: Page;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;
  readonly errorBanner: Locator;

  constructor(page: Page) {
    this.page = page;
    this.emailInput = page.locator('#email');
    this.passwordInput = page.locator('#password');
    this.submitButton = page.getByRole('button', { name: 'Login' });
    this.errorBanner = page.locator('.alert-error');
  }

  async goto() {
    await this.page.goto('/login');
  }

  async login(email: string, password: string) {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }
}
