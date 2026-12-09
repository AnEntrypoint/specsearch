---
name: prepwork
description: Do the agentic search work once, ahead of time, so specsearch answers queries with no agent. For each item, write the phrasings a real person would type across every facet in the checklist, then close every gap the gap report lists. Use when adding, changing or reviewing items in data/items.ndjson.
---

# prepwork

Goal: every way a person might search for an item is already written into its source file, and the gap report is empty. Nothing is left for an agent to work out at search time.

The search index is word based, not phrase based. Verb forms, plurals and irregular verbs are reduced to base forms automatically. Synonyms in data/synonyms.json and typing mistakes are handled at query time. So write natural phrasings in plain words; do not hand-write word variants, and do not write the same phrasing twice.

## Procedure

1. Run node bin/specsearch.mjs prep-plan --batch 5. It prints the checklist and the items grouped into batches, each with its current gaps.
2. Start one agent per batch, all batches at once. Each agent edits only the files of its own batch. Give each agent the checklist and the item file(s) to edit.
3. For each item, read the item's title, summary, aliases and tags, then write its source file the line for <id> in data/items.ndjson (edit it with node bin/specsearch.mjs db put <file|->). Cover every checklist facet, in this order of importance:
   - question: how, can, why, what, is, does, where, when, which, should;
   - felt problem: the symptom or error as the user sees it;
   - goal: what the user wants, without the product term;
   - keyword: one or two words typed into a search box;
   - jargon: the terms of other people in the field, and their synonyms;
   - interface: the menu, button or label the user would read;
   - misspelling: common misspellings and abbreviations of the key terms;
   - sentence: a full task sentence of six words or more;
   - negative: not working, failed, cannot, stopped, missing;
   - comparison: instead of, versus, replace, alternative, migrate;
   - persona: admin, new user, customer, developer, teammate;
   - language: phrasings in each other language the users write in, when the product has one.
4. Aim for 15 to 40 scenarios per item, spread across the facets, and at least 10 distinct base words across the item.
5. Add a shared term to data/synonyms.json when two or more items use it, rather than repeating it in every item.
6. Run node bin/specsearch.mjs prepwork. It rebuilds the index, writes the Brotli copy, and lists every gap. Repeat steps 2 to 6 until it reports no gaps. node bin/specsearch.mjs prepwork --strict is the CI form.

## Source file

- id: lowercase slug, unique among the items in data/items.ndjson.
- title, summary, and optional path.
- aliases: other names the item goes by.
- tags: topics, product areas, audiences.
- scenarios: the phrasings from step 3.

## Rules

- Write only phrasings a real user of this item would type.
- Do not invent features the item does not cover.
- One idea per phrase; do not repeat the title verbatim.
- Check each batch by reading it once more before running prepwork: a gap-free file can still be a poor one.


## Minimum coverage (added after the Takealot run)

- At least two scenarios are one- or two-word keyword phrases.
- At least one scenario is a question.
- Each item has one to three aliases: real alternative names a shopper would use. Use an empty list only when none exists.

The gap report checks these. Items that fail them are listed by "prepwork" and "gaps".
