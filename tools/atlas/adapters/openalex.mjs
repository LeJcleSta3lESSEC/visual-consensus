// OpenAlex API adapter. Bibliographic metadata only. Used without an API key, so the
// service may refuse requests when the shared anonymous budget is spent; that is
// reported as a source error, never worked around.
export function parseOpenAlex(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  const out = [];
  for (const it of data?.results || []) {
    if (!it || typeof it.id !== 'string') continue;
    const doi = typeof it.doi === 'string' ? it.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : null;
    out.push({
      doi, openalex: it.id.split('/').pop(), title: it.title || it.display_name,
      authors: (it.authorships || []).map((a) => a?.author?.display_name).filter(Boolean),
      publisher: it.primary_location?.source?.display_name || '',
      published: it.publication_date || null, url: it.doi || it.id, kind: 'paper', type: it.type,
    });
  }
  return out;
}

export async function collect({ source, fetcher }) {
  const p = source.params || {};
  const items = [];
  for (const q of p.queries || []) {
    const n = Math.min(10, Math.max(1, q.max || 4));
    const url = `${source.url}?search=${encodeURIComponent(q.q)}&per-page=${n}&select=id,doi,title,publication_date,authorships,primary_location,type`;
    for (const r of parseOpenAlex(await fetcher.get(url))) items.push({ ...r, tags: q.categories || [], must_match: q.must_match || p.must_match || null });
  }
  return items;
}
