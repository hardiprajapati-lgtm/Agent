import { Component, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NewPatient } from '../core/athena.models';
import { AthenaService } from '../core/athena.service';
import { SettingsService } from '../core/settings.service';
import { firstError, patientValidators as v } from '../core/patient.validators';

const FIELDS = [
  ['firstname', 'First name *'], ['lastname', 'Last name *'], ['dob', 'DOB * (MM/DD/YYYY)'], ['sex', 'Sex (M/F/U)'],
  ['departmentid', 'Department ID *'], ['mobilephone', 'Mobile phone'], ['homephone', 'Home phone'], ['email', 'Email'],
  ['address1', 'Address'], ['city', 'City'], ['state', 'State (2 letters)'], ['zip', 'ZIP'],
] as const;

@Component({
  selector: 'app-patient-form',
  imports: [ReactiveFormsModule],
  template: `
    <form class="card" [formGroup]="form" (ngSubmit)="save()">
      <h3>{{ id ? 'Edit patient ' + id : 'New patient' }}</h3>
      <div class="grid">
        @for (f of fields; track f[0]) {
          <label>{{ f[1] }}
            <input [formControlName]="f[0]" [class.invalid]="err(f[0])" />
            <span class="err">{{ err(f[0]) }}</span>
          </label>
        }
      </div>
      <button [disabled]="saving()">{{ id ? 'Save changes' : 'Create patient' }}</button>
      @if (message()) { <span [class]="ok() ? 'msg-ok' : 'msg-bad'"> {{ message() }}</span> }
    </form>
  `,
})
export class PatientForm {
  private api = inject(AthenaService);
  private router = inject(Router);
  private settings = inject(SettingsService);
  fields = FIELDS;
  /** Set by the Update patient tab; otherwise the id comes from the route. */
  patientId = input<string | null>(null);
  private routeId = inject(ActivatedRoute).snapshot.paramMap.get('id');
  get id() { return this.patientId() ?? this.routeId; }
  form = inject(FormBuilder).nonNullable.group({
    firstname: ['', v.firstname], lastname: ['', v.lastname], dob: ['', v.dob], sex: ['', v.sex],
    departmentid: ['', v.departmentid], mobilephone: ['', v.mobilephone], homephone: ['', v.homephone],
    email: ['', v.email], address1: [''], city: [''], state: ['', v.state], zip: ['', v.zip],
  });
  saving = signal(false);
  message = signal('');
  ok = signal(false);
  err = (n: keyof typeof this.form.controls) => firstError(this.form.controls[n]);

  constructor() {
    effect(() => {
      const id = this.patientId() ?? this.routeId;
      this.message.set('');
      if (id) this.api.getPatient(id).then((p) => { this.form.reset(); this.form.patchValue(p as any); }).catch((e) => this.message.set(e.message));
    });
  }

  async save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) { this.ok.set(false); this.message.set('Fix the highlighted fields.'); return; }
    this.saving.set(true); this.message.set('');
    const body = this.form.getRawValue() as NewPatient;
    try {
      if (this.id) { await this.api.updatePatient(this.id, body); this.ok.set(true); this.message.set('Saved.'); }
      else {
        const live = this.settings.liveReady();
        const pid = await this.api.createPatient(body);
        // A patient created in the real sandbox isn't in the sample data, so don't open its sample chart.
        if (live) { this.ok.set(true); this.message.set(`Created in the sandbox. patientid ${pid}`); }
        else this.router.navigate(['/patients', pid]);
      }
    } catch (e: any) { this.ok.set(false); this.message.set(e?.message ?? 'Save failed'); }
    finally { this.saving.set(false); }
  }
}
