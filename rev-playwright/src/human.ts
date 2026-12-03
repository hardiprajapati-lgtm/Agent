import type { Locator, Page } from 'playwright';
import { config } from './config';

const between = (min: number, max: number) => min + Math.random() * (max - min);

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Pause the way a person does while reading the screen. Scaled by REV_PACE. */
export const think = (minMs = 400, maxMs = 1400) => sleep(between(minMs, maxMs) * config.pace);

/** Scroll the element into view, move the pointer to a spot inside it in small steps, pause, then click. */
export async function humanClick(page: Page, target: Locator): Promise<void> {
  await target.waitFor({ state: 'visible' });
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (config.pace === 0 || !box) return target.click();

  const x = box.width * between(0.25, 0.75);
  const y = box.height * between(0.25, 0.75);
  await page.mouse.move(box.x + x, box.y + y, { steps: Math.round(between(12, 30)) });
  await sleep(between(60, 220) * config.pace);
  // click() still runs Playwright's checks (visible, enabled, not covered) before pressing.
  await target.click({ position: { x, y }, delay: Math.round(between(40, 130)) });
}

/**
 * Focus the field, clear it, then type one key at a time with uneven timing.
 * Deliberately avoids locator.fill(value): Playwright prints fill values in its error call logs,
 * which would put a password into CI output.
 */
export async function humanType(page: Page, target: Locator, value: string): Promise<void> {
  await humanClick(page, target);
  await target.clear();
  if (config.pace === 0) return page.keyboard.type(value);
  for (const key of value) {
    await page.keyboard.type(key);
    await sleep(between(45, 160) * config.pace);
  }
}
