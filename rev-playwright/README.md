# rev-playwright

Playwright code that signs in to RevolutionEHR's web app the way a person does, and a place to put the clicks that come after. It is a separate package from the scheduler core so Playwright stays out of what the Angular frontend imports.

```bash
cd rev-playwright
npm install
npx playwright install chromium          # once per machine

export REV_CREDENTIALS_FILE=~/secure/rev-accounts.csv   # outside the repo, chmod 600 (format below)
npm run login -- --account north --headed                # first run: watch it
npm run login -- --help
```

## What "like a person" means here

- Opens the sign-in page, waits for the form to draw, and pauses as if reading it.
- Moves the pointer to each field in small steps (so hover and focus handlers fire), clicks, and types one key at a time with uneven timing.
- Presses Login, then waits for Rev's answer (an error banner, a second step, or the signed-in page) instead of sleeping a fixed time.
- Uses an ordinary desktop setup: 1440×900 window, English locale, the practice's time zone. The user agent is left at Playwright's default on purpose, so a headless run identifies itself as `HeadlessChrome`.
- Keeps its cookies between runs, so it signs in rarely, as a person who stays logged in would.
- Makes **one attempt per run**. If Rev rejects the password, that account is paused for an hour (`REV_REJECT_COOLDOWN_MIN`), because a scheduled job retrying a stale password is how practices get locked out.

## What it will not do

No stealth plugins, no fingerprint or user-agent spoofing, no CAPTCHA solving, no 2FA bypass. At a second step it stops; run once with `--headed --wait-for-human`, finish the step yourself, and the saved session is reused afterwards. If Rev blocks automation, the answer is to ask Rev (their partner programme), not to disguise the traffic.

## What is verified, and what is not

| | Status |
|---|---|
| Sign-in URL (`https://revolutionehr.com/static/`), the field hooks (`data-test-id` `loginUsername`, `loginPassword`, `loginBtn`) and the always-visible "Welcome" banner | Read from the live page on 2026-12-03 by **loading it only**. Nothing was typed or submitted. |
| The login logic: success, rejection, 2FA stop, "unavailable", expired banner, session reuse, pause after rejection, no password in any error | 26 tests against a local mock built from that markup (`npm test`). |
| **Anything after a real sign-in**: the banner's class on a failed login (assumed `alert-danger`/`alert-warning`), Rev's 2FA screens, the page you land on, any bot protection on submit | **Not verified.** Do the first real run with `--headed`, on an account you are authorised to use (a test account if you can get one). |

Because the landing page is unknown, "signed in" is a guess by default (the password box is gone and the route moved). The CLI says so. After the first headed run, set `REV_LOGGED_IN_SELECTOR` to something that exists only when signed in (the main nav, the user menu) and the check becomes reliable. `src/selectors.ts` is the one file to edit if Rev changes the page.

## Credentials

Either `REV_USERNAME` + `REV_PASSWORD`, or `REV_CREDENTIALS_FILE` pointing to a file **outside this repo** that only you can read (the loader refuses a file inside the project or one other users can read):

```csv
label,username,password
north,north.user,"pa,ss""word"
south,south.user,another-password
```

A JSON array of `{ "label", "username", "password" }` works too. Rename your export's columns to match; `label` is optional (the username is used) and `--account <label>` picks the row. In production, inject the values from a secrets manager rather than a file.

Saved sessions (`.auth/*.session.json`) are as sensitive as the password: git-ignored, written `0600`, never to be shared. Screenshots, traces and `codegen` recordings of a signed-in session contain patient data (PHI), so tracing is off and nothing is captured by default.

## Recording the clicks that come after sign-in

```bash
npx playwright codegen --load-storage .auth/north.session.json https://revolutionehr.com/static/
```

That opens the app already signed in and writes Playwright code for whatever you click. Paste it into a file in `src/flows/`, swap `click`/`fill` for `humanClick`/`humanType`, and wait for an element on the destination screen rather than a sleep (`src/flows/openMenuItem.ts` shows the pattern). Use a demo practice if possible: the recorder window shows real patients.

## Settings

All optional; set in the environment, or in a git-ignored `./.env` (loaded if present).

| Variable | Default | Meaning |
|---|---|---|
| `REV_LOGIN_URL` | `https://revolutionehr.com/static/` | Sign-in page |
| `REV_LOGGED_IN_SELECTOR` | none | CSS selector that exists only when signed in (recommended) |
| `REV_HEADLESS` | `true` | `false` shows the window (same as `--headed`) |
| `REV_PACE` | `1` | Scales the human-like pauses: `0` none, `2` slower |
| `REV_TIMEZONE` | `America/New_York` | The practice's time zone |
| `REV_AUTH_DIR` | `.auth` | Saved sessions and the rejected-login ledger |
| `REV_REJECT_COOLDOWN_MIN` | `60` | Pause after Rev rejects an account |
| `REV_CHROMIUM_PATH` | Playwright's own | Use a specific Chrome/Chromium |

## Layout

| File | Responsibility |
|---|---|
| `src/login.ts` | The sign-in sequence and how it reads Rev's answer |
| `src/selectors.ts` | Everything that depends on Rev's markup |
| `src/human.ts` | Pauses, pointer movement, key-by-key typing |
| `src/session.ts` | Browser setup and saved cookies |
| `src/credentials.ts` | Loads one account (env, JSON or CSV) and refuses unsafe files |
| `src/lockout.ts` | The pause after a rejected password |
| `src/flows/` | Where the post-sign-in steps go |
| `src/cli.ts` | `npm run login` |
| `tests/` | Mock page that mirrors Rev's sign-in markup, and the suites |

## Before pointing it at real practices

Each practice has to have authorised this access, Rev's terms of use have to allow automated access, and the patient data on those pages brings your HIPAA obligations with it (BAAs, access logging). Those are decisions for your compliance owner, not something the code can settle.

Nothing here calls a language model, and production runs should keep it that way: this is a fixed script, so every run does the same thing. A model that reads these pages becomes a processor of PHI, which is a separate sign-off.
