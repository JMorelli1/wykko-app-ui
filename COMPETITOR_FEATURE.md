# Competitor registration frontend — name-only form

The competitor registration and edit dialogs now ask only for **first name and last name**.
The UI sends `{ "firstName": "Taylor", "lastName": "Chen" }` for POST and PATCH.
The email field is not rendered in the roster, details, delete confirmation, or forms.
Old records can still return an email string; new records return `email: null` from the API.

The tournament Save-button fix and `/competitors` navigation correction are included in the full frontend ZIP.
The login email for administrator accounts is **unchanged**.

Run `corepack pnpm test` and `corepack pnpm dev` from the UI folder. Ensure
`.env.local` points to `API_BASE_URL=http://localhost:8080` for `bootTestRun`.

The backend change (and database schema change) must be applied at the same time.
