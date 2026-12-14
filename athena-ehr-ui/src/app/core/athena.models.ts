// Shapes are ASSUMED from athenahealth's public API conventions: the Postman
// collection has no saved example responses. Verify against a live sandbox call.
export interface Patient {
  patientid: string;
  firstname: string;
  lastname: string;
  dob: string; // MM/DD/YYYY
  sex?: string;
  departmentid?: string;
  homephone?: string;
  mobilephone?: string;
  email?: string;
  address1?: string;
  city?: string;
  state?: string;
  zip?: string;
}
export type NewPatient = Omit<Patient, 'patientid'>;

export interface Problem { problemid: string; name: string; status: string; onsetdate?: string }
export interface Allergy { allergenid: string; allergenname: string; reactions: string /* comma-separated */; severity?: string }
export interface Medication { medicationid: string; name: string; sig?: string; status: string }
export interface Vital { vitalid: string; name: string; value: string; unit: string; readingtaken: string }
export interface ChartData { problems: Problem[]; allergies: Allergy[]; medications: Medication[]; vitals: Vital[] }

export interface Slot { appointmentid: string; date: string; starttime: string; duration: number; providerid: string; departmentid: string; appointmenttypeid: string }
export interface Appointment extends Slot { patientid: string; status: string }

export type ChartKind = 'problems' | 'allergies' | 'medications';
export type ChartItem = Record<string, string>;
