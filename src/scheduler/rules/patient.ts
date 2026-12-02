/**
 * Add Patient window (section 5). Required fields come from the practice
 * software; only the State field has software-specific handling.
 */

import { GROUPS } from '../practice-software';
import type { LocationContext } from '../types';

export interface StateOption {
  code: string;
  name: string;
  /** ISO-3166 alpha-2; may be missing in EHR data. */
  country?: string | null;
}

export interface PatientFieldSpec {
  key: string;
  label: string;
  required: boolean;
  type: 'text' | 'date' | 'phone' | 'email' | 'select';
}

/**
 * Returns the state options to show.
 * - Revolution: Revolution's own list, loaded BEFORE the form renders (caller
 *   must await `loadRevolutionStates` first) so the dropdown is never empty.
 * - DentrixAscend / CurveDental / Denticon / Tracker: worldwide list filtered
 *   to the practice's country; entries without a country are kept.
 * - Everyone else: the list as sent.
 */
export function stateOptions(ctx: LocationContext, options: StateOption[]): StateOption[] {
  if (GROUPS.stateListFilteredByCountry.has(ctx.software) && ctx.country) {
    const c = ctx.country.toUpperCase();
    return options.filter((o) => !o.country || o.country.toUpperCase() === c);
  }
  return options;
}

export function stateFieldIsDropdown(ctx: LocationContext): boolean {
  return ctx.software === 'Revolution' || GROUPS.stateListFilteredByCountry.has(ctx.software);
}

/** Builds the form from the EHR's required-field list. */
export function buildPatientForm(fromEhr: PatientFieldSpec[], ctx: LocationContext): PatientFieldSpec[] {
  return fromEhr.map((f) => (f.key === 'state' && stateFieldIsDropdown(ctx) ? { ...f, type: 'select' } : f));
}
