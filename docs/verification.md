# Verification record

29 November 2026, Asia/Manila.

- `npm run check`: passed. ESLint, 28 tests against isolated MySQL, and Vite production build.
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

## External blockers

GitHub CLI authorization succeeded. Source is pushed to https://github.com/AJRadaza/CampusFix and the API confirms the repository is private. GitHub Actions passed lint, the 28-test suite against Linux/MySQL 8.4, the production build and dependency audit: https://github.com/AJRadaza/CampusFix/actions/runs/46234597507. The initial CI account-host mismatch was corrected by creating the isolated test user for the exact connecting host.

No hosted MySQL, Render or Vercel deployment has been created, and production SMTP is not configured. The checked-in hosting files are preparation only. Check actual provider accounts, terms and any costs before resource creation. No subscription or payment was made.

The five-participant study, group member contributions, instructor approval, prototype source link and narrated video require real evidence from the group. The provided worksheets and scripts are preparation, not completed evidence.
