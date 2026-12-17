# Managed platform · implementation record

## Inspection and decisions

1. The existing v1.1 React extension uses an isolated scanner, native setters, worker matching, a separate review page, and a local or owner-scoped Supabase profile. Supabase Auth and PostgREST are accessed by the worker. FastAPI previously handled AI alone. Tests used PGlite and simulated HTTP services.
2. Gaps: signup was public, no administrative authorization existed, a cached profile could keep working after access changed, and the global SQLite AI counter did not distinguish accounts. No hosted credentials were supplied. Preserve the original local build for development. Managed builds require an active account and check policy before reusing cached data.
3. Add a singleton owner assigned by the database operator, an explicit member list, session cutoffs, versioned user preferences, restricted policy functions, aggregate counters and minimal audit events. No role selection or profile read permission for the dashboard.

## Deploy the managed edition

Use a dedicated Supabase project. Disable public and anonymous signups, use email/password auth, configure trusted SMTP and confirmed email, and put `{{ .Token }}` in both Invite User and Reset Password email templates. Use numerical codes in the extension. No GitHub account is needed by members.

Apply the SQL files under `supabase/migrations/` in numerical order in the project SQL editor. Skip previously applied files. Back up existing data first. Migration 002 deliberately locks existing users out until the database operator enrolls them. It relies on Supabase auth.sessions, auth.uid(), auth.jwt() and the service_role database role. Keep filler_private outside the Data API exposed schemas.

Create your own confirmed email account separately in Supabase Authentication. Copy **your own verified UUID** into the SQL below and execute as database operator. Check that exactly one row was inserted. Never put your password in SQL. There is no owner selection or role promotion from the UI.

```sql
insert into filler_private.members(uid,owner)
select id,true from auth.users where id='REPLACE_WITH_OWNER_UUID'::uuid
and email_confirmed_at is not null;
```

For each verified pre-existing user you authorize, insert their specific UUID with owner=false using the same operator procedure. New members use **Members → Send invitation**. If a mail send succeeds but enrollment fails, verify the Auth record and enroll the specific member manually. Never bulk-approve signups.

### Configure and build

Run from the project root (Node 24 and Python 3.12). Put only `managed: true`, the public HTTPS Supabase origin (`supabase`), a `sb_publishable_...` key (`publishableKey`), and your HTTPS FastAPI origin (`aiOrigin`) into `extension/public/cloud.json`. Use JSON syntax and omit trailing slashes. Both laptops use the same build.

```powershell
npm ci
py -3.12 -m venv .venv
.venv/Scripts/python -m pip install -r backend/requirements.lock
npm run build:managed
.venv/Scripts/python scripts/package.py
```

FastAPI serves the built React console from admin-dist. Never publish that folder with a static host; it requires FastAPI route authorization. Keep a private environment file outside the project and any synchronized folders. Copy the variable names from backend/.env.example. Set PLATFORM_MODE=managed, ADMIN_ORIGIN to the exact public HTTPS console origin, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY to the same project, and SUPABASE_SECRET_KEY to a server-only Supabase secret key. Set OPENAI_API_KEY and/or GEMINI_API_KEY on the server only. Leave APP_TOKEN empty. The SQLite limits and static token in the older README apply only to non-managed deployments.

```powershell
.venv/Scripts/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --env-file C:/private/filler.env --no-access-log --proxy-headers --forwarded-allow-ips 127.0.0.1
```

Terminate HTTPS at a same-host reverse proxy forwarding all paths. Limit bodies to 32 KiB, enforce HSTS and edge rate limits, strip client-supplied forwarding headers, and avoid logging bodies, authorization headers or cookies. Only trust your proxy. No cross-origin web access is granted; the extension uses explicit HTTPS host grants. The application limiter is per process. Check `/health`, then open `/login` on the public HTTPS origin. Owner cookies are Secure, HttpOnly and SameSite=Strict for up to 30 minutes. Use a dedicated owner browser profile. Configure the model, per-member daily budget and integration permissions before enabling AI. AI starts disabled.

## Install and operate

Give members only `Universal-AI-Form-Filler-managed.zip`, not the project folder or admin-dist. For a pilot, extract the ZIP, open `chrome://extensions`, enable Developer mode, Load unpacked, and select the folder containing manifest.json. Pin the extension. For wider rollout use a Chrome Web Store or managed enterprise release. Users need no source repository access.

1. Send a member invitation from `/admin`. In the popup choose **Accept invitation**, enter the email code, set a password, then sign in. Leave Remember me off on a shared machine. Profile data stays in extension session storage; private-device persistence uses a wrapped refresh token. Sign out on shared machines and close website tabs separately.
2. Edit **My profile**, save, and sign in on another device. Reopen Profile to refresh. Revisions reject conflicting writes. Review-only mode and theme synchronize, site grants do not. Scanning uses local matching. Each managed workspace access rechecks membership; the answer snapshot may be reused for 15 seconds. A denied session is cleared. Offline errors stop managed fills. Revocation blocks existing session IDs (including refreshed tokens) on the next check. It cannot erase data already visible on a website or undo a completed fill.
3. Use **Autofill**, inspect **Review answers**, apply edits, and manually click Next or Submit. For ambiguous questions explicitly choose facts in Ask AI. Check the external provider shown before sending. Managed AI accepts a supplied fact key or, if enabled, a verbatim selected fact. It does not automatically generate unsupported personal narratives. The model can still select the wrong fact. Unsupported widgets, frames and protected fields need manual entry.
4. Operations record only event category, account identifiers and timestamps. Counts are client-reported write batches and server AI attempts, not billing records. Daily AI quotas count failed attempts too. Admin activity refers to enrolled members, not unapproved Supabase Auth accounts. The security log is the last 100 platform events; use Supabase Auth logs for identity-provider activity, including failed member password attempts. Establish retention and backups for events before rollout.

## Validation and release gates

Run `npm run check` with the unconfigured development cloud.json and `.venv/Scripts/python -m unittest discover -s backend/tests`. Tests use local browser profiles, HTTP doubles and embedded PostgreSQL with simulated Auth schema. No live keys are required. `npm run build:managed` intentionally refuses incomplete public configuration. The local demo archive is for development only; it does not enforce managed login.

Before release, verify SMTP invitation/recovery, singleton owner and denied member access, effective Supabase grants, both providers, live Chrome permissions, two physical devices, suspension/revocation with current tokens, TLS, and representative owned live forms. Confirm health at /health and use an authenticated dashboard refresh to check database connectivity. The application is designed for a small pilot; validate load, audit retention, and owner access controls before broad distribution.
