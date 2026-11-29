"""Create four one-page fillable contribution drafts; members supply their own evidence."""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'docs' / 'contributions'
OUTPUT.mkdir(parents=True, exist_ok=True)
MEMBERS = [
    ('arianne-jay-radaza', 'Arianne Jay Radaza', 'Project manager / Backend developer'),
    ('jesrelle-enolpe', 'Jesrelle Enolpe', 'UI/UX'),
    ('loui-canja', 'Loui Canja', 'Frontend developer'),
    ('justine-villan', 'Justine Villan', 'Database developer'),
]
GREEN = colors.HexColor('#284f40')
MUTED = colors.HexColor('#60745a')
WIDTH, HEIGHT = A4

for slug, name, role in MEMBERS:
    output = OUTPUT / f'{slug}.pdf'
    page = canvas.Canvas(str(output), pagesize=A4)
    page.setTitle(f'CampusFix contribution draft - {name}')
    page.setAuthor('CampusFix; member evidence pending')
    page.setFillColor(GREEN)
    page.setFont('Helvetica-Bold', 19)
    page.drawString(45, HEIGHT - 52, 'Individual contribution report')
    page.setFont('Helvetica-Bold', 11)
    page.drawString(45, HEIGHT - 73, 'DRAFT - member evidence and sign-off required')
    page.setFont('Helvetica', 12)
    page.drawString(45, HEIGHT - 101, name)
    page.drawString(45, HEIGHT - 120, role)
    page.setFillColor(MUTED)
    page.setFont('Helvetica', 9)
    page.drawString(45, HEIGHT - 142, 'Assigned role supplied by Arianne Jay Radaza. No completed work is claimed by this draft.')
    form = page.acroForm

    def field(key, title, hint, top, height):
        page.setFillColor(GREEN)
        page.setFont('Helvetica-Bold', 11)
        page.drawString(45, top, title)
        page.setFillColor(MUTED)
        page.setFont('Helvetica', 8.5)
        page.drawString(45, top - 14, hint)
        form.textfield(name=key, tooltip=title, x=45, y=top - 24 - height,
                       width=WIDTH - 90, height=height, value='', fontSize=10,
                       fontName='Helvetica', textColor=GREEN,
                       borderColor=colors.HexColor('#bbcbb0'), fillColor=colors.white,
                       borderWidth=0.7, forceBorder=True, fieldFlags='multiline')

    field('work_completed', 'Work personally completed',
          'Describe actual work. Distinguish original work from AI-assisted work you reviewed or changed.',
          664, 104)
    field('evidence', 'Evidence and dates',
          'List tasks, dates, commit links or file/page references, and your specific contribution.',
          511, 91)
    field('technical_explanation', 'Technical explanation and review',
          'Explain one action, its permission check, saved data, user feedback and any corrections you verified.',
          371, 75)
    field('collaboration_ai', 'Collaboration and AI assistance',
          'Record real coordination, peer review and how Codex or other tools assisted you.',
          247, 65)
    page.setFillColor(GREEN)
    page.setFont('Helvetica', 10)
    page.drawString(45, 121, 'Assessment period:')
    form.textfield(name='period', tooltip='Assessment period', x=142, y=114,
                   width=WIDTH-187, height=21, fontSize=10, borderWidth=.7,
                   borderColor=MUTED, forceBorder=True)
    page.drawString(45, 83, 'Member approval:')
    form.textfield(name='approval', tooltip='Member approval or signature reference', x=142, y=76,
                   width=240, height=21, fontSize=10, borderWidth=.7,
                   borderColor=MUTED, forceBorder=True)
    page.drawString(397, 83, 'Date:')
    form.textfield(name='date', tooltip='Member review date', x=425, y=76,
                   width=WIDTH-470, height=21, fontSize=10, borderWidth=.7,
                   borderColor=MUTED, forceBorder=True)
    page.setFillColor(MUTED)
    page.setFont('Helvetica', 8)
    page.drawString(45, 38, 'CampusFix / Integrated final project / Fill with genuine evidence before submission')
    page.showPage()
    page.save()
    document = PdfReader(output)
    assert len(document.pages) == 1
    assert len(document.get_fields()) == 7
    print(f'Created one-page fillable draft for {name}.')
