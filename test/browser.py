"""Run with Python, Playwright and Firefox installed. No provider or local server required."""
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

URL = (Path(__file__).resolve().parents[1] / "index.html").as_uri()


def journey(browser, width, height):
    context = browser.new_context(viewport={"width": width, "height": height}, offline=True)
    page = context.new_page()
    problems = []
    page.on("pageerror", lambda error: problems.append(str(error)))
    page.on("requestfailed", lambda request: problems.append(request.url))
    page.on("request", lambda r: problems.append(r.url) if r.url.startswith("http") else None)
    page.goto(URL)
    expect(page.get_by_role("heading", name="LLM Council")).to_be_visible()
    page.get_by_role("button", name="Run council").click()
    expect(page.get_by_test_id("decision")).to_contain_text("Hold the live release")
    page.get_by_text("Sceptic", exact=True).last.click()
    expect(page.get_by_text("Strongest point", exact=True).first).to_be_visible()
    page.get_by_role("button", name="New evidence").click()
    page.get_by_role("button", name="Run council").click()
    expect(page.get_by_test_id("decision")).to_contain_text("one-customer pilot")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.reload()
    page.get_by_role("button", name="History", exact=False).click()
    expect(page.locator("#records li")).to_have_count(2)
    page.locator("#records li").last.get_by_role("button").first.click()
    expect(page.get_by_test_id("decision")).to_contain_text("Hold the live release")
    assert not problems, problems
    context.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.firefox.launch()
        for size in [(360, 800), (1440, 960)]:
            journey(browser, *size)
        browser.close()
        print("Both demo journeys passed.")
