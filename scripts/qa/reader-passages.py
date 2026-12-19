"""End-to-end smoke of Kin's EPUB reading instruments. Start Vite or its preview first.
Requires Python Playwright and Chromium (python -m playwright install chromium).
Usage: python scripts/qa/reader-passages.py http://localhost:5173 [chromium-executable]
No accounts, database, external text or test-only app hooks are used.
"""
import re
import sys
from playwright.sync_api import expect, sync_playwright

base = (sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:5173').rstrip('/')
extra = {'executable_path': sys.argv[2]} if len(sys.argv) > 2 else {}
quote = 'At six the street belongs'

def run(browser, size, reduced):
    context = browser.new_context(viewport=size, reduced_motion=reduced)
    page = context.new_page()
    expect.set_options(timeout=18000)
    page_errors = []
    def error(e):
        page_errors.append(e.stack or str(e))
        print('Browser error:', page_errors[-1], flush=True)
    page.on('pageerror', error)
    page.goto(base + '/', wait_until='domcontentloaded')
    page.get_by_role('list').locator('a[href="/reader/kin-sample-quiet-hours"]').click()
    page.wait_for_url('**/reader/kin-sample-quiet-hours')
    frame = page.frame_locator('iframe').first
    expect(frame.get_by_role('heading', name='Before the Shutters')).to_be_visible()
    page.get_by_role('button', name='Show reading controls').click()
    expect(page.get_by_role('navigation', name='Page navigation')).to_contain_text('Chapter 1 of 3')
    expect(page.get_by_role('button', name='Bookmark this page')).to_be_enabled()
    assert page.get_by_role('button', name='Previous page').is_disabled()
    if size['width'] < 600:
        # A large-text reader has several actual screenfuls within one spine section.
        # Jump away from screen 2, not the chapter start, to guard exact CFI restoration.
        for _ in range(3): frame.locator('body').press('+')
        expect(page.locator('.rr-position span')).to_have_text(re.compile(r'^Page 1 of [2-9]'))

    expect(page.locator('iframe').first).to_have_attribute('title', re.compile('^Book content'))
    # Chrome doesn't intercept this via window: keydown originates in the book iframe.
    frame.locator('body').press('Control+f')
    expect(page.get_by_role('dialog').get_by_role('searchbox')).to_be_focused()
    page.keyboard.press('Escape')
    expect(page.get_by_role('dialog')).to_have_count(0)

    # Select the actual published paragraph through a native DOM Range, not a synthetic
    # rendition event. epub.js itself must convert it to a CFI and deliver the action.
    para = frame.get_by_text(re.compile('^At six the street'))
    para.evaluate("""(element, text) => {
        const range = document.createRange(), node = element.firstChild;
        range.setStart(node, 0); range.setEnd(node, text.length);
        const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
    }""", quote)
    page.get_by_role('button', name='Save passage', exact=True).click()
    expect(page.get_by_text('Passage saved in Bookmarks', exact=True)).to_be_visible()
    expect(page.locator('g.kin-saved-passage')).to_have_count(1)

    def menu(view):
        page.get_by_role('button', name='Tools', exact=True).click()
        page.get_by_role('button', name=re.compile(view)).click()

    navigation = page.get_by_role('navigation', name='Page navigation')
    if not navigation.get_by_role('button', name='Next page').is_disabled():
        count = re.search(r'Page 1 of (\d+)', navigation.inner_text())
        if count and int(count.group(1)) > 1:
            navigation.get_by_role('button', name='Next page').click()
            expect(navigation).to_contain_text('Page 2 of')
    held_position = navigation.locator('.rr-position span').inner_text()
    held_x = page.locator('iframe').first.bounding_box()['x']
    if size['width'] < 600:
        assert held_position.startswith('Page 2 of '), held_position
        assert held_x < 0, 'Fixture must start the detour from a physically scrolled second column'
    menu('^Chapters$')
    page.get_by_role('button', name=re.compile('A Window Seat')).click()
    close = page.get_by_role('button', name='Close Tools')
    if close.count(): close.click()
    expect(frame.get_by_role('heading', name='A Window Seat')).to_be_visible()
    expect(navigation.locator('.rr-position span')).to_have_text(re.compile(r'^Page 1 of \d+ · Chapter 2 of 3$'))
    page.get_by_role('button', name='Back to my place').click()
    expect(page.get_by_role('navigation', name='Page navigation')).to_contain_text('Chapter 1 of 3')
    expect(navigation.locator('.rr-position span')).to_have_text(held_position)
    page.wait_for_function(
        """x => {
            const frame = document.querySelector('iframe[title="Book content: Before the Shutters"]');
            return frame && Math.abs(frame.getBoundingClientRect().x - x) <= 1;
        }""",
        arg=held_x,
    )
    expect(page.get_by_role('button', name='Back to my place')).to_have_count(0)
    # Fresh open, including a fresh rendition: passage mark must be reconstructed.
    page.reload(wait_until='domcontentloaded')
    expect(page.frame_locator('iframe').first.get_by_role('heading', name='Before the Shutters')).to_be_visible()
    expect(page.locator('g.kin-saved-passage')).to_have_count(1)
    page.get_by_role('button', name='Show reading controls').click()
    menu('^Bookmarks')
    expect(page.get_by_role('button', name=re.compile('^At six'))).to_be_visible()
    page.get_by_role('button', name=re.compile('^Remove bookmark: At six')).click()
    page.get_by_role('button', name='Close Tools').click()
    expect(page.locator('g.kin-saved-passage')).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), 'Reader horizontally overflows'
    assert not page_errors, page_errors
    print(f"PASS {size['width']}x{size['height']} motion={reduced}: shelf, mark, chapter detour, return, reopen, remove.")
    context.close()

with sync_playwright() as pw:
    browser = pw.chromium.launch(**extra)
    for size, reduced in [({'width': 1194, 'height': 834}, 'no-preference'), ({'width': 390, 'height': 844}, 'reduce')]:
        run(browser, size, reduced)
    # Opening a broken archive must not hang on book.ready. Retry fetches the original.
    ctx = browser.new_context()
    broken = ctx.new_page()
    broken.route('**/reading-room/quiet-hours.epub',
                 lambda route: route.fulfill(body=b'not a book', content_type='application/epub+zip'))
    broken.goto(base + '/')
    broken.get_by_role('list').locator('a[href="/reader/kin-sample-quiet-hours"]').click()
    expect(broken.get_by_role('heading', name='Unable to display this book')).to_be_visible()
    broken.unroute('**/reading-room/quiet-hours.epub')
    broken.get_by_role('button', name='Retry', exact=True).click()
    expect(broken.frame_locator('iframe').first.get_by_role('heading', name='Before the Shutters')).to_be_visible()
    print('PASS invalid EPUB: visible error and retry recovery.')
    ctx.close()
    browser.close()
