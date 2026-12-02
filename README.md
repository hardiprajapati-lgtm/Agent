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
