/**
 * Working-hours resolution: which time ranges count as "open" on the grid,
 * for hours calculations, and for the online-scheduling slot count.
 */

import { getProfile } from '../profiles';
import type { Availability, IsoDate, LocationContext, Operatory, Provider, Standard, TimeRange, WorkingHours } from '../types';

export interface HoursInput {
  date: IsoDate;
  operatories: Operatory[];
  providers: Provider[];
  operatoryHours: WorkingHours[];
  providerHours: WorkingHours[];
  availabilities: Availability[];
  standards?: Standard[];
  /** Location setting: use operatory hours, provider hours, or both. */
  hoursMode: 'operatory' | 'provider' | 'both';
}

export type HoursByColumn = Map<string, TimeRange[]>;

const forDate = (wh: WorkingHours[] | undefined, id: string, date: IsoDate) =>
  (wh ?? []).find((w) => w.ownerId === id)?.ranges.filter((r) => r.date === date) ?? [];

/** Merge overlapping ranges on the same date. */
export function mergeRanges(ranges: TimeRange[]): TimeRange[] {
  const sorted = [...ranges].sort((a, b) => (a.date === b.date ? a.start - b.start : a.date < b.date ? -1 : 1));
  const out: TimeRange[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && last.date === r.date && r.start <= last.end) last.end = Math.max(last.end, r.end);
    else out.push({ ...r });
  }
  return out;
}

/**
 * Open hours per operatory column for one date.
 */
export function resolveOperatoryHours(ctx: LocationContext, input: HoursInput): HoursByColumn {
  const p = getProfile(ctx.software);
  const result: HoursByColumn = new Map();
  const bookableProviders = new Set(
    input.providers.filter((pr) => ctx.software !== 'Denticon' || pr.bookable).map((pr) => pr.id),
  );

  for (const op of input.operatories) {
    let ranges: TimeRange[] = [];

    if (p.usesStandards) {
      const std =
        input.standards?.find((s) => s.date === input.date && s.operatoryId === op.id) ??
        input.standards?.find((s) => s.date === input.date && s.operatoryId === null);
      // No standard => nothing is bookable that day.
      if (std && std.operatoryIds.includes(op.id)) ranges = [{ date: input.date, start: std.start, end: std.end }];
      result.set(op.id, ranges);
      continue;
    }

    const opRanges = forDate(input.operatoryHours, op.id, input.date);
    const provRanges = (op.providerIds ?? [])
      .filter((id) => bookableProviders.has(id))
      .flatMap((id) => forDate(input.providerHours, id, input.date));

    // Eyefinity always uses operatory AND provider hours together.
    const mode = ctx.software === 'Eyefinity' ? 'both' : input.hoursMode;
    if (mode === 'operatory') ranges = opRanges;
    else if (mode === 'provider') ranges = provRanges;
    else ranges = [...opRanges, ...provRanges];

    // DentrixAscend (dental): unconfigured operatory inherits provider hours
    // instead of looking open 24h.
    if (ctx.software === 'DentrixAscend' && ctx.practiceType === 'dental' && opRanges.length === 0) {
      ranges = provRanges;
    }

    // Revolution: availabilities count as working hours even when online
    // scheduling is off.
    if (ctx.software === 'Revolution') {
      ranges = ranges.concat(
        input.availabilities
          .filter((a) => a.date === input.date && a.operatoryIds.includes(op.id))
          .map(({ date, start, end }) => ({ date, start, end })),
      );
    }

    result.set(op.id, mergeRanges(ranges));
  }
  return result;
}

/** Cache key for the working-hours cache - must include the software name. */
export function hoursCacheKey(ctx: LocationContext, locationId: string, date: IsoDate): string {
  return `${locationId}|${ctx.software}|${date}`;
}

export function rangeWithin(inner: TimeRange, outer: TimeRange[]): boolean {
  return outer.some((o) => o.date === inner.date && inner.start >= o.start && inner.end <= o.end);
}
