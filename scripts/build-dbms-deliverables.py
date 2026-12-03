"""Build the DBMS hand-in from the application's schema and verified evidence.

Run with the bundled PDF Python runtime. After the initial build, run
`node scripts/verify-dbms-deliverables.js`, then rebuild to include its evidence.
Only fictional, inactive accounts and expired authentication fixtures are exported.
"""

from __future__ import annotations

import hashlib
import io
import json
import re
import runpy
import shutil
import subprocess
import uuid
import zipfile
from datetime import datetime, timedelta
from pathlib import Path
from xml.etree import ElementTree as ET

from PIL import Image
from pypdf import PdfReader, PdfWriter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, A2, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import (
    PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle,
)


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs' / 'dbms'
PRIVATE = ROOT / '.local' / 'dbms-build'
OUT.mkdir(parents=True, exist_ok=True)
PRIVATE.mkdir(parents=True, exist_ok=True, mode=0o700)
model = runpy.run_path(str(ROOT / 'scripts' / 'build-erd.py'))
TABLES, FKS = model['TABLES'], model['FOREIGN_KEYS']
GREEN, MUTED = '#275d49', '#5d7265'
SQL_NAME = '03-CampusFix-DBMS.sql'
DB = 'campusfix_dbms_demo'


def uid(name):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, 'campusfix/dbms-submission/' + name))


def sql_value(value):
    if value is None:
        return 'NULL'
    if isinstance(value, bool):
        return 'TRUE' if value else 'FALSE'
    if isinstance(value, int):
        return str(value)
    if isinstance(value, bytes):
        return '0x' + value.hex()
    return "'" + str(value).replace('\\', '\\\\').replace("'", "''") + "'"


def insert(table, columns, rows):
    records = ',\n'.join(' (' + ','.join(sql_value(v) for v in row) + ')' for row in rows)
    return f"INSERT IGNORE INTO {table} ({','.join(columns)}) VALUES\n{records};\n"


# The discarded random preimage is never saved or published. All sample users
# are inactive; the SQL is a database demonstration, not a source of live logins.
hash_file = PRIVATE / 'inactive-sample-bcrypt.txt'
if not hash_file.exists():
    result = subprocess.run([
        'node', '--input-type=module', '-e',
        "import bcrypt from 'bcryptjs'; import {randomBytes} from 'node:crypto'; "
        "console.log(await bcrypt.hash(randomBytes(32).toString('hex'),12));",
    ], cwd=ROOT, capture_output=True, text=True, check=True)
    hash_file.write_text(result.stdout.strip())
    hash_file.chmod(0o600)
sample_hash = hash_file.read_text().strip()
assert re.fullmatch(r'\$2[aby]\$12\$[./A-Za-z0-9]{53}', sample_hash)

parts = [
    '-- CampusFix DBMS submission. MySQL 8.4+; fictional assessment data only.\n'
    '-- Dedicated demonstration database; never change this to a production database.\n'
    '-- No DROP, TRUNCATE, actual account passwords, API keys or live token hashes.\n'
    '-- Re-running preserves matching fixture IDs; verify first import in an empty database.\n'
    f'CREATE DATABASE IF NOT EXISTS {DB} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\n'
    f'USE {DB};\nSET NAMES utf8mb4;\nSET time_zone = \'+00:00\';\n'
    "SET SESSION default_storage_engine = 'InnoDB';\n"
    "SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION';\n\n",
    (ROOT / 'database' / 'schema.sql').read_text(),
    '\nSTART TRANSACTION;\n',
    (ROOT / 'database' / 'reference-data.sql').read_text().split('-- scripts/seed.js')[0],
]
accounts = [
    (uid('reporter'), 'reporter', 'Alex Rivera', 'dbms.reporter@campusfix.test'),
    (uid('coordinator'), 'coordinator', 'Jamie Cruz', 'dbms.coordinator@campusfix.test'),
    (uid('maintenance'), 'maintenance', 'Morgan Santos', 'dbms.maintenance@campusfix.test'),
]
people = {role: identity for identity, role, _, _ in accounts}
parts.append('-- Inactive fictional accounts; random bcrypt preimage was discarded.\n')
parts.append(insert('users', ['id', 'role_id', 'name', 'email', 'password_hash', 'active', 'consent_at', 'created_at'], [
    (identity, role, name, email, sample_hash, False, '2026-12-01 07:00:00', '2026-12-01 07:00:00')
    for identity, role, name, email in accounts
]))
locations = ['a1565c4f-d8c1-40f5-b69f-01100000000' + str(i) for i in range(1, 6)]
examples = [
    ('Fictional leaking faucet', 'civil-sanitary', 'High', 'Submitted', locations[2]),
    ('Fictional hallway light', 'electrical', 'Normal', 'Under Review', locations[0]),
    ('Fictional cooling unit', 'mechanical', 'Normal', 'Assigned', locations[4]),
    ('Fictional laboratory desktop', 'ict', 'High', 'In Progress', locations[1]),
    ('Fictional ceiling fan', 'mechanical', 'Low', 'Resolved', locations[4]),
    ('Fictional reading-area outlet', 'electrical', 'Normal', 'Closed', locations[3]),
]
parts.append(insert('equipment', ['id', 'asset_tag', 'name', 'category_id', 'location_id', 'condition_label', 'created_at'], [
    (uid(f'equipment-{i}'), f'DBMS-ASSET-{i+1:03}', title, category, location,
     'Operational' if status == 'Closed' else 'Needs attention', '2026-12-01 07:00:00')
    for i, (title, category, _, status, location) in enumerate(examples)
]))
chain = ['Submitted', 'Under Review', 'Assigned', 'In Progress', 'Resolved', 'Closed']
reports, history, notices, audits = [], [], [], []
for i, (title, category, priority, status, location) in enumerate(examples):
    identity, reference = uid(f'report-{i}'), f'CF-DBMS-{i+1:03}'
    stages = chain[:chain.index(status) + 1]
    start = datetime(2026, 12, 1, 8) + timedelta(hours=i)
    assisted = i == 0
    reports.append((identity, reference, people['reporter'], people['coordinator'] if assisted else people['reporter'],
                    category, location, None if i == 0 else uid(f'equipment-{i}'), title,
                    'Fictional SQL fixture for assessment; not a real campus incident.', priority, status,
                    people['maintenance'] if len(stages) >= 3 else None, assisted, len(stages),
                    start.isoformat(' '), (start + timedelta(minutes=4 * (len(stages)-1))).isoformat(' ')))
    for j, stage in enumerate(stages):
        role = ('coordinator' if assisted else 'reporter') if j == 0 else 'maintenance' if stage in ['In Progress', 'Resolved'] else 'coordinator'
        history.append((uid(f'history-{i}-{j}'), identity, people[role], stages[j-1] if j else None,
                        stage, 'Fictional assessment timeline event.', (start + timedelta(minutes=4*j)).isoformat(' ')))
    notices.append((uid(f'notification-{i}'), people['reporter'], identity,
                    f'{reference}: fictional example is {status}.', None, reports[-1][-1]))
    audits.append((uid(f'audit-{i}'), people['coordinator'], 'demo.fixture_loaded', 'report', identity,
                   json.dumps({'fictional': True, 'source': 'DBMS submission SQL'}), reports[-1][-1]))
parts.append(insert('reports', ['id', 'reference', 'reporter_id', 'created_by', 'category_id', 'location_id', 'equipment_id', 'title', 'description', 'priority', 'status', 'assignee_id', 'assisted', 'version', 'created_at', 'updated_at'], reports))
parts.append(insert('status_history', ['id', 'report_id', 'actor_id', 'from_status', 'to_status', 'note', 'created_at'], history))
parts.append(insert('notifications', ['id', 'user_id', 'report_id', 'message', 'read_at', 'created_at'], notices))
parts.append(insert('audit_logs', ['id', 'actor_id', 'action', 'entity_type', 'entity_id', 'details', 'created_at'], audits))
parts.append('-- Expired fixtures exercise these tables without creating usable sessions or reset links.\n')
parts.append(insert('sessions', ['token_hash', 'user_id', 'expires_at', 'created_at'], [
    (hashlib.sha256(b'campusfix-dbms-expired-session-fixture').hexdigest(), people['reporter'], '2026-01-02 00:00:00', '2026-01-01 00:00:00'),
]))
parts.append(insert('password_resets', ['token_hash', 'user_id', 'expires_at', 'used_at'], [
    (hashlib.sha256(b'campusfix-dbms-expired-reset-fixture').hexdigest(), people['reporter'], '2026-01-02 00:00:00', '2026-01-01 00:10:00'),
]))
image = io.BytesIO()
Image.new('RGB', (1, 1), '#dddddd').save(image, format='JPEG')
parts.append('-- One neutral 1-pixel JPEG fixture, not photographic evidence of an incident.\n')
parts.append(insert('report_photos', ['report_id', 'image_data', 'created_at'], [(uid('report-0'), image.getvalue(), '2026-12-01 08:00:00')]))
parts.append('COMMIT;\n\n-- Run 05-Verification-queries.sql to inspect the model without authentication hashes.\n')
(OUT / SQL_NAME).write_text('\n'.join(parts))
shutil.copyfile(ROOT / 'docs' / 'diagrams' / 'CampusFix-ERD.drawio', OUT / '01-CampusFix-ERD.drawio')
shutil.copyfile(ROOT / 'docs' / 'data-dictionary.md', OUT / '08-Data-dictionary.md')
permissions = (ROOT / 'database' / 'permissions.sql').read_text().replace('campusfix.', DB + '.').replace("'campusfix_app'", "'campusfix_dbms_app'")
(OUT / '04-Runtime-permissions.sql').write_text(
    '-- Optional demonstration grants. An administrator must first create\n'
    "-- 'campusfix_dbms_app'@'localhost' with a privately chosen random password.\n"
    '-- This file does not create an account or contain a password.\n' + permissions)
queries = f'''-- Run after importing {SQL_NAME}; read-only inspection queries.
USE {DB};
SELECT VERSION() AS mysql_version, DATABASE() AS selected_database;
SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES
 WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME;
SELECT COUNT(*) AS columns_expected_70 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE();
SELECT COUNT(*) AS foreign_keys_expected_17 FROM information_schema.KEY_COLUMN_USAGE
 WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL;
SELECT TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME
 FROM information_schema.KEY_COLUMN_USAGE
 WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY TABLE_NAME,COLUMN_NAME;
SELECT TABLE_NAME, CONSTRAINT_NAME, CONSTRAINT_TYPE FROM information_schema.TABLE_CONSTRAINTS
 WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,CONSTRAINT_TYPE;
SELECT r.reference,r.title,c.name AS category,l.building,l.room,r.status,r.version
 FROM reports r JOIN categories c ON c.id=r.category_id JOIN locations l ON l.id=r.location_id
 ORDER BY r.reference;
SELECT r.reference,h.event_order,h.from_status,h.to_status,h.created_at
 FROM reports r JOIN status_history h ON h.report_id=r.id ORDER BY r.reference,h.event_order;
SELECT r.reference,r.status AS current_status,h.to_status AS last_history_status
 FROM reports r JOIN status_history h ON h.event_order=(
  SELECT MAX(h2.event_order) FROM status_history h2 WHERE h2.report_id=r.id);
SELECT r.reference,OCTET_LENGTH(p.image_data) AS sample_photo_bytes
 FROM report_photos p JOIN reports r ON r.id=p.report_id;
-- Deliberately do not SELECT password_hash, token_hash or full image data.
'''
(OUT / '05-Verification-queries.sql').write_text(queries)
backup = f'''CampusFix DBMS - backup and recovery

Use a database administrator or dedicated backup account, never the runtime account.
The --password option prompts privately; do not put a password in the command.
These commands are for the isolated submission database, not the deployed database.

1. Logical backup (MySQL client tools required):
mysqldump --user=root --password --single-transaction --hex-blob --no-tablespaces --set-gtid-purged=OFF {DB} > campusfix-dbms-backup.sql

2. Create a NEW empty restore target (choose another name if it already exists):
mysql --user=root --password -e "CREATE DATABASE campusfix_dbms_restore CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"

3. Restore without overwriting the source:
mysql --user=root --password campusfix_dbms_restore < campusfix-dbms-backup.sql

4. Compare row counts and canonical content hashes for every table. The supplied
07-Verification-evidence.json records an actual isolated import and restore test.
The reproducible project checker is: node scripts/verify-dbms-deliverables.js
It creates randomly named local verification databases, never uses the application
database, and removes only its own temporary databases and temporary runtime user.

5. For an approved campus deployment: schedule daily backups, encrypt backup files
before off-device storage, restrict access, and measure restoration time. A daily
schedule and managed backup encryption are recommendations, not verified operations.

Assessment privacy: this SQL contains fictional maintenance records only. Accounts
are inactive; session fixtures are expired; reset fixtures are expired and used.
Keep any real backup private. Retain assessment data for 30 days after assessment,
then dispose of it under the group's approved procedure; no automatic purge is built.
'''
(OUT / '06-Backup-and-recovery.txt').write_text(backup)
readme = f'''CAMPUSFIX - DBMS SUBJECT DELIVERABLES
Prepared 3 December 2026 (Asia/Manila).

01-CampusFix-ERD.drawio       Editable ERD: 12 tables, 70 columns, 17 foreign keys.
02-CampusFix-DBMS-Deliverables.pdf
                            Requirements, normalization, relationships, security,
                            full dictionary and a vector ERD poster page.
03-CampusFix-DBMS.sql         Schema plus related fictional sample data in all tables.
04-Runtime-permissions.sql   Optional least-privilege grants; private account creation required.
05-Verification-queries.sql  Read-only queries for schema, constraints and workflow joins.
06-Backup-and-recovery.txt   Backup procedure, isolated restore and privacy boundaries.
07-Verification-evidence.json
                            Actual import, constraints, privilege and restore results.
08-Data-dictionary.md        Editable copy of the existing full database dictionary.

IMPORT THE SQL
Use MySQL 8.4+ and an administrator allowed to create a dedicated demonstration DB.
Terminal: mysql --user=root --password < {SQL_NAME}
MySQL Workbench: File > Open SQL Script, select {SQL_NAME}, execute the script.
The target is {DB}; production is never a target. Use a fresh database for
the exact supplied row counts. Stable fixture IDs prevent duplicates on repeat import.
Never use --force to ignore import errors.

OPEN THE ERD
At https://app.diagrams.net/ use File > Open from > Device and select the .drawio file.
Use File > Import from > Device to add it to an existing diagram.

SAMPLE ACCOUNT POLICY
All three example users are fictional and inactive. The random bcrypt preimage was
discarded; there are no sample login passwords in this package. Session and reset
rows are inert historical fixtures. This package demonstrates the database without
granting access to the hosted app. The included JPEG is a neutral 1-pixel fixture.

Team assignments (not an assertion of completed individual work):
Arianne Jay Radaza - project manager and backend developer
Jesrelle Enolpe - UI/UX; Loui Canja - frontend; Justine Villan - database

Source: the supplied Integrated Final Project Mechanics and Guidelines, section 6.1,
and the implemented CampusFix repository. Review with your DBMS instructor before submission.
'''
(OUT / 'README.txt').write_text(readme)


def draw_erd_pdf():
    """Render the native diagram cells as a vector PDF, preserving field labels."""
    path = PRIVATE / 'erd-poster.pdf'
    canvas = Canvas(str(path), pagesize=landscape(A2))
    canvas.setTitle('CampusFix - Complete physical ERD')
    width, height = landscape(A2)
    scale = min((width-40)/model['WIDTH'], (height-40)/model['HEIGHT'])
    canvas.translate(20, height-20)
    canvas.scale(scale, -scale)
    cells = ET.parse(OUT / '01-CampusFix-ERD.drawio').findall('.//mxCell')
    lookup = {c.get('id'): c for c in cells}

    def style(node):
        return dict(part.split('=', 1) for part in node.get('style', '').split(';') if '=' in part)

    def geometry(node):
        g = node.find('mxGeometry')
        x, y, w, h = (float(g.get(k, 0)) for k in ['x', 'y', 'width', 'height'])
        parent = lookup.get(node.get('parent'))
        if parent is not None and parent.get('vertex') == '1':
            px, py, _, _ = geometry(parent)
            x, y = x+px, y+py
        return x, y, w, h

    def marker(point, neighbor, kind):
        dx, dy = neighbor[0]-point[0], neighbor[1]-point[1]
        length = (dx*dx+dy*dy)**0.5
        dx, dy = dx/length, dy/length
        def bar(distance):
            x, y = point[0]+dx*distance, point[1]+dy*distance
            canvas.line(x-dy*7, y+dx*7, x+dy*7, y-dx*7)
        if kind == 'ERmandOne':
            bar(5); bar(11)
        elif kind == 'ERzeroToOne':
            bar(5)
            canvas.setFillColor(colors.white)
            canvas.circle(point[0]+dx*17, point[1]+dy*17, 5, fill=1, stroke=1)
        elif kind == 'ERzeroToMany':
            for side in [-1, 0, 1]:
                canvas.line(point[0]-dy*7*side, point[1]+dx*7*side, point[0]+dx*12, point[1]+dy*12)
            canvas.setFillColor(colors.white)
            canvas.circle(point[0]+dx*23, point[1]+dy*23, 5, fill=1, stroke=1)

    for node in cells:
        if node.get('edge') != '1':
            continue
        st = style(node)
        a, b = geometry(lookup[node.get('source')]), geometry(lookup[node.get('target')])
        points = [(a[0]+a[2]*float(st['exitX']), a[1]+a[3]/2)]
        points += [(float(p.get('x')), float(p.get('y'))) for p in node.findall('./mxGeometry/Array/mxPoint')]
        points += [(b[0]+b[2]*float(st['entryX']), b[1]+b[3]/2)]
        canvas.setStrokeColor(colors.HexColor(st['strokeColor']))
        canvas.setLineWidth(1.8)
        drawing = canvas.beginPath(); drawing.moveTo(*points[0])
        for p in points[1:]:
            drawing.lineTo(*p)
        canvas.drawPath(drawing)
        marker(points[0], points[1], st['startArrow'])
        marker(points[-1], points[-2], st['endArrow'])
    for node in cells:
        if node.get('vertex') != '1':
            continue
        st = style(node)
        x, y, w, h = geometry(node)
        fill, stroke = st.get('fillColor', 'none'), st.get('strokeColor', 'none')
        if fill != 'none' or stroke != 'none':
            if fill != 'none': canvas.setFillColor(colors.HexColor(fill))
            if stroke != 'none': canvas.setStrokeColor(colors.HexColor(stroke))
            canvas.setLineWidth(float(st.get('strokeWidth', 1)))
            canvas.rect(x, y, w, h, fill=fill != 'none', stroke=stroke != 'none')
        value = node.get('value', '')
        if value:
            font = 'Helvetica-Bold' if st.get('fontStyle') == '1' else 'Helvetica'
            ps = ParagraphStyle('erd', fontName=font, fontSize=float(st.get('fontSize', 13)),
                                leading=float(st.get('fontSize', 13))*1.12,
                                textColor=colors.HexColor(st.get('fontColor', '#263e35')))
            p = Paragraph(value.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;'), ps)
            _, text_h = p.wrap(max(1, w-16), h)
            canvas.saveState(); canvas.translate(x+8, y+(h+text_h)/2); canvas.scale(1, -1)
            p.drawOn(canvas, 0, 0); canvas.restoreState()
    canvas.showPage(); canvas.save()
    return path


styles = getSampleStyleSheet()
styles.add(ParagraphStyle('TitleCF', fontName='Helvetica-Bold', fontSize=23, leading=27, textColor=colors.HexColor(GREEN), spaceAfter=13))
styles.add(ParagraphStyle('BodyCF', fontName='Helvetica', fontSize=10, leading=14, textColor=colors.HexColor('#263e35'), spaceAfter=8))
styles.add(ParagraphStyle('SmallCF', parent=styles['BodyCF'], fontSize=8.1, leading=10.8, spaceAfter=0))
styles.add(ParagraphStyle('HeadCF', parent=styles['BodyCF'], fontName='Helvetica-Bold', fontSize=13, leading=17, textColor=colors.HexColor(GREEN), spaceBefore=10, spaceAfter=6))
styles.add(ParagraphStyle('CodeCF', fontName='Courier', fontSize=8, leading=11, textColor=colors.HexColor('#263e35'), spaceAfter=8))
story = []


def p(text, kind='BodyCF'):
    return Paragraph(re.sub(r'&(?!amp;|lt;|gt;|quot;)', '&amp;', str(text)), styles[kind])


def title(text): story.append(p(text, 'TitleCF'))
def add(text): story.append(p(text))
def head(text): story.append(p(text, 'HeadCF'))
def page(): story.append(PageBreak())


def table(headers, rows, widths):
    data = [[p(str(v), 'SmallCF') for v in headers]] + [[p(str(v), 'SmallCF') for v in row] for row in rows]
    tab = Table(data, colWidths=widths, repeatRows=1, hAlign='LEFT')
    tab.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#eaf0e4')),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LINEBELOW', (0, 0), (-1, -1), 0.4, colors.HexColor('#c7d4c0')),
        ('LEFTPADDING', (0, 0), (-1, -1), 7), ('RIGHTPADDING', (0, 0), (-1, -1), 7),
        ('TOPPADDING', (0, 0), (-1, -1), 6), ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
    ]))
    story.extend([tab, Spacer(1, 9)])


evidence_path = OUT / '07-Verification-evidence.json'
evidence = json.loads(evidence_path.read_text()) if evidence_path.exists() else None
sql_sha = hashlib.sha256((OUT / SQL_NAME).read_bytes()).hexdigest()
if evidence:
    assert evidence['sqlSha256'] == sql_sha, 'Re-run SQL verification after changing the packaged SQL.'

title('CampusFix | DBMS deliverables')
add('<b>Secure Data Management</b> - prepared 3 December 2026, Asia/Manila. Based on section 6.1 of the supplied integrated project guidelines and the implemented CampusFix database.')
table(['Required item', 'Included submission evidence'], [
    ['ERD and data dictionary', 'Editable diagrams.net file, full 70-column dictionary in this document, and a vector ERD poster on the last page.'],
    ['Normalized schema, keys and constraints', 'Twelve-table SQL schema, normalization reasoning and candidate keys; 17 foreign keys, unique constraints, required fields and ENUM domains.'],
    ['At least six related tables', '12 related tables: identity, reference data, maintenance workflow, notifications, audit and authentication state.'],
    ['Sample data and working SQL file', '03-CampusFix-DBMS.sql creates a separate demonstration database and includes fictional sample data in every table.'],
    ['Required security controls', 'Control-to-implementation mapping, least-privilege grant template, backup procedure and actual verification evidence.'],
], [145, 366])
head('Submission files')
add('01: editable ERD; 02: this document; 03: schema and sample SQL; 04: optional runtime grants; 05: read-only verification queries; 06: backup/recovery procedure; 07: verification results. README.txt gives import instructions.')
head('Team assignments')
add('Arianne Jay Radaza - project manager/backend; Jesrelle Enolpe - UI/UX; Loui Canja - frontend; Justine Villan - database. Assigned roles do not substitute for each member\'s genuine contribution evidence.')
head('Evidence boundary')
add('All sample incidents, people, timeline events and notifications in the SQL are fictional. The three accounts are inactive and their random password preimage was discarded. Session/reset fixtures are expired, and the reset fixture is also marked used. No deployed user rows, live credentials or real report photos are included.')
if evidence:
    add(f"<b>Verified:</b> import and isolated restore passed using MySQL {evidence['mysqlVersion']}; 12 tables, 70 columns and 17 foreign keys. Test time (UTC): {evidence['verifiedAt']}.")
else:
    add('<b>Verification pending:</b> run the supplied project checker before treating this package as verified.')
page()

title('Normalization and functional dependencies')
add('<b>1NF:</b> each row represents one role, user, asset, issue or event; report histories and notifications are separate rows rather than repeating columns. The JSON audit field holds one metadata value, not an alternative table of business entities. <b>2NF:</b> non-key facts depend on each whole candidate key. <b>3NF:</b> descriptions of roles, categories, locations and users are stored in their own relations instead of being repeated as descriptive fields in reports.')
table(['Relation', 'Candidate key(s)', 'Dependency and fact represented'], [
    ['roles', 'id; label', 'Either key identifies the role label/identifier.'],
    ['users', 'id; email', 'Account identity determines role, name, hash, active flag and account timestamps.'],
    ['categories', 'id; name', 'Either key identifies the maintenance category.'],
    ['locations', 'id; (building, room)', 'A location is uniquely identified by ID or the entire building-room pair.'],
    ['equipment', 'id; asset_tag', 'Asset identity determines its catalog name, category, location and condition.'],
    ['reports', 'id; reference', 'Issue identity determines reporter, creator, incident classification/location, optional asset, workflow state and timestamps.'],
    ['status_history', 'id; event_order', 'An event identity determines one transition, actor, note and event time.'],
    ['notifications', 'id', 'Notification identity determines recipient, optional issue, message and read state.'],
    ['audit_logs', 'id', 'Audit event identity determines optional actor, action, entity reference and metadata.'],
    ['sessions', 'token_hash', 'Session hash determines account, expiry and creation time.'],
    ['password_resets', 'token_hash', 'Reset hash determines account, expiry and used state.'],
    ['report_photos', 'report_id', 'Issue identity determines its one optional stored image and upload time.'],
], [85, 123, 303])
head('Report facts and asset catalog facts')
add('Normalization is based on incident semantics: reports.category_id and location_id describe the issue when filed; equipment.category_id and location_id describe the asset catalog. The API requires them to match when equipment is selected on create/edit. Historical report facts are not rewritten by equipment updates. Under these semantics, equipment_id alone does not determine every historical report\'s classification/location. If the group instead defines those report fields as permanent copies of the current asset values, that creates redundancy and the model should be revised before claiming 3NF.')
add('reports.status is a stored workflow projection of the latest history event, updated transactionally. This duplication across event history is explicit; the report does not store user names, role labels or category names as additional copies.')
page()

title('Relationships and integrity constraints')
table(['Parent column', 'Foreign key', 'Per child / per parent'], [
    [parent + '.' + pk, child + '.' + fk, ('0..1' if next(f for f in TABLES[child] if f['name'] == fk)['nullable'] else '1') + ' / ' + ('0..1' if child == 'report_photos' else '0..many')]
    for child, fk, parent, pk in FKS
], [135, 215, 161])
add('Read the final column as: number of parents linked to each child / number of children allowed for each parent. Required child references do not require every parent to have a child.')
head('Constraint details')
add('All tables have a primary key. Alternate unique keys protect role labels, user emails, category names, asset tags, report references and history event_order. The location uniqueness constraint applies to (building, room) together. report_photos.report_id is both primary and foreign key, limiting each report to at most one image.')
add('NOT NULL prevents missing required values. ENUM constrains equipment condition, report priority and report status. Foreign keys prevent orphaned references. No cascading delete is configured. Workflow transitions, role permissions and matching selected equipment to an issue\'s category/location are enforced by the API, rather than by the schema alone. audit_logs.entity_id is a generic entity reference, not a foreign key.')
page()

title('Required DBMS security controls')
table(['Control', 'Implemented behavior and evidence'], [
    ['Password storage', 'bcrypt cost 12 in server/src/routes/auth.js. Raw passwords are not stored. Submission accounts are inactive; the sample bcrypt preimage was discarded.'],
    ['SQL injection prevention', 'mysql2 parameterized execute/query calls for data values. SQL identifiers in administrative scripts are restricted to validated generated names.'],
    ['Access control', 'Server authentication and role/ownership middleware. Reporters access their reports; coordinators manage the queue; maintenance accesses assigned work.'],
    ['Least privilege', '04-Runtime-permissions.sql grants table-specific operations. Runtime cannot change schema or update/delete audit and history. The package verifier tests allowed and denied operations.'],
    ['Sensitive data', 'Passwords and bearer/reset tokens are hashed. Personal fields and photos require authorized endpoints. Public QR verification excludes identities, descriptions and room locations. No per-column encryption of names/email is claimed.'],
    ['Input validation', 'Zod schemas, length/type limits, validated transitions and image checks at the API. SQL also enforces keys, types, required fields and ENUM domains.'],
    ['Audit trail', 'Authentication, record access, mutations and exports are recorded. Application runtime can append/read audit rows but cannot edit/delete them; a DB administrator retains greater authority.'],
    ['Backup and recovery', 'Logical mysqldump and isolated restore, with canonical row-content comparisons across all 12 tables. Procedure and actual result are included.'],
    ['Data privacy', 'Minimal account/incident data, consent timestamp and notice, private role views, metadata-stripped photos, and a documented 30-day assessment retention proposal. Automatic retention purge is not implemented.'],
], [110, 401])
head('Sensitive-field handling')
add('users.name/email and report notes/photos can identify people: use fictional data for assessment, keep real exports and backups restricted, and exclude them from recordings. password_hash, sessions.token_hash and password_resets.token_hash are authentication material; normal record APIs do not expose them. Audit metadata must not include passwords or reset links.')
add('The deployed API uses HTTPS and Railway private networking to MySQL. Public database deployments need verified TLS. This package does not assert provider disk encryption, automated encrypted backups, formal privacy compliance or resistance to a database administrator.')
page()

title('SQL import and sample data')
add('Target: <b>campusfix_dbms_demo</b>, a dedicated assessment database. Use MySQL 8.4+ with permission to create the demonstration database. The script sets utf8mb4, InnoDB, a strict session SQL mode and UTC timestamps; it includes the application schema and connected fictional fixtures.')
story.append(p('mysql --user=root --password &lt; 03-CampusFix-DBMS.sql', 'CodeCF'))
add('The command prompts privately for the administrator password. Alternatively, open the SQL in MySQL Workbench and execute it. Use a fresh target for exact counts. Stable fixture IDs make a repeated import avoid duplicate examples. Do not ignore import errors or point this script at production.')
counts = {'roles': 3, 'users': 3, 'categories': 4, 'locations': 5, 'equipment': 6, 'reports': 6, 'status_history': 21, 'notifications': 6, 'audit_logs': 6, 'sessions': 1, 'password_resets': 1, 'report_photos': 1}
table(['Table', 'Sample rows', 'Purpose'], [[n, counts[n], {'reports': 'One issue for each main workflow state.', 'status_history': 'Connected ordered transitions ending at each report\'s current state.', 'users': 'Three fictional, inactive role examples.', 'sessions': 'One expired fixture; no usable bearer token.', 'password_resets': 'One expired and used fixture.', 'report_photos': 'One neutral 1-pixel JPEG, not incident evidence.'}.get(n, 'Related fictional reference or workflow data.')] for n in TABLES], [130, 75, 306])
head('Inspect without exposing authentication material')
add('Run 05-Verification-queries.sql. It lists tables, engines, constraints and relationships, joins reports to category/location, checks current state against the latest timeline event, and reports photo byte counts. It deliberately omits password and token hashes and full image bytes.')
page()

title('Verification, restore and limitations')
if evidence:
    table(['Check', 'Actual result'], [
        ['Working import', f"Passed on MySQL {evidence['mysqlVersion']}; all 12 tables contain the expected sample rows."],
        ['Repeat import', 'Passed; stable fixture IDs did not duplicate rows.'],
        ['Schema metadata', '12 InnoDB tables; 70 columns; 17 foreign keys.'],
        ['Constraint checks', ', '.join(evidence['constraintChecks'])],
        ['Runtime privilege checks', ', '.join(evidence['privilegeChecks'])],
        ['Backup / isolated restore', 'All 12 tables matched canonical row-content hashes after a logical dump and restore.'],
    ], [132, 379])
    add('Verification time (UTC): ' + evidence['verifiedAt'] + '. The temporary test databases and temporary user were removed after the check. No working app database was modified.')
else:
    add('Verification is pending. Run node scripts/verify-dbms-deliverables.js from the project root, then rebuild this package.')
head('Recovery procedure')
add('Use 06-Backup-and-recovery.txt. Dump the source with --single-transaction and --hex-blob, create a new empty restore database, import there, and compare all table contents. Keep the source intact during the exercise. Production backups should be scheduled, encrypted before off-device storage and access-restricted; those operational controls need real deployment evidence.')
head('Boundaries to explain during defense')
add('Role/ownership rules are server controls; possession of an administrator database connection is more powerful. Hashing passwords is different from encrypting personal data. History/audit append-only restrictions protect against the runtime user, not the database administrator. A tested local restore does not prove continuous cloud backups or a measured recovery-time target.')
head('Sources and assistance')
add('Course handout: Integrated Final Project Mechanics and Guidelines, section 6.1, supplied by the user. Implementation sources: database/schema.sql, database/permissions.sql, server/src/routes/auth.js, server/src/routes/reports.js, middleware, audit repository, and backup scripts in the private CampusFix repository. All package assertions should be reviewed by the group before submission. OpenAI Codex assisted with code, sample fixtures, checks, diagram generation and document preparation.')
page()

dictionary_pages = [
    ['roles', 'users', 'sessions'], ['categories', 'locations', 'equipment'],
    ['reports'], ['status_history', 'notifications'], ['audit_logs', 'password_resets', 'report_photos'],
]
for number, names in enumerate(dictionary_pages, 1):
    title(f'Data dictionary | {number} of {len(dictionary_pages)}')
    if number == 1:
        add('Declared SQL types from database/schema.sql. PK = primary key; FK = foreign key; UQ = unique. YES in NULL means optional. MySQL implements BOOLEAN as TINYINT(1). Default values shown are schema defaults, not sample values.')
    for name in names:
        head(name)
        rows = []
        for field in TABLES[name]:
            keys = '/'.join(flag for flag, on in [('PK', field['pk']), ('FK', field['fk']), ('UQ', field['uq'] or bool(field['composite']))] if on) or '-'
            datatype = 'ENUM E' + str({'condition_label': 1, 'priority': 2, 'status': 3}[field['name']]) if field['type'].startswith('ENUM(') else field['type']
            default = re.search(r"DEFAULT\s+('.*?'|\S+)", field['constraints'])
            notes = 'Default ' + default[1] if default else ''
            if field['ai']: notes += '; AUTO_INCREMENT'
            if 'ON UPDATE' in field['constraints']: notes += '; updated on change'
            target = next((parent + '.' + key for child, column, parent, key in FKS if child == name and column == field['name']), '')
            if target: notes += ('; ' if notes else '') + target
            if field['composite']: notes += '; UQ with other location field'
            rows.append([field['name'], datatype, keys, 'YES' if field['nullable'] else 'NO', notes.strip('; ') or '-'])
        table(['Column', 'Declared type', 'Key', 'NULL', 'Default / reference / note'], rows, [110, 90, 52, 38, 221])
    if 'equipment' in names:
        add("E1 equipment.condition_label: 'Operational', 'Needs attention', 'Out of service'. The asset tag is unique; equipment may have zero or many incident reports.")
        add('The location UQ marks a composite uniqueness constraint on building and room; neither field is individually unique.')
    if 'reports' in names:
        add("E2 priority: 'Low', 'Normal', 'High'. E3 status: 'Submitted', 'Under Review', 'Needs Information', 'Assigned', 'In Progress', 'Resolved', 'Closed', 'Rejected', 'Cancelled'.")
        add('reference is a unique public issue identifier; reporter_id is the affected account; created_by records the submitting account (which may be a coordinator for assisted reports). assignee_id is optional until assignment. equipment_id is optional. version supports optimistic concurrency checks.')
    if 'status_history' in names:
        add('event_order is UNIQUE AUTO_INCREMENT and provides deterministic ordering when events have equal timestamps. from_status is NULL for an initial event. A notification may reference no report, so report_id is nullable.')
    if 'audit_logs' in names:
        add('An audit actor may be NULL for system/failed-authentication events. entity_type/entity_id are generic metadata, not a declared FK. Reset used_at is NULL until consumption; expires_at remains mandatory. Photo report_id enforces at most one image per report.')
    if number != len(dictionary_pages): page()


def footer(canvas, doc):
    canvas.setStrokeColor(colors.HexColor('#c7d4c0'))
    canvas.line(42, 34, A4[0]-42, 34)
    canvas.setFillColor(colors.HexColor(MUTED)); canvas.setFont('Helvetica', 8)
    canvas.drawString(42, 22, 'CampusFix | DBMS submission | 3 December 2026')
    canvas.drawRightString(A4[0]-42, 22, str(doc.page))


guide = PRIVATE / 'dbms-guide.pdf'
SimpleDocTemplate(str(guide), pagesize=A4, rightMargin=42, leftMargin=42,
                  topMargin=40, bottomMargin=48, title='CampusFix - DBMS deliverables',
                  author='Arianne Jay Radaza; Jesrelle Enolpe; Loui Canja; Justine Villan').build(story, onFirstPage=footer, onLaterPages=footer)
poster = draw_erd_pdf()
writer = PdfWriter()
writer.append(str(guide)); writer.append(str(poster))
writer.add_metadata({'/Title': 'CampusFix - DBMS deliverables', '/Author': 'CampusFix project group'})
final = OUT / '02-CampusFix-DBMS-Deliverables.pdf'
with final.open('wb') as stream: writer.write(stream)
assert len(PdfReader(final).pages) == len(PdfReader(guide).pages) + 1
print(f'Built DBMS SQL and document: {len(PdfReader(final).pages)} pages. SQL SHA-256: {sql_sha}')
if evidence and evidence.get('passed'):
    expected_files = {
        'README.txt', '01-CampusFix-ERD.drawio', '02-CampusFix-DBMS-Deliverables.pdf',
        '03-CampusFix-DBMS.sql', '04-Runtime-permissions.sql', '05-Verification-queries.sql',
        '06-Backup-and-recovery.txt', '07-Verification-evidence.json', '08-Data-dictionary.md',
    }
    actual_files = {path.name for path in OUT.iterdir()} - {'SHA256SUMS.txt'}
    assert actual_files == expected_files, 'Unexpected file in submission folder; inspect before packaging.'
    checksum_lines = [
        hashlib.sha256((OUT / name).read_bytes()).hexdigest() + '  ' + name
        for name in sorted(expected_files)
    ]
    (OUT / 'SHA256SUMS.txt').write_text('\n'.join(checksum_lines) + '\n')
    archive = ROOT / 'docs' / 'CampusFix-DBMS-Deliverables.zip'
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as package:
        for name in sorted(expected_files | {'SHA256SUMS.txt'}):
            package.write(OUT / name, arcname='CampusFix-DBMS/' + name)
    with zipfile.ZipFile(archive) as package:
        assert package.testzip() is None
    print(f'Packaged {archive.relative_to(ROOT)} (10 files).')
