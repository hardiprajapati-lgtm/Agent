import { parseArgs } from 'node:util';
import { loadCredentials } from './credentials';
import { openMenuItem } from './flows/openMenuItem';
import { clearRejection } from './lockout';
import { LoginError, login, safeUrl, type LoginFailure } from './login';
import { withBrowser } from './session';

const USAGE = `Sign in to RevolutionEHR the way a person would.

  npm run login -- [--account <label>] [--headed] [--wait-for-human] [--fresh]
                   [--open "<menu item>"] [--clear-cooldown]

  --account <label>   which account of REV_CREDENTIALS_FILE to use (not needed with REV_USERNAME/REV_PASSWORD)
  --headed            show the browser window
  --wait-for-human    with --headed: give a person 5 minutes to finish a 2FA / verification step
  --fresh             ignore the saved session and sign in again
  --open "<text>"     after signing in, click the menu entry with that text
  --clear-cooldown    lift the pause that follows a rejected password

Exit codes: 0 ok | 2 rejected | 3 needs a person (2FA / bot check) | 4 Rev unavailable or unclear
            5 paused after an earlier rejection | 64 bad usage | 1 anything else`;

const EXIT: Record<LoginFailure, number> = { rejected: 2, challenge: 3, unavailable: 4, cooldown: 5 };

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      account: { type: 'string' },
      headed: { type: 'boolean', default: false },
      'wait-for-human': { type: 'boolean', default: false },
      fresh: { type: 'boolean', default: false },
      open: { type: 'string' },
      'clear-cooldown': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  if (values['wait-for-human'] && !values.headed) {
    console.error('--wait-for-human needs --headed: a person has to see the window.');
    return 64;
  }

  const creds = loadCredentials(values.account);
  if (values['clear-cooldown']) clearRejection(creds.label);

  return withBrowser(creds.label, { headless: values.headed ? false : undefined, fresh: values.fresh }, async (session) => {
    const result = await login(session.page, creds, {
      reusedSession: session.reusedSession,
      waitForHumanMs: values['wait-for-human'] ? 5 * 60_000 : 0,
      log: console.error,
    });
    await session.save();

    console.error(`"${creds.label}": ${result.status}, confirmed by ${result.confirmedBy}, now at ${safeUrl(session.page.url())}`);
    if (result.confirmedBy === 'heuristic') {
      console.error('note: set REV_LOGGED_IN_SELECTOR to an element that exists only after sign-in for a reliable check.');
    }
    if (values.open) console.log(JSON.stringify(await openMenuItem(session.page, values.open)));
    return 0;
  });
}

main().then(
  (code) => process.exit(code),
  (err: unknown) => {
    if (err instanceof LoginError) {
      console.error(`${err.kind}: ${err.message}`);
      process.exit(EXIT[err.kind]);
    }
    const code = (err as { code?: string } | null)?.code;
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(code?.startsWith('ERR_PARSE_ARGS') ? 64 : 1);
  },
);
