# Verification gates
- [x] 1 Architecture, risk review, folders
- [x] 2 Build, extension smoke, FastAPI health
- [x] 3 UI
- [x] 4 Detection
- [x] 5 Profile CRUD
- [x] 6 Matching
- [x] 7 Filling
- [x] 8 AI (simulated provider only)
- [x] 9 Advanced support (local fixtures)
- [x] 10 Regression suite (Chromium, localhost)
- [x] 11 Delivery (README and verified extension ZIP)

## Evidence and remaining checks

`npm run check` passed: 5 unit tests plus Chromium MV3 smoke, UI, scanner, CRUD and integration scripts. Standard HTML, dropdowns, radio groups, explicit checkbox, missing values, dynamic section, separate page, duplicate labels, unusual IDs, React state and validation were exercised. Forms-style ARIA heading tested locally. The 150-field scan took about 28 ms in one run. Python unittest passed with an injected provider; pip check passed.

- [ ] Verify toolbar invocation, optional permission prompts and grant revocation in installed Google Chrome.
- [ ] Test live Google Forms and other owned sites, including Vue/Angular controls.
- [ ] Test trusted HTTPS deployment with an authorized live provider key and verify AI suggestions end-to-end.
- [ ] Review privacy, accessibility and store requirements before distribution.

## Cloud update 1.1

- [x] Inspected existing project and preserved local workflow. No automatic migration.
- [x] Supabase migration: local PGlite tests for owner isolation, validation, revisions and deletion.
- [x] Chromium with simulated Auth/PostgREST: registration, login, shared logout and cleanup, trusted restoration, recovery, profile creation, custom fields, preference sync, cross-device edits, stale writes and offline errors.
- [x] Manual fill on second installation using synced data; cloud site opt-ins isolated from local grants. Original npm checks passed.
- [x] FastAPI cloud authorization and existing app-token fallback tests passed using test doubles. Built and checked ZIP v1.1.0.
- [ ] Configure and validate hosted Supabase Auth, SMTP, PostgREST and RLS using two real accounts. Test Chrome restart, production TLS and live AI. See [setup](cloud.md).

## Managed platform 1.2
- [x] 1–2 Inspected cloud and local implementations and documented missing controls.
- [x] 3 Singleton owner, enrollment, profile RLS and session cutoffs tested in PGlite.
- [x] 4 Separate admin React build and FastAPI routes; owner/member API tests used a simulated Supabase service.
- [x] 5–6 Extension invitation, two Chromium installations, preferences, edits, conflict, cleanup, offline failure, revoked access and local fallback regression tests.
- [x] 7–8 Label variations, ambiguous institutions, AI content validation and original autofill tests passed on local fixtures.
- [x] 9 npm run check, backend unittest discovery and pip check passed. Managed build and package correctly refused missing config.
- [x] 10 Deployment and operator instructions in docs/platform.md; verified local-only demo ZIP.
- [ ] Hosted Supabase, owner provisioning, live browser/SMTP/AI and two physical laptops require a configured environment. No production ZIP released.
