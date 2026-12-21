// arXiv API adapter (Atom). Metadata only: id, title, authors, dates. Abstracts are
// present in the feed but are deliberately not stored or published.
function tag(xml, name) { const m = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(xml); return m ? m[1] : ''; }

export function parseArxivFeed(xml) {
  const out = [];
  for (const chunk of String(xml).split(/<entry>/).slice(1)) {
    const entry = chunk.split('</entry>')[0];
    const idm = /arxiv\.org\/abs\/([a-z-]+(?:\.[A-Z]{2})?\/\d{7}|\d{4}\.\d{4,5})(v\d+)?/i.exec(tag(entry, 'id'));
    if (!idm) continue;
    const authors = [...entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].map((m) => m[1]);
    const doi = tag(entry, 'arxiv:doi');
    out.push({ arxiv: idm[1], doi: doi || null, title: tag(entry, 'title'), authors, publisher: 'arXiv', published: tag(entry, 'published').slice(0, 10), url: `https://arxiv.org/abs/${idm[1]}`, kind: 'paper' });
  }
  return out;
}

export async function collect({ source, fetcher }) {
  const p = source.params || {};
  const base = source.url;
  const items = [];
  const pinned = (p.pinned_ids || []).filter((id) => /^\d{4}\.\d{4,5}$/.test(id));
  if (pinned.length) {
    const xml = await fetcher.get(`${base}?id_list=${pinned.join(',')}&max_results=${pinned.length}`);
    for (const r of parseArxivFeed(xml)) items.push({ ...r, tags: p.pinned_categories || [] });
  }
  for (const q of p.queries || []) {
    const n = Math.min(10, Math.max(1, q.max || 4));
    const xml = await fetcher.get(`${base}?search_query=${encodeURIComponent(q.q)}&start=0&max_results=${n}&sortBy=relevance&sortOrder=descending`);
    for (const r of parseArxivFeed(xml)) items.push({ ...r, tags: q.categories || [], must_match: q.must_match || p.must_match || null });
  }
  return items;
}
