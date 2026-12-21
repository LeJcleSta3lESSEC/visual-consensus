// Living Atlas ingestion pipeline.
// registry -> fetch -> normalise/de-duplicate -> classify (reviews) -> validate/quarantine -> rules -> publish.
// Honesty rules enforced here, not in the adapters:
//   * a fetched record is a "candidate" with concept/basis null until reviews.json says otherwise;
//   * all text from outside is cleaned to plain text, URLs must be http(s), instruction-like text is quarantined;
//   * a failing source never removes what was published before.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIMITS, cleanText, cleanList, safeUrl, looksLikeInstruction, slugTag, isoDate, sha, stable, readJson, prepareJson, commitPrepared, discardPrepared } from './util.mjs';
import { createFetcher } from './fetcher.mjs';
import * as arxiv from '../adapters/arxiv.mjs';
import * as crossref from '../adapters/crossref.mjs';
import * as openalex from '../adapters/openalex.mjs';
import * as wcag from '../adapters/wcag.mjs';
import * as manual from '../adapters/manual.mjs';

const ADAPTERS = { arxiv, crossref, openalex, wcag, manual };
const KINDS = ['paper', 'reference', 'rule', 'observation', 'standard', 'experiment'];
const BASES = ['measured', 'advice', 'observed', 'standard', 'research'];
const READS = ['full', 'abstract', 'page', 'metadata'];
const ID_RE = /^[a-z][a-z0-9]{1,15}:[A-Za-z0-9][A-Za-z0-9._\/-]{0,119}$/;
const EVENT_CAP = 120;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_SCHEDULE = { enabled: false, cadence: 'daily', note: 'prepared, not enabled' };

function normUrlKey(url) {
  try {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(k)) u.searchParams.delete(k);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    return `url:${host}${u.pathname.replace(/\/+$/, '')}${u.search}${u.hash}`;
  } catch { return null; }
}
function arxivIdFrom(raw, url) {
  const cands = [raw.arxiv, /^10\.48550\/arxiv\.(.+)$/i.exec(String(raw.doi || ''))?.[1], /arxiv\.org\/(?:abs|pdf)\/(\d{4}\.\d{4,5})/i.exec(url || '')?.[1], /^arxiv:(.+)$/.exec(String(raw.id || ''))?.[1]];
  for (const c of cands) if (typeof c === 'string' && /^\d{4}\.\d{4,5}$/.test(c.replace(/v\d+$/, ''))) return c.replace(/v\d+$/, '');
  return null;
}
function cleanDoi(v) {
  if (typeof v !== 'string') return null;
  const d = v.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:/i, '').toLowerCase();
  return /^10\.\d{4,9}\/[^\s<>"]{1,180}$/.test(d) ? d : null;
}

/**
 * Topic gate for search results. `groups` is a list of word groups; the title must contain
 * at least one word from every group. Short words (3 letters or fewer) match whole words only.
 * This only decides whether a search hit is kept as a candidate; it never produces a claim.
 */
export function onTopic(title, groups) {
  if (!Array.isArray(groups) || !groups.length) return true;
  const list = groups.every((g) => typeof g === 'string') ? [groups] : groups;
  const lower = String(title).toLowerCase();
  const has = (t) => {
    if (typeof t !== 'string' || !t.trim()) return false;
    const w = t.trim().toLowerCase();
    if (w.length > 3) return lower.includes(w);
    return new RegExp('(^|[^a-z0-9])' + w.replace(/[^a-z0-9]/g, '') + '([^a-z0-9]|$)').test(lower);
  };
  return list.every((g) => Array.isArray(g) && g.some(has));
}

/** Turn one raw adapter item into a clean candidate, an off-topic marker, or a quarantine entry. */
export function normalise(raw, source, categoryIds) {
  const snippet = { title: cleanText(raw?.title, 160), url: cleanText(raw?.url, 160), id: cleanText(raw?.id, 80) };
  const bad = (reason) => ({ quarantine: { source: source.id, reason, item: snippet } });
  if (!raw || typeof raw !== 'object') return bad('not an object');
  const title = cleanText(raw.title, 2000);
  if (!title) return bad('missing title');
  if (title.length > LIMITS.title) return bad(`title longer than ${LIMITS.title} characters`);
  if (typeof raw.url !== 'string' || !raw.url.trim()) return bad('missing url');
  if (raw.url.length > LIMITS.url) return bad(`url longer than ${LIMITS.url} characters`);
  const url = safeUrl(raw.url);
  if (!url) return bad('url is not a plain http(s) address');
  const authors = cleanList(raw.authors, LIMITS.authors, LIMITS.name);
  const publisher = cleanText(raw.publisher, LIMITS.publisher);
  if ([title, publisher, ...authors].some(looksLikeInstruction)) return bad('instruction-like text in metadata');
  const arxivId = arxivIdFrom(raw, url);
  let doi = cleanDoi(raw.doi);
  if (doi && /^10\.48550\/arxiv\./.test(doi)) doi = null;         // the arXiv id already identifies it
  let id = null;
  if (typeof raw.id === 'string' && raw.id) { if (!ID_RE.test(raw.id)) return bad('record id has an invalid format'); id = raw.id; }
  else if (arxivId) id = `arxiv:${arxivId}`;
  else if (doi) id = `doi:${doi}`;
  else if (typeof raw.openalex === 'string' && /^W\d+$/.test(raw.openalex)) id = `openalex:${raw.openalex}`;
  if (!id || !ID_RE.test(id)) return bad('no stable identifier (arXiv id, DOI or curated id)');
  if (!onTopic(title, raw.must_match)) return { offtopic: true };
  const kind = KINDS.includes(raw.kind) ? raw.kind : (KINDS.includes(source.default_kind) ? source.default_kind : 'reference');
  const tags = cleanList(raw.tags, 8).map(slugTag).filter((t) => categoryIds.includes(t));
  const keys = new Set([`id:${id}`]);
  if (arxivId) keys.add(`arxiv:${arxivId}`);
  if (doi) keys.add(`doi:${doi}`);
  const uk = normUrlKey(url); if (uk) keys.add(uk);
  return { record: { id, title, url, authors, publisher, published: isoDate(raw.published), kind, doi, tags, goals: cleanList(raw.goals, 8).map(slugTag).filter(Boolean), keys: [...keys] } };
}

function keysOfPublished(r) {
  const keys = new Set([`id:${r.id}`]);
  const ax = arxivIdFrom({ id: r.id }, r.url); if (ax) keys.add(`arxiv:${ax}`);
  if (r.doi) keys.add(`doi:${r.doi}`);
  const uk = normUrlKey(r.url); if (uk) keys.add(uk);
  return [...keys];
}

const CONTENT_FIELDS = ['id', 'source', 'seen_in', 'kind', 'title', 'url', 'doi', 'authors', 'publisher', 'published', 'categories', 'goals', 'status', 'basis', 'read', 'concept', 'limitations', 'related', 'reviewed_at', 'reviewer'];
export function contentHash(r) { const o = {}; for (const k of CONTENT_FIELDS) o[k] = r[k] ?? null; return sha(stable(o)); }

/** Final schema check on a record about to be published. Returns a reason string or null. */
export function validateRecord(r, categoryIds) {
  if (!ID_RE.test(r.id || '')) return 'invalid id';
  if (typeof r.title !== 'string' || !r.title || r.title.length > LIMITS.title) return 'invalid title';
  if (!safeUrl(r.url) || r.url.length > LIMITS.url) return 'invalid url';
  if (!KINDS.includes(r.kind)) return 'invalid kind';
  if (!['candidate', 'reviewed', 'rejected'].includes(r.status)) return 'invalid status';
  if (!READS.includes(r.read)) return 'invalid read level';
  if (!Array.isArray(r.authors) || !Array.isArray(r.categories) || !Array.isArray(r.goals) || !Array.isArray(r.related)) return 'list field is not a list';
  if (r.status === 'reviewed') {
    if (!BASES.includes(r.basis)) return 'reviewed record without a valid basis';
    if (typeof r.concept !== 'string' || r.concept.length < 20 || r.concept.length > LIMITS.concept) return 'reviewed record without a valid concept';
    if (!r.categories.length) return 'reviewed record without a category';
  } else if (r.concept !== null || r.basis !== null) return 'unreviewed record must not carry a concept or basis';
  if (r.categories.some((c) => !categoryIds.includes(c))) return 'unknown category';
  if (r.published !== null && !isoDate(r.published)) return 'invalid published date';
  for (const k of ['title', 'publisher', 'concept', 'limitations']) if (typeof r[k] === 'string' && /[<>\u0000-\u001f]/.test(r[k])) return `markup or control characters in ${k}`;
  return null;
}

function applyReview(rec, review, warnings, categoryIds) {
  const base = { status: 'candidate', basis: null, read: 'metadata', concept: null, limitations: null, related: [], reviewed_at: null, reviewer: null, categories: rec.auto_categories, goals: rec.auto_goals };
  if (!review || typeof review !== 'object') return Object.assign(rec, base);
  if (review.status === 'rejected') {
    return Object.assign(rec, base, { status: 'rejected', limitations: cleanText(review.limitations || review.reason, LIMITS.limitations) || null, reviewed_at: isoDate(review.reviewed_at), reviewer: cleanText(review.reviewer, 80) || null });
  }
  const concept = cleanText(review.concept, 5000);
  const problems = [];
  if (concept.length < 20) problems.push('concept missing or too short');
  if (concept.length > LIMITS.concept) problems.push(`concept longer than ${LIMITS.concept} characters`);
  if (!BASES.includes(review.basis)) problems.push('basis must be one of ' + BASES.join('/'));
  if (!READS.includes(review.read) || review.read === 'metadata') problems.push('read must be full, abstract or page (a review needs a real reading)');
  if (!isoDate(review.reviewed_at)) problems.push('reviewed_at missing');
  if (!cleanText(review.reviewer, 80)) problems.push('reviewer missing');
  const cats = cleanList(review.categories, 6).map(slugTag).filter((c) => categoryIds.includes(c));
  if (!cats.length && !rec.auto_categories.length) problems.push('no known category');
  if (problems.length) { warnings.push(`review of ${rec.id} ignored: ${problems.join('; ')}`); return Object.assign(rec, base); }
  return Object.assign(rec, {
    status: 'reviewed', basis: review.basis, read: review.read, concept,
    limitations: cleanText(review.limitations, LIMITS.limitations) || null,
    categories: cats.length ? cats : rec.auto_categories,
    goals: Array.isArray(review.goals) ? cleanList(review.goals, 8).map(slugTag).filter(Boolean) : rec.auto_goals,
    related: cleanList(review.related, 12, 140), reviewed_at: isoDate(review.reviewed_at), reviewer: cleanText(review.reviewer, 80),
  });
}

/** Rules stage: one rule per objective x dimension of every pack, citing only reviewed records. */
export function buildRules(packsDir, recordsById, warnings) {
  const rules = [];
  let files = [];   // packs/index.json is the pack list, not a pack, and is skipped
  try { files = fs.readdirSync(packsDir).filter((f) => f.toLowerCase().endsWith('.json') && f.toLowerCase() !== 'index.json').sort(); } catch { return rules; }
  for (const f of files) {
    let pack;
    try { pack = readJson(path.join(packsDir, f)); } catch { warnings.push(`pack file ${f} skipped: not valid JSON`); continue; }
    const packId = slugTag(pack?.id);
    if (!pack || !packId || !Array.isArray(pack.objectives) || !Array.isArray(pack.dimensions)) { warnings.push(`pack file ${f} skipped: missing id, objectives or dimensions`); continue; }
    let noReason = 0;
    for (const obj of pack.objectives) for (const dim of pack.dimensions) {
      const objId = slugTag(obj?.id), dimId = slugTag(dim?.id);
      if (!objId || !dimId || !Array.isArray(dim.options) || !dim.options.length) continue;
      let best = null, bestFit = -Infinity;
      for (const o of dim.options) { const fit = Number(o?.fit?.[obj.id]); const v = Number.isFinite(fit) ? fit : 0; if (v > bestFit) { best = o; bestFit = v; } }
      const reason = pack.reasons?.[obj.id]?.[dim.id];
      const statement = cleanText(reason?.text, LIMITS.statement) || null;
      if (!statement) noReason++;
      const ruleId = `${packId}:${objId}:${dimId}`;
      const cite = (list, label) => {
        const ok = [];
        for (const rid of Array.isArray(list) ? list : []) {
          const id = cleanText(rid, 140);
          const rec = recordsById.get(id);
          if (!rec) warnings.push(`rule ${ruleId} ${label} unknown record "${id}"; citation left out`);
          else if (rec.status !== 'reviewed') warnings.push(`rule ${ruleId} ${label} record "${id}" which is not reviewed (${rec.status}); citation left out`);
          else if (!ok.includes(id)) ok.push(id);
        }
        return ok;
      };
      rules.push({
        id: ruleId, pack: packId, objective: objId, dimension: dimId,
        option: slugTag(best?.id) || null, option_name: cleanText(best?.name, 120) || null,
        statement, basis: BASES.includes(reason?.basis) ? reason.basis : null,
        supports: cite(reason?.evidence, 'cites'), challenges: cite(reason?.challenged_by, 'is challenged by'),
      });
    }
    if (noReason) warnings.push(`pack ${packId}: ${noReason} objective/dimension pair(s) have no reason text; those rules are published without a statement`);
  }
  return rules;
}

export async function runIngest(opts = {}) {
  const toolsDir = opts.toolsDir || path.resolve(HERE, '..');
  const siteDir = opts.siteDir || path.resolve(toolsDir, '..', '..');
  const dataDir = opts.dataDir || path.join(siteDir, 'atlas', 'data');
  const packsDir = opts.packsDir || path.join(siteDir, 'packs');
  const cacheDir = opts.cacheDir || path.join(toolsDir, '.cache');
  const clock = opts.clock || (() => Date.now());
  const started = clock();
  const now = new Date(started).toISOString();
  const log = opts.log || (() => {});
  const failSet = new Set(opts.fail || []);

  const registry = readJson(path.join(toolsDir, 'sources.json'));
  if (!registry || !Array.isArray(registry.sources)) throw new Error('sources.json is missing or has no "sources" array');
  const categories = (registry.categories || []).map((c) => ({ id: slugTag(c.id), name: cleanText(c.name, 80) })).filter((c) => c.id && c.name);
  const categoryIds = categories.map((c) => c.id);
  const sources = registry.sources.filter((s) => s && typeof s.id === 'string' && /^[a-z][a-z0-9-]{1,30}$/.test(s.id));
  if (opts.only && !sources.some((s) => s.id === opts.only)) throw new Error(`--only ${opts.only}: no such source in sources.json`);
  for (const f of failSet) if (!sources.some((s) => s.id === f)) throw new Error(`--fail ${f}: no such source in sources.json`);
  const runCap = Math.min(120000, Math.max(5000, registry.limits?.max_runtime_ms ?? 60000));
  const deadline = started + runCap - 4000;
  const schedule = registry.schedule || DEFAULT_SCHEDULE;

  const indexFile = path.join(dataDir, 'index.json'), manifestFile = path.join(dataDir, 'manifest.json'), stateFile = opts.stateFile || path.join(toolsDir, 'state.json');
  const newState = () => ({ format: 'visual-consensus/atlas-state', version: 1, records: {}, sources: {} });
  const prevIndex = readJson(indexFile, null);
  const prevManifest = readJson(manifestFile, null);
  const state = readJson(stateFile, null) || newState();
  state.records ||= {}; state.sources ||= {};
  const warnings = [];
  let reviews = {};
  try { reviews = readJson(opts.reviewsFile || path.join(toolsDir, 'reviews.json'), { reviews: {} })?.reviews || {}; }
  catch (e) { warnings.push(`reviews.json could not be read (${cleanText(e.message, 120)}); review state kept from the last publication`); reviews = null; }

  // ---- 1. FETCH (sources run side by side; each one is rate-limited on its own) ----
  const results = await Promise.all(sources.map(async (source) => {
    const res = { source, status: 'skipped', error: null, note: null, raw: [], requests: 0 };
    if (source.enabled === false) { res.note = 'disabled in registry'; return res; }
    if (opts.only && opts.only !== source.id) { res.note = 'not selected (--only)'; return res; }
    res.status = 'error';
    if (failSet.has(source.id)) { res.error = 'simulated outage: source marked unavailable with --fail'; return res; }
    const adapter = ADAPTERS[source.adapter || source.id];
    if (!adapter) { res.error = `no adapter named "${source.adapter || source.id}"`; return res; }
    const fetcher = createFetcher({ source, cacheDir, offline: !!opts.offline, deadline, fetchImpl: opts.fetchImpl || globalThis.fetch, sleepImpl: opts.sleepImpl, clock });
    try {
      const raw = await adapter.collect({ source, fetcher, toolsDir });
      if (!Array.isArray(raw)) throw new Error('adapter returned no list');
      res.raw = raw; res.status = 'ok';
    } catch (e) {
      res.error = cleanText(e instanceof SyntaxError ? `response could not be parsed (${e.message})` : e.message, 240) || 'unknown error';
    }
    res.requests = fetcher.stats.requests;
    return res;
  }));

  // ---- 2. NORMALISE + DE-DUPLICATE ------------------------------------------------
  const store = new Map();       // id -> working record
  const keyIndex = new Map();    // identity key (id / arXiv id / DOI / normalised URL) -> id
  for (const r of prevIndex?.records || []) {
    if (!r || !ID_RE.test(r.id || '')) continue;
    const wasReviewed = r.status === 'reviewed';
    store.set(r.id, { ...r, seen_in: Array.isArray(r.seen_in) ? [...r.seen_in] : [r.source], auto_categories: wasReviewed ? [] : [...(r.categories || [])], auto_goals: wasReviewed ? [] : [...(r.goals || [])], prev: r, touched: false });
    for (const k of keysOfPublished(r)) if (!keyIndex.has(k)) keyIndex.set(k, r.id);
  }
  const quarantine = [];
  const perSource = new Map();
  const union = (a, b) => [...new Set([...a, ...b])];
  for (const res of results) {
    const s = res.source;
    const stat = { fetched: res.raw.length, new: 0, updated: 0, quarantined: 0, off_topic: 0, over_limit: 0, touched: new Set() };
    perSource.set(s.id, stat);
    if (res.status !== 'ok') continue;
    const max = Math.max(1, s.limits?.max_records ?? 15);
    const seenThisSource = new Set();
    for (const raw of res.raw) {
      const n = normalise(raw, s, categoryIds);
      if (n.quarantine) { quarantine.push(n.quarantine); stat.quarantined++; continue; }
      if (n.offtopic) { stat.off_topic++; continue; }
      const c = n.record;
      const hitId = c.keys.map((k) => keyIndex.get(k)).find(Boolean);
      let rec = hitId ? store.get(hitId) : null;
      if (rec && seenThisSource.has(rec.id)) {            // same item returned twice by one source
        rec.auto_categories = union(rec.auto_categories, c.tags);
        continue;
      }
      if (seenThisSource.size >= max) { stat.over_limit++; continue; }   // per-run cap on records taken from one source
      if (rec) {
        if (rec.id !== c.id && s.type === 'manual') warnings.push(`curated record ${c.id} is the same item as ${rec.id}; merged into ${rec.id}`);
        const primary = rec.source === s.id;
        for (const f of ['title', 'url', 'publisher', 'published', 'kind']) {
          if (primary ? (c[f] != null && c[f] !== '') : !rec[f]) rec[f] = c[f];
        }
        if (primary || !rec.authors?.length) rec.authors = c.authors;
        if (!rec.doi && c.doi) rec.doi = c.doi;
        if (!rec.seen_in.includes(s.id)) rec.seen_in.push(s.id);
        const curated = primary && s.type === 'manual';     // the curated file is the whole truth for its own records
        rec.auto_categories = curated ? c.tags : union(rec.auto_categories, c.tags);
        rec.auto_goals = curated ? c.goals : union(rec.auto_goals, c.goals);
      } else {
        rec = { id: c.id, source: s.id, seen_in: [s.id], kind: c.kind, title: c.title, url: c.url, doi: c.doi, authors: c.authors, publisher: c.publisher, published: c.published, auto_categories: c.tags, auto_goals: c.goals, prev: null, touched: false };
        store.set(rec.id, rec);
      }
      for (const k of c.keys) if (!keyIndex.has(k)) keyIndex.set(k, rec.id);
      if (!(opts.offline && s.type !== 'manual')) rec.touched = true;   // offline replays do not count as a fresh check
      seenThisSource.add(rec.id); stat.touched.add(rec.id);
    }
    // A hand-curated source is authoritative: an entry removed from the file is withdrawn.
    if (s.type === 'manual') for (const [id, rec] of store) {
      if (rec.source === s.id && rec.seen_in.length === 1 && rec.prev && !seenThisSource.has(id)) { store.delete(id); warnings.push(`record ${id} withdrawn: no longer present in ${s.file || 'curated.json'}`); }
    }
  }

  // ---- 3. CLASSIFY (reviews) + VALIDATE / QUARANTINE --------------------------------
  for (const rec of store.values()) {
    rec.seen_in = [...new Set(rec.seen_in)];
    rec.authors ||= []; rec.doi ||= null; rec.publisher ||= ''; rec.published ??= null;
    if (reviews === null && rec.prev) {
      const p = rec.prev;
      Object.assign(rec, { status: p.status, basis: p.basis, read: p.read, concept: p.concept, limitations: p.limitations, related: [...(p.related || [])], reviewed_at: p.reviewed_at ?? null, reviewer: p.reviewer ?? null, categories: p.categories, goals: p.goals });
    } else applyReview(rec, (reviews || {})[rec.id], warnings, categoryIds);
  }
  if (reviews) for (const id of Object.keys(reviews)) if (!store.has(id)) warnings.push(`reviews.json has a review for "${cleanText(id, 100)}" but no such record exists`);
  const published = [];
  for (const rec of store.values()) {
    const missing = rec.related.filter((id) => id === rec.id || !store.has(id));
    if (missing.length) { warnings.push(`record ${rec.id}: related id(s) not found and left out: ${missing.join(', ')}`); rec.related = rec.related.filter((id) => !missing.includes(id)); }
    const reason = validateRecord(rec, categoryIds);
    if (reason) {
      quarantine.push({ source: rec.source, reason: `failed publication check: ${reason}`, item: { id: rec.id, title: cleanText(rec.title, 160), url: cleanText(rec.url, 160) } });
      warnings.push(`record ${rec.id} not published: ${reason}`);
      continue;
    }
    published.push(rec);
  }
  const publishedIds = new Set(published.map((r) => r.id));
  for (const rec of published) rec.related = rec.related.filter((id) => publishedIds.has(id));

  // ---- 4. VERSIONS, HASHES, EVENTS -----------------------------------------------------
  const recordEvents = [];
  const diffFields = (a, b) => CONTENT_FIELDS.filter((k) => stable(a[k] ?? null) !== stable(b[k] ?? null));
  const nextStateRecords = {};
  const outRecords = published.map((rec) => {
    const st = state.records[rec.id];
    const hash = contentHash(rec);
    const first_seen = st?.first_seen || rec.prev?.first_seen || now;
    let version = st?.version || rec.prev?.version || 0;
    const prevHash = st?.hash || rec.prev?.hash || null;
    if (!st && !rec.prev) {
      version = 1;
      recordEvents.push({ at: now, type: 'added', id: rec.id, title: rec.title, note: rec.status === 'reviewed' ? `new ${rec.kind} from ${rec.source}, reviewed (${rec.basis})` : `new ${rec.kind} candidate from ${rec.source}` });
      if (perSource.has(rec.source)) perSource.get(rec.source).new++;
    } else if (hash !== prevHash) {
      version += 1;
      const changed = rec.prev ? diffFields(rec.prev, rec) : [];
      const becameReviewed = rec.status === 'reviewed' && rec.prev?.status !== 'reviewed';
      recordEvents.push({ at: now, type: becameReviewed ? 'reviewed' : 'updated', id: rec.id, title: rec.title, note: becameReviewed ? `reviewed (${rec.basis}, read: ${rec.read}); version ${version}` : `changed: ${changed.join(', ') || 'content'}; version ${version}` });
      for (const stat of perSource.values()) if (stat.touched.has(rec.id)) stat.updated++;
    }
    nextStateRecords[rec.id] = { first_seen, version, hash, changed: hash !== prevHash ? now : (st?.changed || first_seen) };
    return {
      id: rec.id, source: rec.source, seen_in: rec.seen_in, kind: rec.kind, title: rec.title, url: rec.url, doi: rec.doi,
      authors: rec.authors, publisher: rec.publisher, published: rec.published,
      first_seen, last_checked: rec.touched ? now : (rec.prev?.last_checked || now),
      categories: rec.categories, goals: rec.goals, status: rec.status, basis: rec.basis, read: rec.read,
      concept: rec.concept, limitations: rec.limitations, related: rec.related,
      reviewed_at: rec.reviewed_at, reviewer: rec.reviewer, hash, version,
    };
  }).sort((a, b) => (a.first_seen < b.first_seen ? 1 : a.first_seen > b.first_seen ? -1 : a.id.localeCompare(b.id)));

  // ---- 5. SOURCE STATUS ------------------------------------------------------------------
  const publish = results.some((r) => r.status === 'ok');
  const prevSources = new Map((prevManifest?.sources || []).map((s) => [s.id, s]));
  const sourceEvents = [];
  const nextStateSources = { ...state.sources };
  const sourceRows = results.map((res) => {
    const s = res.source, stat = perSource.get(s.id), st = state.sources[s.id] || {};
    const row = { id: s.id, name: cleanText(s.name, 120), type: s.type, status: res.status, last_ok: st.last_ok || null, last_attempt: st.last_attempt || null, error: null, fetched: 0, new: 0, updated: 0, records: prevSources.get(s.id)?.records ?? 0, requests: res.requests, off_topic: 0, quarantined: 0 };
    if (res.status === 'skipped') { row.note = res.note; return row; }
    row.last_attempt = now;
    if (res.status === 'ok') {
      if (st.status !== 'ok') sourceEvents.push({ at: now, type: 'source_ok', id: s.id, title: row.name, note: st.status === 'error' ? 'source reachable again' : 'first successful collection' });
      Object.assign(row, { last_ok: now, fetched: stat.fetched, new: stat.new, updated: stat.updated, off_topic: stat.off_topic, quarantined: stat.quarantined });
    } else {
      row.error = res.error;
      sourceEvents.push({ at: now, type: 'source_error', id: s.id, title: row.name, note: res.error });
    }
    nextStateSources[s.id] = { status: res.status, last_ok: row.last_ok, last_attempt: now, error: row.error };
    return row;
  });

  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(path.join(cacheDir, 'quarantine.json'), JSON.stringify({ generated: now, count: quarantine.length, items: quarantine }, null, 2) + '\n');

  const summary = { published: publish, generated: now, records: 0, added: 0, updated: 0, reviewed: 0, quarantined: quarantine.length, warnings, sources: sourceRows, runtime_ms: 0 };
  const oldEvents = Array.isArray(prevManifest?.events) ? prevManifest.events : [];

  if (!publish) {
    // Nothing succeeded: index.json stays byte-for-byte as it was; only source status and events move.
    const manifest = prevManifest ? { ...prevManifest } : { generated: now, last_success: null, schedule, sources: [], counts: { records: 0, by_status: {}, by_kind: {}, by_basis: {}, by_category: {}, rules: 0, links: 0 }, warnings: [], events: [] };
    manifest.generated = now;
    manifest.sources = sourceRows;
    manifest.events = [...sourceEvents, ...oldEvents].slice(0, EVENT_CAP);
    const diskState = readJson(stateFile, null) || newState();
    diskState.sources = nextStateSources; diskState.updated = now;
    commitPrepared([prepareJson(manifestFile, manifest), prepareJson(stateFile, diskState)]);
    summary.records = prevIndex?.records?.length || 0;
    summary.runtime_ms = clock() - started;
    log(`atlas: no source succeeded; index.json left untouched (${summary.records} records)`);
    return summary;
  }

  // ---- 6. RULES + ATOMIC PUBLICATION ------------------------------------------------------
  const byId = new Map(outRecords.map((r) => [r.id, r]));
  const rules = buildRules(packsDir, byId, warnings);
  const tally = (fn) => { const o = {}; for (const r of outRecords) for (const k of [].concat(fn(r))) o[k] = (o[k] || 0) + 1; return Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b))); };
  const relatedPairs = new Set();
  for (const r of outRecords) for (const o of r.related) relatedPairs.add([r.id, o].sort().join('|'));
  const links = relatedPairs.size + rules.reduce((n, r) => n + r.supports.length + r.challenges.length, 0);
  for (const row of sourceRows) row.records = outRecords.filter((r) => r.seen_in.includes(row.id)).length;

  const index = {
    format: 'visual-consensus/atlas', version: 1, generated: now, categories,
    sources: sources.map((s) => ({ id: s.id, name: cleanText(s.name, 120), type: s.type, url: safeUrl(s.homepage || s.url || '') || null, license: cleanText(s.license, 400) || null, attribution: cleanText(s.attribution, 300) || null })),
    records: outRecords, rules,
  };
  const manifest = {
    generated: now, last_success: now, schedule, sources: sourceRows,
    counts: { records: outRecords.length, by_status: tally((r) => r.status), by_kind: tally((r) => r.kind), by_basis: tally((r) => r.basis || 'unreviewed'), by_category: tally((r) => r.categories), rules: rules.length, links },
    warnings: [...new Set(warnings)].slice(0, 200),
    events: [...sourceEvents, ...recordEvents, ...oldEvents].slice(0, EVENT_CAP),
  };
  const nextState = { format: 'visual-consensus/atlas-state', version: 1, updated: now, last_success: now, sources: nextStateSources, records: Object.fromEntries(Object.entries(nextStateRecords).sort(([a], [b]) => a.localeCompare(b))) };
  let prepared = [];
  try {
    prepared = [prepareJson(indexFile, index), prepareJson(manifestFile, manifest), prepareJson(stateFile, nextState)];
    commitPrepared(prepared);
  } catch (e) { discardPrepared(prepared); throw e; }
  Object.assign(summary, { records: outRecords.length, rules: rules.length, counts: manifest.counts, warnings: manifest.warnings,
    added: recordEvents.filter((e) => e.type === 'added').length, updated: recordEvents.filter((e) => e.type === 'updated').length, reviewed: recordEvents.filter((e) => e.type === 'reviewed').length,
    runtime_ms: clock() - started });
  return summary;
}
