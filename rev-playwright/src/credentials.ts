import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseCsv } from 'csv-parse/sync';

export interface Credentials {
  /** Short, non-secret name for the account (the practice). Names the saved session and appears in logs. */
  label: string;
  username: string;
  password: string;
}

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * One account, from either
 *  - REV_USERNAME + REV_PASSWORD, or
 *  - REV_CREDENTIALS_FILE: a .csv (header row) or .json (array) of { label?, username, password },
 *    kept outside the repo and readable only by you.
 * Error messages never contain a password.
 */
export function loadCredentials(label?: string, env: NodeJS.ProcessEnv = process.env): Credentials {
  const file = env.REV_CREDENTIALS_FILE?.trim();
  if (file) return pick(readAccounts(file), label);

  const username = env.REV_USERNAME;
  const password = env.REV_PASSWORD;
  if (username && password) return { label: label ?? 'default', username, password };

  throw new Error('No credentials. Set REV_USERNAME and REV_PASSWORD, or REV_CREDENTIALS_FILE (a .csv/.json kept outside this repo).');
}

function readAccounts(file: string): Credentials[] {
  const abs = path.resolve(file);
  if (abs.startsWith(PROJECT_ROOT + path.sep)) {
    throw new Error(`Refusing to read credentials from inside the project (${abs}). Keep the file outside the repo.`);
  }
  if (process.platform !== 'win32' && (fs.statSync(abs).mode & 0o077) !== 0) {
    throw new Error(`${abs} can be read by other users. Run: chmod 600 "${abs}"`);
  }

  const rows = parseFile(abs, fs.readFileSync(abs, 'utf8'));
  if (!Array.isArray(rows)) throw new Error('The credentials file must hold a list of accounts (a JSON array, or CSV rows).');
  return rows.map(toCredentials);
}

function parseFile(abs: string, content: string): unknown {
  const isCsv = abs.toLowerCase().endsWith('.csv');
  try {
    return isCsv
      ? parseCsv(content, { columns: (header: string[]) => header.map((h) => h.trim().toLowerCase()), skip_empty_lines: true, bom: true })
      : JSON.parse(content);
  } catch (err) {
    // Parser messages can quote the offending text, which in this file may be a password.
    const code = (err as { code?: string }).code;
    throw new Error(`Could not parse ${abs}${code ? ` (${code})` : ''}. Expected ${isCsv ? 'CSV with a header row' : 'a JSON array'}.`);
  }
}

function toCredentials(row: unknown, index: number): Credentials {
  const record = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
  const username = typeof record.username === 'string' ? record.username : '';
  const password = typeof record.password === 'string' ? record.password : '';
  if (!username || !password) {
    throw new Error(`Account ${index + 1} needs "username" and "password" (it has: ${Object.keys(record).join(', ') || 'nothing'}).`);
  }
  const label = typeof record.label === 'string' && record.label ? record.label : username;
  return { label, username, password };
}

function pick(accounts: Credentials[], label?: string): Credentials {
  const available = accounts.map((a) => a.label).join(', ');
  if (label) {
    const hit = accounts.find((a) => a.label === label);
    if (hit) return hit;
    throw new Error(`No account labelled "${label}". Available: ${available}`);
  }
  const only = accounts[0];
  if (accounts.length === 1 && only) return only;
  throw new Error(`The file holds ${accounts.length} accounts: choose one with --account <label>. Available: ${available}`);
}
