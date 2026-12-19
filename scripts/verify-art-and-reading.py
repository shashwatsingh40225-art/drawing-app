"""Exercise the reading and original art paths against the built app.

Run after npm run build and npm run preview. Uses local demo data only.
Optional KIN_URL, KIN_ENGINE, KIN_CHROMIUM/KIN_WEBKIT and KIN_SCREENSHOTS.
"""
import os
import re
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

URL = os.getenv("KIN_URL", "http://127.0.0.1:4173").rstrip("/")
OUT = os.getenv("KIN_SCREENSHOTS")


def screenshot(page, name):
    if OUT:
        Path(OUT).mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(Path(OUT) / f"art-{name}.png"), animations="disabled")


def main_nav(page):
    return page.get_by_role("navigation", name="Main navigation")


def check(browser, name, width, height):
    context = browser.new_context(viewport={"width": width, "height": height},
                                  has_touch=width < 500, reduced_motion="reduce")
    # All artwork and book examples are bundled. Never access a real cloud account during this test.
    context.route("**/*", lambda route: route.continue_() if urlparse(route.request.url).netloc == urlparse(URL).netloc else route.abort())
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(URL + "/", wait_until="domcontentloaded")
    expect(page.get_by_role("heading", level=1, name="Reading room.")).to_be_visible()
    expect(main_nav(page).get_by_role("link", name="Reading room")).to_have_attribute("aria-current", "location")
    art = main_nav(page).get_by_role("link", name="Art collection")
    expect(art).to_be_in_viewport()
    sample = page.get_by_role("link", name="Open sample")
    expect(sample).to_be_in_viewport()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    screenshot(page, name + "-reading")
    sample.click()
    expect(page.frame_locator("iframe").first.get_by_role("heading", name="Before the Shutters")).to_be_visible()
    page.get_by_role("button", name="Show reading controls").click()
    # A chapter can occupy more than one screen, depending on engine and text metrics.
    # Pick it explicitly; this check is about returning from art, not page geometry.
    page.get_by_role("button", name="Tools", exact=True).click()
    page.get_by_role("button", name="Chapters", exact=True).click()
    page.get_by_role("button", name=re.compile("A Window Seat")).click()
    expect(page.frame_locator("iframe").first.get_by_role("heading", name="A Window Seat")).to_be_visible(timeout=20000)
    show = page.get_by_role("button", name="Show reading controls")
    if show.is_visible():
        show.click()
    page.get_by_role("link", name="Return to library").click()
    expect(page.get_by_role("link", name="Continue reading")).to_be_visible()
    art.click()
    expect(page).to_have_url(re.compile(r"/art$"))
    expect(page.get_by_role("heading", level=1, name="Art collection.")).to_be_visible()
    expect(main_nav(page).get_by_role("link", name="Art collection")).to_have_attribute("aria-current", "page")
    expect(page.get_by_text("Public gallery", exact=False)).to_be_visible()
    expect(page.get_by_text("Private collection", exact=True)).to_be_visible()
    expect(page.get_by_role("img", name=re.compile("winged creature"))).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    screenshot(page, name + "-collection")
    page.get_by_role("link", name="Browse the archive").click()
    expect(page).to_have_url(re.compile(r"/archive$"))
    expect(page.get_by_role("heading", name="Kin Archive")).to_be_visible()
    expect(page.get_by_role("button", name=re.compile("View archive item:")).first).to_be_visible()
    page.get_by_role("button", name=re.compile("View archive item:")).first.click()
    page.get_by_role("button", name="Close", exact=True).click()
    page.go_back(wait_until="domcontentloaded")
    main_nav(page).get_by_role("link", name="Reading room").click()
    page.get_by_role("link", name="Continue reading").click()
    expect(page.frame_locator("iframe").first.get_by_role("heading", name="A Window Seat")).to_be_visible()
    page.goto(URL + "/art/studio", wait_until="domcontentloaded")
    expect(page).to_have_url(re.compile(r"/login$"))
    expect(page.get_by_role("heading", name="Sign in to My Art")).to_be_visible()
    page.goto(URL + "/art-room", wait_until="domcontentloaded")
    expect(page).to_have_url(re.compile(r"/art$"))
    page.get_by_role("link", name="Open My Art").click()
    expect(page).to_have_url(re.compile(r"/login$"))
    expect(page.get_by_role("heading", name="Sign in to My Art")).to_be_visible()
    page.get_by_role("button", name="Explore demo studio").click()
    expect(page).to_have_url(re.compile(r"/my-art$"))
    expect(page.get_by_role("heading", level=1, name="Your Sketchbook", exact=True)).to_be_visible()
    page.get_by_role("button", name=re.compile("Manage Collections")).click()
    expect(page.get_by_text("Studio Collections", exact=True)).to_be_visible()
    page.get_by_role("button", name="Close collections modal").click()
    page.goto(URL + "/art", wait_until="domcontentloaded")
    page.get_by_role("link", name="Studio overview").click()
    expect(page.get_by_role("heading", name="Your studio", exact=True)).to_be_visible()
    page.get_by_role("link", name="My Library", exact=True).last.click()
    expect(page.get_by_role("heading", level=1, name="Reading room.")).to_be_visible()
    assert not errors, errors
    context.close()
    print(f"PASS {name}: reading first, art visible, original gallery/lightbox and private sketchbook/studio, reading position preserved.")


if __name__ == "__main__":
    with sync_playwright() as p:
        engine = os.environ.get("KIN_ENGINE", "chromium")
        browser = getattr(p, engine).launch(executable_path=os.getenv("KIN_" + engine.upper()))
        try:
            check(browser, "desktop", 1280, 860)
            check(browser, "phone", 390, 844)
        finally:
            browser.close()
