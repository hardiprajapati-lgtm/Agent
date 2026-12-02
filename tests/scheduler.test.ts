import { describe, expect, it } from 'vitest';
import {
  createScheduler,
  getProfile,
  resolvePracticeSoftware,
  type Appointment,
  type Availability,
  type Closure,
  type LocationContext,
  type PracticeSoftware,
} from '../src/scheduler';

const ctx = (software: PracticeSoftware, extra: Partial<LocationContext> = {}): LocationContext => ({
  software,
  practiceType: 'dental',
  view: 'byOperatory',
  connectorVersion: 999,
  disconnectedOver24BusinessHours: false,
  userCanEdit: true,
  today: '2026-12-02',
  ...extra,
});

const appt = (o: Partial<Appointment> = {}): Appointment => ({
  id: 'a1', kind: 'appointment', date: '2026-12-02', start: 600, end: 630,
  operatoryIds: ['op1'], providerIds: ['p1'], patientId: 'pt1', appointmentTypeIds: ['t1'], status: 'Scheduled', ...o,
});
const closure = (o: Partial<Closure> = {}): Closure => ({
  id: 'c1', kind: 'closure', date: '2026-12-02', start: 600, end: 660, operatoryIds: ['op1'], providerIds: [], bookable: false, ...o,
});
const avail = (o: Partial<Availability> = {}): Availability => ({
  id: 'v1', kind: 'availability', date: '2026-12-02', start: 540, end: 720, operatoryIds: ['op1'], providerIds: ['p1'], appointmentTypeIds: ['t1'], ...o,
});

/* Section 2 quick reference table, row by row. */
const TABLE: [PracticeSoftware, drag: string, resize: string, newClosure: boolean, removal: string, confirmation: boolean, perSlot: number | null][] = [
  ['OpenDental', 'yes', 'yes', true, 'cancelOrDelete', true, null],
  ['OpenDentalCloud', 'yes', 'yes', false, 'cancelOrDelete', true, null],
  ['OfficeMate', 'yes', 'yes', true, 'deleteOnly', true, 20],
  ['Eyefinity', 'yes', 'yes', true, 'cancelOrDelete', true, 20],
  ['Revolution', 'yes', 'yes', true, 'cancelOrDelete', true, 20],
  ['CrystalPM', 'yes', 'yes', true, 'cancelOrDelete', true, 12],
  ['PracticeWeb', 'yes', 'yes', true, 'cancelOrDelete', true, null],
  ['PracticeWork', 'yes', 'yes', true, 'cancelOrDelete', false, null],
  ['EasyDental', 'no', 'no', false, 'deleteOnly', false, null],
  ['Eaglesoft', 'no', 'no', false, 'deleteOnly', false, null],
  ['SoftDent', 'yes', 'yes', true, 'deleteOnly', false, null],
  ['Dentrix', 'yes', 'yes', true, 'deleteOnly', false, null],
  ['DentrixH', 'yes', 'yes', true, 'deleteOnly', false, null],
  ['DentrixAscend', 'yes', 'yes', true, 'cancelOrDelete', false, null],
  ['CurveDental', 'yes', 'yes', true, 'cancelOrDelete', false, null],
  ['ClearDent', 'yes', 'yes', true, 'deleteOnly', false, null],
  ['AbelDent', 'yes', 'yes', true, 'deleteOnly', false, null],
  ['Tracker', 'yes', 'yes', true, 'deleteOnly', false, null],
  ['Denticon', 'no', 'no', true, 'cancelOnly', false, null],
  ['Cloud9', 'intoMatchingAvailability', 'ifTypeAllowedInAvailability', false, 'cancelOnly', false, null],
  ['JaneChiro', 'appointmentsOnly', 'no', false, 'deleteOnly', false, null],
  ['ChiroTouch', 'no', 'no', false, 'cancelOrDelete', false, null],
  ['ChiroTouchCloud', 'no', 'no', false, 'cancelOrDelete', false, null],
  ['OrthoTrac', 'no', 'no', true, 'cancelOrDelete', false, null],
  ['Dolphin', 'yes', 'yes', true, 'cancelOrDelete', false, null],
];

describe('profiles match the quick reference table', () => {
  it.each(TABLE)('%s', (sw, drag, resize, newClosure, removal, confirmation, perSlot) => {
    const p = getProfile(sw);
    expect(p.drag).toBe(drag);
    expect(p.resize).toBe(resize);
    expect(p.canCreateClosure).toBe(newClosure);
    expect(p.removal).toBe(removal);
    expect(p.confirmationStatus).toBe(confirmation);
    expect(p.maxAppointmentsPerSlot).toBe(perSlot);
  });
});

describe('software resolution', () => {
  it('ignores case, spaces and punctuation', () => {
    expect(resolvePracticeSoftware('Open Dental')).toBe('OpenDental');
    expect(resolvePracticeSoftware('EagleSoft')).toBe('Eaglesoft');
    expect(resolvePracticeSoftware('Chirotouch')).toBe('ChiroTouch');
    expect(resolvePracticeSoftware('Dentrix(H)')).toBe('DentrixH');
  });
  it('prefers the cloud-reported name', () => {
    expect(resolvePracticeSoftware('Dentrix', 'Dentrix Ascend')).toBe('DentrixAscend');
  });
});

describe('version check', () => {
  it('installed: connector must be newer than location minimum (default 36)', () => {
    expect(createScheduler(ctx('Dentrix', { connectorVersion: 36 })).passesVersionCheck()).toBe(false);
    expect(createScheduler(ctx('Dentrix', { connectorVersion: 37 })).passesVersionCheck()).toBe(true);
    expect(createScheduler(ctx('Dentrix', { connectorVersion: 37, minConnectorVersion: 40 })).passesVersionCheck()).toBe(false);
  });
  it('cloud: minimum build', () => {
    expect(createScheduler(ctx('Revolution', { connectorVersion: 49 })).passesVersionCheck()).toBe(false);
    expect(createScheduler(ctx('Revolution', { connectorVersion: 50 })).passesVersionCheck()).toBe(true);
  });
  it('Cloud9 and Denticon skip it', () => {
    expect(createScheduler(ctx('Cloud9', { connectorVersion: null })).passesVersionCheck()).toBe(true);
    expect(createScheduler(ctx('Denticon', { connectorVersion: 1 })).passesVersionCheck()).toBe(true);
  });
  it('Eaglesoft has no edit/delete icons at all', () => {
    expect(createScheduler(ctx('Eaglesoft')).editDeleteState(appt()).showIcons).toBe(false);
  });
});

describe('removal dialog', () => {
  it('Denticon is cancel only', () => {
    const d = createScheduler(ctx('Denticon')).removalDialog();
    expect(d).toMatchObject({ title: 'Confirm Cancel?', message: 'Would you like to cancel this appointment?', confirmLabel: 'Cancel' });
  });
  it('Dentrix skips straight to delete', () => {
    expect(createScheduler(ctx('Dentrix')).removalDialog().mode).toBe('confirmDelete');
  });
});

describe('conflicts', () => {
  it('appointment on appointment is silent by default', () => {
    const r = createScheduler(ctx('OpenDental')).evaluateConflicts({ candidate: appt({ id: 'new' }), existing: [appt()], mode: 'create' });
    expect(r).toEqual([]);
  });
  it('Denticon warns with its wording', () => {
    const r = createScheduler(ctx('Denticon')).evaluateConflicts({ candidate: appt({ id: 'new' }), existing: [appt()], mode: 'create' });
    expect(r[0]?.message).toBe('It seems this appointment is being created on top of an existing appointment.');
  });
  it('Jane warns only with room scheduling', () => {
    const jane = (room: boolean) =>
      createScheduler(ctx('JaneChiro', { jane: { roomScheduling: room, bookMultipleAppointments: false, allowBookingOutsideHours: true } }))
        .evaluateConflicts({ candidate: appt({ id: 'new' }), existing: [appt()], mode: 'create' });
    expect(jane(false)).toEqual([]);
    expect(jane(true)[0]?.code).toBe('APPOINTMENT_OVERLAP');
  });
  it('CrystalPM caps at 12 per slot', () => {
    const existing = Array.from({ length: 12 }, (_, i) => appt({ id: `a${i}` }));
    const r = createScheduler(ctx('CrystalPM')).evaluateConflicts({ candidate: appt({ id: 'new' }), existing, mode: 'create' });
    expect(r.some((x) => x.code === 'SLOT_CAPACITY' && x.severity === 'block')).toBe(true);
  });
  it('bookable closure allows booking except Dolphin', () => {
    const run = (sw: PracticeSoftware) =>
      createScheduler(ctx(sw)).evaluateConflicts({ candidate: appt(), existing: [closure({ bookable: true })], mode: 'create', standards: [{ date: '2026-12-02', operatoryId: null, start: 0, end: 1440, slotMinutes: 15, operatoryIds: ['op1'] }] });
    expect(run('Eyefinity')).toEqual([]);
    expect(run('Dolphin')[0]?.code).toBe('APPOINTMENT_OVER_CLOSURE');
  });
  it('Cloud9 requires a matching availability', () => {
    const s = createScheduler(ctx('Cloud9'));
    expect(s.evaluateConflicts({ candidate: appt(), existing: [], mode: 'create' })[0]?.code).toBe('CLOUD9_AVAILABILITY_REQUIRED');
    expect(s.evaluateConflicts({ candidate: appt(), existing: [avail()], mode: 'create' })).toEqual([]);
    expect(s.evaluateConflicts({ candidate: appt({ appointmentTypeIds: ['t9'] }), existing: [avail()], mode: 'move' })[0]?.message).toContain('t1');
  });
  it('OrthoTrac blocks without / outside standard; Dolphin only without', () => {
    const std = [{ date: '2026-12-02', operatoryId: null, start: 480, end: 540, slotMinutes: 15, operatoryIds: ['op1'] }];
    expect(createScheduler(ctx('OrthoTrac')).evaluateConflicts({ candidate: appt(), existing: [], mode: 'create' })[0]?.code).toBe('NO_STANDARD');
    expect(createScheduler(ctx('OrthoTrac')).evaluateConflicts({ candidate: appt(), existing: [], mode: 'create', standards: std })[0]?.code).toBe('OUTSIDE_STANDARD');
    expect(createScheduler(ctx('Dolphin')).evaluateConflicts({ candidate: appt(), existing: [], mode: 'create', standards: std })).toEqual([]);
    expect(createScheduler(ctx('Dolphin')).evaluateConflicts({ candidate: appt(), existing: [], mode: 'create' })[0]?.message).toBe('No standard available on the selected date.');
  });
  it('closure on availability: Cloud9 lists types', () => {
    const r = createScheduler(ctx('Cloud9')).evaluateConflicts({ candidate: closure(), existing: [avail()], mode: 'create' });
    expect(r[0]?.message).toContain('t1');
  });
});

describe('statuses', () => {
  const ALL = ['Scheduled', 'Confirmed', 'Cancelled', 'Broken', 'No Show', 'Available', 'In Reception', 'No Confirmation', 'Delete', 'Cut', 'Walk-in', 'Cancelled by office without copy'];
  it('Denticon removes day-of statuses when not today', () => {
    const s = createScheduler(ctx('Denticon'));
    const future = s.allowedStatuses(ALL, { isNew: false, usage: 'form', appointmentDate: '2026-12-10' });
    expect(future).not.toContain('Available');
    expect(future).not.toContain('Cancelled');
    expect(s.allowedStatuses(ALL, { isNew: false, usage: 'form', appointmentDate: '2026-12-02' })).toContain('Available');
  });
  it('CurveDental: new only No Confirmation', () => {
    expect(createScheduler(ctx('CurveDental')).allowedStatuses(ALL, { isNew: true, usage: 'form' })).toEqual(['No Confirmation']);
  });
  it('Cloud9 existing: Confirmed or current', () => {
    expect(createScheduler(ctx('Cloud9')).allowedStatuses(ALL, { isNew: false, usage: 'form', currentStatus: 'Broken' })).toEqual(['Confirmed', 'Broken']);
  });
  it('OrthoTrac existing: only one cancel-type status, no walk-in', () => {
    const r = createScheduler(ctx('OrthoTrac')).allowedStatuses(ALL, { isNew: false, usage: 'form' });
    expect(r).not.toContain('Walk-in');
    expect(r).not.toContain('Cancelled');
    expect(r).toContain('Cancelled by office without copy');
  });
});

describe('slots and end time', () => {
  it('cloud slot multiples (Eyefinity keeps 20)', () => {
    expect(createScheduler(ctx('Eyefinity')).slotLengthOptions()).toEqual([15, 20, 30, 45, 60]);
    expect(createScheduler(ctx('DentrixAscend')).slotLengthOptions()).toEqual([10, 20, 30, 40, 50, 60]);
  });
  it('ortho slot from standard, default 60', () => {
    expect(createScheduler(ctx('OrthoTrac')).slotLengthOptions(null)).toEqual([60]);
  });
  it('Jane end time from type, capped at midnight, needs a type', () => {
    const s = createScheduler(ctx('JaneChiro'));
    expect(s.computeEndTime({ start: 600, selectedTypes: [], slotMinutes: 15, isNew: true })).toMatchObject({ end: null, hint: 'Select an Appointment Type to calculate the length.' });
    expect(s.computeEndTime({ start: 1410, selectedTypes: [{ id: 't', name: 'x', lengthMinutes: 60 }], slotMinutes: 15, isNew: true }).end).toBe(1440);
  });
  it('chiro By Provider gets multi-per-slot; Jane follows its setting', () => {
    expect(createScheduler(ctx('ChiroTouch', { practiceType: 'chiropractic', view: 'byProvider' })).appointmentsPerSlotLimit()).toBe(20);
    expect(createScheduler(ctx('JaneChiro', { practiceType: 'chiropractic', view: 'byProvider', jane: { roomScheduling: false, bookMultipleAppointments: false, allowBookingOutsideHours: false } })).appointmentsPerSlotLimit()).toBeNull();
  });
});

describe('tabs', () => {
  it('OpenDental Cloud disables availability + closure', () => {
    const t = createScheduler(ctx('OpenDentalCloud')).tabState({ target: 'emptyCell', existing: false });
    expect(t.enabled).toEqual({ appointment: true, closure: false, availability: false });
  });
  it('Cloud9 enables availability tab only when clicking an availability', () => {
    expect(createScheduler(ctx('Cloud9')).tabState({ target: 'availability', existing: true }).enabled.availability).toBe(true);
    expect(createScheduler(ctx('Cloud9')).tabState({ target: 'emptyCell', existing: false }).enabled.availability).toBe(false);
  });
  it('disconnected EHR disables appointment tab on availability click, except Denticon', () => {
    expect(createScheduler(ctx('Dentrix', { disconnectedOver24BusinessHours: true })).tabState({ target: 'availability', existing: true }).enabled.appointment).toBe(false);
    expect(createScheduler(ctx('Denticon', { disconnectedOver24BusinessHours: true })).tabState({ target: 'availability', existing: true }).enabled.appointment).toBe(true);
  });
  it('Jane outside hours: availability-only or blocked', () => {
    const jane = (allow: boolean) => createScheduler(ctx('JaneChiro', { jane: { roomScheduling: false, bookMultipleAppointments: false, allowBookingOutsideHours: allow } }))
      .tabState({ target: 'emptyCell', existing: false, outsideShiftHours: true });
    expect(jane(true)).toMatchObject({ initialTab: 'availability', enabled: { appointment: false, availability: true } });
    expect(jane(false).blockedMessage).toBeDefined();
  });
});

describe('forms', () => {
  it('AbelDent / Tracker need operatory and provider', () => {
    const errs = createScheduler(ctx('Tracker')).validateAppointment({ patientId: 'p', operatoryIds: ['op1'], providerIds: [] });
    expect(errs.map((e) => e.field)).toContain('provider');
  });
  it('mapped services replace appointment types', () => {
    const f = createScheduler(ctx('SoftDent')).availabilityForm();
    expect(f).toMatchObject({ mappedServices: true, allowNoneType: true, operatoryFromClickedCell: true });
    expect(f.appointmentType.visible).toBe(false);
  });
  it('optometry hides closure operatory', () => {
    expect(createScheduler(ctx('OfficeMate', { practiceType: 'optometry' })).closureForm().operatory.visible).toBe(false);
  });
  it('ChiroTouch multi appointment types from build 39', () => {
    expect(createScheduler(ctx('ChiroTouch', { connectorVersion: 38 })).appointmentForm().appointmentType.cardinality).toBe('single');
    expect(createScheduler(ctx('ChiroTouch', { connectorVersion: 39 })).appointmentForm().appointmentType.cardinality).toBe('multi');
  });
});

describe('add patient', () => {
  it('filters state list by country but keeps entries without one', () => {
    const opts = [{ code: 'CA', name: 'California', country: 'US' }, { code: 'ON', name: 'Ontario', country: 'CA' }, { code: 'XX', name: 'Unknown' }];
    expect(createScheduler(ctx('Tracker', { country: 'US' })).stateOptions(opts).map((o) => o.code)).toEqual(['CA', 'XX']);
    expect(createScheduler(ctx('OpenDental', { country: 'US' })).stateOptions(opts)).toHaveLength(3);
  });
});

describe('working hours', () => {
  it('DentrixAscend operatory without hours inherits provider hours', () => {
    const h = createScheduler(ctx('DentrixAscend')).resolveOperatoryHours({
      date: '2026-12-02',
      operatories: [{ id: 'op1', name: 'Op 1', providerIds: ['p1'] }],
      providers: [{ id: 'p1', name: 'Dr A' }],
      operatoryHours: [],
      providerHours: [{ ownerId: 'p1', ranges: [{ date: '2026-12-02', start: 480, end: 1020 }] }],
      availabilities: [],
      hoursMode: 'operatory',
    });
    expect(h.get('op1')).toEqual([{ date: '2026-12-02', start: 480, end: 1020 }]);
  });
  it('Denticon only counts bookable providers', () => {
    const h = createScheduler(ctx('Denticon')).resolveOperatoryHours({
      date: '2026-12-02',
      operatories: [{ id: 'op1', name: 'Op 1', providerIds: ['p1'] }],
      providers: [{ id: 'p1', name: 'Dr A', bookable: false }],
      operatoryHours: [],
      providerHours: [{ ownerId: 'p1', ranges: [{ date: '2026-12-02', start: 480, end: 1020 }] }],
      availabilities: [],
      hoursMode: 'provider',
    });
    expect(h.get('op1')).toEqual([]);
  });
});
