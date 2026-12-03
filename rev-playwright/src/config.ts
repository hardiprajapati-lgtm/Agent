import fs from 'node:fs';
import path from 'node:path';

// Optional ./.env (Node >= 20.12). Variables already in the environment win over the file.
try {
  process.loadEnvFile('.env');
} catch {
  // no .env file: use the real environment
}

const text = (name: string): string | undefined => process.env[name]?.trim() || undefined;

const flag = (name: string, fallback: boolean): boolean => {
  const value = text(name)?.toLowerCase();
  return value === undefined ? fallback : ['1', 'true', 'yes', 'on'].includes(value);
};

const num = (name: string, fallback: number): number => {
  const value = Number(text(name));
  return text(name) !== undefined && Number.isFinite(value) ? value : fallback;
};

/** Mutable on purpose: tests (and callers) can override a value before using it. */
export const config = {
  /** Page that shows the Rev sign-in form (the site's "Login" link points here). */
  loginUrl: text('REV_LOGIN_URL') ?? 'https://revolutionehr.com/static/',
  /** CSS selector of an element that exists only when signed in. Gives a reliable "am I in?" check. */
  loggedInSelector: text('REV_LOGGED_IN_SELECTOR'),
  headless: flag('REV_HEADLESS', true),
  /** Scales every human-like pause: 0 = none (tests), 1 = normal, 2 = slower. */
  pace: num('REV_PACE', 1),
  timezoneId: text('REV_TIMEZONE') ?? 'America/New_York',
  /** Saved sessions and the rejected-login ledger. Treat the contents like passwords. */
  authDir: path.resolve(text('REV_AUTH_DIR') ?? '.auth'),
  /** After Rev rejects a login, do not try that account again for this many minutes. */
  rejectCooldownMin: num('REV_REJECT_COOLDOWN_MIN', 60),
  /** Use this Chromium/Chrome binary instead of Playwright's own. */
  chromiumPath: text('REV_CHROMIUM_PATH'),
};

/** Path of a file inside the auth dir. Creates the dir with owner-only permissions. */
export function authFile(name: string): string {
  fs.mkdirSync(config.authDir, { recursive: true, mode: 0o700 });
  return path.join(config.authDir, name);
}
