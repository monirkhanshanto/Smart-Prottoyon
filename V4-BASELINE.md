# Smart Prottoyon — V4 Foundation

This branch is reserved for the V4-based implementation. The current `main` branch remains the public static preview.

## Source of truth
- Core implementation baseline: Smart-Prottoyon-V4 archive supplied for this project.
- UI/UX reference: Smart-Prottoyon-Demo archive.
- Supabase schema baseline: V4 SQL migrations 001–008, with the TEST-ONLY V5 application registry treated as test data only.

## Security handling before source publication
The V4 archive contains a legacy local-demo login with a shared hard-coded demo password, a local demo server that accepts demo credentials, and a demo-staff enrollment SQL file containing a previously used test Auth UID. These must not be published unchanged in this public repository.
- Do not deploy or expose the local demo login/server.
- Do not publish real account UIDs, passwords, MFA material, service-role keys, database passwords, or private tokens.
- Keep only the Supabase publishable key in browser configuration; it is not an authorization boundary.
- Preserve RLS, tenant isolation, MFA checks, and audit policies. Verify them with real JWT/RLS tests before any production use.
- Keep test/demo application tables and records separate from real citizen records.

## Implementation sequence
1. Stage a sanitized V4 source tree on this branch; retain the existing public preview on `main`.
2. Reconcile the V4 frontend with the approved Demo design without changing the design unnecessarily.
3. Integrate citizen intake, tracking, staff workflows, certificate generation, QR verification, and multi-union administration using server-enforced authorization.
4. Run automated/static checks and live security tests in a dedicated test environment.
5. Review the diff and obtain explicit approval before merging to `main` or enabling public production workflows.

## Current status
This file records the branch plan only. It does not claim that V4 source files have been imported, that the application is production-ready, or that any live database was changed.
