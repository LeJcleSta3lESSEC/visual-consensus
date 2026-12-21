// Polite HTTP client: one connection per source, minimum delay between requests,
// bounded retries with exponential backoff, a request budget per source, a shared
// run deadline and an on-disk cache. Offline mode never touches the network.
import fs from 'node:fs';
import path from 'node:path';
import { sha, sleep } from './util.mjs';

export const USER_AGENT = 'visual-consensus-atlas/0.2';
const MAX_BODY = 3_000_000;   // bytes; larger responses are refused
const RETRY_CAP = 2;

export class SourceError extends Error {}

export function createFetcher({ source, cacheDir, offline = false, deadline = Infinity, fetchImpl = globalThis.fetch, sleepImpl = sleep, clock = () => Date.now() }) {
  const lim = source.limits || {};
  const minDelay = Math.max(0, lim.min_delay_ms ?? 1000);
  const maxRequests = Math.max(1, lim.max_requests ?? 5);
  const timeout = Math.max(1000, lim.timeout_ms ?? 15000);
  const ttl = Math.max(0, (lim.cache_ttl_minutes ?? 0) * 60000);
  const retries = Math.min(RETRY_CAP, Math.max(0, lim.retries ?? RETRY_CAP));
  let last = 0;
  const stats = { requests: 0, cache_hits: 0, retries: 0 };
  const dir = path.join(cacheDir, 'http');

  async function get(url) {
    if (!/^https:\/\//i.test(url)) throw new SourceError(`refused non-https request: ${url.slice(0, 80)}`);
    const file = path.join(dir, `${source.id}-${sha(url, 24)}.json`);
    let cached = null;
    try { cached = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* no cache entry */ }
    if (offline) {
      if (cached && cached.url === url) { stats.cache_hits++; return cached.body; }
      throw new SourceError('offline mode and no cached copy of this request');
    }
    if (cached && cached.url === url && ttl > 0 && clock() - Date.parse(cached.fetched_at) < ttl) { stats.cache_hits++; return cached.body; }

    let lastErr = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (stats.requests >= maxRequests) throw new SourceError(`request budget for this source reached (${maxRequests})`);
      const wait = Math.max(0, last + minDelay - clock()) + (attempt ? 1000 * 2 ** (attempt - 1) : 0);
      if (clock() + wait + 500 > deadline) throw new SourceError('run time limit reached before this request could be made');
      if (wait) await sleepImpl(wait);
      stats.requests++; if (attempt) stats.retries++;
      last = clock();
      try {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), Math.min(timeout, Math.max(1000, deadline - clock())));
        let res, body;
        try {
          res = await fetchImpl(url, { headers: { 'User-Agent': USER_AGENT, Accept: source.accept || 'application/json' }, redirect: 'follow', signal: ctl.signal });
          body = await res.text();
        } finally { clearTimeout(timer); }
        if (res.status === 429 || res.status >= 500) { lastErr = new SourceError(`HTTP ${res.status} from ${new URL(url).hostname}`); continue; }
        if (!res.ok) throw new SourceError(`HTTP ${res.status} from ${new URL(url).hostname}`);   // 4xx: do not retry
        if (body.length > MAX_BODY) throw new SourceError(`response too large (${body.length} bytes)`);
        fs.mkdirSync(dir, { recursive: true });
        const tmp = file + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify({ url, fetched_at: new Date(clock()).toISOString(), body }));
        fs.renameSync(tmp, file);
        return body;
      } catch (e) {
        if (e instanceof SourceError && !/^HTTP (429|5)/.test(e.message)) throw e;
        lastErr = e.name === 'AbortError' ? new SourceError(`timed out after ${timeout} ms`) : new SourceError(e.cause?.code ? `${e.message} (${e.cause.code})` : e.message);
      }
    }
    throw new SourceError(`${lastErr?.message || 'request failed'} after ${retries + 1} attempts`);
  }
  return { get, stats };
}
