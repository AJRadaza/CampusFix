# Verification record

29 November 2026, Asia/Manila.

- `npm run check`: passed. ESLint, 32 tests against isolated MySQL, and Vite production build.
- `npm audit --omit=dev --audit-level=high`: 0 known vulnerabilities returned by npm's advisory service.
- `GET /api/health`: 200, database connected.
- Frontend root: HTTP 200 at `http://127.0.0.1:5173/`.
- Edge desktop: existing-account login, reporter dashboard, submission, success feedback, history and cancellation verified using fictional local data.
- Edge responsive emulation: sign-in layout visually inspected at 390 CSS pixels. Other mobile flows still need the human usability study.
- Backup: restored into a fresh isolated database; canonical contents of all 12 tables matched. See `backup-restore-evidence.json`.
- PDF: 15 pages rendered and visually reviewed, with full-size inspection of dense diagram/table pages.
- Presentation: 10 slides rendered and inspected individually; PPTX passed package/layout/import validation. It has not been tested in Microsoft PowerPoint.
- Schema metadata: 70 columns and 17 foreign-key relationships exported to the data dictionary and complete ERD.
- Generated local passwords and backups are excluded from Git; staged-source scan passed.
- Local commit: attributed to Codex, not a fictitious group member. Team contributions remain pending.

## Hosting and source control

GitHub CLI authorization succeeded. Source is pushed to https://github.com/AJRadaza/CampusFix and the API confirms the repository is private. GitHub Actions passed lint, the 32-test suite against Linux/MySQL 8.4, the production build and dependency audit: https://github.com/AJRadaza/CampusFix/actions/runs/46243700103. The initial CI account-host mismatch was corrected by creating the isolated test user for the exact connecting host.

Railway API and private MySQL 8.4 are deployed. Hosted verification authenticated all three roles, created a fictional request, completed review/assignment/repair/closure, confirmed six timeline entries and notifications, checked public QR privacy, and verified session revocation. See `hosted-verification.json`. A controlled database restart preserved the closed test report and applied a 128 MiB buffer pool with one instance and 30 maximum connections; API health remained connected afterwards. Runtime grants were inspected: no schema privileges and no audit/history updates or deletes. MySQL has no public TCP endpoint; service traffic uses the encrypted Railway private network.

The Vercel frontend was claimed into the CampusFix Hobby workspace and assigned https://campusfix-ajradaza.vercel.app. Edge verified its landing page, hosted login, reporter dashboard and form rendering. Edge also verified the public QR page and protected-route refresh requiring sign-in. The native automation surface stopped exposing reliable select-control updates during the hosted report form check; do not count that as a completed browser submission. Report submission and the full hosted role workflow were verified through HTTPS API calls. The API allows the final frontend origin exactly and rejects an unapproved origin. The frontend privacy update was redeployed through the authorized Vercel CLI and opened in Edge InPrivate without Vercel authentication. Brevo Free is configured in Railway with a verified sender and one verified Railway outbound IP authorized while API IP blocking remains enabled. A real test email arrived in the approved Gmail inbox; its link opened the hosted reset form. HTTPS API checks confirmed successful reset, rejected replay, revoked the previous session, rejected the old password and accepted the new password. Anonymous transactional tracking was enabled and checked after reloading for future messages. See `email-verification.json`. No payment method or paid plan was added. Railway credits are finite.

The five-participant study, group member contributions, instructor approval, prototype source link and narrated video require real evidence from the group. The provided worksheets and scripts are preparation, not completed evidence.
