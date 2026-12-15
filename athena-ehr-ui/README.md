# athena-ehr-ui

Angular EHR-style UI for the **NexHealth Synchronizer API (v3), eClinicalWorks integration**. The folder name is historical (it started on Athena); only NexHealth is implemented now.

```bash
npm install
npm start        # http://localhost:4200
npm test         # validator unit tests
```

## Screens
- **Patients**: search by name (newest first), shows whether the patient is synced to the EHR.
- **Patient chart**: appointments (confirm, cancel), alerts (add, disable), clinical notes, treatment plans, recalls, documents, insurance coverages.
- **New patient**: validated form (`POST /patients`). The collection says this works only in NexHealth's demo sandbox. For eClinicalWorks a patient is normally created by booking an appointment.
- **Schedule**: available slots for a provider, then book (`POST /appointments`).

## Data
All data is synthetic and in memory (`src/app/core/nexhealth.service.ts`). Nothing is sent anywhere and it resets on refresh. There is no live mode, so the NexHealth API key never enters the app.

## Not included (no matching endpoint in the collection, or deliberately left out)
Update patient, problems/allergies/medications/vitals, reschedule (eCW doesn't support it: cancel and rebook), financial endpoints, webhooks, practice-setup writes.

## Assumptions to verify
The collection has request bodies but no saved example responses, so the response shapes in `nexhealth.models.ts` (`id`, `first_name`, `bio.date_of_birth`, slots, and so on) are assumed from NexHealth conventions. Confirm against a real response. The sample mock also lets alerts and confirm succeed only in the cases noted in the code comments, which mirror the collection's descriptions.

## Validation (`core/patient.validators.ts`)
Date of birth (YYYY-MM-DD, real date, not future, under 120 years), 10-digit phone, name characters, email. Required: provider, first name, last name, email, date of birth.
