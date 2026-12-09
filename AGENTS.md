# Project notes

## Facts found by troubleshooting
- Takealot deals pages take about 45 s to render in Ladybird; wait on document readiness and body text length, not a fixed sleep (tools/sitewalk/profiles/takealot.json ready_js).
- A Takealot card's first text line is often a quantity badge ("7", "10+"); the product name is in the URL slug, so titles come from the slug by default (title_mode slug).
- Ladybird's ladybird.py build refuses to run as root; the CI container creates a non-root user first (.github/workflows/ladybird.yml).
- Ladybird's GitHub releases hold source only; the binaries are on download.ladybird.org/releases.json, with SHA-256 per file (tools/ladybird/fetch.mjs).
- Search matches word prefixes, so "stain" also matches "stainless" (expected noise in smoke queries).
- Scraped data stays in data/local/<site>/ (git-ignored); the repository is public.
