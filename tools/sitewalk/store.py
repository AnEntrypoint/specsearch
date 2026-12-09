"""Aggregate store: one deduplicated records file per site under data/local/<site>/, plus a run log."""
import datetime
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
STORE_ROOT = os.environ.get("SITEWALK_STORE") or os.path.join(ROOT, "data", "local")


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def site_dir(site):
    path = os.path.join(STORE_ROOT, site)
    os.makedirs(path, exist_ok=True)
    return path


def records_path(site):
    return os.path.join(site_dir(site), "records.ndjson")


def read_records(site):
    path = records_path(site)
    records = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            for line in f:
                if line.strip():
                    record = json.loads(line)
                    records[record["id"]] = record
    return records


def write_atomic(path, text):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, path)


def add_records(site, incoming):
    existing = read_records(site)
    added = 0
    stamp = now()
    for record in incoming:
        if record["id"] in existing:
            continue
        record = dict(record, scraped_at=stamp)
        existing[record["id"]] = record
        added += 1
    if added:
        text = "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in existing.values())
        write_atomic(records_path(site), text)
    return added, len(existing)


def append_run(site, run):
    with open(os.path.join(site_dir(site), "runs.ndjson"), "a", encoding="utf-8") as f:
        f.write(json.dumps(run, ensure_ascii=False) + "\n")
