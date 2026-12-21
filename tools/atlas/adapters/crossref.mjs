// Crossref REST API adapter. Bibliographic metadata only (no abstracts are requested).
export function parseCrossref(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  const out = [];
  for (const it of data?.message?.items || []) {
    if (!it || typeof it.DOI !== 'string') continue;
    const dp = it.issued?.['date-parts']?.[0] || [];
    const published = dp[0] ? [String(dp[0]).padStart(4, '0'), dp[1] && String(dp[1]).padStart(2, '0'), dp[1] && dp[2] && String(dp[2]).padStart(2, '0')].filter(Boolean).join('-') : null;
    out.push({
      doi: it.DOI, title: Array.isArray(it.title) ? it.title[0] : it.title,
      authors: (it.author || []).map((a) => [a.given, a.family].filter(Boolean).join(' ') || a.name).filter(Boolean),
      publisher: (Array.isArray(it['container-title']) && it['container-title'][0]) || it.publisher || '',
      published, url: it.URL || `https://doi.org/${it.DOI}`, kind: 'paper', type: it.type,
    });
  }
  return out;
}

export async function collect({ source, fetcher }) {
  const p = source.params || {};
  const items = [];
  const SELECT = 'DOI,title,author,issued,container-title,publisher,URL,type';
  const pinned = (p.pinned_dois || []).filter((d) => /^10\.\d{4,9}\/[^\s,]+$/.test(d));
  if (pinned.length) {
    const url = `${source.url}?filter=${pinned.map((d) => 'doi:' + encodeURIComponent(d)).join(',')}&rows=${pinned.length}&select=${SELECT}`;
    for (const r of parseCrossref(await fetcher.get(url))) items.push({ ...r, tags: p.pinned_categories || [] });
  }
  for (const q of p.queries || []) {
    const n = Math.min(10, Math.max(1, q.max || 4));
    const url = `${source.url}?query.bibliographic=${encodeURIComponent(q.q)}&rows=${n}&filter=type:journal-article,type:proceedings-article&select=${SELECT}`;
    for (const r of parseCrossref(await fetcher.get(url))) items.push({ ...r, tags: q.categories || [], must_match: q.must_match || p.must_match || null });
  }
  return items;
}
