"""Create individual, plain-language DBMS hand-in files from the actual schema.

Run with the bundled PDF Python runtime. Existing SQL and ERD files are preserved;
this script does not connect to or change any database.
"""

from __future__ import annotations

import hashlib
import json
import re
import runpy
import shutil
from html import escape
from pathlib import Path

from pypdf import PdfReader, PdfWriter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle, PageBreak


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs' / 'dbms-individual'
OUT.mkdir(parents=True, exist_ok=True)
MODEL = runpy.run_path(str(ROOT / 'scripts' / 'build-erd.py'))
TABLES, FKS = MODEL['TABLES'], MODEL['FOREIGN_KEYS']
GREEN = colors.HexColor('#275d49')
INK = colors.HexColor('#263e35')
MUTED = colors.HexColor('#5d7265')
WIDTH = A4[0] - 84
STYLES = {
    'title': ParagraphStyle('title', fontName='Helvetica-Bold', fontSize=23, leading=27, textColor=GREEN, spaceAfter=12),
    'heading': ParagraphStyle('heading', fontName='Helvetica-Bold', fontSize=12, leading=16, textColor=GREEN, spaceBefore=9, spaceAfter=6, keepWithNext=True),
    'body': ParagraphStyle('body', fontName='Helvetica', fontSize=10.3, leading=14.5, textColor=INK, spaceAfter=9),
    'cell': ParagraphStyle('cell', fontName='Helvetica', fontSize=8.6, leading=11.2, textColor=INK),
    'small': ParagraphStyle('small', fontName='Helvetica', fontSize=8.5, leading=11.7, textColor=MUTED, spaceAfter=7),
}


def p(text, style='body'):
    return Paragraph(text, STYLES[style])


def text(value):
    return escape(str(value))


def title(name, intro):
    return [p('CampusFix', 'small'), p(name, 'title'), p(intro)]


def heading(name):
    return p(name, 'heading')


def table(headers, rows, widths):
    data = [[p('<b>' + text(v) + '</b>', 'cell') for v in headers]]
    data += [[p(str(v), 'cell') for v in row] for row in rows]
    result = Table(data, colWidths=widths, repeatRows=1, hAlign='LEFT')
    result.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#eaf0e4')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f7f9f6')]),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LINEBELOW', (0, 0), (-1, -1), 0.35, colors.HexColor('#c7d4c0')),
        ('LEFTPADDING', (0, 0), (-1, -1), 7), ('RIGHTPADDING', (0, 0), (-1, -1), 7),
        ('TOPPADDING', (0, 0), (-1, -1), 6), ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
    ]))
    return result


def write_pdf(filename, story, label):
    def footer(canvas, doc):
        canvas.setStrokeColor(colors.HexColor('#c7d4c0'))
        canvas.line(42, 34, A4[0]-42, 34)
        canvas.setFillColor(MUTED)
        canvas.setFont('Helvetica', 8)
        canvas.drawString(42, 22, 'CampusFix | ' + label + ' | 3 December 2026')
        canvas.drawRightString(A4[0]-42, 22, str(doc.page))
    path = OUT / filename
    SimpleDocTemplate(str(path), pagesize=A4, rightMargin=42, leftMargin=42,
                      topMargin=36, bottomMargin=48, title='CampusFix - ' + label,
                      author='CampusFix project group').build(story, onFirstPage=footer, onLaterPages=footer)
    return path


PURPOSES = {
    'roles': 'Defines the three account roles: reporter, coordinator and maintenance.',
    'users': 'Stores each account and links it to one role.',
    'categories': 'Lists the maintenance categories used to classify reports and equipment.',
    'locations': 'Identifies a campus location using its building and room.',
    'equipment': 'Keeps the asset register, including each asset\'s tag, location and condition.',
    'reports': 'Stores each reported problem, who filed it, where it happened and its current progress.',
    'status_history': 'Records each step in a report\'s timeline, including who made the change.',
    'notifications': 'Stores messages for users and whether they have read them.',
    'audit_logs': 'Records system activity so important actions can be reviewed later.',
    'sessions': 'Tracks signed-in sessions using a hash of each session token.',
    'password_resets': 'Tracks password-reset requests, their expiry and whether they were used.',
    'report_photos': 'Stores one optional photo for each report.',
}

MEANINGS = {
    'roles': {'id': 'Role identifier used by the application.', 'label': 'Readable role name shown to users.'},
    'users': {'id': 'Unique account identifier.', 'role_id': 'Role assigned to this account.', 'name': 'Account holder\'s display name.', 'email': 'Email address used to sign in.', 'password_hash': 'bcrypt password hash; the original password is not stored.', 'active': 'Whether the account is allowed to sign in.', 'consent_at': 'When the account\'s privacy consent was recorded.', 'created_at': 'When the account was created.'},
    'categories': {'id': 'Category identifier used in related records.', 'name': 'Readable category name, such as Electrical or ICT.'},
    'locations': {'id': 'Unique campus-location identifier.', 'building': 'Building name. Together with room, identifies one location.', 'room': 'Room or area within the building.'},
    'equipment': {'id': 'Unique equipment identifier.', 'asset_tag': 'Unique tag used to identify a campus asset.', 'name': 'Readable equipment name.', 'category_id': 'Maintenance category in the asset register.', 'location_id': 'Location recorded in the asset register.', 'condition_label': 'Current recorded condition of the equipment.', 'created_at': 'When the equipment record was added.'},
    'reports': {'id': 'Unique internal report identifier.', 'reference': 'Readable report reference used for tracking.', 'reporter_id': 'Person whose problem is being reported.', 'created_by': 'Account that submitted the form; may differ from the reporter for assisted reporting.', 'category_id': 'Category of the incident when it was filed.', 'location_id': 'Location of the incident when it was filed.', 'equipment_id': 'Affected equipment, if the problem concerns a registered asset.', 'title': 'Short description of the problem.', 'description': 'Details needed to understand and address the problem.', 'priority': 'Urgency assigned to the report.', 'status': 'Current stage of the maintenance workflow.', 'assignee_id': 'Maintenance account responsible for the work, once assigned.', 'assisted': 'Whether a staff member filed the report on someone else\'s behalf.', 'version': 'Revision number used to detect conflicting updates.', 'created_at': 'When the report was submitted.', 'updated_at': 'When the report was last changed.'},
    'status_history': {'event_order': 'Unique sequence number for ordering timeline events, including events with the same time.', 'id': 'Unique timeline-event identifier.', 'report_id': 'Report whose progress changed.', 'actor_id': 'Account that made the change.', 'from_status': 'Previous status; empty for the first event.', 'to_status': 'Status reached by this event.', 'note': 'Explanation or maintenance note for the change.', 'created_at': 'When the timeline event was recorded.'},
    'notifications': {'id': 'Unique notification identifier.', 'user_id': 'Account receiving the message.', 'report_id': 'Related report, if the message concerns a report.', 'message': 'Text shown to the recipient.', 'read_at': 'When the recipient read the message; empty means unread.', 'created_at': 'When the notification was created.'},
    'audit_logs': {'id': 'Unique audit-event identifier.', 'actor_id': 'Account responsible, if known; may be empty for a system or failed sign-in event.', 'action': 'Name of the action that occurred.', 'entity_type': 'Kind of record involved, such as a report.', 'entity_id': 'Identifier of the record involved. This is a general reference, not a declared foreign key.', 'details': 'Structured action metadata. Passwords and reset links must not be placed here.', 'created_at': 'When the action was recorded.'},
    'sessions': {'token_hash': 'SHA-256 hash of the session token; the raw bearer token is not stored here.', 'user_id': 'Account signed in through this session.', 'expires_at': 'Time after which the session is no longer valid.', 'created_at': 'When the session was created.'},
    'password_resets': {'token_hash': 'SHA-256 hash of the reset token; the original reset link is not stored here.', 'user_id': 'Account requesting a password reset.', 'expires_at': 'Time after which the reset request is no longer valid.', 'used_at': 'When the reset was completed; empty until it is used.'},
    'report_photos': {'report_id': 'Report owning the photo. The primary key limits the report to one stored photo.', 'image_data': 'JPEG image bytes after the server re-encodes the upload and removes source metadata.', 'created_at': 'When the photo was stored.'},
}
assert sum(len(v) for v in MEANINGS.values()) == 70


# 1. A viewable ERD and the original editable diagram, each in its own file.
shutil.copyfile(ROOT / 'docs/diagrams/CampusFix-ERD.drawio', OUT / '01-CampusFix-ERD.drawio')
old_pdf = PdfReader(ROOT / 'docs/dbms/02-CampusFix-DBMS-Deliverables.pdf')
writer = PdfWriter()
writer.add_page(old_pdf.pages[-1])
writer.add_metadata({'/Title': 'CampusFix - Entity Relationship Diagram', '/Author': 'CampusFix project group'})
with (OUT / '01-CampusFix-ERD.pdf').open('wb') as stream:
    writer.write(stream)


# 2. A dictionary with an explanation of every field, not only SQL abbreviations.
story = []
groups = [['roles', 'users'], ['sessions', 'password_resets'], ['categories', 'locations', 'equipment'],
          ['reports'], ['status_history', 'notifications'], ['audit_logs', 'report_photos']]
for page_number, group in enumerate(groups, 1):
    story += title('Data dictionary' if page_number == 1 else 'Data dictionary, continued',
                   'This guide explains what each field stores and how it connects to the rest of CampusFix.' if page_number == 1
                   else ['Accounts', 'Sign-in and account recovery', 'Categories, locations and assets', 'Maintenance reports', 'Progress updates and messages', 'Audit records and report photos'][page_number-1])
    if page_number == 1:
        story.append(p('<b>Reading the tables:</b> PK identifies a row; FK links to another table; UQ prevents duplicates. Required means the field cannot be NULL. BOOLEAN is stored by MySQL as TINYINT(1).', 'small'))
    for name in group:
        story += [heading(name), p(PURPOSES[name], 'small')]
        rows = []
        for field in TABLES[name]:
            n = field['name']
            dtype = {'condition_label': 'ENUM E1', 'priority': 'ENUM E2', 'status': 'ENUM E3'}.get(n, field['type'])
            flags = [flag for flag, yes in [('PK', field['pk']), ('FK', field['fk']), ('UQ', field['uq'])] if yes]
            flags += ['UQ pair'] if field['composite'] else []
            rules = ('Optional' if field['nullable'] else 'Required') + ('<br/>' + ', '.join(flags) if flags else '')
            detail = text(MEANINGS[name][n])
            target = next((parent+'.'+key for child, column, parent, key in FKS if child == name and column == n), None)
            if target:
                detail += '<br/><b>Links to:</b> ' + text(target) + '.'
            default = re.search(r"DEFAULT\s+('.*?'|\S+)", field['constraints'])
            if default:
                detail += '<br/><b>Default:</b> ' + text(default[1]) + '.'
            if field['ai']:
                detail += '<br/>Assigned automatically by MySQL.'
            if 'ON UPDATE' in field['constraints']:
                detail += ' Automatically refreshed on an update.'
            rows.append([text(n), text(dtype), rules, detail])
        story += [table(['Field', 'SQL type', 'Rules', 'What it means'], rows, [94, 85, 63, WIDTH-242]), Spacer(1, 6)]
    if 'equipment' in group:
        story.append(p('<b>E1 condition:</b> Operational, Needs attention, Out of service. The UQ pair on locations means building and room are unique together; neither is unique on its own.', 'small'))
    if 'reports' in group:
        story.append(p('<b>E2 priority:</b> Low, Normal, High.<br/><b>E3 status:</b> Submitted, Under Review, Needs Information, Assigned, In Progress, Resolved, Closed, Rejected, Cancelled.', 'small'))
    if page_number == 6:
        story.append(p('Times are stored in UTC and displayed in Asia/Manila. Password and token hashes are sensitive and are excluded from normal record responses. Source: database/schema.sql and the implemented API.', 'small'))
    if page_number < len(groups):
        story.append(PageBreak())
write_pdf('02-CampusFix-Data-Dictionary.pdf', story, 'Data dictionary')


# 3. Explain normalization using the actual design, with its assumptions stated.
story = title('Normalized database design', 'CampusFix separates accounts, assets and maintenance work so a change can be made in one place without losing a report\'s history.')
story += [heading('First normal form: one fact in each field'),
          p('Each row represents one account, asset, report or event. A report does not have columns such as status_1, status_2 and status_3. Each change gets its own row in status_history. Notifications also have their own rows.'),
          heading('Second normal form: facts depend on the whole key'),
          p('Every table has a single-column primary key. Its descriptive fields belong to that record. Locations also have a unique building-and-room pair: a room name alone is not enough because different buildings can have the same room number.'),
          heading('Third normal form: keep descriptions with their own records'),
          p('A report stores reporter_id rather than another copy of the reporter\'s name and email. It stores category_id rather than a repeated category name. Users point to roles, while equipment and reports point to locations and categories. This keeps names and labels in the tables that own them.'),
          heading('Why a report and an asset both have a location'),
          p('These fields describe different facts. The report records where the incident happened when it was filed. The asset register records the equipment\'s catalog location. Selecting equipment requires matching category and location when creating or editing a report, but later asset changes do not rewrite old reports. This distinction is part of the 3NF reasoning. If report locations were instead meant to copy the asset\'s current location forever, the design would need to change.'),
          heading('Current status and the timeline'),
          p('reports.status keeps the current workflow stage for quick queue lookups. status_history keeps the full sequence of changes. The API changes both in one transaction so they stay consistent. This is a deliberate current-state summary alongside the event history.'),
          p('The audit JSON field holds action metadata, not a second list of users, reports or other business records. The design is described here under these stated meanings of the fields.', 'small'), PageBreak()]
story += title('Keys and record identity', 'A primary key identifies a row. A second unique key lets the database reject duplicates in fields that must also identify a record.')
alternate = {'roles': 'label', 'users': 'email', 'categories': 'name', 'locations': '(building, room), together', 'equipment': 'asset_tag', 'reports': 'reference', 'status_history': 'event_order'}
rows = []
for name, fields in TABLES.items():
    pk = next(f['name'] for f in fields if f['pk'])
    rows.append([name, pk, alternate.get(name, 'None declared')])
story += [table(['Table', 'Primary key', 'Other unique key'], rows, [140, 120, WIDTH-260]),
          heading('Examples of what determines what'),
          p('users.id or users.email identifies the account\'s name, role and account settings. equipment.id or asset_tag identifies an asset\'s catalog information. reports.id or reference identifies an incident. A status-history event has its own ID and unique sequence number, so several events can belong to the same report.'),
          heading('The SQL definition'),
          p('03-CampusFix-Schema.sql contains the exact table definitions from the application, including all 70 columns. It selects a separate demonstration database named campusfix_dbms_demo and creates the tables without adding sample rows. The sample-data SQL can also be used on its own.'), PageBreak()]
story += title('Relationships and constraints', 'The schema has 17 foreign keys. They prevent a record from referring to a parent record that does not exist.')
story.append(table(['Foreign key', 'References', 'Can be empty?'], [
    [text(child+'.'+column), text(parent+'.'+key), 'Yes' if next(f for f in TABLES[child] if f['name']==column)['nullable'] else 'No']
    for child, column, parent, key in FKS
], [215, 180, WIDTH-395]))
story += [heading('Other rules enforced by MySQL'),
          p('NOT NULL requires a value. Unique constraints prevent repeated emails, asset tags, report references and the other alternate keys above. ENUM limits report priority, report status and equipment condition to the declared choices. report_photos.report_id is both a primary key and a foreign key, allowing at most one stored photo per report. No cascading delete is configured.'),
          p('The API handles rules that depend on the person or workflow: who may view a report, which staff member may change it, and which status transitions are allowed. A foreign key to users proves that an account exists; it does not by itself prove that the account has the correct role.', 'small')]
write_pdf('03-CampusFix-Normalized-Schema.pdf', story, 'Normalized schema')
schema_prefix = '-- CampusFix schema only. MySQL 8.4+. Separate demonstration database.\nCREATE DATABASE IF NOT EXISTS campusfix_dbms_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\nUSE campusfix_dbms_demo;\nSET NAMES utf8mb4;\nSET time_zone = \'+00:00\';\nSET SESSION default_storage_engine = \'InnoDB\';\nSET SESSION sql_mode = \'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION\';\n\n'
(OUT / '03-CampusFix-Schema.sql').write_text(schema_prefix + (ROOT / 'database/schema.sql').read_text())


# 4. A short, standalone explanation of the minimum-six-related-tables requirement.
story = title('Tables and how they connect', 'The requirement asks for at least six related tables. CampusFix uses twelve, with reports at the center of the maintenance workflow.')
story.append(table(['Table', 'What it is used for'], [[name, text(PURPOSES[name])] for name in TABLES], [125, WIDTH-125]))
story += [heading('A simple example'),
          p('A reporter files a broken-light report. The report points to the reporter\'s account, a maintenance category and a campus location. A coordinator assigns it to a maintenance account. Each status change adds a timeline event, and the reporter can receive a notification. An optional photo belongs to the report, while the audit log records important actions.'), PageBreak()]
story += title('Reading the relationships', 'One-to-many means one parent can have several related rows. Those rows each point back to their own parent.')
relationships = [
    ['Role to users', 'One role can be assigned to many accounts. Each account has one role.'],
    ['Category or location to equipment', 'Many assets may share a category or a location. Each asset has one of each.'],
    ['Category or location to reports', 'Many reports may share a category or location. Each report records one of each.'],
    ['Users to reports', 'Accounts can be linked as reporter, form submitter or assigned maintenance worker. The worker link stays empty until assignment.'],
    ['Equipment to reports', 'An asset can have many reports over time. A report may have no equipment link, such as a plumbing issue without an asset tag.'],
    ['Report and user to status history', 'A report can have many timeline events. Each event records one report and the account that made the change.'],
    ['User and report to notifications', 'A user can receive many messages. A message may link to a report, but a report link is optional.'],
    ['User to audit logs', 'An account can have many recorded actions. An audit entry may have no known account, such as a failed sign-in.'],
    ['User to sessions and reset requests', 'An account can have multiple session or reset records. Each record belongs to one account.'],
    ['Report to photo', 'A report can have zero or one stored photo. Every stored photo belongs to one report.'],
]
story += [table(['Connection', 'Meaning in CampusFix'], relationships, [153, WIDTH-153]),
          p('All twelve tables are connected through declared foreign keys. The ERD shows the individual fields and all 17 links. A parent can exist before any child is created: for example, a new user does not need to have submitted a report.', 'small')]
write_pdf('04-CampusFix-Related-Tables.pdf', story, 'Related tables')


# 5. Preserve the bytes of the SQL that passed import, constraint and restore tests.
sql_source = ROOT / 'docs/dbms/03-CampusFix-DBMS.sql'
evidence = json.loads((ROOT / 'docs/dbms/07-Verification-evidence.json').read_text())
assert evidence['passed'] and evidence['sqlSha256'] == hashlib.sha256(sql_source.read_bytes()).hexdigest()
shutil.copyfile(sql_source, OUT / '05-CampusFix-Schema-and-Sample-Data.sql')


# 6. Keep the security requirement separate as well.
story = title('Database security controls', 'CampusFix protects access to maintenance records through both the API and the database. These are the controls implemented in the project.')
controls = [
    ['Password storage', 'Passwords are stored as bcrypt hashes with cost 12. The database does not store the original passwords.'],
    ['SQL injection prevention', 'The API passes data values through parameterized mysql2 queries instead of joining user input into SQL statements.'],
    ['Access control', 'The server checks sign-in, role and record ownership. Reporters view their own reports, coordinators manage the queue, and maintenance staff work on assigned reports.'],
    ['Limited database permissions', 'The API connects as campusfix_app with table-specific permissions. It cannot change the schema or edit or delete audit and status-history records.'],
    ['Sensitive information', 'Session and reset tokens are stored as hashes. Personal records and photos require authorized access. Public QR verification leaves out identities, descriptions and room locations.'],
    ['Input validation', 'The API validates field types, lengths, workflow changes and uploaded images. MySQL also enforces required fields, keys, references and permitted ENUM values.'],
    ['Audit trail', 'Important actions are recorded. The API can add and read audit entries, but its database account cannot rewrite or delete them.'],
    ['Backup and recovery', 'A logical database backup was restored into a separate test database. The contents of all twelve tables matched after restoration.'],
    ['Privacy', 'The app records consent and provides a privacy notice. Photos are re-encoded to remove source metadata. Assessment examples use fictional records.'],
]
story += [table(['Control', 'How it works'], controls, [130, WIDTH-130]), PageBreak()]
story += title('Checks and practical limits', 'These results come from the saved database verification run on 3 December 2026. The test used isolated local databases and did not change the live app database.')
story += [table(['Check', 'Result'], [
    ['Import and structure', 'Passed: 12 tables, 70 columns and 17 foreign keys, with sample rows in every table.'],
    ['Repeat import', 'Passed: importing the same example SQL again did not duplicate the sample rows.'],
    ['Invalid records', 'Nine checks passed, including rejection of duplicate emails, missing titles, invalid report status, broken references and a second photo for the same report.'],
    ['Database permissions', 'Seven checks passed. Normal operations were allowed; schema creation and changes or deletions to history and audit records were denied.'],
    ['Backup and restore', 'Passed: the restored contents matched for all twelve tables.'],
], [130, WIDTH-130]),
          heading('What these controls do not claim'),
          p('A database administrator still has greater access than the API account. Names and email addresses are not separately encrypted at the column level. A successful restore test proves that the tested backup could be recovered; it does not prove that daily cloud backups are already running.'),
          p('The project proposes keeping assessment data for 30 days after assessment and then disposing of it under the group\'s approved procedure. Automatic deletion is not implemented. Production backup scheduling, encryption before off-device storage and recovery-time targets still need to be set and verified.'),
          heading('Hosted connection'),
          p('The website reaches the API over HTTPS. The API connects to MySQL over Railway\'s private network. Database credentials are held in server-side configuration and are excluded from the React build.'),
          heading('Source and preparation'),
          p('Based on the supplied project guidelines, section 6.1; the CampusFix SQL schema and permissions; the implemented API; and the saved import, permission and restore results. OpenAI Codex assisted with the implementation, checks and document preparation. The group should review the files before submission.', 'small')]
write_pdf('06-CampusFix-Security-Controls.pdf', story, 'Security controls')

readme = '''CampusFix - separate DBMS deliverables

1. ERD: open 01-CampusFix-ERD.pdf to view it. Use the matching .drawio file to edit
   the diagram in diagrams.net (File > Open from > Device).
2. Data dictionary: 02-CampusFix-Data-Dictionary.pdf explains all 70 fields.
3. Normalized schema: 03-CampusFix-Normalized-Schema.pdf explains the design,
   keys and constraints. 03-CampusFix-Schema.sql contains the schema alone.
4. Related tables: 04-CampusFix-Related-Tables.pdf explains the 12 tables and links.
5. Sample data and working SQL: 05-CampusFix-Schema-and-Sample-Data.sql creates
   the schema and inserts the fictional examples. It works on its own.
6. Security controls: 06-CampusFix-Security-Controls.pdf explains the controls,
   verification results and limits.

To import the sample SQL, open it in MySQL Workbench and execute it, or run:
mysql --user=root --password < 05-CampusFix-Schema-and-Sample-Data.sql

Use MySQL 8.4+ with permission to create campusfix_dbms_demo. Use a fresh
demonstration database for the exact sample counts. Do not change the target to
the live campusfix database. All example users are fictional and inactive;
session and reset examples are expired. There are no usable sample login passwords.
The schema-only script is optional because the sample script already creates it.

The sample SQL is an unchanged copy of the file that passed the recorded import,
constraint, permission and restore checks. SHA-256:
''' + evidence['sqlSha256'] + '\n'
(OUT / 'README.txt').write_text(readme)
for path in sorted(OUT.glob('*.pdf')):
    print(f'{path.name}: {len(PdfReader(path).pages)} pages')
print('Sample SQL checksum verified; no database connection was made.')
