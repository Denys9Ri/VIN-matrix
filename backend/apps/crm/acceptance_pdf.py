"""Print the authenticated acceptance act HTML with Chromium."""
from playwright.sync_api import sync_playwright


def render_acceptance_pdf(html):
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
