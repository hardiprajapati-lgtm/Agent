import { Component, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Patient } from '../core/athena.models';
import { AthenaService } from '../core/athena.service';
import { dobValidator, firstError } from '../core/patient.validators';

@Component({
  selector: 'app-patient-search',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <form class="card row" [formGroup]="form" (ngSubmit)="search()">
      <label>First name<input formControlName="firstname" /></label>
      <label>Last name<input formControlName="lastname" /></label>
      <label>DOB (MM/DD/YYYY)
        <input formControlName="dob" [class.invalid]="err('dob')" />
        <span class="err">{{ err('dob') }}</span>
      </label>
      <button [disabled]="loading()">Search</button>
    </form>
    @if (error()) { <p class="msg-bad">{{ error() }}</p> }
    @if (results(); as r) {
      <div class="card">
        <h3>{{ r.length }} patient(s)</h3>
        <table>
          <tr><th>ID</th><th>Name</th><th>DOB</th><th>Sex</th><th>Location</th><th></th></tr>
          @for (p of r; track p.patientid) {
            <tr>
              <td>{{ p.patientid }}</td><td>{{ p.lastname }}, {{ p.firstname }}</td><td>{{ p.dob }}</td>
              <td>{{ p.sex }}</td><td>{{ p.city }} {{ p.state }}</td>
              <td>@if (pick()) { <button type="button" (click)="picked.emit(p.patientid)">Select</button> } @else { <a class="btn" [routerLink]="['/patients', p.patientid]">Open chart</a> }</td>
            </tr>
          } @empty { <tr><td colspan="6" class="muted">No matches</td></tr> }
        </table>
      </div>
    }
  `,
})
export class PatientSearch {
  /** When true, each row shows Select (emits the patient id) instead of linking to the chart. */
  pick = input(false);
  picked = output<string>();
  private api = inject(AthenaService);
  form = inject(FormBuilder).nonNullable.group({ firstname: [''], lastname: [''], dob: ['', dobValidator] });
  results = signal<Patient[] | null>(null);
  loading = signal(false);
  error = signal('');
  err = (n: 'dob') => firstError(this.form.controls[n]);

  async search() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.loading.set(true); this.error.set('');
    try { this.results.set(await this.api.searchPatients(this.form.getRawValue())); }
    catch (e: any) { this.error.set(e?.message ?? 'Search failed'); }
    finally { this.loading.set(false); }
  }
}
