# Living Atlas ingestion pipeline

Collects evidence about website design from permitted public sources, keeps it honest, and
publishes one sanitised index that the Atlas page reads. No dependencies, no keys, no accounts.

```
sources.json -> fetch -> normalise + de-duplicate -> classify (reviews.json) -> validate / quarantine -> rules (packs) -> atomic publish
```

## Commands (run from the `site` folder, Node 24)

| Command | What it does |
| --- | --- |
| `node tools/atlas/ingest.mjs` | Full run over the network (about 20 to 30 s, hard cap 60 s). |
| `node tools/atlas/ingest.mjs --offline` | No network. Replays the on-disk cache in `.cache/http/`; a source with no cached copy is reported as an error. |
| `node tools/atlas/ingest.mjs --only arxiv` | Run one source. Records of the other sources are kept as they are. |
| `node tools/atlas/ingest.mjs --fail crossref` | Pretend a source is down (repeatable). Used to rehearse failure handling. |
| `node --test tools/atlas/atlas.test.mjs` | Offline tests against `fixtures/`. No network. |

Exit codes: `0` published, `2` no source succeeded so nothing was published, `1` failed before publication, `64` bad arguments.

## Files

| File | Role | Edited by |
| --- | --- | --- |
| `sources.json` | Source registry, categories, limits, schedule flag | hand |
| `curated.json` | Hand-entered records (metadata and link only) | hand |
| `reviews.json` | The only way a record becomes `reviewed` | hand |
| `state.json` | `first_seen`, version and hash per record, last success per source. Commit it. | pipeline |
| `../../atlas/data/index.json` | Published records and rules | pipeline |
| `../../atlas/data/manifest.json` | Source status, counts, warnings, event log (newest first, max 120) | pipeline |
| `.cache/` | HTTP cache and `quarantine.json`. Not committed. | pipeline |
| `fixtures/` | Fake feeds, a hostile feed and a pack for the tests | hand |
| `schedule/atlas-refresh.yml.example` | Daily GitHub Actions workflow, prepared but not enabled | hand |

## What is automatic and what is manual

Automatic, every run:
- fetch metadata from the enabled sources (arXiv, Crossref, OpenAlex, W3C WCAG 2.2) within their limits;
- clean every string to plain text, allow only http(s) links, quarantine anything malformed or instruction-like;
- merge the same item seen through several sources (arXiv id, DOI or normalised URL) into one record with `seen_in`;
- keep `first_seen`, bump `version` and `hash` when content changes, log `added` / `updated` / `reviewed` / `source_error` / `source_ok` events;
- build one rule per objective and dimension of every `site/packs/*.json` (except `index.json`), citing only reviewed records;
- publish by writing temp files and renaming them.

Manual, always:
- deciding what a source teaches. A fetched record is a `candidate` with `concept: null` and `basis: null`. The pipeline never derives a claim from a title or an abstract.
- adding records for sources with no permitted API (articles, own observations) in `curated.json`.

## Review a record

1. Open the source and actually read it (the abstract, the article page, or the full text).
2. Add an entry to `reviews.json` under the record id:

```json
"doi:10.1000/example": {
  "concept": "One or two sentences, in our own words, of what it teaches. Numbers only if you saw them in the source.",
  "basis": "measured | advice | observed | standard | research",
  "read": "full | abstract | page",
  "limitations": "How much was read, sample size, age, anything that weakens it.",
  "categories": ["forms"], "goals": ["leads"], "related": ["nng:web-form-design"],
  "reviewed_at": "2026-12-21", "reviewer": "agent-assisted, pending founder review"
}
```

3. Run the ingest. The record becomes `reviewed`, its version goes up and a `reviewed` event is logged.

An incomplete review (no concept, `read: "metadata"`, no reviewer or date) is ignored with a warning and the record stays a candidate.
To retire a record without deleting it use `{ "status": "rejected", "reason": "...", "reviewed_at": "...", "reviewer": "..." }`.
Never copy article text, screenshots or brand assets. Link and comment only.

## Add a hand-entered record

Add `{ id, kind, title, url, authors, publisher, published, categories, goals }` to `curated.json`. Ids look like `nng:slug`, `baymard:slug`, `obs:site-home-YYYY-MM-DD`. Removing an entry withdraws the record on the next run.

## Add a source

1. Read the source's terms and robots rules. Only use sources that permit programmatic access to metadata. Write what you found, with the date, in `terms_checked`.
2. Add an entry to `sources.json`: `id`, `name`, `type` (`api`, `feed` or `manual`), `adapter`, `url`, `access`, `license`, `collection_policy`, `tags`, `cadence`, `enabled`, and `limits` (`max_records`, `min_delay_ms`, `max_requests`, `timeout_ms`, `cache_ttl_minutes`).
3. If no existing adapter fits, add `adapters/<name>.mjs` exporting `collect({ source, fetcher, toolsDir })` that returns plain objects (`title`, `url`, `authors`, `publisher`, `published`, `kind`, plus `doi` / `arxiv` / `id`, optional `tags` and `must_match`), and register it in `ADAPTERS` in `lib/pipeline.mjs`. Use only `fetcher.get(url)` for network access; it enforces the limits.
4. Add a fixture and a test.

`must_match` on a query is a list of word groups. A search hit is kept only if its title contains a word from every group. It filters search noise; it does not make any claim about the paper.

## Limits and safety

- Per source: minimum delay between requests (arXiv 3.2 s, as its terms ask for one request per three seconds), request budget, timeout, at most 2 retries with exponential backoff on HTTP 429 and 5xx, a cap on records taken per run.
- Whole run: 60 s. A request that cannot start before the deadline is not made.
- User-Agent is `visual-consensus-atlas/0.2`. No contact address, key or cookie is sent. HTTPS only.
- Robots rules, paywalls, logins, anti-bot pages and rate limits are never worked around. A refusal is recorded as a source error.
- Fetched content is data. It is never executed, and text inside it is never followed as an instruction. Markup and control characters are stripped, lengths are capped, and non-http(s) links are rejected.
- Abstracts are not stored in the index or published.

## Failure behaviour

- A source that fails is marked `error` with the real message. Its earlier records stay published, their `last_checked` does not move, and its `last_ok` does not move. The other sources publish as usual.
- If every attempted source fails, `index.json` is not touched at all. Only the source rows, `generated` and the event log in `manifest.json` change, and `last_success` stays where it was.
- Rules that cite an unknown or unreviewed record are still published, without that citation, and the problem is listed in `manifest.warnings`.

## Published shape, beyond the agreed schema

Records also carry `seen_in` (all sources that returned the item), `doi`, `reviewed_at` and `reviewer`. `index.json` also has a `sources` list with licence and attribution text. Source rows in the manifest also carry `requests`, `off_topic`, `quarantined` and, when skipped, `note`. `counts.links` is the number of distinct `related` pairs plus the number of rule citations. `counts.by_basis` counts unreviewed records under `unreviewed`.

## Attribution

- WCAG criteria: Copyright © 2020-2024 World Wide Web Consortium, used under the W3C Document License (https://www.w3.org/copyright/document-license-2023/). We publish the criterion number, name, level and link, plus our own reading.
- Thank you to arXiv for use of its open access interoperability. arXiv metadata is CC0.
- Bibliographic metadata from Crossref and OpenAlex.
