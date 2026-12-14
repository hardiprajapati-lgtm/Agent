import { describe, expect, it } from 'vitest';
import { FormControl } from '@angular/forms';
import { dobValidator, phoneValidator, zipValidator, stateValidator } from './patient.validators';

const run = (v: any, val: string) => v(new FormControl(val));

describe('patient validators', () => {
  it('dob', () => {
    expect(run(dobValidator, '01/15/1990')).toBeNull();
    expect(run(dobValidator, '1990-01-15')).toEqual({ dobFormat: true });
    expect(run(dobValidator, '02/30/1990')).toEqual({ dobInvalid: true });
    expect(run(dobValidator, '01/01/2999')).toEqual({ dobFuture: true });
    expect(run(dobValidator, '01/01/1800')).toEqual({ dobTooOld: true });
    expect(run(dobValidator, '')).toBeNull();
  });
  it('phone, zip, state', () => {
    expect(run(phoneValidator, '(555) 123-4567')).toBeNull();
    expect(run(phoneValidator, '12345')).toEqual({ phone: true });
    expect(run(zipValidator, '12345-6789')).toBeNull();
    expect(run(zipValidator, '1234')).toEqual({ zip: true });
    expect(run(stateValidator, 'GA')).toBeNull();
    expect(run(stateValidator, 'Georgia')).toEqual({ state: true });
  });
});
