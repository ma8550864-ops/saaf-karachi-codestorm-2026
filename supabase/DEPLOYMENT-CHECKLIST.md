# Supabase deployment checklist

- [ ] Export/back up the current database before schema changes.
- [ ] Compare live tables and policies with `schema.sql`; use a migration for an existing database.
- [ ] Enable Phone Auth and configure a working SMS provider/credits.
- [ ] Enable Email Auth and configure SMTP; set the email OTP template to include `{{ .Token }}` (not only a magic-link URL).
- [ ] Confirm `complaint-photos` and `work-evidence` are private and enforce 5 MB image limits.
- [ ] Deploy `create-team-account` Edge Function.
- [ ] Create the first admin Auth user manually and insert its `profiles` row with role `admin`.
- [ ] Log in as admin, create a department and a department supervisor.
- [ ] Log in as the supervisor, create a worker using a real email address.
- [ ] Test both citizen OTP methods (SMS and email), complaint submission, admin verification, department assignment, worker before/after evidence, supervisor approval/rework and citizen feedback/reopen.
- [ ] Test each role against another portal URL to confirm redirects/access denial.
