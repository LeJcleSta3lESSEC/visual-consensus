// W3C WCAG 2.2 adapter. Reads W3C's machine-readable list of success criteria and
// emits one "standard" record per criterion named in the registry. Only the number,
// handle, level and anchor are published; the normative text stays on w3.org.
export function parseWcag(json, wanted, docUrl) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  const out = [];
  for (const p of data?.principles || []) for (const g of p?.guidelines || []) for (const sc of g?.successcriteria || []) {
    if (!sc || typeof sc.num !== 'string' || !/^\d\.\d{1,2}\.\d{1,2}$/.test(sc.num)) continue;
    if (wanted && !wanted.includes(sc.num)) continue;
    if (Array.isArray(sc.versions) && !sc.versions.includes('2.2')) continue;
    if (typeof sc.id !== 'string' || !/^[a-z0-9-]+$/.test(sc.id)) continue;
    out.push({ id: `wcag22:${sc.num}`, title: `WCAG 2.2 Success Criterion ${sc.num} ${sc.handle} (Level ${sc.level})`, url: `${docUrl}#${sc.id}`, authors: [], publisher: 'W3C', published: null, kind: 'standard' });
  }
  return out;
}

export async function collect({ source, fetcher }) {
  const p = source.params || {};
  const items = parseWcag(await fetcher.get(source.url), p.criteria || null, p.document_url || 'https://www.w3.org/TR/WCAG22/');
  const tagsBy = p.categories_by_criterion || {};
  return items.map((r) => ({ ...r, published: p.document_date || null, tags: tagsBy[r.id.split(':')[1]] || p.default_categories || ['accessibility'], goals: ['accessibility'] }));
}
