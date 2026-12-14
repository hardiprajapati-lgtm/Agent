# athena-ehr-ui

Angular EHR-style UI for the athenaOne Preview sandbox API (patient search, chart, create/edit patient, open slots and booking).

```bash
npm install
npm start        # http://localhost:4200, sample data by default
npm test         # validator unit tests
```

## Data source
`src/app/core/athena.config.ts`: `mode: 'mock'` (default, synthetic data) or `'live'`. Live calls go to `/athena-api/v1/{practiceid}/...`, a **backend proxy you must provide**. The proxy signs the RSA JWT (client assertion) and attaches the bearer token. Keep the private key and secrets out of this app.

## Live New patient
Click **Live API** in the header, tick the box, paste a bearer token from Postman (step 01), and submit New patient: it sends `POST {base}/v1/{practiceid}/patients`. The token lives in memory only. Works only if the sandbox allows browser (CORS) requests; everything else stays on sample data.

## Validation (`core/patient.validators.ts`)
DOB (MM/DD/YYYY, real date, not future, under 120 years), 10-digit phones, ZIP, 2-letter state, names, email; required: first name, last name, DOB, department ID. Required-field choices are assumptions. Check them against athena's docs.

## Assumptions to verify
The Postman collection has no saved example responses, so the model shapes in `athena.models.ts` and the chart flattening in `athena.service.ts` come from athena's usual conventions. Run one live call per endpoint and adjust.
Not yet wired: reuse of the `createScheduler()` rules from `../src/scheduler`.
