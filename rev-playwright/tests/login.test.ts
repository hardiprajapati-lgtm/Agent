import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { config } from '../src/config';
import type { Credentials } from '../src/credentials';
import { openMenuItem } from '../src/flows/openMenuItem';
import { humanClick, humanType } from '../src/human';
import { clearRejection, cooldownRemainingMin } from '../src/lockout';
import { LoginError, login, type LoginOptions } from '../src/login';
import { sessionFile, withBrowser } from '../src/session';
import { startMockRev, type MockRev } from './mock-rev';

const good: Credentials = { label: 'good-practice', username: 'good', password: 'secret' };
const wrong: Credentials = { label: 'wrong-practice', username: 'nobody', password: 'p4ssw0rd-that-must-never-leak' };
const asUser = (username: string): Credentials => ({ label: `${username}-practice`, username, password: 'whatever' });

let browser: Browser;
let mock: MockRev;
let authDir: string;

beforeAll(async () => {
  config.pace = 0; // no human-like pauses: most of these tests are about logic, not timing
  mock = await startMockRev();
  browser = await chromium.launch({ executablePath: config.chromiumPath });
});

afterAll(async () => {
  await browser?.close();
  await mock?.close();
});

beforeEach(() => {
  authDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rev-auth-'));
  config.authDir = authDir;
  config.loggedInSelector = undefined;
  config.pace = 0;
});

afterEach(() => fs.rmSync(authDir, { recursive: true, force: true }));

/** One sign-in attempt in a fresh browser context. */
async function attempt(creds: Credentials, opts: LoginOptions = {}, prepare?: (context: BrowserContext) => Promise<void>) {
  const context = await browser.newContext();
  try {
    await prepare?.(context);
    const page = await context.newPage();
    const result = await login(page, creds, { loginUrl: mock.url, formTimeoutMs: 3_000, outcomeTimeoutMs: 3_000, ...opts });
    return { result, finalUrl: page.url() };
  } finally {
    await context.close();
  }
}

/** Run something that must fail with a LoginError, and hand the error back. */
async function failure(run: () => Promise<unknown>): Promise<LoginError> {
  try {
    await run();
  } catch (error) {
    expect(error).toBeInstanceOf(LoginError);
    return error as LoginError;
  }
  throw new Error('expected the sign-in to fail');
}

describe('signing in', () => {
  it('signs in, and admits it is only guessing when no logged-in selector is set', async () => {
    const { result, finalUrl } = await attempt(good);
    expect(result).toEqual({ status: 'logged-in', confirmedBy: 'heuristic' });
    expect(finalUrl).toMatch(/#\/dashboard$/);
  });

  it('uses REV_LOGGED_IN_SELECTOR when one is set', async () => {
    config.loggedInSelector = 'nav[aria-label="Main"]';
    const { result } = await attempt(good);
    expect(result).toEqual({ status: 'logged-in', confirmedBy: 'selector' });
  });

  it('works through the human-paced code path (stepwise mouse, key-by-key typing)', async () => {
    config.pace = 0.02; // real pauses, just very short
    const { result } = await attempt(good);
    expect(result.status).toBe('logged-in'); // only possible if "secret" was typed correctly, key by key
  });

  it('is not fooled by the always-visible info banner ("Welcome...", "Logging in...")', async () => {
    // "hang" never gets an answer, so the page just sits on the info banner. That is "no answer", not an error.
    const error = await failure(() => attempt(asUser('hang'), { outcomeTimeoutMs: 1_200 }));
    expect(error.kind).toBe('unavailable');
    expect(error.message).toContain('Logging in...');
    expect(cooldownRemainingMin('hang-practice')).toBe(0);
  });

  it('ignores a warning that was already on the page before submitting (expired session)', async () => {
    const { result } = await attempt(good, {}, (context) =>
      context.addCookies([{ name: 'sid', value: 'expired', domain: '127.0.0.1', path: '/' }]),
    );
    expect(result.status).toBe('logged-in');
  });
});

describe('when Rev says no', () => {
  it('reports the rejection once, then pauses the account without touching the site again', async () => {
    const before = mock.attempts();

    const first = await failure(() => attempt(wrong));
    expect(first.kind).toBe('rejected');
    expect(first.message).toContain('Invalid username or password');
    expect(mock.attempts()).toBe(before + 1);
    expect(cooldownRemainingMin(wrong.label)).toBeGreaterThan(0);

    const second = await failure(() => attempt(wrong));
    expect(second.kind).toBe('cooldown');
    expect(mock.attempts()).toBe(before + 1); // the second try never reached the site
  });

  it('lets the account try again once the pause is lifted', async () => {
    await failure(() => attempt(wrong));
    clearRejection(wrong.label);
    const before = mock.attempts();
    const again = await failure(() => attempt(wrong));
    expect(again.kind).toBe('rejected');
    expect(mock.attempts()).toBe(before + 1);
  });

  it('never puts the password in an error message', async () => {
    const error = await failure(() => attempt(wrong));
    expect(error.message).not.toContain(wrong.password);
  });

  it('stops at a 2FA prompt and does not count it as a rejection', async () => {
    const error = await failure(() => attempt(asUser('mfa')));
    expect(error.kind).toBe('challenge');
    expect(cooldownRemainingMin('mfa-practice')).toBe(0);
  });

  it('treats "temporarily unavailable" as retryable, not as a rejection', async () => {
    const error = await failure(() => attempt(asUser('down')));
    expect(error.kind).toBe('unavailable');
    expect(cooldownRemainingMin('down-practice')).toBe(0);
  });

  it('says so when no sign-in form appears', async () => {
    const error = await failure(() => attempt(good, { loginUrl: mock.url.replace('/static/', '/missing/'), formTimeoutMs: 800 }));
    expect(error.kind).toBe('unavailable');
    expect(error.message).toContain('No sign-in form appeared');
  });
});

describe('saved sessions', () => {
  it('reuses the session without submitting the form again, and stores it owner-only', async () => {
    const run = (expectReuse: boolean) =>
      withBrowser(good.label, {}, async (session) => {
        expect(session.reusedSession).toBe(expectReuse);
        const result = await login(session.page, good, {
          loginUrl: mock.url,
          reusedSession: session.reusedSession,
          formTimeoutMs: 5_000,
          outcomeTimeoutMs: 5_000,
        });
        await session.save();
        return result;
      });

    const before = mock.attempts();
    expect((await run(false)).status).toBe('logged-in');
    expect(mock.attempts()).toBe(before + 1);

    expect((await run(true)).status).toBe('session-reused');
    expect(mock.attempts()).toBe(before + 1); // no second form submission

    if (process.platform !== 'win32') {
      expect(fs.statSync(sessionFile(good.label)).mode & 0o777).toBe(0o600);
    }
  });

  it('falls back to the form when the saved session has expired', async () => {
    fs.writeFileSync(
      sessionFile(good.label),
      JSON.stringify({ cookies: [{ name: 'sid', value: 'expired', domain: '127.0.0.1', path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Lax' }], origins: [] }),
    );
    const before = mock.attempts();
    const result = await withBrowser(good.label, {}, (session) => {
      expect(session.reusedSession).toBe(true);
      return login(session.page, good, { loginUrl: mock.url, reusedSession: true, formTimeoutMs: 5_000, outcomeTimeoutMs: 5_000 });
    });
    expect(result.status).toBe('logged-in');
    expect(mock.attempts()).toBe(before + 1);
  });
});

describe('after sign-in', () => {
  it('clicks a menu entry like a person would and reports where it landed', async () => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await login(page, good, { loginUrl: mock.url, outcomeTimeoutMs: 3_000 });
      // The route changes first and the screen draws a moment later, so name what proves we have arrived.
      const landed = await openMenuItem(page, 'Schedule', page.locator('#view', { hasText: 'schedule' }));
      expect(landed.place).toBe('/static/#/schedule');
      expect(landed.title).toContain('schedule');
    } finally {
      await context.close();
    }
  });
});

describe('human helpers', () => {
  it('types special characters and mixed case exactly, key by key', async () => {
    config.pace = 0.02;
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.setContent('<input id="a" value="stale text"><button id="b">go</button>');
      const secret = 'Hello, W0rld! #p@ss "quoted" \'single\' ü';
      await humanType(page, page.locator('#a'), secret);
      expect(await page.locator('#a').inputValue()).toBe(secret);

      let clicks = 0;
      await page.exposeFunction('count', () => (clicks += 1));
      await page.evaluate(() => document.getElementById('b')!.addEventListener('click', () => (window as any).count()));
      await humanClick(page, page.locator('#b'));
      expect(clicks).toBe(1);
    } finally {
      await context.close();
    }
  });
});
