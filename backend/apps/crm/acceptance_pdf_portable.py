"""Portable A4 renderer for the existing acceptance document, without Chromium."""
import base64
import io
from html import escape
from html.parser import HTMLParser
from pathlib import Path

from PIL import Image as PillowImage
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle,
)


class Node:
    def __init__(self, tag='', attrs=()):
        self.tag = tag
        self.attrs = dict(attrs)
        self.children = []

    def text(self):
        if self.tag == 'br':
            return '\n'
        return ''.join(child.text() if isinstance(child, Node) else child for child in self.children)

    def nodes(self):
        return [child for child in self.children if isinstance(child, Node)]

    def has(self, name):
        return name in self.attrs.get('class', '').split()

    def find(self, name):
        for child in self.nodes():
            if child.has(name):
                return child
            found = child.find(name)
            if found:
                return found
        return None


class ActParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node()
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs)
        self.stack[-1].children.append(node)
        if tag not in {'img', 'br', 'meta', 'link', 'hr', 'input', 'source'}:
            self.stack.append(node)

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def _fonts():
    candidates = [
        ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'),
        ('/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf', '/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf'),
        ('/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'),
    ]
    for regular, bold in candidates:
        if Path(regular).is_file() and Path(bold).is_file():
            pdfmetrics.registerFont(TTFont('ActRegular', regular))
            pdfmetrics.registerFont(TTFont('ActBold', bold))
            return
    raise RuntimeError('PDF Cyrillic fonts are not installed')


def render_portable_pdf(html):
    parser = ActParser()
    parser.feed(html)
    sheet = parser.root.find('sheet')
    if sheet is None:
        raise ValueError('Acceptance document sheet is missing')
    _fonts()
    output = io.BytesIO()
    margin = 10 * mm
    doc = SimpleDocTemplate(output, pagesize=A4, leftMargin=margin, rightMargin=margin,
                            topMargin=margin, bottomMargin=margin)
    width = doc.width - 12
    ink = colors.HexColor('#0f172a')
    border = colors.HexColor('#dbe4ef')
    styles = {
        'body': ParagraphStyle('ActBody', fontName='ActRegular', fontSize=10, leading=14, textColor=ink),
        'label': ParagraphStyle('ActLabel', fontName='ActBold', fontSize=8, leading=11, textColor=colors.HexColor('#475569')),
        'bold': ParagraphStyle('ActBold', fontName='ActBold', fontSize=11, leading=15, textColor=ink),
        'title': ParagraphStyle('ActTitle', fontName='ActBold', fontSize=15, leading=19, alignment=TA_RIGHT, textColor=ink),
        'small': ParagraphStyle('ActSmall', fontName='ActRegular', fontSize=8, leading=11, textColor=colors.HexColor('#475569')),
    }
    def para(value, kind='body'):
        return Paragraph(escape(str(value)).replace('\n', '<br/>') or ' ', styles[kind])

    def image(node, max_width, max_height):
        src = node.attrs.get('src', '')
        if not src.startswith(('data:image/jpeg;base64,', 'data:image/png;base64,')):
            raise ValueError('Only embedded image data is accepted')
        stream = io.BytesIO(base64.b64decode(src.split(',', 1)[1], validate=True))
        with PillowImage.open(stream) as source:
            w, h = source.size
        scale = min(max_width / w, max_height / h)
        stream.seek(0)
        return Image(stream, width=w * scale, height=h * scale)

    def table(rows, widths, boxed=False):
        result = Table(rows, colWidths=widths, hAlign='LEFT', splitInRow=1)
        commands = [('VALIGN', (0, 0), (-1, -1), 'TOP'),
                    ('TOPPADDING', (0, 0), (-1, -1), 5),
                    ('BOTTOMPADDING', (0, 0), (-1, -1), 5)]
        if boxed:
            commands += [('GRID', (0, 0), (-1, -1), .5, border),
                         ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#f8fafc'))]
        result.setStyle(TableStyle(commands))
        return result

    story = []
    for node in sheet.nodes():
        if node.has('top'):
            brand = node.find('brand')
            company = node.find('company')
            head = node.find('doc-head')
            left = []
            logo = brand.find('logo') if brand else None
            if logo:
                left.append(image(logo, 16 * mm, 16 * mm))
            if company:
                left.extend(para(n.text(), 'bold' if n.tag == 'h1' else 'small') for n in company.nodes())
            right = [para(n.text(), 'title' if n.tag == 'h2' else 'bold') for n in head.nodes()] if head else []
            story.append(table([[left, right]], [width * .48, width * .52]))
        elif node.has('client') or node.has('meta'):
            columns = 2 if node.has('client') else 3
            cells = [[para(n.text(), 'label' if n.tag == 'span' else 'bold') for n in cell.nodes()] for cell in node.nodes()]
            rows = [cells[i:i+columns] + [''] * max(0, columns-len(cells[i:i+columns])) for i in range(0, len(cells), columns)]
            if rows:
                story.append(table(rows, [width / columns] * columns, boxed=True))
        elif node.has('photo-section'):
            title = node.find('section-title')
            grid = node.find('photo-grid')
            if title:
                story.append(para(title.text(), 'bold'))
            for card in grid.nodes() if grid else []:
                parts = []
                for item in card.nodes():
                    if item.tag == 'img':
                        parts.append(image(item, width * .93, 75 * mm))
                    else:
                        parts.append(para(item.text(), 'small'))
                parts.append(Spacer(1, 5))
                story.append(KeepTogether(parts))
        elif node.has('signatures'):
            cells = []
            for sign in node.nodes():
                # Keep the original signature text, including the party names.
                cells.append([para('\n'.join(child.text() if isinstance(child, Node) else child.strip() for child in sign.children if isinstance(child, Node) or child.strip()))])
            if len(cells) == 2:
                story.append(KeepTogether([Spacer(1, 10), table([cells], [width / 2] * 2)]))
        elif node.has('audit'):
            story.append(para(' · '.join(n.text() for n in node.nodes()), 'small'))
        elif node.has('text-section') or node.has('terms'):
            for item in node.nodes():
                story.append(para(item.text(), 'bold' if item.has('section-title') else 'body'))
        else:
            story.append(para(node.text(), 'small'))
        story.append(Spacer(1, 5))
    if not story:
        raise ValueError('Empty acceptance document')
    doc.build(story)
    return output.getvalue()
