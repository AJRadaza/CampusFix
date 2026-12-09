# CampusFix REST API

Base URL: `http://localhost:4000/api` locally. JSON requests/responses except photo bytes and CSV downloads. Protected endpoints require `Authorization: Bearer <session-token>`. Tokens are returned only by successful login/registration, stay in browser memory, and expire after two hours. The server stores only a SHA-256 token hash.

Roles: **R** reporter, **C** coordinator, **M** maintenance. Ownership/assignment checks also apply. A disallowed role returns 403; inaccessible report IDs return 404 to avoid revealing record existence.

| Method | Path                     | Access                  | Behavior                                               |
| ------ | ------------------------ | ----------------------- | ------------------------------------------------------ |
| GET    | /health                  | Public                  | Database connectivity, 200 or 503                      |
| POST   | /auth/register           | Public, rate limited    | Name, email, password, consent; always creates R       |
| POST   | /auth/login              | Public, rate limited    | Returns token, expiry and safe user data               |
| GET    | /auth/me                 | R C M                   | Current account                                        |
| POST   | /auth/logout             | R C M                   | Deletes this session, 204                              |
| POST   | /auth/forgot-password    | Public, rate limited    | Neutral recovery message                               |
| POST   | /auth/reset-password     | Public, rate limited    | One-time token, new password, revokes sessions         |
| GET    | /auth/avatar             | Signed-in owner         | Private profile JPEG or 204 if absent                  |
| PATCH  | /auth/avatar             | Signed-in owner         | Save an image or remove it with `{ "photo": null }`   |
| PATCH  | /auth/profile            | R C M                   | Update own name only                                   |
| GET    | /catalog                 | R C M                   | Four categories and campus locations                   |
| GET    | /staff                   | C                       | Active/inactive names and role directory               |
| POST   | /staff/accounts/lookup   | C                       | Find an active Reporter or Maintenance account by exact email |
| PATCH  | /staff/accounts/:id/role | C                       | Switch between Reporter and Maintenance |
| GET    | /reports                 | R C M                   | Authorized scope, search/status/category/page          |
| POST   | /reports                 | R C                     | Create; C may assist an existing reporter              |
| GET    | /reports/:id             | Owner, C, assigned M    | Details and visible history; audit access              |
| PATCH  | /reports/:id             | Owner before assignment | Edit Submitted or Needs Information                    |
| POST   | /reports/:id/transitions | State/role dependent    | Versioned workflow update with note                    |
| GET    | /reports/:id/history/:eventId/photo | Owner, C, assigned M | Private progress JPEG from one timeline event |
| GET    | /reports/:id/photo       | Owner, C, assigned M    | Re-encoded JPEG, audited access                        |
| GET    | /equipment               | R C M                   | Asset tags, category, location and condition           |
| POST   | /equipment               | C                       | Add an equipment record                                |
| GET    | /equipment/:id/history   | C M                     | Equipment maintenance history                          |
| GET    | /notifications           | R C M                   | Own latest 100 notifications                           |
| PATCH  | /notifications/read      | R C M                   | Mark own notifications read, 204                       |
| GET    | /summary                 | R C M                   | Scoped status/category/week counts, close-time average |
| GET    | /export                  | C                       | CSV, latest 10,000 records, formula-safe cells         |
| GET    | /audit                   | C                       | Latest audit entries, 50/page                          |
| GET    | /assistant               | R C M                   | Up to 20 accessible reports and demo availability      |
| POST   | /assistant               | R C M, rate limited     | Live status, next steps or scoped counts and guidance  |
| GET    | /verify/:id              | Public, rate limited    | Closed record only, minimal fields                     |

## Registration example

```json
{
  "name": "Fictional Reporter",
  "email": "reporter@example.test",
  "password": "<12-72 UTF-8 bytes>",
  "consent": true
}
```

201 response: `{ "token": "<opaque-session-token>", "expiresAt": "<ISO-8601>", "user": { "id":"<uuid>", "name":"Fictional Reporter", "email":"reporter@example.test", "role":"reporter" } }`.

Unknown role fields are rejected. Passwords require 12-72 characters and at most 72 UTF-8 bytes because bcrypt has a byte limit.

## Submit and trace one request

```http
POST /api/reports
Authorization: Bearer <session-token>
Content-Type: application/json
```

```json
{
  "title": "Flickering workshop light",
  "description": "The light beside the workshop entrance keeps flickering.",
  "categoryId": "electrical",
  "locationId": "<catalog-location-uuid>",
  "equipmentId": null
}
```

Optional `photo`: JPEG/PNG/WebP data URL, <=2 MB decoded and <=16 megapixels. Server re-encodes to JPEG at <=1280 px per side and strips metadata. C may add `assisted:true, reporterId:"<existing-reporter-uuid>"`. Other roles cannot impersonate a reporter.

201 response: `{ "id":"<uuid>", "reference":"CF-<random>", "reporter_id":"<uuid>" }`.

The database transaction inserts reports, status_history, audit_logs and notifications. GET /reports/:id then returns `{report,history}`. The assigned technician or coordinator's next action updates status, increments version and appends events in one transaction. Reporter notifications reference the same report ID.

## Workflow example

```json
{
  "status": "Assigned",
  "note": "Please inspect the fixture near the entrance.",
  "assigneeId": "<maintenance-user-uuid>",
  "priority": "High",
  "version": 2
}
```

POST /reports/:id/transitions returns 200 with a plain-language message. Only C can assign or change priority. M can move Assigned to In Progress, save an In Progress note, and submit Resolved. C verifies Resolved to Closed or returns it to In Progress. Exceptions are Needs Information, Rejected and Cancelled. Invalid transitions or a stale version return 409. All actions require a note of 5-2,000 characters.

PATCH /reports/:id takes title, description, categoryId, locationId, optional equipmentId/photo, and the current version. It preserves existing photos unless a replacement is supplied.

## Filtering and exports

`GET /reports?search=light&status=Submitted&category=electrical&page=1` uses parameterized queries and 20-row pages, sorted newest first. All filters combine. GET /summary uses the caller's report scope. GET /export excludes account emails and names, but descriptions are also omitted to minimize disclosure. Exports include title and room; coordinators must handle them as internal project data.

## Errors

`{ "message": "Plain-language explanation.", "requestId": "<optional-correlation-id>" }`.

400 invalid input, 401 missing/expired session, 403 forbidden role/origin, 404 missing or inaccessible record, 409 duplicate/stale/invalid transition, 413 oversized body, 429 rate limit, 500 unexpected failure. Stack traces, SQL text and credentials are never returned. Health returns 503 for database downtime. Clients must show an error rather than assume an unsaved report exists.


## Assistant
GET /assistant accepts an optional `reportId` to prioritize a report opened from its detail page.
POST /assistant accepts `{ "question": "status", "reportId": "<uuid>" }`, the same shape with `"next"`, or `{ "question": "summary" }`.
The response includes `facts` from MySQL, `checkedAt`, `explanation` and `source` (`gemini` or `campusfix`).
The existing report access rules determine visibility. The maintenance summary counts assignments. Inaccessible report IDs return 404.


## Maintenance photo updates

The assigned maintenance account can post an image to `POST /reports/:id/transitions`
with `status: "In Progress"` and the current `version`. The report must already
be In Progress. Send `photo` as a JPEG, PNG or WebP data URL up to 2 MB decoded
and 16 megapixels. The optional `note` becomes the caption.

A photo update advances the report version, adds a timeline entry, and notifies the
same people as a status update. The report stays In Progress. Each entry retains its
own re-encoded JPEG. The report detail response indicates attachments with
`history[].has_photo`. Download the JPEG from
`GET /reports/:id/history/:eventId/photo` with an authorized session.


## Staff account roles

Register normally to create a Reporter account. Coordinators can look up the
registered email using `POST /staff/accounts/lookup` with `{ "email": "tech@example.test" }`.
Set the new role on `PATCH /staff/accounts/:id/role` with
`{ "role": "maintenance", "expectedRole": "reporter" }` or the reverse.
The expected role protects against stale changes. Maintenance accounts with open
assignments must have the work reassigned or closed before they can switch to Reporter.
A successful change is audited and revokes the account's active sessions. Only a
database administrator can manage Coordinator roles.
