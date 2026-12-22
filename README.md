# স্মার্ট প্রত্যয়ন — V4 Public Test Preview

- Website: https://monirkhanshanto.github.io/Smart-Prottoyon/
- Sample workspace: https://monirkhanshanto.github.io/Smart-Prottoyon/v4/sample-workspace.html
- Full V4 development source and proposed Supabase migrations: [v4-foundation](https://github.com/monirkhanshanto/Smart-Prottoyon/tree/v4-foundation).

## Published scope
Public service catalogue (22 services), synthetic application submission and tracking, simulated union-specific staff decisions and simulated user management. Samples use localStorage in the current browser only, without names, addresses, identity numbers, email addresses or passwords. No real login, government service or certificate issuance is enabled.

## Backend release gate
Supabase remains disconnected. No migration or Edge Function has been deployed by this release. Keep the live release gates closed until the existing Supabase project is authenticated, reviewed and backed up; the schema, access policies, role isolation, MFA, audit logging, invitation and privacy controls must be verified with authorized synthetic end-to-end tests. Do not run the proposed SQL on the production project blindly. Rotate any actual credentials that may have appeared in the original public archive/history. Do not store secrets in the repo.

## Deployment
This branch intentionally contains only the public frontend and tested synthetic workspace. GitHub Pages deploys main / (root). The development branch retains the full V4 foundation.
