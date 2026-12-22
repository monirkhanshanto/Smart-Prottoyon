# V4 Import Audit — 22 December 2026

## Baseline
- Application source: supplied Smart-Prottoyon-V4 archive.
- Visual reference: Smart-Prottoyon-Demo archive.
- Work branch: `v4-foundation`.
- Production/public preview branch: `main` (unchanged).

## Archive inventory
The V4 archive contains the public site (`index.html`), shared styles and scripts, QR encoder, union profile, eight SQL files, a local demo server, and a separate Supabase online-admin/staff interface.

## Security review findings
1. `assets/js/app.js` includes a legacy demo login flow with a shared hard-coded demo password and a prefilled password field. It must be removed or isolated from any public deployment.
2. `demo_server.py` accepts the same demo password. Keep it local-only; do not deploy it as an online service.
3. `database/007-enroll-demo-staff-TEMPLATE.sql` contains a concrete test Auth UID. Replace it with a clearly marked placeholder before publishing, or exclude the template.
4. `online-admin/config.js` contains a Supabase URL and publishable browser key. A publishable key is not a secret, but it is safe to expose only when RLS and grants are correctly enforced. Never add service-role or database credentials.
5. SQL files 001–008 must be treated as ordered migrations/templates. The 004–008 application/staff artifacts include test-only/demo scope and are not proof of production-ready citizen intake.

## Safe import gate
- Do not copy the legacy demo login/password into the public app.
- Do not deploy the local demo server.
- Do not include the concrete test Auth UID.
- Preserve the existing RLS, MFA, audit, and union-isolation controls; do not weaken policies to make the frontend work.
- Keep citizen data out of demo tables and public repository fixtures.
- Verify authentication and tenant isolation with real JWT/RLS tests before any production release.

## Status
This is an audit record only. The V4 application source has **not** yet been imported into this repository branch. No Supabase database or live deployment was changed by this audit.
