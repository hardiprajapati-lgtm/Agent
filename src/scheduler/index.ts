/**
 * Adit Scheduler core - public API.
 *
 * Framework-agnostic: the Angular scheduler (new frontend architecture)
 * should wrap `createScheduler(ctx)` in a service and re-create it whenever
 * the selected location changes (the guide: "When you switch location, the
 * scheduler re-checks the software and reloads everything that depends on it").
 */

import { getProfile, type SoftwareProfile } from './profiles';
import * as permissions from './rules/permissions';
import * as statuses from './rules/statuses';
import * as slots from './rules/slots';
import * as conflicts from './rules/conflicts';
import * as forms from './rules/forms';
import * as hours from './rules/hours';
import * as patient from './rules/patient';
import type { LocationContext } from './types';

export * from './types';
export * from './practice-software';
export * from './profiles';
export { permissions, statuses, slots, conflicts, forms, hours, patient };

export interface Scheduler {
  ctx: LocationContext;
  profile: SoftwareProfile;
  // permissions
  passesVersionCheck(): boolean;
  editDeleteState: OmitFirst<typeof permissions.editDeleteState>;
  removalDialog(): permissions.RemovalDialog;
  canDrag: OmitFirst<typeof permissions.canDrag>;
  canResize: OmitFirst<typeof permissions.canResize>;
  tabState: OmitFirst<typeof permissions.tabState>;
  // statuses
  allowedStatuses(all: string[], opts: Omit<statuses.StatusContext, 'software' | 'today'>): string[];
  statusDefaults(): statuses.StatusDefaults;
  // slots
  slotLengthOptions: OmitFirst<typeof slots.slotLengthOptions>;
  computeEndTime: OmitFirst<typeof slots.computeEndTime>;
  appointmentsPerSlotLimit(): number | null;
  // conflicts
  evaluateConflicts: OmitFirst<typeof conflicts.evaluateConflicts>;
  // forms
  appointmentForm(): forms.AppointmentFormConfig;
  closureForm(): forms.ClosureFormConfig;
  availabilityForm(): forms.AvailabilityFormConfig;
  validateAppointment: OmitFirst<typeof forms.validateAppointment>;
  validateClosure: OmitFirst<typeof forms.validateClosure>;
  validateAvailability: OmitFirst<typeof forms.validateAvailability>;
  // hours
  resolveOperatoryHours: OmitFirst<typeof hours.resolveOperatoryHours>;
  // patient
  stateOptions: OmitFirst<typeof patient.stateOptions>;
}

type OmitFirst<F> = F extends (ctx: LocationContext, ...rest: infer R) => infer Ret ? (...args: R) => Ret : never;

export function createScheduler(ctx: LocationContext): Scheduler {
  const bind =
    <A extends unknown[], R>(fn: (c: LocationContext, ...a: A) => R) =>
    (...a: A) =>
      fn(ctx, ...a);

  return {
    ctx,
    profile: getProfile(ctx.software),
    passesVersionCheck: () => permissions.passesVersionCheck(ctx),
    editDeleteState: bind(permissions.editDeleteState),
    removalDialog: () => permissions.removalDialog(ctx),
    canDrag: bind(permissions.canDrag),
    canResize: bind(permissions.canResize),
    tabState: bind(permissions.tabState),
    allowedStatuses: (all, opts) => statuses.allowedStatuses(all, { ...opts, software: ctx.software, today: ctx.today }),
    statusDefaults: () => statuses.statusDefaults(ctx.software),
    slotLengthOptions: bind(slots.slotLengthOptions),
    computeEndTime: bind(slots.computeEndTime),
    appointmentsPerSlotLimit: () => slots.appointmentsPerSlotLimit(ctx),
    evaluateConflicts: bind(conflicts.evaluateConflicts),
    appointmentForm: () => forms.appointmentFormConfig(ctx),
    closureForm: () => forms.closureFormConfig(ctx),
    availabilityForm: () => forms.availabilityFormConfig(ctx),
    validateAppointment: bind(forms.validateAppointment),
    validateClosure: bind(forms.validateClosure),
    validateAvailability: bind(forms.validateAvailability),
    resolveOperatoryHours: bind(hours.resolveOperatoryHours),
    stateOptions: bind(patient.stateOptions),
  };
}
