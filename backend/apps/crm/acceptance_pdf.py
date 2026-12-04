"""Print the authenticated acceptance act HTML with Chromium."""
import logging

logger = logging.getLogger('vin_matrix.api')


def _render_chromium(html):
    from playwright.sync_api import sync_playwright
    # The document builder embeds only authorised storage assets. Do not allow
    # arbitrary scripts, external network access or access to local files.
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(timeout=12000)
        try:
            context = browser.new_context(
                java_script_enabled=False,
                viewport={'width': 1200, 'height': 1400},
                service_workers='block',
            )
            try:
                context.route('**/*', lambda route: route.continue_() if route.request.url.startswith('data:') else route.abort())
                page = context.new_page()
                page.set_default_timeout(15000)
                page.emulate_media(media='print')
                page.set_content(html, wait_until='load')
                return page.pdf(format='A4', prefer_css_page_size=True, print_background=True)
            finally:
                context.close()
        finally:
            browser.close()


def _render_portable(html):
    from .acceptance_pdf_portable import render_portable_pdf
    return render_portable_pdf(html)


def render_acceptance_pdf(html):
    import os

    # Explicit engine labels keep error handling independent of callable attributes.
    # Import each optional engine only when it is actually attempted.
    engines = [('portable', _render_portable), ('chromium', _render_chromium)]
    if os.environ.get('ACCEPTANCE_PDF_RENDERER', '').lower() == 'chromium':
        engines.reverse()
    for index, (name, render) in enumerate(engines):
        try:
            payload = render(html)
            if not isinstance(payload, bytes) or not payload.startswith(b'%PDF-'):
                raise ValueError('Renderer did not return a PDF')
            return payload
        except Exception:
            # The configured VIN Matrix logger attaches the request ID.
            logger.exception('Acceptance PDF renderer %s failed', name)
            if index == len(engines) - 1:
                raise
