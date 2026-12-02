/**
 * Practice software (EHR / PMS) catalogue and name resolution.
 *
 * Source: "How the Scheduler Changes by Practice Software" guide, sections 1, 6
 * and the technical appendix.
 */

export const PRACTICE_SOFTWARE = [
  'OpenDental',
  'OpenDentalCloud',
  'OfficeMate',
  'Eyefinity',
  'Revolution',
  'CrystalPM',
  'PracticeWeb',
  'PracticeWork',
  'EasyDental',
  'Eaglesoft',
  'SoftDent',
  'Dentrix',
  'DentrixH',
  'DentrixAscend',
  'CurveDental',
  'ClearDent',
  'AbelDent',
  'Tracker',
  'Denticon',
  'Cloud9',
  'JaneChiro',
  'ChiroTouch',
  'ChiroTouchCloud',
  'OrthoTrac',
  'Dolphin',
] as const;

export type PracticeSoftware = (typeof PRACTICE_SOFTWARE)[number];

/**
 * Normalises a raw software name: lower-case, spaces / punctuation removed.
 * "Open Dental", "OpenDental", "EagleSoft", "Dentrix(H)" and "Chirotouch" all
 * collapse to a single canonical key. This fixes the legacy spelling
 * inconsistencies listed in the appendix (Eaglesoft/EagleSoft,
 * ChiroTouch/Chirotouch, PracticeWeb/Practiceweb) in one place.
 */
export function normaliseSoftwareName(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const LOOKUP: Record<string, PracticeSoftware> = Object.fromEntries(
  PRACTICE_SOFTWARE.map((s) => [normaliseSoftwareName(s), s]),
);
// Extra aliases seen in the wild.
LOOKUP['dentrixh'] = 'DentrixH';
LOOKUP['opendentalcloud'] = 'OpenDentalCloud';
LOOKUP['jane'] = 'JaneChiro';
LOOKUP['janeapp'] = 'JaneChiro';

export function parsePracticeSoftware(raw: string | null | undefined): PracticeSoftware | null {
  if (!raw) return null;
  return LOOKUP[normaliseSoftwareName(raw)] ?? null;
}

/**
 * Resolves the software for a location. Cloud software reports its own
 * official name (getCloudEhrVersion); when present it wins over the name from
 * the location's "is EHR connected" API.
 */
export function resolvePracticeSoftware(
  locationEhrName: string | null | undefined,
  cloudEhrName?: string | null,
): PracticeSoftware | null {
  return parsePracticeSoftware(cloudEhrName) ?? parsePracticeSoftware(locationEhrName);
}

/* ------------------------------------------------------------------ */
/* Software groups (section 6)                                         */
/* ------------------------------------------------------------------ */

const set = (...s: PracticeSoftware[]) => new Set<PracticeSoftware>(s);

export const GROUPS = {
  cloud: set('DentrixAscend', 'CurveDental', 'Revolution', 'Eyefinity', 'Denticon', 'Cloud9', 'JaneChiro', 'ChiroTouchCloud'),
  noNewerFeatures: set('Eaglesoft', 'SoftDent', 'EasyDental', 'OrthoTrac', 'Dolphin', 'Cloud9'),
  noEditDeleteIcons: set('Eaglesoft', 'SoftDent', 'EasyDental'),
  orthodontic: set('OrthoTrac', 'Dolphin'),
  multiApptPerSlot: set('Revolution', 'CrystalPM', 'OfficeMate', 'Eyefinity'),
  confirmationStatus: set('OpenDental', 'OpenDentalCloud', 'OfficeMate', 'CrystalPM', 'PracticeWeb', 'Eyefinity', 'Revolution'),
  mappedServices: set('SoftDent', 'DentrixAscend', 'CurveDental'),
  noneTypeOnAvailability: set('SoftDent', 'AbelDent', 'DentrixAscend', 'CurveDental'),
  noTxCodes: set('ChiroTouchCloud', 'JaneChiro'),
  coloursFromAdit: set('DentrixAscend', 'CurveDental', 'Revolution', 'Eyefinity', 'Denticon', 'Cloud9', 'JaneChiro', 'ChiroTouchCloud', 'AbelDent', 'Eaglesoft'),
  hideProductionSection: set('OfficeMate', 'Eyefinity', 'Revolution', 'PracticeWork', 'EasyDental', 'SoftDent', 'ChiroTouch', 'ChiroTouchCloud'),
  stateListFilteredByCountry: set('DentrixAscend', 'CurveDental', 'Denticon', 'Tracker'),
} as const;

export const isCloud = (s: PracticeSoftware) => GROUPS.cloud.has(s);
export const isOrthodontic = (s: PracticeSoftware) => GROUPS.orthodontic.has(s);
