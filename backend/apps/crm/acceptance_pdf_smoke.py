"""Self-contained PDF engine probe for the production image (no database)."""
import base64
import io

from PIL import Image
from .acceptance_pdf_portable import render_portable_pdf


def smoke_html():
    logo = io.BytesIO()
    Image.new('RGBA', (80, 80), (60, 140, 210, 180)).save(logo, format='PNG')
    photo = io.BytesIO()
    Image.new('RGB', (800, 1200), (120, 150, 180)).save(photo, format='JPEG')
    logo_data = base64.b64encode(logo.getvalue()).decode('ascii')
    photo_data = base64.b64encode(photo.getvalue()).decode('ascii')
    photos = ''.join(
        f'<figure class="photo-card"><img src="data:image/jpeg;base64,{photo_data}"><figcaption>Фото {i}</figcaption></figure>'
        for i in range(8)
    )
    return f"""<!doctype html><html lang="uk"><head><meta charset="utf-8"></head><body>
    <main class="sheet">
    <header class="top"><div class="brand"><img class="logo" src="data:image/png;base64,{logo_data}"><div class="company"><h1>Тестове СТО</h1><p>Україна</p></div></div><div class="doc-head"><h2>Акт приймання автомобіля</h2><div>Акт №1</div><span>ЗАФІКСОВАНО</span></div></header>
    <div class="client"><div class="info"><span>Клієнт</span><b>Тестовий клієнт</b></div><div class="info"><span>Телефон</span><b>—</b></div></div>
    <section class="text-section"><div class="section-title">Скарга клієнта</div><div class="text-box">Перевірка українського тексту та символів: Ґ Є І Ї ₴ &amp; &lt;.</div></section>
    <section class="photo-section"><div class="section-title">Фотофіксація</div><div class="photo-grid">{photos}</div></section>
    <section class="terms"><div class="section-title">Додаткові умови</div><div>{'Довгий український текст умов документа. ' * 180}</div></section>
    <div class="signatures"><div class="sign"><b>Авто передав</b>Тестовий клієнт<br>Підпис: __________</div><div class="sign"><b>Авто прийняв</b>Представник СТО<br>Підпис: __________</div></div>
    <div class="audit"><span>Код фіксації: TEST</span></div>
    </main></body></html>"""


def run_smoke():
    import re
    result = render_portable_pdf(smoke_html())
    pages = len(re.findall(rb'/Type\s*/Page\b', result))
    if not result.startswith(b'%PDF-') or len(result) < 5000 or pages < 2:
        raise RuntimeError('Acceptance PDF image smoke check failed')
    print(f'Acceptance PDF portable smoke OK: {pages} pages, {len(result)} bytes')
    return result


if __name__ == '__main__':
    run_smoke()
