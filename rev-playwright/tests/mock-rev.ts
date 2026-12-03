import http from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * A stand-in for Rev's sign-in page, built to mirror the markup read from the live page: hooks via
 * data-test-id, placeholder-only inputs, an always-visible role="alert" info banner, inputs disabled
 * while the request is in flight, and "#/" fragment routing.
 *
 * It proves our logic, nothing more: it cannot say what Rev does after a real sign-in.
 *
 * The username steers the outcome:
 *   good (password "secret")  signed in          mfa   asks for a verification code
 *   down                      "temporarily unavailable"
 *   hang                      never answers in time
 *   anything else             "Invalid username or password."
 */
export interface MockRev {
  /** The sign-in page, e.g. http://127.0.0.1:1234/static/ */
  url: string;
  /** How many times the sign-in form reached the server. */
  attempts(): number;
  close(): Promise<void>;
}

const SIGN_IN_SCRIPT = `
  if (!location.hash) location.hash = '#/';
  var form = document.forms['login-form'];
  var banner = document.getElementById('banner');
  function say(type, text) { banner.className = 'alert alert-' + type; banner.querySelector('span').textContent = text; }
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var inputs = form.querySelectorAll('input');
    var username = inputs[0].value, password = inputs[1].value;
    inputs.forEach(function (i) { i.disabled = true; }); // like ng-disabled="loginInProgress"
    say('info', 'Logging in...');
    fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: username, password: password }) })
      .then(function (r) { return r.json(); })
      .then(function (body) {
        if (body.ok) { location.hash = '#/dashboard'; location.reload(); return; }
        if (body.challenge) {
          form.remove();
          say('info', 'Enter the verification code we emailed you.');
          var code = document.createElement('input');
          code.setAttribute('autocomplete', 'one-time-code');
          code.placeholder = 'Code';
          document.body.prepend(code);
          return;
        }
        inputs.forEach(function (i) { i.disabled = false; });
        say('danger', body.error);
      });
  });`;

const signInPage = (banner = { type: 'info', text: 'Welcome to RevolutionEHR' }) => `<!doctype html>
<meta charset="utf-8"><title>RevolutionEHR (mock)</title>
<form name="login-form" novalidate autocomplete="off">
  <div><i class="fa fa-user"></i><input data-test-id="loginUsername" type="text" placeholder="Username" autocomplete="off"></div>
  <div><i class="fa fa-lock"></i><input data-test-id="loginPassword" type="password" placeholder="Password" autocomplete="off"></div>
  <button data-test-id="loginBtn" type="submit">&nbsp;Login</button>
</form>
<div id="banner" role="alert" class="alert alert-${banner.type}"><i></i><span>${banner.text}</span></div>
<script>${SIGN_IN_SCRIPT}</script>`;

const APP_PAGE = `<!doctype html>
<meta charset="utf-8"><title>RevolutionEHR (mock) - home</title>
<nav aria-label="Main"><a href="#/schedule">Schedule</a> <a href="#/patients">Patients</a></nav>
<main id="view"></main>
<script>
  if (!location.hash || location.hash === '#/') location.hash = '#/dashboard';
  function show() { var view = location.hash.slice(2); document.getElementById('view').textContent = view; document.title = 'RevolutionEHR (mock) - ' + view; }
  addEventListener('hashchange', show); show();
</script>`;

export async function startMockRev(): Promise<MockRev> {
  let attempts = 0;
  const timers = new Set<NodeJS.Timeout>();

  const server = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/api/login') {
      let raw = '';
      req.on('data', (chunk) => (raw += chunk));
      req.on('end', () => {
        attempts += 1;
        const { username, password } = JSON.parse(raw) as { username: string; password: string };
        const reply = (body: object, headers: http.OutgoingHttpHeaders = {}) => {
          res.writeHead(200, { 'content-type': 'application/json', ...headers });
          res.end(JSON.stringify(body));
        };

        if (username === 'hang') {
          timers.add(setTimeout(() => reply({ error: 'Too late' }), 10_000));
        } else if (username === 'mfa') {
          reply({ challenge: true });
        } else if (username === 'down') {
          reply({ error: 'Service temporarily unavailable. Please try again later.' });
        } else if (username === 'good' && password === 'secret') {
          reply({ ok: true }, { 'set-cookie': 'sid=1; Path=/; HttpOnly' });
        } else {
          reply({ error: 'Invalid username or password.' });
        }
      });
      return;
    }

    if (req.url?.startsWith('/static/')) {
      const cookie = req.headers.cookie ?? '';
      res.writeHead(200, { 'content-type': 'text/html' });
      if (/(?:^|;\s*)sid=1(?:;|$)/.test(cookie)) res.end(APP_PAGE);
      else if (/(?:^|;\s*)sid=expired(?:;|$)/.test(cookie)) res.end(signInPage({ type: 'warning', text: 'Your session has expired. Please log in again.' }));
      else res.end(signInPage());
      return;
    }

    res.writeHead(404).end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}/static/`,
    attempts: () => attempts,
    close: () =>
      new Promise<void>((resolve) => {
        timers.forEach(clearTimeout);
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
