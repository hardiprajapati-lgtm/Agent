import { AbstractControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';

const digits = (v: unknown) => String(v ?? '').replace(/\D/g, '');
const empty = (c: AbstractControl) => c.value == null || String(c.value).trim() === '';

/** MM/DD/YYYY, a real calendar date, not in the future, not older than 120 years. */
export const dobValidator: ValidatorFn = (c): ValidationErrors | null => {
  if (empty(c)) return null;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(c.value).trim());
  if (!m) return { dobFormat: true };
  const [mm, dd, yyyy] = [+m[1], +m[2], +m[3]];
  const d = new Date(yyyy, mm - 1, dd);
  if (d.getFullYear() !== yyyy || d.getMonth() !== mm - 1 || d.getDate() !== dd) return { dobInvalid: true };
  const now = new Date();
  if (d > now) return { dobFuture: true };
  if (now.getFullYear() - yyyy > 120) return { dobTooOld: true };
  return null;
};

/** 10-digit US phone; formatting characters allowed. */
export const phoneValidator: ValidatorFn = (c) =>
  empty(c) || digits(c.value).length === 10 ? null : { phone: true };

export const zipValidator: ValidatorFn = (c) =>
  empty(c) || /^\d{5}(-\d{4})?$/.test(String(c.value).trim()) ? null : { zip: true };

export const stateValidator: ValidatorFn = (c) =>
  empty(c) || /^[A-Za-z]{2}$/.test(String(c.value).trim()) ? null : { state: true };

export const nameValidator: ValidatorFn = (c) =>
  empty(c) || /^[A-Za-z][A-Za-z .'-]*$/.test(String(c.value).trim()) ? null : { name: true };

export const patientValidators = {
  firstname: [Validators.required, Validators.maxLength(50), nameValidator],
  lastname: [Validators.required, Validators.maxLength(50), nameValidator],
  dob: [Validators.required, dobValidator],
  sex: [Validators.pattern(/^[MFU]$/)],
  departmentid: [Validators.required, Validators.pattern(/^\d+$/)],
  homephone: [phoneValidator],
  mobilephone: [phoneValidator],
  email: [Validators.email],
  zip: [zipValidator],
  state: [stateValidator],
};

export const errorMessages: Record<string, string> = {
  required: 'Required',
  dobFormat: 'Use MM/DD/YYYY',
  dobInvalid: 'Not a real date',
  dobFuture: 'Date of birth is in the future',
  dobTooOld: 'Date of birth is more than 120 years ago',
  phone: 'Enter a 10-digit phone number',
  zip: 'Use 12345 or 12345-6789',
  state: 'Use a 2-letter state code',
  name: 'Letters, spaces, . \' - only',
  email: 'Enter a valid email',
  pattern: 'Invalid value',
  maxlength: 'Too long',
};

export function firstError(c: AbstractControl | null): string | null {
  if (!c || !c.touched || !c.errors) return null;
  return errorMessages[Object.keys(c.errors)[0]] ?? 'Invalid';
}
