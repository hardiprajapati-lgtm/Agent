/**
 * Dentrix Ascend Sync knowledge, condensed from the "Ascend Technical Documentation"
 * (restructured Nov 14, 2026). Section numbers refer to that document.
 */

export const BUCKETS = {
  extension: 'Extension-related: Chrome extension not installed, logged out, disabled or disconnected on a workstation (§5.1, §12.1)',
  backup_delay: 'Backup-sync delay: change not yet picked up by backup sync, which is not real time (§5.2, §9.2)',
  security_changes: 'Dentrix Ascend security changes: anti-automation detection of Adit references, source IPs, request volume, bot-detection (§6.1)',
  pa_delay: 'Practice Analytics delay: PA is backup-only, twice daily (Puppeteer) or 4h/daily (Extension) (§10)',
  auth_environment: 'Authentication / environment: MFA phone numbers missing, or practice moved between liveX subdomains (§6.2, §9.2)',
  notes_prerequisites: 'Patient notes: PA tables / stored procedures missing, so notes cannot sync (§8.4)',
  unknown: 'Not enough information, or not covered by the documentation',
} as const;

export type Bucket = keyof typeof BUCKETS;
export const BUCKET_IDS = Object.keys(BUCKETS) as Bucket[];

/** §12.1 recommended troubleshooting flow, in order. */
export const TROUBLESHOOTING_FLOW = [
  'Check the extension (installed, logged in, connected to the right location, not disabled)',
  'Check the affected workstation (is the extension on that workstation? Chrome open? EHR session valid? network up?)',
  'Check backup sync (has the next 15-minute / 4-hour cycle run yet?)',
  'Check Puppeteer/VM status (MFA outgoing phone numbers configured? fallback to Extension on VM?)',
  'Check Dentrix Ascend security/environment changes (anti-automation blocks, liveX subdomain migration)',
  'Validate the specific module/data type (appointment, blockout, patient, notes, recall, PA, master data)',
] as const;

/** §13 team info. */
export const CONTACTS = {
  devPoc: ['Sagar Monapara', 'Yashdeep Dabhi'],
  qaPoc: ['Priya Tatapareddy'],
  devLead: ['Yash Chanda'],
  qaLead: ['Hardi Prajapati'],
} as const;

/** Reference facts the model may cite. Kept verbatim-faithful to the document. */
export const REFERENCE = `
SYNC MODEL
- Real-time sync: Adit Chrome Extension, per workstation, appointments instant to 5 seconds (§5.1, §9.1). Partial by design: 10 workstations with the extension on 5 means only those 5 sync in real time.
- Disconnection (§5.1): extension logged out; shows Disconnected/No Access; EHR session logged out/expired; Chrome closed; extension disabled; network lost; extension not connected to the selected location; user on a workstation without the extension; temporary API/network failure (picked up by backup sync).
- Backup sync (§9.2): source is Audit Logs. Primary = Puppeteer (RPA) on Adit VMs, EHR->Adit and Adit->EHR every 15 min. Alternative = Chrome Extension on Adit VMs: Adit->EHR every 5 min, EHR->Adit (Tech Bundle) every 4 hours.
- Extension is used for backup when: client has no outgoing phone numbers for MFA codes; client opted out of real-time sync; special client environments.
- Extension backup appointment date range: last 3 days to next 15 days (§11.1). Extension backup EHR->Adit blockout: NA.
- Adit->EHR (§11): Patient Forms, Adit Pay, Patient Notes every 5 min; OS/Scheduler/AIFD appointments 5 min (Extension) / 15 min (VM).
- Master data (provider, operatory, appointment type, insurance): backup sync only. Provider twice daily; operatory 15 min.
PRACTICE ANALYTICS (§10)
- Real-time disabled for PA to avoid Ascend's monitoring; backup only. Puppeteer: 11:45 AM and 11:45 PM client time. Compare against the previous day's EHR data.
- Extension sync: Gross/Net Production every 4 hours; Collections Pending/Received once a day. Reports used: Day sheet, Aged Receivables.
PLATFORM (§6)
- No official Ascend partnership; RPA/API scraping. Ascend may block by Adit references, source IPs, request volume, bot-detection.
- Practices move between live3 / live7 / live19 / go.dentrixascend.com; never assume a fixed subdomain.
PATIENT DATA (§8)
- Demographics, related patients, medical alerts, notes, recare. Notes need PA database tables and stored procedures, otherwise notes do not sync either way.
- Add Notes: Patient Specific Note is required.
- Recall reminders read the Recare Master (Settings -> Patient Care -> Recare).
KNOWN DOC GAPS / CONFLICTS (§16): PA real-time vs backup-only is contradictory; Adit->EHR behavior after the new extension release (§14, "Partial Permissions") is undocumented; extension PA frequency conflicts (daily vs 4h); initial sync is undocumented; Tech Bundle, OS, AIFD undefined. If the ticket touches one of these, say the documentation does not settle it.
`.trim();

/** Adit modules named in the doc's sync tables (§8, §9, §10, §11). Not a full list of the Adit app. */
export const MODULES = {
  scheduler: 'Scheduler / Appointments (OS, AIFD)',
  blockouts: 'Blockouts',
  patient_info: 'Patient information (demographics, related patients, medical alerts)',
  patient_notes: 'Patient notes',
  patient_forms: 'Patient forms',
  recall_reminders: 'Recall reminders',
  recall_report: 'Recall report',
  adit_pay: 'Adit Pay',
  practice_analytics: 'Practice Analytics',
  master_data: 'Master data (provider, operatory, appointment type, insurance)',
  other: 'Other / not sure',
} as const;

export type AditModule = keyof typeof MODULES;
export const MODULE_IDS = Object.keys(MODULES) as AditModule[];
