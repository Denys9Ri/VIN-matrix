"""Print the authenticated acceptance act HTML with Chromium."""
import logging

logger = logging.getLogger(__name__)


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


def render_acceptance_pdf(html):
    import os
    from .acceptance_pdf_portable import render_portable_pdf

    # The default is independent of browser binaries, shared memory and
    # browser startup permissions. Native printing remains opt-in.
    engines = [render_portable_pdf, _render_chromium]
    if os.environ.get('ACCEPTANCE_PDF_RENDERER', '').lower() == 'chromium':
        engines.reverse()
    for index, render in enumerate(engines):
        try:
            payload = render(html)
            if not payload.startswith(b'%PDF-'):
                raise ValueError('Renderer did not return a PDF')
            return payload
        except Exception as exc:
            logger.warning('Acceptance PDF renderer %s failed (%s)', render.__name__, type(exc).__name__)
            if index == len(engines) - 1:
                raise
