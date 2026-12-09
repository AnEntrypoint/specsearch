# Site walking

Walk listing pages with Ladybird, keep what you find in a local store, and turn it into prepared items. Adding a site means writing one profile file.

## Files

- profiles/<site>.json: where to walk and how to read a card (pages, selectors, id pattern, title mode, render condition, pause, robots rules, smoke queries).
- sitelib.py: pure parsing and rules (no browser).
- walk.py: drives Ladybird through a profile and writes the store.
- store.py: deduplicated records per site under data/local/<site>/, and a run log.
- pipeline.py: the chain: walk, items, batches, merge, build, status.
- test_sitewalk.py: unit tests (no browser).

## Usage

    node tools/ladybird/fetch.mjs                       # once: the Ladybird build (or set LADYBIRD_ROOT)
    python3 tools/sitewalk/pipeline.py takealot walk --target 500
    python3 tools/sitewalk/pipeline.py takealot items
    python3 tools/sitewalk/pipeline.py takealot batches --run run1 --size 25   # then run one prep agent per batch, as in skills/prepwork/SKILL.md
    python3 tools/sitewalk/pipeline.py takealot merge --run run1
    python3 tools/sitewalk/pipeline.py takealot build                          # prepwork and smoke queries, local database only
    python3 tools/sitewalk/pipeline.py takealot status
    python3 -m unittest discover -s tools/sitewalk -p 'test_*.py'

## Adding a site

1. Copy profiles/takealot.json to profiles/<site>.json.
2. Set site, site_name, base_url, pages, anchor_selector and id_pattern. Check one page by hand with the driver.
3. Set title_mode: slug when the URL names the product, card_line when the card's own text does.
4. Set disallow from the site's robots.txt, and smoke queries that name real products.
5. Walk, merge, build, and read the smoke results before preparing items.

## Caveats

- Pages can take 45 s or more to render. Wait for the condition in ready_js; do not sleep a fixed time.
- Card text can start with a quantity badge. Use the URL slug or title_mode card_line.
- Keep site data in data/local/<site>/. It is git-ignored; the database built from it stays local too (SPECSEARCH_DB).
- The walker stops at the target, skips disallowed or unrendered pages, and logs both in runs.ndjson.
