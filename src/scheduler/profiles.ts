/**
 * Capability profile for every supported practice software.
 *
 * One declarative record per software replaces the scattered
 * `if (application_name === '...')` checks of the legacy scheduler.
 * Everything here maps 1:1 to the guide (sections 2-4 and 6). Adding a new
 * software = adding one profile.
 */

import { GROUPS, type PracticeSoftware } from './practice-software';

export type DragRule = 'yes' | 'no' | 'intoMatchingAvailability' | 'appointmentsOnly';
export type ResizeRule = 'yes' | 'no' | 'ifTypeAllowedInAvailability';
export type RemovalMode = 'cancelOrDelete' | 'cancelOnly' | 'deleteOnly';
export type EndTimeRule = 'manual' | 'fromAppointmentType';
export type OverlapRule = 'silent' | 'warn' | 'warnIfRoomScheduling' | 'ruleBased';
export type ClosureBookingRule = 'ifBookable' | 'never';

export interface SoftwareProfile {
  id: PracticeSoftware;
  displayName: string;
  cloud: boolean;

  // Grid interactions
  drag: DragRule;
  resize: ResizeRule;
  /** Can a NEW closure be created from Adit. */
  canCreateClosure: boolean;
  /** Availability + Closure tabs disabled entirely (managed in the EHR). */
  availabilityAndClosureTabsDisabled: boolean;
  removal: RemovalMode;
  editDeleteIcons: boolean;
  newerFeatures: boolean;

  // Versions
  /** Cloud min build for Edit/Delete. null = installed rule (connector > location min). */
  minCloudBuild: number | null;
  skipVersionCheck: boolean;

  // Slots
  /** Cloud: smallest slot; allowed lengths are multiples of this. */
  smallestSlotMinutes: number | null;
  extraSlotOptions: number[];
  /** Max appointments per slot (null = control hidden, 1 per slot). */
  maxAppointmentsPerSlot: number | null;
  coloursFromAdit: boolean;

  // Conflicts
  overlap: OverlapRule;
  overlapMessage: string | null;
  bookOverClosure: ClosureBookingRule;

  // Forms
  confirmationStatus: boolean;
  endTime: EndTimeRule;
  mappedServices: boolean;
  noneTypeOnAvailability: boolean;
  /** CrystalPM never offers None at all. */
  noneTypeOffered: boolean;
  appointmentRequiresOperatoryAndProvider: boolean;
  availabilityRequiresProvider: boolean;
  availabilitySingleAppointmentType: boolean;
  availabilitySingleOperatory: boolean;
  closureSingleProvider: boolean;
  closureSingleOperatory: boolean;
  closureHideDate: boolean;
  closureHideMultiProvider: boolean;
  /** ChiroTouch: closure needs operatory OR provider. */
  closureNeedsOperatoryOrProvider: boolean;
  hideProductionSection: boolean;
  hideTxCodes: boolean;
  showOperatoryCode: boolean;
  /** Availabilities created in the EHR cannot be edited / deleted from Adit. */
  externalAvailabilitiesReadOnly: boolean;
  /** Availabilities cannot be edited (but may be deleted) - OrthoTrac. */
  availabilitiesDeleteOnly: boolean;
  /** Existing closures read-only (OpenDental Cloud, JaneChiro). */
  closuresReadOnly: boolean;
  /** Close the availability window with an animation (slow EHR APIs). */
  animatedAvailabilityClose: boolean;
  /** Uses standards (daily templates) for hours, chairs and slot length. */
  usesStandards: boolean;
  /** OrthoTrac blocks booking outside the standard; Dolphin allows it. */
  blockOutsideStandard: boolean;
  /** Availabilities may not overlap each other. */
  availabilitiesMayNotOverlap: boolean;
}

const BASE: Omit<SoftwareProfile, 'id' | 'displayName'> = {
  cloud: false,
  drag: 'yes',
  resize: 'yes',
  canCreateClosure: true,
  availabilityAndClosureTabsDisabled: false,
  removal: 'deleteOnly',
  editDeleteIcons: true,
  newerFeatures: true,
  minCloudBuild: null,
  skipVersionCheck: false,
  smallestSlotMinutes: null,
  extraSlotOptions: [],
  maxAppointmentsPerSlot: null,
  coloursFromAdit: false,
  overlap: 'silent',
  overlapMessage: null,
  bookOverClosure: 'ifBookable', // TODO(confirm): guide says "allowed or not per software" without listing all
  confirmationStatus: false,
  endTime: 'manual',
  mappedServices: false,
  noneTypeOnAvailability: false,
  noneTypeOffered: true,
  appointmentRequiresOperatoryAndProvider: false,
  availabilityRequiresProvider: true,
  availabilitySingleAppointmentType: false,
  availabilitySingleOperatory: false,
  closureSingleProvider: false,
  closureSingleOperatory: false,
  closureHideDate: false,
  closureHideMultiProvider: false,
  closureNeedsOperatoryOrProvider: false,
  hideProductionSection: false,
  hideTxCodes: false,
  showOperatoryCode: false,
  externalAvailabilitiesReadOnly: false,
  availabilitiesDeleteOnly: false,
  closuresReadOnly: false,
  animatedAvailabilityClose: false,
  usesStandards: false,
  blockOutsideStandard: false,
  availabilitiesMayNotOverlap: false,
};

const MSG_ON_TOP_GENERIC = 'This appointment is being created on top of an already existing appointment.';
const MSG_ON_TOP_DENTICON = 'It seems this appointment is being created on top of an existing appointment.';

type Overrides = Partial<SoftwareProfile> & { displayName: string };

const OVERRIDES: Record<PracticeSoftware, Overrides> = {
  OpenDental: { displayName: 'Open Dental', removal: 'cancelOrDelete', availabilityRequiresProvider: false },
  OpenDentalCloud: {
    displayName: 'OpenDental Cloud',
    removal: 'cancelOrDelete',
    availabilityRequiresProvider: false,
    canCreateClosure: false,
    availabilityAndClosureTabsDisabled: true,
    closuresReadOnly: true,
    externalAvailabilitiesReadOnly: true,
  },
  OfficeMate: { displayName: 'OfficeMate', maxAppointmentsPerSlot: 20 },
  Eyefinity: {
    displayName: 'Eyefinity',
    removal: 'cancelOrDelete',
    smallestSlotMinutes: 15,
    extraSlotOptions: [20],
    minCloudBuild: 24,
    maxAppointmentsPerSlot: 20,
  },
  Revolution: {
    displayName: 'Revolution',
    removal: 'cancelOrDelete',
    smallestSlotMinutes: 5,
    minCloudBuild: 50,
    maxAppointmentsPerSlot: 20,
    animatedAvailabilityClose: true,
  },
  CrystalPM: {
    displayName: 'CrystalPM',
    removal: 'cancelOrDelete',
    maxAppointmentsPerSlot: 12,
    noneTypeOffered: false,
    availabilitySingleAppointmentType: true,
    animatedAvailabilityClose: true,
  },
  PracticeWeb: { displayName: 'PracticeWeb', removal: 'cancelOrDelete' },
  PracticeWork: { displayName: 'PracticeWork', removal: 'cancelOrDelete' },
  EasyDental: { displayName: 'Easy Dental', drag: 'no', resize: 'no', canCreateClosure: false },
  Eaglesoft: { displayName: 'Eaglesoft', drag: 'no', resize: 'no', canCreateClosure: false },
  SoftDent: { displayName: 'SoftDent' },
  Dentrix: { displayName: 'Dentrix', showOperatoryCode: true },
  DentrixH: { displayName: 'Dentrix(H)', showOperatoryCode: true },
  DentrixAscend: { displayName: 'DentrixAscend', removal: 'cancelOrDelete', smallestSlotMinutes: 10, minCloudBuild: 28 },
  CurveDental: { displayName: 'CurveDental', removal: 'cancelOrDelete', smallestSlotMinutes: 5, minCloudBuild: 22 },
  ClearDent: { displayName: 'ClearDent', closureSingleProvider: true },
  AbelDent: {
    displayName: 'AbelDent',
    overlap: 'warn',
    overlapMessage: MSG_ON_TOP_DENTICON,
    appointmentRequiresOperatoryAndProvider: true,
  },
  Tracker: { displayName: 'Tracker', appointmentRequiresOperatoryAndProvider: true, closureSingleProvider: true },
  Denticon: {
    displayName: 'Denticon',
    drag: 'no',
    resize: 'no',
    removal: 'cancelOnly',
    smallestSlotMinutes: 15,
    skipVersionCheck: true,
    overlap: 'warn',
    overlapMessage: MSG_ON_TOP_DENTICON,
    endTime: 'fromAppointmentType',
    closureSingleOperatory: true,
    closureSingleProvider: true,
    closureHideDate: true,
    externalAvailabilitiesReadOnly: true,
  },
  Cloud9: {
    displayName: 'Cloud9',
    drag: 'intoMatchingAvailability',
    resize: 'ifTypeAllowedInAvailability',
    canCreateClosure: false,
    availabilityAndClosureTabsDisabled: true,
    removal: 'cancelOnly',
    smallestSlotMinutes: 5,
    skipVersionCheck: true,
    externalAvailabilitiesReadOnly: true,
  },
  JaneChiro: {
    displayName: 'JaneChiro',
    drag: 'appointmentsOnly',
    resize: 'no',
    canCreateClosure: false,
    closuresReadOnly: true,
    minCloudBuild: 4,
    overlap: 'warnIfRoomScheduling',
    overlapMessage: MSG_ON_TOP_GENERIC,
    endTime: 'fromAppointmentType',
    availabilitySingleOperatory: true,
  },
  ChiroTouch: {
    displayName: 'ChiroTouch',
    drag: 'no',
    resize: 'no',
    canCreateClosure: false,
    removal: 'cancelOrDelete',
    closureNeedsOperatoryOrProvider: true,
  },
  ChiroTouchCloud: {
    displayName: 'ChiroTouchCloud',
    drag: 'no',
    resize: 'no',
    canCreateClosure: false,
    removal: 'cancelOrDelete',
    minCloudBuild: 4,
  },
  OrthoTrac: {
    displayName: 'OrthoTrac',
    drag: 'no',
    resize: 'no',
    removal: 'cancelOrDelete',
    overlap: 'ruleBased',
    overlapMessage: MSG_ON_TOP_GENERIC,
    endTime: 'fromAppointmentType',
    availabilitySingleAppointmentType: true,
    availabilitiesDeleteOnly: true,
    closureSingleProvider: true,
    closureHideDate: true,
    closureHideMultiProvider: true,
    usesStandards: true,
    blockOutsideStandard: true,
    availabilitiesMayNotOverlap: true,
  },
  Dolphin: {
    displayName: 'Dolphin',
    removal: 'cancelOrDelete',
    overlap: 'ruleBased',
    overlapMessage: MSG_ON_TOP_GENERIC,
    bookOverClosure: 'never',
    endTime: 'fromAppointmentType',
    availabilitySingleAppointmentType: true,
    availabilityRequiresProvider: false,
    externalAvailabilitiesReadOnly: true,
    closureHideMultiProvider: true,
    usesStandards: true,
    availabilitiesMayNotOverlap: true,
  },
};

function build(id: PracticeSoftware): SoftwareProfile {
  const o = OVERRIDES[id];
  return {
    ...BASE,
    // group-derived defaults
    cloud: GROUPS.cloud.has(id),
    newerFeatures: !GROUPS.noNewerFeatures.has(id),
    editDeleteIcons: !GROUPS.noEditDeleteIcons.has(id),
    confirmationStatus: GROUPS.confirmationStatus.has(id),
    mappedServices: GROUPS.mappedServices.has(id),
    noneTypeOnAvailability: GROUPS.noneTypeOnAvailability.has(id),
    coloursFromAdit: GROUPS.coloursFromAdit.has(id),
    hideProductionSection: GROUPS.hideProductionSection.has(id),
    hideTxCodes: GROUPS.noTxCodes.has(id),
    ...o,
    id,
  };
}

export const PROFILES: Readonly<Record<PracticeSoftware, SoftwareProfile>> = Object.freeze(
  Object.fromEntries(
    (Object.keys(OVERRIDES) as PracticeSoftware[]).map((id) => [id, Object.freeze(build(id))]),
  ) as Record<PracticeSoftware, SoftwareProfile>,
);

export function getProfile(software: PracticeSoftware): SoftwareProfile {
  return PROFILES[software];
}
