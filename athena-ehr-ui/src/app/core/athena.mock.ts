import { Appointment, ChartData, ChartItem, ChartKind, NewPatient, Patient, Slot } from './athena.models';

/** Synthetic data only. */
export class MockAthena {
  private patients: Patient[] = [
    { patientid: '1001', firstname: 'Sandy', lastname: 'Sandboxtest', dob: '04/12/1985', sex: 'F', departmentid: '1', mobilephone: '5551230001', email: 'sandy@example.test', city: 'Atlanta', state: 'GA', zip: '30301' },
    { patientid: '1002', firstname: 'Sam', lastname: 'Sandboxtest', dob: '11/02/1972', sex: 'M', departmentid: '1', homephone: '5551230002', city: 'Austin', state: 'TX', zip: '73301' },
  ];
  private slots: Slot[] = Array.from({ length: 8 }, (_, i) => ({
    appointmentid: String(9000 + i), date: `12/${String(15 + Math.floor(i / 4)).padStart(2, '0')}/2026`,
    starttime: ['09:00', '09:30', '10:00', '10:30'][i % 4], duration: 30, providerid: '21', departmentid: '1', appointmenttypeid: '82',
  }));
  private next = 1003;
  private d = <T>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 150));

  searchPatients(q: { firstname?: string; lastname?: string; dob?: string }) {
    const has = (a?: string, b?: string) => !b || (a ?? '').toLowerCase().startsWith(b.toLowerCase());
    return this.d(this.patients.filter((p) => has(p.firstname, q.firstname) && has(p.lastname, q.lastname) && (!q.dob || p.dob === q.dob)));
  }
  async getPatient(id: string) {
    const p = this.patients.find((x) => x.patientid === id);
    if (!p) throw new Error('Patient not found');
    return this.d(p);
  }
  async createPatient(p: NewPatient) { const patientid = String(this.next++); this.patients.push({ ...p, patientid }); return this.d(patientid); }
  async updatePatient(id: string, p: Partial<NewPatient>) { Object.assign(this.patients.find((x) => x.patientid === id)!, p); await this.d(0); }
  private chart: ChartData = {
      problems: [{ problemid: 'p1', name: 'Essential hypertension', status: 'ACTIVE', onsetdate: '03/2019' }, { problemid: 'p2', name: 'Type 2 diabetes mellitus', status: 'ACTIVE', onsetdate: '08/2021' }],
      allergies: [{ allergenid: 'a1', allergenname: 'Penicillin', reactions: 'Hives', severity: 'Moderate' }],
      medications: [{ medicationid: 'm1', name: 'Metformin 500 mg tablet', sig: '1 tab by mouth twice daily', status: 'ACTIVE' }, { medicationid: 'm2', name: 'Lisinopril 10 mg tablet', sig: '1 tab by mouth daily', status: 'ACTIVE' }],
      vitals: [{ vitalid: 'v1', name: 'Blood pressure', value: '128/82', unit: 'mmHg', readingtaken: '12/01/2026' }, { vitalid: 'v2', name: 'Pulse', value: '72', unit: 'bpm', readingtaken: '12/01/2026' }, { vitalid: 'v3', name: 'Weight', value: '176', unit: 'lb', readingtaken: '12/01/2026' }],
  };
  getChart(_id: string): Promise<ChartData> { return this.d(this.chart); }
  private static idKey: Record<ChartKind, string> = { problems: 'problemid', allergies: 'allergenid', medications: 'medicationid' };
  /** Adds the item, or replaces the one with the same id. Sample data is shared by all patients. */
  async saveChartItem(kind: ChartKind, item: ChartItem) {
    const key = MockAthena.idKey[kind];
    const list = this.chart[kind] as unknown as ChartItem[];
    const i = item[key] ? list.findIndex((x) => x[key] === item[key]) : -1;
    if (i >= 0) list[i] = { ...item };
    else list.push({ ...item, [key]: `${kind[0]}${this.next++}` });
    await this.d(0);
  }
  async removeChartItem(kind: ChartKind, id: string) {
    const key = MockAthena.idKey[kind];
    const list = this.chart[kind] as unknown as ChartItem[];
    const i = list.findIndex((x) => x[key] === id);
    if (i >= 0) list.splice(i, 1);
    await this.d(0);
  }
  getDefaultLab(_patientid: string) { return this.d({ clinicalproviderid: '4521', name: 'Sample Reference Laboratory', departmentid: '1' }); }
  openSlots() { return this.d(this.slots); }
  async book(appointmentid: string, patientid: string): Promise<Appointment> {
    const i = this.slots.findIndex((s) => s.appointmentid === appointmentid);
    if (i < 0) throw new Error('Slot no longer available');
    const [s] = this.slots.splice(i, 1);
    return this.d({ ...s, patientid, status: 'f' });
  }
}
