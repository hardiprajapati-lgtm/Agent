import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ChartData, ChartItem, ChartKind, Patient } from '../core/athena.models';
import { AthenaService } from '../core/athena.service';
import { ChartSection, Field } from './chart-section';

@Component({
  selector: 'app-patient-chart',
  imports: [RouterLink, ChartSection],
  template: `
    @if (error()) { <p class="msg-bad">{{ error() }}</p> }
    @if (patient(); as p) {
      <div class="card row">
        <div style="flex:1">
          <h2 style="margin:0">{{ p.lastname }}, {{ p.firstname }}</h2>
          <span class="muted">ID {{ p.patientid }} · DOB {{ p.dob }} · {{ p.sex }} · {{ p.mobilephone || p.homephone || 'no phone' }}</span>
        </div>
        <a class="btn ghost" [routerLink]="['/patients', p.patientid, 'edit']">Edit</a>
        <a class="btn" routerLink="/schedule" [queryParams]="{ patientid: p.patientid, departmentid: p.departmentid }">Book appointment</a>
      </div>
    }
    @if (chart(); as c) {
      <div class="grid">
        <app-chart-section title="Problems" idKey="problemid" [items]="asItems(c.problems)" [fields]="problemFields" (save)="save('problems', $event)" (remove)="remove('problems', $event)" />
        <app-chart-section title="Allergies" idKey="allergenid" [items]="asItems(c.allergies)" [fields]="allergyFields" (save)="save('allergies', $event)" (remove)="remove('allergies', $event)" />
        <app-chart-section title="Medications" idKey="medicationid" [items]="asItems(c.medications)" [fields]="medFields" (save)="save('medications', $event)" (remove)="remove('medications', $event)" />
        <div class="card"><h3>Vitals</h3>
          @for (x of c.vitals; track x.vitalid) { <div>{{ x.name }}: <strong>{{ x.value }}</strong> {{ x.unit }} <span class="muted">{{ x.readingtaken }}</span></div> } @empty { <span class="muted">None</span> }
        </div>
      </div>
    } @else if (!error()) { <p class="muted">Loading…</p> }
  `,
})
export class PatientChart {
  private api = inject(AthenaService);
  patient = signal<Patient | null>(null);
  chart = signal<ChartData | null>(null);
  error = signal('');
  private id = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
  asItems = (x: unknown) => x as ChartItem[];
  problemFields: Field[] = [
    { key: 'name', label: 'Problem', required: true, max: 120 },
    { key: 'status', label: 'Status', options: ['ACTIVE', 'RESOLVED'] },
    { key: 'onsetdate', label: 'Onset (MM/YYYY)', pattern: /^(0[1-9]|1[0-2])\/(\d{2}\/)?\d{4}$/, patternMsg: 'Use MM/YYYY or MM/DD/YYYY' },
  ];
  allergyFields: Field[] = [
    { key: 'allergenname', label: 'Allergen', required: true, max: 120 },
    { key: 'reactions', label: 'Reactions (comma-separated)', max: 200 },
    { key: 'severity', label: 'Severity', options: ['Mild', 'Moderate', 'Severe'] },
  ];
  medFields: Field[] = [
    { key: 'name', label: 'Medication', required: true, max: 120 },
    { key: 'sig', label: 'Directions', max: 200 },
    { key: 'status', label: 'Status', options: ['ACTIVE', 'STOPPED'] },
  ];

  async save(kind: ChartKind, item: ChartItem) { await this.change(() => this.api.saveChartItem(kind, this.id, item)); }
  async remove(kind: ChartKind, id: string) { await this.change(() => this.api.removeChartItem(kind, this.id, id)); }
  private async change(op: () => Promise<void>) {
    try { await op(); this.error.set(''); this.chart.set(await this.api.getChart(this.id, this.patient()?.departmentid ?? '')); }
    catch (e: any) { this.error.set(e?.message ?? 'Update failed'); }
  }

  constructor() {
    const id = this.id;
    this.api.getPatient(id).then(async (p) => {
      this.patient.set(p);
      this.chart.set(await this.api.getChart(id, p.departmentid ?? ''));
    }).catch((e) => this.error.set(e?.message ?? 'Failed to load chart'));
  }
}
