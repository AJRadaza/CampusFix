"""Build the project report and printable technical diagrams with ReportLab.
Requires reportlab and Pillow; run from the repository root.
"""
from pathlib import Path
from xml.sax.saxutils import escape
import json
import re
import subprocess
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle, Image
from PIL import Image as PILImage, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs'
DIAGRAMS = OUT / 'diagrams'
DIAGRAMS.mkdir(parents=True, exist_ok=True)
GREEN = '#284f40'
MUTED = '#60745a'
PALE = '#eef3e7'
FONT = '/System/Library/Fonts/Supplemental/Arial.ttf'
BOLD = '/System/Library/Fonts/Supplemental/Arial Bold.ttf'
if not Path(FONT).exists():
    FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
    BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

def font(size, bold=False):
    return ImageFont.truetype(BOLD if bold else FONT, size)

def draw_box(draw, xy, title, lines):
    x, y, w, h = xy
    draw.rounded_rectangle((x, y, x+w, y+h), radius=10, fill='white', outline='#bbcbb0', width=2)
    draw.rounded_rectangle((x, y, x+w, y+43), radius=10, fill=GREEN)
    draw.rectangle((x, y+25, x+w, y+43), fill=GREEN)
    draw.text((x+15, y+9), title, font=font(23, True), fill='white')
    for n, line in enumerate(lines):
        draw.text((x+15, y+57+n*27), line, font=font(19), fill=GREEN)

# A complete table-level ERD. Each connector labels one-to-many cardinality.
entities = [
 ('roles',['PK id','label UNIQUE']),
 ('users',['PK id','FK role_id','email UNIQUE','password_hash','name, active, consent_at']),
 ('sessions',['PK token_hash','FK user_id','expires_at']),
 ('categories',['PK id','name UNIQUE']),
 ('reports',['PK id; reference UNIQUE','FK reporter_id, created_by','FK category_id, location_id','FK equipment_id, assignee_id','title, description, status','priority, version, timestamps']),
 ('password_resets',['PK token_hash','FK user_id','expires_at, used_at']),
 ('locations',['PK id','building, room UNIQUE']),
 ('equipment',['PK id; asset_tag UNIQUE','FK category_id','FK location_id','name, condition_label']),
 ('status_history',['PK id; event_order UNIQUE','FK report_id, actor_id','from_status, to_status','note, created_at']),
 ('report_photos',['PK / FK report_id','image_data','created_at']),
 ('notifications',['PK id','FK user_id, report_id','message, read_at','created_at']),
 ('audit_logs',['PK id','FK actor_id (nullable)','action, entity_type, entity_id','details JSON, created_at']),
]
img = PILImage.new('RGB', (1200, 1330), '#f7faf3')
draw = ImageDraw.Draw(img)
draw.text((40, 24), 'CampusFix - Entity relationship diagram', font=font(30,True), fill=GREEN)
draw.text((40, 70), '1:N connectors; reports to photos is 1:0..1. All tables use InnoDB.', font=font(19), fill=MUTED)
positions = {}
for i,(name,lines) in enumerate(entities):
    positions[name] = (40+(i%3)*390, 140+(i//3)*285, 340, 245)
# Draw relationships in gutters, behind nodes. Details are listed below the diagram.
relations=[('roles','users'),('users','sessions'),('users','password_resets'),('categories','reports'),('locations','equipment'),('equipment','reports'),('reports','status_history'),('reports','report_photos'),('reports','notifications'),('users','audit_logs')]
for i,(source,target) in enumerate(relations):
    a,b=positions[source],positions[target]
    sx,sy=a[0]+a[2]/2,a[1]+a[3]/2
    tx,ty=b[0]+b[2]/2,b[1]+b[3]/2
    if a[1]==b[1]:
        sx=a[0]+a[2] if tx>sx else a[0]
        tx=b[0] if tx>sx else b[0]+b[2]
        draw.line((sx,sy,tx,ty),fill='#86a06d',width=3)
        draw.text(((sx+tx)/2-12,sy-27),'1:N',font=font(15),fill=MUTED)
    else:
        sx=a[0]+a[2]-12;tx=b[0]+12
        corridor=120+(i%3)*9
        draw.line([(sx,a[1]+a[3]),(sx,a[1]+a[3]+20),(tx,a[1]+a[3]+20),(tx,b[1])],fill='#a3b894',width=2)
for name,lines in entities:
    draw_box(draw,positions[name],name,lines)
img.save(DIAGRAMS/'erd.png')

# Three-tier architecture and deployment diagram.
img=PILImage.new('RGB',(1500,760),'#f7faf3');d=ImageDraw.Draw(img)
d.text((55,35),'CampusFix - three tiers and deployment',font=font(34,True),fill=GREEN)
for xy,title,lines in [
    ((60,160,400,210),'Presentation',['React + Vite on Vercel','Reports, workflow and Assistant','Role-specific screens']),
    ((550,160,400,210),'Application',['Express REST API on Railway','Authentication and permissions','Workflow, AI context and email']),
    ((1040,160,400,210),'Data',['MySQL on Railway','Reports, history and audit','Restricted runtime account']),
]:
    draw_box(d,xy,title,lines)
for x,label in [(465,'HTTPS'),(955,'Private network')]:
    d.line((x,278,x+75,278),fill='#7d985f',width=4)
    d.polygon([(x+75,278),(x+62,269),(x+62,287)],fill='#7d985f')
    d.text((x+37,305),label,font=font(15),fill=MUTED,anchor='mm')
draw_box(d,(240,490,440,167),'Google Gemini API',['Explains limited fictional demo facts','Status and workflow context via HTTPS'])
draw_box(d,(820,490,440,167),'Brevo email API',['Sends password-reset messages','Delivery through HTTPS'])
for x,target in [(650,460),(850,1040)]:
    d.line([(x,370),(x,427),(target,427),(target,488)],fill='#7d985f',width=4)
    d.polygon([(target,488),(target-9,475),(target+9,475)],fill='#7d985f')
d.text((65,710),'CampusFix reads live status from MySQL. Staff make workflow decisions.',font=font(25,True),fill=GREEN)
img.save(DIAGRAMS/'architecture.png')

# Workflow follows a left-to-right review path, then right-to-left repair path.
img=PILImage.new('RGB',(1500,1000),'#f7faf3');d=ImageDraw.Draw(img)
d.text((55,30),'CampusFix - maintenance business process',font=font(34,True),fill=GREEN)
def arrow(points,color='#7d985f'):
 d.line(points,fill=color,width=4)
 x,y=points[-1];px,py=points[-2]
 if x>px:tip=[(x,y),(x-13,y-8),(x-13,y+8)]
 elif x<px:tip=[(x,y),(x+13,y-8),(x+13,y+8)]
 elif y>py:tip=[(x,y),(x-8,y-13),(x+8,y-13)]
 else:tip=[(x,y),(x-8,y+13),(x+8,y+13)]
 d.polygon(tip,fill=color)
for xy,label,lines in [((60,170,250,135),'Submit / start',[]),((400,170,250,135),'Review',[]),((1050,170,330,135),'Assign',[]),((1050,500,330,135),'Repair',[]),((620,500,310,135),'Resolve for review',[]),((140,500,350,135),'Verify / close / end',[]),((650,760,330,135),'Needs Information',['Correct and resubmit'])]:draw_box(d,xy,label,lines)
d.polygon([(810,140),(910,237),(810,334),(710,237)],fill='#e4edd9',outline='#89a36e',width=3)
d.text((764,213),'Enough',font=font(20,True),fill=GREEN);d.text((773,244),'detail?',font=font(20,True),fill=GREEN)
for pts in [[(310,237),(400,237)],[(650,237),(710,237)],[(910,237),(1050,237)],[(1215,305),(1215,500)],[(1050,568),(930,568)],[(620,568),(490,568)]]:arrow(pts)
d.text((947,202),'Yes',font=font(22,True),fill=MUTED)
arrow([(810,334),(810,430),(580,430),(580,827),(650,827)],'#b39464')
d.text((600,395),'No',font=font(22,True),fill=MUTED)
arrow([(650,850),(80,850),(80,305)],'#b39464')
d.text((65,937),'Rejected ends review. Reporter cancellation is allowed before assignment. Failed verification returns to repair.',font=font(22),fill=MUTED)
img.save(DIAGRAMS/'workflow.png')

styles=getSampleStyleSheet()
styles.add(ParagraphStyle(name='Body',fontName='Helvetica',fontSize=10,leading=15,textColor=colors.HexColor('#3d5140'),spaceAfter=10))
styles.add(ParagraphStyle(name='SmallText',fontName='Helvetica',fontSize=8,leading=11,textColor=colors.HexColor(MUTED),spaceAfter=7))
styles.add(ParagraphStyle(name='TitleGreen',fontName='Helvetica-Bold',fontSize=30,leading=36,textColor=colors.HexColor(GREEN),spaceAfter=20))
styles.add(ParagraphStyle(name='H1Green',fontName='Helvetica-Bold',fontSize=20,leading=25,textColor=colors.HexColor(GREEN),spaceAfter=16))
styles.add(ParagraphStyle(name='H2Green',fontName='Helvetica-Bold',fontSize=12,leading=16,textColor=colors.HexColor(GREEN),spaceAfter=9,spaceBefore=10))
W,H=A4
story=[]
def p(text,style='Body'):return Paragraph(text,styles[style])
def add(text,style='Body'):story.append(p(text,style))
def title(text):add(text,'H1Green')
def heading(text):add(text,'H2Green')
def table(headers,rows,widths=None,size='SmallText'):
 cells=[[p(escape(str(c)),size) for c in headers]]+[[p(escape(str(c)),size) for c in row] for row in rows]
 t=Table(cells,colWidths=widths or [(W-100)/len(headers)]*len(headers),repeatRows=1,hAlign='LEFT')
 t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor(PALE)),('LINEBELOW',(0,0),(-1,0),.6,colors.HexColor('#b8c8ad')),('VALIGN',(0,0),(-1,-1),'TOP'),('BOTTOMPADDING',(0,0),(-1,-1),8),('TOPPADDING',(0,0),(-1,-1),8),('LEFTPADDING',(0,0),(-1,-1),9),('RIGHTPADDING',(0,0),(-1,-1),9),('LINEBELOW',(0,1),(-1,-1),.25,colors.HexColor('#dce5d4'))]))
 story.append(t);story.append(Spacer(1,10))
def page():story.append(PageBreak())
def pic(name,width,height):story.append(Image(str(DIAGRAMS/name),width=width,height=height))

story.append(Spacer(1,35));add('CAMPUSFIX','TitleGreen');add('Campus Facility Maintenance and Issue Reporting System','H1Green');add('Cebu Technological University - Argao Campus');add('Integrated final project: CC 316, DBMS, HCI and System Architecture');story.append(Spacer(1,35));add('Implementation report','H2Green');add('29 November 2026');add('React + Vite / Node.js + Express / MySQL');story.append(Spacer(1,18));table(['Member','Assigned role'],[['Arianne Jay Radaza','Project manager / Backend developer'],['Jesrelle Enolpe','UI/UX'],['Loui Canja','Frontend developer'],['Justine Villan','Database developer']],[220,275]);add('<b>Evidence boundary.</b> The local application, database controls, automated tests, Edge reporting check and backup restore are verified. The Railway API and private MySQL pass a hosted three-role workflow. Hosted browser usability testing, real participant usability results, instructor topic approval, member contributions and a narrated backup video remain pending. This report does not invent those results.');add('All sample users, locations and reports are fictional demonstration content. The app is not an official university service.','SmallText');page()

title('1. Introduction and scope')
add('CampusFix connects campus maintenance reporting to the department’s Equipment History Card process. Students, faculty and staff can report faults in four categories: Electrical, Mechanical, ICT, and Civil and Sanitary. Coordinators review reports, assign personnel and verify completed repairs. Maintenance personnel record assigned work.')
heading('Problem and objectives')
add('The project context describes fragmented verbal reporting and limited visibility after a fault is reported. CampusFix aims to centralize requests, keep responsibility visible and preserve maintenance history. These needs are hypotheses from the prior project context, not findings from completed interviews.')
heading('Users and boundaries')
table(['Role','Permitted work'],[['Reporter','Create, read, edit before assignment, cancel, track own reports and receive notifications.'],['Coordinator','Review the queue, request information, reject, assign, prioritize, verify closure, record equipment, assist reporters, export and inspect audit.'],['Maintenance','Read assigned work, start repairs, save progress and submit resolution notes.']],[105,390])
add('The implementation excludes student records, grades, precise GPS tracking, public report browsing, purchasing and autonomous repair decisions. CampusFix supports QR completion verification and a Gemini assistant for the classroom demonstration. Teacher approval of the alternative CampusFix topic must be confirmed.')
heading('Measurable non-functional targets')
table(['Quality','Target and status'],[['Security','Every protected endpoint rejects anonymous access and enforces role/ownership checks; tested locally.'],['Performance','Target: core screens usable within 3 seconds on a standard connection; production measurement pending.'],['Usability','Target: at least 80% unaided task success across five participants; study pending.'],['Reliability','Target: daily backups, recovery point <=24 hours, recovery time <=1 hour; local restore works, operational timing pending.'],['Maintainability','Named layers, consistent formatting, passing lint/integration/build checks and documented setup.']],[105,390]);page()

title('2. Requirements and SWOT')
add('The supplied assessment guidelines define minimum functionality, cross-layer traceability and submission evidence. Proposed dates and rubric defaults still require instructor confirmation.')
table(['Feature','Implementation'],[['Authentication / roles','Registration restricted to Reporter, opaque revocable sessions, server permissions.'],['Core transaction','Submit, view, edit and cancel; row locking and version checks.'],['Workflow','Six main states with history and correction/rejection paths.'],['Feedback / staff tools','Notifications, searchable filtered queue, assignments, analytics, audit.'],['Inclusive access','Coordinator-assisted submission and a documented paper fallback.'],['Emerging technology','QR completion lookup and a Gemini assistant that explains live demo report status.']],[130,365])
heading('SWOT of the described manual process')
table(['Strengths','Weaknesses'],[['Familiar face-to-face help; usable without devices.','Verbal requests can be lost; progress and ownership are difficult to inspect.']], [247,248])
table(['Opportunities','Threats'],[['Standard paper references and clearer desk handoffs.','Paper damage, lost history, ambiguous responsibility and delayed escalation.']], [247,248])
heading('SWOT of CampusFix')
table(['Strengths','Weaknesses'],[['Shared queue, visible history, protected access and equipment records.','Connectivity dependence, staff onboarding and tab-memory sessions requiring sign-in after refresh.']], [247,248])
table(['Opportunities','Threats'],[['Digitize history cards and use verified summaries for maintenance planning.','Credential abuse, false reports, downtime, deployment costs and privacy mistakes.']], [247,248]);page()

title('3. Architecture and deployment')
pic('architecture.png',495,251)
heading('Separation of concerns')
add('React pages render data and feedback. Shared components provide consistent controls and navigation. The API validates HTTP input at route boundaries. Workflow services decide which transitions are legal. Repositories read data and append audit entries using placeholders. MySQL enforces relationships and unique constraints.')
heading('Deployment status')
add('Local development runs Vite on loopback port 5173 and Express on port 4000, with MySQL accessible locally. The API and MySQL are deployed on Railway, using encrypted private networking with no public database endpoint. The API uses a restricted database account. The Vercel frontend is deployed at https://campusfix-ajradaza.vercel.app on the free Hobby plan. Edge verified hosted sign-in and the reporter dashboard. The API health URL is https://campusfix-api-production.up.railway.app/api/health. Hosting uses finite free/trial credits without a paid plan or payment method.')
heading('Reliability at ten times the users')
add('Measure query latency and connection-pool wait time before scaling. Queues use indexes and 20-row pages. Multiple API instances require a distributed rate-limit store. Large photo volumes should move to private object storage. A mail queue, centralized append-only audit sink, encrypted backups and health alerts would strengthen an approved campus rollout. See the deployment guide for configuration and verification steps.')
heading('External services')
add('Brevo sends password-reset emails over HTTPS. Inbox delivery and single-use resets were verified. Recheck its IP allowlist if Railway egress changes. Gemini explains limited fictional report status and workflow facts for approved demo accounts. QR verification reads from the same API.');page()

title('4. Business process and integration')
pic('workflow.png',495,330)
heading('One transaction across the process')
add('A reporter submits a title, category, campus location, description and optional photo. POST /api/reports validates the fields and begins a database transaction. The API inserts the report, first status-history event, audit event and recipient notifications. A successful commit returns 201 and a random reference. The interface opens the report details and timeline.')
add('The coordinator reviews and assigns active maintenance personnel. Only the assigned person can start work or submit Resolved. Only a coordinator can close a resolved report. A rejected or cancelled report is final in this release. Correction returns a Needs Information report to Submitted.')
heading('Concurrency and accountability')
add('The API locks only the mutable report row. Every mutation supplies the current version. A stale version returns 409 instead of overwriting a newer change. Status history has a monotonic event order so rapid updates remain in the correct sequence. Each permitted transition records an actor, note, state and time.');page()

title('5. Database design')
pic('erd.png',495,549)
add('PK = primary key; FK = foreign key. The full 17-relationship ERD is supplied separately as docs/diagrams/erd-complete.png and .svg. The field-by-field data dictionary is docs/data-dictionary.md. The SQL schema is authoritative for every relationship. User relationships also connect created_by, reporter_id, assignee_id, actor_id and notification ownership. Refer to the data dictionary for the complete field definitions.','SmallText');page()

title('6. Data dictionary and normalization')
rows=[]
for name,fields in entities:rows.append([name,'; '.join(fields)])
table(['Table','Primary data and keys'],rows,[120,375])
heading('Third normal form rationale')
add('Every table has a key and atomic fields. Role and category names are stored once in reference tables. Equipment points to its category and location; reports reference those entities instead of copying labels. User identities remain foreign keys in transactions and events. Fields describe the entity identified by the table key without a non-key field determining another non-key field. The history table stores events, not a duplicate current-report record.')
add('Unique constraints protect account email, role/category names, location building-room pairs, equipment asset tags and report references. Foreign keys prevent orphaned records. Enumerations constrain status and priority. UTC sessions standardize timestamp reads; the UI formats dates in Asia/Manila.');page()

title('7. Security and recovery')
table(['Control','Implemented behavior'],[['Password / sessions','Bcrypt cost 12; random 256-bit bearer tokens stored only as hashes in MySQL; two-hour expiry; in-memory browser tokens.'],['Reset flow','20-minute hashed single-use token, neutral public response and session revocation. Production Brevo delivery and reset security verified.'],['Authorization','Server role and ownership checks. Registration rejects privileged-role fields. Other users receive 404 for inaccessible report IDs.'],['SQL / validation','Prepared parameters, Zod schemas, bounded input, allowed transitions, role-restricted actions and version conflicts.'],['Photo handling','2 MB / 16 MP input bounds, JPEG/PNG/WebP validation, re-encoding, metadata removal and authenticated image reads.'],['Least privilege','Runtime user can read reference tables, mutate only operational tables and append to audit/history. No schema privileges or audit/history edits.'],['Browser / API','Security headers, explicit CORS origins, request rate limits, generic server errors and no credentials in VITE_ variables.']],[115,380])
heading('Tested backup and restore')
evidence=json.loads((OUT/'backup-restore-evidence.json').read_text())
add(f"The local restore drill completed at {evidence['testedAt']}. mysqldump created a logical backup. The script restored it to a fresh isolated database and compared canonical hashes of every row in each of the 12 tables. All matched. The script then removed only its temporary restore database. Backups remain in an ignored, owner-restricted directory.")
add('For an approved live service, schedule daily encrypted backups, restrict administrator access, retain demonstration backups for 30 days, and measure recovery time. The runtime audit restriction is not tamper-proof against a database administrator; a separate append-only sink is future work.');page()

title('8. User experience and research plan')
heading('Provisional personas')
table(['Persona','Need and design response'],[['Student reporter','Wants to submit a fault quickly and know what happens next. A short category/location form, confirmation reference and timeline support this.'],['Maintenance coordinator','Needs a clear queue and assignment accountability. Search, filters, priority, assignment and verification actions reduce context switching.'],['Assisted reporter','Has limited internet, no device or low digital confidence. A coordinator can submit with consent; paper intake remains available during outages.']],[120,375])
heading('Design system')
add('Primary green #284F40, blue wordmark #255780, white surfaces and pale green backgrounds continue the supplied reference. DM Sans and Manrope use system fallbacks. Forms use visible labels, keyboard focus and plain-language feedback. Statuses combine text and color. Body text respects the browser font setting; responsive grids collapse to one column on narrow screens.')
heading('Six UX principles')
table(['Principle','Application'],[['User-centered','Role-specific starting screens and a report flow connected to the maintenance process.'],['Simplicity','Four categories and a concise form; no unrelated student modules.'],['Consistency','Shared buttons, fields, badges, page headings and navigation.'],['Accessibility','Skip link, labels, visible focus, keyboard operation, worded status, browser zoom and reduced-motion support.'],['Feedback','Loading states, success/error messages, timeline and status notifications.'],['Efficiency','Search, filters, pagination and linked equipment history.']],[115,380])
add('The original logo mark is embedded from the supplied screenshot. Its resolution is limited; replace it with the original vector asset when available. The existing high-fidelity preview files provide reference evidence; the running app is the implemented interactive version.','SmallText');page()

title('9. Usability testing and improvements')
add('<b>Human participant study: pending.</b> No participant data has been fabricated. Recruit at least five consenting participants, including one non-technical user. Use fictional accounts, avoid collecting student IDs and record participant codes instead of names.')
heading('Three task scenarios')
table(['Task','Measured outcome'],[['Submit a maintenance report','Find the correct category/location, complete required fields and identify the confirmation reference.'],['Track progress','Find a report, explain its status and identify the latest maintenance update.'],['Progress or verify a repair','Use the provided staff role to start/complete work or verify a resolved request without crossing permissions.']],[180,315])
add('For each participant and task, record success, elapsed seconds, errors and satisfaction from 1 to 5. The empty 15-row worksheet is docs/usability-study.csv. Ask a short open-ended follow-up about confusion. The study target is 80% unaided task success. Actual timings and satisfaction must be supplied after sessions.')
heading('Verified engineering changes, not study findings')
table(['Observed problem','Implemented change'],[['Locking a joined catalog query required excessive privileges.','Lock only reports, retain read-only permissions on reference tables.'],['Rapid events could share a timestamp.','Use monotonic status-history event order.'],['A local system timezone shifted displayed dates.','Set MySQL sessions to UTC and format in Asia/Manila.'],['Very compact UI metadata reduced readability.','Raise workspace label/table sizes and improve secondary text contrast.']],[247,248])
add('After the human study, add actual before/after screenshots and explain which observed participant issue each revision resolves. Automated or agent browser checks do not replace those participants.');page()

title('10. Emerging technology')
heading('QR verification of maintenance completion')
add('A closed maintenance report generates a QR link. Scanning it opens a public lookup that checks the current database record. The response contains only reference, category, verified status and closure date. It excludes reporter identity, issue description and precise room location. Invalid or unclosed records return a neutral not-found message.')
add('This improves an existing process: a completion reference can be checked against the recorded coordinator verification instead of relying only on a paper claim or screenshot. The QR code is a convenient pointer to a live record. It is not an unforgeable signature and cannot prove the physical quality of a repair.')
heading('Human responsibility and failure behavior')
add('Maintenance personnel supply resolution notes. A coordinator makes the final verification decision. The system prevents technicians from closing their own work. If the API/database is unavailable, the verification page shows an error and does not claim the repair is verified.')
heading('Gemini assistant with live context')
add('Reporters can open Assistant from the workspace or from a report, ask a guided question and see the live status, available actions and a link to the source. Express checks ownership and role before querying MySQL. For approved fictional records, it passes the current status and workflow rules to Gemini for a plain-language explanation. This helps people answer routine progress questions without asking staff. CampusFix labels the response source and displays authoritative database facts separately. The app shows built-in guidance if Gemini is unavailable. Staff approve and close requests through the existing workflow.')
heading('Digitization and transformation')
table(['Feature','Classification and explanation'],[['Digital issue form','Digitization: captures a previously verbal/paper report electronically.'],['Equipment event history','Digitization: converts history-card entries to searchable structured records.'],['Role-based assignment and verification','Digital transformation: changes handoffs and accountability across staff roles.'],['Notifications and QR lookup','Digital transformation: adds proactive progress visibility and external completion checks.']],[170,325]);page()

title('11. Ethics, risk and digital trust')
add('Likelihood and impact use 1 (low) to 5 (high). Score = likelihood x impact. Low 1-4, Moderate 5-9, High 10-15, Critical 16-25. Scores are planning judgments, not measured incident probabilities.')
table(['Risk','L','I','Score / level','Mitigation'],[['Data breach','3','5','15 High','Minimize fields; enforce ownership; hash credentials; TLS in production; review exports.'],['System downtime','3','4','12 High','Paper reference log, health checks, daily backup and isolated restore drills.'],['False or duplicate report','3','3','9 Moderate','Coordinator review, history notes, ability to reject and cancel.'],['AI misinformation','3','4','12 High','Show live database facts beside labeled AI explanations. Keep decisions with staff and use built-in guidance as a fallback.'],['Credential abuse','3','4','12 High','Rate limits, strong passwords, short sessions, neutral reset response and revocation.'],['QR link sharing','2','3','6 Moderate','Expose only minimal completion fields; random resource ID; future dedicated revocable tokens.'],['Deployment cost or expiry','3','3','9 Moderate','Confirm plan terms and ownership, monitor service status and keep a backup demo.']],[92,21,21,83,278])
heading('Six ethical questions')
add('<b>Legal?</b> Seek university approval and review applicable policy before real data collection. <b>Fair?</b> Keep assisted and paper access. <b>Privacy?</b> Collect name/email and maintenance facts only, with consent and limited visibility. Restrict Gemini to fictional demo status and workflow facts. <b>Harm?</b> Do not treat a report as emergency dispatch or let software decide repair quality. <b>Understandable?</b> Explain status and data use in plain language. <b>Publicly explainable?</b> Label AI explanations, show the source record and document human decisions.')
add('Digital trust rests on authentication, auditability, transparent status and a clear privacy notice. HTTPS, private API-to-database networking and restricted accounts protect access. The privacy notice explains Gemini and email delivery. Monitor service health and review changes before release. An official campus rollout must verify encryption, retention ownership, incident response and a data-protection contact before collecting real student information. These design measures do not constitute a legal compliance certification. See the National Privacy Commission source in References.');page()

title('12. Integration traceability matrix')
table(['Requirement','UI / interaction','API and logic','Tables / protection','Risk or ethical concern'],[
 ['Sign in','Login form, neutral error','POST /auth/login','users, sessions, audit_logs; bcrypt','Account abuse; avoid account enumeration'],
 ['Submit report','Category/location form, confirmation','POST /reports; schema validation','reports, history, notifications, audit; transaction','Minimize information; consent'],
 ['Edit / cancel','Edit form, update notes','PATCH /reports/:id; transitions','reports; owner + version checks','Prevent unauthorized changes'],
 ['Review / assign','Coordinator queue and action form','POST /reports/:id/transitions','reports, users, history; C role','Fair human triage'],
 ['Repair progress','Assigned work and notes','In Progress / Resolved transitions','reports, history, audit; assigned M only','Accountability for work'],
 ['Verify closure','Coordinator verify action','Resolved to Closed','reports, equipment, history; C only','Human responsibility'],
 ['Notifications','Notification list / read action','GET /notifications; PATCH read','notifications; own user filter','Avoid exposing others’ activity'],
 ['Assisted access','Assisted report / help page','POST /reports; assisted=true','reporter_id and created_by audited','Inclusive access; valid consent'],
 ['Summary / export','Analytics and CSV action','GET /summary; /export','scoped aggregate queries; C export','Minimize exported identity'],
 ['QR verification','QR card / public result','GET /verify/:id; Closed only','report + closure event, minimal fields','Link sharing and false claims'],
 ['AI assistant','Assistant and report shortcut','GET/POST /assistant; filtered Gemini context','reports and audit_logs; role scope; fictional allowlist','Incorrect explanations or excessive disclosure'],
 ['Audit access','Coordinator audit view','GET /audit; access logging','append-only audit privileges','Traceability with limited access'],
 ['Password recovery','Request/reset screens','forgot/reset endpoints; one-use','password_resets, users, sessions','Recovery security and service outage'],
 ],[76,104,110,110,95])
add('The same report ID joins the UI action, REST response, database row, status history, audit event and notification. The provided demo guide shows this trace using fictional records.','SmallText');page()

title('13. Testing, limitations and submission')
heading('Local evidence')
add('The final automated suite contains 33 passing tests against a fresh MySQL database and a temporary least-privilege account. It covers the main repair cycle, correction, cancellation, assignment restrictions, registration privilege injection, unauthorized record access, image validation, SQL injection search, CSV/summary/audit access, notifications, logout, reset replay, session revocation and UTC timestamps. The assistant test checks access, outbound context and fallback with a simulated Gemini response.')
add('The database restore drill compared all rows in all 12 tables. Microsoft Edge checks verified login, report submission, success feedback and cancellation. ESLint and the production frontend build are required final checks. Dependency audit and responsive review results belong in the verification record; do not infer formal accessibility certification from them.')
add('Hosted evidence: all three roles authenticated, a fictional request passed submission through coordinator closure, six history states and notifications persisted, public QR lookup excluded private details, and logout revoked the session. See docs/hosted-verification.json. Private source: https://github.com/AJRadaza/CampusFix.')
heading('Known limitations')
add('The Railway API, database and real password-reset email delivery are verified; complete human browser usability testing remains pending. New staff accounts need controlled administrator provisioning. Sessions do not survive reloads. Local reset mail is file-based. Search is simple substring search. Equipment history is available to maintenance staff; it uses fictional data. Rate limits are per process and need shared storage for multiple API instances. Photos in MySQL enlarge backups. The app has no configurable retention purge or administrator-proof audit sink.')
heading('Remaining submission evidence')
add('Confirm instructor topic approval and actual due dates. The private GitHub repository is pushed and CI passes. The hosted API/MySQL repair trace passes. Complete browser usability checks with real participants. Email delivery and reset security are verified. Conduct the five-participant study and document improvements. The four team roles are documented in docs/team.md. Complete and sign off each member’s genuine contribution report. Record a narrated 3-5 minute backup demo. Review the ten-slide deck and rehearse a 15-minute presentation with every member speaking.')
heading('AI assistance disclosure')
add('OpenAI Codex assisted with context retrieval, implementation, test creation, debugging, formatting, diagrams and documentation. The group must review every part, understand the architecture and controls, verify statements and cite the tools. No team activity, interview, participant result, video or deployment has been invented.');page()

title('14. References and appendices')
refs=[
 'Course project handout. (n.d.). Integrated Final Project: Mechanics and Guidelines [Unpublished course guidelines supplied by the user].',
 'Express. (n.d.). Production best practices: Security. https://expressjs.com/en/advanced/best-practice-security.html',
 'Oracle. (n.d.). MySQL 8.4 reference manual: Adding accounts, assigning privileges, and dropping accounts. https://dev.mysql.com/doc/refman/8.4/en/creating-accounts.html',
 'Vite. (n.d.). Getting started. https://vite.dev/guide/',
 'Railway. (n.d.). Private networking. https://docs.railway.com/networking/private-networking/how-it-works',
 'Vercel. (n.d.). Vite on Vercel. https://vercel.com/docs/frameworks/frontend/vite',
 'National Privacy Commission. (2012). Republic Act No. 10173: Data Privacy Act of 2012. https://privacy.gov.ph/data-privacy-act/',
 'Meta Open Source. (n.d.). React. https://react.dev/',
 'Lucide. (n.d.). Lucide React. https://lucide.dev/guide/packages/lucide-react',
 'Google. (n.d.). Gemini API additional terms. https://aistudio.google.com/docs/terms',
 'OpenAI. (n.d.). Codex [AI coding assistant]. https://openai.com/codex/',
]
for ref in refs:add(escape(ref),'SmallText')
heading('Repository appendices')
table(['Artifact','Location'],[['Schema and reference data','database/schema.sql; database/reference-data.sql'],['Permissions template','database/permissions.sql'],['Setup and code map','README.md'],['Endpoint documentation','docs/api.md'],['Hosting and scaling','docs/deployment.md; Dockerfile; .railway/railway.ts; vercel.json'],['Restore evidence','docs/backup-restore-evidence.json'],['Study worksheet','docs/usability-study.csv'],['Individual contribution drafts','docs/contributions/; docs/team.md'],['Recording guide','docs/demo-script.md'],['Submission status','docs/submission-checklist.md']],[180,315])
add('Dependency versions are pinned in package-lock.json. Library licenses are supplied in their npm packages. Use only fictional records during the assessment unless the university approves a real-data rollout.','SmallText')

def footer(c,doc):
 c.saveState();c.setStrokeColor(colors.HexColor('#d8e2cf'));c.line(50,39,W-50,39);c.setFont('Helvetica',8);c.setFillColor(colors.HexColor(MUTED));c.drawString(50,25,'CampusFix / Integrated final project / 29 November 2026');c.drawRightString(W-50,25,str(doc.page));c.restoreState()
SimpleDocTemplate(str(OUT/'CampusFix-project-report.pdf'),pagesize=A4,rightMargin=50,leftMargin=50,topMargin=47,bottomMargin=53,title='CampusFix Integrated Final Project',author='Arianne Jay Radaza; Jesrelle Enolpe; Loui Canja; Justine Villan').build(story,onFirstPage=footer,onLaterPages=footer)
print('Report and diagrams built in docs/.')
