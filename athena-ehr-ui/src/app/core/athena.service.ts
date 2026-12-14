import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';
import { athenaConfig } from './athena.config';
import { Appointment, ChartData, ChartItem, ChartKind, NewPatient, Patient, Slot } from './athena.models';
import { MockAthena } from './athena.mock';
import { SettingsService } from './settings.service';

@Injectable({ providedIn: 'root' })
export class AthenaService {
  private http = inject(HttpClient);
  private settings = inject(SettingsService);
  private mock = new MockAthena();
  private live = athenaConfig.mode === 'live';
  private base = `${athenaConfig.proxyBase}/v1/${athenaConfig.practiceid}`;
  readonly mode = athenaConfig.mode;

  private form(body: Record<string, unknown>) {
    const p = new HttpParams({ fromObject: Object.fromEntries(Object.entries(body).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])) });
    return p.toString();
  }
  private headers = { 'Content-Type': 'application/x-www-form-urlencoded' };

  async searchPatients(q: { firstname?: string; lastname?: string; dob?: string }): Promise<Patient[]> {
    if (!this.live) return this.mock.searchPatients(q);
    const params = new HttpParams({ fromObject: Object.fromEntries(Object.entries(q).filter(([, v]) => v)) as Record<string, string> });
    return firstValueFrom(this.http.get<{ patients: Patient[] }>(`${this.base}/patients`, { params }).pipe(map((r) => r.patients ?? [])));
  }
  async getPatient(id: string): Promise<Patient> {
    if (!this.live) return this.mock.getPatient(id);
    // Athena returns an array with one record.
    return firstValueFrom(this.http.get<Patient[]>(`${this.base}/patients/${id}`).pipe(map((r) => r[0])));
  }
  /** Sample mode: adds to in-memory data. Live mode: POST {baseUrl}/v1/{practiceid}/patients with the pasted bearer token. */
  async createPatient(p: NewPatient): Promise<string> {
    if (!this.settings.liveReady()) return this.mock.createPatient(p);
    const body: Record<string, unknown> = { ...p };
    for (const k of ['homephone', 'mobilephone']) if (body[k]) body[k] = String(body[k]).replace(/\D/g, '');
    const url = `${this.settings.baseUrl()}/v1/${this.settings.practiceid()}/patients`;
    try {
      const r = await firstValueFrom(this.http.post<{ patientid: string }[] | { patientid: string }>(url, this.form(body), {
        headers: { ...this.headers, Authorization: `Bearer ${this.settings.token().trim()}` },
      }));
      return String((Array.isArray(r) ? r[0] : r).patientid);
    } catch (e: any) {
      if (e?.status === 0) throw new Error('Request blocked: the sandbox did not answer this browser (CORS or network).');
      if (e?.status === 401) throw new Error('401: the token is missing, wrong or expired. Get a new one in Postman (step 01).');
      throw new Error(e?.error?.detailedmessage ?? e?.error?.error ?? e?.message ?? 'Create failed');
    }
  }
  async updatePatient(id: string, p: Partial<NewPatient>): Promise<void> {
    if (!this.live) return this.mock.updatePatient(id, p);
    await firstValueFrom(this.http.put(`${this.base}/patients/${id}`, this.form({ ...p }), { headers: this.headers }));
  }
  async getChart(patientid: string, departmentid: string): Promise<ChartData> {
    if (!this.live) return this.mock.getChart(patientid);
    const params = new HttpParams().set('departmentid', departmentid);
    const get = <T>(r: string) => firstValueFrom(this.http.get<T>(`${this.base}/chart/${patientid}/${r}`, { params }));
    const [pr, al, me, vi] = await Promise.all([get<any>('problems'), get<any>('allergies'), get<any>('medications'), get<any>('vitals')]);
    // Medications come nested (array of arrays) in athena; vitals as readings. Flattening here is an assumption to verify.
    return { problems: pr.problems ?? [], allergies: al.allergies ?? [], medications: (me.medications ?? []).flat(), vitals: vi.vitals ?? [] };
  }
  async saveChartItem(kind: ChartKind, _patientid: string, item: ChartItem): Promise<void> {
    if (this.live) throw new Error('Editing the chart is available in sample-data mode only');
    return this.mock.saveChartItem(kind, item);
  }
  async removeChartItem(kind: ChartKind, _patientid: string, id: string): Promise<void> {
    if (this.live) throw new Error('Editing the chart is available in sample-data mode only');
    return this.mock.removeChartItem(kind, id);
  }
  /** GET /chart/{patientid}/labs/default?departmentid=. Response shape is assumed: shown as key/value pairs. */
  async getDefaultLab(patientid: string, departmentid: string): Promise<Record<string, string>> {
    if (!this.live) return this.mock.getDefaultLab(patientid);
    const params = new HttpParams().set('departmentid', departmentid);
    return firstValueFrom(this.http.get<Record<string, string>>(`${this.base}/chart/${patientid}/labs/default`, { params }));
  }
  async openSlots(departmentid: string, startdate?: string, enddate?: string): Promise<Slot[]> {
    if (!this.live) return this.mock.openSlots();
    let params = new HttpParams().set('departmentid', JSON.stringify([departmentid])).set('limit', '50');
    if (startdate) params = params.set('startdate', startdate);
    if (enddate) params = params.set('enddate', enddate);
    return firstValueFrom(this.http.get<{ appointments: Slot[] }>(`${this.base}/appointments/open`, { params }).pipe(map((r) => r.appointments ?? [])));
  }
  async book(appointmentid: string, patientid: string, appointmenttypeid: string, departmentid: string): Promise<Appointment> {
    if (!this.live) return this.mock.book(appointmentid, patientid);
    await firstValueFrom(this.http.put(`${this.base}/appointments/${appointmentid}`, this.form({ patientid, appointmenttypeid, departmentid }), { headers: this.headers }));
    return firstValueFrom(this.http.get<Appointment[]>(`${this.base}/appointments/${appointmentid}`).pipe(map((r) => r[0])));
  }
}
