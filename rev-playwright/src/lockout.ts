import fs from 'node:fs';
import { authFile, config } from './config';

/**
 * Remembers which accounts Rev rejected, so a scheduled job holding a stale password cannot keep
 * retrying and lock a practice out of its own EHR. Stores labels and timestamps only.
 */
type Ledger = Record<string, string>; // label -> ISO time of the last rejection

const ledgerPath = () => authFile('rejected.json');

function read(): Ledger {
  try {
    return JSON.parse(fs.readFileSync(ledgerPath(), 'utf8')) as Ledger;
  } catch {
    return {};
  }
}

function write(ledger: Ledger): void {
  fs.writeFileSync(ledgerPath(), JSON.stringify(ledger, null, 2), { mode: 0o600 });
}

/** Whole minutes until this account may be tried again; 0 when it may be tried now. */
export function cooldownRemainingMin(label: string, now = Date.now()): number {
  const rejectedAt = read()[label];
  if (!rejectedAt) return 0;
  const msLeft = Date.parse(rejectedAt) + config.rejectCooldownMin * 60_000 - now;
  return msLeft > 0 ? Math.ceil(msLeft / 60_000) : 0;
}

export function recordRejection(label: string): void {
  write({ ...read(), [label]: new Date().toISOString() });
}

export function clearRejection(label: string): void {
  const ledger = read();
  if (label in ledger) {
    delete ledger[label];
    write(ledger);
  }
}
