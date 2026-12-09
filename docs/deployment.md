# Hosting and private source control

Current state: the API and private MySQL database are deployed on Railway and the hosted three-role workflow passes. Source is pushed to the private repository https://github.com/AJRadaza/CampusFix. The Vercel frontend is claimed in the CampusFix Hobby workspace and serves https://campusfix-ajradaza.vercel.app. Edge verified the landing page, hosted sign-in and reporter dashboard.

Frontend: https://campusfix-ajradaza.vercel.app

API: https://campusfix-api-production.up.railway.app/api/health

Hosted evidence: `docs/hosted-verification.json`. Maintenance reports use fictional assessment data. The controlled email test account uses the owner-approved inbox.

## Private GitHub repository

The project repository is private and pushed. The GitHub CI checks pass. For a fresh account or a separate copy, authorize GitHub CLI before creating another repository:

```sh
gh repo create CampusFix --private --source=. --remote=origin --push
```

If that repository name already exists, inspect it before choosing another name or pushing. Keep the repository private until submission. `.env`, `.local`, backups, installed dependencies and build output must stay ignored. Review `git diff --cached` before publishing. Do not simulate group contributions or backdate commits.

## MySQL

MySQL 8.4.13 is running on Railway. For a fresh installation, provision MySQL 8.4+ on an approved provider. Create a database with utf8mb4, apply `database/schema.sql` and `database/reference-data.sql` through the migration account, and provision the runtime user using `database/permissions.sql` adapted to the hosting network. For public database endpoints, enable certificate verification (`DB_SSL=true`, provider CA where required). This deployment has no public MySQL endpoint: API-to-MySQL traffic uses Railway's encrypted private WireGuard network. `DB_SSL=false` refers to the MySQL protocol within that private network, not public plaintext transport. The API uses `campusfix_app` with table-specific grants and no schema or audit/history mutation privileges. The small demonstration database persists a 128 MiB buffer pool, one buffer-pool instance and a 30-connection ceiling. These settings and the closed verification record were checked after a database restart; API health recovered with the database connected. Reassess these limits before a larger campus rollout.

Railway table viewer: both `MYSQL_DATABASE` and `MYSQLDATABASE` on the MySQL service are set to `campusfix`, matching the API database. Leaving the template default `railway` makes the Data tab show an empty schema even while the API uses the populated `campusfix` schema. The metadata was corrected on 3 December 2026 without restarting MySQL; all 12 tables appeared in the Data tab.

Maintenance photo updates require `database/migrations/001-maintenance-progress-photos.sql`. Apply it as the database administrator before releasing the updated API, then grant the existing runtime account `SELECT, INSERT` on `campusfix.report_progress_photos`. Use the runtime account's existing host restriction. The new table links each photo to one status history entry.

Profile pictures require `database/migrations/002-profile-pictures.sql` and `SELECT, INSERT, UPDATE, DELETE` on `campusfix.user_avatars` for the existing runtime account. Apply the migration and grants before releasing the updated API.

Use private networking or provider firewall restrictions. Provision real staff accounts through an administrator using bcrypt hashes. Demo seeding is intentionally disabled when NODE_ENV=production. Do not expose this Mac's MySQL port to the internet.

## Railway API (deployed)

`Dockerfile` builds the API with Node 24 and production dependencies and runs as the unprivileged `node` user. `.railway/railway.ts` manages only the API service; secret variables remain provider-managed. Run `railway config plan`, review its changes, then `railway config apply`. Deploy a clean tracked-files-only archive with `railway up`; never upload `.local`, `.env` or backups. The database schema is applied separately through an administrator over SSH with the user-approved host fingerprint.

The service health check is `/api/health`. A successful upload is not deployment completion: inspect deployment status, then repeat the hosted role trace. Runtime secrets are entered through CLI stdin and never included in the frontend build.

The Railway account is on its no-card trial; no paid plan or payment method was added. Free/trial credits are finite and services can stop when credits run out. This is not a promise of permanent free uptime. A $1 hard stop was attempted but the provider accepts only $0 or at least $10, so no new spending limit was applied. Do not upgrade without separate authorization.

## Render API (alternative)

Deploy the private GitHub repository using `render.yaml` or create a Node web service with build `npm ci --omit=dev` and start `npm start`. The process binds to `0.0.0.0:$PORT`. Set the exact HTTPS frontend URL in `FRONTEND_URL`, database variables and SMTP variables. The health check is `/api/health` and returns 503 when MySQL is unavailable.

The Blueprint requests the free API plan. Check actual availability and plan terms before creating resources. Database hosting is separate and may require payment; no purchase is authorized by this setup guide.

## Vercel frontend (deployed)

The frontend uses the compiled `client/dist` only, built with the public Railway API URL. It was claimed into the user's free Hobby workspace and assigned the domain `campusfix-ajradaza.vercel.app`. The project is not connected to Git auto-deploy. Future source pushes require a separate frontend deployment. The static deployment includes the SPA rewrites and response headers from `vercel.json`. To rebuild the same static package, set `VITE_API_URL`, run `npm run build`, copy `client/dist` into a clean staging directory, and copy only `rewrites` and `headers` from the root Vercel config. Deploy that directory to the existing Vercel project. Never upload the entire local working directory. The Vercel CLI is authorized for maintenance. The Assistant production update is `dpl_AJ6DSAtNLm7PrewKwByrKkbgN6Wk` (frontend source `9cc8c0d`). Edge confirmed the new privacy notice and sign-in requirement on the public domain. Preview deployment URLs may require Vercel authentication; use the canonical domain for the submission.

For a future Git-connected setup:

Import the repository with its root directory at the monorepo root. The checked-in configuration builds `client/dist`. Set `VITE_API_URL` to the actual API URL including `/api`, for example `https://your-approved-api-host/api`. This URL is public; no password or third-party key belongs in any VITE_ variable.

Set the API's `FRONTEND_URL` to the exact frontend origin, without a trailing slash. Each preview origin needs a corresponding approved backend CORS origin. Avoid wildcard origins. The SPA rewrite supports opening `/app/...` and `/verify/...` directly.

## Password-reset email

Railway Free/Trial/Hobby blocks SMTP, including Gmail SMTP. Use Brevo's HTTPS API: `MAIL_PROVIDER=brevo`, `BREVO_API_KEY=<private key>`, `MAIL_FROM=<verified sender email>`. The sender must be verified in the provider account. A free Gmail sender may be replaced by a provider-controlled address; a verified custom domain is preferable for a future official rollout. No custom domain purchase is authorized.

Brevo Free is active with the approved project address and verified sender. The owner created the API key; it is stored only in private local setup and Railway variables. Production `MAIL_PROVIDER`, `MAIL_FROM` and `BREVO_API_KEY` are configured. The backend redeployment `bc73ec4e-8edf-46aa-81f1-b8c2ca655943` succeeded and API health remains connected. Real Gmail inbox delivery, link destination, reset success, replay rejection, old-session revocation and new-password login were verified on 29 November 2026. See `docs/email-verification.json`. The requested test inbox is kept in ignored local setup notes, not published in source. Only recipient email and the reset message/link go to the email provider; report content is excluded. Both inbox arrival and the single-use reset trace are verified; future configuration changes still require a new delivery check. On delivery failure the API removes the unusable grant, logs a generic audit action and returns the same neutral public response.

API IP blocking remains enabled in Brevo. Only the current Railway source address was authorized after checking it over the approved SSH connection and matching the blocked request. Railway trial egress is not pinned: a changed outbound address can block mail again. After a redeploy or provider routing change, check delivery and authorize only the newly verified service address. Do not disable IP blocking or authorize a broad range as an automatic workaround. Static outbound IPs require a paid Railway plan, which is outside this project’s authorization.

Brevo rewrites links and records delivery events. Anonymous transactional tracking is enabled for future messages, so provider reports do not associate opens and clicks with individual contacts. This does not disable tracking or remove previously recorded events. The Gmail sender was rewritten to a Brevo-controlled domain in the delivered test; this is a demonstration sender, not an official university domain.

The code includes provider-contract and outage tests with network mocks; these do not prove real delivery. Local tests force `MAIL_PROVIDER=local` so they never send real email. SMTP remains an alternative on a host/plan that supports it.

## Verification before submission

1. Open the frontend in Edge at the deployed HTTPS URL.
2. Verify API health reports a connected database.
3. Run the full reporter, coordinator and maintenance flow with fictional hosted accounts.
4. Refresh a protected route and verify the deliberate sign-in behavior.
5. Test the QR link on a closed request, using a second device if available.
6. Request a password reset through a test inbox, use the link once and confirm reuse fails.
7. Check hosting logs without printing passwords, reset tokens or report text.
8. Record the actual frontend, backend and repository URLs in the submission checklist.

## Reliability at ten times the users

Measure query latency and pool wait time first. Keep indexed per-user queues and 20-row pagination. Add a report-photo object store with private access if database backups become large. Use an append-only centralized audit sink and persistent distributed rate limits across API instances. Introduce a mail queue for retries. Set up health alerts, managed encrypted backups and measured restore drills. Public verification links should move to a dedicated revocable random token if the campus requires revocation or a stricter sharing policy.

## Sources

- Railway. (n.d.). Private networking. https://docs.railway.com/networking/private-networking/how-it-works
- Railway. (n.d.). Outbound networking. https://docs.railway.com/networking/outbound-networking
- Brevo. (n.d.). Anonymous email tracking. https://help.brevo.com/hc/en-us/articles/11643306229906
- Railway. (n.d.). Static outbound IPs. https://docs.railway.com/networking/static-outbound-ips
- Brevo. (n.d.). Send a transactional email. https://developers.brevo.com/reference/send-transac-email
- Railway. (n.d.). Infrastructure as Code. https://docs.railway.com/infrastructure-as-code
- Render. (n.d.). Deploy a Node Express app. https://render.com/docs/deploy-node-express-app
- Render. (n.d.). Environment variables and secrets. https://render.com/docs/configure-environment-variables
- Vercel. (n.d.). Vite on Vercel. https://vercel.com/docs/frameworks/frontend/vite


## CampusFix Assistant

The assistant works with built-in guidance and live MySQL data. To enable Gemini for the classroom demo, set `GEMINI_API_KEY` privately on the API service and set `GEMINI_DEMO_ACCOUNT_IDS` and `GEMINI_DEMO_REPORT_IDS` to comma-separated UUIDs of approved adult demo accounts and fictional reports. The default model is `gemini-3.5-flash-lite`. Use an existing free API project and [Google's API terms](https://aistudio.google.com/docs/terms) when selecting data for the demo.

Gemini receives the selected question type, status, public workflow rules and available transitions. Queue counts are eligible only when every counted report is a configured fictional record. No user-entered text, report reference, personal identifier or photo goes to Gemini. Keep the key off the client and out of Git, and use Railway CLI stdin to store it. The API writes only question type and response source to the assistant audit event, alongside normal audit metadata.

For a live check, open a configured fictional report with an approved demo account. Select **Ask about this report** and confirm the status matches the report and the answer says **Gemini explanation**. If the label is **CampusFix guidance**, the backend used its built-in fallback.

Gemini Flash-Lite was activated and tested on 9 December 2026. Railway deployment `f82cbd0b-635e-4d71-9479-c77d0e202357` returned a Gemini explanation for the approved fictional report and built-in guidance for a separate report. See `docs/hosted-verification.json` for the verification record.
