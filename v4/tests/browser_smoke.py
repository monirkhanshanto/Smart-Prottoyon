"""Synthetic workspace browser smoke test (no credentials or network backend)."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 390, "height": 844})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(f"http://127.0.0.1:{server.server_port}/sample-workspace.html")
        page.locator("#declare").check()
        page.locator("#applyForm button").click()
        assert "TEST-" in page.locator("#receipt").inner_text()
        page.locator('[data-view="staff"]').click()
        page.locator("#staffUser").select_option("U-4")
        assert "কোনো নমুনা আবেদন" in page.locator("#appRows").inner_text()
        page.locator("#staffUser").select_option("U-3")
        assert page.locator("#appRows button").count() == 0
        page.locator("#staffUser").select_option("U-1")
        page.locator("#appRows").get_by_role("button", name="পর্যালোচনা").click()
        assert "পর্যালোচিত" in page.locator("#appRows").inner_text()
        page.locator("#staffUser").select_option("U-2")
        page.locator("#appRows").get_by_role("button", name="অনুমোদন").click()
        page.locator('[data-view="track"]').click()
        page.locator("#trackForm button").click()
        assert "অনুমোদিত" in page.locator("#trackResult").inner_text()
        page.locator('[data-view="admin"]').click()
        page.locator("#userRole").select_option("secretary")
        page.locator("#userUnion").select_option("b")
        page.locator("#saveUser").click()
        row = page.locator("#userRows tr").filter(has_text="U-5")
        assert row.count() == 1
        row.get_by_role("button", name="সম্পাদনা").click()
        page.locator("#userRole").select_option("administrator")
        page.locator("#saveUser").click()
        assert "প্রশাসক" in row.inner_text()
        row.get_by_role("button", name="প্রবেশ বন্ধ").click()
        page.locator('[data-view="staff"]').click()
        assert page.locator('#staffUser option[value="U-5"]').count() == 0
        page.reload()
        page.locator('[data-view="admin"]').click()
        assert "বন্ধ" in page.locator("#userRows tr").filter(has_text="U-5").inner_text()
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print("PASS: mobile browser application, tracking, roles, user lifecycle and persistence")
        browser.close()
finally:
    server.shutdown()
