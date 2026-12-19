"""Browser acceptance checks against Kin's actual production web entry point.

npm ci && npm run build && npm run preview -- --port 4173
python -m pip install playwright && python -m playwright install chromium
python scripts/verify-reading-room.py
Optional KIN_URL, KIN_ENGINE (chromium/webkit), KIN_CHROMIUM/KIN_WEBKIT (optional executable), KIN_SCREENSHOTS (output directory).
No real books, accounts or cloud services are needed.
"""
import os
import re
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = os.getenv("KIN_URL", "http://127.0.0.1:4173").rstrip("/")
endpoint = urlparse(URL)
if endpoint.scheme not in ("http", "https") or endpoint.hostname not in ("localhost", "127.0.0.1", "::1") or endpoint.path:
    raise ValueError("Use a local test preview origin, never a live deployment.")
OUT = os.getenv("KIN_SCREENSHOTS")
BOOKS = ROOT / "public" / "reading-room"


def screenshot(page, name):
    if OUT:
        Path(OUT).mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(Path(OUT) / f"{name}.png"), animations="disabled", timeout=10000)


def controls(page):
    page.locator("button[aria-label='Show reading controls'], header[aria-label='Reading controls']").first.wait_for()
    reveal = page.get_by_role("button", name="Show reading controls")
    if reveal.is_visible():
        reveal.click()
    expect(page.get_by_role("navigation", name="Page navigation")).to_be_visible()


def shelf(page):
    page.goto(URL + "/", wait_until="domcontentloaded")
    expect(page.get_by_role("heading", name="On the shelf")).to_be_visible()


def no_overflow(page):
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), "Horizontal page overflow"


def element_text(page, name):
    return page.get_by_role("button", name=re.compile(name, re.I))


def study(browser, name, width, height):
    context = browser.new_context(viewport={"width":width, "height":height}, reduced_motion="reduce" if width < 500 else "no-preference",
                                  has_touch=width < 500, device_scale_factor=1)
    # Books, authentication and reading positions must work without external services.
    cloud_attempts = []
    def route(r):
        u = urlparse(r.request.url)
        if u.scheme not in ("http","https") or u.netloc == urlparse(URL).netloc:
            r.continue_()
        else:
            if "supabase" in (u.hostname or ""): cloud_attempts.append(r.request.method + " " + u.path)
            r.abort()
    context.route("**/*", route)
    page = context.new_page()
    page.set_default_timeout(10000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    import_warnings = []
    page.on("console", lambda msg: import_warnings.append(msg.text) if msg.text.startswith("[Kin] Local book import:") else None)
    try:
        shelf(page)
        expect(page.get_by_role("link", name="Open sample")).to_be_visible()
        no_overflow(page)
        screenshot(page, name+"-shelf")
        # Search, reset and combine a format filter without losing the rest of the shelf.
        page.keyboard.press("/")
        expect(page.get_by_role("textbox", name="Search your library")).to_be_focused()
        page.keyboard.type("no such book in kin")
        expect(page.get_by_role("heading", name="No matching books")).to_be_visible()
        page.get_by_role("button", name="Clear filters").click()
        page.get_by_role("button", name="PDF", exact=True).click()
        expect(page.get_by_role("list").locator("a[href='/reader/kin-sample-quiet-hours']")).to_have_count(0)
        expect(page.get_by_role("list").locator("a[href='/reader/kin-sample-field-guide']")).to_be_visible()
        page.get_by_role("button", name="All books").click()
        page.get_by_role("link", name="Open sample").click()
        expect(page.frame_locator("iframe").first.get_by_role("heading", name="Before the Shutters")).to_be_visible(timeout=20000)
        controls(page)
        screenshot(page, name+"-epub")
        page.get_by_role("button", name="Tools", exact=True).click()
        element_text(page, "^chapters").click()
        element_text(page, "What Stays").click()
        expect(page.frame_locator("iframe").get_by_role("heading", name="What Stays")).to_be_visible()
        controls(page)
        mark = page.get_by_role("button", name="Bookmark this page")
        mark.click()
        expect(mark).to_have_attribute("aria-pressed", "true")
        shelf(page)
        page.get_by_role("link", name="Continue reading").click()
        expect(page.frame_locator("iframe").get_by_role("heading", name="What Stays")).to_be_visible()
        controls(page)
        expect(page.get_by_role("button", name="Bookmark this page")).to_have_attribute("aria-pressed", "true")
        shelf(page)
        page.get_by_role("button", name="Add a book").click()
        modal = page.get_by_role("dialog", name="Add a book")
        file_input = modal.locator("input[type=file]")
        file_input.set_input_files({"name":"not-a-book.pdf","mimeType":"application/pdf","buffer":b"not a PDF"})
        expect(modal.get_by_role("alert")).to_be_visible()
        file_input.set_input_files({"name":"My pocket guide.pdf","mimeType":"application/pdf","buffer":(BOOKS/"field-guide.pdf").read_bytes()})
        expect(modal.get_by_role("textbox", name="Book title")).to_have_value("My pocket guide")
        modal.get_by_role("button", name="Open book").click()
        pdf = page.locator(".react-pdf__Page")
        expect(pdf.locator("canvas")).to_be_visible(timeout=20000)
        controls(page)
        expect(page.get_by_role("navigation", name="Page navigation")).to_contain_text("Page 1 of 4")
        page.get_by_role("button", name="Tools", exact=True).click()
        element_text(page, "Search book").click()
        field = page.get_by_label("Search this book")
        field.fill("bORRow a SHADOW")
        field.press("Enter")
        element_text(page, "borrow a shadow").first.click()
        expect(pdf).to_have_attribute("data-page-number", "3")
        expect(pdf.locator("mark").first).to_be_visible()
        controls(page)
        # The transparent selectable/search layer can appear before react-pdf reveals its
        # canvas, especially on WebKit. Do not certify or capture a blank PDF page.
        canvas = pdf.locator("canvas")
        expect(canvas).to_be_visible(timeout=20000)
        rendered_ink = canvas.evaluate("""c => {
            const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            for (let i = 0; i < pixels.length; i += 16) {
                if (pixels[i + 3] > 200 && pixels[i] < 140 && pixels[i + 1] < 140 && pixels[i + 2] < 140) return true;
            }
            return false;
        }""")
        assert rendered_ink, "The known PDF fixture has no painted ink"
        screenshot(page, name+"-pdf-result")
        page.get_by_role("button", name="Back to my place").click()
        expect(pdf).to_have_attribute("data-page-number","1")
        page.get_by_role("button", name="Next page").click()
        expect(pdf).to_have_attribute("data-page-number","2")
        page.reload(wait_until="domcontentloaded")
        expect(pdf).to_have_attribute("data-page-number","2")
        expect(pdf.locator("canvas")).to_be_visible()
        no_overflow(page)
        shelf(page)
        expect(page.get_by_role("list").get_by_role("link", name=re.compile(r"My pocket guide")).filter(has=page.get_by_role("heading", name="My pocket guide"))).to_be_visible()
        page.get_by_role("link", name="Continue reading").click()
        expect(pdf).to_have_attribute("data-page-number","2")

        # The EPUB import path also exercises reopening a local IndexedDB blob, not just the bundled sample URL.
        shelf(page)
        page.get_by_role("button", name="Add a book").click()
        modal = page.get_by_role("dialog", name="Add a book")
        modal.locator("input[type=file]").set_input_files({"name":"Private essays.epub","mimeType":"application/epub+zip","buffer":(BOOKS/"quiet-hours.epub").read_bytes()})
        modal.get_by_role("button", name="Open book").click()
        expect(page.frame_locator("iframe").first.get_by_role("heading", name="Before the Shutters")).to_be_visible()
        page.reload(wait_until="domcontentloaded")
        expect(page.frame_locator("iframe").first.get_by_role("heading", name="Before the Shutters")).to_be_visible()
        assert not errors, f"Uncaught app errors: {errors}"
        assert not cloud_attempts, f"Local reading attempted cloud access: {cloud_attempts}"
        print(f"PASS {name}: / → filter → EPUB → chapter → bookmark → resume; import → PDF → search → return → turn → reload → resume; local EPUB → reload.")
    except Exception:
        print(f"FAIL {name} at {page.url}\n{page.locator('body').inner_text()[:1600]}\nErrors: {errors}\nDevice imports: {import_warnings}\nCloud: {cloud_attempts}")
        screenshot(page, name+"-failure")
        raise
    finally:
        context.close()


if __name__ == "__main__":
    with sync_playwright() as driver:
        engine = os.getenv("KIN_ENGINE", "chromium")
        if engine not in ("chromium", "webkit"):
            raise ValueError("KIN_ENGINE must be chromium or webkit")
        browser = getattr(driver, engine).launch(executable_path=os.getenv("KIN_" + engine.upper()))
        try:
            study(browser, "desktop", 1365, 900)
            study(browser, "phone", 390, 844)
        finally:
            browser.close()
