# Submission status

Updated 29 November 2026. A checked implementation item is supported by local evidence; it does not imply cloud deployment or instructor acceptance.

## Implemented and locally verified

- [x] React + Vite frontend, Express REST API and real MySQL database
- [x] Registration, login, logout and one-time password reset logic
- [x] Reporter, coordinator and maintenance permissions enforced on the server
- [x] Create, read, edit and cancel reports with validated input
- [x] Connected workflow with correction and rejection paths, visible history and version checks
- [x] In-app notifications, staff queue, search, status/category filters and pagination
- [x] Staff-assisted reporting and a documented paper fallback
- [x] Equipment records and maintenance history
- [x] Audit trail for login, record access, changes and export
- [x] Summary analytics and CSV export
- [x] QR verification of coordinator-closed requests with minimal public fields
- [x] Optional image uploads with re-encoding and metadata removal
- [x] Twelve related tables, constraints, reference data and ERD
- [x] Runtime database account restricted by table, append-only audit/history permissions
- [x] Real backup and isolated restore, with matching content in all 12 tables
- [x] Backend integration tests and production frontend build
- [x] Microsoft Edge check of sign-in, submission, feedback and cancellation
- [x] Architecture/API/design/ethics/risk/traceability documentation

## Required before calling the final project complete

- [ ] Confirm instructor approval for CampusFix replacing the default registrar scenario
- [x] Authorize GitHub access and push to a **private** repository; record URL
- [ ] Provision approved hosted MySQL and verify TLS/firewall/runtime grants
- [ ] Deploy and test the complete frontend/API/database system; record both live URLs
- [ ] Configure SMTP and verify delivery and reset in an actual test inbox
- [ ] Conduct usability testing with at least five real participants, including one non-technical participant
- [ ] Record actual success, time, errors and satisfaction for three tasks; document resulting changes
- [ ] Supply group names/roles and genuine contributions, with one signed-off page per member
- [ ] Record a 3-5 minute narrated backup demo using the deployed version
- [ ] Add actual prototype/Figma link or approved screenshot export
- [ ] Replace the logo's screenshot-based source with the original high-resolution asset if available
- [ ] Group members review code and documentation, rehearse explanations and disclose AI assistance
- [ ] Check final instructor dates/rubric against the PDF's proposed defaults

Frontend URL: pending deployment.
Backend URL: pending deployment.
Private repository URL: https://github.com/AJRadaza/CampusFix (private).
Prototype URL: pending verified source link.

## Demonstration trace

1. Reporter signs in and submits a fictional issue.
2. In Edge Network tools, show POST /api/reports and the 201 response.
3. Coordinator opens the report, begins review and assigns maintenance.
4. Assigned maintenance person starts work and records repair notes, then submits Resolved.
5. Coordinator verifies and closes the report.
6. Reporter opens the timeline and notifications.
7. Show the matching report row, append-only history and audit entries in MySQL.
8. Open the closed report's QR link in another session and show that names and descriptions are absent.

Use only fictional data and keep credentials/reset tokens out of the recording.
