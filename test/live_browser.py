"""Exercise live-mode review with an entirely intercepted local origin."""
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "http://127.0.0.1:8181"


def verify(browser):
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(4000)
    errors = []
    reviews = []
    sent = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def intercept(route):
        request = route.request
        assert request.url.startswith(ORIGIN + "/")
        path = urlsplit(request.url).path
        if path == "/api/config":
            return route.fulfill(json={"models": ["test/model"]})
        if path == "/api/review":
            reviews.append(request.post_data_json)
            return route.fulfill(json={"review": "example-" + str(len(reviews))})
        if path == "/api/decision":
            brief = request.post_data_json
            sent.append(brief)
            if len(sent) == 1:
                return route.fulfill(status=412, json={"error": "expired"})
            replies = [{"role": name, "answer": "<b>Untrusted text</b>",
                        "critique": {"strongest": "Timing", "weakest": "Cost"}} for name in brief["panel"]]
            return route.fulfill(json={
                **brief, "members": replies, "attempts": 11, "state": "complete",
                "verdict": {"agreement": "Risk", "split": "Timing", "decision": "Schedule a test."},
            })
        asset = ROOT / (path.strip("/") or "index.html")
        assert asset.resolve().is_relative_to(ROOT)
        return route.fulfill(path=asset)

    page.route("**/*", intercept)
    page.goto(ORIGIN + "/")
    page.locator("#switch").click()
    page.locator("#ask").fill("When should we release?")
    page.locator("#background").fill("Contact example@example.org")
    page.locator("#run").click()
    expect(page.locator("#problem")).to_be_visible()
    assert not sent and not reviews
    page.locator("#background").fill("Test is due.")
    page.locator("#run").click()
    expect(page.locator("dialog")).to_be_visible()
    assert len(reviews) == 1 and not sent
    page.get_by_text("Edit", exact=True).click()
    page.locator("#background").fill("Test completed.")
    page.locator("#run").click()
    expect(page.locator("#preview")).to_contain_text("Test completed.")
    page.locator("#confirm").click()
    expect(page.locator("#problem")).to_contain_text("review", ignore_case=True)
    page.locator("#run").click()
    page.locator("#confirm").click()
    expect(page.get_by_test_id("decision")).to_have_text("Schedule a test.")
    assert [item["review"] for item in sent] == ["example-2", "example-3"]
    assert all(item["brief"] == "Test completed." for item in sent)
    page.locator("#report summary").nth(1).click()
    expect(page.locator(".copy").first).to_contain_text("<b>Untrusted text</b>")
    assert not errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.firefox.launch()
        verify(browser)
        browser.close()
        print("Local review, edit, expiry and explicit resend passed.")
