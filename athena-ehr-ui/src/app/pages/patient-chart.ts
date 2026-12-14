import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ChartData, Patient } from '../core/athena.models';
import { AthenaService } from '../core/athena.service';

@Component({
  selector: 'app-patient-chart',
  imports: [RouterLink],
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
        <div class="card"><h3>Problems</h3>
          @for (x of c.problems; track x.problemid) { <div>{{ x.name }} <span class="tag">{{ x.status }}</span> <span class="muted">{{ x.onsetdate }}</span></div> } @empty { <span class="muted">None</span> }
        </div>
        <div class="card"><h3>Allergies</h3>
          @for (x of c.allergies; track x.allergenid) { <div>{{ x.allergenname }} <span class="muted">{{ x.reactions.join(', ') }} {{ x.severity }}</span></div> } @empty { <span class="muted">None</span> }
        </div>
        <div class="card"><h3>Medications</h3>
          @for (x of c.medications; track x.medicationid) { <div>{{ x.name }}<br /><span class="muted">{{ x.sig }}</span></div> } @empty { <span class="muted">None</span> }
        </div>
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

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
    this.api.getPatient(id).then(async (p) => {
      this.patient.set(p);
      this.chart.set(await this.api.getChart(id, p.departmentid ?? ''));
    }).catch((e) => this.error.set(e?.message ?? 'Failed to load chart'));
  }
}
