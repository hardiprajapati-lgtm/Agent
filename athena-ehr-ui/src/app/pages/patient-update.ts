import { Component, inject, signal } from '@angular/core';
import { AthenaService } from '../core/athena.service';
import { PatientForm } from './patient-form';
import { PatientSearch } from './patient-search';

@Component({
  selector: 'app-patient-update',
  imports: [PatientSearch, PatientForm],
  template: `
    <h2 style="margin-top:0">Update patient</h2>
    <p class="muted">Search for an existing patient, select one, then edit the same fields as New patient.</p>
    <app-patient-search [pick]="true" (picked)="select($event)" />
    @if (selected(); as id) {
      <div class="card">
        <h3>Default lab · GET /chart/{{ id }}/labs/default</h3>
        @if (labError()) { <span class="msg-bad">{{ labError() }}</span> }
        @else if (lab(); as l) { @for (k of keys(l); track k) { <div><span class="muted">{{ k }}:</span> {{ l[k] }}</div> } }
        @else { <span class="muted">Loading…</span> }
      </div>
      <app-patient-form [patientId]="id" />
    }
  `,
})
export class PatientUpdate {
  private api = inject(AthenaService);
  selected = signal<string | null>(null);
  lab = signal<Record<string, string> | null>(null);
  labError = signal('');
  keys = (o: Record<string, string>) => Object.keys(o);

  async select(id: string) {
    this.selected.set(id); this.lab.set(null); this.labError.set('');
    try {
      const p = await this.api.getPatient(id);
      const lab = await this.api.getDefaultLab(id, p.departmentid ?? '');
      if (this.selected() === id) this.lab.set(lab);
    } catch (e: any) { if (this.selected() === id) this.labError.set(e?.message ?? 'Could not load default lab'); }
  }
}
