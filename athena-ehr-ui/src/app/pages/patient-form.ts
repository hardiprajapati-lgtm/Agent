import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { NewPatient, Provider } from '../core/nexhealth.models';
import { NexHealthService } from '../core/nexhealth.service';
import { firstError, patientValidators as v } from '../core/patient.validators';

type Key = keyof NewPatient;
const FIELDS: [Key, string][] = [
  ['first_name', 'First name *'], ['last_name', 'Last name *'], ['email', 'Email *'],
  ['date_of_birth', 'Date of birth * (YYYY-MM-DD)'], ['phone_number', 'Phone'],
];

@Component({
  selector: 'app-patient-form',
  imports: [ReactiveFormsModule],
  template: `
    <form class="card" [formGroup]="form" (ngSubmit)="save()">
      <h3>New patient</h3>
      <p class="muted">The collection notes that POST /patients works only in NexHealth's demo sandbox. For eClinicalWorks a patient is normally created by booking an appointment.</p>
      <div class="grid">
        <label>Provider *
          <select formControlName="provider_id">
            <option value="">Select…</option>
            @for (p of providers(); track p.id) { <option [value]="p.id">{{ p.name }}</option> }
          </select>
          <span class="err">{{ err('provider_id') }}</span>
        </label>
        @for (f of fields; track f[0]) {
          <label>{{ f[1] }}
            <input [formControlName]="f[0]" [class.invalid]="err(f[0])" />
            <span class="err">{{ err(f[0]) }}</span>
          </label>
        }
        <label>Gender
          <select formControlName="gender"><option value="">—</option><option>Female</option><option>Male</option><option>Other</option></select>
        </label>
      </div>
      <button [disabled]="saving()">Create patient</button>
      @if (message()) { <span class="msg-bad"> {{ message() }}</span> }
    </form>
  `,
})
export class PatientForm {
  private api = inject(NexHealthService);
  private router = inject(Router);
  fields = FIELDS;
  providers = signal<Provider[]>([]);
  form = inject(FormBuilder).nonNullable.group({
    provider_id: ['', v.provider_id], first_name: ['', v.first_name], last_name: ['', v.last_name], email: ['', v.email],
    date_of_birth: ['', v.date_of_birth], phone_number: ['', v.phone_number], gender: ['', v.gender],
  });
  saving = signal(false);
  message = signal('');
  err = (n: Key) => firstError(this.form.controls[n]);

  constructor() { this.api.listProviders().then((p) => this.providers.set(p)); }

  async save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) { this.message.set('Fix the highlighted fields.'); return; }
    this.saving.set(true); this.message.set('');
    try {
      const p = await this.api.createPatient(this.form.getRawValue());
      this.router.navigate(['/patients', p.id]);
    } catch (e: any) { this.message.set(e?.message ?? 'Create failed'); }
    finally { this.saving.set(false); }
  }
}
