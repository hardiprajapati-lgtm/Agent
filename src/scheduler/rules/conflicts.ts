/**
 * Conflict evaluation for create / move / resize of appointments, closures
 * and availabilities. Returns a list of results; any `block` result means the
 * save/move must be refused, `warning` results are shown in the conflict
 * pop-up and the user may proceed.
 */

import { getProfile } from '../profiles';
import type {
  Appointment,
  Availability,
  Closure,
  LocationContext,
  RuleResult,
  SchedulerEvent,
  Standard,
  TimeRange,
} from '../types';
import { rangeWithin } from './hours';
import { appointmentsPerSlotLimit } from './slots';

export const overlaps = (a: TimeRange, b: TimeRange) => a.date === b.date && a.start < b.end && b.start < a.end;

const sharesColumn = (a: SchedulerEvent, b: SchedulerEvent, by: 'operatory' | 'provider') => {
  const ka = by === 'operatory' ? a.operatoryIds : a.providerIds;
  const kb = by === 'operatory' ? b.operatoryIds : b.providerIds;
  return ka.some((id) => kb.includes(id));
};

export interface ConflictInput {
  /** The record being created / moved / resized (with its new times). */
  candidate: SchedulerEvent;
  /** Everything else on the grid for that date (candidate excluded). */
  existing: SchedulerEvent[];
  mode: 'create' | 'move' | 'resize';
  standards?: Standard[];
  /** Jane: shift hours per column (operatory if room scheduling, else provider). */
  shiftHours?: Map<string, TimeRange[]>;
}

export function evaluateConflicts(ctx: LocationContext, input: ConflictInput): RuleResult[] {
  const results: RuleResult[] = [];
  const { candidate } = input;
  // By Provider view matches on provider (Jane has no operatory column there).
  const column: 'operatory' | 'provider' = ctx.view === 'byProvider' ? 'provider' : 'operatory';
  const sameSpot = input.existing.filter((e) => overlaps(e, candidate) && sharesColumn(e, candidate, column));

  results.push(...standardChecks(ctx, candidate, input.standards));

  if (candidate.kind === 'appointment') {
    results.push(...appointmentOverAppointment(ctx, sameSpot.filter(isAppt)));
    results.push(...appointmentOverClosure(ctx, sameSpot.filter(isClosure)));
    results.push(...cloud9AvailabilityRule(ctx, candidate, input));
    results.push(...janeShiftRule(ctx, candidate, input));
  }

  if (candidate.kind === 'closure') {
    const avails = sameSpot.filter(isAvail);
    if (avails.length) {
      results.push({
        code: 'CLOSURE_OVER_AVAILABILITY',
        severity: 'warning',
        message:
          ctx.software === 'Cloud9'
            ? `This closure overlaps an availability that allows: ${avails.flatMap((a) => a.appointmentTypeIds).join(', ')}.`
            : 'This closure is being created on top of an existing availability.',
      });
    }
  }

  if (candidate.kind === 'availability') {
    const p = getProfile(ctx.software);
    if (p.availabilitiesMayNotOverlap && sameSpot.some(isAvail)) {
      results.push({ code: 'AVAILABILITY_OVERLAP', severity: 'block', message: 'An availability cannot overlap another availability.' });
    }
    results.push(...janeShiftRule(ctx, candidate, input));
  }

  return results;
}

const isAppt = (e: SchedulerEvent): e is Appointment => e.kind === 'appointment';
const isClosure = (e: SchedulerEvent): e is Closure => e.kind === 'closure';
const isAvail = (e: SchedulerEvent): e is Availability => e.kind === 'availability';

/* ------------------------------------------------------------------ */

function appointmentOverAppointment(ctx: LocationContext, clashes: Appointment[]): RuleResult[] {
  if (!clashes.length) return [];
  const out: RuleResult[] = [];
  const p = getProfile(ctx.software);

  const limit = appointmentsPerSlotLimit(ctx);
  if (limit != null && clashes.length + 1 > limit) {
    out.push({ code: 'SLOT_CAPACITY', severity: 'block', message: `This slot already has the maximum of ${limit} appointments.` });
  }

  const warn =
    p.overlap === 'warn' ||
    p.overlap === 'ruleBased' ||
    (p.overlap === 'warnIfRoomScheduling' && !!ctx.jane?.roomScheduling);
  if (warn && p.overlapMessage) out.push({ code: 'APPOINTMENT_OVERLAP', severity: 'warning', message: p.overlapMessage });
  return out;
}

/** Software for which booking over a (bookable) closure is allowed. */
function closureBookingAllowed(ctx: LocationContext): boolean {
  return getProfile(ctx.software).bookOverClosure !== 'never';
}

function appointmentOverClosure(ctx: LocationContext, closures: Closure[]): RuleResult[] {
  return closures.flatMap<RuleResult>((c) => {
    if (c.bookable && closureBookingAllowed(ctx)) return [];
    return [{ code: 'APPOINTMENT_OVER_CLOSURE', severity: 'block', message: 'This time is blocked by a closure.' }];
  });
}

function cloud9AvailabilityRule(ctx: LocationContext, appt: Appointment, input: ConflictInput): RuleResult[] {
  if (ctx.software !== 'Cloud9') return [];
  // Provider conflicts ignored; only the appointment type has to match.
  const containing = input.existing
    .filter(isAvail)
    .filter((a) => a.date === appt.date && appt.start >= a.start && appt.end <= a.end && sharesColumn(a, appt, 'operatory'));
  const allowsType = containing.some((a) => appt.appointmentTypeIds.every((t) => a.appointmentTypeIds.includes(t)));
  if (allowsType) return [];
  const allowed = [...new Set(containing.flatMap((a) => a.appointmentTypeIds))];
  return [
    {
      code: 'CLOUD9_AVAILABILITY_REQUIRED',
      severity: 'block',
      message: containing.length
        ? `This availability only allows: ${allowed.join(', ')}.`
        : 'Cloud9 appointments can only be booked inside a matching availability.',
    },
  ];
}

function janeShiftRule(ctx: LocationContext, ev: Appointment | Availability, input: ConflictInput): RuleResult[] {
  if (ctx.software !== 'JaneChiro' || !input.shiftHours) return [];
  // Shift hours = operatory hours when room scheduling is on, else provider hours.
  const ids = ctx.jane?.roomScheduling ? ev.operatoryIds : ev.providerIds;
  const ok = (id: string) => rangeWithin(ev, input.shiftHours!.get(id) ?? []);
  // Appointments: the (single) column's own shift. Availabilities: EVERY provider must be working.
  const pass = ev.kind === 'availability' && !ctx.jane?.roomScheduling ? ids.every(ok) : ids.some(ok);
  if (pass || (ev.kind === 'availability' && ctx.jane?.allowBookingOutsideHours)) return [];
  return [{ code: 'OUTSIDE_SHIFT_HOURS', severity: 'block', message: 'The selected time is outside shift hours.' }];
}

function standardChecks(ctx: LocationContext, ev: SchedulerEvent, standards: Standard[] | undefined): RuleResult[] {
  const p = getProfile(ctx.software);
  if (!p.usesStandards) return [];
  const forDay = (standards ?? []).filter((s) => s.date === ev.date);
  if (!forDay.length) {
    return [{ code: 'NO_STANDARD', severity: 'block', message: 'No standard available on the selected date.' }];
  }
  if (p.blockOutsideStandard && ev.kind === 'appointment') {
    const inside = forDay.some((s) => ev.start >= s.start && ev.end <= s.end);
    if (!inside) {
      return [{ code: 'OUTSIDE_STANDARD', severity: 'block', message: "Appointments must be within the day's standard hours." }];
    }
  }
  return [];
}

/** Convenience: true when nothing blocks. */
export const canProceed = (results: RuleResult[]) => !results.some((r) => r.severity === 'block');
