"""Run after site:build with Python Playwright and Chromium.

python scripts/test_archive_search.py [bundle directory] [screenshot directory]
All requests are served from the local bundle. No production access is needed.
"""
import json
import os
import shutil
import sys
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else "site-dist").resolve()
OUTPUT = Path(sys.argv[2]) if len(sys.argv) > 2 else None
BRIEF = "/brief/2026-12-20/"
SIGNAL = "The FSB targets blind spots in leveraged sovereign-bond trading"
ESSAY = "/deep-dives/a-date-is-not-a-plan/archive/2026-12-25/"


def local_only(route):
    url = urlparse(route.request.url)
    file = (ROOT / url.path.lstrip("/")).resolve()
    if file.is_dir():
        file /= "index.html"
    if url.hostname == "localhost" and file.is_relative_to(ROOT) and file.is_file():
        route.fulfill(path=file)
    else:
        route.abort()


def collapse_menu(page):
    menu = page.locator(".site-menu[open] summary")
    if menu.is_visible():
        menu.click()


def check_layout(page, name, width):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, name)
    if OUTPUT:
        OUTPUT.mkdir(exist_ok=True, parents=True)
        page.screenshot(path=OUTPUT / f"after-{name}-{width}.png")


def check_search(page, width):
    page.goto("http://localhost/archive/")
    collapse_menu(page)
    query = page.locator("search [name=query]")
    month = page.locator("search [name=month]")
    collection = page.locator("search select")
    status = page.locator("search [role=status]")

    def search(text, date="", group=""):
        collection.select_option(group)
        month.fill(date)
        query.fill(text)
        page.keyboard.press("Tab")
        assert page.locator("search [type=submit]:focus-visible").count()
        page.keyboard.press("Enter")
        page.wait_for_function("""/result|No matching/.test(
            document.querySelector('search [role=status]').textContent)""")
        return page.locator("search li").evaluate_all("""items => items.map(
            li => [li.querySelector('a').getAttribute('href'), li.textContent])""")

    for term in ["FSB", "Financial Stability Board", "nonbank leverage", "nonbanks leveraging"]:
        hits = search(term)
        assert SIGNAL in dict(hits)[BRIEF], term
        if term == "FSB":
            page.locator("search").evaluate("e => window.scrollTo(0, e.getBoundingClientRect().top+scrollY-135)")
            check_layout(page, "search", width)

    # Use real one-sided examples so matching both spellings in one article
    # cannot accidentally satisfy the alias checks.
    for short, name, short_only, long_only in [
        ("FSB", "Financial Stability Board", "/signals/third-party/archive/2026-12-06/",
         "/signals/market-structure/archive/2026-12-20/"),
        ("FCA", "Financial Conduct Authority", ESSAY, "/signals/market-structure/archive/2026-12-06/"),
    ]:
        by_short = dict(search(short))
        by_name = dict(search(name))
        assert by_short.keys() == by_name.keys()
        assert short in by_name[short_only] and name in by_short[long_only]
        assert name not in by_name[short_only] and short not in by_short[long_only]

    # Separate signals in the same published Brief, with a prefix and inflection.
    for term in ["stablecoi sovereign", "targeting stablecoins", "stablecoins Financial Stability Board"]:
        evidence = dict(search(term))[BRIEF]
        assert SIGNAL in evidence and "systemic sterling stablecoins" in evidence, (term, evidence)
    assert BRIEF not in dict(search("stablecoins zzunrelated"))
    assert "The SEC says" in dict(search("SEC"))[BRIEF]
    assert "security update" not in dict(search("SEC"))[BRIEF]
    assert all(url.startswith("/brief/") for url, _ in search("2026", group="Weekly Brief"))

    hits = dict(search("agent authority"))
    assert "/brief/2026-10-24/" in hits
    assert "/deep-dives/the-agent-at-the-door/archive/2026-12-14/" in hits
    filtered = dict(search("agent authority", group="Weekly Brief"))
    assert "/brief/2026-10-24/" in filtered and all(url.startswith("/brief/") for url in filtered)
    question = "Can we see our largest nonbank counterparty"
    assert question in dict(search(question))[BRIEF]
    for date in ["", "2026-12"]:
        assert [url for url, _ in search("A date is not a plan", date)] == [ESSAY]
    assert not search("A date is not a plan", "2026-11")
    assert not search("zzzzzzqxy", "2026-12", "Weekly Brief")
    assert "No matching" in status.text_content()
    page.keyboard.press("Tab")
    assert page.locator("search [type=reset]:focus-visible").count()
    page.keyboard.press("Enter")
    assert page.locator("search [name=query]:focus").count()
    assert not any(field.input_value() for field in [query, month, collection])
    assert page.locator(".archive-card").first.is_visible()
    assert not page.locator("search li").count()
    july = search("Regulators land on both sides", "2026-07", "Weekly Brief")
    assert sorted(url for url, _ in july) == [f"/brief/2026-07-{day}/" for day in ("06", "08", "09")]
    for url, _ in july:
        page.goto("http://localhost" + url)
        assert "Regulators land on both sides" in page.locator("h1").inner_text()


def main():
    rows = json.loads((ROOT / "archive/search-index.json").read_text())
    assert len(rows) == len({row["href"] for row in rows})
    for row in rows:
        assert (ROOT / row["href"].lstrip("/") / "index.html").is_file(), row["href"]
    briefs = {r["href"]: r["title"] for r in rows if r["collection"] == "Weekly Brief"}
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_PATH") or shutil.which("chromium"))
        page = browser.new_page(reduced_motion="reduce")
        page.route("**/*", local_only)
        for width in (1366, 390, 320, 768):
            page.set_viewport_size({"width": width, "height": 900})
            page.goto("http://localhost/archive/brief/")
            collapse_menu(page)
            cards = page.locator(".archive-card")
            assert cards.count() == len(briefs)
            for url, title, meta in cards.evaluate_all("""cards => cards.map(c =>
                [c.getAttribute('href'), c.querySelector('h3').textContent, c.querySelector('.meta').textContent])"""):
                assert briefs[url] == title and meta.count(url.split("/")[2][:4]) == 1
                assert url.split("/")[2] not in title
            cards.first.evaluate("e => window.scrollTo(0, e.getBoundingClientRect().top+scrollY-160)")
            check_layout(page, "brief", width)
            check_search(page, width)
            if width == 1366:
                page.goto("http://localhost/archive/")
                page.evaluate("document.querySelector('search').style.zoom = '200%'")
                query = page.locator("search [name=query]")
                query.fill("FSB")
                query.press("Enter")
                page.locator("search li").first.wait_for()
                assert page.locator("search").evaluate("""e =>
                    e.getBoundingClientRect().right <= innerWidth && e.scrollWidth <= e.clientWidth + 1""")
                page.emulate_media(media="print")
                assert SIGNAL in page.locator("search").inner_text()
                page.emulate_media(media="screen")
            print(f"{width}px: all five cases, aliases, split terms, stems, keyboard and layout passed", flush=True)
        browser.close()


if __name__ == "__main__":
    main()
