# V4 staging verification

- Imported sanitized V4 source and kept the public main branch unchanged.
- Added public citizen application and tracking UI; it stays disabled until the public directory/service RPCs and public-applications Edge Function health check succeed.
- Added live application schema proposal (009), read-only structural verification (010), and server-side rate-limited submission/tracking.
- Added Super Admin staff invitation and enable/disable workflow. Invitees set their own password and then complete MFA enrollment/verification.
- Added union-scoped staff dashboard; Entrepreneur is read-only, while Secretary and Administrator can independently review, approve or reject.
- PASS: browser JavaScript syntax checks in the authoring runtime.
- PASS: HTML ID references, duplicate ID, form balance and local asset checks in the authoring runtime.
- PENDING: GitHub Actions Deno type-check and SQL parser workflow run.
- NOT RUN: SQL 009 execution, Edge Function deployment, SMTP/invite redirect, live public submission/tracking, JWT/AAL2/RLS tenant-isolation tests, browser interaction, backup/restore.
- File uploads remain disabled until Storage security/retention controls are designed.
- Certificate issuance, print layout and QR verification remain separate pending work.

This is a staging implementation, not an operational government service.
