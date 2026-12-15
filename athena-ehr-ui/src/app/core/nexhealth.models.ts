// Shapes are ASSUMED from NexHealth Synchronizer v3 conventions: the Postman collection has no
// saved example responses, only request bodies. Verify against a real response.
export interface Bio { date_of_birth?: string; phone_number?: string; gender?: string }
export interface Patient { id: number; first_name: string; last_name: string; email?: string; foreign_id: string | null; bio: Bio }
export interface NewPatient { provider_id: string; first_name: string; last_name: string; email: string; date_of_birth: string; phone_number: string; gender: string }

export interface Provider { id: number; name: string }
export interface Operatory { id: number; name: string }
export interface Slot { pid: number; operatory_id: number; time: string; end_time: string }

export interface Appointment { id: number; patient_id: number; provider_id: number; operatory_id: number; start_time: string; end_time: string; confirmed: boolean; cancelled: boolean }
export interface NewAppointment { patient_id: number; provider_id: number; operatory_id: number; start_time: string; end_time: string }

export interface ClinicalNote { id: number; date: string; note: string }
export interface TreatmentPlan { id: number; name: string; status: string }
export interface Recall { id: number; type: string; due_date: string }
export interface PatientDocument { id: number; name: string }
export interface Coverage { id: number; plan_name: string; priority: string }
export interface Alert { id: number; note: string; disabled: boolean }

export interface Chart {
  appointments: Appointment[]; notes: ClinicalNote[]; plans: TreatmentPlan[]; recalls: Recall[];
  documents: PatientDocument[]; coverages: Coverage[]; alerts: Alert[];
}
