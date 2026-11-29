# Hosting and private source control

Current state: local app and MySQL verified; source pushed to the private repository https://github.com/AJRadaza/CampusFix. Cloud services are not deployed yet. The application requires a persistent MySQL service; a frontend preview by itself is not a working deployment.

## Private GitHub repository

The project repository is private and pushed. The GitHub CI checks pass. For a fresh account or a separate copy, authorize GitHub CLI before creating another repository:

```sh
gh repo create CampusFix --private --source=. --remote=origin --push
```

If that repository name already exists, inspect it before choosing another name or pushing. Keep the repository private until submission. `.env`, `.local`, backups, installed dependencies and build output must stay ignored. Review `git diff --cached` before publishing. Do not simulate group contributions or backdate commits.

## MySQL

Provision MySQL 8.4+ on an approved provider. Create a database with utf8mb4, apply `database/schema.sql` and `database/reference-data.sql` through the migration account, and provision the runtime user using `database/permissions.sql` adapted to the hosting network. Enable certificate verification (`DB_SSL=true`, provider CA where required). The API must not use the migration administrator.

Use private networking or provider firewall restrictions. Provision real staff accounts through an administrator using bcrypt hashes. Demo seeding is intentionally disabled when NODE_ENV=production. Do not expose this Mac's MySQL port to the internet.

## Render API

Deploy the private GitHub repository using `render.yaml` or create a Node web service with build `npm ci --omit=dev` and start `npm start`. The process binds to `0.0.0.0:$PORT`. Set the exact HTTPS frontend URL in `FRONTEND_URL`, database variables and SMTP variables. The health check is `/api/health` and returns 503 when MySQL is unavailable.

The Blueprint requests the free API plan. Check actual availability and plan terms before creating resources. Database hosting is separate and may require payment; no purchase is authorized by this setup guide.

## Vercel frontend

Import the repository with its root directory at the monorepo root. The checked-in configuration builds `client/dist`. Set `VITE_API_URL` to the actual API URL including `/api`, for example `https://your-approved-api-host/api`. This URL is public; no password or third-party key belongs in any VITE_ variable.

Set the API's `FRONTEND_URL` to the exact frontend origin, without a trailing slash. Each preview origin needs a corresponding approved backend CORS origin. Avoid wildcard origins. The SPA rewrite supports opening `/app/...` and `/verify/...` directly.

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

- Render. (n.d.). Deploy a Node Express app. https://render.com/docs/deploy-node-express-app
- Render. (n.d.). Environment variables and secrets. https://render.com/docs/configure-environment-variables
- Vercel. (n.d.). Vite on Vercel. https://vercel.com/docs/frameworks/frontend/vite
