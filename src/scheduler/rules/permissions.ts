/**
 * What the user may do: drag, resize, edit, delete/cancel, and which tabs
 * of the Add/Edit window are enabled.
 */

import { getProfile } from '../profiles';
import type { Availability, LocationContext, SchedulerEvent } from '../types';

const DEFAULT_MIN_CONNECTOR_VERSION = 36;

/* ------------------------------------------------------------------ */
/* Version check (section 3 "Version check")                           */
/* ------------------------------------------------------------------ */

export function passesVersionCheck(ctx: LocationContext): boolean {
  const p = getProfile(ctx.software);
  if (p.skipVersionCheck) return true;
  if (ctx.connectorVersion == null) return false;
  if (p.cloud) return ctx.connectorVersion >= (p.minCloudBuild ?? 0);
  return ctx.connectorVersion > (ctx.minConnectorVersion ?? DEFAULT_MIN_CONNECTOR_VERSION);
}

/* ------------------------------------------------------------------ */
/* Edit / delete                                                       */
/* ------------------------------------------------------------------ */

export interface EditDeleteState {
  showIcons: boolean;
  canEdit: boolean;
  canDelete: boolean;
  reason?: string;
}

export function editDeleteState(
  ctx: LocationContext,
  event: SchedulerEvent,
  opts: { typeAllowedInAvailability?: boolean } = {},
): EditDeleteState {
  const p = getProfile(ctx.software);
  const deny = (reason: string, showIcons = true): EditDeleteState => ({ showIcons, canEdit: false, canDelete: false, reason });

  if (!ctx.userCanEdit) return deny('User lacks scheduler edit permission.');

  if (event.kind === 'appointment') {
    if (!p.editDeleteIcons) return deny(`${p.displayName} does not support editing appointments from Adit.`, false);
    if (!passesVersionCheck(ctx)) return deny('Practice software connector is too old.');
    if (ctx.software === 'Cloud9') {
      if (event.createdInPracticeSoftware) return deny('Appointments booked in Cloud9 must be changed in Cloud9.');
      if (opts.typeAllowedInAvailability === false) return deny('Appointment type is not allowed in its availability.');
    }
    return { showIcons: true, canEdit: true, canDelete: true };
  }

  if (event.kind === 'closure') {
    if (p.closuresReadOnly) return deny(`Closures are read-only for ${p.displayName}.`, false);
    return { showIcons: true, canEdit: true, canDelete: true };
  }

  // availability
  if (p.availabilityAndClosureTabsDisabled && ctx.software === 'OpenDentalCloud') {
    return deny('Availabilities are managed in OpenDental Cloud.', false);
  }
  if (p.externalAvailabilitiesReadOnly && (event.createdInPracticeSoftware || ctx.software === 'Cloud9')) {
    return deny(`Availabilities created in ${p.displayName} must be changed there.`, false);
  }
  if (p.availabilitiesDeleteOnly) return { showIcons: true, canEdit: false, canDelete: true };
  return { showIcons: true, canEdit: true, canDelete: true };
}

/* ------------------------------------------------------------------ */
/* Removing an appointment                                             */
/* ------------------------------------------------------------------ */

export interface RemovalDialog {
  mode: 'chooseCancelOrDelete' | 'confirmCancel' | 'confirmDelete';
  title: string;
  message: string;
  confirmLabel: string;
}

export function removalDialog(ctx: LocationContext): RemovalDialog {
  switch (getProfile(ctx.software).removal) {
    case 'cancelOrDelete':
      return { mode: 'chooseCancelOrDelete', title: 'Remove appointment', message: 'Mark as Cancelled or delete this appointment?', confirmLabel: 'Continue' };
    case 'cancelOnly':
      return { mode: 'confirmCancel', title: 'Confirm Cancel?', message: 'Would you like to cancel this appointment?', confirmLabel: 'Cancel' };
    case 'deleteOnly':
      return { mode: 'confirmDelete', title: 'Delete appointment', message: 'Are you sure you want to delete this appointment?', confirmLabel: 'Delete' };
  }
}

/* ------------------------------------------------------------------ */
/* Drag & resize                                                       */
/* ------------------------------------------------------------------ */

export interface MoveCheck {
  allowed: boolean;
  reason?: string;
}

/**
 * Static check: may this event be picked up at all? Target-dependent checks
 * (Cloud9 availability, Jane shift, OrthoTrac standard) live in conflicts.ts.
 */
export function canDrag(ctx: LocationContext, event: SchedulerEvent): MoveCheck {
  if (!ctx.userCanEdit) return { allowed: false, reason: 'No edit permission.' };
  if (event.kind === 'availability') return { allowed: true };
  const rule = getProfile(ctx.software).drag;
  if (rule === 'no') return { allowed: false, reason: 'Drag is not supported for this practice software.' };
  if (rule === 'appointmentsOnly' && event.kind !== 'appointment') return { allowed: false, reason: 'Closures cannot be dragged.' };
  return { allowed: true };
}

export function canResize(
  ctx: LocationContext,
  event: SchedulerEvent,
  opts: { typeAllowedInAvailability?: boolean } = {},
): MoveCheck {
  if (!ctx.userCanEdit) return { allowed: false, reason: 'No edit permission.' };
  const rule = getProfile(ctx.software).resize;
  if (rule === 'no') return { allowed: false, reason: 'Resize is not supported for this practice software.' };
  if (rule === 'ifTypeAllowedInAvailability' && event.kind === 'appointment' && !opts.typeAllowedInAvailability) {
    return { allowed: false, reason: 'Appointment type is not allowed in this availability.' };
  }
  return { allowed: true };
}

/* ------------------------------------------------------------------ */
/* Add / Edit window tabs                                              */
/* ------------------------------------------------------------------ */

export type Tab = 'appointment' | 'closure' | 'availability';

export interface TabState {
  enabled: Record<Tab, boolean>;
  initialTab: Tab;
  /** When set, the window must not open; show this message instead. */
  blockedMessage?: string;
  banner?: string;
}

export interface OpenWindowInput {
  /** What was clicked. */
  target: 'emptyCell' | 'availability' | 'appointment' | 'closure';
  /** Editing an existing record (vs. creating a new one). */
  existing: boolean;
  /** JaneChiro: clicked cell is outside shift hours. */
  outsideShiftHours?: boolean;
}

export function tabState(ctx: LocationContext, input: OpenWindowInput): TabState {
  const p = getProfile(ctx.software);
  const enabled: Record<Tab, boolean> = { appointment: true, closure: true, availability: true };
  let initialTab: Tab = input.target === 'closure' ? 'closure' : input.target === 'availability' ? 'availability' : 'appointment';
  let banner: string | undefined;

  if (ctx.software === 'JaneChiro') {
    banner = 'Appointments and availabilities must fall within provider/room shift hours.';
    if (input.target === 'emptyCell' && input.outsideShiftHours) {
      if (!ctx.jane?.allowBookingOutsideHours) {
        return { enabled: { appointment: false, closure: false, availability: false }, initialTab, blockedMessage: 'The selected time is outside shift hours.' };
      }
      return { enabled: { appointment: false, closure: false, availability: true }, initialTab: 'availability', banner };
    }
  }

  // Availability + Closure managed in the EHR.
  if (p.availabilityAndClosureTabsDisabled) {
    const clickedExistingAvailability = ctx.software === 'Cloud9' && input.target === 'availability';
    if (!clickedExistingAvailability) {
      enabled.availability = false;
      enabled.closure = false;
    }
  }

  // New closures not supported.
  if (!p.canCreateClosure && !(input.existing && input.target === 'closure')) enabled.closure = false;

  // Clicking an availability: no permission or disconnected (Denticon exempt).
  if (input.target === 'availability' && ctx.software !== 'Denticon') {
    if (!ctx.userCanEdit || ctx.disconnectedOver24BusinessHours) {
      enabled.appointment = false;
      enabled.closure = false;
    }
  }

  if (!enabled[initialTab]) {
    initialTab = (['appointment', 'availability', 'closure'] as Tab[]).find((t) => enabled[t]) ?? initialTab;
  }
  return { enabled, initialTab, banner };
}

/** Availability cards: Cloud9 / Dolphin hide the date box. */
export function availabilityCardShowsDate(ctx: LocationContext, _a?: Availability): boolean {
  return ctx.software !== 'Cloud9' && ctx.software !== 'Dolphin';
}
