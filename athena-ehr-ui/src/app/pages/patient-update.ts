import { Component, signal } from '@angular/core';
import { PatientForm } from './patient-form';
import { PatientSearch } from './patient-search';

@Component({
  selector: 'app-patient-update',
  imports: [PatientSearch, PatientForm],
  template: `
    <h2 style="margin-top:0">Update patient</h2>
    <p class="muted">Search for an existing patient, select one, then edit the same fields as New patient.</p>
    <app-patient-search [pick]="true" (picked)="selected.set($event)" />
    @if (selected(); as id) { <app-patient-form [patientId]="id" /> }
  `,
})
export class PatientUpdate {
  selected = signal<string | null>(null);
}
