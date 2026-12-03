import type { Locator, Page } from 'playwright';
import { config } from './config';
import type { Credentials } from './credentials';
import { humanClick, humanType, think } from './human';
import { clearRejection, cooldownRemainingMin, recordRejection } from './lockout';
import { loginSelectors, type LoginSelectors } from './selectors';

export type LoginFailure = 'rejected' | 'challenge' | 'unavailable' | 'cooldown';

/** The failures we expect. `rejected` and `cooldown` mean: do not retry until a person has looked. */
export class LoginError extends Error {
  readonly kind: LoginFailure;

  constructor(kind: LoginFailure, message: string) {
    super(message);
    this.name = 'LoginError';
    this.kind = kind;
  }
}

export interface LoginOptions {
  /** Defaults to REV_LOGIN_URL. */
  loginUrl?: string;
  /** True when the browser context was started from a saved session. */
  reusedSession?: boolean;
  /** Headed runs only: how long to wait for a person to finish a 2FA / verification step in the window. */
  waitForHumanMs?: number;
  /** How long to wait for the sign-in form (or, with a saved session, the signed-in page) to appear. */
  formTimeoutMs?: number;
  /** How long to wait for Rev to answer once the form is submitted. */
  outcomeTimeoutMs?: number;
  log?: (message: string) => void;
}

export interface LoginResult {
  status: 'logged-in' | 'session-reused';
  /**
   * `selector`: REV_LOGGED_IN_SELECTOR is visible (reliable).
   * `heuristic`: the password box is gone and the page moved off the sign-in route (a guess).
   */
  confirmedBy: 'selector' | 'heuristic';
}

type ConfirmedBy = LoginResult['confirmedBy'];

type Landing = { kind: 'form' } | { kind: 'in'; via: ConfirmedBy } | { kind: 'neither' };

type Outcome =
  | { kind: 'ok'; via: ConfirmedBy }
  | { kind: 'challenge' }
  | { kind: 'rejected'; text: string }
  | { kind: 'unavailable'; text: string };

/** Banner wording that means "Rev is having trouble", not "your password is wrong". */
const TRANSIENT = /unavailable|try again later|temporar|timed? ?out|maintenance|server error|something went wrong/i;
const SIGN_IN_ROUTE = /log-?in|sign-?in|auth/i;

const visible = (locator: Locator) => locator.isVisible().catch(() => false);

const clean = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 200);

const textOf = async (locator: Locator) => ((await visible(locator)) ? clean(await locator.innerText({ timeout: 2_000 }).catch(() => '')) : '');

/** Where the single-page app is: path plus #fragment (Rev routes with the fragment), ignoring an empty "#/". */
const placeOf = (url: string) => {
  const { pathname, hash } = new URL(url);
  return pathname + (hash === '#/' || hash === '#' ? '' : hash);
};

/** A URL without its query string or fragment, so it is safe to print. */
export const safeUrl = (url: string) => {
  const { origin, pathname } = new URL(url);
  return origin + pathname;
};

const challengeError = () =>
  new LoginError(
    'challenge',
    'Rev wants a second step (2FA / verification code). Run once with --headed --wait-for-human and finish it yourself: the saved session is reused afterwards.',
  );

export async function login(page: Page, creds: Credentials, opts: LoginOptions = {}): Promise<LoginResult> {
  const log = opts.log ?? (() => {});

  const minutesLeft = cooldownRemainingMin(creds.label);
  if (minutesLeft > 0) {
    throw new LoginError(
      'cooldown',
      `"${creds.label}" was rejected recently and is paused for ${minutesLeft} more min. Fix the password, then run with --clear-cooldown.`,
    );
  }

  const url = opts.loginUrl ?? config.loginUrl;
  const sel = loginSelectors(page);

  const landing = await landOnSignIn(page, sel, url, Boolean(opts.reusedSession), opts.formTimeoutMs);
  if (landing.kind === 'in') return { status: 'session-reused', confirmedBy: landing.via };
  if (landing.kind === 'neither') {
    if (await visible(sel.challenge)) throw challengeError();
    throw new LoginError(
      'unavailable',
      `No sign-in form appeared at ${safeUrl(url)}. Check REV_LOGIN_URL. The page may be showing a bot check or an error: re-run with --headed to look.`,
    );
  }

  const signInPlace = placeOf(page.url());
  const bannerBefore = await textOf(sel.error); // an error banner already on the page, e.g. "session expired"

  // The sequence a person follows: read the page, click into each field and type, then press Login.
  await think();
  await humanType(page, sel.username, creds.username);
  await think(300, 900);
  await humanType(page, sel.password, creds.password);
  await think(300, 900);
  if (await sel.submit.count()) await humanClick(page, sel.submit);
  else await page.keyboard.press('Enter');

  let outcome = await waitForOutcome(page, sel, signInPlace, bannerBefore, opts.outcomeTimeoutMs ?? 30_000);
  if (outcome.kind === 'challenge' && opts.waitForHumanMs) {
    log('Rev wants a second step (2FA / verification). Finish it in the browser window...');
    outcome = await waitForPerson(page, sel, signInPlace, opts.waitForHumanMs);
  }

  switch (outcome.kind) {
    case 'ok':
      clearRejection(creds.label);
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {}); // let the first screens finish loading
      return { status: 'logged-in', confirmedBy: outcome.via };
    case 'challenge':
      throw challengeError();
    case 'rejected':
      recordRejection(creds.label);
      throw new LoginError(
        'rejected',
        `Rev rejected the sign-in for "${creds.label}" (it says: "${outcome.text}"). Not retrying: repeated bad passwords can lock the account.`,
      );
    case 'unavailable':
      throw new LoginError('unavailable', `Sign-in did not complete: ${outcome.text}.`);
  }
}

/** Positive evidence that we are signed in, or undefined. */
async function confirmedLogin(page: Page, sel: LoginSelectors, signInPlace: string): Promise<ConfirmedBy | undefined> {
  if (sel.loggedIn) return (await visible(sel.loggedIn)) ? 'selector' : undefined;
  const place = placeOf(page.url());
  const moved = place !== signInPlace && !SIGN_IN_ROUTE.test(place);
  return moved && !(await visible(sel.password)) ? 'heuristic' : undefined;
}

/** Open the sign-in URL and wait for the form. With a saved session the app may skip the form and open signed in. */
async function landOnSignIn(page: Page, sel: LoginSelectors, url: string, reusedSession: boolean, timeoutMs?: number): Promise<Landing> {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const signInPlace = placeOf(url);
  const deadline = Date.now() + (timeoutMs ?? (reusedSession ? 10_000 : 25_000));

  while (Date.now() < deadline) {
    if (await visible(sel.password)) return { kind: 'form' };
    if (reusedSession) {
      const via = await confirmedLogin(page, sel, signInPlace);
      if (via) {
        await page.waitForTimeout(1_500); // a half-rendered sign-in page must not pass for "signed in"
        if (!(await visible(sel.password)) && (await confirmedLogin(page, sel, signInPlace))) return { kind: 'in', via };
      }
    }
    await page.waitForTimeout(250);
  }
  return { kind: 'neither' };
}

/** Poll until Rev answers: a second-step prompt, an error banner, or a signed-in page. */
async function waitForOutcome(page: Page, sel: LoginSelectors, signInPlace: string, bannerBefore: string, timeoutMs: number): Promise<Outcome> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await visible(sel.challenge)) return { kind: 'challenge' };

    const error = await textOf(sel.error);
    if (error && error !== bannerBefore) return { kind: TRANSIENT.test(error) ? 'unavailable' : 'rejected', text: error };

    const via = await confirmedLogin(page, sel, signInPlace);
    if (via) return { kind: 'ok', via };

    await page.waitForTimeout(250);
  }

  const banner = await textOf(sel.banner);
  return {
    kind: 'unavailable',
    text: `no answer from Rev in time${banner ? ` (last message on the page: "${banner}")` : ''}. It may be a bot check, a password-change page or a slow response: re-run with --headed to look`,
  };
}

/** Headed runs: a person finishes the second step; we only watch for the signed-in state. */
async function waitForPerson(page: Page, sel: LoginSelectors, signInPlace: string, ms: number): Promise<Outcome> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    // The second-step page itself has no password box, so also require its prompt to be gone.
    if (!(await visible(sel.challenge))) {
      const via = await confirmedLogin(page, sel, signInPlace);
      if (via) return { kind: 'ok', via };
    }
    await page.waitForTimeout(1_000);
  }
  return { kind: 'challenge' };
}
