import sys, json, time, re, os, datetime
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "ladybird"))
from driver import Driver

PAGES = [
    "https://www.takealot.com/deals",
    "https://www.takealot.com/deals/129646", "https://www.takealot.com/deals/129671", "https://www.takealot.com/deals/129649",
    "https://www.takealot.com/deals/129638", "https://www.takealot.com/deals/129636", "https://www.takealot.com/deals/129635",
    "https://www.takealot.com/deals/129634", "https://www.takealot.com/deals/129633", "https://www.takealot.com/deals/129632",
    "https://www.takealot.com/deals/129630",
    "https://www.takealot.com/promotion/deals", "https://www.takealot.com/promotion/clearancesale", "https://www.takealot.com/alot-for-less",
]
OUT = os.environ.get("TAKEALOT_OUT", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "data", "local", "takealot-deals.ndjson"))
TARGET = int(os.environ.get("TAKEALOT_TARGET", "500"))
PAUSE = float(os.environ.get("TAKEALOT_PAUSE", "3"))

COLLECT = """
return Array.from(document.querySelectorAll('a[href*="PLID"]')).map(a => {
  const href = a.getAttribute('href') || '';
  const card = a.closest('div[class*="card"], article, li') || a;
  return {href: href, text: card.innerText || ''};
});
"""

def plid_of(href):
    m = re.search(r"PLID(\d+)", href)
    return m.group(1) if m else None

def parse(item):
    lines = [l.strip() for l in item["text"].split("\n") if l.strip()]
    title = ""
    price = next((l for l in lines if re.search(r"R\s?\d", l)), None)
    path = item["href"].split("?")[0]
    slug = path.strip("/").split("/")[0].replace("-", " ").strip()
    title = slug[:1].upper() + slug[1:]
    return {"id": plid_of(item["href"]), "title": title, "price": price, "url": "https://www.takealot.com" + path, "source": None}

def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    seen = {}
    d = Driver()
    try:
        for page in PAGES:
            if len(seen) >= TARGET:
                break
            d.goto(page)
            try:
                d.wait_for("return document.readyState === 'complete' && document.body && document.body.innerText.length > 5000")
            except TimeoutError:
                print("skip (did not render): " + page, flush=True)
                continue
            added = 0
            for item in d.js(COLLECT):
                rec = parse(item)
                if rec["id"] and rec["title"] and rec["id"] not in seen:
                    rec["source"] = page
                    rec["scraped_at"] = datetime.datetime.utcnow().isoformat() + "Z"
                    seen[rec["id"]] = rec
                    added += 1
            print("%s: +%d (total %d)" % (page, added, len(seen)), flush=True)
            time.sleep(PAUSE)
    finally:
        d.close()
    with open(OUT, "w") as f:
        for rec in list(seen.values())[:TARGET]:
            f.write(json.dumps(rec) + "\n")
    print("wrote %d deals to %s" % (min(len(seen), TARGET), OUT))

if __name__ == "__main__":
    main()
