# Universal AI Form Filler

**v1.2 managed deployment:** Start with [Owner console and deployment](docs/platform.md). Use `npm run build:managed` for distribution. The local demo below uses a separate development configuration. Public registration is unavailable in managed mode.

Chrome Manifest V3 extension with local profiles and optional multi-device sync. See [Supabase setup and shared devices](docs/cloud.md) for the migration, public configuration, authentication and AI backend. Until configured, the packaged build works locally.

## Try the built extension

1. In Chrome 123+ open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select the `dist` folder next to this README. If using `Universal-AI-Form-Filler.zip`, extract first and select the folder containing manifest.json. Pin the extension.
2. Open **My profile**, save a few sample values, e.g. Jordan Demo, demo@example.org, Country: India, Degree: Master, University: Example U. For the demo checkbox add a custom answer `Available weekends` → `Yes`.
3. In the project directory run `npm run demo` after installing dependencies. Open the 127.0.0.1 address printed by Vite. Use fake data on the demo site. The advanced example includes a React input, Forms-style question markup and a searchable datalist.
4. Click the extension. **Autofill** applies confident matches. **Review answers** opens a separate tab. Edit individual answers and choose **Apply answer**. Existing answers require confirmation. Use **Scan** or **Rescan** after changes. Filled counts include pre-existing responses. Missing counts include fields that require review; browser validation may reject a proposed value.
5. Optional: choose **Always fill on this site** on a trusted HTTPS site or local demo. Approve Chrome's site access prompt. Automatic filling runs on visible pages of that exact origin, including other forms and steps. Manually click Next, review each step and submit yourself. The site owns its progress; there is no browsing or response history. Remove a site under Settings. Do not enable on shared hosting such as docs.google.com unless you trust all pages on that origin.

## Source setup and testing

Tested with Node 24, npm 11 and Python 3.12 on Windows. Run commands from this folder. Dependencies and virtual environment are already installed on the development machine.

```sh
npm ci
npm run build
npx playwright install chromium --no-shell
npm run check
```

After rebuilding, click Reload on the extension card and refresh form tabs. The Vite warnings about ignored lucide-react `use client` directives are benign for this client-only bundle. `npm test` runs unit tests only. `npm run check` also builds and runs Chromium tests in temporary profiles. The integration test uses a temporary manifest with required 127.0.0.1 permission so the test never approves a Chrome permission prompt. The delivered manifest has no required host permissions.

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python -m pip install -r backend/requirements.lock
.venv\Scripts\python -m unittest discover -s backend/tests
```

For macOS/Linux use `python3.12` and `.venv/bin/python`. See [architecture](docs/architecture.md) and [verification status](docs/progress.md).

## Optional AI server (local-only mode)

Use a dedicated single-user server. Set variables from `backend/.env.example` in the server environment, or use a private .env file outside any synced project folder. Generate a separate random APP_TOKEN with `python -c "import secrets; print(secrets.token_urlsafe(32))"`. Set OPENAI_API_KEY only on the server. OPENAI_MODEL defaults to gpt-4.1-mini. Set DB_PATH to a writable private SQLite path; DAILY_LIMIT defaults to 30 attempts per UTC day including failed provider requests. No question text is stored in SQLite.

Example with a trusted certificate valid for localhost and a private key (replace the paths):

```powershell
.venv\Scripts\python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8443 --env-file C:\private\filler.env --ssl-certfile C:\private\localhost.pem --ssl-keyfile C:\private\localhost-key.pem --no-access-log
```

Alternatively terminate TLS at a trusted reverse proxy with request-size and rate limits and keep the service on loopback. Confirm `https://localhost:8443/health` reports ok without a certificate warning. In **Settings → Optional AI**, enter only the service origin and APP_TOKEN. Connect grants host access and saves the configuration for the browser session; the first request checks credentials. Disconnect clears this configuration; remove residual site access in Chrome's extension details if necessary.

For an unmatched text question, expand **Ask AI** in Review, inspect the question and select 1–5 education or professional facts. Send only non-sensitive facts that you consent to share with the configured server and OpenAI. Requests may cost money. The returned draft or selected profile fact is editable. Verify factual accuracy before applying. No AI requests occur during ordinary scanning or automatic filling. To change providers implement `Provider.suggest` and change the factory in `backend/app/main.py`. For multi-user deployment replace the shared token and SQLite quota with per-user authentication and transactional PostgreSQL quotas.

## Boundaries

- Chrome local storage is restricted to trusted extension contexts but is not an encrypted vault. Protect your OS account. Delete the saved profile in My profile; close old review tabs and remove site grants separately. Deleting the profile does not erase data already inserted into websites.
- Sites may read values and react to input/change events immediately. The extension itself never submits or advances forms. Never store passwords, payment information, ID numbers or confidential answers. Sensitive-field exclusions are heuristics, strongest for English and standard autocomplete hints. Mislabeled fields cannot be reliably classified. Avoid sensitive portals.
- Local matching uses normalized labels, synonyms and a small set of semantic rules. Duplicate questions, date of birth and gender require review. Automatic mode excludes custom answers and checkboxes. Native groups, single selects and datalists require a matching option. Some framework state or custom validation may ignore synthetic events.
- Top document only. Unsupported: protected Chrome pages, embedded frames, shadow trees, CAPTCHAs, file selection, multi-select and arbitrary custom widgets. Some controls are displayed as manual only. Scans target up to 250 questions; automatic passes propose up to 30 entries. Automated tests cover representative local markup only, not live Google Forms or third-party portals.
- Next steps: verify on owned live forms and stable Chrome, add multilingual matching, domain-specific adapters, automatic-fill field allowlists and a production privacy review before public distribution.
