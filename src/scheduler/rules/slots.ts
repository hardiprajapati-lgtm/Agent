/**
 * Slot length, end-time calculation and appointments-per-slot.
 */

import { getProfile } from '../profiles';
import type { AppointmentType, LocationContext, Minutes, Standard } from '../types';

const INSTALLED_SLOT_OPTIONS = [5, 10, 15, 20, 30, 60];
const ORTHO_DEFAULT_SLOT = 60;
const MAX_SLOT = 60;

/** Slot lengths the settings dropdown may offer. */
export function slotLengthOptions(ctx: LocationContext, standard?: Standard | null): number[] {
  const p = getProfile(ctx.software);
  if (p.usesStandards) return [standard?.slotMinutes ?? ORTHO_DEFAULT_SLOT];
  if (p.smallestSlotMinutes) {
    const opts: number[] = [];
    for (let m = p.smallestSlotMinutes; m <= MAX_SLOT; m += p.smallestSlotMinutes) opts.push(m);
    for (const extra of p.extraSlotOptions) if (!opts.includes(extra)) opts.push(extra);
    return opts.sort((a, b) => a - b);
  }
  return INSTALLED_SLOT_OPTIONS;
}

/**
 * Where slot-length / colour preferences are read from. Cloud software plus
 * AbelDent and Eaglesoft use Adit's settings; installed software is read via
 * the sync tool.
 */
export function preferenceSource(ctx: LocationContext): 'adit' | 'syncTool' | 'standard' {
  const p = getProfile(ctx.software);
  if (p.usesStandards) return 'standard';
  return p.coloursFromAdit ? 'adit' : 'syncTool';
}

/* ------------------------------------------------------------------ */
/* End time                                                            */
/* ------------------------------------------------------------------ */

export const SELECT_TYPE_MESSAGE = 'Select an Appointment Type to calculate the length.';

export interface EndTimeResult {
  end: Minutes | null;
  /** End time is locked (derived from type). */
  locked: boolean;
  hint?: string;
}

export function computeEndTime(
  ctx: LocationContext,
  input: {
    start: Minutes;
    selectedTypes: AppointmentType[];
    slotMinutes: number;
    isNew: boolean;
    savedEnd?: Minutes;
  },
): EndTimeResult {
  const p = getProfile(ctx.software);
  if (p.endTime === 'fromAppointmentType') {
    // Editing keeps the saved end (Jane, Dolphin).
    if (!input.isNew && input.savedEnd != null && (ctx.software === 'JaneChiro' || ctx.software === 'Dolphin')) {
      return { end: input.savedEnd, locked: false };
    }
    const type = input.selectedTypes[0];
    if (!type) return { end: null, locked: true, hint: SELECT_TYPE_MESSAGE };
    let end = input.start + type.lengthMinutes;
    if (ctx.software === 'JaneChiro') end = Math.min(end, 24 * 60); // never past midnight
    return { end, locked: true };
  }
  if (!input.isNew && input.savedEnd != null) return { end: input.savedEnd, locked: false };
  const length = input.selectedTypes.reduce((sum, t) => sum + t.lengthMinutes, 0) || input.slotMinutes;
  return { end: Math.min(input.start + length, 24 * 60), locked: false };
}

/* ------------------------------------------------------------------ */
/* Appointments per slot                                               */
/* ------------------------------------------------------------------ */

/** Returns the max appointments per slot, or null when the control is hidden. */
export function appointmentsPerSlotLimit(ctx: LocationContext): number | null {
  if (ctx.software === 'JaneChiro') {
    if (ctx.jane?.roomScheduling) return null;
    return ctx.jane?.bookMultipleAppointments ? 20 : null;
  }
  const p = getProfile(ctx.software);
  if (p.maxAppointmentsPerSlot) return p.maxAppointmentsPerSlot;
  if (ctx.practiceType === 'chiropractic' && ctx.view === 'byProvider') return 20;
  return null;
}

/** Bookable closures render as a 10% strip, except Dolphin (full width). */
export function bookableClosureWidthPercent(ctx: LocationContext): number {
  return ctx.software === 'Dolphin' ? 100 : 10;
}
