"""Pure site-walk logic: profiles, card parsing, robots rules and the page script. No browser, no I/O beyond the profile file."""
import fnmatch
import json
import os
import re
from urllib.parse import urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
REQUIRED = ("site", "site_name", "base_url", "pages", "anchor_selector", "id_pattern")
DEFAULTS = {
    "card_selector": "div, li, article",
    "title_mode": "slug",
    "title_pattern": r"[A-Za-z]{3,}",
    "price_pattern": r"R\s?\d",
    "ready_js": "document.readyState === 'complete' && document.body && document.body.innerText.length > 5000",
    "ready_timeout": 90,
    "pause_seconds": 3,
    "disallow": [],
    "tags": [],
    "smoke": [],
}


def profile_path(name):
    return os.path.join(HERE, "profiles", name + ".json")


def load_profile(name):
    with open(profile_path(name), encoding="utf-8") as f:
        profile = json.load(f)
    missing = [key for key in REQUIRED if key not in profile]
    if missing:
        raise ValueError("profile %s is missing: %s" % (name, ", ".join(missing)))
    for key, value in DEFAULTS.items():
        profile.setdefault(key, value)
    if profile["title_mode"] not in ("slug", "card_line"):
        raise ValueError("title_mode must be slug or card_line")
    return profile


def collect_js(profile):
    return (
        "return Array.from(document.querySelectorAll(%s)).map(a => {"
        " const href = a.getAttribute('href') || '';"
        " const card = a.closest(%s) || a;"
        " return {href: href, text: card.innerText || ''};"
        " });" % (json.dumps(profile["anchor_selector"]), json.dumps(profile["card_selector"]))
    )


def item_id(profile, href):
    match = re.search(profile["id_pattern"], href)
    return match.group(1) if match else None


def slug_title(path):
    segment = path.strip("/").split("/")[0].replace("-", " ").strip()
    return segment[:1].upper() + segment[1:]


def title_for(profile, path, lines):
    if profile["title_mode"] == "card_line":
        for line in lines:
            if re.search(profile["title_pattern"], line):
                return line
    return slug_title(path)


def parse_card(profile, item):
    href = item.get("href", "")
    rid = item_id(profile, href)
    if not rid:
        return None
    path = href.split("?")[0]
    lines = [line.strip() for line in (item.get("text") or "").split("\n") if line.strip()]
    price = next((line for line in lines if re.search(profile["price_pattern"], line)), None)
    return {
        "site": profile["site"],
        "id": rid,
        "title": title_for(profile, path, lines),
        "price": price,
        "path": path,
        "url": profile["base_url"] + path,
    }


def is_allowed(profile, url):
    parts = urlsplit(url)
    target = parts.path + ("?" + parts.query if parts.query else "")
    return not any(fnmatch.fnmatch(target, pattern) for pattern in profile["disallow"])


def summary_for(profile, record):
    price = (" for " + record["price"]) if record.get("price") else ""
    return "%s%s on %s." % (record["title"], price, profile["site_name"])


def item_for(profile, record):
    return {
        "id": profile["site"] + "-" + record["id"],
        "title": record["title"],
        "summary": summary_for(profile, record),
        "path": record["path"],
        "aliases": [],
        "tags": list(profile["tags"]),
        "scenarios": [],
    }
