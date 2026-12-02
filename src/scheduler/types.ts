/**
 * Core domain types for the Adit Scheduler.
 *
 * Times are expressed as minutes from midnight on a given ISO date (YYYY-MM-DD)
 * to keep the rules engine free of timezone / Date-library concerns. The UI
 * layer is responsible for converting to and from real timestamps.
 */

import type { PracticeSoftware } from './practice-software';

export type IsoDate = string; // YYYY-MM-DD
export type Minutes = number; // minutes from midnight, 0..1440

export type PracticeType = 'dental' | 'optometry' | 'chiropractic' | 'orthodontic' | 'other';
export type SchedulerView = 'byOperatory' | 'byProvider';

export interface TimeRange {
  date: IsoDate;
  start: Minutes;
  end: Minutes; // exclusive
}

export type EventKind = 'appointment' | 'closure' | 'availability';

export interface BaseEvent extends TimeRange {
  id: string;
  kind: EventKind;
  operatoryIds: string[];
  providerIds: string[];
  /** true when the record was created in the practice software, not in Adit. */
  createdInPracticeSoftware?: boolean;
}

export interface Appointment extends BaseEvent {
  kind: 'appointment';
  patientId: string;
  appointmentTypeIds: string[];
  status: string;
  confirmationStatus?: string;
}

export interface Closure extends BaseEvent {
  kind: 'closure';
  /** A "bookable block": appointments may sit beside / over it. */
  bookable: boolean;
}

export interface Availability extends BaseEvent {
  kind: 'availability';
  name?: string;
  appointmentTypeIds: string[];
  /** SoftDent / DentrixAscend / CurveDental define availabilities by mapped services. */
  mappedServiceIds?: string[];
}

export type SchedulerEvent = Appointment | Closure | Availability;

export interface AppointmentType {
  id: string;
  name: string;
  lengthMinutes: number;
  isNone?: boolean;
}

/** OrthoTrac / Dolphin daily template. */
export interface Standard {
  date: IsoDate;
  /** Dolphin standards can differ by operatory; null = applies to all. */
  operatoryId: string | null;
  start: Minutes;
  end: Minutes;
  slotMinutes: number;
  operatoryIds: string[];
}

export interface WorkingHours {
  /** Keyed by operatory or provider id. */
  ownerId: string;
  ranges: TimeRange[];
}

export interface Provider {
  id: string;
  name: string;
  /** Denticon only shows/adds hours for bookable providers. */
  bookable?: boolean;
}

export interface Operatory {
  id: string;
  name: string;
  code?: string;
  providerIds?: string[];
}

/** Location-level context the rules depend on. */
export interface LocationContext {
  software: PracticeSoftware;
  practiceType: PracticeType;
  view: SchedulerView;
  /** Connector / cloud build reported by the location. */
  connectorVersion: number | null;
  /** Installed-software minimum connector version (defaults to 36). */
  minConnectorVersion?: number;
  /** Practice software disconnected for 24+ business hours. */
  disconnectedOver24BusinessHours: boolean;
  /** Current user has scheduler edit permission. */
  userCanEdit: boolean;
  /** Practice country (ISO-3166 alpha-2) for Add-Patient state filtering. */
  country?: string;
  /** JaneChiro settings. */
  jane?: {
    roomScheduling: boolean;
    bookMultipleAppointments: boolean;
    allowBookingOutsideHours: boolean;
  };
  /** Revolution: online scheduling toggle. */
  onlineSchedulingEnabled?: boolean;
  /** Today's date in the location's timezone. */
  today: IsoDate;
}

export type Severity = 'info' | 'warning' | 'block';

export interface RuleResult {
  code: string;
  severity: Severity;
  message: string;
}
