# Saaf Karachi — Civic Cleanliness Platform

Static multi-portal web application backed by Supabase.

## Portals

- `index.html` — public landing page and staff sign-in
- `citizen.html` — SMS or email OTP, complaint reporting, live camera photo, GPS, tracking and feedback
- `admin.html` — Super Admin complaint verification, departments, areas and supervisor creation
- `department.html` — department complaint queue, worker creation, assignment and evidence review
- `worker.html` — assigned tasks, live before/after camera evidence and task completion

## Local run

Use VS Code Live Server or any static HTTP server. Open `index.html` from the server URL. Do not open HTML files directly with `file://` because camera and GPS require localhost or HTTPS.

## Supabase setup required before live use

This repository is connected in `js/supabase.js` to the Saaf Karachi Supabase project using its public publishable key. The public key is intended for browser use; never put a service-role key in browser files.

1. Back up the existing Supabase database.
2. Back up the live database, then review `supabase/schema.sql`. It includes a compatibility migration for the original three-table schema shipped with this project: it adds citizen profiles, maps legacy complaint reference/photo columns, and updates the role/status checks while retaining existing rows. If your live database has additional custom changes, compare those before applying.
3. Enable Phone authentication and configure an SMS provider in Supabase Auth. Enable Email authentication and configure SMTP. For email OTP codes (not magic links), set the Supabase Auth email template to include `{{ .Token }}`. OTP delivery cannot work until the matching provider/template is configured.
4. Deploy `supabase/functions/create-team-account` from the linked Supabase project. The function manually validates the caller's bearer token and role; its configuration therefore has `verify_jwt = false`.
5. Create the first Admin Auth user, then insert a matching `profiles` row with `role = 'admin'` using the Supabase SQL editor/dashboard. Do not create Admin from the public website.
6. Sign in as Admin, create departments and department supervisors. Department supervisors create workers. The temporary email/password credentials are displayed after account creation; copy and share them securely because the function does not email the password.
7. Test all user journeys with real test accounts before accepting public complaints.

## Vercel deployment

This is a static HTML/CSS/JavaScript project; no build command is needed. Import the project folder/repository into Vercel with the project root set to this folder and leave the build command empty. The site still requires the Supabase setup above; Vercel hosting alone does not configure OTP, database policies, storage, or Edge Functions.

## Important live-service requirements

- Camera and GPS work only on `localhost` or an HTTPS deployment and require user permission.
- Citizen SMS OTP depends on Supabase Phone Auth and a working SMS provider. Email OTP depends on Supabase Email Auth, SMTP, and an email template containing `{{ .Token }}`.
- Staff portals require existing Auth users and matching `profiles` rows with the correct role and department.
- Image buckets are private. The database policies control who can upload and view evidence.
- The included `TEST-REPORT.txt` records the checks independently run for this package. They include JavaScript/TypeScript syntax checks, HTML and local-reference checks, CSS parsing, local HTTP smoke checks, RPC-name matching, and mocked SMS/email OTP payload checks.
- Real SMS/email delivery, hosted RLS behavior, private bucket permissions, Edge Function deployment, camera/GPS permissions on a physical device, visual browser rendering, and Vercel deployment have not been verified in this environment. Those require the actual cloud project or a real device.
- The Admin AI-verification panel and Cool Karachi map are placeholders; no AI service or live tree/water-point dataset is connected.

## Project files

- `css/` — portal styling
- `js/` — Supabase client, auth, portals, camera, GPS, storage, notifications and workflow logic
- `supabase/schema.sql` — database schema, RLS, buckets and RPC functions
- `supabase/functions/create-team-account/` — privileged staff account creation Edge Function


## Citizen OTP delivery
The citizen portal supports either SMS OTP (E.164 phone number such as +923001234567) or email OTP. Enter exactly one destination. In Supabase Authentication, enable Phone provider and configure a supported SMS provider for SMS delivery; enable Email provider and configure SMTP for email delivery. The updated `supabase/schema.sql` adds `profiles.email` and creates citizen profiles for either phone- or email-based signups. Apply the schema change safely to the hosted database before testing email OTP.

## Local smoke tests

With Node.js installed, run:

```bash
node tests/smoke.test.cjs
```

The test checks the SMS/email OTP request and verification payload shapes and the latest-feedback history query. It does not contact Supabase or send a real OTP.
