import type { Locator, Page } from 'playwright';
import { humanClick, think } from '../human';

/**
 * Template for "doing what a user does" after sign-in: find a navigation entry by its visible
 * text, click it the way a person would, wait for the next screen, report where we landed.
 *
 * Rev is a single-page app: the route (the #fragment) changes before the new screen has drawn.
 * Pass `arrival`, an element that only exists on the destination screen, so the flow reads the
 * screen once it is really there instead of guessing with sleeps.
 *
 * For your real screens, record the clicks with `npx playwright codegen` (see the README) and put
 * the result in files like this one, using humanClick / humanType / think from ../human.
 */
export async function openMenuItem(page: Page, name: string, arrival?: Locator): Promise<{ title: string; place: string }> {
  const item = page
    .getByRole('link', { name })
    .or(page.getByRole('menuitem', { name }))
    .or(page.getByRole('button', { name }))
    .first();
  const before = page.url();

  await think();
  await humanClick(page, item);

  await page.waitForURL((url) => url.href !== before, { timeout: 5_000 }).catch(() => {}); // some entries open in place
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await arrival?.waitFor({ state: 'visible' });
  await think();

  const { pathname, hash } = new URL(page.url());
  return { title: await page.title(), place: pathname + hash };
}
