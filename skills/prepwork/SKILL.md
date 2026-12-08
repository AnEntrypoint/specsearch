---
name: prepwork
description: Prepare search documents for specsearch ahead of time by writing the scenario phrasings a real user would type for each item, so FlexSearch answers queries with no agent at search time. Use when adding or changing items in data/items.
---

# prepwork

Goal: every way a person might search for an item is already in its document before anyone searches.

For each item, create or update data/items/<id>.json with:

- id: lowercase slug, equal to the file name without .json.
- title, summary, and optional path.
- aliases: other names the item goes by.
- tags: topics, product areas, audiences.
- scenarios: 15 to 40 short phrases, covering in this order of importance:
  1. the question as a person asks it ("how do I", "can I", "why does");
  2. the problem as it is felt ("locked out", "charged twice");
  3. the goal, without the product term ("stop paying every month");
  4. bare keywords and two-word fragments;
  5. the jargon and synonyms of other people in the field, and the names of the UI controls involved;
  6. common abbreviations and misspellings of the key terms;
  7. phrasings in other languages the users write in, when the product has them.

Then run: node bin/specsearch.mjs prepwork

It validates every file, adds mechanical variants (synonyms from data/synonyms.json, spelling forms, hyphen and joined forms, plurals, typos) and writes index/documents.json. Run it again after every change.

Query time is node bin/specsearch.mjs search "<text>" and needs no agent.

Rules:
- Write only phrasings a real user of this item would type.
- Do not invent features the item does not cover.
- One idea per phrase; do not repeat the title verbatim.
- Add a synonym to data/synonyms.json when the same term is used for two items, rather than repeating it in every item.
