import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Appointment, Slot } from '../core/athena.models';
import { AthenaService } from '../core/athena.service';
import { firstError } from '../core/patient.validators';

@Component({
  selector: 'app-scheduling',
  imports: [ReactiveFormsModule],
  template: `
    <form class="card row" [formGroup]="form" (ngSubmit)="find()">
      <label>Department ID *<input formControlName="departmentid" [class.invalid]="err('departmentid')" /><span class="err">{{ err('departmentid') }}</span></label>
      <label>Patient ID (to book) <input formControlName="patientid" /></label>
      <button>Find open slots</button>
    </form>
    @if (message()) { <p [class]="ok() ? 'msg-ok' : 'msg-bad'">{{ message() }}</p> }
    @if (slots(); as s) {
      <div class="card"><h3>{{ s.length }} open slot(s)</h3>
        <table>
          <tr><th>Date</th><th>Time</th><th>Min</th><th>Provider</th><th></th></tr>
          @for (x of s; track x.appointmentid) {
            <tr><td>{{ x.date }}</td><td>{{ x.starttime }}</td><td>{{ x.duration }}</td><td>{{ x.providerid }}</td>
              <td><button [disabled]="!form.value.patientid" (click)="book(x)">Book</button></td></tr>
          }
        </table>
        @if (!form.value.patientid) { <p class="muted">Enter a patient ID to enable booking.</p> }
      </div>
    }
    @if (booked(); as b) { <div class="card"><h3>Booked</h3>Appointment {{ b.appointmentid }} · {{ b.date }} {{ b.starttime }} · patient {{ b.patientid }}</div> }
  `,
})
export class Scheduling {
  private api = inject(AthenaService);
  private q = inject(ActivatedRoute).snapshot.queryParamMap;
  form = inject(FormBuilder).nonNullable.group({
    departmentid: [this.q.get('departmentid') ?? '', [Validators.required, Validators.pattern(/^\d+$/)]],
    patientid: [this.q.get('patientid') ?? ''],
  });
  slots = signal<Slot[] | null>(null);
  booked = signal<Appointment | null>(null);
  message = signal('');
  ok = signal(false);
  err = (n: 'departmentid') => firstError(this.form.controls[n]);

  async find() {
    this.form.markAllAsTouched();
    if (this.form.controls.departmentid.invalid) return;
    this.message.set('');
    try { this.slots.set(await this.api.openSlots(this.form.getRawValue().departmentid)); }
    catch (e: any) { this.ok.set(false); this.message.set(e?.message ?? 'Failed to load slots'); }
  }
  async book(s: Slot) {
    try {
      this.booked.set(await this.api.book(s.appointmentid, this.form.getRawValue().patientid, s.appointmenttypeid, s.departmentid));
      this.ok.set(true); this.message.set('Appointment booked.');
      await this.find();
    } catch (e: any) { this.ok.set(false); this.message.set(e?.message ?? 'Booking failed'); }
  }
}
