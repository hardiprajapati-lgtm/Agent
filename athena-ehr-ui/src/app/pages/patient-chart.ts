import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Chart, Patient } from '../core/nexhealth.models';
import { NexHealthService } from '../core/nexhealth.service';

@Component({
  selector: 'app-patient-chart',
  imports: [RouterLink, FormsModule],
  template: `
    @if (error()) { <p class="msg-bad">{{ error() }}</p> }
    @if (patient(); as p) {
      <div class="card row">
        <div style="flex:1">
          <h2 style="margin:0">{{ p.last_name }}, {{ p.first_name }}</h2>
          <span class="muted">ID {{ p.id }} · DOB {{ p.bio.date_of_birth }} · {{ p.bio.gender }} · {{ p.bio.phone_number || 'no phone' }} · {{ p.email }}</span>
          @if (p.foreign_id) { <span class="tag">EHR {{ p.foreign_id }}</span> } @else { <span class="tag">not synced to EHR</span> }
        </div>
        <a class="btn" routerLink="/schedule" [queryParams]="{ patientid: p.id }">Book appointment</a>
      </div>
    }
    @if (chart(); as c) {
      <div class="grid">
        <div class="card"><h3>Appointments</h3>
          @for (a of c.appointments; track a.id) {
            <div class="row" style="justify-content:space-between;align-items:center;padding:3px 0">
              <span>{{ when(a.start_time) }}
                @if (a.cancelled) { <span class="tag">cancelled</span> } @else if (a.confirmed) { <span class="tag">confirmed</span> }</span>
              @if (!a.cancelled) {
                <span>
                  @if (!a.confirmed) { <button class="ghost" type="button" (click)="confirm(a.id)">Confirm</button> }
                  <button class="ghost" type="button" (click)="cancel(a.id)">Cancel</button>
                </span>
              }
            </div>
          } @empty { <span class="muted">None</span> }
        </div>
        <div class="card"><h3>Alerts</h3>
          @for (a of c.alerts; track a.id) {
            <div class="row" style="justify-content:space-between;align-items:center;padding:3px 0">
              <span [class.muted]="a.disabled">{{ a.note }} @if (a.disabled) { <span class="tag">disabled</span> }</span>
              @if (!a.disabled) { <button class="ghost" type="button" (click)="disable(a.id)">Disable</button> }
            </div>
          } @empty { <span class="muted">None</span> }
          <form class="row" style="margin-top:8px" (ngSubmit)="addAlert()">
            <input name="note" [(ngModel)]="note" placeholder="New alert" /><button [disabled]="!note.trim()">Add</button>
          </form>
        </div>
        <div class="card"><h3>Clinical notes</h3>
          @for (n of c.notes; track n.id) { <div>{{ n.date }} <span class="muted">{{ n.note }}</span></div> } @empty { <span class="muted">None</span> }
        </div>
        <div class="card"><h3>Treatment plans</h3>
          @for (t of c.plans; track t.id) { <div>{{ t.name }} <span class="tag">{{ t.status }}</span></div> } @empty { <span class="muted">None</span> }
        </div>
        <div class="card"><h3>Recalls</h3>
          @for (r of c.recalls; track r.id) { <div>{{ r.type }} <span class="muted">due {{ r.due_date }}</span></div> } @empty { <span class="muted">None</span> }
        </div>
        <div class="card"><h3>Documents</h3>
          @for (d of c.documents; track d.id) { <div>{{ d.name }}</div> } @empty { <span class="muted">None</span> }
        </div>
        <div class="card"><h3>Insurance coverages</h3>
          @for (i of c.coverages; track i.id) { <div>{{ i.plan_name }} <span class="tag">{{ i.priority }}</span></div> } @empty { <span class="muted">None</span> }
        </div>
      </div>
    } @else if (!error()) { <p class="muted">Loading…</p> }
  `,
})
export class PatientChart {
  private api = inject(NexHealthService);
  private id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  patient = signal<Patient | null>(null);
  chart = signal<Chart | null>(null);
  error = signal('');
  note = '';
  when = (iso: string) => new Date(iso).toLocaleString();

  constructor() {
    this.api.getPatient(this.id).then(async (p) => { this.patient.set(p); await this.reload(); })
      .catch((e) => this.error.set(e?.message ?? 'Failed to load chart'));
  }
  private async reload() { this.chart.set(await this.api.getChart(this.id)); }
  private async run(op: () => Promise<void>) {
    try { await op(); this.error.set(''); await this.reload(); } catch (e: any) { this.error.set(e?.message ?? 'Update failed'); }
  }
  confirm(apptId: number) { return this.run(() => this.api.confirmAppointment(apptId)); }
  cancel(apptId: number) { return this.run(() => this.api.cancelAppointment(apptId)); }
  disable(alertId: number) { return this.run(() => this.api.disableAlert(this.id, alertId)); }
  addAlert() { const n = this.note.trim(); this.note = ''; return this.run(() => this.api.createAlert(this.id, n)); }
}
