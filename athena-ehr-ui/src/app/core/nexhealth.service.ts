import { Injectable } from '@angular/core';
import { Chart, Appointment, NewAppointment, NewPatient, Operatory, Patient, Provider, Slot } from './nexhealth.models';

/** In-memory stand-in for the NexHealth Synchronizer API (synthetic data, resets on refresh). */
@Injectable({ providedIn: 'root' })
export class NexHealthService {
  private nextId = 5000;
  private delay = <T>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 150));

  private providers: Provider[] = [{ id: 21, name: 'Dr. Alice Rivera' }, { id: 22, name: 'Dr. Ben Okafor' }];
  private operatories: Operatory[] = [{ id: 31, name: 'Room 1' }, { id: 32, name: 'Room 2' }];
  private patients: Patient[] = [
    { id: 1001, first_name: 'Sandy', last_name: 'Sandboxtest', email: 'sandy@example.test', foreign_id: 'EHR-77', bio: { date_of_birth: '1985-04-12', phone_number: '5551230001', gender: 'Female' } },
    { id: 1002, first_name: 'Sam', last_name: 'Sandboxtest', email: 'sam@example.test', foreign_id: null, bio: { date_of_birth: '1972-11-02', phone_number: '5551230002', gender: 'Male' } },
  ];
  private appointments: Appointment[] = [
    { id: 4001, patient_id: 1001, provider_id: 21, operatory_id: 31, start_time: '2026-12-18T15:00:00Z', end_time: '2026-12-18T15:30:00Z', confirmed: false, cancelled: false },
  ];
  private alerts = new Map<number, Chart['alerts']>([[1001, [{ id: 1, note: 'Prefers morning appointments', disabled: false }]]]);

  listProviders() { return this.delay(this.providers); }
  listOperatories() { return this.delay(this.operatories); }

  searchPatients(name: string) {
    const q = name.trim().toLowerCase();
    const hit = (p: Patient) => !q || `${p.first_name} ${p.last_name}`.toLowerCase().includes(q);
    return this.delay([...this.patients].reverse().filter(hit)); // newest first, like sort=-id
  }
  async getPatient(id: number) {
    const p = this.patients.find((x) => x.id === id);
    if (!p) throw new Error('Patient not found');
    return this.delay(p);
  }
  async createPatient(n: NewPatient) {
    const p: Patient = {
      id: this.nextId++, first_name: n.first_name, last_name: n.last_name, email: n.email || undefined, foreign_id: null,
      bio: { date_of_birth: n.date_of_birth, phone_number: n.phone_number.replace(/\D/g, '') || undefined, gender: n.gender || undefined },
    };
    this.patients.push(p);
    return this.delay(p);
  }

  async getChart(patientId: number): Promise<Chart> {
    await this.getPatient(patientId);
    return this.delay({
      appointments: this.appointments.filter((a) => a.patient_id === patientId),
      notes: patientId === 1001 ? [{ id: 1, date: '2026-11-20', note: 'Routine visit. No concerns.' }] : [],
      plans: patientId === 1001 ? [{ id: 1, name: 'Annual wellness plan', status: 'Proposed' }] : [],
      recalls: patientId === 1001 ? [{ id: 1, type: '6-month recall', due_date: '2027-05-20' }] : [],
      documents: patientId === 1001 ? [{ id: 1, name: 'Intake form.pdf' }] : [],
      coverages: patientId === 1001 ? [{ id: 1, plan_name: 'Sample Health PPO', priority: 'Primary' }] : [],
      alerts: this.alerts.get(patientId) ?? [],
    });
  }

  /** Alerts exist only for patients synced to the EHR (foreign_id set), as in the collection. */
  async createAlert(patientId: number, note: string) {
    const p = await this.getPatient(patientId);
    if (!p.foreign_id) throw new Error('This patient is not synced to the EHR, so alerts are rejected.');
    const list = this.alerts.get(patientId) ?? [];
    list.push({ id: this.nextId++, note, disabled: false });
    this.alerts.set(patientId, list);
    await this.delay(0);
  }
  /** A disabled alert cannot be re-enabled. */
  async disableAlert(patientId: number, alertId: number) {
    const a = this.alerts.get(patientId)?.find((x) => x.id === alertId);
    if (a) a.disabled = true;
    await this.delay(0);
  }

  async availableSlots(startDate: string, days: number, providerId: number, slotLength: number): Promise<Slot[]> {
    const out: Slot[] = [];
    const start = new Date(`${startDate}T00:00:00Z`);
    for (let d = 0; d < days; d++) {
      const day = new Date(start.getTime() + d * 864e5);
      if ([0, 6].includes(day.getUTCDay())) continue;
      for (let h = 9; h < 12; h++) for (let m = 0; m < 60; m += slotLength) {
        const t = new Date(day); t.setUTCHours(h, m, 0, 0);
        const iso = t.toISOString().replace('.000', '');
        const end = new Date(t.getTime() + slotLength * 6e4).toISOString().replace('.000', '');
        const taken = this.appointments.some((a) => !a.cancelled && a.provider_id === providerId && a.start_time === iso);
        if (!taken) out.push({ pid: providerId, operatory_id: this.operatories[0].id, time: iso, end_time: end });
      }
    }
    return this.delay(out);
  }
  async createAppointment(a: NewAppointment) {
    if (this.appointments.some((x) => !x.cancelled && x.provider_id === a.provider_id && x.start_time === a.start_time)) throw new Error('That slot was just taken.');
    await this.getPatient(a.patient_id);
    const appt: Appointment = { id: this.nextId++, ...a, confirmed: false, cancelled: false };
    this.appointments.push(appt);
    return this.delay(appt);
  }
  /** Note: against the real demo sandbox, confirm returns 400 unless the appointment is synced to the PMS. */
  async confirmAppointment(id: number) { const a = this.appointments.find((x) => x.id === id); if (a) a.confirmed = true; await this.delay(0); }
  async cancelAppointment(id: number) { const a = this.appointments.find((x) => x.id === id); if (a) a.cancelled = true; await this.delay(0); }
}
