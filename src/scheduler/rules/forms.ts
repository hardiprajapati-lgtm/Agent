/**
 * Field configuration for the Add / Edit window (Appointment, Closure and
 * Availability tabs) and validation before Save is enabled.
 *
 * Single- vs multi-choice fields are the biggest source of software-specific
 * code in the legacy app; this module is now the only place that decides it.
 */

import { getProfile } from '../profiles';
import type { Appointment, Availability, Closure, LocationContext } from '../types';

export type Cardinality = 'single' | 'multi';

export interface FieldConfig {
  visible: boolean;
  required: boolean;
  cardinality: Cardinality;
}

const field = (visible = true, required = false, cardinality: Cardinality = 'multi'): FieldConfig => ({ visible, required, cardinality });

/* ------------------------------------------------------------------ */

export interface AppointmentFormConfig {
  operatory: FieldConfig;
  provider: FieldConfig;
  appointmentType: FieldConfig;
  confirmationStatus: FieldConfig;
  productionSection: boolean;
  txCodesColumn: boolean;
  /** Denticon: provider list hidden until an operatory with providers is chosen. */
  providerDependsOnOperatory: boolean;
}

export function appointmentFormConfig(ctx: LocationContext): AppointmentFormConfig {
  const p = getProfile(ctx.software);
  const both = p.appointmentRequiresOperatoryAndProvider;
  const janeRoom = ctx.software === 'JaneChiro' && !!ctx.jane?.roomScheduling;
  const chiroTouchMultiType = ctx.software === 'ChiroTouch' && (ctx.connectorVersion ?? 0) >= 39;

  return {
    operatory: field(true, both || janeRoom || ctx.software === 'Denticon', 'single'),
    provider: field(true, both, 'single'),
    appointmentType: field(true, p.endTime === 'fromAppointmentType', chiroTouchMultiType ? 'multi' : 'single'),
    confirmationStatus: field(p.confirmationStatus, false, 'single'),
    productionSection: !p.hideProductionSection,
    txCodesColumn: !p.hideTxCodes,
    providerDependsOnOperatory: ctx.software === 'Denticon',
  };
}

/* ------------------------------------------------------------------ */

export interface ClosureFormConfig {
  operatory: FieldConfig;
  provider: FieldConfig;
  date: boolean;
  multiProviderBox: boolean;
}

export function closureFormConfig(ctx: LocationContext): ClosureFormConfig {
  const p = getProfile(ctx.software);
  return {
    operatory: field(ctx.practiceType !== 'optometry', false, p.closureSingleOperatory ? 'single' : 'multi'),
    provider: field(true, false, p.closureSingleProvider ? 'single' : 'multi'),
    date: !p.closureHideDate,
    multiProviderBox: !p.closureHideMultiProvider,
  };
}

/* ------------------------------------------------------------------ */

export interface AvailabilityFormConfig {
  operatory: FieldConfig;
  provider: FieldConfig;
  appointmentType: FieldConfig;
  mappedServices: boolean;
  allowNoneType: boolean;
  /** Operatory pre-filled from the clicked cell (SoftDent, DentrixAscend, CurveDental). */
  operatoryFromClickedCell: boolean;
  /** Jane: show an info icon when 2+ providers are chosen. */
  multiProviderInfoIcon: boolean;
}

export function availabilityFormConfig(ctx: LocationContext): AvailabilityFormConfig {
  const p = getProfile(ctx.software);
  const janeRoom = ctx.software === 'JaneChiro' && !!ctx.jane?.roomScheduling;
  return {
    operatory: field(true, janeRoom || ctx.software === 'Denticon', p.availabilitySingleOperatory ? 'single' : 'multi'),
    provider: field(ctx.software !== 'Dolphin', p.availabilityRequiresProvider && ctx.software !== 'Dolphin', 'multi'),
    appointmentType: field(!p.mappedServices, ctx.software === 'Dolphin', p.availabilitySingleAppointmentType ? 'single' : 'multi'),
    mappedServices: p.mappedServices,
    allowNoneType: p.noneTypeOnAvailability,
    operatoryFromClickedCell: p.mappedServices,
    multiProviderInfoIcon: ctx.software === 'JaneChiro',
  };
}

/* ------------------------------------------------------------------ */
/* Validation (Save button enabled?)                                    */
/* ------------------------------------------------------------------ */

export interface ValidationError {
  field: string;
  message: string;
}

export function validateAppointment(ctx: LocationContext, a: Partial<Appointment>): ValidationError[] {
  const cfg = appointmentFormConfig(ctx);
  const errs: ValidationError[] = [];
  if (!a.patientId) errs.push({ field: 'patient', message: 'Select a patient.' });
  if (cfg.operatory.required && !a.operatoryIds?.length) errs.push({ field: 'operatory', message: 'Select an operatory.' });
  if (cfg.provider.required && !a.providerIds?.length) errs.push({ field: 'provider', message: 'Select a provider.' });
  if (cfg.appointmentType.required && !a.appointmentTypeIds?.length) errs.push({ field: 'appointmentType', message: 'Select an appointment type.' });
  if (cfg.appointmentType.cardinality === 'single' && (a.appointmentTypeIds?.length ?? 0) > 1) {
    errs.push({ field: 'appointmentType', message: 'Only one appointment type is allowed.' });
  }
  return errs;
}

export function validateClosure(ctx: LocationContext, c: Partial<Closure>): ValidationError[] {
  const p = getProfile(ctx.software);
  const errs: ValidationError[] = [];
  const ops = c.operatoryIds?.length ?? 0;
  const provs = c.providerIds?.length ?? 0;
  if (p.closureNeedsOperatoryOrProvider && !ops && !provs) errs.push({ field: 'operatory', message: 'Select an operatory or a provider.' });
  if (ctx.software === 'Denticon' && (!ops || !provs)) errs.push({ field: 'provider', message: 'Select a valid operatory and provider.' });
  if (p.closureSingleProvider && provs > 1 && ctx.software !== 'Denticon') errs.push({ field: 'provider', message: 'Only one provider is allowed.' });
  return errs;
}

export function validateAvailability(ctx: LocationContext, a: Partial<Availability>): ValidationError[] {
  const cfg = availabilityFormConfig(ctx);
  const errs: ValidationError[] = [];
  if (cfg.operatory.required && !a.operatoryIds?.length) errs.push({ field: 'operatory', message: 'Select a valid operatory.' });
  if (cfg.provider.required && !a.providerIds?.length) errs.push({ field: 'provider', message: 'Select a provider.' });
  if (cfg.operatory.cardinality === 'single' && (a.operatoryIds?.length ?? 0) > 1) errs.push({ field: 'operatory', message: 'Only one operatory is allowed.' });
  if (cfg.mappedServices) {
    if (!a.mappedServiceIds?.length) errs.push({ field: 'mappedServices', message: 'Select at least one mapped service.' });
  } else {
    if (cfg.appointmentType.required && !a.appointmentTypeIds?.length) errs.push({ field: 'appointmentType', message: 'Select an appointment type.' });
    if (cfg.appointmentType.cardinality === 'single' && (a.appointmentTypeIds?.length ?? 0) > 1) {
      errs.push({ field: 'appointmentType', message: 'Only one appointment type is allowed.' });
    }
  }
  return errs;
}

/**
 * Denticon: several providers on a closure -> one closure per
 * (operatory, provider) pair, each conflict-checked separately.
 */
export function expandClosureForSave(ctx: LocationContext, c: Closure): Closure[] {
  if (ctx.software !== 'Denticon' || c.providerIds.length <= 1) return [c];
  return c.operatoryIds.flatMap((op) =>
    c.providerIds.map((pr, i) => ({ ...c, id: `${c.id}-${op}-${i}`, operatoryIds: [op], providerIds: [pr] })),
  );
}

/** Operatory label: Dentrix shows the code, e.g. "Op 1 (OP1)". */
export function operatoryLabel(ctx: LocationContext, op: { name: string; code?: string }): string {
  return getProfile(ctx.software).showOperatoryCode && op.code ? `${op.name} (${op.code})` : op.name;
}

/** Ortho / Dolphin: Dolphin does not send a slot duration on save. */
export function includeSlotDurationOnSave(ctx: LocationContext): boolean {
  return ctx.software !== 'Dolphin';
}
