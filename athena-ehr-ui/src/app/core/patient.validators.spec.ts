import { describe, expect, it } from 'vitest';
import { FormControl } from '@angular/forms';
import { dobValidator, nameValidator, phoneValidator } from './patient.validators';

const run = (v: any, val: string) => v(new FormControl(val));

describe('patient validators', () => {
  it('dob (YYYY-MM-DD)', () => {
    expect(run(dobValidator, '1990-01-15')).toBeNull();
    expect(run(dobValidator, '01/15/1990')).toEqual({ dobFormat: true });
    expect(run(dobValidator, '1990-02-30')).toEqual({ dobInvalid: true });
    expect(run(dobValidator, '2999-01-01')).toEqual({ dobFuture: true });
    expect(run(dobValidator, '1800-01-01')).toEqual({ dobTooOld: true });
    expect(run(dobValidator, '')).toBeNull();
  });
  it('phone and name', () => {
    expect(run(phoneValidator, '(555) 123-4567')).toBeNull();
    expect(run(phoneValidator, '12345')).toEqual({ phone: true });
    expect(run(nameValidator, "O'Brien-Smith")).toBeNull();
    expect(run(nameValidator, 'R2D2')).toEqual({ name: true });
  });
});
