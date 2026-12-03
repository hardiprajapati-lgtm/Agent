import type { Page } from 'playwright';
import { config } from './config';

/**
 * Everything that depends on how Rev's sign-in page is built lives here: if Rev changes the page,
 * this is the file to edit.
 *
 * Read from the live page (https://revolutionehr.com/static/) on 2026-12-03 by loading it only,
 * with nothing typed or submitted:
 *
 *   <form name="login-form">
 *     <input data-test-id="loginUsername" type="text" placeholder="Username">   no label, name or id
 *     <input data-test-id="loginPassword" type="password" placeholder="Password">
 *     <button data-test-id="loginBtn" type="submit">Login</button>
 *   </form>
 *   <div role="alert" class="alert alert-info">Welcome to RevolutionEHR</div>   always on screen
 *
 * NOT verified (needs a real sign-in): the banner's class when a login fails (assumed
 * alert-danger / alert-warning), the 2FA screens, and what the page after sign-in looks like.
 * That is why REV_LOGGED_IN_SELECTOR exists.
 */
export function loginSelectors(page: Page) {
  return {
    username: page.locator('[data-test-id="loginUsername"]').or(page.getByPlaceholder('Username', { exact: true })).first(),
    password: page.locator('[data-test-id="loginPassword"]').or(page.locator('input[type="password"]')).first(),
    submit: page.locator('[data-test-id="loginBtn"]').or(page.getByRole('button', { name: /^\s*log\s*in\s*$/i })).first(),

    /**
     * The banner is always present as an info box ("Welcome...", probably also "Logging in..."),
     * so only the danger/warning variants count as an error.
     */
    error: page.locator('[role="alert"].alert-danger, [role="alert"].alert-warning').filter({ hasText: /\S/ }).first(),
    /** Any banner text at all. Used only to explain a timeout. */
    banner: page.locator('[role="alert"]').filter({ hasText: /\S/ }).first(),

    /** A second step a person has to do (2FA / verification code). Best-effort wording. */
    challenge: page
      .getByText(/verification code|security code|two-factor|2-step|one-time (code|passcode)|authenticator/i)
      .or(page.locator('input[autocomplete="one-time-code"]'))
      .first(),

    /** Present only when REV_LOGGED_IN_SELECTOR is set. */
    loggedIn: config.loggedInSelector ? page.locator(config.loggedInSelector).first() : undefined,
  };
}

export type LoginSelectors = ReturnType<typeof loginSelectors>;
