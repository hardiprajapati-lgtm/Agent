/**
 * Appointment-status filtering per practice software.
 *
 * Legacy code filtered status lists in two places (appointment window and
 * colour-filter dropdown). Both must call `allowedStatuses` so they can never
 * drift apart (appendix: "Status lists are filtered twice").
 */

import type { PracticeSoftware } from '../practice-software';
import type { IsoDate } from '../types';

export interface StatusContext {
  software: PracticeSoftware;
  /** Creating a new appointment vs. editing an existing one. */
  isNew: boolean;
  currentStatus?: string;
  appointmentDate?: IsoDate;
  today: IsoDate;
  /** 'form' = appointment window, 'filter' = colour-filter dropdown. */
  usage: 'form' | 'filter';
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const without = (list: string[], ...remove: string[]) => {
  const r = new Set(remove.map(norm));
  return list.filter((s) => !r.has(norm(s)));
};
const only = (list: string[], ...keep: string[]) => {
  const k = new Set(keep.map(norm));
  return list.filter((s) => k.has(norm(s)));
};

const CANCEL_LIKE = /cancel/i;

/**
 * @param all the statuses the practice software reports.
 */
export function allowedStatuses(all: string[], ctx: StatusContext): string[] {
  const { isNew, currentStatus } = ctx;
  // Rules for "new" vs "existing" only matter in the form; the colour
  // filter shows every status that can exist on the grid.
  const forNew = ctx.usage === 'form' && isNew;
  const forExisting = ctx.usage === 'form' && !isNew;

  switch (ctx.software) {
    case 'Eyefinity':
      return forNew ? all.filter((s) => !CANCEL_LIKE.test(s)) : all;

    case 'Revolution':
      return forExisting && currentStatus && norm(currentStatus) !== 'unconfirmed' ? without(all, 'Unconfirmed') : all;

    case 'CrystalPM':
    case 'Dolphin':
      return without(all, 'Cancelled');

    case 'DentrixAscend':
      return without(all, 'Broken');

    case 'CurveDental':
      if (forNew) return only(all, 'No Confirmation');
      if (forExisting) return without(all, 'Delete', 'Cut');
      return all;

    case 'ClearDent':
      return without(all, 'No Show', 'Cancelled', 'Unschedule', 'Waiting', 'Short Notice', 'Request');

    case 'Denticon': {
      let list = without(all, 'Cancelled');
      if (ctx.usage === 'form' && ctx.appointmentDate && ctx.appointmentDate !== ctx.today) {
        list = without(list, 'Available', 'In Reception', 'In Operatory', 'Checked Out');
      }
      return list;
    }

    case 'Cloud9':
      if (forNew) return only(all, 'Scheduled');
      if (forExisting) return all.filter((s) => norm(s) === 'confirmed' || (currentStatus != null && norm(s) === norm(currentStatus)));
      return all;

    case 'JaneChiro':
    case 'ChiroTouchCloud':
      return without(all, 'Deleted', 'Cancelled', 'Rescheduled');

    case 'ChiroTouch':
      return without(all, 'Rescheduled', 'All');

    case 'OrthoTrac':
      if (forNew) return only(all, 'Scheduled', 'Confirmed');
      if (forExisting) {
        return without(all, 'Walk-in').filter(
          (s) => !CANCEL_LIKE.test(s) || norm(s) === norm('Cancelled by office without copy'),
        );
      }
      return all;

    default:
      return all;
  }
}

/* ------------------------------------------------------------------ */
/* Defaults (section 3 "Defaults and cancellations")                   */
/* ------------------------------------------------------------------ */

export interface StatusDefaults {
  defaultStatus: string;
  defaultConfirmationStatus?: string;
  cancelStatus: string;
}

/**
 * Per-software defaults. Values here are placeholders until confirmed with
 * each connector's status catalogue - the guide says they are "defined
 * separately for each software" without listing them.
 */
const DEFAULTS: Partial<Record<PracticeSoftware, Partial<StatusDefaults>>> = {
  CurveDental: { defaultStatus: 'No Confirmation' },
  Cloud9: { defaultStatus: 'Scheduled' },
  OrthoTrac: { defaultStatus: 'Scheduled', cancelStatus: 'Cancelled by office without copy' },
  OpenDental: { defaultConfirmationStatus: 'Unconfirmed' },
  OpenDentalCloud: { defaultConfirmationStatus: 'Unconfirmed' },
};

export function statusDefaults(software: PracticeSoftware): StatusDefaults {
  return { defaultStatus: 'Scheduled', cancelStatus: 'cancelled', ...DEFAULTS[software] };
}
