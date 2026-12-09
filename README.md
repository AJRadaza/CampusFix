# CampusFix

Campus facility reporting and maintenance tracking for CTU Argao Campus. React + Vite, Node.js + Express, and MySQL. This is a student project with fictional demonstration records, not an official university service.

## Run the app

Use Node 24 LTS (or Node >=22.12), npm, and MySQL 8.4+. On this Mac, MySQL is already installed and the development database is configured.

```sh
cd "/Users/ajradaza/School/appdev/CampusFix App/CampusFix"
npm ci
npm run dev
```

Open **http://127.0.0.1:5173** in Microsoft Edge. The API runs on **http://localhost:4000/api**. Keep the terminal running. `Ctrl+C` stops the development servers. Backend watch mode watches `server/src` to avoid exhausting file watchers.

Local fictional accounts:

| Role        | Email                      |
| ----------- | -------------------------- |
| Reporter    | reporter@campusfix.test    |
| Coordinator | coordinator@campusfix.test |
| Maintenance | maintenance@campusfix.test |

The generated local password is in **`.local/demo-accounts.txt`**, readable only by your macOS account and ignored by Git. Do not publish it. Registration creates a Reporter account. A coordinator can use **Staff accounts** to give a registered teammate Maintenance access or switch them back to Reporter after their open assignments are cleared.

Sessions stay in browser memory and expire after two hours. Refreshing or closing the tab signs out the user. This is deliberate for shared devices; it also means a refresh loses unsaved form state.

## A fresh development machine

1. Install Node and MySQL from official sources. Start MySQL.
2. Run `npm ci` at the repository root.
3. Create a MySQL database named `campusfix`, using `utf8mb4`.
4. Apply `database/schema.sql` and the SQL files in `database/migrations/` in order with a migration administrator, then apply `database/reference-data.sql`. `npm run db:migrate` applies the schema and migrations when database administrator access is configured.
5. Create a separate runtime account with the grants in `database/permissions.sql` and grant it `SELECT, INSERT` on `campusfix.report_progress_photos` and `SELECT, INSERT, UPDATE, DELETE` on `campusfix.user_avatars`. Substitute your own generated password in a private session. Do not commit it.
6. Copy `server/.env.example` to `server/.env` and fill in the runtime account. Leave `DEMO_SEED=false` for production.
7. For local fictional data, set `DEMO_SEED=true` and a new `DEMO_PASSWORD` of at least 12 characters. Set `DB_ADMIN_USER` / `DB_ADMIN_PASSWORD` in your environment, then run `npm run db:seed`.
8. Run `npm run dev`.

`scripts/bootstrap-local.js` is a convenience for a **new Homebrew MySQL installation on macOS only**. It secures the new local root account, applies the schema and saves generated credentials under `.local/`. Do not run it against an existing installation. This Mac has already completed that setup.

## Checks

```sh
npm run lint
npm test
npm run build
npm run format
```

Tests create a fresh `campusfix_test_<random>` database and a least-privilege temporary account, exercise the real API against MySQL, and remove only those temporary resources. The wrapper uses `.local/mysql-admin.json` on this Mac or `DB_ADMIN_USER` and `DB_ADMIN_PASSWORD` elsewhere. It never runs tests in the app database. Do not change tests to point directly to production.

## Team

Arianne Jay Radaza — project manager/backend; Jesrelle Enolpe — UI/UX; Loui Canja — frontend; Justine Villan — database. Assigned roles and individual evidence drafts are in `docs/team.md` and `docs/contributions/`.

## Code map

```text
client/src/
  components/      Shared controls, navigation and page layout
  context/         In-memory authentication state
  lib/             API client, formatting and shared UI helpers
  pages/           Landing, authentication and role-specific screens
  styles.css       Design tokens and responsive styles
shared/            Public workflow/status metadata used by UI and API
server/src/
  config/          Environment loading and MySQL pool
  middleware/      Authentication, authorization and safe errors
  repositories/    Database reads and append-only audit writes
  routes/          HTTP validation and API endpoints
  services/        Workflow rules, event recording, photos and mail
server/test/       Integration and permission tests
database/          Schema, reference data and runtime grants
scripts/           Migration, seed, isolated tests and restore verification
docs/              Report, API guide, design evidence and submission checklist
```

Routes validate input with Zod. Repositories use parameterized MySQL queries. Services enforce business rules. Report mutations, history, audit entries and notifications commit in one transaction. Version checks and row locks reject conflicting edits. Photos are re-encoded with Sharp, stripped of metadata, and served through authenticated endpoints.

## Editable database ERD

Open [CampusFix-ERD.drawio](docs/diagrams/CampusFix-ERD.drawio) in diagrams.net using **File → Open from → Device**, or import it into an existing diagram using **File → Import from → Device**. The baseline diagram contains the 12 tables, 70 columns and 17 foreign keys from `database/schema.sql`, including keys, SQL types, nullable fields and crow's-foot cardinalities. Tables and their field labels remain editable. The legend explains ENUM values, the composite location uniqueness constraint and the optional single report photo. The progress-photo migration adds `report_progress_photos` with an optional one-to-one link to `status_history.id`.

Regenerate it after schema changes with `python3 scripts/build-erd.py`. The generator uses only Python's standard library and does not read database records or credentials. Its layout and count checks intentionally fail if the table set changes, prompting a layout review.

## DBMS subject hand-in

[CampusFix-DBMS-Deliverables.zip](docs/CampusFix-DBMS-Deliverables.zip) contains the editable ERD, a PDF with normalization reasoning and the full dictionary, a standalone schema/sample-data SQL file, runtime grant template, verification queries, backup procedure and actual check results. Its SQL creates `campusfix_dbms_demo`, a separate demonstration database. Sample users are inactive and authentication fixtures are expired; the package contains no hosted account credentials.

Sources are in `docs/dbms/`. With Python's ReportLab, Pillow and pypdf dependencies available, run `python3 scripts/build-dbms-deliverables.py`, then `node scripts/verify-dbms-deliverables.js`, then rebuild the PDF to include the new evidence. The verifier is limited to local MySQL and creates/removes only randomly named verification databases and its own temporary runtime account. CI also checks the submission SQL against MySQL 8.4.

## Workflow

Submitted → Under Review → Assigned → In Progress → Resolved → Closed.

Needs Information returns to Submitted after reporter correction. Coordinators may reject a report under review. Reporters may cancel before assignment. Maintenance personnel can update only assigned work. A coordinator must verify a resolved repair before closing it. Closed, rejected and cancelled records are final in this release. While work is In Progress, the assigned technician can attach a progress photo under **Next action**. Notes are optional with a photo and appear as its caption. Users with report access can open the photo from its timeline entry.

## Password reset

Set `MAIL_PROVIDER=brevo`, `BREVO_API_KEY` and a verified `MAIL_FROM` for HTTPS delivery on Railway Free/Trial. These plans block SMTP. The optional SMTP adapter remains available on hosts that permit it; use `MAIL_PROVIDER=smtp` and the SMTP variables. Locally, reset messages are written to ignored `.local/mail/` files, never returned by the API. Tokens are hashed in MySQL, expire after 20 minutes and can be used once. Resetting the password revokes existing sessions. The public response does not reveal account existence. Without a working production email provider, contact-assisted recovery is required; do not claim email delivery is configured.

## Backup and restore

```sh
node scripts/backup-restore.js
```

Requires official `mysql` and `mysqldump` clients and the local migration account. Dumps remain in ignored `backups/`. The script restores into a fresh isolated database, compares hashes of all rows in all tables, records `docs/backup-restore-evidence.json`, and removes the temporary restore database. It never overwrites the working database. Encrypt and restrict off-device backups before a real rollout.

## Deployment

See `docs/deployment.md`. The API and private MySQL are deployed on Railway; `.railway/railway.ts` and `Dockerfile` define API configuration. `render.yaml` remains an alternative. `vercel.json` defines the frontend. Hosted role-workflow evidence is in `docs/hosted-verification.json`. Frontend: https://campusfix-ajradaza.vercel.app. API health: https://campusfix-api-production.up.railway.app/api/health. The frontend is claimed in the CampusFix Hobby workspace. Future Git pushes do not deploy automatically; follow the deployment guide. Hosting uses free/trial resources with finite credits; no paid plan or payment method was added.

Hosted fictional assessment credentials are in the ignored, owner-readable `.local/hosted-demo-accounts.txt`. They differ from the local demo credentials. Do not commit or include that file in submission recordings.

## Evidence and submission

Start at `docs/submission-checklist.md` and `docs/verification.md`. The report records implementation evidence, assumptions, risks and remaining work. Human research, usability measurements, instructor approval, group member contributions and a narrated demo cannot be inferred from automated tests.

## Assets and assistance

The existing CampusFix preview supplied the original logo mark and visual direction. `client/public/logo.svg` embeds the mark from that reference without redesigning it; it has the reference image's resolution. Replace it with the original vector export when available. The campus illustration is a code-native SVG. Lucide supplies interface icons. Fonts use Google Fonts with system fallbacks. OpenAI Codex assisted with implementation, testing and documentation; the group must review, understand and disclose that assistance.
