"""Drive Ladybird through a site profile and add what it finds to the store."""
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "ladybird"))

import sitelib  # noqa: E402
import store  # noqa: E402
from driver import Driver  # noqa: E402


def walk(profile_name, target=None, pages=None, log=print):
    profile = sitelib.load_profile(profile_name)
    pages = pages or profile["pages"]
    run = {"site": profile["site"], "started": store.now(), "pages": [], "skipped": [], "added": 0}
    driver = Driver()
    try:
        for page in pages:
            if target and len(store.read_records(profile["site"])) >= target:
                break
            if not sitelib.is_allowed(profile, page):
                run["skipped"].append({"page": page, "reason": "disallowed by profile"})
                log("skip (disallowed by profile): " + page)
                continue
            driver.goto(page)
            try:
                driver.wait_for(profile["ready_js"], timeout=profile["ready_timeout"])
            except TimeoutError:
                run["skipped"].append({"page": page, "reason": "did not render within %ss" % profile["ready_timeout"]})
                log("skip (did not render): " + page)
                continue
            cards = driver.js(sitelib.collect_js(profile)) or []
            parsed = [r for r in (sitelib.parse_card(profile, c) for c in cards) if r]
            added, total = store.add_records(profile["site"], parsed)
            run["added"] += added
            run["pages"].append({"page": page, "cards": len(cards), "parsed": len(parsed), "added": added})
            log("%s: cards %d, added %d (store %d)" % (page, len(cards), added, total))
            time.sleep(profile["pause_seconds"])
    finally:
        driver.close()
        run["finished"] = store.now()
        store.append_run(profile["site"], run)
    return run


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Walk a site profile with Ladybird")
    parser.add_argument("profile")
    parser.add_argument("--target", type=int, default=None, help="stop once the store holds this many records")
    args = parser.parse_args()
    result = walk(args.profile, target=args.target)
    print("added %d; skipped %d" % (result["added"], len(result["skipped"])))
