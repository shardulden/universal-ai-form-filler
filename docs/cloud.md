# Cloud profiles · 1.1

Legacy configuration only. For invitation-only 1.2 installations use [the platform instructions](platform.md).

The included build runs locally until configured. Use the same configuration on both computers. No existing local profile is automatically uploaded.

## Configure a project

1. In Supabase create a project and enable email/password sign-in. Require confirmed emails, configure the confirmation landing page and email delivery. In the Reset Password email template include `{{ .Token }}` as the recovery code. The extension expects a code, not a reset link. Keep the default public schema exposed via the Data API.
2. In the SQL editor run `supabase/migrations/202612170001_profiles.sql` once. It creates an owner-scoped table referencing auth.users, validation constraints, a revision trigger and an RLS policy. PostgreSQL derives the owner from auth.uid(). Clients have no grant to set the owner or revision. Do not disable RLS.
3. Edit `extension/public/cloud.json`. Set `supabase` to the project's HTTPS origin and `publishableKey` to the public `sb_publishable_...` key. Use `aiOrigin` for the optional trusted HTTPS FastAPI origin, or leave it empty. Origins have no path or trailing slash. Use only a backend you control: it receives your Supabase access token. Keep service-role keys and AI keys out of the extension.
4. For cloud AI, set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` on FastAPI to the same project and set `OPENAI_API_KEY` only on that server. Leave APP_TOKEN empty. Follow README's TLS launch example. The server checks Supabase Auth `/user` for a confirmed account before handling suggestions. The SQLite quota is shared across users on a single deployment. Use a restricted project and proxy rate limits for a demo. Public deployment needs per-user quotas and an operational review.
5. Run `npm ci` and `npm run build`. Load `dist` unpacked in Chrome, or reload the existing installation. Copy that same build to the other computer. Rebuilding updates dist, not previously created ZIP files.

## Use and migration

- Open **Account & sync**. Register, confirm your email if requested, then sign in. Use **Forgot password?** to request a recovery code. Passwords and recovery codes go to Supabase Auth only. Account settings allow password changes. Deleting a profile clears its answers, preserving the account and theme.
- Shared mode is the default. Leave **Remember me** unchecked. Use manual fill and **Sign out & clear cache** before leaving. This clears extension session data and reloads extension pages. It cannot remove answers already sent to websites or saved by Chrome's password manager. Use a separate browser profile on shared machines. Chrome site permissions can remain after logout; remove them in extension details if needed.
- On a private computer, Remember me stores only an encrypted refresh token in trusted local storage and a non-exportable wrapping key in extension IndexedDB. This protects against casual storage reads, not a compromised browser or OS. Access tokens and the working cloud snapshot use chrome.storage.session. Login and logout clear session-only answers and AI settings. Remote logout is best effort when offline; issued access tokens can remain valid until expiry.
- To migrate an existing local profile, sign in on a trusted device and use **Import local profile** before saving a cloud profile or theme. Verify the data, then optionally **Remove local copy**. Signing out restores the separate local workspace. Automatic site grants for cloud mode are opt-in per sign-in, independent of the local workspace.
- Profile and theme changes save to Supabase immediately. The dashboard checks on focus and every 30 seconds while visible and unedited. Fill operations reuse a snapshot for up to 15 seconds. Conflicting revisions are rejected rather than merged. Copy unsaved changes before reloading; retry on connectivity errors. There is no offline upload queue. Only enter ordinary profile information. Sensitive-data filtering cannot recognize every secret in arbitrary free text.

## Verification

`npm run check` includes the original Chromium regression suite, PostgreSQL RLS checks with PGlite and two isolated Chromium installations with simulated Auth and PostgREST HTTP responses. `python -m unittest discover -s backend/tests` in the virtual environment checks FastAPI authorization using test doubles. These do not exercise hosted email delivery, hosted policies, or a paid AI provider.

For hosted acceptance, register a test account A, save a fictional profile, theme and custom answer, then sign in as A in a second browser profile. Edit there and check the first after focus. Confirm a third installation using account B cannot see A's records. Test password recovery, sign out on the shared device, reopen the dashboard, and confirm that A's answers are absent. Use a non-sensitive sample prompt to verify your deployed AI endpoint.
