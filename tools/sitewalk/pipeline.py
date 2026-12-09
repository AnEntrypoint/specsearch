"""One command for the site-walk chain: walk, items, prep batches, merge, build, smoke queries.

Every step reads and writes under data/local/<site>/ (git-ignored). The database is built with
SPECSEARCH_ITEMS and SPECSEARCH_DB pointing there, so no site data reaches the repository.
"""
import argparse
import glob
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sitelib  # noqa: E402
import store  # noqa: E402
import walk as walker  # noqa: E402

ROOT = store.ROOT

PROMPT = """You are preparing search documents for specsearch by following the prepwork skill.

Read the skill first: {skill}

Your input is {batch} (one JSON object per line, each with id, title, summary, path, tags, aliases and scenarios). The path slug is the product name, which can help you find the words shoppers use.

Write your output to {out}: exactly one JSON line per input item, in the same order, with the same id, title, path and tags, a summary, and aliases and scenarios filled in.
- Scenarios: at least 15 phrasings, covering the checklist facets (question, felt problem, goal, keyword, jargon, interface, misspelling, sentence, negative, comparison, persona). Include at least two one- or two-word keyword scenarios and at least one question.
- Aliases: one to three real alternative names a shopper would use for this product. Use an empty list only if none exists.
- Write only phrasings a real shopper would type for that product. Do not invent features, specifications or prices.

Rules:
- Write only the one output file. Do not edit any other file, do not run prepwork or build, and do not run git.
- Each output line must be valid JSON with a non-empty scenarios array.
- When finished, reply with one line: the number of items written and the output path.
"""


def read_ndjson(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def write_ndjson(path, rows):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    store.write_atomic(path, "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))


def items_path(site):
    return os.path.join(store.site_dir(site), "items.ndjson")


def prepared_path(site):
    return os.path.join(store.site_dir(site), "prepared.ndjson")


def db_path(site):
    return os.path.join(store.site_dir(site), "db.bin")


def prep_dir(site, run):
    return os.path.join(store.site_dir(site), "prep", run)


def cmd_items(profile):
    records = sorted(store.read_records(profile["site"]).values(), key=lambda r: r["id"])
    items = [sitelib.item_for(profile, r) for r in records]
    write_ndjson(items_path(profile["site"]), items)
    return len(items)


def cmd_batches(profile, run, size):
    items = read_ndjson(items_path(profile["site"]))
    base = prep_dir(profile["site"], run)
    batch_dir = os.path.join(base, "batches")
    out_dir = os.path.join(base, "out")
    os.makedirs(out_dir, exist_ok=True)
    skill = os.path.join(ROOT, "skills", "prepwork", "SKILL.md")
    names = []
    for n, start in enumerate(range(0, len(items), size), start=1):
        name = "batch-%02d.ndjson" % n
        names.append(name)
        write_ndjson(os.path.join(batch_dir, name), items[start:start + size])
    with open(os.path.join(base, "PROMPT.md"), "w", encoding="utf-8") as f:
        f.write(PROMPT.format(skill=skill, batch="<batch file>", out="<out file>"))
    return names, base


def cmd_merge(profile, run):
    items = {i["id"]: i for i in read_ndjson(items_path(profile["site"]))}
    merged, done = [], set()
    for path in sorted(glob.glob(os.path.join(prep_dir(profile["site"], run), "out", "batch-*.ndjson"))):
        for row in read_ndjson(path):
            base = items.get(row.get("id"))
            if base is None or not row.get("scenarios"):
                continue
            merged.append(dict(base,
                               aliases=row.get("aliases", base["aliases"]),
                               summary=row.get("summary", base["summary"]),
                               scenarios=row["scenarios"]))
            done.add(row["id"])
    missing = [i for i in items if i not in done]
    write_ndjson(prepared_path(profile["site"]), merged + [items[i] for i in missing])
    return len(merged), missing


def cmd_build(profile):
    site = profile["site"]
    source = prepared_path(site) if os.path.exists(prepared_path(site)) else items_path(site)
    env = dict(os.environ, SPECSEARCH_ITEMS=source, SPECSEARCH_DB=db_path(site))
    built = subprocess.run(["node", "bin/specsearch.mjs", "prepwork"], cwd=ROOT, env=env, capture_output=True, text=True)
    lines = (built.stdout + built.stderr).strip().split("\n")
    if built.returncode != 0:
        raise RuntimeError("prepwork failed: " + "\n".join(lines[-5:]))
    summary = [l for l in lines if l.startswith("prepared") or "gap(s)" in l or l == "no gaps"]

    def top_hits(query):
        found = subprocess.run(["node", "bin/specsearch.mjs", "search", query, "--json", "--limit", "3"],
                               cwd=ROOT, env=env, capture_output=True, text=True)
        return json.loads(found.stdout or "[]")

    derived = []
    rows = read_ndjson(source)
    step = max(1, len(rows) // 5)
    for item in rows[::step][:5]:
        query = " ".join(item["title"].split()[:4])
        hits = top_hits(query)
        top_id = hits[0]["id"] if hits else ""
        derived.append((query, item["id"], hits[0]["title"] if hits else "", top_id == item["id"]))
    fixed = []
    for query, expect in profile["smoke"]:
        hits = top_hits(query)
        top = hits[0]["title"] if hits else ""
        fixed.append((query, expect, top, expect.lower() in top.lower()))
    return source, summary, derived, fixed


def cmd_status(profile):
    site = profile["site"]
    runs = read_ndjson(os.path.join(store.site_dir(site), "runs.ndjson"))
    return {
        "records": len(store.read_records(site)),
        "items": len(read_ndjson(items_path(site))),
        "prepared": len(read_ndjson(prepared_path(site))),
        "runs": len(runs),
        "last_run": runs[-1] if runs else None,
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description="site-walk pipeline")
    parser.add_argument("profile")
    sub = parser.add_subparsers(dest="cmd", required=True)
    w = sub.add_parser("walk"); w.add_argument("--target", type=int)
    sub.add_parser("items")
    b = sub.add_parser("batches"); b.add_argument("--run", required=True); b.add_argument("--size", type=int, default=25)
    m = sub.add_parser("merge"); m.add_argument("--run", required=True)
    sub.add_parser("build")
    sub.add_parser("status")
    args = parser.parse_args(argv)
    profile = sitelib.load_profile(args.profile)
    if args.cmd == "walk":
        result = walker.walk(args.profile, target=args.target)
        print("walk: added %d, skipped %d" % (result["added"], len(result["skipped"])))
    elif args.cmd == "items":
        print("items: %d written" % cmd_items(profile))
    elif args.cmd == "batches":
        names, base = cmd_batches(profile, args.run, args.size)
        print("batches: %d files in %s/batches; agent prompt at %s/PROMPT.md" % (len(names), base, base))
    elif args.cmd == "merge":
        count, missing = cmd_merge(profile, args.run)
        print("merge: %d prepared, %d missing" % (count, len(missing)))
        for m_id in missing[:20]:
            print("  missing scenarios: " + m_id)
    elif args.cmd == "build":
        source, summary, derived, fixed = cmd_build(profile)
        print("build from " + source)
        for line in summary:
            print("  " + line)
        print("store smoke (products sampled from this walk):")
        for query, expect, top, ok in derived:
            print("  %s %-44s top: %s" % ("PASS" if ok else "FAIL", query, top))
        print("  %d of %d passed" % (sum(1 for r in derived if r[3]), len(derived)))
        print("profile smoke (fixed products; they may have left the listing):")
        for query, expect, top, ok in fixed:
            print("  %s %-44s top: %s" % ("PASS" if ok else "FAIL", query, top))
        print("  %d of %d passed" % (sum(1 for r in fixed if r[3]), len(fixed)))
    elif args.cmd == "status":
        print(json.dumps(cmd_status(profile), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
