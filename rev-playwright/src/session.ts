import fs from 'node:fs';
import { chromium, type BrowserContext, type Page } from 'playwright';
import { authFile, config } from './config';

/** Where one account's cookies are kept between runs. The file is as sensitive as the password. */
export const sessionFile = (label: string) => authFile(`${label.replace(/[^\w.-]+/g, '_')}.session.json`);

export interface BrowserSession {
  page: Page;
  context: BrowserContext;
  /** True when this run started from a saved session. */
  reusedSession: boolean;
  /** Write the current cookies back to the session file (owner-only permissions). */
  save(): Promise<void>;
}

export interface BrowserOptions {
  headless?: boolean;
  /** Ignore any saved session and start clean. */
  fresh?: boolean;
}

/**
 * Open Chromium the way an ordinary desktop browser looks: normal window size, English locale,
 * the practice's time zone and the cookies from the last run. The user agent is left as it is.
 */
export async function withBrowser<T>(label: string, opts: BrowserOptions, run: (session: BrowserSession) => Promise<T>): Promise<T> {
  const file = sessionFile(label);
  const reusedSession = !opts.fresh && fs.existsSync(file);

  const browser = await chromium.launch({ headless: opts.headless ?? config.headless, executablePath: config.chromiumPath });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'en-US',
      timezoneId: config.timezoneId,
      ...(reusedSession ? { storageState: file } : {}),
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);

    return await run({
      page,
      context,
      reusedSession,
      save: async () => {
        await context.storageState({ path: file });
        fs.chmodSync(file, 0o600);
      },
    });
  } finally {
    await browser.close();
  }
}
