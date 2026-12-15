import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Appointment, Provider, Slot } from '../core/nexhealth.models';
import { NexHealthService } from '../core/nexhealth.service';
import { firstError } from '../core/patient.validators';

@Component({
  selector: 'app-scheduling',
  imports: [ReactiveFormsModule],
  template: `
    <form class="card row" [formGroup]="form" (ngSubmit)="find()">
      <label>Provider *
        <select formControlName="providerId"><option value="">Select…</option>@for (p of providers(); track p.id) { <option [value]="p.id">{{ p.name }}</option> }</select>
        <span class="err">{{ err('providerId') }}</span>
      </label>
      <label>Start date *<input type="date" formControlName="startDate" /><span class="err">{{ err('startDate') }}</span></label>
      <label>Slot length<select formControlName="slotLength"><option value="15">15 min</option><option value="30">30 min</option><option value="60">60 min</option></select></label>
      <label>Patient ID (to book)<input formControlName="patientId" /></label>
      <button>Find open slots (7 days)</button>
    </form>
    @if (message()) { <p [class]="ok() ? 'msg-ok' : 'msg-bad'">{{ message() }}</p> }
    @if (slots(); as s) {
      <div class="card"><h3>{{ s.length }} open slot(s)</h3>
        <table>
          <tr><th>Start</th><th>End</th><th></th></tr>
          @for (x of s; track x.time) {
            <tr><td>{{ when(x.time) }}</td><td>{{ when(x.end_time) }}</td>
              <td><button type="button" [disabled]="!form.value.patientId" (click)="book(x)">Book</button></td></tr>
          }
        </table>
        @if (!form.value.patientId) { <p class="muted">Enter a patient ID to enable booking.</p> }
      </div>
    }
    @if (booked(); as b) { <div class="card"><h3>Booked</h3>Appointment {{ b.id }} · {{ when(b.start_time) }} · patient {{ b.patient_id }}</div> }
  `,
})
export class Scheduling {
  private api = inject(NexHealthService);
  private q = inject(ActivatedRoute).snapshot.queryParamMap;
  providers = signal<Provider[]>([]);
  form = inject(FormBuilder).nonNullable.group({
    providerId: ['', Validators.required],
    startDate: [new Date().toISOString().slice(0, 10), Validators.required],
    slotLength: ['30'],
    patientId: [this.q.get('patientid') ?? '', Validators.pattern(/^\d*$/)],
  });
  slots = signal<Slot[] | null>(null);
  booked = signal<Appointment | null>(null);
  message = signal('');
  ok = signal(false);
  err = (n: 'providerId' | 'startDate') => firstError(this.form.controls[n]);
  when = (iso: string) => new Date(iso).toLocaleString();

  constructor() { this.api.listProviders().then((p) => this.providers.set(p)); }

  async find() {
    this.form.markAllAsTouched();
    const v = this.form.getRawValue();
    if (this.form.controls.providerId.invalid || this.form.controls.startDate.invalid) return;
    this.message.set('');
    try { this.slots.set(await this.api.availableSlots(v.startDate, 7, +v.providerId, +v.slotLength)); }
    catch (e: any) { this.ok.set(false); this.message.set(e?.message ?? 'Failed to load slots'); }
  }
  async book(s: Slot) {
    const v = this.form.getRawValue();
    try {
      this.booked.set(await this.api.createAppointment({ patient_id: +v.patientId, provider_id: s.pid, operatory_id: s.operatory_id, start_time: s.time, end_time: s.end_time }));
      await this.find();
      this.ok.set(true); this.message.set('Appointment booked.');
    } catch (e: any) { this.ok.set(false); this.message.set(e?.message ?? 'Booking failed'); }
  }
}
