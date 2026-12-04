import base64
import io
import re

from django.test import SimpleTestCase
from PIL import Image

from .acceptance_pdf import _render_chromium, render_acceptance_pdf
from .acceptance_pdf_smoke import run_smoke


class AcceptancePdfRenderTests(SimpleTestCase):
    def test_portable_production_image_smoke(self):
        self.assertTrue(run_smoke().startswith(b'%PDF-'))

    def test_native_print_renders_multiple_pages_with_embedded_photos(self):
        stream = io.BytesIO()
        Image.new('RGB', (600, 900), 'steelblue').save(stream, format='JPEG')
        image = base64.b64encode(stream.getvalue()).decode('ascii')
        cards = ''.join(
            f'<figure><img src="data:image/jpeg;base64,{image}"><figcaption>Фото {i}</figcaption></figure>'
            for i in range(9)
        )
        html = f"""<!doctype html><html lang="uk"><meta charset="utf-8">
        <style>@page{{size:A4;margin:10mm}}body{{margin:0;font-family:Arial,sans-serif}}
        figure{{display:inline-block;width:48%;margin:0 1% 8px 0;break-inside:avoid}}
        img{{width:100%;height:58mm;object-fit:contain}}</style>
        <h1>Акт приймання автомобіля</h1><p>Дані клієнта та автомобіля</p>
        {cards}<p>Підпис клієнта і представника</p></html>"""
        result = _render_chromium(html)
        self.assertTrue(result.startswith(b'%PDF-'))
        self.assertGreater(len(result), 5000)
        self.assertGreaterEqual(len(re.findall(rb'/Type\s*/Page\b', result)), 2)
