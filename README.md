# Adit Scheduler – core logic

Base logic for the Adit Scheduler, built from the guide *"How the Scheduler Changes by Practice Software"*. It's plain TypeScript with no UI or framework code. The new Angular frontend should wrap `createScheduler(ctx)` in a service, as the frontend-migration rule requires.

```ts
import { createScheduler, resolvePracticeSoftware } from './src/scheduler';

const software = resolvePracticeSoftware(location.ehrName, cloudEhrName)!; // cloud name wins
const scheduler = createScheduler({ software, practiceType: 'dental', view: 'byOperatory', /* … */ });

scheduler.canDrag(appointment);                  // { allowed, reason }
scheduler.evaluateConflicts({ candidate, existing, mode: 'create' }); // [{ code, severity, message }]
scheduler.allowedStatuses(all, { isNew: true, usage: 'form' });
scheduler.tabState({ target: 'availability', existing: true });
```

Re-create the scheduler whenever the selected location changes.

## Layout

| File | Responsibility | Guide section |
|---|---|---|
| `practice-software.ts` | Software list, name matching that ignores case, spaces and punctuation, cloud-name override, software groups | 1, 6, appendix |
| `profiles.ts` | One profile per software: drag, resize, removal, slots, versions, form shape | 2, 4 |
| `rules/permissions.ts` | Version check, edit/delete state, the remove-appointment dialog, drag/resize, which window tabs are enabled | 3 |
| `rules/statuses.ts` | Status filtering, shared by the appointment window and the colour filter | 3, 4 |
| `rules/slots.ts` | Slot-length options, end-time calculation, appointments per slot, bookable-closure width | 3, 4 |
| `rules/conflicts.ts` | Overlap and closure checks, Cloud9 availabilities, Jane shift hours, OrthoTrac/Dolphin standards | 3, 4 |
| `rules/forms.ts` | Which fields show, whether they're required, single vs multi-choice; Save validation; Denticon closure split | 4 |
| `rules/hours.ts` | Working hours (DentrixAscend, Eyefinity, Revolution, Denticon, standards) and the hours-cache key | 3, 4 |
| `rules/patient.ts` | Add Patient state list | 5 |

## How it differs from the legacy scheduler

- **One place per rule.** Software differences live in the profile table, not in scattered `application_name === '…'` checks.
- **One name parser.** Spelling variants like "EagleSoft"/"Eaglesoft" and "Chirotouch"/"ChiroTouch" all resolve to the same software, which removes the bugs where a misspelled name failed silently.
- **Status lists filtered once**, with the same function used by the appointment window and the colour filter.
- **The hours-cache key includes the software name**, so switching location can't serve stale hours.

## Open questions

1. **Booking over a closure**: the guide says each software is "allowed or not allowed" but only names Eyefinity (bookable closures) and Dolphin (never). For now every other software allows booking over a closure marked bookable (`bookOverClosure` in `profiles.ts`). This needs the real list.
2. **Default and cancel statuses** per software aren't listed in the guide. The values in `statusDefaults` are placeholders.
3. **Denticon closures** are described as single-choice for both fields, yet the guide also says "if several providers are chosen, one closure per pair". `expandClosureForSave` handles the multi-provider case in case the field becomes multi-choice.
4. **Appointments-per-slot limit for chiropractic By Provider view**: the guide gives no number, so 20 is assumed.

## Run

```bash
npm install
npm test        # 60 tests, including a row-by-row check against the quick reference table
npm run typecheck
```

---

# Ascend Issue Agent

Cloud agent for Dentrix Ascend sync issues. The user enters a **ticket number** and an **issue description**. The agent reads the ticket from Zoho Desk (read-only), redacts patient data, and asks Claude to classify the issue against the *Ascend Technical Documentation* (§12 buckets, §12.1 troubleshooting flow, §13 contacts). The knowledge lives in `src/ascend-agent/knowledge.ts`.

| File | Responsibility |
|---|---|
| `knowledge.ts` | Buckets, troubleshooting flow, contacts, reference facts from the doc |
| `redact.ts` | Strips emails, phones, SSNs, dates and labelled names before text reaches the model |
| `zoho.ts` | Read-only Zoho Desk client (GET only; OAuth refresh token) |
| `agent.ts` | Prompt, forced tool-call for structured output, validation of the model's answer |
| `server.ts` | `POST /api/diagnose`, `GET /health`; API-key check, 20 KB body cap, ticket-number validation |

## API

`POST /api/diagnose` with header `x-api-key`:

```json
{ "ticketNumber": "12345", "description": "Appointments made in Ascend show up in Adit hours late", "module": "scheduler" }
```

`module` is optional. Leave it out and the agent picks it from the issue; send it (from the UI dropdown) and the agent treats it as correct. An unknown value returns `400 invalid_module`. The module list comes from the modules named in the doc's sync tables, not from the full Adit app, so extend `MODULES` in `knowledge.ts` to match the real app.

Returns:

```json
{
  "ticketNumber": "12345", "ticketFound": true,
  "module": "scheduler | blockouts | patient_info | patient_notes | patient_forms | recall_reminders | recall_report | adit_pay | practice_analytics | master_data | other",
  "bucket": "extension | backup_delay | security_changes | pa_delay | auth_environment | notes_prerequisites | unknown",
  "confidence": "high | medium | low",
  "summary": "…", "likelyCause": "…",
  "checks": ["ordered steps from §12.1, specific to this case"],
  "docSections": ["§5.1"],
  "owner": { "team": "Dev | QA | Support", "contacts": ["…"] },
  "docGap": false
}
```

`POST /api/similar` takes the same body and returns `{ "similar": [{ "number", "subject", "status", "match", "outcome" }] }`: up to 5 resolved or closed Zoho Desk tickets, ranked by keyword overlap with the new issue (`match` is 0-100 overlap, not a probability). `outcome` is the ticket's latest comment, redacted and cut to 300 characters. The count and status filter are constants in `similar.ts`.

Errors: `400` bad input, `401` bad key, `413` too large, `500` `diagnosis_failed` (no internals leaked).

## Environment variables

`AGENT_API_KEY`, `ANTHROPIC_API_KEY`, `ZOHO_DESK_ORG_ID`, `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`. Optional: `ZOHO_DESK_BASE`, `ZOHO_ACCOUNTS_BASE` (non-US regions), `ALLOWED_ORIGIN` (the Angular app's origin, for CORS), `AGENT_MODEL`, `PORT`.

Run locally with `npm start`. On Railway, set the variables above and use `npm start` as the start command.

## Angular UI (new frontend architecture)

No UI is built in this repo, as the frontend-migration rule requires it to live in the new Angular frontend. Contract for that team: a standalone component with a ticket-number input and a description textarea, and a service that calls `POST /api/diagnose`. Do **not** put `AGENT_API_KEY` in the browser. Call the agent through the frontend's backend or gateway, which adds the key.

## Known limits

- **Redaction is pattern-based.** It cannot catch every free-text name. Confirm that Adit's Anthropic agreement allows the residual risk, especially since the doc (§16 finding 1) already flags PHI in screenshots.
- **Only as good as the doc.** The doc has open gaps (§16: PA real-time contradiction, undocumented Adit → EHR behavior after the new extension release). The agent sets `docGap: true` when a ticket touches one.
- **Ticket attachments and screenshots are not read.**
- **Similar tickets were checked against live Zoho Desk read-only.** Search uses `_all` plus `fields`; closed tickets are found by `statusType` (this portal uses custom status names such as "Pending Customer"); the outcome is the ticket's `resolution` field, falling back to the latest comment. Only `GET`-style reads were used. The REST paths in `zoho.ts` were not run directly, only the equivalent connector calls, so run one request through `createZohoTicketSource` before relying on it.
- **Real tickets are thin.** Checked on live Zoho data: `description` is empty on email and chat tickets, so the agent reads the first inbound thread; and many resolutions are just "done", "na" or "Closed", so those show no outcome. Similar tickets are therefore often listed without a fix. The value of this feature depends on agents writing real resolutions.
- **Ranking is keyword overlap only**, so different wording ("login code" vs "MFA") will not match. Names are only redacted when labelled ("patient Jane Doe"), so an unlabelled name in a resolution can reach the UI.
- **Zoho already has an "Adit App Module" field** on tickets (values seen: Practice Analytics, Online Scheduling, AI FD, Voice, Server App, Other, None; it can hold several, separated by `;`). The module dropdown currently uses a list built from the doc instead. Switching it to Zoho's list is the open follow-up.
- **Zoho region.** Defaults to the US data center.
- **Not validated against live Zoho or the live model.** Tests use fakes. Run one real ticket end to end before relying on it.
