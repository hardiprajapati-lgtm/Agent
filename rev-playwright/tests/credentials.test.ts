import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { loadCredentials } from '../src/credentials';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cleanup: string[] = [];

/** A credentials file in its own temp dir (outside the project unless `dir` says otherwise). */
function credentialsFile(name: string, body: string, { mode = 0o600, dir }: { mode?: number; dir?: string } = {}): string {
  const folder = dir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'rev-creds-'));
  cleanup.push(folder);
  const file = path.join(folder, name);
  fs.writeFileSync(file, body);
  fs.chmodSync(file, mode); // the umask may have narrowed the mode at creation
  return file;
}

const withFile = (file: string, extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv => ({ REV_CREDENTIALS_FILE: file, ...extra });

afterEach(() => {
  for (const dir of cleanup.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('environment variables', () => {
  it('reads one account from REV_USERNAME / REV_PASSWORD', () => {
    expect(loadCredentials(undefined, { REV_USERNAME: 'u', REV_PASSWORD: 'p' })).toEqual({ label: 'default', username: 'u', password: 'p' });
    expect(loadCredentials('north', { REV_USERNAME: 'u', REV_PASSWORD: 'p' }).label).toBe('north');
  });

  it('says what to set when nothing is configured', () => {
    expect(() => loadCredentials(undefined, {})).toThrow(/REV_USERNAME and REV_PASSWORD, or REV_CREDENTIALS_FILE/);
  });
});

describe('credentials file', () => {
  const json = JSON.stringify([
    { label: 'north', username: 'n-user', password: 'n-pass' },
    { label: 'south', username: 's-user', password: 's-pass' },
  ]);

  it('picks an account by label (JSON)', () => {
    const file = credentialsFile('accounts.json', json);
    expect(loadCredentials('south', withFile(file))).toEqual({ label: 'south', username: 's-user', password: 's-pass' });
  });

  it('needs no label when the file holds one account, and falls back to the username as label', () => {
    const file = credentialsFile('one.json', JSON.stringify([{ username: 'solo', password: 'x' }]));
    expect(loadCredentials(undefined, withFile(file))).toEqual({ label: 'solo', username: 'solo', password: 'x' });
  });

  it('asks for --account when several are present, listing labels but never passwords', () => {
    const file = credentialsFile('accounts.json', json);
    const message = (() => {
      try {
        loadCredentials(undefined, withFile(file));
      } catch (e) {
        return (e as Error).message;
      }
      return '';
    })();
    expect(message).toContain('north, south');
    expect(message).not.toMatch(/n-pass|s-pass/);
  });

  it('rejects an unknown label', () => {
    const file = credentialsFile('accounts.json', json);
    expect(() => loadCredentials('east', withFile(file))).toThrow(/No account labelled "east"/);
  });

  it('reads CSV: header case does not matter, and awkward passwords survive intact', () => {
    const tricky = ' sp ace,"quo""te", and, commas';
    const file = credentialsFile('accounts.csv', `Label,Username,PASSWORD\nnorth,n-user,"${tricky.replace(/"/g, '""')}"\n`);
    expect(loadCredentials('north', withFile(file)).password).toBe(tricky);
  });

  it('names the columns it found when username or password is missing', () => {
    const file = credentialsFile('bad.csv', 'label,login,secret\nnorth,a,b\n');
    expect(() => loadCredentials('north', withFile(file))).toThrow(/needs "username" and "password" \(it has: label, login, secret\)/);
  });

  it('does not echo file content when parsing fails', () => {
    const file = credentialsFile('broken.json', '[{"username": "u", "password": "super-secret-value"');
    let message = '';
    try {
      loadCredentials(undefined, withFile(file));
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain('Could not parse');
    expect(message).not.toContain('super-secret-value');
  });

  it.skipIf(process.platform === 'win32')('refuses a file other users can read', () => {
    const file = credentialsFile('open.json', json, { mode: 0o644 });
    expect(() => loadCredentials('north', withFile(file))).toThrow(/chmod 600/);
  });

  it('refuses a file inside the project, where it could be committed', () => {
    const dir = fs.mkdtempSync(path.join(PROJECT_ROOT, '.tmp-creds-'));
    const file = credentialsFile('accounts.json', json, { dir });
    expect(() => loadCredentials('north', withFile(file))).toThrow(/inside the project/);
  });
});
